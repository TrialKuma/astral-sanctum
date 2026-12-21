"use strict";

// One combat system per expedition. Hero data may change between actions,
// while a released shot keeps the stats and trajectory it launched with.
const CoastCombat=(()=>{
  const centers={crab:.82,bellcrab:1.04,stag:1.26,snail:.88,ray:1.04,brute:1.48,keeper:1.55,skipper:1.1,warden:1.86};
  const MIND_LINK_RANGE=6.8,MIND_LINK_MAX=5,MIND_LINK_DURATION=6;

  function create(context){
    const {session,state,p,mobs,trial,encounter,mechanics,dist,available,stats,fx,kill,save,floor,onHit}=context;
    // Contact cues are world-space snapshots, independent of animation sockets.
    function contact(m,source,crit,superCrit,broken,swing){
      const i=source?.i??-1, line=source?.sk?.shape==="line";
      const radial=source&&i!==5&&!line;
      let x=line?source.ux:m.x-(radial?source.x:p.x),z=line?source.uz:m.z-(radial?source.z:p.z);
      if(x*x+z*z<.0001){x=m.x-p.x;z=m.z-p.z;}
      const d=Math.hypot(x,z);
      let ux=d?x/d:0,uz=d?z/d:1;
      const melee=swing && swing.weapon!=="wand" ? swing.weapon : null;
      const side=melee?swing.side:source?.kind==="pulse"?source.side:
        (line?source.seen.size:++m.contactIndex)%2?1:-1;
      // Slash A and the low return impart opposite transverse impulses.
      // Keep the authored line for both victims of a piercing attack.
      if(melee==="blade"&&!session.campaign?.haart){
        const cross=side*(side>0?.71:.56),ahead=Math.sqrt(1-cross*cross);
        ux=swing.ux*ahead+swing.uz*cross;uz=swing.uz*ahead-swing.ux*cross;
      }else if(melee==="spear"){ux=swing.ux;uz=swing.uz;}
      const scale=m.site.size,kind=m.site.isBoss?m.site.type:m.site.kind;
      const y=melee?strikeHeight(m):(centers[kind]||1)*scale;
      const dot=source?.sk?.burnPower!=null&&source.count>0;
      const weight=(dot?.17:i<0?(melee==='blade'?(side>0?.91:1.02):melee==='spear'?.96:.42):[1,.95,1,1,.34,1.08,1.34,.72][i])*
        (superCrit?1.45:crit?1.17:1)*(m.hp===0?1.24:1);
      const inset=melee?Math.min(d*.28,scale*(kind==="crab"?.46:.31)):0;
      const cue=fx("contact",m.x-(melee?swing.ux*inset:0),m.z-(melee?swing.uz*inset:0),
        {i,sk:source?.sk,ux,uz,y,scale,side,weight,crit,superCrit,broken,dot,kindHit:kind,melee,life:.38});
      if(!m.reaction||state.time-m.reaction.at>.16||weight>=m.reaction.weight||!m.hp)m.reaction=cue;
      if(i>=0&&!dot)m.tagResume=state.time+(i===0||i===6?.58:.34);
      if(i===1||i===2)state.shake=Math.max(state.shake,i===1?.145:.13);
      return cue;
    }

    function isHaart(sheet){
      if(sheet?.hero)return sheet.hero==="haart";
      const {campaign}=session;
      return !!(campaign&&(campaign.hero==="haart"||campaign.haart));
    }
    function applyMindLink(m){
      if(m.site.resource||!available(m))return [];
      const until=state.time+MIND_LINK_DURATION;
      m.mindLinkUntil=Math.max(m.mindLinkUntil||0,until);
      const peers=mobs.filter(b=>b!==m&&!b.site.resource&&available(b)&&dist(m,b)<=MIND_LINK_RANGE)
        .sort((a,b)=>dist(m,a)-dist(m,b)).slice(0,MIND_LINK_MAX);
      for(const b of peers)b.mindLinkUntil=Math.max(b.mindLinkUntil||0,until);
      return peers;
    }
    function activeMindLinked(m){
      if(!(m.mindLinkUntil>state.time))return [];
      return mobs.filter(b=>b!==m&&!b.site.resource&&available(b)&&b.mindLinkUntil>state.time&&dist(m,b)<=MIND_LINK_RANGE)
        .sort((a,b)=>dist(m,a)-dist(m,b));
    }
    function hit(m,action,{power=1,poise=1,source=null,swing=null,sheet=null,isLinkEcho=false,deferSkillLink=false}={}){
      if(!available(m))return;
      const {rift}=session;
      const st=sheet||source?.sheet||stats(),basic=action.tags.includes("basic");
      // An attack keeps its caster through a handoff. A mid-flight swap
      // cannot add a link to another hero’s spell or strip one from Haart.
      const links=!isLinkEcho&&isHaart(st)&&!m.site.resource;
      if(links)applyMindLink(m);
      const echoLink=()=>{
        if(!links||(!basic&&deferSkillLink))return;
        const peers=activeMindLinked(m).slice(0,MIND_LINK_MAX);
        for(const b of peers){
          if(basic){
            const dLink=dist(m,b)||1;
            fx("pulse",m.x,m.z,{weapon:"wand",linked:b,
              origin:[m.x,floor(m.x,m.z)+strikeHeight(m),m.z],
              X:b.x,Z:b.z,y:strikeHeight(b),
              ux:(b.x-m.x)/dLink,uz:(b.z-m.z)/dLink,
              side:-1,duration:.11,life:.22});
          }
          hit(b,action,{power:power*.65,poise:poise*.65,source,swing,sheet,isLinkEcho:true});
        }
      };
      const defense=m.site.resource?0:st.enemyDefense;
      const isBrk=m.broken>0;
      const crit=m.simCrit!=null?m.simCrit!=="normal":!m.practice&&session.random()<rift.critChance(st,action);
      const superCrit=m.simCrit!=null?m.simCrit==="super":crit&&session.random()<st.sCritRate;
      const options={power,poise,defense,target:m.site.element,broken:isBrk,crit,superCrit,red:m.red};
      // A hit that triggers BREAK still resolves against the pre-hit defense.
      const result=rift.resolveDamage(st,action,options);
      if(m.site.regionSite)mechanics(m)?.beforeHit?.(m,action,result,encounter);
      const {damage,attack,elementFactor:mWeak,breakFactor:mBrk,critFactor,superFactor}=result;
      if(trial){
        onHit({...result,target:m.site.name,source:basic?"普攻":action.name,
          skill:result.mult,broken:mBrk,crit,superCrit,isBrk});
      }

      // 记录点亮哪些顶部独立乘区桶
      const nowT = state.time;
      state.litBuckets.atk = nowT + 0.3;
      if (mWeak > 1.01) state.litBuckets.weak = nowT + 0.35;
      if (isBrk) state.litBuckets.brk = nowT + 0.4;
      if (crit) state.litBuckets.crit = nowT + 0.35;
      if (superCrit) state.litBuckets.scrit = nowT + 0.5;

      if (damage > state.bestHit) state.bestHit = damage;

      if ((isBrk || superCrit) && (!state.burst || state.burst.until<state.time || damage>state.burst.damage)) {
        const factors=[["防御",result.defenseFactor],["强化",attack],["元素",mWeak],["击溃",mBrk],["追伤",result.punishFactor],["暴击",critFactor],["超暴",superFactor]];
        state.burst={damage,until:state.time+1.55,factors:factors.filter(([,n])=>n!==1)};
      }
      if(damage>0){m.lastExchange=state.time;m.healCarry=0;}
      m.hp = Math.max(0, m.hp - damage);
      const cue=contact(m,source,crit,superCrit,isBrk,swing);
      m.flash = 0.16;
      if(!m.site.resource){
        context.guideHit?.(m,action,result,isBrk,basic);
        if(!basic&&!m.practice)source?.token?.record?.(source.token);
        m.aggressive=true;m.returning=false;
        state.dangerUntil=state.time+session.rules.combat.disengageTime;
      }

      const fmtDmg=Math.round(damage).toLocaleString("zh-CN");
      if(superCrit)state.shake=Math.max(state.shake,.55);
      const critical=superCrit?"超暴击 ":crit?"暴击 ":"";
      const advantage=result.affinity==="weak"?"克制 ":result.affinity==="resist"?"抵抗 ":"";
      const spread=superCrit?1.4:crit?1.2:1;
      const number=fx("number",m.x+(session.random()-.5)*spread,m.z,{
        // Keep the log intact. The field paints the result of this hit, even
        // if the same hit depletes the target's last point of poise below.
        text:damage?critical+advantage+fmtDmg:"",
        digits:damage?fmtDmg:"",element:result.element||"none",affinity:result.affinity,compact:!!m.group,
        readoutKey:m.member?m.site.id+"/"+m.member:m.site.id,
        color:rift.colors[result.element]||"#ffffff",broken:isBrk,
        size:superCrit?22:crit?16.5:13.5,life:superCrit?1.05:crit ? .85 : .72,
        weight:cue.weight,side:cue.side,y:cue.y,skill:cue.i,crit
      });
      // A multi-hit area cast can generate dozens of numbers in a single
      // second. Replace the previous tick on this body only.
      if(m.group&&!crit&&!superCrit){
        if(m.readout)m.readout.life=Math.min(m.readout.life,state.time-m.readout.at);
        m.readout=number;number.life=Math.min(number.life,.47);number.size=11;
      }
      if(m.site.regionSite)mechanics(m)?.afterHit?.(m,action,result,encounter);
      if(!m.hp){kill(m);echoLink();return;}
      if(!m.maxSt||m.broken>0){echoLink();return;}
      if(!basic)m.waitForSkill=false;
      if(!basic&&!action.shock){
        if(result.poise>0){
          m.red=Math.min(m.st,m.red+result.poise);
          m.heat=Math.max(m.heat,action.heat);
        }
      }else{
        m.red=Math.max(0,m.red-result.spent);
        if(!m.red)m.heat=0;
        m.st=Math.max(0,m.st-result.poise);
        if(m.st<=1e-7){cue.shatter=true;enterBreak(m);}
        else if(basic&&action.dye){
          // The physical hit spends the previous red segment. The talisman
          // leaves its own mark available for the next sword strike.
          m.red=Math.min(m.st,m.red+action.dye*st.skillMult*st.skillBreakMult*result.poiseFactor);
          m.heat=8;
        }
      }
      echoLink();
    }
    function enterBreak(m){
      const {campaign,rules,career}=session;
      // The global setting scales every authored window from the 6.5 s standard.
      const duration=campaign?(m.site.breakWindow??6.5):6.5;
      m.st=m.red=0;m.broken=m.breakDuration=rules.combat.breakTime*(duration/6.5);m.action=m.dash=null;m.heat=0;m.windup=0;m.warn=null;
      if(campaign){
        // Cancelling a heavy should grant time to reposition on recovery.
        m.cd=Math.max(m.cd,Math.min(.9,m.site.interval*.25));
        m.heavyCd=Math.max(m.heavyCd,Math.min(.9,m.site.interval*.25));
      }
      if(!m.site.resource&&!m.practice)career?.onBreak();
      state.shake=.63;
      state.shots=state.shots.filter(q=>q.source?q.source!==m:q.from!==m.site.id);
      fx("break",m.x,m.z,{radius:2.5*m.site.size,color:"#ffdf89",life:.55});
      fx("number",m.x,m.z,{text:"BREAK",color:"#ffdf89",size:22,lift:34,life:1});
      if(!state.firstBreak){state.firstBreak=true;save();}
      if(m.mindLinkUntil>state.time&&!m.site.resource){
        for(const m2 of mobs){
          if(m2===m||m2.dead||m2.site.resource||m2.broken>0||!(m2.maxSt>0)||!(m2.mindLinkUntil>state.time))continue;
          if(dist(m,m2)>MIND_LINK_RANGE)continue;
          const shockAmt=m2.maxSt*.35;
          m2.red=Math.max(0,m2.red-shockAmt);
          if(!m2.red)m2.heat=0;
          m2.st=Math.max(0,m2.st-shockAmt);
          fx("ring",m2.x,m2.z,{radius:1.8*m2.site.size,color:"#72ffd3",life:.42});
          if(m2.st<=1e-7)enterBreak(m2);
        }
      }
    }

    // Nodes are fixed at launch. The last leg follows its locked target even
    // when that target moves sideways or the caster rolls away.
    function trickPath(start,m,side,domain){
      const d=dist(m,start)||1,ux=(m.x-start.x)/d,uz=(m.z-start.z)/d;
      const center=domain||{x:(start.x+m.x)/2,z:(start.z+m.z)/2,radius:Math.max(2.3,d*.46)};
      const node=(along,cross,y)=>({x:center.x+center.radius*(ux*along+uz*cross*side),
        z:center.z+center.radius*(uz*along-ux*cross*side),y});
      const nodes=[node(-.28,.96,1.95),node(.6,-.8,2.42)];
      // Renderers may attach muzzle positions or interpolate the cue. Neither
      // the sweep nor the damage multiplier reads that presentation state.
      const view={nodes:nodes.map(n=>({...n})),target:m,side,bounces:0,bonus:0};
      return {nodes,bounces:0,bonus:0,view};
    }
    function refract(path,progress){
      while(path.bounces<2&&progress>=[.31,.67][path.bounces]){
        const node=path.nodes[path.bounces++];
        path.bonus=.15*path.bounces;
        path.view.bounces=path.bounces;path.view.bonus=path.bonus;
        fx("refraction",node.x,node.z,{y:node.y,life:.16,index:path.bounces});
      }
    }
    function strikeHeight(m){
      const s=m.site,kind=s.isBoss?s.type:s.kind;
      return Math.min(1.98,(centers[kind]||1)*s.size);
    }
    const shared={hit,isHaart,trickPath,refract};
    const skills=createCoastSkills(context,{...shared,linkRange:MIND_LINK_RANGE});
    const attacks=createCoastAttacks(context,{...shared,strikeHeight,centers});
    return {...skills,...attacks,enterBreak};
  }
  return {create};
})();
