"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");

function advance(g,sec){
  const steps=Math.max(1,Math.round(sec*60));
  for(let i=0;i<steps;i++)g.step(1/60);
}

function collectDrop(g,loot,qty){
  const p=g.state.player;
  g.state.drops.push({source:"test",sx:p.x,sz:p.z,x:p.x,z:p.z,age:0,life:.2,loot,qty,spawnAt:g.state.time});
  advance(g,.35);
}

test("三主角五阶段分合流：单人章独立记账、十字集市双人同加、特纳学院三人同加",()=>{
  const storage=new Map();

  // 阶段 1：南埃比斯度 · 尼布斯单人章
  let w=boot({storage});
  assert.equal(w.Grande.hero,"knibbs");
  let g=w.Expedition.create();
  assert.equal(g.zone(),"port");
  assert.deepEqual([...g.activeParty()],["knibbs"]);
  assert.equal(g.canTravel("guild"),false);
  assert.equal(g.canTravel("plorant"),false);
  assert.equal(g.canTravel("north-ebisdo"),false);

  collectDrop(g,"salt",5);
  collectDrop(g,"mana",10);
  assert.equal(g.state.heroBags.knibbs.salt,5);
  assert.equal(g.state.heroBags.knibbs.mana,10);
  assert.equal(g.state.heroBags.ric.salt,0);
  assert.equal(g.state.heroBags.haart.salt,0);

  // 击败北崖关底 chime，前往尼布斯拉姆自动切换操控 ric 开启第二幕单人章
  g.state.defeated.chime=1;
  g.state.story["end-chime"]=true;
  assert.equal(g.canTravel("guild"),true);
  assert.ok(g.warpToZone("guild"));
  assert.ok(w.navigated.some(u=>u.includes("hero=ric")));
  g.save(); // The departing page also runs its pagehide handler.

  // 阶段 2：尼布斯拉姆前半 · 雷克单人章（不带 URL 参数也能自动恢复 ric！）
  w=boot({storage});
  assert.equal(w.Grande.hero,"ric");
  g=w.Expedition.create();
  assert.equal(g.zone(),"guild");
  assert.deepEqual([...g.activeParty()],["ric"]);
  // 雷克保有第二幕单人开荒基础起点底盘（+5攻/+25血/+12%魔力），且个人背包从 0 起算
  assert.equal(g.state.bag.salt,0);
  assert.equal(g.stats().baseAtk,15);
  assert.equal(g.stats().maxHp,125);
  assert.equal(g.stats().baseMagic,12);
  // 汇合前无法切换回 knibbs
  assert.equal(g.switchHeroCheck("knibbs").ok,false);

  collectDrop(g,"salt",4);
  collectDrop(g,"focus",6);
  assert.equal(g.state.heroBags.ric.salt,4);
  assert.equal(g.state.heroBags.ric.focus,6);
  assert.equal(g.state.heroBags.knibbs.salt,5,"不覆盖亦不混入尼布斯第一章属性");
  assert.equal(g.state.heroBags.haart.salt,0);

  // 阶段 3：十字集市击败失控押运构装体 market 并完成汇合对话 end-market -> 双人正式汇合！
  g.state.defeated.alley=1;
  g.state.defeated.market=1;
  g.state.story["end-market"]=true;
  assert.deepEqual([...g.activeParty()],["knibbs","ric"]);
  assert.equal(g.canTravel("port"),true);

  // 汇合后操控雷克拾取属性 -> 尼布斯与雷克同时各加一份，哈特仍为 0
  collectDrop(g,"salt",3);
  collectDrop(g,"bud",2);
  assert.equal(g.state.heroBags.ric.salt,7);
  assert.equal(g.state.heroBags.knibbs.salt,8);
  assert.equal(g.state.heroBags.ric.bud,2);
  assert.equal(g.state.heroBags.knibbs.bud,2);
  assert.equal(g.state.heroBags.haart.salt,0);
  assert.equal(g.state.heroBags.haart.bud,0);

  // 双人推进通关 stairs 与钟楼关底 rift，站在营地切回 knibbs 验证属性与跨角色技能晶髓同步
  g.state.defeated.stairs=1;
  g.state.defeated.rift=1;
  g.state.story["end-rift"]=true;
  const [gx,gz]=w.Coast.warps.guild;
  g.state.player.x=gx;g.state.player.z=gz;
  assert.ok(g.requestSwitchHero("knibbs").ok);

  w=boot({hero:"knibbs",storage});
  g=w.Expedition.create();
  assert.equal(g.state.bag.salt,8);
  assert.equal(g.state.bag.bud,2);
  // 雷克打通的 alley/stairs/rift 已同步解锁尼布斯对应的待共鸣晶髓 N05/N06/N07
  for(const code of ["N05","N06","N07"]){
    const idx=w.Rift.index(code);
    assert.equal(g.cardInfo(idx).canResonate,true,code+" 晶髓已同步");
  }
  // 操控尼布斯回南岸补刷 -> 同样双人同步增加！
  assert.ok(g.warpToZone("port"));
  collectDrop(g,"salt",2);
  assert.equal(g.state.heroBags.knibbs.salt,10);
  assert.equal(g.state.heroBags.ric.salt,9);
  assert.equal(g.state.heroBags.haart.salt,0);

  // 阶段 4：双人打完 rift 后首次前往博洛伦 -> 自动切换操控 haart 开启博洛伦单人前半章！
  assert.equal(g.canTravel("plorant"),true);
  assert.ok(g.warpToZone("plorant"));
  assert.ok(w.navigated.some(u=>u.includes("hero=haart")));
  g.save();

  w=boot({storage});
  assert.equal(w.Grande.hero,"haart");
  g=w.Expedition.create();
  assert.equal(g.zone(),"plorant");
  assert.deepEqual([...g.activeParty()],["haart"]);
  assert.equal(g.state.bag.salt,0);
  assert.equal(g.stats().baseAtk,20);
  assert.equal(g.stats().maxHp,150);
  assert.equal(g.stats().baseMagic,30);
  assert.equal(g.switchHeroCheck("knibbs").ok,false);

  // 哈特单人段推进 pl-haze 与 pl-scales，野外属性仅记入哈特个人账本
  g.state.defeated["pl-haze"]=1;
  g.state.defeated["pl-scales"]=1;
  collectDrop(g,"mana",15);
  collectDrop(g,"salt",6);
  assert.equal(g.state.heroBags.haart.mana,15);
  assert.equal(g.state.heroBags.haart.salt,6);
  assert.equal(g.state.heroBags.knibbs.salt,10,"哈特单人段不影响尼布斯账本");
  assert.equal(g.state.heroBags.ric.salt,9,"哈特单人段不影响雷克账本");

  // 阶段 5：抵达特纳学院院长办公室完成 pl-door 堵门剧情 -> 三人正式全员汇合！
  g.state.story["pl-door"]=true;
  assert.deepEqual([...g.activeParty()],["knibbs","ric","haart"]);

  collectDrop(g,"salt",5);
  collectDrop(g,"keen",8);
  assert.equal(g.state.heroBags.knibbs.salt,15);
  assert.equal(g.state.heroBags.ric.salt,14);
  assert.equal(g.state.heroBags.haart.salt,11);
  assert.equal(g.state.heroBags.knibbs.keen,8);
  assert.equal(g.state.heroBags.ric.keen,8);
  assert.equal(g.state.heroBags.haart.keen,8);

  // 三人打通魔晶巨人 pl-giant 后开放第四幕北埃比斯度，打通沧渊龙鳐后开放外海八岛
  assert.equal(g.canTravel("north-ebisdo"),false);
  g.state.defeated["pl-giant"]=1;
  g.state.story["end-pl-giant"]=true;
  assert.equal(g.canTravel("north-ebisdo"),true);
  assert.ok(g.warpToZone("north-ebisdo"));
  collectDrop(g,"bud",4);
  assert.equal(g.state.heroBags.knibbs.bud,6);
  assert.equal(g.state.heroBags.ric.bud,6);
  assert.equal(g.state.heroBags.haart.bud,4);

  assert.equal(g.canTravel("wood"),false);
  g.state.defeated["ne-leviathan"]=1;
  g.state.story["end-ne-leviathan"]=true;
  assert.equal(g.canTravel("wood"),true,"第四幕通关后开放外海群岛");
});

