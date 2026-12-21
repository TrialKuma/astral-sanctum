const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadExpedition() {
  const saves = new Map();
  const context = vm.createContext({
    location: {reload(){}},
    rand:()=>.51,
    localStorage: {
      getItem: key => saves.get(key) ?? null,
      setItem: (key, value) => saves.set(key, value),
      removeItem: key => saves.delete(key)
    }
  });
  context.window = context;
  vm.runInContext("Math.random=()=>rand()",context);
  for (const file of ["platform","spells","chart","tuning",...require("./helpers/engine.cjs")]) {
    vm.runInContext(readFileSync(path.join(__dirname,"../coast",file+".js"),"utf8"),context,{filename:file});
  }
  const {create,coast,tuning,cards}=vm.runInContext(
    "({create:Expedition.create,coast:Coast,tuning:CoastTuning,cards:Rift.skills})",context);
  const balance=vm.runInContext("CoastBalance",context);
  return {game:create(),create,coast,tuning,cards,saves,context,balance};
}

function finishHunt(game, mob) {
  Object.assign(game.state.player, { x: mob.x, z: mob.z + 1, shotCd: 0 });
  mob.hp = 1;
  for(let j=0;j<26&&!mob.dead;j++)game.step(1/60);
  assert.equal(mob.dead, true);
}

function hunt(game,id) {
  return game.state.mobs.find(m=>m.site.id===id);
}
function clearSite(game,id) {
  const m=hunt(game,id);
  assert.ok(game.available(m),id);
  finishHunt(game,m);
}
function tickFor(game,seconds) {
  for(let j=0;j<Math.round(seconds*60);j++)game.step(1/60);
}
function fire(g,i,x,z){
  assert.ok(g.begin(i),"begin S0"+(i+1));
  assert.ok(g.cast(x,z),"cast S0"+(i+1));
}
function trial(){
  const {create,tuning}=loadExpedition(),g=create({trialProfile:tuning.defaults()});
  g.gm.unlockCards();
  for(const flag of ["freezeFoes","freeCast","stopBasic","stopRegen"])g.gm.setFlag(flag,true);
  return g;
}
function isolated(g,items){
  for(const m of g.state.mobs){
    m.dead=true;g.state.cooldowns[m.site.id]=Infinity;
  }
  const p=g.state.player;
  return items.map(([dx,dz],i)=>{
    const m=g.state.mobs[i];
    Object.assign(m,{x:p.x+dx,z:p.z+dz,hp:1e7,maxHp:1e7,st:500,maxSt:500,dead:false});
    return m;
  });
}
test("新档开放双火、10 格和翻滚，站在南码头不会自动成长",()=>{
  const {game:g,coast}=loadExpedition(),s=g.state;
  assert.deepEqual([s.stage,s.slots,...s.deck,s.orbs.length,s.orbCapacity],[1,1,0,0,10]);
  assert.equal(s.unlockedSkills.filter(Boolean).length,1);
  assert.ok(!["fire","ice","wind"].some(g.canDrive));
  const st=g.stats();assert.deepEqual([st.maxHp,st.regen,st.baseAtk,st.range],[100,.5,10,3.2]);
  assert.ok(s.mobs.filter(g.available).every(m=>m.site.home==="port"&&(m.site.resource?m.maxSt===0:m.maxSt>0)));
  assert.equal(g.stats().moveSpeed,6);
  assert.equal(g.stats().critRate,0);
  assert.equal(g.stats().sCritRate,0);
  tickFor(g,45);
  assert.equal(s.orbs.length,0);
  assert.equal(s.player.hp,g.stats().maxHp);
  assert.ok(g.roll());assert.ok(s.player.inv>0);
  assert.ok(!g.roll());
  assert.ok(!g.warpToZone("wood"));
  const bridge=coast.bridges.find(b=>b.to==="wood");
  const a=coast.crossing(bridge,.49),b=coast.crossing(bridge,.51);
  Object.assign(s.player,{x:a.x,z:a.z,roll:0});
  s.manual={x:b.x-a.x,z:b.z-a.z};
  tickFor(g,.45);
  assert.equal(g.zone(),"port");
});

test("跑姿只跟随有效位移，碰撞、暂停和闪避均不累计跑步里程",()=>{
  const {create,coast}=loadExpedition();
  const run=create(),s=run.state,p=s.player;
  s.manual.z=1;
  tickFor(run,1);
  assert.ok(Math.abs(p.travel-run.stats().moveSpeed)<1e-6);
  coast.addObstacle(p.x,p.z+.55,.54);
  tickFor(run,.5);
  assert.ok(Math.abs(p.travel-run.stats().moveSpeed)<1e-6);
  s.running=false;s.manual.z=1;
  tickFor(run,.5);
  assert.ok(Math.abs(p.travel-run.stats().moveSpeed)<1e-6);
  s.running=true;s.manual.z=0;
  clearSite(run,"dock-salt");run.roll();tickFor(run,.4);
  assert.ok(Math.abs(p.travel-run.stats().moveSpeed)<1e-6);
});

test("短刃起手 3.2 米，出刀交替且在接触帧顿 45ms，怪物平 A 直接换血",()=>{
  for(const id of ["dock-salt","dock-stag"]){
    const {game:g}=loadExpedition(),s=g.state,m=hunt(g,id),p=s.player;
    Object.assign(p,{x:m.x,z:m.z+3});
    tickFor(g,.1);
    assert.equal(m.hp,m.maxHp);
    assert.equal(p.swing.clip,"Melee_Slash_A");
    tickFor(g,.083);
    assert.equal(m.maxHp-m.hp,5);
    assert.equal(s.effects.find(e=>e.kind==="blade").at,m.reaction.at);
    const time=s.time;
    assert.ok(s.hitstop>0&&s.hitstop<=.045);
    g.step(s.hitstop);
    assert.equal(s.time,time);
    tickFor(g,.37);
    assert.equal(m.warn,null);
    assert.ok(p.hp<100&&m.action.name===(id==="dock-salt"?"Claw_Snap":"Gore_Thrust"));
    tickFor(g,.53);assert.equal(p.swing.clip,"Melee_Slash_B");
    assert.equal(m.maxHp-m.hp,10);
    p.hp=.1;tickFor(g,1);
    assert.equal(s.deaths,1);assert.equal(m.hp,m.maxHp-10);assert.equal(m.warn,null);
    tickFor(g,8);assert.equal(m.hp,m.maxHp);
  }
});

test("首岛 17 处资源与 12 处猎物，静态桩零仇恨，整数加法且当前面板完全确定伤害",()=>{
  const {game:g,context}=loadExpedition(),s=g.state,p=s.player;
  const port=s.mobs.filter(g.available),nodes=port.filter(m=>m.site.resource);
  assert.equal(nodes.length,17);assert.equal(port.length,29);
  assert.ok(port.every(m=>["salt","bud","dew"].includes(m.site.loot)));
  const tree=nodes[0];
  for(const chance of [.97,.01]){
    context.rand=()=>chance;
    Object.assign(p,{x:tree.x,z:tree.z+3,shotCd:0});
    tickFor(g,.33);
    assert.equal(tree.maxHp-tree.hp,chance===.97?10:20);
  }
  assert.ok(!tree.aggressive&&tree.x===tree.site.x&&tree.z===tree.site.z);
  assert.ok(s.orbs.includes("fire"));
  assert.equal(p.hp,100);
  tickFor(g,1);assert.equal(g.stats().baseAtk,11);assert.equal(g.stats().atkMult,1);
  assert.equal(g.gainLabel("salt",2),"攻击力 +2");
  clearSite(g,"harvest-1");tickFor(g,.45);
  assert.equal(g.stats().maxHp,105);
  clearSite(g,"harvest-6");tickFor(g,.45);
  assert.equal(g.stats().regen,1);
  p.hp=25;g.warpToZone("port");tickFor(g,2);assert.equal(p.hp,105);
});

test("远程怪先发追踪水弹再以 14m/s 扇形封路，移动吃平 A，翻滚可抵消",()=>{
  for(const dodge of [false,true]){
    const {game:g}=loadExpedition(),s=g.state,p=s.player,m=hunt(g,"west-pack");
    Object.assign(p,{x:m.x,z:m.z+7});
    tickFor(g,.33);
    assert.ok(s.shots[0].homing);
    s.manual.x=1;tickFor(g,.22);
    if(dodge){s.manual={x:0,z:-1};assert.ok(g.roll());}
    s.manual.x=0;tickFor(g,.85);
    assert.equal(p.hp===100,dodge);
    if(dodge)continue;
    tickFor(g,.44);
    assert.equal(m.warn.duration,.5);
    tickFor(g,.42);
    const shots=s.shots.filter(o=>!o.homing&&o.from===m.site.id);
    assert.ok(shots.length>=5);
    assert.ok(shots.every(o=>Math.abs(Math.hypot(o.dx,o.dz)-14)<.01&&o.power===m.site.power*3));
  }
});

