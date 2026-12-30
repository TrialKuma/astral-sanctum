"use strict";
// Compose each expedition once. Input uses commands on the returned API.
// The order in tick matters: fields, enemies, basic hits, shots, then loot.
const Expedition = (() => {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function create({trialProfile,previewState,emptyBag=false,platform=CoastPlatform.browser,hero}={}) {
    const session=CoastRuntime.open(platform,hero,trialProfile);
    // Capture initial values for hydration only. Commands read the active session.
    const {world:Coast,campaign,profile,trial,tuning:CoastTuning,activate}=session;
    const atlas=globalThis.GrandeWorld,region=atlas?null:campaign?.region;
    const regionAt=p=>atlas?.at(p)||region;
    const mechanics=m=>(atlas?.get(m.site.home)||region)?.combat;
    const saves=CoastJournal.open(platform,atlas,trial,Coast);
    const startedAt=platform.now(),day=campaign&&GrandeProgression.dayKey(startedAt,campaign.tables.formulas);
    // The F3 preview uses the same build as the calculator. Hydration copies only
    // investments and bag amounts, never live objects, story, materials or daily uses.
    const saved=trial?{bag:emptyBag?{}:previewState?.bag||profile.bag,worldTier:previewState?.worldTier||profile.worldTier,
      cards:previewState?.cards,forge:previewState?.forge}:
      saves.resume(campaign,day,CoastTuning);
    const flags = { invincible:false, freeCast:false, freezeFoes:false, stopBasic:false, stopRegen:false, legacyDrive:false };
    const trace=trial?{lastHit:null}:null;
    const {state,chapter,partyLedger,sameDay,ownsWeapon}=createCoastState(session,atlas,saved,day);
    const {defeated}=state;
    const owned=i=>Number.isInteger(i)&&state.unlockedSkills[i];

    function incapacitated(){
      return state.fallenAt!=null||state.recoverUntil!=null;
    }
    const {switchWeapon,syncDomain,stats,invalidate,applyBalance:updateSheet,preview,movementSpeed}=createCoastAttributes({
      session,state,regionAt,incapacitated,ownsWeapon,dist,save
    });
    let supplies;
    const {p,court,zone,opened,reachable,available,canTravel,passageLock,passageHint,move,lunge,roll,walk,relocate,
      target,clearShot,inSight,currentHunt,setObjective,objective}=createCoastTraversal({
      session,state,atlas,partyLedger,saved,incapacitated,stats,movementSpeed,news,fx,dist,
      blocked:(x,z)=>supplies?.blocks(x,z)
    });
    const canDrive=e=>!incapacitated()&&trial&&flags.legacyDrive&&session.rift.palette.includes(e);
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
      if(session.campaign)return;
      const {unlockedSkills}=state;
      const {weapons,rift:Rift}=session;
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

    const {mobs,scaleVitals,resetMob,setRewards,refreshMobs}=createCoastEncounters({
      session,state,atlas,mechanics,dist,clearSpells,saved,sameDay,startedAt
    });
    const {encounter,tickMob,tickShots,endEncounters,revive,recoverAtCamp}=createCoastMonsters({
      session,state,flags,atlas,region,mechanics,incapacitated,reachable,inSight,zone,
      move,relocate,dist,stats,fx,news,resetMob,clearSpells,checkEvents:()=>tickWorldEvents(),save
    });
    const harbor=mobs[0];
    if(Array.isArray(saved.pending))for(const drop of saved.pending){
      const site=drop&&Coast.bySite.get(drop.source);
      if(site&&defeated[site.id]&&Number.isSafeInteger(drop.qty)&&drop.qty>0)
        state.drops.push({source:site.id,sx:p.x,sz:p.z,age:0,life:campaign?.62:.18,x:p.x,z:p.z,loot:Object.hasOwn(Coast.resources,drop.loot)?drop.loot:site.loot,qty:drop.qty,spawnAt:0});
    }
    const {counts,orbSlots,removeOrb,missingOrbs,canCast,drive,enqueue,obtainOrb,pool,orbOdds,draw,gainOrb}=
      createCoastOrbs({session,state,trial,flags,incapacitated,canDrive,fx,save});
    function loadCareer(record,switching=false){
      const {runtime,weapons}=session;
      return GrandeProgression.create({
        state,runtime,platform,relocate,saved:record,trial,switching,save,stats,ownsWeapon,weapons,enqueue,draw,zone,news,fx,resetMob,canTravel,clearSpells,endEncounters,
        invalidate,sheet:id=>coastSheet(session.profile,state,weapons[id],session.rules,runtime)
      });
    }
    session.career=campaign&&loadCareer(saved);
    invalidate();
    function save(crossing=false,sharedOptions={}){
      if(!saves.writable)return;
      const area=zone();
      if(partyLedger&&!crossing&&sharedOptions.handoff===undefined&&!sharedOptions.nextHero){
        // An outlying hall now shares its coast's camp. Preserve the exact
        // room or stair on a regular save as well as on a party switch.
        const hall=state.reach?.plot,hero=session.campaign.hero;
        const handoff=hall&&hall.id!==hall.home.id&&p.hp>0?
          {hero,zone:area,x:p.x,z:p.z,hpRatio:p.hp/stats().maxHp,reachId:hall.id,reachHeight:state.reach.level}:
          atlas.passHandoff?.(p,hero,area,stats().maxHp);
        if(handoff)sharedOptions={...sharedOptions,handoff};
      }
      return saves.commit(session,state,area,partyLedger,crossing,sharedOptions);
    }
    const {recordReleasedCast,partyInfo,activeParty,grantBag,switchHeroCheck,requestSwitchHero,startChapter,updateProfiles}=createCoastParty({
      session,state,atlas,partyLedger,saves,saved,incapacitated,owned,
      zone,stats,news,save,invalidate,setRewards,loadCareer
    });
    function applyBalance(patch,fromTables=false){
      const previous=updateSheet(patch);
      refreshMobs(previous,fromTables);
      if(fromTables){
        updateProfiles(patch);
        session.career?.reconcile();
      }
    }
    const abandonSave=saves.abandon;
    const resetSave=(scope="hero")=>saves.reset(session.campaign,scope);

    function news(text) {
      state.events.push(text);
      if (state.events.length > 4) state.events.shift();
    }

    function pushBanner(title, sub) {
      state.banners.push({ title, sub });
    }

    function fx(kind, x, z, opts = {}) {
      const hero=opts?.sk?.hero??session.campaign?.hero;
      const e={kind,x,z,at:state.time,t:0,life:.45,hero,...opts};
      state.effects.push(e);
      return e;
    }

    function clearSpells(){
      state.projectiles=[];state.fields=[];state.bolts=[];p.territory=p.domain=null;p.evade=null;p.roll=0;
      state.effects=[];
      p.pulse=p.swing=p.gesture=null;state.hitstop=0;p.stunUntil=p.silenceUntil=0;
      p.intuitionTime=p.intuitionCd=p.chaosTime=p.soulEmpowerUntil=p.mindAmpTime=p.mindAmpStacks=0;
      p.chaosAtkReady=p.chaosGuardReady=false;
      for(const m of mobs){
        m.reaction=m.fall=m.slide=null;
        m.weakMarkUntil=m.soulBindUntil=m.puppetUntil=m.puppetNextHit=0;
        m.puppetSheet=null;
      }
    }

    function warpToZone(zoneId,gmPass=false){
      const {career}=session;
      if(incapacitated())return false;
      if(career&&!gmPass&&(career.inCombat()||state.travel))return false;
      if(!canTravel(zoneId)&&!(trial&&gmPass))return false;
      const pt = Coast.warps[zoneId];
      if (!pt) return false;
      if(!gmPass&&startChapter(zoneId))return true;
      relocate(...pt);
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

    const {gainStats,gainLabel,tagGain,reward,kill,collectDrops}=createCoastRewards({
      session,state,encounter,mechanics,progress,scaleVitals,pushBanner,grantBag,save
    });
    const fieldGuide=campaign&&!trial&&!campaign.kit?createCoastFieldGuide({session,state,zone,stats,dist,canCast,target,save}):null;
    const {begin,aimVector,cast,spells,canBasic,basic,startSwing,connect,stars,enterBreak}=CoastCombat.create({
      session,state,p,mobs,flags,trial,encounter,mechanics,dist,available,stats,invalidate,fx,kill,save,recordReleasedCast,
      canCast,syncDomain,removeOrb,obtainOrb,target,move,lunge,incapacitated,inSight,clearShot,gainOrb,draw,
      floor:Coast.floor,onHit:result=>{trace.lastHit=result;},guideHit:fieldGuide?.hit,guideOrb:fieldGuide?.assist
    });
    function tick(real) {
      const {campaign,career,rules}=session;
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
      api.wayposts?.tick();
      court?.tick(dt);
      state.reach?.tick(dt);
      if(state.travel){career.travel(dt);return;}
      state.shake = Math.max(0, state.shake - dt * 2.4);

      for (const key of ["inv", "dodgeCd", "rollCd", "shotCd", "orbCd", "barrierTime", "hasteTime", "intuitionTime", "intuitionCd", "chaosTime", "mindAmpTime"]) {
        p[key] = Math.max(0, p[key] - dt);
      }
      // At 120 Hz a 0.8 s cooldown can leave a 4e-16 s remainder.
      // Do not add a whole extra step before the next alternating swing.
      if(p.shotCd<1e-10)p.shotCd=0;
      if(p.barrierTime<1e-10)p.barrierTime=0;
      if(p.hasteTime<1e-10)p.hasteTime=0;
      if(p.intuitionTime<1e-10)p.intuitionTime=0;
      if(p.intuitionCd<1e-10)p.intuitionCd=0;
      if(p.chaosTime<1e-10){p.chaosTime=0;p.chaosAtkReady=p.chaosGuardReady=false;}
      if(p.mindAmpTime<1e-10){p.mindAmpTime=0;p.mindAmpStacks=0;}
      for (const e of session.rift.palette) state.suppressed[e] = Math.max(0, state.suppressed[e] - dt);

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
      walk(dt,stunned);

      const local=state.reach?.isolated||state.dwelling?.inside?null:regionAt(p);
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
      tickShots(dt);
      if(state.fallenAt!=null)return;

      collectDrops(now);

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
      if(partyLedger&&startChapter(zone()))return;
      ageEffects();
    }
    const {worldEventStatus,interactWorldEvent,tickWorldEvents,completeDialogue}=createCoastEvents({
      session,state,atlas,resetMob,obtainOrb,draw,incapacitated,news,fx,grantBag,
      gainStats,pushBanner,invalidate,save,dist
    });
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
      const timeScale=api.gm?.speed??1;
      if (timeScale===1&&real<=1/60) tick(real);
      else advance(Math.min(real,.15)*timeScale);
    }

    const api={
      state,gm:null,harbor,stats,preview,applyBalance,ownsWeapon,switchWeapon,opened,advise:fieldGuide?.advise,
      guideShown:fieldGuide?.shown,
      resolveLesson(lesson,skip=false){return fieldGuide?.resolve(lesson,skip,begin,cast)??false;},
      get weapons(){return session.weapons;},
      save,resetSave,abandonSave,warpToZone,roll,basic,canBasic,drive,begin,cast,aimVector,equip,unequip,
      get catalogue(){return session.runtime;},
      get hero(){return session.campaign?.hero;},get gate(){return session.campaign?.gate;},get starter(){return session.rift.starter;},activate,
      setRunning(on){state.running=!!on;},
      setBuilding(open){state.building=!!open;},
      setAtlas(local){state.localZone=zone();state.localAtlas=!!local;},
      visitPreview:visit=>visitCoastPreview(session,state,zone,visit),
      takeNotice(type){
        if(type==="events"||type==="banners"||type==="awakenings")return state[type]?.shift();
      },
      setMovement({x,z}){state.manual.x=x;state.manual.z=z;},
      cancelAim(){state.aim=null;},
      setAimCancelled(value){if(state.aim)state.aim.cancel=!!value;},
      partyInfo,activeParty,switchHeroCheck,requestSwitchHero,worldEventStatus,interactWorldEvent,completeDialogue,setObjective,
      pool,orbOdds,canCast,counts,orbSlots,missingOrbs,target,step,news,canTravel,passageLock,passageHint,canDrive,available,
      currentHunt,objective,reward,gainStats,gainLabel,tagGain,zone,inSight
    };
    // A mounted panel may retain these functions while the hero changes.
    for(const key of Object.keys(session.career?.api||{}))api[key]=(...args)=>session.career.api[key](...args);
    if(trial)api.gm=createCoastTrial({game:api,session,flags,trace,advance,dist,enterBreak,lunge,relocate,regionAt,
      clearSpells,resetMob,kill,enqueue,removeOrb,invalidate,scaleVitals});
    supplies=session.career&&globalThis.GrandeSupplies?.create(api,fx);
    if(supplies)api.supplies=supplies;
    if(atlas&&session.career&&globalThis.createCoastWayposts)
      api.wayposts=createCoastWayposts(api,atlas,{grantBag,fx,pushBanner,invalidate});
    activate();
    return api;
  }
  return {create};
})();
