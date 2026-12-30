"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path"),fs=require("node:fs"),vm=require("node:vm");
const scripts=new Map();
function start(region,hero="knibbs",slots=new Map(),seed){
  const params=new URLSearchParams({run:"regional",hero});
  if(region)params.set("region",region);
  const c={URLSearchParams,location:{search:"?"+params},localStorage:{
    getItem:key=>slots.get(key)??null,setItem:(key,value)=>slots.set(key,value),removeItem:key=>slots.delete(key)
  }};
  if(seed!==undefined){
    c.Math=Object.create(Math);
    c.Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  c.window=c;c.document={write(){}};c.Image=class {};
  vm.createContext(c);
  for(const id of ["region-entry",region,"platform","config/tables-data","config/table-codec","grande","guild-kit","guild-frontier",
    "guild-guide","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs"),"prologue","story-view","table-lab"].filter(Boolean)){
    if(!scripts.has(id)){
      const p=path.resolve(__dirname,"../coast/"+id+".js");
      scripts.set(id,new vm.Script(fs.readFileSync(p,"utf8"),{filename:id+".js"}));
    }
    scripts.get(id).runInContext(c);
  }
  return vm.runInContext("({Coast,Grande,GrandeProgression,Expedition,CoastTuning,CoastTables,CoastBalance,GrandeTablesLab,GrandeData,Rift,Prologue,CoastStoryView,document})",c);
}

for(const [region,hero] of [["plorant","knibbs"],["north-ebisdo","knibbs"],["north-ebisdo","ric"]]){
  test(region+" / "+hero+" 热读四表，区域关底即时更新，保留阶段和生命比例，拒绝异区错误",()=>{
    const {Coast,Grande,Expedition,CoastTables:T,GrandeTablesLab:lab,GrandeData:source}=start(region,hero);
    const g=Expedition.create(),boss=g.state.mobs.find(m=>m.site.id===Grande.region.gate);
    const id=boss.site.monsterId||boss.site.id,ring=boss.site.ring;
    const edit=(key,values)=>{
      const rows=JSON.parse(JSON.stringify(source.monsters));
      Object.assign(rows[key],values);
      return T.compile({monsters:T.stringify("monsters",rows)},source);
    };
    const other=region==="plorant"?"ne-leviathan":"pl-giant";
    assert.throws(()=>lab.apply(edit(other,{element:"none"})),/配置元素/);
    assert.equal(Coast.bySite.get(boss.site.id).name,source.monsters[id].name);
    const all=Object.fromEntries(T.keys.map(k=>[k,lab.exported(k)]));
    assert.equal(Object.keys(all).length,4);
    assert.equal(T.compile(all,source).monsters[other].name,source.monsters[other].name);
    boss.hp=boss.maxHp*.5;boss.st=boss.maxSt*.75;boss.red=boss.maxSt*.125;
    const changes={hp:4800,poise:240,interval:2.32,element:"wind",name:"调校关底",ring:"4 临时试算"};
    g.applyBalance(lab.apply(edit(id,changes)),true);
    assert.deepEqual([boss.maxHp,boss.hp,boss.st,boss.red],[4800,2400,180,30]);
    assert.deepEqual([boss.site.interval,boss.site.name,boss.site.element,boss.site.ring,boss.site.ringLabel],
      [2.32,changes.name,"wind",ring,changes.ring]);
    g.applyBalance(lab.apply(source),true);
    assert.equal(lab.exported("monsters"),all.monsters);
    assert.equal(boss.site.name,source.monsters[id].name);
    assert.equal(boss.hp,boss.maxHp*.5);
  });
  test(region+" / "+hero+" 单武器无属性试打只作用于试打存档，复位恢复来源元素",()=>{
    const slots=new Map();
    const {Coast,Grande,Rift,Expedition,CoastTuning}=start(region,hero,slots);
    const run=Expedition.create(),trial=Expedition.create({trialProfile:CoastTuning.defaults(),previewState:run.state});
    const m=trial.state.mobs.find(a=>!a.site.resource&&!a.site.leader&&!a.site.isBoss&&!a.site.elite);
    const {id,element}=m.site;
    assert.deepEqual(Object.keys(trial.weapons),[Grande.primary]);
    for(const weapon of Object.keys(trial.weapons)){
      assert.ok(trial.gm.tryFormula({id,weapon,critical:"normal",index:Rift.starter,practiceElement:"none"}));
      assert.equal(m.site.element,"none");
      assert.equal(Coast.bySite.get(id).element,element);
      assert.equal(run.state.mobs.find(n=>n.site.id===id).site.element,element);
      trial.save();trial.gm.clearPractice();
      assert.equal(m.site.element,element);
    }
    assert.equal(slots.has(Grande.slotKey(Grande.hero)),false);
  });
}
test("正常进入、返回和换区域不会覆盖同名角色的其他进度",()=>{
  const slots=new Map(),routes=[["","knibbs"],["","ric"],["north-ebisdo","knibbs"],["north-ebisdo","ric"],["plorant","knibbs"]];
  routes.forEach(([region,hero],i)=>{
    const {Expedition}=start(region,hero,slots);
    const g=Expedition.create();g.state.bag.salt=i+125;g.save();
  });
  routes.forEach(([region,hero],i)=>{
    assert.equal(start(region,hero,slots).Expedition.create().state.bag.salt,i+125);
  });
});

