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
  for(const k of ["platform","config/tables-data","config/table-codec","region-entry",region,"grande","guild-kit",
    "guild-frontier","guild-guide","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs")].filter(Boolean)){
    if(!scripts.has(k))scripts.set(k,new vm.Script(fs.readFileSync(path.join(root,"coast",k+".js"),"utf8"),{filename:k+".js"}));
    scripts.get(k).runInContext(c);
  }
  return {...vm.runInContext("({CoastArt,Coast,Grande,CoastBalance,CoastTuning,Expedition,Rift})",c),location,storage};
}
const maps=[
  ["knibbs","", [10,0,100],[49,145,540],[6800,225,65,163],"290/100/12 540/80/18 980/105/21 1450/140/29 2100/155/41 48000/410/174"],
  ["ric","", [15,12,125],[59,325,850],[16000,240,100,230],"340/55/16 740/92/24 1100/105/24 2150/155/38 3900/190/58 210000/690/310"],
  ["haart","plorant",[20,30,150],[70,339,1000],[34000,420,128,288],"550/64/21 1120/110/33 2300/155/52 3600/220/74 1250/90/30 2850/155/48 5900/250/78 630000/980/315"],
  ["knibbs","north-ebisdo",[32,60,210],[102,480,1130],[98000,640,215,484],"2100/140/58 3400/195/78 4700/236/91 6200/285/108 6500/255/90 11000/335/115 18500/440/150 1200000/1500/780"]
];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+" vs "+b);
for(const [hero,area,initial,recommended,gate,tiers] of maps)test((area||hero)+" · 编组、出生位置、分区数值与首轮整数成长",()=>{
  const {Coast,Grande,Expedition,CoastArt}=world(hero,area);
  if(!area)CoastArt.landscape(true);
  const g=Expedition.create(),s=g.state;
  const panel=()=>[g.stats().baseAtk,g.stats().baseMagic,g.stats().maxHp].map(v=>+v.toFixed(3));
  assert.deepEqual(panel(),initial);
  const sites=Coast.sites.filter(a=>a.home===Grande.home);
  const fight=sites.filter(a=>!a.resource),boss=fight.find(a=>a.isBoss);
  assert.deepEqual([boss.hp,boss.poise,boss.power,Math.round(boss.power*boss.heavyMult)],gate);
  const actual=new Set(fight.map(a=>[a.hp,a.poise,a.power].join("/")));
  for(const spec of tiers.split(" "))assert.ok(actual.has(spec),spec);
  for(const [type,part] of [["swarm",.40],["retinue",.35],["solo",.25]]){
    const group=fight.filter(a=>a.formation===type);
    assert.ok(Math.abs(group.length-fight.length*part)<1,type+" "+group.length);
    for(const a of group){
      const head=s.mobs.find(m=>m.site.id===a.id);
      const all=head.group||[head];
      assert.equal(all.length,a.count);
      assert.ok(type==="solo"?a.count===1:type==="swarm"?a.count>=4&&a.count<=6:[3,4].includes(a.count));
      for(const [i,m] of all.entries()){
        const ratio=type==="swarm"?.35:i?.3:1;
        close(m.site.hp,a.hp*(type==="swarm"?.25:i?.2:1));
        close(m.site.poise,a.poise*(type==="swarm"?1/a.count:i?.30/(a.count-1):1));
        assert.equal(m.maxHp,Math.round(m.site.hp));assert.equal(m.maxSt,Math.round(m.site.poise));
        close(m.site.power,a.power*ratio);
        if(!i)continue;
        assert.ok(Coast.walkable(m.x,m.z,true),a.id+" walkable");
        assert.ok(Math.hypot(m.x-head.x,m.z-head.z)<=5,a.id+" nearby");
        assert.ok(all.slice(0,i).every(q=>Math.hypot(m.x-q.x,m.z-q.z)>=2.5),a.id+" overlapping");
        if(type==="retinue")assert.ok(m.site.ranged);
      }
      if(type==="swarm")close(all.reduce((sum,m)=>sum+m.site.poise,0),a.poise);
      if(type==="retinue")close(all.slice(1).reduce((sum,m)=>sum+m.site.poise,0),a.poise*.30);
    }
  }
  for(const a of sites){
    const qty=g.reward({site:a}).qty;
    assert.equal(qty,a.amount);
    assert.ok(Number.isSafeInteger(qty)&&(a.elite?qty===0:qty>0||a.firstOnly),a.id);
    assert.equal(a.charges,a.resource||a.firstOnly||a.elite?2:a.formation==="solo"?3:4,a.id);
    assert.equal(a.recharge,a.firstOnly?1800:a.elite?1200:300,a.id);
    if(["pl-259","pl-262"].includes(a.id))assert.equal(qty,3);
    if(qty)assert.doesNotMatch(g.gainLabel(a.loot,qty),/\d\.\d/,a.id);
    s.bag[a.loot]+=qty;
  }
  assert.deepEqual(panel(),recommended);
  assert.equal(s.mobs.find(m=>m.site.id===boss.id).maxHp,gate[0]);
});

