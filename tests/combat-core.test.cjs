"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {readFileSync}=require("node:fs"),{join}=require("node:path"),vm=require("node:vm");

// Exercise the combat system without a browser, world, renderer or global hero.
const math=Object.create(Math);
math.random=()=>assert.fail("战斗随机数应由会话提供");
const logic=["core/skills","core/attacks","combat"].map(name=>readFileSync(join(__dirname,"../coast",name+".js"),"utf8")).join("\n");
const combat=vm.runInNewContext(logic+"\nCoastCombat",{Math:math});

function body(x,z){
  return {x,z,hp:1000,contactIndex:0,site:{name:"靶",size:1,kind:"crab"}};
}
function arena(mobs,hero="ric"){
  const p={x:0,z:0,shotCd:0,stunUntil:0,sequence:0,dirX:0,dirZ:1};
  const state={time:0,running:true,manual:{x:0,z:0},weapon:"blade",orbs:["prism"],
    bolts:[],fields:[],projectiles:[],effects:[],shots:[],shake:0,litBuckets:{},bestHit:0};
  const weapon={tags:["basic"],range:7.2,trick:true,boltSpeed:40,windup:.14,pierceCount:5,pierceWidth:.2};
  const sheet={weapon,attackInterval:.6,sCritRate:.5,orbChance:.25};
  const hits=[],orbRolls=[],rays=[],rolls=[];
  const live={
    campaign:{hero},rules:{formula:{windupCap:80},combat:{disengageTime:3,breakTime:5}},
    rift:{colors:{},critChance:()=>0,resolveDamage:(_st,_action,{power})=>({damage:Math.round(100*power),poise:1,spent:0})}
  };
  const session={
    get campaign(){return live.campaign;},get rift(){return live.rift;},
    get rules(){return live.rules;},get career(){return live.career;},
    random:()=>rolls.shift()??.9
  };
  const system=combat.create({
    session,state,p,mobs,trial:true,flags:{},stats:()=>sheet,available:m=>m.hp>0,
    target:()=>mobs[0],incapacitated:()=>false,inSight:()=>true,canCast:()=>true,
    dist:(a,b)=>Math.hypot(a.x-b.x,a.z-b.z),clearShot:from=>{rays.push([from.x,from.z]);return true;},
    fx(kind,x,z,opts){const e={kind,x,z,at:state.time,...opts};state.effects.push(e);return e;},
    gainOrb(chance){orbRolls.push(chance);},removeOrb:i=>state.orbs.splice(i,1),save(){},
    onHit:result=>hits.push(result)
  });
  return {system,p,state,live,hits,orbRolls,rays,rolls};
}

test("折射弹 · 枪口动画、翻滚和跨过折射点的大步长不改变三段穿透与回珠",()=>{
  function shoot(render,steps){
    // For an upward shot in a radius-five domain the two nodes are
    // (4.8,-1.4) and (-4,3). The last dummy is only on the muzzle's visual arc.
    const mobs=[body(0,5),body(2.4,-.7),body(.4,.8),body(-2,4),body(2.4,1.3)];
    const {system,p,state,orbRolls,rays}=arena(mobs);
    p.domain={x:0,z:0,radius:5};
    assert.equal(system.basic(),true);
    state.time=p.swing.delay;
    system.connect(p.swing);
    const launch=state.time,cue=p.pulse;
    p.x=10;p.z=11;p.domain=null;
    if(render)cue.origin=[0,1.5,4];
    for(const dt of steps){state.time=launch+dt;system.stars();}
    assert.equal(state.bolts.length,0);
    assert.equal(cue.trick.bounces,2);
    assert.equal(cue.trick.bonus,.3);
    assert.deepEqual(orbRolls,[.25]);
    assert.deepEqual(rays,[[0,0],[0,0],[0,0]]);
    return mobs.map(m=>1000-m.hp);
  }
  const expected=[130,100,115,130,0];
  assert.deepEqual(shoot(false,[.32]),expected);
  assert.deepEqual(shoot(true,[.04,.13,.24,.32]),expected);
});

test("施法 · 切换后的技能、职业、规则和随机流即时生效，特效加成不会回写伤害",()=>{
  const m=body(0,3),peer=body(1,3);
  Object.assign(m,{maxSt:1,st:1,red:0});
  const {system,p,state,live,hits,rolls}=arena([m,peer],"haart");
  const skill={id:"R04",name:"快速拔枪",tags:[],range:6,shape:"fan",shock:true,
    cost:["ice"],hits:1,delay:.1,recovery:.2};
  const events=[];
  live.campaign={hero:"ric",ric:true};
  live.career={api:{activeSkill:()=>skill},refund:()=>events.push("refund"),inCombat:()=>false,
    recordCast:token=>events.push(token.card.id),onBreak:()=>events.push("break")};
  live.rules={combat:{disengageTime:7,breakTime:8}};
  live.rift={...live.rift,aim:()=>({x:m.x,z:m.z,ux:0,uz:1}),ticks:()=>1,
    contains:(_sk,_o,b)=>b===m,critChance:()=>.5};
  state.aim={i:3,since:0};
  assert.equal(system.cast(0,3),true);
  assert.deepEqual(state.orbs,[]);
  state.time=.08;system.spells(.08);
  const cue=p.gesture.cue.paths[0];
  assert.equal(cue.bonus,.3);
  cue.bonus=9;
  rolls.push(.1,.2,.3);
  state.time=.11;system.spells(.03);
  assert.deepEqual(rolls,[]);
  assert.equal(hits[0].source,skill.name);
  assert.equal(hits[0].superCrit,true);
  assert.equal(hits[0].damage,130);
  assert.equal(hits.length,1);
  assert.equal(peer.hp,1000);
  assert.equal(m.broken,8);
  assert.equal(state.dangerUntil,state.time+7);
  assert.deepEqual(events,["refund","R04","break"]);
});
