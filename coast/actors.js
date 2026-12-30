"use strict";

// GLB is embedded in a classic script so a double-clicked copy can use the
// same meshes and animation clips as an HTTP deployment.
async function loadCoastLibrary(withRunner=false,autumn=false,detail="light",inland=false) {
  const T=globalThis.RiftFileThree,assets=CoastPlatform.browser.assets;
  const full=detail==="full",field=autumn&&detail==="light";
  const decode=assets.base64,include=file=>assets.script("./coast/assets/"+file,{keep:true});
  async function stoneAndGrass(name) {
    const loader=new T.TextureLoader();
    const [map,normalMap]=await Promise.all([name,name+"_normal"].map(k=>loader.loadAsync("data:image/jpeg;base64,"+ShoreMaps[k])));
    map.colorSpace=T.SRGBColorSpace;
    for(const layer of [map,normalMap]) {
      layer.wrapS=layer.wrapT=T.RepeatWrapping;layer.anisotropy=4;
    }
    return {map,normalMap};
  }
  function loadIslands(){
    const harbor=field?"harbor-field.glb.js":"harbor.glb.js";
    const packets=typeof CoastPacket==="function"?[
      CoastPacket("./coast/assets/isles.glb.js","CoastGLB"),
      CoastPacket("./coast/assets/"+harbor,"HarborGLB")
    ]:[typeof CoastGLB!=="undefined"?CoastGLB:include("isles.glb.js").then(()=>CoastGLB),
      typeof HarborGLB!=="undefined"?HarborGLB:include(harbor).then(()=>HarborGLB)];
    return Promise.all(packets.map(async data=>{
      const glb=await new CoastGLTFLoader().parseAsync(decode(await data).buffer,"");
      globalThis.CoastDelivery?.refine(glb);
      return glb;
    }));
  }
  const runners=new Map();
  function loadRunner(id){
    if(!runners.has(id)){
      const loader=id==="haart"?(globalThis.HaartArt||Grande.region).loadRunner:id==="ric"?loadRic:loadKnibbs;
      runners.set(id,loader(decode,autumn&&!full).catch(error=>{
        runners.delete(id);throw error;
      }));
    }
    return runners.get(id);
  }
  async function loadTerrain(){
    if(typeof ShoreMaps==="undefined")await include("shore_tex.js");
    return Promise.all(["grass","gravel"].map(stoneAndGrass));
  }
  const [terrain,libraries,runner]=await Promise.all([
    autumn ? [] : loadTerrain(),
    inland?[]:loadIslands(),
    withRunner?loadRunner(globalThis.Grande?.hero):null
  ]);
  const templates = new Map(), poses = new WeakMap();
  let brushwork;
  function register(libraries){
  for (const {scene,animations} of libraries) for (const root of [...scene.children]) {
    if (!root.name.startsWith("lib_")) continue;
    root.removeFromParent();
    root.position.set(0, 0, 0);
    root.updateMatrixWorld(true);
    const meshes = [], names = new Set();
    root.traverse(node => {
      names.add(node.name);
      if (node.isMesh) {
        node.castShadow = node.receiveShadow = true;
        if(!brushwork && node.material.map)brushwork=node.material.map;
        if(node.material.name==="Headland / Glass") {
          node.material.depthWrite=false;node.material.side=T.FrontSide;node.castShadow=false;
        }
        if(node.material.name==="Headland / Lime"){
          // Retain the plaster grain and reduce the contrast of the exposed aggregate.
          node.material.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",
              "#include <map_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.759,.737,.697),.42);");
          };
        }
        if(node.material.name === "Isles | Light"){
          node.material.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",
              "#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;");
          };
        }
        meshes.push(node);
      }
    });
    const clips = animations.flatMap(clip => {
      const tracks = clip.tracks.filter(track => names.has(T.PropertyBinding.parseTrackName(track.name).nodeName));
      return tracks.length ? [new T.AnimationClip(clip.name, -1, tracks)] : [];
    });
    templates.set(root.name.slice(4), {root, meshes, clips});
  }
  if(autumn) AutumnCoast.dress(T,templates);
  }
  if(!inland)register(libraries);
  let loading;
  function preloadIslands(){
    return loading??=loadIslands().then(register).catch(err=>{loading=null;throw err;});
  }
  function figure(key) {
    const {root, clips} = templates.get(key);
    const copy = root.clone(true);
    if (clips.length) {
      const mixer = new T.AnimationMixer(copy);
      const actions = clips.map(clip => {
        const action = mixer.clipAction(clip);
        action.play();
        action.paused = true;
        return {name:clip.name, duration:clip.duration, action};
      });
      poses.set(copy, {mixer, actions});
    }
    return copy;
  }
  function pose(copy, phases) {
    const rig = poses.get(copy);
    if (!rig) return;
    for (const {name, duration, action} of rig.actions) {
      const phase = phases[name] || 0;
      action.time = (name === "Threat" ? Math.min(.99999, phase) : phase % 1) * duration;
    }
    rig.mixer.update(0);
  }
  function instances(key, placements) {
    const group = new T.Group(), transform = new T.Object3D(), matrix = new T.Matrix4();
    for (const part of templates.get(key).meshes) {
      const batch = new T.InstancedMesh(part.geometry, part.material, placements.length);
      placements.forEach((p, i) => {
        transform.position.set(p.x,p.y,p.z);
        transform.rotation.y=p.yaw;transform.scale.setScalar(p.scale);transform.updateMatrix();
        batch.setMatrixAt(i, matrix.multiplyMatrices(transform.matrix, part.matrixWorld));
      });
      batch.castShadow = key !== "thrift" && key !== "reeds";
      batch.receiveShadow = true;
      batch.computeBoundingSphere();
      group.add(batch);
    }
    return group;
  }
  const [grass,gravel]=terrain;
  return {figure, pose, instances, get brushwork(){return brushwork;}, preloadIslands:inland&&(globalThis.GrandeWorld||!globalThis.Grande?.region)?preloadIslands:null, grass, gravel, runner, loadRunner, autumn,detail};
}

