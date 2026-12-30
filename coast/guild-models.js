"use strict";

// Both quality tiers use offline reductions of the same local source meshes.
// Positions and UVs use 16-bit normalized coordinates, normals signed 8-bit,
// and the last bytes are the baked WebP. Classic script works over file:// too.
globalThis.GuildPackets=Object.create(null);
function guildModels(T,detail,platform=CoastPlatform.browser){
  const {assets}=platform;
  const cache=new Map(),waiting=new Map();
  let decorate,version=0;
  async function read(id){
    if(globalThis.CoastDelivery?.catalog?.city){
      try{
        const scan=await CoastDelivery.city(detail,id);
        if(scan)return scan;
      }catch(error){
        if(error.transferFailed)throw error;
        // A stale CDN entry can still use the individual offline packet.
      }
    }
    const revision=(id==="roof"||id==="interior")&&/^https?:$/.test(platform.location?.protocol)?"?v=tavern-1230":"";
    try{await assets.script("./coast/assets/city/"+detail+"/"+id+".js"+revision);}
    catch(cause){throw Error("城市模型无法载入 "+id,{cause});}
    const [nv,nt,text,source]=GuildPackets[id];delete GuildPackets[id];
    const b=assets.base64(text);
    return {nv,nt,b,source};
  }
  async function decode(id){
    const {nv,nt,b,source,map:original}=await read(id);
    const g=new T.BufferGeometry();
    const pos=new Uint16Array(b.buffer,0,nv*3),v=new Float32Array(3*nv);
    for(let i=0;i<v.length;i++)v[i]=pos[i]/65535-(i%3===1?0:.5);
    g.setAttribute("position",new T.BufferAttribute(v,3));
    g.setAttribute("uv",new T.BufferAttribute(new Uint16Array(b.buffer,nv*6,nv*2),2,true));
    g.setIndex(new T.BufferAttribute(new Uint16Array(b.buffer,nv*10,nt*3),1));
    g.setAttribute("normal",new T.BufferAttribute(new Int8Array(b.buffer,nv*10+nt*6,nv*3),3,true));
    g.computeBoundingSphere();
    const blob=assets.blob([b.subarray(nv*13+nt*6)],"image/webp");
    const map=await assets.withURL(blob,url=>new T.TextureLoader().loadAsync(url));
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=detail==="full"?4:2;
    if(original)CoastDelivery.whenUsed(original,[map]);
    const mat=new T.MeshStandardMaterial({map,roughness:.88,metalness:.015,emissiveMap:map,
      emissive:id==="sign"?0xeb93ff:0x737070,side:T.DoubleSide});
    mat.name=source+" · "+id;
    if(decorate)decorate(mat);
    cache.set(id,{g,mat});version++;
  }
  function request(id){
    if(!waiting.has(id))waiting.set(id,decode(id).catch(e=>{waiting.delete(id);throw e;}));
    return waiting.get(id);
  }
  function model(id,w,h,d){
    const scan=cache.get(id);
    if(!scan)return null;
    const o=new T.Mesh(scan.g,scan.mat);
    o.name="尼布斯拉姆 / "+id;o.scale.set(w,h,d);
    o.castShadow=o.receiveShadow=true;
    return o;
  }
  return {model,prepare:(ids)=>Promise.all(Array.from(GuildKit.required(ids),request)),get version(){return version;},
    onMaterial(fn){decorate=fn;for(const {mat} of cache.values())fn(mat);}
  };
}