for(const scope of ["hero","world"])test("重置 "+scope+" · 清档范围、深链接、页面离开和配置隔离",()=>{
  const {Grande,location,storage,Expedition}=world("ric","north-ebisdo","&visit=ne-market&travel=1&detail=light&run=qa");
  const g=Expedition.create();
  const keys=Grande.saveKeys(true),keep=["astral-coast-aspect","astral-coast-detail","astral-grande-v7-ric-save",Grande.storage+"tuning"];
  for(const k of [...keys,...keep])storage.set(k,"{}");
  assert.equal(g.resetSave("unknown"),false);
  const original=g.stats().weapon.range;
  assert.ok(g.resetSave(scope));g.save();
  for(const k of keys)assert.equal(storage.has(k),scope==="hero"&&!k.endsWith("-ric-save"),k);
  for(const k of keep)assert.equal(storage.get(k),"{}");
  const next=location.next.searchParams;
  assert.equal(next.get("hero"),scope==="hero"?"ric":null);
  for(const k of ["visit","travel","region"])assert.ok(!next.has(k));
  assert.equal(next.get("detail"),"light");assert.equal(next.get("run"),"qa");
  assert.equal(g.stats().weapon.range,original);
});
test("跨区只继承同一角色的成长，保留出生章属性和各区独立进度",()=>{
  const storage=new Map(),first=world("ric","","",storage).Expedition.create();
  Object.assign(first.state.bag,{salt:17,mana:61,bud:23});first.state.defeated.rift=1;
  first.save(true);
  for(const region of ["plorant","north-ebisdo"]){
    const {Grande,Expedition}=world("ric",region,"&travel=1",storage);
    const g=Expedition.create();assert.equal(Grande.hero,"ric");
    assert.equal(g.stats().baseAtk,32);assert.equal(g.stats().baseMagic,73);assert.equal(g.stats().maxHp,240);
    assert.ok(!g.state.defeated.rift);
  }
  assert.equal(world("haart","plorant","",storage).Expedition.create().state.bag.salt,0);
});

