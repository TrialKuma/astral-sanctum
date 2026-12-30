"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

test("工会长街近处保留完整灯罩与柱身，切换远近不重复或改变暖光",async()=>{
  const c=vm.createContext({
    Blob,Request,Headers,URL,fetch,TextEncoder,TextDecoder,AbortController,AbortSignal,ArrayBuffer,
    Uint8Array,DataView,console,setTimeout,clearTimeout,performance,atob,
    createImageBitmap:async()=>({width:4,height:4,close(){}}),
    CoastPlatform:{browser:{assets:{base64:s=>Uint8Array.from(Buffer.from(s,"base64"))}}},
    grandeAsset:async()=>c.GrandePrismLampGLB
  });
  c.self=c.window=c;
  for(const f of ["vendor/three.file.min.js","vendor/gltf.file.js","coast/assets/grande-prism-lamp.glb.js","coast/prism-lamp.js"])
    vm.runInContext(fs.readFileSync(path.join(__dirname,"..",f),"utf8"),c,{filename:f});
  const T=c.RiftFileThree,lamps=c.GrandePrismLamp;
  await lamps.prepare();
  const root=new T.Group(),block=new T.Group();
  block.userData.lampSites=[[0,0,0,.93],[38,0,0,.93]];
  root.add(block);
  const draw=lamps.street(T,root,{alphaToCoverage:false,onBeforeCompile(){}},()=>assert.fail("灯具原件未加载"));
  const near=root.getObjectByName("Guild amber lamps"),far=root.getObjectByName("Guild amber lamps · distant");
  const counts=(z,halfX,halfZ,n,f)=>{
    draw(0,z,halfX,halfZ);
    assert.deepEqual([near.count,far.count],[n,f]);
    assert.deepEqual([near.visible,far.visible],[n>0,f>0]);
  };
  counts(4.5,76,85,1,1);
  const matrix=new T.Matrix4();
  near.getMatrixAt(0,matrix);
  assert.equal(matrix.elements[12],0);
  far.getMatrixAt(0,matrix);
  assert.equal(matrix.elements[12],38);
  assert.deepEqual([near,far].map(m=>m.geometry.index.count/3),[5800,1150]);
  for(const {geometry:g} of [near,far])assert.equal(g.attributes.uv.count,g.attributes.position.count);
  assert.equal(near.material,far.material);
  assert.ok(near.material.map&&near.material.emissiveMap);
  assert.equal(near.material.emissiveIntensity,.86);
  counts(14,76,85,1,1);
  counts(15.1,76,85,0,2);
  counts(13.5,8,12,0,1);
  counts(12.9,115,115,1,1);
  const pickup=new T.Group();
  lamps.mount(pickup);
  assert.equal(pickup.children[0].geometry,near.geometry);
  assert.equal(pickup.children[0].material.emissiveIntensity,1.25);
});
