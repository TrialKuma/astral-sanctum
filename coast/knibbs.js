"use strict";

// The same Knibbs GLB as the motion viewer. Load the large file only on request.
// Facing +Z, the exported run covers 2.67 local metres per two footfalls.
let knibbsPacket;
async function loadKnibbs(decode,field=false) {
  // The offline packets declare a page-scoped constant. Reuse the load for
  // subsequent actors in this scene so a reset cannot redeclare it.
  const online=typeof CoastPacket==="function";
  const src="./coast/assets/"+(field?"knibbs-field.glb.js":"knibbs.glb.js");
  const version="?v=12b";
  let body;
  if(online){
    body=CoastPacket(src+version,"NavigatorGLB");
  }else{
    const {assets,location}=CoastPlatform.browser;
    const url=/^https?:$/.test(location?.protocol)?src+version:src;
    body=knibbsPacket??=assets.script(url,{keep:true}).catch(error=>{
      knibbsPacket=null;throw error;
    });
  }
  const packed=await body;
  return bindCoastRunner(decode,online?packed:NavigatorGLB,false);
}

// The loader already decodes sRGB. Shape linear midtones after the vertex
// tint and before PBR, leaving the packed roughness and metal channels intact.
function lightKnibbsOutfit(mat){
  if(!mat.isMeshStandardMaterial||mat.transparent)return;
  const n=mat.name;
  let gain,curve,wrap=0,edge=0;
  if(/^(Coat |Storm indigo|Lined storm|Storm piping|Knibbs \/ shoulder)/.test(n)){
    gain=[1.31,2.55,2.67];curve=.154;edge=.078;
  }else if(n==="Material_0.001"||n==="Lining_SkinAndStubble"){
    gain=[1.36,1.43,1.48];curve=.16;wrap=.185;edge=.078;
  }else if(n.startsWith("Groom / ")){
    gain=[1.32,1.4,1.52];curve=.19;wrap=.15;edge=.125;
  }else if(n.startsWith("Rust scarf")){
    gain=[2.24,1.14,.94];curve=.129;edge=.04;
  }else if(n==="Smoked canvas"){
    gain=[1.03,1.24,1.41];curve=.08;edge=.093;
  }else if(n==="Umber waistcoat"){
    gain=[1.24,1.5,1.67];curve=.19;edge=.066;
  }else if(/^(Oiled hide|Cognac cuff|Bridle leather|Glove |Knibbs \/ (left glove|thumb|wrist)|Satchel \/ Saddle|Scabbard_(BrushedHide|OiledWrap))/.test(n)){
    gain=[1.47,1.38,1.19];curve=.11;edge=.117;
  }else if(/brass|Bronze/i.test(n)){
    gain=[1.53,1.53,1.48];curve=.13;
  }
  const cloth=/^(Coat |Storm indigo|Lined storm|Oiled hide|Cognac cuff|Smoked canvas|Rust scarf)/.test(n);
  if(!gain&&!mat.metalnessMap&&mat.metalness<.25)return;
  mat.customProgramCacheKey=()=>cloth?"knibbs:cloth-day":gain?"knibbs:detail-day":"knibbs:metal-sky";
  mat.onBeforeCompile=shader=>{
    if(gain){
      shader.uniforms.knibbsDye={value:[...gain,curve]};
      shader.uniforms.knibbsLight={value:[wrap,edge]};
      shader.fragmentShader="uniform vec4 knibbsDye; uniform vec2 knibbsLight;\n"+
        shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      float peakK=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b));
      float midK=pow(max(peakK,.012),-knibbsDye.a);
      diffuseColor.rgb*=mix(midK*knibbsDye.rgb,vec3(1.),smoothstep(.12,.96,peakK));
        `);
    }
    // The port lacks a reflection probe. Use its hemisphere for a broad
    // reflection there, and defer to the real environment in Lusgate.
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
      #if NUM_HEMI_LIGHTS > 0
        vec3 eyeK=normalize(vViewPosition);
        vec3 skyK=hemisphereLights[0].skyColor;
        vec3 upK=hemisphereLights[0].direction;
        ${gain?`
          float liftK=dot(normal,upK);
          float grazingK=1.-clamp(dot(normal,eyeK),0.,1.);
          float edgeK=pow(grazingK,2.8)*knibbsLight.y*(.15+.85*smoothstep(-.56,.8,liftK));
          outgoingLight+=(1.-metalnessFactor)*skyK*(diffuseColor.rgb*knibbsLight.x+edgeK);
        `:""}
        #ifndef USE_ENVMAP
          vec3 groundK=hemisphereLights[0].groundColor;
          float heightK=dot(reflect(-eyeK,normal),upK);
          float spreadK=.08+.60*roughnessFactor;
          vec3 incidentK=mix(groundK*.14,skyK*.34,smoothstep(-spreadK,spreadK,heightK));
          ${gain?`
            incidentK+=mix(groundK*.27,skyK*.82,smoothstep(-.4,.6,heightK));
          `:""}
          outgoingLight+=metalnessFactor*diffuseColor.rgb*incidentK;
          ${cloth?`
            float riseK=clamp(liftK*.6+.53,0.,1.);
            float sideK=smoothstep(-.6,.7,normal.x);
            vec3 sheenK=mix(skyK*vec3(.72,.86,1.),skyK*vec3(1.,.87,.68),sideK);
            outgoingLight+=(1.-metalnessFactor)*(diffuseColor.rgb*skyK*.19+
              sheenK*(.018+.105*riseK)*pow(grazingK,2.4));
          `:""}
        #endif
      #endif
      #include <opaque_fragment>
    `);
  };
}