test("长矛最多直刺两体，短杖有射程代价，未解锁不能换武器",()=>{
  const {game,create,tuning}=loadExpedition();
  assert.ok(!game.switchWeapon("spear")&&!game.switchWeapon("wand"));
  clearSite(game,"chime");assert.ok(game.switchWeapon("spear"));
  assert.equal(create().state.weapon,"spear");assert.equal(game.stats().range,5.2);
  for(const id of ["blade","spear","wand"]){
    const g=create({trialProfile:{...tuning.defaults(),critChance:0}});
    g.gm.setFlag("freezeFoes",true);g.switchWeapon(id);
    const mobs=isolated(g,[[2.7,0],[4,.2],[4.7,0],[5,.96],[5.3,0]]);
    tickFor(g,.65);
    assert.deepEqual(mobs.map(m=>1e7-m.hp),id==="spear"?[7,7,0,0,0]:id==="wand"?[3,0,0,0,0]:[5,0,0,0,0]);
    if(id==="spear")assert.ok(g.stats().attackInterval>.8);
  }
});

test("反复猎杀和原地重生，每次结算实际成长，暂停与刷新都不跳过计时",()=>{
  const {game:g,create}=loadExpedition(),s=g.state,m=hunt(g,"dock-salt");
  for(const {site} of s.mobs){
    const elite=site.isBoss||["mine","reef","bonus","shoal","tower"].includes(site.role);
    const [min,max]=elite?[12,20]:[4,8];
    assert.ok(site.amount>0&&site.respawn>=min&&site.respawn<=max,site.id);
  }
  const before=g.stats().basicDps;
  clearSite(g,m.site.id);
  assert.equal(s.drops[0].qty,2);
  g.save();const loaded=create();tickFor(loaded,.4);
  assert.equal(loaded.state.bag.salt,2);assert.ok(hunt(loaded,m.site.id).dead);
  tickFor(g,.4);
  const first=g.stats().basicDps;assert.ok(first>before);
  assert.equal(g.reward(m).qty,2);
  s.running=false;tickFor(g,9);assert.ok(m.dead);
  s.running=true;tickFor(g,m.site.respawn);assert.ok(g.available(m));
  clearSite(g,m.site.id);tickFor(g,.5);assert.equal(s.bag.salt,4);
  assert.ok(g.stats().basicDps>first);assert.equal(s.defeated[m.site.id],2);
});

test("同一只码头蟹从多次换血到普攻碾压，重刷不会给旧怪抬血",()=>{
  const {game:g}=loadExpedition(),s=g.state,p=s.player,m=hunt(g,"dock-salt");
  const originalHp=m.maxHp;
  Object.assign(p,{x:m.x,z:m.z+3});
  for(let i=0;i<8;i++){
    const prev=s.defeated[m.site.id];
    p.hp=g.stats().maxHp;
    for(let j=0;j<800&&s.defeated[m.site.id]===prev;j++){
      if(m.warn && m.windup<.17 && !p.rollCd)g.roll();
      g.step(1/60);
    }
    assert.equal(s.defeated[m.site.id],prev+1);
    // Collect and wait for the complete respawn before re-engaging.
    g.warpToZone("port");tickFor(g,7);
    Object.assign(p,{x:m.x,z:m.z+3});
    assert.equal(m.maxHp,originalHp);
  }
  assert.equal(s.deaths,0);assert.equal(s.bag.salt,16);
  // Seven defended hits at 26 attack, down from ten attacks at spawn.
  tickFor(g,5.5);
  assert.ok(m.dead);assert.equal(s.defeated[m.site.id],9);
});

test("旧驱策仅供 GM 打开，正常游戏用 S04 双冰自施放并震退贴脸目标",()=>{
  const {game:g,create,tuning}=loadExpedition(),s=g.state,p=s.player;
  s.orbs=["ice","wind","ice"];
  assert.ok(!g.drive("ice"));
  clearSite(g,"east-pack");assert.ok(g.equip(3,0));
  const m=hunt(g,"dock-salt");
  Object.assign(p,{x:m.x,z:m.z+2,shotCd:2});
  s.orbs=["ice","wind","ice"];
  const old=m.z;
  fire(g,3,p.x+10,p.z);
  assert.equal(p.barrierTime,6);assert.ok(!("shield" in p));assert.ok(m.z<old-2);assert.equal(m.hp,m.maxHp);
  assert.deepEqual([...s.orbs],["wind"]);
  tickFor(g,1);assert.ok(p.barrierTime>4.9&&p.barrierTime<5.1);
  g.warpToZone("port");tickFor(g,7.25);assert.equal(p.barrierTime,0);
  for(const color of ["fire","ice","wind"]){
    const gm=create({trialProfile:tuning.defaults()}),q=gm.state;
    q.orbs.push("fire","ice","wind",color,color);
    assert.ok(!gm.drive(color));gm.gm.setFlag("legacyDrive",true);
    assert.ok(gm.drive(color));
    assert.equal(q.orbs.length,2);assert.equal(gm.counts()[color],0);
    assert.equal("shield" in q.player,false);
    assert.equal(q.player.barrierTime,9);assert.equal(q.suppressed[color],8);
    tickFor(gm,8.1);assert.equal(q.suppressed[color],0);assert.ok(q.player.barrierTime>0);
    tickFor(gm,1);assert.equal(q.player.barrierTime,0);
  }
});

test("精英重砸前摇半秒，伤害为平 A 三倍，翻滚无敌可躲",()=>{
  for(const dodge of [false,true]){
    const {game:g}=loadExpedition(),s=g.state,p=s.player,m=hunt(g,"east-pack");
    p.x=m.x;p.z=m.z+2;
    tickFor(g,2.26);assert.ok(m.warn&&m.windup<.16);assert.equal(m.warn.duration,.5);
    const hp=p.hp;
    if(dodge){s.manual.x=1;assert.ok(g.roll());}
    tickFor(g,.25);assert.equal(m.step,1);
    assert.equal(Math.max(0,Math.round(hp-p.hp)),dodge?0:m.site.power*3);
  }
});

test("满槽后命中、击杀均不产珠，留住原有异色珠与存档顺序",()=>{
  const {game:g,context,create}=loadExpedition(),s=g.state,p=s.player;
  const m=hunt(g,"harvest-0");
  Object.assign(p,{x:m.x,z:m.z+2});
  s.orbs=["wind",...Array(9).fill("ice")];
  context.rand=()=>.99;
  tickFor(g,.4);assert.equal(s.orbs[0],"wind");assert.equal(s.orbSerial,0);
  context.rand=()=>.02;
  tickFor(g,1.65);
  assert.deepEqual([...s.orbs],["wind",...Array(9).fill("ice")]);
  assert.equal(s.orbSerial,0);assert.ok(!g.canCast(0));assert.ok(m.dead);
  g.save();assert.deepEqual([...create().state.orbs],[...s.orbs]);
});

test("瞄准全局 0.15 倍，取消不消耗，施放按配方扣除，指示器按射程截断",()=>{
  const {game:g}=loadExpedition(),s=g.state,p=s.player;
  s.orbs.push("fire","ice","fire");p.rollCd=1;
  assert.ok(g.begin(0));assert.ok(!g.drive("ice"));assert.ok(!g.roll());
  g.aimVector(2,0);assert.equal(s.aim.x,p.x+11);
  tickFor(g,1);assert.ok(Math.abs(s.time-.15)<1e-6&&Math.abs(p.rollCd-.85)<1e-6);
  s.aim.cancel=true;assert.ok(!g.cast(p.x+1,p.z));
  assert.deepEqual([...s.orbs],["fire","ice","fire"]);assert.equal(s.fields.length,0);
  tickFor(g,1);assert.ok(Math.abs(s.time-1.15)<1e-6);
  fire(g,0,p.x+30,p.z);assert.equal(s.fields[0].x,p.x+11);
  assert.deepEqual([...s.orbs],["ice"]);
});