test("同柜台两人同时可交谈，快捷键选最近，直接点名选本人",()=>{
  const {Expedition,Prologue,CoastStoryView,document}=start("north-ebisdo","ric");
  const g=Expedition.create(),s=g.state;
  const dom=new Map();
  const element=()=>({
    textContent:"",firstChild:{},lastChild:{},classList:{toggle(){},remove(){},add(){}},children:[],dataset:{},
    append(b){this.children.push(b);},replaceChildren(...els){this.children=els;},
    setAttribute(){},focus(){},click(){this.onclick?.();},querySelector:()=>({})
  });
  document.getElementById=k=>{if(!dom.has(k))dom.set(k,element());return dom.get(k);};
  document.createElement=element;
  const view={ground:()=>0,screenPoint:()=>({x:100,y:123})};
  const story=CoastStoryView.connect(g,view,()=>{});
  for(const z of Prologue.zones)s.story[z.id]=true;
  const [a,b]=Prologue.npcs;
  Object.assign(s.player,{x:a.x-1,z:a.z+1});s.running=true;story.update(true);
  assert.equal(dom.get("speak").textContent,"交谈 · "+a.name);
  const both=dom.get("play-hud").children;
  assert.equal(both.length,2);
  assert.ok(both.every(el=>!el.hidden));
  both[1].click();assert.equal(dom.get("speaker-name").textContent,b.name);
  for(let j=0;j<b.lines.length;j++)story.advance();
  assert.ok(!story.active);
  story.update(true);story.talk();assert.equal(dom.get("speaker-name").textContent,a.name);
});

test("主线只预取本地怪物，新区域沿用自己的模型，图鉴仍能显式取用两包",async()=>{
  for(const [region,ric,want] of [[undefined,false,["sea-hide.js"]],[undefined,true,["guild-hide.js"]],
      ["plorant",false,[]],["north-ebisdo",false,[]],["north-ebisdo",true,[]]]){
    const seen=[];
    const c={Grande:{ric,region:region?{id:region}:undefined},URL,document:{
      currentScript:{src:"file:///coast/fauna.js"},createElement:()=>({}),
      head:{append:s=>{seen.push(s.src.split("/").pop());s.onload();}}
    }};
    c.window=c;vm.createContext(c);
    for(const file of ["platform","fauna","denizens"]){
      vm.runInContext(fs.readFileSync(path.resolve(__dirname,"../coast/"+file+".js"),"utf8"),c);
    }
    assert.deepEqual(seen,want);
    await vm.runInContext("Promise.all([TideFauna.ready, GrandeFoes.ready])",c);
    assert.deepEqual(seen.sort(),["guild-hide.js","sea-hide.js"]);
  }
});

