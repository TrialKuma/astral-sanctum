"use strict";
// The gallery uses the same scene, directional light, camera and game clock
// as the rest of the guild. Keep its packet requests off the first island.
function createGuildMeridian(T,guild,detail){
  const site=MeridianCourt,plan=site.plan,light=detail==="light";
  const origin=new T.Vector3(Grande.guildX+site.x,site.base,site.z);
  const group=new T.Group();
  group.name="北岗门 · 悬潮天衡院";group.position.copy(origin);group.visible=false;
  const section={value:new T.Vector4(0,0,0,0)},face={value:new T.Vector2(0,1)};
  const wing={value:new T.Vector4(origin.x,origin.z-2,0,0)};
  const cutEye={value:new T.Vector3()};
  // Remove the ceiling and the part of the front wall facing the player.
  // Use the same cut for depth so that an invisible roof cannot darken a room.
  function cut(mat){
    const base=mat.onBeforeCompile;
    mat.onBeforeCompile=shader=>{
      base.call(mat,shader);
      shader.uniforms.meridianSection=section;
      shader.uniforms.meridianEye=face;
      shader.uniforms.meridianWing=wing;
      shader.uniforms.meridianCamera=cutEye;
      shader.vertexShader="attribute vec4 meridianPivot; varying vec4 galleryPosition; uniform vec3 meridianCamera; uniform vec4 meridianSection;\n"+shader.vertexShader.replace("#include <project_vertex>",`
        #include <project_vertex>
        vec4 buildingPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          buildingPoint=instanceMatrix*buildingPoint;
        #endif
        galleryPosition=vec4((modelMatrix*buildingPoint).xyz,meridianPivot.x);
        if(meridianPivot.x>2.5){
          // Wall (3/4), upper coping (5/6), low coping (7/8). Both the
          // colour and depth passes use the play camera, never the sun.
          vec2 anchor=(modelMatrix*vec4(meridianPivot.yzw,1.)).xz;
          vec2 sides=(anchor-meridianSection.xz)*(meridianCamera.xz-anchor);
          bool front=(mod(meridianPivot.x,2.)>.5?sides.x:sides.y)>0.;
          galleryPosition.w=front?4.:3.;
          // The nearer arcade stays low until the runner reaches the next
          // landing, even after the far landing has come into view.
          if(meridianPivot.x>8.5){
            if(front)galleryPosition.y+=meridianSection.y-meridianCamera.y;
          }else if(meridianPivot.x>4.5 && (meridianSection.w!=1. || front!=(meridianPivot.x>6.5)
             || galleryPosition.y<meridianSection.y))galleryPosition.w=-1.;
        }else if(meridianPivot.x>0.5){
          vec3 axis=(modelMatrix*vec4(meridianPivot.yzw,1.)).xyz;
          galleryPosition.xz=axis.xz;
          if(meridianPivot.x>1.5)galleryPosition.y=axis.y;
        }
      `);
      shader.fragmentShader="varying vec4 galleryPosition; uniform vec4 meridianSection; uniform vec2 meridianEye; uniform vec4 meridianWing;\n"+
        shader.fragmentShader.replace("#include <clipping_planes_fragment>",`
        #include <clipping_planes_fragment>
        if(galleryPosition.w<0.)discard;
        vec3 rel=galleryPosition.xyz-meridianSection.xyz;
        float fore=dot(rel.xz,meridianEye);
        if(meridianSection.w>=0.){
          float foreground=galleryPosition.w>2.5?step(3.5,galleryPosition.w):
            galleryPosition.w>.5?step(.28,fore):smoothstep(.05,1.8,fore);
          float openTop=meridianSection.w>1.5?6.:mix(5.60,.96,foreground);
          // A closed bay stays sealed. Use the lower cap only for the
          // side between the camera and the player in the main hall.
          vec2 bay=galleryPosition.xz-meridianWing.xy;
          if(abs(bay.x)>17.64 && abs(bay.y)<6.09 && sign(bay.x)!=meridianWing.z)
            openTop=sign(bay.x)==meridianWing.w?.96:6.36;
          if(rel.y>openTop)discard;
        }`);
    };
  }
  let building,scans,pending,failedAt=-Infinity,redraw;
  function prepare(){
    if(pending)return pending;
    pending=(async()=>{
      scans=await meridianScans(T,light,guild);
      const hall=buildMeridian(T,group,meridianCraft(T,light,true),scans,light,plan);
      finishMeridianGuild(T,hall.root,light);
      const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
      cut(shadow);
      const done=new Set(),furnishings=new Map(),quay=hall.batches.find(b=>b.part==="quay").group;
      const fittings=hall.batches.find(b=>b.part==="fittings").group;
      const walls=hall.batches.find(b=>b.part==="walls").group;
      // Keep trees, the wagon and the avenue's lamps whole in section.
      quay.traverse(o=>{if(o.isMesh&&o.material.name!=="pave")o.material=o.material.clone()});
      hall.root.traverse(node=>{
        if(!node.isMesh&&!node.isPoints)return;
        if(node.parent===quay)return;
        // Keep movable props whole even when they stand in front of the
        // actor. Architectural materials are shared across the six rooms.
        if(hall.wings.equipment.has(node)||node.isInstancedMesh&&(node.parent===fittings||node.parent===walls)){
          const m=node.material;
          if(!m.isShaderMaterial){
            if(!furnishings.has(m))furnishings.set(m,m.clone());
            node.material=furnishings.get(m);
          }
          return;
        }
        if(node.castShadow)node.customDepthMaterial=shadow;
        const m=node.material;
        if(done.has(m))return;
        done.add(m);cut(m);
      });
      building=hall;redraw?.();
    })().catch(err=>{
      pending=null;failedAt=performance.now();
      console.error("悬潮天衡院加载失败",err);
      throw err;
    });
    return pending;
  }
  const near=(p,r)=>Math.abs(p.x-origin.x)<r&&Math.abs(p.z-origin.z)<r;
  // Outside, the walls stay opaque even on the far side of the towers.
  // Reuse the live skin, testing it against the opaque depth buffer. The
  // slight depth bias keeps the runner from highlighting their own back.
  const shade=new T.Group(),marker={value:new T.Vector3()};
  shade.name="天衡院 · 遮挡时的人影";shade.visible=false;
  const ink=new T.MeshBasicMaterial({color:0xffecad,depthFunc:T.GreaterDepth,depthWrite:false,
    transparent:true,blending:T.NoBlending,fog:false,toneMapped:false});
  ink.onBeforeCompile=shader=>{
    shader.uniforms.runnerMarker=marker;
    shader.vertexShader="uniform vec3 runnerMarker;\n"+shader.vertexShader.replace("#include <project_vertex>",`
      #include <project_vertex>
      vec4 eyeMarker=viewMatrix*vec4(runnerMarker,1.);
      eyeMarker.z+=1.38;
      vec4 silhouette=projectionMatrix*eyeMarker;
      gl_Position.z=gl_Position.w*silhouette.z/silhouette.w;
    `);
  };
  let subject;
  function showRunner(hero){
    shade.visible=!!hero;
    if(!hero)return;
    marker.value.copy(hero.position);marker.value.y+=1.16;
    if(subject===hero)return;
    shade.clear();subject=hero;
    hero.traverseVisible(o=>{
      if(!o.isSkinnedMesh)return;
      const mesh=new T.SkinnedMesh(o.geometry,ink);
      mesh.skeleton=o.skeleton;mesh.bindMatrix.copy(o.bindMatrix);
      mesh.frustumCulled=false;mesh.boundingSphere=o.boundingSphere||o.geometry.boundingSphere;
      mesh.matrixAutoUpdate=false;mesh.matrix=o.matrixWorld;
      shade.add(mesh);
    });
  }
  // Intersect the camera-to-runner segment with a rectangular footprint.
  // The stair profile and the sightline are both linear over this interval,
  // so checking both ends also catches the tall end of a receding stair.
  function obscures(p,eye,x,z,rx,rz,y,flight){
    const dx=eye.x-p.x||1e-8,dz=eye.z-p.z||1e-8;
    const tx=(x-p.x)/dx,tz=(z-p.z)/dz;
    const near=Math.max(0,tx-rx/Math.abs(dx),tz-rz/Math.abs(dz));
    const far=Math.min(1,tx+rx/Math.abs(dx),tz+rz/Math.abs(dz));
    if(near>=far)return false;
    const blocked=t=>{
      const top=flight?plan.rise(flight,p.z+dz*t)+.85:y;
      return top>p.y+.48+(eye.y-p.y-.48)*t;
    };
    return blocked(near)||blocked(far);
  }
  function update(s,atlas,camera,focus,hx,hz,sn,cs,hero){
    const {player:p,court}=s;
    shade.visible=false;
    const dx=p.x-Grande.guildX-40.8,dz=p.z-78;
    if(!atlas&&hero?.visible&&!attention&&Math.abs(dx)<27&&Math.abs(dz)<27&&
       Math.abs(dx*cs-dz*sn)<11&&dx*sn+dz*cs<10&&!GrandeCity.inTavern(p.x-Grande.guildX,p.z)&&
       obscures(hero.position,camera.position,Grande.guildX+40.8,78,9,6,hero.position.y+13))showRunner(hero);
    const visible=atlas?(!s.localAtlas||s.localZone==="guild"):
      Math.abs(focus.x-origin.x)<hx+97&&Math.abs(focus.z-origin.z)<hz+98;
    if(!visible||!court){group.visible=false;return}
    if(!building){
      if(!pending&&performance.now()-failedAt>4000)prepare().catch(()=>{});
      return;
    }
    group.visible=true;
    const u=p.x-origin.x,v=p.z-origin.z;
    const distance=Math.min(Math.max(Math.abs(u)-18,Math.abs(v)-12),Math.max(Math.abs(u)-27.7,Math.abs(v+2)-5.5));
    // The visitor crossing the actual threshold is the only reason for a
    // section. Never open the house just because it obscures the visitor.
    const inspect=attention&&!attention.scope?attention.room:null;
    // At walking height the camera is inside the room. Keep the ceiling
    // and the floor above the staircase, including the room's own soffit.
    const enclosed=!atlas&&court.inside&&!attention?.scope;
    const street=!atlas&&!attention&&Math.hypot(camera.position.x-p.x,camera.position.z-p.z)<4.5;
    const cutOpen=enclosed&&!street;
    const sliceY=Math.round(court.level/plan.H)*plan.H;
    if(cutOpen&&!attention&&hero?.visible&&Math.abs(court.level-sliceY)<.03)showRunner(hero);
    else if(!cutOpen&&!street&&!atlas&&!attention&&hero?.visible&&distance<45){
      const toward=-u*sn-v*cs,across=Math.abs(u*cs-v*sn);
      if(across<33&&toward> -20)showRunner(hero);
    }
    if(inspect)face.value.set(0,0);else face.value.set(sn,cs);
    // A floor and its furniture change together at the half landing.
    // The camera and the character still follow every individual tread.
    const lowerY=Math.floor((court.level+.16)/plan.H)*plan.H;
    cutEye.value.set(camera.position.x,origin.y+lowerY,camera.position.z);
    section.value.set(p.x,origin.y+sliceY,p.z,inspect?2:cutOpen?1:-1);
    const far=atlas||distance>33;
    const local={x:u,y:court.level,z:v};
    const eye={x:camera.position.x-origin.x,y:camera.position.y-origin.y,z:camera.position.z-origin.z};
    const side=Math.sign(eye.x-u);
    wing.value.z=court.room?.s||0;
    wing.value.w=cutOpen&&!inspect&&!wing.value.z&&side&&
      obscures(local,eye,22.85*side,-2,5.82,6.45,sliceY+plan.H)?side:0;
    building.tick(s.time,court.opens,enclosed,atlas,far,local);
    building.wings.section(inspect||(street&&court.room),local,eye,cutOpen,wing.value.w,sliceY);
    for(const {group:part,part:id} of building.batches){
      if(cutOpen&&id==="steps"){
        const a=part.userData.flight;
        const onSteps=Math.abs(u-a.x)<=a.w/2&&Math.abs(v)<=plan.L;
        if(!onSteps&&local.y<a.y+a.h&&obscures(local,eye,a.x,0,a.w/2+.46,plan.L,a.y,a))part.visible=false;
      }
      // The occupied shells contain their own door jambs and sills. Keep
      // the decorative outer arches with the facade when it is hidden.
      if(cutOpen&&id==="southFlight"&&court.level<2*plan.H-.05)part.visible=false;
      if(cutOpen&&id==="northPier"&&court.level<plan.H-.05)part.visible=false;
      if(cutOpen&&(id==="roof"||id==="detail"||id==="interior"&&court.level<plan.H-.05))part.visible=false;
      if(far&&(id==="fittings"||id==="hall"))part.visible=false;
    }
    for(const o of building.root.children)if(o.name==="潮汐摆")o.visible=enclosed&&court.level>=plan.H-.05;
    scans.cull(camera,cutOpen,far,origin,{x:u,y:sliceY,z:v});
  }
  // The room devices are local scenery, never inventory or combat state.
  const toggled=["减小炉火","放慢机芯","停下地球仪","关闭水阀","点亮床灯"];
  const shots=[
    [[1.66,2.12,1.84],[0,1.55,-3.8],47],
    [[-1.6,2.34,2.51],[0,2.58,-3.71],52],
    [[1.23,2.34,-2.15],[-2.43,2.06,.42],52],
    [[-.87,2.38,-2.65],[2.68,1.37,.27],51],
    [[1.66,2.26,1.58],[-1.66,1.6,-3.25],47]
  ];
  let attention=null;
  const target=new T.Vector3();
  function label(r){
    if(r.i===5)return attention?.scope?"收起望远镜":r.action;
    return building?.wings.actions[r.i]?toggled[r.i]:r.action;
  }
  function close(){
    if(!attention)return false;
    attention=null;
    document.body.classList.remove("court-focus","court-scope");
    return true;
  }
  function use(s){
    const room=s.court?.room;
    if(!building||!room||!s.running)return;
    if(attention?.scope){close();return}
    const scope=room.i===5;
    if(!scope)building.wings.interact(room);
    attention={room,scope,x:s.player.x,z:s.player.z,until:scope?Infinity:s.time+2.45,pan:0,fov:21};
    document.body.classList.add("court-focus");
    document.body.classList.toggle("court-scope",scope);
    return true;
  }
  function turn(delta){
    if(!attention?.scope)return false;
    attention.pan=plan.clamp(attention.pan+delta*.32,-.15,1.93);
    return true;
  }
  function magnify(delta){
    if(!attention?.scope)return false;
    attention.fov=delta?plan.clamp(attention.fov*Math.exp(delta),9,24):21;
    return true;
  }
  function compose(s,atlas,camera,aspect){
    const a=attention;
    if(!a)return;
    const p=s.player,r=a.room;
    if(atlas||s.court?.room!==r||!s.running||s.travel||s.aim||s.fallenAt!=null||
      s.time>=a.until||p.moving||p.roll||p.x!==a.x||p.z!==a.z){
      close();return;
    }
    if(a.scope){
      // Look back into the actual inland city, never the island showcase.
      const [x,z]=Grande.plan.blocks.find(b=>b[5]==="clock");
      camera.position.set(27.1,57.8,16.8).add(origin);
      const dx=Grande.guildX+x-camera.position.x,dz=z-camera.position.z;
      const sn=Math.sin(a.pan),cs=Math.cos(a.pan);
      target.set(camera.position.x+cs*dx+sn*dz,Grande.plan.height(x,z)+8,camera.position.z+cs*dz-sn*dx);
      camera.lookAt(target);
      camera.fov=T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(a.fov/2))/Math.min(aspect,1)));
    }else{
      const [[x,y,z],[u,v,w],fov]=shots[r.i];
      camera.position.set(r.x+x,r.y+y,r.z+z).add(origin);
      target.set(r.x+u,r.y+v,r.z+w).add(origin);
      camera.lookAt(target);camera.fov=fov+Math.max(0,1-aspect)*30;
    }
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    return a.scope?"scope":"room";
  }
  return {mount(scene,wake){scene.add(group,shade);redraw=wake},update,showRunner,label,use,close,compose,turn,magnify,target,
    preload:p=>near(p,127)?prepare():undefined,
    waiting:p=>!building&&near(p,44)&&pending};
}