test("新区门槛、支线掉卡、换卡与跨区存档各自独立",()=>{
  const {game:g,create,saves}=loadExpedition(),s=g.state;
  for(const key of ["astral-coast-longshore-v1","astral-coast-vblood-v2"])saves.set(key,"legacy");
  assert.ok(!g.equip(1,0)&&!g.unequip(0));
  clearSite(g,"east-pack");clearSite(g,"west-pack");
  assert.ok(s.unlockedSkills[2]);assert.equal(s.slots,1);assert.ok(!g.canTravel("wood"));
  assert.ok(g.equip(2,0));assert.deepEqual([...s.deck],[2]);assert.ok(g.equip(0,0));
  clearSite(g,"chime");assert.deepEqual([s.stage,s.slots,...s.deck],[2,2,0,1]);
  assert.ok(g.warpToZone("wood"));assert.equal(g.zone(),"wood");
  assert.ok(!g.canTravel("bell"));assert.ok(hunt(g,"dock-salt").maxSt>0);
  assert.deepEqual([...create().state.deck],[0,1]);
  clearSite(g,"grove-west");clearSite(g,"grove-east");
  assert.ok(g.equip(3,1));assert.ok(g.equip(4,0));assert.ok(!g.equip(4,2));
  assert.ok(g.equip(4,1));assert.deepEqual([...s.deck],[3,4]);
  clearSite(g,"grove-gate");assert.deepEqual([s.stage,s.slots,...s.deck],[3,3,3,4,6]);
  g.save();const r=create();
  assert.deepEqual([...r.state.deck],[3,4,6]);assert.equal(r.zone(),"wood");
  assert.ok(r.canTravel("bell"));assert.ok(!r.canTravel("sail"));
  assert.ok(r.unequip(0));assert.ok(r.equip(1));assert.deepEqual([...r.state.deck],[4,6,1]);
  assert.equal(saves.get("astral-coast-longshore-v1"),"legacy");
  assert.equal(saves.get("astral-coast-vblood-v2"),"legacy");
});

test("一区从首只蟹开始有韧性，二区火球标记 HEAT 后普攻追击至 BREAK，击溃清预警并放大伤害",()=>{
  const {game:g}=loadExpedition(),s=g.state,p=s.player;
  const crab=hunt(g,"dock-salt");p.x=crab.x;p.z=crab.z+4;s.orbs.push("fire","fire");
  fire(g,0,crab.x,crab.z);tickFor(g,.4);
  assert.ok(crab.heat>7&&crab.red===32&&crab.st===crab.maxSt);
  assert.equal(crab.maxHp-crab.hp,46);
  clearSite(g,"chime");g.warpToZone("wood");
  g.switchWeapon("spear");const m=hunt(g,"deer-0");Object.assign(p,{x:m.x,z:m.z+4.2,shotCd:.5});
  s.orbs.push("fire","fire");fire(g,0,m.x,m.z);tickFor(g,.4);
  assert.ok(m.heat>7&&m.red===16&&m.st===m.maxSt);
  assert.equal(g.target(10.5).site.id,m.site.id);
  const hp=m.hp,st=m.st;tickFor(g,.48);
  const normal=hp-m.hp;assert.ok(Math.abs(st-m.st-13.2)<.01&&normal>0);
  // The opening card exposes only 32 of 88. Use the newly learned ice lance.
  s.orbs.push("ice","ice");fire(g,1,m.x,m.z);
  assert.ok(g.switchWeapon("blade"));
  for(let j=0;j<412&&!m.broken;j++)g.step(1/60);
  assert.ok(m.broken>6&&s.firstBreak);assert.equal(m.warn,null);assert.equal(m.heat,0);
  const before=m.hp;tickFor(g,1.07);
  assert.ok(before-m.hp>normal*2);
});

test("独立乘区按门槛生效，双印开闸，守夜灯皇升阶后原地刷新收益",()=>{
  const {game:g}=loadExpedition(),s=g.state;
  clearSite(g,"chime");clearSite(g,"grove-gate");
  s.bag.pearl=1;s.bag.ember=1;
  assert.equal(s.stage,3);assert.equal(g.stats().critRate,0);
  clearSite(g,"shell-20");clearSite(g,"keeper-23");
  assert.ok(s.unlockedSkills[6]&&s.unlockedSkills[7]);assert.equal(s.slots,4);assert.equal(s.stage,4);
  assert.ok(g.stats().critRate>0&&g.stats().sCritRate===0);
  assert.ok(!g.opened()&&!g.canTravel("star"));
  clearSite(g,"skipper-29");
  assert.ok(g.opened()&&g.canTravel("star")&&g.stats().sCritRate>0);
  const m=hunt(g,"shell-30"),before=m.maxHp;
  clearSite(g,"warden-32");assert.equal(s.worldTier,2);
  assert.ok(m.maxHp>before);assert.equal(g.reward(m).qty,m.site.amount*2);
});

test("风刃和冰枪的弹体扫过沿途每个目标一次，按宽度、距离和朝向判定",()=>{
  for(const [i,len,half] of [[2,11,1.6],[1,12.5,.7]]){
    const g=trial(),p=g.state.player;
    const mobs=isolated(g,[[2,0],[7,half],[len,-half],[5,half+.02],[len+.02,0],[-1,0]]);
    fire(g,i,p.x+20,p.z);assert.equal(g.state.projectiles[0].d,0);
    tickFor(g,.14);assert.ok(mobs[0].hp<1e7);assert.equal(mobs[1].hp,1e7);
    const hp=mobs[0].hp;tickFor(g,.5);
    assert.equal(mobs[0].hp,hp);assert.equal(g.state.projectiles.length,0);
    assert.ok(mobs.slice(0,3).every(m=>m.hp<1e7));
    assert.ok(mobs.slice(3).every(m=>m.hp===1e7));
    if(i===1)assert.ok(mobs.slice(0,3).every(m=>m.slow>0));
  }
});

test("西湾支线回程可以用一次风刃切中三只幼蟹",()=>{
  const {game:g}=loadExpedition(),s=g.state,p=s.player;
  clearSite(g,"west-pack");assert.ok(g.equip(2,0));
  const group=s.mobs.filter(m=>m.site.id.startsWith("west-line"));
  const [a,,b]=group;
  Object.assign(p,{x:a.x-1.85,z:a.z+1.23,shotCd:1});
  s.orbs.push("wind","wind");
  fire(g,2,b.x,b.z);tickFor(g,.62);
  assert.equal(group.length,3);
  assert.ok(group.every(m=>m.hp<m.maxHp));assert.equal(g.counts().wind,0);
});

test("聚涡只拉动圈内目标，持续 2 秒，火浪扇形截止于 45° 和 8.5 米",()=>{
  const g=trial(),p=g.state.player;
  const [a,b]=isolated(g,[[4,0],[6,0]]);
  g.equip(4,0);fire(g,4,p.x+2,p.z);tickFor(g,.3);
  assert.ok(a.slow>0&&a.x<p.x+3);assert.equal(b.x,p.x+6);assert.equal(b.hp,1e7);
  tickFor(g,1.7);assert.equal(g.state.fields.length,0);
  const mobs=isolated(g,[[3,3],[8.5,0],[3,3.05],[8.51,0],[-1,0]]);
  g.equip(5,0);fire(g,5,p.x+8,p.z);
  assert.ok(mobs[0].x>p.x+3&&mobs[0].heat===8);assert.equal(mobs[1].heat,8);
  assert.ok(mobs.slice(2).every(m=>m.hp===1e7));
});

test("重陨延迟 0.45 秒并灼烧 3 秒，群星坠独立结算六次",()=>{
  for(const [i,r] of [[6,3.4],[7,4.6]]){
    const g=trial(),p=g.state.player,[m,out]=isolated(g,[[2,0],[2,r+.02]]);
    g.equip(i,0);fire(g,i,p.x+2,p.z);
    let hits=m.hp===1e7?0:1;
    const frames=[];
    for(let j=1;j<=210;j++){
      const hp=m.hp;g.step(1/60);
      if(m.hp<hp){hits++;frames.push(j);}
    }
    assert.equal(out.hp,1e7);assert.equal(g.state.fields.length,0);
    if(i===6)assert.deepEqual(frames,[27,57,87,117,147,177,207]);
    assert.equal(hits,[7,6][i-6]);
  }
});

test("同一场群星坠的每一次命中都重新检定暴击和超暴击",()=>{
  const {create,tuning,context}=loadExpedition(),g=create({trialProfile:{...tuning.defaults(),critChance:20,superChance:10,superMult:2}});
  g.gm.unlockCards();g.equip(7,0);
  for(const flag of ["freezeFoes","stopBasic"])g.gm.setFlag(flag,true);
  const [m]=isolated(g,[[2,0]]);
  fire(g,7,m.x,m.z);
  for(const level of [0,2,1,2,0,1]){
    const rolls=level===0?[.95]:[.1,level===2?.01:.95];
    context.rand=()=>rolls.shift()??.5;
    const hp=m.hp;
    for(let i=0;i<24&&m.hp===hp;i++)g.step(1/60);
    const hit=g.gm.lastHit;
    assert.ok(hp>m.hp);
    assert.deepEqual([hit.crit,hit.superCrit],[level!==0,level===2]);
    assert.equal(hit.source,"天火群星坠");
  }
});

