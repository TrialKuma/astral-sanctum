"use strict";

// Cast in the hall's own coordinates. The baked faces cover the parts that
// aren't rectangle colliders: overhanging roofs, vaults and open stairwells.
// Groups of neighbouring triangles share a bound. No copies of the vertices
// or per-frame traversal of the scene graph are needed.
function makeReachProbe(T,root,plan){
  const ray=new T.Ray(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3();
  const packets=[],size=48*3;
  for(const mesh of root.children){
    if(!mesh.isMesh||mesh.isInstancedMesh||mesh.name==="Resonance")continue;
    const g=mesh.geometry,vertices=g.attributes.position.array,ids=g.index.array;
    const bounds=new Float32Array(Math.ceil(ids.length/size)*6);
    g.computeBoundingBox();
    for(let i=0,j=0;i<ids.length;i+=size,j+=6){
      const end=Math.min(ids.length,i+size);
      let x=Infinity,y=Infinity,z=Infinity,u=-Infinity,v=-Infinity,w=-Infinity;
      for(let k=i;k<end;k++){
        const off=3*ids[k],px=vertices[off],py=vertices[off+1],pz=vertices[off+2];
        x=Math.min(x,px);u=Math.max(u,px);y=Math.min(y,py);v=Math.max(v,py);
        z=Math.min(z,pz);w=Math.max(w,pz);
      }
      bounds[j]=x;bounds[j+1]=y;bounds[j+2]=z;
      bounds[j+3]=u;bounds[j+4]=v;bounds[j+5]=w;
    }
    packets.push({bounds,box:g.boundingBox,ids,vertices});
  }
  // Room props are instances of the shared kit. Their number and GPU order
  // change with culling, so use the same footprint as locomotion instead.
  const props=plan.blocks.filter(o=>o.kind!=="stringer"&&o.kind!=="end"&&o.kind!=="rail");
  const {origin:p,direction:d}=ray;
  let ix,iy,iz,limit;
  function box(x,y,z,X,Y,Z){
    const u=(x-p.x)*ix,v=(y-p.y)*iy,w=(z-p.z)*iz;
    const U=(X-p.x)*ix,V=(Y-p.y)*iy,W=(Z-p.z)*iz;
    const start=Math.max(0,Math.min(u,U),Math.min(v,V),Math.min(w,W));
    const end=Math.min(limit,Math.max(u,U),Math.max(v,V),Math.max(w,W));
    return end>=start?start:Infinity;
  }
  function solid(x,y,z,w,h,depth){
    const across=w*.5+.13,along=depth*.5+.13;
    const t=box(x-across,y-.08,z-along,x+across,y+h+.09,z+along);
    if(t>0&&t<limit)limit=t;
  }
  return (from,dir,length,opens)=>{
    p.copy(from);d.copy(dir);limit=length+.2;
    ix=1/(d.x||1e-12);iy=1/(d.y||1e-12);iz=1/(d.z||1e-12);
    for(const o of props)solid(o.x,o.y,o.z,o.w,o.h,o.d);
    for(const door of plan.doors){
      const w=door.w*.5,slide=(.5+opens[door.id])*w;
      for(const sign of [-1,1]){
        if(door.side)solid(door.x,door.y,door.z+sign*slide,.26,3.62,w);
        else solid(door.x+sign*slide,door.y,door.z,w,3.62,.26);
      }
    }
    for(const {bounds:r,box:{min,max},ids,vertices} of packets){
      if(box(min.x,min.y,min.z,max.x,max.y,max.z)>limit)continue;
      for(let j=0,i=0;j<r.length;j+=6,i+=size){
        if(box(r[j],r[j+1],r[j+2],r[j+3],r[j+4],r[j+5])>limit)continue;
        const end=Math.min(i+size,ids.length);
        for(let k=i;k<end;k+=3){
          a.fromArray(vertices,3*ids[k]);b.fromArray(vertices,3*ids[k+1]);c.fromArray(vertices,3*ids[k+2]);
          if(ray.intersectTriangle(a,b,c,false,hit))limit=Math.min(limit,hit.distanceTo(p));
        }
      }
    }
    return Math.max(0,limit-.2);
  };
}

// Keep the eye on the same side of the masonry as the player. A short
// physical boom in a room avoids seeing the rafters flash past the lens.
// Obstructions shorten the boom. Zoom and pitch input own the lens, so
// looking past a door jamb doesn't stretch the scene or change its scale.
function makeReachCamera(T){
  const {min,max,hypot,atan,atan2,tan,exp,abs}=Math;
  const {lerp,smoothstep,degToRad}=T.MathUtils;
  const origin=new T.Vector3(),dir=new T.Vector3(),up=new T.Vector3();
  const prior=new T.Vector3(),priorAxis=new T.Vector3(),probeFrom=new T.Vector3(),probeAxis=new T.Vector3();
  const rim=new T.Vector3(),edgeRay=new T.Vector3();
  let previous,arm,climb,span,extension,hidden,aim;
  return function fit(slot,r,camera,p,foot,sn,cs,tilt,close,dt,snap,vista=0){
    if(!slot){previous=null;return;}
    const {site}=slot,eye=camera.position,q=r.local;
    slot.probe??=makeReachProbe(T,slot.hall.root,site.plan);
    const point=site.local(eye.x,eye.z);
    origin.set(q.x,foot-site.base+lerp(1.26,1.76,close),q.z);
    dir.set(point.x,eye.y-site.base,point.z).sub(origin);
    const wish=dir.length();
    if(wish<.001){previous=null;return;}
    dir.multiplyScalar(1/wish);
    const flat=hypot(dir.x,dir.z),pitch=atan2(dir.y,flat);
    const reset=snap||previous!==slot||prior.distanceToSquared(origin)>9;
    previous=slot;
    const normal=r.inside?min(8.5,(site.H-2.32)/max(.15,dir.y)):14;
    const desired=lerp(normal,wish,smoothstep(vista,0,.6));
    span=reset?desired:lerp(span,desired,1-exp(-dt*6));
    const length=min(wish,span);
    // The lintel may cover the head even when the chest is in sight.
    // Trace the top edge of the sight line to the same candidate eye.
    function edge(from,axis,dist,offset){
      rim.copy(from);rim.y+=offset;
      edgeRay.copy(axis).multiplyScalar(dist);edgeRay.y-=offset;
      const length=edgeRay.length();
      const free=slot.probe(rim,edgeRay.multiplyScalar(1/length),length,r.opens);
      return free>=length-.001?dist:dist*free/length;
    }
    function clearance(from,axis,run){
      let center=slot.probe(from,axis,run,r.opens);
      if(center>1.5&&close<.85)center=edge(from,axis,center,1.19-.5*close);
      // At street level a sloping eave can graze the lens from below.
      if(center>1.55&&axis.y<.5&&close<.97)center=edge(from,axis,center,-.93-.45*close);
      return center;
    }
    const wall=clearance(origin,dir,length);
    let clear=wall;
    const minimum=min(wish,3.87)*(1-smoothstep(close,.25,.88));
    let room=minimum;
    // Looking along a wall when passing through a doorway leaves little
    // space above the player. Approach the aperture gradually, including
    // the lintel, rather than snapping to the door thickness for one step.
    for(const door of site.plan.doors){
      const aperture=r.opens[door.id];
      if(aperture<=0||abs(q.y-door.y)>.4)continue;
      const dx=q.x-door.x,dz=q.z-door.z;
      const depth=abs(door.side?dx:dz),offset=abs(door.side?dz:dx);
      const ease=(1-smoothstep(depth,1,3.6))*(1-smoothstep(offset,door.w*.5,door.w*.5+1))*aperture;
      const along=door.side?dir.z:dir.x,across=door.side?dir.x:dir.z;
      const parallel=abs(along)/max(.01,flat);
      // At shoulder height the arm can pass through the opening. Only
      // ease it in on the side where it would graze the near doorpost.
      const manual=smoothstep(close,.28,.68);
      if(ease&&manual&&flat>.001){
        const side=door.side?dz:dx,depthToDoor=door.side?-dx:-dz;
        for(const sign of [-1,1]){
          const edge=sign*door.w*.5-side;
          const ahead=(depthToDoor*across+edge*along)/flat;
          if(ahead<0)continue;
          const miss=abs(depthToDoor*along-edge*across)/flat;
          const weight=smoothstep(ahead,0,.65)*(1-smoothstep(miss,.46,1.18));
          clear=min(clear,lerp(length,max(.5,ahead-.18)/flat,manual*ease*weight));
        }
      }
      if(!minimum)continue;
      // Looking straight through an open doorway, keep the boom under
      // the lintel. Pitching up here would oscillate between both rooms.
      const straight=(1-smoothstep(parallel,.2,.78))*(1-smoothstep(depth,2.65,3.9))
        *(1-smoothstep(offset,door.w*.38,door.w*.5))*aperture;
      room=min(room,lerp(minimum,1.75,straight));
      if(!ease)continue;
      const gap=door.w*.5-offset-.48;
      const run=max(.22,gap)/max(.1,parallel);
      const head=hypot(run,1.84);
      room=min(room,lerp(minimum,head,ease));
      clear=min(clear,lerp(length,min(head,run/max(.01,flat),1.84/max(.01,dir.y)),ease*(1-manual)));
    }
    // A forecast is a speed limit, never a collision this frame.
    if(!reset)clear=min(wall,lerp(arm,clear,1-exp(-dt*(clear<arm?18:5.6))));
    // Anticipate a jamb or cross-beam while turning or running, without
    // smoothing through solid geometry when the user reverses direction.
    if(!reset&&dt>0&&(origin.distanceToSquared(prior)>.00001||priorAxis.dot(dir)<.9999999)){
      for(const seconds of [.033,.072,.13,.21]){
        const t=seconds/max(.01,dt);
        probeFrom.lerpVectors(prior,origin,1+t);
        probeAxis.lerpVectors(priorAxis,dir,1+t).normalize();
        const next=clearance(probeFrom,probeAxis,length);
        if(next<arm)clear=min(clear,lerp(arm,next,min(1,dt*1.35/seconds)));
      }
    }
    prior.copy(origin);priorAxis.copy(dir);
    arm=clear;
    // Backed against a wall, raise only as far as the ceiling allows.
    // Keep manual shoulder views horizontal and let the eye take over.
    const wanted=arm<room?max(0,Math.acos(min(1,flat*arm/room))-pitch):0;
    climb=reset?wanted:lerp(climb,wanted,1-exp(-dt*(wanted>climb?24:10)));
    let distance=arm,angle=pitch;
    if(climb>.001&&flat>.001){
      const raised=min(1.56,pitch+climb);
      const factor=Math.cos(raised)/flat;
      up.set(dir.x*factor,Math.sin(raised),dir.z*factor);
      const safe=clearance(origin,up,min(wish,max(room,arm)));
      if(safe>arm||safe>max(1.63,arm*.68)){dir.copy(up);distance=safe;angle=raised;}
    }
    extension=reset?distance:min(distance,lerp(extension,distance,1-exp(-dt*10)));
    distance=extension;
    hidden=distance<(!reset&&hidden?1.51:1.26);
    // Stay on the tested ray even at the last centimetres of travel.
    // Hiding the head should never teleport the eye to the runner.
    const target=site.point(q.x+dir.x*distance,q.z+dir.z*distance);
    eye.set(target.x,site.base+origin.y+dir.y*distance,target.z);
    const input=camera.fov;
    const roomFov=lerp(73,58,smoothstep(camera.aspect,.63,1.62));
    const blend=(1-smoothstep(close,.18,.91))*(1-smoothstep(vista,0,.6));
    camera.near=.045;
    camera.fov=lerp(input,max(input,roomFov),blend);
    camera.updateProjectionMatrix();
    const shift=max(-.22,min(.22,tan(tilt-pitch)/tan(degToRad(input)*.5)));
    let framing=min(1.27,angle+atan(shift*tan(degToRad(camera.fov)*.5)));
    if(close<.72){
      const back=max(.01,(eye.x-p.x)*sn+(eye.z-p.z)*cs);
      const boots=atan2(eye.y-foot,back),crown=atan2(eye.y-foot-2.58,back);
      const adjust=(1-smoothstep(distance,2.7,5.2))*(1-smoothstep(close,.2,.72));
      framing=lerp(framing,min(1.27,(boots+crown)*.5),adjust);
    }
    aim=reset?framing:lerp(aim,framing,1-exp(-dt*14));
    tilt=lerp(tilt,aim,(1-smoothstep(close,.4,.86))*(1-smoothstep(vista,0,.6)));
    camera.lookAt(eye.x-sn,eye.y-tan(tilt),eye.z-cs);
    return {tilt,hidden};
  };
}
