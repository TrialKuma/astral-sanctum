"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");
// Only readiness signals are needed for the headless simulation. No substitute
// mesh or alternate combat implementation is registered on a game page.
const wild={has:()=>true,loaded:()=>true};
const b=boot({wild}),{Coast:c,Expedition,CoastTuning,ctx}=b;
ctx.TideFauna=wild;
const defs={
  windram:["lusgate","Ram_Charge",1.1,.4,.7,"swift"],
  lanternmoth:["plorant","Pollen_Rain",1.4,.3,.8,"mana"],
  shaleclaw:["guild","Shale_Sweep",.9,.3,.7,"guard"],
  tidebill:["port","Bill_Thrust",.8,.2,.6,"resist"]
};
const den=(g,k,n=1)=>g.state.mobs.find(m=>m.site.id==="wild-"+k+"-"+n);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function trial(){
  const g=Expedition.create({trialProfile:CoastTuning.defaults()});
  g.gm.unlockTravel();
  g.gm.setFlag("stopBasic",true);
  g.gm.setFlag("stopRegen",true);
  return g;
}
function advance(g,until,seconds=5){
  for(let i=0;i<seconds*60&&!until();i++)g.step(1/60);
  assert.ok(until(),"未在 "+seconds+" 秒内完成 · "+until);
}
function approach(g,m){
  g.gm.encounter(m.site.id,"locate");
  g.gm.recover();
  assert.equal(g.zone(),m.site.home);
  assert.equal(g.target(6)?.site.id,m.site.id);
  advance(g,()=>m.warn);
  return m.action;
}
test("模型未发布时没有点位，解码未完成时不可攻击也不追人",()=>{
  const v=boot({wild:{has:s=>s.kind==="tidebill",loaded:()=>false}});
  assert.ok(!v.Coast.bySite.has("wild-windram-1"));
  const g=v.Expedition.create({trialProfile:v.CoastTuning.defaults()}),m=den(g,"tidebill");
  g.gm.encounter(m.site.id,"locate");
  assert.equal(g.available(m),false);
  for(let i=0;i<20;i++)g.step(.15);
  assert.equal(m.aggressive,false);
  assert.equal(m.hp,m.maxHp);
  assert.equal(g.state.player.hp,g.stats().maxHp);
  assert.equal(g.target(),null);
});
test("原有四种野怪点位与地标共用首鹭，避开信标、城门、观灯处和南路",()=>{
  const g=trial(),mobs=g.state.mobs.filter(m=>m.site.wild&&!m.site.pasture);
  assert.ok(g.state.court&&g.state.arch&&g.supplies);
  assert.equal(new Set(mobs.map(m=>m.site.id)).size,mobs.length);
  assert.equal(mobs.filter(m=>m.site.id==="wild-tidebill-1").length,1);
  assert.equal(mobs.length,12);
  assert.equal(g.state.mobs.filter(m=>m.site.wild&&!m.member).length,ctx.WildEncounters.sites.length);
  for(const m of mobs){
    const s=m.site;
    assert.equal(s.home,defs[s.kind][0]);
    assert.equal(c.district(s.x,s.z).id,s.home,s.id);
    assert.ok(!s.gate&&!s.elite&&!s.isBoss&&!s.resource&&!m.group&&!s.unlockSkill);
    assert.equal(s.loot,defs[s.kind][5]);
    assert.equal(s.charges,ctx.GrandeData.formulas.normalDaily);
    assert.ok([s.power,m.maxHp,m.maxSt].every(n=>n>0&&n%10===0));
    for(const q of [...c.waypoints,...c.forges,...g.wayposts.points]){
      assert.ok(dist(s,q)>s.leash,s.id+" · "+q.id);
    }
    assert.ok(c.walkable(s.x,s.z)&&!g.supplies.blocks(s.x,s.z));
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      const q={x:s.x+2*Math.cos(a),z:s.z+2*Math.sin(a)};
      if(c.walkable(q.x,q.z))assert.ok(c.clear(q,m),s.id);
    }
  }
  const ram=den(g,"windram");
  assert.ok(ram.site.notice<=7.5);
  Object.assign(g.state.player,{x:-811,z:808});g.state.arch.settle();
  for(let i=0;i<30;i++)g.step(.1);
  assert.ok(!ram.aggressive&&!ram.action);
  assert.equal(dist(ram,ram.site),0);
});
test("普通档不接受野怪预览参数，独立试跑从警戒外进入，原地等候不受伤",()=>{
  b.storage.clear();
  const regular=Expedition.create(),r=regular.state.player,at=[r.x,r.z];
  regular.visitPreview("at-wild-shaleclaw-1");
  assert.deepEqual([r.x,r.z],at);
  assert.equal(regular.canTravel("guild"),false);
  const alt=boot({wild,kit:"full",run:"wildsafe"});
  alt.ctx.TideFauna=wild;
  const g=alt.Expedition.create(),s=g.state,p=s.player;
  for(const m of s.mobs.filter(m=>m.site.wild&&!m.member)){
    const id=m.site.id;
    g.visitPreview("at-"+id);
    assert.equal(g.zone(),m.site.home,id);
    assert.ok(g.available(m)&&g.inSight(m)&&dist(p,m)>=11,id);
    assert.ok(!g.supplies.blocks(p.x,p.z),id);
    for(let n=0;n<30;n++)g.step(.1);
    assert.equal(p.hp,g.stats().maxHp,id);
    assert.ok(!s.mobs.some(v=>v.aggressive),id);
    assert.ok(!s.lastIncoming,id);
  }
});
test("铜轨外坡只传铜矿外观，沿用晶石矿场的武器范围、时序和掉落",()=>{
  const g=trial(),rock=den(g,"shaleclaw"),copper=den(g,"shaleclaw",2);
  assert.equal(rock.site.ecotype,undefined);
  assert.equal(copper.site.ecotype,"copper");
  assert.equal(c.bySite.get(copper.site.id).ecotype,"copper");
  assert.equal(g.state.mobs.filter(m=>m.site.ecotype==="copper").length,1);
  assert.deepEqual([rock.site.size,rock.site.labelHeight],[1.18,1.82*1.18]);
  assert.deepEqual([rock.site.hp,rock.site.power,rock.site.reach],[1600,40,3.35]);
  assert.ok(g.state.mobs.every(m=>!m.site.wild||m.site.pasture||m.site.kind==="shaleclaw"||m.site.size===1));
  for(const key of ["kind","type","size","labelHeight","reach","notice","leash","interval","moveSpeed","hp","poise","power","loot","amount","monsterId"]){
    assert.equal(copper.site[key],rock.site[key],key);
  }
  const cast=m=>{
    const {name,duration,active,recovery,area}=approach(g,m);
    const {shape,radius,halfAngle,ox,oz,ux,uz}=area;
    assert.deepEqual([shape,radius,halfAngle],["fan",3.35,Math.PI/3]);
    const front=d=>ctx.WildEncounters.covers(area,{x:ox+d*ux,z:oz+d*uz});
    assert.ok(front(3.34)&&!front(3.36));
    g.gm.encounter(m.site.id,"reset");
    return [name,duration,active,recovery,shape,radius,halfAngle];
  };
  assert.deepEqual(cast(copper),cast(rock));
});
test("普通新档保留主线锁，同一只怪可在原生地表与海岬间近战",()=>{
  b.storage.clear();
  const g=Expedition.create(),s=g.state;
  const badger=den(g,"shaleclaw"),moth=den(g,"lanternmoth",2);
  assert.equal(g.available(badger),false);
  assert.equal(g.available(moth),false);
  assert.equal(g.available(den(g,"windram")),true);
  assert.equal(g.available(den(g,"tidebill")),true);
  s.defeated.chime=1;
  assert.equal(g.available(badger),true);
  assert.equal(g.available(moth),false);
  s.defeated.rift=1;
  assert.ok(g.available(moth));
  for(const [m,x,z] of [[den(g,"windram",2),-1045,716],[moth,-1463,501]]){
    Object.assign(s.player,{x,z});
    s.arch.settle();
    assert.ok(c.walkable(x,z));
    assert.ok(g.inSight(m));
    assert.equal(g.target()?.site.id,m.site.id);
    s.bag.salt=100000;
    advance(g,()=>m.dead);
    assert.equal(s.defeated[m.site.id],1);
  }
});
for(const [kind,[,name,wind,active,recovery]] of Object.entries(defs)){
  test(kind+" · 锁定攻击区、完整前摇、命中一次、收势与躲避",()=>{
    const g=trial(),s=g.state,p=s.player,m=den(g,kind),a=approach(g,m);
    assert.deepEqual([a.name,a.duration,a.active,a.recovery],[name,wind,active,recovery]);
    assert.equal(m.warn,a.area);
    assert.ok(ctx.WildEncounters.covers(a.area,p));
    const before=p.hp;
    advance(g,()=>a.release!==null);
    assert.ok(Math.abs(a.release-a.at-wind)<.017);
    advance(g,()=>s.time>=a.release+active+.05);
    assert.equal(before-p.hp,s.lastIncoming.damage);
    assert.equal(s.lastIncoming.raw,m.site.power);
    assert.equal(m.action,a);
    advance(g,()=>m.action!==a);
    assert.equal(m.step,1);
    assert.equal(m.dash,null);
    assert.ok(s.time>=a.release+active+recovery);
    g.gm.encounter(m.site.id,"reset");
    const evade=approach(g,m),w=evade.area,lock=[w.x,w.z,w.ux,w.uz];
    g.setMovement(kind==="shaleclaw"?{x:w.ux,z:w.uz}:{x:w.uz,z:-w.ux});
    advance(g,()=>!ctx.WildEncounters.covers(w,p));
    g.setMovement({x:0,z:0});
    advance(g,()=>evade.release!=null&&s.time>=evade.release+active);
    assert.deepEqual([w.x,w.z,w.ux,w.uz],lock);
    assert.equal(p.hp,before);
  });
  test(kind+" · 破韧打断，脱战回巢，正常攻击击杀",()=>{
    const g=trial(),s=g.state,m=den(g,kind);
    approach(g,m);
    assert.ok(g.gm.encounter(m.site.id,"break"));
    assert.ok(m.broken>0&&!m.action&&!m.warn&&!m.dash);
    g.gm.encounter(m.site.id,"reset");
    approach(g,m);
    g.setMovement({x:0,z:1});
    advance(g,()=>!m.aggressive);
    g.setMovement({x:0,z:0});
    assert.ok(!m.warn&&!m.dash&&!m.action);
    advance(g,()=>!m.returning);
    assert.ok(dist(m,m.site)<.01);
    g.gm.encounter(m.site.id,"locate");
    g.gm.setResource("salt",100000);g.gm.setFlag("stopBasic",false);
    advance(g,()=>m.dead);
    assert.equal(m.fall,s.time);
    assert.equal(s.defeated[m.site.id],1);
    assert.equal(m.used,1);
    assert.equal(s.drops.filter(q=>q.source===m.site.id).length,1);
    assert.ok(!g.available(m));
  });
}
test("击退使身体离开已锁定的攻击区时中止蓄力，原位不再判伤",()=>{
  const g=trial(),s=g.state,m=den(g,"shaleclaw"),a=approach(g,m);
  m.x+=a.area.uz;m.z-=a.area.ux;
  g.step(1/60);
  assert.equal(m.warn,null);
  assert.equal(m.action,null);
  assert.equal(m.windup,0);
  advance(g,()=>s.time>a.at+a.duration+.1);
  assert.equal(a.release,null);
  assert.ok(!s.lastIncoming);
});
test("惑乱延长本次剩余读条，转打同伴时撤销已锁定的攻击",()=>{
  const g=trial(),s=g.state,m=den(g,"windram");
  const a=approach(g,m);
  const peer=den(g,"windram",2);
  for(let i=0;i<21;i++)g.step(1/60);
  const before=m.windup;
  m.puppetUntil=s.time+2;m.puppetNextHit=s.time+.35;
  g.step(1/60);
  assert.ok(Math.abs(m.windup-2*before+1/60)<.0001);
  assert.equal(a.duration,a.area.duration);
  Object.assign(peer,{x:m.x+1,z:m.z});
  g.step(1/60);
  assert.equal(m.warn,null);
  assert.equal(m.action,null);
  assert.equal(m.dash,null);
  assert.equal(a.release,null);
});
test("玩家倒下后敌人停止追击，回营与恢复期间不会继续受伤",()=>{
  const g=trial(),s=g.state,m=den(g,"tidebill");
  approach(g,m);
  s.player.hp=1;
  advance(g,()=>s.fallenAt!==null);
  assert.ok(!m.aggressive&&!m.action&&!m.warn);
  advance(g,()=>s.fallenAt==null&&s.recoverUntil==null,7);
  assert.equal(s.player.hp,g.stats().maxHp);
  assert.equal(s.deaths,1);
  assert.equal(m.used,0);
});
test("刷新前耗尽当天次数，跨日恢复后不再结算先前击杀",()=>{
  const g=trial(),s=g.state,m=den(g,"windram"),{id,charges}=m.site;
  g.gm.setResource("salt",100000);
  g.gm.setFlag("stopBasic",false);
  g.gm.encounter(id,"locate");
  for(let i=1;i<=charges;i++){
    advance(g,()=>m.dead);
    assert.equal(m.used,i);
    assert.equal(m.remaining,charges-i);
    assert.equal(s.defeated[id],i);
    assert.ok(s.cooldowns[id]>s.time);
    s.cooldowns[id]=s.time;g.step(1/60);
    assert.equal(m.dead,i===charges);
  }
  const drops=s.drops.length;
  g.gm.resetDay();
  assert.equal(s.drops.length,drops);
  assert.equal(s.defeated[id],charges);
  assert.equal(m.used,0);
  assert.equal(m.remaining,charges);
  assert.ok(!m.dead&&!m.warn&&!m.dash&&!m.action);
});
test("旧档首次遭遇，击杀落袋中途重读两次不重复，刷新次数和章节进度保持",()=>{
  b.storage.clear();
  const old=boot({storage:b.storage}).Expedition.create();
  assert.ok(!old.state.mobs.some(v=>v.site.wild));
  old.state.bag.salt=100000;old.state.bag.resist=9;
  old.save();
  const g=Expedition.create();
  assert.equal(g.state.bag.resist,9);
  const m=den(g,"tidebill"),id=m.site.id;
  assert.equal(g.state.defeated[id],0);
  Object.assign(g.state.player,{x:m.x+2,z:m.z});
  advance(g,()=>m.dead);
  assert.equal(g.state.drops.find(d=>d.source===id).qty,1);
  assert.equal(g.state.bag.resist,9);
  const after=Expedition.create();
  assert.equal(after.state.defeated[id],1);
  assert.ok(den(after,"tidebill").dead);
  assert.equal(den(after,"tidebill").remaining,m.site.charges-1);
  assert.ok(after.state.cooldowns[id]>0);
  advance(after,()=>after.state.drops.length===0);
  after.save();
  const again=Expedition.create();
  assert.equal(again.state.bag.resist,10);
  assert.equal(again.state.drops.length,0);
  assert.equal(again.state.defeated[id],1);
  assert.equal(again.canTravel("guild"),false);
  assert.ok(!again.opened());
  again.state.cooldowns[id]=again.state.time;
  again.step(1/60);
  assert.equal(den(again,"tidebill").dead,false);
  assert.equal(den(again,"tidebill").remaining,m.site.charges-1);
});
test("既有怪物 CSV 可热导和导出，野外生物不占用项目表键",()=>{
  const g=trial(),lab=b.GrandeTablesLab;
  const old=lab.exported("monsters");
  assert.ok(!old.includes("wild-"));
  g.applyBalance(lab.apply(ctx.GrandeData),true);
  assert.equal(lab.exported("monsters"),old);
  assert.equal(den(g,"shaleclaw").site.name,"页岩獾");
});

