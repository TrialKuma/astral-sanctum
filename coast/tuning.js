"use strict";

// The form and the simulation share units, bounds and original game defaults.
function makeCoastTuning(Grande=globalThis.Grande,Rift=globalThis.Rift,getBalance=()=>CoastBalance,platform=CoastPlatform.browser){
  function field(key, label, unit, value, min, max, step = 1) {
    return { key, label, unit, value, min, max, step };
  }
  const groups = [
    { name: "角色基础", fields: [
      field("maxHp","HP 上限","点",100,1,100000),
      field("regen","每秒回复","点",.5,0,500,.5),
      field("startHp","开局生命","%",100,1,100),
      field("baseAtk","攻击力","点",10,1,100000),
      field("breakPower","击溃力","点",24,0,10000,.1),
      field("skillBreakMult","技能染色效率","倍",1,0,100,.01),
      field("skillMult","魔力","倍",1,.01,100,.01),
      field("moveSpeed","基础移速","米/秒",6,.1,50,.1),
      field("attackInterval","普攻间隔","秒",Grande?Grande.tables.formulas.heroInterval:.8,.05,10,.01),
      field("rollCooldown","翻滚冷却","秒",1.05,0,15,.01)
    ]},
    { name: "击溃、弱点与暴击", fields: [
      field("breakMult","击溃伤害","倍",2,1,20,.01),
      field("weakMult","弱点伤害","倍",2,1,20,.01),
      field("critMult","基础暴伤加成","倍",1.5,1,20,.01),
      field("resistMult","同属性减伤","倍",.5,.01,1,.01),
      field("critChance","暴击率","%",0,0,100,.1),
      field("breakExtra","击溃增伤","%",0,0,10000,.1),
      field("weakExtra","弱点增伤","%",0,0,10000,.1),
      field("critExtra","暴击增伤","%",0,0,10000,.1),
      field("superChance","超暴击率","%",0,0,100,.1),
      field("superMult","超暴击增伤","倍",1,1,20,.01),
      field("enemyDefense","怪物防御","%",Coast.monsterDefense*100,0,100,.1),
      field("poiseEff","击溃力强化","倍",1,.01,20,.01)
    ]},
    { name: "伤害标签加成", fields: Object.entries(Rift.tagNames)
      .filter(([key])=>key!=="guard")
      .map(([key,label])=>field("bonus_"+key,label+"强化","%",0,0,10000,.5))},
    { name: "元素珠", fields: [
      field("orbChance","普攻产珠率","%",60,0,100,.1),
      field("orbCapacity","珠槽容量","格",10,10,14),
      ...Rift.palette.map(e=>field(e,"初始"+Rift.elements[e]+"珠","颗",0,0,14))
    ]}
  ];
  const tier = field("worldTier","世界阶位","阶",1,1,20);
  const numbers = [...groups.flatMap(g => g.fields), tier];
  const elements = Rift.palette;
  const resourceMax = Grande?.hero ? 10000000 : 100;
  const resourceStep=1;
  // Only for loading old fractional amounts. A positive pickup is worth at least one unit.
  const legacyUnits=n=>Number.isFinite(n)&&n>0?Math.max(1,Math.round(n)):0;
  function resourceValid(n){
    return Number.isSafeInteger(n)&&n>=0&&n<=resourceMax;
  }
  const resourceRange="应为 0–"+resourceMax+" 的整数。";
  const storageKey = Grande?Grande.storage+"gm":"astral-coast-gm-profile-v5";
  function defaults() {
    return { ...Object.fromEntries(numbers.map(f => [f.key, f.value])), ...getBalance().profile(), zone:Grande?.home||"port",
      skills:Rift.skills.map((_,i)=>i===Rift.starter), bag:Object.fromEntries(Object.keys(Coast.resources).map(k => [k,0])) };
  }
  function invalid(key, message) {
    const err = new Error(message);
    err.field = key;
    throw err;
  }
  function validate(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) invalid("", "配置需要是一个对象。");
    const result = defaults();
    for (const f of numbers) {
      // Trial profiles saved before the tag editor have no overrides.
      if((f.key.startsWith("bonus_")||["breakExtra","weakExtra","critExtra","resistMult","breakPower","skillMult","skillBreakMult","enemyDefense"].includes(f.key))&&raw[f.key]===undefined)continue;
      const v = raw[f.key];
      if (typeof v !== "number" || !Number.isFinite(v) || v < f.min || v > f.max ||
          Math.abs(v/f.step-Math.round(v/f.step)) > .000001) {
        invalid(f.key,CoastUnits.rangeMessage(CoastUnits.field(f)));
      }
      result[f.key] = v;
    }
    if (elements.reduce((sum,e) => sum+result[e],0) > result.orbCapacity) {
      invalid("orbCapacity", "初始元素珠总数超过珠槽容量。");
    }
    if (!Coast.islands.some(i => i.id===raw.zone)) invalid("zone","请选择已有的出生区域。");
    if (!Array.isArray(raw.skills) || raw.skills.length!==Rift.skills.length || !Array.from(raw.skills).every(v => typeof v==="boolean")) {
      invalid("skills","开局技能配置与当前角色不匹配。");
    }
    for (const k of Object.keys(result.bag)) {
      const n=raw.bag?.[k];
      if(!resourceValid(n))invalid("bag-"+k,Coast.resources[k].name+resourceRange);
      result.bag[k]=n;
    }
    result.zone=raw.zone;
    result.skills=raw.skills.map((v,i)=>v&&Rift.order.includes(i));
    return result;
  }
  function checkedFile(file) {
    if (file?.version!==5) invalid("", "请选择 GM 调试器导出的第 5 版配置。");
    return validate(file.profile);
  }
  function decode(text) { return checkedFile(JSON.parse(text)); }
  function encode(profile) { return JSON.stringify({version:5,profile:validate(profile)},null,2); }
  function load() {
    try {
      const saved=(!Grande||Grande.preferences)&&platform.store.getItem(storageKey);
      if(saved){
        const file=JSON.parse(saved);
        // Upgrade stored fractional inventories without losing unrelated GM
        // preferences. Explicit imports still go through strict validation.
        if(Grande&&file.version===5&&file.profile?.bag){
          for(const [key,n] of Object.entries(file.profile.bag)){
            if(Number.isFinite(n)&&n>0)file.profile.bag[key]=legacyUnits(n);
          }
        }
        const p=checkedFile(file);
        // Old GM templates stored every default even if only the spawn area changed.
        // Adopt new baselines only for those old untouched fields. Explicit imports stay literal.
        if(file.profile.breakExtra===undefined){
          const next=defaults();
          const old={orbChance:82,breakMult:2.4,weakMult:1.55,critMult:1.85,critChance:22,superChance:14,superMult:2.3};
          for(const [key,value] of Object.entries(old))if(p[key]===value)p[key]=next[key];
        }
        return p;
      }
    } catch {}
    return defaults();
  }
  function save(profile) {
    const text=encode(profile);
    if(Grande?.hot)return true;
    try { platform.store.setItem(storageKey,text); return true; } catch { return false; }
  }
  function startingOrbs(profile) {
    const stock={...profile}, result=[];
    const order=Grande?elements:["fire","ice","ice","wind","fire","ice"];
    const total=elements.reduce((sum,k)=>sum+stock[k],0);
    while (result.length<total) {
      for (const e of order) if (stock[e]>0) { stock[e]--; result.push(e); }
    }
    return result;
  }
  // Provisional, editable affinities. They do not change saved counters.
  const tagGrowth={slash:{loot:"salt",add:.005},pierce:{loot:"bud",add:.005},
    magic:{loot:"dew",add:.01},blunt:{loot:"bronze",add:.01}};
  if(Grande)for(const key of ["slash","pierce","magic"])tagGrowth[key].add=0;
  return {groups,tagGrowth,tier,elements,resourceMax,resourceStep,resourceValid,resourceRange,legacyUnits,defaults,validate,load,save,encode,decode,startingOrbs};
}
let CoastTuning=makeCoastTuning(undefined,undefined,()=>initialCoastBalance);



