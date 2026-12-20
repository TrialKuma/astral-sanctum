"use strict";
// Metres, Y up. A floor is a set of bearing surfaces, not a function of XZ.
// Doors and stairs are shared by the mesh builder, camera and character motor.
function makeMeridianPlan(inland=false){
  const H=6.4, R=.39, W=18, D=12, L=6.4;
  const clamp=(t,a=0,b=1)=>Math.max(a,Math.min(b,t));
  const doors=[
    ["南门 · 迎潮",0,0,12,0,4.6],["北门 · 货埠",0,0,-12,2,3.6],
    ["西门 · 海图台",1,-9,-12,2,3.4],["东门 · 海图台",1,9,-12,2,3.4],
    ["南门 · 观星廊",2,-9,12,0,3.6],["东门 · 落潮阶",2,18,9,1,3.4]
  ].map(([name,level,x,z,q,w],id)=>({name,level,x,z,q,w,id,y:level*H,side:q===1}));
  // The two bays in each tower are real exits. Both share exactly the same
  // opening and swept door geometry as the entrance, including the bridge.
  const rooms=[];
  for(const [i,[name,action,title,ink,cloth]] of [
    ["炉边餐室","添柴","拨旺炉火",0x633a32,0xb13327],
    ["潮汐机房","扳动调速杆","加速齿轮组",0x213946,0x0c8994],
    ["航图书库","拨动地球仪","旋转地球仪",0x293e34,0x447258],
    ["药草温房","打开水阀","给花圃浇水",0x256956,0x2da784],
    ["领航员寝室","拉动灯绳","切换床头灯",0x382447,0x92284b],
    ["观星室","使用望远镜",inland?"俯瞰联合工会":"远眺海岛",0x132842,0x255691]
  ].entries()){
    const s=i%2?1:-1,k=Math.floor(i/2),y=k*H,x=22.85*s;
    const r={i,name,s,k,x,y,z:-2,ink,cloth,action,title,inner:doors.length,outer:doors.length+1};
    rooms.push(r);
    for(const inner of [true,false]){
      const q=inner?(s>0?1:3):k===1?2:0;
      doors.push({name:name+(inner?" · 内门":" · 外门"),level:k,x:inner?18*s:x,y,
        z:inner?-2:k===1?-7.5:3.5,q,w:3.12,id:doors.length,side:inner,room:i,outer:!inner});
    }
  }
  function roomAt(x,y,z){
    if(Math.abs(x)<18||Math.abs(x)>27.7||z< -7.5||z>3.5)return null;
    const k=Math.round(y/H);
    return Math.abs(y-k*H)<.2?rooms[k*2+Number(x>0)]:null;
  }
  const stairs=[
    {name:"西阶",x:-8,z0:L,z1:-L,y:0,h:H,w:4,n:32},
    {name:"东阶",x:8,z0:-L,z1:L,y:H,h:H,w:4,n:32},
    {name:"落潮阶",x:25.4,z0:36,z1:10.4,y:0,h:H*2,w:4,n:64}
  ];
  const slabs=[],blocks=[],rails=[],walls=[],pillars=[],furniture=[],trees=[];
  function solid(x,y,z,w,h,d,kind="wall"){blocks.push({x,y,z,w,h,d,kind})}
  function slab(level,x1,x2,z1,z2,type){
    slabs.push({x1,x2,z1,z2,y:H*level,type});
  }
  function rail(level,x,z,X,Z,style="ivory"){
    rails.push({x,z,X,Z,y:level*H,style});
    solid((X+x)/2,level*H,(Z+z)/2,Math.abs(x-X)+.18,1.22,Math.abs(z-Z)+.18,"rail");
  }
  function pillar(x,y,z,h,r){pillars.push({x,y,z,h,r});solid(x,y,z,r*2.65,h,r*2.65,"pillar")}
  function prop(id,x,y,z,w,h,d,q=0){
    const a={id,x,y,z,w,h,d,q};furniture.push(a);
    solid(x,y,z,q%2?d:w,h,q%2?w:d,"furniture");
  }
  slab(0,-38,38,-28,51,"quay");
  for(let k=0;k<3;k++){
    for(let q=0;q<4;q++){
      const side=q%2,sg=q<2?1:-1,len=side?D:W;
      const holes=doors.filter(d=>!d.outer&&d.q===q&&d.level===k).sort((a,b)=>side?a.z-b.z:a.x-b.x);
      let from=-len;
      function add(t,y,h,end){
        const a=(t+end)/2,b=sg*(side?W:D),x=side?b:a,z=side?a:b;
        walls.push({x,y,z,q,w:end-t,h,level:k});
        solid(x,y,z,side?.68:end-t,h,side?end-t:.68);
      }
      for(const d of holes){
        const t=side?d.z:d.x;
        add(from,k*H,H,t-d.w/2);
        add(t-d.w/2,k*H+4.17,H-4.17,t+d.w/2);
        from=t+d.w/2;
      }
      add(from,k*H,H,len);
    }
    if(k){
      slab(k,-W,W,-D,-L,"hall");slab(k,-W,W,L,D,"hall");
      slab(k,-W,k===1?-10:-6,-L,L,"hall");
      slab(k,10,W,-L,L,"hall");
      rail(k,-6,-L,6,-L,"gold");rail(k,-6,L,6,L,"gold");
      rail(k,10,-L,10,L,"gold");
      rail(k,k===1?-10:-6,-L,k===1?-10:-6,L,"gold");
      if(k===1)rail(k,-10,L,-6,L,"gold");
      else rail(k,6,-L,10,-L,"gold");
    }
  }
  // On the second floor the east stair rises out of the gallery slab.
  slab(1,6,10,-L,L,"hall");
  // Continuous north bridge and separate south balconies with a clear
  // gap above the outside stair. No parapet spans a junction.
  slab(1,-25.6,25.6,-18,-12,"deck");
  rail(1,-25.6,-18,25.6,-18);
  slab(2,-25.6,23.4,12,17,"deck");
  slab(2,18,23.4,3.5,12,"deck");slab(2,23.4,27.4,3.5,10.4,"deck");
  slab(2,-25.6,-18,3.5,12,"deck");
  rail(2,-25.6,17,23.4,17);rail(2,-25.6,3.5,-25.6,17);
  rail(2,23.4,10.4,23.4,17);
  rail(2,27.4,3.5,27.4,10.4);
  for(const s of [-1,1]){
    slab(1,s===1?18:-25.6,s===1?25.6:-18,-12,-7.5,"deck");
    rail(1,s*25.6,-18,s*25.6,-7.5);
    for(const k of [1,2]){
      // A thin return where the hall wall ends at the face of each tower.
      const z=k===1?-10:6;
      solid(18*s,k*H,z,.55,6,1.8,"trim");
    }
    for(const z of [-16.9,-9.4])pillar(s*24.8,0,z,H,.38);
    if(s===-1)for(const z of [6.75,15.8])pillar(-24.8,0,z,2*H,.43);
    solid(22.85*s,3*H,-2,9.7,14,11,"spire");
    solid(3.83*s,0,13.52,1.63,9,1.87,"pillar");
    for(const z of inland?[20,30,-23]:[20,30,40,-23])solid(s*(z>0?6.1:9),0,z,.7,4.73,.7,"pole");
    if(!inland)rail(0,38*s,-28,38*s,51);
    for(const z of [-L,0,L]){
      pillar(s*5.78,0,z,3*H,.36);
      pillar(s*10.32,0,z,3*H,.31);
    }
    for(const x of [3.8,9,14.6])pillar(x*s,0,16,2*H,.49);
    for(const x of [4,13.9])pillar(x*s,0,-17,H,.4);
    for(const k of [0,1]){
      prop("archive",16.97*s,k*H,-8.86,3.55,4.55,1.32,-s);
      prop("archive",16.97*s,k*H,5.74,3.7,4.59,1.34,-s);
    }
    prop("station",s*3.35,0,2.1,3.32,1.96,1.65,-s);
    prop("station",s*13.9,H,4.5,3.12,1.92,1.55,-s);
    prop("station",s*13.5,H*2,-8.66,3.6,2,1.75,0);
    for(const x of [4.6,12.8])prop("bench",s*x,0,-10.2,3.2,1.4,1.04);
    prop("bench",s*15.5,H*2,4.65,3.9,1.4,1.1,-s);
    prop("scope",s*4,H,-16.4,1.3,2.1,1.5,2);
    prop("scope",s*12,H*2,15.6,1.3,2.1,1.5);
    for(const [u,z,h] of [[13,25,7],[22,42,8.4],[32,17,9.6],[32,-17,11],[20,-22,7],[32,33,6.5],[31,-3,8.2],[12,45,5.9]]){
      if(inland&&z>35)continue;
      trees.push({x:u*s,z,h});solid(u*s,0,z,2.75,1.2,2.75,"tree");
    }
  }
  for(const r of rooms){
    const {k,x,y,s}=r,end=k===1?-7.5:3.5,back=k===1?3.5:-7.5;
    if(k)slab(k,x-4.85,x+4.85,-7.5,3.5,"room");
    solid(27.7*s,y,-2,1.06,H,11,"bay");
    solid(x,y,back,9.7,H,1.04,"tower");
    const w=doors[r.outer].w;
    for(const sign of [-1,1])solid(x+sign*(9.7+w)*.25,y,end,(9.7-w)*.5,H,1.12,"tower");
    solid(x,y+3.55,end,w,H-3.55,.82,"tower");
    // Intricate furniture uses individual footprints. Keep the centre of
    // each bay and both thresholds unobstructed.
    const f=(u,v,w,d,h)=>solid(x+u,y,-2+v,w,h,d,"furniture");
    if(r.i===0){f(0,-3.91,5.23,1.76,4);f(-2.52,.44,1.91,3.82,1.53);f(-2.58,3.56,2.1,1,1.33)}
    if(r.i===1){f(0,-3.97,7.48,1.89,5.3);f(2.94,.05,1.48,3.62,2.2);f(-2.98,3.75,1.27,1.7,2.18)}
    if(r.i===2){f(0,3.97,7.58,1.52,4.6);f(-2.53,.29,2.53,2.53,3.56);f(2.61,2.45,2.47,1.29,1.53)}
    if(r.i===3){f(0,3.82,5.65,1.92,4.3);f(2.79,.15,1.92,4.82,2.35);f(-2.98,-3.51,1.56,1.57,2.05)}
    if(r.i===4){f(-.65,-3.16,3.84,3.41,4.46);f(-3.17,-3.84,1,1.1,1.63);f(-3.21,1.63,1.37,2.77,1.79);f(2.61,3.48,1.87,1.37,1.36)}
    if(r.i===5){f(2.54,0,2.32,2.75,3.68);f(0,-3.89,3.54,1.45,2.01);f(-2.93,3.57,1.41,1.65,2.31)}
  }
  solid(-26,0,20,4.52,3,3.8,"cart");
  // Window frames and pilasters stand proud of the walls on both sides.
  for(const wall of walls){
    const side=wall.q%2;
    if(wall.h===H)solid(wall.x,wall.y,wall.z,side?1.49:wall.w,H,side?wall.w:1.49,"trim");
  }
  if(!inland){rail(0,-38,-28,38,-28);rail(0,-38,51,38,51);}
  pillar(22.2,0,15.8,H*2,.47);
  pillar(26.2,0,6.6,H*2,.47);
  for(const a of stairs){
    const min=Math.min(a.z0,a.z1),len=Math.abs(a.z1-a.z0);
    for(const s of [-1,1])solid(a.x+s*a.w/2,a.y,min+len/2,.16,a.h+1.15,len,"stringer");
    // A solid closed spandrel at the high end, below the landing.
    solid(a.x,a.y,a.z1,a.w,a.h-.55,.14,"end");
  }
  // An optional third entry pauses the walk to look across the atrium.
  const route=[
    [0,13],[0,4.48,{yaw:0,tilt:-.72,hold:1.76}],[0,-19.4],[0,8.9],
    [-8,8.9],[-8,-9.35],[-9,-14.45],[9,-14.45],[9,-9],[8,-8.6],[8,9.1],
    [0,8.05,{yaw:.16,tilt:.43,hold:1.92}],[-9,9.1],[-9,14.18],
    [20.6,14.18],[20.6,8.9],[15,8.9],[20.55,8.9],[25.4,8.9],
    [25.4,38.8],[18,38.8],[0,38.8],[0,27]
  ];
  // This walk threads the rooms in pairs. Look directions are in world
  // space so a view into the fireplace needn't align with the next exit.
  const visit=[
    [0,8.94],[13.1,8.94],[13.1,-2],[22.85,-2],[22.85,.57,{yaw:.064,tilt:-.059,hold:2.8}],
    [22.85,8.9],[19.6,8.9],[19.6,18.7],[0,18.7],[0,3.9,{yaw:0,tilt:-.69,hold:1.8}],
    [0,-17],[0,-8.9],[-13.1,-8.9],[-13.1,-2],[-22.85,-2],[-22.85,.43,{yaw:.24,tilt:.073,hold:2.65}],
    [-22.85,6.02],[-22.85,-2],[-13.1,-2],[-13.1,8.88],[-8,8.88],[-8,-8.9],
    [-13.1,-8.9],[-13.1,-2],[-22.85,-2],[-22.85,-4.04,{yaw:2.83,tilt:.061,hold:2.76}],
    [-22.85,-14.35],[-9,-14.35],[-9,-9],[9,-9],[9,-14.35],[22.85,-14.35],
    [22.85,-4.2,{yaw:-2.87,tilt:.054,hold:2.84}],[22.85,-2],[13.1,-2],[13.1,-9],[8,-9],[8,9],
    [13.1,9],[13.1,-2],[22.85,-2],[22.85,.91,{yaw:-.56,tilt:-.085,hold:2.69}],[22.85,9],[15,9],[0,9,{yaw:0,tilt:.45,hold:1.66}],[-9,9],
    [-9,14.21],[-22.85,14.21],[-22.85,1.03,{yaw:.22,tilt:.047,hold:2.89}],
    [-22.85,-2],[-13.1,-2],[-13.1,9],[-9,9],[-9,14.21],[20.6,14.21],[20.6,8.9],
    [25.4,8.9],[25.4,38.8],[0,38.8],[0,27]
  ];
  function across(a,z){return (z-a.z0)/(a.z1-a.z0)}
  function rise(a,z){return a.y+a.h*clamp(across(a,z))}
  function floor(x,z,y){
    for(const a of stairs){
      if(Math.abs(x-a.x)>a.w/2)continue;
      const t=across(a,z);
      // A step one ULP short of a landing can round to t === 1 while
      // still outside its slab. Share both boundary points with the stair.
      if(t>=0&&t<=1&&y>=a.y-.22&&y<=a.y+a.h+.22)return rise(a,z);
    }
    for(const f of slabs)if(Math.abs(f.y-y)<.23&&x>=f.x1&&x<=f.x2&&z>=f.z1&&z<=f.z2)return f.y;
    return inland&&Math.abs(y)<.23?0:NaN;
  }
  function hit(x,z,b,r=R){
    const u=Math.max(Math.abs(x-b.x)-b.w/2,0),v=Math.max(Math.abs(z-b.z)-b.d/2,0);
    return u*u+v*v<r*r;
  }
  function offsets(d,x,z){return d.side?[z-d.z,x-d.x]:[x-d.x,z-d.z]}
  function passage(d,x,z,r,open){
    const [a,b]=offsets(d,x,z);
    return Math.abs(b)<.14+r&&Math.abs(a)<d.w/2+r&&Math.abs(a)+r>open*d.w*.5;
  }
  function clear(x,y,z,ignoreFixture=null){
    return !blocks.some(b=>y<b.y+b.h-.025&&y+2.3>b.y&&b.fixture!==ignoreFixture&&hit(x,z,b));
  }
  function create(){
    const p={x:0,z:27,y:0,dirX:0,dirZ:-1,travel:0,roll:0,moving:false},opens=doors.map(()=>0);
    function stepDoors(dt){
      for(const d of doors){
        const [a,b]=offsets(d,p.x,p.z);
        const outsideDoor=inland&&(d.room==null||d.outer);
        const near=Math.abs(p.y-d.y)<.55&&Math.abs(a)<d.w*.5+(outsideDoor?0:1)&&
          Math.abs(b)<(outsideDoor?3.1:4.2)+(opens[d.id]>0?.5:0);
        opens[d.id]=clamp(opens[d.id]+dt*(near?2.45:-1.65));
      }
    }
    function valid(x,z){
      const y=floor(x,z,p.y);
      if(!Number.isFinite(y)||Math.abs(y-p.y)>.17)return false;
      if(!clear(x,y,z))return false;
      for(const d of doors)if(Math.abs(y-d.y)<.6&&passage(d,x,z,R,opens[d.id]))return false;
      p.x=x;p.z=z;p.y=y;return true;
    }
    function move(dx,dz,dt){
      const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.065)),x=p.x,z=p.z;
      dx/=n;dz/=n;
      for(let i=0;i<n;i++){
        stepDoors(dt/n);
        if(!valid(p.x+dx,p.z+dz)&&!valid(p.x+dx,p.z))valid(p.x,p.z+dz);
      }
      const travel=Math.hypot(p.x-x,p.z-z);
      p.moving=travel>1e-6;
      if(p.moving){p.dirX=(p.x-x)/travel;p.dirZ=(p.z-z)/travel;p.travel+=travel}
      return travel;
    }
    function location(){
      const a=stairs.find(a=>Math.abs(p.x-a.x)<a.w/2&&across(a,p.z)>0&&across(a,p.z)<1&&Math.abs(p.y-rise(a,p.z))<.02);
      if(a)return a.name;
      const room=roomAt(p.x,p.y,p.z);if(room)return room.name;
      const k=Math.round(p.y/H),inside=Math.abs(p.x)<W&&Math.abs(p.z)<D;
      return (inside?["天衡大厅","藏图回廊","星仪上厅"]:["潮汐广场","北望海台","露天星廊"])[k];
    }
    return {p,opens,move,location,stepDoors};
  }
  return {H,R,W,D,L,doors,rooms,roomAt,stairs,slabs,blocks,rails,walls,pillars,furniture,trees,route,visit,create,clamp,hit,passage,rise,floor,clear,inland};
}
const MeridianPlan=makeMeridianPlan();
if(typeof module==="object")module.exports=MeridianPlan;