test("同行角色在野外交战中接力，保留现场与同色珠，异色珠按优先级转换",()=>{
  const storage=new Map();
  let w=boot({hero:"ric",storage});
  let g=w.Expedition.create();
  g.state.story.act2Started=true;
  g.state.story["end-market"]=true; // 双人已汇合

  const p=g.state.player;
  const mob=g.state.mobs.find(m=>m.site.id==="patrol-0");
  p.x=mob.x;p.z=mob.z+1;p.hp=g.stats().maxHp*.12;
  Object.assign(mob,{hp:47,red:16,st:22,aggressive:true});
  const shot={x:mob.x,z:mob.z,source:mob,life:2};
  g.state.shots.push(shot);
  const before=["fire","dark","light","prism","dark"];
  g.state.orbs=before.slice();g.state.prismSources=["break"];
  g.state.dangerUntil=g.state.time+4;
  const priorPosition=[p.x,p.z];
  assert.equal(g.switchHeroCheck("knibbs").ok,true);
  assert.ok(g.requestSwitchHero("knibbs").ok);
  assert.equal(g.hero,"knibbs");assert.equal(w.navigated.length,0);
  assert.deepEqual([p.x,p.z],priorPosition);
  assert.equal(g.state.shots[0],shot);
  assert.deepEqual([mob.hp,mob.red,mob.st,mob.aggressive],[47,16,22,true]);
  assert.equal(p.hp/g.stats().maxHp,.12);
  assert.deepEqual([...g.state.orbs],["fire","earth","wind","prism","earth"]);
  assert.deepEqual([...g.state.prismSources],["break"]);
  assert.ok(g.requestSwitchHero("ric").ok);
  assert.deepEqual([...g.state.orbs],before);
  assert.ok(g.requestSwitchHero("knibbs").ok);
  w=boot({hero:"knibbs",storage});
  g=w.Expedition.create();
  assert.ok(Math.hypot(g.state.player.x-p.x,g.state.player.z-p.z)<1e-6);
  assert.deepEqual([...g.state.orbs],["fire","earth","wind","prism","earth"]);
  assert.deepEqual([...g.state.prismSources],["break"]);
  const debugRun=boot({hero:"knibbs",run:"devtest"}).Expedition.create();
  debugRun.state.player.x=debugRun.state.player.x+40;
  assert.equal(debugRun.switchHeroCheck("haart").ok,true);

  assert.equal(g.switchHeroCheck("haart").ok,false);
  assert.equal(g.requestSwitchHero("haart",{freePlay:true}).ok,true);
  assert.deepEqual([...g.state.orbs],["light","dark","wind","prism","dark"]);
  assert.ok(g.requestSwitchHero("ric").ok);
  assert.deepEqual([...g.state.orbs],["light","dark","fire","prism","dark"]);
  g.state.recoverUntil=3;
  assert.equal(g.requestSwitchHero("haart").ok,false);
});