// Storage keeps the original multipliers so previous profiles and exports stay valid.
// Both editors present the same percent increases, reductions and efficiencies.
const CoastUnits=(()=>{
  const bonuses=["critMult","superMult","skillMult","poiseEff"];
  const reductions=["armorMult","resistMult"];
  const rates=["breakMult","weakMult","echo","fault","crit","super","skillBreakMult"];
  const percent=k=>bonuses.includes(k)||reductions.includes(k)||rates.includes(k);
  const clean=v=>Number.isFinite(v)?+v.toFixed(10):v;
  function show(k,v){
    if(!percent(k))return v;
    return clean(100*(reductions.includes(k)?1-v:bonuses.includes(k)?v-1:v));
  }
  function read(k,v){
    if(!percent(k))return v;
    return clean(reductions.includes(k)?1-v/100:bonuses.includes(k)?1+v/100:v/100);
  }
  function field(f){
    if(!percent(f.key))return f;
    const a=show(f.key,f.min),b=show(f.key,f.max);
    return {...f,unit:"%",min:Math.min(a,b),max:Math.max(a,b),step:clean(f.step*100)};
  }
  function rangeMessage({label,min,max,unit,step}){
    return label+"应为 "+min+"–"+max+" "+unit+(step?"，步长 "+step:"");
  }
  return {show,read,field,rangeMessage};
})();

