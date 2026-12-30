"use strict";
(async function(){
  const T=window.RiftFileThree,by=id=>document.getElementById(id),canvas=by("scene");
  const params=new URLSearchParams(location.search),touch=matchMedia("(pointer: coarse)").matches;
  const light=params.get("detail")==="light"||params.get("detail")!=="full"&&(touch||navigator.hardwareConcurrency<8);
  const meta=Reaches.catalogue.find(q=>q.id===params.get("site"))||Reaches.catalogue.find(q=>q.id==="plorant"),P=Reaches.plan(meta),campus=P.campus,north=meta.id==="north-ebisdo",centre=campus?54:0;
  document.title=meta.name.startsWith(meta.map)?meta.name:meta.name+" · "+meta.map;document.querySelector("h1").textContent=by("loading").querySelector("b").textContent=meta.name;document.documentElement.style.setProperty("--accent",meta.color);
  const {PI,cos,sin,hypot,atan2,abs,min,max}=Math,{clamp,H}=P;
  const renderer=new T.WebGLRenderer({canvas,antialias:!light,powerPreference:"high-performance"});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.035;
  const camera=new T.PerspectiveCamera(54,1,.075,790),scene=new T.Scene();
  const V=(...a)=>new T.Vector3(...a);
  scene.background=new T.Color(0xdaedf3);scene.fog=new T.FogExp2(campus?0xc8b6e1:north?0x608e9f:0xc2e0ee,.0039);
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
  const sun=new T.DirectionalLight(north?0xc6d8f7:0xffe8c9,north?1.66:2.26);
  sun.position.set(-82,148,91+centre);sun.target.position.set(0,9,centre);
  scene.add(sun,sun.target,new T.HemisphereLight(0xd3e6ff,0xe4c9bc,1.238));
  const fill=new T.DirectionalLight(0xc8dafe,.32);fill.position.set(5,4,-6);scene.add(fill);
  const lamp=new T.PointLight(0xffcf97,32,18,1.81);lamp.position.set(0,6.06,.19);scene.add(lamp);
  const lantern=new T.PointLight(0xffe1c8,3.5,7.1,1.9);scene.add(lantern);
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  sun.castShadow=true;sun.shadow.mapSize.setScalar(light?1536:3072);
  Object.assign(sun.shadow.camera,{left:campus?-100:-61,right:campus?100:61,top:campus?107:80,bottom:campus?-97:-60,near:10,far:355});
  sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.034;sun.shadow.bias=-.00032;
  const unpack=s=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),v=>v.charCodeAt(0));
  const [hall,runner]=await Promise.all([makeReach(T,scene,P,light),loadKnibbs(unpack,true)]);
  let reflection;
  if(!light){
    // Broad skylight and mullion reflections on the brass, without a cube camera.
    const c=document.createElement("canvas");c.width=512;c.height=256;
    const g=c.getContext("2d"),sky=g.createLinearGradient(0,0,0,256);
    for(const [t,col] of [[0,"#6c93a7"],[.4,"#b4ccd6"],[.5,"#3f2b20"],[.55,"#9a6742"],[1,"#221520"]])sky.addColorStop(t,col);
    g.fillStyle=sky;g.fillRect(0,0,512,256);
    for(let j=0;j<8;j++){g.fillStyle=j%2?"#fff2cd":"#d8eeff";g.fillRect(21+64*j,61,j%2?16:8,87)}
    const map=new T.CanvasTexture(c);map.mapping=T.EquirectangularReflectionMapping;map.colorSpace=T.SRGBColorSpace;
    reflection=map;
  }
  if(reflection)for(const m of Object.values(hall.paints)){m.envMap=reflection;m.envMapIntensity=m.name==="brass"?.75:m.name==="gem"?.37:.19}
  const coast=reachWeather(T,scene,P),landscape=await placeLandscape(T,scene,P,hall.maps,light);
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
  let yaw=0,tilt=campus?-.31:.13,radius=7.5,orbitYaw=campus?.216:.47,orbitTilt=campus?.403:.254,orbitRadius=campus?193:north?159:meta.large?108:99;
  let mode="overview",guide=null,drag,stick,tipUntil=0,arm=8,place="",elapsed=0,frame=0,rate=60,prev=performance.now();
  const pad={x:0,z:0},view=V(),target=V(),look=V();
  const boxes=P.blocks.filter(b=>b.kind!=="rail"&&b.kind!=="stringer");
  const itinerary=P.visit;
  let scoped=false,returnView="follow",pan=0,alt=0,magnification=23,attention=null;
  for(const f of P.slabs)if(f.y)boxes.push({x:(f.x1+f.x2)/2,y:f.y-.52,z:(f.z1+f.z2)/2,w:f.x2-f.x1,h:.55,d:f.z2-f.z1});
  for(const a of P.slabs.filter(f=>["room","hall","school"].includes(f.type)))if(campus&&a.y<18)boxes.push({x:(a.x1+a.x2)/2,y:a.y+H-.72,z:(a.z1+a.z2)/2,w:a.x2-a.x1,h:.74,d:a.z2-a.z1});
  boxes.push({x:0,y:H*3-.68,z:0,w:2*P.F,h:.68,d:2*P.D});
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
    if(dir.y<0)len=min(len,(y-p.y-.27)/-dir.y);
    const test=b=>{len=clip(x,y,z,dir.x,dir.y,dir.z,len,b)};
    for(const b of boxes)test(b);
    for(const a of P.stairs){
      if(abs((a.cross?z:x)-a.x)>a.w/2+len||y<a.y-.4||y>a.y+a.h+len)continue;
      for(let i=0;i<a.n;i++){
        const dz=(a.z1-a.z0)/a.n;
        const sy=a.y+a.h*(i+1)/a.n,sz=a.z0+(i+.5)*dz;
        const check=b=>test(a.cross?{...b,x:b.z,z:b.x,w:b.d,d:b.w}:b);
        check({x:a.x,y:a.n>90?sy-.51:a.y,z:sz,w:a.w,h:a.n>90?.51:sy-a.y,d:abs(dz)});
        if(abs(a.cross?dir.z:dir.x)>.13)for(const s of [-1,1])check({x:a.x+s*a.w/2,y:sy-.2,z:sz,w:.15,h:1.34,d:abs(dz)});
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
    tip(mode==="overview"?"T 自动探访　·　W 开始步行　·　拖动旋转":mode==="eye"?"第一人称":campus&&p.y< -42?"往前走到阵心　·　空格选层　·　2 到南校门":"M 楼层图　·　Shift 奔跑",mode==="overview"?99999:p.y< -42?5:2);
  }
  function reset(){
    by("lift").hidden=true;motor=P.create();state.player=p=motor.p;yaw=0;tilt=campus?-.31:.13;radius=7.5;cameraMode("follow");
  }
  function stop(){
    if(!guide)return;
    guide=null;by("tour").classList.remove("active");by("tour").innerHTML="探访 <kbd>T</kbd>";tip("已接手",1.4);
  }
  function tour(){
    if(plate>=0)folio(-1);if(guide){stop();return}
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
    const pitch=p.y< -40?-.34:P.stairs.some(a=>P.onStair(a,p.x,p.y,p.z))?.067:.111;
    yaw+=t*(1-Math.exp(-5.6*dt));tilt+=(pitch-tilt)*min(1,dt*4);
    guide.pause-=dt;
    const ds=guide.pause>0||abs(t)>.59?0:min(dist,7.84*dt);
    motor.move(dx*ds/(dist||1),dz*ds/(dist||1),dt);
    if(hypot(x-p.x,z-p.z)<.018){
      if(++guide.i>=itinerary.length){stop();tip("已绕行一周回到入口",3)}
      else{
        if(lookAt?.warp!=null)jump(lookAt.warp); guide.look=lookAt?.yaw==null?null:lookAt;guide.pause=lookAt?.hold??(campus&&[4,9,15,24,30,38,45,52].includes(guide.i)?.37:0);
      }
    }
  }
  function walking(dt){
    if(plate>=0||!by("lift").hidden)return;if(guide){walkRoute(dt);return}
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
    const a=P.stairs.find(s=>P.onStair(s,p.x,p.y,p.z));
    const foot=p.y+(a?.122:p.y===0?.061:.037);
    hero.position.set(p.x,foot,p.z);runner.update(state);
    contact.position.set(p.x,foot+.024,p.z);contact.rotation.set(-PI/2+(a?-Math.atan(a.h/(a.z1-a.z0)):0),a?.cross?PI/2:0,0,'YXZ');
    lantern.position.set(p.x,p.y+3.42,p.z+1.34);
    const outside=mode==="overview",room=P.roomAt(p.x,p.y,p.z);
    contact.visible=hero.visible=!outside;
    scene.fog.density=(campus?.0021:north?.00495:.0036)*(outside?min(1,camera.aspect):1);
    const padAt=activePad();
    lantern.color.set(padAt?0x67edff:0xffdfbf);lantern.intensity=padAt?11:5.4;
    if(padAt){contact.visible=false;hero.position.y+=.095}
    if(plate>=0){const [,,eye,focus,fov]=plates[plate];camera.position.set(...eye);camera.lookAt(...focus);camera.fov=fov;hero.visible=contact.visible=false}
    else if(outside){
      const dist=orbitRadius*max(1,1.22/camera.aspect);
      target.set(0,campus?14:meta.id==="port"?19:north?38:26,campus?45:0);
      camera.position.set(sin(orbitYaw)*cos(orbitTilt),sin(orbitTilt),cos(orbitYaw)*cos(orbitTilt)).multiplyScalar(dist).add(target);
      camera.lookAt(target);camera.fov=campus?45:46;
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
      const limit=eye?.025:boom(view,min(room?4.2:radius,radius-max(0,radius-4.35)*amount));
      if(campus&&p.z>102&&p.y>=0)arm=min(arm,3.24);arm=min(limit,arm+(limit-arm)*(1-Math.exp(-dt*9)));
      hero.visible=arm>1.06;
      camera.position.copy(target).addScaledVector(view,arm);
      view.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch));
      look.copy(camera.position).sub(view);camera.lookAt(look);camera.fov=eye?71:56+max(0,1-arm/3)*11;
    }
    if(!outside&&state.arrival&&state.time-state.arrival<.64){const q=(state.time-state.arrival)/.64;camera.fov+=sin(PI*q)*16;hero.visible=q>.44;lantern.intensity+=32*(1-q)}
    camera.updateProjectionMatrix();coast(state.time,camera);landscape(state.time);
    hall.tick(state.time,camera,plate>=0?camera.position:p,motor.opens,outside&&plate<4,renderer.shadowMap.needsUpdate);
  }
  function activePad(){return P.pads.find(a=>Math.abs(a.y-p.y)<.25&&hypot(p.x-a.x,p.z-a.z)<2.04)}
  function jump(k){
    const source=activePad(),end=source&&P.pads.find(a=>a.group===source.group&&a.k===k);if(!end)return;
    by("lift").hidden=true;
    const old=p.y;
    if(!motor.transfer(k))return;arm=.07;if(source.group==='校门'){yaw=0;tilt=k===0?-.17:-.48;}
    tip(end.group+"　·　"+end.name+"　 "+end.y+" m",2.55);
    by("flash").animate([{opacity:0},{opacity:.7,offset:.12},{opacity:0}],{duration:600});
    state.arrival=state.time;state.from=old;
  }
  function use(){
    if(!by("lift").hidden){by("lift").hidden=true;return}
    if(mode!=="overview"&&motor.location()==="校准室"&&p.z>3){folio(4);return}
    const a=activePad();if(mode==="overview"||!a)return;stop();input.clear();by("lift").replaceChildren();
    const title=document.createElement("h2");title.textContent=a.group+" · 魔晶传送";by("lift").append(title);
    P.pads.filter(r=>r.group===a.group).forEach((r,j)=>{
      const b=document.createElement("button");b.textContent=(j+1)+"　"+r.name+"　"+r.y+" m"+(a===r?"　所在层":"");b.disabled=a===r;b.onclick=()=>jump(r.k);by("lift").append(b)
    });by("lift").hidden=false
  }
  const plates=[
    ["承重","同矿对晶",[98,-21,119],[43,-23,91],54,"学院沿用了井下吊矿的旧术。工匠沿矿脉把母晶一剖为二，再将同一极面的两半相对。下晶锁进基岩，上晶嵌入承重拱。四组晶座各自托住一座矿台。"],
    ["校准","四处晶座",[62,-27,59],[47,-19,37],67,"两枚主晶的斥力与楼重相抵时，院楼就停在半空。负载变大，上晶下沉，斥力随间距缩短而增强。周围六枚斜晶负责纠偏，避免风把院楼推离地锚。"],
    ["通行","市集登校",[12,-34,100],[-3,-31.5,69],67,"地面传送阵只送人，四座地锚另有独立的晶源。选择南庭学舍，便能跨过 44.36 米的落差。抵达后沿左廊去藏书院，沿右廊去炼金院。"],
    ["应急","旧庭的石阶",[-162,14,71],[-95,-11,25],51,"暴雨或晶核失调时，学院先停用客运阵，由辅晶接替主晶。人从书库穿过西院高桥，沿 163 级长阶撤到旧庭。高桥只供通行，桥端滑座容许院楼小幅升降。"],
    ["实训","校准室",[-28.26,14.33,6.36],[-25.35,13.97,9.67],53,"下方的紫晶固定在台座里。给青晶加上黄铜砝码，看红针下移。间距缩短，斥力逐渐增大，托住新增的重量。卸下砝码，试件回到原位。"],
    ["研究","封晶实验室",[-9.5,44.62,6.64],[.4,45.3,-3],62,"北楼保留了最早的矿台。教学从辨认原矿开始，经过切晶、配对、校准，最后在这里研究怎样封存失稳的晶核。顶端悬置的样本与四角承重晶相互独立。"]
  ];
  let plate=-1,prior="overview";
  const notes=by("notes");
  function folio(index){
    if(!campus)return;
    hall.gauge.loaded=false;if(index<0){plate=-1;notes.hidden=true;by("lore").classList.remove("active");cameraMode(prior);return}
    if(plate<0)prior=mode;
    plate=index%plates.length;stop();input.clear();by("lift").hidden=by("keys").hidden=by("chooser").hidden=by("guide").hidden=true;
    mode="overview";by("tip").style.opacity=0;tipUntil=-1;by("lore").classList.add("active");notes.hidden=false;
    const [tag,title,eye,focus,angle,copy]=plates[plate];
    notes.innerHTML="<small>"+meta.name+"　/　设定提案　 0"+(plate+1)+"　"+tag+"</small><h2>"+title+"</h2><p>"+copy+"</p><footer></footer>";
    if(plate===4){
      const row=document.createElement("div");row.className="measure";
      const b=document.createElement("button"),read=document.createElement("output");read.id="reading";
      b.textContent="放上砝码";b.id="weight";b.onclick=()=>{hall.gauge.loaded=!hall.gauge.loaded;b.textContent=hall.gauge.loaded?"取下砝码":"放上砝码"};
      row.append(b,read);notes.insertBefore(row,notes.lastElementChild)
    }
    ["上一个","下一个","返回"].forEach((text,i)=>{const b=document.createElement("button");b.textContent=text;b.onclick=()=>folio(i===2?-1:(plate+(i?1:plates.length-1))%plates.length);notes.querySelector("footer").append(b)})
  }
  by("lore").hidden=!campus;by("lore").onclick=()=>folio(plate>=0?-1:0);


  function hud(){
    const loc=motor.location(),k=campus&&p.y< -40?0:Math.round(p.y/H);
    if(plate===4)by("reading").textContent="晶尖间距　"+(72.51-32*hall.gauge.y).toFixed(1)+" cm";
    const a=activePad(),btn=by("interact");btn.hidden=!a||!!guide||mode==="overview"||!by("lift").hidden;
    if(!btn.hidden)btn.innerHTML="魔晶传送　<kbd>空格</kbd>";
    if(mode!=="overview"&&loc==="校准室"&&!guide&&p.z>3){btn.hidden=false;btn.innerHTML="校准试验　<kbd>空格</kbd>"}
    if(a&&mode!=="overview")by("tip").style.opacity=0;
    const label=mode==="overview"?meta.map+"　/　"+meta.theme:loc+"　 "+p.y.toFixed(1)+" m";
    if(by("location").textContent!==label)by("location").textContent=label;
    if(place!==loc)place=loc;
    if(state.time>tipUntil)by("tip").style.opacity=0;
    if(by("guide").hidden)return;
    by("deck").textContent=meta.name+"　"+p.y.toFixed(1)+" m";
    by("next").textContent=campus&&p.y<-40?"下方是集市，图中浅色轮廓为上方的校园。在阵心按空格，选 2 到南校门。":campus?"左侧藏书院，右侧炼金院。青色菱形为传送台。主楼内向东走，可传送至讲堂与封晶实验室。":{"port":"先沿船台任选一侧上楼，二层西端找索具梯。三层短桥尽头通往后廊。","north-ebisdo":"摊街中段有横梯。二层东行栈梯、沿街西行栈梯都通往三层。","wood":"树根梯在古树西边，林冠横梯靠近二层前廊。顶层东边两室连通。","bell":"从钟下走到后墙，沿井架北梯上楼。校音南梯在钟井对面。","reed":"一层西边两室连通。船尾梯从后往前上楼，二层朝前廊找晾网横梯。","salt":"两池之间是直道，装盐梯在西边。二层沿前廊横穿晒台，再到结晶房。","sail":"后墙送粮梯从东向西上行，绕磨轴转直角接风轴侧梯。","tide":"贝泉西面有潜听梯。上楼绕过螺音池，向东走到墙边找回声梯。","kiln":"从计件室东边上运矿梯，二层前方是横向上炉梯，铸样室在顶层西侧。","star":"入夜阶沿东墙从后向前。二层前侧横月阶向西上行，守夜室与月相馆相连。"}[meta.id]+" 三层"+(P.frontExit?"前廊":"后廊")+(P.westExit?"西端":"东端")+"可下到地面。";
    const c=by("plan").getContext("2d");c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,492,430);
    const factor=campus?2.38:meta.large?5.84:7.65;c.setTransform(factor,0,0,factor,campus?302:246,campus?113:172);
    function rect(x,z,w,d,color){c.fillStyle=color;c.fillRect(x,z,w,d)}
    for(const f of P.slabs)if(Math.abs(f.y-k*H)<.05||p.y<-40&&f.type==="market"||campus&&p.y<.12&&f.type==="old")rect(f.x1,f.z1,f.x2-f.x1,f.z2-f.z1,["deck","court","quay"].includes(f.type)?"#6b6659":"#346069");
    if(!campus){for(const r of P.rooms)if(r.k===k)rect(r.l,r.a,r.r-r.l,r.b-r.a,"#614c3a");for(const f of P.landmarks)if(f.y<(k+1)*H&&f.y+f.h>k*H)rect(f.x-f.w/2,f.z-f.d/2,f.w,f.d,"#427d79")}
    for(const b of P.blocks)if(b.kind==="wall"&&k*H>=b.y-.15&&k*H<b.y+b.h)rect(b.x-b.w/2,b.z-b.d/2,b.w,b.d,"#dfc598");
    for(const b of P.stairs)if(b.y<=k*H&&k*H<=b.y+b.h)for(let i=0;i<b.n;i+=2){const t=b.z0+(b.z1-b.z0)*i/b.n;if(b.cross)rect(t,b.x-b.w/2,.43,b.w,"#ffd287");else rect(b.x-b.w/2,t,b.w,.43,"#ffd287")}
    for(const d of P.doors)if(d.level===k)rect(d.x-(d.side?.6:1.8),d.z-(d.side?1.8:.6),d.side?1.2:3.6,d.side?3.6:1.2,"#61ffcc");
    c.textAlign="center";c.fillStyle="#fff6d6";c.font="bold "+(campus?3.8:2.4)+"px sans-serif";
    if(campus){
      for(const r of P.extra)if(r.y===k*H)c.fillText(r.name,(r.l+r.r)/2,(r.a+r.b)/2,18.5);
      c.fillText("三陆大集市",0,56);if(k===0)c.fillText("旧庭",-105,-25);if(k<=3)c.fillText(k===3?"北院前庭":"主楼",0,3);
      for(const r of P.rooms)if(r.k===k)c.fillText(r.name,r.x,2,P.B-1);
    }else for(const r of P.rooms)if(r.k===k)c.fillText(r.name,r.x,r.z+.75,r.r-r.l-1);
    for(const r of P.pads)if(r.k===k||p.y<-40&&r.k===-1){c.save();c.translate(r.x,r.z);c.rotate(.785);rect(-1.76,-1.76,3.52,3.52,"#68e9ff");c.restore()}
    c.translate(p.x,p.z);c.rotate(-yaw);c.scale(8/factor,8/factor);c.beginPath();c.moveTo(0,-1.46);c.lineTo(1.02,1.15);c.lineTo(0,.68);c.lineTo(-1.02,1.15);c.closePath();c.fillStyle="#fff";c.fill();c.strokeStyle="#173144";c.stroke();
  }
  function panel(id){
    if(plate>=0)folio(-1);const next=by(id).hidden;by("chooser").hidden=by("guide").hidden=by("keys").hidden=by("lift").hidden=true;by(id).hidden=!next;
    by("map").classList.toggle("active",!by("guide").hidden);
  }
  by("choose").onclick=()=>panel("chooser");
  for(const a of Reaches.catalogue){
    const b=document.createElement("button");b.textContent=a.name.startsWith(a.map)?a.name:a.map+"　·　"+a.name;b.disabled=a===meta;
    b.onclick=()=>{params.set("site",a.id);params.delete("view");params.delete("lore");location.search=params};
    by("chooser").append(b)
  }

  function action(key){
    if(key===" "&&plate===4){by("weight").click();return}
    if(key==="g"){folio(plate>=0?-1:0);return}
    if(plate>=0&&["escape","t","v","f","r","m"," ","w","s","a","d"].includes(key))folio(-1);
    if(key===" ")use(); if(!by("lift").hidden&&/^[1-9]$/.test(key))by("lift").querySelectorAll("button")[Number(key)-1]?.click();
    if(key==="t")tour();
    if(key==="r"){stop();reset()}
    if(key==="f"){stop();cameraMode(mode==="eye"?"follow":"eye")}
    if(key==="v"){stop();cameraMode(mode==="overview"?"follow":"overview")}
    if(key==="m")panel("guide");
    if(key==="h")by("hud").hidden=!by("hud").hidden;
    if(key==="p")by("meter").hidden=!by("meter").hidden;
    if(key==="escape"){
      if(scoped)cameraMode(returnView);
      by("chooser").hidden=by("lift").hidden=true;stop();by("keys").hidden=by("guide").hidden=true;by("hud").hidden=false;by("map").classList.remove("active");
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
    if(plate>=0)folio(-1);stop();by("chooser").hidden=true;attention=null;drag=[e.pointerId,e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);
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
    else if(mode==="overview")orbitRadius=clamp(orbitRadius*s,campus?27:14,campus?310:194);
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
  window.reaches={get player(){return {...p}},get doors(){return [...motor.opens]},get view(){return mode},get touring(){return !!guide},get stats(){return {fps:rate,draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,pixels,light,place}}};
  if(campus&&params.has('lore'))folio(Math.max(0,Math.min(5,Number(params.get('lore'))||0)));
  if(!campus&&params.has("tour"))tour();
  by("loading").remove();prev=performance.now();requestAnimationFrame(render);
})().catch(error=>{console.error(error);document.querySelector("#loading small").textContent="载入失败　"+error.message});
