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
    link.href="./coast/assets/"+file+".webp";document.head.append(link);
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
  function chooseHero(){
    if(heroView.open)return;
    // Only request other full portraits once the player opens the roster.
    if(!heroOptions.childElementCount){
      for(const {id,name,portrait} of Grande.roster){
        const button=document.createElement("button"),active=id===Grande.hero;
        button.type="button";button.dataset.pickHero=id;button.disabled=active;
        button.innerHTML=`<img src="${portrait}" alt=""><strong>${name}</strong>`+
          (active?'<span>已出战</span>':'<span aria-hidden="true">›</span>');
        button.onclick=()=>{
          ordinaryGame.save();
          Grande.select(id,!!game.gm);
        };
        heroOptions.append(button);
      }
    }
    clearInput();
    heroView.showModal();
  }
  by("change-hero").onclick=chooseHero;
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
    updateRegion();
    const zoneName=Coast.byId.get(game.zone()).name;
    const loading=by("loading"),started=performance.now();
    loading.textContent="正在载入角色与"+zoneName+"地形…";
    if(typeof CoastPacket==="function")CoastPacket.progress=(key,percent)=>{
      if(performance.now()-started<1800||!/^(?:Ric(?:Field)?|Navigator|PlorantHaart(?:Light|Full))GLB$/.test(key))return;
      loading.textContent=percent===100?"正在载入"+zoneName+"地形…":"正在载入角色模型 · "+percent+"%";
    };
    const guild=guildModels(window.RiftFileThree,detail),inland=game.zone()==="guild";
    // Location links use only the separate preview save, never a campaign slot.
    const visit=new URLSearchParams(location.search).get("visit");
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
    const [library,landscape]=await Promise.all([loadCoastLibrary(true,true,detail,inland||!!arrival),prepareScenery(),
      arrival?.prepare?.(window.RiftFileThree,detail,game),
      inland?guild.prepare(GrandeCity.modelsNear(game.state.player.x-Grande.guildX,game.state.player.z,visit?69:22,visit?100:34)):null]);
    if(typeof CoastPacket==="function")CoastPacket.progress=null;
    library.guild=guild;library.arrival=arrival;
    performance.mark("grande-assets-ready");
    by("loading").textContent="正在绘制"+zoneName+"…";
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    view=makeCoastView(canvas,tags,by("numbers"),library,landscape);
    window.__COAST_GAME__ = game;
  } catch (error) {
    if(typeof CoastPacket==="function")CoastPacket.progress=null;
    console.error(error);
    const veil=by("loading"),retry=document.createElement("button");
    veil.textContent="场景载入失败，请检查网络和 WebGL 2 支持。";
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
  runCamera.hidden=false;
  function changeDistance(delta){
    if(gmUI?.isOpen)return;
    if(atlas)setMode(false);
    const near=view.zoomRun(delta);
    runCamera.firstChild.textContent=near?"切到远景 ":"切到近景 ";
    canvas.focus({preventScroll:true});
  }
  runCamera.onclick=()=>changeDistance(0);
  canvas.addEventListener("wheel",e=>{
    if(gmUI?.isOpen||e.ctrlKey||!e.deltaY)return;
    e.preventDefault();
    if(atlas){chartZoom(Math.sign(-e.deltaY)*.24);return;}
    changeDistance(Math.max(-.32,Math.min(.32,e.deltaY*(e.deltaMode ? .05 : .002))));
  },{passive:false});
  const bosses = Coast.sites.filter(site => site.isBoss && !site.role);
  const sealSites = bosses.filter(site => site.seal);
  const weapon=by("weapon");
  let weaponDrag=null;
  function clearInput() {
    resetSwap();
    keys.clear();
    if (stick && canvas.hasPointerCapture(stick.id)) canvas.releasePointerCapture(stick.id);
    if (cardPointer && cardPointer.button.hasPointerCapture(cardPointer.id)) cardPointer.button.releasePointerCapture(cardPointer.id);
    stick = null;
    cardPointer = null;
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
    const next=s.fallenAt!=null;
    if(fallen!==next){
      fallen=next;
      clearInput();
      stage.inert=fallen;
      stage.classList.toggle("fallen",fallen);
      if(!fallen)stage.style.removeProperty("--return-fade");
      uiAt=0;
    }
    if(fallen){
      const u=Math.min(1,Math.max(0,1-(s.respawnAt-s.time-.07)/.47));
      stage.style.setProperty("--return-fade",String(u*u*(3-2*u)));
    }
  }
  window.addEventListener("pagehide",()=>ordinaryGame.save());
  // A discarded journal must never be written back by another tab or by Back.
  function restoreJournal(){
    ordinaryGame.abandonSave();
    location.reload();
  }
  window.addEventListener("pageshow",e=>{if(e.persisted)restoreJournal();});
  window.addEventListener("storage",e=>{
    if(e.key===Grande.storage+"save"&&e.newValue===null)restoreJournal();
  });

  // Keep destination buttons in place so map selection preserves focus and scroll.
  for (const island of [...Coast.islands].sort((a,b)=>Coast.zones[a.id]-Coast.zones[b.id])) {
    const hunt = bosses.find(site => site.home === island.id) || Coast.sites.find(site => site.home === island.id);
    const resource = Coast.resources[hunt.loot];
    const button = document.createElement("button");
    button.className = "zone-card";
    button.dataset.region = island.id;
    button.style.setProperty("--isle-color", island.id === "port" ? "#c6d9b6" : resource.color);
    button.innerHTML = `<span class="zone-glyph" aria-hidden="true">${island.icon}</span>
      <span class="zone-copy"><strong>${island.name}</strong><small>${island.id==="port"?"潮鸣浅滩":island.id==="guild"?"联合工会":island.survey||region?.id===island.id?(Coast.waypoints.find(w=>w.home===island.id)?.name||"") :resource.name}</small></span><span class="zone-state"></span>`;
    by("zone-list").append(button);
  }

  function listHunts(){
    const distance=m=>Math.hypot(p.x-m.x,p.z-m.z);
    const alive=s.mobs.filter(m=>m.site.home===s.localZone&&game.available(m)&&(!m.group||m.group.find(b=>!b.dead)===m))
      .sort((a,b)=>Number(game.currentHunt(b))-Number(game.currentHunt(a))||distance(a)-distance(b));
    const seen=new Set();
    s.huntList=alive.filter(m=>{
      if(!m.site.nearRoute&&!m.site.resource&&m.site.role!=="supply"||m===s.tracked||game.currentHunt(m))return true;
      if(seen.has(m.site.loot))return false;
      seen.add(m.site.loot);return true;
    });
    by("hunt-list").replaceChildren(...s.huntList.map((mob,j)=>{
      const btn=document.createElement("button"), site=mob.site;
      btn.type="button";btn.dataset.hunt=site.id;btn.className="zone-card";
      btn.style.setProperty("--isle-color",game.currentHunt(mob)?"#ffda85":Coast.resources[site.loot].color);
      btn.innerHTML=`<span class="zone-glyph">${j+1}</span><span class="zone-copy"><strong>${site.resource?"":TideMarks.crest(site.element)}${site.name}</strong><small>${shore.prize(game,mob)}</small></span><span class="zone-state">${Math.ceil(distance(mob))} m</span>`;
      btn.onclick=()=>selectHunt(site.id);
      return btn;
    }));
  }

  function selectHunt(id){
    const mob=s.huntList.find(m=>m.site.id===id)||s.huntList[0];
    if(!mob){
      selected=null;by("dest-name").textContent="猎场休整";
      by("dest-note").textContent="暂无猎物";by("depart").disabled=true;return;
    }
    selected=mob.site.id;
    for(const button of by("hunt-list").children)button.setAttribute("aria-pressed",button.dataset.hunt===selected);
    by("dest-name").textContent=mob.site.name;
    by("dest-note").textContent=shore.prize(game,mob);
    by("dest-exits").replaceChildren();by("depart").disabled=false;
    by("depart").textContent="标记猎物";by("explore").textContent="返回猎场";
  }
  function selectZone(id) {
    if(s.localAtlas){selectHunt(id);return;}
    selected = id;
    const island = Coast.islands.find(i => i.id === id);
    const current = Coast.district(p.x, p.z).id;
    for (const button of by("zone-list").children) {
      const region = button.dataset.region;
      button.setAttribute("aria-pressed", region === id);
      button.querySelector(".zone-state").textContent = region === current ? "所在" : !game.canTravel(region) ? "封锁" : "";
    }
    for (const button of tags.children) {
      button.setAttribute("aria-pressed", button.dataset.zone === id);
      button.classList.toggle("locked", !game.canTravel(button.dataset.zone));
    }
    by("dest-name").textContent = island.name;
    const locked = !game.canTravel(id);
    const missing = sealSites.filter(site => !s.defeated[site.id]).map(site => site.name.replace("V血·", ""));
    const guard=s.mobs.find(m=>m.site.gate===s.stage);
    by("dest-note").textContent=locked?(guard?"先击败"+guard.site.name+"，开放下一片猎区。":"尚需讨伐"+missing.join("、")+"，取得印记。"):island.text;
    const exits = Coast.bridges.filter(b => b.from === id || b.to === id);
    by("dest-exits").replaceChildren(...exits.map(b => {
      const next=Coast.byId.get(b.from===id?b.to:b.from),button=document.createElement("button");
      button.type="button";button.dataset.next=next.id;button.textContent=b.name+" → "+next.name;
      return button;
    }));
    const busy=game.inCombat()||s.travel;
    by("depart").disabled=!!(locked||busy);
    by("depart").textContent=locked?"尚未开通":busy?(s.travel?"传送中":"交战中"):
      current===id?"返回营地":"折跃至"+island.name;
  }
  by("tab-growth").onclick=()=>build.open("gear");
  by("tab-deck").onclick=()=>build.open("deck",s.deck.length);
  by("tab-zones").onclick=()=>by("ledger-body").scrollTop=0;

  let chartPointer=null;
  function chartZoom(delta){
    const scale=view.zoomChart(delta);
    by("chart-out").disabled=scale<=1;
    by("chart-in").disabled=scale>=6;
  }
  function showChart(wide){
    document.body.classList.toggle("chart-wide",wide);
    by("chart-wide").textContent=wide?"显示列表":"展开地图";
    by("chart-wide").setAttribute("aria-pressed",String(wide));
    view.resize();
  }
  by("chart-wide").onclick=()=>showChart(!document.body.classList.contains("chart-wide"));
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
  function setMode(openAtlas,local=true){
    chartPointer=null;showChart(false);chartZoom(0);
    clearInput();atlas=openAtlas;s.running=!openAtlas&&!gmUI?.isOpen;
    document.body.classList.toggle("atlas",openAtlas);
    by("show-map").setAttribute("aria-expanded",String(openAtlas));
    by("show-map").setAttribute("aria-label",openAtlas?"返回猎场":"打开海图与配卡");
    by("show-map").title=openAtlas?"返回猎场 (M)":"海图与配卡 (M)";
    document.body.classList.toggle("playing",!openAtlas);
    document.body.classList.toggle("port-atlas",openAtlas&&local);
    if(!openAtlas){canvas.focus({preventScroll:true});return;}
    s.localZone=game.zone();
    s.localAtlas=local;
    const island=Coast.byId.get(s.localZone);
    by("sail").textContent=local?"世界地图":"当地猎物";
    by("zone-list").hidden=local;by("hunt-list").hidden=!local;
    by("tab-zones").textContent=local?"当地猎物":"世界地图";
    document.querySelector(".masthead h1").textContent=local?island.name:"格朗德";
    document.querySelector("#zone-panel h2").textContent=local?"收益与目标":"目的地";
    by("explore").textContent="返回猎场";
    by("atlasTier").textContent=s.worldTier;
    by("atlasTier").parentElement.hidden=s.stage<5;
    const signals=Coast.waypoints.filter(a=>a.home===island.id);
    by("atlas-seals").textContent=!local?"同角色跨区保留养成":signals.length?
      "信标 "+signals.filter(a=>s.beacons[a.id]).length+" / "+signals.length:"第 "+Coast.zones[island.id]+" 区";
    by("ledger-body").scrollTop=0;
    by("destination").hidden=by("depart").hidden=by("sail").hidden=false;
    if(local)listHunts();
    selectZone(local?game.objective().target?.site.id:s.localZone);
    by("tab-zones").focus({preventScroll:true});
  }

  by("sail").onclick = ()=>setMode(true,!s.localAtlas);
  by("depart").onclick = () => {
    if(s.localAtlas) {
      s.tracked=s.huntList.find(m=>m.site.id===selected) || null;
      setMode(false);return;
    }
    if (game.warpToZone(selected)) setMode(false);
  };
  by("explore").onclick = () => setMode(false);
  by("show-map").onclick = () => setMode(!atlas);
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
    by("dest-note").textContent=name+" · "+(!s.beacons[id]?"尚未点亮":game.inCombat()?"脱战后可传送":"暂不可传送");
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
  // The two circles share one gesture target. The large one always represents
  // the equipped weapon. Commit at most once, on release, even after a reversal.
  by("primary-arm").innerHTML=GrandeInsignia.weapon(Grande.primary);
  by("secondary-arm").innerHTML=GrandeInsignia.weapon(Grande.secondary);
  const equippedSide=()=>Number(s.weapon===Grande.secondary);
  function showWeapon(){
    const stance=Grande.ric?(p.domain?"trick":p.territory?"blade":p.hasteTime>0?"ice":""):"";
    const single=!game.ownsWeapon(Grande.secondary);
    weapon.hidden=single&&!stance;
    if(weapon.dataset.stance!==stance){
      resetSwap();
      weapon.dataset.stance=stance;
      weapon.disabled=!!stance;
      by("primary-arm").innerHTML=GrandeInsignia.weapon(p.domain?"wand":Grande.primary);
      weapon.dataset.active="";
    }
    if(weapon.hidden||weapon.dataset.active===s.weapon)return;
    const side=equippedSide(),next=side?Grande.primary:Grande.secondary;
    weapon.dataset.active=s.weapon;
    weapon.dataset.side=side;
    weapon.style.setProperty("--slide",side);
    weapon.setAttribute("aria-label",stance?"当前"+game.stats().weapon.name+"，效果结束后恢复切换":
      "当前"+game.weapons[s.weapon].name+"，横滑切换至"+game.weapons[next].name);
  }
  function cycleWeapon(back=false){
    if(!game.ownsWeapon(Grande.secondary)||!s.running||atlas||cardPointer||weaponDrag)return;
    const next=back&&s.previousWeapon&&s.previousWeapon!==s.weapon&&game.ownsWeapon(s.previousWeapon)?
      s.previousWeapon:s.weapon===Grande.primary?Grande.secondary:Grande.primary;
    if(game.switchWeapon(next))showWeapon();
    canvas.focus({preventScroll:true});
  }
  function resetSwap(e){
    const a=weaponDrag;
    if(!a||e&&a.id!==e.pointerId)return;
    weaponDrag=null;
    weapon.classList.remove("dragging");
    weapon.style.setProperty("--slide",equippedSide());
    if(weapon.hasPointerCapture(a.id))weapon.releasePointerCapture(a.id);
  }
  function dragWeapon(e){
    const a=weaponDrag;
    if(!a||e.pointerId!==a.id)return false;
    const dx=Math.abs(e.clientX-a.x),dy=Math.abs(e.clientY-a.y);
    if(dy>10&&dy>dx){resetSwap(e);return false;}
    const fraction=dx>dy*1.35?Math.min(1,Math.max(0,(dx-4)/(a.threshold-4))):0;
    weapon.style.setProperty("--slide",a.from?1-fraction:fraction);
    return fraction===1&&a.from===equippedSide();
  }
  weapon.addEventListener("pointerdown",e=>{
    if(e.button!==0||weaponDrag||cardPointer||s.aim||!s.running||atlas||weapon.hidden)return;
    e.preventDefault();
    weaponDrag={id:e.pointerId,x:e.clientX,y:e.clientY,from:equippedSide(),
      threshold:Math.max(22,Math.min(32,weapon.getBoundingClientRect().width*.26))};
    weapon.classList.add("dragging");
    weapon.setPointerCapture(e.pointerId);
  });
  weapon.addEventListener("pointermove",dragWeapon);
  weapon.addEventListener("pointerup",e=>{
    const change=dragWeapon(e);
    resetSwap(e);
    if(change)cycleWeapon();
  });
  weapon.addEventListener("pointercancel",resetSwap);
  weapon.addEventListener("lostpointercapture",resetSwap);
  weapon.addEventListener("click",e=>{
    // Only keyboard and assistive activation. A pointer tap is deliberately inert.
    if(e.detail===0&&!e.pointerType)cycleWeapon();
  });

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
  by("reset-gear").onclick=showReset;
  by("btnResetSave").onclick=()=>{if(game.gm)restartTrial(initialProfile);};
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

  by("zone-list").onclick = e => {
    const z = e.target.closest("[data-region]");
    if (z) selectZone(z.dataset.region);
  };
  by("dest-exits").onclick = e => {
    const next=e.target.closest("[data-next]");
    if(next){
      selectZone(next.dataset.next);
      by("zone-list").querySelector('[data-region="'+selected+'"]').scrollIntoView({block:"nearest"});
      tags.querySelector('[data-zone="'+selected+'"]').focus({preventScroll:true});
    }
  };
  tags.onclick = e => {
    const z = e.target.closest("[data-zone]");
    if (z) {
      showChart(false);
      if(s.localAtlas){
        selectHunt(z.dataset.hunt);
        by("hunt-list").querySelector('[data-hunt="'+selected+'"]')?.scrollIntoView({block:"nearest"});
        return;
      }
      selectZone(z.dataset.zone);
      by("zone-list").querySelector(`[data-region="${selected}"]`).scrollIntoView({ block: "nearest" });
    }
  };

  const orbPips = list => list.map(k => `<i class="pip ${k}"></i>`).join("");
  // Cards stay mounted during a gesture, including a kill that opens another slot.
  for(const i of Rift.order){
    const sk=Rift.skills[i];
    const btn=document.createElement("button");
    btn.className="skill";btn.hidden=true;btn.dataset.skill=i;btn.style.setProperty("--skill-color",sk.tint);
    btn.innerHTML=`${TideMarks.portrait(i)}
      <span class="sk-cost" data-cost="${sk.cost.length}">${orbPips(sk.cost)}</span><b class="sk-name">${sk.name}</b>`;
    by("skillbar").append(btn);
  }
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
  const lab=createSpellEditor({
    dialog:by("spell-editor"),game:()=>game,
    pause(){wasRunning=s.running;clearInput();s.running=false;},
    resume(){s.running=wasRunning;},
    apply(stored,practice,patch){
      // Patch only changed base fields. Never restart a run or replace inventory.
      ordinaryGame.applyBalance(patch);
      trialGame?.applyBalance(patch);
      if(game!==ordinaryGame&&game!==trialGame)game.applyBalance(patch);
      if(Object.keys(patch).length){
        gmUI?.syncBase(patch,initialProfile);
        Object.assign(initialProfile,patch);
        if(!CoastTuning.save(initialProfile))stored=false;
      }
      for(const el of bar.querySelectorAll("[data-skill]")){
        const sk=Rift.skills[+el.dataset.skill],row=el.querySelector(".sk-cost");
        row.dataset.cost=sk.cost.length;row.innerHTML=orbPips(sk.cost);
      }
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
        if(atlas&&s.localAtlas){listHunts();selectHunt(selected);}
        if(gmUI?.isOpen)gmUI.refresh();
      }
      renderDeck();uiAt=0;gmRedraw=true;
      game.news(!stored?"本次已应用，浏览器未能保存":practice?(practice.weapon&&practice.index==null?"GM 试打 · "+game.stats().weapon.name+" · F3 继续调校":"GM 试打 · 首槽免耗 · F3 继续调校"):"战斗配置已保存");
    }
  });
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
    if(story.active){
      if(!e.repeat&&[" ","enter","f","escape"].includes(k)){e.preventDefault();story.advance();}
      return;
    }
    if(k==="f"&&!atlas&&!game.gm&&!lab.isOpen&&!buildView.open){story.talk();return;}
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
    if(k===" "&&e.target.closest?.("summary,a"))return;
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
      e.preventDefault();
      keys.add(k);
      keyVector();
      if (k === " " && !e.repeat) game.roll();
    }
    if(!e.repeat&&(k==="x"||k==="z"))cycleWeapon(k==="z");
    if (game.gm?.flags.legacyDrive&&!e.repeat && !cardPointer && ["q","e","r"].includes(k)) game.drive(Rift.palette["qer".indexOf(k)]);
    if (!e.repeat && !cardPointer && ["1", "2", "3", "4"].includes(k))quick(s.deck[Number(k)-1]);
  });
  window.addEventListener("keyup", e => { if (!gmUI?.isOpen) { keys.delete(e.key.toLowerCase()); keyVector(); } });
  window.addEventListener("blur", clearInput);

  canvas.addEventListener("pointerdown", e => {
    if (gmUI?.isOpen || atlas || stick || e.button !== 0) return;
    stick = { id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dz:0,
      flick:Rift.flick(e.clientX,e.clientY,e.timeStamp,{ms:CoastBalance.live.motion.flickTime,pixels:CoastBalance.live.motion.flickDistance}) };
    canvas.setPointerCapture(e.pointerId);
    const j = by("joystick");
    j.style.display = "block";
    const r=canvas.getBoundingClientRect();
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
  function hideAim(){
    pad.hidden=cancel.hidden=true;
    cancel.classList.remove("inside");document.body.classList.remove("aiming","cancelling");
  }
  function cancelAim(e){
    if(!cardPointer||e&&cardPointer.id!==e.pointerId)return;
    const {id,button}=cardPointer;
    s.aim=null;cardPointer=null;hideAim();
    if(button.hasPointerCapture(id))button.releasePointerCapture(id);
  }
  function quick(i){
    if(game.begin(i))game.cast(s.aim.x,s.aim.z);
  }
  function missingLabel(missing){
    return [...new Set(missing)].map(e=>{
      const n=missing.filter(c=>c===e).length;
      return (n>1?n:"")+Rift.elements[e];
    }).join("、")+"珠";
  }
  bar.addEventListener("pointerdown",e=>{
    const el=e.target.closest("[data-skill]");
    if(!el||cardPointer||weaponDrag||e.button!==0||atlas||!s.running)return;
    e.preventDefault();
    const i=+el.dataset.skill;
    if(!game.canCast(i)){game.news("还缺 "+missingLabel(game.missingOrbs(i)));return;}
    cardPointer={id:e.pointerId,i,button:el,x:e.clientX,y:e.clientY,moved:false};
    el.setPointerCapture(e.pointerId);
  });
  function aimAt(e){
    const a=cardPointer;
    if(!a||e.pointerId!==a.id)return;
    const dx=e.clientX-a.x,dz=e.clientY-a.y,d=Math.hypot(dx,dz);
    if(!a.moved){
      if(d<=CoastBalance.live.motion.aimStart)return;
      if(!game.begin(a.i)){cancelAim();return;}
      a.moved=true;
      pad.hidden=cancel.hidden=false;
      const surface=canvas.getBoundingClientRect();
      pad.style.width="";
      a.radius=pad.offsetWidth*.5*CoastBalance.live.motion.aimReach/100;
      pad.style.width=(a.radius*2)+"px";
      a.project=view.groundScale();
      a.bottom=surface.bottom-a.y;
      pad.style.left=a.x-surface.left+"px";pad.style.top=a.y-surface.top+"px";
      document.body.classList.add("aiming");
      const r=cancel.getBoundingClientRect();
      a.center={x:r.left+r.width/2,y:r.top+r.height/2,r:r.width/2};
    }
    if(!s.aim){cancelAim();return;}
    const c=a.center;
    const inside=Math.hypot(e.clientX-c.x,e.clientY-c.y)<=c.r*(s.aim.cancel?1.12:1);
    s.aim.cancel=inside;cancel.classList.toggle("inside",inside);
    document.body.classList.toggle("cancelling",inside);
    const ratio=Math.min(1,a.radius/(d||1));
    pad.firstElementChild.style.transform="translate("+dx*ratio+"px,"+dz*ratio+"px)";
    // Preserve direction in the inner dead zone. On a bottom-row card
    // there can be less than a thumb's travel left below the touch point.
    if(d<6||inside)return;
    const radius=dz>0?Math.min(a.radius,Math.max(30,a.bottom-6)*d/dz):a.radius;
    const gain=Rift.drag(dx,dz,radius,a.project);
    const v=view.groundVector(gain.x,gain.z);
    game.aimVector(v.x,v.z);
  }
  bar.addEventListener("pointermove",aimAt);
  bar.addEventListener("pointerup",e=>{
    aimAt(e);
    if(!cardPointer||e.pointerId!==cardPointer.id)return;
    const {moved,i}=cardPointer;
    if(!moved)quick(i);
    else if(s.aim&&!s.aim.cancel)game.cast(s.aim.x,s.aim.z);
    cancelAim(e);
  });
  bar.addEventListener("pointercancel",cancelAim);
  bar.addEventListener("lostpointercapture",cancelAim);
  bar.addEventListener("click",e=>{
    const el=e.target.closest("[data-skill]");
    if(el&&e.detail===0&&!atlas&&!cardPointer)quick(+el.dataset.skill);
  });
  let lastInventory="",orbSerial=-1;
  function renderDeck(){
    const inventory=[s.orbSerial,s.orbs.join(","),s.deck.join(","),s.orbCapacity,s.slots,game.gm?.flags.freeCast].join("|");
    if(lastInventory===inventory)return;
    lastInventory=inventory;
    const stock=game.counts();
    by("play-hud").dataset.slots=s.slots;
    bar.dataset.equipped=s.deck.length;
    const beads=by("beads"),slots=game.orbSlots(),ordered=slots.map(i=>s.orbs[i]);
    const gained=orbSerial>=0&&s.orbSerial>orbSerial;
    if(gained&&s.ejected){
      // The oldest bead may be anywhere on the strip. Fade it at its former position.
      const ghost=beads.querySelector(".pip."+s.ejected);
      if(ghost){
        const left=beads.offsetLeft+ghost.offsetLeft,top=beads.offsetTop+ghost.offsetTop,width=ghost.offsetWidth;
        ghost.className="pip departing "+s.ejected;
        ghost.removeAttribute("data-queue");
        Object.assign(ghost.style,{left:left+"px",top:top+"px",width:width+"px"});
        beads.parentElement.append(ghost);
        ghost.onanimationend=ghost.onanimationcancel=()=>ghost.remove();
      }
    }
    beads.innerHTML=orbPips(ordered.concat(Array(s.orbCapacity-slots.length).fill("empty")));
    beads.setAttribute("aria-label",ordered.map(e=>e==="prism"?"虹":Rift.elements[e]).join(" ")+" "+slots.length+"/"+s.orbCapacity);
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
      const sk=Rift.skills[i],missing=game.missingOrbs(i,stock),ready=game.canCast(i);
      el.classList.toggle("locked",!ready);el.setAttribute("aria-disabled",!ready);
      const hint=ready?sk.role:"缺 "+missingLabel(missing);
      const left={...stock};
      el.querySelectorAll(".sk-cost i").forEach((pip,j)=>{
        const e=sk.cost[j],match=left[e]>0,usePrism=!match&&left.prism>0;
        if(match)left[e]--;else if(usePrism)left.prism--;
        pip.classList.toggle("filled",ready||match||usePrism);
        pip.classList.toggle("wild",usePrism);
      });
      el.title=sk.name;el.setAttribute("aria-label",(slot+1)+" "+sk.name+" "+hint);
    }
  }
  function hud(now) {
    renderDeck();
    showWeapon();
    const badge=by("field-law"),law=game.stats().law;
    const text=[({mist:"✦ 紫雾",clear:"✧ 净雾",wet:"≋ 潮湿"})[law],
      p.domain?"诡弹 "+Math.ceil(p.domain.until-s.time):Grande.ric&&p.hasteTime>0?"寒渊 "+Math.ceil(p.hasteTime):s.tide?"逆流":""].filter(Boolean).join(" · ");
    if(badge.textContent!==text){badge.hidden=!text;badge.textContent=text;badge.dataset.law=law||"";}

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
  function rememberTrial(active) {
    try {
      if (active) sessionStorage.setItem(sessionKey,"1");
      else sessionStorage.removeItem(sessionKey);
    } catch {}
  }
  function switchGame(next, showAtlas) {
    clearInput();
    game.state.running=false;
    game=next; s=game.state; p=s.player;
    window.__COAST_GAME__=game;
    shownZone=null;updateRegion();
    lastInventory=null;orbSerial=-1;
    uiAt=msgUntil=bannerUntil=0;
    by("status-msg").textContent=""; by("awakening-banner").hidden=true;
    by("btnResetSave").hidden=!game.gm;
    by("reset-gear").textContent=game.gm?"按配置重开试跑":resetLabel;
    runCamera.hidden=false;
    for (const btn of [by("open-gm"),by("atlas-gm")]) {
      btn.textContent=btn.id==="open-gm"?"GM":game.gm?"GM 试跑中":"GM 调试";
      btn.classList.toggle("trial",!!game.gm);
    }
    setMode(showAtlas);
    gmRedraw=true;
  }
  function openGM() {
    gmUI??=createCoastGM({current:()=>game,resume:resumeTrial,leave:leaveTrial,restart:restartTrial,
      invalidate:()=>{gmRedraw=true;uiAt=0;}});
    const fresh=!game.gm;
    if (fresh) {
      ordinaryAtlas=atlas ? { zone: selected, local:s.localAtlas,
        scroll: by("ledger-body").scrollTop } : null;
      if (!trialGame) trialGame=Expedition.create({trialProfile:initialProfile});
      switchGame(trialGame,false);
    } else if (atlas) setMode(false);
    clearInput();
    s.running=false;
    rememberTrial(true);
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
      by("ledger-body").scrollTop=ordinaryAtlas.scroll;
      by("atlas-gm").focus({preventScroll:true});
    }
  }
  function restartTrial(profile) {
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
    for(const run of new Set([ordinaryGame,trialGame,game]))run?.applyBalance(patch,true);
    gmUI?.syncBase(patch,initialProfile);Object.assign(initialProfile,patch);
    lab.refreshTables();
    if(buildView.open)build.refresh();
    if(gmUI?.isOpen)gmUI.refresh();
    if(atlas&&s.localAtlas){listHunts();selectHunt(selected);}
    for(const el of bar.querySelectorAll("[data-skill]")){
      const sk=Rift.skills[+el.dataset.skill],row=el.querySelector(".sk-cost");
      el.style.setProperty("--skill-color",sk.tint);el.querySelector(".sk-name").textContent=sk.name;
      row.dataset.cost=sk.cost.length;row.innerHTML=orbPips(sk.cost);
    }
    weapon.dataset.active="";lastInventory=null;renderDeck();showWeapon();
    uiAt=0;gmRedraw=true;
  }});
  by("open-gm").onclick=by("atlas-gm").onclick=openGM;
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
        if(atlas&&s.localAtlas){listHunts();selectHunt(selected);}
        uiAt=0;gmRedraw=true;
      }
    }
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
        if(!by("loading").hidden){by("loading").hidden=true;performance.mark("grande-first-frame");}
      }
      story.update(!fallen&&game===ordinaryGame&&!atlas&&!gmUI?.isOpen);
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
