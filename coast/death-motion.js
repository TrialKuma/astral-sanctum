"use strict";

// Sample from the impact time, never from frame deltas. The render loop still
// owns x/z and heading. The hip, each limb and the coat move independently.
function makeDeathMotion(actor,surfaceAt){
  const T=window.RiftFileThree, V=(x,y,z)=>new T.Vector3(x,y,z), Q=()=>new T.Quaternion();
  if(!actor?.children?.[0]||!actor.traverse)return ()=>false;
  const haart=actor.name==="Haart", ric=actor.name==="Ric";
  const scale=actor.children[0].scale.y, unit=haart?1.76:1;
  const at=name=>actor.getObjectByName(name);
  const {sin,PI,min,max,sqrt}=Math;
  const ease=(a,b,t)=>{const u=max(0,min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const euler=new T.Euler(),q=Q(),tmp=Q(),dir=V(),axis=V(),world=V();
  const turn=(x,y=0,z=0)=>q.setFromEuler(euler.set(x,y,z,"YXZ"));
  const ground=(x,z)=>{
    if(!surfaceAt)return 0;
    world.set(x*scale,0,z*scale).applyQuaternion(actor.quaternion).add(actor.position);
    return (surfaceAt(world.x,world.z)-actor.position.y)/scale;
  };

  const carrier=actor.children[0],up=V(0,1,0),plane=Q(),gradient=Q();
  let lift=0,level=0;
  function slope(out,x,z){
    const gx=ground(x-.5,z)-ground(x+.5,z),gz=ground(x,z-.5)-ground(x,z+.5);
    axis.set(gx,0,gz).clampLength(0,.48);axis.y=1;
    return out.setFromUnitVectors(up,axis.normalize());
  }
  // The feet, right knee and trailing hem rest in the same tangent plane.
  // Sample the road only once, including the lip of a shallow step.
  function readGround(){
    level=ground(0,0);lift=0;
    slope(plane,0,0);
    for(const [x,z] of [[.31,.52],[.15,.26],[-.27,-.51],[-.28,0],[-.54,-.39],[.46,-.13],[0,-.67]]){
      dir.set(x,level,z).applyQuaternion(plane);
      lift=max(lift,ground(dir.x,dir.z)-dir.y);
    }
  }

  // Read the native rest transforms directly from inverse bind matrices.
  // The two rigs use different scales, shoulder slopes and bone axes.
  const joints=[], map=new Map();
  actor.traverse(o=>{
    if(!o.skeleton||o.skeleton.bones.length<6)return;
    o.skeleton.bones.forEach((b,i)=>{
      if(map.has(b))return;
      const rest=o.skeleton.boneInverses[i].clone().invert();
      const bind=Q(),p=V();
      rest.decompose(p,bind,dir);
      map.set(b,{b,p:p.multiplyScalar(unit),bind,rest,target:Q(),from:Q(),start:V(),local:V()});
    });
  });
  actor.traverse(b=>{
    const j=map.get(b);
    if(!j)return;
    j.parent=map.get(b.parent);
    const local=j.rest.clone();
    if(j.parent)local.premultiply(j.parent.rest.clone().invert());
    j.local.setFromMatrixPosition(local);
    j.relative=j.bind.clone();
    if(j.parent)j.relative.premultiply(tmp.copy(j.parent.bind).invert());
    joints.push(j);
  });
  const rig=(common,extra)=>map.get(at(haart?"H_"+extra:common));
  const hip=rig("pelvis","Hips"),spine=rig("spine","Spine"),chest=rig("chest","Chest");
  const neck=rig("neck","Neck"),head=rig("head","Head"),tail=rig("hair","Tail");
  if(!hip||!spine||!chest||!head)return ()=>false;
  const delta=V(),down=V(0,-1,0);
  const upright=haart?hip.p.y:0, pivot=haart?hip.b.parent.parent:actor.children[0];
  // Ankle height in metres, measured every .3 radians as the foot rolls
  // from the sole onto the toe. The boots have different toe boxes.
  const heel=haart?[.148,.197,.234,.25,.243,.215,.173,.119,.061]:ric?[.108,.158,.21,.245,.259,.251,.22,.174,.115]:[.113,.167,.213,.242,.249,.235,.203,.16,.107];
  const sides=["R","L"].map((side,i)=>{
    const j=(name,h)=>rig(name+side,h+side);
    const thigh=j("thigh","Thigh"),shin=j("shin","Shin"),boot=j("foot","Boot");
    const upper=j("upper_arm","Arm"),elbow=j("forearm","Elbow"),wrist=j("hand","Wrist");
    const ray=(a,b)=>b.p.clone().sub(a.p).normalize();
    return {d:i?1:-1,thigh,shin,boot,upper,elbow,wrist,collar:j("clavicle","Clavicle"),
      front:j("coat_front","Robe"),back:j("coat_back","Edge"),silk:haart&&j("","Silk"),cuff:haart&&j("","Cuff"),
      a:thigh.p.distanceTo(shin.p),b:shin.p.distanceTo(boot.p),
      thighAxis:ray(thigh,shin),shinAxis:ray(shin,boot),
      armRest:Q().setFromUnitVectors(ray(upper,elbow),down).multiply(upper.bind),
      foreRest:Q().setFromUnitVectors(ray(elbow,wrist),down).multiply(elbow.bind)};
  });
  // A fatal impact can interrupt a roll. During the short handover its
  // changing pivot would otherwise sweep the crown or the toe below ground.
  const contacts=[];
  function probe(joint,x,y,z){
    const offset=V(x,y,z).applyQuaternion(tmp.copy(joint.bind).invert()).divideScalar(unit);
    contacts.push({bone:joint.b,offset});
  }
  for(const {boot,d} of sides){
    for(const x of [d*.111,-d*.079]){
      probe(boot,x,-heel[0]-.002,haart?.202:ric?.25:.239);
      probe(boot,x,-heel[0]-.002,-.096);
    }
  }
  probe(head,0,ric?.235:.214,0);
  for(const x of [-.091,.091])for(const z of [-.084,.104])probe(head,x,.177,z);
  function centerDuringHit(t){
    if(t>=.31||!surfaceAt)return;
    let rise=0;
    actor.updateMatrixWorld(true);
    for(const {bone,offset} of contacts){
      world.copy(offset).applyMatrix4(bone.matrixWorld);
      rise=max(rise,surfaceAt(world.x,world.z)-world.y);
    }
    carrier.position.y+=rise*(1-ease(.21,.31,t));
  }

  const passive=joints.filter(({b})=>/^(?:H_(?:Finger|Hand|Knot|Toe)|holster|sword)/.test(b.name));
  const aim=(j,from,to)=>j.target.setFromUnitVectors(from,to.normalize()).multiply(j.bind);
  const place=(j,x,y=0,z=0)=>j.target.copy(turn(x,y,z)).multiply(j.bind);
  const start=V(),joint=V(),end=V(),pole=V(),offset=V();
  function leg(k,step,knee,dip){
    const {d,a,b,thigh,shin,boot}=k, rear=d<0;
    start.copy(thigh.p).sub(hip.p).applyQuaternion(tmp.copy(hip.target).multiply(q.copy(hip.bind).invert()));
    start.add(hip.p).add(delta);
    const x=d*(rear?.194:.23);
    const z=rear?mix(-.136,ric?-.333:haart?-.254:-.345,knee):mix(.027,.365,step);
    const flex=7.41*knee;
    const i=Math.floor(flex);
    const y=level+.008+(rear?mix(heel[i],heel[i+1],flex-i):heel[0]+.065*sin(PI*step));
    end.set(x,y,z).sub(start);
    const r=min(a+b-.0005,max(.04,end.length()));
    end.normalize();
    const projection=(r*r+a*a-b*b)/(2*r);
    pole.set(d*(rear?.062:.26),0,1).addScaledVector(end,-end.dot(pole)).normalize();
    joint.copy(end).multiplyScalar(projection).addScaledVector(pole,sqrt(max(0,a*a-projection*projection)));
    end.multiplyScalar(r).sub(joint);
    aim(thigh,k.thighAxis,joint);
    aim(shin,k.shinAxis,end);
    place(boot,rear?.3*flex:-.108*sin(PI*step),d*(rear?.08*knee:.095*step));
    // Flare the skirt away from the planted knee. The long rear half
    // trails the descent for a few frames before settling behind the heel.
    if(haart){
      place(k.front,.237*knee+.087*dip,.07*d*knee,d*.27*knee);
      place(k.back,.53*knee+.103*dip,.09*d*knee,d*.44*knee);
    }else{
      place(k.front,(rear?(ric?.659:.604):-.71)*knee+.035*dip,.022*d*knee,d*(.224*knee+.029*step));
      place(k.back,(ric?.521:.619)*knee+.046*dip,.041*d*knee,d*.132*knee);
    }
  }
  const frame=Q();
  function arm(k,pitch,spread,twist,bend,protract,shrug,relax){
    const {collar,d,upper,elbow,wrist,silk,cuff}=k;
    collar.target.copy(chest.target).multiply(tmp.copy(chest.bind).invert())
      .multiply(turn(0,-d*protract,d*shrug)).multiply(collar.bind);
    frame.setFromEuler(euler.set(-pitch,-d*twist,d*spread,"XZY"));
    upper.target.copy(frame).multiply(k.armRest);
    frame.multiply(turn(-bend,0,-d*.055));
    elbow.target.copy(frame).multiply(k.foreRest);
    wrist.target.copy(elbow.target).multiply(wrist.relative).premultiply(turn(.18*relax,.12*d*relax));
    if(silk){
      dir.copy(down).applyQuaternion(frame);
      dir.x+=.1*d;dir.y-=.78;dir.z-=.087;
      axis.copy(cuff.p).sub(silk.p).normalize();
      aim(silk,axis,dir);
      place(cuff,-.035*relax,0,d*.12);
    }
  }

  const panels=haart?[]:sides.flatMap(k=>[k.front,k.back]).map(({b})=>({b,sy:1}));
  const saved=[],p0=V(),q0=Q(),identity=Q(),base=V(0,upright,0);
  let player=null,stamp,gear=null;
  function hold(o){
    const pose={o,p:o.position.clone(),q:o.quaternion.clone(),visible:o.visible};
    saved.push(pose);return pose;
  }
  function restore(){
    for(const panel of panels)panel.b.scale.y=panel.sy;
    for(const {b,from,start} of joints){b.position.copy(start);b.quaternion.copy(from);}
    for(const {o,p,q,visible,draw} of saved){
      o.position.copy(p);o.quaternion.copy(q);o.visible=visible;
      if(draw)o.geometry.setDrawRange(draw.start,draw.count);
    }
    saved.length=0;player=null;gear=null;
  }
  function body(time){
    // The hunter takes a short step, the duellist tries to stay upright,
    // and the scholar reaches after the falling folio a beat longer.
    const strike=haart?1.32:ric?1.215:1.025;
    const t=time<=strike?time*1.09/strike:1.09+1.91*(time-strike)/(3-strike);
    const impact=ease(0,.17,t)*(1-ease(.17,.54,t));
    const brace=ease(.17,.51,t)*(1-ease(.62,1.14,t));
    const step=ease(.08,.51,t),knee=.41*ease(.43,.94,t)+.59*ease(.765,1.09,t);
    const bounce=ease(1.08,1.25,t)*(1-ease(1.25,1.51,t));
    const dip=ease(.96,1.19,t)*(1-ease(1.19,1.56,t));
    const fade=ease(1.32,2.51,t),relax=ease(1.77,3,t);
    const bank=ric?.156:haart?.17:.145;
    const twist=ric?-.199:haart?-.12:-.155;
    const tilt=-.26*impact+.24*brace+.35*knee+.29*dip+(haart?.683:ric?.476:.744)*fade;
    const roll=-bank*impact+bank*.75*brace+bank*fade;
    const yaw=.18*impact-.19*brace+twist*fade;
    const height=ric?.411:haart?.409:.45;
    delta.set(-.054*impact+.061*brace-.028*knee,
      -.036-.023*impact-.085*brace+(height-hip.p.y+.036)*knee+.017*bounce,
      -.119*impact-.073*brace-.031*knee-.03*fade);
    for(const j of joints)j.target.copy(j.bind);
    place(hip,tilt*.18,yaw*.27,roll*.2);
    place(spine,tilt*.63,yaw*.58,roll*.58);
    place(chest,tilt,yaw,roll);
    const nod=-.182*impact+.14*brace+.205*dip+.14*knee+.31*ease(1.54,2.82,t);
    place(neck,tilt+nod*.48,yaw*.74,roll*1.2);
    place(head,tilt+nod,yaw*.42+(ric?-.285:-.141)*relax,roll*1.3-.084*relax);
    if(tail)place(tail,.18*impact+.25*tilt+.18*dip,.21*yaw,.47*roll);
    for(const k of sides)leg(k,step,knee,dip);
    // The dominant hand loses the weapon first. The other forearm
    // catches the body across the raised knee before the head drops.
    arm(sides[0],.21+(haart?.32:-.46)*impact+(haart?.71:.22)*brace+.14*dip-.23*fade+(haart?.177:0)*knee,
      .275+.32*impact+.19*brace+.15*dip-(haart?.04:.101)*relax,
      .23-.15*impact+.2*brace,.43+.21*impact+.15*brace-(haart?.367:.24)*fade,
      .143*brace+.13*fade,.084*impact-.122*fade,relax);
    const clutch=ric?ease(.26,.57,t)*(1-ease(1.33,2.27,t)):0;
    arm(sides[1],.193+.129*impact+.207*brace+.23*knee-.13*fade-.31*clutch,
      .218+.14*impact+.15*dip-.17*fade+.126*clutch,
      .46+.27*brace+.26*knee+.338*fade+.394*clutch,
      .565+.69*brace+.41*knee+.047*dip-.54*fade+.83*clutch,
      .096*brace+.24*fade,.103*impact-.12*fade,relax);
    for(const j of passive)j.target.copy(j.parent.target).multiply(j.relative);
    const blend=ease(0,.182,t);
    for(const panel of panels)panel.b.scale.y=mix(panel.sy,1,blend);
    pivot.position.lerpVectors(p0,base,blend);
    pivot.quaternion.slerpQuaternions(q0,identity,blend);
    if(haart){carrier.position.set(0,0,0);carrier.quaternion.identity();}
    carrier.quaternion.premultiply(gradient.slerpQuaternions(identity,plane,blend));
    carrier.position.y+=lift*scale*blend;
    for(const {b,parent,target,local,from,start} of joints){
      if(parent)tmp.copy(parent.target).invert().multiply(target);else tmp.copy(target);
      b.quaternion.slerpQuaternions(from,tmp,blend);
      offset.copy(local);
      if(b===hip.b)offset.addScaledVector(delta,1/unit);
      b.position.lerpVectors(start,offset,blend);
    }
    centerDuringHit(t);
  }

  // Keep the original weapon mesh and its parent. At release only the
  // attachment transform changes, so a revive restores the exact socket,
  // fitted glove and visibility without touching the combat controller.
  const basis=new T.Matrix4(),matrix=new T.Matrix4(),point=V(),orientation=Q();
  function prepareDrop(){
    const mount=at(ric?"Union_grip":"SeaHunter_grip");
    const book=at("哈特蒙斯之本");
    const item=haart?(book.visible?book:at("同调星摆")):
      mount?.visible&&mount.children.find(o=>o.visible&&o.name.startsWith("gear_"));
    if(haart)for(const name of ["心灵通路 · 指间源质","心灵通路 · 牵星","哈特蒙斯之本 · 星历页"]){
      const o=at(name);if(o){hold(o);o.visible=false;}
    }
    if(!item?.visible)return null;
    const open=[];
    if(!haart)actor.traverse(o=>{
      if(o.userData.sleeveIndices){
        const rec=hold(o);rec.draw={...o.geometry.drawRange};open.push(rec);
      }else if((o.visible&&(o.name==="Turned_cuff"||o.name.startsWith("Clasp_")))||
        (!o.visible&&o.name.startsWith("ANIM_hand_right")))open.push(hold(o));
    });
    const release=haart?.36:ric?.3:.21;
    body(release);actor.updateMatrixWorld(true);
    basis.copy(actor.matrixWorld).scale(dir.setScalar(scale)).invert();
    matrix.multiplyMatrices(basis,item.matrixWorld);
    const origin=V(),initial=Q(),ratio=V();
    matrix.decompose(origin,initial,ratio);
    const landing=V(haart?-.663:-.553,0,haart?.515:.267);
    const final=turn(item===book?0:PI/2,haart?-.29:ric?-.362:-.621).clone();
    final.premultiply(slope(gradient,landing.x,landing.z));
    // Let the hanging gem come to rest flat with the staff.
    const joint=haart&&item!==book&&hold(at("同调星摆 · 晶坠").parent);
    if(joint){joint.o.quaternion.identity();joint.o.updateMatrixWorld(true);}
    const bounds=new T.Box3();
    const back=item.matrixWorld.clone().invert();
    item.traverseVisible(o=>{
      if(!o.isMesh)return;
      const geo=o.geometry;
      if(!geo.boundingBox)geo.computeBoundingBox();
      matrix.multiplyMatrices(back,o.matrixWorld);
      if(!joint)bounds.union(geo.boundingBox.clone().applyMatrix4(matrix));
      else for(let i=0;i<geo.index.count;i++)
        bounds.expandByPoint(point.fromBufferAttribute(geo.attributes.position,geo.index.getX(i)).applyMatrix4(matrix));
    });
    const corners=[];
    for(const x of [bounds.min.x,bounds.max.x])
      for(const y of [bounds.min.y,bounds.max.y])
        for(const z of [bounds.min.z,bounds.max.z])corners.push(V(x,y,z).multiply(ratio));
    function clearance(pos,rotation){
      let y=-Infinity;
      for(const corner of corners){
        dir.copy(corner).applyQuaternion(rotation);
        y=max(y,ground(pos.x+dir.x,pos.z+dir.z)-dir.y);
      }
      return y+.004;
    }
    landing.y=clearance(landing,final);
    const fall=max(.24,sqrt(max(0,origin.y-landing.y)*.21));
    const held=hold(item);
    return t=>{
      const dt=t-release;
      if(joint)joint.o.quaternion.slerpQuaternions(joint.q,identity,ease(0,fall*.52,dt));
      for(const {o,draw,visible} of open){
        if(draw)o.geometry.setDrawRange(draw.start,dt>=0?o.geometry.index.count:draw.count);
        else o.visible=dt>=0?!visible:visible;
      }
      if(dt<0){
        item.position.copy(held.p);item.quaternion.copy(held.q);return;
      }
      const progress=min(1,dt/fall);
      const bounce=sin(PI*min(1,max(0,(dt-fall)/.172)));
      orientation.slerpQuaternions(initial,final,ease(0,.92,progress));
      point.lerpVectors(origin,landing,progress*(1.16-.16*progress));
      point.y=mix(origin.y,landing.y,progress**2)+.036*sin(PI*progress)+.029*bounce;
      if(progress<.92)point.y=max(point.y,clearance(point,orientation));
      item.parent.updateWorldMatrix(true,false);
      basis.copy(actor.matrixWorld).scale(dir.setScalar(scale));
      matrix.copy(item.parent.matrixWorld).invert().multiply(basis);
      item.position.copy(point).applyMatrix4(matrix);
      item.quaternion.copy(orientation).premultiply(tmp.setFromRotationMatrix(basis.extractRotation(matrix)));
    };
  }

  return function playDeath(s){
    const p=s.player||s.p;
    if(p?.hp!==0||!Number.isFinite(s.fallenAt)){
      if(player)restore();
      return false;
    }
    if(player!==p||stamp!==s.fallenAt){
      if(player)restore();
      player=p;stamp=s.fallenAt;
      readGround();if(haart)hold(carrier);
      p0.copy(pivot.position);q0.copy(pivot.quaternion);hold(pivot);
      for(const {b,start,from} of joints){start.copy(b.position);from.copy(b.quaternion);}
      for(const panel of panels)panel.sy=panel.b.scale.y;
      gear=prepareDrop();
    }
    const t=max(0,min(3,s.time-stamp));
    body(t);
    gear?.(t);
    return true;
  };
}