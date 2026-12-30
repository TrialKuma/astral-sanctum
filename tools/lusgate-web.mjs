// The local build can read the original Pixal exports from file://. For
// the web, copy the same scene, UVs, materials, animations and LOD indices
// into small, individually cacheable transfers. No base64 on the network.
import {runInNewContext} from "node:vm";
import {createHash} from "node:crypto";
import {gzipSync} from "node:zlib";
import sharp from "sharp";
import {firstMesh} from "./web-mesh.mjs";

const dims={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
const sizes={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};

// UV seams repeat many positions and normals. Reference the preceding
// occurrence *within this attribute*, without welding or reordering vertices.
// Positions use the existing web grid. Normals retain all signed 16 bits.
function repeatTriples(input,encoded,count,stride){
  const position=stride===12,Type=position?Float32Array:Int16Array;
  const src=new Type(input.buffer,input.byteOffset,input.length/Type.BYTES_PER_ELEMENT);
  const seen=new Map(),values=new Int16Array(count*3),out=Buffer.alloc(input.length);
  let n=0;
  for(let j=0,k=0;j<count;j++,k+=position?3:4){
    const x=position?Math.round(src[k]*4096):src[k];
    const y=position?Math.round(src[k+1]*4096):src[k+1];
    const z=position?Math.round(src[k+2]*4096):src[k+2];
    if(position?(x!==(x<<16>>16)||y!==(y<<16>>16)||z!==(z<<16>>16)):src[k+3]!==0)return;
    const key=(x*65536+y)*65536+z,prev=seen.get(key);
    if(prev!==undefined&&j-prev<=65535){
      out[j]=j-prev;out[j+count]=(j-prev)>>>8;
    }else{
      values[3*n]=x;values[3*n+1]=y;values[3*n+2]=z;n++;
    }
    seen.set(key,j);
  }
  if(n>count*.82)return;
  // Zero reference means a new literal. Store signed, wrapping deltas
  // separately for each component, in low and high byte planes.
  for(let d=0;d<3;d++){
    let prev=0,at=2*count+2*d*n;
    for(let k=d;k<n*3;k+=3,at++){
      const value=values[k],delta=(value-prev)<<16>>16;
      const code=(delta<<1)^(delta>>15);
      out[at]=code;out[at+n]=code>>>8;
      prev=value;
    }
  }
  if(gzipSync(out,{level:5}).length+2048<gzipSync(encoded,{level:5}).length)return {out,n};
}

// Work in whole attribute units before byte shuffling. Bound position
// error to 0.125 mm on the world mesh and UV error to < 0.04 texels at
// 4K. Use the same grid for adjacent pieces. Never quantize skinning,
// timestamps, node transforms, or indices.
function encode(doc,chunks,key){
  const original=key==="hill"?chunks.slice():null;
  const roles=new Map(),seen=new Set(),columns=[],fixed=[],planar=[],repeated=[];
  for(const m of doc.meshes)for(const p of m.primitives){
    for(const [role,i] of Object.entries(p.attributes))roles.set(i,role);
  }
  for(const [n,a] of doc.accessors.entries()){
    const i=a.bufferView,v=doc.bufferViews[i],lane=dims[a.type];
    if(!v||!lane||v.byteLength<256||seen.has(i))continue;
    seen.add(i);
    const stride=v.byteStride||lane*sizes[a.componentType];
    if(!stride||v.byteLength%stride)continue;
    const role=roles.get(n)||"";
    // The surveyed ground's two secondary UVs are planar projections.
    // Verify every sample, then transmit the transforms once. A future
    // non-planar chart simply takes the normal attribute path.
    if(key==="hill"&&(role==="TEXCOORD_1"||role==="TEXCOORD_2")){
      const scale=role==="TEXCOORD_1"?[.170357751,-.0143100511,0,.015819209,.188323917,0]:[1/368,0,190/368,0,1/368,181/368];
      const pos=doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION].bufferView;
      const read=b=>new Float32Array(b.buffer,b.byteOffset,b.length/4);
      const xyz=read(original[pos*2]),uv=read(chunks[i*2]);
      let err=0;
      for(let j=0;j<a.count;j++){
        const x=xyz[3*j],z=xyz[3*j+2];
        err=Math.max(err,Math.abs(uv[j*2]-(scale[0]*x+scale[1]*z+scale[2])),
          Math.abs(uv[j*2+1]-(scale[3]*x+scale[4]*z+scale[5])));
      }
      if(err<.00003){
        planar.push([i,pos,...scale]);
        chunks[2*i]=Buffer.alloc(v.byteLength);
        continue;
      }
    }
    const step=role==="POSITION"?4096:role==="NORMAL"?2048:role.startsWith("TEXCOORD_")?65536:0;
    const input=chunks[2*i],bytes=Buffer.allocUnsafe(input.length);
    const exact=!(step&&a.componentType===5126&&stride===lane*4&&!a.byteOffset&&v.byteLength===a.count*stride);
    if(!exact){
      const floats=new Float32Array(input.buffer,input.byteOffset,input.length/4);
      let k=0;
      for(let j=0;j<lane;j++){
        let prev=0;
        for(let b=j;b<floats.length;b+=lane){
          const value=Math.round(floats[b]*step);
          if(!Number.isSafeInteger(value)||Math.abs(value)>0x3fffffff)throw Error("Lusgate attribute out of bounds");
          const diff=value-prev,code=(diff<<1)^(diff>>31);
          prev=value;
          bytes[k]=code;
          bytes[k+a.count]=code>>>8;
          bytes[k+2*a.count]=code>>>16;
          bytes[k+3*a.count]=code>>>24;
          k++;
        }
        k+=3*a.count;
      }
    }else{
      let b=0;
      for(let j=0;j<stride;j++){
        let last=0;
        for(let k=j;k<input.length;k+=stride){
          bytes[b++]=input[k]-last;last=input[k];
        }
      }
    }
    if(lane===3&&a.count>=2500&&!a.sparse&&!a.byteOffset&&v.byteLength===a.count*stride&&
       ((role==="POSITION"&&!exact)||(role==="NORMAL"&&a.componentType===5122&&stride===8))){
      const rows=repeatTriples(input,bytes,a.count,stride);
      if(rows){
        repeated.push([i,stride,rows.n]);
        chunks[2*i]=rows.out;
        continue;
      }
    }
    if(exact)columns.push([i,-stride]);
    else fixed.push([i,lane,step]);
    chunks[2*i]=bytes;
  }
  doc.asset.extras={...doc.asset.extras};
  if(columns.length)doc.asset.extras.transferColumns=columns;
  if(fixed.length)doc.asset.extras.transferFixed=fixed;
  if(planar.length)doc.asset.extras.transferPlanar=planar;
  if(repeated.length)doc.asset.extras.transferRepeat=repeated;
}

