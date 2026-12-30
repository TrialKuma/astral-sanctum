"use strict";

// One reward is settled per encounter. Its label and actual gain are
// calculated by the same instance, even if the hero changes mid-flight.
function createCoastRewards({
  session,state,encounter,mechanics,progress,scaleVitals,pushBanner,grantBag,save
}){
  const {p,fx,stats}=encounter;
  const {defeated,cooldowns,mobs}=state;
  // Keep the compact reward glyphs and the accessible full description
  // on the same units, including split rewards and diminishing returns.
  function gainStats(loot,n){
    const g=session.rules.growth,bag=state.bag;
    const val=key=>+(n*g[key]).toFixed(4);
    const speed=count=>g.silkMove*count/(1+g.silkDecay/100*count);
    const entry=(key,label,value=n,unit="")=>({key,label,value:"+"+Math.round(value)+unit});
    const pctEntry=(key,label,pct)=>{
      const num=pct>=2||Math.abs(pct-Math.round(pct))<.05?Math.round(pct):Number(Math.max(.1,pct).toFixed(1));
      return {key,label,value:"+"+num+"%"};
    };
    if(session.campaign){
      const f=session.campaign.tables.formulas;
      const rateDelta=(rKey,cur)=>100*(CoastTables.rating(rKey,cur+n,f)-CoastTables.rating(rKey,cur,f));
      if(loot==="mana")return [entry("magic","魔力",+(n*f.magicPerPoint).toFixed(4),"%")];
      if(loot==="focus")return [entry("poise","击溃力",+(n*f.breakPerPoint).toFixed(4))];
      // Hunt drops grant integer ratings. The character sheet converts the
      // accumulated rating to a percentage with its diminishing returns.
      if(loot==="keen")return [entry("crit","暴击值")];
      if(loot==="pearl")return [pctEntry("crit","暴击率",rateDelta("crit",(bag.keen||0)+(bag.pearl||0)))];
      if(loot==="ember")return [pctEntry("superCrit","超暴击率",rateDelta("super",(bag.ember||0)+(Number(state.eventPerks?.superCrit)||0)))];
      if(loot==="swift")return [pctEntry("speed","移动速度",rateDelta("swift",bag.swift||0))];
      if(loot==="dodge")return [entry("dodge","闪避值")];
      if(loot==="guard")return [entry("block","格挡值")];
      if(loot==="resist")return [entry("resist","抗性值")];
    }
    switch(loot){
      case "salt":return [entry("attack","攻击力",val("salt"))];
      case "bud":return [entry("hp","生命",val("bud"))];
      case "dew":return [entry("regen","回复",val("dew"),"/秒")];
      case "silk":return [pctEntry("speed","移动速度",speed(bag.silk+n)-speed(bag.silk)),entry("haste","攻速",val("silk"),"%")];
      case "bronze":return [entry("focus","击溃力强化",val("bronze"),"%")];
      case "gale":return [entry("orb","产珠",val("orb"),"%"),entry("haste","攻速",val("gale"),"%")];
      case "fault":return [entry("weakDamage","弱点伤害",+(val("fault")*100).toFixed(2),"%")];
      case "echo":return [entry("breakDamage","击溃伤害",+(val("echo")*100).toFixed(2),"%")];
      case "pearl":return [entry("crit","暴击率",val("pearl"),"%"),entry("critDamage","暴击增伤",CoastUnits.show("crit",val("crit")),"%")];
      case "ember":return [entry("superCrit","超暴击率",val("ember"),"%"),entry("superDamage","超暴击增伤",CoastUnits.show("super",val("super")),"%")];
      default:return [];
    }
  }
  const describe=gains=>gains.map(part=>part.label+" "+part.value).join(" · ");
  function gainLabel(loot,n){
    return describe(gainStats(loot,n));
  }
  function tagGain(loot,n){
    if(!n)return "";
    return Object.entries(session.tuning.tagGrowth).filter(([k,rule])=>rule.loot===loot&&session.rules.extra[k])
      .map(([k])=>session.rift.tagNames[k]+" +"+Math.round(n*session.rules.extra[k])+"%").join(" · ");
  }
  function reward(m){
    if(session.campaign&&m.site.elite)return {qty:0};
    return {qty:m.site.firstOnly&&defeated[m.site.id]?0:m.site.amount*(1+(state.worldTier-1)*session.rules.world.dropStep)};
  }
  function kill(m){
    if(m.dead)return;
    const group=m.group||[m],head=group[0],s=head.site;
    m.dead=true;m.aggressive=false;m.warn=null;m.fall=state.time;
    // Let the combat score fade as soon as the last hostile drops.
    // Retreat and monster regeneration retain the full disengage timer.
    if(session.campaign&&!m.site.resource&&!mobs.some(b=>!b.dead&&!b.site.resource&&b.aggressive)){
      state.dangerUntil=state.time;
    }
    state.shots=state.shots.filter(q=>q.source?q.source!==m:q.from!==m.site.id);
    fx("release",m.x,m.z,{radius:m.site.size,color:Coast.resources[s.loot]?.color||"#ffdf89",life:.68,kindHit:m.site.kind});
    if(group.some(b=>!b.dead)){
      m.awaitClear=true;
      return;
    }
    if(head.eventMob){
      for(const b of group){b.awaitClear=false;b.remaining=0;}
      cooldowns[s.id]=Infinity;
      return;
    }
    const {qty}=reward(head);
    defeated[s.id]++;
    for(const b of group){
      b.awaitClear=false;
      b.remaining=Math.max(0,b.remaining-1);
      if(session.campaign)b.used++;
    }
    cooldowns[s.id]=state.time+(head.remaining?s.recharge:s.respawn);
    progress(s);
    session.career?.scatter(head);
    if(s.regionSite)mechanics(head)?.kill?.(head,encounter);
    if(qty){
      // Each member contributes a trail. Only the last arrival carries
      // the group's advertised amount, including when saving mid-flight.
      for(let j=0;j<group.length;j++){
        const {x,z}=group[j];
        state.drops.push({source:s.id,sx:x,sz:z,x,z,age:0,life:session.campaign?.62+j*.036:.18,
          loot:s.loot,qty:j===group.length-1?qty:0,spawnAt:state.time});
      }
    }
    if(s.type==="warden"){
      state.worldTier++;
      for(const mob of mobs)if(!mob.dead)scaleVitals(mob,mob.hp/mob.maxHp,mob.maxSt?mob.st/mob.maxSt:0);
      pushBanner("世界阶位 "+state.worldTier,"全岛精华掉落 ×"+state.worldTier);
    }
    save();
  }
  function collectDrops(now){
    // Kiting away during the pickup animation must not forfeit a reward.
    for (let i = state.drops.length - 1; i >= 0; i--) {
      const drop = state.drops[i];
      drop.age=now-drop.spawnAt;
      if(drop.kind){
        if(session.career.collect(drop)){state.drops.splice(i,1);save();}
        continue;
      }
      const u=Math.min(1,Math.max(0,(drop.age-.12)/(drop.life-.12)));
      drop.x=drop.sx+(p.x-drop.sx)*u*u;
      drop.z=drop.sz+(p.z-drop.sz)*u*u;
      if (u>=1) {
        state.drops.splice(i, 1);
        if(!drop.qty)continue;
        const before=stats(),gains=gainStats(drop.loot,drop.qty),increase=describe(gains);
        grantBag(drop.loot,drop.qty);
        const after=stats();
        if(drop.loot==="bud"){
          p.hp=Math.min(after.maxHp,p.hp+after.maxHp-before.maxHp);
        }
        {
          const compare=drop.loot==="salt" ? "攻击 "+before.baseAtk+" → "+after.baseAtk :
            drop.loot==="bud" ? "生命 "+before.maxHp+" → "+after.maxHp :
            drop.loot==="mana" ? "魔力 "+Math.round(before.magic*100)+"% → "+Math.round(after.magic*100)+"%" :
            drop.loot==="focus" ? "击溃力 "+Math.round(before.breakPower)+" → "+Math.round(after.breakPower) :
            before.basicDps!==after.basicDps ? "普攻秒伤 "+before.basicDps+" → "+after.basicDps : increase;
          state.lastGain={time:state.time,text:compare,loot:drop.loot,until:state.time+3.6};
        }
        fx("gain",p.x,p.z,{life:.12});
        if(gains.length)fx("number",p.x,p.z,{text:increase,gains,life:1.1});
        save();
      }
    }
  }
  return {gainStats,gainLabel,tagGain,reward,kill,collectDrops};
}
