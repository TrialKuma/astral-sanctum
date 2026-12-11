"use strict";
const Coast = (() => {
  const tau = Math.PI * 2;
  // Shore radii run clockwise from east. Each district has its own headlands,
  // sheltered inlet, high ground and foot trail in local metre coordinates.
  const islands = [
    { id:"port", name:"长明渡", icon:"渡", x:-55,z:114,rx:53,rz:34, color:"#799863",rock:"#8e7660",
      shore:[1.18,1.12,.88,.65,.70,.94,1.09,1.17,1.10,.96,.8,.76,.89,1.09,1.18,1.14],
      hill:[-23,-11,3.4,16], camp:[8,12], trails:[[[-30,-5],[-20,-2],[-11,4],"camp",[19,12],[31,5]],[[1,-18],[-5,-9],[-11,4]],[[-5,-9],[11,-13],[25,-6],[31,5]]],
      text:"灯塔下的码头通往东岸苇舟汊。沿西北运木道进鹿角林，可从林中绕回潮滩。" },
    { id:"reed", name:"苇舟汊", icon:"苇", x:46,z:106,rx:36,rz:25,color:"#9aa75d",rock:"#a39773",
      shore:[1.19,1.16,.99,.78,.66,.75,1.01,1.18,1.20,1.0,.78,.68,.78,1.08,.86,.94],
      hill:[-10,-7,1.2,13],camp:[1,1],trails:[[[-23,5],[-15,2],[-9,5],"camp",[8,2],[15,-3],[24,-5]],[[-9,5],[-13,-6],[-5,-14]],["camp",[10,8],[18,8]]],
      text:"顺苇荡木桩向东进入盐田。北汊的曲栈通向潮仪，是东西猎线间的近路。" },
    { id:"salt",name:"绯盐田",icon:"盐",x:124,z:61,rx:49,rz:37,color:"#c59578",rock:"#a76451",
      shore:[1.12,1.06,1.16,1.08,.97,.84,.85,1.01,1.13,1.14,.94,.79,.88,1.04,.92,1.05],
      hill:[23,6,4.4,17],camp:[-10,5],trails:[[[-26,10],"camp",[-9,-7],[0,-13],[13,-15],[17,-24]],["camp",[3,4],[17,7],[25,11],[27,5],[16,-3],[13,-15]]],
      text:"旧盐渠穿过红盐畦与结晶池。北坡的挡潮石堤接白帆台地，可循风车寻找领航者。" },
    { id:"sail",name:"白帆台地",icon:"帆",x:143,z:-35,rx:47,rz:44,color:"#adaf65",rock:"#9b8162",
      shore:[.88,1.04,1.18,1.11,.94,.81,.82,.98,1.15,1.03,1.12,1.18,1.08,.80,.66,.74],
      hill:[-9,-14,6.4,23],camp:[5,9],trails:[[[-13,24],[-7,15],"camp",[16,2],[19,-10],[9,-19],[-4,-23],[-16,-15]],["camp",[-5,3],[-17,1],[-24,4]],[[-5,3],[-9,-3],[-3,-8],[-9,-12],[-16,-15]]],
      text:"风轮下是白帆领航者的营地。沿西崖牵索桥可回到听潮滩。首杀获得东岸印记与四珠禁咒。" },
    { id:"tide",name:"听潮滩",icon:"潮",x:43,z:16,rx:39,rz:36,color:"#6aa092",rock:"#668780",
      shore:[1.17,1.02,.77,.64,.80,1.05,1.18,1.13,.88,.77,.89,1.13,1.18,1.02,.79,.85],
      hill:[10,-12,3.6,17],camp:[1,3],trails:[[[-21,9],[-11,6],"camp",[12,2],[21,-6]],["camp",[-5,-6],[-12,-13],[-17,-16]],["camp",[-2,12],[1,19]]],
      text:"潮仪是两岸的会合点。东去白帆，西归鹿角林，沿西北的玄武岩脊抵达雾炉隘。" },
    { id:"wood",name:"鹿角林",icon:"林",x:-66,z:26,rx:52,rz:37,color:"#577e5c",rock:"#716c59",
      shore:[1.18,1.05,.83,.71,.86,1.04,1.12,1.19,1.08,.94,.81,.9,1.12,1.06,.95,1.02],
      hill:[-12,-10,4.7,21],camp:[7,8],trails:[[[-11,22],[-4,13],"camp",[19,3],[30,2]],[[-4,13],[-19,13],[-28,2],[-23,-10],[-20,-15]],[[-23,-10],[-9,-15],[3,-14],[14,-6],[19,3]]],
      text:"循林缘浅滩可往东抵达潮仪。西北的旧矿轨直通沉钟采场，驯鹿在两条路之间觅食。" },
    { id:"bell",name:"沉钟采场",icon:"钟",x:-134,z:-43,rx:46,rz:38,color:"#aa8563",rock:"#795f56",
      shore:[1.08,1.12,.99,.88,.83,.91,1.10,1.18,1.12,1.05,.94,.83,.85,1.07,1.14,1.09],
      hill:[-12,-11,6.3,18],camp:[9,6],trails:[[[23,15],"camp",[10,-4],[9,-12],[19,-15]],["camp",[-2,14],[-14,16],[-25,10],[-28,2],[-24,-8],[-14,-16],[-5,-18],[9,-12]]],
      text:"矿架以西是守钟巨像的铸钟场。首杀获得西岸印记与三珠破甲技。东侧拱渠通往旧窑。" },
    { id:"kiln",name:"雾炉隘",icon:"炉",x:-37,z:-77,rx:43,rz:33,color:"#9a815c",rock:"#685e67",
      shore:[1.16,1.08,.89,.74,.78,.92,1.07,1.16,1.17,1.01,.76,.65,.76,1.02,1.17,1.13],
      hill:[2,-13,4.9,17],camp:[2,6],trails:[[[-27,8],[-15,7],[-6,8],"camp",[12,5],[22,7]],["camp",[4,-2],[-2,-8],[3,-14],[15,-15],[24,-11]],[[-15,7],[-20,-2],[-17,-9]]],
      text:"铸窑和运矿渠在此汇合。带上东西两岸的印记，从东北的双印潮闸上逆星台。" },
    { id:"star",name:"逆星台",icon:"星",x:70,z:-139,rx:56,rz:39,color:"#8c86a6",rock:"#655d7d",
      shore:[1.18,1.06,.89,.81,.91,1.09,1.18,1.12,.97,.83,.77,.91,1.07,1.19,1.03,.99],
      hill:[0,-9,7.1,22],camp:[-15,8],trails:[[[-29,12],"camp",[-11,0],[-15,-9],[-9,-17],[2,-20],[12,-14],[12,-5],[5,0],[0,-4]],["camp",[-2,13],[12,12],[23,4],[22,-7],[12,-14]]],
      text:"沿观星石阶上至主环，讨伐守夜灯皇可提升群岛阶位。山脊小径可绕到守卫后方。" }
  ];
  const byId = new Map(islands.map((island, index) => {
    island.seed = index * 7 + 3;
    island.label = [island.x, island.z + 3];
    return [island.id, island];
  }));
  function radius(i, a) {
    const n = i.shore.length, u = ((a / tau + 1) % 1) * n;
    const j = Math.floor(u) % n, f = u - Math.floor(u), t = f*f*(3-2*f);
    return i.shore[j] * (1-t) + i.shore[(j+1)%n] * t + .025*Math.sin(7*a+i.seed) + .017*Math.sin(13*a+i.seed);
  }
  function outline(i, angle, scale = 1) {
    const r = radius(i, angle) * scale;
    return [i.x+Math.cos(angle)*i.rx*r, i.z+Math.sin(angle)*i.rz*r];
  }
  function norm(i,x,z) {
    const dx=(x-i.x)/i.rx, dz=(z-i.z)/i.rz;
    return Math.hypot(dx,dz)/radius(i,Math.atan2(dz,dx));
  }
  function land(x,z) {
    return islands.find(i => Math.abs(i.x-x)<i.rx*1.25 && Math.abs(i.z-z)<i.rz*1.25 && norm(i,x,z)<.993);
  }
  const pools={
    reed:[[-6,12.5,5.5,2.95,-.20],[10,-13,5.1,3.2,-.35]],
    tide:[[12,17,7.3,3.7,.25],[-3,-23,6.1,3.2,-.31]],
    salt:[[-17,12,4.5,2.1,-.12],[-17,18.1,4.1,2.1,-.12],[10,-3,3.8,1.9,-.12]]
  };
  function basin(i,p,x,z){
    const dx=x-i.x-p[0],dz=z-i.z-p[1],c=Math.cos(p[4]),s=Math.sin(p[4]);
    const a=(dx*c+dz*s)/p[2],b=(dz*c-dx*s)/p[3];
    return i.id==="salt" ? (a**6+b**6)**(1/6) : Math.hypot(a,b);
  }
  function smooth(a,b,x) {const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);}
  function quarry(x,z){const i=byId.get("bell");return Math.hypot((x-i.x+12)/16,(z-i.z-2)/10);}
  function height(i,x,z) {
    const dx=x-i.x, dz=z-i.z, [hx,hz,peak,spread]=i.hill;
    const inland=Math.min(1,Math.max(0,(1-norm(i,x,z))*3.4));
    const ridge=peak*Math.exp(-((dx-hx)**2+(dz-hz)**2)/(spread*spread));
    let h=.52 + inland*(1.02+ridge+.28*Math.sin(.15*dx+.08*dz)+.19*Math.cos(.18*dz));
    if(i.id==="bell"){
      const r=quarry(x,z);
      h=Math.max(.63,h-1.48*(1-smooth(.36,.55,r))-.97*(1-smooth(.76,.91,r)));
    }
    for(const p of pools[i.id]||[]) {
      if(Math.abs(dx-p[0])>p[2]*1.7||Math.abs(dz-p[1])>Math.max(p[2]*.7,p[3])*1.7)continue;
      const f=smooth(.88,1.43,basin(i,p,x,z));h=.20+(h-.20)*f;
    }
    return h;
  }
  const bounds={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity};
  for (const i of islands) for(let k=0;k<128;k++) {
    const [x,z]=outline(i,k*tau/128,1.09);
    bounds.minX=Math.min(bounds.minX,x); bounds.maxX=Math.max(bounds.maxX,x);
    bounds.minZ=Math.min(bounds.minZ,z); bounds.maxZ=Math.max(bounds.maxZ,z);
  }
  const world = (i,pt) => [i.x+pt[0],i.z+pt[1]];
  // Shore sockets and lateral bends define the actual walkable decks.
  const routes = [
    ["port","reed","苇灯栈道","timber",5.6,-8,172,3],
    ["reed","salt","晒盐浅堤","shoal",7.2,-29,141,-4],
    ["salt","sail","风口石梯","stone",6.2,-73,104,5],
    ["sail","tide","牵索桥","rope",4.8,153,-23,5],
    ["reed","tide","回潮曲栈","timber",5.2,-107,87,-7],
    ["port","wood","运木古道","shoal",6.5,-107,88,-4],
    ["wood","bell","矿脊栈轨","rail",5.4,-140,39,5],
    ["wood","tide","苔石漫滩","shoal",7.0,4,163,-3],
    ["bell","kiln","旧窑拱渠","stone",6.3,-21,159,-4],
    ["tide","kiln","玄武岩脊","shoal",6.4,-132,44,6],
    ["kiln","star","双印潮闸","gate",7.0,-29,154,-5]
  ];
  function makeDeck(from,to,name,style,width,points,startY,endY){
    const a=points[0],b=points.at(-1);
    const segments=[];let distance=0;
    for(let k=1;k<points.length;k++){
      const [x,z]=points[k-1], vx=points[k][0]-x,vz=points[k][1]-z,len=Math.hypot(vx,vz);
      segments.push({x,z,vx,vz,len,start:distance}); distance+=len;
    }
    return {from,to,name,style,width,a,b,points,segments,length:distance,gate:style==="gate",
      lowX:Math.min(...points.map(p=>p[0]))-width,highX:Math.max(...points.map(p=>p[0]))+width,
      lowZ:Math.min(...points.map(p=>p[1]))-width,highZ:Math.max(...points.map(p=>p[1]))+width,
      startY,endY};
  }
  const bridges = routes.map(([from,to,name,style,width,angleA,angleB,bend])=>{
    const src=byId.get(from), dest=byId.get(to);
    const a=outline(src,angleA*Math.PI/180,.82), b=outline(dest,angleB*Math.PI/180,.82);
    const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz), points=[];
    for (let j=0;j<=10;j++) {
      const t=j/10, offset=Math.sin(Math.PI*t)*bend;
      points.push([a[0]+dx*t-dz/length*offset, a[1]+dz*t+dx/length*offset]);
    }
    return makeDeck(from,to,name,style,width,points,height(src,...a),height(dest,...b));
  });
  const piers=[["port","长明渡埠头",1.18,3.7],["reed","芦花埠",.70,3.1],["tide","潮仪下埠",.75,3.0]].map(([id,name,angle,width])=>{
    const island=byId.get(id),a=outline(island,angle,.86),b=outline(island,angle,1.22);
    const tip=[b[0]+6.8,b[1]+2.3];
    return makeDeck(id,id,name,"pier",width,[a,b,tip],height(island,...a),.52);
  });
  const decks=[...bridges,...piers];
  function deckHeight(b,t) {
    const rise=b.style==="stone"||b.gate?1.45:b.style==="rope"?-.65:b.style==="pier"?0:.22;
    return b.startY*(1-t)+b.endY*t+.14+rise*Math.sin(Math.PI*t);
  }
  function crossing(b,t) {
    const d=Math.max(0,Math.min(1,t))*b.length;
    const s=b.segments.find(v=>d<=v.start+v.len)||b.segments.at(-1);
    const k=(d-s.start)/s.len;
    return {x:s.x+s.vx*k,z:s.z+s.vz*k,y:deckHeight(b,t),dx:s.vx/s.len,dz:s.vz/s.len};
  }
  function widthAt(b,t) {
    return b.style==="shoal" ? b.width*(1+.76*Math.sin(Math.PI*t)**4) : b.width;
  }
  function deck(x,z) {
    for(const b of decks) {
      if(x<b.lowX||x>b.highX||z<b.lowZ||z>b.highZ)continue;
      let best=Infinity, found=null;
      for(const s of b.segments) {
        const k=Math.max(0,Math.min(1,((x-s.x)*s.vx+(z-s.z)*s.vz)/(s.len*s.len)));
        const d=(x-s.x-k*s.vx)**2+(z-s.z-k*s.vz)**2;
        const t=(s.start+k*s.len)/b.length;
        if(d<best && d<(widthAt(b,t)*.5-.12)**2){best=d;found={b,t};}
      }
      if(found)return found;
    }
  }
  function floor(x,z) {const d=deck(x,z);if(d)return deckHeight(d.b,d.t);const i=land(x,z);return i?height(i,x,z):.38;}
  const obstacles=[], cells=new Map();
  const cellKey=(x,z)=>Math.floor(x/12)+","+Math.floor(z/12);
  function clearObstacles(){obstacles.length=0;cells.clear();}
  function addObstacle(x,z,r) {
    const obstacle=[x,z,r];obstacles.push(obstacle);
    for(let cx=Math.floor((x-r)/12);cx<=Math.floor((x+r)/12);cx++)for(let cz=Math.floor((z-r)/12);cz<=Math.floor((z+r)/12);cz++){
      const key=cx+","+cz;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(obstacle);
    }
  }
  function walkable(x,z,open=true) {
    const d=deck(x,z);
    if(d?.b.gate&&!open&&Math.abs(d.t-.5)*d.b.length<1.6)return false;
    if(!d){
      const i=land(x,z);
      if(!i || (pools[i.id]||[]).some(p=>basin(i,p,x,z)<1.02))return false;
    }
    return !(cells.get(cellKey(x,z))||[]).some(o=>(x-o[0])**2+(z-o[1])**2<o[2]**2);
  }
  function district(x,z) {
    const island=land(x,z);if(island)return island;
    const d=deck(x,z);return d?byId.get(d.t<.5?d.b.from:d.b.to):islands[0];
  }
  function paths(i) {
    const roads=i.trails.map(line=>line.map(p=>world(i,p==="camp"?i.camp:p)));
    const nodes=roads.flat();
    for(const b of decks.filter(b=>b.from===i.id||b.to===i.id)){
      const end=b.from===i.id?b.a:b.b;
      const near=nodes.reduce((a,v)=>Math.hypot(v[0]-end[0],v[1]-end[1])<Math.hypot(a[0]-end[0],a[1]-end[1])?v:a);
      roads.push([near,[(near[0]+end[0])/2+1.6,(near[1]+end[1])/2-.7],end]);
    }
    return roads;
  }
  // Trace the atlas route over the same trail junctions that are drawn on the ground.
  function approach(i,end) {
    const graph=new Map(),key=p=>p.join(",");
    for(const line of paths(i))for(let j=0;j<line.length;j++){
      const p=line[j],id=key(p);
      if(!graph.has(id))graph.set(id,{p,edges:[],distance:Infinity,previous:null});
      if(j){const a=graph.get(key(line[j-1])),b=graph.get(id);a.edges.push(b);b.edges.push(a);}
    }
    const start=graph.get(key(warps[i.id])),goal=graph.get(key(end)),visit=new Set(graph.values());
    start.distance=0;
    while(visit.size){
      let node=null;
      for(const v of visit)if(!node||v.distance<node.distance)node=v;
      if(node===goal||!Number.isFinite(node.distance))break;
      visit.delete(node);
      for(const v of node.edges){
        const d=node.distance+Math.hypot(v.p[0]-node.p[0],v.p[1]-node.p[1]);
        if(d<v.distance){v.distance=d;v.previous=node;}
      }
    }
    const result=[];
    for(let node=goal;node;node=node.previous)result.push(node.p);
    return result.reverse();
  }
  const resources = {
    salt:   { name: "绯盐核",   stat: "攻击增幅",     color: "#ffad80" },
    bronze: { name: "古钟髓",   stat: "破甲与削韧",   color: "#e9c37c" },
    pearl:  { name: "潮纹珠",   stat: "暴击与超暴",   color: "#86cbdc" },
    silk:   { name: "疾风羽",   stat: "攻速与产珠",   color: "#8ccead" },
    ember:  { name: "逆星星火", stat: "击溃与超暴伤", color: "#c8ade7" },
    bud:    { name: "灵鹿角",   stat: "生命与护盾",   color: "#b2ce8e" }
  };

  const species = {
    dockCrab:{ name: "精英·钟壳巨蟹", home: "port", kind: "bellcrab", loot: "salt",   amount: 2, hp: 2400,  poise: 80,  pattern: "slam",      element: "ice",  impact: "pierce", power: 18, size: 1.55, respawn: 6.0 },
    deer:    { name: "苔角鹿",       home: "wood", kind: "stag",     loot: "bud",    amount: 1, hp: 580,   poise: 26,  pattern: "charge",    element: "fire", impact: "slash",  power: 12, size: 1.05, respawn: 3.5 },
    crab:    { name: "绯盐蟹",       home: "salt", kind: "crab",     loot: "salt",   amount: 1, hp: 650,   poise: 28,  pattern: "slam",      element: "ice",  impact: "blunt",  power: 14, size: 1.05, respawn: 3.5 },
    snail:   { name: "潮纹螺",       home: "tide", kind: "snail",    loot: "pearl",  amount: 1, hp: 820,   poise: 34,  pattern: "ring",      element: "wind", impact: "pierce", power: 15, size: 1.1,  respawn: 3.8 },
    shell:   { name: "铜甲战兽",     home: "bell", kind: "brute",    loot: "bronze", amount: 1, hp: 1350,  poise: 46,  pattern: "slam",      element: "ice",  impact: "pierce", power: 18, size: 1.05, respawn: 4.2 },
    ray:     { name: "帆翼风鳐",     home: "sail", kind: "ray",      loot: "silk",   amount: 1, hp: 1280,  poise: 44,  pattern: "fan",       element: "fire", impact: "slash",  power: 17, size: 1.1,  respawn: 4.2 },
    keeper:  { name: "V血·守钟巨像", home: "bell", kind: "brute",    loot: "bronze", amount: 4, seal: "bell", unlockSkill: 2, isBoss: true, hp: 14500, poise: 185, pattern: "boss_bell", element: "ice",  impact: "pierce", power: 28, size: 1.95, respawn: 8.5 },
    skipper: { name: "V血·白帆领航者",home: "sail", kind: "ray",     loot: "silk",   amount: 4, seal: "sail", unlockSkill: 3, isBoss: true, hp: 16500, poise: 195, pattern: "boss_sail", element: "fire", impact: "slash",  power: 28, size: 1.95, respawn: 8.5 },
    warden:  { name: "V血·守夜灯皇", home: "star", kind: "warden",   loot: "ember",  amount: 3, isBoss: true, hp: 46000, poise: 260, pattern: "boss_star", element: "wind", impact: "blunt",  power: 36, size: 2.25, respawn: 9.5 }
  };

  // The original 33 site IDs and harbor encounter are save keys.
  const placements = [
    ["deer",-14,11],["deer",-23,2],["deer",-18,-11],["deer",2,-17],["deer",16,-4],["deer",20,7],
    ["crab",-19,4],["crab",-14,-10],["crab",1,-13],["crab",18,-4],["crab",14,13],["crab",-5,16],
    ["snail",-14,8],["snail",16,6],["snail",-17,-6],["snail",15,-9],["snail",1,13],["snail",-4,-14],
    ["shell",18,4],["shell",12,-10],["shell",-20,4],["shell",-4,-14],["shell",-16,-8],["keeper",-10,-18],
    ["ray",-18,7],["ray",22,6],["ray",-11,-12],["ray",14,-10],["ray",-19,-3],["skipper",3,-22],
    ["shell",-16,2,"star"],["ray",16,5,"star"],["warden",0,-12]
  ];
  function siteAt(type,id,dx,dz,home=species[type].home){
    const island=byId.get(home);
    return {...species[type],id,type,home,x:island.x+dx,z:island.z+dz};
  }
  const sites=placements.map(([type,dx,dz,home],i)=>siteAt(type,type+"-"+i,dx,dz,home));
  const harborSite=siteAt("dockCrab","harbor-bellcrab",15,6);
  sites.unshift(harborSite);
  for(const [home,type,offsets] of [
    ["reed","snail",[[-16,3],[-6,-7],[8,-7],[16,4]]],["reed","crab",[[5,8],[-21,7]]],
    ["kiln","shell",[[-20,3],[-12,-10],[10,7],[16,-9]]],["kiln","ray",[[-2,-15],[20,0]]],
    ["wood","deer",[[-36,-5],[29,-2]]],["salt","crab",[[26,7],[-28,-2]]],
    ["port","crab",[[26,-9],[-19,-11]]],["star","snail",[[-24,-4],[18,-12]]]
  ])offsets.forEach(([dx,dz],k)=>sites.push(siteAt(type,home+"-"+type+"-camp-"+k,dx,dz,home)));
  const warps=Object.fromEntries(islands.map(i=>[i.id,world(i,i.camp)]));
  const spawn={x:warps.port[0],z:warps.port[1]};
  return {islands,byId,bridges,piers,bounds,resources,species,sites,harborSite,spawn,warps,obstacles,clearObstacles,addObstacle,
    radius,outline,norm,height,floor,land,deck,deckHeight,crossing,widthAt,walkable,district,paths,approach,pools,basin,quarry};
})();
