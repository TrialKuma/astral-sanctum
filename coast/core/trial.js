"use strict";

// Scratch controls are installed on trials only. Mutable hero references are
// looked up on demand so a practice run can switch parties without restarting.
function createCoastTrial({game,session,flags,trace,advance,dist,enterBreak,lunge,relocate,regionAt,
  clearSpells,resetMob,kill,enqueue,removeOrb,invalidate,scaleVitals}){
  const {world:Coast}=session;
  const {state,stats,counts,switchWeapon,target,equip,zone,news,warpToZone}=game;
  const {mobs,player:p,defeated,cooldowns}=state;
  let timeScale=1;
  // Edit a paused trial without rebuilding the expedition or touching the
  // ordinary balance catalogue. Initial inventory is not live inventory.
  function applyProfile(raw){
    const {tuning,profile,rift}=session,next=tuning.validate(raw);
    const before=stats(),changeHp=next.startHp!==profile.startHp;
    const fraction=changeHp?next.startHp/100:p.hp/before.maxHp;
    const changeOrbs=tuning.elements.some(key=>next[key]!==profile[key]);
    if(next.worldTier!==profile.worldTier){
      state.worldTier=next.worldTier;
      for(const m of mobs){
        if(m.comboDummy||m.eventMob||!m.maxHp)continue;
        const red=m.maxSt?m.red/m.maxSt:0;
        scaleVitals(m,m.hp/m.maxHp,m.maxSt?m.st/m.maxSt:1);
        m.red=Math.min(m.st,red*m.maxSt);
      }
    }
    for(const [key,value] of Object.entries(next.bag)){
      if(value!==profile.bag[key])state.bag[key]=value;
    }
    for(const i of rift.order){
      if(profile.skills[i]===next.skills[i])continue;
      state.unlockedSkills[i]=next.skills[i];
      const slot=state.deck.indexOf(i);
      if(!next.skills[i]&&slot>=0)state.deck.splice(slot,1);
    }
    for(const i of rift.order){
      if(next.skills[i]&&!profile.skills[i]&&state.deck.length<state.slots&&!state.deck.includes(i))state.deck.push(i);
    }
    if(changeOrbs||next.orbCapacity!==profile.orbCapacity){
      state.orbCapacity=next.orbCapacity;
      if(changeOrbs){
        while(state.orbs.length)removeOrb(state.orbs.length-1);
        for(const e of tuning.startingOrbs(next))enqueue(e,"gm");
      }else while(state.orbs.length>state.orbCapacity){
        removeOrb(Math.max(0,state.orbs.findIndex(e=>e!=="prism")));
      }
    }
    // The spawn belongs to restart only. Retain hot edits when switching
    // away and back to this hero, never persist them as tomorrow's template.
    Object.assign(profile,next,{zone:profile.zone});
    invalidate();
    const after=stats();
    if(p.hp>0&&(changeHp||after.maxHp!==before.maxHp))p.hp=Math.min(after.maxHp,Math.max(1,after.maxHp*fraction));
    if(!p.swing?.pending&&after.attackInterval<before.attackInterval)p.shotCd=Math.min(p.shotCd,after.attackInterval);
    if(after.rollCooldown<before.rollCooldown)p.rollCd=Math.min(p.rollCd,after.rollCooldown);
    return after;
  }
  return {
    flags,applyProfile,
    get profile(){return session.profile;},
    resetDay(){return session.career?.refreshDay(true);},
    grantMaterials(){if(session.career)for(const id of Object.keys(state.materials))state.materials[id]+=50;},
    get speed() { return timeScale; },
    get lastHit() { return trace.lastHit; },
    setSpeed(scale) { if ([.25,.5,1,2].includes(scale)) timeScale=scale; },
    setFlag(key,on) { if (Object.hasOwn(flags,key)) flags[key]=on===true; },
    advance(seconds) { if (!state.running && [.1,1].includes(seconds)) advance(seconds); },
    recover() { p.hp=stats().maxHp; p.rollCd=p.orbCd=p.shotCd=p.dodgeCd=0; },
    addOrb(e) {
      if (!session.rift.palette.includes(e)&&!(session.campaign&&e==="prism")) return false;
      return !!enqueue(e,"gm");
    },
    fillOrbs() {
      const stock=counts();
      while (state.orbs.length<state.orbCapacity) {
        const e=session.rift.palette.reduce((a,b)=>stock[a]<=stock[b]?a:b);
        enqueue(e); stock[e]++;
      }
    },
    emptyOrbs() { while(state.orbs.length)removeOrb(state.orbs.length-1); },
    unlockCards(){for(const i of session.rift.order)state.unlockedSkills[i]=true;state.slots=4;for(const i of session.rift.order)if(state.deck.length<4&&!state.deck.includes(i))state.deck.push(i);this.fillOrbs();},
    tryBasic(id,weapon,broken=false,active=false){
      const m=mobs.find(m=>m.site.id===id);
      if(!m||!game.weapons[weapon])return false;
      this.clearPractice();
      this.encounter(id,"reset");this.encounter(id,"locate");this.recover();
      if(!switchWeapon(weapon))return false;
      trace.lastHit=null;
      const r=Math.min(game.weapons[weapon].range*.72,weapon==="wand"?6:3.9);
      // Stand inside the selected weapon's reach and keep this the closest target.
      for(let i=0;i<24;i++){
        const a=i*Math.PI/6,span=i<12?r:r*.4;
        const x=m.x+Math.sin(a)*span,z=m.z+Math.cos(a)*span;
        if(!Coast.walkable(x,z,true))continue;
        relocate(x,z);
        if(target()===m)break;
      }
      const d=dist(p,m)||1;
      p.dirX=(m.x-p.x)/d;p.dirZ=(m.z-p.z)/d;
      m.practice=!active;
      Object.assign(flags,{stopBasic:false,freezeFoes:!active});
      if(broken&&m.maxSt)enterBreak(m);
      return true;
    },
    tryFormula({id,weapon,broken,index,critical,practiceElement}){
      if(!this.tryBasic(id,weapon,broken))return false;
      const m=mobs.find(n=>n.site.id===id);
      // The scratch encounter may need an element absent from this region.
      if(practiceElement==="none"||Object.hasOwn(session.rift.elements,practiceElement)){
        m.practiceElement=practiceElement;
        m.site.element=practiceElement;
      }
      m.simCrit=critical;
      if(index!=null){
        this.unlockCards();equip(index,0);
        Object.assign(flags,{freeCast:true,stopBasic:true});
        const range=session.rift.skills[index].range||session.rift.skills[index].radius;
        if(dist(p,m)>range*.8)lunge(p,m,dist(p,m)-range*.6);
      }
      return true;
    },
    clearPractice(){
      for(const m of mobs)if(m.practice)this.encounter(m.site.id,"reset");
    },
    combo(){
      this.clearPractice();
      // An opt-in trial dummy. Resetting the encounter restores the original crab.
      const m=regionAt(p)?mobs.find(v=>v.site.home===zone()&&!v.site.resource&&!v.site.leader&&!v.site.isBoss):mobs.find(v=>v.site.id==="dock-salt");
      if(!m)return false;
      const id=m.site.id;
      this.encounter(id,"reset");this.encounter(id,"locate");this.recover();
      Object.assign(m,{practice:true,comboDummy:true,waitForSkill:true,hp:1000,maxHp:1000,st:32,maxSt:32});
      if(Coast.walkable(m.x-2.56,m.z+.54,true))relocate(m.x-2.56,m.z+.54);
      else lunge(p,m,Math.max(0,dist(p,m)-2.52));
      const span=dist(p,m)||1;
      p.dirX=(m.x-p.x)/span;p.dirZ=(m.z-p.z)/span;
      Object.assign(flags,{freeCast:true,stopBasic:false,freezeFoes:true});
      this.unlockCards();equip(session.rift.starter,0);
      if(!session.campaign){switchWeapon("wand");state.previousWeapon="blade";}
      state.shots=[];state.events=[];state.banners=[];
      news("1 "+session.rift.skills[session.rift.starter].name+"　→　普攻击溃　→　1");
    },
    openGate() {
      for(const {site,member} of mobs){
        if(member||!site.seal)continue;
        defeated[site.id]=Math.max(1,defeated[site.id]);
        if(site.unlockSkill!==undefined)state.unlockedSkills[site.unlockSkill]=true;
      }
    },
    setResource(key,amount) {
      if (!Object.hasOwn(state.bag,key) || !session.tuning.resourceValid(amount)) return false;
      const fraction=p.hp/stats().maxHp;
      state.bag[key]=amount;
      if(key==="bud"){
        const max=stats().maxHp;
        p.hp=Math.min(max,Math.max(1,session.campaign?fraction*max:Math.round(fraction*max)));
      }
      return true;
    },
    warp(zone) { return warpToZone(zone,true); },
    unlockTravel() {
      // Map access without issuing seals, defeating bosses or firing arrival rewards.
      let changed=!session.allTravelUnlocked;
      session.allTravelUnlocked=true;
      for(const {id} of Coast.waypoints) {
        if(state.beacons[id])continue;
        state.beacons[id]=true;
        changed=true;
      }
      return changed;
    },
    encounter(id,action) {
      const m=mobs.find(mob=>mob.site.id===id);
      if (!m) return false;
      if (action==="reset") {
        state.shots=state.shots.filter(q=>q.from!==id);
        state.drops=state.drops.filter(d=>d.source!==id);
        clearSpells();cooldowns[id]=0;
        for(const b of m.group||[m]){b.used=0;b.remaining=b.site.charges||1;b.dead=false;resetMob(b);}
      } else if (action==="locate") {
        const spot=m.dead?m.site:m;
        let x=spot.x,z=spot.z;
        for (let j=0;j<12;j++) {
          const a=j*Math.PI/6,X=spot.x+4*Math.sin(a),Z=spot.z+4*Math.cos(a);
          if (Coast.walkable(X,Z,true)) { x=X; z=Z; break; }
        }
        relocate(x,z); p.inv=1; p.roll=0; state.aim=null; state.shots=[];clearSpells();
      } else if (m.dead || (!m.maxSt && (action==="heat" || action==="break"))) return false;
      else if (action==="heat") {
        if (m.broken>0) m.st=m.maxSt;
        m.broken=0;m.red=m.st;m.heat=8;
      } else if (action==="break") enterBreak(m);
      else if (action==="defeat") { for(const b of m.group||[m]){b.hp=0;kill(b);} }
      else return false;
      return true;
    }
  };
}

