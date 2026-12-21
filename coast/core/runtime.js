"use strict";

// A catalogue contains definitions and editor settings only. Health, decks,
// earned skills, AI and inventories belong to a single Expedition.
const CoastRuntime=(()=>{
  const browserCatalogues=new Map();
  // Classic UI scripts still look up the visible roster. Only an explicit
  // activation transfers that right. A parked game may keep simulating.
  let visibleOwner;
  function displayed(){
    const current=browserCatalogues.get(globalThis.Grande?.hero);
    if(current?.balance===CoastBalance)return current;
    return {campaign:globalThis.Grande,rift:globalThis.Rift,tuning:CoastTuning,
      balance:CoastBalance,world:Coast,get tables(){return globalThis.GrandeData;}};
  }
  function build(id,seed,platform,world,source){
    const campaign=makeCampaign(id,seed.run,seed.kit,false,platform,source);
    campaign.hot=seed.hot;
    const rift=makeRift(campaign,platform);
    const tuning=makeCoastTuning(campaign,rift,()=>balance,platform);
    const balance=makeCoastBalance(campaign,rift,tuning,platform,world);
    return {campaign,rift,tuning,balance,world,get tables(){return campaign.tables;}};
  }
  function snapshotWorld(){
    // CSV replaces complete table rows but patches authored spawn sites in
    // place. Copy just those records. Static routes and collision stay shared.
    const sites=Coast.sites.map(site=>({...site}));
    return {...Coast,sites,bySite:new Map(sites.map(site=>[site.id,site]))};
  }
  function open(platform,hero,trialProfile){
    const foreground=platform===CoastPlatform.browser;
    const owner={};
    const initial=displayed();
    const seed=foreground?initial.campaign:initial.campaign&&{run:"",kit:"",hot:initial.campaign.hot};
    const source=foreground?globalThis:{GrandeData:initial.tables,
      GrandeRegion:globalThis.GrandeWorld?undefined:initial.campaign?.region};
    const world=foreground?Coast:snapshotWorld();
    const cache=foreground?browserCatalogues:new Map();
    if(foreground&&seed)cache.set(seed.hero,initial);
    function resolve(id){
      if(!seed)return initial;
      if(!cache.has(id))cache.set(id,build(id,seed,platform,world,source));
      return cache.get(id);
    }
    const savedHero=!foreground&&seed&&globalThis.GrandeWorld?.currentHero(seed.run,seed.kit,platform);
    const fallback=foreground||!globalThis.GrandeWorld?seed?.hero:"knibbs";
    let runtime=resolve(hero||savedHero||fallback);
    const trial=trialProfile!==undefined;
    function present(){
      if(!foreground||visibleOwner!==owner||!runtime.campaign)return;
      globalThis.Grande=runtime.campaign;
      globalThis.Rift=runtime.rift;
      CoastTuning=runtime.tuning;
      CoastBalance=runtime.balance;
    }
    // Keep all per-hero references behind one session. Mechanics always see
    // the current roster; an in-flight cast can retain its original runtime.
    const session={
      world,platform,trial,random:platform.random,career:null,
      get runtime(){return runtime;},
      get campaign(){return runtime.campaign;},
      get rift(){return runtime.rift;},
      get tuning(){return runtime.tuning;},
      get balance(){return runtime.balance;},
      profile:trial?runtime.tuning.validate(trialProfile):runtime.tuning.defaults(),
      rules:runtime.balance.live,weapons:runtime.balance.weapons(),
      select(id,load){
        const next=resolve(id);
        const record=load(next.campaign);
        const profile=record.profile??(trial?next.tuning.load():next.tuning.defaults());
        runtime=next;
        session.profile=profile;
        session.rules=runtime.balance.live;
        session.weapons=runtime.balance.weapons();
        return record;
      },
      activate(){
        if(foreground)visibleOwner=owner;
        present();
      },
      present
    };
    return session;
  }
  // A CSV import changes shared definitions for the whole page. Preserve
  // catalogue identity so that a paused game and its callbacks see the edit.
  function refreshTables(next,{weapons,formulas,skills,monsters,hot}){
    const active=displayed();
    browserCatalogues.set(active.campaign.hero,active);
    globalThis.GrandeData=next;
    if(monsters)active.campaign.applyMonsters(Coast.sites);
    else if(formulas)Coast.sites.forEach(active.campaign.daily);
    let patch;
    for(const runtime of browserCatalogues.values()){
      runtime.campaign.hot=hot;
      if(weapons||formulas)runtime.campaign.refreshWeapons();
      if(skills)runtime.rift.tuning.reload();
      const changed=runtime.balance.reload({weapons,formulas,monsters});
      if(runtime===active)patch=changed;
    }
    return patch;
  }
  return {open,refreshTables};
})();
