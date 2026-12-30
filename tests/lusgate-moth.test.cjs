"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {gzipSync,gunzipSync}=require("node:zlib");
const read=file=>fs.readFileSync(path.resolve(__dirname,"..",file),"utf8");
// Invoke only the model packer. Never enter the exporter's filesystem setup.
const source=read("tools/build-web.mjs");
const modelCode=source.slice(source.indexOf("function terrainOnly("),source.indexOf("for(const id of models)"));
const build=vm.compileFunction(modelCode+"\nreturn {buildModel,packColumns};",
  ["catalog","read","emit","gzipSync","sharp","firstMesh"]);

function environment(catalog,files){
  const calls=[];
  const assets={catalog,url:x=>new URL(x,"https://game.test/"),utf8:a=>Buffer.from(a).toString(),
    blob:a=>new Blob(a),gunzip:async b=>Uint8Array.from(gunzipSync(await b.arrayBuffer())).buffer,
    request:async(url,opts,use)=>{
      calls.push(url);
      const data=files.get(url),parts=[data];
      return use({ok:!!data,status:data?200:404,blob:()=>new Blob([data]),next:()=>parts.shift()});
    }};
  const c=vm.createContext({CoastPlatform:{browser:{assets}},Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,
    AbortController,AbortSignal,ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
    createImageBitmap:async()=>({width:4,height:4,close(){}})});
  c.self=c.window=c;
  for(const file of ["coast/delivery.js","coast/lusgate/life.js"])vm.runInContext(read(file),c);
  return {c,calls};
}
function unpack(bytes){
  const n=bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString("utf8",20,20+n));
  const view=i=>{
    const v=doc.bufferViews[i],offset=28+n+v.byteOffset;
    return bytes.subarray(offset,offset+v.byteLength);
  };
  return {doc,view};
}

test("卢城只取本档荧蛾，原骨骼、网格和贴图逐字节保留，仍能创建四对引路蛾",async()=>{
  const files=new Map(),catalog={models:{}};
  function emit(id,ext,data){
    const url="./"+id+"."+files.size+"."+ext;files.set(url,data);return url;
  }
  const {firstMesh}=await import("../tools/web-mesh.mjs");
  const {buildModel}=build(catalog,read,emit,gzipSync,require("sharp"),firstMesh);
  for(const tier of ["full","light"]){
    const id="plorant/actors-"+tier;
    await buildModel(id);
    const {c,calls}=environment(catalog,files);
    for(const file of ["vendor/three.file.min.js","vendor/gltf.file.js"])vm.runInContext(read(file),c);
    const T=c.RiftFileThree,scene=new T.Scene(),region={sites:[],npcs:[],prepare(){},mount:()=>({})};
    const academy={readScans:()=>assert.fail("unnecessary actor pack")};
    c.GrandeWorld={get:()=>academy};
    c.LusgateLife.install(region);
    const entry=catalog.lusgateMoth[tier],original=catalog.models[id];
    assert.ok(entry.bytes<original.bytes*.20);
    assert.deepEqual(calls,[]);
    await Promise.all([region.prepare(T,tier),region.prepare(T,tier)]);
    region.mount({scene});
    assert.deepEqual(calls,[entry.url]);assert.ok(!academy.templates);
    assert.equal(scene.children.length,4);
    for(const pair of scene.children){
      assert.equal(pair.children.length,2);
      for(const insect of pair.children){
        const body=insect.getObjectByProperty("isSkinnedMesh",true);
        assert.equal(body.material.map.anisotropy,tier==="full"?4:2);
        assert.equal(body.skeleton.bones.length,8);
        for(const bone of body.skeleton.bones)assert.equal(insect.getObjectByName(bone.name),bone);
      }
    }
    const a=unpack(Buffer.from(await c.CoastDelivery.model("./coast/assets/"+id+".glb.js",original.key)));
    const b=unpack(gunzipSync(files.get(entry.url)));
    assert.equal(a.doc.scenes[0].nodes.length,6);assert.equal(b.doc.scenes[0].nodes.length,1);
    const skin=a.doc.skins.find(s=>s.name==="moth_rig"),only=b.doc.skins[0];
    assert.deepEqual(only.joints.map(i=>b.doc.nodes[i].name),skin.joints.map(i=>a.doc.nodes[i].name));
    const part=doc=>doc.meshes[doc.nodes.find(n=>n.name==="moth_body").mesh].primitives[0];
    const x=part(a.doc),y=part(b.doc);
    const records=(p,s)=>({...p.attributes,indices:p.indices,bind:s.inverseBindMatrices});
    for(const [key,i] of Object.entries(records(x,skin))){
      const j=records(y,only)[key];
      assert.deepEqual(a.view(a.doc.accessors[i].bufferView),b.view(b.doc.accessors[j].bufferView),key);
    }
    const image=(d,p)=>d.images[d.textures[d.materials[p.material].pbrMetallicRoughness.baseColorTexture.index].extensions.EXT_texture_webp.source];
    const first=image(a.doc,x),second=image(b.doc,y);
    assert.deepEqual(first.extras,second.extras);
    assert.deepEqual(a.view(first.bufferView),b.view(second.bufferView));
  }
});

