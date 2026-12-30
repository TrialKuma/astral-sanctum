"use strict";

// The campaign has its own card catalogue. The historic arena prototypes are standalone.
function makeRift(campaign=globalThis.Grande,platform=CoastPlatform.browser){
  const elements = {fire:"火", ice:"冰", wind:"风"};
  const colors = {fire:"#ff914b", ice:"#74d8ff", wind:"#7de8bb"};
  if(campaign){
    Object.assign(elements,{earth:"土",dark:"暗",light:"光"});
    Object.assign(colors,{earth:"#f6b54c",dark:"#bd8aff",light:"#ffe28a"});
  }
  const palette=campaign?.palette||Object.keys(elements);
  const types = {blunt:"打击", pierce:"穿刺", slash:"斩击",magic:"法术"};
  // Tags describe a hit, independently of which coloured orbs paid for it.
  const tagNames={basic:"普攻",skill:"技能",slash:"斩击",pierce:"穿刺",blunt:"打击",
    magic:"法术",fire:"火",ice:"冰",wind:"风"};
  Object.assign(tagNames,elements);
  const base = [
    {name:"爆裂炎弹",cost:["fire","fire"],elements:["fire"],type:"blunt",shape:"circle",range:11,radius:2.8,
      baseDamage:46,breakPower:32,delay:.32,tint:"#ff8a3d",role:"爆炸击退"},
    {name:"贯星冰枪",cost:["ice","ice"],elements:["ice"],type:"pierce",shape:"line",range:12.5,width:1.4,
      baseDamage:38,breakPower:56,ignoreDefense:true,speed:37,tint:"#77dcff",role:"贯穿削韧"},
    {name:"新月风刃",cost:["wind","wind"],elements:["wind"],type:"slash",shape:"line",range:11,width:3.2,
      baseDamage:41,breakPower:22,speed:19,tint:"#76efbf",role:"宽幅贯穿"},
    {name:"凝霜障壁",cost:["ice","ice"],elements:["ice"],type:"blunt",barrier:true,shape:"self",range:0,radius:4,
      baseDamage:0,breakPower:0,tint:"#84e5ff",role:"护体震退"},
    {name:"凛风聚涡",cost:["wind","ice"],elements:["wind","ice"],type:"slash",shape:"circle",range:11,radius:3.6,
      baseDamage:8,breakPower:9,duration:2,tint:"#84f3ef",role:"聚怪减速"},
    {name:"燎原火浪",cost:["fire","wind"],elements:["fire","wind"],type:"slash",shape:"fan",range:8.5,angle:90,
      baseDamage:74,breakPower:24,tint:"#ffb340",role:"扇形击退"},
    {name:"熔火重陨",cost:["fire","fire","ice"],elements:["fire"],type:"blunt",shape:"circle",range:11,radius:3.4,
      baseDamage:132,breakPower:78,delay:.45,duration:3,tint:"#ff6441",role:"重砸灼烧"},
    {name:"天火群星坠",cost:["fire","fire","ice","wind"],elements:["fire","ice"],type:"blunt",shape:"circle",range:11,radius:4.6,
      baseDamage:45,breakPower:10,delay:.34,interval:.19,hits:6,tint:"#ffc284",role:"连坠陨星"}
  ];
  const rules={
    baseDamage:["攻击力","点",0,1000000],breakPower:["击溃力","点",0,100000],
    heat:["染色持续","秒",.1,60],recovery:["施法后普攻等待","秒",0,5],
    range:["施法距离","米",.5,35],radius:["作用半径","米",.1,15],width:["贯穿宽度","米",.1,20],
    speed:["飞行速度","米/秒",1,200],angle:["扇形角度","°",1,179],
    delay:["首次命中","秒",.03,10],duration:["持续时间","秒",.05,60],interval:["命中间隔","秒",.05,10],
    hits:["陨星数量","次",1,24],burnPower:["灼烧伤害 / 首击","×",0,10],burnPoise:["灼烧击溃力 / 首击","×",0,10],
    push:["击退距离","米",0,15],
    slow:["减速持续","秒",0,30],slowSpeed:["减速后移速","米/秒",0,4.2],pull:["牵引速度","米/秒",0,35]
  };
  // A cast keeps its original card. Editing only changes the next cast.
  const overrides=[
    {push:1.22},{slow:2.2,slowSpeed:1.8},{},{push:2.65,duration:6},
    {slow:.38,slowSpeed:1.8,pull:6.2,interval:.4},{push:2.15},
    {interval:.5,burnPower:.09,burnPoise:.04},{}
  ];
  const order=campaign?.order||base.map((_,i)=>i),starter=order[0];
  const index=id=>base.findIndex(sk=>sk.id===id);
  campaign?.cards(base,overrides);
  if(campaign){
    rules.brokenBonus=["本技能击溃伤害加成","%",0,10000];
    rules.stars=["自带暴击星","★",0,10];
    rules.haste=["佩剑攻速","%",0,500];
    rules.interval[2]=0;rules.hits[0]="命中次数";rules.hits[3]=121;rules.radius[3]=35;rules.slow[3]=60;
  }
  const fields=base.map((sk,i)=>{
    Object.assign(sk,{id:campaign?(order.includes(i)?campaign.cardId(i):"unused"+i):"S0"+(i+1),recovery:sk.recovery??.28},overrides[i]);
    sk.heat??=8;sk.ignoreDefense??=false;sk.shock??=false;
    return Object.keys(rules).filter(k=>sk[k]!=null&&!(k==="range"&&!sk.range));
  });
  const skills=[];
  function params(sk,i){
    const p={cost:[...sk.cost],ignoreDefense:sk.ignoreDefense};
    if(campaign)p.shock=!!sk.shock;
    p.elements=[...sk.elements];p.type=sk.type;
    for(const k of fields[i])p[k]=sk[k];
    return [sk.id,p];
  }
  const getConfig=(arr=skills)=>Object.fromEntries(order.map(i=>params(arr[i],i)));
  const defaults=()=>getConfig(base);
  const ticks=sk=>sk.hits??(sk.interval?1+Math.floor((sk.duration+1e-8)/sk.interval):1);
  function makeSkill(i,p){
    const src=base[i],sk={...src};
    if(!order.includes(i))return {...sk,inactive:true};
    const check=(ok,msg)=>{if(!ok)throw Error(src.id+" · "+src.name+"　"+msg);};
    const colorsOK=a=>Array.isArray(a)&&a.length>0&&a.every(k=>typeof k==="string"&&palette.includes(k));
    check(p&&typeof p==="object"&&colorsOK(p.cost)&&p.cost.length<=4,"耗珠应为 1–4 颗");
    sk.cost=[...p.cost];
    check(typeof p.ignoreDefense==="boolean","请指定是否无视防御");
    sk.ignoreDefense=p.ignoreDefense;
    if(campaign){
      const shock=p.shock===undefined?!!src.shock:p.shock;
      check(typeof shock==="boolean","请指定是否震荡破韧");
      sk.shock=shock;
    }else sk.shock=false;
    check(colorsOK(p.elements)&&new Set(p.elements).size===p.elements.length&&(!campaign||p.elements.length===1),"请选择一种伤害属性");
    check(["blunt","pierce","slash"].includes(p.type),"请选择伤害类型");
    sk.type=p.type;sk.elements=[...p.elements];
    for(const k of fields[i]){
      const [label,unit,min,max]=rules[k];
      let v=p[k];
      // v0.8 exports used percentage points and omitted the interval on single hits.
      if(campaign&&v===undefined){
        if(k==="interval"&&p.hits===1)v=0;
        if(k==="stars")v=p.critChanceBonus!=null&&campaign.tables.formulas.skillCrit?+(p.critChanceBonus/campaign.tables.formulas.skillCrit).toFixed(8):src.stars;
      }
      check(Number.isFinite(v)&&v>=min&&v<=max&&(!["hits","stars"].includes(k)||Number.isInteger(v)),label+"需在 "+min+"–"+max+" "+unit+" 内");
      sk[k]=v;
    }
    if(campaign){
      sk.critChanceBonus=sk.stars*campaign.tables.formulas.skillCrit;
      check(sk.critChanceBonus<=100,"星级暴击率超过 100%");
      check(sk.hits===1||sk.interval>=.05,"多段命中需要至少 0.05 秒的间隔");
      check(sk.shape!=="line"||sk.hits<=24,"直线弹道最多 24 段");
    }
    if(!campaign&&sk.duration&&sk.interval)check(sk.duration>=sk.interval&&ticks(sk)<=121,"持续时间至少覆盖一次间隔，最多 120 次后续命中");
    sk.tags=["skill","magic",sk.type,...sk.elements];
    sk.desc=[
      `火球在 ${sk.delay} 秒后炸裂，震退半径 ${sk.radius} 米内的敌人。`,
      `冰枪贯穿直线上的猎物，${sk.slow?"使其减速 "+sk.slow+" 秒。":"削减韧性。"}`,
      `挥出宽 ${sk.width} 米的月牙风刃，切穿整列猎物。`,
      `震退周身 ${sk.radius} 米内的敌人，获得障壁，持续 ${sk.duration} 秒。`,
      `风眼持续 ${sk.duration} 秒，牵引圈内猎物，每 ${sk.interval} 秒造成伤害。`,
      `烈焰扫过前方 ${sk.angle}°，将敌人震退 ${sk.push} 米。`,
      `${sk.delay} 秒后陨石砸落，留下持续 ${sk.duration} 秒的灼烧区。`,
      `连续降下 ${sk.hits} 枚陨星，每次独立计算暴击与超暴击。`
    ][i];
    if(campaign)sk.desc=sk.description;
    return sk;
  }
  const storageKey=campaign?campaign.storage+"spells":"astral-coast-spells-v1";
  function compile(config){return base.map((sk,i)=>makeSkill(i,config?.[sk.id]));}
  function encode(config){return JSON.stringify({version:1,skills:getConfig(compile(config))},null,2);}
  // v0.7 stored a full snapshot, even for a single edited field. Upgrade only
  // actual overrides and let untouched fields inherit the new skill designs.
  const oldDefaults={
    N02:{breakPower:40,speed:19},
    N03:{baseDamage:0,breakPower:0,radius:4,duration:8},
    N04:{type:"slash",baseDamage:74,breakPower:58},
    N05:{type:"slash",radius:3.6},
    N06:{type:"blunt",breakPower:78,range:11,delay:0.45},
    R02:{baseDamage:0,breakPower:0,radius:4},
    R03:{baseDamage:46,breakPower:60,range:12.5,speed:37,slow:1.8},
    R05:{type:"blunt",radius:5},
    R06:{radius:22,delay:0.42},
    S04:{duration:8}
  };
  function migrateSkills(old){
    if(!Object.hasOwn(old?.[base[3].id]||{},"shieldRatio"))return old;
    const data=defaults();
    for(const [id,card] of Object.entries(data)){
      const saved=old[id];
      if(!saved||typeof saved!=="object"||Array.isArray(saved))throw Error("缺少技能 "+id);
      for(const key of Object.keys(card)){
        if(!Object.hasOwn(saved,key)||oldDefaults[id]?.[key]===saved[key])continue;
        // Single hits became salvos. Preserve total power before rounding.
        const split=(id==="N04"||id==="R03")&&(key==="baseDamage"||key==="breakPower");
        card[key]=split&&Number.isFinite(saved[key])?saved[key]/card.hits:saved[key];
      }
    }
    return data;
  }
  function decode(json){
    const file=JSON.parse(json);
    if(file?.version!==1)throw Error("请导入第 1 版技能配置");
    const data=migrateSkills(file.skills);
    if(campaign)for(const id of Object.keys(data||{})){
      const choices=data[id]?.elements;
      if(Array.isArray(choices)&&choices.length>1&&choices.every(e=>palette.includes(e))){
        data[id].elements=[CoastTables.legacyElement(id,choices)];
      }
    }
    return getConfig(compile(data));
  }
  function configure(config){
    const next=compile(config);
    skills.splice(0,skills.length,...next);
    if(campaign?.hot)return false;
    try{
      if(JSON.stringify(getConfig())===JSON.stringify(defaults()))platform.store.removeItem(storageKey);
      else platform.store.setItem(storageKey,encode(config));
      return true;
    }catch{return false;}
  }
  function reload(){
    campaign.cards(base,overrides);
    for(const i of order)fields[i]=Object.keys(rules).filter(k=>base[i][k]!=null&&!(k==="range"&&!base[i].range));
    skills.splice(0,skills.length,...compile(defaults()));
  }
  let start=defaults();
  try{const json=(!campaign||campaign.preferences)&&platform.store.getItem(storageKey);if(json)start=decode(json);}catch{}
  skills.push(...compile(start));
  const tuning={rules,fields,defaults,reload,read:()=>getConfig(),makeSkill,configure,encode,decode};
  // Campaign cards have one damage element. The legacy arena can still use
  // its original multi-element attacks.
  const opposite={fire:"ice",ice:"fire",earth:"wind",wind:"earth",light:"dark",dark:"light"};
  function hitElement(action,target){
    const choices=action?.elements;
    if(!choices?.length||(!action.baseDamage&&!action.breakPower&&!action.tags?.includes("basic")))return;
    if(campaign){
      if(action.id==="H06")return target==="dark"?"light":"dark";
      return choices[0];
    }
    if(choices.includes(opposite[target]))return opposite[target];
    return choices.find(e=>e!==target)||choices[0];
  }
  function affinityKind(element,target){
    if(!element||!target||target==="none")return "normal";
    if(element===opposite[target])return "weak";
    return element===target?"resist":"normal";
  }
  const elementRate=(st,kind)=>kind==="weak"?st.weakMult:kind==="resist"?st.resistMult:1;
  const affinity=(st,action,target)=>elementRate(st,affinityKind(hitElement(action,target),target));
  function summary(st,sk,options){
    const hit=resolveDamage(st,sk,options),n=ticks(sk);
    const pulse=sk.burnPower!=null?resolveDamage(st,sk,{...options,power:sk.burnPower,poise:sk.burnPoise}):hit;
    return {hit,n,pulse,total:hit.damage+(n-1)*pulse.damage,poise:hit.poise+(n-1)*pulse.poise};
  }

  // Ground targeting, previews, smart casts and damage use the same dimensions.
  function aim(sk,p,x,z){
    const dx=x-p.x,dz=z-p.z, d=Math.hypot(dx,dz);
    const ux=d>1e-6?dx/d:p.dirX, uz=d>1e-6?dz/d:p.dirZ;
    const reach=sk.shape==="circle"?Math.min(sk.range,d):sk.range;
    return {x:p.x+ux*reach,z:p.z+uz*reach,ux,uz};
  }
  // Keep radial distance independent of the camera pitch. A diagonal
  // stroke points along the same screen diagonal at all zoom levels.
  function drag(dx,dy,radius,verticalScale){
    const len=Math.hypot(dx,dy);
    const u=Math.max(0,Math.min(1,(len-6)/Math.max(1,radius-6)));
    const z=dy/verticalScale;
    const gain=u*(.78+.22*u)/(Math.hypot(dx,z)||1);
    return {x:dx*gain,z:z*gain};
  }
  function contains(sk,a,m,near=0,far=sk.range){
    const x=m.x-a.x,z=m.z-a.z;
    // The edge of a fireball can catch a creature's body even if the
    // centre of its footprint is just outside the blast.
    if(sk.id==="N01"&&m.site?.size&&!m.site.resource)return x*x+z*z<=(sk.radius+m.site.size*.5)**2;
    if(sk.shape==="circle"||sk.shape==="self")return x*x+z*z<=sk.radius**2;
    const along=x*a.ux+z*a.uz, side=Math.abs(x*a.uz-z*a.ux);
    if(sk.shape==="fan")return Math.hypot(x,z)<=sk.range && side<=along*Math.tan(sk.angle*Math.PI/360)+1e-7;
    if(sk.id==="N02"&&!m.site?.resource&&m.site?.size){
      // Intersect the target's circular footprint with the swept strip,
      // including the rounded corners at the final edge of the cast.
      const gap=Math.max(0,near-along,along-far);
      const lateral=Math.max(0,side-sk.width/2);
      return gap*gap+lateral*lateral<=(m.site.size*.5)**2+1e-7;
    }
    return along>=near-1e-7 && along<=far+1e-7 && side<=sk.width/2+1e-7;
  }
  // One recognizer per pointerdown. A pause or a direction change can't rearm it.
  const flickRule={ms:100,pixels:100};
  function flick(x,y,t,rule=flickRule){
    const trail=[{x,y,t}];
    let used=false;
    return (x,y,t)=>{
      if(used||t<trail.at(-1).t)return;
      while(trail.length&&t-trail[0].t>rule.ms)trail.shift();
      const current={x,y,t},start=trail[0]||current;
      const dx=x-start.x,dz=y-start.y,d=Math.hypot(dx,dz);
      trail.push(current);
      if(d<rule.pixels)return;
      used=true;
      return {x:dx/d,z:dz/d};
    };
  }
  // A modifier matches once, even when several of its tags are present.
  // All damage previews, GM records and live hits use the same rounding point.
  // Positive hits share the rounding rule across the ledger, preview and field.
  // A zero or immune hit must remain zero even when a floor is configured.
  function roundHit(value,method="round",minimum=1){
    if(!(value>0))return 0;
    const n=method==="floor"?Math.floor(value):method==="ceil"?Math.ceil(value):Math.round(value);
    return Math.max(minimum,n);
  }
  function incoming(power,tier,rules,barrier=false,armorMult=rules.formula.armorMult){
    const {formula:f,world}=rules;
    const tierFactor=1+(tier-1)*world.powerRate/100;
    const barrierFactor=barrier?(100-f.barrierReduction)/100:1;
    const raw=power*tierFactor*armorMult*barrierFactor;
    const damage=roundHit(raw,f.rounding,f.minIncoming);
    return {power,tierFactor,armorMult,barrierFactor,raw,damage};
  }
  function critChance(st,action){
    return Math.min(st.critCap??1,st.critRate+(action.critChanceBonus||0)/100);
  }
  function skillBreakPower(st,sk){
    return sk.shock?st.baseBreakPower*(sk.breakPower/100):sk.breakPower;
  }
  // A card describes a complete cast, before target defenses and bonuses.
  function cardTotals(st,sk){
    const hits=ticks(sk);
    return {
      hits,
      totalDamage:sk.baseDamage*hits,
      totalBreakPower:skillBreakPower(st,sk)*hits
    };
  }
  // The red rate is dealt in points. Consume only the budget actually spent
  // clearing red before applying the yellow rate to the remainder.
  function resolveDamage(st,action,{power=action.trick||action.id==="R04"?1.3:1,poise=1,target=null,defense=0,broken=false,weakMarked=false,crit=false,superCrit=false,red=0}={}){
    const tags=action.tags,basic=tags.includes("basic");
    const matches=st.modifiers.filter(mod=>mod.tags.some(tag=>tags.includes(tag)));
    let flat=0,percent=0,more=1;
    for(const m of matches){flat+=m.flat||0;percent+=m.add||0;more*=m.factor??1;}
    if(st.law==="wet"&&(tags.includes("ice")||tags.includes("dark"))){
      power*=1.2;
      if(!basic)poise*=1.2;
    }
    const base=basic?st.baseAtk:action.baseDamage;
    const mult=(basic?action.mult:st.skillMult)*power;
    const attack=st.atkMult*(1+percent)*more;
    const effDefense=action.id==="N06"&&!action.ignoreDefense?defense*.5:defense;
    const defenseFactor=broken||action.ignoreDefense?1:1-effDefense;
    const element=hitElement(action,target),kind=affinityKind(element,target);
    const elementFactor=elementRate(st,kind);
    const execBonus=(broken||weakMarked&&action.id==="N06")?(action.brokenBonus||0)/100:0;
    const breakFactor=(broken?st.breakMult:1)+execBonus;
    const punishFactor=broken?1+(action.extra?.exploit||0)/100:1;
    const markFactor=weakMarked?1.2:1;
    const critFactor=crit?st.critMult:1,superFactor=crit&&superCrit?st.sCritMult:1;
    const panel=base>0?(base+flat)*mult*attack:0;
    const raw=panel*defenseFactor*elementFactor*breakFactor*punishFactor*markFactor*critFactor*superFactor;
    const shock=!basic&&!!action.shock;
    const bp=basic?st.baseBreakPower*action.breakScale:skillBreakPower(st,action);
    // Same-element marking is halved once, independent of damage tuning.
    const poiseFactor=kind==="resist"&&!basic&&!shock ? .5 :
      elementFactor*(kind==="weak"?1+(action.extra?.weakBreak||0)/100:1);
    const budget=poise*st.poiseEff*bp*(basic?1:st.skillMult*st.skillBreakMult)*poiseFactor*markFactor;
    const breaks=basic||shock;
    const spent=breaks&&!broken?Math.min(red,budget*st.redRate):0;
    const left=red<=0?budget:st.redRate>0?Math.max(0,budget-spent/st.redRate):0;
    const toughness=broken?0:breaks?spent+left*st.goldRate:budget;
    return {tags,matches,base,flat,percent,more,attack,mult,element,affinity:kind,poiseFactor,defenseFactor,elementFactor,breakFactor,punishFactor,markFactor,critFactor,superFactor,
      panel,raw,shock,bp,outgoing:st.atkMult,damage:roundHit(raw,st.rounding,st.minDamage),poise:toughness,spent,budget};
  }
  return {palette,order,index,starter,incoming,critChance,roundHit,elements,colors,types,skills,tagNames,affinity,summary,cardTotals,ticks,tuning,resolveDamage,aim,drag,contains,flick,flickRule};
}
globalThis.Rift=makeRift();
