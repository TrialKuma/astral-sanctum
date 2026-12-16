"use strict";

// Use one renderer, one camera and one light rig. The same runtime packets,
// skinning, facial materials and poses used in the game are measured here.
// Scissor rendering avoids three copies of the GL context and the shadow map.
async function compareAtelier({T,scene,camera,canvas,renderer,decode,field,link}){
  const $=s=>document.querySelector(s),query=new URLSearchParams(location.search);
  // Each portrait shares the gradient backdrop. Keep the solo turntable out
  // of the crop so three unrelated floor discs do not touch at the edges.
  for(const child of scene.children)if(child.isMesh)child.visible=false;
  const pair=["ric","knibbs"].includes(query.get("pair"))?query.get("pair"):"";
  const models=[
    {id:"knibbs",name:"尼布斯拉姆",weapon:"wand",load:loadKnibbs},
    {id:"haart",name:"哈特蒙斯",weapon:"wand",load:GrandeRegion.loadRunner},
    {id:"ric",name:"雷克老板",weapon:"blade",load:loadRic}
  ].filter(m=>!pair||m.id!==(pair==="knibbs"?"haart":"knibbs"));
  const status=$("#status"),section=$("section"),names=document.createElement("nav");
  $("main").classList.add("compare");
  names.id="names";names.setAttribute("aria-label","近览角色");section.append(names);
  names.style.gridTemplateColumns="repeat("+models.length+",1fr)";
  if(pair){
    document.title=models[0].name+"与雷克 · 近览";
    $("h1").textContent="双人对照 · "+(field?"实战":"精细");
  }
  for(const id of ["#other","#gear","#action","#inspect","#pause","#turn"])$(id).hidden=true;
  const zoom=$("input"),focus=query.get("focus")||"face";
  const limit=(v,a,b)=>Math.min(b,Math.max(a,v));
  let yaw=+query.get("yaw")||0,pitch=.02,drag,dirty=false,focusHand=focus==="hand";
  let index=Math.max(0,models.findIndex(s=>s.id===(query.get("hero")||"haart")));
  const small=()=>canvas.clientWidth<=(pair?520:680);
  const frameButtons=[];
  function setFocus(n,isHand=false){
    if(isHand&&!focusHand)yaw=-.62;
    zoom.value=n;focusHand=isHand;request();
  }
  const initial=({body:0,chest:57,hand:97,face:100})[focus]??100;
  zoom.value=query.has("zoom")?query.get("zoom"):initial;
  for(const [name,n,hand] of [["全身",0],["衣领",57],["面部",100],["手部",97,true]]){
    const b=document.createElement("button");b.textContent=name;
    b.onclick=()=>setFocus(n,!!hand);frameButtons.push({b,n,hand:!!hand});
    $("footer nav").append(b);
  }
  for(const [i,m] of models.entries()){
    const a=m.a=document.createElement("a");
    a.textContent=m.name;a.href=link("atelier",m.id);
    a.onclick=e=>{if(small()){e.preventDefault();index=i;request();prepare();}};
    names.append(a);
  }
  function urlState(){
    for(const a of [$("#detail"),$("#compare")]){
      const u=new URL(a.href);
      if(pair&&a.id==="detail")u.searchParams.set("pair",pair);
      u.searchParams.set("zoom",zoom.value);u.searchParams.set("yaw",yaw.toFixed(4));
      if(focusHand)u.searchParams.set("focus","hand");else u.searchParams.delete("focus");
      u.searchParams.set("hero",models[index].id);
      if(models[index].id!=="haart")u.searchParams.delete("region");
      a.href=u.href;
    }
    for(const m of models){
      const u=new URL(link("atelier",m.id));
      u.searchParams.set("zoom",zoom.value);u.searchParams.set("yaw",yaw.toFixed(4));m.a.href=u.href;
    }
  }
  function render(){
    dirty=false;
    const size=renderer.getSize(new T.Vector2()),single=small(),count=single?1:models.length;
    if(!size.x||!size.y)return;
    const w=size.x/count,h=size.y,k=+zoom.value/100,ratio=w/h;
    const zoomFace=T.MathUtils.smoothstep(k,.5,1);
    camera.aspect=ratio;camera.updateProjectionMatrix();
    const fullD=Math.max(7.35,3.8/ratio),closeD=Math.max(1.46,1.06/ratio);
    const distance=focusHand?Math.max(1.45,1.08/ratio)*(1+(1-k)*5):
      T.MathUtils.lerp(fullD,closeD,k);
    const dir=new T.Vector3(Math.cos(pitch)*Math.sin(yaw),Math.sin(pitch),Math.cos(pitch)*Math.cos(yaw));
    renderer.setScissorTest(false);renderer.clear();
    renderer.setScissorTest(true);
    for(const [i,m] of models.entries()){
      if(single&&i===index)m.a.setAttribute("aria-current","true");else m.a.removeAttribute("aria-current");
      if((single&&i!==index)||!m.actor)continue;
      const col=single?0:i,x=Math.round(col*w),cw=Math.round((col+1)*w)-x;
      renderer.setScissor(x,0,cw,h);renderer.setViewport(x,0,cw,h);
      const center=new T.Vector3(0,1.3,0);
      if(focusHand)center.copy(m.hand);
      else{
        center.lerp(m.face,1-(1-k)*(1-k));
        center.y-=.15*Math.sin(k*Math.PI);
        center.y+=.02*zoomFace;
      }
      m.actor.visible=true;
      // Aim at the eye line with the same lens and distance on every rig.
      camera.position.copy(center).addScaledVector(dir,distance);
      camera.lookAt(center);
      renderer.render(scene,camera);
      m.actor.visible=false;
    }
    renderer.setScissorTest(false);renderer.setViewport(0,0,size.x,size.y);
    for(const {b,n,hand} of frameButtons)b.setAttribute("aria-pressed",String(focusHand===hand&&(hand||+zoom.value===n)));
    $("#hint").textContent=single?"点名字切换角色　·　拖动旋转":pair&&zoomFace>.8&&!focusHand?
      "同灯光　·　对齐眼线　·　拖动同步旋转":"同灯光　·　同比例　·　拖动同步旋转";
    urlState();
    $("#back").href=link("index",models[index].id);
    $("#effects").href=link("vfx",models[index].id);
  }
  function request(){if(!dirty){dirty=true;requestAnimationFrame(render);}}
  function resize(){
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);request();
  }
  renderer.autoClear=false;
  const bone=(actor,list,fallback)=>{
    for(const name of list){
      const b=actor.getObjectByName(name);
      if(b)return b.getWorldPosition(new T.Vector3());
    }
    return new T.Vector3(...fallback);
  };
  async function load(m){
    status.hidden=false;status.textContent="载入"+m.name+"…";
    const runner=await m.load(decode,field);
    const player={x:0,z:0,dirX:0,dirZ:1,moving:false,travel:0,roll:0,shotCd:0};
    m.actor=runner.actor;scene.add(m.actor);
    const s={player,time:0,weapon:m.weapon};
    for(let j=0;j<=12;j++){s.time=j/60;runner.update(s,0);}
    m.actor.updateMatrixWorld(true);m.actor.visible=false;
    m.face=bone(m.actor,["head","H_Head","Head"],[0,2.18,0]);
    m.face.y+=m.id==="ric"?.081:m.id==="haart"?.073:.054;m.face.z+=.028;
    m.hand=bone(m.actor,["H_HandR","handR","hand.R","hand_R","ANIM_handR","ANIM_hand_R","HandR"],[-.45,1.21,.22]);
    request();
  }
  let preparing=false;
  async function prepare(){
    if(preparing)return;
    preparing=true;
    try{
      for(;;){
        const m=small()?(models[index].actor?null:models[index]):[models[index],...models].find(o=>!o.actor);
        if(!m)break;
        await load(m);
        await new Promise(r=>requestAnimationFrame(r));
      }
      status.hidden=true;request();
    }catch(error){
      console.error(error);status.textContent="载入未完成，请刷新重试";status.hidden=false;
    }finally{preparing=false;}
  }
  for(const [id,angle] of [["front",0],["side",Math.PI/2],["rear",Math.PI]]){
    $("#"+id).onclick=()=>{yaw=focusHand?-angle:angle;pitch=.02;request();};
  }
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch];};
  canvas.onpointermove=e=>{
    if(!drag)return;
    yaw=drag[2]-(e.clientX-drag[0])*.012;
    pitch=limit(drag[3]+(e.clientY-drag[1])*.006,-.5,.94);request();
  };
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onwheel=e=>{e.preventDefault();setFocus(+zoom.value-e.deltaY*.07,focusHand);};
  zoom.oninput=request;
  new ResizeObserver(()=>{resize();prepare();}).observe(canvas);
  resize();await prepare();
}