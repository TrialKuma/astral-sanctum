"use strict";

// One detached, painted coast rig covers both herds. Leave its visibility
// and its lifetime to the same render slot that the creature loop uses.
async function warmLusgateHerd(game,prepareMob,enqueue){
  if(!game||!prepareMob||!globalThis.WildEncounters)return;
  const mobs=game.state.mobs;
  const i=mobs.findIndex(m=>!m.dead&&m.site.home==="lusgate"&&m.site.coastRig&&m.site.kind==="stag");
  const mob=mobs[i];
  if(!mob||!game.canTravel(mob.site.home))return;
  try{await WildEncounters.warm(mob.site);}
  catch{return;} // The normal approach can still retry a missing skin.
  if(mob.dead||game.state.mobs[i]!==mob||!WildEncounters.loaded(mob.site))return;
  // The encounter margin is wider than the frustum. A parented stag can
  // still have been culled on every draw. The queue tracks drawn materials.
  enqueue(prepareMob(i,mob.site));
}

// Only after the shoreline has the outcrop scan, prepare one actual
// coastal tile. Reuse its live batch on approach, without fetching a pack.
async function warmLusgateBank(region,bank,active){
  const {tiles,materializeTile,harborRocks}=bank();
  if(!harborRocks)return;
  let best,distance=region.rx+region.rz;
  for(const tile of tiles.values()){
    const items=tile.items;
    if(!items?.has("harborRock")||!items.has("thrift")||!items.has("grove")||!items.has("pine"))continue;
    const d=Math.hypot(tile.x-region.x,tile.z-region.z);
    if(d<distance){best=tile;distance=d;}
  }
  if(!best)return;
  await harborRocks.prepare();
  if(!active())return;
  if(!best.group){
    materializeTile(best);
    best.group.visible=false;
  }
  best.group.traverse(o=>{if(o.isMesh)region.queueWarm(o);});
}

// The first pass only links what its camera sees. Use idle frames after
// arrival for the other outdoor angles, without uploading mesh buffers or
// changing visibility. Compile just one representative per material variant.
function warmLusgateViews(T,scene,renderer,platform,stage,prepareMob,shoreBatches){
  if(!renderer?.isWebGLRenderer||!renderer.compile||!platform.frame||!platform.idle)return;
  const seen=new WeakMap(),queue=[],pass=new T.Group();
  let scheduled=false,camera=null,scanned=false,arrival,stoneReady=false,bankStarted=false;
  const eligible=()=>camera&&stage.group.visible&&scene.environment===stage.mounted.sky;
  function record(o,priority){
    const mat=o.material;
    if(!o.isMesh||!mat||Array.isArray(mat)||!o.geometry?.attributes?.position)return;
    const flags=+!!o.isInstancedMesh+2*!!o.instanceColor+4*!!o.isSkinnedMesh+
      8*!!o.geometry.attributes.tangent+16*!!o.geometry.attributes.color+32*!!o.geometry.morphAttributes?.position;
    if(!seen.has(mat))seen.set(mat,new Set());
    const known=seen.get(mat);
    if(known.has(flags))return;
    known.add(flags);
    if(priority>0)queue.unshift(o);
    else if(priority===0)queue.push(o);
  }
  function scan(){
    scanned=true;
    warmLusgateHerd(arrival,prepareMob,stage.r.queueWarm);
    arrival=null;
    // Direct starts and warps both linked their actual view before this
    // idle callback. Keep these out of the queue, including shared mats.
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(
      camera.projectionMatrix,camera.matrixWorldInverse));
    scene.traverseVisible(o=>{
      if(o.isMesh&&o.layers.test(camera.layers)&&(!o.frustumCulled||
          (o.boundingSphere||o.geometry.boundingSphere)&&frustum.intersectsObject(o)))record(o,-1);
    });
    for(const o of queue.splice(0))record(o,1);
    // The district and the coastal library share some distant surfaces,
    // but only the city has this combination of fog, light and environment.
    const roads=new Set(Coast.bridges.map(b=>b.name).filter(Boolean));
    scene.traverse(o=>{
      if(!o.isMesh)return;
      if(o.name==="海岸林 · 岩石")stoneReady=true;
      if(/^(?:海岸林 · |蓝草 · |LusgateAir|LusgateBanks)/.test(o.name)||
          / \/ (?:ground|paths|boards|masonry)$/.test(o.name)||roads.has(o.name)||o.material?.name==="Isles | Painted")record(o,0);
    });
    stage.group.traverse(o=>{
      // The walkers share geometry but dyed residents can use different
      // fabric programs. They are already mounted, including hidden ones.
      if(o.isSkinnedMesh&&o.material?.name?.startsWith("lu-")||
          /^(?:paving|urn|blade|clump|waterway|waterends|lu-return-rail|lu-return-flight|lu-return-porch|lu-awning|lu-workbench|lu-stamp|lu-pot|grove|spire) · /.test(o.name))record(o,0);
    });
  }
  function schedule(){
    if(scheduled||!eligible()||scanned&&!queue.length&&(!stoneReady||bankStarted))return;
    scheduled=true;
    platform.frame(()=>platform.idle(flush,180,16));
  }
  function flush(){
    scheduled=false;
    if(!eligible())return;
    if(!scanned)scan();
    if(stoneReady&&!bankStarted){
      bankStarted=true;
      if(shoreBatches)warmLusgateBank(stage.r,shoreBatches,eligible);
    }
    if(!queue.length)return;
    const work=queue.splice(0,3);
    pass.traverse=visit=>work.forEach(visit);
    // WebGLRenderer.compile submits the link requests without querying
    // uniforms. Let the driver finish between frames, with no blocking poll.
    renderer.compile(pass,camera,scene);
    delete pass.traverse;
    schedule();
  }
  stage.r.queueWarm=o=>{
    if(o.name==="海岸林 · 岩石")stoneReady=true;
    if(scanned)record(o,1);else queue.push(o);
    schedule();
  };
  return (eye,game)=>{camera=eye;if(!scanned)arrival=game;schedule();};
}

