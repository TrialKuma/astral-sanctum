"use strict";

// Skeletons, inverse binds, compact joint weights and texture coordinates are
// baked into the GLBs. Share only immutable surfaces between independent rigs.
((r)=>{
  const {sin,cos,PI,min,max,abs,hypot,atan2,exp,floor}=Math,tau=PI*2;
  const clamp=(x,a=0,b=1)=>min(b,max(a,x));
  const mix=(a,b,q)=>a+(b-a)*q;
  const smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a));return v*v*(3-2*v);};
  const angle=x=>atan2(sin(x),cos(x));
  const cap=name=>name[0].toUpperCase()+name.slice(1);
  const packed=new Map(),actors=new WeakMap();
  r.readScans=async function(group,detail,decode){
    const tier=detail==="full"?"full":"light",name=group+"-"+tier;
    if(!packed.has(name))packed.set(name,(async()=>{
      const field=tier==="light"?"-field":"";
      const id=group==="haart"?"haart"+field:group==="regalia"?"haart-grips"+field:"plorant/"+name;
      const src=await grandeAsset(id,"Plorant"+cap(group)+cap(tier)+"GLB");
      const bytes=decode?decode(src):Uint8Array.fromBase64?Uint8Array.fromBase64(src):Uint8Array.from(atob(src),s=>s.charCodeAt(0));
      const glb=await new CoastGLTFLoader().parseAsync(bytes.buffer,""),art=new Map();
      for(const item of [...glb.scene.children]){
        item.removeFromParent();
        item.traverse(mesh=>{
          if(!mesh.isMesh)return;
          mesh.castShadow=mesh.receiveShadow=true;
          for(const mat of [].concat(mesh.material)){
            if(mat.map)mat.map.anisotropy=tier==="full"?4:2;
          }
        });
        art.set(item.name,item);
      }
      return art;
    })().catch(err=>{packed.delete(name);throw err;}));
    return packed.get(name);
  };
  function makeRig(T,model,tint=0xffffff){
    const root=model.clone(true),bones={},paint=[],skin=[],skeletons=new Map();
    let body;
    root.traverse(n=>{
      if(n.isBone||/^H_Finger[LR][1-5]$/.test(n.name))bones[n.name.slice(2)]=n;
      if(!n.isMesh)return;
      const finish=mat=>{
        const copy=mat.clone();
        copy.color.multiply(new T.Color(tint)).multiplyScalar(1.19);
        if(copy.map){
          copy.emissiveMap=copy.map;
          copy.emissive.setRGB(.095,.085,.132);
        }
        paint.push(copy);
        return copy;
      };
      n.material=Array.isArray(n.material)?n.material.map(finish):finish(n.material);
      n.frustumCulled=false;
      if(n.isSkinnedMesh)skin.push(n);
    });
    for(const part of skin){
      const before=part.skeleton;
      if(!skeletons.has(before)){
        const ordered=before.bones.map(j=>bones[j.name.slice(2)]);
        skeletons.set(before,new T.Skeleton(ordered,before.boneInverses));
      }
      part.bind(skeletons.get(before),part.bindMatrix);
      body=part;
    }
    return {root,bones,paint,body};
  }

  // Lift a leaf from the scanned page surface, keeping its painted eye and
  // orbital atlas. Rotate around the actual spine with a travelling curl.
  function leaves(T,book){
    const g=book.geometry,index=g.index;
    const {position:point,normal:n,uv}=g.attributes;
    // Clip the real page triangles, preserving their UV chart and the curvature
    // at the gutter. Decorative metal corners and the cover stay on the book.
    const source=i=>[point.getX(i),point.getY(i),point.getZ(i),n.getX(i),n.getY(i),n.getZ(i),uv.getX(i),uv.getY(i)];
    function clip(poly,d,k,sign){
      const cut=[];
      if(!poly.length)return cut;
      let a=poly.at(-1),inside=(a[d]-k)*sign>=0;
      for(const b of poly){
        const hit=(b[d]-k)*sign>=0;
        if(hit!==inside){
          const w=(k-a[d])/(b[d]-a[d]);
          cut.push(a.map((x,j)=>mix(x,b[j],w)));
        }
        if(hit)cut.push(b);
        a=b;inside=hit;
      }
      return cut;
    }
    const slots=new Map(),base=[],normals=[],chart=[],faces=[];
    const vertex=v=>{
      if(slots.has(v))return slots.get(v);
      const k=base.length/3;
      slots.set(v,k);
      base.push(v[0],v[1],v[2]);normals.push(v[3],v[4],v[5]);chart.push(v[6],v[7]);
      return k;
    };
    const row=[];
    function get(i){return row[i]??=source(i);}
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
      if(max(point.getX(a),point.getX(b),point.getX(c))<.092)continue;
      if(n.getY(a)+n.getY(b)+n.getY(c)<.3||point.getY(a)+point.getY(b)+point.getY(c)<-.35)continue;
      const front=clip(clip([get(a),get(b),get(c)],0,.092,1),0,.854,-1);
      const poly=clip(clip(front,2,-.775,1),2,.775,-1);
      if(poly.length<3)continue;
      const first=vertex(poly[0]);
      for(let k=2;k<poly.length;k++)faces.push(first,vertex(poly[k-1]),vertex(poly[k]));
    }
    const geo=new T.BufferGeometry();geo.setIndex(faces);
    const at=new T.Float32BufferAttribute(base,3),normal=new T.Float32BufferAttribute(normals,3);
    base.length=0;normals.length=0;
    const rest=at.array.slice(),up=normal.array.slice();
    at.setUsage(T.DynamicDrawUsage);geo.setAttribute("position",at);
    normal.setUsage(T.DynamicDrawUsage);geo.setAttribute("normal",normal);
    geo.setAttribute("uv",new T.Float32BufferAttribute(chart,2));
    const mat=book.material.clone();mat.side=T.DoubleSide;mat.roughness=.8;
    mat.emissiveMap=mat.map;mat.emissive.setRGB(.2,.13,.09);
    const sheet=new T.Mesh(geo,mat);
    sheet.castShadow=true;sheet.name="哈特蒙斯之本 · 星历页";sheet.frustumCulled=false;
    sheet.visible=false;book.add(sheet);
    const scale=book.scale.x/book.scale.y;
    return progress=>{
      sheet.visible=progress>.003&&progress<.997;
      if(!sheet.visible)return;
      const t=PI*smooth(0,1,progress),curl=sin(t);
      for(let i=0;i<at.count;i++){
        const p=3*i,x=rest[p],y=rest[p+1],z=rest[p+2];
        // Integrate the changing tangent. Even the outside edge keeps its
        // original length as the curl travels from the binding to the corner.
        const rate=.87*curl,halfArc=rate*x*.5,start=t+curl*(.083*z-.47);
        const angle=start+halfArc,travel=x*(halfArc>.0001?sin(halfArc)/halfArc:1);
        at.setXYZ(i,travel*cos(angle),y+.06+scale*travel*sin(angle),z+.024*x*curl);
        const sn=sin(angle+halfArc),cs=cos(angle+halfArc);
        normal.setXYZ(i,up[p]*cs-scale*up[p+1]*sn,up[p+1]*cs+up[p]*sn/scale,up[p+2]);
      }
      normal.needsUpdate=at.needsUpdate=true;
    };
  }


  // Ten fingertip sockets drive the gold strands at every pose.
  // The projectile receives its own world-space origin when it leaves the page.
  function filaments(T,carrier,book,bones,star=false){
    const tips=["R","L"].flatMap(side=>[1,2,3,4,5].map(i=>bones["Finger"+side+i]));
    const n=13,channels=10,count=2*n*channels;
    const geometry=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(new Float32Array(count*3),3);
    const colors=new T.Float32BufferAttribute(new Float32Array(count*3),3);
    pos.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute("position",pos);geometry.setAttribute("color",colors);
    const material=new T.LineBasicMaterial({transparent:true,depthWrite:false,vertexColors:true,blending:T.AdditiveBlending});
    const lines=new T.LineSegments(geometry,material);
    lines.name=star?"心灵通路 · 牵星":"心灵通路 · 指间源质";lines.frustumCulled=false;lines.renderOrder=7;
    carrier.add(lines);
    const inverse=new T.Matrix4(),start=new T.Vector3(),end=new T.Vector3();
    const first=new T.Color("#ffce68"),last=new T.Color("#70ecff"),paint=new T.Color();
    return (t,k,choice)=>{
      lines.visible=choice;
      if(!choice)return;
      inverse.copy(carrier.matrixWorld).invert();
      const m=!star&&k>.18?channels:5;
      geometry.setDrawRange(0,m*2*n);
      material.opacity=(star?.51:.37)+.38*k;
      let index=0;
      for(let i=0;i<m;i++){
        const side=i<5?-1:1,j=i%5-2;
        start.setFromMatrixPosition(tips[i].matrixWorld).applyMatrix4(inverse);
        const high=star?0:smooth(1.09,1.68,start.y);
        if(star)end.set(.028*j,-.51+.079*j,.21);
        else end.set(side*(.368+.13*j),.768,.21*j-.07);
        end.applyMatrix4(book.matrixWorld).applyMatrix4(inverse);
        for(let step=0;step<n;step++)for(const id of [step,step+1]){
          const f=id/n,arc=sin(f*PI)*(star?.48:1),phase=t*5.1+i*1.56+f*2.1;
          pos.setXYZ(index,mix(start.x,end.x,f)+arc*.024*cos(phase),
            mix(start.y,end.y,f)+arc*(.078+.033*j+.047*sin(phase)-.34*high),
            mix(start.z,end.z,f)+arc*(.049*j+.019*sin(phase)+.141*high));
          paint.copy(first).lerp(last,smooth(.52,1,f)*.84);
          colors.setXYZ(index++,paint.r,paint.g,paint.b);
        }
      }
      pos.needsUpdate=colors.needsUpdate=true;
    };
  }


  // Suspend the small cut teardrop on the chain cast into the star. Its
  // articulation is in metres, outside the scanned mesh's anisotropic scale.
  function fitPendant(T,wand,star){
    const mesh=star.geometry,idx=mesh.index,p=mesh.attributes.position;
    const fixed=[],chain=[],pivot=new T.Vector3(),local=new T.Vector3();
    let joints=0;
    for(let i=0;i<idx.count;i+=3){
      const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);
      const x=(p.getX(a)+p.getX(b)+p.getX(c))/3,y=(p.getY(a)+p.getY(b)+p.getY(c))/3;
      if(x>.418&&y<.266&&y>-.149){
        chain.push(a,b,c);
        if(y>.229){pivot.add(local.fromBufferAttribute(p,a));joints++;}
      }else fixed.push(a,b,c);
    }
    if(joints)pivot.multiplyScalar(1/joints);
    else pivot.set(.624,.262,.037);
    pivot.y=.266;pivot.multiply(star.scale);
    const hinge=new T.Group(),gem=new T.Mesh(mesh.clone(),star.material);
    gem.name="同调星摆 · 晶坠";gem.geometry.setIndex(chain);
    gem.scale.copy(star.scale);gem.position.copy(pivot).negate();
    gem.castShadow=true;gem.frustumCulled=false;
    hinge.position.copy(star.position).add(pivot);hinge.add(gem);
    star.geometry=mesh.clone();star.geometry.setIndex(fixed);wand.add(hinge);
    const q=new T.Quaternion(),g=new T.Vector3();
    let x=0,z=0,vx=0,vz=0;
    return (dt,t)=>{
      if(!wand.visible||!dt){x=z=vx=vz=0;hinge.rotation.set(0,0,0);return;}
      g.set(0,-1,0).applyQuaternion(q.copy(wand.quaternion).invert());
      const ax=clamp(-atan2(g.z,-g.y),-.98,1.08)+.034*sin(t*3.17);
      const az=clamp(atan2(g.x,hypot(g.z,g.y)),-.83,.84)+.051*cos(t*2.8);
      const steps=Math.ceil(dt*90),h=dt/steps;
      for(let i=0;i<steps;i++){
        vx+=(83*(ax-x)-7*vx)*h;vz+=(83*(az-z)-7*vz)*h;
        x+=vx*h;z+=vz*h;
      }
      hinge.rotation.set(x,0,z,"ZXY");
    };
  }


  r.loadRunner=async function(decode,light){
    const T=window.RiftFileThree,tier=light?"light":"full";
    const [art,grips]=await Promise.all(["haart","regalia"].map(group=>r.readScans(group,tier,decode)));
    const {root:body,bones:b,paint}=makeRig(T,art.get("rector"));
    const actor=new T.Group(),scale=new T.Group(),pivot=new T.Group();
    actor.name="Haart";actor.userData.bodyMaterials=paint;actor.userData.character="haart";
    body.name="哈特蒙斯 · 院长";
    scale.scale.setScalar(1.46);
    actor.add(scale);scale.add(pivot);pivot.add(body);
    const hip=body.scale.y*b.Hips.position.y,ratio=1.76/body.scale.y;
    body.position.y=-hip;pivot.position.y=hip;
    const home=b.Hips.position.clone();
    for(const mat of paint){
      if(!mat.map)continue;
      const face=/portrait|face|head|skin|hair/i.test(mat.name);
      mat.color.multiplyScalar(face?.91:1.047);
      mat.emissive.setRGB(face?.201:.225,.191,.191);
    }

    const folio=makeRig(T,grips.get("folio-violet")).root,pendant=makeRig(T,grips.get("orbit")).root;
    const book=new T.Group(),wand=new T.Group(),origin=new T.Group();
    book.name="哈特蒙斯之本";wand.name="同调星摆";origin.name="Haart_Origin";
    book.scale.setScalar(.73);book.add(folio);wand.scale.setScalar(.86);wand.add(pendant);scale.add(book,wand,origin);
    pendant.position.y=.267;
    const turnPage=leaves(T,folio),weave=filaments(T,scale,folio,b);
    const thread=filaments(T,scale,pendant,b,true),sway=fitPendant(T,wand,pendant);
    const prev={p:null,x:0,z:0,t:0,distance:0};
    const page={start:-1,end:-1,idle:3.7,last:-Infinity,queued:null};
    const holder=new T.Vector3(),point=new T.Vector3(),base=new T.Vector3(),inverse=new T.Matrix4();
    const landed=new T.Vector3(),v=new T.Vector3();
    let yaw=0,walk=0,phase=0;
    function palm(){origin.getWorldPosition(point);return [point.x,point.y,point.z];}
    const schedules={
      1:[.18,.09,3,.28],3:[.17,0,1,.43],4:[.20,0,1,.48],7:[.36,0,1,.36]
    };
    // The upper arm and forearm point outwards at different angles in the
    // scanned A-pose. Author a bend in a shoulder frame whose neutral axis
    // is down, then convert it back through the two measured bind vectors.
    const down=new T.Vector3(0,-1,0),aimVec=new T.Vector3();
    const frame=new T.Quaternion(),local=new T.Quaternion(),hinge=new T.Quaternion(),euler=new T.Euler();
    const neutral=joint=>new T.Quaternion().setFromUnitVectors(joint.position.clone().normalize(),down);
    const arms=["R","L"].map((name,i)=>{
      const bone=part=>b[part+name];
      return {name,d:i?1:-1,clavicle:bone("Clavicle"),arm:bone("Arm"),elbow:bone("Elbow"),wrist:bone("Wrist"),
        hand:bone("Hand"),silk:bone("Silk"),cuff:bone("Cuff"),
        upper:neutral(bone("Elbow")),lower:neutral(bone("Wrist")),drape:neutral(bone("Cuff"))};
    });
    function poseArm(j,pitch,spread,twist,bend,carry,protract,lift,drag){
      const {d,clavicle,arm,elbow,silk,cuff}=j;
      clavicle.rotation.set(0,-d*protract,d*lift,"YXZ");
      frame.setFromEuler(euler.set(-pitch,-d*twist,d*spread,"XZY"));
      local.copy(frame).multiply(j.upper);
      arm.quaternion.copy(clavicle.quaternion).invert().multiply(local);
      frame.multiply(hinge.setFromEuler(euler.set(-bend,0,d*carry,"XYZ")));
      elbow.quaternion.copy(local).invert().multiply(frame).multiply(j.lower);
      // Hang the free silk from the elbow instead of projecting the train
      // straight out past the fingers. Keep the lining on the arm's side.
      local.copy(frame).multiply(j.lower);
      aimVec.copy(down).applyQuaternion(frame);
      const raised=max(0,aimVec.y);
      aimVec.x+=d*.15;aimVec.y-=.63+.54*raised;aimVec.z-=drag+.075*raised;
      hinge.setFromUnitVectors(down,aimVec.normalize()).multiply(j.drape);
      silk.quaternion.copy(local).invert().multiply(hinge);
      aimVec.set(d*.069,-1,.095-.67*drag).normalize();
      local.setFromUnitVectors(down,aimVec);
      cuff.quaternion.copy(hinge).invert().multiply(local);
    }
    function update(s,elevation=0){
      const p=s.player,t=s.time,g=p.gesture,a=p.swing,aim=s.aim&&!s.aim.cancel?s.aim:null;
      if(prev.p!==p||t<prev.t||hypot(p.x-prev.x,p.z-prev.z)>5){
        prev.p=p;prev.t=t;prev.distance=p.travel;
        Object.assign(page,{start:-1,end:-1,idle:t+3.7,last:-Infinity,queued:null});
        yaw=atan2(p.dirX,p.dirZ);walk=phase=0;
      }
      const dt=clamp(t-prev.t,0,.17),step=clamp(p.travel-prev.distance,0,1.2),moving=step>1e-5;
      const heading=moving?atan2(p.x-prev.x,p.z-prev.z):atan2(p.dirX,p.dirZ);
      if(dt>0){
        walk=clamp(walk+dt*(moving?10:-8));
        phase=(phase+tau*step/3.41)%tau;
      }
      Object.assign(prev,{x:p.x,z:p.z,t,distance:p.travel});
      const ev=p.evade,roll=ev?clamp((t-ev.at)/ev.rollTime):1;
      const tuck=sin(PI*roll)**1.32,stunned=p.stunUntil>t;
      const run=smooth(0,1,walk)*(1-tuck),foot=sin(phase),lift=cos(phase);
      const age=g?t-g.at:999,impact=g?.name==="Hit"?sin(PI*clamp(age/.345)):0;
      const spell=aim?.i??g?.spell,plan=schedules[spell];
      let action=0,reach=0,turn=0,side=1,release=0,aimYaw=heading,shot=0;
      let cast=0,ward=0,vortex=0,nova=0;
      if(aim||plan&&g&&!a&&age<1.9){
        const [delay,interval,num,tail]=plan||[.2,0,1,.3];
        const end=delay+interval*(num-1),elapsed=aim?0:age;
        const load=aim?aim.poseTime||t-aim.since:(g?.poseTime||0)+elapsed;
        const preparation=spell===7?.236:.11;
        cast=smooth(0,preparation,load)*(1-smooth(end+.03,end+tail,elapsed));
        action=cast;
        shot=interval?clamp(floor((elapsed-delay)/interval),0,num-1):0;
        release=elapsed-delay-interval*shot;
        const stroke=spell===7?.217:spell===4?.141:.108;
        const strike=smooth(-stroke,0,release)*(1-smooth(.01,interval||tail,release));
        side=shot%2?-1:1;
        reach=cast*(.39+.61*strike);
        turn=cast*side*(.54-.95*strike);
        if(spell===1){
          // One extending gesture supports all three pulses. Recoil oscillates
          // continuously, with zero velocity at every release point.
          const strength=smooth(delay-.123,delay,elapsed)*(1-smooth(end+.01,end+tail,elapsed));
          const phase=clamp((elapsed-delay)/interval,0,num-1);
          const recoil=.5-.5*cos(phase*tau);
          side=1;
          reach=cast*(.39+(.61-.042*recoil)*strength);
          turn=cast*(.54-(.95-.024*recoil)*strength);
        }
        ward=spell===3?cast:0;vortex=spell===4?cast:0;nova=spell===7?cast:0;
        aimYaw=aim&&spell!==3?atan2(aim.x-p.x,aim.z-p.z):g?.yaw??heading;
      }else if(a&&t>=a.at){
        const age=t-a.at,delay=max(.03,a.delay);
        const follow=max(.115,min(.43,a.period-delay));
        action=smooth(0,(.66+.19*run)*delay,age)*(1-smooth(delay+follow*.23,delay+follow,age));
        release=age-delay;side=a.side;
        reach=action*smooth(-delay*.683,0,release)*(1-.4*smooth(0,follow,release));
        turn=side*action*(1-2*smooth(-.64*delay,.26*follow,release));
        aimYaw=a.yaw;
        // A cooldown may end before the first star lands. Let that gesture
        // reach its release first, then blend the shoulders into the new swing.
        if(plan&&g&&a.at>=g.at&&age<.23){
          const [delay,interval,num,tail]=plan;
          const end=delay+interval*(num-1),handover=max(0,end-(a.at-g.at));
          const held=min(t-g.at,max(end,a.at-g.at));
          const blend=(1-smooth(handover,handover+min(.168,a.delay*.981),age))*
            (1-smooth(end+.03,end+tail,held));
          if(blend>0){
            // A .36 s release falls between simulation ticks at 60 Hz.
            // Preserve its sampled origin even when the swing has just begun.
            cast=blend;shot=num-1;release=t-g.at-end;
            const prior=smooth(end-.108,end,held)*(1-smooth(end+.01,end+tail,held));
            // When the next strike starts with an already extended arm,
            // keep the wrist moving forward instead of snapping it to rest.
            const continuity=prior*(1-smooth(.446*a.delay,.975*a.delay,age));
            action=mix(action,1,blend);
            reach=mix(max(reach,.704*continuity),.39+.61*prior,blend);
            turn=mix(turn*(1-.617*continuity),.54-.95*prior,blend);
            ward=spell===3?blend:0;vortex=spell===4?blend:0;nova=spell===7?blend:0;
          }
        }
      }
      // Carry the focus along the same blend as the warding hand. Return
      // it to the book as the ward releases, even on an early basic attack.
      const pendulum=s.weapon==="blade"?1:ward,main=pendulum<.5;
      let goal=heading;
      if(aim||action>.02)goal=aimYaw;
      if(p.roll>0&&ev)yaw=atan2(ev.ux,ev.uz);
      else yaw+=angle(goal-yaw)*(1-exp(-dt*(aim?91:action?34:20)));
      actor.rotation.y=yaw;
      const stride=run*cos(angle(heading-yaw)),strafe=run*sin(angle(heading-yaw));
      const idle=sin(t*1.88),rhythm=sin(t*2.24+.46);
      const lean=clamp(elevation*.065,-.25,.28);
      pivot.rotation.set(tau*smooth(.025,.97,roll),0,.12*tuck,"YXZ");
      pivot.position.y=hip-.273*tuck;
      b.Hips.position.copy(home);
      b.Hips.position.x+=ratio*(.012*idle+.014*run*lift);
      b.Hips.position.y+=ratio*(.004*rhythm+.024*run*abs(foot)-.052*tuck-.024*ward);
      // On the lead foot the opposite shoulder follows the driving hand.
      // Let the torso load first, then carry the hand through release.
      const drive=foot*stride*(1-action),stroke=((main?.176:.274)*reach-(main?.264:.40)*turn)*(1-.86*ward-.53*nova)+.126*vortex*reach;
      b.Hips.rotation.set(.036+.127*run+.4*tuck,.092*drive+.045*stroke,.035*run*lift-.018*(1-run),"YXZ");
      b.Spine.rotation.set(.017+.013*idle+.068*run+.285*tuck-.18*impact+.032*reach-.049*nova,
        .19*stroke-.038*drive,.087*impact-.022*idle-.021*turn,"YXZ");
      b.Chest.rotation.set(-.056+.052*reach-.107*nova+.18*tuck,.81*stroke+.095*drive,-.04*turn-.027*ward,"YXZ");
      b.Neck.rotation.set(.018-.051*action-.048*run,.042*sin(.7*t)-stroke*.36-.052*drive,-.026*(1-run),"YXZ");
      const atRest=(1-run)*(1-action)*(1-tuck)*(1-stunned);
      b.Head.rotation.set(.006+.011*rhythm-(.026+.011*idle)*atRest+.54*stunned-.07*action-.118*run+.093*nova+.23*tuck-lean*action,
        -.393*stroke-.051*drive,.026*sin(.89*t),"YXZ");
      b.Knot.rotation.set(.064*idle+.13*run*sin(phase-.47),.11*turn,.16*run*foot);
      b.Tail.rotation.set(.105*sin(2.3*t)+.43*run+.24*tuck,.21*turn,.22*run*sin(phase-.61));
      for(const j of arms){
        const {name:suffix,d}=j,travel=d*foot*run;
        const forward=max(0,stride),cycle=d*lift,carry=max(0,cycle),load=.237*max(0,-cycle)**4;
        // Flex on the passing stride, then let the ankle settle through
        // heel, sole and toe. Side and back steps keep their shorter reach.
        const thigh=-.19*run-.69*d*foot*stride-1.28*tuck+.09*ward
          +forward*(-.222+.118*d*foot-.12*cycle-.065*cycle*cycle-.48*load);
        const knee=.081+.13*run+1.24*tuck+.57*carry*(run-forward)
          +forward*(.189+load-.079*min(0,cycle)+.94*carry**1.6+.46*max(0,-d*foot)*max(0,cycle+.3));
        const plant=.4-.46*d*sin(phase-.42)+.09*cycle;
        const ankle=mix(-.074-.31*carry*run+.16*run*d*foot,plant-.163-thigh-knee,forward)-.23*tuck;
        b["Thigh"+suffix].rotation.set(thigh,.017*d+.18*strafe,.061*d+.394*d*foot*strafe,"YXZ");
        b["Shin"+suffix].rotation.set(knee,0,0);
        b["Boot"+suffix].rotation.set(ankle,.047*d,0);
        b["Toe"+suffix].rotation.x=-.19*carry*run;
        b["Robe"+suffix].rotation.set(.052+.38*run+.11*travel+.2*tuck,.058*d*rhythm,.086*d*run);
        b["Edge"+suffix].rotation.set(.072+.119*run+.136*run*sin(phase-.44+d)+.029*idle,
          .16*d*turn,.063*d*sin(t*1.76+d)+.127*d*ward);
        const right=d<0,reading=right&&main,free=1-action;
        const pump=-d*(sin(phase-.13)*stride+.23*strafe*lift);
        const armRun=run*free,rest=(1-run)*free;
        const elbowBack=.54*armRun*pump,draw=action-reach;
        const pitch=(reading?.222:right?.09:-.068)*rest+.181*armRun+1.145*elbowBack+.018*rhythm*free+.82*tuck
          +(right?.273*action+1.046*reach-.113*turn+.506*nova+.054*vortex-.143*ward:
            .13*action+.22*reach+.816*ward+.331*vortex+1.1*nova-.118*turn)
          -lean*action;
        const spread=(right?.538:.47)*rest+.439*armRun-.055*elbowBack+.023*idle*free+.17*tuck
          +(right?.478*action-.076*reach+.091*turn+.334*ward+.356*nova+.166*turn*vortex:
            .396*action+.075*turn+.291*ward+.242*nova);
        const twist=(right?.376:.59)*rest+.455*armRun+.152*elbowBack+
          (right?.52*action+.156*draw-.1*turn-.144*ward-.217*nova:.55*action+.14*turn)+.31*tuck;
        const bend=(reading?1.13:right?.776:.49)*rest+1.069*armRun+.386*elbowBack+.033*idle*free+1.24*tuck
          +(right?1.674*draw+.329*reach+.05*nova+.051*ward:.683*action+.166*reach-.44*ward-.382*nova+.125*turn);
        const protract=right?.043+.18*reach-.087*turn:.011+.062*action+.112*ward+.08*nova;
        const liftArm=.046*free+.086*armRun+.129*action+.189*nova+.103*ward;
        poseArm(j,pitch,spread,twist,bend,-.09,protract+.085*elbowBack,liftArm,.18*armRun+.053*d*armRun*lift+.017*rhythm);
        j.wrist.rotation.set(-.03-.016*action-.08*armRun+.184*draw-.091*ward,-.138*d+.092*turn,.041*d*rhythm+.081*d*reach);
        j.hand.rotation.set(.057-.057*reach,.016*turn,.071*d);
      }


      // Refit the supporting ankle to the walk surface. Front feet and skirt
      // panels use separate joints so a raised knee does not kick the whole hem.
      actor.updateMatrixWorld(true);
      inverse.copy(scale.matrixWorld).invert();
      const x=p.x-r.x,z=p.z-r.z,inside=abs(x)<r.rx&&abs(z)<r.rz,level=inside?r.height(x,z):0;
      const sole=(joint,y,d)=>{
        landed.set(0,y*ratio,d*ratio).applyMatrix4(joint.matrixWorld);
        if(inside)landed.y-=r.height(landed.x-r.x,landed.z-r.z)-level;
        return landed.applyMatrix4(inverse).y;
      };
      const ankle=(heel,toe)=>min(sole(heel,-.085,-.024),sole(heel,-.081,.042),sole(toe,-.03,.055));
      const minimum=min(ankle(b.BootL,b.ToeL),ankle(b.BootR,b.ToeR));
      pivot.position.y-=clamp(minimum,-.11,.11-.046*max(0,stride)*foot**4)*(1-tuck);
      pivot.updateMatrixWorld(true);
      b.HandR.getWorldPosition(holder).applyMatrix4(inverse);
      const open=p.roll<=0;
      book.visible=main&&open;wand.visible=!main&&open;
      // One continuous leaf per gesture. The three rapid H01 pulses share
      // that turn, and an immediate follow-up cannot rewind the same page.
      const pose=a&&a.at>=(g?.at??-Infinity)?a:g;
      if(pose&&pose.at>page.last){
        page.last=pose.at;
        const delay=pose===a?pose.delay:schedules[pose.spell]?.[0];
        if(delay!=null&&main&&pose.at+delay+.22>=t){
          const start=max(page.end,pose.at+.32*delay);
          page.queued={start,end:start+clamp(delay+.22,.27,.48)};
        }
      }
      if(page.queued&&t>=page.queued.start){
        Object.assign(page,page.queued);
        page.queued=null;page.idle=page.end+3.9;
      }
      if(!page.queued&&!aim&&t>=page.idle){
        page.start=t;page.end=t+.89;page.idle=t+4.42;
      }
      turnPage(page.start>=0&&t<page.end?clamp((t-page.start)/(page.end-page.start)):0);
      book.position.set(-.51-.061*run+.059*turn+.314*ward,
        .972+.033*idle+.057*action+.065*nova+.076*reach+.031*run*lift,
        .652+.016*rhythm+.244*reach+.146*ward+.103*run);
      book.rotation.set(.198-.114*reach-.23*nova,-.22+.26*turn,.073*sin(t*1.62)-.076*turn,"YXZ");
      folio.material.emissive.setRGB(.145+.22*action,.109+.27*action,.082+.36*action);
      // An open hand controls the suspended handle without intersecting it.
      wand.position.copy(holder).add(v.set(-.215+.058*reach,-.081+.148*reach+.028*idle,.156+.144*reach));
      // The star hangs on the thread, absorbing the stride under it.
      wand.position.lerp(v.set(-.516,.934,.415),.71*run*(1-action));
      wand.rotation.set(.16+1.14*reach-.055*turn-.49*nova,-.59*turn,
        .24+.048*idle-.37*turn+.026*reach,"YXZ");
      wand.translateY(.033+.023*reach);
      sway(dt,t);
      pendant.material.emissive.setRGB(.123+.16*action,.127+.28*action,.142+.31*action);
      book.updateMatrixWorld(true);wand.updateMatrixWorld(true);
      origin.position.set(0,.067,.003).applyMatrix4(book.matrix);
      if(pendulum)origin.position.lerp(v.set(0,.539,0).applyMatrix4(wand.matrix),pendulum);
      origin.updateMatrixWorld(true);
      weave(t,action,book.visible);thread(t,action,wand.visible);
      base.copy(holder).applyMatrix4(scale.matrixWorld);
      origin.getWorldPosition(point);
      if(a&&action>.2&&a.trail&&a.trail.at(-1)?.t!==t){
        a.trail.push({t,base:base.toArray(),tip:point.toArray()});
        if(a.trail.length>35)a.trail.shift();
      }
      if(g&&g.cue&&cast>.05&&!aim){
        const tip=point.toArray(),cue=g.cue;
        cue.gatherPoint=tip;g.hand=tip;
        if(release>=0){
          cue.origin??=tip;cue.hand??=tip;
          const origins=cue.origins??=[];
          while(origins.length<=shot)origins.push(tip);
        }
      }
    }
    return {actor,update,palm};
  };


  // Divide the actual textured shell in bind space. The loosened pieces use
  // their original triangles and UVs, with a short ballistic arc for each break.
  function shell(T,rig,carrier,catalogue){
    const body=rig.body,geometry=body.geometry=body.geometry.clone();
    const {position,normal,uv}=geometry.attributes,index=geometry.index;
    const bands=Array.from({length:5},()=>[]),parts=[],heart=[];
    const left=p=>position.getX(p),height=p=>position.getY(p),depth=p=>position.getZ(p);
    const average=(f,a,b,c)=>(f(a)+f(b)+f(c))/3;
    for(let i=0;i<index.count;i+=3){
      const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
      const u=average(left,a,b,c),x=abs(u),y=average(height,a,b,c),z=average(depth,a,b,c);
      const band=y>.853||y>.793&&x>.29?1:
        x>.302&&y>.643&&z<.095?2:
        x>.401&&y>.33&&y<.59?3:
        x>.095&&x<.257&&z>.012&&y>.167&&y<.319?4:0;
      bands[band].push(a,b,c);
      const facet=.022+.072*smooth(.501,.621,y)-.05*smooth(.704,.759,y);
      if(y>.506&&y<.756&&x<facet&&z>.188)heart.push(a,b,c);
    }
    // Use the continuous bind surface for the compact inner stone too.
    // Pull only exposed facets inward. A cutout at the elbow or neck would
    // otherwise show the scenery through the cracks after a plate breaks.
    const compressed=new T.Float32BufferAttribute(new Float32Array(position.count*3),3);
    const stone=new T.Uint8BufferAttribute(new Uint8Array(position.count*3),3,true);
    geometry.setAttribute("position",compressed);geometry.setAttribute("color",stone);
    body.material.vertexColors=true;
    let last=-1;
    function expose(stage){
      if(stage===last)return;
      last=stage;
      for(let i=0;i<position.count;i++){
        const u=left(i),x=abs(u),y=height(i),z=depth(i),side=u<0?-1:1;
        const crown=stage?max(smooth(.81,.907,y),smooth(.732,.88,y)*smooth(.207,.374,x)):0;
        const shoulder=stage>=2?smooth(.25,.42,x)*smooth(.567,.693,y)*(1-smooth(.045,.16,z)):0;
        const wrist=stage>=3?smooth(.338,.465,x)*smooth(.268,.39,y)*(1-smooth(.529,.658,y)):0;
        const knee=stage>=4?smooth(.041,.127,x)*(1-smooth(.217,.297,x))*smooth(-.04,.12,z)*
          smooth(.115,.214,y)*(1-smooth(.277,.374,y)):0;
        const wear=max(crown,shoulder,wrist,knee);
        compressed.setXYZ(i,u-side*(.011*crown+.04*shoulder+.055*wrist+.008*knee),
          y-max(0,y-.778)*.415*crown-.018*shoulder,z+.022*shoulder-.017*wrist-.053*knee);
        stone.setXYZ(i,1-.58*wear,1-.47*wear,1-.38*wear);
      }
      stone.needsUpdate=compressed.needsUpdate=true;
    }
    expose(0);

    function piece(ids,glow){
      const centre=new T.Vector3(),p=new T.Vector3();
      for(const i of ids)centre.add(p.fromBufferAttribute(position,i));
      centre.multiplyScalar(1/max(1,ids.length));
      if(glow)centre.set(0,.632,.188);
      const xyz=[],n=[],tex=[];
      for(const i of ids){
        p.fromBufferAttribute(position,i).sub(centre);
        if(glow){
          const y=p.y+.632,facet=.022+.072*smooth(.501,.621,y)-.05*smooth(.704,.759,y);
          const rim=min(y-.506,.756-y,facet-abs(p.x));
          p.z=max(0,p.z)*smooth(.001,.022,rim);
        }
        xyz.push(p.x,p.y,p.z);n.push(normal.getX(i),normal.getY(i),normal.getZ(i));tex.push(uv.getX(i),uv.getY(i));
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute(xyz,3));
      geo.setAttribute("normal",new T.Float32BufferAttribute(n,3));
      geo.setAttribute("uv",new T.Float32BufferAttribute(tex,2));
      const mat=body.material.clone();mat.side=T.DoubleSide;
      mat.emissive.setScalar(glow?.69:.13);
      const mesh=new T.Mesh(geo,mat);
      mesh.visible=false;mesh.castShadow=true;rig.root.add(mesh);
      return {mesh,centre};
    }
    const core=new T.Group(),jewel=piece(heart,true).mesh;
    core.name="双系魔晶核心";
    jewel.visible=true;
    const back=jewel.clone();back.scale.z=-1;
    core.add(jewel,back);core.visible=false;
    rig.root.add(core);
    for(let i=1;i<5;i++)for(const direction of [-1,1]){
      const ids=[],band=bands[i];
      for(let j=0;j<band.length;j+=3){
        if(direction*left(band[j])>0)ids.push(band[j],band[j+1],band[j+2]);
      }
      if(ids.length)parts.push({...piece(ids,false),direction,stage:i});
    }
    let mine;
    const target=new T.Vector3();
    return (m,t)=>{
      const b=m.crystal,age=t-b.burstAt;
      expose(b.stage);
      // Retain the exposed form throughout the short fall animation.
      const bare=!!b.exposed||!!m.dead&&b.stage===4;
      body.visible=!bare;
      core.visible=bare;
      if(bare){
        core.position.set(0,.38+.045*sin(t*3.7),.037);
        core.rotation.set(-.37,.21*sin(2.86*t),.1*sin(t*1.47));
        core.scale.setScalar(1.31+.08*sin(t*8.32));
        jewel.material.emissive.setRGB(.34+.21*sin(t*6),.72,.94);
      }
      for(const {mesh,centre,direction,stage} of parts){
        const active=stage===b.stage&&age>=0&&age<1.01;
        mesh.visible=active;
        if(!active)continue;
        mesh.position.copy(centre);
        mesh.position.x+=age*direction*(.65+.087*stage);
        mesh.position.y+=age*(.69-1.22*age);
        mesh.position.z+=age*(stage%2?.47:-.34);
        mesh.rotation.set(age*3.1,age*direction*4.65,age*2.1);
        mesh.scale.setScalar((1-smooth(.34,1,age))*.95);
      }
      if(mine)mine.root.visible=!!b.mine;
      if(b.mine){
        if(!mine){mine=makeRig(T,catalogue.get("cluster"),"#76e5f8");carrier.add(mine.root);}
        const a=b.mine;
        target.set(a.x,r.height(a.x-r.x,a.z-r.z),a.z);
        carrier.worldToLocal(target);mine.root.position.copy(target);
        mine.root.scale.setScalar(.35+.26*clamp(1-(a.at-t)/2.36));
        mine.root.rotation.y=t*3.4;
        mine.paint[0].emissive.setScalar(.8+.6*sin(16*t));
      }
    };
  }


  // Keep the projected rail above the visible cap even on the smaller escorts.
  const sporeScale=site=>site.skin==="toad"&&!site.leader&&!site.elite?
    min(1.58,max(1,1.24/site.size)):1;
  r.pinHeight=site=>site.skin==="toad"?1.74*site.size*sporeScale(site):undefined;
  r.spawn=function(T,site){
    const kind=site.skin,template=r.templates.get(kind==="guard"?"golem":kind);
    const shade=site.elite?"#ffe0b7":kind==="guard"?"#a8bfff":site.leader?"#ffcefa":"#ffffff";
    const figure=makeRig(T,template,shade),carrier=new T.Group();
    carrier.name=site.name;carrier.add(figure.root);
    const scale=kind==="golem"?1:kind==="guard"?.428*site.size:site.size;
    const assembly=kind==="golem"?shell(T,figure,carrier,r.templates):null;
    const size=figure.root.scale.clone();
    // The small escort caps blend into the lilac paving at field scale.
    const spore=kind==="toad"&&!site.leader&&!site.elite;
    if(spore)size.multiplyScalar(sporeScale(site));
    const mats=figure.paint;
    for(const m of mats){
      m.metalness*=.72;
      if(spore){
        m.customProgramCacheKey=()=>"plorant-toad";
        m.onBeforeCompile=s=>{
          s.fragmentShader=s.fragmentShader.replace("#include <emissivemap_fragment>",`
            #include <emissivemap_fragment>
            float rim=1.-max(0.,dot(normal,normalize(vViewPosition)));
            totalEmissiveRadiance+=diffuseColor.rgb*vec3(.38,.88,.36)+vec3(.07,.52,.45)*rim*rim;
          `);
        };
      }
      if(kind==="golem"||kind==="guard"||kind==="cluster"){
        m.customProgramCacheKey=()=>"plorant-crystal";
        m.onBeforeCompile=s=>{
          s.fragmentShader=s.fragmentShader.replace("#include <emissivemap_fragment>",`
            #include <emissivemap_fragment>
            vec3 d=diffuseColor.rgb;
            float crystal=max(smoothstep(.07,.43,d.b-d.g),smoothstep(.07,.36,d.g-d.r));
            totalEmissiveRadiance+=.46*d*crystal;
          `);
        };
      }
    }
    actors.set(carrier,{...figure,mats,assembly,size,scale,kind});
    return carrier;
  };
  r.updateMob=function(o,m,t,y){
    const pose=actors.get(o),{root:body,kind,bones:b,mats,assembly,size,scale}=pose;
    const fall=m.dead?smooth(0,.38,t-(m.fall??t)):0;
    const hit=clamp(m.flash/.16),snap=sin(PI*hit);
    const down=m.broken>0?1:0;
    const beat=t+m.phase;
    const progress=m.warn?clamp(1-m.windup/m.warn.duration):0;
    const move=m.action?clamp((t-m.action.at)/max(.08,m.action.duration||.5)):0;
    const punch=m.action?sin(PI*move):0;
    // Distance stops advancing on a wind-up or an interrupted chase. Return
    // the raised foot to the ground even if that last stride ended mid-hop.
    const path=m.anim||0;
    if(!(t>=pose.frame&&t-pose.frame<.25)||path<pose.path)pose.lastStride=-Infinity;
    else if(path>pose.path)pose.lastStride=t;
    pose.path=path;pose.frame=t;
    const stride=(1-smooth(.025,.166,t-pose.lastStride))*(1-down);
    const walk=sin(path*2.37)*stride;
    const phase=m.crystal?.stage||0;
    const sizeLoss=kind==="golem"?1-.021*phase:1;
    o.position.set(m.x,y,m.z);
    if(m.site.resource){
      // Seat the whole base on the sloping streets. Keep this tilt separate
      // from the hit pose so the prop returns to the same contact plane.
      if(pose.atX!==m.x||pose.atZ!==m.z||pose.yaw!==m.dir){
        const x=m.x-r.x,z=m.z-r.z,c=cos(m.dir),s=sin(m.dir);
        const dx=r.height(x+.5,z)-r.height(x-.5,z);
        const dz=r.height(x,z+.5)-r.height(x,z-.5);
        const front=s*dx+c*dz,side=c*dx-s*dz;
        o.rotation.set(atan2(-front,1),m.dir,atan2(side,hypot(1,front)),"YXZ");
        pose.atX=m.x;pose.atZ=m.z;pose.yaw=m.dir;
      }
      o.position.y-=.008;
    }else o.rotation.set(0,m.dir,0);
    o.scale.setScalar(max(.001,scale*(1-fall)));
    body.position.set(0,0,0);body.scale.copy(size).multiplyScalar(sizeLoss);
    body.rotation.set(-.068*snap+.39*fall,0,.12*fall);
    if(kind==="moth"){
      const flap=sin(beat*9.83);
      body.position.y=.68+.13*sin(beat*2.81)-.44*down+.19*progress;
      body.rotation.x+=.045+.094*sin(beat*2.84)+.32*down-.32*punch-.116*snap;
      body.rotation.z+=.115*sin(beat*1.75)+.128*snap;
      b.Thorax.rotation.set(.058*flap,.04*cos(beat*4),0);
      b.Head.rotation.x=-.12*progress+.15*snap;
      for(const [side,k] of [["R",-1],["L",1]]){
        b["Wing"+side].rotation.y=k*(.42+.63*flap+.66*progress+.4*down);
        b["Tip"+side].rotation.y=k*(.29*sin(beat*9.83-.76)+.13);
        b["Fan"+side].rotation.y=k*(.22+.27*sin(beat*9.83-.54)+.64*down);
      }
    }else if(kind==="toad"){
      const hop=max(0,sin(4.59*path))*stride;
      body.position.y=.24*hop+.42*punch;
      body.scale.y*=1+.031*sin(beat*3.35)-.13*progress-.19*down+.067*hop;
      b.Belly.rotation.x=.081*hop-.34*punch+.105*down;
      b.Face.rotation.x=-.132+.148*progress+.067*sin(beat*2.71)-.11*punch;
      b.Cap.rotation.set(-.167+.119*progress-.14*hop,.075*sin(beat*3.9),.067*cos(beat*2.34));
      b.FootL.rotation.x=.3*hop;b.FootR.rotation.x=.32*hop;
    }else if(kind==="golem"||kind==="guard"){
      const special=m.crystal,burst=special?sin(clamp((t-special.hitAt)/.49)*PI):0;
      const guard=kind==="guard";
      const idle=.034*sin(beat*1.43);
      const crack=m.warn?.key==="split",lift=crack?1.47:1;
      body.position.y=-.12*down+.018*abs(walk);
      b.Hips.rotation.set(.041*walk,.116*walk,0);
      b.Spine.rotation.set(idle+.22*down-.16*progress+.24*burst,.081*walk,0);
      b.Chest.rotation.set(.112*down+.073*snap+.21*burst-.13*progress,
        .065*sin(beat*1.99)+.254*punch-.11*walk+.16*progress,0);
      b.Head.rotation.x=.136*down+.081*snap-.046*sin(beat*1.55);
      for(const [side,k] of [["R",-1],["L",1]]){
        const swing=k<0?1:guard?.62:crack?1:.38;
        const force=swing*progress*lift;
        b["Arm"+side].rotation.set(-.087+.24*k*walk-1.21*force+.24*burst-.41*down,
          -.091*k-.28*k*force,-.155*k+.072*k*idle+.42*k*force);
        b["Elbow"+side].rotation.x=-.11-.54*force+.24*burst+.21*down;
        b["Fist"+side].rotation.z=k*(.121*sin(beat*1.32)+.19*force);
        b["Thigh"+side].rotation.x=-.29*k*walk-.38*down;
        b["Shin"+side].rotation.x=.17*max(0,k*walk)+.39*down;
        b["Foot"+side].rotation.x=.089*k*walk;
      }
      assembly?.(m,t);
    }else{
      body.rotation.z=.134*snap-.4*fall;
      body.scale.y*=1-.12*snap;
      // Rock around the low rim of each scanned base on impact.
      body.position.y=(kind==="crate"?.117:kind==="vessel"?.066:.075)*snap*(1-fall);
    }
    for(const mat of mats){
      const glow=progress*.26;
      mat.emissive.setRGB(.092+hit*1.21+glow,.08+hit*.34+.13*down,.106+hit*.26+glow);
    }
  };
})(globalThis.GrandeRegion?.id==="plorant"?globalThis.GrandeRegion:(globalThis.HaartArt={}));
