"use strict";

function createBuildPanel({dialog,getGame,show,close,orbPips,chooseHero,onLearn}){
  const body=dialog.querySelector("#build-body");
  const tabs=dialog.querySelectorAll("[data-build-tab]");
  const roman=["Ⅰ","Ⅱ","Ⅲ","Ⅳ"];
  const starTypes={crit:"暴击",defense:"防御",speed:"迅捷"};
  const traits={breakDamage:"击溃伤害",weakDamage:"弱点伤害",orbs:"普攻产珠率",magic:"魔力",
    poise:"击溃力",critDamage:"暴击伤害",recovery:"施法后摇"};
  const icon=GrandeInsignia;
  const html=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const num=v=>Number.isFinite(v)?String(Math.round(v)):"—";
  const rate=v=>num(v*100)+"%";
  const level=n=>`<span class="bp-level"${n>=10?" data-wide":""}>Lv.${num(n)}</span>`;
  const lock=`<svg class="bp-lock" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.5"/>
    <path fill="currentColor" fill-rule="evenodd" d="M4 10h16v12H4zM11 14v4h2v-4z"/></svg>`;
  // Focus the short slot crops on the original painting’s subject.
  const focusY={N01:13,N02:13,N03:8,N04:15,N05:20,N06:28,N07:41,
    R01:6,R02:35,R03:13,R04:22,R05:25,R06:23,H01:9,H02:15,H03:24,H04:13};
  let profile=Grande.hero,name=Grande.title,weapon=Grande.primary;
  let tab,slot,card,modKey,focusBefore,toastTimer,learnTimer;
  const editButton=dialog.querySelector('[data-act="edit-deck"]');
  let editing=false,selectedSlot=null,replacement=null;

  const detail=document.createElement("dialog");
  detail.className="bp-detail-view";
  detail.id="bp-inspector";
  detail.setAttribute("aria-labelledby","bp-card-heading");
  const prompt=document.createElement("dialog");
  prompt.className="bp-prompt";
  prompt.setAttribute("aria-labelledby","bp-question");
  const toast=document.createElement("div");
  toast.setAttribute("role","status");
  toast.className="bp-toast";
  dialog.append(detail,prompt,toast);
  // A chapter can ship its data before the plates. Remember a missing
  // image for this panel instead of retrying it on each equipment change.
  const unavailable=new Set();
  const illustration=(src,variants)=>src&&!unavailable.has(src)?
    `<img alt="" draggable="false" ${variants?`sizes="min(31vw, 212px)" srcset="${html(variants)}" `:""}src="${html(src)}">`:"";
  dialog.addEventListener("error",e=>{
    const img=e.target;
    if(img.tagName!=="IMG"||!img.closest(".bp-face,.bp-studio"))return;
    if(img.hasAttribute("srcset")){
      img.removeAttribute("srcset");
      return;
    }
    unavailable.add(img.getAttribute("src"));
    const frame=img.closest(".bp-face");
    if(frame)img.outerHTML=emblem(+frame.dataset.face);
    else img.remove();
  },true);
  const tell=text=>{
    (detail.open?detail:dialog).append(toast);
    toast.textContent=text;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>toast.classList.remove("visible"),1700);
  };
  function ask(title,contents,confirm=""){
    focusBefore=document.activeElement;
    prompt.innerHTML=`<button data-act="dismiss" aria-label="关闭">×</button>
      <h3 id="bp-question">${title}</h3>${contents}${confirm}`;
    prompt.showModal();
    prompt.scrollTop=0;
  }
  function dismiss(){
    if(!prompt.open)return;
    prompt.close();
    if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true});
  }
  const action=(id,text,disabled=false,secondary=false)=>`<button class="bp-btn${secondary?" muted":""}"
    data-act="${id}"${disabled?" disabled":""}>${text}</button>`;
  const section=(title,aside="")=>`<h3 class="bp-subhead"><span>${title}</span>${aside}</h3>`;
  const metric=(label,value,key=label)=>`<div><dt>${icon.attribute(key)}${html(label)}</dt><dd>${value}</dd></div>`;
  const costList=costs=>`<div class="bp-materials">${costs.map(c=>{
    const picture=c.id==="scroll"?"scroll":Object.hasOwn(Rift.colors,c.id)?"core":"metal";
    return `<span><img src="./coast/assets/collection/${picture}.webp" alt="">${html(c.name)}
      <b class="${c.have<c.need?"lacking":""}">${num(c.have)}</b> / ${num(c.need)}</span>`;
  }).join("")}</div>`;
  const tone=i=>Rift.colors[Rift.skills[i].elements?.[0]]||"#efdca3";

  // The atlas contains five awakenings, one compass and three orb passives.
  const marks={return:0,exploit:1,weakBreak:2,sunder:3,quick:4,
    starter:5,draw:6,prism:7,burst:8,breakDamage:1,weakDamage:2,
    orbs:8,magic:7,poise:5,critDamage:3,recovery:4};
  function crest(id){
    const index=Object.hasOwn(marks,id)?marks[id]:5;
    return `<span aria-hidden="true" class="bp-crest" style="background-position:${index%3*50}% ${Math.floor(index/3)*50}%"></span>`;
  }
  const shapeMarks={
    circle:["圆形",'<ellipse cx="12" cy="13" rx="9" ry="6"/><ellipse cx="12" cy="13" rx="5" ry="3"/>'],
    line:["直线",'<path d="m5 19 8-14m-2 14 8-14m-9 1 3-1 1 3m2-2 3-1 1 3"/>'],
    fan:["扇形",'<path d="m12 20-10-12q10-9 20 0zM8 15q4-3 8 0"/>'],
    self:["自身",'<ellipse cx="12" cy="15" rx="10" ry="5"/><path d="M12 3v13M8 7l4-4 4 4"/>']
  };
  function shapeMark(sk){
    const [label,art]=shapeMarks[sk.shape]||shapeMarks.circle;
    const text=label+(sk.range?" · "+num(sk.range)+" 米":"");
    return `<svg class="bp-shape" viewBox="0 0 24 24" role="img" aria-label="${text}"><title>${text}</title>${art}</svg>`;
  }
  // The deck, collection and inspection all use the same plate and live level.
  function cardInfo(g,i){
    const details=g.cardInfo?.(i);
    if(details)return details;
    const sk=Rift.skills[i],s=g.state;
    return {id:sk.id||Grande.cardId?.(i),level:1,known:s.deck.includes(i)||!!s.unlockedSkills?.[i],
      ...Rift.cardTotals(g.stats(),sk),shock:sk.shock,breakPower:sk.breakPower,stars:sk.stars||0,description:sk.description};
  }
  function pips(sk){
    const recipe=(sk.cost||[]).filter(k=>Object.hasOwn(Rift.colors,k)||k==="wild"||k==="prism");
    const label=recipe.map(k=>Rift.elements[k]||"虹").join("、");
    return `<span class="bp-orbs" role="img" aria-label="耗珠 ${html(label)}">${orbPips(recipe)}</span>`;
  }
  const plate=(id,thumbnail=false)=>/^(N0[1-7]|R0[1-6]|H0[1-4])$/.test(id)?
    illustration(`./coast/assets/cards/${id}.webp`,thumbnail&&globalThis.CoastDelivery?.catalog?.cards?.[id]):"";
  function emblem(i){
    return `<span class="bp-emblem">${icon.crest(Rift.skills[i].elements?.[0])}</span>`;
  }
  function face(i,c,collection=false){
    const sk=Rift.skills[i];
    const art=plate(c.id,true)||emblem(i);
    const seal=collection&&!c.known?`<span class="bp-seal">${lock}</span>`:"";
    const title=html(sk.name).replace(/^(.{2,4}·)(.{2,4})$/u,"<span>$1</span><wbr><span>$2</span>");
    return `<span class="bp-face" aria-hidden="true" data-face="${i}" style="--focus:${focusY[c.id]??25}%">
      ${art}${pips(sk)}${seal||level(c.level)}
      <span class="bp-caption"><span class="bp-name">${icon.crest(sk.elements[0])}${title}</span>
      <span class="bp-card-totals">${icon.skillStats(c).map(({label,value})=>
        `<b title="${label}">${icon.attribute(label)}${value}</b>`).join("")}</span></span></span>`;
  }
  function cardLabel(i,c){
    const sk=Rift.skills[i];
    const stats=icon.skillStats(c).map(({label,value})=>label+" "+value).join("，");
    return `${Rift.elements[sk.elements[0]]}属性 ${html(sk.name)}，${stats}`;
  }
  function resetSelection(){
    selectedSlot=replacement=null;
  }
  function editSlot(g,j){
    const s=g.state;
    if(j>=s.slots)return;
    const at=Math.min(j,s.deck.length);
    if(replacement!=null){
      g.equip(replacement,at);
      resetSelection();
    }else if(at===selectedSlot){
      if(at<s.deck.length&&!g.unequip(at))tell("至少保留一张出战卡");
      resetSelection();
    }else if(selectedSlot!=null&&selectedSlot<s.deck.length&&at<s.deck.length){
      g.equip(s.deck[selectedSlot],at);
      resetSelection();
    }else selectedSlot=at;
    slot=at;
  }
  function editCard(g,i){
    const s=g.state;
    if(!s.unlockedSkills[i])return;
    const pos=s.deck.indexOf(i);
    if(pos>=0){
      if(replacement!=null||selectedSlot!=null&&selectedSlot<s.deck.length){
        editSlot(g,pos);
      }else{
        if(!g.unequip(pos))tell("至少保留一张出战卡");
        resetSelection();
      }
    }else if(selectedSlot!=null||s.deck.length<s.slots){
      if(g.equip(i,selectedSlot??s.deck.length))resetSelection();
    }else replacement=replacement===i?null:i;
    slot=Math.min(slot,s.deck.length,s.slots-1);
  }
  function slotButtons(s,infos){
    return roman.map((n,j)=>{
      const i=s.deck[j],unavailable=j>=s.slots;
      const caption=unavailable?"未开启":i==null?"空位":cardLabel(i,infos.get(i));
      const add='<svg class="bp-add" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
      const art=i==null?`<span class="bp-reverse"><span>${unavailable?lock:add}</span></span>`:face(i,infos.get(i));
      const selected=editing?j===selectedSlot:j===slot;
      const candidate=editing&&!selected&&!unavailable&&(i!=null||j===s.deck.length&&selectedSlot==null);
      return `<button class="bp-card" data-deck-slot="${j}" ${!editing&&i!=null?'aria-haspopup="dialog" aria-controls="bp-inspector"':""} aria-label="第 ${j+1} 槽 · ${caption}"
        aria-pressed="${selected}" data-candidate="${candidate}" data-locked="${unavailable}" ${editing&&unavailable?"disabled":""} style="--tone:${i==null?"#deb87d":tone(i)}">${art}</button>`;
    }).join("");
  }
  function fitAction(s,i,allowRemoval){
    const pos=s.deck.indexOf(i),empty=slot===s.deck.length;
    if(pos===slot)return allowRemoval&&s.deck.length>1?"卸下":"";
    if(pos>=0)return empty?"":"换位";
    return empty?"装入":"替换";
  }
  function tile(s,i,c){
    const sk=Rift.skills[i],pos=s.deck.indexOf(i),verb=fitAction(s,i,false);
    const state=pos>=0?"已出战":c.known?"已习得":c.canResonate?"可共鸣":"未习得";
    const label=cardLabel(i,c)+" · "+state;
    const quick=!editing&&c.known&&verb?`<button class="bp-quick" data-quick="${i}"
      aria-label="${verb}第 ${slot+1} 槽 · ${html(sk.name)}">${verb}</button>`:"";
    const pending=editing&&replacement===i;
    const selected=selectedSlot!=null&&selectedSlot<s.deck.length;
    const canSwap=pos>=0&&(replacement!=null||selected&&selectedSlot!==pos);
    const candidate=editing&&c.known&&!pending&&(pos<0||canSwap);
    const editState=editing?`aria-pressed="${pending}" data-candidate="${candidate}" ${c.known?"":"disabled"}`:
      'aria-haspopup="dialog" aria-controls="bp-inspector"';
    const editAction=pos>=0?(canSwap?"交换":"下阵"):(pending?"取消":selected?"替换":"上阵");
    let badge=quick;
    if(editing&&c.known)badge=`<span class="bp-state">${editAction}</span>`;
    else if(!quick&&pos>=0)badge='<span class="bp-state" aria-hidden="true"><span><span class="bp-prefix">已</span>出战</span></span>';
    else if(c.canResonate&&!editing)badge='<span class="bp-state">共鸣</span>';
    return `<li class="bp-tile" data-known="${!!c.known}" data-ready="${!!c.canResonate}"
      data-equipped="${pos>=0}" style="--tone:${tone(i)}">
      <button class="bp-card bp-entry" data-card="${i}" aria-label="${label}${editing&&c.known?" · "+editAction:""}" ${editState}>
        ${face(i,c,true)}
      </button>
      ${badge}
    </li>`;
  }
  function cards(g){
    const s=g.state,infos=new Map(Rift.order.map(i=>[i,cardInfo(g,i)]));
    const known=[...infos.values()].filter(c=>c.known).length;
    const hint=replacement!=null?"点上方出战卡替换":selectedSlot===s.deck.length?"点下方亮框卡上阵":
      selectedSlot!=null?"点亮框换卡，再点原位下阵":"点下方卡上下阵，点两个出战位交换";
    return `<section class="bp-shelf" data-editing="${editing}">
      ${editing?`<p class="bp-edit-hint" role="status">${hint}</p>`:section("出战阵列",`<small>${s.deck.length} / ${s.slots}</small>`)}
      <div class="bp-slots" role="group" aria-label="选择出战槽">${slotButtons(s,infos)}</div>
      ${section("全部术式",`<small>${known} / ${infos.size}</small>`)}
      <ul class="bp-catalog" data-scroll="catalog" aria-label="全部术式" style="--card-count:${infos.size}">
        ${Rift.order.map(i=>tile(s,i,infos.get(i))).join("")}
      </ul>
    </section>`;
  }
  function awakenings(c){
    const passive=c.passive?.name?`<button class="bp-awake" data-act="passive" data-state="active"
        aria-label="首槽 · ${html(c.passive.name)} · 常驻被动" title="${html(c.passive.name)}" aria-haspopup="dialog">
        ${crest(c.passive.id)}${c.passive.id==="draw"?`<i class="bp-affinity">${icon.crest(c.passive.color)}</i>`:""}</button>`:"";
    const extras=(c.extras||[]).map((a,i)=>{
      if(!a?.id||a.id==="none")return "";
      const state=a.active?"active":!c.known||c.level<a.level?"locked":"training";
      const status={active:"已觉醒",locked:"未开启",training:"待觉醒"}[state];
      return `<button class="bp-awake" data-extra="${i}" data-state="${state}"
          aria-label="${html(a.name)} · ${status}" aria-haspopup="dialog">
          ${crest(a.id)}${state==="locked"?lock:""}</button>`;
    }).join("");
    return passive||extras?`<div class="bp-extras">${passive}${extras}</div>`:"";
  }
  function cardActions(s,c){
    if(!c.known){
      return c.canResonate?action("resonate","晶髓共鸣"):
        `<div class="bp-source">${lock}<span>${html(c.source?"晶髓 · "+c.source:"尚未获得共鸣晶髓")}</span></div>`;
    }
    const verb=fitAction(s,card,true);
    const fit=verb?verb+(verb==="卸下"?"":" "+roman[slot]):"已出战";
    const full=c.level>=c.maxLevel;
    const upgrade=c.upgrade?action("upgrade",full?"已满级":"升级",full):"";
    return upgrade+action("fit",fit,!verb,!!upgrade);
  }
  function inspection(g,learned){
    const c=cardInfo(g,card),sk=Rift.skills[card];
    return `<button data-act="back" aria-label="返回技能卡册" autofocus>×</button>
      <div class="bp-inspect" style="--tone:${tone(card)}">
        <div class="bp-plate bp-card"><span class="bp-face" data-face="${card}" aria-hidden="true">${plate(c.id)||emblem(card)}</span></div>
        <div class="bp-detail">
          <div class="bp-card-title">
            <h3 id="bp-card-heading">${icon.crest(sk.elements[0])}${html(sk.name)}</h3>${level(c.level)}
            <span class="bp-marks">${shapeMark(sk)}</span>
          </div>
          <p class="bp-sentence">${icon.skillDescription(sk,c.description,"card")}</p>
          <dl class="bp-metrics">
            ${icon.skillStats(c).map(({label,value})=>metric(label,value)).join("")}
            ${metric("暴击",`${num(c.stars)} <span class="bp-star">★</span>`)}
            ${metric("耗珠",pips(sk))}
          </dl>
          ${awakenings(c)}
          <div class="bp-actions">${cardActions(g.state,c)}</div>
          ${learned?`<div class="bp-learned" role="status">
            <span>新技能</span><strong>${icon.crest(sk.elements[0])}${html(sk.name)}</strong>
            <small>${learned==="equipped"?"已出战":"已收入卡册"}</small>
          </div>`:""}
        </div>
      </div>`;
  }
  function clearLearned(){
    if(!detail.dataset.learned)return;
    clearTimeout(learnTimer);
    delete detail.dataset.learned;
    detail.querySelector(".bp-learned")?.remove();
  }
  function inspect(i){
    if(!Rift.order.includes(i))return;
    clearLearned();
    card=i;
    toast.classList.remove("visible");
    detail.innerHTML=inspection(getGame());
    detail.showModal();
    detail.scrollTop=0;
  }
  function back(){
    dismiss();
    clearLearned();
    if(!detail.open)return;
    detail.close();
    detail.replaceChildren();
    toast.classList.remove("visible");
    if(dialog.open)body.querySelector(`[data-card="${card}"]`)?.focus({preventScroll:true});
  }
  function showEffect(g,index){
    const c=cardInfo(g,card);
    const a=index==null?c.passive:c.extras?.[index];
    if(!a)return;
    let state="";
    if(index==null){
      state=`<strong class="bp-active">首槽常驻被动 · ${g.state.deck.includes(card)?"出战中，已生效":"装入出战阵列后生效"}</strong>`;
    }else{
      if(a.active)state='<strong class="bp-active">已觉醒</strong>';
      else if(!c.known||c.level<a.level)state=`${lock} Lv.${num(a.level)} 开启`;
      else state=`<span>实战施放　${num(a.progress)} / ${num(a.required)}</span>
        <progress max="${num(a.required)}" value="${num(a.progress)}"></progress>`;
    }
    ask(`${crest(a.id)}${html(a.name)}`,`<p>${html(a.description).replaceAll("\n","<br>")}</p>${state?`<div class="bp-track">${state}</div>`:""}`);
  }
  function showUpgrade(g){
    const c=cardInfo(g,card),preview=g.upgradePreview(card);
    if(!preview)return;
    const next=c.level+1;
    const currentStats=icon.skillStats(preview.current,c.shock);
    const nextStats=icon.skillStats(preview.next,c.shock);
    const training=c.extras.filter(e=>e.level===next&&!e.active).map(e=>
      `<p class="bp-training">${crest(e.id)}开启修习 · ${html(e.name)}</p>`).join("");
    const growth=`<div class="bp-changes"><dl class="bp-growth">
      ${currentStats.map(({label,value},i)=>`<div><dt>${icon.attribute(label)}${label}</dt>
        <dd>${value}</dd><dd>${nextStats[i].value}</dd></div>`).join("")}
    </dl>${training}</div>`;
    const skill=Rift.skills[card];
    const levels=`<span class="bp-level-change">Lv.${c.level} <i>→</i> <b>Lv.${next}</b></span>`;
    ask(`${icon.crest(skill.elements[0])}${html(skill.name)}${levels}`,growth+costList(c.upgrade.costs),
      action("level-up",c.upgrade.ready?"确认升级":"材料不足",!c.upgrade.ready));
  }

  function stats(st){
    return `<dl class="bp-metrics bp-base">
      ${metric("血量",num(st.baseHp))}${metric("攻击力",num(st.baseAtk))}
      ${metric("击溃力",num(st.baseBreak))}${metric("魔力",num(st.baseMagic)+"%")}
    </dl>`;
  }
  function showStats(g){
    const st=g.stats(),arm=g.gearInfo(g.state.weapon);
    const magic=st.rows.find(row=>row.key==="magic");
    const groups=[
      ["进攻",[["暴击率",st.critRate],["暴击伤害",st.critMult],["超暴击率",st.sCritRate],
        ["超暴击伤害",st.sCritMult],["击溃伤害",st.breakMult],["弱点伤害",st.weakMult],
        ["击溃力强化",st.poiseBonus],["普攻产珠率",st.orbChance]]],
      ["魔力",[[st.startAtk||st.startHp||st.startMagic?"角色成长":"角色",magic.base],
        ...magic.flat.map(x=>[x.name===st.weapon.name?"武器":x.name,x.value])]],
      ["生存与行动",[["闪避率",st.evasion],["防御",st.defense],["格挡率",st.blockChance],
        ["格挡减免",st.blockAmount],["全抗性",st.resist],["生命回复",st.regen*2," / 2秒"],
        ["移动速度",st.moveSpeed," m/s"]]],
      [html(arm.name),[["射程",st.range*100," cm"],["攻击间隔",st.attackInterval*1000," ms"]]]
    ];
    const rows=(group,label)=>group.filter(([,n])=>Number.isFinite(n)).map(([title,n,unit])=>
      metric(title,unit?num(n)+unit:rate(n),label==="魔力"?"magic":title)).join("");
    ask("更多属性",`<div class="bp-expanded">${groups.map(([label,items])=>
      `<section><h4>${label}</h4><dl class="bp-stats">${rows(items,label)}</dl></section>`).join("")}
      ${ratings(arm)}</div>`);
  }
  const ratings=({stars})=>`<div class="bp-ratings">${Object.entries(starTypes).map(([key,label])=>
    `<span>${icon.attribute(label)}${label} <b>${num(stars[key][0])}</b><span class="bp-star">★</span></span>`).join("")}</div>`;
  function studio(g,forge=false){
    const portrait=Grande.roster.find(r=>r.id===profile).portrait;
    return `<section class="bp-studio" data-hero="${html(profile)}">
      ${forge?`<div class="bp-bench">${illustration(`./coast/assets/collection/${profile}-${weapon}.webp`)}</div>`:illustration(portrait)}
      ${forge?"":`<a class="bp-model" target="_blank" rel="noopener" href="${html(Grande.pageLink("atelier"))}&amp;gear=${weapon}">近览 ↗</a>`}
      <div class="bp-platform">
        ${forge?"":`<div class="bp-person">
          <h3>${html(name)}</h3>
          <button type="button" data-act="heroes" aria-controls="hero-view" aria-haspopup="dialog">切换角色</button>
        </div>`}
      </div>
    </section>`;
  }
  function equipment(g){
    const info=g.gearInfo(weapon);
    return `${studio(g)}
      <section class="bp-pane bp-gear" data-scroll="detail">
        ${section("角色属性",'<button data-act="stats" aria-haspopup="dialog">更多属性 〉</button>')}
        ${stats(g.stats())}
        <div class="bp-arm-info">
          <div class="bp-arm-name"><h3>${icon.weapon(weapon)}${html(info.name)}</h3></div>
          <p class="bp-sentence">${html(info.description)}</p>
          <dl class="bp-metrics bp-coefficients">
            ${metric("攻击系数",rate(info.attackRate))}${metric("击溃系数",rate(info.breakRate))}
            ${metric("魔力加成",(info.magic>0?"+":"")+num(info.magic)+"%")}
          </dl>
        </div>
      </section>`;
  }

  function options(info){
    const stars=Object.entries(starTypes).map(([id,label])=>{
      const [value,max]=info.stars[id];
      return {id,name:label,value,max,step:1,star:true};
    });
    return [...stars,...info.traits];
  }
  function smith(g){
    const info=g.gearInfo(weapon),choices=options(info);
    const current=choices.find(o=>o.id===modKey)||choices.find(o=>o.value<o.max)||choices[0];
    modKey=current.id;
    const item=o=>{
      const selected=o.id===modKey;
      const maxed=o.value>=o.max;
      const value=o.star?`<b class="bp-stars" aria-label="${num(o.value)} 星，最高 ${num(o.max)} 星">${
        o.max>0&&o.max<=6?"★".repeat(o.value)+`<i>${"★".repeat(o.max-o.value)}</i>`:num(o.value)+" ★"}</b>`:
        `<b>${num(o.value)}${html(o.unit)}</b>`;
      return `<button data-mod="${html(o.id)}" aria-pressed="${selected}" class="${o.star?"bp-star-row":"bp-trait"}">
        <span>${icon.attribute(o.star?o.name:traits[o.id])}${html(o.name)}</span>${value}
        ${maxed?'<small aria-label="已满">✓</small>':""}</button>`;
    };
    const {atForge}=info,stage=info.modify;
    const full=current.value>=current.max;
    const ready=atForge&&stage.ready&&!full;
    const label=!atForge?(g.inCombat?.()?"脱战后锻造":"需在营地锻造"):full?"已满级":!ready?"材料不足":"改造";
    const value=num(Math.min(current.value+current.step,current.max));
    const next=current.star?html(current.name)+" "+value+" ★":
      html(traits[current.id]||current.name)+" "+(current.id==="recovery"?"−":"+")+value+html(current.unit);
    const preview=`<p class="bp-next">${full?"当前":"改造后"} <b>${next}</b></p>`;
    return `${studio(g,true)}
      <section class="bp-pane bp-smith" data-scroll="detail">
        <div class="bp-arm-name"><h3>${html(info.name)}</h3></div>
        <p class="bp-sentence">${html(info.description)}</p>
        <div class="bp-gains">
          <div class="bp-star-list">${choices.filter(o=>o.star).map(item).join("")}</div>
          ${info.traits.length?section("专属词条")+`<div class="bp-traits">${info.traits.map(item).join("")}</div>`:""}
        </div>
        <div class="bp-smith-foot">
          ${preview}${full?"":costList(stage.costs)}
          ${action("modify",label,!ready)}
        </div>
      </section>`;
  }

  function focusKey(el){
    const keys=["act","deckSlot","card","quick","mod","extra"];
    const key=el&&keys.find(k=>el.dataset[k]!=null);
    return key&&[key,el.dataset[key]];
  }
  function render(reset=false,learned){
    clearLearned();
    const g=getGame(),s=g.state;
    const focus=!reset&&focusKey(document.activeElement?.closest("button"));
    const scroll=new Map();
    if(!reset){
      for(const el of [body,...body.querySelectorAll("[data-scroll]")]){
        scroll.set(el.dataset.scroll,[el.scrollLeft,el.scrollTop]);
      }
    }
    for(const b of tabs)b.setAttribute("aria-pressed",b.dataset.buildTab===tab);
    editButton.hidden=tab!=="deck";
    editButton.setAttribute("aria-pressed",String(editing));
    editButton.textContent=editing?"完成编辑":"编辑卡组";
    dialog.querySelector("#build-title").textContent=({gear:"角色",deck:"技能卡册",forge:"锻造台"})[tab];
    dialog.querySelector("#build-tier").textContent=tab==="gear"?"阶位 "+s.worldTier:name;
    body.dataset.page=tab;
    body.innerHTML=tab==="gear"?equipment(g):tab==="forge"?smith(g):cards(g);
    for(const el of [body,...body.querySelectorAll("[data-scroll]")]){
      const [left,top]=scroll.get(el.dataset.scroll)||[0,0];
      if(el.scrollLeft!==left)el.scrollLeft=left;
      if(el.scrollTop!==top)el.scrollTop=top;
    }
    if(detail.open){
      detail.innerHTML=inspection(g,learned);
      if(learned){
        detail.dataset.learned=learned;
        detail.scrollTop=0;
        learnTimer=setTimeout(clearLearned,2600);
      }
    }
    if(focus){
      const scope=detail.open?detail:body;
      let btn=[...scope.querySelectorAll("button")].find(b=>b.dataset[focus[0]]===focus[1]);
      if(!btn&&focus[0]==="quick")btn=scope.querySelector(`[data-card="${focus[1]}"]`);
      if(btn&&!btn.disabled)btn.focus({preventScroll:true});
      else if(detail.open)detail.querySelector("[data-act=back]").focus({preventScroll:true});
    }
  }
  // Start the detail and upgrade art as the book opens. These images are
  // not part of the initial field download.
  let bookArtRequested=false;
  function visit(page,at=0,picked){
    const g=getGame(),s=g.state;
    editing=false;resetSelection();
    profile=Grande.hero;name=Grande.title;weapon=Grande.primary;
    tab=page==="cards"?"deck":page;
    if(tab==="deck"&&!bookArtRequested&&window.Image){
      bookArtRequested=true;
      for(const name of ["crests","scroll","core"]){
        const art=new window.Image();
        art.fetchPriority="low";
        art.src="./coast/assets/collection/"+name+".webp";
      }
    }
    modKey=null;
    slot=Math.max(0,Math.min(at,s.deck.length,s.slots-1));
    card=Rift.order.includes(picked)?picked:s.deck[slot]??s.deck[0]??Rift.starter;
    if(Rift.order.includes(picked)&&s.deck.includes(card))slot=s.deck.indexOf(card);
    render(true);
  }
  function open(page="gear",at=0,picked){
    if(!dialog.open)show();
    back();
    visit(page,at,picked);
    if(!dialog.open){
      dialog.showModal();
      dialog.focus({preventScroll:true});
    }
    if(tab==="deck"&&Rift.order.includes(picked)){
      body.querySelector(`[data-card="${picked}"]`)?.scrollIntoView({block:"nearest"});
      inspect(picked);
    }
  }
  function feedback(text){
    render();
    const mark=detail.open?detail.querySelector(".bp-plate"):
      body.querySelector(tab==="deck"?".bp-card[aria-pressed=true]":tab==="forge"?".bp-bench":".bp-arm-name");
    mark?.classList.add("bp-shine");
    if(text)tell(text);
  }
  // Native dialog cancellation also covers the platform's back gesture.
  detail.addEventListener("cancel",e=>{e.preventDefault();back();});
  prompt.addEventListener("cancel",e=>{e.preventDefault();dismiss();});
  dialog.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&detail.querySelector(".skill-note:popover-open")){
      event.stopPropagation();
      return;
    }
    if(editing&&event.key==="Escape"){
      event.preventDefault();event.stopPropagation();
      if(selectedSlot==null&&replacement==null)editing=false;
      resetSelection();render();return;
    }
    if(!prompt.open&&!detail.open)return;
    if(event.key==="F3"){dismiss();return;}
    if(event.key==="Escape"){
      event.preventDefault();
      if(!event.repeat){if(prompt.open)dismiss();else back();}
    }
    event.stopPropagation();
  });
  dialog.addEventListener("click",e=>{
    if(e.target===prompt||e.target===detail||e.target===dialog){
      const r=e.target.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom){
        if(prompt.open)dismiss();else if(detail.open)back();else dialog.close();
      }
      return;
    }
    const b=e.target.closest("button");
    if(!b||b.disabled)return;
    if(b.dataset.term)return;
    const q=b.dataset,g=getGame(),s=g.state;
    if(q.act==="dismiss"){dismiss();return;}
    if(q.act==="level-up"){
      dismiss();
      if(g.upgradeCard(card))feedback(`${Rift.skills[card].name} · Lv.${cardInfo(g,card).level}`);
      else render();
      return;
    }
    if(prompt.open)return;
    if(q.act==="back"){back();return;}
    if(q.act==="close"){dialog.close();return;}
    if(q.buildTab){
      const next=q.buildTab;
      if(tab===next)return;
      tab=next;modKey=null;editing=false;resetSelection();
      toast.classList.remove("visible");
      render(true);
      return;
    }
    if(q.act==="edit-deck"&&tab==="deck"){
      editing=!editing;resetSelection();
      slot=Math.min(slot,s.deck.length,s.slots-1);
      toast.classList.remove("visible");
      render();return;
    }
    if(editing&&(q.deckSlot!=null||q.card!=null)){
      toast.classList.remove("visible");
      if(q.deckSlot!=null)editSlot(g,+q.deckSlot);
      else editCard(g,+q.card);
      card=s.deck[slot]??s.deck[0]??Rift.starter;
      render();return;
    }
    if(q.quick!=null){
      const i=+q.quick;
      if(cardInfo(g,i).known&&fitAction(s,i,false)&&g.equip(i,slot)){
        card=i;
        toast.classList.remove("visible");
        feedback();
      }
      return;
    }
    if(q.mod!=null||q.deckSlot!=null||q.card!=null)toast.classList.remove("visible");
    if(q.mod!=null)modKey=q.mod;
    if(q.deckSlot!=null){
      const n=+q.deckSlot;
      if(n>=s.slots){tell(`习得 ${n+1} 张术式后开启`);return;}
      slot=Math.min(n,s.deck.length);
      if(s.deck[slot]!=null){
        render();
        inspect(s.deck[slot]);
        return;
      }
    }
    if(q.card!=null){inspect(+q.card);return;}
    if(q.extra!=null){showEffect(g,+q.extra);return;}
    switch(q.act){
      case "passive":showEffect(g);return;
      case "heroes":chooseHero();return;
      case "stats":showStats(g);return;
      case "upgrade":showUpgrade(g);return;
      case "resonate":
        if(g.resonate(card)){
          const equipped=s.deck.includes(card);
          if(equipped)slot=s.deck.indexOf(card);
          render(false,equipped?"equipped":"stored");
          onLearn?.(card);
          return;
        }
        break;
      case "modify":
        if(g.modifyWeapon(weapon,modKey)){feedback("改造完成");return;}
        break;
      case "fit":
        if(s.deck[slot]===card){
          if(!g.unequip(slot))return;
          slot=Math.min(s.deck.length,s.slots-1);
        }else if(!g.equip(card,slot))return;
        back();feedback();return;
    }
    render();
  });
  dialog.addEventListener("close",()=>{
    if(dialog.open)return;
    back();
    toast.classList.remove("visible");
    clearTimeout(toastTimer);
    close();
  });
  return {selection:()=>tab==="deck"?card:weapon,refresh(){
    if(dialog.open){dismiss();render();}
  },open,openCard:i=>open("deck",getGame().state.deck.length,i)};
}
