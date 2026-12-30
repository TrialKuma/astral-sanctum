"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,"..");
const read=rel=>fs.readFileSync(path.join(root,rel),"utf8");
function world({kit="",storage={},seed=83}={}){
  const random=Object.create(Math);
  random.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const c={Math:random,Date,URLSearchParams,location:{search:"?region=plorant&kit="+kit+"&run=plorantsurvey"},
    document:{write(){}},localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]}};
  c.window=c;vm.createContext(c);
  for(const k of ["platform","config/tables-data","config/table-codec","region-entry","plorant","grande","guild-kit","guild-frontier","guild-guide","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs"),"table-lab"]){
    const script=new vm.Script(read("coast/"+k+".js"),{filename:k+".js"});
    script.runInContext(c);
  }
  const api=vm.runInContext("({Coast,Grande,CoastBalance,CoastTuning,CoastTables,Expedition,Rift,GrandeTablesLab,GrandeProgression})",c);
  const play=()=>api.Expedition.create(),trial=opts=>api.Expedition.create({trialProfile:{...api.CoastTuning.defaults(),...opts}});
  return {...api,storage,play,trial,region:c.GrandeRegion};
}
function advance(g,t){for(let i=0;i<Math.round(t*60);i++)g.step(1/60);}
const mob=(g,id)=>g.state.mobs.find(m=>m.site.id===id);




test("Plorant survey preserves the altitude, lanes, pitch-safe target spacing and collision envelope",()=>{
  const {region:r,Coast}=world();
  assert.equal(r.rx,210);assert.equal(r.rz,180);
  assert.ok(r.height(-100,-85)>r.height(...r.camp)+10);
  assert.ok(r.height(...r.camp)>r.height(-122,101)+13);
  assert.ok(r.blocked(209,179));
  assert.ok(r.blocked(-101,-114),"tower occupies its stone foundation");
  assert.ok(!r.clear(-111,-114,-92,-114),"no targeting through a wall");
  assert.equal(r.sites.length,79);
  assert.equal(r.waypoints.length,5);
  for(const p of [...r.sites,...r.npcs,...r.waypoints,...r.forges]){
    const q=Coast.bySite.get(p.id);
    assert.ok(!r.blocked(p.x,p.z),p.id);
    if(q)for(const b of r.sites)if(b!==p)assert.ok(Math.hypot(p.x-b.x,p.z-b.z)>=16,p.id+" crowded "+b.id);
    if(q){assert.equal(q.x,r.x+p.x);assert.equal(q.z,r.z+p.z);}
  }
  for(const line of r.trails)for(let j=1;j<line.length;j++){
    const [x,z]=line[j-1],[X,Z]=line[j];
    assert.ok(r.clear(x,z,X,Z),"blocked trail "+line[j-1]+" to "+line[j]);
    const samples=Math.ceil(Math.hypot(X-x,Z-z)*10);
    for(let k=0;k<=samples;k++)assert.ok(!r.blocked(x+(X-x)*k/samples,z+(Z-z)*k/samples),"blocked path "+j);
  }
});

