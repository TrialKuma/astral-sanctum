"use strict";
(() => {
  const Scene25D = window.Scene25D;
  const BOUNDS = window.ARENA_BOUNDS || { x: 5.5, z: 8.6 };

  // ================= WebAudio 合成打击音效 =================
  class SoundFX {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    }
    tone(freq, endFreq, dur, type = "sine", gainVal = 0.11) {
      if (this.muted || !this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
      g.gain.setValueAtTime(gainVal, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    }
    orb()       { this.tone(720, 1120, 0.07, "sine", 0.05); }
    drive()     { this.tone(330, 780, 0.22, "triangle", 0.11); }
    roll()      { this.tone(280, 115, 0.14, "sine", 0.08); }
    heat()      { this.tone(440, 900, 0.24, "sawtooth", 0.08); }
    breakBoom() { this.tone(150, 38, 0.44, "sawtooth", 0.20); setTimeout(() => this.tone(540, 1080, 0.26, "triangle", 0.13), 55); }
    crit()      { this.tone(560, 940, 0.10, "triangle", 0.09); }
    superCrit() { this.tone(210, 62, 0.26, "sawtooth", 0.17); this.tone(760, 1520, 0.22, "triangle", 0.13); }
  }

  const ELEMS = {
    fire: { id: "fire", name: "火", color: "#ff7a3d", hex: 0xff7a3d },
    ice:  { id: "ice",  name: "冰", color: "#4cc9ff", hex: 0x4cc9ff },
    wind: { id: "wind", name: "风", color: "#4ade9a", hex: 0x4ade9a }
  };

  const SKILL_CARDS = [
    {
      id: "frost_blade",
      name: "寒霜武器",
      sub: "附魔 · 冰穿刺",
      cost: ["ice", "ice"],
      elem: "ice",
      phys: "穿刺",
      aimType: "self",
      radius: 1.6,
      vfxColor: 0x4cc9ff,
      mult: 1.45,
      breakPow: 12
    },
    {
      id: "blazing_gale",
      name: "燎原焚风",
      sub: "扇斩 · 染HEAT",
      cost: ["fire", "wind"],
      elem: "fire",
      phys: "斩击",
      aimType: "cone",
      radius: 7.8,
      vfxColor: 0xff7a3d,
      mult: 3.5,
      breakPow: 28,
      inflictHeat: 8.5
    },
    {
      id: "frostfire_lotus",
      name: "霜烬冰莲",
      sub: "冰穿刺 · 重削韧",
      cost: ["fire", "fire", "ice"],
      elem: "ice",
      phys: "穿刺",
      aimType: "circle",
      radius: 3.4,
      vfxColor: 0x7dd3fc,
      mult: 5.4,
      breakPow: 50,
      inflictHeat: 5.0
    },
    {
      id: "starfall_cataclysm",
      name: "天火群星坠",
      sub: "AABC · 6连陨星",
      cost: ["fire", "fire", "ice", "wind"],
      elem: "fire",
      phys: "打击",
      aimType: "circle",
      radius: 4.4,
      vfxColor: 0xf5b841,
      mult: 3.0,
      hits: 6,
      breakPow: 15
    }
  ];

  const BOSS_ROSTER = [
    {
      code: "SANCTUM · I",
      name: "熔核铁卫 · 厄尔冈",
      style: "golem",
      armorColor: 0x3b302e,
      trimColor: 0xd99b38,
      coreColor: 0xff7a3d,
      weakElem: "ice",
      resistElem: "fire",
      weakPhys: "穿刺",
      baseHp: 42000,
      baseTough: 150,
      lore: "身披黑曜重铠的守门巨神兵，交替释放十向熔火弹环与预判重锤震波。先以【燎原焚风】挂上过热易削韧，再用【寒霜武器】高速穿刺剃空红条。"
    },
    {
      code: "SANCTUM · II",
      name: "霜棘魔像 · 凛冬冠",
      style: "prism",
      armorColor: 0x1e4e68,
      trimColor: 0xbae6fd,
      coreColor: 0x4cc9ff,
      weakElem: "fire",
      resistElem: "ice",
      weakPhys: "斩击",
      baseHp: 68000,
      baseTough: 185,
      lore: "展开六片浮游寒冰圣翼的魔导女皇之影，持续编织四旋冰针弹幕并点射极光冰矛。畏惧火系与大范围斩击。"
    },
    {
      code: "SANCTUM · III",
      name: "狂岚统领 · 迦楼罗",
      style: "storm",
      armorColor: 0x165b4c,
      trimColor: 0xf5b841,
      coreColor: 0x4ade9a,
      weakElem: "fire",
      resistElem: "wind",
      weakPhys: "打击",
      baseHp: 98000,
      baseTough: 220,
      lore: "环绕双层天球仪金环的风暴翼神，高频倾泻五连风刃并召唤落雷风暴圈。破入 BREAK 后用【天火群星坠】重锤打击可打出逆天核爆。"
    }
  ];

  const UPGRADES = [
    { id: "atk",       name: "星盘基攻", desc: "基础攻击力 +32%",           baseCost: 25, costScale: 1.42, lv: 0, maxLv: 50 },
    { id: "aspd",      name: "疾速咏唱", desc: "自动普攻攻速 +16%",         baseCost: 30, costScale: 1.48, lv: 0, maxLv: 20 },
    { id: "orbRate",   name: "元素汲取", desc: "普攻产珠几率 +9%",          baseCost: 35, costScale: 1.50, lv: 0, maxLv: 10 },
    { id: "orbCap",    name: "珠槽扩容", desc: "共用珠槽上限 +1格",         baseCost: 60, costScale: 1.85, lv: 0, maxLv: 6  },
    { id: "spdRoll",   name: "幻影步法", desc: "移速 +8% · 翻滚CD -8%",     baseCost: 30, costScale: 1.45, lv: 0, maxLv: 12 },
    { id: "breakEff",  name: "弱点洞悉", desc: "全削韧效率 +22%",           baseCost: 40, costScale: 1.50, lv: 0, maxLv: 20 },
    { id: "weakMult",  name: "克制穿透", desc: "元素与打击弱点乘区 +0.2×",   baseCost: 50, costScale: 1.55, lv: 0, maxLv: 25 },
    { id: "breakMult", name: "击溃处决", desc: "BREAK击溃乘区 +0.45×",      baseCost: 55, costScale: 1.55, lv: 0, maxLv: 30 },
    { id: "crit",      name: "致命直觉", desc: "暴击率 +5% · 暴伤 +0.25×",   baseCost: 45, costScale: 1.50, lv: 0, maxLv: 16 },
    { id: "superCrit", name: "超暴叠乘", desc: "超暴击率 +5% · 超暴 +0.4×",  baseCost: 80, costScale: 1.62, lv: 0, maxLv: 20 }
  ];

  class GameApp {
    constructor() {
      this.sfx = new SoundFX();
      this.stageEl = document.getElementById("stage3d");
      this.scene3d = new Scene25D(this.stageEl);

      this.gold = 65;
      this.stageIndex = 1;
      this.maxSingleHit = 0;
      this.hitstop = 0;
      this.bulletTime = false;

      this.orbs = ["fire", "ice", "ice", "wind", "fire"];
      this.upgMap = Object.fromEntries(UPGRADES.map(u => [u.id, u]));

      this.dmgHistory = [];
      this.dpsSamples = new Array(28).fill(0);
      this.dpsSampleTimer = 0;
      this.logs = [];

      this.hero = {
        x: 0,
        z: 5.6,
        facing: Math.PI,
        hp: 1000,
        maxHp: 1000,
        moving: false,
        rolling: 0,
        rollDur: 0.26,
        rollCd: 0,
        rollVx: 0,
        rollVz: 0,
        invuln: 0,
        dodgeOrbCd: 0,
        atkTimer: 0,
        weaponEnchant: null,
        driveShield: null
      };

      this.playerBullets = [];
      this.enemyBullets = [];
      this.telegraphs = [];
      this.keys = {};
      this.touchMove = { active: false, id: null, sx: 0, sy: 0, cx: 0, cy: 0, t0: 0, flicked: false };
      this.cardDrag = null;

      this._buildStaticDOM();
      this.spawnBoss(1);
      this._bindInputs();
      this.refreshOrbAndCardDOM();
      this.refreshUpgradeDOM();
      this._pushFeed("星盘圣殿试炼开启 · 拖出卡牌慢速瞄准", "normal");

      window.addEventListener("resize", () => this.scene3d.resize());
      this.lastNow = performance.now();
      requestAnimationFrame(t => this.loop(t));
    }

    stats() {
      const lv = id => this.upgMap[id].lv;
      return {
        baseAtk: Math.round(190 * Math.pow(1.32, lv("atk"))),
        atkRate: 2.2 * (1 + lv("aspd") * 0.16) * (this.hero.weaponEnchant ? 1.32 : 1.0),
        orbChance: Math.min(0.95, 0.44 + lv("orbRate") * 0.09),
        orbCap: 10 + lv("orbCap"),
        moveSpeed: 6.5 * (1 + lv("spdRoll") * 0.08),
        rollCooldown: Math.max(0.42, 1.12 * Math.pow(0.92, lv("spdRoll"))),
        breakEfficiency: 1 + lv("breakEff") * 0.22,
        elemWeakMult: +(1.6 + lv("weakMult") * 0.2).toFixed(2),
        physWeakMult: +(1.5 + lv("weakMult") * 0.2).toFixed(2),
        breakDmgMult: +(2.2 + lv("breakMult") * 0.45).toFixed(2),
        critChance: Math.min(0.95, 0.22 + lv("crit") * 0.05),
        critMult: +(1.8 + lv("crit") * 0.25).toFixed(2),
        superCritChance: Math.min(0.85, 0.14 + lv("superCrit") * 0.05),
        superCritMult: +(2.2 + lv("superCrit") * 0.40).toFixed(2)
      };
    }

    spawnBoss(stageNum) {
      const idx = (stageNum - 1) % BOSS_ROSTER.length;
      const arch = BOSS_ROSTER[idx];
      const loopTier = Math.floor((stageNum - 1) / BOSS_ROSTER.length);
      const maxHp = Math.round(arch.baseHp * Math.pow(2.3, stageNum - 1));
      const maxTough = Math.round(arch.baseTough * (1 + loopTier * 0.45));

      this.enemyBullets.forEach(b => this.scene3d.removeBulletMesh(b.mesh));
      this.enemyBullets = [];
      this.telegraphs = [];

      this.boss = {
        archetype: arch,
        rosterIdx: idx,
        stage: stageNum,
        x: 0,
        z: -3.6,
        hp: maxHp,
        trailHp: maxHp,
        maxHp,
        tough: maxTough,
        maxTough,
        heatRemain: 0,
        state: "normal",
        breakRemain: 0,
        hitFlash: 0,
        patternTimer: 1.0,
        patternStep: 0,
        spiralAngle: 0
      };

      this.scene3d.buildBossModel(arch);
      this._updateBossHeaderAndCodex();
    }

    _buildStaticDOM() {
      // 1. 底部 4 张带手绘原画插图的技能卡牌
      const deckEl = document.getElementById("cardDeck");
      deckEl.innerHTML = "";
      this.cardEls = SKILL_CARDS.map((card, idx) => {
        const el = document.createElement("div");
        el.className = "skill-card";
        const dotsHtml = card.cost.map(c => `<span class="cost-pip pip-${c}"></span>`).join("");
        el.innerHTML = `
          <div class="card-art-wrap">
            <canvas></canvas>
            <div class="card-cost-row">${dotsHtml}</div>
            <span class="card-key">${idx + 1}</span>
          </div>
          <div class="card-body">
            <div class="card-title">${card.name}</div>
            <div class="card-sub">${card.sub}</div>
          </div>
        `;
        window.AstralArt.paintSkillCardArt(el.querySelector("canvas"), card.id);
        el.addEventListener("pointerdown", e => this._onCardPointerDown(e, card, el));
        deckEl.appendChild(el);
        return el;
      });

      // 2. 三色驱策圣印
      ["fire", "ice", "wind"].forEach(elemKey => {
        document.getElementById(`drive-${elemKey}`).addEventListener("pointerdown", e => {
          e.preventDefault();
          e.stopPropagation();
          this.sfx.unlock();
          this.executeDrive(elemKey);
        });
      });

      // 3. 按钮绑定
      document.getElementById("btnRoll").addEventListener("pointerdown", e => {
        e.preventDefault();
        e.stopPropagation();
        this.sfx.unlock();
        this.tryTriggerRoll(Math.sin(this.hero.facing), Math.cos(this.hero.facing));
      });
      document.getElementById("btnUpgradeToggle").addEventListener("pointerdown", e => {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById("upgradeDrawer").classList.toggle("open");
        this.refreshUpgradeDOM();
      });
      document.getElementById("btnCloseDrawer").addEventListener("pointerdown", e => {
        e.preventDefault();
        document.getElementById("upgradeDrawer").classList.remove("open");
      });
      document.getElementById("btnMute").addEventListener("pointerdown", e => {
        e.preventDefault();
        this.sfx.muted = !this.sfx.muted;
        e.currentTarget.style.opacity = this.sfx.muted ? "0.4" : "1";
      });

      // 4. 增量强化条目
      const listEl = document.getElementById("upgradeList");
      listEl.innerHTML = "";
      this.upgRowEls = UPGRADES.map(u => {
        const row = document.createElement("div");
        row.className = "upg-row";
        row.innerHTML = `
          <div>
            <div class="upg-name"><span>${u.name}</span><span class="u-lv">Lv.0</span></div>
            <div class="upg-desc">${u.desc}</div>
          </div>
          <button class="upg-buy-btn" type="button">25</button>
        `;
        const btn = row.querySelector(".upg-buy-btn");
        btn.addEventListener("pointerdown", e => {
          e.preventDefault();
          e.stopPropagation();
          this.sfx.unlock();
          this.buyUpgrade(u.id);
        });
        listEl.appendChild(row);
        return { u, lvEl: row.querySelector(".u-lv"), btn };
      });
    }

    _bindInputs() {
      window.addEventListener("keydown", e => {
        this.sfx.unlock();
        const k = e.key.toLowerCase();
        this.keys[k] = true;
        if (k === " " || k === "shift") {
          e.preventDefault();
          const kb = this._getKeyboardDir();
          const dx = (kb.vx || kb.vz) ? kb.vx : Math.sin(this.hero.facing);
          const dz = (kb.vx || kb.vz) ? kb.vz : Math.cos(this.hero.facing);
          this.tryTriggerRoll(dx, dz);
        } else if (["1", "2", "3", "4"].includes(k)) {
          const card = SKILL_CARDS[parseInt(k, 10) - 1];
          if (card && this.canAffordCard(card)) {
            this.castSkillCard(card, { x: this.boss.x, y: 0, z: this.boss.z });
          }
        }
      });
      window.addEventListener("keyup", e => {
        this.keys[e.key.toLowerCase()] = false;
      });

      const pad = this.stageEl;
      pad.addEventListener("pointerdown", e => {
        if (this.cardDrag) return;
        this.sfx.unlock();
        this.touchMove = {
          active: true,
          id: e.pointerId,
          sx: e.clientX,
          sy: e.clientY,
          cx: e.clientX,
          cy: e.clientY,
          t0: performance.now(),
          flicked: false
        };
        this._showJoystick(e.clientX, e.clientY, e.clientX, e.clientY, true);
      });

      window.addEventListener("pointermove", e => {
        if (this.cardDrag && e.pointerId === this.cardDrag.pointerId) {
          const deckRect = document.querySelector(".grimoire-deck").getBoundingClientRect();
          this.cardDrag.cancelled = e.clientY > deckRect.top + 8;
          this.cardDrag.groundPos = this.scene3d.screenToGround(e.clientX, e.clientY);
          const banner = document.getElementById("aimHintBanner");
          banner.textContent = this.cardDrag.cancelled
            ? "⬇ 松手取消施放（不消耗元素珠）"
            : `0.12× 慢速瞄准 · 【${this.cardDrag.card.name}】松手施放`;
          banner.classList.toggle("cancel", this.cardDrag.cancelled);
          return;
        }

        if (this.touchMove.active && e.pointerId === this.touchMove.id) {
          this.touchMove.cx = e.clientX;
          this.touchMove.cy = e.clientY;
          const dx = e.clientX - this.touchMove.sx;
          const dy = e.clientY - this.touchMove.sy;
          const dist = Math.hypot(dx, dy);
          const elapsed = performance.now() - this.touchMove.t0;

          if (!this.touchMove.flicked && elapsed < 165 && dist > 28 && (dist / Math.max(12, elapsed)) > 0.40) {
            this.touchMove.flicked = true;
            this.tryTriggerRoll(dx / dist, dy / dist);
          }
          this._showJoystick(this.touchMove.sx, this.touchMove.sy, e.clientX, e.clientY, true);
        }
      });

      const endPointer = e => {
        if (this.cardDrag && e.pointerId === this.cardDrag.pointerId) {
          const { card, groundPos, cancelled, el } = this.cardDrag;
          el.classList.remove("dragging");
          this.cardDrag = null;
          this.setBulletTime(false);
          this.scene3d.updateAimVisual(null);
          if (!cancelled && this.canAffordCard(card)) {
            this.castSkillCard(card, groundPos);
          }
          return;
        }
        if (this.touchMove.active && e.pointerId === this.touchMove.id) {
          this.touchMove.active = false;
          this._showJoystick(0, 0, 0, 0, false);
        }
      };
      window.addEventListener("pointerup", endPointer);
      window.addEventListener("pointercancel", endPointer);
    }

    _showJoystick(sx, sy, cx, cy, show) {
      const base = document.getElementById("joyBase");
      const knob = document.getElementById("joyKnob");
      if (!show) {
        base.style.opacity = "0";
        return;
      }
      const r = this.stageEl.getBoundingClientRect();
      let dx = cx - sx, dy = cy - sy;
      const d = Math.hypot(dx, dy);
      if (d > 34) { dx = (dx / d) * 34; dy = (dy / d) * 34; }
      base.style.opacity = "1";
      base.style.left = `${sx - r.left}px`;
      base.style.top = `${sy - r.top}px`;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    }

    _onCardPointerDown(e, card, el) {
      e.preventDefault();
      e.stopPropagation();
      this.sfx.unlock();
      if (!this.canAffordCard(card)) {
        this.spawnPopup2D(this.hero.x, 1.9, this.hero.z, "元素珠不足（点右侧驱策洗牌！）", "#cbd5e1", 12);
        return;
      }
      const defaultPos = card.aimType === "self"
        ? { x: this.hero.x, y: 0, z: this.hero.z }
        : { x: this.boss.x, y: 0, z: this.boss.z };

      el.classList.add("dragging");
      this.cardDrag = { card, el, pointerId: e.pointerId, groundPos: defaultPos, cancelled: false };
      this.setBulletTime(true);
      const banner = document.getElementById("aimHintBanner");
      banner.textContent = `0.12× 慢速瞄准 · 【${card.name}】拖入战场松手施放`;
      banner.classList.remove("cancel");
    }

    setBulletTime(flag) {
      this.bulletTime = flag;
      document.getElementById("phone").classList.toggle("bullet-time", flag);
      document.getElementById("aimHintBanner").classList.toggle("show", flag);
    }

    countOrbs() {
      const c = { fire: 0, ice: 0, wind: 0 };
      this.orbs.forEach(k => { c[k] = (c[k] || 0) + 1; });
      return c;
    }

    canAffordCard(card) {
      const have = this.countOrbs();
      const need = {};
      card.cost.forEach(k => { need[k] = (need[k] || 0) + 1; });
      return Object.entries(need).every(([k, n]) => (have[k] || 0) >= n);
    }

    consumeCardOrbs(card) {
      card.cost.forEach(req => {
        const idx = this.orbs.indexOf(req);
        if (idx !== -1) this.orbs.splice(idx, 1);
      });
      this.refreshOrbAndCardDOM();
    }

    gainOrb(forcedElem = null) {
      const cap = this.stats().orbCap;
      if (this.orbs.length >= cap) return false;
      let picked = forcedElem;
      if (!picked) {
        const w = { fire: 1, ice: 1, wind: 1 };
        if (this.hero.driveShield && this.hero.driveShield.remain > 0) {
          w[this.hero.driveShield.elem] = 0.16;
        }
        let r = Math.random() * (w.fire + w.ice + w.wind);
        for (const [k, val] of Object.entries(w)) {
          if (r < val) { picked = k; break; }
          r -= val;
        }
      }
      this.orbs.push(picked || "fire");
      this.sfx.orb();
      this.refreshOrbAndCardDOM();
      return true;
    }

    executeDrive(elemKey) {
      const before = this.orbs.length;
      this.orbs = this.orbs.filter(o => o !== elemKey);
      const eaten = before - this.orbs.length;
      if (eaten <= 0) return;

      const info = ELEMS[elemKey];
      const reduction = Math.min(75, 22 + eaten * 9);
      const dur = 7.5 + eaten * 1.2;
      this.hero.driveShield = { elem: elemKey, reduction, remain: dur, colorHex: info.hex };
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + Math.round(this.hero.maxHp * 0.04 * eaten));

      this.sfx.drive();
      this.scene3d.spawnRingShockwave(this.hero.x, this.hero.z, 2.5, info.hex, 0.35);
      this.spawnPopup2D(this.hero.x, 2.2, this.hero.z, `驱策${info.name}×${eaten} · 减伤${reduction}%`, info.color, 13);
      this._pushFeed(`驱策吞噬 ${eaten} 颗${info.name}珠，开启${info.name}障壁`, "normal");
      this.refreshOrbAndCardDOM();
    }

    castSkillCard(card, targetPos) {
      this.consumeCardOrbs(card);

      if (card.id === "frost_blade") {
        this.hero.weaponEnchant = { elem: "ice", phys: "穿刺", remain: 11.0, colorHex: 0x4cc9ff };
        this.sfx.drive();
        this.scene3d.spawnRingShockwave(this.hero.x, this.hero.z, 2.8, 0x4cc9ff, 0.4);
        this.spawnPopup2D(this.hero.x, 2.3, this.hero.z, "寒霜武器附魔 (11s)", "#bae6fd", 14.5);
        this._pushFeed("激活【寒霜武器】高速穿刺附魔", "normal");
        return;
      }

      if (card.id === "blazing_gale") {
        const ang = Math.atan2(targetPos.z - this.hero.z, targetPos.x - this.hero.x);
        this.hero.facing = Math.PI / 2 - ang;
        this.scene3d.spawnFireTornadoVFX(this.hero, ang, card.radius);
        this.scene3d.kickShake(0.32, 0.25);
        if (Math.hypot(this.boss.x - this.hero.x, this.boss.z - this.hero.z) <= card.radius + 1.9) {
          this.applyHitToBoss({
            mult: card.mult, elem: card.elem, phys: card.phys,
            breakPow: card.breakPow, inflictHeat: card.inflictHeat, isSkill: true, label: card.name
          });
        }
        return;
      }

      if (card.id === "frostfire_lotus") {
        this.scene3d.spawnIceSpikesVFX(targetPos.x, targetPos.z, card.radius);
        this.scene3d.kickShake(0.38, 0.3);
        if (Math.hypot(this.boss.x - targetPos.x, this.boss.z - targetPos.z) <= card.radius + 1.7) {
          this.applyHitToBoss({
            mult: card.mult * 0.55, elem: "ice", phys: "穿刺",
            breakPow: card.breakPow * 0.6, inflictHeat: card.inflictHeat, isSkill: true, label: card.name
          });
          setTimeout(() => {
            if (!this.boss) return;
            this.scene3d.spawnRingShockwave(targetPos.x, targetPos.z, card.radius * 1.15, 0xff7a3d, 0.35);
            this.scene3d.spawnBurstParticles(targetPos.x, 1.5, targetPos.z, 0xfb923c, 16);
            if (Math.hypot(this.boss.x - targetPos.x, this.boss.z - targetPos.z) <= card.radius + 2.1) {
              this.applyHitToBoss({
                mult: card.mult * 0.78, elem: "fire", phys: "穿刺",
                breakPow: card.breakPow * 0.55, isSkill: true, label: "冰莲内爆"
              });
            }
          }, 220);
        }
        return;
      }

      if (card.id === "starfall_cataclysm") {
        this.scene3d.kickShake(0.45, 0.45);
        for (let i = 0; i < card.hits; i++) {
          setTimeout(() => {
            const ox = targetPos.x + (Math.random() - 0.5) * (card.radius * 0.88);
            const oz = targetPos.z + (Math.random() - 0.5) * (card.radius * 0.88);
            const col = i % 2 === 0 ? 0xff7a3d : 0x4cc9ff;
            this.scene3d.spawnMeteorDropVFX(ox, oz, col, () => {
              this.scene3d.spawnRingShockwave(ox, oz, 2.5, col, 0.32);
              this.scene3d.spawnBurstParticles(ox, 0.8, oz, 0xfef08a, 10);
              this.scene3d.kickShake(0.32, 0.16);
              if (Math.hypot(this.boss.x - ox, this.boss.z - oz) <= card.radius + 1.8) {
                this.applyHitToBoss({
                  mult: card.mult, elem: i % 2 === 0 ? "fire" : "ice", phys: "打击",
                  breakPow: card.breakPow, bonusCritInBreak: 0.32, isSkill: true, label: "天火陨星"
                });
              }
            });
          }, i * 110);
        }
      }
    }

    applyHitToBoss(hit) {
      const b = this.boss;
      if (!b) return;
      const st = this.stats();
      const arch = b.archetype;

      let elemMult = 1.0;
      if (hit.elem === arch.weakElem) elemMult = st.elemWeakMult;
      else if (hit.elem === arch.resistElem) elemMult = 0.65;

      const physMult = hit.phys === arch.weakPhys ? st.physWeakMult : 1.0;

      if (hit.inflictHeat && b.state === "normal") {
        const wasCold = b.heatRemain <= 0;
        b.heatRemain = Math.max(b.heatRemain, hit.inflictHeat);
        if (wasCold) {
          this.sfx.heat();
          this.spawnPopup2D(b.x, 3.8, b.z, "HEAT 过热易削韧!!", "#ff9b5e", 15);
          this._pushFeed(`${arch.name.split("·")[0]}陷入 HEAT 易削韧态`, "break");
        }
      }

      if (b.state === "normal" && hit.breakPow > 0) {
        let breakDmg = hit.breakPow * st.breakEfficiency;
        if (b.heatRemain > 0) breakDmg *= hit.enchantBoost ? 2.85 : 2.35;
        else if (!hit.isSkill) breakDmg *= 0.38;
        if (elemMult > 1) breakDmg *= 1.35;
        if (physMult > 1) breakDmg *= 1.25;

        b.tough = Math.max(0, b.tough - breakDmg);
        if (b.tough <= 0) {
          b.state = "break";
          b.breakRemain = 6.5;
          b.heatRemain = 0;
          this.hitstop = 0.075;
          this.sfx.breakBoom();
          this.scene3d.kickShake(0.92, 0.82);
          this.scene3d.spawnRingShockwave(b.x, b.z, 6.0, 0xf5b841, 0.55);
          this.enemyBullets.forEach(eb => this.scene3d.removeBulletMesh(eb.mesh));
          this.enemyBullets = [];
          this.spawnPopup2D(b.x, 4.2, b.z, "BREAK 击溃瘫痪!!", "#fef08a", 21, true);
          this._pushFeed(`击穿韧性！BREAK 增伤 ×${st.breakDmgMult} 开启`, "break");
        }
      }

      const breakMult = b.state === "break" ? st.breakDmgMult : 1.0;
      const effCrit = Math.min(1.0, st.critChance + (b.state === "break" && hit.bonusCritInBreak ? hit.bonusCritInBreak : 0));
      const isCrit = Math.random() < effCrit;
      const isSuperCrit = isCrit && (Math.random() < st.superCritChance);

      let critTotal = 1.0;
      if (isCrit) critTotal *= st.critMult;
      if (isSuperCrit) critTotal *= st.superCritMult;

      const dmg = Math.max(1, Math.round(st.baseAtk * hit.mult * elemMult * physMult * breakMult * critTotal * (0.95 + Math.random() * 0.1)));
      b.hp = Math.max(0, b.hp - dmg);
      b.hitFlash = 0.10;
      this.dmgHistory.push({ t: performance.now() / 1000, v: dmg });

      if (dmg > this.maxSingleHit) {
        this.maxSingleHit = dmg;
        document.getElementById("maxHitLabel").textContent = `峰值 ${this.formatNum(dmg)}`;
        const sideBest = document.getElementById("sideBestHit");
        if (sideBest) sideBest.textContent = this.formatNum(dmg);
      }

      this._flashMultiplierChips({
        elem: elemMult > 1, phys: physMult > 1, brk: breakMult > 1, crit: isCrit, scrit: isSuperCrit
      }, st, hit.mult);

      const jx = b.x + (Math.random() - 0.5) * 1.8;
      const jz = b.z + (Math.random() - 0.5) * 1.1;
      if (isSuperCrit) {
        this.sfx.superCrit();
        this.hitstop = Math.max(this.hitstop, 0.035);
        this.scene3d.kickShake(0.42, 0.18);
        this.spawnPopup2D(jx, 3.5, jz, `超暴击 ${this.formatNum(dmg)} !!!`, "#fef08a", 20.5, true);
        this._pushFeed(`${hit.label || "普攻"} 超暴击 ${this.formatNum(dmg)}!`, "super");
      } else if (isCrit) {
        this.sfx.crit();
        this.spawnPopup2D(jx, 3.0, jz, `暴击 ${this.formatNum(dmg)}!`, "#fb923c", 15);
      } else {
        this.spawnPopup2D(jx, 2.5, jz, this.formatNum(dmg), elemMult > 1 ? "#bae6fd" : "#f1f5f9", 12.5);
      }

      if (b.hp <= 0) {
        const reward = Math.round(48 * Math.pow(1.58, this.stageIndex - 1));
        this.gold += reward;
        this.sfx.breakBoom();
        this.scene3d.spawnBurstParticles(b.x, 2.2, b.z, 0xf5b841, 28);
        this.spawnPopup2D(b.x, 4.0, b.z, `讨伐成功 +${this.formatNum(reward)} 金币`, "#4ade80", 17.5, true);
        this._pushFeed(`讨伐第 ${this.stageIndex} 阶成功，赏金 +${this.formatNum(reward)}`, "super");
        this.stageIndex++;
        this.spawnBoss(this.stageIndex);
        this.refreshUpgradeDOM();
      }
    }

    tryTriggerRoll(dx, dz) {
      if (this.hero.rolling > 0 || this.hero.rollCd > 0) return;
      const len = Math.hypot(dx, dz) || 1;
      this.hero.rollVx = (dx / len) * 16.5;
      this.hero.rollVz = (dz / len) * 16.5;
      this.hero.facing = Math.atan2(dx, dz);
      this.hero.rolling = this.hero.rollDur;
      this.hero.invuln = this.hero.rollDur + 0.08;
      this.hero.rollCd = this.stats().rollCooldown;
      this.sfx.roll();
    }

    _getKeyboardDir() {
      let vx = 0, vz = 0;
      if (this.keys["w"] || this.keys["arrowup"]) vz -= 1;
      if (this.keys["s"] || this.keys["arrowdown"]) vz += 1;
      if (this.keys["a"] || this.keys["arrowleft"]) vx -= 1;
      if (this.keys["d"] || this.keys["arrowright"]) vx += 1;
      const l = Math.hypot(vx, vz);
      return l > 0 ? { vx: vx / l, vz: vz / l } : { vx: 0, vz: 0 };
    }

    _stepBossAI(dt, nowSec) {
      const b = this.boss;
      if (!b) return;
      if (b.hitFlash > 0) b.hitFlash -= dt;

      if (b.state === "break") {
        b.breakRemain -= dt;
        if (b.breakRemain <= 0) {
          b.state = "normal";
          b.tough = b.maxTough;
          this.spawnPopup2D(b.x, 3.4, b.z, "韧性恢复", "#cbd5e1", 12);
        }
        return;
      }

      if (b.heatRemain > 0) b.heatRemain = Math.max(0, b.heatRemain - dt);

      const tx = Math.sin(nowSec * 0.72) * 2.8;
      const tz = -3.8 + Math.cos(nowSec * 0.52) * 1.2;
      b.x += (tx - b.x) * Math.min(1, dt * 1.5);
      b.z += (tz - b.z) * Math.min(1, dt * 1.5);

      b.patternTimer -= dt;
      if (b.patternTimer <= 0) {
        b.patternStep++;
        const style = b.archetype.style;
        if (style === "golem") {
          if (b.patternStep % 3 !== 0) {
            const n = 10, off = (b.patternStep % 2) * (Math.PI / n);
            for (let i = 0; i < n; i++) {
              const a = off + (i / n) * Math.PI * 2;
              this._fireEnemyBullet(b.x, b.z, Math.cos(a) * 5.6, Math.sin(a) * 5.6, "fire", 0xff7a3d, 0.28);
            }
            b.patternTimer = 1.45;
          } else {
            const hx = this.hero.x, hz = this.hero.z;
            this.scene3d.spawnGroundTelegraph(hx, hz, 2.8, 1.05);
            this.telegraphs.push({ x: hx, z: hz, r: 2.8, remain: 1.05, elem: "fire", colorHex: 0xff7a3d });
            b.patternTimer = 1.65;
          }
        } else if (style === "prism") {
          for (let arm = 0; arm < 4; arm++) {
            const a = b.spiralAngle + (arm * Math.PI) / 2;
            this._fireEnemyBullet(b.x, b.z, Math.cos(a) * 6.5, Math.sin(a) * 6.5, "ice", 0x4cc9ff, 0.25);
          }
          b.spiralAngle += 0.36;
          if (b.patternStep % 5 === 0) {
            const aim = Math.atan2(this.hero.z - b.z, this.hero.x - b.x);
            [-0.24, 0, 0.24].forEach(da => {
              this._fireEnemyBullet(b.x, b.z, Math.cos(aim + da) * 7.8, Math.sin(aim + da) * 7.8, "ice", 0xe0f2fe, 0.3);
            });
          }
          b.patternTimer = 0.50;
        } else {
          const aim = Math.atan2(this.hero.z - b.z, this.hero.x - b.x);
          for (let k = -2; k <= 2; k++) {
            const a = aim + k * 0.22;
            this._fireEnemyBullet(b.x, b.z, Math.cos(a) * 7.5, Math.sin(a) * 7.5, "wind", 0x4ade9a, 0.26);
          }
          if (b.patternStep % 2 === 0) {
            const hx = this.hero.x, hz = this.hero.z;
            this.scene3d.spawnGroundTelegraph(hx, hz, 2.5, 0.92);
            this.telegraphs.push({ x: hx, z: hz, r: 2.5, remain: 0.92, elem: "wind", colorHex: 0x4ade9a });
          }
          b.patternTimer = 1.18;
        }
      }
    }

    _fireEnemyBullet(x, z, vx, vz, elem, colorHex, r = 0.28) {
      const mesh = this.scene3d.createBulletMesh(colorHex, r, true);
      mesh.position.set(x, 0.9, z);
      this.enemyBullets.push({ x, z, vx, vz, r, elem, mesh, grazed: false });
    }

    _damageHero(rawAmount, elem) {
      if (this.hero.invuln > 0) return;
      let mult = 1.0;
      if (this.hero.driveShield && this.hero.driveShield.remain > 0) {
        const red = this.hero.driveShield.elem === elem
          ? this.hero.driveShield.reduction
          : this.hero.driveShield.reduction * 0.45;
        mult = 1 - red / 100;
      }
      const dmg = Math.max(8, Math.round(rawAmount * mult));
      this.hero.hp = Math.max(0, this.hero.hp - dmg);
      this.hero.invuln = 0.35;
      this.scene3d.kickShake(0.30, 0);
      this.spawnPopup2D(this.hero.x, 1.9, this.hero.z, `-${dmg}`, "#fb7185", 13);

      if (this.hero.hp <= 0) {
        this.hero.hp = this.hero.maxHp;
        this.spawnPopup2D(this.hero.x, 2.5, this.hero.z, "星盘回溯 · 重战本阶", "#7dd3fc", 14);
        this.spawnBoss(this.stageIndex);
      }
    }

    loop(now) {
      const rawDt = Math.min(0.05, (now - this.lastNow) / 1000);
      this.lastNow = now;
      const nowSec = now / 1000;

      if (this.hitstop > 0) {
        this.hitstop -= rawDt;
        this.scene3d.stepAndRender(0, rawDt * 0.2, nowSec, this);
        this._stepPopups2D(rawDt);
        requestAnimationFrame(t => this.loop(t));
        return;
      }

      const dt = rawDt * (this.bulletTime ? 0.12 : 1.0);
      const st = this.stats();

      if (this.hero.rollCd > 0) this.hero.rollCd = Math.max(0, this.hero.rollCd - dt);
      if (this.hero.invuln > 0) this.hero.invuln = Math.max(0, this.hero.invuln - rawDt);
      if (this.hero.dodgeOrbCd > 0) this.hero.dodgeOrbCd = Math.max(0, this.hero.dodgeOrbCd - rawDt);

      if (this.hero.rolling > 0) {
        this.hero.rolling -= rawDt;
        this.hero.x += this.hero.rollVx * rawDt;
        this.hero.z += this.hero.rollVz * rawDt;
        if (Math.random() < 0.55) {
          this.scene3d.spawnRollAfterimage(this.hero.x, this.hero.z, this.hero.facing);
        }
      } else {
        let mx = 0, mz = 0;
        const kb = this._getKeyboardDir();
        if (kb.vx || kb.vz) {
          mx = kb.vx; mz = kb.vz;
        } else if (this.touchMove.active && !this.touchMove.flicked) {
          const dx = this.touchMove.cx - this.touchMove.sx;
          const dy = this.touchMove.cy - this.touchMove.sy;
          const dist = Math.hypot(dx, dy);
          if (dist > 8) {
            const th = Math.min(1, dist / 34);
            mx = (dx / dist) * th;
            mz = (dy / dist) * th;
          }
        }
        this.hero.moving = !!(mx || mz);
        if (this.hero.moving) {
          this.hero.x += mx * st.moveSpeed * dt;
          this.hero.z += mz * st.moveSpeed * dt;
        }
        if (this.boss) {
          this.hero.facing = Math.atan2(this.boss.x - this.hero.x, this.boss.z - this.hero.z);
        }
      }

      this.hero.x = Math.max(-BOUNDS.x, Math.min(BOUNDS.x, this.hero.x));
      this.hero.z = Math.max(-BOUNDS.z, Math.min(BOUNDS.z, this.hero.z));
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 18 * dt);

      if (this.hero.weaponEnchant) {
        this.hero.weaponEnchant.remain -= dt;
        if (this.hero.weaponEnchant.remain <= 0) this.hero.weaponEnchant = null;
      }
      if (this.hero.driveShield) {
        this.hero.driveShield.remain -= dt;
        if (this.hero.driveShield.remain <= 0) this.hero.driveShield = null;
      }

      if (this.boss && this.hero.rolling <= 0) {
        this.hero.atkTimer += dt;
        const interval = 1 / st.atkRate;
        if (this.hero.atkTimer >= interval) {
          this.hero.atkTimer -= interval;
          const ench = this.hero.weaponEnchant;
          const mesh = this.scene3d.createBulletMesh(ench ? ench.colorHex : 0xfef3c7, ench ? 0.24 : 0.18, false);
          mesh.position.set(this.hero.x, 1.15, this.hero.z);
          this.playerBullets.push({ x: this.hero.x, z: this.hero.z, enchant: ench ? { ...ench } : null, mesh });
        }
      }

      for (let i = this.playerBullets.length - 1; i >= 0; i--) {
        const pb = this.playerBullets[i];
        if (!this.boss) break;
        const dx = this.boss.x - pb.x, dz = this.boss.z - pb.z;
        const dist = Math.hypot(dx, dz);
        const step = 22 * dt;
        if (dist <= step + 1.35) {
          this.scene3d.removeBulletMesh(pb.mesh);
          this.playerBullets.splice(i, 1);
          if (Math.random() < st.orbChance) this.gainOrb();
          const ench = pb.enchant;
          this.applyHitToBoss({
            mult: ench ? 1.48 : 1.0,
            elem: ench ? ench.elem : null,
            phys: ench ? ench.phys : "打击",
            breakPow: ench ? 11 : 6.5,
            enchantBoost: !!ench,
            isSkill: false,
            label: ench ? "寒霜穿刺" : "魔弹"
          });
        } else {
          pb.x += (dx / dist) * step;
          pb.z += (dz / dist) * step;
          pb.mesh.position.set(pb.x, 1.15, pb.z);
        }
      }

      this._stepBossAI(dt, nowSec);

      for (let i = this.telegraphs.length - 1; i >= 0; i--) {
        const tg = this.telegraphs[i];
        tg.remain -= dt;
        if (tg.remain <= 0) {
          this.telegraphs.splice(i, 1);
          this.scene3d.spawnRingShockwave(tg.x, tg.z, tg.r, tg.colorHex, 0.35);
          this.scene3d.spawnBurstParticles(tg.x, 0.6, tg.z, tg.colorHex, 14);
          if (Math.hypot(this.hero.x - tg.x, this.hero.z - tg.z) <= tg.r) {
            if (this.hero.rolling > 0) this._rewardPerfectDodge();
            else this._damageHero(210, tg.elem);
          }
        }
      }

      for (let i = this.enemyBullets.length - 1; i >= 0; i--) {
        const eb = this.enemyBullets[i];
        eb.x += eb.vx * dt;
        eb.z += eb.vz * dt;
        eb.mesh.position.set(eb.x, 0.9, eb.z);

        if (Math.hypot(eb.x - this.hero.x, eb.z - this.hero.z) <= eb.r + 0.46) {
          if (this.hero.rolling > 0) {
            if (!eb.grazed) { eb.grazed = true; this._rewardPerfectDodge(); }
          } else {
            this.scene3d.removeBulletMesh(eb.mesh);
            this.enemyBullets.splice(i, 1);
            this._damageHero(135, eb.elem);
            continue;
          }
        }
        if (Math.abs(eb.x) > BOUNDS.x + 2 || Math.abs(eb.z) > BOUNDS.z + 2.5) {
          this.scene3d.removeBulletMesh(eb.mesh);
          this.enemyBullets.splice(i, 1);
        }
      }

      if (this.cardDrag && !this.cardDrag.cancelled) {
        this.scene3d.updateAimVisual(this.cardDrag.card, this.hero, this.cardDrag.groundPos, nowSec);
      } else {
        this.scene3d.updateAimVisual(null);
      }

      this._stepTelemetry(rawDt, nowSec);
      this._syncRealtimeBars(rawDt);
      this._stepPopups2D(rawDt);
      this.scene3d.stepAndRender(dt, rawDt, nowSec, this);

      requestAnimationFrame(t => this.loop(t));
    }

    _rewardPerfectDodge() {
      if (this.hero.dodgeOrbCd > 0) return;
      this.hero.dodgeOrbCd = 0.45;
      this.gainOrb();
      this.spawnPopup2D(this.hero.x, 2.2, this.hero.z, "极限闪避 +1珠!", "#7dd3fc", 14);
    }

    _updateBossHeaderAndCodex() {
      const b = this.boss;
      const arch = b.archetype;
      document.getElementById("stageBadge").textContent = `第 ${b.stage} 阶`;
      document.getElementById("bossName").textContent = arch.name;
      const we = document.getElementById("weakElemTag");
      we.textContent = `弱${ELEMS[arch.weakElem].name}`;
      we.className = `w-tag tag-${arch.weakElem}`;
      document.getElementById("weakPhysTag").textContent = `弱${arch.weakPhys}`;

      // 更新左翼圣殿图鉴
      const pCanvas = document.getElementById("bossPortrait");
      if (pCanvas) {
        window.AstralArt.paintBossPortrait(pCanvas, arch.style);
        document.getElementById("loreCode").textContent = arch.code;
        document.getElementById("loreName").textContent = arch.name;
        document.getElementById("loreDesc").textContent = arch.lore;
      }

      const rList = document.getElementById("rosterList");
      if (rList) {
        rList.innerHTML = BOSS_ROSTER.map((item, i) => `
          <div class="roster-item ${i === b.rosterIdx ? "current" : ""}">
            <span>0${i + 1} · ${item.name}</span>
            <span>弱${ELEMS[item.weakElem].name}/${item.weakPhys}</span>
          </div>
        `).join("");
      }
    }

    _stepTelemetry(rawDt, nowSec) {
      this.dpsSampleTimer += rawDt;
      if (this.dpsSampleTimer < 0.32) return;
      this.dpsSampleTimer = 0;

      const cutoff = nowSec - 2.0;
      this.dmgHistory = this.dmgHistory.filter(h => h.t >= cutoff);
      const dps = Math.round(this.dmgHistory.reduce((s, h) => s + h.v, 0) / 2.0);
      this.dpsSamples.shift();
      this.dpsSamples.push(dps);

      const dpsEl = document.getElementById("dpsReadout");
      if (dpsEl) dpsEl.textContent = this.formatNum(dps);

      const chart = document.getElementById("dpsChart");
      if (chart) {
        const g = chart.getContext("2d");
        const w = chart.width, h = chart.height;
        g.clearRect(0, 0, w, h);
        const peak = Math.max(100, ...this.dpsSamples);
        g.beginPath();
        this.dpsSamples.forEach((v, idx) => {
          const x = (idx / (this.dpsSamples.length - 1)) * w;
          const y = h - 4 - (v / peak) * (h - 10);
          idx === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
        });
        g.strokeStyle = "#f5b841";
        g.lineWidth = 2;
        g.stroke();
        g.lineTo(w, h);
        g.lineTo(0, h);
        g.closePath();
        const fill = g.createLinearGradient(0, 0, 0, h);
        fill.addColorStop(0, "rgba(245, 184, 65, 0.36)");
        fill.addColorStop(1, "rgba(245, 184, 65, 0)");
        g.fillStyle = fill;
        g.fill();
      }
    }

    _pushFeed(text, kind) {
      this.logs.unshift({ text, kind });
      if (this.logs.length > 4) this.logs.pop();
      const el = document.getElementById("battleFeed");
      if (!el) return;
      el.innerHTML = this.logs.map(l => `<div class="feed-line ${l.kind}"><span>${l.text}</span></div>`).join("");
    }

    _syncRealtimeBars(rawDt) {
      const b = this.boss;
      if (b) {
        b.trailHp += (b.hp - b.trailHp) * Math.min(1, rawDt * 4.5);
        document.getElementById("bossHpFill").style.width = `${(b.hp / b.maxHp * 100).toFixed(1)}%`;
        document.getElementById("bossHpTrail").style.width = `${(b.trailHp / b.maxHp * 100).toFixed(1)}%`;
        document.getElementById("bossHpNum").textContent = `${this.formatNum(b.hp)} / ${this.formatNum(b.maxHp)}`;

        const toughFill = document.getElementById("toughFill");
        const toughTag = document.getElementById("toughTag");
        const toughText = document.getElementById("toughStateText");
        if (b.state === "break") {
          toughFill.style.width = `${(b.breakRemain / 6.5 * 100).toFixed(1)}%`;
          toughFill.className = "tough-fill state-break";
          toughTag.textContent = "击溃";
          toughText.textContent = `×${this.stats().breakDmgMult} (${b.breakRemain.toFixed(1)}s)`;
        } else if (b.heatRemain > 0) {
          toughFill.style.width = `${(b.tough / b.maxTough * 100).toFixed(1)}%`;
          toughFill.className = "tough-fill state-heat";
          toughTag.textContent = "HEAT";
          toughText.textContent = `易削韧 ${b.heatRemain.toFixed(1)}s`;
        } else {
          toughFill.style.width = `${(b.tough / b.maxTough * 100).toFixed(1)}%`;
          toughFill.className = "tough-fill";
          toughTag.textContent = "韧性";
          toughText.textContent = `${Math.ceil(b.tough)} / ${b.maxTough}`;
        }
      }

      document.getElementById("heroHpFill").style.width = `${(this.hero.hp / this.hero.maxHp * 100).toFixed(1)}%`;
      document.getElementById("heroHpLabel").textContent = `HP ${Math.ceil(this.hero.hp)}`;
      document.getElementById("goldAmount").textContent = this.formatNum(this.gold);

      const rollBtn = document.getElementById("btnRoll");
      if (this.hero.rollCd > 0.05) {
        rollBtn.classList.add("cooling");
        rollBtn.textContent = `${this.hero.rollCd.toFixed(1)}s`;
      } else {
        rollBtn.classList.remove("cooling");
        rollBtn.textContent = "翻滚";
      }

      const enchPill = document.getElementById("enchantPill");
      if (this.hero.weaponEnchant) {
        enchPill.style.display = "inline-block";
        enchPill.textContent = `冰剑 ${this.hero.weaponEnchant.remain.toFixed(1)}s`;
      } else {
        enchPill.style.display = "none";
      }
      const shPill = document.getElementById("shieldPill");
      if (this.hero.driveShield) {
        const info = ELEMS[this.hero.driveShield.elem];
        shPill.style.display = "inline-block";
        shPill.style.borderColor = info.color;
        shPill.textContent = `${info.name}盾-${this.hero.driveShield.reduction}%`;
      } else {
        shPill.style.display = "none";
      }
    }

    refreshOrbAndCardDOM() {
      const cap = this.stats().orbCap;
      const counts = this.countOrbs();
      document.getElementById("orbCountLabel").textContent = `${this.orbs.length} / ${cap}`;

      const track = document.getElementById("orbTrack");
      track.innerHTML = "";
      for (let i = 0; i < cap; i++) {
        const slot = document.createElement("span");
        const o = this.orbs[i];
        slot.className = o ? `orb-bead bead-${o}` : "orb-bead empty";
        track.appendChild(slot);
      }

      ["fire", "ice", "wind"].forEach(k => {
        const btn = document.getElementById(`drive-${k}`);
        btn.querySelector(".d-cnt").textContent = counts[k] || 0;
        btn.classList.toggle("ready", (counts[k] || 0) > 0);
      });

      SKILL_CARDS.forEach((card, idx) => {
        const el = this.cardEls[idx];
        const tempCounts = { ...counts };
        const pips = el.querySelectorAll(".cost-pip");
        let allMet = true;
        card.cost.forEach((req, pIdx) => {
          if ((tempCounts[req] || 0) > 0) {
            tempCounts[req]--;
            pips[pIdx].classList.add("met");
          } else {
            allMet = false;
            pips[pIdx].classList.remove("met");
          }
        });
        el.classList.toggle("ready", allMet);
      });
    }

    _flashMultiplierChips(flags, st, skillMult) {
      const setChip = (id, valStr, lit) => {
        const el = document.getElementById(id);
        el.querySelector(".mv").textContent = valStr;
        if (lit) {
          el.classList.add("lit");
          clearTimeout(el._t);
          el._t = setTimeout(() => el.classList.remove("lit"), 260);
        }
      };
      setChip("mc-skill", `${skillMult.toFixed(1)}×`, skillMult > 1.2);
      setChip("mc-elem", `${st.elemWeakMult}×`, flags.elem);
      setChip("mc-phys", `${st.physWeakMult}×`, flags.phys);
      setChip("mc-break", `${st.breakDmgMult}×`, flags.brk);
      const critVal = flags.scrit ? `${(st.critMult * st.superCritMult).toFixed(1)}×` : `${st.critMult}×`;
      setChip("mc-crit", critVal, flags.crit);
      document.getElementById("mc-crit").classList.toggle("super-lit", flags.scrit);
    }

    getUpgradeCost(u) {
      return Math.round(u.baseCost * Math.pow(u.costScale, u.lv));
    }

    buyUpgrade(id) {
      const u = this.upgMap[id];
      if (!u || u.lv >= u.maxLv) return;
      const cost = this.getUpgradeCost(u);
      if (this.gold < cost) return;
      this.gold -= cost;
      u.lv++;
      this.sfx.orb();
      this.refreshOrbAndCardDOM();
      this.refreshUpgradeDOM();
    }

    refreshUpgradeDOM() {
      document.getElementById("goldAmount").textContent = this.formatNum(this.gold);
      let canBuyAny = false;
      this.upgRowEls.forEach(({ u, lvEl, btn }) => {
        lvEl.textContent = u.lv >= u.maxLv ? "MAX" : `Lv.${u.lv}`;
        if (u.lv >= u.maxLv) {
          btn.textContent = "已满";
          btn.disabled = true;
        } else {
          const c = this.getUpgradeCost(u);
          btn.textContent = `💰 ${this.formatNum(c)}`;
          btn.disabled = this.gold < c;
          if (this.gold >= c) canBuyAny = true;
        }
      });
      document.getElementById("upgRedDot").style.display = canBuyAny ? "block" : "none";
    }

    spawnPopup2D(wx, wy, wz, text, color, size = 14, mega = false) {
      if (!this.popups) this.popups = [];
      const pt = this.scene3d.worldToScreen(wx, wy, wz);
      const el = document.createElement("div");
      el.className = "dmg-popup" + (mega ? " mega" : "");
      el.style.left = `${pt.x}px`;
      el.style.top = `${pt.y}px`;
      el.style.color = color;
      el.style.fontSize = `${size}px`;
      el.textContent = text;
      document.getElementById("popupLayer").appendChild(el);
      this.popups.push({ el, y: pt.y, life: mega ? 0.95 : 0.68, maxLife: mega ? 0.95 : 0.68 });
    }

    _stepPopups2D(rawDt) {
      if (!this.popups) return;
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const p = this.popups[i];
        p.life -= rawDt;
        p.y -= rawDt * 40;
        if (p.life <= 0) {
          p.el.remove();
          this.popups.splice(i, 1);
        } else {
          p.el.style.top = `${p.y}px`;
          p.el.style.opacity = Math.min(1, (p.life / p.maxLife) * 1.4).toFixed(2);
        }
      }
    }

    formatNum(n) {
      if (n >= 1e8) return (n / 1e8).toFixed(2) + "亿";
      if (n >= 1e4) return (n / 1e4).toFixed(1) + "万";
      return Math.round(n).toLocaleString();
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    window.__GAME__ = new GameApp();
  });
})();
