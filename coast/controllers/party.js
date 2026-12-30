"use strict";

// Model preloads may finish in any order. Only a request from the current
// run and the still-visible picker (or field) may change the active hero.
function createCoastPartyControls({session,view,canSwitch,heroChanged}){
  const {current}=session;
  const by=id=>document.getElementById(id);
  const buildView=by("build-view");
  let resume;
  const heroView=by("hero-view"),heroOptions=by("hero-options");
  const heroNote=by("hero-switch-note"),heroFree=by("hero-freeplay"),heroFreeOptions=by("hero-free-options");
  function chooseHero(){
    if(heroView.open)return;
    const game=current();
    heroOptions.replaceChildren();
    heroFreeOptions?.replaceChildren();
    const isTrial=!!game.gm;
    let hasLocked=false;
    heroNote.hidden=true;
    for(const {id,name,portrait} of game.catalogue.campaign.roster){
      const button=document.createElement("button"),active=id===game.hero;
      const check=game.switchHeroCheck(id);
      button.type="button";button.dataset.pickHero=id;
      button.disabled=active||!!check.locked;
      if(!active&&!check.ok)hasLocked=true;
      const tag=active?"已出战":check.ok?"切换 ›":check.reason;
      button.innerHTML=`<img src="${portrait}" alt=""><div><strong>${name}</strong>${!active&&!check.ok?`<small>${tag}</small>`:""}</div>`+
        `<span>${active?"已出战":check.ok?"›":"🔒"}</span>`;
      button.onclick=()=>selectHero(id,false,button);
      heroOptions.append(button);
      if(!active&&heroFreeOptions){
        const freeBtn=document.createElement("button");
        freeBtn.type="button";
        freeBtn.textContent="直开试玩 · "+name;
        freeBtn.onclick=()=>selectHero(id,true,freeBtn);
        heroFreeOptions.append(freeBtn);
      }
    }
    if(heroFree)heroFree.hidden=isTrial||!hasLocked;
    cancelSwitch();
    resume??=session.pause();
    heroView.showModal();
  }
  by("hero-back").onclick=()=>heroView.close();
  heroView.addEventListener("click",e=>{
    if(e.target!==heroView)return;
    const r=heroView.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)heroView.close();
  });
  heroView.addEventListener("close",()=>{
    if(heroView.open)return;
    if(switching?.fromPicker)cancelSwitch();
    resume?.();resume=null;
  });

  const partyBar=by("field-party"),readyModels=new Map([[current().hero,view.runner]]);
  let lastParty="",switching=null,reserve=Promise.resolve();
  const prepareHero=async id=>{
    if(readyModels.has(id))return readyModels.get(id);
    const model=await view.loadRunner(id);
    readyModels.set(id,model);
    return model;
  };
  function renderParty(){
    const game=current();
    if(game.state.leavingChapter)return;
    const members=game.catalogue.campaign.roster.filter(r=>game.switchHeroCheck(r.id).ok);
    const key=members.map(r=>r.id).join(",");
    if(key===lastParty)return;
    lastParty=key;
    partyBar.hidden=!members.length;
    partyBar.replaceChildren(...members.map(({id,portrait,name})=>{
      const button=document.createElement("button");
      button.type="button";button.title="切换至"+name;button.dataset.hero=id;
      button.setAttribute("aria-label",button.title);
      const img=new Image();img.src=portrait;img.alt="";
      button.append(img);
      button.onclick=()=>selectHero(id,false,button);
      const delivery=globalThis.CoastDelivery;
      const warm=()=>prepareHero(id).then(async model=>{
        while(delivery?.backgroundWait)await delivery.backgroundWait;
        if(button.isConnected&&model!==view.runner)return view.prepareRunner?.(model);
      }).catch(()=>{}); // A tap retries a failed preload.
      // Automatic downloads take turns. Explicit selection can always start
      // the requested runner immediately or reuse its in-flight promise.
      // A slow first frame can be shader work on a local copy. Honour actual
      // connection hints there, and the delivery policy on the deployed page.
      reserve=reserve.then(async()=>{
        await delivery?.painted;
        while(delivery?.backgroundWait)await delivery.backgroundWait;
        if(!button.isConnected)return;
        const browser=globalThis.CoastPlatform?.browser,link=browser?.assets?.connection?.();
        const local=browser?.location?.protocol==="file:"||
          ["localhost","127.0.0.1","[::1]"].includes(browser?.location?.hostname);
        if(link?.saveData||["slow-2g","2g","3g"].includes(link?.effectiveType))return;
        if(!local&&(delivery?.catalog&&delivery.slow||link?.downlink>0&&link.downlink<4||link?.rtt>350))return;
        await warm();
      }).catch(()=>{});
      button.addEventListener("pointerdown",warm,{once:true});
      return button;
    }));
  }
  function cancelSwitch(){
    if(!switching)return;
    switching.button.removeAttribute("aria-busy");
    switching=null;
  }
  function switchAvailable(request){
    return request.active===current()&&request.button.isConnected&&!request.active.state.travel&&
      !session.atlas&&!session.gmOpen&&canSwitch()&&request.fromPicker===heroView.open&&
      (request.fromPicker||!buildView.open);
  }
  async function selectHero(id,freePlay,button){
    // Downloads stay warm. A second tap on the same hero cancels the swap.
    const cancel=switching?.button===button;
    cancelSwitch();
    if(cancel)return;
    const request={active:current(),fromPicker:heroView.open,button};
    if(!switchAvailable(request))return;
    switching=request;
    button.setAttribute("aria-busy","true");
    try{
      const model=readyModels.get(id)??await prepareHero(id);
      if(switching!==request||!switchAvailable(request))return;
      // Don't commit a save or swap the controls while the first lit frame
      // would still block in the driver's shader linker. A second tap can
      // cancel here just as it can during a network request.
      const linking=view.prepareRunner?.(model,true,()=>!request.fromPicker&&switching===request&&switchAvailable(request));
      if(linking){
        await linking;
        if(switching!==request||!switchAvailable(request))return;
      }
      const result=session.switchHero(id,freePlay);
      if(!result.ok){
        if(heroView.open){heroNote.textContent=result.reason;heroNote.hidden=false;}
        return;
      }
      if(heroView.open)heroView.close();
      if(buildView.open)buildView.close();
      view.switchRunner(model);
      heroChanged();
      renderParty();
    }catch(error){
      if(switching!==request||request.active!==current())return;
      console.error(error);
      request.active.news("切换角色失败，请重试");
    }finally{
      if(switching===request)cancelSwitch();
    }
  }
  function changeGame(changed){
    cancelSwitch();
    // A parked game has already displayed its runner at least once.
    if(changed)view.switchRunner(readyModels.get(current().hero));
    renderParty();
  }
  return {chooseHero,render:renderParty,cancel:cancelSwitch,changeGame,
    get open(){return heroView.open;},
    get switching(){return !!switching;},
    sync(){if(switching&&!switchAvailable(switching))cancelSwitch();}
  };
}
