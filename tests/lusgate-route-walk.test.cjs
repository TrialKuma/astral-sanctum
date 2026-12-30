"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const walk=require("../coast/lusgate/walk.js"),tour=require("../coast/lusgate/tour.js");

// Use the production loader and the shipped meshes. No renderer or image
// pixels are needed to pose the bones and measure the skinned soles.
async function street(){
  const c=vm.createContext({Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
    ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
    createImageBitmap:async()=>({width:4,height:4,close(){}}),
    LusgateAssets:{},LusgateTour:tour,SunWalk:walk});
  c.self=c.window=c;
  const load=file=>vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file+".js"),"utf8"),c,{filename:file});
  for(const file of ["vendor/three.file.min","vendor/gltf.file","coast/lusgate/neighbors"])load(file);
  const T=c.RiftFileThree,N=c.LusgateNeighbors,loader=new c.CoastGLTFLoader(),glbs={};
  for(const name of Object.keys(N.assets)){
    load("coast/lusgate/mesh/"+name+".glb");
    const bytes=Uint8Array.from(Buffer.from(c.LusgateAssets[name],"base64"));
    glbs[name]=await loader.parseAsync(bytes.buffer,"");
  }
  const npcs=[
    {resident:true,mesh:"lu-surveyor",name:"巡路绘师",x:6.59,z:31,yaw:-.78},
    {resident:true,mesh:"lu-groom",name:"饲马人",x:144,z:20.35,yaw:2.57}
  ];
  function create(low=false){
    const scene=new T.Group(),w=walk.world(),update=N.populate(T,scene,glbs,{npcs},low);
    return {update,w,get:name=>scene.getObjectByName(name)};
  }
  return {T,N,glbs,create};
}
let fixture;
const setup=()=>fixture??=street();

test("两位引路街坊共用原 UV 和网格，招手时手套不被腰腿牵扯",async()=>{
  const {T,create}=await setup(),{w,update,get}=create();
  const a=get("马具学徒"),b=get("送水人"),g=a.geometry,raw=get("饲马人").geometry;
  assert.equal(b.geometry,g);
  assert.equal(g.index,raw.index);
  for(const name of ["position","uv","normal"])assert.equal(g.attributes[name],raw.attributes[name]);
  assert.notEqual(g.attributes.skinWeight,raw.attributes.skinWeight);
  const {position,skinWeight,skinIndex}=g.attributes;
  const q=w.walkers[0];
  Object.assign(w.p,{x:q.x+.4,z:q.z+2,y:walk.terrain.sample(q.x,q.z,false).y});
  for(let i=0;i<=60;i++){
    tour.updateLocals([q],w.p,1/60,walk.terrain);
    update(w,i/60,1/60);
  }
  a.updateMatrixWorld(true);
  for(const [sign,name] of [[-1,"RightHand"],[1,"LeftHand"]]){
    let count=0;
    const point=new T.Vector3(),world=new T.Vector3(),bone=a.skeleton.getBoneByName(name);
    for(let i=0;i<position.count;i++){
      point.fromBufferAttribute(position,i);
      if(sign*point.x<.335||point.y<.76||point.y>.94)continue;
      assert.equal(skinIndex.getX(i),bone.userData.index);
      assert.ok(skinWeight.getX(i)>.9999);
      a.applyBoneTransform(i,world.copy(point)).applyMatrix4(a.matrixWorld);
      point.applyMatrix4(a.skeleton.boneInverses[skinIndex.getX(i)]).applyMatrix4(bone.matrixWorld);
      assert.ok(world.distanceTo(point)<1e-5);
      count++;
    }
    assert.ok(count>5,name);
  }
});

