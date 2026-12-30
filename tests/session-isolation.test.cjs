"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");

function twoRuns(){
  const w=boot();
  const normal=w.Expedition.create();
  normal.state.imprints.N02=true;
  assert.ok(normal.resonate(w.Rift.index("N02")));
  const trial=w.Expedition.create({trialProfile:w.CoastTuning.defaults()});
  return {w,normal,trial};
}

const cards=g=>Array.from(g.state.deck,i=>g.activeSkill(i).id);

test("GM 原地应用只改当前试跑，保留位置、进度、拾取物、已开传送点和生命比例",()=>{
  const {w,normal,trial:g}=twoRuns(),s=g.state,p=s.player,gm=g.gm;
  const stored=Array.from(w.storage),oldStats=JSON.stringify(normal.stats());
  gm.unlockTravel();
  gm.warp("plorant");
  gm.addOrb("prism");
  gm.unlockCards();
  s.bag.salt=30;s.time=127;p.hp=g.stats().maxHp*.4;p.shotCd=.35;p.rollCd=.7;
  const capture=()=>JSON.stringify([p.x,p.z,s.time,s.story,s.bag,s.beacons,s.defeated,s.orbs,s.deck,s.unlockedSkills,p.shotCd,p.rollCd]);
  const before=capture(),spawn=gm.profile.zone;
  const live=gm.applyProfile({...gm.profile,maxHp:10000,moveSpeed:12,baseAtk:60,zone:"bell"});
  assert.equal(live.maxHp,10000);assert.equal(live.moveSpeed,12);
  assert.equal(live.baseAtk,90,"基础攻击 60 叠加已拾取的 30 点攻击");
  assert.equal(p.hp,4000);assert.equal(gm.profile.zone,spawn);
  assert.equal(capture(),before);
  assert.equal(g.zone(),"plorant");
  gm.applyProfile({...gm.profile,startHp:70});
  assert.equal(p.hp,7000);
  assert.deepEqual(Array.from(w.storage),stored);
  assert.ok(g.requestSwitchHero("ric").ok);
  assert.notEqual(g.stats().maxHp,10000);
  assert.ok(g.requestSwitchHero("knibbs").ok);
  assert.equal(g.stats().maxHp,10000);
  assert.equal(JSON.stringify(normal.stats()),oldStats);
  assert.deepEqual(Array.from(w.storage).filter(([k])=>!k.endsWith("tables-hash")),stored.filter(([k])=>!k.endsWith("tables-hash")));
});

test("GM 原地调整珠子、精华、技能与世界等级，非法配置不部分生效",()=>{
  const {trial:g}=twoRuns(),s=g.state,gm=g.gm,m=s.mobs.find(m=>m.maxSt>0&&!m.dead);
  m.hp=m.maxHp/2;m.st=m.maxSt*.6;m.red=m.maxSt*.3;
  const next=structuredClone(gm.profile),i=g.catalogue.rift.order[1];
  next.worldTier=2;next.bag.salt=8;next.skills[i]=true;next.fire=4;
  assert.throws(()=>gm.applyProfile({...next,fire:14,orbCapacity:10}));
  assert.equal(s.worldTier,1);assert.equal(s.bag.salt,0);assert.equal(s.orbs.length,0);
  gm.applyProfile(next);
  assert.equal(s.worldTier,2);assert.equal(m.hp,Math.ceil(m.maxHp/2));
  assert.ok(Math.abs(m.red/m.maxSt-.3)<.0001);
  assert.equal(s.bag.salt,8);assert.ok(s.unlockedSkills[i]&&s.deck.includes(i));
  assert.deepEqual(Array.from(s.orbs),Array(4).fill("fire"));
  gm.applyProfile({...next,skills:next.skills.map((v,k)=>k===i?false:v)});
  assert.ok(!s.unlockedSkills[i]&&!s.deck.includes(i));
});

