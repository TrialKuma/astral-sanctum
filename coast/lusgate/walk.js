"use strict";
// Metres. +Y up. Front of the aqueduct looks south (+Z). The west pier is
// centred at (0,0,0), the lift axes at (-3.5,0,0). Floor heights refer to the feet.
(function attach(factory){
 if(typeof module==='object')module.exports=factory(require('./lift.js'),require('./bridle.js'),require('./tour.js'),()=>require('./terrain.js')(require('./survey.js')));
 else globalThis.SunWalk=factory(createCounterweightLift,LusgateBridle,LusgateTour,()=>createLusgateTerrain(LusgateSurvey));
})(function(createLift,bridle,tour,load){
 let survey;
 const field=()=>survey??=load();
 const {cos,sin,abs,PI,hypot,min,max,round,atan2,ceil,floor}=Math;
 const cx=-3.5,turn=PI*2,rise=7.86,unit=rise/4,step=unit/12;
 const stops=[0,23.58,47.16,78.60];
 const names=['拱脚圆厅 · 沿廊出街','望城窗廊','拱侧回廊','日轮巡道'];
 const TA=2/PI,clamp=(x,a,b)=>max(a,min(x,b));
 function road(z){
    const a=max(0,z-9);
    return {x:a*a*.00265+sin(a*.061)**2*2.85,y:-a*.104};
 }
 function pathX(z){
    // One masonry panel spans each five-metre station along the road.
    if(z<9)return 0;
    const j=floor((z-9)/5)*5+9;
    return road(j).x+(road(j+5).x-road(j).x)*(z-j)/5;
 }
 function entry(z){return clamp((6-abs(z))/2.67,0,1)*2.43}
 function stairs(x,z,y){
    const theta=atan2(z,x-cx)*TA;
    const q=theta+4*round((y/unit-theta)/4);
    const level=floor(q+.2),v=clamp((q-level-.2)*20,0,12);
    // Foot contacts use the 12 measured flat treads. Smooth the camera only.
    return {q,y:level*unit+step*ceil(v-1e-7),smooth:level*unit+step*v};
 }
 // The exposed span has rails at 3.36 m. The watch colonnade starts
 // at x=118.5, where the inner faces of the columns narrow the passage.
 function patrolWidth(x){return x<6.12?1.925:x<118.15?2.81:2.03}
 function findStop(y,tol=.09){return stops.findIndex(h=>abs(y-h)<tol)}
 const inDeck=(x,z)=>x>cx-1.063&&x<cx+1.275&&abs(z)<1.072||x>=cx+1.11&&x<cx+1.62&&abs(z)<.525;
 const inBridge=(x,z)=>x>=cx+1.565&&x<cx+3.035&&abs(z)<.54;
 const inHall=(x,z)=>abs(z)<=6.48&&abs(x-entry(z))<.778&&(abs(z)<.637||hypot(x-cx,z)>=5.48)||abs(z)<.637&&x>.6&&x<3.39;
 const start={
    road:[pathX(113),road(113).y,113], approach:[pathX(34),road(34).y,34],
    porch:[0,0,10.3], pier:[2.435,0,0], lift:[cx,0,0],
    stairs:[cx+3.45,0,0], overlook:[4.36,stops[1],-.2], gallery:[4.36,stops[2],.2], top:[6.7,stops[3],0]
 };
 const walks=[
    {id:'north',name:'上城老街',x:6.5,z:-149},
    {id:'east',name:'东拱马道',x:146,z:17},
    {id:'west',name:'西侧引水廊',x:-130,z:-8},
    {id:'south',name:'蓝草坡街',x:start.road[0],z:start.road[2]}
 ];
 function world(at='road',opts={}){
   const land=field(),houses=land.houses;
   const houseAt=houses.get??(index=>houses.byId.find(h=>h.index===index));
   const walkers=tour.createLocals();
   const locations=tour.destinations(houses),highMarker=tour.seals.find(q=>q.high);
   const [x0,y0,z0]=start[at]||start.road;
   const lift=createLift(stops,{initial:max(0,findStop(y0)),maxSpeed:6.4,ramp:1.4,doorTime:.78,...opts});
   const p={x:x0,y:y0,z:z0,camY:y0,angle:at==='pier'||at==='stairs'?-PI/2:at==='top'?PI/2:PI,speed:0,on:at==='lift',kind:at==='lift'?'deck':'floor'};
   let heading=null,arrived=null,track=[],seq='',moved=0,wait=false,blocked=0,destination=-1;
   function ground(x,z,y=p.y){
     const station=findStop(y),d=hypot(x-cx,z),dock=lift.open&&station===lift.station;
     if(inDeck(x,z)&&((p.on&&abs(lift.y-y)<.04)||dock)){
        if(x>cx+1.255&&!dock)return null;
        return {y:lift.y,kind:'deck'};
     }
     if(station>=0&&inBridge(x,z)&&(dock||x>=cx+1.992))return {y:stops[station],kind:'bridge'};
     if(d>=2.97&&d<=4.51){
        const h=stairs(x,z,y);
        if(h.q>=-.157&&h.q<=40.157&&abs(h.y-y)<=step+.002){
           return {y:h.y,kind:'stairs',q:h.q,smooth:h.smooth};
        }
     }
     if(station>=0&&abs(z)<.637&&x>=cx+4.398&&x<2.785)return {y:stops[station],kind:'entry'};
     if(station===0&&inHall(x,z))return {y:0,kind:'hall'};
     if((station===1||station===2)&&x>1.965&&x<=8.53&&abs(z)<1.69){
       const urnZ=station===1?-1.43:1.43;
       if(hypot(x-8.518,z-urnZ)>.65)return {y:stops[station],kind:'gallery'};
     }
     if(station===3){
       if(hypot(x-highMarker.x,z-highMarker.z)<.71)return null;
       const apron=bridle.top(x,z,y);
       if(apron)return apron;
     }
     if(station===3&&x>1.94&&x<151.45&&abs(z)<patrolWidth(x))return {y:stops[3],kind:'top'};
     // A guided outdoor leg cannot enter an unrelated house on the way.
     if(!seq||seq==='visit'||p.kind==='room'){
       const indoor=houses.go(p,x,z);
       if(indoor!==undefined)return indoor;
     }
     const hit=land.sample(x,z);
     return hit&&abs(hit.y-y)<=land.step?hit:null;
   }
   function stepTo(x,z){
     const b=ground(x,z);
     if(!b)return false;
     p.x=x;p.y=b.y;p.z=z;p.on=b.kind==='deck';p.kind=b.kind;p.home=b.home;return true;
   }
   function move(dx,dz,dt){
     // Sweep a foot circle in small increments. No key repeat or frame stall can
     // hop across railings, a closed platform gate, or a turn of the stair.
     const n=max(1,ceil(hypot(dx,dz)/.037)),x0=p.x,z0=p.z;
     dx/=n;dz/=n;
     for(let i=0;i<n;i++){
       if(stepTo(p.x+dx,p.z+dz))continue;
       let r=hypot(p.x-cx,p.z);
       if(p.kind==='stairs'&&r>2.96&&r<4.52){
         const a=atan2(p.z,p.x-cx),q=(-sin(a)*dx+cos(a)*dz)/r;
         if(abs(q)>1e-6&&stepTo(cx+r*cos(a+q),r*sin(a+q)))continue;
       }
       if(abs(dx)>1e-8)stepTo(p.x+dx,p.z);
       if(abs(dz)>1e-8)stepTo(p.x,p.z+dz);
     }
     const delta=hypot(p.x-x0,p.z-z0);
     p.speed=dt>0?delta/dt:0;moved+=delta;
     if(delta>1e-6){
       const a=atan2(p.x-x0,p.z-z0),da=a-p.angle;
       p.angle+=atan2(sin(da),cos(da))*(1-Math.exp(-dt*17));
     }
     return delta;
   }
   function cancel(){arrived=heading=null;track.length=0;seq='';blocked=0;wait=false;destination=-1}
   function request(i){
     if(!Number.isInteger(i)||i<0||i>=stops.length||i===lift.station||!lift.open||!p.on||p.x>cx+1.245||abs(p.z)>1.19)return false;
     cancel();return lift.depart(i);
   }
   function localStation(){
     if(p.on)return lift.open?lift.station:-1;
     if(land.outdoor(p.kind)||p.kind==='room')return -1;
     const i=findStop(p.y);return i>=0&&abs(p.z)<1.94&&p.x>=cx+1.59&&p.x<4.13?i:-1;
   }
   function summon(){
     const i=localStation();if(i<0||p.on||!lift.open||lift.station===i)return false;
     return lift.depart(i);
   }
   function aim(x,z){track.push({x,z})}
   function visit(door=land.doorAt(p)){
     if(!door||!land.outdoor(p.kind))return false;
     if(hypot(p.x-door.x,p.z-door.z)>3.2)return false;
     const h=door.home,path=land.approachDoor(p,door);
     if(!path)return false;
     cancel();track=path.slice();heading={name:h.name,look:door};
     track.push(door.at(h.type==='hall'?-2.21:door.high?-1.26:-1.12));
     seq='visit';return true;
   }
   // Keep a guided walk in the meanders of the western road. At each
   // end ordinary street routing takes over, including exits from homes.
   function streetPath(from,to){
     const road=tour.pass;
     const western=q=>q.x< -112&&q.z< -15;
     const town=q=>q.z>=-15||q.x> -104&&q.z> -47;
     const inbound=western(from)&&town(to);
     if(!inbound&&!(to.id==='valley'&&!western(from)&&town(from)))
       return land.route(from.x,from.z,to.x,to.z);
     const start=inbound?from:to;
     let closest=1;
     for(let i=2;i<road.length;i++){
       const [x,z]=road[i],a=road[closest];
       if(hypot(start.x-x,start.z-z)<hypot(start.x-a[0],start.z-a[1]))closest=i;
     }
     const line=road.slice(closest);
     if(!inbound)line.reverse();
     const path=land.route(from.x,from.z,...line[0]);
     if(!path)return null;
     for(let k=1;k<line.length;k++){
       const [x,z]=line[k];
       if(land.clear(...line[k-1],x,z))path.push({x,z});
       else{
         const bend=land.route(...line[k-1],x,z);
         if(!bend)return null;
         path.push(...bend);
       }
     }
     const end=land.route(...line.at(-1),to.x,to.z);
     return end&&path.concat(end);
   }
   function exitPath(index,goal){
     if(p.kind!=='room')return false;
     const h=houseAt(p.home);
     if(!h)return false;
     const list=index==null?h.doors.slice().sort((a,b)=>
       hypot(a.x-p.x,a.z-p.z)-hypot(b.x-p.x,b.z-p.z)):[h.doors[index]];
     for(const door of list){
       if(!door)continue;
       const joint=door.at(0),outside=door.at(1.68);
       const local=h.local(p.x,p.z);
       const aligned=abs(local.u-door.u)*h.sx<.12&&(local.v-door.v)*h.sz> -1.3;
       const threshold=door.at(h.type==='hall'?-1.78:door.high?-1.23:-1.14);
       const path=aligned?[joint]:houses.route(p,threshold);
       if(!path)continue;
       if(!aligned)path.push(joint);
       let next=[];
       if(goal){
         next=streetPath(outside,goal);
         if(!next)continue;
       }
       return [...path,outside,...next];
     }
     return false;
   }
   function startPath(path,goal,mode){
     if(!path)return false;
     cancel();track=path;heading=goal;seq=mode;return true;
   }
   function leaveHome(index,goal){
     return startPath(exitPath(index,goal),goal,'leave-home');
   }
   function approach(dest){
     if(p.kind==='room')return exitPath(null,dest);
     return land.outdoor(p.kind)&&streetPath(p,dest);
   }
   function navigate(dest){
     return !!dest&&startPath(approach(dest),dest,p.kind==='room'?'leave-home':dest.id||'follow');
   }
   function toFitting(piece){
     const h=houseAt(p.home);
     if(!h||h.role==='home'||p.kind!=='room'||!h.pieces.includes(piece)||!piece.action)return false;
     for(const distance of [1.19,.86,.55])for(const [u,v]of [[0,1],[1,0],[-1,0],[0,-1],[.52,1],[-.52,1]]){
       const x=(piece.w+distance)*u,z=(piece.d+distance)*v;
       const at=h.toWorld((piece.x+piece.c*x+piece.s*z)/h.sx,(piece.z-piece.s*x+piece.c*z)/h.sz);
       const path=houses.route(p,at);
       if(!path||houses.action(h,at)!==piece)continue;
       cancel();track=path;heading={name:h.name,piece,...at,look:h.toWorld(piece.x/h.sx,piece.z/h.sz)};
       seq='walk-to';return true;
     }
     return false;
   }
   // Previewing the street map and actually leaving the room use one
   // route planner. Preview never takes control of the player or the lift.
   function preview(dest){
     if(!locations.includes(dest))return null;
     if(!dest.seal?.high)return approach(dest)||null;
     const stop={x:dest.x,y:dest.seal.y,z:dest.z};
     if(p.kind==='top')return [{x:p.x,y:p.y,z:0},stop];
     // Climbing from the old street is fastest via the ridge junction.
     const [x,,z]=bridle.branch[0],fork=bridle.main.findIndex(q=>q[0]===x&&q[2]===z);
     const upper=p.z< -72&&fork>=0;
     const course=upper?[...bridle.branch].reverse().concat(bridle.main.slice(fork+1)):bridle.main;
     const path=approach({x:course[0][0],z:course[0][2]});
     if(!path)return null;
     for(const [u,y,v] of course.slice(1))path.push({x:u,y,z:v});
     path.push({x:146,y:stop.y,z:0},stop);
     return path;
   }
   function travel(dest){
     const path=preview(dest);
     if(!path)return false;
     return startPath(path,dest,dest.seal?.high?'watch':p.kind==='room'?'leave-home':dest.id);
   }
   function descend(upper=false){
     if(p.kind!=='top'||p.x<118)return false;
     const [x,,z]=bridle.branch[0],fork=bridle.main.findIndex(q=>q[0]===x&&q[2]===z);
     const trail=upper?bridle.main.slice(fork+1).reverse().concat(bridle.branch):[...bridle.main].reverse();
     cancel();if(p.z>=-1.86){aim(p.x,0);aim(146,0)}
     for(const [u,,v]of trail)aim(u,v);
     heading=upper?walks[0]:walks[1];seq='downhill';return true;
   }
   function guide(id){
     const dest=walks.find(d=>d.id===id);
     return !!dest&&land.outdoor(p.kind)&&navigate(dest);
   }
   // Route to the landing without crossing the handrail. A player can start
   // on either side of the pier, in a window recess, on the deck, or mid-lane.
   function approachLanding(){
     if(p.kind==='room')return -1;
     if(p.on){
       if(!lift.open)return -1;
       aim(cx+.635,0);aim(cx+3.55,0);
       return lift.station;
     }
     const outside=land.outdoor(p.kind),loc=outside?0:findStop(p.y),z=abs(p.z),side=p.z<0?-1:1;
     if(p.kind==='stairs'&&localStation()<0)return -1;
     if(outside||p.kind==='hall'&&z>=5.88){
       // Preserve the uninterrupted walk along the original stone centreline.
       if(p.kind==='road'&&p.z>=9&&p.z<=139&&abs(p.x-pathX(p.z))<2.3){
          for(let t=9+floor((p.z-9)/5)*5;t>=9;t-=5)aim(pathX(t),t);
       }else if(outside&&(z>=8.1||abs(p.x)>.82)){
          const path=land.route(p.x,p.z,0,side*8);
          if(!path)return -1;
          track=path;
       }
       if(z>7.16||track.length)aim(0,side*7.16);
       aim(0,side*6.015);aim(2.43,side*3.28);aim(2.43,0);
     }else if(p.y===0&&z>.596&&p.kind!=='stairs'){
       if(z>3.31)aim(2.43,side*3.27);
       aim(2.43,0);
     }else if(loc<0)return -1;
     else if(p.x>1.47){
       if(z>.57&&p.x>2.36)aim(max(2.52,p.x),0);
       aim(2.36,0);
     }
     if(p.x>cx+3.95||track.length)aim(cx+3.55,0);
     return max(0,loc);
   }
   function enter(){
     if(p.on)return false;
     cancel();
     const station=approachLanding();if(station<0)return false;
     aim(-1.28,0);track.push({dock:station});aim(cx,0);
     seq='board';return true;
   }
   // The passenger selects a floor before boarding. Never move an empty
   // platform away from its landing until both feet are clear of the gate.
   // Taking the controls cancels the itinerary, not a lift already in motion.
   function rideTo(i){
     if(!Number.isInteger(i)||i<0||i>=stops.length||i===(land.outdoor(p.kind)?0:findStop(p.y)))return false;
     if(p.on){
       if(!lift.open)return false;
       cancel();aim(cx,0);seq='board';
     }else if(!enter())return false;
     destination=i;return true;
   }
   function exit(){
     if(!p.on||!lift.open)return false;
     cancel();
     aim(cx+.63,0);aim(-.06,0);aim(2.43,0);
     if(lift.station===0){aim(2.43,3.29);aim(0,6.03);aim(0,10.45)}
     else aim(lift.station===3?12:5.74,0);
     seq='leave';return true;
   }
   function cross(){
     if(land.outdoor(p.kind)||p.on||findStop(p.y)!==3||p.kind==='stairs'&&localStation()!==3)return false;
     cancel();
     if(p.x<2.34)aim(2.43,0);
     else if(abs(p.z)>1.92)aim(p.x,0);
     if(p.x<146){
       if(p.x<116)aim(116,0);
       heading=locations.find(d=>d.seal===highMarker);
       aim(heading.x,heading.z);seq='cross';
     }
     else{aim(116,0);aim(7,0);seq='return'}
     return true;
   }
   function lookout(){
     if(land.outdoor(p.kind)||p.on||p.kind==='stairs'&&localStation()<0)return false;
     const k=findStop(p.y);
     if(k!==1&&k!==2||p.x>4.55)return false;
     cancel();if(p.x<2.36)aim(2.43,0);aim(5.68,-1.32);seq='lookout';return true;
   }
   function climb(direction=1){
     if((p.on&&!lift.open)||(direction!==1&&direction!==-1))return false;
     const spiral=p.kind==='stairs'&&localStation()<0;
     const loc=spiral?-1:land.outdoor(p.kind)?0:max(0,findStop(p.y));
     const s=spiral?stairs(p.x,p.z,p.y).q:[0,12,24,40][loc];
     let next=direction===1?[12,24,40].find(n=>n>s+.15):[24,12,0].find(n=>n<s-.15);
     if(next==null)return false;
     cancel();
     if(!spiral){
       if(approachLanding()<0)return false;
       aim(cx+3.55,0);
     }
     const start=spiral?s:(p.kind==='stairs'?stairs(p.x,p.z,p.y).q:s);
     for(let q=start+direction*.036;(next-q)*direction>0;q+=direction*.036)
       track.push({x:cx+3.55*cos(q*PI*.5),z:3.55*sin(q*PI*.5),step:direction});
     track.push({x:cx+3.55,z:0,step:direction});
     if(next===0){
       // Clear the last tread and face the daylit porch. From this side of
       // the bend the player can walk straight out or still call the lift.
       aim(2.43,0);
       heading={x:entry(1.78)+.27,z:1.78,look:{x:.19,z:6.36}};
       aim(heading.x,heading.z);
     }
     seq='climb';return true;
   }
   function advance(dt,vx=0,vz=0,fast=false){
     if(!Number.isFinite(dt)||dt<=0||![vx,vz].every(Number.isFinite))return;
     tour.updateLocals(walkers,p,dt,land);
     if(vx||vz)cancel();
     const carried=p.on;
     lift.advance(dt);
     if(carried){p.y=lift.y;p.camY=p.y}
     if(seq==='ride'&&lift.open)exit();
     let mag=hypot(vx,vz),speed=fast?5.45:3.58;
     if(p.kind==='stairs')speed=fast?3.85:2.58;
     if(p.on||p.kind==='bridge'||p.kind==='hall'||p.kind==='room'||p.kind==='entry')speed=min(2.35,speed);
     if(!(vx||vz)&&track.length){
       wait=false;
       while(track.length&&!mag){
         const t=track[0];
         if('dock' in t){
           if(!lift.open||lift.station!==t.dock){
             if(lift.open)lift.depart(t.dock);
             wait=true;break;
           }
           track.shift();continue;
         }
         vx=t.x-p.x;vz=t.z-p.z;mag=hypot(vx,vz);
         if(mag<=(land.outdoor(p.kind)||p.kind==='room'?.0001:.041)){track.shift();mag=vx=vz=0}
       }
       if(!track.length){
         if(seq==='board'&&destination>=0&&request(destination))seq='ride';
         else{
           const site=heading;
           cancel();
           if(site&&hypot(p.x-site.x,p.z-site.z)<.1)arrived={site};
         }
       }
       speed=(land.outdoor(p.kind)||p.kind==='top')?5.2:speed;
     }
     if(mag>1e-6){
       const scale=track.length?min(1,dt*speed/mag):dt*speed/max(1,mag);
       const length=move(vx*scale,vz*scale,dt);
       if(track.length)blocked=length<.0001?blocked+dt:0;
       if(blocked>.5)cancel();
     } else p.speed=0;
     if(!p.on)p.camY+=(p.y-p.camY)*(1-Math.exp(-dt*16));
   }
   const initialGround=ground(p.x,p.z);
   if(initialGround)p.kind=initialGround.kind;
   return {p,lift,walkers,feed:{x:0,z:0,at:-Infinity},chime:-Infinity,ground,move,advance,request,summon,localStation,guide,navigate,locations,preview,travel,descend,visit,leaveHome,toFitting,enter,rideTo,exit,climb,cross,lookout,cancel,
     get home(){return p.kind==='room'?houseAt(p.home):null},
     get door(){return land.outdoor(p.kind)?land.doorAt(p):null},
     get fitting(){const h=this.home;return h&&h.role!=='home'?houses.action(h,p):null},
     get target(){return heading},get arrived(){return arrived},
     get mode(){return seq},get destination(){return seq==='ride'?lift.destination:destination},get waiting(){return wait},get distance(){return moved},get next(){return track[0]}};
 }
 return {parcelIds:true,get terrain(){return field()},walks,patrolWidth,cx,step,rise,unit,stops,names,turn,start,road,pathX,stairs,entry,world,findStop,clamp};
});
