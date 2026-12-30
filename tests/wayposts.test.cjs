"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

// Headless campaign sessions use the shipped registry, not a second combat
// implementation. Only the renderer's asset readiness is supplied by the test.
const ready={has:()=>true,loaded:()=>true};
const step=g=>g.step(1/60);
function tick(g,seconds){
  for(let i=0;i<Math.ceil(seconds*60);i++)step(g);
}
function at(g,a,dx=0,dz=0){
  const {player:p,arch,court}=g.state;
  g.setMovement({x:0,z:0});
  Object.assign(p,{x:a.x+dx,z:a.z+dz});
  arch?.settle();court?.sync();
  step(g);
}
function walk(g,destination,until,seconds=12){
  const {player:p}=g.state;
  for(let i=0;i<seconds*60&&!until();i++){
    const a=destination();
    g.setMovement({x:a.x-p.x,z:a.z-p.z});step(g);
  }
  g.setMovement({x:0,z:0});
  assert.ok(until(),"未抵达目标，当前位置 "+[p.x,p.z]);
}
function open(g){
  g.state.story.freePlay=true;g.state.stage=5;
  return g.wayposts;
}
function cross(g,start){
  const w=g.wayposts;
  at(g,start);
  assert.equal(w.nearby(),start);
  assert.ok(w.use(start));
  const before=g.state.time;
  walk(g,()=>w.target(),()=>!w.active,w.limit+1);
  assert.ok(g.state.time-before>20&&g.state.time-before<w.limit);
  assert.ok(w.done(start));
  return g.state.time-before;
}

test("驿路两端受章节限制，地图暂停、超时、切区与往返纪录都使用当前队伍的时钟和日志",()=>{
  const {Expedition,storage}=boot({wild:ready}),g=Expedition.create(),s=g.state,w=g.wayposts;
  assert.equal(w.race.length,7);
  const first=w.race[0],last=w.race.at(-1);
  at(g,last);
  assert.equal(w.nearby(),undefined);
  s.defeated.chime=1;
  assert.equal(w.use(last),false,"先完成第二幕的主角交接");
  Object.assign(s.story,{act2Started:true,"end-market":true});
  assert.equal(w.use(last),true);
  assert.equal(w.use(first),false);
  g.setRunning(false);tick(g,36);g.setRunning(true);
  assert.equal(w.active.count,0);
  tick(g,35.1);
  assert.equal(w.active,null);assert.equal(s.bag.swift,0);
  assert.equal(w.use(last),true);
  at(g,first);
  assert.equal(w.active,null);assert.equal(s.bag.swift,0);
  const forward=cross(g,first);
  assert.equal(g.zone(),"lusgate");
  assert.equal(s.bag.swift,2);assert.equal(s.heroBags.ric.swift,2);
  assert.ok(g.requestSwitchHero("ric").ok);
  const back=cross(g,last);
  assert.equal(g.zone(),"guild");
  assert.equal(s.bag.swift,2);
  assert.ok(Math.abs(Math.min(forward,back)-w.best)<.03);
  const next=boot({storage,wild:ready}).Expedition.create();
  assert.equal(next.wayposts.best,w.best);
  assert.equal(next.state.bag.swift,2);
  assert.equal(next.wayposts.active,null);
});

test("商道雾灯可以走开重试，错拍与连按无效，点亮后原生雾区局部转为魔素涌流",()=>{
  const {Expedition,storage}=boot({wild:ready}),g=Expedition.create(),w=open(g),a=w.lamp;
  at(g,a,-1,2);
  assert.equal(g.stats().law,"mist");
  assert.equal(w.nearby(),a);
  assert.ok(w.use(a));
  tick(g,.38);
  assert.equal(w.use(a),false);
  assert.equal(w.active.count,0);
  at(g,a,7);
  assert.equal(w.active,null);
  assert.equal(w.use(a),false);
  function light(){
    at(g,a,-1,2);assert.ok(w.use(a));
    for(const count of [0,1,2]){
      assert.equal(w.active.count,count);
      assert.equal(w.use(a),false);
      tick(g,w.beat().center*2.6);
      assert.ok(w.beat().aligned&&w.use(a));
    }
    assert.equal(w.active,null);
    assert.equal(g.state.bag.mana,2);
    assert.equal(g.stats().law,"surge");
  }
  light();light();
  const restored=boot({storage,wild:ready}).Expedition.create();
  at(restored,a,-1,2);
  assert.equal(restored.state.bag.mana,2);
  assert.equal(restored.stats().law,"surge");
  at(restored,a,-8,0);
  assert.equal(restored.stats().law,"mist");
});

