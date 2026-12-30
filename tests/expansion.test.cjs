const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {execFileSync}=require("node:child_process");
const {createHash}=require("node:crypto");
const root=path.join(__dirname,"..");
const read=rel=>fs.readFileSync(path.join(root,rel),"utf8");
const json=a=>JSON.parse(JSON.stringify(a));
const names=["skills","weapons","formulas","monsters"];
const sources=Object.fromEntries(names.map(k=>[k,read("tables/"+k+".csv")]));
const scripts=Object.fromEntries(["platform","config/tables-data","config/table-codec","grande","guild-kit","guild-frontier","guild-guide","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs"),"table-lab"].map(k=>[k,new vm.Script(read("coast/"+k+".js"),{filename:k+".js"})]));
function world({hero="knibbs",kit="",storage={},edit,seed=83}={}){
  const clock={now:new Date(2026,11,16,11,55).getTime()};
  class Clock extends Date {static now(){return clock.now;}}
  const random=Object.create(Math);
  random.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const c={Math:random,Date:Clock,URLSearchParams,location:{search:"?hero="+hero+"&kit="+kit+"&run=expansion"},
    localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]}};
  c.window=c;vm.createContext(c);
  for(const [k,script] of Object.entries(scripts)){
    script.runInContext(c);
    if(k==="config/table-codec"&&edit){
      const next=json(c.GrandeData);edit(next);
      c.GrandeData={...next,hash:"test-revision"};
    }
  }
  const api=vm.runInContext("({Coast,Grande,CoastBalance,CoastTuning,CoastTables,Expedition,Rift,GrandeTablesLab,GrandeProgression})",c);
  const play=()=>api.Expedition.create();
  const trial=opts=>api.Expedition.create({trialProfile:{...api.CoastTuning.defaults(),...opts}});
  return {...api,clock,random,storage,play,trial,ctx:c};
}
function advance(g,t){for(let i=0;i<Math.round(t*60);i++)g.step(1/60);}
function near(p,a,dz=0){p.x=a.x;p.z=a.z+dz;}
const mob=(g,id)=>g.state.mobs.find(m=>m.site.id===id);
const approx=(v,w,eps=1e-8)=>assert.ok(Math.abs(v-w)<eps,v+" vs "+w);
function cast(g,i,target){
  assert.ok(g.begin(i),"begin "+i);
  assert.ok(g.cast(target.x,target.z),"cast "+i);
}
function stock(g,...a){g.state.orbs.splice(0,10,...a);}
function station(g,id="dock-stag",dz=2){
  const m=mob(g,id);
  near(g.state.player,m,dz);m.maxHp=m.hp=1e6;
  for(const k of ["freezeFoes","stopBasic","stopRegen"])g.gm.setFlag(k,true);
  return m;
}
function tagged(g,i){
  const q=g.state.cards[i];q.level=8;
  return q;
}
test("四表的 BOM、字段、编译哈希、导出回读和标准检查命令一致",()=>{
  for(const hero of ["knibbs","ric"]){
    const {CoastTables:C,ctx,GrandeTablesLab:lab}=world({hero});
    const v=C.compile(sources);
    assert.equal(createHash("sha256").update(JSON.stringify(v)).digest("hex"),ctx.GrandeData.hash);
    for(const k of names){
      const exported=lab.exported(k);
      assert.equal(sources[k].charCodeAt(0),0xfeff);assert.equal(exported.charCodeAt(0),0xfeff);
      assert.ok(exported.endsWith("\r\n"));
      assert.equal(C.infer(exported),k);
      assert.deepEqual(C.compile({[k]:exported},v),v,hero+" "+k);
    }
    assert.equal(Object.keys(v.skills).length,19);assert.deepEqual(Object.keys(v.weapons),["NW1","RW1","HW1"]);
    assert.equal(v.skills.N01.maxLevel,10);
    assert.equal(v.skills.R04.hero,"ric");
    for(const id of Object.keys(v.skills)){
      const bytes=fs.readFileSync(path.join(root,"coast/assets/cards",id+".webp"));
      assert.equal(bytes.toString("ascii",8,12),"WEBP");assert.equal(bytes.readUInt32LE(4)+8,bytes.length);
    }
  }
  execFileSync(process.execPath,["tools/sync-tables.mjs","--check"],{cwd:root,windowsHide:true});
});
test("缺列、重复、错单位、坏数值、非法被动或配方整批退回，逗号和双引号可往返",async()=>{
  const {CoastTables:C,ctx,GrandeTablesLab:lab}=world();
  const d=ctx.GrandeData;
  const fail=(k,fn)=>{const cfg=json(d[k]);fn(cfg);assert.throws(()=>C.compile({[k]:C.stringify(k,cfg)},d));};
  fail("skills",v=>v.N01.cost="fire+dark");
  fail("skills",v=>v.N01.hits=1.5);
  fail("skills",v=>v.N02.speed=0);
  fail("skills",v=>v.N02.duration=.002);
  fail("skills",v=>v.N01.effect2=v.N01.effect1);
  fail("skills",v=>v.N01.name="<img>");
  fail("skills",v=>v.N03.bonusCount=.3);
  fail("skills",v=>v.N03.bonus="none");
  fail("skills",v=>delete v.R05);
  fail("weapons",v=>v.RW1.crit=20);
  fail("weapons",v=>v.HW1.slot="blade");
  fail("weapons",v=>v.NW1.trait2=v.NW1.trait1);
  fail("formulas",v=>v.resistK=0);
  fail("formulas",v=>v.resetHour=24);
  fail("formulas",v=>v.normalDaily=2.1);
  assert.throws(()=>C.compile({...sources,skills:sources.skills.replace("技能名称,","")}),/缺列/);
  assert.throws(()=>C.compile({...sources,weapons:sources.weapons+sources.weapons.split(/\r?\n/)[1]}),/重复/);
  assert.throws(()=>C.compile({...sources,formulas:sources.formulas.replace(",米",",秒")}),/单位/);
  const rows=json(d.skills);rows.N01.description='火光, "回旋"。';
  const csv=C.stringify("skills",rows);
  const select=(file,content)=>({name:file+".csv",size:content.length,text:async()=>content});
  const {next}=await lab.parse([select("draft",csv)]);
  assert.equal(next.skills.N01.description,rows.N01.description);
  await assert.rejects(lab.parse([select("skills",csv),select("bad",sources.formulas.replace(/gatherWait,[^,]+,[^,]+,秒/,"gatherWait,采集物刷新,-1,秒"))]),/公式/);
  await assert.rejects(lab.parse([select("a",csv),select("b",csv)]),/重复/);
  assert.equal(ctx.GrandeData,d);assert.notEqual(d.skills.N01.description,rows.N01.description);
});
test("编译哈希改变后外部数据优先，保留两个人物的普通进度，旧调校不再回灌",()=>{
  const storage={};
  const a=world({storage}),h=a.Grande,g=a.play(),s=g.state;
  const slot=h.slotKey(h.hero);
  s.materials.fire=3;s.bag.salt=7;g.save();
  const cards=a.Rift.tuning.read();
  cards.N01.baseDamage=731;assert.ok(a.Rift.tuning.configure(cards));
  const other=a.CoastBalance.read();other.wand.range=17;
  a.CoastBalance.configure(other);a.CoastTuning.save(a.CoastTuning.defaults());
  storage[h.slotKey("ric")]="other-chapter";
  const b=world({storage});assert.equal(b.Rift.skills[0].baseDamage,731);assert.equal(b.play().stats().range,17);
  const before=storage[slot];
  const c=world({storage,edit:d=>{d.skills.N01.baseDamage=115;d.skills.N01.cost="wind+fire";d.weapons.NW1.range=5.75;}});
  assert.equal(before,storage[slot]);assert.equal(storage[h.slotKey("ric")],"other-chapter");
  for(const k of ["balance","gm","spells"])assert.equal(storage[h.storage+k],undefined);
  assert.equal(c.Rift.skills[0].baseDamage,115);
  const run=c.play();assert.equal(run.stats().range,5.75);
  assert.deepEqual(json(c.Rift.skills[0].cost),["wind","fire"]);
  assert.equal(run.state.materials.fire,3);assert.equal(run.state.bag.salt,7);
});