test("Early progression, six Haart skills across leaders and adventure, light palette and daily budget",()=>{
  const {play,Grande,Coast,Rift}=world();
  const g=play(),s=g.state,p=s.player;
  assert.equal(Grande.hero,"haart");assert.equal(Grande.home,"plorant");
  assert.deepEqual([...Rift.palette],["dark","light","wind"]);
  assert.deepEqual([...s.deck],[1]);assert.equal(s.weapon,"wand");
  assert.ok(!g.switchWeapon("blade"));assert.deepEqual(Object.keys(g.weapons),["wand"]);
  const total={};
  for(const m of s.mobs){
    if(m.member)continue;
    const a=m.site;
    total[a.loot]=(total[a.loot]||0)+a.amount*(a.firstOnly?1:a.charges);
    assert.ok(Number.isSafeInteger(a.amount)&&(a.elite?a.amount===0:a.amount>0),a.id);
  }
  for(const [k,n] of Object.entries({salt:156,bud:450,mana:946,focus:252,dew:14}))assert.equal(total[k],n);
  for(const sec of ["keen","dodge","guard","resist","swift"])assert.equal(total[sec],undefined,sec);
  assert.ok(Coast.sites.filter(a=>a.elite).length>=6);
  for(const [id,i] of [["pl-haze",3],["pl-scales",4],["pl-orbit",5]]){
    const m=mob(g,id);
    assert.equal(m.site.unlockSkill,i);
    p.x=m.x;p.z=m.z+1;
    m.hp=1;
    advance(g,2.22);
    assert.equal(m.dead,true,id);
    assert.ok(g.cardInfo(i).canResonate,id+" picked up an imprint");
    assert.ok(g.resonate(i));
  }
  assert.deepEqual([...s.deck],[1,3,4,5]);
  // Adventure adv-plorant grants H05 (slot 6) imprint in Plorant
  const ev=Coast.worldEvents.find(e=>e.id==="adv-plorant");
  p.x=ev.x;p.z=ev.z;
  assert.ok(g.interactWorldEvent("adv-plorant").ok);
  for(const m of s.activeEvent.mobs)m.dead=true;
  advance(g,.1);
  assert.equal(g.cardInfo(6).canResonate,true,"adv-plorant grants H05 imprint");
  assert.ok(g.resonate(6));
  // Gate boss pl-giant unlocks H06 (slot 7)
  assert.equal(mob(g,"pl-giant").site.unlockSkill,7);
  const loaded=play();
  assert.deepEqual([...loaded.state.deck],[1,3,4,5]);
  assert.equal(loaded.cardInfo(6).known,true);
  assert.ok(loaded.state.materials.alloy>0);
});

test("All five beacons persist and land on a directly connected walkable point",()=>{
  const {play,Coast}=world();
  const g=play(),s=g.state,p=s.player;
  for(const w of Coast.waypoints){
    p.x=w.x;p.z=w.z;advance(g,.04);
    assert.equal(s.beacons[w.id],true,w.id);
  }
  const h=play(),q=h.state.player;
  for(const w of Coast.waypoints){
    assert.ok(h.teleport(w.id),w.id);
    advance(h,.42);
    assert.ok(Coast.walkable(q.x,q.z,true));assert.ok(Coast.clear(q,w));
    assert.ok(Math.hypot(q.x-w.x,q.z-w.z)<=2);
  }
});

function fixture(){
  const {region:r,trial}=world();
  const g=trial({zone:"plorant"}),s=g.state,m=mob(g,r.gate),p=s.player;
  g.gm.encounter(m.site.id,"locate");
  g.gm.setFlag("invincible",true);g.gm.setFlag("stopBasic",true);
  const c={p,state:s,news(){},fx(){},stats:g.stats,random:()=>.25,
    dist:(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),move:()=>0,
    bullet:(source,angle,power,homing,volley)=>s.shots.push({source,angle,power,homing,volley}),
    hurt(n){p.hp-=n;}};
  const combat=r.combat;
  const basic={tags:["basic"]},spell={tags:["magic"]};
  function hit(action,hp){
    const result={damage:100};
    combat.beforeHit(m,action,result,c);
    m.hp=hp??Math.max(0,m.hp-result.damage);
    combat.afterHit(m,action,result,c);
    return result.damage;
  }
  return {g,s,p,m,combat,c,basic,spell,hit};
}
test("Every 20% fractures the shell, speeds up movement, fires shards, and winds up an interruptible fissure",()=>{
  const {m,s,c,combat,hit,basic,spell}=fixture();
  const shell=hit(basic),magic=hit(spell);
  assert.ok(shell<70&&magic<shell);
  m.red=m.st;
  assert.ok(hit(basic)>shell);
  for(let step=1;step<=4;step++){
    const prev=m.crystal.speed,power=m.crystal.strength;
    hit(basic,Math.floor(m.maxHp*(5-step)/5));
    assert.equal(m.crystal.stage,step);
    assert.ok(m.crystal.speed>prev&&m.crystal.strength<power);
    assert.ok(s.shots.length>=4);
    s.shots=[];combat.tick(m,.01,c);
    assert.equal(m.warn.label,"地裂");
    assert.ok(m.warn.radius>6);
    m.broken=2;
    combat.tick(m,.01,c);
    assert.equal(m.warn,null);assert.ok(m.crystal.weak>0);
    assert.ok(hit(spell,m.hp)>100);
    m.broken=0;
  }
});

