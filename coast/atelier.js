"use strict";

// Inspect the very same skinned mesh, joints, gear and gesture curves as the field.
(async()=>{
  const $=q=>document.querySelector(q),T=window.RiftFileThree;
  const query=new URLSearchParams(location.search);
  const field=query.get("detail")==="light";
  const pack=field?"light":"full",name=Grande.title,compare=query.get("compare")==="1";
  const link=(page,who=Grande.hero,mode=pack)=>{
    const next=new URL(Grande.pageLink(page,who),location.href);
    if(who==="haart")next.searchParams.set("region","plorant");
    if(mode)next.searchParams.set("detail",mode);
    return next.href;
  };
  const otherHero=Grande.haart?"knibbs":Grande.ric?"haart":"ric";
  const label={ric:"雷克",knibbs:"尼布斯",haart:"哈特蒙斯"};
  document.title=(compare?"三人对照":name)+" · 格朗德近览";
  $("h1").textContent=(compare?"三人对照":name)+" · "+(field?"实战":"精细");
  $("#detail").href=link("atelier",Grande.hero,field?"full":"light")+(compare?"&compare=1":"");
  $("#detail").textContent=field?"精细档":"实战档";
  $("#compare").href=link("atelier")+(compare?"":"&compare=1");
  if(compare)$("#compare").textContent="单人近览";
  $("#other").href=link("atelier",otherHero);
  $("#other").textContent=label[otherHero];
  $("#back").href=link("index");
  const canvas=$("canvas"),scene=new T.Scene(),camera=new T.PerspectiveCamera(25,1,.02,40);
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setPixelRatio(Math.min(2,Math.max(field?1:1.5,devicePixelRatio)));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.outputColorSpace=T.SRGBColorSpace;
  const sun=(tint,x,y,z,intensity)=>{
    const l=new T.DirectionalLight(tint,intensity);l.position.set(x,y,z);scene.add(l);return l;
  };
  scene.add(new T.HemisphereLight(0xfff6ee,0xb9b0d7,1.55));
  const key=sun(0xffe6c9,-3,5,4,1.87);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  key.shadow.bias=-.00028;key.shadow.normalBias=.018;
  Object.assign(key.shadow.camera,{left:-2,right:2,top:2,bottom:-2,near:2,far:12});
  key.shadow.camera.updateProjectionMatrix();
  sun(0xe6eeff,3,2,2,1.12);sun(0xb398ff,1,2,-2,2);
  const base=new T.Mesh(new T.CylinderGeometry(1.55,1.59,.095,96),
    new T.MeshStandardMaterial({color:0x33394b,roughness:.75,metalness:.36}));
  base.receiveShadow=true;base.position.y=-.055;scene.add(base);
  for(const r of [1.27,1.32,1.52]){
    const ring=new T.Mesh(new T.RingGeometry(r,r+.012,96),new T.MeshBasicMaterial({color:0xc9ac77}));
    ring.rotation.x=-Math.PI/2;ring.position.y=.055;base.add(ring);
  }
  const gear=$("#gear"),action=$("#action"),zoom=$("input");
  for(const [id,[label]] of Object.entries(Grande.weapons))gear.add(new Option(label,id));
  for(const i of Rift.order)action.add(new Option(Rift.skills[i].id+" · "+Rift.skills[i].name,"sk"+i));
  const decode=b=>Uint8Array.fromBase64?Uint8Array.fromBase64(b):Uint8Array.from(atob(b),c=>c.charCodeAt(0));
  if(compare)return compareAtelier({T,scene,camera,canvas,renderer,decode,field,link});
  const load=Grande.haart?(window.HaartArt||GrandeRegion).loadRunner:Grande.ric?loadRic:loadKnibbs;
  const {actor,update}=await load(decode,field);
  scene.add(actor);
  const shadow=new T.Mesh(new T.PlaneGeometry(2.4,1.4),new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexShader:"varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:"varying vec2 v;void main(){gl_FragColor=vec4(.015,.019,.05,.76*max(0.,1.-length(v)));}"}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=.003;scene.add(shadow);
  const p={x:0,z:0,dirX:0,dirZ:1,moving:false,travel:0,roll:0,shotCd:0};
  const s={player:p,time:0,weapon:Grande.primary};
  let yaw=-.25,pitch=.135,spin=false,paused=false,drag=null,last=performance.now(),next=0,side=1;
  function showLink(){
    const key=action.value.startsWith("sk")?Rift.skills[+action.value.slice(2)].id:
      action.value==="basic"?gear.value:null;
    $("#effects").href=link("vfx")+(key?"&skill="+key:"");
  }
  showLink();
  function reset(){
    showLink();
    p.swing=p.gesture=p.evade=p.pulse=null;p.roll=0;side=1;next=0;
    s.weapon=gear.value;
    paused=false;$("#pause").textContent="暂停";
  }
  function play(dt){
    const t=s.time+=dt,mode=action.value;
    p.moving=mode==="run";
    if(p.moving)p.travel+=6*dt;
    if(t>=next){
      next=t+1.55;
      if(mode==="basic"){
        const w=Grande.weapons[s.weapon],period=w[4]*.8,delay=w[6];
        next=t+period;
        p.swing={at:t,weapon:s.weapon,ux:0,uz:1,yaw:0,period,delay,height:1.23,distance:w[5],side,
          trail:[],pending:true,chain:!!p.swing};
        side*=-1;
      }else if(mode.startsWith("sk")){
        const spell=+mode.slice(2);
        p.gesture={at:t,name:spell===3?"Ward":"Cast",spell,span:Rift.skills[spell].range,held:0,yaw:0,cue:{sk:Rift.skills[spell]}};
      }else if(mode==="hit")p.gesture={at:t,name:"Hit",yaw:0};
      else if(mode==="evade")p.evade={at:t,ux:0,uz:1,rollTime:.26};
    }
    const a=p.swing;
    if(a?.pending&&t>=a.at+a.delay){a.impactAt=a.at+a.delay;a.pending=false;a.connected=true;}
    if(p.evade)p.roll=Math.max(0,p.evade.at+.26-t);
    update(s);
  }
  function rotate(on){
    spin=on;$("#turn").setAttribute("aria-pressed",String(on));
  }
  $("#turn").onclick=()=>rotate(!spin);
  $("#pause").onclick=()=>{paused=!paused;$("#pause").textContent=paused?"继续":"暂停";};
  action.onchange=reset;
  const pieces=new Map();
  let gearView=false,zoomBody=query.get("zoom")||(query.get("focus")==="face"?"100":zoom.value);
  let zoomGear="0",radius=1;
  zoom.value=zoomBody;
  if(query.get("focus")==="face"){yaw=-.12;pitch=.04;}
  if(query.has("yaw")&&Number.isFinite(+query.get("yaw"))){yaw=+query.get("yaw");pitch=.02;}
  for(const link of [$("#detail"),$("#other"),$("#compare")])link.addEventListener("click",()=>{
    const url=new URL(link.href);
    url.searchParams.set("zoom",gearView?zoomBody:zoom.value);
    url.searchParams.set("yaw",yaw.toFixed(4));
    if(link.id==="detail")url.searchParams.set("gear",gear.value);
    if(gearView&&link.id==="detail")url.searchParams.set("focus","gear");
    link.href=url.href;
  });
  function inspect(on){
    if(gearView)zoomGear=zoom.value;
    else zoomBody=zoom.value;
    gearView=on;
    zoom.value=on?zoomGear:zoomBody;
    $("#inspect").textContent=on?"看角色":"看装备";
    $("#inspect").setAttribute("aria-pressed",String(on));
    action.disabled=$("#pause").disabled=on;
    actor.visible=base.visible=shadow.visible=!on;
    for(const part of pieces.values())part.visible=false;
    if(!on)return;
    let part=pieces.get(gear.value);
    if(!part){
      const gearName=Grande.haart?(gear.value==="wand"?"哈特蒙斯之本":"同调星摆"):"gear_"+gear.value;
      const prop=actor.getObjectByName(gearName).clone();
      prop.position.set(0,0,0);
      prop.visible=true;
      if(Grande.haart)prop.quaternion.identity();
      else if(gear.value==="wand"){
        prop.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(
          new T.Vector3(0,0,-1),new T.Vector3(1,0,0),new T.Vector3(0,-1,0)));
      }
      const bounds=new T.Box3().setFromObject(prop);
      prop.position.sub(bounds.getCenter(new T.Vector3()));
      const span=bounds.getSize(new T.Vector3());
      part=new T.Group();
      part.userData.span=span;
      part.add(prop);
      scene.add(part);pieces.set(gear.value,part);
    }
    const span=part.userData.span;
    radius=Math.max(span.y,span.z,span.x/camera.aspect)*.61;
    part.position.y=1.48;
    part.visible=true;
  }
  $("#inspect").onclick=()=>{rotate(false);yaw=-.22;pitch=.04;inspect(!gearView);};
  gear.onchange=()=>{reset();inspect(gearView);};
  if(Object.hasOwn(Grande.weapons,query.get("gear"))){
    gear.value=query.get("gear");
    reset();
  }

  for(const [id,angle] of [["front",0],["side",Math.PI/2],["rear",Math.PI]])$("#"+id).onclick=()=>{rotate(false);yaw=angle;pitch=.05;};
  canvas.onpointerdown=e=>{rotate(false);canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch];};
  canvas.onpointermove=e=>{
    if(!drag)return;
    yaw=drag[2]-(e.clientX-drag[0])*.012;
    pitch=Math.max(-.18,Math.min(.9,drag[3]+(e.clientY-drag[1])*.006));
  };
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onwheel=e=>{e.preventDefault();zoom.value=Number(zoom.value)-e.deltaY*.07;};
  function resize(){
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    camera.aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);camera.updateProjectionMatrix();
    if(gearView)inspect(true);
  }
  new ResizeObserver(resize).observe(canvas);resize();
  if(query.get("focus")==="gear")inspect(true);
  function frame(now){
    const dt=Math.min(.08,(now-last)/1000);last=now;
    if(!gearView&&!paused)play(dt);
    if(spin)yaw+=dt*.64;
    const k=+zoom.value/100,h=gearView?1.48:1.33+.92*k;
    // Leave room for the floating folio on a narrow stage. Frame its home
    // position so the camera stays still while the book moves during a cast.
    const portrait=Grande.haart&&!gearView?Math.max(0,Math.min(1,(.98-camera.aspect)/.30))*(1-k)**2:0;
    const d=gearView?radius*(4.67-2.63*k):(7.25-5.2*k)*Math.max(1,(.63+.133*portrait)/camera.aspect);
    const side=-portrait*(.25*Math.cos(yaw)+.165*Math.sin(yaw));
    const cx=side*Math.cos(yaw),cz=-side*Math.sin(yaw);
    camera.position.set(cx+d*Math.cos(pitch)*Math.sin(yaw),h+d*Math.sin(pitch),cz+d*Math.cos(pitch)*Math.cos(yaw));
    camera.lookAt(cx,h,cz);
    renderer.render(scene,camera);
    $("#status").hidden=true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})().catch(error=>{console.error(error);document.getElementById("status").textContent="角色资源加载失败";});
