"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const files=["platform","config/tables-data","config/table-codec","grande","guild-kit","guild-frontier",
  "guild-guide","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs")];
const source=files.map(name=>new vm.Script(fs.readFileSync(path.join(__dirname,"..","coast",name+".js"),"utf8"),{filename:name+".js"}));

// Every run starts a fresh campaign with real stats, recipes, projectiles, hit
// frames, telegraphs and cooldowns. Only the target is isolated. In particular,
// no monster HP, elemental relation, orb roll, invulnerability or damage is forced.
function arena(hero){
  let seed;
  const math=Object.create(Math);
  math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const c={URLSearchParams,location:{search:"?run=tempo&hero="+hero},Math:math};
  c.window=c;vm.createContext(c);for(const script of source)script.runInContext(c);
  const {Expedition,CoastTuning,Rift,Coast,Grande}=vm.runInContext("({Expedition,CoastTuning,Rift,Coast,Grande})",c);
  return function fight(id,{atk=16,bud=6,mana=0,focus=0,dew=0,weapon=Grande.primary,
    skills=[],level=1,stock=2,evadeBasic=false,burst=1,delay=0,random=94}={}){
    seed=random;
    const g=Expedition.create({trialProfile:CoastTuning.defaults()});
    assert.ok(Object.values(g.gm.flags).every(flag=>!flag));
    const s=g.state,p=s.player,m=s.mobs.find(t=>t.site.id===id);
    s.mobs.splice(0,s.mobs.length,m);
    for(const [k,v] of Object.entries({salt:atk-10,bud,mana,focus,dew}))assert.ok(g.gm.setResource(k,v),k);
    g.switchWeapon(weapon);assert.equal(s.weapon,weapon);
    const deck=skills.length?skills.map(code=>Rift.index(code)):[Rift.starter];
    g.gm.unlockCards();s.deck=deck;g.gm.emptyOrbs();
    for(const i of Rift.order)s.unlockedSkills[i]=deck.includes(i);
    for(const i of deck)s.cards[Rift.skills[i].id].level=level;
    for(let j=0;j<stock;j++)g.gm.addOrb(Rift.skills[deck[Math.floor(j/3)%deck.length]].cost[0]);

    for(let a=0;a<360;a+=30){
      const x=m.x+2.25*Math.sin(a*Math.PI/180),z=m.z+2.25*Math.cos(a*Math.PI/180);
      if(Coast.walkable(x,z,true)){p.x=x;p.z=z;if(g.target()===m)break;}
    }
    assert.equal(g.target()?.site.id,id);
    const windows=[];
    let ready=delay,used=0,casts=0,broken=false,hit,shots=0;
    for(let j=0;j<100*60&&!m.dead&&!s.deaths;j++){
      const dx=m.x-p.x,dz=m.z-p.z,d=Math.hypot(dx,dz),range=g.stats().range;
      const swing=m.action;
      const melee=swing?.pending&&!m.site.ranged&&swing.at+swing.duration-s.time<.1;
      const shot=s.shots.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<2.45);
      if(!p.roll&&!p.rollCd&&(m.warn&&m.windup<.14||evadeBasic&&(melee||shot)))g.roll({x:dx,z:dz});
      if(id==="chime"){
        const retreat=swing?.pending&&d<4.15||d<3.4;
        const sign=retreat?-1:d>3.85?1:0;
        s.manual={x:sign*dx/d,z:sign*dz/d};
      }else if(range<4)s.manual=d>range*.9?{x:dx/d,z:dz/d}:{x:0,z:0};
      const domain=s.fields.some(f=>f.sk.id==="R01"&&f.t<f.sk.duration);
      const spend=broken?used<burst:m.red<.01&&!domain;
      if(spend&&!p.roll&&ready<=s.time&&!p.swing?.pending&&(!p.shotCd||p.shotCd>.32)){
        for(const i of deck){
          if(Rift.skills[i].barrier&&(p.barrierTime||d>3.8||broken&&deck.length>2))continue;
          if(broken&&Rift.skills[i].id==="R01"&&m.site.element==="dark")continue;
          if(!g.begin(i)||!g.cast(m.x,m.z))continue;
          casts++;if(broken)used++;
          ready=s.time+.85;break;
        }
      }
      if(p.swing?.connected&&hit!==p.swing){hit=p.swing;shots++;}
      g.step(1/60);
      if(!broken&&m.broken>0){
        used=0;windows.push({remaining:Math.round(100*m.hp/m.maxHp),hp:p.hp,casts,shots});
      }
      broken=m.broken>0;
    }
    assert.equal(s.deaths,0,id+" did not survive");assert.ok(m.dead,id+" survived");
    return {windows,hp:p.hp,seconds:s.time,casts};
  };
}