function arena(hero,id,range,region=""){
  const ctx=world(hero,region,"&kit=full"),{Expedition,Coast,Rift}=ctx;
  const g=Expedition.create(),s=g.state,m=s.mobs.find(b=>b.site.id===id),p=s.player;
  assert.ok(m,id);
  s.mobs.splice(0,s.mobs.length,...(m.group||[m]));
  for(let i=0;i<32;i++){
    const angle=i*Math.PI/16;
    p.x=m.x+Math.sin(angle)*range;p.z=m.z+Math.cos(angle)*range;
    if(Coast.walkable(p.x,p.z,true)&&g.target(range+.05))break;
  }
  const step=n=>{for(let k=0;k<n;k++)g.step(1/60);};
  const until=f=>{for(let j=0;j<300&&!f();j++)step(1);assert.ok(f());};
  const cast=(code,x=m.x,z=m.z)=>{
    const i=Rift.index(code);
    s.orbs.splice(0,s.orbs.length,...Rift.skills[i].cost);
    if(!s.deck.includes(i))s.deck[0]=i;
    assert.ok(g.begin(i)&&g.cast(x,z),code);
  };
  return {...ctx,g,s,m,p,step,until,cast};
}
test("直感左轮 · 出手同帧扣血，无飞行延迟",()=>{
  const {g,m,p,s,until}=arena("knibbs","dock-stag",4.1);
  assert.equal(g.stats().range,4.2);
  until(()=>p.pulse);
  assert.equal(p.pulse.path,"hitscan");assert.equal(p.pulse.duration,0);
  close(p.pulse.impactAt,s.time);assert.ok(m.hp<m.maxHp);assert.equal(s.bolts.length,0);
});
test("深渊领域 · 减速、折射两次、锁定移动目标、六秒自动收枪",()=>{
  const {g,m,p,s,step,until,cast,Rift}=arena("ric","rift",6.5);
  Object.assign(s.bag,{bud:171,dew:20,resist:237});p.hp=g.stats().maxHp;
  assert.equal(g.stats().range,2.9);
  cast("R01");
  const st=g.stats();assert.equal(st.range,7.2);assert.equal(s.weapon,"blade");
  until(()=>p.pulse?.trick);
  assert.ok(m.slow>0);
  const shot=p.pulse,b=shot.trick;
  for(const node of b.nodes)close(Math.hypot(node.x-p.domain.x,node.z-p.domain.z),p.domain.radius);
  assert.ok(Math.abs(b.nodes[0].x-b.nodes[1].x)>1);
  until(()=>b.bounces===1);close(b.bonus,.15);
  m.x+=1;
  until(()=>b.bounces===2);close(b.bonus,.3);
  const hp=m.hp;until(()=>shot.impactAt!=null);
  assert.ok(m.hp<hp);assert.equal(b.target,m);assert.ok(Math.abs(shot.X-m.x)<.2);
  const a=Rift.resolveDamage(st,st.weapon),base=Rift.resolveDamage(st,st.weapon,{power:1});close(a.raw,1.3*base.raw);
  while(s.time<5.97)step(1);
  assert.equal(g.stats().range,7.2);step(2);assert.equal(g.stats().range,2.9);assert.ok(!p.domain);
});
test("寒渊同调 · 中断负领域，佩剑连斩、障壁与加速同时生效",()=>{
  const {g,p,cast,Rift,CoastBalance}=arena("ric","rift",2);
  const normal=g.stats().attackInterval;
  cast("R01");cast("R02");
  assert.ok(!p.domain&&p.barrierTime===6&&p.hasteTime===6);
  assert.equal(g.stats().range,2.9);close(g.stats().attackInterval,normal/1.35);
  assert.equal(g.switchWeapon("spear"),false);
  close(Rift.incoming(100,1,CoastBalance.live,true,1).barrierFactor,.67);
});
test("快速拔枪 · 偏离扇面仍有四次追踪命中，逐弹加成",()=>{
  const {m,p,cast,step}=arena("ric","rift",5);
  cast("R04",2*p.x-m.x,2*p.z-m.z);
  const paths=p.gesture.cue.paths;
  step(40);
  assert.equal(paths.length,4);
  for(const q of paths){assert.equal(q.bounces,2);assert.equal(q.target,m);close(q.bonus,.3);}
  assert.ok(m.hp<m.maxHp);
});
test("哈特蒙斯之本 · 心智通路挂线整窝目标并同步传导 65% 伤害与削韧",()=>{
  const {g,s,m,until,Rift}=arena("haart","pl-10",2.6,"plorant");
  assert.equal(g.stats().range,4.6);
  for(const b of m.group)b.simCrit="normal";
  until(()=>s.bolts.length>0);
  const mainTarget=s.bolts[0].target;
  until(()=>!s.bolts.length);
  assert.equal(m.group.filter(b=>b.mindLinkUntil>s.time).length,m.group.length);
  assert.equal(m.group.filter(b=>b.hp<b.maxHp).length,m.group.length);
  const st=g.stats();
  const expectedEcho=ctx=>Rift.resolveDamage(st,st.weapon,{defense:st.enemyDefense,target:ctx.site.element,power:.65}).damage;
  const mainStLoss=mainTarget.maxSt-mainTarget.st;
  for(const peer of m.group.filter(b=>b!==mainTarget)){
    assert.equal(peer.maxHp-peer.hp,expectedEcho(peer));
    close(peer.maxSt-peer.st,mainStLoss*.65);
  }
});
test("聚爆弹 · 一窝一份收益，飞行中途读档也只入账一次",()=>{
  const {g,s,m,cast,step,until,Expedition,storage,Grande}=arena("knibbs","sand-pack",4);
  const {loot,id,amount}=m.site,left=m.remaining;
  // 50 × (1 + .35 + 4.05) × .5 = 135. Lethal through defense, no BREAK.
  s.bag.mana=405;
  cast("N01");step(22);
  assert.ok(m.group.every(b=>b.dead&&!b.broken));assert.equal(s.defeated[id],1);
  assert.equal(m.remaining,left-1);
  const drops=s.drops.filter(d=>d.source===id&&!d.kind);
  assert.equal(drops.length,m.group.length);close(drops.reduce((a,d)=>a+d.qty,0),amount);
  assert.equal(drops.filter(d=>d.qty>0).length,1);
  assert.ok(drops.every(d=>Number.isSafeInteger(d.qty)));
  until(()=>s.drops.filter(d=>d.source===id).length<drops.length);
  assert.equal(s.bag[loot],0);
  assert.ok(s.drops.some(d=>d.qty===amount));
  g.save();
  assert.deepEqual(JSON.parse(storage.get(Grande.storage+"save")).pending,[{source:id,qty:amount,loot}]);
  const restored=Expedition.create();step(60);
  close(s.bag[loot],amount);
  for(let i=0;i<90;i++)restored.step(1/60);
  close(restored.state.bag[loot],amount);assert.equal(restored.state.defeated[id],1);
});
test("魔素涌流 · 紫雾彻底无普攻惩罚，导魔灯 7.5m 反转 +40% 魔力 / +20% 攻速并自动回珠",()=>{
  const {Grande,Expedition,Rift}=world("ric","plorant","&travel=1");
  const g=Expedition.create(),r=Grande.region,s=g.state,p=s.player;
  const at=(x,z)=>{p.x=x+r.x;p.z=z+r.z;return g.stats();};
  const rad=r.lampRadius;
  assert.equal(rad,7.5);
  const l=r.lamps.find(a=>r.fieldLaw({x:a.x+r.x+rad+.02,z:a.z+r.z})==="mist");
  assert.ok(l);
  const surge=at(l.x+rad-.02,l.z),mist=at(l.x+rad+.02,l.z),plain={...mist,law:null};
  assert.equal(surge.law,"surge");assert.equal(mist.law,"mist");assert.equal(at(-100,-100).law,"surge");
  close(surge.skillMult-mist.skillMult,.25);
  close(surge.atkRate-mist.atkRate,.20);
  const hit=(st,w=st.weapon)=>Rift.resolveDamage(st,w);
  // 紫雾区物理与魔法普攻均 100% 完整伤害与完整击溃力，零削弱
  close(hit(mist).raw,hit(plain).raw);close(hit(mist).budget,hit(plain).budget);
  close(hit(mist).raw,hit(surge).raw);close(hit(mist).budget,hit(surge).budget);
  const magic={...mist.weapon,type:"magic"};close(hit(mist,magic).raw,hit(plain,magic).raw);
  // 处于交战状态且站在魔素涌流光圈内时每 1.8 秒自动凝聚 1 颗元素珠
  at(l.x,l.z);
  g.step(1/60); // 先完成离营 starter 充能判定
  s.orbs=[];p.surgeCarry=0;
  s.dangerUntil=s.time+10;
  for(let k=0;k<107;k++)g.step(1/60);
  assert.equal(s.orbs.length,0);
  g.step(2/60);
  assert.equal(s.orbs.length,1);
});
test("潮湿共鸣 · 冰暗伤害与染红增幅，潮汐定时推移且礁盘免推",()=>{
  const {Grande,Expedition,Rift}=world("ric","north-ebisdo");
  const g=Expedition.create(),s=g.state,r=Grande.region,p=s.player,st=g.stats();
  assert.equal(st.law,"wet");
  for(const id of ["R01","R06"]){
    const skill=Rift.skills[Rift.index(id)],dry=Rift.resolveDamage({...st,law:null},skill),wet=Rift.resolveDamage(st,skill);
    close(wet.raw,dry.raw*1.2);close(wet.budget,dry.budget*1.2);
  }
  const lightSkill=Rift.skills[Rift.index("R02")],dryLight=Rift.resolveDamage({...st,law:null},lightSkill),wetLight=Rift.resolveDamage(st,lightSkill);
  close(wetLight.raw,dryLight.raw);close(wetLight.budget,dryLight.budget);
  let dz=0;
  const run=(x,z,t)=>{p.x=x+r.x;p.z=z+r.z;s.time=t;dz=0;r.current({state:s,p,move:(a,b,d)=>dz+=d},1/60);return dz;};
  assert.equal(run(165,-128,4),0);assert.ok(run(165,-128,8)<0);
  for(const [x,z] of r.reefs)assert.equal(run(x,z,6+(-104-z)/12),0);
});