test("同页热重载同时影响下一次实际出手、消耗、伤害、掉落次数及改造，飞行中的攻击保持旧快照",()=>{
  const w=world(),{CoastTables:C,ctx,GrandeTablesLab:lab}=w,d=ctx.GrandeData;
  const g=w.trial({orbChance:0}),s=g.state,m=station(g);
  m.site.element="none";m.site.resource=false;m.practice=true;
  stock(g,"fire","fire","fire");
  const old=g.preview(g.activeSkill(0),{defense:.5});
  cast(g,0,m);
  const next=json(d);Object.assign(next.skills.N01,{name:"测试火花",baseDamage:215,cost:"fire+fire+fire+fire"});
  Object.assign(next.weapons.NW1,{mult:180,range:7.13,interval:1.42,boltSpeed:35,crit:2,magic:50});
  next.formulas.gatherDaily=4;next.formulas.weaponCrit=3;
  const raw=Object.fromEntries(names.map(k=>[k,C.stringify(k,next[k])]));
  const updated=C.compile(raw);const patch=lab.apply(updated);g.applyBalance(patch,true);
  assert.equal(g.stats().basicDamage,18);approx(g.stats().attackInterval,1.42);assert.equal(g.stats().weapon.boltSpeed,35);
  assert.equal(g.stats().range,7.13);assert.equal(g.stats().critRate,.06);
  assert.equal(g.cardInfo(0).attack,215);
  assert.equal(mob(g,"harvest-0").remaining,4);
  w.random.random=()=>.95;
  advance(g,.45);
  assert.equal(1e6-m.hp,old.damage);
  stock(g,"fire","fire","fire");assert.equal(g.begin(0),false);
  stock(g,"fire","fire","fire","fire");cast(g,0,m);assert.equal(s.orbs.length,0);
  const hp=m.hp;advance(g,.5);assert.equal(hp-m.hp,Math.round(215*1.5*.5));
  const reset=lab.apply(d);g.applyBalance(reset,true);assert.equal(g.cardInfo(0).attack,d.skills.N01.baseDamage);
  assert.equal(g.stats().range,d.weapons.NW1.range);assert.equal(mob(g,"harvest-0").remaining,2);
});
test("基础四维、固定点与分段转化关系精确到边界，极速刷取仍受上限限制",()=>{
  const {CoastTables:t,play,ctx}=world(),f=ctx.GrandeData.formulas;
  const g=play(),s=g.state,st=g.stats();
  assert.deepEqual([st.baseAtk,st.baseMagic,st.baseBreak,st.maxHp,st.moveSpeed,st.enemyDefense,st.critRate],[10,0,24,100,6,.5,.04]);
  for(const key of ["crit","evasion","block","blockAmount","resist","swift","super"]){
    assert.equal(t.rating(key,0),0);
    let last=-1;
    for(const x of [0,1,10,99,699,700,701,1e4,1e9]){
      const r=t.rating(key,x);assert.ok(r>=last&&r<=f[key+"Cap"]/100,key+" "+x);last=r;
    }
    assert.ok(t.rating(key,20)-t.rating(key,10)<t.rating(key,10));
  }
  approx(t.rating("crit",700),.08*700**.15);
  approx(t.rating("crit",701),.07*701**.1+.082);
  approx(t.rating("evasion",699),.06*699**.12);
  approx(t.rating("evasion",700),.05*700**.065+.06);
  approx(t.rating("resist",120),.3);
  Object.assign(s.bag,{salt:6,mana:10,focus:4,bud:2,keen:7,pearl:3,guard:8,dodge:8,resist:12,swift:6});
  const st2=g.stats();
  assert.deepEqual([st2.baseAtk,st2.baseMagic,st2.baseBreak,st2.maxHp],[16,10,28,110]);
  approx(st2.skillMult-st.skillMult,.1);approx(st2.critRate,.04+.08*10**.15);
  approx(st2.blockChance,.08*8**.1);approx(st2.blockAmount,.15*8**.053);
  approx(st2.evasion,.06*8**.12);approx(st2.moveSpeed,6*(1+t.rating("swift",6)));
  approx(st2.resist,t.rating("resist",12));
  for(const m of s.mobs)if(["mana","focus","keen","dodge","guard","resist","swift"].includes(m.site.loot))
    assert.equal(g.reward(m).qty,Math.round(g.reward(m).qty*100)/100,m.site.id);
});
test("实际受击先判闪避、再判格挡，抗性与障壁独立相乘且只在结尾取整",()=>{
  const {trial,random}=world(),g=trial(),s=g.state,p=s.player;
  Object.assign(s.bag,{guard:8,dodge:8,resist:12});p.barrierTime=6;
  for(const k of ["stopBasic","stopRegen"])g.gm.setFlag(k,true);
  function shot(r){
    const hp=p.hp;p.inv=0;random.random=()=>r.shift()??.95;
    s.shots.push({x:p.x,z:p.z,dx:0,dz:0,life:1,power:41,volley:{}});
    g.step(1/60);return hp-p.hp;
  }
  const st=g.stats();
  assert.equal(shot([.001]),0);
  assert.ok(s.effects.some(e=>e.text==="闪避"));
  assert.equal(shot([.95,.001]),Math.round(41*.67*(1-st.resist)*(1-st.blockAmount)));
  assert.ok(s.lastIncoming.block);assert.ok(s.effects.some(e=>e.text?.includes("格挡")));
  assert.equal(shot([.95,.95]),Math.round(41*.67*(1-st.resist)));
  assert.equal(s.lastIncoming.block,false);
});
test("卡片升到 10 级为一级的三倍，觉醒仍需对应等级、实战次数和脱战",()=>{
  const w=world(),g=w.trial(),s=g.state,m=station(g);
  assert.equal(g.upgradeCard(0),false);
  g.gm.grantMaterials();
  assert.equal(g.upgradeCard(2),false);
  assert.ok(g.upgradeCard(0));
  assert.deepEqual([g.cardInfo(0).level,g.activeSkill(0).baseDamage,g.activeSkill(0).breakPower],[2,60.5,71.5]);
  const rec=s.cards.N01;
  stock(g,"fire","fire","fire");cast(g,0,{x:s.player.x,z:s.player.z+11});advance(g,.36);
  assert.equal(rec.casts.return,0);
  assert.ok(g.begin(0)===false);
  m.site.resource=false;
  for(let j=0;j<8;j++){
    stock(g,"fire","fire","fire");cast(g,0,m);advance(g,.41);
    assert.equal(rec.casts.return,j+1);assert.equal(rec.lit.return,false);
  }
  assert.equal(rec.casts.exploit,0);assert.equal(rec.casts.sunder,0);
  assert.ok(g.inCombat());assert.equal(s.awakenings.length,0);
  m.aggressive=false;advance(g,5.35);assert.equal(rec.lit.return,false);
  advance(g,.8);assert.equal(rec.lit.return,true);assert.equal(s.awakenings.length,1);
  stock(g,"fire","fire","fire");cast(g,0,m);assert.deepEqual(json(s.orbs),["fire"]);
  for(const percent of [120,130,150,170,190,220,260,300]){
    const next=g.upgradePreview(0).next;
    assert.ok(g.upgradeCard(0));
    assert.equal(next.attack,55*percent/100);assert.equal(g.activeSkill(0).baseDamage,next.attack);
    assert.equal(g.activeSkill(0).breakPower,65*percent/100);
  }
  assert.equal(s.materials.scroll,5);assert.equal(s.materials.fire,41);
  assert.equal(g.upgradeCard(0),false);assert.equal(g.cardInfo(0).level,10);assert.equal(s.materials.scroll,5);
  assert.equal(g.upgradePreview(0),null);
});
test("多段命中只计一次，取消或免耗不计入觉醒，持久进度跟随卡片 ID",()=>{
  const w=world({hero:"ric",kit:"full"}),g=w.play(),s=g.state,m=mob(g,"alley"),p=s.player;
  const i=w.Rift.index("R03"),sk=w.Rift.skills[i],k=sk.extras[0].id;
  s.materials.scroll=6;s.materials.fire=6;assert.ok(g.upgradeCard(i));
  near(p,m,2);p.shotCd=100;p.inv=99;m.hp=m.maxHp=1e6;
  stock(g,...sk.cost);assert.ok(g.begin(i));s.aim=null;
  assert.equal(s.cards.R03.casts[k],0);cast(g,i,m);advance(g,2.5);
  assert.ok(m.hp<1e6-15);assert.equal(s.cards.R03.casts[k],1);
  g.save();const follow=w.play();assert.equal(follow.state.cards.R03.casts[k],1);
  assert.equal(follow.cardInfo(i).level,2);assert.equal(follow.state.materials.fire,5);
  const t=w.trial(),dummy=station(t,"alley");tagged(t,"R03");
  t.gm.unlockCards();
  t.gm.setFlag("freeCast",true);t.state.dangerUntil=10;cast(t,i,dummy);
  advance(t,2.6);assert.equal(t.state.cards.R03.casts[k],0);
});