test("GM 全开传送点只影响本次试跑，保留双印、任务、战利品及角色位置",()=>{
  const {w,normal,trial}=twoRuns(),s=trial.state,world=trial.catalogue.world;
  const before=JSON.stringify([s.player,s.story,s.defeated,s.bag,s.drops,s.unlockedSkills,s.travel,s.relicPulse]);
  const stored=Array.from(w.storage);
  assert.ok(!trial.canTravel("star")&&!trial.opened());
  assert.ok(trial.gm.unlockTravel());
  assert.equal(trial.gm.unlockTravel(),false,"重复点击不重复执行");
  assert.equal(JSON.stringify([s.player,s.story,s.defeated,s.bag,s.drops,s.unlockedSkills,s.travel,s.relicPulse]),before);
  assert.ok(!trial.opened()&&!trial.canTravel("missing"));
  assert.ok(world.waypoints.length>0);
  for(const id of world.byId.keys())assert.ok(trial.canTravel(id),id);
  for(const point of world.waypoints){
    assert.ok(s.beacons[point.id]&&trial.canTeleport(point.id),point.id);
    assert.ok(!normal.state.beacons[point.id]&&!normal.canTeleport(point.id),point.id);
  }
  assert.equal(normal.gm,null);
  assert.ok(!normal.canTravel("star"));
  trial.save();
  assert.deepEqual(Array.from(w.storage),stored);
  assert.ok(trial.requestSwitchHero("ric").ok);
  assert.ok(trial.canTravel("star")&&world.waypoints.every(point=>s.beacons[point.id]));
  const fresh=w.Expedition.create({hero:trial.hero,trialProfile:trial.catalogue.tuning.defaults()});
  assert.ok(!fresh.canTravel("star")&&!world.waypoints.some(point=>fresh.state.beacons[point.id]));
});

test("GM 全开后可从地图前往每个信标和营地，交战限制保持生效",()=>{
  const {trial}=twoRuns(),s=trial.state,world=trial.catalogue.world;
  trial.gm.unlockTravel();
  s.dangerUntil=s.time+3;
  assert.ok(!trial.teleport(world.waypoints[0].id)&&!trial.warpToZone("star"));
  s.dangerUntil=0;
  for(const point of world.waypoints){
    assert.ok(trial.teleport(point.id),point.id);
    for(let tick=0;tick<120&&s.travel;tick++)trial.step(1/60);
    assert.equal(s.travel,null);
    assert.equal(trial.zone(),point.home);
    assert.ok(Math.hypot(s.player.x-point.x,s.player.z-point.z)<2,point.id);
  }
  for(const id of world.byId.keys()){
    assert.ok(trial.warpToZone(id),id);
    assert.equal(trial.zone(),id);
  }
  assert.equal(trial.opened(),false);
});

for(const hero of ["ric","haart"]){
  test("saving an inactive campaign while GM controls "+hero+" keeps learned skills and deck",()=>{
    const {w,normal,trial}=twoRuns();
    const key=w.Grande.storage+"save";
    assert.ok(trial.requestSwitchHero(hero).ok);
    assert.equal(w.ctx.Grande.hero,hero);
    // This used to run on a graphics reload, after another hero changed the visible palette.
    normal.save();
    assert.deepEqual(JSON.parse(w.storage.get(key)).learned,["N01","N02"]);
    const loaded=boot({storage:w.storage}).Expedition.create();
    assert.deepEqual(cards(loaded),["N01","N02"]);
    assert.equal(w.ctx.Grande.hero,hero);
  });
}

test("each game keeps its own skills, equipment, orb odds and spell simulation while inactive",()=>{
  const {w,normal,trial}=twoRuns(),hero=w.Grande.hero;
  const before=JSON.stringify([normal.orbOdds(),normal.gearInfo("wand"),normal.stats().weapon]);
  assert.ok(trial.requestSwitchHero("ric").ok);
  assert.deepEqual(cards(normal),["N01","N02"]);
  assert.deepEqual(cards(trial),["R01"]);
  normal.state.orbs.push("fire","fire");
  assert.ok(normal.begin(0)&&normal.cast(normal.state.player.x,normal.state.player.z-3));
  for(let j=0;j<40;j++)normal.step(1/60);
  assert.equal(w.ctx.Grande.hero,"ric");
  assert.equal(JSON.stringify([normal.orbOdds(),normal.gearInfo("wand"),normal.stats().weapon]),before);
  normal.activate();
  assert.equal(w.ctx.Grande.hero,hero);
  assert.deepEqual(cards(trial),["R01"]);
  assert.equal(trial.orbOdds()[0].color,"dark");
  trial.activate();
  assert.deepEqual(cards(normal),["N01","N02"]);
});