test("Core counts the two hit types, ignores overkill, disperses mist, and rebuilds after timeout or retreat",()=>{
  const {m,c,combat,hit,basic,spell}=fixture();
  hit(spell,0);
  assert.ok(m.crystal.exposed>0);assert.equal(m.hp,6);
  for(let i=0;i<5;i++)assert.equal(hit(spell),0);
  assert.equal(m.crystal.mist,0);assert.equal(m.hp,3);
  combat.tick(m,12,c);
  assert.ok(m.hp>6);assert.equal(m.crystal.exposed,0);
  hit(basic,0);combat.disengage(m,c);
  assert.ok(m.hp>6);assert.equal(m.crystal.exposed,0);
  hit(basic,0);
  for(let i=0;i<3;i++)hit(basic);
  assert.equal(m.hp,3);hit(spell);hit(spell);
  assert.equal(m.hp,1);hit(spell);
  assert.equal(m.hp,0);
});

test("Actual campaign damage pipeline delivers the last six hits and grants one victory",()=>{
  const {g,s,m,p}=fixture();
  const vmState=s;
  g.gm.setFlag("freezeFoes",true);g.gm.setFlag("freeCast",true);g.gm.unlockCards();
  m.hp=1;g.gm.setFlag("stopBasic",false);advance(g,4.2);
  assert.equal(m.crystal.physical,3);assert.equal(m.hp,3);
  assert.ok(g.begin(1));assert.ok(g.cast(m.x,m.z));
  advance(g,1.8);
  assert.equal(m.dead,true);
  assert.equal(vmState.defeated[m.site.id],1);
  assert.ok(Number.isFinite(p.hp));
});

for(const half of [false,true])test("Crystal giant · "+(half?"shell break and both core facets":"a bare starter cannot skip progression"),()=>{
  const {play,region,Rift}=world({kit:"full"});
  const g=play(),s=g.state,p=s.player,m=mob(g,region.gate);
  assert.equal(g.gm,null);
  s.deck=[1,3,4,7];
  if(half){
    Object.assign(s.bag,{salt:59,bud:86,mana:140,focus:90,dew:12});
    for(const i of s.deck)s.cards[Rift.skills[i].id].level=5;
    p.hp=g.stats().maxHp;
  }
  p.x=m.x;p.z=m.z+3.1;
  s.orbs.splice(0,10,"dark","light","wind");
  const windows=[];
  let last=-2,casts=0,open=0,losses=0,broken=false;
  for(let k=0;k<90*30&&!m.dead&&!s.deaths;k++){
    const d=Math.hypot(p.x-m.x,p.z-m.z)||.001,dx=(p.x-m.x)/d,dz=(p.z-m.z)/d;
    if(!p.roll&&m.warn?.radius&&m.windup<.18&&Math.hypot(p.x-m.warn.x,p.z-m.warn.z)<m.warn.radius)g.roll({x:-dz,z:dx});
    const sign=d>4?-1:d<2.45?1:0;
    s.manual={x:sign*dx,z:sign*dz};
    // Spend offensive spells in BREAK and core exposure; use H02 shock to crack red bars.
    if(!p.roll&&!p.swing?.pending&&s.time-last>.4)for(const i of [3,7,1,4]){
      const sk=Rift.skills[i];
      if(!m.crystal.exposed&&!m.broken&&!sk.shock&&m.red>=m.st*.85&&s.orbs.length<8)continue;
      if(!g.canCast(i)||!g.begin(i))continue;
      if(g.cast(m.x,m.z)){last=s.time;casts++;}
      break;
    }
    g.step(1/30);
    if(m.crystal.exposed>0)open++;
    if(!broken&&m.broken>0&&!m.crystal.exposed)windows.push(m.hp/m.maxHp);
    broken=m.broken>0;
    losses=Math.max(losses,m.crystal.stage);
  }
  if(!half){
    assert.equal(s.deaths,1);assert.equal(m.dead,false);
    assert.equal(open,0);assert.ok(casts>0);return;
  }
  assert.ok(windows.length>=5&&windows.length<=7,JSON.stringify(windows));
  assert.ok(windows[0]>.9&&windows[0]<1&&windows.at(-1)<.25,JSON.stringify(windows));
  assert.ok(casts>=15&&s.time>=40);
  assert.ok(open>0);assert.equal(losses,4);assert.equal(s.deaths,0);
  assert.equal(m.dead,true);assert.equal(s.defeated[m.site.id],1);
});