test("五类额外技能仅强化自身，弱点和击溃各自判定，额外暴击依然受总上限约束",()=>{
  const {trial,Rift}=world(),g=trial(),s=g.state;
  const a=tagged(g,"N01"),b=tagged(g,"N02");
  const one=g.activeSkill(0),two=g.activeSkill(2),unchanged=g.activeSkill(3);
  Object.assign(a.lit,{return:true,exploit:true,sunder:true});
  Object.assign(b.lit,{quick:true,weakBreak:true});
  const fire=g.activeSkill(0),wind=g.activeSkill(2);
  assert.deepEqual(g.activeSkill(3),unchanged);
  approx(Rift.critChance(g.stats(),fire),.19);
  approx(Rift.critChance({...g.stats(),critRate:.9},fire),g.stats().critCap);
  approx(g.preview(fire).raw,g.preview(one).raw);
  approx(g.preview(fire,{broken:true}).raw,1.3*g.preview(one,{broken:true}).raw);
  approx(wind.recovery,two.recovery*.5);
  approx(g.preview(wind,{target:"earth"}).poise,1.3*g.preview(two,{target:"earth"}).poise);
  approx(g.preview(wind,{target:"wind"}).poise,g.preview(two,{target:"wind"}).poise);
  const m=station(g);
  g.gm.unlockCards();stock(g,"wind","wind","wind");cast(g,2,m);
  approx(s.player.shotCd,wind.recovery);
});
test("虹珠通用扣费优先保留万能珠，20% 回响只按实际消耗返还，卸下立即失效",()=>{
  const {trial,random}=world(),g=trial(),m=station(g);
  g.gm.unlockCards();random.random=()=>.2;
  stock(g,"prism","fire","fire","wind");cast(g,5,m);assert.deepEqual(json(g.state.orbs),["prism"]);
  stock(g,"prism","fire");assert.deepEqual(json(g.missingOrbs(5)),["wind"]);assert.equal(g.begin(5),false);
  stock(g,"prism","fire","wind");assert.ok(g.canCast(5));cast(g,5,m);
  assert.deepEqual(json(g.state.orbs),[]);
  random.random=()=>.1999;stock(g,"fire","fire","fire");cast(g,0,m);
  assert.deepEqual(json(g.state.orbs),["prism","prism","prism"]);
  g.gm.setFlag("freeCast",true);cast(g,0,m);assert.equal(g.state.orbs.length,3);g.gm.setFlag("freeCast",false);
  assert.ok(g.unequip(g.state.deck.indexOf(5)));
  stock(g,"prism","prism","prism");cast(g,0,m);assert.equal(g.state.orbs.length,0);
  for(const c of ["prism","wind","earth","fire","prism","fire"])g.gm.addOrb(c);
  assert.deepEqual(Array.from(g.orbSlots(),i=>g.state.orbs[i]),["fire","fire","wind","earth","prism","prism"]);
});
test("开局、离营与进区补足战备充能，空槽才补，不触发满槽挤出",()=>{
  const w=world(),g=w.play(),s=g.state;
  assert.deepEqual(json(s.orbs),["fire","fire"]);const a=w.Coast.warps.port;
  stock(g);s.manual={x:0,z:-1};advance(g,1.1);
  assert.deepEqual(json(s.orbs),["fire","fire"]);
  s.manual={x:0,z:0};assert.ok(g.warpToZone("port"));assert.equal(s.orbs.length,2);
  stock(g,...Array(10).fill("wind"));assert.ok(g.warpToZone("port"));
  assert.deepEqual(json(s.orbs),Array(10).fill("wind"));
  assert.equal(s.player.x,a[0]);
});
test("纯元素卡首槽显式配置同色牵引，本源崩碎改为暗珠牵引，离营不再发火珠",()=>{
  const w=world({hero:"ric"}),g=w.play(),s=g.state;
  for(const row of Object.values(w.ctx.GrandeData.skills)){
    assert.ok(!row.elements.includes("+"));
    if(new Set(row.cost.split("+")).size>1)continue;
    assert.deepEqual([row.passive,row.color,row.amount],["draw",row.elements,50],row.id);
  }
  const index=w.Rift.index("R06");
  s.unlockedSkills[index]=true;s.slots=2;
  assert.ok(g.equip(index,1));
  const card=g.cardInfo(index);
  assert.deepEqual([card.passive.id,card.passive.color,card.passive.amount],["draw","dark",50]);
  assert.deepEqual([card.attack,card.breakPower,g.activeSkill(index).radius],[240,80,8]);
  assert.equal(g.upgradePreview(index).next.attack,264);
  assert.deepEqual(json(g.orbOdds()),[{color:"dark",chance:.5},{color:"light",chance:.25},{color:"fire",chance:.25}]);
  assert.ok(g.warpToZone("guild"));
  assert.deepEqual([...s.orbs],["dark","dark"]);
});
test("首槽元素牵引按当前出战卡独立随机，换卡即时生效，同色能连续出现",()=>{
  const w=world(),g=w.trial({orbChance:100}),s=g.state;
  const m=mob(g,"harvest-0");near(s.player,m,2);m.hp=m.maxHp=1e7;g.gm.setFlag("freezeFoes",true);
  s.unlockedSkills[2]=true;s.slots=2;assert.ok(g.equip(2,1));
  const draws=n=>{
    const stock={fire:0,wind:0};
    for(let j=0;j<n;j++){
      if(s.orbs.length===s.orbCapacity)g.gm.emptyOrbs();
      const before=s.orbSerial;s.player.shotCd=0;advance(g,.4);
      assert.equal(s.orbSerial,before+1);stock[s.orbs.at(-1)]++;
    }
    return stock;
  };
  const odds=()=>Object.fromEntries(g.orbOdds().map(v=>[v.color,v.chance]));
  assert.deepEqual(odds(),{fire:.5,wind:.5});
  w.random.random=()=>.55;
  assert.deepEqual(draws(10),{fire:0,wind:10});
  assert.ok(g.unequip(1));assert.deepEqual(odds(),{fire:.6,wind:.4});
  assert.deepEqual(draws(10),{fire:10,wind:0});
  assert.ok(g.equip(2,0));assert.deepEqual(odds(),{fire:.4,wind:.6});
  assert.deepEqual(draws(10),{fire:0,wind:10});
});
test("击溃只触发已装备的涌珠被动，抽取两颗普通珠，维持 BREAK 不重复触发",()=>{
  const {trial}=world(),g=trial({orbChance:0}),m=station(g),s=g.state;
  g.gm.unlockCards();g.gm.emptyOrbs();g.gm.setFlag("stopBasic",false);
  m.st=m.red=1;m.heat=6;
  advance(g,.55);assert.ok(m.broken>0);assert.equal(s.orbs.length,2);assert.ok(!s.orbs.includes("prism"));
  const serial=s.orbSerial;
  advance(g,1.15);assert.equal(s.orbSerial,serial);assert.equal(s.orbs.length,2);
});
for(const hero of ["knibbs","ric"]){
  test(hero+" 五座信标均可步行点亮、精确传送，战斗中不允许折跃",()=>{
    const w=world({hero}),g=w.play(),s=g.state,p=s.player,c=w.Coast;
    const beacons=c.waypoints.filter(a=>a.home===w.Grande.home);
    assert.equal(beacons.length,5);
    for(const a of beacons){
      assert.ok(c.walkable(a.x,a.z,true));
      assert.equal(g.teleport(a.id),false);
      near(p,a,4.51);p.shotCd=20;advance(g,1/60);assert.ok(!s.beacons[a.id],a.id);
      near(p,a,4.49);advance(g,1/60);assert.ok(s.beacons[a.id]);
    }
    const again=w.play(),u=again.state;
    assert.deepEqual(Object.keys(u.beacons),Array.from(beacons,a=>a.id));
    for(const a of beacons.slice().reverse()){
      u.dangerUntil=u.time+.1;assert.equal(again.teleport(a.id),false);u.dangerUntil=0;
      const opponent=mob(again,hero==="ric"?"alley":"dock-stag");
      opponent.aggressive=true;assert.equal(again.teleport(a.id),false);opponent.aggressive=false;
      assert.ok(again.teleport(a.id));assert.equal(again.teleport(a.id),false);assert.equal(again.roll({x:1,z:0}),false);
      const start=[u.player.x,u.player.z];
      advance(again,20/60);assert.deepEqual([u.player.x,u.player.z],start);
      assert.ok(u.travel);advance(again,1/60);assert.equal(u.travel,null);
      assert.ok(c.walkable(u.player.x,u.player.z,true));assert.ok(Math.hypot(u.player.x-a.x,u.player.z-a.z)<1.7);
    }
  });
}
test("充能冷却、退游时间、午夜与 GM 重置各自生效，库存和地面实体不重复结算",()=>{
  const w=world(),g=w.play(),s=g.state;
  const id="harvest-0",a=mob(g,id);
  function chop(g){
    const m=mob(g,id);
    near(g.state.player,m,2);m.hp=1;g.state.player.shotCd=0;
    advance(g,1.4);assert.ok(m.dead);g.save();
  }
  w.clock.now=new Date(2026,11,16,20).getTime();
  chop(g);assert.equal(a.remaining,1);assert.equal(s.bag.salt,1);
  w.clock.now+=297000;assert.ok(mob(w.play(),id).dead);
  w.clock.now+=5000;
  const again=w.play(),b=mob(again,id);assert.equal(b.remaining,1);assert.ok(!b.dead);
  chop(again);assert.equal(b.remaining,0);assert.equal(again.state.bag.salt,2);
  w.clock.now=new Date(2026,11,16,23,59,59).getTime();const late=w.play();
  assert.ok(mob(late,id).dead);assert.equal(mob(late,id).remaining,0);advance(late,.1);
  w.clock.now+=1000;advance(late,1.1);
  assert.equal(mob(late,id).remaining,2);assert.ok(!mob(late,id).dead);
  assert.equal(late.state.bag.salt,2);assert.equal(late.state.defeated[id],2);
  const gm=w.trial();gm.gm.encounter("west-pack","defeat");
  assert.equal(mob(gm,"west-pack").remaining,1);assert.equal(gm.state.drops.length,3);
  gm.gm.resetDay();assert.equal(mob(gm,"west-pack").remaining,2);
  assert.equal(gm.state.drops.length,3);assert.equal(mob(gm,"west-pack").dead,false);
  assert.equal(w.play().state.defeated["west-pack"],0);
});