// Explicit preview links operate only on isolated playtest slots.
function visitCoastPreview({campaign,world:Coast},state,zone,visit){
  if(!campaign?.run||!campaign.kit||!visit)return false;
  const {region}=campaign;
  const {player,court}=state;
  // Only the existing named, isolated playtest slots may open a den. Start
  // beyond aggro range and let the normal simulation handle the approach.
  const den=visit.startsWith("at-wild-")&&Coast.bySite.get(visit.slice(3));
  if(den?.wild){
    for(const [dx,dz] of [[0,12],[12,0],[-12,0],[0,-12],[0,10],[10,0],[-10,0],[0,-10]]){
      const x=den.x+dx,z=den.z+dz;
      if(!Coast.walkable(x,z)||Coast.district(x,z).id!==den.home||!Coast.clear({x,z},den))continue;
      if(state.mobs.some(m=>!m.dead&&!m.site.resource&&Math.hypot(m.x-x,m.z-z)<=m.site.notice+2))continue;
      state.previewHome=den.home;
      state.reach?.leave();
      Object.assign(player,{x,z,dirX:-Math.sign(dx),dirZ:-Math.sign(dz)});
      state.arch?.settle();court?.sync();
      return false;
    }
    return false;
  }
  const reach=visit.startsWith("reach-")&&Coast.reaches?.byId.get(visit.slice(6));
  if(reach){
    state.previewHome=reach.id;
    state.reach?.leave();
    Object.assign(player,reach.campus?reach.landing:reach.view,{dirX:-reach.s,dirZ:-reach.c});
    if(reach.campus&&state.reach)state.reach.transfer(0);
    court?.sync();
    return false;
  }
  const northLookout=region?.id==="north-ebisdo"&&visit==="curtain";
  if(northLookout){
    const x=region.x-39.4,z=region.z-116;
    if(Coast.walkable(x,z))Object.assign(player,{x,z,dirX:1,dirZ:0});
  }
  if(court&&["meridian","meridian-wide","meridian-robe","meridian-book","meridian-duty"].includes(visit)){
    const portrait=visit==="meridian-robe";
    // The walking entrance starts on the road, before the reveal.
    const startZ=portrait?27.8:visit==="meridian-wide"?30.5:38.8;
    if(visit==="meridian-duty"){
      Object.assign(player,{x:court.X+1,z:court.Z+7.2,dirX:.55,dirZ:-.835});
    }else if(visit==="meridian-book"){
      const yaw=-134*Math.PI/180;
      Object.assign(player,{x:court.X+15.18,z:court.Z+6.95,dirX:-Math.sin(yaw),dirZ:-Math.cos(yaw)});
    }else Object.assign(player,{x:court.X,z:court.Z+startZ,dirX:0,dirZ:portrait?1:-1});
  }
  if(zone()==="guild"){
    const named={tavern:campaign.plan.camp,gate:[159,114],mill:[-210,166],hall:[107,-81],
      market:[-67,18],workshop:[134,-10],inn:[322,77],room:[36,81],tower:[-64,-54]};
    const site=Coast.sites.find(m=>m.home==="guild"&&visit==="at-"+m.id);
    const entry=site?GrandeCity.approach(site):named[visit];
    if(Array.isArray(entry)&&Coast.walkable(campaign.guildX+entry[0],entry[1])){
      player.x=campaign.guildX+entry[0];player.z=entry[1];
    }
  }
  if(region){
    const a=Coast.bySite.get(visit.replace(/^at-/,""))||Coast.waypoints.find(b=>b.id===visit);
    if(a)for(const [dx,dz] of [[2,6],[-2,6],[0,4],[0,0]]){
      const pt={x:a.x+dx,z:a.z+dz};
      if(Coast.walkable(pt.x,pt.z)&&Coast.clear(pt,a)){Object.assign(player,pt);break;}
    }
  }
  court?.sync();
  return northLookout;
}
