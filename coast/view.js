"use strict";
function makeCoastView(canvas,mapLabels,numberLayer,library){
  const T=window.RiftFileThree;
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-20,20,20,-20,.1,900);
  scene.background=new T.Color("#275762");
  const hemi=new T.HemisphereLight("#eaf6ff","#96b2a9",1.53);scene.add(hemi);
  const sun=new T.DirectionalLight("#fff1df",2.14);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.bias=-.00035;sun.shadow.normalBias=.07;
  scene.add(sun,sun.target);
  // Both terrain textures are seamless in world space, including across mesh boundaries.
  function groundTexture(gravel) {
    const tile=document.createElement("canvas"); tile.width=tile.height=192;
    const ctx=tile.getContext("2d"),random=CoastArt.rng(gravel?71:321);
    ctx.fillStyle=gravel?"#eee9df":"#ecebdd";ctx.fillRect(0,0,192,192);
    for(let j=0;j<(gravel?4600:2500);j++){
      const x=random()*192,y=random()*192,w=random()*1.8+.4;
      ctx.fillStyle=j%3?"rgba(91,85,59,.17)":"rgba(255,252,230,.78)";
      ctx.fillRect(x,y,w,gravel?w*.65:.9);
      if(!gravel&&j%9===0){
        ctx.strokeStyle="rgba(81,92,58,.2)";ctx.lineWidth=.8;ctx.beginPath();
        ctx.moveTo(x,y);ctx.lineTo(x+2,y-3);ctx.moveTo(x,y);ctx.lineTo(x-1.2,y-2);ctx.stroke();
      }
    }
    const texture=new T.CanvasTexture(tile);
    texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    return texture;
  }
  const stone=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,metalness:.025,side:T.DoubleSide});
  const ground=stone.clone(),trail=stone.clone();
  ground.map=groundTexture(false);trail.map=groundTexture(true);
  const tideClock={value:0},waveStrength={value:1},water=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  water.onBeforeCompile=shader=>{
    shader.uniforms.tideClock=tideClock;shader.uniforms.waveStrength=waveStrength;
    shader.vertexShader="varying vec2 chartWater;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nchartWater = position.xz;");
    shader.fragmentShader="varying vec2 chartWater;\nuniform float tideClock;\nuniform float waveStrength;\n"+shader.fragmentShader.replace("#include <color_fragment>",[
      "#include <color_fragment>",
      "vec2 p = chartWater;",
      "float sweep = sin(p.y*1.83 + p.x*.31 + 1.14*sin(p.x*.33+p.y*.16) + tideClock*.8);",
      "float swell = sin(p.x*.61-p.y*.37+.72*sin(p.y*.49-tideClock*.16));",
      "float ripple = smoothstep(.89,.998,sweep)*smoothstep(.31,.93,swell);",
      "diffuseColor.rgb *= .97+.036*sin(p.x*.14+p.y*.26+tideClock*.27);",
      "diffuseColor.rgb += vec3(.050,.090,.081)*ripple*waveStrength;"
    ].join("\n"));
  };
  const foam=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const timber=stone.clone();timber.map=library.brushwork;
  const surfaces={ground,trail,structure:stone,timber,water,foam};
  function mesh(part){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(part.vertices,3));
    geo.setAttribute("color",new T.Float32BufferAttribute(part.colors,3));
    if(part.indices)geo.setIndex(part.indices);
    if(part.uvs)geo.setAttribute("uv",new T.Float32BufferAttribute(part.uvs,2));
    if(part.kind==="ground"||part.kind==="trail"){
      const uv=[];
      for(let i=0;i<part.vertices.length;i+=3)uv.push(part.vertices[i]/4,part.vertices[i+2]/4);
      geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
    }
    geo.computeVertexNormals();geo.computeBoundingSphere();
    const o=new T.Mesh(geo,surfaces[part.kind]);o.name=part.name;
    o.castShadow=part.kind==="structure"||part.kind==="timber";o.receiveShadow=["ground","trail","structure","timber"].includes(part.kind);return o;
  }
  const landscape=CoastArt.landscape(),tiles=new Map(),landmarks=[],guides=[];
  for(const part of landscape.groups)scene.add(mesh(part));
  for(const {x,y,z,lines} of landscape.guides){
    const face=document.createElement("canvas");face.width=320;face.height=lines.length*60+16;
    const ctx=face.getContext("2d");
    ctx.fillStyle="#273f3e";ctx.fillRect(0,0,face.width,face.height);
    ctx.lineWidth=4;ctx.strokeStyle="#b6a279";ctx.strokeRect(3,3,face.width-6,face.height-6);
    ctx.font="bold 39px 'Microsoft YaHei',sans-serif";ctx.textBaseline="middle";ctx.textAlign="center";ctx.fillStyle="#f0dfb6";
    lines.forEach((line,j)=>ctx.fillText(line,160,38+60*j));
    const texture=new T.CanvasTexture(face);texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    const h=lines.length*.64+.15,o=new T.Mesh(new T.PlaneGeometry(3.4,h),new T.MeshStandardMaterial({map:texture,roughness:.9}));
    o.position.set(x,y+1.09+h*.5,z+.07);scene.add(o);guides.push(o);
  }
  // On the full chart a tree is only a few pixels tall. Keep its position and
  // silhouette there, and draw the Blender branches and leaves at walking scale.
  const distant={
    pine:[new T.ConeGeometry(1.45,3.55,7),2.3,"#4b806a"],
    grove:[new T.IcosahedronGeometry(1.66,0),2.9,"#7c995e"],
    crag:[new T.DodecahedronGeometry(1,0),.5,"#9ca88f"],
    crystal:[new T.ConeGeometry(.47,1.7,5),.70,"#cc9b94"]
  };
  const chartScenery=new T.Group(),dummy=new T.Object3D();scene.add(chartScenery);
  for(const [key,[geometry,dy,tint]] of Object.entries(distant)){
    const list=landscape.props.filter(p=>p.key===key),mat=new T.MeshStandardMaterial({color:tint,roughness:.98});
    const batch=new T.InstancedMesh(geometry,mat,list.length);
    list.forEach((p,j)=>{
      dummy.position.set(p.x,p.y+dy*p.scale,p.z);dummy.rotation.y=p.yaw;
      dummy.scale.set(p.scale,p.scale*(key==="crag"?.76:1),p.scale);dummy.updateMatrix();batch.setMatrixAt(j,dummy.matrix);
    });
    batch.castShadow=true;batch.receiveShadow=true;batch.computeBoundingSphere();chartScenery.add(batch);
  }
  for(const p of landscape.props){
    if(["mill","beacon","orrery"].includes(p.key)){
      const o=library.figure(p.key);o.position.set(p.x,p.y,p.z);o.rotation.y=p.yaw;o.scale.setScalar(p.scale);
      landmarks.push(o);scene.add(o);continue;
    }
    const tx=Math.floor(p.x/22),tz=Math.floor(p.z/22),closeOnly=p.detail||p.key in distant,id=[tx,tz,closeOnly].join(",");
    if(!tiles.has(id))tiles.set(id,{x:(tx+.5)*22,z:(tz+.5)*22,closeOnly,items:new Map(),group:new T.Group()});
    const {items}=tiles.get(id);
    if(!items.has(p.key))items.set(p.key,[]);items.get(p.key).push(p);
  }
  for(const tile of tiles.values()){
    for(const [key,list] of tile.items)tile.group.add(library.instances(key,list));
    tile.items.clear();scene.add(tile.group);
  }
  landscape.groups.length=landscape.props.length=0;
  const hero=library.figure("pilot");hero.scale.setScalar(1.12);scene.add(hero);
  const creatures=Coast.sites.map(s=>{
    const o=library.figure(s.isBoss?s.type:s.kind);o.scale.setScalar(s.size);scene.add(o);return o;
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
  const ward=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:"#9ceeff",transparent:true,opacity:.28,wireframe:true,depthWrite:false}));
  scene.add(ward);
  const pin=flat(ringGeometry,"#ffdb79",.85);
  const aim=flat(discGeometry,"#b6f6f1",.27),aimEdge=flat(ringGeometry,"#e0ffed",.87);
  const lineGeometry=new T.CylinderGeometry(1,1,1,6);
  function aimFootprint(shape, color) {
    const { near, far, halfWidth, spread } = shape;
    const start = halfWidth + near * spread, end = halfWidth + far * spread;
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute([
      near, 0, -start, far, 0, -end, far, 0, end, near, 0, start
    ], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const footprint = new T.Mesh(geometry, material(color, .4));
    scene.add(footprint);
    return footprint;
  }
  const targeting = Expedition.targeting;
  const aimFan = aimFootprint(targeting.fan, "#ffdba5");
  const aimLine = aimFootprint(targeting.line, "#9fe4d9");
  const markerGeometry=new T.OctahedronGeometry(.38),shotGeometry=new T.SphereGeometry(.22,8,5);
  const drops=new Map(),shots=new Map(),fxNodes=new Map(),warns=new Map();
  const barrier=new T.Group();scene.add(barrier);
  const gateBridge=Coast.bridges.find(b=>b.gate),gatePoint=Coast.crossing(gateBridge,.5);
  const brass=new T.MeshStandardMaterial({color:"#bd965e",metalness:.48,roughness:.49});
  const gateIron=new T.MeshStandardMaterial({color:"#4c6463",metalness:.37,roughness:.64});
  function gatePart(geometry,mat,x,y,z){
    const o=new T.Mesh(geometry,mat);o.position.set(x,y,z);o.castShadow=true;barrier.add(o);
  }
  for(let i=-4;i<=4;i++){
    const x=i*gateBridge.width/9;
    gatePart(new T.CylinderGeometry(.09,.14,3,8),gateIron,x,1.5,0);
    gatePart(new T.ConeGeometry(.19,.42,4),brass,x,3.2,0);
  }
  for(const h of [.7,2.4])gatePart(new T.BoxGeometry(gateBridge.width,.18,.27),brass,0,h,0);
  for(const x of [-1.12,1.12])gatePart(new T.OctahedronGeometry(.46),brass,x,1.63,0);
  barrier.position.set(gatePoint.x,gatePoint.y,gatePoint.z);barrier.rotation.y=Math.atan2(gatePoint.dx,gatePoint.dz);
  const focus=new T.Vector3(),desired=new T.Vector3(),tmp=new T.Vector3(),axis=new T.Vector3(0,1,0);
  const faceNormal=new T.Vector3(0,0,1),slope=new T.Vector3();
  function groundMark(o,x,z,lift,up=faceNormal){
    const dx=Coast.floor(x-.5,z)-Coast.floor(x+.5,z),dz=Coast.floor(x,z-.5)-Coast.floor(x,z+.5);
    slope.set(T.MathUtils.clamp(dx,-.75,.75),1,T.MathUtils.clamp(dz,-.75,.75)).normalize();
    o.position.set(x,Coast.floor(x,z)+lift,z);o.quaternion.setFromUnitVectors(up,slope);
  }
  const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0);let width=0,height=0,lastMode=null,atlasSelection=null,dirty=true;
  function size(){
    const {width:w,height:h}=canvas.getBoundingClientRect();
    if(w===width&&h===height)return;
    width=w;height=h;dirty=true;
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
  const mapRoutes=Coast.bridges.map(b=>{
    const path=[...Coast.approach(Coast.byId.get(b.from),b.a),...b.points.slice(1,-1),...Coast.approach(Coast.byId.get(b.to),b.b).reverse()];
    const points=path.map(([x,z])=>new T.Vector3(x,Coast.floor(x,z)+.36,z));
    const line=new T.Line(new T.BufferGeometry().setFromPoints(points),
      new T.LineDashedMaterial({color:b.gate?"#e8bcad":"#ffe8a1",dashSize:1.4,gapSize:.65,depthTest:false,depthWrite:false}));
    line.computeLineDistances();line.renderOrder=4;scene.add(line);return {b,line};
  });
  return {worldPoint,screenPoint:(x,y,z)=>pos(x,y,z),render(game,atlas,selection,dt){
    if(atlas!==lastMode)size();
    if(atlas&&lastMode===true&&!dirty&&atlasSelection===selection)return;
    dirty=false;atlasSelection=selection;
    const s=game.state,p=s.player,aspect=width/Math.max(1,height);
    const chart=Coast.bounds;
    const cameraHeight=atlas?Math.max((chart.maxZ-chart.minZ)*.835+19,(chart.maxX-chart.minX+18)/aspect):Math.max(27.5,24/aspect);
    camera.left=-cameraHeight*aspect/2;camera.right=-camera.left;camera.top=cameraHeight/2;camera.bottom=-camera.top;camera.updateProjectionMatrix();
    desired.set(atlas?(chart.minX+chart.maxX)/2:p.x,atlas?0:Coast.floor(p.x,p.z),atlas?(chart.minZ+chart.maxZ)/2:p.z);
    if(lastMode!==atlas||focus.distanceToSquared(desired)>25*25)focus.copy(desired);else focus.lerp(desired,1-Math.exp(-dt*9));
    const camOffset=atlas?[0,178,119]:[0,25,25];
    const shakeX=(!atlas&&s.shake>0)?(Math.random()-.5)*s.shake*.9:0;
    const shakeZ=(!atlas&&s.shake>0)?(Math.random()-.5)*s.shake*.9:0;
    camera.position.set(focus.x+camOffset[0]+shakeX,focus.y+camOffset[1],focus.z+camOffset[2]+shakeZ);
    camera.lookAt(focus);camera.updateMatrixWorld();
    const shadowSize=atlas?210:38;
    Object.assign(sun.shadow.camera,{left:-shadowSize,right:shadowSize,top:shadowSize,bottom:-shadowSize,near:1,far:750});
    if(lastMode!==atlas){sun.shadow.camera.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;}
    renderer.shadowMap.autoUpdate=!atlas;
    if(atlas)document.querySelector(".scale-mark i").style.width=(20*height/cameraHeight)+"px";
    const lightDistance=atlas?2:1;
    sun.target.position.copy(focus);sun.position.set(focus.x-78*lightDistance,focus.y+107*lightDistance,focus.z+54*lightDistance);
    lastMode=atlas;
    const t=s.time,rangeX=cameraHeight*aspect*.5+21,rangeZ=cameraHeight*.68+24;
    const inView=(x,z)=>Math.abs(x-focus.x)<rangeX&&Math.abs(z-focus.z)<rangeZ;
    tideClock.value=t;waveStrength.value=atlas?.16:1;
    chartScenery.visible=atlas;
    for(const tile of tiles.values())tile.group.visible=atlas?!tile.closeOnly:inView(tile.x,tile.z);
    for(const o of guides)o.visible=!atlas&&inView(o.position.x,o.position.z);
    for(const o of landmarks){
      o.visible=atlas||inView(o.position.x,o.position.z);
      if(o.visible)library.pose(o,{Windmill:t/8,Lantern:t/7,Sidereal:t/21});
    }
    hero.position.set(p.x,Coast.floor(p.x,p.z)+(p.moving ? .045*Math.abs(Math.sin(t*15)) : 0),p.z);
    library.pose(hero,{Stride:p.moving&&!p.roll?t*1.55:0});
    hero.rotation.order="YXZ";hero.rotation.y=Math.atan2(p.dirX,p.dirZ);hero.rotation.x=p.roll>0?(1-p.roll/.27)*Math.PI*2:0;
    groundMark(heroRing,p.x,p.z,.26);heroRing.scale.setScalar(atlas?1.9:1.05);
    ward.visible=!atlas&&p.shield>0;
    if(ward.visible){ward.position.copy(hero.position);ward.position.y+=1.05;ward.scale.set(1.12,1.40,1.12);ward.rotation.y=t*.8;}
    const crab=game.harbor;
    shellGlow.visible=!atlas&&!crab.dead&&crab.broken>0;
    if(shellGlow.visible){groundMark(shellGlow,crab.x,crab.z,.27);shellGlow.scale.setScalar(2.15+.12*Math.sin(t*7));}
    barrier.visible=!game.opened();
    for(const {b,line} of mapRoutes)line.visible=atlas&&(b.from===selection||b.to===selection);
    for(let j=0;j<creatures.length;j++){
      const m=s.mobs[j],o=creatures[j];o.visible=!atlas&&!m.dead&&inView(m.x,m.z);
      if(o.visible){
        o.position.set(m.x,Coast.floor(m.x,m.z)+(m.site.kind==="ray" ? .35*Math.sin(t*2.4+m.phase) : .07*Math.abs(Math.sin(m.anim*3))),m.z);
        o.rotation.y=m.dir;o.rotation.z=m.broken>0 ? .22 : 0;o.scale.setScalar(m.site.size*(m.flash>0?1.08:1));
        library.pose(o,{Stride:m.anim*.63,Scuttle:m.anim*.72+t*.10,Drift:(t+m.phase)*.48,Sidereal:(t+m.phase)/8,Threat:m.warn?1-m.windup/m.warn.duration:0});
        if(m===crab){
          const lifting=m.warn?Math.min(1,(m.warn.duration-m.windup)*2):0;
          o.rotation.x=m.broken>0?-1.12:-.43*lifting;
          o.position.y+=m.broken>0 ? .42 : .24*lifting;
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
      const a=s.aim,id=a.i,d=Math.hypot(a.x-p.x,a.z-p.z)||1,v=Math.min(d,targeting.range);
      const dx=(a.x-p.x)/d,dz=(a.z-p.z)/d,x=p.x+dx*v,z=p.z+dz*v;
      if(id===1||id===2){
        const footprint = id===1 ? aimFan : aimLine;
        footprint.visible=true;footprint.position.set(p.x,hero.position.y+.18,p.z);
        footprint.rotation.y=Math.atan2(-dz,dx);
      }else{
        aim.visible=aimEdge.visible=true;
        const X=id===0?p.x:x,Z=id===0?p.z:z;
        aim.position.set(X,Coast.floor(X,Z)+.25,Z);aimEdge.position.copy(aim.position);
        aim.scale.setScalar(id===3?targeting.burstRadius:1.5);aimEdge.scale.copy(aim.scale);
      }
    }
    sync(drops,s.drops,d=>new T.Mesh(markerGeometry,material(Coast.resources[d.loot].color)),(o,d)=>{
      o.position.set(d.x,Coast.floor(d.x,d.z)+.75+.17*Math.sin(t*3),d.z);o.rotation.y=t*1.8;o.scale.setScalar(1.6);
    });
    sync(shots,atlas?[]:s.shots,()=>new T.Mesh(shotGeometry,material("#ffaf76")),(o,q)=>o.position.set(q.x,Coast.floor(q.x,q.z)+.85,q.z));
    sync(warns, atlas ? [] : s.mobs.filter(m => !m.dead && m.warn), m => {
      const mark = new T.Group();
      const base = new T.Mesh(m.warn.radius ? discGeometry : ringGeometry, material("#ff805f", .48));
      base.rotation.x = -Math.PI / 2;
      mark.add(base);
      if (m.warn.radius) {
        const timer = new T.Mesh(ringGeometry, material("#ffd390", .94));
        timer.rotation.x = -Math.PI / 2;
        timer.position.y = .03;
        mark.add(timer);
      }
      return mark;
    }, (mark, m) => {
      const warn = m.warn, center = warn.radius ? warn : m;
      groundMark(mark,center.x,center.z,.29,axis);
      mark.scale.setScalar(warn.radius || m.site.size * 1.4);
      if (warn.radius) mark.children[1].scale.setScalar(Math.max(.05, 1 - m.windup / warn.duration));
    });
    const meshFx=s.effects.filter(e=>e.kind!=="number"&&!atlas);
    sync(fxNodes,meshFx,e=>e.kind==="ring"?flat(ringGeometry,e.color,.88):new T.Mesh(lineGeometry,material(e.color,.83)),(o,e)=>{
      const k=e.t/e.life;
      if(e.kind==="ring"){groundMark(o,e.x,e.z,.29);o.scale.setScalar(.30+(e.radius||2)*k);}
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