test("观潮按镜头实际方向校准两岸，未解锁群岛不能启动，读档不会补发",()=>{
  const {Expedition,Coast,storage}=boot(),g=Expedition.create(),w=g.wayposts,a=w.tide;
  at(g,a,2,1);
  assert.equal(w.use(a),false);
  g.state.defeated["ne-leviathan"]=1;
  assert.ok(w.use(a));
  assert.equal(w.use(a,NaN),false);
  for(const id of ["wood","port"]){
    const [x,z]=Coast.warps[id],yaw=Math.atan2(a.x-x,a.z-z);
    assert.equal(w.use(a,yaw+.4),false);
    assert.equal(w.use(a,yaw+2*Math.PI),true);
  }
  assert.equal(g.state.bag.resist,2);
  assert.equal(w.done(a),true);
  const again=boot({storage}).Expedition.create();
  assert.equal(again.state.bag.resist,2);
  assert.ok(again.wayposts.done(a));
  assert.equal(g.wayposts.net,undefined);
});

test("北崖真实预警中侧移，向海岸撤出追击再等浪收网，不消耗怪物次数",()=>{
  const {Expedition,Coast,storage}=boot({wild:ready}),g=Expedition.create(),w=g.wayposts;
  const {net,bank,skiff}=w,bird=g.state.mobs.find(m=>m.site.id==="wild-tidebill-1");
  const {player:p}=g.state;
  assert.equal(g.state.mobs.filter(m=>m.site.id===bird.site.id).length,1);
  const left=bird.remaining;
  for(const a of [net,bank]){
    assert.ok(Math.hypot(a.x-bird.x,a.z-bird.z)>bird.site.leash);
    assert.ok(Coast.walkable(a.x,a.z));
    assert.equal(Coast.district(a.x,a.z).id,"port");
  }
  assert.equal(Coast.walkable(skiff.x,skiff.z),false);
  at(g,net,2.7,1);
  tick(g,3);
  assert.ok(!bird.aggressive&&w.use(net));
  walk(g,()=>bird,()=>bird.windup>0);
  assert.equal(bird.action.name,"Bill_Thrust");
  const {ux,uz}=bird.action.area;
  g.setMovement({x:-uz,z:ux});
  tick(g,.55);g.setMovement({x:0,z:0});tick(g,.55);
  assert.ok(w.won());
  assert.equal(w.target(),bank);
  assert.equal(g.state.bag.dodge,0);
  const resumed=boot({wild:ready,storage}).Expedition.create(),rw=resumed.wayposts;
  assert.equal(rw.active,null);
  at(resumed,rw.net);
  assert.ok(rw.won()&&rw.use(rw.net));
  assert.equal(rw.target(),rw.bank);
  assert.equal(resumed.state.bag.dodge,0);
  walk(g,()=>bank,()=>Math.hypot(p.x-bank.x,p.z-bank.z)<2);
  tick(g,8);
  assert.ok(w.done(net)&&!bird.dead&&!bird.aggressive);
  assert.equal(bird.remaining,left);
  assert.equal(g.state.bag.dodge,2);
  const again=boot({wild:ready,storage}).Expedition.create();
  at(again,net);
  assert.equal(again.wayposts.use(again.wayposts.net),false);
  assert.equal(again.state.bag.dodge,2);
});