test("风刃按身体边界命中，切人后的飞行段仍按发射时等级结算且每个目标只命中一次",()=>{
  const w=boot({hero:"knibbs"});
  const g=w.Expedition.create({trialProfile:w.CoastTuning.defaults()}),s=g.state,p=s.player;
  g.gm.unlockCards();g.gm.emptyOrbs();
  for(const flag of ["freezeFoes","stopBasic","stopRegen"])g.gm.setFlag(flag,true);
  const m=s.mobs.find(t=>t.site.id==="west-pack");
  s.mobs.splice(0,s.mobs.length,m);
  Object.assign(p,{x:m.x-11.4,z:m.z});
  Object.assign(m,{hp:1000,maxHp:1000,simCrit:"normal"});
  m.site={...m.site,element:"earth",size:1};
  const i=w.Rift.index("N02"),skill=g.activeSkill(i),line={x:p.x,z:p.z,ux:1,uz:0};
  const inArea=(along,side)=>w.Rift.contains(skill,line,{x:p.x+along,z:p.z+side,site:m.site});
  assert.ok(inArea(11.4,0)&&inArea(7,1.79));
  assert.ok(!inArea(11.51,0)&&!inArea(11.4,1.7)&&!inArea(7,1.81));
  for(const color of skill.cost)g.gm.addOrb(color);
  g.gm.grantMaterials();
  const preview=g.upgradePreview(i);
  assert.ok(g.upgradeCard(i));
  const upgraded=g.activeSkill(i);
  assert.equal(upgraded.baseDamage,preview.next.attack);
  const expected=g.preview(upgraded,{target:"earth",defense:g.stats().enemyDefense});
  assert.equal(g.preview(upgraded,{defense:g.stats().enemyDefense}).damage,preview.next.normal);
  assert.equal(g.preview(upgraded,{broken:true}).damage,preview.next.broken);
  assert.ok(g.begin(i)&&g.cast(m.x,m.z));
  advance(g,.16);assert.equal(m.hp,1000);
  assert.ok(g.requestSwitchHero("ric").ok);
  advance(g,.5);
  assert.equal(m.hp,1000-expected.damage);
  const number=s.effects.find(e=>e.kind==="number"&&e.weight);
  assert.equal(number.color,w.Rift.colors.wind);assert.match(number.text,/^克制 /);
  assert.ok(g.requestSwitchHero("knibbs").ok);
  assert.equal(g.cardInfo(i).level,2);assert.equal(g.cardInfo(i).extras[0].progress,1);
  assert.equal(s.orbs.length,0);
});

