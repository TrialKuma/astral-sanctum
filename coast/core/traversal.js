"use strict";

// World-space access, movement and line of sight. Nothing here needs a
// projected camera, a loaded mesh or a running render loop.
function createCoastTraversal({
  session,state,atlas,partyLedger,saved,incapacitated,stats,movementSpeed,news,fx,dist,blocked
}){
  const {world:Coast,campaign,profile,trial}=session;
  const {defeated}=state;
  const seals=Coast.sites.filter(site=>site.seal);
  const zone=()=>Coast.district(p.x,p.z).id;
  const opened=()=>seals.every(site=>defeated[site.id]>0);
  const canTravel=id=>{
    const {campaign}=session;
    if(Coast.byId.get(id)?.survey?.openTravel)return true;
    if(trial&&session.allTravelUnlocked)return Coast.byId.has(id)&&!!Coast.warps[id];
    if(campaign?.run&&campaign.kit&&state.previewHome&&
       (state.previewHome===id||Coast.reaches?.byId.get(state.previewHome)?.home.id===id))return true;
    if(partyLedger){
      const from=p?zone():(saved.camp||campaign.home);
      return atlas.canReachZone(id,state.story,defeated,state.stage,opened(),from,Coast.zones[id]??5);
    }
    return Coast.zones[id]<=state.stage&&(id!=="star"||opened())&&
      (!campaign||trial||!!defeated[campaign.gate]||(atlas?atlas.connected(id,state.origin,campaign.hero):id===campaign.home));
  };
  // A positive sign means the far bank is closed. The current rises on
  // that side of the district boundary, leaving the player's side clear.
  // Trials can walk past chapter locks, but the twin seal is a physical gate.
  function passageLock(b){
    if(b.gate&&!opened())return 1;
    if(trial)return 0;
    if(!canTravel(b.to))return 1;
    return canTravel(b.from)?0:-1;
  }
  function roadCondition(id){
    if(!opened()&&(id==="star"||partyLedger&&!state.story.freePlay&&Coast.zones[id]===5)){
      const missing=seals.filter(site=>!defeated[site.id]);
      return missing.length===1?"先击败"+missing[0].name.replace(/^V血·/,""):"先取得东西两岸的印记";
    }
    let hint="请继续推进主线";
    if(partyLedger&&!state.story.freePlay){
      if(id==="guild"&&!defeated.chime)hint="先击败鸣钟巨蟹";
      else if(id==="plorant"&&!defeated.rift)hint="先击败钟楼拟态巨兽";
      else if(id==="north-ebisdo")hint="先完成博洛伦主线";
      else if(id==="port")hint="与同伴会合后开放";
      else if(Coast.zones[id]===2)hint="先完成北埃比斯度主线";
      else if(Coast.zones[id]===3)hint="先击败守林巨像";
      else if(Coast.zones[id]===4)hint="先击败守钟巨像";
    }else{
      const boss=state.mobs.find(m=>m.site.gate===state.stage);
      if(boss&&Coast.zones[id]>Math.max(state.stage,partyLedger?2:1))hint="先击败"+boss.site.name;
    }
    return hint;
  }
  // Let the visitor see the requirement on entering the crossing, while
  // there is still time to turn back. Never queue a stale lock message.
  const outports=Coast.reaches?.plots.filter(b=>b.id!==b.home.id)||[];
  function passageHint(){
    if(!trial)for(const site of outports){
      if(Math.abs(p.x-site.landing.x)>10||Math.abs(p.z-site.landing.z)>10)continue;
      const q=site.local(p.x,p.z);
      if(Math.abs(q.x)<4.5&&q.z<site.end+7&&q.z>site.end-3&&!canTravel(site.id))
        return [site.name+"封闭","解锁"+Coast.byId.get(site.id).name+"后开放"];
    }
    const b=(Coast.deck?.(p.x,p.z)||Coast.uplands?.at(p.x,p.z))?.b;
    if(!b||b.from===b.to)return;
    const lock=passageLock(b);
    if(!lock)return;
    return [b.name+"封闭",roadCondition(lock>0?b.to:b.from)];
  }
  function reachable(m){
    if(m.eventMob)return true;
    if(partyLedger)return canTravel(m.site.home);
    return m.site.zone<=state.stage&&(!session.campaign||trial||canTravel(m.site.home));
  }
  const available=m=>!m.dead&&!state.reach?.isolated&&!state.dwelling?.inside&&
    (!m.site.pasture||!state.arch?.active||state.arch.outside)&&
    (!m.site.wild||WildEncounters.loaded(m.site))&&reachable(m);
  let p=null;
  // Evaluate access from the saved camp before the player exists.
  let spawn=campaign?.home||"port";
  if(trial)spawn=profile.zone;
  else if(saved.camp&&Coast.warps[saved.camp]&&canTravel(saved.camp))spawn=saved.camp;
  let [spawnX,spawnZ]=Coast.warps[spawn];
  if(partyLedger&&saved.handoff&&saved.handoff.hero===campaign.hero&&
     Number.isFinite(saved.handoff.x+saved.handoff.z)&&
     (saved.handoff.reachId?Coast.reaches?.resume(saved.handoff):
       saved.handoff.homeId!=null?Coast.homes?.resume(saved.handoff):
       globalThis.MeridianCourt?.canResume(saved.handoff,campaign.guildX)??Coast.walkable(saved.handoff.x,saved.handoff.z,true))){
    spawnX=saved.handoff.x;spawnZ=saved.handoff.z;
  }
  p = state.player = {
    x:spawnX,z:spawnZ,
    hp:Math.max(1,campaign?stats().maxHp*(saved.handoff?.hpRatio?Math.min(1,saved.handoff.hpRatio):profile.startHp/100):Math.round(stats().maxHp*profile.startHp/100)),
    dirX: 0,
    dirZ: -1,
    moving: false,
    travel: 0,
    inv: 0,
    dodgeCd: 0,
    roll: 0,
    rollCd: 0,
    shotCd: 0, swing:null, sequence:0,
    orbCd: 0,
    barrierTime:0,haste:0,hasteTime:0,stunUntil:0,silenceUntil:0,surgeCarry:0,
    intuitionTime:0,intuitionCd:0,chaosTime:0,chaosAtkReady:false,chaosGuardReady:false,
    soulEmpowerUntil:0,mindAmpTime:0,mindAmpStacks:0
  };
  const court=campaign&&globalThis.MeridianCourt?.bind(p,campaign.guildX,saved.handoff?.courtHeight);
  if(court)state.court=court;
  const reach=Coast.reaches?.bind(p,saved.handoff,id=>trial||canTravel(id));
  if(reach)state.reach=reach;
  const dwelling=Coast.homes?.bind(p,state);
  if(dwelling)state.dwelling=dwelling;
  const arch=atlas?.get?.("lusgate")?.bindMovement(p,Coast);
  if(arch)state.arch=arch;
  // All discontinuous moves settle floors and doors before this frame is read.
  function relocate(x,z){
    reach?.leave();
    p.x=x;p.z=z;
    arch?.settle();
    court?.sync();
  }
  function move(body, dx, dz, locked = opened()) {
    if(body===p&&arch?.active&&!arch.onPass(p.x+dx,p.z+dz))return arch.move(dx,dz);
    if(body===p&&court){
      const walked=court.move(dx,dz);
      if(walked!==undefined){court.sync();return walked;}
    }
    const x = body.x, z = body.z;
    function permitted(X,Z){
      if (body===p&&blocked(X,Z)) return false;
      const destination=body===p&&!trial&&Coast.district(X,Z).id;
      if(destination&&!canTravel(destination)){
        if(state.time>state.guideTime&&!Coast.deck?.(X,Z)){
          news("前路封闭 · "+roadCondition(destination));
          state.guideTime=state.time+4;
        }
        return false;
      }
      return true;
    }
    const valid=(X,Z)=>{
      // A knockback or a long dash can cross a fence between two legal
      // end points. Pasture animals use the ground-floor walking sweep.
      if(body.site?.pasture){
        const {x:u,z:v}=Coast.byId.get("lusgate");
        if(!SunWalk.terrain.clear(x-u,z-v,X-u,Z-v))return false;
      }
      // A newly walkable shoulder can meet the hillside at any angle.
      // Keep a failed slide at the seam out of occupied stacked floors.
      if(body===p&&arch?.active&&arch.owns(X,Z))return false;
      return Coast.walkable(X,Z,locked)&&permitted(X,Z);
    };
    if(body===p&&reach){
      const walked=reach.move(dx,dz,valid);
      if(walked!==undefined)return walked;
    }
    if(body===p&&dwelling){
      const walked=dwelling.move(dx,dz,valid,permitted);
      if(walked!==undefined)return walked;
    }
    if (valid(x + dx, z + dz)) { body.x += dx; body.z += dz; }
    else {
      // Resolve a rotated facade along its tangent first. Taking the small
      // free world axis first can stall a long diagonal run along the wall.
      const slide=body===p&&(dx||dz)&&Coast.slideWall(x,z,dx,dz);
      if(slide&&valid(slide.x,slide.z)){body.x=slide.x;body.z=slide.z;}
      else if (dx && dz && valid(x + dx, z)) body.x += dx;
      else if (dx && dz && valid(x, z + dz)) body.z += dz;
    }
    if(body===p){
      if(arch&&arch.active!==arch.owns(p.x,p.z))arch.settle();
      court?.sync();
    }
    return Math.hypot(body.x - x, body.z - z);
  }

  function lunge(body, target, maxReach) {
    const dx = target.x - body.x, dz = target.z - body.z;
    const step = Math.min(1, maxReach / (Math.hypot(dx, dz) || 1)) / 10;
    for (let j = 0; j < 10; j++) move(body, dx * step, dz * step);
  }
  function roll(vector=state.manual) {
    if(incapacitated())return false;
    if(p.stunUntil>state.time||state.travel||!state.running||p.rollCd>0||p.roll>0||state.aim)return false;
    const d=Math.hypot(vector.x,vector.z);
    if(d>.01){p.dirX=vector.x/d;p.dirZ=vector.z/d;}
    p.swing=p.gesture=null;
    const {rollTime,rollTravel,rollExtra}=session.rules.motion;
    p.roll=rollTime;
    p.inv=rollTime+rollExtra;
    p.rollCd = session.profile.rollCooldown;
    p.evade=fx("evade",p.x,p.z,{ux:p.dirX,uz:p.dirZ,X:p.x,Z:p.z,rollTime,rollTravel,life:rollTime+.23});
    p.onRollEvade?.();
    return true;
  }

  function walk(dt,stunned){
    const dx = stunned?0:state.manual.x, dz = stunned?0:state.manual.z;
    const length = Math.hypot(dx, dz);
    p.moving = length > 0.01;
    if(arch?.active&&arch.tick(dt,p.moving||p.roll>0||stunned))return;
    if (p.roll > 0) {
      const {rollTravel,rollTime}=p.evade;
      // Integrate the curve, so the last frame never overshoots a wall.
      const u=1-p.roll/rollTime;
      p.roll = Math.max(0, p.roll - dt);
      const travel=v=>v*(.48+.52*v*(3-2*v));
      const d=rollTravel*(travel(1-p.roll/rollTime)-travel(u));
      move(p, p.dirX*d, p.dirZ*d);
      if(p.evade){p.evade.X=p.x;p.evade.Z=p.z;}
    } else if (p.moving) {
      p.dirX = dx / length;
      p.dirZ = dz / length;
      const v = dt * movementSpeed();
      // Count resolved ground travel, excluding rolls, warps and blocked input.
      p.travel += move(p, p.dirX * v, p.dirZ * v);
    }
  }
  function inSight(m){return clearShot(p,m);}
  function clearShot(from,m){
    if(reach?.isolated||dwelling?.inside)return false;
    if(m.site.regionSite||m.site.wild)return Coast.clear(from,m);
    if(m.site.home!=="guild"||!globalThis.GrandeCity?.clear)return true;
    const origin=session.campaign.guildX;
    return GrandeCity.clear(from.x-origin,from.z,m.x-origin,m.z);
  }
  function target(range=stats().range){
    if(incapacitated())return null;
    let best=null,nearest=range*range,engaged=false;
    for(const m of state.mobs){
      const dx=m.x-p.x,dz=m.z-p.z,d=dx*dx+dz*dz;
      if(d>range*range||!available(m))continue;
      // A newly placed harvest can't steal the next hit from a pursuer.
      // With no pursuer the nearest visible stop still wins.
      const fighting=!!(session.campaign&&!m.site.resource&&m.aggressive);
      if(engaged&&!fighting||best&&engaged===fighting&&d>=nearest)continue;
      if(!inSight(m))continue;
      nearest=d;best=m;engaged=fighting;
    }
    return best;
  }

  const currentHunt=m=>available(m)&&!defeated[m.site.id]&&
    (m.site.gate===state.stage || (m.site.unlockSkill!==undefined && m.site.home===zone()));
  function setObjective(id,guide){
    state.goalId=id;
    state.guide=guide||state.mobs.find(m=>m.site.id===id&&available(m))||
      (id&&(Coast.worldEvents||[]).find(ev=>ev.id===id&&ev.home===zone()));
    if(id?.startsWith("drop/")){
      const d=state.drops.find(a=>"drop/"+a.id===id);
      if(d){
        const name=d.imprint?"共鸣晶髓":d.items?.fire?"火晶髓":d.kind==="core"?"共鸣晶髓":"锻材";
        state.guide={x:d.x,z:d.z,home:d.home,pickup:true,name};
      }
    }
  }
  function objective(){
    let target=null;
    if(!trial){
      const home=zone();
      const guided=state.goalId&&state.mobs.find(m=>m.site.id===state.goalId&&available(m));
      const goals=state.mobs.filter(currentHunt).sort((a,b)=>dist(a,p)-dist(b,p));
      target=guided||goals.find(m=>m.site.home===home)||goals[0];
      if(!target&&state.stage===5)target=state.mobs.find(m=>m.site.type==="warden"&&available(m));
    }
    return {target,distance:target?dist(target,p):Infinity};
  }
  return {p,court,zone,opened,reachable,available,canTravel,passageLock,passageHint,move,lunge,roll,walk,relocate,
    target,clearShot,inSight,currentHunt,setObjective,objective};
}