test("Assembled rooflines sit on the matching footprint and pursuers round the tower",()=>{
  const {region:r,Coast}=world();
  for(const a of r.lots){
    for(const v of [a.y,a.x,a.z,a.w,a.h,a.d,a.yaw])assert.ok(Number.isFinite(v),a.kind);
    assert.ok(Math.min(a.w,a.h,a.d)>0);
    if(a.kind!=="house"&&a.kind!=="tower")continue;
    const cap=r.lots.find(b=>b.kind===(a.kind==="tower"?"spire":"roof")&&a.x===b.x&&a.z===b.z);
    assert.ok(cap&&cap.w>=a.w&&cap.d>=a.d);
    assert.ok(Math.abs(cap.y-a.y-a.h)<.4);
    assert.ok(r.blocked(a.x,a.z));
  }
  const hunter={x:r.x-111,z:r.z-114},p={x:r.x-92,z:r.z-114};
  assert.equal(Coast.clear(hunter,p),false);
  let steps=0;
  while(!Coast.clear(hunter,p)&&steps++<6){
    const bend=r.waypoint(hunter,p);
    assert.ok(bend&&Coast.walkable(bend.x,bend.z)&&Coast.clear(hunter,bend));
    hunter.x=bend.x;hunter.z=bend.z;
  }
  assert.ok(steps>0&&steps<=6&&Coast.clear(hunter,p));
});

test("Player directions cross Plorant from camp and between quests, avoiding the market gateposts",()=>{
  const {GrandeWorld,Coast,Prologue}=require("./helpers/campaign.cjs")({hero:"haart"});
  const region=GrandeWorld.get("plorant");
  const camp={x:Coast.warps.plorant[0],z:Coast.warps.plorant[1]};
  const stops=["pl-haze","pl-scales","pl-door","pl-orbit","pl-giant"]
    .map(id=>Coast.bySite.get(id)||Prologue.npcs.find(n=>n.id===id));
  function follow(start,goal){
    const p={x:start.x,z:start.z},label=(start.id||"camp")+" to "+goal.id;
    const distance=q=>Math.hypot(q.x-p.x,q.z-p.z);
    for(let i=0;i<240&&distance(goal)>2.4;i++){
      const next=region.guideWaypoint(p,goal);
      assert.ok(next&&Number.isFinite(next.distance)&&distance(next)>.01,label);
      assert.ok(Coast.clear(p,next),label+" through a facade");
      const step=Math.min(1,2/distance(next)),dx=(next.x-p.x)*step,dz=(next.z-p.z)*step;
      // The academy entrance is a player collision added by the full world.
      for(let n=1;n<=10;n++)assert.ok(Coast.walkable(p.x+dx*n/10,p.z+dz*n/10),label+" through a post");
      p.x+=dx;p.z+=dz;
    }
    assert.ok(distance(goal)<=2.4,label+" failed to converge");
    assert.equal(p.plBend,undefined,"a player must not share the pursuit cache");
  }
  for(const goal of stops)follow(camp,goal);
  for(let i=1;i<stops.length;i++)follow(stops[i-1],stops[i]);
  follow({id:"north rim",x:region.x+9,z:region.z-168},stops[2]);
  assert.equal(region.guideWaypoint(camp,{x:region.x-101,z:region.z-114}),null);
});

test("Resonance consumes once, interrupted mines clear and interference cannot chain lock",()=>{
  const {c,m,s,p,combat}=fixture();
  m.aggressive=true;p.x=m.x;p.z=m.z+2;
  p.hp=550;s.time=4;
  const b=m.crystal;
  b.volleys=Array.from({length:5},()=>({spent:true,until:6}));
  combat.tick(m,.01,c);
  assert.equal(m.warn.key,"quake");assert.equal(b.resonance,5);assert.equal(b.volleys.length,0);
  combat.tick(m,1.11,c);
  assert.equal(b.resonance,0);
  function spell(key){
    m.warn={x:p.x,z:p.z,radius:3,duration:.5,key};
    b.cast=key;m.windup=.1;
    combat.tick(m,.1,c);
  }
  b.resonance=5;spell("mute");
  assert.equal(p.silenceUntil,5.35);assert.equal(b.resonance,0);
  s.time+=.2;b.resonance=5;spell("mute");
  assert.equal(p.silenceUntil,5.35);
  spell("mine");assert.ok(b.mine);spell("chain");assert.equal(b.mine,null);
  spell("mine");spell("mist");assert.equal(b.mist,5);
  combat.disengage(m,c);
  assert.equal(p.silenceUntil,0);assert.equal(p.stunUntil,0);
  assert.equal(b.mine,null);assert.equal(b.mist,0);assert.equal(b.immuneUntil,0);
});


