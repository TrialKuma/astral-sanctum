"use strict";
(async function(){
  const T=window.RiftFileThree,P=MeridianPlan,by=id=>document.getElementById(id),canvas=by("scene");
  const params=new URLSearchParams(location.search),touch=matchMedia("(pointer: coarse)").matches;
  const light=params.get("detail")==="light"||params.get("detail")!=="full"&&(touch||navigator.hardwareConcurrency<8);
  const {PI,cos,sin,hypot,atan2,abs,min,max}=Math,{clamp,H}=P;
  const renderer=new T.WebGLRenderer({canvas,antialias:!light,powerPreference:"high-performance"});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.035;
  const camera=new T.PerspectiveCamera(54,1,.075,460),scene=new T.Scene();
  const V=(...a)=>new T.Vector3(...a);
  scene.background=new T.Color(0xdaedf3);scene.fog=new T.FogExp2(0xc2e0ee,.00465);
  const baseScale=min(devicePixelRatio,light?1:1.65);
  let pixels=baseScale,ceiling=baseScale,slow=0,fast=0;
  const manualFull=params.get('detail')==='full';
  function resize(){
    ceiling=min(baseScale,Math.sqrt((light?1800000:manualFull?8300000:4140000)/(innerWidth*innerHeight)));
    pixels=ceiling;fast=slow=0;setScale();
  }
  function setScale(){
    renderer.setPixelRatio(pixels);renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  }
  resize();window.addEventListener("resize",resize);
  const sun=new T.DirectionalLight(0xfff1d9,2.27);
  sun.position.set(-42,69,49);sun.target.position.set(0,5,3);
  scene.add(sun,sun.target,new T.HemisphereLight(0xd3e6ff,0xe4c9bc,1.238));
  const fill=new T.DirectionalLight(0xc8dafe,.32);fill.position.set(5,4,-6);scene.add(fill);
  const lamp=new T.PointLight(0xffcf97,32,18,1.81);lamp.position.set(0,6.06,.19);scene.add(lamp);
  const lantern=new T.PointLight(0xffe1c8,3.5,7.1,1.9);scene.add(lantern);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  sun.castShadow=true;sun.shadow.mapSize.setScalar(light?1024:3072);
  Object.assign(sun.shadow.camera,{left:-47,right:47,top:49,bottom:-49,near:9,far:182});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.034;sun.shadow.bias=-.00032;
  const unpack=s=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),v=>v.charCodeAt(0));
  const work=Promise.all([meridianScans(T,light),loadKnibbs(unpack,true)]);
  const craft=meridianCraft(T,light);
  const [collection,runner]=await work;
  let reflection;
  if(!light){
    // Broad skylight and mullion reflections on the brass, without a cube camera.
    const c=document.createElement("canvas");c.width=512;c.height=256;
    const g=c.getContext("2d"),sky=g.createLinearGradient(0,0,0,256);
    for(const [t,col] of [[0,"#6c93a7"],[.4,"#b4ccd6"],[.5,"#3f2b20"],[.55,"#9a6742"],[1,"#221520"]])sky.addColorStop(t,col);
    g.fillStyle=sky;g.fillRect(0,0,512,256);
    for(let j=0;j<8;j++){g.fillStyle=j%2?"#fff2cd":"#d8eeff";g.fillRect(21+64*j,61,j%2?16:8,87)}
    const map=new T.CanvasTexture(c);map.mapping=T.EquirectangularReflectionMapping;map.colorSpace=T.SRGBColorSpace;
    reflection=map;craft.paints.metal.envMap=map;craft.paints.metal.envMapIntensity=1.13;
  }
  const hall=buildMeridian(T,scene,craft,collection,light);
  if(reflection)hall.root.traverse(o=>{
    const m=o.material;
    if(!m||!m.isMeshStandardMaterial||!/^atelier-|^trim-|^marquetry/.test(m.name))return;
    m.envMap=reflection;m.envMapIntensity=m.name==="atelier-brass"?.69:m.name==="atelier-enamel"?.31:.183;
  });
  const coast=meridianCoast(T,scene,craft,collection,light);
  const hero=runner.actor;hero.traverse(o=>{if(o.isMesh)o.castShadow=false});scene.add(hero);
  const shadowMap=document.createElement("canvas");shadowMap.width=shadowMap.height=96;
  const ctx=shadowMap.getContext("2d"),g=ctx.createRadialGradient(48,48,0,48,48,48);
  g.addColorStop(0,"#2b1514c9");g.addColorStop(.52,"#2b181664");g.addColorStop(1,"#23141900");
  ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
  const contact=new T.Mesh(new T.PlaneGeometry(1.72,1.36),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(shadowMap),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
  contact.rotation.x=-PI/2;scene.add(contact);
  let motor=P.create(),p=motor.p;
  const state={player:p,time:0,weapon:"blade"},input=new Set();
  let yaw=0,tilt=.26,radius=7.5,orbitYaw=.39,orbitTilt=.165,orbitRadius=93;
  let mode="overview",guide=null,drag,stick,tipUntil=0,arm=8,place="",elapsed=0,frame=0,rate=60,prev=performance.now();
  const pad={x:0,z:0},view=V(),target=V(),look=V();
  const boxes=P.blocks.filter(b=>b.kind!=="rail"&&b.kind!=="stringer");
  const itinerary=P.visit;
  let scoped=false,returnView="follow",pan=0,alt=0,magnification=23,attention=null;
  for(const f of P.slabs)if(f.y)boxes.push({x:(f.x1+f.x2)/2,y:f.y-.52,z:(f.z1+f.z2)/2,w:f.x2-f.x1,h:.55,d:f.z2-f.z1});
  boxes.push({x:0,y:18.66,z:0,w:37,h:6.66,d:25},{x:0,y:8,z:14,w:10,h:4.5,d:3.6});
  for(const s of [-1,1]){
    for(let k=0;k<3;k++)boxes.push({x:22.85*s,y:(k+1)*H-.93,z:-2,w:9.7,h:.98,d:11});
    boxes.push({x:3.84*s,y:0,z:14.17,w:1.72,h:9,d:2.26});
    for(const x of [6,12,18])for(const z of [-12,12])boxes.push({x:s*x,y:0,z,w:1.04,h:19,d:2.45});
    for(const z of [-6.4,0,6.4])for(let k=0;k<3;k++){
      boxes.push({x:s*5.2,y:H*k+2.36,z,w:.91,h:1.44,d:.72});
    }
  }
  for(const {x,z,h} of P.trees)boxes.push({x,y:h*.31,z,w:h*.53,h:h*.81,d:h*.53});
  function clip(x,y,z,dx,dy,dz,len,b){
    let lo=0,hi=len;
    for(let i=0;i<3;i++){
      const c=i===0?b.x-x:i===1?b.y+b.h/2-y:b.z-z;
      const half=(i===0?b.w:i===1?b.h:b.d)/2+.19,a=i===0?dx:i===1?dy:dz;
      if(abs(a)<1e-6){if(abs(c)>half)return len;continue}
      const r=half/abs(a),t=c/a;
      lo=max(lo,t-r);hi=min(hi,t+r);if(hi<lo)return len;
    }
    return max(.02,lo-.04);
  }
  function boom(dir,len){
    const {x,y,z}=target;
    if(dir.y<0)len=min(len,(y-.27)/-dir.y);
    const test=b=>{len=clip(x,y,z,dir.x,dir.y,dir.z,len,b)};
    for(const b of boxes)test(b);
    for(const a of P.stairs){
      if(abs(x-a.x)>a.w/2+len||y<a.y-.4||y>a.y+a.h+len)continue;
      for(let i=0;i<a.n;i++){
        const dz=(a.z1-a.z0)/a.n;
        test({x:a.x,y:a.y,z:a.z0+(i+.5)*dz,w:a.w,h:a.h*(i+1)/a.n,d:abs(dz)});
      }
    }
    for(const d of P.doors){
      if(abs(y-d.y)>9)continue;
      for(const sign of [-1,1]){
        const u=sign*d.w*(.25+.5*motor.opens[d.id]);
        test({x:d.x+(d.side?0:u),y:d.y,z:d.z+(d.side?u:0),h:3.59,w:d.side?.37:d.w/2,d:d.side?d.w/2:.37});
      }
      test({x:d.x,y:d.y+3.52,z:d.z,h:.69,w:d.side?1.32:d.w,d:d.side?d.w:1.32});
    }
    return len;
  }
  function tip(text,duration=3){
    by("tip").textContent=text;tipUntil=state.time+duration;by("tip").style.opacity=1;
  }
  function cameraMode(s){
    scoped=false;attention=null;by("scope").hidden=true;mode=s;arm=radius;
    by("wide").innerHTML=(mode==="overview"?"步行":"全景")+" <kbd>V</kbd>";
    tip(mode==="overview"?(touch?"拖动看全景　·　左下摇杆出发":"T 探访双塔六室　·　W 自由行走"):
      mode==="eye"?"第一人称　·　拖动转向":"两翼各有房间　·　M 查看导览",mode==="overview"?100000:3);
  }
  function reset(){
    hall.wings.clear();motor=P.create();state.player=p=motor.p;yaw=0;tilt=.26;radius=7.5;cameraMode("follow");
  }
  function stop(){
    if(!guide)return;
    guide=null;by("tour").classList.remove("active");by("tour").innerHTML="探访 <kbd>T</kbd>";tip("已接手",1.4);
  }
  function tour(){
    if(guide){stop();return}
    reset();guide={i:0,pause:.38};by("tour").classList.add("active");by("tour").innerHTML="接手 <kbd>T</kbd>";
    tip("巡游中　·　移动或拖动即可接手",3);
  }
  const diff=(a,b)=>atan2(sin(a-b),cos(a-b));
  function walkRoute(dt){
    if(guide.look){
      const a=guide.look;
      yaw+=diff(a.yaw,yaw)*(1-Math.exp(-4.5*dt));tilt+=(a.tilt-tilt)*(1-Math.exp(-5*dt));
      motor.move(0,0,dt);
      if((guide.pause-=dt)<=0)guide.look=null;
      return;
    }
    const [x,z,lookAt]=itinerary[guide.i],dx=x-p.x,dz=z-p.z,dist=hypot(dx,dz);
    const facing=atan2(-dx,-dz),t=diff(facing,yaw);
    const pitch=x===25.4&&z>34?.42:abs(x)===8&&abs(p.z)<6.5?.081:.153;
    yaw+=t*(1-Math.exp(-5.6*dt));tilt+=(pitch-tilt)*min(1,dt*4);
    guide.pause-=dt;
    const ds=guide.pause>0||abs(t)>.59?0:min(dist,5.35*dt);
    motor.move(dx*ds/(dist||1),dz*ds/(dist||1),dt);
    if(hypot(x-p.x,z-p.z)<.018){
      if(++guide.i>=itinerary.length){stop();tip("已沿落潮阶回到南街",3)}
      else{
        guide.look=lookAt;guide.pause=lookAt?.hold??([4,9,15,24,30,38,45,52].includes(guide.i)?.37:0);
      }
    }
  }
  function walking(dt){
    if(guide){walkRoute(dt);return}
    const key=(a,b)=>input.has(a)||input.has(b)?1:0;
    const x=key("d","arrowright")-key("a","arrowleft")+pad.x,z=key("s","arrowdown")-key("w","arrowup")+pad.z;
    if(hypot(x,z)>.05||input.has("q")||input.has("e")){
      if(scoped)cameraMode(returnView);attention=null;
    }
    if(mode==="overview"&&hypot(x,z)>.05)cameraMode("follow");
    const turn=dt*1.93*(key("q")-key("e"));
    if(mode==="overview")orbitYaw+=turn;else yaw+=turn;
    const speed=(input.has("shift")?9.1:5.9)*dt/max(1,hypot(x,z));
    motor.move((x*cos(yaw)+z*sin(yaw))*speed,(z*cos(yaw)-x*sin(yaw))*speed,dt);
  }
  function pose(dt){
    const a=P.stairs.find(s=>abs(p.x-s.x)<s.w/2&&abs(p.y-P.rise(s,p.z))<.04&&p.z>min(s.z0,s.z1)&&p.z<max(s.z0,s.z1));
    const foot=p.y+(a?.122:p.y===0?.061:.037);
    hero.position.set(p.x,foot,p.z);runner.update(state);
    contact.position.set(p.x,foot+.024,p.z);contact.rotation.x=-PI/2+(a?(a.z1<a.z0?1:-1)*.464:0);
    lantern.position.set(p.x,p.y+3.42,p.z+1.34);
    const outside=mode==="overview",room=P.roomAt(p.x,p.y,p.z);
    const inHall=abs(p.x)<17.3&&abs(p.z)<11.1&&!outside;
    const enclosed=inHall&&motor.opens.every(k=>k===0);
    const closedOutside=!room&&(abs(p.x)>18.25||abs(p.z)>12.25)&&motor.opens.every(k=>k===0);
    hall.tick(state.time,motor.opens,enclosed,outside,closedOutside,p);
    lantern.intensity=room?room.i===4&&hall.wings.actions[4]?1.2:3.85:4.2;
    if(attention&&state.time>attention.until)attention=null;
    contact.visible=hero.visible=!outside&&!scoped&&!attention;
    scene.fog.density=.00465*(outside?min(1,camera.aspect/.985):1);
    if(scoped){
      camera.position.set(28.34,H*2+3.82,-2);
      camera.lookAt(coast.watch);camera.rotateY(pan);camera.rotateX(alt);camera.fov=magnification;
    }else if(attention){
      camera.position.set(p.x,p.y+2.14,p.z);
      camera.lookAt(attention.point);camera.fov=72;arm=.03;
    }else if(outside){
      const dist=orbitRadius*max(1,.985/camera.aspect);
      target.set(0,27.9,3);camera.position.set(sin(orbitYaw)*cos(orbitTilt),sin(orbitTilt),cos(orbitYaw)*cos(orbitTilt)).multiplyScalar(dist).add(target);
      camera.lookAt(target);camera.fov=47;
    }else{
      const eye=mode==="eye"||!!(guide?.look&&room);
      target.set(p.x,p.y+(eye?2.14:1.74),p.z);
      // Ease down to shoulder height near a passage. The boom can then
      // follow the character through the opening without hitting the header.
      let amount=0;
      if(!eye)for(const d of P.doors){
        if(abs(d.y-p.y)>.65)continue;
        const u=abs(d.side?p.z-d.z:p.x-d.x),v=abs(d.side?p.x-d.x:p.z-d.z);
        amount=max(amount,clamp((8.9-v)/4.1)*clamp((d.w/2+1.4-u)/2)*clamp((.75-tilt)*3));
      }
      const pitch=tilt-max(0,tilt-.123)*amount;
      // Looking up rotates the lens independently of the shoulder rig.
      // Otherwise a low orbit would drive the eye through the floor.
      const boomPitch=max(-.112,pitch);
      view.set(sin(yaw)*cos(boomPitch),sin(boomPitch),cos(yaw)*cos(boomPitch));
      const limit=eye?.025:boom(view,min(room?3.8:radius,radius-max(0,radius-4.35)*amount));
      arm=min(limit,arm+(limit-arm)*(1-Math.exp(-dt*9)));
      hero.visible=arm>1.06;
      camera.position.copy(target).addScaledVector(view,arm);
      view.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch));
      look.copy(camera.position).sub(view);camera.lookAt(look);camera.fov=eye?71:56+max(0,1-arm/3)*11;
    }
    camera.updateProjectionMatrix();coast(state.time,camera,enclosed);
    if(!renderer.shadowMap.needsUpdate)collection.cull(camera,enclosed,outside||closedOutside);
  }
  function hud(){
    const loc=motor.location(),k=Math.round(p.y/H);
    const r=P.roomAt(p.x,p.y,p.z);
    const btn=by("interact");btn.hidden=!r||mode==="overview"||!!guide;
    if(!btn.hidden){
      const name=scoped?"收起望远镜":hall.wings.actions[r.i]?["减小炉火","放慢机芯","停下地球仪","关闭水阀","点亮床灯","使用望远镜"][r.i]:r.action;
      if(btn.dataset.title!==name){btn.dataset.title=name;btn.innerHTML=name+' <kbd>空格</kbd>'}
    }
    if(place!==loc){
      place=loc;
      if(!guide&&mode!=="overview")tip(r?"":({"天衡大厅":"西侧炉边餐室　·　东侧潮汐机房","藏图回廊":"西塔书库　·　东塔温房","星仪上厅":"西塔寝室　·　东塔观星室","露天星廊":"沿外廊可进两塔　·　东侧落潮阶回到地面"})[loc]||loc,r?0:3.7);
    }
    const label=mode==="overview"?"格朗德　 /　 双塔六室":loc+"　 "+p.y.toFixed(1)+" m";
    if(by("location").textContent!==label)by("location").textContent=label;
    if(state.time>tipUntil)by("tip").style.opacity=0;
    if(by("guide").hidden)return;
    by("deck").textContent=["一层　天衡大厅","二层　藏图回廊","三层　星仪上厅"][k];
    by("next").textContent=["两侧房间都能直达街面。西阶可上二层。","北侧海桥连着书库、温房与回廊。沿东阶上三层。","沿星廊可往返寝室和观星室。东侧长阶通往广场。"][k];
    const c=by("plan").getContext("2d");c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,492,430);
    c.setTransform(7.55,0,0,7.55,246,154);
    function rect(x,z,w,d,color){c.fillStyle=color;c.fillRect(x,z,w,d)}
    rect(-18,-12,36,24,"#87745b");rect(-17.4,-11.4,34.8,22.8,"#495757");
    if(k>0)rect(-6,-6.4,12,12.8,"#152831");
    for(const f of P.slabs)if(f.type==="deck"&&f.y===k*H)rect(f.x1,f.z1,f.x2-f.x1,f.z2-f.z1,"#767264");
    for(const a of P.stairs)if(k*H>=a.y&&k*H<=a.y+a.h){
      for(let j=0;j<a.n;j+=2)rect(a.x-1.8,min(a.z0,a.z1)+j*.4,3.6,.53,"#cdab70");
    }
    for(const r of P.rooms)if(r.k===k){
      rect(r.x-4.85,-7.5,9.7,11,"#cead77");rect(r.x-4.61,-7.26,9.22,10.53,"#2b696a");
      c.fillStyle="#ffedc4";c.textAlign="center";c.font="bold 2.42px sans-serif";
      c.fillText(["餐室","机房","书库","温房","寝室","观星室"][r.i],r.x,-3.27);
    }
    for(const d of P.doors)if(d.level===k)rect(d.x-(d.side?.6:1.8),d.z-(d.side?1.8:.6),d.side?1.2:3.6,d.side?3.6:1.2,"#61ffcc");
    c.strokeStyle="#ffe29c";c.lineWidth=.29;c.setLineDash([.8,.65]);c.beginPath();
    const path=[[[0,27],[0,8.8],[-8,8.8],[-8,-6]],[[-8,-6],[-9,-15],[9,-15],[8,-7],[8,6]],[[8,6],[8,9],[-9,9],[-9,14],[20,14],[20,9],[25.4,9],[25.4,36]]][k];
    for(const [x,z] of path)c.lineTo(x,z);c.stroke();c.setLineDash([]);
    c.fillStyle="white";c.font="2.4px sans-serif";c.fillText("北",-24,-14);
    c.translate(clamp(p.x,-30,30),clamp(p.z,-18,32));c.rotate(-yaw);
    c.beginPath();c.moveTo(0,-1.86);c.lineTo(1.27,1.56);c.lineTo(0,1);c.lineTo(-1.27,1.56);c.closePath();c.fillStyle="#8afffb";c.fill();c.strokeStyle="#14394a";c.stroke();
  }
  function panel(id){
    const next=by(id).hidden;by("guide").hidden=by("keys").hidden=true;by(id).hidden=!next;
    by("map").classList.toggle("active",!by("guide").hidden);
  }
  function use(){
    const r=P.roomAt(p.x,p.y,p.z);if(!r||mode==="overview")return;
    stop();
    if(r.i===5){
      if(scoped)cameraMode(returnView);
      else{returnView=mode;pan=alt=0;magnification=23;scoped=true;by("scope").hidden=false}
    }else{
      hall.wings.interact(r);
      const [x,y,z]=[[0,1.33,-3.8],[0,2.55,-3.71],[-2.53,2.21,.29],[2.89,1.87,0],[-2.34,1.92,-3.25]][r.i];
      attention={point:V(r.x+x,r.y+y,r.z+z),until:state.time+2.45};
    }
    by("tip").style.opacity=0;tipUntil=0;
  }
  function action(key){
    if(key===" ")use();
    if(key==="t")tour();
    if(key==="r"){stop();reset()}
    if(key==="f"){stop();cameraMode(mode==="eye"?"follow":"eye")}
    if(key==="v"){stop();cameraMode(mode==="overview"?"follow":"overview")}
    if(key==="m")panel("guide");
    if(key==="h")by("hud").hidden=!by("hud").hidden;
    if(key==="p")by("meter").hidden=!by("meter").hidden;
    if(key==="escape"){
      if(scoped)cameraMode(returnView);
      stop();by("keys").hidden=by("guide").hidden=true;by("hud").hidden=false;by("map").classList.remove("active");
    }
  }
  window.addEventListener("keydown",e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    const key=e.key.toLowerCase();
    if(["w","a","s","d","q","e","arrowleft","arrowright","arrowup","arrowdown","shift"].includes(key)){
      stop();input.add(key);e.preventDefault();
    }
    if(key===" ")e.preventDefault();
    if(!e.repeat)action(key);
  });
  window.addEventListener("keyup",e=>input.delete(e.key.toLowerCase()));
  window.addEventListener("blur",()=>{input.clear();stick=null;drag=null;pad.x=pad.z=0;by("stick").firstElementChild.style.transform=""});
  function bind(id,activate){
    const node=by(id);let tapped=-Infinity;
    // Some touch browsers suppress the compatibility click after a camera drag.
    node.onpointerup=e=>{
      if(e.pointerType!=="touch")return;
      tapped=performance.now();activate();
    };
    node.onclick=e=>{if(!e.detail||performance.now()-tapped>530)activate()};
  }
  for(const [id,key] of [["tour","t"],["wide","v"],["map","m"],["eye","f"]])bind(id,()=>action(key));
  bind("help",()=>panel("keys"));bind("interact",use);
  by("quality").textContent=(light?"轻量":"精细")+"　·　切换到"+(light?"精细":"轻量")+"档";
  bind("quality",()=>{params.set("detail",light?"full":"light");location.search=params});
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    stop();attention=null;drag=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(drag?.[0]!==e.pointerId)return;
    const dx=(e.clientX-drag[1])*.006,dy=(e.clientY-drag[2])*.005;
    if(scoped){pan=clamp(pan-dx*.31,-1.28,1.28);alt=clamp(alt-dy*.31,-.44,.53)}
    else if(mode==="overview"){orbitYaw-=dx;orbitTilt=clamp(orbitTilt+dy,-.17,1.43)}
    else{yaw-=dx;tilt=clamp(tilt+dy,-1.27,1.31)}
    drag=[e.pointerId,e.clientX,e.clientY];
  };
  canvas.onlostpointercapture=()=>drag=null;
  canvas.onwheel=e=>{
    attention=null;
    const s=Math.exp(clamp(e.deltaY,-220,220)*.0013);
    if(scoped)magnification=clamp(magnification*s,8,45);
    else if(mode==="overview")orbitRadius=clamp(orbitRadius*s,43,149);
    else{if(mode==="eye")cameraMode("follow");radius=clamp(radius*s,2.2,16)}
    e.preventDefault();
  };
  const stickNode=by("stick");
  stickNode.onpointerdown=e=>{stop();stick=e.pointerId;stickNode.setPointerCapture(stick);stickNode.onpointermove(e)};
  stickNode.onpointermove=e=>{
    if(e.pointerId!==stick)return;
    const r=stickNode.getBoundingClientRect(),x=e.clientX-r.x-r.width/2,z=e.clientY-r.y-r.height/2,d=max(34,hypot(x,z));
    pad.x=x/d;pad.z=z/d;stickNode.firstElementChild.style.transform="translate("+pad.x*34+"px,"+pad.z*34+"px)";
  };
  stickNode.onlostpointercapture=()=>{pad.x=pad.z=0;stick=null;stickNode.firstElementChild.style.transform=""};
  function update(dt){
    state.time+=dt;walking(dt);pose(dt);hud();renderer.render(scene,camera);
  }
  function render(now){
    const time=(now-prev)/1000;prev=now;
    update(clamp(time,0,.1));
    elapsed+=time;frame++;
    if(elapsed>=1){
      rate=frame/elapsed;
      by("meter").textContent=(light?"轻量 · ":"精细 · ")+canvas.width+" × "+canvas.height+" · "+Math.round(rate)+" fps · "+renderer.info.render.calls+" draws · "+Math.round(renderer.info.render.triangles/1000)+"k";
      if(!manualFull&&now>6500&&document.visibilityState==="visible"&&time<.5){
        slow=rate<35?slow+1:0;fast=rate>54?fast+1:0;
        if(slow>=3&&pixels>ceiling*.8){pixels=max(ceiling*.8,pixels*.92);slow=0;setScale()}
        if(fast>=4&&pixels<ceiling){pixels=min(ceiling,pixels*1.08);fast=0;setScale()}
      }else fast=slow=0;
      frame=elapsed=0;
    }
    requestAnimationFrame(render);
  }
  // Warm the skinned character and interior shaders before the first step.
  const initial=params.get("view")==="walk"?"follow":"overview";
  mode="follow";pose(0);renderer.render(scene,camera);
  cameraMode(initial);update(0);
  window.meridian={get scoped(){return scoped},get facilities(){return [...hall.wings.actions]},get player(){return {...p}},get doors(){return [...motor.opens]},get view(){return mode},get touring(){return !!guide},
    get stats(){return {fps:rate,draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,pixels,light,place}}};
  by("loading").remove();prev=performance.now();requestAnimationFrame(render);
})().catch(error=>{console.error(error);document.querySelector("#loading small").textContent="载入失败　"+error.message});