test("四地奇遇仍在原位，首通只给术式补给，满槽也不会挤珠或扩容",()=>{
  const w=boot();
  w.CoastArt.landscape(true);
  const g=w.Expedition.create();
  g.state.story["pl-door"]=true;
  g.state.defeated["pl-giant"]=1;

  assert.equal(w.Coast.worldEvents.length,12);
  for(const ev of w.Coast.worldEvents){
    assert.ok(w.Coast.walkable(ev.x,ev.z,true),ev.id+" walkable");
    for(let a=0;a<8;a++){
      const th=a*Math.PI/4;
      assert.ok(w.Coast.walkable(ev.x+Math.cos(th)*2.4,ev.z+Math.sin(th)*2.4,true),ev.id+" ring "+a);
    }
  }

  assert.equal(g.state.orbCapacity,10);
  const adventures=w.Coast.worldEvents.filter(ev=>ev.kind==="adventure").map(e=>e.id);
  assert.deepEqual([...adventures],["adv-port","adv-guild","adv-plorant","adv-north"]);
  adventures.forEach(id=>{
    const expected={...g.state.materials};
    expected.scroll++;
    expected[g.activeSkill(g.state.deck[0]).cost[0]]++;
    g.state.orbs=Array(10).fill("fire");
    const ev=w.Coast.worldEvents.find(e=>e.id===id);
    g.state.player.x=ev.x;g.state.player.z=ev.z;
    const res=g.interactWorldEvent(id);
    assert.ok(res&&res.ok,id+" triggered");
    assert.ok(Array.isArray(res.lines)&&res.lines.length>=2,id+" intro lines");
    assert.equal(g.state.activeEvent.id,id);
    g.state.player.inv=999;
    for(const m of g.state.activeEvent.mobs)m.hp=1;
    for(let step=0;step<20&&g.state.activeEvent;step++){
      const alive=g.state.activeEvent.mobs.find(m=>!m.dead);
      if(!alive){advance(g,.1);break;}
      g.state.player.x=alive.x;g.state.player.z=alive.z+1.2;g.state.player.shotCd=0;
      advance(g,.35);
    }
    assert.equal(g.state.activeEvent,null);
    assert.equal(g.state.orbCapacity,10);
    assert.equal(g.interactWorldEvent(id),false);
    const follow=w.Prologue.next(g);
    assert.equal(follow?.id,"outro-"+id);
    assert.ok(follow.settlement&&follow.lines.length>=2);
    assert.equal(w.Prologue.next(g).id,follow.id,"查看待播对白不消耗它");
    g.state.story[follow.id]=true;
    assert.deepEqual([...g.state.orbs],Array(10).fill("fire"));
    assert.deepEqual([...g.state.prismSources],[]);
    assert.deepEqual({...g.state.materials},expected);
  });
});

