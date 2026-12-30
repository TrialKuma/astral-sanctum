"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const test=require("node:test"),assert=require("node:assert/strict");
const c=vm.createContext({console,AbortController});
c.window=c.self=c;
for(const file of ["vendor/three.file.min.js","coast/lusgate/cloth.js"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),c,{filename:file});
}
const T=c.RiftFileThree;
const wind=(time,x=1)=>({time,x,z:0,strength:1});

// Isolate shader ownership with the shipped renderer's bones and materials.
// The separate animation tests cover vertices in the actual GLBs.
function rig(name){
  const actor=new T.Group(),waist=new T.Bone();
  actor.name=name;
  waist.name=name==="Haart"?"H_Hips":"pelvis";
  actor.add(waist);
  const labels=name==="Haart"?["H_Edge","H_Silk","H_Cuff"]:["coat_back","coat_front"];
  for(const side of ["R","L"])for(const label of labels){
    const joint=new T.Bone();
    joint.name=label+side;waist.add(joint);
  }
  const mat=new T.MeshStandardMaterial(),body=new T.SkinnedMesh(new T.BufferGeometry(),mat);
  body.name=name==="Knibbs"?"ANIM_body_geometry_0":"Violet_jacquard";
  actor.add(body);actor.updateMatrixWorld(true);
  body.bind(new T.Skeleton(waist.children));
  return {actor,body,mat};
}
function compile(mat){
  const shader={...(mat.isMeshDepthMaterial?T.ShaderLib.depth:T.ShaderLib.standard),uniforms:{}};
  mat.onBeforeCompile(shader);
  return shader.uniforms;
}
// Three r180 runs onBeforeCompile only for new programs on this material.
// A cache hit can therefore keep both an old array and the last uniform table.
function renderer(){
  const cache=new Map();
  return mat=>{
    if(!cache.has(mat))cache.set(mat,{keys:new Set()});
    const props=cache.get(mat),key=mat.customProgramCacheKey();
    if(!props.keys.has(key)){
      props.keys.add(key);
      props.uniforms=compile(mat);
    }
    return props.uniforms;
  };
}
test("回切角色沿用已编译的衣摆矩阵，反向风和当前动画写入主材质与投影",()=>{
  const driver=c.LusgateCloth.create(T),draw=renderer();
  const a=rig("Knibbs"),b=rig("Ric");
  driver.update(a.actor,wind(1),.12);
  const first=draw(a.mat),shadow=draw(a.body.customDepthMaterial);
  const before=first.luBend.value.map(m=>m.clone());
  driver.update(b.actor,wind(2),.12);
  const other=draw(b.mat);
  driver.update(a.actor,wind(3,-1),.12);
  const cached=draw(a.mat),now=compile(a.mat);
  assert.ok(cached.luBend.value.some((m,i)=>!m.equals(before[i])),"缓存矩阵被冻结");
  assert.equal(cached.luBend.value,now.luBend.value);
  assert.equal(cached.luBend.value,shadow.luBend.value);
  assert.equal(cached.luWind.value,shadow.luWind.value);
  assert.equal(cached.luWind.value.w,3);
  assert.ok(cached.luWind.value.x<0);
  assert.notEqual(other.luWind.value,cached.luWind.value);
  assert.equal(other.luWind.value.lengthSq(),0);
  driver.dispose();
});

test("雷克在区外重新出场，返场后缓存仍接收当前风力和时间",()=>{
  const driver=c.LusgateCloth.create(T),draw=renderer();
  const a=rig("Ric"),b=rig("Knibbs");
  driver.update(a.actor,wind(80.83),.1);
  const initial=draw(a.mat);
  driver.update(b.actor,wind(82),.1);
  draw(b.mat);
  driver.update(a.actor,null,.1); // Select Ric while outside, then draw there.
  draw(a.mat);
  driver.update(a.actor,wind(94.24),.1);
  const again=draw(a.mat);
  assert.equal(again.luWind?.value.w,94.24,"缓存材质丢失当前风效时钟");
  assert.equal(again.luWind.value,initial.luWind.value);
  assert.equal(again.luBend.value,initial.luBend.value);
  assert.ok(again.luWind.value.z>.001);
  driver.update(a.actor,null,.1);
  assert.equal(draw(a.mat).luWind.value.lengthSq(),0);
  driver.dispose();
});

test("三人反复切换不叠加衣装钩子，离场复位，最终释放仅回收自有阴影",()=>{
  const driver=c.LusgateCloth.create(T),draw=renderer();
  const a=rig("Knibbs"),b=rig("Ric"),h=rig("Haart");
  const external=b.body.customDepthMaterial=new T.MeshDepthMaterial();
  const saved=[a.mat,b.mat,external].map(m=>[m,m.onBeforeCompile,m.customProgramCacheKey]);
  const edge=h.actor.getObjectByName("H_EdgeL"),pose=edge.quaternion.clone();
  let released=0,borrowed=0;
  external.addEventListener("dispose",()=>borrowed++);
  const states=new Map();
  for(let i=0;i<12;i++){
    for(const {actor,body,mat} of [a,b]){
      driver.update(actor,wind(3*i+1),.1);
      const depth=body.customDepthMaterial,uniforms=draw(mat);
      if(!states.has(actor)){
        states.set(actor,{depth,hook:mat.onBeforeCompile,version:mat.version,uniforms});
        if(body===a.body)depth.addEventListener("dispose",()=>released++);
      }
      const first=states.get(actor);
      assert.equal(first.depth,depth);assert.equal(first.hook,mat.onBeforeCompile);
      assert.equal(first.version,mat.version);
      assert.equal(draw(depth).luBend.value,first.uniforms.luBend.value);
      driver.deactivate();
      assert.equal(first.uniforms.luWind.value.lengthSq(),0);
    }
    driver.update(h.actor,wind(3*i+2),.1);
    assert.ok(!edge.quaternion.equals(pose));
    driver.deactivate();
    assert.ok(edge.quaternion.equals(pose));
  }
  assert.equal(released,0);
  driver.update(b.actor,wind(50),.1);
  driver.dispose();driver.dispose();
  assert.equal(released,1);assert.equal(borrowed,0);
  assert.equal(a.body.customDepthMaterial,undefined);
  assert.equal(b.body.customDepthMaterial,external);
  for(const [m,hook,key] of saved){
    assert.equal(m.onBeforeCompile,hook);assert.equal(m.customProgramCacheKey,key);
  }
  for(const {uniforms} of states.values())assert.equal(uniforms.luWind.value.lengthSq(),0);
});
