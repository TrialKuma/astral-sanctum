"use strict";

// GLB is embedded in a classic script so a double-clicked copy can use the
// same meshes and animation clips as an HTTP deployment.
async function loadCoastLibrary() {
  const T = window.RiftFileThree;
  function decode(base64){
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(base64);
    const bin=atob(base64),out=new Uint8Array(bin.length);
    for(let j=0;j<bin.length;j++)out[j]=bin.charCodeAt(j);
    return out;
  }
  const bytes = decode(CoastGLB);
  const {scene, animations} = await new CoastGLTFLoader().parseAsync(bytes.buffer, "");
  const templates = new Map(), poses = new WeakMap();
  let brushwork;
  for (const root of [...scene.children]) {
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
  return {figure, pose, instances, brushwork};
}
