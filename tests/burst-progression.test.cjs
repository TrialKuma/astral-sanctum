"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {CoastPlatform,Expedition}=require("../tools/simulate.cjs").loadGame();
const run=()=>Expedition.create({hero:"knibbs",platform:CoastPlatform.create({now:()=>1767268800000,random:()=>.42})});
const paths={
  port:["harvest-0","dock-salt","harvest-6","west-pack","east-pack","cliff-mill","chime"],
  guild:["alley","market","stairs","rift"],
  plorant:["pl-haze","pl-scales","pl-orbit","pl-giant"],
  "north-ebisdo":["ne-reefkeeper","ne-lantern","ne-warden","ne-leviathan"]
};

test("one optional hunt per chapter, beyond the approach and every return point",()=>{
  const g=run(),{world}=g.catalogue;
  let previousBoss=0,previousHunt=0,previousReward=0;
  for(const [area,legs] of Object.entries(paths)){
    const all=g.state.mobs.filter(m=>m.site.home===area);
    const enemies=all.filter(m=>m.site.hazard),hunts=enemies.filter(m=>m.site.challenge);
    assert.equal(hunts.length,1);
    const hunt=hunts[0],gate=world.bySite.get(legs.at(-1));
    assert.ok(gate.isBoss&&gate.hp>previousBoss);
    assert.ok(hunt.maxHp>gate.hp*5&&hunt.maxHp>previousHunt);
    assert.ok(hunt.site.elite&&!hunt.site.leader&&!hunt.site.isBoss&&!hunt.site.seal);
    assert.ok(hunt.site.materialSets>previousReward&&hunt.site.recharge>gate.interval*100);
    assert.equal(g.reward(hunt).qty,0);
    assert.ok(enemies.some(m=>m.site.sector===hunt.site.sector&&!m.site.elite&&!m.member&&g.reward(m).qty>0));
    previousBoss=gate.hp;previousHunt=hunt.maxHp;previousReward=hunt.site.materialSets;
    const [x,z]=world.warps[area];
    for(const b of enemies){
      const radius=b.site.notice;
      assert.ok(radius>0);
      const safe=d=>assert.ok(d>radius+14,area+" "+b.site.id+" enters a travel corridor");
      for(const w of world.waypoints)if(w.home===area)safe(Math.hypot(w.x-b.x,w.z-b.z));
      let from={x,z};
      for(const id of legs){
        const to=world.bySite.get(id);
        const dx=to.x-from.x,dz=to.z-from.z,u=b.x-from.x,v=b.z-from.z;
        const t=Math.min(1,Math.max(0,(dx*u+dz*v)/(dx*dx+dz*dz)));
        safe(Math.hypot(u-dx*t,v-dz*t));
        from=to;
      }
    }
  }
});

test("ordinary daily rewards exclude the dangerous edge, first kills and extra bodies",()=>{
  const g=run(),totals={};
  for(const home of Object.keys(paths)){
    const sum=totals[home]={regular:{},danger:{},first:{}};
    for(const m of g.state.mobs){
      if(m.member||m.site.home!==home)continue;
      const a=m.site;
      assert.ok(a.sector,a.id);
      const qty=g.reward(m).qty;
      if(!qty)continue;
      const row=a.firstOnly?sum.first:a.hazard?sum.danger:sum.regular;
      row[a.loot]=(row[a.loot]||0)+qty*(a.firstOnly?1:a.charges);
      if(a.firstOnly){
        g.state.defeated[a.id]++;
        assert.equal(g.reward(m).qty,0);
      }
    }
  }
  // Raw bag units. One bud is five HP. Ratings are points, not percentages.
  assert.deepEqual(totals,{
    port:{regular:{salt:110,bud:240,dew:20,mana:340,focus:144},danger:{mana:72},first:{}},
    guild:{regular:{salt:122,bud:330,dew:26,mana:699,focus:166,keen:46,guard:48,dodge:40,resist:20},danger:{mana:100,bud:56},first:{}},
    plorant:{regular:{salt:156,bud:352,dew:14,mana:782,focus:248},danger:{bud:96,mana:160},first:{focus:4,bud:2,mana:4}},
    "north-ebisdo":{regular:{salt:170,bud:464,dew:20,mana:1212,focus:304},danger:{salt:48,mana:240,bud:120},first:{}}
  });
  assert.equal(g.gainLabel("bud",1),"生命 +5");
  assert.equal(g.gainLabel("mana",1),"魔力 +1%");
  for(const key of ["keen","guard","dodge","resist"])assert.match(g.gainLabel(key,3),/值 \+3$/);
});

test("南湾同类晶簇的收益随耐久递增，起点给小额生命，单颗魔力不超过 9%",()=>{
  const g=run();
  const crystals=g.state.mobs.filter(m=>m.site.home==="port"&&m.site.resource&&m.site.kind==="crystal");
  const tiers={
    mana:[[45,2],[50,2],[85,4],[95,5],[120,6],[135,6],[150,7],[165,8],[175,8],[205,9],[220,9]],
    bud:[[50,2],[80,2],[85,2],[125,3],[150,4],[180,5],[210,6],[220,7],[230,8]]
  };
  for(const [loot,rows] of Object.entries(tiers)){
    const table=new Map(rows);
    const points=crystals.filter(m=>m.site.loot===loot);
    let total=0;
    for(const m of points){
      const n=g.reward(m).qty;
      assert.equal(n,table.get(m.maxHp),m.site.id);
      total+=n*m.site.charges;
    }
    assert.equal(total,loot==="mana"?164:78);
  }
});

