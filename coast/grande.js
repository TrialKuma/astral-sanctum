"use strict";

// Physical animation and VFX channels are stable. Card IDs and the order in
// the player's book belong to the hero, never to the animation channel.
function makeCampaign(fromURL,runId,loadout){
  const heroes=["knibbs","ric"];
  // A bare launch starts Knibbs. The chart and atelier use explicit hero links.
  const hero=heroes.includes(fromURL)?fromURL:"knibbs";
  const ric=hero==="ric",home=ric?"guild":"port",gate=ric?"rift":"chime";
  const primary=ric?"blade":"wand",secondary=ric?"spear":"blade";
  // A named playtest can follow both chapters without touching ordinary slots
  // or importing custom balance settings into a default-value run.
  const run=typeof runId==="string"&&/^[a-z0-9_-]{1,32}$/i.test(runId)?runId:"";
  // A direct chapter visit can preview equipment without writing unlocks or
  // defeating any of the quest targets in either campaign save.
  const kit=["dual","full"].includes(loadout)?loadout:"";
  const prefix="astral-grande-v7-"+(kit?"preview-"+kit+"-":"")+(run?"play-"+run+"-":"");
  const slotKey=id=>prefix+id+"-save";
  const pageLink=(page,id=hero)=>"./"+page+".html?hero="+id+(run?"&run="+run:"")+(kit?"&kit="+kit:"");
  function select(id){
    if(!heroes.includes(id))return;
    const url=new URL(location.href);
    url.searchParams.set("hero",id);url.hash="";
    if(location.href===url.href)location.reload();else location.assign(url.href);
  }
  const palette=ric?["dark","ice","fire"]:["fire","wind","earth"];
  const order=ric?[4,3,1,5,6,7]:[0,2,3,5,4,6,7];
  const cardId=i=>(ric?"R0":"N0")+(order.indexOf(i)+1);
  function cards(base,mods){
    // Campaign ids keep their original runtime slots for saves, rigs and effect cues.
    // Each card owns its shape and timings. No residual fields from the arena presets.
    function put(i,name,cost,type,shape,role,baseDamage,breakPower,tint,params){
      base[i]={name,cost,elements:[...new Set(cost)],type,shape,role,baseDamage,breakPower,tint,...params};
      mods[i]={};
    }
    if(!ric){
      put(0,"聚爆弹",["fire","fire"],"blunt","circle","聚爆击退",52,38,"#ff8a3d",
        {range:11,radius:2.8,delay:.32,push:1.22});
      put(2,"旋风斩波",["wind","wind"],"slash","line","贯穿染色",48,60,"#76efbf",
        {range:11,width:3.2,speed:29,delay:.11});
      put(3,"岩铠震踏",["earth","earth"],"blunt","self","震退 · 障壁",32,16,"#fbc167",
        {range:0,radius:4.2,delay:.12,barrier:true,duration:6,push:2.65});
      put(5,"扩散弹幕",["fire","wind"],"pierce","fan","扇面连射",15,12,"#ffb340",
        {range:8.5,angle:90,hits:5,delay:.13,interval:.095});
      put(4,"流沙陷阵",["wind","earth"],"blunt","circle","聚拢减速",8,9,"#edb965",
        {range:11,radius:3.8,delay:.10,duration:2,slow:.38,slowSpeed:1.8,pull:6.2,interval:.4});
      put(6,"豪赌·单发确认",["fire","fire","earth"],"pierce","line","击溃追伤",132,6,"#ff804c",
        {range:13,width:1.5,speed:100,delay:.15,brokenBonus:50});
      put(7,"裂地群星轰",["fire","fire","wind","earth"],"blunt","circle","轨道重炮",45,10,"#ffc284",
        {range:11,radius:4.6,delay:.34,interval:.19,hits:6});
    }else{
      put(4,"深渊领域·负",["dark","dark"],"slash","circle","暗蚀减速",8,10,"#b88aff",
        {range:11,radius:4.1,delay:.10,duration:2,interval:.4,slowSpeed:.84,slow:.6});
      put(3,"寒渊同调",["ice","ice"],"blunt","self","障壁 · 剑速同调",32,16,"#84e5ff",
        {range:0,radius:4.2,delay:.12,barrier:true,duration:6,haste:35,push:1.3});
      put(1,"赤符·咒缚",["fire","fire"],"pierce","line","贯穿定身",16,20,"#ff753e",
        {range:12,width:2,speed:47,delay:.10,interval:.06,hits:3,slow:1.5,slowSpeed:0});
      put(5,"快速拔枪·诡弹",["dark","fire"],"pierce","fan","高暴击追击",24,6,"#da97ff",
        {range:11,angle:90,hits:4,interval:.135,delay:.12,critChanceBonus:40});
      put(6,"幽渊剑轮",["dark","ice"],"slash","circle","旋切聚拢",12,12,"#99bcff",
        {range:11,radius:4.2,duration:2.4,delay:.2,pull:7.5,interval:.4});
      put(7,"深渊本源崩碎",["dark","dark","ice","fire"],"blunt","circle","坍缩引爆",255,82,"#af77ff",
        {range:0,radius:14,delay:.35});
    }
  }
  const weapons=ric?{
    blade:["渊纹佩剑","slash",110,110,1,2.9,.15,1],
    spear:["镇魂咒符","magic",100,72,1.18,5,.24,1.22]
  }:{
    wand:["直感左轮","pierce",82,35,1.32,8.5,.22,1.35],
    blade:["海猎佩剑","slash",100,100,1,2.9,.135,1]
  };
  // Widen the travel network without scaling the hero, models or combat distances.
  // Preserve the close staging of the pier. Outer paths fan out to the headlands.
  const portPoint=([x,z])=>[2*x,2*z];
  const guildX=-860,plan=makeGuildPlan();
  const {west,market}=plan,tower=plan.rift[1];
  const watch=[138,-104];
  function islands(list){
    const port=list[0];
    Object.assign(port,{name:"南埃比斯度",icon:"南",x:-158,z:242,rx:210,rz:164,
      camp:portPoint(port.camp),hill:[-88,-46,4.7,44],
      text:"潮鸣浅滩 · 回收散落在东西两湾的源质残片，击退北崖巨蟹，打通前往联合工会的西北关道。"});
    port.trails=port.trails.map(path=>path.map(p=>p==="camp"?p:portPoint(p)));
    port.trails.push([[-90,-76],[-130,-98]],[[92,-62],watch],
      [[-104,42],[-137,53],[-163,26],[-162,-10],[-125,-35],[-98,-20]],
      [[-90,-76],[-114,-54],[-125,-35]],[[94,44],[121,66],[142,24]],
      [[-60,54],[-67,88],[-41,105],[-12,94]],[[16,104],[44,112],[66,70]],
      [[4,-100],[14,-125],[58,-94]],[[92,-62],[121,-54],[152,-28]]);
    list.push({id:"guild",name:"尼布斯拉姆",icon:"会",x:guildX,z:0,rx:plan.rx,rz:plan.rz,color:"#b39862",rock:"#796550",
      shore:Array(16).fill(1),hill:[0,0,0,10],camp:plan.camp,trails:plan.roads.map(r=>r.path),
      text:"七邦商道 · 从滑稽小黑屋西行穿过后巷，去十字集市。沿东侧议事长阶登上工会高街，向西前往钟楼。"});
  }
  function populate(sites,byId,place,plant){
    const at=(id,opts)=>Object.assign(sites.find(s=>s.id===id),opts);
    place("west-stag","deer",-47,-10,"supply",{hp:165,power:8});
    // One rotation. Harvest in the forecourt (0–5) + first two hunts = 6 / 30.
    const harvest=[["salt",1],["bud",2],["salt",1],["bud",3],["salt",2],["salt",1],
      ["dew",1],["salt",2],["bud",1],["salt",1],["dew",1],["salt",2],["bud",1],["bud",1],["salt",1],["bud",1],["salt",1]];
    harvest.forEach(([loot,amount],i)=>{
      const s=at("harvest-"+i,{loot,amount});
      s.type=s.kind=loot==="salt"?"tree":"crystal";
      s.name=loot==="salt"?"金叶榉":loot==="dew"?"凝露晶簇":"碧潮晶簇";
    });
    for(const id of ["dock-stag","sand-pack","west-stag","west-line-1","west-line-2"])at(id,{loot:"bud",amount:1});
    for(const id of ["dock-salt","harbor-bellcrab","north-snail","west-line-0"])at(id,{loot:"salt",amount:1});
    at("east-snail",{loot:"dew",amount:1});
    at("dock-stag",{element:"none",hp:88});
    at("dock-salt",{element:"none",hp:98});
    at("west-pack",{hp:280,poise:40,power:8,interval:1.48,heavyMult:2,heavyCd:5,element:"wind",leader:true});
    at("east-pack",{type:"shell",kind:"brute",name:"古礁岩甲兽",element:"earth",hp:380,poise:56,power:9,leader:true,pattern:"slam",weapon:ric?undefined:"blade"});
    at("chime",{type:"dockCrab",kind:"bellcrab",name:"浅滩镇关兽·鸣钟巨蟹",element:"none",hp:1050,poise:96,power:15,
      ranged:false,special:"slam",reach:3.8,interval:1.28,heavyMult:38/15,heavyCd:4.1,warning:.78,weapon:undefined});
    // Same site IDs and charges. The first six pickups stay within a few steps of the pier.
    const pier={"harvest-0":[13.4,93.9],"harvest-1":[19.5,94.6],"harvest-2":[16,87],
      "harvest-3":[10,79],"harvest-4":[24,78],"harvest-5":[3,96],
      "dock-stag":[9,88],"dock-salt":[26,89],"west-pack":[-104,42],"east-pack":[142,24],
      "harvest-7":[-137,53],"harvest-8":[-125,-35],"harvest-12":[121,66],
      "harvest-16":[4,-84],"west-line-0":[-38,48],"west-line-1":[-61,54],"west-line-2":[-81,46],
      "east-snail":[120,-54],"chime":[8,-105]};
    const port=byId.get("port");
    for(const site of sites)if(site.home==="port"){
      const [x,z]=pier[site.id]||portPoint([site.x-port.x,site.z-port.z]);
      site.x=port.x+x;site.z=port.z+z;
    }
    // 22 supplies, 14 double-charge patrols, 4 named encounters.
    const props={
      crate:["封魔晶石货箱","salt"],barrel:["橡木酒桶","salt"],lamp:["源质魔导路灯","bud"],amethyst:["紫晶簇","bud"],canister:["水幕凝露补给罐","dew"]
    };
    // Keep breakable HP with each supply when moving it between streets.
    const nodes=[
      ["barrel",38],["crate",38],["barrel",38],["crate",38],["barrel",70],
      ["crate",70],["barrel",128],["crate",70],["crate",128],["barrel",128],
      ["lamp",38],["amethyst",38],["lamp",38],["amethyst",70],["lamp",70],
      ["amethyst",95],["lamp",128],["amethyst",70],["lamp",128],["amethyst",128],
      ["canister",70],["canister",128]
    ];
    nodes.forEach(([kind,hp],i)=>{
      const [name,loot]=props[kind],id="supplies-"+i;
      plant("guild",id,...plan.supplies[i],hp,loot,1);
      at(id,{kind,type:kind,name});
    });
    const patrols=["rat","thug","rat","rat","thug","hound","clock","hound","clock","hound","clock","guard","guard","hound"];
    const kinds={rat:["crab","影鼠","none"],thug:["shell","醉酒恶徒","fire"],hound:["deer","蚀魔猎犬","dark"],clock:["snail","失控发条巡卫","ice"],guard:["shell","重装铁卫","none"],rift:["shell","越界蚀渊兽","none"]};
    function patrol(id,skin,x,z,opts){
      const [type,name,element]=kinds[skin];
      place(id,type,x,z,opts.isBoss?"tower":opts.leader?"reef":"supply",
        {skin,name,element,size:1,amount:1,...opts},"guild");
    }
    patrols.forEach((skin,i)=>patrol("patrol-"+i,skin,...plan.patrols[i],{hp:85+i*14,poise:30+2*i,power:5+Math.floor(i/2),loot:i===13?"dew":i%2?"bud":"salt"}));
    patrol("alley","thug",...west,{name:"暗巷头目·旧债",leader:true,hp:295,poise:44,power:8,size:1.38,interval:1.5,heavyMult:2});
    patrol("market","clock",...market,{name:"走私者的钟摆",leader:true,weapon:ric?"spear":undefined,hp:385,poise:58,power:10,size:1.46});
    patrol("stairs","guard",...plan.stairs,{name:"议事厅铁卫长",leader:true,hp:490,poise:62,power:11,size:1.45});
    patrol("rift","rift",...plan.rift,{hp:1280,poise:112,power:17,isBoss:true,size:1.92,interval:1.28,
      pattern:"boss_star",heavyCd:4.5,heavyMult:42/17,warning:.86});
    const rewards=ric?{alley:3,stairs:1,rift:5,"east-pack":6,chime:7}:{"west-pack":2,"east-pack":3,chime:5,alley:4,stairs:6,rift:7};
    for(const s of sites){
      delete s.unlockSkill;
      if(rewards[s.id]!=null)s.unlockSkill=rewards[s.id];
      if(s.home==="wood")delete s.weapon;
      if(s.role==="reef"&&!s.resource&&s.home==="wood")s.leader=true;
      if(s.isBoss||s.leader){
        s.firstOnly=true;
        if(s.home==="port"||s.home==="guild")s.amount=0;
      }
      s.charges=s.resource||s.firstOnly?1:2;
      s.respawn=s.firstOnly?180:360;
      if(s.charges===2)s.recharge=45;
    }
  }
  return {select,pageLink,hero,home,gate,ric,portPoint,guildX,plan,watch,tower,west,market,primary,secondary,slotKey,palette,order,cardId,cards,weapons,islands,populate,
    run,kit,storage:prefix+hero+"-"};
}
window.Grande=(()=>{
  if(typeof location==="undefined")return makeCampaign();
  const query=new URLSearchParams(location.search);
  return makeCampaign(query.get("hero"),query.get("run"),query.get("kit"));
})();

