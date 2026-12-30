"use strict";

// Sia's private stage rig. The packet is local to the rehearsal, with no
// dependency on the campaign roster, party data, or save slots.
globalThis.CrosswakeSia=(()=>{
  const src=globalThis.document?.currentScript?.src;
  let pending;
  async function asset(){
    if(!globalThis.CrosswakeSiaGLB){
      const url=src?new URL("./sia.glb.js",src).href:"./coast/crosswake/actors/sia.glb.js";
      if(!pending)pending=new Promise((resolve,reject)=>{
        const tag=document.createElement("script");
        tag.src=url;
        tag.onload=()=>{tag.remove();resolve();};
        tag.onerror=()=>{tag.remove();reject(new Error("汐雅模型未载入"));};
        document.head.appendChild(tag);
      }).catch(error=>{pending=null;throw error;});
      await pending;
    }
    const raw=globalThis.CrosswakeSiaGLB;
    const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(raw):
      Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
    return new CoastGLTFLoader().parseAsync(bytes.buffer,"");
  }
  function finish(m){
    // Fore/aft charts meet in a smooth band at the seams. Both UV sets
    // are bound to the garment, so turning a sleeve never slides the trim.
    const reverse=m.emissiveMap;
    m.emissiveMap=null;
    m.map.anisotropy=reverse.anisotropy=4;
    m.customProgramCacheKey=()=>"crosswake-sia-jacket-v1";
    m.onBeforeCompile=s=>{
      s.uniforms.uReverse={value:reverse};
      s.vertexShader="attribute float _tide; varying float vFacing; varying vec2 vRearUV;\n#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\n"+s.vertexShader.replace("#include <uv_vertex>",
        "#include <uv_vertex>\n vFacing = _tide; vRearUV = uv1;");
      s.fragmentShader="uniform sampler2D uReverse; varying float vFacing; varying vec2 vRearUV;\n"+
        s.fragmentShader.replace("#include <map_fragment>",
          "diffuseColor *= mix(texture2D(uReverse,vRearUV),texture2D(map,vMapUv),vFacing);")
          .replace("#include <emissivemap_fragment>",
            "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.21,0.20,0.19);");
    };
    return reverse;
  }
  // Recess the stationary blade at the thumb. The original geometry belongs to
  // the separate spinning projectile, so only its hand-held instance is fitted.
  function fitHandle(blade,angle,owned){
    const geo=blade.geometry.clone();
    const p=geo.getAttribute("position");
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i);
      const r=Math.hypot(x,z);
      if(r<.1)continue;
      const d=Math.abs(Math.atan2(x,z)-angle);
      if(d>.53)continue;
      const k=Math.max(0,(d-.15)/.38);
      const t=1-k*k*(3-2*k);
      const ratio=1+t*((.387+(r-.439)*.19)/r-1);
      p.setXYZ(i,x*ratio,p.getY(i)*(1-.40*t),z*ratio);
    }
    geo.computeVertexNormals();
    blade.geometry=geo;
    owned.push(geo);
  }
  function socket(T,model,side,owned){
    const wrist=model.getObjectByName(side<0?"handR":"handL");
    const grip=new T.Group();
    grip.name=side<0?"TideRing":"LeftClasp";
    grip.position.set(side*41,-50,10).multiplyScalar(1.78/1479);
    const normal=new T.Vector3(0,-.104*side,-.994*side).normalize();
    const outward=new T.Vector3(side*.94,-.28,.04);
    const tangent=outward.clone().cross(normal).normalize();
    outward.copy(normal).cross(tangent);
    grip.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(outward,normal,tangent));
    grip.rotateY(-Math.PI/2-Math.atan2(.328,.205));
    // The ring's origin is its flight centre, not its handle.
    const palm=grip.position.clone();
    const centre=new T.Vector3(-.328,0,-.205).applyQuaternion(grip.quaternion);
    let fitted=0,held=null;
    grip.userData.refit=()=>{
      const blade=grip.children[0];
      if(side<0&&blade&&held!==blade&&blade.name==="分水环刃"&&blade.material.map){
        fitHandle(blade,Math.atan2(.328,.205),owned);
        held=blade;
      }
      const scale=blade?.scale.x??.56;
      if(fitted===scale)return;
      grip.position.copy(palm).addScaledVector(centre,scale);
      fitted=scale;
    };
    grip.userData.refit();
    wrist.add(grip);
    return grip;
  }
  async function create(T){
    const {scene:root,animations}=await asset();
    const owned=[];
    root.name="Sia Noran";
    root.traverse(o=>{
      if(!o.isMesh)return;
      o.frustumCulled=false;o.castShadow=true;
      const textile=finish(o.material);
      owned.push(o.geometry,o.material.map,textile,o.material);
    });
    const hand=socket(T,root,-1,owned),offhand=socket(T,root,1,owned);
    const mixer=new T.AnimationMixer(root),clips=new Map();
    for(const clip of animations){
      const action=mixer.clipAction(clip);
      action.play();action.paused=true;action.enabled=false;
      clips.set(clip.name.toLowerCase(),{action,duration:clip.duration});
    }
    // A moving throw keeps the locomotion phase. Restrict the stride layer
    // to the lower body to preserve the contact frame of the shoulders and hand.
    const run=animations.find(clip=>clip.name==="Run");
    const legs=mixer.clipAction(new T.AnimationClip("Stride",run.duration,
      run.tracks.filter(track=>/^(root\.position|(?:thigh|shin|foot|skirt)[LR]\.)/.test(track.name))));
    legs.play();legs.paused=true;legs.enabled=false;
    let current=null,old=null,transition=0,stride=0;
    function update(state,dt=1/60){
      hand.userData.refit();
      const {motion="idle",elapsed=0,duration=1,distance,speed=0,side=1}=state;
      hand.visible=!state.bladeAway&&motion!=="roll"&&motion!=="down";
      const key=motion==="attack"&&side<0?"backcut":motion;
      const next=clips.get(key)||clips.get("idle");
      if(current!==next){
        if(old)old.action.enabled=false;
        old=current;current=next;
        transition=old?0:1;
        current.action.enabled=true;
      }
      stride=Number.isFinite(distance)?distance/3.65:stride+dt*(speed||(motion==="run"?6:0))/3.65;
      if(motion==="run"){
        current.action.time=(stride%1)*current.duration;
      }else if(motion==="idle"){
        current.action.time=elapsed%current.duration;
      }else current.action.time=Math.min(1,Math.max(0,elapsed/Math.max(.001,duration)))*current.duration;
      if(transition<1){
        const fade=motion==="dash"?.02:motion==="roll"?.045:motion==="cast"||motion==="attack"?.055:.105;
        transition=Math.min(1,transition+Math.min(.08,Math.max(0,dt))/fade);
      }
      const t=transition*transition*(3-2*transition);
      current.action.setEffectiveWeight(t);
      if(old){
        old.action.setEffectiveWeight(1-t);
        if(t>=1){old.action.enabled=false;old=null;}
      }
      legs.enabled=(motion==="attack"||motion==="cast")&&speed>.1;
      if(legs.enabled){
        legs.time=(stride%1)*run.duration;
        legs.setEffectiveWeight(t*Math.min(speed,6)*.7);
      }
      mixer.update(0);
    }
    function dispose(){
      mixer.stopAllAction();mixer.uncacheRoot(root);
      for(const item of new Set(owned))item?.dispose();
    }
    update({motion:"idle"});
    return {root,hand,offhand,update,dispose};
  }
  return {create};
})();