test("GM 开八卡、四槽和珠子，改动与重置都不写进普通进度",()=>{
  const {game,create,tuning,saves}=loadExpedition();
  const cfg=tuning.defaults();
  assert.equal(cfg.skills.length,8);assert.equal(cfg.orbCapacity,10);
  assert.deepEqual(tuning.decode(tuning.encode(cfg)),cfg);
  assert.throws(()=>tuning.decode('{"version":3}'));
  assert.throws(()=>tuning.validate({...cfg,skills:[true]}));
  assert.throws(()=>tuning.validate({...cfg,fire:8,ice:6}));
  assert.throws(()=>tuning.validate({...cfg,moveSpeed:9.001}));
  clearSite(game,"dock-salt");tickFor(game,.4);game.save();
  const before=Array.from(saves);
  const g=create({trialProfile:cfg}),s=g.state;
  g.gm.unlockCards();g.gm.unlockCards();
  assert.ok(s.unlockedSkills.every(Boolean));assert.equal(s.slots,4);assert.equal(s.orbs.length,10);
  assert.deepEqual([...s.deck],[0,1,2,3]);
  g.gm.emptyOrbs();g.gm.addOrb("fire");g.gm.addOrb("ice");g.gm.addOrb("wind");g.equip(7,1);
  assert.ok(!g.begin(7));g.gm.addOrb("fire");
  fire(g,7,s.player.x,s.player.z);assert.equal(s.orbs.length,0);
  g.gm.openGate();g.gm.encounter("warden-32","defeat");g.gm.setResource("salt",45);
  g.save();g.resetSave();assert.deepEqual(Array.from(saves),before);
  assert.equal(create().state.bag.salt,2);assert.equal(create().state.stage,1);
});

test("现场指令支持暂停单步、变速、冻结弹幕、调整精华与目标重置", () => {
  const { tuning, create } = loadExpedition();
  const g = create({ trialProfile: tuning.defaults() }), { state: s, gm } = g, m=hunt(g,"deer-0");
  const p = s.player, id = m.site.id;
  gm.setFlag("stopBasic", true);
  gm.setFlag("stopRegen", true);
  gm.setFlag("freezeFoes", true);
  gm.encounter(id, "locate");
  gm.encounter(id, "heat");
  const shot = { from: id, x: p.x, z: p.z, dx: 0, dz: 0, life: 3, power: 7 };
  s.shots.push(shot);
  s.running = false;
  g.step(.05);
  assert.equal(s.time, 0);
  gm.advance(1);
  assert.ok(Math.abs(m.heat - 7) < 1e-6);
  assert.equal(shot.life, 3);
  gm.encounter(id, "break");
  assert.equal(s.shots.length, 0);
  gm.advance(.1);
  assert.ok(Math.abs(m.broken - 6.4) < 1e-6);
  gm.setSpeed(.25);
  s.running = true;
  const before = s.time;
  gm.advance(1);
  g.step(.04);
  assert.ok(Math.abs(s.time - before - .01) < 1e-6);
  gm.setFlag("freezeFoes", false);
  gm.setFlag("invincible", true);
  p.inv = 0;
  s.shots.push({ ...shot });
  g.step(.01);
  assert.equal(p.hp, 100);
  gm.setFlag("invincible", false);
  s.shots.push({ ...shot });
  g.step(.01);
  assert.equal(p.hp, 93);
  p.hp = 50;
  assert.equal(gm.setResource("bud", 2), true);
  assert.equal(p.hp, Math.round(g.stats().maxHp / 2));
  assert.equal(gm.setResource("bud", -1), false);
  gm.emptyOrbs();
  assert.equal(gm.addOrb("ice"), true);
  gm.fillOrbs();
  assert.equal(s.orbs.length, s.orbCapacity);
  assert.equal(gm.addOrb("fire"), false);
  gm.encounter(id, "defeat");
  assert.equal(gm.encounter(id, "heat"), false);
  assert.ok(s.drops.some(d => d.source === id));
  gm.encounter(id, "reset");
  assert.deepEqual([m.dead, m.hp, m.st, m.heat, m.broken], [false, m.maxHp, m.maxSt, 0, 0]);
  assert.ok(!s.drops.some(d => d.source === id));
});

test("每座岛的营地都在普攻和仇恨圈外，各岛可采点占 50% 到 60%",()=>{
  const {create,tuning,coast}=loadExpedition();
  for(const island of coast.islands){
    const g=create({trialProfile:{...tuning.defaults(),zone:island.id}});
    const local=g.state.mobs.filter(m=>m.site.home===island.id);
    const ratio=local.filter(m=>m.site.resource).length/local.length;
    assert.ok(ratio>=.5&&ratio<=.6,island.id);
    tickFor(g,1.4);
    assert.equal(g.state.player.hp,100);
    assert.equal(g.state.player.shotCd,0);
    assert.equal(g.state.orbs.length,0);
    assert.ok(local.every(m=>!m.aggressive));
  }
});

test("首领同一轮落点与扇形技能在贴脸时只扣一次重招伤害",()=>{
  const {game:g}=loadExpedition(),s=g.state,p=s.player,m=hunt(g,"chime");
  Object.assign(p,{x:m.x,z:m.z+3,shotCd:2});
  m.heavyCd=0;m.cd=2;
  tickFor(g,.2);assert.equal(m.warn.duration,.5);
  tickFor(g,.4);
  assert.ok(s.shots.length>=7&&s.shots.every(v=>v.volley===s.shots[0].volley));
  assert.equal(s.shots[0].volley.spent,true);
  tickFor(g,.45);
  assert.equal(Math.floor(p.hp),100-Math.round(m.site.power*3.5));
  assert.equal(s.deaths,0);
});

test("攻击距离严格按武器决定，射程外或翻滚打断起手时不伤害不产珠",()=>{
  const {game:g}=loadExpedition(),s=g.state,p=s.player,m=hunt(g,"harvest-0");
  p.x=m.x;p.z=m.z+3.25;
  tickFor(g,.4);assert.equal(p.swing,null);
  p.z=m.z+3.19;tickFor(g,.09);
  assert.ok(p.swing.pending);assert.equal(m.hp,m.maxHp);
  s.manual={x:0,z:1};assert.ok(g.roll());
  tickFor(g,.19);assert.equal(m.hp,m.maxHp);assert.equal(s.orbs.length,0);
});

test("瞄准拖动的屏幕方向保持不变，半程可细调，满程封顶",()=>{
  const {context}=loadExpedition(),drag=context.Rift.drag;
  for(const projection of [.56,.73,.8]){
    const distance=(x,y)=>{const v=drag(x,y,78,projection);return Math.hypot(v.x,v.z);};
    assert.equal(distance(0,0),0);
    assert.ok(distance(0,-47)>.49&&distance(0,-47)<.53);
    assert.ok(distance(0,-71)<1);
    assert.equal(distance(78,0),1);
    assert.ok(Math.abs(distance(123,-66)-1)<1e-8);
    const d=drag(-27,32,78,projection);
    assert.ok(Math.abs(d.x/(d.z*projection)+27/32)<1e-8);
  }
});

test("短杖挥动可取消，离杖后的光弹独立飞行，转场清理弹体",()=>{
  const {create,tuning}=loadExpedition();
  const g=create({trialProfile:{...tuning.defaults(),critChance:0}}),s=g.state;
  g.gm.setFlag("freezeFoes",true);
  g.switchWeapon("wand");
  const [m]=isolated(g,[[7,0]]);
  tickFor(g,.08);
  assert.ok(s.player.swing.pending);
  g.roll();
  tickFor(g,.51);
  assert.equal(m.hp,1e7);
  m.x=s.player.x+7;m.z=s.player.z;
  for(let i=0;i<80&&!s.bolts.length;i++)g.step(1/60);
  assert.equal(s.bolts.length,1);
  const e=s.bolts[0].event;
  m.z+=.32;
  g.switchWeapon("blade");
  g.step(1/60);
  assert.equal(e.Z,m.z);
  s.player.z+=2;
  tickFor(g,.24);assert.equal(m.hp,1e7);assert.ok(e.duration>.5);
  tickFor(g,.36);assert.ok(m.hp<1e7);
  assert.ok(m.reaction.uz>0,"受击方向跟随光弹的来向");
  assert.equal(m.reaction.side,e.side);
  assert.equal(s.bolts.length,0);
  g.switchWeapon("wand");
  for(let i=0;i<107&&!s.bolts.length;i++)g.step(1/60);
  assert.equal(s.bolts.length,1);
  g.gm.warp("port");
  assert.equal(s.bolts.length,0);
});

