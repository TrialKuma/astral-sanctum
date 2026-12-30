"use strict";
// Shared by the offline game and the Node compiler. CSV is the source of truth.
function makeCoastTables(){
  const keys=["skills","weapons","formulas","monsters"],heroes={knibbs:"N",ric:"R",haart:"H"};
  const palettes={knibbs:["fire","wind","earth"],ric:["dark","light","fire"],haart:["dark","light","wind"]};
  const names={skills:"技能",weapons:"武器",formulas:"公式",monsters:"怪物"};
  const fixedSkills=["N01","N02","N03","N04","N05","N06","N07","R01","R02","R03","R04","R05","R06","H01","H02","H03","H04","H05","H06"];
  const skillScale=[100,110,120,130,150,170,190,220,260,300];
  const fixedWeapons={NW1:["knibbs","wand"],RW1:["ric","blade"],HW1:["haart","wand"]};
  const extras=["return","exploit","weakBreak","sunder","quick"];
  const passives=["starter","draw","prism","burst"];
  const traits=["breakDamage","weakDamage","orbs","magic","poise","critDamage","recovery"];
  const materials=["alloy","scroll","fire","wind","earth","ice","dark","light"];
  const int=(low,high)=>[low,high,true],num=(low,high)=>[low,high,false];
  const word=n=>({limit:n}),pick=(...values)=>({values});
  const col=(key,label,check)=>({key,label,check});
  const owner=col("hero","所属角色",pick(...Object.keys(heroes)));
  const detail=col("description","玩家端一句话简述",word(90));
  const skills=[
    col("id","技能ID",pick(...fixedSkills)),owner,col("name","技能名称",word(18)),col("maxLevel","最高等级",int(1,skillScale.length)),
    col("cost","耗珠配方",word(48)),col("elements","伤害元素",word(48)),col("type","物理标签",pick("blunt","pierce","slash")),
    col("shape","指示器形状",pick("circle","line","fan","self")),col("range","射程(m)",num(0,35)),
    col("radius","半径(m)",num(0,35)),col("width","宽度(m)",num(0,20)),col("angle","扇角(°)",num(0,179)),
    col("speed","飞行弹速(m/s)",num(0,200)),col("delay","前摇延迟(s)",num(.03,10)),col("hits","段数(hits)",int(1,121)),
    col("interval","段间隔(s)",num(0,10)),col("duration","持续时长(s)",num(0,60)),
    col("recovery","施法后摇(s)",num(0,5)),col("heat","染色持续(s)",num(.1,60)),
    col("baseDamage","Lv1攻击力",num(0,1e6)),col("breakPower","Lv1击溃力",num(0,1e5)),
    col("stars","自带暴击星(★)",int(0,10)),col("ignoreDefense","无视防御",int(0,1)),col("shock","震荡破韧",int(0,1)),
    col("push","击退(m)",num(0,15)),col("pull","牵引(m/s)",num(0,35)),
    col("status","附加状态",pick("none","barrier","slow","root")),col("statusTime","状态时长(s)",num(0,60)),
    col("slowSpeed","减速后移速(m/s)",num(0,4.2)),col("haste","佩剑攻速(%)",num(0,500)),
    col("brokenBonus","击溃追伤(%)",num(0,10000)),
    ...[1,2,3].flatMap(i=>[col("effect"+i,"觉醒"+i+"效果",pick(...extras)),col("value"+i,"觉醒"+i+"参数",num(0,1000)),
      col("level"+i,"觉醒"+i+"解锁等级",int(1,99)),col("casts"+i,"觉醒"+i+"施放次数",int(1,99999))]),
    col("passive","常驻珠子被动",pick("none",...passives)),col("color","被动颜色",pick("none","fire","wind","earth","ice","dark","light")),
    col("amount","被动参数",num(0,1000)),
    col("bonus","首槽附带效果",pick("none","starter","burst")),col("bonusCount","附带珠数",int(0,10)),detail
  ];
  const weapons=[
    col("id","武器ID",pick(...Object.keys(fixedWeapons))),owner,col("name","武器名称",word(18)),
    col("slot","槽位",pick("wand","blade","spear")),col("type","伤害类型",pick("pierce","slash","blunt","magic")),
    col("mult","普攻倍率(%)",num(0,1e8)),col("breakScale","击溃倍率(%)",num(0,1e4)),col("magic","魔力加成(%)",num(-99,9900)),
    col("range","攻击距离(m)",num(.5,35)),col("interval","基础攻击间隔(s)",num(.04,16)),col("windup","出手前摇(s)",num(.01,5)),
    col("hitStop","命中顿帧(ms)",num(0,500)),col("boltSpeed","弹道速度(m/s)",num(0,200)),
    col("pierceCount","贯穿数",int(1,20)),col("dye","染色值",num(0,1000)),
    ...[["crit","暴击"],["defense","防御"],["speed","迅捷"]].flatMap(([k,n])=>[
      col(k,"初始"+n+"★",int(0,10)),col(k+"Max","最大"+n+"★",int(0,10))]),
    col("cost","单次改造材料",pick(...materials)),col("costQty","改造数量",int(1,9999)),
    ...[1,2,3,4].flatMap(i=>[col("trait"+i,"词条"+i+"类型",pick("none",...traits)),
      col("start"+i,"词条"+i+"初始值",num(0,1000)),col("max"+i,"词条"+i+"上限",num(0,1000)),col("step"+i,"词条"+i+"步长",num(0,1000))]),detail
  ];
  // Display name, validation bounds and unit are schema, never hidden gameplay defaults.
  const specs={};
  const rule=(key,name,unit,check)=>specs[key]={name,unit,check};
  for(const [k,n] of [["crit","暴击率"],["evasion","闪避率"],["block","格挡率"],["blockAmount","格挡减免"]]){
    rule(k+"K",n+"点数尺度","点",num(.0001,1e9));
    rule(k+"Factor",n+"低段系数","倍率",num(0,10));
    rule(k+"Power",n+"低段指数","指数",num(.001,1));
    if(k==="crit"||k==="evasion"){
      rule(k+"Pivot",n+"分段点","换算值",num(0,1e9));
      rule(k+"HighFactor",n+"高段系数","倍率",num(0,10));
      rule(k+"HighPower",n+"高段指数","指数",num(.001,1));
      rule(k+"Offset",n+"高段偏移","比例",num(0,1));
    }
    rule(k+"Cap",n+"硬上限","%",num(0,100));
  }
  for(const [k,n] of [["resist","全抗减伤"],["swift","移速加成"],["super","超暴击率"]]){
    rule(k+"K",n+"半饱和点","点",num(.0001,1e9));
    rule(k+"Soft",n+"渐近值","%",num(0,1000));
    rule(k+"Cap",n+"硬上限","%",num(0,k==="swift"?1000:100));
  }
  for(const [key,name,unit,check] of [
    ["gatherDaily","采集物每日次数","次",int(1,10)],["normalDaily","普通怪每日次数","次",int(1,10)],
    ["packDaily","群怪窝及混编组每日次数","次",int(1,10)],["eliteDaily","精英每日次数","次",int(1,10)],
    ["bossDaily","领主及首领每日次数","次",int(1,10)],
    ["resetHour","本地刷新整点","时",int(0,23)],["gatherWait","南埃比斯度及工会采集物刷新","秒",num(.1,86400)],
    ["normalWait","南埃比斯度及工会普通怪与怪群刷新","秒",num(.1,86400)],
    ["plorantGatherWait","博洛伦采集物刷新","秒",num(.1,86400)],["plorantNormalWait","博洛伦普通怪与怪群刷新","秒",num(.1,86400)],
    ["northGatherWait","北埃比斯度采集物刷新","秒",num(.1,86400)],["northNormalWait","北埃比斯度普通怪与怪群刷新","秒",num(.1,86400)],
    ["eliteWait","精英刷新","秒",num(.1,86400)],
    ["bossWait","领主及首领刷新","秒",num(.1,86400)],
    ["beaconRadius","信标激活半径","米",num(.5,12)],["travelTime","信标传送时长","秒",num(.05,3)],
    ["pickupRadius","核心拾取距离","米",num(.3,8)],["forgeRadius","锻造台交互距离","米",num(.5,10)],
    ["skillCrit","技能每颗暴击星","百分点",num(0,100)],["weaponCrit","武器每颗暴击星","百分点",num(0,100)],
    ["weaponDefense","武器每颗防御星","百分点",num(0,30)],["weaponSpeed","武器每颗迅捷星","攻速%",num(0,100)],
    ["weaponDefenseCap","武器星级防御上限","%",num(0,95)],["magicBase","初始魔力","%",num(-100,100000)],
    ["magicPerPoint","每点魔力强化","%",num(0,100)],["breakPerPoint","每点击溃力增加","点",num(0,100)],
    ["scrollBase","卡片首次升级残卷","份",int(0,100)],["scrollStep","每级额外残卷","份",int(0,100)],
    ["coreBase","卡片首次升级同色核心","枚",int(0,100)],["coreStep","每级额外同色核心","枚",int(0,100)],
    ["eliteScroll","精英残卷","份",int(1,100)],["eliteMetal","武器强化精英锻材","份",int(1,100)],
    ["lordScroll","首领残卷","份",int(1,100)],
    ["coreDrop","精英及首领同系核心","枚",int(1,100)],["metalDrop","领主锻材","份",int(1,100)],
    ["heroInterval","角色基准攻击间隔","秒",num(.1,5)]
  ])rule(key,name,unit,check);
  const formulas=[col("id","参数ID",pick(...Object.keys(specs))),col("name","策划名称",word(40)),col("value","数值",num(-100,1e12)),col("unit","单位",word(16))];
  const monsters=[
    col("id","怪物ID",word(56)),col("area","区域",word(24)),col("ring","圈层",word(32)),col("name","名称",word(30)),
    col("hp","生命值",int(1,1e10)),col("poise","韧性",int(1,1e7)),col("power","单次伤害",int(0,1e7)),
    col("heavyMult","重击倍率",num(0,1000)),col("element","元素属性",pick("fire","wind","ice","earth","dark","light","none")),
    col("interval","普攻间隔(s)",num(.05,60)),
    col("formation","编组模式",pick("swarm","retinue","solo")),col("count","同点怪数",int(1,6)),
    col("windup","普攻前摇(s)",num(.01,5)),col("heavyCd","重击冷却(s)",num(0,120)),
    col("warning","重击预警(s)",num(0,10)),col("breakWindow","击溃窗口(s)",num(.1,120))
  ];
  const schema={skills,weapons,formulas,monsters};
  // Keep the original headers importable, including drafts with reordered columns.
  // The visible labels and units also drive the GM grid and the local editor.
  function heads(kind,section,fields){
    for(const [key,caption] of Object.entries(fields)){
      const field=schema[kind].find(c=>c.key===key);
      const [,title,unit=""]=caption.match(/^([^()]+)(?:\((.+)\))?$/);
      Object.assign(field,{section,title,unit,heading:section+"·"+caption});
    }
  }
  heads("skills","施放",{maxLevel:"等级上限",cost:"耗珠配方",elements:"伤害元素",type:"物理类型"});
  heads("skills","范围",{shape:"指示形状",range:"射程(m)",radius:"半径(m)",width:"宽度(m)",angle:"扇角(°)"});
  heads("skills","时序",{speed:"弹速(m/s)",delay:"前摇(s)",hits:"命中段数",interval:"段间隔(s)",duration:"持续时间(s)",recovery:"后摇(s)",heat:"染色时长(s)"});
  heads("skills","Lv1",{baseDamage:"伤害(点)",breakPower:"击溃力(点)"});
  heads("skills","攻击",{stars:"自带暴击星(★)",ignoreDefense:"无视防御(0关1开)",shock:"震荡破韧(0关1开)"});
  heads("skills","效果",{push:"击退(m)",pull:"牵引速度(m/s)",status:"附加状态",statusTime:"状态时长(s)",slowSpeed:"减速后移速(m/s)",haste:"佩剑攻速(%)",brokenBonus:"击溃追伤(%)"});
  for(let i=1;i<=3;i++)heads("skills","觉醒"+i,{["effect"+i]:"效果",["value"+i]:"效果值",["level"+i]:"解锁等级",["casts"+i]:"施放次数"});
  heads("skills","被动",{passive:"常驻效果",color:"珠子颜色",amount:"效果值",bonus:"首槽附带效果",bonusCount:"附带珠数(颗)"});
  for(const k of ["skills","weapons"])heads(k,"文案",{description:"玩家简述"});
  heads("weapons","普攻",{slot:"动作槽",type:"伤害类型",mult:"攻击系数(%)",breakScale:"击溃力系数(%)",magic:"魔力加成(%)",range:"射程(m)"});
  heads("weapons","时序",{interval:"攻击间隔(s)",windup:"前摇(s)",hitStop:"命中顿帧(ms)"});
  heads("weapons","命中",{boltSpeed:"弹速(m/s)",pierceCount:"贯穿目标数",dye:"染色值"});
  for(const [k,n] of [["crit","暴击"],["defense","防御"],["speed","迅捷"]])
    heads("weapons",n+"星",{[k]:"初始(★)",[k+"Max"]:"上限(★)"});
  heads("weapons","改造",{cost:"消耗材料",costQty:"单次用量"});
  for(let i=1;i<=4;i++)heads("weapons","词条"+i,{["trait"+i]:"类型",["start"+i]:"首次激活(%)",["max"+i]:"上限(%)",["step"+i]:"后续每次(%)"});
  heads("formulas","说明",{name:"参数名称"});
  heads("formulas","配置",{value:"生效值",unit:"计量单位"});
  heads("monsters","位置",{area:"区域",ring:"圈层"});
  heads("monsters","目标",{name:"怪物名称",element:"元素属性"});
  heads("monsters","生存",{hp:"生命值(点)",poise:"韧性(点)"});
  heads("monsters","攻击",{power:"单次伤害(点)",heavyMult:"重击倍率(倍)",interval:"普攻间隔(s)"});
  heads("monsters","编组",{formation:"模式",count:"同点数量(只)"});
  heads("monsters","时序",{windup:"普攻前摇(s)",heavyCd:"重击冷却(s)",warning:"重击预警(s)",breakWindow:"击溃窗口(s)"});
  for(const cols of Object.values(schema))for(const c of cols){
    if(!c.heading)Object.assign(c,{heading:c.label,title:c.label,section:"标识",unit:""});
  }
  function normalizeHeader(kind,header){
    return header.map(name=>{
      if(kind==="weapons"&&/^词条[1-4]·/.test(name))
        name=name.replace("初始值(%)","首次激活(%)").replace("每次增加(%)","后续每次(%)");
      return schema[kind].find(c=>c.heading===name)?.label??name;
    });
  }
  function csv(src){
    const body=src.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
    if(!body.trim()||body.includes("\uFFFD")||body.includes("\0"))throw Error("请另存为 CSV UTF-8");
    let cell="",row=[],quote=false,end=false,rows=[];
    for(let i=0;i<=body.length;i++){
      const c=i===body.length?"\n":body[i];
      if(quote){
        if(c!=='"')cell+=c;
        else if(body[i+1]==='"'){cell+='"';i++;}
        else{quote=false;end=true;}
      }else if(c===","||c==="\n"){
        row.push(cell.trim());cell="";end=false;
        if(c==="\n"){if(row.some(Boolean))rows.push(row);row=[];}
      }else if(c==='"'&&!cell&&!end)quote=true;
      else if(end||c==='"')throw Error("第 "+(rows.length+1)+" 行引号位置错误");
      else cell+=c;
    }
    if(quote)throw Error("最后一行缺少闭合引号");
    return rows;
  }
  function decode(def,v,caption){
    if(!v)throw Error(caption+" 不能为空");
    if(Array.isArray(def.values)){
      if(!def.values.includes(v))throw Error(caption+" 可选 "+def.values.join(" / "));
      return v;
    }
    if(def.limit){
      if(v.length>def.limit||/^[=+\-@]|[<>\x00-\x1f]/.test(v))throw Error(caption+" 需为不超过 "+def.limit+" 字的纯文本");
      return v;
    }
    const [lo,hi,whole]=def;
    if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v)||!Number.isFinite(+v)||+v<lo||+v>hi||whole&&!Number.isInteger(+v))
      throw Error(caption+" 需要 "+lo+"–"+hi+(whole?" 的整数":" 的数值"));
    return Number(v);
  }
  // Keep the plain CSV error for CLI callers and a stable destination for the grid.
  function invalid(kind,id,key,message){return Object.assign(Error(message),{cell:{kind,id,key}});}
  function checkSkill(r){
    if(r.id[0]!==heroes[r.hero])throw Error("所属角色与技能 ID 不符");
    const cost=r.cost.split("+");
    if(cost.length>4||cost.some(c=>!palettes[r.hero].includes(c)))throw invalid("skills",r.id,"cost","配方须为角色可用的 1–4 颗珠，用 + 连接");
    if(!palettes[r.hero].includes(r.elements))throw invalid("skills",r.id,"elements","每张技能卡须指定一种伤害属性");
    if(r.shape==="self"?r.range!==0:r.range<.5&&!(r.id==="R06"&&r.shape==="circle"&&r.range===0))throw invalid("skills",r.id,"range","检查自身技和定向技的射程");
    if((r.shape==="circle"||r.shape==="self")&&r.radius<.1||r.shape==="line"&&(r.width<.1||r.speed<1)||r.shape==="fan"&&r.angle<1)throw invalid("skills",r.id,r.shape==="line"?(r.width<.1?"width":"speed"):r.shape==="fan"?"angle":"radius","请填写指示范围及直线弹速");
    for(const [key,min] of [["interval",.05],["duration",.05],["radius",.1],["width",.1],["speed",1],["angle",1]]){
      if(r[key]&&r[key]<min)throw invalid("skills",r.id,key,"非零数值低于引擎范围 · "+key+" 最低 "+min);
    }
    if(r.status==="barrier"&&(r.statusTime<.05||r.duration&&r.duration!==r.statusTime))throw invalid("skills",r.id,r.statusTime<.05?"statusTime":"duration","障壁只需填写状态时长，持续时长填 0，状态至少 0.05 秒");
    if(r.hits>1&&r.interval<.05)throw invalid("skills",r.id,"interval","多段命中需填写至少 0.05 秒段间隔");
    if((r.status==="none")!==(r.statusTime===0)||r.status==="slow"&&!r.slowSpeed||r.status==="root"&&r.slowSpeed)
      throw invalid("skills",r.id,r.status==="slow"&&!r.slowSpeed||r.status==="root"&&r.slowSpeed?"slowSpeed":"statusTime","检查附加状态、秒数和减速后移速");
    if(r.haste>0&&r.status!=="barrier")throw invalid("skills",r.id,"haste","佩剑加速须配置障壁");
    if(r.status==="barrier"&&r.shape!=="self")throw invalid("skills",r.id,"shape","障壁的指示形状须为 self");
    if(r.pull>0&&(!["circle","self"].includes(r.shape)||!r.duration||r.status==="barrier"))throw invalid("skills",r.id,"pull","牵引须为有持续时长的圆形场地");
    if(r.shape==="line"&&r.hits>24)throw invalid("skills",r.id,"hits","直线弹道最多 24 段");
    const seen=new Set();
    for(let j=1;j<=3;j++){
      const id=r["effect"+j],val=r["value"+j],lv=r["level"+j];
      if(seen.has(id)||lv>r.maxLevel||j>1&&lv<=r["level"+(j-1)])throw invalid("skills",r.id,(seen.has(id)?"effect":"level")+j,"请检查觉醒效果是否重复、等级是否递增且不超过最高等级");
      seen.add(id);
      if(id==="return"&&(!Number.isInteger(val)||val<1||val>10)||["sunder","quick"].includes(id)&&val>100)throw invalid("skills",r.id,"value"+j,"觉醒"+j+" 参数超出范围");
    }
    if(["starter","draw"].includes(r.passive)?!palettes[r.hero].includes(r.color):r.color!=="none")throw invalid("skills",r.id,"color","被动颜色与角色或被动类型不匹配");
    if(["starter","burst"].includes(r.passive)&&(!Number.isInteger(r.amount)||r.amount<1||r.amount>10)||r.passive==="prism"&&r.amount>100||r.passive==="none"&&r.amount!==0)throw invalid("skills",r.id,"amount","被动参数不合法");
    if(r.bonus==="none"?r.bonusCount!==0:r.passive!=="draw"||!r.bonusCount)throw invalid("skills",r.id,"bonusCount","请检查元素牵引的附带效果与珠数");
  }
  function checkWeapon(r){
    const [hero,slot]=fixedWeapons[r.id];
    if(r.hero!==hero||r.slot!==slot)throw Error("角色或动作槽与武器 ID 不符");
    if((slot!=="blade"&&r.boltSpeed<1)||(slot==="blade"&&r.boltSpeed))throw invalid("weapons",r.id,"boltSpeed","远程弹速至少 1，近战填 0");
    if(r.slot!=="spear"&&r.dye)throw invalid("weapons",r.id,"dye","染色值只用于咒符，其余武器填 0");
    for(const k of ["crit","defense","speed"])if(r[k]>r[k+"Max"])throw invalid("weapons",r.id,k+"Max","初始星级超过上限");
    const seen=new Set();
    for(let j=1;j<=4;j++){
      const id=r["trait"+j],a=r["start"+j],b=r["max"+j],c=r["step"+j];
      if(id==="none"){if(a||b||c)throw invalid("weapons",r.id,"trait"+j,"空词条请填 0");continue;}
      if(seen.has(id))throw invalid("weapons",r.id,"trait"+j,"同一武器的词条不能重复");
      if(!a||a>b)throw invalid("weapons",r.id,"start"+j,"首次激活需大于 0，且不超过上限");
      if(a<b&&!c)throw invalid("weapons",r.id,"step"+j,"后续每次强化需大于 0");
      if(b>100&&["recovery","orbs"].includes(id))throw invalid("weapons",r.id,"max"+j,"上限不能超过 100%");
      seen.add(id);
    }
  }
  // Older exports used multiple affinity tags. Keep the designated damage
  // element if present, otherwise respect the first valid tag of a custom card.
  function legacyElement(id,choices){
    const preferred={N05:"earth",R05:"light"}[id];
    return preferred&&choices.includes(preferred)?preferred:choices[0];
  }
  function read(kind,source,previous){
    const rows=csv(source),cols=schema[kind],result={};
    if(!rows.length||!cols)throw Error("未识别表头");
    const original=rows.shift(),header=normalizeHeader(kind,original);
    if(kind==="monsters"){
      // Preserve authored timings when a designer imports a whole pre-timing sheet.
      // A partial set of new columns is an editing error.
      const timing=cols.filter(c=>c.section==="时序");
      if(timing.every(c=>!header.includes(c.label))){
        const idCol=header.indexOf("怪物ID"),special=header.indexOf("重击倍率");
        header.push(...timing.map(c=>c.label));
        for(const row of rows){
          const old=previous?.[row[idCol]],heavy=Number(row[special])>0;
          row.push(...[old?.windup??.19,old?.heavyCd??(heavy?3.15:0),old?.warning??(heavy?.5:0),old?.breakWindow??6.5].map(String));
        }
      }
    }
    if(kind==="skills"&&!header.includes("首槽附带效果")&&!header.includes("附带珠数")){
      header.push("首槽附带效果","附带珠数");
      for(const row of rows)row.push("none","0");
    }
    if(kind==="skills"&&header.includes("每级攻击成长")&&header.includes("每级击溃成长")){
      for(const label of ["每级攻击成长","每级击溃成长"]){
        const index=header.indexOf(label);
        header.splice(index,1);
        for(const row of rows)row.splice(index,1);
      }
      const element=header.indexOf("伤害元素"),level=header.indexOf("最高等级");
      for(const row of rows){
        const choices=row[element]?.split("+")||[];
        if(choices.length>1&&choices.every(e=>palettes[row[header.indexOf("所属角色")]]?.includes(e))){
          row[element]=legacyElement(row[header.indexOf("技能ID")],choices);
        }
        if(row[level]==="8")row[level]=String(skillScale.length);
      }
    }
    let legacyMagic=false;
    const map=cols.map(({label})=>header.indexOf(label));
    if(map.includes(-1))throw Error("缺列 "+cols[map.indexOf(-1)].label);
    if(header.length!==cols.length)throw Error("发现重复列或未识别列");
    for(let i=0;i<rows.length;i++){
      const row=rows[i],id=row[map[0]];
      if(kind==="formulas"&&id==="bagCopies")continue; // Removed in the independent-draw rules.
      try{
        if(row.length!==cols.length)throw Error("列数应为 "+cols.length+"，含半角逗号的文本须用英文双引号包裹");
        if(kind==="monsters"&&!/^[a-z][a-z0-9-]*$/.test(id))throw Error("无效的怪物 ID");
        if(Object.hasOwn(result,id))throw Error("重复 ID");
        const r=Object.fromEntries(cols.map(({key,label,check},j)=>[key,decode(check,row[map[j]],label)]));
        if(kind==="skills")checkSkill(r);
        if(kind==="weapons"){
          // Earlier sheets used zero as the unmodified bonus. Keep the first roll meaningful.
          for(let j=1;j<=4;j++)if(!r["start"+j]&&!original.includes("词条"+j+"·首次激活(%)"))
            r["start"+j]=Math.min(r["max"+j],r["step"+j]);
          checkWeapon(r);
        }
        if(kind==="formulas"){
          const spec=specs[id];
          if(id==="magicBase"&&r.unit==="点")legacyMagic=true;
          else if(r.unit!==spec.unit)throw Error("单位应为 "+spec.unit);
          result[id]=decode(spec.check,row[map[2]],r.name);
        }else result[id]=r;
      }catch(e){e.message=names[kind]+"表第 "+(i+2)+" 行 "+String(id).slice(0,24)+" · "+e.message;throw e;}
    }
    if(kind==="monsters"){
      if(!rows.length)throw Error("怪物表为空");
      for(const r of Object.values(result)){
        const [min,max]={solo:[1,1],swarm:[4,6],retinue:[3,4]}[r.formation];
        if(r.count<min||r.count>max)throw invalid("monsters",r.id,"count","编组与同点怪数不匹配 · "+r.id);
        if(r.heavyMult>0?(r.heavyCd<.1||r.warning<.05):(r.heavyCd||r.warning))
          throw invalid("monsters",r.id,"warning","重击冷却和预警须与重击倍率同时配置或同时为 0 · "+r.id);
      }
      return result;
    }
    const ids=cols[0].check.values,missing=ids.filter(id=>!Object.hasOwn(result,id));
    // Pre-elite GM sheets do not contain this group. Preserve the live values
    // when importing a complete old sheet, but still reject partial deletions.
    const added=["eliteDaily","eliteWait","eliteMetal","plorantGatherWait","plorantNormalWait","northGatherWait","northNormalWait"];
    if(kind==="formulas"&&previous&&missing.length===added.length&&missing.every(k=>added.includes(k))){
      for(const k of missing)result[k]=previous[k];
      missing.length=0;
    }
    if(missing.length)throw Error(names[kind]+"表缺少 "+missing.join("、"));
    // Legacy CSV counted the neutral 1× in magic points. Convert once,
    // after reading the entire sheet so reordered rows work as well.
    if(legacyMagic){
      const bonus=+(result.magicBase*result.magicPerPoint-100).toFixed(8);
      result.magicBase=decode(specs.magicBase.check,String(bonus),specs.magicBase.name);
    }
    return Object.fromEntries(ids.map(k=>[k,result[k]]));
  }
  // Each playable stop has a stable journal ID. Survey vertices also guide
  // buildings and terrain, so removing a stop must never reroll a district.
  // Each record holds the local anchor, offsets in metres and a single shared reward.
  function positionSites(sites,layout,origins){
    if(!layout)return sites;
    const pair=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
    const selected=[];
    for(const a of sites){
      const entry=layout[a.id];
      if(!entry)continue;
      const {at,party,reward,materialSets,materialIndex,sector,challenge}=entry;
      if(!pair(at))throw Error("地图落点无效 · "+a.id);
      const origin=origins?.get(a.home);
      a.x=(origin?.x||0)+at[0];a.z=(origin?.z||0)+at[1];
      if(sector!==undefined){
        if(typeof sector!=="string"||!sector.trim()||sector.length>18)throw Error("路线分段无效 · "+a.id);
        a.sector=sector;
      }
      if(challenge!==undefined){
        if(!a.elite||challenge!==true||!sector)throw Error("险境首猎配置无效 · "+a.id);
        a.challenge=true;
      }
      if(party!==undefined){
        if(a.resource||!Array.isArray(party)||!party.every(pair))throw Error("队伍站位无效 · "+a.id);
        a.stands=party.flat();
      }
      if(reward!==undefined){
        if(a.elite||a.isBoss||a.leader||!Array.isArray(reward)||reward.length!==2||
          !["salt","bud","mana","focus","dew","guard","keen","dodge","swift","resist"].includes(reward[0])||
          !Number.isSafeInteger(reward[1])||reward[1]<1)throw Error("点位收益配置无效 · "+a.id);
        [a.loot,a.amount]=reward;
      }
      if(materialSets!==undefined){
        if(!a.elite||!Number.isSafeInteger(materialSets)||materialSets<1||materialSets>100)
          throw Error("精英材料份数无效 · "+a.id);
        a.materialSets=materialSets;
      }
      if(materialIndex!==undefined){
        if(!a.elite||![0,1,2].includes(materialIndex))throw Error("备用共鸣晶髓无效 · "+a.id);
        a.materialIndex=materialIndex;
      }
      selected.push(a);
    }
    if(selected.length!==Object.keys(layout).length)throw Error("地图点位与配置不符");
    // The sentries share the hunting ground's warning. Keep nearby resource
    // nodes neutral, even inside an optional arena.
    const huntingGrounds=new Set(selected.filter(a=>a.challenge).map(a=>a.sector));
    for(const a of selected)if(!a.resource&&huntingGrounds.has(a.sector))a.hazard=true;
    return selected;
  }
  // Store only the immutable layout traits for maps that are not loaded.
  // This lets F3 reject a broken boss on the other shore without fetching
  // its scenery, character, or AI bundle. Bits: special attack, elite.
  function catalogue(sites){
    const groups={};
    for(const s of sites){
      if(s.resource||s.wild)continue;
      const group=groups[s.home]??={};
      group[s.monsterId||s.id]=(s.special?1:0)|(s.elite||s.isBoss||s.leader?2:0);
    }
    return groups;
  }
  function checkMonsters(rows,sites,archive=globalThis.GrandeRoster){
    const ids=new Set();
    for(const [area,group] of Object.entries({...archive,...catalogue(sites)})){
      let count=0,colored=0;
      for(const [id,traits] of Object.entries(group)){
        if(ids.has(id))throw Error("跨区重复的怪物 ID · "+id);
        ids.add(id);
        const r=rows[id];
        if(!r)throw Error("怪物表缺少 "+id);
        if((traits&2)&&r.formation!=="solo")throw invalid("monsters",id,"formation","领主、精英及关底须独行 · "+id);
        if((traits&2)&&r.element==="none")throw invalid("monsters",id,"element","首领、领主与精英须配置元素 · "+id);
        if((traits&1)&&r.heavyMult<=0)throw invalid("monsters",id,"heavyMult","带重击的怪物须填写重击倍率 · "+id);
        if(!(traits&1)&&r.heavyMult!==0)throw invalid("monsters",id,"heavyMult","未设重击的怪物倍率填 0 · "+id);
        count++;if(r.element!=="none")colored++;
      }
      if(colored*10<9*count)throw Error("怪物元素覆盖率低于 90% · "+area);
    }
    // The worker and the first compiler pass build one map at a time.
    if(archive)for(const id of Object.keys(rows))if(!ids.has(id))throw Error("未使用的怪物 ID · "+id);
  }
  function compile(sources,previous){
    const d={};
    for(const k of keys){
      if(Object.hasOwn(sources,k))d[k]=read(k,sources[k],previous?.[k]);
      else if(previous?.[k])d[k]=previous[k];
      else throw Error("缺少 "+k+".csv");
    }
    if(previous&&d.monsters!==previous.monsters){
      for(const id of Object.keys(previous.monsters))if(!Object.hasOwn(d.monsters,id))throw Error("怪物表缺少 "+id);
      for(const id of Object.keys(d.monsters))if(!Object.hasOwn(previous.monsters,id))throw Error("未使用的怪物 ID · "+id);
    }
    const f=d.formulas;
    for(const w of Object.values(d.weapons))if(w.interval/f.heroInterval<.05||w.interval/f.heroInterval>20)
      throw invalid("weapons",w.id,"interval",w.name+" · 攻击间隔需在角色基准间隔的 0.05–20 倍之间");
    for(const a of Object.values(d.skills))if(a.stars*f.skillCrit>100)throw invalid("skills",a.id,"stars",a.id+" · 星级暴击率超过 100%");
    if(Math.abs(f.heroInterval*100-Math.round(f.heroInterval*100))>1e-6)throw invalid("formulas","heroInterval","value","角色基准攻击间隔须精确到百分之一秒");
    if(!f.scrollBase&&!f.coreBase)throw invalid("formulas","scrollBase","value","首次升级至少需要一种材料");
    return d;
  }
  function stringify(k,items){
    const cols=schema[k];
    const field=x=>/[",\n\r]/.test(x)?'"'+String(x).replace(/"/g,'""')+'"':String(x);
    return "\uFEFF"+[cols.map(c=>c.heading),...Object.entries(items).map(([id,r])=>
      k==="formulas"?[id,specs[id].name,r,specs[id].unit]:cols.map(c=>r[c.key]))]
      .map(row=>row.map(field).join(",")).join("\r\n")+"\r\n";
  }
  function infer(text){
    const first=csv(text)[0]||[];
    const k=keys.find(k=>first.includes(schema[k][0].label));
    if(!k)throw Error("请选择技能、武器、怪物或公式 CSV 文件");
    return k;
  }
  function skill(r,f){
    const result={...r,cost:r.cost.split("+"),elements:r.elements.split("+"),ignoreDefense:!!r.ignoreDefense,shock:!!r.shock,
      critChanceBonus:r.stars*f.skillCrit,extras:[1,2,3].map(j=>({id:r["effect"+j],value:r["value"+j],level:r["level"+j],required:r["casts"+j]})),
      passive:r.passive==="none"?null:{id:r.passive,color:r.color,amount:r.amount},role:r.name};
    if(result.passive?.id==="draw"&&r.bonusCount){
      result.passive.bonus={id:r.bonus,color:r.color,amount:r.bonusCount};
    }
    if(r.status==="barrier"){result.barrier=true;result.duration=r.statusTime;}
    if(r.status==="slow"||r.status==="root")result.slow=r.statusTime;
    if(r.status!=="slow"&&r.status!=="root")delete result.slowSpeed;
    for(const k of ["radius","angle","speed","width","duration","pull","haste","push","brokenBonus","critChanceBonus"])if(!result[k])delete result[k];
    const tint={fire:"#ff8a3d",ice:"#84e5ff",wind:"#76efbf",earth:"#fbc167",dark:"#b88aff",light:"#ffe28a"};
    result.tint=({N02:"#a6f4dc",N03:"#f6c667",N04:"#ffb340",N05:"#d9b477",N06:"#ff804c",N07:"#ffd07a",R02:"#ffe28a",R03:"#ff753e",R04:"#da97ff",R05:"#f5cf7b",R06:"#af77ff",H02:"#ffe596",H03:"#f2c96b",H04:"#7ef2cf",H05:"#f7d488",H06:"#d194ff"})[r.id]||tint[result.elements[0]];
    return result;
  }
  function weapon(r,f){
    return [r.name,r.type,r.mult,r.breakScale,r.interval/f.heroInterval,r.range,r.windup,1+r.magic/100,r];
  }
  function rating(key,points,f=globalThis.GrandeData.formulas){
    const x=Math.max(0,points||0)/f[key+"K"],cap=f[key+"Cap"]/100;
    if(f[key+"Soft"]!==undefined)return Math.min(cap,f[key+"Soft"]/100*x/(x+1));
    const high=key==="crit"?x>f.critPivot:key==="evasion"&&x>=f.evasionPivot;
    return Math.min(cap,high?f[key+"HighFactor"]*Math.pow(x,f[key+"HighPower"])+f[key+"Offset"]:f[key+"Factor"]*Math.pow(x,f[key+"Power"]));
  }
  // Compare before reading any balance overrides. Character progress uses a separate save.
  function prefs(prefix,store=globalThis.CoastPlatform?.browser.store){
    if(!store)return false;
    const stamp=prefix+"tables-hash",hash=globalThis.GrandeData.hash;
    try{
      const prior=store.getItem(stamp);
      // These two releases differ only in the college's display name.
      // Preserve GM overrides for that exact transition, not later balance edits.
      if(prior==="43f6a4bd88397e5d7a17d605a24b058bd40774073eb7969b21bedab161a7cace"&&
        hash==="ddb07525af72a2bd95c63a132076093496e5f54c5c495398b2a57250cdc83072"){
        store.setItem(stamp,hash);
      }else if(!hash||prior!==hash){
        for(const k of ["spells","balance","gm"])store.removeItem(prefix+k);
        if(hash)store.setItem(stamp,hash);
      }
      return true;
    }catch{return false;}
  }
  return {keys,specs,schema,palettes,decode,csv,normalizeHeader,compile,stringify,infer,skill,weapon,rating,prefs,catalogue,checkMonsters,positionSites,skillScale,legacyElement};
}
globalThis.CoastTables=makeCoastTables();
