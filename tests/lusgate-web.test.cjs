"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {gunzipSync}=require("node:zlib");
const source=fs.readFileSync(path.resolve(__dirname,"../coast/delivery.js"),"utf8");

// The short index stream keeps hill vertices in their original order. Town
// uses the full grid to exercise the real simplifier and detail promotion.
function grid(short,warp=false){
  const pos=[],normal=[],uv=[],grass=[],ao=[],indices=[];
  for(let j=0;j<16;j++)for(let i=0;i<16;i++){
    const x=Math.fround((i-8)*1.23456),z=Math.fround((j-8)*1.78321),k=i+16*j;
    pos.push(x,-.12567,z);normal.push(0,1,0);uv.push(i/15,j/15);
    grass.push(.170357751*x-.0143100511*z,.015819209*x+.188323917*z);
    ao.push((x+190)/368,(z+181)/368+(warp&&k===119 ? .01 : 0));
    if(i&&j)indices.push(k-17,k-1,k,k-17,k,k-16);
  }
  if(short)indices.length=180;
  const data=[pos,normal,uv,grass,ao].map(a=>Float32Array.from(a));
  data.push(Uint16Array.from(indices));
  const attributes={POSITION:0,NORMAL:1,TEXCOORD_0:2,TEXCOORD_1:3,TEXCOORD_2:4};
  let length=0;
  const bufferViews=data.map(a=>{
    const byteOffset=length;length+=a.byteLength;
    return {buffer:0,byteOffset,byteLength:a.byteLength};
  });
  const doc={asset:{version:"2.0"},buffers:[{byteLength:length}],bufferViews,
    nodes:[{mesh:0}],meshes:[{primitives:[{attributes,indices:5,material:0}]}],
    materials:[{name:"lime"}],accessors:data.map((a,i)=>({bufferView:i,componentType:i===5?5123:5126,
      type:i===5?"SCALAR":i<2?"VEC3":"VEC2",count:i===5?a.length:256}))};
  const json=Buffer.from(JSON.stringify(doc)),n=(json.length+3)&~3,b=Buffer.alloc(28+n+length,32);
  [0x46546c67,2,b.length,n,0x4e4f534a].forEach((x,i)=>b.writeUInt32LE(x,4*i));
  json.copy(b,20);b.writeUInt32LE(length,20+n);b.writeUInt32LE(0x004e4942,24+n);
  data.forEach((a,i)=>Buffer.from(a.buffer).copy(b,28+n+bufferViews[i].byteOffset));
  return {data,code:b.toString("base64")};
}
function parse(bytes){
  const b=Buffer.from(bytes),n=b.readUInt32LE(12);
  assert.equal(b.readUInt32LE(8),b.length);
  const doc=JSON.parse(b.subarray(20,20+n));
  const values=doc.accessors.map(a=>{
    const v=doc.bufferViews[a.bufferView],C=a.componentType===5123?Uint16Array:Float32Array;
    return new C(b.buffer,b.byteOffset+28+n+v.byteOffset,v.byteLength/C.BYTES_PER_ELEMENT);
  });
  return {doc,values};
}
async function fixture(warp=false){
  const {packLusgate}=await import("../tools/lusgate-web.mjs");
  const hill=grid(true,warp),town=grid(false),files=new Map(),requests=[];
  const keys=["hill","arch","plinth","town","terrace","watch","lu-bed"];
  const catalog=await packLusgate(file=>{
    if(file.endsWith("street-indices.js"))return "window.LusgateStreetLevels={};";
    const k=path.basename(file,".glb.js").replace("arch-b","arch");
    return 'window.LusgateAssets["'+k+'"]="'+(k==="town"?town:hill).code+'";\n';
  },(name,ext,buf)=>{
    const url="./packs/"+name+"."+files.size+"."+ext;
    files.set(url,buf);return url;
  },keys);
  const assets={streaming:true,catalog:{lusgate:catalog},utf8:a=>Buffer.from(a).toString(),blob:a=>new Blob(a),
    gunzip:async blob=>Uint8Array.from(gunzipSync(await blob.arrayBuffer())).buffer,
    async request(url,opts,consume){
      requests.push(url);
      const buf=files.get(url),chunks=[buf.subarray(0,47),buf.subarray(47)];
      return consume({status:200,ok:true,next:()=>chunks.shift()});
    }};
  const ctx={CoastPlatform:{browser:{assets,time:()=>1,frame:queueMicrotask,idle:queueMicrotask}}};
  vm.runInNewContext(source,ctx);
  return {hill,town,catalog,ctx,requests,delivery:ctx.CoastDelivery};
}
test("卢城导出和实际加载器往返还原定点坐标、平面 UV 与无损索引，偏离投影时回退",async()=>{
  for(const warp of [false,true]){
    const {delivery,hill}=await fixture(warp);
    const {doc,values}=parse(await delivery.lusgate("hill"));
    const {transferFixed,transferPlanar,transferColumns}=doc.asset.extras;
    assert.deepEqual(transferPlanar.map(row=>row[0]),warp?[3]:[3,4]);
    assert.deepEqual(transferFixed.map(row=>row[2]),warp?[4096,2048,65536,65536]:[4096,2048,65536]);
    assert.deepEqual(transferColumns,[[5,-2]]);
    const bounds=[.5/4096,.5/2048,.5/65536,.00003,.5/65536];
    for(let i=0;i<5;i++){
      assert.equal(values[i].length,hill.data[i].length);
      values[i].forEach((v,j)=>assert.ok(Math.abs(v-hill.data[i][j])<=bounds[i],"attribute "+i+"/"+j));
    }
    assert.deepEqual(values[5],hill.data[5]);
  }
});
test("街道预取复用同包字节，不带室内，近景恢复保留材质和对应顶点的全部 UV",async()=>{
  const {catalog,ctx,requests,delivery,town}=await fixture();
  assert.equal(catalog["lu-bed"].room,true);
  delivery.warmLusgate();
  const [light]=await Promise.all(["town","watch","terrace"].map(k=>delivery.lusgate(k)));
  assert.deepEqual(requests,[catalog.town.url]);
  const low=parse(light),id=low.doc.asset.extras.firstMesh;
  assert.deepEqual(id,{id:"lusgate/town",changed:[[0,0]]});
  assert.ok(low.values[5].length<town.data[5].length);
  const raw=await delivery.lusgate("lu-bed");
  assert.ok(raw.length>0);assert.equal(requests.at(-1),catalog["lu-bed"].url);
  let full;
  function model({doc,values}){
    const geometry={attributes:{position:{onUploadCallback(){}}},index:values[5],dispose(){},dispatchEvent(){}};
    const mesh={isMesh:true,geometry,material:{}};
    return {scene:{traverse:fn=>fn(mesh)},parser:{json:doc,associations:new Map([[mesh,{meshes:0,primitives:0}]])},geometry};
  }
  ctx.CoastGLTFLoader=class{async parseAsync(buffer){return model(full=parse(buffer));}};
  const scene=model(low);delivery.refine(scene);delivery.firstFrame();await delivery.settled;
  assert.ok(!full);
  scene.geometry.attributes.position.onUploadCallback();await delivery.settled;
  assert.equal(requests.at(-1),catalog.town.detail.url);
  assert.deepEqual(full.doc.materials,low.doc.materials);
  assert.deepEqual(scene.geometry.index,town.data[5]);
  const index=new Map();
  for(let j=0;j<256;j++)index.set(full.values[0].slice(3*j,3*j+3).join(),j);
  for(let j=0;j<low.values[0].length/3;j++){
    const k=index.get(low.values[0].slice(3*j,3*j+3).join());
    assert.notEqual(k,undefined);
    for(const channel of [2,3,4])assert.deepEqual(low.values[channel].slice(2*j,2*j+2),full.values[channel].slice(2*k,2*k+2));
  }
});

