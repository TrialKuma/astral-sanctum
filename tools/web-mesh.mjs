// Derive a transient first-view mesh from the original tier. Do not weld UV
// seams, reskin, change the bones, or bake a posed copy. The exact geometry
// replaces this LOD after the player can already move.
import {MeshoptSimplifier as simplify} from "meshoptimizer";

const typed={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const lanes={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};
const prefix=/^(?:isles|harbor(?:-field)?|knibbs(?:-field|-grips)?|tide-(?:star|blade)|ric(?:-field|-grips|-domain|-seal|-gift)?|haart(?:-field)?)$/;

// On the gloves almost every face has its own UV island. Reducing the
// position mesh alone would interpolate between unrelated parts of the
// texture. For each reduced face choose a nearby source triangle incident
// on one of its corners, then copy all three UVs as a unit. Skin weights,
// normals and the open-hand morph still come from the retained vertices.
function gloveCorners(input,positions,reduced){
  const first=new Map(),links=new Int32Array(input.length);
  const key=i=>positions[3*i]+","+positions[3*i+1]+","+positions[3*i+2];
  for(let i=0;i<input.length;i++){
    const k=key(input[i]);
    links[i]=first.get(k)??-1;first.set(k,i);
  }
  const dist=(a,b)=>(positions[3*a]-positions[3*b])**2+
    (positions[3*a+1]-positions[3*b+1])**2+(positions[3*a+2]-positions[3*b+2])**2;
  const uv=new Uint32Array(reduced.length);
  for(let i=0;i<reduced.length;i+=3){
    let best=Infinity;
    for(let j=0;j<3;j++){
      const a=reduced[i+j],b=reduced[i+(j+1)%3],c=reduced[i+(j+2)%3];
      for(let k=first.get(key(a));k>=0;k=links[k]){
        const start=k-k%3,b1=input[start+(k+1)%3],c1=input[start+(k+2)%3];
        const loss=dist(b,b1)+dist(c,c1);
        if(loss>=best)continue;
        best=loss;uv[i+j]=input[k];uv[i+(j+1)%3]=b1;uv[i+(j+2)%3]=c1;
      }
    }
  }
  return uv;
}
export async function firstMesh(id,source,bin){
  if(!prefix.test(id))return;
  await simplify.ready;
  const doc=structuredClone(source);
  const chunks=[bin];
  let length=bin.length;
  // Some GLBs share an interleaved view, e.g. the field harbour kit.
  function read(i){
    const a=source.accessors[i],v=source.bufferViews[a.bufferView],C=typed[a.componentType];
    const width=lanes[a.type],step=(v.byteStride||width*C.BYTES_PER_ELEMENT)/C.BYTES_PER_ELEMENT;
    const offset=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0);
    const input=new C(bin.buffer,offset,(a.count-1)*step+width);
    if(step===width)return input;
    const out=new C(a.count*width);
    for(let j=0;j<a.count;j++)for(let d=0;d<width;d++)out[j*width+d]=input[j*step+d];
    return out;
  }
  function write(i,values){
    const a=doc.accessors[i],width=lanes[a.type],start=length;
    const data=Buffer.from(values.buffer,values.byteOffset,values.byteLength),padding=Buffer.alloc((-data.length)&3);
    chunks.push(data,padding);
    length+=data.length+padding.length;
    a.bufferView=doc.bufferViews.push({buffer:0,byteOffset:start,byteLength:data.length})-1;
    a.byteOffset=0;
    a.count=values.length/width;
    if(values instanceof Uint16Array&&width===1)a.componentType=5123;
    if(a.min||a.max){
      a.min=Array(width).fill(Infinity);a.max=Array(width).fill(-Infinity);
      for(let j=0;j<values.length;j++){
        const k=j%width;
        a.min[k]=Math.min(a.min[k],values[j]);a.max[k]=Math.max(a.max[k],values[j]);
      }
    }
  }
  const jackets=new Map(doc.nodes.filter(n=>n.extras?.sleeveIndices).map(n=>[n.mesh,n]));
  const changed=[];
  function channels(p){
    const result=[...Object.entries(p.attributes)];
    for(const target of p.targets||[])result.push(...Object.entries(target));
    return result;
  }
  const seen=new Set(),shared=new Set();
  for(const m of doc.meshes)for(const p of m.primitives)for(const i of [p.indices,...channels(p).map(a=>a[1])]){
    if(seen.has(i))shared.add(i);
    seen.add(i);
  }
  for(const [mesh,m] of source.meshes.entries())for(const [part,p] of m.primitives.entries()){
    // Ric's jacket has an authored split for the closed-hand draw range.
    if(p.indices==null||(p.mode??4)!==4||source.accessors[p.indices].count<240)continue;
    const jacket=jackets.get(mesh);
    const attrs=channels(p);
    if([p.indices,...attrs.map(a=>a[1])].some(i=>shared.has(i)||source.accessors[i].sparse))continue;
    const indices=Uint32Array.from(read(p.indices)),positions=Float32Array.from(read(p.attributes.POSITION));
    const count=positions.length/3;
    const uv=p.attributes.TEXCOORD_0,normal=p.attributes.NORMAL;
    const includeUV=uv!=null,includeNormals=normal!=null;
    const weights=[...(includeUV?[.65,.65]:[]),...(includeNormals?[.014,.014,.014]:[])];
    const stride=weights.length,features=new Float32Array(count*stride);
    function attribute(i,offset,width){
      const data=read(i),a=source.accessors[i];
      const factor=a.normalized?1/({5120:127,5121:255,5122:32767,5123:65535}[a.componentType]):1;
      for(let j=0;j<count;j++)for(let d=0;d<width;d++)features[j*stride+offset+d]=data[j*width+d]*factor;
    }
    if(includeUV)attribute(uv,0,2);
    if(includeNormals)attribute(normal,includeUV?2:0,3);
    const world=id==="isles"||id.startsWith("harbor");
    const hand=!!p.targets?.length||id.includes("grips");
    const aim=world?Math.max(80,indices.length*.10):hand?1200:Math.min(7000,Math.max(140,indices.length*.07));
    const goal=3*Math.floor(aim);
    if(goal>=indices.length)continue;
    const glove=(id==="knibbs"||id==="knibbs-field")&&hand&&includeUV;
    if(glove)weights[0]=weights[1]=0;
    // Preserve the complete right hand at the end of the jacket index
    // buffer. The grip toggles those triangles without hiding the sleeve.
    const split=jacket?.extras.sleeveIndices;
    if(jacket&&(m.primitives.length!==1||split%3||split>=indices.length))throw Error("Invalid sleeve split "+id);
    const surface=jacket?indices.subarray(0,split):indices;
    let [reduced]=stride?simplify.simplifyWithAttributes(surface,positions,3,features,stride,weights,null,goal,
      glove?.023:world?.012:.008,glove?["Permissive"]:[]):
      simplify.simplify(surface,positions,3,goal,.008);
    if(jacket){
      if(!reduced.length)continue;
      const all=new Uint32Array(reduced.length+indices.length-split);
      all.set(reduced);all.set(indices.subarray(split),reduced.length);
      jacket.extras.fullSleeveIndices=split;
      jacket.extras.sleeveIndices=reduced.length;
      reduced=all;
    }
    const corners=glove&&gloveCorners(indices,positions,reduced);
    const [remap,total]=glove?[null,reduced.length]:simplify.compactMesh(reduced);
    if(total===0||total>count||reduced.length===0)continue;
    write(p.indices,glove?Uint16Array.from(reduced,(_,i)=>i):total<=65535?Uint16Array.from(reduced):reduced);
    for(const [kind,i] of attrs){
      const a=source.accessors[i],width=lanes[a.type],raw=read(i),compact=new raw.constructor(total*width);
      // Keep the same component types as the final geometry so that no
      // additional shader permutation is linked when detail is restored.
      const precision=kind==="NORMAL"?512:kind==="WEIGHTS_0"?4096:kind==="POSITION"?(world?1024:32768):16384;
      for(let k=0;k<(glove?total:count);k++){
        const j=glove?(i===uv?corners[k]:reduced[k]):k;
        const dst=glove?k:remap[j];
        if(dst>=total)continue;
        for(let d=0;d<width;d++){
          const x=raw[j*width+d];
          compact[dst*width+d]=a.componentType===5126?Math.round(x*precision)/precision:x;
        }
      }
      write(i,compact);
    }
    changed.push([mesh,part]);
  }
  if(!changed.length)return;
  doc.asset.extras={...doc.asset.extras,firstMesh:{id,changed}};
  return {doc,bin:Buffer.concat(chunks)};
}
