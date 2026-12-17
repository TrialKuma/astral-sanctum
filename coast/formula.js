"use strict";

function createCombatTable(){
  const B=CoastBalance,U=CoastUnits,arms=Object.keys(B.weapons());
  const display=n=>Number.isFinite(n)?+n.toFixed(8):"";
  const note={
    baseAtk:"普通攻击的基础值。武器随基础值成长",breakPower:"普攻消耗红槽，剩余击溃力作用于黄槽",
    skillMult:"提高技能伤害和技能染色量",maxHp:"精华和武器加成前的生命上限",
    regen:"野外自动回复的 HP",moveSpeed:"不含疾风羽加成",attackInterval:"基础间隔越短，出手越快",
    skillBreakMult:"只调整技能染红黄槽的量",rollCooldown:"两次翻滚的冷却时间",
    enemyDefense:"未击溃时减免伤害，击溃后归零",breakMult:"击溃后全武器和技能共用，200% 即 ×2",
    echo:"每枚断钟片增加的击溃增伤",breakTime:"击溃后保持无防御的时间",poiseEff:"同时强化普攻和技能的击溃力",
    redRate:"普攻每点击溃力可消耗的红槽比例",goldRate:"普攻剩余击溃力直接削减黄槽的比例",
    weakMult:"命中弱点时的基础伤害，200% 即 ×2",resistMult:"命中同属性目标时扣减的伤害",
    critChance:"暴击发生的概率",critMult:"暴击时额外增加，50% 即总伤害 ×1.5",superChance:"已暴击时再判定一次",superMult:"超暴击时在暴击之上追加",
    breakExtra:"加到击溃伤害上，20% 使 200% 变为 220%",weakExtra:"加到弱点伤害上，只对克制生效",critExtra:"加到基础暴伤上，只对暴击生效",
    critStage:"进入该猎区阶段后启用暴击",superStage:"进入该猎区阶段后启用超暴击",
    atkMult:"普攻和技能共同乘算，1 为原值",minDamage:"仅作用于大于零的命中",rounding:"各段独立取整，再累加总伤害",
    swarmHp:"每只按怪物表中的血量折算",swarmPoise:"按表中韧性折算后，由整群平分",
    escortHp:"每只按主怪血量折算",escortPoise:"按主怪韧性折算后，由所有侍从平分",
    chaseDistance:"怪物与玩家超过该距离，结束追击",homeDistance:"玩家离怪物出生点超过该距离，结束追击",
    disengageTime:"从该目标上次造成或受到有效伤害算起",mobRegen:"未持有仇恨目标且超时后，按自身生命上限回复",
    armorMult:"与障壁减伤相乘，最后取整",minIncoming:"应用防御、障壁后的最低正伤害",
    hpBonus:"装备后增加的 HP 上限",critBonus:"装备后增加的暴击率",defenseBonus:"叠加到角色防御，最高 100%",
    range:"角色到目标的最大距离",windup:"起手到命中的时间，受前摇占比上限约束",
    pierceCount:"包括主目标",pierceWidth:"以攻击方向为中线",boltSpeed:"按实际距离计算飞行时间",
    dye:"普攻削韧后追加染色，受魔力和技能染色效率影响",haste:"障壁生效后，只加快佩剑普攻",
    recharge:"当日还可挑战时的重生间隔，用尽后跨日恢复",respawn:"旧版重生间隔",
    hitStop:"命中时的短暂停顿",minInterval:"攻速成长后的间隔下限",minFlight:"近距离射击也保留飞行时间",
    windupCap:"前摇最多占本次攻击间隔的比例",swapDelay:"领域切换攻击形态时的最长等待",
    flickTime:"只统计这段时间内的摇杆净位移",flickDistance:"同一次拖动只能触发一次翻滚",aimReach:"越大，瞄准到最远需要的拖距越长",
    aimTime:"100% 为正常速度",rollTime:"翻滚期间免伤",rollExtra:"翻滚结束后继续免伤",hurtGrace:"受击后短暂无敌",
    hp:"升阶前的基础值",poise:"击溃槽上限",power:"敌人的单次普通攻击",amount:"击败一次获得的基础数量",
    baseDamage:"卡片单段攻击力，受魔力强化",heat:"染红的部分退回黄色前的时间",recovery:"施法后再次普攻的等待时间",
    burnPower:"每段灼烧相对首击的攻击力",burnPoise:"每段灼烧相对首击的击溃力",barrierReduction:"持续期间按比例减少来伤，重复施放只刷新时间",brokenBonus:"仅本技能对已击溃目标独立相乘",stars:"每星按配置表换算为暴击率，与觉醒分别结算",
    orbChance:"全武器共用。0% 关闭产珠，100% 命中必出",orb:"每枚风鸣叶额外增加的产珠概率",
    critCap:"限制成长后的暴击率",superCap:"限制成长后的超暴击率",orbCap:"只限制精华加成，保留更高的基础值"
  };
  const titleMap={skillBreakMult:"技能染色效率",hero:"角色",rollTime:"翻滚时间",orbChance:"普攻产珠率",critStage:"暴击解锁",superStage:"超暴击解锁",hp:"HP",poise:"击溃槽",attackInterval:"普攻间隔",superChance:"超暴击率",poiseEff:"击溃力强化"};
  const fieldOf=(id,k)=>B.sections[id].fields.find(f=>f.key===k);
  const isCard=id=>Rift.order.includes(Rift.index(id));
  function spec(id,k,values){
    const card=isCard(id),weapon=arms.includes(id);
    const f=card?Rift.tuning.rules[k]:fieldOf(id,k);
    const def=card?{key:k,label:f[0],unit:f[1],min:f[2],max:f[3],step:["hits","stars"].includes(k)?1:0}:U.field(f);
    let {label,unit,min,max,step,options}=def;
    let hint=note[k]||"",out=v=>U.show(k,v),into=v=>U.read(k,v);
    if(!card)label=titleMap[k]||label;
    if(weapon&&(k==="mult"||k==="breakScale")){
      const atk=k==="mult",base=values.hero[atk?"baseAtk":"breakPower"];
      label=atk?"攻击力":"击溃力";unit="点";
      out=v=>display(base*v/100);
      into=v=>v/base*100;
      max=out(f.max);
      hint=base>0?atk?"未计精华与属性强化的普攻点数":"每次普攻的基础削槽点数":"先在角色页提高基础击溃力";
    }
    if(weapon&&k==="tempo"){
      const interval=values.hero.attackInterval;
      label="速度";unit="次/秒";
      out=v=>display(1/(interval*v));into=v=>1/(interval*v);
      min=out(f.max);max=out(f.min);step=0;
      hint="未计精华的每秒普攻次数";
    }
    if(k==="skillMult")label="魔力加成";
    if(k==="skillMult")hint=weapon?"武器提供的魔力，装备期间生效":"角色魔力，提高技能伤害和染色量";
    if(card&&(k==="baseDamage"||k==="breakPower")){
      const shock=k==="breakPower"&&!!Rift.skills[Rift.index(id)]?.shock;
      if(shock){label="震荡系数";unit="%";}
      label="Lv.1 "+label;hint=k==="breakPower"?(shock?"每段按角色击溃力百分比直接削槽":"每段染色基础值，另计成长与魔力"):"每段攻击基础值，另计成长与魔力";
    }
    if(id.startsWith("site/")){
      if(k==="moveSpeed")hint="追击时的移动速度";
      if(k==="windup")hint="起手到出招的时间";
      if(k==="hp"&&fieldOf(id,k).label==="耐久度")label="耐久度";
    }
    if(id==="tags")hint="匹配的强化百分比相加";
    if(id==="flat")hint="先加到基础攻击力，再乘其他倍率";
    if(id==="more")hint="匹配后独立乘算，1 为原值";
    if(id==="growth"||id==="extra"&&!k.endsWith("Cap"))hint=hint||"每枚精华的收益";
    return {label,unit,min,max,step,options,hint,out,into};
  }
  function field(id,k,data,draft){
    const card=isCard(id),{label,unit,min,max,step,options,hint,out}=spec(id,k,data);
    const value=card?draft[id][k]:data[id][k],base=card?Rift.tuning.defaults()[id][k]:fieldOf(id,k).value;
    const val=out(value),reset=out(base);
    const attrs=`${card?"data-param":"data-balance"}="${k}" data-scope="${id}" aria-label="${label}"`;
    const choices=options&&Object.entries(options).map(([v,t])=>`<option value="${v}"${val===v?" selected":""}>${t}</option>`).join("");
    const control=options?`<select ${attrs}>${choices}</select>`:
      `<input type="number" ${attrs} ${k==="mult"?"data-direct-hit":""} min="${min}" max="${max}" step="${step||"any"}" required inputmode="decimal" value="${Number.isFinite(val)?val:""}" ${k==="breakScale"&&!max?"disabled":""} title="${label}　${min}–${max} ${unit}">`;
    return `<div class="param-line${value===base?"":" edited"}" data-entry="${k}">
      <span class="param-name">${label}</span>
      <label class="param-control">${control}<small>${unit||""}</small></label>
      <button data-revert="${k}" data-scope="${id}" title="恢复默认 · ${label}" aria-label="恢复${label}默认值">${options?options[reset]:reset}</button>
      <span class="param-note">${hint}</span></div>`;
  }
  function block(title,entries,data,draft){
    const lines=entries.map(([id,keys])=>keys.split(" ").filter(Boolean).map(k=>field(id,k,data,draft)).join("")).join("");
    return `<section class="param-grid"><header class="param-headers"><b>${title}</b><span>设定值</span><span>默认值</span><span>作用</span></header>${lines}</section>`;
  }
  const layout={
    hero:[["角色基础","maxHp baseAtk breakPower skillMult"],["行动","moveSpeed attackInterval regen orbChance rollCooldown"],["技能","skillBreakMult"]],
    motion:[["翻滚","rollTravel rollTime rollExtra hurtGrace"],["触控与瞄准","flickDistance flickTime stickDead aimStart aimReach aimTime"]],
    combat:[["基础规则 · 共用","breakMult weakMult critMult enemyDefense resistMult"],["进阶属性","breakExtra weakExtra critExtra critChance"],["击溃槽","breakTime poiseEff goldRate"],["怪物追击与回复","chaseDistance homeDistance disengageTime mobRegen"],
      ...(window.Grande?[["怪群血量与韧性","swarmHp swarmPoise escortHp escortPoise"]]:[]),["本作扩展","superChance superMult"]],
    growth:[["角色成长 · 每枚","salt bud dew bronze"],["速度与产珠","silkMove silkDecay silk gale orb"],["伤害增益","fault echo"]],
    extra:[["属性强化 · 每枚","slash pierce magic blunt"],["产珠上限","orbCap"]]
  };
  function group(id,data,draft){
    let sets=layout[id];
    const all=B.sections[id]?.fields.map(f=>f.key)??Rift.tuning.fields[Rift.index(id)];
    if(arms.includes(id))sets=[["武器属性","mult breakScale skillMult hpBonus critBonus tempo defenseBonus"],
      ["动作与射程",all.filter(k=>!["mult","breakScale","skillMult","hpBonus","critBonus","tempo","defenseBonus"].includes(k)).join(" ")]];
    if(isCard(id))sets=[["卡片属性","baseDamage breakPower"],["施法与效果",all.filter(k=>!["baseDamage","breakPower"].includes(k)).join(" ")]];
    if(id.startsWith("site/"))sets=[["目标属性",all.filter(k=>!["respawn","loot","amount"].includes(k)).join(" ")],["重生与掉落","loot amount"]];
    const html=(sets||[[B.sections[id].name,all.join(" ")]]).map(([label,keys])=>block(label,[[id,keys]],data,draft)).join("");
    return ["growth","extra"].includes(id)?html+`<button class="calc-link" data-open-tables>点数转化、星级系数与上限</button>`:html;
  }
  return {spec,field,block,group,arms};
}