test("潮瓷鹭未就绪、站着吃直刺、离开浅湾均不获奖，先击杀后发现可直接去岸边",()=>{
  let live=false;
  const {Expedition}=boot({wild:{has:()=>true,loaded:()=>live}}),g=Expedition.create(),w=g.wayposts;
  const {net,bank}=w,bird=g.state.mobs.find(m=>m.site.id==="wild-tidebill-1");
  at(g,net);
  assert.equal(w.use(net),false);
  live=true;assert.ok(w.use(net));
  walk(g,()=>bird,()=>bird.windup>0);
  tick(g,1.15);assert.equal(w.won(),false);
  at(g,net,25,12);
  assert.equal(w.active,null);
  assert.equal(g.state.bag.dodge,0);
  tick(g,12);
  g.state.defeated[bird.site.id]=1;
  at(g,net);
  assert.ok(w.use(net));
  assert.equal(w.target(),bank);
  at(g,bank);tick(g,8);
  assert.equal(g.state.bag.dodge,2);
});

test("离场、暂存及 GM 试跑不会把挑战进度或奖励写回普通存档",()=>{
  const {Expedition,CoastTuning,storage}=boot(),g=Expedition.create(),w=open(g);
  at(g,w.lamp);
  assert.ok(w.use(w.lamp));
  g.save();
  assert.equal(Expedition.create().wayposts.active,null);
  assert.ok(g.warpToZone("port"));step(g);
  assert.equal(w.active,null);
  const prior=JSON.stringify([...storage]);
  const trial=Expedition.create({trialProfile:CoastTuning.defaults()});
  const tw=open(trial);
  at(trial,tw.lamp);
  assert.ok(tw.use(tw.lamp));
  for(let i=0;i<3;i++){
    tick(trial,tw.beat().center*2.6);
    assert.ok(tw.use(tw.lamp));
  }
  assert.equal(JSON.stringify([...storage]),prior);
});

test("地区图不与玩家箭头争位，地标在脚下仍能显示名称，未开放时不露出入口",()=>{
  const {ctx,Expedition}=boot(),g=Expedition.create(),w=g.wayposts;
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../coast/wayposts.js"),"utf8"),ctx);
  const texts=[],draw={save(){},restore(){},strokeText(){},fillText(name){texts.push(name);}};
  const drawAtPlayer=()=>ctx.drawWaypostChart(draw,g,()=>({x:160,y:135}),[{x:160,y:135}],320,240,1);
  g.state.localZone="guild";
  drawAtPlayer();assert.deepEqual(texts,[]);
  open(g);drawAtPlayer();
  assert.deepEqual(texts,[w.race[0].name]);
});

test("路肩各处均可停靠，不会在起点或收网处进入其他敌人的警戒范围",()=>{
  const {Coast,Expedition}=boot({wild:ready}),g=Expedition.create();
  const foes=g.state.mobs.filter(m=>!m.site.resource&&!m.practice);
  for(const a of g.wayposts.points){
    assert.ok(Coast.walkable(a.x,a.z),a.name);
    const radius=a.index!=null?5.8:4.6;
    for(const m of foes){
      const gap=Math.hypot(a.x-m.x,a.z-m.z)-radius;
      assert.ok(gap>Math.max(11,m.site.notice||0),a.name+" 距 "+m.site.id+" 的净空仅 "+gap.toFixed(2)+" 米");
    }
  }
});

test("实际潮线在鹭旁，岸灯在干地，船体各角位于现有海面",()=>{
  const {Coast,Expedition}=boot({wild:ready}),g=Expedition.create();
  const {skiff,bank}=g.wayposts,m=g.state.mobs.find(m=>m.site.id==="wild-tidebill-1");
  const wet=(x,z)=>!Coast.land(x,z)&&!Coast.deck(x,z)&&(Coast.uplands.probe(x,z,true)?.y??-2.4)<=-1.49;
  for(const q of [bank,m]){
    let nearest=Infinity;
    for(let i=0;i<64;i++){
      const a=i*Math.PI/32;
      for(let d=.25;d<=6;d+=.25)if(wet(q.x+d*Math.cos(a),q.z+d*Math.sin(a))){
        nearest=Math.min(nearest,d);break;
      }
    }
    assert.ok(nearest>=3&&nearest<=6,"水线距离 "+nearest);
  }
  for(const dx of [-2,0,2])for(const dz of [-1,0,1])assert.ok(wet(skiff.x+dx,skiff.z+dz));
});
