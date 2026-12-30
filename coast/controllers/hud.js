"use strict";

// Keep the area rule and each temporary effect independent. The sheet still
// applies its bonuses inside a building, but hunt.js skips the outdoor draw.
function coastFieldEffects(game){
  const s=game.state,p=s.player,stats=game.stats(),rows=[];
  const bonus=(key,kind,source)=>Math.round(100*stats.rows.find(r=>r.key===key)[kind].find(r=>r.name===source).value)+"%";
  const add=(id,name,value,hint,seconds=0)=>rows.push({id,name,value,hint,seconds:Math.ceil(seconds)});
  const event=s.activeEvent;
  if(event?.kind==="trial"&&event.endsAt>s.time){
    const count=event.mobs.filter(m=>!m.dead).length;
    add("trial","古战试炼","剩余 "+count+" 只","在古碑 34 米内限时清剿全部敌人。离开范围或倒下会中止试炼。",event.endsAt-s.time);
  }
  if(stats.law==="surge"||stats.law==="clear"){
    const magic=bonus("magic","flat","魔素涌流"),speed=bonus("atkRate","add","魔素涌流");
    const place=s.reach?.isolated?"学院内不自动补珠。":s.dwelling?.inside?"屋内不自动补珠。":"在高地、导魔灯旁或已点亮的净雾塔附近生效。";
    add(stats.law,"魔素涌流","魔力 +"+magic+"　攻速 +"+speed,
      place+"野外交战或 14 米内有敌人时，每 1.8 秒补 1 颗元素珠。");
  }else if(stats.law==="mist"){
    add("mist","紫雾","魔力 +"+bonus("magic","flat","紫雾亲和"),
      "在博洛伦的紫雾中生效。登上高地，或靠近导魔灯、已点亮的净雾塔，可转为魔素涌流。");
  }else if(stats.law==="wet"){
    add("wet","潮湿","冰、暗伤害 +20%","北埃比斯度全域生效。冰、暗技能的击溃力也提高 20%，普攻击溃力不变。");
  }
  if(s.frenzyUntil>s.time){
    add("frenzy","元素狂热","移速 +"+bonus("moveSpeed","add","元素狂热"),
      "激活共鸣方碑后，普攻成功产珠时额外抽 1 颗。",s.frenzyUntil-s.time);
  }
  if(p.domain?.until>s.time){
    add("domain","折射诡弹","普攻转为暗属性诡弹","站在深渊领域内生效。每次折射伤害 +15%，最多 +30%。",p.domain.until-s.time);
  }
  if(game.catalogue.campaign.ric&&p.hasteTime>0){
    const ward=p.barrierTime>0?"，障壁减伤 "+game.catalogue.balance.live.formula.barrierReduction+"%":"";
    add("haste","领域投影·正","佩剑攻速 +"+p.haste+"%","正向领域期间佩剑普攻附带光属性"+ward+"。",p.hasteTime);
  }
  if(game.catalogue.campaign.ric&&p.chaosTime>0&&(p.chaosAtkReady||p.chaosGuardReady)){
    const parts=[p.chaosAtkReady?"下次伤害 +45%":"",p.chaosGuardReady?"受击减免 40%":""].filter(Boolean).join(" · ");
    add("chaos","混沌",parts,"正负领域翻转触发的平衡态增益。",p.chaosTime);
  }
  if(game.catalogue.campaign.hero==="knibbs"&&p.intuitionTime>0){
    add("intuition","直感戒备","攻速 +20% · 瞬发反击","受击或翻滚闪避时自动朝最近敌人鸣枪反击并挂弱者标记。",p.intuitionTime);
  }
  if(game.catalogue.campaign.haart&&p.mindAmpTime>0&&p.mindAmpStacks>0){
    add("mindAmp","心智增幅","魔力 +"+(p.mindAmpStacks*8)+"%（"+p.mindAmpStacks+"层）","从连线目标汲取的精神增幅。",p.mindAmpTime);
  }
  if(s.tide)add("tide","逆流","浪头向北推人","水幕裂口涌起逆流时，翻滚、靠近礁石或站上栈桥可避开。");
  return rows;
}

