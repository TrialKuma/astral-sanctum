"use strict";
(async () => {
  const by = id => document.getElementById(id);
  const canvas = by("terrain"), tags = by("tags");
  let view, game;
  try {
    const library = await loadCoastLibrary();
    view = makeCoastView(canvas, tags, by("numbers"), library);
    game = Expedition.create();
    window.__COAST_GAME__ = game;
  } catch (error) {
    console.error(error);
    by("loading").textContent = "群岛场景载入失败。请检查本地资源是否完整，并使用支持 WebGL 2 的浏览器。";
    return;
  }

  const ordinaryGame = game, ordinaryTitle = document.title;
  let s = game.state, p = s.player, trialGame = null, ordinaryAtlas = null, gmUI;
  let initialProfile = CoastTuning.load(), gmRedraw = false;
  let selected = Coast.district(p.x, p.z).id, atlas = false, stick = null, cardPointer = null, msgUntil = 0, bannerUntil = 0, uiAt = 0;
  const keys = new Set();
  const bosses = Coast.sites.filter(site => site.isBoss);
  const sealSites = bosses.filter(site => site.seal);
  const sealCount = () => sealSites.filter(site => s.defeated[site.id] > 0).length;
  const percent = n => Number((n * 100).toFixed(1)) + "%";
  const multiplier = n => (n >= 10000 ? fmt(n) : n.toFixed(2)) + "×";

  function fmt(n) {
    if (n >= 1e14) return n.toExponential(2).replace("e+", "e");
    if (n >= 1e8) return (n / 1e8).toFixed(2) + "亿";
    if (n >= 1e4) return (n / 1e4).toFixed(1) + "万";
    return Math.round(n).toLocaleString();
  }

  function clearInput() {
    keys.clear();
    if (stick && canvas.hasPointerCapture(stick.id)) canvas.releasePointerCapture(stick.id);
    if (cardPointer && cardPointer.button.hasPointerCapture(cardPointer.id)) cardPointer.button.releasePointerCapture(cardPointer.id);
    stick = null;
    cardPointer = null;
    s.aim = null;
    s.manual = { x: 0, z: 0 };
    document.body.classList.remove("aiming");
    by("joystick").style.display = "none";
  }

  // Keep destination buttons in place so map selection preserves focus and scroll.
  for (const island of Coast.islands) {
    const hunt = bosses.find(site => site.home === island.id) || Coast.sites.find(site => site.home === island.id);
    const resource = Coast.resources[hunt.loot];
    const button = document.createElement("button");
    button.className = "zone-card";
    button.dataset.region = island.id;
    button.style.setProperty("--isle-color", island.id === "port" ? "#c6d9b6" : resource.color);
    button.innerHTML = `<span class="zone-glyph" aria-hidden="true">${island.icon}</span>
      <span class="zone-copy"><strong>${island.name}</strong><small>${island.id === "port" ? "灯塔补给" : resource.name}</small></span><span class="zone-state"></span>`;
    by("zone-list").append(button);
  }

  function selectZone(id) {
    selected = id;
    const island = Coast.islands.find(i => i.id === id);
    const current = Coast.district(p.x, p.z).id;
    const gateClosed = !game.opened();
    for (const button of by("zone-list").children) {
      const region = button.dataset.region;
      button.setAttribute("aria-pressed", region === id);
      button.querySelector(".zone-state").textContent = region === current ? "所在" : region === "star" && gateClosed ? "封锁" : "";
    }
    for (const button of tags.children) {
      button.setAttribute("aria-pressed", button.dataset.zone === id);
      button.classList.toggle("locked", button.dataset.zone === "star" && gateClosed);
    }
    by("dest-name").textContent = island.name;
    const locked = id === "star" && gateClosed;
    const missing = sealSites.filter(site => !s.defeated[site.id]).map(site => site.name.replace("V血·", ""));
    by("dest-note").textContent = locked ? "尚需讨伐" + missing.join("、") + "，取得印记后从雾炉隘开启双印潮闸。" : island.text;
    const exits = Coast.bridges.filter(b => b.from === id || b.to === id);
    by("dest-exits").replaceChildren(...exits.map(b => {
      const next=Coast.byId.get(b.from===id?b.to:b.from),button=document.createElement("button");
      button.type="button";button.dataset.next=next.id;button.textContent=b.name+" → "+next.name;
      return button;
    }));
    by("depart").disabled = locked;
    by("depart").textContent = locked ? "双印潮闸尚未开启" : "折跃至" + island.name;
  }

  function renderGrowth() {
    const st = game.stats();
    const effects = {
      salt: "攻击增幅 " + multiplier(st.atkMult),
      bronze: `破甲 ${multiplier(st.armorMult)} · 元素弱点 ${multiplier(st.weakMult)} · 削韧 ${multiplier(st.poiseEff)}`,
      pearl: `暴击 ${percent(st.critRate)} · 暴伤 ${multiplier(st.critMult)} · 暴击时超暴 ${percent(st.sCritRate)}`,
      silk: `攻速 ${multiplier(st.atkRate)} · 产珠率 ${percent(st.orbChance)}`,
      ember: `击溃 ${multiplier(st.breakMult)} · 超暴伤 ${multiplier(st.sCritMult)}`,
      bud: "生命上限 " + fmt(st.maxHp)
    };
    by("growth-list").innerHTML = Object.entries(Coast.resources).map(([id, item]) =>
      `<div class="growth-row" style="--resource:${item.color}"><div><strong>${item.name}</strong><small>${effects[id]}</small></div><b class="growth-qty">${fmt(s.bag[id])} 枚</b></div>`
    ).join("");
  }

  function setAtlasTab(tab) {
    const growth = tab === "growth";
    for (const name of ["zones", "growth"]) {
      const button = by("tab-" + name);
      button.setAttribute("aria-selected", name === tab);
      button.tabIndex = name === tab ? 0 : -1;
    }
    by("zone-panel").hidden = growth;
    by("growth-panel").hidden = !growth;
    by("destination").hidden = by("depart").hidden = growth;
    by("ledger-body").scrollTop = 0;
  }
  for (const name of ["zones", "growth"]) {
    const button = by("tab-" + name);
    button.onclick = () => setAtlasTab(name);
    button.onkeydown = e => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === "Home" ? "zones" : e.key === "End" ? "growth" : name === "zones" ? "growth" : "zones";
      setAtlasTab(next);
      by("tab-" + next).focus();
    };
  }

  function setMode(openAtlas) {
    clearInput();
    atlas = openAtlas;
    s.running = !openAtlas && !gmUI?.isOpen;
    document.body.classList.toggle("atlas", openAtlas);
    document.body.classList.toggle("playing", !openAtlas);
    if (openAtlas) {
      by("atlasTier").textContent = s.worldTier;
      by("atlas-seals").textContent = `通行印记 ${sealCount()}/${sealSites.length}`;
      renderGrowth();
      selectZone(Coast.district(p.x, p.z).id);
      setAtlasTab("zones");
      by("tab-zones").focus({ preventScroll: true });
    } else {
      canvas.focus({ preventScroll: true });
    }
  }

  by("depart").onclick = () => {
    if (game.warpToZone(selected)) setMode(false);
  };
  by("explore").onclick = () => setMode(false);
  by("show-map").onclick = () => setMode(true);
  by("btnResetSave").onclick = () => {
    if (game.gm) { restartTrial(initialProfile); return; }
    if (window.confirm("清除群岛的精华、技能解锁和阶位记录，重新从长明渡开始？")) game.resetSave();
  };

  by("zone-list").onclick = e => {
    const z = e.target.closest("[data-region]");
    if (z) selectZone(z.dataset.region);
  };
  by("dest-exits").onclick = e => {
    const next=e.target.closest("[data-next]");
    if(next){
      selectZone(next.dataset.next);
      by("zone-list").querySelector('[data-region="'+selected+'"]').scrollIntoView({block:"nearest"});
      tags.querySelector('[data-zone="'+selected+'"]').focus({preventScroll:true});
    }
  };
  tags.onclick = e => {
    const z = e.target.closest("[data-zone]");
    if (z) {
      if (by("zone-panel").hidden) setAtlasTab("zones");
      selectZone(z.dataset.zone);
      by("zone-list").querySelector(`[data-region="${selected}"]`).scrollIntoView({ block: "nearest" });
    }
  };

  by("contracts").open = matchMedia("(min-width: 1000px) and (min-height: 650px)").matches;
  function renderVBloodTracker() {
    by("seal-count").textContent = `印记 ${sealCount()}/${sealSites.length}`;
    by("vbloodTracker").innerHTML = bosses.map(site => {
      const done = s.defeated[site.id] > 0, locked = site.home === "star" && !game.opened();
      const reward = site.seal ? (done ? "已获印记" : Rift.skills[site.unlockSkill].cost.length + " 珠技能") : (locked ? "需双印" : "晋升阶位");
      return `<button class="vb-btn ${done ? "done" : ""}" data-warp="${site.home}" ${locked ? "disabled" : ""} title="折跃至${site.name}所在猎场">
        <span>${site.name.replace("V血·", "")}</span><small>${reward}</small></button>`;
    }).join("") + '<div class="farm-links"><button data-warp="salt">绯盐田 ↗</button><button data-warp="tide">听潮滩 ↗</button></div>';
  }
  by("vbloodTracker").onclick = e => {
    const btn = e.target.closest("[data-warp]");
    if (btn && game.warpToZone(btn.dataset.warp)) {
      clearInput();
      canvas.focus({ preventScroll: true });
    }
  };

  // 底部 4 张混珠技能卡构建
  const orbPips = list => list.map(k => `<i class="pip ${k}"></i>`).join("");
  const cardRoles = ["附魔削韧", "扇斩过热", "直线破甲", "六段陨爆"];
  const cardSeals = Object.fromEntries(sealSites.map(site =>
    [site.unlockSkill, "首杀" + site.name.replace("V血·", "")]
  ));
  for (let i = 0; i < 4; i++) {
    const sk = Rift.skills[i], btn = document.createElement("button");
    btn.className = "skill";
    btn.dataset.skill = i;
    btn.style.setProperty("--skill-color", sk.tint);
    btn.innerHTML = `<canvas width="190" height="100" aria-hidden="true"></canvas><kbd class="skill-key" aria-hidden="true">${i + 1}</kbd>
      <small class="sk-role">${cardRoles[i]}</small><b class="sk-name">${sk.name}</b><span class="sk-cost" aria-hidden="true">${orbPips(sk.cost)}</span>`;
    by("skillbar").append(btn);
    Rift.cardArt(btn.querySelector("canvas"), i);
  }

  const driveNames = { fire: "火速", ice: "冰盾", wind: "风行" };
  const driveEffects = { fire: "获得攻速和护盾", ice: "获得护盾", wind: "提高移速并恢复生命" };
  for (const e of ["fire", "ice", "wind"]) {
    const btn = document.createElement("button");
    btn.className = "drive";
    btn.dataset.element = e;
    btn.innerHTML = driveNames[e] + "<b></b>";
    btn.title = "消耗全部" + Rift.elements[e] + "珠，" + driveEffects[e];
    btn.onclick = () => game.drive(e);
    by("drives").append(btn);
  }
  by("roll").onclick = () => game.roll();

  // Drag or use WASD to move. A short flick rolls in the gesture direction.
  function keyVector() {
    const val = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
    s.manual.x = val("d", "a") + val("arrowright", "arrowleft") + (stick?.dx || 0);
    s.manual.z = val("s", "w") + val("arrowdown", "arrowup") + (stick?.dz || 0);
  }
  window.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "f2") {
      e.preventDefault();
      if (!e.repeat) { if (gmUI.isOpen) resumeTrial(); else openGM(); }
      return;
    }
    if (gmUI.isOpen) return;
    if (k === "escape" && cardPointer) { clearInput(); return; }
    if (k === "m" || k === "escape") { e.preventDefault(); if (!e.repeat) setMode(!atlas); return; }
    if (atlas) return;
    if (k === " " && e.target.closest?.("button, summary, a")?.matches(":focus-visible")) return;
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
      e.preventDefault();
      keys.add(k);
      keyVector();
      if (k === " " && !e.repeat) game.roll();
    }
    if (!e.repeat && !cardPointer && ["1", "2", "3", "4"].includes(k) && game.begin(Number(k) - 1)) {
      game.cast(s.aim.x, s.aim.z);
    }
  });
  window.addEventListener("keyup", e => { if (!gmUI.isOpen) { keys.delete(e.key.toLowerCase()); keyVector(); } });
  window.addEventListener("blur", clearInput);

  canvas.addEventListener("pointerdown", e => {
    if (gmUI.isOpen || atlas || cardPointer || stick || e.button !== 0) return;
    stick = { id: e.pointerId, x: e.clientX, y: e.clientY, start: performance.now(), flicked: false, dx: 0, dz: 0 };
    canvas.setPointerCapture(e.pointerId);
    const j = by("joystick");
    j.style.display = "block";
    j.style.left = stick.x + "px";
    j.style.top = stick.y + "px";
    j.firstElementChild.style.transform = "";
  });
  canvas.addEventListener("pointermove", e => {
    if (!stick || e.pointerId !== stick.id) return;
    const dx = e.clientX - stick.x, dz = e.clientY - stick.y, d = Math.hypot(dx, dz);
    const elapsed = performance.now() - stick.start;
    if (!stick.flicked && elapsed < 165 && d > 28 && (d / Math.max(12, elapsed)) > 0.42) {
      stick.flicked = true;
      p.dirX = dx / d; p.dirZ = dz / d;
      game.roll();
    }
    const scale = d > 6 ? 1 / Math.max(d, 34) : 0;
    stick.dx = dx * scale;
    stick.dz = dz * scale;
    by("joystick").firstElementChild.style.transform = `translate(${stick.dx * 22}px, ${stick.dz * 22}px)`;
    keyVector();
  });
  function endStick(e) {
    if (!stick || e.pointerId !== stick.id) return;
    stick = null;
    keyVector();
    by("joystick").style.display = "none";
  }
  canvas.addEventListener("pointerup", endStick);
  canvas.addEventListener("pointercancel", endStick);
  canvas.addEventListener("lostpointercapture", endStick);

  // Pointer capture keeps the card responsible for the full aim/cancel gesture.
  by("skillbar").addEventListener("pointerdown", e => {
    const el = e.target.closest("[data-skill]");
    if (!el || e.button !== 0 || cardPointer || atlas) return;
    e.preventDefault();
    if (!game.begin(Number(el.dataset.skill))) return;
    el.setPointerCapture(e.pointerId);
    cardPointer = { id: e.pointerId, button: el, x: e.clientX, y: e.clientY, moved: false };
    document.body.classList.add("aiming");
  });
  function setAim(e) {
    if (!s.aim || !cardPointer || e.pointerId !== cardPointer.id) return false;
    if (Math.hypot(e.clientX - cardPointer.x, e.clientY - cardPointer.y) > 9) cardPointer.moved = true;
    const rect = document.querySelector(".actions").getBoundingClientRect();
    if (e.clientY >= rect.top) return false;
    Object.assign(s.aim, view.worldPoint(e.clientX, e.clientY));
    return true;
  }
  by("skillbar").addEventListener("pointermove", setAim);
  by("skillbar").addEventListener("pointerup", e => {
    if (!cardPointer || e.pointerId !== cardPointer.id) return;
    const inField = setAim(e);
    document.body.classList.remove("aiming");
    if (s.aim && (inField || !cardPointer.moved)) game.cast(s.aim.x, s.aim.z);
    else s.aim = null;
    cardPointer = null;
  });
  function cancelAim(e) {
    if (!cardPointer || e.pointerId !== cardPointer.id) return;
    s.aim = null;
    cardPointer = null;
    document.body.classList.remove("aiming");
  }
  by("skillbar").addEventListener("pointercancel", cancelAim);
  by("skillbar").addEventListener("lostpointercapture", cancelAim);
  by("skillbar").addEventListener("click", e => {
    const el = e.target.closest("[data-skill]");
    if (el && e.detail === 0 && !atlas && game.begin(Number(el.dataset.skill))) game.cast(s.aim.x, s.aim.z);
  });

  // Bake the coastline and routes once. Only the player and prey move.
  const mini = by("mini"), mc = mini.getContext("2d"), miniBase = document.createElement("canvas");
  miniBase.width = mini.width; miniBase.height = mini.height;
  const bc = miniBase.getContext("2d"), bounds = Coast.bounds;
  const mapScale = Math.min((mini.width-8)/(bounds.maxX-bounds.minX), (mini.height-8)/(bounds.maxZ-bounds.minZ));
  const mx = x => mini.width/2 + (x-(bounds.maxX+bounds.minX)/2)*mapScale;
  const mz = z => mini.height/2 + (z-(bounds.maxZ+bounds.minZ)/2)*mapScale;
  bc.fillStyle = "#153238";
  bc.fillRect(0, 0, mini.width, mini.height);
  bc.strokeStyle = "#244247";
  bc.beginPath();
  for (let x = 0; x < mini.width; x += 16) { bc.moveTo(x, 0); bc.lineTo(x, mini.height); }
  for (let y = 0; y < mini.height; y += 16) { bc.moveTo(0, y); bc.lineTo(mini.width, y); }
  bc.stroke();
  for (const b of Coast.bridges) {
    bc.strokeStyle = b.gate ? "#e5cb87" : b.style === "shoal" ? "#8fa391" : "#cfa56b";
    bc.lineWidth = 2;
    bc.beginPath();
    b.points.forEach(([x,z],i) => i ? bc.lineTo(mx(x),mz(z)) : bc.moveTo(mx(x),mz(z)));
    bc.stroke();
  }
  for (const i of Coast.islands) {
    bc.beginPath();
    for (let j = 0; j <= 60; j++) {
      const pt = Coast.outline(i, j * Math.PI / 30);
      j ? bc.lineTo(mx(pt[0]), mz(pt[1])) : bc.moveTo(mx(pt[0]), mz(pt[1]));
    }
    bc.fillStyle = i.color;
    bc.fill();
    bc.strokeStyle = "#b5b48c";
    bc.lineWidth = 0.8;
    bc.stroke();
  }

  let lastInventory = "", lastContracts = "";
  function renderDeck() {
    const inventory = [s.orbs.join(","), s.unlockedSkills.join(","), s.orbCapacity, game.gm?.flags.freeCast].join("|");
    if (inventory === lastInventory) return;
    lastInventory = inventory;
    const stock = game.counts();
    by("beads").classList.toggle("dense", s.orbCapacity > 12);
    by("orb-cap-txt").textContent = `${s.orbs.length}/${s.orbCapacity}`;
    by("beads").innerHTML = orbPips(s.orbs.concat(Array(s.orbCapacity - s.orbs.length).fill("empty")));
    for (const el of by("drives").children) {
      const e = el.dataset.element;
      el.firstElementChild.textContent = stock[e];
      el.disabled = !stock[e];
    }
    for (const el of by("skillbar").children) {
      const idx = Number(el.dataset.skill), sk = Rift.skills[idx];
      const missing = game.missingOrbs(idx, stock);
      const unlocked = s.unlockedSkills[idx], ready = unlocked && !missing.length;
      el.classList.toggle("sealed", !unlocked);
      el.classList.toggle("locked", !ready);
      el.setAttribute("aria-disabled", !ready);
      let detail = unlocked ? cardRoles[idx] : cardSeals[idx] || "开局未解锁";
      if (unlocked && !ready) {
        detail = "缺" + missing.map(e => Rift.elements[e]).join("、") + "珠";
      }
      el.querySelector(".sk-role").textContent = detail;
      const cost = sk.cost.map(e => Rift.elements[e]).join("、");
      el.title = `${sk.name} · ${detail}（${cost}）`;
      el.setAttribute("aria-label", `${idx + 1} ${el.title}`);
    }
  }

  function hud(now) {
    const st = game.stats();
    by("location").textContent = Coast.land(p.x,p.z)?.name || Coast.deck(p.x,p.z)?.b.name || Coast.district(p.x,p.z).name;
    by("hudTier").textContent = s.worldTier;
    by("hp-fill").style.width = Math.max(0, (p.hp / st.maxHp) * 100) + "%";
    by("hp-text").textContent = `生命 ${Math.ceil(p.hp)}/${st.maxHp}` + (p.shield > 0 ? ` +盾${Math.ceil(p.shield)}` : "");
    by("best-hit-text").textContent = `峰值 ${fmt(s.bestHit)}`;

    by("mv-atk").textContent = multiplier(st.atkMult);
    by("mv-weak").textContent = multiplier(st.weakMult);
    by("mv-armor").textContent = multiplier(st.armorMult);
    by("mv-brk").textContent = multiplier(st.breakMult);
    by("mv-crit").textContent = `${percent(st.critRate)}/${percent(st.sCritRate)}`;
    for (const bucket of ["atk", "weak", "armor", "brk"]) {
      by("mb-" + bucket).classList.toggle("lit", s.time < s.litBuckets[bucket]);
    }
    by("mb-crit").classList.toggle("lit", s.time < Math.max(s.litBuckets.crit, s.litBuckets.scrit));
    renderDeck();

    const contracts = bosses.map(site => Number(s.defeated[site.id] > 0)).join("");
    if (contracts !== lastContracts) {
      lastContracts = contracts;
      renderVBloodTracker();
    }

    by("roll-label").textContent = p.rollCd > 0 ? p.rollCd.toFixed(1) + "s" : "翻滚";
    by("roll").disabled = p.rollCd > 0 || !!s.aim;

    // 锁定目标血条与 HEAT / BREAK 韧性条
    const m = game.target(14), prey = by("prey");
    prey.hidden = !m;
    if (m) {
      const hp = Math.ceil(100 * m.hp / m.maxHp) + "%", poise = Math.ceil(100 * m.st / m.maxSt) + "%";
      prey.dataset.phase = m.broken > 0 ? "break" : m.heat > 0 ? "heat" : "normal";
      by("prey-name").textContent = m.site.name;
      by("prey-phase").textContent = m.broken > 0 ? `BREAK 击溃 · ${m.broken.toFixed(1)}s`
        : m.heat > 0 ? `HEAT 过热 · ${m.heat.toFixed(1)}s`
        : `弱点 · ${Rift.elements[m.site.element]} / ${Rift.types[m.site.impact]}`;
      by("prey-health").style.width = by("prey-hp").textContent = hp;
      by("prey-poise").style.width = by("prey-st").textContent = poise;
    }

    // 觉醒大横幅与消息流
    if (s.banners.length && now > bannerUntil) {
      const b = s.banners.shift();
      by("awaken-title").textContent = b.title;
      by("awaken-sub").textContent = b.sub;
      by("awakening-banner").hidden = false;
      bannerUntil = now + 3600;
    } else if (now > bannerUntil) {
      by("awakening-banner").hidden = true;
    }

    if (s.events.length && now > msgUntil) {
      by("status-msg").textContent = s.events.shift();
      msgUntil = now + 2200;
    } else if (now > msgUntil) {
      by("status-msg").textContent = "";
    }

    // 小地图实时红点（V血首领亮金菱形，普通猎物小点，玩家白芯）
    mc.drawImage(miniBase, 0, 0);
    for (const mob of s.mobs) {
      if (mob.dead) continue;
      mc.fillStyle = mob.site.isBoss ? "#fde047" : "rgba(255,255,255,0.45)";
      const sz = mob.site.isBoss ? 4 : 2;
      mc.fillRect(mx(mob.x) - sz / 2, mz(mob.z) - sz / 2, sz, sz);
    }
    mc.beginPath();
    mc.arc(mx(p.x), mz(p.z), 3.4, 0, Math.PI * 2);
    mc.fillStyle = "#38bdf8";
    mc.fill();
    mc.strokeStyle = "#fff";
    mc.lineWidth = 1.2;
    mc.stroke();
  }

  const sessionKey="astral-coast-gm-active";
  function rememberTrial(active) {
    try {
      if (active) sessionStorage.setItem(sessionKey,"1");
      else sessionStorage.removeItem(sessionKey);
    } catch {}
  }
  function switchGame(next, showAtlas) {
    clearInput();
    game.state.running=false;
    game=next; s=game.state; p=s.player;
    window.__COAST_GAME__=game;
    document.title=game.gm?"GM 调试台 · 沉钟群岛":ordinaryTitle;
    lastContracts=lastInventory=null;
    uiAt=msgUntil=bannerUntil=0;
    by("status-msg").textContent=""; by("awakening-banner").hidden=true;
    by("btnResetSave").textContent=game.gm?"按配置重开试跑":"重置群岛存档";
    for (const btn of [by("open-gm"),by("atlas-gm")]) {
      btn.textContent=game.gm?"GM 试跑中":"GM 调试";
      btn.classList.toggle("trial",!!game.gm);
    }
    setMode(showAtlas);
    gmRedraw=true;
  }
  function openGM() {
    const fresh=!game.gm;
    if (fresh) {
      ordinaryAtlas=atlas ? { zone: selected, tab: by("zone-panel").hidden ? "growth" : "zones",
        scroll: by("ledger-body").scrollTop } : null;
      if (!trialGame) trialGame=Expedition.create({trialProfile:initialProfile});
      switchGame(trialGame,false);
    } else if (atlas) setMode(false);
    clearInput();
    s.running=false;
    rememberTrial(true);
    gmUI.open(initialProfile, fresh ? { startTab:"profile", resetTarget:true } : undefined);
  }
  function resumeTrial() {
    gmUI.close(); setMode(false); gmRedraw=true;
  }
  function leaveTrial() {
    gmUI.close(); rememberTrial(false);
    switchGame(ordinaryGame,!!ordinaryAtlas);
    if (ordinaryAtlas) {
      selectZone(ordinaryAtlas.zone);
      setAtlasTab(ordinaryAtlas.tab);
      by("ledger-body").scrollTop=ordinaryAtlas.scroll;
      by("atlas-gm").focus({preventScroll:true});
    }
  }
  function restartTrial(profile) {
    initialProfile=CoastTuning.validate(profile);
    const stored=CoastTuning.save(initialProfile);
    trialGame=Expedition.create({trialProfile:initialProfile});
    gmUI.close(); rememberTrial(true); switchGame(trialGame,false);
    s.running=false;
    gmUI.open(initialProfile, { startTab:"inspect", resetForm:true, resetTarget:true,
      message:stored ? "已应用并保存开局配置。试跑暂停在第 0 秒。" : "已应用本次配置。浏览器未能保存模板，可导出 JSON 留存。" });
  }
  gmUI=createCoastGM({current:()=>game,resume:resumeTrial,leave:leaveTrial,restart:restartTrial,
    invalidate:()=>{gmRedraw=true;uiAt=0;}});
  by("open-gm").onclick=by("atlas-gm").onclick=openGM;
  let restoreTrial=false;
  try { restoreTrial=sessionStorage.getItem(sessionKey)==="1"; } catch {}
  setMode(false);
  if (location.hash==="#gm") {
    openGM();
    try { history.replaceState(null,"",location.href.split("#")[0]); } catch {}
  } else if (restoreTrial) openGM();
  by("loading").hidden = true;

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.15, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      if (s.running) {
        let rem = dt;
        while (rem > 0.0001) {
          const stp = Math.min(1 / 60, rem);
          game.step(stp);
          rem -= stp;
        }
      }
      if (!gmUI.isOpen || s.running || gmRedraw) view.render(game, atlas, selected, dt);
      gmRedraw=false;
      if (!atlas && now > uiAt) {
        hud(now);
        if (gmUI.isOpen) gmUI.refresh();
        uiAt = now + (gmUI.isOpen?180:75);
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
