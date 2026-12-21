"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const root=path.resolve(__dirname,".."),scripts=new Map();
function world(hero,region="",suffix="",storage=new Map()){
  let seed=97;
  const math=Object.create(Math);
  math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const search="?hero="+hero+"&region="+region+suffix;
  const location={search,href:"https://example.test/index.html"+search,replace(url){this.next=new URL(url);}};
  const c={Math:math,Date,URLSearchParams,URL,location,document:{write(){}},localStorage:{
    getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
  }};
  c.window=c;vm.createContext(c);
  for(const k of ["platform","config/tables-data","config/table-codec","world","region-entry","plorant","north-ebisdo","grande","guild-kit",
    "guild-frontier","guild-guide","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs")].filter(Boolean)){
    if(!scripts.has(k))scripts.set(k,new vm.Script(fs.readFileSync(path.join(root,"coast",k+".js"),"utf8"),{filename:k+".js"}));
    scripts.get(k).runInContext(c);
  }
  return {...vm.runInContext("({CoastArt,Coast,Grande,GrandeWorld,CoastBalance,CoastTuning,Expedition,Rift})",c),location,storage};
}
const newRun=(hero="knibbs",region="")=>{
  const w=world(hero,region),{CoastArt:A,Expedition:E}=w;A.landscape(true);
  const g=E.create(),s=g.state,p=s.player;
  const at=(id,n=0)=>s.mobs.find(t=>t.site.id===id&&(t.member||0)===n);
  const use=(code,m)=>{
    const i=w.Rift.index(code);
    s.orbs.splice(0,s.orbs.length,...w.Rift.skills[i].cost);
    assert.ok(g.begin(i)&&g.cast(m.x,m.z),code);
  };
  const run=n=>{for(let j=0;j<n;j++)g.step(1/60);};
  return {...w,g,s,p,at,run,use};
};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+" != "+b);
test("尼布斯 · 直感左轮 100% 攻 / 90% 击溃 / 0% 魔力，聚爆弹取一级卡值 55",()=>{
  const {g,Rift}=newRun(),st=g.stats(),n=g.activeSkill(0),defense=st.enemyDefense;
  assert.equal(g.gm,null);assert.equal(st.baseAtk,10);assert.equal(n.baseDamage,55);
  assert.equal(n.levelPercent,100);assert.equal(n.breakPower,65);
  assert.equal(st.weapon.mult,1);assert.equal(st.weapon.breakScale,.9);assert.equal(st.skillMult,1);
  close(st.critRate,.04);
  const bullet=Rift.resolveDamage(st,st.weapon,{defense}),fire=Rift.resolveDamage(st,n,{defense});
  close(bullet.panel,10);close(bullet.bp,21.6);assert.equal(bullet.damage,5);
  close(fire.panel,55);assert.equal(fire.damage,28);
  assert.equal(Rift.resolveDamage(st,n,{defense,broken:true}).damage,110);
});
test("点按空挥 · 三人和领域左轮按当前面向走完整前摇，消耗同一攻速，不结算命中",()=>{
  for(const hero of ["knibbs","ric","haart","domain"]){
    const {g,s,p,run}=newRun(hero==="domain"?"ric":hero,hero==="haart"?"plorant":"");
    if(hero==="domain")p.territory=p.domain={x:p.x,z:p.z,radius:6,until:8};
    p.dirX=.8;p.dirZ=-.6;
    const w=g.stats(),orbs=[...s.orbs],hp=s.mobs.map(m=>m.hp);
    assert.equal(g.target(),null,hero);
    assert.ok(g.canBasic()&&g.basic(),hero);
    assert.equal(g.basic(),false);
    close(p.shotCd,w.attackInterval);
    const a=p.swing;
    assert.ok(a.pending&&!a.to);close(a.ux,.8);close(a.uz,-.6);
    run(Math.ceil(a.delay*60)+1);
    assert.equal(a.connected,false);assert.ok(!a.pending);
    const e=s.effects.find(e=>e.miss);
    assert.equal(e?.kind,hero==="ric"?"blade":"pulse");
    if(hero==="domain")assert.equal(e.trick.nodes.length,2);
    if(hero==="knibbs")assert.equal(e.path,"hitscan");
    assert.equal(s.bolts.length,0);
    assert.ok(!s.hitstop&&!g.basic());
    run(70);
    assert.equal(p.swing,a);assert.ok(g.canBasic());
    assert.deepEqual(s.mobs.map(m=>m.hp),hp);
    assert.deepEqual([...s.orbs],orbs);
    assert.ok(!g.inCombat());
  }
});
test("普攻键沿用自动索敌和攻击间隔，不打断瞄准、翻滚和暂停状态",()=>{
  const {g,s,p,at,run}=newRun(),m=at("dock-stag");
  Object.assign(p,{x:m.x,z:m.z+2});
  assert.equal(g.target(),m);
  s.running=false;assert.equal(g.basic(),false);s.running=true;
  s.aim={};assert.equal(g.basic(),false);s.aim=null;
  p.roll=.1;assert.equal(g.basic(),false);p.roll=0;
  p.stunUntil=.1;assert.equal(g.basic(),false);p.stunUntil=0;
  assert.equal(g.basic(),true);const first=p.swing;
  assert.equal(first.to,m);
  for(let i=0;i<Math.floor(first.period*60)-1;i++){run(1);assert.equal(g.basic(),false);}
  assert.ok(first.connected&&m.hp<m.maxHp);assert.equal(p.swing,first);
  run(3);
  assert.notEqual(p.swing,first);assert.ok(!p.swing.manual);
  assert.ok(p.swing.at>=first.period-1e-6);
});
test("染满依然减伤，连放两次聚爆弹也不破韧，未命中的同组目标不进战",()=>{
  const {g,s,p,run,at,use}=newRun(),m=at("sand-pack",1),rest=m.group.filter(t=>t!==m);
  Object.assign(p,{x:-131.99,z:282.35});
  for(const hp of [107,79]){
    use("N01",m);run(22);
    assert.equal(m.hp,hp);assert.equal(m.st,20);assert.equal(m.red,20);assert.equal(m.broken,0);
    assert.ok(!p.swing&&m.aggressive);
    assert.ok(rest.every(t=>t.hp===135&&!t.aggressive&&!t.red&&!t.broken));
    assert.ok(!s.litBuckets.brk);
  }
});
test("单拉沙洲一只 · 一枪轰穿 20 红槽，后续普攻与聚爆弹吃击溃增伤，其余成员不接仇恨",()=>{
  const {g,s,p,at,run,use}=newRun(),m=at("sand-pack",1);
  Object.assign(p,{x:-131.99,z:282.35});
  const left=m.remaining;
  use("N01",m);run(22);
  for(const [hp,st] of [[102,0],[82,0]]){
    for(let n=0;n<180&&m.hp>hp;n++)run(1);
    assert.equal(m.hp,hp);close(m.st,st);close(m.red,st);
    assert.ok(m.broken>0);
    assert.ok(!s.orbs.includes("prism"),"普通击溃不发虹珠");
    assert.equal(p.swing.to,m);assert.ok(p.swing.connected);
  }
  use("N01",m);run(22);
  assert.equal(s.burst.damage,110);assert.ok(m.dead&&m.awaitClear);assert.equal(m.remaining,left);
  assert.ok(!s.defeated[m.site.id]&&!s.cooldowns[m.site.id]);
  run(390);
  for(const t of m.group)if(t!==m){
    assert.equal(t.hp,135);assert.ok(!t.dead&&!t.aggressive&&!t.action);
    assert.equal(t.x,t.site.x);assert.equal(t.z,t.site.z);
  }
});
test("范围命中两只则两只追，未命中的另外两只不追",()=>{
  const {s,p,at,run,use}=newRun(),m=at("sand-pack",1);
  Object.assign(p,{x:-131.85,z:283.5});use("N01",m);run(40);
  assert.equal(m.group.filter(t=>t.aggressive).length,2);
  for(const t of m.group){
    assert.equal(t.aggressive,t.hp<t.maxHp);assert.equal(t.broken,0);
    assert.equal(t.st,20);assert.equal(t.red,t.aggressive?20:0);
  }
});
test("混编 · 普通警戒只拉近侧侍从，拉开后受击，主怪和远侧侍从保持原位",()=>{
  const {s,p,at,run}=newRun(),m=at("west-line-0",1),rest=m.group.filter(t=>t!==m);
  Object.assign(p,{x:-202.15,z:262.62});s.manual.x=.13;s.manual.z=.99;run(44);
  assert.equal(m.maxHp,108);assert.ok(m.aggressive);
  s.manual.x=-.13;s.manual.z=-.99;run(44);
  s.manual.x=s.manual.z=0;run(92);
  assert.ok(m.aggressive&&m.hp<m.maxHp&&Math.hypot(m.x-m.site.x,m.z-m.site.z)>.5);
  assert.ok(rest.every(t=>!t.aggressive&&t.hp===t.maxHp&&t.x===t.site.x&&t.z===t.site.z));
});
test("GM 单只血量比例热更 · 只缩放血量，独行、领队和首领不变，旧配置补齐新默认",()=>{
  const {s,g,at,CoastBalance:B}=newRun();
  const a=at("sand-pack",0),b=at("west-line-0",1),keep=[at("dock-salt"),at("west-line-0"),at("chime")];
  const check=t=>[t.maxHp,t.st,t.site.power,t.site.amount,t.site.notice,t.remaining];
  const before=keep.map(check),stats=[a,b].map(t=>check(t).slice(1));
  const old=B.expand({combat:{swarmPoise:85}});
  assert.equal(old.combat.swarmHp,25);assert.equal(old.combat.escortHp,20);
  const data=B.read();data.combat.swarmHp=30;data.combat.escortHp=15;
  a.hp=90;
  for(let j=0;j<2;j++){
    g.applyBalance(B.configure(data).patch);
    assert.deepEqual([a.maxHp,b.maxHp,a.hp],[162,81,108]);
    assert.deepEqual([a,b].map(t=>check(t).slice(1)),stats);
    assert.deepEqual(keep.map(check),before);
  }
});
for(const [hero,reg,site,id] of [["knibbs","","west-line-0","N01"],["ric","","patrol-4","R01"],["haart","plorant","pl-10","H01"]]){
  test(hero+" · 首卡单段或多段打在满红目标上仍需普攻击溃",()=>{
    const w=world(hero,reg),{Expedition:E,CoastArt:A,Coast:C,CoastTuning:T,Rift:R}=w;
    A.landscape(true);
    const g=E.create({trialProfile:T.defaults()}),s=g.state,p=s.player,m=s.mobs.find(t=>t.site.id===site&&t.member===1);
    g.gm.setFlag("stopBasic",true);g.gm.setFlag("freezeFoes",true);g.gm.setFlag("freeCast",true);
    for(let k=0;k<24;k++){
      const x=m.x+3*Math.sin(k*Math.PI/12),z=m.z+3*Math.cos(k*Math.PI/12);
      if(C.walkable(x,z)&&C.clear({x,z},m)){Object.assign(p,{x,z});break;}
    }
    for(const t of m.group){t.red=t.st;t.heat=10;}
    const i=R.index(id);assert.ok(g.begin(i)&&g.cast(m.x,m.z));let hits=0,last=m.hp;
    for(let k=0;k<170;k++){
      g.step(1/60);if(m.hp!==last){last=m.hp;hits++;}
      for(const t of m.group){
        assert.equal(t.broken,0);assert.equal(t.st,t.maxSt);assert.ok(!t.reaction?.shatter);
      }
    }
    assert.equal(hits,R.ticks(g.activeSkill(i)),id+" hits="+hits);
    assert.ok(!s.litBuckets.brk&&!p.swing);
  });
}

