"use strict";
(() => {
    const tau = Math.PI * 2;
    function poly(c, points, fill, stroke) {
        c.beginPath();
        points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
        c.closePath();
        if (fill) {
            c.fillStyle = fill;
            c.fill();
        }
        if (stroke) {
            c.strokeStyle = stroke;
            c.stroke();
        }
    }
    function line(c, x, y, X, Y, color, w = 1) {
        c.strokeStyle = color;
        c.lineWidth = w;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(X, Y);
        c.stroke();
    }
    function halo(c, x, y, r, col) {
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, col);
        g.addColorStop(1, "transparent");
        c.fillStyle = g;
        c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    Rift.cardArt = function (canvas, id) {
        const w = 300, h = 218;
        canvas.width = w;
        canvas.height = h;
        const c = canvas.getContext("2d");
        const rand = Rift.rng(414 + id * 772);
        const palette = [["#0b263c", "#12679a", "#71e5ff", "#edffff"], ["#361a1a", "#bf3e22", "#ffa23f", "#fff4b3"], ["#142333", "#386eac", "#b0eaff", "#ffffff"], ["#241a3b", "#7745b2", "#d2a5ff", "#fff3ff"], ["#0e282a", "#16897a", "#8bffcd", "#ffffff"]][id];
        const [dark, mid, bright, white] = palette;
        c.fillStyle = dark;
        c.fillRect(0, 0, w, h);
        halo(c, 148, 113, 165, mid);
        for (let i = 0; i < 65; i++) {
            const x = rand() * w, y = rand() * h, d = 10 + rand() * 93;
            line(c, x, y, x + d, y - d * .68, bright + Math.floor(12 + rand() * 50).toString(16).padStart(2, "0"), .5 + rand() * 2);
        }
        function shard(x, y, len, width, tilt, colors = palette) {
            c.save();
            c.translate(x, y);
            c.rotate(tilt);
            const a = [0, -len * .65], b = [width * .53, -len * .04], d = [0, len * .38], e = [-width * .52, len * .1], f = [width * .10, -len * .01];
            poly(c, [a, b, d, e], colors[1]);
            poly(c, [a, f, e], colors[2]);
            poly(c, [a, b, f], colors[3]);
            poly(c, [e, f, d], colors[1]);
            poly(c, [f, b, d], colors[2]);
            line(c, ...a, ...e, white + "a0", 1.5);
            c.restore();
        }
        function ribbon(x, y, r, angle, thick, col, extent) {
            c.save();
            c.translate(x, y);
            c.rotate(angle);
            c.scale(1, .44);
            const pts = [];
            for (let i = 0; i <= 32; i++) {
                let t = i / 32, a = t * extent;
                pts.push([Math.cos(a) * r, Math.sin(a) * r]);
            }
            for (let i = 32; i >= 0; i--) {
                let t = i / 32, a = t * extent, k = r - thick * Math.sin(t * Math.PI);
                pts.push([Math.cos(a) * k, Math.sin(a) * k]);
            }
            poly(c, pts, col);
            c.restore();
        }
        if (id === 0) {
            halo(c, 155, 120, 90, "#53cdffc0");
            [[85, 144, 89, 31, .38], [121, 131, 134, 44, .36], [162, 109, 182, 52, .47], [202, 112, 132, 38, .62], [222, 140, 79, 28, .86]].forEach(a => shard(...a));
            ribbon(143, 154, 92, -.32, 6, white, 4.8);
        }
        else if (id === 1) {
            for (let i = 0; i < 7; i++) {
                const y = 159 - i * 15, r = 72 - i * 6;
                let x = 142 + Math.sin(i * .75) * 15;
                poly(c, [[x - r, y + 19], [x - r * .7, y - 3], [x + r * .4, y - 25], [x + r * 1.1, y - 53], [x + r * .6, y - 17], [x - r * .1, y + 8]], i % 2 ? bright : "#e55728");
                ribbon(x, y, r, .12 - i * .055, 16, i % 2 ? white : bright, 5.1);
            }
            poly(c, [[128, 191], [159, 160], [203, 144], [160, 174]], white);
        }
        else if (id === 2) {
            const warm = ["#331d24", "#aa3821", "#ff9954", "#ffe6a1"];
            for (let i = 0; i < 13; i++) {
                let a = i * tau / 13 + .2, r = 23 + rand() * 42;
                shard(145 + Math.sin(a) * r, 118 - Math.cos(a) * r, 46 + rand() * 80, 14 + rand() * 17, a, i % 3 ? palette : warm);
            }
            halo(c, 147, 116, 47, "#ffab60d0");
            shard(155, 106, 157, 43, .68);
            shard(119, 124, 105, 26, -.63, warm);
        }
        else {
            const warm = id === 3 ? "#ffad67" : "#a9ffbb", cold = id === 3 ? "#80dcff" : "#7ce6ff";
            halo(c, 152, 115, 105, mid);
            for (let i = 0; i < 9; i++) {
                let a = i * .68;
                let r = 60 + i * 4;
                ribbon(151, 110, r, a, 8 + i % 4 * 4, [bright, warm, cold][i % 3], 3.8 + i % 3 * .5);
            }
            halo(c, 151, 110, 46, bright);
            const pts = [];
            for (let i = 0; i < 16; i++) {
                let a = i * tau / 16, r = i % 2 ? 11 : i % 4 ? 33 : 48;
                pts.push([151 + Math.cos(a) * r, 110 + Math.sin(a) * r]);
            }
            poly(c, pts, white);
        }
        for (let i = 0; i < 42; i++) {
            let x = rand() * w, y = rand() * h, r = rand() * 2.5 + .5;
            poly(c, [[x - r, y], [x, y - r * 2], [x + r, y], [x, y + r * 2]], i % 4 ? bright + "a8" : white);
        }
        let shade = c.createLinearGradient(0, 0, 0, h);
        shade.addColorStop(0, "#08101a30");
        shade.addColorStop(.65, "transparent");
        shade.addColorStop(1, "#0a111a90");
        c.fillStyle = shade;
        c.fillRect(0, 0, w, h);
    };
    Rift.floorArt = function () {
        const canvas = document.createElement("canvas");
        canvas.width = 1120;
        canvas.height = 1920;
        const c = canvas.getContext("2d");
        const rand = Rift.rng(811);
        const w = 1120, h = 1920;
        c.fillStyle = "#39464c";
        c.fillRect(0, 0, w, h);
        for (let j = 0; j < 10; j++)
            for (let i = 0; i < 6; i++) {
                let x = i * 192 + (j % 2 ? -88 : 0), y = j * 206 - 15, g = 64 + Math.floor(rand() * 13);
                c.fillStyle = `rgb(${g - 6},${g + 4},${g + 8})`;
                c.fillRect(x + 2, y + 2, 189, 203);
                line(c, x, y, x + 192, y, "#19262b", 3);
                line(c, x + 1, y, x + 1, y + 206, "#1c2a31", 2);
                line(c, x + 2, y + 3, x + 190, y + 3, "#87909566");
                for (const dx of [8, 182])
                    for (const dy of [9, 196]) {
                        c.fillStyle = "#29353a";
                        c.fillRect(x + dx, y + dy, 3, 4);
                    }
            }
        for (let i = 0; i < 105; i++) {
            const k = rand(), x = rand() * w, y = rand() * h, r = 40 + rand() * 180;
            halo(c, x, y, r, k > .6 ? "#a6afa51d" : "#18272c29");
        }
        for (let i = 0; i < 48000; i++) {
            let k = rand();
            c.fillStyle = k > .53 ? "#e1f2ff0b" : "#12232c12";
            let x = rand() * w, y = rand() * h;
            c.fillRect(x, y, rand() * 2 + 1, rand() * 2 + 1);
        }
        for (let i = 0; i < 1000; i++) {
            let x = rand() * w, y = rand() * h, l = 4 + rand() * 25;
            line(c, x, y, x + l, y - l * rand() * .58, i % 3 ? "#ceddda18" : "#192a3030", rand() * 1.8);
        }
        function oct(x, y, W, H, k, col, width) {
            const pts = [[x + k, y], [x + W - k, y], [x + W, y + k], [x + W, y + H - k], [x + W - k, y + H], [x + k, y + H], [x, y + H - k], [x, y + k]];
            c.lineWidth = width;
            poly(c, pts, null, col);
        }
        oct(78, 96, 964, 1728, 143, "#18282e", 17);
        oct(79, 98, 962, 1724, 141, "#929a8255", 4);
        oct(104, 126, 912, 1668, 126, "#b6a76b79", 4);
        oct(168, 228, 784, 1464, 120, "#b3bbb14d", 3);
        for (const y of [164, 1660]) {
            for (let x = 243; x < 885; x += 98) {
                poly(c, [[x, y + 12], [x + 15, y], [x + 89, y], [x + 89, y + 51], [x + 77, y + 65], [x, y + 65]], "#243239", "#7d878677");
                for (let k = 0; k < 6; k++) {
                    line(c, x + 11, y + 10 + k * 8, x + 77, y + 10 + k * 8, "#122229", 3);
                    line(c, x + 11, y + 12 + k * 8, x + 77, y + 12 + k * 8, "#657274", 1);
                }
            }
        }
        for (let y of [307, 1380])
            for (let side of [0, 1]) {
                const x = side ? 806 : 169;
                for (let i = 0; i < 5; i++)
                    poly(c, [[x + i * 22, y], [x + i * 22 + 13, y], [x + i * 22 - 5, y + 28], [x + i * 22 - 18, y + 28]], "#d0ac539f");
                line(c, x - 18, y + 36, x + 106, y + 36, "#b5b4a280", 2);
            }
        for (let side of [0, 1])
            for (let j = 0; j < 7; j++) {
                let x = side ? 982 : 84, y = 305 + j * 194;
                c.fillStyle = "#27363a";
                c.fillRect(x, y, 53, 93);
                c.strokeStyle = "#7f8e9166";
                c.strokeRect(x, y, 53, 93);
                for (let k = 0; k < 10; k++)
                    line(c, x + 8, y + 7 + k * 8, x + 44, y + 7 + k * 8, "#112128", 3);
                for (let k = 0; k < 4; k++)
                    poly(c, [[x + 2 + k * 12, y + 111], [x + 9 + k * 12, y + 111], [x + 3 + k * 12, y + 124], [x - 4 + k * 12, y + 124]], "#b5a45caa");
            }
        c.save();
        c.translate(w / 2, h * .5);
        for (const r of [214, 227, 238, 368]) {
            c.strokeStyle = r === 227 ? "#b9c3b23f" : "#25343c80";
            c.lineWidth = r === 227 ? 4 : 2;
            c.beginPath();
            c.arc(0, 0, r, 0, tau);
            c.stroke();
        }
        for (let i = 0; i < 80; i++) {
            const a = i * tau / 80, r = 229;
            line(c, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * (r + (i % 5 ? 5 : 13)), Math.sin(a) * (r + (i % 5 ? 5 : 13)), "#bfc9bf50", 2);
        }
        for (let k = 0; k < 8; k++) {
            let a = k * tau / 8;
            c.strokeStyle = k % 2 ? "#c1bc9666" : "#d2a956a8";
            c.lineWidth = k % 2 ? 4 : 9;
            c.beginPath();
            c.arc(0, 0, 287, a + .10, a + .47);
            c.stroke();
            c.strokeStyle = "#18292fa0";
            c.lineWidth = 6;
            c.beginPath();
            c.arc(0, 0, 298, a + .08, a + .66);
            c.stroke();
            c.save();
            c.rotate(a);
            for (let j = 0; j < 3; j++)
                poly(c, [[307, -6 + j * 9], [319, -6 + j * 9], [324, -1 + j * 9], [312, -1 + j * 9]], "#c6ba8b80");
            c.restore();
        }
        line(c, -320, 0, 320, 0, "#d0d9d029", 2);
        line(c, 0, -310, 0, 310, "#d0d9d029", 2);
        c.restore();
        for (let k = 0; k < 100; k++) {
            let x = 150 + rand() * 820, y = 180 + rand() * 1550;
            line(c, x - 3, y, x + 3, y, "#d6e2d948");
            line(c, x, y - 3, x, y + 3, "#d6e2d948");
        }
        c.fillStyle = "#cfcd9f66";
        c.font = "bold 68px Bahnschrift, sans-serif";
        c.fillText("A–01", 176, 430);
        c.font = "18px Consolas";
        c.fillText("CORE CHAMBER", 178, 459);
        c.save();
        c.translate(856, 1510);
        c.rotate(-Math.PI / 2);
        c.font = "bold 30px Bahnschrift";
        c.fillStyle = "#c3caba45";
        c.fillText("SECTOR / 01", 0, 0);
        c.restore();
        return canvas;
    };
})();
