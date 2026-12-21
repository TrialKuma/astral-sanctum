"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=f=>fs.readFileSync(path.join(__dirname,"..",f+".js"),"utf8");
const c=vm.createContext({console,TextDecoder,TextEncoder,performance,AbortController});
c.window=c.self=c;
vm.runInContext(source("vendor/three.file.min"),c);
const T=c.RiftFileThree;

function gate(){
  let resolve;
  const wait=new Promise(done=>{resolve=done;});
  return {resolve,wait};
}

test("a visible forge is installed before paint even on a wide saved arrival",async()=>{
  const paint=gate(),scan=gate(),requests=[];
  const forge={id:"forge",name:"埠头锻造台",home:"port",x:26,z:1};
  const scene=new T.Scene(),origin={x:0,z:0};
  const context=vm.createContext({
    Uint8Array,Grande:{plan:{yaw:0}},Coast:{forges:[forge],waypoints:[]},
    CoastDelivery:{catalog:{},painted:paint.wait,refine(){}},
    grandeAsset:async file=>{requests.push(file);return new Uint8Array(12);},
    CoastGLTFLoader:class{async parseAsync(){await scan.wait;
      const root=new T.Group(),mesh=new T.Mesh(new T.BufferGeometry(),
        new T.MeshStandardMaterial({map:new T.Texture()}));
      mesh.name="forge";root.add(mesh);return {scene:root};
    }}
  });
  vm.runInContext(source("coast/platform")+"\n"+source("coast/waypoint-art"),context);
  const art=context.createWaypointArt({T,scene,origin,surfaceAt:()=>0,detail:"light",
    renderer:{capabilities:{getMaxAnisotropy:()=>4}}});
  const state={time:0,player:origin},seen=x=>x===26;
  assert.equal(art.opening(state,"guild",seen),undefined);
  assert.equal(art.opening(state,"port",()=>false),undefined);
  assert.deepEqual(requests,[]);
  const ready=art.opening(state,"port",seen);
  assert.equal(art.opening(state,"port",seen),ready);
  let revealed=false;
  ready.then(()=>{revealed=true;});
  await new Promise(setImmediate);
  assert.equal(revealed,false);
  scan.resolve();await ready;
  art.update(state,0,"port",seen);
  assert.equal(scene.getObjectByName(forge.name)?.visible,true);
  paint.resolve();await art.ready;
  assert.deepEqual(requests,["waypoint/light"]);
  art.dispose();
});

test("visible enemies await paint decode without waiting for the first frame or starting distant skins",async()=>{
  const painted=gate(),requests=[],images=[];
  const context=vm.createContext({
    Image:class{set src(value){images.push(this);}},
    CoastDelivery:{catalog:{hides:{stag:"stag.json",crab:"crab.json"}},painted:painted.wait},
    fetch:async url=>{requests.push(url);return {ok:true,json:async()=>({paint:url})};}
  });
  const fauna=vm.runInContext(source("coast/platform")+"\n"+source("coast/fauna")+"\nTideFauna",context);
  const outside=fauna.warm("crab");
  const ready=fauna.warm("stag",true);
  assert.equal(fauna.warm("stag",true),ready);
  let decoded=false;
  ready.then(()=>{decoded=true;});
  await new Promise(setImmediate);
  assert.deepEqual(requests,["stag.json"]);
  assert.equal(decoded,false);
  images[0].onload();await ready;
  assert.equal(decoded,true);
  painted.resolve();await new Promise(setImmediate);
  assert.deepEqual(requests,["stag.json","crab.json"]);
  images[1].onload();await outside;
});

test("guild culling scopes whole houses, keeps every component and restores them for the atlas",()=>{
  const kit=vm.runInNewContext(source("coast/guild-kit")+"\nGuildKit");
  const root=new T.Group();
  const g=new T.BoxGeometry(),m=new T.MeshStandardMaterial();
  const lots=kit.batches(T,root,()=>new T.Mesh(g,m));
  lots.add("bar",-30,0,14,12,10,.55,1);
  lots.add("bar",30,0,14,12,10,.55,1);
  const count=()=>root.children.reduce((s,a)=>s+a.count,0);
  const visible=box=>box.min.x>0;
  lots.update(0,0,70,40,false,false,0,visible);
  const one=count();assert.ok(one>1);
  lots.update(0,0,70,40,false,false,0,()=>true);
  assert.equal(count(),2*one);
  lots.update(0,0,70,40,false,false,0,()=>false);
  assert.equal(count(),0);
  lots.update(0,0,70,40,true,false,0,()=>false);
  assert.ok(count()>=2);
  g.dispose();m.dispose();
});

test("all creature travel meshes retain the authored triangles, shading, UVs and skin weights",async()=>{
  const {splitHide}=await import("../tools/web-mesh.mjs");
  let checked=0;
  for(const file of ["sea-hide","guild-hide"]){
    for(const line of source("coast/assets/"+file).split(/\r?\n/)){
      if(!line.startsWith("TideFauna.install("))continue;
      const [id,asset]=JSON.parse("["+line.slice(18,-2)+"]");
      const {field,detail}=splitHide(asset);
      assert.equal(field.paint,asset.paint);
      assert.ok(field.count<asset.count*.5,id);
      const old=Buffer.from(asset.mesh,"base64"),small=Buffer.from(field.mesh,"base64");
      const large=Buffer.concat([small.subarray(0,field.count*16),Buffer.from(detail.mesh,"base64")]);
      const packed=Buffer.from(field.normals,"base64");
      const geo=new T.BufferGeometry();
      const pos=new Float32Array(3*asset.count);
      for(let i=0;i<pos.length;i++)pos[i]=old.readInt16LE(Math.floor(i/3)*16+2*(i%3))/8192;
      geo.setAttribute("position",new T.BufferAttribute(pos,3));
      geo.setIndex(new T.BufferAttribute(new Uint16Array(old.buffer,old.byteOffset+asset.count*16,asset.full),1));
      geo.computeVertexNormals();
      const original=geo.attributes.normal.array;
      assert.equal(detail.full,asset.full);
      assert.equal(field.full,old.length/2-asset.count*8-asset.full);
      const seen=new Int32Array(detail.count).fill(-1);
      for(const [data,level,start] of [[small,field,asset.full],[large,detail,0]]){
        for(let k=0;k<level.full;k++){
          const i=data.readUInt16LE(level.count*16+k*2);
          const j=old.readUInt16LE(asset.count*16+(start+k)*2);
          if(seen[i]===j)continue;
          assert.ok(i<level.count&&seen[i]===-1,id);
          seen[i]=j;
          assert.ok(old.subarray(j*16,j*16+16).equals(data.subarray(i*16,i*16+16)),id);
          if(level===field)for(let n=0;n<3;n++){
            assert.ok(Math.abs(packed.readInt8(i*3+n)/127-original[j*3+n])<.004,id);
          }
        }
      }
      checked++;geo.dispose();
    }
  }
  assert.ok(checked>0);
});
