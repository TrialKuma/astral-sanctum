"use strict";
const Expedition = (() => {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const campaign=window.Grande;
  const storeKey=campaign?campaign.storage+"save":"astral-coast-campaign-v5";
  const elementNames = Rift.palette;
  const seals = Coast.sites.filter(site => site.seal);
  function read(storeKey) {
    try { return JSON.parse(localStorage.getItem(storeKey) || "{}") || {}; }
    catch { return {}; }
  }

  function create({trialProfile}={}) {
    let rules=CoastBalance.live;
    const weapons=CoastBalance.weapons();
    const trial=trialProfile!==undefined;
    const profile=trial?CoastTuning.validate(trialProfile):CoastTuning.defaults();
    const saved=trial?{bag:profile.bag,worldTier:profile.worldTier}:read(storeKey);
    const flags = { invincible:false, freeCast:false, freezeFoes:false, stopBasic:false, stopRegen:false, legacyDrive:false };
    let timeScale = 1, lastHit = null, resetting = false;
    const bag = {};
    for (const id of Object.keys(Coast.resources)) {
      bag[id] = Math.max(0, Math.floor(Number(saved.bag?.[id]) || 0));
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
    const unlockedSkills=trial?profile.skills.slice():Rift.skills.map((_,i)=>
      i===Rift.starter||(campaign?.kit==="full"&&Rift.order.includes(i))||Coast.sites.some(site=>site.unlockSkill===i&&defeated[site.id]>0));
    const known=Rift.order.filter(i=>unlockedSkills[i]);
    const slots=trial?4:Math.min(4,campaign?known.length:start);
    const owned=i=>Number.isInteger(i)&&unlockedSkills[i];
    const deck=Array.isArray(saved.deck)?[...new Set(saved.deck.filter(owned))].slice(0,slots):known.slice(0,slots);
    if(!deck.length&&known.length)deck.push(known[0]);
    const worldTier=Math.max(1,Math.floor(Number(saved.worldTier)||1));
    const bestHit=Math.max(0,Math.floor(Number(saved.bestHit)||0));
    const primary=campaign?.primary||"blade";
    // Only carry the equipment milestone across chapters. No inventory, stats or GM flags.
    const inherited=!!(campaign?.ric&&!trial&&(saved.inheritedSeal||
      read(campaign.slotKey("knibbs")).defeated?.["east-pack"]>0));
    const ownsWeapon=id=>Object.hasOwn(weapons,id)&&(id===primary||trial||
      ((inherited||campaign?.kit)&&id===campaign.secondary)||Coast.sites.some(site=>site.weapon===id&&defeated[site.id]));
    const state={
      story:saved.story||{},drawBag:saved.drawBag||{key:"",beads:[]},
      inheritedSeal:inherited,weapon:ownsWeapon(saved.weapon)?saved.weapon:primary,hitstop:0,orbSerial:0,
      stage:start,deck,slots,firstBreak:!!saved.firstBreak,guideTime:0,burst:null,
      dangerUntil:0,deaths:0,lastGain:null,bag,defeated,cooldowns,unlockedSkills,worldTier,bestHit,drops:[],
      orbs:trial?CoastTuning.startingOrbs(profile):Array.isArray(saved.orbs)?saved.orbs.filter(e=>elementNames.includes(e)).slice(-10):[],
      orbCapacity:10,bolts:[],projectiles:[],fields:[],shots:[],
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
      running: true,
      tracked: null
    };


    function switchWeapon(id){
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
    let cached,cacheKey;
    function stats(){
      const key=[state.weapon,state.player?.hasteTime>0,state.player?.haste,state.worldTier,state.stage,...Object.values(bag)].join("/");
      if(key!==cacheKey){
        cached=coastSheet(profile,state,weapons[state.weapon],rules);cacheKey=key;
      }
      return cached;
    }
    function applyBalance(patch){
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
      for(const m of mobs){
        const old=m.site;
        m.site=CoastBalance.site(old,rules);
        if(!m.comboDummy&&(tierChanged||old.hp!==m.site.hp||old.poise!==m.site.poise)){
          const red=m.maxSt?m.red/m.maxSt:0;
          scaleVitals(m,m.hp/m.maxHp,m.maxSt?m.st/m.maxSt:1);
          m.red=Math.min(m.st,red*m.maxSt);
        }
        if(m.dead){
          const key=m.remaining&&m.site.recharge?"recharge":"respawn";
          const time=cooldowns[m.site.id]-state.time;
          cooldowns[m.site.id]=state.time+Math.max(0,time/old[key])*m.site[key];
        }
      }
    }
    function preview(action,options){return Rift.resolveDamage(stats(),action,options);}
    function movementSpeed(){return stats().moveSpeed;}
    const zone=()=>Coast.district(p.x,p.z).id;
    const opened=()=>seals.every(site=>defeated[site.id]>0);
    const canTravel=id=>Coast.zones[id]<=state.stage&&(id!=="star"||opened())&&
      (!campaign||trial||id===campaign.home||!!defeated[campaign.gate]);
    const canDrive=e=>trial&&flags.legacyDrive&&elementNames.includes(e);
    const reachable=m=>m.site.zone<=state.stage&&(!campaign||trial||canTravel(m.site.home));
    const available=m=>!m.dead&&reachable(m);
    const spawn=trial?profile.zone:canTravel(saved.camp)?saved.camp:(campaign?.home||"port");
    const [spawnX,spawnZ]=Coast.warps[spawn];
    const p = state.player = {
      x:spawnX,z:spawnZ,
      hp: Math.max(1,Math.round(stats().maxHp*profile.startHp/100)),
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
      barrierTime:0,haste:0,hasteTime:0
    };
    const currentHunt=m=>available(m)&&!defeated[m.site.id]&&
      (m.site.gate===state.stage || (m.site.unlockSkill!==undefined && m.site.home===zone()));
    function objective(){
      let target=state.tracked&&available(state.tracked)?state.tracked:null;
      if(!target&&!trial){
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
      if(campaign){
        if(i!==undefined&&!unlockedSkills[i]){
          unlockedSkills[i]=true;
          state.slots=trial?4:Math.min(4,unlockedSkills.filter(Boolean).length);
          if(state.deck.length<state.slots)state.deck.push(i);
          if(trial)pushBanner("习得 · "+Rift.skills[i].name,site.weapon?weapons[site.weapon].name:"技能已解锁");
        }
        return;
      }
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
      m.x = m.site.x;
      m.z = m.site.z;
      scaleVitals(m);
      m.heat = m.red = 0;
      m.practice=m.waitForSkill=m.comboDummy=false;m.simCrit=null;
      m.broken = 0;
      m.slow=m.rooted=0;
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
    }

    const mobs = state.mobs = Coast.sites.map((site, i) => {
      const m = { site:CoastBalance.site(site,rules), phase:site.phase??i*.97, dead:false, dir:i*2.1 };
      resetMob(m);
      if(inherited&&m.site.weapon===campaign.secondary)delete m.site.weapon;
      const offline=campaign&&saved.savedAt?Math.max(0,(Date.now()-saved.savedAt)/1000):0;
      const left=(Number(saved.respawn?.[site.id])||0)-offline;
      const cap=site.charges||1;
      m.remaining=Math.min(cap,Math.max(0,Number(saved.remaining?.[site.id]??cap)));
      if(!m.remaining&&left<=0)m.remaining=cap;
      if(left>0){m.dead=true;cooldowns[site.id]=Math.min(m.remaining&&m.site.recharge?m.site.recharge:m.site.respawn,left);}
      return m;
    });
    const harbor=mobs[0];
    if(Array.isArray(saved.pending))for(const drop of saved.pending){
      const site=mobs.find(m=>m.site.id===drop.source)?.site;
      if(site&&defeated[site.id]&&Number.isFinite(drop.qty)&&drop.qty>0)
        state.drops.push({source:site.id,sx:p.x,sz:p.z,age:0,life:campaign?.62:.18,x:p.x,z:p.z,loot:Object.hasOwn(Coast.resources,drop.loot)?drop.loot:site.loot,qty:drop.qty,spawnAt:0});
    }
    function save(){
      if(trial||resetting)return;
      const respawn=Object.fromEntries(mobs.filter(m=>m.dead).map(m=>[m.site.id,Math.max(0,cooldowns[m.site.id]-state.time)]));
      try{localStorage.setItem(storeKey,JSON.stringify({bag,defeated,respawn,deck:state.deck,
        savedAt:Date.now(),inheritedSeal:inherited,story:state.story,drawBag:state.drawBag,
        remaining:Object.fromEntries(mobs.filter(m=>m.remaining!==m.site.charges).map(m=>[m.site.id,m.remaining])),
        camp:zone(),weapon:state.weapon,orbs:state.orbs,suppressed:state.suppressed,firstBreak:state.firstBreak,
        pending:state.drops.map(({source,qty,loot})=>({source,qty,loot})),worldTier:state.worldTier,bestHit:state.bestHit}));}catch{}
    }
    function resetSave() {
      if (trial) return;
      resetting=true; // The pagehide autosave must not resurrect this slot.
      try { localStorage.removeItem(storeKey); } catch {}
      location.reload();
    }

    function news(text) {
      state.events.push(text);
      if (state.events.length > 4) state.events.shift();
    }

    function pushBanner(title, sub) {
      state.banners.push({ title, sub });
    }

    function fx(kind, x, z, opts = {}) {
      const e={kind,x,z,at:state.time,t:0,life:.45,...opts};
      state.effects.push(e);
      return e;
    }

    function clearSpells(){
      state.projectiles=[];state.fields=[];state.bolts=[];p.evade=null;p.roll=0;
      state.effects=[];
      p.pulse=p.swing=p.gesture=null;state.hitstop=0;
      for(const m of mobs)m.reaction=m.fall=m.slide=null;
    }

    function move(body, dx, dz, locked = opened()) {
      const x = body.x, z = body.z;
      function valid(X,Z){
        if (!Coast.walkable(X,Z,locked)) return false;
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
      if(!canTravel(zoneId)&&!(trial&&gmPass))return false;
      const pt = Coast.warps[zoneId];
      if (!pt) return false;
      p.x = pt[0];
      p.z = pt[1];
      p.inv = 1.0;
      p.roll=0;
      endEncounters();
      clearSpells();state.tracked=null;
      state.shots = [];
      state.aim = null;
      fx("ring", p.x, p.z, { color: "#7dd3fc", radius: 3.4, life: 0.5 });
      const zName = Coast.islands.find(i => i.id === zoneId)?.name || zoneId;
      news(`⚡ 星轨折跃抵达 · ${zName}`);
      save();
      return true;
    }

    function roll(vector=state.manual) {
      if(!state.running||p.rollCd>0||p.roll>0||state.aim)return false;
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
      state.orbs.forEach(e => c[e]++);
      return c;
    }

    // Inventory and saves stay oldest-first. The HUD sorts only the indices.
    function orbSlots(){
      const slots=[];
      for(const color of elementNames)state.orbs.forEach((e,i)=>{if(e===color)slots.push(i);});
      return slots;
    }
    function removeOrb(i){
      const [removed]=state.orbs.splice(i,1);
      // Keep pickups in flight attached to their own bead after a cast or overflow.
      for(const e of state.effects)if(e.kind==="bead"&&e.slot>=i)e.slot=e.slot===i?-1:e.slot-1;
      return removed;
    }

    function missingOrbs(i, stock = counts()) {
      if (trial && flags.freeCast) return [];
      const remaining = { ...stock };
      return Rift.skills[i].cost.filter(e => --remaining[e] < 0);
    }

    function canCast(i) {
      return state.deck.includes(i)&&!!state.unlockedSkills[i]&&!!Rift.skills[i]&&!missingOrbs(i).length;
    }

    function inSight(m){
      if(m.site.home!=="guild"||!globalThis.GrandeCity?.clear)return true;
      const origin=campaign.guildX;
      return GrandeCity.clear(p.x-origin,p.z,m.x-origin,m.z);
    }
    function target(range=weapons[state.weapon].range){
      let best=null,nearest=Infinity;
      for(const m of mobs){
        if(!available(m))continue;
        const d=dist(m,p);
        if(d<=range&&d<nearest&&inSight(m)){nearest=d;best=m;}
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
    function enqueue(element){
      const out=state.orbs.length===state.orbCapacity?removeOrb(0):null;
      state.orbs.push(element);
      state.orbSerial++;
      state.ejected=out;
      return element;
    }
    function pool(){
      return elementNames.filter(e=>Rift.order.some(i=>unlockedSkills[i]&&Rift.skills[i].cost.includes(e)));
    }
    function draw(){
      const colors=pool();
      if(!colors.length)return;
      const quotas=colors.map(e=>flags.legacyDrive&&state.suppressed[e]>0?
        Math.round(3*rules.formula.suppressWeight/100):3);
      const key=colors.map((e,i)=>e+quotas[i]).join("|"),bag=state.drawBag;
      if(key!==bag.key||!bag.beads?.length){
        bag.key=key;bag.beads=colors.flatMap((e,i)=>Array(quotas[i]).fill(e));
        for(let i=bag.beads.length-1;i>0;i--){
          const j=Math.floor(Math.random()*(i+1));
          [bag.beads[i],bag.beads[j]]=[bag.beads[j],bag.beads[i]];
        }
      }
      const bead=bag.beads.pop();
      if(bead)return enqueue(bead);
    }
    function gainOrb(chance){
      if(!chance||Math.random()>=chance)return;
      if(campaign)return draw();
      const weights=elementNames.map(e=>state.suppressed[e]>0?rules.formula.suppressWeight/100:1);
      if(!weights.some(Boolean))return;
      let r=Math.random()*weights.reduce((a,b)=>a+b,0),i=0;
      while(i<2&&r>=weights[i])r-=weights[i++];
      return enqueue(elementNames[i]);
    }
    function gainLabel(loot,n){
      const g=rules.growth;
      const val=key=>+(n*g[key]).toFixed(4);
      const speed=count=>g.silkMove*count/(1+g.silkDecay/100*count);
      return {
        salt:"攻击力 +"+val("salt"),bud:"生命 +"+val("bud"),dew:"回复 +"+val("dew")+"/秒",
        silk:"移速 +"+ +(speed(bag.silk+n)-speed(bag.silk)).toFixed(2)+"% · 攻速 +"+val("silk")+"%",
        bronze:"击溃力强化 +"+val("bronze")+"%",gale:"产珠 +"+val("orb")+"% · 攻速 +"+val("gale")+"%",
        fault:"弱点增伤 +"+ +(val("fault")*100).toFixed(2)+"%",echo:"击溃增伤 +"+ +(val("echo")*100).toFixed(2)+"%",
        pearl:"暴击率 +"+val("pearl")+"% · 暴击增伤 +"+CoastUnits.show("crit",val("crit"))+"%",
        ember:"超暴击率 +"+val("ember")+"% · 超暴击增伤 +"+CoastUnits.show("super",val("super"))+"%"
      }[loot];
    }
    function tagGain(loot,n){
      if(!n)return "";
      return Object.entries(CoastTuning.tagGrowth).filter(([k,rule])=>rule.loot===loot&&rules.extra[k])
        .map(([k])=>Rift.tagNames[k]+" +"+Number((n*rules.extra[k]).toFixed(3))+"%").join(" · ");
    }
    function reward(m){
      return {qty:m.site.firstOnly&&defeated[m.site.id]?0:m.site.amount*(1+(state.worldTier-1)*rules.world.dropStep)};
    }
    function kill(m){
      if(m.dead)return;
      const s=m.site,{qty}=reward(m);
      if(state.tracked===m)state.tracked=null;
      m.dead=true;m.warn=null;defeated[s.id]++;
      m.remaining=Math.max(0,m.remaining-1);
      cooldowns[s.id]=state.time+(m.remaining?s.recharge:s.respawn);
      state.shots=state.shots.filter(q=>q.from!==s.id);
      progress(s);
      if(qty)state.drops.push({source:s.id,sx:m.x,sz:m.z,x:m.x,z:m.z,age:0,life:campaign?.62:.18,loot:s.loot,qty,spawnAt:state.time});
      m.fall=state.time;
      fx("release",m.x,m.z,{radius:s.size,color:Coast.resources[s.loot].color,life:.68});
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
      if(melee==="blade"){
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
    function hit(m,action,{power=1,poise=1,source=null,swing=null,sheet=null}={}){
      if(!available(m))return;
      const st=sheet||source?.sheet||stats(),basic=action.tags.includes("basic");
      const defense=m.site.resource?0:stats().enemyDefense;
      const isBrk=m.broken>0;
      const crit=m.simCrit!=null?m.simCrit!=="normal":!m.practice&&Math.random()<Rift.critChance(st,action);
      const superCrit=m.simCrit!=null?m.simCrit==="super":crit&&Math.random()<st.sCritRate;
      const result=Rift.resolveDamage(st,action,{power,poise,defense,target:m.site.element,broken:isBrk,crit,superCrit,red:m.red});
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
        m.aggressive=true;m.returning=false;
        state.dangerUntil=state.time+rules.combat.disengageTime;
      }

      const fmtDmg = damage >= 1e8 ? (damage / 1e8).toFixed(2) + "亿" : damage >= 1e4 ? (damage / 1e4).toFixed(1) + "万" : damage.toLocaleString();
      let number;
      if (superCrit) {
        state.shake = Math.max(state.shake, 0.55);
        number=fx("number", m.x + (Math.random() - .5) * 1.4, m.z, { text: `超暴击 ${fmtDmg} !!!`, color: "#ff9a57", size: 22, life: 1.05 });
      } else if (crit) {
        number=fx("number", m.x + (Math.random() - .5) * 1.2, m.z, { text: `暴击 ${fmtDmg}!`, color: "#fb923c", size: 16.5, life: 0.85 });
      } else {
        number=fx("number", m.x + (Math.random() - .5) * 1.0, m.z, { text: fmtDmg, color: mWeak>1?"#93ffd1":mWeak<1?"#ffb09b":"#f8fafc", size: 13.5, life: 0.72 });
      }
      if(!damage)number.text="";
      number.weight=cue.weight;number.side=cue.side;number.y=cue.y;number.skill=cue.i;number.crit=crit;
      if(!m.hp){kill(m);return;}
      if(!m.maxSt||m.broken>0)return;
      if(!basic){
        m.waitForSkill=false;
        if(result.poise>0){
          m.red=Math.min(m.st,m.red+result.poise);
          m.heat=Math.max(m.heat,action.heat);
        }
      }else{
        m.red=Math.max(0,m.red-result.spent);
        if(!m.red)m.heat=0;
        m.st=Math.max(0,m.st-result.poise);
        if(m.st<1e-7){cue.shatter=true;enterBreak(m);}
        else if(action.dye){
          // The physical hit spends the previous red segment. The talisman
          // leaves its own mark available for the next sword strike.
          m.red=Math.min(m.st,m.red+action.dye*st.skillMult*st.skillBreakMult);
          m.heat=8;
        }
      }
    }
    function enterBreak(m){
      m.st=m.red=0;m.broken=m.breakDuration=rules.combat.breakTime;m.action=m.dash=null;m.heat=0;m.windup=0;m.warn=null;
      state.shake=.63;
      state.shots=state.shots.filter(q=>q.from!==m.site.id);
      fx("break",m.x,m.z,{radius:2.5*m.site.size,color:"#ffdf89",life:.55});
      fx("number",m.x,m.z,{text:"BREAK ×"+Number(stats().breakMult.toFixed(3)),color:"#ffdf89",size:22,lift:34,life:1});
      if(!state.firstBreak){state.firstBreak=true;save();}
    }

    // Snap the cast origin once. A projectile scans the entire segment it crossed
    // this tick, never the portion still ahead of its tip.
    function cast(x,z){
      const a=state.aim;
      state.aim=null;
      if(!a||a.cancel||!state.running||!canCast(a.i)||!Number.isFinite(x+z))return false;
      const i=a.i,sk=Rift.skills[i],end=Rift.aim(sk,p,x,z);
      if(!flags.freeCast)for(const e of sk.cost)removeOrb(state.orbs.indexOf(e));
      p.swing=null;
      const shots=sk.shape==="fan"||sk.shape==="line"?sk.hits||1:1;
      const sequence=shots>1||sk.id==="R06"?(sk.delay||0)+(shots-1)*(sk.interval||0)+.07:0;
      p.shotCd=Math.max(sequence,sk.recovery,p.shotCd);
      const dir=sk.shape==="self"||!sk.range?Math.atan2(p.dirX,p.dirZ):Math.atan2(end.ux,end.uz);
      const g=p.gesture={name:sk.barrier?"Ward":"Cast",at:state.time,yaw:dir,spell:i,span:Math.hypot(end.x-p.x,end.z-p.z),
        held:state.time-a.since,poseTime:a.poseTime??state.time-a.since};
      const cue={i,sk,X:end.x,Z:end.z,ux:end.ux,uz:end.uz,range:sk.range,width:sk.width,radius:sk.radius};
      const o={i,sk,sheet:stats(),x:p.x,z:p.z,ux:end.ux,uz:end.uz,t:0,count:0,next:sk.delay||0};
      g.cue={...cue,x:p.x,z:p.z,at:state.time};
      if(sk.barrier){
        p.barrierTime=sk.duration;
        if(sk.haste){p.haste=sk.haste;p.hasteTime=sk.duration;}
        g.cue=fx("ward",p.x,p.z,{...cue,color:sk.tint,life:.86,n:5});
      }else if(sk.shape==="line"){
        // Launches share the cast's aim, stats and animation sockets. Each shot
        // sweeps its own segment and can hit a given opponent only once.
        const origins=[];
        for(let j=0;j<shots;j++){
          const q={...o,...cue,index:j,origins,offset:j*(sk.interval||0),d:0,seen:new Set()};
          if(!j)g.cue=launch(q);
          state.projectiles.push(q);
        }
        save();return true;
      }else if(sk.shape==="fan"){
        o.targets=mobs.filter(m=>available(m)&&Rift.contains(sk,o,m));
        g.cue=fx("fan",p.x,p.z,{...cue,targets:o.targets,color:sk.tint,
          life:Math.max(.57,o.next+(shots-1)*(sk.interval||0)+.38)});
      }else{
        o.launchX=p.x;o.launchZ=p.z;
        o.x=end.x;o.z=end.z;
        if(i===0)g.cue=fx("element-flight",p.x,p.z,{...cue,duration:sk.delay,life:sk.delay+.15});
        if(sk.id==="R06")g.cue=fx("meteor",o.x,o.z,{...cue,index:0,delay:0,life:sk.delay});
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
    function strike(m,o,factor=1,poise=1){
      const sk=o.sk;
      hit(m,sk,{power:factor,poise,source:o});
    }
    function push(m,o,reach){
      if(!reach||m.dead||m.practice||m.site.resource||m.site.isBoss||m.rooted>0)return;
      m.aggressive=true;
      const d=dist(m,o)||1;
      const x=m.x,z=m.z;
      move(m,reach*(m.x-o.x)/d,reach*(m.z-o.z)/d);
      m.slide={at:state.time,dx:x-m.x,dz:z-m.z};
    }
    function slow(m,sk){
      if(!sk.slow||m.site.resource)return;
      if(!m.slow||sk.slowSpeed<m.slowSpeed||sk.slowSpeed===m.slowSpeed&&sk.slow>m.slow){
        m.slowSpeed=sk.slowSpeed;m.slow=sk.slow;
        if(!sk.slowSpeed){m.rooted=sk.slow;m.dash=null;}
      }
    }
    function tickField(o,dt){
      const {i,sk}=o;
      o.t+=dt;
      const vortex=i===4||sk.id==="R05";
      if(vortex&&o.t+1e-8>=(sk.delay||0)){
        for(const m of mobs)if(!m.site.resource&&available(m)&&Rift.contains(sk,o,m)){
          slow(m,sk);
          if(!m.rooted&&!m.site.isBoss&&sk.pull)lunge(m,o,dt*sk.pull);
        }
      }
      if(o.t+1e-8<o.next)return;
      const first=o.count===0,last=o.count+1>=Rift.ticks(sk);
      const area={i,sk,radius:sk.radius,color:sk.tint};
      if(sk.shape==="fan"){
        for(const m of o.targets)if(available(m)){
          strike(m,o);
          push(m,o,sk.push);
          if(last)residue(o,m.x,m.z,1);
        }
      }else{
        if(sk.barrier){
          residue(o);
        }else if(vortex&&first){
          fx("vortex",o.x,o.z,{...area,life:sk.duration,launchX:o.launchX,launchZ:o.launchZ});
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
          fx("blast",x,z,{...area,radius,life:i===6?1.18:.69,small:i===7,index:o.count,centerX:o.x,centerZ:o.z,extent:sk.radius});
          residue(o,x,z,radius);state.shake=Math.max(state.shake,i===6?.44:.16);
        }
        const burn=sk.burnPower!=null&&!first;
        for(const m of mobs)if(available(m)&&Rift.contains(sk,o,m)){
          strike(m,o,burn?sk.burnPower:1,burn?sk.burnPoise:1);
          if(sk.push)push(m,o,sk.push);
        }
      }
      o.count++;
      o.next=(sk.delay||0)+o.count*(sk.interval||0);
      o.done=last;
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
        for(const m of mobs)if(available(m)&&!q.seen.has(m)&&Rift.contains(sk,q,m,from,q.d)){
          q.seen.add(m);
          if(q.i===1)slow(m,sk);
          const broken=m.broken>0;
          strike(m,q);
          fx("element-hit",m.x,m.z,{i:q.i,index:q.index,sk,broken,ux:q.ux,uz:q.uz,y:m.reaction.y,scale:m.site.size,
            lean:q.seen.size%2?1:-1,life:q.i===1?.76:q.i===6?.86:.53});
          if(q.i!==6&&q.index===(sk.hits||1)-1)residue(q,m.x,m.z,Math.min(1.8,sk.width*.6));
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
      if(volley?.spent)return;
      if (p.roll > 0) { rewardDodge(); return; }
      if (p.inv > 0 || flags.invincible) return;
      if(volley)volley.spent=true;
      const barrier=p.barrierTime>0;
      const {damage:dmg}=Rift.incoming(rawPower,state.worldTier,rules,barrier,stats().armorMult);
      if(dmg>0&&source&&!source.dead)source.lastExchange=state.time;
      p.hp -= dmg;
      state.dangerUntil=state.time+rules.combat.disengageTime;
      if(!(p.swing&&state.time-p.swing.at<.38)&&!(p.gesture?.spell!=null&&state.time-p.gesture.at<.38))p.gesture={name:"Hit",at:state.time};
      fx("wound",p.x,p.z,{life:.38,barrier});
      p.inv = rules.motion.hurtGrace;
      state.shake = 0.35;
      fx("number", p.x, p.z, { text: dmg ? "−" + dmg : "格挡", color: "#fb7185", size: 14.5, life: 0.75 });
      if (p.hp <= 0) {
        state.deaths++;
        [p.x,p.z]=Coast.warps[zone()];
        endEncounters();
        state.dangerUntil=0;state.burst=null;p.barrierTime=p.hasteTime=0;
        clearSpells();
        p.hp = stats().maxHp; p.inv = 2.0; p.roll = 0;
        state.shots = []; state.aim = null;
        news("已回到安全点 · 保留精华与元素珠");
        save();
      }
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
      m.aggressive=false;
      m.action=m.warn=m.dash=null;m.windup=0;
      m.returning=dist(m,m.site)>.001;
      state.shots=state.shots.filter(q=>q.from!==m.site.id);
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
      if(!reachable(m))return;
      if(m.dead){
        if(now<cooldowns[m.site.id])return;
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
      const within=d<=f.chaseDistance&&dist(site,p)<=f.homeDistance;
      if(m.aggressive&&!within)disengage(m);
      if(!m.aggressive&&within&&d<=site.notice&&inSight(m)){
        m.aggressive=true;m.returning=false;
      }
      if(!m.aggressive){
        recoverTarget(m,dt,now);
        if(m.returning&&!m.broken&&!m.rooted)returnHome(m,dt);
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
        const bend=GrandeCity.waypoint(m,p);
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
        const radius=({slam:2.72,charge:1.45,boss_bell:2.55,boss_star:2.65})[site.special];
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
      const step=Math.min(d-(site.ranged?site.reach*.76:Math.min(2.38,site.reach*.8)),dt*(m.slow>0?Math.min(site.moveSpeed,m.slowSpeed):site.moveSpeed));
      if(step>0)m.anim+=move(m,dx/d*step,dz/d*step);
    }

    function strikeHeight(m){
      const s=m.site,kind=s.isBoss?s.type:s.kind;
      return Math.min(1.98,(centers[kind]||1)*s.size);
    }
    function startSwing(t,early){
      const st=stats(),w=st.weapon;
      const yaw=Math.atan2(t.x-p.x,t.z-p.z),ux=Math.sin(yaw),uz=Math.cos(yaw);
      if(!p.moving){p.dirX=ux;p.dirZ=uz;}
      const side=p.sequence++%2?-1:1;
      const clip=state.weapon==="blade"?(side>0?"Melee_Slash_A":"Melee_Slash_B"):
        state.weapon==="spear"?(side>0?"Mid_Thrust_Spear":"Mid_Return_Spear"):
        (side>0?"Wand_Sweep":"Wand_Backhand");
      const delay=Math.min(w.windup,st.attackInterval*rules.formula.windupCap/100);
      const prev=p.swing;
      const chain=!!(prev?.connected && prev.weapon===state.weapon && prev.to===t &&
        state.time-prev.at<prev.period+.075);
      p.swing={at:state.time,yaw,ux,uz,side,clip,weapon:state.weapon,to:t,delay,period:st.attackInterval,
        pending:true,chain,sheet:st,height:strikeHeight(t),distance:dist(p,t),trail:[]};
      if(st.weapon.boltSpeed)p.swing.gather=fx("wandArc",p.x,p.z,{weapon:state.weapon,gather:true,side,life:delay});
      p.shotCd=Math.max(0,st.attackInterval-early);
    }
    function connect(a){
      a.pending=false;
      const {to:m,side,weapon,sheet}=a,w=sheet.weapon;
      a.impactAt=state.time;
      a.connected=false;
      if(!available(m)||dist(p,m)>w.range+.001||!inSight(m))return;
      a.connected=true;
      a.distance=dist(p,m);
      if(a.distance>.001){
        a.yaw=Math.atan2(m.x-p.x,m.z-p.z);
        a.ux=Math.sin(a.yaw);a.uz=Math.cos(a.yaw);
        if(!p.moving){p.dirX=a.ux;p.dirZ=a.uz;}
      }
      const {ux,uz}=a;
      const hits=[m];
      if(w.pierceCount){
        const line=[];
        for(const b of mobs){
          if(b===m||!available(b)||dist(p,b)>w.range||!inSight(b))continue;
          const x=b.x-p.x,z=b.z-p.z,depth=x*ux+z*uz;
          if(depth>0&&Math.abs(x*uz-z*ux)<=w.pierceWidth/2)line.push({b,depth});
        }
        hits.push(...line.sort((a,b)=>a.depth-b.depth).slice(0,w.pierceCount-1).map(entry=>entry.b));
      }
      const y=(centers[m.site.isBoss?m.site.type:m.site.kind]||1)*m.site.size;
      if(w.boltSpeed){
        // A fired star is independent of the next swing or a subsequent dodge.
        // Its flight time is shared by the simulation and the light trail.
        const duration=Math.max(rules.formula.minFlight,a.distance/w.boltSpeed);
        const e=fx("pulse",p.x,p.z,{weapon,X:m.x,Z:m.z,ux,uz,y,side,duration,life:duration+.11});
        fx("wandArc",p.x,p.z,{weapon,trail:a.trail,side,life:.19});
        // All campaign basic projectiles have a straight launch path.
        // Retain target ownership and the existing damage / hit timing.
        if(campaign)e.path="straight";
        state.bolts.push({target:m,event:e,sheet});
        p.pulse=a.pulse=e;
        return;
      }else{
        state.hitstop=w.hitStop/1000;
        state.shake=Math.max(state.shake,weapon==="spear"?.145:.091);
        fx(weapon,p.x,p.z,{ux,uz,side,y:a.height,reach:w.range,trail:a.trail,life:.245});
      }
      // One roll per connected attack, even when a spear pierces several targets.
      basicHit(m,w,y,a,null,sheet);
      for(let i=1;i<hits.length;i++)hit(hits[i],w,{swing:a,sheet});
    }
    function basicHit(victim,w,y,swing,source=null,sheet=null){
      hit(victim,w,{swing,source,sheet});
      const bead=gainOrb(sheet.orbChance);
      if(bead)fx("bead",victim.x,victim.z,{y,bead,slot:state.orbs.length-1,life:.34});
    }
    function stars(){
      if(!state.bolts.length)return;
      state.bolts=state.bolts.filter(({event:e,target:m,sheet})=>{
        if(!available(m)){
          e.life=state.time-e.at;
          return false;
        }
        if(e.path!=="straight"){e.X=m.x;e.Z=m.z;}
        if(state.time-e.at+1e-7<e.duration)return true;
        e.impactAt=state.time;
        // Resolve knockback from the shot, even if the caster has rolled behind the target.
        basicHit(m,sheet.weapon,e.y,null,e,sheet);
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

      const dx = state.manual.x, dz = state.manual.z;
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

      if(state.aim?.dx!==undefined)aimVector(state.aim.dx,state.aim.dz);
      const now=state.time;
      spells(dt);
      for (const m of mobs) tickMob(m, dt, now);
      stars();

      if(!flags.stopBasic&&!p.roll&&!state.aim){
        if(!p.shotCd&&!p.swing?.pending){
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
            q.life = 0;
          }
        }
      }
      state.shots = state.shots.filter(q => q.life > 0);

      // Kiting away during the pickup animation must not forfeit a reward.
      for (let i = state.drops.length - 1; i >= 0; i--) {
        const drop = state.drops[i];
        drop.age=now-drop.spawnAt;
        const u=Math.min(1,Math.max(0,(drop.age-.12)/(drop.life-.12)));
        drop.x=drop.sx+(p.x-drop.sx)*u*u;
        drop.z=drop.sz+(p.z-drop.sz)*u*u;
        if (u>=1) {
          const before=stats(), increase=gainLabel(drop.loot,drop.qty);
          bag[drop.loot] += drop.qty;
          state.drops.splice(i, 1);
          const after=stats();
          if(drop.loot==="bud"){
            p.hp=Math.min(after.maxHp,p.hp+after.maxHp-before.maxHp);
          }
          {
            const compare=drop.loot==="salt" ? "攻击 "+before.baseAtk+" → "+after.baseAtk :drop.loot==="bud" ? "生命 "+before.maxHp+" → "+after.maxHp :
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
      get speed() { return timeScale; },
      get lastHit() { return lastHit; },
      setSpeed(scale) { if ([.25,.5,1,2].includes(scale)) timeScale=scale; },
      setFlag(key,on) { if (Object.hasOwn(flags,key)) flags[key]=on===true; },
      advance(seconds) { if (!state.running && [.1,1].includes(seconds)) advance(seconds); },
      recover() { p.hp=stats().maxHp; p.rollCd=p.orbCd=p.shotCd=p.dodgeCd=0; },
      addOrb(e) {
        if (!elementNames.includes(e)) return false;
        enqueue(e); return true;
      },
      fillOrbs() {
        const stock=counts();
        while (state.orbs.length<state.orbCapacity) {
          const e=elementNames.reduce((a,b)=>stock[a]<=stock[b]?a:b);
          state.orbs.push(e); stock[e]++;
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
      tryFormula({id,weapon,broken,index,critical}){
        if(!this.tryBasic(id,weapon,broken))return false;
        const m=mobs.find(n=>n.site.id===id);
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
        const id="dock-salt",m=mobs.find(n=>n.site.id===id);
        this.encounter(id,"reset");this.encounter(id,"locate");this.recover();
        Object.assign(m,{practice:true,comboDummy:true,waitForSkill:true,hp:1000,maxHp:1000,st:32,maxSt:32});
        if(Coast.walkable(m.x-2.56,m.z+.54,true)){p.x=m.x-2.56;p.z=m.z+.54;}
        else lunge(p,m,Math.max(0,dist(p,m)-2.52));
        const span=dist(p,m)||1;
        p.dirX=(m.x-p.x)/span;p.dirZ=(m.z-p.z)/span;
        Object.assign(flags,{freeCast:true,stopBasic:false,freezeFoes:true});
        this.unlockCards();equip(Rift.starter,0);
        switchWeapon(campaign?.ric?"spear":"wand");state.previousWeapon="blade";
        state.shots=[];state.events=[];state.banners=[];
        news("1 "+Rift.skills[Rift.starter].name+"　→　X 切剑　→　击溃后 Z 切回　→　1");
      },
      openGate() {
        for (const site of seals) {
          defeated[site.id]=Math.max(1,defeated[site.id]);
          if(site.unlockSkill!==undefined)unlockedSkills[site.unlockSkill]=true;
        }
      },
      setResource(key,amount) {
        if (!Object.hasOwn(bag,key) || !Number.isInteger(amount) || amount<0 || amount>CoastTuning.resourceMax) return false;
        const fraction=p.hp/stats().maxHp;
        bag[key]=amount;
        if (key==="bud") p.hp=Math.max(1,Math.round(fraction*stats().maxHp));
        return true;
      },
      warp(zone) { return warpToZone(zone,true); },
      encounter(id,action) {
        const m=mobs.find(mob=>mob.site.id===id);
        if (!m) return false;
        if (action==="reset") {
          state.shots=state.shots.filter(q=>q.from!==id);
          state.drops=state.drops.filter(d=>d.source!==id);
          clearSpells();cooldowns[id]=0;m.remaining=m.site.charges||1; m.dead=false; resetMob(m);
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
        else if (action==="defeat") { m.hp=0; kill(m); }
        else return false;
        return true;
      }
    } : null;
    return {state,gm,harbor,stats,preview,weapons,applyBalance,ownsWeapon,switchWeapon,opened,save,resetSave,warpToZone,roll,drive,begin,cast,aimVector,equip,unequip,
      pool,canCast,counts,orbSlots,missingOrbs,target,step,news,canTravel,canDrive,available,currentHunt,objective,reward,gainLabel,tagGain,zone};
  }
  return {create};
})();