// Only draw an interim mesh where no assembly code reads particular
// vertices. Skin weights, reused stair profiles and the water channel keep
// their complete geometry. Near the camera the exact scan replaces each
// travel mesh, using the original shared materials and existing instances.
const progressive=new Set([
  "arch","watch","belfry","cornice","deck","gate","balcony","window","threshold","west","niche",
  "pine","cypress","lantern","portal","town","terrace","lu-trough","lu-fence",
  "lu-bench","lu-spring","lu-hall","lu-stamp","lu-pot","lu-treeseat","lu-loggia",
  "lu-awning","lu-compass","lu-stud"
]);
function streetIndex(stream,points,length){
  if(!stream||points!==stream[0]||length!==stream[1])return;
  const [,,count,data]=stream,src=Buffer.from(data,"base64");
  const indices=new Uint32Array(count);
  let at=0,vertex=0;
  for(let i=0;i<count;i++){
    let b,delta=0,shift=0;
    do{
      if(at>=src.length||shift>28)throw Error("Invalid street LOD");
      b=src[at++];delta|=(b&127)<<shift;shift+=7;
    }while(b&128);
    vertex+=(delta>>>1)^-(delta&1);
    if(vertex<0||vertex>=points)throw Error("Street LOD outside scan");
    indices[i]=vertex;
  }
  if(at!==src.length)throw Error("Unexpected street index data");
  return indices;
}
async function travelMesh(key,source,bin,street){
  if(!progressive.has(key)&&key!=="hill")return;
  const hill=key==="hill";
  return firstMesh("lusgate/"+key,source,bin,{
    ratio:hill?.19:.15,
    reduce(simplifier,{surface,positions,features,stride,weights,goal,part}){
      // Props with thin rails and open shelving keep their authored
      // distance surface. A position-only collapse can jump UV islands.
      const authored=streetIndex(street?.[part],positions.length/3,surface.length);
      if(authored)return [authored];
      if(hill){
        // Keep a tight, absolute error budget on the walking surface.
        // Most of the island scan is a flat undersea skirt.
        for(let i=0;i<weights.length;i++)weights[i]=i<2?.002:.0004;
        let n=0;
        for(let i=0;i<surface.length;i+=3){
          const a=surface[i],b=surface[i+1],c=surface[i+2];
          if(Math.max(positions[3*a+1],positions[3*b+1],positions[3*c+1])< -22)continue;
          surface[n++]=a;surface[n++]=b;surface[n++]=c;
        }
        surface=surface.subarray(0,n);
        return simplifier.simplifyWithAttributes(surface,positions,3,features,stride,weights,null,goal,.022,["ErrorAbsolute"]);
      }
      if(!stride)return simplifier.simplify(surface,positions,3,goal,.002);
      for(let i=0;i<weights.length;i++)weights[i]=i<2?.16:.008;
      return simplifier.simplifyWithAttributes(surface,positions,3,features,stride,weights,null,goal,.006,key==="town"||key==="terrace"?[]:["Permissive"]);
    }
  });
}