for(const hero of ["knibbs","ric"]){
  test(hero+" 未拾取的核心与锻材可跨日存档，共鸣仅一次且无副武器掉落",()=>{
    const w=world({hero}),g=w.play(),s=g.state,slot=w.Grande.primary;
    const id=hero==="ric"?"market":"east-pack",card=hero==="ric"?"alley":id;
    const go=site=>{
      const m=mob(g,site);near(s.player,m,2);m.hp=1;s.player.shotCd=0;
      advance(g,.52);assert.ok(m.dead,site);assert.ok(!s.materials.scroll);
      const dropped=s.drops.filter(d=>d.source===site);
      assert.equal(dropped.length,3);
      const preview=w.GrandeProgression.materialDrops(m.site,w.Rift,w.Grande.tables.formulas);
      assert.deepEqual(json(dropped.map(d=>[d.kind,d.items])),json(preview));
      const [x,z]=w.Coast.warps[g.zone()];s.player.x=x;s.player.z=z;
      advance(g,1);
    };
    go(id);if(id!==card)go(card);g.save();
    const index=mob(g,card).site.unlockSkill,qty=s.drops.length;
    assert.equal(g.cardInfo(index).canResonate,false);assert.ok(g.ownsWeapon(slot));
    assert.equal(g.cardInfo(index).known,false);assert.equal(s.materials.alloy,0);
    w.clock.now+=86400000;
    const b=w.play(),u=b.state;
    assert.equal(u.drops.length,qty);assert.equal(mob(b,id).remaining,2);
    for(const d of [...u.drops]){near(u.player,d);advance(b,.71);}
    assert.equal(u.drops.length,0);assert.equal(b.cardInfo(index).known,false);assert.ok(b.cardInfo(index).canResonate);
    assert.equal(u.materials.alloy,qty/3*2);assert.equal(u.materials.scroll,qty/3*4);
    assert.equal(b.craftWeapon,undefined);
    b.save();const c=w.play();assert.ok(c.cardInfo(index).canResonate);
    assert.ok(c.resonate(index));assert.equal(c.resonate(index),false);
    assert.ok(c.state.deck.includes(index));
    assert.deepEqual(Object.keys(c.state.forge),[c.gearInfo(slot).id]);
    assert.ok(!("eastSteel" in c.state.materials)&&!("marketSeal" in c.state.materials));
    assert.equal(c.state.weapon,slot);c.save();
    const follow=w.play();assert.ok(follow.ownsWeapon(slot));assert.equal(follow.state.weapon,slot);
    assert.equal(follow.state.drops.length,0);assert.equal(follow.cardInfo(index).known,true);
    assert.equal(follow.cardInfo(index).canResonate,false);assert.equal(follow.state.materials.scroll,qty/3*4);
  });
  test(hero+" 唯一武器三类星级与专属改造均有实际作用，封顶和非法请求均不扣材料",()=>{
    const w=world({hero,kit:"dual"}),g=w.play(),s=g.state;
    s.materials.alloy=500;
    const slot=w.Grande.primary,other=hero==="ric"?"spear":"blade";
    assert.equal(g.modifyWeapon(other),false);
    assert.equal(g.gearInfo(other),null);
    assert.equal(s.materials.alloy,500);
    {
      const gear=g.gearInfo(slot);assert.equal(gear.traits.length,4);
      assert.equal(g.modifyWeapon(slot,"crit"),false);
      assert.equal(s.materials.alloy,500);
      const old=g.stats();
      const rolls=Object.values(gear.stars).reduce((n,[start,max])=>n+max-start,0)+
        gear.traits.reduce((n,t)=>n+1+Math.ceil((t.max-t.activation)/t.step),0);
      for(let i=0;i<rolls;i++){
        const before={...s.forge[gear.id]},pool=g.gearInfo(slot).modify.pool;
        const hit=g.modifyWeapon(slot);
        assert.ok(hit&&pool.includes(hit.key)&&hit.previous<hit.value);
        before[hit.key]++;
        assert.deepEqual(json(s.forge[gear.id]),before);
        assert.equal(s.materials.alloy,500-(i+1)*gear.modify.costs[0].need);
      }
      const full=g.gearInfo(slot);
      assert.ok(Object.values(full.stars).every(([v,max])=>v===max));
      assert.ok(full.traits.every(t=>t.active&&t.value===t.max));
      assert.equal(full.modify.pool.length,0);
      const left=s.materials.alloy;assert.equal(g.modifyWeapon(slot),false);
      assert.equal(left,s.materials.alloy);
      const after=g.stats();
      assert.ok(after.attackInterval<old.attackInterval);assert.ok(after.defense>old.defense);assert.ok(after.critRate>old.critRate);
      const related={poise:"poiseEff",magic:"skillMult",weakDamage:"weakMult",orbs:"orbChance",critDamage:"critMult",breakDamage:"breakMult"};
      for(const t of gear.traits){
        if(t.id==="recovery")assert.ok(g.activeSkill(w.Rift.starter).recovery<w.Rift.skills[w.Rift.starter].recovery);
        else assert.ok(after[related[t.id]]>old[related[t.id]],slot+" "+t.id);
      }
      assert.equal(g.gearInfo(slot).modify.ready,false);
    }
    g.save();const again=w.play();
    assert.equal(again.state.materials.alloy,s.materials.alloy);
    assert.deepEqual(json(again.state.forge),json(s.forge));
  });
}
test("存档只有各自的主武器，不把击杀记录当成已拾取或跨角色养成",()=>{
  const w=world(),slot=w.Grande.slotKey("knibbs"),g=w.play();
  g.state.defeated["east-pack"]=1;g.state.bag.salt=7;g.save();
  const v=JSON.parse(w.storage[slot]);assert.equal(v.version,9);
  assert.deepEqual(Object.keys(v.forge),["NW1"]);assert.equal(v.forged,undefined);
  const ric=world({hero:"ric",storage:w.storage}).play();
  assert.ok(!ric.ownsWeapon("spear"));assert.equal(ric.state.bag.salt,0);
  assert.deepEqual(Object.keys(ric.state.forge),["RW1"]);
  const next=w.play();assert.equal(next.state.weapon,"wand");assert.equal(next.state.bag.salt,7);
  assert.equal(next.ownsWeapon("blade"),false);assert.equal(next.cardInfo(3).known,false);
});

