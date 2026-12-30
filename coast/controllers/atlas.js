"use strict";

// The map owns the selected destination and camera gestures. The session
// owns whether we are on the map and which game is being inspected.
function createCoastAtlas({session,view}){
  const {current,setMode}=session;
  const by=id=>document.getElementById(id);
  const canvas=by("terrain"),tags=by("tags"),pins=by("beacon-pins"),mapButton=by("show-map");
  const picker=by("chart-region"),menu=by("chart-menu"),places=by("chart-places"),travel=by("depart");
  let selected=current().zone(),mapOpen=false;
  const nameOf=(id,world)=>id==="guild"?"联合工会":world.byId.get(id).name;
  // localZone is the map legend, never the hero's physical district.
  // Browsing a district never moves the player or lights a beacon.
  function selectZone(id){
    const game=current(),s=game.state,{world}=game.catalogue;
    if(!world.byId.has(id))return;
    selected=id;
    if(s.localAtlas)s.localZone=id;
    const name=nameOf(id,world);
    by("chart-name").textContent=name;
    picker.setAttribute("aria-label","选择地区，当前查看"+name);
    const busy=game.inCombat()||s.travel,locked=!game.canTravel(id);
    travel.hidden=s.localAtlas&&game.zone()===id;
    travel.disabled=!!(locked||busy);
    travel.textContent=locked?"折跃未开放":busy?(s.travel?"传送中":"交战中"):
      game.zone()===id?"返回营地":"折跃至"+name;
  }
  function hideMenu(){
    menu.hidden=true;picker.setAttribute("aria-expanded","false");
  }
  const coordinates=globalThis.CoastCoordinates?.connect?.({session,view,selectZone,hideMenu});
  // Mobile browsers may suppress a click immediately after a brisk pan.
  // Accept a short touch on the same tool once, ignoring its later click.
  // This also rejects clicks falling through the compass onto Close.
  let handledTouch=null;
  document.body.addEventListener("pointerdown",()=>{handledTouch=null;},true);
  document.body.addEventListener("click",e=>{
    // Closing the chart on pointerup reveals the bead rack below it.
    // Chrome can retarget the compatibility click to that newly visible
    // button. A fresh press or keyboard activation must still go through.
    const tap=handledTouch;handledTouch=null;
    if(!tap||!e.detail||e.timeStamp-tap.timeStamp>700||
        Math.hypot(e.clientX-tap.clientX,e.clientY-tap.clientY)>=10)return;
    e.preventDefault();e.stopImmediatePropagation();
  },true);
  function tool(button,run){
    let down=null;
    button.onpointerdown=e=>{down=e.button===0?e:null;};
    button.onpointercancel=()=>{down=null;};
    button.onpointerup=e=>{
      if(e.pointerType!=="touch"||down?.pointerId!==e.pointerId)return;
      const start=down;down=null;
      if(Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<9){
        handledTouch=e;run();
      }
    };
    button.onclick=e=>{
      if(e?.detail&&!down)return;
      down=null;run();
    };
  }
  tool(picker,()=>{
    if(!menu.hidden){hideMenu();return;}
    coordinates?.reset();
    const game=current(),{world}=game.catalogue;
    const chapter=([id,isle])=>id==="port"||id==="guild"||!!isle.survey;
    const order=[...world.byId].sort((a,b)=>Number(chapter(b))-Number(chapter(a)));
    const buttons=order.map(([id])=>{
      const item=document.createElement("button");
      item.type="button";item.dataset.region=id;item.textContent=nameOf(id,world);
      item.setAttribute("aria-pressed",String(selected===id));
      if(id===game.zone())item.dataset.here="";
      else if(!game.canTravel(id)){
        item.dataset.locked="";
        item.setAttribute("aria-label",item.textContent+"，仅可查看");
      }
      return item;
    });
    places.replaceChildren(...buttons);
    menu.hidden=false;picker.setAttribute("aria-expanded","true");
    const active=buttons.find(b=>b.dataset.region===selected);
    active?.focus({preventScroll:true});active?.scrollIntoView({block:"nearest"});
  });
  by("atlas").addEventListener("keydown",e=>{
    if(menu.hidden||e.key!=="Escape")return;
    e.preventDefault();e.stopPropagation();hideMenu();picker.focus({preventScroll:true});
  });
  function browse(id,local){
    hideMenu();
    if(current().state.localAtlas!==local)setMode(true,local);
    selectZone(id);
    if(local)chartZoom(0,id,true);
    picker.focus({preventScroll:true});
  }
  places.onclick=e=>{
    const id=e.target.closest("[data-region]")?.dataset.region;
    if(session.atlas&&id)browse(id,true);
  };
  let mapHintTimer;
  function mapHint(message){
    const el=by("map-hint");
    el.textContent=message;el.hidden=false;
    clearTimeout(mapHintTimer);
    mapHintTimer=setTimeout(()=>el.hidden=true,1800);
  }
  let chartPointer=null,dragged=false;
  function chartZoom(delta,id,near=false){
    hideMenu();
    if(chartPointer)dragged=true;
    if(delta)coordinates?.leave();
    else coordinates?.reset();
    const scale=view.zoomChart(delta,id,near);
    by("chart-out").disabled=scale<=1;
    by("chart-in").disabled=scale>=6;
  }
  function locatePlayer(){
    const {x,z}=current().state.player;
    view.centerChart({x,z,mapY:view.ground(x,z)});
  }
  tool(by("chart-fit"),()=>{
    const game=current();
    selectZone(game.zone());
    chartZoom(0,game.state.localAtlas?selected:null);
    if(game.state.localAtlas)locatePlayer();
  });
  tool(by("chart-in"),()=>chartZoom(.42));
  tool(by("chart-out"),()=>chartZoom(-.42));
  // A pan can start on an island name or a beacon. Do not let the
  // synthetic click at release turn that gesture into a teleport.
  for(const layer of [canvas,tags,pins]){
    layer.addEventListener("pointerdown",e=>{
      if(!session.atlas||session.gmOpen||e.button!==0)return;
      if(chartPointer){dragged=true;return;}
      const owner=e.target.closest?.("button")||canvas;
      coordinates?.leave();
      dragged=!menu.hidden;hideMenu();
      chartPointer={owner,id:e.pointerId,x:e.clientX,y:e.clientY,empty:e.target===canvas&&e.isPrimary!==false};
      owner.setPointerCapture(e.pointerId);
    });
    layer.addEventListener("pointermove",e=>{
      if(!session.atlas)return;
      if(!chartPointer){
        if(layer===canvas&&menu.hidden&&!session.gmOpen&&!e.buttons&&e.pointerType==="mouse")coordinates?.hover(e);
        return;
      }
      if(chartPointer.id!==e.pointerId)return;
      const dx=e.clientX-chartPointer.x,dy=e.clientY-chartPointer.y;
      if(!dragged&&dx*dx+dy*dy<36)return;
      dragged=true;
      const id=view.dragChart(dx,dy);
      if(id&&id!==selected)selectZone(id);
      chartPointer.x=e.clientX;chartPointer.y=e.clientY;
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"])
      layer.addEventListener(type,e=>{
        if(e.pointerId!==chartPointer?.id)return;
        const tap=type==="pointerup"&&session.atlas&&!session.gmOpen&&chartPointer.empty&&
          !dragged&&Math.hypot(e.clientX-chartPointer.x,e.clientY-chartPointer.y)<6;
        clear();
        if(tap)coordinates?.pick(e);
      });
  }
  canvas.addEventListener("pointerleave",()=>coordinates?.leave());
  const chartClose=by("chart-close");
  function renderMap(openAtlas,local){
    const opening=openAtlas&&!mapOpen,s=current().state;
    mapOpen=openAtlas;
    clear();hideMenu();by("map-hint").hidden=true;
    document.body.classList.toggle("atlas",openAtlas);
    mapButton.setAttribute("aria-expanded",String(openAtlas));
    document.body.classList.toggle("playing",!openAtlas);
    document.body.classList.toggle("port-atlas",openAtlas&&local);
    coordinates?.show(openAtlas);
    view.resize();
    if(!openAtlas){
      selected=current().zone();s.localZone=selected;
      canvas.focus({preventScroll:true});return;
    }
    selectZone(s.localZone);
    chartZoom(0,local?selected:null);
    if(opening&&local)locatePlayer();
    by("chart-scope").textContent=local?"世界地图":"地区地图";
    const fit=by("chart-fit");
    fit.title=local?"回到我的位置":"复位全图";fit.setAttribute("aria-label",fit.title);
    chartClose.focus({preventScroll:true});
  }

  tool(chartClose,()=>setMode(false));
  tool(by("sail"),()=>browse(selected,!current().state.localAtlas));
  travel.onclick=()=>{
    const game=current();
    if(!session.atlas||travel.disabled||travel.hidden||!menu.hidden)return;
    if(game.canTravel(selected)&&!game.inCombat()&&!game.state.travel&&game.warpToZone(selected))setMode(false);
  };
  mapButton.onclick=e=>{if(!e.detail&&!e.pointerType)setMode(!session.atlas);};
  by("beacon-use").onclick=()=>{
    const game=current(),s=game.state;
    if(s.running&&!s.travel&&!game.inCombat())setMode(true);
  };
  pins.onclick=e=>{
    const game=current(),s=game.state;
    const id=e.target.closest("[data-beacon]")?.dataset.beacon;
    if(!id||!session.atlas||!s.localAtlas||dragged&&e.detail)return;
    const beacon=game.catalogue.world.waypoints.find(a=>a.id===id);
    if(beacon?.home!==s.localZone)return;
    if(game.teleport(id)){setMode(false);return;}
    mapHint(beacon.name+" · "+(!s.beacons[id]?"尚未点亮":game.inCombat()?"脱战后可传送":"暂不可传送"));
  };
  tags.onclick=e=>{
    if(dragged&&e.detail)return;
    const zone=e.target.closest("[data-zone]");
    if(zone&&session.atlas&&!current().state.localAtlas)browse(zone.dataset.zone,true);
  };

  function clear(){
    if(chartPointer?.owner.hasPointerCapture(chartPointer.id))chartPointer.owner.releasePointerCapture(chartPointer.id);
    chartPointer=null;
  }
  return {render:renderMap,zoom:chartZoom,clear,
    get selected(){return selected;},
    refresh(){if(session.atlas)selectZone(selected);},
    restore(id){browse(id,current().state.localAtlas);chartClose.focus({preventScroll:true});}
  };
}
