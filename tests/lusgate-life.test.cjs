"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");

test("金白露穗沿用原采集记录，受击与采尽均走草穗表现，邻区晶簇保持原样",()=>{
  const {Expedition,Coast}=boot();
  const ears=Coast.sites.filter(s=>s.home==="lusgate"&&s.resource);
  assert.equal(ears.length,14);
  assert.equal(ears.filter(s=>s.flight).length,4);
  for(const s of ears){
    assert.equal(s.kind,"dewgrass",s.id);
    assert.equal(s.hp,s.flight?84:130,s.id);
    assert.equal(s.charges,2);
    assert.equal(s.recharge,300);
    assert.match(s.name,/金白露穗/);
  }
  assert.ok(Coast.sites.some(s=>s.home==="plorant"&&s.resource&&s.skin==="cluster"&&s.kind==="crystal"));
  assert.ok(Coast.sites.every(s=>s.kind!=="dewgrass"||s.home==="lusgate"));
  const game=Expedition.create(),s=game.state;
  assert.ok(!game.gm&&game.warpToZone("lusgate"));
  const m=s.mobs.find(o=>o.site.id==="lu-brook"),regen=game.stats().regen;
  Object.assign(s.player,{x:m.x+2,z:m.z});
  s.arch.settle();
  const hits=new Set();
  for(let j=0;j<1200&&(!m.dead||s.drops.length);j++){
    game.step(1/60);
    for(const e of s.effects)if(e.kind==="contact"||e.kind==="release"){
      assert.equal(e.kindHit,"dewgrass");
      hits.add(e.kind);
    }
  }
  assert.deepEqual([...hits],["contact","release"]);
  assert.equal(s.bag.dew,1);
  assert.equal(game.stats().regen,regen+1);
  const loaded=Expedition.create(),saved=loaded.state.mobs.find(o=>o.site.id==="lu-brook");
  assert.ok(saved.dead);
  assert.equal(saved.remaining,1);
  assert.equal(loaded.state.bag.dew,1);
  assert.equal(loaded.stats().regen,regen+1);
  loaded.state.cooldowns[saved.site.id]=loaded.state.time;
  loaded.step(1/60);
  assert.equal(saved.dead,false);
  assert.equal(saved.hp,saved.maxHp);
  assert.equal(saved.remaining,1);
  assert.equal(loaded.state.bag.dew,1);
});

test("原株迟到后在原位置补齐露穗，两档真网格保留原 UV，受击倒伏再复原",async()=>{
  const {ctx:c,GrandeWorld,Coast}=boot(),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
  Object.assign(c,{self:c,Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
    ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,LusgateAssets:{},
    createImageBitmap:async()=>({width:4,height:4,close(){}})});
  const include=file=>vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file+".js"),"utf8"),c);
  for(const f of ["vendor/three.file.min","vendor/gltf.file","coast/lusgate/wind"])include(f);
  GrandeWorld.get("plorant").readScans=async()=>new Map();
  const T=c.RiftFileThree,site=Coast.bySite.get("lu-brook");
  for(const k of ["grass","clump"]){
    include("coast/lusgate/mesh/"+k+".glb");
    const bytes=Uint8Array.from(Buffer.from(c.LusgateAssets[k],"base64"));
    const glb=await new c.CoastGLTFLoader().parseAsync(bytes.buffer,"");
    const scan=glb.scene.getObjectByProperty("isMesh",true),original=scan.geometry.attributes.position.array.slice();
    const r={npcs:[],sites:[],x:site.x,z:site.z,height:()=>18,prepare:async()=>{}};
    c.LusgateLife.install(r);
    await r.prepare(T,k==="grass"?"full":"light");
    const o=r.spawn(T,site),m={site,x:site.x,z:site.z,flash:0,dead:false};
    r.updateMob(o,m,1);
    assert.equal(o.children.length,0);
    if(k==="grass")r.sward={scan};
    else r.harvestScan=()=>scan;
    r.updateMob(o,m,2);
    const fans=o.children[0],mesh=fans.children[0],g=mesh.geometry;
    assert.equal(fans.children.length,2);
    assert.equal(fans.children[1].geometry,g);
    assert.equal(mesh.material.map,scan.material.map);
    assert.notEqual(mesh.material,scan.material);
    assert.deepEqual(g.attributes.uv.array,scan.geometry.attributes.uv.array);
    assert.deepEqual(g.index.array,scan.geometry.index.array);
    assert.deepEqual(original,scan.geometry.attributes.position.array);
    assert.ok(g.boundingBox.max.y>1.32&&g.boundingBox.max.y<site.labelHeight);
    const shader={uniforms:{},vertexShader:"#include <begin_vertex>",fragmentShader:"#include <map_fragment>"};
    mesh.material.onBeforeCompile(shader);
    assert.match(shader.vertexShader,/hillWind/);
    m.flash=.08;r.updateMob(o,m,3);
    assert.ok(fans.rotation.z>0);
    m.dead=true;m.fall=3;r.updateMob(o,m,3.38);
    assert.ok(o.scale.y<.01);
    m.dead=false;m.flash=0;r.updateMob(o,m,307);
    assert.equal(shader.uniforms.meadowTime.value,307);
    assert.equal(o.scale.y,site.size);
    assert.equal(fans.rotation.z,0);
    assert.equal(o.children.length,1);
  }
});

