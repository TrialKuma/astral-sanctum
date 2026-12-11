"use strict";

// The form and the simulation share units, bounds and original game defaults.
const CoastTuning = (() => {
  function field(key, label, unit, value, min, max, step = 1) {
    return { key, label, unit, value, min, max, step };
  }
  const groups = [
    { name: "角色基础", fields: [
      field("maxHp","基础生命上限","点",260,1,100000),
      field("startHp","开局生命","%",100,1,100),
      field("baseAtk","基础攻击","点",180,1,100000),
      field("moveSpeed","移动速度","米/秒",11.2,.1,50,.1),
      field("attackInterval","普攻间隔","秒",.45,.05,10,.01),
      field("rollCooldown","翻滚冷却","秒",1.05,0,15,.01)
    ]},
    { name: "暴击与破防", fields: [
      field("critChance","暴击率","%",22,0,100,.1),
      field("critMult","暴击倍率","倍",1.85,1,20,.01),
      field("superChance","暴击后的超暴率","%",14,0,100,.1),
      field("superMult","超暴追加倍率","倍",2.3,1,20,.01),
      field("weakMult","元素弱点倍率","倍",1.55,1,20,.01),
      field("breakMult","BREAK 伤害倍率","倍",2.4,1,20,.01),
      field("poiseEff","基础削韧倍率","倍",1,.01,20,.01)
    ]},
    { name: "元素珠", fields: [
      field("orbChance","普攻产珠率","%",58,0,100,.1),
      field("orbCapacity","珠槽容量","格",12,1,16),
      field("fire","初始火珠","颗",2,0,16),
      field("ice","初始冰珠","颗",3,0,16),
      field("wind","初始风珠","颗",1,0,16)
    ]}
  ];
  const tier = field("worldTier","世界阶位","阶",1,1,20);
  const numbers = [...groups.flatMap(g => g.fields), tier];
  const elements = ["fire","ice","wind"];
  const resourceMax = 100;
  const storageKey = "astral-coast-gm-profile-v1";
  function defaults() {
    return { ...Object.fromEntries(numbers.map(f => [f.key, f.value])), zone:"port",
      skills:[true,true,false,false], bag:Object.fromEntries(Object.keys(Coast.resources).map(k => [k,0])) };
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
      const v = raw[f.key];
      if (typeof v !== "number" || !Number.isFinite(v) || v < f.min || v > f.max ||
          Math.abs(v/f.step-Math.round(v/f.step)) > .000001) {
        invalid(f.key, f.label+"应在 "+f.min+"–"+f.max+" 之间，步长 "+f.step+"。");
      }
      result[f.key] = v;
    }
    if (elements.reduce((sum,e) => sum+result[e],0) > result.orbCapacity) {
      invalid("orbCapacity", "初始火、冰、风珠总数超过珠槽容量。");
    }
    if (!Coast.islands.some(i => i.id===raw.zone)) invalid("zone","请选择已有的出生区域。");
    if (!Array.isArray(raw.skills) || raw.skills.length!==4 || !Array.from(raw.skills).every(v => typeof v==="boolean")) {
      invalid("skills","开局技能需要四个开关。");
    }
    for (const k of Object.keys(result.bag)) {
      const n=raw.bag?.[k];
      if (!Number.isInteger(n) || n<0 || n>resourceMax) invalid("bag-"+k,Coast.resources[k].name+"应为 0–"+resourceMax+" 的整数。");
      result.bag[k]=n;
    }
    result.zone=raw.zone;
    result.skills=raw.skills.slice();
    return result;
  }
  function decode(text) {
    const file=JSON.parse(text);
    if (file?.version!==1) invalid("", "请选择 GM 调试器导出的第 1 版配置。");
    return validate(file.profile);
  }
  function encode(profile) { return JSON.stringify({version:1,profile:validate(profile)},null,2); }
  function load() {
    try { const saved=localStorage.getItem(storageKey); if (saved) return decode(saved); } catch {}
    return defaults();
  }
  function save(profile) {
    const text=encode(profile);
    try { localStorage.setItem(storageKey,text); return true; } catch { return false; }
  }
  function startingOrbs(profile) {
    const stock={fire:profile.fire,ice:profile.ice,wind:profile.wind}, result=[];
    const order=["fire","ice","ice","wind","fire","ice"];
    while (result.length<profile.fire+profile.ice+profile.wind) {
      for (const e of order) if (stock[e]>0) { stock[e]--; result.push(e); }
    }
    return result;
  }
  return {groups,tier,elements,resourceMax,defaults,validate,load,save,encode,decode,startingOrbs};
})();
