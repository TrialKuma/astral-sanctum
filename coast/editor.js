"use strict";

function createSpellEditor({dialog,game,pause,resume,apply}){
  const events=new AbortController();
  const listen=(event,handler)=>dialog.addEventListener(event,handler,{signal:events.signal});
  const cfg=Rift.tuning,stock=cfg.defaults(),{portrait,crest}=TideMarks;
  const targets=["none","ice","fire","wind","dark","earth","light"];
  // Keep a trial in the current campaign, including maps without neutral enemies.
  const ordinary=s=>!s.resource&&!s.isBoss&&!s.leader&&!s.elite;
  const local=Coast.sites.filter(s=>s.home===Grande.home&&ordinary(s)).sort((a,b)=>(a.stage||0)-(b.stage||0));
  const defaultSite=local[0]||Coast.sites.find(ordinary)||Coast.sites.find(s=>!s.resource);
  const filter={area:defaultSite.home,kind:"all",text:""};
  const list=Rift.skills.map(s=>s.id),colors=Rift.palette;
  const by=sel=>dialog.querySelector(sel),all=sel=>Array.from(dialog.querySelectorAll(sel));
  const fmt=n=>Number(n.toFixed(2)).toLocaleString("zh-CN",{maximumFractionDigits:2});
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  let draft,initial,pick=Rift.starter,target="none",phase="guarded",session=0;
  const B=CoastBalance,original=B.defaults(),arms=Object.keys(B.weapons());
  const pages={hero:"角色",weapon:"武器",skill:"技能",formula:"公式",growth:"成长",mob:"怪物"};
  const groups={hero:["hero","motion","combat","tags"],weapon:arms,growth:["growth","extra","world"]};
  const selected={hero:"hero",growth:"growth",weapon:Grande.primary,mob:B.siteKey(defaultSite)};
  const values={
    hero:"攻击力决定普攻伤害，击溃力决定普攻削槽。魔力同时强化卡片攻击力和击溃力。",
    motion:"滑动时限内移动达到指定距离触发翻滚，每次按住摇杆最多一次。瞄准拖距越大，拖到最远需要的距离越长。",
    combat:"技能将黄槽染红，普攻优先消耗红槽。击溃时防御清零并应用全局击溃增伤。暴击和超暴击仍按猎区阶段解锁。",
    tags:"同一次命中会加算所有匹配的标签。佩剑普攻同时匹配普攻与斩击。",
    growth:"每枚精华增加的属性，调整后按已拥有的数量重新计算。移速加成按数量递减。",
    extra:"每枚精华提供的伤害标签加成。概率上限只限制成长部分，保留更高的基础值。",
    world:"每次升阶，生命乘以设定倍率。其余增量按第一阶的数值累加。",
    blade:"佩剑交替快斩。攻击力影响扣血，击溃力影响削槽。",
    wand:Grande.haart?"魔导巨典释放金线。魔力同时强化卡片攻击力和击溃力。":"弹丸离膛后保留原有伤害。施法时的魔力同时强化卡片攻击力和击溃力。"
  };
  let data,started,tab="hero",section,replaceProfile;
  const isArm=()=>tab==="weapon";
  const activeSite=()=>Coast.sites.find(s=>B.siteKey(s)===selected.mob);
  const siteOf=el=>local.find(s=>data[B.siteKey(s)].element===el);
  function practiceTarget(el){
    const match=siteOf(el);
    return match?{id:match.id}:{id:defaultSite.id,practiceElement:el};
  }
  const nval=n=>Number.isFinite(n)?+n.toFixed(8):"";
  const tabs=()=>Object.entries(pages).map(([id,title])=>
    `<button data-btab="${id}" aria-pressed="${id===tab}">${title}</button>`).join("");
  dialog.innerHTML=`
    <header><h2 id="tune-title">战斗调校</h2><nav class="balance-tabs" aria-label="调校分类"></nav><span>本机配置 · 普通与 GM 共用</span>
      <button type="button" data-open-tables>配置表</button><button data-tune="cancel" aria-label="取消并关闭">×</button></header>
    <div class="tune-body">
      <div class="tune-left">
        <div class="formula-nav"></div><div class="balance-nav"></div><div class="skill-nav">
        <div class="target-choice"><span>试算目标</span>${targets.map(k=>
          `<button data-dummy="${k}">${crest(k)}${Rift.elements[k]||"无"}</button>`).join("")}</div>
        <div class="target-choice tune-phase"><button data-phase="panel">面板</button><button data-phase="guarded">未击溃</button><button data-phase="broken">已击溃</button></div>
        <div id="tune-rows" aria-label="角色技能的伤害对比"></div>
        <p class="tune-legend"></p></div>
      </div>
      <section class="tune-active">
        <div id="tune-readout"></div>
        <div id="tune-params"></div>
      </section>
    </div>
    <footer>
      <div class="tune-status" role="status"></div>
      <div class="tune-tools">
        <button data-tune="import">导入</button><input type="file" accept=".json,application/json" hidden>
        <button data-tune="export">导出</button><button data-tune="reset-all">全部默认</button>
        <button data-tune="test" title="应用配置，开启 GM 并免耗试放">GM 试打</button>
        <button data-tune="apply">保存并应用</button>
      </div>
    </footer>`;
  const body=by(".tune-body"),rows=by("#tune-rows"),params=by("#tune-params");
  function tell(msg,error=false){
    by(".tune-status").textContent=msg;by(".tune-status").classList.toggle("error",error);
  }
  const output=by("#tune-readout");
  const skillNav=by(".skill-nav"),balanceNav=by(".balance-nav"),formulaNav=by(".formula-nav");
  const table=createCombatTable();
  const formula=createFormulaEditor({table,game,nav:formulaNav,params,output,
    read:()=>({data,draft,weapon:selected.weapon,site:selected.mob})});
  const infoBar=title=>`<div class="tune-identity"><strong>${title}</strong>
    <button data-tune="undo">撤销本项</button><button data-tune="reset">本项默认</button></div>`;
  const options=(pairs,chosen)=>pairs.map(([k,t])=>`<option value="${k}"${k===chosen?" selected":""}>${t}</option>`).join("");
  function filterSites(){
    const picker=by("[data-site]"),q=filter.text.trim().toLowerCase();
    const matches=Coast.sites.filter(a=>{
      if(a.home!==filter.area)return false;
      const kind=a.resource?"resource":a.leader||a.isBoss||a.elite?"boss":"enemy";
      if(filter.kind!=="all"&&filter.kind!==kind)return false;
      return !q||[a.name,a.id,a.ringLabel||a.ring].join(" ").toLowerCase().includes(q);
    });
    const rows=matches.map(a=>{
      const key=B.siteKey(a),area=a.ringLabel||a.ring;
      const title=String(area).endsWith("精英")?a.name.replace(/^精英 *· */,""):a.name;
      const label=[area,title,a.id].filter(Boolean).join(" · ");
      return new Option(label,key,false,key===selected.mob);
    });
    if(!matches.some(a=>B.siteKey(a)===selected.mob)){
      const prompt=new Option(matches.length?"选择目标":"无匹配目标","",false,true);
      prompt.disabled=true;rows.unshift(prompt);
    }
    picker.replaceChildren(...rows);
    picker.disabled=!matches.length;
    by("[data-site-count]").textContent=matches.length;
  }
  function renderBalance(){
    const mob=tab==="mob",s=activeSite();
    const def=B.sections[section];
    const nav=mob?`<div class="site-picker">
        <label>区域<select data-area>${options(Coast.islands.map(i=>[i.id,i.name]),filter.area)}</select></label>
        <label>类别<select data-kind>${options([["all","全部"],["enemy","普通怪物"],["boss","首领与精英"],["resource","采集点"]],filter.kind)}</select></label>
        <label class="site-query">搜索<input type="search" data-find-site autocomplete="off" placeholder="名称、编号或街区"></label>
        <label class="site-results">目标 · <span data-site-count></span><select data-site></select></label></div>`
      :isArm()?"":`<div class="base-groups">${groups[tab].map(id=>
        `<button data-group="${id}" aria-pressed="${id===section}">${B.sections[id].name}</button>`).join("")}</div>`;
    balanceNav.innerHTML=nav+`
      <h3>普攻对比 <small>当前精华 · 不计暴击</small></h3>
      <div class="base-weapons"><div class="base-head"><span>武器</span><span>面板</span><span>未击溃</span><span>击溃后</span></div>
      ${arms.map(id=>`<button data-compare="${id}" aria-pressed="${id===selected.weapon}">
        ${GrandeInsignia.weapon(id)}<span>${B.sections[id].name}</span><b></b><b></b><b></b></button>`).join("")}</div>
      <button data-open-formula class="quick-formula"></button>
      <div class="base-summary"></div>
      <button class="formula-example orb-entry" data-open-formula="orbs">普攻产珠率<span>调整 ›</span></button>
      <p class="tune-legend">点选武器可调整其普攻。伤害为单目标单击，采集点按面板结算。</p>`;
    if(mob){
      by("[data-find-site]").value=filter.text;
      filterSites();
    }
    params.innerHTML=infoBar(def.name)+table.group(section,data,draft)+`
        <p class="tune-hint">${mob?(s.resource?"采集点没有防御，耐久度归零后掉落精华。":"本项只改这个点位。生命和韧性按当前比例更新，重生时间按剩余比例折算。"):
          values[section]}</p>
        <div class="base-foot"></div>`;
  }
  function sheet(arm){
    return coastSheet(B.profile(data),game().state,B.weapon(arm,data),data);
  }
  function calculateBalance(error){
    const isSite=tab==="mob",id=selected.weapon;
    const q=data[section];
    for(const b of all("[data-group],[data-compare]")){
      const k=b.dataset.group||b.dataset.compare;
      b.classList.toggle("edited",!same(data[k],started[k]));
    }
    if(error){
      output.textContent="填写有效数值后显示试算";
      for(const b of all(".base-weapons b"))b.textContent="—";
      by(".orb-entry").textContent="调整普攻产珠率 ›";
      by(".quick-formula").textContent="查看公式";by(".base-summary").replaceChildren();by(".base-foot").replaceChildren();
      return;
    }
    const st=sheet(id),w=st.weapon,basic=Rift.resolveDamage(st,w);
    const guarded=(st,w)=>Rift.resolveDamage(st,w,{defense:st.enemyDefense}).damage;
    for(const b of all("[data-compare]")){
      const other=sheet(b.dataset.compare),arm=other.weapon;
      const hits=[other.basicDamage,guarded(other,arm),Rift.resolveDamage(other,arm,{broken:true}).damage];
      b.querySelectorAll("b").forEach((el,i)=>el.textContent=fmt(hits[i]));
    }
    const final=Rift.resolveDamage(st,w,{broken:true});
    by(".quick-formula").innerHTML=`<span>击溃伤害 <b>${fmt(data.combat.breakMult*100)}%</b> ＋ 增伤 <b>${fmt(st.breakBonus*100)}%</b></span>
      <strong>${nval(basic.panel)} × ${nval(st.breakMult)} → ${final.damage}</strong><small>调整公式 ›</small>`;
    const cells=items=>items.map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join("");
    by(".orb-entry").innerHTML=`普攻产珠率 ${fmt(st.orbChance*100)}%<span>调整 ›</span>`;
    const move=fmt(st.moveSpeed)+" 米/秒";
    by(".base-summary").innerHTML=cells([["当前移速",move],["攻击间隔",fmt(st.attackInterval)+" 秒"],
      ["红槽削减",fmt(Rift.resolveDamage(st,w,{red:Infinity}).poise)],["黄槽削减",fmt(basic.poise)],["魔力",fmt(st.magic*100)+"%"],["HP",fmt(st.maxHp)]]);
    const info=(title,v,side)=>`<div><small>${title}</small><strong>${v}</strong></div><div>${side}</div>`;
    const foot=by(".base-foot"),tier=game().state.worldTier;
    if(isSite){
      const s=activeSite(),level=tier-1,world=data.world;
      const hp=Math.round(q.hp*world.hpFactor**level),power=Rift.incoming(q.power,tier,data,0,st.armorMult).damage;
      const poise=Math.round(q.poise*(1+level*world.poiseRate/100));
      const prize=s.elite?GrandeProgression.eliteLabel({...s,...q}):Coast.resources[q.loot].name+" × "+fmt(q.amount*(1+level*world.dropStep));
      output.innerHTML=info("第 "+tier+" 阶 · "+(s.resource?"耐久度":"生命"),fmt(hp),
        (s.resource?"":`承伤 ${fmt(power)} · 击溃槽 ${fmt(poise)}<br>`)+prize);
      foot.textContent=Coast.byId.get(s.home).name+(s.charges?"　·　每日 "+s.charges+" 次":"")+"　·　"+s.id+"　·　坐标 "+fmt(s.x)+" / "+fmt(s.z);
    }else if(section==="hero"||section==="motion"){
      output.innerHTML=info("实际移速",move,`基础 ${fmt(data.hero.moveSpeed)} ＋ 精华 ${fmt(st.moveSpeed-data.hero.moveSpeed)} 米/秒<br>${w.name} · 面板 ${fmt(st.basicDamage)} · 未击溃 ${fmt(guarded(st,w))}`);
      foot.textContent=section==="motion"?
        `翻滚全程免伤，落地后保护 ${fmt(q.rollExtra)} 秒。两次翻滚至少间隔 ${fmt(Math.max(data.hero.rollCooldown,q.rollTime))} 秒。`:
        `角色攻击力 ${fmt(data.hero.baseAtk)} ＋ 精华 ${fmt(st.baseAtk-data.hero.baseAtk)}，装备${w.name}后为 ${fmt(st.baseAtk*w.mult)}，再结算伤害标签。`;
    }else{
      output.innerHTML=info(w.name+" · 普攻单击",fmt(st.basicDamage),
        `未击溃 ${fmt(guarded(st,w))} · 击溃后 ${fmt(Rift.resolveDamage(st,w,{broken:true}).damage)}<br>间隔 ${fmt(st.attackInterval)} 秒 · 面板秒伤 ${fmt(st.basicDps)}`);
      if(isArm()){
        foot.textContent=`实际前摇 ${nval(Math.min(q.windup,st.attackInterval*data.formula.windupCap/100))} 秒，最多占攻击间隔的 ${data.formula.windupCap}%。`;
      }else if(tab==="growth"){
        if(section==="growth")output.innerHTML=info("实际移速",move,`攻速 ×${fmt(st.atkRate)} · 产珠 ${fmt(st.orbChance*100)}%<br>生命 ${fmt(st.maxHp)} · 每秒回复 ${fmt(st.regen)}`);
        foot.textContent="背包　"+Object.entries(game().state.bag).filter(([,n])=>n).map(([k,n])=>Coast.resources[k].name+" × "+n).join("　").replace(/^$/,"暂无精华");
      }else foot.textContent=`怪物防御 ${fmt(st.enemyDefense*100)}%　·　击溃增伤 ${fmt(st.breakBonus*100)}%　·　击溃力强化 ${fmt(st.poiseBonus*100)}%`;
    }
  }
  function render(){
    const skills=tab==="skill";
    section=selected[tab];
    by(".balance-tabs").innerHTML=tabs();
    const calc=tab==="formula";
    skillNav.hidden=!skills;balanceNav.hidden=skills||calc;formulaNav.hidden=!calc;
    if(!calc)formulaNav.replaceChildren();
    if(skills||calc)balanceNav.replaceChildren();
    body.classList.toggle("tune-formula",calc);
    body.classList.toggle("tune-balance",!skills);
    by('[data-tune=test]').title=skills?"应用并试放当前技能":tab==="mob"?"应用并前往此点位":"应用并试打所选武器";
    by("#tune-title").textContent=calc?"战斗公式":"战斗调校";
    if(calc){formula.render();calculate();}
    else if(skills)renderSkills();
    else {renderBalance();calculate();}
  }
  function renderSkills(){
    const sk=Rift.skills[pick],p=draft[sk.id];
    rows.innerHTML=`<div class="tune-columns"><span>技能</span><span>攻击力 / 击溃力</span><span>全中</span><span>每珠</span></div>`+
      Rift.order.map(i=>`<button data-pick="${i}" aria-pressed="${i===pick}" aria-label="${list[i]} ${Rift.skills[i].name}">
        ${portrait(i)}<span><small>${list[i]}</small>${Rift.skills[i].name}</span><span></span><span></span><span></span>
      </button>`).join("");
    params.innerHTML=infoBar(sk.id+"　"+sk.name)+`
      <button class="skill-formula" data-open-formula>查看伤害公式 ›</button>
      ${table.group(sk.id,data,draft)}
      <div class="tune-recipe"><label>耗珠</label>
       ${p.cost.map((e,i)=>`<div class="tune-orb">${crest(e)}
         <select aria-label="第 ${i+1} 颗珠" data-cost-at="${i}">${colors.map(k=>`<option value="${k}"${k===e?" selected":""}>${Rift.elements[k]}</option>`).join("")}</select></div>`).join("")}
       <button data-tune="minus" aria-label="减少一颗珠"${p.cost.length<=1?" disabled":""}>−</button>
       <button data-tune="plus" aria-label="增加一颗珠"${p.cost.length>=4?" disabled":""}>＋</button></div>
      <div class="tune-recipe tune-defense">
        <label><input type="checkbox" data-ignore-defense ${p.ignoreDefense?"checked":""}> 无视防御</label>
        <label><input type="checkbox" data-shock ${p.shock?"checked":""}> 震荡破韧</label>
        <small>震荡按角色击溃力百分比直接削减韧性并触发击溃</small></div>
      ${p.type?`<div class="tune-recipe"><label>伤害属性</label>
        ${colors.map(k=>`<button data-tag="${k}" aria-pressed="${p.elements.includes(k)}">${crest(k)}${Rift.elements[k]}</button>`).join("")}
        <select data-damage-type aria-label="物理标签">${["blunt","pierce","slash"].map(k=>`<option value="${k}"${p.type===k?" selected":""}>${Rift.types[k]}</option>`).join("")}</select></div>`:""}`;
    calculate();
  }
  function calculateSkills(){
    const st=sheet(game().state.weapon);
    for(const b of all("[data-dummy]"))b.setAttribute("aria-pressed",b.dataset.dummy===target);
    for(const b of all("[data-phase]"))b.setAttribute("aria-pressed",b.dataset.phase===phase);
    const options=phase==="panel"?{}:{target,defense:st.enemyDefense,broken:phase==="broken"};
    const sample=siteOf(target);
    by(".skill-nav .tune-legend").textContent=`${st.weapon.name} · 魔力 ${fmt(st.magic*100)}% · ${sample?.name||"模拟目标"}　${phase==="panel"?"不计元素与防御":phase==="broken"?"防御清零 · 通用击溃倍率 ×"+fmt(st.breakMult):"防御 "+fmt(st.enemyDefense*100)+"%"}　全中不计暴击`;
    let error="";
    const rowNodes=all("[data-pick]");
    for(const [j,i] of Rift.order.entries()){
      const id=list[i],p=draft[id],row=rowNodes[j];
      const edited=!same(p,initial[id]);
      row.classList.toggle("edited",edited);
      try{
        const sk=GrandeProgression.card(game().state,i,cfg.makeSkill(i,p),st.weapon.slot);
        const {hit,total,n,pulse,poise}=Rift.summary(st,sk,options);
        const value=total;
        row.children[2].textContent=fmt(sk.baseDamage)+" / "+fmt(sk.breakPower)+(sk.shock?"%":"");
        row.children[3].textContent=fmt(value);
        row.children[4].textContent=fmt(value/sk.cost.length);
        if(i!==pick)continue;
        const old=Rift.summary(game().stats(),game().activeSkill(i),{...options,defense:phase==="panel"?0:game().stats().enemyDefense}),before=old.total;
        const delta=value-before;
        const expr=sk.burnPower!=null?`${hit.damage} ＋ ${pulse.damage} × ${n-1} 次灼烧`:
          `${hit.damage} × ${n} 次命中`;
        let factor=`${sk.ignoreDefense?"无视防御":"防御后 ×"+fmt(hit.defenseFactor)} · 元素 ×${fmt(hit.elementFactor)} · ${sk.shock?"震荡削韧":"染色"} ${fmt(poise)}`;
        if(sk.barrier)factor+=" · 障壁 "+sk.duration+" 秒";
        else if(sk.brokenBonus||sk.extra?.exploit){
          if(phase==="broken")factor+=` · 本技能击溃倍率 ×${fmt(hit.breakFactor)}`;
          if(hit.punishFactor!==1)factor+=` · 破防追击 ×${fmt(hit.punishFactor)}`;
        }else if(sk.critChanceBonus)factor+=" · 暴击率 "+fmt(Rift.critChance(st,sk)*100)+"%";
        by("#tune-readout").innerHTML=`<div><small>Lv.${sk.level} 全中伤害</small>
          <strong>${fmt(value)}</strong><span class="${delta<0?"adv-down":"adv-up"}">${delta?(delta>0?"+":"")+fmt(delta):"与当前相同"}</span></div>
          <div>${expr}<br>${factor}</div>`;
      }catch(err){
        row.children[2].textContent=row.children[3].textContent=row.children[4].textContent="—";
        if(!error||i===pick)error=err.message;
        if(i===pick)by("#tune-readout").textContent="填写有效数值后显示试算";
      }
    }
    return error;
  }
  function markEdits(){
    for(const el of all("[data-balance],[data-param]")){
      const {scope,balance,param}=el.dataset;
      const match=param?draft[scope][param]===stock[scope][param]:data[scope][balance]===original[scope][balance];
      el.closest(".param-line")?.classList.toggle("edited",!match);
    }
  }
  function calculate(){
    let error="",changed=0;
    for(const id of B.ids){
      if(same(data[id],started[id]))continue;
      changed++;
      try{B.validate(id,data[id]);}catch(err){
        if(!error||section===id)error=err.field&&arms.includes(id)?
          B.sections[id].name+" · "+CoastUnits.rangeMessage(table.spec(id,err.field,data)):err.message;
      }
    }
    if(tab==="skill"){
      if(error)output.textContent=error;
      else error=calculateSkills();
    }else{
      try{cfg.encode(draft);}catch(err){error||=err.message;}
      if(tab==="formula")formula.update(error);
      else calculateBalance(error);
    }
    markEdits();
    changed+=list.filter(id=>!same(draft[id],initial[id])).length;
    const sim=formula.state;
    const simulated=tab==="formula"&&sim.group==="armor";
    for(const action of ["test","apply","export"])by(`[data-tune="${action}"]`).disabled=!!error||(action==="test"&&simulated);
    const hint=tab==="skill"?"试打将首槽换为当前技能，免耗并暂停敌人和普攻。":
      tab==="mob"?"试打会传送至所选点位，敌人正常行动。":tab==="formula"?
      (simulated?"受击试打请在怪物页选目标。":sim.group==="orbs"?"试打会保存参数并自动普攻。每次普攻只在命中时判定一次。":"点击乘区定位参数。试打会保存草稿，强制暴击只在试打中生效。"):
      "点默认值单独还原。试打会装备所选武器，自动普攻。";
    tell(error||(changed?`${changed} 项待应用　·　`:"")+hint,!!error);
  }
  function navigate(){
    render();body.scrollTop=0;by(".tune-left").scrollTop=0;by(".tune-active").scrollTop=0;
    if(tab==="skill")rows.querySelector('[aria-pressed=true]')?.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  function tryout(){
    if(tab==="formula"){
      const sim=formula.state;
      if(sim.group==="orbs")return {fromFormula:true,weapon:selected.weapon,id:defaultSite.id,broken:false,critical:"normal",empty:sim.bag==="empty"};
      return {fromFormula:true,weapon:selected.weapon,...practiceTarget(sim.target),broken:sim.phase==="broken",
        critical:sim.crit,empty:sim.bag==="empty",index:sim.attack==="basic"?null:Rift.index(sim.attack)};
    }
    if(tab==="skill"){
      return {index:pick,...practiceTarget(target),broken:phase==="broken"};
    }
    return {weapon:selected.weapon,id:tab==="mob"?activeSite().id:defaultSite.id,active:tab==="mob"};
  }
  function exported(){
    return JSON.stringify({version:2,balance:B.overrides(data),skills:JSON.parse(cfg.encode(draft)).skills},null,2);
  }
  function dismiss(){
    session++;
    dialog.close();
    resume();
  }
  function open(i){
    if(dialog.open)return;
    session++;
    if(i==="formula")tab="formula";
    if(Number.isInteger(i)&&Rift.order.includes(i)){pick=i;tab="skill";}
    if(arms.includes(i)){selected.weapon=i;tab="weapon";}
    else if(tab!=="weapon"&&tab!=="formula"||i==="formula")selected.weapon=game().state.weapon;
    initial=cfg.read();draft=cfg.read();
    replaceProfile=false;
    started=B.read(game().gm?.profile);
    data=B.read(game().gm?.profile);
    pause();render();dialog.showModal();body.scrollTop=0;
  }
  listen("cancel",e=>{e.preventDefault();dismiss();});
  listen("input",e=>{
    const el=e.target,{param,balance,scope}=el.dataset;
    if(el.hasAttribute("data-find-site")){filter.text=el.value;filterSites();return;}
    if(balance){
      data[scope][balance]=el.tagName==="SELECT"?el.value:table.spec(scope,balance,data).into(el.valueAsNumber);
      // Direct weapon points and hits per second depend on the character base.
      const linked=scope==="hero"&&{baseAtk:"mult",attackInterval:"tempo"}[balance];
      const line=linked&&params.querySelector('[data-entry="'+linked+'"]');
      if(line&&el.validity.valid)line.outerHTML=table.field(selected.weapon,linked,data,draft);
    }else if(param)draft[scope][param]=el.valueAsNumber;
    else return;
    calculate();
  });
  listen("keydown",e=>{
    if(e.key!=="Enter"||e.isComposing||!e.target.hasAttribute("data-find-site"))return;
    e.preventDefault();
    const choice=by("[data-site] option:not(:disabled)");
    if(choice){selected.mob=choice.value;navigate();}
  });
  listen("change",e=>{
    const el=e.target;
    if(el.dataset.sim){
      if(el.dataset.sim==="weapon")selected.weapon=el.value;
      else formula.state[el.dataset.sim]=el.value;
      render();return;
    }
    if(el.hasAttribute("data-area")||el.hasAttribute("data-kind")){
      if(el.hasAttribute("data-area"))filter.area=el.value;
      else filter.kind=el.value;
      filterSites();return;
    }
    if(el.hasAttribute("data-site")){selected.mob=el.value;navigate();return;}
    if(el.dataset.costAt!=null){draft[list[pick]].cost[+el.dataset.costAt]=el.value;render();}
    if(el.hasAttribute("data-ignore-defense")){draft[tab==="formula"?formula.state.attack:list[pick]].ignoreDefense=el.checked;calculate();}
    if(el.hasAttribute("data-shock")){draft[tab==="formula"?formula.state.attack:list[pick]].shock=el.checked;render();return;}
    if(el.hasAttribute("data-damage-type")){draft[list[pick]].type=el.value;calculate();}
  });
  const chooser=by('input[type="file"]');
  chooser.onchange=async()=>{
    const file=chooser.files[0],token=session;chooser.value="";
    if(!file)return;
    try{
      if(file.size>500000)throw Error("文件超过 500 KB");
      const json=await file.text();
      if(token!==session)return;
      const parsed=JSON.parse(json),all=parsed?.version===2;
      const config=cfg.decode(all?JSON.stringify({version:1,skills:parsed.skills}):json);
      if(all){data=B.expand(parsed.balance);replaceProfile=true;}
      draft=config;render();tell(all?"已载入战斗草稿，保存后生效。":"已载入旧版技能草稿，其他参数保持不变。");
    }catch(err){if(token===session)tell("未导入　"+err.message,true);}
  };
  listen("click",e=>{
    const b=e.target.closest("button");if(!b)return;
    const q=b.dataset,cmd=q.tune,id=list[pick],p=draft[id];
    if(q.revert){
      if(stock[q.scope])draft[q.scope][q.revert]=stock[q.scope][q.revert];
      else data[q.scope][q.revert]=original[q.scope][q.revert];
      render();return;
    }
    if(b.hasAttribute("data-expand-math")){const more=by(".calc-sheet").classList.toggle("expanded");b.textContent=more?"收起明细":"展开全部明细";return;}
    if(b.hasAttribute("data-example")){
      selected.weapon=Grande.primary;
      Object.assign(formula.state,{group:"damage",attack:Grande.ric?"R03":list[Rift.starter],target:"ice",crit:"crit",phase:"broken",bag:"empty"});
      navigate();return;
    }
    if(q.jump){
      const [key,scope]=q.jump.split("/").reverse();
      const el=params.querySelector('[data-entry="'+key+'"] '+(scope?'[data-scope="'+scope+'"]':':is(input,select)'));
      if(el){el.scrollIntoView({block:"center",behavior:"instant"});el.focus({preventScroll:true});el.select?.();}
      return;
    }
    if(q.fgroup){formula.state.group=q.fgroup;navigate();return;}
    if(q.crit){formula.state.crit=q.crit;render();return;}
    if(q.tagset){formula.state.tags=q.tagset;render();return;}
    if(q.fphase){formula.state.phase=q.fphase;calculate();return;}
    if(q.btab||b.hasAttribute("data-open-formula")){
      if((q.btab==="formula"||!q.btab)&&tab!=="formula"){
        if(tab==="skill")selected.weapon=game().state.weapon;
        Object.assign(formula.state,{attack:tab==="skill"?id:"basic",target:tab==="skill"?target:"none",crit:"normal",bag:"owned",
          group:q.openFormula==="orbs"?"orbs":"damage",phase:tab==="skill"&&phase==="guarded"?"guarded":"broken"});
      }
      tab=q.btab||"formula";navigate();return;
    }
    if(q.group){selected[tab]=q.group;navigate();return;}
    if(q.compare){selected.weapon=q.compare;tab="weapon";navigate();return;}
    if(q.pick!=null){
      const left=rows.scrollLeft;
      pick=+q.pick;render();rows.scrollLeft=left;body.scrollTop=0;by(".tune-active").scrollTop=0;
      return;
    }
    if(q.dummy){target=q.dummy;if(phase==="panel")phase="guarded";calculate();return;}
    if(q.phase){phase=q.phase;calculate();return;}
    if(q.tag){
      p.elements=[q.tag];
      render();return;
    }
    if(cmd==="cancel"){dismiss();return;}
    if(cmd==="import"){chooser.click();return;}
    try{
      if(cmd==="export"){
        const url=URL.createObjectURL(new Blob([exported()],{type:"application/json"}));
        const a=document.createElement("a");a.href=url;a.download="格朗德-"+Grande.hero+"-战斗配置.json";
        dialog.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
        tell("已导出当前草稿，可以在其他浏览器导入。");return;
      }
      if(cmd==="apply"||cmd==="test"){
        const practice=cmd==="test"?tryout():null;
        // Check both halves before changing either live catalogue.
        cfg.encode(draft);
        const {patch,stored}=B.configure(data,started,replaceProfile);
        const ok=cfg.configure(draft);
        dismiss();apply(stored&&ok,practice,patch);return;
      }
      if(cmd==="reset-all"){draft=cfg.defaults();data=B.defaults();replaceProfile=true;}
      if(cmd==="reset"||cmd==="undo"){
        if(tab==="skill")draft[id]=(cmd==="reset"?cfg.defaults():cfg.read())[id];
        else data[section]={...(cmd==="reset"?original:started)[section]};
      }
      if(cmd==="plus"&&p.cost.length<4)p.cost.push(p.cost.at(-1));
      if(cmd==="minus"&&p.cost.length>1)p.cost.pop();
      render();
    }catch(err){tell(err.message,true);}
  });
  function refreshTables(){
    Object.assign(stock,cfg.defaults());Object.assign(original,B.defaults());
    if(!dialog.open)return;
    ++session;initial=cfg.read();draft=cfg.read();replaceProfile=false;
    started=B.read(game().gm?.profile);data=B.read(game().gm?.profile);
    render();
  }
  return {open,refreshTables,dispose(){events.abort();},get isOpen(){return dialog.open;}};
}
