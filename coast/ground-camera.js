"use strict";

// The orbit camera frames a patch of ground. At eye level the top rays no
// longer meet the ground, so stream a finite view and look along a unit ray.
function createGroundCamera(T,scene){
  const {lerp,smoothstep,degToRad}=T.MathUtils;
  let clearance=1,eyeY,hidden=false;
  // Keep the same linear-fog program on both sides of the transition.
  // Beyond the far plane it contributes zero. Adding fog for the first
  // time during a drag would relink every visible lit material at once.
  const clearAir=new T.Fog(0xe4d2b7,10000,20000),fog=new T.Fog(0xe4d2b7,10,78);
  let original=scene.fog??clearAir;
  scene.fog=original;
  let sky;
  function reset(){clearance=1;eyeY=undefined;hidden=false;}
  const farPlane=(run,amount,overlook)=>run+(overlook?181:76)+45*(1-amount);
  // The hall may push the eye forward under a beam. Measure the visible
  // depth from the fitted eye, keeping the same horizon through orbit.
  const deck={
    nearby(x,z,focus){return Math.abs(x-focus.x)<deck.scatter&&Math.abs(z-focus.z)<deck.scatter;}
  };
  function deckView(hall,eye,player,amount,vista=0){
    // The open landing shares the upper galleries' low sight line. Keep
    // the exterior reveal, enclosed ground floor and lower market separate.
    if(!hall?.active||!(hall.level>=0)||hall.level===0&&(hall.inside||vista>0))return null;
    deck.run=Math.hypot(eye.x-player.x,eye.z-player.z);
    deck.far=farPlane(deck.run,amount,hall.plot.campus);
    // Keep fine ground scatter on the facade budget through the change
    // of camera mode. Open it gradually on the way down to eye level.
    deck.scatter=lerp(41,76,amount);
    return deck;
  }
  function pose(p,court,ground,sn,cs,aspect,base,amount,eyes,dt,snap,visitHall,solidHall=false){
    const foot=ground(p.x,p.z);
    if(snap||eyeY==null||Math.abs(foot-eyeY)>1.35){eyeY=foot;clearance=1;}
    else eyeY=lerp(eyeY,foot,1-Math.exp(-dt*20));
    // Keep the lens outside the head during a turn. Set the horizontal
    // offset in screen space so portrait doesn't crop the whole character.
    const fov=lerp(base.fov,lerp(74,49,smoothstep(aspect,.54,2))+eyes*5,amount);
    const tan=Math.tan(degToRad(fov)*.5);
    let tilt=lerp(base.tilt,degToRad(7-5.5*eyes),amount);
    const arm=Math.max(.015,base.run);
    let wish=arm*Math.pow(Math.min(arm,3.15)/arm,amount)*(1-eyes);
    // Between orbit and shoulder, come in over the opposite row of
    // roofs before looking down the street. Once below the eave the
    // ordinary wall checks can take over, even in a narrow alley.
    if(amount>0&&amount<1&&Number.isFinite(base.passage?.end)){
      const eave=base.passage.end;
      const near=Math.max(3.15,eave-1.35);
      const approach=smoothstep(amount,0,.52);
      wish=lerp(wish,Math.min(wish,near),approach);
      const above=smoothstep(arm,near,eave+2)*(1-smoothstep(amount,.42,.76));
      tilt=lerp(tilt,Math.max(tilt,base.passage.pitch),above);
    }
    const side=amount*Math.min(1.02,3.15*tan*aspect*.46)*(1-eyes);
    const length=Math.hypot(wish,side);
    // Use the same wall footprints as the motor, including the current
    // storey. Pull in immediately but ease back out after clearing a corner.
    let end=length;
    if(!solidHall&&length>0&&length<17){
      const dx=(sn*wish+cs*side)/length,dz=(cs*wish-sn*side)/length;
      const hall=court?.active&&globalThis.MeridianCourt;
      const parts=Math.ceil(length/.24);
      for(let i=1;i<=parts;i++){
        const t=length*i/parts,x=p.x+dx*t,z=p.z+dz*t;
        const blocked=visitHall?.active?visitHall.blocksCamera(x,z,2.15+t*Math.tan(tilt)):hall?
          court.contains({x,z})!==court.inside||!hall.plan.clear(x-court.X,court.level,z-court.Z):
          !Coast.walkable(x,z,true);
        if(blocked){end=Math.max(0,t-.38);break;}
      }
    }
    // Only damp recovery from a wall. Damping the requested arm length as
    // well would leave the camera lagging behind when returning to orbit.
    const room=length?end/length:1;
    clearance=snap?room:Math.min(room,lerp(clearance,room,1-Math.exp(-dt*9)));
    if(room===1&&clearance>.9999)clearance=1;
    const run=wish*clearance,lateral=side*clearance;
    const close=smoothstep(amount,.22,.95);
    const x=lerp(base.x,p.x,close)+sn*run+cs*lateral;
    const z=lerp(base.z,p.z,close)+cs*run-sn*lateral;
    const height=lerp(2.08,2.32,(1-eyes)*clearance);
    const rise=lerp(base.y-base.run*Math.tan(base.tilt),eyeY+height,amount);
    const y=Math.max(rise+run*Math.tan(tilt),eyeY+1.65);
    hidden=run<(hidden?1.68:1.48);
    const overlook=visitHall?.plot?.campus&&!visitHall.inside&&visitHall.level>=0;
    const far=farPlane(run,amount,overlook);
    return {x,y,z,tilt,fov,tan,run,hidden,close,far,
      halfWidth:far*tan*aspect+Math.abs(lateral)+2,
      halfDepth:Math.max(far*(Math.cos(tilt)+tan*Math.sin(tilt))-run,run)+7};
  }
  function skyMesh(){
    if(!sky){sky=makeStreetSky(T);sky.visible=false;scene.add(sky);}
    return sky;
  }
  let skyTarget;
  function horizon(view,area,inCity,approach,city=Number(!!inCity)){
    if(scene.fog!==fog)original=scene.fog??clearAir;
    if(!view){
      if(sky)sky.visible=false;
      scene.fog=original;
      return;
    }
    const u=skyMesh().material.uniforms;
    sky.visible=true;
    const district=area?.id||approach?.id;
    const blend=area?1:approach?.blend||0;
    const north=district==="north-ebisdo",academy=district==="plorant";
    skyTarget??=new T.Color();
    u.high.value.set(0x418cbd).lerp(skyTarget.set(0x5284af),city);
    if(academy||north)u.high.value.lerp(skyTarget.set(academy?0x57599b:0x3a718a),blend);
    if(original!==clearAir)u.low.value.copy(original.color);
    else u.low.value.set(0xf3e3c7).lerp(skyTarget.set(0xf5dec0),city);
    fog.color.copy(u.low.value);
    const start=north?6:academy&&view.far-view.run>151?57:academy?9:16;
    fog.near=view.run+lerp(16,start,blend);
    fog.far=view.far-lerp(4,north?12:4,blend);
    scene.fog=fog;
  }
  return {pose,deckView,horizon,reset,skyMesh};
}