test("普通、过热和击溃怪与资源按实时距离选取，不在射程外锁定",()=>{
  const g=trial(),p=g.state.player;
  const [m]=isolated(g,[[2,0]]),tree=hunt(g,"harvest-0");
  Object.assign(tree,{dead:false,x:p.x-1,z:p.z});
  for(const phase of ["heat","broken"]){
    m[phase]=4;
    assert.equal(g.target(),tree);
    p.x+=.7;assert.equal(g.target(),m);
    p.x-=.7;m[phase]=0;
  }
  assert.equal(g.target(.9),null);
});
test("野外无脱战快回，营地回复只在出生罗盘内触发，禁回开关生效",()=>{
  const {game:g,coast}=loadExpedition(),p=g.state.player;
  assert.equal(coast.spring.x,coast.spawn.x);assert.equal(coast.spring.z,coast.spawn.z);
  p.x+=2.65;p.hp=35;tickFor(g,8);
  assert.ok(Math.abs(p.hp-39)<.001);
  const a=coast.spring;
  p.x=a.x-a.radius-.01;p.z=a.z;g.step(1/60);assert.ok(p.hp<40);
  p.x=a.x;g.step(1/60);assert.equal(p.hp,g.stats().maxHp);
  const t=trial();t.state.player.hp=11;t.state.player.x=a.x;t.state.player.z=a.z;
  t.step(.016);assert.equal(t.state.player.hp,11);
});
test("摇杆按滚动 100 ms 的净位移立即翻滚，慢推、松手、持续拖动均不重复",()=>{
  const {flick,flickRule}=loadExpedition().context.Rift;
  const r=flickRule.pixels;
  const a=flick(0,0,0);
  assert.equal(r,100);assert.equal(flickRule.ms,100);
  assert.equal(a(r-1,0,85),undefined);
  assert.equal(a(r,0,100).x,1);
  assert.equal(a(2*r+4,0,160),undefined);
  assert.equal(a(0,0,1800),undefined);assert.equal(a(-110,0,1870),undefined);
  assert.equal(flick(0,0,1800)(-110,0,1870).x,-1);
  const b=flick(0,0,10);
  assert.equal(b(0,r+1,111),undefined);
  for(let n=1;n<=12;n++)assert.equal(b(n*4,r+1,111+n*20),undefined);
  const burst=b(48,0,389);
  // The oldest retained sample in the 100 ms window is (36,101) at 291 ms.
  assert.ok(Math.abs(burst.z+(r+1)/Math.hypot(12,r+1))<1e-7&&burst.x>0);
  const c=flick(0,0,0);
  assert.equal(c(30,0,25),undefined);assert.equal(c(-10,0,56),undefined);
  assert.equal(c(0,0,78),undefined);
});
test("斩击加成同时作用于刀和风刃，独立于穿刺。技能、法术和元素标签各加一次",()=>{
  const {create,tuning,cards}=loadExpedition();
  const profile=tuning.defaults();
  Object.assign(profile,{bonus_slash:25,bonus_wind:10,bonus_skill:20,bonus_magic:5,critChance:0});
  const g=create({trialProfile:profile}),a=g.weapons;
  assert.equal(g.preview(a.blade).damage,13);assert.equal(g.preview(a.spear).damage,13);
  assert.equal(g.preview(cards[2]).damage,66);
  assert.equal(g.preview(cards[1]).damage,48);
  assert.equal(g.preview(cards[2]).matches.length,4);
  assert.equal(g.preview(cards[3]).damage,0);assert.equal(cards[3].duration,6);
  assert.ok(!cards[6].tags.includes("ice"),"耗珠配方与伤害元素分离");
  g.gm.unlockCards();g.gm.setFlag("freezeFoes",true);g.gm.setFlag("stopBasic",true);
  const [m]=isolated(g,[[4,0]]);m.site={...m.site,element:"ice",impact:"slash"};
  fire(g,2,m.x,m.z);tickFor(g,.4);
  assert.equal(1e7-m.hp,g.preview(cards[2],{defense:.5}).damage);
  assert.ok(Math.abs(m.red-g.preview(cards[2]).poise)<1e-8);
  assert.equal(g.gm.lastHit.damage,33);
  g.gm.setResource("salt",10);
  assert.equal(g.stats().baseAtk,20);assert.equal(g.stats().bonus_slash,.3);
  assert.equal(g.preview(cards[2]).damage,68);
  assert.equal(g.preview(a.blade).damage,26);assert.equal(g.preview(a.spear).damage,26);
});
test("技能染色、短刃打掉红段，破韧次击防御清零，结束恢复",()=>{
  const g=trial(),p=g.state.player;
  for(const m of g.state.mobs){m.dead=true;g.state.cooldowns[m.site.id]=Infinity;}
  const m=hunt(g,"dock-salt");Object.assign(m,{x:p.x+1,z:p.z,dead:false,hp:300,maxHp:300});
  g.gm.setFlag("freeCast",true);
  fire(g,0,m.x,m.z);tickFor(g,.38);assert.ok(m.heat>0);
  g.gm.setFlag("stopBasic",false);tickFor(g,.3);
  assert.equal(m.hp,249);assert.equal(m.red,8);assert.equal(m.st,8);
  tickFor(g,.85);assert.equal(m.hp,244);assert.ok(m.broken>6&&m.heat===0);
  tickFor(g,.85);assert.equal(m.hp,224);
  g.gm.setFlag("stopBasic",true);tickFor(g,6.6);
  assert.equal(m.broken,0);assert.equal(m.st,m.maxSt);
});

test("每只怪有自身属性，冰火互克，同系抵抗，无属性与零伤害术式不参与，混合伤害取最优",()=>{
  const {game:g,context:{Rift},coast,cards}=loadExpedition(),st=g.stats();
  const affinities=coast.sites.filter(s=>!s.resource).map(s=>s.element);
  assert.deepEqual([...new Set(affinities)].sort(),["fire","ice","none","wind"]);
  assert.equal(hunt(g,"dock-salt").site.element,"ice");
  assert.equal(hunt(g,"dock-stag").site.element,"fire");
  const factor=(i,e)=>Rift.affinity(st,cards[i],e);
  assert.equal(factor(0,"ice"),2);assert.equal(factor(1,"fire"),2);
  assert.equal(factor(1,"ice"),.5);assert.equal(factor(2,"wind"),.5);
  assert.equal(factor(0,"wind"),1);assert.equal(factor(3,"fire"),1);
  assert.equal(factor(7,"ice"),2);assert.equal(factor(7,"fire"),2);
  assert.equal(factor(4,"wind"),1);assert.equal(factor(7,"none"),1);
  assert.equal(Rift.affinity(st,g.weapons.blade,"fire"),1);
  for(const target of ["ice","fire","wind","none"]){
    const t=trial(),[m]=isolated(t,[[3,0]]);
    m.site={...m.site,element:target};
    fire(t,0,m.x,m.z);tickFor(t,.4);
    assert.equal(1e7-m.hp,g.preview(cards[0],{target,defense:.5}).damage);
    assert.equal(t.gm.lastHit.elementFactor,factor(0,target));
  }
});
test("配置导入原子校验，数值和耗珠热更新，已发出的炎弹保留旧参数",()=>{
  const {game:g,context:{Rift},saves,cards}=loadExpedition(),cfg=Rift.tuning;
  const [m]=isolated(g,[[5,0]]);m.site={...m.site,x:m.x,z:m.z};g.state.player.shotCd=10;
  g.state.orbs=["fire","fire","wind"];
  fire(g,0,m.x,m.z);
  const draft=cfg.read();
  Object.assign(draft.S01,{baseDamage:90,breakPower:46,cost:["wind"],elements:["wind"],type:"slash",heat:14,push:0});
  assert.equal(cfg.configure(cfg.decode(cfg.encode(draft))),true);
  assert.equal(g.canCast(0),true);assert.equal(cards[0].baseDamage,90);
  assert.deepEqual([...cards[0].tags],["skill","magic","slash","wind"]);
  assert.equal(g.state.fields[0].sk.baseDamage,46);
  tickFor(g,.4);assert.equal(1e7-m.hp,46);
  fire(g,0,m.x,m.z);tickFor(g,.4);
  assert.equal(1e7-m.hp,46+45);assert.equal(g.state.orbs.length,0);
  assert.ok(m.heat>13);assert.ok(Math.abs(m.red-(64+46))<1e-5);
  const saved=saves.get("astral-coast-spells-v1");
  assert.equal(cfg.encode(cfg.decode(saved)),cfg.encode(draft));
  for(const [id,patch] of [["S01",{cost:[]}],["S02",{speed:0}],["S03",{elements:["bad"]}],
    ["S05",{interval:0}],["S08",{hits:2.5}],["S07",{duration:60,interval:.05}],["S04",{duration:Infinity}]]){
    const bad=cfg.defaults();Object.assign(bad[id],patch);assert.throws(()=>cfg.configure(bad));
    assert.equal(cards[0].baseDamage,90);assert.equal(saves.get("astral-coast-spells-v1"),saved);
  }
  cfg.configure(cfg.defaults());assert.equal(cards[0].baseDamage,46);
  assert.ok(!saves.has("astral-coast-spells-v1"));
});
test("调校后的 S02 至 S08 按各自范围、时序、多段和障壁时长结算，与卡面相符",()=>{
  for(let i=1;i<8;i++){
    const {create,tuning,context:{Rift},cards}=loadExpedition();
    const g=create({trialProfile:{...tuning.defaults(),critChance:0}});
    for(const flag of ["freeCast","freezeFoes","stopBasic","stopRegen"])g.gm.setFlag(flag,true);
    g.gm.unlockCards();g.equip(i,0);
    const d=Rift.tuning.defaults();
    Object.assign(d.S02,{width:3.2,speed:10,slow:4,slowSpeed:1});
    Object.assign(d.S03,{range:3.1,baseDamage:32,speed:15});
    Object.assign(d.S04,{duration:1.5,radius:2.6});
    Object.assign(d.S05,{duration:.81,interval:.25,pull:0,slow:.2});
    Object.assign(d.S06,{angle:35,baseDamage:56,heat:1});
    Object.assign(d.S07,{duration:.93,delay:.3,interval:.25,burnPower:.25,burnPoise:.1});
    Object.assign(d.S08,{hits:3,interval:.15,delay:.25});
    Rift.tuning.configure(d);
    const p=g.state.player,[m,outside]=isolated(g,[[2,i===1?1.59:0],[3.2,i===1?1.62:i===5?1.5:0]]);
    const sk=cards[i],result=Rift.summary(g.stats(),sk,{target:m.site.element,defense:.5});
    fire(g,i,p.x+2,p.z);
    if(i===3){
      assert.equal(p.barrierTime,1.5);assert.equal(result.total,0);assert.ok(m.x>p.x+2);
      assert.equal(outside.x,p.x+3.2);tickFor(g,1.55);assert.equal(p.barrierTime,0);continue;
    }
    if(i===1){tickFor(g,.15);assert.equal(m.hp,1e7);tickFor(g,.1);assert.ok(m.slow>3);assert.equal(m.slowSpeed,1);}
    tickFor(g,1.6);
    assert.equal(1e7-m.hp,result.total,sk.id);
    if(i===5)assert.equal(m.red,0,"临时染色应在 1 秒后消退");
    else assert.ok(Math.abs(m.red-result.poise)<1e-5,sk.id);
    if([1,2,5].includes(i))assert.equal(outside.hp,1e7);
    if([4,6,7].includes(i))assert.equal(result.n,i===7?3:4);
    assert.equal(g.state.fields.length,0);assert.equal(g.state.projectiles.length,0);
  }
});