// All mutable combat rules are numeric or whitelisted choices. Identity, map
// coordinates, unlocks and art stay on the original site and item definitions.
function makeCoastBalance(Grande=globalThis.Grande,Rift=globalThis.Rift,tuning=CoastTuning,platform=CoastPlatform.browser,world=Coast){
  const storeKey=Grande?Grande.storage+"balance":"astral-coast-balance-v1";
  const sections={},defs=Object.create(null);
  const number=(key,label,unit,value,min=0,max=10000,step=0)=>({key,label,unit,value,min,max,step});
  const choice=(key,label,value,options)=>({key,label,value,options});
  const group=(id,name,fields)=>{
    sections[id]={name,fields};
    defs[id]=Object.fromEntries(fields.map(f=>[f.key,f.value]));
  };
  const profileFields=tuning.groups.flatMap(g=>g.fields);
  const take=keys=>keys.split(" ").map(k=>profileFields.find(f=>f.key===k));
  group("hero","基础属性",take("baseAtk moveSpeed attackInterval breakPower skillMult skillBreakMult maxHp regen orbChance rollCooldown"));
  group("motion","操作与翻滚",[
    number("rollTravel","翻滚距离","米",5.46,.1,20),
    number("rollTime","翻滚时长","秒",.26,.12,1.5),
    number("rollExtra","落地保护","秒",.08,0,3),
    number("hurtGrace","受伤保护","秒",.12,0,3),
    number("flickDistance","滑动距离","px",100,10,600,1),
    number("flickTime","滑动时限","ms",100,20,1000,1),
    number("stickDead","摇杆死区","px",6,0,60),
    number("aimStart","开始瞄准","px",12,1,120),
    number("aimReach","瞄准拖距","%",100,30,300),
    number("aimTime","瞄准时流速","%",15,0,100)
  ]);
  group("combat","战斗属性",[
    ...take("enemyDefense poiseEff breakMult"),
    number("breakTime","击溃持续","秒",6.5,.1,120),
    number("goldRate","黄槽削减效率","%",20,0,100),
    number("chaseDistance","怪物与目标最远距离","米",21,1,500),
    number("homeDistance","目标离出生点最远距离","米",24,1,500),
    number("disengageTime","脱战等待","秒",6,0,180),
    number("mobRegen","脱战每秒回复最大生命","%",10,0,100),
    ...(Grande?[
      number("swarmHp","群怪单只血量","%",25,1,500),
      number("escortHp","侍从单只血量","%",20,1,500),
      number("swarmPoise","整群合计韧性","%",100,1,500),
      number("escortPoise","侍从合计韧性","%",30,1,500)
    ]:[]),
    ...take("weakMult resistMult critChance critMult breakExtra weakExtra critExtra superChance superMult")
  ]);
  group("tags","属性强化",profileFields.filter(f=>f.key.startsWith("bonus_")));
  const profileKeys=Object.keys({...defs.hero,...defs.combat,...defs.tags}).filter(k=>profileFields.some(f=>k===f.key));
  // The formula page reuses the fields above. Only previously fixed inputs live here.
  group("formula","结算规则",[
    number("atkMult","全局伤害倍率","倍",1,0,100),
    number("minDamage","最低正伤害","点",1,0,100000,1),
    choice("rounding","每段取整","round",{round:"四舍五入",floor:"向下取整",ceil:"向上取整"}),
    number("redRate","红槽削减效率","%",100,0,10000),
    number("critStage","暴击解锁区","区",Grande?1:4,1,5,1),
    number("superStage","超暴解锁区","区",5,1,5,1),
    number("armorMult","防御","倍",1,0,1),
    number("minIncoming","最低正承伤","点",0,0,100000,1),
    number("minInterval","最短普攻间隔","秒",.05,.02,10),
    number("windupCap","前摇占比上限","%",52,1,100),
    number("swapDelay","取消前摇冷却","秒",.1,0,10),
    number("minFlight","普攻最短飞行","秒",Grande ? .06 : .12,.01,3),
    number("barrierReduction","障壁减伤","%",33,0,100),
    number("wardBase","驱策障壁时长","秒",6,0,120),
    number("wardExtra","驱策每珠延长","秒",1,0,60),
    number("suppressTime","滤球时长","秒",8,0,120),
    number("suppressWeight","被滤颜色权重","%",12,0,100)
  ]);
  const damageTags=Object.keys(Rift.tagNames).filter(k=>k!=="guard");
  group("flat","标签固定伤害",damageTags.map(k=>number(k,Rift.tagNames[k]+"固定值","点",0,0,1000000)));
  group("more","标签独立倍率",damageTags.map(k=>number(k,Rift.tagNames[k]+"独立倍率","倍",1,0,1000)));
  const types=Grande?.weapons||{blade:["海猎短刃","slash",100,100,1,3.2,.135,1],spear:["潮汐长矛","pierce",130,55,1.2,5.2,.265,1],wand:["星芒短杖","magic",60,20,1.6,10.5,.38,1.5]};
  function weaponDefaults(){
  for(const [id,[name,type,mult,brk,tempo,range,windup,skill,meta]] of Object.entries(types)){
    const fields=[
      number("mult","普攻倍率","%",mult,0,100000000),
      number("breakScale","击溃力","%",brk,0,10000),
      number("tempo","间隔倍率","倍",tempo,.05,20),
      number("range","攻击距离","米",range,.5,35),
      number("windup","普攻前摇","秒",windup,.01,5),
      number("skillMult","魔力","倍",skill,.01,100),
      number("hpBonus","HP","点",0,0,100000,1),
      number("critBonus","暴击率","%",0,0,100),
      number("defenseBonus","防御","%",0,0,100)
    ];
    if(id==="spear"&&!Grande?.ric)fields.push(number("pierceCount","贯穿目标","个",2,1,20,1),number("pierceWidth","贯穿宽度","米",1.3,.1,10));
    if(id==="wand"||id==="spear"&&Grande?.ric)fields.push(number("boltSpeed","弹道速度","米/秒",Grande?(id==="wand"?64:32):12.5,1,100));
    if(id==="spear"&&Grande?.ric)fields.push(number("dye","符箓染色","点",9,0,1000));
    if(id!=="wand"&&!(id==="spear"&&Grande?.ric))fields.push(number("hitStop","命中顿帧","ms",id==="blade"?45:63,0,500));
    if(meta){
      for(const k of ["boltSpeed","dye","hitStop","pierceCount"]){
        const field=fields.find(f=>f.key===k);
        if(field){field.value=meta[k];if(k==="boltSpeed")field.max=200;}
        else if(k==="hitStop"||k==="pierceCount")fields.push(k==="hitStop"?number(k,"命中顿帧","ms",meta[k],0,500):number(k,"贯穿目标","个",meta[k],1,20,1));
      }
      if(!Grande.haart){
        if(id==="blade"){
          fields.find(f=>f.key==="pierceCount").label="横扫目标上限";
          fields.push(number("sweepAngle","横扫角度","°",135,1,360));
        }
        if(id!=="blade"||Grande.ric)fields.push(number("pierceWidth",id==="blade"?"诡弹贯穿宽度":"贯穿宽度","米",1.6,.1,10));
      }
    }
    group(id,name,fields);
  }
  }
  weaponDefaults();
  group("growth","精华成长",[
    number("salt","绯盐核 · 攻击力","点",1,0,10000,Grande?1:0),number("bud","鹿角 · 生命","点",5,0,100000,1),
    number("dew","凝露晶 · 秒回","点",Grande?1:.5,0,10000,Grande?1:0),number("bronze","古钟髓 · 击溃力强化","%",16),
    number("silkMove","疾风羽 · 移速","%",3.6),number("silkDecay","移速递减","%",4),
    number("silk","疾风羽 · 攻速","%",8.5),number("gale","风鸣叶 · 攻速","%",10.5),
    number("orb","风鸣叶 · 产珠","%",2.5),number("fault","裂纹晶 · 弱点增伤","倍",.085),
    number("echo","断钟片 · 击溃增伤","倍",.24),number("pearl","潮纹珠 · 暴击率","%",2.2),
    number("crit","潮纹珠 · 暴击增伤","倍",.1),number("ember","星火 · 超暴击率","%",2.4),
    number("super","星火 · 超暴击增伤","倍",.32)
  ]);
  group("extra","标签与上限",[
    ...Object.entries(tuning.tagGrowth).map(([key,r])=>number(key,Coast.resources[r.loot].name+" · "+Rift.tagNames[key],"%",r.add*100)),
    number("orbCap","产珠上限","%",96,0,100),number("critCap","暴击上限","%",95,0,100),
    number("superCap","超暴上限","%",85,0,100)
  ]);
  group("world","世界升阶",[
    number("hpFactor","生命递乘","倍",2.4,1,10),
    number("poiseRate","韧性递增","%",35),number("powerRate","攻击递增","%",35),
    number("superRate","超暴递增","%",6,0,100),number("dropStep","掉落递增","倍",1,0,100,1)
  ]);
  const lootNames=Object.fromEntries(Object.entries(Coast.resources).map(([k,v])=>[k,v.name]));
  const siteKey=s=>"site/"+s.id;
  for(const s of world.sites){
    const fields=[number("hp",s.resource?"耐久度":"生命上限","点",s.hp,1,1e10,1)];
    if(!s.resource){
      fields.push(number("poise","韧性","点",s.poise,1,1e7,1),
        number("power","攻击力","点",s.power,0,1e7,1),number("moveSpeed","追击移速","米/秒",s.moveSpeed??4.2,0,50),
        number("reach","普攻距离","米",s.reach,.5,20),
        number("notice","警戒距离","米",s.notice??(s.ranged?s.reach:s.special?7.5:4.1),.5,21),
        number("interval","普攻间隔","秒",s.interval??(s.isBoss?1.1:s.ranged?1.28:1.02),.05,60),
        number("windup","普攻前摇","秒",s.windup??(s.ranged?.16:.19),.01,5),
        number("breakWindow","击溃窗口","秒",s.breakWindow??6.5,.1,120),
        choice("element","元素属性",s.element,{none:"无属性",...Rift.elements}));
      if(s.ranged)fields.push(number("shotSpeed","追踪弹速度","米/秒",s.shotSpeed??16,1,60));
      if(s.special){
        fields.push(number("heavyMult","重击倍率","倍",s.heavyMult??(s.isBoss?3.5:3)),
          number("heavyCd","重击冷却","秒",s.heavyCd??(s.isBoss?2.6:3.15),.1,120),
          number("warning","重击预警","秒",s.warning??(s.special==="charge"?.55:.5),.05,10));
        if(s.ranged)fields.push(number("barrageSpeed","弹幕速度","米/秒",s.barrageSpeed??14,1,60));
      }
    }
    if(s.recharge)fields.push(number("recharge","刷新间隔","秒",s.recharge,.1,86400));
    if(!Grande||!s.recharge)fields.push(number("respawn","重生时间","秒",s.respawn,.1,86400));
    if(s.elite)fields.push(choice("eliteReward","强化材料",s.eliteReward||"skill",{skill:"技能 · 共鸣晶髓与残卷",metal:"武器 · 锻材"}),
      number("materialSets","每次掉落材料份数","份",s.materialSets??1,1,100,1));
    else fields.push(choice("loot","精华种类",s.loot,lootNames),number("amount","掉落数量","枚",s.amount,0,100000,1));
    group(siteKey(s),s.name,fields);
  }
  const ids=Object.keys(sections);
  const copy=source=>Object.fromEntries(ids.map(k=>[k,{...source[k]}]));
  const defaults=()=>copy(defs);
  function validate(id,values){
    const {name,fields}=sections[id];
    const out={};
    for(const f of fields){
      const v=values?.[f.key];
      if(f.options){
        if(typeof v!=="string"||!Object.hasOwn(f.options,v))throw Error(name+" · 请选择"+f.label);
      }else if(!Number.isFinite(v)||v<f.min||v>f.max||f.step&&Math.abs(v/f.step-Math.round(v/f.step))>1e-6){
        const error=Error(name+" · "+CoastUnits.rangeMessage(CoastUnits.field(f)));
        error.field=f.key;throw error;
      }
      out[f.key]=v;
    }
    return out;
  }
  const checked=source=>Object.fromEntries(ids.map(k=>[k,validate(k,source?.[k])]));
  // Keep only overrides on disk so new site definitions can inherit their defaults.
  function overrides(source){
    const result={};
    for(const id of ids){
      const values=validate(id,source[id]);
      const edits=Object.entries(values).filter(([k,v])=>v!==defs[id][k]);
      if(edits.length)result[id]=Object.fromEntries(edits);
    }
    return result;
  }
  function expand(data){
    if(!data||typeof data!=="object"||Array.isArray(data))throw Error("战斗配置格式不正确");
    const result=defaults();
    for(let [id,record] of Object.entries(data)){
      if(id==="formula"&&record&&Object.hasOwn(record,"wardRate")){record={...record};delete record.wardRate;}
      // Older GM profiles can contain two or three attack slots.
      if(Grande&&["wand","spear","blade"].includes(id)&&id!==Grande.primary)continue;
      if(Grande&&defs[id]?.recharge&&record&&typeof record==="object"&&!Array.isArray(record)){
        record={...record};
        // The daily limit ends at reset. Only the interval between charges is editable.
        if(record.respawn!=null){record.recharge??=record.respawn;delete record.respawn;}
        if(defs[id].eliteReward){delete record.loot;delete record.amount;}
      }
      if(!Object.hasOwn(defs,id)||!record||typeof record!=="object"||Array.isArray(record)||
        Object.keys(record).some(k=>!Object.hasOwn(defs[id],k)))throw Error("未知配置项 "+id);
      result[id]=validate(id,{...defs[id],...record});
    }
    return result;
  }
  let live=defaults();
  try{
    const str=(!Grande||Grande.preferences)&&platform.store.getItem(storeKey);
    if(str){
      const patch=JSON.parse(str);
      if(Grande)for(const [id,record] of Object.entries(patch)){
        const keys=id==="growth"?["salt","dew"]:id.startsWith("site/")?["amount"]:[];
        for(const k of keys)if(Number.isFinite(record?.[k])&&record[k]>0)record[k]=tuning.legacyUnits(record[k]);
      }
      live=expand(patch);
    }
  }catch{}
  const read=profile=>{
    const data=copy(live);
    if(profile)for(const id of ["hero","combat","tags"])for(const key of Object.keys(data[id])){
      if(profileKeys.includes(key))data[id][key]=profile[key];
    }
    return data;
  };
  function profile(data=live){
    const all={...data.hero,...data.combat,...data.tags};
    return Object.fromEntries(profileKeys.map(k=>[k,all[k]]));
  }
  function weapon(id,data=live){
    const [name,type]=types[id],p=data[id];
    return {...p,slot:id,name,type,tags:["basic",type],mult:p.mult/100,breakScale:p.breakScale/100};
  }
  const weapons=()=>Object.fromEntries(Object.keys(types).map(id=>[id,weapon(id)]));
  function site(s,data=live){
    const effective={...s,...data[siteKey(s)]};
    if(Grande&&effective.recharge)effective.respawn=effective.recharge;
    return effective;
  }
  function configure(data,initial=live,replaceProfile=false){
    const next=checked(data),patch={},was=profile(initial);
    // The GM can have local overrides. An unrelated edit must not leak them into the campaign.
    for(const id of ["hero","combat","tags"])for(const k of Object.keys(next[id])){
      if(!profileKeys.includes(k))continue;
      if(replaceProfile||was[k]!==next[id][k])patch[k]=next[id][k];
      else next[id][k]=live[id][k];
    }
    live=next;
    if(Grande?.hot)return {patch,stored:false};
    try{
      const out=overrides(live);
      if(Object.keys(out).length)platform.store.setItem(storeKey,JSON.stringify(out));
      else platform.store.removeItem(storeKey);
      return {patch,stored:true};
    }catch{return {patch,stored:false};}
  }
  function reload({weapons=true,formulas=true,monsters=false}={}){
    // Keep hero and GM overrides outside the imported sheets. Never zero a
    // trial inventory or replace unrelated map targets to apply a skill edit.
    const next=copy(live),patch={};
    const interval=Grande.tables.formulas.heroInterval;
    if(weapons||interval!==defs.hero.attackInterval){
      weaponDefaults();
      for(const key of Object.keys(types)){
        const keep=next[key];
        next[key]={...defs[key],hpBonus:keep.hpBonus,critBonus:keep.critBonus,defenseBonus:keep.defenseBonus};
      }
    }
    if(formulas||weapons){
      patch.attackInterval=next.hero.attackInterval=interval;
    }
    if(formulas){
      const field=profileFields.find(f=>f.key==="attackInterval");
      field.value=defs.hero.attackInterval=interval;
      for(const site of world.sites){
        const key=siteKey(site);
        for(const f of sections[key].fields)if(f.key==="respawn"||f.key==="recharge"){
          f.value=defs[key][f.key]=next[key][f.key]=site[f.key];
        }
      }
    }
    if(monsters){
      for(const site of world.sites){
        if(site.resource)continue;
        const key=siteKey(site);sections[key].name=site.name;
        for(const f of sections[key].fields)if(["hp","poise","power","heavyMult","element","interval","windup","heavyCd","warning","breakWindow"].includes(f.key)){
          f.value=defs[key][f.key]=next[key][f.key]=site[f.key];
        }
      }
    }
    live=next;return patch;
  }
  return {sections,ids,defaults,read,reload,configure,overrides,expand,validate,profile,weapon,weapons,siteKey,site,get live(){return live;}};
}
let CoastBalance=makeCoastBalance();
const initialCoastBalance=CoastBalance;