test("左轮 100% / 90% 击溃 与 3 珠聚爆弹 55 · 16 攻和 17 攻下的首轮剩余生命及普攻次数",()=>{
  const duel=arena("knibbs");
  for(const [id,shots,remain16,remain17] of [["dock-stag",2,71,69],["dock-salt",4,55,53],["west-line-0",3,77,76]]){
    const {windows:[first,...rest]}=duel(id,{dew:id==="west-line-0"?2:0});
    const bay=id==="west-line-0";
    assert.equal(first.shots,shots);assert.equal(first.casts,1);
    assert.equal(first.remaining,remain16,id);
    const next=duel(id,{atk:17,dew:bay?2:0}).windows;
    assert.equal(next.length,1);assert.equal(next[0].remaining,remain17,id);
    assert.equal(next[0].shots,first.shots);assert.equal(next[0].casts,first.casts);
    assert.equal(rest.length,0);
  }
});
test("雷克出酒馆即可靠暗领域克制光系影鼠，遇到同系抵抗需要更多刀数与耗时",()=>{
  const duel=arena("ric");
  const a=duel("patrol-1",{delay:.65,atk:15,mana:12});
  const b=duel("patrol-2",{delay:.65,atk:15,mana:12});
  const weak=duel("patrol-0",{delay:.65,atk:15,mana:12});
  assert.equal(a.windows.length,1);assert.equal(b.windows.length,1);
  assert.equal(a.windows[0].casts,1);assert.equal(b.windows[0].casts,1);
  assert.equal(a.windows[0].remaining,81);
  assert.ok(weak.windows[0].shots<a.windows[0].shots);
  assert.ok(weak.seconds<a.seconds);
  assert.ok(b.windows[0].shots>a.windows[0].shots);
  assert.ok(b.seconds>a.seconds);
});
test("双湾、风车、暗巷、集市和长阶，节制用珠的参考面板能完成击溃并存活",()=>{
  const n=arena("knibbs"),r=arena("ric");
  const bay={atk:18,bud:7,mana:0,focus:0,dew:1,evadeBasic:true};
  const mid={atk:22,bud:9,mana:4,focus:2,dew:2};
  const upper={atk:38,bud:25,mana:34,focus:7,dew:2,level:2};
  for(const [duel,id,cfg] of [
    [n,"west-pack",bay],
    [n,"east-pack",{...mid,skills:["N01","N02"]}],
    [n,"cliff-mill",{...upper,skills:["N02","N01","N03"]}],
    [r,"alley",{atk:22,bud:10,mana:19,focus:6,dew:0,delay:1.5}],
    [r,"market",{atk:33,bud:13,mana:22,focus:10,dew:1,skills:["R01","R02"],delay:1.5}],
    [r,"stairs",{atk:46,bud:28,mana:43,focus:17,dew:7,level:2,skills:["R01","R02"],delay:1.5}]
  ]){
    const {windows}=duel(id,{...cfg,evadeBasic:true});
    const expected={"east-pack":3,alley:1,market:1,stairs:3};
    assert.equal(windows.length,expected[id]??2,id+" "+JSON.stringify(windows));
    assert.ok(windows.at(-1).hp>0);
  }
  // Spending extra casts during BREAK finishes a fight early. No mandatory phase or HP gate.
  const times=burst=>[24,60,84,94,162].reduce((sum,random)=>
    sum+n("west-pack",{...bay,random,stock:6,burst}).seconds,0);
  assert.ok(times(Infinity)<times(1));
});
test("关底回访，正常耗珠、闪预警，比较击溃窗口单发和连发",()=>{
  for(const [hero,id,skills] of [["knibbs","chime",["N01","N02","N03"]],["ric","rift",["R03","R04","R02"]]]){
    const panel=id==="rift"?{atk:98,bud:74,mana:148,focus:76,dew:15}:{atk:41,bud:41,mana:81,focus:37,dew:5};
    const duel=arena(hero);
    // Independent draws may delay one particular burst. Compare the same
    // five streams for both strategies over the complete encounter.
    let pacedTime=0,burstTime=0,pacedCount=0,burstCount=0;
    for(const random of [24,60,84,94,162]){
      const fight=burst=>duel(id,{...panel,level:3,skills,stock:9,burst,random});
      const paced=fight(1),burst=fight(Infinity);
      assert.ok(paced.windows.length>=(id==="rift"?2:4)&&paced.windows.length<=7,id);
      assert.ok(burst.windows.length>=1&&burst.windows.length<=7,id);
      pacedCount+=paced.windows.length;burstCount+=burst.windows.length;
      assert.ok(paced.hp>0&&burst.hp>0);
      pacedTime+=paced.seconds;burstTime+=burst.seconds;
    }
    assert.ok(burstTime<pacedTime,id+" "+burstTime+" vs "+pacedTime);
    assert.ok(burstCount<pacedCount,id+" "+burstCount+" vs "+pacedCount);
  }
});
