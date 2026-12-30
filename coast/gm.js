"use strict";

function createCoastGM({ current, resume, leave, restart, invalidate }) {
  const events=new AbortController();
  const listen=(node,event,handler)=>node.addEventListener(event,handler,{signal:events.signal});
  const by = id => document.getElementById(id);
  const dialog = by("gm-dialog"), form = by("gm-profile"), feedback = by("gm-feedback");
  const panes = ["profile","tools","inspect"];
  let active = "profile", populated = false, dirty = false;
  function markDraft(changed){
    dirty=changed;
    by("gm-draft").disabled=!changed;
    by("gm-resume").textContent=changed?"应用并继续":"继续试跑";
  }

  function announce(text, error = false) {
    feedback.textContent = text;
    feedback.classList.toggle("gm-error",error);
  }
  function fieldHTML(field) {
    const f=CoastUnits.field(field);
    return `<label class="gm-field"><span>${f.label}</span><span class="gm-input">
      <input type="number" name="${f.key}" required min="${f.min}" max="${f.max}" step="${f.step}"
        title="${f.min}–${f.max} ${f.unit}" aria-label="${f.label}（${f.unit}）"><small>${f.unit}</small></span></label>`;
  }
  const groupHTML = CoastTuning.groups.map((g,i) => {
    const fields = `<div class="gm-fields">${g.fields.map(fieldHTML).join("")}</div>`;
    return i===0 ? `<fieldset><legend>${g.name}</legend>${fields}</fieldset>` :
      `<details><summary>${g.name}</summary>${fields}</details>`;
  }).join("");
  const zones = Coast.islands.map(i=>`<option value="${i.id}">${i.name}</option>`).join("");
  const orbTools=by("gm-orb-tools");
  orbTools.querySelectorAll("[data-orb]").forEach(button=>button.remove());
  orbTools.insertAdjacentHTML("afterbegin",[...Rift.palette,"prism"].map(k=>{
    const name=GrandeInsignia.elementName(k)+"珠 +1";
    return `<button type="button" data-orb="${k}" aria-label="${name}">${GrandeInsignia.crest(k)}${name}</button>`;
  }).join(""));
  const skills = Rift.order.map(i=>
    `<label class="gm-check"><input type="checkbox" name="gm-skill" value="${i}">${Rift.skills[i].name}</label>`).join("");
  const bags = Object.entries(Coast.resources).map(([k,item])=>
    fieldHTML({key:"bag-"+k,label:item.name,unit:"枚",min:0,max:CoastTuning.resourceMax,step:CoastTuning.resourceStep})).join("");
  form.innerHTML = groupHTML + `<details><summary>出生地与技能</summary><div class="gm-fields">
    <label class="gm-field"><span>出生区域（仅重开）</span><select name="zone">${zones}</select></label>${fieldHTML(CoastTuning.tier)}</div>
    <span class="gm-field-title">开局解锁</span><div class="gm-check-grid">${skills}</div></details>
    <details><summary>初始精华</summary><div class="gm-fields">${bags}</div></details>`;

  function writeProfile(profile, changed = false) {
    for (const el of form.elements) {
      if (el.name === "gm-skill") el.checked = profile.skills[Number(el.value)];
      else if (el.name.startsWith("bag-")) el.value = profile.bag[el.name.slice(4)];
      else if (el.name) el.value = CoastUnits.show(el.name,profile[el.name]);
    }
    form.querySelectorAll('[aria-invalid]').forEach(el=>el.removeAttribute("aria-invalid"));
    markDraft(changed);
    populated = true;
  }
  function readProfile() {
    const p = CoastTuning.defaults();
    for (const el of form.elements) {
      if (el.name === "gm-skill") p.skills[Number(el.value)] = el.checked;
      else if (el.name.startsWith("bag-")) p.bag[el.name.slice(4)] = el.valueAsNumber;
      else if (el.name === "zone") p.zone = el.value;
      else if (el.name) p[el.name] = CoastUnits.read(el.name,el.valueAsNumber);
    }
    return CoastTuning.validate(p);
  }
  function report(error, focusField) {
    announce(error instanceof SyntaxError ? "无法读取 JSON，请检查配置文件。" : error.message, true);
    const field = focusField && form.elements.namedItem(error.field);
    if (field?.focus) {
      const section = field.closest("details");
      if (section) section.open = true;
      field.setAttribute("aria-invalid","true");
      field.focus();
    }
  }
  listen(form,"input", e => {
    e.target.removeAttribute("aria-invalid");
    markDraft(true);
    announce("");
  });
  function applyPending(){
    if(!dirty)return true;
    try {
      const profile=readProfile(),gm=current().gm;
      const spawnChanged=gm.profile.zone!==profile.zone;
      gm.applyProfile(profile);
      markDraft(false);
      invalidate();
      refresh();
      announce(spawnChanged?"出生区域仅在保存并重开后生效，其他数值已原地应用。":"已应用到当前试跑，位置和进度已保留。");
      return true;
    } catch(error) {
      if(active!=="profile")tab("profile");
      report(error,true);
      return false;
    }
  }
  listen(form,"submit",e=>{e.preventDefault();resume();});
  by("gm-draft").onclick=applyPending;
  by("gm-apply").onclick=()=>{
    try {
      restart(readProfile());
    } catch (error) { report(error,true); }
  };
  by("gm-defaults").onclick = () => {
    writeProfile(CoastTuning.defaults(),true);
    announce("已载入默认值，可原地应用或保存并重开。");
  };
  by("gm-import").onclick = () => by("gm-file").click();
  by("gm-file").onchange = async e => {
    const file=e.target.files[0];
    if (!file) return;
    try {
      writeProfile(CoastTuning.decode(await file.text()),true);
      announce("配置已导入，可原地应用或保存并重开。");
    } catch (error) { report(error,false); }
    e.target.value="";
  };
  by("gm-export").onclick = () => {
    try {
      const text=CoastTuning.encode(readProfile());
      const url=URL.createObjectURL(new Blob([text],{type:"application/json"}));
      const a=document.createElement("a");
      a.href=url; a.download="格朗德-"+Grande.hero+"-GM开局.json"; a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      announce("已导出当前表单的开局配置。");
    } catch (error) { report(error,true); }
  };

  function tab(name, focus = false) {
    active=name;
    for (const id of panes) {
      const selected=id===name,btn=by("gm-tab-"+id);
      btn.setAttribute("aria-selected",String(selected));
      btn.tabIndex=selected?0:-1;
      by("gm-"+id+"-pane").hidden=!selected;
    }
    by("gm-apply").hidden=name!=="profile";
    by("gm-scroll").scrollTop=0;
    announce("");
    if (focus) by("gm-tab-"+name).focus();
    refresh();
  }
  panes.forEach((name,i) => {
    const btn=by("gm-tab-"+name);
    btn.onclick=()=>tab(name);
    btn.onkeydown=e=>{
      if (!["ArrowRight","ArrowLeft","ArrowDown","ArrowUp","Home","End"].includes(e.key)) return;
      e.preventDefault();
      const next=e.key==="Home"?0:e.key==="End"?panes.length-1:
        (i+(["ArrowLeft","ArrowUp"].includes(e.key)?-1:1)+panes.length)%panes.length;
      tab(panes[next],true);
    };
  });

  const tools=by("gm-tools-pane");
  const switches={
    legacyDrive:"旧驱策 "+Rift.palette.map((k,i)=>"QER"[i]+" "+Rift.elements[k]).join(" / "), invincible:"无敌", freeCast:"技能免耗珠", stopBasic:"停止自动普攻",
    freezeFoes:"冻结敌方行动与弹幕", stopRegen:"停止自然回血"
  };
  by("gm-switches").innerHTML=Object.entries(switches).map(([k,label])=>
    `<label class="gm-check"><input type="checkbox" role="switch" data-flag="${k}">${label}</label>`).join("");
  by("gm-zone").innerHTML=zones;
  by("gm-quantity").step=CoastTuning.resourceStep;
  by("gm-quantity").max=CoastTuning.resourceMax;
  by("gm-resource").innerHTML=Object.entries(Coast.resources).map(([k,v])=>`<option value="${k}">${v.name}</option>`).join("");
  by("gm-enemy").innerHTML=Coast.islands.map(i=>{
    const sites=Coast.sites.filter(s=>s.home===i.id);
    return `<optgroup label="${i.name}">`+sites.map((s,j)=>`<option value="${s.id}">${i.name} · ${s.name} ${j+1}</option>`).join("")+"</optgroup>";
  }).join("");
  function selectLocalTarget(g) {
    const zone=Coast.district(g.state.player.x,g.state.player.z).id;
    const target=g.target(14) || g.state.mobs.find(m=>!m.dead && m.site.home===zone) || g.harbor;
    by("gm-zone").value=zone;
    by("gm-enemy").value=target.site.id;
  }
  listen(tools,"change",e=>{
    const g=current();
    if (e.target.dataset.flag) g.gm.setFlag(e.target.dataset.flag,e.target.checked);
    if (e.target.id==="gm-speed") g.gm.setSpeed(Number(e.target.value));
    refresh();
  });
  const commands={
    recover:"已回满生命并清除冷却。",unlockCards:"已开启全部技能与四槽，已补满珠槽。按 C 配卡。",openGate:"双印已发放，潮闸已开启。",
    resetDay:"每日次数已恢复，保留背包、养成和拾取物。",grantMaterials:"已补充升级、锻造和改造材料。",
    fillOrbs:"珠槽已补满。",emptyOrbs:"珠槽已清空。"
  };
  listen(tools,"click",e=>{
    const btn=e.target.closest("button");
    if (!btn) return;
    const g=current(), gm=g.gm, {orb,enemy,step,gm:cmd}=btn.dataset;
    let text="",ok=true;
    if(cmd==="combo"){if(resume()===false)return;gm.combo();invalidate();return;}
    if (orb) {
      ok=gm.addOrb(orb); text=ok?(orb==="prism"?"虹":Rift.elements[orb])+"珠 +1。":"珠槽已满。";
    } else if (step) {
      g.setRunning(false);
      gm.advance(Number(step)); text="战斗已推进 "+step+" 秒。";
    } else if (enemy) {
      ok=gm.encounter(by("gm-enemy").value,enemy);
      text=ok?"已执行「"+btn.textContent+"」。":"目标已被击败，可先重置目标。";
    } else if (cmd==="warp") {
      gm.warp(by("gm-zone").value);
      selectLocalTarget(g);
      text="已传送至"+Coast.byId.get(by("gm-zone").value).name+"。";
    } else if (cmd==="unlockTravel") {
      text=gm.unlockTravel()?"本次试跑已开放全部营地和信标。":"传送点已全部开放。";
    } else if (cmd==="resource") {
      const key=by("gm-resource").value,n=by("gm-quantity").valueAsNumber;
      ok=gm.setResource(key,n);
      text=ok?Coast.resources[key].name+"已设为 "+n+" 枚。":"数量"+CoastTuning.resourceRange;
    } else if (Object.hasOwn(commands,cmd)) {
      gm[cmd](); text=commands[cmd];
    }
    invalidate();
    announce(text,!ok);
    refresh();
  });
  by("gm-clock").onclick=()=>{
    if(!current().state.running&&!applyPending())return;
    current().setRunning(!current().state.running);
    invalidate(); refresh();
  };
  by("gm-close").onclick=resume;
  by("gm-leave").onclick=leave;
  listen(dialog,"cancel",e=>{e.preventDefault(); resume();});

  function metrics(container, entries) {
    const list=by(container);
    if (list.childElementCount!==entries.length*2) {
      list.replaceChildren(...entries.flatMap(([label])=>{
        const dt=document.createElement("dt"); dt.textContent=label;
        return [dt,document.createElement("dd")];
      }));
    }
    entries.forEach(([label,value],i)=>{
      const dt=list.children[i*2],dd=list.children[i*2+1];
      if(dt.textContent!==label)dt.textContent=label;
      if (dd.textContent!==String(value)) dd.textContent=value;
    });
  }
  const fixed = n => Number(n.toFixed(3));
  const pct = n => fixed(n*100)+"%";
  function refresh() {
    if (!dialog.open) return;
    const g=current(),s=g.state,p=s.player,gm=g.gm;
    by("gm-session").textContent=Coast.district(p.x,p.z).name+" · "+s.time.toFixed(1)+" 秒 · "+(s.running?"计时中":"已暂停");
    by("gm-clock").textContent=s.running?"暂停计时":"运行计时";
    by("gm-clock").setAttribute("aria-pressed",String(s.running));
    if (active==="tools") {
      const m=s.mobs.find(m=>m.site.id===by("gm-enemy").value);
      if (m) {
        const phase=m.dead?"已击败":m.broken>0?"BREAK "+m.broken.toFixed(1)+" 秒":m.heat>0?"染红 "+fixed(m.red)+" · "+m.heat.toFixed(1)+" 秒":"常态";
        by("gm-target-state").textContent=phase+" · 生命 "+Math.ceil(m.hp)+"/"+m.maxHp+
          (m.maxSt?" · 韧性 "+Math.ceil(m.st)+"/"+m.maxSt:" · 采集物");
        by("gm-target-state").textContent+=" · 今日 "+m.remaining+"/"+m.site.charges;
        for(const action of ["heat","break"])document.querySelector('[data-enemy="'+action+'"]').disabled=m.dead||!m.maxSt;
      }
    }
    if (active!=="inspect") return;
    const st=g.stats(),stock=g.counts(),hit=gm.lastHit;
    metrics("gm-values",[
      ["生命",Math.ceil(p.hp)+" / "+st.maxHp],["障壁",p.barrierTime>0?"减伤 "+CoastBalance.live.formula.barrierReduction+"% · "+p.barrierTime.toFixed(1)+" 秒":"—"],["攻击力",fixed(st.attackPower)],["击溃力",fixed(st.effectiveBreakPower)],["魔力 / 防御",pct(st.magic)+" / "+pct(st.defense)],["技能染色效率",pct(st.skillBreakMult)],["每秒回复",st.regen],["武器射程",st.weapon.name+" · "+st.range+" m"],
      ["角色攻击 / 击溃 / 魔力",fixed(st.baseAtk)+" / "+fixed(st.baseBreak)+" / "+fixed(st.baseMagic)+"%"],
      ["闪避率 / 全抗减伤",pct(st.evasion)+" / "+pct(st.resist)],
      ["格挡率 / 格挡减免",pct(st.blockChance)+" / "+pct(st.blockAmount)],
      ["有效普攻间隔",fixed(st.attackInterval)+" 秒"],["移动速度",fixed(st.moveSpeed)+" 米/秒"],
      ["暴击率 / 条件超暴击率",pct(st.critRate)+" / "+pct(st.sCritRate)],["普攻产珠率",pct(st.orbChance)],
      [Rift.palette.map(k=>Rift.elements[k]).join(" / ")+" / 虹珠",[...Rift.palette,"prism"].map(k=>stock[k]||0).join(" / ")+"（"+s.orbs.length+"/"+s.orbCapacity+"）"],
      ["产珠时各色概率",g.orbOdds().map(({color,chance})=>Rift.elements[color]+" "+pct(chance)).join("　")],
      ["普攻单击 / 秒伤",st.basicDamage+" / "+st.basicDps],
      ["弱点伤害 / 击溃伤害",pct(st.weakMult)+" / "+pct(st.breakMult)],["暴击伤害",pct(st.critMult)],
      ["弱点增伤 / 击溃增伤",pct(st.weakBonus)+" / "+pct(st.breakBonus)],["击溃力强化",pct(st.poiseBonus)],
      ["暴击增伤 / 超暴击增伤",pct(st.critBonus)+" / "+pct(st.sCritBonus)],["试跑单击峰值",s.bestHit.toLocaleString()]
    ]);
    by("gm-hit-name").textContent=hit?hit.source+" → "+hit.target+" · "+hit.damage.toLocaleString()+" 伤害"+(hit.superCrit?" · 超暴击":hit.crit?" · 暴击":""):"试跑中命中猎物后显示结算。";
    metrics("gm-hit",hit?[
      ["基础攻击力",hit.base],["固定加值",fixed(hit.flat)],[hit.tags.includes("basic")?"武器攻击系数":"魔力与分段系数",fixed(hit.skill)+"×"],["全局伤害",fixed(hit.outgoing)+"×"],["防御后保留",pct(hit.defenseFactor)],["属性强化",pct(hit.percent)],["独立倍率",fixed(hit.more)+"×"],
      ["伤害标签",hit.tags.map(k=>Rift.tagNames[k]).join(" · ")],["元素判定",fixed(hit.elementFactor)+"×"],
      ["击溃伤害",hit.isBrk?pct(hit.broken):"未击溃"],["取整前伤害",fixed(hit.raw)],["暴击 / 超暴追加",fixed(hit.critFactor)+"× / "+fixed(hit.superFactor)+"×"],
      ["元素对击溃力的倍率",fixed(hit.poiseFactor)+"×"],[hit.tags.includes("basic")||hit.shock?"本次削槽":"本次染色",fixed(hit.poise)]
    ]:[]);
  }
  return {
    applyPending,
    dispose(){events.abort();},
    get isOpen(){return dialog.open;},
    open(profile, { startTab, resetForm=false, resetTarget=false, message="" } = {}) {
      if (!populated || resetForm) writeProfile(current().gm.profile??profile);
      if (startTab) active=startTab;
      const g=current();
      by("gm-speed").value=String(g.gm.speed);
      tools.querySelectorAll("[data-flag]").forEach(el=>{el.checked=g.gm.flags[el.dataset.flag];});
      by("gm-zone").value=Coast.district(g.state.player.x,g.state.player.z).id;
      if (resetTarget) selectLocalTarget(g);
      dialog.showModal(); tab(active,true);
      if (message) announce(message);
    },
    syncBase(patch,oldProfile){
      for(const el of form.querySelectorAll('input[name="gm-skill"]'))el.nextSibling.textContent=Rift.skills[+el.value].name;
      if(!populated)return;
      for(const [key,value] of Object.entries(patch)){
        const el=form.elements.namedItem(key);
        if(el&&el.valueAsNumber===CoastUnits.show(key,oldProfile[key]))el.value=CoastUnits.show(key,value);
      }
    },
    close(){if(dialog.open)dialog.close();},
    refresh
  };
}
