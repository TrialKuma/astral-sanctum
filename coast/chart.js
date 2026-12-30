"use strict";
function buildCoastChart(scenery){
  const tau = Math.PI * 2;
  // Shore radii run clockwise from east. Each district has its own headlands,
  // sheltered inlet, high ground and foot trail in local metre coordinates.
  const islands = [
    { id:"port", name:"长明渡", icon:"渡", x:-106,z:161,rx:105,rz:82, color:"#799863",rock:"#8e7660",
      shore:[1.02,1.08,.84,.98,.92,.99,.83,1.1,1.07,.92,1.08,.99,1.02,.91,.98,.93],
      hill:[-44,-23,4.7,22], camp:[8,52], trails:[
        [[-52,21],[-30,27],[-14,38],[-6,47],"camp",[21,47],[33,35],[47,22],[71,12]],
        [[-30,27],[-13,15],[7,18],[25,16],[47,22]],["camp",[7,35],[7,18],[8,3],[5,-9]],
        [[-52,21],[-62,5],[-49,-10],[-27,-4],[5,-9],[29,-6],[47,2],[71,12],[76,-14]],
        [[-49,-10],[-62,-26],[-45,-38],[-27,-47],[2,-50],[29,-47],[46,-31],[76,-14]],
        [[-27,-4],[-19,-23],[-27,-47]],[[5,-9],[-1,-25],[2,-50]],[[29,-6],[46,-31]]],
      text:"南码头伐木采晶，西湾学风刃，东湾学岩铠。击败北崖的鸣钟巨像，沿运木古道前往鹿角林。" },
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
      text:"风轮下是白帆领航者的营地。沿西崖牵索桥可回到听潮滩。夺取东岸印记后，前往雾炉隘。" },
    { id:"tide",name:"听潮滩",icon:"潮",x:43,z:16,rx:39,rz:36,color:"#6aa092",rock:"#668780",
      shore:[1.17,1.02,.77,.64,.80,1.05,1.18,1.13,.88,.77,.89,1.13,1.18,1.02,.79,.85],
      hill:[10,-12,3.6,17],camp:[1,3],trails:[[[-21,9],[-11,6],"camp",[12,2],[21,-6]],["camp",[-5,-6],[-12,-13],[-17,-16]],["camp",[-2,12],[1,19]]],
      text:"潮仪是两岸的会合点。东去白帆，西归鹿角林，沿西北的玄武岩脊抵达雾炉隘。" },
    { id:"wood",name:"鹿角林",icon:"林",x:-66,z:26,rx:52,rz:37,color:"#577e5c",rock:"#716c59",
      shore:[1.18,1.05,.83,.71,.86,1.04,1.12,1.19,1.08,.94,.81,.9,1.12,1.06,.95,1.02],
      hill:[-12,-10,4.7,21],camp:[7,8],trails:[[[-11,22],[-4,13],"camp",[19,3],[30,2]],[[-4,13],[-19,13],[-28,2],[-23,-10],[-20,-15]],[[-23,-10],[-9,-15],[3,-14],[14,-6],[19,3]]],
      text:"西林刷击溃力强化，东林刷产珠率和攻速。击败守林巨像后，沿矿脊栈轨前往沉钟采场。" },
    { id:"bell",name:"沉钟采场",icon:"钟",x:-134,z:-43,rx:46,rz:38,color:"#aa8563",rock:"#795f56",
      shore:[1.08,1.12,.99,.88,.83,.91,1.10,1.18,1.12,1.05,.94,.83,.85,1.07,1.14,1.09],
      hill:[-12,-11,6.3,18],camp:[9,6],trails:[[[23,15],"camp",[10,-4],[9,-12],[19,-15]],["camp",[-2,14],[-14,16],[-25,10],[-28,2],[-24,-8],[-14,-16],[-5,-18],[9,-12]]],
      text:"矿架以西是守钟巨像的铸钟场。击败巨像开启第四卡槽并习得天火群星坠。东侧拱渠通往旧窑。" },
    { id:"kiln",name:"雾炉隘",icon:"炉",x:-37,z:-77,rx:43,rz:33,color:"#9a815c",rock:"#685e67",
      shore:[1.16,1.08,.89,.74,.78,.92,1.07,1.16,1.17,1.01,.76,.65,.76,1.02,1.17,1.13],
      hill:[2,-13,4.9,17],camp:[2,6],trails:[[[-27,8],[-15,7],[-6,8],"camp",[12,5],[22,7]],["camp",[4,-2],[-2,-8],[3,-14],[15,-15],[24,-11]],[[-15,7],[-20,-2],[-17,-9]]],
      text:"铸窑和运矿渠在此汇合。带上东西两岸的印记，从东北的双印潮闸上逆星台。" },
    { id:"star",name:"逆星台",icon:"星",x:70,z:-139,rx:56,rz:39,color:"#8c86a6",rock:"#655d7d",
      shore:[1.18,1.06,.89,.81,.91,1.09,1.18,1.12,.97,.83,.77,.91,1.07,1.19,1.03,.99],
      hill:[0,-9,7.1,22],camp:[-15,8],trails:[[[-29,12],"camp",[-11,0],[-15,-9],[-9,-17],[2,-20],[12,-14],[12,-5],[5,0],[0,-4]],["camp",[-2,13],[12,12],[23,4],[22,-7],[12,-14]]],
      text:"沿观星石阶上至主环，讨伐守夜灯皇可提升群岛阶位。山脊小径可绕到守卫后方。" }
  ];
  const campaign=globalThis.Grande;
  campaign?.islands(islands);
  const atlas=globalThis.GrandeWorld;
  let uplands;
  islands.push(...(scenery?.islands||atlas?.islands()||[]));
  const byId = new Map(islands.map((island, index) => {
    island.seed = index * 7 + 3;
    island.label = [island.x, island.z + 3];
    return [island.id, island];
  }));
  function radius(i, a) {
    if(i.id==="guild"||i.survey)return 1;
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
    return islands.find(i=>i.survey?
      Math.abs(i.x-x)<i.rx&&Math.abs(i.z-z)<i.rz&&(i.survey===true||i.survey.contains(x-i.x,z-i.z)):
      Math.abs(i.x-x)<i.rx*1.25&&Math.abs(i.z-z)<i.rz*1.25&&norm(i,x,z)<.993);
  }
  const pools={
    port:[[-32,10,10,4.8,-.24],[29,5,8.2,4.1,.04],[18,-26,7,9,.4],[-39,-21,8.5,4.8,-.1]],
    reed:[[-6,12.5,5.5,2.95,-.20],[10,-13,5.1,3.2,-.35]],
    tide:[[12,17,7.3,3.7,.25],[-3,-23,6.1,3.2,-.31]],
    salt:[[-17,12,4.5,2.1,-.12],[-17,18.1,4.1,2.1,-.12],[10,-3,3.8,1.9,-.12]]
  };
  if(campaign)pools.port=pools.port.map(([x,z,w,d,a])=>[...campaign.portPoint([x,z]),w*2,d*2,a]);
  function basin(i,p,x,z){
    const dx=x-i.x-p[0],dz=z-i.z-p[1],c=Math.cos(p[4]),s=Math.sin(p[4]);
    const a=(dx*c+dz*s)/p[2],b=(dz*c-dx*s)/p[3];
    return i.id==="salt" ? (a**6+b**6)**(1/6) : Math.hypot(a,b);
  }
  function smooth(a,b,x) {const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);}
  function quarry(x,z){const i=byId.get("bell");return Math.hypot((x-i.x+12)/16,(z-i.z-2)/10);}
  const saltBeds=[];
  // Local coordinates and heights follow the three stone trays in lib_saltpan.
  // Gameplay, the mesh sampler and the atlas all use the same surveyed plots.
  function saltSurface(x,z,ground){
    for(const p of saltBeds){
      const dx=x-p.x,dz=z-p.z;
      if(Math.abs(dx)>p.reach||Math.abs(dz)>p.reach)continue;
      const u=Math.abs(dx*p.c-dz*p.s)/p.scale,v=Math.abs(dx*p.s+dz*p.c)/p.scale;
      const edge=Math.max(u-3.02,v-1.665)*p.scale;
      if(edge>=.23)continue;
      const lane=Math.abs(u-2*Math.round(u/2));
      // A boot spans the narrow seams and rolls over the two wet rails.
      const water=1-smooth(.85,.97,lane),rail=1-smooth(.035,.135,Math.abs(v-1.38));
      const top=.12+.065*water*(1-smooth(1.47,1.55,v))+.105*rail*(1-smooth(.90,.96,lane));
      return ground+Math.max(0,p.sill+top*p.scale-ground)*(1-smooth(0,.23,edge));
    }
    return ground;
  }
  function height(i,x,z) {
    if(i.survey)return i.survey.height?.(x-i.x,z-i.z)??.38;
    if(i.id==="guild")return globalThis.GrandeCity?.height(x-i.x,z-i.z)??1.54;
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
    // The inland salt terraces sit on a steeper hillside. Grade only their
    // stone beds, blending out before the nearest road shoulder or landmark.
    if(i.id==="salt")for(const p of saltBeds){
      const X=x-p.x,Z=z-p.z;
      if(Math.abs(X)>p.reach+1||Math.abs(Z)>p.reach+1)continue;
      const d=Math.max(Math.abs(X*p.c-Z*p.s)-3.02*p.scale,Math.abs(X*p.s+Z*p.c)-1.665*p.scale);
      if(d<.55)h+=(p.sill+.045*p.scale-h)*(1-smooth(.04,.55,d));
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
    ["port","reed","苇灯栈道","timber",5.6,campaign?-36:-15,172,3],
    ["reed","salt","晒盐浅堤","shoal",7.2,-29,141,-4],
    ["salt","sail","风口石梯","stone",6.2,-73,104,5],
    ["sail","tide","牵索桥","rope",4.8,153,-23,5],
    ["reed","tide","回潮曲栈","timber",5.2,-107,87,-7],
    ["port","wood","运木古道","shoal",6.5,-68,88,-4],
    ["wood","bell","矿脊栈轨","rail",5.4,-140,39,5],
    ["wood","tide","苔石漫滩","shoal",7.0,4,163,-3],
    ["bell","kiln","旧窑拱渠","stone",6.3,-21,159,-4],
    ["tide","kiln","玄武岩脊","shoal",6.4,-132,44,6],
    ["kiln","star","双印潮闸","gate",7.0,-29,154,-5]
  ];
  if(campaign)routes.push(["port","guild","联合工会关道","stone",6.2,-136,25,2]);
  // Survey intervals, extra shore width, crest height and lateral bend in metres.
  // Leave the old gate and its approaches on a narrow bridge in every case.
  // Keep these records serialisable for the scenery worker.
  const banks={
    "port/guild":[[0,.425,25,1.05,4.2],[.57,1,31,1.35,-5.5]],
    "port/north-ebisdo":[[0,.155,13,.65,-1.7],[.213,.443,34,1.6,4.1],
      [.555,.827,29,2.1,-4.4],[.89,1,15,.72,1.1]],
    "guild/plorant":[[0,.416,18,.84,0],[.577,1,28,1.65,3.4]],
    "guild/lusgate":[[0,1,32,0,0]]
  };
  function crest([a,b],t){
    const h=Math.sin(Math.PI*(t-a)/(b-a));
    return h*h*(1.42-.42*h);
  }
  // Seeded island scatter uses the original approach lines. Otherwise a
  // single change in the rejection test reshuffles the entire island.
  const scatterPaths=new Map();
  function makeDeck(from,to,name,style,width,points,startY,endY,approach){
    const a=points[0],b=points.at(-1);
    const shore=banks[from+"/"+to];
    let pad=width;
    if(shore){
      scatterPaths.set(name,approach||points.slice());
      const dx=b[0]-a[0],dz=b[1]-a[1],span=Math.hypot(dx,dz);
      for(const bank of shore)pad=Math.max(pad,width*.5+bank[2]*.55);
      for(let j=1;j<points.length-1;j++){
        const t=j/(points.length-1),bank=shore.find(([lo,hi])=>t>lo&&t<hi);
        if(!bank)continue;
        const bend=bank[4]*crest(bank,t)/span;
        points[j]=[points[j][0]-dz*bend,points[j][1]+dx*bend];
      }
    }
    const segments=[];let distance=0;
    for(let k=1;k<points.length;k++){
      const [x,z]=points[k-1], vx=points[k][0]-x,vz=points[k][1]-z,len=Math.hypot(vx,vz);
      segments.push({x,z,vx,vz,len,start:distance}); distance+=len;
    }
    // Each pair of adjacent strips shares one cross section at the joint.
    if(shore)for(let j=0;j<segments.length;j++){
      const s=segments[j],a=segments[j-1]||s,b=segments[j+1]||s;
      s.ax=a.vx/a.len+s.vx/s.len;s.az=a.vz/a.len+s.vz/s.len;
      s.bx=b.vx/b.len+s.vx/s.len;s.bz=b.vz/b.len+s.vz/s.len;
    }
    return {from,to,name,style,width,a,b,points,segments,length:distance,gate:style==="gate",
      lowX:Math.min(...points.map(p=>p[0]))-pad,highX:Math.max(...points.map(p=>p[0]))+pad,
      lowZ:Math.min(...points.map(p=>p[1]))-pad,highZ:Math.max(...points.map(p=>p[1]))+pad,
      banks:shore,
      startY,endY};
  }
  const bridges = routes.map(([from,to,name,style,width,angleA,angleB,bend])=>{
    const src=byId.get(from), dest=byId.get(to);
    const a=outline(src,angleA*Math.PI/180,.82), b=outline(dest,angleB*Math.PI/180,.82);
    const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
    const sample=n=>Array.from({length:n+1},(_,j)=>{
      const t=j/n, offset=Math.sin(Math.PI*t)*bend;
      return [a[0]+dx*t-dz/length*offset, a[1]+dz*t+dx/length*offset];
    });
    const approach=sample(10),points=banks[from+"/"+to]?sample(Math.ceil(length/4)):approach;
    return makeDeck(from,to,name,style,width,points,height(src,...a),height(dest,...b),approach);
  });
  bridges.push(...(scenery?.bridges||atlas?.connect(byId,makeDeck,height)||[]));
  const piers=[["port","长明渡埠头",1.46,3.7],["reed","芦花埠",.70,3.1],["tide","潮仪下埠",.75,3.0]].map(([id,name,angle,width])=>{
    const island=byId.get(id),a=outline(island,angle,.86),b=outline(island,angle,1.22);
    const tip=[b[0]+6.8,b[1]+2.3];
    return makeDeck(id,id,name,"pier",width,[a,b,tip],height(island,...a),.52);
  });
  const decks=[...bridges,...piers];
  // The stations of the pass are spaced by northing. Distances along
  // the bends vary, so use the actual chainage for width and altitude.
  function sectionAt(b,t,values){
    const d=Math.max(0,Math.min(1,t))*b.length;
    let lo=0,hi=b.segments.length-1;
    while(lo<hi){
      const m=(lo+hi+1)>>1;
      if(b.segments[m].start<=d)lo=m;else hi=m-1;
    }
    const s=b.segments[lo];
    return values[lo]+(values[lo+1]-values[lo])*(d-s.start)/s.len;
  }
  function deckHeight(b,t) {
    if(b.pass)return sectionAt(b,t,b.levels);
    const bank=b.banks?.find(([lo,hi])=>t>lo&&t<hi);
    const ridge=bank?bank[3]*crest(bank,t):0;
    if(b.levels){
      const u=Math.max(0,Math.min(1,t))*(b.levels.length-1),j=Math.min(Math.floor(u),b.levels.length-2);
      let y=b.levels[j]+(b.levels[j+1]-b.levels[j])*(u-j)+ridge;
      // The road bed normally stands 15 cm above the field. Drop this
      // allowance as it enters the old street, leaving just a gravel skim.
      if(b.to==="plorant"){
        const remaining=(1-t)*b.length;
        if(remaining<8)y+=(b.endY+.008-b.levels.at(-1))*(1-smooth(0,8,remaining));
      }
      return y;
    }
    const rise=b.style==="stone"||b.gate?1.45:b.style==="rope"?-.65:b.style==="pier"?0:.22;
    return b.startY*(1-t)+b.endY*t+.14+rise*Math.sin(Math.PI*t)+ridge;
  }
  function crossing(b,t) {
    const d=Math.max(0,Math.min(1,t))*b.length;
    const s=b.segments.find(v=>d<=v.start+v.len)||b.segments.at(-1),k=(d-s.start)/s.len;
    let dx=s.vx/s.len,dz=s.vz/s.len;
    if(b.banks){
      dx=s.ax+(s.bx-s.ax)*k;dz=s.az+(s.bz-s.az)*k;
      const len=Math.hypot(dx,dz);dx/=len;dz/=len;
    }
    return {x:s.x+s.vx*k,z:s.z+s.vz*k,y:deckHeight(b,t),dx,dz};
  }
  function widthAt(b,t) {
    if(b.pass)return b.width+(sectionAt(b,t,b.widths)-b.width)*smooth(5,23,Math.abs(t-.5)*b.length);
    const bank=b.banks?.find(([lo,hi])=>t>lo&&t<hi);
    if(bank){
      const d=t*b.length;
      return b.width+bank[2]*crest(bank,t)*(.956+.09*Math.sin(.193*d)+.048*Math.cos(.357*d));
    }
    return b.style==="shoal" ? b.width*(1+.76*Math.sin(Math.PI*t)**4) : b.width;
  }
  // Invert the same swept cross sections as the rendered terrain. A nearest
  // centreline segment alone misclassifies the outside of a wide bend.
  function bankProjection(b,x,z){
    for(const s of b.segments){
      const u=x-s.x,v=z-s.z,back=(u-s.vx)*s.bx+(v-s.vz)*s.bz;
      if(back>0)continue;
      const front=u*s.ax+v*s.az,k=front>0?front/(front-back):0;
      return {b,t:(s.start+k*s.len)/b.length,d:Math.hypot(u-s.vx*k,v-s.vz*k)};
    }
    return {b,t:1,d:Math.hypot(x-b.b[0],z-b.b[1])};
  }
  function surveyEdge(b,t,x,z,lip,h){
    const u=(1-t)*b.length;
    if(!b.tips||u>=b.tips.length-1)return h;
    const p=crossing(b,t),side=(z-p.z)*p.dx-(x-p.x)*p.dz>0?1:0,k=Math.floor(u);
    const edge=b.tips[k][side]+(b.tips[k+1][side]-b.tips[k][side])*(u-k);
    return h+(edge+.025-h)*lip*(1-smooth(16,26,u));
  }
  function bankHeight(b,t,x,z,d){
    const y=deckHeight(b,t);
    if(b.pass&&z<323){
      const base=height(byId.get(b.from),x,z);
      if(z<=307)return base;
      const p=crossing(b,t),field=height(byId.get(b.from),p.x,p.z);
      const tilt=(base-field)*(1-smooth(307,323,z));
      return base+(y+tilt-base)*(1-smooth(1.9,widthAt(b,t)*.5-.12,d));
    }
    if(b.to==="plorant"&&(1-t)*b.length<4){
      // The last few steps inherit the surveyed crossfall, including
      // the central lane. The baked tips are available in the worker too.
      const k=smooth(0,4,(1-t)*b.length),width=widthAt(b,t)*.5;
      const lip=k*smooth(1.9,width-.12,d)+(1-k)*Math.min(1,d/width);
      return surveyEdge(b,t,x,z,lip,y);
    }
    if(d<1.9)return y;
    const i=byId.get(t<.5?b.from:b.to);
    // Feather the walkable shoulders into the existing hillside. Surveyed
    // neighbour meshes are streamed separately and meet only the road tips.
    const width=widthAt(b,t);
    if(b.pass){
      const lip=smooth(1.9,width*.5-.12,d);
      const fell=smooth(313,377,z)*(1-smooth(471,513,z));
      const rock=.7+.56*Math.sin(.112*x+.083*z)+.48*Math.cos(.15*z-.183*x);
      const surface=y+rock*fell*smooth(2.2,8,d);
      const bank=byId.get(b.from);
      const field=lip*(1-smooth(.993,1.025,norm(bank,x,z)));
      return field?surface+(height(bank,x,z)+.022-surface)*field:surveyEdge(b,t,x,z,lip,surface);
    }
    const lip=smooth(1.9,width*.5-.12,d);
    const arch=b.to==="plorant"&&t>.28?smooth(0,1.3,width-b.width):1;
    const edge=i.survey?0:arch*lip*(1-smooth(.99,1.044,norm(i,x,z)));
    const swell=smooth(2.2,8,d)*smooth(1,6,width-b.width);
    const rise=swell*(.34+.37*Math.sin(.32*x+.21*z)+.24*Math.cos(.27*z-.24*x));
    const ground=y+rise;
    if(i.survey)return surveyEdge(b,t,x,z,lip,ground);
    return edge?ground+(height(i,x,z)+.035-ground)*edge:ground;
  }
  // Streamed neighbours are not loaded in the scenery worker. Bake both
  // edges of the short apron into the serialisable survey before dispatch.
  if(!scenery)for(const b of bridges){
    const i=byId.get(b.to);
    if(!i.survey||!b.banks)continue;
    b.tips=Array.from({length:27},(_,j)=>{
      const t=1-j/b.length,p=crossing(b,t),w=widthAt(b,t)*.5;
      // The new entrance is baked 45 mm below its design profile. Use the
      // profile here so booting at the port never inflates the city survey.
      return [-w,w].map(d=>{
        const z=p.z+p.dx*d;
        return b.pass?atlas.passAt(z).y-.045:height(i,p.x-p.dz*d,z);
      });
    });
  }
  function deck(x,z) {
    for(const b of decks) {
      if(x<b.lowX||x>b.highX||z<b.lowZ||z>b.highZ)continue;
      if(b.banks){
        const hit=bankProjection(b,x,z);
        // Older saves used the coarser bridge chords. Their outermost
        // steps can differ by 3 cm on the new curve. Keep those positions
        // on the rendered deck without opening a path outside the rails.
        if(hit.d<widthAt(b,hit.t)*.5-(b.pass?.12:.075)){
          // Keep the unrendered half-disc past a landing on its native
          // terrain. Otherwise a saved position can float over the slope.
          if(hit.t===0||hit.t===1){
            const p=crossing(b,hit.t);
            if(((x-p.x)*p.dx+(z-p.z)*p.dz)*(hit.t?1:-1)>.0001&&(b.pass||land(x,z)))continue;
          }
          return hit;
        }
        continue;
      }
      let best=Infinity,found=null;
      for(const s of b.segments) {
        const k=Math.max(0,Math.min(1,((x-s.x)*s.vx+(z-s.z)*s.vz)/(s.len*s.len)));
        const d=(x-s.x-k*s.vx)**2+(z-s.z-k*s.vz)**2;
        const t=(s.start+k*s.len)/b.length;
        if(d<best && d<(widthAt(b,t)*.5-.12)**2){best=d;found={b,t};}
      }
      if(found)return found;
    }
  }
  const viaduct=bridges.find(b=>b.from==="guild"&&b.to==="plorant");
  // The stone span must stay level across its width. Ramp the surrounding
  // earth up to the outer rail where it still overlaps the guild hillside.
  function westLanding(x,z,ground,hit){
    if(!viaduct||x<viaduct.lowX||x>viaduct.a[0]-35||z<viaduct.lowZ||z>viaduct.highZ)return ground;
    const {t,d}=hit||bankProjection(viaduct,x,z);
    const width=widthAt(viaduct,t);
    const landward=(1-smooth(0,1.3,width-viaduct.width))*(1-smooth(.44,.49,t));
    const rim=1-smooth(-.075,4.65,d-width*.5);
    return ground+(deckHeight(viaduct,t)-ground)*landward*rim;
  }
  function floor(x,z) {
    const d=deck(x,z);
    if(d)return d.b.banks?bankHeight(d.b,d.t,x,z,d.d):deckHeight(d.b,d.t);
    const i=land(x,z);
    if(!i)return uplands?.probe(x,z)?.y??.38;
    const h=height(i,x,z);
    return i.id==="guild"?westLanding(x,z,h):i.id==="port"||i.id==="salt"?saltSurface(x,z,h):h;
  }
  const obstacles=[], cells=new Map();
  const cellKey=(x,z)=>Math.floor(x/12)+","+Math.floor(z/12);
  function clearObstacles(){obstacles.length=0;cells.clear();}
  function addObstacle(x,z,r,footprint) {
    const marker=[x,z,r];obstacles.push(marker);
    // The map uses the original round marker. A building's corners can
    // cross a cell boundary even when its central clearance does not.
    const obstacle=footprint?[x,z,r,footprint]:marker;
    const reach=footprint?Math.max(r,Math.hypot(footprint.w,footprint.d+(footprint.front||0))+footprint.pad):r;
    for(let cx=Math.floor((x-reach)/12);cx<=Math.floor((x+reach)/12);cx++)for(let cz=Math.floor((z-reach)/12);cz<=Math.floor((z+reach)/12);cz++){
      const key=cx+","+cz;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(obstacle);
    }
  }
  function hitsWall(b,dx,dz,pad=b.pad) {
    const u=Math.max(0,Math.abs(dx*b.c-dz*b.s)-b.w);
    const z=dx*b.s+dz*b.c,v=Math.max(0,-z-b.d,z-b.d-(b.front||0));
    return u*u+v*v<pad*pad;
  }
  // A diagonal facade can block both world axes. Project the requested step
  // onto the tangent at the nearest point of the wall or its rounded corner.
  function slideWall(x,z,dx,dz) {
    for(const [cx,cz,,b] of cells.get(cellKey(x+dx,z+dz))||[]){
      const X=x-cx,Z=z-cz;
      if(!b||!hitsWall(b,X+dx,Z+dz))continue;
      const u=X*b.c-Z*b.s,v=X*b.s+Z*b.c;
      const du=u-Math.max(-b.w,Math.min(b.w,u)),dv=v-Math.max(-b.d,Math.min(b.d+(b.front||0),v));
      const tx=dv*b.c-du*b.s,tz=-dv*b.s-du*b.c;
      const length2=tx*tx+tz*tz;
      if(!length2)return;
      const scale=(dx*tx+dz*tz)/length2;
      return {x:x+tx*scale,z:z+tz*scale};
    }
  }
  function walkable(x,z,open=true) {
    const d=deck(x,z);
    if(d?.b.gate&&!open&&Math.abs(d.t-.5)*d.b.length<1.6)return false;
    if(!d){
      const i=land(x,z);
      if(i?.survey)return !i.survey.blocked?.(x-i.x,z-i.z)&&!i.survey.academyGate?.(x,z);
      if(!i?!uplands?.probe(x,z):i.id==="guild"&&globalThis.GrandeCity?.blocked(x-i.x,z-i.z) || (pools[i.id]||[]).some(p=>basin(i,p,x,z)<1.02))return false;
    }
    return !(cells.get(cellKey(x,z))||[]).some(o=>{
      const dx=x-o[0],dz=z-o[1],b=o[3];
      return dx*dx+dz*dz<o[2]**2||!!b&&hitsWall(b,dx,dz);
    });
  }
  function district(x,z) {
    const reach=chart.reaches?.at(x,z);
    if(reach)return reach.home;
    const island=land(x,z);if(island)return island;
    const d=deck(x,z)||uplands?.probe(x,z);return d?byId.get(d.t<.5?d.b.from:d.b.to):islands[0];
  }
  function paths(i) {
    const roads=i.trails.map(line=>line.map(p=>world(i,p==="camp"?i.camp:p)));
    const nodes=roads.flat();
    for(const b of decks.filter(b=>b.from===i.id||b.to===i.id)){
      const end=b.from===i.id?b.a:b.b;
      const near=nodes.reduce((a,v)=>Math.hypot(v[0]-end[0],v[1]-end[1])<Math.hypot(a[0]-end[0],a[1]-end[1])?v:a);
      if(near[0]===end[0]&&near[1]===end[1])continue;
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
    salt:   { name: "绯盐核",   stat: "攻击力",     color: "#ffad80" },
    bronze: { name: "古钟髓",   stat: "击溃力强化",   color: "#e9c37c" },
    pearl:  { name: "潮纹珠",   stat: "暴击率与暴击增伤",   color: "#86cbdc" },
    silk:   { name: "疾风羽",   stat: "移速与攻速",   color: "#8ccead" },
    ember:  { name: "逆星星火", stat: "超暴击率与超暴击增伤", color: "#c8ade7" },
    gale:   { name: "风鸣叶", stat: "攻速与产珠", color: "#87e9ca" },
    fault:  { name: "裂纹晶", stat: "弱点增伤", color: "#ff9db2" },
    echo:   { name: "断钟片", stat: "击溃增伤", color: "#ffdc77" },
    dew:    { name: "凝露晶",   stat: "生命回复",   color: "#82f1dd" },
    bud:    { name: "灵鹿角",   stat: "最大生命",   color: "#b2ce8e" }
  };

  const species = {
    dockCrab:{ name: "精英·钟壳巨蟹", home: "port", kind: "bellcrab", loot: "salt",   amount: 2, hp: 2400,  poise: 80,  pattern: "slam",      element: "ice",  impact: "pierce", power: 18, size: 1.55, respawn: 6.0 },
    deer:    { name: "苔角鹿",       home: "wood", kind: "stag",     loot: "bud",    amount: 1, hp: 580,   poise: 26,  pattern: "charge",    element: "fire", impact: "slash",  power: 12, size: 1.05, respawn: 5.5 },
    crab:    { name: "绯盐蟹",       home: "salt", kind: "crab",     loot: "salt",   amount: 1, hp: 650,   poise: 28,  pattern: "slam",      element: "ice",  impact: "blunt",  power: 14, size: 1.05, respawn: 5.5 },
    snail:   { name: "潮纹螺",       home: "tide", kind: "snail",    loot: "pearl",  amount: 1, hp: 820,   poise: 34,  pattern: "ring",      element: "wind", impact: "pierce", power: 15, size: 1.1,  respawn: 5.8 },
    shell:   { name: "铜甲战兽",     home: "bell", kind: "brute",    loot: "bronze", amount: 1, hp: 1350,  poise: 46,  pattern: "slam",      element: "ice",  impact: "pierce", power: 18, size: 1.05, respawn: 4.2 },
    ray:     { name: "帆翼风鳐",     home: "sail", kind: "ray",      loot: "silk",   amount: 1, hp: 1280,  poise: 44,  pattern: "fan",       element: "fire", impact: "slash",  power: 17, size: 1.1,  respawn: 4.2 },
    keeper:  { name: "V血·守钟巨像", home: "bell", kind: "brute",    loot: "bronze", amount: 4, seal: "bell", unlockSkill: 7, isBoss: true, hp: 14500, poise: 185, pattern: "boss_bell", element: "ice",  impact: "pierce", power: 28, size: 1.95, respawn: 18 },
    skipper: { name: "V血·白帆领航者",home: "sail", kind: "ray",     loot: "silk",   amount: 4, seal: "sail", isBoss: true, hp: 16500, poise: 195, pattern: "boss_sail", element: "fire", impact: "slash",  power: 28, size: 1.95, respawn: 18 },
    warden:  { name: "V血·守夜灯皇", home: "star", kind: "warden",   loot: "ember",  amount: 3, isBoss: true, hp: 46000, poise: 260, pattern: "boss_star", element: "wind", impact: "blunt",  power: 36, size: 2.25, respawn: 20 }
  };

  // Keep the original site IDs for the atlas, the bestiary and GM.
  const placements = [
    ["deer",-14,11],["deer",-23,2],["deer",-18,-11],["deer",2,-17],["deer",16,-4],["deer",20,7],
    ["crab",-19,4],["crab",-14,-10],["crab",1,-13],["crab",18,-4],["crab",14,13],["crab",-5,16],
    ["snail",-14,8],["snail",16,6],["snail",-17,-6],["snail",15,-9],["snail",1,15],["snail",-4,-14],
    ["shell",18,4],["shell",12,-10],["shell",-20,4],["shell",-4,-14],["shell",-16,-8],["keeper",-10,-18],
    ["ray",-18,7],["ray",22,6],["ray",-11,-12],["ray",14,-10],["ray",-19,-3],["skipper",3,-22],
    ["shell",-16,-4,"star"],["ray",16,5,"star"],["warden",0,-12]
  ];
  function siteAt(type,id,dx,dz,home=species[type].home){
    const island=byId.get(home);
    return {...species[type],id,type,home,x:island.x+dx,z:island.z+dz};
  }
  const monsterDefense=.5;
  const zones={port:1,wood:2,bell:3,reed:4,salt:4,tide:4,sail:4,kiln:5,star:5};
  if(campaign)zones.guild=1;
  const gates=[campaign?.gate||"chime","grove-gate","keeper-23","skipper-29"];
  let sites=placements.map(([type,dx,dz,home],i)=>siteAt(type,type+"-"+i,dx,dz,home));
  const harborSite={...siteAt("dockCrab","harbor-bellcrab",5,-9),name:"浅滩巨蟹",role:"shoal",
    hp:360,amount:4,power:11,size:1.68,respawn:16};
  sites.unshift(harborSite);
  for(const [home,type,offsets] of [
    ["reed","snail",[[-16,3],[-6,-7],[8,-7],[16,4]]],["reed","crab",[[5,8],[-21,7]]],
    ["kiln","shell",[[-20,3],[-12,-10],[10,7],[16,-9]]],["kiln","ray",[[-2,-15],[20,0]]],
    ["wood","deer",[[-36,-5],[29,-2]]],["salt","crab",[[26,7],[-28,-2]]],
    ["star","snail",[[-24,-4],[18,-12]]]
  ])offsets.forEach(([dx,dz],k)=>sites.push(siteAt(type,home+"-"+type+"-camp-"+k,dx,dz,home)));
  function place(id,type,x,z,role,overrides={},home="port"){
    const base=siteAt(type,id,x,z,home);
    sites.push({...base,role,respawn:role==="supply"||role==="dock"?6:16,size:base.size*1.22,...overrides});
  }

  // First landing. The fork is visible from camp. Neither the animals nor the
  // harvesting nodes will engage an idle player at the warp.
  place("dock-stag","deer",1.8,41.6,"dock",{name:"苔角幼鹿",hp:70,power:5,amount:2,size:1.06});
  place("dock-salt","crab",14.2,42.5,"dock",{hp:90,power:7,amount:2,size:1.16});
  place("west-pack","ray",-30,27,"reef",{name:"西湾领风鳐",size:1.51,hp:225,power:8,amount:3,loot:"salt",unlockSkill:2});
  place("east-pack","crab",47,22,"reef",{name:"东湾赤钳蟹",size:1.57,hp:245,power:9,amount:4,loot:"bud",unlockSkill:3});
  place("sand-pack","deer",7,17,"reef",{name:"沙洲角王",element:"none",size:1.46,hp:215,power:9,amount:4});
  place("chime","keeper",6,-51,"tower",{name:"鸣钟巨像",seal:null,unlockSkill:1,weapon:"spear",
    hp:680,power:12,size:1.88,loot:"salt",amount:5,respawn:20});
  place("north-snail","snail",0,-29,"supply",{name:"棘潮螺",hp:220,power:8,loot:"salt",amount:3});
  place("east-snail","snail",29,-6,"supply",{name:"潮音螺",hp:155,power:6,loot:"dew",amount:1});
  for(let j=0;j<3;j++)place("west-line-"+j,"crab",-19+j*3.4,19.7-j*2.25,"supply",{
    name:"浅湾幼蟹",hp:55,power:4,size:.94,respawn:7,phase:1.8
  });

  // Progression lives in the site catalogue. Ordinary enemies and nodes only
  // give flat stats. Later specialised hunts are the sources of multipliers.
  for(const s of sites){
    const zone=zones[s.home];
    if(zone===2){
      Object.assign(s,{role:"supply",loot:s.x<byId.get("wood").x?"bronze":"gale",
        poise:88,hp:580,amount:1,power:12,respawn:6,impact:"pierce",element:"fire"});
    }else if(zone>=3){
      const boss=!!s.isBoss;
      const loot=zone===3?(s.id==="shell-18"||s.id==="shell-21"?"fault":"echo"):zone===4?"pearl":"ember";
      Object.assign(s,{loot,hp:[0,0,0,1120,1850,3200][zone]*(boss?5:1),
        power:(boss?8:0)+zone*5,poise:boss?340:150,respawn:boss?20:7,amount:boss?3:1});
    }
  }
  function grove(id,type,x,z,role,extra) {
    place(id,type,x,z,role,{hp:970,power:14,poise:145,amount:2,loot:x<0?"bronze":"gale",size:1.5,...extra},"wood");
  }
  grove("grove-west","crab",-30,11,"reef",{name:"寒溪赤钳",unlockSkill:4,element:"ice",impact:"pierce"});
  grove("grove-east","ray",25,-11,"reef",{name:"焰翼风鳐",unlockSkill:5,element:"wind",impact:"slash",weapon:"wand"});
  grove("grove-gate","keeper",-16,-23,"tower",{name:"守林巨像",seal:null,unlockSkill:6,
    hp:2380,poise:209,element:"ice",impact:"pierce",size:1.92,power:17,respawn:20});
  grove("grove-guard","shell",-3,16,"mine",{name:"青铜林卫",element:"none",hp:850,poise:128,respawn:14});
  for(const [j,x,z] of [[0,-24,6],[1,-21,8],[2,-19,5],[3,-23,3]])
    place("quarry-pack-"+j,"deer",x,z,"supply",{loot:"fault",hp:575,poise:84,power:10},"bell");
  Object.assign(sites.find(s=>s.id==="shell-20"),{name:"寒渊守卫",role:"mine",respawn:14,hp:1760});

  // Two safe choices in front of the pier, a chain along the central road,
  // and recovery pockets on both flanks outside the elites' aggro circles.
  const harvest=[
    [5.1,47.6,30,"salt",1],[11.4,48.1,50,"bud",1],[8,36.6,45,"salt",1],
    [3,31,80,"bud",2],[12.6,27.4,75,"salt",2],[-8,43,60,"salt",1],
    [-15,36.5,80,"dew",1],[-29,14.9,175,"salt",2],[-10,3,210,"bud",3],
    [23,43,60,"salt",1],[30,34,80,"dew",1],[35,22,115,"salt",2],
    [23,14,150,"bud",3],[3.8,5,125,"dew",1], [12,-18,185,"salt",3],
    [-9,-18,180,"bud",4],[7,-39,300,"salt",4]
  ];
  function plant(home,id,dx,dz,hp,loot,amount){
    const island=byId.get(home),kind=loot==="salt"?"tree":"crystal";
    sites.push({id,home,x:island.x+dx,z:island.z+dz,
      type:kind,kind,name:kind==="tree"?"金叶榉":loot==="dew"?"凝露晶簇":"碧潮晶簇",role:"harvest",
      resource:true,hp,amount,loot,power:0,poise:0,size:.94+Math.min(.34,hp/800),respawn:4+Math.min(4,Math.floor(hp/50))});
  }
  harvest.forEach((row,i)=>plant("port","harvest-"+i,...row));
  // A quiet patch by each onward landing, plus recoverable stats on the
  // approaches to the next gate. Each map has one node per combat encounter.
  const pockets={
    reed:[[-5,5],[27,-4],[-18,-9],[-29,2],[24,11],[1,-14]],
    salt:[[-8,-2],[6,4],[-26,13],[13,-18],[23,16],[30,-2],[-7,-18],[15,-27]],
    sail:[[-1,5],[-10,24],[-29,3],[0,-8],[-21,-18],[13,1]],
    tide:[[-4,-2],[-17,-19],[-26,9],[25,-3],[-7,24],[10,-1]],
    wood:[[1,5],[-11,25],[-7,-11],[-27,-8],[-22,15],[33,7],[8,-9],[13,14],[-36,4],[9,-24],[22,0],[38,-7]],
    bell:[[9,-1],[1,14],[20,15],[22,-15],[-14,19],[-27,-8],[-29,14],[5,-16],[-33,2],[34,13]],
    kiln:[[-5,5],[-27,11],[27,-11],[7,-4],[13,-18],[24,11]],
    star:[[-10,3],[-26,12],[-2,16],[4,3],[-13,-19]]
  };
  for(const [home,positions] of Object.entries(pockets)){
    const level=zones[home];
    positions.forEach(([x,z],i)=>{
      const loot=["salt","bud","dew","salt","bud"][i%5];
      const hp=[0,0,185,320,550,850][level]+i%3*level*15;
      const qty=loot==="dew"?1:loot==="bud"?level+2:level+1;
      plant(home,home+"-harvest-"+i,x,z,hp,loot,qty);
    });
  }
  if(campaign)Object.assign(resources,campaign.byReward);
  if(campaign?.region&&!atlas)return buildExpeditionChart(campaign.region,byId,resources,monsterDefense);
  campaign?.populate(sites,byId,place,plant);
  // Static art uses the survey, not the changing set of active encounters.
  const scenerySites=campaign?sites.map(({home,x,z})=>({home,x,z})):undefined;
  if(campaign){
    harborSite.sceneryAnchor={x:harborSite.x,z:harborSite.z};
    sites=campaign.addRoutes(sites,byId);
  }
  const {waypoints,forges}=campaign?.hubs(byId)||{waypoints:[],forges:[]};
  for(const site of sites){
    site.zone=zones[site.home];site.stage=site.zone;
    site.gate=gates.indexOf(site.id)+1;
    if(site.resource)continue;
    site.element??="none";
    site.defense??=monsterDefense;
    // One opening cast heats the first pair. Following through in melee
    // shatters their stance. Elites take a longer sustained attack.
    if(site.zone===1&&!campaign)site.poise=site.isBoss?106:site.role==="reef"?66:site.hp<110?32:46;
    if(site.zone>=3&&!site.isBoss){
      // Specialists are identified in the charts and over their individual
      // health bars. Common bodies continue to pay out flat attack or HP.
      const specialist=site.role==="mine"||site.id==="shell-18"||site.id==="shell-21"||
        (site.zone>=4&&["snail","ray"].includes(site.kind));
      if(specialist)site.specialist=true;
      else{
        site.loot=site.kind==="brute"||site.kind==="stag"?"bud":"salt";
        site.amount=site.zone+1;
      }
    }
    site.ranged??=!!site.isBoss||site.kind==="snail"||site.kind==="ray";
    site.reach??=site.ranged?(site.isBoss?12.5:9.6):site.kind==="brute"?3.6:3.35;
    site.special??=site.ranged?site.pattern:site.role==="dock"?null:
      (site.role!=="supply"||site.kind==="brute"||site.zone>1)?site.pattern:null;
  }
  campaign?.applyMonsters(sites);
  const npcs=[],events=[];
  for(const r of atlas?.regions.values()||[]){
    const chapter=buildExpeditionChart(r,byId,resources,monsterDefense);
    zones[r.id]=1;
    chapter.sites.forEach((site,j)=>{
      site.gate=gates.indexOf(site.id)+1;
      site.surveyIndex=j;
    });
    sites.push(...chapter.sites);npcs.push(...chapter.npcs);events.push(...chapter.events);
    waypoints.push(...chapter.waypoints);forges.push(...chapter.forges);
  }
  function clear(a,b){
    if(b.site?.wild||b.wild)return WildEncounters.clear(chart,atlas,a,b);
    const r=atlas?.at(a)||atlas?.at(b);
    return !r?.clear||r.clear(a.x-r.x,a.z-r.z,b.x-r.x,b.z-r.z);
  }
  const warps=Object.fromEntries(islands.map(i=>[i.id,world(i,i.camp)]));
  const [x,z]=warps[campaign?.home||"port"];
  const spawn={x,z};
  const spring={...spawn,radius:2.32};
  const worldEvents=campaign?.worldEvents?.(byId)||[];
  const chart={bySite:new Map(sites.map(s=>[s.id,s])),waypoints,forges,worldEvents,spring,monsterDefense,zones,gates,islands,byId,bridges,piers,bounds,resources,species,sites,scenerySites,harborSite,spawn,warps,obstacles,clearObstacles,addObstacle,
    radius,outline,norm,height,floor,land,deck,deckHeight,crossing,widthAt,bankProjection,bankHeight,westLanding,walkable,slideWall,district,paths,approach,pools,basin,quarry,clear,npcs,events};
  // A scenery worker gets the finished plan. It has no simulation to index.
  const homes=atlas&&globalThis.CoastHomes;
  chart.layout=scenery?.layout||planCoastLayout(chart,homes,hitsWall,scatterPaths);
  for(const id of ["port","salt"])for(const p of chart.layout[id]?.landmarks||[]){
    if(p.key==="saltpan")saltBeds.push({...p,c:Math.cos(p.yaw),s:Math.sin(p.yaw),reach:3.5*p.scale+.23});
  }
  chart.saltBeds=saltBeds;
  chart.saltSurface=saltSurface;
  // Clumps on the wide shoulders have real footprints. Plan them after
  // island scatter, so the new groves cannot move existing roads or homes.
  for(const b of bridges)if(b.banks){
    const r=coastRandom(263+b.name.charCodeAt(0));
    const verge=b.verge=[];
    const entrances=[b.from,b.to].map(id=>coastClearance(chart,byId.get(id)));
    for(const [lo,hi] of b.banks)for(const side of [-1,1]){
      const count=Math.ceil((hi-lo)*b.length/(b.pass?19:36));
      for(let j=0;j<count;j++){
        const anchor=lo+(hi-lo)*(b.pass?.11+.78*(j+r())/count:.24+.52*(j+r())/count);
        const trees=b.to!=="plorant"&&r()<.67;
        for(let k=0;k<3;k++){
          const t=anchor+(k-1)*(2.3+1.1*r())/b.length;
          const w=widthAt(b,t)*.5;
          if(w<(b.pass?7.8:9.2))continue;
          const p=crossing(b,t),d=w*(.66+.088*r());
          const x=p.x-side*p.dz*d,z=p.z+side*p.dx*d;
          if(b.pass&&z<355)continue;
          const plant=trees?k!==2:k===2&&r()<.45;
          const key=plant?(b.to==="north-ebisdo"||r()<.39?"pine":"grove"):"crag";
          const scale=key==="crag"?.53+r()*.42:.68+r()*.62;
          const radius=(key==="crag"?1.34:.46)*scale;
          if(entrances.some(roads=>roads.nearRoad(x,z,radius+2)))continue;
          if(verge.some(v=>Math.hypot(x-v.x,z-v.z)<radius+v.radius+.2))continue;
          verge.push({key,x,z,y:bankHeight(b,t,x,z,d),yaw:r()*tau,scale,radius,zone:null,detail:false});
        }
      }
    }
  }
  const field=scenery?.uplands||atlas&&globalThis.GrandeUplands;
  if(field)uplands=chart.uplands=makeUplands(chart,field,!scenery);
  // The outer shelf and the world chart use a common extent. A headland
  // may reach past the old survey and the shallow-water margin together.
  for(const {x,z,X,Z} of uplands?.coastBoxes||[]){
    bounds.minX=Math.min(bounds.minX,x);bounds.maxX=Math.max(bounds.maxX,X);
    bounds.minZ=Math.min(bounds.minZ,z);bounds.maxZ=Math.max(bounds.maxZ,Z);
  }
  // Keep the original random sequence on the banks, then clear low branches
  // over the new paths. The scenery worker and the collision grid agree.
  for(const b of bridges)if(b.verge){
    if(uplands)b.verge=b.verge.filter(p=>uplands.track(p.x,p.z)>p.radius+1.9);
    if(!scenery)for(const p of b.verge)addObstacle(p.x,p.z,p.radius);
  }
  if(uplands&&!scenery)globalThis.GrandeCity?.fitUplands?.(chart);
  if(atlas&&!scenery&&globalThis.GrandeReaches)chart.reaches=GrandeReaches.create(chart);
  if(homes&&!scenery)chart.homes=homes.create(chart);
  // Add optional hunts after all seeded scenery and chapter indices are final.
  if(atlas&&!scenery)globalThis.WildEncounters?.install(chart,campaign);
  return chart;
}

function coastRandom(seed){
  const {imul}=Math;
  const next=()=>{seed=(imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
  // Save the start of a deterministic patch for materialization later.
  next.reserve=count=>{
    const start=seed;
    for(let i=0;i<count;i++)next();
    return start;
  };
  next.seed=()=>seed;
  return next;
}

function coastSegmentDistance(x,z,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
}

function coastClearance(chart,i,scatterPaths){
  // Reject distant segments before projecting a point onto the road or deck.
  const segments=path=>path.slice(1).map((b,j)=>{
    const a=path[j];
    return {a,b,x0:Math.min(a[0],b[0]),x1:Math.max(a[0],b[0]),z0:Math.min(a[1],b[1]),z1:Math.max(a[1],b[1])};
  });
  const nearLine=(line,x,z,d)=>line.some(s=>x>=s.x0-d&&x<=s.x1+d&&z>=s.z0-d&&z<=s.z1+d&&
    coastSegmentDistance(x,z,s.a,s.b)<d);
  const corridors=chart.paths(i).flatMap(segments);
  const nearRoad=(x,z,d)=>nearLine(corridors,x,z,d);
  const decks=[...chart.bridges,...chart.piers].filter(b=>b.from===i.id||b.to===i.id)
    .map(b=>({b,line:segments(scatterPaths?.get(b.name)||b.points)}));
  const nearDeck=(x,z,r)=>decks.some(({b,line})=>x>=b.lowX-r&&x<=b.highX+r&&z>=b.lowZ-r&&z<=b.highZ+r&&
    nearLine(line,x,z,b.width*.5+r));
  const pools=(chart.pools[i.id]||[]).map(p=>({p,x:i.x+p[0],z:i.z+p[1],r:Math.hypot(p[2],p[3])}));
  const inBasin=(x,z,margin=1.1)=>pools.some(q=>(x-q.x)**2+(z-q.z)**2<=(q.r*margin)**2&&
    chart.basin(i,q.p,x,z)<margin);
  // Keep the seeded scenery fixed when an encounter moves along its lane.
  const hunts=[...(chart.scenerySites||chart.sites.filter(s=>!s.nearRoute)),...chart.waypoints,...chart.forges]
    .filter(s=>s.home===i.id).map(s=>s.sceneryAnchor||s);
  const nearSite=(x,z,d)=>hunts.some(s=>(x-s.x)**2+(z-s.z)**2<d*d)||Math.hypot(x-chart.warps[i.id][0],z-chart.warps[i.id][1])<d;
  return {nearRoad,nearSite,nearDeck,inBasin};
}

// Survey in metres only. The chart owns the collision index before the first
// simulation tick. Both renderers read the same placements without moving it.
function planCoastLayout(chart,homes,hitsWall,scatterPaths){
  const TAU=Math.PI*2,layout={};
  // The original scatter stream began after drawing roads and pond edges.
  // Pin those start states so changing mesh density can never reroll rocks.
  const scatterSeeds={port:globalThis.Grande?2052161839:3491025777,reed:61837766,salt:2303496829,
    sail:3243803416,tide:2190621345,wood:348827480,bell:1370185839,kiln:2525839590,star:2969845469};
  const landmarkRadius={tideLight:2.95,sailShop:1.79,chartHouse:3.08,beacon:2.55,cottage:2.38,market:1.44,cargo:.82,crane:.92,mill:2.05,belfry:0,kiln:2.05,orrery:2.48,saltpan:2.50,nets:1.58,logpile:1.37,minecart:1.20,crag:1.12};
  // Reserve crystal silhouettes at the port for harvest sites. Fit the UV
  // outcrop to each old clearing so neither collision nor scatter moves.
  const quarryRock=(x,z,yaw,r)=>["crag",x,z,yaw,r/landmarkRadius.crag];
  // Landmarks in local metres. Secondary details use the same painted library as the hero.
  const dressing={
    port:[["beacon",1.55,44.65,.31,.765,"tideLight"],["cottage",-5,38,.26,.8,"chartHouse"],["cottage",27,40,.14,.78,"chartHouse"],["cottage",-17,45,-.19,.81,"chartHouse"],
      ["market",17,52,-.39,1,"sailShop"],["crane",6,60,-.8,.93],["cargo",4,57,.22,.96],["cargo",15,56,-.46,.89],["nets",13,58,.25,.85],
      ["mill",-36,31,.22,.88],["logpile",-21,34,.97,1],["cottage",-38,19,-.5,.816,"chartHouse"],["nets",37,21,.5,1],
      ["saltpan",56,25,.3,1.2],["saltpan",62,22,.2,1.1],["crane",40,10,.82,.9],["cargo",43,14,-.6,.9],
      ["nets",2,7,-.55,1.2],["crane",14,-14,-1,.9],["cargo",-7,10,.5,1.05],["market",22,-10,.1,1,"sailShop"],
      ["kiln",-51,-27,.3,1.45],["minecart",-36,-8,.81,1.14],["minecart",-33,-30,-.8,1.2],["crane",-70,-29,-.2,1.2],
      quarryRock(-53,-31,0,.9),quarryRock(-49,-33,1,.65),["kiln",-17,-52,.4,.9],["minecart",-28,-52,.4,1],
      ["belfry",6,-60,0,1.8],["belfry",-6,-48,.08,.82],["belfry",19,-52,.4,.82],["mill",40,-35,.12,1]],
    reed:[["cottage",-9,2,-1.29,.83],["market",10,2,.67,.83],["crane",19,-4,.48,.71],["cargo",-7,5,1,.77],["nets",-12,8,-.41,1.02]],
    salt:[["saltpan",0,3,-.12,1.18],["saltpan",7,3,-.12,1.18],["saltpan",1,9,-.12,1.12],["crane",-1,-7,-.81,.95],["cottage",18,-8,1.83,.93],["cargo",14,4,-.6,.89]],
    sail:[["mill",-4,-1,-.23,1.15],["mill",16,-18,-.34,.91],["cottage",10,-2,.26,1.02],["market",14,11,.80,.78],["cargo",8,2,.9,1]],
    tide:[["orrery",0,-5,-.25,1.02],["crane",-11,0,.7,.76]],
    wood:[["cottage",-14,-4,.72,.83],["logpile",1,7,1.2,1.05],["logpile",-8,-5,.40,.9],["cargo",-10,-5,1,.84],["market",13,13,-.3,.72]],
    bell:[["belfry",-8,-9,-.19,1.31],["crane",1,-1,.73,1.25],["kiln",-24,7,-.86,.8],["cargo",13,0,1,.92],["minecart",4,1,.65,1.16],["minecart",-21,-2,-1.22,1]],
    kiln:[["kiln",-7,-5,-.24,1.3],["kiln",-16,-4,.32,.82],["crane",10,-4,-.50,1.1],["cargo",7,-1,.46,1],["minecart",9,2,.41,1]],
    star:[["orrery",0,-5,-.30,1.69],["belfry",-19,4,.63,.7],["crystal",10,-5,.7,2.1],["crystal",-8,-9,.2,1.65]]
  };
  // Model sizes stay fixed. Keep the quay together around the new spawn,
  // then group the windmills, drying pans and bell towers along the longer routes.
  if(globalThis.Grande){
    dressing.port=dressing.port.map(([key,x,z,...rest],j)=>{
      // The westbound line from the first tree to the crab must clear the
      // lighthouse and the cottage, including the last few metres of gun range.
      const [u,v]=j===1?[3,77]:j<9?[x+8,z+52]:Grande.portPoint([x,z]);
      return [key,u,v,...rest];
    });
    dressing.port.push(
      ["mill",-94,-88,.28,1.18],["logpile",-88,-89,-.36,1.1],["nets",-63,-125,-.54,1.16],
      ["belfry",39,-114,.14,1.21],["cottage",46,-110,.19,.97,"chartHouse"],["cargo",51,-106,-.22,.95],
      ["mill",-112,67,-.41,1.13],["cottage",-123,55,.4,1.1,"chartHouse"],
      ["cottage",-128,44,-.16,.9,"chartHouse"],["logpile",-131,47,0,1.1],
      ["crane",-163,14,2.48,1.32],["nets",-156,18,.31,1.14],["cargo",-160,19,.12,1.06],
      ["market",-39,111,.25,1.23,"sailShop"],["cottage",-55,98,-.57,1,"chartHouse"],
      ["cottage",-57,61,-.2,.97,"chartHouse"],["cargo",-83,49,0,1.25],
      ["crane",-75,8,.24,1.2],["logpile",-66,7,0,1.47],["minecart",-71,3,.5,1.35],
      ["mill",-48,-31,.16,.86],["market",-28,-23,.54,1.03,"sailShop"],
      ["crane",-133,-63,.11,1.28],["kiln",-123,-67,.22,.98],["minecart",-136,-73,1.05,1.17],
      quarryRock(-115,-66,-1,.805),["belfry",-119,-90,.63,1.1],
      ["beacon",150,32,-.21,.98,"tideLight"],["nets",135,22,-.14,1.14],
      ["crane",142,8,1.14,1.19],["cargo",139,12,.7,1.32],["saltpan",127,57,.15,1.7],
      ["cottage",94,61,.19,.93,"chartHouse"],["market",109,42,.28,.9,"sailShop"],
      ["cottage",64,84,1.06,1.13,"chartHouse"],["cottage",41,93,.16,.92,"chartHouse"],
      ["mill",39,42,-.13,1.05],["mill",86,-32,0,1.28],
      ["beacon",129,-84,.39,.92,"tideLight"],["crane",126,-67,.95,1.1],quarryRock(125,-60,.51,.885),
      ["belfry",34,-108,-.57,1.05],["belfry",-17,-106,.59,.9],
      ["mill",-9,-46,.14,.86],["mill",-23,-51,.54,.73],["cargo",21,-69,.74,1.13]);
  }
  for(const i of chart.islands) {
    if(i.id==="guild"||i.survey)continue;
    const {nearRoad,nearSite,nearDeck,inBasin}=coastClearance(chart,i,scatterPaths);
    const plan=layout[i.id]={landmarks:[],lamps:[],scatter:[]};
    const buildings=[];
    const cottages=i.id==="port"&&homes?.harborLots(chart,i);
    // Surveyed in island metres, including the outer corners, rack and
    // curved road shoulders. Retain the original clearings for seeded props.
    const pans=i.id==="salt"?[[-14.5,-1.5,1.56],[-4.5,-2,1.36],[-1.5,13.5,-1.17]]:
      globalThis.Grande?[[114,50.5,.48],[124,44,.68],[131.5,59.5,.93]]:[[56,25,.3],[62.5,21,.28]];
    let pan=0;
    let parcel=0;
    const harbor=chart.harborSite?.sceneryAnchor||chart.harborSite;
    const occupied=(x,z,r)=>buildings.some(p=>(x-p.x)**2+(z-p.z)**2<(r+p.r)**2);
    for(const [key,ox,oz,yaw,scale,model] of dressing[i.id]) {
      let x=i.x+ox,z=i.z+oz;
      const r=(landmarkRadius[model]??landmarkRadius[key]??.5)*scale;
      let found=false;
      for(let k=0;k<230;k++) {
        const a=k*2.4,shift=.82*Math.sqrt(k);
        const xx=i.x+ox+shift*Math.cos(a),zz=i.z+oz+shift*Math.sin(a);
        if(chart.norm(i,xx,zz)<.94&&!nearDeck(xx,zz,r+.4)&&!inBasin(xx,zz,1.82)&&!nearSite(xx,zz,r+1.5)&&!nearRoad(xx,zz,r+.7)&&!occupied(xx,zz,r+.35)){
          x=xx;z=zz;found=true;break;
        }
      }
      // Preserve the old seeded clearings for unrelated landmarks and
      // foliage. The playable street uses surveyed plots and one collider
      // per real house, with no invisible wall at the old location.
      if(cottages&&model==="chartHouse"){
        if(found)buildings.push({x,z,r:r+1});
        const house=cottages[parcel++];
        plan.landmarks.push(house);
        chart.addObstacle(house.x,house.z,house.footprint.d,house.footprint);
        continue;
      }
      if(key==="saltpan"){
        if(found)buildings.push({x,z,r:r+1});
        const [u,v,angle]=pans[pan++],c=Math.cos(angle),s=Math.sin(angle);
        x=i.x+u;z=i.z+v;
        let sill=chart.height(i,x,z)-.055*scale;
        if(i.id==="port")for(const a of [-3.02,0,3.02])for(const b of [-1.665,0,1.665]){
          sill=Math.max(sill,chart.height(i,x+scale*(a*c+b*s),z+scale*(b*c-a*s))-.09*scale);
        }
        plan.landmarks.push({key,x,z,yaw:angle,scale,sill});
        // Only the two posts and suspended wheel rise above step height.
        chart.addObstacle(x+1.85*s*scale,z+1.85*c*scale,.15*scale,{w:.79*scale,d:.17*scale,pad:.16,c,s});
        continue;
      }
      if(!found)continue;
      // Reserve the old clearing to keep seeded foliage stable. A low bell
      // hangs below head height and cannot span a lane like the main tower.
      if(key==="belfry"&&scale*1.42<2.35&&nearRoad(x,z,scale*1.91+.5)){
        buildings.push({x,z,r:r+1});continue;
      }
      plan.landmarks.push({key,x,z,yaw,scale,model});
      if(model==="sailShop"){
        // The wooden counter is wider than the old trestle. Keep the east lane open.
        for(const s of [-1,1])chart.addObstacle(x+s*1.23*scale*Math.cos(yaw),z-s*1.23*scale*Math.sin(yaw),1.24*scale);
      }
      if(key==="belfry"){
        for(const s of [-1,1])chart.addObstacle(x+s*2.5*scale*Math.cos(yaw),z-s*2.5*scale*Math.sin(yaw),.87*scale);
      }else if(model==="chartHouse"){
        // Follow the plinth. Round the margin so the bend past the rear
        // corner stays open while the original circle guards the steps.
        chart.addObstacle(x,z,r,{w:3.36*scale,d:2.32*scale,pad:.12,c:Math.cos(yaw),s:Math.sin(yaw)});
      }else if(r>.6)chart.addObstacle(x,z,r);
      buildings.push({x,z,r:r+1.0});
    }
    const [campX,campZ]=chart.warps[i.id];
    for(let k=0;k<40;k++){
      // Leave the full northbound exit free, including diagonal thumb input.
      const fork=i.id==="port"&&chart.scenerySites&&k===0;
      const a=-1.97+k*2.39996,d=4.2+k*.11;
      const x=campX+(fork?6.3:d*Math.cos(a)),z=campZ+(fork?-6.6:d*Math.sin(a));
      if(nearRoad(x,z,1.92)||nearRoad(x-1.48,z,.93)||nearRoad(x+1.48,z,.93)||nearDeck(x,z,1.9)||nearSite(x,z,2.0)||occupied(x,z,1.95)||inBasin(x,z,1.4))continue;
      plan.guide={x,z};
      for(const side of [-1,1])chart.addObstacle(x+1.48*side,z-.065,.19);
      buildings.push({x,z,r:1.7});break;
    }
    // Lamp pairs frame real entrances. Small stones and sea thrift mark the road verge.
    for(const b of chart.bridges.filter(b=>b.from===i.id||b.to===i.id)){
      // The deck curves above the banks. Seat the buried lamp foot in the bank itself.
      const inset=Math.min(.035,1.2/b.length),t=b.from===i.id?inset:1-inset,p=chart.crossing(b,t);
      for(const side of [1,-1]){
        const off=side*(chart.widthAt(b,t)*.5+.62),x=p.x-p.dz*off,z=p.z+p.dx*off;
        if(nearRoad(x,z,2.38)||occupied(x,z,.72)||inBasin(x,z)||chart.norm(i,x,z)>.96)continue;
        plan.lamps.push({x,z,yaw:Math.atan2(p.dz,p.dx)+(side<0?Math.PI:0)});
        break;
      }
    }
    const rng=coastRandom(scatterSeeds[i.id]);
    function place(key,x,z,yaw,scale,detail=false){
      const pad=(detail?1.3:1.7)*scale;
      if(cottages&&cottages.some(p=>hitsWall(p.footprint,x-p.x,z-p.z,pad)))return false;
      plan.scatter.push({key,x,z,yaw,scale,detail});
      return true;
    }
    const count={port:globalThis.Grande?620:220,wood:87,reed:17,salt:8,tide:18,sail:25,bell:13,kiln:14,star:8}[i.id];
    // A terrain survey can predate the combat layout. Reserve each actual
    // spawn, including the flanks, before giving a shoreline rock collision.
    const clearings=[];
    if(chart.scenerySites)for(const a of chart.sites){
      if(a.home!==i.id)continue;
      const radius=a.resource?1:a.isBoss?1.8:a.size*.61+.65;
      clearings.push([a.x,a.z,radius]);
      for(let j=0;j<(a.stands?.length||0);j+=2)
        clearings.push([a.x+a.stands[j],a.z+a.stands[j+1],radius]);
    }
    let trees=0;
    for(let k=0;k<(i.id==="port"?(globalThis.Grande?3400:1250):550);k++){
      const a=rng()*TAU,rr=.12+.84*Math.sqrt(rng()),[x,z]=chart.outline(i,a,rr);
      if(inBasin(x,z,1.42)||nearDeck(x,z,1.2)||nearRoad(x,z,2.8)||nearSite(x,z,3.35)||occupied(x,z,1.1))continue;
      if(trees<count && rng()<.57 && rr<.90){
        const key=i.id==="wood"||rng()<.54?"pine":"grove",s=.65+rng()*.58;
        if(nearSite(x,z-3.5*s,3.25))continue;
        if(i.id==="port"&&[z,z-3.5*s].some(v=>coastSegmentDistance(x,v,chart.warps.port,[harbor.x,harbor.z])<6))continue;
        const yaw=rng()*TAU;
        // Keep the playable apron south of the bell open for the three waves.
        if(i.id==="port" && Math.hypot(x-i.x-(globalThis.Grande?8:6),z-i.z+(globalThis.Grande?105:45))<11)continue;
        // Inside the hunting ground every standing tree is a resource site.
        // Low shoreline plants do not leave an invisible trunk collider.
        if(chart.walkable(x,z,true))place("thrift",x,z,yaw,.76*s,true);
        else place(key,x,z,yaw,s);
        buildings.push({x,z,r:1.1*s});trees++;
      }else if(k%9===0 && (rr>.74||["kiln","bell","star"].includes(i.id))){
        const key=i.id==="salt"||i.id==="star"?"crystal":"crag",s=.65+rng()*1.13;
        const yaw=rng()*TAU,r=.73*s;
        if(!clearings.some(([u,v,d])=>(x-u)**2+(z-v)**2<(r+d)**2)){
          if(place(key,x,z,yaw,s))chart.addObstacle(x,z,r);
        }
        // Keep subsequent seeded prop positions stable when a rock is omitted.
        buildings.push({x,z,r:s});
      }else if(k%2===0){
        const key=i.id==="reed"||i.id==="tide"&&rr>.69?"reeds":"thrift";
        place(key,x,z,rng()*TAU,.64+rng()*.64,true);
      }
    }
    plan.pavingSeed=rng.seed();
  }
  return layout;
}

const Coast=buildCoastChart();