test("卢斯盖特街坊、风物和露穗均可从蓝草坡街步行接近，荧蛾不会把人引向墙里",()=>{
  const {Coast,GrandeWorld,Prologue,ctx}=boot();
  const r=GrandeWorld.get("lusgate"),terrain=ctx.SunWalk.terrain;
  const points=[...r.npcs,...r.sites,...r.waypoints];
  assert.equal(new Set(points.map(n=>n.id)).size,points.length);
  assert.ok(r.npcs.filter(n=>n.resident).length>=3);
  assert.ok(r.npcs.filter(n=>!n.resident).length>=3);
  const routes=r.sites.filter(n=>n.flight);
  assert.ok(routes.length>=4);
  for(const point of [...r.npcs,...r.sites]){
    const {x,id}=point,z=point.z+(point.rim?point.rim+.8:0);
    assert.ok(!r.blocked(x,z),id);
    assert.ok(terrain.route(...r.camp,x,z),id);
    const placed=Coast.bySite.get(id)||Prologue.npcs.find(n=>n.id===id);
    assert.equal(placed.home,r.id);
    assert.equal(placed.x,r.x+x);
    assert.equal(placed.z,r.z+point.z);
    assert.ok(Coast.walkable(placed.x,r.z+z),id);
    assert.ok(Math.abs(Coast.floor(placed.x,r.z+z)-r.height(x,z))<.001,id);
    if(point.resource){
      assert.ok(Coast.resources[point.loot]&&point.amount>0,id);
      for(let i=0;i<12;i++)assert.ok(terrain.sample(x+.8*Math.sin(i*Math.PI/6),z+.8*Math.cos(i*Math.PI/6)),id);
    }
  }
  for(const {x,z,id,flight} of routes){
    const local=r.npcs.find(n=>n.after===id);
    assert.ok(local?.reply.length&&terrain.clear(...flight,x,z),id);
    assert.ok(Math.hypot(local.x-flight[0],local.z-flight[1])<6,id);
  }
  // The walking capsule at the camera's feet would brush a wall or pier.
  assert.ok(r.clear(-.2,37.7,6.59,31));
  assert.ok(r.clear(152.57,7.595,144,20.35));
  assert.ok(!r.clear(-12,0,13,0));
});

test("日轮泉可从四周饮水，普通和试炼独立恢复，满血有反馈，倒地或离开时不能使用",()=>{
  const {Coast,CoastTuning,Expedition,ctx,storage}=boot();
  const spring=Coast.npcs.find(n=>n.id==="lu-fountain"),drink=ctx.LusgateLife.drink;
  const ordinary=Expedition.create(),trial=Expedition.create({trialProfile:CoastTuning.defaults()});
  assert.equal(spring.verb,"饮水");
  assert.equal(drink(ordinary,spring),false);
  for(const g of [ordinary,trial]){
    const s=g.state,p=s.player,max=g.stats().maxHp;
    assert.ok(g.warpToZone("lusgate"));
    const saved=[...storage];
    p.hp=max-10;
    assert.equal(drink(g,spring),false);
    assert.equal(p.hp,max-10);
    for(const [dx,dz] of [[3.8,0],[0,3.8],[-3.8,0],[0,-3.8]]){
      p.x=spring.x+dx;p.z=spring.z+dz;s.arch.settle();
      p.hp=max-10;
      assert.equal(drink(g,spring),true);
      assert.equal(p.hp,max);
      assert.equal(s.effects.at(-1).text,"生命 +10");
    }
    assert.equal(drink(g,spring),true);
    assert.equal(p.hp,max);
    assert.equal(s.effects.at(-1).text,"生命已满");
    s.fallenAt=s.time;p.hp=0;
    assert.equal(drink(g,spring),false);
    assert.equal(p.hp,0);
    assert.deepEqual([...storage],saved);
  }
});

test("顺路采穗后能听到新回应，重进游戏保留收获与当日次数，原章节保持关闭",()=>{
  const {Expedition,GrandeWorld,Prologue,storage,ctx}=boot(),game=Expedition.create();
  const r=GrandeWorld.get("lusgate"),s=game.state;
  assert.ok(game.warpToZone(r.id));
  const n=Prologue.npcs.find(n=>n.id==="lu-reaper"),m=s.mobs.find(m=>m.site.id===n.after);
  const read=()=>Prologue.readLine({...n,lines:s.defeated[n.after]?n.reply:n.lines},0);
  const first=read();
  assert.equal(first.name,n.name);
  game.completeDialogue(n);
  const before=s.bag[m.site.loot],cap=m.remaining;
  const path=ctx.SunWalk.terrain.route(...r.camp,m.x-r.x,m.z-r.z);
  for(const {x,z} of path){
    const p=s.arch.world.p;
    for(let j=0;j<800&&Math.hypot(x-p.x,z-p.z)>.12;j++){
      game.setMovement({x:x-p.x,z:z-p.z});
      game.step(1/60);
    }
    assert.ok(Math.hypot(x-p.x,z-p.z)<.13);
  }
  game.setMovement({x:0,z:0});
  for(let i=0;i<900&&!m.dead;i++)game.step(1/60);
  assert.equal(m.dead,true);
  assert.equal(s.defeated[n.after],1);
  assert.notEqual(first.text,read().text);
  // Reload during the reward flight, then save and resume a second time.
  const resumed=boot({storage}).Expedition.create();
  assert.ok(resumed.state.drops.some(d=>d.source===n.after));
  for(let i=0;i<60;i++)resumed.step(1/60);
  assert.equal(resumed.state.bag[m.site.loot],before+m.site.amount);
  assert.equal(resumed.state.story[n.id],true);
  assert.equal(resumed.state.mobs.find(v=>v.site.id===n.after).remaining,cap-1);
  assert.equal(resumed.canTravel("north-ebisdo"),false);
  resumed.save();
  const again=boot({storage}).Expedition.create();
  assert.equal(again.state.bag[m.site.loot],before+m.site.amount);
  assert.ok(again.warpToZone("port"));
});