// Ordinary journal, no GM or preview privileges. Start at the actual camp,
// then steer over the city survey like the player, including bends and steps.
function pastureGame(){
  b.storage.clear();
  const g=Expedition.create(),s=g.state;
  assert.equal(g.gm,null);
  assert.ok(g.warpToZone("lusgate"));
  assert.ok(s.arch.active&&s.arch.outside&&!g.canTravel("guild"));
  return g;
}
function hike(g,path,until=()=>false){
  const p=g.state.player,r=c.byId.get("lusgate"),walked=[];
  for(const dest of path){
    const x=dest.x+r.x,z=dest.z+r.z;
    let d,tries=0;
    while((d=Math.hypot(p.x-x,p.z-z))>.035&&!until()){
      assert.ok(++tries<500,"牧坡路线受阻 "+x+","+z);
      g.setMovement({x:x-p.x,z:z-p.z});
      g.step(Math.min(1/30,d/g.stats().moveSpeed));
      assert.ok(g.state.arch.outside&&p.hp>0);
    }
    if(until())break;
    walked.push(dest);
  }
  g.setMovement({x:0,z:0});
  return walked;
}
const pasturePath=m=>{
  const r=c.byId.get("lusgate");
  const path=ctx.SunWalk.terrain.route(...r.camp,m.site.x-r.x,m.site.z-r.z);
  assert.ok(path?.length,m.site.id);
  return path;
};
test("卢城三片牧坡，普通营地步行到全部七处，脱战归位，避开马道和房门",()=>{
  const roster=pastureGame().state.mobs.filter(m=>m.site.pasture);
  assert.equal(roster.length,10);
  assert.equal(new Set(roster.map(m=>m.site.id)).size,7);
  const r=c.byId.get("lusgate"),survey=r.survey,land=ctx.SunWalk.terrain;
  const avoid=[...c.waypoints.filter(q=>q.home===r.id),...c.forges,...c.npcs.filter(q=>q.home===r.id)];
  for(const {site:a,member} of roster){
    const g=pastureGame(),s=g.state,p=s.player;
    const beasts=s.mobs.filter(m=>m.site.pasture);
    const m=beasts.find(q=>q.site.id===a.id&&q.member===member);
    assert.ok(m&&g.available(m)&&!a.resource&&!a.elite&&!a.unlockSkill&&!a.gate);
    assert.equal(c.district(a.x,a.z).id,"lusgate");
    assert.equal(a.charges,a.count>1?ctx.GrandeData.formulas.packDaily:ctx.GrandeData.formulas.normalDaily);
    assert.equal(a.count,m.group?.length||1);
    assert.ok(c.walkable(a.x,a.z)&&!g.supplies.blocks(a.x,a.z));
    const x=a.x-r.x,z=a.z-r.z,away=q=>Math.hypot(q.x-x,q.z-z)>a.leash+1;
    assert.equal(land.sample(x,z)?.kind,"meadow");
    assert.ok(avoid.every(q=>dist(q,a)>a.leash+1));
    assert.ok(ctx.LusgateTour.horses.every(away));
    assert.ok(land.houses.byId.every(h=>h.doors.every(away)));
    for(const line of survey.trails)for(const [u,v] of line)assert.ok(away({x:u,z:v}),a.id);
    const path=hike(g,pasturePath(m));
    assert.ok(dist(p,a)<.05&&m.aggressive&&g.inSight(m),a.id);
    assert.ok(beasts.every(q=>!q.aggressive||q.site.id===a.id));
    if(a.kind==="stag")assert.equal(a.coastRig,"cliff");
    advance(g,()=>m.warn||m.action?.name==="Gore_Thrust");
    hike(g,[...path.slice(0,-1).reverse(),{x:survey.camp[0],z:survey.camp[1]}]);
    advance(g,()=>beasts.every(q=>!q.aggressive&&!q.returning&&dist(q,q.site)<.002));
    assert.ok(beasts.every(q=>!q.warn&&!q.dash));
  }
});
test("苔角鹿原贴图未就绪时既不能锁定也不追击，就绪后在牧坡正常出手",()=>{
  const g=pastureGame(),m=den(g,"stag"),s=g.state;
  try{
    ctx.TideFauna={loaded:()=>false};
    hike(g,pasturePath(m),()=>dist(s.player,m)<3);
    for(let i=0;i<60;i++)g.step(.05);
    assert.ok(!g.available(m)&&!m.aggressive&&!m.action&&!g.target()&&m.hp===m.maxHp);
    ctx.TideFauna=wild;
    advance(g,()=>m.action?.name==="Gore_Thrust");
    assert.equal(g.target(),m);
    advance(g,()=>s.player.hp<g.stats().maxHp);
  }finally{ctx.TideFauna=wild;}
});
test("普通初始配装能打马场羊、双羊和鹿群，错峰冲顶，群落全清只结算一份",()=>{
  for(const [kind,n,loot,amount] of [["windram",5,"swift",1],["windram",7,"swift",2],["stag",2,"bud",2]]){
    const g=pastureGame(),s=g.state,p=s.player,m=den(g,kind,n),pack=m.group||[m];
    const id=m.site.id,skill=b.Rift.index("N01"),before=s.bag[loot];
    hike(g,pasturePath(m),()=>dist(p,m)<=3.25);
    let casts=0,sawPartial=false;
    for(let i=0;i<60*65&&!s.defeated[id];i++){
      const live=pack.filter(q=>!q.dead).sort((u,v)=>dist(u,p)-dist(v,p));
      if(live.length<pack.length){
        sawPartial=true;
        assert.ok(!s.drops.some(q=>q.source===id)&&m.used===0);
      }
      const q=live[0];
      if(g.canCast(skill)&&g.begin(skill)&&g.cast(q.x,q.z))casts++;
      const warn=live.find(v=>v.warn&&v.windup<.55&&ctx.WildEncounters.covers(v.warn,p))?.warn;
      const jab=live.find(v=>v.action?.pending&&v.action.at+v.action.duration-s.time<.16);
      let move={x:0,z:0};
      if(warn){
        const side=(m.site.x-p.x)*warn.uz-(m.site.z-p.z)*warn.ux>=0?1:-1;
        move={x:warn.uz*side,z:-warn.ux*side};
      }else if(jab&&!p.rollCd&&!p.roll)g.roll({x:jab.x-p.x,z:jab.z-p.z});
      else if(dist(p,q)>3.4)move={x:q.x-p.x,z:q.z-p.z};
      g.setMovement(move);g.step(1/60);
      assert.ok(p.hp>0&&live.filter(q=>q.warn||q.dash).length<=1,id);
    }
    assert.ok(casts>0&&s.defeated[id]===1&&pack.every(q=>q.dead&&q.used===1),id);
    if(m.group)assert.ok(sawPartial);
    assert.equal(s.drops.filter(q=>q.source===id).reduce((sum,q)=>sum+q.qty,0),amount);
    const again=Expedition.create();
    advance(again,()=>!again.state.drops.length);
    assert.equal(again.state.bag[loot],before+amount);
    again.save();
    const loaded=Expedition.create();
    assert.equal(loaded.state.bag[loot],before+amount);
    assert.ok(loaded.state.mobs.filter(q=>q.site.id===id).every(q=>q.dead&&q.remaining===m.site.charges-1));
    assert.equal(loaded.canTravel("guild"),false);
  }
});