for(const [hero,area] of maps)test((area||hero)+" · 精英只产强化材料，常规点跨难度复用小额攻击奖励",()=>{
  const w=world(hero,area),g=w.Expedition.create({trialProfile:w.CoastTuning.defaults()});
  const sites=w.Coast.sites.filter(a=>a.home===w.Grande.home),kinds=new Set(),values=new Map();
  let n=0;
  for(const a of sites){
    if(a.elite){
      n++;
      assert.ok(g.gm.encounter(a.id,"defeat"));
      const drops=g.state.drops.filter(d=>d.source===a.id);
      const keys=Array.from(drops,d=>d.kind).sort().join(",");
      assert.equal(keys,a.eliteReward==="metal"?"metal":"core,scroll",a.id);
      assert.ok(drops.every(d=>!d.qty&&!d.imprint&&Object.values(d.items).every(n=>Number.isInteger(n)&&n>0)));
      assert.equal(g.state.cooldowns[a.id]-g.state.time,1200);
      kinds.add(keys);
    }else if(!a.firstOnly&&a.loot==="salt"){
      if(!values.has(a.amount))values.set(a.amount,new Set());
      values.get(a.amount).add(a.hp);
    }
  }
  assert.equal(n,({port:4,guild:4,plorant:6,"north-ebisdo":4})[w.Grande.home]);
  assert.equal(kinds.size,2);assert.ok(values.get(1).size>=2);
  assert.equal(Math.max(...values.keys()),({port:4,guild:4,plorant:5,"north-ebisdo":12})[w.Grande.home]);
  for(const a of sites)if(a.loot==="salt"&&a.amount>8)assert.ok(a.hazard&&!a.resource,a.id);
});