test("石路与草坡往返时步幅跟随实际位移，鞋底落地，两侧手脚反向摆动",async()=>{
  const {T,create}=await setup();
  for(const n of tour.walkers.filter(n=>n.mesh==="lu-groom")){
    const {w,update,get}=create(n.index!==0),q=w.walkers[n.index],actor=get(n.name);
    const pos=actor.geometry.attributes.position,foot=[[],[]],v=new T.Vector3(),wrist=new T.Vector3();
    for(let i=0;i<pos.count;i++)if(pos.getY(i)<.04)foot[+(pos.getX(i)>0)].push(i);
    const [hand,boot]=["RightHand","RightFoot"].map(name=>actor.skeleton.getBoneByName(name));
    const dt=1/30,period=2*(n.length/n.speed+2.7+n.index%3),last=new T.Vector3(),speeds=[];
    let highest=0,error=0,previous=Infinity,opposition=0;
    for(let t=0;t<=period;t+=dt){
      w.p.x=q.x+6;w.p.z=q.z+2;
      tour.updateLocals([q],w.p,dt,walk.terrain);
      update(w,t,dt);actor.updateMatrixWorld(true);
      assert.equal(actor.position.x,q.x);assert.equal(actor.position.z,q.z);
      const clearance=foot.map(ids=>{
        let min=Infinity;
        for(const i of ids){
          actor.applyBoneTransform(i,v.fromBufferAttribute(pos,i)).applyMatrix4(actor.matrixWorld);
          min=Math.min(min,v.y-walk.terrain.sample(v.x,v.z,false).y);
        }
        return min;
      });
      error=Math.max(error,Math.abs(Math.min(...clearance)));
      highest=Math.max(highest,...clearance);
      boot.getWorldPosition(v);
      if(q.motion>.99){
        if(Math.abs(previous)<.005&&Math.abs(clearance[0])<.005)speeds.push(v.distanceTo(last)/dt);
        const forward=p=>(p.x-q.x)*Math.sin(q.yaw)+(p.z-q.z)*Math.cos(q.yaw);
        opposition+=forward(v)*forward(hand.getWorldPosition(wrist));
      }
      last.copy(v);previous=clearance[0];
    }
    assert.ok(error<.015,n.name+" 支撑脚误差 "+error);
    assert.ok(highest>.045&&highest<.14,n.name+" 抬脚 "+highest);
    assert.ok(opposition<0);
    speeds.sort((a,b)=>a-b);
    assert.ok(speeds.length>100&&speeds[Math.floor(speeds.length/2)]<.24,n.name+" 触地滑步");
  }
});

test("近距离让路、停步、暂停与再次起步连续，巡路绘师仍使用原先的书写动作",async()=>{
  const {T,N,glbs,create}=await setup(),{w,update,get}=create();
  const guide=get("马具学徒"),q=w.walkers[0],dt=1/60,hand=guide.skeleton.getBoneByName("RightHand");
  const last=new T.Vector3(),p=new T.Vector3();
  const x=q.x,z=q.z;
  Object.assign(w.p,{x:x+.2,z:z+.6,y:walk.terrain.sample(x,z,false).y});
  for(let i=0;i<216;i++){
    if(i===170)w.p.x+=7;
    tour.updateLocals([q],w.p,dt,walk.terrain);
    update(w,i*dt,dt);guide.updateMatrixWorld(true);hand.getWorldPosition(p);
    if(i>0)assert.ok(last.distanceTo(p)<.105);
    if(i===165){
      assert.ok(Math.abs(q.step)>.5&&q.motion===0);
      const stance=guide.skeleton.bones.map(b=>b.matrixWorld.clone());
      update(w,i*dt,0);guide.updateMatrixWorld(true);
      guide.skeleton.bones.forEach((b,j)=>assert.ok(b.matrixWorld.equals(stance[j])));
    }
    last.copy(p);
  }
  assert.ok(q.motion>.9&&Math.abs(q.step)<.06);
  const watcher=get("巡路绘师"),t=5;
  Object.assign(w.p,{x:6.59,z:39,y:0});
  update(w,t,dt);
  const original=N.rig(T,glbs["lu-surveyor"].scene.getObjectByProperty("isMesh",true),N.profiles["lu-surveyor"]);
  N.animate(original,t,0,0,0,0);
  watcher.skeleton.bones.forEach((bone,i)=>{
    const expected=original.actor.skeleton.bones[i];
    assert.ok(bone.position.equals(expected.position)&&bone.quaternion.equals(expected.quaternion),bone.name);
  });
});
