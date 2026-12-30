"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

// Load each field GLB once. The animation suite separately exercises both LODs.
const c=vm.createContext({
  Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
  ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
  createImageBitmap:async()=>({width:4,height:4,close(){}}),
  document:{createElement:()=>({}),head:{append(tag){include(tag.src);tag.onload();}}}
});
c.window=c.self=c;
function include(file){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),c,{filename:file});
}
for(const file of ["vendor/three.file.min","vendor/gltf.file","coast/platform","coast/presentation",
  "coast/armament","coast/knibbs","coast/ric","coast/plorant","coast/plorant-actors",
  "coast/lusgate/cloth"])include(file+".js");
// Control the incident gust independently of the weather schedule.
const T=c.RiftFileThree,wind=new T.Vector3(.8,0,-.6);
const across=new T.Vector3(-wind.z,0,wind.x);
const mean=points=>points.reduce((a,p)=>a.add(p),new T.Vector3()).divideScalar(points.length);

// Probe the lowest fully weighted vertices away from the boot seam. Inside
// this band the uploaded panel delta acts on the centroid directly. Ignore
// the small GPU ripple so it cannot make a motionless coat pass this test.
function hem(mesh,joint,slot){
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes;
  const bone=mesh.skeleton.bones.findIndex(b=>b.name===joint),ids=[];
  for(let i=0;i<position.count;i++){
    if(skinIndex.getX(i)!==bone||skinWeight.getX(i)!==1)continue;
    if(slot!=null&&position.getY(i)<.35)continue;
    ids.push(i);
  }
  ids.sort((a,b)=>position.getY(a)-position.getY(b));
  assert.ok(ids.length>=12,joint+" 缺少独立衣摆权重");
  const band=ids.slice(0,12);
  const center=mean(band.map(i=>new T.Vector3().fromBufferAttribute(position,i)));
  const bind=new T.Vector4(center.x,center.y,center.z,1);
  return uniforms=>{
    const point=mean(band.map(i=>mesh.getVertexPosition(i,new T.Vector3())));
    if(uniforms&&slot!=null&&uniforms.luWind.value.z>.001){
      point.add(bind.clone().applyMatrix4(uniforms.luBend.value[slot]));
    }
    return point.applyMatrix4(mesh.matrixWorld);
  };
}

// Hold one idle frame. Repeat identical gusts with opposing cameras, updating
// the mesh's view transform as Three does before each draw.
function setup({actor,mesh,probes,cloth},forward,view,hz){
  cloth.deactivate();
  actor.rotation.y=Math.atan2(forward.x,forward.z);
  actor.updateMatrixWorld(true);
  const camera=new T.PerspectiveCamera(45,16/9,.1,100);
  const target=actor.position.clone().add(new T.Vector3(0,1,0));
  camera.position.copy(target).addScaledVector(across,5*view);
  camera.lookAt(target);camera.updateMatrixWorld();
  mesh.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld);
  mesh.normalMatrix.getNormalMatrix(mesh.modelViewMatrix);
  const rest=probes.map(read=>read()),shader={...T.ShaderLib.standard,uniforms:{}};
  let frame=0;
  function advance({x,z},strength,frames){
    for(let i=0;i<frames;i++){
      cloth.update(actor,{x,z,strength,time:++frame/hz},1/hz);
      if(frame===1)mesh.material.onBeforeCompile(shader);
    }
    actor.updateMatrixWorld(true);
    return probes.map((read,i)=>read(shader.uniforms).sub(rest[i]));
  }
  return {rest,camera,advance};
}

function measure(rig,forward,view){
  const {rest,camera,advance}=setup(rig,forward,view,30);
  const samples=Array.from({length:6},()=>advance(wind,1,15));
  const center=mean(rest),moved=mean(samples.flat()).add(center);
  const screen=moved.project(camera).x-center.project(camera).x;
  assert.ok(screen*view>0,"从相反机位看，衣摆的屏幕位移应反向");
  return samples;
}

