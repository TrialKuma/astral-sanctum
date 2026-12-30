"use strict";

// Own the captured pointers, key state and timers for the lifetime of the
// playfield. Resolve the active game at dispatch, including after a GM swap.
function createCoastInput(controls){
  const {view,session,story,panels,chartZoom,orbPips,updateActions}=controls;
  const {settings,build,editor:lab}=panels;
  const {current,setMode,openGM,resumeTrial}=session;
  const by=id=>document.getElementById(id);
  const canvas=by("terrain"),mapButton=by("show-map"),bar=by("skillbar");
  const basicButton=by("basic"),rollButton=by("roll"),buildView=by("build-view");
  let stick=null,cardPointer=null,placeTouch=null;
  const keys = new Set();
  const runCamera=by("run-camera");
  function cameraLabel(){
    const label=view.closeUp?"切到远景 ":"切到近景 ";
    if(runCamera.firstChild.textContent!==label)runCamera.firstChild.textContent=label;
  }
  cameraLabel();
  by("open-settings")?.addEventListener("click",cameraLabel);
  runCamera.hidden=false;
  function changeDistance(delta){
    if(session.gmOpen)return;
    if(session.atlas)setMode(false);
    view.zoomRun(delta);cameraLabel();
    canvas.focus({preventScroll:true});
  }
  runCamera.onclick=()=>{settings.close();changeDistance(0);};
  canvas.addEventListener("wheel",e=>{
    if(session.gmOpen||e.ctrlKey||!e.deltaY)return;
    e.preventDefault();
    if(session.atlas){chartZoom(Math.sign(-e.deltaY)*.24);return;}
    changeDistance(Math.max(-.32,Math.min(.32,e.deltaY*(e.deltaMode ? .05 : .002))));
  },{passive:false});
  let orbit=null;
  // Portrait reserves just the upper-right corner for looking. A thumb
  // landing near the player or the skills should still start walking.
  // The compass and the dedicated telescope keep their own controls.
  // Each pointer owns its gesture until release, even if it crosses the HUD.
  const rightDrag=e=>e.pointerType==="mouse"&&e.button===2;
  function inLookArea(e,bounds){
    const x=e.clientX-bounds.left,y=e.clientY-bounds.top;
    const {width:w,height:h}=bounds;
    if(document.body.classList.contains("court-scope"))return y<h*.77||x>w*.48;
    if(w>h)return x>=w*.55&&y<h*.51;
    return x>=w*.60&&y<h*.40;
  }
  function startOrbit(e,box,owner=e.currentTarget){
    const secondary=rightDrag(e);
    if(orbit||(!current().state.running&&!session.atlas)||session.gmOpen||controls.fallen)return;
    if(e.button!==0&&(!secondary||session.atlas))return;
    if(secondary)e.preventDefault();
    const side=Math.min(box.width,box.height);
    orbit={id:e.pointerId,owner,secondary,x:e.clientX,y:e.clientY,turned:0,lifted:0,dragged:false,
      rate:Math.PI/Math.max(196,Math.min(440,.74*side)),
      pitchSpan:Math.max(92,Math.min(210,.29*side))};
    orbit.owner.setPointerCapture(orbit.id);
  }
  function turn(e){
    const o=orbit;
    if(!o||o.id!==e.pointerId)return;
    // With another mouse button held, releasing the right button sends
    // pointermove instead of pointerup. Stop at that release as well.
    if(o.secondary&&e.type==="pointermove"&&!(e.buttons&2)){endOrbit();return;}
    // Drag up to lower the boom and approach eye level, down to pull back.
    const dx=e.clientX-o.x,dy=e.clientY-o.y;
    if(!o.dragged){
      if(Math.hypot(dx,dy)<7)return;
      o.dragged=true;
      if(!session.atlas)document.body.classList.add("turning");
    }
    if(session.atlas)return;
    const pixels=Math.sign(dx)*Math.max(0,Math.abs(dx)-6);
    // Keep small vertical hand tremors out of a horizontal turn. Use
    // increments so reversing a drag at either stop responds immediately.
    const lift=Math.sign(dy)*Math.max(0,Math.abs(dy)-8);
    if(o.turned===pixels&&o.lifted===lift)return;
    view.orbit((o.turned-pixels)*o.rate,current().state.player,(lift-o.lifted)/o.pitchSpan);
    if(o.lifted!==lift)cameraLabel();
    o.turned=pixels;o.lifted=lift;
    reproject();
  }
  function endOrbit(e){
    if(!orbit||e&&orbit.id!==e.pointerId)return;
    // A drag that starts on a place label transfers implicit touch capture
    // to the canvas. The old element first bubbles its own capture loss.
    if(e?.type==="lostpointercapture"&&e.target!==orbit.owner)return;
    if(e?.type==="pointerup")turn(e);
    const {owner,id,dragged,secondary}=orbit;
    orbit=null;
    document.body.classList.remove("turning");
    if(owner.hasPointerCapture(id))owner.releasePointerCapture(id);
    // Chrome can suppress the synthetic click immediately following a swipe.
    if(e?.type==="pointerup"&&owner===mapButton&&!secondary&&!dragged)setMode(!session.atlas);
  }
  mapButton.addEventListener("pointerdown",e=>startOrbit(e,canvas.getBoundingClientRect()));
  const field=by("play-hud");
  // A return stroke often starts on the orb rail after dragging upwards.
  // The HUD still owns every normal tap, including the orb inspector.
  for(const surface of [canvas,mapButton,field]){
    surface.addEventListener("contextmenu",e=>{
      if(e.button===2&&e.pointerType!=="touch"&&!session.atlas&&current().state.running&&!session.gmOpen)e.preventDefault();
    });
    surface.addEventListener("pointermove",turn);
    for(const type of ["pointerup","pointercancel","lostpointercapture"])surface.addEventListener(type,endOrbit);
  }
  function clearInput() {
    endOrbit();
    placeTouch=null;
    keys.clear();
    if (stick && canvas.hasPointerCapture(stick.id)) canvas.releasePointerCapture(stick.id);
    dismissSkill();
    stick = null;
    current().setMovement({ x: 0, z: 0 });
    by("joystick").style.display = "none";
  }

  function requestRoll(){
    const game=current();
    if(!cardPointer&&!session.atlas&&game.state.running&&game.roll())updateActions();
  }
  function requestBasic(){
    if(!cardPointer&&!session.atlas&&current().basic())updateActions();
  }
  // One action on touch-down, including while walking with the other thumb.
  for(const [button,act] of [[basicButton,requestBasic],[rollButton,requestRoll]]){
    button.addEventListener("pointerdown",e=>{
      if(e.button!==0)return;
      e.preventDefault();act();
    });
    button.addEventListener("click",e=>{if(!e.detail&&!e.pointerType)act();});
  }

  // Drag or use WASD to move. A short flick rolls in the gesture direction.
  function keyVector() {
    const val = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
    const x=val("d","a")+val("arrowright","arrowleft")+(stick?.dx||0);
    const z=val("s","w")+val("arrowdown","arrowup")+(stick?.dz||0);
    current().setMovement(view.moveVector(x,z));
  }
  window.addEventListener("keydown", e => {
    if(controls.fallen||e.repeat&&!keys.has(e.key.toLowerCase()))return;
    if(panels.modalOpen)return;
    if (e.ctrlKey || e.metaKey || e.altKey || panels.tablesOpen) return;
    const k = e.key.toLowerCase();
    const game=current(),s=game.state;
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
    if(k==="f"&&!session.atlas&&!session.gmOpen&&s.running&&!s.aim&&!s.travel&&s.recoverUntil==null&&s.fallenAt==null&&!lab.isOpen&&!buildView.open){
      if(!e.repeat){
        e.preventDefault();
        const active=by("field-actions").querySelector("button:not([hidden])");
        if(active)active.click();
      }
      return;
    }
    if(k==="f4"&&!lab.isOpen&&!buildView.open){e.preventDefault();if(!e.repeat)panels.openGrid();return;}
    if(lab.isOpen){if(k==="f3")e.preventDefault();return;}
    if(k==="f3"){e.preventDefault();if(!e.repeat)lab.open(buildView.open?build.selection():undefined);return;}
    if(buildView.open){
      if(k==="c"||k==="escape"){e.preventDefault();if(!e.repeat)buildView.close();}
      return;
    }
    if(!session.gmOpen&&!session.atlas&&(k==="b"||k==="l")){
      e.preventDefault();if(!e.repeat)panels.book?.open(k==="b"?"bag":"quest");return;
    }
    if(!session.gmOpen&&!session.atlas&&k==="c"){e.preventDefault();if(!e.repeat)build.open();return;}
    if (k === "f2") {
      e.preventDefault();
      if (!e.repeat) { if (session.gmOpen) resumeTrial(); else openGM(); }
      return;
    }
    if (session.gmOpen) return;
    if (k === "escape" && cardPointer) { cancelAim(); return; }
    if(k==="escape"&&!session.atlas&&view.exitFacility?.()){e.preventDefault();return;}
    if (k === "m" || k === "escape") { e.preventDefault(); if (!e.repeat) setMode(!session.atlas); return; }
    if (session.atlas) return;
    if (k === "v") { e.preventDefault();if(!e.repeat)changeDistance(0);return; }
    if(k==="j"){e.preventDefault();if(!e.repeat)requestBasic();return;}
    if(k===" "&&e.target.closest?.("summary,a"))return;
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
      e.preventDefault();
      keys.add(k);
      keyVector();
      if (k === " " && !e.repeat) requestRoll();
    }
    if (game.gm?.flags.legacyDrive&&!e.repeat && !cardPointer && ["q","e","r"].includes(k)) game.drive(game.catalogue.rift.palette["qer".indexOf(k)]);
    if (!e.repeat && !cardPointer && ["1", "2", "3", "4"].includes(k))quick(s.deck[Number(k)-1]);
  });
  window.addEventListener("keyup", e => { if (!session.gmOpen) { keys.delete(e.key.toLowerCase()); keyVector(); } });
  window.addEventListener("blur", clearInput);

  canvas.addEventListener("pointerdown", e => {
    if(session.gmOpen||session.atlas||!current().state.running)return;
    const r=canvas.getBoundingClientRect();
    if(rightDrag(e)||inLookArea(e,r)){startOrbit(e,r);return;}
    startStick(e,r);
  });
  function startStick(e,r){
    if(e.button!==0||stick)return;
    const {rift,balance}=current().catalogue,{flickTime,flickDistance}=balance.live.motion;
    stick = { id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dz:0,
      flick:rift.flick(e.clientX,e.clientY,e.timeStamp,{ms:flickTime,pixels:flickDistance}) };
    canvas.setPointerCapture(e.pointerId);
    const j = by("joystick");
    j.style.display = "block";
    j.style.left = stick.x-r.left + "px";
    j.style.top = stick.y-r.top + "px";
    j.firstElementChild.style.transform = "";
  }
  // A world label can pass under either thumb. Keep taps on the label
  // and route a drag according to the same split as the ground below it.
  field.addEventListener("pointerdown",e=>{
    if(rightDrag(e)&&!orbit)startOrbit(e,canvas.getBoundingClientRect());
    if(e.pointerType==="touch"&&!placeTouch&&e.target.closest(".npc,.place-use")&&current().state.running)
      placeTouch=e;
  });
  field.addEventListener("pointermove",e=>{
    const start=placeTouch;
    if(start?.pointerId!==e.pointerId||Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<9)return;
    placeTouch=null;
    if(!current().state.running||session.atlas||session.gmOpen)return;
    const bounds=canvas.getBoundingClientRect();
    if(bounds.width<=bounds.height&&inLookArea(start,bounds)){
      startOrbit(start,bounds,canvas);
      turn(e);
    }else if(!stick){
      startStick(start,bounds);
      moveStick(e);
    }
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])
    field.addEventListener(type,e=>{if(placeTouch?.pointerId===e.pointerId)placeTouch=null;});
  function moveStick(e) {
    if (!stick || e.pointerId !== stick.id) return;
    const dx = e.clientX - stick.x, dz = e.clientY - stick.y, d = Math.hypot(dx, dz);
    const scale = d > current().catalogue.balance.live.motion.stickDead ? 1 / Math.max(d, 34) : 0;
    stick.dx = dx * scale;
    stick.dz = dz * scale;
    by("joystick").firstElementChild.style.transform = `translate(${stick.dx * 22}px, ${stick.dz * 22}px)`;
    keyVector();
    const shot=stick.flick(e.clientX,e.clientY,e.timeStamp);
    if(shot&&!cardPointer)current().roll(view.moveVector(shot.x,shot.z));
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

  function skillTitle(node,sk){
    node.innerHTML=TideMarks.crest(sk.elements[0]);
    node.append(sk.name);
  }
  const pad=by("aim-pad"),cancel=by("cancel-cast");
  const peek=by("skill-peek"),holdMs=380;
  let peekOwner=null;
  // Use the actual slot (including its pip row), not a fraction of the
  // playfield height. The bottom slot can be directly under another card.
  function placePeek(){
    if(!peekOwner||peek.hidden)return;
    const scene=peek.offsetParent;
    if(!scene||!peekOwner.isConnected){closePeek();return;}
    const frame=scene.getBoundingClientRect(),button=peekOwner.getBoundingClientRect();
    const w=peek.offsetWidth,h=peek.offsetHeight,gap=10;
    const limit=(v,max)=>Math.max(6,Math.min(v,max-6));
    const sx=button.left+button.width/2-frame.left,sy=button.top+button.height/2-frame.top;
    const x=limit(sx-w/2,frame.width-w);
    let above=button.top-frame.top-button.height*.12,left=button.left-frame.left;
    const y=limit(sy-h/2,frame.height-h);
    for(const key of bar.querySelectorAll("button:not([hidden])")){
      const b=key.getBoundingClientRect();
      if(!b.width)continue;
      const u=b.left-frame.left,v=b.top-frame.top-b.height*.12;
      if(u<x+w+gap&&u+b.width>x-gap)above=Math.min(above,v);
      if(v<y+h+gap&&b.bottom-frame.top>y-gap)left=Math.min(left,u);
    }
    // A short landscape viewport has more room to the left of the thumb.
    const side=left>=w+gap+6&&(above<h+gap+42||sy-above>sx-left+gap);
    peek.style.left=(side?left-w-gap:x)+"px";
    peek.style.top=(side?y:limit(above-h-gap,frame.height-h))+"px";
  }
  const peekResize=typeof ResizeObserver==="function"?new ResizeObserver(placePeek):null;
  function closePeek(){
    if(!peekOwner)return;
    peek.querySelector(".skill-note:popover-open")?.hidePopover();
    peekResize?.disconnect();
    peekOwner.removeAttribute("aria-describedby");
    peekOwner=null;
    peek.hidden=true;
  }
  document.addEventListener("pointerdown",e=>{
    if(peekOwner&&!peek.contains(e.target))closePeek();
  },true);
  function showSkill(a){
    const game=current(),s=game.state;
    if(a!==cardPointer||a.moved||!s.running||session.atlas||!s.deck.includes(a.i))return;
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
    placePeek();
    peekResize?.observe(peek);
    peekResize?.observe(canvas);
    peekResize?.observe(a.button);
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
    current().cancelAim();cardPointer=null;hideAim();
    if(button.hasPointerCapture(id))button.releasePointerCapture(id);
  }
  function dismissSkill(){
    if(cardPointer)cancelAim();
    else {current().cancelAim();hideAim();closePeek();}
  }
  function quick(i){
    if(i==null)return;
    const game=current(),s=game.state;
    if(game.missingOrbs(i).length){game.news("元素不足");return;}
    if(game.begin(i))game.cast(s.aim.x,s.aim.z);
  }
  bar.addEventListener("contextmenu",e=>e.preventDefault());
  bar.addEventListener("pointerdown",e=>{
    const el=e.target.closest("[data-skill]");
    const game=current();
    if(!el||cardPointer||e.button!==0||session.atlas||!game.state.running)return;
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
    const game=current(),s=game.state;
    const {balance}=game.catalogue,motion=balance.live.motion;
    const dx=e.clientX-a.x,dz=e.clientY-a.y,d=Math.hypot(dx,dz);
    if(!a.moved){
      if(d<=motion.aimStart)return;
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
      a.radius=pad.offsetWidth*.5*motion.aimReach/100;
      pad.style.width=(a.radius*2)+"px";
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
    game.setAimCancelled(inside);cancel.classList.toggle("inside",inside);
    document.body.classList.toggle("cancelling",inside);
    // The lowest and rightmost keys can sit closer to the edge than a full
    // drag. Use the available distance along the finger's actual direction.
    const start=motion.aimStart+2;
    const radius=Math.min(a.radius,
      dz>0?Math.max(start,a.bottom-6)*d/dz:Infinity,
      dx>0?Math.max(start,a.right-6)*d/dx:Infinity);
    const ratio=Math.min(1,radius/(d||1));
    pad.firstElementChild.style.transform="translate("+dx*ratio+"px,"+dz*ratio+"px)";
    if(d<6||inside)return;
    a.drag={dx,dz,radius};
    projectAim(a.drag);
  }
  function projectAim({dx,dz,radius}){
    const gain=current().catalogue.rift.drag(dx,dz,radius,view.groundScale());
    const v=view.groundVector(gain.x,gain.z);
    current().aimVector(v.x,v.z);
  }
  let lastScale;
  function reproject(){
    // The second thumb may stay still while the camera eases into its pose.
    lastScale=view.groundScale();
    if(stick||keys.size)keyVector();
    const aim=current().state.aim;
    if(aim&&!aim.cancel&&cardPointer?.drag)projectAim(cardPointer.drag);
  }
  bar.addEventListener("pointermove",aimAt);
  bar.addEventListener("pointerup",e=>{
    aimAt(e);
    if(!cardPointer||e.pointerId!==cardPointer.id)return;
    const {moved,i,ready,peek:inspected,at}=cardPointer;
    const game=current(),s=game.state;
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
    if(el&&e.detail===0&&!e.pointerType&&!session.atlas&&!cardPointer)quick(+el.dataset.skill);
  });

  return {
    clear:clearInput,dismissSkill,
    get occupied(){return !!(stick||orbit||cardPointer||!peek.hidden);},
    get inspecting(){return !!(orbit||cardPointer||!peek.hidden);},
    syncAim(){
      if(cardPointer?.moved&&!current().state.aim)cancelAim();
      if((stick||keys.size||cardPointer?.drag)&&view.groundScale()!==lastScale)reproject();
    }
  };
}
