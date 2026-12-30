"use strict";

// The campaign owns the journal and URL. A GM run and a disposable F3
// preview can each have a different hero, inventory and clock.
function createCoastSession({ordinaryGame,clearInput,changeGame,renderMap,selectedZone,restoreZone,redraw}){
  const platform=CoastPlatform.browser;
  const campaignStorage=()=>ordinaryGame.catalogue.campaign.storage;
  let game=ordinaryGame,trialGame=null,ordinaryAtlas=null,atlas=false,gmUI;
  ordinaryGame.activate();
  let initialProfile=game.catalogue.tuning.load();
  const current=()=>game;
  function bindPage(page){
    // A discarded journal must never be written back by another tab or by Back.
    function restoreJournal(){
      ordinaryGame.abandonSave();
      platform.location.reload();
    }
    page.addEventListener("pagehide",save);
    page.addEventListener("pageshow",e=>{if(e.persisted)restoreJournal();});
    page.addEventListener("storage",e=>{
      if(e.key===campaignStorage()+"save"&&e.newValue===null)restoreJournal();
    });
  }
  function save(){
    if(game===ordinaryGame)return ordinaryGame.save();
  }
  function reload(level){
    save();
    const url=new URL(platform.location.href);
    url.searchParams.set("detail",level);
    url.searchParams.delete("visit");
    if(game.gm)url.hash="trial";
    platform.location.assign(url);
  }
  function rememberTrial(active){
    const sessionKey=campaignStorage()+"gm-active";
    try{
      if(active)platform.temporary.setItem(sessionKey,"1");
      else platform.temporary.removeItem(sessionKey);
    }catch{}
  }
  // A close event may arrive after another dialog has opened, or even
  // after a different game has taken over the screen. Only the last release
  // in this run can restore its clock, including a manually running GM clock.
  const pauses=new Set();
  let resumeRunning=false;
  function setRunning(value){
    resumeRunning=value;
    game.setRunning(!pauses.size&&value);
  }
  function pause(){
    clearInput();
    if(!pauses.size)resumeRunning=game.state.running;
    const release=()=>{
      if(pauses.delete(release)&&!pauses.size)game.setRunning(resumeRunning);
    };
    pauses.add(release);
    game.setRunning(false);
    return release;
  }
  function setBuilding(open){
    if(open)clearInput();
    game.setBuilding(open);
    setRunning(!open&&!atlas&&!gmUI?.isOpen);
  }
  function setMode(openAtlas,local=true){
    clearInput();
    atlas=openAtlas;
    setRunning(!atlas&&!game.state.building&&!gmUI?.isOpen);
    if(atlas)game.setAtlas(local);
    renderMap(atlas,local);
  }
  function switchGame(next,showAtlas=false,local=true){
    clearInput();
    pauses.clear();
    game.setRunning(false);
    if(game.state.building)game.setBuilding(false);
    const changed=next.hero!==game.hero;
    game=next;
    game.activate();
    if(changed)heroChanged();
    changeGame(game,changed);
    setMode(showAtlas,local);
  }
  function heroChanged(){
    gmUI?.dispose();
    gmUI=null;
    initialProfile=game.catalogue.tuning.load();
  }
  function switchHero(id,freePlay){
    const result=game.requestSwitchHero(id,{freePlay});
    if(!result.ok)return result;
    heroChanged();
    if(game===ordinaryGame){
      const url=new URL(platform.location.href);
      for(const key of ["visit","region","travel"])url.searchParams.delete(key);
      url.searchParams.set("hero",id);
      try{platform.replaceURL(url);}catch{}
    }
    return result;
  }
  function parkCampaign(){
    if(game.state.time>0)save();
    ordinaryAtlas=atlas?{zone:selectedZone(),local:game.state.localAtlas}:null;
  }
  function ensureGM(){
    gmUI??=createCoastGM({current,resume:resumeTrial,leave:leaveTrial,restart:restartTrial,
      invalidate:()=>redraw(true)});
  }
  function openGM(){
    const fresh=!game.gm;
    if(fresh){
      parkCampaign();
      trialGame??=Expedition.create({hero:game.hero,trialProfile:initialProfile});
      switchGame(trialGame,false);
    }else if(atlas)setMode(false);
    clearInput();
    setRunning(false);
    rememberTrial(true);
    ensureGM();
    gmUI.open(initialProfile,fresh?{startTab:"profile",resetTarget:true}:undefined);
  }
  function resumeTrial(){
    if(gmUI.applyPending?.()===false)return false;
    gmUI.close();
    setMode(false);
    redraw();
  }
  function leaveTrial(){
    gmUI.close();
    rememberTrial(false);
    switchGame(ordinaryGame,!!ordinaryAtlas,ordinaryAtlas?.local);
    if(ordinaryAtlas)restoreZone(ordinaryAtlas.zone);
  }
  function restartTrial(profile=initialProfile){
    ensureGM();
    initialProfile=game.catalogue.tuning.validate(profile);
    const stored=game.catalogue.tuning.save(initialProfile);
    trialGame=Expedition.create({hero:game.hero,trialProfile:initialProfile});
    gmUI.close();
    rememberTrial(true);
    switchGame(trialGame,false);
    setRunning(false);
    gmUI.open(initialProfile,{startTab:"inspect",resetForm:true,resetTarget:true,
      message:stored?"已应用并保存开局配置。试跑暂停在第 0 秒。":"已应用本次配置。浏览器未能保存模板，可导出 JSON 留存。"});
  }
  function practice(options){
    const source=game;
    // Build from the editor's hero before a parked trial can change the
    // visible catalogue. The trial itself stays available after this preview.
    if(source===ordinaryGame)parkCampaign();
    const scratch=Expedition.create({hero:source.hero,trialProfile:game.catalogue.tuning.defaults(),
      previewState:source.state,emptyBag:options.empty});
    gmUI?.close();
    rememberTrial(true);
    switchGame(scratch,false);
    if(options.fromFormula)game.gm.tryFormula(options);
    else if(options.weapon)game.gm.tryBasic(options.id,options.weapon,options.broken,options.active);
    else game.gm.tryFormula({...options,weapon:source.state.weapon,critical:"normal"});
  }
  function applyBalance(patch,fromTables=false){
    // Table imports apply to the whole world. Manual profile edits are hero-specific.
    for(const run of new Set([ordinaryGame,trialGame,game])){
      if(run&&(fromTables||run.hero===game.hero))run.applyBalance(patch,fromTables);
    }
    if(!fromTables&&!Object.keys(patch).length)return true;
    gmUI?.syncBase(patch,initialProfile);
    Object.assign(initialProfile,patch);
    return fromTables||game.catalogue.tuning.save(initialProfile);
  }
  function start(openEditor){
    let restoreTrial=false;
    try{restoreTrial=platform.temporary.getItem(campaignStorage()+"gm-active")==="1";}catch{}
    setMode(false);
    // Character links carry the chosen mode, never another hero's GM bag.
    const hash=platform.location.hash;
    if(hash==="#trial"){openGM();resumeTrial();}
    else if(hash==="#play")rememberTrial(false);
    else if(hash==="#gm")openGM();
    else if(hash==="#tune"||hash==="#formula")openEditor(hash==="#formula"?"formula":undefined);
    else{
      if(restoreTrial)openGM();
      return;
    }
    try{platform.replaceURL(platform.location.href.split("#")[0]);}catch{}
  }
  return {current,bindPage,switchHero,save,reload,pause,setBuilding,setMode,heroChanged,openGM,resumeTrial,restartTrial,
    practice,applyBalance,start,refreshGM(){if(gmUI?.isOpen)gmUI.refresh();},
    get atlas(){return atlas;},get gmOpen(){return !!gmUI?.isOpen;},
    get ordinary(){return game===ordinaryGame;}};
}
