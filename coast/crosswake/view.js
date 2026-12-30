"use strict";

globalThis.CrosswakeView=(()=>{
  const $=id=>document.getElementById(id);
  const pitch=Math.PI*46/180,vertical=Math.sin(pitch);
  const T=globalThis.RiftFileThree;
  const icons=GrandeInsignia;
  const colors={ice:"#80ddff",fire:"#ff975d",wind:"#73efb3",earth:"#dc9b56",dark:"#d2a4ff",light:"#fff3ae",none:"#fffcf5"};
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  function cardArt(c){
    if(c.id==="S01"||c.id==="S02"){
      const src=c.id==="S01"?"tide":"cut";
      return '<span style="display:block;height:100%;background:url(./coast/crosswake/relics/'+src+'.webp) center/cover"></span>';
    }
    return icons.portrait(c.art||c.id);
  }
  function place(el,x,y) {
    el.style.transform="translate3d("+Math.round(x)+"px,"+Math.round(y)+"px,0) translate(-50%,-50%)";
  }
  function makeTag(m=null) {
    const el=document.createElement("div");
    el.className="tag"+(m?"":" hero");
    el.innerHTML="<b></b><div>"+(m?icons.crest(m.site.element):"")+"<u></u>"+
      (m?"<strong><em></em></strong>":"")+"</div><small></small>";
    $("labels").append(el);
    const bar=el.querySelector("u"),red=el.querySelector("em"),rim=el.querySelector("strong");
    const face=el.querySelector(".sigil"),hp=el.firstChild,label=el.lastChild;
    return function(g,x,y){
      const p=g.state.player,who=m||p;
      el.hidden=!!who.dead;
      if(el.hidden)return;
      place(el,x,y);
      hp.textContent=m?m.hp:p.hp+" / "+p.maxHp;
      bar.style.transform="scaleX("+Math.max(0,who.hp/who.maxHp)+")";
      if(!m){
        label.textContent=p.territory?(p.domain?"折射诡弹":"佩剑"):"";
        return;
      }
      const skip=m.broken>0;
      el.classList.toggle("broken",skip);
      rim.style.transform="scaleX("+(skip?m.broken/m.breakDuration:m.st/m.maxSt)+")";
      red.style.transform="scaleX("+(skip?0:m.red/Math.max(1e-7,m.st))+")";
      const a=g.state.aim;
      const affinity=a?g.rift.affinity(g.stats(),g.cards[a.slot],m.site.element):1;
      face.classList.toggle("weak",affinity>1);face.classList.toggle("resist",affinity<1);
    };
  }
  const tagHeight=m=>({brute:3.45,ray:2.05,crab:1.8,bellcrab:2.17}[m.site.kind]||2)*m.site.size;
  function floating(e,p,host,m){
    const el=document.createElement("div"),br=e.text==="BREAK",level=Number(e.broken===true)+Number(e.affinity==="weak"||!!e.crit);
    el.className="pop"+(br?" break":e.broken?" gold":"");
    const tag=e.affinity==="weak"?"WEAK":e.affinity==="resist"?"RESIST":"";
    if(tag){const small=document.createElement("small");small.textContent=tag;el.append(small);}
    el.append(document.createTextNode(br?"BREAK":String(e.digits||e.text)));
    if(!br)el.style.color=e.hurt?"#ffaca4":colors[e.element]||colors.none;
    const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz)||1;
    // Keep one stable world anchor per hit; turning and moving cannot flip it.
    const x=e.x+dx*.24/d,z=e.z;
    const y=m?tagHeight(m):2.16;
    host.append(el);
    return {e,el,x,y,z,br,level};
  }
  function materialRamp(root){
    const fabrics=new Set();
    root.traverse(node=>{
      const mat=node.material;
      if(!node.isSkinnedMesh||!mat?.isMeshStandardMaterial||fabrics.has(mat))return;
      fabrics.add(mat);
      const base=mat.onBeforeCompile;
      mat.onBeforeCompile=function(shader,...args){
        base.call(this,shader,...args);
        shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
          outgoingLight*=1.22;
          outgoingLight+=vec3(.088,.16,.23)*pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),3.1);
          #include <opaque_fragment>`);
      };
    });
  }
  async function create(){
    const canvas=$("scene");
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-10,10,7,-7,.08,100);
    const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:"low-power"});
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    scene.background=new T.Color(0x127d87);
    const sun=new T.DirectionalLight(0xffe8c2,1.95);
    sun.position.set(-7,13,4);sun.castShadow=true;
    sun.shadow.normalBias=.02;sun.shadow.bias=-.00022;
    sun.shadow.mapSize.set(1536,1536);
    Object.assign(sun.shadow.camera,{left:-11,right:11,bottom:-11,top:11,near:.2,far:39});
    sun.shadow.camera.updateProjectionMatrix();
    const fill=new T.DirectionalLight(0x82caff,1.2);fill.position.set(3,3,-6);
    scene.add(sun,fill,new T.HemisphereLight(0xd0ebff,0x6e8a99,1.45));
    const fx=ElementVFX.create(T,scene,()=>0,camera);
    const [court]=await Promise.all([CrosswakeCourt.create(T,scene),fx.ready,TideFauna.ready]);
    const marks=CrosswakeMarks.create(T,scene);
    const sockets=makeCombatPresentation();
    const creatures=TideFauna.create(T),skins=new Map(),heroes=new Map();
    let runner,hero,foes=[],owner,tags,indicators=[],previous=0;
    const sources=new WeakSet();
    let blade,gripped,actorScale;
    let w=0,h=0,scale=1,cx=0,cz=0;
    async function load(id){
      if(heroes.has(id))return heroes.get(id);
      const job=(async()=>{
        if(id==="sia"){
          if(!globalThis.CrosswakeSia)await CoastPlatform.browser.assets.script("./coast/crosswake/actors/sia.js",{keep:true});
          const sia=await CrosswakeSia.create(T);
          const root=new T.Group();
          root.name="汐雅";root.add(sia.root);
          actorScale=1.38;
          sia.root.scale.multiplyScalar(actorScale);
          gripped=CrosswakeBlade.create(T);
          gripped.scale.setScalar(.56);
          (sia.hand||sia.root).add(gripped);
          blade=CrosswakeBlade.create(T);blade.visible=false;scene.add(blade);
          return {actor:root,sia};
        }
        const model=await (id==="ric"?loadRic:loadKnibbs)(CoastPlatform.browser.assets.base64,true);
        materialRamp(model.actor);
        return model;
      })().catch(error=>{heroes.delete(id);throw error;});
      heroes.set(id,job);
      return job;
    }
    function attach(g,actor){
      const s=g.state;
      if(runner)runner.actor.visible=false;
      if(blade)blade.visible=false;
      runner=actor;hero=s.hero;owner=g;previous=0;
      // VFX and the pose player inspect the visible catalogue, not the saved roster.
      globalThis.Grande=g.campaign;
      globalThis.Rift=g.rift;
      if(!actor.actor.parent)scene.add(actor.actor);
      actor.actor.visible=true;
      fx.bind(actor.actor);
      for(const f of foes)f.visible=false;
      foes=s.mobs.map((m,j)=>{
        const key=j+":"+m.site.kind;
        if(!skins.has(key)){
          const model=creatures.spawn(m.site);scene.add(model);skins.set(key,model);
        }
        const f=skins.get(key);f.visible=true;return f;
      });
      $("labels").replaceChildren();$("readouts").replaceChildren();indicators=[];
      tags=[makeTag(),...s.mobs.map(m=>makeTag(m))];
      cx=0;cz=.2;
      resize();draw();
    }
    function resize(){
      w=canvas.clientWidth;h=canvas.clientHeight;
      const aspect=w/h,span=Math.max(12.9,Math.min(14.2,12.35+.5/aspect)*aspect);
      scale=w/span;
      Object.assign(camera,{left:-span/2,right:span/2,top:h/scale*.5,bottom:-h/scale*.5});
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75,Math.sqrt(2900000/(w*h))));
      renderer.setSize(w,h,false);
    }
    function cameraFrame(s,dt){
      const p=s.player,half=w/(2*scale),rate=1-Math.exp(-dt*9);
      const tx=Math.sign(p.x)*Math.max(0,Math.abs(p.x)-Math.max(2.7,half-2.45));
      const tz=.28+(p.z-3.7)*.18;
      cx+=(tx-cx)*rate;cz+=(tz-cz)*rate;
      const j=reduced?0:Math.min(.14,s.shake*.32);
      const dx=cx+Math.sin(s.time*117)*j,dz=cz+Math.cos(s.time*84)*j;
      camera.position.set(dx,.7+vertical*21,dz+Math.cos(pitch)*21);
      camera.lookAt(dx,.7,dz);camera.updateMatrixWorld();
    }
    const vec=new T.Vector3(),grip=new T.Vector3(),launch=new T.Vector3();
    function project(x,y,z){
      vec.set(x,y,z).project(camera);
      return [(vec.x+1)*w*.5,(1-vec.y)*h*.5];
    }
    function toWorld(x,y){
      return {x:cx+(x-w/2)/scale,z:cz+((y-h/2)/scale-.7*Math.cos(pitch))/vertical};
    }
    function readouts(s) {
      const p=s.player;
      let [x,y]=project(p.x,0,p.z);
      tags[0](owner,x,Math.min(h-17,y+Math.max(23,.41*scale)));
      const anchors=s.mobs.map(m=>project(m.x,tagHeight(m),m.z));
      // The elemental crest is left of the health bar. Reserve that width as
      // well, even while the nearer of the two opponents falls.
      const bar=Math.max(78,Math.min(Math.min(w,h)*.1,119));
      if(anchors.length===2&&Math.abs(anchors[0][1]-anchors[1][1])<37){
        const [a,b]=anchors[0][0]<=anchors[1][0]?anchors:[anchors[1],anchors[0]];
        const gap=Math.max(0,bar+29-b[0]+a[0]);
        if(gap>0){a[0]-=gap*.5;b[0]+=gap*.5;}
      }
      for(const [j,[x,y]] of anchors.entries()){
        tags[j+1](owner,Math.max(bar/2+24,Math.min(w-bar/2-3,x)),Math.max(47,y-14));
      }
      for(const e of s.effects)if(e.kind==="number"&&!sources.has(e)){
        sources.add(e);
        const victim=e.hurt?null:s.mobs.find(m=>m.site.id===e.readoutKey||(e.text==="BREAK"&&m.x===e.x&&m.z===e.z));
        const item=floating(e,p,$("readouts"),victim);
        // Choose once. A hit shake or the scale pulse must never switch lanes.
        const startY=project(item.x,item.y,item.z)[1];
        const side=item.x>0?1:-1;
        item.sideShift=!e.hurt&&!item.br&&startY<Math.max(146,h*.22)?side*Math.max(104,bar*1.24):0;
        if(!item.sideShift&&s.hero==="sia"&&s.blade&&e.skill===1)item.sideShift=side*Math.min(40,scale*.94);
        indicators.push(item);
      }
      for(let j=indicators.length-1;j>=0;j--){
        const {el,e,level,br,x,y,z,sideShift}=indicators[j],age=s.time-e.at;
        const life=br?.65:level===2?.93:level===1?.76:e.life;
        if(age>life){el.remove();indicators.splice(j,1);continue;}
        const k=age/life,u=1-(1-k)**3;
        let [tx,ty]=project(x,y,z);
        const pop=reduced?1:1+.24*Math.sin(Math.min(1,k*5)*Math.PI);
        const zoom=(br?1:level===2?1.59:level===1?1.22:e.hurt?.79:.88)*pop;
        // Give BREAK its own band just under the gauge. Damage rises from
        // above the health value, at a stable world point for the entire hit.
        const font=Math.max(22,Math.min(41,.032*Math.min(w,h)));
        ty+=br?18-u*6:e.hurt?-8-24*u:-38-font*zoom*.69-u*font;
        tx+=sideShift;
        if(Math.abs(sideShift)>90)ty+=42;
        ty=Math.max(51+font*zoom*.72,ty);
        tx=Math.max(45,Math.min(w-45,tx));
        el.style.transform="translate3d("+tx.toFixed(1)+"px,"+ty.toFixed(1)+"px,0) translate(-50%,-50%) scale("+zoom.toFixed(2)+")";
        el.style.opacity=Math.min(1,(1-k)*3.6);
      }
    }
    function siaPose(s,dt){
      const p=s.player,root=runner.actor,b=s.blade;
      const turn=Math.atan2(p.dirX,p.dirZ);
      let yaw=turn,motion="idle",elapsed=s.time,duration=1;
      const g=p.gesture,a=p.swing;
      if(s.finish&&!s.finish.win){
        motion="down";elapsed=s.time-s.finish.at;duration=1.35;
      }else if(p.evade&&s.time-p.evade.at<.37){
        motion="roll";elapsed=s.time-p.evade.at;duration=.37;
        yaw=Math.atan2(p.evade.ux,p.evade.uz);
      }else if(p.dash){
        motion="dash";elapsed=s.time-p.dash.at;duration=p.dash.duration;yaw=g.yaw;
      }else if(g&&s.time-g.at<.37&&g.spell===1){
        elapsed=s.time-g.at;duration=.39;motion="cast";yaw=g.yaw;
      }else if(a&&s.time-a.at<.405&&!b){
        motion="attack";elapsed=s.time-a.at;duration=.405;yaw=a.yaw;
      }else if(p.moving)motion="run";
      else if(b)yaw=Math.atan2(b.x-p.x,b.z-p.z);
      const d=yaw-root.rotation.y;
      if(s.time<.015)root.rotation.y=yaw;
      else root.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*(1-Math.exp(-dt*28));
      const wasVisible=blade.visible;
      blade.visible=!!b&&b.stage!=="launch";
      gripped.visible=!blade.visible&&motion!=="roll"&&motion!=="down";
      runner.sia.update({motion,elapsed,duration,speed:p.speed||0,bladeAway:blade.visible,
        side:a?.side||1,distance:p.travel},dt);
      if(blade.visible){
        const k=s.time-b.at;
        gripped.getWorldPosition(grip);
        if(!wasVisible)launch.copy(grip);
        const release=T.MathUtils.smoothstep(k-b.out.sk.delay,0,.09);
        const catchWeight=b.stage==="back"?1-T.MathUtils.smoothstep(Math.hypot(b.x-p.x,b.z-p.z),.08,1.6):0;
        blade.position.set(b.x,1.08+.115*Math.sin(k*12),b.z);
        blade.position.lerp(launch,1-release).lerp(grip,catchWeight);
        blade.rotation.set(.18*Math.sin(k*9),k*20,.21*Math.cos(k*7),"YXZ");
        blade.scale.setScalar(T.MathUtils.lerp(.56*actorScale,1.17+.08*Math.sin(k*19),release*(1-catchWeight)));
      }
    }
    function draw(){
      if(!owner)return;
      const s=owner.state,dt=Math.max(0,Math.min(.12,s.time-previous));previous=s.time;
      cameraFrame(s,dt);
      const p=s.player;
      court.update(s.time,dt);
      runner.actor.position.set(p.x,0,p.z);
      const sample=sockets.begin(s);
      if(hero==="sia")siaPose(s,dt);
      else runner.update(s,0,sample);
      for(const [j,m] of s.mobs.entries()){
        const f=foes[j];
        f.visible=!m.dead||s.time-m.fall<.40;
        if(f.visible)creatures.update(f,m,s.time,0,scale);
      }
      marks.draw(owner);
      const frame=sockets.project(s);
      const events=[];
      for(const e of frame.effects){
        if(hero==="sia"&&["element-flight","residue"].includes(e.kind))continue;
        // Attach the original visual skin to the simplified test variant.
        if(e.sk?.art)events.push({...e,sk:{...e.sk,id:e.sk.art}});
        else events.push(e);
      }
      fx.draw(events,frame);fx.render(renderer);
      readouts(s);
    }
    return {attach,load,draw,resize,toWorld,project,vertical};
  }
  return {create,cardArt};
})();
