"use strict";

// Secondary motion over the authored player clips. Pull the existing weighted
// panels, so the field and close rigs, their UVs and their shadows stay together.
globalThis.LusgateCloth=(()=>{
  const {sin,cos,min,max,hypot,exp}=Math;
  const ramp=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
  // Closed form for an underdamped spring driven by the current gust. A long
  // render frame cannot make a cuff jump through the arm on the next sample.
  function follow(s,target,hz,dt){
    const k=.72*hz,f=.693974*hz,e=exp(-k*dt),p=e*cos(f*dt),q=e*sin(f*dt)/f;
    const d=s.x-target;
    s.x=target+p*d+q*(s.v+k*d);
    s.v=p*s.v-q*(hz*hz*d+k*s.v);
    return s.x;
  }

  // The short red neckerchief is part of Knibbs' jacket atlas. Keep the
  // knotted collar, portrait and throat fixed. Only the free front fold lifts.
  const scarf=`
    float flap=smoothstep(1.289,1.337,position.y)*(1.-smoothstep(1.343,1.431,position.y))
      *smoothstep(.109,.135,position.z)*(1.-smoothstep(.027,.067,abs(position.x+.021)));
    if(flap>.001){
      float tug=.62+.38*sin(9.4*luWind.w-31.*position.x+17.*position.y);
      transformed.x+=flap*.013*luWind.x*tug;
      transformed.y+=flap*.006*luWind.z*tug;
      transformed.z+=flap*(.006*luWind.z+.007*max(0.,luWind.y))*tug;
    }
  `;

  // A few boots in the shipped rig carry a small stray coat influence.
  // Apply the difference from the animated pose in the skinning shader,
  // gated by the combined cloth weight. This leaves the original skeleton,
  // bind matrices, UVs and streaming geometry intact, even at an LOD swap.
  function folds(T,actor,panels,flow){
    if(actor.name==="Haart")return;
    const captain=actor.name==="Knibbs";
    const body=actor.getObjectByName(captain?"ANIM_body_geometry_0":"Violet_jacquard");
    if(!body?.isSkinnedMesh)return;
    const {skeleton}=body,slots=panels.map(part=>skeleton.bones.indexOf(part.joint));
    if(slots.length!==4||slots.some(n=>n<0))return;
    const select=slots.map(n=>"dot(skinWeight,step(abs(skinIndex-vec4("+n+".)),vec4(.25)))").join(",");
    const sword=captain&&actor.getObjectByName("sword");
    const belt=sword?.userData?.beltPivot?skeleton.bones.indexOf(sword):-1;
    const suffix=":lusgate-folds:"+actor.name+":"+slots.join(",")+(belt<0?"":":belt:"+belt);
    // In the rigid sword frame, ease only the neighbouring left fold
    // under the leather. Use the same live bone for colour and shadow.
    const guide=belt<0?"":`
      if(position.x>.0&&position.y<1.12){
        mat4 hang=bindMatrixInverse*getBoneMatrix(${belt}.0)*bindMatrix;
        vec3 seam=(transformed-hang[3].xyz)*mat3(hang)-vec3(.200,.945,-.154);
        float hangAt=clamp(dot(seam.yz,vec2(-.837,-.565)),-.052,.635);
        vec3 edge=seam-vec3(.1392,-.821,-.5538)*hangAt;
        float edgeGap=mix(.039,.034,smoothstep(.04,.24,hangAt));
        float press=1.-smoothstep(.107,.313,length(edge.yz));
        press*=(1.-smoothstep(.975,1.052,seam.y+.945))*(1.-smoothstep(-.097,-.024,seam.z-.154));
        float cap=1.-smoothstep(.030,.067,length(seam.yz-vec2(.137,.097)));
        transformed-=hang[0].xyz*max(0.,max((edge.x+edgeGap)*press,(seam.x+.051)*cap));
      }
    `;
    const bend=slots.map(()=>new T.Matrix4());
    const inverse=new T.Matrix4(),pose=new T.Matrix4();
    function project(){
      body.updateWorldMatrix(true,false);
      inverse.copy(body.matrixWorld).invert();
      for(let i=0;i<panels.length;i++){
        const {joint,result}=panels[i],delta=bend[i];
        pose.compose(joint.position,joint.quaternion,joint.scale);
        delta.compose(joint.position,result,joint.scale);
        for(let k=0;k<16;k++)delta.elements[k]-=pose.elements[k];
        delta.premultiply(joint.parent.matrixWorld).premultiply(inverse)
          .multiply(skeleton.boneInverses[slots[i]]).multiply(body.bindMatrix);
      }
    }
    function wrap(material){
      const before=material.onBeforeCompile,key=material.customProgramCacheKey;
      const id=key.call(material)+suffix;
      function compile(s,renderer){
        before.call(this,s,renderer);
        s.uniforms.luWind={value:flow};
        s.uniforms.luBend={value:bend};
        s.vertexShader="uniform vec4 luWind; uniform mat4 luBend[4];\n"+s.vertexShader
          .replace("#include <skinbase_vertex>",`
            #include <skinbase_vertex>
            #ifdef USE_SKINNING
            float crease=0.;
            mat4 panelMotion=mat4(0.);
            if(luWind.z>.001&&position.y>.28&&position.y<1.04){
              vec4 fabric=vec4(${select});
              float seam=smoothstep(.21,.76,dot(fabric,vec4(1.)))
                *smoothstep(.28,.345,position.y)*(1.-smoothstep(.86,1.04,position.y));
              if(seam>.0){
                panelMotion=seam*(fabric.x*luBend[0]+fabric.y*luBend[1]+fabric.z*luBend[2]+fabric.w*luBend[3]);
                crease=seam*(1.-smoothstep(.356,.876,position.y));
              }
            }
            #endif
          `)
          .replace("#include <skinnormal_vertex>",`
            #include <skinnormal_vertex>
            #ifdef USE_SKINNING
            objectNormal+=mat3(panelMotion)*normal;
            #endif
          `)
          .replace("#include <skinning_vertex>",`
            #include <skinning_vertex>
            #ifdef USE_SKINNING
            transformed+=(panelMotion*vec4(position,1.)).xyz;
            if(crease>.001){
              float along=dot(position.xz,luWind.xy)/luWind.z;
              float ripple=sin(luWind.w*8.9+position.y*16.-along*11.);
              float wave=ripple+.43*sin(luWind.w*13.4+position.x*24.+position.y*22.);
              transformed.xz+=luWind.xy*(.016*crease*wave);
              transformed.y+=luWind.z*crease*(.016+.012*wave);
            }
            ${captain?"if(luWind.z>.001){"+scarf+"}":""}
            ${guide}
            #endif
          `);
      }
      material.onBeforeCompile=compile;
      material.customProgramCacheKey=()=>id;
      material.needsUpdate=true;
      return ()=>{
        if(material.onBeforeCompile!==compile)return;
        material.onBeforeCompile=before;material.customProgramCacheKey=key;
        material.needsUpdate=true;
      };
    }
    const release=wrap(body.material);
    const depth=body.customDepthMaterial;
    const shadow=depth||new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    body.customDepthMaterial=shadow;
    const releaseDepth=wrap(shadow);
    return {project,dispose(){
      release();releaseDepth();
      if(body.customDepthMaterial===shadow)body.customDepthMaterial=depth;
      if(!depth)shadow.dispose();
    }};
  }

  function outfit(T,owner){
    const dean=owner.name==="Haart";
    const waist=owner.getObjectByName(dean?"H_Hips":"pelvis");
    if(!waist)return;
    const rot=new T.Quaternion(),axis=new T.Vector3(),orientation=new T.Quaternion();
    const flow=new T.Vector4(0,0,0,0),panels=[];
    let lastX,lastZ,lastYaw,runX=0,runZ=0,spin=0,stride=0,calm=0;
    const spring=()=>({x:0,v:0});
    function panel(name,side,front,angle,rate,phase){
      const joint=owner.getObjectByName(name);
      // Split tails open around the calves under a following gust. The
      // free front panels travel farther forward. Cuffs and silk never fan.
      const fan=front===0?0:dean?.46:front<0?.41:.36;
      const press=dean?.42:front<0?.29:.105;
      if(joint)panels.push({joint,side,front,angle,rate,phase,fan,press,x:spring(),z:spring(),
        pose:joint.quaternion.clone(),result:joint.quaternion.clone()});
    }
    for(const side of [-1,1]){
      const s=side>0?"L":"R";
      if(dean){
        // The Robe joints also influence the rigid armillary. The Edge
        // joints belong exclusively to the trailing folds of the mantle.
        panel("H_Edge"+s,side,-1,.286,12.6,side*.67);
        panel("H_Silk"+s,side,0,.061,21,side*.34+.41);
        panel("H_Cuff"+s,side,0,.144,15.2,side*.48-.46);
      }else{
        panel("coat_back"+s,side,-1,.274,12.2,side*.57);
        panel("coat_front"+s,side,1,.213,15.4,side*.75+1.29);
      }
    }
    if(!panels.length)return;
    const overlay=folds(T,owner,panels,flow);
    function restore(){
      if(overlay)return;
      // The mixer may have sampled a new pose, or skipped a paused frame.
      // Remove only our own last offset, never a fresh clip or death pose.
      for(const p of panels)if(p.joint.quaternion.equals(p.result))p.joint.quaternion.copy(p.pose);
    }
    function reset(){
      flow.set(0,0,0,0);
      lastX=lastZ=lastYaw=undefined;
      runX=runZ=spin=stride=calm=0;
      for(const p of panels)p.x.x=p.x.v=p.z.x=p.z.v=0;
    }
    function deactivate(){
      if(lastX===undefined)return;
      restore();reset();
    }
    function update(wind,dt){
      const force=min(1,max(0,wind.strength||0));
      if(!force&&lastX===undefined)return;
      restore();
      const {x,z}=owner.position,yaw=owner.rotation.y,t=wind.time||0;
      dt=min(.15,max(0,dt||0));
      if(lastX===undefined||hypot(x-lastX,z-lastZ)>3)reset();
      if(lastX!==undefined&&dt>0){
        const turn=yaw-lastYaw,a=1-exp(-dt*11);
        const vx=(x-lastX)/dt,vz=(z-lastZ)/dt;
        // Opposing velocities cancel during a U-turn while the raised
        // heel still needs clearance. Follow speed separately from drag.
        if(!dean)stride+=(ramp(.1,4.5,hypot(vx,vz))-stride)*a;
        runX+=(min(9,max(-9,vx))-runX)*a;
        runZ+=(min(9,max(-9,vz))-runZ)*a;
        spin+=(min(1,max(-1,Math.atan2(sin(turn),cos(turn))/(dt*9)))-spin)*a;
      }
      lastX=x;lastZ=z;lastYaw=yaw;
      calm=force?0:calm+dt;
      if(calm>.72){reset();return;}
      waist.getWorldQuaternion(orientation);
      // Gather the coat on a tumble. A horizontal gust must not pull
      // the upturned hem into the floor during an evade.
      const upright=ramp(.32,.88,1-2*(orientation.x**2+orientation.z**2));
      const cs=cos(yaw),sn=sin(yaw);
      const step=ramp(.03,.76,stride),swing=1-.34*step;
      const wx=force*((wind.x||0)-runX*.032),wz=force*((wind.z||0)-runZ*.032);
      let sumX=0,sumZ=0;
      for(const p of panels){
        const {joint,side,front,rate,phase}=p;
        p.pose.copy(joint.quaternion);
        const wave=.93+.225*sin(t*4.57+phase)+.15*sin(t*8.34+phase*1.72);
        const pull=spin*force*.133;
        const X=follow(p.x,wx*wave+pull*(sn*side-cs*front),rate,dt);
        const Z=follow(p.z,wz*wave+pull*(cs*side+sn*front),rate,dt);
        // Keep inertia in world space through a turn. On the windward
        // side the fabric presses against the leg instead of crossing it.
        const u=X*cs-Z*sn,v=X*sn+Z*cs;
        sumX+=u;sumZ+=v;
        const load=hypot(u,v),flare=load*(.072+.044*sin(t*6.2-phase));
        const a=p.angle*upright;
        const spread=max(0,v)*p.fan;
        // Leave the front slit open around the advancing shin and hold
        // the trailing fold behind the boot through the running cycle.
        const across=u*(u*side<0?.16*(1-step):1);
        const clearance=step*load;
        const dx=a*((across+side*(flare+spread))*swing+side*(front>0?.25*clearance:0));
        // The long mantle wraps past the shin. Ease its backward travel
        // into a soft limit, including when running into the wind.
        let drive=v;
        if(!front)drive*=.86;
        else if(v*front<0)drive*=p.press;
        else if(dean)drive/=hypot(1,v);
        const dz=a*(drive*(1-.25*step)+front*(flare*.51+(front>0?.04:.24)*clearance));
        axis.set(dx*sn-dz*cs,(dx*front-dz*side)*.16,dx*cs+dz*sn);
        joint.parent.getWorldQuaternion(orientation).invert();
        axis.applyQuaternion(orientation).multiplyScalar(.5);
        rot.set(axis.x,axis.y,axis.z,1).normalize();
        p.result.copy(p.pose).premultiply(rot);
        if(!overlay)joint.quaternion.copy(p.result);
      }
      overlay?.project();
      const k=upright/panels.length*swing;
      flow.set(sumX*k,sumZ*k,hypot(sumX,sumZ)*k,t);
    }
    return {owner,update,deactivate,dispose:()=>overlay?.dispose()};
  }

  // Three reuses a material's compiled programs without running onBeforeCompile
  // again. Keep its color and depth uniforms alive for the runner's lifetime,
  // including visits to other regions where the existing wind gate stays off.
  function create(T){
    const outfits=new Map();
    let active;
    function deactivate(){
      active?.deactivate();
      active=undefined;
    }
    // Standby runners can link their final colour/depth programs while the
    // current outfit keeps its pose and spring history. Wind starts at zero.
    function prepare(actor){
      if(!actor||!["Knibbs","Ric","Haart"].includes(actor.name))return;
      if(!outfits.has(actor)){
        const rig=outfit(T,actor);
        if(rig)outfits.set(actor,rig);
      }
      return outfits.get(actor);
    }
    function update(actor,wind,dt){
      if(!actor||!wind){deactivate();return;}
      if(active?.owner!==actor){
        deactivate();
        if(!(wind.strength>0))return;
        active=prepare(actor);
        if(!active)return;
      }
      active.update(wind,dt);
    }
    function dispose(){
      deactivate();
      for(const rig of outfits.values())rig.dispose();
      outfits.clear();
    }
    return {prepare,update,deactivate,dispose};
  }
  return {create};
})();
