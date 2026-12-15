"use strict";

// Standalone viewer. It uses the live rigs without starting the game or loading a save.
(async()=>{
  await Promise.all([TideFauna.ready, GrandeFoes.ready]);
  const T=window.RiftFileThree, fauna=TideFauna.create(T);
  const by=id=>document.getElementById(id);
  const canvas=by("animal"), nav=by("lineup"), variant=by("variant"), pause=by("pause");
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-2,2,2,-2,.05,80);
  const {cos,sin,PI}=Math, tau=2*PI;
  const rows=[
    ["dock-stag","sand-pack",1.41,3.93,.86,.28],
    ["dock-salt","east-pack",.75,3.98,.56,.49],
    ["harbor-bellcrab",null,1.01,4.24,.6,.47],
    ["ray","west-pack",1.02,4.52,.49,.72],
    ["east-snail","north-snail",.91,3.12,1.02,.3],
    ["shell","grove-guard",1.26,3.94,.51,.31],
    ["keeper-23","grove-gate",1.53,4.15,.53,.3],
    ["skipper",null,1.1,4.68,.6,.67],
    ["warden",null,1.96,4.75,.44,.21],
    ["rift",null,1.01,3.59,.92,.29],
    ["market","patrol-6",1.16,2.98,.39,.24],
    ["stairs","patrol-11",1.06,3.14,-.224,.28],
    ["alley","patrol-1",1.01,3.03,-.29,.28],
    ["patrol-5",null,.83,3.33,1.01,.28],
    ["patrol-0",null,.51,2.7,1,.31]
  ];
  const find=key=>Coast.sites.find(s=>s.id===key)||Coast.sites.find(s=>s.type===key);
  const label=site=>site.name.replace(/^(V血|精英)·/,"");
  const items=rows.map(([key,other,cy,span,yaw,elev])=>{
    const models=[key,other].filter(Boolean).map(id=>{
      const site={...find(id),size:1};
      const rig=site.skin?GrandeFoes:fauna;
      const mesh=site.skin?rig.spawn(T,site):rig.spawn(site);
      return {site,mesh,rig};
    });
    return {models,cy,span,yaw,elev};
  });
  const ambient=new T.HemisphereLight(0xe2f6ff,0xe8bba4,1.51);
  const key=new T.DirectionalLight(0xffe0ad,2.58);
  key.position.set(-5,7,4);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.bias=-.00028;key.shadow.normalBias=.006;
  Object.assign(key.shadow.camera,{left:-3.6,right:3.6,bottom:-3.6,top:3.6,near:.1,far:23});
  key.shadow.camera.updateProjectionMatrix();
  const rim=new T.DirectionalLight(0xbde9ff,1.86);
  rim.position.set(1,2,-4);
  scene.add(key,ambient,rim);
  const stand=new T.Group();
  const floor=new T.Mesh(new T.CircleGeometry(3.6,96),new T.ShadowMaterial({opacity:.41,color:0x030f11}));
  floor.rotation.x=-PI/2;floor.receiveShadow=true;stand.add(floor);
  function engraving(inner,outer,opacity){
    const line=new T.Mesh(new T.RingGeometry(inner,outer,160),
      new T.MeshBasicMaterial({color:0xe2bc76,transparent:true,opacity,depthWrite:false,side:T.DoubleSide}));
    line.rotation.x=-PI/2;line.position.y=.002;stand.add(line);
  }
  engraving(1.777,1.783,.4);engraving(1.841,1.853,.47);engraving(2.048,2.053,.18);
  const marks=[];
  for(let i=0;i<120;i++){
    const a=tau*i/120, r=i%10===0?2.029:i%5===0?1.968:1.914;
    marks.push(1.858*sin(a),.003,1.858*cos(a),r*sin(a),.003,r*cos(a));
  }
  const ticks=new T.BufferGeometry();
  ticks.setAttribute("position",new T.Float32BufferAttribute(marks,3));
  stand.add(new T.LineSegments(ticks,new T.LineBasicMaterial({color:0xe6be77,transparent:true,opacity:.42})));
  function frame(cy,span,aspect,yaw,elev,shift=0){
    camera.left=-aspect*span/2;camera.right=-camera.left;
    camera.bottom=-span/2;camera.top=-camera.bottom;
    camera.position.set(-12*sin(yaw)*cos(elev),cy+12*sin(elev),12*cos(yaw)*cos(elev));
    camera.lookAt(0,cy,0);camera.translateY(shift*span);camera.updateProjectionMatrix();
  }
  function state(site){
    return {site,step:0,x:0,z:0,dir:0,windup:0,broken:0,flash:0,phase:0,warn:null};
  }

  // Render the buttons from the actual models, so the pictures always match play.
  renderer.setSize(200,164,false);
  for(const [index,item] of items.entries()){
    const {site,mesh}=item.models[0];
    scene.add(mesh);
    item.models[0].rig.update(mesh,state(site),.64,0);
    frame(item.cy,item.span*.88,200/164,item.yaw,item.elev);
    renderer.render(scene,camera);
    const button=document.createElement("button"), icon=new Image();
    icon.src=canvas.toDataURL();icon.alt="";button.append(icon,label(site));
    button.onclick=()=>select(index);
    nav.append(button);scene.remove(mesh);
  }
  scene.add(stand);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  let current,actor,item,m,other,yaw,elev,zoom,paused=false,mode="rest",time=0,dirty=true;
  function reset(){
    yaw=item.yaw;elev=item.elev;zoom=1;dirty=true;
  }
  function select(index,alt=0){
    if(actor)scene.remove(actor);
    const changed=current!==index;
    current=index;item=items[index];other=alt;
    const model=item.models[alt];
    actor=model.mesh;
    scene.add(actor);m=state(model.site);
    by("name").textContent=label(model.site);
    by("ordinal").textContent="Nº "+String(index+1).padStart(2,"0");
    const next=item.models[1-alt];
    variant.hidden=!next;
    if(next)variant.textContent="⇄　"+label(next.site);
    for(const [i,button] of Array.from(nav.children).entries())button.setAttribute("aria-pressed",i===index);
    nav.children[index].scrollIntoView({block:"nearest",inline:"nearest"});
    stand.scale.setScalar(item.span/4);
    if(changed)reset();
    time=0;dirty=true;model.rig.update(actor,m,-1,0);
  }
  variant.onclick=()=>select(current,1-other);
  by("reset").onclick=reset;
  function setPaused(value){
    paused=value;pause.textContent=paused?"继续":"暂停";
    pause.setAttribute("aria-pressed",paused);
  }
  pause.onclick=()=>setPaused(!paused);
  function animate(value){
    mode=value;time=0;m=state(m.site);setPaused(false);
    item.models[other].rig.update(actor,m,-1,0);
    for(const button of by("mode").children)button.setAttribute("aria-pressed",button.dataset.mode===mode);
  }
  for(const button of by("mode").children)button.onclick=()=>animate(button.dataset.mode);
  window.addEventListener("keydown",e=>{
    if(e.code==="Space"){e.preventDefault();if(!e.repeat)pause.click();}
    if(e.key==="ArrowRight"||e.key==="ArrowLeft"){
      e.preventDefault();select((current+items.length+(e.key==="ArrowRight"?1:-1))%items.length);
    }
  });
  const pointers=new Map();
  function setZoom(value){zoom=T.MathUtils.clamp(value,.52,2.15);dirty=true;}
  canvas.onwheel=e=>{e.preventDefault();setZoom(zoom*Math.exp(-.001*e.deltaY));};
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);
  };
  canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
  canvas.onpointermove=e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    if(pointers.size===2){
      const second=Array.from(pointers.values()).find(p=>p.pointerId!==e.pointerId);
      const gap=p=>Math.hypot(p.clientX-second.clientX,p.clientY-second.clientY);
      setZoom(zoom*gap(e)/Math.max(gap(old),1));
    }else{
      yaw+=(e.clientX-old.clientX)*.009;
      elev=T.MathUtils.clamp(elev+(e.clientY-old.clientY)*.007,.03,1.43);
    }
    dirty=true;pointers.set(e.pointerId,e);
  };
  function resize(){renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);dirty=true;}
  new ResizeObserver(resize).observe(canvas);
  const first=rows.findIndex(([id])=>id===location.hash.slice(1));
  resize();select(Math.max(0,first));animate("rest");
  let then=performance.now();
  function render(now){
    requestAnimationFrame(render);
    const dt=Math.min((now-then)*.001,.05);then=now;
    if(paused&&!dirty)return;
    if(!paused)time+=dt;
    const strike=mode==="strike", warm=mode==="ready";
    const guild=m.site.skin,light=guild&&!m.site.special;
    // Standalone previews do not load a save or the balance editor.
    const duration=guild?(light?m.site.windup??.19:m.site.warning??.5):m.site.windup||1.1;
    const cycle=time%(duration+1.24);
    const winding=warm||(strike&&!light&&cycle<duration);
    m.warn=winding?{duration}:null;
    m.windup=warm?duration*.19:winding?duration-cycle:0;
    m.step=strike&&!light?Math.floor((time+1.24)/(duration+1.24)):0;
    if(strike&&(guild==="guard"||guild==="thug")){
      // Preview both of the city's melee actions in each inspection loop.
      const short=cycle>=duration+.54;
      const name=short?"Heavy_Sweep":"Ground_Slam";
      if(m.action?.name!==name){
        m.action={at:time-cycle+(short?duration+.54:0),name,duration:short?(m.site.windup??.19):duration};
      }
    }else if(strike&&guild&&(!m.action||time-m.action.at>=duration+1.24)){
      const name=m.site.ranged?"Barrage":light?guild==="rat"?"Claw_Snap":"Gore_Thrust":"Ground_Slam";
      m.action={at:time-cycle,name,duration};
    }
    m.broken=mode==="break"?4:0;
    m.z=mode==="move"?time*1.75:0;
    item.models[other].rig.update(actor,m,time,0);
    actor.position.z=0;
    const aspect=canvas.clientWidth/Math.max(1,canvas.clientHeight);
    const salute=guild==="guard"&&(warm||strike);
    const extent=salute?3.71:item.span;
    const span=extent*Math.max(.975,(guild==="guard"||guild==="thug"?1.22:1.05)/aspect)/zoom;
    frame(salute?1.441:item.cy,span,aspect,yaw,elev,aspect<1?.08:0);
    renderer.render(scene,camera);dirty=false;
  }
  requestAnimationFrame(render);
})();
