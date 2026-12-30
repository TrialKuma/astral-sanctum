"use strict";

// The seven boroughs meet here. Coordinates are local to the guild's survey pin.
function makeGuild(){
  const PI=Math.PI,TAU=2*PI,origin=globalThis.Grande.guildX;
  const plan=globalThis.Grande.plan;
  const {height,blocks,stalls,flights}=plan;
  const [tavern,hall,spire]=blocks;
  const ease=t=>Math.min(1,Math.max(0,t));
  const frontier=typeof makeGuildFrontier==="function"?makeGuildFrontier(plan):null;
  // Broad phase by sector; narrow phase in the actual rotated facade frame.
  const sectors=new Map(),obstacles=[];
  const key=(x,z)=>Math.floor(x/16)*128+Math.floor(z/16);
  function footprint(x,z,w,d,a=0){
    const c=Math.cos(a),s=Math.sin(a),r=Math.hypot(w/2+.39,d/2+.39);
    const rect={x,z,w:w/2+.39,d:d/2+.39,c,s};
    obstacles.push(rect);
    for(let u=Math.floor((x-r)/16);u<=Math.floor((x+r)/16);u++)
      for(let v=Math.floor((z-r)/16);v<=Math.floor((z+r)/16);v++){
        const k=u*128+v;
        if(!sectors.has(k))sectors.set(k,[]);
        sectors.get(k).push(rect);
      }
  }
  function blocked(x,z){
    const list=sectors.get(key(x,z));
    if(!list)return false;
    for(const t of list){
      const dx=x-t.x,dz=z-t.z;
      if(Math.abs(dx*t.c-dz*t.s)<t.w&&Math.abs(dx*t.s+dz*t.c)<t.d)return true;
    }
    return false;
  }
  function clear(x,z,u,v){
    const left=Math.floor(Math.min(x,u)/16),right=Math.floor(Math.max(x,u)/16);
    const first=Math.floor(Math.min(z,v)/16),last=Math.floor(Math.max(z,v)/16);
    for(let i=left;i<=right;i++)for(let j=first;j<=last;j++){
      const group=sectors.get(i*128+j);
      if(!group)continue;
      for(const t of group){
        const a=(x-t.x)*t.c-(z-t.z)*t.s,b=(x-t.x)*t.s+(z-t.z)*t.c;
        const dx=(u-x)*t.c-(v-z)*t.s,dz=(u-x)*t.s+(v-z)*t.c;
        // Separating axes of a line segment and the inflated local footprint.
        if(Math.abs(a+dx*.5)>=t.w+Math.abs(dx)*.5||Math.abs(b+dz*.5)>=t.d+Math.abs(dz)*.5)continue;
        if(Math.abs(a*dz-b*dx)<=t.w*Math.abs(dz)+t.d*Math.abs(dx))return false;
      }
    }
    return true;
  }
  // Named test runs can start on a clear sightline to a survey point.
  // Accept only a known site, never an arbitrary position from the URL.
  function approach(site){
    const x=site.x-origin,z=site.z;
    for(const radius of [12,9,6])for(let j=0;j<32;j++){
      const angle=.24+Math.ceil(j/2)*(j%2?1:-1)*TAU/32;
      const u=x+radius*Math.sin(angle),v=z+radius*Math.cos(angle);
      if(clear(x,z,u,v)&&Coast.walkable(origin+u,v))return [u,v];
    }
    return plan.camp;
  }
  let route,pursuit;
  function waypoint(from,to){
    if(Math.abs(from.x-origin)>plan.rx||Math.abs(to.x-origin)>plan.rx)return;
    if(typeof makeGuildGuide!=="function")return;
    const next=from.site?(pursuit??=makeGuildGuide(plan,clear)):(route??=makeGuildGuide(plan,clear));
    const bend=next(from.x-origin,from.z,to.x-origin,to.z);
    if(bend)return {...bend,x:bend.x+origin};
    // A pursuit can round the very end of a facade between two street nodes.
    // Use a visible corner only if both legs clear the rotated footprint.
    const x=from.x-origin,z=from.z,u=to.x-origin,v=to.z;
    if(Math.hypot(x-u,z-v)>12)return;
    let turn;
    for(const t of obstacles){
      if(Math.hypot(x-t.x,z-t.z)>t.w+t.d+12)continue;
      for(const a of [t.w+.2,-t.w-.2])for(const b of [t.d+.2,-t.d-.2]){
        const X=t.x+a*t.c+b*t.s,Z=t.z-a*t.s+b*t.c;
        const distance=Math.hypot(X-x,Z-z)+Math.hypot(X-u,Z-v);
        if((!turn||distance<turn.distance)&&clear(x,z,X,Z)&&clear(X,Z,u,v))
          turn={x:X+origin,z:Z,distance};
      }
    }
    return turn;
  }
  for(const [x,z,w,d,,,,yaw] of [...blocks.slice(1),...stalls])footprint(x,z,w,d,yaw);
  const frontierStart=obstacles.length;
  for(const rect of frontier?.walls||[])footprint(...rect);
  function fitUplands(chart){
    if(!frontier||!chart.uplands)return;
    const rows=frontier.walls.slice(),retired=frontier.fitUplands(chart);
    if(!retired.size)return;
    const removed=new Set();
    for(let i=0;i<rows.length;i++)if(retired.has(rows[i]))removed.add(obstacles[frontierStart+i]);
    for(const list of [obstacles,...sectors.values()]){
      for(let i=list.length-1;i>=0;i--)if(removed.has(list[i]))list.splice(i,1);
    }
  }
  const court=globalThis.MeridianCourt;
  if(court)for(const b of court.ground)footprint(court.x+b.x,court.z+b.z,b.w,b.d);
  // Same entrance alignment outside and inside. The red runner is west of the
  // counter. Pass into the room only through the arch, never by brushing a wall.
  const doorX=36,doorZ=82.83,westWall=33.82,eastWall=47.71;
  for(const r of [[westWall,78,.64,10],[eastWall,78,.64,10],[40.4,73.59,15,1.45],
    [(westWall+34.66)/2,doorZ,34.66-westWall,.58],[(37.34+eastWall)/2,doorZ,eastWall-37.34,.58],
    [43.2,76.53,7.96,1.55],[34.38,77.42,1.22,6.18],[46.77,77.4,1.3,6.12]])footprint(...r);
  const inTavern=(x,z)=>x>westWall&&x<eastWall&&z>73.59&&z<doorZ;
  const carts=[[-99,92],[-124,78],[-54,10],[-82,10],[125,-6],[117,9],[104,6]];
  for(const [x,z] of carts)footprint(x-.64,z,5,2.08);
  const green=[],lights=[];
  const pins=[...plan.supplies,...plan.patrols,...Object.values(plan.pins),plan.camp];
  function free(x,z,r){
    return !blocked(x,z)&&!pins.some(p=>(p[0]-x)**2+(p[1]-z)**2<(r+2.4)**2);
  }
  for(const [x,z] of [[28,86],[54,84],[-86,-5],[-54,-9],[-36,7],[-100,-67],[-44,-74],[98,-89],[123,-85],[100,-7],[129,5]]){
    if(free(x,z,1.2))green.push([x,z]);
  }
  for(const [i,b] of blocks.slice(5).entries()){
    const [x,z,w,d,,,,a]=b,u=(i%2?1:-1)*(w/2-.9),v=d/2+1.87;
    const X=x+u*Math.cos(a)+v*Math.sin(a),Z=z-u*Math.sin(a)+v*Math.cos(a);
    if(!free(X,Z,1.6)||plan.distance(X,Z)<-.75||Math.abs(X-36)<4&&Math.abs(Z-83)<7)continue;
    if(i%4===1&&plan.distance(X,Z)>.28)green.push([X,Z]);
    else if(i%2===0)lights.push([X,Z]);
  }
  for(const [x,z] of green)footprint(x,z,1.75,1.75);
  for(const [x,z] of lights)footprint(x,z,.42,.42);
  for(const [x,lo,hi] of flights)for(const side of [-1,1])footprint(x+side*6.25,(lo+hi)/2,.46,lo-hi);
  // Keep the opening perpendicular to the road between adjacent bends.
  const arches=[[-70,78,Math.atan2(-12,7)],[-135,65,Math.atan2(9,43)]],archWidth=10.2;
  for(const [x,z,yaw] of arches)for(const side of [-1,1]){
    // The entry scan is offset 25 cm in the kit and has unequal jambs.
    const c=Math.cos(yaw),s=Math.sin(yaw),u=.25+archWidth*(side<0?-.4:.38);
    footprint(x+u*c-.14*s,z-u*s-.14*c,archWidth*(side<0?.21:.24),1.4,yaw);
  }
  const modelIds=blocks.map(([x,z,,,,style],j)=>{
    if(typeof style==="string")return style;
    if(x< -85&&z>47)return j%3?"store":"timber";
    return style===2?"timber":style===1?"store":style===3?"merchant":"stone";
  });
  // Street paving follows a 1 m terrain mesh. Only masonry goes below the
  // downhill edge. Start the complete wall scan above the uphill kerb.
  function support(lot){
    const {id,x,z,d,yaw}=lot,w=id==="mill"?8.26:lot.w;
    const c=Math.cos(yaw),s=Math.sin(yaw),W=w*.5+.19,D=d*.5+.15;
    let bottom=Infinity,top=-Infinity;
    function sample(u,v){
      const h=height(x+u*c+v*s,z-u*s+v*c);
      bottom=Math.min(bottom,h);top=Math.max(top,h);
    }
    // Corners alone miss oblique ridges in the country. Include the
    // terrain vertices within the actual rotated footprint as well.
    for(const side of [-1,1]){
      for(let i=0,n=Math.ceil(w);i<=n;i++)sample(W*(2*i/n-1),side*D);
      for(let j=1,m=Math.ceil(d);j<m;j++)sample(side*W,D*(2*j/m-1));
    }
    const X=Math.abs(c)*W+Math.abs(s)*D,Z=Math.abs(s)*W+Math.abs(c)*D;
    for(let i=Math.ceil(x-X);i<=x+X;i++)for(let j=Math.ceil(z-Z);j<=z+Z;j++){
      const u=(i-x)*c-(j-z)*s,v=(i-x)*s+(j-z)*c;
      if(Math.abs(u)<=W&&Math.abs(v)<=D)sample(u,v);
    }
    const hall=id==="hall",level=top+(hall?.29:.16);
    lot.y=level-.045;
    lot.foundation={w,bottom:bottom-.18,level,run:hall?1.06:.56,count:hall?2:1,pad:hall?.28:.11};
    if(hall)fitLanding(lot,0,yaw);
    return lot;
  }
  // The entrance can be on either bay, or even on the back wall.
  // Resolve the flight only once the actual opening has been chosen.
  function fitLanding({foundation:f,x,z,d,id},door,yaw){
    if(!f)return;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const ground=(u,v)=>height(x+(door+u)*c+(d*.5+v)*s,z-(door+u)*s+(d*.5+v)*c);
    if(id!=="hall"){
      // A landing farther out may be lower still. Use the first flight
      // whose last riser meets the pavement within a normal step.
      f.count=1;
      while(f.count<14&&f.level-ground(0,.285+.275*f.count)>.185*f.count)f.count++;
      f.run=.285+.275*f.count;
    }
    f.rise=f.level-ground(0,f.run);
    f.tread=(f.run-f.pad-.115)/f.count;
    // The walking plane passes through the tread centres and meets the
    // local street across its full width, including a diagonal crossfall.
    f.surface=(u,v,jamb)=>{
      const step=Math.max(0,(v-f.pad)/f.tread-.5),last=f.count-1;
      const y=f.level-f.rise*Math.min(step,last)/f.count;
      const tail=ease((v-f.pad-f.tread*(last+.5))/(.115+f.tread*.5));
      const side=ease((Math.abs(u)-jamb-.1)/.22);
      const street=ground(u,v);
      return Math.max(street,y+(street-y)*Math.max(tail,side));
    };
    // The exposed sides of a high flight are retaining walls. Allow a
    // step across the low end without admitting a climb up the stonework.
    f.flank=(u,v,jamb)=>{
      const edge=Math.abs(u)-jamb;
      return v>0&&v<f.run&&edge>.1&&edge<.32&&f.surface(0,v,jamb)-ground(u,v)>.29;
    };
  }
  let spans,plots;
  function streetLots(){
    return spans??=blocks.map((row,variant)=>{
      const [x,z,w,d,h,style,,yaw]=row,id=modelIds[variant];
      const ground=height(x,z);
      if(id==="bar")return {row,id,x:doorX+4.8,z:78,w:14.4,h:12.16,d:9.72,yaw,y:ground-.09,variant};
      if(id==="clock")return {row,id,x,z,w,h:26.79,d,yaw,y:ground-.09,variant};
      const H=id==="hall"?19.5:id==="works"?15.1:id==="arcade"?14.6:
        id==="store"?h*.98:id==="stone"?h*1.37:h*1.18;
      return support({row,id,x,z,w,h:H+.09,d,yaw,variant});
    });
  }
  function homeLots(){
    return plots??=streetLots().concat((frontier?.blocks||[]).map((row,variant)=>{
      // The country renderer holds the original object as its lot key.
      // Leave the foundations of ramparts, watchtowers and stalls alone.
      if(["timber","stone","store","merchant","inn","mill","works","arcade"].includes(row.id)){
        row.h-=height(row.x,row.z)-row.y-.08;
        support(row);
      }
      return {...row,row,variant};
    }));
  }
  const treeId=(x,z)=>z<-30||x>90?"cypress":"arbor";
  // Compute the same working set at boot and on a later teleport. Load the
  // larger unique models only when their district is within walking range.
  const addresses=[
    ...blocks.map(([x,z],j)=>({id:modelIds[j],x,z})),
    ...stalls.map(([x,z])=>({id:"stall",x,z})),
    ...carts.map(([x,z])=>({id:"cart",x,z})),
    ...arches.map(([x,z])=>({id:"arch",x,z})),
    ...green.map(([x,z])=>({id:treeId(x,z),x,z})),
    ...frontier?.blocks||[]
  ];
  function modelsNear(x,z,hx=48,hz=58,chart=false){
    const ids=new Set();
    const dx=hx+28,dz=hz+27;
    for(const lot of addresses)
      if(Math.abs(lot.x-x)<dx&&Math.abs(lot.z-z)<dz)ids.add(lot.id);
    if(chart){
      // The coast can just clip the edge of a district map. Its fields
      // use the map foliage, not the full-size trees or indoor scans.
      for(const id of ["grove","pines","crag"])ids.add(id);
    }else{
      frontier?.addNearbyPlants(ids,x,z,dx,dz);
      if(ids.has("bar"))ids.add("interior");
    }
    return ids;
  }
  function random(seed) {
    return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  const gold="#d6a660",light="#ffe2a0",iron="#213342",verdigris="#437375",
    wood="#915736",umber="#573324",stone="#ae9b82",chalk="#daccad",night="#272438";
  const jewel=["#d7664f","#57c5bf","#e3a440","#4c83c0","#8d62ba","#71985f","#af4d72"];
  function canvas(T,w,h,draw,repeat=false) {
    const c=document.createElement("canvas");
    c.width=w;c.height=h;draw(c.getContext("2d"),w,h);
    const map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping;
    return map;
  }
  function rect(c,fill,x,y,w,h){ c.fillStyle=fill;c.fillRect(x,y,w,h); }
  function stroke(c,color,width,...pts) {
    c.beginPath(); c.strokeStyle=color; c.lineWidth=width;
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
    c.stroke();
  }
  function circle(c,color,w,r) {
    c.beginPath();c.arc(0,0,r,0,TAU);c.strokeStyle=color;c.lineWidth=w;c.stroke();
  }
  function stonework(c,rows,cols,tone,r,slate=false) {
    const h=512/rows,w=512/cols;
    rect(c,"#696459",0,0,512,512);
    for(let i=0;i<=rows;i++)for(let j=0;j<cols;j++) {
      const x=(j+.5*(i%2))*w,y=i*h, k=Math.round(tone+r()*34),v=r()*23;
      for(const X of x+w>512?[x,x-512]:[x]) {
        const g=c.createLinearGradient(X,y,X+w*.08,y+h);
        g.addColorStop(0,`rgb(${k-v},${k-v},${k-v})`);
        g.addColorStop(.72,`rgb(${k},${k},${k})`);
        g.addColorStop(1,`rgb(${k-11},${k-11},${k-11})`);
        c.beginPath();
        c.roundRect(X+1,y+1,w-2,h-(slate?-5:2),slate?[1,1,w*.3,w*.3]:Math.min(4,h*.09));
        c.fillStyle=g;c.fill();
        stroke(c,"#fff9e083",1.9,X+2,y+h-5,X+2,y+3,X+w-3,y+3);
        stroke(c,"#50403880",2,X+w-1,y+5,X+w-1,y+h-2,X+5,y+h-2);
      }
    }
  }
  // A single material atlas lets slates, leaded glass, canvas, timber and masonry
  // share the same draw call even on the clock tower. Cell 0 is bare metal.
  function materials(T) {
    const r=random(73);
    const atlas=canvas(T,2048,1024,c=>{
      for(let tile=0;tile<8;tile++) {
        c.save();c.translate(tile%4*512,Math.floor(tile/4)*512);
        c.beginPath();c.rect(0,0,512,512);c.clip();
        rect(c,"#fff",0,0,512,512);
        switch(tile) {
          case 1: stonework(c,10,6,202,r);break;
          case 2:{
            // Grain within one stone. UVs are assigned per slate, never
            // projected over the entire pitch of a roof at street level.
            const base=c.createLinearGradient(0,0,0,512);
            for(const [y,col] of [[0,"#938d92"],[.11,"#cdcac5"],[.36,"#e1e1dd"],[.86,"#f1f0e8"],[.945,"#f6f5e9"],[1,"#b3b6ad"]])
              base.addColorStop(y,col);
            rect(c,base,0,0,512,512);
            for(let k=0;k<710;k++){
              const x=r()*504,y=r()*515;
              stroke(c,k%4?"#68594713":"#fff8e627",1+r()*8,x,y,x+5,y+9,x+28*r(),y+43+r()*61);
            }
            for(let k=0;k<156;k++){
              const x=r()*512,y=r()*512;
              rect(c,k%2?"#5341311e":"#fff0d629",x,y,4+32*r(),2+r()*7);
            }
            break;
          }
          case 3:{
            for(let i=0;i<12;i++) {
              const x=i*512/12,v=196+r()*53;
              rect(c,`rgb(${v},${v},${v})`,x,0,42.8,512);
              rect(c,"#654b3e",x,0,2,512);rect(c,"#ffedca",x+2,0,1,512);
              for(let j=0;j<36;j++) {
                const a=x+r()*39,b=r()*512;
                stroke(c,"#713d1c46",r()*2,a,b,a+1,b+38,a-1,b+62,a,b+122*r()+66);
              }
              for(const y of [20,491])rect(c,"#67554e",x+21,y,4,4);
            }
            break;
          }
          case 4:{
            const g=c.createLinearGradient(0,0,0,512);
            for(const [y,t] of [[0,"#39313c"],[.22,"#7f5240"],[.49,"#e0a465"],[.81,"#ffd697"],[1,"#a46443"]])
              g.addColorStop(y,t);
            rect(c,g,0,0,512,512);
            for(let j=0;j<42;j++){
              const x=r()*512;
              rect(c,"#311e2313",x,0,11+r()*20,512);
            }
            for(let i=-10;i<11;i++){
              stroke(c,"#50372988",4,0,i*104,512,i*104+760);
              stroke(c,"#50372988",4,0,i*104,512,i*104-760);
            }
            const v=c.createLinearGradient(0,0,512,0);
            for(const [x,col] of [[0,"#351d2d9a"],[.18,"#462d3211"],[.5,"#fff9e513"],[.8,"#25142311"],[1,"#291420a3"]])
              v.addColorStop(x,col);
            rect(c,v,0,0,512,512);
            break;
          }
          case 5:
            for(let j=0;j<10;j++) {
              rect(c,j%2?"#cac8c8":"#fff",j*51.2,0,51.4,512);
              rect(c,"#5e4c4566",j*51.2,0,2,512);
            }
            for(const y of [27,464,475,500])rect(c,"#ffdc91",0,y,512,4);
            break;
          case 6:{
            c.translate(256,256);
            rect(c,iron,-256,-256,512,512);circle(c,"#fff4d3",227,113);
            for(const [s,q]of [[221,8],[150,5],[92,4],[39,15],[25,4]])circle(c,"#956838",q,s);
            c.textAlign="center";c.font="bold 42px Georgia";c.fillStyle=iron;
            for(let j=0;j<60;j++){
              if(!(j%5))c.fillText(["XII","I","II","III","IV","V","VI","VII","VIII","IX","X","XI"][j/5],0,-164);
              rect(c,iron,-2,-211,4,j%5?7:18);c.rotate(PI/30);
            }
            break;
          }
          case 7:
            c.translate(256,256);rect(c,iron,-256,-256,512,512);
            for(const [s,q] of [[241,4],[207,11],[125,3],[91,4],[49,8]])circle(c,gold,q,s);
            for(let j=0;j<7;j++) {
              c.beginPath();c.moveTo(0,-209);c.lineTo(29,-105);
              c.lineTo(0,-43);c.lineTo(-29,-105);c.closePath();
              c.fillStyle=jewel[j];c.fill();c.lineWidth=4;c.strokeStyle=light;c.stroke();
              c.rotate(TAU/7);
            }
            break;
        }
        c.restore();
      }
      for(let j=0;j<54000;j++){
        const x=r()*2048,y=r()*1024;
        rect(c,j%2?"#261b1819":"#fff3c728",x,y,r()*4,r()*2.5);
      }
    });
    const mat=new T.MeshStandardMaterial({map:atlas,vertexColors:true,roughness:.77,metalness:.12,side:T.DoubleSide});
    const glow=canvas(T,64,64,c=>{
      const g=c.createRadialGradient(32,32,0,32,32,32);
      g.addColorStop(0,"#ffffffed");g.addColorStop(.18,"#ffffff77");g.addColorStop(.57,"#ffffff20");g.addColorStop(1,"#fff0");rect(c,g,0,0,64,64);
    });
    return {mat,glow};
  }
  const bundles=new WeakMap();
  function stock(T) {
    if(!bundles.has(T))bundles.set(T,materials(T));
    return bundles.get(T);
  }

  // Reuse one compact scratch buffer for the field and mineral batches.
  let foliageScratch;
  function foliageBatch(T){
    const count=65535;
    const {pos,norm,uv,index,clr}=foliageScratch??={
      pos:new Float32Array(3*count),norm:new Int16Array(3*count),
      uv:new Uint16Array(2*count),clr:new Uint16Array(3*count),index:new Uint16Array(2*count)
    };
    let v=0,n=0;
    const colors=new Map();
    function face(points,color,cell=0,coords=null){
      const k=v;
      if(v+points.length>count||n+3*(points.length-2)>index.length)throw Error("Guild vegetation exceeds its batch.");
      if(!colors.has(color))colors.set(color,new T.Color(color));
      const tint=colors.get(color),a=points[0],b=points[1],c=points[2];
      const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2];
      const X=c[0]-a[0],Y=c[1]-a[1],Z=c[2]-a[2];
      const l=y*Z-z*Y,j=z*X-x*Z,h=x*Y-y*X;
      const f=32767/(Math.sqrt(l*l+j*j+h*h)||1);
      const left=(cell%4+.006)*16383.75,top=65535-((cell>>2)+.006)*32767.5;
      for(let i=0;i<points.length;i++,v++){
        const p=points[i],u=coords?coords[i*2]:+(i===1||i===2),t=coords?coords[i*2+1]:+(i<2);
        pos[v*3]=p[0];pos[v*3+1]=p[1];pos[v*3+2]=p[2];
        norm[v*3]=l*f;norm[v*3+1]=j*f;norm[v*3+2]=h*f;
        clr[v*3]=tint.r*65535;clr[v*3+1]=tint.g*65535;clr[v*3+2]=tint.b*65535;
        uv[v*2]=left+16187.145*u;uv[v*2+1]=top-32374.29*t;
      }
      for(let i=1;i<points.length-1;i++){index[n++]=k;index[n++]=k+i;index[n++]=k+i+1;}
    }
    function geometry(){
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.BufferAttribute(pos.slice(0,v*3),3));
      g.setAttribute("normal",new T.BufferAttribute(norm.slice(0,v*3),3,true));
      g.setAttribute("color",new T.BufferAttribute(clr.slice(0,v*3),3,true));
      g.setAttribute("uv",new T.BufferAttribute(uv.slice(0,v*2),2,true));
      g.setIndex(new T.BufferAttribute(index.slice(0,n),1));
      g.computeBoundingSphere();
      return g;
    }
    return {geometry,face};
  }
  function masonry(T,compact=false) {
    const baked=compact?foliageBatch(T):null;
    const pos=[],clr=[],uv=[],idx=[],tones=new Map(),group=new T.Group();
    const face=baked?.face||function(points,color,cell=0,coords=null) {
      const k=pos.length/3;
      if(!tones.has(color))tones.set(color,new T.Color(color));
      const tint=tones.get(color);
      for(let i=0;i<points.length;i++) {
        const u=coords?coords[i*2]:+(i===1||i===2),v=coords?coords[i*2+1]:+(i<2);
        pos.push(...points[i]);clr.push(tint.r,tint.g,tint.b);
        uv.push((cell%4+.006+.988*u)/4,1-(Math.floor(cell/4)+.006+.988*v)/2);
      }
      for(let i=1;i<points.length-1;i++)idx.push(k,k+i,k+i+1);
    }
    function box(x,y,z,w,h,d,color,cell=0,yaw=0) {
      const c=Math.cos(yaw),s=Math.sin(yaw);
      const p=(a,b,q)=>[x+(a*w*c+q*d*s)/2,y+b*h/2,z+(q*d*c-a*w*s)/2];
      const a=p(-1,-1,1),b=p(1,-1,1),f=p(-1,1,1),g=p(1,1,1),
        m=p(-1,-1,-1),n=p(1,-1,-1),u=p(-1,1,-1),v=p(1,1,-1);
      face([a,b,g,f],color,cell);face([b,n,v,g],color,cell);
      face([n,m,u,v],color,cell);face([m,a,f,u],color,cell);
      face([f,g,v,u],color,cell);face([b,a,m,n],color,cell);
    }
    function turn(x,y,z,profile,n=12,yaw=0) {
      const p=(j,r,h)=>[x+r*Math.sin(yaw+TAU*j/n),y+h,z+r*Math.cos(yaw+TAU*j/n)];
      for(let i=1;i<profile.length;i++){
        const [h0,r0]=profile[i-1],[h,r,col,cell=0]=profile[i];
        if(!col)continue;
        for(let j=0;j<n;j++) {
          const a=p(j,r0,h0),b=p(j+1,r0,h0),c=p(j+1,r,h),d=p(j,r,h);
          if(r===0)face([a,b,c],col,cell);
          else if(r0===0)face([a,c,d],col,cell);
          else face([a,b,c,d],col,cell);
        }
      }
    }
    function cyl(x,y,z,r,h,col,n=12,rt=r){
      turn(x,y,z,[[0,r],[h,rt,col],[h,0,col]],n);
    }
    function pipe(a,b,r,col,n=6) {
      const axis=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize();
      const side=axis.clone().cross(Math.abs(axis.y)>.94?new T.Vector3(0,0,1):new T.Vector3(0,1,0)).normalize();
      const other=axis.clone().cross(side);
      const p=(pt,j)=>pt.map((u,i)=>u+r*(side.getComponent(i)*Math.cos(j*TAU/n)+other.getComponent(i)*Math.sin(j*TAU/n)));
      for(let j=0;j<n;j++)face([p(a,j),p(a,j+1),p(b,j+1),p(b,j)],col);
    }
    function dial(x,y,z,r,tile,col="#fff",horizontal=false,n=40) {
      const p=(a,b)=>horizontal?[x+r*a,y,z+r*b]:[x+r*a,y-r*b,z];
      for(let j=0;j<n;j++){
        const a=-j*TAU/n,b=-(j+1)*TAU/n;
        const c=Math.sin(a),d=Math.cos(a),u=Math.sin(b),v=Math.cos(b);
        face([p(0,0),p(u,v),p(c,d)],col,tile,[.5,.5,.5+.5*u,.5+.5*v,.5+.5*c,.5+.5*d]);
      }
    }
    function shimmer(x,y,z,sz,color,opacity=.58) {
      const mesh=new T.Sprite(new T.SpriteMaterial({map:stock(T).glow,color,depthWrite:false,
        depthTest:true,transparent:true,opacity,blending:T.AdditiveBlending}));
      mesh.scale.setScalar(sz);mesh.position.set(x,y,z);group.add(mesh);return mesh;
    }
    function finish(shadow=true) {
      if(baked||pos.length){
        const g=baked?baked.geometry():new T.BufferGeometry();
        if(!baked){
          for(const [k,data,size] of [["position",pos,3],["color",clr,3],["uv",uv,2]])g.setAttribute(k,new T.Float32BufferAttribute(data,size));
          g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
        }
        const mesh=new T.Mesh(g,stock(T).mat);
        mesh.castShadow=shadow;mesh.receiveShadow=true;group.add(mesh);
      }
      return group;
    }
    return {group,box,face,turn,cyl,pipe,dial,shimmer,finish};
  }
  // Two unit meshes share the existing masonry sheet and the same instance
  // batches as the facade. Split long walls so the stones keep their scale.
  function foundationStone(T,course){
    const m=masonry(T),corners=[[-.5,.5],[.5,.5],[.5,-.5],[-.5,-.5]];
    for(let side=0;side<4;side++){
      const [x,z]=corners[side],[u,v]=corners[(side+1)%4];
      const at=(t,y)=>[x+(u-x)*t,y,z+(v-z)*t];
      for(let j=0,n=course?3:1;j<n;j++){
        const a=j/n,b=(j+1)/n;
        m.face([at(a,0),at(b,0),at(b,1),at(a,1)],"#fff",course?1:2,
          [0,course?.60:.18,1,course?.60:.18,1,0,0,0]);
      }
    }
    m.face(corners.map(([x,z])=>[x,1,z]),"#fff",2);
    return m.finish(false).children[0];
  }

  function barrel(m,x,y,z,s=1) {
    const profile=[[0,.48],[.07,.49,iron],[.26,.55,wood],[.34,.565,iron],[.65,.592,wood],
      [.99,.565,wood],[1.07,.55,iron],[1.24,.49,wood],[1.31,.48,iron],[1.31,.424,gold],[1.285,.41,umber],[1.285,0,wood]];
    m.turn(x,y,z,profile.map(([h,r,c])=>[h*s,r*s,c]),14);
    for(let j=0;j<14;j++){
      const a=j*TAU/14;
      const p=(h,r)=>[x+r*s*Math.sin(a),y+h*s,z+r*s*Math.cos(a)];
      for(const [b,t] of [[[.08,.498],[.645,.604]],[[.645,.604],[1.245,.499]]])
        m.pipe(p(...b),p(...t),.009*s,umber,3);
    }
    m.cyl(x+.13*s,y+1.285*s,z+.18*s,.073*s,.022*s,umber,6);
  }

  function lamp(m,x,y,z,s=1,magic=false,lit=true) {
    if(globalThis.GrandePrismLamp?.street){
      (m.group.userData.lampSites??=[]).push([x,y,z,s]);
      return;
    }
    fallbackLamp(m,x,y,z,s,magic,lit);
  }
  function fallbackLamp(m,x,y,z,s,magic=false,lit=true) {
    const glass=magic?"#c793ff":"#ffdc85";
    const p=[[0,.38],[.14,.38,iron],[.19,.29,gold],[.49,.25,verdigris],
      [.55,.26,gold],[.89,.13,iron],[1.74,.102,iron],[1.83,.17,gold],
      [1.94,.36,iron],[2,.37,gold],[2.55,.43,glass],[2.62,.46,gold],
      [2.67,.53,iron],[2.82,.25,verdigris],[3,.12,iron],[3.2,0,light]];
    m.turn(x,y,z,p.map(([h,r,c])=>[h*s,r*s,c]),8);
    for(let j=0;j<8;j++){
      const a=j*TAU/8;
      const p=(h,r)=>[x+r*s*Math.sin(a),y+h*s,z+r*s*Math.cos(a)];
      m.pipe(p(2,.37),p(2.6,.44),.025*s,iron,4);
    }
    if(lit)m.shimmer(x,y+2.49*s,z+.4*s,2.5*s,glass,.8);
  }

  function crystal(m,x,y,z,h,r,col,tilt) {
    const p=(j,q,b)=>[x+tilt*b+Math.sin(j*TAU/5)*r*q,y+h*b,z+Math.cos(j*TAU/5)*r*q];
    for(let j=0;j<5;j++){
      const a=p(j,1,.65),b=p(j+1,1,.65);
      m.face([p(j,.65,0),p(j+1,.65,0),b,a],j===3?"#432653":col);
      m.face([a,b,p(0,0,1)],j%2?"#ebcaff":"#ae7fef");
    }
  }

  const pickupPrototypes=new WeakMap();
  function pickup(T,kind) {
    if(!pickupPrototypes.has(T))pickupPrototypes.set(T,new Map());
    const list=pickupPrototypes.get(T);
    if(!list.has(kind)) {
      const m=masonry(T);
      if(kind==="lamp")fallbackLamp(m,0,0,0,.98,true);
      if(kind==="barrel")barrel(m,0,0,0,1.13);
      if(kind==="crate"){
        m.box(0,.55,0,1.48,1.02,1.2,wood,3);
        for(const side of [-1,1]){
          for(const y of [.08,1.05])m.box(0,y,.61*side,1.58,.13,.09,umber);
          m.box(side*.55,.57,0,.14,1.17,1.31,iron);
          m.box(side*.55,1.16,0,.072,.022,1.34,gold);
        }
        m.dial(0,.53,.61,.36,7);
        for(let i=-1;i<=1;i++)crystal(m,i*.22,1.06,0,i?.42:.67,.16,"#9351c0",i*.12);
        m.shimmer(0,1.45,.1,1.42,"#da9bff");
      }
      if(kind==="amethyst"){
        m.turn(0,0,0,[[0,.8],[.16,.66,iron],[.25,.53,gold],[.25,0,night]],9);
        for(let j=0;j<7;j++){
          const a=j*TAU/7;
          crystal(m,.32*Math.cos(a),.2,.31*Math.sin(a),j%2?.74:.88,.21,j%2?"#a45af1":"#753ecc",.32*Math.cos(a));
        }
        crystal(m,0,.2,0,1.54,.35,"#9d58ef",.17);
        m.shimmer(0,1.16,.18,2.24,"#ec86ff",.9);
      }
      if(kind==="canister"){
        m.turn(0,0,0,[[0,.49],[.12,.55,iron],[.22,.49,gold],[.25,.43,iron],[.36,.44,"#75f3ef"],
          [.51,.44,"#38b9c4"],[1.15,.435,"#63cde1"],[1.21,.5,gold],[1.35,.46,iron],[1.49,.26,verdigris],
          [1.55,.26,gold],[1.61,.19,iron],[1.61,0,verdigris]],16);
        for(let j=0;j<4;j++){
          const a=j*PI/2+PI/4;m.box(.436*Math.cos(a),.73,.436*Math.sin(a),.08,.98,.085,iron);
        }
        m.pipe([-.25,1.46,0],[-.25,1.82,0],.04,gold);
        m.pipe([.25,1.46,0],[.25,1.82,0],.04,gold);
        m.pipe([-.25,1.82,0],[.25,1.82,0],.04,umber);m.shimmer(0,.71,.4,1.8,"#52dfea");
      }
      list.set(kind,m.finish());
    }
    const item=list.get(kind).clone();
    if(kind==="lamp")globalThis.GrandePrismLamp?.mount(item);
    return item;
  }



  const brass="#ad7845",gilt="#d5ae69";
  function longStair(T) {
    const m=masonry(T);
    for(const [x,bottom,top] of flights){
      for(let i=0;i<24;i++){
        const z=bottom-.25-.5*i,y=height(x,z);
        m.box(x,y-.069,z,12.72,.207,.51,i%2?"#d6c0aa":"#cfb69b",1);
        m.box(x,y+.037,z,3.8,.017,.5,"#416567");
        for(const d of [-1,1])m.box(x+1.79*d,y+.049,z,.058,.018,.5,light);
      }
      for(const side of [-1,1]){
        const X=x+side*6.25;
        for(const z of [bottom,bottom-6,top]){
          const y=height(X,z);
          m.box(X,y+.43,z,.94,1.33,.98,stone,1);
          m.box(X,y+1.09,z,1.13,.17,1.13,iron);
          m.turn(X,y+1.18,z,[[0,.27],[.15,.21,brass],[.32,.18,gilt],[.57,0,gilt]],8);
        }
        for(let j=0;j<18;j++){
          const z=bottom-(j+.5)*2/3;
          m.turn(X,height(X,z),z,[[0,.22],[.23,.18,stone],[.61,.075,stone],[.8,.15,stone],[.94,.13,light]],7);
        }
        for(const [h,c] of [[.94,brass],[.18,stone]])
          m.pipe([X,height(X,bottom)+h,bottom],[X,height(X,top)+h,top],.128,c,8);
      }
    }
    return m.finish();
  }
  function garland(m,flags,x,z,len,color,r) {
    const path=t=>[x+t*len,height(x,z)+3.94-1.36*Math.sin(PI*t),z+.63*Math.sin(PI*t)];
    for(const t of [0,1]){
      const [x,y,z]=path(t);
      m.cyl(x,y-4.15,z,.067,4.16,iron,7);
      m.cyl(x,y,z,.139,.35,gold,7,0);
    }
    const n=Math.round(len/.93);
    for(let j=0;j<n;j++){
      const u=path(j/n),v=path((j+1)/n),[a,b,d]=path((j+.5)/n);
      m.pipe(u,v,.022,umber,3);
      if(j%3===1) {
        m.pipe([a,b,d],[a,b-.24,d],.025,iron,4);
        m.turn(a,b-.61,d,[[0,.08],[.14,.21,color],[.39,.21,light],[.46,.1,gold]],6);
      } else flags.push({u,v,tip:[a,b-.54-r()*.4,d+.051],tint:j%2?color:gold});
    }
  }
  // The lamps, poles and ropes stay in the static street batch. Split each
  // original triangle halfway down, interpolating the same atlas coordinates.
  function pennants(T,flags){
    const cloth=masonry(T),sample={},fold=[1,2,4,6];
    for(const f of flags){
      const {u,v,tip,tint}=f,half=p=>p.map((n,i)=>(n+tip[i])*.5);
      const l=half(u),r=half(v);
      cloth.face([u,l,r,v],tint,0,[0,1,.5,1,1,.5,1,0]);
      cloth.face([l,tip,r],tint,0,[.5,1,1,1,1,.5]);
      f.span=(u[1]+v[1])*.5-tip[1];
      f.lean=tip[2]-(u[2]+v[2])*.5;
      const dx=v[0]-u[0],dz=v[2]-u[2],len=Math.hypot(dx,dz);
      f.nx=-dz/len;f.nz=dx/len;
    }
    const mesh=cloth.finish().children[0],g=mesh.geometry;
    mesh.name="工会街市 · 三角旗";
    const pos=g.attributes.position,rest=pos.array.slice();
    pos.setUsage(T.DynamicDrawUsage);g.attributes.normal.setUsage(T.DynamicDrawUsage);
    g.boundingSphere.radius+=.5;
    let last;
    mesh.sway=time=>{
      const wind=globalThis.LusgateWind;
      if(!wind?.air||time===last)return;
      last=time;
      for(let j=0;j<flags.length;j++){
        const {tip,span,lean,nx,nz}=flags[j],k=j*7;
        wind.air(origin+tip[0],tip[2]-lean,time,.8,sample);
        const {x,z,strength}=sample;
        // Air skimming along the line has less purchase than a crosswind.
        // The lower fold trails the first. Raise each half as it swings.
        const force=strength*(.26+.74*Math.abs(nx*x+nz*z));
        const wave=time*7.7+tip[0]*1.23+tip[2]*.64;
        const a=force*(.35+.05*Math.sin(wave)),b=force*(.54+.11*Math.sin(wave-1.1));
        // The authored tips already lean towards +Z. Preserve each half's
        // centre-line length even when a gust first straightens that lean.
        const bias=2*z*lean/span;
        const d=span*.5*a,h=span*.5*(1-Math.sqrt(1-a*(a+bias)));
        for(const offset of fold){
          const i=k+offset;
          pos.setXYZ(i,rest[3*i]+x*d,rest[3*i+1]+h,rest[3*i+2]+z*d);
        }
        const end=d+span*.5*b;
        pos.setXYZ(k+5,tip[0]+x*end,tip[1]+h+span*.5*(1-Math.sqrt(1-b*(b+bias))),tip[2]+z*end);
      }
      pos.needsUpdate=true;g.computeVertexNormals();
    };
    return mesh;
  }
  function gate(T,world) {
    // The clockwork fractures outwards from a dark central core.
    const clock={value:0},sealed={value:0};
    const mat=new T.ShaderMaterial({
      uniforms:{age:clock,sealed},transparent:true,depthWrite:false,side:T.DoubleSide,
      vertexShader:`varying vec2 vUv;
        void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform float age, sealed; varying vec2 vUv;
        void main(){
          vec2 p=(vUv-.5)*2.;
          float a=atan(p.y,p.x);
          float curl=sin(6.*a-2.*age)*.042+sin(13.*a+age*3.)*.023;
          float r=length(p)+curl;
          float arc=sin(13.*r-2.*a+age*3.2);
          float lace=sin(22.*a-21.*r-age*3.8);
          float b=.08+smoothstep(.23,.67,r)*.55;
          b+=pow(max(.0,arc*.42+lace*.58),3.)*.77*r;
          b+=(1.-smoothstep(.001,.1,abs(.74-r)))*.82;
          vec3 col=mix(vec3(.012,.002,.035),vec3(.63,.048,.99),b*b);
          col+=vec3(.78,.65,.4)*smoothstep(.64,1.68,b);
          col=mix(col,vec3(.04,.11,.13)+vec3(.11,.49,.48)*b,sealed);
          gl_FragColor=vec4(col,1.-smoothstep(.73,.995,r));
          #include <colorspace_fragment>
        }`
    });
    const portal=new T.Mesh(new T.PlaneGeometry(7.65,7.35),mat);
    portal.position.set(spire[0],height(spire[0],spire[1])+2.63,spire[1]+6.45);
    portal.rotation.x=-.48;world.add(portal);
    const motes=masonry(T),r=random(78);
    for(let j=0;j<34;j++){
      const a=TAU*j/34,k=2.68+r()*.73;
      const x=Math.cos(a)*k,y=Math.sin(a)*k,d=.068+r()*.14;
      motes.face([[x,y,0],[x+d,y+d*.3,.07],[x-d,y+d,.03]],j%2?"#d480ff":"#effaff");
    }
    const shrapnel=motes.finish(false);shrapnel.position.copy(portal.position);shrapnel.position.z+=.38;world.add(shrapnel);
    return state=>{
      const closed=!!state.defeated?.rift;
      clock.value=state.time*(closed?.16:1);sealed.value=closed?1:0;
      shrapnel.visible=!closed;shrapnel.rotation.set(-.48,0,.25*state.time);
    };
  }
  function cutaway(T,material,sight,paint=false,room) {
    const pub={value:new T.Vector2(origin+doorX+4.8,78)};
    sight?.prepare(material);
    material.onBeforeCompile=function(shader){
      shader.uniforms.tavernCentre=pub;
      // Only the actual entrance can open the tavern shell. The exterior
      // keeps its existing blocked-player marker instead of exposing the room.
      sight?.shade(shader,{skip:`
        #ifdef USE_INSTANCING
          vec2 lot=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xz;
          if(all(lessThan(abs(lot-tavernCentre),vec2(8.4,6.8))))coastEye.z=1.;
        #endif
      `});
      shader.vertexShader="uniform vec2 tavernCentre;\n"+shader.vertexShader;
      // Moving leaves inherit the sight shader from this scan, but swing
      // inside the room, where the backs of the old scans must disappear.
      if(this===material)room?.clip(shader);
      if(paint)shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",`
        #include <emissivemap_fragment>
        #if defined(USE_MAP) && !defined(USE_INSTANCING)
          if(vMapUv.x<.25&&vMapUv.y<.5){
            totalEmissiveRadiance+=diffuseColor.rgb*vec3(.65,.48,.29);
          }
        #endif
      `);
    };
  }
  // Place only baked architecture. A template has one geometry and material
  // across all street fronts and shares one instance batch in both cameras.
  function build(T,scene,library,sight,causeway,fieldWind){
    const world=new T.Group(),street=new T.Group(),city=new T.Group();
    world.name="尼布斯拉姆 · 内陆商道";world.position.x=origin;world.add(street,city);scene.add(world);
    plan.low=library.detail==="light";
    const scans=library.guild,homes=Coast.homes,room=homes&&globalThis.GuildHomes?.envelope(T,homes);
    let course,slab;
    function model(id,w,h,d){
      if(id==="course")return course??=foundationStone(T,true);
      if(id==="slab")return slab??=foundationStone(T,false);
      return scans.model(id,w,h,d);
    }
    const api={masonry,barrel,crystal,lamp,stock,random,library,cutaway,model,causeway,eachPlant:frontier.eachPlant,homes,room,fieldWind};
    let land,fields,lamps,pulse,hearth,interior,bunting;
    const pieces=[],buildings=GuildKit.batches(T,city,model,homes,fieldWind?.cityTree);
    const place=buildings.add;
    function survey(){
      const washes=[0xffffff,0xf4e8d5,0xebeafa,0xfceacf,0xf1e6f1,0xd5efea];
      for(const {row,id,x,z,w,h,d,yaw,y,variant:j} of streetLots()){
        const tint=typeof row[5]==="string"?0xffffff:washes[j%washes.length];
        place(id,x,z,w,h,d,yaw,y,tint,0,j,homes?.lot(row));
      }
      for(const [x,z,w,d,h,type,,a] of stalls)place("stall",x,z,w,h,d,a,height(x,z)-.06,washes[type]);
      for(const [x,z] of carts)place("cart",x,z,4.46,3.16,2.32,0,height(x,z)-.07);
      for(const [x,z,a] of arches)place("arch",x,z,archWidth,8.2,3.2,a,height(x,z)-.07);
      for(const [i,[x,z]] of green.entries()){
        const id=treeId(x,z),cypress=id==="cypress",scale=1+.049*(i%4);
        const w=(cypress?2.08:4.57)*scale,h=(cypress?7.94:5.54)*scale;
        place(id,x,z,w,h,w,i*2.4,height(x,z)-.09,[0xf3ffe2,0xf2e1a6,0xddfafa][i%3]);
      }
    }
    function fixture(part,x,z,r){
      street.add(part);pieces.push({part,x,z,r});
    }
    function streetLife(){
      fixture(longStair(T),71,-50,38);
      const decor=masonry(T),r=random(1214),flags=[];
      for(const [x,z] of lights)lamp(decor,x,height(x,z),z,.93,false,false);
      for(const [x,z,d] of [[-87,-6,14],[-66,-7,14],[-90,10,17],[22,88,10],[88,-8,11]])garland(decor,flags,x,z,d,jewel[Math.floor(7*r())],r);
      bunting=pennants(T,flags);fixture(bunting,0,0,101);
      const [cx,cz]=plan.camp;
      const y=height(cx,cz)+.065;
      decor.turn(cx,y,cz,[[0,2.43],[0,2.32,gold],[0,2.27,iron],[0,2.21,light]],64);
      fixture(decor.finish(),0,0,189);
      hearth=new T.Mesh(new T.PlaneGeometry(8,8),new T.MeshBasicMaterial({map:stock(T).glow,color:"#ffc27b",depthWrite:false,transparent:true,blending:T.AdditiveBlending}));
      hearth.rotation.x=-PI*.5;hearth.position.set(cx,y+.01,cz);fixture(hearth,cx,cz,6);
      const rift=new T.Group();pulse=gate(T,rift);fixture(rift,spire[0],spire[1]+7,8);
      lamps=globalThis.GrandePrismLamp?.street?.(T,street,api.roof,()=>{
        const m=masonry(T);fallbackLamp(m,0,0,0,1,false,false);return m.finish().children[0];
      });
    }
    let lastColumn,lastRow,lastScale,lastAtlas,overview=false;
    return (s,atlas,dt,hx=23,hz=24,focus,observation,inFrame,atEye=false)=>{
      const p=s.player,centre=observation||(atlas&&focus?focus:p),x=centre.x-origin,z=centre.z;
      // The map legend changes under a moving pointer. Keep the visible
      // farms and coastline until the camera clears the whole headland.
      const margin=atlas?98:67,whole=atlas&&(!s.localAtlas||s.localZone==="guild");
      world.visible=whole||Math.abs(x)<plan.rx+hx+margin&&Math.abs(z)<plan.rz+hz+margin;
      if(!world.visible)return;
      const column=Math.floor(x/12),row=Math.floor(z/12),scale=Math.ceil(Math.max(hx,hz)/12);
      // Tall regional charts can clip the guild farmland even from the
      // harbour. Keep the shared terrain, but do not queue the whole city's
      // model library unless the player actually looks at its streets.
      const chartGuild=whole||atlas&&Math.abs(x)<190&&Math.abs(z)<161;
      if((!atlas||chartGuild)&&(atlas!==lastAtlas||!atlas&&(column!==lastColumn||row!==lastRow||scale!==lastScale))){
        lastColumn=column;lastRow=row;lastScale=scale;lastAtlas=atlas;
        const ids=atlas?modelsNear(0,0,Infinity,Infinity,true):modelsNear(x,z,Math.max(hx,48),Math.max(hz,58));
        scans.prepare(ids).catch(err=>{
          console.error(err);lastColumn=lastRow=lastAtlas=undefined;
        });
      }
      if(!api.roof){
        api.roof=stock(T).mat.clone();cutaway(T,api.roof,sight,true);
        scans.onMaterial(mat=>{if(!mat.name.endsWith(" · interior"))cutaway(T,mat,sight,false,room);});
        land=makeGuildLand(T,world,plan,api);
        fields=frontier?.build(T,world,api);
        survey();
      }
      room?.update(p,atlas);
      land(x,z,hx,hz,atlas,s.time,inFrame);
      if(atlas&&!overview){
        overview=true;
        scene.dispatchEvent({type:"atlas-terrain"});
      }
      const pending=fields?.(x,z,hx,hz,atlas,s.time);
      city.visible=atlas||Math.abs(x)<190+hx&&Math.abs(z)<161+hz;
      street.visible=city.visible&&!atlas;
      if(!city.visible)return pending;
      const inside=!atlas&&!observation&&inTavern(x,z);
      const nearby=!atlas&&Math.abs(x-40)<40&&Math.abs(z-78)<44;
      if(nearby&&!interior){
        interior=api.model("interior",14.1,4.73,9.65);
        if(interior){
          interior.position.set(40.61,height(tavern[0],tavern[1])-.313,78);
          interior.name="滑稽小黑屋 · 室内";street.add(interior);
        }
      }
      if(interior){
        // Keep a lit interior behind the real arch. Only the roof and shell
        // disappear at the threshold. The counter stays in the same position.
        interior.visible=nearby;
      }
      buildings.update(x,z,hx,hz,atlas,inside&&!atEye&&!!interior,s.time,inFrame);
      if(atlas)return pending;
      if(!pulse)streetLife();
      for(const b of pieces)b.part.visible=Math.abs(b.x-x)<hx+b.r+6&&Math.abs(b.z-z)<hz+b.r+9;
      if(bunting.visible)bunting.sway(s.time);
      lamps?.(x,z,hx,hz);pulse(s);hearth.material.opacity=.52+.12*Math.sin(s.time*1.68);
    };
  }

  function curtain(T,scene,surfaceAt) {
    const port=Coast.byId.get("port"),r=random(415);
    const shore=u=>Coast.outline(port,-1.34+u*1.05,1.022);
    const world=new T.Group();world.name="南埃比斯度 · 升潮水幕";scene.add(world);
    const timer={value:0};
    // Taper the rising sheet to sea level around both old-island crossings.
    // Use the curved bridge survey so the channel stays open across the deck.
    const crossings=Coast.bridges.filter(b=>b.from===port.id&&!b.world);
    const eyeX=Math.sin(plan.yaw),eyeZ=Math.cos(plan.yaw);
    function swell(x,z){
      let space=1;
      for(const b of crossings)for(const s of b.segments){
        const dx=x-s.x,dz=z-s.z,t=ease((dx*s.vx+dz*s.vz)/(s.len*s.len));
        const a=dx-t*s.vx,c=dz-t*s.vz,d=Math.hypot(a,c);
        // A taller crest on the camera side would hide the far ramp.
        const bank=a*eyeX+c*eyeZ>0?19:9;
        space=Math.min(space,ease((d-b.width*.5-3)/bank));
      }
      return space*space*(3-2*space);
    }
    const cols=156,rows=29,coords=[],uv=[],idx=[],strength=[];
    const crest=Array.from({length:cols+1},(_,i)=>swell(...shore(i/cols)));
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      const u=i/cols,v=j/rows,k=coords.length/3,[x,z]=shore(u);
      // The water is pulled upwards. Its foot bends gently onto the surface.
      const lip=1-Math.exp(-v*14),back=Math.sin(v*PI)*2.3;
      coords.push(x+lip*1.2+back*.32,-1.54+21*v*v*crest[i],z-lip*1.6-back);
      uv.push(u,v);strength.push(crest[i]);
      if(i&&j)idx.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.Float32BufferAttribute(coords,3));geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);
    geo.setAttribute("crest",new T.Float32BufferAttribute(strength,1));
    const water=new T.ShaderMaterial({
      side:T.DoubleSide,transparent:true,depthWrite:false,uniforms:{age:timer},
      vertexShader:`uniform float age; attribute float crest; varying float flowHeight; varying vec2 vUv;
        void main(){
          vUv=uv;flowHeight=crest;
          vec3 p=position;
          p.z+=.38*sin(age*1.23-uv.y*9.+uv.x*52.)+.27*sin(uv.x*122.+age*1.4+uv.y*7.);
          p.y+=uv.y*uv.y*crest*(1.38*sin(uv.x*61.+age*.8)+.57*cos(uv.x*168.-age));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`uniform float age; varying float flowHeight; varying vec2 vUv;
        float hash(vec2 p){
          vec3 c=fract(p.xyx*vec3(.093,.113,.1073)); c+=dot(c,c.yzx+19.2);
          return fract((c.x+c.y)*c.z);
        }
        float field(vec2 p){
          vec2 a=floor(p),d=fract(p);d=d*d*(3.-2.*d);
          return mix(mix(hash(a),hash(a+vec2(1.,0.)),d.x),mix(hash(a+vec2(0.,1.)),hash(a+vec2(1.)),d.x),d.y);
        }
        void main(){
          float u=vUv.x,v=vUv.y,t=age;
          float h=21.*v*v;
          float x=120.*u+.22*sin(36.*u+1.5*h-t)+.18*sin(128.*u-.82*h+t*.4);
          vec2 p=vec2(x,h-2.65*t);
          float vein=field(p*vec2(1.3,.23));
          float wisp=field(p*vec2(4.6,.62)+vec2(.5,t*.2));
          float deep=field(p*vec2(.52,.17));
          float thread=field(p*vec2(21.,.67)+vein*1.7);
          float flow=.29*deep+.39*vein+.2*wisp+.12*thread;
          float foam=(1.-smoothstep(.08,1.46,h))*(wisp+thread*.54);
          float line=1.-smoothstep(.005,.074,abs(vein+.14*wisp-.52));
          float radiant=pow(max(.0,.62*sin(x*2.4+t*.22)+.29*sin(1.7*x+v+t*.57)+.09*thread),3.);
          vec3 col=mix(vec3(.006,.055,.126),vec3(.018,.52,.61),flow);
          col+=vec3(.42,.94,.96)*(.23*line+.1*thread+.47*radiant+flow*flow*.47+.96*foam);
          // A thin obsidian fault leads northwest as described by the lookout.
          float scar=h-(1.24+(.599-u)*24.)+.21*sin(128.*u)+.07*sin(397.*u);
          scar+=(field(vec2(u*48.,7.))-.5)*.45+.03*sin(4.*t+u*279.);
          float split=min(abs(scar),abs(scar+.56*sin(62.*u)+.25)+.12);
          float cut=smoothstep(.235,.30,u)*(1.-smoothstep(.575,.611,u));
          float width=.09+.049*sin(187.*u)+.035*cos(63.*u-t);
          col=mix(col,vec3(.102,.023,.23),cut*.53*(1.-smoothstep(.045,.48,split)));
          col=mix(col,vec3(.003,.001,.016),cut*(1.-smoothstep(width,width+.054,split)));
          float fade=smoothstep(.13,.55,flowHeight)*smoothstep(0.,.135,min(u,1.-u))*(1.-smoothstep(.83,1.,v));
          gl_FragColor=vec4(col,fade*clamp(.38+flow*.77+.18*line+foam+.32*cut*(1.-smoothstep(.0,.28,split)),.0,.965));
          #include <colorspace_fragment>
        }`
    });
    const sheet=new T.Mesh(geo,water);sheet.renderOrder=1;world.add(sheet);

    // A separate stream of glints breaks up the lip. Their paths start just
    // above the sea shelf so the rising direction is readable from the bluff.
    const start=[],seeds=[];
    for(let i=0;i<1180;i++) {
      const u=.06+r()*.88,[x,z]=shore(u);
      const depth=crest[Math.round(u*cols)];
      const X=x+r()*1.6-1,Z=z+r()*1.9,a=r(),b=r(),c=r();
      if(depth>.3){start.push(X,-1.51,Z);seeds.push(a,b*depth,c);}
    }
    const mist=new T.BufferGeometry();
    mist.setAttribute("position",new T.Float32BufferAttribute(start,3));
    mist.setAttribute("seed",new T.Float32BufferAttribute(seeds,3));
    const sparkle=new T.ShaderMaterial({
      uniforms:{age:timer},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`attribute vec3 seed;uniform float age;varying float alpha;
        void main(){
          float phase=fract(seed.x+age*(.24+.17*seed.z));
          vec3 p=position;
          p.y+=phase*(2.5+11.*seed.y*seed.y);p.x+=sin(4.*phase+seed.z*12.)*.43;
          p.z+=sin(phase*3.14+seed.x)*.83;
          alpha=(1.-phase)*(.32+seed.z);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          gl_PointSize=1.+4.*seed.y;
        }`,
      fragmentShader:`varying float alpha;
        void main(){float d=length(gl_PointCoord-.5);
          gl_FragColor=vec4(.71,.98,1.,alpha*(1.-smoothstep(.06,.5,d)));}
      `
    });
    const motes=new T.Points(mist,sparkle);motes.frustumCulled=false;motes.renderOrder=2;world.add(motes);
    // Stone sighting posts flank the end of the path, never in its centre.
    const rail=masonry(T);
    for(const side of [-1,1]) {
      const x=port.x+Grande.watch[0]+side*3.32,z=port.z+Grande.watch[1]+side*2.12,y=surfaceAt(x,z);
      rail.turn(x,y,z,[[-.66,.51],[.43,.44,stone],[.51,.46,iron],[.67,.27,gold],[.89,.24,verdigris],[.96,.35,gold],[.97,0,iron]],8);
      rail.dial(x,y+.98,z,.29,7,"#c9edd6",true,16);
    }
    // The tide watch is a survey instrument set into the sloped foreshore.
    // Sample the actual shore mesh (including the approach trail) at each vertex.
    const cx=port.x+Grande.watch[0],cz=port.z+Grande.watch[1];
    const ledge=(a,d,lift)=>{
      const x=cx+Math.sin(a)*d,z=cz+Math.cos(a)*d;
      return [x,surfaceAt(x,z)+lift,z];
    };
    for(let i=0;i<48;i++){
      const a=i*TAU/48,b=(i+1)*TAU/48;
      for(const [u,v,col] of [[.01,1.19,"#8f7e68"],[1.19,1.27,verdigris],[1.27,2.28,"#ae9574"],
        [2.28,2.4,wood],[2.4,2.75,i%2?"#a39178":"#c6b69a"],[2.75,2.85,verdigris]]){
        rail.face([ledge(a,u,.044),ledge(a,v,.044),ledge(b-.003,v,.044),ledge(b-.003,u,.044)],col,u===1.27?3:0);
      }
      if(i%2===0)rail.face([ledge(a,2.47,.07),ledge(a+.04,2.47,.07),ledge(a+.04,i%6?2.65:2.83,.07),ledge(a,i%6?2.65:2.83,.07)],gold);
      if(i%6===0) {
        rail.face([ledge(a,2.16,.08),ledge(a+.18,1.04,.08),ledge(a,.18,.08)],verdigris);
        rail.face([ledge(a,2.16,.08),ledge(a-.18,1.04,.08),ledge(a,.18,.08)],light);
      }
    }
    for(const center of [1.68,3.61]) {
      for(let j=0;j<4;j++){
        const a=center+(j-1.5)*.28,[x,y,z]=ledge(a,3.88,0);
        rail.turn(x,y,z,[[-.51,.126],[.78,.123,umber],[.87,.15,gold],[.99,.134,wood],[1.02,0,wood]],8);
        if(j>0)for(let t=0;t<4;t++){
          const point=k=>ledge(a-.28*(1-k/4),3.88,.79-.16*Math.sin(k*PI/4));
          rail.pipe(point(t),point(t+1),.037,stone,5);
        }
      }
    }
    // Weathered flint spurs rise just outside the walkable shoreline.
    for(const u of [.367,.376,.39,.421,.518,.535,.539,.552,.612,.623]) {
      const [x,z]=Coast.outline(port,-1.34+u*1.05,1.016);
      const h=.4+2.1*r(),w=.52+r()*.84;
      rail.turn(x,-1.56,z,[[0,w],[h*.72,w*.78,"#514d50"],[h*.88,w*.51,"#767672"],[h,w*.22,"#958975"],[h+.03,0,"#aba286"]],6,r());
    }
    world.add(rail.finish());
    const update=(s,atlas)=>{
      const p=s.player;
      world.visible=atlas?(!s.localAtlas||s.localZone==="port"):(p.x>port.x-30&&p.x<port.x+257&&p.z>port.z-212&&p.z<port.z+26);
      if(world.visible){timer.value=s.time;motes.visible=!atlas;}
    };
    // Keep the low channels at the two bridge crossings open to the camera.
    update.cameraBank=crest.map((rise,i)=>{
      const [x,z]=shore(i/cols);
      return {x:x+1.2,z:z-1.6,top:-1.54+23*rise};
    }).filter(p=>p.top>0);
    return update;
  }

  return {build,curtain,height,obstacles,blocked,clear,approach,waypoint,pickup,inTavern,modelsNear,homeLots,fitLanding,fitUplands};
}
globalThis.GrandeCity=makeGuild();
if(typeof window!=="undefined")window.GrandeCity=globalThis.GrandeCity;