test("风车高坡两颗矿的奖励预览、采集入袋和实际魔力一致",()=>{
  const g=run(),s=g.state;
  for(const [id,hp,n] of [["vein-mill",150,7],["lane-p-088",175,8]]){
    const m=s.mobs.find(m=>m.site.id===id),before=g.stats().magic,bag=s.bag.mana||0;
    assert.equal(m.hp,hp);
    assert.equal(g.gainLabel(m.site.loot,g.reward(m).qty),"魔力 +"+n+"%");
    Object.assign(s.player,{x:m.x,z:m.z+1.55,shotCd:0,inv:35});
    for(let i=0;i<1800&&!m.dead;i++)g.step(1/60);
    assert.ok(m.dead,id);
    for(let i=0;i<65;i++)g.step(1/60);
    assert.equal(s.bag.mana-bag,n);
    assert.ok(Math.abs(g.stats().magic-before-n/100)<1e-8);
  }
});

test("a charged attack uses a full beat, not a follow-up hit at the same instant",()=>{
  const g=run(),s=g.state,m=s.mobs.find(m=>m.site.id==="west-pack");
  assert.equal(g.stats().enemyDefense,.5);
  assert.equal(g.stats().moveSpeed,6);
  for(const a of g.catalogue.world.sites){
    if(a.resource)continue;
    assert.ok(a.interval>=3.4&&a.windup>0&&a.windup<a.interval,a.id);
    assert.ok(a.breakWindow>0,a.id);
    if(a.special)assert.ok(a.warning>=1&&a.heavyCd>=a.interval,a.id);
  }
  // Observe enough attacks for a heavy-light cycle without killing the observer.
  Object.assign(s.player,{x:m.x,z:m.z+3,inv:35});
  let last=null,heavy=0,light=0,previousImpact=0;
  for(let i=0;i<1500;i++){
    g.step(1/60);
    if(!m.action||m.action===last)continue;
    const a=last=m.action,impact=a.at+a.duration;
    if(m.warn){heavy++;assert.equal(a.duration,m.site.warning);}
    else {light++;assert.equal(a.duration,m.site.windup);}
    if(previousImpact)assert.ok(impact-previousImpact>=m.site.interval-.04);
    previousImpact=impact;
  }
  assert.ok(heavy>=2&&light>=2);
});

test("one dodge clears the same fan without counting as a hit or blocking the next wave",()=>{
  const g=run(),s=g.state,p=s.player,volley={spent:false};
  const contact=token=>{
    s.shots.push({x:p.x,z:p.z,dx:0,dz:0,life:1,power:10,volley:token});
    g.step(1/60);
  };
  const hp=p.hp;
  assert.ok(g.roll({x:0,z:-1}));
  contact(volley);
  assert.equal(volley.evaded,true);
  assert.equal(volley.spent,false);
  for(let j=0;j<30;j++)g.step(1/60);
  contact(volley);
  assert.equal(p.hp,hp);
  contact({spent:false});
  assert.equal(s.lastIncoming.damage,10);
  assert.equal(p.hp,hp-10+g.stats().regen/60);
});

test("clock tower keeps two safe lateral exits across all three volleys",()=>{
  for(const phase of [0,1,2])for(const side of [-1,1]){
    const g=run(),s=g.state,p=s.player,m=s.mobs.find(a=>a.site.id==="rift");
    Object.assign(p,{x:m.x,z:m.z+2.25,shotCd:10});
    Object.assign(m,{hp:Math.floor(m.maxHp*(.99-phase/3)),heavyCd:0,cd:1,aggressive:true});
    let rolled=false,rays=0;
    for(let i=0;i<222;i++){
      g.step(1/60);
      if(m.warn&&!rolled&&m.windup<.18)rolled=g.roll({x:side,z:0});
      rays=Math.max(rays,s.shots.length);
    }
    assert.ok(rolled&&side*(p.x-m.x)>5);
    assert.equal(rays,9+6*phase);
    assert.equal(p.hp,g.stats().maxHp);
    assert.equal(s.deaths,0);
  }
});

test("a homing shot cannot U-turn into a timed sidestep, but tracks a walk or early roll",()=>{
  for(const [distance,roll,hit] of [[2.5,true,false],[2.5,false,true],[12,true,true]]){
    const g=run(),s=g.state,p=s.player;
    const shot={x:p.x,z:p.z-distance,dx:0,dz:15,speed:15,life:4,power:20,homing:true};
    s.shots.push(shot);
    if(roll)assert.ok(g.roll({x:1,z:0}));
    else g.setMovement({x:1,z:0});
    for(let j=0;j<80;j++)g.step(1/60);
    assert.equal(!!shot.lostTarget,!hit);
    assert.equal(p.hp<g.stats().maxHp,hit);
    if(!hit)assert.equal(shot.dx,0);
  }
});
