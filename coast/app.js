"use strict";
(async () => {
  const by = id => document.getElementById(id);
  const canvas = by("terrain"), tags = by("tags");
  let game,view,detail;
  const stage=by("app"),stageKey="astral-coast-aspect";
  function layout(wide){
    stage.classList.toggle("wide",wide);
    by("portrait").setAttribute("aria-pressed",String(!wide));
    by("orientation").setAttribute("aria-pressed",String(wide));
    view?.resize();
  }
  let remembered=false;
  try{remembered=localStorage.getItem(stageKey)==="wide";}catch{}
  layout(remembered);
  const region=Grande.region;
  // The deck is first painted after the scene. Let the browser fetch the
  // selected hero's two HUD sheets before the large models occupy the link.
  for(const file of Grande.haart?["collection/haart-gear","collection/haart-skills"]:["grande-gear","grande-abilities"]){
    const link=document.createElement("link");
    link.rel="preload";link.as="image";link.fetchPriority="high";
    const catalog=globalThis.CoastDelivery?.catalog;
    const sheets=matchMedia("(max-resolution:2dppx)").matches?catalog?.hud:catalog?.dense;
    link.href=sheets?.[file]||"./coast/assets/"+file+".webp";
    document.head.append(link);
  }
  const sound=BattleSound.create(by("combat-audio"),{automatic:true});
  const music=CoastMusic.create(by("music-audio"),sound.context);
  let shownZone;
  function updateRegion(){
    const id=game.zone();
    if(id===shownZone)return;
    shownZone=id;
    const local=globalThis.GrandeWorld?GrandeWorld.get(id):region;
    const name=id==="guild"?"联合工会":Coast.byId.get(id).name;
    document.title=game.gm?"GM 调试台 · 格朗德":Grande.title+" · "+name+" | 格朗德";
    by("bestiary-link").href=Grande.pageLink("bestiary",Grande.hero,local||null)+"&detail="+detail;
    by("spell-link").href=Grande.pageLink("vfx");
  }
  const heroView=by("hero-view"),heroOptions=by("hero-options");
  const heroNote=by("hero-switch-note"),heroFree=by("hero-freeplay"),heroFreeOptions=by("hero-free-options");
  function chooseHero(){
    if(heroView.open)return;
    heroOptions.replaceChildren();
    heroFreeOptions?.replaceChildren();
    const isTrial=!!game.gm;
    let hasLocked=false;
    heroNote.hidden=true;
    for(const {id,name,portrait} of Grande.roster){
      const button=document.createElement("button"),active=id===Grande.hero;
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
    clearInput();
    heroView.showModal();
  }
  by("hero-back").onclick=()=>heroView.close();
  heroView.addEventListener("click",e=>{
    if(e.target!==heroView)return;
    const r=heroView.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)heroView.close();
  });
  try{
    document.body.classList.add("autumn");
    const requested=new URLSearchParams(location.search).get("detail");
    const desktop=matchMedia("(pointer: fine)").matches && navigator.hardwareConcurrency>=8 && (navigator.deviceMemory||8)>=8;
    let preferred;
    try{
      const key="astral-coast-detail";
      if(["full","light"].includes(requested)&&!Grande.run&&!Grande.kit)localStorage.setItem(key,requested);
      preferred=localStorage.getItem(key);
    }catch{}
    detail=[requested,preferred].find(q=>q==="full"||q==="light")||(desktop?"full":"light");
    game=Expedition.create();
    const faces=globalThis.CoastDelivery?.catalog?.faces;
    if(faces){
      const opening=Prologue.next(game);
      if(opening?.lines?.length&&!opening.settlement){
        const {atlas,cell}=Prologue.readLine(opening,0);
        const href=faces[atlas]?.[cell];
        if(href){
          const link=document.createElement("link");
          link.rel="preload";link.as="image";link.fetchPriority="high";link.href=href;
          document.head.append(link);
        }
      }
    }
    const visit=new URLSearchParams(location.search).get("visit");
    // A reproducible view along the curved bank, isolated from the main save.
    const northLookout=Grande.run&&Grande.kit&&region?.id==="north-ebisdo"&&visit==="curtain";
    if(northLookout){
      const x=region.x-39.4,z=region.z-116;
      if(Coast.walkable(x,z))Object.assign(game.state.player,{x,z,dirX:1,dirZ:0});
    }
    if(Grande.run&&Grande.kit&&game.state.court&&["meridian","meridian-wide","meridian-robe","meridian-book","meridian-duty"].includes(visit)){
      const {court,player}=game.state;
      const portrait=visit==="meridian-robe";
      // The walking entrance starts on the road, before the reveal.
      const startZ=portrait?27.8:visit==="meridian-wide"?30.5:38.8;
      if(visit==="meridian-duty"){
        Object.assign(player,{x:court.X+1,z:court.Z+7.2,dirX:.55,dirZ:-.835});
      }else if(visit==="meridian-book"){
        const yaw=-134*Math.PI/180;
        Object.assign(player,{x:court.X+15.18,z:court.Z+6.95,dirX:-Math.sin(yaw),dirZ:-Math.cos(yaw)});
      }else Object.assign(player,{x:court.X,z:court.Z+startZ,dirX:0,dirZ:portrait?1:-1});
      court.sync();
    }
    updateRegion();
    const zoneName=Coast.byId.get(game.zone()).name;
    const loading=by("loading"),started=performance.now();
    loading.textContent="正在载入角色与"+zoneName+"地形…";
    if(globalThis.CoastDelivery?.catalog)CoastDelivery.onTransfer=(bytes,total,retrying)=>{
      if(performance.now()-started<1800)return;
      const percent=Math.min(99,Math.floor(bytes*100/total));
      const text=(retrying?"正在重连":"正在载入"+zoneName)+" · "+percent+"%";
      if(loading.textContent!==text)loading.textContent=text;
    };
    else if(typeof CoastPacket==="function")CoastPacket.progress=(key,percent)=>{
      if(performance.now()-started<1800||!/^(?:Ric(?:Field)?|Navigator|PlorantHaart(?:Light|Full))GLB$/.test(key))return;
      loading.textContent=percent===100?"正在载入"+zoneName+"地形…":"正在载入角色模型 · "+percent+"%";
    };
    const guild=guildModels(window.RiftFileThree,detail),inland=game.zone()==="guild";
    // Location links use only the separate preview save, never a campaign slot.
    if(inland&&Grande.run&&Grande.kit&&visit){
      const named={tavern:Grande.plan.camp,gate:[159,114],mill:[-210,166],hall:[107,-81],
        market:[-67,18],workshop:[134,-10],inn:[322,77],room:[36,81],tower:[-64,-54]};
      const site=Coast.sites.find(m=>m.home==="guild"&&visit==="at-"+m.id);
      const entry=site?GrandeCity.approach(site):named[visit];
      if(Array.isArray(entry)&&Coast.walkable(Grande.guildX+entry[0],entry[1])){
        game.state.player.x=Grande.guildX+entry[0];game.state.player.z=entry[1];
      }
    }
    if(region&&Grande.run&&Grande.kit&&visit){
      const a=Coast.bySite.get(visit.replace(/^at-/,""))||Coast.waypoints.find(b=>b.id===visit);
      if(a)for(const [dx,dz] of [[2,6],[-2,6],[0,4],[0,0]]){
        const pt={x:a.x+dx,z:a.z+dz};
        if(Coast.walkable(pt.x,pt.z)&&Coast.clear(pt,a)){Object.assign(game.state.player,pt);break;}
      }
    }
    const arrival=globalThis.GrandeWorld?GrandeWorld.get(game.zone()):region;
    const meridian=globalThis.createGuildMeridian?.(window.RiftFileThree,guild,detail);
    const library={guild,arrival,meridian,autumn:true,detail};
    const landscape=prepareScenery();
    const assets=Promise.all([loadCoastLibrary(true,true,detail,inland||!!arrival),
      arrival?.prepare?.(window.RiftFileThree,detail,game),
      meridian?.preload(game.state.player),
      inland?guild.prepare(GrandeCity.modelsNear(game.state.player.x-Grande.guildX,game.state.player.z,visit?69:22,visit?100:34)):null
    ]).then(([models])=>{
      Object.defineProperties(library,Object.getOwnPropertyDescriptors(models));
      if(globalThis.CoastDelivery)CoastDelivery.onTransfer=null;
      if(typeof CoastPacket==="function")CoastPacket.progress=null;
      performance.mark("grande-assets-ready");
      by("loading").textContent="正在绘制"+zoneName+"…";
    });
    // Build and link the landscape while the actor is still in flight.
    [view]=await Promise.all([makeCoastView(canvas,tags,by("numbers"),
      library,landscape,assets,game.state.player),assets]);
    if(northLookout)view.orbit(-98*Math.PI/180-view.yaw,game.state.player);
    window.__COAST_GAME__ = game;
  } catch (error) {
    if(globalThis.CoastDelivery)CoastDelivery.onTransfer=null;
    if(typeof CoastPacket==="function")CoastPacket.progress=null;
    console.error(error);
    const veil=by("loading"),retry=document.createElement("button");
    veil.textContent=error.transferFailed?"网络连接中断。":"场景载入失败，请检查网络和 WebGL 2 支持。";
    retry.type="button";retry.textContent="重新载入";
    retry.onclick=()=>location.reload();veil.append(retry);
    return;
  }

  const shore=makeShoreHUD(view);
  const minimap=makeMinimap(by("mini-map"),view);
  const ordinaryGame = game;
  let s = game.state, p = s.player, trialGame = null, ordinaryAtlas = null, gmUI;
  let initialProfile = CoastTuning.load(), gmRedraw = false;
  let selected = Coast.district(p.x, p.z).id, atlas = false, stick = null, cardPointer = null, msgUntil = 0, bannerUntil = 0, uiAt = 0;
  const keys = new Set();
  const runCamera=by("run-camera");
  if(view.closeUp)runCamera.firstChild.textContent="切到远景 ";
  runCamera.hidden=false;
  function changeDistance(delta){
    if(gmUI?.isOpen)return;
    if(atlas)setMode(false);
    const near=view.zoomRun(delta);
    runCamera.firstChild.textContent=near?"切到远景 ":"切到近景 ";
    canvas.focus({preventScroll:true});
  }
  runCamera.onclick=()=>{settings.close();changeDistance(0);};
  canvas.addEventListener("wheel",e=>{
    if(gmUI?.isOpen||e.ctrlKey||!e.deltaY)return;
    e.preventDefault();
    if(atlas){chartZoom(Math.sign(-e.deltaY)*.24);return;}
    changeDistance(Math.max(-.32,Math.min(.32,e.deltaY*(e.deltaMode ? .05 : .002))));
  },{passive:false});
  const rollButton=by("roll"),basicButton=by("basic"),mapButton=by("show-map");
  let orbit=null,weaponArt="";
  // A mouse can grab the whole playfield with its secondary button. Touch
  // and primary drags still use the compass and its neighbouring area.
  // Each pointer owns its gesture until release, even if it crosses the HUD.
  const rightDrag=e=>e.pointerType==="mouse"&&e.button===2;
  function inLookArea(e,bounds){
    const x=e.clientX-bounds.left,y=e.clientY-bounds.top;
    const {width:w,height:h}=bounds;
    if(document.body.classList.contains("court-scope"))return y<h*.77||x>w*.48;
    if(w>h)return x>=w*.55&&y<h*.51;
    const compass=mapButton.getBoundingClientRect();
    return x>=Math.max(w*.47,w-compass.width*2.2)&&y<Math.min(h*.5,compass.bottom-bounds.top+compass.height*1.2);
  }
  function startOrbit(e,box){
    const secondary=rightDrag(e);
    if(orbit||(!s.running&&!atlas)||gmUI?.isOpen||fallen)return;
    if(e.button!==0&&(!secondary||atlas))return;
    if(secondary)e.preventDefault();
    orbit={id:e.pointerId,owner:e.currentTarget,secondary,x:e.clientX,y:e.clientY,turned:0,dragged:false,
      rate:Math.PI/Math.max(196,Math.min(440,.74*Math.min(box.width,box.height)))};
    orbit.owner.setPointerCapture(orbit.id);
  }
  function turn(e){
    const o=orbit;
    if(!o||o.id!==e.pointerId)return;
    // With another mouse button held, releasing the right button sends
    // pointermove instead of pointerup. Stop at that release as well.
    if(o.secondary&&e.type==="pointermove"&&!(e.buttons&2)){endOrbit();return;}
    const dx=e.clientX-o.x;
    if(!o.dragged){
      if(Math.hypot(dx,e.clientY-o.y)<7)return;
      o.dragged=true;
      if(!atlas)document.body.classList.add("turning");
    }
    if(atlas)return;
    const pixels=Math.sign(dx)*Math.max(0,Math.abs(dx)-6);
    if(o.turned===pixels)return;
    view.orbit((o.turned-pixels)*o.rate,p);
    o.turned=pixels;
    // A stationary second finger emits no move events as the camera turns.
    keyVector();
    if(s.aim&&!s.aim.cancel&&cardPointer?.gain)projectAim(cardPointer.gain);
  }
  function endOrbit(e){
    if(!orbit||e&&orbit.id!==e.pointerId)return;
    if(e?.type==="pointerup")turn(e);
    const {owner,id,dragged,secondary}=orbit;
    orbit=null;
    document.body.classList.remove("turning");
    if(owner.hasPointerCapture(id))owner.releasePointerCapture(id);
    // Chrome can suppress the synthetic click immediately following a swipe.
    if(e?.type==="pointerup"&&owner===mapButton&&!secondary&&!dragged)setMode(!atlas);
  }
  mapButton.addEventListener("pointerdown",e=>startOrbit(e,canvas.getBoundingClientRect()));
  for(const surface of [canvas,mapButton]){
    surface.addEventListener("contextmenu",e=>{
      if(e.button===2&&e.pointerType!=="touch"&&!atlas&&s.running&&!gmUI?.isOpen)e.preventDefault();
    });
    surface.addEventListener("pointermove",turn);
    for(const type of ["pointerup","pointercancel","lostpointercapture"])surface.addEventListener(type,endOrbit);
  }
  function clearInput() {
    endOrbit();
    keys.clear();
    if (stick && canvas.hasPointerCapture(stick.id)) canvas.releasePointerCapture(stick.id);
    cancelAim();
    closePeek();
    stick = null;
    s.aim = null;
    s.manual = { x: 0, z: 0 };
    hideAim();
    by("joystick").style.display = "none";
  }
  const story=Prologue.connect(ordinaryGame,view,clearInput);
  // Use simulation time so leaving the tab or a slow frame cannot skip
  // the collapse. Cover the camera jump, then fade back in at camp.
  let fallen=false;
  function updateDefeat(){
    const next=s.fallenAt!=null||s.recoverUntil!=null;
    if(fallen!==next){
      fallen=next;
      clearInput();
      stage.inert=fallen;
      uiAt=0;
    }
    stage.classList.toggle("fallen",s.fallenAt!=null);
    if(s.fallenAt!=null){
      const u=Math.min(1,Math.max(0,1-(s.respawnAt-s.time-.07)/.47));
      stage.style.setProperty("--return-fade",String(u*u*(3-2*u)));
    }else if(s.recoverUntil!=null)stage.style.removeProperty("--return-fade");
  }
  window.addEventListener("pagehide",()=>{if(game===ordinaryGame)ordinaryGame.save();});
  // A discarded journal must never be written back by another tab or by Back.
  function restoreJournal(){
    ordinaryGame.abandonSave();
    location.reload();
  }
  window.addEventListener("pageshow",e=>{if(e.persisted)restoreJournal();});
  window.addEventListener("storage",e=>{
    if(e.key===Grande.storage+"save"&&e.newValue===null)restoreJournal();
  });

  // The local chart is observational. Only beacons and world destinations
  // are actionable. A map visit never changes the current quest.
  function selectZone(id){
    if(s.localAtlas||!Coast.byId.has(id))return;
    selected=id;
    const travel=by("depart"),name=id==="guild"?"联合工会":Coast.byId.get(id).name;
    const busy=game.inCombat()||s.travel,locked=!game.canTravel(id);
    travel.disabled=!!(locked||busy);
    travel.textContent=locked?name+" · 未开放":busy?(s.travel?"传送中":"交战中"):
      game.zone()===id?"返回营地":"折跃至"+name;
  }
  let mapHintTimer;
  function mapHint(message){
    const el=by("map-hint");
    el.textContent=message;el.hidden=false;
    clearTimeout(mapHintTimer);
    mapHintTimer=setTimeout(()=>el.hidden=true,1800);
  }
  let chartPointer=null;
  function chartZoom(delta){
    const scale=view.zoomChart(delta);
    by("chart-out").disabled=scale<=1;
    by("chart-in").disabled=scale>=6;
  }
  by("chart-fit").onclick=()=>chartZoom(0);
  by("chart-in").onclick=()=>chartZoom(.42);
  by("chart-out").onclick=()=>chartZoom(-.42);
  canvas.addEventListener("pointerdown",e=>{
    if(!atlas||chartPointer||gmUI?.isOpen||e.button!==0)return;
    chartPointer={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!atlas||chartPointer?.id!==e.pointerId)return;
    view.dragChart(e.clientX-chartPointer.x,e.clientY-chartPointer.y);
    chartPointer.x=e.clientX;chartPointer.y=e.clientY;
  });
  canvas.addEventListener("lostpointercapture",e=>{if(e.pointerId===chartPointer?.id)chartPointer=null;});
  const chartClose=by("chart-close");
  let pressedClose=false;
  function setMode(openAtlas,local=true){
    pressedClose=false;
    chartPointer=null;chartZoom(0);by("map-hint").hidden=true;
    clearInput();atlas=openAtlas;s.running=!openAtlas&&!gmUI?.isOpen;
    document.body.classList.toggle("atlas",openAtlas);
    mapButton.setAttribute("aria-expanded",String(openAtlas));
    document.body.classList.toggle("playing",!openAtlas);
    document.body.classList.toggle("port-atlas",openAtlas&&local);
    view.resize();
    if(!openAtlas){canvas.focus({preventScroll:true});return;}
    s.localZone=game.zone();
    s.localAtlas=local;
    selected=s.localZone;
    by("sail").textContent=local?"世界地图":"地区地图";
    by("depart").hidden=local;
    if(!local)selectZone(selected);
    chartClose.focus({preventScroll:true});
  }

  // The compass opens on pointerup. On a shallow touch screen the ensuing
  // synthetic click can land on the newly visible close button underneath.
  chartClose.onpointerdown=()=>{pressedClose=true;};
  chartClose.onpointercancel=()=>{pressedClose=false;};
  chartClose.onclick=e=>{if(pressedClose||!e.detail)setMode(false);};
  by("sail").onclick=()=>setMode(true,!s.localAtlas);
  by("depart").onclick=()=>{
    if(!s.localAtlas&&game.warpToZone(selected))setMode(false);
  };
  mapButton.onclick=e=>{if(!e.detail&&!e.pointerType)setMode(!atlas);};
  by("beacon-use").onclick=()=>{if(s.running&&!s.travel&&!game.inCombat())setMode(true);};
  by("forge-use").onclick=()=>{if(s.running&&!s.travel&&game.nearForge()&&!game.inCombat())build.open("forge");};
  by("resonate-use").onclick=()=>{
    const i=+by("resonate-use").dataset.card;
    if(s.running&&!s.travel&&game.cardInfo(i)?.canResonate)build.openCard(i);
  };
  by("beacon-pins").onclick=e=>{
    const id=e.target.closest("[data-beacon]")?.dataset.beacon;
    if(!id||!atlas||!s.localAtlas)return;
    if(game.teleport(id)){setMode(false);return;}
    const name=Coast.waypoints.find(a=>a.id===id)?.name||"";
    mapHint(name+" · "+(!s.beacons[id]?"尚未点亮":game.inCombat()?"脱战后可传送":"暂不可传送"));
  };
  const settings=makeCoastSettings({detail,view,music,sound,clearInput,
    orient(wide){
      layout(wide);
      try{localStorage.setItem(stageKey,wide?"wide":"tall");}catch{}
    },
    reload(level){
      ordinaryGame.save();
      const url=new URL(location.href);
      url.searchParams.set("detail",level);
      url.searchParams.delete("visit");
      if(game.gm)url.hash="trial";
      location.assign(url);
    }
  });
  function updateActions(){
    const stats=game.stats(),id=stats.weapon.trick?"wand":s.weapon;
    const key=Grande.hero+"-"+id;
    if(key!==weaponArt){
      weaponArt=key;
      basicButton.innerHTML=TideMarks.weapon(id);
      basicButton.title="普攻 · "+stats.weapon.name+" (J)";
    }
    basicButton.setAttribute("aria-disabled",String(!game.canBasic()));
    basicButton.style.setProperty("--recovery",Math.min(1,p.shotCd/(p.swing?.period||stats.attackInterval||1))*360+"deg");
    const cd=Math.max(0,p.rollCd);
    const locked=cd>0||!!p.roll||p.stunUntil>s.time||!!s.travel||!!s.aim;
    rollButton.setAttribute("aria-disabled",String(locked));
    rollButton.firstElementChild.textContent=cd>0?Math.ceil(cd):"";
    rollButton.style.setProperty("--cooldown",(360*cd/(stats.rollCooldown||1))+"deg");
  }
  function requestRoll(){
    if(!cardPointer&&!atlas&&s.running&&game.roll())updateActions();
  }
  function requestBasic(){
    if(!cardPointer&&!atlas&&game.basic())updateActions();
  }
  // One action on touch-down, including while walking with the other thumb.
  for(const [button,act] of [[basicButton,requestBasic],[rollButton,requestRoll]]){
    button.addEventListener("pointerdown",e=>{
      if(e.button!==0)return;
      e.preventDefault();act();
    });
    button.addEventListener("click",e=>{if(!e.detail&&!e.pointerType)act();});
  }

  const resetLabel="重置进度",resetView=by("reset-view");
  const choices=resetView.querySelectorAll("[data-reset]");
  let resetScope=null,resumeAfterReset=false;
  function showReset(){
    if(game.gm){restartTrial(initialProfile);return;}
    if(resetView.open)return;
    resumeAfterReset=s.running;
    clearInput();s.running=false;resetScope=null;
    by("reset-title").textContent=resetLabel;
    by("reset-hint").textContent="当前角色 · "+Grande.title+"。选择范围后需再次确认。";
    for(const option of choices)option.hidden=false;
    by("reset-confirm").hidden=true;
    resetView.showModal();
  }
  by("reset-gear").onclick=()=>{settings.close();showReset();};
  for(const option of choices)option.onclick=()=>{
    resetScope=option.dataset.reset;
    by("reset-title").textContent=option.textContent+"？";
    by("reset-hint").textContent=(resetScope==="hero"
      ?"将清除"+Grande.title+"在所有地区的养成、信标、刷新记录和剧情，返回起始营地。其他角色保留。"
      :"将清除所有角色在所有地区的进度和解锁记录。画质、屏幕方向和配置表保留。")+" 此操作无法撤销。";
    for(const el of choices)el.hidden=true;
    by("reset-confirm").hidden=false;
    by("reset-cancel").focus();
  };
  by("reset-cancel").onclick=()=>resetView.close();
  resetView.onclose=()=>{resetScope=null;s.running=resumeAfterReset;};
  by("reset-confirm").onclick=()=>{
    if(resetScope&&!game.resetSave(resetScope))by("reset-hint").textContent="浏览器存储不可用，请检查站点权限。";
  };

  tags.onclick=e=>{
    const zone=e.target.closest("[data-zone]");
    if(zone&&atlas&&!s.localAtlas)selectZone(zone.dataset.zone);
  };

  const orbPips = list => list.map(k => `<i class="pip ${k}"></i>`).join("");
  function skillTitle(node,sk){
    node.innerHTML=TideMarks.crest(sk.elements[0]);
    node.append(sk.name);
  }
  function paintSkill(button){
    const i=+button.dataset.skill,sk=Rift.skills[i];
    // The rim represents the attack element. Pips always represent its cost.
    button.style.setProperty("--skill-color",Rift.colors[sk.elements[0]]||sk.tint);
    button.innerHTML=`${TideMarks.portrait(i)}
      <span class="sk-cost" data-cost="${sk.cost.length}">${orbPips(sk.cost)}</span>`;
  }
  // Keep each pointer's button mounted even if a kill opens another slot.
  function mountCards(){
    by("skillbar").replaceChildren(...Rift.order.map(i=>{
      const btn=document.createElement("button");
      btn.className="skill";btn.hidden=true;btn.dataset.skill=i;
      paintSkill(btn);
      return btn;
    }));
  }
  mountCards();
  const buildView=by("build-view");
  const build=createBuildPanel({dialog:buildView,chooseHero,getGame:()=>game,edit:i=>lab.open(i),orbPips,
    show(){
      clearInput();s.building=true;s.running=false;
    },
    close(){
      s.building=false;s.running=!atlas&&!gmUI?.isOpen;
      renderDeck();uiAt=0;canvas.focus({preventScroll:true});
    }
  });
  let wasRunning=false;
  const makeEditor=()=>createSpellEditor({
    dialog:by("spell-editor"),game:()=>game,
    pause(){wasRunning=s.running;clearInput();s.running=false;},
    resume(){s.running=wasRunning;},
    apply(stored,practice,patch){
      // Patch only changed base fields. Never restart a run or replace inventory.
      for(const run of new Set([ordinaryGame,trialGame,game]))if(run?.hero===game.hero)run.applyBalance(patch);
      if(Object.keys(patch).length){
        gmUI?.syncBase(patch,initialProfile);
        Object.assign(initialProfile,patch);
        if(!CoastTuning.save(initialProfile))stored=false;
      }
      bar.querySelectorAll("[data-skill]").forEach(paintSkill);
      lastInventory=null;
      if(practice){
        if(buildView.open)buildView.close();
        const source=game;
        if(!gmUI?.isOpen)openGM();
        resumeTrial();
        const scratch=Expedition.create({trialProfile:CoastTuning.defaults(),previewState:source.state,emptyBag:practice.empty});
        switchGame(scratch,false);
        if(practice.fromFormula)game.gm.tryFormula(practice);
        else if(practice.weapon)game.gm.tryBasic(practice.id,practice.weapon,practice.broken,practice.active);
        else game.gm.tryFormula({...practice,weapon:source.state.weapon,critical:"normal"});
      }else{
        if(buildView.open)build.refresh();
        if(atlas&&!s.localAtlas)selectZone(selected);
        if(gmUI?.isOpen)gmUI.refresh();
      }
      renderDeck();uiAt=0;gmRedraw=true;
      game.news(!stored?"本次已应用，浏览器未能保存":practice?(practice.weapon&&practice.index==null?"GM 试打 · "+game.stats().weapon.name+" · F3 继续调校":"GM 试打 · 首槽免耗 · F3 继续调校"):"战斗配置已保存");
    }
  });
  let lab=makeEditor();
  by("gm-spells").onclick=()=>lab.open();
  by("build-open").onclick=()=>build.open();

  // Drag or use WASD to move. A short flick rolls in the gesture direction.
  function keyVector() {
    const val = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
    const x=val("d","a")+val("arrowright","arrowleft")+(stick?.dx||0);
    const z=val("s","w")+val("arrowdown","arrowup")+(stick?.dz||0);
    s.manual=view.moveVector(x,z);
  }
  window.addEventListener("keydown", e => {
    if(fallen||e.repeat&&!keys.has(e.key.toLowerCase()))return;
    if(settings.open||resetView.open||heroView.open)return;
    if (e.ctrlKey || e.metaKey || e.altKey || tablesLab.isOpen) return;
    const k = e.key.toLowerCase();
    if(k==="escape"&&!peek.hidden){
      e.preventDefault();
      if(!e.repeat){
        const note=peek.querySelector(".skill-note:popover-open");
        if(note)note.hidePopover();
        else {cancelAim();closePeek();}
      }
      return;
    }
    if(story.active){
      if(!e.repeat&&[" ","enter","f","escape"].includes(k)){e.preventDefault();story.advance();}
      return;
    }
    if(k==="f"&&!atlas&&!game.gm&&!lab.isOpen&&!buildView.open){story.talk();return;}
    if(k==="escape"&&view.exitFacility?.()){e.preventDefault();return;}
    if(lab.isOpen){if(k==="f3")e.preventDefault();return;}
    if(k==="f3"){e.preventDefault();if(!e.repeat)lab.open(buildView.open?build.selection():undefined);return;}
    if(buildView.open){
      if(k==="c"||k==="escape"){e.preventDefault();if(!e.repeat)buildView.close();}
      return;
    }
    if(!gmUI?.isOpen&&!atlas&&k==="c"){e.preventDefault();if(!e.repeat)build.open();return;}
    if (k === "f2") {
      e.preventDefault();
      if (!e.repeat) { if (gmUI?.isOpen) resumeTrial(); else openGM(); }
      return;
    }
    if (gmUI?.isOpen) return;
    if (k === "escape" && cardPointer) { cancelAim(); return; }
    if (k === "m" || k === "escape") { e.preventDefault(); if (!e.repeat) setMode(!atlas); return; }
    if (atlas) return;
    if (k === "v") { e.preventDefault();if(!e.repeat)changeDistance(0);return; }
    if(k==="j"){e.preventDefault();if(!e.repeat)requestBasic();return;}
    if(k===" "&&e.target.closest?.("summary,a"))return;
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
      e.preventDefault();
      keys.add(k);
      keyVector();
      if (k === " " && !e.repeat) requestRoll();
    }
    if (game.gm?.flags.legacyDrive&&!e.repeat && !cardPointer && ["q","e","r"].includes(k)) game.drive(Rift.palette["qer".indexOf(k)]);
    if (!e.repeat && !cardPointer && ["1", "2", "3", "4"].includes(k))quick(s.deck[Number(k)-1]);
  });
  window.addEventListener("keyup", e => { if (!gmUI?.isOpen) { keys.delete(e.key.toLowerCase()); keyVector(); } });
  window.addEventListener("blur", clearInput);

  canvas.addEventListener("pointerdown", e => {
    if(gmUI?.isOpen||atlas||!s.running)return;
    const r=canvas.getBoundingClientRect();
    if(rightDrag(e)||inLookArea(e,r)){startOrbit(e,r);return;}
    if(e.button!==0)return;
    if(stick)return;
    stick = { id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dz:0,
      flick:Rift.flick(e.clientX,e.clientY,e.timeStamp,{ms:CoastBalance.live.motion.flickTime,pixels:CoastBalance.live.motion.flickDistance}) };
    canvas.setPointerCapture(e.pointerId);
    const j = by("joystick");
    j.style.display = "block";
    j.style.left = stick.x-r.left + "px";
    j.style.top = stick.y-r.top + "px";
    j.firstElementChild.style.transform = "";
  });
  function moveStick(e) {
    if (!stick || e.pointerId !== stick.id) return;
    const dx = e.clientX - stick.x, dz = e.clientY - stick.y, d = Math.hypot(dx, dz);
    const scale = d > CoastBalance.live.motion.stickDead ? 1 / Math.max(d, 34) : 0;
    stick.dx = dx * scale;
    stick.dz = dz * scale;
    by("joystick").firstElementChild.style.transform = `translate(${stick.dx * 22}px, ${stick.dz * 22}px)`;
    keyVector();
    const shot=stick.flick(e.clientX,e.clientY,e.timeStamp);
    if(shot&&!cardPointer)game.roll(view.moveVector(shot.x,shot.z));
  }
  canvas.addEventListener("pointermove",e=>{
    if(!stick||stick.id!==e.pointerId)return;
    const events=e.getCoalescedEvents?.();
    if(events?.length)for(const sample of events)moveStick(sample);
    else moveStick(e);
  });
  function endStick(e) {
    if (!stick || e.pointerId !== stick.id) return;
    if(e.type==="pointerup")moveStick(e);
    stick = null;
    keyVector();
    by("joystick").style.display = "none";
  }
  canvas.addEventListener("pointerup", endStick);
  canvas.addEventListener("pointercancel", endStick);
  canvas.addEventListener("lostpointercapture", endStick);
  const pad=by("aim-pad"),cancel=by("cancel-cast"),bar=by("skillbar");
  const peek=by("skill-peek"),holdMs=380;
  let peekOwner=null;
  function closePeek(){
    if(!peekOwner)return;
    peek.querySelector(".skill-note:popover-open")?.hidePopover();
    peekOwner.removeAttribute("aria-describedby");
    peekOwner=null;
    peek.hidden=true;
  }
  document.addEventListener("pointerdown",e=>{
    if(peekOwner&&!peek.contains(e.target))closePeek();
  },true);
  function showSkill(a){
    if(a!==cardPointer||a.moved||!s.running||atlas||!s.deck.includes(a.i))return;
    const sk=game.activeSkill(a.i),c=game.cardInfo(a.i);
    const head=peek.querySelector("header");
    skillTitle(head.querySelector("b"),sk);
    head.querySelector("small").textContent="Lv."+c.level;
    head.querySelector(":scope > span").innerHTML=orbPips(sk.cost);
    peek.querySelector("p").innerHTML=TideMarks.skillDescription(sk,c.description,"peek");
    peek.querySelector("footer").innerHTML=TideMarks.skillStats(c).map(({label,value})=>
      `<span>${TideMarks.attribute(label)}${label} <b>${value}</b></span>`).join("");
    a.peek=true;
    peekOwner=a.button;
    peek.hidden=false;
    a.button.setAttribute("aria-describedby","skill-peek");
  }
  function hideAim(){
    pad.hidden=cancel.hidden=true;
    cancel.style.removeProperty("--lift");
    cancel.classList.remove("inside");document.body.classList.remove("aiming","cancelling");
  }
  function cancelAim(e){
    if(!cardPointer||e&&cardPointer.id!==e.pointerId)return;
    const {id,button}=cardPointer;
    clearTimeout(cardPointer.hold);
    // Keep tappable terms within reach after a one-finger long press.
    const keepPeek=e?.type==="pointerup"&&cardPointer.peek&&!cardPointer.moved&&peek.querySelector(".skill-term");
    if(!keepPeek)closePeek();
    s.aim=null;cardPointer=null;hideAim();
    if(button.hasPointerCapture(id))button.releasePointerCapture(id);
  }
  function quick(i){
    if(i==null)return;
    if(game.missingOrbs(i).length){game.news("元素不足");return;}
    if(game.begin(i))game.cast(s.aim.x,s.aim.z);
  }
  bar.addEventListener("contextmenu",e=>e.preventDefault());
  bar.addEventListener("pointerdown",e=>{
    const el=e.target.closest("[data-skill]");
    if(!el||cardPointer||e.button!==0||atlas||!s.running)return;
    e.preventDefault();
    const i=+el.dataset.skill;
    // Inspect even when the cost isn't met. Only a tap or deliberate drag casts.
    const a=cardPointer={id:e.pointerId,i,button:el,x:e.clientX,y:e.clientY,moved:false,at:e.timeStamp,ready:game.canCast(i)};
    a.hold=setTimeout(()=>showSkill(a),holdMs);
    el.setPointerCapture(e.pointerId);
  });
  function aimAt(e){
    const a=cardPointer;
    if(!a||e.pointerId!==a.id)return;
    const dx=e.clientX-a.x,dz=e.clientY-a.y,d=Math.hypot(dx,dz);
    if(!a.moved){
      if(d<=CoastBalance.live.motion.aimStart)return;
      if(a.peek&&d<a.button.offsetWidth*.55)return;
      clearTimeout(a.hold);
      closePeek();
      if(!a.ready||!game.begin(a.i)){
        if(game.missingOrbs(a.i).length)game.news("元素不足");
        cancelAim();return;
      }
      a.moved=true;
      pad.hidden=cancel.hidden=false;
      const surface=canvas.getBoundingClientRect();
      pad.style.width="";
      a.radius=pad.offsetWidth*.5*CoastBalance.live.motion.aimReach/100;
      pad.style.width=(a.radius*2)+"px";
      a.project=view.groundScale();
      a.bottom=surface.bottom-a.y;
      a.right=surface.right-a.x;
      pad.style.left=a.x-surface.left+"px";pad.style.top=a.y-surface.top+"px";
      document.body.classList.add("aiming");
      // Keep full-range drags out of the cancel button. Lift only as far
      // as this finger needs, then freeze both the target and its hit area.
      const box=cancel.getBoundingClientRect(),r=box.width/2;
      const x=box.left+r,y=box.top+r;
      const clear=a.radius+pad.firstElementChild.offsetWidth/2+r+5;
      const rise=Math.sqrt(Math.max(0,clear**2-(x-a.x)**2));
      const lift=Math.max(0,Math.min(box.top-surface.top-6,rise-(a.y-y)));
      cancel.style.setProperty("--lift",lift+"px");
      a.center={x,y:y-lift,r};
    }
    if(!s.aim){cancelAim();return;}
    const c=a.center;
    const inside=Math.hypot(e.clientX-c.x,e.clientY-c.y)<=c.r*(s.aim.cancel?1.12:1);
    s.aim.cancel=inside;cancel.classList.toggle("inside",inside);
    document.body.classList.toggle("cancelling",inside);
    // The lowest and rightmost keys can sit closer to the edge than a full
    // drag. Use the available distance along the finger's actual direction.
    const start=CoastBalance.live.motion.aimStart+2;
    const radius=Math.min(a.radius,
      dz>0?Math.max(start,a.bottom-6)*d/dz:Infinity,
      dx>0?Math.max(start,a.right-6)*d/dx:Infinity);
    const ratio=Math.min(1,radius/(d||1));
    pad.firstElementChild.style.transform="translate("+dx*ratio+"px,"+dz*ratio+"px)";
    if(d<6||inside)return;
    a.gain=Rift.drag(dx,dz,radius,a.project);
    projectAim(a.gain);
  }
  function projectAim(gain){
    const v=view.groundVector(gain.x,gain.z);
    game.aimVector(v.x,v.z);
  }
  bar.addEventListener("pointermove",aimAt);
  bar.addEventListener("pointerup",e=>{
    aimAt(e);
    if(!cardPointer||e.pointerId!==cardPointer.id)return;
    const {moved,i,ready,peek:inspected,at}=cardPointer;
    if(moved){
      if(s.aim&&!s.aim.cancel)game.cast(s.aim.x,s.aim.z);
    }else if(!inspected&&e.timeStamp-at<holdMs){
      if(ready)quick(i);
      else if(game.missingOrbs(i).length)game.news("元素不足");
    }
    cancelAim(e);
  });
  bar.addEventListener("pointercancel",cancelAim);
  bar.addEventListener("lostpointercapture",cancelAim);
  bar.addEventListener("click",e=>{
    const el=e.target.closest("[data-skill]");
    if(el&&e.detail===0&&!e.pointerType&&!atlas&&!cardPointer)quick(+el.dataset.skill);
  });
  let lastInventory="",orbSerial=-1;
  const orbInfo=by("orb-info"),rack=by("beads");
  const sourceNames={break:"旧版击溃",refund:"虹珠回响",altar:"激活祭坛",frenzy:"旧版元素狂热",adventure:"城邦奇遇",gm:"GM 发放"};
  function toggleOrbInfo(open){
    orbInfo.hidden=!open;
    rack.setAttribute("aria-expanded",String(open));
    if(open)renderOrbOdds();
  }
  function renderOrbOdds(){
    const odds=game.orbOdds().map(({color,chance})=>Rift.elements[color]+" "+Math.round(chance*100)+"%");
    by("orb-odds").textContent=odds.length?"产珠时各色概率 · "+odds.join("　"):"当前没有产珠颜色";
  }
  rack.onclick=()=>toggleOrbInfo(orbInfo.hidden);
  document.addEventListener("pointerdown",e=>{
    if(!orbInfo.hidden&&!rack.contains(e.target))toggleOrbInfo(false);
  });
  function renderDeck(){
    const inventory=[s.orbSerial,s.orbs.join(","),s.deck.join(","),s.orbCapacity,s.slots,game.gm?.flags.freeCast,
      !!s.travel,s.recoverUntil!=null,s.fallenAt!=null,p.stunUntil>s.time,p.silenceUntil>s.time].join("|");
    if(lastInventory===inventory)return;
    lastInventory=inventory;
    const stock=game.counts();
    by("play-hud").dataset.slots=s.slots;
    by("play-hud").style.setProperty("--cap",String(s.orbCapacity));
    bar.dataset.loadout=s.deck.join(",");
    const beads=by("beads"),slots=game.orbSlots(),ordered=slots.map(i=>s.orbs[i]);
    const gained=orbSerial>=0&&s.orbSerial>orbSerial;
    beads.innerHTML=orbPips(ordered.concat(Array(s.orbCapacity-slots.length).fill("empty")));
    const wild=ordered.includes("prism");
    beads.title=wild?"查看产珠概率和虹珠来源":"查看产珠概率";
    beads.setAttribute("aria-label",ordered.map(e=>e==="prism"?"虹":Rift.elements[e]).join(" ")+" "+slots.length+"/"+s.orbCapacity+" · "+beads.title);
    const sources=new Map();
    for(const id of s.prismSources){
      const name=Object.hasOwn(sourceNames,id)?sourceNames[id]:"旧存档 · 来源未记录";
      sources.set(name,(sources.get(name)||0)+1);
    }
    orbInfo.querySelector("strong").textContent=wild?"虹珠 · 可代替任意一颗元素珠":"元素珠";
    orbInfo.querySelector("p").textContent=[...sources].map(([name,n])=>name+" × "+n).join("　");
    slots.forEach((queueIndex,position)=>{
      const pip=beads.children[position];
      pip.dataset.queue=queueIndex;
      if(gained&&queueIndex===slots.length-1)pip.classList.add("arrival");
    });
    orbSerial=s.orbSerial;
    for(const el of bar.querySelectorAll("[data-skill]")){
      const i=+el.dataset.skill,slot=s.deck.indexOf(i);
      el.hidden=slot<0;if(el.hidden)continue;
      el.dataset.slot=slot;
      const sk=Rift.skills[i],ready=game.canCast(i);
      el.classList.toggle("locked",!ready);el.setAttribute("aria-disabled",!ready);
      const hint=ready?sk.role:game.missingOrbs(i,stock).length?"元素不足":"暂不可用";
      const left={...stock};
      el.querySelectorAll(".sk-cost i").forEach((pip,j)=>{
        const e=sk.cost[j],match=left[e]>0,usePrism=!match&&left.prism>0;
        if(match)left[e]--;else if(usePrism)left.prism--;
        pip.classList.toggle("filled",ready||match||usePrism);
        pip.classList.toggle("wild",usePrism);
      });
      el.setAttribute("aria-label",(slot+1)+" "+Rift.elements[sk.elements[0]]+"属性 "+sk.name+" "+hint);
    }
  }
  function hud(now) {
    renderParty();
    if(!orbInfo.hidden)renderOrbOdds();
    renderDeck();
    updateActions();
    const badge=by("field-law"),law=game.stats().law;
    const frenzyLeft=s.frenzyUntil>s.time?Math.ceil(s.frenzyUntil-s.time):0;
    const trialLeft=s.activeEvent?.endsAt>s.time?Math.ceil(s.activeEvent.endsAt-s.time):0;
    const text=[({surge:"✦ 魔素涌流",clear:"✦ 魔素涌流",mist:"✧ 紫雾",wet:"≋ 潮湿"})[law],
      frenzyLeft?`✦ 狂热 ${frenzyLeft}s`:"",
      trialLeft?`⚔ 试炼 ${trialLeft}s`:"",
      p.domain?"诡弹 "+Math.ceil(p.domain.until-s.time):Grande.ric&&p.hasteTime>0?"寒渊 "+Math.ceil(p.hasteTime):s.tide?"逆流":""].filter(Boolean).join(" · ");
    if(badge.textContent!==text){badge.hidden=!text;badge.textContent=text;badge.dataset.law=law||(frenzyLeft?"frenzy":"");}

    // 觉醒大横幅与消息流
    if(now>bannerUntil&&s.awakenings?.length&&!story.active){
      const a=s.awakenings.shift(),j=["return","exploit","weakBreak","sunder","quick"].indexOf(a.extra);
      const crest=by("awakening-banner").firstElementChild;
      crest.hidden=j<0;crest.style.backgroundPosition=(j%3*50)+"% "+(Math.floor(j/3)*50)+"%";
      by("awaken-title").textContent=a.title+" · 觉醒";
      by("awaken-sub").textContent=a.name;
      by("awakening-banner").hidden=false;bannerUntil=now+2400;
      sound.awaken?.();
    }else if (s.banners.length && now > bannerUntil) {
      by("awakening-banner").firstElementChild.hidden=true;
      const b = s.banners.shift();
      by("awaken-title").textContent = b.title;
      by("awaken-sub").textContent = b.sub;
      by("awakening-banner").hidden = false;
      bannerUntil = now + 3100;
    } else if (now > bannerUntil) {
      by("awakening-banner").hidden = true;
    }

    if (!by("awakening-banner").hidden) {
      by("status-msg").textContent="";msgUntil=0;
    } else if (s.events.length && now > msgUntil) {
      by("status-msg").textContent = s.events.shift();
      msgUntil = now + 2200;
    } else if (now > msgUntil) {
      by("status-msg").textContent = "";
    }

  }
  const sessionKey=Grande.storage+"gm-active";
  const partyBar=by("field-party"),readyModels=new Map([[game.hero,view.runner]]);
  let lastParty="",switching=null;
  const prepareHero=async id=>{
    const model=await view.loadRunner(id);
    readyModels.set(id,model);
    return model;
  };
  function renderParty(){
    if(s.leavingChapter)return;
    const members=Grande.roster.filter(r=>game.switchHeroCheck(r.id).ok);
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
      const warm=()=>prepareHero(id).catch(()=>{}); // A tap retries a failed preload.
      if(!globalThis.CoastDelivery?.catalog)warm();
      else{
        CoastDelivery.painted.then(()=>{
          if(!CoastDelivery.slow&&button.isConnected)warm();
        });
        button.addEventListener("pointerdown",warm,{once:true});
      }
      return button;
    }));
  }
  function showHero(runner){
    view.switchRunner(runner);
    mountCards();
    gmUI?.dispose();
    gmUI=null;
    lab.dispose();
    lab=makeEditor();
    initialProfile=CoastTuning.load();
    lastInventory=null;orbSerial=-1;shownZone=null;
    renderParty();renderDeck();updateActions();updateRegion();
    uiAt=0;gmRedraw=true;
  }
  function cancelSwitch(){
    if(!switching)return;
    switching.button.removeAttribute("aria-busy");
    switching=null;
  }
  function switchAvailable(request){
    return request.active===game&&!fallen&&!s.travel&&!story.active&&!atlas&&!gmUI?.isOpen&&
      !lab.isOpen&&!settings.open&&!tablesLab.isOpen&&!resetView.open&&
      request.fromPicker===heroView.open&&(request.fromPicker||!buildView.open);
  }
  async function selectHero(id,freePlay,button){
    if(fallen)return;
    // Downloads stay warm. Only the latest tap can swap a live character.
    const cancel=switching?.button===button;
    cancelSwitch();
    if(cancel)return;
    const request=switching={active:game,fromPicker:heroView.open,button};
    button.setAttribute("aria-busy","true");
    try{
      const model=readyModels.get(id)??await prepareHero(id);
      if(switching!==request||!switchAvailable(request))return;
      const result=game.requestSwitchHero(id,{freePlay});
      if(!result.ok){
        if(heroView.open){heroNote.textContent=result.reason;heroNote.hidden=false;}
        return;
      }
      if(heroView.open)heroView.close();
      if(buildView.open)buildView.close();
      cancelAim();
      toggleOrbInfo(false);
      showHero(model);
      if(!game.gm){
        const url=new URL(location.href);
        for(const key of ["visit","region","travel"])url.searchParams.delete(key);
        url.searchParams.set("hero",id);
        try{history.replaceState(null,"",url);}catch{}
      }
    }catch(error){
      if(switching!==request)return;
      console.error(error);
      game.news("切换角色失败，请重试");
    }finally{
      if(switching===request)cancelSwitch();
    }
  }
  function rememberTrial(active) {
    try {
      if (active) sessionStorage.setItem(sessionKey,"1");
      else sessionStorage.removeItem(sessionKey);
    } catch {}
  }
  function switchGame(next, showAtlas) {
    clearInput();
    game.state.running=false;
    const changed=next.hero!==game.hero;
    game=next; s=game.state; p=s.player;
    if(changed){
      game.activate();
      showHero(readyModels.get(game.hero));
    }
    window.__COAST_GAME__=game;
    shownZone=null;updateRegion();
    lastInventory=null;orbSerial=-1;
    uiAt=msgUntil=bannerUntil=0;
    by("status-msg").textContent=""; by("awakening-banner").hidden=true;
    by("reset-gear").textContent=game.gm?"按配置重开试跑":resetLabel;
    runCamera.hidden=false;
    by("open-gm").textContent=game.gm?"GM 试跑中":"GM 调试台";
    setMode(showAtlas);
    gmRedraw=true;
  }
  function ensureGM(){
    gmUI??=createCoastGM({current:()=>game,resume:resumeTrial,leave:leaveTrial,restart:restartTrial,
      invalidate:()=>{gmRedraw=true;uiAt=0;}});
  }
  function openGM() {
    const fresh=!game.gm;
    if (fresh) {
      if(ordinaryGame.state.time>0)ordinaryGame.save();
      ordinaryAtlas=atlas?{zone:selected,local:s.localAtlas}:null;
      if (!trialGame) trialGame=Expedition.create({trialProfile:initialProfile});
      switchGame(trialGame,false);
    } else if (atlas) setMode(false);
    clearInput();
    s.running=false;
    rememberTrial(true);
    ensureGM();
    gmUI.open(initialProfile, fresh ? { startTab:"profile", resetTarget:true } : undefined);
  }
  function resumeTrial() {
    gmUI.close(); setMode(false); gmRedraw=true;
  }
  function leaveTrial() {
    gmUI.close(); rememberTrial(false);
    switchGame(ordinaryGame,!!ordinaryAtlas);
    if (ordinaryAtlas) {
      if(s.localAtlas!==ordinaryAtlas.local)setMode(true,ordinaryAtlas.local);
      selectZone(ordinaryAtlas.zone);
      chartClose.focus({preventScroll:true});
    }
  }
  function restartTrial(profile) {
    ensureGM();
    initialProfile=CoastTuning.validate(profile);
    const stored=CoastTuning.save(initialProfile);
    trialGame=Expedition.create({trialProfile:initialProfile});
    gmUI.close(); rememberTrial(true); switchGame(trialGame,false);
    s.running=false;
    gmUI.open(initialProfile, { startTab:"inspect", resetForm:true, resetTarget:true,
      message:stored ? "已应用并保存开局配置。试跑暂停在第 0 秒。" : "已应用本次配置。浏览器未能保存模板，可导出 JSON 留存。" });
  }
  const tablesLab=GrandeTablesLab.mount({changed(patch){
    clearInput();
    for(const run of new Set([ordinaryGame,trialGame,game]))if(run?.hero===game.hero)run.applyBalance(patch,true);
    gmUI?.syncBase(patch,initialProfile);Object.assign(initialProfile,patch);
    lab.refreshTables();
    if(buildView.open)build.refresh();
    if(gmUI?.isOpen)gmUI.refresh();
    if(atlas&&!s.localAtlas)selectZone(selected);
    bar.querySelectorAll("[data-skill]").forEach(paintSkill);
    lastInventory=null;renderDeck();updateActions();
    uiAt=0;gmRedraw=true;
  }});
  by("open-gm").onclick=()=>{settings.close();openGM();};
  let restoreTrial=false;
  try { restoreTrial=sessionStorage.getItem(sessionKey)==="1"; } catch {}
  setMode(false);
  if(location.hash==="#trial"||location.hash==="#play"){
    // A character switch carries the chosen mode, never the other hero's GM bag.
    if(location.hash==="#trial"){openGM();resumeTrial();}
    else rememberTrial(false);
    try { history.replaceState(null,"",location.href.split("#")[0]); } catch {}
  } else if (["#gm","#tune","#formula"].includes(location.hash)) {
    if(location.hash==="#gm")openGM();
    else lab.open(location.hash==="#formula"?"formula":undefined);
    try { history.replaceState(null,"",location.href.split("#")[0]); } catch {}
  } else if (restoreTrial) openGM();
  if(lab.isOpen||gmUI?.isOpen)by("loading").hidden=true;

  let last = performance.now(),dateCheck=0;
  function frame(now) {
    const dt = Math.min(0.15, (now - last) / 1000);
    last = now;
    // Menus stop simulation time, not the local calendar. Rebuild a visible atlas
    // on rollover so a depleted site can be selected without reopening the map.
    if(!document.hidden&&now>=dateCheck){
      dateCheck=now+1000;
      if(game.refreshDaily()){
        if(atlas&&!s.localAtlas)selectZone(selected);
        uiAt=0;gmRedraw=true;
      }
    }
    if(switching&&!switchAvailable(switching))cancelSwitch();
    if (!document.hidden&&!settings.open&&!resetView.open&&!heroView.open&&!buildView.open&&!lab.isOpen&&!tablesLab.isOpen) {
      const waiting=!atlas&&view.waiting(p);
      if(waiting){
        by("loading").hidden=false;by("loading").textContent=waiting;
        requestAnimationFrame(frame);return;
      }
      if (s.running) {
        let rem = dt;
        while (rem > 0.0001) {
          const stp = Math.min(1 / 60, rem);
          game.step(stp);
          rem -= stp;
        }
      }
      updateDefeat();
      if(!atlas&&s.orbSerial!==orbSerial)renderDeck();
      if (!gmUI?.isOpen || s.running || gmRedraw) {
        view.render(game,atlas,selected,dt,story.active);
        if(!by("loading").hidden){
          by("loading").hidden=true;
          performance.mark("grande-first-frame");
        }
        globalThis.CoastDelivery?.firstFrame();
      }
      story.update(!fallen&&game===ordinaryGame&&!atlas&&!gmUI?.isOpen,
        !!(stick||orbit||cardPointer||switching||!peek.hidden||!orbInfo.hidden||now<bannerUntil));
      if(!atlas && (!gmUI?.isOpen || gmRedraw)){
        const bend=shore.field(game);
        if(!story.active)minimap.draw(game,now,bend);
        sound.listen(s.effects,p,s.running?1:0);
      }
      gmRedraw=false;
      if (!atlas && now > uiAt) {
        updateRegion();
        if(cardPointer?.moved&&!s.aim)cancelAim();
        hud(now);
        if (gmUI?.isOpen) gmUI.refresh();
        uiAt = now + (gmUI?.isOpen?180:75);
      }
    }
    music.update(game,now);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