// Both costumes have the same animation channels. Each GLB supplies its
// own bind pose, ground contacts, gait length, and upper-body clips.
async function bindCoastRunner(decode,packed,ric) {
  const T=globalThis.RiftFileThree;
  const glb=await new CoastGLTFLoader().parseAsync(decode(packed).buffer,"");
  globalThis.CoastDelivery?.refine(glb);
  const {scene:model,animations,parser}=glb;
  const scale=1.46, run=animations.find(c=>c.name==="Run");
  const stride=parser.json.asset.extras.Run.cycleTravelMeters*scale;
  const actor=new T.Group(), pivot=new T.Group();
  actor.name=ric?"Ric":"Knibbs";
  pivot.scale.setScalar(scale);
  actor.add(pivot);pivot.add(model);
  const root=model.getObjectByName("root");
  const tailored=!ric&&parser.json.asset.extras?.Knibbs?.wardrobe==="live-1230";
  if(tailored){
    // The wind rig addresses this mesh by its runtime name. Keep the unique
    // weighted coat (and hence its streaming and depth-pass geometry).
    const coat=model.getObjectByName("Tailor_coat_风衣");
    coat.userData.sourceName=coat.name;
    coat.name="ANIM_body_geometry_0";
    actor.userData.wardrobe="live-1230";
  }
  const materials=new Set();
  model.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=true;
    o.frustumCulled=false;
    materials.add(o.material);
  });
  // Keep a readable silhouette under the canopy and retain the red scarf.
  actor.userData.bodyMaterials=[...materials];
  for(const mat of materials){
    if(ric){finishRicMaterial(mat);continue;}
    if(tailored){lightKnibbsOutfit(mat);continue;}
    mat.metalness*=.28;
    mat.color.multiplyScalar(1.4);
    if(!mat.map)continue;
    mat.emissiveMap=mat.map;
    mat.emissive.setRGB(.25,.225,.22);
    const coat=mat.name==="Material_0",portrait=mat.name==="Material_0.001"||mat.name==="Material_0.002";
    if(portrait){
      // Beard, lips and skin share the same atlas. Keep the red scarf dye off the face.
      mat.color.multiplyScalar(.9);
      mat.emissive.setRGB(.245,.233,.24);
    }
    mat.customProgramCacheKey=()=>coat?"knibbs:atlas":portrait?"knibbs:portrait":"knibbs:trim";
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader
        .replace("#include <map_fragment>",portrait?`
          #include <map_fragment>
          diffuseColor.rgb=pow(max(diffuseColor.rgb,vec3(.0002)),vec3(.84))*vec3(.97,1.04,1.07);
        `:`
          #include <map_fragment>
          vec3 fabric=diffuseColor.rgb;
          float value=max(max(fabric.r,fabric.g),fabric.b);
          float scarf=smoothstep(.011,.13,fabric.r-1.52*fabric.g);
          float leather=smoothstep(.002,.054,fabric.r-fabric.b);
          vec3 dye=mix(vec3(.69,1.23,1.49),vec3(1.36,.99,.71),leather);
          diffuseColor.rgb=pow(max(fabric,vec3(.0005)),vec3(.765))*mix(dye,vec3(1.),smoothstep(.28,.89,value));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.83,.71,.63),scarf);
        `)
        .replace("#include <opaque_fragment>",`
          float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.85);
          float bounce=.5+.5*normal.x;
          outgoingLight+=mix(vec3(.22,.139,.071),vec3(.075,.164,.24),bounce)*rim;
          #include <opaque_fragment>`);
    };
  }

  // Separate upper and lower tracks so a cast cannot pin a moving foot.
  const mixer=new T.AnimationMixer(model), clips={};
  const upper=track=>/^(spine|chest|clavicle|neck|head|upper_arm|forearm|hand|ANIM_hand|Sidearm_|Eye_|Lids_|ANIM_head|Head_Lining)/.test(track.name);
  for(const clip of animations){
    const parts=clips[clip.name]={duration:clip.duration};
    for(const part of ["legs","arms"]){
      if(part==="legs" && !["Idle","Run","Evade"].includes(clip.name))continue;
      const tracks=clip.tracks.filter(track=>upper(track)===(part==="arms"));
      const action=mixer.clipAction(new T.AnimationClip(clip.name+"-"+part,clip.duration,tracks));
      // Sparse portrait clips must not contribute their first frame at rest.
      action.play();action.paused=true;action.setEffectiveWeight(0);
      parts[part]=action;
    }
  }
  // The action clips contain no blink keys. Sample just the lids from
  // Watch between gestures, leaving the neutral mouth, gaze and gait alone.
  const watch=tailored&&animations.find(c=>c.name==="Watch");
  const lids=watch&&watch.tracks.filter(t=>t.name.startsWith("Lids_")).map(t=>{
    const blink=t.clone(),stride=blink.getValueSize();
    const lid=model.getObjectByName(t.name.split(".")[0]);
    const squint=lid?.morphTargetDictionary?.Squint;
    if(squint!=null)for(let i=squint;i<blink.values.length;i+=stride)blink.values[i]=0;
    return blink;
  });
  const blink=lids?.length?mixer.clipAction(new T.AnimationClip("Blink",watch.duration,lids)):null;
  if(blink){blink.play();blink.paused=true;}
  function pose(name,t,weight,overlay=0){
    const c=clips[name];
    for(const key of ["arms","legs"]){
      const a=c[key];
      if(!a)continue;
      a.time=c.duration*Math.min(.99999,Math.max(0,t));
      a.setEffectiveWeight(key==="arms"?weight*(1-overlay):weight);
    }
  }
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const smooth=t=>{const v=clamp(t,0,1);return v*v*(3-2*v)};
  const hands=["handL","handR"].map(key=>model.getObjectByName(key)).filter(Boolean);
  const arm=typeof makeArmament==="function"?await makeArmament(T,model,actor,decode,ric):null;
  // Three skips writes for identical mixer samples. Restore the clean clip
  // before sampling again during hitstop or a paused GM single-step.
  const overlayJoints=[],overlayGloves=[];
  if(arm)model.traverse(j=>{
    if(j.isBone)overlayJoints.push({j,raw:j.quaternion.clone(),origin:j.position.clone()});
    if(!ric&&j.morphTargetInfluences&&(!tailored||j.name.startsWith("ANIM_hand")))overlayGloves.push({j,raw:j.morphTargetInfluences[0]});
  });
  const reactions=Object.keys(clips).filter(id=>!["Idle","Run","Evade"].includes(id));
  const handPos=new T.Vector3();
  let last=null,phase=0,running=0,angle=0,stepTime=0;
  function update(s,elevation,sockets){
    const p=s.player, t=s.time;
    const reset=!last||last.player!==p||t<last.time||Math.hypot(p.x-last.x,p.z-last.z)>4;
    if(reset){
      last={player:p,time:t,x:p.x,z:p.z,travel:p.travel,cd:p.shotCd};
      angle=Math.atan2(p.dirX,p.dirZ);phase=running=0;
    }
    const dt=Math.min(.18,Math.max(0,t-last.time));
    const travel=Math.max(0,p.travel-last.travel);
    const moving=travel>1e-6;
    const evade=p.evade?.at??-1;

    if(dt>0){
      // Blend into a planted pose and keep the gait tied to resolved travel.
      if(moving&&running===0)phase=phase>=.25&&phase<.75?.51:.01;
      // Scale the clip clock by resolved speed so walls cannot make the feet slide.
      const timeScale=dt>0?travel/dt/(stride/run.duration):0;
      phase=(phase+dt*timeScale/run.duration)%1;
      running=clamp(running+dt*(moving?9:-7.8),0,1);
      stepTime+=dt;
    }
    const runWeight=smooth(running);
    const age=evade<0?1:(t-evade)*.26/(p.evade.rollTime??.26);
    const dodge=age/.39;
    const evadeWeight=smooth(age/.031)*smooth((.39-age)/.118);
    const clipRoll=arm?0:evadeWeight;
    let heading=Math.atan2(p.dirX,p.dirZ);
    if(moving)heading=Math.atan2(p.x-last.x,p.z-last.z);
    const g=p.gesture;
    let cast=null,at=0,weight=0;
    if(s.aim&&!s.aim.cancel){
      const lift=smooth((t-s.aim.since)/.049);
      cast="Cast";at=.34*lift;weight=lift;
      if(s.aim.i!==3)heading=Math.atan2(s.aim.x-p.x,s.aim.z-p.z);
    }else if(g?.spell!=null&&!p.swing){
      // Keep a stationary body turned toward the cast through its follow-
      // through. The feet used to pivot back in the middle of the stroke.
      const duration=arm&&typeof GrandeRhythm!=="undefined"?GrandeRhythm.duration(ric,g):.42;
      if(t-g.at<duration){
        const progress=(t-g.at)/duration;
        cast=g.spell===3?"Ward":"Cast";at=g.spell===3?progress:.34+.655*progress;
        weight=smooth((t-g.at+(g.held??0))/.05)*smooth((1-progress)/.42);
        if(!moving)heading=g.yaw;
      }
    }else if(g && g.spell==null&&t-g.at<clips[g.name]?.duration){
      cast=g.name;at=(t-g.at)/clips[cast].duration;
      weight=smooth(at/.13)*smooth((1-at)/.25);
      if(!p.moving&&g.yaw!==undefined&&at<.74)heading=g.yaw;
    }
    if(!s.aim&&p.swing&&t-p.swing.at<.32){
      if(!moving)heading=p.swing.yaw;
      else{
        const turn=Math.atan2(Math.sin(p.swing.yaw-heading),Math.cos(p.swing.yaw-heading));
        heading+=turn-clamp(turn,-1.22,1.22);
      }
    }
    const diff=Math.atan2(Math.sin(heading-angle),Math.cos(heading-angle));
    // Thumb tracking stays responsive while only the simulation slows.
    const turnDt=s.aim&&!s.aim.cancel?Math.min(.06,dt/.15):dt;
    angle+=clamp(diff*(1-Math.exp(-turnDt*30)),-turnDt*22,turnDt*22);
    if(p.roll>0&&p.evade)angle=Math.atan2(p.evade.ux,p.evade.uz);
    actor.rotation.y=angle;
    if(arm&&(s.aim||g?.spell!=null))weight=0;
    weight*=1-evadeWeight;
    for(const name of reactions)pose(name,at,cast===name?weight:0);
    if(blink){
      blink.time=stepTime%watch.duration;
      blink.setEffectiveWeight(["Watch","Listen","Portrait"].includes(cast)?1-weight:1);
    }
    pose("Idle",(stepTime/clips.Idle.duration)%1,(1-runWeight)*(1-clipRoll),weight);
    pose("Run",phase,runWeight*(1-clipRoll),weight);
    pose("Evade",clamp(dodge,0,1),clipRoll,weight);
    for(const {j,raw,origin} of overlayJoints){j.quaternion.copy(raw);j.position.copy(origin);}
    for(const {j,raw} of overlayGloves)j.morphTargetInfluences[0]=raw;
    mixer.update(0);
    for(const x of overlayGloves)x.raw=x.j.morphTargetInfluences[0];
    for(const {j,raw,origin} of overlayJoints){raw.copy(j.quaternion);origin.copy(j.position);}
    pivot.quaternion.identity();
    pivot.position.set(0,0,0);
    arm?.(s,evadeWeight,runWeight,elevation,sockets);
    // The simulation already owns the dodge displacement.
    model.position.x=clipRoll>0?-root.position.x:0;
    Object.assign(last,{time:t,x:p.x,z:p.z,travel:p.travel,cd:p.shotCd});
  }
  // Sample after the animation mixer, once at release. Leave the spent trail
  // behind in world space when the player turns or dodges.
  function palm(dx,dz){
    let score=-Infinity,result=null;
    for(const hand of hands){
      const a=hand.getWorldPosition(handPos);
      const reach=(a.x-actor.position.x)*dx+(a.z-actor.position.z)*dz;
      if(reach>score){score=reach;result=[a.x,a.y,a.z];}
    }
    return result;
  }
  return combatRunner(actor,update,palm);
}