test("三主角互切保留试玩隔离、恢复各自最近地区，哈特蒙斯可回主线",()=>{
  const store=new Map(),suffix="&run=steps&detail=light&visit=tavern&kit=dual";
  for(const [h,r] of maps){
    const {Grande:G}=world(h,r,suffix,store);
    for(const hero of ["knibbs","ric","haart"]){
      if(hero===G.hero){assert.equal(G.heroLink(hero),null);continue;}
      const url=new URL(G.heroLink(hero)),p=url.searchParams;
      assert.equal(p.get("hero"),hero);assert.equal(p.get("run"),"steps");
      assert.equal(p.get("kit"),"dual");assert.equal(p.get("detail"),"light");
      assert.ok(!p.has("visit")&&!p.has("travel"));assert.equal(url.hash,"#play");
      assert.equal(p.get("region"),hero==="haart"?"plorant":null);
      assert.equal(new URL(G.heroLink(hero,true)).hash,"#trial");
    }
    assert.equal(G.heroLink("other"),null);
  }
  const {Grande:G}=world("knibbs","",suffix,store);
  store.set(G.slotKey("ric","plorant"),JSON.stringify({savedAt:10,linked:true}));
  store.set(G.slotKey("ric",""),JSON.stringify({savedAt:5,linked:true}));
  const u=new URL(G.heroLink("ric"));
  assert.equal(u.searchParams.get("region"),"plorant");assert.equal(u.searchParams.get("travel"),"1");
  assert.equal(world("ric","plorant","&travel=1",store).Grande.hero,"ric");
  assert.ok(!new URL(G.heroLink("ric",true)).searchParams.has("region"));
  store.set(G.slotKey("ric","north-ebisdo"),JSON.stringify({savedAt:15,linked:true}));
  assert.equal(new URL(G.heroLink("ric")).searchParams.get("region"),"north-ebisdo");
});