test("普攻与技能分账，命中时仅怪物扣防，击溃与穿甲不会叠扣或重复增伤",()=>{
  const {create,tuning,context:{Rift},cards,coast}=loadExpedition();
  const load=(patch={})=>create({trialProfile:{...tuning.defaults(),critChance:0,...patch}});
  const g=load(),boost=load({baseAtk:100,breakPower:42}),spell=load({skillMult:2,skillBreakMult:1.25});
  assert.ok(coast.sites.every(s=>s.resource?s.defense==null:s.defense===.5));
  assert.ok(cards.every(c=>Number.isFinite(c.baseDamage)&&Number.isFinite(c.breakPower)));
  assert.equal(g.preview(cards[0]).damage,46);assert.equal(boost.preview(cards[0]).damage,46);
  assert.equal(boost.stats().basicDamage,100);assert.equal(boost.preview(cards[0]).poise,32);
  assert.equal(spell.preview(cards[0]).damage,92);assert.equal(spell.preview(cards[0]).poise,80);
  assert.equal(spell.stats().basicDamage,10);
  const {blade,spear,wand}=g.weapons;
  assert.equal(g.preview(blade,{defense:.5}).damage,5);
  assert.equal(g.preview(blade,{defense:.5,broken:true}).damage,20);
  assert.equal(g.preview(cards[0],{defense:.5}).damage,23);
  assert.equal(g.preview(cards[1],{defense:.5}).damage,38);
  assert.equal(g.preview(cards[1],{defense:.5,broken:true}).damage,76);
  assert.equal(g.preview(blade,{red:Infinity}).poise,24);
  assert.equal(g.preview(blade,{red:4}).poise,8);
  assert.equal(g.preview(blade,{red:0,broken:true}).poise,0);
  assert.ok(g.preview(blade).budget>g.preview(spear).budget&&g.preview(spear).budget>g.preview(wand).budget);
  assert.ok(blade.tempo<spear.tempo&&spear.tempo<wand.tempo&&spear.mult>blade.mult&&blade.mult>wand.mult);
  const cfg=Rift.tuning.read();
  Object.assign(cfg.S04,{breakPower:14,baseDamage:0});
  Object.assign(cfg.S02,{ignoreDefense:false,breakPower:0});
  Rift.tuning.configure(cfg);g.gm.unlockCards();
  for(const flag of ["freeCast","freezeFoes","stopBasic"])g.gm.setFlag(flag,true);
  const [m]=isolated(g,[[2,0]]);
  fire(g,1,m.x,m.z);tickFor(g,.35);
  assert.equal(m.red,0);assert.equal(g.gm.lastHit.defenseFactor,.5);
  const hp=m.hp;
  fire(g,3,m.x,m.z);assert.equal(m.hp,hp);assert.equal(m.red,7);assert.equal(m.st,500);
  assert.equal(g.gm.lastHit.affinity,"resist");
  assert.equal(g.state.player.barrierTime,6);
});
test("实战切换，法杖离手后仍按 150% 伤害染色，短刀完成击溃，切回法杖在无防窗口输出",()=>{
  const {create,tuning}=loadExpedition(),g=create({trialProfile:{...tuning.defaults(),critChance:0}});
  g.gm.unlockCards();
  for(const flag of ["freeCast","freezeFoes","stopBasic"])g.gm.setFlag(flag,true);
  const [m]=isolated(g,[[1.5,0]]);m.st=m.maxSt=32;
  const p=g.state.player,hp=m.hp;
  assert.ok(g.switchWeapon("wand"));fire(g,0,m.x,m.z);
  assert.ok(g.switchWeapon("blade"));tickFor(g,.36);
  assert.equal(g.state.previousWeapon,"wand");assert.equal(hp-m.hp,69);
  assert.equal(m.st,32);assert.equal(m.red,32);assert.equal(m.broken,0);
  g.gm.setFlag("stopBasic",false);tickFor(g,.3);
  assert.equal(m.red,8);assert.equal(m.st,8);assert.equal(hp-m.hp,74);
  tickFor(g,.85);
  assert.equal(m.st,0);assert.equal(m.red,0);assert.ok(m.broken>6);
  assert.equal(g.gm.lastHit.defenseFactor,.5);
  assert.ok(g.switchWeapon(g.state.previousWeapon));assert.equal(g.state.weapon,"wand");
  assert.ok(p.shotCd>0);fire(g,0,m.x,m.z);tickFor(g,.38);
  assert.equal(g.gm.lastHit.defenseFactor,1);assert.equal(g.gm.lastHit.damage,276);
  g.gm.setFlag("stopBasic",true);tickFor(g,6.5);
  fire(g,0,m.x,m.z);tickFor(g,.38);assert.equal(g.gm.lastHit.damage,69);
  assert.equal(g.gm.lastHit.defenseFactor,.5);
});

test("切换取消未打出的杖击，出手后不能靠换武器刷新普攻",()=>{
  const g=trial(),p=g.state.player;
  isolated(g,[[2.7,0]]);g.gm.setFlag("stopBasic",false);
  g.switchWeapon("wand");tickFor(g,.16);
  assert.ok(p.swing.pending);g.switchWeapon("blade");
  assert.ok(p.shotCd<=.1);tickFor(g,.28);
  assert.equal(g.state.bolts.length,0);assert.ok(p.swing.connected);
  const rest=p.shotCd;assert.ok(rest>.4);
  g.switchWeapon("wand");g.switchWeapon("blade");assert.equal(p.shotCd,rest);
});

