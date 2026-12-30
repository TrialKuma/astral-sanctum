"use strict";

// Aim, pay and release in simulation time. All delayed work keeps the sheet,
// token and trajectory captured at launch, including during hero switches.
function createCoastSkills({
  session,state,p,mobs,flags,dist,available,incapacitated,stats,invalidate,fx,save,
  recordReleasedCast,canCast,syncDomain,removeOrb,obtainOrb,target,move,lunge
},{hit,isHaart,applyMindLink,applyWeakMark,trickPath,refract,linkRange}){
  function begin(i){
    if(!state.running||state.aim||!canCast(i))return false;
    const sk=session.rift.skills[i], t=target(sk.range);
    state.aim={i,since:state.time,x:t?.x??p.x+p.dirX*sk.range,z:t?.z??p.z+p.dirZ*sk.range,cancel:false};
    return true;
  }
  function aimVector(dx,dz){
    if(!state.aim)return;
    const range=session.rift.skills[state.aim.i].range;
    if(!range){Object.assign(state.aim,{x:p.x,z:p.z});return;}
    const scale=range/Math.max(1,Math.hypot(dx,dz));
    Object.assign(state.aim,{dx,dz,x:p.x+dx*scale,z:p.z+dz*scale});
  }
  // Snap the cast origin once. A projectile scans the entire segment it crossed
  // this tick, never the portion still ahead of its tip.
  function cast(x,z){
    const a=state.aim;
    state.aim=null;
    if(!a||a.cancel||!state.running||!canCast(a.i)||!Number.isFinite(x+z))return false;
    const {career,rift}=session;
    const i=a.i,sk=career?career.api.activeSkill(i):rift.skills[i],end=rift.aim(sk,p,x,z);
    let chaosBoost=1;
    if(session.campaign?.ric&&p.chaosTime>0&&p.chaosAtkReady&&sk.baseDamage>0){
      chaosBoost=1.45;
      p.chaosAtkReady=false;
      if(!p.chaosGuardReady)p.chaosTime=0;
    }
    if(sk.id==="R01"||sk.id==="R02"){
      const hadNegative=!!(p.territory&&p.territory.until>state.time||state.fields.some(f=>f.sk.id==="R01"&&f.t<f.sk.duration));
      const hadPositive=p.hasteTime>0;
      state.fields=state.fields.filter(field=>field.sk.id!=="R01");
      state.effects=state.effects.filter(e=>e.kind!=="vortex"||e.sk?.id!=="R01");
      p.territory=p.domain=null;
      if(sk.id==="R01"){
        p.barrierTime=p.hasteTime=0;
        p.territory={x:end.x,z:end.z,radius:sk.radius,until:state.time+sk.duration};
        syncDomain?.();
      }
      if((sk.id==="R01"&&hadPositive)||(sk.id==="R02"&&hadNegative)){
        p.chaosTime=6;p.chaosAtkReady=true;p.chaosGuardReady=true;
        fx("gain",p.x,p.z,{color:"#ffe28a",life:.55});
        fx("number",p.x,p.z,{text:"混沌",color:"#ffe28a",size:15,life:.85});
      }
    }
    const token={card:sk,counted:false,paid:!flags.freeCast,owner:session.campaign?.hero,
      record:career&&(recordReleasedCast||career.recordCast)};
    if(!flags.freeCast){
      for(const e of sk.cost){const slot=state.orbs.indexOf(e);removeOrb(slot<0?state.orbs.indexOf("prism"):slot);}
      career?.refund(sk);
    }
    let collapsedDomain=null;
    if(sk.id==="R06"){
      const activeField=p.territory&&p.territory.until>state.time?p.territory:
        state.fields.find(f=>f.sk.id==="R01"&&f.t<f.sk.duration);
      if(activeField){
        collapsedDomain={x:activeField.x,z:activeField.z,radius:activeField.radius||activeField.sk?.radius||8.5};
        state.fields=state.fields.filter(f=>f.sk.id!=="R01");
        state.effects=state.effects.filter(e=>e.kind!=="vortex"||e.sk?.id!=="R01");
        p.territory=p.domain=null;
        syncDomain?.();
        for(let r=0;r<2;r++)obtainOrb?.("prism","collapse");
      }
    }
    if(collapsedDomain){
      end.x=collapsedDomain.x;end.z=collapsedDomain.z;
      chaosBoost*=1.4;
    }
    if(career?.inCombat())career.recordCast(token);
    p.swing=null;
    const shots=sk.shape==="fan"||sk.shape==="line"?sk.hits||1:1;
    const sequence=shots>1||sk.id==="R06"?(sk.delay||0)+(shots-1)*(sk.interval||0)+.07:0;
    p.shotCd=Math.max(sequence,sk.recovery,p.shotCd);
    const dir=sk.shape==="self"||(!sk.range&&!collapsedDomain)?Math.atan2(p.dirX,p.dirZ):Math.atan2(end.ux,end.uz);
    const castRadius=collapsedDomain?collapsedDomain.radius:sk.radius;
    const g=p.gesture={name:sk.barrier?"Ward":"Cast",at:state.time,yaw:dir,spell:i,span:Math.hypot(end.x-p.x,end.z-p.z),
      held:state.time-a.since,poseTime:a.poseTime??state.time-a.since};
    const cue={i,sk,X:end.x,Z:end.z,ux:end.ux,uz:end.uz,range:sk.range,width:sk.width,radius:castRadius};
    const o={i,sk,token,sheet:stats(),chaosBoost,overrideRadius:collapsedDomain?.radius,x:p.x,z:p.z,ux:end.ux,uz:end.uz,t:0,count:0,next:sk.delay||0};
    g.cue={...cue,x:p.x,z:p.z,at:state.time};
    if(sk.barrier){
      p.barrierTime=sk.duration;
      if(sk.haste){p.haste=sk.haste;p.hasteTime=sk.duration;}
      if(sk.id==="N03"){p.intuitionTime=sk.duration;invalidate?.();}
      g.cue=fx("ward",p.x,p.z,{...cue,color:sk.tint,life:(sk.delay||0)+.74,n:5});
    }else if(sk.shape==="line"){
      // Shots share the cast's aim and stats. The view keys sockets by volley. Each shot
      // sweeps its own segment and can hit a given opponent only once.
      const volley={};
      for(let j=0;j<shots;j++){
        const q={...o,...cue,index:j,volley,offset:j*(sk.interval||0),d:0,seen:new Set(),echoed:new Set(),resonated:new Set()};
        if(!j)g.cue=launch(q);
        state.projectiles.push(q);
      }
      save();return true;
    }else if(sk.shape==="fan"){
      o.targets=mobs.filter(m=>available(m)&&(rift.contains(sk,o,m)||(sk.id==="H04"&&!m.site.resource&&m.mindLinkUntil>state.time&&dist(p,m)<=15)));
      if(sk.id==="R04"&&!o.targets.some(m=>!m.site.resource)){
        const fallback=target(sk.range);
        if(fallback)o.targets=[fallback];
      }
      g.cue=fx("fan",p.x,p.z,{...cue,targets:o.targets,color:sk.tint,
        life:Math.max(.57,o.next+(shots-1)*(sk.interval||0)+.38)});
      if(sk.id==="R04"){
        o.cue=g.cue;o.launched=0;o.paths=[];o.cue.paths=[];
      }
    }else{
      o.launchX=p.x;o.launchZ=p.z;
      o.x=end.x;o.z=end.z;
      if(i===0)g.cue=fx("element-flight",p.x,p.z,{...cue,duration:sk.delay,life:sk.delay+.15});
      if(sk.id==="R06"){
        for(let j=0;j<(sk.hits||1);j++){
          const delay=j*(sk.interval||0),drop=fx("meteor",o.x,o.z,{...cue,index:j,delay,life:delay+sk.delay});
          if(!j)g.cue=drop;
        }
      }else if(sk.id==="N07"){
        g.cue=fx("meteor",end.x,end.z,{...cue,launchX:p.x,launchZ:p.z,delay:0,life:(sk.delay||.22)+(sk.interval||.38)+.06,color:sk.tint,small:false,index:0});
      }else if(sk.id==="H05"){
        g.cue=fx("meteor",end.x,end.z,{...cue,delay:0,life:sk.delay||.18,color:sk.tint,small:false,index:0});
      }else if(i===7||sk.burnPower!=null){
        const n=sk.hits||1;
        for(let j=0;j<n;j++){
          const delay=j*(sk.interval||0),angle=j*2.4,r=n>1&&j!==n-1?sk.radius*.52:0;
          const drop=fx("meteor",end.x+Math.sin(angle)*r,end.z+Math.cos(angle)*r,
            {...cue,delay,life:delay+sk.delay,color:sk.tint,small:i===7,index:j});
          if(!j)g.cue=drop;
        }
      }
    }
    if(!o.next)tickField(o,0);
    if(!o.done)state.fields.push(o);
    save();return true;
  }
  function launch(q){
    const {sk,i,index,x,z,X,Z,ux,uz,volley}=q;
    const launchDelay=sk.delay||0,duration=launchDelay+sk.range/sk.speed;
    const life=duration+(i===1?.56:i===2?.84:.65);
    q.cue=fx("element-flight",x,z,{i,sk,index,volley,ux,uz,X,Z,range:sk.range,speed:sk.speed,width:sk.width,
      launchDelay,duration,life,at:state.time-Math.max(0,q.t-q.offset)});
    return q.cue;
  }
  function residue(o,x=o.x,z=o.z,radius=o.sk.radius){
    if(session.campaign)fx("residue",x,z,{i:o.i,sk:o.sk,ux:o.ux,uz:o.uz,radius,range:o.sk.range,width:o.sk.width,life:2});
  }
  function strike(m,o,factor=1,poise=1,deferSkillLink=false){
    const sk=o.sk;
    if(sk.slow)slow(m,sk,o.t);
    hit(m,sk,{power:factor,poise,source:o,deferSkillLink});
  }
  function propagateSkillLink(directMobs,sk,factor,poiseFactor,o){
    if(!isHaart(o.sheet)||!directMobs.length)return;
    const liveDirect=directMobs.filter(m=>!m.site.resource&&m.mindLinkUntil>state.time);
    if(!liveDirect.length)return;
    const directSet=new Set(liveDirect);
    for(const b of mobs){
      if(directSet.has(b)||b.site.resource||!available(b)||!(b.mindLinkUntil>state.time))continue;
      if(liveDirect.some(m=>dist(m,b)<=linkRange)){
        if(sk.slow)slow(b,sk,o.t);
        hit(b,sk,{power:factor*.65,poise:poiseFactor*.65,source:o,isLinkEcho:true});
      }
    }
    if(liveDirect.length>=2){
      for(const m of liveDirect){
        if(!available(m))continue;
        if(liveDirect.some(other=>other!==m&&dist(m,other)<=linkRange)){
          hit(m,sk,{power:factor*.25,poise:poiseFactor*.25,source:o,isLinkEcho:true});
        }
      }
    }
  }
  function push(m,o,reach){
    if(!reach||m.dead||m.practice||m.site.resource||m.site.isBoss||m.rooted>0)return;
    m.aggressive=true;
    const d=dist(m,o)||1;
    const x=m.x,z=m.z;
    move(m,reach*(m.x-o.x)/d,reach*(m.z-o.z)/d);
    m.slide={at:state.time,dx:x-m.x,dz:z-m.z};
  }
  function slow(m,sk,time){
    if(!sk.slow||m.site.resource)return;
    const duration=sk.id==="R01"?Math.min(sk.slow,sk.duration-time):sk.slow;
    if(duration>0&&(!m.slow||sk.slowSpeed<m.slowSpeed||sk.slowSpeed===m.slowSpeed&&duration>m.slow)){
      m.slowSpeed=sk.slowSpeed;m.slow=duration;
      if(!sk.slowSpeed){m.rooted=duration;m.dash=null;}
    }
  }
  function tickField(o,dt){
    const {rift}=session;
    const {i,sk}=o;
    o.t+=dt;
    if(sk.id==="R04"){
      const dtShot=sk.interval||0;
      while(o.launched<sk.hits&&o.t+1e-8>=o.launched*dtShot){
        const j=o.launched++,targets=o.targets.filter(available);
        if(!targets.length){
          const next=target(sk.range);
          if(next){targets.push(next);o.targets.push(next);}
        }
        if(targets.length){
          const path=trickPath(o,targets[j%targets.length],j%2?-1:1,p.domain);
          o.paths[j]=path;o.cue.paths[j]=path.view;
        }
      }
      o.paths.forEach((path,j)=>refract(path,(o.t-dtShot*j+1e-8)/Math.max(.001,sk.delay)));
    }
    const vortex=(i===4||sk.id==="R05"||sk.pull>0)&&sk.shape!=="fan";
    // A field may outlast its final hit. Keep the control effect for its own
    // duration without inventing extra damage pulses or truncating a salvo.
    const end=(sk.id==="R01"?0:sk.delay||0)+(sk.duration||0),lingering=vortex&&o.t+1e-8<end;
    if(vortex&&o.t+1e-8>=(sk.delay||0)&&o.t<=end+1e-8){
      for(const m of mobs)if(!m.site.resource&&available(m)&&rift.contains(sk,o,m)){
        slow(m,sk,o.t);
        if(!m.rooted&&!m.site.isBoss&&sk.pull){
          lunge(m,o,dt*sk.pull);
          m.pulledUntil=state.time+.35;
        }
      }
    }
    if(o.count>=rift.ticks(sk)){o.done=!lingering;return;}
    if(o.t+1e-8<o.next)return;
    const first=o.count===0,last=o.count+1>=rift.ticks(sk);
    const activeRadius=o.overrideRadius||sk.radius;
    const area={i,sk,radius:activeRadius,color:sk.tint};
    const boost=o.chaosBoost||1;
    if(sk.shape==="fan"){
      if(sk.id==="H04"){
        const set=new Set(o.targets);
        for(const m of mobs)if(available(m)&&!m.site.resource&&m.mindLinkUntil>state.time&&dist(o,m)<=15)set.add(m);
        o.targets=[...set];
      }
      const direct=[];
      const factor=(1+(o.paths?.[o.count]?.bonus||0))*boost;
      for(const m of o.targets)if(available(m)){
        direct.push(m);
        strike(m,o,factor,1,true);
        push(m,o,sk.push);
        if(last)residue(o,m.x,m.z,1);
      }
      if(sk.id==="H04"){
        const drained=direct.filter(m=>!m.site.resource).length;
        if(drained>0){
          const stNow=stats();
          const heal=Math.round(stNow.maxHp*.06*drained);
          if(heal>0&&!incapacitated?.()){
            p.hp=Math.min(stNow.maxHp,p.hp+heal);
            fx("number",p.x,p.z,{text:"+"+heal,color:"#7fffb0",size:15,life:.85});
          }
          p.mindAmpStacks=Math.min(5,(p.mindAmpTime>0?(p.mindAmpStacks||0):0)+drained);
          p.mindAmpTime=5;
          invalidate?.();
        }
      }else{
        propagateSkillLink(direct,sk,factor,1,o);
      }
    }else if(sk.id==="H05"){
      const victims=[];
      for(const m of mobs){
        if(!available(m))continue;
        if(rift.contains(sk,o,m)||(!m.site.resource&&m.mindLinkUntil>state.time&&dist(o,m)<=16)){
          victims.push(m);
          if(!m.site.resource)applyMindLink?.(m);
        }
      }
      const linkedCount=mobs.filter(b=>!b.site.resource&&available(b)&&b.mindLinkUntil>state.time).length;
      const netMult=1+Math.min(.8,Math.max(0,linkedCount-1)*.2);
      fx("blast",o.x,o.z,{...area,life:.78,small:false,index:0,centerX:o.x,centerZ:o.z,extent:activeRadius,targets:victims.filter(v=>!v.site.resource)});
      residue(o);state.shake=Math.max(state.shake,.28);
      for(const m of victims)strike(m,o,netMult*boost,netMult,true);
    }else{
      const checkSkill=o.overrideRadius?{...sk,radius:o.overrideRadius}:sk;
      if(sk.barrier){
        residue(o);
      }else if(vortex&&first){
        const span=((sk.hits||1)-1)*(sk.interval||0);
        fx("vortex",o.x,o.z,{...area,life:Math.max(sk.duration||0,span+(span>(sk.duration||0)?.24:0),.4),launchX:o.launchX,launchZ:o.launchZ});
        residue(o);
      }else if(i===0){
        fx("element-hit",o.x,o.z,{...area,life:1.52});
        residue(o);
        state.shake=Math.max(state.shake,.16);
      }else if(sk.id==="R06"){
        fx("blast",o.x,o.z,{...area,life:1.18,small:false});
        residue(o,o.x,o.z,activeRadius);state.shake=Math.max(state.shake,.48);
      }else if(sk.id==="N07"){
        if(last){
          fx("blast",o.x,o.z,{...area,radius:activeRadius,life:1.12,small:false,index:1,centerX:o.x,centerZ:o.z,extent:activeRadius});
          residue(o,o.x,o.z,activeRadius);state.shake=Math.max(state.shake,.46);
        }else state.shake=Math.max(state.shake,.18);
      }else if(i===7||sk.burnPower!=null&&first){
        const a=o.count*2.4,offset=i===7&&!last?sk.radius*.52:0;
        const x=o.x+Math.sin(a)*offset,z=o.z+Math.cos(a)*offset;
        const radius=i===6?sk.radius:sk.radius*.42;
        if(i===6)fx("burn",o.x,o.z,{...area,life:sk.duration});
        fx("blast",x,z,{...area,radius,life:i===6?1.18:last?.69:Math.max(.69,(sk.interval||0)+.05),small:i===7,index:o.count,centerX:o.x,centerZ:o.z,extent:sk.radius});
        residue(o,x,z,radius);state.shake=Math.max(state.shake,i===6?.44:.16);
      }
      const burn=sk.burnPower!=null&&!first;
      let factor=(burn?sk.burnPower:1)*boost,poiseFactor=burn?sk.burnPoise:1;
      if(sk.id==="N07"&&(sk.hits||1)===2){
        factor=(first?.25:1.75)*boost;
        poiseFactor=first?.25:1.75;
      }
      const direct=[];
      for(const m of mobs)if(available(m)&&rift.contains(checkSkill,o,m)){
        direct.push(m);
        if(sk.id==="N07"&&first&&!m.site.resource){
          m.slowSpeed=0;m.slow=Math.max(m.slow||0,1.2);m.rooted=Math.max(m.rooted||0,1.2);m.dash=null;
          if(!m.site.isBoss){m.action=m.warn=null;m.windup=0;}
        }
        if(sk.id==="H03"&&!m.site.resource&&!m.site.isBoss){
          m.puppetUntil=Math.max(m.puppetUntil||0,state.time+3);
          m.puppetSheet=o.sheet;
          if(!(m.puppetNextHit>state.time))m.puppetNextHit=state.time+.35;
        }
        if(sk.id==="H06"&&first&&!m.site.resource){
          m.slowSpeed=0;m.slow=Math.max(m.slow||0,1);m.rooted=Math.max(m.rooted||0,1);m.dash=null;
          if(!m.site.isBoss&&m.action?.pending)m.action=null;
        }
        strike(m,o,factor,poiseFactor,true);
        if(sk.id==="N07"&&first&&!m.site.resource)applyWeakMark?.(m,8);
        if(sk.push)push(m,o,sk.push);
      }
      propagateSkillLink(direct,sk,factor,poiseFactor,o);
    }
    o.count++;
    o.next=(sk.delay||0)+o.count*(sk.interval||0);
    o.done=last&&!lingering;
  }
  function spells(dt){
    const {rift}=session;
    for(const q of state.projectiles){
      const {sk}=q,from=q.d;
      q.t+=dt;
      if(q.t+1e-8<q.offset)continue;
      if(!q.cue)launch(q);
      const flight=q.t-q.offset-(sk.delay||0);
      if(flight<0)continue;
      if(!q.trail&&sk.id==="N06"){residue(q,q.x,q.z,sk.width);q.trail=true;}
      q.d=Math.min(sk.range,flight*sk.speed);
      const newlyHit=[];
      for(const m of mobs)if(available(m)&&!q.seen.has(m)&&rift.contains(sk,q,m,from,q.d)){
        q.seen.add(m);
        if(sk.push)push(m,q,sk.push);
        const broken=m.broken>0;
        let poiseMult=1;
        if(sk.id==="R03"&&!m.site.resource){
          const neg=p.territory&&p.territory.until>state.time?p.territory:
            state.fields.find(f=>f.sk.id==="R01"&&f.t<=f.sk.duration+1e-8);
          if(neg&&dist(m,neg)<=(neg.radius||neg.sk?.radius||8.5)+1e-6){
            poiseMult=1.5;
            const rootDur=(sk.slow||1.6)*1.5;
            m.slowSpeed=0;m.slow=Math.max(m.slow||0,rootDur);m.rooted=Math.max(m.rooted||0,rootDur);m.dash=null;
          }
        }
        strike(m,q,q.chaosBoost||1,poiseMult,true);
        if(!m.site.resource)newlyHit.push(m);
        fx("element-hit",m.x,m.z,{i:q.i,index:q.index,sk,broken,ux:q.ux,uz:q.uz,y:m.reaction.y,scale:m.site.size,
          lean:q.seen.size%2?1:-1,life:q.i===1?.76:q.i===6?.86:.53});
        if(q.i!==6&&q.index===(sk.hits||1)-1)residue(q,m.x,m.z,Math.min(1.8,sk.width*.6));
      }
      if(isHaart(q.sheet)&&(newlyHit.length||q.d>=sk.range)){
        const allDirect=[...q.seen].filter(x=>!x.site.resource);
        if(newlyHit.length&&allDirect.length>=2){
          for(const m of allDirect){
            if(q.resonated.has(m)||!available(m))continue;
            if(allDirect.some(other=>other!==m&&dist(m,other)<=linkRange)){
              q.resonated.add(m);
              hit(m,sk,{power:.25,poise:.25,source:q,isLinkEcho:true});
            }
          }
        }
        if(allDirect.length){
          for(const b of mobs){
            if(q.seen.has(b)||q.echoed.has(b)||b.site.resource||!available(b)||!(b.mindLinkUntil>state.time))continue;
            if(q.d<sk.range&&rift.contains(sk,q,b,q.d,sk.range))continue;
            if(allDirect.some(m=>dist(m,b)<=linkRange)){
              q.echoed.add(b);
              if(sk.slow)slow(b,sk,q.t);
              hit(b,sk,{power:.65,poise:.65,source:q,isLinkEcho:true});
            }
          }
        }
      }
    }
    state.projectiles=state.projectiles.filter(q=>q.d<q.sk.range);
    for(const o of state.fields)tickField(o,dt);
    state.fields=state.fields.filter(o=>!o.done);
  }

  return {begin,aimVector,cast,spells};
}