// The map uses the coast light rig. Link only the three expensive programs
// as their actual meshes become available on the first chart, without
// pulling terrain, render targets or paint forward into gameplay.
function warmFirstAtlas(T,scene,renderer,causeway){
  const pass=new T.Group();
  let camera,bedDone=!causeway,guildDone=false,washDone=false;
  function link(mesh){
    // Restrict the pass to this surface; the overview has its own horizon.
    pass.traverse=visit=>visit(mesh);
    try{renderer.compile(pass,camera,scene);}
    finally{delete pass.traverse;}
    // Submit before the CPU builds the chart, without waiting for a result.
    renderer.getContext?.().flush();
  }
  function terrain(){
    let ground;
    scene.traverse(o=>{if(o.isMesh&&o.userData.guildOverview)ground=o;});
    if(!ground)return;
    scene.removeEventListener("atlas-terrain",terrain);
    guildDone=true;
    link(ground);
  }
  return (eye,wash)=>{
    if(!eye){
      if(camera&&!guildDone)scene.removeEventListener("atlas-terrain",terrain);
      camera=null;return;
    }
    const opening=!camera;
    camera=eye;
    if(!bedDone){
      const bed=scene.getObjectByProperty("material",causeway);
      if(bed?.isMesh)link(bed);
      bedDone=true;
    }
    if(wash&&!washDone){
      const ink=scene.getObjectByName("海陆图 · 岸色");
      if(ink){link(ink);washDone=true;}
    }
    // The guild creates its chart later in the same update and announces
    // it before drawing. Island arrival can emit the same event earlier.
    if(opening&&!guildDone)scene.addEventListener("atlas-terrain",terrain);
  };
}

