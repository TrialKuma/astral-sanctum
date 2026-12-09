"use strict";
(async function start() {
    const getThree = async () => {
        if (location.protocol !== "file:")
            return import("../vendor/three.module.min.js");
        // Browsers restrict file:// ES module imports. This classic build uses the same local distribution.
        await new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "./three.file.min.js";
            script.onload = resolve;
            script.onerror = () => reject(new Error("本地 Three.js 加载失败"));
            document.head.append(script);
        });
        return window.RiftFileThree;
    };
    try {
        const T = await getThree(), view = Rift.makeScene(T);
        let saved = {};
        try {
            saved = JSON.parse(localStorage.getItem("rift-arena-v03") || "{}") || {};
        }
        catch { }
        const game = Rift.newCombat(view, saved), ui = Rift.connectUI(game, view);
        Rift.game = game;
        let last = performance.now(), lastPaused = false;
        const frame = now => {
            const real = Math.min(.12, Math.max(0, (now - last) / 1000));
            last = now;
            let remaining = real, sim = 0;
            while (remaining > .00001) {
                const dt = Math.min(1 / 60, remaining);
                sim += game.update(dt);
                remaining -= dt;
            }
            if (!game.s.paused || !lastPaused)
                view.render(game.s, sim);
            ui.frame(real, sim);
            lastPaused = game.s.paused;
            requestAnimationFrame(frame);
        };
        view.render(game.s, 0);
        ui.frame(0, 0);
        document.documentElement.dataset.ready = "true";
        requestAnimationFrame(frame);
    }
    catch (err) {
        console.error(err);
        const el = document.getElementById("overlay");
        el.hidden = false;
        document.getElementById("dialog").innerHTML = '<div class="fatal"><h3>战场初始化失败</h3><p>请使用支持 WebGL 2 的浏览器并启用图形加速。</p><code></code></div>';
        el.querySelector("code").textContent = String(err.message || err);
    }
})();
