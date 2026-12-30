"use strict";

// Keep image discovery ahead of the model requests. The local file build
// and the streamed build have different progress sources and share one veil.
function createCoastOpening(platform){
  const by=id=>document.getElementById(id);
  const canvas=by("terrain"),loading=by("loading"),stage=by("app");
  const track=by("loading-track"),place=by("loading-place"),step=by("loading-step");
  const number=by("loading-percent"),retry=by("loading-retry"),passage=by("passage-wait");
  const stageKey="astral-coast-aspect",catalog=globalThis.CoastDelivery?.catalog;
  const params=new URLSearchParams(platform.location.search);
  let view,loadFailed=false,presented=false,percent=0;
  loading.hidden=false;stage.inert=true;
  function layout(wide){
    stage.classList.toggle("wide",wide);
    by("portrait").setAttribute("aria-pressed",String(!wide));
    by("orientation").setAttribute("aria-pressed",String(wide));
    view?.resize();
  }
  let remembered=false;
  try{remembered=platform.store.getItem(stageKey)==="wide";}catch{}
  // On phones follow the actual viewport. Keep the manually selected
  // desktop framing in storage for when the window is large again.
  const fit=window.matchMedia?.("(pointer:coarse), (max-width:600px)");
  const landscape=window.matchMedia?.("(orientation:landscape)");
  const reframe=()=>layout(fit?.matches?landscape.matches:remembered);
  fit?.addEventListener?.("change",reframe);
  landscape?.addEventListener?.("change",reframe);
  reframe();
  function orient(wide){
    if(fit?.matches)return;
    remembered=wide;layout(wide);
    try{platform.store.setItem(stageKey,wide?"wide":"tall");}catch{}
  }
  function preload(href){
    const link=document.createElement("link");
    link.rel="preload";link.as="image";link.fetchPriority="high";link.href=href;
    document.head.append(link);
  }
  const heroSheets=Grande.haart?["collection/haart-gear","collection/haart-skills"]:["grande-gear","grande-abilities"];
  const sheets=matchMedia("(max-resolution:2dppx)").matches?catalog?.hud:catalog?.dense;
  for(const file of [...heroSheets,"ui/orb-faces","ui/orb-trail"]){
    preload(sheets?.[file]||"./coast/assets/"+file+".webp");
  }
  document.body.classList.add("autumn");
  const requested=params.get("detail");
  const desktop=matchMedia("(pointer: fine)").matches && navigator.hardwareConcurrency>=8 && (navigator.deviceMemory||8)>=8;
  let preferred;
  try{
    const key="astral-coast-detail";
    if(["full","light"].includes(requested)&&!Grande.run&&!Grande.kit)platform.store.setItem(key,requested);
    preferred=platform.store.getItem(key);
  }catch{}
  const detail=[requested,preferred].find(q=>q==="full"||q==="light")||(desktop?"full":"light");
  function preloadPortrait(game){
    if(!catalog?.faces)return;
    const opening=Prologue.next(game);
    if(!opening?.lines?.length||opening.settlement)return;
    const {atlas,cell}=Prologue.readLine(opening,0,game.hero);
    const href=catalog.faces[atlas]?.[cell];
    if(href)preload(href);
  }
  function progress(value,label){
    if(loadFailed||presented)return;
    if(step.textContent!==label)step.textContent=label;
    // A late packet can increase the denominator, and a retry can reset a
    // byte cursor. Neither should undo work already shown to the player.
    if(value<=percent)return;
    percent=value;
    number.textContent=String(value);
    track.setAttribute("aria-valuenow",String(value));
    track.style.setProperty("--voyage",value+"%");
  }
  function begin(zoneName,islands){
    loading.dataset.phase="loading";
    place.textContent=zoneName;place.hidden=false;
    let terrain=false,assembled=false,fraction=0,reconnecting=false;
    // Game code 10, terrain 10, transfers 48, assembly 12. The view and
    // nearby objects take the next 16. Only an actual frame earns the rest.
    function update(){
      const label=reconnecting?"正在重新连接…":fraction<1?"正在载入资源…":
        assembled&&!terrain?"正在生成地形…":"正在准备场景…";
      progress(10+(terrain?10:0)+Math.floor(fraction*48)+(assembled?12:0),label);
    }
    function transfer(ratio,retry){
      if(assembled||!Number.isFinite(ratio))return;
      fraction=Math.max(fraction,Math.min(1,ratio));
      reconnecting=retry;
      update();
    }
    if(catalog)CoastDelivery.onTransfer=(bytes,total,retry)=>transfer(bytes/total,retry);
    else if(typeof CoastPacket==="function"){
      // The development server reports separate percentages, not byte counts.
      const packets={};
      CoastPacket.progress=(key,value)=>{
        if(/^(?:Ric(?:Field)?|Navigator|PlorantHaart(?:Light|Full))GLB$/.test(key))packets.hero=value;
        else if(islands&&(key==="CoastGLB"||key==="HarborGLB"))packets[key]=value;
        else return;
        transfer(((packets.hero||0)+(packets.CoastGLB||0)+(packets.HarborGLB||0))/(islands?300:100));
      };
    }
    update();
    return {
      terrain(data){terrain=true;update();return data;},
      assembled(){assembled=true;fraction=1;reconnecting=false;update();}
    };
  }
  async function load(game,hud){
    // The web export keeps its first-paint styles independent of the game.
    // A missing game sheet must not dismiss the cover onto an unusable HUD.
    if(by("grande-style")?.sheet===null)throw Object.assign(new Error("Missing game stylesheet"),{transferFailed:true});
    const {campaign,world}=game.catalogue;
    preloadPortrait(game);
    const visit=params.get("visit"),northLookout=game.visitPreview(visit);
    hud.updateRegion();
    const zoneName=world.byId.get(game.zone()).name;
    const guild=guildModels(window.RiftFileThree,detail),inland=game.zone()==="guild";
    const arrival=globalThis.GrandeWorld?GrandeWorld.get(game.zone()):campaign.region;
    const milestones=begin(zoneName,!inland&&!arrival);
    const meridian=globalThis.createGuildMeridian?.(window.RiftFileThree,guild,detail);
    const library={guild,arrival,meridian,autumn:true,detail};
    const landscape=Promise.resolve(prepareScenery(platform)).then(milestones.terrain);
    const assets=Promise.all([loadCoastLibrary(true,true,detail,inland||!!arrival),
      arrival?.prepare?.(window.RiftFileThree,detail,game),
      meridian?.preload(game.state.player),
      inland?globalThis.GrandePrismLamp?.prepare():null,
      inland?guild.prepare(GrandeCity.modelsNear(game.state.player.x-campaign.guildX,game.state.player.z,visit?69:22,visit?100:34)):null
    ]).then(([models])=>{
      Object.defineProperties(library,Object.getOwnPropertyDescriptors(models));
      milestones.assembled();
    });
    // Use the real loadout, under the loading screen. The first swipe or
    // closing the prologue must not create the entire combat HUD at once.
    hud.mountCards();
    // Build and link the landscape while the actor is still in flight.
    [view]=await Promise.all([makeCoastView(canvas,by("tags"),by("numbers"),
      library,landscape,assets,game.state.player),assets]);
    progress(88,"正在准备场景…");
    if(northLookout)view.orbit(-98*Math.PI/180-view.yaw,game.state.player);
    if(visit?.startsWith("reach-")&&campaign.run&&campaign.kit){
      const site=world.reaches?.byId.get(visit.slice(6));
      if(site)view.orbit(site.rot-view.yaw,game.state.player);
    }
    const opening=view.opening(game);
    const shore=makeShoreHUD(view);
    const minimap=makeMinimap(by("mini-map"),view);
    minimap.draw(game,platform.time(),shore.field(game));
    await opening;
    progress(96,"正在绘制场景…");
    performance.mark("grande-assets-ready");
    return {view,shore,minimap};
  }
  function stopProgress(){
    if(globalThis.CoastDelivery)CoastDelivery.onTransfer=null;
    if(typeof CoastPacket==="function")CoastPacket.progress=null;
  }
  function failed(error){
    loadFailed=true;
    console.error(error);
    loading.hidden=false;
    loading.dataset.phase="failed";
    step.textContent=error?.transferFailed?"网络连接中断。":"场景载入失败，请检查网络和 WebGL 2 支持。";
    retry.hidden=false;
    retry.onclick=()=>platform.location.reload();
    retry.focus({preventScroll:true});
  }
  function hide(){
    loading.hidden=true;
    stage.inert=false;
    // A hidden picture still downloads a different source on rotation.
    // Release it after the fade without delaying input or the first frame.
    const cover=loading.querySelector?.("picture");
    if(cover)platform.wait(320).then(()=>cover.remove());
  }
  function waiting(text){
    if(loadFailed)return;
    if(!presented&&!loading.hidden){progress(96,text);return;}
    // Called for every blocked frame. Preserve the current scene during
    // short crossings and never replay the initial voyage illustration.
    if(passage.textContent!==text)passage.textContent=text;
    if(passage.hidden)passage.hidden=false;
  }
  function present(){
    if(!passage.hidden)passage.hidden=true;
    if(presented||loadFailed)return;
    if(!loading.hidden){
      progress(100,"载入完成");
      loading.dataset.phase="ready";
      hide();
      performance.mark("grande-first-frame");
    }
    presented=true;
    globalThis.CoastDelivery?.firstFrame();
  }
  return {detail,orient,load,failed,stopProgress,present,hide,waiting};
}
