"use strict";

// Scene objects only. Discovery, inventory, pickups and travel belong to the save.
function createWaypointArt({T,scene,renderer,camera,surfaceAt,detail,onReady,origin,platform=CoastPlatform.browser}){
  const full=detail==="full", yaw=Grande.plan.yaw, sn=Math.sin(yaw), cs=Math.cos(yaw);
  const world=new T.Group(), models=new Map(), items=new Map();
  world.name="引路信标 · 营火与战利品";scene.add(world);
  const fx=makeLightBatch(), mint=[.30,.96,.93], gold=[1,.70,.22], warm=[1,.29,.07];
  const pale=[1,.90,.57], jade=[.75,1,.95], violet=[.82,.52,1], coral=[1,.52,.32], ink=[.08,.043,.02];
  // FX use display colours. The scan uses a linear approximation of the
  // same swatch. The fourth channel selects stone (+1), metal (-1) or
  // unchanged artwork (0). All instances share the same shader program.
  const plain={light:gold,edge:pale,paint:{value:new T.Vector4(0,0,0,0)}};
  function finish(r,g,b,mode=1){
    return {light:[r,g,b],edge:[.48+.52*r,.48+.52*g,.48+.52*b],
      paint:{value:new T.Vector4(r*r,g*g,b*b,mode)}};
  }
  const cores={fire:finish(1,.19,.10),ice:finish(.12,.68,1),wind:finish(.08,.95,.53),
    earth:finish(.81,.405,.185),dark:finish(.65,.28,1),light:finish(.91,.88,.77)};
  const paper=finish(1,.78,.40,0),steel=finish(.79,.89,1,-1);
  function dropFinish(d){
    if(d.kind==="metal")return steel;
    if(d.kind==="scroll")return paper;
    if(d.kind==="core"&&d.items){
      for(const id in d.items)if(Object.hasOwn(cores,id)&&d.items[id]>0)return cores[id];
    }
    return plain;
  }
  const {sin,cos,PI,min,max,abs}=Math;
  const clamp=x=>max(0,min(1,x));
  const landmarks=[],eventSlots=[];
  for(const point of Coast.waypoints)landmarks.push({point,kind:"beacon"});
  for(const point of Coast.forges)landmarks.push({point,kind:"forge"});
  for(const ev of Coast.worldEvents||[]){
    eventSlots.push({point:ev,kind:ev.kind==="adventure"?"core":"beacon",eventKind:ev.kind});
  }
  let disposed=false;

  // The two GLBs carry quantized Pixal3D scans with baked texture maps. One copy
  // of each geometry and its map serves every instance in both regions.
  function release(template){
    const {map}=template.material;
    template.geometry.dispose();template.material.dispose();
    map.dispose();map.image?.close?.();
  }
  async function prepare(opening){
    const packed=await grandeAsset(full?"waypoint/full":"waypoint/light",full?"WaypointFullGLB":"WaypointLightGLB");
    const bytes=platform.assets.base64(packed);
    const glb=await new CoastGLTFLoader().parseAsync(bytes.buffer,"");
    globalThis.CoastDelivery?.refine(glb);
    // Link the same transparent program used by every fixed shrine before
    // publishing the templates to the live scene. No dummy draw is needed.
    const first=glb.scene.children.find(o=>o.name==="beacon");
    if(!opening&&first&&camera&&!disposed&&globalThis.CoastDelivery?.catalog&&renderer.compileAsync){
      first.material.transparent=true;
      shade(first.material,{value:new T.Vector3()});
      try{await renderer.compileAsync(first,camera,scene);}catch{}
    }
    for(const template of glb.scene.children){
      const mat=template.material;
      if(disposed){release(template);continue;}
      mat.map.anisotropy=Math.min(full?4:2,renderer.capabilities.getMaxAnisotropy());
      models.set(template.name,template);
    }
    if(!disposed)onReady?.();
  }

  function instance(slot){
    if(slot.model)return slot.model;
    const scan=models.get(slot.kind);
    if(!scan)return null;
    const model=slot.model=scan.clone(),mat=model.material=scan.material.clone();
    const fixed=!!slot.point,relay=slot.relay={value:new T.Vector3(.25,-1,0)};
    model.name=slot.point?.name||slot.kind;
    model.castShadow=model.receiveShadow=fixed;
    // If the player walks behind a relay, fade the casing with its glow.
    mat.transparent=fixed;
    shade(mat,relay,slot.finish);
    world.add(model);
    return model;
  }

  function shade(mat,relay,finish=plain){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.relay=relay;
      shader.uniforms.dropPaint=finish.paint;
      shader.fragmentShader="uniform vec3 relay;\nuniform vec4 dropPaint;\n"+shader.fragmentShader.replace("#include <emissivemap_fragment>",`
        #include <emissivemap_fragment>
        vec3 paint = diffuseColor.rgb;
        if(relay.y >= 0.) {
          float crystal = smoothstep(.03,.23,min(paint.g,paint.b)-.87*paint.r);
          diffuseColor.rgb *= 1.-.61*(1.-relay.y)*crystal;
          totalEmissiveRadiance += paint*vec3(.28,1.32,1.61)*crystal*relay.y;
        }
        if(relay.z > 0.) {
          float cinder = smoothstep(.4,.85,paint.r)*smoothstep(.2,.54,paint.r-paint.g)*(1.-smoothstep(.02,.13,paint.b));
          totalEmissiveRadiance += vec3(1.,.26,.02)*cinder*relay.z;
        }
        if(dropPaint.w > 0.) {
          // Reuse the amber scan's facets and highlights under the new hue.
          float facet = max(1.-smoothstep(.024,.16,paint.b/max(.015,paint.r)),
            smoothstep(.45,.85,paint.r)*smoothstep(.08,.32,paint.g));
          vec3 stone = dropPaint.rgb*(.085+.43*paint.r+.95*paint.g)+.35*paint.g*paint.g;
          paint = mix(paint,stone,facet);
          diffuseColor.rgb = paint;
          totalEmissiveRadiance += .42*stone*facet*(-relay.z);
        }else if(dropPaint.w < 0.) {
          paint = dropPaint.rgb * dot(paint,vec3(.82,.66,.24));
          diffuseColor.rgb = paint;
        }else if(relay.z < 0.) {
          float amber = smoothstep(.10,.75,paint.r)*(1.-smoothstep(.055,.33,paint.b));
          totalEmissiveRadiance += vec3(.76,.31,.036)*amber*(-relay.z);
        }
        totalEmissiveRadiance += paint*relay.x;
      `);
    };
  }

  const visible=(p,x,z)=>abs(p.x-x)<124&&abs(p.z-z)<136;
  function ground(x,z){
    const slope=v=>T.MathUtils.clamp(v,-.65,.65);
    return {y:surfaceAt(x,z),dx:slope(surfaceAt(x+.5,z)-surfaceAt(x-.5,z)),
      dz:slope(surfaceAt(x,z+.5)-surfaceAt(x,z-.5))};
  }

  function landmark(slot,state,dt,zone,inView,eyeX,eyeZ){
    const {point,kind}=slot,{x,z,id}=point,p=state.player,t=state.time;
    if(zone!==point.home||!(inView?inView(x,z):visible(p,x,z))){
      if(slot.model)slot.model.visible=false;
      slot.opacity=slot.charge=null;
      return;
    }
    const forge=kind==="forge", active=!!state.beacons?.[id];
    const base=slot.base??=ground(x,z),{y}=base,m=instance(slot);
    slot.charge=slot.charge==null?+active:T.MathUtils.damp(slot.charge,+active,10,dt);
    const charge=slot.charge, breath=.5+.5*sin(2.53*t+x);
    const across=abs((x-p.x)*eyeZ-(z-p.z)*eyeX),front=(x-p.x)*eyeX+(z-p.z)*eyeZ;
    const fade=clamp((1.28-across)*2)*clamp(front+1)*clamp((forge?2.9:4.45)-front);
    const clearance=T.MathUtils.smoothstep(Math.hypot(across,front),.65,1.43);
    const target=clearance*(1-fade*.81);
    // Arrival can place the character at the precise center of the pedestal.
    // Leave the compass light on the floor but never draw a solid through them.
    const opacity=slot.opacity=clearance?T.MathUtils.damp(slot.opacity??target,target,21,dt):0;
    if(m){
      m.visible=opacity>.01;m.castShadow=opacity>.5;
      m.position.set(x,y-.045-.61*Math.hypot(base.dx,base.dz),z);
      m.rotation.y=yaw+(forge?-.18:0);
      m.material.opacity=opacity;
      m.material.depthWrite=opacity>.99;
      slot.relay.value.set(.145,forge?-1:charge*(.78+.19*breath),forge?1.3+.39*sin(8*t)+.26*sin(15*t):0);
    }
    // A thin shadow grounds the base against both the grass and street meshes.
    fx.add(0,x,y+.052,z,1.11,.99,ink,.64*opacity,0,0,base);
    if(forge){
      const X=x+.57*sn,Z=z+.57*cs;
      fx.add(3,X,y+.36,Z,.72,.52,warm,opacity*(.13+.04*sin(t*8)));
      for(let j=0;j<(full?4:2);j++){
        const f=(t*.73+j*.39)%1;
        fx.add(4,X+.17*sin(4*f+2*j),y+.36+.82*f,Z+.17,.052,.124,gold,.87*sin(PI*f)*opacity);
      }
      return;
    }
    if(charge>.015){
      fx.add(1,x,y+.074,z,1.28,1.28,mint,(.65+.19*breath)*charge,yaw,t*.09,base);
      fx.add(3,x,y+1.94,z,1.46,1.9,mint,charge*opacity*(.18+.06*breath));
      fx.add(2,x,y+2.13,z,.68,2.35,mint,.22*opacity*charge);
      for(let j=0;j<(full?6:3);j++){
        const f=(.41*t+j*.192)%1, a=j*2.31+t*.72;
        fx.add(4,x+.77*cos(a),y+.15+2.77*f,z+.77*sin(a),.084,.15,j%2?mint:pale,
          sin(f*PI)*charge*(.37+.63*opacity),.42);
      }
    }
    const glint=max(0,sin(2.54*t))**8;
    fx.add(4,x+.22*sn,y+2.56,z+.22*cs,.32,.52,charge>.5?jade:pale,glint*opacity*(.36+.62*charge),.18);
  }

  function dropped(d,slot,state){
    const {x,z}=d,t=state.time,base=slot.base??=ground(x,z),{y}=base,m=instance(slot);
    const {light,edge}=slot.finish;
    const f=clamp((d.age??1)/.43), k=slot.phase+t*2.8;
    const core=slot.kind==="core",metal=slot.kind==="metal";
    const lift=.19+f*(core?.60:metal?.72:.43)+sin(f*PI)*.71+sin(k)*.08;
    if(m){
      m.visible=true;m.position.set(x,y+lift,z);
      const tilt=metal?.10:-.36,turn=metal?-.24+.22*sin(k*.43):.41*sin(k*.43);
      const roll=core?0:(metal?-.14:.29)+.10*sin(k*.66);
      m.rotation.set(tilt+.08*sin(k),yaw+turn+(1-f)**2*PI,roll,"YXZ");
      m.scale.copy(models.get(slot.kind).scale).multiplyScalar((core?.95:.87)*(.52+.48*f));
      slot.relay.value.set(.55+.13*sin(k),-1,core?-.9-.25*sin(k):0);
    }
    fx.add(0,x,y+.054,z,.62,.43,ink,.48,0,0,base);
    fx.add(5,x,y+.077,z,.61,.61,light,.39+.09*sin(k),0,t,base);
    fx.add(2,x,y+1.38,z,.50,1.87,light,.56+.11*sin(k));
    fx.add(3,x,y+lift,z,1.07,1.14,light,.31+.06*sin(k));
    for(let j=0;j<(full?5:3);j++){
      const a=k*.67+j*3.49, r=.43+.14*sin(a),w=(j*.41+t*.61)%1;
      fx.add(4,x+r*cos(a),y+.11+1.49*w,z+r*sin(a),.11,.18,edge,sin(w*PI)*.86,.11);
    }
  }

  // The pulse lasts longer than the mesh that flies to the player's hand.
  let pickupPulse,pickupFinish=plain;
  function pickupAndTravel(state){
    const p=state.player,t=state.time,travel=state.travel,pulse=state.relicPulse;
    if(travel){
      const f=clamp(1-travel.remaining/(travel.duration||.35)),base=ground(p.x,p.z),{y}=base,r=1.92-f*1.37;
      fx.add(1,p.x,y+.12,p.z,r,r,jade,.88,t*3,t,base);
      fx.add(2,p.x,y+1.74,p.z,1.11-.67*f,2.47,mint,.81);
      for(let j=0;j<11;j++){
        const a=j*2.4+f*3.1;
        fx.add(4,p.x+r*cos(a),y+.12+2.74*((j*.23+f)%1),p.z+r*sin(a),.1,.55,jade,.87);
      }
    }
    if(!pulse||pulse.time<=0)return;
    const {x,z}=pulse,base=ground(x,z),{y}=base,f=clamp(1-pulse.time/.8);
    const pickup=pulse.kind==="pickup",activated=pulse.kind==="activate";
    if(pickup&&pulse!==pickupPulse){
      pickupPulse=pulse;
      pickupFinish=items.get(pulse.sourceId)?.finish||plain;
    }
    const tint=pickup?pickupFinish.light:mint,edge=pickup?pickupFinish.edge:jade;
    const radius=(pickup?1.32:2.83)*(1-(1-f)**3)+.22;
    fx.add(5,x,y+.095,z,radius,radius,tint,1-f,0,t,base);
    fx.add(3,x,y+1,z,radius*.93,radius*1.1,tint,.38*(1-f));
    if(!pickup)fx.add(2,x,y+2,z,1.5-f,2.45,jade,.88*(1-f));
    const count=full?17:10;
    for(let j=0;j<count;j++){
      const a=j*2.39996+f*2.8,g=clamp((f-(j%4)*.055)*1.22);
      const d=pickup?.86*sin(g*PI):(.58+g*.89)*(.74+.25*cos(j));
      const tx=pickup?(p.x-x)*g*g:0,tz=pickup?(p.z-z)*g*g:0;
      const h=pickup?.42+g*.78+1.09*sin(g*PI):(.29+.79*g)+(activated?2.61:1.92)*g*((j%5+1)/5);
      fx.add(4,x+tx+d*cos(a),y+h,z+tz+d*sin(a),.128,.28,j%2?tint:edge,sin(g*PI),a*.33);
    }
  }

  // A whole bundle may be taken in a single frame. Carry each physical piece
  // to the player's hand, then release its material. No extra gameplay delay.
  function take(slot,state,zone){
    const m=slot.model, pulse=state.relicPulse, p=state.player;
    if(!m||slot.home!==zone)return false;
    if(!slot.pickup){
      if(pulse?.kind!=="pickup"||pulse.time<.58||Math.hypot(pulse.x-slot.x,pulse.z-slot.z)>2.5)return false;
      slot.pickup={at:state.time,from:m.position.clone(),angle:m.rotation.y};
    }
    const {at,from,angle}=slot.pickup,u=clamp((state.time-at)/.30);
    if(u>=1||Math.hypot(p.x-from.x,p.z-from.z)>6)return false;
    const f=u*u*(3-2*u),arc=sin(u*PI),r=slot.kind==="core"?.95:.87;
    const x=from.x+(p.x-from.x)*f,z=from.z+(p.z-from.z)*f;
    const y=from.y+(surfaceAt(p.x,p.z)+1.04-from.y)*f+.59*arc;
    m.position.set(x,y,z);
    m.scale.copy(models.get(slot.kind).scale).multiplyScalar(r*(1-f));
    m.rotation.y=angle+f*2.2;
    slot.relay.value.x=.65+arc;
    fx.add(3,x,y,z,.71,.75,slot.finish.edge,.48*arc);
    return true;
  }

  function eventLandmark(slot,state,dt,zone,inView,eyeX,eyeZ){
    const {point:ev,eventKind}=slot,{x,z,id}=ev,p=state.player,t=state.time;
    const done=!!state.worldEvents?.[id];
    if(zone!==ev.home||(eventKind==="adventure"&&done)||!(inView?inView(x,z):visible(p,x,z))){
      if(slot.model)slot.model.visible=false;
      slot.opacity=null;
      return;
    }
    const base=slot.base??=ground(x,z),{y}=base,m=instance(slot);
    const cd=Math.max(0,(state.altarCooldowns?.[id]||0)-t);
    const active=eventKind==="purifier"?done:eventKind==="altar"?cd<=0:eventKind==="trial"?!done||cd<=0:true;
    const breath=.5+.5*sin(2.8*t+x);
    const across=abs((x-p.x)*eyeZ-(z-p.z)*eyeX),front=(x-p.x)*eyeX+(z-p.z)*eyeZ;
    const clearance=T.MathUtils.smoothstep(Math.hypot(across,front),.65,1.45);
    const opacity=slot.opacity=clearance?T.MathUtils.damp(slot.opacity??clearance,clearance,18,dt):0;
    const tint=eventKind==="altar"?violet:eventKind==="purifier"?mint:eventKind==="trial"?coral:gold;
    if(m){
      m.visible=opacity>.01;
      const scale=eventKind==="purifier"?1.36:eventKind==="adventure"?.92:.88;
      m.scale.copy(models.get(slot.kind).scale).multiplyScalar(scale);
      if(eventKind==="adventure"){
        m.position.set(x,y+.88+.14*sin(2.4*t),z);
        m.rotation.set(-.25,t*1.1,0,"YXZ");
      }else{
        m.position.set(x,y-.045-.55*Math.hypot(base.dx,base.dz),z);
        m.rotation.y=yaw+(eventKind==="trial"?PI*.25:0);
      }
      m.material.opacity=opacity;
      m.material.depthWrite=opacity>.99;
      slot.relay.value.set(.22,active?(.72+.22*breath):.12,eventKind==="trial"&&active?.65:0);
    }
    fx.add(0,x,y+.052,z,1.05,.95,ink,.55*opacity,0,0,base);
    if(active){
      fx.add(1,x,y+.076,z,eventKind==="purifier"&&done?2.45:1.35,eventKind==="purifier"&&done?2.45:1.35,tint,(.58+.18*breath)*opacity,yaw,t*.12,base);
      fx.add(2,x,y+1.85,z,.62,2.15,tint,.24*opacity);
    }
    if(eventKind==="purifier"&&done){
      const r=ev.clearRadius||11;
      fx.add(5,x,y+.09,z,r,r,mint,.28+.06*breath,0,t*.2,base);
    }
  }

  function update(state,dt,zone,inView,eyeX=sn,eyeZ=cs){
    world.visible=!!zone;
    if(!zone||disposed)return;
    fx.begin();
    for(const slot of landmarks)landmark(slot,state,dt,zone,inView,eyeX,eyeZ);
    for(const slot of eventSlots)eventLandmark(slot,state,dt,zone,inView,eyeX,eyeZ);
    // Keep arrival and pickup responses visible even in a field of unclaimed loot.
    pickupAndTravel(state);
    for(const slot of items.values())slot.found=false;
    for(const d of state.drops??[]){
      if(!d.kind||d.home!==zone||!(inView?inView(d.x,d.z):visible(state.player,d.x,d.z)))continue;
      let slot=items.get(d.id);
      if(!slot||slot.pickup||slot.x!==d.x||slot.z!==d.z||slot.kind!==d.kind){
        slot?.model?.removeFromParent();slot?.model?.material.dispose();
        slot={x:d.x,z:d.z,phase:d.x*1.83+d.z*.92,kind:d.kind,home:d.home,finish:dropFinish(d)};
        items.set(d.id,slot);
      }
      slot.found=true;dropped(d,slot,state);
    }
    for(const [id,slot] of items)if(!slot.found&&!take(slot,state,zone)){
      slot.model?.removeFromParent();slot.model?.material.dispose();items.delete(id);
    }
    fx.end();
  }

  function dispose(){
    disposed=true;world.removeFromParent();
    for(const slot of [...landmarks,...eventSlots,...items.values()])slot.model?.material.dispose();
    for(const m of models.values())release(m);
    models.clear();items.clear();fx.dispose();
  }
  // All of the fixed markers and loose drops share one small scan. Start
  // nearby camps in parallel with the character, then check the actual
  // camera footprint before revealing the scene, including saved arrivals.
  let pending;
  const ensure=opening=>pending??=prepare(opening).catch(e=>{
    pending=null;
    if(opening)throw e;
    console.warn("信标与战利品模型载入失败",e);
  });
  const points=landmarks.concat(eventSlots);
  const likely=origin&&points.some(({point:p})=>Math.hypot(p.x-origin.x,p.z-origin.z)<23);
  const delivery=globalThis.CoastDelivery;
  const ready=delivery?.catalog&&!likely?delivery.painted.then(()=>ensure(false)):ensure(!!likely);
  ready.catch(()=>{}); // A required failure is reported by opening(), below.
  function opening(state,zone,seen){
    const shown=p=>p.home===zone&&seen(p.x,p.z,3.5);
    if(points.some(slot=>shown(slot.point))||state.drops?.some(shown))return ensure(true);
  }
  return {update,ready,opening,dispose};

  // One instanced pass handles contact, ground markings and camera-facing
  // light. Depth testing keeps all light behind walls and the player.
  function makeLightBatch(){
    const limit=512,geo=new T.InstancedBufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
    geo.setIndex([0,1,2,0,2,3]);
    function stream(key,size=4){
      const a=new T.InstancedBufferAttribute(new Float32Array(limit*size),size);
      a.setUsage(T.DynamicDrawUsage);geo.setAttribute(key,a);return a;
    }
    const origin=stream("origin"),form=stream("form"),tone=stream("tone"),grade=stream("grade",2);
    const mat=new T.ShaderMaterial({
      transparent:true,depthTest:true,depthWrite:false,toneMapped:false,side:T.DoubleSide,forceSinglePass:true,
      blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      vertexShader:`
        attribute vec4 origin,form,tone;
        attribute vec2 grade;
        varying vec2 coord;
        varying vec4 paint;
        varying float typeId,phase;
        void main(){
          coord=position.xy;paint=vec4(tone.rgb,form.w);typeId=form.z;phase=tone.w;
          float c=cos(origin.w),s=sin(origin.w);
          vec2 offset=mat2(c,s,-s,c)*(position.xy*form.xy);
          vec4 mv=modelViewMatrix*vec4(origin.xyz,1.);
          if(typeId<1.5||typeId>4.5)mv+=modelViewMatrix*vec4(offset.x,dot(offset,grade),offset.y,0.);
          else mv.xy+=offset;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader:`
        varying vec2 coord;
        varying vec4 paint;
        varying float typeId,phase;
        float band(float x,float w){return 1.-smoothstep(w*.28,w,x);}
        void main(){
          vec2 q=abs(coord);float r=length(q),v=0.;
          if(typeId<.5){
            v=1.-smoothstep(.13,1.,r);
          }else if(typeId<1.5||typeId>4.5){
            float aa=max(.019,fwidth(r)),theta=atan(coord.y,coord.x);
            float arc=.54+.46*smoothstep(.21,.95,sin(4.*(theta+phase)));
            v=.47*band(abs(r-.81),aa+.018)+.42*band(abs(r-.81),.16);
            if(typeId<1.5){
              float tip=abs(sin(theta*4.));
              float star=band(tip*.48+abs(r-.81)*.78,.124);
              float cuts=smoothstep(.95,1.,cos(theta*32.))*band(abs(r-.73),.07);
              v=v*arc+.75*star+.46*cuts;
            }
          }else if(typeId<2.5){
            float t=coord.y*.5+.5;
            float a=abs(q.x)/(.36+.53*t);
            v=(.48*exp(-a*4.)+.62*exp(-a*22.))*(1.-smoothstep(.08,1.,t))*smoothstep(0.,.17,t);
          }else if(typeId<3.5){
            v=pow(max(0.,1.-r*r),3.);
          }else{
            v=(.54*exp(-4.*r*r)+exp(-q.x*q.y*46.))*(1.-smoothstep(.06,1.,r));
          }
          float a=clamp(v*paint.w,0.,1.);
          gl_FragColor=vec4(paint.rgb*a,a*(typeId<.5?1.:.29));
        }`
    });
    const mesh=new T.Mesh(geo,mat);
    mesh.name="信标与战利品 · 折光";mesh.frustumCulled=false;
    mesh.visible=false;mesh.renderOrder=3;world.add(mesh);
    let n=0;
    return {
      begin(){n=0;},
      add(type,x,y,z,w,h,color,opacity,roll=0,phase=0,base){
        if(n>=limit||opacity<=.008)return;
        origin.setXYZW(n,x,y,z,roll);
        if(base)grade.setXY(n,base.dx,base.dz);
        form.setXYZW(n,w,h,type,opacity);
        tone.setXYZW(n++,color[0],color[1],color[2],phase);
      },
      end(){
        geo.instanceCount=n;mesh.visible=n>0;
        if(n)for(const a of [origin,form,tone,grade]){
          a.clearUpdateRanges();a.addUpdateRange(0,n*a.itemSize);a.needsUpdate=true;
        }
      },
      dispose(){geo.dispose();mat.dispose();}
    };
  }
}