test("诡弹仅限圈内，出圈收剑不截断已发射的子弹",()=>{
  const {g,s,p,m,step,cast,until}=arena("ric","rift",6.5);
  p.hp=10000;
  const x=p.x,z=p.z;
  cast("R01",x+10,z);
  const field=p.territory;
  assert.equal(field.radius,8.5);
  assert.equal(g.stats().range,2.9);
  p.x=x+1.5;step(1);assert.equal(g.stats().range,7.2);
  p.x=x+1.49;step(1);assert.equal(g.stats().range,2.9);
  p.x=x+1.51;until(()=>s.bolts.length);
  const shot=s.bolts[0].event;
  p.x=x;step(1);assert.equal(g.stats().range,2.9);
  until(()=>shot.impactAt!=null);
  assert.equal(shot.trick.target,m);assert.equal(shot.trick.bounces,2);
  step(360);assert.equal(p.territory,null);
});
test("群怪致死立即脱战，停止追击，原地三秒后回到本区营地",()=>{
  const {g,s,p,m,step,Coast}=arena("knibbs","sand-pack",3);
  const [x,z]=Coast.warps[g.zone()];
  p.hp=.1;
  for(const a of m.group){
    a.aggressive=true;a.action={duration:5,pending:true,at:0};
    s.shots.push({source:a,x:p.x,z:p.z,dx:0,dz:0,life:4,power:100});
  }
  step(1);const at=[p.x,p.z];
  assert.equal(s.deaths,1);assert.equal(s.shots.length,0);
  assert.equal(g.inCombat(),false);assert.equal(g.roll(),false);
  for(let j=0;j<179;j++){
    s.manual.z=1;step(1);assert.equal(p.hp,0);assert.deepEqual([p.x,p.z],at);
    assert.ok(m.group.every(a=>!a.aggressive&&!a.action&&!a.warn));
  }
  step(1);assert.equal(s.fallenAt,null);assert.equal(p.hp,0);
  assert.deepEqual([p.x,p.z],[x,z]);assert.equal(s.manual.z,0);
  assert.ok(s.recoverUntil>s.time);
  assert.equal(g.roll(),false);assert.equal(g.canCast(s.deck[0]),false);
  s.manual.x=1;step(81);
  close(p.hp,g.stats().maxHp*.5);assert.deepEqual([p.x,p.z],[x,z]);
  step(60);assert.equal(s.recoverUntil,null);assert.equal(p.hp,g.stats().maxHp);
  assert.ok(p.inv>1.9&&!g.inCombat());
});

test("四张主图整区满刷总养成池（攻 / 血 / 魔 / 击溃）严格逐区递增",()=>{
  function pool(hero,region,home){
    const {Coast,CoastArt}=world(hero,region);
    if(!region)CoastArt.landscape(true);
    const sum={salt:0,bud:0,mana:0,focus:0};
    for(const s of Coast.sites)if(s.home===home&&s.amount>0){
      const runs=s.firstOnly?1:s.charges;
      if(s.loot in sum)sum[s.loot]+=s.amount*runs;
    }
    return {atk:sum.salt,hp:sum.bud*5,mana:sum.mana,focus:sum.focus};
  }
  const order=[
    pool("knibbs","","port"),
    pool("ric","","guild"),
    pool("haart","plorant","plorant"),
    pool("knibbs","north-ebisdo","north-ebisdo")
  ];
  for(let i=1;i<order.length;i++){
    for(const k of ["atk","hp","mana","focus"]){
      assert.ok(order[i-1][k]<order[i][k],`${k}: ${order[i-1][k]} < ${order[i][k]}`);
    }
  }
});