// Render the active run only. Keep skill buttons and orb sockets mounted
// during ordinary deck changes so pointer captures and animations survive.
function createCoastHUD({current,detail,sound}){
  const by=id=>document.getElementById(id);
  const stage=by("app");
  let msgUntil=0,bannerUntil=0;
  const rollButton=by("roll"),basicButton=by("basic");
  const orbInfo=by("orb-info"),rack=by("beads"),bar=by("skillbar");
  const badge=by("field-law"),effects=by("field-effects"),quest=by("quest");
  let activeEffects=[],effectNames="";
  function closeEffects(){
    if(effects.hidden)return;
    effects.hidden=true;
    badge.setAttribute("aria-expanded","false");
    badge.removeAttribute("aria-describedby");
    effects.replaceChildren();
  }
  function paintEffects(){
    activeEffects.forEach(({id,name,value,hint,seconds},i)=>{
      let row=effects.children[i];
      if(!row){
        row=document.createElement("div");
        row.replaceChildren(...["strong","em","small","p"].map(tag=>document.createElement(tag)));
        effects.append(row);
      }
      if(row.dataset.law!==id)row.dataset.law=id;
      [name,value,seconds?seconds+" 秒":"",hint].forEach((text,j)=>{
        if(row.children[j].textContent!==text)row.children[j].textContent=text;
      });
    });
  }
  function updateEffects(game,speaking){
    const s=game.state,next=coastFieldEffects(game);
    if(!effects.hidden&&(speaking||quest.hidden||!s.running||s.aim||s.travel||document.body.classList.contains("court-focus")||
      activeEffects.some(old=>!next.some(row=>row.id===old.id))))closeEffects();
    activeEffects=next;
    const first=next[0];
    if(!first){
      if(!badge.hidden){badge.hidden=true;badge.textContent="";}
      return;
    }
    const name=({trial:"试炼",frenzy:"狂热",domain:"诡弹",haste:"正域",chaos:"混沌",intuition:"直感",mindAmp:"增幅"})[first.id]||first.name;
    const text=name+(first.seconds?" "+String(first.seconds).padStart(2,"0")+"s":"")+(next.length>1?" +"+(next.length-1):"");
    if(badge.textContent!==text)badge.textContent=text;
    const names=next.map(row=>row.name).join("、");
    if(effectNames!==names||badge.hidden||badge.dataset.law!==first.id){
      effectNames=names;
      badge.hidden=false;badge.dataset.law=first.id;
      badge.setAttribute("aria-label","状态效果，"+names);
    }
    if(!effects.hidden)paintEffects();
  }
  badge.onclick=e=>{
    // A pointer tap must leave Space available for rolling. Keyboard users
    // keep focus and the button's native Space / Enter activation.
    if(e.detail&&document.activeElement===badge)badge.blur();
    if(!effects.hidden){closeEffects();return;}
    if(!activeEffects.length)return;
    toggleOrbInfo(false);
    paintEffects();
    effects.hidden=false;effects.scrollTop=0;
    badge.setAttribute("aria-expanded","true");
    badge.setAttribute("aria-describedby","field-effects");
  };
  badge.addEventListener("keydown",e=>{
    if(e.key===" "||e.key==="Enter"){
      e.stopPropagation();
      if(e.repeat)e.preventDefault();
    }
  });
  function dismissOutside(e){
    if(!effects.hidden&&!badge.contains(e.target)&&!effects.contains(e.target))closeEffects();
  }
  document.addEventListener("focusin",dismissOutside);
  document.addEventListener("visibilitychange",closeEffects);
  document.addEventListener("keydown",e=>{
    if(effects.hidden)return;
    if(e.key==="Escape"){
      e.preventDefault();e.stopPropagation();
      if(effects.contains(e.target))badge.focus({preventScroll:true});
      closeEffects();
    }else if(e.target===effects&&["ArrowDown","ArrowUp"].includes(e.key)){
      e.stopPropagation();
    }else if(!["Tab","Shift","Control","Alt","Meta","PageUp","PageDown","Home","End"].includes(e.key)){
      closeEffects();
    }
  });
  const sourceNames={break:"旧版击溃",refund:"虹珠回响",collapse:"深渊收束",altar:"激活祭坛",frenzy:"旧版元素狂热",adventure:"城邦奇遇",gm:"GM 发放"};
  const orbPips = list => list.map(k => `<i class="pip ${k}"></i>`).join("");
  let lastInventory="",orbSerial=-1,weaponArt="";
  let shownZone;
  function updateRegion(){
    const game=current(),id=game.zone();
    if(id===shownZone)return;
    closeEffects();
    shownZone=id;
    const {campaign,world}=game.catalogue;
    const local=globalThis.GrandeWorld?GrandeWorld.get(id):campaign.region;
    const name=id==="guild"?"联合工会":world.byId.get(id).name;
    document.title=game.gm?"GM 调试台 · 格朗德":campaign.title+" · "+name+" | 格朗德";
    by("bestiary-link").href=campaign.pageLink("bestiary",game.hero,local||null)+"&detail="+detail;
    by("spell-link").href=campaign.pageLink("vfx");
  }

  // Use simulation time so leaving the tab or a slow frame cannot skip
  // the collapse. Cover the camera jump, then fade back in at camp.
  let fallen=false;
  function updateDefeat(){
    const s=current().state;
    const next=s.fallenAt!=null||s.recoverUntil!=null;
    const changed=fallen!==next;
    if(changed){
      fallen=next;
      if(fallen)closeEffects();
      stage.inert=fallen;
    }
    stage.classList.toggle("fallen",s.fallenAt!=null);
    if(s.fallenAt!=null){
      const u=Math.min(1,Math.max(0,1-(s.respawnAt-s.time-.07)/.47));
      stage.style.setProperty("--return-fade",String(u*u*(3-2*u)));
    }else if(s.recoverUntil!=null||changed)stage.style.removeProperty("--return-fade");
    return changed;
  }

  function updateActions(){
    const game=current(),s=game.state,p=s.player;
    const stats=game.stats(),id=stats.weapon.trick?"wand":s.weapon;
    const key=game.hero+"-"+id;
    if(key!==weaponArt){
      weaponArt=key;
      basicButton.innerHTML=TideMarks.weapon(id);
      basicButton.title="普攻 · "+stats.weapon.name+" (J)";
    }
    basicButton.setAttribute("aria-disabled",String(!game.canBasic()));
    basicButton.style.setProperty("--recovery",Math.min(1,p.shotCd/(p.swing?.period||stats.attackInterval||1))*360+"deg");
    const cd=Math.max(0,p.rollCd);
    const locked=cd>0||!!p.roll||p.stunUntil>s.time||!!s.travel||!!s.aim;
    rollButton.setAttribute("aria-disabled",String(locked));
    rollButton.firstElementChild.textContent=cd>0?Math.ceil(cd):"";
    rollButton.style.setProperty("--cooldown",(360*cd/(stats.rollCooldown||1))+"deg");
  }

  function paintSkill(button){
    const {rift}=current().catalogue;
    const i=+button.dataset.skill,sk=rift.skills[i];
    // The rim represents the attack element. Pips always represent its cost.
    button.style.setProperty("--skill-color",rift.colors[sk.elements[0]]||sk.tint);
    button.innerHTML=`${TideMarks.portrait(i)}
      <span class="sk-cost" data-cost="${sk.cost.length}">${orbPips(sk.cost)}</span>`;
  }
  function mountCards(){
    bar.replaceChildren(...current().catalogue.rift.order.map(i=>{
      const btn=document.createElement("button");
      btn.className="skill";btn.hidden=true;btn.dataset.skill=i;
      paintSkill(btn);
      return btn;
    }));
    lastInventory=null;orbSerial=-1;
    renderDeck();updateActions();
  }
  function repaintCards(){
    bar.querySelectorAll("[data-skill]").forEach(paintSkill);
    lastInventory=null;weaponArt="";
    renderDeck();updateActions();
  }

  rack.addEventListener("animationend",e=>{
    if(e.animationName==="feed")e.target.classList.remove("arrival");
  });
  function toggleOrbInfo(open){
    orbInfo.hidden=!open;
    rack.setAttribute("aria-expanded",String(open));
    if(open)renderOrbOdds();
  }
  let oddsKey;
  function renderOrbOdds(){
    const odds=current().orbOdds();
    const key=odds.map(({color,chance})=>color+Math.round(chance*100)).join("/");
    if(key===oddsKey)return;
    oddsKey=key;
    by("orb-odds").innerHTML=odds.length?"各色占比"+odds.map(({color,chance})=>
      `<b>${TideMarks.crest(color)}${Math.round(chance*100)}%</b>`).join(""):"当前没有产珠颜色";
  }
  rack.onclick=()=>toggleOrbInfo(orbInfo.hidden);
  document.addEventListener("pointerdown",e=>{
    dismissOutside(e);
    if(!orbInfo.hidden&&!rack.contains(e.target))toggleOrbInfo(false);
  });
  function renderDeck(){
    const game=current(),s=game.state,p=s.player;
    const inventory=[s.orbSerial,s.orbs.join(","),s.deck.join(","),s.orbCapacity,s.slots,game.gm?.flags.freeCast,
      !!s.travel,s.recoverUntil!=null,s.fallenAt!=null,p.stunUntil>s.time,p.silenceUntil>s.time].join("|");
    if(lastInventory===inventory)return;
    lastInventory=inventory;
    const {rift}=game.catalogue,stock=game.counts();
    by("play-hud").dataset.slots=s.slots;
    by("play-hud").style.setProperty("--cap",String(s.orbCapacity));
    bar.dataset.loadout=s.deck.join(",");
    const beads=rack,slots=game.orbSlots(),ordered=slots.map(i=>s.orbs[i]);
    const gained=orbSerial>=0&&s.orbSerial>orbSerial;
    // Keep existing sockets and their composited surfaces when a bead lands.
    if(beads.childElementCount!==s.orbCapacity)beads.innerHTML=orbPips(Array(s.orbCapacity).fill("empty"));
    for(let i=0;i<s.orbCapacity;i++){
      const pip=beads.children[i],color=ordered[i]||"empty";
      if(!pip.classList.contains(color))pip.className="pip "+color;
      if(i>=slots.length&&pip.hasAttribute("data-queue"))delete pip.dataset.queue;
    }
    const wild=ordered.includes("prism");
    beads.title=wild?"查看产珠概率和虹珠来源":"查看产珠概率";
    beads.setAttribute("aria-label",ordered.map(e=>e==="prism"?"虹":rift.elements[e]).join(" ")+" "+slots.length+"/"+s.orbCapacity+" · "+beads.title);
    const sources=new Map();
    for(const id of s.prismSources){
      const name=Object.hasOwn(sourceNames,id)?sourceNames[id]:"旧存档 · 来源未记录";
      sources.set(name,(sources.get(name)||0)+1);
    }
    orbInfo.querySelector("strong").innerHTML=wild?TideMarks.crest("prism")+"虹珠 · 可代替任意一颗元素珠":"元素珠";
    orbInfo.querySelector("p").textContent=[...sources].map(([name,n])=>name+" × "+n).join("　");
    slots.forEach((queueIndex,position)=>{
      const pip=beads.children[position];
      pip.dataset.queue=queueIndex;
      pip.classList.toggle("arrival",gained&&queueIndex===slots.length-1);
    });
    orbSerial=s.orbSerial;
    for(const el of bar.querySelectorAll("[data-skill]")){
      const i=+el.dataset.skill,slot=s.deck.indexOf(i);
      el.hidden=slot<0;if(el.hidden)continue;
      el.dataset.slot=slot;
      const sk=rift.skills[i],ready=game.canCast(i);
      el.classList.toggle("locked",!ready);el.setAttribute("aria-disabled",!ready);
      const hint=ready?sk.role:game.missingOrbs(i,stock).length?"元素不足":"暂不可用";
      const left={...stock};
      el.querySelectorAll(".sk-cost i").forEach((pip,j)=>{
        const e=sk.cost[j],match=left[e]>0,usePrism=!match&&left.prism>0;
        if(match)left[e]--;else if(usePrism)left.prism--;
        pip.classList.toggle("filled",ready||match||usePrism);
        pip.classList.toggle("wild",usePrism);
      });
      el.setAttribute("aria-label",(slot+1)+" "+rift.elements[sk.elements[0]]+"属性 "+sk.name+" "+hint);
    }
  }
  function update(now,speaking){
    const game=current(),s=game.state;
    updateRegion();
    if(!orbInfo.hidden)renderOrbOdds();
    renderDeck();
    updateActions();
    updateEffects(game,speaking);
    const road=by("road-closure");
    const hint=!speaking&&!s.travel&&s.fallenAt==null&&!s.reach?.active&&!s.dwelling?.inside&&!s.court?.inside&&game.passageHint?.();
    road.hidden=!hint;
    if(hint){
      const [title,condition]=hint;
      if(road.children[1].textContent!==title)road.children[1].textContent=title;
      if(road.lastElementChild.textContent!==condition)road.lastElementChild.textContent=condition;
    }

    // 觉醒大横幅与消息流
    if(now>bannerUntil&&s.awakenings?.length&&!speaking){
      const a=game.takeNotice("awakenings"),j=["return","exploit","weakBreak","sunder","quick"].indexOf(a.extra);
      const crest=by("awakening-banner").firstElementChild;
      crest.hidden=j<0;crest.style.backgroundPosition=(j%3*50)+"% "+(Math.floor(j/3)*50)+"%";
      by("awaken-title").textContent=a.title+" · 觉醒";
      by("awaken-sub").textContent=a.name;
      by("awakening-banner").hidden=false;bannerUntil=now+2400;
      sound.awaken?.();
    }else if (s.banners.length && now > bannerUntil) {
      by("awakening-banner").firstElementChild.hidden=true;
      const b = game.takeNotice("banners");
      by("awaken-title").textContent = b.title;
      by("awaken-sub").textContent = b.sub;
      by("awakening-banner").hidden = false;
      bannerUntil = now + 3100;
    } else if (now > bannerUntil) {
      by("awakening-banner").hidden = true;
    }

    if (!by("awakening-banner").hidden) {
      by("status-msg").textContent="";msgUntil=0;
    } else if (s.events.length && now > msgUntil) {
      by("status-msg").textContent = game.takeNotice("events");
      msgUntil = now + 2200;
    } else if (now > msgUntil) {
      by("status-msg").textContent = "";
    }
  }

  function changeGame(changed){
    msgUntil=bannerUntil=0;
    by("status-msg").textContent="";
    by("awakening-banner").hidden=true;
    if(changed)heroChanged();
    else{
      toggleOrbInfo(false);
      shownZone=null;lastInventory=null;orbSerial=-1;
      updateRegion();
    }
  }
  function heroChanged(){
    shownZone=null;
    toggleOrbInfo(false);
    mountCards();
    updateRegion();
  }
  return {orbPips,mountCards,renderDeck,repaintCards,updateActions,updateDefeat,updateRegion,update,
    heroChanged,changeGame,
    get fallen(){return fallen;},
    occupied(now){return !orbInfo.hidden||!effects.hidden||now<bannerUntil;},
    syncDeck(){if(current().state.orbSerial!==orbSerial)renderDeck();}
  };
}