// Keep detailed destinations out of a coastal start. The small atlas
// reliefs share the surveyed origins but never act as terrain in play.
function streamWorld({T,scene,sun,hemi,renderer,library,sight,causeway,redraw,prepareMob,shoreBatches,platform=CoastPlatform.browser}){
  const world=globalThis.GrandeWorld;
  const coast={sun:sun.clone(),hemi:hemi.clone(),background:scene.background.clone(),fog:null};
  const defaults={mapping:renderer?.toneMapping,exposure:renderer?.toneMappingExposure,clip:renderer?.localClippingEnabled,
    environment:scene.environment,intensity:scene.environmentIntensity,background:scene.backgroundIntensity,
    skyYaw:scene.backgroundRotation?.y,lightYaw:scene.environmentRotation?.y};
  const backdrop=coast.background.clone(),air=scene.fog?.color?.clone();
  let panorama=null,approach=null,fieldCamera;
  const stages=new Map(),models=new Map();
  const idle=fn=>platform.idle(fn,500);
  const distance=(p,r)=>Math.hypot(Math.max(0,Math.abs(p.x-r.x)-r.rx),Math.max(0,Math.abs(p.z-r.z)-r.rz));
  const detail=library.detail;
  function install(stage){
    // A mount owns its environment even when hidden. Neither its fog nor its
    // lights should affect the coast while assets finish in the background.
    const group=new T.Group();
    group.name="land-"+stage.r.id;group.visible=false;
    const light=stage.sun=coast.sun.clone(),sky=stage.hemi=coast.hemi.clone();
    stage.mounted=stage.r.mount({T,scene:group,sun:light,hemi:sky,detail,renderer,sight,causeway});
    if(stage.r.id==="lusgate"&&stage.mounted.sky){
      stage.clouds=globalThis.LusgateClouds?.create(T,group,stage.mounted.sky,stage.r,detail==="light");
    }
    stage.group=group;
    if(stage.r.id==="lusgate")stage.warm=warmLusgateViews(T,scene,renderer,platform,stage,prepareMob,shoreBatches);
    scene.add(group);redraw();
  }
  function request(stage,immediate){
    if(stage.group||platform.time()<stage.retry)return;
    if(stage.loading){
      if(immediate)stage.start?.();
      return;
    }
    const run=async()=>{
      if(stage.start!==run)return;
      stage.start=null;
      stage.started??=platform.time();
      try{
        if(!stage.r.templates){
          stage.r.prepareRenderer?.({scene,renderer,camera:fieldCamera,causeway,actor:library.runner?.actor});
          await stage.r.prepare(T,detail);
        }
        install(stage);
        stage.failure=null;stage.failures=0;
      }catch(err){
        stage.failure=err;
        stage.failures++;
        stage.retry=platform.time()+3500;
        console.warn("地图加载未完成，将重试",stage.r.id,err);
      }finally{stage.loading=false;}
    };
    stage.loading=true;stage.start=run;
    if(immediate)run();else idle(run);
  }
  for(const r of world.regions.values()){
    const bridge=Coast.bridges.find(b=>b.to===r.id);
    const stage={r,bridge,loading:false,retry:0,failures:0,group:null,approach:{id:r.id,blend:0}};
    stage.retryNow=()=>{
      if(stage.group||stage.loading||!stage.failure)return;
      stage.retry=0;
      request(stage,true);
    };
    stages.set(r.id,stage);
    if(r===library.arrival)install(stage);
  }
  let atlasLoading=false,atlasRetry=0,atlasWash,atlasLink;
  async function relief(){
    if(models.size===stages.size||atlasLoading||platform.time()<atlasRetry)return;
    atlasLoading=true;
    try{
      const shared=globalThis.GrandeAtlasLOD?null:platform.assets.script("./coast/assets/atlas-regions.js?v=12i&rev=d2e49b2cdbba",{keep:true});
      await Promise.all([...stages.values()].map(async({r})=>{
        if(models.has(r.id))return;
        if(!r.relief)await shared;
        const group=await (r.relief?r.relief(T):GrandeAtlasLOD.create(T,r.id));
        group.position.set(r.x,0,r.z);group.visible=false;
        scene.add(group);models.set(r.id,group);redraw();
      }));
    }catch(err){
      atlasRetry=platform.time()+3500;
      console.warn("地图缩景加载未完成，将重试",err);
    }finally{atlasLoading=false;}
  }
  // Opening the local chart is the first opportunity to switch to the
  // world chart. Avoid competing with the first street and combat assets.
  if(!globalThis.CoastDelivery?.catalog)idle(relief);
  // Headlands share the upland survey, but their owner is the adjoining
  // district. A shelf with t=1 must never trigger a passage or hand-off.
  function locate(p){
    const host=world.at?.(p);
    if(host)return {host};
    const road=Coast.deck?.(p.x,p.z)||Coast.uplands?.at(p.x,p.z);
    return road?.b.coast?{host:world.regions.get(road.b.to)}:{road};
  }
  function blocked(p){
    const {host,road}=locate(p);
    const stage=stages.get(host?.id||road?.b.to);
    if(!stage)return "";
    const {r,bridge}=stage;
    if(stage.group){
      const message=stage.mounted.waiting?.(p);
      if(message&&r.loadState?.phase==="rooms")return {message,state:r.loadState};
      return message||"";
    }
    // A cold download must keep the last complete frame rather than show
    // the end of the trail hanging over the sea. Never stop at a locked gate.
    if(!host&&(road.t<=.5||margin(p,r,distance(p,r))>Math.min(54,bridge.length*.32)))return "";
    request(stage,true);
    if(r.loadState){
      const paused=stage.failure&&!stage.loading;
      return {message:(stage.failure?"正在重新载入":"正在载入")+r.name,
        state:r.loadState,started:stage.started,failures:stage.failures,
        retryAt:paused?stage.retry:0,retry:paused?stage.retryNow:null};
    }
    return stage.failure?"正在重新载入"+r.name+"…":"正在载入"+r.name+"…"+(r.progress?Math.floor(100*r.progress)+"%":"");
  }
  // The northern coast is irregular and reaches the south edge of its
  // survey. Elsewhere the corners of the survey lie outside the hills.
  // Measure the apron from the shore even on a wide, off-road approach.
  function margin(p,r,near){
    if(r.landscape?.coast)return near;
    const radius=Math.hypot((p.x-r.x)/r.rx,(p.z-r.z)/r.rz);
    return Math.max(0,radius-1)*Math.min(r.rx,r.rz);
  }
  function atmosphere(env,blend){
    const sky=env.group||env;
    const texture=env.mounted?.sky||null;
    // A local sky may draw its own clouds while retaining the fixed light probe.
    scene.background=blend===1?(!env.clouds&&texture||sky.background):backdrop.copy(coast.background).lerp(sky.background,blend);
    if(panorama!==texture){
      panorama=texture;
      scene.environment=texture||defaults.environment;
      scene.backgroundIntensity=texture?1.07:defaults.background;
      if(scene.backgroundRotation)scene.backgroundRotation.y=texture?.67:defaults.skyYaw;
      if(scene.environmentRotation)scene.environmentRotation.y=texture?.67:defaults.lightYaw;
      renderer.toneMapping=texture?T.NeutralToneMapping:defaults.mapping;
      renderer.localClippingEnabled=!!texture||defaults.clip;
    }
    if(texture){
      scene.environmentIntensity=.74*blend;
      renderer.toneMappingExposure=defaults.exposure+(.985-defaults.exposure)*blend;
    }else if(renderer){
      scene.environmentIntensity=defaults.intensity;
      renderer.toneMappingExposure=defaults.exposure;
    }
    scene.fog=sky.fog||null;
    hemi.color.copy(env.hemi.color);hemi.groundColor.copy(env.hemi.groundColor);
    hemi.intensity=env.hemi.intensity;
    sun.color.copy(env.sun.color);sun.intensity=env.sun.intensity;
    if(blend===1)return;
    const fade=1-blend;
    hemi.color.lerp(coast.hemi.color,fade);hemi.groundColor.lerp(coast.hemi.groundColor,fade);
    hemi.intensity+=(coast.hemi.intensity-hemi.intensity)*fade;
    sun.color.lerp(coast.sun.color,fade);
    sun.intensity+=(coast.sun.intensity-sun.intensity)*fade;
    // Interpolate fog density, not the distant clear-air clipping plane.
    // Never edit the district's own per-frame weather or gallery view.
    const fog=sky.fog;
    if(!fog)return;
    const mixed=env.mist??=fog.clone();
    mixed.color.copy(air||coast.background).lerp(fog.color,blend);
    if(fog.isFogExp2)mixed.density=fog.density*blend;
    else{
      mixed.near=fog.near;
      mixed.far=fog.near+(fog.far-fog.near)/Math.max(.001,blend);
    }
    scene.fog=mixed;
  }
  function update(frame){
    const {s,p,atlas,inView}=frame;
    if(!atlas)fieldCamera=frame.camera;
    if(atlas){
      relief();
      if(!atlasWash&&models.size===stages.size&&renderer?.isWebGLRenderer){
        atlasWash=globalThis.CoastAtlasWash?.create({T,scene,renderer,models,chart:Coast,
          background:coast.background,detail,idle,redraw});
      }
    }
    atlasWash?.(atlas);
    const {host,road}=atlas?{}:locate(p);
    let env=coast,blend=1;
    approach=null;
    for(const stage of stages.values()){
      const {r,bridge}=stage;
      // Changing the legend during a drag must never swap the coastline,
      // cast shadows or change the lighting on the whole chart. A resident
      // scene is only a fallback until its printed relief is ready.
      const model=models.get(r.id);
      const local=atlas&&!model&&s.localAtlas&&s.localZone===r.id&&!r.relief;
      if(model)model.visible=atlas;
      const mouth=bridge?Math.hypot(p.x-bridge.b[0],p.z-bridge.b[1]):Infinity;
      const near=distance(p,r);
      const pass=bridge?.pass,here=host===r,crossing=bridge&&road?.b===bridge;
      const gap=crossing?margin(p,r,near):Infinity;
      // A corner of the northern survey is close to the outer islands.
      // Only the mainland approach needs its full scene, never those islands.
      const adjacent=!!bridge&&!atlas&&!host&&(pass?mouth<125:near<75||mouth<226)&&
        (crossing||Coast.land?.(p.x,p.z)?.id===bridge.from);
      const incoming=crossing&&(road.t>=(pass ? .32 : .16)||gap<136);
      if(bridge&&!stage.group&&!atlas&&(here||(incoming||adjacent)&&!(frame.game?.passageLock?.(bridge)>0))){
        request(stage,here||near<50);
      }
      if(!stage.group)continue;
      stage.group.visible=local||here||gap<76||adjacent&&(pass?mouth<94:near<76||inView(...bridge.b));
      if(stage.clouds)stage.clouds.visible=false;
      if(!stage.group.visible)continue;
      stage.mounted.update(frame);
      const t=local||here?1:Math.max(0,1-gap/Math.min(76,bridge.length*.4));
      if(t>0){
        env=stage;
        blend=t*t*(3-2*t);
        if(!atlas){
          approach=stage.approach;
          approach.blend=blend;
        }
      }
    }
    atmosphere(env,blend);
    if(!atlas)atlasLink?.(null);
    stages.get("lusgate")?.warm?.(!atlas&&env.r?.id==="lusgate"&&blend===1&&!s.arch?.world?.home?fieldCamera:null,frame.game);
    if(!atlas)env.clouds?.update(frame,blend,sun,hemi);
    // The opening pass already linked the coast. After a warp the new
    // lighting affects the hero, water and terrain as well as the street.
    // Wait for the final transforms and visibility flags of this frame.
    if(!atlas&&env.r?.id==="lusgate"&&env.r!==library.arrival&&!env.linked&&fieldCamera&&renderer.compile){
      const before=scene.onBeforeRender;
      scene.onBeforeRender=function(gl,root,camera,...rest){
        scene.onBeforeRender=before;
        before?.call(this,gl,root,camera,...rest);
        if(camera!==fieldCamera||!env.group.visible){env.linked=false;return;}
        const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(
          camera.projectionMatrix,camera.matrixWorldInverse));
        const pass=new T.Group();
        pass.traverse=visit=>scene.traverseVisible(o=>{
          if(o.material&&(!o.frustumCulled||frustum.intersectsObject(o)))visit(o);
        });
        gl.compile(pass,camera,scene);
      };
      env.linked=true;
    }
  }
  function warmAtlas(camera){
    if(!camera?.isOrthographicCamera||!renderer?.isWebGLRenderer||!renderer.compile)return;
    atlasLink??=warmFirstAtlas(T,scene,renderer,causeway);
    atlasLink(camera,atlasWash);
  }
  return {blocked,update,warmAtlas,ready:id=>!!stages.get(id)?.group,get approach(){return approach;}};
}
