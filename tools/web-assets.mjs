// Public entry points and the packets they request after boot. A checkout,
// a source archive and an unstaged playtest must use the same manifest.
import {createHash} from "node:crypto";
import {lstatSync,readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {join,posix} from "node:path";
import {runInNewContext} from "node:vm";

export const pages=["arenas.html","atelier.html","bestiary.html","crosswake.html",
  "gm.html","meridian.html","reaches.html","vfx.html","demo-rift/index.html","demo-sanctum/index.html"];

export const models=["knibbs","knibbs-field","tide-star","tide-blade","knibbs-grips",
  "ric","ric-field","ric-grips","ric-seal","ric-gift","ric-domain",
  "haart","haart-field","haart-grips","haart-grips-field","isles","harbor","harbor-field",
  "plorant/actors-light","plorant/actors-full","plorant/city-light","plorant/city-full",
  "harbor-homes","guild-hall","harbor-works","plorant/homes-exterior","plorant/homes-interior","guild-rooms","north-homes",
  "north-ebisdo/full","north-ebisdo/light","grande-wards","grande-prism-lamp","waypoint/light","waypoint/full"];

// Leave the existing query (including the caller's version) and fragment intact.
export const revision=bytes=>createHash("sha256").update(bytes).digest("hex").slice(0,12);
export function withRevision(src,hash){
  const end=src.indexOf("#"),url=end<0?src:src.slice(0,end),fragment=end<0?"":src.slice(end);
  const start=url.indexOf("?");
  if(start<0)return url+"?rev="+hash+fragment;
  const query=url.slice(start),key=/(^\?rev=|&rev=)[^&]*/;
  return url.slice(0,start)+(key.test(query)?query.replace(key,"$1"+hash):query+"&rev="+hash)+fragment;
}
export function pageAssets(page,html,visit){
  return html.replace(/(<(?:script\b[^>]*?\bsrc|link\b[^>]*?\bhref)\s*=\s*["'])((?:\.\.?\/)?[\w./-]+\.(?:js|css))(\?[^#'"]*)?(?=[#'"])/gi,
    (tag,start,path,query="")=>{
      const hash=visit(posix.join(posix.dirname(page),path));
      return hash?start+withRevision(path+query,hash):tag;
    });
}

export function webAssets(root,templates){
  const read=file=>readFileSync(join(root,file),"utf8");
  const require=createRequire(join(root,"index.html"));
  const files=new Set(["vendor/LICENSE","vendor/three.core.min.js","vendor/three.module.min.js","demo-rift/three.file.min.js",
    "coast/config/table-sheet.js","coast/table-grid.js","coast/table-grid.css","coast/vfx/haart.js"]);
  function group(folder,names,ext=".js"){
    for(const name of names)files.add(folder+"/"+name+ext);
  }
  const assets=(folder,names,ext)=>group("coast/assets"+(folder?"/"+folder:""),names,ext);
  for(const page of ["index.html",...pages]){
    pageAssets(page,templates?.get(page)??read(page),file=>{files.add(file);});
  }
  // The entry embeds the loading font and generates four hashed covers.
  files.delete("coast/loading.css");
  files.add("coast/assets/loading/OFL-NotoSerifSC.txt");
  for(const file of files){
    if(!file.endsWith(".css"))continue;
    for(const [,url] of read(file).matchAll(/url\(\s*["']?([\w./-]+\.(?:webp|png|jpg|woff2|svg))(?=[?'")])/gi)){
      files.add(posix.join(posix.dirname(file),url));
    }
  }

  // Keep the same originals for classic-script fallback and packed delivery.
  assets("",models,".glb.js");
  // The loader builds these names at runtime. Check both LODs before any
  // output is replaced, even if only the first one is requested at spawn.
  if(files.has("coast/wild-fauna.js")){
    const fauna={};
    runInNewContext(read("coast/wild-fauna.js"),fauna);
    for(const key of fauna.WildFauna.keys)assets("wild",[key+"-far",key+"-near"]);
  }
  assets("",["atlas-regions","shore_tex","sea-hide","brute-gear","guild-hide","haart-vfx/surfaces","meridian/atelier"]);
  group("coast/vfx",["flow","pyro","scar"],".png");
  group("coast/crosswake",["actors/sia","actors/sia.glb","court/mooring.glb"]);
  group("coast/crosswake/relics",["blade","cut","tide"],".webp");
  const tables={};
  runInNewContext(read("coast/config/tables-data.js"),tables);
  assets("cards",Object.keys(tables.GrandeData.skills),".webp");
  assets("",["haart-portrait","north-ebisdo/concepts/broker","north-ebisdo/concepts/envoy"],".webp");
  assets("collection",["knibbs","knibbs-blade","knibbs-wand","ric","ric-blade","ric-spear","haart-wand","haart-blade"],".webp");
  assets("dialogue",["haart","haart-story","herald","herald-story","hunter","hunter-story","informant","informant-story",
    "knibbs","knibbs-beats","knibbs-story","ric","ric-beats","ric-story","ne-broker","ne-envoy"],".webp");
  assets("dialogue/fonts",["OFL-LXGW","OFL-NotoSansSC"],".txt");
  for(const region of ["guild","lusgate","north-ebisdo","plorant","port"])assets("music",["battle","field","scene"].map(id=>region+"-"+id),".mp3.js");

  for(const tier of ["light","full"]){
    assets("city/"+tier,["aisle","arbor","arches","balcony","banner","booth","canopy","clay","clockface","cottage",
      "crag","cypress","doors","dormer","elm","entry","fort","grove","hearth","industry","interior","lower","outcrop",
      "panel","pines","ridge","roof","sign","spire","upper","wagon","wings"]);
    assets("meridian",["archive","gate","lancet","pediment","rooms/botany","rooms/cabin","rooms/chimney","swatches"],"-"+tier+".js");
    assets("plorant",["ground","soil"],"-"+tier+".js");
    assets("reaches",["academic","material"],"-"+tier+".js");
  }
  assets("reaches",["distant","alley","court","kit","marble","market","mineral","plaza","plorant-fixtures"]);
  for(const {id} of require("./coast/reaches/design.js").catalogue){
    assets("reaches",[id]);
    if(id!=="plorant")assets("reaches",[id+"-terrain"]);
  }

  // Mirror scene.js's table merge, including the masonry arch replacement.
  const sets=["streets","civic","trim","chime","neighbors"];
  group("coast/lusgate",["scene","clouds","aqueduct","layout","town","drapes","returns","fixtures","interiors","street-lod",...sets]);
  group("coast/lusgate/mesh",["atlas-image","cliff","leaves","levels","list","list-b","meadow-mask","meadow-uv","paving-map","sky.jpg","street-indices"]);
  const window={};
  runInNewContext(read("coast/lusgate/mesh/list.js"),{window});
  const list=window.LusgateList;
  for(const name of sets)Object.assign(list,require("./coast/lusgate/"+name+".js").assets);
  group("coast/lusgate/mesh",Object.keys(list).map(k=>k==="arch"?"arch-b":k),".glb.js");
  return files;
}

// Check the entire manifest before replacing a generated site. Never follow a
// link in a parent directory or export a hidden file (including save history).
export function checkAssets(root,files){
  const folders=new Set();
  for(const file of files){
    let path=root;
    for(const part of file.split("/")){
      if(!/^[\w-][\w.-]*$/.test(part))throw Error("Invalid web asset "+file);
      path=join(path,part);
      const final=path===join(root,file);
      if(!final&&folders.has(path))continue;
      const stat=lstatSync(path,{throwIfNoEntry:false});
      if(!stat||stat.isSymbolicLink()||!(final?stat.isFile()&&stat.size:stat.isDirectory()))
        throw Error("Missing or invalid web asset "+file);
      if(!final)folders.add(path);
    }
  }
}