test("Spores accumulate during exposure without undoing a shattered facet",()=>{
  const {m,c,combat,basic,spell,hit}=fixture();
  m.aggressive=true;hit(basic,0);hit(spell);
  assert.equal(m.hp,5);
  combat.tick(m,3.75,c);
  assert.equal(m.crystal.resonance,1);
  assert.equal(m.hp,5);
  for(let i=0;i<4;i++)hit(spell);
  assert.equal(m.crystal.mist,0);
  combat.tick(m,4,c);assert.equal(m.crystal.resonance,1);
  combat.tick(m,4,c);
  assert.equal(m.crystal.exposed,0);assert.equal(m.crystal.resonance,0);
  assert.ok(m.hp>.2*m.maxHp);
});


test("Changing the giant's attack profile scales real hit power, wind-up and recovery",()=>{
  function sample(k){
    const {m,p,c,combat}=fixture();
    m.aggressive=true;p.x=m.x;p.z=m.z+2;
    m.site={...m.site};
    for(const key of ["heavyMult","heavyCd","interval","warning","power"])m.site[key]*=k;
    const b=m.crystal;
    b.fissures=1;combat.tick(m,.01,c);
    const telegraph=m.windup,before=p.hp;
    combat.tick(m,telegraph+.03,c);
    const recovery=m.cd,damage=before-p.hp;
    m.warn={key:"rock",x:m.x,z:m.z,radius:0,duration:.01};m.windup=.01;
    combat.tick(m,.03,c);
    return [telegraph,recovery,m.cd,damage];
  }
  const one=sample(1),two=sample(2);
  for(const [i,t] of [2.3125,2.35,3.52].entries())assert.ok(Math.abs(one[i]-t)<1e-7);
  for(let i=0;i<4;i++)assert.ok(Math.abs(two[i]/one[i]-(i===3?4:2))<1e-7);
});


test("Perspective views on slopes keep the next stop readable, with room to run",()=>{
  const {region:r,Grande}=world();
  const yaw=Grande.plan.yaw;
  const cs=Math.cos(yaw),sn=Math.sin(yaw);
  const cameras=[.5,9/16,22/36,.79,16/9,2].map(aspect=>{
    const tall=aspect<1;
    const h=Math.max(tall?r.portraitMinHeight:r.landscapeMinHeight,(tall?r.portraitWidth:38)/aspect);
    const tilt=(tall?36:35)*Math.PI/180,fov=Math.tan((tall?20:17)*Math.PI/360);
    return {aspect,lead:tall?.095*h+1.15:2,fov,dist:h*.5/fov,sin:Math.sin(tilt),cos:Math.cos(tilt)};
  });
  const survey=r.sites.map(q=>({...q,y:r.height(q.x,q.z)+(q.skin==="moth"?1.38:q.resource?.69:1.17)}));
  const hits=cameras.map(()=>0),singles=cameras.map(()=>0);
  let samples=0;
  function check(x,z){
    samples++;
    const y=r.height(x,z);
    const counts=cameras.map(()=>0);
    for(const m of survey){
      const a=m.x-x,b=m.z-z,d=a*a+b*b;
      if(d>55*55||!r.clear(x,z,m.x,m.z))continue;
      const right=a*cs-b*sn,front=a*sn+b*cs,u=m.y-y;
      for(let i=0;i<cameras.length;i++){
        const cam=cameras[i],axis=front+cam.lead,vertical=u*cam.cos-axis*cam.sin;
        const half=(cam.dist-axis*cam.cos-u*cam.sin)*cam.fov;
        if(Math.abs(right)<=.95*half*cam.aspect&&Math.abs(vertical)<=half*.92)counts[i]++;
      }
    }
    counts.forEach((n,i)=>{
      if(n)hits[i]++;
      if(n===1)singles[i]++;
      assert.ok(n<=(cameras[i].aspect<.8?3:5),[x,z,i,n].join());
    });
  }
  for(const q of survey)check(q.x,q.z);
  for(const path of r.trails)for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[X,Z]=path[i],steps=Math.ceil(10*Math.hypot(X-x,Z-z));
    for(let n=0;n<steps;n++)check(x+(X-x)*n/steps,z+(Z-z)*n/steps);
  }
  cameras.forEach((a,i)=>{
    assert.ok(hits[i]/samples>.70,a.aspect+" coverage "+hits[i]/samples);
    if(a.aspect<=9/16)assert.ok(singles[i]/samples>.48,a.aspect+" single "+singles[i]/samples);
  });
});