test("尼布斯新档沿南湾、双湾、北崖和风车高坡实走，拾取共鸣、回营锻造、五座信标可用",()=>{
  const w=world({seed:83});
  vm.runInContext("CoastArt.landscape(true)",w.ctx);
  const g=w.play(),s=g.state,p=s.player;
  assert.equal(g.gm,null);
  assert.equal(g.ownsWeapon("blade"),false);
  const dist=a=>Math.hypot(a.x-p.x,a.z-p.z);
  const wait=t=>{s.manual={x:0,z:0};advance(g,t);};
  let next=0;
  const approach=(name,a,until,stop=Math.min(g.stats().range*.85,3.6))=>{
    const seconds=name==="chime"?135:90;
    for(let j=0;!until()&&j<seconds*60&&!s.deaths;j++){
      const d=dist(a),dx=a.x-p.x,dz=a.z-p.z;
      s.manual=d>stop?{x:dx/d,z:dz/d}:{x:0,z:0};
      const enemy=g.target(g.stats().range);
      if(enemy&&!enemy.site.resource){
        if(a===enemy&&(enemy.site.isBoss||enemy.site.formation==="retinue"&&!enemy.site.ranged)){
          const sign=(enemy.action?.pending&&d<4.15)||d<3.4?-1:d>3.85?1:0;
          s.manual={x:sign*dx/d,z:sign*dz/d};
        }
        if(!p.rollCd&&!p.roll){
          const swing=enemy.action;
          const strike=swing?.pending&&!enemy.site.ranged&&swing.at+swing.duration-s.time<.115;
          const area=enemy.warn&&enemy.windup<.15;
          const risk=s.shots.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<2.5);
          if(strike||area||risk){
            const x=enemy.x-p.x,z=enemy.z-p.z;
            g.roll(area&&dist(enemy)>3.1?{x:-z,z:x}:{x,z});
          }
        }
        if(next<s.time&&!p.roll&&p.shotCd>.35&&!p.swing?.pending){
          for(const i of [3,2,0]){
            const sk=g.activeSkill(i);
            if(i===3&&(enemy.broken||p.barrierTime>0||dist(enemy)>3.5&&p.hp>g.stats().maxHp*.75))continue;
            // Cash in the red segment. Save spare orbs for the opening.
            if(i!==3&&!enemy.broken&&enemy.red>Math.min(15,enemy.st*.5))continue;
            if(sk.range&&dist(enemy)>sk.range)continue;
            if(g.begin(i)){g.cast(enemy.x,enemy.z);next=s.time+.54;break;}
          }
        }
      }
      g.step(1/60);
    }
    s.manual={x:0,z:0};
    assert.equal(s.deaths,0,name);
    assert.ok(until(),name+" "+[p.x,p.z]);
  };
  function hunt(id){
    const m=mob(g,id);
    if(p.hp<g.stats().maxHp*.5){
      wait(1);
      if(!g.inCombat())wait(Math.min(40,(g.stats().maxHp-p.hp)/g.stats().regen));
    }
    for(const member of m.group||[m])approach(id,member,()=>member.dead);
    assert.ok(s.defeated[id],id);
    if(!m.site.leader&&!m.site.isBoss&&!m.site.elite)return;
    const drops=()=>s.drops.filter(d=>d.source===id&&d.kind);
    assert.ok(drops().length,id);
    while(drops().length){
      const a=drops()[0];approach(a.kind,a,()=>!drops().includes(a),1.35);
    }
    if(m.site.unlockSkill!=null)assert.ok(g.resonate(m.site.unlockSkill),id);
    for(const i of [0,2,3])while(g.upgradeCard(i))assert.ok(g.cardInfo(i).level<=10);
  }
  function route(...stops){
    for(const id of stops){
      if(Array.isArray(id)){
        const a={x:-158+id[0],z:242+id[1]};approach(String(id),a,()=>dist(a)<.45,.26);
      }else if(id.startsWith(":")){
        const a=w.Coast.waypoints.find(a=>a.id===id.slice(1));
        approach(id,a,()=>s.beacons[a.id],1);
      }else if(id.startsWith(">")){
        for(let j=0;j<500&&!g.canTeleport(id.slice(1));j++)g.step(1/60);
        assert.ok(g.teleport(id.slice(1)),id);
        wait(1);
        if(id===">quay"){
          const [x,z]=w.Coast.warps.port,home={x,z};
          approach("回营",home,()=>dist(home)<1.1,.7);
          wait(7);
        }
      }else hunt(id);
    }
  }
  // Every stop is reached by input or an activated beacon. No invulnerability,
  // encounter resets, edited cooldowns, free casts or granted materials.
  route("harvest-0","harvest-3","harvest-4",[46,93],"dock-stag","harvest-1",[29,107],[24,106],[15,104],[6,99],"dock-salt","harvest-2","harvest-5","harvest-6","west-line-0","west-line-1","west-line-2","harvest-7",[-118,61],[-104,53],"west-pack",":west",">quay",
    [24,107],"harvest-9","harvest-10","vein-edge","harvest-11",[94,44],":east",[114,45],"vein-coast",[118,49],"harvest-12",[122,51],[136,42],[144,31],"east-pack",">quay",[12,106]);
  assert.equal(g.ownsWeapon("blade"),false);
  const roll=g.modifyWeapon("wand");assert.ok(roll);
  assert.equal(g.state.weapon,"wand");
  route([16,104],[16,89],"vein-cantor","sand-pack","harvest-13","harbor-bellcrab","harvest-14","north-snail",[17,-60],"cliff-otter",
    [22,-74],[4,-74],[22,-77],[10,-77],"harvest-16","cliff-scout","cliff-gate",":outpost",">quay",[16,104]);
  // One short repeat of the starter loop before the final approach.
  route("harvest-0","harvest-3","harvest-4",[46,93],"dock-stag","harvest-1",[29,107],[24,106],[15,104],[6,99],"dock-salt","harvest-2","harvest-5",">quay");
  wait(5);
  // Spend the windmill materials and pick up another round of west-bay supplies before the boss.
  route(">west","vein-lily","west-stag","cliff-ridge",":wind","vein-mill","cliff-sail",[-85,-79],"cliff-mill",">quay",
    [6,99],[-6,94],"harvest-6","west-line-0","west-line-1","west-line-2",">quay",">outpost","vein-crag","chime");
  assert.deepEqual(json(s.deck),[0,2,3,5]);
  assert.ok(g.canTravel("guild"));
  for(const a of w.Coast.sites.filter(a=>/^(harvest-[0-6]|dock-salt|dock-stag|west-line-\d)$/.test(a.id)))assert.ok(s.defeated[a.id]>=2,a.id);
  assert.equal(Object.keys(s.beacons).length,5);
  assert.ok(g.cardInfo(2).level>=2&&g.cardInfo(3).level>=2);
  assert.ok(s.bag.salt&&s.bag.bud&&s.bag.mana&&s.bag.focus);
  assert.equal(w.play().state.forge.NW1[roll.key],1);
});

