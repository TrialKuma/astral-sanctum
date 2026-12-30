"use strict";

// Joint positions in the registered, metre-scale Pixal meshes. -X and
// +X deliberately share a bind pose, not a mirrored copy of the artwork.
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateNeighbors=factory();
})(function(){
  const {hypot,sin,cos,atan2,abs,min,max,PI,exp}=Math;
  const assets={
    "lu-groom":{bytes:1558648,faces:40100,sha:"3480d94ec1"},
    "lu-keeper":{bytes:4259072,faces:47418,sha:"abc1ea9032"},
    "lu-hostler":{bytes:3419692,faces:42263,sha:"4a2cb0c99b"},
    "lu-surveyor":{bytes:1973940,faces:49396,sha:"251a659b70"}
  };
  const profiles={
    // hips, knee, ankle, neck, shoulder, elbow, wrist, and the side of
    // the coat below the armhole. Positions are in the mesh's own space.
    "lu-groom":{
      hip:[.092,.928,-.015],knee:[.137,.493,-.02],boot:[.15,.101,-.029],neck:[0,1.519,-.042],
      arm:[.188,1.422,-.059],elbow:[.284,1.186,-.069],wrist:[.38,1,-.042],
      seam:.179,breakY:1.231,relax:.206
    },
    "lu-keeper":{
      hip:[.105,.838,.044],knee:[.128,.466,.047],boot:[.137,.103,.045],neck:[0,1.404,.064],
      arm:[.149,1.311,.078],elbow:[.254,1.069,.041],wrist:[.323,.92,.096],
      seam:.155,breakY:1.164,relax:.156
    },
    "lu-hostler":{
      hip:[.10,.854,.029],knee:[.127,.467,-.024],boot:[.155,.095,-.054],neck:[0,1.467,-.025],
      arm:[.151,1.391,-.042],elbow:[.28,1.135,-.01],wrist:[.381,.948,.127],
      seam:.156,breakY:1.232,relax:.295
    },
    "lu-surveyor":{
      hip:[.108,.896,-.02],knee:[.139,.488,-.044],boot:[.166,.106,-.079],neck:[0,1.503,-.044],
      arm:[.192,1.408,-.068],elbow:[.307,1.116,-.048],wrist:[.385,.902,.022],
      seam:.207,breakY:1.185,relax:.203
    }
  };
  const smooth=(a,b,x)=>{
    const u=min(1,max(0,(x-a)/(b-a)));
    return u*u*(3-2*u);
  };
  function rig(T,source,q,guide=false){
    const geo=source.geometry;
    const actor=new T.SkinnedMesh(geo,source.material);
    actor.castShadow=actor.receiveShadow=true;
    const bones=[];
    function joint(name,parent,at,side=1){
      const b=new T.Bone();
      b.name=name;
      const pos=b.userData.bind=[side*at[0],at[1],at[2]],origin=parent?.userData.bind||[0,0,0];
      b.position.set(pos[0]-origin[0],pos[1]-origin[1],pos[2]-origin[2]);
      (parent||actor).add(b);
      b.userData.index=bones.length;
      bones.push(b);
      return b;
    }
    const waist=joint("Hips",null,[0,q.hip[1],q.hip[2]]);
    const spine=joint("Spine",waist,[0,q.hip[1]+.155,q.hip[2]]);
    const head=joint("Head",spine,q.neck);
    const sides=[-1,1].map(sign=>{
      const prefix=sign<0?"Right":"Left";
      const arm=joint(prefix+"Arm",spine,q.arm,sign);
      const forearm=joint(prefix+"ForeArm",arm,q.elbow,sign);
      const hand=joint(prefix+"Hand",forearm,q.wrist,sign);
      const leg=joint(prefix+"Thigh",waist,q.hip,sign);
      const shin=joint(prefix+"Shin",leg,q.knee,sign);
      const boot=joint(prefix+"Foot",shin,q.boot,sign);
      return {sign,arm,forearm,hand,leg,shin,boot};
    });
    if(!geo.getAttribute("skinIndex")){
      const p=geo.getAttribute("position"),ix=new Uint16Array(p.count*4),wt=new Float32Array(p.count*4);
      // Attribute coordinates, rather than vertex IDs, give both copies
      // along every UV seam identical skin weights. Fingers and tools travel
      // with the correct joint even beside a wide cuff or belt pouch.
      for(let i=0;i<p.count;i++){
        const side=sides[+(p.getX(i)>0)],x=abs(p.getX(i)),y=p.getY(i);
        let j=i*4;
        const give=(bone,w)=>{if(w>0){ix[j]=bone.userData.index;wt[j++]=w;}};
        if(y>q.arm[1]-.035&&x<q.seam+.021){
          const h=smooth(q.neck[1]-.05,q.neck[1]+.07,y);
          give(spine,1-h);give(head,h);
          continue;
        }
        const cut=q.seam+max(0,q.breakY-y)*.296;
        const sleeve=smooth(q.arm[1]+.078,q.breakY,y);
        const join=smooth(cut-.089,cut+.048,x);
        const outside=smooth(cut-.014,cut+.014,x);
        // The long glove tips are below the usual cuff falloff. They are
        // separated from the belt in X, even where both share the same Y.
        const glove=guide&&x>.31&&y>q.wrist[1]-.25&&y<q.wrist[1]-.035;
        const arm=glove?1:(join+(outside-join)*sleeve)*smooth(q.arm[1]+.064,q.arm[1]-.044,y)*smooth(q.wrist[1]-.261,q.wrist[1]-.146,y);
        if(arm>0){
          const bend=smooth(q.elbow[1]+.075,q.elbow[1]-.065,y);
          const wrist=smooth(q.wrist[1]+.047,q.wrist[1]-.035,y);
          give(side.arm,arm*(1-bend));give(side.forearm,arm*(bend-wrist));give(side.hand,arm*wrist);
        }
        if(arm>=1)continue;
        const upper=smooth(q.hip[1]+.047,q.hip[1]+.31,y);
        const lower=smooth(q.hip[1]+.03,q.hip[1]-.21,y);
        const scale=1-arm;
        give(spine,scale*upper);give(waist,scale*(1-upper-lower));
        if(lower){
          const knee=smooth(q.knee[1]+.122,q.knee[1]-.121,y);
          const foot=smooth(q.boot[1]+.084,q.boot[1]-.028,y);
          give(side.leg,scale*(lower-knee));give(side.shin,scale*(knee-foot));give(side.boot,scale*foot);
        }
      }
      geo.setAttribute("skinIndex",new T.Uint16BufferAttribute(ix,4));
      geo.setAttribute("skinWeight",new T.Float32BufferAttribute(wt,4));
    }
    actor.bind(new T.Skeleton(bones));
    if(!geo.boundingSphere)geo.computeBoundingSphere();
    actor.boundingSphere=geo.boundingSphere.clone();
    actor.boundingSphere.radius+=.38;
    return {actor,waist,head,spine,sides,q};
  }
  function animate(r,t,motion,greeting,look,stride){
    const {waist,spine,head,sides,q}=r;
    const breathing=sin(t*2.7),sway=sin(t*1.19),step=cos(stride)*motion;
    const rise=motion*(.026*abs(sin(stride))-.019);
    waist.position.y=q.hip[1]+rise;
    waist.position.x=-.019*step;
    spine.rotation.set(.01+.014*breathing+.048*motion,.11*step+.21*look,.017*sway-.02*step);
    head.rotation.set(.017*sway+.064*sin(t*6.6)*greeting-.042*motion,.79*look+.05*sin(t*.88),-.02*breathing);
    for(const {sign,arm,forearm,hand,leg,shin,boot} of sides){
      const wave=sign<0?greeting:0;
      const off=sign<0?0:PI,phase=stride+off;
      const swing=cos(phase)*motion;
      const lift=max(0,-sin(phase))*motion;
      leg.rotation.x=-.327*swing-.26*lift;
      shin.rotation.x=.574*lift;
      boot.rotation.x=.304*swing-.36*lift;
      const writing=q===profiles["lu-surveyor"]&&sign>0;
      arm.rotation.set(.213*swing+.017*sway-.036-.44*wave,sign*(.11+.11*wave),
        sign*(.014*breathing-q.relax+.47*wave), "ZXY");
      forearm.rotation.set(-.124-.075*(motion-swing)-(writing?.55:0)-1.45*wave,
        sign*(writing?-.7:-.135),-sign*(.044+(writing?.31:0)-.095*wave),"YXZ");
      hand.rotation.set(.09+.05*breathing,-.058*sign-.14*wave,sign*(.042+.26*wave*sin(8.8*t)));
    }
  }
  // Solve the two street guides against the surveyed lane. The game owns
  // the root transform, including yielding to the player and turning back.
  function guideGait(T,{actor,waist,spine,head,sides,q}){
    const feet=sides.map(({sign,leg,shin,boot})=>{
      const upper=shin.position.clone(),lower=boot.position.clone();
      const a=upper.length(),b=lower.length();
      // Find the lower envelope of the original soles, including the heel
      // and the toe. Sample only these contacts when crossing paving seams.
      const points=[],p=actor.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        if(p.getX(i)*sign>0&&p.getY(i)<.04)points.push([p.getX(i)-sign*q.boot[0],p.getY(i)-q.boot[1],p.getZ(i)-q.boot[2]]);
      }
      const sole=[];
      for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
        let best=-Infinity,tip;
        for(const p of points){
          const y=.2*(i*p[0]+j*p[2])-p[1];
          if(y>best){best=y;tip=p}
        }
        if(tip&&!sole.includes(tip))sole.push(tip);
      }
      if(!sole.length)sole.push([0,-q.boot[1],0]);
      return {sign,leg,shin,boot,a,b,sole,upper:upper.normalize(),lower:lower.normalize(),end:new T.Vector3()};
    });
    const knee=new T.Vector3(),axis=new T.Vector3(),joint=new T.Quaternion();
    let x,z,pelvis,phase=0,forward=0,side=0,turning=0,gaze=0;
    const ground=(u,v)=>SunWalk.terrain.sample(u,v,false)?.y??actor.position.y;
    return (pt,t,dt,first,turn,look,wave)=>{
      const c=cos(actor.rotation.y),s=sin(actor.rotation.y);
      if(first){
        x=pt.x;z=pt.z;phase=(pt.stride||0)*.53/(PI*.94);
        forward=pt.motion;side=turning=gaze=0;turn=0;
      }else if(dt<=0)return;
      const dx=pt.x-x,dz=pt.z-z,d=hypot(dx,dz),blend=1-exp(-dt*12);
      x=pt.x;z=pt.z;
      if(!first){
        const rate=max(.78*dt,d);
        forward+=(min(1,max(-1,(dx*s+dz*c)/rate))-forward)*blend;
        side+=((dx*c-dz*s)/rate-side)*blend;
        turning+=(min(1,abs(turn)/(3.2*dt))-turning)*blend;
        phase=(phase+min(1.95*dt,(d+abs(turn)*.24)/.94))%1;
      }
      gaze+=(max(-.75,min(.75,look))-gaze)*blend;
      const moving=min(1,hypot(forward,side)+turning),beat=cos(2*PI*phase);
      // Use shorter steps while turning back from a sideways yield.
      const reach=forward*(1-.58*turning),step=beat*reach,shift=-sin(2*PI*phase)*.018*moving;
      let height=q.hip[1]-.005-(.006+.034*beat*beat)*moving;
      if(!first)height=max(pelvis-.55*dt,min(pelvis+.55*dt,actor.position.y+height))-actor.position.y;
      for(const foot of feet){
        const {a,b,sign,end,sole}=foot;
        const u=(phase+(sign>0?.5:0))%1,v=max(0,2*u-1);
        // Linear stance cancels root travel. The return starts and ends
        // at the same velocity, with a toe roll and a soft heel strike.
        const arc=1-4*u+4*v*v*(3-2*v),lift=sin(PI*v)**2;
        const roll=reach*(.26*smooth(.37,.59,u)*smooth(.79,.62,u)
          -.125*(smooth(.84,.98,u)+smooth(.13,0,u)));
        const lateral=.114*sign+.085*arc*side;
        const ahead=q.boot[2]+.235*arc*reach+q.boot[1]*sin(roll);
        const X=x+lateral*c+ahead*s,Z=z-lateral*s+ahead*c;
        const heel=ground(X-.045*s,Z-.045*c),toe=ground(X+.225*s,Z+.225*c);
        // The water carrier's path crosses a bank. Fit the support plane
        // across the boot as well as along it, then seat the actual sole.
        const right=ground(X+.055*c,Z-.055*s),left=ground(X-.055*c,Z+.055*s);
        const across=max(-.6,min(.6,(right-left)/.11)),grade=max(-.45,min(.45,(toe-heel)/.27));
        const level=atan2(grade,1),tilt=max(-.2,min(.2,atan2(across,1)));
        foot.grade=first?level:foot.grade+(level-foot.grade)*blend;
        foot.tilt=first?tilt:foot.tilt+(tilt-foot.tilt)*blend;
        foot.angle=roll-foot.grade;
        const sr=sin(foot.angle),cr=cos(foot.angle),st=sin(foot.tilt),ct=cos(foot.tilt);
        let ankle=-Infinity;
        for(const p of sole){
          const h=p[1]*cr-p[2]*sr,u=p[0]*ct-h*st,v=p[1]*sr+p[2]*cr;
          ankle=max(ankle,ground(X+u*c+v*s,Z-u*s+v*c)-p[0]*st-h*ct);
        }
        // Ease the swing over a raised course without sinking into it.
        const rise=.074*lift*moving*(1-.42*turning),target=ankle+rise;
        const eased=first?target:max(foot.y-.79*dt,min(foot.y+.79*dt,target));
        foot.y=max(ankle,min(target+.006+.55*rise,eased));
        end.set(lateral-sign*q.hip[0]-shift,foot.y-actor.position.y,ahead-q.hip[2]);
        const limit=end.y+Math.sqrt(max(0,(a+b-.003)**2-end.x**2-end.z**2));
        height=min(height,limit)-max(0,.022-abs(height-limit))**2/.088;
      }
      pelvis=height+actor.position.y;
      waist.position.set(shift,height,q.hip[2]);
      // The measured thigh and shin lengths stay constant. Choose the
      // forward-facing intersection of their two reach spheres as the knee.
      for(const {sign,leg,shin,boot,a,b,upper,lower,end,angle,tilt} of feet){
        end.y-=height;
        const length=end.length(),along=(a*a-b*b+length*length)/(2*length);
        axis.copy(end).normalize();
        knee.set(.07*sign,0,1);
        knee.addScaledVector(axis,-knee.dot(axis)).setLength(Math.sqrt(max(0,a*a-along*along))).addScaledVector(axis,along);
        joint.setFromUnitVectors(lower,end.sub(knee).normalize());
        leg.quaternion.setFromUnitVectors(upper,knee.normalize());
        shin.quaternion.copy(leg.quaternion).invert().multiply(joint);
        boot.rotation.set(angle,0,tilt,"ZXY");
        boot.quaternion.premultiply(joint.invert());
      }
      const breathe=sin(t*2.7),nod=wave*(1-moving);
      spine.rotation.set(.012+.008*breathe+.042*abs(forward),-.072*step+.16*gaze,-.55*shift);
      head.rotation.set(.009*breathe+.052*nod*sin(t*5)-.033*abs(forward),.8*gaze+.024*sin(t*.88),-.012*breathe);
      for(const {sign,arm,forearm,hand} of sides){
        const swing=-sign*step,hello=sign<0?nod:0;
        arm.rotation.set(.26*swing+.012*breathe-.22*hello,sign*.075,sign*(-q.relax+.045+.14*hello),"ZXY");
        forearm.rotation.set(-.19-.082*(moving-swing)-.83*hello,-sign*.13,-sign*.039,"YXZ");
        hand.rotation.set(.074+.025*breathe,-.055*sign,sign*(.035+.08*hello*sin(7*t)));
      }
    };
  }
  // Reuse UVs and rigs on separate streets. Dye the dyed cloth only,
  // keeping the colours of bare skin, leather, hair and brass intact.
  function dye(mat,tint,q){
    const fabric=mat.clone();
    fabric.customProgramCacheKey=()=>"LusgateCloth/"+tint+"/"+q.neck[1];
    fabric.onBeforeCompile=shader=>{
      // Only dye the shirt panel within the bind-pose collar and cuffs.
      // Skin, braids and belts can share the warm umber of the original cloth.
      const vary="varying float localCloth;\n";
      shader.vertexShader=vary+shader.vertexShader.replace("#include <begin_vertex>",`#include <begin_vertex>
        float panel=1.-smoothstep(.185,.235,abs(position.x));
        float within=1.-smoothstep(${q.neck[1]-.084},${q.neck[1]-.016},position.y);
        localCloth=within*mix(smoothstep(${q.elbow[1]},${q.elbow[1]+.07},position.y),
          smoothstep(${q.hip[1]+.026},${q.hip[1]+.11},position.y),panel);`);
      shader.fragmentShader=vary+shader.fragmentShader.replace("#include <map_fragment>",`#include <map_fragment>
        vec3 base=diffuseColor.rgb;
        float blue=smoothstep(.008,.048,base.b-max(base.r,base.g*.8));
        float rust=smoothstep(.03,.122,base.r-base.b*3.)*(1.-smoothstep(.32,.55,base.g));
        float ink=${tint===1?"rust":"blue"};
        diffuseColor.rgb=mix(base,vec3(${["1.47,1.13,.74",".41,.83,.76","1.57,.66,.58",".49,1.19,1.58"][tint]})*dot(base,vec3(.28,.54,.18)),ink*.86*localCloth);`);
    };
    return fabric;
  }
  function populate(T,scene,glbs,region,low){
    const people=[];
    let guideSkin;
    function add(n,index){
      const template=glbs[n.mesh].scene.getObjectByProperty("isMesh",true);
      const guide=n.route&&n.mesh==="lu-groom";
      // The two guides share their own skin. Keep the resident's original
      // binding and share all authored buffers, including the UV seams.
      if(guide&&!guideSkin){
        const geo=template.geometry,skin=new T.BufferGeometry();
        skin.setIndex(geo.index);
        for(const [name,attr] of Object.entries(geo.attributes)){
          if(name!=="skinWeight"&&name!=="skinIndex")skin.setAttribute(name,attr);
        }
        guideSkin={geometry:skin,material:template.material};
      }
      const body=rig(T,guide?guideSkin:template,profiles[n.mesh],!!guide),obj=body.actor;
      if(n.dye!=null)obj.material=dye(template.material,n.dye,profiles[n.mesh]);
      obj.name=n.name;obj.visible=false;
      obj.rotation.y=n.yaw??0;
      obj.scale.setScalar(n.height||1);
      scene.add(obj);
      people.push({n,body,phase:index*2.73,last:-1,first:-90,near:false,walking:!!n.route,
        gait:guide?guideGait(T,body):null});
    }
    region.npcs.filter(n=>n.resident).forEach(add);
    LusgateTour.walkers.forEach((n,i)=>add(n,i+4));
    return (w,time,dt)=>{
      for(const it of people){
        const {n,body,walking,gait:guide}=it,root=body.actor;
        const pt=walking?w?.walkers[n.index]:n;
        if(!w||!pt||w.home){root.visible=false;continue;}
        const {x,z}=pt,dx=w.p.x-x,dz=w.p.z-z,d=hypot(dx,dz);
        if(d>(low?34:54)){root.visible=false;continue;}
        const y=SunWalk.terrain.sample(x,z,false).y;
        root.position.set(x,guide?y:y-.014,z);
        const nearby=d<(walking?3.35:5.35)&&abs(w.p.y-y)<2.2&&
          (!walking||SunWalk.terrain.clear(x,z,w.p.x,w.p.z)),look=nearby?atan2(dx,dz):pt.yaw;
        // Let a walking guide look across the street without walking
        // backwards. The feet turn towards the player as the guide stops.
        const bearing=guide&&nearby?pt.yaw+smooth(.66,.05,pt.motion)*atan2(sin(look-pt.yaw),cos(look-pt.yaw)):look;
        const t=atan2(sin(bearing-root.rotation.y),cos(bearing-root.rotation.y));
        const first=!root.visible||it.last<0||time<it.last;
        let turn=(first?1:1-exp(-min(.096,dt)*4.65))*t;
        if(guide&&!first)turn=max(-3.45*dt,min(3.45*dt,turn));
        root.rotation.y+=turn;
        root.visible=true;
        if(nearby&&(!it.near||first)&&time-it.first>6)it.first=time;
        it.last=time;it.near=nearby;
        const life=time-it.first;
        const wave=smooth(0,.52,life)*smooth(2.38,1.71,life);
        if(guide){
          const angle=look-root.rotation.y;
          guide(pt,time+it.phase,dt,first,turn,nearby?atan2(sin(angle),cos(angle)):0,wave);
          continue;
        }
        const shifting=walking&&pt.shifting>.07;
        const gait=shifting?pt.shifting*.58:walking?pt.motion:0;
        animate(body,time+it.phase,gait,wave,nearby?max(-.6,min(.6,t-turn)):0,shifting?pt.step*6.48:pt.stride||0);
      }
    };
  }
  return {assets,populate,rig,animate,profiles};
});