// A downloaded GLB still has no linked programs or resident maps. Queue the
// actual off-stage rig (including hidden weapons) against the play lights.
// Probe one triangle on a proxy without posing or showing the standby hero.
function createCoastRunnerPrep({T,renderer,scene,camera,platform,cloth,bind,isActive,detail}){
  const entries=new Map();
  let uploaded=new WeakSet(),touched=new WeakSet(),generation=0,contextLost=false,lastShown;
  const slots=["map","emissiveMap","normalMap","roughnessMap","metalnessMap"];
  let scheduled=false,linking=0,suspended=false,waiting,priority,fence;
  const modest=globalThis.navigator?.deviceMemory<=4||globalThis.navigator?.hardwareConcurrency<=4;
  // Shared by all reserve slots, including mips. The full local portrait,
  // jacket and equipment set together occupy just under 170 MiB.
  const budget=(modest?24:detail==="full"?170:96)*1024*1024;
  let allowance=budget;
  // The city uses an environment map. The port does not. Wind is a uniform,
  // and colour/brightness changes don't need another link.
  const style=()=>+!!scene.environment+2*!!scene.fog+4*!!scene.fog?.isFogExp2;
  let current=style();
  function link(root,world=scene){
    // The installed Three queues links in compile(), then compileAsync()
    // polls forever. Own that small polling step so a lost context, stale
    // driver or failed link can always fall back to the regular draw.
    if(renderer.compile&&renderer.info?.programs)return renderer.compile(root,camera,world);
    return renderer.compileAsync?.(root,camera,world);
  }
  const depthMaterials=new Map();
  renderer.domElement?.addEventListener("webglcontextlost",()=>{
    contextLost=true;generation++;
    priority?.finish();
    waiting=fence=lastShown=null;
    scheduled=false;linking=0;
  });
  renderer.domElement?.addEventListener("webglcontextrestored",()=>{
    // Texture objects and CPU rigs survive. Their GL names, program cache
    // and outstanding asynchronous work belonged to the previous context.
    generation++;contextLost=false;
    uploaded=new WeakSet();touched=new WeakSet();allowance=budget;
    waiting=fence=lastShown=null;scheduled=false;linking=0;
    depthMaterials.clear();
    for(const model of entries.keys())entries.set(model,reserve(model));
    suspended=true;
  });
  function depth(shadows,note){
    if(!shadows.length)return;
    // The shadow pass retains the light counts but draws with a null scene:
    // neither colour fog nor the environment map participates in its key.
    const world=new T.Scene();
    world.traverseVisible=visit=>scene.traverseVisible(visit);
    const previous=renderer.getRenderTarget(),target=new T.WebGLRenderTarget(1,1);
    const pass=new T.Group(),sides=[T.BackSide,T.FrontSide,T.DoubleSide];
    pass.traverse=visit=>{
      for(const mesh of shadows){
        const m=mesh.material,side=m.shadowSide??sides[m.side];
        let d=mesh.customDepthMaterial;
        if(!d){
          const key=side+4*!!m.map+8*!!mesh.isSkinnedMesh+16*!!mesh.geometry.morphAttributes.position;
          if(!depthMaterials.has(key))depthMaterials.set(key,new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}));
          d=depthMaterials.get(key);
        }
        d.map=m.map;d.side=side;
        visit(Object.assign(Object.create(mesh),{material:d}));
        note(mesh,d,true);
      }
    };
    try{
      renderer.setRenderTarget(target);
      return link(pass,world);
    }finally{
      renderer.setRenderTarget(previous);
      target.dispose();
    }
  }
  function collect(entry){
    const {actor}=entry.model,unique=new Set();
    bind(entry.model);cloth?.prepare?.(actor);
    actor.traverse(mesh=>{
      if(!mesh.isMesh)return;
      if(mesh.castShadow)entry.shadows.push(mesh);
      const mat=mesh.material;
      for(const key of slots){
        const map=mat[key];
        if(map?.image&&!map.isRenderTargetTexture)unique.add(map);
      }
    });
    entry.maps=[...unique];
  }
  const now=()=>platform.time?.()??0;
  function reflect(programs,expired){
    // Three defers the link log, uniform locations and attributes until the
    // first draw. Reflect ready programs before any mesh submission can
    // force a driver round-trip between individual skinned draw calls.
    if(!programs?.length)return true;
    return new Promise(resolve=>{
      function step(){
        if(expired()){resolve(false);return;}
        const start=now();
        while(programs.length){
          const p=programs[0];
          try{
            if(p.program&&p.isReady?.()===false)break;
            if(p.program)p.getUniforms?.();
          }catch{resolve(false);return;}
          programs.shift();
          if(now()-start>2)break;
        }
        if(programs.length)platform.frame(step);else resolve(true);
      }
      platform.frame(step);
    });
  }
  function start(entry){
    if(contextLost)return;
    if(entry.busy)return entry.busy;
    const key=style();
    if(entry.done.has(key)||entry.retry>now())return;
    let pending,programs,finished=false;
    const deadline=now()+1800,version=generation;
    const expired=()=>finished||version!==generation||now()>=deadline||renderer.getContext?.()?.isContextLost?.();
    try{
      if(expired())throw Error("WebGL context lost");
      if(!entry.maps)collect(entry);
      const first=renderer.info?.programs?.length;
      const items=new Map();
      function note(mesh,material,shadow=false){
        if(!renderer.isWebGLRenderer||!material||!mesh.isMesh)return;
        const program=renderer.properties.get(material).currentProgram;
        if(!program||touched.has(program)||items.has(program))return;
        items.set(program,{mesh,material,shadow,program});
      }
      const {actor}=entry.model;
      let color=actor;
      if(renderer.isWebGLRenderer){
        // Ric's rigid grips and skinned cuff share a material. Capture its
        // program at each visit, before the next mesh changes currentProgram.
        color=new T.Group();color.name=actor.name;
        color.traverseVisible=visit=>actor.traverseVisible(visit);
        color.traverse=visit=>actor.traverse(mesh=>{visit(mesh);note(mesh,mesh.material);});
      }
      pending=Promise.all([link(color),depth(entry.shadows,note)]);
      if(first!=null)programs=renderer.info.programs.slice(first);
      entry.passes=programs?.map(p=>items.get(p)).filter(Boolean);
    }catch{
      // Optional warmup is never a prerequisite for the normal render path.
      entry.retry=now()+2000;
      return;
    }
    linking++;
    const tasks=[pending.then(()=>reflect(programs,expired))];
    if(platform.wait)tasks.push(platform.wait(1800).then(()=>false));
    entry.busy=Promise.race(tasks).catch(()=>false).then(ok=>{
      finished=true;
      if(version!==generation)return;
      if(ok)entry.done.add(key);else entry.retry=now()+2000;
      entry.busy=null;linking--;schedule();
    });
    return entry.busy;
  }
  function schedule(){
    if(contextLost||scheduled||linking||waiting||priority)return;
    scheduled=true;
    const version=generation;
    platform.frame(()=>platform.idle(()=>{if(version===generation)flush();},60,16));
  }
  // Some drivers create the input layout on the first indexed draw, long
  // after KHR reports link completion. Submit one real vertex format per
  // idle frame. Do this just before the game's ordinary full clear so an
  // idle callback can never present or clear the player's canvas on its own.
  function draw({mesh,material,shadow,program}){
    if(!program.program||touched.has(program)||!renderer.autoClear||renderer.getRenderTarget()||renderer.xr?.isPresenting)return;
    const attr=mesh.geometry.attributes.position;
    if(Object.hasOwn(attr.isInterleavedBufferAttribute?attr.data:attr,"onUploadCallback"))return;
    const copies=new Map();
    for(const key of slots){
      const map=material[key];
      if(!map||uploaded.has(map))continue;
      if(!map.onUpdate||!map.image||map.image.width*map.image.height>512*512)return;
      copies.set(map,null);
    }
    // Web packs attach a detail download to the first binding. Use only
    // their already decoded small images, without sharing the upload hook.
    if(copies.size){
      const copy=material.clone();
      copy.customProgramCacheKey=material.customProgramCacheKey;
      copy.onBeforeCompile=material.onBeforeCompile;
      for(const map of copies.keys()){
        const temp=new T.Texture(map.image);
        temp.colorSpace=map.colorSpace;temp.channel=map.channel;
        temp.flipY=map.flipY;temp.needsUpdate=true;
        copies.set(map,temp);
      }
      for(const key of slots)if(copies.has(copy[key]))copy[key]=copies.get(copy[key]);
      material=copy;
    }
    const world=new T.Scene(),node=Object.create(mesh);
    world.matrixWorldAutoUpdate=false;
    if(!shadow){
      world.fog=scene.fog;world.environment=scene.environment;
    }
    scene.traverseVisible(o=>{if(o.isLight)world.children.push(o);});
    Object.assign(node,{visible:true,frustumCulled:false,material,children:[],onBeforeRender(){},onAfterRender(){}});
    world.children.push(node);
    const v=renderer.getViewport(new T.Vector4()),s=renderer.getScissor(new T.Vector4());
    const test=renderer.getScissorTest(),clear=renderer.autoClear,sm=renderer.shadowMap;
    const auto=sm.autoUpdate,update=sm.needsUpdate;
    const target=shadow?new T.WebGLRenderTarget(1,1):null;
    const {geometry}=mesh,range=geometry.drawRange;
    try{
      renderer.autoClear=false;sm.autoUpdate=sm.needsUpdate=false;
      if(target)renderer.setRenderTarget(target);
      else{
        // Three forces ordinary offscreen targets to linear output. Match
        // the real sRGB/MSAA target in a single pixel under the next clear.
        const pixel=1/renderer.getPixelRatio();
        renderer.setViewport(0,0,pixel,pixel);renderer.setScissor(0,0,pixel,pixel);renderer.setScissorTest(true);
      }
      geometry.drawRange={start:range.start,count:Math.min(3,range.count)};
      renderer.render(world,camera.clone(false));
      touched.add(program);
      const gl=renderer.getContext();
      const sync=gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(sync)fence={gl,sync,until:now()+260};
    }finally{
      geometry.drawRange=range;
      if(copies.size){material.dispose();for(const map of copies.values())map.dispose();}
      if(target){renderer.setRenderTarget(null);target.dispose();}
      renderer.autoClear=clear;sm.autoUpdate=auto;sm.needsUpdate=update;
      renderer.setViewport(v);renderer.setScissor(s);renderer.setScissorTest(test);
    }
  }
  function upload(entry){
    while(entry.maps?.length){
      const map=entry.maps.shift(),pixels=map.image?.width*map.image?.height;
      const bytes=pixels*(map.generateMipmaps?16/3:4);
      if(renderer.properties?.get(map)?.__webglTexture){uploaded.add(map);continue;}
      // Delivery attaches the first real draw to onUpdate. Keep its tiny
      // placeholder unbound until use so waiting never fetches larger mips.
      if(map.onUpdate||uploaded.has(map)||!(bytes>0&&bytes<=allowance))continue;
      try{
        renderer.initTexture(map);
        uploaded.add(map);allowance-=bytes;
      }catch{} // The ordinary material bind can retry it on use.
      return true;
    }
    return false;
  }
  function flush(){
    scheduled=false;
    if(linking||waiting||priority)return;
    // A previously scheduled reserve upload can outlive the field frame.
    // The first play draw after arrival calls refresh() to resume it.
    if(platform.hidden?.()||globalThis.CoastDelivery?.backgroundWait){suspended=true;return;}
    // One rig or one map per idle frame, shared by both standby slots.
    for(const entry of entries.values()){
      if(!isActive(entry.model)&&!entry.done.has(style())&&!(entry.retry>now())){
        if(!start(entry))schedule();
        return;
      }
    }
    for(const entry of entries.values()){
      if(isActive(entry.model)||!entry.done.has(style()))continue;
      if(upload(entry)){schedule();return;}
      if(entry.passes?.length){
        waiting=entry;return;
      }
    }
  }
  function reserve(model){return {model,maps:null,shadows:[],done:new Set()};}
  function record(model){
    let entry=entries.get(model);
    if(!entry){
      entry=reserve(model);
      entries.set(model,entry);
    }
    return entry;
  }
  function displayed(model){
    // Returning to the same field layout needs no queue for unused gear.
    // A real frame already populated the active rig and its default weapon.
    if(!model?.actor||model.actor.visible===false||contextLost)return;
    const entry=record(model);
    entry.done.add(style());
    if(entry.passes)entry.passes.length=0;
    if(entry.maps)entry.maps.length=0;
  }
  function prepareRunner(model,urgent=false,wanted){
    if(contextLost||!model?.actor||isActive(model))return;
    const entry=record(model);
    if(!urgent){schedule();return;}
    const pending=start(entry);
    if(!renderer.isWebGLRenderer)return pending;
    function foreground(){
      if(contextLost||entries.get(model)!==entry||!entry.done.has(style())||wanted&&!wanted())return;
      if(!entry.passes?.length&&!entry.maps?.length)return;
      // Someone tapped during download. Use the forthcoming play frames
      // directly, leaving input, effects and simulation on the old hero.
      priority?.finish();
      return new Promise(resolve=>{
        const finish=()=>{
          if(priority?.finish===finish){priority=null;schedule();}
          resolve();
        };
        priority={entry,wanted,finish};
        platform.wait(1250).then(finish);
      });
    }
    if(!pending)return foreground();
    return pending.then(()=>{
      // The environment can change while the previous field's links finish.
      // Follow the player once, without chasing repeated scene transitions.
      if(!contextLost&&entries.get(model)===entry&&!entry.done.has(style())&&(!wanted||wanted())){
        const next=start(entry);
        if(next)return next.then(foreground);
      }
      return foreground();
    });
  }
  function refresh(model){
    if(contextLost)return;
    const key=style();
    if(key!==current)lastShown=null;
    if(model?.actor?.visible&&model.actor.parent===scene&&model!==lastShown){
      displayed(model);lastShown=model;
    }
    if(key===current&&!suspended)return;
    current=key;suspended=false;
    if(entries.size)schedule();
  }
  function beforeDraw(){
    if(fence){
      const {gl,sync,until}=fence;
      try{
        if(now()<until&&gl.clientWaitSync(sync,0,0)===gl.TIMEOUT_EXPIRED)return;
        gl.deleteSync(sync);
      }catch{} // Context loss must not block the main draw.
      fence=null;
    }
    if(priority?.wanted&&!priority.wanted())priority.finish();
    const entry=priority?.entry??waiting;
    if(!entry)return;
    if(waiting===entry)waiting=null;
    if(!isActive(entry.model)&&entry.done.has(style())){
      if(priority&&upload(entry))return;
      if(entry.passes?.length){
        try{draw(entry.passes.shift());}catch{entry.passes.length=0;}
        if(priority)return;
      }
    }
    priority?.finish();
    schedule();
  }
  return {prepareRunner,refresh,beforeDraw};
}
