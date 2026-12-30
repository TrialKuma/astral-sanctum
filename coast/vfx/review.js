"use strict";
// A deterministic, non-saving rehearsal using the real campaign cast and hit
// functions. All angles, seeking and screen effects are local to this page.
(async()=>{
  const by=id=>document.getElementById(id),T=window.RiftFileThree;
  const platform=CoastPlatform.browser;
  const opts=new URLSearchParams(platform.location.search),ric=Grande.ric;
  const haart=Grande.haart,heroName=haart?"哈特蒙斯":ric?"雷克老板":"尼布斯";
  const other=haart?"knibbs":ric?"haart":"ric";
  const order=[...Rift.order,8],arms=[Grande.primary];
  const skillLabels=haart?["牵心丝","认知障壁","傀儡敕令","心智汲取","通路绞杀","意识覆写"]:ric?["负领域","正领域","赤符","拔枪连射","魂缚剑轮","深渊崩碎"]:["聚爆弹","破虚弹","直感戒备","扩散弹幕","抓钩锚弹","单发确认","源证弹"];
  const weaponLabels=[haart?"巨典":ric?"佩剑":"左轮"];
  const weaponFor=id=>arms[id-8],isBasic=id=>id>=8;
  const link=(page,id)=>{
    const target=platform.assets.url(Grande.pageLink(page,id));
    if(id==="haart")target.searchParams.set("region","plorant");
    else if(opts.get("region")==="north-ebisdo")target.searchParams.set("region","north-ebisdo");
    if(opts.get("detail"))target.searchParams.set("detail",opts.get("detail"));
    return target.href;
  };
  by("hero-name").textContent=heroName;
  by("hero-link").textContent=haart?"切换尼布斯":ric?"切换哈特蒙斯":"切换雷克";
  by("hero-link").href=link("vfx",other);
  by("hero-link").addEventListener("click",()=>{
    const next=platform.assets.url(link("vfx",other));
    if(closeup)next.searchParams.set("camera","actor");
    if(tap)next.searchParams.set("cast","tap");
    if(opts.get("detail")==="full")next.searchParams.set("detail","full");
    by("hero-link").href=next;
  });
  by("back").href=link("index",Grande.hero);
  document.title=heroName+" · 格朗德战斗演示";
  const roster=order.map((id,index)=>{
    const basic=isBasic(id),slot=basic?id-8:index;
    const key=basic?"Q":String(index+1);
    const name=basic?Grande.weapons[weaponFor(id)][0]:Rift.skills[id].name;
    const button=document.createElement("button");
    button.type="button";button.dataset.id=id;button.dataset.key=key;
    button.title=key+" · "+name;button.setAttribute("aria-label",name);
    button.style.setProperty("--hue",basic?"#ffde8a":Rift.skills[id].tint);
    button.innerHTML=(basic?GrandeInsignia.weapon(weaponFor(id)):GrandeInsignia.portrait(id))+
      "<span>"+(basic?weaponLabels:skillLabels)[slot]+"</span><kbd>"+key+"</kbd>";
    return button;
  });
  by("selection").replaceChildren(...roster);
  let closeup=opts.get("camera")==="actor",tap=opts.get("cast")==="tap";
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-10,10,6,-6,.05,92);
  const renderer=new T.WebGLRenderer({antialias:true,canvas:by("stage"),alpha:false});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const fx=ElementVFX.create(T,scene,()=>0,camera);
  const sockets=makeCombatPresentation();
  const mat=new T.MeshStandardMaterial({color:0x688795,roughness:.86});
  const loader=new T.TextureLoader();
  const [runner,stone]=await Promise.all([
    (haart?GrandeRegion.loadRunner:ric?loadRic:loadKnibbs)(platform.assets.base64,opts.get("detail")!=="full"),
    loader.loadAsync(ElementFields.flow),fx.ready
  ]);
  scene.add(runner.actor);
  // A cool rim separates the coat from the dark stone at the lower angle.
  const fabrics=new Set();
  runner.actor.traverse(node=>{
    // The held items have their own metal reflections and unlit gems.
    if(!node.isSkinnedMesh||!node.material.isMeshStandardMaterial||fabrics.has(node.material))return;
    const m=node.material;
    fabrics.add(m);
    const base=m.onBeforeCompile;
    m.onBeforeCompile=function(shader,...rest){
      base.call(this,shader,...rest);
      shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
        float silk=pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),3.2);
        outgoingLight*=1.5;
        outgoingLight+=vec3(.085,.19,.31)*silk;
        #include <opaque_fragment>`);
    };
  });
  fx.bind(runner.actor);
  stone.wrapS=stone.wrapT=T.RepeatWrapping;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.stone={value:stone};
    shader.vertexShader="varying vec2 tilePos;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\ntilePos=position.xz;");
    shader.fragmentShader=`
      uniform sampler2D stone;
      varying vec2 tilePos;
      float line(float f,float w){return 1.-smoothstep(w,w+fwidth(f),abs(f));}
      float circle(float a,float b){return line(length(tilePos)-a,b);}
      float grit(vec2 k){return fract(sin(dot(k,vec2(11.53,7.81)))*7013.13);}
    `+shader.fragmentShader.replace("#include <color_fragment>",`
      vec2 p=tilePos;
      float r=length(p);
      float a=atan(p.y,p.x);
      vec4 rock=texture2D(stone,p*.053);
      vec4 grain=texture2D(stone,p*.29);
      float salt=texture2D(stone,p*2.3).b;
      float chip=(grain.b-.5)*.038+(salt-.5)*.016;
      vec2 cells=vec2(p.x/2.04,p.y/1.35);
      cells.x+=.5*mod(floor(cells.y),2.);
      vec2 slab=abs(fract(cells)-.5);
      float seam=min((.5-slab.x)*2.04,(.5-slab.y)*1.35);
      float stain=.52+.48*rock.r+.23*rock.a+.38*grain.b+.23*salt+.26*grit(floor(cells));
      float ridge=1.-smoothstep(.0,.019,seam+chip);
      float inset=line(seam+chip-.036,.006);
      float pattern=.35*circle(4.92,.013)+.48*circle(5.0,.006)+.29*circle(6.12,.008)
        +.84*circle(7.32,.013)+.54*circle(7.23,.007)+.74*circle(7.62,.009)+.57*circle(8.17,.018);
      float tick=abs(fract(a*25.46479+.5)-.5);
      pattern+=.76*line(tick,.022)*step(7.33,r)*step(r,7.5);
      pattern+=.38*line(abs(sin(a*12.))* .16+abs(r-7.88)-.13,.012);
      vec2 star=abs(p);
      star=vec2(max(star.x,star.y),min(star.x,star.y));
      pattern+=.32*line(star.y*.81+star.x*.16-.73,.007);
      float ray=min(abs(star.x-star.y)*.707,star.y);
      pattern+=.36*line(ray,.007)*step(5.,r)*step(r,7.21);
      pattern+=.64*line(ray*.71+abs(r-6.09)*.34-.24,.009)*step(r,7.21);
      vec3 base=vec3(.035,.067,.077)*stain*(1.-.67*ridge+.15*inset);
      base=mix(base,vec3(.49,.33,.153),clamp(pattern*(.42+.79*grain.g),0.,1.));
      base=mix(base,vec3(.039,.094,.076),smoothstep(.51,.99,rock.g*rock.b+.25*grain.b));
      diffuseColor.rgb=base*(1.-.77*smoothstep(5.,13.2,r));
    `);
  };
  const ground=new T.Mesh(new T.PlaneGeometry(140,140).rotateX(-Math.PI/2),mat);
  ground.receiveShadow=true;scene.add(ground);
  const key=new T.DirectionalLight(0xffe8c2,1.52);
  key.position.set(-7,13,4);key.castShadow=true;
  key.shadow.mapSize.set(1536,1536);key.shadow.normalBias=.018;key.shadow.bias=-.00023;
  Object.assign(key.shadow.camera,{left:-10,right:10,bottom:-9,top:9,near:1,far:32});key.shadow.camera.updateProjectionMatrix();
  const fill=new T.DirectionalLight(0x79bfff,1.63);fill.position.set(3,3,-6);
  const hemi=new T.HemisphereLight(0xd0ebff,0x6e8a99,1.14);
  scene.add(key,fill,hemi);
  const fauna=TideFauna.create(T),sets=[];
  const groups=[["crab","crab","crab"],["stag","ray","snail"],["bellcrab","brute","skipper"],["keeper"],["warden"]];
  const line=[[5.23,-.3],[8.06,.36],[10.79,-.27]];
  const row=[[4.43,-1.23],[7.34,1.19],[10.42,-.45]];
  const cluster=[[7.68,-.66],[9.46,1.23],[10.49,-1.12]];
  const spread=[[4.8,-1.34],[6.65,1.31],[7.97,-.69]];
  let group=0,models=[],points;
  const profile=CoastTuning.defaults();
  Object.assign(profile,{critChance:0,superChance:0,orbChance:0});
  const offset=Coast.spawn.x,z0=Coast.spawn.z;
  ground.position.set(offset,0,z0);
  for(const light of [key,fill]){
    light.position.add(ground.position);
    light.target.position.copy(ground.position);scene.add(light.target);
  }
  const dt=1/120,lead=35,lengths=[272,201,228,198,324,195,474,307,345,345];
  for(const [i,sk] of Rift.skills.entries()){
    const travel=(sk.delay||0)+(sk.speed?sk.range/sk.speed:0);
    const linger=Math.max(((sk.hits||1)-1)*(sk.interval||0),sk.barrier?0:sk.duration||0);
    lengths[i]=Math.max(lengths[i],lead+Math.ceil((travel+linger+.2)/dt));
  }
  let game,s,p,targets,idx=0,running=true,loop=true,speed=.5,show=true;
  let ticks=0,frame=0,azimuth=-.16,elevation=.73,dirty=true;
  let last=0,drag=null;
  const realtime=BattleSound.create(by("audio"),{automatic:true});
  const resetClock=()=>{last=platform.time();};
  platform.onVisibility(resetClock,resetClock);
  function setup(){
    game=Expedition.create({trialProfile:profile});s=game.state;p=s.player;
    game.gm.unlockCards();
    for(const name of ["freeCast","freezeFoes","stopRegen","stopBasic"])game.gm.setFlag(name,true);
    for(const m of s.mobs){
      m.dead=true;s.cooldowns[m.site.id]=Infinity;
    }
    targets=s.mobs.filter(m=>m.site.id.startsWith("west-line")).slice(0,groups[group].length);
    const single=targets.length===1;
    points=single?[[idx===5?6.4:8.2,0]]:idx===2?row:Rift.skills[idx]?.shape==="line"?line:idx===5?spread:cluster;
    if(isBasic(idx)){
      const d=Math.min(6.5,game.stats().weapon.range*.81);
      points=
        [[d,0],[d+2.4,1.42],[d+2.13,-1.44]];
    }
    if(idx===3)points=points.map(([x,z],j)=>[2.32+j*.24,z*.8]);
    const stance=isBasic(idx)?-points[0][0]*.55-1:idx===3?-1:idx===7&&ric?-3.85:-5.3;
    Object.assign(p,{x:offset+stance,z:z0,dirX:1,dirZ:0});
    if(!sets[group])sets[group]=[];
    models=sets[group];
    for(let j=0;j<targets.length;j++){
      const m=targets[j],[x,z]=points[j];
      const kind=groups[group][j];
      if(group){
        const site=Coast.sites.find(h=>(h.isBoss?h.type:h.kind)===kind);
        m.site={...site,id:m.site.id,home:Grande.home,zone:1,gate:0,size:single?1.45:group===2?.97:1.07};
      }
      Object.assign(m,{x:p.x+x,z:z0+z,dir:-Math.PI/2,phase:j*1.2,hp:120000,maxHp:120000,dead:false});
      if(!models[j]){
        models[j]=fauna.spawn(m.site);scene.add(models[j]);
      }
    }
    if(!isBasic(idx)){
      if(!s.deck.includes(idx))game.equip(idx,0);
      if(!tap)prepare();
    }
    ticks=0;
  }
  function prepare(){
    if(!game.begin(idx))throw Error("无法装入 "+Rift.skills[idx].name);
    const a=s.aim,sk=Rift.skills[idx];
    const distance=sk.shape==="circle"&&sk.range>0?(targets.length===1?8.2:9.12):sk.range;
    a.x=p.x+distance;a.z=z0;
  }
  function pose(){
    runner.actor.position.set(p.x,0,p.z);
    runner.update(s,0,sockets.begin(s));
    if(haart)sampleHaartSockets(s,runner,sockets);
  }
  function advance(n){
    if(n<ticks)setup();
    while(ticks<n){
      if(isBasic(idx)){
        if(ticks===lead-1)game.gm.setFlag("stopBasic",false);
        game.step(dt);
        if(p.swing?.side===-1&&!p.swing.pending)game.gm.setFlag("stopBasic",true);
      }else if(ticks<lead){
        s.time+=dt;
        if(s.aim)s.aim.poseTime=(ticks+1)*dt;
        if(ticks===lead-1){
          if(tap)prepare();
          if(!game.cast(s.aim.x,s.aim.z))throw Error("施法失败");
        }
      }else game.step(dt);
      ticks++;
      // Rebuild sampled muzzle origins and melee arcs even when the slider skips a launch.
      if(ticks%2===0||ticks===lead||p.swing?.pulse&&!sockets.hasOrigin(p.swing.pulse))pose();
    }
  }
  function draw(){
    const elapsed=(ticks-lead)*dt;
    const hit=elapsed-.32;
    const strength=idx===0&&hit>=0?.077*Math.exp(-hit*11):0;
    const a=azimuth,b=elevation;
    const x=Math.sin(a)*Math.cos(b),y=Math.sin(b),z=Math.cos(a)*Math.cos(b);
    const cx=strength*Math.cos(87*hit),cz=strength*Math.sin(69*hit);
    const focusX=closeup?p.x+.51:offset,focusY=closeup?1.38:1.18;
    camera.position.set(focusX+cx+x*20,focusY+y*20,z0+cz+z*20);
    camera.lookAt(focusX+cx,focusY,z0+cz);camera.updateMatrixWorld();
    runner.actor.visible=show;
    pose();
    for(let j=0;j<models.length;j++){
      const m=targets[j],model=models[j];
      fauna.update(model,m,s.time,0);model.visible=show;
    }
    realtime.listen(s.effects,p,running?speed:0);
    const sceneFrame=sockets.project(s);
    fx.draw(sceneFrame.effects,sceneFrame);
    fx.render(renderer);
    by("time").value=ticks;
    by("time").style.setProperty("--t",100*ticks/lengths[idx]+"%");
    by("stamp").textContent=(ticks*dt).toFixed(2)+" / "+(lengths[idx]*dt).toFixed(2)+" s";
    dirty=false;
  }
  let panX=0,panY=0;
  function project(){
    const aspect=innerWidth/innerHeight;
    // In portrait the targets recede up the frame instead of squeezing
    // the entire range into the narrow horizontal edge.
    const span=11.6+6.1*Math.abs(Math.cos(azimuth));
    const half=closeup?Math.max(isBasic(idx)?4.94:3.89,5.55*aspect)*.5:
      Math.max(span,10.3*aspect,16*Math.abs(Math.sin(azimuth))*aspect)*.5;
    Object.assign(camera,{left:half*(panX-1),right:half*(panX+1),
      top:half*(panY+1)/aspect,bottom:half*(panY-1)/aspect});
    camera.updateProjectionMatrix();dirty=true;
  }
  function size(){
    renderer.setPixelRatio(Math.min(2,devicePixelRatio));renderer.setSize(innerWidth,innerHeight,false);
    project();
  }
  function resetZoom(){panX=panY=0;camera.zoom=1;project();}
  function rate(x){
    speed=x;
    for(const b of document.querySelectorAll("[data-rate]"))b.setAttribute("aria-pressed",String(+b.dataset.rate===speed));
  }
  function play(on){
    running=on;resetClock();
    by("play").textContent=on?"Ⅱ":"▶";
    by("play").setAttribute("aria-label",on?"暂停":"播放");
  }
  function choose(id){
    if(!order.includes(id))id=order[0];
    idx=id;
    const basic=isBasic(id),sk=Rift.skills[id],weapon=Grande.weapons[weaponFor(id)];
    by("code").textContent=basic?"普攻":sk.id;
    by("name").textContent=basic?weapon[0]:Rift.elements[sk.elements[0]]+" · "+sk.name;
    document.documentElement.style.setProperty("--active",basic?"#ffdf9c":sk.tint);
    by("details").textContent=basic?(weaponFor(id)==="blade"?"近战":"远程")+"　/　"+weapon[5]+" m　·　"+weapon[2]+"% 攻击":
      "耗珠 "+sk.cost.map(e=>Rift.elements[e]).join("")+" · "+Rift.types[sk.type]+
      (sk.range?"　/　"+sk.range+" m":"　/　自身")+
      (sk.radius?"　半径 "+sk.radius+" m":sk.width?"　宽度 "+sk.width+" m":sk.angle?"　"+sk.angle+"°":"" );
    by("tap").hidden=basic;
    by("time").max=lengths[id];
    frame=0;setup();project();
    const tags=[lead];
    if(basic){
      const {weapon,attackInterval}=game.stats();
      tags[0]+=Math.round(weapon.windup/dt);
      tags.push(tags[0]+Math.round(attackInterval/dt));
    }
    if(sk)for(let j=0;j<Rift.ticks(sk);j++){
      const release=(sk.delay||0)+j*(sk.interval||0);
      if(sk.speed){
        for(const [x] of points)tags.push(lead+Math.ceil((release+x/sk.speed)/dt));
      }else if(release)tags.push(lead+Math.ceil(release/dt));
    }
    by("marks").replaceChildren(...tags.map(n=>{
      const el=document.createElement("i");el.style.left=(100*n/lengths[id])+"%";return el;
    }));
    document.querySelectorAll("[data-id]").forEach(b=>b.setAttribute("aria-pressed",String(id===+b.dataset.id)));
  }
  function seek(n){
    play(false);frame=Math.max(0,Math.min(lengths[idx],n));advance(Math.round(frame));draw();
  }
  function scrub(){seek(+by("time").value);}
  function cycle(on){
    loop=on;
    by("loop").setAttribute("aria-pressed",String(on));by("loop").textContent=on?"全部连播":"单招循环";
  }
  function solo(){
    show=!show;dirty=true;
    by("actors").textContent=show?"隐藏角色":"显示角色";
    by("actors").setAttribute("aria-pressed",String(show));
  }
  function options(){
    by("tap").textContent=tap?"点按施法":"拖瞄施法";by("tap").setAttribute("aria-pressed",String(tap));
    by("close-up").textContent=closeup?"看全景":"看动作";
    by("close-up").setAttribute("aria-pressed",String(closeup));
  }
  by("tap").onclick=()=>{tap=!tap;options();cycle(false);restart(idx);};
  by("close-up").onclick=()=>{
    closeup=!closeup;options();
    elevation=closeup?.24:.73;azimuth=closeup?.48:wideAngle();
    by("camera").textContent=closeup?"低机位":"实战俯角";
    resetZoom();
  };
  function wideAngle(){return innerWidth/innerHeight<.83?-1.15:-.16;}
  function switchCamera(){
    const low=elevation>.56;
    resetZoom();
    azimuth=low?.38:wideAngle();elevation=low?.34:.73;
    project();
    by("camera").textContent=low?"低机位":"实战俯角";dirty=true;
  }
  function restart(id){choose(id);play(true);}
  for(const button of document.querySelectorAll("[data-id]"))button.onclick=()=>{
    cycle(false);restart(+button.dataset.id);
  };
  for(const button of document.querySelectorAll("[data-rate]"))button.onclick=()=>rate(+button.dataset.rate);
  by("play").onclick=()=>play(!running);
  by("again").onclick=()=>restart(idx);
  by("time").oninput=scrub;
  by("loop").onclick=()=>cycle(!loop);
  by("actors").onclick=solo;
  by("quarry").onclick=()=>{
    for(const m of models)m.visible=false;
    group=(group+1)%groups.length;
    if(!show)solo();
    restart(idx);
  };
  by("camera").onclick=switchCamera;
  const canvas=by("stage");
  canvas.ondblclick=()=>document.body.classList.toggle("clean");
  canvas.addEventListener("wheel",e=>{
    if(e.ctrlKey||e.metaKey)return;
    e.preventDefault();
    // Keep the point under the cursor stationary, even during a paused seek.
    const old=1/camera.zoom;
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
    camera.zoom=Math.max(1,Math.min(3,camera.zoom*Math.exp(-delta*.0016)));
    const shift=old-1/camera.zoom,limit=1-1/camera.zoom;
    const clamp=x=>Math.max(-limit,Math.min(limit,x));
    panX=clamp(panX+shift*(2*e.clientX/innerWidth-1));
    panY=clamp(panY+shift*(1-2*e.clientY/innerHeight));
    project();
  },{passive:false});
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,a:azimuth,b:elevation};
  };
  canvas.onpointermove=e=>{
    if(!drag)return;
    azimuth=drag.a-(e.clientX-drag.x)*.007;
    elevation=Math.max(.23,Math.min(1.37,drag.b+(e.clientY-drag.y)*.006));
    project();by("camera").textContent="切换机位";
  };
  canvas.onlostpointercapture=()=>{drag=null;};
  window.addEventListener("resize",size);
  window.addEventListener("keydown",e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.target===by("time")&&e.key.startsWith("Arrow"))return;
    if(e.code==="Space"){e.preventDefault();play(!running);}
    else if(e.code==="KeyH")document.body.classList.toggle("clean");
    else if(e.key==="Escape"){document.body.classList.remove("clean");resetZoom();}
    else if(roster.some(b=>b.dataset.key===e.key.toUpperCase())){
      cycle(false);restart(+roster.find(b=>b.dataset.key===e.key.toUpperCase()).dataset.id);
    }
    else if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
      e.preventDefault();seek(ticks+(e.key==="ArrowLeft"?-1:1));
    }else if(e.key.toLowerCase()==="r")restart(idx);
  });
  function animate(now){
    if(running&&!platform.hidden()){
      frame+=Math.min(.08,Math.max(0,(now-last)*.001))*speed/dt;
      if(frame>lengths[idx]){choose(loop?order[(order.indexOf(idx)+1)%order.length]:idx);}
      const n=Math.round(frame);
      if(n!==ticks){advance(n);dirty=true;}
    }
    if(dirty)draw();
    last=now;platform.frame(animate);
  }
  const entry=opts.get("skill"),start=order.find(i=>(Rift.skills[i]?.id||weaponFor(i))===entry);
  azimuth=wideAngle();
  if(closeup){azimuth=.48;elevation=.24;by("camera").textContent="低机位";}
  options();size();choose(start??order[0]);cycle(start==null);draw();
  by("loading").hidden=true;play(true);platform.frame(animate);
  // Deterministic capture hook, independent of the display refresh rate.
  window.spellReview={
    sample(id,n){
      if(id!==idx)choose(id);
      seek(n);
      return {frame:ticks,hits:s.effects.filter(e=>e.kind==="contact").length,...fx.stats()};
    },
    cues(){
      return s.effects.map(e=>({
        at:Math.round((e.at+(e.delay||0))/dt),sound:BattleSound.cue(e),x:e.x-p.x
      })).filter(e=>e.sound&&e.at<=ticks&&e.at>ticks-2);
    },
    angle(yaw,pitch){azimuth=yaw;elevation=pitch;dirty=true;},
    capture(id,n){this.sample(id,n);return canvas.toDataURL("image/jpeg",.965);},
    lengths,lead,order
  };
})().catch(e=>{
  console.error(e);
  document.getElementById("loading").textContent="场景载入失败 · "+e.message;
});
