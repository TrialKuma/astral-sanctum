"use strict";
(() => {
  const by = id => document.getElementById(id);
  const canvas = by("terrain"), tags = by("tags");
  let view, game;
  try {
    view = makeCoastView(canvas, tags, by("numbers"));
    game = Expedition.create();
    window.__COAST_GAME__ = game;
  } catch (error) {
    console.error(error);
    by("loading").textContent = "三维海图未能加载，请使用支持 WebGL 的浏览器。";
    return;
  }

  const s = game.state, p = s.player;
  let selected = "salt", atlas = false, stick = null, cardPointer = null, msgUntil = 0, bannerUntil = 0, uiAt = 0;
  const keys = new Set();
  const warpIds = ["salt", "wood", "tide", "bell", "sail", "star", "port"];

  function fmt(n) {
    if (n >= 1e8) return (n / 1e8).toFixed(2) + "亿";
    if (n >= 1e4) return (n / 1e4).toFixed(1) + "万";
    return Math.round(n).toLocaleString();
  }

  function clearInput() {
    keys.clear();
    stick = null;
    cardPointer = null;
    s.aim = null;
    s.manual = { x: 0, z: 0 };
    document.body.classList.remove("aiming");
    by("joystick").style.display = "none";
  }

  // 全景海图折跃侧栏渲染
  function renderAtlasSidebar() {
    by("atlasTier").textContent = "Tier " + s.worldTier;
    const island = Coast.islands.find(i => i.id === selected) || Coast.islands[0];
    const rowsHtml = warpIds.map(id => {
      const z = Coast.islands.find(i => i.id === id);
      const site = Coast.sites.find(st => st.home === id && !st.isBoss) || Coast.sites.find(st => st.home === id);
      const res = site ? Coast.resources[site.loot] : null;
      const locked = id === "star" && !game.opened();
      return `
        <button class="zone-card ${id === selected ? "selected" : ""}" data-region="${id}">
          <div>
            <strong>${locked ? "🔒 " : "⚡ "}${z.name}</strong>
            <small>${res ? `${res.name} (${s.bag[site.loot]}枚) · ${res.stat} ${res.unit}` : z.text}</small>
          </div>
          <span>›</span>
        </button>`;
    }).join("");

    by("ledger-body").innerHTML = rowsHtml + `
      <div class="zone-note-box">
        <strong style="color:#fde047">${island.name}</strong>
        <p style="margin-top:4px">${island.text}</p>
      </div>`;

    const locked = selected === "star" && !game.opened();
    by("depart").disabled = locked;
    by("depart").textContent = locked ? "🔒 需先击败东西双V血首领" : `⚡ 瞬移折跃至【${island.name}】`;
  }

  function setMode(openAtlas) {
    clearInput();
    atlas = openAtlas;
    s.running = !openAtlas;
    document.body.classList.toggle("atlas", openAtlas);
    document.body.classList.toggle("playing", !openAtlas);
    if (openAtlas) renderAtlasSidebar();
  }

  by("depart").onclick = () => {
    if (game.warpToZone(selected)) setMode(false);
  };
  by("explore").onclick = () => setMode(false);
  by("show-map").onclick = () => setMode(true);
  by("btnResetSave").onclick = () => game.resetSave();

  by("ledger-body").onclick = e => {
    const z = e.target.closest("[data-region]");
    if (z) {
      selected = z.dataset.region;
      renderAtlasSidebar();
    }
  };
  tags.onclick = e => {
    const z = e.target.closest("[data-zone]");
    if (z) {
      selected = z.dataset.zone;
      if (game.warpToZone(selected)) setMode(false);
      else renderAtlasSidebar();
    }
  };

  // 左上 V血夺卡狩猎快捷折跃栏（一键空降直面三大V血Boss或高收益盐田！）
  function renderVBloodTracker() {
    const bellSite = Coast.sites.find(x => x.seal === "bell");
    const sailSite = Coast.sites.find(x => x.seal === "sail");
    const starSite = Coast.sites.find(x => x.type === "warden");
    const bDone = s.defeated[bellSite.id] > 0;
    const sDone = s.defeated[sailSite.id] > 0;
    const wDone = s.defeated[starSite.id] > 0;

    by("vbloodTracker").innerHTML = `
      <div class="vb-head">🩸 V血狩猎与快捷折跃</div>
      <button class="vb-btn" data-warp="salt">
        <span>绯盐田 · 刷攻幅乘区</span><small>⚡折跃</small>
      </button>
      <button class="vb-btn" data-warp="tide">
        <span>听潮滩 · 刷超暴概率</span><small>⚡折跃</small>
      </button>
      <button class="vb-btn ${bDone ? "done" : ""}" data-warp="bell">
        <span>${bDone ? "✓ " : "🩸 "}守钟巨像 (夺3珠卡)</span><small>⚡折跃</small>
      </button>
      <button class="vb-btn ${sDone ? "done" : ""}" data-warp="sail">
        <span>${sDone ? "✓ " : "🩸 "}白帆领航 (夺4珠卡)</span><small>⚡折跃</small>
      </button>
      <button class="vb-btn ${wDone ? "done" : ""}" data-warp="star">
        <span>${game.opened() ? "👑 " : "🔒 "}守夜灯皇 (升世界阶)</span><small>${game.opened() ? "⚡折跃" : "未开闸"}</small>
      </button>
    `;
  }
  by("vbloodTracker").onclick = e => {
    const btn = e.target.closest("[data-warp]");
    if (btn) game.warpToZone(btn.dataset.warp);
  };

  // 底部 4 张混珠技能卡构建
  const orbPips = list => list.map(k => `<i class="pip ${k}"></i>`).join("");
  const cardRoles = ["附魔高速削韧", "扇斩挂HEAT", "V血破甲重击", "AABC六连陨爆"];
  for (let i = 0; i < 4; i++) {
    const sk = Rift.skills[i], btn = document.createElement("button");
    btn.className = "skill";
    btn.dataset.skill = i;
    btn.innerHTML = `<canvas width="190" height="100"></canvas><small class="sk-role">${cardRoles[i]}</small><b class="sk-name">${sk.name}</b><span>${orbPips(sk.cost)}</span>`;
    by("skillbar").append(btn);
    Rift.cardArt(btn.querySelector("canvas"), i);
  }

  const driveNames = { fire: "🔥火速", ice: "❄️冰盾", wind: "🌪️风行" };
  for (const e of ["fire", "ice", "wind"]) {
    const btn = document.createElement("button");
    btn.className = "drive";
    btn.dataset.element = e;
    btn.onclick = () => game.drive(e);
    by("drives").append(btn);
  }
  by("roll").onclick = () => game.roll();

  // 键盘与触屏摇杆/轻扫翻滚/拖卡慢速瞄准（砍掉脑残的点地自动寻路！）
  function keyVector() {
    const val = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
    s.manual.x = val("d", "a") + val("arrowright", "arrowleft") + (stick?.dx || 0);
    s.manual.z = val("s", "w") + val("arrowdown", "arrowup") + (stick?.dz || 0);
  }
  window.addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "m" || k === "escape") { e.preventDefault(); if (!e.repeat) setMode(!atlas); return; }
    if (atlas) return;
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
      e.preventDefault();
      keys.add(k);
      keyVector();
      if (k === " " && !e.repeat) game.roll();
    }
    if (!e.repeat && ["1", "2", "3", "4"].includes(k) && game.begin(Number(k) - 1)) {
      game.cast(s.aim.x, s.aim.z);
    }
  });
  window.addEventListener("keyup", e => { keys.delete(e.key.toLowerCase()); keyVector(); });
  window.addEventListener("blur", clearInput);

  canvas.addEventListener("pointerdown", e => {
    if (atlas || cardPointer || stick || e.button !== 0) return;
    stick = { id: e.pointerId, x: e.clientX, y: e.clientY, start: performance.now(), flicked: false, dx: 0, dz: 0 };
    canvas.setPointerCapture(e.pointerId);
    const j = by("joystick");
    j.style.display = "block";
    j.style.left = stick.x + "px";
    j.style.top = stick.y + "px";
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
    if (d > 6) {
      const th = Math.min(1, d / 34);
      stick.dx = (dx / d) * th;
      stick.dz = (dz / d) * th;
      keyVector();
    }
  });
  function endStick(e) {
    if (!stick || e.pointerId !== stick.id) return;
    stick = null;
    keyVector();
    by("joystick").style.display = "none";
  }
  canvas.addEventListener("pointerup", endStick);
  canvas.addEventListener("pointercancel", endStick);

  // 拖出技能卡触发 0.12× 全局慢速贴地3D瞄准！
  by("skillbar").addEventListener("pointerdown", e => {
    const el = e.target.closest("[data-skill]");
    if (!el || cardPointer || atlas) return;
    e.preventDefault();
    if (!game.begin(Number(el.dataset.skill))) return;
    el.setPointerCapture(e.pointerId);
    cardPointer = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    document.body.classList.add("aiming");
  });
  function setAim(e) {
    if (!s.aim || !cardPointer || e.pointerId !== cardPointer.id) return false;
    if (Math.hypot(e.clientX - cardPointer.x, e.clientY - cardPointer.y) > 9) cardPointer.moved = true;
    const rect = by("skillbar").getBoundingClientRect();
    if (e.clientY >= rect.top - 6) return false;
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
  by("skillbar").addEventListener("pointercancel", () => {
    s.aim = null;
    cardPointer = null;
    document.body.classList.remove("aiming");
  });

  // 右上小地图预绘（支持直接点击小地图上的岛屿瞬移折跃！）
  const mini = by("mini"), mc = mini.getContext("2d"), miniBase = document.createElement("canvas");
  miniBase.width = 156; miniBase.height = 122;
  const bc = miniBase.getContext("2d"), mx = x => 78 + x * 0.66, mz = z => 64 + z * 0.60;
  bc.fillStyle = "#102832";
  bc.fillRect(0, 0, 156, 122);
  for (const b of Coast.bridges) {
    bc.strokeStyle = "#cfa56b";
    bc.lineWidth = 2;
    bc.beginPath(); bc.moveTo(mx(b.a[0]), mz(b.a[1])); bc.lineTo(mx(b.b[0]), mz(b.b[1])); bc.stroke();
  }
  for (const i of Coast.islands) {
    bc.beginPath();
    for (let j = 0; j <= 60; j++) {
      const pt = Coast.outline(i, j * Math.PI / 30);
      j ? bc.lineTo(mx(pt[0]), mz(pt[1])) : bc.moveTo(mx(pt[0]), mz(pt[1]));
    }
    bc.fillStyle = i.color;
    bc.fill();
  }

  let prevBeads = "", prevUnlockSig = "";
  function hud(now) {
    const st = game.stats(), zone = Coast.district(p.x, p.z), cnt = game.counts();
    by("location").textContent = zone.name;
    by("hudTier").textContent = "Tier " + s.worldTier;
    by("hp-fill").style.width = Math.max(0, (p.hp / st.maxHp) * 100) + "%";
    by("hp-text").textContent = `HP ${Math.ceil(p.hp)}/${st.maxHp}` + (p.shield > 0 ? ` (+盾${Math.ceil(p.shield)})` : "");
    by("best-hit-text").textContent = `峰值 ${fmt(s.bestHit)}`;

    // 同步顶部六大独立乘区实时数值与点亮动画
    by("mv-atk").textContent = st.atkMult >= 100 ? fmt(st.atkMult) + "×" : st.atkMult.toFixed(2) + "×";
    by("mv-weak").textContent = st.weakMult.toFixed(2) + "×";
    by("mv-armor").textContent = st.armorMult.toFixed(2) + "×";
    by("mv-brk").textContent = st.breakMult.toFixed(2) + "×";
    by("mv-crit").textContent = `${Math.round(st.critRate * 100)}%/${Math.round(st.sCritRate * 100)}%`;

    by("mb-atk").classList.toggle("lit", s.time < s.litBuckets.atk);
    by("mb-weak").classList.toggle("lit", s.time < s.litBuckets.weak);
    by("mb-armor").classList.toggle("lit", s.time < s.litBuckets.armor);
    by("mb-brk").classList.toggle("lit", s.time < s.litBuckets.brk);
    by("mb-crit").classList.toggle("lit", s.time < s.litBuckets.crit || s.time < s.litBuckets.scrit);

    // 珠槽与驱策
    by("orb-cap-txt").textContent = `${s.orbs.length}/12`;
    const beadSig = s.orbs.join(",");
    if (beadSig !== prevBeads) {
      prevBeads = beadSig;
      by("beads").innerHTML = orbPips(s.orbs.concat(Array(12 - s.orbs.length).fill("empty")));
    }
    for (const el of by("drives").children) {
      const e = el.dataset.element;
      el.textContent = `${driveNames[e]} ${cnt[e]}`;
      el.disabled = !cnt[e];
    }

    // 4张V血混珠技能卡状态（未解锁显示V血封印提示！）
    const uSig = s.unlockedSkills.join(",") + "|" + s.worldTier + "|" + game.opened();
    if (uSig !== prevUnlockSig) {
      prevUnlockSig = uSig;
      renderVBloodTracker();
    }
    for (const el of by("skillbar").children) {
      const idx = Number(el.dataset.skill);
      const unlocked = s.unlockedSkills[idx];
      el.classList.toggle("sealed", !unlocked);
      if (!unlocked) {
        el.classList.add("locked");
        el.querySelector(".sk-role").textContent = idx === 2 ? "🔒 斩守钟巨像夺取" : "🔒 斩白帆领航夺取";
      } else {
        el.querySelector(".sk-role").textContent = cardRoles[idx];
        el.classList.toggle("locked", !game.canCast(idx));
      }
    }

    by("roll").textContent = p.rollCd > 0 ? p.rollCd.toFixed(1) + "s" : "翻滚";

    // 锁定目标血条与 HEAT / BREAK 韧性条
    const m = game.target(14), prey = by("prey");
    prey.hidden = !m;
    if (m) {
      const typeName = Rift.types[m.site.impact];
      const phaseTxt = m.broken > 0
        ? `💥 BREAK 击溃 ×${st.breakMult.toFixed(2)} (${m.broken.toFixed(1)}s)`
        : m.heat > 0
          ? `🔥 HEAT 过热易削韧 (${m.heat.toFixed(1)}s)`
          : `弱${Rift.elements[m.site.element]} · 弱${typeName}`;
      const pCls = m.broken > 0 ? "poise brk" : m.heat > 0 ? "poise heat" : "poise";
      prey.innerHTML = `
        <div class="prey-head">
          <b>${m.site.name}</b>
          <span class="prey-tag">${phaseTxt}</span>
        </div>
        <span class="meter"><i class="enemy-health" style="width:${(m.hp / m.maxHp * 100).toFixed(1)}%"></i></span>
        <span class="meter"><i class="${pCls}" style="width:${Math.max(0, m.st / m.maxSt * 100).toFixed(1)}%"></i></span>
      `;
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

  renderVBloodTracker();
  setMode(false);
  by("loading").hidden = true;

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.15, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      if (!atlas) {
        let rem = dt;
        while (rem > 0.0001) {
          const stp = Math.min(1 / 60, rem);
          game.step(stp);
          rem -= stp;
        }
      }
      view.render(game, atlas, selected, dt);
      if (!atlas && now > uiAt) {
        hud(now);
        uiAt = now + 75;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
