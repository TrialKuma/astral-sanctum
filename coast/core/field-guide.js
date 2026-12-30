"use strict";

// The journal owns the destination. This guide may point to a practice
// target, illuminate an optional pickup or offer a cast; it never advances
// the chapter, spends orbs or schedules a pause by itself.
function createCoastFieldGuide({session,state:s,zone,stats,dist,canCast,target,save}){
  const {player:p,story,defeated:d}=s;
  const heads=new Map(s.mobs.filter(m=>!m.member).map(m=>[m.site.id,m]));
  const sentries=s.mobs.filter(m=>m.site.hazard);
  let previous=null,receipt=null,tip=null,quietUntil=0,resistedUntil=0,nextUpgradeCheck=0,nextForgeCheck=0;
  // A lesson can be visible before the player taps, and a paid shot can
  // still miss. Keep seeing, casting and landing the burst independent.
  let caption=null,held=null;
  const seen=phase=>story["practice-seen-"+phase]||story["practice-"+phase];
  const dangerTaught=Object.keys(story).some(key=>key.startsWith("tip-danger-")&&story[key]);
  function shown(row){
    if(row!==caption?.row)caption=null;
    if(tip&&row!==tip.row)tip=null;
    if(!row)return;
    if(row.lesson)held=row.lesson;
    const phase=row.lesson?.phase||row.practice;
    if(phase&&!seen(phase)){
      story["practice-seen-"+phase]=true;
      if(!row.lesson)caption={row,until:s.time+3.6};
      save();
    }else if(row===tip?.row&&!story[tip.key]){
      story[tip.key]=true;
      quietUntil=s.time+9;
      save();
    }
  }
  function prompt(lead,phase,text){
    if(caption?.row.practice===phase&&caption.row.lead===lead&&s.time<caption.until)return caption.row;
    if(seen(phase)||s.firstBreak||phase==="stock"&&(seen("paint")||seen("basic")))return {lead};
    return {lead,practice:phase,cue:phase,text};
  }
  const near=(m,r)=>!!m&&!m.dead&&dist(p,m)<=r;
  function hit(m,action,result,broken,basic){
    if(basic||m.site.resource||m.practice||!result.damage)return;
    if(result.affinity==="resist")resistedUntil=s.time+3;
    if(result.affinity!=="weak"||m.site.home!=="port"||
       story.firstBurst||story.skipPractice||session.campaign.hero!=="knibbs"||d.chime)return;
    if(!broken){
      // A player who fired unaided already knows the first cast.
      if(action.id==="N01"&&(m===crab||m===ray)&&!seen("paint")){
        story["practice-paint"]=true;
        if(m.hp>0)save();
      }
      previous={m,life:m.used,card:action.id,number:result.damage,crit:result.critFactor,super:result.superFactor,at:s.time};
      return;
    }
    // Compare the same card on the same life, using the two committed hits
    // including overkill. Never manufacture a multiplier or a sample number.
    const pair=previous?.m===m&&previous.life===m.used&&previous.card===action.id&&
      previous.crit===result.critFactor&&previous.super===result.superFactor&&s.time-previous.at<24;
    receipt={until:s.time+3.1,note:pair?previous.number+" → "+result.damage:result.damage+" 伤害"};
    previous=null;
    story.firstBurst=true;
    // Lethal hits are journalled with the kill, including the remaining charge.
    if(m.hp>0)save();
  }
  const crab=heads.get("dock-salt"),tree=heads.get("harvest-0"),ray=heads.get("west-pack");
  function learning(){
    if(story.firstBurst||story.skipPractice||d["west-pack"]||d["east-pack"]||d.chime||
       !story.shoal&&!story.hunter||session.campaign.hero!=="knibbs")return;
    const i=session.rift.index("N01"),skill=session.rift.skills[i];
    if(skill&&s.deck.includes(i)&&s.unlockedSkills[i]&&skill.elements.includes("fire"))return skill;
  }
  function assist(victim){
    // An actual connected opener can guarantee its normal draw, never a
    // free cast, a replacement orb, or a new colour. End at the first BREAK.
    if(s.firstBreak||victim!==tree&&victim!==crab&&victim!==ray)return false;
    const skill=learning();
    return !!skill&&s.orbs.length<skill.cost.length&&!s.unlockedSkills.some((on,i)=>on&&session.rift.skills[i]!==skill);
  }
  function harbor(){
    const skill=learning();
    if(!skill||seen("burst")&&!held)return;
    const i=session.rift.index(skill.id),ready=canCast(i);
    // Walking straight west bypasses either stop. The ray can still provide
    // the second half of the lesson if the crab was killed early.
    const m=near(ray,18)?ray:crab;
    if(!near(m,46)||m.site.element!=="ice"||m===crab&&(d["dock-salt"]||p.x<m.site.x-18))return;
    const range=dist(p,m);
    if(m===crab&&!seen("paint")&&!seen("basic")&&!s.firstBreak&&!d["harvest-0"]&&
       near(tree,17)&&range>13&&(!ready||dist(p,tree)<=stats().range)){
      return ready?{lead:tree.site.id}:prompt(tree.site.id,"stock","靠近金叶榉，自动普攻攒珠");
    }
    const mark={lead:m.site.id};
    const flying=s.fields.some(f=>f.sk.id===skill.id&&!f.count);
    if(flying||s.aim||p.roll||s.activeEvent)return mark;
    if(!m.broken&&m.red>0){
      return prompt(m.site.id,"basic","普攻打空红条，留住火珠");
    }
    if(!ready)return prompt(m.site.id,"stock","靠近后，普攻攒火珠");
    const phase=m.broken>0?"burst":"paint";
    // A prompt may never advertise a shot that a normal tap couldn't take.
    // Leave a moment for the break animation to land before stopping time.
    const pending=held?.phase===phase&&held.target===m&&held.i===i;
    if((seen(phase)&&!pending)||range>Math.min(8,skill.range)||target(skill.range)!==m||
       m.broken>0&&(m.breakDuration-m.broken<.28||m.broken<.7))return mark;
    return {...mark,lesson:pending?held:{phase,i,target:m}};
  }
  function resolve(lesson,skip,begin,cast){
    if(!s.running||!lesson||!learning()||held&&held!==lesson)return false;
    const {i,phase,target:m}=lesson,offer=harbor()?.lesson;
    held=null;
    if(!offer||offer.i!==i||offer.target!==m||offer.phase!==phase)return false;
    if(skip){
      story.skipPractice=true;save();return true;
    }
    if(!begin(i))return false;
    // Go through normal aim, payment, projectile travel and combat. The
    // target and all clocks are unchanged since the offer was made.
    const key="practice-"+phase;
    story[key]=true;
    if(cast(s.aim.x,s.aim.z))return true; // the cast saves the payment and flag together
    delete story[key];
    return false;
  }
  // Side pickups get their own ground ring, never the main arrow or quest.
  const landmarks=new Map((session.world.worldEvents||[]).map(e=>[e.id,e]));
  const stops={
    "west-pack":[["harvest-3",26],["harvest-6",42]],
    "east-pack":[["vein-cantor",24],["vein-edge",32],["altar-port",25],["vein-coast",28]],
    "cliff-mill":[["harvest-15",27],["vein-mill",30]],
    "chime":[["harvest-16",26]],
    "alley":[["supplies-10",27],["supplies-2",29],["supplies-11",24]],
    "market":[["lane-g-010",22]],
    "stairs":[["lane-g-775",22],["supplies-16",28]],
    "rift":[["lane-g-172",26],["lane-g-599",26],["trial-guild",18]],
    "pl-haze":[["pl-270",24]],
    "pl-scales":[["pl-226",24],["altar-plorant",29]],
    "pl-door":[["pl-95",26],["pl-100",29]],
    "pl-orbit":[["pl-42",18],["pl-26",22]],
    "pl-giant":[["pl-37",28],["pl-55",23],["pl-25",24]],
    "ne-reefkeeper":[["ne-001",26],["ne-007",28]],
    "ne-lantern":[["ne-020",26],["altar-north",26]],
    "ne-warden":[["ne-068",24]],
    "ne-leviathan":[["ne-092",28]]
  };
  const gains={bud:"血量上限",dew:"回血速度",salt:"攻击力",focus:"击溃力",mana:"魔力"};
  let deaths=s.deaths,retry=null;
  // Offer one nearby, available pickup on the first return to each camp.
  // Never re-route a loaded save just because it has a death on record.
  function recovery(here){
    if(deaths!==s.deaths){
      deaths=s.deaths;
      retry=null;
      const key="tip-return-"+here;
      if(!story[key]){
        let closest=40;
        for(const m of heads.values()){
          const a=m.site;
          if(a.home!==here||a.hazard||!a.resource||m.dead||!gains[a.loot])continue;
          const score=dist(p,m);
          if(score>=closest)continue;
          retry=m;
          closest=score;
        }
        if(retry){
          story[key]=true;
          quietUntil=s.time+6;
        }
      }
    }
    if(!retry)return;
    if(retry.site.home!==here||s.time>=quietUntil||!near(retry,40)||s.time<s.dangerUntil){
      retry=null;
      return;
    }
    return {spot:retry,text:"顺路提升"+gains[retry.site.loot]};
  }
  function waypoint(route,m){
    const leg=stops[route[2]];
    if(!leg||!m||m.aggressive||s.aim||s.activeEvent||s.time<s.dangerUntil)return;
    const remaining=dist(p,m);
    if(remaining<14||m.site&&m.site.home!==zone())return;
    let best=null,closest=Infinity;
    for(const [id,reach] of leg){
      const point=heads.get(id)||landmarks.get(id);
      if(!point||(point.site||point).home!==zone()||point.dead||d[id]||s.worldEvents[id]||s.altarCooldowns[id]>s.time)continue;
      const delta=dist(p,point),ahead=dist(m,point);
      if(delta>reach||delta>=closest||ahead>remaining+2||delta+ahead>remaining+17)continue;
      const site=point.site;
      if(!gains[site?.loot]&&point.kind!=="altar"&&point.kind!=="trial")continue;
      best={spot:point};
      closest=delta;
    }
    return best;
  }
  function hint(route,key,title,note,focus){
    if(story["tip-"+key]||s.time<quietUntil)return;
    tip={key:"tip-"+key,until:s.time+3.6,zone:zone(),id:route[2],row:{title,text:note,cue:focus||"note"}};
    return tip.row;
  }
  function advise(route,npc){
    if(s.fallenAt!=null||s.recoverUntil!=null||s.travel||s.court?.inside||s.reach?.active||s.dwelling?.inside||!s.running)return;
    const here=zone(),hero=session.campaign.hero;
    if(receipt?.until>s.time&&here==="port"&&hero==="knibbs")return {title:"击溃 · 克制",text:receipt.note,cue:"burst"};
    if(route[2]?.startsWith("drop/"))return;
    const back=recovery(here);
    if(back)return back;
    if(here==="port"&&hero==="knibbs"){
      const first=harbor();
      if(first)return first;
    }
    const m=heads.get(route[2]);
    if(m?.warn&&!story["tip-roll"]&&!p.roll&&near(m,14)){
      const tell=hint(route,"roll","躲避","重击落下前翻滚","roll");
      if(tell)return tell;
    }
    if(tip?.until>s.time&&tip.zone===here&&tip.id===route[2]&&
       !(tip.row.cue==="resonate"&&!Object.values(s.imprints).some(Boolean)))return tip.row;
    if(s.aim||s.activeEvent)return;
    if(s.time<quietUntil)return waypoint(route,m||npc);
    const local=(key,title,note,focus)=>hint(route,key,title,note,focus);
    if(!story["tip-danger"]&&!dangerTaught){
      const guard=sentries.find(b=>b.site.home===here&&near(b,21));
      if(guard)return local("danger",guard.site.sector,"强敌可绕行，强化后再战");
    }
    if(!story["tip-resist"]&&resistedUntil>s.time)
      return local("resist","抵抗","同系伤害低，换个属性");
    if(!story["tip-wild"]&&s.orbs.includes("prism"))
      return local("wild","虹珠","可替代任意一颗珠","stock");
    if(!story["tip-resonate"]&&Object.values(s.imprints).some(Boolean))
      return local("resonate","共鸣","点共鸣，学会新技能","resonate");
    // A card preview computes every modifier and upgrade cost. Keep it out
    // of the normal HUD frame loop, especially while hunting for more cores.
    if(!story["tip-upgrade"]&&s.materials.scroll>0&&s.time>=nextUpgradeCheck&&s.time>=s.dangerUntil){
      nextUpgradeCheck=s.time+1;
      if(s.deck.some(i=>session.career.api.cardInfo(i)?.upgrade.ready))
        return local("upgrade","强化","在技能卡册升级术式","build");
    }
    if(!story["tip-ward"]&&p.barrierTime>0)
      return local("ward","障壁","持续期间减伤 33%");
    if(!story["tip-ric"]&&hero==="ric"&&here==="guild"&&story.informant&&!d.alley)
      return local("ric","领域","站在圈内，普攻变诡弹");
    if(!story["tip-link"]&&hero==="haart"&&here==="plorant"&&near(m,24))
      return local("link","牵心丝","连住近敌，一起受击");
    if(!story["tip-surge"]&&here==="plorant"&&["surge","clear"].includes(stats().law))
      return local("surge","涌流","交战时自动补珠","stock");
    if(!story["tip-wet"]&&here==="north-ebisdo"&&stats().law==="wet")
      return local("wet","共鸣","冰、暗术式更强");
    if(!story["tip-rest"]&&p.hp<stats().maxHp*.45&&s.time>s.dangerUntil&&!s.mobs.some(m=>m.aggressive&&!m.dead))
      return local("rest","休整","回营地罗盘回血");
    if(!story["tip-forge"]&&s.time>=nextForgeCheck){
      nextForgeCheck=s.time+.5;
      if(session.career.api.nearForge()&&session.career.api.gearInfo(s.weapon)?.modify.ready)
        return local("forge","锻造","随机强化一项武器属性","forge");
    }
    if(!story["tip-beacon"]&&s.relicPulse?.kind==="activate"&&s.relicPulse.time>0&&s.time>8)
      return local("beacon","信标","脱战后可传送回来");
    if(!story["tip-aim"]&&s.deck.length>=2&&near(m,18)&&!m.aggressive)
      return local("aim","技能","长按查看，拖出瞄准");
    if(!story["tip-full"]&&s.orbs.length===s.orbCapacity&&s.deck.some(canCast)&&s.time>=s.dangerUntil)
      return local("full","珠满","先放技能，再攒新珠","stock");
    return waypoint(route,m||npc);
  }
  return {hit,advise,assist,resolve,shown};
}