/* The panel and Expedition read values from the same ledger. Sources are
   named before aggregation so that a tooltip never has to reverse a total. */
function coastSheet(profile,state,weapon,rules=CoastBalance.live,runtime){
  const {campaign:Grande,rift:Rift,tuning}=runtime||{campaign:globalThis.Grande,rift:globalThis.Rift,tuning:CoastTuning};
  const {growth:g,extra,combat,world,formula}=rules;
  const bag=state.bag,rows=[],modifiers=[];
  const book=Grande&&typeof GrandeProgression!=="undefined"&&GrandeProgression.gear(state,weapon.slot||state.weapon,Grande);
  const cfg=book&&Grande.tables.formulas,perks=book?.perks||{};
  const star=k=>book?.stars[k]?.[0]||0;
  const grade=(key,n)=>cfg?CoastTables.rating(key,n,cfg):0;
  const area=globalThis.GrandeWorld?GrandeWorld.at(state.player):Grande?.region;
  const law=state.player&&area?.fieldLaw?.(state.player,state);
  const st={hero:Grande?.hero,law,weapon,rows,modifiers,redRate:formula.redRate/100,goldRate:combat.goldRate/100,
    rounding:formula.rounding,minDamage:formula.minDamage};
  const item=(key,value,per)=>({name:Coast.resources[key].name+" × "+bag[key],value,per});
  const drop=(key,per)=>item(key,bag[key]*per,per);
  function row(key,group,label,unit,base,{flat=[],add=[],more=[],min=-Infinity,max=Infinity,lock=0,note=""}={}){
    const sum=arr=>arr.reduce((n,r)=>n+r.value,0);
    const raw=(base+sum(flat))*(1+sum(add))*more.reduce((n,r)=>n*r.value,1);
    const locked=state.stage<lock;
    const value=locked?0:Math.max(min,Math.min(max,raw));
    rows.push({key,group,label,unit,base,flat,add,more,raw,value,lock:locked?lock:0,note});
    st[key]=value;return value;
  }
  row("atkMult","进攻","全局伤害倍率","×",formula.atkMult,{
    more:Grande?.ric&&state.player?.soulEmpowerUntil>state.time?[{name:"魂缚",value:1.15}]:[]
  });
  row("defense","生存与行动","防御","%",1-formula.armorMult,{flat:[{name:weapon.name,value:(weapon.defenseBonus+(cfg?Math.min(cfg.weaponDefenseCap,star("defense")*cfg.weaponDefense):0))/100}],max:1,note:"防御与障壁分别减伤，相乘后统一取整。"});
  st.armorMult=1-st.defense;
  const [startAtk,startHp,startMana]=({guild:[5,25,12],plorant:[10,50,30],"north-ebisdo":[22,110,60]})[state.origin]||[0,0,0];
  st.startAtk=startAtk;st.startHp=startHp;
  st.startMagic=cfg?startMana*cfg.magicPerPoint:0;
  row("baseAtk","进攻","角色攻击力","",profile.baseAtk+startAtk,{flat:[drop("salt",g.salt)],note:"只强化普攻，技能各有独立的基础伤害。"});
  st.baseBreakPower=st.baseBreak=profile.breakPower+(cfg?(bag.focus||0)*cfg.breakPerPoint:0);
  // Character magic is expressed in percentage points. Only the combat
  // multiplier includes the neutral 1×, never the bag or equipment bonus.
  const growthMagic=CoastUnits.show("skillMult",profile.skillMult)+
    (cfg?cfg.magicBase+(bag.mana||0)*cfg.magicPerPoint:0);
  st.baseMagic=growthMagic+st.startMagic;
  st.weaponMagic=CoastUnits.show("skillMult",weapon.skillMult)+(perks.magic||0);
  row("breakPower","进攻","击溃力","",st.baseBreak,{more:[{name:weapon.name+" · 击溃力",value:weapon.breakScale}],
    note:"只影响普攻击溃槽。红槽优先，剩余击溃力按 "+combat.goldRate+"% 扣除黄槽。"});
  row("skillBreakMult","进攻","技能染色效率","%",profile.skillBreakMult,{note:"增加技能染红的韧性量，独立于伤害。"});
  row("magic","进攻","魔力","%",growthMagic/100,{flat:[
    ...(st.startMagic?[{name:"章节起点",value:st.startMagic/100}]:[]),
    {name:weapon.name,value:st.weaponMagic/100},
    ...(law==="surge"||law==="clear"?[{name:"魔素涌流",value:.40}]:law==="mist"?[{name:"紫雾亲和",value:.15}]:[]),
    ...(Grande?.haart&&state.player?.mindAmpTime>0&&state.player.mindAmpStacks>0?[{name:"心智增幅",value:.08*state.player.mindAmpStacks}]:[])
  ],min:-.99,
    note:"魔力同时提高卡片的攻击力和击溃力。技能出手时锁定。"});
  st.skillMult=1+st.magic;
  st.enemyDefense=profile.enemyDefense/100;
  row("range","进攻","普攻射程","m",weapon.range,{note:weapon.name+"的有效半径"});
  const atkRate=row("atkRate","进攻","攻速系数","×",1,{add:[...(cfg?[{name:"迅捷",value:star("speed")*cfg.weaponSpeed/100}]:[]),drop("silk",g.silk/100),drop("gale",g.gale/100),{name:"领域投影·正",value:state.weapon==="blade"&&state.player?.hasteTime>0?state.player.haste/100:0},...(Grande?.hero==="knibbs"&&state.player?.intuitionTime>0?[{name:"直感戒备",value:.20}]:[]),...(law==="surge"||law==="clear"?[{name:"魔素涌流",value:.20}]:[])]});
  const interval=row("attackInterval","进攻","攻击间隔","秒",profile.attackInterval,
    {more:[{name:weapon.name,value:weapon.tempo},{name:"攻速倒数",value:1/atkRate}],min:formula.minInterval});
  const vitality=drop("bud",g.bud);
  st.baseHp=profile.maxHp+startHp+vitality.value;
  row("maxHp","生存与行动","HP 上限","",profile.maxHp+startHp,{flat:[vitality,{name:weapon.name,value:weapon.hpBonus}]});
  row("regen","生存与行动","生命回复","/秒",profile.regen,{flat:[drop("dew",g.dew)],note:"在野外持续回复。在营地内每秒持续恢复 14% 生命。"});
  const frenzyActive=!!(state.frenzyUntil>state.time);
  row("moveSpeed","生存与行动","移动速度","m/s",profile.moveSpeed,
    {add:[...(cfg?[item("swift",grade("swift",bag.swift))]:[]),item("silk",g.silkMove/100*bag.silk/(1+g.silkDecay/100*bag.silk)),...(frenzyActive?[{name:"元素狂热",value:.15}]:[])],note:"疾风羽加成 = "+g.silkMove+"% × 数量 ÷ (1 + "+g.silkDecay+"% × 数量)"});
  row("rollCooldown","生存与行动","翻滚冷却","秒",profile.rollCooldown);
  function chance(key,group,label,percent,loot,per,cap,lock,note){
    const base=percent/100,flat=[drop(loot,per)];
    if(key==="critRate"){
      if(cfg)flat.splice(0,1,{name:"暴击值",value:grade("crit",(bag.keen||0)+(bag.pearl||0))});
      flat.push({name:weapon.name,value:(weapon.critBonus+(cfg?star("crit")*cfg.weaponCrit:0))/100});
    }else if(key==="orbChance"){
      if(perks.orbs)flat.push({name:weapon.name,value:perks.orbs/100});
      const eventOrbs=Number(state.eventPerks?.orbRate)||0;
      if(eventOrbs>0)flat.push({name:"古战试炼·潮鸣",value:eventOrbs/100});
    }
    const max=key==="orbChance"&&base===0?0:Math.max(cap,base);
    row(key,group,label,"%",base,{flat,max,lock,note});
  }
  chance("orbChance","元素与击溃","普攻产珠率",profile.orbChance,"gale",g.orb/100,extra.orbCap/100,0,"每次普攻命中只判定一次。基础值为 0 时关闭产珠。");
  for(const [k,label,key] of [["evasion","闪避率","dodge"],["blockChance","格挡率","guard"],["blockAmount","格挡减免","guard"],["resist","全抗减伤","resist"]]){
    st[k]=0;
    if(cfg)row(k,"生存与行动",label,"%",0,{flat:[item(key,grade(k==="blockChance"?"block":k,bag[key]))]});
  }
  st.poiseEff=1+row("poiseBonus","元素与击溃","击溃力强化","%",profile.poiseEff-1,{flat:[drop("bronze",g.bronze/100),{name:weapon.name,value:(perks.poise||0)/100}]});
  // Bonuses in the same bucket add percentage points to its base. Conditional
  // totals are then multiplied exactly once by Rift.resolveDamage.
  function conditional(key,group,name,loot,per,note){
    const eventBonus=key==="weak"?(Number(state.eventPerks?.weakDamage)||0):key==="break"?(Number(state.eventPerks?.breakDamage)||0):0;
    const flat=[drop(loot,cfg&&loot==="pearl"?0:per),{name:weapon.name,value:(perks[key+"Damage"]||0)/100}];
    if(eventBonus>0)flat.push({name:key==="weak"?"净雾导魔塔":"古战试炼·商道",value:eventBonus/100});
    const bonus=row(key+"Bonus",group,name+"增伤","%",profile[key+"Extra"]/100,{flat});
    row(key+"Mult",group,name+"伤害","%",profile[key+"Mult"],{flat:[{name:name+"增伤",value:bonus}],note});
  }
  conditional("weak","元素与击溃","弱点","fault",g.fault,"冰火、风土、光暗互克。按技能名前的伤害属性判定。");
  st.resistMult=1-row("resistBonus","元素与击溃","同属性减伤","%",1-profile.resistMult,{note:"同属性命中受到抵抗，技能染红量减半。"});
  conditional("break","元素与击溃","击溃","echo",g.echo,"打空击溃槽后，接下来 "+combat.breakTime+" 秒所有攻击共用。");
  st.critCap=Math.max(cfg?cfg.critCap:extra.critCap,profile.critChance)/100;
  chance("critRate","暴击","暴击率",profile.critChance,"pearl",g.pearl/100,st.critCap,formula.critStage);
  conditional("crit","暴击","暴击","pearl",g.crit,"总伤害为 100% 加基础暴伤加成和暴击增伤，仅暴击时生效。");
  const superBase=profile.superChance/100;
  const eventSuper=Number(state.eventPerks?.superCrit)||0;
  const totalEmber=(bag.ember||0)+eventSuper;
  const superLock=(Grande&&totalEmber>0)?1:formula.superStage;
  const superFlat=cfg?[{name:eventSuper>0&&!bag.ember?"古战试炼·沧澜":Coast.resources.ember.name+" × "+totalEmber,value:grade("super",totalEmber)}]:
    [drop("ember",g.ember/100),...(eventSuper>0?[{name:"古战试炼·沧澜",value:eventSuper*g.ember/100}]:[])];
  row("sCritRate","暴击","超暴击率","%",superBase,{flat:[...superFlat,{name:"世界阶位 "+state.worldTier,value:(state.worldTier-1)*world.superRate/100}],
    max:Math.max((cfg?cfg.superCap:extra.superCap)/100,superBase),lock:superLock,note:"暴击后再次判定的条件概率。"});
  st.sCritMult=1+row("sCritBonus","暴击","超暴击增伤","%",profile.superMult-1,{flat:[drop("ember",cfg?0:g.super)],note:"超暴击同时保留普通暴击倍率。"});
  for(const [tag,name] of Object.entries(Rift.tagNames)){
    if(tag==="guard")continue;
    const rule=tuning.tagGrowth[tag],flat=rule?[drop(rule.loot,extra[tag]/100)]:[];
    const base=profile["bonus_"+tag]/100;
    const add=row("bonus_"+tag,"属性强化",name+"强化","%",base,{flat,note:"命中带有「"+name+"」标签的攻击时加算一次。"});
    const fixed=rules.flat[tag],factor=rules.more[tag];
    if(add||fixed||factor!==1)modifiers.push({name,tags:[tag],add,flat:fixed,factor});
  }
  const basic=Rift.resolveDamage(st,weapon);
  // Equipped totals use the actual outgoing action before hit rounding,
  // target defense, elemental affinity and the red/yellow gauge conversion.
  st.attackPower=basic.panel;
  st.effectiveBreakPower=basic.budget;
  st.basicDamage=basic.damage;
  st.basicDps=Math.round(st.basicDamage/interval);
  return st;
}