test("The exposed giant's health bar and label follow the core for the whole window only",()=>{
  const {m,c,combat,hit,basic}=fixture();
  assert.equal(combat.vitals(m),undefined);
  assert.equal(combat.vitals({}),undefined);
  hit(basic,0);
  const exposed=combat.vitals(m);
  assert.equal(exposed.maxHp,6);assert.equal(exposed.labelHeight,2.72);assert.equal(exposed.remaining,1);
  hit(basic);
  combat.tick(m,5.7,c);
  assert.equal(m.hp,5);assert.equal(combat.vitals(m).remaining,.5);
  combat.tick(m,5.71,c);assert.equal(combat.vitals(m),undefined);
  hit(basic,0);combat.kill(m,c);assert.equal(combat.vitals(m),undefined);
});

test("【心智通路】6.8m 最多连携 5 名、技能 65% 线外传导与 25% 圈内共鸣追伤、连环 BREAK 一破炸一窝",()=>{
  const {trial,Rift}=world();
  const g=trial({zone:"plorant",orbChance:0}),s=g.state,p=s.player;
  g.gm.unlockCards();
  for(const f of ["freezeFoes","stopBasic","stopRegen","freeCast"])g.gm.setFlag(f,true);
  const liveMobs=s.mobs.filter(m=>!m.site.resource&&!m.site.isBoss).slice(0,7);
  for(const m of s.mobs){m.dead=true;s.cooldowns[m.site.id]=Infinity;}
  // 摆 7 只怪：0,1 在 H02 半径 5.2m 圈内，2,3,4,5 在圈外（>5.2m）但距 [0]/[1] <= 6.8m，6 在 12m 外
  const offsets=[[0,-1.5],[1.2,-1.8],[5.4,-1.6],[-5.4,-1.6],[4.4,-3.8],[-4.4,-3.8],[0,8]];
  for(let k=0;k<7;k++){
    const m=liveMobs[k],[dx,dz]=offsets[k];
    Object.assign(m,{dead:false,x:p.x+dx,z:p.z+dz,hp:10000,maxHp:10000,st:100,maxSt:100,red:0,heat:0,broken:0,mindLinkUntil:0,simCrit:"normal"});
    m.site={...m.site,element:"none",x:m.x,z:m.z};
  }
  // 1) 施放 H02 晶幕（半径 5.2m）：直接命中 [0, 1]，[2,3,4,5] 在圈外但处于连线，[6] 超出 6.8m
  const iH02=Rift.index("H02"),skH02=g.activeSkill(iH02);
  assert.equal(skH02.radius,5.2);
  assert.ok(g.begin(iH02)&&g.cast(p.x,p.z));
  advance(g,.25);
  assert.ok(liveMobs.slice(0,6).every(m=>m.mindLinkUntil>s.time));
  assert.equal(liveMobs[6].mindLinkUntil,0);
  const directOne=Rift.resolveDamage(g.stats(),skH02,{defense:g.stats().enemyDefense}).damage;
  const resonanceExtra=Rift.resolveDamage(g.stats(),skH02,{defense:g.stats().enemyDefense,power:.25}).damage;
  const echoDmg=Rift.resolveDamage(g.stats(),skH02,{defense:g.stats().enemyDefense,power:.65}).damage;
  assert.equal(10000-liveMobs[0].hp,directOne+resonanceExtra);
  assert.equal(10000-liveMobs[1].hp,directOne+resonanceExtra);
  for(const peer of liveMobs.slice(2,6)){
    assert.equal(10000-peer.hp,echoDmg);
    assert.ok(peer.st<100,"震荡削韧已同步传导至圈外连线目标");
  }
  assert.equal(liveMobs[6].hp,10000);

  // 2) 验证连环击溃爆破（Chain Break）：重置精确间距测试多级连锁与 6.8m 边界
  // [4](-4,0) <--4m-- [0](0,0) --2m--> [1](2,0) --4m--> [2](6,0)（[2] 与 [4] 相距 10m > 6.8m）
  for(const [idx,x] of [[0,0],[1,2],[2,6],[4,-4]]){
    Object.assign(liveMobs[idx],{x:p.x+x,z:p.z-3,broken:0,mindLinkUntil:s.time+6});
  }
  liveMobs[3].mindLinkUntil=liveMobs[5].mindLinkUntil=0;
  liveMobs[0].st=liveMobs[0].red=10;liveMobs[0].heat=8;
  liveMobs[1].st=liveMobs[1].red=34;liveMobs[1].heat=8; // <= 35 -> 被 [0] 一级引爆
  liveMobs[2].st=liveMobs[2].red=65;liveMobs[2].heat=8; // 65 - 35([0]) - 35([1]) <= 0 -> 二级连锁引爆
  liveMobs[4].st=90;liveMobs[4].red=20;liveMobs[4].heat=8; // 吃 [0] 与 [1] 两次 35%，距 [2] 10m 不吃第 3 次 -> 剩 20
  if(!g.gm.encounter(liveMobs[0].site.id,"break")){
    liveMobs[0].st=1;g.gm.setFlag("stopBasic",false);advance(g,.5);g.gm.setFlag("stopBasic",true);
  }
  assert.ok(liveMobs[0].broken>0);
  assert.ok(liveMobs[1].broken>0,"[1] 被连环击溃引爆");
  assert.ok(liveMobs[2].broken>0,"[2] 被二级连锁引爆");
  assert.equal(liveMobs[4].red,0,"优先扣空红条");
  assert.ok(Math.abs(liveMobs[4].st-20)<1e-6,"精确扣减两次 35% maxSt");
});