test("普通档即时调速与普攻，保留背包、血量比例和未改过的 GM 模板字段",()=>{
  const {game,create,tuning,balance:B,cards}=loadExpedition();
  const gm=create({trialProfile:{...tuning.defaults(),regen:4}});
  game.state.player.hp=60;
  const initial=B.read(gm.gm.profile),draft=B.read(gm.gm.profile);
  Object.assign(draft.hero,{moveSpeed:4.5,baseAtk:20,maxHp:200,attackInterval:1});
  Object.assign(draft.blade,{mult:140,breakScale:75,range:4.7});
  Object.assign(draft.combat,{enemyDefense:25,goldRate:50});
  const {patch}=B.configure(draft,initial);
  assert.equal(patch.regen,undefined);
  game.applyBalance(patch);gm.applyBalance(patch);
  assert.equal(game.stats().regen,.5);assert.equal(gm.stats().regen,4);
  assert.equal(game.state.player.hp,120);assert.equal(game.stats().range,4.7);
  assert.equal(game.stats().basicDamage,28);assert.equal(game.preview(cards[0]).damage,46);
  assert.equal(create().stats().basicDamage,28);
  const p=game.state.player;game.state.manual.z=1;
  tickFor(game,1);assert.ok(Math.abs(p.travel-4.5)<1e-6);game.state.manual.z=0;
  const [target]=isolated(game,[[0,4]]);
  Object.assign(target.site,{x:target.x,z:target.z});target.cd=10;
  tickFor(game,.25);
  assert.equal(1e7-target.hp,21);assert.equal(target.st,491);
  assert.equal(gm.stats().basicDamage,28);
  gm.switchWeapon("spear");assert.equal(gm.stats().basicDamage,26);
  assert.equal(gm.stats().attackInterval,1.2);
  gm.switchWeapon("wand");assert.equal(gm.stats().basicDamage,12);
});
test("调校光弹速度与伤害只影响后续普攻，已出手光弹沿用旧面板",()=>{
  const {create,tuning,balance:B}=loadExpedition();
  const g=create({trialProfile:{...tuning.defaults(),critChance:0}});
  g.gm.setFlag("freezeFoes",true);g.switchWeapon("wand");
  const [m]=isolated(g,[[7,0]]);
  tickFor(g,.45);const [first]=g.state.bolts;
  assert.ok(first);assert.ok(Math.abs(first.event.duration-.56)<1e-6);
  const data=B.read();
  Object.assign(data.wand,{mult:240,boltSpeed:7,skillMult:2});
  g.applyBalance(B.configure(data).patch);
  tickFor(g,.7);assert.equal(1e7-m.hp,3);
  tickFor(g,.7);assert.ok(Math.abs(g.state.bolts[0].event.duration-1)<1e-6);
  tickFor(g,.93);assert.equal(1e7-m.hp,3+12);
  assert.equal(g.stats().skillMult,2);
});
test("可调翻滚时长、位移与冷却，途中保存只影响下次动作",()=>{
  const {game:g,balance:B}=loadExpedition(),p=g.state.player;
  const d=B.read();Object.assign(d.motion,{rollTravel:3,rollTime:.4,rollExtra:.15});
  d.hero.rollCooldown=.9;g.applyBalance(B.configure(d).patch);
  const z=p.z;assert.ok(g.roll({x:0,z:1}));tickFor(g,.2);
  d.motion.rollTravel=2;g.applyBalance(B.configure(d).patch);
  tickFor(g,.2);assert.ok(Math.abs(p.z-z-3)<1e-6);
  assert.ok(Math.abs(p.inv-.15)<1e-6);assert.ok(Math.abs(p.rollCd-.5)<1e-6);
  tickFor(g,.6);assert.ok(g.roll({x:0,z:1}));tickFor(g,.45);
  assert.ok(Math.abs(p.z-z-5)<1e-6);
});
test("地图点位独立调整，资源、韧性、重生及每枚精华收益同步",()=>{
  const {game:g,coast,balance:B}=loadExpedition();
  const m=hunt(g,"dock-salt"),other=hunt(g,"dock-stag"),hp=other.maxHp;
  m.hp=45;m.st=16;m.red=4;
  const d=B.read();
  Object.assign(d["site/dock-salt"],{hp:400,poise:80,amount:6,respawn:11,element:"wind",loot:"salt"});
  Object.assign(d.growth,{salt:2,silkMove:1.8,silkDecay:2});
  d.extra.slash=2;
  g.applyBalance(B.configure(d).patch);
  assert.deepEqual([m.hp,m.maxHp,m.st,m.maxSt,m.red,m.site.element],[200,400,40,80,10,"wind"]);
  assert.equal(other.maxHp,hp);assert.equal(coast.sites.find(s=>s.id==="dock-salt").hp,90);
  clearSite(g,m.site.id);
  assert.equal(g.state.drops[0].qty,6);tickFor(g,.5);
  assert.equal(g.stats().baseAtk,22);assert.equal(g.gainLabel("salt",6),"攻击力 +12");
  assert.equal(g.stats().basicDamage,25);assert.equal(g.tagGain("salt",6),"斩击 +12%");
  g.state.bag.silk=10;
  assert.ok(Math.abs(g.stats().moveSpeed-6.9)<1e-6);
  const time=g.state.cooldowns[m.site.id]-g.state.time;
  d["site/dock-salt"].respawn=5.5;
  g.applyBalance(B.configure(d).patch);
  assert.ok(Math.abs(g.state.cooldowns[m.site.id]-g.state.time-time/2)<1e-6);
});
test("参数配置整体验证，损坏的数字、枚举和多余字段无法污染生效值",()=>{
  const {balance:B,saves}=loadExpedition();
  const d=B.read(),key="astral-coast-balance-v1";
  d.hero.moveSpeed=5.5;d["site/dock-salt"].power=20;d.spear.pierceCount=3;
  B.configure(d);
  const saved=saves.get(key);
  assert.equal(JSON.stringify(B.expand(JSON.parse(saved))),JSON.stringify(d));
  for(const bad of [{hero:{moveSpeed:0}},{hero:{baseAtk:null}},{wand:{boltSpeed:Infinity}},
    {spear:{pierceCount:2.5}},{"site/dock-salt":{element:"steam"}},{hero:{unlisted:1}},{none:{}}]){
    assert.throws(()=>B.expand(bad));
  }
  d.hero.moveSpeed=8;d.blade.mult=NaN;
  assert.throws(()=>B.configure(d));assert.equal(B.live.hero.moveSpeed,5.5);
  assert.equal(saves.get(key),saved);
  B.configure(B.defaults());assert.ok(!saves.has(key));
});

test("武器与卡片共用击溃增伤，击溃力只改槽，伤害按未取整面板计算",()=>{
  const {balance:B,game:g,cards}=loadExpedition();
  const d=B.read();
  Object.assign(g.state.bag,{salt:44,bud:39,dew:5});
  const hits=()=>Object.values(g.weapons).map(w=>[g.preview(w).damage,
    g.preview(w,{defense:.5}).damage,g.preview(w,{defense:.5,broken:true}).damage]);
  assert.equal(g.stats().maxHp,295);
  assert.equal(g.preview(g.weapons.blade).panel,65.88);
  assert.deepEqual(hits(),[[66,33,132],[84,42,168],[34,17,68]]);
  d.combat.breakExtra=40;g.applyBalance(B.configure(d).patch);
  assert.deepEqual(hits(),[[66,33,158],[84,42,201],[34,17,82]]);
  const skill=g.preview(cards[0],{broken:true}).damage;
  d.blade.breakScale=200;g.applyBalance(B.configure(d).patch);
  assert.equal(g.preview(g.weapons.blade,{red:Infinity}).poise,48);
  assert.deepEqual(hits(),[[66,33,158],[84,42,201],[34,17,82]]);
  assert.equal(g.preview(cards[0],{broken:true}).damage,skill);
  d.combat.breakExtra=0;d.combat.breakMult=1;g.applyBalance(B.configure(d).patch);
  assert.deepEqual(hits(),[[66,33,66],[84,42,84],[34,17,34]]);
  assert.equal(g.preview(cards[0],{broken:true}).damage,g.preview(cards[0]).damage);
  g.state.bag.echo=2;
  assert.equal(g.stats().breakMult,1.48);
  assert.equal(g.preview(g.weapons.blade,{broken:true}).damage,98);
});

test("击溃槽按实际用掉的红槽预算扣黄槽，角色和武器魔力相加",()=>{
  const {balance:B,create,cards,tuning}=loadExpedition();
  const d=B.read();d.formula.redRate=50;d.combat.goldRate=25;d.hero.skillMult=1.25;
  B.configure(d);
  const g=create({trialProfile:tuning.defaults()});
  assert.equal(g.preview(g.weapons.blade,{red:Infinity}).poise,12);
  assert.equal(g.preview(g.weapons.blade,{red:4}).poise,8);
  assert.equal(g.preview(g.weapons.blade,{red:0}).poise,6);
  d.formula.redRate=0;g.applyBalance(B.configure(d).patch);
  assert.equal(g.preview(g.weapons.blade,{red:4}).poise,0);
  assert.equal(g.preview(g.weapons.blade,{red:0}).poise,6);
  g.switchWeapon("wand");
  assert.equal(g.stats().magic,.75);
  assert.equal(g.preview(cards[0]).budget,56);
  assert.equal(g.preview(cards[0]).damage,81);
  assert.equal(g.preview(cards[0],{broken:true}).poise,0);
});

