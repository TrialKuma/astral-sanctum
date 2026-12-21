"use strict";

// The map owns the selected destination and camera gestures. The session
// owns whether we are on the map and which game is being inspected.
function createCoastAtlas({session,view}){
  const {current,setMode}=session;
  const by=id=>document.getElementById(id);
  const canvas=by("terrain"),tags=by("tags"),mapButton=by("show-map");
  let selected=current().zone();
  // The local chart is observational. Only beacons and world destinations
  // are actionable. A map visit never changes the current quest.
  function selectZone(id){
    const game=current(),s=game.state,{world}=game.catalogue;
    if(s.localAtlas||!world.byId.has(id))return;
    selected=id;
    const travel=by("depart"),name=id==="guild"?"联合工会":world.byId.get(id).name;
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
    if(!session.atlas||chartPointer||session.gmOpen||e.button!==0)return;
    chartPointer={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove",e=>{
    if(!session.atlas||chartPointer?.id!==e.pointerId)return;
    view.dragChart(e.clientX-chartPointer.x,e.clientY-chartPointer.y);
    chartPointer.x=e.clientX;chartPointer.y=e.clientY;
  });
  canvas.addEventListener("lostpointercapture",e=>{if(e.pointerId===chartPointer?.id)chartPointer=null;});
  const chartClose=by("chart-close");
  let pressedClose=false;
  function renderMap(openAtlas,local){
    const s=current().state;
    pressedClose=false;
    clear();chartZoom(0);by("map-hint").hidden=true;
    document.body.classList.toggle("atlas",openAtlas);
    mapButton.setAttribute("aria-expanded",String(openAtlas));
    document.body.classList.toggle("playing",!openAtlas);
    document.body.classList.toggle("port-atlas",openAtlas&&local);
    view.resize();
    if(!openAtlas){canvas.focus({preventScroll:true});return;}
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
  by("sail").onclick=()=>setMode(true,!current().state.localAtlas);
  by("depart").onclick=()=>{
    const game=current();
    if(!game.state.localAtlas&&game.warpToZone(selected))setMode(false);
  };
  mapButton.onclick=e=>{if(!e.detail&&!e.pointerType)setMode(!session.atlas);};
  by("beacon-use").onclick=()=>{
    const game=current(),s=game.state;
    if(s.running&&!s.travel&&!game.inCombat())setMode(true);
  };
  by("beacon-pins").onclick=e=>{
    const game=current(),s=game.state;
    const id=e.target.closest("[data-beacon]")?.dataset.beacon;
    if(!id||!session.atlas||!s.localAtlas)return;
    if(game.teleport(id)){setMode(false);return;}
    const name=game.catalogue.world.waypoints.find(a=>a.id===id)?.name||"";
    mapHint(name+" · "+(!s.beacons[id]?"尚未点亮":game.inCombat()?"脱战后可传送":"暂不可传送"));
  };
  tags.onclick=e=>{
    const zone=e.target.closest("[data-zone]");
    if(zone&&session.atlas&&!current().state.localAtlas)selectZone(zone.dataset.zone);
  };

  function clear(){
    if(chartPointer&&canvas.hasPointerCapture(chartPointer.id))canvas.releasePointerCapture(chartPointer.id);
    chartPointer=null;
  }
  return {render:renderMap,zoom:chartZoom,clear,
    get selected(){return selected;},
    refresh(){if(session.atlas&&!current().state.localAtlas)selectZone(selected);},
    restore(id){selectZone(id);chartClose.focus({preventScroll:true});}
  };
}