test("headless worlds restore their own party and clock, even when a different hero is visible",()=>{
  const w=boot({hero:"ric"});
  const now=1797830700000;
  let leaked=0;
  const bad=()=>{leaked++;throw Error("accessed the foreground environment");};
  Object.assign(w.ctx.localStorage,{getItem:bad,setItem:bad,removeItem:bad});
  w.ctx.Math.random=bad;
  const create=()=>w.ctx.CoastPlatform.create({now:()=>now,random:()=>.75});
  const one=create(),two=create();
  const play=platform=>w.Expedition.create({platform});
  const a=play(one),b=play(two);
  assert.equal(a.hero,"knibbs");
  a.state.imprints.N02=true;
  assert.ok(a.resonate(2));
  assert.ok(b.requestSwitchHero("haart",{freePlay:true}).ok);
  a.state.orbs.push("fire","fire");
  assert.ok(a.begin(0)&&a.cast(a.state.player.x,a.state.player.z-3));
  for(let i=0;i<90;i++){a.step(1/60);b.step(1/60);}
  assert.ok(a.save()&&b.save());
  const k=w.GrandeWorld.worldSlot();
  assert.equal(JSON.parse(one.store.getItem(k)).savedAt,now);
  assert.equal(JSON.parse(two.store.getItem(k)).currentHero,"haart");
  assert.deepEqual(cards(play(one)),["N01","N02"]);
  assert.equal(play(two).hero,"haart");
  assert.equal(w.ctx.Grande.hero,"ric");
  assert.equal(leaked,0);
});

test("a CSV reload in a Ric trial also refreshes the parked Knibbs rules without importing trial progress",()=>{
  const w=boot(),normal=w.Expedition.create(),initial=w.ctx.GrandeData;
  const menu={open(){this.isOpen=true;},close(){this.isOpen=false;},syncBase(){},dispose(){}};
  w.ctx.createCoastGM=callbacks=>Object.assign(menu,callbacks);
  const session=w.createCoastSession({ordinaryGame:normal,clearInput(){},changeGame(){},redraw(){},renderMap(){}});
  session.openGM();
  session.resumeTrial();
  const trial=session.current();
  assert.ok(trial.requestSwitchHero("ric").ok);
  session.heroChanged();
  trial.gm.unlockCards();
  const changed=structuredClone(initial);
  changed.skills.N01.baseDamage=215;
  changed.weapons.NW1.range=7.13;
  changed.formulas.gatherDaily=4;
  const reload=data=>session.applyBalance(w.GrandeTablesLab.apply(data),true);
  reload(changed);
  assert.equal(w.ctx.Grande.hero,"ric");
  session.openGM();
  menu.leave();
  assert.equal(normal.stats().range,7.13);
  assert.equal(normal.cardInfo(0).attack,215);
  assert.equal(normal.state.mobs.find(m=>m.site.id==="harvest-0").remaining,4);
  assert.deepEqual(cards(normal),["N01"]);
  assert.equal(w.ctx.Grande.hero,"knibbs");
  reload(initial);
  assert.equal(normal.stats().range,initial.weapons.NW1.range);
  assert.equal(normal.cardInfo(0).attack,initial.skills.N01.baseDamage);
  assert.equal(trial.hero,"ric");
  assert.ok(trial.state.deck.length>1);
});