const out=process.env.GRANDE_WEB_EXPORT;
if(out)test("实际发布包的街区分片首尾相接，轻量与近景 GLB 引用相同表面和材质",t=>{
  const read=file=>fs.readFileSync(path.join(out,file));
  const html=read("index.html").toString();
  const {lusgate}=JSON.parse(html.match(/<script>window\.CoastCatalog=(.*?)<\/script>/s)[1]);
  if(!lusgate)return t.skip("此导出未提供卢城街区包");
  const parcels=new Map();
  for(const [k,e] of Object.entries(lusgate)){
    if(!parcels.has(e.url))parcels.set(e.url,[]);
    parcels.get(e.url).push([k,e]);
  }
  function unpack(data,e){
    assert.equal(data.length,e.bytes);
    const b=gunzipSync(data);
    assert.equal(b.length,e.size);
    assert.equal(b.readUInt32LE(0),0x46546c67);
    assert.equal(b.readUInt32LE(8),e.size);
    return JSON.parse(b.subarray(20,20+b.readUInt32LE(12)));
  }
  assert.ok(lusgate.hill&&lusgate.town&&lusgate.terrace);
  for(const [url,group] of parcels){
    const blob=read(url);
    let cursor=0;
    for(const [k,e] of group.sort((a,b)=>a[1].start-b[1].start)){
      assert.equal(e.total,blob.length,k);
      assert.equal(e.start,cursor,k);
      assert.equal(e.room,group[0][1].room,k);
      const light=unpack(blob.subarray(cursor,cursor+e.bytes),e);
      cursor+=e.bytes;
      const first=light.asset.extras?.firstMesh;
      assert.equal(!!first,!!e.detail,k);
      if(!first)continue;
      const full=unpack(read(e.detail.url),e.detail);
      assert.equal(first.id,"lusgate/"+k);
      assert.ok(first.changed.length>0&&!full.asset.extras?.firstMesh,k);
      assert.deepEqual(light.materials,full.materials,k);
      assert.deepEqual(light.textures,full.textures,k);
      assert.deepEqual(light.images.map(i=>i.extras?.originalMap),full.images.map(i=>i.extras?.originalMap),k);
      for(const [m,p] of first.changed){
        const a=light.meshes[m].primitives[p],b=full.meshes[m].primitives[p];
        assert.equal(a.material,b.material,k);
        assert.deepEqual(a.attributes,b.attributes,k);
        assert.ok(light.accessors[a.indices].count<full.accessors[b.indices].count,k);
      }
    }
    assert.equal(cursor,blob.length,url);
  }
});