test("随机强化只从未满的项目等分抽一次，拒绝点选、材料不足、离台与战斗中的请求",()=>{
  const w=world(),g=w.play(),s=g.state,slot=s.weapon;
  let draws=0,next=.5;
  w.random.random=()=>{draws++;return next;};
  near(s.player,w.Coast.forges[0]);
  assert.equal(g.modifyWeapon(slot),false);
  s.materials.alloy=50;
  assert.equal(g.modifyWeapon(slot,"weakDamage"),false);
  s.dangerUntil=s.time+2;assert.equal(g.modifyWeapon(slot),false);s.dangerUntil=0;
  s.player.x+=100;assert.equal(g.modifyWeapon(slot),false);
  near(s.player,w.Coast.forges[0]);
  s.fallenAt=0;assert.equal(g.modifyWeapon(slot),false);s.fallenAt=null;
  assert.equal(draws,0);assert.equal(s.materials.alloy,50);
  const keys=["crit","defense","speed","orbs","magic","weakDamage","critDamage"];
  for(const [i,key] of keys.entries()){
    assert.deepEqual(json(g.gearInfo(slot).modify.pool),keys);
    next=(i+.5)/keys.length;
    const hit=g.modifyWeapon(slot);
    assert.equal(hit.key,key);
    assert.equal(hit.activated,i>=3);
    assert.equal(draws,i+1);
  }
  next=0;
  while(g.gearInfo(slot).modify.pool.includes("crit"))assert.equal(g.modifyWeapon(slot).key,"crit");
  assert.equal(g.modifyWeapon(slot).key,"defense");
  assert.equal(s.materials.alloy,50-draws);
});
test("弱点首次强化 +20%，再中 +5%，实际属性和伤害随存档恢复，其他属性不跟着涨",()=>{
  const w=world(),g=w.play(),s=g.state,slot=s.weapon;
  near(s.player,w.Coast.forges[0]);s.materials.alloy=40;
  const info=q=>q.gearInfo(slot).traits.find(t=>t.id==="weakDamage");
  const spell={tags:["skill","fire"],elements:["fire"],baseDamage:100,breakPower:0};
  const damage=(q,target,broken=false)=>w.Rift.resolveDamage(q.stats(),spell,{target,broken}).damage;
  assert.equal(info(g).active,false);assert.equal(info(g).value,0);
  assert.equal(damage(g,"ice"),200);assert.equal(damage(g,"none"),100);
  w.random.random=()=>5.5/7;
  assert.deepEqual(json(g.modifyWeapon(slot)),{key:"weakDamage",previous:0,value:20,star:false,activated:true});
  assert.equal(damage(g,"ice"),220);
  const again=w.play();
  assert.equal(info(again).active,true);assert.equal(info(again).value,20);
  assert.equal(damage(again,"ice"),220);
  assert.deepEqual(json(again.modifyWeapon(slot)),{key:"weakDamage",previous:20,value:25,star:false,activated:false});
  assert.equal(damage(again,"ice"),225);assert.equal(damage(again,"none"),100);
  for(let i=2;i<37;i++)assert.equal(again.modifyWeapon(slot).key,"weakDamage");
  assert.equal(info(again).value,200);assert.equal(again.state.materials.alloy,3);
  assert.equal(damage(again,"ice"),400);assert.equal(damage(again,"ice",true),800);
  assert.equal(again.gearInfo(slot).modify.pool.includes("weakDamage"),false);
  assert.equal(w.play().state.forge.NW1.weakDamage,37);
});
test("武器表的首次激活、后续每次、封顶和光晶髓用量分别生效，老表零初值不会空抽",()=>{
  const w=world({edit:cfg=>Object.assign(cfg.weapons.NW1,
    {start3:22.5,step3:4,max3:28,cost:"light",costQty:2})});
  const C=w.CoastTables,d=w.ctx.GrandeData;
  const tools=patch=>{
    const rows=json(d.weapons);
    Object.assign(rows.NW1,patch);
    return C.compile({weapons:C.stringify("weapons",rows)},d);
  };
  assert.throws(()=>tools({start3:0}),/首次激活/);
  assert.throws(()=>tools({max3:10}),/首次激活/);
  assert.throws(()=>tools({step3:0}),/后续/);
  assert.throws(()=>tools({trait4:"weakDamage"}),/重复/);
  assert.equal(tools({max3:22.5,step3:0}).weapons.NW1.max3,22.5);
  const old=sources.weapons.replaceAll("首次激活","初始值").replaceAll("后续每次","每次增加")
    .replace("weakDamage,20,200,5","weakDamage,0,20,4");
  assert.equal(C.compile({weapons:old},d).weapons.NW1.start3,4);
  const g=w.play(),s=g.state,slot=s.weapon;
  near(s.player,w.Coast.forges[0]);s.materials.light=7;
  w.random.random=()=>5.5/7;
  for(const v of [22.5,26.5,28])assert.equal(g.modifyWeapon(slot).value,v);
  assert.ok(!g.gearInfo(slot).modify.pool.includes("weakDamage"));
  assert.equal(g.modifyWeapon(slot),false);
  assert.equal(w.play().state.materials.light,1);
});

test("F3 试打采用当前卡级、觉醒和武器改造，清空精华只改试打背包",()=>{
  const w=world(),g=w.play(),s=g.state;
  Object.assign(s.materials,{fire:8,alloy:4,scroll:20});s.bag.salt=6;
  near(s.player,w.Coast.forges[0]);
  assert.ok(g.modifyWeapon("wand"));
  assert.ok(g.upgradeCard(0));
  s.cards.N01.lit.return=true;g.save();
  const snapshot=JSON.stringify(w.storage);
  for(const emptyBag of [false,true]){
    const t=w.Expedition.create({trialProfile:w.CoastTuning.defaults(),previewState:s,emptyBag});
    assert.ok(t.gm.tryFormula({id:"dock-stag",weapon:"wand",broken:true,index:0,critical:"normal"}));
    assert.equal(t.state.bag.salt,emptyBag?0:6);
    assert.deepEqual(json(t.state.forge),json(g.state.forge));
    assert.equal(t.stats().attackInterval,g.stats().attackInterval);
    assert.equal(t.activeSkill(0).baseDamage,g.activeSkill(0).baseDamage);
    assert.equal(t.activeSkill(0).extra.return,1);
    assert.equal(t.state.materials.alloy,0);
    t.gm.grantMaterials();t.upgradeCard(0);
    assert.equal(t.cardInfo(0).level,3);
    assert.equal(g.cardInfo(0).level,2);
    assert.equal(JSON.stringify(w.storage),snapshot);
  }
});

