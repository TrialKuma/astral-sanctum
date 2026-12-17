"use strict";

// Story flags belong to a campaign save. All distances are in local map metres.
// A line may override the narrator. Text is always rendered as textContent.
window.Prologue=(()=>{
  const {ric,hero,gate}=Grande;
  const at=(zone,x,z)=>({zone,x:x+Coast.byId.get(zone).x,z:z+Coast.byId.get(zone).z});
  // A plain string inherits the encounter's speaker. For exchanges the portrait
  // and name travel with each line, including the two sides of a chapter handoff.
  const speaker=id=>(text,expression)=>[id,text,expression];
  const k=speaker("knibbs"),r=speaker("ric"),hunter=speaker("hunter");
  const bar=speaker("informant"),herald=speaker("herald");
  const zones=[
    {id:"shoal",...at("port",...Coast.byId.get("port").camp),radius:5,lines:ric?[
      r("啧，这就是那疯子上岸的滩涂？源质漏得满地都是。"),
      k("总比闷在深渊里强！来都来了，帮我把剩下的残片也清了吧。")
    ]:[
      hunter("尼布斯会长？！真是你！刚才外海水幕炸开一道口子，几团光球全砸进海湾了！"),
      k("哈哈，活着游回来了！就是半路剥掉了大半源质，现在浑身虚得连刀都快抡不动。"),
      hunter("那些光球把海湾里的领主兽全喂疯了，北面去工会的关道也被巨蟹堵死，你可得管管！")
    ]},
    {id:"bar",...at("guild",...Grande.plan.camp),radius:6,lines:ric?[
      bar("老板，您柜台底下那把左轮烫得冒紫烟了！街上的魔晶货箱也全在响！"),
      r("……行了，今天温柔酒保的人设到此为止。尼布斯那疯子居然真从深渊往回爬了。"),
      bar("啊？会长回来了？那咱们这是要关门接风，还是报给议事厅？"),
      r("报给那帮代表，明天我就得填十张表。把店看好，我出去把漏进城里的脏东西清干净。")
    ]:[
      r("哟，我们的传奇会长还知道顺着佩剑找门啊？动静闹得半座城都睡不着。"),
      k("别提了，要不是你这把剑指路，我差点交代在水幕外头。接风酒温好了没？"),
      r("酒管够，但你漏过来的源质把钟楼都捅出缝了。"),
      k("哈哈，老规矩，打完架再算账！")
    ]},
    {id:"curtain",...at("port",...Grande.watch),radius:9,lines:[
      "外海的水幕像高墙一样直插云霄，刚刚撞破的缺口还在泛着微光。",
      ric?"尼布斯就是从这儿硬闯回来的……真是个不要命的疯子。":"西北关口后面就是尼布斯拉姆。等收回源质，去滑稽小黑屋喝他个痛快！"]},
    {id:"steps",...at("guild",...Grande.plan.pins.steps),radius:5,lines:[
      herald("小心！议事厅长阶的铁卫长被深渊裂隙逸出的黑雾缠住了，见人就砍！"),
      ric?r("凡人铁甲也敢硬接深渊气息，纯粹找罪受。退后，我来替他松松筋骨。"):k("连工会铁卫都中招了？让我敲醒他！")]},
    {id:"north-road",...at("guild",...Grande.plan.pins.north),radius:6,lines:[
      ric?r("当年尼布斯建完联合工会拍拍屁股就溜，烂摊子全丢在城里。"):k("当年修这座大钟楼的时候，可没想到有一天还得自己打上来。"),
      ric?r("明明只是打赌替人看个深渊大门，怎么还得兼职市政清障啊……"):k("钟楼顶上的裂口越来越大了，一口气砸碎它！")]}
  ];
  const npcs=[
    {id:"hunter",name:"埠头老猎人",...at("port",10.7,103),lines:[
      "滩涂上的灵木和晶簇吸了你漏出来的源质，正好拿去补补亏空的体魄。",
      ric?r("难怪这片浅滩的草木灵气这么躁，原来全是他撒出来的。"):k("正合我意！那几团大块的源质残片往哪边飞了？"),
      "一团青光钻进了西湾风车那头的领风鳐肚子里，顺着西路找过去准没错！"],
      after:"west-pack",reply:["好身手，西湾的风浪总算平了！",ric?"东湾古礁那边还有动静，去瞧瞧吧。":"还有一团琥珀色的重光砸进了东湾古礁，把岩甲兽闹得直撞礁石，快去收回来吧。"]},
    {id:"informant",name:"酒吧常客",...at("guild",...Grande.plan.pins.informant),lines:[
      "老板，博洛伦商队刚卸在街上的封魔晶货箱全过载发烫了，再不劈开泄劲儿非炸不可！",
      ric?r("全是被左轮共鸣勾起来的。西边仓街怎么也在吵？"):k("老雷克这后街比以前还热闹啊，哪儿出乱子了？"),
      "一伙黑市混混在西边暗巷偷吸漏出来的深渊渣子，这会儿已经疯得六亲不认了！"],
      after:"alley",reply:["暗巷总算消停了，那帮蠢货以后再不敢乱碰深渊气息了。","快去北面十字集市吧，工会的传令代表正满大街找救兵呢！"]},
    {id:"herald",name:"工会传令代表",...at("guild",...Grande.plan.pins.herald),lines:[
      "大事不妙！城北钟楼顶上裂开一道紫缝，集市里的发条治安巡卫全受干扰失控了！",
      ric?r("我就是个开酒吧卖酒的，你们七城邦代表不管？"):k("发条巡卫怎么连自家人也打？"),
      "代表们都被困在议事厅里了！求您先把西市领头那台暴走发条机拆停吧！"],
      after:"market",reply:["集市的发条卫总算停摆了，多亏有您出手！","但东侧长阶的铁卫长也被深渊气息缠上了，得穿过长阶才能上北端钟楼封住裂口！"]}
  ];
  const encounters=[
    {id:"west-pack",before:["西湾领风鳐吞下源质残片，周身卷起了失控的气流！","小心它展翅扫出的高速风弹！"],
      after:ric?["逸散的风系源质总算消停了。"]:[k("呼——这团风系源质总算收回肚子里了，浑身轻快不少！"),k("手里的气劲顺多了，连劈风斩浪的招式都一块找回来了！")]},
    {id:"east-pack",before:["吞下重岩源质的古礁岩甲兽正在狂暴撞击礁盘！","留神它蓄力震地的冲击波！"],
      after:ric?[r("这么浓的源质核……尼布斯在深渊里到底经历了多凶的规则冲突？")]:[
        k("第二团源质归位！背后的佩剑总算不跟着乱颤了……还记得老雷克当年递剑时怎么说的来着？"),
        r("剑给你，枪留我这儿。只要剑没断，哪怕掉进深渊最底下也能顺着味儿摸回来。"),
        k("哈哈，剑完好无损，人也全须全尾！等会儿非喝光他窖里的好酒不可。")]},
    {id:"chime",before:["盘踞北崖关口的鸣钟巨蟹吞下了最大一块源质碎核！","甲壳极硬，用术式破开它的架势再全力猛攻！"],
      after:ric?[r("海湾这头的余波清干净了，总算能回小黑屋清静两天。")]:[
        k("痛快！散在海湾里的源质收回七八成，这身筋骨总算热开了！"),
        k("西北关道通了——走，去尼布斯拉姆的滑稽小黑屋，给老雷克一个惊喜！")]},
    {id:"alley",before:["偷吸深渊气息的暗巷头目眼底泛着失控的紫光！","速战速决，抽干他身上的溢散源质！"],
      after:["连一口深渊边角料都扛不住，也敢学人做交易。","把寒气收拢回来倒还不赖……去十字集市看看还有多少乱子。"]},
    {id:"market",after:["过载的发条核心停转了，集市总算能喘口气。","但深渊共鸣真正的源头，还在北面更高处。"]},
    {id:"stairs",after:["寄生在铁甲上的深渊秽气驱散干净了。","只剩北端钟楼顶上那道正往外冒东西的裂隙了。"]},
    {id:"rift",before:["越界蚀渊兽正顺着左轮共鸣撕开钟楼顶端的深渊裂口！","展开领域，把它彻底轰回门后去！"],
      after:[r("裂口封死了，手里的左轮也总算退了温。"),k("干得漂亮啊雷克老板！我就知道城里交给你准出不了乱子！"),r("少贫嘴。酒给你温在吧台上了，自己滚过来结这趟清场费。")]}
  ];
  const world=globalThis.GrandeWorld,region=world?null:Grande.region;
  if(region||world){
    if(!world)zones.length=npcs.length=encounters.length=0;
    zones.push(...Coast.events);
    npcs.push(...Coast.npcs);
    for(const area of world?world.regions.values():[region]){
      encounters.push(...(area.encounters||[]).map(q=>({...q})));
    }
    // Visitors see the same landmarks from their own point of view.
    if((world||region.id==="plorant")&&!Grande.haart){
      const voice=ric?r:k;
      const visits={
        "pl-rising":[voice(ric?"这股雾倒合我的胃口。魔力涨了，剑却沉了几分。":"雾里开枪不够痛快，聚爆弹倒比平时更有劲！"),
          voice("导魔灯底下雾散得快。顺着灯走，先去三陆集市。")],
        "pl-air":[voice("上了学院的净雾台，手上总算有力气了。")],
        "pl-door":[voice("门缝里夹了张给院长的便笺。"),voice("例会取消……看来今天碰不上他了。")],
        "pl-ledger":[voice("矿工把两种晶面的弱点都记下了，普攻和术法各三次。")],
        "pl-haze":[voice("孢囊散了。前面就是三陆集市。")],
        "pl-scales":[voice("找到了，这一路掉的晶石原来是从矿车上偷的。")],
        "pl-orbit":[voice("星庭的路通了。去采掘斜井看看。")],
        "pre-pl-giant":[voice("先用术法染红它的韧性，再用普攻砸开外壳。"),voice("核心一露出来，普攻和术法各打三下！")],
        "pl-giant":[voice("矿道里不再落石了。"),voice("回去告诉矿工们，可以开车了。")]
      };
      for(const scene of [...zones,...npcs]){
        const lines=visits[scene.id];
        if(!lines)continue;
        scene.lines=scene.id==="pl-ledger"?[...scene.lines.slice(0,2),...lines]:lines;
      }
      for(const scene of encounters){
        if(visits["pre-"+scene.id])scene.before=visits["pre-"+scene.id];
        if(visits[scene.id])scene.after=visits[scene.id];
      }
    }
  }
  // Rows may specify [speaker, text, expression]. Stage directions for the
  // current script live separately, so editing a line never requires text matching.
  // Each actor has two common sheets and the leads also have character-specific reactions.
  const common=["neutral","wry","concern","resolve","dry","thoughtful","urgent","relieved"];
  const faces={
    knibbs:[...common,"winded","dare","alert","fond"],
    ric:[...common,"weary","scorn","worried","tender"],
    haart:["neutral","wry","concern","resolve","dry","thoughtful","weary","relieved"],
    "ne-broker":["neutral","wry","concern","resolve"],
    "ne-envoy":["thoughtful","concern","resolve","relieved"]
  };
  const sheets=["","-story","-beats"];
  const directions={
    shoal:ric?["weary","dry"]:["concern","relieved","urgent"],
    bar:ric?["urgent","thoughtful","dry","dry"]:["dry","neutral","resolve","relieved"],
    curtain:[ric?"thoughtful":"neutral",ric?"worried":"wry"],
    steps:["urgent",ric?"scorn":"dare"],
    "north-road":ric?["thoughtful","weary"]:["fond","dare"],
    hunter:["neutral",ric?"thoughtful":"dry","thoughtful"],
    "reply-hunter":["relieved","thoughtful"],
    informant:["urgent",ric?"neutral":"dry","concern"],
    "reply-informant":["relieved","urgent"],
    herald:["concern",ric?"dry":"concern","urgent"],
    "reply-herald":["relieved","thoughtful"],
    "pre-west-pack":["concern",ric?"urgent":"alert"],
    "end-west-pack":ric?["relieved"]:["winded","wry"],
    "pre-east-pack":["resolve",ric?"urgent":"alert"],
    "end-east-pack":ric?["worried"]:["fond","tender","relieved"],
    "pre-chime":["resolve","urgent"],
    "end-chime":ric?["relieved"]:["relieved","wry"],
    "pre-alley":["resolve",ric?"urgent":"dare"],
    "end-alley":[ric?"scorn":"dry","neutral"],
    "end-market":[ric?"relieved":"dry",ric?"thoughtful":"resolve"],
    "end-stairs":["neutral","resolve"],
    "pre-rift":["concern","urgent"],
    "end-rift":["relieved","wry","tender"],
    "pl-door":[null,null,"dry","wry"],
    "pl-ledger":[null,null,"dry"],
    "pl-rising":["concern","weary"],
    "pl-air":["relieved","wry"],
    "end-pl-haze":["resolve"],
    "end-pl-scales":["thoughtful"],
    "end-pl-orbit":["wry"],
    "pre-pl-giant":["resolve","neutral"],
    "end-pl-giant":["relieved","weary"],
    "ne-broker":["neutral","wry","resolve"],
    "reply-ne-broker":["concern","wry"],
    "ne-envoy":["thoughtful","concern","resolve"],
    "reply-ne-envoy":["relieved"],
    "pre-ne-reefkeeper":[ric?"urgent":"alert"],
    "end-ne-reefkeeper":["relieved"],
    "end-ne-lantern":["thoughtful"],
    "end-ne-warden":["concern"],
    "pre-ne-leviathan":[ric?"worried":"alert","resolve"],
    "end-ne-leviathan":["relieved"]
  };
  function readLine(scene,page){
    const row=scene.lines[page];
    const [who,text,override]=Array.isArray(row)?row:[scene.name?scene.id:hero,row];
    const speaker=npcs.find(n=>n.id===who);
    const key=scene.lines===scene.reply?"reply-"+scene.id:scene.id;
    const id=(speaker||Object.hasOwn(faces,who))?who:hero;
    const name=speaker?.name||(id==="ric"?"雷克老板":id==="haart"?"哈特蒙斯":"尼布斯拉姆");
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
  function next(g){
    const {player:p,story,defeated:d}=g.state,zone=g.zone();
    for(const q of zones)if(zone===q.zone&&!story[q.id]&&Math.hypot(p.x-q.x,p.z-q.z)<=q.radius)return q;
    for(const q of encounters){
      const m=g.state.mobs[encounterIndex.get(q.id)];
      if(!m||m.site.home!==zone)continue;
      if(d[q.id]&&!story["end-"+q.id]){
        const i=m.site.unlockSkill,loot=[];
        if(i!=null&&!g.state.unlockedSkills[i])loot.push(Rift.skills[i].name+" · 源质核");
        if(m.site.weapon&&!g.ownsWeapon(m.site.weapon))loot.push(m.site.id==="east-pack"?"东湾岩钢":"西市印芯");
        if(zone==="north-ebisdo"&&q.id==="ne-leviathan")loot.push("高阶武器改造核心","深海术式残卷");
        const reward=loot.join("　·　");
        const route=!region&&q.id===gate?"西北关道与跨区驿站已开放":"";
        return {id:"end-"+q.id,lines:q.after,reward,route};
      }
      if(!d[q.id]&&q.before&&!story["pre-"+q.id]&&Math.hypot(p.x-m.x,p.z-m.z)<(m.site.isBoss?15:10.6))
        return {id:"pre-"+q.id,lines:q.before};
    }
  }
  function task(g){
    const s=g.state,d=s.defeated,flags=s.story,z=g.zone();
    const area=world?.get(z)||region;
    if(area){
      const mark=s.drops.find(a=>a.home===z&&a.imprint);
      if(mark)return [area.name,"拾取源质核","drop/"+mark.id];
      const next=Rift.order.slice(1).map(i=>Coast.sites.find(a=>a.home===z&&a.unlockSkill===i&&!d[a.id])).find(Boolean);
      const target=next||(!d[area.gate]&&Coast.bySite.get(area.gate));
      return [area.name,target?target.name:"巡游",target?.id];
    }
    if(z!=="port"&&z!=="guild")return ["远行",Coast.byId.get(z).name+" · 探索航线"];
    const guild=z==="guild",title=guild?"钟楼暗影":"浅滩异响";
    const step=(msg,id)=>[title,msg,id];
    const loot=s.drops?.find(a=>a.home===z&&a.kind&&(a.imprint||a.items?.eastSteel||a.items?.marketSeal));
    if(loot)return step(loot.kind==="core"?"拾取源质核":"拾取锻材","drop/"+loot.id);
    // A single destination is enough. Combat and rewards teach the mechanics.
    if(guild){
      if(!flags.informant&&!d.alley)return step("找酒吧常客","informant");
      if(!d.alley)return step("击败暗巷头目","alley");
      if(!flags.herald&&!d.market&&!d.stairs)return step("找集市传令代表","herald");
      if(!d.market&&!d.stairs)return step("平息西市发条领主","market");
      if(!d.stairs)return step("击败长阶铁卫长","stairs");
      if(!d.rift)return step("击败钟楼蚀渊兽","rift");
    }else{
      if(!flags.hunter&&!d["west-pack"])return step("找埠头老猎人","hunter");
      if(!d["west-pack"])return step("击败西湾领风鳐","west-pack");
      if(!d["east-pack"])return step("击败东湾古礁岩甲兽","east-pack");
      if(!d.chime)return step("击败北崖鸣钟巨蟹","chime");
    }
    return d.rift&&d.chime?["双城通途","探索鹿角林"]:["驿站已开",guild?"前往南埃比斯度":"前往联合工会"];
  }
  function connect(game,view,clear){
    const by=id=>document.getElementById(id),s=game.state,p=s.player;
    const layer=by("story-layer"),line=by("line"),quest=by("quest"),talk=by("speak"),stage=by("app");
    const bubbles=npcs.map(n=>{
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
    const station=by("station");
    station.onclick=()=>{
      if(!s.running)return;
      clear();game.warpToZone(game.zone()==="guild"?"port":"guild");
    };
    let active,page,near;
    const portrait=by("line-art"),speakerName=by("speaker-name"),speech=by("speech");
    const portraits=new Map();
    function loadPortrait(atlas){
      if(!portraits.has(atlas)){
        const img=new Image();
        img.alt="";img.draggable=false;
        img.src=atlas.startsWith("./coast/assets/")?atlas:"./coast/assets/dialogue/"+atlas+".webp";
        portraits.set(atlas,img);
      }
      return portraits.get(atlas);
    }
    function show(){
      const {id,name,text,expression,atlas,cell}=readLine(active,page);
      const last=page===active.lines.length-1;
      speakerName.textContent=name;
      speech.textContent=text;
      const img=atlas?loadPortrait(atlas):null;
      portrait.hidden=!img;portrait.classList.toggle("single",!!atlas?.startsWith("./coast/assets/"));
      if(portrait.firstChild!==img)portrait.replaceChildren(...(img?[img]:[]));
      portrait.dataset.speaker=id;
      portrait.dataset.expression=expression;
      portrait.dataset.cell=cell;
      line.querySelector("small").textContent=last?"◆":"▾";
      line.setAttribute("aria-label",name+"，"+text+"　"+(last?"结束对话":"下一句"));
      const upcoming=!last&&readLine(active,page+1).atlas;
      if(upcoming)loadPortrait(upcoming);
    }
    function start(q){
      if(!q||active||!s.running)return;
      active=q;page=0;clear();s.running=false;stage.classList.add("speaking");layer.hidden=false;show();
    }
    function advance(){
      if(!active)return;
      if(++page<active.lines.length){show();return;}
      s.story[active.id]=true;
      if(active.reward||active.route)s.banners.push({title:active.route||active.reward,sub:active.route?active.reward:""});
      portrait.replaceChildren();portraits.clear();
      game.save();active=null;layer.hidden=true;stage.classList.remove("speaking");s.running=true;
      by("terrain").focus({preventScroll:true});
    }
    line.onclick=advance;layer.onclick=e=>{if(e.target===layer)advance();};
    function converse(n){
      start({...n,lines:s.defeated[n.after]&&n.reply?n.reply:n.lines});
    }
    talk.onclick=()=>{if(near&&!s.aim)converse(near);};
    function update(enabled){
      const visible=enabled&&!active;
      quest.hidden=!visible;near=null;
      const z=game.zone(),[x,y]=Coast.warps[z];
      station.hidden=!(visible&&!s.aim&&(z==="port"||z==="guild")&&s.defeated[gate]&&Math.hypot(p.x-x,p.z-y)<Coast.spring.radius);
      if(!station.hidden)station.textContent=z==="port"?"前往联合工会":"前往南埃比斯度";
      let nearest=4.6;
      npcs.forEach((n,i)=>{
        const b=bubbles[i],d=Math.hypot(n.x-p.x,n.z-p.z);
        b.hidden=!(visible&&d<15);
        if(b.hidden)return;
        if(d<nearest){nearest=d;near=n;}
        const pt=view.screenPoint(n.x,view.ground(n.x,n.z)+2.85,n.z);
        // The field HUD lays out all nearby interactions against this same anchor.
        b.anchor=pt;
        b.classList.toggle("known",!!s.story[n.id]);
      });
      talk.hidden=!near||!!s.aim;
      if(near){
        const verb=(region||world?.get(near.zone))&&!near.portrait&&!faces[near.id]?"查看":"交谈";
        const label=verb+" · "+near.name;
        if(talk.textContent!==label)talk.textContent=label;
      }
      if(!visible)return;
      const [title,goal,id]=task(game);
      if(quest.firstChild.textContent!==title||quest.lastChild.textContent!==goal){
        quest.firstChild.textContent=title;quest.lastChild.textContent=goal;
      }
      s.goalId=id;s.guide=npcs.find(n=>n.id===id)||s.mobs.find(m=>m.site.id===id&&game.available(m));
      if(id?.startsWith("drop/")){
        const d=s.drops.find(a=>"drop/"+a.id===id);
        if(d)s.guide={x:d.x,z:d.z,name:d.kind==="core"?"源质核":"锻材"};
      }
      if(!s.aim&&!s.travel&&s.running)start(next(game));
    }
    return {update,advance,talk:()=>near&&talk.click(),get active(){return !!active;}};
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