test("resizing a formation keeps quest actors, wounded neighbours and spent charges in place",()=>{
  const w=boot(),g=w.Expedition.create(),s=g.state;
  const event=w.Coast.worldEvents.find(e=>e.id==="adv-port");
  Object.assign(s.player,{x:event.x,z:event.z});
  assert.ok(g.interactWorldEvent(event.id).ok);
  const questActors=[...s.activeEvent.mobs];
  const pack=s.mobs.find(m=>m.site.id==="sand-pack");
  const neighbor=s.mobs.find(m=>m.site.id==="east-snail").group[1];
  const untouched=s.mobs.find(m=>m.site.id==="harvest-0");
  untouched.used=1;untouched.remaining--;
  const left=untouched.remaining;
  const wounded=neighbor.hp=Math.floor(neighbor.hp/2);
  const original=w.ctx.GrandeData,changed=structuredClone(original);
  const row=changed.monsters[pack.site.id];
  row.count++;
  for(const data of [changed,original]){
    g.applyBalance(w.GrandeTablesLab.apply(data),true);
    assert.equal(pack.group.length,data.monsters[pack.site.id].count);
    assert.equal(new Set(s.mobs).size,s.mobs.length);
    assert.ok(s.mobs.includes(neighbor));
    assert.equal(neighbor.hp,wounded);
    assert.equal(untouched.remaining,left);
    assert.ok(questActors.every(actor=>s.mobs.includes(actor)));
  }
  for(const m of questActors)m.hp=1;
  s.player.inv=99;
  for(let i=0;i<20&&s.activeEvent;i++){
    const actor=questActors.find(m=>!m.dead);
    if(actor)Object.assign(s.player,{x:actor.x,z:actor.z+1.2,shotCd:0});
    for(let k=0;k<21;k++)g.step(1/60);
  }
  assert.ok(s.worldEvents[event.id]);
  assert.equal(s.activeEvent,null);
});

test("offscreen story rewards use the owning party and save without a mounted dialogue",()=>{
  const w=boot(),game=w.Expedition.create();
  const trial=w.Expedition.create({trialProfile:w.CoastTuning.defaults()});
  const m=game.state.mobs.find(m=>m.site.id==="west-pack");
  const skill=game.activeSkill(m.site.unlockSkill);
  game.state.defeated[m.site.id]=1;
  assert.ok(trial.requestSwitchHero("ric").ok);
  const pending=w.Prologue.next(game);
  assert.equal(pending.reward,skill.name+" · 共鸣晶髓");
  assert.equal(w.Prologue.readLine({lines:["…"]},0,game.hero).id,game.hero);
  game.completeDialogue(pending);
  assert.equal(w.ctx.Grande.hero,"ric");
  assert.equal(trial.state.story[pending.id],undefined);
  assert.ok(boot({storage:w.storage}).Expedition.create().state.story[pending.id]);
});

test("menu callbacks retained across a hero switch resolve the current hero, not the old journal",()=>{
  const w=boot(),g=w.Expedition.create(),{activeSkill,gearInfo}=g;
  assert.equal(activeSkill(g.starter).id,"N01");
  for(const [hero,card] of [["ric","R01"],["haart","H01"],["knibbs","N01"]]){
    assert.ok(g.requestSwitchHero(hero,{freePlay:true}).ok);
    assert.equal(activeSkill(g.starter).id,card);
    assert.deepEqual(gearInfo(g.state.weapon),g.gearInfo(g.state.weapon));
  }
});

test("a parked browser session cannot publish its hero over the visible game",()=>{
  const {w,normal,trial}=twoRuns();
  normal.activate();
  assert.ok(trial.requestSwitchHero("ric").ok);
  assert.equal(w.ctx.Grande.hero,"knibbs");
  trial.activate();
  assert.equal(w.ctx.Grande.hero,"ric");
  assert.ok(normal.requestSwitchHero("haart",{freePlay:true}).ok);
  assert.equal(w.ctx.Grande.hero,"ric");
  assert.equal(normal.hero,"haart");
});

test("a simulation retains its table generation across live imports and subsequent party changes",()=>{
  const w=boot(),g=w.Expedition.create(),input=w.ctx.GrandeData;
  const sim=w.Expedition.create({platform:w.ctx.CoastPlatform.create()});
  const gain=sim.gainLabel("focus",2);
  const n=sim.state.mobs.find(m=>m.site.id==="sand-pack").group.length;
  const next=structuredClone(input);
  next.formulas.breakPerPoint*=2;
  next.skills.R01.baseDamage+=71;
  next.monsters["sand-pack"].count++;
  g.applyBalance(w.GrandeTablesLab.apply(next),true);
  assert.notEqual(g.gainLabel("focus",2),gain);
  assert.equal(sim.gainLabel("focus",2),gain);
  assert.ok(sim.requestSwitchHero("ric",{freePlay:true}).ok);
  assert.equal(sim.activeSkill(sim.starter).baseDamage,input.skills.R01.baseDamage);
  assert.equal(sim.state.mobs.find(m=>m.site.id==="sand-pack").group.length,n);
  assert.equal(sim.catalogue.world.bySite.get("sand-pack").count,n);
  const later=w.Expedition.create({platform:w.ctx.CoastPlatform.create(),hero:"ric"});
  assert.equal(later.activeSkill(later.starter).baseDamage,next.skills.R01.baseDamage);
  assert.equal(later.catalogue.world.bySite.get("sand-pack").count,n+1);
});