test("首岛奇遇奖励可直接升一次初始术式，重载后不能重复领取",()=>{
  const storage=new Map(),w=boot({storage}),g=w.Expedition.create(),s=g.state;
  const ev=w.Coast.worldEvents.find(e=>e.id==="adv-port"),i=s.deck[0];
  assert.equal(g.cardInfo(i).upgrade.ready,false);
  Object.assign(s.player,{x:ev.x,z:ev.z});
  const orbs=[...s.orbs];
  assert.ok(g.interactWorldEvent(ev.id).ok);
  for(const m of s.activeEvent.mobs)m.dead=true;
  advance(g,.05);
  assert.deepEqual([...s.orbs],orbs);
  assert.equal(g.cardInfo(i).upgrade.ready,true);
  assert.equal(g.interactWorldEvent(ev.id),false);
  const live=boot({storage}).Expedition.create();
  assert.equal(live.interactWorldEvent(ev.id),false);
  assert.ok(live.upgradeCard(i));
  assert.equal(live.cardInfo(i).level,2);
  assert.equal(live.state.materials.scroll,0);
  assert.equal(live.state.materials.fire,0);
});

test("奇遇结算按当前角色首槽的实际升级材料发放，切人不会重复领取",()=>{
  const w=boot({hero:"ric",run:"event-switch"}),g=w.Expedition.create(),s=g.state;
  const ev=w.Coast.worldEvents.find(e=>e.id==="adv-guild");
  Object.assign(s.player,{x:ev.x,z:ev.z});
  assert.ok(g.interactWorldEvent(ev.id).ok);
  assert.ok(g.requestSwitchHero("knibbs").ok);
  // 流沙陷阵是土系，升级用风晶髓，初始卡则用火晶髓。
  const i=g.catalogue.rift.order.find(i=>g.activeSkill(i).id==="N05");
  s.imprints.N05=true;
  assert.ok(g.resonate(i)&&g.equip(i,0));
  for(const m of s.activeEvent.mobs)m.dead=true;
  advance(g,.05);
  assert.equal(s.materials.scroll,1);
  assert.equal(s.materials.wind,1);
  assert.equal(g.cardInfo(i).upgrade.ready,true);
  assert.ok(g.requestSwitchHero("ric").ok);
  assert.equal(g.interactWorldEvent(ev.id),false);
  assert.equal(s.materials.scroll,0);
  assert.ok(g.requestSwitchHero("knibbs").ok);
  assert.equal(s.materials.wind,1);
});

test("旧档扩容不再生效，压回 10 格优先保留虹珠、来源与入手顺序，切人和重载不扩容",()=>{
  const storage=new Map(),w=boot({hero:"knibbs",storage}),g=w.Expedition.create();
  g.state.story["pl-door"]=true;
  g.state.defeated["pl-giant"]=1;
  for(const id of ["adv-port","adv-guild","adv-plorant","adv-north"])g.state.worldEvents[id]=true;
  g.state.orbs=["prism","fire","earth","wind","wind","earth","prism",...Array(7).fill("fire")];
  g.state.prismSources=["altar","adventure"];
  const [px,pz]=w.Coast.warps[g.zone()];
  g.state.player.x=px;g.state.player.z=pz;
  g.save();

  const reloaded=boot({hero:"knibbs",storage}).Expedition.create();
  assert.equal(reloaded.state.orbCapacity,10);
  assert.deepEqual([...reloaded.state.orbs],["prism","earth","prism",...Array(7).fill("fire")]);
  assert.deepEqual([...reloaded.state.prismSources],["altar","adventure"]);

  reloaded.requestSwitchHero("ric");
  assert.equal(reloaded.hero,"ric");
  assert.equal(reloaded.state.orbCapacity,10);
  const ricGame=boot({hero:"ric",storage}).Expedition.create();
  assert.equal(ricGame.state.orbCapacity,10);
  assert.ok(reloaded.requestSwitchHero("haart").ok);
  assert.equal(reloaded.state.orbCapacity,10);
  assert.ok(reloaded.requestSwitchHero("knibbs").ok);
});