test("【魔素涌流 & 光暗互克】导魔灯圈内战斗每 1.8s 回珠，暗系技能对光系夜蛾/星庭守门人打出 200% 弱点伤害与 2× 削韧",()=>{
  const {trial,region:r,Rift}=world();
  const g=trial({zone:"plorant",orbChance:0}),s=g.state,p=s.player;
  g.gm.unlockCards();
  for(const f of ["freezeFoes","stopBasic","stopRegen"])g.gm.setFlag(f,true);
  // 1) 光暗互克闭环校验
  assert.equal(Rift.elements.light,"光");
  assert.equal(Rift.colors.light,"#ffe28a");
  const orbit=s.mobs.find(m=>m.site.id==="pl-orbit");
  const moth=s.mobs.find(m=>m.site.id==="pl-scales");
  assert.equal(orbit.site.element,"light");
  assert.equal(moth.site.element,"light");
  const st=g.stats(),h01=g.activeSkill(Rift.index("H01"));
  const neutral=Rift.resolveDamage(st,h01,{target:"none",defense:.5});
  const weakVsLight=Rift.resolveDamage(st,h01,{target:"light",defense:.5});
  assert.equal(weakVsLight.affinity,"weak");
  assert.ok(Math.abs(weakVsLight.raw-neutral.raw*2)<1e-6,"暗打光 200% 弱点伤害");
  assert.ok(Math.abs(weakVsLight.poise-neutral.poise*2)<1e-6,"暗打光 2× 弱点削韧");
  const lightAction={tags:["skill","magic","blunt","light"],elements:["light"],baseDamage:50,breakPower:30};
  const lightVsDark=Rift.resolveDamage(st,lightAction,{target:"dark",defense:.5});
  assert.equal(lightVsDark.affinity,"weak","光打暗同样闭环触发 2× 弱点");

  // 2) 站在导魔灯 7.5m 光圈内且附近有存活敌怪时，每 1.8 秒自动凝聚 1 颗元素珠
  const lamp=r.lamps[0];
  p.x=r.x+lamp.x;p.z=r.z+lamp.z;
  orbit.dead=false;orbit.x=p.x+3;orbit.z=p.z;
  assert.equal(g.stats().law,"surge");
  g.gm.emptyOrbs();
  assert.equal(s.orbs.length,0);
  advance(g,1.82);
  assert.equal(s.orbs.length,1,"1.8 秒凝聚第 1 颗珠子");
  advance(g,1.82);
  assert.equal(s.orbs.length,2,"3.6 秒凝聚第 2 颗珠子");
});
