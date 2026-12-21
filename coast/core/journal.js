"use strict";

// Each write receives the owner's campaign and the matching learned-skill
// snapshot. A trial is allowed to read editor presets but cannot write a save.
const CoastJournal=(()=>{
  // Old journals saved a fraction for every flying shard. Settle those
  // together first, then credit at least the new value of recorded clears.
  // A linked bag already includes other areas, so never add its total twice.
  function migrateGrowth(saved,CoastTuning,Coast){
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

  const key=campaign=>campaign?campaign.storage+"save":"astral-coast-campaign-v5";
  function open(platform,atlas,trial,world=Coast){
    const {store,location}=platform;
    let abandoned=false,linked=false;
    const lateCards=new Map();
    function queueCard(owner,id,record){
      if(!trial&&!abandoned)lateCards.set(id,{owner,record});
    }
    function read(name){
      try{return JSON.parse(store.getItem(name)||"{}")||{};}
      catch{return {};}
    }
    function resume(campaign,day,tuning){
      const saved=atlas?atlas.resume(campaign,read,day,platform):read(key(campaign));
      // Newer linked journals contribute only the same hero's portable data.
      // Daily charges, story flags, beacons, camp and pending drops stay on their map.
      linked=!!(campaign&&(campaign.crossing||saved.linked));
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
      if(campaign&&!saved.wholeGrowth&&saved.version>=9)migrateGrowth(saved,tuning,world);
      return saved;
    }
    function write(campaign,payload,shared){
      if(trial||abandoned)return false;
      try{
        if(shared){
          atlas.write(campaign,key(campaign),payload,{...shared,lateCards},platform);
          lateCards.clear();
        }
        else store.setItem(key(campaign),JSON.stringify(payload));
        return true;
      }catch{return false;}
    }
    function commit({campaign,career},state,camp,partyLedger,crossing,sharedOptions){
      if(trial||abandoned)return false;
      const {mobs,defeated,cooldowns,bag,worldEvents,eventPerks,heroBags}=state;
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
        savedAt:platform.now(),worldSave:atlas?1:undefined,story:state.story,
        camp,weapon:state.weapon,orbs:state.orbs,prismSources:state.prismSources,suppressed:state.suppressed,firstBreak:state.firstBreak,
        wholeGrowth:campaign?true:undefined,pending:state.drops.filter(d=>!d.kind&&d.qty>0).map(({source,qty,loot})=>({source,qty,loot})),
        worldEvents,eventPerks,heroBags:partyLedger?heroBags:undefined,
        worldTier:state.worldTier,bestHit:state.bestHit};
      return write(campaign,heroPayload,partyLedger?{heroBags,worldEvents,eventPerks,...sharedOptions}:null);
    }

    function reset(campaign,scope){
      if(trial||abandoned||!["hero","world"].includes(scope))return false;
      const all=scope==="world",keys=campaign?campaign.saveKeys(all):[key(campaign)];
      abandoned=true;
      try{
        for(const k of keys)store.removeItem(k);
      }catch{
        abandoned=false;
        return false;
      }
      if(campaign&&location?.href){
        const url=new URL(location.href);
        for(const param of ["visit","region","hero","travel","gm"])url.searchParams.delete(param);
        if(!all){
          url.searchParams.set("hero",campaign.hero);
          if(campaign.haart)url.searchParams.set("region","plorant");
        }
        url.hash="";
        location.replace(url.href);
      }else location?.reload?.();
      return true;
    }
    return {resume,commit,reset,queueCard,forHero:campaign=>read(key(campaign)),
      abandon(){abandoned=true;},get writable(){return !trial&&!abandoned;}};
  }
  return {open};
})();
