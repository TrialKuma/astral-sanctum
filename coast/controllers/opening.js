"use strict";

// Keep image discovery ahead of the model requests. The local file build
// and the streamed build have different progress sources and share one veil.
function createCoastOpening(platform){
  const by=id=>document.getElementById(id);
  const canvas=by("terrain"),loading=by("loading"),stage=by("app");
  const stageKey="astral-coast-aspect",catalog=globalThis.CoastDelivery?.catalog;
  const params=new URLSearchParams(platform.location.search);
  let view,loadFailed=false;
  function layout(wide){
    stage.classList.toggle("wide",wide);
    by("portrait").setAttribute("aria-pressed",String(!wide));
    by("orientation").setAttribute("aria-pressed",String(wide));
    view?.resize();
  }
  let remembered=false;
  try{remembered=platform.store.getItem(stageKey)==="wide";}catch{}
  layout(remembered);
  function orient(wide){
    layout(wide);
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
  function track(zoneName){
    const started=platform.time();
    loading.textContent="正在载入角色与"+zoneName+"地形…";
    if(globalThis.CoastDelivery?.catalog)CoastDelivery.onTransfer=(bytes,total,retrying)=>{
      if(platform.time()-started<1800)return;
      const percent=Math.min(99,Math.floor(bytes*100/total));
      const text=(retrying?"正在重连":"正在载入"+zoneName)+" · "+percent+"%";
      if(loading.textContent!==text)loading.textContent=text;
    };
    else if(typeof CoastPacket==="function")CoastPacket.progress=(key,percent)=>{
      if(platform.time()-started<1800||!/^(?:Ric(?:Field)?|Navigator|PlorantHaart(?:Light|Full))GLB$/.test(key))return;
      loading.textContent=percent===100?"正在载入"+zoneName+"地形…":"正在载入角色模型 · "+percent+"%";
    };
  }
  async function load(game,hud){
    const {campaign,world}=game.catalogue;
    preloadPortrait(game);
    const visit=params.get("visit"),northLookout=game.visitPreview(visit);
    hud.updateRegion();
    const zoneName=world.byId.get(game.zone()).name;
    track(zoneName);
    const guild=guildModels(window.RiftFileThree,detail),inland=game.zone()==="guild";
    const arrival=globalThis.GrandeWorld?GrandeWorld.get(game.zone()):campaign.region;
    const meridian=globalThis.createGuildMeridian?.(window.RiftFileThree,guild,detail);
    const library={guild,arrival,meridian,autumn:true,detail};
    const landscape=prepareScenery(platform);
    const assets=Promise.all([loadCoastLibrary(true,true,detail,inland||!!arrival),
      arrival?.prepare?.(window.RiftFileThree,detail,game),
      meridian?.preload(game.state.player),
      inland?globalThis.GrandePrismLamp?.prepare():null,
      inland?guild.prepare(GrandeCity.modelsNear(game.state.player.x-campaign.guildX,game.state.player.z,visit?69:22,visit?100:34)):null
    ]).then(([models])=>{
      Object.defineProperties(library,Object.getOwnPropertyDescriptors(models));
      // A renderer error may have already replaced the veil with a retry button.
      if(!loadFailed)loading.textContent="正在绘制"+zoneName+"…";
    });
    // Use the real loadout, under the loading screen. The first swipe or
    // closing the prologue must not create the entire combat HUD at once.
    hud.mountCards();
    // Build and link the landscape while the actor is still in flight.
    [view]=await Promise.all([makeCoastView(canvas,by("tags"),by("numbers"),
      library,landscape,assets,game.state.player),assets]);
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
    const retry=document.createElement("button");
    loading.hidden=false;
    loading.textContent=error.transferFailed?"网络连接中断。":"场景载入失败，请检查网络和 WebGL 2 支持。";
    retry.type="button";retry.textContent="重新载入";
    retry.onclick=()=>platform.location.reload();loading.append(retry);
  }
  function present(){
    if(!loading.hidden){
      loading.hidden=true;
      performance.mark("grande-first-frame");
    }
    globalThis.CoastDelivery?.firstFrame();
  }
  return {detail,orient,load,failed,stopProgress,present,
    hide(){loading.hidden=true;},
    waiting(text){loading.hidden=false;loading.textContent=text;}
  };
}
