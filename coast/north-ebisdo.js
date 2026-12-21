"use strict";

// North Ebisdo is surveyed in metres relative to the region centre. Positive z
// points south. Only combatants, the camera and the scene root use world space.
globalThis.GrandeRegion=(()=>{
  const [x0,z0]=globalThis.GrandeWorld?.origins["north-ebisdo"]||[680,-240],rx=220,rz=175,camp=[-143.5,154.5],gate="ne-leviathan";
  const {sin,cos,min,max,abs,hypot,floor,round,PI}=Math;
  const clamp=t=>max(0,min(1,t));
  function smooth(a,b,x){const f=clamp((x-a)/(b-a));return f*f*(3-2*f);}
  const waypoints=[
    {id:"ne-quay",name:"避风石埠",x:-145.4,z:151,camp:true},
    {id:"ne-market",name:"水货栈市",x:-134.6,z:-2},
    {id:"ne-court",name:"浸水古庭",x:22.6,z:4.5},
    {id:"ne-stairs",name:"逆流阶地",x:12,z:-98.1},
    {id:"ne-cliff",name:"裂口高崖",x:162,z:-131}
  ];
  const forges=[{id:"ne-smithy",name:"潮轮锻造台",x:-126.5,z:5.8}];
  const npcs=[
    {id:"ne-broker",name:"水货商人 · 沫叔",x:-140.29,z:-15.56,portrait:"./coast/assets/north-ebisdo/concepts/broker.webp",
     lines:[
       ["ne-broker","几位面生得很呐。要挑刚出水幕还带热乎气儿的珠子？可惜今晚不成，东边古庭那伙外乡人拿紫晶匣乱晃，把水里的大家伙全招毛了！","concern"],
       ["knibbs","大叔好眼力，我们就是来替你拔掉那几个紫晶匣的。","wry"]
     ],
     after:"ne-lantern",reply:[
       ["ne-broker","好家伙，古庭那边的电光总算消停了！我们做水货买卖几十年，跟水生族向来井水不犯河水，全让这帮外行搅了规矩。","relieved"],
       ["ne-broker","那伙人带着大箱子顺逆流阶地往东北高崖去了，海风正紧，几位多加小心！","resolve"]
     ]},
    {id:"ne-envoy",name:"工会驻北代表 · 黎安",x:-138.27,z:-15.61,portrait:"./coast/assets/north-ebisdo/concepts/envoy.webp",
     lines:[
       ["ne-envoy","尼布斯会长？！您怎么亲自到北港来了！那伙人刚带着一口重箱往东北裂口高崖的私泊位去了，渡船全被风浪逼停在港里！","concern"],
       ["ric","行了，泊位看紧别放跑就行。我们顺着浸水古庭摸上去。","resolve"]
     ],
     after:gate,reply:[
       ["ne-envoy","高崖下的风浪平息了，港里的渡船也能重新起锚了！避风石埠随时为三位备着热茶与铺位。","relieved"]
     ]}
  ];
  const encounters=[
    {id:"ne-reefkeeper",
      before:[["knibbs","前头那只受惊的巨型寄居蟹把进港栈道堵死了，双钳抬起时快闪开落点！","alert"]],
      after:[
        ["knibbs","连看门的寄居蟹都长得跟座小山似的，北岸这雨水还真养家伙。","relieved"],
        ["haart","书页都潮了……前头亮灯的棚子就是水货栈市，找当地人问问那艘船停在哪个泊位。","weary"],
        ["ric","水幕今天晃得比平时厉害，雨水都是温的。都留点神，那帮人在水幕边上八成没干好事。","thoughtful"]
      ]},
    {id:"ne-lantern",after:[
      ["haart","总算把这团放电的水母摁灭了。雷克，刚才那一下你是不是故意往我这边引的？","dry"],
      ["ric","脚滑而已，北岸青苔多，院长大人多担待。","wry"]
    ]},
    {id:"ne-warden",after:[
      ["knibbs","前头高崖下停着艘快船！水幕底下被晶匣激起乱流了，那头巡界龙鳐正贴着栈桥打转呢！","alert"]
    ]},
    {id:gate,
      before:[
        ["ric","水幕底下被违禁晶匣激起狂潮了，水幕巡界主正在栈桥前盘旋！","urgent"],
        ["knibbs","它张翼掀浪时迎着潮头翻滚，收翼时留神水刃——一口气拿下它！","resolve"]
      ],
      after:[
        ["knibbs","痛快！这大家伙潜回水幕深处去了，雨也跟着小下来了——快上船开舱验货！","relieved"],
        ["haart","……空的？不对，封禁晶核的铅盒被人从正中间一刀剖开了，里面的母匣不在。","concern"],
        ["ric","切口还是热的，最多不超过半个钟头。看这刀路，干净、极快，还顺手替咱们把船底的引爆符给挑断了。","thoughtful"],
        ["knibbs","嘿，居然有人抢在咱们仨前头截了胡？看桌上半张海图，航线指着外海险境群岛和隔壁城邦呢！","dare"],
        ["haart","……麻烦还没完是吧。晶核没拿回来之前，我是回不去学院交差了。","weary"],
        ["ric","别急着叹气。能在水幕眼皮底下截货还不留脚印的主儿，整个格朗德也没几个。先回石埠歇脚整备——好戏才刚开场呢。","wry"]
      ]}
  ];

  // Preserve the bank survey for architecture and seed stability. Active
  // encounters and their individual party offsets come from the route table.
  const legs=[
    [[0,0],[0,-4],[4,-5],[7,-5],[9,-3]],                       // caravan road
    [[9,-3],[13,1],[16,5],[20,11]],                            // suspended quay
    [[13,1],[17,-2],[21,2],[25,7]],                            // western aqueduct
    [[20,11],[25,7]],                                         // drowned court
    [[25,7],[31,13],[36,16],[40,20]],                          // upper terraces
    [[20,11],[23,16],[25,19],[30,18],[33,20],[40,20]],         // cliff approach
    [[0,0],[5,3],[10,6],[15,13],[20,16],[25,19]]              // outer sea road
  ];
  const survey=(a,b)=>[+(-151+a*4.4+b*7.8+.37*sin(a*.37+b*.17)).toFixed(2),
    +(145-a*12.2+b*10.1+.93*sin(a*.36-b*.23)).toFixed(2)];
  const pins=new Map(),trails=[],banks=[];
  for(const path of legs){
    let [a,b]=path[0];
    const stops=[];
    function add(){
      const key=a+","+b;
      if(!pins.has(key))pins.set(key,survey(a,b));
      stops.push(pins.get(key));
    }
    add();
    for(const [u,v] of path.slice(1)){
      const da=u-a,db=v-b,n=abs(da)+abs(db);
      for(let i=1;i<=n;i++){
        if(round(da*i/n)!==round(da*(i-1)/n))a+=Math.sign(da);
        else b+=Math.sign(db);
        add();
      }
    }
    banks.push(stops);
    trails.push(stops.map((p,j)=>!j||j===stops.length-1?p:
      p.map((v,k)=>.25*(stops[j-1][k]+2*v+stops[j+1][k]))));
  }

  trails[0].unshift(camp,[-145.5,146.34]);
  const leaders={
    8:["ne-reefkeeper","压舱王 · 重壳","shell",840,108,11],
    35:["ne-lantern","沉庭幽灯","jelly",1180,138,13],
    77:["ne-warden","棘鳍巡潮官","hunter",1570,165,16],
    101:[gate,"水幕巡界主 · 沧渊龙鳐","ray",5200,218,19]
  };
  const lore={
    hunter:["棘鳍猎潮者","deer","stag","earth","charge"],
    jelly:["浮空幽光水母","snail","snail","wind","fan"],
    shell:["重壳寄居海兽","shell","brute","ice","slam"],
    ray:["沧渊龙鳐","ray","ray","dark","boss_star"]
  };
  const cargo={coral:"深海珊瑚货篓",barrel:"盐封水货木桶",nacre:"潮汐荧光贝簇"};
  const sites=[];
  const spoils=["salt","bud","salt","mana","bud","focus","salt","focus","mana","bud","salt","mana"];
  // Same denominations on both sides of the aqueduct. Keyed by ne-NNN,
  // so a tougher encounter or a change to spawn count cannot multiply its drop.
  const stock={salt:2,bud:2,mana:2,focus:1,dew:2};
  const prizes={
    salt:{2:1,6:3,15:4,27:3,32:1,48:4,56:1,60:4,68:4,80:4,94:4,95:4,99:1,101:4,104:4,116:4,120:4,123:4,134:1,145:1,152:4,168:1},
    bud:{1:6,5:3,11:10,20:7,23:1,39:1,51:11,63:3,66:5,87:12,90:3,98:5,111:1,126:5,133:1,143:8,144:10,171:11},
    mana:{30:22,41:4,50:3,53:26,74:28,77:6,86:4,93:5,96:12,110:4,122:6,129:28,132:4,135:22,150:4,157:26,158:3,170:6},
    focus:{7:9,16:10,28:2,35:3,45:2,47:12,59:2,81:3,83:4,105:3,119:2,127:14,139:15,146:16,165:2},
    dew:{38:4,72:3,140:3}
  };
  for(const [x,z] of pins.values()){
    const n=sites.length,lord=leaders[n],id=lord?.[0]||"ne-"+String(n+1).padStart(3,"0");
    const isBoss=id===gate,leader=!!lord&&!isBoss;
    const ring=x>115&&z< -72?4:z< -28||x> -47?3:z<49||x> -95?2:1;
    const safe=(x< -76&&z<33&&z> -26)||n<=2||n===132||n===133||n>=95&&n<=100||n>=129&&n<=131;
    const resource=!lord&&(safe||[0,1,4,6,8,9,11].includes((n*7+ring)%13));
    const loot=lord?"focus":n%34===3?"dew":spoils[(n*5+ring)%spoils.length];
    const skin=lord?.[2]||(resource?(ring>=3&&n%3!==2?"nacre":["barrel","coral","nacre","coral","barrel"][n%5])
      :["shell","hunter","jelly"][(n+ring)%3]);
    const amount=lord?0:(prizes[loot]?.[n+1]??stock[loot]);
    const base={id,x,z,ring,skin,resource,loot,amount,phase:n*2.39996};
    if(resource){
      const kind=skin==="nacre"?"crystal":"barrel";
      sites.push({...base,name:cargo[skin],kind,type:kind,size:1,hp:[0,220,300,390,480][ring],poise:0,power:0,element:"none",labelHeight:1.52});
      continue;
    }
    const [name,type,kind,element,pattern]=lore[skin],ranged=skin==="jelly"||isBoss;
    const elite=!lord&&ring>=2&&n%7===0, size=isBoss?1.84:leader?1.34:elite?1.19:1;
    if(elite){
      base.amount=0;
      if(id==="ne-064"||id==="ne-155")base.eliteReward="metal";
    }
    const power=lord?.[5]||[0,6,9,12,14][ring]+(elite?2:0);
    const hp=lord?.[3]||round([0,205,338,484,655][ring]*(elite?1.42:1));
    const poise=lord?.[4]||[0,44,60,81,98][ring]+(elite?28:0);
    sites.push({...base,name:lord?.[1]||(elite?"精英 · ":"")+name,type,kind,element,pattern,special:pattern,ranged,elite,isBoss,leader,
      power,hp,poise,size,materialIndex:n%3,reach:isBoss?12.8:ranged?8.7:3.3,notice:isBoss?13:ranged?7.6:6.3,
      moveSpeed:isBoss?4.7:skin==="hunter"?4.95:3.85,interval:isBoss?1.6:ranged?1.55:1.3,windup:ranged?.33:.28,
      heavyMult:isBoss?1.7:ranged?1.6:2.12,heavyCd:isBoss?3.1:leader?3.9:4.7,warning:isBoss?1.15:leader?.83:.7,
      warningRadius:ranged?0:skin==="hunter"?1.42:2.76,shotSpeed:isBoss?15:12.5,barrageSpeed:isBoss?16.5:12,
      labelHeight:isBoss?4.32:size*(skin==="jelly"?2.66:skin==="shell"?1.98:2.41)});
  }

  // Stamp the aqueducts, headlands and tidal inlets into local metre fields.
  // Rendering, collision and path probes then sample exactly the same shore.
  const width=rx*2+1,depth=rz*2+1;
  const bed=new Float32Array(width*depth).fill(-40),road=new Float32Array(width*depth).fill(32);
  function sample(grid,x,z,outside){
    x+=rx;z+=rz;
    if(x<0||z<0||x>=width-1||z>=depth-1)return outside;
    const u=floor(x),v=floor(z),i=v*width+u,a=x-u,b=z-v;
    return (1-b)*((1-a)*grid[i]+a*grid[i+1])+b*((1-a)*grid[i+width]+a*grid[i+width+1]);
  }
  function stamp(x,z,w,d,write){
    const x1=max(-rx,floor(x-w)),z1=max(-rz,floor(z-d)),x2=min(rx,Math.ceil(x+w)),z2=min(rz,Math.ceil(z+d));
    for(let j=z1;j<=z2;j++)for(let i=x1;i<=x2;i++)write(i,j,(j+rz)*width+i+rx);
  }
  for(const [x,z,w,d] of [
    [-148,131,64,36],[-178,76,34,54],[-179,5,34,64],[-109,-19,58,55],
    [-85,-78,33,53],[-19,-96,70,35],[54,-104,61,34],[108,-120,54,29],
    [167,-128,39,35],[160,-82,26,48],[130,-25,37,57],[94,35,46,39],
    [11,4,58,50],[19,-38,28,57],[-45,1,42,28],[8,93,54,24],
    [-63,101,48,28],[-109,113,42,32],[53,67,40,27]
  ])stamp(x,z,w+10,d+10,(a,b,i)=>{
    bed[i]=max(bed[i],(1-hypot((x-a)/w,(z-b)/d))*min(w,d));
  });
  for(const path of trails)for(let k=1;k<path.length;k++){
    const [x,z]=path[k-1],[X,Z]=path[k],a=X-x,b=Z-z,len=a*a+b*b;
    stamp((x+X)*.5,(z+Z)*.5,abs(a)*.5+32,abs(b)*.5+32,(u,v,i)=>{
      const t=clamp(((u-x)*a+(v-z)*b)/len);
      const dist=hypot(u-x-a*t,v-z-b*t);
      road[i]=min(road[i],dist);
      bed[i]=max(bed[i],16.2-dist);
    });
  }
  for(let z=-rz;z<=rz;z++)for(let x=-rx;x<=rx;x++){
    const i=(z+rz)*width+x+rx;
    const chop=sin(x*.16+z*.073)*1.34+sin(z*.24-x*.086)*1.08+.66*sin(z*.6+x*.4);
    // The piers bridge an actual inlet. There is open water below the deck.
    bed[i]=min(bed[i]+chop,max(abs(x+128.5)-65.5,abs(z+1)-50),
      rx-abs(x)-5,rz-abs(z)-7);
  }
  const coast=(x,z)=>sample(bed,x,z,-40),roadDistance=(x,z)=>sample(road,x,z,32);
  const tideLevel=5.25,reefs=[[155,-130],[176,-143],[146,-151]];
  // The upper trading gallery is part of the walkable surface. A broad
  // stepped apron is its only entrance. Rails close off the vertical drops.
  const arcade={x:-136.4,left:-143.39,right:-129.4,entry:-138.71,exit:-134.09,start:-9.62,top:-14.02,end:-17.62,lift:3.53};
  const trade={x:-140.72,z:-16.92,low:tideLevel,high:tideLevel+arcade.lift};
  function galleryRise(x,z){
    if(x<arcade.left||x>arcade.right||z<arcade.end||z>arcade.start)return 0;
    if(z>arcade.top&&(x<arcade.entry||x>arcade.exit))return 0;
    return arcade.lift*clamp((arcade.start-z)/(arcade.start-arcade.top));
  }
  function height(x,z){
    const north=-z,west=smooth(-15,-60,x),docks=west*smooth(89,54,z)*smooth(86,54,north);
    const channel=smooth(96,37,z)*smooth(-10,35,north+26);
    const terrace=3.15*smooth(34,54,north)+3.95*smooth(60,78,north)+4.3*smooth(93,113,north)+3.1*smooth(119,133,north);
    const court=smooth(69,35,hypot(x-20,z-6));
    const ground=3.3+channel*(west*1.9-1.66)+terrace+
      (.59*sin(x*.044-z*.073)+.24*cos(x*.127+z*.054)+.1*sin(x*.31+z*.43))*(1-court);
    const cliff=smooth(106,148,x)*smooth(84,116,north);
    const y=ground*(1-court)+court*(1.64+.043*sin(x*.27+z*.39));
    const shelf=x>135&&z< -117?reefs.reduce((h,[a,b])=>max(h,smooth(3.4,2.1,hypot(x-a,z-b))),0):0;
    return tideLevel*docks+(1-docks)*(y*(1-cliff)+16.25*cliff)+galleryRise(x,z)+1.24*shelf;
  }
  const decks=[],deckKeys=new Set(),decor=[],obstacles=[],sectors=new Map();
  const key=(i,j)=>i+64*j;
  function deckAt(x,z){return deckKeys.has(key(round(x/8),round(z/8)));}
  for(const [z,left,right] of [
    [-48,-104,-72],[-40,-104,-72],[-32,-112,-72],[-24,-160,-72],
    [-16,-168,-64],[-8,-176,-64],[0,-176,-64],[8,-176,-64],[16,-176,-72],
    [24,-176,-128],[32,-176,-144],[40,-184,-152],[48,-184,-152]
  ])for(let x=left;x<=right;x+=8){
    decks.push([x,z]);deckKeys.add(key(x/8,z/8));
  }
  function groundAt(x,z){return coast(x,z)>1||deckAt(x,z);}
  function onGround(x,z){
    return groundAt(x,z)&&groundAt(x-.74,z)&&groundAt(x+.74,z)&&groundAt(x,z-.74)&&groundAt(x,z+.74);
  }
  function fence(x,z,w,d,yaw=0){
    const r=hypot(w,d)+1,box={x,z,w,d,c:cos(yaw),s:sin(yaw)};
    obstacles.push(box);
    for(let i=floor((x-r)/16);i<=floor((x+r)/16);i++)for(let j=floor((z-r)/16);j<=floor((z+r)/16);j++){
      const h=key(i,j);
      if(!sectors.has(h))sectors.set(h,[]);
      sectors.get(h).push(box);
    }
  }
  function blocked(x,z){
    if(!onGround(x,z))return true;
    const candidates=sectors.get(key(floor(x/16),floor(z/16)));
    if(candidates)for(const b of candidates){
      const a=x-b.x,d=z-b.z;
      if(abs(a*b.c-d*b.s)<=b.w&&abs(a*b.s+d*b.c)<=b.d)return true;
    }
    return false;
  }
  // Test the full segment against a prop's oriented footprint. A short
  // crossing at a rotated corner can fit between two terrain samples.
  function crosses(box,mx,mz,hx,hz){
    const {c,s,w,d}=box,x=mx-box.x,z=mz-box.z;
    const u=x*c-z*s,v=x*s+z*c,a=hx*c-hz*s,b=hx*s+hz*c;
    return abs(u)<=w+abs(a)&&abs(v)<=d+abs(b)&&abs(u*b-v*a)<=w*abs(b)+d*abs(a);
  }
  function clear(x,z,X,Z){
    const a=X-x,b=Z-z,n=max(1,Math.ceil(hypot(a,b)/.38));
    let last;
    for(let i=0;i<=n;i++){
      const u=x+a*i/n,v=z+b*i/n;
      if(!onGround(u,v))return false;
      const boxes=sectors.get(key(floor(u/16),floor(v/16)));
      if(boxes===last)continue;
      last=boxes;
      if(boxes)for(const box of boxes)if(crosses(box,x+a*.5,z+b*.5,a*.5,b*.5))return false;
    }
    return true;
  }
  // Oriented half-extents at walking height, in local metres. Long
  // overhangs, the hoist boom and the span of a gate stay out of the boxes.
  const footprints={warehouse:[3.22,2.63],bay:[2.91,1.99],lip:[1.18,1.02],wagon:[2.19,1.04],
    stall:[1.8,.98],crane:[1.79,1.68],pillar:[1,1],rock:[2.8,1.82],coral:[.57,.48],barrel:[.53,.52]};
  function prop(kind,x,z,yaw=0,scale=1,lift=0,solid=true){
    const h=kind==="sloop"?-.88:height(x,z);
    const item={kind,x,z,y:h+lift,yaw,scale};
    decor.push(item);
    const r=footprints[kind],c=cos(yaw),s=sin(yaw);
    if(kind==="rock"||kind==="pillar"||kind==="wagon"){
      // Seat the base on the slope. Keep the cart wheels touching on both sides.
      const w=r[0]*scale,d=r[1]*scale;
      const y=(u,v)=>height(x+u*c+v*s,z-u*s+v*c);
      if(kind==="wagon"){
        item.pitch=Math.atan((y(0,-d)-y(0,d))/(2*d));
        item.roll=Math.atan((y(w,0)-y(-w,0))/(2*w));
      }else{
        item.y=min(item.y,y(w,0),y(-w,0),y(0,d),y(0,-d),
          y(-w,-d),y(-w,d),y(w,-d),y(w,d))-.035;
      }
    }
    if(!solid)return item;
    if(kind==="gate")for(const side of [-1,1]){
      fence(x+side*3.3*scale*c,z-side*3.3*scale*s,.74*scale+.22,1.01*scale+.22,yaw);
    }
    if(kind==="rock"){
      // The slab narrows at both ends. Leave its four corners open.
      fence(x,z,r[0]*scale+.13,r[1]*scale+.14,yaw);
      fence(x,z,2.28*scale+.13,2.45*scale+.12,yaw);
    }else if(r){
      const center=kind==="lip"?-.31*scale:0;
      fence(x+center*c,z-center*s,r[0]*scale+.28,r[1]*scale+.28,yaw);
    }
    return item;
  }
  // The entrance fans out to both stone roads. Park on dry shoulders,
  // leaving the junction, beacon and the long pier's landing unobstructed.
  for(const [x,z,yaw] of [[-162.5,143,1.02],[-142,129,-.31],[-176,126,.65],[-191,106,1.09],[-168,78,-.37],[-103,125,.11],[-127,131.75,.89]])
    prop("wagon",x,z,yaw,1.12,-.12);
  for(const [x,z,yaw] of [[-159,151,.16],[-167,138,-.46],[-181.5,120,.4],[-187,95,.76],[-186,61,.92],[-120,140,.37],[-95,118,-.2],[-76,83,.51]])
    prop("rock",x,z,yaw,1.17,-.72);
  for(const [x,z] of decks){
    for(const [u,v] of [[1,0],[0,1],[-1,0],[0,-1]]){
      if(groundAt(x+5*u,z+5*v))continue;
      for(const side of [-2,2]){
        const rail=prop("rail",x+3.74*u+side*v,z+3.74*v+side*u,u?PI*.5:0,1,0,false);
        fence(rail.x,rail.z,2.14,.39,rail.yaw);
      }
    }
  }
  // The three-level coral exchange is the landmark. The salt rib appears
  // only here at full height. All other frontages keep the water gaps open.
  for(let level=0;level<3;level++){
    const shift=[0,-.11,.12][level];
    prop("bay",-136.31+shift,-19.93+.04*level,0,1,-.42+level*3.49,!level);
    if(level===1)decor.at(-1).mirror=true;
  }
  prop("lip",-142.14,-16.98,.086,1,-.83);
  fence(trade.x,trade.z,.86,.92);
  const A=arcade;
  fence((A.left+A.right)*.5,A.end,(A.right-A.left)*.5,.43);
  for(const x of [A.left,A.right]){
    const z=(A.top+A.end)*.5;
    fence(x,z,.31,(A.top-A.end)*.5+.01);
    prop("rail",x,z,PI*.5,1,0,false).stretch=[(A.top-A.end)/4.1,.73,.79];
  }
  for(const [left,right] of [[A.left,A.x-2.94],[A.x+2.94,A.right]]){
    prop("rail",(left+right)*.5,A.end,0,1,0,false).stretch=[(right-left)/4.1,.73,.79];
  }
  for(const x of [A.entry,A.exit])fence(x,(A.start+A.top)*.5,.29,(A.start-A.top)*.5+.01);
  for(const [left,right] of [[A.left,A.entry],[A.exit,A.right]]){
    fence((left+right)*.5,A.top,(right-left)*.5,.34);
    prop("rail",(left+right)*.5,A.top-.1,0,1,0,false);
    decor.at(-1).stretch=[(right-left)/4.1,.52,.69];
  }
  // Openings in the dry lane. All coordinates are shared with the deck
  // shader, and the crosswalk interrupts the water lane at street level.
  const canals=[
    [-141.96,-11.57,2.805,2.25],
    [-131.72,-11.85,1.975,1.73],
    [-141.16,11.4,1.28,5.39]
  ];
  for(const [x,z,w,d] of canals){
    fence(x,z,w+.18,d+.18);
    for(const edge of [-1,1]){
      const n=max(1,round(2*d/3.61));
      for(let i=0;i<n;i++){
        if(z<0&&((edge===1&&x< -138)||(edge===-1&&x> -135)))continue;
        prop("rail",x+edge*w,z-d+(i+.5)*(d*2/n),PI*.5,1,0,false);
        decor.at(-1).stretch=[d*2/n/4.1,.62,.61];
      }
    }
    prop("rail",x,z+(z<0?d:-d),0,1,0,false);
    decor.at(-1).stretch=[w*2/4.1,.545,.634];
  }
  prop("coral",-139.1,-17.06,.25,.66);
  prop("barrel",-130.55,-16.44,1.24,.92,0);
  for(const s of [-1,1]){
    const half=(A.right-A.left)*.25;
    decor.push({kind:"pier",x:(A.left+A.right)*.5+s*half,z:(A.top+A.end)*.5,y:trade.high-6.62,
      scale:1,yaw:0,stretch:[2*half/8,(A.lift+3.09)/6.62,(A.top-A.end)/8]});
  }
  for(let j=0;j<2;j++){
    const width=(A.exit-A.entry)/2;
    decor.push({kind:"riser",x:A.entry+width*(j+.5),stretch:[width/2.8,1,(A.start-A.top)/5.51],z:(A.start+A.top)*.5,
      y:trade.low-.415,yaw:0,scale:1,side:j===0?-1:1});
  }
  // Open shelf, warehouse and staging yard alternate along the quayside.
  for(const [x,z,a,s] of [
    [-181.8,48.75,.07,.86],[-155,32,-1.38,1.05],[-173,18,1.3,.96],[-172,-4,.58,1],
    [-149,-20,0,.89],[-119,-20,-.12,1.1],[-106,-23,-.18,.98],
    [-112,13,3.07,.96],[-148.3,17.5,-2.94,.94],[-76,-17,-.46,.93],
    [-99,-36,1.56,.91]
  ]){
    // The horizontal stream rides the cargo channel on a raised pier.
    const upper=x===-119;
    const lift=upper?6.875:-.11;
    prop("warehouse",x,z,a,s,lift,!upper);
    if(upper){
      decor.at(-1).cargoBridge=true;
      decor.push({kind:"pier",x,z,y:tideLevel-.42,scale:1,yaw:a,stretch:[.89,(lift+.42)/6.62,.66],cargoBridge:true});
      // Only the four feet and the vendor stall are solid at street level.
      for(const u of [-2.86,2.86])for(const v of [-2.11,2.11])
        fence(x+u*cos(a)+v*sin(a),z-u*sin(a)+v*cos(a),.91,.8,a);
      prop("stall",x,z,a,1.04,-.04);
      prop("barrel",x+2.63,z+4.06,.2,1,0);
    }
  }
  for(const [x,z,a,s] of [[-161,-15,.24,.92],[-92,14,-2.75,1],[-130.7,17.5,3.08,1],[-76,-41,-1.53,.9]])
    prop("bay",x,z,a,s,-.31);
  for(const [x,z,a,s] of [[-167,15,-.19,.83],[-124.68,-24,.3,.58],[-76,-35,.31,.712]])
    prop("lip",x,z,a,s,-.79);
  for(const [x,z,a] of [
    [-177,31,1.24],[-154.9,16,-1.08],[-163,-3,.37],[-157,-9,.25],[-147,-8,.12],
    [-146.6,9.3,1.42],[-127,-12,-.27],[-116,2.6,3],[-111,5.3,3.1],
    [-103,-17,.05],[-101,6.1,3.05],[-90,6,2.73],[-79.4,-10.95,-.64],[-75,11.4,3.14],
    [-109,-29,.26],[-134.2,11.5,2.86],[-172.7,26,-1.21]
  ])prop("stall",x,z,a,1.04,-.04);
  // Hoist frames belong to the side yards, clear of the through streets.
  for(const [x,z,a,s] of [[-184.55,41.3,PI*.5,1.04],[-168.8,-14.1,PI*.5,1.04],[-101,12.6,.08,1.05],[-77,-27.3,-PI*.5,1.06]])
    prop("gate",x,z,a,s);
  // Keep the winch foot on the quay. The projecting jib points out to
  // sea, with the rotating wheel outboard and its paddles in the water.
  for(const [x,z,a,s] of [[-150.2,43.6,0,1.06],[-133.1,25.72,-PI*.5,1],[-119.8,17.68,-PI*.5,1.02],
    [-81.5,17.72,-PI*.5,1],[-156.4,-25.81,PI*.5,1]]){
    prop("crane",x,z,a,s,-.05);
    prop("wheel",x+2.82*cos(a),z-2.82*sin(a),a+PI*.5,s,-tideLevel-.52,false);
  }
  // The landing flights face their moored boats, below the pier cap.
  // Their upper treads tuck under the timber instead of rising through it.
  for(const [x,z,a] of [[-181.18,20,-PI*.5],[-181.18,-4,-PI*.5],[-111,21.18,0],[-141,-29.18,PI]]){
    prop("steps",x,z,a,.9,tideLevel-height(x,z)-2.08,false).stretch=[1,1.075,.75];
    decor.push({kind:"pier",x,z,y:tideLevel-2.08-3.74,yaw:a,scale:1,stretch:[.56,3.74/6.62,.35]});
  }
  for(const [x,z,a] of [[-184.6,20,1.61],[-184.6,-4,-1.59],[-138,38,-.41],[-123,32,-.22],
    [-111,24.9,-.04],[-97,36,.29],[-141,-33,-.02],[-127,-36,.31],[-111,-43,-1.13]])
    prop("sloop",x,z,a,1,0,false);
  // Broken columns stand in pairs around the drowned court, with a dry gap
  // through the centre aligned with the old steps.
  for(let k=0;k<23;k++){
    const a=k/23*PI*2,x=19+cos(a)*29,z=6+sin(a)*25,s=.64+.57*(sin(k*1.68)+1)*.5;
    if(roadDistance(x,z)>8.3)prop("pillar",x,z,a,s,-.46);
  }
  for(const [x,z] of [[-33,15],[-26,17],[-15,17],[-8,18],[31,38],[46,32],[58,31],
     [31,-23],[31,-31],[30,-45],[28,-58],[8,-26],[6,-40],[1,-53],[0,-66],[-60,-76],[-45,-105],[-21,-102],
     [14,-108],[33,-83],[63,-111],[79,-89],[114,-102],[132,-107],[143,-123],[155,-113],[158,-153],[187,-127],[194,-141]]){
    prop("pillar",x,z,.37*x,.64+.51*abs(sin(z*1.4)),-.52);
  }
  // Outcrops double as obstacles, so they are chosen only after all playable
  // pin positions and the routes linking the two sides have been placed.
  for(let i=0;i<630;i++){
    const x=210*sin(2.39996*i+.8),z=162*sin(3.91961*i+.52),r=roadDistance(x,z);
    if(x< -58&&z> -54&&z<54||r<11.5||r>27||coast(x,z)<3||x>146&&z< -112)continue;
    const s=.66+abs(sin(i*4.69))*.84;
    if(coast(x,z)<3.55*s)continue;
    if(decor.some(p=>(p.x-x)**2+(p.z-z)**2<(5.7*s)**2))continue;
    prop("rock",x,z,i*.91,s,-.83);
  }


  // A street through the water, surveyed in three dimensions. In contrast
  // with the walking lanes these triples use [x, height, z]. Every junction
  // shares a point and height always increases towards the water wall.
  const wallPath=[
    [-252,-43],[-205,-62],[-167,-67],[-127,-84],[-105,-137],[-76,-141],
    [-45,-136],[1,-137],[46,-146],[88,-154],[133,-162],[162,-168],
    [179,-166],[198,-161],[211,-144],[216,-109],[218,-52],[246,21]
  ];
  const mouth=[-145,16.94,-32],branch=[-140.59,15.98,-21.64];
  const lower=[-141.16,5.7,-10.42];
  const flows=[
    {name:"珊瑚柜台",width:1.45,points:[
      [-143.11,-1,-12.91],[-142.27,3.2,-11.88],lower,[trade.x,8.1,-16.21],
      [trade.x,9.86,-16.78],[trade.x,12.65,-16.96],[-140.4,15.14,-18.14],branch,mouth]},
    {name:"水幕上街",width:1.92,points:[mouth,[-153,18.81,-45],[-160,21.86,-58],[-167,25,-67]]},
    {name:"来水湾",width:1.19,points:[
      [-182,-1,30],[-178,4.6,29],[-170.1,7.4,24],[-165.8,9.41,15],
      [-165.4,10.8,6],[-165,11.7,-8],[-158,13,-16],[-152,14.7,-22],mouth]},
    {name:"穿仓横汊",width:1.08,points:[branch,[-132,16.31,-20.4],[-120,16.85,-21],
      [-104,17.24,-29],[-93,18.45,-43],[-97,19.84,-63],[-111,22.1,-78],[-127,24,-84]]},
    {name:"穿街鱼道",width:1.048,points:[[-141.45,-1,18.14],[-141.23,3.51,15],[-141.17,4.46,10],
      [-141.16,4.54,5.13],[-141.18,4.58,2.11],[-141.6,4.61,-4.72],[-141.15,4.77,-8.28],lower]}
  ];
  function distanceToWall(x,z){
    let nearest=Infinity;
    for(let i=1;i<wallPath.length;i++){
      const [a,b]=wallPath[i-1],u=wallPath[i][0]-a,v=wallPath[i][1]-b;
      const t=clamp(((x-a)*u+(z-b)*v)/(u*u+v*v));
      nearest=min(nearest,hypot(x-a-u*t,z-b-v*t));
    }
    return nearest;
  }
  // Fish-folk travelling inside the current disturb the water-film. Local
  // showers build with traffic at the window, then follow them upwards.
  function rainfall(x,z,t,traffic,climax){
    const exposure=1-smooth(5,140,distanceToWall(x,z));
    const market=1-smooth(2,49,hypot(x-trade.x,z-trade.z));
    const drift=.05*sin(.29*t+x*.071+z*.056);
    return clamp(.068+exposure*(.5+drift)+market*(.046+.366*traffic)+climax*.6);
  }

  // A two-metre navigation mesh is built lazily. Test the entire edge so a
  // diagonal can never slip through a gate post. Pursuers and the compass
  // share each actor's route, invalidating it when the target changes course.
  const nodesX=rx+1,nodeCount=nodesX*(rz+1),edgeCache=new Map(),routes=new WeakMap();
  const px=i=>i%nodesX*2-rx,pz=i=>floor(i/nodesX)*2-rz;
  function closest(x,z){
    const i=round((x+rx)*.5),j=round((z+rz)*.5);
    for(let r=0;r<5;r++){
      let idx=-1,best=Infinity;
      for(let u=i-r;u<=i+r;u++)for(let v=j-r;v<=j+r;v++){
        if(max(abs(u-i),abs(v-j))!==r||u<0||u>rx||v<0||v>rz)continue;
        const k=u+nodesX*v,X=px(k),Z=pz(k),d=hypot(X-x,Z-z);
        if(d<best&&clear(x,z,X,Z)){idx=k;best=d;}
      }
      if(idx!==-1)return idx;
    }
    return -1;
  }
  function edges(i){
    if(edgeCache.has(i))return edgeCache.get(i);
    const result=[],x=px(i),z=pz(i);
    for(const a of [-1,0,1])for(const b of [-1,0,1]){
      if(!(a||b)||!clear(x,z,x+2*a,z+2*b))continue;
      result.push([i+a+nodesX*b,a&&b?Math.SQRT2:1]);
    }
    edgeCache.set(i,result);return result;
  }
  function search(x,z,X,Z){
    const start=closest(x,z),end=closest(X,Z);
    if(start<0||end<0)return null;
    const dist=new Float64Array(nodeCount).fill(Infinity),prev=new Int32Array(nodeCount),heap=[];
    const estimate=i=>{
      const dx=abs(px(i)-px(end)),dz=abs(pz(i)-pz(end));
      return .5*(max(dx,dz)+(Math.SQRT2-1)*min(dx,dz));
    };
    function push(i,d){
      const node={i,d,f:d+estimate(i)};
      let k=heap.length;
      while(k>0){
        const parent=(k-1)>>1;
        if(heap[parent].f<=node.f)break;
        heap[k]=heap[parent];k=parent;
      }
      heap[k]=node;
    }
    function pop(){
      const next=heap[0],last=heap.pop();
      if(heap.length){
        let i=0;
        while(i*2+1<heap.length){
          let c=i*2+1;
          if(heap[c+1]?.f<heap[c].f)c++;
          if(last.f<=heap[c].f)break;
          heap[i]=heap[c];i=c;
        }
        heap[i]=last;
      }
      return next;
    }
    dist[start]=0;push(start,0);
    while(heap.length){
      const {i,d}=pop();
      if(d>dist[i])continue;
      if(i===end){
        const points=[[X,Z]];
        for(let j=end;;j=prev[j]){
          points.push([px(j),pz(j)]);
          if(j===start)break;
        }
        return {X,Z,points};
      }
      for(const [j,cost] of edges(i))if(d+cost<dist[j]){
        prev[j]=i;dist[j]=d+cost;
        push(j,dist[j]);
      }
    }
    return null;
  }
  function waypoint(a,b){
    const x=a.x-x0,z=a.z-z0,X=b.x-x0,Z=b.z-z0;
    if(clear(x,z,X,Z))return b;
    let route=routes.get(a);
    if(!route||hypot(X-route.X,Z-route.Z)>.8||!clear(x,z,...route.points.at(-1))){
      route=search(x,z,X,Z);if(!route)return null;
      routes.set(a,route);
    }
    const points=route.points;
    while(points.length>1&&clear(x,z,...points.at(-2)))points.pop();
    const [u,v]=points.at(-1);
    return {x:u+x0,z:v+z0};
  }


  // The broadside rolls across the entire accessible width. Each advancing
  // crest and each fan salvo owns a separate damage token. Intercepting a
  // crest during a roll crosses it safely, even when the roll ends inside it.
  function spray(m,cast,ctx){
    const chief=m.site.isBoss,s=cast.index++,spread=chief?4+m.wave:3;
    // The table specifies the whole telegraphed attack. Later phases add
    // more chances to clip the player, without multiplying the entire hit.
    const power=m.site.power*m.site.heavyMult/cast.count;
    const angle=cast.angle+(s%2?.091:0),token={spent:false};
    for(let i=-spread;i<=spread;i++)ctx.bullet(m,angle+i*(chief?.184:.236),power,false,token);
    m.neBurst=ctx.state.time;
    ctx.fx("ring",m.x,m.z,{radius:chief?2.52:1.23,color:chief?"#8cefff":"#cd9dff",life:.26});
  }
  function telegraph(m,w){
    if(m.site.isBoss){
      const sweep=m.step%2===0;
      w.label=sweep?"潮汐横扫 · 迎浪翻滚":"连环水刃 · 横移";
      if(sweep){
        const yaw=(m.step%4===0?.33:-.33);
        w.crest={x:w.x,z:w.z,dx:sin(yaw),dz:cos(yaw),offset:-13.5};
      }
    }else if(m.site.skin==="jelly")w.label="电浆扇射";
    else w.label=m.site.skin==="hunter"?"骨叉突进":"重钳震地";
  }
  const combat={
    reset(m){
      m.neCast=null;m.neBurst=-10;
    },
    disengage(m){m.neCast=null;m.neBurst=-10;},
    tick(m,dt,ctx){
      const now=ctx.state.time;
      // No delayed salvos survive a BREAK, disengagement or return home.
      if(m.broken>0)m.neCast=null;
      if(m.warn&&!m.warn.label)telegraph(m,m.warn);
      const cast=m.neCast;
      if(!cast)return false;
      const elapsed=now-cast.at;
      if(cast.crest){
        const wave=cast.crest;
        const before=wave.offset;
        wave.offset=-13.5+elapsed*23;
        const a=ctx.p.x-wave.x,b=ctx.p.z-wave.z,along=a*wave.dx+b*wave.dz;
        if(!cast.spent&&abs(a*wave.dz-b*wave.dx)<=29&&along>=before-.62&&along<=wave.offset+.62){
          ctx.hurt(m.site.power*m.site.heavyMult,null,m);
          cast.spent=true;
          ctx.fx("ring",ctx.p.x,ctx.p.z,{radius:1.45,color:"#a4fcff",life:.36});
        }
        if(wave.offset>25)m.neCast=null;
      }else{
        while(cast.index<cast.count&&elapsed>=cast.index*cast.interval)spray(m,cast,ctx);
        if(cast.index===cast.count)m.neCast=null;
      }
      return true;
    },
    attack(m,w,ctx){
      if(!m.site.ranged)return false; // fork rush and pincer impact use the shared movement path
      const at=ctx.state.time;
      if(w.crest){
        m.neCast={at,crest:w.crest,spent:false};
        m.neBurst=at;
        ctx.fx("ring",m.x,m.z,{radius:4.5,color:"#5aeeff",life:.46});
      }else{
        const angle=Math.atan2(w.x-m.x,w.z-m.z);
        const cast=m.neCast={at,angle,index:0,count:m.site.isBoss?3+m.wave:2,interval:m.site.isBoss?.215:.34};
        spray(m,cast,ctx);
      }
      return true;
    },
    kill(m){m.neCast=null;},
    status(m){
      if(m.broken>0||!m.aggressive)return "";
      if(m.neCast?.crest)return "潮汐横扫";
      if(m.neCast)return m.site.isBoss?"连环水刃":"电浆扇射";
      return "";
    }
  };
  // Ambient surge runs on world time, separately from the ray's damaging attack.
  function sheltered(x,z){
    return deckAt(x,z)||galleryRise(x,z)>1||reefs.some(([a,b])=>hypot(x-a,z-b)<2.45);
  }
  function current({state,p,move},dt){
    const phase=state.time%12,x=p.x-x0,z=p.z-z0;
    const active=!state.defeated[gate]&&phase>=6&&phase<11.5&&abs(x-165)<56&&z< -72;
    state.tide=active?{x:165,z:-104-(phase-6)*12}:null;
    if(!active||abs(x-165)>29||abs(z-state.tide.z)>1.55||p.roll||sheltered(x,z))return;
    move(p,0,-7.5*dt);
  }
  return {fieldLaw:()=>"wet",current,sheltered,reefs,id:"north-ebisdo",name:"北埃比斯度",icon:"北",portraitWidth:19.5,portraitMinHeight:30,x:x0,z:z0,rx,rz,gate,camp,
    text:"避风石埠起行，穿过雨中的水货栈市。循古庭石柱登上逆流阶地，在东北高崖迎击沧渊龙鳐。",
    places:[["南口避风石埠",-151,152],["水货栈桥港",-134,25],["浸水古庭",21,29],["逆流阶地",11,-107],["水幕裂口",168,-155]],
    sites,waypoints,forges,npcs,encounters,trails,height,obstacles,contains:groundAt,blocked,clear,waypoint,combat,
    landscape:{decks,decor,coast,roadDistance,tideLevel,deckAt,banks,arcade,trade,galleryRise,canals,flows,wallPath,rainfall}};
})();
globalThis.GrandeWorld?.register(globalThis.GrandeRegion);
