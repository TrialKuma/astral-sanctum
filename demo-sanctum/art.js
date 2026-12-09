"use strict";
(() => {
  const TAU = Math.PI * 2;

  function seededRandom(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // 1. 生成 1024x1024 奇幻星盘圣殿高清石砖+黄金星轨地面贴图
  function createSanctumFloorCanvas() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 1024;
    const g = c.getContext("2d");
    const rand = seededRandom(20261209);

    // 暖灰褐黑曜大理石底色（提亮明度，保证3D场景清晰通透！）
    const bg = g.createRadialGradient(512, 512, 40, 512, 512, 680);
    bg.addColorStop(0, "#463d38");
    bg.addColorStop(0.52, "#352e2b");
    bg.addColorStop(1, "#221d1c");
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 1024);

    // 错缝古神殿石板砖块与每块砖的明暗倒角
    const rows = 16, cols = 12;
    const bw = 1024 / cols, bh = 1024 / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const x = col * bw + offset;
        const y = r * bh;
        const shade = (rand() - 0.5) * 16;
        g.fillStyle = `rgba(${68 + shade}, ${59 + shade}, ${55 + shade}, 0.42)`;
        g.fillRect(x + 2, y + 2, bw - 4, bh - 4);

        // 砖块高光上沿与暗部下沿
        g.strokeStyle = "rgba(255, 236, 205, 0.08)";
        g.lineWidth = 1.5;
        g.strokeRect(x + 2.5, y + 2.5, bw - 5, bh - 5);

        // 砖缝凹槽
        g.strokeStyle = "rgba(12, 9, 10, 0.65)";
        g.lineWidth = 3;
        g.strokeRect(x, y, bw, bh);
      }
    }

    // 细腻石材风化颗粒与细微裂纹
    for (let i = 0; i < 2200; i++) {
      const x = rand() * 1024, y = rand() * 1024, sz = 1 + rand() * 2.2;
      g.fillStyle = rand() > 0.5 ? "rgba(255,240,215,0.045)" : "rgba(0,0,0,0.12)";
      g.fillRect(x, y, sz, sz);
    }

    // 中央大型黄金占星仪镶嵌法阵
    g.save();
    g.translate(512, 512);

    // 外层导魔暗金圆环
    const rings = [
      { r: 410, w: 6, col: "rgba(217, 160, 75, 0.34)" },
      { r: 392, w: 2, col: "rgba(253, 224, 138, 0.25)" },
      { r: 286, w: 5, col: "rgba(217, 160, 75, 0.38)" },
      { r: 270, w: 1.5, col: "rgba(125, 211, 252, 0.22)" },
      { r: 148, w: 4, col: "rgba(245, 182, 76, 0.42)" }
    ];
    rings.forEach(({ r, w, col }) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    });

    // 十二宫星轨刻度与几何六芒阵
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const r1 = i % 2 === 0 ? 286 : 374;
      g.strokeStyle = i % 2 === 0 ? "rgba(245, 182, 76, 0.32)" : "rgba(245, 182, 76, 0.16)";
      g.lineWidth = i % 2 === 0 ? 2.5 : 1.2;
      g.beginPath();
      g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      g.lineTo(Math.cos(a) * 410, Math.sin(a) * 410);
      g.stroke();
    }

    // 双重交错正四角星盘
    for (let rot = 0; rot < 2; rot++) {
      g.save();
      g.rotate((rot * Math.PI) / 4);
      g.strokeStyle = "rgba(234, 179, 8, 0.24)";
      g.lineWidth = 2.5;
      g.strokeRect(-202, -202, 404, 404);
      g.restore();
    }

    // 核心微光阵眼
    const coreGlow = g.createRadialGradient(0, 0, 8, 0, 0, 145);
    coreGlow.addColorStop(0, "rgba(251, 191, 36, 0.22)");
    coreGlow.addColorStop(0.6, "rgba(56, 189, 248, 0.08)");
    coreGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = coreGlow;
    g.beginPath();
    g.arc(0, 0, 145, 0, TAU);
    g.fill();

    g.restore();
    return c;
  }

  // 2. 柔和发光粒子贴图 & 贴地魔法阵瞄准贴图
  function createSoftGlowCanvas() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.22, "rgba(255,255,255,0.82)");
    gr.addColorStop(0.55, "rgba(255,255,255,0.24)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    return c;
  }

  function createRunicCircleCanvas() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");
    g.translate(128, 128);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 5;
    g.beginPath(); g.arc(0, 0, 118, 0, TAU); g.stroke();
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(0, 0, 102, 0, TAU); g.stroke();

    // 八芒符文齿
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      g.beginPath();
      g.moveTo(Math.cos(a) * 102, Math.sin(a) * 102);
      g.lineTo(Math.cos(a) * 118, Math.sin(a) * 118);
      g.stroke();
    }
    g.lineWidth = 2;
    for (let k = 0; k < 2; k++) {
      g.save();
      g.rotate((k * Math.PI) / 3);
      g.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU - Math.PI / 2;
        const x = Math.cos(a) * 98, y = Math.sin(a) * 98;
        i === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.closePath();
      g.stroke();
      g.restore();
    }
    return c;
  }

  // 3. 高精度塔罗/MFF奇幻原画技能卡面绘制（4张专属立绘！）
  function paintSkillCardArt(canvas, cardId) {
    const w = 260, h = 156;
    canvas.width = w;
    canvas.height = h;
    const g = c2d(canvas);
    const rand = seededRandom(cardId.length * 9973 + cardId.charCodeAt(0) * 131);

    if (cardId === "frost_blade") {
      // 《寒霜武器》：极光深蓝底 + 斜贯画面的苍蓝冰晶魔剑 + 六棱雪芒
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#081c30");
      bg.addColorStop(0.55, "#0d3b66");
      bg.addColorStop(1, "#164e63");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      radialGlow(g, 145, 72, 115, "rgba(56, 189, 248, 0.55)");

      // 寒冰背光冰刺群
      for (let i = 0; i < 9; i++) {
        const x = 45 + i * 22, y = 128 - (i % 3) * 18;
        drawCrystal(g, x, y, 14 + (i % 3) * 6, 55 + (i % 4) * 18, -0.55, ["#0284c7", "#38bdf8", "#e0f2fe"]);
      }

      // 主体冰晶圣剑斜斩
      g.save();
      g.translate(135, 78);
      g.rotate(-0.62);
      // 剑刃多切面
      poly(g, [[-12, 65], [-16, -52], [0, -88], [16, -52], [12, 65]], "#7dd3fc", "#ffffff", 1.5);
      poly(g, [[0, -88], [16, -52], [12, 65], [0, 65]], "#0ea5e9");
      poly(g, [[-5, 55], [0, -76], [5, 55]], "#f0f9ff");
      // 华丽冰翼剑格
      poly(g, [[-42, 48], [-12, 36], [0, 46], [12, 36], [42, 48], [14, 58], [-14, 58]], "#f59e0b", "#fef3c7", 1.2);
      g.restore();

      drawStarflare(g, 172, 40, 26, "#ffffff");
    } else if (cardId === "blazing_gale") {
      // 《燎原焚风》：暗红金流火风暴 + 翠金风刃气旋
      const bg = g.createLinearGradient(0, h, w, 0);
      bg.addColorStop(0, "#2a0a08");
      bg.addColorStop(0.55, "#7c2d12");
      bg.addColorStop(1, "#1e2923");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      radialGlow(g, 130, 82, 125, "rgba(251, 146, 60, 0.62)");

      // 多层交织的烈焰与翠风流光丝带
      for (let i = 0; i < 8; i++) {
        const y = 136 - i * 14;
        const rx = 28 + i * 9;
        g.save();
        g.translate(130 + Math.sin(i * 0.9) * 12, y);
        g.rotate(-0.12 + i * 0.04);
        g.strokeStyle = i % 3 === 0 ? "#6ee7b7" : i % 2 === 0 ? "#fde047" : "#fb923c";
        g.lineWidth = 6 - i * 0.4;
        g.beginPath();
        g.ellipse(0, 0, rx, rx * 0.34, 0, 0.2, Math.PI * 1.65);
        g.stroke();
        g.restore();
      }
      // 冲天火舌核心
      poly(g, [[95, 148], [112, 85], [134, 18], [156, 82], [174, 148], [134, 122]], "rgba(254, 240, 138, 0.85)");
      drawStarflare(g, 134, 46, 22, "#fef9c3");
    } else if (cardId === "frostfire_lotus") {
      // 《霜烬冰莲》：左冰蓝右赤炎对称绽放的八瓣魔导冰莲
      const bg = g.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, "#0f172a");
      bg.addColorStop(0.5, "#31102f");
      bg.addColorStop(1, "#431407");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      radialGlow(g, 130, 86, 110, "rgba(244, 114, 182, 0.42)");
      radialGlow(g, 130, 86, 65, "rgba(253, 224, 71, 0.65)");

      // 绽放的冰与火晶瓣
      const petals = 10;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * TAU - Math.PI / 2;
        const isFire = Math.cos(a) > 0;
        const cols = isFire ? ["#c2410c", "#fb923c", "#fef08a"] : ["#0369a1", "#38bdf8", "#e0f2fe"];
        drawCrystal(g, 130 + Math.cos(a) * 16, 88 + Math.sin(a) * 14, 18, 64, a + Math.PI / 2, cols);
      }
      drawStarflare(g, 130, 84, 30, "#ffffff");
    } else {
      // 《天火群星坠》：撕裂紫金星穹 + 6颗拖尾双极陨星轰落法阵
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#1a1033");
      bg.addColorStop(0.6, "#451a14");
      bg.addColorStop(1, "#1c130d");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      radialGlow(g, 185, 32, 110, "rgba(250, 204, 21, 0.52)");

      const meteors = [
        [205, 22, 88, 122, 16, "#f97316", "#fef08a"],
        [152, 14, 52, 96, 11, "#38bdf8", "#e0f2fe"],
        [235, 58, 142, 136, 13, "#fb923c", "#fffbeb"],
        [115, 28, 32, 88, 9, "#34d399", "#ecfdf5"]
      ];
      meteors.forEach(([sx, sy, tx, ty, rad, tailCol, coreCol]) => {
        const gr = g.createLinearGradient(sx, sy, tx, ty);
        gr.addColorStop(0, "transparent");
        gr.addColorStop(1, tailCol);
        g.strokeStyle = gr;
        g.lineWidth = rad * 1.35;
        g.lineCap = "round";
        g.beginPath(); g.moveTo(sx, sy); g.lineTo(tx, ty); g.stroke();

        g.fillStyle = coreCol;
        g.beginPath(); g.arc(tx, ty, rad * 0.72, 0, TAU); g.fill();
        drawStarflare(g, tx, ty, rad * 1.4, "#ffffff");
      });
    }

    // 星尘点缀与内暗角框
    for (let i = 0; i < 28; i++) {
      const x = rand() * w, y = rand() * h, r = 0.8 + rand() * 1.8;
      g.fillStyle = i % 3 === 0 ? "#fef08a" : "rgba(255,255,255,0.65)";
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    const vig = g.createLinearGradient(0, h * 0.45, 0, h);
    vig.addColorStop(0, "rgba(10, 8, 14, 0)");
    vig.addColorStop(1, "rgba(10, 8, 14, 0.88)");
    g.fillStyle = vig;
    g.fillRect(0, 0, w, h);
  }

  // 4. 左侧圣殿图鉴：Boss 羊皮暗金蓝图徽章绘制
  function paintBossPortrait(canvas, styleKey) {
    const w = 480, h = 230;
    canvas.width = w;
    canvas.height = h;
    const g = c2d(canvas);

    const bg = g.createRadialGradient(240, 115, 16, 240, 115, 250);
    bg.addColorStop(0, styleKey === "golem" ? "#3b2118" : styleKey === "prism" ? "#112e42" : "#12332b");
    bg.addColorStop(1, "#120f14");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    // 占星测量同心环与十字刻度线
    g.strokeStyle = "rgba(245, 182, 76, 0.18)";
    g.lineWidth = 1.2;
    [56, 92, 130].forEach(r => { g.beginPath(); g.arc(240, 115, r, 0, TAU); g.stroke(); });
    g.beginPath(); g.moveTo(40, 115); g.lineTo(440, 115); g.moveTo(240, 15); g.lineTo(240, 215); g.stroke();

    const colMain = styleKey === "golem" ? "#fb923c" : styleKey === "prism" ? "#38bdf8" : "#34d399";
    const colSub = styleKey === "golem" ? "#fde047" : styleKey === "prism" ? "#e0f2fe" : "#bbf7d0";
    radialGlow(g, 240, 115, 95, colMain + "55");

    g.save();
    g.translate(240, 118);
    if (styleKey === "golem") {
      // 熔核重铠巨神剪影
      poly(g, [[-44, -26], [-28, -58], [28, -58], [44, -26], [34, 48], [-34, 48]], "#29201e", colMain, 2.2);
      poly(g, [[-82, -8], [-52, -38], [-42, 34], [-74, 42]], "#3b2a24", colMain, 2);
      poly(g, [[82, -8], [52, -38], [42, 34], [74, 42]], "#3b2a24", colMain, 2);
      poly(g, [[-26, -54], [-48, -86], [-12, -62]], "#451a03", colSub, 1.8);
      poly(g, [[26, -54], [48, -86], [12, -62]], "#451a03", colSub, 1.8);
      drawStarflare(g, 0, -4, 28, colSub);
    } else if (styleKey === "prism") {
      // 霜棘冰冠女皇剪影
      for (let i = -2; i <= 2; i++) {
        drawCrystal(g, i * 28, -6, 14, 72 - Math.abs(i) * 10, i * 0.24, ["#0c4a6e", colMain, colSub]);
      }
      poly(g, [[0, -78], [32, -16], [0, 66], [-32, -16]], "#0ea5e9", colSub, 2.2);
      drawStarflare(g, 0, -14, 26, "#ffffff");
    } else {
      // 狂岚四翼神像剪影
      [-1, 1].forEach(s => {
        poly(g, [[s * 18, -22], [s * 96, -56], [s * 76, -8], [s * 18, 6]], "#065f46", colMain, 2);
        poly(g, [[s * 16, 4], [s * 82, 12], [s * 58, 42], [s * 14, 28]], "#064e3b", colSub, 1.6);
      });
      poly(g, [[0, -68], [24, -22], [14, 58], [-14, 58], [-24, -22]], "#115e59", colSub, 2.2);
      drawStarflare(g, 0, -24, 24, colSub);
    }
    g.restore();
  }

  function c2d(c) { return c.getContext("2d"); }
  function radialGlow(g, x, y, r, color) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, color);
    gr.addColorStop(1, "transparent");
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function poly(g, pts, fill, stroke, lw = 1) {
    g.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
  }
  function drawCrystal(g, x, y, w, h, rot, [dark, mid, light]) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    poly(g, [[0, -h * 0.62], [w * 0.55, -h * 0.08], [0, h * 0.38], [-w * 0.55, -h * 0.08]], mid, light, 1);
    poly(g, [[0, -h * 0.62], [w * 0.55, -h * 0.08], [0, h * 0.38]], dark);
    poly(g, [[0, -h * 0.62], [-w * 0.55, -h * 0.08], [0, -h * 0.02]], light);
    g.restore();
  }
  function drawStarflare(g, x, y, r, col) {
    radialGlow(g, x, y, r * 1.4, col);
    g.fillStyle = "#ffffff";
    poly(g, [[x, y - r], [x + r * 0.18, y - r * 0.18], [x + r, y], [x + r * 0.18, y + r * 0.18], [x, y + r], [x - r * 0.18, y + r * 0.18], [x - r, y], [x - r * 0.18, y - r * 0.18]], "#ffffff");
  }

  window.AstralArt = {
    createSanctumFloorCanvas,
    createSoftGlowCanvas,
    createRunicCircleCanvas,
    paintSkillCardArt,
    paintBossPortrait
  };
})();