// Free replaced source views while preserving references to interleaved
// attributes and images. Unreferenced bytes must not travel with the LOD.
function repack(key,doc,bin,images,buf,n,lod){
    let length=0;
    const chunks=[],views=[],taken=new Map();
    function copy(i){
      if(taken.has(i))return taken.get(i);
      const v=doc.bufferViews[i],start=v.byteOffset||0;
      const data=images.get(i)||bin.subarray(start,start+v.byteLength);
      if(!images.has(i)&&data.length!==v.byteLength)throw Error("Truncated Lusgate model "+key);
      const k=views.push({...v,byteOffset:length,byteLength:data.length})-1;
      const pad=(-data.length)&3;
      chunks.push(data,Buffer.alloc(pad));length+=data.length+pad;
      taken.set(i,k);
      return k;
    }
    for(const a of doc.accessors){
      if(a.bufferView!=null)a.bufferView=copy(a.bufferView);
      if(a.sparse)for(const v of [a.sparse.indices,a.sparse.values])v.bufferView=copy(v.bufferView);
    }
    for(const img of doc.images||[])if(img.bufferView!=null)img.bufferView=copy(img.bufferView);
    doc.bufferViews=views;
    doc.buffers[0].byteLength=length;
    // Inspect projection inputs before replacing the position stream.
    encode(doc,chunks,key);
    if(lod)doc.asset.extras.lusgateLOD=lod;
    const json=Buffer.from(JSON.stringify(doc)),pad=Buffer.alloc((-json.length)&3,32);
    const head=Buffer.from(buf.subarray(0,20)),body=Buffer.from(buf.subarray(20+n,28+n));
    head.writeUInt32LE(28+json.length+pad.length+length,8);
    head.writeUInt32LE(json.length+pad.length,12);
    body.writeUInt32LE(length,0);
    const asset=Buffer.concat([head,json,pad,body,...chunks]);
    return {bytes:gzipSync(asset,{level:5}),size:asset.length};
}

