"use strict";

// The regional creature and merchant skins, inverse bind matrices and normalized joint weights
// are stored in the local GLBs. Share the baked surfaces between spawns but
// clone the joint hierarchy so neighbouring schools never share a pose.
((r)=>{
  const {max,min,sin,cos,exp,PI}=Math;
  const blend=(a,b,t)=>a+(b-a)*t;
  function smooth(a,b,t){const x=max(0,min(1,(t-a)/(b-a)));return x*x*(3-2*x);}
  const poses=new WeakMap(),templates=new Map();
  r.prepare=async function(T,detail){
    const tier=detail==="full"?"full":"light",key="NorthEbisdo"+(tier==="full"?"Full":"Light")+"GLB";
    const data=await grandeAsset("north-ebisdo/"+tier,key);
    const bytes=CoastPlatform.browser.assets.base64(data);
    const source=await new CoastGLTFLoader().parseAsync(bytes.buffer,"");
    for(const o of source.scene.children){
      o.traverse(q=>{
        if(!q.isMesh)return;
        q.material.map.anisotropy=tier==="full"?4:2;
        q.castShadow=q.receiveShadow=true;
      });
      templates.set(o.name,o);
    }
    // Extra terrain maps live in the same self-contained texture archive so
    // file:// launches need no fetch or cross-origin image exceptions.
    r.tileTextures={};
    await Promise.all(source.parser.json.textures.map(async (record,index)=>{
      if(!record.name)return;
      const map=await source.parser.getDependency("texture",index);
      map.colorSpace=T.SRGBColorSpace;
      map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
      map.anisotropy=tier==="full"?4:2;
      r.tileTextures[record.name]=map;
    }));
    globalThis.CoastDelivery?.refine(source,Object.values(r.tileTextures));
    r.templates=templates;
  };
  // One private surface per scan and detail level. The market jelly lamps
  // share the original template, so only combatants enter this branch.
  const fieldSkins=new WeakMap();
  function fieldSkin(source,fork){
    if(fieldSkins.has(source))return fieldSkins.get(source);
    const geometry=source.clone();
    const {position:p,normal:n}=geometry.attributes;
    function offset(x,y){
      if(fork){
        // Fixed palm, heel, and all three points. Taper the socket below the
        // crossbar, then bow each outer tine away from the central spine.
        const d=x-.824,r=Math.abs(d);
        const neck=-.32*d*smooth(.112,.05,r)*smooth(1.5,1.69,y)*smooth(1.91,1.74,y);
        const bow=.084*Math.sign(d)*smooth(.043,.112,r)*smooth(1.709,1.879,y)*smooth(2.08,1.975,y);
        const head=.45*d*smooth(.087,.042,r)*smooth(1.898,2.015,y)*smooth(2.08,2.044,y);
        return neck+bow+head;
      }
      // Pin the six ends and the bell skirt. Separate the outer loops from
      // the neighbouring curls without inflating the entire tentacle bundle.
      const arc=smooth(.265,.635,y)*smooth(1.105,.795,y);
      return Math.sign(x)*.224*smooth(.465,.816,Math.abs(x))*arc;
    }
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i);
      if(fork?(x<.59||y<=1.5||y>=2.08):(y<=.265||y>=1.105))continue;
      const delta=offset(x,y);
      if(!delta)continue;
      p.setX(i,x+delta);
      // Inverse-transpose of (x+offset(x,y),y,z) preserves the baked smooth
      // normals across UV seams that would split under computeVertexNormals.
      const h=.0001;
      const dx=(offset(x+h,y)-offset(x-h,y))/(2*h);
      const dy=(offset(x,y+h)-offset(x,y-h))/(2*h);
      const nx=n.getX(i)/(1+dx),ny=n.getY(i)-dy*nx,nz=n.getZ(i);
      const length=Math.hypot(nx,ny,nz)||1;
      n.setXYZ(i,nx/length,ny/length,nz/length);
    }
    p.needsUpdate=n.needsUpdate=true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    fieldSkins.set(source,geometry);
    return geometry;
  }

  r.spawn=function(T,site){
    const original=templates.get(site.skin),root=new T.Group(),scene=original.clone(true);
    const paint=[],bones={};
    root.name=site.name;root.add(scene);
    let skin;
    scene.traverse(q=>{
      if(q.isBone)bones[q.name.slice(site.skin.length+1)]=q;
      if(q.isSkinnedMesh)skin=q;
      if(!q.isMesh)return;
      const m=q.material=q.material.clone();
      m.emissiveMap=m.map;
      m.emissive.setRGB(.073,.104,.12);
      paint.push(m);
    });
    if(skin){
      const bind=original.getObjectByName(site.skin+"_mesh");
      const chain=bind.skeleton.bones.map(b=>scene.getObjectByName(b.name));
      skin.bind(new T.Skeleton(chain,bind.skeleton.boneInverses.map(m=>m.clone())),bind.bindMatrix);
      if(site.regionSite&&site.id&&(site.skin==="hunter"||site.skin==="jelly"))
        skin.geometry=fieldSkin(bind.geometry,site.skin==="hunter");
      // The CPU view radius already includes wingspan and attack reach.
      skin.frustumCulled=false;
    }
    poses.set(root,{scene,paint,bones,last:-1,yaw:.24+sin(site.phase)*.2,run:0,dist:0,stun:0});
    return root;
  };

  // Locals use the same inverse-bind pipeline as the travelling schools.
  r.visitor=function(T,npc){
    const skin=npc.id.slice(3),o=r.spawn(T,{name:npc.name,skin,phase:0});
    const {bones:b,paint}=poses.get(o),fish=skin==="broker";
    for(const mat of paint)mat.emissive.setRGB(.23,.28,.3);
    return {o,animate(t,lift,pass,nod,look){
      const float=sin(t*3.1),kick=lift*sin(t*4.41),breath=sin(t*2.41+.6);
      const reach=pass*(fish?1:.54);
      b.hip.rotation.set(lift*.21,.075*kick,.058*kick);
      b.body.rotation.set(.068*reach+.021*breath+.045*nod,.116*reach+.063*float,.037*reach);
      b.head.rotation.set(.105*nod+.03*breath+.088*reach,-.23*reach+.34*look-.068*float,.056*breath);
      b.larm.rotation.set(.232*reach-.052*breath,-.32*reach,-.22*reach-.053*float);
      b.lelbow.rotation.set(.171*reach,-.14*reach,-.092*reach+.087*breath);
      b.lhand.rotation.set(-.129*reach+.106*nod,.094*breath,.193*float);
      b.rarm.rotation.set(-.147*reach-.05*float,.047*breath,-.071*lift);
      b.relbow.rotation.set(-.147*nod,.059*breath,-.087*lift);
      b.rhand.rotation.y=.072*breath;
      for(const [h,d] of [["l",-1],["r",1]]){
        if(fish)b[h+"fin"].rotation.set(.072*breath,d*.159*float,d*.124*breath);
        b[h+"thigh"].rotation.set(-.137*lift+d*.218*kick,d*.041*kick,0);
        b[h+"knee"].rotation.x=.175*lift+.148*max(0,-d*kick);
        b[h+"foot"].rotation.x=.095*lift-.128*d*kick;
      }
    }};
  };

  function hunter(b,t,a,run,step,stun,hit){
    const breath=sin(t*2.78),walk=sin(step)*run;
    const wind=smooth(0,.72,a)*smooth(1.03,.77,a);
    const lunge=smooth(.76,1.04,a)*smooth(1.76,1.16,a);
    b.hip.rotation.set(.035*run+.09*lunge,-.087*walk,.041*walk);
    b.body.rotation.set(-.044*wind+.19*lunge+.38*stun-.13*hit,
      .24*wind-.21*lunge+.057*breath,.077*wind-.04*walk);
    b.head.rotation.set(-.08*run-.2*lunge+.31*stun+.09*hit,.08*sin(t*1.67),.057*breath);
    b.larm.rotation.set(.33*walk+.12*wind-.3*lunge,.2*lunge,.34-.038*breath-.32*wind+.2*stun);
    b.lelbow.rotation.set(-.18-.31*wind,-.12*lunge,.08*breath);
    b.lhand.rotation.z=.05*sin(3.3*t);
    b.rarm.rotation.set(-.23*walk+.071*wind+.33*lunge,.49*wind-.47*lunge,-.22-.22*wind+.27*lunge-.21*stun);
    b.relbow.rotation.set(-.11+.135*wind+.4*lunge,-.09+.04*lunge,.08+.045*breath);
    // The fork is a rigid extension of the hand. Tip rotation follows the
    // elbow through wind-up and recovery instead of bending the shaft.
    b.rhand.rotation.set(.265+.36*wind+.329*lunge+.25*stun,.065*breath+.164*lunge,.16-.14*wind,"YXZ");
    for(const [h,d] of [["l",-1],["r",1]]){
      b[h+"thigh"].rotation.x=.39*d*walk-.075*run-.13*stun+d*.13*lunge;
      b[h+"knee"].rotation.x=.39*run*max(0,d*cos(step))+.21*stun;
      b[h+"foot"].rotation.x=-.18*d*walk-.04*stun;
    }
  }
  function ray(b,t,a,run,stun,hit,pulse){
    const rise=smooth(0,.83,a)*smooth(1.25,.92,a);
    const strike=smooth(.86,1.1,a)*smooth(1.76,1.14,a);
    const phase=t*2.46;
    b.hip.rotation.set(.046*cos(phase)-rise*.19+strike*.26+stun*.12-.052*hit,.038*sin(t*1.76),.051*sin(phase*.6));
    b.head.rotation.set(-.085*sin(phase)-.18*rise+.28*strike-.18*hit+.19*stun,.1*sin(t*1.46),.061*hit);
    b.tail.rotation.set(.18*cos(phase-1.36),.26*sin(phase-1.11),.096*cos(phase-.78));
    b.fin.rotation.set(.15*cos(phase-2.25),.24*sin(phase-2.2),.16*sin(phase-1));
    for(const [h,d] of [["l",-1],["r",1]]){
      const wave=phase+.11*d,reach=.76+.21*run;
      b[h+"wing"].rotation.set(-.046*run,.029*d,
        d*((.18*sin(wave)*reach+.42*rise-.27*strike-.068*pulse)*(1-stun)-.15*stun));
      b[h+"mid"].rotation.set(.064*cos(wave),.13*d*rise,
        d*((.21*sin(wave-.85)+.14*rise-.15*strike)*(1-stun)-.11*stun));
      b[h+"tip"].rotation.set(.086*cos(wave-1),.06*d*cos(wave),
        d*(.25*sin(wave-1.67)+.13*rise-.14*strike-.14*hit)*(1-.77*stun));
    }
  }
  r.lightJelly=function(T,phase){
    const o=r.spawn(T,{name:"栈市水母灯",skin:"jelly",phase});
    const {bones,paint}=poses.get(o);
    for(const m of paint){
      m.transparent=true;m.depthWrite=false;m.opacity=.86;
      m.color.set("#6ee9ed");m.roughness=.19;
    }
    o.traverse(q=>{if(q.isMesh){q.castShadow=false;q.renderOrder=3;}});
    return {o,pulse(t){
      const a=t+phase,glow=.81+.19*sin(3.06*a);
      jelly(bones,a,0,0,0,0,0);
      for(const m of paint)m.emissive.setRGB(.24*glow,2.28*glow,2.53*glow);
    }};
  };
  function jelly(b,t,a,run,stun,hit,pulse){
    const wind=smooth(0,.83,a)*smooth(1.13,.92,a);
    const phase=t*3.38,beat=sin(phase),compress=.032*beat+.066*wind-.064*pulse;
    b.hip.rotation.set(.062*beat-.17*run+.12*stun,.096*cos(.52*phase),.082*sin(t*2)-.14*hit);
    b.bell.scale.set(1+compress,1-.92*compress,1+compress);
    b.bell.rotation.x=.061*beat+.18*hit-.13*wind;
    for(let i=0;i<6;i++){
      const side=i<3?-1:1,f=phase+i*.48;
      b["strand"+i].rotation.set(.13*cos(f)+.18*run,.082*sin(f-.35),side*(.084*sin(f-.64)-.21*wind+.16*pulse-.063*stun));
      b["curl"+i].rotation.set(.2*cos(f-1.49),.076*sin(f),side*(.15*sin(f-1.95)-.13*wind+.11*hit));
    }
  }
  function shell(b,t,a,run,step,stun,hit){
    const wind=smooth(.04,.82,a)*smooth(1.06,.8,a),snap=smooth(.82,1.06,a)*smooth(1.85,1.08,a);
    b.hip.rotation.set(-.1*wind+.12*snap+.06*hit,.053*sin(step)*run,.044*cos(step)*run);
    b.shell.rotation.set(-.07*wind+.063*snap-.12*hit,.035*cos(2.09*t),.037*sin(t*2.7)+.043*stun);
    for(const [h,d] of [["l",-1],["r",1]]){
      const phase=step+d*PI*.5;
      b[h+"leg"].rotation.x=.33*run*cos(phase);
      b[h+"foot"].rotation.x=-.31*run*cos(phase);
      b[h+"arm"].rotation.set(-.19*wind+.13*snap,d*(.15*wind-.21*snap),
        d*(.061*sin(t*3.7+d)+.38*wind-.125*stun-.13*snap));
      b[h+"claw"].rotation.set(-.09*wind+.14*snap,d*(.07-.2*snap),
        d*(.082*sin(t*4+d)+.2*wind-.1*hit));
    }
  }
  r.updateMob=function(o,m,t,y){
    const v=poses.get(o),b=v.bones,s=m.site,size=s.size,skin=s.skin;
    const fresh=v.last<0||t<v.last||t-v.last>.28,dt=fresh?0:t-v.last;
    const action=m.action,age=action?t-action.at:10,length=action?.duration||.3;
    const phase=t+s.phase,down=m.dead||m.broken>0;
    const strike=down?0:m.dash?1.09:age<=length?max(0,age/length):1+(age-length)/.42;
    const pulse=exp(-max(0,t-(m.neBurst??-10))*8);
    const desired=m.aggressive||m.returning?m.dir:.24+.21*sin(s.phase);
    if(fresh)v.yaw=desired;
    else v.yaw+=Math.atan2(sin(desired-v.yaw),cos(desired-v.yaw))*(1-exp(-dt*15));
    v.run=blend(v.run,!down&&m.anim>v.dist+.001?1:0,fresh?1:1-exp(-dt*12));
    v.stun=blend(v.stun,down?1:0,fresh?1:1-exp(-dt*9));
    v.last=t;v.dist=m.anim;
    const cue=m.reaction,elapsed=cue?t-cue.at:1,blink=max(0,(m.flash||0)/.16);
    const strength=cue?min(1.4,cue.weight)*(s.isBoss?.58:1):0;
    const hit=elapsed>=0&&elapsed<.38?sin(12.5*elapsed+.44)*exp(-elapsed*8.2)*strength:0;
    const fall=m.dead?smooth(0,.38,t-m.fall):0,roll=(cue?.side||1)*hit;
    let rise=0;
    if(skin==="ray"){
      ray(b,phase,strike,v.run,v.stun,hit,pulse);
      rise=(.68+.106*sin(phase*2.46))*(1-v.stun)+.116;
    }else if(skin==="jelly"){
      jelly(b,phase,strike,v.run,v.stun,hit,pulse);
      rise=(.58+.14*cos(phase*3.38))*(1-v.stun)+.064;
    }else if(skin==="hunter"){
      hunter(b,phase,strike,v.run,m.anim*3.62,v.stun,hit);
      rise=.016*v.run*(1+cos(m.anim*7.24))-.038*v.stun;
    }else if(skin==="shell"){
      shell(b,phase,strike,v.run,m.anim*4.2,v.stun,hit);
      rise=.018*sin(phase*2.7)+.021*v.run;
    }
    const bounce=s.resource?.05:.135;
    o.position.set(m.x+(cue?.ux||0)*bounce*hit,y+.014+size*(rise+.045*max(hit,0)),m.z+(cue?.uz||0)*bounce*hit);
    o.rotation.set(-.074*hit,v.yaw,(s.resource?.13:.072)*roll+.49*fall,"YXZ");
    o.scale.setScalar(size*max(.001,1-fall));
    const charged=m.warn?smooth(.92,0,m.windup/m.warn.duration):pulse;
    for(const mat of v.paint){
      const glimmer=skin==="nacre"?.22+.087*sin(phase*3):skin==="jelly"?.13:0;
      mat.emissive.setRGB(.088+blink*.83+charged*.47+v.stun*.16,
        .125+glimmer+blink*.26+charged*.21+v.stun*.05,.142+glimmer+blink*.18+charged*.32);
    }
  };
})(globalThis.GrandeRegion);