test("星级调校、单段改多段与状态持续只需各改一处，F3 回写 CSV 并还原实战数值",()=>{
  const w=world(),lab=w.GrandeTablesLab,c=w.CoastTables,r=w.Rift;
  const params=r.tuning.read(),cfg=w.ctx.GrandeData;
  params.N01.stars=3;params.N01.hits=3;
  assert.throws(()=>r.tuning.configure(params),/间隔/);
  params.N01.interval=.12;params.N03.duration=3.2;
  assert.ok(r.tuning.configure(params));
  const g=w.trial();g.gm.unlockCards();
  assert.equal(g.cardInfo(0).stars,3);
  approx(r.critChance(g.stats(),g.activeSkill(0)),.34);
  const printed=lab.exported("skills"),latest=c.compile({skills:printed},cfg);
  assert.equal(latest.skills.N01.stars,3);assert.equal(latest.skills.N01.hits,3);
  assert.equal(latest.skills.N03.duration,0);assert.equal(latest.skills.N03.statusTime,3.2);
  const sheet=json(latest.formulas);sheet.skillCrit=4.2;
  const patch=lab.apply(c.compile({formulas:c.stringify("formulas",sheet)},latest));g.applyBalance(patch,true);
  approx(r.critChance(g.stats(),g.activeSkill(0)),.166);
  const m=station(g);stock(g,"earth","earth","earth");
  cast(g,3,m);approx(g.state.player.barrierTime,3.2);
  const rewritten=c.compile({skills:lab.exported("skills")},w.ctx.GrandeData);
  assert.equal(rewritten.skills.N01.stars,3);
  params.N01.stars=1.2;assert.throws(()=>r.tuning.configure(params),/暴击星/);
});

test("独立的场地时长不会吞掉最后一段，也不会在伤害段结束后多结算",()=>{
  for(const [hits,duration] of [[1,1.6],[3,.2]]){
    const w=world({hero:"ric",edit:tab=>Object.assign(tab.skills.R01,{hits,duration,pull:1,interval:.4})});
    const g=w.trial(),m=station(g,"alley"),s=g.state,sk=g.activeSkill(w.Rift.starter);
    const x=m.x;stock(g,"dark","dark","dark");w.random.random=()=>.99;
    cast(g,w.Rift.starter,{x:x+2,z:m.z});advance(g,.3);
    const damage=1e6-m.hp;
    assert.ok(damage>0);assert.ok(s.fields.length);
    advance(g,.72);
    assert.equal(1e6-m.hp,damage*hits);
    if(hits===1){assert.ok(m.x>x+.5);assert.equal(s.fields.length,1);}
    else assert.equal(s.fields.length,0);
    advance(g,1.8);assert.equal(s.fields.length,0);assert.equal(1e6-m.hp,damage*hits);
  }
});

test("信标、锻造台与三件战利品均有贴图、法线、有效索引及两档独立网格",()=>{
  const each=["beacon","forge","core","scroll","metal"],light={};
  for(const tier of ["Light","Full"]){
    const host={window:{}};
    vm.runInNewContext(read("coast/assets/waypoint/"+tier.toLowerCase()+".glb.js"),host);
    const raw=Buffer.from(host.window["Waypoint"+tier+"GLB"],"base64");
    assert.equal(raw.toString("ascii",0,4),"glTF");
    assert.equal(raw.readUInt32LE(4),2);assert.equal(raw.readUInt32LE(8),raw.length);
    const end=20+raw.readUInt32LE(12),doc=JSON.parse(raw.toString("utf8",20,end));
    const view=i=>{
      const range=doc.bufferViews[i],start=end+8+(range.byteOffset||0),to=start+range.byteLength;
      assert.ok(start>=end+8&&to<=raw.length);
      return raw.subarray(start,to);
    };
    for(const id of each){
      const node=doc.nodes.find(n=>n.name===id);
      assert.ok(node&&node.scale.every(n=>Number.isFinite(n)&&n>0),tier+" "+id);
      const primitive=doc.meshes[node.mesh].primitives[0];
      const [pos,norm,uv]=["POSITION","NORMAL","TEXCOORD_0"].map(k=>doc.accessors[primitive.attributes[k]]);
      assert.ok(pos.count>0&&pos.count===norm.count&&pos.count===uv.count,id);
      const indices=doc.accessors[primitive.indices];
      assert.equal(indices.count%3,0);assert.equal(indices.componentType,5123);
      const data=view(indices.bufferView);
      for(let j=0;j<indices.count;j++)assert.ok(data.readUInt16LE(j*2)<pos.count,id);
      if(tier==="Light")light[id]=indices.count;
      else assert.ok(indices.count>light[id],id);
      const tex=doc.materials[primitive.material].pbrMetallicRoughness.baseColorTexture;
      const texture=view(doc.images[doc.textures[tex.index].extensions.EXT_texture_webp.source].bufferView);
      assert.equal(texture.toString("ascii",8,12),"WEBP");
    }
  }
});


test("GM 资源与调校草稿只收整数，支持后期四位数的属性",()=>{
  const w=world(),p=w.CoastTuning.defaults();
  Object.assign(p.bag,{bud:123,salt:1000});
  const g=w.trial(p);
  assert.equal(g.state.bag.bud,123);
  approx(g.state.player.hp,g.stats().maxHp);
  approx(g.stats().baseAtk,1010);
  assert.ok(g.gm.setResource("bud",239));
  approx(g.state.player.hp,g.stats().maxHp);
  assert.ok(!g.gm.setResource("bud",.099));
  assert.ok(!g.gm.setResource("salt",Infinity));
  assert.ok(!g.gm.setResource("bud",-1));
  assert.equal(g.state.bag.bud,239);
  p.bag.bud=.1;
  assert.throws(()=>w.trial(p),/整数/);
  const a=w.play();a.state.bag.salt=137;a.save();
  assert.equal(w.play().state.bag.salt,137);
});

test("旧档整数补差包含已清点位和飞行中的分球，保存后不重复补发",()=>{
  const w=world(),key=w.Grande.storage+"save",a=w.play();
  a.save();
  const old=JSON.parse(w.storage[key]);
  delete old.wholeGrowth;
  old.bag={salt:1.37,dew:.07,bud:.1,keen:12.25,resist:3.11,guard:3.5};
  old.defeated={"sand-pack":1,"harvest-7":2};
  old.spent={"sand-pack":1,"harvest-7":1};
  old.pending=Array.from({length:3},()=>({source:"sand-pack",loot:"bud",qty:.1}));
  w.storage[key]=JSON.stringify(old);
  const g=w.play(),s=g.state;
  assert.equal(s.bag.salt,2*mob(g,"harvest-7").site.amount);
  assert.equal(s.bag.bud,mob(g,"sand-pack").site.amount);
  assert.equal(s.bag.dew,1);assert.equal(s.bag.keen,12);
  assert.equal(s.bag.resist,3);assert.equal(s.bag.guard,4);
  assert.equal(s.drops.length,0);assert.equal(mob(g,"sand-pack").used,1);
  g.save();const known=w.play();advance(known,1);
  assert.deepEqual(json(known.state.bag),json(s.bag));
  known.state.bag.salt=2;known.save();
  assert.equal(w.play().state.bag.salt,2);
});

test("稀疏地图只存已清点位，重读旧全量记录仍保留击杀、半耗和倒计时",()=>{
  const w=world(),g=w.play(),s=g.state,key=w.Grande.storage+"save";
  g.save();
  const data=JSON.parse(w.storage[key]);
  assert.equal(s.mobs.length,w.Coast.sites.reduce((n,a)=>n+(a.count||1),0));
  assert.ok(s.mobs.length>400&&s.mobs.length<700);
  assert.deepEqual(data.defeated,{});assert.deepEqual(data.spent,{});
  assert.ok(w.storage[key].length<6000);
  const id="harvest-0",start=mob(g,id);
  assert.ok(start.site.charges>1);
  data.defeated={...s.defeated,[id]:2};data.spent[id]=1;
  data.remaining={[id]:start.site.charges-1};data.respawn[id]=1.5;
  w.storage[key]=JSON.stringify(data);
  const a=w.play(),b=mob(a,id);
  assert.equal(b.remaining,start.site.charges-1);assert.ok(b.dead);assert.equal(a.state.defeated[id],2);
  a.save();
  const packed=JSON.parse(w.storage[key]);
  assert.deepEqual(packed.defeated,{[id]:2});
  assert.deepEqual(packed.spent,{[id]:1});
  approx(packed.respawn[id],1.5);
  w.clock.now+=2000;
  const fresh=w.play();assert.ok(!mob(fresh,id).dead);
  assert.equal(fresh.state.defeated[id],2);assert.equal(mob(fresh,id).remaining,b.remaining);
});

