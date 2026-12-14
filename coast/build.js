"use strict";

function createBuildPanel({dialog,getGame,show,close,edit,orbPips}){
  const by=id=>dialog.querySelector("#"+id),body=by("build-body");
  const num=(v,d=3)=>String(Number(v.toFixed(d)));
  const pct=v=>num(v*100)+"%";
  const format=(v,u,d)=>u==="%"?pct(v):num(v,d)+(u==="×"?u:u?" "+u:"");
  const target=id=>Coast.sites.find(s=>s.id===id);
  const gate=n=>target(Coast.gates[n-1])?.name;
  const source=a=>Coast.byId.get(a.home).name+" · "+a.name;
  const dots=sk=>`<span class="load-dots">${orbPips(sk.cost)}</span>`;
  const icon=TideMarks.portrait;
  let tab,weapon,slot,card,locked;
  function row(r){
    const expr=format(r.value,r.unit);
    return `<details data-stat="${r.key}" class="stat-line"><summary>
      <span>${r.label}</span><b>${r.lock?"待解锁":expr}</b></summary></details>`;
  }
  function breakdown(r){
    const unit=v=>format(v,r.unit,5);
    const total=a=>a.reduce((n,f)=>n+f.value,0);
    const part=(name,value)=>`<div><span>${name}</span><b>${value}</b></div>`;
    const rows=(a,fmt)=>a.map(o=>{
      const per=o.per==null?"":" · 每枚 "+(a===r.add?pct(o.per):unit(o.per));
      return part(o.name+per,fmt(o.value));
    }).join("");
    const amount=total(r.flat),inc=total(r.add),factor=r.more.reduce((n,x)=>n*x.value,1);
    const line=`(${unit(r.base)} + ${unit(amount)}) × (1 + ${pct(inc)}) × ${num(factor,6)}`;
    return `<div class="stat-math">
      ${part(r.key.startsWith("bonus_")?"初始加成":"基础值",unit(r.base))}
      ${rows(r.flat,v=>"＋"+unit(v))}${rows(r.add,v=>"＋"+pct(v))}
      ${rows(r.more,v=>"×"+num(v,6))}
      <p>${line} = ${unit(r.raw)}</p>
      ${r.note?`<small>${r.note}</small>`:""}
      ${r.lock?`<small>击败${gate(r.lock-1)}后生效</small>`:r.raw!==r.value?`<small>受${r.raw>r.value?"上限":"下限"}约束</small>`:""}
      ${part("当前面板",unit(r.value))}</div>`;
  }
  function groups(st){
    return [...new Set(st.rows.map(r=>r.group))].map(g=>`<section class="stat-group"><h3>${g}</h3>${
      st.rows.filter(r=>r.group===g).map(row).join("")}</section>`).join("");
  }
  function damageDetails(g,hit,action){
    const tags=hit.tags.map(t=>Rift.tagNames[t]).join(" · ");
    const gains=hit.matches.map(m=>[m.name,m.flat?"+"+num(m.flat)+"点":"",m.add?"+"+pct(m.add):"",m.factor!==1?"×"+num(m.factor):""].filter(Boolean).join(" ")).join("　");
    const base=hit.base>0?hit.base+hit.flat:0;
    const factor=hit.more*hit.outgoing===1?"":" × "+num(hit.more*hit.outgoing);
    return `<details class="damage-detail"><summary>伤害标签　${tags}</summary>
      <p>${gains||"暂无额外增伤"}</p>
      <p>${num(base)} × ${num(hit.mult)} × (1 + ${pct(hit.percent)})${factor} → <b>${hit.damage}</b></p>
      <small>单次 · ${action.ignoreDefense?"无视防御":"未击溃"} ${g.preview(action,{defense:g.stats().enemyDefense}).damage}　击溃后 ×${num(g.stats().breakMult)} → ${g.preview(action,{broken:true}).damage}</small>
    </details>`;
  }
  function equipment(g){
    const s=g.state,st=g.stats(),w=g.weapons[weapon],owned=g.ownsWeapon(weapon),equipped=weapon===s.weapon;
    const from=Coast.sites.find(site=>site.weapon===weapon);
    const hit=g.preview(w),period=Math.max(CoastBalance.live.formula.minInterval,st.rows.find(r=>r.key==="attackInterval").base*w.tempo/st.atkRate);
    const choices=Object.entries(g.weapons).map(([id,a])=>`<button class="arm-choice" data-arm-id="${id}" aria-pressed="${id===weapon}">
        <img src="./art/tide-v07/${id}.png" alt="" draggable="false"><span>${a.name}</span>
        <small>${s.weapon===id?"已装备":g.ownsWeapon(id)?"可装备":Coast.sites.find(r=>r.weapon===id).name+"掉落"}</small></button>`).join("");
    return `<section class="gear-block"><h3>武器 <small>${Object.keys(g.weapons).filter(g.ownsWeapon).length} / 3</small></h3>
      <div class="gear-list">${choices}</div>
      <div class="gear-info">
        <div class="build-lead"><strong>${w.name}</strong><span>${Rift.types[w.type]} · 攻击力 ${num(st.baseAtk*w.mult)}</span></div>
        <div class="build-metrics">${metric("单次伤害",hit.damage)}${metric("射程",w.range+" m")}${metric("攻击间隔",num(period)+" s")}${metric("击溃力",num(hit.bp))}</div>
        <p>${({blade:"快斩 · 优先削减红槽",spear:"重击 · 最多命中 "+w.pierceCount+" 个目标",wand:"引星 · 远程追踪光弹"})[weapon]}　·　魔力 ${pct(Math.max(-.99,st.magic-st.weapon.skillMult+w.skillMult))}</p>
        <p>黄槽削减 ${num(hit.poise)}　红槽削减 ${num(g.preview(w,{red:Infinity}).poise)}　产珠 ${pct(st.orbChance)}</p>
        ${damageDetails(g,hit,w)}
        ${owned?`<button class="apply-gear" data-act="equip" ${equipped?"disabled":""}>${equipped?"当前装备":"装备"+w.name}</button>`:`<p class="locked-src">击败${source(from)}解锁</p>`}
      </div></section>
      <div class="stat-column"><h3 class="stat-head">角色属性 <small>点按一项查看来源</small></h3>${groups(st)}</div>`;
  }
  function metric(label,value){return `<div><small>${label}</small><b>${value}</b></div>`;}
  const lock='<svg class="rune-lock" viewBox="0 0 20 22" aria-hidden="true"><path d="M5.5 10V7a4.5 4.5 0 0 1 9 0v3M3 10h14v10H3zM10 14v2"/></svg>';
  function cardDetails(g){
    const s=g.state,sk=Rift.skills[card],learned=s.unlockedSkills[card];
    const {hit,pulse,total,poise,n}=Rift.summary(g.stats(),sk);
    const origin=Coast.sites.find(q=>q.unlockSkill===card);
    const used=s.deck.indexOf(card),active=used===slot,guard=sk.type==="guard";
    const blank=slot===s.deck.length;
    const caption=active?"卸下技能":used>=0?"与第 "+(slot+1)+" 槽交换":"装入第 "+(slot+1)+" 槽";
    const disabled=active?s.deck.length<=1:blank&&used>=0;
    const geometry=sk.shape==="self"?"自身":sk.shape==="line"?"直线":sk.shape==="fan"?"扇形":"落点";
    const reach=geometry+(sk.range?" · "+sk.range+" 米":"");
    const note=locked!=null?"击败"+gate(locked)+"开启第 "+(locked+1)+" 槽":!learned?
      origin?"击败"+source(origin)+"习得":"初始术式 · 试跑未启用":
      disabled?active?"已装备 · 第 1 槽":"已在第 "+(used+1)+" 槽":"";
    const count=sk.burnPower!=null?`首击 ${hit.damage} ＋ 灼烧 ${pulse.damage} × ${n-1}`:
      n>1?`每次 ${hit.damage} × ${n} 次`:"";
    return `<section class="card-inspect" style="--tone:${sk.tint}">
      <div class="folio-paint">${icon(card)}
        <div class="folio-caption"><div><small>${sk.ignoreDefense?"无视防御":sk.role}　·　${reach}</small><strong>${sk.name}</strong></div>${dots(sk)}</div>
      </div>
      <div class="folio-data">
        <div class="build-metrics">${metric("攻击力",num(sk.baseDamage))}${metric("击溃力",num(sk.breakPower,3))}${guard?
          metric("护盾值",hit.shield)+metric("持续",sk.duration+" s"):
          metric(n>1?"全中伤害":"面板伤害",total)+metric("每珠伤害",num(total/sk.cost.length,1))}
        </div>
        ${count?`<p class="hit-sum">${count} ＝ ${total}</p>`:""}
        <p>${sk.desc}</p>
        ${sk.breakPower?`<p class="red-hint">全中染红 ${num(poise,2)} 韧性，${sk.heat} 秒内用普攻打掉红段。</p>`:""}
        ${sk.baseDamage?damageDetails(g,hit,sk):""}
        ${note?`<div class="folio-note">${!learned||locked!=null?lock:"✧"} ${note}</div>`:
          `<button class="apply-gear" data-act="fit">${caption}</button>`}
      </div>
    </section>`;
  }
  function cards(g){
    const s=g.state;
    const slots=Array.from({length:4},(_,j)=>{
      const i=s.deck[j],open=j<s.slots;
      return `<button data-deck-slot="${j}" class="fight-slot" aria-label="第 ${j+1} 槽 ${open?Rift.skills[i]?.name||"空位":"未开启"}" aria-pressed="${(locked??slot)===j}">
        <b>${["Ⅰ","Ⅱ","Ⅲ","Ⅳ"][j]}</b>${!open?lock:i==null?'<span>＋</span>':icon(i)}
        <span>${!open?"未开启":i==null?"装入":Rift.skills[i].name}</span></button>`;
    }).join("");
    const collection=Rift.skills.map((sk,i)=>{
      const pos=s.deck.indexOf(i),known=s.unlockedSkills[i];
      return `<button class="catalog-entry" data-card="${i}" aria-pressed="${i===card}" data-known="${!!known}" aria-label="${sk.name} · ${pos>=0?"上阵 "+(pos+1):known?"已习得":"未习得"}">
        ${icon(i)}${pos>=0?`<b>${["Ⅰ","Ⅱ","Ⅲ","Ⅳ"][pos]}</b>`:known?"":lock}
        <span class="folio-title">${sk.name}</span>${dots(sk)}
      </button>`;
    }).join("");
    const mark=TideMarks.crest;
    return `<section class="folio-shelf"><h3>出战阵列 <small>选择要替换的槽位　${s.deck.length} / ${s.slots}</small></h3>
      <div class="fight-row">${slots}</div>
      <h3>术式图鉴 <small>已习得　${s.unlockedSkills.filter(Boolean).length} / 8</small></h3>
      <div class="folio-grid">${collection}</div></section>
      ${cardDetails(g)}
      <aside class="folio-key"><span>${mark("fire")}<strong>⇄</strong>${mark("ice")} 冰火互克</span>
        <span><b class="adv-up">↑</b> 克制　<b class="adv-down">↓</b> 同属性抵抗</span>
        <span>${mark("none")} 无属性</span></aside>`;
  }
  function render(reset=false){
    const g=getGame(),s=g.state;
    const scroll=reset?0:body.scrollTop;
    for(const b of dialog.querySelectorAll("[data-build-tab]"))b.setAttribute("aria-pressed",b.dataset.buildTab===tab);
    by("build-tier").textContent=Coast.district(s.player.x,s.player.z).name+"　阶位 "+s.worldTier;
    body.dataset.page=tab;
    body.innerHTML=tab==="gear"?equipment(g):cards(g);
    body.scrollTop=scroll;
  }
  body.addEventListener("toggle",e=>{
    if(!e.target.open||!e.target.dataset.stat)return;
    const el=e.target,r=getGame().stats().rows.find(r=>r.key===el.dataset.stat);
    if(el.children.length===1)el.insertAdjacentHTML("beforeend",breakdown(r));
    if(el.getBoundingClientRect().bottom>body.getBoundingClientRect().bottom)el.scrollIntoView({block:"nearest"});
  },true);
  dialog.addEventListener("click",e=>{
    if(e.target===dialog){
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
      return;
    }
    const b=e.target.closest("button");
    if(!b)return;
    const q=b.dataset,g=getGame(),s=g.state;
    if(q.act==="close"){dialog.close();return;}
    if(q.act==="edit"){edit(tab==="gear"?weapon:card);return;}
    if(q.buildTab){if(tab===q.buildTab)return;tab=q.buildTab;render(true);return;}
    if(q.armId)weapon=q.armId;
    if(q.act==="equip")g.switchWeapon(weapon);
    if(q.deckSlot!=null){
      const j=Number(q.deckSlot);
      locked=j>=s.slots?j:null;
      if(locked===null){slot=Math.min(j,s.deck.length);card=s.deck[slot]??card;}
    }
    if(q.card!=null){card=+q.card;locked=null;}
    if(q.act==="fit"){
      if(s.deck[slot]===card)g.unequip(slot);
      else g.equip(card,slot);
      slot=Math.min(slot,s.deck.length,s.slots-1);
    }
    render();
    if(q.card!=null||q.deckSlot!=null)body.querySelector(".card-inspect").scrollIntoView({block:"nearest"});
  });
  dialog.addEventListener("close",close);
  return {selection:()=>tab==="gear"?weapon:card,refresh(){if(dialog.open)render();},open(page="gear",at=0){
    if(dialog.open)return;
    show();
    const s=getGame().state;
    tab=page;weapon=s.weapon;locked=at>=s.slots?at:null;
    slot=locked===null?Math.min(at,s.deck.length):0;card=s.deck[slot]??s.deck[0]??0;
    render(true);dialog.showModal();body.scrollTop=0;
  }};
}
