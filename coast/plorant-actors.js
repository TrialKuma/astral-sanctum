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
      const bytes=src instanceof Uint8Array?src:(decode||CoastPlatform.browser.assets.base64)(src);
      const glb=await new CoastGLTFLoader().parseAsync(bytes.buffer,""),art=new Map();
      globalThis.CoastDelivery?.refine(glb);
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
      // A hand extended behind the body lets go instead of drawing gold lines through the coat.
      const link=star?0:smooth(.16,.42,start.setFromMatrixPosition(bones.HandL.matrixWorld).applyMatrix4(inverse).z);
      const m=k>.18&&link>0?channels:5;
      geometry.setDrawRange(0,m*2*n);
      material.opacity=(star?.31:.205)+.24*k;
      let index=0;
      for(let i=0;i<m;i++){
        const side=i<5?-1:1,j=i%5-2;
        start.setFromMatrixPosition(tips[i].matrixWorld).applyMatrix4(inverse);
        const high=star?0:smooth(1.09,1.68,start.y);
        if(star)end.set(.028*j,-.51+.079*j,.21);
        else end.set(side*(.368+.13*j),.768,.21*j-.07);
        end.applyMatrix4(book.matrixWorld).applyMatrix4(inverse);
        for(let step=0;step<n;step++)for(const id of [step,step+1]){
          const f=id/n,arc=sin(f*PI)*(star?.48:1),phase=t*3.4+i*.37+f*1.84;
          pos.setXYZ(index,mix(start.x,end.x,f)+arc*.011*cos(phase),
            mix(start.y,end.y,f)+arc*(.063+.012*j+.018*sin(phase)-.18*high),
            mix(start.z,end.z,f)+arc*(.019*j+.01*sin(phase)+.093*high+(i>=5?.036:0)));
          paint.copy(first).lerp(last,smooth(.52,1,f)*.84);
          if(i>=5)paint.multiplyScalar(.65*link*smooth(.18,.54,k));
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
    const T=globalThis.RiftFileThree,tier=light?"light":"full";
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
    book.add(folio);wand.add(pendant);scale.add(book,wand,origin);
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
      1:[.18,.09,3,.28],3:[.17,0,1,.43],4:[.20,0,1,.48],7:[.36,.19,6,.36]
    };
    // Block the spine, casting hand, counter-hand and floating folio separately.
    // Each entry has a held anticipation, contact, and a moving follow-through.
    // Torso: turn, pitch, bank, knee sink, drive (metres). Arms: shoulder pitch,
    // spread, twist, elbow flexion, carry, wrist. Folio: XYZ and pitch/yaw/roll.
    const gestures={
      // Alternate a low brush across the page with a rising backhand.
      push:[
        [-.17,-.036,-.015,.011,-.016, .17,.71,.34,1.36,.02,.18, .07,.42,.4,.57,-.06,.05, -.54,.985,.59,.31,-.34,.12],
        [.14,.048,.014,.014,.019, .64,.53,.65,.97,-.18,-.14, -.19,.44,.48,.43,-.08,-.1, -.49,.98,.77,.13,-.11,-.046],
        [.18,.056,.039,.018,.022, .58,.43,.84,.83,-.24,-.25, -.24,.51,.43,.39,.03,-.11, -.42,.91,.79,.021,.04,-.11]
      ],
      backhand:[
        [.18,.055,.039,.027,.013, .42,.42,.91,1.21,-.29,-.21, -.13,.57,.38,.61,-.04,.04, -.30,.86,.66,.14,-.05,-.18],
        [-.16,-.048,-.048,.012,-.013, .76,.69,.38,1.02,.04,.23, .45,.39,.45,.84,-.12,-.11, -.65,1.082,.71,.29,-.4,.24],
        [-.21,-.06,-.055,.01,-.017, .75,.82,.31,1.11,.06,.15, .52,.42,.55,.74,-.13,.03, -.71,1.106,.66,.35,-.49,.25]
      ],
      // Draw a heartstring. The three contacts are driven from the wrist,
      // so neither shoulder nor the supporting foot resets between shots.
      1:[
        [-.51,-.09,-.083,.037,-.063, .18,.94,.29,1.82,-.08,.25, .43,.35,.68,1.11,-.1,.08, -.69,.99,.48,.36,-.4,.22],
        [.54,.121,.073,.056,.071, 1.56,.57,.34,.124,-.035,.01, -.42,.85,.25,.46,.04,-.17, -.46,1.04,.92,.14,-.07,-.17],
        [.61,.163,.09,.062,.08, 1.38,.53,.49,.25,-.12,-.19, -.47,.92,.31,.4,.04,-.05, -.42,.92,.997,-.03,.08,-.2]
      ],
      // Gather at the chest, push both palms apart and settle into the ward.
      3:[
        [.03,-.05,.02,.018,-.025, .53,.46,.86,1.44,-.26,.28, .45,.41,.87,1.41,-.19,.24, -.31,1.17,.55,.32,-.13,.05],
        [-.12,.17,-.032,.089,.035, .44,1.03,.21,.61,.06,-.18, .55,.94,.19,.62,.07,-.17, -.55,1.01,.56,.26,-.14,.12],
        [-.18,.23,-.05,.117,.053, .18,1.14,.18,.44,.06,-.21, .37,1.08,.19,.49,.09,-.19, -.61,.88,.5,.12,-.18,.2]
      ],
      // The left hand scythes over the spine of the book, pulling the pages
      // across the body. The right wrist lifts the book out of the sweep.
      4:[
        [.33,.083,.081,.048,.012, .52,.37,.65,.86,-.17,-.16, .17,.75,.31,1.12,-.11,.19, -.29,.86,.69,.08,.06,-.29],
        [-.52,.07,-.096,.041,.045, .26,.78,.28,1.52,-.09,.27, 1.39,.47,.33,.11,-.061,-.074, -.64,1.12,.71,.25,-.36,.42],
        [-.64,.022,-.13,.03,.045, .21,.94,.12,1.69,-.03,.17, 1.2,.59,.49,.46,-.3,-.19, -.84,1.24,.47,.58,-.61,.65]
      ],
      // Call the falling stars high above his head then conduct their drop.
      7:[
        [-.31,-.145,-.09,.038,-.052, 1.47,.91,.094,1.11,-.03,.19, .37,.59,.62,.97,-.1,.14, -.68,1.17,.57,.5,-.38,.23],
        [-.08,-.112,-.038,.01,-.021, 2.73,.69,.14,.105,-.018,.061, -.03,.92,.24,.39,.06,-.08, -.78,1.435,.49,.27,-.31,-.21],
        [.48,.203,.09,.078,.083, 1.31,.43,.43,.27,-.17,-.20, -.46,.81,.22,.4,.1,-.2, -.41,.89,1,-.2,.09,-.29]
      ]
    };
    const pose=new Float32Array(23),outgoing=new Float32Array(23);
    const transition={source:null,action:0,ward:0,at:-1};
    function phrase(key,time,held,delay,span,tail){
      const [load,hit,pass]=gestures[key],end=delay+span;
      const wind=smooth(0,delay*(key===7?.59:key===1?.413:.46),time+held);
      const weight=wind*(1-smooth(end+tail*.21,end+tail,time));
      if(!weight)return 0;
      // Stagger the spine, shoulder, forearm and book. The page does not
      // stop dead at the damage tick, even for a quick tap without aiming.
      const push=smooth(delay*(key===7?.63:key===1?.37:.28),delay,time);
      const body=smooth(delay*(key===1?.21:.17),delay*.95,time);
      const prop=smooth(delay*.34,delay+.025,time);
      const drive=key===7?delay:end;
      const settle=smooth(drive-.014,drive+tail*(key===7?.51:.4),time);
      for(let i=0;i<pose.length;i++){
        const u=i<5?body:i<17?push:prop;
        pose[i]=mix(mix(load[i],hit[i],u),pass[i],settle);
      }
      return weight;
    }
    // After the downstroke, hand the remaining drops to the left hand.
    // Only the wrist marks each beat. The longer arc of the shoulders and
    // the returning book follows the whole phrase, even at a custom tempo.
    const guide=[-.21,.046,-.049,.03,.032, .34,.71,.36,1.34,-.09,.1, 1.22,.58,.41,.45,-.13,.1, -.56,1.05,.69,.28,-.27,.12];
    const gather=[.13,.084,.034,.036,.021, .27,.47,.66,1.27,-.14,.13, .45,.41,.78,.95,-.16,-.17, -.401,.94,.578,.32,-.1,.09];
    function conduct(time,span,interval){
      const rise=smooth(.126,clamp(span*.63,.21,.448),time)*smooth(.11,.34,span);
      const finish=max(.18,span+.018),collect=smooth(finish,finish+.208,time);
      const weight=rise*(1-collect);
      const sweep=smooth(.14,.89,time/span);
      const close=smooth(span-min(interval*.66,.146),span+.03,time);
      const beat=(.5-.5*cos(tau*time/interval))*smooth(.056,.165,interval)*(1-close);
      for(let i=0;i<pose.length;i++)pose[i]=mix(mix(pose[i],guide[i],rise),gather[i],collect);
      pose[0]-=.14*sweep*weight;
      pose[11]+=weight*(.163*sweep-.32*close);
      pose[12]-=.23*sweep*weight;
      pose[14]+=.164*beat*weight;
      pose[16]+=weight*(.276*beat-.34*close);
      pose[18]+=weight*(.046*sweep-.075*close);
      return weight;
    }
    // The upper arm and forearm point outwards at different angles in the
    // scanned A-pose. Author a bend in a shoulder frame whose neutral axis
    // is down, then convert it back through the two measured bind vectors.
    const down=new T.Vector3(0,-1,0),aimVec=new T.Vector3();
    const frame=new T.Quaternion(),local=new T.Quaternion(),hinge=new T.Quaternion(),euler=new T.Euler();
    const neutral=joint=>new T.Quaternion().setFromUnitVectors(joint.position.clone().normalize(),down);
    const arms=["R","L"].map((name,i)=>{
      const bone=part=>b[part+name];
      const thigh=bone("Shin").position,shin=bone("Boot").position;
      return {upperLeg:hypot(thigh.y,thigh.z)/ratio,lowerLeg:hypot(shin.y,shin.z)/ratio,
        thighZero:atan2(thigh.z,-thigh.y),shinZero:atan2(shin.z,-shin.y),
        name,d:i?1:-1,clavicle:bone("Clavicle"),arm:bone("Arm"),elbow:bone("Elbow"),wrist:bone("Wrist"),
        hand:bone("Hand"),silk:bone("Silk"),cuff:bone("Cuff"),
        upper:neutral(bone("Elbow")),lower:neutral(bone("Wrist")),drape:neutral(bone("Cuff"))};
    });
    // Fit the scanned armature once per actor. Its original 44 cm reach left
    // the resting hands above the hip. Preserve the new 50 cm chain through
    // every clip, including windups, so the sleeves and wrist never telescope.
    const forearmScale=1.136;
    const restArms={
      R:{pitch:.019,spread:.143,twist:.345,bend:.249,carry:-.118,drop:.177},
      L:{pitch:.068,spread:.111,twist:.396,bend:.181,carry:-.105,drop:.229}
    };
    b.Neck.position.y+=.012/body.scale.y;
    b.Head.position.y+=.012/body.scale.y;
    for(const j of arms){
      j.rest=restArms[j.name];
      j.arm.position.x+=j.d*.027/body.scale.y;
      j.arm.position.y-=.002/body.scale.y;
      j.elbow.position.multiplyScalar(1.132);
      j.wrist.position.multiplyScalar(forearmScale);
      j.seam=j.silk.position.clone().multiplyScalar(forearmScale);
      // Use the palm and middle knuckle together to orient the relaxed hand.
      const along=j.wrist.position.clone().normalize();
      const middle=b["Finger"+j.name+"3"].position.clone().add(j.hand.position).normalize();
      const palm=j.hand.position.clone().normalize().lerp(middle,.64).normalize();
      j.relaxed=new T.Quaternion().setFromAxisAngle(along,j.d*.09)
        .multiply(new T.Quaternion().setFromUnitVectors(palm,along));
    }
    // The waist, weighted braid, sleeve and falling tip have independent
    // response times. Integrate underdamped springs in actor space, in
    // seconds, so a turn continues to pull the cloth after the feet stop.
    const spring=()=>({x:0,v:0}),crossStep=spring();
    for(const j of arms){
      j.fold={pitch:spring(),spread:spring(),yaw:spring(),flare:spring(),x:b["Robe"+j.name].position.x};
      j.tail={pitch:spring(),spread:spring(),yaw:spring()};
      j.sleeve={x:spring(),z:spring(),tipX:spring(),tipZ:spring()};
    }
    let clothCold=true,clothDt=0,clothYaw=0,wind=0,drift=0,spin=0;
    function follow(f,goal,freq,loss=.68){
      if(clothCold){f.x=goal;f.v=0;}
      else if(clothDt>0){
        // Exact damped response to a step. The layer remains bounded
        // across the long frame after asset upload, without substeps.
        const k=freq*loss,w=freq*Math.sqrt(1-loss*loss),e=exp(-k*clothDt);
        const a=e*cos(w*clothDt),q=e*sin(w*clothDt)/w,x=f.x-goal;
        f.x=goal+a*x+q*(f.v+k*x);
        f.v=a*f.v-q*(freq*freq*x+k*f.v);
      }
      return f.x;
    }
    const handRest=new T.Quaternion();
    function poseArm(j,pitch,spread,twist,bend,carry,protract,lift,drag,rest){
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
      // Give the hanging edge clearance at the hip without lifting the arm.
      silk.position.copy(j.seam);
      silk.position.x+=d*(d<0 ? .035 : .047)*rest/body.scale.y;
      silk.position.z-=(d<0 ? .03 : .038)*rest/body.scale.y;
      // The trailing side of a bell sleeve falls behind the wrist when
      // the arm drops. Give it clearance before the fingers arrive.
      const m=j.sleeve;
      const low=smooth(.15,.88,rest);
      silk.position.z-=.035*low/body.scale.y;
      silk.position.x+=d*.004*low/body.scale.y;
      const vx=clothCold||!clothDt?0:clamp((aimVec.x-m.lastX)/clothDt,-8,8);
      const vz=clothCold||!clothDt?0:clamp((aimVec.z-m.lastZ)/clothDt,-8,8);
      m.lastX=aimVec.x;m.lastZ=aimVec.z;
      aimVec.x+=d*(.177+.105*rest);aimVec.y-=.63+.54*raised;aimVec.z-=drag+.075*raised;
      aimVec.normalize();
      aimVec.x=mix(aimVec.x,follow(m.x,aimVec.x-.023*vx-.116*drift,29,.77),.69);
      const trail=follow(m.z,aimVec.z-.031*vz-.123*wind+d*.094*spin,28,.76);
      aimVec.z=min(aimVec.z+.007+.29*(1-low),mix(aimVec.z,trail,.65));
      hinge.setFromUnitVectors(down,aimVec.normalize()).multiply(j.drape);
      silk.quaternion.copy(local).invert().multiply(hinge);
      const dx=follow(m.tipX,d*(.069-.057*rest)-.042*vx-.146*drift,17,.62);
      const dz=follow(m.tipZ,.095-.67*drag-.052*vz-.29*wind+d*.239*spin,16,.56);
      aimVec.set(dx,-1,min(dz,.104-.67*drag+.51*(1-low))).normalize();
      local.setFromUnitVectors(down,aimVec);
      cuff.quaternion.copy(hinge).invert().multiply(local);
    }
    function update(s,elevation,sockets){
      const p=s.player,t=s.time,g=p.gesture,a=p.swing,aim=s.aim&&!s.aim.cancel?s.aim:null;
      if(prev.p!==p||t<prev.t||hypot(p.x-prev.x,p.z-prev.z)>5){
        clothCold=true;
        prev.p=p;prev.t=t;prev.distance=p.travel;
        Object.assign(transition,{source:null,action:0,ward:0,from:0,cut:null,gaze:0,at:-1});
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
      const skill=aim?(typeof Rift!=="undefined"?Rift.skills?.[spell]:null):g?.cue?.sk;
      const delay=max(0,skill?.delay??plan?.[0]??0);
      const interval=spell===1?skill?.interval??plan[1]:0;
      const num=spell===1?skill?.hits??plan[2]:1,span=interval*(num-1);
      const shot=interval?clamp(floor((age-delay+1e-8)/interval),0,num-1):num-1;
      const swing=!aim&&a&&a.at>=(g?.at??-Infinity)&&t>=a.at?a:null;
      // The stars already belong to the field. Movement can leave the
      // conducting pose at any time after the first stroke, without
      // resuming it when the stick or a new aim is released.
      if(transition.cut!==g)transition.cut=null;
      if(g?.spell===7&&(aim||swing||stunned||p.roll>0||moving&&age>=delay+.14))transition.cut=g;
      const source=aim||swing||(plan&&transition.cut!==g?g:null);
      let action=0,ward=0,aimYaw=heading,guidance=0;
      // Retain the last actually rendered pose on an interruption. This also
      // covers a cancelled drag, a cast during recoil, and a new auto-attack
      // exactly on the first star. A held gesture continues on release.
      if(transition.source!==source){
        const held=source&&source===g&&transition.source?.i===spell;
        transition.from=held?0:transition.action;
        transition.focus=held?0:transition.ward;
        const rolling=p.roll>0&&transition.source?.spell===7;
        transition.at=t;transition.source=source;
        transition.duration=swing?min(.21,.91*swing.delay):source?min(.13,.66*delay):rolling?.066:.17;
        outgoing.set(pose);
      }
      if(swing){
        const wind=max(.03,swing.delay),follow=clamp(swing.period-wind,.115,.43);
        action=phrase(swing.side<0?"backhand":"push",t-swing.at,0,wind,0,follow);
        aimYaw=swing.yaw;
      }else if(plan&&source){
        const elapsed=aim?0:age;
        const hold=aim?aim.poseTime??t-aim.since:g.poseTime??g.held??0;
        const period=spell===7?max(0,skill?.interval??plan[1]):0;
        const rain=period*max(0,(skill?.hits??plan[2])-1);
        action=phrase(spell,elapsed,hold,max(.03,delay),span+rain,plan[3]);
        if(action&&rain>0&&elapsed>delay)guidance=conduct(elapsed-delay,rain,period);
        if(spell===1&&num>1&&interval>0&&action){
          const beats=clamp((elapsed-delay)/interval,0,num-1);
          const recoil=.5-.5*cos(tau*beats),sweep=smooth(0,num-1,beats);
          pose[0]+=.12*sweep;pose[6]-=.08*sweep;pose[17]+=.08*sweep;
          pose[8]+=.17*recoil;pose[10]+=.265*recoil;
          pose[19]-=.044*recoil;pose[20]+=.102*recoil;
        }
        if(spell===3)ward=action;
        aimYaw=aim?spell===3?heading:atan2(aim.x-p.x,aim.z-p.z):g.yaw??heading;
      }
      if(transition.from>0){
        const blend=smooth(0,max(.001,transition.duration),t-transition.at);
        const before=transition.from*(1-blend),after=action*blend;
        action=before+after;
        if(before>0)for(let i=0;i<pose.length;i++)pose[i]=mix(outgoing[i],pose[i],after/action);
        ward=mix(transition.focus,ward,blend);
        if(blend>=1)transition.from=0;
      }
      transition.action=action;transition.ward=ward;
      transition.gaze=mix(transition.gaze,guidance,1-exp(-22*dt));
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
      // Move the centre of mass before extending the hand. A moving cast
      // leaves leg timing to the stride and puts the weight in the shoulders.
      const free=1-action,ground=(1-run)*(1-tuck),stance=action*ground;
      // Stand over the back leg. Release the pose into each gait or gesture
      // without adding time to a cast or attack.
      const atRest=ground*free*(1-stunned),poise=atRest*(1-impact);
      const turn=pose[0]*action-.083*ground*free,press=pose[1]*action,bank=pose[2]*action;
      const drive=foot*stride*(1-.71*action),reach=action*clamp(pose[5]/1.53);
      const shift=pose[4]*stance,sink=pose[3]*stance;
      b.Hips.position.copy(home);
      b.Hips.position.x+=ratio*(.008*idle*free+.014*run*lift-.024*turn*ground+.029*poise);
      b.Hips.position.y+=ratio*(.004*rhythm+.024*run*abs(foot)-.052*tuck-sink);
      b.Hips.position.z+=ratio*shift;
      b.Hips.rotation.set(.036+.127*run+.4*tuck+.18*press,.092*drive+.145*turn,.035*run*lift-.013*ground,"YXZ");
      b.Spine.rotation.set(.017+.013*idle-.037*poise+.068*run+.285*tuck-.18*impact+.33*press,
        .287*turn-.038*drive+.114*poise,.087*impact-.014*idle+.31*bank+.008*poise,"YXZ");
      b.Chest.rotation.set(-.056-.034*poise+.49*press+.18*tuck,.568*turn+.095*drive+.154*poise,.69*bank-.043*poise,"YXZ");
      b.Neck.rotation.set(.018+.027*poise-.051*action-.048*run-.26*press,.042*sin(.7*t)-turn*.36-.052*drive-.15*poise,-.026*(1-run)+.022*poise-.3*bank,"YXZ");
      b.Head.rotation.set(.006+.011*rhythm+(.022+.011*idle)*atRest-.049*poise+.54*stunned+.039*action+.078*transition.gaze-.118*run-.27*press+.23*tuck-lean*action,
        -.46*turn-.051*drive-.13*poise,.026*sin(.89*t)-.36*bank,"YXZ");
      if(dt>0||clothCold){
        clothDt=dt;
        const speed=clamp(step/(6*max(.001,dt)),0,1.28)*(1-tuck);
        wind=speed*cos(heading-yaw);
        drift=speed*sin(heading-yaw);
        const headingCloth=yaw+.43*turn;
        spin=clothCold?0:clamp(angle(headingCloth-clothYaw)/(7*dt),-1,1)*(1-tuck);
        clothYaw=headingCloth;
      }else clothDt=0;
      const lateral=max(abs(strafe),follow(crossStep,abs(strafe),26,.82));
      b.Knot.rotation.set(.064*idle+.13*run*sin(phase-.47),-.19*turn,.16*run*foot);
      b.Tail.rotation.set(.105*sin(2.3*t)+.43*run+.24*tuck-.52*press,-.46*turn,.22*run*sin(phase-.61)-.34*bank);
      for(const j of arms){
        const {name:suffix,d}=j,travel=d*foot*run;
        const forward=max(0,stride),cycle=d*lift,carry=max(0,cycle),load=.237*max(0,-cycle)**4;
        // Flex on the passing stride, then let the ankle settle through
        // heel, sole and toe. Side and back steps keep their shorter reach.
        const thigh=-.19*run-.69*d*foot*stride-1.28*tuck
          +forward*(-.222+.118*d*foot-.12*cycle-.065*cycle*cycle-.48*load);
        const knee=.081+.13*run+1.24*tuck+.57*carry*(run-forward)
          +forward*(.189+load-.079*min(0,cycle)+.94*carry**1.6+.46*max(0,-d*foot)*max(0,cycle+.3));
        const plant=.4-.46*d*sin(phase-.42)+.09*cycle;
        const ankle=mix(-.074-.31*carry*run+.16*run*d*foot,plant-.163-thigh-knee,forward)-.23*tuck;
        // Keep each boot planted while the hips drive forward or sink. Solve
        // in the sagittal plane with the two measured bind lengths and the
        // existing boot heading. Crossfade to the actual gait during motion.
        const {upperLeg,lowerLeg,thighZero,shinZero}=j;
        const ahead=-.083*d-shift+.11*d*b.Hips.rotation.y;
        const drop=upperLeg+lowerLeg-.014-sink;
        const arc=Math.acos(clamp((ahead*ahead+drop*drop-upperLeg*upperLeg-lowerLeg*lowerLeg)/(2*upperLeg*lowerLeg),-1,1));
        const stepAngle=atan2(ahead,drop)+atan2(lowerLeg*sin(arc),upperLeg+lowerLeg*cos(arc));
        const hipPitch=thighZero-stepAngle-b.Hips.rotation.x;
        const kneePitch=arc-thighZero+shinZero;
        b["Thigh"+suffix].rotation.set(mix(thigh,hipPitch,ground),.055*d+.18*strafe,
          .045*d-.044*poise+.394*d*foot*strafe+(.073+.047*d)*turn*ground-.008*idle*ground,"YXZ");
        b["Shin"+suffix].rotation.set(mix(knee,kneePitch,ground),0,0);
        b["Boot"+suffix].rotation.set(mix(ankle,-hipPitch-kneePitch-b.Hips.rotation.x,ground),.047*d+(d>0?.16:0)*poise,0);
        b["Toe"+suffix].rotation.x=-.19*carry*run;
        // Preserve the free split over a rising knee while the rest of
        // the train lags behind pelvis travel. The leading fold lifts
        // first, then the weighted lower seam catches the air.
        const hem=ground*(clamp(-hipPitch-.07,0,.75)+(d>0?.23*max(0,turn):0))
          +run*(d>0?.62:.39)*clamp(-thigh);
        const f=j.fold,h=j.tail;
        const pull=.069*travel+.17*tuck-.52*hem+(d<0?-.09:.018)*poise;
        const fold=follow(f.pitch,.052+.337*wind+pull,19.6,.79);
        const side=follow(f.spread,d*(.156*run+.30*hem+.12*sink)+.122*spin-.108*drift-d*(d<0?.025:.07)*poise,24,.82);
        const twistCoat=follow(f.yaw,.033*d*rhythm-.106*turn-.18*spin,20);
        // The knees gather the train on the return half of a tumble.
        // During a crouch the waist settles, but the braid meets the floor.
        const gathered=smooth(.34,.64,roll)*(1-smooth(.75,.97,roll));
        const skirt=mix(fold,-.84,gathered)+1.47*sink;
        // Ease the two front panels past the thighs. On the left the
        // seam has to close again just before the lowered palm passes it.
        const brace=smooth(0,.027,sink),liftHem=smooth(0,.71,tuck);
        const openStep=.36*max(0,lift-.23)*run+2.78*run*(1-run)*max(0,wind);
        const clearance=d<0?max(run,brace):max(.9*brace,openStep);
        const gather=max(clearance,1.48*liftHem);
        const foldIn=d>0?.038*poise:0;
        const easeArm=1-(d>0?1:.4)*smooth(.43,.92,poise);
        const flare=d*(.089*max(gather,follow(f.flare,gather,d<0?23:32,.75))*easeArm+.036*lateral);
        // A knee crossing into a side step pushes only its own panel.
        const gusset=max(d*side+.167*lateral,.45*max(0,foot*strafe)+.1*lateral-.36*(1-lateral)**2);
        b["Robe"+suffix].position.x=f.x+flare/body.scale.y;
        b["Robe"+suffix].rotation.set(skirt,twistCoat,d*(gusset+.142*gathered+.084*tuck)-foldIn,"YXZ");
        b["Edge"+suffix].rotation.set(
          follow(h.pitch,.048+.166*wind+.137*run*sin(phase+.14+d)+.04*idle-.12*hem+.21*(fold-.052),14.2,.55)+.38*gathered,
          follow(h.yaw,-.115*turn-.231*spin+.61*twistCoat,13,.63),
          follow(h.spread,.041*d*rhythm+.118*d*ward-.16*bank+.177*spin-.13*drift+.29*side,12,.56),"YXZ");
        const right=d<0,i=right?5:11,rest=j.rest;
        // The book floats on its own. Both arms settle down beside the coat.
        const pump=-d*(sin(phase-.13)*stride+.23*strafe*lift);
        const elbowBack=(right?.237:.54)*pump;
        const pitch=mix(mix(rest.pitch,(right?.267:.181)+1.145*elbowBack,run)+.015*rhythm,pose[i]-lean+.14*run,action)+.82*tuck;
        const spread=mix(mix(rest.spread,.439-.055*elbowBack,run)+.008*(right?idle:rhythm),pose[i+1],action)+.17*tuck;
        const twist=mix(mix(rest.twist,.455+.152*elbowBack,run),pose[i+2],action)+.31*tuck;
        const bend=mix(mix(rest.bend,1.069+.386*elbowBack,run)+.009*(right?idle:-rhythm),pose[i+3],action)+1.24*tuck;
        const protract=.026-.043*poise+.17*clamp(pitch/1.5)-.055*action*d*turn;
        const liftArm=.036-rest.drop*poise+.067*run*free+.19*clamp((pitch+spread-.75)/1.71);
        const forearm=mix(mix(-.09,rest.carry,poise),pose[i+4],action);
        poseArm(j,pitch,spread,twist,bend,forearm,protract,liftArm,
          .18*run+.053*d*run*lift+.017*rhythm+.076*action-.054*d*turn+(right?.28:.46)*poise,poise);
        j.wrist.rotation.set(mix(-.03-.08*run,pose[i+5],action),-.138*d+.19*turn,.041*d*rhythm+.106*d*reach);
        j.hand.rotation.set(.057-.057*reach,.034*turn,.071*d);
        j.wrist.quaternion.slerp(j.relaxed,poise);
        j.hand.quaternion.slerp(handRest,poise);
      }
      clothCold=false;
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
      const pagePose=a&&a.at>=(g?.at??-Infinity)?a:g;
      if(pagePose&&pagePose.at>page.last){
        page.last=pagePose.at;
        const lead=pagePose===a?a.delay:pagePose.cue?.sk?.delay??schedules[pagePose.spell]?.[0];
        if(lead!=null&&s.weapon!=="blade"&&pagePose.spell!==3&&pagePose.at+lead+.22>=t){
          const start=max(page.end,pagePose.at+.32*lead);
          page.queued={start,end:start+clamp(lead+.22,.27,.48)};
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
      // Transform about the glyph during the ward exchange. The star grows
      // from the collapsing book, then folds back into it on recovery.
      const bookSize=.65*(1-.96*smooth(.055,.5,pendulum));
      book.scale.setScalar(bookSize);
      book.position.set(mix(-.443-(.127+.012*rhythm)*poise-.109*run,pose[17],action),
        mix(.989+.149*poise+.023*idle+.031*run*lift,pose[18]+.009*rhythm,action),
        mix(.603-.139*poise+.016*rhythm+.114*run,pose[19]+.078*run,action));
      book.rotation.set(mix(.286+.034*poise,pose[20],action),mix(-.22-.042*poise,pose[21],action),mix(.058*sin(t*1.62)-.046*poise,pose[22],action),"YXZ");
      folio.material.emissive.setRGB(.145+.22*action,.109+.2*action,.082+.31*action);
      // An open hand controls the suspended handle without intersecting it.
      wand.scale.setScalar(.86*(.04+.96*smooth(.5,.93,pendulum)));
      wand.position.copy(holder).add(v.set(-.205+.056*reach,-.089+.123*reach+.023*idle,.18+.12*reach));
      wand.position.lerp(v.set(-.516,.934,.415),.71*run*free);
      wand.rotation.set(.16+1.14*reach-.055*turn+.24*ward,-.59*turn,
        .24+.048*idle-.37*turn+.026*reach,"YXZ");
      wand.translateY(.033+.023*reach);
      wand.position.lerp(book.position,1-smooth(.5,.91,pendulum));
      sway(dt,t);
      pendant.material.emissive.setRGB(.123+.16*action,.127+.28*action,.142+.31*action);
      book.updateMatrixWorld(true);wand.updateMatrixWorld(true);
      origin.position.set(0,.067,.003).applyMatrix4(book.matrix);
      if(pendulum)origin.position.lerp(v.set(0,.539,0).applyMatrix4(wand.matrix),pendulum);
      origin.updateMatrixWorld(true);
      weave(t,action,book.visible);thread(t,action,wand.visible);
      base.copy(holder).applyMatrix4(scale.matrixWorld);
      origin.getWorldPosition(point);
      const trail=sockets.swing?.trail;
      if(trail&&action>.2&&trail.at(-1)?.t!==t){
        trail.push({t,base:base.toArray(),tip:point.toArray()});
        if(trail.length>35)trail.shift();
      }
      if(g?.cue&&plan&&!aim&&age<=delay+span+plan[3]){
        const tip=point.toArray(),cue=sockets.gesture.cue;
        cue.gatherPoint=tip;sockets.gesture.hand=tip;
        if(age+1e-8>=delay){
          cue.origin??=tip;cue.hand??=tip;
          const origins=cue.origins??=[];
          while(origins.length<=shot)origins.push(tip);
        }
      }
    }
    return combatRunner(actor,update,palm);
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
