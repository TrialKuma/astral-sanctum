"use strict";

// Restore durable fields once. Callbacks used after a party change must read
// the active session/state, never the arrays used to hydrate the first hero.
function createCoastState(session,atlas,saved,day){
  const {campaign,rift:Rift,profile,tuning:CoastTuning,world:Coast,trial}=session;
  const elementNames=Rift.palette;
  const partyLedger = !!(atlas && campaign && !trial && !campaign.kit);
  const heroIds=["knibbs","ric","haart"];
  const heroBags={};
  for(const hid of heroIds){
    heroBags[hid]={};
    const srcBag=hid===campaign?.hero?saved.bag:saved.heroBags?.[hid];
    for(const id of Object.keys(Coast.resources)){
      const amount=Number(srcBag?.[id]);
      heroBags[hid][id]=campaign?CoastTuning.legacyUnits(amount):Number.isFinite(amount)?Math.max(0,Math.floor(amount)):0;
    }
  }
  const bag = campaign ? heroBags[campaign.hero] : {};
  if(!campaign)for (const id of Object.keys(Coast.resources)) {
    const amount=Number(saved.bag?.[id]);
    bag[id]=Number.isFinite(amount)?Math.max(0,Math.floor(amount)):0;
  }
  // A journal can contain a shard still in flight from a retired stop.
  // Keep the already-earned quantity without recreating its encounter.
  if(campaign&&Array.isArray(saved.pending))for(const d of saved.pending){
    if(d&&!Coast.bySite.has(d.source)&&saved.defeated?.[d.source]>0&&
      Object.hasOwn(bag,d.loot)&&Number.isSafeInteger(d.qty)&&d.qty>0)bag[d.loot]+=d.qty;
  }
  const defeated = {}, cooldowns = {};
  for (const s of Coast.sites) {
    defeated[s.id] = Math.max(0, Math.floor(Number(saved.defeated?.[s.id]) || 0));
    cooldowns[s.id] = 0;
  }

  const chapter=()=>{
    if(trial)return 5;
    const locked=Coast.gates.findIndex(id=>!defeated[id]);
    return locked<0?5:locked+1;
  };
  const start=chapter();
  const journal=campaign&&saved.version>=9;
  const sameDay=journal&&saved.day===day;
  const unlockedSkills=trial?profile.skills.slice():Rift.skills.map((_,i)=>
    i===Rift.starter||(campaign?.kit==="full"&&Rift.order.includes(i))||(journal?Rift.order.includes(i)&&!!saved.learned?.includes(Rift.skills[i].id):Coast.sites.some(site=>site.unlockSkill===i&&defeated[site.id]>0)));
  const known=Rift.order.filter(i=>unlockedSkills[i]);
  const slots=trial?4:Math.min(4,campaign?known.length:start);
  const owned=i=>Number.isInteger(i)&&unlockedSkills[i];
  const deck=Array.isArray(saved.deck)?[...new Set(saved.deck.filter(owned))].slice(0,slots):known.slice(0,slots);
  if(!deck.length&&known.length)deck.push(known[0]);
  const worldTier=Math.max(1,Math.floor(Number(saved.worldTier)||1));
  const bestHit=Math.max(0,Math.floor(Number(saved.bestHit)||0));
  const primary=campaign?.primary||"blade";
  const origin=campaign&&!trial?(partyLedger?(campaign.hero==="haart"?"plorant":campaign.hero==="ric"?"guild":"port"):(saved.origin||campaign.home)):null;
  const ownsWeapon=id=>Object.hasOwn(session.weapons,id)&&(session.campaign?id===session.campaign.primary:
    id===primary||trial||Coast.sites.some(site=>site.weapon===id&&defeated[site.id]));
  const worldEvents={...(saved.worldEvents||{})};
  const eventPerks={
    orbRate:Math.max(0,Number(saved.eventPerks?.orbRate)||0),
    breakDamage:Math.max(0,Number(saved.eventPerks?.breakDamage)||0),
    weakDamage:Math.max(0,Number(saved.eventPerks?.weakDamage)||0),
    superCrit:Math.max(0,Number(saved.eventPerks?.superCrit)||0)
  };
  // The field rack is fixed. Only the isolated simulator can override its size.
  const orbCapacity=(trial&&profile.orbCapacity)||10;
  let orbs=trial?CoastTuning.startingOrbs(profile):Array.isArray(saved.orbs)?
    saved.orbs.filter(e=>elementNames.includes(e)||campaign&&e==="prism"):[];
  if(orbs.length>orbCapacity){
    // Pre-change journals can have up to 14 entries. Preserve rare prisms
    // and the queue order of the retained beads, including their sources.
    let excess=orbs.length-orbCapacity;
    orbs=orbs.filter(e=>{
      if(e==="prism"||!excess)return true;
      excess--;
      return false;
    }).slice(-orbCapacity);
  }
  const state={
    origin,
    day,story:saved.story||{},
    weapon:ownsWeapon(saved.weapon)?saved.weapon:primary,hitstop:0,orbSerial:0,
    stage:start,deck,slots,firstBreak:!!saved.firstBreak,guideTime:0,burst:null,
    dangerUntil:0,deaths:0,fallenAt:null,respawnAt:null,recoverUntil:null,lastGain:null,
    bag,heroBags,worldEvents,eventPerks,altarCooldowns:{},frenzyUntil:0,activeEvent:null,
    defeated,cooldowns,unlockedSkills,worldTier,bestHit,drops:[],
    orbs,prismSources:[],orbCapacity,bolts:[],projectiles:[],fields:[],shots:[],
    effects: [],
    events: [],
    banners: [],
    litBuckets: { atk: 0, weak: 0, armor: 0, brk: 0, crit: 0, scrit: 0 },
    shake: 0,
    time: 0,
    aim: null,
    route: [],
    manual: { x: 0, z: 0 },
    suppressed: Object.fromEntries(elementNames.map(e=>[e,Math.min(8,Math.max(0,Number(saved.suppressed?.[e])||0))])),
    running: true
  };

  // Prisms are always spent oldest first, even when the HUD groups colours.
  const prismCount=state.orbs.filter(e=>e==="prism").length;
  const sources=Array.isArray(saved.prismSources)?saved.prismSources.slice(-prismCount):[];
  for(let i=0;i<prismCount;i++)state.prismSources.push(sources[i]||"saved");
  return {state,chapter,partyLedger,sameDay,ownsWeapon};
}
