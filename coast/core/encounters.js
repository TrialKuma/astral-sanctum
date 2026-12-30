"use strict";

// Authored sites, per-session actors and group members have different lifetimes.
// Only heads own a daily charge. A formation edit must not recreate other fights.
function createCoastEncounters({session,state,atlas,mechanics,dist,clearSpells,saved,sameDay,startedAt}){
  const {world:Coast}=session;
  const {player:p,cooldowns}=state;
  function scaleVitals(m, healthFraction = 1, poiseFraction = 1) {
    m.maxHp = Math.round(m.site.hp * Math.pow(session.rules.world.hpFactor, state.worldTier - 1));
    m.hp = Math.ceil(m.maxHp * healthFraction);
    m.maxSt = Math.round(m.site.poise * (1 + (state.worldTier - 1) * session.rules.world.poiseRate/100));
    m.st = m.maxSt * poiseFraction;
    m.red=Math.min(m.st,m.red||0);
  }

  function resetMob(m) {
    if(m.practiceElement!=null){
      m.site.element=session.rules[session.balance.siteKey(m.site)].element;
      delete m.practiceElement;
    }
    m.awaitClear=false;
    m.x = m.site.x;
    m.z = m.site.z;
    scaleVitals(m);
    m.heat = m.red = 0;
    m.practice=m.waitForSkill=m.comboDummy=false;m.simCrit=null;
    m.broken = 0;
    m.slow=m.rooted=m.pulledUntil=m.mindLinkUntil=m.weakMarkUntil=m.soulBindUntil=m.puppetUntil=m.puppetNextHit=0;
    m.puppetSheet=null;
    m.flash = 0;
    m.tagResume=0;m.reaction=m.fall=m.slide=null;m.contactIndex=0;
    m.windup = 0;
    m.anim = 0;
    m.aggressive=false;m.returning=false;m.trail=null;
    m.lastExchange=-Infinity;m.healCarry=0;
    // Entering notice range starts a short approach, even for a ranged sentry.
    // The first warning comes after the opening exchange.
    m.cd=session.campaign&&!m.site.resource?Math.min(1.5,m.site.interval*.35):.12;
    m.heavyCd=session.campaign&&m.site.special?m.site.interval:m.site.isBoss?1.2:1.7;
    m.action=m.dash=null;
    m.step = 0;
    m.spiral = 0;
    m.wave=0;
    m.warn = null;
    if(m.site.regionSite)mechanics(m)?.reset?.(m);
  }

  const offline=session.campaign&&saved.savedAt?Math.max(0,(startedAt-saved.savedAt)/1000):0;
  const mobs = state.mobs = Coast.sites.map((site, i) => {
    const ordinal=site.surveyIndex??i;
    const m = { site:session.balance.site(site,session.rules), phase:site.phase??ordinal*.97, dead:false, dir:ordinal*2.1 };
    resetMob(m);
    const left=(Number(saved.respawn?.[site.id])||0)-offline;
    const cap=site.charges||1;
    m.remaining=Math.min(cap,Math.max(0,Number(saved.remaining?.[site.id]??cap)));
    if(session.campaign){
      m.used=sameDay?Math.max(0,Math.trunc(Number(saved.spent?.[site.id]))||0):0;
      m.remaining=Math.max(0,cap-m.used);
      if(!m.remaining)m.dead=true;
    }else if(!m.remaining&&left<=0)m.remaining=cap;
    if(left>0&&(!session.campaign||sameDay)){m.dead=true;cooldowns[site.id]=Math.min(m.remaining&&m.site.recharge?m.site.recharge:m.site.respawn,left);}
    return m;
  });
  // One journal entry and one daily charge per location. Keep the authored
  // indices at the front for the atlas, scripted encounters and core models.
  function memberStats(base,index){
    const swarm=base.formation==="swarm";
    if(!index&&!swarm)return base;
    // One pool divided into independent bars. A larger pack no longer
    // asks for the same break work four, five or six times in a row.
    const budget=swarm?session.rules.combat.swarmPoise/base.count:session.rules.combat.escortPoise/(base.count-1);
    const health=swarm?session.rules.combat.swarmHp:session.rules.combat.escortHp;
    const site={...base,hp:Math.max(1,base.hp*health/100),poise:Math.max(1,base.poise*budget/100),
      power:base.power*(swarm?.35:.30),size:base.size*(swarm?.74:.66),special:null};
    if(!swarm)Object.assign(site,{name:base.name+" · 侍从",ranged:true,reach:7.6,shotSpeed:12,notice:Math.min(base.notice,6.2)});
    return site;
  }
  function limitNotice(site){
    for(const beacon of Coast.waypoints)if(beacon.home===site.home)
      site.notice=Math.max(1,Math.min(site.notice,dist(site,beacon)-1.6));
  }
  function placeMate(head,site,i,k){
    const base=head.site,n=base.count,swarm=base.formation==="swarm";
    // The whole party has been staged together in the clearing. A GM count
    // override can still use the adaptive formation if there is no exact fit.
    if(base.stands?.length===2*(n-1)){
      site.x=base.x+base.stands[2*k-2];
      site.z=base.z+base.stands[2*k-1];
      limitNotice(site);return;
    }
    const gap=swarm?3.15:4.15;
    const angle=(i*2.39996+k*2*Math.PI/(n-1))+.23*Math.sin(3.1*i+1.7*k);
    let best=null,score=-Infinity;
    for(let step=0;step<64;step++){
      const turn=step%16,ring=step>>4;
      const a=angle+Math.ceil(turn/2)*(turn%2?1:-1)*Math.PI/8;
      const r=gap*(ring===0?1+.09*Math.sin(i+k*2):ring===1?1.19:ring===2?.79:.52);
      const q={x:base.x+Math.sin(a)*r,z:base.z+Math.cos(a)*r};
      let space=Infinity;
      for(const m of head.group)space=Math.min(space,dist(m.site,q));
      const value=Math.min(space,gap)-ring*.19-turn*.046;
      if(value<=score||!Coast.walkable(q.x,q.z,true)||base.regionSite&&!Coast.clear(base,q))continue;
      if(base.home==="guild"&&globalThis.GrandeCity?.clear&&!GrandeCity.clear(base.x-session.campaign.guildX,base.z,q.x-session.campaign.guildX,q.z))continue;
      best=q;score=value;
      if(space>=gap*.89)break;
    }
    if(best)Object.assign(site,best);
    limitNotice(site);
  }
  function assembleGroups(rebuild){
    // A table change can resize a single group in the middle of an adventure.
    // Keep the original actors of every other encounter, including quest spawns.
    const events=rebuild&&mobs.filter(m=>m.eventMob);
    if(rebuild){
      mobs.length=Coast.sites.length;
      state.shots=[];p.swing=null;
      clearSpells();
    }
    for(let i=0;i<Coast.sites.length;i++){
      const base=Coast.sites[i],n=base.count||1,head=mobs[i];
      if(rebuild&&!rebuild.has(head)){
        if(head.group)mobs.push(...head.group.slice(1));
        continue;
      }
      if(n===1&&!head.group&&!rebuild)continue;
      const raw=session.balance.site(base,session.rules);
      if(rebuild&&head.awaitClear)head.dead=false;
      head.group=n>1?[head]:null;head.member=0;
      head.site=memberStats(raw,0);resetMob(head);
      for(let k=1;k<n;k++){
        const site=memberStats(raw,k);
        placeMate(head,site,base.surveyIndex??i,k);
        const child={site,member:k,group:head.group,phase:head.phase+k*1.19,dir:head.dir+k,
          remaining:head.remaining,used:head.used,dead:head.dead};
        resetMob(child);mobs.push(child);head.group.push(child);
      }
    }
    if(events)mobs.push(...events);
  }
  if(session.campaign)assembleGroups();
  setRewards();
  function setRewards(){
    if(!atlas||!session.campaign)return;
    const unlocked=atlas.heroSkillUnlocks[session.campaign.hero];
    for(const m of mobs){
      if(m.eventMob)continue;
      const site=m.site,code=unlocked[site.id];
      const skill=code?session.rift.index(code):site.regionSite?regionalSkill(site.home,site.id,session.campaign):undefined;
      if(skill!=null)site.unlockSkill=skill;
      else delete site.unlockSkill;
    }
  }
  function refreshMobs(previous,fromTables){
    const {campaign,balance:CoastBalance,rules}=session;
    const tierChanged=previous.world.hpFactor!==rules.world.hpFactor||previous.world.poiseRate!==rules.world.poiseRate;
    const reform=fromTables&&new Set(mobs.filter(m=>!m.member&&!m.eventMob&&(
      (Coast.bySite.get(m.site.id)?.count||1)!==(m.group?.length||1)||
      Coast.bySite.get(m.site.id)?.formation!==m.site.formation)));
    for(const m of mobs){
      if(m.eventMob)continue;
      const old=m.site;
      const original=fromTables&&campaign&&!old.resource?Coast.bySite.get(old.id):null;
      m.site=CoastBalance.site(original?{...old,name:original.name,ring:original.ring,ringLabel:original.ringLabel}:old,rules);
      if(m.group){
        // Never scale an already scaled follower or move it on a GM edit.
        const base=Coast.bySite.get(old.id);
        const unit=memberStats(CoastBalance.site(base,rules),m.member);
        m.site={...unit,x:old.x,z:old.z};
        if(m.member)limitNotice(m.site);
      }
      if(m.practiceElement!=null)m.site.element=m.practiceElement;
      if(!m.comboDummy&&(tierChanged||old.hp!==m.site.hp||old.poise!==m.site.poise)){
        const red=m.maxSt?m.red/m.maxSt:0;
        scaleVitals(m,m.hp/m.maxHp,m.maxSt?m.st/m.maxSt:1);
        m.red=Math.min(m.st,red*m.maxSt);
      }
      if(m.dead&&!m.member&&!m.awaitClear){
        const key=m.remaining&&m.site.recharge?"recharge":"respawn";
        const time=cooldowns[m.site.id]-state.time;
        cooldowns[m.site.id]=state.time+Math.max(0,time/old[key])*m.site[key];
      }
    }
    if(fromTables){
      if(reform.size)assembleGroups(reform);
      setRewards();
    }
  }
  return {mobs,scaleVitals,resetMob,setRewards,refreshMobs};
}
