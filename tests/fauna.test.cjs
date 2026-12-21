const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

// Exercise the same Three build and the same rigs used by the offline page.
const context = vm.createContext({console, TextDecoder, TextEncoder, performance, AbortController});
context.window = context;
context.self = context;
for (const file of ["vendor/three.file.min.js", "coast/platform.js", "coast/chart.js", "coast/fauna.js", "coast/stag.js",
  "coast/crustacea.js", "coast/pelagic.js", "coast/guardians.js","coast/harvest.js"]) {
  vm.runInContext(readFileSync(path.join(__dirname, "..", file), "utf8"), context, {filename:file});
}
const {T, fauna, sites} = vm.runInContext(
  "({T:RiftFileThree, fauna:TideFauna.create(RiftFileThree), sites:Coast.sites})", context);

const sample = site => ({site, step:0, x:0, z:0, dir:.36, flash:0, broken:0, windup:0, warn:null, phase:0});
const models = new Map();
for (const site of sites) {
  const actor = fauna.spawn(site);
  if (!models.has(actor.geometry)) models.set(actor.geometry, site);
}

test("所有猎场都能生成单网格骨骼模型，权重、索引和近远景都有效", () => {
  for (const [full, site] of models) {
    const actor = fauna.spawn(site), m = sample(site);
    assert.ok(actor.isSkinnedMesh, site.id);
    const {position, skinWeight, skinIndex} = full.attributes;
    for (const attr of Object.values(full.attributes)) {
      assert.equal(attr.count, position.count, site.id);
      assert.ok(attr.array.every(Number.isFinite), site.id);
    }
    assert.ok(skinIndex.array.every(i => i < actor.skeleton.bones.length), site.id);
    for (let i=0; i<skinWeight.array.length; i+=4) {
      const w = skinWeight.array;
      assert.ok(Math.abs(w[i]+w[i+1]+w[i+2]+w[i+3]-1)<1e-6, site.id);
    }
    fauna.update(actor, m, 1, 0, 8);
    const low = actor.geometry;
    assert.equal(low.attributes.position, position);
    assert.ok(low.index.count < full.index.count*.6, site.id);
    for (const g of [full,low]) {
      assert.equal(g.index.count%3, 0);
      assert.ok(g.index.array.every(i=>i<position.count), site.id);
    }
    fauna.update(actor, m, 1.04, 0, 90);
    assert.equal(actor.geometry, full);
  }
});

test("同种猎物共用网格，蓄力、重击和破防各自驱动关节，受击不膨胀", () => {
  const point = new T.Vector3();
  for (const [geo, site] of models) {
    if(site.resource)continue;
    const m = sample(site), actor = fauna.spawn(site), idle = fauna.spawn(site);
    assert.equal(idle.geometry, actor.geometry);
    assert.notEqual(idle.skeleton.bones[1], actor.skeleton.bones[1]);
    const pose = t => {
      fauna.update(actor, m, t, 0);
      actor.updateMatrixWorld(true);
      actor.skeleton.update();
      assert.equal(actor.scale.x,site.size);
      assert.ok(actor.skeleton.boneMatrices.every(Number.isFinite));
      let floor=Infinity;
      for(let i=0; i<geo.attributes.position.count; i++) {
        actor.getVertexPosition(i,point);
        floor = Math.min(point.y, floor);
      }
      assert.ok(floor>-.09, site.id+" penetrates the ground at "+t+": "+floor);
      return actor.skeleton.bones.map(b=>b.quaternion.toArray().join()).join("|");
    };
    const base = pose(1);
    m.warn={duration:1}; m.windup=.14;
    const wind = pose(1.15);
    assert.notEqual(wind,base);
    m.warn=null; m.step++; m.flash=.08;
    assert.notEqual(pose(1.29),wind);
    m.broken=5; m.flash=0;
    assert.notEqual(pose(2),base);
    assert.ok(idle.skeleton.bones.every(b=>b.quaternion.w===1));
  }
});

test("冲锋后模型追至落点，重置时清除插值且不改动战斗数据", () => {
  const m = sample(sites.find(s=>s.id==="dock-stag")), actor = fauna.spawn(m.site);
  fauna.update(actor,m,2,3);
  m.step=1; m.x=5;
  const state=JSON.stringify(m);
  fauna.update(actor,m,2.04,3);
  assert.equal(actor.position.x,0);
  fauna.update(actor,m,2.09,3);
  assert.ok(actor.position.x>0&&actor.position.x<5);
  fauna.update(actor,m,2.18,3);
  assert.equal(actor.position.x,5);
  assert.equal(JSON.stringify(m),state);
  m.step=0; m.x=-8;
  fauna.update(actor,m,2.2,3);
  assert.equal(actor.position.x,-8);
  assert.equal(actor.position.y,3);
});

