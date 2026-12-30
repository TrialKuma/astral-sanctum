"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const boot=require("./helpers/campaign.cjs");
const source=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");

test("运木古道的提示、走路和翻滚遵守同一条主线封锁线，解锁后不必重进场景",()=>{
  const {Coast:c,Expedition}=boot({hero:"knibbs"});
  const g=Expedition.create(),s=g.state,p=s.player,b=c.bridges.find(b=>b.to==="wood");
  const mid=c.crossing(b,.5),move={x:mid.dx,z:mid.dz};
  function approach(roll){
    Object.assign(p,c.crossing(b,.48));
    s.running=true;s.guideTime=0;s.manual=move;s.events.length=0;
    if(roll)assert.ok(g.roll(move));
    for(let j=0;j<90;j++)g.step(1/60);
    return c.deck(p.x,p.z).t;
  }
  for(const crab of [0,1]){
    s.defeated.chime=crab;
    assert.equal(g.passageLock(b),1);
    Object.assign(p,c.crossing(b,.09));
    assert.deepEqual(Array.from(g.passageHint()),["运木古道封闭","先完成北埃比斯度主线"]);
    const t=approach(crab);
    assert.equal(g.zone(),"port");
    assert.ok(t<.5&&(.5-t)*b.length<.35);
    assert.match(g.passageHint().join(" "),/运木古道封闭.*北埃比斯度主线/);
    assert.doesNotMatch(g.passageHint().join(" "),/鸣钟巨蟹/);
  }
  s.defeated["ne-leviathan"]=1;
  assert.equal(g.passageLock(b),0);
  assert.equal(g.passageHint(),undefined);
  assert.ok(approach(false)>.55);
  assert.equal(g.zone(),"wood");
  assert.doesNotMatch(s.events.join(" "),/封闭/);
});

test("在入口就能看到该路的通行条件，掉头、换路、拿到印记不会遗留旧提示",()=>{
  const {Coast:c,Expedition}=boot({hero:"knibbs"});
  const g=Expedition.create(),s=g.state;
  const visit=to=>{
    const b=c.bridges.find(b=>b.to===to);
    Object.assign(s.player,c.crossing(b,.09));
    return g.passageHint()?.join(" ");
  };
  assert.match(visit("guild"),/联合工会关道封闭 先击败鸣钟巨蟹/);
  assert.match(visit("wood"),/运木古道封闭 先完成北埃比斯度主线/);
  const [x,z]=c.warps.port;
  Object.assign(s.player,{x,z});assert.equal(g.passageHint(),undefined);
  s.defeated.chime=1;
  assert.equal(visit("guild"),undefined);
  assert.match(visit("star"),/东西两岸的印记/);
  s.defeated["keeper-23"]=1;
  assert.match(g.passageHint()[1],/白帆领航者/);
  s.defeated["skipper-29"]=s.defeated["ne-leviathan"]=1;
  assert.equal(g.passageHint(),undefined);
});

test("每个连接两岸的过道都用实际地区权限，试跑只保留实体双印潮闸",()=>{
  const {Coast:c,CoastTuning,Expedition}=boot({hero:"knibbs"});
  const game=Expedition.create();
  const flags=["chime","rift","pl-giant","ne-leviathan","grove-gate","keeper-23","skipper-29"];
  for(const id of ["",...flags]){
    if(id)game.state.defeated[id]=1;
    for(const b of c.bridges){
      for(const side of [-1,1]){
        const at=c.crossing(b,.5+side/b.length);
        assert.equal(c.district(at.x,at.z).id,side<0?b.from:b.to,b.name);
      }
      const lock=game.passageLock(b);
      if(b.gate&&!game.opened())assert.equal(lock,1);
      else assert.equal(lock,!game.canTravel(b.to)?1:!game.canTravel(b.from)?-1:0,b.name);
    }
  }
  const trial=Expedition.create({trialProfile:CoastTuning.defaults()});
  for(const b of c.bridges)assert.equal(trial.passageLock(b),b.gate?1:0,b.name);
});

function tides(detail){
  const {Coast:c}=boot({hero:"knibbs"});
  const library={};
  vm.compileFunction(source("vendor/three.file.min.js"),["window"])(library);
  const T=library.RiftFileThree,scene=new T.Group();
  // No library, DOM, model loader or network is available on this path.
  const context=vm.createContext({});
  vm.runInContext(source("coast/route-gates.js"),context);
  const api=context.createRouteGates(T,scene,c,detail);
  return {c,scene,api};
}

