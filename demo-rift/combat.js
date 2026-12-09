"use strict";
Rift.newCombat = function (view, saved = {}) {
    const clamp = Rift.clamp, tau = Math.PI * 2, initialOrbs = () => ["ice", "fire", "wind", "ice", "fire", "wind"];
    const levels = Object.create(null);
    for (const u of Rift.upgrades)
        levels[u.id] = clamp(Math.floor(Number(saved.levels?.[u.id]) || 0), 0, u.cap);
    const valid = n => Number.isFinite(n) && n >= 0;
    const s = { levels, wave: clamp(Math.floor(Number(saved.wave) || 1), 1, 500), coins: valid(saved.coins) ? Math.floor(saved.coins) : 24,
        best: valid(saved.best) ? saved.best : 0, alt: !!saved.alt && !!levels.vortex, muted: !!saved.muted,
        orbs: initialOrbs(), bullets: [], pulses: [], events: [], hits: [], logs: [], time: 0, clock: 0, scale: 1, shake: 0, freeze: 0,
        serial: 0, kills: 0, pendingDmg: valid(saved.pendingDmg) ? saved.pendingDmg : 0, total: 0, aim: null, warning: null, paused: false, dead: false, next: 0,
        keys: new Set(), stick: { x: 0, z: 0 }, suppression: { fire: 0, ice: 0, wind: 0 }, dirty: true, revision: 0 };
    const freshPilot = () => ({ x: -.44, z: 4.25, hp: 100, facing: Math.PI, moving: false, dx: 0, dz: -1, rolling: 0, rollCD: 0, hurt: 0, enchant: 0, haste: 0, speed: 0, shield: 0, shieldTime: 0, fireCD: .45, orbCD: 0 });
    s.p = freshPilot();
    const event = (type, info = {}) => s.events.push({ type, ...info });
    function log(text, tone = "") {
        s.logs.unshift({ text, tone, t: s.time });
        s.logs.length = Math.min(18, s.logs.length);
        s.revision++;
    }
    function save() {
        try {
            localStorage.setItem("rift-arena-v03", JSON.stringify({ levels, wave: s.wave, coins: s.coins, best: s.best, alt: s.alt, muted: s.muted, pendingDmg: s.pendingDmg }));
        }
        catch { }
    }
    function target() {
        s.bossId = (s.wave - 1) % 3;
        let spec = Rift.bosses[s.bossId], cycle = Math.floor((s.wave - 1) / 3);
        let hp = Math.round(spec.hp * 1.55 ** cycle * (1 + .07 * Math.min(cycle, 18))), poise = spec.poise * (1 + .13 * cycle);
        s.b = { x: .3, z: -2.25, hp, maxHP: hp, st: poise, maxSt: poise, heat: 0, broken: 0, facing: 0, recoil: 0, pattern: 0, ai: 1.35, burst: 0, burstCD: 0, dash: 0, age: 0 };
        s.warning = null;
        s.bullets.length = 0;
        s.pulses.length = 0;
        s.next = 0;
        s.dirty = true;
        log("锁定目标 · " + spec.name, "hot");
        if (s.bossId === 0) {
            fireRing(.25);
            s.b.pattern = 1;
            s.b.ai = 2.85;
            log("环形火幕展开", "hot");
        }
    }
    log("机体接入，自动索敌已就绪");
    target();
    const slots = () => 10 + levels.slots;
    const equipment = () => [0, 1, s.alt ? 4 : 2, 3];
    const counts = () => {
        let a = { fire: 0, ice: 0, wind: 0 };
        s.orbs.forEach(e => a[e]++);
        return a;
    };
    function canCast(id) {
        let a = counts();
        return Rift.skills[id].cost.every(e => --a[e] >= 0);
    }
    function collect(crit) {
        const p = s.p;
        if (s.orbs.length >= slots() || p.orbCD > 0 || Math.random() >= Math.min(.98, .65 + levels.drop * .018 + (crit ? .12 : 0)))
            return;
        const names = ["fire", "ice", "wind"], weights = names.map(e => s.suppression[e] > 0 ? .09 : 1);
        let draw = Math.random() * weights.reduce((a, b) => a + b, 0), index = 0;
        while (index < 2 && draw >= weights[index])
            draw -= weights[index++];
        s.orbs.push(names[index]);
        p.orbCD = Math.max(.14, .64 - levels.drop * .02);
        s.dirty = true;
        event("orb", { color: names[index] });
    }
    function drive(e) {
        if (s.paused || s.dead || s.aim)
            return false;
        let n = counts()[e];
        if (!n)
            return false;
        s.orbs = s.orbs.filter(o => o !== e);
        s.suppression[e] = 7;
        s.dirty = true;
        let p = s.p;
        if (e === "ice") {
            p.shield = Math.min(80, p.shield + n * 8);
            p.shieldTime = Math.max(p.shieldTime, 6 + n * 1.5);
        }
        if (e === "fire")
            p.haste = Math.max(p.haste, 3 + n * 1.5);
        if (e === "wind")
            p.speed = Math.max(p.speed, 3 + n * 1.5);
        const result = e === "ice" ? "护盾 +" + n * 8 : e === "fire" ? "攻速 +40%" : "移速 +45%";
        log(Rift.elements[e] + "驱策 ×" + n + " · " + result, "good");
        event("toast", { text: result + " · 该色降权 7 秒" });
        event("sound", { name: "drive" });
        view.shock(p.x, p.z, Rift.colors[e], 1.4);
        view.sparks(p.x, .65, p.z, Rift.colors[e], 18, .8);
        return true;
    }
    function roll(dx, dz) {
        let p = s.p;
        if (s.paused || s.dead || s.aim || p.rollCD > 0)
            return false;
        let mag = Math.hypot(dx, dz);
        if (mag < .01) {
            dx = p.dx;
            dz = p.dz;
            mag = Math.hypot(dx, dz) || 1;
        }
        p.dx = dx / mag;
        p.dz = dz / mag;
        p.rolling = .27;
        p.rollCD = Math.max(.55, 2.5 / (1 + levels.roll * .095));
        view.shock(p.x, p.z, "#8ae8fa", .92, .27);
        event("sound", { name: "roll" });
        return true;
    }
    function begin(id) {
        if (s.paused || s.dead || s.next > 0 || s.aim || !canCast(id))
            return false;
        s.aim = { id, x: s.b.x, z: s.b.z };
        s.scale = .14;
        s.freeze = 0;
        s.dirty = true;
        event("sound", { name: "aim" });
        return true;
    }
    function cancel() {
        if (!s.aim)
            return;
        s.aim = null;
        s.dirty = true;
    }
    function fits(id, x, z) {
        const b = s.b, p = s.p, skill = Rift.skills[id];
        if (skill.shape === "circle")
            return Math.hypot(b.x - x, b.z - z) <= skill.range + .85;
        let dx = x - p.x, dz = z - p.z, mag = Math.hypot(dx, dz) || 1;
        dx /= mag;
        dz /= mag;
        const bx = b.x - p.x, bz = b.z - p.z, along = bx * dx + bz * dz, across = Math.abs(bx * dz - bz * dx);
        if (skill.shape === "line")
            return along >= -.8 && along <= skill.range + .8 && across <= 1.5;
        return along > -.40 && Math.hypot(bx, bz) <= skill.range + .85 && across <= Math.max(0, along) * Math.tan(.66) + .92;
    }
    function breakBoss() {
        let b = s.b;
        b.broken = 5.5 + levels.breakTime * .32;
        b.heat = 0;
        b.st = 0;
        b.ai = b.broken;
        b.burst = 0;
        b.dash = 0;
        s.warning = null;
        s.bullets = s.bullets.filter(q => q.friendly);
        s.shake = .40;
        s.freeze = .075;
        view.shock(b.x, b.z, "#d5ff84", 3.9, .60);
        view.sparks(b.x, 1.5, b.z, "#ffe585", 58, 1.5);
        event("banner", { head: "BREAK!!", sub: "击溃窗口 · 伤害 ×" + (2 + levels.breakAmp * .25).toFixed(2) });
        event("sound", { name: "break" });
        log("BREAK · 目标弹幕已中断", "good");
    }
    function victory() {
        if (s.next > 0)
            return;
        let b = s.b, reward = 38 + 8 * s.wave;
        s.coins += reward;
        s.kills++;
        s.next = 1.3;
        s.bullets.length = 0;
        s.pulses.length = 0;
        s.warning = null;
        cancel();
        view.sparks(b.x, 1.7, b.z, Rift.bosses[s.bossId].color, 105, 1.8);
        view.shock(b.x, b.z, "#ffd9a1", 5, .8);
        s.shake = .48;
        event("banner", { head: "TARGET DOWN", sub: "目标摧毁 · 核晶 +" + reward });
        event("sound", { name: "kill" });
        log("击破 " + Rift.bosses[s.bossId].name + " · 核晶 +" + reward, "good");
        s.dirty = true;
        // Persist the earned next encounter immediately, even during the defeat animation.
        s.wave++;
        save();
    }
    function damage(mult, elements, type, poise, { basic = false, forceHeat = false, skill = false, big = false } = {}) {
        if (s.b.hp <= 0 || s.dead)
            return;
        const b = s.b, spec = Rift.bosses[s.bossId], weak = elements.includes(spec.element), resist = !weak && elements.includes(spec.resist);
        const crit = Math.random() < .19 + levels.crit * .019, superCrit = crit && Math.random() < .18 + levels.superCrit * .017;
        const chain = [19 * 1.115 ** levels.attack, mult, 1 + levels.damage * .10, weak ? 1.5 + levels.element * .12 : resist ? .76 : 1, type === spec.type ? 1.28 + levels.impact * .10 : 1, b.broken > 0 ? 2 + levels.breakAmp * .25 : 1, crit ? 1.8 + levels.critAmp * .14 : 1, superCrit ? 2.4 + levels.superAmp * .18 : 1];
        let n = Math.max(1, Math.round(chain.reduce((a, v) => a * v, 1)));
        s.lastChain = chain;
        b.hp = Math.max(0, b.hp - n);
        s.hits.push({ t: s.time, n });
        s.total += n;
        s.pendingDmg += n;
        const milestone = 360 * (1 + .13 * (s.wave - 1));
        if (s.pendingDmg >= milestone) {
            let coins = Math.floor(s.pendingDmg / milestone) * 4;
            s.pendingDmg %= milestone;
            s.coins += coins;
            log("伤害里程碑 · 核晶 +" + coins, "good");
            s.dirty = true;
            save();
        }
        if (n > s.best) {
            s.best = n;
            s.dirty = true;
        }
        b.recoil = big ? 2.6 : superCrit ? 1.7 : .65;
        event("number", { x: b.x + (Math.random() - .5) * 1.35, y: 2.75 + Math.random() * .4, z: b.z + .4, n, tier: superCrit ? "super" : crit ? "crit" : "" });
        view.sparks(b.x + (Math.random() - .5) * .65, 1.65, b.z + .68, elements.includes("ice") ? "#a4eaff" : "#ffd38a", big ? 34 : superCrit ? 17 : 7, big ? 1.25 : .72);
        if (big || superCrit)
            s.freeze = Math.max(s.freeze, superCrit ? .044 : .026);
        if (superCrit) {
            s.shake = Math.max(s.shake, .21);
            event("sound", { name: "super" });
            log("超暴击!!! · " + Rift.fmt(n), "hot");
        }
        else if (basic)
            event("sound", { name: "hit" });
        if (basic)
            collect(crit);
        if (b.hp <= 0) {
            victory();
            return;
        }
        if (!b.broken) {
            if (forceHeat || (skill && (weak || type === spec.type))) {
                let first = b.heat <= 0;
                b.heat = Math.max(b.heat, 8 + levels.heat * .45);
                if (first) {
                    log("HEAT · 易削韧态生效", "hot");
                    event("banner", { head: "HEAT", sub: "弱点染色 · 强化削韧" });
                }
            }
            let cut = basic ? poise * (1 + levels.shave * .15) * (b.heat > 0 ? 6.5 : 1) * (b.heat > 0 && s.p.enchant > 0 ? 2 : 1) : poise;
            b.st = Math.max(0, b.st - cut);
            if (b.st <= 0)
                breakBoss();
        }
    }
    function cast(x, z) {
        if (!s.aim)
            return false;
        const id = s.aim.id;
        cancel();
        if (s.dead || s.paused || s.next || !canCast(id))
            return false;
        let sk = Rift.skills[id], p = s.p, b = s.b;
        sk.cost.forEach(e => s.orbs.splice(s.orbs.indexOf(e), 1));
        s.dirty = true;
        log("施放 · " + sk.full);
        event("sound", { name: id === 3 ? "nova" : "cast" });
        let hit = fits(id, x, z), a = Math.atan2(x - p.x, z - p.z);
        p.facing = a;
        if (id <= 2)
            view.eruption(id, id === 1 ? p.x : x, id === 1 ? p.z : z, a);
        if (id === 0) {
            p.enchant = 10;
            p.fireCD = Math.min(p.fireCD, .1);
            view.shock(p.x, p.z, sk.tint, 1.65);
            view.shock(x, z, sk.tint, sk.range);
            view.sparks(p.x, .8, p.z, sk.tint, 32);
            if (hit)
                damage(1.9, sk.elements, sk.type, 8, { skill: true });
            event("toast", { text: "寒霜武器 · 10 秒" });
        }
        if (id === 1) {
            for (let j = -4; j <= 4; j++) {
                let dir = a + j * .153;
                view.beam(p.x, p.z, p.x + Math.sin(dir) * sk.range, p.z + Math.cos(dir) * sk.range, j % 2 ? "#ff9e46" : "#ff622d", .105);
            }
            if (hit)
                damage(3.7, sk.elements, sk.type, 18, { forceHeat: true, big: true });
            view.sparks(x, .7, z, "#ff8958", 38);
            s.shake = .15;
        }
        if (id === 2) {
            const X = p.x + Math.sin(a) * 15, Z = p.z + Math.cos(a) * 15;
            view.beam(p.x, p.z, X, Z, "#83d9ff", .42);
            view.sparks(x, 1, z, "#ff9d50", 38, 1.3);
            if (hit)
                damage(6.5, sk.elements, sk.type, b.heat > 0 ? 48 : 18, { skill: true, big: true });
            s.shake = .22;
        }
        if (id === 3 || id === 4) {
            const count = id === 3 ? 5 : 6;
            s.pulses.push({ id, x, z, left: count, t: .015 });
            view.shock(x, z, sk.tint, sk.range, .52);
            view.sparks(x, .6, z, sk.tint, 48, 1.35);
            s.shake = id === 3 ? .29 : .15;
        }
        if (!hit && id !== 0)
            event("toast", { text: "技能已施放 · 目标位于范围外" });
        return true;
    }
    function pulse(q) {
        const sk = Rift.skills[q.id], c = q.id === 4 ? sk.tint : q.left % 2 ? "#8bdbff" : "#ff955f";
        view.shock(q.x, q.z, c, sk.range * (.75 + Math.random() * .25), .38);
        view.sparks(q.x + (Math.random() - .5) * 1.1, .5, q.z + (Math.random() - .5) * 1.1, c, 28, 1.2);
        if (fits(q.id, q.x, q.z))
            damage(q.id === 3 ? 4.8 : 2, sk.elements, sk.type, q.id === 3 ? 6 : 4, { skill: true, big: true });
        view.eruption(q.id, q.x, q.z, Math.random() * tau, !q.left);
        if (q.id === 3) {
            s.shake = Math.max(s.shake, q.left ? .16 : .32);
            event("sound", { name: "pulse" });
        }
    }
    function shoot(x, z, angle, speed, look, color, friendly = false, extra = {}) {
        let dx = Math.sin(angle), dz = Math.cos(angle);
        s.bullets.push({ x, z, y: friendly ? .78 : .61, vx: dx * speed, vz: dz * speed, look, color, friendly, life: 8, size: 1, ...extra });
    }
    function fireRing(offset) {
        const b = s.b;
        for (let j = 0; j < 14; j++) {
            let a = (j + offset) * tau / 14;
            shoot(b.x + Math.sin(a) * 2.06, b.z + Math.cos(a) * 1.62, a, 2.05, "fireball", "#ff8739", false, { size: 1.05 });
        }
        view.shock(b.x, b.z, "#ff9c5b", 2.26);
    }
    function playerFire() {
        let p = s.p, b = s.b, dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz);
        if (d > 13.6 || d < .02 || s.next > 0)
            return;
        let icy = p.enchant > 0, a = Math.atan2(dx, dz);
        p.facing = a;
        shoot(p.x + Math.cos(a) * .23 + dx / d * .47, p.z - Math.sin(a) * .23 + dz / d * .47, a, icy ? 19 : 15, icy ? "iceLance" : "shot", icy ? "#6edbff" : "#bcf9a6", true, { icy, size: icy ? 1.27 : .8, life: 1.15 });
        p.fireCD = (icy ? .30 : .66) / ((1 + levels.attackSpeed * .105) * (p.haste > 0 ? 1.4 : 1));
        view.sparks(p.x + dx / d * .52, .72, p.z + dz / d * .52, icy ? "#8fe9ff" : "#d8ffb1", 3, .43);
        event("sound", { name: "shot" });
    }
    function hurt(n) {
        let p = s.p;
        if (s.dead || p.hurt > 0 || p.rolling > 0)
            return;
        let old = p.shield, absorb = Math.min(n, old);
        p.shield -= absorb;
        n -= absorb;
        p.hp = Math.max(0, p.hp - n);
        p.hurt = .86;
        s.shake = .18;
        view.sparks(p.x, .6, p.z, absorb ? "#9de8ff" : "#ffa385", 20);
        event("number", { x: p.x, y: 1.35, z: p.z, n: absorb && !n ? "护盾" : "−" + n, tier: "incoming" });
        event("sound", { name: "hurt" });
        if (!p.hp) {
            s.dead = true;
            cancel();
            s.keys.clear();
            s.stick = { x: 0, z: 0 };
            event("defeat");
            save();
        }
    }
    // Swept tests keep fast projectiles reliable during low frame rates and attack-speed upgrades.
    function segmentDist(x, z, X, Z, px, pz) {
        let dx = X - x, dz = Z - z, t = clamp(((px - x) * dx + (pz - z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
        return Math.hypot(px - x - t * dx, pz - z - t * dz);
    }
    function bullets(dt) {
        let batch = s.bullets;
        s.bullets = [];
        for (const q of batch) {
            if (s.next || s.dead)
                break;
            if (!q.friendly && s.b.broken > 0)
                continue;
            q.life -= dt;
            if (q.life <= 0)
                continue;
            if (q.track && q.life > 3.3) {
                const a = Math.atan2(s.p.x - q.x, s.p.z - q.z), old = Math.atan2(q.vx, q.vz), delta = Math.atan2(Math.sin(a - old), Math.cos(a - old)), dir = old + clamp(delta, -dt * 1.18, dt * 1.18);
                q.vx = Math.sin(dir) * 2.65;
                q.vz = Math.cos(dir) * 2.65;
            }
            let x = q.x, z = q.z;
            q.x += q.vx * dt;
            q.z += q.vz * dt;
            if (q.friendly && segmentDist(x, z, q.x, q.z, s.b.x, s.b.z) < 1.12) {
                damage(q.icy ? 1.12 : 1, q.icy ? ["ice"] : [], q.icy ? "pierce" : "untyped", q.icy ? 1.75 : 1.25, { basic: true });
                continue;
            }
            if (!q.friendly && segmentDist(x, z, q.x, q.z, s.p.x, s.p.z) < .28 + .135 * q.size) {
                hurt(Math.round((q.track ? 12 : 8) + Math.min(12, s.wave * .44)));
                continue;
            }
            if (Math.abs(q.x) < 6.45 && Math.abs(q.z) < 10.8)
                s.bullets.push(q);
        }
    }
    function warn(shape, x, z, radius, duration, angle = 0) {
        s.warning = { serial: ++s.serial, shape, x, z, radius, duration, age: 0, angle };
    }
    function enemy(dt) {
        let b = s.b, p = s.p, id = s.bossId;
        b.age += dt;
        b.recoil = Math.max(0, b.recoil - dt * 7.4);
        if (b.broken > 0) {
            b.broken = Math.max(0, b.broken - dt);
            if (!b.broken) {
                b.st = b.maxSt;
                b.ai = 1.15;
                log("目标重启 · 韧性恢复");
            }
            return;
        }
        b.heat = Math.max(0, b.heat - dt);
        let a = Math.atan2(p.x - b.x, p.z - b.z);
        if (b.dash > 0) {
            b.dash -= dt;
            b.x = clamp(b.x + Math.sin(b.dashAngle) * dt * 12, -4.5, 4.5);
            b.z = clamp(b.z + Math.cos(b.dashAngle) * dt * 12, -7, 7);
            if (Math.hypot(p.x - b.x, p.z - b.z) < 1.45)
                hurt(15);
            view.sparks(b.x, .32, b.z, "#acecac", 2, .55);
            return;
        }
        b.facing += Math.atan2(Math.sin(a - b.facing), Math.cos(a - b.facing)) * Math.min(1, dt * 2.7);
        if (s.warning) {
            let w = s.warning;
            w.age += dt;
            if (w.age >= w.duration) {
                if (w.shape === "line") {
                    b.dash = .72;
                    b.dashAngle = w.angle;
                }
                else {
                    view.shock(w.x, w.z, "#ff8a4c", w.radius, .43);
                    view.sparks(w.x, .2, w.z, "#ff8b3e", 48, 1.2);
                    s.shake = .22;
                    if (Math.hypot(p.x - w.x, p.z - w.z) < w.radius + .13)
                        hurt(18);
                    for (let i = -3; i <= 3; i++)
                        shoot(w.x, w.z, b.facing + i * .20, 2.9, "fireball", "#ff8739", false, { size: .78 });
                }
                s.warning = null;
            }
            return;
        }
        b.x += (Math.sin(b.age * .43) * 1.1 - b.x) * dt * .40;
        b.z += ((-2.5 + Math.sin(b.age * .34) * .63) - b.z) * dt * .42;
        if (b.burst > 0) {
            b.burstCD -= dt;
            if (b.burstCD <= 0) {
                let index = b.burst--;
                b.burstCD = id === 1 ? .23 : .135;
                if (id === 1) {
                    for (let j = 0; j < 4; j++)
                        shoot(b.x, b.z, .22 * index + j * Math.PI / 2, 3.15, "needle", "#8ee5ff", false, { size: 1.18 });
                }
                else
                    for (let j = 0; j < 3; j++)
                        shoot(b.x, b.z, index * .33 + j * tau / 3, 2.8, "wind", "#a4f0a0", false, { size: .76 });
            }
            return;
        }
        b.ai -= dt;
        if (b.ai > 0)
            return;
        let step = b.pattern++;
        if (id === 0) {
            if (step % 3 === 1) {
                const x = clamp(p.x + p.dx * (p.moving ? .5 : 0), -5, 5), z = clamp(p.z + p.dz * (p.moving ? .5 : 0), -8.7, 8.7);
                warn("circle", x, z, 1.62, 1.12);
                b.ai = 1.35;
                log("重锤落区 · 规避预警", "hot");
            }
            else {
                fireRing(.25 + step * .42);
                b.ai = 2.85;
            }
        }
        else if (id === 1) {
            if (step % 2 === 0) {
                b.burst = 7;
                b.burstCD = 0;
                b.ai = 1.45;
            }
            else {
                for (let j = -1; j <= 1; j++)
                    shoot(b.x, b.z, a + j * .69, 2.65, "homing", "#6edcff", false, { track: true, life: 6, size: 1.4 });
                b.ai = 2.3;
                log("追踪寒冰球已放出", "hot");
            }
        }
        else {
            if (step % 2 === 0) {
                b.burst = 13;
                b.burstCD = 0;
                b.ai = 1.2;
            }
            else {
                warn("line", b.x, b.z, 8.7, .85, a);
                b.ai = 1.55;
                log("突进航道 · 注意侧移", "hot");
            }
        }
    }
    function update(dt) {
        if (s.paused || s.dead)
            return 0;
        s.clock += dt;
        if (s.freeze > 0) {
            s.freeze = Math.max(0, s.freeze - dt);
            return 0;
        }
        s.scale = s.aim ? .14 : Math.min(1, s.scale + dt * 5.2);
        dt *= s.scale;
        s.time += dt;
        s.shake = Math.max(0, s.shake - dt * 1.5);
        if (s.next > 0) {
            s.next -= dt;
            if (s.next <= 0) {
                target();
                s.p.hp = Math.min(100, s.p.hp + 32);
                s.p.hurt = 1.5;
                event("toast", { text: "新目标接入 · 机体修复 +32" });
            }
            return dt;
        }
        const p = s.p;
        for (const k of ["rollCD", "hurt", "enchant", "haste", "speed", "shieldTime", "orbCD", "fireCD"])
            p[k] = Math.max(0, p[k] - dt);
        if (!p.shieldTime)
            p.shield = 0;
        for (const e of ["fire", "ice", "wind"])
            if (s.suppression[e] > 0) {
                s.suppression[e] = Math.max(0, s.suppression[e] - dt);
                if (!s.suppression[e])
                    s.dirty = true;
            }
        let dx = (s.keys.has("d") ? 1 : 0) - (s.keys.has("a") ? 1 : 0) + s.stick.x, dz = (s.keys.has("s") ? 1 : 0) - (s.keys.has("w") ? 1 : 0) + s.stick.z, mag = Math.hypot(dx, dz);
        p.moving = mag > .08;
        if (p.rolling > 0) {
            p.rolling = Math.max(0, p.rolling - dt);
            p.x += p.dx * dt * 10.9;
            p.z += p.dz * dt * 10.9;
            if (Math.random() < dt * 52)
                view.sparks(p.x, .35, p.z, "#87e8fa", 3, .55);
        }
        else if (p.moving) {
            if (mag > 1) {
                dx /= mag;
                dz /= mag;
            }
            p.dx = dx / Math.hypot(dx, dz);
            p.dz = dz / Math.hypot(dx, dz);
            let speed = (3.55 + levels.move * .16) * (p.speed > 0 ? 1.45 : 1);
            p.x += dx * dt * speed;
            p.z += dz * dt * speed;
        }
        p.x = clamp(p.x, -5.15, 5.15);
        p.z = clamp(p.z, -7.2, 8.1);
        // Keep the chassis outside the boss hull, while allowing invulnerable rolls past it.
        let bx = p.x - s.b.x, bz = p.z - s.b.z, dist = Math.hypot(bx, bz);
        if (!p.rolling && dist < 1.58 && dist > .001) {
            p.x = s.b.x + bx / dist * 1.58;
            p.z = s.b.z + bz / dist * 1.58;
        }
        if (!p.fireCD && !p.rolling)
            playerFire();
        enemy(dt);
        bullets(dt);
        for (const q of [...s.pulses]) {
            if (s.next || s.dead)
                break;
            q.t -= dt;
            if (q.t <= 0) {
                q.left--;
                q.t = q.id === 3 ? .145 : .44;
                pulse(q);
                if (!q.left)
                    s.pulses = s.pulses.filter(i => i !== q);
            }
        }
        while (s.hits.length && s.hits[0].t < s.time - 7)
            s.hits.shift();
        return dt;
    }
    const price = u => Math.ceil(u.base * (1.22 ** levels[u.id]) + levels[u.id] * 2);
    function buy(id) {
        let u = Rift.upgrades.find(v => v.id === id);
        if (!u || levels[id] >= u.cap || s.coins < price(u))
            return false;
        s.coins -= price(u);
        levels[id]++;
        s.dirty = true;
        log("强化 · " + u.name + " Lv." + levels[id], "good");
        save();
        event("sound", { name: "drive" });
        return true;
    }
    function retry() {
        s.dead = false;
        s.paused = false;
        s.aim = null;
        s.scale = 1;
        s.shake = s.freeze = 0;
        s.p = freshPilot();
        s.orbs = initialOrbs();
        s.suppression = { fire: 0, ice: 0, wind: 0 };
        s.hits = [];
        s.keys.clear();
        s.stick = { x: 0, z: 0 };
        target();
        log("机体重构 · 重新接战", "good");
    }
    return { s, update, drive, roll, begin, cancel, cast, canCast, counts, slots, equipment, buy, price, retry, save, log };
};
