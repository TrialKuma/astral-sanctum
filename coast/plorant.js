"use strict";

// One survey feeds the atlas, collision queries, encounter routes and the streamed 3D district.
// Everything below is in local metres. The campaign adds the region's origin once at import.
globalThis.GrandeRegion = (() => {
  const {abs,atan2,cos,sin,PI,hypot,min,max,round,floor}=Math;
  const [x0,z0]=globalThis.GrandeWorld?.origins.plorant||[680,350],rx=210,rz=180,tau=2*PI,gate="pl-giant";
  const camp=[151,-62],star=[-101,-83],square=[0,-8],pit=[49,93],core=[-122,101];
  const college="博洛伦特纳大学院";
  const waypoints=[
    ["pl-east","东境紫雾街",155,-65],["pl-bazaar","三陆大集市",22,9],["pl-college",college,-126,-72],
    ["pl-mine","浅层矿口",...pit],["pl-altar","核心祭坛",-101,110]
  ].map(([id,name,x,z],i)=>({id,name,x,z,camp:i===0}));
  const forges=[{id:"pl-forge",name:"星盘切晶台",x:14, z:10}];
  const places=[["东境紫雾街区",142,-72],["三陆魔导大集市",...square],[college,...star],
    ["观星长廊",-57,-62],["采掘斜井",8,66],["浅层矿口",47,105],["魔晶菌溶洞",-49,107],["深层核心",...core]];
  const portrait="./coast/assets/haart-portrait.webp";
  const npcs=[
    {id:"pl-door",name:"院长办公室",x:-132,z:-85,lines:[
      ["pl-door","『院长亲启：魔法部主任说学院里哪儿来的院长？所以本周例会也替您一并取消了。』"],
      ["haart","……主任难得办件人事。门上的晶就留着吧，正好省得有人敲门。","relieved"],
      ["ric","不巧，敲门的人已经站你背后了。","wry"],
      ["knibbs","哈哈，我就说在办公室门口蹲守准能逮着正主！哈特院长，别来无恙啊？","dare"],
      ["haart","……你们俩怎么凑一块儿跑博洛伦来了？先说好，联合工会的公文找主任盖章，别塞给我。","weary"],
      ["ric","不是公文，是你家三号废井的封条——昨晚刚在尼布斯拉姆的钟楼顶上炸了一箱。","dry"],
      ["haart","……我就知道。后山采掘斜井被人撬了，底下的大家伙这会儿正闹腾得整座山都在抖。","concern"],
      ["haart","既然两位自己送上门，那就搭把手跟我下一趟井。赶在主任发现之前把底下摁住，算我欠你们一顿茶。","resolve"]
    ]},
    {id:"pl-ledger",name:"矿工交班簿",x:45,z:98,lines:[
      ["pl-ledger","『夜班急记：井底那尊老石像吸饱了碎晶，越剥壳跑得越快。等它胸口两面晶核露出来，紫面得拿钝器硬砸，青面得用术法灌满，各中三下才能让它彻底散架。』"],
      ["knibbs","听见没？硬家伙和法术得轮着招呼，看来咱仨谁都偷不了懒。","wry"],
      ["haart","少废话，早点敲完早点上去喘口气，这井底的粉味呛得我头疼。","dry"]
    ]}
  ];
  const events=[
    {id:"pl-rising",x:151,z:-62,radius:6,lines:[
      ["haart","……昨晚窗沿上还只有指甲盖大的一点晶簇，一觉睡醒，连街口导魔灯都快包成紫石头了。","weary"],
      ["haart","矿道那头肯定又有人乱动封条。趁学院主任还没带着一摞表格堵门，先去集市看一眼矿车。","dry"]
    ]},
    {id:"pl-air",x:-85,z:-72,radius:7,lines:[
      ["haart","过了净雾阵，风里总算没那股呛人的紫粉味了。","relieved"],
      ["haart","先回办公室门口瞄一眼，要是没公文就回去补半个钟头觉。","wry"]
    ]}
  ];
  const smooth=(a,b,v)=>{const k=min(1,max(0,(v-a)/(b-a)));return k*k*(3-2*k);};
  function terrace(x,z){return smooth(12,65,-.74*x-.68*z-14)*smooth(28,-43,x)*smooth(27,-30,z);}
  function depth(x,z){return smooth(36,111,z-.094*x+5*sin(.033*x));}
  function height(x,z){
    const high=terrace(x,z),low=depth(x,z);
    return 17.2+11.8*high-14.5*low+(.19+.18*low)*(sin(.052*x+.038*z)+.66*cos(.085*z-.04*x));
  }
  const trails=[
    [camp,[142,-47],[123,-36],[94,-27],[69,-14],[44,-9],[23,-5],[14,8],[0,12],[-14,8],[-21,-8]],
    [[142,-47],[142,-20],[154,3],[143,25],[111,39],[86,30],[69,-14]],
    [[94,-27],[88,-54],[99,-82],[123,-96],[143,-77],camp],
    [[123,-36],[110,-60],[99,-82],[73,-110],[47,-92],[60,-58],[44,-9]],
    [[23,-5],[14,-23],[0,-29],[-16,-22],[-21,-8],[-45,-19],[-70,-44],[-85,-72],star],
    [[0,12],[-5,31],[-31,39],[-50,20],[-45,-19]],
    [[0,-29],[9,-55],[29,-70],[60,-58]],
    [[-21,-8],[-34,-46],[-57,-62],[-85,-72]],
    [[-85,-72],[-96,-64],[-116,-65],[-126,-72],[-132,-85],[-121,-100],[-101,-102],[-85,-96],[-85,-72]],
    [[-126,-72],[-144,-57],[-159,-34],[-136,-8],[-100,-18],[-70,-44]],
    [[-116,-65],star,[-85,-96],[-57,-113],[-34,-101],[-39,-77],[-57,-62]],
    [[-100,-18],[-101,19],[-70,37],[-50,20]],
    [[14,8],[22,27],[14,47],[-4,58],[17,75],[41,81],pit],
    [[86,30],[78,61],[62,74],pit,[30,119],[2,130],[-30,125],[-57,111],[-78,103],[-101,110],core],
    [[17,75],[-11,92],[-42,81],[-62,87],[-78,103]],
    [[-11,92],[2,130]], [[-42,81],[-57,111]],
    [[-31,39],[-57,56],[-62,87]], [[-101,19],[-131,34],[-146,60],[-137,85],core]
  ];

  // SITES. Points are authored in stable local coordinates. Keep the first four
  // names even when the paths are retouched so campaign imprints remain valid.
  const survey=[
    [-122,101],[119,-34],[0,12],[-85,-72],[-154.5,-38],[-150.5,-25.5],[-150,-51],[-148,-63.5],[-145,52],
    [-144.5,62.5],[-144,73],[-143,-14],[-140.5,-56.5],[-138.5,63.5],[-135.5,-66],[-135.5,-5.5],[-134.5,51],[-133.5,-16],
    [-133,-76],[-130.5,76],[-130,41.5],[-129.5,89],[-128.5,-6],[-128,-86],[-125.5,31],[-124.5,88],[-124,-98],
    [-123,-74.5],[-123,-16],[-120.5,20],[-120,-88.5],[-117.5,-7],[-116,-99],[-115.5,-63.5],[-114.5,112.5],[-114,17.5],
    [-114,29.5],[-112.5,5],[-111.5,-76.5],[-110.5,-89.5],[-109,-53.5],[-108.5,123.5],[-105,-65.5],[-104.5,-10],[-104,113.5],
    [-101.5,12],[-101,-100],[-101,0],[-100.5,-19.5],[-99,103.5],[-98,-89.5],[-97.5,23],[-95.5,-29.5],[-94.5,-70.5],
    [-94,-92.5],[-93.5,34.5],[-91.5,111.5],[-90.5,-82],[-89.5,-61.5],[-89.5,22.5],[-89,-21],[-87,100.5],[-85.5,-93],
    [-85.5,-31.5],[-82,29.5],[-81.5,-103.5],[-80.5,-43.5],[-79.5,109.5],[-76.5,-56.5],[-75.5,-94],[-75,41.5],[-74.5,99.5],
    [-72.5,-44.5],[-71.5,-66.5],[-70,-104],[-70,32],[-68,-55],[-67.5,107.5],[-66.5,-114],[-64,-102.5],[-64,41],
    [-64,101],[-62.5,77.5],[-62.5,119.5],[-62,90.5],[-61.5,-41],[-60.5,-112.5],[-60.5,53],[-59.5,64.5],[-58,110],
    [-57.5,-63.5],[-57,-51.5],[-57,89.5],[-55.5,36],[-54,-32],[-53.5,24.5],[-53,-115.5],[-53,-103],[-52.5,49],
    [-52,80],[-51,-55.5],[-50.5,11.5],[-48,92.5],[-47,60.5],[-46.5,-104.5],[-46.5,-25],[-46.5,-1.5],[-46,-44],
    [-45.5,111.5],[-45,-68],[-44,10],[-44,49],[-43,-80.5],[-43,-56],[-42,101],[-41.5,-115],[-41,-13],
    [-40,-92],[-40,0.5],[-40,36],[-40,124],[-39.5,-103],[-39,74.5],[-38,22.5],[-37,113.5],[-36.5,86],
    [-35.5,-44.5],[-33,43.5],[-32.5,33],[-32,84],[-29,-19],[-29,97],[-28.5,-32.5],[-26.5,86.5],[-25.5,117.5],
    [-24,128.5],[-22,-11.5],[-22,96.5],[-20,138],[-19.5,42.5],[-19,85],[-18.5,125],[-17.5,-24.5],[-15.5,31.5],
    [-15,-3],[-13.5,-12.5],[-13.5,94],[-12.5,114.5],[-12,52],[-8.5,39],[-8,-22.5],[-7.5,5],[-7.5,105.5],
    [-7.5,124],[-7,15.5],[-4.5,94],[-3.5,-34.5],[-1.5,82],[-1,132],[0,23],[2,-43.5],[2.5,121],
    [4,68],[4.5,81],[5,56],[5,133],[5.5,93],[8,46],[9,-34.5],[9.5,120],[11,-18],
    [11,6.5],[12,-4.5],[13,55.5],[13.5,-45.5],[14,68.5],[16,30],[16.5,-58.5],[16.5,17],[17,129],
    [17.5,42.5],[18,-8],[20,78.5],[20.5,-68.5],[21.5,116],[22.5,66],[25,0.5],[25.5,-79],[29,-12],
    [29,76.5],[29,124],[29.5,-69.5],[31,-58.5],[34,113],[34.5,-71.5],[36.5,-2],[36.5,88],[38.5,101],
    [40.5,-15],[42,-60],[42.5,88],[43,-70.5],[48,-6.5],[48,85],[48.5,-93],[48.5,-79.5],[49,-30],
    [50,96.5],[50.5,-17],[51.5,-69.5],[53.5,-81],[54.5,-33],[55.5,92.5],[56,-21.5],[57,-94],[57.5,-57.5],
    [58.5,-46.5],[60,81],[61,-9.5],[61.5,-106.5],[64.5,-19.5],[64.5,68.5],[66.5,-116],[67.5,-103],[67.5,-8.5],
    [68.5,56],[71.5,-18],[72.5,-112],[75,-6.5],[75,67],[76.5,5],[78.5,40.5],[79.5,54],[80,-102],
    [84,16.5],[84.5,49.5],[85.5,38.5],[87,-30.5],[87.5,-91.5],[88.5,-18],[89.5,-56],[90,28.5],[91,-43.5],
    [92.5,-31],[93,-69.5],[94.5,-81.5],[99,-39.5],[99,-28],[100,-83],[100.5,34],[101.5,-69.5],[104,-40],
    [104,-28.5],[104.5,21],[105,-93],[108,45],[108.5,-58.5],[110.5,-29.5],[112,32],[112.5,-85.5],[114.5,-46.5],
    [115.5,-96],[118,-86],[118,-21.5],[121,-97.5],[123.5,33.5],[127,-88.5],[128,20.5],[130,33.5],[131,44],
    [132.5,-52.5],[133.5,-41.5],[134.5,-81.5],[135.5,23.5],[136,34.5],[138.5,-53.5],[138.5,-40.5],[141,-72.5],[143.5,-28],
    [147,9.5],[148.5,-63.5],[148.5,-16],[148.5,-2.5],[149,22.5],[151,-50.5],[153,-74.5],[153,10],[156,-61.5]
  ];
  const skins={
    moth:["ray","ray","荧晶夜蛾","wind","fan"],
    toad:["crab","crab","孢囊跳菌","dark","slam"],
    guard:["shell","brute","岩晶行者","earth","slam"],
    golem:["keeper","brute","博洛伦魔晶巨人","earth","boss_bell"]
  };
  const keySites=[
    {id:gate,skin:"golem",name:"博洛伦魔晶巨人",hp:1880,poise:168,power:16,isBoss:true,loot:"focus",amount:2,
      size:2.12,reach:12.8,interval:1.52,warning:1.36,heavyMult:2.37,heavyCd:4.8,ranged:true,labelHeight:5.54},
    {id:"pl-haze",skin:"toad",name:"菌幕守卫·紫伞",hp:298,poise:45,power:8,unlockSkill:3,loot:"bud",amount:2,size:1.65},
    {id:"pl-scales",skin:"moth",name:"走私者的金翅蛾",hp:416,poise:63,power:10,unlockSkill:4,loot:"mana",amount:4,size:1.58},
    {id:"pl-orbit",skin:"guard",name:"星庭守门人",hp:608,poise:79,power:11,unlockSkill:5,loot:"focus",amount:2,size:1.36}
  ];
  const encounters=[
    {id:"pl-haze",after:[["haart","连地表浅层的孢囊都被惊出来了……看来底下撬得不轻。","thoughtful"]]},
    {id:"pl-scales",after:[["haart","嘴里衔的果然是三号废井的封存晶石。有人把后山斜井的锁给开了。","concern"]]},
    {id:"pl-orbit",after:[["haart","连星庭守卫的识别指令都被人改过了……前面就是下采掘斜井的矿口。","thoughtful"]]},
    {id:gate,before:[
      ["haart","它靠吸收碎晶长出石壳。先用术法染红韧性，再用普攻打碎外壳。","resolve"],
      ["ric","等胸口两面核心露出来，普攻和术法各招呼三下——动手！","urgent"]
    ],after:[
      ["knibbs","好险，总算没让这大块头顺着斜井爬上集市。快看暗格里这张发货单——『避风石埠，子时渡船交割母匣』！","relieved"],
      ["ric","避风石埠在北埃比斯度，贴着外海水幕的边港。原来他们从博洛伦偷废晶，是为了去北岸配刚出水幕的活体水货。","thoughtful"],
      ["haart","……单子上写的最后一枚学院封禁晶核还在他们船上。那东西流出去，我就真没法睡安稳觉了。","concern"],
      ["knibbs","那就一块儿跑趟北港！正好听说北埃比斯度的水货全大陆最新鲜，截完船顺道尝个鲜。","dare"],
      ["haart","淋雨的路程算工伤。快走，赶在渡船拔锚前截住他们。","weary"]
    ]}
  ];
  const harvest={cluster:"野生紫晶簇",crate:"孢子培养木箱",vessel:"魔导蒸馏罐"};
  const safe=[[...camp],...waypoints.map(a=>[a.x,a.z]),...forges.map(a=>[a.x,a.z]),...npcs.map(a=>[a.x,a.z])];
  const hunters=keySites.map((s,i)=>survey[i]);
  let seed=9093;
  function random(){return (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;}
  // One payout per cleared site. The same stock recurs in all four districts.
  // Numbered exceptions refer to the survey IDs, independent of the enemy table.
  const stock={salt:1,bud:1,mana:2,focus:1,dew:1};
  const prizes={
    salt:{16:3,23:2,37:3,70:3,85:2,87:2,99:2,118:3,162:2,167:2,185:3,208:2,221:2,224:3,267:2},
    bud:{10:4,19:2,35:2,44:4,52:3,77:2,84:2,98:3,152:3,179:4,210:2,232:2,266:2,271:2},
    mana:{5:6,42:8,49:4,67:4,107:8,128:9,133:8,134:4,150:9,155:6,180:4,240:4,253:4,254:4,275:6},
    focus:{28:6,46:2,56:3,62:2,66:3,74:5,75:4,95:4,96:2,176:5,197:2,242:2,269:3}
  };
  const sites=survey.map(([x,z],i)=>{
    const stage=depth(x,z)>.38?3:terrace(x,z)>.45?2:x<66?1:0;
    const fixed=keySites[i],nearStart=hypot(x-camp[0],z-camp[1])<24;
    const wild=!fixed&&!safe.some(([u,v])=>hypot(u-x,v-z)<12.25)&&
      !hunters.some(([u,v])=>hypot(u-x,v-z)<(u===core[0]?25:16.75))&&random()<.51;
    const prize=["salt","bud","focus","mana","bud","salt","bud","salt","mana","bud","salt","focus","bud","dew"];
    const loot=nearStart?["salt","bud","mana"][i%3]:prize[floor(random()*prize.length)];
    const amount=prizes[loot]?.[i]??stock[loot];
    const id="pl-"+i;
    if(fixed||wild){
      if(wild)hunters.push([x,z]);
      const skin=fixed?.skin||(["moth","toad","guard"][(i+stage)%3]);
      const [type,kind,name,element,pattern]=skins[skin];
      const size=fixed?.size||(.92+.09*stage);
      const tall=skin==="moth"?2.93:skin==="guard"?2.43:1.74;
      return {id,x,z,type,kind,name,skin,element,pattern,size,labelHeight:tall*size,loot,amount,
        hp:[75,131,180,230][stage]+i%5*7,poise:[27,34,44,51][stage],power:5+2*stage,
        impact:skin==="moth"?"pierce":"blunt",interval:1.35,heavyMult:1.88,warning:.74,
        leader:!!fixed&&!fixed.isBoss,...fixed};
    }
    const skin=loot==="dew"?"vessel":loot==="mana"||loot==="focus"?"cluster":
      ["vessel","crate","cluster","crate","cluster"][(i+stage)%5];
    const size=.84+.33*random();
    return {id,x,z,type:"crystal",kind:"crystal",name:harvest[skin],skin,resource:true,
      labelHeight:size*(skin==="crate"?1.62:1.54),hp:[85,145,220,300][stage]+i%3*10,loot,amount,
      power:0,poise:0,size,element:"none"};
  });


  // Three roaming elites of each affinity replenish skill materials between
  // the four story encounters. Keep their patrols away from the starting room.
  const elitePoints=[];
  for(const [skin,rank] of [["moth","星粉"],["toad","寄生"],["guard","棱镜"]]){
    const hunts=sites.filter(s=>s.skin===skin&&!s.leader&&hypot(s.x-camp[0],s.z-camp[1])>32);
    for(const anchor of [[91,-49],[-78,-49],[-38,103]]){
      const [x,z]=anchor;
      hunts.sort((a,b)=>hypot(a.x-x,a.z-z)-hypot(b.x-x,b.z-z));
      const hunt=hunts.find(s=>!s.elite&&elitePoints.every(a=>hypot(s.x-a.x,s.z-a.z)>23));
      if(!hunt)continue;
      elitePoints.push(hunt);
      hunt.name=rank+"·"+hunt.name;hunt.elite=true;hunt.amount=0;
      if(["pl-108","pl-137","pl-157"].includes(hunt.id))hunt.eliteReward="metal";
      else if(hunt.id==="pl-256"||hunt.id==="pl-113")hunt.coreSlot=0;
      else if(hunt.id==="pl-215")hunt.coreSlot=1;
      else if(hunt.id==="pl-105")hunt.coreSlot=2;
      hunt.size*=1.23;hunt.labelHeight*=1.23;
      hunt.hp=round(1.46*hunt.hp);hunt.poise+=12;hunt.power+=1;
    }
  }

  const lots=[],sectors=new Map(),links=[],edges=[];
  const sector=(x,z)=>floor(x/16)*64+floor(z/16);
  function segment(x,z,X,Z,r){
    const dx=X-x,dz=Z-z,len=hypot(dx,dz);
    return {x,z,dx,dz,len,r,u:dx/len,v:dz/len};
  }
  function distance(t,x,z){
    const f=max(0,min(t.len,(x-t.x)*t.u+(z-t.z)*t.v));
    return hypot(t.x+t.u*f-x,t.z+t.v*f-z);
  }
  for(const line of trails)for(let i=1;i<line.length;i++)
    edges.push(segment(...line[i-1],...line[i],3.7));
  // Protect sightlines on the 15-degree game camera and the north-up chart.
  const cs=cos(PI/12),sn=sin(PI/12);
  for(let i=0;i<survey.length;i++)for(let j=i+1;j<survey.length;j++){
    const [x,z]=survey[i],[u,v]=survey[j],a=u-x,b=v-z,d=hypot(a,b);
    if(d<10||d>16.35||abs(a*cs-b*sn)>8.05||abs(a)>8.05||abs(a*sn+b*cs)>13.6||abs(b)>13.6)continue;
    links.push(segment(x,z,u,v,1.4));
  }
  const reserved=[...edges,...links];
  for(const [x,z] of survey){
    let line,best=Infinity;
    for(const e of edges){const d=distance(e,x,z);if(d<best){best=d;line=e;}}
    if(best>1){
      const t=max(0,min(line.len,(x-line.x)*line.u+(z-line.z)*line.v));
      reserved.push(segment(x,z,line.x+t*line.u,line.z+t*line.v,1.15));
    }
  }
  for(const e of edges){
    const n=Math.ceil(e.len/1.2);
    for(let i=0;i<n;i++){
      const x=e.x+e.dx*i/n,z=e.z+e.dz*i/n;
      const eyes=[];
      for(const [u,v] of survey){
        const a=u-x,b=v-z;
        if(abs(a)>9.58||abs(b)>13.62||abs(a*cs-b*sn)>9.58||abs(a*sn+b*cs)>13.62)continue;
        eyes.push({u,v,d:a*a+b*b});
      }
      eyes.sort((a,b)=>a.d-b.d);
      for(const {u,v,d} of eyes.slice(0,2))if(d>12)reserved.push(segment(x,z,u,v,.76));
    }
  }
  function rect(x,z,w,d,yaw=0,pad=.32,corner=0){
    return {x,z,w:w/2+pad,d:d/2+pad,c:cos(yaw),s:sin(yaw),corner};
  }
  function cuts(r,x,z,u,v,pad=0){
    const a=(x-r.x)*r.c-(z-r.z)*r.s,b=(x-r.x)*r.s+(z-r.z)*r.c;
    const dx=(u-x)*r.c-(v-z)*r.s,dz=(u-x)*r.s+(v-z)*r.c;
    const w=r.w+pad,d=r.d+pad;
    const midX=a+dx*.5,midZ=b+dz*.5;
    if(abs(midX)>=w+abs(dx)*.5||abs(midZ)>=d+abs(dz)*.5)return false;
    // The academy towers and mushroom stems have chamfered bases. Include
    // both diagonal axes for movement and line of sight at their corners.
    if(r.corner){
      const reach=w+d-r.corner;
      if(abs(midX+midZ)>=reach+abs(dx+dz)*.5||abs(midX-midZ)>=reach+abs(dx-dz)*.5)return false;
    }
    return abs(a*dz-b*dx)<=w*abs(dz)+d*abs(dx)-r.corner*min(abs(dx),abs(dz));
  }
  // Leave space between the canopies when assigning lots, but collide with
  // the actual feet of a stall, the stem of a fungus or the trunk of a tree.
  const obstacles=[],envelopes=[];
  function addWall(lot,b=lot){
    envelopes.push(lot);
    obstacles.push(b);
    indexWall(b);
  }
  function indexWall(b){
    const r=hypot(b.w,b.d);
    for(let i=floor((b.x-r)/16);i<=floor((b.x+r)/16);i++)
      for(let j=floor((b.z-r)/16);j<=floor((b.z+r)/16);j++){
        const cell=i*64+j;if(!sectors.has(cell))sectors.set(cell,[]);
        sectors.get(cell).push(b);
      }
  }
  const outside=(x,z)=>(x/rx)**2+(z/rz)**2>=.993**2;
  function blocked(x,z){
    if(outside(x,z))return true;
    const rows=sectors.get(sector(x,z));if(!rows)return false;
    for(const b of rows)if(cuts(b,x,z,x,z))return true;
    return false;
  }
  function clear(x,z,X,Z){
    if(outside(x,z)||outside(X,Z))return false;
    for(let i=floor(min(x,X)/16);i<=floor(max(x,X)/16);i++)
      for(let j=floor(min(z,Z)/16);j<=floor(max(z,Z)/16);j++){
        const rows=sectors.get(i*64+j);if(!rows)continue;
        for(const b of rows)if(cuts(b,x,z,X,Z))return false;
      }
    return true;
  }
  function canPlace(b,pad=0,except=null){
    const {x,z}=b,r=hypot(b.w,b.d)+pad;
    if(outside(abs(x)+r,abs(z)+r)||hypot(x-core[0],z-core[1])<17+r)return false;
    if(safe.some(([u,v])=>hypot(x-u,z-v)<r+3.5))return false;
    for(const o of envelopes)if(o!==except&&cuts(o,x,z,x,z,r*.88+.35))return false;
    for(const q of reserved){
      if(abs(q.x-x)>abs(q.dx)+r+q.r||abs(q.z-z)>abs(q.dz)+r+q.r)continue;
      if(cuts(b,q.x,q.z,q.x+q.dx,q.z+q.dz,q.r+pad))return false;
    }
    return true;
  }
  function lot(kind,x,z,w,h,d,yaw=0,options={}){
    lots.push({kind,x,z,w,h,d,yaw,...options});
  }
  // Stone foundations are buried to the lowest point under each facade.
  function foundation(x,z,w,d,a){
    const c=cos(a),s=sin(a);let hi=-Infinity,lo=Infinity;
    for(const dx of [-w*.48,0,w*.48])for(const dz of [-d*.48,0,d*.48]){
      const h=height(x+c*dx+s*dz,z-s*dx+c*dz);
      lo=min(lo,h);hi=max(hi,h);
    }
    return {lo:lo-.11,hi};
  }
  function building(id,x,z,w,d,h,a,crown,front=a){
    // Keep the original scatter envelope so turning a shop to face a new
    // road cannot re-roll the remainder of the district.
    const envelope=rect(x,z,w*.95,d*.95,a);
    const corner=id==="tower" ? .14*min(w,d) : 0;
    const wall=corner||a!==front ? rect(x,z,w*.95,d*.95,front,.32,corner) : envelope;
    addWall(envelope,wall);
    const {lo,hi}=foundation(x,z,w,d,front);
    const level=hi+h;
    lot(id,x,z,w,level-lo,d,front,{y:lo});
    const width=w*(id==="tower"?1.14:1.19);
    lot(id==="tower"?"spire":"roof",x,z,width,crown,d/w*width,front,{y:level-.23});
  }


  // A scaffold, canopy and display belong to the same shop but are separate casts.
  function stall(x,z,w,d,a,index) {
    const {lo,hi}=foundation(x,z,w,d,a);
    const variant=index%4;
    const u=sin(a),v=cos(a),cx=x+.26*d*u,cz=z+.26*d*v;
    const counter=foundation(cx,cz,w*.84,d*.57,a);
    addWall(rect(x,z,w*.91,d*.8,a),rect(x+.035*d*u,z+.035*d*v,w*.94,d*1.02,a,.24));
    lot("stall",x,z,w,3.56+hi-lo,d,a,{y:lo,variant});
    // The downhill edge of the table can be over a metre below the rear
    // awning posts. Seat it on its own footprint, keeping the top level.
    lot("counter",cx,cz,w*.84,1.95+.8*(counter.hi-counter.lo-.11),d*.57,a,{y:counter.lo,variant});
    for(const i of [-1,0,1]){
      const u=.61*d*sin(a)+.295*w*i*cos(a),v=.61*d*cos(a)-.295*w*i*sin(a);
      lot("lantern",x+u,z+v,.37,.618,.37,a,{y:hi+2.2+.21*abs(i),variant,motion:.091});
    }
  }
  function prop(kind,x,z,w,h,d,a=0,motion=0,variant=0) {
    const wall=rect(x,z,w,d,a);
    if(!canPlace(wall))return false;
    // The scanned mushroom's cap is much wider than the stem. At foot
    // height the stem spans 61% by 64% of the normalized mesh.
    addWall(wall,kind==="pillar"?rect(x,z,w*.62,d*.65,a,.32,.14*min(w,d)):wall);
    lot(kind,x,z,w,h,d,a,{motion,variant,y:foundation(x,z,w,d,a).lo});
    return true;
  }
  function arcade(x,z,w,h,d,a,base,halo=0) {
    for(const i of [-1,1]){
      const u=x+cos(a)*i*w*.414,v=z-sin(a)*i*w*.414;
      if(!halo)addWall(rect(u,v,w*.15,d*.97,a));
    }
    lot("arcade",x,z,w,h,d,a,{y:base,motion:halo});
  }
  // Star court, main tower, office. The playable door is the threshold on the south side.
  building("tower",-101,-114,14,14,22,0,17);
  building("tower",-135.95,-90.4,7.3,7.3,9.6,.631,8.6);
  lot("cluster",-133.85,-87.64,1.11,1.2,.72,.631,{y:height(-133.85,-87.64)-.1});
  for(let i=0;i<4;i++){
    const x=-82+7.7*i,z=-72+2.72*i,a=-.339;
    arcade(x,z,8.36,5.78,1.64,a,height(x,z)+5.94,.23);
    for(const side of [-1,1]) {
      const u=x+side*1.73,v=z-side*4.92;
      prop("rail",u,v,6.7,1.65,.94,a);
    }
  }
  // The ring of piers carries the astrolabe dome. Leave the eight entrances hollow.
  const arcadeY=height(...square)-.24;
  for(let i=0;i<8;i++){
    const t=tau*i/8;
    arcade(7.74*sin(t),square[1]+7.74*cos(t),6.42,5.24,1.3,t,arcadeY);
    for(let j=0;j<3;j++){
      const a=t+j*tau/24,d=j?.16:.09;
      lot("lantern",7.73*sin(a),square[1]+7.73*cos(a),.59,.97,.59,a,
        {y:arcadeY+3.42-d,motion:.123,variant:j});
    }
  }
  lot("dome",0,square[1],19.8,6.3,19.8,0,{y:arcadeY+4.94});
  // Park beside the ledger with the wheels parallel to the pit road.
  const cartX=41.65,cartZ=95.31,cartYaw=atan2(26,19);
  lot("wagon",cartX,cartZ,2.16,1.49,1.17,cartYaw,{y:foundation(cartX,cartZ,2.16,1.17,cartYaw).lo});
  addWall(rect(cartX,cartZ,2.16,1.17,cartYaw,.18));
  // Reserve the lanes and all target pairs before placing any scenery.
  // Street frontages are tangent to each lane, facing the pedestrian.
  const rows=[];
  for(const e of edges)for(const side of [-1,1]){
    const a=atan2(side*e.v,-side*e.u);
    for(let d=1+random()*5;d<e.len;d+=5.6+random()*2.85){
      const x=e.x+d*e.u,z=e.z+d*e.v;
      rows.push({x,z,a,k:random()});
    }
  }
  rows.sort((a,b)=>a.k-b.k);
  for(const {x,z,a,k} of rows){
    const university=terrace(x,z)>.55;
    const mine=depth(x,z)>.36;
    const bazaar=!university&&!mine&&hypot(x,z+8)<56;
    const tower=university&&random()<.42;
    const u=sin(a),v=cos(a);
    const w=mine?4+random()*3.9:bazaar?4.7+random()*1.95:7.4+random()*3.3;
    const d=mine?w*.93:bazaar?3.64:w*(tower?.97:.72);
    const behind=4.97+d*.5+random()*2.57;
    const X=x-behind*u,Z=z-behind*v;
    if(!canPlace(rect(X,Z,w,d,a),.18))continue;
    if(mine){
      const h=w*(1.26+.51*random());
      prop("pillar",X,Z,w,h,d,a,0,k>.6?1:0);
    }else if(bazaar){
      stall(X,Z,w,d,a,round(26*k));
    }else if(tower)building("tower",X,Z,w,d,11.3+random()*4,a,9.42+3.56*random());
    else{
      const h=(university?5.8:4.1)+1.8*random();
      building("house",X,Z,w,d,h,a,w*.67);
      const x1=X+d*.35*u+w*.33*v,z1=Z+d*.35*v-w*.33*u;
      if(!university)lot("cluster",x1,z1,1.81,2.4,1.85,a,{y:foundation(X,Z,w,d,a).hi+h-.4,variant:1,roofTrim:true});
    }
  }
  for(const {x,z,a,k} of rows){
    const mine=depth(x,z)>.36,uni=terrace(x,z)>.55;
    const X=x-(4.39+k)*sin(a),Z=z-(4.39+k)*cos(a);
    if(random()<.29&&prop("lamp",X,Z,.87,mine?2.57:3.77,.87,a,0,mine?1:0))continue;
    if(!uni&&random()<.23&&prop("wagon",X-sin(a),Z-cos(a),2.56,2.16,2.22,a))continue;
    if(mine&&random()<.6)prop("cluster",X-sin(a),Z-cos(a),2.54,3.9,2.41,a,0,2);
    if(uni&&random()<.47)prop("rail",X,Z,5.4,1.66,.8,a);
  }
  // Storeys and colonnades beyond the lanes provide the silhouette at wide zoom.
  const detached=new Set();
  for(let i=0;i<1620;i++){
    const x=random()*426-213,z=random()*360-180,a=random()*tau;
    if(outside(x,z))continue;
    const mine=depth(x,z)>.25,uni=terrace(x,z)>.61,w=6.4+random()*6.14;
    if(!canPlace(rect(x,z,w,w,a),1.56))continue;
    if(mine)prop("pillar",x,z,w,1.84*w,w,a,0,i%2);
    else if(uni&&random()<.58)building("tower",x,z,w,w,12+random()*7,a,w*1.1);
    else{
      // The guild approach is appended by the world registry after the
      // survey. Face both doorways toward the [155,-89] → [178,-88] lane.
      const shop=globalThis.GrandeWorld&&x>155&&x<178&&abs(z+88)<11;
      const front=shop?atan2(-1,23)+(z>-88?PI:0):a;
      building("house",x,z,w,w*.72,w*.51,a,w*.66,front);
      if(!shop)detached.add(lots.at(-2));
    }
  }
  for(let i=0;i<118;i++){
    const a=tau*i/118,u=sin(a),v=cos(a),h=depth(u*(rx+3),v*(rz+3));
    const size=13+random()*11,aspect=1.17+random();
    // The viaduct enters from [318,-110] toward [178,-88]. Keep the
    // roadside clear and step down the skyline on both sides of the deck.
    const gap=globalThis.GrandeWorld&&u*rx>159?
      abs(v*rz+88+22*(u*rx-178)/140)-size*.5:Infinity;
    if(gap<6.8)continue;
    const w=size*(.48+.52*smooth(6.8,31,gap));
    // These silhouettes have no collision. Seat them in the same falling
    // terrain used in the scene with every stem outside walkable land.
    const offset=w*(h>.17 ? .33 : .49)+.6,x=u*(rx+offset),z=v*(rz+offset);
    const drop=32*smooth(1.011,1.17,hypot(x/rx,z/rz));
    // On the near bank a tall crystal can still hide the deck from the
    // game camera even when its rock base is far outside the railing.
    const H=z>-88 ? min(w*aspect,1.3+gap*.85) : w*aspect;
    lot(h>.17?"pillar":"cluster",x,z,w,H,w*.92,a,{y:height(x,z)-max(2.6,drop+.95),variant:i%3});
  }
  // Compose the arrival street, both public courtyards and the outer altar.
  // The inner 17 m around the giant remain open for dodge and shard patterns.
  prop("lamp",157.34,-59.04,.87,3.77,.87,4.276);
  prop("lamp",143.28,-62.68,.87,3.77,.87,7.767);
  prop("lamp",156.49,-73.78,.87,3.77,.87,5.847);
  prop("wagon",159.81,-68.17,2.45,2.04,2.13,5.323);
  for(const [x,z,a,k] of [[0,4.5,3.142,1],[2.17,-20.31,6.109,3]]){
    if(canPlace(rect(x,z,4.59,3.24,a)))stall(x,z,4.59,3.24,a,k);
  }
  if(canPlace(rect(-117,-83,6.45,6.45,PI/2)))building("tower",-117,-83,6.45,6.45,8.69,PI/2,7.9);
  prop("lamp",-102.22,-89.89,.86,3.59,.86,6.458);
  prop("lamp",-100.19,-73.79,.86,3.59,.86,3.229);
  for(const j of [20,24,28,32,52,60,64]){
    const a=tau*j/72,x=core[0]+19*sin(a),z=core[1]+19*cos(a);
    const w=6.48,d=1.4;
    if(![-1,1].every(i=>canPlace(rect(x+cos(a)*i*w*.414,z-sin(a)*i*w*.414,w*.15,d,a))))continue;
    const y=foundation(x,z,w,d,a).lo,h=j===28?8.62:6.75;
    arcade(x,z,w,h,d,a,y);
    lots.at(-1).variant=2;
    lot("cluster",x,z,2.3,2.29,1.82,a,{y:y+h-.45,variant:j===28?2:1});
  }
  for(const [x,z,a] of [[-122,122,3.142],[-141.73,93.82,7.505],[-139.2,113.05,8.465]]){
    prop("pillar",x,z,5,9.8,5,a);
  }
  // Leave the middle of each stoop clear. Move an obstructing lantern and
  // its collider together, without re-rolling the neighbouring market lots.
  const homes=lots.filter(a=>a.kind==="house");
  const stops=Object.values(globalThis.GrandeRoutes?.plorant||{}).map(row=>row.at).filter(Boolean);
  const atDoor=(home,x,z)=>{
    const dx=x-home.x,dz=z-home.z,c=cos(home.yaw),s=sin(home.yaw);
    const side=dx*c-dz*s,forward=dx*s+dz*c-home.d*.5;
    return abs(side)<home.w*.145+.75&&forward>-.3&&forward<3.6;
  };
  for(const a of lots){
    if(a.kind!=="lamp")continue;
    const house=homes.find(b=>atDoor(b,a.x,a.z));
    if(!house)continue;
    const wall=obstacles.find(o=>o.x===a.x&&o.z===a.z);
    const c=cos(house.yaw),s=sin(house.yaw);
    shift:for(const step of [1.58,2.35,1.11,3.2])for(const sign of [-1,1]){
      const u=sign*house.w*.36,v=house.d*.5+step;
      const x=house.x+u*c+v*s,z=house.z-u*s+v*c;
      if(stops.some(([X,Z])=>hypot(x-X,z-Z)<2.1))continue;
      if(!canPlace(rect(x,z,a.w,a.d,a.yaw),0,wall)||homes.some(b=>atDoor(b,x,z)))continue;
      Object.assign(a,{x,z,y:foundation(x,z,a.w,a.d,a.yaw).lo});
      Object.assign(wall,{x,z});
      break shift;
    }
  }
  sectors.clear();
  obstacles.forEach(indexWall);
  // Crystals colonise the lower stem of the guide lamps outside the ward.
  for(const lamp of lots.slice()){
    if(lamp.kind!=="lamp"||terrace(lamp.x,lamp.z)>.54)continue;
    const a=lamp.yaw,c=cos(a),s=sin(a);
    lot("cluster",lamp.x+.31*c,lamp.z-.31*s,.65,.69,.53,a,
      {y:lamp.y+.06,variant:depth(lamp.x,lamp.z)>.41?2:1});
  }
  // The academy keeps the fog off its flowering upper walks. The physical
  // footprint is the trunk. The wider canopy shares the roof cutaway shader.
  const blossoms=[];
  for(const {x,z,a,k} of rows){
    if(terrace(x,z)<.62||k>.87)continue;
    const w=4.76+2.65*k,h=max(6.75,1.10*w),dx=(4.9+2*k)*sin(a),dz=(4.9+2*k)*cos(a);
    const X=x-dx,Z=z-dz;
    if(blossoms.some(([u,v])=>hypot(u-X,v-Z)<8.1))continue;
    const root=rect(X,Z,w*.23,w*.21,a);
    if(!canPlace(root,.28))continue;
    if(envelopes.some(q=>cuts(q,X,Z,X,Z,w*.37)))continue;
    // Turn the low fork along the walk rather than into the player's head.
    const yaw=a+PI/2+.25-k;
    addWall(root,rect(X,Z,w*.23,w*.21,yaw));blossoms.push([X,Z]);
    lot("jacaranda",X,Z,w,h,w*.88,yaw,{y:height(X,Z)-.18,variant:k<.37?3:0});
  }
  // Face the longer approach. The back lots were reserved as squares, so
  // a house between two walls can also turn sideways within its reservation.
  for(const a of homes){
    const s=sin(a.yaw),c=cos(a.yaw);
    const clearance=(s,c,except)=>{
      for(let d=.5;d<=5.5;d+=.25){
        const v=a.d*.5+d;
        for(const u of [0,-.55,.55]){
          const x=a.x+s*v+c*u,z=a.z+c*v-s*u;
          if(outside(x,z)||sectors.get(sector(x,z))?.some(b=>b!==except&&cuts(b,x,z,x,z)))return d;
        }
      }
      return 6;
    };
    const front=clearance(s,c);
    if(front===6)continue;
    const back=clearance(-s,-c);
    if(detached.has(a)&&max(front,back)<5){
      const wall=obstacles.find(o=>o.x===a.x&&o.z===a.z);
      if(wall&&canPlace(rect(a.x,a.z,a.w*.95,a.d*.95,a.yaw+PI/2),0,wall)){
        const right=clearance(c,-s,wall),left=clearance(-c,s,wall);
        if(max(right,left)>max(front,back)+.5){
          a.yaw+=right>=left?PI/2:-PI/2;
          wall.c=cos(a.yaw);wall.s=sin(a.yaw);
          lots[lots.indexOf(a)+1].yaw=a.yaw;
          continue;
        }
      }
    }
    if(back>front+.5){
      a.yaw+=PI;
      const i=lots.indexOf(a),trim=lots[i+2];
      lots[i+1].yaw=a.yaw;
      if(trim?.roofTrim){
        trim.x=2*a.x-trim.x;trim.z=2*a.z-trim.z;trim.yaw=a.yaw;
      }
    }
  }
  // A level floor follows the door sill, not the highest point on the
  // hillside. Grade only the high side beneath the slab, with a shoulder
  // wide enough for the coarse terrain triangles at the edge of the wall.
  const grading=new Map();
  for(const a of homes){
    const c=cos(a.yaw),s=sin(a.yaw),w=a.w*.5,d=a.d*.5;
    const sill=u=>height(a.x+u*c+d*s,a.z-u*s+d*c);
    a.sill=max(sill(0)+.16,sill(w*.29)+.05,sill(-w*.29)+.05);
    const size=hypot(w,d)+3.9;
    const patch={x:a.x,z:a.z,w,d,c,s,y:a.sill-.11};
    for(let i=floor((a.x-size)/16);i<=floor((a.x+size)/16);i++)
      for(let j=floor((a.z-size)/16);j<=floor((a.z+size)/16);j++){
        const key=i*64+j;
        if(!grading.has(key))grading.set(key,[]);
        grading.get(key).push(patch);
      }
  }
  function streetHeight(x,z){
    let y=height(x,z);
    const patches=grading.get(sector(x,z));
    if(!patches)return y;
    for(const b of patches){
      if(y<=b.y)continue;
      const dx=x-b.x,dz=z-b.z;
      const edge=max(abs(dx*b.c-dz*b.s)-b.w,abs(dx*b.s+dz*b.c)-b.d);
      if(edge<2.65)y=b.y+(y-b.y)*smooth(.72,2.65,edge);
    }
    return y;
  }
  // A local visibility graph only runs when line of sight is lost. The token
  // avoids recomputing a chase route for every frame behind the same facade.
  function waypoint(m,p,radius=24){
    const x=m.x-x0,z=m.z-z0,X=p.x-x0,Z=p.z-z0;
    const old=m.plBend;
    if(old&&hypot(p.x-old.px,p.z-old.pz)<1.6&&hypot(m.x-old.x,m.z-old.z)>.3&&clear(x,z,old.x-x0,old.z-z0))return old;
    const nodes=[{x,z,d:0},{x:X,z:Z,d:Infinity}];
    for(const b of obstacles){
      if(hypot(b.x-x,b.z-z)>radius+hypot(b.w,b.d))continue;
      for(const s of [-1,1])for(const t of [-1,1]){
        const i=s*(b.w+.3),j=t*(b.d+.3),u=b.x+i*b.c+j*b.s,v=b.z-i*b.s+j*b.c;
        if(!blocked(u,v))nodes.push({x:u,z:v,d:Infinity});
      }
    }
    while(true){
      let best=Infinity,q;
      for(const n of nodes)if(!n.seen){
        const f=n.d+hypot(n.x-X,n.z-Z);
        if(f<best){best=f;q=n;}
      }
      if(!q)return m.plBend=null;
      if(q===nodes[1]){
        const first=q.first||q;
        return m.plBend={x:first.x+x0,z:first.z+z0,px:p.x,pz:p.z};
      }
      q.seen=true;
      for(const n of nodes)if(!n.seen){
        const d=q.d+hypot(q.x-n.x,q.z-n.z);
        if(d<n.d&&clear(n.x,n.z,q.x,q.z)){n.d=d;n.first=q.first||n;}
      }
    }
  }


  // The campus adds gateposts to the market after the survey is built.
  // Check street segments and shortcuts against those same player collisions.
  function guideClear(x,z,X,Z){
    if(!clear(x,z,X,Z))return false;
    const gate=globalThis.GrandeWorld?.get("plorant")?.academyGate;
    if(!gate)return true;
    const steps=Math.ceil(hypot(X-x,Z-z)*4);
    for(let i=1;i<=steps;i++){
      const u=x0+x+(X-x)*i/steps,v=z0+z+(Z-z)*i/steps;
      if(gate(u,v)||gate(u+.125,v)||gate(u-.125,v)||gate(u,v+.125)||gate(u,v-.125))return false;
    }
    return true;
  }
  let streets,lastGuide;
  function guideWaypoint(player,target){
    const x=player.x-x0,z=player.z-z0,X=target.x-x0,Z=target.z-z0;
    const prev=lastGuide;
    if(prev&&prev.X===X&&prev.Z===Z){
      if(prev.x===x&&prev.z===z)return prev.turn;
      const t=prev.turn;
      if(t&&hypot(prev.x-x,prev.z-z)<.75&&hypot(t.x-player.x,t.z-player.z)>.7&&
          guideClear(x,z,t.x-x0,t.z-z0))return t;
    }
    lastGuide={x,z,X,Z,turn:null};
    if(blocked(x,z)||blocked(X,Z))return null;
    if(guideClear(x,z,X,Z))return lastGuide.turn={x:target.x,z:target.z,distance:hypot(X-x,Z-z)};
    if(!streets){
      const roads=[];
      for(const line of trails)for(let i=1;i<line.length;i++){
        if(guideClear(...line[i-1],...line[i]))roads.push({path:[line[i-1],line[i]]});
      }
      streets=makeRoadGuide(roads,guideClear);
    }
    const turn=streets(x,z,X,Z);
    if(turn)return lastGuide.turn={x:x0+turn.x,z:z0+turn.z,distance:turn.distance};
    // A player on the outer hillside may see no junction at all. Rejoin
    // the nearest street without changing a pursuer's radius or bend cache.
    let join,nearest=Infinity;
    for(const line of trails)for(const [u,v] of line){
      const d=hypot(u-x,v-z);
      if(d<nearest){nearest=d;join={x:x0+u,z:z0+v};}
    }
    const bend=waypoint({x:player.x,z:player.z},join,nearest+6);
    if(!bend||!guideClear(x,z,bend.x-x0,bend.z-z0))return null;
    const distance=hypot(player.x-bend.x,player.z-bend.z)+hypot(bend.x-join.x,bend.z-join.z)+hypot(join.x-target.x,join.z-target.z);
    return lastGuide.turn={x:bend.x,z:bend.z,distance};
  }

  // The local combat state belongs to this encounter. Advancing it uses the
  // campaign clock, including the same hit stops, slow-motion aim and pause.
  const isGiant=m=>m.site.id===gate;
  const exposureSeconds=11.4;
  const spells={
    split:["地裂",1.85,7.4],fist:["势能重击",.75,2.62],rock:["碎岩飞弹",.66,0],
    salvo:["碎岩连弹",.87,0],vacuum:["真空波",.78,2.83],mine:["魔力压缩",.96,3.32],
    chain:["连锁爆炸",.88,3.8],mute:["魔晶干扰",.75,2.85],quake:["共鸣震荡",1.02,4.15],
    mist:["迷雾孢子",.7,0],absorb:["元素回收",.81,0]
  };
  const physical=["split","fist","rock","salvo"];
  // Timings in this choreography are calibrated at the published encounter
  // values. A profile edit scales the corresponding beat inside each phase.
  const giantBase=keySites[0];
  const factor=(a,key)=>a[key]/giantBase[key];
  const violet="#c38bfd",jade="#6cfff0",ochre="#ffd090";
  function callout(m,c,text,color=violet){
    c.fx("number",m.x,m.z,{text,color,size:15,life:1.12});
  }
  function pulse(m,c,radius,color=violet){
    c.fx("ring",m.x,m.z,{radius,color,life:.55});
  }
  function cast(m,c,key){
    const {p,state}=c,b=m.crystal;
    const [label,secs,r]=spells[key],heavy=key==="split";
    const duration=secs*(heavy?factor(m.site,"warning"):1)/(1+.096*b.stage);
    const target=key==="split"||!r?m:p;
    m.dir=atan2(p.x-m.x,p.z-m.z);
    m.warn={x:target.x,z:target.z,duration,radius:r,label,key};
    m.windup=duration;
    b.cast=key;
    m.action={name:key,duration,at:state.time};
    if(key==="split")c.news("地裂蓄力 · 退出红圈，或打出击溃打断");
  }
  function salvo(m,c,count,scatter=false){
    const b=m.crystal,angle=atan2(c.p.x-m.x,c.p.z-m.z);
    for(let i=0;i<count;i++){
      const a=angle+(count>1?[0,-.22,.22,.095][i]:0);
      const volley={spent:false,until:c.state.time+1.56};
      c.bullet(m,a,(count===1?1:.65)*b.strength,false,volley);
      b.volleys.push(volley);
      if(scatter){
        const shot=c.state.shots.at(-1);
        if(shot)shot.chip=true;
      }
    }
  }
  function shellLoss(m,c){
    const b=m.crystal;
    // A heavy strike may pass several thresholds. Queue every fissure.
    while(b.stage<4&&5*m.hp<=(4-b.stage)*m.maxHp){
      b.stage++;b.fissures++;
      b.strength=m.site.power*(1-.071*b.stage);
      b.speed=1+.15*b.stage;
      b.burstAt=c.state.time;
      m.wave=b.stage;
      m.action=m.warn=null;m.windup=0;b.cast=null;
      pulse(m,c,4.3,ochre);
      callout(m,c,"元素解体 · "+b.stage+"/4",ochre);
      salvo(m,c,4,true);
      // Small crystals fly out radially. Their fan leaves openings between shards.
      const volley={spent:false,until:c.state.time+1.6};
      b.volleys.push(volley);
      for(let k=0;k<8;k++)c.bullet(m,m.dir+tau*(k+.5)/8,b.strength*.53,false,volley);
    }
  }
  function spores(m,c){
    const b=m.crystal;
    b.mist=5;b.bloom=3.7;
    pulse(m,c,7.6);
    if(!b.exposed)c.news("孢子雾 · 术法命中五次可驱散");
  }
  function recover(m,c,fromCore=false){
    const b=m.crystal;
    const gain=round(m.maxHp*b.resonance*.04);
    if(b.resonance)b.fragile=3.4;
    b.resonance=0;
    const before=m.hp;
    m.hp=min(m.maxHp,m.hp+gain);
    if(m.hp>before&&!fromCore)callout(m,c,"回收 +"+(m.hp-before),jade);
  }
  function expose(m,c){
    const b=m.crystal;
    b.exposed=exposureSeconds;b.physical=b.magic=0;b.cast=b.mine=null;b.fissures=0;
    b.burstAt=c.state.time;b.volleys.length=0;
    m.hp=6;m.red=m.st=m.heat=0;m.broken=m.breakDuration=exposureSeconds+.1;
    m.action=m.warn=null;m.windup=0;
    c.state.shots=c.state.shots.filter(q=>q.source!==m);
    spores(m,c);callout(m,c,"核心暴露",jade);
    c.news("核心暴露 · 重组前普攻、术法各命中 3 次");
  }
  function reassemble(m,c){
    const b=m.crystal;
    b.exposed=0;
    m.hp=round(m.maxHp*.18);
    m.broken=m.heat=m.red=0;m.st=m.maxSt;
    recover(m,c,true);b.cast=null;b.rebuiltAt=c.state.time;
    m.cd=1.26;
    pulse(m,c,5,jade);callout(m,c,"核心重组",ochre);
    c.news("晶壳重组 · 可再次击破外壳");
  }
  function choose(m,d){
    const b=m.crystal;
    if(b.fissures)return "split";
    if(b.resonance>=5)return "quake";
    const late=b.stage===4,mid=b.stage>=2;
    const actions=[
      ["fist",d<4.45?30:0],["rock",30],["salvo",late?50:10],["vacuum",30],
      ["mine",late||b.mine?0:30],["chain",30],["mute",late?50:20],
      ["mist",mid&&!b.mist?50:0],["absorb",mid&&b.resonance?(late?50:20):0]
    ];
    // Stable per-encounter shuffle. No other hunter or visual consumes this stream.
    const w=actions.reduce((v,[,n])=>v+n,0);
    b.roll=Math.imul(1664525,b.roll)+1013904223>>>0;
    let pick=b.roll/4294967296*w;
    for(const [key,n] of actions){pick-=n;if(pick<0)return key;}
    return "rock";
  }

  function lockout(m,c,key){
    const b=m.crystal,t=c.state.time;
    if(t<b.immuneUntil||!m.aggressive)return;
    const stun=key==="fist";
    b.immuneUntil=t+5.4;
    if(stun)c.p.stunUntil=t+.58;else c.p.silenceUntil=t+1.35;
    const label=stun?"眩晕 · 580 毫秒":"沉默 · 1350 毫秒";
    c.news(label);
    callout(c.p,c,label,stun?ochre:violet);
  }
  function detonate(m,c){
    const b=m.crystal,o=b.mine;if(!o)return;
    b.mine=null;
    pulse(o,c,o.radius,jade);
    if(c.dist(o,c.p)<=o.radius&&clear(o.x-x0,o.z-z0,c.p.x-x0,c.p.z-z0))c.hurt(o.power,null,m);
  }
  function release(m,c){
    const {p,state}=c,b=m.crystal,w=m.warn,key=w.key,k=b.resonance;
    const magic=!physical.includes(key);
    const attack=b.strength+(magic?(m.hp>m.maxHp*.5?2:6)+(b.mist?3:0):0)+(b.fragile?4:0);
    m.warn=b.cast=null;m.windup=0;m.step++;
    b.hitAt=state.time;b.last=key;
    // The giant uses its own cast clock. A faster walk after a fracture
    // should not make its last phase a chain of near-simultaneous hits.
    m.cd=key==="split"?1.41*factor(m.site,"heavyCd"):
      Math.max(.1,m.site.interval*.8/(1+.04*b.stage));
    const grounded=w.radius>0&&c.dist(p,w)<=w.radius&&clear(m.x-x0,m.z-z0,p.x-x0,p.z-z0);
    if(w.radius&&key!=="mine")pulse(w,c,w.radius,magic?violet:ochre);
    switch(key){
      case "mist":spores(m,c);break;
      case "absorb":recover(m,c);break;
      case "rock":case "salvo":salvo(m,c,key==="salvo"?4:1);break;
      case "mine":{
        b.mine={x:w.x,z:w.z,radius:w.radius,power:attack*1.25,at:state.time+2.36};
        pulse(w,c,w.radius,jade);
        break;
      }
      default:{
        if(key==="split")b.fissures=max(0,b.fissures-1);
        if(key==="chain")detonate(m,c);
        if(key==="quake"||key==="mute")b.resonance=0;
        if(!grounded||!m.aggressive)break;
        const mul={vacuum:1,chain:k?1.41:.92,mute:.87,quake:.94}[key];
        const before=p.hp;
        const power=key==="split"?m.site.power*m.site.heavyMult:key==="fist"?m.site.power:attack*mul+(key==="quake"?k*3:0);
        c.hurt(power,null,m);
        if(!m.aggressive||p.hp>=before)break;
        if(!magic)b.resonance=min(5,b.resonance+1);
        if(key==="fist"&&c.random()<.5||key==="mute"&&c.random()<.2*k)lockout(m,c,key);
        if(key==="split")p.shotCd=max(p.shotCd,.52);
      }
    }
    // The scattered shell shards are free. Chosen ranged and elemental attacks
    // spend five life and can cross a fracture boundary on their own.
    if(m.aggressive&&(magic||key==="rock"||key==="salvo")){
      m.hp=max(0,m.hp-5);shellLoss(m,c);
      if(!m.hp)expose(m,c);
    }
  }
  function walkBoss(m,c,dt){
    const p=c.p;
    const direct=clear(m.x-x0,m.z-z0,p.x-x0,p.z-z0);
    const dest=direct?p:waypoint(m,p);
    if(!dest)return false;
    const dx=dest.x-m.x,dz=dest.z-m.z,d=hypot(dx,dz);
    m.dir=atan2(dx,dz);
    if(!m.rooted&&d>(direct?2.68:.01)){
      const v=m.site.moveSpeed*m.crystal.speed;
      const amount=min(d,(m.slow>0?min(m.slowSpeed,v):v)*dt)/d;
      m.anim+=c.move(m,amount*dx,amount*dz);
    }
    return direct;
  }
  function leave(m,c){
    const b=m.crystal;
    if(!b)return;
    if(b.exposed)reassemble(m,c);
    c.p.stunUntil=c.p.silenceUntil=0;
    b.volleys.length=0;b.immuneUntil=0;
    b.mine=b.cast=null;b.mist=b.resonance=b.fragile=b.fissures=b.weak=0;
  }
  const combat={
    reset(m){
      m.plBend=null;
      if(isGiant(m))m.crystal={
        stage:0,speed:1,strength:m.site.power,roll:3907,cast:null,hitAt:-9,burstAt:-9,rebuiltAt:-9,
        mist:0,exposed:0,resonance:0,mine:null,volleys:[],immuneUntil:0,weak:0,fragile:0,fissures:0
      };
    },
    beforeHit(m,action,result,c){
      if(!m.crystal)return;
      if(!m.aggressive&&m.hp>=m.maxHp&&m.crystal.stage)combat.reset(m);
      const b=m.crystal;
      const basic=action.tags.includes("basic");
      if(b.exposed){
        // This core ignores damage values, including crits, overkill and DOTs
        // after their corresponding facet has already been shattered.
        result.damage=0;
        result.poise=result.spent=0;
        return;
      }
      const dye=m.st>0?m.red/m.st:0;
      const shell=basic?.58:.47;
      const mult=m.broken>0?1:shell+(1-shell)*dye*.71+b.stage*.024;
      result.damage=max(1,round(result.damage*mult)+(b.weak?4:0)-(basic||m.broken>0?0:2));
    },
    afterHit(m,action,result,c){
      const b=m.crystal;
      if(!b)return;
      const basic=action.tags.includes("basic");
      if(!basic&&b.mist>0&&!--b.mist){
        callout(m,c,"迷雾消散",jade);pulse(m,c,3.84,jade);
      }
      if(b.exposed){
        const limb=basic?"physical":"magic";
        if(b[limb]<3){
          b[limb]++;
          m.hp=6-b.physical-b.magic;m.lastExchange=c.state.time;
          callout(m,c,(basic?"普攻 ":"术法 ")+b[limb]+"/3",basic?ochre:jade);
          pulse(m,c,1.86,basic?ochre:jade);
        }
        return;
      }
      shellLoss(m,c);
      if(m.hp<=0)expose(m,c);
    },
    tick(m,dt,c){
      if(!m.crystal)return false;
      if(m.hp>=m.maxHp&&m.crystal.stage&&!m.crystal.mist&&!m.crystal.cast)combat.reset(m);
      const b=m.crystal;
      const {time}=c.state;
      b.strength=m.site.power*(1-.071*b.stage);
      if(b.mist>0&&(b.bloom-=dt)<=0){
        b.bloom+=3.7;
        b.resonance=min(5,b.resonance+1);
        // During exposure the two facets count hits. Spore resonance still
        // feeds a failed reconstruction, without restoring shattered facets.
        if(!b.exposed){
          const gain=min(m.maxHp-m.hp,round(m.maxHp*.034));
          m.hp+=gain;
          if(gain)callout(m,c,"孢子 +"+gain,jade);
        }
      }
      if(b.exposed){
        b.exposed=max(0,b.exposed-dt);m.broken=b.exposed+.1;
        if(!b.exposed)reassemble(m,c);
        return true;
      }
      for(const volley of b.volleys)if(volley.spent)b.resonance=min(5,b.resonance+1);
      if(b.volleys.length)b.volleys=b.volleys.filter(v=>!v.spent&&v.until>time);
      b.weak=max(0,b.weak-dt);b.fragile=max(0,b.fragile-dt);
      if(b.mine&&time>=b.mine.at)detonate(m,c);
      if(c.state.fallenAt!=null)return true;
      if(m.broken>0){
        if(b.cast==="split"){
          b.fissures=max(0,b.fissures-1);b.weak=m.broken+1.26;
          callout(m,c,"地裂中断 · 易伤",jade);
        }
        b.cast=null;m.action=m.warn=null;m.windup=0;
        return true;
      }
      if(m.warn){
        m.windup=max(0,m.windup-dt);
        if(!m.windup)release(m,c);
      }else if(b.fissures)cast(m,c,"split");
      else{
        m.cd=max(0,m.cd-dt);
        if(walkBoss(m,c,dt)&&(b.resonance>=5||!m.cd))cast(m,c,choose(m,c.dist(c.p,m)));
      }
      return true;
    },
    vitals(m){
      const seconds=m.crystal?.exposed;
      if(seconds>0)return {maxHp:6,labelHeight:2.72,remaining:min(1,seconds/exposureSeconds)};
    },
    status(m){
      const b=m.crystal;if(!b)return "";
      if(b.exposed)return "核心 "+Math.ceil(b.exposed)+"秒 · 普攻 "+b.physical+"/3 · 术法 "+b.magic+"/3";
      const text=[b.weak?"易伤":m.broken>0?"击溃":"晶壳 "+(4-b.stage)+"/4"];
      if(b.mist)text.push("驱雾 "+(5-b.mist)+"/5");
      if(b.resonance)text.push("共鸣 "+b.resonance+"/5");
      if(b.fragile)text.push("回收");
      return text.join(" · ");
    },
    disengage:leave,
    kill(m,c){
      if(!m.crystal)return;
      m.crystal.exposed=0;leave(m,c);
      c.state.shots=c.state.shots.filter(q=>q.source!==m);
      pulse(m,c,6.4,jade);
    }
  };


  const lamps=lots.filter(a=>a.kind==="lamp");
  const lampRadius=7.5;
  const purifier={x:15.2,z:44,radius:11.5};
  function fieldLaw(p,state){
    const x=p.x-x0,z=p.z-z0;
    if(terrace(x,z)>=.62||lamps.some(l=>(l.x-x)**2+(l.z-z)**2<=lampRadius**2))return "surge";
    const lit=state?.litMistLamp;
    if(lit&&(lit.x-p.x)**2+(lit.z-p.z)**2<=lampRadius**2)return "surge";
    if(state?.worldEvents?.["trial-plorant"]&&(purifier.x-x)**2+(purifier.z-z)**2<=purifier.radius**2)return "surge";
    return "mist";
  }
  return {fieldLaw,lamps,lampRadius,purifier,id:"plorant",name:"博洛伦",icon:"博",
    text:"东境的孢子雾遮住了街灯。穿过三陆集市，跟随矿车的灯火走入辉光溶洞。",
    portraitWidth:22,portraitMinHeight:36,landscapeMinHeight:25.5,
    x:x0,z:z0,rx,rz,portrait,camp,trails,gate,sites,waypoints,forges,npcs,events,places,encounters,
    height:streetHeight,terrace,depth,obstacles,contains:(x,z)=>!outside(x,z),blocked,clear,waypoint,guideWaypoint,lots,combat
  };
})();
globalThis.GrandeWorld?.register(globalThis.GrandeRegion);
