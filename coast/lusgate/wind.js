"use strict";

// The campaign clock selects one gust. Camera and receiver transforms never
// feed back into the weather. Lulls separate the fronts so a new bearing
// cannot flip upright stems or a hanging coat at peak deflection.
(function(root){
  const {sin,cos,min,max,abs,floor}=Math;
  const ease=n=>(n=max(0,min(1,n)),n*n*(3-2*n));
  const beat=8.1;
  // Mostly off the downs, with occasional return gusts up from the water.
  const bearings=[-.494,.72,-1.24,-.19,2.37,.155,-.89,-2.26,.87,-.23,1.45,-.81];
  function random(i){
    let n=Math.imul(i^(i>>>16),0x7feb352d);
    n=Math.imul(n^(n>>>15),0x846ca68b);
    return ((n^(n>>>16))>>>0)/4294967296;
  }
  const clocks=new WeakMap(),frames=Array.from({length:8},()=>({at:NaN}));
  let cursor=0;
  function front(time){
    if(!Number.isFinite(time))time=0;
    for(let j=0;j<frames.length;j++){
      const f=frames[(cursor-j)&7];
      if(f.at===time)return f;
    }
    cursor=(cursor+1)&7;
    const f=frames[cursor];
    const n=floor(time/beat),seed=n*19+3;
    const elapsed=time-beat*n;
    const age=elapsed-.08-random(seed)*.78;
    const end=beat-.49-1.22*random(seed+1);
    const gain=ease(age/(.77+.67*random(seed+2)))*ease((end-elapsed)/(1.17+.61*random(seed+3)));
    const a=bearings[(n%bearings.length+bearings.length)%bearings.length]+.24*(random(seed+4)-.5);
    f.at=time;f.x=cos(a);f.z=sin(a);
    f.gain=time>0?gain*(n%3===0?1:.69+.31*random(seed+5)):0;
    f.travel=age*(5.24+2.31*random(seed+6))+random(seed+7)*37;
    return f;
  }
  function air(x,z,time,exposure=1,out={}){
    const f=front(time),a=f.x*x+f.z*z-f.travel,b=f.x*z-f.z*x;
    const large=sin(a*.242+.86*sin(b*.163+time*.27)+.33*cos(a*.119-.169*b));
    const small=sin(a*.593+.212*b+.73*sin(.356*b+time*.71)+time*.38);
    const crest=ease(.485+.436*large+.184*small);
    out.time=time;out.x=f.x;out.z=f.z;
    out.strength=exposure*f.gain*(.207+.735*crest+.058*small);
    return out;
  }
  // One typed vector per shared clock/response delay. Multiple materials
  // (including their depth passes) reuse the same sample within a frame.
  function uniform(time,lag=0){
    let offsets=clocks.get(time);
    if(!offsets)clocks.set(time,offsets=new Map());
    if(!offsets.has(lag)){
      let last=NaN;
      const v=new Float32Array(4);
      offsets.set(lag,{get value(){
        if(last!==time.value){
          last=time.value;
          const f=front(last-lag);
          v[0]=f.x;v[1]=f.z;v[2]=f.gain;v[3]=f.travel;
        }
        return v;
      }});
    }
    return offsets.get(lag);
  }
  function bind(shader,time,lag=0){
    shader.uniforms.meadowTime=time;
    shader.uniforms.luFront=uniform(time,lag);
  }
  const field=`
    uniform float meadowTime;
    uniform vec4 luFront;
    #define luWindAxis (luFront.xy)
    vec2 hillWind(vec2 p){
      float t=meadowTime;
      float a=dot(p,luWindAxis)-luFront.w,b=dot(p,vec2(-luWindAxis.y,luWindAxis.x));
      float wave=sin(a*.242+.86*sin(b*.163+t*.27)+.33*cos(a*.119-.169*b));
      float ripple=sin(a*.593+.212*b+.73*sin(.356*b+t*.71)+t*.38);
      float crest=smoothstep(0.,1.,.485+.436*wave+.184*ripple);
      return vec2(luFront.z*(.207+.735*crest+.058*ripple),0.);
    }
  `;
  const pasture=field+`
    vec3 sweepTurf(vec3 pigment,vec2 world,float fiber){
      float k=hillWind(world+vec2(.72,-.28)*fiber).x;
      float shine=smoothstep(.26,.94,k+.115*fiber);
      return pigment*mix(vec3(.855,.89,.94),vec3(1.19,1.21,1.24),shine)
             + vec3(.019,.032,.055)*shine*(.76+.40*fiber);
    }
  `;
  // Original tree and sward scans keep their root pinned. Invert each
  // instance's scaled axes to bend consistently across different rotations.
  function foliage(shader,time,tree){
    bind(shader,time,tree?.16:0);
    shader.vertexShader=field+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      mat4 grove=modelMatrix;
      #ifdef USE_INSTANCING
        grove=grove*instanceMatrix;
      #endif
      vec3 rooted=grove[3].xyz;
      vec2 wave=hillWind(rooted.xz);
      float h=smoothstep(${tree?".26":".01"},1.,position.y);
      float tremor=sin(meadowTime*5.1+rooted.x*.71+rooted.z*.87+1.9*position.x+3.2*position.y);
      vec2 gust=luWindAxis;
      vec2 off=gust*wave.x*(1.+.093*tremor)*h*${tree?".026":".23"}*length(grove[1].xyz);
      vec3 shift=vec3(off.x,-length(off)*${tree?".04":".33"},off.y);
      transformed+=vec3(dot(grove[0].xyz,shift)/max(dot(grove[0].xyz,grove[0].xyz),.001),
                        dot(grove[1].xyz,shift)/max(dot(grove[1].xyz,grove[1].xyz),.001),
                        dot(grove[2].xyz,shift)/max(dot(grove[2].xyz,grove[2].xyz),.001));
    `);
  }
  function shelter(kind,x,z){
    if(["room","deck","bridge","stairs","entry","hall","gallery"].includes(kind))return 0;
    if(kind==="top")return 1;
    const open=ease((z-26)/48);
    const side=ease((abs(x)-24)/46);
    const field=max(open,side*.94);
    const canyon=ease((abs(z)-4)/17);
    return (.29+.71*field)*(.52+.48*max(canyon,side));
  }
  // District shelter scales the same front that drives outdoor foliage.
  // A reach terrace may be isolated from combat and still be open to wind.
  const exposureByZone={
    salt:1,sail:1,tide:1,star:1,port:.92,"north-ebisdo":.92,
    reed:.78,bell:.70,kiln:.70,wood:.54,guild:.42,plorant:.42
  };
  const crossings=new WeakMap();
  function actor(s,region,out={},zone,insideBar=false){
    const p=s?.player;
    if(!p||!Number.isFinite(s.time)||!Number.isFinite(p.x)||!Number.isFinite(p.z)||
      s.running===false||s.travel||s.fallenAt!=null||s.recoverUntil!=null||
      insideBar||s.dwelling?.current||s.court?.inside||s.reach?.inside){
      crossings.delete(out);
      return null;
    }
    const arch=s.arch,walk=arch?.world?.p;
    let route=zone,exposure=exposureByZone[zone];
    if(walk){
      route="lusgate";
      exposure=shelter(walk.kind,walk.x,walk.z);
    }else if(region&&abs(p.x-region.x)<=region.rx+328&&p.z>=region.z-366&&p.z<=region.z+485&&
      arch?.onPass?.(p.x,p.z)){
      // The road changes district halfway up the climb. Use the road's
      // continuous profile on both sides, starting at the guild's exposure.
      route="pass";
      exposure=max(exposureByZone.guild,ease((p.z-region.z+330)/119));
    }
    if(!(exposure>0)){
      crossings.delete(out);
      return null;
    }
    // Blend shelter only while crossing on foot. Warps and indoor visits
    // start fresh. Never interpolate the shared wind direction or clock.
    let path=crossings.get(out);
    if(!path||path.player!==p||s.time<path.time||s.time-path.time>.5||
      (p.x-path.x)**2+(p.z-path.z)**2>9){
      path={player:p,start:-Infinity};
      crossings.set(out,path);
    }else if(route!==path.route){
      path.from=path.exposure;
      path.start=s.time;
    }
    const age=s.time-path.start;
    if(age<.4)exposure=path.from+(exposure-path.from)*ease(age/.4);
    path.route=route;path.exposure=exposure;path.time=s.time;path.x=p.x;path.z=p.z;
    return air(p.x,p.z,s.time,exposure,out);
  }
  const wind={air,uniform,bind,field,pasture,foliage,shelter,actor};
  if(typeof module==="object"&&module.exports)module.exports=wind;
  else root.LusgateWind=wind;
})(globalThis);