// Reverse a crosswind without resetting the driver. A full reversal is a
// harsher change than the transition between two ordinary gusts.
function changeGust(rig,hz){
  const {advance}=setup(rig,across,1,hz);
  const opposite=wind.clone().negate();
  let last=advance(wind,1,hz),peak=0;
  const start=mean(last).dot(wind);
  assert.ok(start>.035,"换阵前应有可见的侧风位移");
  for(let frame=0;frame<2*hz;frame++){
    const points=advance(opposite,frame<hz?1:.08,1);
    points.forEach((p,i)=>{peak=Math.max(peak,p.distanceTo(last[i]));});
    if(frame===0)assert.ok(mean(points).dot(wind)>start*.5,"反向瞬间丢失惯性");
    if(frame===hz-1)assert.ok(mean(points).dot(wind)<-.035,"新一阵风未将衣摆吹向另一侧");
    last=points;
  }
  assert.ok(last.every(p=>p.length()<.03),"微风时衣摆仍保持强风位移");
  return peak;
}

for(const [name,load,body] of [
  ["尼布斯",c.loadKnibbs,"ANIM_body_geometry_0"],
  ["雷克",c.loadRic,"Violet_jacquard"],
  ["哈特蒙斯",c.GrandeRegion.loadRunner,"Gilded_bell_sleeves"]
])test(name+"四向衣摆随世界风偏移，背风向腿侧张开，换阵平滑且绕拍不改变位移",async t=>{
  const runner=await load(str=>new Uint8Array(Buffer.from(str,"base64")),true);
  const {actor}=runner,mesh=actor.getObjectByName(body),cloth=c.LusgateCloth.create(T);
  t.after(()=>cloth.dispose());
  const player={x:-862,z:748,dirX:0,dirZ:1,travel:0,moving:false,roll:0,shotCd:0};
  actor.position.set(player.x,0,player.z);
  actor.scale.setScalar(.75); // District scale in Lusgate, in metres.
  runner.update({player,time:1,weapon:"blade"});
  const probes=actor.name==="Haart"?[hem(mesh,"H_EdgeR"),hem(mesh,"H_EdgeL")]:
    ["coat_backR","coat_frontR","coat_backL","coat_frontL"].map((joint,i)=>hem(mesh,joint,i));
  const rig={actor,mesh,probes,cloth};
  // A snap keeps its full size when the timestep is halved. A continuous
  // response should have smaller steps at 60 Hz than at 30 Hz.
  const slow=changeGust(rig,30),fast=changeGust(rig,60);
  assert.ok(fast<slow*.75&&fast<.06,"换阵或减风时单帧跳变，30/60 Hz 峰值 (mm) "+
    [slow,fast].map(x=>Math.round(x*1000)).join("/"));
  for(const [label,forward] of [["迎风",wind.clone().negate()],["吹向左侧",across],
    ["吹向右侧",across.clone().negate()],["背风",wind]]){
    const samples=measure(rig,forward,1),reverse=measure(rig,forward,-1);
    samples.forEach((row,j)=>row.forEach((d,i)=>
      assert.ok(d.distanceTo(reverse[j][i])<1e-6,label+" 转镜头改变了衣摆位移")));
    const deltas=probes.map((_,i)=>mean(samples.map(row=>row[i])));
    const center=mean(deltas),along=center.dot(wind);
    const right=mean(deltas.slice(0,deltas.length/2)),left=mean(deltas.slice(deltas.length/2));
    // The rigs face +Z, with anatomical left on +X.
    const lateral=new T.Vector3(forward.z,0,-forward.x);
    const detail=label+" 左右衣摆位移 (向左,向前 mm) "+[left,right].map(p=>
      [lateral,forward].map(axis=>Math.round(p.dot(axis)*1000))).join(" / ");
    assert.ok(along>.03&&Math.abs(center.dot(across))<along*.5,detail);
    if(label==="背风"){
      assert.ok(left.dot(lateral)>.025&&right.dot(lateral)<-.025,detail);
      assert.ok(left.dot(forward)>.03&&right.dot(forward)>.03,detail);
    }else if(label==="迎风"){
      assert.ok(left.dot(forward)<-.045&&right.dot(forward)<-.045,detail);
    }else if(label==="吹向左侧")assert.ok(left.dot(lateral)>.07,detail);
    else assert.ok(right.dot(lateral)<-.07,detail);
  }
});
