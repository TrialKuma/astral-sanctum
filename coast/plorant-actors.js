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
    const turnPage=leaves(T,folio),sway=fitPendant(T,wand,pendant);
    const prev={p:null,x:0,z:0,t:0,distance:0};
    const page={start:-1,end:-1,idle:3.7,last:-Infinity,queued:null};
    const holder=new T.Vector3(),point=new T.Vector3(),base=new T.Vector3(),inverse=new T.Matrix4();
    const v=new T.Vector3();
    let yaw=0,walk=0,phase=0;
    function fingertips(spell){
      const left=spell===3||spell===4||spell===6;
      return point.setFromMatrixPosition((left?b.HandL:b.HandR).matrixWorld)
        .lerp(v.setFromMatrixPosition((left?b.FingerL3:b.FingerR3).matrixWorld),.72);
    }
    function palm(_dx,_dz,spell){
      return (schedules[spell]?fingertips(spell):origin.getWorldPosition(point)).toArray();
    }

    // Move the covers along a free arc around the shoulders. Track the same
    // arc through a turn, even between the two jambs of a doorway.
    const nearby=[];
    let folioBearing=0,folioField=null;
    function shelterBook(field,sn,cs,size,dt){
      const site=field?.plot,p=field?.local;
      if(!site||!p||!book.visible){folioField=null;return;}
      const s=sn*site.c-cs*site.s,c=cs*site.c+sn*site.s,at=book.position;
      const x=(at.x*c+at.z*s)*size,z=(at.z*c-at.x*s)*size;
      const radius=book.scale.x*size*.56,dist=hypot(x,z),target=atan2(x,z);
      const start=folioField===site?folioBearing:target;
      let arm=dist,height=at.y*size,count=0;
      for(const b of site.plan.blocks){
        const top=b.y+b.h-p.y;
        if(top<.86||b.y-p.y>2.6)continue;
        const w=b.w*.5,d=b.d*.5,u=b.x-p.x,v=b.z-p.z;
        if(abs(u)>w+2.8||abs(v)>d+2.8)continue;
        if(top<=1.68){
          // Clear the raised ends of the balustrade with the lower cover.
          const edge=max(abs(x-u)-w,abs(z-v)-d);
          height+=max(0,top+.49-height)*smooth(radius+.51,radius,edge);
          continue;
        }
        const dx=u-clamp(u,-w,w),dz=v-clamp(v,-d,d),gap=hypot(dx,dz);
        if(gap<.0001||gap>=dist+radius+.46)continue;
        const room=smooth(1.48,min(2.44,dist+radius+.46),gap);
        arm=min(arm,mix(.95,dist,room));
        nearby[count++]=dx;nearby[count++]=dz;nearby[count++]=gap;
      }
      if(!count&&!folioField&&height===at.y*size)return;
      const hx=arm*sin(start),hz=arm*cos(start);
      let lo=-tau,hi=tau,back=-tau,ahead=tau;
      for(let i=0;i<count;i+=3){
        const dx=nearby[i],dz=nearby[i+1],gap=nearby[i+2];
        if(gap>=arm*1.23+radius)continue;
        // At a close corner take the tangent from the book's side of the
        // post. This leaves room to follow a narrow aisle beside a wall.
        let nx=dx,nz=dz,clear=gap;
        if(dx&&dz&&max(abs(dx),abs(dz))<1.27){
          const bx=dx>0?max(0,dx-hx):min(0,dx-hx),bz=dz>0?max(0,dz-hz):min(0,dz-hz);
          const norm=hypot(bx,bz);
          if(norm>.0001){nx=bx;nz=bz;clear=(bx*dx+bz*dz)/norm;}
        }
        const dir=angle(atan2(nx,nz)-start),reach=(clear-radius)/arm;
        // Continue acos on its tangent at .75 to lead into contact smoothly.
        const arc=reach>.75?max(0,.723-(reach-.75)*1.51):Math.acos(max(-1,reach));
        const first=dir>0?dir:dir+tau;
        if(first-tau+arc>lo){lo=first-tau+arc;back=lo-2*arc;}
        if(first-arc<hi){hi=first-arc;ahead=hi+2*arc;}
      }
      if(lo>hi)lo=hi=ahead<-back?ahead:back;
      const mid=(lo+hi)*.5,goal=angle(target-start-mid);
      const wish=abs(goal)>2.91&&goal*mid>0?-goal:goal;
      const step=clamp(mid+wish,-9.7*dt,9.7*dt);
      const steer=clamp(step,lo,hi),limit=folioField===site?dt*14:tau;
      const bearing=start+clamp(steer,-limit,limit),turn=angle(bearing-target);
      folioField=count||abs(turn)>1e-6?site:null;folioBearing=angle(bearing);
      if(abs(turn)<1e-6&&height===at.y*size&&arm===dist)return;
      const along=cos(turn)*arm/dist,across=sin(turn)*arm/dist;
      at.set(at.x*along+at.z*across,height/size,at.z*along-at.x*across);
      book.updateMatrixWorld(true);
    }
    // The cover can meet a wall before the player reaches its threshold.
    // Work in metres relative to the hinge and keep the authored height,
    // orientation and orbit radius, even through a turn in the doorway.
    let atDoor=null,bookAngle=0;
    function passBook(s,sn,cs,size,dt){
      const homes=s.dwelling&&!s.reach?.active&&!s.court?.inside&&book.visible&&typeof Coast!=="undefined"&&Coast.homes;
      if(!homes){atDoor=null;return;}
      const p=s.player,room=s.dwelling.current,at=book.position;
      let a,u,v,jamb,outer,inner,margin,best=Infinity;
      for(const lot of homes.near(p.x,p.z)){
        if(room&&room!==lot)continue;
        const k=lot.k,b=lot.spec,X=p.x-lot.x,Z=p.z-lot.z;
        const side=X*lot.c-Z*lot.s,depth=X*lot.s+Z*lot.c;
        const x=side-lot.door*k,z=depth-b.hinge*k,half=b.jamb*k;
        const ahead=depth-b.d*k,back=b.id*k-depth;
        if((!room&&z<-.02)||ahead>3.1||back>4.15)continue;
        const wall=lot.roofline;
        const edge=wall?abs((p.x-wall.x)*lot.c-(p.z-wall.z)*lot.s)-wall.w:abs(side)-b.w*k;
        if(edge>2.65)continue;
        const d=max(0,abs(x)-half)**2+ahead*ahead;
        if(d>=best)continue;
        best=d;a=lot;u=x;v=z;jamb=half;outer=z-ahead;inner=z+back;margin=edge;
      }
      if(!a){atDoor=null;return;}
      const b=a.spec;
      const turn=sn*a.c-cs*a.s,front=cs*a.c+sn*a.s;
      const x=(at.x*front+at.z*turn)*size,z=(at.z*front-at.x*turn)*size;
      const radius=book.scale.x*size*.55+.021,reach=hypot(x,z),wish=atan2(x,z);
      if(!(reach>.001)){atDoor=null;return;}
      // A single leaf folds farther into the room than paired doors.
      const rear=b.lift?inner:-jamb*(b.single?2:1),edge=max(.03,jamb-radius-.068);
      const lane=1-smooth(jamb-.23,jamb+.46,abs(u));
      const startDepth=b.single&&(b.right?u+x<0:u+x>0)?inner:rear;
      const zone=smooth(radius+1.45,radius+.42,max(v+z-outer,startDepth-v-z));
      const guide=lane*zone*smooth(.12,.71,abs(front));
      const axis=Math.asin(clamp((clamp(u+x,-edge,edge)-u)/reach,-1,1));
      let target=wish+guide*angle((z>0?axis:PI-axis)-wish);
      if(v>outer&&abs(u)>jamb+.05&&v+z<outer+radius)
        target=Math.sign(x||1)*Math.acos(clamp((outer+radius-v)/reach,-1,1));
      const start=atDoor===a?bookAngle:target;
      let next=start+clamp(angle(target-start),-11*dt,11*dt);
      function clear(t){
        const U=u+reach*sin(t),V=v+reach*cos(t);
        const delta=max(0,V-outer,inner-V),gap=max(0,jamb-.045-abs(U));
        if(gap*gap+delta*delta<radius*radius)return false;
        if(v>outer&&V<outer+radius&&abs(u)>jamb+.05)return false;
        if(v<inner&&V>inner-radius&&abs(u)>jamb+.05)return false;
        if(!b.lift&&V<radius&&V>rear-radius){
          // Stay on the player's side of each leaf, clear of the pocket
          // between its back and the wall when the player turns around.
          if(!b.right&&(u>-jamb?U+jamb:abs(U+jamb))<radius+.063)return false;
          if((!b.single||b.right)&&(u<jamb?jamb-U:abs(U-jamb))<radius+.063)return false;
        }
        return true;
      }
      // When turning at the sill, stay on the nearest free arc until
      // the wall or the folded leaf clears the returning book.
      if(!clear(next)){
        const dir=angle(target-start)>=0?1:-1;
        for(let i=1;i<=72;i++){
          const d=i*PI/72*dir;
          if(clear(next+d)){next+=d;break;}
          if(clear(next-d)){next-=d;break;}
        }
      }
      if(margin>1.37){
        const blend=smooth(1.37,2.65,margin);
        const goal=next+blend*angle(wish-next);
        next=atDoor===a?start+clamp(angle(goal-start),-12*dt,12*dt):goal;
      }
      const delta=angle(next-wish);
      if(abs(delta)<.00001){atDoor=null;return;}
      atDoor=a;bookAngle=angle(next);
      const along=cos(delta),across=sin(delta);
      at.set(at.x*along+at.z*across,at.y,at.z*along-at.x*across);
      book.updateMatrixWorld(true);
    }
    const schedules={
      1:[.18,.09,3,.28],3:[.17,0,1,.43],4:[.20,0,1,.48],5:[.14,0,1,.42],6:[.18,0,1,.46],7:[.36,.19,6,.36]
    };
    // A released cast can outlast its pose. Keep its own hand and beat even
    // when the other hand or the pendulum begins an attack on that frame.
    function sampleCast(g,age,sockets){
      const spell=g.spell,plan=schedules[spell];
      if(!plan||age<0)return;
      const skill=g.cue.sk,delay=max(0,skill?.delay??plan[0]);
      const interval=spell===1?skill?.interval??plan[1]:0;
      const num=spell===1?skill?.hits??plan[2]:1;
      if(age>delay+interval*(num-1)+plan[3])return;
      const tip=fingertips(spell).toArray(),cue=sockets.gesture.cue;
      cue.gatherPoint=tip;sockets.gesture.hand=tip;
      if(age+1e-8<delay)return;
      cue.origin??=tip;cue.hand??=tip;
      const origins=cue.origins??=[];
      const shot=interval?clamp(floor((age-delay+1e-8)/interval),0,num-1):num-1;
      while(origins.length<=shot)origins.push(tip);
    }
    // Block the spine, casting hand, counter-hand and floating folio separately.
    // Torso: turn, pitch, bank, knee sink, drive (metres). Arms: shoulder pitch,
    // spread, twist, elbow flexion, carry, wrist. Folio: XYZ and pitch/yaw/roll.
    // Each row marks the held preparation, contact or follow-through.
    const gestures={
      // Press the palm forward, then let the index lead a low inward cut.
      push:[
        [-.19,-.033,-.02,.016,-.022, .18,.35,.76,1.36,-.17,.13, .11,.33,.44,.42,-.08,.09, -.58,1.045,.63,.34,-.29,.09],
        [.31,.065,.026,.023,.036, 1.27,.438,.51,.159,-.05,.11, -.21,.45,.37,.28,-.05,.09, -.638,.946,.879,.11,-.14,-.078],
        [.42,.077,.044,.029,.043, 1.045,.31,.79,.37,-.14,.035, -.28,.53,.36,.21,.02,.06, -.484,.89,.925,.026,.044,-.18]
      ],
      // Lead the return stroke with the elbow, then open the hand up and out.
      backhand:[
        [.35,.06,.044,.028,.017, .46,.28,.85,1.31,-.21,.055, -.11,.44,.43,.38,-.04,.07, -.597,.953,.72,.12,-.063,-.13],
        [-.205,-.047,-.048,.014,-.019, 1.55,.566,.54,.226,-.026,.16, .35,.39,.55,.63,-.12,.09, -.663,.989,.833,.21,-.32,.089],
        [-.32,-.072,-.067,.01,-.024, 1.74,.815,.5,.249,-.012,.105, .37,.46,.47,.55,-.1,.07, -.835,1.148,.756,.41,-.49,.32]
      ],
      // Draw a heartstring against the open left hand. Stay over the front
      // foot for all three contacts, with just the fingers marking each one.
      1:[
        [-.39,-.079,-.062,.028,-.052, .12,.64,.74,1.84,-.14,.14, .51,.37,.58,.84,-.09,.11, -.656,1.073,.645,.41,-.36,.16],
        [.49,.11,.043,.037,.066, 1.68,.535,.43,.089,-.034,.109, -.32,.73,.33,.31,.03,.08, -.591,.982,.882,.14,-.06,-.11],
        [.56,.154,.061,.048,.083, 1.44,.51,.51,.25,-.075,.027, -.44,.81,.29,.29,.02,.064, -.571,.88,1.046,-.024,.08,-.17]
      ],
      // The star unfolds between the palms. Lead with it, then open the other
      // sleeve to its full span as the weight drops into the ward.
      3:[
        [.074,-.049,.027,.014,-.023, .58,.41,.87,1.4,-.22,.14, .45,.39,.82,1.36,-.19,.13, -.48,1.17,.595,.32,-.23,.03],
        [-.09,.091,-.03,.056,.026, .44,1.16,.4,.36,.045,.091, 1.48,1.025,.47,.23,.042,.096, -.55,1.065,.58,.26,-.14,.12],
        [-.17,.197,-.046,.093,.048, .20,1.31,.31,.17,.04,.052, .92,1.20,.34,.19,.05,.081, -.62,.965,.53,.18,-.21,.17]
      ],
      // The left hand cuts across the target. The right folds in to balance it.
      4:[
        [.31,.063,.049,.036,.017, .36,.28,.76,.96,-.18,.052, .19,.72,.36,1.23,-.093,.13, -.51,.958,.763,.18,.03,-.21],
        [-.445,.061,-.078,.043,.043, .21,.63,.48,1.52,-.092,.15, 1.69,.90,.43,.083,-.023,.122, -.669,1.092,.766,.24,-.33,.29],
        [-.697,-.034,-.104,.018,.023, .31,.95,.29,1.78,-.035,.12, 1.19,.225,.59,.285,-.138,.06, -.88,1.307,.547,.58,-.71,.58]
      ],
      // Sweep the right hand outward and draw the mind threads back toward the tome.
      5:[
        [-.28,-.052,-.041,.024,-.031, .32,.68,.62,1.42,-.12,.12, .29,.42,.54,.68,-.08,.09, -.62,1.04,.68,.32,-.28,.11],
        [.38,.082,.038,.034,.048, 1.56,.48,.46,.14,-.04,.11, -.26,.64,.35,.31,.02,.08, -.56,.96,.86,.15,-.11,-.09],
        [.18,.045,.021,.028,.019, .88,.34,.74,.92,-.15,.06, -.18,.51,.42,.44,-.04,.07, -.52,.99,.78,.22,-.18,-.04]
      ],
      // Raise the open left hand and clench sharply to constrict all linked pathways.
      6:[
        [.24,.048,.038,.028,.012, .34,.32,.72,1.04,-.16,.06, .38,.66,.41,1.18,-.08,.14, -.54,.98,.74,.21,-.04,-.16],
        [-.36,.074,-.064,.046,.038, .24,.58,.46,1.46,-.09,.13, 1.62,.76,.38,.12,-.02,.13, -.68,1.12,.79,.28,-.35,.26],
        [-.22,.032,-.042,.031,.018, .29,.48,.58,1.28,-.12,.09, .94,.42,.56,.88,-.11,.08, -.61,1.05,.71,.25,-.24,.18]
      ],
      // Lift the call high and hold the long silhouette before the downbeat.
      7:[
        [-.32,-.098,-.068,.034,-.049, 1.27,.8,.34,1.21,-.045,.145, .28,.48,.54,.82,-.092,.12, -.775,1.124,.778,.4,-.46,.13],
        [-.121,-.119,-.067,.006,-.027, 2.84,.445,.23,.087,-.022,.118, -.12,.76,.22,.32,.057,.076, -.782,1.371,.766,.27,-.43,-.19],
        [.49,.154,.069,.064,.073, 1.395,.57,.43,.214,-.075,.042, -.37,.79,.29,.37,.045,.055, -.621,.882,.984,-.119,.091,-.216]
      ]
    };
    const pose=new Float32Array(23),outgoing=new Float32Array(23);
    const transition={source:null,action:0,ward:0,at:-1};
    function phrase(key,time,held,delay,span,tail){
      const [load,hit,pass]=gestures[key],end=delay+span;
      // A tap may have just seven frames to reach contact. Blend preparation
      // and extension in parallel so a tap takes one arc from rest. A longer
      // aim naturally uses the entire drawn pose, with no reset on release.
      const prime=smooth(0,key===7?.26:.18,held+.66*time);
      const strike=smooth(0,delay,time);
      const active=mix(prime,1,strike);
      const weight=active*(1-smooth(end+tail*.22,end+tail,time));
      if(!weight)return 0;
      const u=strike/active,bow=u*(1-u);
      const body=u+.31*bow,upper=u+.14*bow,lower=u-.49*bow,prop=u-.79*bow;
      const land=key===7?delay:end,beat=(time-land)/tail;
      const torso=smooth(0,.45,beat),limbs=smooth(.03,.53,beat);
      for(let i=0;i<pose.length;i++){
        const arm=i<11?i-5:i-11;
        const front=i<5?body:i>=17?prop:arm<3?upper:lower;
        pose[i]=mix(mix(load[i],hit[i],front),pass[i],i<5?torso:limbs);
      }
      // Send the folio a little wider on the lift to clear the bell sleeve.
      pose[17]-=.34*(1-active);
      pose[19]+=(key===7?.42:.19)*(1-active);
      if(key==="backhand")pose[6]-=.38*(1-active);
      // Bending the elbows before the shoulders lower keeps the hands clear
      // of the page and gives the return a different arc from the attack.
      const fold=smooth(.31,.84,(time-end)/tail);
      pose[8]+=.67*fold;pose[14]+=.56*fold;
      if(key==="backhand")pose[6]-=.7*fold;
      return weight;
    }
    // The free hand carries the remaining descents. On fast volleys, trace
    // a single arc over the field with a small wrist accent on each beat.
    const guide=[-.23,.046,-.031,.028,.033, .35,.439,.698,1.47,-.12,.12, 1.32,.53,.41,.32,-.09,.15, -.698,1.087,.765,.28,-.28,.12];
    const gather=[.12,.066,.032,.03,.021, .31,.39,.68,1.31,-.14,.105, .45,.41,.76,.99,-.14,.061, -.536,.97,.69,.29,-.1,.069];
    function conduct(time,span,interval){
      const rise=smooth(.137,clamp(span*.66,.24,.47),time)*smooth(.11,.34,span);
      const finish=max(.18,span+.018),collect=smooth(finish,finish+.208,time);
      const weight=rise*(1-collect);
      const sweep=smooth(.14,.89,time/span);
      const close=smooth(span-min(interval*.66,.146),span+.03,time);
      const beat=(.5-.5*cos(tau*time/interval))*smooth(.083,.215,interval)*(1-close);
      for(let i=0;i<pose.length;i++)pose[i]=mix(mix(pose[i],guide[i],rise),gather[i],collect);
      pose[0]-=.17*sweep*weight;
      pose[11]+=weight*(.16*sweep-.31*close);
      pose[12]-=.19*sweep*weight;
      pose[14]+=.098*beat*weight;
      pose[16]+=weight*(.138*beat-.13*close);
      pose[18]+=weight*(.054*sweep-.06*close);
      return weight;
    }
    // The upper arm and forearm point outwards at different angles in the
    // scanned A-pose. Author a bend in a shoulder frame whose neutral axis
    // is down, then convert it back through the two measured bind vectors.
    const down=new T.Vector3(0,-1,0),aimVec=new T.Vector3();
    const frame=new T.Quaternion(),local=new T.Quaternion(),hinge=new T.Quaternion(),euler=new T.Euler();
    const neutral=joint=>new T.Quaternion().setFromUnitVectors(joint.position.clone().normalize(),down);
    const limbs=["R","L"].map((name,i)=>{
      const bone=part=>b[part+name];
      const thigh=bone("Shin").position,shin=bone("Boot").position;
      return {upperLeg:thigh.length()*body.scale.y,lowerLeg:shin.length()*body.scale.y,
        thighZero:neutral(bone("Shin")),shinZero:neutral(bone("Boot")),
        thigh:bone("Thigh"),shin:bone("Shin"),boot:bone("Boot"),toe:bone("Toe"),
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
      L:{pitch:.068,spread:.123,twist:.396,bend:.181,carry:-.105,drop:.229}
    };
    b.Neck.position.y+=.012/body.scale.y;
    b.Head.position.y+=.012/body.scale.y;
    for(const j of limbs){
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
    for(const j of limbs){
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
    // Measure the stride in the same metres as the scanned figure, before
    // the field's display scale. A cycle begins on right heel contact. From
    // heel strike to mid-support the boot cancels the forward displacement.
    // The heel then folds under, passes the knee and reaches for the next step.
    const strideLength=2.46,axisX=new T.Vector3(1,0,0),legRoot=new T.Vector3();
    const arc=(a,b,c,d,u)=>{
      const v=1-u;
      return v*v*v*a+3*v*u*(v*b+u*c)+u*u*u*d;
    };
    function footPath(j,u){
      if(u<.30){
        const land=1-smooth(0,.068,u);
        j.ahead=.305-strideLength*u+.109*smooth(.136,.34,u);
        j.height=.146+.005*land+.063*smooth(.103,.315,u);
        j.pitch=-.08*land+.755*smooth(.117,.333,u);
      }else if(u<.48){
        const k=(u-.30)/.18;
        j.ahead=arc(-.335,-.455,-.533,-.464,k);
        j.height=arc(.208,.23,.414,.449,k);
        j.pitch=arc(.708,.873,1.21,1.19,k);
      }else if(u<.72){
        const k=(u-.48)/.24;
        j.ahead=arc(-.464,-.372,-.153,.045,k);
        j.height=arc(.449,.496,.47,.368,k);
        j.pitch=arc(1.19,1.163,.885,.469,k);
      }else if(u<.91){
        const k=(u-.72)/.19;
        j.ahead=arc(.045,.202,.308,.349,k);
        j.height=arc(.368,.287,.232,.212,k);
        j.pitch=arc(.469,.14,-.125,-.131,k);
      }else{
        const k=(u-.91)/.09;
        j.ahead=arc(.349,.368,.379,.305,k);
        j.height=arc(.212,.204,.189,.151,k);
        j.pitch=arc(-.131,-.134,-.08,-.08,k);
      }
      // The ball stays loaded as the heel lifts. Release it in the air.
      j.flex=-.76*max(0,j.pitch)*(1-smooth(.31,.445,u));
    }
    // Solve in the boot's heading plane. Cancel pelvis yaw and rock at the
    // hip, then restore the original three-dimensional bind vectors. The foot
    // can stay planted even as a casting shoulder travels across the body.
    function support(j,run,front,tuck,roll){
      const {thigh,shin,boot,toe,upperLeg:a,lowerLeg:l,d,x,y,z,bearing}=j;
      const pitch=j.pitch*run*(.26+.74*front),flex=j.flex*run;
      legRoot.copy(thigh.position).applyQuaternion(b.Hips.quaternion)
        .add(b.Hips.position).multiplyScalar(body.scale.y);
      const dx=x-legRoot.x,dz=z-legRoot.z,drop=legRoot.y-y;
      const side=dx*cos(bearing)-dz*sin(bearing),reach=dz*cos(bearing)+dx*sin(bearing);
      const radius=hypot(side,drop);
      const knee=Math.acos(clamp((radius*radius+reach*reach-a*a-l*l)/(2*a*l),-.999,.997));
      const rise=atan2(reach,radius)+atan2(l*sin(knee),a+l*cos(knee));
      const scissor=d*cos(PI*roll);
      const lift=mix(rise,1.98+.43*scissor,tuck);
      const bend=mix(knee,2.13-.31*scissor,tuck);
      frame.setFromEuler(euler.set(0,bearing,mix(atan2(side,drop),d*.086,tuck),"YZX"));
      frame.multiply(hinge.setFromAxisAngle(axisX,-lift));
      local.copy(frame).multiply(j.thighZero);
      thigh.quaternion.copy(b.Hips.quaternion).invert().multiply(local);
      frame.multiply(hinge.setFromAxisAngle(axisX,bend)).multiply(j.shinZero);
      shin.quaternion.copy(local).invert().multiply(frame);
      local.setFromEuler(euler.set(mix(pitch,.33-.32*scissor,tuck),bearing,0,"YXZ"));
      boot.quaternion.copy(frame).invert().multiply(local);
      toe.rotation.x=mix(flex,-.16,tuck);
      return lift;
    }
    const knot=spring(),braid=spring(),hairTurn=spring(),settlingArm=spring();
    const floatX=spring(),floatY=spring(),floatZ=spring(),bookPitch=spring(),bookYaw=spring(),bookRoll=spring();
    let lead=1,pace=0,launch=1,braking=1,pivoting=0,daze=0,forward=1,across=0;
    function update(s,elevation,sockets){
      const p=s.player,t=s.time,g=p.gesture,a=p.swing,aim=s.aim&&!s.aim.cancel?s.aim:null;
      if(prev.p!==p||t<prev.t||hypot(p.x-prev.x,p.z-prev.z)>5){
        clothCold=true;folioField=atDoor=null;
        prev.p=p;prev.t=t;prev.distance=p.travel;
        Object.assign(transition,{source:null,action:0,ward:0,from:0,cut:null,gaze:0,at:-1});
        Object.assign(page,{start:-1,end:-1,idle:t+3.7,last:-Infinity,queued:null});
        yaw=atan2(p.dirX,p.dirZ);walk=phase=pace=pivoting=daze=across=0;
        lead=forward=braking=launch=1;
        prev.moving=false;prev.hit=-Infinity;
      }
      const dt=clamp(t-prev.t,0,.17),step=clamp(p.travel-prev.distance,0,1.2),moving=step>1e-5||(!dt&&prev.moving);
      const dx=p.x-prev.x,dz=p.z-prev.z;
      const heading=moving&&dx*dx+dz*dz>1e-10?atan2(dx,dz):atan2(p.dirX,p.dirZ);
      const field=s.reach?.active?s.reach:null;
      const level=field?.surface(p.x,p.z),stairs=field?.tread?.(p.x,p.z)!=null;
      const slope=stairs?clamp(((field.surface(p.x+.4*sin(heading),p.z+.4*cos(heading))??level)
        -(field.surface(p.x-.4*sin(heading),p.z-.4*cos(heading))??level))/.4,-1,1):0;
      const stepScale=1-.111*abs(slope),stepBias=slope*(slope>0?.055:.105);
      const ev=p.evade,roll=ev?clamp((t-ev.at)/ev.rollTime):1;
      const tuck=smooth(0,.265,roll)*(1-smooth(.68,1,roll));
      const landing=ev?smooth(.74,.972,roll)*(1-smooth(0,.192,t-ev.at-ev.rollTime)):0;
      const stunned=p.stunUntil>t;
      if(dt>0){
        // Preserve the last step on release. Finish the swing into whichever
        // foot is forward, and let the weight travel over it before settling.
        if(moving&&!walk){
          // Enter on the leg already under load, at its standing depth.
          const first=.305+(stepBias-.129)/stepScale;
          phase=(lead>0?0:PI)+tau*first/strideLength;
          launch=0;
        }
        launch=moving?min(1,launch+step/1.75):1;
        if(!moving&&prev.moving){
          if(walk>.55)lead=limbs[0].z>limbs[1].z?1:-1;
          for(const j of limbs){
            j.haltX=j.x;j.haltZ=j.z;j.haltLift=j.air;
            j.loaded=j.air<=limbs[j.d<0?1:0].air;
          }
        }
        braking=moving?0:min(1,braking+dt/.223);
        walk=clamp(walk+dt*(moving?8.1:-4.5));
        if(moving)pace=mix(pace,clamp(step/(6*dt),.12,1.3),1-exp(-31*dt));
        const coast=moving?0:6*dt*pace*(1-smooth(0,.55,braking))*walk;
        phase=(phase+tau*(step+coast)/(strideLength*scale.scale.y*stepScale))%tau;
        daze=mix(daze,stunned?1:0,1-exp(-dt*(stunned?19:11)));
      }
      Object.assign(prev,{x:p.x,z:p.z,t,distance:p.travel,moving});
      const run=smooth(0,1,walk)*(1-tuck),foot=cos(phase),lift=sin(phase);
      if(g?.name==="Hit")prev.hit=g.at;
      const age=g?t-g.at:999,hurt=t-prev.hit;
      const impact=smooth(0,.064,hurt)*(1-smooth(.075,.28,hurt));
      const braceHit=smooth(.018,.122,hurt)*(1-smooth(.132,.395,hurt));
      const spell=aim?.i??g?.spell,plan=schedules[spell];
      const skill=aim?(typeof Rift!=="undefined"?Rift.skills?.[spell]:null):g?.cue?.sk;
      const delay=max(0,skill?.delay??plan?.[0]??0);
      const interval=spell===1?skill?.interval??plan[1]:0;
      const num=spell===1?skill?.hits??plan[2]:1,span=interval*(num-1);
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
          pose[8]+=.072*recoil;pose[10]+=.076*recoil;
          pose[19]-=.014*recoil;pose[20]+=.045*recoil;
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
      const lastYaw=yaw;
      if(p.roll>0&&ev)yaw=atan2(ev.ux,ev.uz);
      else{
        const limit=(aim?32:action?26:15.7)*dt;
        yaw+=clamp(angle(goal-yaw)*(1-exp(-dt*(aim?69:action?36:16))),-limit,limit);
      }
      actor.rotation.y=yaw;
      if(dt>0){
        const turnRate=clamp(angle(yaw-lastYaw)/(8*dt),-1,1)*(1-tuck);
        pivoting=mix(pivoting,turnRate,1-exp(-18*dt));
        const direction=angle(heading-yaw),response=1-exp(-dt*24);
        forward=mix(forward,cos(direction),response);
        across=mix(across,sin(direction),response);
      }
      const stride=run*forward,strafe=run*across,front=max(0,forward);
      const idle=sin(t*1.88),rhythm=sin(t*2.24+.46);
      const lean=clamp(elevation*.065,-.25,.28);
      const free=1-action,ground=(1-run)*(1-tuck),stance=action*ground;
      const atRest=ground*free*(1-daze),poise=atRest*(1-braceHit)*(1-landing);
      const reading=page.end-page.start>.8&&t<page.end+.34?t-page.start:t-page.idle;
      const glance=s.weapon==="blade"?0:poise*smooth(-.49,.17,reading)*(1-smooth(.53,1.21,reading));
      const turn=pose[0]*action-.083*ground*free-.186*impact+.072*braceHit;
      const press=pose[1]*action,bank=pose[2]*action+.084*impact-.044*braceHit;
      const reach=action*clamp(pose[5]/1.53);
      const start=run*(1-run)*4*(moving?1:0),stop=sin(PI*braking)*(1-tuck);
      const shift=pose[4]*stance-.029*impact+.014*stop;
      const sink=pose[3]*stance+.035*braceHit*ground+.043*landing+.017*daze;
      // Rock onto the loaded leg. The two low points belong to mid-support,
      // with a ballistic crest between toe-off and the next heel strike.
      const loaded=cos(phase-.69),bounce=-cos(phase*2-1.37);
      const travel=run*(.61+.39*front),steer=pivoting*free;
      const rollHip=-.029*loaded*travel-.013*ground;
      const pelvis=.126*cos(phase+.34)*stride;
      const shoulders=-.153*cos(phase+.22)*stride*(1-.82*action);
      const counter=shoulders-pelvis;
      const tilt=(.127+.113*slope)*stride+.083*start-.049*stop+.056*landing;
      const weight=.834-.012*stop-.023*start-.044*tuck+.004*rhythm*ground
        +travel*(-.031+.024*bounce-.027*abs(slope))-sink*1.76;
      const hipPitch=.036+.041*stride+.33*tuck+.18*press;
      const sidelong=.027*poise*lead+.006*idle*free-.024*turn*ground-.012*loaded*run+.014*steer;
      b.Hips.position.set(sidelong*ratio,weight/body.scale.y,shift*ratio);
      b.Hips.rotation.set(hipPitch,pelvis+.145*turn,rollHip,"YXZ");
      b.Spine.rotation.set(.017+.013*idle*ground-.037*poise+.74*tilt+.43*tuck-.19*impact+.33*press+.083*daze,
        .287*turn+.47*counter+.114*poise,.31*bank-.014*idle*ground+.008*poise-.066*steer-.63*rollHip*run,"YXZ");
      b.Chest.rotation.set(-.056-.034*poise+.49*press+.26*tilt+.27*tuck+.007*travel*sin(phase*2-.76)+.092*braceHit,
        .568*turn+.53*counter+.154*poise+.107*steer-.21*tuck,
        .69*bank-.034*poise-.82*rollHip*run-.043*steer,"YXZ");
      b.Neck.rotation.set(.018+.027*poise-.051*action-.038*stride-.26*press+.42*tuck,
        .042*sin(.7*t)-turn*.36-.45*shoulders-.15*poise-.121*glance,
        -.026*(1-run)+.022*poise-.3*bank,"YXZ");
      b.Head.rotation.set(.006+.011*rhythm+(.022+.011*idle)*atRest-.049*poise+.354*daze+.039*action+
        .078*transition.gaze-.68*tilt-.27*press+.45*tuck-lean*action+.156*glance+.119*impact,
        -.46*turn-.39*shoulders-.13*poise+.17*steer-.31*glance,.026*sin(.89*t)-.36*bank+.041*steer,"YXZ");
      // Dive over a shoulder, gather at the crown, unfold into one loaded
      // knee. The field still owns translation and the duration of the roll.
      pivot.rotation.set(tau*smooth(.041,.989,roll)-.58*tuck,-.34*tuck,.21*tuck,"YXZ");
      const crown=smooth(.29,.458,roll)*(1-smooth(.49,.647,roll));
      const gatherBack=smooth(.492,.668,roll)*(1-smooth(.73,.86,roll));
      pivot.position.y=hip-.23*tuck+.184*crown-.287*gatherBack+.047*smooth(.715,.833,roll)*(1-smooth(.865,.956,roll));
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
      const bob=follow(knot,.07*idle+.18*travel*sin(phase*2-.28)+.28*impact-.32*landing,27,.61);
      const flick=follow(braid,.08*sin(2.3*t)+.43*stride+.18*tuck-.58*press+.61*bob,19,.54);
      const soften=follow(settlingArm,.341*stop+.195*braceHit+.12*landing,17,.74);
      const sweep=follow(hairTurn,-.37*turn+.34*spin+.19*run*sin(phase-.32),18,.62);
      b.Knot.rotation.set(bob,-.19*turn,.43*sweep);
      b.Tail.rotation.set(flick,-.46*turn+.28*sweep,sweep-.34*bank);
      // Sample in world space after yaw. The motor walks a continuous ramp,
      // whereas the heel and ball can rest on two different stair treads.
      const x=p.x-r.x,z=p.z-r.z,inside=abs(x)<r.rx&&abs(z)<r.rz;
      const baseLevel=level??(inside?r.height(x,z):0);
      const sn=sin(yaw),cs=cos(yaw),size=scale.scale.y;
      let lowering=0;
      for(const j of limbs){
        const {d}=j,u=(phase/tau+(d>0?.5:0))%1;
        footPath(j,u);
        const inAir=smooth(.305,.515,u)*(1-smooth(.745,.965,u));
        const sideStep=clamp(j.ahead*across*.55,-.106,.106);
        const lane=clamp(.082+.018*inAir+d*sideStep+.055*lateral,.061,.203);
        const push=d*lead<0?(1-smooth(.39,.93,launch))*smooth(.45,.98,front):0;
        const stepZ=j.ahead*stepScale+stepBias;
        j.x=d*mix(.148,lane,run*(1-push));
        j.z=mix(-.129*d*lead,stepZ*forward*(.68+.32*front)-.046*d*lateral,max(run,push));
        j.air=(j.height-.146)*run*(.53+.47*front-.43*inAir*abs(slope));
        // On a stop, seat the free boot first, then take a small balancing
        // step with the support leg. Never drag both feet into a fixed pose.
        if(!moving&&braking<1&&roll===1){
          const settle=j.loaded?smooth(.32,1,braking):smooth(0,.70,braking);
          j.x=mix(j.haltX,d*.148,settle);
          j.z=mix(j.haltZ,-.129*d*lead,settle);
          j.air=j.haltLift*(1-settle)+(j.loaded?.032:.019)*sin(PI*settle);
        }
        j.bearing=d*mix(.134+(d*lead>0?.085:0),.061-.048*inAir,run)+.29*strafe-.106*pivoting;
        const gx=size*(j.x*cs+j.z*sn),gz=size*(j.z*cs-j.x*sn);
        let surface=inside&&!field?r.height(x+gx,z+gz):baseLevel;
        if(field){
          const alongX=size*sin(yaw+j.bearing),alongZ=size*cos(yaw+j.bearing);
          const toeRoll=.109*smooth(.136,.34,u)*(1-smooth(.38,.73,u))*run*front;
          const ax=p.x+gx-toeRoll*alongX,az=p.z+gz-toeRoll*alongZ;
          const heel=field.tread?.(ax-.062*alongX,az-.062*alongZ);
          const tip=field.tread?.(ax+.218*alongX,az+.218*alongZ);
          const tread=max(heel??-Infinity,tip??-Infinity);
          if(tread===-Infinity)surface=field.surface(p.x+gx,p.z+gz)??baseLevel;
          else{
            const high=tip===tread ? .218 : -.062;
            const ramp=field.surface(ax+high*alongX,az+high*alongZ)??tread;
            const airborne=smooth(.218,.375,u)*(1-smooth(.91,1,u))*run;
            surface=mix(tread,ramp+.084,airborne);
          }
        }
        const grade=clamp((surface-baseLevel)/size,-.26,.31)*(1-tuck);
        j.y=.146+grade+j.air+.026*abs(pivoting)*ground;
        // Lower the pelvis only if the downhill leg would otherwise have to
        // stretch beyond its measured length. Keep the free foot in flight.
        if(grade<0){
          legRoot.copy(j.thigh.position).applyQuaternion(b.Hips.quaternion)
            .add(b.Hips.position).multiplyScalar(body.scale.y);
          const span=(j.upperLeg+j.lowerLeg-.012)**2-(legRoot.x-j.x)**2-(legRoot.z-j.z)**2;
          const correction=j.y+Math.sqrt(max(0,span))-legRoot.y;
          lowering=min(lowering,max(grade,correction)*(1-inAir*run));
        }
      }
      b.Hips.position.y+=lowering/body.scale.y;
      const gatherKnee=smooth(0,.052,roll)*(1-smooth(.078,.23,roll));
      for(const j of limbs){
        const {name:suffix,d}=j;
        const kneeLift=support(j,run,front,tuck,roll);
        // The forearm passes behind the waist on its return. Take in the
        // upper fold first, then release that volume into the lower edge.
        const pump=d*(cos(phase+.24)*forward+.36*across*lift);
        const sweepBack=run*free*smooth(-.1,.62,-pump);
        const hem=ground*(clamp(kneeLift-.04,0,.75)+(d>0?.23*max(0,turn):0))
          +run*(d>0?.58:.44)*clamp(kneeLift);
        const f=j.fold,h=j.tail;
        const pull=.061*d*foot*run+.17*tuck-.52*hem-(d<0?.09:.027)*poise;
        const fold=follow(f.pitch,.052+.37*wind+pull,19.6,.79);
        const side=follow(f.spread,d*(.117*run+.29*hem+.12*sink)+.122*spin-.108*drift-d*(d<0?.025:.049)*poise,24,.82);
        const twistCoat=follow(f.yaw,.033*d*rhythm-.106*turn-.18*spin-.64*pelvis+.14*d*sweepBack,20);
        // The knees gather the train on the return half of a tumble.
        // During a crouch the waist settles, but the braid meets the floor.
        const gathered=smooth(.34,.64,roll)*(1-smooth(.75,.97,roll));
        const skirt=mix(fold,-.84,gathered)+1.47*sink+.32*max(0,-slope);
        const brace=smooth(0,.015,sink),liftHem=smooth(0,.17,tuck);
        const openStep=run*(.31+.64*clamp(kneeLift))+.51*start;
        const clearance=d<0?max(.81*run,brace,openStep):max(.9*brace,openStep);
        const gather=max(clearance,1.48*liftHem);
        const foldIn=d>0?.032*poise:0;
        const easeArm=1-(d>0?1:.4)*smooth(.43,.92,poise);
        const flare=d*(.089*max(gather,follow(f.flare,gather,d<0?23:32,.75))*easeArm+.036*lateral-(d>0?.094:.084)*sweepBack);
        const gusset=.194*gatherKnee+(d<0?.074:.051)*run+.054*min(1,4*j.air)+.051*impact+.041*tuck
          +max(d*side+.146*lateral,.225*max(0,d*j.ahead*across)+.12*lateral-.36*(1-lateral)**2);
        b["Robe"+suffix].position.x=f.x+flare/body.scale.y;
        b["Robe"+suffix].rotation.set(skirt,twistCoat,d*(gusset+.142*gathered+.084*tuck)-foldIn,"YXZ");
        b["Edge"+suffix].rotation.set(
          follow(h.pitch,.048+.24*max(0,-slope)+.20*wind+.147*run*d*sin(phase-.56)+.04*idle-.12*hem+.21*(fold-.052),14.2,.55)+.38*gathered,
          follow(h.yaw,-.115*turn-.231*spin+.61*twistCoat,13,.63),
          follow(h.spread,.041*d*rhythm+.118*d*ward-.16*bank+.177*spin-.13*drift+.29*side+.132*d*sweepBack,12,.56),"YXZ");
        const right=d<0,i=right?5:11,rest=j.rest;
        // Lead from the elbow on the backswing. Fold it a little later on
        // the way forward so the sleeve settles before the hand turns over.
        const curl=d*cos(phase-.57)*forward;
        const armPitch=(right?-.238:-.258)+(right?.562:.584)*pump-.072*d*steer;
        const armBend=(right?1.195:1.107)+.237*curl+.067*d*sin(phase+.17);
        const pitch=mix(mix(rest.pitch,armPitch,run)+.015*rhythm,pose[i]-lean+.14*run,action)+.22*braceHit-.21*impact+free*(.077*stop+.12*landing+.17*soften);
        const spread=mix(mix(rest.spread,.252-.022*pump,run)+.008*(right?idle:rhythm),pose[i+1],action)+.16*braceHit
          +(d<0?.111:.123)*sweepBack+.082*stop*free;
        const twist=mix(mix(rest.twist,.138-.014*pump-.044*sweepBack,run),pose[i+2],action);
        const bend=mix(mix(rest.bend,armBend,run)+.009*(right?idle:-rhythm),pose[i+3],action)+.46*braceHit+.19*daze+free*(.171*stop+.337*landing+soften);
        const protract=.026-.043*poise+.17*clamp(pitch/1.5)-.055*action*d*turn+.048*pump*run*free;
        const liftArm=.036-rest.drop*poise-.045*run*free+.19*clamp((pitch+spread-.75)/1.71);
        const forearm=mix(mix(-.09+.012*run+.072*sweepBack,rest.carry,poise),pose[i+4],action);
        poseArm(j,mix(pitch,.93+.24*d,tuck),mix(spread,.365,tuck),mix(twist,.59,tuck),mix(bend,1.55,tuck),forearm,protract,liftArm,
          .36*run+.069*d*run*lift+.017*rhythm+.076*action-.054*d*turn+(right?.28:.46)*poise,poise);
        j.wrist.rotation.set(mix(-.03+.138*d*sin(phase-.43)*stride,pose[i+5],action),-.105*d+.16*turn,.034*d*rhythm+.076*d*reach);
        j.hand.rotation.set(.048-.048*reach,.034*turn,.051*d);
        const aligned=poise+.73*run*free+.18*action;
        j.wrist.quaternion.slerp(j.relaxed,aligned);
        j.hand.quaternion.slerp(handRest,aligned);
      }
      actor.updateMatrixWorld(true);
      inverse.copy(scale.matrixWorld).invert();
      b.HandR.getWorldPosition(holder).applyMatrix4(inverse);
      const appear=1-smooth(0,.148,roll)+smooth(.805,1,roll),open=appear>.055;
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
      const bookSize=.574*(1-.96*smooth(.055,.5,pendulum));
      // Let the folio drift back as he accelerates, then overtake the hip
      // as he stops. Its slow heave and banking are independent of the arms.
      const veer=.86*pivoting+.32*strafe;
      book.scale.setScalar(bookSize*appear);
      book.position.set(
        follow(floatX,-.697-.015*rhythm-.025*travel-.025*veer+.23*(pose[17]+.59)*action,11,.77),
        follow(floatY,1.137+.032*idle+.07*travel+.013*travel*bounce+.061*start-.064*stop
          +.056*impact-.057*braceHit+.39*(pose[18]-.91)*action,11,.71)+lowering,
        follow(floatZ,.304+.022*rhythm-.512*wind-.186*veer+.22*(pose[19]-.46)*action,11,.68));
      book.rotation.set(
        follow(bookPitch,-.105+.045*rhythm-.078*wind+.34*(pose[20]-.19)*action,10,.72),
        follow(bookYaw,-.607-.063*idle-.29*veer+.31*(pose[21]+.23)*action,10,.72),
        follow(bookRoll,-.301+.048*sin(t*1.62)+.24*veer-.17*impact+.31*pose[22]*action,11,.75),"YXZ");
      clothCold=false;
      folio.material.emissive.setRGB(.145+.22*action,.109+.2*action,.082+.31*action);
      // An open hand controls the suspended handle without intersecting it.
      wand.scale.setScalar(.86*appear*(.04+.96*smooth(.5,.93,pendulum)));
      wand.position.copy(holder).add(v.set(-.205+.056*reach,-.089+.123*reach+.023*idle,.18+.12*reach));
      wand.position.lerp(v.set(-.516,.934,.415),.71*run*free);
      wand.rotation.set(.16+1.14*reach-.055*turn+.24*ward,-.59*turn,
        .24+.048*idle-.37*turn+.026*reach,"YXZ");
      wand.translateY(.033+.023*reach);
      wand.position.lerp(book.position,1-smooth(.5,.91,pendulum));
      sway(dt,t);
      pendant.material.emissive.setRGB(.123+.16*action,.127+.28*action,.142+.31*action);
      book.updateMatrixWorld(true);wand.updateMatrixWorld(true);
      // The right hand casts both basic strokes, H01 and the star call.
      // On the ward and vortex, gather at the left fingers from the first
      // frame. The pendulum only emits its own transverse basic pulse.
      const casting=plan&&source&&!swing&&(aim||age<=delay||action>0);
      if(!casting&&s.weapon==="blade")origin.position.set(0,.539,0).applyMatrix4(wand.matrix);
      else origin.position.copy(fingertips(casting?spell:0)).applyMatrix4(inverse);
      origin.updateMatrixWorld(true);
      shelterBook(field,sn,cs,size,dt);
      passBook(s,sn,cs,size,dt);
      base.copy(holder).applyMatrix4(scale.matrixWorld);
      origin.getWorldPosition(point);
      const trail=sockets.swing?.trail;
      if(trail&&action>.2&&trail.at(-1)?.t!==t){
        trail.push({t,base:base.toArray(),tip:point.toArray()});
        if(trail.length>35)trail.shift();
      }
      if(g?.cue)sampleCast(g,age,sockets);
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
      if(typeof GrandeMinerals!=="undefined")GrandeMinerals.inlay(T,mat,r.crystalLight,glow?"1.":"smoothstep(.055,.37,diffuseColor.b-diffuseColor.g)",glow?"heart":"splinter");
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
        if(!mine){
          mine=makeRig(T,catalogue.get("cluster"),"#76e5f8");carrier.add(mine.root);
          if(typeof GrandeMinerals!=="undefined")for(const m of mine.paint)GrandeMinerals.inlay(T,m,r.crystalLight,"smoothstep(.04,.29,max(diffuseColor.g,diffuseColor.b)-diffuseColor.r)","shard");
        }
        const a=b.mine;
        target.set(a.x,r.height(a.x-r.x,a.z-r.z),a.z);
        carrier.worldToLocal(target);mine.root.position.copy(target);
        mine.root.scale.setScalar(.35+.26*clamp(1-(a.at-t)/2.36));
        mine.root.rotation.y=t*3.4;
        mine.paint[0].emissive.setScalar(.8+.6*sin(16*t));
      }
    };
  }


  // Raise the visor between two stepped crystal fans. Shape the original
  // scan in bind space so the giant can still shed its own unmodified shell.
  const shapeWalker=(()=>{
    const cache=new WeakMap();
    function form(x,y,z,out){
      const u=abs(x);
      const visor=smooth(.16,.049,u)*smooth(.139,.213,z)*smooth(.764,.871,y);
      const cap=smooth(.162,.08,z)*smooth(.72,.977,y)*smooth(.179,.041,u);
      const blade=smooth(.315,.513,u)*smooth(.361,.463,y)*smooth(.59,.498,y);
      const shelf=smooth(.547,.87,y)*smooth(.067,.39,u);
      // Tip the blue rear ridges and the purple front facets separately.
      // Keep a notch on either side of the helmet and the fists below the cuffs.
      const front=smooth(-.041,.083,z),back=smooth(.092,-.067,z);
      const ridge=smooth(.086,.174,u)*smooth(.328,.222,u);
      const outer=smooth(.201,.339,u)*smooth(.44,.343,u);
      const cluster=ridge*(.144*back+.206*front+.112)+.238*outer;
      const rise=smooth(.746,.954,y)*cluster*(.41+.67*smooth(0,.103,x));
      const h=y+.121*visor-.119*cap+.017*blade+rise-.043*shelf;
      const lean=smooth(.765,1.156,h)*smooth(.072,.198,u);
      out[0]=x*(1+.22*visor)+Math.sign(x)*(.22*lean+.057*blade)+.039*shelf;
      out[1]=h;
      out[2]=z-.134*lean+.013*visor;
    }
    function apply(T,mesh){
      const src=mesh.geometry;
      if(!cache.has(src)){
        const copy=src.clone(),{position:base,normal:old}=src.attributes;
        const array=()=>new T.BufferAttribute(new Float32Array(base.count*3),3);
        const dst=array(),normal=array(),colors=array(),point=[],u=[],v=[];
        for(let i=0;i<base.count;i++){
          const x=base.getX(i),y=base.getY(i),z=base.getZ(i);
          const a=old.getX(i),b=old.getY(i),c=old.getZ(i);
          form(x,y,z,point);
          dst.setXYZ(i,point[0],point[1],point[2]);
          const vein=smooth(.295,.477,abs(x))*smooth(.318,.446,y)*smooth(.663,.529,y);
          const glow=smooth(.82,1.19,point[1]);
          const eyes=smooth(.093,.038,abs(x))*smooth(.163,.219,z)*smooth(.772,.823,y);
          colors.setXYZ(i,1-.19*vein+.43*glow+.39*eyes,1+.67*vein+1.13*glow+1.12*eyes,1+.08*vein+.32*glow+.58*eyes);
          if(x===point[0]&&y===point[1]&&z===point[2]){normal.setXYZ(i,a,b,c);continue;}
          // Push two tangents through the same local map, preserving the UV
          // split normals and all original material and skeleton references.
          const h=.000015,axis=Math.abs(a)<.75;
          const ax=axis?0:-c,ay=axis?c:0,az=axis?-b:a;
          form(x+h*ax,y+h*ay,z+h*az,u);
          form(x+h*(b*az-c*ay),y+h*(c*ax-a*az),z+h*(a*ay-b*ax),v);
          const ux=u[0]-point[0],uy=u[1]-point[1],uz=u[2]-point[2];
          const vx=v[0]-point[0],vy=v[1]-point[1],vz=v[2]-point[2];
          const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
          const norm=Math.hypot(nx,ny,nz)||1;
          normal.setXYZ(i,nx/norm,ny/norm,nz/norm);
        }
        copy.setAttribute('color',colors);copy.setAttribute('position',dst);copy.setAttribute('normal',normal);
        copy.computeBoundingBox();copy.computeBoundingSphere();
        cache.set(src,copy);
      }
      mesh.geometry=cache.get(src);mesh.material.vertexColors=true;
    }
    return apply;
  })();

  // Keep the projected rail above the visible cap even on the smaller escorts.
  const sporeScale=site=>site.skin==="toad"&&!site.leader&&!site.elite?
    min(1.58,max(1,1.24/site.size)):1;
  // Pack members inherit a reduced combat radius. Keep the crests above
  // a standing visitor and the gauntlets inside the 2.15 m formation.
  // Leave the leader, elite scan and breakable giant on their own rig scale.
  const walkerHeight=site=>site.skin==="guard"&&site.home==="plorant"&&
    !site.leader&&!site.elite&&!site.isBoss&&site.size<.91&&
    (site.formation==="swarm"||site.formation==="retinue")?
    1.118+.135*(site.size-.68):site.size;
  r.pinHeight=site=>site.skin==="toad"?1.74*site.size*sporeScale(site):
    site.skin==="guard"&&site.home==="plorant"?2.63*walkerHeight(site):undefined;
  r.spawn=function(T,site){
    const kind=site.skin,template=r.templates.get(kind==="guard"?"golem":kind);
    const shade=site.elite?"#ffe0b7":kind==="guard"?"#a8bfff":site.leader?"#ffcefa":"#ffffff";
    const figure=makeRig(T,template,shade),carrier=new T.Group();
    if(kind==="guard")shapeWalker(T,figure.body);
    carrier.name=site.name;carrier.add(figure.root);
    const scale=kind==="golem"?1:kind==="guard"?.428*site.size:site.size;
    const assembly=kind==="golem"?shell(T,figure,carrier,r.templates):null;
    const size=figure.root.scale.clone();
    const height=walkerHeight(site);
    if(height>site.size){
      const width=.846+.23*(site.size-.68);
      size.x*=width/site.size;
      size.y*=height/site.size;
      size.z*=(width+.075)/site.size;
    }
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
        if(typeof GrandeMinerals!=="undefined")GrandeMinerals.inlay(T,m,r.crystalLight,"crystal","plorant-mineral");
      }
    }
    actors.set(carrier,{...figure,mats,assembly,size,scale,kind,packWalker:height>site.size});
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
      // During a turn the pack can briefly close to less than its nominal
      // spacing. Tuck the forearms in, without moving feet or attack origins.
      let tuck=0;
      if(pose.packWalker&&m.group)for(const other of m.group)if(other!==m&&!other.dead)
        tuck=max(tuck,.26*(1-smooth(1.56,2.08,hypot(other.x-m.x,other.z-m.z))));
      for(const [side,k] of [["R",-1],["L",1]]){
        const swing=k<0?1:guard?.62:crack?1:.38;
        const force=swing*progress*lift;
        b["Arm"+side].rotation.set(-.087+.24*k*walk-1.21*force+.24*burst-.41*down,
          -.091*k-.28*k*force,-.155*k+.072*k*idle+.42*k*force-k*tuck*(1-progress));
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