test("封路水幕适配实际路宽，反向翻转、解锁、地图、室内及专属城门均同步",()=>{
  for(const detail of ["light","full"]){
    const {c,scene,api}=tides(detail);
    let current,lock=1,field;
    const g={state:{time:3},opened:()=>false,passageLock:b=>current===b?lock:0};
    for(const b of c.bridges){
      current=b;
      const mid=c.crossing(b,.5);
      g.state.player=mid;
      api.update(g,false);
      const shown=scene.children.filter(n=>n.visible);
      if(b.gate){
        assert.equal(shown.length,0,"双印潮闸保留原本的封印");
        continue;
      }
      // An open hillside also needs a portion of the curtain on each
      // traversable shoulder and side trail. Check each at its surveyed
      // position, separately from the one curtain across the main road.
      const side=(c.uplands?.wards||[]).filter(r=>r.b===b&&
        Math.hypot(mid.x-r.mid.x,mid.z-r.mid.z)<(r.shoulder&&!r.branch?22:105));
      assert.equal(shown.length,1+side.length,b.name);
      const panels=new Set(shown);
      for(const r of side){
        const part=[...panels].find(o=>o.position.x===r.mid.x&&o.position.z===r.mid.z);
        assert.ok(part,b.name+" 侧坡缺少封印");
        const u=part.getObjectByName("逆流").material.uniforms;
        assert.equal(u.span.value,r.span);
        assert.equal(part.children.length,r.shoulder&&!r.branch?2:3);
        assert.ok(part.children.every(m=>m.material.isShaderMaterial&&m.material.transparent&&!m.material.depthWrite));
        panels.delete(part);
      }
      assert.equal(panels.size,1,b.name);
      const [gate]=panels,water=gate.getObjectByName("逆流"),spray=gate.getObjectByName("飞沫");
      assert.equal(gate.children.length,3);
      assert.ok(gate.children.every(m=>m.material.isShaderMaterial&&m.material.transparent&&!m.material.depthWrite));
      const u=water.material.uniforms;
      assert.ok(u.span.value>=c.widthAt(b,.5)&&u.span.value<c.widthAt(b,.5)+1,b.name);
      assert.ok(spray.geometry.index.count<=(detail==="light"?48:96)*6);
      field??=u.currents.value;
      assert.equal(field,u.currents.value);
      const toward=()=>Math.sin(gate.rotation.y)*mid.dx+Math.cos(gate.rotation.y)*mid.dz;
      assert.ok(toward()>.98);
      assert.equal(gate.position.x,mid.x);assert.equal(gate.position.z,mid.z);
      if(b.to==="guild"){
        api.update(g,false,b);assert.equal(gate.visible,false,"城门就绪后撤掉后备水幕");
      }
      api.update(g,true);assert.ok(shown.every(o=>!o.visible));
      g.state.dwelling={inside:true};
      api.update(g,false);assert.equal(gate.visible,false);
      g.state.dwelling.inside=false;
      lock=-1;api.update(g,false);assert.ok(gate.visible&&toward()<-.98);
      lock=0;api.update(g,false);assert.ok(shown.every(o=>!o.visible));
      lock=1;
    }
  }
});

test("波纹跟随实际触碰点，贴住不连闪，松开后可从另一侧触发",()=>{
  const {c,scene,api}=tides("full");
  const b=c.bridges.find(b=>b.to==="wood"),mid=c.crossing(b,.5);
  const s={time:10},g={state:s,opened:()=>false,passageLock:r=>b===r?1:0};
  const at=(lateral,ahead=0)=>({x:mid.x+mid.dz*lateral+mid.dx*ahead,z:mid.z-mid.dx*lateral+mid.dz*ahead});
  s.player=at(2,-3);api.update(g,false);
  const gate=scene.children[0],u=gate.getObjectByName("逆流").material.uniforms;
  assert.equal(u.impact.value.y,2);
  s.player=at(2);api.update(g,false);
  assert.ok(Math.abs(u.impact.value.x-2)<.02);assert.equal(u.impact.value.y,0);
  s.time+=.2;api.update(g,false);
  assert.ok(Math.abs(u.impact.value.y-.2)<1e-6);
  s.time+=2;api.update(g,false);
  assert.equal(u.impact.value.y,2);
  const from=d=>{api.update(g,false,null,{position:at(0,d)});return u.foreground.value;};
  assert.ok(from(-1)<from(.61)&&from(.61)<from(2));
  s.player=at(0,-.9);api.update(g,false);
  s.player=at(-1.1);api.update(g,false);
  assert.ok(Math.abs(u.impact.value.x+1.1)<.02);assert.equal(u.impact.value.y,0);
  s.time+=1;s.player=at(0,-140);api.update(g,false);assert.equal(gate.visible,false);
});

test("近处解锁水幕向两边退潮，地图或换区时不残留",()=>{
  const {c,scene,api}=tides("full"),b=c.bridges.find(b=>b.to==="wood");
  const s={time:1,running:true,player:c.crossing(b,.45)};
  let lock=1;
  const game={state:s,opened:()=>false,passageLock:r=>b===r?lock:0};
  api.update(game,false);
  const gate=scene.children[0],u=gate.getObjectByName("逆流").material.uniforms;
  lock=0;api.update(game,false);
  s.time+=.31;api.update(game,false);
  assert.ok(gate.visible&&u.release.value>0&&u.fade.value<1);
  s.time+=.36;api.update(game,false);assert.equal(gate.visible,false);
  lock=1;api.update(game,false);assert.equal(u.release.value,0);
  lock=0;api.update(game,false);
  api.update(game,true);api.update(game,false);
  assert.equal(gate.visible,false);
});