test("直感左轮 · 实测 30/60/120 帧下的连续出手，迅捷星只缩短间隔",()=>{
  const {CoastArt,Expedition:E,CoastTuning:T}=world("knibbs");
  CoastArt.landscape(true);
  for(let stars=0;stars<=3;stars++){
    const g=E.create({trialProfile:T.defaults()}),s=g.state,p=s.player;
    s.materials.alloy=4;
    for(let j=0;j<stars;j++)assert.ok(g.modifyWeapon("wand","speed"));
    if(stars===3)assert.equal(g.modifyWeapon("wand","speed"),false);
    assert.equal(s.materials.alloy,4-stars);
    const st=g.stats();
    close(st.atkRate,1+stars*.03);close(st.attackInterval,.82/(1+stars*.03));
    close(st.weapon.windup,.16);close(st.moveSpeed,6);
    const m=s.mobs.find(t=>t.site.id==="dock-stag");
    s.mobs.splice(0,s.mobs.length,m);Object.assign(p,{x:m.x,z:m.z+2});
    g.gm.setFlag("freezeFoes",true);
    for(const fps of [30,60,120]){
      m.hp=m.maxHp=100000;p.swing=null;p.shotCd=0;
      let swing=null;const start=[],hit=[];
      for(let j=0;j<fps*18;j++){
        const hp=m.hp;g.step(1/fps);
        if(p.swing!==swing&&p.swing){swing=p.swing;start.push(s.time);}
        if(m.hp<hp)hit.push(s.time);
      }
      assert.ok(start.length>=21);
      const last=start.length-1;
      assert.ok(Math.abs(start[last]-start[0]-st.attackInterval*last)<=1/fps+1e-6);
      assert.ok(hit[0]-start[0]>=.16-1e-6&&hit[0]-start[0]<=.16+1/fps);
    }
  }
});
test("四图掉落检查 · 仅移速奖励不增加攻速，锻材精英可找到",()=>{
  const {s,g}=newRun();
  for(const home of ["port","guild","plorant","north-ebisdo"]){
    const entries=s.mobs.filter(m=>m.site.home===home&&!m.member);
    assert.ok(entries.some(t=>t.site.elite&&t.site.eliteReward==="metal"));
    assert.ok(!entries.some(t=>t.site.loot==="silk"||t.site.loot==="gale"));
  }
  const before=g.stats();
  s.bag.swift=50;
  assert.ok(g.stats().moveSpeed>before.moveSpeed);close(g.stats().attackInterval,before.attackInterval);
});

