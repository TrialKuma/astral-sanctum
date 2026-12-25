// Static web export. The original page and classic-script assets remain usable
// from disk. Only the deployed game entry opts into the hashed network assets.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {existsSync, readFileSync, writeFileSync, mkdirSync, cpSync, readdirSync, rmSync, lstatSync} from "node:fs";
import {join, dirname, relative, sep} from "node:path";
import {fileURLToPath} from "node:url";
import {gzipSync} from "node:zlib";
import sharp from "sharp";
import {transformSync} from "esbuild";
import {firstMesh,splitHide} from "./web-mesh.mjs";

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const out=join(root,"web-dist");
const marker=join(out,".generated-site");
const signature="astral-sanctum web export\n";
// Match a clean Netlify checkout even if there are unpublished models and
// test pages alongside the game in the local working tree.
const tracked=existsSync(join(root,".git"))?new Set(execFileSync("git",["ls-files","-z"],{
  cwd:root,encoding:"utf8"
}).split("\0")):null;
// Standalone pages run classic scripts directly. Include their declared runtime
// modules in local builds even before staging, but never scan untracked art.
const pages=readdirSync(root).filter(f=>f.endsWith(".html")&&f!=="index.html"&&(!tracked||tracked.has(f)));
// These GM resources are requested on demand, including in local builds before staging.
const standalone=new Set(["coast/config/table-sheet.js","coast/table-grid.js","coast/table-grid.css"]);
for(const page of pages){
  const source=readFileSync(join(root,page),"utf8");
  for(const [,file] of source.matchAll(/<script\b[^>]*?\bsrc=["']\.\/(coast\/(?:core\/|controllers\/)?[\w-]+\.js)(?:\?[^"']*)?["']/g)){
    standalone.add(file);
  }
}
function shipped(file){
  if(tracked)return tracked.has(file)||file==="coast/delivery.js"||standalone.has(file);
  return !file.includes("/concepts/")||/\/north-ebisdo\/concepts\/(broker|envoy)\.webp$/.test(file);
}
if(existsSync(out)){
  if(lstatSync(out).isSymbolicLink()||!existsSync(marker)||!lstatSync(marker).isFile()||
    readFileSync(marker,"utf8")!==signature)throw Error("web-dist is not a generated site");
  rmSync(out,{recursive:true});
}
mkdirSync(join(out,"packs"),{recursive:true});
writeFileSync(marker,signature);
for(const dir of ["vendor","coast","demo-rift","demo-sanctum","tables"]){
  cpSync(join(root,dir),join(out,dir),{recursive:true,filter:f=>{
    const file=relative(root,f).split(sep).join("/");
    const stat=lstatSync(f);
    return !stat.isSymbolicLink()&&!file.split("/").some(p=>p.startsWith("."))&&(stat.isDirectory()||shipped(file));
  }});
}
for(const page of pages){
  const source=readFileSync(join(root,page),"utf8");
  for(const [,file] of source.matchAll(/<(?:script\b[^>]*?\bsrc|link\b[^>]*?\bhref)=["']\.\/([^?"']+)(?:\?[^"']*)?["']/g)){
    if(!existsSync(join(out,file)))throw Error(page+" needs missing web asset "+file);
  }
  cpSync(join(root,page),join(out,page));
}
const catalog={models:{},music:{},hides:{},hideBounds:{}};
const read=file=>readFileSync(join(root,file),"utf8");
function emit(id,ext,bytes){
  const digest=createHash("sha256").update(bytes).digest("hex").slice(0,20);
  const file="packs/"+id.replaceAll("/","-")+"."+digest+"."+ext;
  writeFileSync(join(out,file),bytes);
  return "./"+file;
}

// Match the sprite resolution to the controls, including high-DPI phones.
catalog.hud={};
catalog.dense={};
for(const [name,edge] of [["grande-abilities",544],["collection/haart-skills",272],["ui/roll",144],["ui/attribute-icons",288]]){
  const sheet=sharp(join(root,"coast/assets/"+name+".webp"));
  catalog.hud[name]=emit(name,"webp",await sheet.clone().resize(edge).webp({quality:89}).toBuffer());
  catalog.dense[name]=emit(name,"webp",await sheet.resize(edge*1.5).webp({quality:88}).toBuffer());
}
for(const name of ["grande-gear","collection/haart-gear","ui/orb-faces","ui/orb-trail"]){
  catalog.hud[name]=catalog.dense[name]=emit(name,"webp",readFileSync(join(root,"coast/assets/"+name+".webp")));
}
// These are shader data, including independent alpha channels. Only use
// lossless WebP when decoding yields exactly the source RGBA bytes.
catalog.fields={};
for(const [name,edge] of [["flow",80],["scar",112],["pyro",192]]){
  const src=readFileSync(join(root,"coast/vfx",name+".png"));
  const image=sharp(src);
  const rgba=await image.clone().ensureAlpha().raw().toBuffer();
  const packed=await image.clone().webp({lossless:true}).toBuffer();
  const exact=packed.length<src.length&&rgba.equals(await sharp(packed).ensureAlpha().raw().toBuffer());
  const url=exact?emit(name,"webp",packed):emit(name,"png",src);
  const first=emit(name+"-first","webp",await image.resize({width:edge,height:edge,fit:"inside"})
    .webp({lossless:true}).toBuffer());
  catalog.fields[name]={first,url};
}

// Deck and collection share thumbnails. The inspection dialog still
// requests the original painting at its native resolution.
catalog.cards={};
for(const file of readdirSync(join(root,"coast/assets/cards")).sort()){
  if(!file.endsWith(".webp")||!shipped("coast/assets/cards/"+file))continue;
  const id=file.slice(0,-5);
  const src=sharp(join(root,"coast/assets/cards",file));
  const {width}=await src.metadata();
  const sizes=[256,432].filter(edge=>edge<width);
  if(!sizes.length)continue;
  const variants=await Promise.all(sizes.map(async edge=>{
    const data=await src.clone().resize(edge).webp({quality:89}).toBuffer();
    return emit("card-"+id,"webp",data)+" "+edge+"w";
  }));
  catalog.cards[id]=[...variants,"./coast/assets/cards/"+file+" "+width+"w"].join(", ");
}

// A line uses one expression from a 2x2 sheet. The in-game name and
// expression lookup stays authoritative, including scene-specific changes.
catalog.faces={};
for(const file of readdirSync(join(root,"coast/assets/dialogue")).sort()){
  if(!file.endsWith(".webp")||!shipped("coast/assets/dialogue/"+file))continue;
  const source=sharp(join(root,"coast/assets/dialogue",file));
  const {width,height}=await source.metadata();
  if(width!==1024||height!==1024)continue;
  const name=file.slice(0,-5);
  catalog.faces[name]=await Promise.all([0,1,2,3].map(async i=>{
    const face=source.clone().extract({left:i%2*512,top:(i>>1)*512,width:512,height:512});
    return emit("face-"+name+"-"+i,"webp",await face.webp({quality:94,alphaQuality:100}).toBuffer());
  }));
}

// The game uses skinned creatures from TideFauna, a separate playable hero,
// and seasonal foliage. Keep the retired gallery meshes out of the field.
function terrainOnly(doc,id){
  const obsolete=new Set(id==="isles"?
    ["pilot","crab","bellcrab","stag","snail","ray","skipper","brute","keeper","warden","pine","grove"]:
    ["shoreOak","shoreFir"]);
  const keep=new Set();
  function visit(i){keep.add(i);for(const c of doc.nodes[i].children||[])visit(c);}
  for(const scene of doc.scenes){
    scene.nodes=scene.nodes.filter(i=>!obsolete.has(doc.nodes[i].name.slice(4)));
    scene.nodes.forEach(visit);
  }
  const meshes=new Set();
  doc.nodes.forEach((n,i)=>{if(keep.has(i)&&n.mesh!=null)meshes.add(n.mesh);});
  const remap=new Map();
  doc.meshes=doc.meshes.filter((_,i)=>{
    if(!meshes.has(i))return false;
    remap.set(i,remap.size);return true;
  });
  for(const [i,node] of doc.nodes.entries()){
    if(!keep.has(i))doc.nodes[i]={};
    else if(node.mesh!=null)node.mesh=remap.get(node.mesh);
  }
  if(doc.animations)doc.animations=doc.animations.filter(a=>a.channels.some(c=>keep.has(c.target.node)));
  // Remap only these static libraries. The character, skinning, morph targets
  // and animation data in playable characters are copied byte-for-byte.
  const used=new Map(),accessors=[];
  function link(old){
    if(old==null)return old;
    if(!used.has(old)){
      used.set(old,accessors.length);
      accessors.push(doc.accessors[old]);
    }
    return used.get(old);
  }
  for(const m of doc.meshes)for(const p of m.primitives){
    p.indices=link(p.indices);
    for(const key in p.attributes)p.attributes[key]=link(p.attributes[key]);
  }
  for(const a of doc.animations||[])for(const s of a.samplers){
    s.input=link(s.input);s.output=link(s.output);
  }
  doc.accessors=accessors;
}

// Group the same byte of successive vertices before deflate. The operation
// is reversible even for float bit patterns, joint indices and packed UVs.
// Choose the smaller representation per view, including skipping the filter.
function packColumns(doc,chunks){
  const columns=[];
  const seen=new Set();
  for(const a of doc.accessors){
    const i=a.bufferView,v=doc.bufferViews[i];
    if(!v||v.byteLength<2048||seen.has(i))continue;
    seen.add(i);
    const stride=v.byteStride||({SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]*
      ({5120:1,5121:1,5122:2,5123:2,5125:4,5126:4}[a.componentType]));
    if(!stride||v.byteLength%stride)continue;
    const input=chunks[2*i];
    const cost=buf=>gzipSync(buf,{level:2}).length;
    let best=cost(input)-32,mode=0;
    for(const delta of [false,true]){
      const bytes=Buffer.allocUnsafe(input.length);
      let n=0;
      for(let k=0;k<stride;k++){
        let last=0;
        for(let j=k;j<input.length;j+=stride){
          bytes[n++]=input[j]-last;
          if(delta)last=input[j];
        }
      }
      const size=cost(bytes);
      if(size<best){best=size;mode=delta?-stride:stride;chunks[2*i]=bytes;}
    }
    if(mode)columns.push([i,mode]);
  }
  if(columns.length)doc.asset.extras={...doc.asset.extras,transferColumns:columns};
}

// Use a small first mip. Every original map is stored unmodified.
async function buildModel(id){
  const text=read("coast/assets/"+id+".glb.js");
  const m=/(?:window\.|const )(\w+)\s*=\s*"(Z2xURgIA[A-Za-z0-9+/=]+)";/.exec(text);
  if(!m)throw Error("Unexpected GLB packet "+id);
  const glb=Buffer.from(m[2],"base64"),size=glb.readUInt32LE(12);
  if(glb.length!==glb.readUInt32LE(8))throw Error("Truncated GLB "+id);
  const doc=JSON.parse(glb.toString("utf8",20,20+size)),bin=glb.subarray(28+size);
  const terrain=["isles","harbor","harbor-field"].includes(id);
  // A shared wall atlas covers a whole room. Even its first view through
  // the doorway needs enough texels to distinguish a window from a shelf.
  const houses=/^(?:harbor-homes|north-homes|guild-rooms|plorant\/homes-(?:exterior|interior))$/.test(id);
  const player=/^(knibbs|ric|haart|tide)(-|$)/.test(id);
  if(player)doc.asset.extras={...doc.asset.extras,playerPack:id};
  if(terrain)terrainOnly(doc,id);
  // Both geometry levels reuse the same small mip. A second, intermediate
  // set of textures in the geometry upgrade would never be displayed.
  const maps=new Map();
  for(const img of doc.images||[]){
    const v=doc.bufferViews[img.bufferView];
    if(!v||v.byteLength<17000||!["image/webp","image/jpeg","image/png"].includes(img.mimeType))continue;
    const start=v.byteOffset||0,source=bin.subarray(start,start+v.byteLength);
    const edge=houses?1024:terrain?192:id.startsWith("tide-")?128:256;
    const preview=await sharp(source).resize({width:edge,height:edge,fit:"inside",withoutEnlargement:true})
      .webp({quality:84}).toBuffer();
    if(preview.length>source.length*.8)continue;
    const url=emit("map",img.mimeType.slice(6),source);
    maps.set(img.bufferView,preview);
    img.mimeType="image/webp";
    img.extras={...img.extras,originalMap:url};
    if(player||id==="plorant/homes-interior"||id==="guild-rooms"){
      // A whole room shares one atlas. Keep enough resolution to read
      // the shelves on a phone without uploading a full 4096² texture.
      const edge=houses?2048:id.startsWith("tide-")||id.includes("grips")?384:id.endsWith("-field")?640:896;
      const mid=await sharp(source).resize({width:edge,height:edge,fit:"inside",withoutEnlargement:true})
        .webp({quality:houses?87:91}).toBuffer();
      if(mid.length<source.length*.8)img.extras.fieldMap=emit("field", "webp",mid);
    }
  }
  const first=await firstMesh(id,doc,bin);
  const base=pack(doc,bin,false);
  if(first){
    const quick=pack(first.doc,first.bin,true);
    if(quick.bytes<base.bytes*.84){
      base.first=quick;
      // The only non-terrain LODs are party members and their equipment.
      if(player)base.player=true;
      if(terrain)base.scenery=true;
    }
  }
  catalog.models[id]=base;

  function pack(doc,bin,opening){
    let length=0;
    const chunks=[],views=[],indices=new Map();
    function copy(i){
      if(indices.has(i))return indices.get(i);
      const v=doc.bufferViews[i],start=v.byteOffset||0;
      const src=maps.get(i)||bin.subarray(start,start+v.byteLength);
      const pad=(-src.length)&3;
      indices.set(i,views.length);
      views.push({...v,byteOffset:length,byteLength:src.length});
      chunks.push(src,Buffer.alloc(pad));length+=src.length+pad;
      return indices.get(i);
    }
    for(const a of doc.accessors){
      if(a.bufferView!=null)a.bufferView=copy(a.bufferView);
      if(a.sparse)for(const v of [a.sparse.indices,a.sparse.values])v.bufferView=copy(v.bufferView);
    }
    for(const img of doc.images||[])if(img.bufferView!=null)img.bufferView=copy(img.bufferView);
    doc.bufferViews=views;
    doc.buffers[0].byteLength=length;
    packColumns(doc,chunks);
    const json=Buffer.from(JSON.stringify(doc)),pad=Buffer.alloc((-json.length)&3,32);
    const head=Buffer.from(glb.subarray(0,20)),body=Buffer.from(glb.subarray(20+size,28+size));
    head.writeUInt32LE(28+json.length+pad.length+length,8);
    head.writeUInt32LE(json.length+pad.length,12);
    body.writeUInt32LE(length,0);
    const asset=Buffer.concat([head,json,pad,body,...chunks]);
    const bytes=gzipSync(asset,{level:7});
    return {key:m[1],url:emit(id+(opening?"-first":""),"bin",bytes),bytes:bytes.length,size:asset.length};
  }
}

for(const id of ["knibbs","knibbs-field","tide-star","tide-blade","knibbs-grips",
  "ric","ric-field","ric-grips","ric-seal","ric-gift","ric-domain",
  "haart","haart-field","haart-grips","haart-grips-field","isles","harbor","harbor-field",
  "plorant/actors-light","plorant/actors-full","plorant/city-light","plorant/city-full",
  "harbor-homes","plorant/homes-exterior","plorant/homes-interior","guild-rooms","north-homes",
  "north-ebisdo/full","north-ebisdo/light","grande-wards","grande-prism-lamp","waypoint/light","waypoint/full"]){
  await buildModel(id);
}

// The guild starts in a street built from many small reusable scans. Keep
// neighbouring parts in the same transfer and move the original paint out
// of the critical path. Positions, normals, UVs and triangles stay exact.
catalog.city={};
for(const tier of ["light","full"]){
  const folder="coast/assets/city/"+tier+"/";
  const parts={},bundles={};
  const sets={
    house:["lower","upper","cottage","panel"],
    roofs:["hearth","clay","dormer","roof"],
    tavern:["entry","canopy","balcony","sign","interior"],
    stone:["arches","ridge","fort","spire"],
    trees:["arbor","cypress","elm"]
  };
  const groups=new Map();
  for(const file of readdirSync(join(root,folder)).filter(f=>f.endsWith(".js")&&shipped(folder+f)).sort()){
    const id=file.slice(0,-3);
    const set=Object.keys(sets).find(k=>sets[k].includes(id))||id;
    if(!groups.has(set))groups.set(set,[]);
    groups.get(set).push(id);
  }
  for(const [set,ids] of groups){
    const blocks=[];
    let length=0;
    for(const id of ids){
      const match=/window\.GuildPackets\["([\w-]+)"\]\s*=\s*(\[.*\]);\s*$/.exec(read(folder+id+".js"));
      if(!match||match[1]!==id)throw Error("Unexpected city packet "+id);
      const [nv,nt,data,source]=JSON.parse(match[2]);
      const b=Buffer.from(data,"base64"),cut=nv*13+nt*6;
      const original=b.subarray(cut),edge=id==="interior"?384:224;
      const small=await sharp(original).resize({width:edge,height:edge,fit:"inside",withoutEnlargement:true}).webp({quality:84}).toBuffer();
      const preview=small.length<original.length*.8?small:original;
      const map=preview===original?null:emit("map","webp",original);
      parts[id]=[set,length,cut+preview.length,nv,nt,source,map];
      blocks.push(b.subarray(0,cut),preview);
      length+=cut+preview.length;
    }
    const packet=gzipSync(Buffer.concat(blocks),{level:7});
    bundles[set]={url:emit("street-"+tier+"-"+set,"bin",packet),bytes:packet.length,size:length};
  }
  catalog.city[tier]={parts,bundles};
}

for(const file of readdirSync(join(root,"coast/assets/music")).filter(f=>f.endsWith(".mp3.js")&&shipped("coast/assets/music/"+f))){
  const match=/\.bgm\s*=\s*"([A-Za-z0-9+/=]+)"/.exec(read("coast/assets/music/"+file));
  if(!match)throw Error("Unexpected music packet "+file);
  const name=file.slice(0,-7);
  catalog.music[name]=emit(name,"mp3",Buffer.from(match[1],"base64"));
}
for(const file of ["sea-hide","guild-hide"]){
  const source=read("coast/assets/"+file+".js");
  let count=0;
  for(const line of source.split(/\r?\n/)){
    if(!line.startsWith("TideFauna.install("))continue;
    const [kind,asset]=JSON.parse("["+line.slice(18,-2)+"]");
    const {field,detail,bounds}=splitHide(asset);
    catalog.hideBounds[kind]=bounds;
    field.near=emit("close-"+kind,"json",JSON.stringify(detail));
    catalog.hides[kind]=emit("skin-"+kind,"json",JSON.stringify(field));count++;
  }
  if(!count)throw Error("No creature skins in "+file);
}

// Group classic scripts in their original order. This removes dozens of
// round trips on cold start and avoids revalidating them on chapter changes.
const scripts=[];
let html=read("index.html").replace(/<script src="\.\/([^"?]+)(?:\?[^"]*)?"><\/script>\s*/g,(_,file)=>{
  if(file!=="coast/vfx/fields.js")scripts.push(file);
  return "";
});
if(!scripts.includes("coast/app.js")||!scripts.includes("coast/delivery.js"))throw Error("Missing game entry");
// In the concatenated game, document.write would run the inserted scripts
// after the entire game. Put the shader definitions before their consumers.
const haart=read("coast/assets/haart-vfx/surfaces.js").replace(/"data:image\/webp;base64,([^"]+)"/,
  (_,data)=>JSON.stringify(emit("spell-book","webp",Buffer.from(data,"base64"))));
