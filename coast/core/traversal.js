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
    if(campaign?.run&&campaign.kit&&state.previewHome===id)return true;
    if(partyLedger){
      const from=p?zone():(saved.camp||campaign.home);
      return atlas.canReachZone(id,state.story,defeated,state.stage,opened(),from,Coast.zones[id]??5);
    }
    return Coast.zones[id]<=state.stage&&(id!=="star"||opened())&&
      (!campaign||trial||!!defeated[campaign.gate]||(atlas?atlas.connected(id,state.origin,campaign.hero):id===campaign.home));
  };
  function reachable(m){
    if(m.eventMob)return true;
    if(partyLedger)return canTravel(m.site.home);
    return m.site.zone<=state.stage&&(!session.campaign||trial||canTravel(m.site.home));
  }
  const available=m=>!m.dead&&!state.reach?.isolated&&!state.dwelling?.inside&&reachable(m);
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
    barrierTime:0,haste:0,hasteTime:0,stunUntil:0,silenceUntil:0,surgeCarry:0
  };
  const court=campaign&&globalThis.MeridianCourt?.bind(p,campaign.guildX,saved.handoff?.courtHeight);
  if(court)state.court=court;
  const reach=Coast.reaches?.bind(p,saved.handoff,id=>trial||canTravel(id));
  if(reach)state.reach=reach;
  const dwelling=Coast.homes?.bind(p,state);
  if(dwelling)state.dwelling=dwelling;
  // All discontinuous moves settle floors and doors before this frame is read.
  function relocate(x,z){
    reach?.leave();
    p.x=x;p.z=z;
    court?.sync();
  }
  function move(body, dx, dz, locked = opened()) {
    if(body===p&&court){
      const walked=court.move(dx,dz);
      if(walked!==undefined){court.sync();return walked;}
    }
    const x = body.x, z = body.z;
    function permitted(X,Z){
      if (body===p&&blocked(X,Z)) return false;
      if(body===p&&!trial&&!canTravel(Coast.district(X,Z).id)){
        if(state.time>state.guideTime){
          news("前路未开 · 击败"+state.mobs.find(m=>m.site.gate===state.stage)?.site.name);
          state.guideTime=state.time+4;
        }
        return false;
      }
      return true;
    }
    const valid=(X,Z)=>Coast.walkable(X,Z,locked)&&permitted(X,Z);
    if(body===p&&reach){
      const walked=reach.move(dx,dz,valid);
      if(walked!==undefined)return walked;
    }
    if(body===p&&dwelling){
      const walked=dwelling.move(dx,dz,valid,permitted);
      if(walked!==undefined)return walked;
    }
    if (valid(x + dx, z + dz)) { body.x += dx; body.z += dz; }
    else if (dx && dz && valid(x + dx, z)) body.x += dx;
    else if (dx && dz && valid(x, z + dz)) body.z += dz;
    else if(body===p&&(dx||dz)){
      const slide=Coast.slideWall(x,z,dx,dz);
      if(slide&&valid(slide.x,slide.z)){body.x=slide.x;body.z=slide.z;}
    }
    if(body===p)court?.sync();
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
    return true;
  }

  function walk(dt,stunned){
    const dx = stunned?0:state.manual.x, dz = stunned?0:state.manual.z;
    const length = Math.hypot(dx, dz);
    p.moving = length > 0.01;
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
    if(m.site.regionSite)return Coast.clear(from,m);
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
      if(d)state.guide={x:d.x,z:d.z,name:d.kind==="core"?"共鸣晶髓":"锻材"};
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
  return {p,court,zone,opened,reachable,available,canTravel,move,lunge,roll,walk,relocate,
    target,clearShot,inSight,currentHunt,setObjective,objective};
}