test("【震荡】预算精确吃击溃力、魔力与系统弱点倍率（2× 弱点 / 0.5× 同系），红黄双轨扣减",()=>{
  const r=world("ric"),g=r.Expedition.create({trialProfile:r.CoastTuning.defaults()}),s=g.state;
  g.gm.unlockCards();
  Object.assign(s.bag,{focus:16,mana:50,fault:2});
  const i=r.Rift.index("R05");
  s.cards.R05.lit.weakBreak=true;
  const st=g.stats(),wheel=g.activeSkill(i);
  assert.equal(wheel.shock,true);
  assert.match(wheel.description,/冰属性伤害和震荡/);
  assert.equal(st.baseBreakPower,40);
  close(st.skillMult,1.5);
  close(st.weakMult,2.17);
  close(st.resistMult,.5);
  const expectedWeak=40*.25*st.skillMult*st.skillBreakMult*st.poiseEff*st.weakMult*1.3;
  const fullRed=r.Rift.resolveDamage(st,wheel,{target:"fire",red:999});
  const zeroRed=r.Rift.resolveDamage(st,wheel,{target:"fire",red:0});
  const halfRed=r.Rift.resolveDamage(st,wheel,{target:"fire",red:20});
  close(fullRed.budget,expectedWeak);
  close(fullRed.poise,expectedWeak);
  close(zeroRed.poise,expectedWeak*.2);
  close(halfRed.poise,20+(expectedWeak-20)*.2);

  const h=world("haart","plorant"),hg=h.Expedition.create({trialProfile:h.CoastTuning.defaults()});
  hg.gm.unlockCards();
  const hst=hg.stats(),ward=hg.activeSkill(h.Rift.index("H02"));
  assert.equal(ward.shock,true);
  const normalHit=h.Rift.resolveDamage(hst,ward,{target:"none",red:999});
  const resistHit=h.Rift.resolveDamage(hst,ward,{target:"earth",red:999});
  close(resistHit.budget,normalHit.budget*.5);
});

