"use strict";

// Automatic and manual attacks use the same wind-up, cooldown and impact
// checks. A model or muzzle socket cannot move the damage origin.
function createCoastAttacks({
  session,state,p,mobs,stats,dist,fx,available,inSight,incapacitated,target,gainOrb,draw,clearShot,guideOrb
},{hit,isHaart,trickPath,refract,strikeHeight,centers}){
  // Both the thumb button and proximity attacks share a single swing clock.
  // Only explicit presses can start a swing with no target.
  function canBasic(){
    return state.running&&!incapacitated()&&!state.travel&&!state.aim&&!p.roll&&
      p.stunUntil<=state.time&&!p.shotCd&&!p.swing?.pending;
  }
  function basic(){
    if(!canBasic())return false;
    const t=target();
    if(t?.waitForSkill)return false;
    startSwing(t,0,true);
    return true;
  }
  function startSwing(t,early,manual=false){
    const st=stats(),w=st.weapon;
    const facing=Math.hypot(state.manual.x,state.manual.z)>.01?state.manual:{x:p.dirX,z:p.dirZ};
    const yaw=t?Math.atan2(t.x-p.x,t.z-p.z):Math.atan2(facing.x,facing.z),ux=Math.sin(yaw),uz=Math.cos(yaw);
    if(!p.moving){p.dirX=ux;p.dirZ=uz;}
    const side=p.sequence++%2?-1:1;
    const visual=w.trick?"wand":state.weapon;
    const clip=visual==="blade"?(side>0?"Melee_Slash_A":"Melee_Slash_B"):
      state.weapon==="spear"?(side>0?"Mid_Thrust_Spear":"Mid_Return_Spear"):
      (side>0?"Wand_Sweep":"Wand_Backhand");
    const delay=Math.min(w.windup,st.attackInterval*session.rules.formula.windupCap/100);
    const prev=p.swing;
    const chain=!!(prev?.connected && prev.weapon===visual && prev.to===t &&
      state.time-prev.at<prev.period+.075);
    p.swing={at:state.time,yaw,ux,uz,side,clip,weapon:visual,to:t,delay,period:st.attackInterval,
      pending:true,manual,chain,sheet:st,height:t?strikeHeight(t):1.36,distance:t?dist(p,t):w.range};
    if(st.weapon.boltSpeed)p.swing.gather=fx("wandArc",p.x,p.z,{weapon:state.weapon,gather:true,side,life:delay});
    p.shotCd=Math.max(0,st.attackInterval-early);
  }
  function connect(a){
    const {campaign,rules}=session;
    a.pending=false;
    const {to:m,side,weapon,sheet}=a,w=sheet.weapon;
    a.impactAt=state.time;
    a.connected=false;
    if(m&&(!available(m)||!inSight(m)||!campaign&&dist(p,m)>w.range+.001))return;
    // Keep a miss visual-only even if a monster walks into the arc mid-swing.
    a.connected=!!m;
    if(m)a.distance=dist(p,m);
    if(m&&a.distance>.001){
      a.yaw=Math.atan2(m.x-p.x,m.z-p.z);
      a.ux=Math.sin(a.yaw);a.uz=Math.cos(a.yaw);
      if(!p.moving){p.dirX=a.ux;p.dirZ=a.uz;}
    }
    const {ux,uz}=a;
    const hits=m?[m]:[];
    const wave=campaign?.haart&&weapon==="blade";
    const sweep=campaign&&weapon==="blade"&&!wave;
    if(m&&wave){
      // One pendulum pulse strikes the whole circle. Keep walls solid, and
      // make a single draw from the orb bag even with several victims.
      for(const b of mobs)if(b!==m&&available(b)&&dist(p,b)<=w.range&&inSight(b))hits.push(b);
    }else if(m&&!w.trick&&w.pierceCount>1&&(!campaign||!m.site.resource)){
      const line=[];
      const limit=Math.cos((w.sweepAngle??135)*Math.PI/360);
      for(const b of mobs){
        if(b===m||campaign&&b.site.resource)continue;
        const x=b.x-p.x,z=b.z-p.z,depth=x*ux+z*uz,d2=x*x+z*z;
        if(d2>w.range*w.range||!available(b)||!inSight(b))continue;
        if(sweep){
          if(depth>=Math.sqrt(d2)*limit)line.push({b,depth:d2});
        }else if(depth>0&&Math.abs(x*uz-z*ux)<=(w.pierceWidth??1.3)/2)line.push({b,depth});
      }
      hits.push(...line.sort((a,b)=>a.depth-b.depth).slice(0,w.pierceCount-1).map(entry=>entry.b));
    }
    const y=m?(centers[m.site.isBoss?m.site.type:m.site.kind]||1)*m.site.size:a.height;
    let chaosMult=1;
    if(m&&!m.site.resource&&campaign?.ric&&p.chaosTime>0&&p.chaosAtkReady){
      chaosMult=1.45;
      p.chaosAtkReady=false;
      if(!p.chaosGuardReady)p.chaosTime=0;
    }
    if(campaign?.hero==="knibbs"&&weapon==="wand"){
      const reach=hits.reduce((d,b)=>Math.max(d,(b.x-p.x)*ux+(b.z-p.z)*uz),a.distance);
      const e=fx("pulse",p.x,p.z,{weapon,path:"hitscan",miss:!m,X:p.x+reach*ux,Z:p.z+reach*uz,ux,uz,y,side,
        duration:0,impactAt:state.time,life:.155});
      p.pulse=a.pulse=e;
      state.shake=Math.max(state.shake,.084);
      if(!m)return;
      const source={kind:"pulse",x:p.x,z:p.z,side};
      basicHit(m,w,y,null,source,sheet,chaosMult);
      for(let i=1;i<hits.length;i++)hit(hits[i],w,{source,sheet,power:chaosMult});
      return;
    }
    if(w.boltSpeed){
      // A fired star is independent of the next swing or a subsequent dodge.
      // Its flight time is shared by the simulation and the light trail.
      const duration=w.trick?.32:Math.max(rules.formula.minFlight,a.distance/w.boltSpeed);
      const end=m||{x:p.x+ux*w.range,z:p.z+uz*w.range,y};
      const e=fx("pulse",p.x,p.z,{weapon,miss:!m,X:end.x,Z:end.z,ux,uz,y,side,duration,life:duration+(w.trick?.16:.11)});
      fx("wandArc",p.x,p.z,{weapon,swing:a,side,life:.19});
      const trick=w.trick?trickPath(p,end,side,p.domain):null;
      const straight=!!(campaign&&!trick&&!isHaart(sheet));
      if(trick){e.path="trick";e.trick=trick.view;}
      else if(straight)e.path="straight";
      if(m)state.bolts.push({kind:"pulse",x:p.x,z:p.z,at:state.time,duration,side,y,
        target:m,event:e,sheet,through:hits.slice(1),trick,straight,chaosMult});
      p.pulse=a.pulse=e;
      return;
    }else{
      fx(weapon,p.x,p.z,{miss:!m,ice:campaign?.ric&&p.hasteTime>0,ux,uz,side,y:a.height,reach:w.range,swing:a,life:wave?.42:.245});
      if(!m)return;
      state.hitstop=w.hitStop/1000;
      state.shake=Math.max(state.shake,weapon==="spear"?.145:.091);
    }
    // One roll per connected attack, even when a spear pierces several targets.
    basicHit(m,w,y,a,null,sheet,chaosMult);
    for(let i=1;i<hits.length;i++)hit(hits[i],w,{swing:a,sheet,power:chaosMult});
  }
  function basicHit(victim,w,y,swing,source=null,sheet=null,chaosMult=1){
    hit(victim,w,{swing,source,sheet,power:(1+(source?.trick?.bonus||0))*chaosMult});
    const chance=sheet.orbChance;
    const bead=gainOrb(chance>0&&guideOrb?.(victim)?1:chance);
    if(bead){
      fx("bead",victim.x,victim.z,{y,bead,slot:state.orbs.length-1,life:.34});
      if(state.frenzyUntil>state.time){
        const extra=draw();
        if(extra)fx("bead",victim.x,victim.z,{y:y+.28,bead:extra,slot:state.orbs.length-1,life:.38});
      }
    }
  }
  // Sweep from the launch position, even if the player has since moved. A
  // fixed step can cross a bounce, so finish one leg before starting the next.
  function sweepTrick(q,progress){
    const {target,sheet,through,trick}=q,w=sheet.weapon;
    if(target.site.resource||through.length>=w.pierceCount-1)return;
    const clocks=[0,.31,.67,1],end=Math.min(1,progress);
    const points=[q,...trick.nodes,target];
    let tip=q.tip||q;
    for(let j=0;j<3;j++){
      if((q.scanned||0)>=clocks[j+1]||end<=clocks[j])continue;
      const a=points[j],b=points[j+1];
      const t=Math.min(1,(end-clocks[j])/(clocks[j+1]-clocks[j]));
      const x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
      const dx=x-tip.x,dz=z-tip.z,r=w.pierceWidth*.5;
      const left=Math.min(tip.x,x)-r,right=Math.max(tip.x,x)+r;
      const top=Math.min(tip.z,z)-r,bottom=Math.max(tip.z,z)+r;
      const crossed=[];
      for(const m of mobs){
        if(m.x<left||m.x>right||m.z<top||m.z>bottom||m===target||m.site.resource||
           !available(m)||through.includes(m))continue;
        const u=Math.max(0,Math.min(1,((m.x-tip.x)*dx+(m.z-tip.z)*dz)/(dx*dx+dz*dz||1)));
        if((m.x-tip.x-u*dx)**2+(m.z-tip.z-u*dz)**2<=r*r&&clearShot(q,m))crossed.push({m,u});
      }
      for(const {m} of crossed.sort((a,b)=>a.u-b.u)){
        if(through.length>=w.pierceCount-1)break;
        through.push(m);
        hit(m,w,{source:q,sheet,power:(1+.15*j)*(q.chaosMult||1)});
      }
      tip={x,z};
    }
    q.scanned=end;q.tip=tip;
  }
  function stars(){
    if(!state.bolts.length)return;
    state.bolts=state.bolts.filter(q=>{
      const {event:e,target:m,sheet,through,trick,at,duration,chaosMult=1}=q;
      if(!available(m)){
        e.life=state.time-at;
        return false;
      }
      const elapsed=state.time-at+1e-7;
      if(trick){
        const progress=elapsed/duration;
        sweepTrick(q,progress);
        refract(trick,progress);
      }
      if(!q.straight){e.X=m.x;e.Z=m.z;}
      if(elapsed<duration)return true;
      e.impactAt=state.time;
      // Resolve knockback from the shot, even if the caster has rolled behind the target.
      if(sheet.weapon.hitStop)state.hitstop=sheet.weapon.hitStop/1000;
      basicHit(m,sheet.weapon,q.y,null,q,sheet,chaosMult);
      if(!trick)for(const b of through)if(available(b))hit(b,sheet.weapon,{source:q,sheet,power:chaosMult});
      return false;
    });
  }

  return {canBasic,basic,startSwing,connect,stars};
}
