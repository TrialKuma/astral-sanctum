"use strict";
// Keep the same framing on the slope and at the beacon. Retract at the
// actual doorway or a solid object, not just because the pier is nearby.
function createArchCamera(w,returnYaw){
  const {abs,atan2,cos,sin,min,max,exp,PI}=Math,{clamp,cx,terrain}=SunWalk;
  const farZoom=10.5,nearZoom=5.1,near=()=>zoom<=7.3;
  const slope=z=>clamp(.20-(z-14)*.00375,-.18,.22);
  const offset=r=>min(.94,max(0,(r-1.1)*.091));
  // Entering on foot preserves the bearing from the pass.
  const gate=LusgateTour.pass[0];
  const edge=(x,z)=>(.96-Math.hypot(x/204,z/172))*172;
  const path=(x,z)=>Math.hypot(x-gate[0],z-gate[1]);
  // The outer field camera has no knowledge of the city's walls or eaves.
  // Only doors within a 10 m walk of the transition can affect the mix.
  const outskirts=terrain.houses.byId.flatMap(h=>h.doors)
    .filter(d=>min(path(d.x,d.z),edge(d.x,d.z))<26.5+10);
  // Crossing the foothills on foot preserves the current bearing along
  // the whole western and northern lip, including side paths.
  const saddle=()=>{
    const {x,z}=w.p;
    // All around the perimeter the adjacent promontories share a
    // continuous grade. Preserve the incoming bearing on those shores too.
    // The campaign's chart is a top-level const, not a window property.
    if((typeof Coast==="undefined"||!Coast?.uplands?.coastBoxes?.length)&&(z>35||x>117||z> -76&&x> -147))return path(x,z);
    return min(path(x,z),max(0,edge(x,z)));
  };
  let yaw=saddle()<15?returnYaw:w.p.z>70?-.19:0,tilt=slope(w.p.z),arm,zoom=farZoom;
  let manual=false,mode="",destination=-1,viewpoint=null,subject=null,arrival=null;
  // End a guided walk facing the view, with no automatic turn when the
  // player interrupts, uses the stick, or has taken over the orbit.
  const vistas={north:[-1,-18,.25],east:[23,0,-.1],west:[-55,8,-.045],south:[0,0,-.17]};
  function turn(delta,lift){
    manual=true;
    yaw=(yaw+delta)%(PI*2);
    tilt=clamp(tilt+lift*1.5,-1.22,1.23);
    return yaw;
  }
  function magnify(delta){
    zoom=delta?clamp(zoom*exp(delta),1.5,18):near()?farZoom:nearZoom;
    return near();
  }
  function pose(player,eyeFloor,aspect,dt){
    const {p,lift}=w;
    const riding=p.on&&!lift.open,outside=terrain.outdoor(p.kind);
    const route=w.mode==="ride"?"":w.mode;
    if(mode!==route||riding&&destination!==lift.destination){
      subject=w.target;
      viewpoint=null;
      mode=route;
      if(mode||riding)manual=false;
      destination=riding?lift.destination:-1;
    }
    // A short guided step may begin and end between two render frames.
    // Consume the completed leg once. Free look always wins afterwards.
    if(arrival!==w.arrived){
      arrival=w.arrived;
      const q=arrival?.site;
      if(q&&!manual){
        if(vistas[q.id])viewpoint=vistas[q.id];
        else if(q.look){
          const high=q.seal?.high;
          const face=atan2(p.x-q.look.x,p.z-q.look.z);
          const side=q.seal&&!high?min(.95,.52+aspect*.42):0;
          const open=side&&terrain.outdoor(p.kind)&&![1.5,2.8,4.2,5.5].some(r=>
            terrain.cameraBlocked(p.x+r*sin(face-side),p.y+1.52+.34*r,p.z+r*cos(face-side)));
          viewpoint=[q.look.x,q.look.z,high?.406:q.seal?.32:q.piece?.24:q.id==="chime"?-.162:.11,open?side:0];
        }
      }
    }
    if(p.speed>.01||manual)viewpoint=null;
    if(!manual){
      let a=yaw,t=tilt;
      if(viewpoint){
        a=atan2(p.x-viewpoint[0],p.z-viewpoint[1])-(viewpoint[3]||0);t=viewpoint[2];
      }else if(w.home){
        const h=w.home;
        if(mode==="walk-to"&&subject?.look){
          a=atan2(p.x-subject.look.x,p.z-subject.look.z);t=.32;
        }else if(mode==="leave-home"&&w.next){
          a=atan2(p.x-w.next.x,p.z-w.next.z);t=.117;
        }else{
          a=mode==="visit"?h.a:yaw;
          const q=mode==="visit"&&h.role!=="home"&&h.pieces.find(k=>k.action);
          if(q){
            const target=h.toWorld(q.x/h.sx,q.z/h.sz);
            if(Math.hypot(target.x-p.x,target.z-p.z)>1)a=atan2(p.x-target.x,p.z-target.z);
          }
          t=h.type==="hall"?.118:.18;
        }
      }else if(w.next?.step){
        const up=w.next.step>0;
        a=-atan2(p.z,p.x-cx)-(up?PI+.32:-.32);
        t=up?-.235:.33;
      }else if(w.waiting){a=PI/2;t=-.045;}
      else if(mode){
        if(outside){
          const d=w.next;
          if(d&&"x" in d)a=atan2(p.x-d.x,p.z-d.z);
          const grade=d&&"x" in d?(terrain.sample(d.x,d.z,false).y-p.y)/max(1,Math.hypot(d.x-p.x,d.z-p.z)):0;
          t=p.kind==="road"&&p.z>0&&(mode==="board"||mode==="climb")?
            slope(p.z):clamp(.21-grade,-.19,.52);
        }else if((mode==="watch"||mode==="downhill")&&w.next){
          a=atan2(p.x-w.next.x,p.z-w.next.z);t=.12;
        }else if(mode==="cross"||mode==="return"){
          a=mode==="cross"?-PI/2:PI/2;t=0;
        }else{a=atan2(-sin(p.angle),-cos(p.angle));t=.033;}
      }else if(p.on){
        const start=clamp((6-lift.y)/6,0,1);
        a=-start*.082;t=-.061+.385*lift.y/78.6-start*.467;
      }else if(p.kind==="gallery"){a=0;t=p.y>28?.253:.047;}
      else if(p.kind==="top"&&p.x>146){a=-PI/2;t=-.108;}
      else if(outside)t=p.kind==="road"&&p.z>0?slope(p.z):.235;
      const f=1-exp(-dt*(mode==="climb"?5.7:3.6));
      yaw+=atan2(sin(a-yaw),cos(a-yaw))*f;tilt+=(t-tilt)*f;
    }
    // Keep the lens fixed as the player moves. On a wide screen the same
    // vertical coverage needs a longer arm with the horizontal FOV cap.
    const fov=min(aspect<1?62:51.6,2*atan2(Math.tan(43.8*PI/180),aspect)*180/PI);
    const scale=Math.tan(31*PI/180)/Math.tan(fov*PI/360);
    const wanted=zoom*scale;
    const sn=sin(yaw),cs=cos(yaw),rise=.055+sin(tilt)*.96;
    const height=r=>max(.36,1.55+rise*r);
    const blocked=(r,side,y)=>terrain.cameraBlocked(p.x+r*sn+side*cs,p.camY+y,p.z+r*cs-side*sn);
    let limit=0;
    if(p.kind==="top")limit=clamp((p.x-2.45)/4,0,1)*wanted;
    else if(outside){
      limit=abs(p.x)<1.15?clamp((abs(p.z)-6.48)/1.12,0,1)*wanted:wanted;
      // Keep the camera in front of uphill banks and house walls even
      // when the player runs out of a narrow passage while turning.
      // On zoom-in the easing arm can still be longer than the target.
      // Sweep its full reach before applying the new bearing.
      const reach=max(limit,arm??0);
      for(let r=.15;r<=reach+.15;r+=.15){
        if(blocked(r,offset(r),height(r))){
          const stop=max(0,r-.19);
          limit=min(limit,stop);arm=min(arm??limit,stop);
          break;
        }
      }
    }
    if(p.kind==="top"&&sin(yaw)<0)limit=min(limit,max(0,(p.x-1.85)/-sin(yaw)));
    if(p.kind==="top"&&p.x>118){
      const wall=sin(yaw)>.001?(151.63-p.x)/sin(yaw):wanted;
      const colonnade=abs(cos(yaw))>.001?(1.91-Math.sign(cos(yaw))*p.z)/abs(cos(yaw)):wanted;
      limit=max(0,min(limit,wall,colonnade));
      arm=min(arm??limit,limit);
    }
    if(w.home)arm=0;
    arm??=limit;
    arm+=(limit-arm)*(1-exp(-dt*(limit<arm?13:5)));
    // The shoulder stops moving sideways at .94 m. With a long boom
    // its straight sight line can cut a corner the orbit itself cleared.
    if(outside&&arm>13){
      const slope=offset(arm)/arm,grade=(height(arm)-1.55)/arm;
      for(let r=.15;r<arm;r+=.15)if(blocked(r,r*slope,1.55+r*grade)){
        arm=max(0,r-.19);break;
      }
    }
    if(outside)while(arm>0&&blocked(arm,offset(arm),height(arm)))arm=max(0,arm-.075);
    if(arm<.014)arm=0;
    // The walking outline excludes little ledges below a sill. If
    // already pressed against one in first person, move only the lens.
    let dx=0,dz=0;
    if(outside&&!w.home&&!arm&&!terrain.obstructed(p.x,p.camY+1.55,p.z)&&blocked(0,0,1.55)){
      clear:for(let d=.12;d<=.84;d+=.12)for(let i=0;i<8;i++){
        const x=d*sin(i*PI/4),z=d*cos(i*PI/4);
        if(!terrain.cameraBlocked(p.x+x,p.camY+1.55,p.z+z)){dx=x;dz=z;break clear;}
      }
    }
    const side=offset(arm);
    const gaze=p.on&&!manual&&!mode?clamp((lift.y-1.6)/5,0,1)*clamp(1+p.z,0,1):0;
    return {yaw,tilt,x:player.x+dx+arm*sn+side*cs,
      y:eyeFloor+height(arm)+gaze*.09,
      z:player.z+dz+arm*cs-side*sn-gaze,
      hidden:arm<3.8*scale,close:1,halfWidth:72,halfDepth:78,far:740,fov};
  }
  // The field and street eyes can both clear a bank while their blended
  // position lands inside it. Sweep the final sight line in survey space.
  // A clear ray leaves the framing and the local camera arm untouched.
  function clipTransition(player,eyeFloor,eye){
    const p=w.p;
    if(!terrain.outdoor(p.kind))return;
    const dx=eye.x-player.x,dz=eye.z-player.z,dy=eye.y-eyeFloor-1.55;
    const run=Math.hypot(dx,dz);
    if(run<.001)return;
    // Sample short arms more finely where a sideways shoulder can graze
    // a stone course. Long shots use the same spacing as the city orbit.
    const step=clamp(run/240,.025,.15);
    for(let r=step;r<run+step;r+=step){
      const t=min(1,r/run),x=p.x+t*dx,z=p.z+t*dz;
      if(!terrain.contains(x,z))break;
      if(!terrain.cameraBlocked(x,p.camY+1.55+t*dy,z))continue;
      const stop=max(0,min(r,run)-.19),f=stop/run;
      eye.x=player.x+dx*f;eye.y=eyeFloor+1.55+dy*f;eye.z=player.z+dz*f;
      if(stop<3.8*Math.tan(31*PI/180)/Math.tan(eye.fov*PI/360))eye.hidden=true;
      break;
    }
  }
  return {world:w,returnYaw,pose,turn,magnify,clipTransition,
    get approach(){
      if(w.home)return 1;
      const distance=saddle();
      if(distance>=26.5)return 1;
      const a=clamp((distance-1.5)/25,0,1),base=a*a*(3-2*a);
      // Finish the handoff before reaching the stoop on either side of a
      // house. A prompt can disappear on a turn, so use continuous distance
      // to the doors, including height on streets above a switchback.
      const {x,y,z}=w.p;
      let nearest=100;
      for(const d of outskirts)nearest=min(nearest,(d.x-x)**2+(d.z-z)**2+(d.cap-y)**2);
      const b=clamp((10-Math.sqrt(nearest))/6,0,1);
      // A few stoops face the coast. Fade the local correction to zero
      // before stepping off the city sheet and onto a neighbouring trail.
      const c=clamp((distance-.1)/1.8,0,1);
      return base+(1-base)*b*b*(3-2*b)*c*c*(3-2*c);
    },get closeUp(){return near();}};
}