for(const [hero,reg,site,dyeId,shockId] of [
  ["knibbs","","sand-pack","N01","N04"],
  ["ric","","patrol-4","R03","R05"],
  ["haart","plorant","pl-10","H01","H02"]
]){
  test(hero+" · 普通卡只染红，【震荡】卡 "+shockId+" 可直接击溃，击溃本身不送虹珠",()=>{
    const w=world(hero,reg),{Expedition:E,CoastArt:A,Coast:C,CoastTuning:T,Rift:R}=w;
    if(!reg)A.landscape(true);
    const g=E.create({trialProfile:{...T.defaults(),orbChance:0}}),s=g.state,p=s.player;
    const m=s.mobs.find(t=>t.site.id===site&&(t.member||0)===0);
    g.gm.unlockCards();
    g.gm.setFlag("stopBasic",true);g.gm.setFlag("freezeFoes",true);
    for(const t of m.group||[m]){t.hp=t.maxHp=1e5;t.st=t.maxSt=30;}
    p.x=m.x;p.z=m.z+2.2;
    if(!C.walkable(p.x,p.z,true)){p.x=m.x+1.8;p.z=m.z;}
    const di=R.index(dyeId),si=R.index(shockId);
    g.equip(di,0);g.equip(si,1);
    assert.equal(R.skills[di].shock,false);
    assert.equal(R.skills[si].shock,true);

    s.orbs.splice(0,10,...R.skills[di].cost);
    assert.ok(g.begin(di)&&g.cast(m.x,m.z));
    for(let k=0;k<45;k++)g.step(1/60);
    assert.equal(m.broken,0);
    assert.equal(m.st,30);
    assert.ok(m.red>0);

    m.red=m.st;m.heat=10;
    s.orbs.splice(0,10,...R.skills[si].cost);
    assert.ok(g.begin(si)&&g.cast(m.x,m.z));
    for(let k=0;k<95;k++)g.step(1/60);
    assert.ok(m.broken>0,shockId+" should trigger BREAK directly");
    assert.equal(m.st,0);
    assert.ok(!s.prismSources.includes("break"));
    assert.equal(s.orbs.filter(e=>e==="prism").length,s.prismSources.filter(e=>e==="refund").length);
  });
}