function createFormulaEditor({table,game,nav,params,output,read}){
  const {arms,block}=table;
  const B=CoastBalance,groups={damage:"伤害",poise:"击溃槽",crit:"暴击",tags:"强化",speed:"速度",armor:"承伤",orbs:"产珠"};
  const pct=v=>n(v*100)+"%",n=v=>Number(v.toFixed(6)).toString();
  const label=(txt,v)=>`<div><span>${txt}</span><b>${v}</b></div>`;
  const options=(pairs,id)=>pairs.map(([k,t])=>`<option value="${k}"${k===id?" selected":""}>${t}</option>`).join("");
  const select=(field,name,pairs,id)=>`<label><span>${name}</span><select data-sim="${field}" aria-label="${name}">${options(pairs,id)}</select></label>`;
  const state={group:"damage",attack:"basic",target:"none",crit:"normal",phase:"broken",tags:"tags",bag:"owned"};
  function render(){
    const {data,draft,weapon}=read();
    const key=state.attack,basic=key==="basic",card=basic?null:draft[key];
    const arm=B.sections[weapon].name;
    const header=`<div class="calc-source">
      ${select("weapon","武器",arms.map(id=>[id,B.sections[id].name]),weapon)}
      ${select("attack","招式",[["basic","普通攻击"],...Rift.order.map(i=>[Rift.skills[i].id,Rift.skills[i].name])],key)}
      ${select("target","敌方属性",Object.entries({none:"无属性",...Rift.elements}),state.target)}
      ${select("bag","精华",[["owned","当前背包"],["empty","无精华"]],state.bag)}
    </div>`;
    nav.innerHTML=`${header}
      <div class="calc-switch">${Object.entries({normal:"普通命中",crit:"强制暴击",super:"强制超暴击"}).map(([k,label])=>`<button data-crit="${k}" aria-pressed="${state.crit===k}">${label}</button>`).join("")}</div>
      <div class="calc-result"></div>
      <button class="formula-example" data-example>演示三项叠乘　<span>${Grande.ric?"赤符":"聚爆弹"}打冰 · 击溃 · 暴击 ›</span></button>
      <div class="calc-sheet"></div>`;
    const group=(title,...refs)=>block(title,refs,data,draft);
    const btn=(key,txt)=>`<button data-fgroup="${key}" aria-pressed="${key===state.group}">${txt}</button>`;
    const tabs=`<div class="calc-tabs">${Object.entries(groups).map(([k,v])=>btn(k,v)).join("")}</div>`;
    let form="";
    switch(state.group){
      case "damage":{
        const tags=basic?B.weapon(weapon,data).tags:["skill","magic",card.type||"guard",...(card.elements||[])];
        const hitTags=[...new Set(tags.filter(t=>t!=="guard"))];
        form=`<div class="factor-board" aria-label="本次伤害各乘区的计算"></div>`;
        form+=group("基础规则 · 共用",["combat","breakMult weakMult critMult enemyDefense resistMult"]);
        form+=group("进阶属性 · 同区加算",["combat","breakExtra weakExtra critExtra critChance superChance superMult"]);
        form+=group("每枚精华 · 进阶属性",["growth","echo fault"]);
        if(basic){
          form+=group("角色 · 普攻",["hero","baseAtk"],["growth","salt"])+group(arm,[weapon,"mult"]);
        }else{
          form+=group(Rift.skills[Rift.index(key)].name+" · 技能",[key,"baseDamage"],...(card.burnPower!=null?[[key,"burnPower"]]:[]))+
            `<label class="formula-ignore"><input type="checkbox" data-ignore-defense ${card.ignoreDefense?"checked":""}> 无视防御　<small>只跳过防御减伤</small></label>`+
            group("角色",["hero","skillMult"])+group(arm,[weapon,"skillMult"]);
          if(card.duration!=null&&key===Rift.skills[3].id)form+=group("障壁",["formula","barrierReduction"],[key,"duration"+(card.haste==null?"":" haste")]);
          if(card.brokenBonus!=null)form+=group("本技能 · 已击溃",[key,"brokenBonus"]);
          if(card.stars!=null)form+=group("本技能 · 暴击",[key,"stars"]);
        }
        form+=group("匹配标签 · 固定值",["flat",hitTags.join(" ")])+
          group("匹配标签 · 属性强化",["tags",hitTags.map(t=>"bonus_"+t).join(" ")])+
          group("匹配标签 · 独立倍率",["more",hitTags.join(" ")])+
          group("全局与取整",["formula","atkMult minDamage rounding"]);
        break;
      }
      case "poise":
        form=group("击溃槽",["combat","breakTime poiseEff"],["formula","redRate"],["combat","goldRate"],["growth","bronze"])+
          group(arm+" · 普攻",[weapon,"breakScale"])+
          group("技能染色",["hero","skillBreakMult"],...(basic?[]:[[key,"breakPower heat"]]));
        break;
      case "crit":
        form=group("暴击",["combat","critChance critMult critExtra"],["formula","critStage"])+
          group("超暴击",["combat","superChance superMult"],["formula","superStage"],["world","superRate"])+
          `<button class="calc-link" data-open-tables>编辑暴击曲线、星级与上限</button>`;break;
      case "tags":
        form=`<div class="calc-switch">${Object.entries({tags:"加算百分比",flat:"固定点数",more:"独立倍率"}).map(([k,t])=>`<button data-tagset="${k}" aria-pressed="${k===state.tags}">${t}</button>`).join("")}</div>`+
          table.group(state.tags,data,draft)+group("精华强化 · 每枚",["extra","slash pierce magic blunt"]);break;
      case "speed":
        form=group("速度",["hero","attackInterval"],[weapon,"tempo windup"],["formula","minInterval windupCap swapDelay minFlight"])+
          group("精华 · 每枚",["growth","silk gale"]);break;
      case "armor":{
        const {site}=read();
        const point=Coast.sites.find(s=>B.siteKey(s)===site);
        form=group("角色防御",["formula","armorMult barrierReduction minIncoming"],["world","powerRate"])+
          group(arm,[weapon,"defenseBonus"])+
          (point.resource?`<p class="tune-hint">在怪物页选择有攻击力的敌人即可试算承伤。</p>`:
          group(point.name+" · 敌人", [site,point.special?"power heavyMult":"power"]))+
          `<button class="calc-link" data-btab="mob">更换目标</button>`+
          (draft[Rift.skills[3].id]?.duration==null?"":group(Rift.skills[3].name,[Rift.skills[3].id,"duration"]))+
          `<button class="calc-link" data-open-tables>编辑抗性、闪避、格挡转化</button>`;break;
      }

      case "orbs":
        nav.innerHTML=`<div class="calc-source">
          ${select("weapon","试打武器",arms.map(id=>[id,B.sections[id].name]),weapon)}
          ${select("bag","精华",[["owned","当前背包"],["empty","无精华"]],state.bag)}
        </div><div class="calc-result"></div><div class="calc-sheet"></div>`;
        form=group("普攻 · 全武器共用",["hero","orbChance"],["growth","orb"],["extra","orbCap"])+
          `<p class="tune-hint">每次普攻命中最多获得一颗珠子。贯穿多个目标只判一次，远程在弹道命中时判定。只抽取已习得技能消耗的颜色。每色每袋基础 ${GrandeData.formulas.bagCopies} 颗，元素牵引的不足一颗部分顺延到下一袋。</p>
           <details><summary>旧驱策 · 仅 GM</summary>${group("滤球与障壁",["formula","wardBase wardExtra suppressTime suppressWeight"])}</details>`;
    }
    params.innerHTML=tabs+form;
  }

  function factorBoard(st,data,action,r,stats){
    const c=data.combat,basic=action.tags.includes("basic");
    const tags=action.tags.filter(t=>t!=="guard"),tag=tags[0];
    const row=(key,title,math,value,active=true)=>`<button class="factor-row${active?"":" inactive"}" data-jump="${key}">
      <b>${title}</b><span>${math}</span><strong>${value}</strong></button>`;
    const factor=(key,title,math,value,active=true)=>row(key,title,math,"×"+n(value),active);
    let table=`<div class="factor-head"><b>乘区</b><span>区内加算，区间相乘 · 点行修改</span><b>本次</b></div>`;
    const rawBase=r.base>0?r.base+r.flat:0;
    const source=basic?"角色":`卡片 Lv.${action.level}`;
    table+=row(basic?"baseAtk":"baseDamage","基础值",`${source}攻击力 ${n(r.base)} ＋ 固定值 ${n(r.flat)}`,n(rawBase));
    table+=basic?factor("mult","武器",`武器攻击力 ${n(data.hero.baseAtk*action.mult)} ÷ 角色基础 ${n(data.hero.baseAtk)}`,r.mult):
      factor("skillMult","魔力",Math.abs(r.mult-st.skillMult)<1e-8?`1 ＋ 魔力 ${pct(st.magic)}`:
        `（1 ＋ 魔力 ${pct(st.magic)}）× 本段系数 ${n(r.mult/st.skillMult)}`,r.mult);
    const adds=tags.map(t=>[Rift.tagNames[t],st["bonus_"+t]]).filter(([,v])=>v);
    const extra=tags.filter(t=>data.more[t]!==1).map(t=>Rift.tagNames[t]+" ×"+n(data.more[t]));
    table+=factor("bonus_"+tag,"属性强化","100% ＋ "+(adds.map(([name,v])=>name+" "+pct(v)).join(" ＋ ")||"匹配标签合计 0%"),1+r.percent);
    table+=factor("more/"+tag,"独立倍率",`${extra.join(" × ")||"匹配标签 ×1"} × 全局 ${n(r.outgoing)}`,r.outgoing*r.more);
    const broken=state.phase==="broken",bypass=broken||action.ignoreDefense;
    table+=factor("enemyDefense","防御",bypass?(broken?"击溃后防御清零":"技能无视防御"):`100% − 怪物防御 ${pct(st.enemyDefense)}`,r.defenseFactor,!bypass);
    table+=factor("breakMult","击溃",`${pct(c.breakMult)} ＋ 击溃增伤 ${pct(st.breakBonus)}${broken?"":" · 未击溃"}`,r.breakFactor,broken);
    if(action.brokenBonus||action.extra?.exploit)table+=factor(action.brokenBonus?"brokenBonus":"breakMult","本技能追加",
      `(1 ＋ ${n(action.brokenBonus||0)}%) × (1 ＋ 觉醒 ${n(action.extra?.exploit||0)}%)${broken?"":" · 未击溃"}`,r.punishFactor,broken);
    const resist=r.affinity==="resist",weak=r.affinity==="weak";
    table+=resist?factor("resistMult","同属性",`100% − 同属性减伤 ${pct(st.resistBonus)}`,r.elementFactor):
      factor("weakMult","弱点",`${pct(c.weakMult)} ＋ 弱点增伤 ${pct(st.weakBonus)}${weak?"":" · 未克制"}`,r.elementFactor,weak);
    table+=factor("critMult","暴击",`100% ＋ ${pct(c.critMult-1)} ＋ 暴击增伤 ${pct(st.critBonus)}${stats.crit?"":" · 未暴击"}`,r.critFactor,stats.crit);
    table+=factor("superMult","超暴击",`100% ＋ 超暴击增伤 ${pct(st.sCritBonus)}${stats.superCrit?"":" · 未触发"}`,r.superFactor,stats.superCrit);
    const rule=B.sections.formula.fields.find(f=>f.key==="rounding").options[st.rounding];
    return table+row("rounding","每段取整",`${n(r.raw)} ${rule} · 最低正伤害 ${st.minDamage}`,r.damage);
  }
  function update(error){
    const {weapon,data,draft,site}=read();
    const result=nav.querySelector(".calc-result"),lines=nav.querySelector(".calc-sheet");
    const board=params.querySelector(".factor-board");
    board?.classList.toggle("stale",!!error);
    if(error){result.textContent="暂时无法试算";lines.textContent="";output.textContent=error;return;}
    const hero=game().state;
    const bag=state.bag==="empty"?Object.fromEntries(Object.keys(hero.bag).map(k=>[k,0])):hero.bag;
    const st=coastSheet(B.profile(data),{...hero,bag,weapon},B.weapon(weapon,data),data);
    const gear=GrandeProgression.gear(hero,weapon);

    if(state.group==="orbs"){
      const base=data.hero.orbChance,rate=st.orbChance;
      const math=base?`${n(base)}% ＋ ${bag.gale} × ${n(data.growth.orb)}% ＋ ${n(gear.perks.orbs||0)}%`:"基础为 0%，已关闭产珠";
      output.innerHTML=`<div class="calc-eq"><small>基础 ＋ 风鸣叶 ＋ 聚能产珠</small><strong>${math}</strong></div>
        <div class="calc-eq"><small>实际产珠率</small><strong><em>${pct(rate)}</em>　不产珠 ${pct(1-rate)}</strong></div>`;
      result.innerHTML=`<div class="calc-totals"><div><small>产珠率</small><b>${pct(rate)}</b></div>
        <div><small>平均每 10 击</small><b>${n(rate*10)} 颗</b></div><div><small>普攻间隔</small><b>${n(+st.attackInterval.toFixed(3))} 秒</b></div></div>`;
      lines.innerHTML=`<h3>珠槽 <small>按获得时间替换</small></h3>`+label("显示顺序",[...Rift.palette.map(k=>Rift.elements[k]),"虹"].join(" → "))+
        label("容量",hero.orbCapacity+" 颗")+label("满槽时","移出最早获得的一颗");
      return;
    }
    const basic=state.attack==="basic",i=Rift.index(state.attack);
    const action=basic?st.weapon:GrandeProgression.card(hero,i,Rift.tuning.makeSkill(i,draft[state.attack]),weapon);
    const stats={target:state.target,defense:st.enemyDefense,crit:state.crit!=="normal",superCrit:state.crit==="super"};
    const panel=Rift.summary(st,action),closed=Rift.summary(st,action,stats),opened=Rift.summary(st,action,{...stats,broken:true});
    const chosen=state.phase==="broken"?opened:closed,r=chosen.hit;
    const amount=v=>v.total;
    const show=(t,v)=>`<div><small>${t}</small><b>${v}</b></div>`;
    result.innerHTML=`<div class="calc-totals">${show("面板",amount(panel))}
      ${[["guarded","未击溃",closed],["broken","击溃后",opened]].map(([k,t,v])=>
        `<button data-fphase="${k}" aria-pressed="${state.phase===k}"><small>${t}</small><b>${amount(v)}</b></button>`).join("")}</div>`;

    const bonusSource=(name,key)=>{
      const row=st.rows.find(r=>r.key===key+"Bonus");
      return label(name+"增伤",[pct(row.base),...row.flat.filter(x=>x.value).map(x=>x.name+" "+pct(x.value))].join(" ＋ "));
    };
    let ledger=label(r.affinity==="resist"?"击溃 / 抵抗 / 暴击":"击溃 / 弱点 / 暴击",`×${n(r.breakFactor)}　×${n(r.elementFactor)}　×${n(r.critFactor)}`)+
      label("本次三项叠乘","×"+n(r.breakFactor*r.elementFactor*r.critFactor))+
      label("实际暴击率 / 超暴击率",`${pct(Rift.critChance(st,action))} / ${pct(st.sCritRate)}`);
    if(basic){
      ledger+=label("角色攻击力 ＋ 绯盐核",`${n(data.hero.baseAtk)} ＋ ${bag.salt} × ${n(data.growth.salt)}`)+
        label("武器攻击力",`${n(r.base)} × ${n(r.mult)} ＝ ${n(r.base*r.mult)}`);
    }else{
      const magic=st.rows.find(row=>row.key==="magic");
      ledger+=label("卡片 Lv."+action.level+" 攻击力",`${n(draft[action.id].baseDamage)} ＋ ${action.level-1} × ${n(action.atkGrowth)} ＝ ${n(action.baseDamage)}`)+
        label("魔力 "+pct(st.magic),["角色 "+pct(magic.base),...magic.flat.map(x=>x.name+" "+pct(x.value))].join(" ＋ "))+
        label("技能暴击 / 觉醒加成",n(action.critChanceBonus-(action.extra.sunder||0)||0)+"% / "+n(action.extra.sunder||0)+"%");
    }
    ledger+=bonusSource("击溃","break")+bonusSource("弱点","weak")+bonusSource("暴击","crit");
    ledger+=label("暴击值 "+(bag.keen+bag.pearl)+" / 武器星级",pct(CoastTables.rating("crit",bag.keen+bag.pearl))+" / "+gear.stars.crit[0]+" ★");
    for(const mod of r.matches){
      const txt=[mod.flat?`+${n(mod.flat)} 点`:"",mod.add?`+${pct(mod.add)}`:"",mod.factor!==1?`×${n(mod.factor)}`:""].filter(Boolean).join("　");
      ledger+=label(mod.name+"强化",txt);
    }
    ledger+=label("未取整面板",n(r.panel))+label("防御后保留",action.ignoreDefense?"无视防御":pct(r.defenseFactor));
    if(basic)ledger+=label("击溃力",n(r.bp))+label("红槽 / 黄槽削减",`${n(Rift.resolveDamage(st,action,{red:Infinity}).poise)} / ${n(panel.hit.poise)}`);
    else if(action.shock)ledger+=label("震荡系数 / 全中削韧",`${n(action.breakPower)}% / ${n(closed.poise)}`);
    else ledger+=label("卡片击溃力 / 全中染色",`${n(action.breakPower)} / ${n(closed.poise)}`);
    if(action.brokenBonus||action.extra?.exploit)ledger+=label("本技能对击溃目标额外倍率","×"+n(r.punishFactor));
    if(action.barrier)ledger+=label("障壁 · 减伤 "+n(data.formula.barrierReduction)+"%",n(action.duration)+" 秒");
    if(board)board.innerHTML=factorBoard(st,data,action,r,stats);
    const gain=[1+r.percent,r.more*r.outgoing].filter(v=>v!==1);
    const stages=[r.defenseFactor,r.breakFactor,r.punishFactor,r.elementFactor,r.critFactor,r.superFactor].filter(v=>v!==1);
    const panelExpr=[n(r.base>0?r.base+r.flat:0),...(r.mult===1?[]:[n(r.mult)]),...gain.map(n)].join(" × ");
    const expression=[n(r.panel),...stages.map(n)].join(" × ");
    const equation=(a,b)=>`<div class="calc-eq"><small>${a}</small><strong>${b}</strong></div>`;
    let calc=equation("面板 · 取整前",panelExpr===n(r.panel)?panelExpr:`${panelExpr} ＝ ${n(r.panel)}`)+
      equation((state.phase==="broken"?"击溃后":"未击溃")+" · "+(chosen.n>1?"首段":"单击"),n(r.raw)===String(r.damage)&&stages.length?`${expression} ＝ <em>${r.damage}</em>`:`${expression}${stages.length?" ＝ "+n(r.raw):""} → <em>${r.damage}</em>`);
    if(chosen.n>1)calc+=equation("全中",`${r.damage} ＋ ${chosen.n-1} × ${chosen.pulse.damage} ＝ ${chosen.total}`);
    if(state.group==="armor"&&data[site].power!=null){
      const p=data[site],incoming=(power,barrier,blocked=false)=>Rift.incoming(power,hero.worldTier,data,barrier,st.armorMult*(1-st.resist)*(blocked?1-st.blockAmount:1));
      const single=incoming(p.power,false),protectedHit=incoming(p.power,true);
      const heavy=barrier=>p.heavyMult?"　重击 "+incoming(p.power*p.heavyMult,barrier).damage:"";
      calc=equation("普攻 · 攻击力 × 阶位 × 防御后保留 × 全抗后保留",`${n(single.power)} × ${n(single.tierFactor)} × ${n(st.armorMult)} × ${n(1-st.resist)} → ${single.damage}${heavy(false)}`)+
        equation("障壁 · 减伤 "+n(data.formula.barrierReduction)+"% · 最后取整",`${n(single.raw)} × ${n(protectedHit.barrierFactor)} → ${protectedHit.damage}${heavy(true)}`)+
        equation("闪避 "+pct(st.evasion)+" · 格挡 "+pct(st.blockChance)+" · 格挡减免 "+pct(st.blockAmount),`闪避 0　格挡 ${incoming(p.power,false,true).damage}　格挡与障壁 ${incoming(p.power,true,true).damage}`);
    }
    if(state.group==="speed")calc=equation("实际间隔 · 秒",`${n(data.hero.attackInterval)} × ${n(st.weapon.tempo)} ÷ ${n(st.atkRate)} → ${n(st.attackInterval)}`)+
      equation("实际前摇 · 秒",n(Math.min(st.weapon.windup,st.attackInterval*data.formula.windupCap/100)));
    if(state.group==="poise")calc=equation("普攻 · 击溃力 × 强化后的系数",`${n(st.breakPower)} × ${n(st.poiseEff)} ＝ ${n(st.breakPower*st.poiseEff)}`)+
      (basic?equation("红槽 / 黄槽效率",`${pct(st.redRate)} / ${pct(st.goldRate)}`):
        equation(action.shock?"震荡 · 首段削韧预算":"技能 · 首段染色",`${n(r.bp)} × ${n(st.skillMult)} × ${n(st.skillBreakMult)} × ${n(st.poiseEff)} × ${n(closed.hit.elementFactor*(closed.hit.affinity==="weak"?1+(action.extra.weakBreak||0)/100:1))} → ${n(closed.hit.budget)}`));
    lines.innerHTML=`<h3>属性来源 <small>${action.name}</small></h3>`+ledger+`<button data-expand-math>${lines.classList.contains("expanded")?"收起明细":"展开全部明细"}</button>`;
    output.innerHTML=calc;
  }
  return {render,update,state};
}