export async function packLusgate(read,emit,keys){
  const window={LusgateAssets:{},LusgateLevels:{}},maps=new Map(),packs={};
  const mesh=k=>"coast/lusgate/mesh/"+k+".glb.js";
  runInNewContext(read("coast/lusgate/mesh/street-indices.js"),{window});
  const parcels=new Map();
  const parents=new Set(["town","terrace"]);
  const farHouse=new Set(["backs","vista","ridge","backlane"]);
  const paint=async(source,mimeType,key)=>{
    const edge=farHouse.has(key)?160:/^(town|terrace)$/.test(key)?1536:
      key==="lu-pergola"?1280:/^(hill|grass|lu-horse|lu-surveyor|lu-keeper|lu-hostler|lu-groom)$/.test(key)?640:384;
    const file=sharp(source),{width,height}=await file.metadata();
    if(Math.max(width,height)<=edge||source.length<18000)return {first:source};
    const first=await file.resize({width:edge,height:edge,fit:"inside",withoutEnlargement:true})
      .webp({quality:edge>512?88:82,alphaQuality:100}).toBuffer();
    if(first.length>=source.length*.9)return {first:source};
    return {first,url:emit("lu-map",mimeType.slice(6),source)};
  };
  for(const key of [...parents,...keys.filter(k=>!parents.has(k))]){
    const src=read(mesh(key==="arch"?"arch-b":key));
    const prefix='window.LusgateAssets["'+key+'"]="';
    let code;
    if(src.startsWith(prefix)&&src.indexOf('"',prefix.length)===src.length-3&&src.endsWith('";\n')){
      code=src.slice(prefix.length,-3);
    }else{
      // The six house exports assemble a common atlas in classic scripts.
      // The horse script also carries a separate authored distance index.
      runInNewContext(src,{window});
      code=window.LusgateAssets[key];
      delete window.LusgateAssets[key];
    }
    const buf=Buffer.from(code,"base64");
    if(buf.readUInt32LE(0)!==0x46546c67||buf.readUInt32LE(8)!==buf.length)throw Error("Invalid Lusgate model "+key);
    const n=buf.readUInt32LE(12),doc=JSON.parse(buf.subarray(20,20+n)),bin=buf.subarray(28+n);
    const images=new Map();
    for(const img of doc.images||[]){
      const v=doc.bufferViews[img.bufferView];
      if(!v)throw Error("Missing Lusgate material "+key);
      const start=v.byteOffset||0,source=bin.subarray(start,start+v.byteLength);
      const hash=(farHouse.has(key)?"far:":"")+createHash("sha256").update(source).digest("hex");
      if(!maps.has(hash))maps.set(hash,await paint(source,img.mimeType,key));
      const {first,url}=maps.get(hash);
      if(url){
        img.mimeType="image/webp";
        img.extras={...img.extras,originalMap:url};
        images.set(img.bufferView,first);
      }
    }
    const first=await travelMesh(key,doc,bin,window.LusgateStreetLevels[key]),lod=window.LusgateLevels[key];
    const reduced=first?.doc;
    if(key==="hill"&&reduced)delete reduced.asset.extras.firstMesh;
    const {bytes,size}=repack(key,reduced||doc,first?.bin||bin,images,buf,n,reduced?null:lod);
    const entry=packs[key]={bytes:bytes.length,size};
    if(reduced&&key!=="hill"){
      const full=repack(key,doc,bin,images,buf,n);
      entry.detail={url:emit("lu-detail-"+key,"bin",full.bytes),bytes:full.bytes.length,size:full.size};
    }
    parcels.set(key,bytes);
  }
  // A few HTTP requests per district instead of a round trip for every
  // trim. Keep indoor-only meshes out of all outdoor transfers.
  const rooms=new Set(["lu-inner-terrace","lu-inner-town","lu-bed","lu-dresser","lu-cartography","lu-panorama"]);
  const priority=["hill","arch","plinth","town","terrace","watch"];
  const order=[...priority,...keys.filter(k=>!priority.includes(k)).sort((a,b)=>packs[b].bytes-packs[a].bytes)];
  const result={};
  for(const room of [false,true]){
    let bytes=0,group=[];
    const finish=()=>{
      if(!group.length)return;
      const url=emit(room?"lu-room":"lu-street","bin",Buffer.concat(group.map(k=>parcels.get(k))));
      for(const k of group)result[k]={...packs[k],url,total:bytes};
      group=[];bytes=0;
    };
    for(const k of order){
      if(rooms.has(k)!==room)continue;
      if(bytes+packs[k].bytes>2600000)finish();
      packs[k].start=bytes;
      packs[k].room=room;
      bytes+=packs[k].bytes;
      group.push(k);
    }
    finish();
  }
  // Keep the byte-efficient bins, but expose them to the download queue
  // in scene construction order. Several early GLBs share the last bin.
  return Object.fromEntries([...new Set([...priority,...keys])].map(k=>[k,result[k]]));
}
