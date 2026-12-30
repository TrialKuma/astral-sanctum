"use strict";
// The lower city is a single outdoor sheet. The galleries, lift and spiral
// have their own stacked floors in walk.js, even at the same x/z or altitude.
(function(factory){
  if(typeof module==="object")module.exports=data=>factory(data,require("./homes.js"));
  else globalThis.createLusgateTerrain=data=>factory(data,LusgateHomes);
})(function(data,homes){
  const houses=homes.create(data.homes||[],(x,z)=>{prepare();return hill(x,z)});
  const {rx,rz,scale,floors,walls,trees}=data;
  const {floor,ceil,round,min,max,abs,hypot}=Math;
  const nx=rx*2*scale+1,nz=rz*2*scale+1;
  const tile=6,columns=ceil(2*rx/tile)+2;
  const index=(x,z)=>floor((z+rz)/tile)*columns+floor((x+rx)/tile);
  const contains=(x,z)=>(x/rx)**2+(z/rz)**2<.96**2;
  const outdoor=kind=>kind==="road"||kind==="meadow"||kind==="lane"||kind==="terrace";
  const step=.34;
  let grid,bins,roofBins;
  function decode(source,width,height){
    const src=source.replace(/!([0-9a-z]+)!/g,(_,n)=>"0".repeat(parseInt(n,36)));
    const out=new Int16Array(width*height);
    for(let i=0,j=0;i<out.length;i++){
      let b,n=0,s=0;
      do{
        b=src.charCodeAt(j++)-48;
        n|=(b&31)<<s;s+=5;
      }while(b>=32);
      const l=i%width!==0,t=i>=width;
      out[i]=((n>>>1)^-(n&1))+(l?out[i-1]:0)+(t?out[i-width]:0)-(l&&t?out[i-width-1]:0);
    }
    return out;
  }
  function insert(b,w,d,table=bins){
    const x0=floor((b.x-w+rx)/tile),x1=floor((b.x+w+rx)/tile);
    const z0=floor((b.z-d+rz)/tile),z1=floor((b.z+d+rz)/tile);
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++)
      (table[z*columns+x]??=[]).push(b);
  }
  // Delay both decompression and building the broad phase until the region
  // is used. Several campaign instances can share this immutable survey.
  function prepare(){
    if(grid)return;
    grid=decode(data.relief,nx,nz);bins=[];
    for(const [x,z,r,top] of trees)insert({x,z,r,top},r+1,r+1);
    for(const list of [walls,floors])for(const [x,z,a,b,c,d,h,u,v,type] of list){
      const det=a*d-b*c;
      insert({x,z,ax:d/det,az:-c/det,bx:-b/det,bz:a/det,
        kx:hypot(d,c)/abs(det),kz:hypot(b,a)/abs(det),h,u,v,type},abs(a)+abs(c)+1,abs(b)+abs(d)+1);
    }
  }
  function hill(x,z){
    const u=min(nx-1.001,max(0,(x+rx)*scale)),v=min(nz-1.001,max(0,(z+rz)*scale));
    const i=floor(v)*nx+floor(u),a=u-floor(u),b=v-floor(v);
    return ((grid[i]*(1-a)+grid[i+1]*a)*(1-b)+(grid[i+nx]*(1-a)+grid[i+nx+1]*a)*b)*.01;
  }
  function pier(x,z,pad){
    // Two footings, with a real through door on the western one.
    const dz=abs(z);
    return dz<7.28+pad&&((x> -11.02-pad&&x<10.20+pad&&(abs(x)>1.14-pad||dz<6))||
      (x>141.78-pad&&x<163.02+pad));
  }
  const kinds=["meadow","road","lane","terrace"];
  // At a door a side stair can end beside the top of the stoop. Its padded
  // bounding box has square corners, but the player's foot has a round edge.
  // Test the two signed face distances in their own (possibly skew) basis.
  function clearDoorCorner(b,u,v,x,y,z,radius){
    if(abs(u)<=1||abs(v)<=1)return false;
    const a=(abs(u)-1)/b.kx,d=(abs(v)-1)/b.kz;
    const dot=Math.sign(u*v)*(b.ax*b.bx+b.az*b.bz)/(b.kx*b.kz);
    if(a<=dot*d||d<=dot*a||a*a+d*d-2*dot*a*d<=radius*radius*(1-dot*dot))return false;
    const door=houses.closest({x,y,z},2);
    if(!door)return false;
    const h=door.home,at=h.local(x,z);
    return at.v>=door.v&&abs(at.u-door.u)*h.sx<=homes.gateWidth(door);
  }
  // Surface queries for shadows, beacons and the camera do not use the
  // player's radius. Movement also checks a capsule against raised courses.
  function sample(x,z,feet=true,pad=0){
    if(feet&&(!contains(x,z)||pier(x,z,.32+pad)))return null;
    prepare();
    let y=hill(x,z),kind=0,lip=-Infinity;
    const set=bins[index(x,z)];
    if(set)for(const b of set){
      const dx=x-b.x,dz=z-b.z;
      if(b.r){
        if(feet&&dx*dx+dz*dz<(b.r+.31+pad)**2)return null;
        continue;
      }
      const u=b.ax*dx+b.az*dz,v=b.bx*dx+b.bz*dz;
      if(!b.type){
        if(feet&&abs(u)<=1+(.31+pad)*b.kx&&abs(v)<=1+(.31+pad)*b.kz)return null;
        continue;
      }
      // The scanned nosings leave millimetres of grout. A sole resting
      // across that joint should not drop through to the substrate.
      if(abs(u)<=1+.021*b.kx&&abs(v)<=1+.021*b.kz){
        const h=b.h+max(-1,min(1,u))*b.u+max(-1,min(1,v))*b.v;
        if(h>=y){y=h;kind=b.type;}
      }else if(feet&&abs(u)<1+(.25+pad)*b.kx&&abs(v)<1+(.25+pad)*b.kz){
        const h=b.h+max(-1,min(1,u))*b.u+max(-1,min(1,v))*b.v;
        if(h>y+step-pad*.25&&clearDoorCorner(b,u,v,x,y,z,.25+pad))continue;
        lip=max(lip,h);
      }
    }
    if(lip>y+step-pad*.25)return null;
    return {y,kind:kinds[kind]};
  }
  function obstructed(x,y,z){
    if(!contains(x,z))return false;
    if(pier(x,z,.18))return true;
    prepare();
    if(hill(x,z)>y-.23)return true;
    const set=bins[index(x,z)];
    if(set)for(const b of set){
      const dx=x-b.x,dz=z-b.z;
      if(b.r){
        if(y<b.top+.12&&dx*dx+dz*dz<(b.r+.17)**2)return true;
        continue;
      }
      const u=b.ax*dx+b.az*dz,v=b.bx*dx+b.bz*dz;
      if(abs(u)<1+.18*b.kx&&abs(v)<1+.18*b.kz&&y<(b.type?b.h+u*b.u+v*b.v:b.h)+.22)return true;
    }
    return false;
  }
  // Only the camera needs the eaves and projecting window boxes. Keep them in
  // their own bins so feet, routes and street interactions stay unchanged.
  function prepareRoofs(){
    roofBins=[];
    const shapes={};
    for(const [name,r] of Object.entries(data.roofs||{})){
      shapes[name]={...r,low:decode(r.low,2*r.w,2*r.d),high:decode(r.high,2*r.w,2*r.d)};
    }
    for(const h of houses.byId){
      const r=shapes[h.type];
      if(!r)continue;
      const {x,z,sx,sz,c,s}=h;
      const w=r.w*sx/r.density+.18,d=r.d*sz/r.density+.18;
      insert({x,z,h,r,ux:r.density/sx,uz:r.density/sz},abs(c)*w+abs(s)*d,abs(s)*w+abs(c)*d,roofBins);
    }
  }
  function cameraBlocked(x,y,z){
    if(obstructed(x,y,z))return true;
    if(!roofBins)prepareRoofs();
    const set=roofBins[index(x,z)];
    if(set)for(const {h,r,ux,uz} of set){
      if(y<h.y+r.base*h.sy-.22||y>h.y+r.top*h.sy+.22)continue;
      const dx=x-h.x,dz=z-h.z,u=dx*h.c-dz*h.s,v=dx*h.s+dz*h.c;
      // Lens clearance is in world metres even on a narrow, rotated plot.
      const x0=max(0,floor((u-.18)*ux)+r.w),x1=min(2*r.w-1,floor((u+.18)*ux)+r.w);
      const z0=max(0,floor((v-.18)*uz)+r.d),z1=min(2*r.d-1,floor((v+.18)*uz)+r.d);
      if(x1<x0||z1<z0)continue;
      const lo=(y-h.y-.22)*100/h.sy,hi=(y-h.y+.22)*100/h.sy;
      for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
        const k=j*2*r.w+i;
        if(r.high[k]&&r.high[k]>=lo&&r.low[k]<=hi)return true;
      }
    }
    return false;
  }
  // A footfall can fall between successive route samples at any frame
  // rate. Reserve a little more than half a sweep interval when planning.
  // Physical contacts still use the original player radius.
  const margin=.022;
  // Entering a nearby door is a local manoeuvre. A half-metre street node
  // across a raised curb can be a whole switchback away from the threshold.
  const approaches=new WeakMap();
  function approachDoor(p,door){
    const h=door.home,here=h.local(p.x,p.z);
    if(here.v<door.v)return null;
    if(abs(here.u-door.u)*h.sx<=.13)return [];
    const last=approaches.get(door);
    if(last&&p.x===last.x&&p.z===last.z&&p.y===last.y)return last.path;
    const run=max(door.lead+.31,door.high?1.57:1.25),front=door.at(run);
    function sweep(from,to){
      const dx=to.x-from.x,dz=to.z-from.z,n=max(1,ceil(hypot(dx,dz)/.01));
      let hit=from.y==null?sample(from.x,from.z):from;
      if(!hit)return;
      for(let i=1;i<=n;i++){
        const x=from.x+dx*i/n,z=from.z+dz*i/n;
        // A player pressed against a jamb may start inside the planning
        // margin. Retain the physical radius when stepping away from it.
        const q=sample(x,z,true,hypot(x-p.x,z-p.z)<.1?0:.006);
        if(!q||abs(q.y-hit.y)>step)return;
        hit=q;
      }
      return hit;
    }
    function remember(path){
      approaches.set(door,{x:p.x,y:p.y,z:p.z,path});
      return path;
    }
    if(sweep(p,front))return remember([front]);
    const side=h.toWorld(here.u,door.v+run/h.sz);
    if(sweep(p,side)&&sweep(side,front))return remember([side,front]);
    // Reuse a proven bend while walking along a wall. Check a few nearby
    // survey points before resolving a tight gap in the door's local frame.
    if(last?.path&&hypot(p.x-last.x,p.z-last.z)<.32&&sweep(p,last.path[0]))return last.path;
    const u=round(p.x*scale),v=round(p.z*scale);
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const bend={x:(u+i)/scale,z:(v+j)/scale};
      if(sweep(p,bend)&&sweep(bend,front))return remember([bend,front]);
    }
    return remember(houses.localPath(p,front,sweep,h));
  }
  function doorAt(p){
    const d=houses.closest(p);
    if(!d||approachDoor(p,d))return d;
    return houses.closest(p,undefined,other=>other!==d&&approachDoor(p,other));
  }
  function clear(x,z,u,v,shortcut=false,guide=false){
    const n=max(1,ceil(hypot(u-x,v-z)/.037));
    let last=sample(x,z),start=last;
    const limit=.68*14*.037+.01;
    if(!last)return false;
    for(let i=1;i<=n;i++){
      const q=sample(x+(u-x)*i/n,z+(v-z)*i/n,true,guide&&i<n?margin:0);
      if(!q||abs(q.y-last.y)>step)return false;
      if(shortcut&&(i%14===0||i===n)){
        if(abs(q.y-start.y)>limit)return false;
        start=q;
      }
      last=q;
    }
    return true;
  }
  let links;
  function plan(){
    if(!links){
      links=new Uint16Array(nx*nz);
      const src=data.paths;
      for(let i=0,j=0;j<src.length;){
        const key=src.charCodeAt(j++)-48;
        let b,n=0,s=0;
        do{
          b=src.charCodeAt(j++)-48;
          n|=(b&31)<<s;s+=5;
        }while(b>=32);
        links.fill(key,i,i+n);i+=n;
      }
    }
    return {links,nx,nz};
  }
  const gx=k=>(k%nx)/scale-rx,gz=k=>floor(k/nx)/scale-rz;
  function nearest(x,z){
    const a=round((x+rx)*scale),b=round((z+rz)*scale);
    for(let r=0;r<=4;r++){
      let best=-1,d=Infinity;
      for(let j=b-r;j<=b+r;j++)for(let i=a-r;i<=a+r;i++){
        const k=i+j*nx;
        if(!links[k])continue;
        const u=gx(k),v=gz(k),delta=(u-x)**2+(v-z)**2;
        if(delta<d&&clear(x,z,u,v,false,true)){d=delta;best=k;}
      }
      if(best>=0)return best;
    }
    return -1;
  }
  // Integer-cost A* with distance buckets. Prefer paved roads, but allow
  // crossing grass and alleys. The proof of each final shortcut is a sweep.
  const offsets=[1,nx,-1,-nx];
  // Same cost uphill and downhill. Keep steep links available for people
  // already on a slope, but strongly prefer a stair or a road around it.
  const gradeCost=[0,2,6,28,110,195,410,720];
  let cost,back;
  function route(x,z,toX,toZ){
    plan();
    const from=nearest(x,z),to=nearest(toX,toZ);
    if(from<0||to<0)return null;
    if(!cost){cost=new Int32Array(links.length);back=new Int8Array(links.length);}
    cost.fill(0);back.fill(-1);
    const tx=to%nx,tz=floor(to/nx);
    const score=k=>cost[k]+10*(abs(k%nx-tx)+abs(floor(k/nx)-tz));
    const bins=[];
    cost[from]=1;
    bins[score(from)]=[from];
    for(let f=score(from);f<bins.length;){
      const bucket=bins[f];
      if(!bucket?.length){f++;continue;}
      const i=bucket.pop();
      if(i===to)break;
      if(score(i)!==f)continue;
      for(let j=0;j<4;j++)if(links[i]&(1<<j)){
        const k=i+offsets[j],grade=(links[j<2?i:k]>>(j%2?8:5))&7;
        const n=cost[i]+gradeCost[grade]+(links[k]&16?10:13);
        if(!cost[k]||cost[k]>n){
          cost[k]=n;back[k]=j;
          (bins[score(k)]??=[]).push(k);
        }
      }
    }
    if(!cost[to])return null;
    const path=[{x:toX,z:toZ}],result=[];
    for(let i=to;;i-=offsets[back[i]]){
      path.push({x:gx(i),z:gz(i)});
      if(i===from)break;
    }
    while(path.length){
      let k=max(0,path.length-25);
      // A straight shortcut must not undo the grade check at a hairpin.
      while(k<path.length&&!clear(x,z,path[k].x,path[k].z,k<path.length-1,true))k++;
      if(k===path.length)return null;
      const next=path[k];
      path.length=k;
      x=next.x;z=next.z;
      result.push(next);
    }
    return result;
  }
  return {houses,sample,margin,contains,outdoor,step,obstructed,cameraBlocked,clear,plan,route,approachDoor,doorAt};
});
