"use strict";
Rift.connectUI = function (game, view) {
    const $ = id => document.getElementById(id), s = game.s, field = $("arena"), machine = $("machine"), dialog = $("dialog"), overlay = $("overlay"), icon = Rift.icon;
    let modal = "", tab = 0, previousFocus = null, inspected = s.bossId, seenBoss = -1, revision = -1, cardSet = "", moveContact = null, cardContact = null, noticeTimer = 0;
    const floats = [], graph = Array(29).fill(0);
    let chartAt = -1, uiAt = -1, orbStamp = "", lastSound = 0, ctx, master;
    function soundInit() {
        if (s.muted)
            return;
        try {
            if (!ctx) {
                ctx = new (window.AudioContext || window.webkitAudioContext)();
                master = ctx.createGain();
                master.gain.value = .25;
                master.connect(ctx.destination);
            }
            if (ctx.state === "suspended")
                ctx.resume().catch(() => { });
        }
        catch { }
    }
    function sound(name) {
        if (!ctx || s.muted || ctx.state !== "running")
            return;
        let now = ctx.currentTime;
        if (name === "hit" || name === "shot") {
            if (now - lastSound < .075)
                return;
            lastSound = now;
        }
        const tones = { shot: [390, 110, .052, .045, "square"], hit: [180, 45, .052, .08, "triangle"], roll: [220, 60, .16, .13, "sawtooth"], aim: [320, 660, .13, .12, "sine"], cast: [570, 57, .30, .23, "sawtooth"], nova: [110, 36, .55, .35, "sawtooth"], pulse: [155, 45, .18, .23, "triangle"], super: [730, 120, .19, .22, "square"], break: [210, 33, .48, .34, "sawtooth"], kill: [200, 36, .7, .32, "sawtooth"], drive: [350, 830, .21, .13, "sine"], hurt: [134, 43, .18, .23, "square"] };
        let [a, b, d, v, type] = tones[name] || tones.hit;
        const osc = ctx.createOscillator(), gain = ctx.createGain(), filter = ctx.createBiquadFilter();
        osc.type = type;
        osc.frequency.setValueAtTime(a, now);
        osc.frequency.exponentialRampToValueAtTime(b, now + d);
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(name === "shot" ? 1800 : 2800, now);
        filter.frequency.exponentialRampToValueAtTime(310, now + d);
        gain.gain.setValueAtTime(.0001, now);
        gain.gain.exponentialRampToValueAtTime(v, now + .009);
        gain.gain.exponentialRampToValueAtTime(.0001, now + d);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + d + .01);
        osc.onended = () => {
            osc.disconnect();
            gain.disconnect();
            filter.disconnect();
        };
    }
    document.addEventListener("pointerdown", soundInit, { capture: true, passive: true });
    document.addEventListener("keydown", soundInit, { capture: true });
    function toggleAudio() {
        s.muted = !s.muted;
        $("audio").classList.toggle("off", s.muted);
        $("audio").setAttribute("aria-pressed", String(!s.muted));
        game.save();
        if (!s.muted) {
            soundInit();
            sound("drive");
        }
        if (modal === "pause")
            showPause();
        else
            toast(s.muted ? "战斗音效已关闭" : "战斗音效已开启");
    }
    $("audio").onclick = toggleAudio;
    $("audio").classList.toggle("off", s.muted);
    function toast(msg) {
        $("toast").textContent = msg;
        $("toast").classList.add("show");
        noticeTimer = 1.65;
    }
    function banner(head, sub) {
        const el = $("banner");
        el.innerHTML = "<strong>" + head + "</strong><small>" + sub + "</small>";
        el.style.color = head === "HEAT" ? "#ff9866" : "var(--lime)";
        el.classList.remove("show");
        void el.offsetWidth;
        el.classList.add("show");
    }
    function inspect(id) {
        inspected = id;
        let b = Rift.bosses[id];
        $("intel-id").textContent = "TGT—00" + (id + 1);
        $("intel-code").textContent = b.code;
        $("intel-code").style.color = b.color;
        $("intel-name").textContent = b.name;
        $("intel-desc").textContent = b.description;
        $("intel-weak").innerHTML = '<span class="' + b.element + '">' + icon(b.element) + '弱' + Rift.elements[b.element] + '</span><span>' + icon("pierce") + '弱' + Rift.types[b.type] + '</span><span>耐' + Rift.elements[b.resist] + '</span>';
        view.blueprint(id);
        $("boss-list").innerHTML = Rift.bosses.map((v, i) => '<button class="boss-entry ' + (id === i ? "selected " : "") + (i === s.bossId ? "current" : "") + '" aria-pressed="' + (id === i) + '" data-intel="' + i + '"><i>0' + (i + 1) + '</i>' + v.name + '<small>' + (i === s.bossId ? "● 交战中" : "查阅 ›") + '</small></button>').join("");
    }
    $("boss-list").addEventListener("click", e => {
        const b = e.target.closest("[data-intel]");
        if (b)
            inspect(Number(b.dataset.intel));
    });
    function setupDeck() {
        const equip = game.equipment();
        if (cardSet === equip.join())
            return;
        cardSet = equip.join();
        $("cards").innerHTML = equip.map((id, i) => {
            let sk = Rift.skills[id];
            return '<button class="card" data-card="' + id + '" style="--tint:' + sk.tint + '" aria-label="' + sk.full + '，' + sk.cost.map(e => Rift.elements[e]).join("、") + '。按住拖入战场" title="' + sk.full + ' · ' + sk.desc + '"><canvas></canvas><span class="roman">0' + (i + 1) + '</span><span class="card-name">' + sk.name + '</span><span class="cost">' + sk.cost.map(e => '<i class="pip ' + e + '"></i>').join("") + '</span></button>';
        }).join("");
        [...$("cards").children].forEach(el => Rift.cardArt(el.querySelector("canvas"), Number(el.dataset.card)));
    }
    $("drives").innerHTML = ["fire", "ice", "wind"].map(e => '<button data-element="' + e + '" class="' + e + '" aria-label="' + Rift.elements[e] + '驱策" title="' + Rift.elements[e] + '驱策 · ' + ({ fire: "提高攻速", ice: "生成护盾", wind: "提高移速" }[e]) + '">' + icon(e) + '</button>').join("");
    function updateDeck() {
        setupDeck();
        let cap = game.slots(), signature = cap + ":" + s.orbs.join(",");
        if (signature !== orbStamp) {
            orbStamp = signature;
            $("orb-count").textContent = s.orbs.length + " / " + cap;
            $("orbs").style.setProperty("--slots", cap);
            $("orbs").innerHTML = Array.from({ length: cap }, (_, i) => '<i class="orb ' + (s.orbs[i] ? "filled " + s.orbs[i] : "") + '" title="' + (s.orbs[i] ? Rift.elements[s.orbs[i]] : "空槽") + '"></i>').join("");
        }
        const count = game.counts();
        for (const el of $("drives").children) {
            const e = el.dataset.element;
            el.disabled = !count[e];
            el.classList.toggle("suppressed", s.suppression[e] > 0);
        }
        for (const el of $("cards").children) {
            const id = Number(el.dataset.card);
            el.classList.toggle("locked", !game.canCast(id));
            el.setAttribute("aria-disabled", String(!game.canCast(id)));
            el.classList.toggle("aiming", s.aim?.id === id);
        }
        $("coins").textContent = Rift.fmt(s.coins);
        $("best").textContent = Rift.fmt(s.best);
        s.dirty = false;
    }
    function releaseMove() {
        moveContact = null;
        s.stick = { x: 0, z: 0 };
        $("joystick").style.display = "none";
    }
    function releaseAim() {
        if (cardContact) {
            let { el, id } = cardContact;
            cardContact = null;
            if (el.hasPointerCapture(id))
                el.releasePointerCapture(id);
        }
        game.cancel();
        machine.classList.remove("aim");
        $("card-hint").textContent = "拖入战场施放 ↗";
    }
    function cleanInput() {
        releaseAim();
        releaseMove();
        s.keys.clear();
    }
    function show(which, code, title, body) {
        if (!modal)
            previousFocus = document.activeElement;
        cleanInput();
        modal = which;
        s.paused = true;
        overlay.hidden = false;
        dialog.innerHTML = '<div class="modal-head"><div><div class="eyebrow">' + code + '</div><h2 id="dialog-title">' + title + '</h2></div>' + (which === "dead" ? '' : '<button data-act="close" aria-label="返回战斗">×</button>') + '</div><div class="modal-body">' + body + '</div>';
        const first = dialog.querySelector("button");
        if (first)
            first.focus({ preventScroll: true });
    }
    function close() {
        if (s.dead) {
            showDead();
            return;
        }
        overlay.hidden = true;
        modal = "";
        s.paused = false;
        cleanInput();
        s.dirty = true;
        if (previousFocus?.isConnected)
            previousFocus.focus({ preventScroll: true });
        previousFocus = null;
    }
    function showPause() {
        show("pause", "SYSTEM / STANDBY", "战术暂停", '<p>轮战 ' + String(s.wave).padStart(2, "0") + ' · ' + Rift.bosses[s.bossId].name + '<br>机体耐久 ' + Math.ceil(s.p.hp) + '%　｜　核晶 ' + Rift.fmt(s.coins) + '</p><div class="modal-actions"><button class="action" data-act="close">继续战斗</button><button class="action secondary" data-act="guide">作战指南</button><button class="action secondary" data-act="audio">战斗音效 ' + (s.muted ? "关闭" : "开启") + '</button></div>');
    }
    function showGuide() {
        show("guide", "FIELD MANUAL", "作战指南", '<h3>机体操控</h3><p>战场内按住拖动走位，快速短扫后松手即可无敌翻滚。键盘使用 WASD 移动、空格翻滚、Esc 暂停。射程内自动攻击与产珠。</p><h3>资源与驱策</h3><p>元素珠共用一条珠槽。火驱策提升攻速，冰驱策补充护盾，风驱策提升移速。点击驱策将吞掉该色全部珠子，并降低其 7 秒内的产出权重。</p><h3>瞄准与释放</h3><p>按住亮起的卡牌进入 0.14× 战术慢速。拖至战场，松手命中指示器内的目标。拖回底部松手取消。</p>' + game.equipment().map(i => '<h3>' + Rift.skills[i].full + '</h3><p>' + Rift.skills[i].desc + '</p>').join("") + '<h3>弱点乘区</h3><p>先用焚风染色，再以寒霜普攻击穿红色韧性条。BREAK 窗口内，元素弱点、打击弱点、击溃、暴击与超暴击逐项相乘。累计伤害与击破均会掉落强化用核晶。</p><button class="action" style="width:100%" data-act="close">返回战斗</button>');
    }
    function showShop() {
        let rows = Rift.upgrades.filter(u => u.tab === tab).map(u => {
            const n = s.levels[u.id], max = n >= u.cap, cost = game.price(u);
            return '<div class="up-row"><div><b>' + u.name + '</b><small>Lv.' + n + '　' + u.describe(n) + (max ? "" : " → " + u.describe(n + 1)) + '</small></div><button data-buy="' + u.id + '" ' + (max || s.coins < cost ? "disabled" : "") + '>' + (max ? "MAX" : "⬡ " + Rift.fmt(cost)) + '</button></div>';
        }).join("");
        if (tab === 1 && s.levels.vortex)
            rows += '<div class="up-row"><div><b>三号卡位</b><small>' + Rift.skills[s.alt ? 4 : 2].full + '</small></div><button data-act="swap">换装</button></div>';
        if (tab === 2 && s.lastChain) {
            const terms = ["基础", "技能", "通用", "元素", "打击", "击溃", "暴击", "超暴"], total = s.lastChain.reduce((a, b) => a * b, 1);
            rows = '<div class="chain"><div>最近一次命中 <b>' + Rift.fmt(total) + '</b></div><p>' + s.lastChain.map((v, i) => terms[i] + ' ' + Number(v.toFixed(2))).join(" × ") + '</p></div>' + rows;
        }
        const scroll = modal === "shop" ? dialog.querySelector(".modal-body").scrollTop : 0;
        show("shop", "AUGMENT / WORKSHOP", "增量强化", '<div class="up-wallet">' + icon("core") + ' ' + Rift.fmt(s.coins) + ' 核晶</div><div class="up-tabs">' + ["机体机动", "韧性对抗", "伤害乘区"].map((v, i) => '<button class="' + (i === tab ? "active" : "") + '" data-tab="' + i + '">' + v + '</button>').join("") + '</div>' + rows);
        dialog.querySelector(".modal-body").scrollTop = scroll;
    }
    function showDead() {
        show("dead", "CHASSIS / OFFLINE", "机体已离线", '<p>轮战 ' + String(s.wave).padStart(2, "0") + ' · ' + Rift.bosses[s.bossId].name + '<br>强化、核晶与轮战进度已保留。</p><div class="modal-actions"><button class="action" data-act="retry">重构机体 · 再次挑战</button><button class="action secondary" data-act="shop">增量强化</button></div>');
    }
    dialog.addEventListener("click", e => {
        const el = e.target.closest("button");
        if (!el)
            return;
        if (el.dataset.buy) {
            if (game.buy(el.dataset.buy))
                showShop();
            return;
        }
        if (el.dataset.tab !== undefined) {
            tab = Number(el.dataset.tab);
            showShop();
            return;
        }
        switch (el.dataset.act) {
            case "close":
                close();
                break;
            case "audio":
                toggleAudio();
                break;
            case "guide":
                showGuide();
                break;
            case "shop":
                showShop();
                break;
            case "retry":
                game.retry();
                close();
                break;
            case "swap":
                s.alt = !s.alt;
                s.dirty = true;
                game.save();
                showShop();
                break;
        }
    });
    $("pause").onclick = showPause;
    $("guide").onclick = showGuide;
    $("upgrade").onclick = showShop;
    overlay.addEventListener("pointerdown", e => {
        if (e.target === overlay && !s.dead)
            close();
    });
    function aimPoint(e) {
        let a = s.aim;
        if (!a)
            return;
        let r = field.getBoundingClientRect();
        let inArena = e.clientY >= r.top && e.clientY <= r.bottom && e.clientX >= r.left && e.clientX <= r.right;
        if (inArena) {
            Object.assign(a, view.ground(e.clientX, e.clientY));
            $("card-hint").textContent = "拖回此处取消";
        }
        else
            $("card-hint").textContent = "松手取消 · 不消耗元素珠";
        return inArena;
    }
    $("cards").addEventListener("pointerdown", e => {
        if (e.button !== 0 || cardContact || modal)
            return;
        const el = e.target.closest("[data-card]");
        if (!el)
            return;
        e.preventDefault();
        let id = Number(el.dataset.card);
        if (!game.begin(id)) {
            if (!game.canCast(id))
                toast("需要 " + Rift.skills[id].cost.map(e => Rift.elements[e]).join(" · "));
            return;
        }
        releaseMove();
        cardContact = { id: e.pointerId, el };
        el.setPointerCapture(e.pointerId);
        machine.classList.add("aim");
        $("card-hint").textContent = "拖回此处取消";
        updateDeck();
    });
    $("cards").addEventListener("pointermove", e => {
        if (cardContact?.id === e.pointerId)
            aimPoint(e);
    });
    $("cards").addEventListener("pointerup", e => {
        if (cardContact?.id !== e.pointerId)
            return;
        if (aimPoint(e))
            game.cast(s.aim.x, s.aim.z);
        releaseAim();
        updateDeck();
    });
    for (const eventName of ["pointercancel", "lostpointercapture"])
        $("cards").addEventListener(eventName, e => {
            if (cardContact?.id === e.pointerId)
                releaseAim();
        });
    $("cards").addEventListener("keydown", e => {
        if (e.key !== "Enter" || e.repeat)
            return;
        const el = e.target.closest("[data-card]");
        if (!el)
            return;
        e.preventDefault();
        const id = Number(el.dataset.card);
        if (game.begin(id))
            game.cast(s.b.x, s.b.z);
    });
    let drivePointer = null, lastDrive = -1000;
    $("drives").addEventListener("pointerdown", e => {
        const b = e.target.closest("button");
        if (!b || e.button !== 0)
            return;
        drivePointer = { id: e.pointerId, e: b.dataset.element, x: e.clientX, y: e.clientY };
        b.setPointerCapture(e.pointerId);
    });
    $("drives").addEventListener("pointerup", e => {
        if (drivePointer?.id !== e.pointerId)
            return;
        let d = drivePointer;
        drivePointer = null;
        lastDrive = performance.now();
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 18 || e.clientY > d.y + 15)
            game.drive(d.e);
        updateDeck();
    });
    $("drives").addEventListener("pointercancel", () => {
        drivePointer = null;
    });
    $("drives").addEventListener("click", e => {
        const b = e.target.closest("button");
        if (b && performance.now() - lastDrive > 350)
            game.drive(b.dataset.element);
    });
    field.addEventListener("pointerdown", e => {
        if (e.button !== 0 || s.aim || modal || moveContact)
            return;
        e.preventDefault();
        const r = field.getBoundingClientRect();
        moveContact = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), max: 0 };
        field.setPointerCapture(e.pointerId);
        const j = $("joystick");
        j.style.cssText = "display:block;left:" + (e.clientX - r.left) + "px;top:" + (e.clientY - r.top) + "px";
        j.firstElementChild.style.transform = "translate(-50%,-50%)";
    });
    field.addEventListener("pointermove", e => {
        let m = moveContact;
        if (!m || e.pointerId !== m.id)
            return;
        let dx = e.clientX - m.x, dz = e.clientY - m.y, dist = Math.hypot(dx, dz), radius = field.clientWidth * .074, ratio = Math.max(radius, dist);
        m.max = Math.max(m.max, dist);
        s.stick = { x: dx / ratio, z: dz / ratio };
        $("joystick").firstElementChild.style.transform = "translate(calc(-50% + " + (s.stick.x * radius * .74) + "px),calc(-50% + " + (s.stick.z * radius * .74) + "px))";
    });
    field.addEventListener("pointerup", e => {
        let m = moveContact;
        if (m?.id !== e.pointerId)
            return;
        let dx = e.clientX - m.x, dz = e.clientY - m.y, dist = Math.hypot(dx, dz), t = performance.now() - m.t;
        if (t <= 255 && dist >= Math.max(12, field.clientWidth * .038) && dist < field.clientWidth * .46 && dist / Math.max(t, 1) > .19)
            game.roll(dx, dz);
        releaseMove();
    });
    for (const eventName of ["pointercancel", "lostpointercapture"])
        field.addEventListener(eventName, e => {
            if (moveContact?.id === e.pointerId)
                releaseMove();
        });
    window.addEventListener("keydown", e => {
        if (e.ctrlKey || e.metaKey || e.altKey)
            return;
        let key = e.key.toLowerCase();
        if (key === "escape") {
            e.preventDefault();
            if (e.repeat)
                return;
            if (s.aim)
                releaseAim();
            else if (modal)
                close();
            else
                showPause();
            return;
        }
        if (modal) {
            if (key === "tab") {
                const buttons = [...dialog.querySelectorAll("button:not(:disabled)")];
                if (!buttons.length)
                    return;
                if (e.shiftKey && document.activeElement === buttons[0]) {
                    e.preventDefault();
                    buttons.at(-1).focus();
                }
                else if (!e.shiftKey && document.activeElement === buttons.at(-1)) {
                    e.preventDefault();
                    buttons[0].focus();
                }
            }
            return;
        }
        if (["w", "a", "s", "d"].includes(key)) {
            e.preventDefault();
            s.keys.add(key);
        }
        if (e.code === "Space") {
            e.preventDefault();
            if (!e.repeat)
                game.roll(Number(s.keys.has("d")) - Number(s.keys.has("a")), Number(s.keys.has("s")) - Number(s.keys.has("w")));
        }
    });
    window.addEventListener("keyup", e => s.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", cleanInput);
    document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
            cleanInput();
            game.save();
            if (!modal)
                showPause();
        }
    });
    window.addEventListener("pagehide", () => game.save());
    machine.addEventListener("contextmenu", e => e.preventDefault());
    function plot() {
        const el = $("chart"), c = el.getContext("2d"), w = el.width, h = el.height;
        c.clearRect(0, 0, w, h);
        let max = Math.max(55, ...graph) * 1.12;
        for (let i = 0; i < graph.length; i++) {
            let height = Math.max(2, (graph[i] / max) * (h - 5));
            c.fillStyle = i > graph.length - 4 ? "#c7f869" : "#7a9a58";
            c.fillRect(i * w / graph.length, h - height, w / graph.length - 2, height);
        }
    }
    function number(e) {
        let el = document.createElement("span");
        el.className = "damage " + e.tier;
        el.innerHTML = (e.tier === "super" ? "<small>超暴击!!!</small>" : e.tier === "crit" ? "<small>暴击!</small>" : "") + (typeof e.n === "number" ? Rift.fmt(e.n) : e.n);
        $("numbers").append(el);
        floats.push({ el, x: e.x, y: e.y, z: e.z, t: 0, life: e.tier === "super" ? .94 : .72, drift: (Math.random() - .5) * 17 });
        if (floats.length > 25)
            floats.shift().el.remove();
    }
    function frame(real, sim) {
        if (s.aim === null && cardContact)
            releaseAim();
        for (const e of s.events.splice(0))
            switch (e.type) {
                case "toast":
                    toast(e.text);
                    break;
                case "sound":
                    sound(e.name);
                    break;
                case "banner":
                    banner(e.head, e.sub);
                    break;
                case "number":
                    number(e);
                    break;
                case "defeat":
                    showDead();
                    break;
            }
        if (noticeTimer > 0 && (noticeTimer -= real) <= 0)
            $("toast").classList.remove("show");
        for (let i = floats.length - 1; i >= 0; i--) {
            let f = floats[i];
            if (!s.paused)
                f.t += sim;
            let a = f.t / f.life;
            if (a >= 1) {
                f.el.remove();
                floats.splice(i, 1);
                continue;
            }
            let xy = view.project(f.x, f.y, f.z);
            f.el.style.left = xy.x + f.drift * a + "px";
            f.el.style.top = xy.y - a * field.clientWidth * .11 + "px";
            f.el.style.opacity = Math.min(1, (1 - a) * 4);
            f.el.style.scale = String(1 + Math.max(0, .3 - a));
        }
        ;
        if (s.bossId !== seenBoss) {
            seenBoss = s.bossId;
            inspect(seenBoss);
            const target = Rift.bosses[seenBoss];
            $("boss-name").textContent = target.name;
            $("enemy-id").textContent = "/ 0" + (seenBoss + 1);
            $("hud-weak").innerHTML = '<span class="' + target.element + '">' + icon(target.element) + ' 弱' + Rift.elements[target.element] + '</span><span>' + icon("pierce") + ' 弱' + Rift.types[target.type] + '</span>';
        }
        if (s.dirty)
            updateDeck();
        const b = s.b, p = s.p;
        if (s.clock - uiAt > .08 || uiAt < 0) {
            uiAt = s.clock;
            $("wave").textContent = String(s.wave - (s.next > 0 ? 1 : 0)).padStart(2, "0");
            $("boss-hp").style.transform = "scaleX(" + b.hp / b.maxHP + ")";
            $("boss-hp-txt").textContent = Math.ceil(b.hp / b.maxHP * 100) + "%";
            $("boss-st").style.transform = "scaleX(" + b.st / b.maxSt + ")";
            machine.classList.toggle("heat", b.heat > 0);
            machine.classList.toggle("broken", b.broken > 0);
            $("stagger-label").textContent = b.broken ? "击溃" : b.heat ? "HEAT" : "韧性";
            $("boss-mode").textContent = b.broken ? "BREAK · " + b.broken.toFixed(1) + "s" : b.heat ? "HEAT · " + b.heat.toFixed(1) + "s" : "交战中";
            $("player-hp").style.transform = "scaleX(" + p.hp / 100 + ")";
            $("player-hp-txt").textContent = Math.ceil(p.hp);
            $("roll-state").textContent = p.rollCD ? "◇ 翻滚 " + p.rollCD.toFixed(1) + "s" : "◆ 翻滚就绪";
            $("roll-state").classList.toggle("cool", p.rollCD > 0);
            $("buffs").textContent = [p.enchant ? "冰刃 " + Math.ceil(p.enchant) + "s" : "", p.shield ? "盾 " + p.shield : "", p.haste ? "速射 " + Math.ceil(p.haste) + "s" : "", p.speed ? "疾行 " + Math.ceil(p.speed) + "s" : ""].filter(Boolean).join(" · ");
            $("flash").style.opacity = String(Math.max(0, s.shake - .14) * .77);
        }
        if (s.revision !== revision) {
            revision = s.revision;
            $("logs").innerHTML = s.logs.slice(0, 4).map(l => '<div class="log ' + l.tone + '"><time>' + String(Math.floor(l.t / 60)).padStart(2, "0") + ":" + String(Math.floor(l.t % 60)).padStart(2, "0") + '</time><span>' + l.text + '</span></div>').join("");
        }
        if (s.time - chartAt >= .35) {
            chartAt = s.time;
            let dps = s.hits.reduce((n, h) => h.t >= s.time - 2 ? n + h.n : n, 0) / 2;
            $("dps").textContent = Rift.fmt(dps);
            graph.shift();
            graph.push(dps);
            plot();
        }
    }
    updateDeck();
    return { frame };
};