test("密集路线中近处资源不会截走追击怪的普攻，越出当前射程后照常采集",()=>{
  const w=world(),g=w.trial(),s=g.state,p=s.player;
  const a=mob(g,"dock-stag"),b=mob(g,"harvest-0"),c=mob(g,"dock-salt");
  s.mobs.splice(0,s.mobs.length,b,c,a);
  const range=g.stats().range;
  Object.assign(a,{x:p.x,z:p.z+range-.05});Object.assign(b,{x:p.x,z:p.z+.9});Object.assign(c,{x:p.x,z:p.z+2});
  assert.equal(g.target(),b);
  a.aggressive=true;assert.equal(g.target(),a);
  c.aggressive=true;assert.equal(g.target(),c);
  c.dead=true;assert.equal(g.target(),a);
  a.z=p.z+range+.15;assert.equal(g.target(),b);
});


test("精英刷新、材料数量可分别热调，旧 GM 表保留新字段，改刷点类型不影响已掉落物",()=>{
  const w=world(),g=w.trial(),lab=w.GrandeTablesLab,C=w.CoastTables,d=w.ctx.GrandeData;
  const id="cliff-mill",metal="cliff-cliff",a=mob(g,id),m=mob(g,metal),n=mob(g,"dock-stag");
  const b=w.CoastBalance;
  assert.equal(b.defaults()[b.siteKey(a.site)].eliteReward,"skill");
  assert.equal(b.defaults()[b.siteKey(m.site)].eliteReward,"metal");
  const old=b.expand({["site/"+id]:{loot:"salt",amount:100,power:13}});
  assert.equal(old["site/"+id].power,13);
  assert.equal(old["site/"+id].amount,undefined);
  const record=C.stringify("formulas",{...d.formulas,eliteDaily:4,eliteWait:2700,eliteMetal:3,eliteScroll:4});
  const next=C.compile({formulas:record},d);
  g.applyBalance(lab.apply(next),true);
  assert.deepEqual([a.remaining,a.site.recharge,n.remaining,n.site.recharge],[4,2700,3,300]);
  const oldCSV=sources.formulas.split(/\r?\n/).filter(x=>!/^(?:elite(?:Metal|Wait|Daily)|(?:plorant|north)(?:Gather|Normal)Wait),/.test(x)).join("\n");
  assert.equal(C.compile({formulas:oldCSV},next).formulas.eliteWait,2700);
  assert.throws(()=>C.compile({formulas:record.replace(/^eliteWait,.*$/m,"")},next));
  assert.ok(g.gm.encounter(id,"defeat"));assert.ok(g.gm.encounter(metal,"defeat"));
  const drop=k=>g.state.drops.find(d=>d.kind===k);
  assert.equal(a.site.materialSets,2);
  assert.equal(drop("scroll").items.scroll,8);
  assert.equal(drop("metal").items.alloy,3);
  assert.equal(a.remaining,3);
  approx(g.state.cooldowns[id]-g.state.time,2700);
  g.applyBalance(lab.apply(d),true);
  assert.equal(a.remaining,1);
  approx(g.state.cooldowns[id]-g.state.time,1200);
  assert.equal(drop("metal").items.alloy,3);
  assert.equal(g.reward(a).qty,0);
});
test("精英离线计时与每日上限分开结算，离线重进未拾取强化材料不会丢失或变成属性",()=>{
  const w=world(),g=w.play(),id="cliff-mill",a=mob(g,id);
  w.clock.now=new Date(2026,11,16,14).getTime();
  const kill=g=>{
    const m=mob(g,id);m.hp=1;near(g.state.player,m,2);
    g.state.player.shotCd=0;advance(g,.52);
    assert.ok(m.dead);assert.equal(g.reward(m).qty,0);
    assert.ok(g.state.drops.some(d=>d.source===id&&d.kind==="scroll"));
    assert.ok(g.state.drops.every(d=>d.source!==id||!!d.kind));
    g.save();
  };
  kill(g);assert.equal(a.remaining,1);
  w.clock.now+=1198e3;
  const waiting=w.play();assert.ok(mob(waiting,id).dead);
  assert.deepEqual(waiting.state.drops.filter(d=>d.source===id).map(d=>d.kind).sort().join(","),"core,scroll");
  w.clock.now+=3000;
  const back=w.play();assert.ok(!mob(back,id).dead);
  kill(back);assert.equal(mob(back,id).remaining,0);
  w.clock.now+=3600e3;assert.ok(mob(w.play(),id).dead);
  w.clock.now+=86400e3;
  const tomorrow=w.play();assert.equal(mob(tomorrow,id).remaining,2);assert.ok(!mob(tomorrow,id).dead);
  assert.equal(tomorrow.state.bag.guard,0);
});

test("百分比魔力从零起算，装备、拾取、改造只计一次，读档后不重复叠加",()=>{
  const w=world({kit:"dual"}),g=w.play(),s=g.state;
  const rate=()=>w.Rift.resolveDamage(g.stats(),{tags:["skill"],baseDamage:100,breakPower:30}).panel;
  const gun=g.gearInfo("wand");assert.equal(g.gearInfo("blade"),null);
  assert.equal(g.stats().baseMagic,0);
  approx(g.stats().magic,gun.magic/100);approx(rate(),100+gun.magic);
  approx(gun.attackRate,1);approx(gun.breakRate,.90);
  approx(g.stats().attackPower,10);approx(g.stats().effectiveBreakPower,21.6);
  assert.equal(g.switchWeapon("blade"),false);
  s.bag.mana=50;approx(g.stats().magic,.5+gun.magic/100);approx(rate(),150+gun.magic);
  assert.equal(g.gainLabel("mana",3),"魔力 +3%");
  Object.assign(s.bag,{salt:10,focus:5,bronze:2});
  approx(g.stats().attackPower,20);
  approx(g.stats().effectiveBreakPower,g.stats().baseBreak*.90*g.stats().poiseEff);
  const old=g.stats();g.gearInfo("wand");assert.equal(g.stats(),old);
  s.forge.NW1.magic=1;
  const activation=gun.traits.find(t=>t.id==="magic").activation;
  g.save();approx(w.play().stats().magic,.5+(gun.magic+activation)/100);
  approx(g.gearInfo("wand").magic,gun.magic+activation);
  approx(g.stats().attackPower,20);
  approx(g.stats().effectiveBreakPower,g.stats().baseBreak*.90*g.stats().poiseEff);
});
test("初始百分比不被成长转换率放大，旧公式表按单位转换且进出表不累乘",()=>{
  const w=world({kit:"dual"}),{CoastTables:C,GrandeTablesLab:lab,ctx}=w,D=ctx.GrandeData,g=w.play();
  const source=C.stringify("formulas",D.formulas);
  assert.match(source,/magicBase,初始魔力,0,%/);
  const legacy=source.replace(/magicBase,[^\r\n]+/,"magicBase,角色基础魔力,100,点");
  assert.equal(C.compile({formulas:legacy},D).formulas.magicBase,0);
  const imported=C.compile({formulas:legacy.replace("100,点\r\nmagicPerPoint","150,点\r\nmagicPerPoint")},D);
  assert.equal(imported.formulas.magicBase,50);
  assert.equal(C.compile({formulas:C.stringify("formulas",imported.formulas)},D).formulas.magicBase,50);
  const weapon=g.gearInfo("wand").magic/100,next=C.compile({formulas:C.stringify("formulas",{...D.formulas,magicBase:50,magicPerPoint:2})},D);
  g.applyBalance(lab.apply(next),true);approx(g.stats().magic,.5+weapon);
  g.state.bag.mana=6;approx(g.stats().magic,.62+weapon);
  assert.equal(g.gainLabel("mana",3),"魔力 +6%");
  approx(g.stats().skillMult,1.62+weapon);
});
