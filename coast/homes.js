"use strict";

// Open-front houses share the street's world coordinates. NPC navigation and
// shots still use the solid lot. Only the player can use the narrow threshold.
globalThis.CoastHomes=(()=>{
  const {sin,cos,abs,hypot,min,max,floor}=Math;
  const south={w:4.40,d:3.18,iw:4.16,id:2.94,jamb:.93,hinge:3,floor:.22,height:3.65,apron:4.16,single:true};
  const town={w:4,d:2.88,iw:3.76,id:2.64,jamb:1.16,hinge:2.60,floor:0,height:4.39,apron:3.36};
  const cell=(x,z)=>floor(x/16)*4096+floor(z/16);
  function local(a,x,z){
    const dx=(x-a.x)/a.k,dz=(z-a.z)/a.k;
    return {u:a.c*dx-a.s*dz,v:a.s*dx+a.c*dz};
  }
  function world(a,u,v){
    return {x:a.x+a.k*(a.c*u+a.s*v),z:a.z+a.k*(a.c*v-a.s*u)};
  }
  // Local X, Z, heading towards the lane, and household. The order is the
  // port landmark order so existing home IDs stay stable. Give each roof its
  // own parcel instead of shrinking the building to fit a decoration socket.
  function harborLots(chart,port){
    const {w,d,apron}=south;
    const parcels=[
      [20.6,69.5,-1.54,0],[34.1,90,.43,1],[-8.6,102.2,2.71,0],
      [-74.8,42.5,-.18,1],[30.6,-120.9,-.65,1],[-121.4,54.4,-2.91,0],
      [-138.1,41.4,-.89,1],[-58.8,100.8,2.56,0],[-56.2,66.5,-1.77,0],
      [90.5,56.2,-2.48,1],[65.2,85,-2.05,1],[21.8,90,-1.51,0]
    ];
    return parcels.map(([ox,oz,yaw,variant])=>{
      const x=port.x+ox,z=port.z+oz,c=cos(yaw),s=sin(yaw);
      const ground=(u,v)=>chart.height(port,x+c*u+s*v,z+c*v-s*u);
      // A ridge can cross the middle of an edge. Sample the whole slab,
      // keeping the rock plinth below and the plank floor above the grass.
      let high=-Infinity;
      for(let u=-4;u<=4;u++)for(let v=-3;v<=3;v++)high=max(high,ground(u*w/4,v*d/3));
      const sill=high+.045,porchDepth=sill+south.floor-ground(0,apron);
      // Front counters and the hung net extend .50 beyond the wall.
      // The centre passage still hands off to the steps at the apron.
      return {key:"cottage",model:"chartHouse",x,z,yaw,scale:1,variant,sill,porchDepth,
        footprint:{c,s,w,d,apron,pad:.55,front:.36}};
    });
  }
  function furniture(room){
    return room.blocks.map(([x,z,w,d,yaw=0,h=1.5])=>({x,z,w:w*.5,d:d*.5,c:cos(yaw),s:sin(yaw),h}));
  }
  function hits(b,u,v,pad){
    const dx=u-b.x,dz=v-b.z;
    const x=max(0,abs(dx*b.c-dz*b.s)-b.w),z=max(0,abs(dx*b.s+dz*b.c)-b.d);
    return x*x+z*z<pad*pad;
  }
  function passable(a,u,v){
    const {iw,id,jamb,hinge,single,right,lift}=a.spec;
    const r=(a.harbor||a.region==="guild"&&!a.hall ? .41 : .285)/a.k,offset=u-a.door;
    if(abs(u)>iw-r||v< -id+r)return false;
    if(v>id-r)return abs(offset)<jamb-r-.065;
    // Leaves fold against the inside of the jambs. Give their free ends
    // clearance even while the player is running diagonally out of a room.
    const edge=single?(right?offset:-offset):abs(offset);
    if(!lift&&abs(edge-jamb)<r+.075&&v>hinge-(single?2:1)*jamb-r)return false;
    for(const b of a.blocks)if(hits(b,u,v,r))return false;
    return true;
  }
  function opening(a,p){
    const {u,v}=local(a,p.x,p.z);
    if(abs(u)<a.spec.iw&&v> -a.spec.id&&v<a.spec.d)return 1;
    const d=hypot(max(0,abs(u-a.door)-a.spec.jamb*.64),v-a.spec.d)*a.k;
    if(v<a.spec.d-.1)return 0;
    const t=min(1,max(0,(3.15-d)*.48));
    return t*t*(3-2*t);
  }
  function create(chart){
    const list=[],sectors=new Map(),lots=new WeakMap();
    function register(row,data){
      const {spec,plans}=data;
      const {x,z,yaw,k,sy,base}=data;
      const variant=data.variant??(Math.abs(Math.imul(Math.round(x*19),31)+Math.round(z*23))%plans.length);
      const layout=data.layout??plans[variant],id=list.length;
      const zone=data.region==="north"?"north-ebisdo":data.region;
      const district=zone==="guild"?"联合工会":chart.byId.get(zone).name;
      const a={...data,district,id,variant,layout,door:spec.u??0,c:cos(yaw),s:sin(yaw),y:base+sy*spec.floor,blocks:furniture(layout)};
      list.push(a);lots.set(row,a);
      // Include the exterior steps and a full roll on either side.
      const r=hypot(spec.w,spec.apron)*k+5;
      for(let i=floor((x-r)/16);i<=floor((x+r)/16);i++)for(let j=floor((z-r)/16);j<=floor((z+r)/16);j++){
        const key=i*4096+j;
        if(!sectors.has(key))sectors.set(key,[]);
        sectors.get(key).push(a);
      }
      return a;
    }
    for(const p of chart.layout.port?.landmarks||[]){
      if(p.model!=="chartHouse")continue;
      const {x,z,yaw,variant,sill:base,porchDepth}=p;
      register(p,{region:"port",harbor:true,spec:south,plans:HarborHomesLayout(south.floor),
        x,z,yaw,variant,k:1,sy:1,base,porchDepth,roofline:{x,z,base,w:4.83,d:3.77,sy:1,h:7.15,wall:4.50}});
    }
    const r=chart.byId.get("plorant")?.survey;
    if(r)for(let i=0;i<r.lots.length;i++){
      const row=r.lots[i];
      if(row.kind!=="house")continue;
      const a=register(row,{region:"plorant",spec:town,plans:PlorantHomesLayout,x:row.x+r.x,z:row.z+r.z,yaw:row.yaw,k:row.w/8,sy:1,
        base:row.sill,foundation:max(1,(row.sill-row.y+.5)/1.2)});
      const roof=r.lots[i+1],trim=r.lots[i+2];
      if(roof?.kind==="roof")lots.set(roof,a);
      if(trim?.roofTrim)lots.set(trim,a);
    }
    // Home IDs are stored in chapter handoffs. Append the new pass lots
    // after the existing northern homes so no old room changes its index.
    const wayside=[];
    globalThis.GuildHomes?.register(chart,(row,data)=>{
      if(row.wayside)wayside.push([row,{...data,wayside:true}]);
      else return register(row,data);
    });
    globalThis.NorthHomes?.register(chart,register);
    for(const [row,data] of wayside)register(row,data);
    const empty=[],near=(x,z)=>sectors.get(cell(x,z))||empty;
    function room(x,z){
      for(const a of near(x,z)){
        const {u,v}=local(a,x,z);
        if(abs(u)<a.spec.iw&&v> -a.spec.id&&v<a.spec.hinge)return a;
      }
      return null;
    }
    function threshold(a,u,v){
      return v>=a.spec.hinge-.04&&v<=max(a.spec.apron,a.spec.d+.42/a.k)&&passable(a,u,v);
    }
    function resume({x,z,homeId}){
      if(!Number.isInteger(homeId)||!list[homeId])return false;
      const a=list[homeId],{u,v}=local(a,x,z);
      return v<=max(a.spec.apron,a.spec.d+.42/a.k)&&passable(a,u,v);
    }
    function bind(p,state){
      const elsewhere=()=>state.reach?.active||state.court?.inside;
      let lastX,lastZ,current;
      function active(){
        if(elsewhere())return null;
        if(lastX!==p.x||lastZ!==p.z){
          lastX=p.x;lastZ=p.z;current=room(lastX,lastZ);
        }
        return current;
      }
      function surface(x,z){
        if(elsewhere())return;
        for(const a of near(x,z)){
          const {u,v}=local(a,x,z),b=a.spec;
          if(v< -b.d||abs(u)>b.w)continue;
          if(v<=b.d)return a.y;
          if(v>b.apron||abs(u-a.door)>b.jamb+.32)continue;
          if(a.foundation?.surface)return a.foundation.surface((u-a.door)*a.k,(v-b.d)*a.k,b.jamb*a.k);
          const end=world(a,u,b.apron);
          const level=chart.floor(end.x,end.z),t=(v-b.d)/(b.apron-b.d);
          return a.y+(level-a.y)*t*t*(3-2*t);
        }
      }
      function move(dx,dz,valid,canEnter){
        if(elsewhere()||!(dx||dz))return;
        const x=p.x,z=p.z,d=hypot(dx,dz);
        let a=active();
        if(!a){
          let best=Infinity;
          for(const h of near(x,z)){
            const {u,v}=local(h,x,z),b=h.spec;
            if(abs(u-h.door)>b.jamb+.45+d/h.k||v<b.hinge-.04||v>b.apron+(.55+d)/h.k)continue;
            const distance=hypot(max(0,abs(u-h.door)-b.jamb),v-b.d)*h.k;
            if(distance<best){a=h;best=distance;}
          }
        }
        if(!a)return;
        const b=a.spec;
        function step(du,dv){
          const X=p.x+a.c*du+a.s*dv,Z=p.z-a.s*du+a.c*dv;
          const {u,v}=local(a,X,Z);
          if(a.foundation?.flank){
            const U=(u-a.door)*a.k,V=(v-b.d)*a.k,J=b.jamb*a.k;
            if(a.foundation.flank(U,V,J)&&!a.foundation.flank(U-du,V-dv,J))return false;
          }
          // Keep the original street collider outside the entrance. Never
          // let a sideways step cut a corner from the sill into a solid wall.
          const door=v<b.d+.42/a.k&&abs(u)<b.w+.3/a.k&&v>=-b.d-.32/a.k;
          const steps=(a.harbor||b.steps)&&v<=b.apron&&v>=b.d&&abs(u-a.door)<b.jamb;
          if(door||steps){
            if(!passable(a,u,v)||!canEnter(X,Z))return false;
            if(v<b.d+.06&&!active()&&api.ready&&!api.ready(a))return false;
          }else if(!valid(X,Z))return false;
          p.x=X;p.z=Z;return true;
        }
        const n=Math.ceil(d/.12),du=(a.c*dx-a.s*dz)/n,dv=(a.s*dx+a.c*dz)/n;
        for(let i=0;i<n;i++){
          if(step(du,dv))continue;
          if(abs(du)>.000001&&step(du,0))continue;
          if(abs(dv)>.000001&&step(0,dv))continue;
          break;
        }
        return hypot(p.x-x,p.z-z);
      }
      function blocksCamera(x,z,height){
        const a=active();
        if(!a)return false;
        const {u,v}=local(a,x,z),h=height/a.sy;
        if(abs(u)>a.spec.iw-.11||abs(v)>a.spec.id-.1||h>a.spec.height-.11)return true;
        return a.blocks.some(b=>b.h>h-.12&&hits(b,u,v,.16/a.k));
      }
      function handoff(){
        if(elsewhere())return;
        const inside=active();
        if(inside)return inside.id;
        for(const a of near(p.x,p.z)){
          const {u,v}=local(a,p.x,p.z);
          if(threshold(a,u,v))return a.id;
        }
      }
      return {get current(){return active();},get inside(){return !!active();},get active(){return !!active();},move,surface,blocksCamera,handoff};
    }
    const api={list,near,room,resume,bind,local,world,opening,lot:row=>lots.get(row),ready:null};
    return api;
  }
  return {create,harborLots};
})();