// Road beds and inset stones are slightly higher than Coast.floor. Index the
// rendered path triangles once. This keeps boots on the road at close zoom.
function makePortSurface(groups){
  const cells=new Map(), key=(x,z)=>Math.floor(x/3)*4096+Math.floor(z/3);
  for(const part of groups){
    if(part.zone!=="port"||!["trail","ground"].includes(part.kind))continue;
    const v=part.vertices,indices=part.indices;
    const len=indices?indices.length:v.length/3;
    for(let i=0;i<len;i+=3){
      const a=3*(indices?indices[i]:i),b=3*(indices?indices[i+1]:i+1),c=3*(indices?indices[i+2]:i+2);
      const x=v[a],y=v[a+1],z=v[a+2],dx=v[b]-x,dz=v[b+2]-z,ex=v[c]-x,ez=v[c+2]-z;
      const det=dx*ez-dz*ex;
      if(Math.abs(det)<1e-6)continue;
      const tri={x,y,z,dx,dz,ex,ez,dy:v[b+1]-y,ey:v[c+1]-y,det};
      for(let u=Math.floor(Math.min(x,v[b],v[c])/3);u<=Math.floor(Math.max(x,v[b],v[c])/3);u++)
        for(let w=Math.floor(Math.min(z,v[b+2],v[c+2])/3);w<=Math.floor(Math.max(z,v[b+2],v[c+2])/3);w++){
          const id=u*4096+w;
          if(!cells.has(id))cells.set(id,[]);
          cells.get(id).push(tri);
        }
    }
  }
  return (x,z)=>{
    const base=Coast.floor(x,z), list=cells.get(key(x,z));
    if(!list||Coast.deck(x,z)||Coast.uplands?.at(x,z))return base;
    let height=-Infinity;
    for(const f of list){
      const u=((x-f.x)*f.ez-(z-f.z)*f.ex)/f.det;
      const w=((z-f.z)*f.dx-(x-f.x)*f.dz)/f.det;
      if(u>=0&&w>=0&&u+w<=1)height=Math.max(height,f.y+f.dy*u+f.ey*w);
    }
    return Number.isFinite(height)?Math.min(height,base+.235):base;
  };
}
