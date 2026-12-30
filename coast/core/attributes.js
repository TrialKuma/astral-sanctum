"use strict";

// Cache only the currently equipped sheet. Rebind before recalculating health
// or cooldowns when a live import changes the weapon or the formula table.
function createCoastAttributes({session,state,regionAt,incapacitated,ownsWeapon,dist,save}){
  const {eventPerks}=state;
  function invalidate(){cacheKey=null;}
  function switchWeapon(id){
    if(incapacitated())return false;
    const {campaign,rules}=session;
    const p=state.player;
    if(campaign)return id===campaign.primary;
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
    const {weapons,campaign}=session;
    const w=weapons[state.weapon];
    if(campaign?.ric&&state.weapon==="blade"&&state.player?.hasteTime>0&&!state.player.domain){
      return {...w,tags:[...w.tags,"light"],elements:["light"]};
    }
    if(!state.player?.domain)return w;
    // The temporary revolver inherits blade investments, never a forge or save slot.
    return {...w,name:"折跃左轮",range:7.2,type:"pierce",tags:["basic","pierce","dark"],
      elements:["dark"],windup:.14,hitStop:0,boltSpeed:40,trick:true};
  }
  // The field lives on the ground. The gun exists only while Ric is in
  // that field, even when the centre was cast at a distant target.
  function syncDomain(){
    const {rules}=session;
    const p=state.player;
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
    const p=state.player;
    const key=[p&&regionAt(p)?.fieldLaw?.(p,state),state.weapon,!!p?.domain,p?.hasteTime>0,p?.haste,p?.intuitionTime>0,p?.soulEmpowerUntil>state.time,p?.mindAmpTime>0?p.mindAmpStacks:0,state.frenzyUntil>state.time,eventPerks.orbRate,eventPerks.breakDamage,eventPerks.weakDamage,eventPerks.superCrit,state.worldTier,state.stage,...Object.values(state.bag)].join("/");
    if(key!==cacheKey){
      cached=coastSheet(session.profile,state,activeWeapon(),session.rules,session.runtime);cacheKey=key;
    }
    return cached;
  }
  function applyBalance(patch){
    const {balance,profile,weapons,rules}=session;
    const p=state.player;
    const before=stats(),previous=rules;
    session.rules=balance.live;
    Object.assign(profile,patch);
    Object.assign(weapons,balance.weapons());
    invalidate();
    const after=stats();
    if(before.maxHp!==after.maxHp)p.hp=Math.min(after.maxHp,Math.max(1,p.hp/before.maxHp*after.maxHp));
    if(p.shotCd&&!p.swing?.pending)p.shotCd=Math.min(p.shotCd,after.attackInterval);
    p.rollCd=Math.min(p.rollCd,after.rollCooldown);
    return previous;
  }
  function preview(action,options){return session.rift.resolveDamage(stats(),action,options);}
  function movementSpeed(){return stats().moveSpeed;}
  return {switchWeapon,syncDomain,stats,invalidate,applyBalance,preview,movementSpeed};
}
