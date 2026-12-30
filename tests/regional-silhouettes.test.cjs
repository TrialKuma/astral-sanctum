"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

// Read the published scans with the game's loader. No browser or persistent save.
function region(id){
  const c=vm.createContext({Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
    ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,atob,
    createImageBitmap:async()=>({width:1,height:1,close(){}})});
  c.window=c.self=c;
  const load=name=>vm.runInContext(fs.readFileSync(path.join(__dirname,"..",name+".js"),"utf8"),c,{filename:name});
  c.grandeAsset=async(file,name)=>{load("coast/assets/"+file+".glb");return c[name];};
  for(const file of ["vendor/three.file.min","vendor/gltf.file","coast/platform","coast/"+id,"coast/"+id+"-actors"])load(file);
  return {T:c.RiftFileThree,r:c.GrandeRegion};
}
const body=root=>root.getObjectByProperty("isSkinnedMesh",true);
function sameBinding(mesh,base,second){
  assert.notEqual(mesh.geometry,base.geometry);
  assert.equal(mesh.geometry,second.geometry);
  assert.notEqual(mesh.skeleton,second.skeleton);
  assert.equal(mesh.material.map,base.material.map);
  assert.deepEqual(mesh.geometry.index.array,base.geometry.index.array);
  for(const key of ["uv","skinIndex","skinWeight"])
    assert.deepEqual(mesh.geometry.attributes[key].array,base.geometry.attributes[key].array);
  assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
}

test("行者两侧晶簇高低错落，头盔露出，拳脚与首领晶壳保留原绑定",async()=>{
  const {T,r}=region("plorant");
  r.templates=await r.readScans("actors","light",s=>Uint8Array.from(Buffer.from(s,"base64")));
  const base=body(r.templates.get("golem")),site={...r.sites.find(s=>s.skin==="guard"),home:r.id};
  const original=base.geometry.attributes.position.array.slice();
  const make=()=>body(r.spawn(T,site)),mesh=make();
  sameBinding(mesh,base,make());
  const boss=r.spawn(T,r.sites.find(s=>s.skin==="golem"));
  assert.ok(boss.getObjectByName("双系魔晶核心"));
  assert.deepEqual(base.geometry.attributes.position.array,original);
  const p=base.geometry.attributes.position,q=mesh.geometry.attributes.position;
  let high=-Infinity,low=-Infinity,visor=-Infinity,rear=-Infinity,blade=0;
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<=.361)for(const k of ["getX","getY","getZ"])assert.ok(Math.abs(p[k](i)-q[k](i))<1e-6);
    if(q.getX(i)>.18&&p.getZ(i)>.06)high=Math.max(high,q.getY(i));
    if(q.getX(i)>.18&&p.getZ(i)<0)rear=Math.max(rear,q.getY(i));
    if(q.getX(i)<-.18)low=Math.max(low,q.getY(i));
    if(Math.abs(q.getX(i))<.093&&p.getZ(i)>.19)visor=Math.max(visor,q.getY(i));
    if(p.getX(i)<-.3)blade=Math.max(blade,p.getX(i)-q.getX(i));
  }
  // Two distinct ridges above the visor, without the old single high slab.
  assert.ok(high>rear+.02&&rear>low+.07&&low>visor&&visor>.93);
  assert.ok(high-low<.19&&blade>.04&&blade<.07);
  assert.ok(r.pinHeight(site)>high*4.82*.428*site.size);
  assert.equal(r.pinHeight({...site,home:"guild"}),undefined);
});

test("北方外叉仅展宽齿腹，水母仅展宽外须，栈市水母灯保持原貌",async()=>{
  const {T,r}=region("north-ebisdo");
  await r.prepare(T,"light");
  for(const skin of ["hunter","jelly"]){
    const site={...r.sites.find(s=>s.skin===skin),regionSite:true};
    const make=()=>body(r.spawn(T,site)),base=body(r.templates.get(skin)),mesh=make();
    sameBinding(mesh,base,make());
    const p=base.geometry.attributes.position,q=mesh.geometry.attributes.position;
    let span=0;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i);
      assert.equal(q.getY(i),y);assert.equal(q.getZ(i),p.getZ(i));
      if(skin==="hunter"?x<.59||y<=1.5||y>=2.08:y<=.265||y>=1.105||Math.abs(x)<=.465)
        assert.equal(q.getX(i),x);
      span=Math.max(span,Math.abs(q.getX(i)-x));
    }
    assert.ok(span>(skin==="hunter"?.08:.21));
  }
  assert.equal(body(r.lightJelly(T,0).o).geometry,body(r.templates.get("jelly")).geometry);
});