// Streets, destination pins, collision footprints and the terrain use this one
// inland survey. Coordinates are metres relative to the guild, +z points south.
function makeGuildPlan(){
  // The roads meet in the square. Align the pad just east of its centre
  // so screen-up at the default camera angle crosses the open arch.
  const yaw=Math.PI/12,forecourt=[36,89],camp=[36+(89-82.83)*Math.tan(yaw),89];
  const rx=450,rz=375,west=[-110,85],market=[-68,0],stairs=[51,-42],rift=[-64,-71];
  const wall=[[-164,-67],[-124,-126],[-45,-134],[36,-124],[106,-136],[166,-102],[178,-46],[169,11],[180,63],[126,117],[67,132],[-17,124],[-79,136],[-146,116],[-174,57],[-183,-16]];
  const gates=[0,3,6,8,12,14].map((i,k)=>({i,x:(wall[i][0]+wall[i+1][0])/2,z:(wall[i][1]+wall[i+1][1])/2,
    name:["松岭门","北岗门","铜车门","七邦商门","麦风门","西晶门"][k]}));
  const places=[[249,149,"东门商队"],[329,69,"白石驿站"],[258,-78,"铜轨工场"],[58,-225,"北岗瞭台"],[-225,-175,"松岭营地"],[-314,14,"晶石矿场"],[-221,142,"麦风磨坊"],[-85,238,"南郊农庄"],[133,231,"旧驿遗址"]];
  const fields=[[-157,191,68,44,.45],[-110,276,64,30,-.26],[-263,99,59,36,-.32],[61,278,72,36,.22],[189,187,49,28,-.53]];
  const outside=places.map(([x,z])=>[x,z]);
  const [caravan,inn,foundry,lookout,grove,quarry,mill,farm,ruins]=outside;
  const [nw,n,e,se,s,w]=gates.map(({x,z})=>[x,z]);
  const squares=[[36,89,16,5.8,"bar"],[-110,85,23,12,"yard"],[-68,0,21,15,"market"],
    [51,-42,14,9,"stairs"],[107,-81,28,11,"hall"],[-73,-71,34,17,"clock"],[112,-2,22,14,"works"],
    ...outside.map(([x,z])=>[x,z,10,10,"out"])];
  const roads=[];
  const road=(kind,width,...path)=>roads.push({kind,width,path});
  // The first west turn leads through a shop arch into the freight court.
  // Its other gate opens on the market. The shop lane reaches it directly.
  road("main",8,forecourt,[17,93],[-19,85],[-43,77],[-58,71],[-70,78],[-82,85],west,[-133,86],[-135,65],[-142,43],[-138,28],[-119,12],[-94,3],market);
  road("lane",6,[17,93],[4,51],[-16,37],[-36,33],[-61,24],market);
  road("lane",5.8,[-58,71],[-69,48],[-74,38],[-61,24]);
  road("main",11,market,[-37,1],[-3,-9],[24,-17],[36,-21],[51,-21],stairs,[72,-42],[72,-63],[90,-64],[90,-81],[107,-81]);
  road("high",10,[107,-81],[90,-81],[69,-88],[31,-88],[-5,-84],[-32,-84],rift,[-97,-71],[-119,-66],[-136,-83],nw);
  road("lane",6.2,market,[-62,-23],[-60,-41],[-72,-59],rift);
  road("main",9.2,se,[136,73],[113,50],[108,30],[112,-2],[112,-15],[89,-34],[72,-42]);
  road("trade",9.2,[112,-2],[147,0],[159,-15],e);
  road("lane",6.8,[113,50],[90,36],[60,51],[45,47],[4,51]);
  road("lane",6.5,[136,73],[109,83],[81,76],[60,89],forecourt);
  road("lane",6,[60,89],[60,51],[63,16],[51,-21]);
  road("lane",5.5,[-3,-9],[4,13],[-16,37]);
  road("lane",5.8,[24,-17],[34,19],[45,47]);
  road("lane",6.5,[-37,1],[-30,-35],[-40,-59],[-32,-84]);
  road("lane",6.5,[31,-88],[14,-65],[19,-47],[51,-42]);
  road("lane",6,[14,-65],[-9,-61],[-30,-35],[-60,-41]);
  road("trade",8.5,w,[-161,18],[-141,9],[-119,12],[-103,-20],[-118,-38],[-119,-66]);
  road("lane",5.6,[-138,28],[-109,41],[-74,38]);
  road("trade",7.5,s,[-110,105],west);
  road("lane",6,[-110,105],[-78,106],[-43,102],[-19,85]);
  road("lane",6,[17,93],[25,110],[64,115],[94,104],[109,83]);
  road("lane",5.8,[-103,-20],[-92,-45],[-72,-59]);
  road("trade",9,[69,-88],[67,-110],n);
  road("lane",6.4,[147,0],[161,-54],[140,-77],[107,-81]);
  road("lane",6.4,[67,-110],[16,-107],[-5,-84]);
  road("lane",5.4,[-97,-71],[-107,-100],[-93,-115],[-52,-116],[-32,-84]);
  // On the southeast approach the stone pass from South Ebisdo ends on
  // a caravan run. The long loop and cross roads all return to different gates.
  road("trade",10.4,se,[175,112],[204,132],caravan,[283,134],[334,130],[385,158]);
  road("trade",9,e,[203,-12],[230,-36],foundry,[300,-101],[355,-92],[398,-58]);
  road("trade",8.6,n,[75,-159],[54,-194],lookout,[41,-265],[8,-304],[-41,-334]);
  road("trade",9,nw,[-173,-116],[-193,-146],grove,[-231,-224],[-211,-270]);
  road("trade",8.6,w,[-213,24],[-247,7],[-284,19],quarry,[-350,-15],[-417,-27]);
  road("trade",9,s,[-119,151],[-156,148],[-184,129],mill,[-267,162],[-302,212]);
  road("field",6.6,caravan,[284,97],inn,[366,28],[355,-36],[300,-101]);
  road("field",6.7,[203,-12],[223,34],[261,54],inn);
  road("field",6.4,foundry,[204,-126],[164,-184],[110,-202],lookout);
  road("field",6,lookout,[1,-206],[-66,-211],[-142,-187],grove);
  road("field",6.4,grove,[-266,-137],[-287,-77],quarry);
  road("field",6.4,quarry,[-321,68],[-307,122],[-267,162]);
  road("field",6.6,mill,[-203,198],[-169,237],[-141,246],farm);
  road("field",7,[-119,151],[-98,173],[-75,195],farm,[-42,258],[17,241],[73,228],ruins,[174,238],[221,216],caravan);
  road("field",6.6,ruins,[143,201],[139,154],[175,112]);
  road("field",6,[-42,258],[-40,295],[5,323],[106,317],[159,288],[174,238]);
  const clamp=t=>Math.max(0,Math.min(1,t));
  function inside(x,z){
    let odd=false;
    for(let i=0,j=wall.length-1;i<wall.length;j=i++){
      const [a,b]=wall[i],[c,d]=wall[j];
      if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)odd=!odd;
    }
    return odd;
  }
  const flights=[[51,-24,-36,1.65],[72,-47,-59,1.65],[90,-65,-77,1.65]];
  // Stagger the foothill crests so the survey has a broken mountain rim
  // instead of regular waves parallel to one another.
  function hummocks(x,z){
    const i=Math.floor(x),j=Math.floor(z),a=x-i,b=z-j;
    const tx=a*a*(3-2*a),tz=b*b*(3-2*b);
    function at(u,v){
      let k=(Math.imul(u,0x3b6b1d23)^Math.imul(v,0x15c3a573))|0;
      k=Math.imul(k^k>>>16,0x7feb352d);k=Math.imul(k^k>>>15,0x846ca68b);
      return ((k^k>>>16)>>>0)/4294967296;
    }
    return (at(i,j)*(1-tx)+at(i+1,j)*tx)*(1-tz)+(at(i,j+1)*(1-tx)+at(i+1,j+1)*tx)*tz;
  }
  function height(x,z){
    const r=Math.hypot(x/rx,z/rz);
    const steps=1.65*(clamp((-24-z)/12)+clamp((-47-z)/12)+clamp((-65-z)/12));
    const hill=1.14*Math.sin(x*.039+z*.031)+.86*Math.sin(z*.069-x*.021)+1.65*Math.cos(.023*x-.018*z);
    const grade=clamp((r-.48)*5),ridge=clamp((r-.76)*4);
    const rise=ridge?ridge*ridge*(19*hummocks(x/69,z/69)+7*hummocks(x/30,z/30)-5):0;
    const pass=clamp((z-80)/38)*clamp((x-260)/55)*clamp((191-z)/31);
    return 1.54+(1-pass)*(steps*(1-.65*grade)+grade*(hill+3.6)+rise+ridge*3.4);
  }

  // Reuse the campaign's existing charges, rewards and IDs. This survey only
  // places them. Reserve a path on both sides of each conversation.
  // IDs are persistent save keys. Keep the opening street safe, put three
  // short encounters between the informant and the alley, then split the
  // optional supplies and patrols among the nine outlying destinations.
  const supplies=[[47,88],[23,91],[-29,84],[-129,82],[-90,91],[-85,6],
    [249,149],[-225,144],[258,-78],[-18,-84],
    [12,93],[-63,66],[-135,50],[-314,14],[-49,6],[-85,238],[39,-18],[58,-225],
    [79,-65],[-84,-70],[-59,20],[329,69]];
  const patrols=[[1,89],[-45,76],[-88,85],[-214,140],[-142,43],[-83,229],
    [-92,-5],[-225,-175],[1,-10],[239,146],[133,231],[51,-29],[12,-87],[-60,-41]];
  const pins={alley:west,market,stairs,rift,herald:[-121,15],informant:[41,92],steps:[51,-19],north:[-12,-85]};
  const projection=(x,z,ax,az,bx,bz)=>{
    const dx=bx-ax,dz=bz-az,t=clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1));
    return (x-ax-t*dx)**2+(z-az-t*dz)**2;
  };
  const edges=[],tiles=new Map();
  for(const {path,width} of roads)for(let k=1;k<path.length;k++){
    const [a,b]=path[k-1],[c,d]=path[k],r=width/2,item={a,b,c,d,r};
    edges.push(item);
    for(let u=Math.floor((Math.min(a,c)-r-28)/32);u<=Math.floor((Math.max(a,c)+r+28)/32);u++)
      for(let v=Math.floor((Math.min(b,d)-r-28)/32);v<=Math.floor((Math.max(b,d)+r+28)/32);v++){
        const i=u*100+v;
        if(!tiles.has(i))tiles.set(i,[]);
        tiles.get(i).push(item);
      }
  }
  function distance(x,z){
    let d=Infinity;
    for(const e of tiles.get(Math.floor(x/32)*100+Math.floor(z/32))||edges)
      d=Math.min(d,Math.sqrt(projection(x,z,e.a,e.b,e.c,e.d))-e.r);
    return d;
  }
  const blocks=[[40,78,18,10,9,"bar",null,0],[111,-100,29,14,15,"hall",null,0],[-64,-98,12,11,25,"clock",null,0],
    [140,-30,22,13,11,"works",null,.12],[-144,-25,18,11,10,"arcade",null,1.06]];
  const stalls=[[-88,-11,5.2,3.4,3.4,0,null,.4],[-80,-15,5.2,3.4,3.4,1,null,.4],[-53,-14,5,3.6,3.4,2,null,-.35],[-45,-11,5,3.6,3.4,3,null,-.35],
    [-82,15,5.2,3.4,3.4,1,null,3.3],[-91,14,5.2,3.4,3.4,2,null,3.3],[-44,14,5,3.5,3.4,0,null,2.92]];
  const reserved=blocks.concat(stalls);
  // A fixed pool of street-front spans. Only these templates and district
  // finishes generate meshes. Placement follows the local kerb tangent.
  const forms=[[14,10,8,1],[11,8,8.5,2],[15,9,10,3],[10,9,9,4],[18,11,7.7,1],[9,7,6.4,2]];
  const axes=a=>[[Math.cos(a),-Math.sin(a)],[Math.sin(a),Math.cos(a)]];
  function clashes(a,b,pad){
    const dx=b[0]-a[0],dz=b[1]-a[1];
    if(Math.abs(dx)>32||Math.abs(dz)>32)return false;
    const u=axes(a[7]),v=axes(b[7]);
    const span=(p,o,x,z)=>.5*(p[2]*Math.abs(o[0][0]*x+o[0][1]*z)+p[3]*Math.abs(o[1][0]*x+o[1][1]*z));
    for(const [x,z] of [...u,...v])if(Math.abs(dx*x+dz*z)>span(a,u,x,z)+span(b,v,x,z)+pad)return false;
    return true;
  }
  const protect=[...supplies,...patrols,...Object.values(pins)];
  function fits(h){
    const [x,z,w,d,,,,a]=h;
    if(!inside(x,z)||distance(x,z)<d*.5+.72)return false;
    const c=Math.cos(a),s=Math.sin(a);
    for(const [X,Z] of protect){
      if(Math.abs((X-x)*c-(Z-z)*s)<w*.5+2.2&&Math.abs((X-x)*s+(Z-z)*c)<d*.5+2.2)return false;
    }
    for(const [X,Z,W,D] of squares)if(((X-x)/(W+w*.55))**2+((Z-z)/(D+d*.55))**2<1.01)return false;
    for(const b of reserved)if(clashes(h,b,1.3))return false;
    for(const i of [-.5,0,.5])for(const j of [-.5,.5]){
      const X=x+c*w*i+s*d*j,Z=z-s*w*i+c*d*j;
      if(!inside(X,Z)||distance(X,Z)<.55)return false;
      for(let k=0;k<wall.length;k++)if(projection(X,Z,...wall[k],...wall[(k+1)%wall.length])<16)return false;
    }
    return true;
  }
  let seed=64751;
  function rand(){return (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;}
  const lots=[];
  for(const {path,width} of roads)for(let k=1;k<path.length;k++){
    const [x,z]=path[k-1],[X,Z]=path[k],l=Math.hypot(X-x,Z-z);
    if(!inside((x+X)/2,(z+Z)/2))continue;
    for(const dir of [-1,1])for(let t=Math.min(.5,5.5/l);t<1;t+=12/l){
      const u=(X-x)/l,v=(Z-z)/l;
      lots.push([x+t*(X-x),z+t*(Z-z),-v*dir,u*dir,width,Math.atan2(v*dir,-u*dir)]);
    }
  }
  function place(x,z,a,f){
    const h=[x,z,...forms[f],f,a];
    if(!fits(h))return false;
    blocks.push(h);reserved.push(h);return true;
  }
  for(const [x,z,u,v,d,a] of lots){
    const start=Math.floor(rand()*forms.length);
    for(const f of [start,1,5]){
      const dist=d/2+forms[f][1]/2+.94+rand()*.85;
      if(place(x+u*dist,z+v*dist,a,f))break;
    }
  }
  // A second, less regular layer closes deep blocks and follows the ramparts.
  for(let i=0;i<1340;i++){
    const x=rand()*338-169,z=rand()*248-124;
    if(!inside(x,z))continue;
    const side=Math.hypot(x/170,z/120)>.8;
    const yaw=side?Math.atan2(-x/170,-z/120):.21*Math.sin(z/37)+Math.floor(rand()*4)*Math.PI/2;
    place(x,z,yaw,Math.floor(rand()*forms.length));
  }
  // Preserve the seeded survey beyond the open forecourt south of the tavern.
  for(let i=blocks.length-1;i>=5;i--){
    const [x,z]=blocks[i];
    if(x>24&&x<58&&z>94&&z<110)blocks.splice(i,1);
  }
  // Split the existing east-west segment at the warp node for atlas travel,
  // after laying out its shopfronts as a single straight stretch.
  roads.find(r=>r.path.at(-1)===forecourt).path.splice(-1,0,camp);
  return {rx,rz,camp,yaw,west,market,stairs,rift,wall,gates,places,fields,squares,roads,flights,height,inside,distance,blocks,stalls,
    supplies,patrols,pins};
}