test("固定值、属性强化、独立倍率与全局伤害按顺序结算，防御与障壁相乘后再取整",()=>{
  const {balance:B,game:g,context:{Rift},cards}=loadExpedition();
  const d=B.read();
  d.flat.slash=2;d.tags.bonus_basic=25;d.more.slash=1.5;
  Object.assign(d.formula,{atkMult:.5,rounding:"floor",minDamage:4,armorMult:.8,minIncoming:3});
  Object.assign(d.blade,{defenseBonus:30,hpBonus:12,critBonus:7});
  g.applyBalance(B.configure(d).patch);
  const st=g.stats(),w=g.weapons.blade;
  assert.equal(g.preview(w).panel,11.25);assert.equal(g.preview(w).damage,11);
  assert.equal(g.preview(w,{defense:.99}).damage,4);assert.equal(g.preview(w,{defense:1}).damage,0);
  assert.equal(g.preview(cards[3]).damage,0);
  assert.equal(st.critRate,0);assert.equal(st.maxHp,112);assert.equal(st.armorMult,.5);
  assert.equal(Rift.incoming(20,2,d,true,st.armorMult).damage,9);
  assert.equal(Rift.incoming(1,1,d,true,st.armorMult).damage,3);
  assert.equal(Rift.incoming(1,1,d,true,0).damage,0);
  d.formula.critStage=1;d.formula.rounding="ceil";g.applyBalance(B.configure(d).patch);
  assert.ok(Math.abs(g.stats().critRate-.07)<1e-8);assert.equal(g.preview(g.weapons.blade).damage,12);
  assert.equal(JSON.stringify(B.expand(B.overrides(d))),JSON.stringify(d));
});

test("百分数输入与旧配置互转，击溃增伤、魔力及减伤不混淆",()=>{
  const {balance:B,context,tuning}=loadExpedition();
  const units=vm.runInContext("CoastUnits",context);
  for(const [key,saved,input] of [["breakMult",2.4,240],["weakMult",2,200],["critMult",1.5,50],["skillMult",1.5,50],["resistMult",.7,30],
    ["armorMult",.8,20],["critMult",1.85,85],["echo",.24,24],["skillBreakMult",1,100]]){
    assert.equal(units.show(key,saved),input);
    assert.equal(units.read(key,input),saved);
  }
  const d=B.expand({combat:{breakMult:1.5},wand:{breakScale:30}});
  assert.equal(d.wand.breakScale,30);assert.equal(d.formula.atkMult,1);
  assert.equal(d.wand.hpBonus,0);assert.equal(d.combat.breakMult,1.5);
  const legacy=tuning.defaults();legacy.breakMult=1.5;
  assert.equal(tuning.decode(tuning.encode(legacy)).breakMult,1.5);
});

test("基础击溃、弱点与暴击各自独立，区内加算，跨区叠乘，进阶属性默认为零",()=>{
  const {balance:B,game:g,cards}=loadExpedition(),d=B.read(),s=g.stats();
  assert.deepEqual([s.breakMult,s.weakMult,s.critMult,s.sCritMult],[2,2,1.5,1]);
  assert.deepEqual([s.critRate,s.sCritRate,s.critBonus,s.breakBonus,s.weakBonus,s.sCritBonus,s.magic,s.poiseBonus],[0,0,0,0,0,0,0,0]);
  assert.ok(Object.values(d.tags).every(v=>v===0));
  assert.ok(Object.values(d.more).every(v=>v===1));
  assert.ok(Object.values(d.flat).every(v=>v===0));
  const hit=(options={})=>g.preview(cards[0],{target:"ice",broken:true,crit:true,defense:.5,...options});
  assert.equal(hit().damage,276);
  assert.equal(hit({crit:false}).damage,184);
  assert.equal(hit({target:"none"}).damage,138);
  assert.equal(hit({broken:false}).damage,69);
  Object.assign(d.combat,{breakExtra:20,weakExtra:40,critExtra:30});
  g.applyBalance(B.configure(d).patch);
  assert.deepEqual([hit().breakFactor,hit().elementFactor,hit().critFactor],[2.2,2.4,1.8]);
  assert.equal(hit().damage,Math.round(46*2.2*2.4*1.8));
  g.state.bag.echo=1;g.state.bag.pearl=1;g.state.bag.fault=1;
  assert.equal(hit().damage,Math.round(46*2.44*2.485*1.9));
  assert.equal(hit({broken:false,crit:false,target:"none"}).damage,23);
});

test("旧 GM 本地模板继承新默认值，保留自定义参数和精华，文件导入保留原值",()=>{
  const {tuning,saves}=loadExpedition();
  const p={...tuning.defaults(),breakMult:2.4,weakMult:1.55,critMult:1.85,critChance:27,superChance:14,superMult:2.3};
  for(const key of ["breakExtra","weakExtra","critExtra"])delete p[key];
  p.bag.echo=5;p.moveSpeed=4.5;
  const stored=JSON.stringify({version:5,profile:p});
  saves.set("astral-coast-gm-profile-v5",stored);
  const current=tuning.load();
  assert.deepEqual([current.breakMult,current.weakMult,current.critMult,current.superChance,current.superMult],[2,2,1.5,0,1]);
  assert.deepEqual([current.breakExtra,current.weakExtra,current.critExtra,current.critChance,current.bag.echo,current.moveSpeed],[0,0,0,27,5,4.5]);
  assert.equal(tuning.decode(stored).breakMult,2.4);
  tuning.save({...current,breakMult:2.4});assert.equal(tuning.load().breakMult,2.4);
});

test("珠槽按火冰风排列，满槽停止、施法、存档仍按真实入手顺序",()=>{
  const {create,tuning}=loadExpedition(),g=create({trialProfile:tuning.defaults()}),s=g.state;
  const ordered=()=>Array.from(g.orbSlots(),i=>s.orbs[i]);
  const queue=["wind","ice","fire","wind","fire","ice","fire","ice","wind","ice"];
  for(const k of queue)g.gm.addOrb(k);
  assert.deepEqual([...s.orbs],queue);
  assert.deepEqual([...g.orbSlots()],[2,4,6,1,5,7,9,0,3,8]);
  s.effects.push({kind:"bead",slot:0},{kind:"bead",slot:9});
  assert.equal(g.gm.addOrb("fire"),false);
  assert.deepEqual([...s.orbs],queue);
  assert.deepEqual(Array.from(s.effects,e=>e.slot),[0,9]);
  fire(g,0,s.player.x+3,s.player.z);
  assert.deepEqual(ordered(),["fire","ice","ice","ice","ice","wind","wind","wind"]);
  assert.equal(s.effects[1].slot,7);assert.equal(s.orbs[7],"ice");
  assert.ok(g.gm.addOrb("fire"));assert.ok(g.gm.addOrb("ice"));
  assert.equal(g.gm.addOrb("wind"),false);
  g.gm.emptyOrbs();assert.deepEqual(ordered(),[]);assert.equal(s.effects[1].slot,-1);
});

test("普攻产珠概率可调，穿刺只判一次，短杖命中才判，0% 可停用",()=>{
  const {balance:B,create,tuning,context}=loadExpedition();
  assert.equal(B.defaults().hero.orbChance,60);
  const make=(weapon,rate,roll=.51)=>{
    const g=create({trialProfile:{...tuning.defaults(),critChance:0,orbChance:rate}});
    g.gm.setFlag("freezeFoes",true);
    const [a,b]=isolated(g,[[1.5,0],[2.7,0]]);
    g.switchWeapon(weapon);context.rand=()=>roll;
    return {g,a,b};
  };
  const {g,a,b}=make("spear",100);
  tickFor(g,.5);
  assert.ok(a.hp<1e7&&b.hp<1e7);
  assert.equal(g.state.orbs.length,1);assert.equal(g.state.orbSerial,1);
  const off=make("blade",0,0).g;off.state.bag.gale=20;
  tickFor(off,2.3);assert.equal(off.stats().orbChance,0);assert.equal(off.state.orbs.length,0);
  const wand=make("wand",100).g;
  tickFor(wand,.4);assert.equal(wand.state.orbs.length,0);
  tickFor(wand,.25);assert.equal(wand.state.orbs.length,1);
  const edge=make("blade",60,.6).g;
  tickFor(edge,.3);assert.equal(edge.state.orbs.length,0);
  edge.state.bag.gale=1;assert.equal(edge.stats().orbChance,.625);
  tickFor(edge,.8);assert.equal(edge.state.orbs.length,1);
  edge.state.bag.gale=100;assert.equal(edge.stats().orbChance,.96);
});
