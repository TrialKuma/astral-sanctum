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