test("固定十格，满槽有卡可用时不挤珠，全部缺色时保留原有防死锁规则",()=>{
  const w=boot(),reloaded=w.Expedition.create();
  for(const i of w.Rift.order)reloaded.state.unlockedSkills[i]=true;
  reloaded.state.slots=4;
  reloaded.state.deck=[0,5]; // N01(fire*3), N04(fire*2+wind)
  const dummy=reloaded.state.mobs.find(m=>m.site.id==="west-pack");
  dummy.hp=dummy.maxHp=1e6;
  reloaded.applyBalance({orbChance:100});
  reloaded.state.player.x=dummy.x;reloaded.state.player.z=dummy.z+2.5;
  reloaded.state.player.inv=999;

  reloaded.state.orbs=["fire","fire","wind",...Array(7).fill("earth")];
  assert.equal(reloaded.canCast(5),true);
  const lockedSnapshot=[...reloaded.state.orbs];
  for(let k=0;k<5;k++){reloaded.state.player.shotCd=0;advance(reloaded,.35);}
  assert.deepEqual([...reloaded.state.orbs],lockedSnapshot);

  reloaded.state.orbs=["fire",...Array(4).fill("wind"),...Array(5).fill("earth")];
  assert.equal(reloaded.canCast(0),false);
  assert.equal(reloaded.canCast(5),false);
  for(let k=0;k<18&&!reloaded.canCast(5);k++){reloaded.state.player.shotCd=0;advance(reloaded,.35);}
  assert.equal(reloaded.state.orbs.length,10);
  assert.equal(reloaded.canCast(5),true);
});

test("元素狂热共鸣祭坛与古战试炼碑 / 大型净雾导魔塔独立二阶乘区全部实装生效",()=>{
  const storage=new Map();
  const w=boot({hero:"knibbs",storage});
  const g=w.Expedition.create();
  g.state.story["pl-door"]=true; // 三人全员合流态

  // 1. 首岛祭坛：首通全队同加属性，45s 移速+15%，产珠时多抽一颗普通珠，180s 冷却。
  const baseSpeed=g.stats().moveSpeed;
  g.applyBalance({orbChance:100});
  g.state.orbs=[];
  const resAltar=g.interactWorldEvent("altar-port");
  assert.ok(resAltar.ok);
  assert.deepEqual([...g.state.orbs],["fire"]);
  assert.equal(g.state.heroBags.knibbs.mana,8);
  assert.equal(g.state.heroBags.ric.mana,8);
  assert.equal(g.state.heroBags.haart.mana,8);
  assert.ok(Math.abs(g.stats().moveSpeed-baseSpeed*1.15)<1e-6,"移速提升 15%");
  assert.equal(g.interactWorldEvent("altar-port"),false,"180s 冷却内不可重复激活");

  // 只学过火技能，两颗均为火珠。
  const tree=g.state.mobs.find(m=>m.site.id==="harvest-0");
  tree.hp=tree.maxHp=1e5;
  g.state.player.x=tree.x;g.state.player.z=tree.z+2;
  advance(g,.05); // 先完成离营 starter 充能判定
  g.state.orbs=[];
  g.state.player.swing=null;g.state.player.shotCd=0;
  advance(g,.22);
  assert.equal(g.state.orbs.length,2,"狂热期间单次普攻产出 2 颗珠子");
  assert.deepEqual([...g.state.orbs],["fire","fire"]);
  assert.deepEqual([...g.state.prismSources],[]);

  // 推进超过 45 秒后狂热到期，移速恢复原值，单次普攻恢复只产 1 颗珠子
  g.state.player.x=w.Coast.warps.port[0];g.state.player.z=w.Coast.warps.port[1];
  advance(g,45.5);
  assert.ok(Math.abs(g.stats().moveSpeed-baseSpeed)<1e-6,"45s 后元素狂热到期恢复移速");
  g.state.player.x=tree.x;g.state.player.z=tree.z+2;
  advance(g,.05);
  g.state.orbs=[];
  g.state.player.swing=null;g.state.player.shotCd=0;
  advance(g,.22);
  assert.equal(g.state.orbs.length,1);

  // 2. 博洛伦大型净雾导魔塔：点亮前 mist -> 点亮后 11.5m 内永久 surge + 弱点伤害 +15%
  const tower=w.Coast.worldEvents.find(e=>e.id==="trial-plorant");
  g.state.player.x=tower.x+6;g.state.player.z=tower.z; // 距离 6m <= 11.5m
  assert.equal(g.stats().law,"mist");
  const weakBefore=g.stats().weakMult;
  const resTower=g.interactWorldEvent("trial-plorant");
  assert.ok(resTower.ok);
  assert.equal(g.stats().law,"surge","周围 11.5m 永久转化为魔素涌流增益区");
  assert.ok(Math.abs(g.stats().weakMult-(weakBefore+.15))<1e-6,"弱点伤害 +15%");

  // 3. 三座古战试炼碑：限时 35s 超时可重开，35s 内清完分别奖励 产珠率+5% / 击溃伤害+15% / 超暴击值+15
  g.applyBalance({orbChance:60});
  const orbBefore=g.stats().orbChance,brkBefore=g.stats().breakMult,scritBefore=g.stats().sCritRate;
  assert.equal(scritBefore,0);

  // 先测超时失败回退
  const tPort=w.Coast.worldEvents.find(e=>e.id==="trial-port");
  g.state.player.x=tPort.x;g.state.player.z=tPort.z;g.state.player.inv=999;
  assert.ok(g.interactWorldEvent("trial-port").ok);
  assert.equal(g.state.activeEvent.id,"trial-port");
  advance(g,35.5);
  assert.equal(g.state.activeEvent,null,"35 秒未清完自动结束并清理怪群");
  assert.equal(g.stats().orbChance,orbBefore,"超时不发奖励且无惩罚冷却");

  // 限时内清完三座古碑
  for(const id of ["trial-port","trial-guild","trial-north"]){
    const ev=w.Coast.worldEvents.find(e=>e.id===id);
    g.state.player.x=ev.x;g.state.player.z=ev.z;
    assert.ok(g.interactWorldEvent(id).ok,id);
    for(const m of g.state.activeEvent.mobs)m.hp=1;
    for(let step=0;step<25&&g.state.activeEvent;step++){
      const alive=g.state.activeEvent.mobs.find(m=>!m.dead);
      if(!alive){advance(g,.1);break;}
      g.state.player.x=alive.x;g.state.player.z=alive.z+1.2;g.state.player.shotCd=0;
      advance(g,.35);
    }
    assert.equal(g.state.activeEvent,null,id+" cleared");
  }
  assert.ok(Math.abs(g.stats().orbChance-(orbBefore+.05))<1e-6,"南图古碑：普攻产珠率 +5%");
  assert.ok(Math.abs(g.stats().breakMult-(brkBefore+.15))<1e-6,"工会古碑：击溃伤害 +15%");
  assert.ok(g.stats().sCritRate>0,"北图古碑：超暴击值 +15 实装生效");
});

