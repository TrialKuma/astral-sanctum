"use strict";
function makeCoastView(canvas,mapLabels,numberLayer){
  const T=window.RiftFileThree;
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-20,20,20,-20,.1,900);
  scene.background=new T.Color("#132b36");
  const hemi=new T.HemisphereLight("#ffeed6","#4e6878",1.72);scene.add(hemi);
  const sun=new T.DirectionalLight("#fff1d9",2.15);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00035;sun.shadow.normalBias=.07;
  scene.add(sun,sun.target);
  const lighting=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,metalness:.02,side:T.DoubleSide,flatShading:true});
  const water=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  function mesh(part){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(part.vertices,3));
    geo.setAttribute("color",new T.Float32BufferAttribute(part.colors,3));geo.computeVertexNormals();
    const isWater=part.name.startsWith("Water");
    const o=new T.Mesh(geo,isWater?water:lighting);o.name=part.name;
    o.castShadow=!isWater;o.receiveShadow=!isWater;return o;
  }
  for(const part of CoastArt.landscape())scene.add(mesh(part));
  const hero=mesh(expeditionFigure("pilot"));hero.scale.setScalar(1.12);scene.add(hero);
  const models=new Map(),creatures=Coast.sites.map(s=>{
    if(!models.has(s.kind))models.set(s.kind,mesh(expeditionFigure(s.kind)));
    const o=models.get(s.kind).clone();o.scale.setScalar(s.size);scene.add(o);return o;
  });
  const matCache=new Map();
  function material(hex,opacity=1){
    const k=hex+opacity;
    if(!matCache.has(k))matCache.set(k,new T.MeshBasicMaterial({color:hex,transparent:opacity<1,opacity,depthWrite:false,side:T.DoubleSide}));
    return matCache.get(k);
  }
  const ringGeometry=new T.RingGeometry(.91,1,42), discGeometry=new T.CircleGeometry(1,38);
  function flat(g,hex,alpha){
    const o=new T.Mesh(g,material(hex,alpha));o.rotation.x=-Math.PI/2;o.renderOrder=3;scene.add(o);return o;
  }
  const heroRing=flat(ringGeometry,"#ffe6a6",.92);
  const shellGlow=flat(ringGeometry,"#ffc677",.85);
  const warningEdge=flat(ringGeometry,"#ffba67",.98);
  const ward=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:"#9ceeff",transparent:true,opacity:.28,wireframe:true,depthWrite:false}));
  scene.add(ward);
  const pin=flat(ringGeometry,"#ffdb79",.85);
  const aim=flat(discGeometry,"#b6f6f1",.27),aimEdge=flat(ringGeometry,"#e0ffed",.87);
  const lineGeometry=new T.CylinderGeometry(1,1,1,6);
  const aimLine=new T.Mesh(lineGeometry,material("#9fe4d9",.70));scene.add(aimLine);
  const aimFan=new T.Mesh(new T.CircleGeometry(1,42,-.65,1.30),material("#ffdba5",.36));
  aimFan.rotation.order="YXZ";aimFan.rotation.x=-Math.PI/2;scene.add(aimFan);
  const markerGeometry=new T.OctahedronGeometry(.38),shotGeometry=new T.SphereGeometry(.22,8,5);
  const drops=new Map(),shots=new Map(),fxNodes=new Map(),warns=new Map();
  const barrier=new T.Group();scene.add(barrier);
  const gateBridge=Coast.bridges.find(b=>b.gate),gateY=Coast.deckHeight(gateBridge,.5);
  for(let i=-3;i<=3;i++){
    const bar=new T.Mesh(new T.CylinderGeometry(.11,.14,3.5,6),material("#c5945d"));
    bar.position.set(i*.75,1.55,0);barrier.add(bar);
  }
  const beam=new T.Mesh(new T.BoxGeometry(5.2,.28,.32),material("#765c49"));beam.position.y=1.65;barrier.add(beam);
  barrier.position.set(2.5,gateY,-32.5);
  const focus=new T.Vector3(),desired=new T.Vector3(),tmp=new T.Vector3(),axis=new T.Vector3(0,1,0);
  const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0);let width=0,height=0,lastMode=null,atlasSelection=null,dirty=true;
  function size(){
    const {width:w,height:h}=canvas.getBoundingClientRect();width=w;height=h;dirty=true;
    renderer.setSize(Math.max(1,w),Math.max(1,h),false);
  }
  new ResizeObserver(size).observe(canvas);size();
  function worldPoint(clientX,clientY){
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera({x:(clientX-r.left)/width*2-1,y:1-(clientY-r.top)/height*2},camera);
    plane.constant=-1;ray.ray.intersectPlane(plane,tmp);
    plane.constant=-Coast.floor(tmp.x,tmp.z);ray.ray.intersectPlane(plane,tmp);
    return {x:tmp.x,z:tmp.z};
  }
  function pos(x,y,z){
    tmp.set(x,y,z).project(camera);
    return {x:(tmp.x+1)*width/2,y:(1-tmp.y)*height/2};
  }
  function connect(o,x,y,z,X,Y,Z,radius){
    const v=new T.Vector3(X-x,Y-y,Z-z),l=v.length();
    o.position.set((x+X)/2,(y+Y)/2,(z+Z)/2);
    o.scale.set(radius,l,radius);o.quaternion.setFromUnitVectors(axis,v.normalize());
  }
  function sync(pool,items,make,place){
    const live=new Set(items);
    for(const [key,node] of pool)if(!live.has(key)){node.removeFromParent();pool.delete(key);}
    for(const key of items){
      let node=pool.get(key);if(!node){node=make(key);pool.set(key,node);scene.add(node);}
      place(node,key);
    }
  }
  const labels=Coast.islands.map(i=>{
    const tag=document.createElement("button");tag.type="button";tag.className="map-tag";tag.dataset.zone=i.id;
    tag.textContent=i.name;mapLabels.append(tag);return tag;
  });
  const textFx=new Map();
  const eliteIcon=new T.OctahedronGeometry(.76),preyIcon=new T.SphereGeometry(.64,10,7);
  const symbols=Coast.sites.map(s=>{
    const o=new T.Mesh(s.seal||s.type==="warden"?eliteIcon:preyIcon,material(Coast.resources[s.loot].color));scene.add(o);return o;
  });
  const routeLine=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:"#fff0a9",transparent:true,opacity:.75}));
  scene.add(routeLine);let lastRoute=null;
  return {worldPoint,screenPoint:(x,y,z)=>pos(x,y,z),render(game,atlas,selection,dt){
    if(atlas&&lastMode===true&&!dirty&&atlasSelection===selection)return;
    dirty=false;atlasSelection=selection;
    const s=game.state,p=s.player,aspect=width/Math.max(1,height);
    const cameraHeight=atlas?Math.max(164,214/aspect):Math.max(22,23/aspect);
    camera.left=-cameraHeight*aspect/2;camera.right=-camera.left;camera.top=cameraHeight/2;camera.bottom=-camera.top;camera.updateProjectionMatrix();
    desired.set(atlas?0:p.x,atlas?0:Coast.floor(p.x,p.z),atlas?-3:p.z);
    if(lastMode!==atlas)focus.copy(desired);else focus.lerp(desired,1-Math.exp(-dt*9));
    const camOffset=atlas?[0,178,119]:[0,27.5,20.8];
    const shakeX=(!atlas&&s.shake>0)?(Math.random()-.5)*s.shake*.9:0;
    const shakeZ=(!atlas&&s.shake>0)?(Math.random()-.5)*s.shake*.9:0;
    camera.position.set(focus.x+camOffset[0]+shakeX,focus.y+camOffset[1],focus.z+camOffset[2]+shakeZ);
    camera.lookAt(focus);camera.updateMatrixWorld();
    const shadowSize=atlas?123:38;
    Object.assign(sun.shadow.camera,{left:-shadowSize,right:shadowSize,top:shadowSize,bottom:-shadowSize,near:1,far:440});
    if(lastMode!==atlas)sun.shadow.camera.updateProjectionMatrix();
    if(atlas)document.querySelector(".scale-mark i").style.width=(20*height/cameraHeight)+"px";
    sun.target.position.copy(focus);sun.position.set(focus.x-83,focus.y+118,focus.z-61);
    lastMode=atlas;
    const t=s.time;
    hero.position.set(p.x,Coast.floor(p.x,p.z)+(p.moving ? .06*Math.abs(Math.sin(t*15)) : 0),p.z);
    hero.rotation.order="YXZ";hero.rotation.y=Math.atan2(p.dirX,p.dirZ);hero.rotation.x=p.roll>0?(1-p.roll/.27)*Math.PI*2:0;
    heroRing.position.set(p.x,Coast.floor(p.x,p.z)+.14,p.z);heroRing.scale.setScalar(atlas?1.9:1.05);
    ward.visible=!atlas&&p.shield>0;
    if(ward.visible){ward.position.copy(hero.position);ward.position.y+=1.05;ward.scale.set(1.12,1.40,1.12);ward.rotation.y=t*.8;}
    const crab=game.harbor;
    shellGlow.visible=!atlas&&!crab.dead&&(crab.open>0||crab.broken>0);
    if(shellGlow.visible){shellGlow.position.set(crab.x,Coast.floor(crab.x,crab.z)+.22,crab.z);shellGlow.scale.setScalar(2.15+.12*Math.sin(t*7));}
    barrier.visible=!game.opened();
    for(let j=0;j<creatures.length;j++){
      const m=s.mobs[j],o=creatures[j];o.visible=!m.dead;
      if(o.visible){
        o.position.set(m.x,Coast.floor(m.x,m.z)+(m.site.kind==="ray" ? .35*Math.sin(t*2.4+m.phase) : .07*Math.abs(Math.sin(m.anim*3))),m.z);
        o.rotation.y=m.dir;o.rotation.z=m.broken>0 ? .22 : 0;o.scale.setScalar(m.site.size*(m.flash>0?1.08:1));
        if(m.site.once){
          const lifting=m.warn?Math.min(1,(m.warn.duration-m.windup)*2):0;
          o.rotation.x=m.broken>0?-1.12:m.open>0?-.64:-.43*lifting;
          o.position.y+=m.broken>0 ? .42 : m.open>0 ? .26 : .24*lifting;
        }
      }
      const mark=symbols[j];mark.visible=atlas&&!m.dead;
      if(mark.visible){mark.position.set(m.x,Coast.floor(m.x,m.z)+2.7,m.z);mark.scale.setScalar(m.site.seal||m.site.type==="warden"?1.85:.8);}
    }
    const selected=Coast.islands.find(i=>i.id===selection),tracked=s.tracked;
    pin.visible=atlas||!!tracked;
    if(pin.visible){
      const u=atlas?selected:tracked;pin.position.set(u.x,Coast.floor(u.x,u.z)+.18,u.z);pin.scale.setScalar(atlas?5.2:1.45+.12*Math.sin(t*3));
    }
    aim.visible=aimEdge.visible=aimLine.visible=aimFan.visible=false;
    if(s.aim&&!atlas){
      const a=s.aim,id=a.i,d=Math.hypot(a.x-p.x,a.z-p.z)||1,v=Math.min(d,12);
      const dx=(a.x-p.x)/d,dz=(a.z-p.z)/d,x=p.x+dx*v,z=p.z+dz*v;
      if(id===1){
        aimFan.visible=true;aimFan.position.set(p.x,hero.position.y+.18,p.z);
        aimFan.rotation.y=Math.atan2(-dz,dx);aimFan.scale.setScalar(8.5);
      }else if(id===2){
        aimLine.visible=true;connect(aimLine,p.x,hero.position.y+.18,p.z,p.x+dx*13,hero.position.y+.18,p.z+dz*13,.31);
      }else{
        aim.visible=aimEdge.visible=true;
        const X=id===0?p.x:x,Z=id===0?p.z:z;
        aim.position.set(X,Coast.floor(X,Z)+.25,Z);aimEdge.position.copy(aim.position);
        aim.scale.setScalar(id===3?3.7:1.5);aimEdge.scale.copy(aim.scale);
      }
    }
    sync(drops,s.drops,d=>new T.Mesh(markerGeometry,material(Coast.resources[d.loot].color)),(o,d)=>{
      o.position.set(d.x,Coast.floor(d.x,d.z)+.75+.17*Math.sin(t*3),d.z);o.rotation.y=t*1.8;o.scale.setScalar(1.6);
    });
    sync(shots,atlas?[]:s.shots,()=>new T.Mesh(shotGeometry,material("#ffaf76")),(o,q)=>o.position.set(q.x,Coast.floor(q.x,q.z)+.85,q.z));
    sync(warns,atlas?[]:s.mobs.filter(m=>!m.dead&&m.warn),()=>flat(discGeometry,"#ff724f",.36),(o,m)=>{
      const close=m.site.pattern==="slam"||m.site.pattern==="charge"||m.site.once;
      const v=close?m.warn:m;o.position.set(v.x,Coast.floor(v.x,v.z)+.18,v.z);o.scale.setScalar(m.site.once?m.warn.radius:close?2.6:4.0);
    });
    const clawWarning=crab.warn;
    warningEdge.visible=!atlas&&!!clawWarning;
    if(warningEdge.visible){
      warningEdge.position.set(clawWarning.x,Coast.floor(clawWarning.x,clawWarning.z)+.21,clawWarning.z);
      warningEdge.scale.setScalar(clawWarning.radius*(.18+.82*(1-crab.windup/clawWarning.duration)));
    }
    const meshFx=s.effects.filter(e=>e.kind!=="number"&&!atlas);
    sync(fxNodes,meshFx,e=>e.kind==="ring"?flat(ringGeometry,e.color,.88):new T.Mesh(lineGeometry,material(e.color,.83)),(o,e)=>{
      const k=e.t/e.life;
      if(e.kind==="ring"){o.position.set(e.x,Coast.floor(e.x,e.z)+.22,e.z);o.scale.setScalar(.30+(e.radius||2)*k);}
      else connect(o,e.x,Coast.floor(e.x,e.z)+1.25,e.z,e.X,Coast.floor(e.X,e.Z)+1,e.Z,(e.kind==="fan"?.30:.09)*(1-k)+.017);
    });
    const words=new Set(atlas?[]:s.effects.filter(e=>e.kind==="number"));
    for(const [e,n] of textFx)if(!words.has(e)){n.remove();textFx.delete(e);}
    for(const e of words){
      let n=textFx.get(e);if(!n){n=document.createElement("span");n.textContent=e.text;n.style.color=e.color;if(e.size)n.style.fontSize=e.size+"px";numberLayer.append(n);textFx.set(e,n);}
      const pt=pos(e.x,Coast.floor(e.x,e.z)+2.4+e.t*2.8,e.z);
      n.style.transform="translate("+pt.x+"px,"+pt.y+"px) translate(-50%,-50%)";n.style.opacity=Math.min(1,(e.life-e.t)*4);
    }
    if(s.route[0]!==lastRoute){
      lastRoute=s.route[0];const line=s.route.filter((_,i)=>i%2===0).map(v=>new T.Vector3(v.x,Coast.floor(v.x,v.z)+.25,v.z));
      routeLine.geometry.dispose();routeLine.geometry=new T.BufferGeometry().setFromPoints(line);
    }
    routeLine.visible=!atlas&&s.route.length>1;
    if(atlas)Coast.islands.forEach((i,j)=>{
      const pt=pos(i.label[0],2.8,i.label[1]);const tag=labels[j];tag.style.left=pt.x+"px";tag.style.top=pt.y+"px";tag.classList.toggle("chosen",i.id===selection);
    });
    renderer.render(scene,camera);
  }};
}
