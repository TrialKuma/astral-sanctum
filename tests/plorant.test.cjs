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
  for(const k of ["config/tables-data","config/table-codec","region-entry","plorant","grande","guild-kit","guild-frontier","guild-guide","guild","spells","chart","tuning","model","progression","hunt","table-lab"]){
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

test("Early progression, three imprints, fixed affinities and daily resource budget",()=>{
  const {play,Grande,Coast,Rift}=world();
  const g=play(),s=g.state,p=s.player;
  assert.equal(Grande.hero,"haart");assert.equal(Grande.home,"plorant");
  assert.deepEqual([...Rift.palette],["dark","earth","wind"]);
  assert.deepEqual([...s.deck],[1]);assert.equal(s.weapon,"wand");
  assert.ok(!g.switchWeapon("blade"));assert.deepEqual(Object.keys(g.weapons),["wand"]);
  const total={};
  for(const m of s.mobs){
    if(m.member)continue;
    const a=m.site;
    total[a.loot]=(total[a.loot]||0)+a.amount*(a.firstOnly?1:a.charges);
    assert.ok(Number.isSafeInteger(a.amount)&&(a.elite?a.amount===0:a.amount>0),a.id);
  }
  for(const [k,n] of Object.entries({salt:128,bud:140,mana:340,focus:104}))assert.equal(total[k],n);
  assert.ok(Coast.sites.filter(a=>a.elite).length>=6);
  for(const [id,i] of [["pl-haze",3],["pl-scales",4],["pl-orbit",7]]){
    const m=mob(g,id);
    assert.equal(m.site.unlockSkill,i);
    p.x=m.x;p.z=m.z+1;
    m.hp=1;
    advance(g,2.22);
    assert.equal(m.dead,true,id);
    assert.ok(g.cardInfo(i).canResonate,id+" picked up an imprint");
    assert.ok(g.resonate(i));
  }
  assert.deepEqual([...s.deck],[1,3,4,7]);
  const loaded=play();
  assert.deepEqual([...loaded.state.deck],[1,3,4,7]);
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
  const c={p,state:s,news(){},fx(){},stats:g.stats,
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

for(const half of [false,true])test("Crystal giant · "+(half?"two shell breaks and both core facets":"a bare starter cannot skip progression"),()=>{
  const {play,region,Rift}=world({kit:"full"});
  const g=play(),s=g.state,p=s.player,m=mob(g,region.gate);
  assert.equal(g.gm,null);
  if(half){
    Object.assign(s.bag,{salt:59,bud:86,mana:140,focus:90,dew:38,dodge:28,swift:31,guard:40,keen:38,resist:48});
    p.hp=g.stats().maxHp;
  }
  p.x=m.x;p.z=m.z+3.1;
  s.orbs.splice(0,10,"dark","wind","earth");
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
  assert.equal(windows.length,2,JSON.stringify(windows));
  assert.ok(windows[0]>=.55&&windows[0]<=.75,JSON.stringify(windows));
  assert.ok(casts>=3);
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
  assert.deepEqual(one.slice(0,3),[1.85,1.41,1.07]);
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