test("击杀后的对白留出结算时间，移动、战斗、操作、领奖期间不抢输入",()=>{
  const {Expedition,Prologue,CoastStoryView,ctx:{document}}=boot();
  const g=Expedition.create(),s=g.state,nodes=new Map();
  const element=()=>({
    firstChild:{},lastChild:{},dataset:{},classList:{toggle(){},add(){},remove(){}},
    append(){},replaceChildren(){},focus(){},setAttribute(){},querySelector:()=>({})
  });
  document.getElementById=id=>{
    if(!nodes.has(id))nodes.set(id,element());
    return nodes.get(id);
  };
  document.createElement=element;
  let interruptions=0;
  const story=CoastStoryView.connect(g,{ground:()=>0,screenPoint:()=>({x:100,y:120})},()=>interruptions++);
  for(const z of Prologue.zones)s.story[z.id]=true;
  const tick=(time,occupied=false)=>{s.time=time;story.update(true,occupied);};
  s.running=true;s.defeated["west-pack"]=1;
  tick(0);tick(2.49);
  assert.equal(story.active,false);
  tick(2.51);
  assert.ok(story.active);
  assert.equal(interruptions,1);
  assert.ok(!s.story["end-west-pack"]);
  while(story.active)story.advance();
  assert.ok(s.story["end-west-pack"]);
  s.defeated["east-pack"]=1;
  tick(3);
  s.player.moving=true;tick(8);s.player.moving=false;
  s.aim={};tick(10);s.aim=null;
  s.shots.push({});tick(12);s.shots.length=0;
  s.banners.push({});tick(14);s.banners.length=0;
  tick(16,true);tick(17.19);
  assert.equal(interruptions,1);
  assert.equal(s.running,true);
  tick(17.21);
  assert.ok(story.active);
  while(story.active)story.advance();
  tick(30);
  assert.equal(interruptions,2);
  assert.ok(s.story["end-east-pack"]);
});