const supply=read("coast/supply-art.js");
const atlas=/"data:image\/webp;base64,([^"]+)"/.exec(supply);
const paint=Buffer.from(atlas[1],"base64");
catalog.supply=emit("map","webp",paint);
const small=await sharp(paint).resize(160).webp({quality:84}).toBuffer();
const bundle=scripts.map(file=>{
  // The loopback play server loads the current checkout ahead of this bundle.
  // A static deployment always uses its own embedded configuration.
  if(file==="coast/config/tables-data.js")return 'if(location.hostname!=="127.0.0.1"||!globalThis.CoastProjectTables){\n'+read(file)+'\n}';
  if(file==="coast/region-entry.js")return [haart,read("coast/vfx/haart.js"),read(file)].join("\n;\n");
  if(file==="coast/supply-art.js")return supply.replace(atlas[1],small.toString("base64"));
  return read(file);
}).join("\n;\n");
// The terrain and audio workers serialize named functions. Keep their
// identifiers and the original classic-script global scope intact.
const compact=source=>transformSync(source,{minifyWhitespace:true,minifySyntax:true,
  charset:"utf8",target:"es2022",legalComments:"inline"}).code;
const js=emit("game","js",compact(bundle));
// Preserve the cascade. These sheets originally resolved URLs from coast/.
const styles=[];
html=html.replace(/<link rel="stylesheet" href="\.\/(coast\/[^/?"]+\.css)(?:\?[^"]*)?">\s*/g,(_,file)=>{
  styles.push(read(file).replace(/url\((["']?)(?:\.\/)?assets\//g,"url($1../coast/assets/"));
  return "";
});
if(!styles.length||html.includes('rel="stylesheet"'))throw Error("Unexpected stylesheet layout");
const styled=styles.join("\n").replace(/\.\.\/coast\/assets\/dialogue\/fonts\/(\w+)\.woff2/g,(_,id)=>
  emit("dialogue-"+id,"woff2",readFileSync(join(root,"coast/assets/dialogue/fonts",id+".woff2"))).split("/").at(-1)
).replace(/url\("\.\.\/coast\/assets\/([^"]+)\.webp"\)/g,(url,id)=>{
  if(!catalog.hud[id])return url;
  return 'var(--sheet-'+id.replaceAll("/","-")+','+url+')';
});
const sheets=entries=>Object.entries(entries).map(([id,url])=>
  '--sheet-'+id.replaceAll("/","-")+':url("'+url.split("/").at(-1)+'")').join(";");
const css=emit("game","css",styled+'\n:root{'+sheets(catalog.dense)+'}\n@media(max-resolution:2dppx){:root{'+sheets(catalog.hud)+'}}\n');
html=html.replace("</head>",'<link rel="preload" as="script" fetchpriority="high" href="'+js+'">\n<link rel="stylesheet" href="'+css+'">\n</head>');
// Keep a failed first script from leaving a permanent loading screen.
function watchEntry(){
  const status=document.getElementById("loading");
  const waiting=setTimeout(()=>{
    if(!window.CoastDelivery&&!status.hidden)status.textContent="正在载入游戏程序…";
  },4500);
  function check(e){
    if(e.target?.id!=="grande-entry")return;
    clearTimeout(waiting);
    window.removeEventListener("error",check,true);
    window.removeEventListener("load",check,true);
    if(e.type!=="error")return;
    const retry=document.createElement("button");
    status.textContent="游戏程序载入失败。";
    retry.type="button";retry.textContent="重新载入";
    retry.onclick=()=>location.reload();
    status.append(retry);
  }
  window.addEventListener("error",check,true);
  window.addEventListener("load",check,true);
}
html=html.replace("</body>",'<script>window.CoastCatalog='+JSON.stringify(catalog)+'</script>\n<script>'+
  compact('('+watchEntry+')();')+'</script>\n<script id="grande-entry" src="'+js+'"></script>\n</body>');
writeFileSync(join(out,"index.html"),html);
const worker='const entryHTML='+JSON.stringify(html)+',requiredFiles='+JSON.stringify([js,css])+';\n';
writeFileSync(join(out,"entry-worker.js"),worker+read("tools/web-shell.js"));
console.log("Web export ready",Object.keys(catalog.models).length,"model packages,",Object.keys(catalog.music).length,"music tracks.");
