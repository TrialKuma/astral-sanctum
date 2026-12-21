"use strict";

if(globalThis.GrandeWorld){
  const q=globalThis.location?.search?new URLSearchParams(globalThis.location.search):null;
  globalThis.HaartArt=GrandeWorld.get("plorant");
  globalThis.GrandeRegion=GrandeWorld.get(q?.get("region"))||
    (q?.get("hero")==="haart"?globalThis.HaartArt:undefined);
}

// The atelier can load a survey before its tables. Resolve all regions once
// both are available, before building the playable chart or its atlas.
for(const r of globalThis.GrandeWorld?.regions.values()||(globalThis.GrandeRegion?[GrandeRegion]:[])){
  r.sites=CoastTables.positionSites(r.sites,globalThis.GrandeRoutes?.[r.id]);
}

// Physical animation and VFX channels are stable. Card IDs and the order in
// the player's book belong to the hero, never to the animation channel.
function makeCampaign(fromURL,runId,loadout,rehearsal=false,platform=globalThis.CoastPlatform?.browser,source=globalThis){
  const location=platform?.location;
  // A named playtest can follow both chapters without touching ordinary slots
  // or importing custom balance settings into a default-value run.
  const run=typeof runId==="string"&&/^[a-z0-9_-]{1,32}$/i.test(runId)?runId:"";
  // Preview links stay isolated from the ordinary campaign journal.
  const kit=["dual","full"].includes(loadout)?loadout:"";
  const destination=source.GrandeRegion?.id;
  const crossing=typeof location!=="undefined"&&new URLSearchParams(location.search).get("travel")==="1";
  const joined=!!globalThis.GrandeWorld;
  if(joined&&!fromURL&&!destination&&!rehearsal){
    const remembered=globalThis.GrandeWorld.currentHero(run,kit,platform);
    if(remembered)fromURL=remembered;
  }
  const haart=joined?fromURL==="haart"||!fromURL&&destination==="plorant":
    destination==="plorant"?(!crossing||fromURL==="haart"):(destination==="north-ebisdo"||rehearsal)&&fromURL==="haart";
  // The combat gallery uses its own flat practice stage, never a region save.
  const region=rehearsal?undefined:source.GrandeRegion;
  const roster=[
    {id:"knibbs",name:"尼布斯拉姆",portrait:"./coast/assets/collection/knibbs.webp"},
    {id:"ric",name:"雷克老板",portrait:"./coast/assets/collection/ric.webp"},
    {id:"haart",name:"哈特蒙斯",portrait:"./coast/assets/haart-portrait.webp"}
  ];
  const heroes=["knibbs","ric"];
  const hero=haart?"haart":heroes.includes(fromURL)?fromURL:"knibbs";
  const ric=hero==="ric",home=region?.id||(haart&&!rehearsal?"plorant":ric?"guild":"port");
  const gate=joined?(haart?"pl-giant":ric?"rift":"chime"):region?.gate||(ric?"rift":"chime");
  const title=roster.find(r=>r.id===hero).name;
  const primary=ric?"blade":"wand";
  const prefixFor=area=>"astral-grande-v7-"+(area?"region-"+area+"-":"")+(kit?"preview-"+kit+"-":"")+(run?"play-"+run+"-":"");
  const primaryArea=id=>id==="haart"?"plorant":"";
  const prefix=prefixFor(joined?primaryArea(hero):region?.id);
  const slotKey=(id,area=joined?primaryArea(id):region?.id)=>prefixFor(area)+id+"-save";
  function saveKeys(all){
    const ids=all?[...heroes,"haart"]:[hero];
    const keys=["","plorant","north-ebisdo"].flatMap(area=>ids.map(id=>slotKey(id,area)));
    if(all&&joined)keys.push(globalThis.GrandeWorld.worldSlot(run,kit));
    return keys;
  }
  function pageLink(page,id=hero,area=region){
    const visit=crossing||joined&&area&&!haart;
    const survey=area?area.id:id==="haart"&&page!=="index"?"plorant":"";
    return "./"+page+".html?hero="+id+(visit?"&travel=1":"")+(survey?"&region="+survey:"")+
      (run?"&run="+run:"")+(kit?"&kit="+kit:"");
  }
  // Resume the selected hero's own journal. An expedition can share a hero's
  // progression across areas, but never borrow the departing hero's save.
  function heroLink(id,trial=false){
    if(!location?.href||!roster.some(r=>r.id===id)||id===hero)return null;
    const url=new URL(location.href);
    let area=joined?"":id==="haart"?"plorant":"",last=0,linked=false;
    if(!trial&&!joined)for(const key of ["","plorant","north-ebisdo"]){
      if(!key&&id==="haart")continue;
      try{
        const journal=JSON.parse(platform.store.getItem(slotKey(id,key)));
        if(journal?.savedAt>last){
          area=key;last=journal.savedAt;linked=!!journal.linked;
        }
      }catch{}
    }
    for(const k of ["visit","region","travel"])url.searchParams.delete(k);
    url.searchParams.set("hero",id);
    if(area)url.searchParams.set("region",area);
    if(!joined&&(linked||(area==="plorant"&&id!=="haart")))url.searchParams.set("travel","1");
    url.hash=trial?"trial":"play";
    return url.href;
  }
  function select(id,trial=false){
    const target=heroLink(id,trial);
    if(target)location.assign(target);
  }
  const palette=haart?["dark","earth","wind"]:ric?["dark","ice","fire"]:["fire","wind","earth"];
  const order=haart?[1,3,4,7]:ric?[4,3,1,5,6,7]:[0,2,3,5,4,6,7];
  const cardId=i=>(haart?"H0":ric?"R0":"N0")+(order.indexOf(i)+1);
  const storage=prefix+hero+"-",preferences=CoastTables.prefs(storage,platform?.store);
  const weapons={};
  function refreshWeapons(){
    for(const r of Object.values(source.GrandeData.weapons))if(r.hero===hero&&r.slot===primary)weapons[r.slot]=CoastTables.weapon(r,source.GrandeData.formulas);
  }
  refreshWeapons();
  function cards(base,mods){
    for(const i of order){
      base[i]=CoastTables.skill(source.GrandeData.skills[cardId(i)],source.GrandeData.formulas);
      mods[i]={};
    }
  }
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
      text:"潮鸣浅滩 · 查明外湾漏货真相，平息东西两湾受惊巨兽，打通前往联合工会的西北关道。"});
    port.trails=port.trails.map(path=>path.map(p=>p==="camp"?p:portPoint(p)));
    port.trails.push([[-90,-76],[-130,-98]],[[92,-62],watch],
      [[-104,42],[-137,53],[-163,26],[-162,-10],[-125,-35],[-98,-20]],
      [[-90,-76],[-114,-54],[-125,-35]],[[94,44],[121,66],[142,24]],
      [[-60,54],[-67,88],[-41,105],[-12,94]],[[16,104],[44,112],[66,70]],
      [[4,-100],[14,-125],[58,-94]],[[92,-62],[121,-54],[152,-28]]);
    port.trails.push([[-90,-76],[-83,-95],[-72,-116],[-46,-124],[-21,-120],[4,-100]],
      [[-54,-94],[-46,-124]],[[14,-125],[35,-106],[53,-100],[74,-78],[92,-62]],
      [[-38,-46],[-17,-65],[-5,-89],[4,-100]],[[58,-12],[68,-38],[92,-62]]);
    list.push({id:"guild",name:"尼布斯拉姆",icon:"会",x:guildX,z:0,rx:plan.rx,rz:plan.rz,color:"#b39862",rock:"#796550",
      shore:Array(16).fill(1),hill:[0,0,0,10],camp:plan.camp,trails:plan.roads.map(r=>r.path),
      text:"七邦商道 · 从滑稽小黑屋西行穿过后巷，去十字集市。沿东侧议事长阶登上工会高街，向西前往钟楼。"});
  }
  const byReward={
    mana:{name:"辉光源晶",stat:"魔力",color:"#96d7ff"},focus:{name:"断岩晶",stat:"击溃力",color:"#ffcf77"},
    keen:{name:"赤星晶",stat:"暴击值",color:"#ff916f"},dodge:{name:"雾羽晶",stat:"闪避值",color:"#6ce4d7"},
    guard:{name:"石心晶",stat:"格挡值",color:"#ffc684"},resist:{name:"澄海晶",stat:"抗性值",color:"#a8acff"},
    swift:{name:"风脉晶",stat:"移速值",color:"#a4ecb6"}
  };
  function daily(site){
    const r=source.GrandeData.formulas,boss=site.isBoss||site.leader;
    site.pack=site.formation==="swarm"||site.formation==="retinue";
    site.charges=site.resource?r.gatherDaily:boss?r.bossDaily:site.elite?r.eliteDaily:site.pack?r.packDaily:r.normalDaily;
    let seconds;
    if(boss)seconds=r.bossWait;
    else if(site.elite)seconds=r.eliteWait;
    else if(site.home==="plorant")seconds=site.resource?r.plorantGatherWait:r.plorantNormalWait;
    else if(site.home==="north-ebisdo")seconds=site.resource?r.northGatherWait:r.northNormalWait;
    else seconds=site.resource?r.gatherWait:r.normalWait;
    site.respawn=site.recharge=seconds;
  }
  function hubs(byId){
    const locate=([home,id,name,dx,dz,camp=false])=>({home,id,name,camp,x:byId.get(home).x+dx,z:byId.get(home).z+dz});
    const waypoints=[
      ["port","quay","南湾埠头",20,105,true],["port","west","西湾旧港",-126,32],
      ["port","east","东湾盐田",111,47.5],["port","wind","风车高坡",-94,-57],
      ["port","outpost","北崖前哨",31,-105],
      ["guild","tavern","滑稽小黑屋",33.5,90.35,true],["guild","arcade","十字集市",-41,1],
      ["guild","hall","联合工会",102,-81],["guild","pasture","麦风磨坊",-203,198],
      ["guild","foundry","铜轨工场",204,-126]
    ].map(locate);
    const forges=[["port","quayForge","埠头锻造台",12.1,106.25],["guild","guildForge","工会锻造台",42,87]].map(locate);
    return {waypoints,forges};
  }
  function populate(sites,byId,place,plant){
    const at=(id,opts)=>Object.assign(sites.find(s=>s.id===id),opts);
    place("west-stag","deer",-47,-10,"supply");
    // Starter rewards are shared by the pier and both branches.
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
    at("west-pack",{heavyCd:5,leader:true});
    at("east-pack",{type:"shell",kind:"brute",name:"古礁岩甲兽",leader:true,pattern:"slam"});
    at("chime",{type:"dockCrab",kind:"bellcrab",name:"浅滩镇关兽·鸣钟巨蟹",ranged:false,special:"slam",reach:3.8,heavyCd:4.1,warning:.78,weapon:undefined});
    // Fixed survey anchors also seed the scenery. Playable positions are set after the survey.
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
    // Local stock, patrols and named encounters.
    const props={
      crate:["封魔晶石货箱","salt"],barrel:["橡木酒桶","salt"],lamp:["魔导路灯","bud"],amethyst:["紫晶簇","bud"],canister:["水幕凝露补给罐","dew"]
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
    const kinds={rat:"crab",thug:"shell",hound:"deer",clock:"snail",guard:"shell",rift:"shell"};
    function patrol(id,skin,x,z,opts){
      place(id,kinds[skin],x,z,opts.isBoss?"tower":opts.leader?"reef":"supply",{skin,size:1,amount:1,...opts},"guild");
    }
    patrols.forEach((skin,i)=>patrol("patrol-"+i,skin,...plan.patrols[i],{loot:i===13?"dew":i%2?"bud":"salt"}));
    patrol("alley","thug",...west,{leader:true,size:1.38});
    patrol("market","clock",...market,{leader:true,size:1.46});
    patrol("stairs","guard",...plan.stairs,{leader:true,size:1.45});
    patrol("rift","rift",...plan.rift,{isBoss:true,size:1.92,pattern:"boss_clock",heavyCd:9,warning:1.65});
    // Each spur has an approach reward, a choice of fights and a landmark.
    // Keep the pier and story encounters at their previous positions.
    const growing=[
      ["cantor",15,56,"mana",3],["edge",49,33,"focus",2],["cut",-51,8,"focus",2],
      ["lily",-100,9,"mana",3],["coast",103,22,"mana",3],["quay",145,-15,"focus",2],
      ["wheat",-120,-50,"focus",2],["mill",-107,-68,"mana",3],
      ["shale",-65,-117,"bud",4],["scree",-27,-125,"focus",3],
      ["crag",25,-111,"bud",4],["pool",66,-63,"mana",3],
      ["mist",98,-77,"focus",3],["watch",129,-94,"mana",6]
    ];
    for(const [id,x,z,loot,value] of growing){
      plant("port","vein-"+id,x,z,z< -70?220:z<0?150:95,loot,value);
      at("vein-"+id,{name:byReward[loot]?.name||"魔晶簇"});
    }
    const cliffs=[
      ["ridge","deer",-109,-35,"mana",3],
      ["sail","ray",-103,-78,"focus",2],
      ["mill","shell",-83,-95,"focus",0,true],
      ["reef","crab",-72,-116,"bud",3],
      ["shelf","snail",-46,-124,"mana",5],
      ["surf","ray",-21,-120,"salt",0,true],
      ["horn","deer",-50,-73,"focus",3],
      ["otter","crab",-17,-65,"mana",3],
      ["scout","shell",-5,-89,"focus",3],
      ["gate","deer",29,-87,"salt",2],
      ["cliff","snail",53,-100,"mana",0,true],
      ["mist","ray",74,-78,"bud",3],
      ["cove","shell",68,-38,"focus",2],
      ["east","crab",105,-52,"mana",3],
      ["rise","deer",111,-83,"focus",3],
      ["watch","shell",138,-96,"bud",0,true]
    ];
    cliffs.forEach(([key,type,x,z,loot,amount,elite],i)=>{
      place("cliff-"+key,type,x,z,elite?"reef":"supply",{loot,amount:elite?0:amount,elite:!!elite,
        eliteReward:key==="cliff"?"metal":undefined,
        materialIndex:key==="surf"?0:i%3,size:elite?1.32:1.02});
    });
    // Spend the new wind spell on this earth target. Its material upgrades
    // the starting card before the ice gate, regardless of the outer hunt.
    at("cliff-mill",{coreSlot:0});
    at("cliff-surf",{coreSlot:1});
    at("cliff-watch",{coreSlot:2});
    // Join the city patrols to the caravan ring, with advanced rewards at the ends.
    const march=[
      ["bridge","rat",204,132,"mana",3],["coach","thug",284,97,"focus",2],["inn","hound",366,28,"salt",1],
      ["factory","clock",230,-36,"focus",3],["copper","guard",300,-101,"focus",0,true],
      ["ridge","hound",164,-184,"mana",3],["pass","clock",54,-194,"focus",2],
      ["pine","guard",-142,-187,"bud",0,true],["den","hound",-287,-77,"bud",1],
      ["mine","guard",-284,19,"salt",0,true],["grain","thug",-184,129,"mana",3],
      ["field","rat",-169,237,"focus",2],["south","hound",-75,195,"mana",3],
      ["road","thug",73,228,"salt",2],["ruins","clock",143,201,"mana",0,true],
      ["camp","hound",221,216,"bud",2]
    ];
    // Two guild guards share an element. Split the three skill caches by
    // hero palette so walking here with a different hero still yields all three.
    const guildCores={copper:2,mine:0,ruins:1};
    march.forEach(([key,skin,x,z,loot,amount,elite])=>{
      patrol("road-"+key,skin,x,z,{loot,amount,
        elite:!!elite,eliteReward:key==="pine"?"metal":undefined,coreSlot:guildCores[key],size:elite?1.35:1});
    });
    for(const [id,loot,amount] of [["supplies-2","mana",3],["supplies-4","focus",2],["supplies-11","focus",2],
        ["supplies-14","mana",3],["supplies-6","mana",2],["supplies-8","mana",2],["supplies-13","mana",2],
        ["supplies-15","mana",3],["supplies-17","mana",2],["supplies-21","mana",2]])at(id,{loot,amount});
    const rewards=haart?{}:ric?{alley:3,stairs:1,rift:5,"east-pack":6,chime:7}:{"west-pack":2,"east-pack":3,chime:5,alley:4,stairs:6,rift:7};
    for(const s of sites){
      delete s.unlockSkill;
      if(rewards[s.id]!=null)s.unlockSkill=rewards[s.id];
      delete s.weapon;
      if(s.role==="reef"&&!s.resource&&s.home==="wood")s.leader=true;
      if(s.isBoss||s.leader){
        s.firstOnly=true;
        if(s.home==="port"||s.home==="guild")s.amount=0;
      }
      if(s.elite)s.amount=0;
    }
  }
  // Keep the original journal keys when thinning or reordering the road stops.
  function addRoutes(sites,byId){
    const definitions=globalThis.GrandeRoutes;
    if(!definitions)return sites;
    const authored=new Map(sites.map(a=>[a.id,a]));
    for(const [id,point] of Object.entries(definitions.coast)){
      if(!point.source)continue;
      const source=authored.get(point.source),hp=point.durability;
      if(!source||source.leader||source.elite||source.isBoss||source.unlockSkill!=null||
        !!source.resource!==(hp!=null)||hp!=null&&(!Number.isSafeInteger(hp)||hp<=0))
        throw Error("道路点位配置无效 · "+id);
      const a={...source,id,nearRoute:true};
      if(a.resource){
        a.hp=hp;a.size*=.88;
        if(a.home==="port")a.name=byReward[point.reward?.[0]]?.name||a.name;
      }
      sites.push(a);
    }
    return CoastTables.positionSites(sites,definitions.coast,byId);
  }
  function applyMonsters(sites){
    const rows=source.GrandeData.monsters;
    CoastTables.checkMonsters(rows,sites);
    for(const s of sites){
      if(s.resource){daily(s);continue;}
      const {name,ring,hp,poise,power,heavyMult,element,interval,formation,count,windup,heavyCd,warning,breakWindow}=rows[s.monsterId||s.id];
      Object.assign(s,{name,hp,poise,power,heavyMult,element,interval,formation,count,windup,heavyCd,warning,breakWindow});
      if(s.regionSite)s.ringLabel=ring;else s.ring=ring;
      // Formation is authoritative for both initial placement and CSV reloads.
      daily(s);
    }
  }
  function worldEvents(byId){
    const defs=[
      // 4 处【城邦风物奇遇】（首通永久奖励：元素珠槽上限 +1，10 -> 14）
      {id:"adv-port",home:"port",kind:"adventure",name:"浅滩牧场晶簇",lx:-45,lz:46.4,
        intro:[
          ["hunter","哎哟，几只偷食漏网晶簇的狂躁蟹钻进浅滩牧场了，再啃下去连蓄水槽都要被夹穿！","urgent"],
          ["knibbs","包在我身上，两下把这群偷嘴的家伙清干净！","resolve"]
        ],
        outro:[
          ["knibbs","蟹壳底下还压着一枚成色极纯的聚灵海珠，镶进珠匣正好能多添一格槽位。","relieved"],
          ["hunter","这枚海珠本就是早年渔会留下的旧物，会长尽管收着！","relieved"]
        ],
        spawns:{type:"crab",kind:"crab",name:"偷晶狂躁蟹",element:"ice",count:4,hp:320,poise:56,power:11,size:1.05}},
      {id:"adv-guild",home:"guild",kind:"adventure",name:"失窃的陈年酒桶",lx:-65.2,lz:56,
        intro:[
          ["informant","那几个趁乱顺走小黑屋陈年麦酒的醉鬼就躲在这条后巷里，桶塞都快被撬松了！","urgent"],
          ["ric","敢顺我酒窖里的压箱货……把酒桶放下，人可以滚远点。","scorn"]
        ],
        outro:[
          ["ric","木桶没漏，封泥底下嵌的储魔铜环也完好无损。拿来扩充珠匣正好顺手。","relieved"],
          ["informant","嘿嘿，老板这桶陈酿保住了，明晚咱们又能喝上口热乎的！","wry"]
        ],
        spawns:{skin:"thug",type:"shell",kind:"brute",name:"偷酒醉鬼",element:"fire",count:3,hp:460,poise:72,power:14,size:1.08}},
      {id:"adv-plorant",home:"plorant",kind:"adventure",name:"积灰的废晶箱",lx:-99.1,lz:-62.2,
        intro:[
          ["haart","……等一下，侧廊窗台上那摞厚得像砖头的东西，是魔法部主任派人塞过来的季度催审公文吧。","concern"],
          ["haart","趁没人路过，把旁边这口废晶箱敲碎，连纸带盒一块埋进碎晶堆里。","dry"]
        ],
        outro:[
          ["haart","眼不见心不烦。箱底还剩一枚学院早年配发的扩容晶扣，正好归咱们了。","relieved"],
          ["haart","只要公文找不着我，明天的质询会就自动不存在。","wry"]
        ],
        spawns:{regionSite:true,resource:true,skin:"crate",type:"crystal",kind:"crystal",name:"积灰的废晶箱",element:"none",count:1,hp:260,poise:0,power:0,size:1.25}},
      {id:"adv-north",home:"north-ebisdo",kind:"adventure",name:"水幕活体巨螺",lx:-110.6,lz:-5.9,
        intro:[
          ["ne-broker","这只大号活体盲盒螺刚从水幕里捞上来，重得邪乎，几位手劲大要不要撬开瞧瞧？","wry"],
          ["knibbs","我最喜欢开这种海货盲盒了——哎，里头怎么钻出来一只拟态寄居蟹？！","alert"]
        ],
        outro:[
          ["knibbs","好家伙，螺壳夹层里真养着一颗通透的潮汐珠托！这趟盲盒血赚！","relieved"],
          ["ne-broker","哈哈，能在拟态蟹嘴底下掏出珠托，几位真是好彩头！","relieved"]
        ],
        spawns:{regionSite:true,skin:"shell",type:"shell",kind:"brute",name:"惊醒的拟态寄居蟹",element:"ice",count:1,hp:1850,poise:165,power:34,size:1.32,pattern:"slam",special:"slam",heavyMult:1.9,heavyCd:4.2,warning:.8}},
      // 4 处元素狂热共鸣祭坛，普攻成功产珠时再抽一颗已习得颜色。
      {id:"altar-port",home:"port",kind:"altar",name:"浅滩共鸣方碑",lx:58.8,lz:34.4,cooldown:180,duration:45,firstLoot:"mana",firstQty:8},
      {id:"altar-guild",home:"guild",kind:"altar",name:"西市共鸣方碑",lx:-41,lz:31.2,cooldown:180,duration:45,firstLoot:"focus",firstQty:6},
      {id:"altar-plorant",home:"plorant",kind:"altar",name:"紫雾共鸣方碑",lx:79.2,lz:12.4,cooldown:180,duration:45,firstLoot:"mana",firstQty:12},
      {id:"altar-north",home:"north-ebisdo",kind:"altar",name:"潮汐共鸣方碑",lx:-82.5,lz:-30.1,cooldown:180,duration:45,firstLoot:"focus",firstQty:10},
      // 4 处【限时兽潮古碑 / 大型净雾导魔塔】（首通奖励独立二阶乘区！）
      {id:"trial-port",home:"port",kind:"trial",name:"古战试炼碑·潮鸣",lx:-115.5,lz:-3.6,duration:35,
        perkKey:"orbRate",perkValue:5,perkLabel:"普攻产珠率 +5%",
        spawns:{type:"crab",kind:"crab",name:"狂暴潮鸣蟹",element:"ice",count:5,hp:280,poise:48,power:12,size:1.04}},
      {id:"trial-guild",home:"guild",kind:"trial",name:"古战试炼碑·商道",lx:-43.2,lz:-79.5,duration:35,
        perkKey:"breakDamage",perkValue:15,perkLabel:"击溃伤害 +15%",
        spawns:{skin:"hound",type:"deer",kind:"stag",name:"狂暴蚀魔猎犬",element:"dark",count:5,hp:480,poise:68,power:18,size:1.06}},
      {id:"trial-plorant",home:"plorant",kind:"purifier",name:"大型净雾导魔塔",lx:15.2,lz:44,clearRadius:11.5,
        perkKey:"weakDamage",perkValue:15,perkLabel:"弱点伤害 +15%",
        lines:[
          ["haart","这座矿道岔路的大型净雾导魔塔只是晶芯松了。重新接通回路，周围一圈的紫雾就能散干净。","thoughtful"],
          ["ric","视野敞亮多了，顺手调校出的棱镜折射还能照出魔物甲壳的弱点缝隙。","relieved"]
        ]},
      {id:"trial-north",home:"north-ebisdo",kind:"trial",name:"古战试炼碑·沧澜",lx:74.9,lz:-104.7,duration:35,
        perkKey:"superCrit",perkValue:20,perkLabel:"超暴击率 +10%",
        spawns:{regionSite:true,skin:"hunter",type:"deer",kind:"stag",name:"狂暴棘鳍猎手",element:"earth",count:5,hp:920,poise:110,power:28,size:1.06}}
    ];
    const out=[];
    for(const e of defs){
      const area=byId.get(e.home);
      if(!area)continue;
      out.push({...e,x:area.x+e.lx,z:area.z+e.lz});
    }
    return out;
  }
  return {get tables(){return source.GrandeData;},region,haart,title,addRoutes,applyMonsters,daily,hubs,worldEvents,byReward,roster,heroLink,select,pageLink,hero,home,gate,ric,portPoint,guildX,plan,watch,tower,west,market,primary,slotKey,saveKeys,palette,order,cardId,cards,weapons,islands,populate,
    run,kit,crossing,storage,preferences,refreshWeapons};
}
globalThis.Grande=(()=>{
  if(typeof location==="undefined")return makeCampaign();
  const query=new URLSearchParams(location.search);
  return makeCampaign(query.get("hero"),query.get("run"),query.get("kit"),globalThis.document?.body?.hasAttribute?.("data-rehearsal"));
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
    const y=1.54+(1-pass)*(steps*(1-.65*grade)+grade*(hill+3.6)+rise+ridge*3.4);
    return globalThis.MeridianCourt?.terrain(x,z,y)??y;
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
  if(globalThis.MeridianCourt)roads.push(...MeridianCourt.roads);
  return {rx,rz,camp,yaw,portraitWidth:20,west,market,stairs,rift,wall,gates,places,fields,squares,roads,flights,height,inside,distance,blocks,stalls,
    supplies,patrols,pins};
}