for(const path of [["ric"],["ric","knibbs"],["ric","knibbs","haart"]]){
  test("a delayed opening hit credits its caster once through "+path.join(" → ")+" and a reload",()=>{
    const w=boot(),g=w.Expedition.create(),s=g.state;
    const sk=g.activeSkill(g.starter);
    const target=s.mobs.find(m=>m.site.id==="dock-salt");
    Object.assign(s.player,{x:target.x,z:target.z+5});
    s.cards.N01.level=2;
    s.orbs.splice(0,s.orbs.length,...sk.cost);
    assert.equal(g.inCombat(),false);
    assert.ok(g.begin(g.starter)&&g.cast(target.x,target.z));
    assert.equal(s.cards.N01.casts.return,0);
    for(const hero of path)assert.ok(g.requestSwitchHero(hero,{freePlay:true}).ok);
    const hp=target.hp;
    for(let k=0;k<25;k++)g.step(1/60);
    assert.ok(target.hp<hp);
    assert.ok(g.save());
    const ledger=JSON.parse(w.storage.get(w.GrandeWorld.worldSlot()));
    assert.equal(ledger.currentHero,path.at(-1));
    assert.equal(ledger.heroes.knibbs.cards.N01.casts.return,1);
    assert.equal(ledger.heroes.ric.cards.N01,undefined);
    const restored=boot({storage:w.storage}).Expedition.create();
    for(const run of [g,restored]){
      if(run.hero!=="knibbs")assert.ok(run.requestSwitchHero("knibbs").ok);
      assert.equal(run.state.cards.N01.casts.return,1);
    }
  });
}

test("a headless campaign opened from a full-kit gallery starts a clean journal",()=>{
  const w=boot({hero:"haart",kit:"full",run:"gallery"});
  const original=new Map(w.storage);
  const platform=w.ctx.CoastPlatform.create();
  const g=w.Expedition.create({platform});
  assert.equal(g.hero,"knibbs");
  assert.equal(g.zone(),"port");
  assert.deepEqual(cards(g),["N01"]);
  assert.ok(g.save());
  assert.equal(w.ctx.Grande.kit,"full");
  assert.equal(w.ctx.Grande.run,"gallery");
  assert.ok(platform.store.getItem(w.GrandeWorld.worldSlot()));
  assert.deepEqual(w.storage,original);
});

test("mid-flight switches neither grant Haart's link to Knibbs nor remove it from Haart",()=>{
  function probe(hero,swap){
   const w=boot({hero}),g=w.Expedition.create(),s=g.state,p=s.player;
   const m=s.mobs.find(q=>q.site.id==="dock-salt"),n=s.mobs.find(q=>q.site.id==="dock-stag");
   const sk=g.activeSkill(g.starter);
   Object.assign(p,{x:m.x,z:m.z+7,shotCd:2});
   Object.assign(n,{x:m.x+4.5,z:m.z});
   s.orbs.splice(0,s.orbs.length,...sk.cost);
   assert.ok(g.begin(g.starter)&&g.cast(m.x,m.z));
   if(swap)assert.ok(g.requestSwitchHero(hero==="knibbs"?"haart":"knibbs",{freePlay:true}).ok);
   for(let i=0;i<48;i++)g.step(1/60);
   return {linked:m.mindLinkUntil>s.time,hit:m.hp<m.maxHp,echo:n.hp<n.maxHp};
  }
  for(const hero of ["knibbs","haart"]){
    const ordinary=probe(hero,false);
    assert.equal(ordinary.hit,true);
    assert.equal(ordinary.linked,hero==="haart");
    assert.equal(ordinary.echo,hero==="haart");
    assert.deepEqual(probe(hero,true),ordinary);
  }
});