test("九种猎物的受击各自驱动关节，命中姿势恢复后不留下位移", () => {
  const kinds=new Set();
  for(const [,site] of models){
    if(site.resource)continue;
    kinds.add(site.isBoss?site.type:site.kind);
    const actor=fauna.spawn(site),idle=fauna.spawn(site),m=sample(site);
    const target=sample(site);
    target.reaction={at:1,i:2,ux:1,uz:0,weight:1,side:-1};
    const original=JSON.stringify(target);
    const pose=(o,v,t)=>{
      fauna.update(o,v,t,0);
      o.updateMatrixWorld(true);
      o.skeleton.update();
      assert.ok(o.skeleton.boneMatrices.every(Number.isFinite));
      return o.skeleton.bones.slice(1).map(b=>b.quaternion.toArray().join()).join("|");
    };
    for(const t of [.9,.96])assert.equal(pose(actor,target,t),pose(idle,m,t));
    assert.notEqual(pose(actor,target,1.062),pose(idle,m,1.062),site.id);
    assert.ok(actor.position.x>0 && actor.position.z<0,site.id);
    assert.equal(actor.scale.x,site.size);
    assert.equal(idle.position.x,0);
    assert.equal(pose(actor,target,1.68),pose(idle,m,1.68),site.id);
    assert.equal(actor.position.x,target.x);
    assert.equal(actor.position.z,target.z);
    assert.equal(JSON.stringify(target),original);
    target.dead=true;target.fall=1.78;
    pose(actor,target,2.07);
    assert.equal(actor.castShadow,false);
    target.dead=false;target.fall=null;
    pose(actor,target,2.11);
    assert.equal(actor.castShadow,true);
  }
  assert.equal(kinds.size,9);
});

test("多段连击之间受击泛光会熄灭，顿帧重复渲染不累积冲击",()=>{
  const site=sites.find(o=>o.kind==="crab"),actor=fauna.spawn(site);
  const shader={uniforms:{},vertexShader:"",fragmentShader:""};
  actor.material.onBeforeCompile(shader);
  const flash=shader.uniforms.impact.value;
  for(const [i,hits,interval] of [[5,5,.095],[5,4,.135],[1,3,.06]]){
    const mob=sample(site);
    for(let j=0;j<hits;j++){
      const at=1+j*interval;
      mob.reaction={at,i,ux:1,uz:0,side:1,weight:1.08,sk:{hits,interval}};
      fauna.update(actor,mob,at,0);
      assert.ok(flash.w>.2&&flash.w<.4);
      const held=flash.w;
      fauna.update(actor,mob,at,0);
      assert.equal(flash.w,held);
      fauna.update(actor,mob,at+interval*.83,0);
      assert.equal(flash.w,0);
    }
  }
});

test("工会人形敌人受击和重击时衣肩不拉裂，近远景共用同一次权重校正",()=>{
  // The island-only suite uses the procedural fallback. Load the shipped
  // guild buffers separately so this test exercises the authored bind pose.
  const ctx=vm.createContext({console,TextDecoder,TextEncoder,performance,AbortController,atob,
    Image:class {set src(url){this.onload();}}});
  ctx.window=ctx.self=ctx;
  for(const file of ["vendor/three.file.min","coast/platform","coast/fauna","coast/denizens","coast/assets/guild-hide"])
    vm.runInContext(readFileSync(path.join(__dirname,"..",file+".js"),"utf8"),ctx,{filename:file});
  const {rig,T}=vm.runInContext("({rig:GrandeFoes,T:RiftFileThree})",ctx);
  for(const skin of ["guard","thug"]){
    const site={skin,id:skin,size:1},actor=rig.spawn(T,site),m=sample(site);
    m.dir=0;
    rig.update(actor,m,0,0);
    assert.ok(actor.material.map);
    const {position,skinWeight}=actor.geometry.attributes;
    const weights=skinWeight.array.slice(),tri=actor.geometry.index.array;
    const base=position.array,posed=new Float32Array(base.length),pt=new T.Vector3();
    const length2=(a,i,j)=>(a[i]-a[j])**2+(a[i+1]-a[j+1])**2+(a[i+2]-a[j+2])**2;
    const edges=[];
    for(let k=0;k<tri.length;k++){
      const i=tri[k]*3,j=tri[k%3===2?k-2:k+1]*3;
      if(i>=j||base[i+1]<1.05)continue;
      const d=length2(base,i,j);
      if(d>.012**2)edges.push(i,j,d);
    }
    assert.ok(edges.length>300);
    function check(t,limit){
      rig.update(actor,m,t,0);
      actor.updateMatrixWorld(true);
      for(let i=0;i<position.count;i++)actor.getVertexPosition(i,pt).toArray(posed,3*i);
      let peak=0;
      for(let i=0;i<edges.length;i+=3)peak=Math.max(peak,length2(posed,edges[i],edges[i+1])/edges[i+2]);
      assert.ok(peak<limit**2,skin+" @ "+t+"s "+Math.sqrt(peak).toFixed(2));
    }
    m.action={name:"Ground_Slam",at:0,duration:.5};
    for(let frame=1;frame<=54;frame+=2){
      const t=frame/60;
      m.warn=t<.5?{duration:.5}:null;m.windup=Math.max(0,.5-t);m.step=+(t>=.5);
      check(t,1.85);
    }
    m.action=null;
    m.reaction={at:2,ux:.67,uz:-.742,melee:"blade",weight:1.15,side:-1,i:-1};
    for(let frame=0;frame<20;frame+=2)check(2+frame/60,1.55);
    rig.update(actor,m,2.4,0,8);
    assert.equal(actor.geometry.attributes.skinWeight,skinWeight);
    assert.deepEqual(skinWeight.array,weights);
  }
});