for(const [hero,hold] of [["knibbs",false],["knibbs",true],["ric",false]])test("北埃比斯度 · "+hero+(hold?" 留珠打击溃":" 见珠就放")+" 区域半池与四张六级卡，自带充能起手击败巡界主，拾取共鸣后可读档",()=>{
  const entries=new Map();
  const {Expedition,Grande,GrandeProgression,Rift,Coast}=start("north-ebisdo",hero,entries,97);
  const bag={},spent={},defeated={},learned=[Rift.skills[Rift.starter].id];
  let odd=0;
  for(const a of Coast.sites){
    if(a.leader)learned.push(Rift.skills[a.unlockSkill].id);
    if(a.isBoss)continue;
    defeated[a.id]=spent[a.id]=a.leader?1:Math.floor(a.charges/2)+(a.charges%2?odd++%2:0);
    if(!a.leader)bag[a.loot]=(bag[a.loot]||0)+a.amount*spent[a.id];
  }
  assert.equal(learned.length,4);
  entries.set(Grande.storage+"save",JSON.stringify({version:9,day:GrandeProgression.dayKey(),learned,bag,spent,defeated,weapon:Grande.primary}));
  const g=Expedition.create(),s=g.state,p=s.player,m=s.mobs.find(a=>a.site.isBoss);
  assert.equal(g.gm,null);assert.equal(s.weapon,Grande.primary);
  assert.equal(s.deck.length,4);assert.equal(s.orbs.length,2);
  assert.equal(p.hp,g.stats().maxHp);
  const prize=m.site.unlockSkill;
  assert.equal(g.cardInfo(prize).known,false);
  p.x=m.x;p.z=m.z+2.4;
  assert.ok(Coast.walkable(p.x,p.z));assert.equal(g.target()?.site.id,m.site.id);
  let casts=0,blocks=0,wasBroken=false,rolls=0;
  for(const i of s.deck)s.cards[Rift.skills[i].id].level=6;
  for(let k=0;k<165*30&&!m.dead&&!s.deaths;k++){
    const d=Math.hypot(p.x-m.x,p.z-m.z)||.001,dx=(p.x-m.x)/d,dz=(p.z-m.z)/d;
    if(!p.roll&&m.neCast?.crest&&!m.neCast.spent){
      const wave=m.neCast.crest;
      if((p.x-wave.x)*wave.dx+(p.z-wave.z)*wave.dz-wave.offset<3.9&&g.roll({x:-wave.dx,z:-wave.dz}))rolls++;
    }
    if(!p.roll&&((m.warn&&!m.warn.crest&&m.warn.label&&m.windup<=.07)||(m.heavyCd>.96&&!m.neCast&&!m.warn&&s.shots.some(o=>o.homing&&Math.hypot(p.x-o.x,p.z-o.z)<2.79)))){
      if(g.roll({x:-dx,z:-dz})){rolls++;}
    }
    // Hold a close line for the barrier. When spending immediately,
    // the revolver can also fire from outside the short melee radius.
    const close=hero==="ric"||hold;
    const sign=m.warn||m.neCast?.crest?0:close?(d>2.78?-1:0):d>3.85?-1:d<3.4?1:0;
    s.manual={x:sign*dx,z:sign*dz};
    if(!p.roll&&!p.swing?.pending&&k%3===0){
      for(const i of hold?[5,0,2,3]:s.deck){
        if(hold&&!m.broken&&m.red>Math.min(15,m.st*.5)&&s.orbs.length<8)continue;
        if(!g.canCast(i)||!g.begin(i))continue;
        if(g.cast(m.x,m.z))casts++;
        break;
      }
    }
    g.step(1/30);
    if(m.broken>0&&!wasBroken)blocks++;
    wasBroken=m.broken>0;
  }
  assert.equal(s.deaths,0);assert.equal(m.dead,true);
  assert.equal(blocks,hero==="knibbs"?(hold?11:10):5);
  assert.ok(s.time<(hero==="ric"?65:hold?145:160),"区域独立卡组完成");
  assert.ok(casts>2&&rolls>0);
  assert.equal(s.defeated[m.site.id],1);
  assert.equal(g.cardInfo(prize).canResonate,false);
  const drop=s.drops.find(d=>d.imprint===Rift.skills[prize].id);
  assert.ok(drop&&Coast.walkable(drop.x,drop.z));
  s.manual={x:0,z:0};p.roll=0;p.x=drop.x;p.z=drop.z;
  for(let k=0;k<36;k++)g.step(1/30);
  assert.ok(g.cardInfo(prize).canResonate);
  assert.ok(g.resonate(prize));
  assert.ok(g.equip(prize,0));
  const resumed=Expedition.create();
  assert.equal(resumed.state.slots,4);
  assert.equal(resumed.state.deck[0],prize);
  assert.equal(resumed.state.defeated[m.site.id],1);
  assert.equal(resumed.cardInfo(prize).known,true);
  assert.equal(resumed.cardInfo(prize).canResonate,false);
});