test("学院已在场就复用，旧目录、缺包和损坏的小包均走原演员库",async()=>{
  for(const mode of ["loaded","legacy","missing","corrupt"]){
    const entry={url:"./moth.bin",bytes:8,size:256},catalog={models:{}};
    if(mode!=="legacy")catalog.lusgateMoth={full:entry};
    const files=new Map();
    if(mode==="corrupt")files.set(entry.url,Buffer.alloc(8));
    const {c,calls}=environment(catalog,files),requests=[];
    const templates=new Map([["moth",{}]]);
    const academy={templates:mode==="loaded"?templates:null,readScans:(...args)=>{requests.push(args);return templates;}};
    const r={sites:[],npcs:[],prepare(){}};
    c.GrandeWorld={get:()=>academy};c.LusgateLife.install(r);
    await r.prepare({},"full");
    assert.deepEqual(calls,mode==="loaded"||mode==="legacy"?[]:[entry.url]);
    assert.deepEqual(requests,mode==="loaded"?[]:[["actors","full"]]);
  }
});

test("首包表情稀疏索引和位移独立无损转列，无基底及共用视图也只还原一次",async()=>{
  const {packColumns}=build(null,null,null,gzipSync);
  const count=4096,indices=Buffer.alloc(2*count),values=Buffer.alloc(12*count);
  for(let i=0;i<count;i++){
    indices.writeUInt16LE(i*3,2*i);
    for(let d=0;d<3;d++)values.writeFloatLE((i+1)*(d+1)/16384,12*i+4*d);
  }
  values.writeFloatLE(-0,0);
  const item={type:"VEC3",componentType:5126,count:count*3,sparse:{count,
    indices:{bufferView:0,componentType:5123},values:{bufferView:1}}};
  const doc={asset:{version:"2.0"},accessors:[item,item],bufferViews:[
    {byteOffset:0,byteLength:indices.length},{byteOffset:indices.length,byteLength:values.length}]};
  const chunks=[indices,Buffer.alloc(0),values,Buffer.alloc(0)];
  packColumns(doc,chunks);assert.equal(doc.asset.extras,undefined);
  packColumns(doc,chunks,true);
  assert.deepEqual(doc.asset.extras.transferColumns.map(([i,k])=>[i,Math.abs(k)]),[[0,2],[1,12]]);
  const json=Buffer.from(JSON.stringify(doc)),n=(json.length+3)&~3,head=Buffer.alloc(28+n,32);
  json.copy(head,20);
  const glb=Buffer.concat([head,...chunks]);
  [0x46546c67,2,glb.length,n,0x4e4f534a].forEach((v,i)=>glb.writeUInt32LE(v,4*i));
  glb.writeUInt32LE(values.length+indices.length,20+n);glb.writeUInt32LE(0x004e4942,24+n);
  const data=gzipSync(glb),entry={url:"./first.bin",key:"NavigatorGLB",bytes:data.length,size:glb.length};
  const {c}=environment({models:{knibbs:entry}},new Map([[entry.url,data]]));
  const decoded=await c.CoastDelivery.model("./coast/assets/knibbs.glb.js",entry.key);
  assert.deepEqual(Buffer.from(decoded).subarray(28+n),Buffer.concat([indices,values]));
});
