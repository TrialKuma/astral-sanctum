"use strict";

// Enemy AI, incoming projectiles, damage to the player and camp recovery.
// The region hooks receive the same encounter regardless of the visible scene.
function createCoastMonsters({
  session,state,flags,atlas,region,mechanics,incapacitated,reachable,inSight,zone,
  move,relocate,dist,stats,fx,news,resetMob,clearSpells,checkEvents,save
}){
  const {player:p,cooldowns}=state;
  const encounter={state,p,fx,bullet,hurt,move,stats,news,dist,random:session.random};

  function rewardDodge(){
    if(p.dodgeCd>0)return;
    p.dodgeCd=.45;
    fx("number",p.x,p.z,{text:"闪避",color:"#67e8f9",life:.62});
    p.onIntuitionTrigger?.();
  }
  function hurt(rawPower,volley,source) {
    // Several rays and the ground stamp belong to one heavy cast.
    if(incapacitated()||state.reach?.isolated||state.dwelling?.inside||volley?.spent||volley?.evaded)return;
    if(session.campaign?.haart&&p.barrierTime>0&&source&&!source.dead&&!source.site?.resource){
      p.onBarrierReflect?.(source);
    }
    if(p.roll>0){
      // Dodging one contact also clears the other rays of this warning.
      // Only actual hits count as spent for the crystal giant's resonance.
      if(volley)volley.evaded=true;
      rewardDodge();
      return;
    }
    if (p.inv > 0 || flags.invincible) return;
    if(volley)volley.spent=true;
    if(source?.soulBindUntil>state.time)rawPower*=.85;
    const barrier=p.barrierTime>0;
    const st=stats();
    if(st.evasion>0&&session.random()<st.evasion){
      state.dangerUntil=state.time+session.rules.combat.disengageTime;
      rewardDodge();return;
    }
    const block=st.blockChance>0&&session.random()<st.blockChance;
    const chaosMitigation=session.campaign?.ric&&p.chaosTime>0&&p.chaosGuardReady?.6:1;
    if(chaosMitigation<1){
      p.chaosGuardReady=false;
      if(!p.chaosAtkReady)p.chaosTime=0;
    }
    const reduction=(1-st.resist)*(block?1-st.blockAmount:1)*chaosMitigation;
    const {damage:dmg}=session.rift.incoming(rawPower,state.worldTier,session.rules,barrier,st.armorMult*reduction);
    state.lastIncoming={at:state.time,block,damage:dmg,raw:rawPower,resist:st.resist};
    if(dmg>0&&source&&!source.dead)source.lastExchange=state.time;
    p.hp -= dmg;
    state.dangerUntil=state.time+session.rules.combat.disengageTime;
    if(!(p.swing&&state.time-p.swing.at<.38)&&!(p.gesture?.spell!=null&&state.time-p.gesture.at<.38))p.gesture={name:"Hit",at:state.time};
    p.inv = session.rules.motion.hurtGrace;
    state.shake = 0.35;
    if(p.hp<=0)fall();
    else p.onIntuitionTrigger?.();
    // Preserve the fatal impact after cancelling all active casts.
    fx("wound",p.x,p.z,{life:.38,barrier});
    fx("number", p.x, p.z, { text: dmg ? (block?"格挡 −":"−")+dmg : "格挡", color: block?"#ffe3a6":"#fb7185", size: 14.5, life: 0.75 });
  }
  function fall(){
    state.deaths++;
    state.fallenAt=state.time;
    state.respawnAt=state.time+3;
    p.hp=p.barrierTime=p.hasteTime=p.healCarry=p.nextHeal=p.surgeCarry=0;
    p.intuitionTime=p.intuitionCd=p.chaosTime=p.soulEmpowerUntil=p.mindAmpTime=p.mindAmpStacks=0;
    p.chaosAtkReady=p.chaosGuardReady=false;
    p.moving=false;
    state.manual.x=state.manual.z=0;
    state.dangerUntil=0;
    state.aim=state.travel=state.burst=null;
    state.shots=[];
    endEncounters();
    clearSpells();
    checkEvents();
    save();
  }
  const recoverySeconds=2;
  function revive(){
    relocate(...Coast.warps[zone()]);
    state.manual.x=state.manual.z=0;
    state.fallenAt=state.respawnAt=null;
    state.recoverUntil=state.time+recoverySeconds+.35;
    p.hp=0;
    p.sequence=0;
    save();
  }
  function recoverAtCamp(){
    const left=state.recoverUntil-state.time;
    state.healedAt=state.time;
    p.hp=stats().maxHp*Math.max(0,1-left/recoverySeconds);
    if(left>1e-8)return;
    state.recoverUntil=null;
    state.manual.x=state.manual.z=0;
    p.hp=stats().maxHp;
    p.inv=2;
  }

  // A normal shot tracks movement. A heavy move commits to its warning.
  function bullet(m,a,power,homing=false,volley=null){
    const speed=homing?m.site.shotSpeed:m.site.barrageSpeed;
    state.shots.push({x:m.x,z:m.z,dx:Math.sin(a)*speed,dz:Math.cos(a)*speed,speed,homing,volley,source:m,
      life:homing?4:1.5,from:m.site.id,power});
  }
  function attack(m){
    const w=m.warn,site=m.site,pat=site.special;
    const a=Math.atan2(w.x-m.x,w.z-m.z);
    m.warn=null;m.step++;
    // Specials spend an attack beat too. A long telegraph cannot bank an
    // immediate normal hit, even for a regional barrage or a late boss wave.
    if(session.campaign)m.cd=Math.max(m.cd,site.interval-site.windup);
    if(site.regionSite&&mechanics(m)?.attack?.(m,w,encounter)){
      m.heavyCd=site.heavyCd;
      return;
    }
    if(pat==="charge"&&m.rooted){
      m.action=null;
    }else if(pat==="charge"){
      const d=Math.min(8,dist(m,w)+1);
      m.dash={left:d,ux:Math.sin(a),uz:Math.cos(a),hit:false};
    }else if(pat==="slam"){
      fx("ring",w.x,w.z,{radius:w.radius,color:"#ff8d48",life:.28});
      if(dist(w,p)<=w.radius)hurt(site.power*site.heavyMult,null,m);
    }else{
      const wings=site.isBoss?4+m.wave:3;
      const damage=site.power*site.heavyMult,volley={spent:false};
      if(pat==="boss_clock"){
        // Three hands at 12, 4 and 8. Even the last phase leaves both
        // sides of the marked impact open for an ordinary sideways roll.
        for(let hand=0;hand<3;hand++)for(let i=-m.wave-1;i<=m.wave+1;i++){
          bullet(m,a+hand*2*Math.PI/3+i*.13,damage,false,volley);
        }
      }else{
        const ring=pat==="ring"||pat==="boss_star";
        if(ring)for(let i=0;i<12;i++)bullet(m,a+i*Math.PI/6,damage,false,volley);
        for(let i=-wings;i<=wings;i++){
          if(i===0&&ring)continue;
          bullet(m,a+i*.245,damage,false,volley);
        }
      }
      if(pat==="boss_star"||pat==="boss_bell"||pat==="boss_clock"){
        fx("ring",w.x,w.z,{radius:w.radius,color:"#ff8362",life:.29});
        if(dist(w,p)<=w.radius)hurt(damage,volley,m);
      }
    }
    m.heavyCd=site.heavyCd*(site.isBoss?1-m.wave*.1:1);
  }
  // This field has a single possible hostile target, the player. Losing
  // that target stops the attack but never respawns the monster.
  function disengage(m){
    if(m.site.regionSite)mechanics(m)?.disengage?.(m,encounter);
    m.aggressive=false;
    m.st=m.maxSt;
    m.heat=m.red=m.broken=m.breakDuration=m.mindLinkUntil=m.weakMarkUntil=m.soulBindUntil=m.puppetUntil=m.puppetNextHit=0;
    m.puppetSheet=null;
    m.action=m.warn=m.dash=null;m.windup=0;
    m.returning=dist(m,m.site)>.001;
    state.shots=state.shots.filter(q=>q.source?q.source!==m:q.from!==m.site.id);
  }
  function endEncounters(){
    for(const m of state.mobs)if(!m.dead){
      if(m.practice)resetMob(m);
      else if(m.aggressive)disengage(m);
    }
  }
  function recoverTarget(m,dt,now){
    if(m.hp>=m.maxHp||m.practice||m.aggressive)return;
    const f=session.rules.combat;
    // Count only the part of this step past the no-damage deadline.
    const elapsed=Math.min(dt,now-m.lastExchange-f.disengageTime);
    if(elapsed<=0)return;
    m.healCarry+=elapsed*m.maxHp*f.mobRegen/100;
    const whole=Math.floor(m.healCarry+1e-8);
    m.hp=Math.min(m.maxHp,m.hp+whole);
    m.healCarry=m.hp===m.maxHp?0:m.healCarry-whole;
  }
  // A returning guard folds its arms to pass between two sentries that
  // have already settled on their original, three-metre-spaced marks.
  const walkerGap=1.75,returnGap=1.6;
  function keepsFormation(m){
    const a=m.site;
    return m.group&&a.home==="plorant"&&a.skin==="guard"&&!a.leader&&!a.elite&&!a.isBoss&&
      a.size<.91&&(a.formation==="swarm"||a.formation==="retinue")&&!m.rooted&&state.time>=m.pulledUntil;
  }
  // Slide a blocked walk around the other gauntlets rather than pushing the
  // neighbour. The same stride limit, wall tests and attack radii still apply.
  function walkStep(m,vx,vz,gap=walkerGap){
    if(!keepsFormation(m))return move(m,vx,vz);
    const stride=Math.hypot(vx,vz);
    let scale=1;
    // Pick a shoulder, then constrain the step against the other members.
    for(let pass=0;pass<2;pass++)for(const other of m.group){
      if(m===other||other.dead)continue;
      const d=dist(m,other);
      if(d<1e-5||d>=gap+stride)continue;
      const x=(other.x-m.x)/d,z=(other.z-m.z)/d;
      const toward=vx*x+vz*z,limit=Math.max(0,d-gap);
      if(toward<=limit)continue;
      if(pass){scale=Math.min(scale,limit/toward);continue;}
      const lateral=vz*x-vx*z;
      const side=(lateral<0?-1:1)*Math.sqrt(Math.max(0,stride*stride-limit*limit));
      const slide=gap===returnGap?side:.8*side+.2*lateral;
      vx=x*limit-z*slide;vz=z*limit+x*slide;
    }
    return move(m,vx*scale,vz*scale);
  }
  function returnHome(m,dt){
    // Replay the bends of the outward path to get around walls without
    // teleporting home. Only moving, engaged enemies allocate a trail.
    // A returning neighbour may now stand on a breadcrumb. Bypass only
    // occupied points with an unobstructed line to the next one.
    if(m.trail?.length&&keepsFormation(m)){
      while(m.trail.length&&m.group.some(o=>o!==m&&!o.dead&&dist(o,m.trail.at(-1))<returnGap)&&
        Coast.clear(m,m.trail.at(-2)||m.site))m.trail.pop();
    }
    const dest=m.trail?.at(-1)||m.site;
    const d=dist(m,dest);
    const speed=m.slow>0?Math.min(m.site.moveSpeed,m.slowSpeed):m.site.moveSpeed;
    if(d>.001&&speed>0){
      const step=Math.min(speed*dt,d);
      m.dir=Math.atan2(dest.x-m.x,dest.z-m.z);
      m.anim+=walkStep(m,step*(dest.x-m.x)/d,step*(dest.z-m.z)/d,returnGap);
    }
    if(dist(m,dest)<=.001){
      if(m.trail?.length)m.trail.pop();
      else m.returning=false;
    }
  }
  function tickMob(m,dt,now){
    // Skip sleeping spawns. Keep timers, returning enemies and damaged props live.
    if(!m.dead&&!m.aggressive&&!m.returning&&!m.flash&&!m.heat&&!m.slow&&!m.broken&&!(m.puppetUntil>now)&&!(m.weakMarkUntil>now)&&!(m.soulBindUntil>now)&&m.hp===m.maxHp){
      if(m.site.resource)return;
      const reach=session.rules.combat.chaseDistance;
      if(m.x-p.x>reach||m.x-p.x< -reach||m.z-p.z>reach||m.z-p.z< -reach)return;
    }
    if(!reachable(m)){
      if(m.site.wild&&m.aggressive)disengage(m);
      return;
    }
    if(m.dead){
      if(m.eventMob||m.awaitClear||session.campaign&&!m.remaining||now<cooldowns[m.site.id])return;
      if(!m.remaining)m.remaining=m.site.charges||1;
      resetMob(m);m.dead=false;
    }
    const site=m.site;
    // Cooldowns still run when a pack is cold. Never fight an invisible rig.
    if(site.wild&&!WildEncounters.loaded(site))return;
    m.flash=Math.max(0,m.flash-dt);
    if(site.resource){recoverTarget(m,dt,now);return;}
    m.heat=Math.max(0,m.heat-dt);
    if(!m.heat)m.red=0;
    m.slow=Math.max(0,m.slow-dt);
    m.rooted=Math.max(0,m.rooted-dt);
    if(m.broken>0){
      m.broken=Math.max(0,m.broken-dt);
      if(!m.broken)m.st=m.maxSt;
    }
    if(flags.freezeFoes)return;
    const d=dist(m,p),f=session.rules.combat;
    if(m.aggressive&&(!m.trail||dist(m,m.trail.at(-1)||site)>.65)&&dist(m,site)>.65){
      m.trail??=[];
      // Collapse loops. Each breadcrumb is local to this pursuit.
      const near=m.trail.findIndex(v=>dist(m,v)<.55);
      if(near>=0)m.trail.length=near;
      m.trail.push({x:m.x,z:m.z});
    }
    const limit=site.wild?Math.min(site.leash,f.homeDistance):f.homeDistance;
    const within=!incapacitated()&&!state.reach?.isolated&&!state.dwelling?.inside&&d<=f.chaseDistance&&dist(site,p)<=limit&&
      !(site.pasture&&state.arch?.active&&!state.arch.outside);
    if(m.aggressive&&!within)disengage(m);
    // Shared rewards never transfer threat. Each member must see the hero or be hit.
    if(!m.aggressive&&within&&d<=site.notice&&inSight(m)){
      m.aggressive=true;m.returning=false;
    }
    if(!m.aggressive){
      recoverTarget(m,dt,now);
      if(m.returning&&!m.broken&&!m.rooted)returnHome(m,dt);
      else if(site.wild&&site.kind==="windram"&&!m.broken&&!m.rooted&&globalThis.LusgateWind){
        const air=LusgateWind.air(m.x,m.z,now,1,m.air??={});
        m.dir=Math.atan2(-air.x,-air.z);
      }
      return;
    }
    if(site.regionSite&&mechanics(m)?.tick?.(m,dt,encounter)){
      if(state.fallenAt==null)state.dangerUntil=Math.max(state.dangerUntil,now);
      return;
    }
    if(m.broken>0)return;
    const dazed=m.puppetUntil>now&&!site.isBoss;
    if(dazed){
      state.dangerUntil=Math.max(state.dangerUntil,now);
      const peers=state.mobs.filter(b=>b!==m&&!b.dead&&!b.site.resource&&reachable(b)&&dist(m,b)<=4&&
        (!b.site.wild||WildEncounters.loaded(b.site)));
      if(peers.length){
        m.warn=m.dash=null;m.windup=0;
        if(m.action?.pending||m.action?.area)m.action=null;
        peers.sort((a,b)=>dist(m,a)-dist(m,b));
        const victim=peers[0];
        m.dir=Math.atan2(victim.x-m.x,victim.z-m.z);
        if(now>=m.puppetNextHit){
          m.puppetNextHit=now+.8;
          m.action={name:"Puppet_Strike",at:now,duration:.26,pending:false};
          p.onPuppetStrike?.(m,victim);
        }
        const gap=dist(m,victim);
        if(gap>2&&!m.rooted){
          const step=Math.min(gap-1.8,dt*(m.slow>0?Math.min(site.moveSpeed,m.slowSpeed):site.moveSpeed));
          if(step>0)m.anim+=move(m,(victim.x-m.x)/gap*step,(victim.z-m.z)/gap*step);
        }
        return;
      }
    }
    state.dangerUntil=Math.max(state.dangerUntil,now);
    if(site.isBoss)m.wave=Math.min(2,Math.floor(3*(1-m.hp/m.maxHp)));
    const rate=dazed?.5:1;
    m.cd=Math.max(0,m.cd-dt*rate);m.heavyCd=Math.max(0,m.heavyCd-dt*rate);
    if(site.wild&&!site.coastRig&&WildEncounters.act(m,dt,encounter,d,rate,inSight))return;
    if(m.dash){
      const r=m.dash,v=Math.min(dt*14,r.left);
      move(m,v*r.ux,v*r.uz);m.anim+=v;r.left-=v;
      if(!r.hit&&dist(m,p)<1.45){r.hit=true;hurt(site.power*site.heavyMult,null,m);}
      if(r.left<=0)m.dash=null;
      return;
    }
    if(m.warn){
      m.windup=Math.max(0,m.windup-dt*rate);
      if(!m.windup)attack(m);
      return;
    }
    const a=m.action;
    if(a?.pending){
      if(dazed&&!a.dazedScaled){
        a.duration=(now-a.at)+Math.max(0,a.at+a.duration-now)*2;
        a.dazedScaled=true;
      }
      if(now<a.at+a.duration)return;
      a.pending=false;
      if(site.ranged)bullet(m,Math.atan2(p.x-m.x,p.z-m.z),site.power,true);
      else if(d<=site.reach+.16&&inSight(m))hurt(site.power,null,m);
      return;
    }
    const dx=p.x-m.x,dz=p.z-m.z;
    m.dir=Math.atan2(dx,dz);
    if(!inSight(m)){
      // Once engaged, follow the player around the obstruction instead of
      // casting at an invisible target or pushing against a house.
      const area=atlas?.get(site.home)||region;
      const bend=area?area.waypoint?.(m,p):GrandeCity.waypoint(m,p);
      if(bend){
        const len=Math.hypot(bend.x-m.x,bend.z-m.z);
        const speed=m.slow>0?Math.min(site.moveSpeed,m.slowSpeed):site.moveSpeed;
        if(len>.001){
          const ratio=Math.min(1,speed*dt/len);
          m.dir=Math.atan2(bend.x-m.x,bend.z-m.z);
            m.anim+=walkStep(m,(bend.x-m.x)*ratio,(bend.z-m.z)*ratio);
        }
      }
      return;
    }
    if(site.special&&!m.heavyCd&&d<=(site.ranged?site.reach:7.5)){
      const duration=site.warning*(dazed?2:1);
      const radius=site.warningRadius??({slam:2.72,charge:1.45,boss_bell:2.55,boss_star:2.65,boss_clock:2.65})[site.special];
      m.warn={x:p.x,z:p.z,duration,radius};m.windup=duration;
      m.action={name:site.ranged?"Barrage":site.special==="charge"?"Charge_Dash":"Ground_Slam",duration,at:now};
      return;
    }
    if((!site.wild||site.coastRig)&&!m.cd&&d<=site.reach){
      const name=site.ranged?"Spit":site.kind==="stag"?"Gore_Thrust":site.kind==="brute"?"Heavy_Sweep":"Claw_Snap";
      m.action={name,at:now,duration:site.windup*(dazed?2:1),dazedScaled:dazed,pending:true};
      m.cd=site.interval;
      if(session.campaign&&site.special)m.heavyCd=Math.max(m.heavyCd,site.interval);
      return;
    }
    const stride=dt*(m.slow>0?Math.min(site.moveSpeed,m.slowSpeed):site.moveSpeed);
    const step=Math.max(0,Math.min(d-(site.ranged?site.reach*.76:Math.min(2.38,site.reach*.8)),stride));
    let vx=dx/(d||1)*step,vz=dz/(d||1)*step;
    // Fan out as the pack closes. Crowd control can still draw the pack
    // together. Separation is part of the normal stride, never a teleport.
    if(m.group&&now>=m.pulledUntil&&!m.rooted){
      for(const other of m.group){
        if(other===m||other.dead)continue;
        const sep=dist(m,other);
        if(sep>=2.15)continue;
        const push=stride*(2.15-sep)/2.15;
        vx+=push*(sep>1e-4?(m.x-other.x)/sep:Math.sin(m.phase));
        vz+=push*(sep>1e-4?(m.z-other.z)/sep:Math.cos(m.phase));
      }
    }
    const len=Math.hypot(vx,vz);
    if(len>.0001){
      const scale=Math.min(1,stride/len);
      m.anim+=walkStep(m,vx*scale,vz*scale);
    }
  }

  function tickShots(dt){
    // 敌方弹幕飞行与极限闪避判定
    if (!flags.freezeFoes) for (const q of state.shots) {
      if(q.homing&&!q.lostTarget){
        // A roll timed to overlap contact leaves the bolt flying along its
        // last heading. Walking and rolling too early still allow tracking.
        const d=dist(p,q);
        if(p.roll>0&&d<=q.speed*p.roll+.85)q.lostTarget=true;
        else{
          const k=q.speed/(d||1);
          q.dx=(p.x-q.x)*k;q.dz=(p.z-q.z)*k;
        }
      }
      if((region||atlas)&&!Coast.clear(q,{x:q.x+q.dx*dt,z:q.z+q.dz*dt})){q.life=0;continue;}
      if(q.source?.site.home==="guild"&&globalThis.GrandeCity?.clear){
        const x=q.x-session.campaign.guildX;
        if(!GrandeCity.clear(x,q.z,x+q.dx*dt,q.z+q.dz*dt)){q.life=0;continue;}
      }
      q.x += q.dx * dt;
      q.z += q.dz * dt;
      q.life -= dt;
      const dp = dist(p, q);
      if (dp < 0.85) {
        hurt(q.power,q.volley,q.source);
        if(state.fallenAt!=null)return;
        q.life = 0;
      }
    }
    state.shots = state.shots.filter(q => q.life > 0);
  }
  return {encounter,tickMob,tickShots,endEncounters,revive,recoverAtCamp};
}