test("未读事件结尾在切区和读档后保留，重查场景不重发奖励",()=>{
  const storage=new Map();
  const w=boot({storage}),g=w.Expedition.create(),s=g.state;
  s.worldEvents["adv-port"]=true;
  s.defeated["west-pack"]=1;
  const scene=w.Prologue.next(g);
  assert.equal(scene.id,"outro-adv-port");
  assert.ok(scene.settlement);
  g.save();
  const next=boot({storage}),live=next.Expedition.create(),bag={...live.state.bag};
  assert.equal(next.Prologue.next(live).id,scene.id);
  const [x,z]=next.Coast.warps.guild;
  Object.assign(live.state.player,{x,z});
  assert.equal(live.zone(),"guild");
  assert.notEqual(next.Prologue.next(live)?.id,scene.id);
  const [a,b]=next.Coast.warps.port;
  Object.assign(live.state.player,{x:a,z:b});
  assert.equal(next.Prologue.next(live).id,scene.id);
  live.state.story[scene.id]=true;
  assert.equal(next.Prologue.next(live).id,"end-west-pack");
  assert.deepEqual({...live.state.bag},bag);
});

test("开局和首岛只给已学颜色，后续地区祭坛首次才给虹珠",()=>{
  const {Expedition}=boot(),g=Expedition.create(),s=g.state;
  assert.deepEqual([...s.orbs],["fire","fire"]);
  assert.equal(s.forge.NW1.crit,0);
  assert.equal(g.stats().critRate,.04);
  assert.ok(g.interactWorldEvent("altar-port").ok);
  assert.deepEqual([...s.orbs],["fire","fire","fire"]);
  assert.ok(g.interactWorldEvent("altar-guild").ok);
  assert.deepEqual([...s.prismSources],["altar"]);
  s.time=s.altarCooldowns["altar-guild"]+1;
  assert.ok(g.interactWorldEvent("altar-guild").ok);
  assert.deepEqual([...s.prismSources],["altar"]);
  assert.equal(s.orbs.filter(e=>e==="prism").length,1);
});

test("新版四幕精修对白、敌人更名、北港开放式截货钩子与远洋群岛任务引导校验",()=>{
  const w=boot({hero:"knibbs"});
  const g=w.Expedition.create(),P=w.Prologue;

  assert.equal(w.Coast.bySite.get("market").name,"失控押运构装体");
  assert.equal(w.Coast.bySite.get("rift").name,"钟楼拟态巨兽");

  const findScene=id=>[...P.zones,...P.npcs,...P.encounters].find(s=>s.id===id);
  // 校验各幕关键剧本台词与说话人合法性
  for(const scene of [...P.zones,...P.npcs]){
    for(let i=0;i<scene.lines.length;i++){
      const line=P.readLine(scene,i);
      assert.ok(line.name&&line.text,scene.id+" line "+i);
      assert.doesNotMatch(line.text,/源质|世界泡|深渊裂口|老哥/);
    }
  }
  for(const enc of P.encounters){
    for(const list of [enc.before,enc.after].filter(Boolean)){
      const key=(list===enc.before?"pre-":"end-")+enc.id;
      for(let i=0;i<list.length;i++){
        const line=P.readLine({id:key,lines:list},i);
        assert.ok(line.name&&line.text,key+" line "+i);
        assert.doesNotMatch(line.text,/源质|世界泡|深渊裂口|老哥/);
      }
    }
  }

  // 校验十字集市汇合、特纳学院三人汇合、北港开放式钩子关键剧情点
  assert.equal(findScene("market").after.length,6);
  assert.equal(findScene("pl-door").lines.length,8);
  const ending=findScene("ne-leviathan").after;
  assert.equal(ending.length,6);
  assert.match(ending[1][1],/一刀剖开|母匣不在/);
  assert.match(ending[3][1],/外海险境群岛/);

  // 校验跨幕任务引导流转：双城打通 -> 前往博洛伦 -> 前往北埃比斯度 -> 外海险境 · 巡猎群岛巨兽
  g.state.defeated.chime=1;
  g.state.defeated.rift=1;
  assert.deepEqual([...P.task(g).slice(0,2)],["第三幕开启","前往博洛伦"]);
  g.state.defeated["pl-giant"]=1;
  assert.deepEqual([...P.task(g).slice(0,2)],["第四幕开启","前往北埃比斯度"]);
  g.state.defeated["ne-leviathan"]=1;
  const endTask=P.task(g);
  assert.equal(endTask[0],"外海险境");
  assert.match(endTask[1],/巡猎群岛巨兽/);
});