// Draw at the far depth, behind the opaque scene. The ray rotates with
// the camera, so the sun and cloud banks stay put during a pan.
function makeStreetSky(T){
  const mat=new T.ShaderMaterial({
    name:"海雾与云层",
    uniforms:{low:{value:new T.Color()},high:{value:new T.Color()}},
    depthWrite:false,
    vertexShader:`varying vec3 sight;
      void main(){
        vec3 ray=vec3(position.x/projectionMatrix[0].x,position.y/projectionMatrix[1].y,-1.);
        sight=ray*mat3(viewMatrix);
        gl_Position=vec4(position.xy,1.,1.);
      }`,
    fragmentShader:`varying vec3 sight;
      uniform vec3 high,low;
      float hash(vec2 v){
        vec3 p=fract(v.xyx*vec3(.1031,.103,.0973));
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                   mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(sight);
        float elevation=max(d.y,0.);
        vec3 ink=mix(low,high,1.-exp(-elevation*5.7));
        if(d.y>.015){
          vec2 q=d.xz*1.32/(d.y+.09);
          float band=noise(q)*.56+noise(q*2.24+6.)*.28+noise(q*5.6)*.12+noise(q*12.)*.04;
          float edge=smoothstep(.42,.68,band)*smoothstep(.015,.16,d.y);
          ink=mix(ink,mix(low*.75,vec3(1.,.97,.90),smoothstep(.48,.68,band)),edge*.77);
        }
        float light=max(0.,dot(d,normalize(vec3(-.79,.45,.44))));
        ink+=vec3(1.,.76,.44)*(.18*pow(light,9.)+.52*pow(light,130.)+smoothstep(.9995,.9998,light));
        gl_FragColor=vec4(ink,1.);
        #include <colorspace_fragment>
      }`
  });
  const sky=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  sky.name="海雾与云层";sky.frustumCulled=false;sky.renderOrder=900;
  return sky;
}
