"use strict";
const Expedition = (() => {
  const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const bounded = (n, min, max) => Math.max(min, Math.min(max, n));
  const storeKey = "astral-coast-vblood-v2";
  const elementNames = ["fire", "ice", "wind"];
  const startOrbs = () => ["fire", "ice", "ice", "wind", "fire", "ice"];

  function read() {
    try { return JSON.parse(localStorage.getItem(storeKey) || "{}") || {}; }
    catch { return {}; }
  }

  function create() {
    const saved = read();
    const bag = {};
    for (const id of Object.keys(Coast.resources)) {
      bag[id] = Math.max(0, Math.floor(Number(saved.bag?.[id]) || 0));
    }
    const defeated = {}, cooldowns = {};
    for (const s of Coast.sites) {
      defeated[s.id] = Math.max(0, Math.floor(Number(saved.defeated?.[s.id]) || 0));
      cooldowns[s.id] = 0; // 重进游戏直接刷满猎物，绝不继承离线傻等冷却！
    }

    // V血首领夺卡解锁状态：开局解锁 0(寒霜附魔) 与 1(燎原焚风)，2与3需首杀西/东V血首领拓印！
    const unlockedSkills = Array.isArray(saved.unlockedSkills)
      ? saved.unlockedSkills
      : [true, true, false, false];
    const worldTier = Math.max(1, Math.floor(Number(saved.worldTier) || 1));
    const bestHit = Math.max(0, Math.floor(Number(saved.bestHit) || 0));

    const state = {
      bag,
      defeated,
      cooldowns,
      unlockedSkills,
      worldTier,
      bestHit,
      drops: [],
      orbs: startOrbs(),
      shots: [],
      pulses: [],
      effects: [],
      events: [],
      banners: [],
      litBuckets: { atk: 0, weak: 0, armor: 0, brk: 0, crit: 0, scrit: 0 },
      shake: 0,
      time: 0,
      aim: null,
      route: [],
      manual: { x: 0, z: 0 },
      suppressed: { fire: 0, ice: 0, wind: 0 },
      running: true,
      tracked: null
    };

    // 真·六大独立乘区指数/高斜率成长公式（彻底干掉 18+2 蚊子腿加法！）
    function stats() {
      const atkMult   = Math.pow(1.16, bag.salt);                       // 盐核：指数攻击增幅乘区
      const armorMult = 1 + bag.bronze * 0.16;                          // 钟髓：独立破甲乘区 + 削韧效率
      const weakMult  = 1.55 + bag.bronze * 0.08;                       // 弱点放大系数
      const breakMult = 2.40 + bag.ember * 0.75;                        // 星火：BREAK 击溃核爆乘区
      const critRate  = Math.min(0.95, 0.22 + bag.pearl * 0.035);       // 潮珠：暴击率
      const critMult  = 1.85 + bag.pearl * 0.12;                        // 暴击伤害
      const sCritRate = Math.min(0.85, 0.14 + bag.pearl * 0.028 + (worldTier - 1) * 0.06); // 超暴击率
      const sCritMult = 2.30 + bag.ember * 0.35;                        // 超暴击叠乘倍率
      const atkRate   = 1 + bag.silk * 0.13;                            // 风羽：攻速倍率
      const orbChance = Math.min(0.96, 0.58 + bag.silk * 0.04);         // 产珠概率
      const maxHp     = Math.round(260 * (1 + bag.bud * 0.22));         // 鹿角：生命与护盾池
      return {
        baseAtk: 180,
        atkMult,
        armorMult,
        weakMult,
        breakMult,
        critRate,
        critMult,
        sCritRate,
        sCritMult,
        atkRate,
        orbChance,
        poiseEff: 1 + bag.bronze * 0.18,
        maxHp
      };
    }

    const p = state.player = {
      ...Coast.spawn,
      hp: stats().maxHp,
      dirX: 0,
      dirZ: -1,
      moving: false,
      inv: 0,
      dodgeCd: 0,
      roll: 0,
      rollCd: 0,
      shotCd: 0,
      orbCd: 0,
      shield: 0,
      shieldTime: 0,
      haste: 0,
      speed: 0,
      enchant: 0
    };

    const opened = () => Coast.sites.filter(s => s.seal).every(s => defeated[s.id] > 0);

    function tierHpScale() {
      return Math.pow(2.4, state.worldTier - 1);
    }

    function resetMob(m) {
      const sc = tierHpScale();
      m.x = m.site.x;
      m.z = m.site.z;
      m.maxHp = Math.round(m.site.hp * sc);
      m.hp = m.maxHp;
      m.maxSt = Math.round(m.site.poise * (1 + (state.worldTier - 1) * 0.35));
      m.st = m.maxSt;
      m.heat = 0;
      m.broken = 0;
      m.flash = 0;
      m.windup = 0;
      m.anim = 0;
      m.aggressive = false;
      m.cd = 0.9;
      m.step = 0;
      m.spiral = 0;
      m.warn = null;
      m.open = 0;
    }

    const mobs = state.mobs = Coast.sites.map((site, i) => {
      const m = { site, phase: i * 0.97, dead: false, dir: i * 2.1 };
      resetMob(m);
      return m;
    });
    const harbor = mobs[0];

    function save() {
      try {
        localStorage.setItem(storeKey, JSON.stringify({
          bag,
          defeated,
          unlockedSkills: state.unlockedSkills,
          worldTier: state.worldTier,
          bestHit: state.bestHit
        }));
      } catch {}
    }

    function resetSave() {
      try { localStorage.removeItem(storeKey); } catch {}
      location.reload();
    }

    function news(text) {
      state.events.push(text);
      if (state.events.length > 4) state.events.shift();
    }

    function pushBanner(title, sub) {
      state.banners.push({ title, sub });
    }

    function fx(kind, x, z, opts = {}) {
      state.effects.push({ kind, x, z, t: 0, life: 0.45, ...opts });
    }

    function move(body, dx, dz, locked = opened()) {
      const x = body.x, z = body.z;
      if (Coast.walkable(x + dx, z + dz, locked)) { body.x += dx; body.z += dz; }
      else if (Coast.walkable(x + dx, z, locked)) body.x += dx;
      else if (Coast.walkable(x, z + dz, locked)) body.z += dz;
      return Math.hypot(body.x - x, body.z - z);
    }

    // 七岛星轨瞬移折跃（彻底消灭无聊跑桥！）
    function warpToZone(zoneId) {
      if (zoneId === "star" && !opened()) {
        news("需先讨伐西岸【守钟巨像】与东岸【白帆领航者】夺取双V血印记方可登临逆星台！");
        return false;
      }
      const pt = Coast.warps[zoneId];
      if (!pt) return false;
      p.x = pt[0];
      p.z = pt[1];
      p.inv = 1.0;
      state.shots = [];
      state.aim = null;
      fx("ring", p.x, p.z, { color: "#7dd3fc", radius: 3.4, life: 0.5 });
      const zName = Coast.islands.find(i => i.id === zoneId)?.name || zoneId;
      news(`⚡ 星轨折跃抵达 · ${zName}`);
      return true;
    }

    function roll() {
      if (!state.running || p.rollCd > 0 || state.aim) return;
      p.roll = 0.26;
      p.inv = 0.34;
      p.rollCd = 1.05;
      fx("ring", p.x, p.z, { color: "#7dd3fc", radius: 1.5 });
    }

    function counts() {
      const c = { fire: 0, ice: 0, wind: 0 };
      state.orbs.forEach(e => c[e]++);
      return c;
    }

    function canCast(i) {
      if (!state.unlockedSkills[i]) return false;
      const c = counts();
      return !!Rift.skills[i] && Rift.skills[i].cost.every(e => --c[e] >= 0);
    }

    function target(range = 11.5) {
      let best = null, bestScore = Infinity;
      for (const m of mobs) {
        if (m.dead) continue;
        const d = dist(m, p);
        if (d > range) continue;
        // 优先索敌正在交战的V血首领
        const score = m.site.isBoss ? d * 0.65 : d;
        if (score < bestScore) { bestScore = score; best = m; }
      }
      return best;
    }

    function begin(i) {
      if (!state.running || !state.unlockedSkills[i]) {
        news(i === 2 ? "🔒 击败西岸【V血·守钟巨像】解锁此卡！" : "🔒 击败东岸【V血·白帆领航者】解锁此卡！");
        return false;
      }
      if (!canCast(i)) return false;
      const t = target(14) || { x: p.x + p.dirX * 5, z: p.z + p.dirZ * 5 };
      state.aim = { i, x: t.x, z: t.z };
      return true;
    }

    function drive(e) {
      if (!state.running || state.aim) return;
      const n = counts()[e];
      if (!n) return;
      state.orbs = state.orbs.filter(o => o !== e);
      state.suppressed[e] = 8.0;
      const st = stats();
      if (e === "ice") { p.shield = Math.round(st.maxHp * 0.14 * n); p.shieldTime = 8 + n; }
      if (e === "fire") { p.haste = 5 + 1.5 * n; p.shield = Math.max(p.shield, Math.round(st.maxHp * 0.06 * n)); p.shieldTime = Math.max(p.shieldTime, 5); }
      if (e === "wind") { p.speed = 5 + 1.5 * n; p.hp = Math.min(st.maxHp, p.hp + Math.round(st.maxHp * 0.05 * n)); }
      fx("ring", p.x, p.z, { color: Rift.colors[e], radius: 2.8 });
      news(`${Rift.elements[e]}驱策 ×${n} · 压低${Rift.elements[e]}珠掉率洗牌`);
    }

    function gainOrb(ignoreCd = false) {
      if (state.orbs.length >= 12) return;
      if (!ignoreCd && (p.orbCd > 0 || Math.random() > stats().orbChance)) return;
      const weights = elementNames.map(e => state.suppressed[e] > 0 ? 0.12 : 1);
      let r = Math.random() * weights.reduce((s, v) => s + v, 0), id = 0;
      while (id < 2 && r >= weights[id]) r -= weights[id++];
      state.orbs.push(elementNames[id]);
      if (!ignoreCd) p.orbCd = 0.22;
    }

    function kill(m) {
      if (m.dead) return;
      const s = m.site, first = !defeated[s.id];
      m.dead = true;
      m.warn = null;
      defeated[s.id]++;
      cooldowns[s.id] = Date.now() + s.respawn * 1000;

      // 击杀额外爆 2 颗元素珠保持爽刷连贯！
      gainOrb(true);
      if (s.isBoss) { gainOrb(true); gainOrb(true); }

      const qty = (s.amount || 1) * state.worldTier;
      state.drops.push({
        x: m.x + (Math.random() - 0.5) * 1.2,
        z: m.z + (Math.random() - 0.5) * 1.2,
        loot: s.loot,
        qty,
        spawnAt: Date.now()
      });
      fx("ring", m.x, m.z, { radius: 2.4 + s.size, color: Coast.resources[s.loot].color, life: 0.55 });

      // V Rising 式 V血首领夺卡仪式！
      if (s.unlockSkill !== undefined && !state.unlockedSkills[s.unlockSkill]) {
        state.unlockedSkills[s.unlockSkill] = true;
        const skName = Rift.skills[s.unlockSkill].name;
        pushBanner(`🩸 V血拓印 · 习得【${skName}】`, opened() ? "双V血齐聚！北堤潮闸已开启，可直取逆星台守夜灯皇！" : "新混珠技能卡已装入底栏！");
      } else if (first && s.seal && opened()) {
        pushBanner("🌊 北堤潮闸轰然开启", "前往最北端【逆星台】讨伐终极V血·守夜灯皇！");
      }

      if (s.type === "warden") {
        state.worldTier++;
        // 刷新在场怪物血量上限迎接新世界阶位
        pushBanner(`👑 守夜灯皇陨落 · 晋升深渊阶 Tier ${state.worldTier}`, `全岛精华掉落翻至 ×${state.worldTier} 倍，乘区无限突破！`);
      }
      save();
    }

    function hit(m, mult, els, type, poise, { heat = false, basic = false } = {}) {
      if (m.dead) return;
      const st = stats();
      const weak = els.includes(m.site.element);
      const phys = type === m.site.impact;
      const isBrk = m.broken > 0;
      const crit = Math.random() < st.critRate;
      const superCrit = crit && (Math.random() < st.sCritRate);

      const mWeak = (weak ? st.weakMult : 1) * (phys ? 1.35 : 1);
      const mBrk  = isBrk ? st.breakMult : 1;
      const mCrit = (crit ? st.critMult : 1) * (superCrit ? st.sCritMult : 1);

      const damage = Math.max(1, Math.round(
        st.baseAtk * mult * st.atkMult * st.armorMult * mWeak * mBrk * mCrit * (0.95 + Math.random() * 0.1)
      ));

      // 记录点亮哪些顶部独立乘区桶
      const nowT = state.time;
      state.litBuckets.atk = nowT + 0.3;
      if (mWeak > 1.01) state.litBuckets.weak = nowT + 0.35;
      if (st.armorMult > 1.01) state.litBuckets.armor = nowT + 0.3;
      if (isBrk) state.litBuckets.brk = nowT + 0.4;
      if (crit) state.litBuckets.crit = nowT + 0.35;
      if (superCrit) state.litBuckets.scrit = nowT + 0.5;

      if (damage > state.bestHit) state.bestHit = damage;

      m.hp = Math.max(0, m.hp - damage);
      m.flash = 0.16;
      m.aggressive = true;

      const fmtDmg = damage >= 1e8 ? (damage / 1e8).toFixed(2) + "亿" : damage >= 1e4 ? (damage / 1e4).toFixed(1) + "万" : damage.toLocaleString();
      if (superCrit) {
        state.shake = Math.max(state.shake, 0.55);
        fx("number", m.x + (Math.random() - .5) * 1.4, m.z, { text: `超暴击 ${fmtDmg} !!!`, color: "#fde047", size: 22, life: 1.05 });
      } else if (crit) {
        fx("number", m.x + (Math.random() - .5) * 1.2, m.z, { text: `暴击 ${fmtDmg}!`, color: "#fb923c", size: 16.5, life: 0.85 });
      } else {
        fx("number", m.x + (Math.random() - .5) * 1.0, m.z, { text: fmtDmg, color: weak ? "#7dd3fc" : "#f8fafc", size: 13.5, life: 0.72 });
      }

      if (!m.hp) { kill(m); return; }

      // HEAT 染色与韧性削减（V血首领与精英的核心博弈！）
      if (m.broken <= 0) {
        if (heat || (!basic && (weak || phys))) {
          const wasCold = m.heat <= 0;
          m.heat = Math.max(m.heat, 8.0);
          if (wasCold && m.site.isBoss) {
            fx("number", m.x, m.z - 0.6, { text: "🔥 HEAT 过热易削韧!", color: "#fb923c", size: 16, life: 0.95 });
          }
        }
        const heatBoost = m.heat > 0 ? (basic && p.enchant > 0 ? 5.5 : 2.8) : (basic ? 0.45 : 1.1);
        m.st -= poise * st.poiseEff * heatBoost;
        if (m.st <= 0) {
          m.st = 0;
          m.broken = 6.5;
          m.heat = 0;
          m.windup = 0;
          m.warn = null;
          state.shake = 0.85;
          state.shots = state.shots.filter(q => q.from !== m.site.id);
          fx("ring", m.x, m.z, { radius: 4.5, color: "#fde047", life: 0.6 });
          fx("number", m.x, m.z, { text: `💥 BREAK 击溃 ×${st.breakMult.toFixed(1)}!!`, color: "#fef08a", size: 21, life: 1.25 });
        }
      }
    }

    function cast(x, z) {
      const aim = state.aim;
      state.aim = null;
      if (!aim || !state.running || !canCast(aim.i)) return;
      const id = aim.i, sk = Rift.skills[id];
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1;
      const ux = dx / d, uz = dz / d, r = Math.min(d, 13);
      x = p.x + ux * r; z = p.z + uz * r;

      sk.cost.forEach(e => state.orbs.splice(state.orbs.indexOf(e), 1));
      if (id === 0) {
        p.enchant = 11.5;
        fx("ring", p.x, p.z, { color: "#38bdf8", radius: 2.2 });
        fx("number", p.x, p.z, { text: "❄️ 寒霜武器附魔", color: "#7dd3fc", size: 15, life: 0.9 });
      } else if (id === 3) {
        state.pulses.push({ x, z, t: 0, left: 6 });
        state.shake = 0.45;
      } else {
        state.shake = 0.32;
        fx(id === 1 ? "fan" : "bolt", p.x, p.z, { X: p.x + ux * (id === 1 ? 9 : 14), Z: p.z + uz * (id === 1 ? 9 : 14), color: sk.tint, life: 0.4 });
        for (const m of mobs) {
          if (m.dead) continue;
          const a = m.x - p.x, b = m.z - p.z, along = a * ux + b * uz, side = Math.abs(a * uz - b * ux);
          if (along >= -0.8 && along < (id === 1 ? 9.2 : 14.2) && side < (id === 1 ? 1.4 + along * 0.68 : 1.85)) {
            hit(m, id === 1 ? 3.4 : 6.2, sk.elements, sk.type, id === 1 ? 26 : (m.heat > 0 ? 62 : 34), { heat: true });
          }
        }
      }
    }

    function rewardDodge() {
      if (p.dodgeCd > 0) return;
      p.dodgeCd = 0.45;
      gainOrb(true);
      fx("number", p.x, p.z, { text: "⚡ 极限闪避 +1珠!", color: "#67e8f9", size: 15, life: 0.85 });
    }

    function hurt(rawPower) {
      if (p.roll > 0) { rewardDodge(); return; }
      if (p.inv > 0) return;
      const scaledPow = Math.round(rawPower * (1 + (state.worldTier - 1) * 0.35));
      const use = Math.min(p.shield, scaledPow);
      p.shield -= use;
      const dmg = Math.max(1, scaledPow - use);
      p.hp -= dmg;
      p.inv = 0.45;
      state.shake = 0.35;
      fx("number", p.x, p.z, { text: "−" + dmg, color: "#fb7185", size: 14.5, life: 0.75 });
      if (p.hp <= 0) {
        p.x = Coast.spawn.x; p.z = Coast.spawn.z;
        p.hp = stats().maxHp; p.inv = 2.0; p.roll = 0; p.shield = 0;
        state.shots = []; state.pulses = []; state.aim = null;
        news("✨ 星火重塑返回长明渡（已获乘区精华100%保留！）");
        save();
      }
    }

    // 强化版怪物与三大 V血首领弹幕库（真正契合 V Rising / 银河破裂者 走位翻滚爽感！）
    function attack(m) {
      const a = Math.atan2(m.warn.x - m.x, m.warn.z - m.z), pat = m.site.pattern;
      m.step++;
      if (pat === "boss_bell") {
        // 守钟巨像：12向双层交错铜钟音波弹幕 + 震地红圈
        const n = 12, off = (m.step % 2) * (Math.PI / n);
        for (let j = 0; j < n; j++) {
          const ang = off + (j * 2 * Math.PI) / n;
          state.shots.push({ x: m.x, z: m.z, dx: Math.sin(ang) * 7.2, dz: Math.cos(ang) * 7.2, life: 2.6, from: m.site.id, power: m.site.power });
        }
        fx("ring", m.warn.x, m.warn.z, { radius: 3.1, color: "#fb923c" });
        if (dist(m.warn, p) < 3.1) hurt(m.site.power);
        m.cd = 1.35;
      } else if (pat === "boss_sail") {
        // 白帆领航者：7向高速扇形风刃扫射 + 突进斩
        for (let k = -3; k <= 3; k++) {
          const ang = a + k * 0.21;
          state.shots.push({ x: m.x, z: m.z, dx: Math.sin(ang) * 9.2, dz: Math.cos(ang) * 9.2, life: 2.2, from: m.site.id, power: m.site.power });
        }
        if (m.step % 2 === 0) {
          const reach = Math.min(6.2, dist(m, m.warn));
          for (let j = 0; j < 10; j++) move(m, Math.sin(a) * reach / 10, Math.cos(a) * reach / 10);
        }
        m.cd = 1.2;
      } else if (pat === "boss_star") {
        // 守夜灯皇：16向星火弹幕海 + 脚下星落重击
        const n = 16;
        m.spiral += 0.28;
        for (let j = 0; j < n; j++) {
          const ang = m.spiral + (j * 2 * Math.PI) / n;
          state.shots.push({ x: m.x, z: m.z, dx: Math.sin(ang) * 8.4, dz: Math.cos(ang) * 8.4, life: 2.8, from: m.site.id, power: m.site.power });
        }
        fx("ring", m.warn.x, m.warn.z, { radius: 3.4, color: "#e879f9" });
        if (dist(m.warn, p) < 3.3) hurt(m.site.power * 1.15);
        m.cd = 1.15;
      } else if (pat === "ring" || pat === "fan") {
        if (pat === "fan") {
          for (let k = -1; k <= 1; k++) {
            const ang = a + k * 0.26;
            state.shots.push({ x: m.x, z: m.z, dx: Math.sin(ang) * 7.2, dz: Math.cos(ang) * 7.2, life: 2.0, from: m.site.id, power: m.site.power });
          }
        } else {
          for (let j = 0; j < 8; j++) {
            const ang = a + (j * Math.PI) / 4;
            state.shots.push({ x: m.x, z: m.z, dx: Math.sin(ang) * 6.4, dz: Math.cos(ang) * 6.4, life: 2.0, from: m.site.id, power: m.site.power });
          }
        }
        m.cd = 1.9;
      } else if (pat === "slam") {
        fx("ring", m.warn.x, m.warn.z, { radius: 2.6, color: "#f97316" });
        if (dist(m.warn, p) < 2.7) hurt(m.site.power);
        m.cd = 1.85;
      } else {
        const start = { x: m.x, z: m.z }, reach = Math.min(5.2, dist(m, m.warn));
        for (let j = 0; j < 10; j++) move(m, Math.sin(a) * reach / 10, Math.cos(a) * reach / 10);
        if (dist(m, p) < 1.55) hurt(m.site.power);
        fx("bolt", start.x, start.z, { X: m.x, Z: m.z, color: "#fde047", life: 0.22 });
        m.cd = 1.95;
      }
      m.warn = null;
    }

    function tickMob(m, dt, now) {
      if (m.dead) {
        if (now >= cooldowns[m.site.id]) { resetMob(m); m.dead = false; }
        else return;
      }
      m.flash = Math.max(0, m.flash - dt);
      m.heat = Math.max(0, m.heat - dt);
      if (m.broken > 0) {
        m.broken = Math.max(0, m.broken - dt);
        if (!m.broken) m.st = m.maxSt;
        return;
      }
      const d = dist(m, p);
      if (d > 38) return;
      if (m.windup > 0) {
        m.windup = Math.max(0, m.windup - dt);
        if (!m.windup && m.warn) attack(m);
        return;
      }
      if (d < (m.site.isBoss ? 14 : 9.5)) m.aggressive = true;
      if (d > 22 || dist(m, m.site) > 16) m.aggressive = false;

      const chase = m.aggressive && d < 20;
      const desired = chase ? p : {
        x: m.site.x + Math.cos(state.time * 0.4 + m.phase) * 1.5,
        z: m.site.z + Math.sin(state.time * 0.35 + m.phase) * 1.2
      };
      const dx = desired.x - m.x, dz = desired.z - m.z, dd = Math.hypot(dx, dz);
      m.cd = Math.max(0, m.cd - dt);

      const range = m.site.isBoss ? 11.5 : m.site.pattern === "slam" ? 5.2 : 8.2;
      if (chase && !m.cd && d < range) {
        const dur = m.site.isBoss ? 0.72 : 0.78;
        m.warn = { x: p.x, z: p.z, radius: m.site.isBoss ? 3.2 : 2.6, duration: dur };
        m.windup = dur;
        m.dir = Math.atan2(dx, dz);
      } else if (dd > (chase ? range * 0.62 : 0.2)) {
        const spd = chase ? (m.site.isBoss ? 3.6 : 3.9) : 1.5;
        const stp = Math.min(dd, dt * spd);
        move(m, (dx / dd) * stp, (dz / dd) * stp);
        m.dir = Math.atan2(dx, dz);
        m.anim += stp;
      }
    }

    function step(real) {
      if (!state.running) return;
      const dt = Math.min(real, 0.06) * (state.aim ? 0.12 : 1);
      state.time += dt;
      state.shake = Math.max(0, state.shake - real * 2.4);

      for (const key of ["inv", "dodgeCd", "rollCd", "shotCd", "orbCd", "shieldTime", "haste", "speed", "enchant"]) {
        p[key] = Math.max(0, p[key] - (key === "inv" || key === "dodgeCd" ? real : dt));
      }
      if (!p.shieldTime) p.shield = 0;
      for (const e of elementNames) state.suppressed[e] = Math.max(0, state.suppressed[e] - dt);

      // 爽快疾跑移速（常态 11.2 m/s，比原版快55%！）
      const dx = state.manual.x, dz = state.manual.z;
      const length = Math.hypot(dx, dz);
      p.moving = length > 0.01;
      if (p.roll > 0) {
        p.roll = Math.max(0, p.roll - real);
        move(p, p.dirX * real * 21, p.dirZ * real * 21);
      } else if (p.moving) {
        p.dirX = dx / length;
        p.dirZ = dz / length;
        const v = dt * 11.2 * (p.speed > 0 ? 1.4 : 1);
        move(p, p.dirX * v, p.dirZ * v);
      }

      const now = Date.now();
      for (const m of mobs) tickMob(m, dt, now);

      // 边移动边全自动索敌倾泻魔弹（Riftbreaker / V Rising 走A风筝爽感！）
      const t = target(10.5);
      if (t && !p.shotCd && p.roll <= 0) {
        if (!p.moving) {
          const adx = t.x - p.x, adz = t.z - p.z, al = Math.hypot(adx, adz) || 1;
          p.dirX = adx / al; p.dirZ = adz / al;
        }
        const icy = p.enchant > 0;
        fx("bolt", p.x, p.z, { X: t.x, Z: t.z, color: icy ? "#7dd3fc" : "#fde68a", life: 0.16 });
        hit(t, icy ? 1.45 : 1.0, icy ? ["ice"] : [], icy ? "pierce" : "none", icy ? 8.5 : 4.2, { basic: true });
        gainOrb();
        p.shotCd = (icy ? 0.30 : 0.45) / (stats().atkRate * (p.haste > 0 ? 1.45 : 1));
      }

      // 4珠大招【冰炎双生岚】6段连环陨爆
      for (const q of state.pulses) {
        q.t -= dt;
        if (q.left && q.t <= 0) {
          q.left--;
          q.t = 0.14;
          state.shake = Math.max(state.shake, 0.35);
          fx("ring", q.x, q.z, { radius: 4.2, color: q.left % 2 ? "#38bdf8" : "#fb923c" });
          for (const m of mobs) {
            if (!m.dead && dist(m, q) < 4.5) hit(m, 4.6, Rift.skills[3].elements, "blunt", 18, { heat: true });
          }
        }
      }
      state.pulses = state.pulses.filter(q => q.left);

      // 敌方弹幕飞行与极限闪避判定
      for (const q of state.shots) {
        q.x += q.dx * dt;
        q.z += q.dz * dt;
        q.life -= dt;
        const dp = dist(p, q);
        if (dp < 0.85) {
          if (p.roll > 0) {
            if (!q.grazed) { q.grazed = true; rewardDodge(); }
          } else {
            hurt(q.power);
            q.life = 0;
          }
        }
      }
      state.shots = state.shots.filter(q => q.life > 0);

      // 强力磁吸自动拾取战利品（14m 内化作流光飞向角色自动入袋！）
      const st = stats();
      for (let i = state.drops.length - 1; i >= 0; i--) {
        const drop = state.drops[i];
        if (now - drop.spawnAt < 180) continue;
        const dd = dist(drop, p);
        if (dd < 15.0) {
          const pull = Math.min(dd, real * 24);
          drop.x += ((p.x - drop.x) / (dd || 1)) * pull;
          drop.z += ((p.z - drop.z) / (dd || 1)) * pull;
        }
        if (dist(drop, p) < 1.35) {
          bag[drop.loot] += drop.qty;
          state.drops.splice(i, 1);
          const newSt = stats();
          if (drop.loot === "bud") p.hp = Math.min(newSt.maxHp, p.hp + Math.round(newSt.maxHp * 0.2));
          const item = Coast.resources[drop.loot];
          fx("number", p.x, p.z, { text: `+${drop.qty} ${item.name} (${item.stat}↑)`, color: item.color, size: 15, life: 1.1 });
          save();
        }
      }

      // 港口灯塔回血与脱战缓回
      const nearPort = Math.hypot(p.x - Coast.spawn.x, p.z - Coast.spawn.z) < 14;
      p.hp = Math.min(st.maxHp, p.hp + st.maxHp * (nearPort ? 0.18 : 0.025) * dt);

      for (const e of state.effects) e.t += real;
      state.effects = state.effects.filter(e => e.t < e.life);
    }

    return { state, harbor, stats, opened, save, resetSave, warpToZone, roll, drive, begin, cast, canCast, counts, target, step, news };
  }

  return { create };
})();
