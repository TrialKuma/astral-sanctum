"use strict";

// The shared world outlives the selected hero. Only portable inventory, deck
// and career change on handoff. Existing casts keep their original owner.
function createCoastParty({
  session,state,atlas,partyLedger,saves,saved,incapacitated,owned,
  zone,stats,news,save,invalidate,setRewards,loadCareer
}){
  const {player:p,court,heroBags,defeated}=state;
  const {trial,platform}=session;
  const journals=new Map(Object.entries(saved.heroes||{}));
  function updateProfiles(patch){
    for(const record of journals.values())if(record.profile)Object.assign(record.profile,patch);
  }
  const partyInfo=()=>partyLedger?atlas.partyState(state.story,defeated):
    {phase:1,party:[session.campaign?.hero||"knibbs"],activeParty:[session.campaign?.hero||"knibbs"],unlocked:[session.campaign?.hero||"knibbs"]};
  const activeParty=()=>partyInfo().activeParty;
  function grantBag(loot,qty){
    const {bag}=state;
    if(!qty||!Object.hasOwn(bag,loot))return;
    if(!partyLedger){bag[loot]+=qty;return;}
    const recipients=new Set(activeParty());
    recipients.add(session.campaign.hero);
    for(const hid of recipients)if(heroBags[hid])heroBags[hid][loot]=(heroBags[hid][loot]||0)+qty;
  }
  // A paid opener may land after A → B or even A → B → A. The original
  // career object may already have been rehydrated. Address the journal by
  // hero, and queue only the affected card for the next ordinary save.
  function recordReleasedCast(token){
    if(token.owner===session.campaign.hero)return session.career.recordCast(token);
    const cards=journals.get(token.owner)?.cards;
    if(cards&&GrandeProgression.countCast(cards,token)&&partyLedger){
      saves.queueCard(token.owner,token.card.id,cards[token.card.id]);
    }
  }
  function switchHeroCheck(targetId){
    const {campaign}=session;
    if(!campaign||!campaign.roster.some(r=>r.id===targetId))return {ok:false,reason:"未知角色"};
    if(targetId===campaign.hero)return {ok:false,active:true,reason:"当前已出战"};
    if(incapacitated()||state.travel)return {ok:false,reason:"恢复或传送结束后可切换"};
    if(trial||campaign.run||state.story.freePlay||!partyLedger)return {ok:true,unrestricted:true};
    const info=partyInfo();
    if(!info.unlocked.includes(targetId)){
      return {ok:false,locked:true,reason:targetId==="ric"?"第二幕 · 前往尼布斯拉姆后登场":"第三幕 · 前往博洛伦后登场"};
    }
    if(!info.activeParty.includes(targetId)){
      return {ok:false,locked:true,reason:info.phase===2?"十字集市汇合后可切换同行角色":info.phase===1?"前往尼布斯拉姆开启雷克章节":"博洛伦特纳大学院院长室汇合后可自由切换三人"};
    }
    return {ok:true};
  }
  function requestSwitchHero(targetId,{freePlay=false}={}){
    const check=switchHeroCheck(targetId);
    if(!check.ok&&!(freePlay&&check.locked)){
      if(check.reason)news(check.reason);
      return check;
    }
    const {campaign,rift,career}=session;
    court?.sync();
    const handoff={hero:targetId,zone:zone(),x:p.x,z:p.z,hpRatio:p.hp/stats().maxHp};
    if(court?.level)handoff.courtHeight=court.level;
    const homeId=state.dwelling?.handoff();
    if(homeId!=null)handoff.homeId=homeId;
    if(state.reach?.active){
      handoff.reachId=state.reach.plot.id;
      handoff.reachHeight=state.reach.level;
    }
    if(!atlas){
      if(freePlay)state.story.freePlay=true;
      save(false,{nextHero:targetId,nextCamp:zone(),handoff});
      campaign.select(targetId,trial);
      return {ok:true,handoff};
    }
    save();
    const allSkills=trial&&rift.order.every(owned);
    journals.set(campaign.hero,{...career.snapshot(),deck:state.deck,profile:session.profile});
    const record=session.select(targetId,next=>journals.get(targetId)??(trial?{}:saves.forHero(next)));
    const {campaign:next,rift:Rift,profile}=session;
    if(freePlay)state.story.freePlay=true;
    state.orbs=atlas.convertOrbs(state.orbs,rift.palette,Rift.palette);
    state.suppressed=Object.fromEntries(Rift.palette.map(e=>[e,state.suppressed[e]||0]));
    state.weapon=next.primary;
    state.origin=trial?null:({knibbs:"port",ric:"guild",haart:"plorant"})[targetId];
    state.bag=heroBags[targetId];
    if(trial&&!journals.has(targetId))Object.assign(state.bag,profile.bag);
    const learned=new Set(Array.isArray(record.learned)?record.learned:[]);
    state.unlockedSkills=Rift.skills.map((sk,i)=>Rift.order.includes(i)&&
      (i===Rift.starter||next.kit==="full"||allSkills||learned.has(sk.id)||trial&&!!profile.skills[i]));
    const availableCards=Rift.order.filter(owned);
    state.slots=trial?4:Math.min(4,availableCards.length);
    const equipped=Array.isArray(record.deck)?record.deck.filter(owned):[];
    state.deck=[...new Set(equipped.length?equipped:availableCards)].slice(0,state.slots);
    state.aim=null;
    for(const e of state.effects)if(e.kind==="bead"&&e.slot>=0)e.bead=state.orbs[e.slot];
    p.gesture=p.swing=p.pulse=p.territory=p.domain=null;
    p.hasteTime=p.haste=p.sequence=p.surgeCarry=0;
    p.intuitionTime=p.intuitionCd=p.chaosTime=p.soulEmpowerUntil=p.mindAmpTime=p.mindAmpStacks=0;
    p.chaosAtkReady=p.chaosGuardReady=false;
    invalidate();
    setRewards();
    session.career=loadCareer(record,true);
    p.hp=handoff.hpRatio*stats().maxHp;
    state.orbSerial++;
    session.present();
    save(false,{handoff});
    return {ok:true,handoff};
  }
  function startChapter(zoneId){
    if(!partyLedger||trial||state.story.freePlay)return false;
    const {campaign}=session;
    let hero;
    if(zoneId==="guild"&&!state.story.act2Started&&defeated.chime>0){
      state.story.act2Started=true;
      hero="ric";
    }else if(zoneId==="plorant"&&!state.story.act3Started&&defeated.rift>0){
      state.story.act3Started=true;
      hero="haart";
    }else return false;
    if(campaign.hero===hero)return false;
    save(false,{nextHero:hero,nextCamp:zoneId,handoff:{hero,zone:zoneId}});
    if(typeof platform.location?.assign!=="function")return false;
    campaign.select(hero,false);
    // A final frame or pagehide must not replace the new chapter's camp.
    state.leavingChapter=true;
    saves.abandon();
    return true;
  }
  return {recordReleasedCast,partyInfo,activeParty,grantBag,switchHeroCheck,requestSwitchHero,startChapter,updateProfiles};
}
