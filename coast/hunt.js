"use strict";
const Expedition = (() => {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const seals = Coast.sites.filter(site => site.seal);
  // Each hero has distinct animation slots, spell data and editor settings.
  // A switch exchanges these together without rebuilding the world or its AI.
  const runtimes=new Map();
  function activateHero(id){
    if(!id||id===Grande.hero)return;
    const current={campaign:Grande,rift:Rift,tuning:CoastTuning,balance:CoastBalance,tables:GrandeData};
    runtimes.set(Grande.hero,current);
    const cached=runtimes.get(id);
    try{
      if(cached?.tables===GrandeData){
        window.Grande=cached.campaign;window.Rift=cached.rift;
        CoastTuning=cached.tuning;CoastBalance=cached.balance;
      }else{
        window.Grande=makeCampaign(id,current.campaign.run,current.campaign.kit);
        Grande.hot=current.campaign.hot;
        window.Rift=makeRift();
        CoastTuning=makeCoastTuning();
        CoastBalance=makeCoastBalance();
      }
    }catch(error){
      window.Grande=current.campaign;window.Rift=current.rift;
      CoastTuning=current.tuning;CoastBalance=current.balance;
      throw error;
    }
  }
  function read(storeKey) {
    try { return JSON.parse(localStorage.getItem(storeKey) || "{}") || {}; }
    catch { return {}; }
  }

  // Old journals saved a fraction for every flying shard. Settle those
  // together first, then credit at least the new value of recorded clears.
  // A linked bag already includes other areas, so never add its total twice.
  function migrateGrowth(saved){
    const earned={},pending={};
    const sites=new Map(Coast.sites.map(a=>[a.id,a]));
    for(const d of Array.isArray(saved.pending)?saved.pending:[]){
      const a=sites.get(d?.source);
      if(!d||!(saved.defeated?.[d.source]>0)||!Number.isFinite(d.qty)||d.qty<=0)continue;
      const key=Object.hasOwn(Coast.resources,d.loot)?d.loot:a?.loot;
      if(!key)continue;
      pending[key]=(pending[key]||0)+Math.round(d.qty*100);
    }
    for(const [id,count] of Object.entries(saved.defeated||{})){
      const a=sites.get(id);
      if(!a||!Number.isSafeInteger(count)||count<=0||!a.amount)continue;
      earned[a.loot]=(earned[a.loot]||0)+a.amount*(a.firstOnly?1:count);
    }
    const bag={};
    for(const key of Object.keys(Coast.resources)){
      const previous=Number(saved.bag?.[key]);
      const cents=Number.isFinite(previous)?Math.round(Math.max(0,previous)*100):0;
      bag[key]=Math.max(earned[key]||0,CoastTuning.legacyUnits((cents+(pending[key]||0))/100));
    }
    saved.bag=bag;saved.pending=[];
  }

  function create({trialProfile,previewState,emptyBag=false}={}) {
    let campaign=window.Grande;
    let storeKey=campaign?campaign.storage+"save":"astral-coast-campaign-v5";
    let elementNames=Rift.palette;
    let rules=CoastBalance.live;
    let weapons=CoastBalance.weapons();
    const atlas=globalThis.GrandeWorld,region=atlas?null:campaign?.region;
    const regionAt=p=>atlas?.at(p)||region;
    const mechanics=m=>(atlas?.get(m.site.home)||region)?.combat;
    const trial=trialProfile!==undefined;
    let profile=trial?CoastTuning.validate(trialProfile):CoastTuning.defaults();
    // The F3 preview uses the same build as the calculator. Hydration copies only
    // investments and bag amounts, never live objects, story, materials or daily uses.
    const saved=trial?{bag:emptyBag?{}:previewState?.bag||profile.bag,worldTier:previewState?.worldTier||profile.worldTier,
      cards:previewState?.cards,forge:previewState?.forge}:
      atlas?atlas.resume(campaign,read,GrandeProgression.dayKey()):read(storeKey);
    // Newer linked journals contribute only the same hero's portable data.
    // Daily charges, story flags, beacons, camp and pending drops stay on their map.
    let linked=!!(campaign&&!trial&&(campaign.crossing||saved.linked));
    if(linked&&!atlas){
      let newest=saved;
      for(const key of campaign.saveKeys(false)){
        const other=read(key);
        if(other.linked&&other.savedAt>(newest.savedAt||0))newest=other;
      }
      if(newest!==saved){
        for(const key of ["bag","learned","deck","cards","forge","materials","imprints","orbs","prismSources",
          "suppressed","weapon","bestHit","origin","version"])saved[key]=newest[key];
      }
    }
    const flags = { invincible:false, freeCast:false, freezeFoes:false, stopBasic:false, stopRegen:false, legacyDrive:false };
    let timeScale = 1, lastHit = null, resetting = false;
    const partyLedger = !!(atlas && campaign && !trial && !campaign.kit);
    if(campaign&&!trial&&!saved.wholeGrowth&&saved.version>=9)migrateGrowth(saved);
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
    let bag = campaign ? heroBags[campaign.hero] : {};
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
    const journal=campaign&&saved.version>=9,day=campaign&&GrandeProgression.dayKey();
    const sameDay=journal&&saved.day===day;
    let unlockedSkills=trial?profile.skills.slice():Rift.skills.map((_,i)=>
      i===Rift.starter||(campaign?.kit==="full"&&Rift.order.includes(i))||(journal?Rift.order.includes(i)&&!!saved.learned?.includes(Rift.skills[i].id):Coast.sites.some(site=>site.unlockSkill===i&&defeated[site.id]>0)));
    const known=Rift.order.filter(i=>unlockedSkills[i]);
    const slots=trial?4:Math.min(4,campaign?known.length:start);
    const owned=i=>Number.isInteger(i)&&unlockedSkills[i];
    const deck=Array.isArray(saved.deck)?[...new Set(saved.deck.filter(owned))].slice(0,slots):known.slice(0,slots);
    if(!deck.length&&known.length)deck.push(known[0]);
    const worldTier=Math.max(1,Math.floor(Number(saved.worldTier)||1));
    const bestHit=Math.max(0,Math.floor(Number(saved.bestHit)||0));
    let primary=campaign?.primary||"blade";
    const origin=campaign&&!trial?(partyLedger?(campaign.hero==="haart"?"plorant":campaign.hero==="ric"?"guild":"port"):(saved.origin||campaign.home)):null;
    const ownsWeapon=id=>Object.hasOwn(weapons,id)&&(campaign?id===primary:
      id===primary||trial||Coast.sites.some(site=>site.weapon===id&&defeated[site.id]));
    const worldEvents={...(saved.worldEvents||{})};
    const eventPerks={
      orbRate:Math.max(0,Number(saved.eventPerks?.orbRate)||0),
      breakDamage:Math.max(0,Number(saved.eventPerks?.breakDamage)||0),
      weakDamage:Math.max(0,Number(saved.eventPerks?.weakDamage)||0),
      superCrit:Math.max(0,Number(saved.eventPerks?.superCrit)||0)
    };
    const calcOrbCapacity=()=>{
      if(trial)return profile.orbCapacity||10;
      const bonus=["adv-port","adv-guild","adv-plorant","adv-north"].filter(id=>worldEvents[id]).length;
      return 10+bonus;
    };
    const initialOrbCap=calcOrbCapacity();
    const state={
      origin,
      day,story:saved.story||{},
      weapon:ownsWeapon(saved.weapon)?saved.weapon:primary,hitstop:0,orbSerial:0,
      stage:start,deck,slots,firstBreak:!!saved.firstBreak,guideTime:0,burst:null,
      dangerUntil:0,deaths:0,fallenAt:null,respawnAt:null,recoverUntil:null,lastGain:null,
      bag,heroBags,worldEvents,eventPerks,altarCooldowns:{},frenzyUntil:0,activeEvent:null,
      defeated,cooldowns,unlockedSkills,worldTier,bestHit,drops:[],
      orbs:trial?CoastTuning.startingOrbs(profile):Array.isArray(saved.orbs)?saved.orbs.filter(e=>elementNames.includes(e)||campaign&&e==="prism").slice(-initialOrbCap):[],
      prismSources:[],orbCapacity:initialOrbCap,bolts:[],projectiles:[],fields:[],shots:[],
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

    function incapacitated(){
      return state.fallenAt!=null||state.recoverUntil!=null;
    }
    function switchWeapon(id){
      if(incapacitated())return false;
      if(campaign)return id===primary;
      if(!ownsWeapon(id)||state.aim||(!state.running&&!state.building))return false;
      if(state.weapon===id)return true;
      const canceledWindup=p.swing?.pending,oldHp=stats().maxHp;
      state.previousWeapon=state.weapon;
      state.weapon=id;p.swing=p.pulse=null;p.sequence=0;
      const newHp=stats().maxHp;
      if(newHp!==oldHp)p.hp=Math.max(1,p.hp/oldHp*newHp);
      // A cancelled wind-up has no hit to recover from. Released hits retain recovery.
      p.shotCd=Math.min(p.shotCd,canceledWindup ? rules.formula.swapDelay : stats().attackInterval);
      save();return true;
    }
    function activeWeapon(){
      const w=weapons[state.weapon];
      if(campaign?.ric&&state.weapon==="blade"&&state.player?.hasteTime>0&&!state.player.domain){
        return {...w,tags:[...w.tags,"ice"],elements:["ice"]};
      }
      if(!state.player?.domain)return w;
      // The temporary revolver inherits blade investments, never a forge or save slot.
      return {...w,name:"折跃左轮",range:7.2,type:"pierce",tags:["basic","pierce","dark"],
        elements:["dark"],windup:.14,hitStop:0,boltSpeed:40,trick:true};
    }
    // The field lives on the ground. The gun exists only while Ric is in
    // that field, even when the centre was cast at a distant target.
    function syncDomain(){
      const field=p.territory;
      if(!field)return;
      if(state.time+1e-8>=field.until)p.territory=null;
      const next=p.territory&&dist(p,field)<=field.radius+1e-8?field:null;
      if(p.domain===next)return;
      p.domain=next;
      if(p.swing?.pending){
        p.shotCd=Math.min(p.shotCd,rules.formula.swapDelay);
      }
      p.swing=null;
      // Projectiles already past the muzzle own their path and snapshot.
      p.shotCd=Math.min(p.shotCd,stats().attackInterval);
    }
    let cached,cacheKey;
    function stats(){
      const key=[state.player&&regionAt(state.player)?.fieldLaw?.(state.player,state),state.weapon,!!state.player?.domain,state.player?.hasteTime>0,state.player?.haste,state.frenzyUntil>state.time,eventPerks.orbRate,eventPerks.breakDamage,eventPerks.weakDamage,eventPerks.superCrit,state.worldTier,state.stage,...Object.values(bag)].join("/");
      if(key!==cacheKey){
        cached=coastSheet(profile,state,activeWeapon(),rules);cacheKey=key;
      }
      return cached;
    }
    function applyBalance(patch,fromTables=false){
      const before=stats(),previous=rules;
      rules=CoastBalance.live;
      Object.assign(profile,patch);
      Object.assign(weapons,CoastBalance.weapons());
      cacheKey=null;
      const after=stats();
      if(before.maxHp!==after.maxHp)p.hp=Math.min(after.maxHp,Math.max(1,p.hp/before.maxHp*after.maxHp));
      if(p.shotCd&&!p.swing?.pending)p.shotCd=Math.min(p.shotCd,after.attackInterval);
      p.rollCd=Math.min(p.rollCd,after.rollCooldown);
      const tierChanged=previous.world.hpFactor!==rules.world.hpFactor||previous.world.poiseRate!==rules.world.poiseRate;
      const reform=fromTables&&mobs.some(m=>!m.member&&(
        (Coast.bySite.get(m.site.id)?.count||1)!==(m.group?.length||1)||
        Coast.bySite.get(m.site.id)?.formation!==m.site.formation));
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
        if(reform)assembleGroups(true);
        career?.reconcile();
      }
    }
    function preview(action,options){return Rift.resolveDamage(stats(),action,options);}
    function movementSpeed(){return stats().moveSpeed;}
    const zone=()=>Coast.district(p.x,p.z).id;
    const opened=()=>seals.every(site=>defeated[site.id]>0);
    const partyInfo=()=>partyLedger?atlas.partyState(state.story,defeated):
      {phase:1,party:[campaign?.hero||"knibbs"],activeParty:[campaign?.hero||"knibbs"],unlocked:[campaign?.hero||"knibbs"]};
    const activeParty=()=>partyInfo().activeParty;
    function grantBag(loot,qty){
      if(!qty||!Object.hasOwn(bag,loot))return;
      if(!partyLedger){bag[loot]+=qty;return;}
      const recipients=new Set(activeParty());
      recipients.add(campaign.hero);
      for(const hid of recipients)if(heroBags[hid])heroBags[hid][loot]=(heroBags[hid][loot]||0)+qty;
    }
    const canTravel=id=>{
      if(partyLedger&&!trial)return atlas.canReachZone(id,state.story,defeated,state.stage,opened(),p?zone():(saved.camp||campaign.home),Coast.zones[id]??5);
      return Coast.zones[id]<=state.stage&&(id!=="star"||opened())&&
        (!campaign||trial||!!defeated[campaign.gate]||(atlas?atlas.connected(id,origin,campaign.hero):id===campaign.home));
    };
    const canDrive=e=>!incapacitated()&&trial&&flags.legacyDrive&&elementNames.includes(e);
    const reachable=m=>m.eventMob?true:((partyLedger?canTravel(m.site.home):m.site.zone<=state.stage&&(!campaign||trial||canTravel(m.site.home))));
    const available=m=>!m.dead&&reachable(m);
    let p=null;
    const spawn=trial?profile.zone:(saved.camp&&Coast.warps[saved.camp]&&(partyLedger?atlas.canReachZone(saved.camp,state.story,defeated,state.stage,opened(),saved.camp,Coast.zones[saved.camp]??5):canTravel(saved.camp)))?saved.camp:(campaign?.home||"port");
    let [spawnX,spawnZ]=Coast.warps[spawn];
    if(partyLedger&&saved.handoff&&saved.handoff.hero===campaign.hero&&
       Number.isFinite(saved.handoff.x+saved.handoff.z)&&
       (globalThis.MeridianCourt?.canResume(saved.handoff,campaign.guildX)??Coast.walkable(saved.handoff.x,saved.handoff.z,true))){
      spawnX=saved.handoff.x;spawnZ=saved.handoff.z;
    }
    p = state.player = {
      x:spawnX,z:spawnZ,
      hp:Math.max(1,campaign?stats().maxHp*(saved.handoff?.hpRatio?Math.min(1,saved.handoff.hpRatio):profile.startHp/100):Math.round(stats().maxHp*profile.startHp/100)),
      dirX: 0,
      dirZ: -1,
      moving: false,
      travel: 0,
      inv: 0,
      dodgeCd: 0,
      roll: 0,
      rollCd: 0,
      shotCd: 0, swing:null, sequence:0,
      orbCd: 0,
      barrierTime:0,haste:0,hasteTime:0,stunUntil:0,silenceUntil:0,surgeCarry:0
    };
    let supplies;
    const court=campaign&&globalThis.MeridianCourt?.bind(p,campaign.guildX,saved.handoff?.courtHeight);
    if(court)state.court=court;
    const currentHunt=m=>available(m)&&!defeated[m.site.id]&&
      (m.site.gate===state.stage || (m.site.unlockSkill!==undefined && m.site.home===zone()));
    function objective(){
      let target=null;
      if(!trial){
        const home=zone();
        const guided=state.goalId&&mobs.find(m=>m.site.id===state.goalId&&available(m));
        const goals=mobs.filter(currentHunt).sort((a,b)=>dist(a,p)-dist(b,p));
        target=guided||goals.find(m=>m.site.home===home)||goals[0];
        if(!target&&state.stage===5)target=mobs.find(m=>m.site.type==="warden"&&available(m));
      }
      return {target,distance:target?dist(target,p):Infinity};
    }
    function equip(i,slot=state.deck.length){
      if(!owned(i)||!Number.isInteger(slot)||slot<0||slot>=state.slots||slot>state.deck.length||state.aim)return false;
      const at=state.deck.indexOf(i);
      if(at===slot)return true;
      if(at!==-1){
        if(slot===state.deck.length)return false;
        state.deck[at]=state.deck[slot];
      }
      state.deck[slot]=i;save();return true;
    }
    function unequip(slot){
      if(state.aim||state.deck.length<=1||!Number.isInteger(slot)||slot<0||slot>=state.deck.length)return false;
      state.deck.splice(slot,1);save();return true;
    }
    function progress(site){
      const before=state.stage,i=site.unlockSkill;
      state.stage=chapter();
      if(campaign)return;
      state.slots=trial?4:Math.min(4,state.stage);
      if(i!==undefined&&!unlockedSkills[i]){
        unlockedSkills[i]=true;
        const fitted=state.deck.length<state.slots;
        if(fitted)state.deck.push(i);
        const arm=site.weapon?"获得"+weapons[site.weapon].name+" · ":"";
        const tip=arm+(!fitted?(i===2?"按 C 配卡，向东北试斩一排幼蟹":"按 C 在技能卡组里更换技能")
          :site.gate===1?"鹿角林通路已开启":site.gate===2?"沿矿脊栈轨前往沉钟采场":"已自动上阵");
        pushBanner((site.gate?"第 "+state.slots+" 槽开启 · ":"习得 · ")+Rift.skills[i].name,tip);
      }else if(before!==state.stage)pushBanner("第五区开放 · 超暴击","双印潮闸已开，前往逆星台");
    }

    function scaleVitals(m, healthFraction = 1, poiseFraction = 1) {
      m.maxHp = Math.round(m.site.hp * Math.pow(rules.world.hpFactor, state.worldTier - 1));
      m.hp = Math.ceil(m.maxHp * healthFraction);
      m.maxSt = Math.round(m.site.poise * (1 + (state.worldTier - 1) * rules.world.poiseRate/100));
      m.st = m.maxSt * poiseFraction;
      m.red=Math.min(m.st,m.red||0);
    }

    function resetMob(m) {
      if(m.practiceElement!=null){
        m.site.element=rules[CoastBalance.siteKey(m.site)].element;
        delete m.practiceElement;
      }
      m.awaitClear=false;
      m.x = m.site.x;
      m.z = m.site.z;
      scaleVitals(m);
      m.heat = m.red = 0;
      m.practice=m.waitForSkill=m.comboDummy=false;m.simCrit=null;
      m.broken = 0;
      m.slow=m.rooted=m.pulledUntil=m.mindLinkUntil=0;
      m.flash = 0;
      m.tagResume=0;m.reaction=m.fall=m.slide=null;m.contactIndex=0;
      m.windup = 0;
      m.anim = 0;
      m.aggressive=false;m.returning=false;m.trail=null;
      m.lastExchange=-Infinity;m.healCarry=0;
      m.cd=.12;m.heavyCd=m.site.isBoss?1.2:1.7;
      m.action=m.dash=null;
      m.step = 0;
      m.spiral = 0;
      m.wave=0;
      m.warn = null;
      if(m.site.regionSite)mechanics(m)?.reset?.(m);
    }

    const encounter={state,p,fx,bullet,hurt,move,stats,news,dist};
    const mobs = state.mobs = Coast.sites.map((site, i) => {
      const ordinal=site.surveyIndex??i;
      const m = { site:CoastBalance.site(site,rules), phase:site.phase??ordinal*.97, dead:false, dir:ordinal*2.1 };
      resetMob(m);
      const offline=campaign&&saved.savedAt?Math.max(0,(Date.now()-saved.savedAt)/1000):0;
      const left=(Number(saved.respawn?.[site.id])||0)-offline;
      const cap=site.charges||1;
      m.remaining=Math.min(cap,Math.max(0,Number(saved.remaining?.[site.id]??cap)));
      if(campaign){
        m.used=sameDay?Math.max(0,Math.trunc(Number(saved.spent?.[site.id]))||0):0;
        m.remaining=Math.max(0,cap-m.used);
        if(!m.remaining)m.dead=true;
      }else if(!m.remaining&&left<=0)m.remaining=cap;
      if(left>0&&(!campaign||sameDay)){m.dead=true;cooldowns[site.id]=Math.min(m.remaining&&m.site.recharge?m.site.recharge:m.site.respawn,left);}
      return m;
    });
    // One journal entry and one daily charge per location. Keep the authored
    // indices at the front for the atlas, scripted encounters and core models.
    function memberStats(base,index){
      const swarm=base.formation==="swarm";
      if(!index&&!swarm)return base;
      // One pool divided into independent bars. A larger pack no longer
      // asks for the same break work four, five or six times in a row.
      const budget=swarm?rules.combat.swarmPoise/base.count:rules.combat.escortPoise/(base.count-1);
      const health=swarm?rules.combat.swarmHp:rules.combat.escortHp;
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
        if(base.home==="guild"&&globalThis.GrandeCity?.clear&&!GrandeCity.clear(base.x-campaign.guildX,base.z,q.x-campaign.guildX,q.z))continue;
        best=q;score=value;
        if(space>=gap*.89)break;
      }
      if(best)Object.assign(site,best);
      limitNotice(site);
    }
    function assembleGroups(rebuild=false){
      if(rebuild){
        mobs.length=Coast.sites.length;
        state.shots=[];p.swing=null;
        clearSpells();
      }
      for(let i=0;i<Coast.sites.length;i++){
        const base=Coast.sites[i],n=base.count||1,head=mobs[i];
        if(n===1&&!head.group)continue;
        const raw=CoastBalance.site(base,rules);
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
    }
    if(campaign)assembleGroups();
    const harbor=mobs[0];
    if(Array.isArray(saved.pending))for(const drop of saved.pending){
      const site=drop&&Coast.bySite.get(drop.source);
      if(site&&defeated[site.id]&&Number.isSafeInteger(drop.qty)&&drop.qty>0)
        state.drops.push({source:site.id,sx:p.x,sz:p.z,age:0,life:campaign?.62:.18,x:p.x,z:p.z,loot:Object.hasOwn(Coast.resources,drop.loot)?drop.loot:site.loot,qty:drop.qty,spawnAt:0});
    }
    function loadCareer(record,switching=false){
      return GrandeProgression.create({
        state,saved:record,trial,switching,save,stats,ownsWeapon,weapons,enqueue,draw,zone,news,fx,resetMob,canTravel,clearSpells,endEncounters,
        invalidate:()=>{cacheKey=null;},sheet:id=>coastSheet(profile,state,weapons[id],rules)
      });
    }
    let career=campaign&&loadCareer(saved);
    const journals=new Map(Object.entries(saved.heroes||{}));
    cacheKey=null;
    function save(crossing=false,sharedOptions={}){
      if(trial||resetting)return;
      // Missing ids hydrate to zero. Keep dormant routes out of each synchronous
      // write and use the daily spent counts as the sole campaign charge source.
      if(crossing===true)linked=true;
      const won={},respawn={},remaining=campaign?undefined:{};
      for(const m of mobs){
        if(m.member||m.eventMob)continue;
        const {id,charges}=m.site;
        if(defeated[id])won[id]=defeated[id];
        if(m.dead&&cooldowns[id]>state.time)respawn[id]=cooldowns[id]-state.time;
        if(remaining&&m.remaining!==charges)remaining[id]=m.remaining;
      }
      const heroPayload={...career?.snapshot(),bag,linked,origin:state.origin,defeated:won,respawn,remaining,deck:state.deck,
        savedAt:Date.now(),worldSave:atlas?1:undefined,story:state.story,
        camp:zone(),weapon:state.weapon,orbs:state.orbs,prismSources:state.prismSources,suppressed:state.suppressed,firstBreak:state.firstBreak,
        wholeGrowth:campaign?true:undefined,pending:state.drops.filter(d=>!d.kind&&d.qty>0).map(({source,qty,loot})=>({source,qty,loot})),
        worldEvents,eventPerks,heroBags:partyLedger?heroBags:undefined,
        worldTier:state.worldTier,bestHit:state.bestHit};
      try{
        if(partyLedger)atlas.write(campaign,storeKey,heroPayload,{heroBags,worldEvents,eventPerks,...sharedOptions});
        else localStorage.setItem(storeKey,JSON.stringify(heroPayload));
      }catch{}
    }
    if(partyLedger&&saved.handoff)save();

    function switchHeroCheck(targetId){
      if(!campaign||!campaign.roster.some(r=>r.id===targetId))return {ok:false,reason:"未知角色"};
      if(targetId===campaign.hero)return {ok:false,active:true,reason:"当前已出战"};
      if(incapacitated()||state.travel)return {ok:false,reason:"恢复或传送结束后可切换"};
      if(trial||campaign.run||state.story.freePlay||!partyLedger)return {ok:true,unrestricted:true};
      const info=partyInfo();
      if(!info.unlocked.includes(targetId)){
        return {ok:false,locked:true,reason:targetId==="ric"?"第二幕 · 前往尼布斯拉姆后登场":"第三幕 · 前往博洛伦后登场"};
      }
      if(!info.activeParty.includes(targetId)){
        return {ok:false,locked:true,reason:info.phase===2?"十字集市汇合后可切换同行角色":info.phase===1?"前往尼布斯拉姆开启雷克章节":"特纳学院院长室汇合后可自由切换三人"};
      }
      return {ok:true};
    }
    function setRewards(){
      const unlocked=atlas.heroSkillUnlocks[campaign.hero];
      for(const site of Coast.sites){
        const code=unlocked[site.id];
        const skill=site.regionSite?regionalSkill(site.home,site.id,campaign):code?Rift.index(code):undefined;
        if(skill!=null)site.unlockSkill=skill;
        else delete site.unlockSkill;
      }
      for(const m of mobs)if(!m.eventMob){
        m.site.unlockSkill=Coast.bySite.get(m.site.id)?.unlockSkill;
      }
    }
    function activate(){
      if(!campaign||!atlas)return;
      activateHero(campaign.hero);
      setRewards();
    }
    function requestSwitchHero(targetId,{freePlay=false}={}){
      const check=switchHeroCheck(targetId);
      if(!check.ok&&!(freePlay&&check.locked)){
        if(check.reason)news(check.reason);
        return check;
      }
      const handoff={hero:targetId,zone:zone(),x:p.x,z:p.z,hpRatio:p.hp/stats().maxHp};
      if(court?.level)handoff.courtHeight=court.level;
      if(!atlas){
        if(freePlay)state.story.freePlay=true;
        save(false,{nextHero:targetId,nextCamp:zone(),handoff});
        campaign.select(targetId,trial);
        return {ok:true,handoff};
      }
      save();
      const prior=campaign.hero;
      const allSkills=trial&&Rift.order.every(i=>unlockedSkills[i]);
      journals.set(prior,{...career.snapshot(),deck:state.deck,profile});
      activateHero(targetId);
      if(freePlay)state.story.freePlay=true;
      const record=journals.get(targetId)??(trial?{}:read(Grande.storage+"save"));
      campaign=Grande;
      storeKey=campaign.storage+"save";
      state.orbs=atlas.convertOrbs(state.orbs,elementNames,Rift.palette);
      elementNames=Rift.palette;
      state.suppressed=Object.fromEntries(elementNames.map(e=>[e,state.suppressed[e]||0]));
      rules=CoastBalance.live;
      profile=record.profile??(trial?CoastTuning.load():CoastTuning.defaults());
      weapons=CoastBalance.weapons();
      primary=state.weapon=campaign.primary;
      state.origin=trial?null:({knibbs:"port",ric:"guild",haart:"plorant"})[targetId];
      state.bag=bag=heroBags[targetId];
      if(trial&&!journals.has(targetId))Object.assign(bag,profile.bag);
      const learned=new Set(Array.isArray(record.learned)?record.learned:[]);
      state.unlockedSkills=unlockedSkills=Rift.skills.map((sk,i)=>Rift.order.includes(i)&&
        (i===Rift.starter||campaign.kit==="full"||allSkills||learned.has(sk.id)||trial&&!!profile.skills[i]));
      const availableCards=Rift.order.filter(owned);
      state.slots=trial?4:Math.min(4,availableCards.length);
      const equipped=Array.isArray(record.deck)?record.deck.filter(owned):[];
      state.deck=[...new Set(equipped.length?equipped:availableCards)].slice(0,state.slots);
      state.aim=null;
      for(const e of state.effects)if(e.kind==="bead"&&e.slot>=0)e.bead=state.orbs[e.slot];
      p.gesture=p.swing=p.pulse=p.territory=p.domain=null;
      p.hasteTime=p.haste=p.sequence=p.surgeCarry=0;
      cacheKey=null;
      setRewards();
      career=loadCareer(record,true);
      Object.assign(api,career.api,{weapons});
      if(gm)gm.profile=profile;
      p.hp=handoff.hpRatio*stats().maxHp;
      state.orbSerial++;
      save(false,{handoff});
      return {ok:true,handoff};
    }
    function abandonSave(){resetting=true;}
    function resetSave(scope="hero") {
      if(trial||resetting||!["hero","world"].includes(scope))return false;
      const all=scope==="world",keys=campaign?campaign.saveKeys(all):[storeKey];
      resetting=true;
      try{
        for(const key of keys)localStorage.removeItem(key);
      }catch{
        resetting=false;
        return false;
      }
      // Do not reload a deep link at a boss, or save over the fresh journal on pagehide.
      if(campaign&&location.href){
        const url=new URL(location.href);
        for(const key of ["visit","region","hero","travel","gm"])url.searchParams.delete(key);
        if(!all){
          url.searchParams.set("hero",campaign.hero);
          if(campaign.haart)url.searchParams.set("region","plorant");
        }
        url.hash="";
        location.replace(url.href);
      }else location.reload();
      return true;
    }

    function news(text) {
      state.events.push(text);
      if (state.events.length > 4) state.events.shift();
    }

    function pushBanner(title, sub) {
      state.banners.push({ title, sub });
    }

    function fx(kind, x, z, opts = {}) {
      const hero=opts?.sk?.hero??campaign?.hero;
      const e={kind,x,z,at:state.time,t:0,life:.45,hero,...opts};
      state.effects.push(e);
      return e;
    }

    function clearSpells(){
      state.projectiles=[];state.fields=[];state.bolts=[];p.territory=p.domain=null;p.evade=null;p.roll=0;
      state.effects=[];
      p.pulse=p.swing=p.gesture=null;state.hitstop=0;p.stunUntil=p.silenceUntil=0;
      for(const m of mobs)m.reaction=m.fall=m.slide=null;
    }

    function move(body, dx, dz, locked = opened()) {
      if(body===p&&court){
        const walked=court.move(dx,dz);
        if(walked!==undefined)return walked;
      }
      const x = body.x, z = body.z;
      function valid(X,Z){
        if (!Coast.walkable(X,Z,locked)) return false;
        if (body===p&&supplies?.blocks(X,Z)) return false;
        if(body===p&&!trial&&!canTravel(Coast.district(X,Z).id)){
          if(state.time>state.guideTime){
            news("前路未开 · 击败"+mobs.find(m=>m.site.gate===state.stage)?.site.name);
            state.guideTime=state.time+4;
          }
          return false;
        }
        return true;
      }
      if (valid(x + dx, z + dz)) { body.x += dx; body.z += dz; }
      else if (valid(x + dx, z)) body.x += dx;
      else if (valid(x, z + dz)) body.z += dz;
      return Math.hypot(body.x - x, body.z - z);
    }

    function lunge(body, target, maxReach) {
      const dx = target.x - body.x, dz = target.z - body.z;
      const step = Math.min(1, maxReach / (Math.hypot(dx, dz) || 1)) / 10;
      for (let j = 0; j < 10; j++) move(body, dx * step, dz * step);
    }
    function warpToZone(zoneId,gmPass=false){
      if(incapacitated())return false;
      if(career&&!gmPass&&(career.inCombat()||state.travel))return false;
      if(!canTravel(zoneId)&&!(trial&&gmPass))return false;
      const pt = Coast.warps[zoneId];
      if (!pt) return false;
      if(partyLedger&&!trial&&!gmPass&&!state.story.freePlay){
        if(zoneId==="guild"&&!state.story.act2Started&&defeated.chime>0){
          state.story.act2Started=true;
          if(campaign.hero!=="ric"){
            save(false,{nextHero:"ric",nextCamp:"guild",handoff:null});
            if(typeof location!=="undefined"&&typeof location.assign==="function"){
              campaign.select("ric",false);return true;
            }
          }
        }
        if(zoneId==="plorant"&&!state.story.act3Started&&defeated.rift>0){
          state.story.act3Started=true;
          if(campaign.hero!=="haart"){
            save(false,{nextHero:"haart",nextCamp:"plorant",handoff:null});
            if(typeof location!=="undefined"&&typeof location.assign==="function"){
              campaign.select("haart",false);return true;
            }
          }
        }
      }
      p.x = pt[0];
      p.z = pt[1];
      p.inv = 1.0;
      p.roll=0;
      endEncounters();
      clearSpells();
      state.shots = [];
      state.aim = null;
      fx("ring", p.x, p.z, { color: "#7dd3fc", radius: 3.4, life: 0.5 });
      career?.entered(zoneId);
      const zName = Coast.islands.find(i => i.id === zoneId)?.name || zoneId;
      news(`⚡ 星轨折跃抵达 · ${zName}`);
      save();
      return true;
    }

    function roll(vector=state.manual) {
      if(incapacitated())return false;
      if(p.stunUntil>state.time||state.travel||!state.running||p.rollCd>0||p.roll>0||state.aim)return false;
      const d=Math.hypot(vector.x,vector.z);
      if(d>.01){p.dirX=vector.x/d;p.dirZ=vector.z/d;}
      p.swing=p.gesture=null;
      const {rollTime,rollTravel,rollExtra}=rules.motion;
      p.roll=rollTime;
      p.inv=rollTime+rollExtra;
      p.rollCd = profile.rollCooldown;
      p.evade=fx("evade",p.x,p.z,{ux:p.dirX,uz:p.dirZ,X:p.x,Z:p.z,rollTime,rollTravel,life:rollTime+.23});
      return true;
    }

    function counts() {
      const c=Object.fromEntries(elementNames.map(e=>[e,0]));
      for(const e of state.orbs)c[e]=(c[e]||0)+1;
      return c;
    }

    // Inventory and saves stay oldest-first. The HUD sorts only the indices.
    function orbSlots(){
      const slots=[];
      for(const color of campaign?[...elementNames,"prism"]:elementNames)state.orbs.forEach((e,i)=>{if(e===color)slots.push(i);});
      return slots;
    }
    function removeOrb(i){
      if(i<0||i>=state.orbs.length)return;
      const [removed]=state.orbs.splice(i,1);
      if(removed==="prism")state.prismSources.shift();
      // Keep pickups in flight attached to their own bead after a cast.
      for(const e of state.effects)if(e.kind==="bead"&&e.slot>=i)e.slot=e.slot===i?-1:e.slot-1;
      return removed;
    }

    function missingOrbs(i, stock = counts()) {
      if (trial && flags.freeCast) return [];
      const remaining = { ...stock };
      return Rift.skills[i].cost.filter(e=>{
        if(remaining[e]>0){remaining[e]--;return false;}
        if(remaining.prism>0){remaining.prism--;return false;}
        return true;
      });
    }

    function canCast(i) {
      if(incapacitated())return false;
      return p.stunUntil<=state.time&&p.silenceUntil<=state.time&&!state.travel&&state.deck.includes(i)&&!!state.unlockedSkills[i]&&!!Rift.skills[i]&&!missingOrbs(i).length;
    }

    const inSight=m=>clearShot(p,m);
    function clearShot(from,m){
      if(m.site.regionSite)return Coast.clear(from,m);
      if(m.site.home!=="guild"||!globalThis.GrandeCity?.clear)return true;
      const origin=campaign.guildX;
      return GrandeCity.clear(from.x-origin,from.z,m.x-origin,m.z);
    }
    function target(range=stats().range){
      if(incapacitated())return null;
      let best=null,nearest=range*range,engaged=false;
      for(const m of mobs){
        const dx=m.x-p.x,dz=m.z-p.z,d=dx*dx+dz*dz;
        if(d>range*range||!available(m))continue;
        // A newly placed harvest can't steal the next hit from a pursuer.
        // With no pursuer the nearest visible stop still wins.
        const fighting=!!(campaign&&!m.site.resource&&m.aggressive);
        if(engaged&&!fighting||best&&engaged===fighting&&d>=nearest)continue;
        if(!inSight(m))continue;
        nearest=d;best=m;engaged=fighting;
      }
      return best;
    }

    function begin(i){
      if(!state.running||state.aim||!canCast(i))return false;
      const sk=Rift.skills[i], t=target(sk.range);
      state.aim={i,since:state.time,x:t?.x??p.x+p.dirX*sk.range,z:t?.z??p.z+p.dirZ*sk.range,cancel:false};
      return true;
    }
    function aimVector(dx,dz){
      if(!state.aim)return;
      const range=Rift.skills[state.aim.i].range;
      if(!range){Object.assign(state.aim,{x:p.x,z:p.z});return;}
      const scale=range/Math.max(1,Math.hypot(dx,dz));
      Object.assign(state.aim,{dx,dz,x:p.x+dx*scale,z:p.z+dz*scale});
    }
    function drive(e){
      const n=counts()[e];
      if(!n||!canDrive(e)||state.aim)return false;
      for(let i=state.orbs.length-1;i>=0;i--)if(state.orbs[i]===e)removeOrb(i);
      state.suppressed[e]=rules.formula.suppressTime;
      p.barrierTime=rules.formula.wardBase+rules.formula.wardExtra*n;
      p.gesture={name:"Ward",at:state.time};
      fx("ward",p.x,p.z,{color:Rift.colors[e],life:.52,n});
      save();return true;
    }
    function enqueue(element,source){
      if(state.orbs.length>=state.orbCapacity)return;
      state.orbs.push(element);
      if(element==="prism")state.prismSources.push(source);
      state.orbSerial++;
      return element;
    }
    function activeDeck(){
      return state.deck.filter(i=>state.unlockedSkills[i]&&Rift.skills[i]);
    }
    function isDeadlocked(){
      if(!campaign||state.orbs.length<state.orbCapacity)return false;
      const equipped=activeDeck();
      return equipped.length>0&&equipped.every(i=>missingOrbs(i).length>0);
    }
    function replaceDeadlockedOrb(element,source){
      if(!isDeadlocked())return;
      const equipped=activeDeck(),stock=counts();
      const helped=equipped.filter(i=>element==="prism"||missingOrbs(i,stock).includes(element));
      if(!helped.length)return;
      helped.sort((a,b)=>missingOrbs(a,stock).length-missingOrbs(b,stock).length);
      const needCount={};
      for(const c of Rift.skills[helped[0]].cost)needCount[c]=(needCount[c]||0)+1;
      const deckColors=new Set(equipped.flatMap(i=>Rift.skills[i].cost));
      let victim=state.orbs.findIndex(c=>c!=="prism"&&!deckColors.has(c));
      if(victim<0)victim=state.orbs.findIndex(c=>c!=="prism"&&!needCount[c]);
      if(victim<0){
        const tally={...stock};
        victim=state.orbs.findIndex(c=>c!=="prism"&&tally[c]>(needCount[c]||0));
      }
      if(victim<0)return;
      removeOrb(victim);
      return enqueue(element,source);
    }
    function obtainOrb(element,source){
      if(state.orbs.length<state.orbCapacity)return enqueue(element,source);
      return replaceDeadlockedOrb(element,source);
    }
    function pool(){
      return elementNames.filter(e=>Rift.order.some(i=>unlockedSkills[i]&&Rift.skills[i].cost.includes(e)));
    }
    function orbOdds(){
      const colors=pool();
      const weights=colors.map(color=>{
        const suppression=flags.legacyDrive&&state.suppressed[color]>0?rules.formula.suppressWeight/100:1;
        return suppression*(career?.drawWeight(color)??1);
      });
      const total=weights.reduce((sum,w)=>sum+w,0);
      return colors.map((color,i)=>({color,chance:total?weights[i]/total:0}));
    }
    function draw(){
      if(state.orbs.length>=state.orbCapacity&&!isDeadlocked())return;
      const odds=orbOdds();
      let roll=Math.random();
      for(const {color,chance} of odds){
        if(roll<chance)return obtainOrb(color);
        roll-=chance;
      }
    }
    function gainOrb(chance){
      if((state.orbs.length>=state.orbCapacity&&!isDeadlocked())||!chance||Math.random()>=chance)return;
      if(campaign)return draw();
      const weights=elementNames.map(e=>state.suppressed[e]>0?rules.formula.suppressWeight/100:1);
      if(!weights.some(Boolean))return;
      let r=Math.random()*weights.reduce((a,b)=>a+b,0),i=0;
      while(i<2&&r>=weights[i])r-=weights[i++];
      return enqueue(elementNames[i]);
    }
    // Keep the compact reward glyphs and the accessible full description
    // on the same units, including split rewards and diminishing returns.
    function gainStats(loot,n){
      const g=rules.growth;
      const val=key=>+(n*g[key]).toFixed(4);
      const speed=count=>g.silkMove*count/(1+g.silkDecay/100*count);
      const entry=(key,label,value=n,unit="")=>({key,label,value:"+"+Math.round(value)+unit});
      const pctEntry=(key,label,pct)=>{
        const num=pct>=2||Math.abs(pct-Math.round(pct))<.05?Math.round(pct):Number(Math.max(.1,pct).toFixed(1));
        return {key,label,value:"+"+num+"%"};
      };
      if(campaign){
        const f=GrandeData.formulas;
        const rateDelta=(rKey,cur)=>100*(CoastTables.rating(rKey,cur+n,f)-CoastTables.rating(rKey,cur,f));
        if(loot==="mana")return [entry("magic","魔力",+(n*f.magicPerPoint).toFixed(4),"%")];
        if(loot==="focus")return [entry("poise","击溃力",+(n*f.breakPerPoint).toFixed(4))];
        if(loot==="pearl"||loot==="keen")return [pctEntry("crit","暴击率",rateDelta("crit",(bag.keen||0)+(bag.pearl||0)))];
        if(loot==="ember")return [pctEntry("superCrit","超暴击率",rateDelta("super",(bag.ember||0)+(Number(state.eventPerks?.superCrit)||0)))];
        if(loot==="swift")return [pctEntry("speed","移动速度",rateDelta("swift",bag.swift||0))];
        if(loot==="dodge")return [pctEntry("dodge","闪避率",rateDelta("evasion",bag.dodge||0))];
        if(loot==="guard")return [pctEntry("block","格挡率",rateDelta("block",bag.guard||0))];
        if(loot==="resist")return [pctEntry("resist","全抗减伤",rateDelta("resist",bag.resist||0))];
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
    function gainLabel(loot,n){
      return gainStats(loot,n).map(part=>part.label+" "+part.value).join(" · ");
    }
    function tagGain(loot,n){
      if(!n)return "";
      return Object.entries(CoastTuning.tagGrowth).filter(([k,rule])=>rule.loot===loot&&rules.extra[k])
        .map(([k])=>Rift.tagNames[k]+" +"+Math.round(n*rules.extra[k])+"%").join(" · ");
    }
    function reward(m){
      if(campaign&&m.site.elite)return {qty:0};
      return {qty:m.site.firstOnly&&defeated[m.site.id]?0:m.site.amount*(1+(state.worldTier-1)*rules.world.dropStep)};
    }
    function kill(m){
      if(m.dead)return;
      const group=m.group||[m],head=group[0],s=head.site;
      m.dead=true;m.aggressive=false;m.warn=null;m.fall=state.time;
      // Let the combat score fade as soon as the last hostile drops.
      // Retreat and monster regeneration retain the full disengage timer.
      if(campaign&&!m.site.resource&&!mobs.some(b=>!b.dead&&!b.site.resource&&b.aggressive)){
        state.dangerUntil=state.time;
      }
      state.shots=state.shots.filter(q=>q.source?q.source!==m:q.from!==m.site.id);
      fx("release",m.x,m.z,{radius:m.site.size,color:Coast.resources[s.loot]?.color||"#ffdf89",life:.68});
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
        if(campaign)b.used++;
      }
      cooldowns[s.id]=state.time+(head.remaining?s.recharge:s.respawn);
      progress(s);
      career?.scatter(head);
      if(s.regionSite)mechanics(head)?.kill?.(head,encounter);
      if(qty){
        // Each member contributes a trail. Only the last arrival carries
        // the group's advertised amount, including when saving mid-flight.
        for(let j=0;j<group.length;j++){
          const {x,z}=group[j];
          state.drops.push({source:s.id,sx:x,sz:z,x,z,age:0,life:campaign?.62+j*.036:.18,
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
    // A hit is an immutable world-space cue. Rendering it never moves the collider,
    // changes the attack cadence or consumes a gameplay random number.
    const centers={crab:.82,bellcrab:1.04,stag:1.26,snail:.88,ray:1.04,brute:1.48,keeper:1.55,skipper:1.1,warden:1.86};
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
      if(melee==="blade"&&!campaign?.haart){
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
    const MIND_LINK_RANGE=6.8,MIND_LINK_MAX=5,MIND_LINK_DURATION=6;
    const isHaart=()=>!!(campaign&&(campaign.hero==="haart"||campaign.haart));
    function applyMindLink(m){
      if(!isHaart()||m.site.resource||!available(m))return [];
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
      if(!isLinkEcho&&isHaart()&&!m.site.resource)applyMindLink(m);
      const st=sheet||source?.sheet||stats(),basic=action.tags.includes("basic");
      const echoLink=()=>{
        if(isLinkEcho||!isHaart()||m.site.resource||(!basic&&deferSkillLink))return;
        const peers=activeMindLinked(m).slice(0,MIND_LINK_MAX);
        for(const b of peers){
          if(basic){
            const dLink=dist(m,b)||1;
            fx("pulse",m.x,m.z,{weapon:"wand",linked:b,
              origin:[m.x,Coast.floor(m.x,m.z)+strikeHeight(m),m.z],
              X:b.x,Z:b.z,y:strikeHeight(b),
              ux:(b.x-m.x)/dLink,uz:(b.z-m.z)/dLink,
              side:-1,duration:.11,life:.22});
          }
          hit(b,action,{power:power*.65,poise:poise*.65,source,swing,sheet,isLinkEcho:true});
        }
      };
      const defense=m.site.resource?0:st.enemyDefense;
      const isBrk=m.broken>0;
      const crit=m.simCrit!=null?m.simCrit!=="normal":!m.practice&&Math.random()<Rift.critChance(st,action);
      const superCrit=m.simCrit!=null?m.simCrit==="super":crit&&Math.random()<st.sCritRate;
      const options={power,poise,defense,target:m.site.element,broken:isBrk,crit,superCrit,red:m.red};
      // A hit that triggers BREAK still resolves against the pre-hit defense.
      const result=Rift.resolveDamage(st,action,options);
      if(m.site.regionSite)mechanics(m)?.beforeHit?.(m,action,result,encounter);
      const {damage,attack,elementFactor:mWeak,breakFactor:mBrk,critFactor,superFactor}=result;
      if(trial){
        lastHit={...result,target:m.site.name,source:basic?"普攻":action.name,
          skill:result.mult,broken:mBrk,crit,superCrit,isBrk};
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
        if(!basic&&!m.practice)source?.token?.record?.(source.token);
        m.aggressive=true;m.returning=false;
        state.dangerUntil=state.time+rules.combat.disengageTime;
      }

      const fmtDmg=Math.round(damage).toLocaleString("zh-CN");
      if(superCrit)state.shake=Math.max(state.shake,.55);
      const critical=superCrit?"超暴击 ":crit?"暴击 ":"";
      const advantage=result.affinity==="weak"?"克制 ":result.affinity==="resist"?"抵抗 ":"";
      const spread=superCrit?1.4:crit?1.2:1;
      const number=fx("number",m.x+(Math.random()-.5)*spread,m.z,{
        text:damage?critical+advantage+fmtDmg:"",
        color:Rift.colors[result.element]||"#ffffff",broken:isBrk,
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
      // Shorter openings on the four sentinels keep successive phases meaningful.
      const duration=campaign?({alley:3.6,market:3.6,stairs:3.6,chime:4,rift:3.7,"pl-giant":4.8,"ne-leviathan":3.35})[m.site.id]:0;
      m.st=m.red=0;m.broken=m.breakDuration=rules.combat.breakTime*(duration?duration/6.5:1);m.action=m.dash=null;m.heat=0;m.windup=0;m.warn=null;
      if(!m.site.resource&&!m.practice)career?.onBreak();
      state.shake=.63;
      state.shots=state.shots.filter(q=>q.source?q.source!==m:q.from!==m.site.id);
      fx("break",m.x,m.z,{radius:2.5*m.site.size,color:"#ffdf89",life:.55});
      fx("number",m.x,m.z,{text:campaign?"BREAK":"BREAK ×"+Number(stats().breakMult.toFixed(3)),color:"#ffdf89",size:22,lift:34,life:1});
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

    // Snap the cast origin once. A projectile scans the entire segment it crossed
    // this tick, never the portion still ahead of its tip.
    function cast(x,z){
      const a=state.aim;
      state.aim=null;
      if(!a||a.cancel||!state.running||!canCast(a.i)||!Number.isFinite(x+z))return false;
      const i=a.i,sk=career?career.api.activeSkill(i):Rift.skills[i],end=Rift.aim(sk,p,x,z);
      if(sk.id==="R01"||sk.id==="R02"){
        state.fields=state.fields.filter(field=>field.sk.id!=="R01");
        state.effects=state.effects.filter(e=>e.kind!=="vortex"||e.sk?.id!=="R01");
        p.territory=p.domain=null;
        if(sk.id==="R01"){
          p.barrierTime=p.hasteTime=0;
          p.territory={x:end.x,z:end.z,radius:sk.radius,until:state.time+sk.duration};
          syncDomain();
        }
      }
      const token={card:sk,counted:false,paid:!flags.freeCast,record:career?.recordCast};
      if(!flags.freeCast){
        for(const e of sk.cost){const slot=state.orbs.indexOf(e);removeOrb(slot<0?state.orbs.indexOf("prism"):slot);}
        career?.refund(sk);
      }
      if(career?.inCombat())career.recordCast(token);
      p.swing=null;
      const shots=sk.shape==="fan"||sk.shape==="line"?sk.hits||1:1;
      const sequence=shots>1||sk.id==="R06"?(sk.delay||0)+(shots-1)*(sk.interval||0)+.07:0;
      p.shotCd=Math.max(sequence,sk.recovery,p.shotCd);
      const dir=sk.shape==="self"||!sk.range?Math.atan2(p.dirX,p.dirZ):Math.atan2(end.ux,end.uz);
      const g=p.gesture={name:sk.barrier?"Ward":"Cast",at:state.time,yaw:dir,spell:i,span:Math.hypot(end.x-p.x,end.z-p.z),
        held:state.time-a.since,poseTime:a.poseTime??state.time-a.since};
      const cue={i,sk,X:end.x,Z:end.z,ux:end.ux,uz:end.uz,range:sk.range,width:sk.width,radius:sk.radius};
      const o={i,sk,token,sheet:stats(),x:p.x,z:p.z,ux:end.ux,uz:end.uz,t:0,count:0,next:sk.delay||0};
      g.cue={...cue,x:p.x,z:p.z,at:state.time};
      if(sk.barrier){
        p.barrierTime=sk.duration;
        if(sk.haste){p.haste=sk.haste;p.hasteTime=sk.duration;}
        g.cue=fx("ward",p.x,p.z,{...cue,color:sk.tint,life:(sk.delay||0)+.74,n:5});
      }else if(sk.shape==="line"){
        // Launches share the cast's aim, stats and animation sockets. Each shot
        // sweeps its own segment and can hit a given opponent only once.
        const origins=[];
        for(let j=0;j<shots;j++){
          const q={...o,...cue,index:j,origins,offset:j*(sk.interval||0),d:0,seen:new Set(),echoed:new Set(),resonated:new Set()};
          if(!j)g.cue=launch(q);
          state.projectiles.push(q);
        }
        save();return true;
      }else if(sk.shape==="fan"){
        o.targets=mobs.filter(m=>available(m)&&Rift.contains(sk,o,m));
        if(sk.id==="R04"&&!o.targets.some(m=>!m.site.resource)){
          const fallback=target(sk.range);
          if(fallback)o.targets=[fallback];
        }
        g.cue=fx("fan",p.x,p.z,{...cue,targets:o.targets,color:sk.tint,
          life:Math.max(.57,o.next+(shots-1)*(sk.interval||0)+.38)});
        if(sk.id==="R04"){
          o.cue=g.cue;o.launched=0;o.cue.paths=[];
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
        }
        if(i===7&&sk.id!=="R06"||sk.burnPower!=null){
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
      const {sk,i,index,x,z,X,Z,ux,uz,origins}=q;
      const launchDelay=sk.delay||0,duration=launchDelay+sk.range/sk.speed;
      const life=duration+(i===1?.56:i===2?.84:.65);
      q.cue=fx("element-flight",x,z,{i,sk,index,origins,ux,uz,X,Z,range:sk.range,speed:sk.speed,width:sk.width,
        launchDelay,duration,life,at:state.time-Math.max(0,q.t-q.offset)});
      return q.cue;
    }
    function residue(o,x=o.x,z=o.z,radius=o.sk.radius){
      if(campaign)fx("residue",x,z,{i:o.i,sk:o.sk,ux:o.ux,uz:o.uz,radius,range:o.sk.range,width:o.sk.width,life:2});
    }
    function strike(m,o,factor=1,poise=1,deferSkillLink=false){
      const sk=o.sk;
      if(sk.slow)slow(m,sk,o.t);
      hit(m,sk,{power:factor,poise,source:o,deferSkillLink});
    }
    function propagateSkillLink(directMobs,sk,factor,poiseFactor,o){
      if(!isHaart()||!directMobs.length)return;
      const liveDirect=directMobs.filter(m=>!m.site.resource&&m.mindLinkUntil>state.time);
      if(!liveDirect.length)return;
      const directSet=new Set(liveDirect);
      for(const b of mobs){
        if(directSet.has(b)||b.site.resource||!available(b)||!(b.mindLinkUntil>state.time))continue;
        if(liveDirect.some(m=>dist(m,b)<=MIND_LINK_RANGE)){
          if(sk.slow)slow(b,sk,o.t);
          hit(b,sk,{power:factor*.65,poise:poiseFactor*.65,source:o,isLinkEcho:true});
        }
      }
      if(liveDirect.length>=2){
        for(const m of liveDirect){
          if(!available(m))continue;
          if(liveDirect.some(other=>other!==m&&dist(m,other)<=MIND_LINK_RANGE)){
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
    // Nodes are fixed at launch. The last leg follows its locked target even
    // when that target moves sideways or the caster rolls away.
    function trickPath(start,m,side,domain){
      const d=dist(m,start)||1,ux=(m.x-start.x)/d,uz=(m.z-start.z)/d;
      const center=domain||{x:(start.x+m.x)/2,z:(start.z+m.z)/2,radius:Math.max(2.3,d*.46)};
      const node=(along,cross,y)=>({x:center.x+center.radius*(ux*along+uz*cross*side),
        z:center.z+center.radius*(uz*along-ux*cross*side),y});
      return {nodes:[node(-.28,.96,1.95),node(.6,-.8,2.42)],target:m,side,bounces:0,bonus:0};
    }
    function refract(path,progress){
      while(path.bounces<2&&progress>=[.31,.67][path.bounces]){
        const node=path.nodes[path.bounces++];
        path.bonus=.15*path.bounces;
        fx("refraction",node.x,node.z,{y:node.y,life:.16,index:path.bounces});
      }
    }
    function tickField(o,dt){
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
          if(targets.length)o.cue.paths[j]=trickPath(o,targets[j%targets.length],j%2?-1:1,p.domain);
        }
        o.cue.paths.forEach((path,j)=>refract(path,(o.t-dtShot*j+1e-8)/Math.max(.001,sk.delay)));
      }
      const vortex=(i===4||sk.id==="R05"||sk.pull>0)&&sk.shape!=="fan";
      // A field may outlast its final hit. Keep the control effect for its own
      // duration without inventing extra damage pulses or truncating a salvo.
      const end=(sk.id==="R01"?0:sk.delay||0)+(sk.duration||0),lingering=vortex&&o.t+1e-8<end;
      if(vortex&&o.t+1e-8>=(sk.delay||0)&&o.t<=end+1e-8){
        for(const m of mobs)if(!m.site.resource&&available(m)&&Rift.contains(sk,o,m)){
          slow(m,sk,o.t);
          if(!m.rooted&&!m.site.isBoss&&sk.pull){
            lunge(m,o,dt*sk.pull);
            m.pulledUntil=state.time+.35;
          }
        }
      }
      if(o.count>=Rift.ticks(sk)){o.done=!lingering;return;}
      if(o.t+1e-8<o.next)return;
      const first=o.count===0,last=o.count+1>=Rift.ticks(sk);
      const area={i,sk,radius:sk.radius,color:sk.tint};
      if(sk.shape==="fan"){
        const direct=[];
        const factor=1+(o.cue?.paths[o.count]?.bonus||0);
        for(const m of o.targets)if(available(m)){
          direct.push(m);
          strike(m,o,factor,1,true);
          push(m,o,sk.push);
          if(last)residue(o,m.x,m.z,1);
        }
        propagateSkillLink(direct,sk,factor,1,o);
      }else{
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
          residue(o);state.shake=Math.max(state.shake,.48);
        }else if(i===7||sk.burnPower!=null&&first){
          const a=o.count*2.4,offset=i===7&&!last?sk.radius*.52:0;
          const x=o.x+Math.sin(a)*offset,z=o.z+Math.cos(a)*offset;
          const radius=i===6?sk.radius:sk.radius*.42;
          if(i===6)fx("burn",o.x,o.z,{...area,life:sk.duration});
          fx("blast",x,z,{...area,radius,life:i===6?1.18:last?.69:Math.max(.69,(sk.interval||0)+.05),small:i===7,index:o.count,centerX:o.x,centerZ:o.z,extent:sk.radius});
          residue(o,x,z,radius);state.shake=Math.max(state.shake,i===6?.44:.16);
        }
        const burn=sk.burnPower!=null&&!first;
        const factor=burn?sk.burnPower:1,poiseFactor=burn?sk.burnPoise:1,direct=[];
        for(const m of mobs)if(available(m)&&Rift.contains(sk,o,m)){
          direct.push(m);
          strike(m,o,factor,poiseFactor,true);
          if(sk.push)push(m,o,sk.push);
        }
        propagateSkillLink(direct,sk,factor,poiseFactor,o);
      }
      o.count++;
      o.next=(sk.delay||0)+o.count*(sk.interval||0);
      o.done=last&&!lingering;
    }
    function spells(dt){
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
        for(const m of mobs)if(available(m)&&!q.seen.has(m)&&Rift.contains(sk,q,m,from,q.d)){
          q.seen.add(m);
          if(sk.push)push(m,q,sk.push);
          const broken=m.broken>0;
          strike(m,q,1,1,true);
          if(!m.site.resource)newlyHit.push(m);
          fx("element-hit",m.x,m.z,{i:q.i,index:q.index,sk,broken,ux:q.ux,uz:q.uz,y:m.reaction.y,scale:m.site.size,
            lean:q.seen.size%2?1:-1,life:q.i===1?.76:q.i===6?.86:.53});
          if(q.i!==6&&q.index===(sk.hits||1)-1)residue(q,m.x,m.z,Math.min(1.8,sk.width*.6));
        }
        if(isHaart()&&(newlyHit.length||q.d>=sk.range)){
          const allDirect=[...q.seen].filter(x=>!x.site.resource);
          if(newlyHit.length&&allDirect.length>=2){
            for(const m of allDirect){
              if(q.resonated.has(m)||!available(m))continue;
              if(allDirect.some(other=>other!==m&&dist(m,other)<=MIND_LINK_RANGE)){
                q.resonated.add(m);
                hit(m,sk,{power:.25,poise:.25,source:q,isLinkEcho:true});
              }
            }
          }
          if(allDirect.length){
            for(const b of mobs){
              if(q.seen.has(b)||q.echoed.has(b)||b.site.resource||!available(b)||!(b.mindLinkUntil>state.time))continue;
              if(q.d<sk.range&&Rift.contains(sk,q,b,q.d,sk.range))continue;
              if(allDirect.some(m=>dist(m,b)<=MIND_LINK_RANGE)){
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
    function rewardDodge(){
      if(p.dodgeCd>0)return;
      p.dodgeCd=.45;
      fx("number",p.x,p.z,{text:"闪避",color:"#67e8f9",life:.62});
    }
    function hurt(rawPower,volley,source) {
      // Several rays and the ground stamp belong to one heavy cast.
      if(incapacitated()||volley?.spent)return;
      if (p.roll > 0) { rewardDodge(); return; }
      if (p.inv > 0 || flags.invincible) return;
      if(volley)volley.spent=true;
      const barrier=p.barrierTime>0;
      const st=stats();
      if(st.evasion>0&&Math.random()<st.evasion){
        state.dangerUntil=state.time+rules.combat.disengageTime;
        rewardDodge();return;
      }
      const block=st.blockChance>0&&Math.random()<st.blockChance;
      const reduction=(1-st.resist)*(block?1-st.blockAmount:1);
      const {damage:dmg}=Rift.incoming(rawPower,state.worldTier,rules,barrier,st.armorMult*reduction);
      state.lastIncoming={at:state.time,block,damage:dmg,raw:rawPower,resist:st.resist};
      if(dmg>0&&source&&!source.dead)source.lastExchange=state.time;
      p.hp -= dmg;
      state.dangerUntil=state.time+rules.combat.disengageTime;
      if(!(p.swing&&state.time-p.swing.at<.38)&&!(p.gesture?.spell!=null&&state.time-p.gesture.at<.38))p.gesture={name:"Hit",at:state.time};
      p.inv = rules.motion.hurtGrace;
      state.shake = 0.35;
      if(p.hp<=0)fall();
      // Preserve the fatal impact after cancelling all active casts.
      fx("wound",p.x,p.z,{life:.38,barrier});
      fx("number", p.x, p.z, { text: dmg ? (block?"格挡 −":"−")+dmg : "格挡", color: block?"#ffe3a6":"#fb7185", size: 14.5, life: 0.75 });
    }
    function fall(){
      state.deaths++;
      state.fallenAt=state.time;
      state.respawnAt=state.time+3;
      p.hp=p.barrierTime=p.hasteTime=p.healCarry=p.nextHeal=p.surgeCarry=0;
      p.moving=false;
      state.manual.x=state.manual.z=0;
      state.dangerUntil=0;
      state.aim=state.travel=state.burst=null;
      state.shots=[];
      endEncounters();
      clearSpells();
      tickWorldEvents();
      save();
    }
    const recoverySeconds=2;
    function revive(){
      [p.x,p.z]=Coast.warps[zone()];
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

    // Light attacks and special moves have separate clocks. The normal shot
    // homes until contact, while a heavy move commits to the warning direction.
    function bullet(m,a,power,homing=false,volley=null){
      const speed=homing?m.site.shotSpeed:m.site.barrageSpeed;
      state.shots.push({x:m.x,z:m.z,dx:Math.sin(a)*speed,dz:Math.cos(a)*speed,speed,homing,volley,source:m,
        life:homing?4:1.5,from:m.site.id,power});
    }
    function attack(m){
      const w=m.warn,site=m.site,pat=site.special;
      const a=Math.atan2(w.x-m.x,w.z-m.z);
      m.warn=null;m.step++;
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
        if(pat==="ring"||pat==="boss_star"){
          for(let i=0;i<12;i++)bullet(m,a+i*Math.PI/6,damage,false,volley);
        }
        for(let i=-wings;i<=wings;i++){
          if(i===0&&(pat==="ring"||pat==="boss_star"))continue;
          bullet(m,a+i*.245,damage,false,volley);
        }
        if(pat==="boss_star"||pat==="boss_bell"){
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
      m.heat=m.red=m.broken=m.breakDuration=m.mindLinkUntil=0;
      m.action=m.warn=m.dash=null;m.windup=0;
      m.returning=dist(m,m.site)>.001;
      state.shots=state.shots.filter(q=>q.source?q.source!==m:q.from!==m.site.id);
    }
    function endEncounters(){
      for(const m of mobs)if(!m.dead){
        if(m.practice)resetMob(m);
        else if(m.aggressive)disengage(m);
      }
    }
    function recoverTarget(m,dt,now){
      if(m.hp>=m.maxHp||m.practice||m.aggressive)return;
      const f=rules.combat;
      // Count only the part of this step past the no-damage deadline.
      const elapsed=Math.min(dt,now-m.lastExchange-f.disengageTime);
      if(elapsed<=0)return;
      m.healCarry+=elapsed*m.maxHp*f.mobRegen/100;
      const whole=Math.floor(m.healCarry+1e-8);
      m.hp=Math.min(m.maxHp,m.hp+whole);
      m.healCarry=m.hp===m.maxHp?0:m.healCarry-whole;
    }
    function returnHome(m,dt){
      // Replay the bends of the outward path to get around walls without
      // teleporting home. Only moving, engaged enemies allocate a trail.
      const dest=m.trail?.at(-1)||m.site;
      const d=dist(m,dest);
      const speed=m.slow>0?Math.min(m.site.moveSpeed,m.slowSpeed):m.site.moveSpeed;
      if(d>.001&&speed>0){
        const step=Math.min(speed*dt,d);
        m.dir=Math.atan2(dest.x-m.x,dest.z-m.z);
        m.anim+=move(m,step*(dest.x-m.x)/d,step*(dest.z-m.z)/d);
      }
      if(dist(m,dest)<=.001){
        if(m.trail?.length)m.trail.pop();
        else m.returning=false;
      }
    }
    function tickMob(m,dt,now){
      // Skip sleeping spawns. Keep timers, returning enemies and damaged props live.
      if(!m.dead&&!m.aggressive&&!m.returning&&!m.flash&&!m.heat&&!m.slow&&!m.broken&&m.hp===m.maxHp){
        if(m.site.resource)return;
        const reach=rules.combat.chaseDistance;
        if(m.x-p.x>reach||m.x-p.x< -reach||m.z-p.z>reach||m.z-p.z< -reach)return;
      }
      if(!reachable(m))return;
      if(m.dead){
        if(m.eventMob||m.awaitClear||campaign&&!m.remaining||now<cooldowns[m.site.id])return;
        if(!m.remaining)m.remaining=m.site.charges||1;
        resetMob(m);m.dead=false;
      }
      const site=m.site;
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
      const d=dist(m,p),f=rules.combat;
      if(m.aggressive&&(!m.trail||dist(m,m.trail.at(-1)||site)>.65)&&dist(m,site)>.65){
        m.trail??=[];
        // Collapse loops. Each breadcrumb is local to this pursuit.
        const near=m.trail.findIndex(v=>dist(m,v)<.55);
        if(near>=0)m.trail.length=near;
        m.trail.push({x:m.x,z:m.z});
      }
      const within=!incapacitated()&&d<=f.chaseDistance&&dist(site,p)<=f.homeDistance;
      if(m.aggressive&&!within)disengage(m);
      // Shared rewards never transfer threat. Each member must see the hero or be hit.
      if(!m.aggressive&&within&&d<=site.notice&&inSight(m)){
        m.aggressive=true;m.returning=false;
      }
      if(!m.aggressive){
        recoverTarget(m,dt,now);
        if(m.returning&&!m.broken&&!m.rooted)returnHome(m,dt);
        return;
      }
      if(site.regionSite&&mechanics(m)?.tick?.(m,dt,encounter)){
        if(state.fallenAt==null)state.dangerUntil=Math.max(state.dangerUntil,now);
        return;
      }
      if(m.broken>0)return;
      state.dangerUntil=Math.max(state.dangerUntil,now);
      if(site.isBoss)m.wave=Math.min(2,Math.floor(3*(1-m.hp/m.maxHp)));
      m.cd=Math.max(0,m.cd-dt);m.heavyCd=Math.max(0,m.heavyCd-dt);
      if(m.dash){
        const r=m.dash,v=Math.min(dt*14,r.left);
        move(m,v*r.ux,v*r.uz);m.anim+=v;r.left-=v;
        if(!r.hit&&dist(m,p)<1.45){r.hit=true;hurt(site.power*site.heavyMult,null,m);}
        if(r.left<=0)m.dash=null;
        return;
      }
      if(m.warn){
        m.windup=Math.max(0,m.windup-dt);
        if(!m.windup)attack(m);
        return;
      }
      const a=m.action;
      if(a?.pending){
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
            m.anim+=move(m,(bend.x-m.x)*ratio,(bend.z-m.z)*ratio);
          }
        }
        return;
      }
      if(site.special&&!m.heavyCd&&d<=(site.ranged?site.reach:7.5)){
        const duration=site.warning;
        const radius=site.warningRadius??({slam:2.72,charge:1.45,boss_bell:2.55,boss_star:2.65})[site.special];
        m.warn={x:p.x,z:p.z,duration,radius};m.windup=duration;
        m.action={name:site.ranged?"Barrage":site.special==="charge"?"Charge_Dash":"Ground_Slam",duration,at:now};
        return;
      }
      if(!m.cd&&d<=site.reach){
        const name=site.ranged?"Spit":site.kind==="stag"?"Gore_Thrust":site.kind==="brute"?"Heavy_Sweep":"Claw_Snap";
        m.action={name,at:now,duration:site.windup,pending:true};
        m.cd=site.interval;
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
        m.anim+=move(m,vx*scale,vz*scale);
      }
    }

    function strikeHeight(m){
      const s=m.site,kind=s.isBoss?s.type:s.kind;
      return Math.min(1.98,(centers[kind]||1)*s.size);
    }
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
      const delay=Math.min(w.windup,st.attackInterval*rules.formula.windupCap/100);
      const prev=p.swing;
      const chain=!!(prev?.connected && prev.weapon===visual && prev.to===t &&
        state.time-prev.at<prev.period+.075);
      p.swing={at:state.time,yaw,ux,uz,side,clip,weapon:visual,to:t,delay,period:st.attackInterval,
        pending:true,manual,chain,sheet:st,height:t?strikeHeight(t):1.36,distance:t?dist(p,t):w.range,trail:[]};
      if(st.weapon.boltSpeed)p.swing.gather=fx("wandArc",p.x,p.z,{weapon:state.weapon,gather:true,side,life:delay});
      p.shotCd=Math.max(0,st.attackInterval-early);
    }
    function connect(a){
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
      if(campaign?.hero==="knibbs"&&weapon==="wand"){
        const reach=hits.reduce((d,b)=>Math.max(d,(b.x-p.x)*ux+(b.z-p.z)*uz),a.distance);
        const e=fx("pulse",p.x,p.z,{weapon,path:"hitscan",miss:!m,X:p.x+reach*ux,Z:p.z+reach*uz,ux,uz,y,side,
          duration:0,impactAt:state.time,life:.155});
        p.pulse=a.pulse=e;
        state.shake=Math.max(state.shake,.084);
        if(!m)return;
        basicHit(m,w,y,null,e,sheet);
        for(let i=1;i<hits.length;i++)hit(hits[i],w,{source:e,sheet});
        return;
      }
      if(w.boltSpeed){
        // A fired star is independent of the next swing or a subsequent dodge.
        // Its flight time is shared by the simulation and the light trail.
        const duration=w.trick?.32:Math.max(rules.formula.minFlight,a.distance/w.boltSpeed);
        const end=m||{x:p.x+ux*w.range,z:p.z+uz*w.range,y};
        const e=fx("pulse",p.x,p.z,{weapon,miss:!m,X:end.x,Z:end.z,ux,uz,y,side,duration,life:duration+(w.trick?.16:.11)});
        fx("wandArc",p.x,p.z,{weapon,trail:a.trail,side,life:.19});
        if(w.trick){
          e.path="trick";e.trick=trickPath(p,end,side,p.domain);
        }else if(campaign&&!isHaart())e.path="straight";
        if(m)state.bolts.push({target:m,event:e,sheet,through:hits.slice(1)});
        p.pulse=a.pulse=e;
        return;
      }else{
        fx(weapon,p.x,p.z,{miss:!m,ice:campaign?.ric&&p.hasteTime>0,ux,uz,side,y:a.height,reach:w.range,trail:a.trail,life:wave?.42:.245});
        if(!m)return;
        state.hitstop=w.hitStop/1000;
        state.shake=Math.max(state.shake,weapon==="spear"?.145:.091);
      }
      // One roll per connected attack, even when a spear pierces several targets.
      basicHit(m,w,y,a,null,sheet);
      for(let i=1;i<hits.length;i++)hit(hits[i],w,{swing:a,sheet});
    }
    function basicHit(victim,w,y,swing,source=null,sheet=null){
      hit(victim,w,{swing,source,sheet,power:1+(source?.trick?.bonus||0)});
      const bead=gainOrb(sheet.orbChance);
      if(bead){
        fx("bead",victim.x,victim.z,{y,bead,slot:state.orbs.length-1,life:.34});
        if(state.frenzyUntil>state.time){
          const extra=draw();
          if(extra)fx("bead",victim.x,victim.z,{y:y+.28,bead:extra,slot:state.orbs.length-1,life:.38});
        }
      }
    }
    // Sweep the same three segments as the visible ricochet. A fixed step
    // can straddle a bounce, so finish one leg before starting the next.
    function sweepTrick(q,progress){
      const {event:e,target,sheet,through}=q,w=sheet.weapon;
      if(target.site.resource||through.length>=w.pierceCount-1)return;
      const clocks=[0,.31,.67,1],end=Math.min(1,progress);
      const from=e.origin?{x:e.origin[0],z:e.origin[2]}:e;
      const points=[from,...e.trick.nodes,target];
      let tip=q.tip||from;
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
          if((m.x-tip.x-u*dx)**2+(m.z-tip.z-u*dz)**2<=r*r&&clearShot(e,m))crossed.push({m,u});
        }
        for(const {m} of crossed.sort((a,b)=>a.u-b.u)){
          if(through.length>=w.pierceCount-1)break;
          through.push(m);
          hit(m,w,{source:e,sheet,power:1+.15*j});
        }
        tip={x,z};
      }
      q.scanned=end;q.tip=tip;
    }
    function stars(){
      if(!state.bolts.length)return;
      state.bolts=state.bolts.filter(q=>{
        const {event:e,target:m,sheet,through}=q;
        if(!available(m)){
          e.life=state.time-e.at;
          return false;
        }
        if(e.trick){
          const progress=(state.time-e.at+1e-7)/e.duration;
          sweepTrick(q,progress);
          refract(e.trick,progress);
        }
        if(e.path!=="straight"){e.X=m.x;e.Z=m.z;}
        if(state.time-e.at+1e-7<e.duration)return true;
        e.impactAt=state.time;
        // Resolve knockback from the shot, even if the caster has rolled behind the target.
        if(sheet.weapon.hitStop)state.hitstop=sheet.weapon.hitStop/1000;
        basicHit(m,sheet.weapon,e.y,null,e,sheet);
        if(!e.trick)for(const b of through||[])if(available(b))hit(b,sheet.weapon,{source:e,sheet});
        return false;
      });
    }

    function tick(real) {
      const stopped=Math.min(real,state.hitstop);
      state.hitstop-=stopped;
      if(real<=stopped)return;
      // Animation can gather at normal speed even if aiming freezes the world.
      if(state.aim)state.aim.poseTime=(state.aim.poseTime||0)+real-stopped;
      const dt=(real-stopped)*(state.aim?rules.motion.aimTime/100:1);
      // Preserve sub-frame progress so a small attack-speed upgrade still
      // shortens a sustained volley, even when both intervals round to one frame.
      const early = p.shotCd>0 ? Math.max(0,dt-p.shotCd) : 0;
      state.time += dt;
      court?.tick(dt);
      if(state.travel){career.travel(dt);return;}
      state.shake = Math.max(0, state.shake - dt * 2.4);

      for (const key of ["inv", "dodgeCd", "rollCd", "shotCd", "orbCd", "barrierTime", "hasteTime"]) {
        p[key] = Math.max(0, p[key] - dt);
      }
      // At 120 Hz a 0.8 s cooldown can leave a 4e-16 s remainder.
      // Do not add a whole extra step before the next alternating swing.
      if(p.shotCd<1e-10)p.shotCd=0;
      if(p.barrierTime<1e-10)p.barrierTime=0;
      if(p.hasteTime<1e-10)p.hasteTime=0;
      for (const e of elementNames) state.suppressed[e] = Math.max(0, state.suppressed[e] - dt);

      // Time still advances for enemies returning home, ordinary cooldowns
      // and the fatal hit. A fallen hero cannot draw aggro, heal or loot.
      if(incapacitated()){
        for(const m of mobs)tickMob(m,dt,state.time);
        ageEffects();
        if(state.recoverUntil!=null)recoverAtCamp();
        else if(state.time+1e-8>=state.respawnAt)revive();
        return;
      }
      const stunned=p.stunUntil>state.time;
      if(stunned||p.silenceUntil>state.time)state.aim=null;
      if(stunned){
        if(p.swing?.pending)p.swing=null;
        p.roll=0;
      }
      const dx = stunned?0:state.manual.x, dz = stunned?0:state.manual.z;
      const length = Math.hypot(dx, dz);
      p.moving = length > 0.01;
      if (p.roll > 0) {
        const {rollTravel,rollTime}=p.evade;
        // Integrate the curve, so the last frame never overshoots a wall.
        const u=1-p.roll/rollTime;
        p.roll = Math.max(0, p.roll - dt);
        const travel=v=>v*(.48+.52*v*(3-2*v));
        const d=rollTravel*(travel(1-p.roll/rollTime)-travel(u));
        move(p, p.dirX*d, p.dirZ*d);
        if(p.evade){p.evade.X=p.x;p.evade.Z=p.z;}
      } else if (p.moving) {
        p.dirX = dx / length;
        p.dirZ = dz / length;
        const v = dt * movementSpeed();
        // Count resolved ground travel, excluding rolls, warps and blocked input.
        p.travel += move(p, p.dirX * v, p.dirZ * v);
      }

      const local=regionAt(p);
      if(local?.current)local.current(encounter,dt);
      else if(state.tide)state.tide=null;
      const curLaw=local?.fieldLaw?.(p,state);
      const inSurgeBattle=(curLaw==="surge"||curLaw==="clear")&&(career?.inCombat?.()||state.time<state.dangerUntil||
        mobs.some(m=>!m.dead&&!m.site.resource&&available(m)&&dist(m,p)<=14));
      if(inSurgeBattle){
        p.surgeCarry=(p.surgeCarry||0)+dt;
        while(p.surgeCarry+1e-8>=1.8){
          p.surgeCarry-=1.8;
          const bead=draw();
          if(bead)fx("bead",p.x,p.z,{y:1.48,bead,slot:state.orbs.length-1,life:.36});
        }
      }else p.surgeCarry=0;
      syncDomain();
      if(state.aim?.dx!==undefined)aimVector(state.aim.dx,state.aim.dz);
      const now=state.time;
      spells(dt);
      for (const m of mobs) tickMob(m, dt, now);
      if(state.fallenAt!=null)return;
      stars();
      if(campaign?.haart)for(const e of state.effects)if(e.linked){e.X=e.linked.x;e.Z=e.linked.z;}

      // A boss can interrupt the launch this tick. Projectiles and fields
      // already in flight keep the timing and stats of the original cast.
      if(p.stunUntil>now||p.silenceUntil>now)state.aim=null;
      if(p.stunUntil>now&&p.swing?.pending)p.swing=null;
      if((!flags.stopBasic||p.swing?.manual)&&p.stunUntil<=now&&!p.roll&&!state.aim){
        if(!flags.stopBasic&&!p.shotCd&&!p.swing?.pending){
          const t=target();
          if(t&&!t.waitForSkill)startSwing(t,early);
        }
        if(p.swing?.pending&&state.time+1e-7>=p.swing.at+p.swing.delay)connect(p.swing);
      }
      // 敌方弹幕飞行与极限闪避判定
      if (!flags.freezeFoes) for (const q of state.shots) {
        if(q.homing){
          const k=q.speed/(dist(p,q)||1);
          q.dx=(p.x-q.x)*k;q.dz=(p.z-q.z)*k;
        }
        if((region||atlas)&&!Coast.clear(q,{x:q.x+q.dx*dt,z:q.z+q.dz*dt})){q.life=0;continue;}
        if(q.source?.site.home==="guild"&&globalThis.GrandeCity?.clear){
          const x=q.x-campaign.guildX;
          if(!GrandeCity.clear(x,q.z,x+q.dx*dt,q.z+q.dz*dt)){q.life=0;continue;}
        }
        q.x += q.dx * dt;
        q.z += q.dz * dt;
        q.life -= dt;
        const dp = dist(p, q);
        if (dp < 0.85) {
          if (p.roll > 0) {
            q.life=0;
            if (!q.grazed) { q.grazed = true; rewardDodge(); }
          } else {
            hurt(q.power,q.volley,q.source);
            if(state.fallenAt!=null)return;
            q.life = 0;
          }
        }
      }
      state.shots = state.shots.filter(q => q.life > 0);

      // Kiting away during the pickup animation must not forfeit a reward.
      for (let i = state.drops.length - 1; i >= 0; i--) {
        const drop = state.drops[i];
        drop.age=now-drop.spawnAt;
        if(drop.kind){
          if(career.collect(drop)){state.drops.splice(i,1);save();}
          continue;
        }
        const u=Math.min(1,Math.max(0,(drop.age-.12)/(drop.life-.12)));
        drop.x=drop.sx+(p.x-drop.sx)*u*u;
        drop.z=drop.sz+(p.z-drop.sz)*u*u;
        if (u>=1) {
          state.drops.splice(i, 1);
          if(!drop.qty)continue;
          const before=stats(), increase=gainLabel(drop.loot,drop.qty);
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
          const item = Coast.resources[drop.loot];
          fx("number",p.x,p.z,{text:increase,color:item.color,size:15,life:1.1});
          save();
        }
      }

      if(!flags.stopRegen){
        const st=stats();
        const pool=Coast.spring;
        if(campaign){
          const [x,z]=Coast.warps[zone()];
          const healing=Math.hypot(x-p.x,z-p.z)<pool.radius&&p.hp<st.maxHp;
          if(healing){
            if(!p.healCarry&&!p.nextHeal)p.nextHeal=now+.76;
            state.healedAt=now;
            const gain=Math.min(st.maxHp-p.hp,st.maxHp*.14*dt);
            p.hp+=gain;p.healCarry=(p.healCarry||0)+gain;
          }else {p.nextHeal=0;p.hp=Math.min(st.maxHp,p.hp+st.regen*dt);}
          if(p.healCarry&&(!healing||!p.nextHeal||now>=p.nextHeal)){
            fx("number",p.x,p.z,{text:"+"+Math.ceil(p.healCarry),color:"#7fffb0",size:16,life:.9});
            p.nextHeal=healing?now+.86:0;p.healCarry=0;
          }
        }else if(p.hp<st.maxHp&&dist(p,pool)<=pool.radius){
          fx("number",p.x,p.z,{text:"营地治疗 +"+Math.ceil(st.maxHp-p.hp),color:"#86ffe1",life:.95});
          state.healedAt=state.time;
          p.hp=st.maxHp;
        }else p.hp=Math.min(st.maxHp,p.hp+st.regen*dt);
      }

      career?.step(dt);
      tickWorldEvents();
      if(partyLedger&&!trial&&!state.story.freePlay){
        const curZone=zone();
        if(curZone==="guild"&&!state.story.act2Started&&defeated.chime>0){
          state.story.act2Started=true;
          if(campaign.hero!=="ric"){
            save(false,{nextHero:"ric",nextCamp:"guild",handoff:null});
            if(typeof location!=="undefined"&&typeof location.assign==="function"){campaign.select("ric",false);return;}
          }
        }
        if(curZone==="plorant"&&!state.story.act3Started&&defeated.rift>0){
          state.story.act3Started=true;
          if(campaign.hero!=="haart"){
            save(false,{nextHero:"haart",nextCamp:"plorant",handoff:null});
            if(typeof location!=="undefined"&&typeof location.assign==="function"){campaign.select("haart",false);return;}
          }
        }
      }
      ageEffects();
    }
    const worldEventMap=new Map((Coast.worldEvents||[]).map(e=>[e.id,e]));
    function worldEventStatus(id){
      const ev=worldEventMap.get(id);
      if(!ev)return null;
      if(state.activeEvent?.id===id){
        return {id,ev,active:true,done:!!worldEvents[id],ready:false,
          remaining:state.activeEvent.endsAt?Math.max(0,state.activeEvent.endsAt-state.time):null,
          label:ev.kind==="trial"?"试炼进行中 · "+ev.name:"奇遇进行中 · "+ev.name};
      }
      if(ev.kind==="adventure"){
        const done=!!worldEvents[id];
        return {id,ev,done,hidden:done,ready:!done&&!state.activeEvent,label:"奇遇 · "+ev.name};
      }
      if(ev.kind==="purifier"){
        const done=!!worldEvents[id];
        return {id,ev,done,hidden:false,ready:!done,label:done?"已点亮 · "+ev.name:"点亮 · "+ev.name};
      }
      const cd=Math.max(0,(state.altarCooldowns[id]||0)-state.time);
      if(ev.kind==="altar"){
        return {id,ev,done:!!worldEvents[id],cooldown:cd,ready:cd<=0,
          label:cd>0?`充能 ${Math.ceil(cd)}s · ${ev.name}`:`激活 · ${ev.name}`};
      }
      const done=!!worldEvents[id];
      return {id,ev,done,cooldown:cd,ready:cd<=0&&!state.activeEvent,
        label:cd>0?`冷却 ${Math.ceil(cd)}s · ${ev.name}`:(done?"再战 · ":"开启试炼 · ")+ev.name};
    }
    function clearEventMobs(eventId){
      for(let i=mobs.length-1;i>=0;i--){
        if(mobs[i].eventMob===eventId){
          const victim=mobs[i];
          state.shots=state.shots.filter(q=>q.source!==victim&&q.from!==victim.site.id);
          mobs.splice(i,1);
        }
      }
    }
    function spawnEventMobs(ev){
      const spec=ev.spawns,count=spec.count||1,spawned=[];
      for(let k=0;k<count;k++){
        const angle=k*2*Math.PI/count+.35,rad=count===1?1.8:2.65;
        let x=ev.x+Math.sin(angle)*rad,z=ev.z+Math.cos(angle)*rad;
        if(!Coast.walkable(x,z,true)||!Coast.clear(ev,{x,z})){x=ev.x;z=ev.z;}
        const site={
          id:ev.id+"-mob-"+k,home:ev.home,zone:1,stage:1,role:"supply",
          loot:"salt",amount:0,charges:1,respawn:9999,recharge:9999,
          defense:Coast.monsterDefense,moveSpeed:4.35,interval:1.35,windup:.22,
          ranged:false,reach:3.3,notice:14,heavyMult:spec.heavyMult||2,
          heavyCd:spec.heavyCd||4.5,warning:spec.warning||.75,
          ...spec,x,z
        };
        const m={site,eventMob:ev.id,phase:k*1.3,dead:false,dir:Math.atan2(p.x-x,p.z-z),remaining:1,used:0};
        resetMob(m);
        if(!site.resource){
          m.aggressive=true;
          state.dangerUntil=Math.max(state.dangerUntil,state.time+rules.combat.disengageTime);
        }
        mobs.push(m);
        spawned.push(m);
      }
      return spawned;
    }
    // Only a one-time discovery outside the starting island grants a wild orb.
    // Repeatable bonuses draw from the same learned colours as a normal hit.
    function eventOrb(ev,first){
      return first&&ev.home!=="port"?obtainOrb("prism",ev.kind):draw();
    }
    function interactWorldEvent(id){
      const status=worldEventStatus(id);
      if(!status||incapacitated()||state.aim||state.travel)return false;
      const {ev}=status;
      if(ev.kind==="altar"){
        if(!status.ready){news(status.label);return false;}
        state.frenzyUntil=state.time+(ev.duration||45);
        state.altarCooldowns[id]=state.time+(ev.cooldown||180);
        eventOrb(ev,!worldEvents[id]);
        fx("ring",ev.x,ev.z,{color:"#d896ff",radius:3.6,life:.65});
        if(!worldEvents[id]){
          worldEvents[id]=true;
          grantBag(ev.firstLoot,ev.firstQty);
          const gainText=gainLabel(ev.firstLoot,ev.firstQty);
          pushBanner("元素狂热激活 · 45秒","移速 +15% · 普攻产珠时多抽一颗 · 首通 "+gainText);
          fx("number",p.x,p.z,{text:"首通 "+gainText,color:"#ffe399",size:16,life:1.3});
        }else{
          news("元素狂热 45秒 · 移速 +15% · 普攻产珠时多抽一颗");
        }
        cacheKey=null;save();
        return {ok:true,kind:"altar"};
      }
      if(ev.kind==="purifier"){
        if(!status.ready){news("大型净雾导魔塔已常驻运行 · 周围 11.5m 魔素涌流");return false;}
        worldEvents[id]=true;
        eventPerks[ev.perkKey]=ev.perkValue;
        cacheKey=null;
        fx("ring",ev.x,ev.z,{color:"#6ef7d4",radius:ev.clearRadius||11.5,life:.95});
        pushBanner("大型净雾导魔塔已点亮","周围 11.5m 魔素涌流 · 首通奖励："+ev.perkLabel);
        save();
        return {ok:true,kind:"purifier",lines:ev.lines||null};
      }
      if(!status.ready){
        if(status.cooldown>0)news(status.label);
        else if(state.activeEvent)news("请先完成当前事件挑战");
        return false;
      }
      const spawned=spawnEventMobs(ev);
      state.activeEvent={id:ev.id,kind:ev.kind,ev,mobs:spawned,endsAt:ev.duration?state.time+ev.duration:0};
      fx("ring",ev.x,ev.z,{color:ev.kind==="trial"?"#ff9666":"#ffd97d",radius:3.5,life:.6});
      if(ev.kind==="trial")news("⚔ 试炼开启 · 限时 "+ev.duration+" 秒清剿狂暴兽潮！");
      return {ok:true,kind:ev.kind,lines:ev.intro||null};
    }
    function tickWorldEvents(){
      for(let i=mobs.length-1;i>=0;i--){
        const m=mobs[i];
        if(m.eventMob&&m.dead&&m.eventMob!==state.activeEvent?.id&&state.time-(m.fall??state.time)>.45){
          mobs.splice(i,1);
        }
      }
      const cur=state.activeEvent;
      if(!cur)return;
      if(cur.mobs.every(m=>m.dead)){
        const {id,kind,ev,endsAt}=cur;
        state.activeEvent=null;
        if(kind==="adventure"){
          worldEvents[id]=true;
          state.orbCapacity=calcOrbCapacity();
          state.orbSerial++;
          eventOrb(ev,true);
          pushBanner("城邦奇遇完成 · 元素珠槽上限 +1","全队珠槽容量已永久提升至 "+state.orbCapacity+" 格");
          save();
        }else if(kind==="trial"){
          state.altarCooldowns[id]=state.time+90;
          if(!worldEvents[id]){
            worldEvents[id]=true;
            eventPerks[ev.perkKey]=ev.perkValue;
            cacheKey=null;
            pushBanner("古战试炼突破！","首通永久奖励 · "+ev.perkLabel);
            fx("number",p.x,p.z,{text:ev.perkLabel,color:"#ffdf89",size:17,life:1.5});
          }else{
            const elapsed=Math.max(.1,(ev.duration||35)-Math.max(0,endsAt-state.time));
            news("试炼完成 · 用时 "+Math.round(elapsed)+" 秒");
          }
          save();
        }
        return;
      }
      if((cur.endsAt>0&&state.time>=cur.endsAt)||state.fallenAt!=null||dist(p,cur.ev)>34){
        clearEventMobs(cur.id);
        state.activeEvent=null;
        if(state.fallenAt==null){
          news(cur.kind==="trial"?"试炼超时未清完 · 可随时重新挑战古碑":"事件脱离范围 · 可返回重新触发");
        }
      }
    }
    function ageEffects(){
      for (const e of state.effects) e.t = state.time-e.at;
      state.effects = state.effects.filter(e => e.t < e.life&&(!e.gather||p.swing?.gather===e));
    }

    function advance(seconds) {
      const steps=Math.ceil(seconds*60);
      for (let i=0;i<steps;i++) tick(seconds/steps);
    }
    function step(real) {
      if (!state.running || real<=0) return;
      if (timeScale===1&&real<=1/60) tick(real);
      else advance(Math.min(real,.15)*timeScale);
    }

    const gm = trial ? {
      flags, profile,
      resetDay(){return career?.refreshDay(true);},
      grantMaterials(){if(career)for(const id of Object.keys(state.materials))state.materials[id]+=50;},
      get speed() { return timeScale; },
      get lastHit() { return lastHit; },
      setSpeed(scale) { if ([.25,.5,1,2].includes(scale)) timeScale=scale; },
      setFlag(key,on) { if (Object.hasOwn(flags,key)) flags[key]=on===true; },
      advance(seconds) { if (!state.running && [.1,1].includes(seconds)) advance(seconds); },
      recover() { p.hp=stats().maxHp; p.rollCd=p.orbCd=p.shotCd=p.dodgeCd=0; },
      addOrb(e) {
        if (!elementNames.includes(e)&&!(campaign&&e==="prism")) return false;
        return !!enqueue(e,"gm");
      },
      fillOrbs() {
        const stock=counts();
        while (state.orbs.length<state.orbCapacity) {
          const e=elementNames.reduce((a,b)=>stock[a]<=stock[b]?a:b);
          enqueue(e); stock[e]++;
        }
      },
      emptyOrbs() { while(state.orbs.length)removeOrb(state.orbs.length-1); },
      unlockCards(){for(const i of Rift.order)state.unlockedSkills[i]=true;state.slots=4;for(const i of Rift.order)if(state.deck.length<4&&!state.deck.includes(i))state.deck.push(i);this.fillOrbs();},
      tryBasic(id,weapon,broken=false,active=false){
        const m=mobs.find(m=>m.site.id===id);
        if(!m||!weapons[weapon])return false;
        this.clearPractice();
        this.encounter(id,"reset");this.encounter(id,"locate");this.recover();
        if(!switchWeapon(weapon))return false;
        lastHit=null;
        const r=Math.min(weapons[weapon].range*.72,weapon==="wand"?6:3.9);
        // Stand inside the selected weapon's reach and keep this the closest target.
        for(let i=0;i<24;i++){
          const a=i*Math.PI/6,span=i<12?r:r*.4;
          const x=m.x+Math.sin(a)*span,z=m.z+Math.cos(a)*span;
          if(!Coast.walkable(x,z,true))continue;
          p.x=x;p.z=z;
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
        if(practiceElement==="none"||Object.hasOwn(Rift.elements,practiceElement)){
          m.practiceElement=practiceElement;
          m.site.element=practiceElement;
        }
        m.simCrit=critical;
        if(index!=null){
          this.unlockCards();equip(index,0);
          Object.assign(flags,{freeCast:true,stopBasic:true});
          const range=Rift.skills[index].range||Rift.skills[index].radius;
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
        if(Coast.walkable(m.x-2.56,m.z+.54,true)){p.x=m.x-2.56;p.z=m.z+.54;}
        else lunge(p,m,Math.max(0,dist(p,m)-2.52));
        const span=dist(p,m)||1;
        p.dirX=(m.x-p.x)/span;p.dirZ=(m.z-p.z)/span;
        Object.assign(flags,{freeCast:true,stopBasic:false,freezeFoes:true});
        this.unlockCards();equip(Rift.starter,0);
        if(!campaign){switchWeapon("wand");state.previousWeapon="blade";}
        state.shots=[];state.events=[];state.banners=[];
        news("1 "+Rift.skills[Rift.starter].name+"　→　普攻击溃　→　1");
      },
      openGate() {
        for (const site of seals) {
          defeated[site.id]=Math.max(1,defeated[site.id]);
          if(site.unlockSkill!==undefined)unlockedSkills[site.unlockSkill]=true;
        }
      },
      setResource(key,amount) {
        if (!Object.hasOwn(bag,key) || !CoastTuning.resourceValid(amount)) return false;
        const fraction=p.hp/stats().maxHp;
        bag[key]=amount;
        if(key==="bud"){
          const max=stats().maxHp;
          p.hp=Math.min(max,Math.max(1,campaign?fraction*max:Math.round(fraction*max)));
        }
        return true;
      },
      warp(zone) { return warpToZone(zone,true); },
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
          p.x=x; p.z=z; p.inv=1; p.roll=0; state.aim=null; state.shots=[];clearSpells();
        } else if (m.dead || (!m.maxSt && (action==="heat" || action==="break"))) return false;
        else if (action==="heat") {
          if (m.broken>0) m.st=m.maxSt;
          m.broken=0;m.red=m.st;m.heat=8;
        } else if (action==="break") enterBreak(m);
        else if (action==="defeat") { for(const b of m.group||[m]){b.hp=0;kill(b);} }
        else return false;
        return true;
      }
    } : null;
    const api={...career?.api,state,gm,harbor,stats,preview,weapons,applyBalance,ownsWeapon,switchWeapon,opened,save,resetSave,abandonSave,warpToZone,roll,basic,canBasic,drive,begin,cast,aimVector,equip,unequip,
      get hero(){return campaign?.hero;},activate,partyInfo,activeParty,switchHeroCheck,requestSwitchHero,worldEventStatus,interactWorldEvent,
      pool,orbOdds,canCast,counts,orbSlots,missingOrbs,target,step,news,canTravel,canDrive,available,currentHunt,objective,reward,gainStats,gainLabel,tagGain,zone};
    supplies=career&&globalThis.GrandeSupplies?.create(api,fx);
    if(supplies)api.supplies=supplies;
    return api;
  }
  return {create};
})();
