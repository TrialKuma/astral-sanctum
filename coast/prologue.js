"use strict";

// Story flags belong to a campaign save. All distances are in local map metres.
// A line may override the narrator. Text is always rendered as textContent.
window.Prologue=(()=>{
  const at=(zone,x,z)=>({zone,x:x+Coast.byId.get(zone).x,z:z+Coast.byId.get(zone).z});
  // A plain string inherits the encounter's speaker. For exchanges the portrait
  // and name travel with each line, including the two sides of a chapter handoff.
  const speaker=id=>(text,expression)=>[id,text,expression];
  const k=speaker("knibbs"),r=speaker("ric"),h=speaker("haart"),hunter=speaker("hunter");
  const bar=speaker("informant"),herald=speaker("herald");
  const zones=[
    {id:"shoal",...at("port",...Coast.byId.get("port").camp),radius:5,lines:[
      hunter("尼布斯会长？可算盼着熟面孔了！昨晚外湾有艘没挂旗的货船触礁跑了，漂上来几口破木箱。","relieved"),
      k("我刚下船，酒虫还没喂呢。几口破箱子至于把埠头围成这样？","wry"),
      hunter("箱缝里漏出来的紫粉邪门得很，海湾里养熟的巨兽闻了全发了狂，连去工会的北崖关道都被大蟹堵死了！","urgent"),
      k("……等会儿，这箱板残片上烙的不是联合工会的免检章吗？章纹还刻歪了半寸。","thoughtful"),
      k("拿我当年立的招牌运脏货，还堵我的酒路。行，老爷子你先把人撤回屋里，我去会会它们。","resolve")
    ]},
    {id:"bar",...at("guild",...Grande.plan.camp),radius:6,lines:[
      bar("老板，您还有心思擦杯子呢！西边后巷刚拉进来几车冒紫烟的私货，震得半条街的路灯都在乱闪，客人们全跑光了！","urgent"),
      r("跑光了正好，省得我半夜还得拖一遍地。","dry"),
      bar("议事厅那几位城邦代表还在吵归谁管呢，您不去报个信？","concern"),
      r("报给他们，明天我就得坐那儿填十张问询表。把店门替我落锁，挂上歇业盘点的牌子——我去后巷让他们把动静收一收。","thoughtful")
    ]},
    {id:"curtain",...at("port",...Grande.watch),radius:9,lines:[
      k("几个月不见，外海这道水幕还是老样子，一眼望不到顶。","neutral"),
      k("先把北崖那只拦路蟹敲服，赶在老雷克打烊前混顿热乎的。","wry")
    ]},
    {id:"steps",...at("guild",...Grande.plan.pins.steps),radius:5,lines:[
      k("前头守长阶的铁卫长眼神不对，身上全是那股甜腻的紫粉味。","alert"),
      r("八成是搬母匣经过时漏了气，把他熏迷糊了。下手留点分寸，打醒就行，别真拆了工会的门面。","dry")
    ]},
    {id:"north-road",...at("guild",...Grande.plan.pins.north),radius:6,lines:[
      k("当年修这座大钟楼的时候，可没想到有一天还得自己打上来。","fond"),
      r("谁让你建完联合工会拍拍屁股就溜。前头那头拟态巨兽被母匣喂饱了，准备动手。","weary")
    ]}
  ];
  const npcs=[
    {id:"hunter",name:"埠头老猎人",...at("port",10.7,103),lines:[
      hunter("这批破木箱顺着潮水往东西两湾漂过去了，闻着那股甜腻紫粉味儿准能找着。","concern"),
      k("西湾风车和东湾古礁是吧？行，我顺路把受惊的家伙都敲醒。","dare")],
      after:"west-pack",reply:[
        hunter("好身手，西湾的风浪总算平了！","relieved"),
        hunter("东湾古礁和北崖关口那边还有动静，清开北崖就能直通尼布斯拉姆城了。","thoughtful")]},
    {id:"informant",name:"酒吧常客",...at("guild",...Grande.plan.pins.informant),lines:[
      bar("那帮生面孔把冒紫烟的木箱全推进西边暗巷了，连街角的野狗闻了都在乱窜！","urgent"),
      r("店门落好锁，少探头看热闹。","dry")],
      after:"alley",reply:[
        bar("后巷总算消停了，路灯也不闪了！","relieved"),
        bar("不过北面十字集市那边刚传来一阵巨响，工会的传令代表正满街喊人帮忙呢！","urgent")]},
    {id:"herald",name:"工会传令代表",...at("guild",...Grande.plan.pins.herald),lines:[
      herald("雷克老板？您来得正好！集市中央那台重型押运构装体不知装了什么晶匣，突然见人就砸！","urgent"),
      r("我就是个卖酒的，你们议事厅的护卫队呢？","dry"),
      herald("全堵在东边长阶换防呢！再砸下去半个西市都要塌了，回头工会的修缮补贴算您店里！","concern"),
      r("记住你最后这句，少一个子儿我可不认账。","wry")],
      after:"market",reply:[
        herald("押运构装体总算停下了，尼布斯会长也回城了，这下西市可算保住了！","relieved"),
        herald("方才逃走的内鬼往东侧议事长阶去了，小心长阶上受紫粉影响的铁卫！","thoughtful")]}
  ];
  const encounters=[
    {id:"west-pack",
      before:[
        k("西湾领风鳐被箱里漏出的紫粉刺激得发了狂，周身全是乱流！","alert"),
        k("留神它展翅扫出来的高速风弹！","resolve")],
      after:[
        k("总算安静了。这口箱子摔得不算碎，夹层里还卡着半块铜牌……","winded"),
        k("『西市三号暗仓』。好家伙，货还没进港，接货的人就在尼布斯拉姆城里候着了。","thoughtful")]},
    {id:"east-pack",
      before:[
        k("古礁岩甲兽正狂躁地撞击礁盘，背甲下还压着散落的货箱！","alert"),
        k("小心它蓄力震地的冲击波！","resolve")],
      after:[
        k("拿这种军工黑铁当压舱配重，手笔倒不小。","thoughtful"),
        k("老雷克走前非往我包底塞那把剑，说什么走得再远也能顺着它认路回家……路是没走岔，倒先替城里扫起大门口了。","fond")]},
    {id:"chime",
      before:[
        k("盘踞北崖关口的鸣钟巨蟹把铁门堵得严严实实！","alert"),
        k("甲壳极硬，先用术式破开它的架势再全力猛攻！","resolve")],
      after:[
        k("壳还真硬，震得虎口发麻。这下关道清干净了，商队明早就能照常过车。","relieved"),
        k("半块假章，一块西市仓牌……走，去滑稽小黑屋看看老雷克今晚忙不忙。","wry")]},
    {id:"alley",
      before:[
        r("私藏违禁晶箱的暗巷头目就在前头，货箱封条还在往外渗紫烟。","thoughtful"),
        r("速战速决，别让他把货箱引炸了。","resolve")],
      after:[
        r("连封箱的铅条都没压紧就敢往城里拉，现在的生面孔真是不讲究。","scorn"),
        r("箱底垫的全是博洛伦的干菌绒……送货单签的是十字集市？行，顺路过去退个货。","thoughtful")]},
    {id:"market",
      after:[
        k("老远就听见西市叮咣乱响——老雷克，你这歇业盘点的动静可够大的！","wry"),
        r("哟，我们的甩手会长还知道回城啊？我还当你在外头野忘了门朝哪开。","dry"),
        k("少损我，南岸外湾刚漏了一船脏货，我顺着这半块假免检章摸过来的……咦，跟地上这口箱子的缺口刚好对上。","thoughtful"),
        r("看来是一条绳上的蚂蚱。方才有个搬箱子的内鬼往东边长阶跑了，像是要把剩下的母匣塞进北面钟楼里毁迹。","resolve"),
        k("那还等什么？先干活，干完回你吧台结接风酒！","dare"),
        r("酒管够，今晚的清场费记得一块结。","tender")]},
    {id:"stairs",
      after:[
        k("总算把他敲清醒了，这铁甲硬得跟北崖的螃蟹有一拼。","relieved"),
        r("钟楼顶上的报时阵被塞进母匣了，动静就在北面高街尽头。","resolve")]},
    {id:"rift",
      before:[
        r("内鬼把违禁母匣塞进钟楼报时阵，惊醒了藏在箱里的钟楼拟态巨兽！","urgent"),
        k("别让它拆了钟楼，咱们联手把它拿下！","dare")],
      after:[
        k("呼——钟摆总算停稳了。拿这种活物嵌魔晶，到底是哪个缺德行当的手笔？","relieved"),
        r("看箱底这张残留的封存条。白蜡紫印，博洛伦特纳学院地下废矿井的封条。","thoughtful"),
        k("博洛伦？那位神龙见首不见尾的院长大人，连自家后院被人掏空了都没察觉？","wry"),
        r("他八成正躲在哪间屋里睡大觉呢。走西桥过去敲敲门，就说有人替他送账单来了。","dry")]}
  ];
  const world=globalThis.GrandeWorld,region=world?null:Grande.region;
  if(region||world){
    if(!world)zones.length=npcs.length=encounters.length=0;
    zones.push(...Coast.events);
    npcs.push(...Coast.npcs);
    for(const area of world?world.regions.values():[region]){
      encounters.push(...(area.encounters||[]).map(q=>({...q})));
    }
  }
  // Rows may specify [speaker, text, expression]. Stage directions for the
  // current script live separately, so editing a line never requires text matching.
  // Each actor has two common sheets and the leads also have character-specific reactions.
  const common=["neutral","wry","concern","resolve","dry","thoughtful","urgent","relieved"];
  const faces={
    hunter:common,informant:common,herald:common,
    knibbs:[...common,"winded","dare","alert","fond"],
    ric:[...common,"weary","scorn","worried","tender"],
    haart:["neutral","wry","concern","resolve","dry","thoughtful","weary","relieved"],
    "ne-broker":["neutral","wry","concern","resolve"],
    "ne-envoy":["thoughtful","concern","resolve","relieved"]
  };
  const sheets=["","-story","-beats"];
  const directions={
    shoal:["relieved","wry","urgent","thoughtful","resolve"],
    bar:["urgent","dry","concern","thoughtful"],
    curtain:["neutral","wry"],
    steps:["alert","dry"],
    "north-road":["fond","weary"],
    hunter:["concern","dare"],
    "reply-hunter":["relieved","thoughtful"],
    informant:["urgent","dry"],
    "reply-informant":["relieved","urgent"],
    herald:["urgent","dry","concern","wry"],
    "reply-herald":["relieved","thoughtful"],
    "pre-west-pack":["alert","resolve"],
    "end-west-pack":["winded","thoughtful"],
    "pre-east-pack":["alert","resolve"],
    "end-east-pack":["thoughtful","fond"],
    "pre-chime":["alert","resolve"],
    "end-chime":["relieved","wry"],
    "pre-alley":["thoughtful","resolve"],
    "end-alley":["scorn","thoughtful"],
    "end-market":["wry","dry","thoughtful","resolve","dare","tender"],
    "end-stairs":["relieved","resolve"],
    "pre-rift":["urgent","dare"],
    "end-rift":["relieved","thoughtful","wry","dry"],
    "pl-door":[null,"relieved","wry","dare","weary","dry","concern","resolve"],
    "pl-ledger":[null,"wry","dry"],
    "pl-rising":["weary","dry"],
    "pl-air":["relieved","wry"],
    "end-pl-haze":["thoughtful"],
    "end-pl-scales":["concern"],
    "end-pl-orbit":["thoughtful"],
    "pre-pl-giant":["resolve","urgent"],
    "end-pl-giant":["relieved","thoughtful","concern","dare","weary"],
    "ne-broker":["concern","wry"],
    "reply-ne-broker":["relieved","resolve"],
    "ne-envoy":["concern","resolve"],
    "reply-ne-envoy":["relieved"],
    "pre-ne-reefkeeper":["alert"],
    "end-ne-reefkeeper":["relieved","weary","thoughtful"],
    "end-ne-lantern":["dry","wry"],
    "end-ne-warden":["alert"],
    "pre-ne-leviathan":["urgent","resolve"],
    "end-ne-leviathan":["relieved","concern","thoughtful","dare","weary","wry"]
  };
  function readLine(scene,page){
    const row=scene.lines[page];
    const hero=Grande.hero;
    const [who,text,override]=Array.isArray(row)?row:[scene.name?scene.id:hero,row];
    const speaker=npcs.find(n=>n.id===who);
    const key=scene.lines===scene.reply?"reply-"+scene.id:scene.id;
    const id=(speaker||Object.hasOwn(faces,who))?who:hero;
    const name=scene.duty&&id==="herald"?scene.duty:
      speaker?.name||(id==="ric"?"雷克老板":id==="haart"?"哈特蒙斯":"尼布斯拉姆");
    // Written notes carry the location's name. A reply from the reader
    // restores their own atlas in the same scene.
    if((world||region)&&speaker&&!faces[id]){
      return {id,name,text,expression:"neutral",atlas:speaker.portrait||null,cell:0};
    }
    const list=faces[id]||common;
    const index=Math.max(0,list.indexOf(override??directions[key]?.[page]));
    return {id,name,text,expression:list[index],atlas:id+sheets[Math.floor(index/4)],cell:index%4};
  }
  const encounterIndex=new Map(Coast.sites.map((site,i)=>[site.id,i]));
  // Completed events and read dialogue already live in the world journal.
  // Derive pending scenes from it, so a map change or a reload can't eat one.
  const epilogues=(Coast.worldEvents||[]).filter(ev=>ev.outro?.length||ev.kind==="purifier"&&ev.lines?.length)
    .map(ev=>({id:(ev.outro?"outro-":"ev-")+ev.id,event:ev.id,zone:ev.home,lines:ev.outro||ev.lines,settlement:true}));
  function next(g){
    const {player:p,story,defeated:d}=g.state,zone=g.zone();
    for(const q of epilogues)if(q.zone===zone&&g.state.worldEvents?.[q.event]&&!story[q.id])return q;
    let intro;
    for(const q of encounters){
      const m=g.state.mobs[encounterIndex.get(q.id)];
      if(!m||m.site.home!==zone)continue;
      if(d[q.id]&&!story["end-"+q.id]){
        const i=m.site.unlockSkill,loot=[];
        if(i!=null&&!g.state.unlockedSkills[i])loot.push(Rift.skills[i].name+" · 共鸣晶髓");
        if(zone==="north-ebisdo"&&q.id==="ne-leviathan")loot.push("高阶武器改造核心","深海术式残卷");
        const reward=loot.join("　·　");
        const route=!region&&q.id===Grande.gate?"西北关道与跨区驿站已开放":"";
        return {id:"end-"+q.id,lines:q.after,reward,route,settlement:true};
      }
      if(!d[q.id]&&q.before&&!story["pre-"+q.id]&&Math.hypot(p.x-m.x,p.z-m.z)<(m.site.isBoss?15:10.6))
        intro??={id:"pre-"+q.id,lines:q.before};
    }
    for(const q of zones)if(zone===q.zone&&!story[q.id]&&Math.hypot(p.x-q.x,p.z-q.z)<=q.radius)return q;
    return intro;
  }
  const islandBossOrder=["grove-gate","keeper-23","skipper-29","warden-32"];
  function endgameTask(d,z,worldTier){
    const localBoss=Coast.sites.find(a=>a.home===z&&a.isBoss&&!d[a.id]);
    if(localBoss)return ["外海险境","讨伐"+localBoss.name,localBoss.id];
    const nextBossId=islandBossOrder.find(id=>!d[id]);
    if(nextBossId){
      const site=Coast.bySite.get(nextBossId);
      const isle=site&&Coast.byId.get(site.home)?.name;
      return ["外海险境","巡猎群岛巨兽"+(isle?" · "+isle:""),nextBossId];
    }
    return ["外海险境","巡猎群岛巨兽 · 阶位 "+(worldTier||1),"warden-32"];
  }
  function nextChapterTask(d,z,worldTier){
    if(!world){
      const guild=z==="guild";
      return d.rift&&d.chime?["双城通途","前往博洛伦"]:["驿站已开",guild?"前往南埃比斯度":"前往联合工会"];
    }
    if(!d.chime)return ["浅滩异响","前往南埃比斯度","chime"];
    if(!d.rift)return ["关道已通","前往联合工会","rift"];
    if(!d["pl-giant"])return ["第三幕开启","前往博洛伦","pl-giant"];
    if(!d["ne-leviathan"])return ["第四幕开启","前往北埃比斯度","ne-leviathan"];
    return endgameTask(d,z,worldTier);
  }
  function task(g){
    const s=g.state,d=s.defeated,flags=s.story,z=g.zone();
    const area=world?.get(z)||region;
    if(area){
      const mark=s.drops.find(a=>a.home===z&&a.imprint);
      if(mark)return [area.name,"拾取共鸣晶髓","drop/"+mark.id];
      if(area.id==="plorant"){
        if(d["pl-giant"])return world?nextChapterTask(d,z,s.worldTier):[area.name,"巡游",undefined];
        if(!d["pl-haze"])return [area.name,"菌幕守卫·紫伞","pl-haze"];
        if(!d["pl-scales"])return [area.name,"走私者的金翅蛾","pl-scales"];
        if(world&&!flags["pl-door"]&&!d["pl-orbit"])return [area.name,"前往院长办公室","pl-door"];
        if(!d["pl-orbit"])return [area.name,"星庭守门人","pl-orbit"];
        return [area.name,"博洛伦魔晶巨人","pl-giant"];
      }
      if(area.id==="north-ebisdo"){
        if(d["ne-leviathan"])return world?endgameTask(d,z,s.worldTier):[area.name,"巡游",undefined];
        if(!d["ne-reefkeeper"])return [area.name,"压舱王 · 重壳","ne-reefkeeper"];
        if(world&&!flags["ne-envoy"]&&!d["ne-lantern"])return [area.name,"前往水货栈市问讯","ne-envoy"];
        if(!d["ne-lantern"])return [area.name,"沉庭幽灯","ne-lantern"];
        if(!d["ne-warden"])return [area.name,"棘鳍巡潮官","ne-warden"];
        return [area.name,"水幕巡界主 · 沧渊龙鳐","ne-leviathan"];
      }
      const nextStop=Rift.order.slice(1).map(i=>Coast.sites.find(a=>a.home===z&&a.unlockSkill===i&&!d[a.id])).find(Boolean);
      const target=nextStop||(!d[area.gate]&&Coast.bySite.get(area.gate));
      return [area.name,target?target.name:"巡游",target?.id];
    }
    if(z!=="port"&&z!=="guild"){
      if(world&&d["ne-leviathan"])return endgameTask(d,z,s.worldTier);
      return ["远行",Coast.byId.get(z).name+" · 巡猎群岛巨兽"];
    }
    const guild=z==="guild",title=guild?"歇业盘点":"浅滩异响";
    const step=(msg,id)=>[title,msg,id];
    const loot=s.drops?.find(a=>a.home===z&&a.kind&&a.imprint);
    if(loot)return step(loot.kind==="core"?"拾取共鸣晶髓":"拾取锻材","drop/"+loot.id);
    // A single destination is enough. Combat and rewards teach the mechanics.
    if(guild){
      if(!d.rift){
        if(!flags.informant&&!d.alley)return step("找酒吧常客","informant");
        if(!d.alley)return step("击败暗巷头目","alley");
        if(!flags.herald&&!d.market&&!d.stairs)return step("找集市传令代表","herald");
        if(!d.market&&!d.stairs)return step("拆停失控押运构装体","market");
        if(!d.stairs)return step("击败议事厅铁卫长","stairs");
        return step("击败钟楼拟态巨兽","rift");
      }
    }else if(!d.chime){
      if(!flags.hunter&&!d["west-pack"])return step("找埠头老猎人","hunter");
      if(!d["west-pack"])return step("击败西湾领风鳐","west-pack");
      if(!d["east-pack"])return step("击败东湾古礁岩甲兽","east-pack");
      return step("击败北崖鸣钟巨蟹","chime");
    }
    return nextChapterTask(d,z,s.worldTier);
  }
  function connect(game,view,clear){
    const by=id=>document.getElementById(id),s=game.state,p=s.player;
    const layer=by("story-layer"),line=by("line"),quest=by("quest"),talk=by("speak"),stage=by("app");
    const supplies=game.supplies,clerk=supplies?.clerk;
    const roster=clerk?[...npcs,clerk]:npcs;
    const bubbles=roster.map(n=>{
      const b=document.createElement("button");b.className="npc";b.hidden=true;b.textContent=n.name;b.setAttribute("aria-label",n.name);
      by("play-hud").append(b);
      b.onclick=()=>{
        if(s.aim||!s.running)return;
        const distance=Math.hypot(n.x-p.x,n.z-p.z);
        if(distance<4.6)converse(n);
        else game.news(n.name+" · "+Math.ceil(distance)+" m");
      };
      return b;
    });
    const eventBubbles=new Map();
    function getEventBubble(ev){
      if(eventBubbles.has(ev.id))return eventBubbles.get(ev.id);
      const b=document.createElement("button");
      b.className="npc world-event";b.dataset.eventKind=ev.kind;b.hidden=true;
      b.textContent=ev.name;b.setAttribute("aria-label",ev.name);
      by("play-hud").append(b);
      b.onclick=()=>{
        if(s.aim||!s.running)return;
        const distance=Math.hypot(ev.x-p.x,ev.z-p.z);
        if(distance<4.6)triggerEvent(ev);
        else game.news(ev.name+" · "+Math.ceil(distance)+" m");
      };
      eventBubbles.set(ev.id,b);
      return b;
    }
    const station=by("station");
    station.onclick=()=>{
      if(!s.running)return;
      clear();game.warpToZone(game.zone()==="guild"?"port":"guild");
    };
    let active,page,near,nearEvent,facility,cache,receipt;
    let waitingId="",afterReward=0,quietUntil=0;
    const portrait=by("line-art"),speakerName=by("speaker-name"),speech=by("speech");
    const portraits=new Map();
    function loadPortrait(atlas,cell){
      const frame=globalThis.CoastDelivery?.catalog?.faces?.[atlas]?.[cell];
      const key=frame||atlas;
      if(!portraits.has(key)){
        const img=new Image();
        img.alt="";img.draggable=false;
        const sheet=atlas.startsWith("./coast/assets/")?atlas:"./coast/assets/dialogue/"+atlas+".webp";
        if(frame){
          img.className="expression";
          img.onerror=()=>{img.onerror=null;img.className="";img.src=sheet;};
        }
        img.src=frame||sheet;
        portraits.set(key,img);
      }
      return portraits.get(key);
    }
    function show(){
      const {id,name,text,expression,atlas,cell}=readLine(active,page);
      const last=page===active.lines.length-1;
      speakerName.textContent=name;
      speech.textContent=text;
      const img=atlas?loadPortrait(atlas,cell):null;
      portrait.hidden=!img;portrait.classList.toggle("single",!!atlas?.startsWith("./coast/assets/"));
      if(portrait.firstChild!==img)portrait.replaceChildren(...(img?[img]:[]));
      portrait.dataset.speaker=id;
      portrait.dataset.expression=expression;
      portrait.dataset.cell=cell;
      line.querySelector("small").textContent=last?"◆":"▾";
      line.setAttribute("aria-label",name+"，"+text+"　"+(last?"结束对话":"下一句"));
      const upcoming=!last&&readLine(active,page+1);
      if(upcoming?.atlas)loadPortrait(upcoming.atlas,upcoming.cell);
    }
    function start(q){
      if(!q||active||!s.running)return;
      waitingId="";
      active=q;page=0;clear();s.running=false;stage.classList.add("speaking");layer.hidden=false;show();
    }
    function advance(){
      if(!active)return;
      if(++page<active.lines.length){show();return;}
      const finishedId=active.id;
      s.story[finishedId]=true;
      if(world&&finishedId==="end-market"){
        s.banners.push({title:"同行汇合 · 尼布斯拉姆入队",sub:"野外属性双人同步成长"});
      }else if(world&&finishedId==="pl-door"){
        s.banners.push({title:"全员汇合 · 三人同行开启",sub:"野外属性三人同步成长"});
      }else if(world&&finishedId==="end-rift"){
        s.banners.push({title:"第三幕开启 · 前往博洛伦",sub:active.reward||"紫雾商道已开放"});
      }else if(world&&finishedId==="end-pl-giant"){
        s.banners.push({title:"第四幕开启 · 前往北埃比斯度",sub:active.reward||"北崖航线已开放"});
      }else if(world&&finishedId==="end-ne-leviathan"){
        s.banners.push({title:"外海险境开放 · 巡猎群岛巨兽",sub:active.reward||"东北八座群岛航线已解锁"});
      }else if(active.reward||active.route){
        s.banners.push({title:active.route||active.reward,sub:active.route?active.reward:""});
      }
      portrait.replaceChildren();portraits.clear();
      game.save();active=null;layer.hidden=true;stage.classList.remove("speaking");s.running=true;
      quietUntil=s.time+1.2;
      by("terrain").focus({preventScroll:true});
    }
    line.onclick=advance;layer.onclick=e=>{if(e.target===layer)advance();};
    function converse(n){
      if(n===clerk){start(supplies.converse());return;}
      start({...n,lines:s.defeated[n.after]&&n.reply?n.reply:n.lines});
    }
    function triggerEvent(ev){
      const res=game.interactWorldEvent?.(ev.id);
      if(res?.lines?.length&&res.kind!=="purifier")start({id:"ev-"+ev.id,lines:res.lines});
    }
    talk.onclick=()=>{
      if(s.aim||!s.running||s.travel||talk.hidden)return;
      if(facility&&s.running&&facility===s.court?.room){
        clear();
        if(view.useFacility(s))supplies?.operate(facility);
        return;
      }
      if(receipt){start(supplies.receipt());return;}
      if(cache){
        const event=supplies.open(cache.id);
        if(event?.lines)start(event);
        else if(event){cache=null;talk.hidden=true;}
        return;
      }
      if(nearEvent)triggerEvent(nearEvent);
      else if(near)converse(near);
    };
    function update(enabled,occupied=false){
      const visible=enabled&&!active;
      quest.hidden=!visible;near=null;nearEvent=null;
      const z=game.zone(),[x,y]=Coast.warps[z];
      const canCrossStation=z==="port"?(!!s.defeated.chime&&game.canTravel("guild")):(!!s.defeated[Grande.gate]||game.canTravel("port"));
      station.hidden=!(visible&&!s.aim&&(z==="port"||z==="guild")&&canCrossStation&&Math.hypot(p.x-x,p.z-y)<Coast.spring.radius);
      if(!station.hidden)station.textContent=z==="port"?(world&&!s.story.act2Started?"前往尼布斯拉姆":"前往联合工会"):"前往南埃比斯度";
      let nearest=4.6;
      roster.forEach((n,i)=>{
        const b=bubbles[i],d=Math.hypot(n.x-p.x,n.z-p.z);
        b.hidden=!(visible&&d<15&&(n!==clerk||supplies.visible(s,n)));
        if(b.hidden)return;
        if(d<nearest&&(n!==clerk||supplies.canTalk())){nearest=d;near=n;}
        const pt=view.screenPoint(n.x,view.ground(n.x,n.z)+2.85,n.z);
        // The field HUD lays out all nearby interactions against this same anchor.
        b.anchor=pt;
        b.classList.toggle("known",!!s.story[n.id]);
      });
      for(const ev of Coast.worldEvents||[]){
        const st=game.worldEventStatus?.(ev.id);
        const d=ev.home===z?Math.hypot(ev.x-p.x,ev.z-p.z):Infinity;
        if(!visible||!st||st.hidden||d>=15){
          const existing=eventBubbles.get(ev.id);
          if(existing)existing.hidden=true;
          continue;
        }
        const b=getEventBubble(ev);
        b.hidden=false;
        b.anchor=view.screenPoint(ev.x,view.ground(ev.x,ev.z)+2.65,ev.z);
        b.classList.toggle("known",!!st.done);
        if(d<nearest&&!game.inCombat?.()){nearest=d;nearEvent=ev;near=null;}
      }
      facility=visible&&s.running&&!s.aim&&!s.travel&&view.facilityLabel?s.court?.room:null;
      cache=visible&&!facility?supplies?.nearby():null;
      receipt=visible&&!facility&&!cache&&supplies?.canRead();
      if(visible&&supplies&&!document.body.classList.contains("court-focus"))supplies.afterFocus();
      talk.hidden=(!near&&!nearEvent&&!facility&&!cache&&!receipt)||!!s.aim;
      if(facility){
        const label=view.facilityLabel(facility);
        if(talk.textContent!==label)talk.textContent=label;
      }else if(receipt){
        if(talk.textContent!=="读回执")talk.textContent="读回执";
      }else if(cache){
        const label=supplies.label(cache);
        if(talk.textContent!==label)talk.textContent=label;
      }else if(nearEvent){
        const st=game.worldEventStatus(nearEvent.id);
        if(st&&talk.textContent!==st.label)talk.textContent=st.label;
      }else if(near){
        const verb=(region||world?.get(near.zone))&&!near.portrait&&!faces[near.id]?"查看":"交谈";
        const label=verb+" · "+near.name;
        if(talk.textContent!==label)talk.textContent=label;
      }
      if(!visible){quietUntil=s.time+1.2;return;}
      const [title,goal,id]=supplies?.objective()||task(game);
      if(quest.firstChild.textContent!==title||quest.lastChild.textContent!==goal){
        quest.firstChild.textContent=title;quest.lastChild.textContent=goal;
      }
      s.goalId=id;s.guide=npcs.find(n=>n.id===id)||s.mobs.find(m=>m.site.id===id&&game.available(m));
      if(id?.startsWith("drop/")){
        const d=s.drops.find(a=>"drop/"+a.id===id);
        if(d)s.guide={x:d.x,z:d.z,name:d.kind==="core"?"共鸣晶髓":"锻材"};
      }
      if(!s.running)return;
      const q=next(game);
      if(!q){waitingId="";return;}
      if(!q.settlement){
        if(!s.aim&&!s.travel&&s.time>=quietUntil)start(q);
        return;
      }
      // Give the killing blow, pickup trails and reward banners their own time.
      // Never clear an active stick, camera gesture or follow-up attack.
      if(q.id!==waitingId){waitingId=q.id;afterReward=s.time+2.5;}
      if(occupied||s.travel||s.aim||s.activeEvent||s.court?.inside||s.fallenAt!=null||s.recoverUntil!=null||
          p.moving||p.roll||p.swing?.pending||p.shotCd>0||p.stunUntil>s.time||s.shots.length||
          s.banners.length||s.awakenings?.length||game.inCombat?.()){
        quietUntil=s.time+1.2;
        return;
      }
      if(s.time>=afterReward&&s.time>=quietUntil)start(q);
    }
    return {update,advance,talk:()=>(nearEvent||near||facility||cache||receipt)&&talk.click(),get active(){return !!active;}};
  }
  function passage(T,scene,scans){
    const bridge=Coast.bridges.find(b=>b.to==="guild"),mid=Coast.crossing(bridge,.5);
    const gatehouse=new T.Group();
    gatehouse.name="七邦商道 · 关卡";
    gatehouse.position.set(mid.x,mid.y-.06,mid.z);
    gatehouse.rotation.y=Math.atan2(mid.dx,mid.dz);
    scene.add(gatehouse);
    let pending=false,grille;
    function assemble(){
      // The 6.2 m deck passes under the same asymmetric arch as the city gates.
      const width=bridge.width/.55;
      const stone=scans.model("entry",width,6.74,2.41);
      const front=scans.model("aisle",width*.89,2.46,1.5);
      grille=scans.model("doors",bridge.width+.26,5.31,.83);
      stone.position.x=width*.019;
      front.position.set(0,6.05,.51);
      const back=front.clone();
      back.rotation.y=Math.PI;back.position.z=-.51;
      gatehouse.add(stone,front,back,grille);
    }
    return (g,atlas)=>{
      const d=Math.hypot(g.state.player.x-mid.x,g.state.player.z-mid.z);
      gatehouse.visible=atlas||d<80;
      if(!grille&&!pending&&(atlas||d<106)){
        pending=true;
        scans.prepare(["entry","aisle","doors"]).then(assemble).catch(error=>{
          console.error(error);pending=false;
        });
      }
      if(grille)grille.visible=!g.canTravel("port")||!g.canTravel("guild");
    };
  }
  return {npcs,zones,encounters,readLine,next,task,connect,passage};
})();
