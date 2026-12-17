"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,"..");
test("The north scene uses the actual Three and GLTF loaders and the market stops at the upper window",async()=>{
  const saved=new Map();
  function globalForScene(name,obj){
    saved.set(name,Object.getOwnPropertyDescriptor(globalThis,name));globalThis[name]=obj;
  }
  for(const [name,value] of Object.entries({window:globalThis,self:globalThis,ProgressEvent:class{},
    createImageBitmap:async()=>({width:32,height:32}),grandeAsset:async(key,name)=>globalThis[name]})){
    globalForScene(name,value);
  }
  try{
    for(const n of ["vendor/three.file.min","vendor/gltf.file","coast/north-ebisdo","coast/north-ebisdo-actors","coast/north-ebisdo-scene"]){
      require(path.join(root,n+".js"));
    }
    const T=globalThis.RiftFileThree,r=globalThis.GrandeRegion;
    const detail="light";
    require(path.join(root,"coast/assets/north-ebisdo",detail+".glb.js"));
    await r.prepare(T,detail,{});
    const scene=new T.Scene(),sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
    const renderer={shadowMap:{enabled:true},getRenderTarget(){},setRenderTarget(){},render(){}};
    const view=r.mount({T,scene,sun,hemi,renderer,detail});
    const camera=new T.PerspectiveCamera(20,9/16,.35,1750),focus=new T.Vector3();
    const p={x:0,z:0},s={mobs:r.sites.map(site=>({site,x:site.x+r.x,z:site.z+r.z,
      step:0,dir:0,anim:0,flash:0,broken:0,neBurst:-10,aggressive:false}))};
    const inView=(x,z)=>Math.abs(x-focus.x)<52&&Math.abs(z-focus.z)<52;
    const game={available:()=>true};
    const draw=(x,z,t,atlas=false)=>{
      p.x=x+r.x;p.z=z+r.z;
      focus.set(p.x,r.height(x,z),p.z);
      camera.position.copy(focus).add(new T.Vector3(17,59,78));
      camera.lookAt(focus);camera.updateMatrixWorld();
      view.update({game,s,p,t,dt:1/30,focus,camera,inView,atlas});
      scene.updateMatrixWorld(true);
    };
    draw(...r.camp,0);
    const fish=scene.getObjectByName(r.npcs[0].name),cargo=scene.getObjectByName("刚送到的珊瑚");
    assert.ok(fish&&cargo);
    assert.equal(fish.visible,false);
    const nearWindow=t=>draw(-136,-8,t);
    nearWindow(11.1);
    const start=fish.position.y;
    nearWindow(14.94);
    const raised=fish.position.y;
    assert.ok(raised-start>5);
    assert.ok(Math.abs(raised-r.landscape.trade.high)<.21);
    nearWindow(.93);const from=cargo.position.x;assert.ok(cargo.visible);
    nearWindow(3.48);assert.ok(cargo.visible&&cargo.position.x-from>.62);
    nearWindow(8.58);assert.ok(fish.position.y>raised+3);
    const broker=r.npcs[0];
    for(let i=0;i<50;i++)draw(broker.x,broker.z,8.5+i/30);
    assert.ok(Math.abs(fish.position.y-r.landscape.trade.high)<.22);
    assert.ok(Math.hypot(fish.position.x-broker.x,fish.position.z-broker.z)<.37);
    for(const m of s.mobs){
      const o=r.spawn(T,m.site);
      r.updateMob(o,m,1.4,r.height(m.site.x,m.site.z),28);
      o.updateMatrix();assert.ok(o.matrix.elements.every(Number.isFinite),m.site.id);
    }
    for(const q of r.waypoints)draw(q.x,q.z,1.82);
    draw(0,0,12.66,true);
    let active=0;
    scene.traverse(o=>{
      if(!o.isMesh)return;
      active++;
      assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name);
      if(o.isInstancedMesh){
        const m=new T.Matrix4();
        for(let i=0;i<o.count;i++){
          o.getMatrixAt(i,m);assert.ok(m.elements.every(Number.isFinite),o.name+" "+i);
        }
      }
    });
    assert.ok(active>45,active+" meshes");
  }finally{
    for(const [k,desc] of saved)if(desc)Object.defineProperty(globalThis,k,desc);else delete globalThis[k];
  }
});

