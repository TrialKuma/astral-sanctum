"use strict";
const Coast = (() => {
  // 保持七岛地形与 model.js 地标建筑坐标100%对齐，通过高移速+全岛高密度怪群+一键折跃消灭跑路空窗
  const islands = [
    { id: "port", name: "长明渡",   x: -4,  z: 62,  rx: 27, rz: 19, seed: 1,  color: "#4e6b58", rock: "#4f4339", icon: "渡", text: "猎魔人登陆港，灯塔圣火旁自动快速回满生命。", label: [-3, 66] },
    { id: "wood", name: "鹿角林",   x: -62, z: 40,  rx: 31, rz: 24, seed: 3,  color: "#3d664c", rock: "#4a473e", icon: "林", text: "高密度苔角鹿群猎场，猎取【灵鹿角】叠高生命与护盾上限。", label: [-65, 50] },
    { id: "salt", name: "绯盐田",   x: 60,  z: 42,  rx: 31, rz: 22, seed: 6,  color: "#a8684c", rock: "#6e4d3e", icon: "盐", text: "赤色盐池蟹巢，猎取【绯盐核】指数叠乘独立攻击乘区！", label: [65, 52] },
    { id: "tide", name: "听潮滩",   x: 0,   z: 5,   rx: 26, rz: 19, seed: 8,  color: "#48756e", rock: "#465750", icon: "潮", text: "中枢潮仪滩涂，猎取【潮纹珠】狂堆暴击率与超暴击率！", label: [0, 11] },
    { id: "bell", name: "沉钟采场", x: -64, z: -23, rx: 30, rz: 27, seed: 13, color: "#876c4f", rock: "#4d474b", icon: "钟", text: "V血首领【守钟巨像】盘踞处！首杀夺取3珠破甲卡「霜烬爆晶」，并叠高弱点与削韧乘区。", label: [-65, -13] },
    { id: "sail", name: "白帆台地", x: 62,  z: -24, rx: 30, rz: 25, seed: 11, color: "#9c8d56", rock: "#635544", icon: "帆", text: "V血首领【白帆领航者】猎场！首杀夺取4珠禁咒「冰炎双生岚」，并叠高攻速与产珠效率。", label: [68, -13] },
    { id: "star", name: "逆星台",   x: 3,   z: -72, rx: 29, rz: 20, seed: 19, color: "#586882", rock: "#454659", icon: "星", text: "终极V血【守夜灯皇】王座！每次讨伐直接令全岛晋升深渊阶位，暴涨击溃与超暴倍率！", label: [3, -58] }
  ];

  const bridges = [
    ["port", "wood", [-23, 59], [-43, 48], 4.6],
    ["port", "salt", [16, 59],  [39, 48],  4.6],
    ["port", "tide", [-4, 48],  [-2, 18],  5.0],
    ["wood", "bell", [-67, 23], [-67, -4], 4.4],
    ["salt", "sail", [65, 26],  [67, -6],  4.4],
    ["bell", "tide", [-44, -16],[-18, 0],  4.6],
    ["sail", "tide", [41, -15], [18, 1],   4.6],
    ["tide", "star", [2, -8],   [3, -57],  5.6]
  ].map(([from, to, a, b, width]) => ({ from, to, a, b, width, gate: to === "star" }));

  // 六大真·独立乘区精华（指数/高斜率乘算，彻底取代 18+2 蚊子腿加法！）
  const resources = {
    salt:   { name: "绯盐核",   stat: "攻击增幅区", unit: "×1.18/枚", color: "#ff8a65" },
    bronze: { name: "古钟髓",   stat: "弱点与削韧", unit: "+18%/枚",  color: "#fbbf24" },
    pearl:  { name: "潮纹珠",   stat: "暴击与超暴", unit: "+4%/枚",   color: "#38bdf8" },
    silk:   { name: "疾风羽",   stat: "攻速与产珠", unit: "+14%/枚",  color: "#4ade80" },
    ember:  { name: "逆星星火", stat: "击溃与超暴伤",unit: "+0.75×/枚",color: "#e879f9" },
    bud:    { name: "灵鹿角",   stat: "生命与护盾", unit: "+25%/枚",  color: "#a3e635" }
  };

  // 普通怪 3.5s 极速重生爽刷爆珠；三大 V血首领高血高韧密集弹幕，首杀直接夺取新技能卡！
  const species = {
    dockCrab:{ name: "精英·钟壳巨蟹", home: "port", kind: "bellcrab", loot: "salt",   amount: 2, hp: 2400,  poise: 80,  pattern: "slam",      element: "ice",  impact: "pierce", power: 18, size: 1.55, respawn: 6.0 },
    deer:    { name: "苔角鹿",       home: "wood", kind: "stag",     loot: "bud",    amount: 1, hp: 580,   poise: 26,  pattern: "charge",    element: "fire", impact: "slash",  power: 12, size: 1.05, respawn: 3.5 },
    crab:    { name: "绯盐蟹",       home: "salt", kind: "crab",     loot: "salt",   amount: 1, hp: 650,   poise: 28,  pattern: "slam",      element: "ice",  impact: "blunt",  power: 14, size: 1.05, respawn: 3.5 },
    snail:   { name: "潮纹螺",       home: "tide", kind: "snail",    loot: "pearl",  amount: 1, hp: 820,   poise: 34,  pattern: "ring",      element: "wind", impact: "pierce", power: 15, size: 1.1,  respawn: 3.8 },
    shell:   { name: "铜甲战兽",     home: "bell", kind: "brute",    loot: "bronze", amount: 1, hp: 1350,  poise: 46,  pattern: "slam",      element: "ice",  impact: "pierce", power: 18, size: 1.05, respawn: 4.2 },
    ray:     { name: "帆翼风鳐",     home: "sail", kind: "ray",      loot: "silk",   amount: 1, hp: 1280,  poise: 44,  pattern: "fan",       element: "fire", impact: "slash",  power: 17, size: 1.1,  respawn: 4.2 },
    keeper:  { name: "V血·守钟巨像", home: "bell", kind: "brute",    loot: "bronze", amount: 4, seal: "bell", unlockSkill: 2, isBoss: true, hp: 14500, poise: 185, pattern: "boss_bell", element: "ice",  impact: "pierce", power: 28, size: 1.95, respawn: 8.5 },
    skipper: { name: "V血·白帆领航者",home: "sail", kind: "ray",     loot: "silk",   amount: 4, seal: "sail", unlockSkill: 3, isBoss: true, hp: 16500, poise: 195, pattern: "boss_sail", element: "fire", impact: "slash",  power: 28, size: 1.95, respawn: 8.5 },
    warden:  { name: "V血·守夜灯皇", home: "star", kind: "warden",   loot: "ember",  amount: 3, isBoss: true, hp: 46000, poise: 260, pattern: "boss_star", element: "wind", impact: "blunt",  power: 36, size: 2.25, respawn: 9.5 }
  };

  // 34 个高密度狩猎点位（出门桥头即遇敌，每座岛皆是成群猎物营地）
  const sites = [
    // 鹿角林 6 只鹿群
    ["deer", -46, 42], ["deer", -55, 34], ["deer", -64, 44], ["deer", -74, 38], ["deer", -60, 29], ["deer", -50, 47],
    // 绯盐田 6 只蟹群
    ["crab", 43, 45], ["crab", 52, 37], ["crab", 61, 34], ["crab", 70, 43], ["crab", 63, 53], ["crab", 46, 36],
    // 听潮滩 6 只潮螺群
    ["snail", -12, 6], ["snail", 11, 8], ["snail", -8, -3], ["snail", 10, -2], ["snail", 0, 13], ["snail", -1, -6],
    // 沉钟采场 5 护卫 + 守钟巨像
    ["shell", -52, -11], ["shell", -64, -9], ["shell", -75, -16], ["shell", -55, -23], ["shell", -72, -22],
    ["keeper", -62, -35],
    // 白帆台地 5 护卫 + 白帆领航者
    ["ray", 49, -11], ["ray", 61, -9], ["ray", 73, -18], ["ray", 58, -22], ["ray", 70, -28],
    ["skipper", 54, -33],
    // 逆星台 2 禁卫 + 守夜灯皇
    ["shell", -7, -64], ["ray", 12, -64],
    ["warden", 2, -73]
  ].map(([type, x, z], i) => ({ id: type + "-" + i, type, x, z, ...species[type] }));

  const harborSite = { id: "harbor-bellcrab", type: "dockCrab", x: 3, z: 54, ...species.dockCrab };
  sites.unshift(harborSite);

  const spawn = { x: -4, z: 59 };
  const warps = {
    port: [-4, 59],
    wood: [-54, 40],
    salt: [50, 41],
    tide: [0, 5],
    bell: [-56, -18],
    sail: [54, -18],
    star: [2, -61]
  };

  const obstacles = [];
  const coastline = {
    port: [[1.01, .20, .32], [2.19, -.17, .26]],
    wood: [[2.84, .22, .40], [-.78, -.19, .26]],
    salt: [[.72, .19, .31], [-.43, -.20, .24]],
    tide: [[-2.3, -.15, .24], [.83, .14, .36]],
    bell: [[-2.25, .19, .32], [2.43, -.20, .26]],
    sail: [[-.64, .20, .40], [.33, -.22, .29]],
    star: [[-.42, .19, .3], [-1.8, -.18, .29], [2.58, .12, .23]]
  };

  function radius(i, a) {
    let n = 1 + .092 * Math.sin(3 * a + i.seed) + .056 * Math.cos(5 * a + .56 * i.seed) + .038 * Math.sin(8 * a + .34 * i.seed);
    for (const [angle, amplitude, width] of coastline[i.id]) {
      const delta = Math.atan2(Math.sin(a - angle), Math.cos(a - angle));
      n += amplitude * Math.exp(-.5 * (delta / width) ** 2);
    }
    return n;
  }
  function outline(i, a, r = 1) { const n = radius(i, a) * r; return [i.x + Math.cos(a) * i.rx * n, i.z + Math.sin(a) * i.rz * n]; }
  function norm(i, x, z) { const dx = (x - i.x) / i.rx, dz = (z - i.z) / i.rz; return Math.hypot(dx, dz) / radius(i, Math.atan2(dz, dx)); }
  function land(x, z) { return islands.find(i => norm(i, x, z) < .985); }
  function deck(x, z) {
    for (const b of bridges) {
      const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], length = dx * dx + dz * dz;
      const t = ((x - b.a[0]) * dx + (z - b.a[1]) * dz) / length;
      if (t >= 0 && t <= 1 && Math.hypot(x - b.a[0] - dx * t, z - b.a[1] - dz * t) < b.width / 2 - .16) return { b, t };
    }
  }
  function height(i, x, z) {
    const n = norm(i, x, z), scale = Math.max(0, Math.min(1, (1 - n) * 3));
    let rise = .75;
    if (i.id === "sail") rise += 2.2 * Math.exp(-((x - 72) ** 2 + (z + 33) ** 2) / 165);
    if (i.id === "bell") rise += 2.7 * Math.exp(-((x + 81) ** 2 + (z + 28) ** 2) / 135);
    if (i.id === "star") rise += 3.1 * Math.exp(-((x - 3) ** 2 + (z + 81) ** 2) / 175);
    return .5 + scale * (rise + .28 * Math.sin(x * .13 + z * .07) + .2 * Math.cos(z * .19));
  }
  function floor(x, z) { const b = deck(x, z); if (b) return deckHeight(b.b, b.t); const i = land(x, z); return i ? height(i, x, z) : .45; }
  function deckHeight(b, t) {
    const a = islands.find(i => i.id === b.from), c = islands.find(i => i.id === b.to);
    return height(a, ...b.a) * (1 - t) + height(c, ...b.b) * t + .12 + .25 * Math.sin(t * Math.PI);
  }
  function walkable(x, z, open = true) {
    const d = deck(x, z);
    if (d?.b.gate && !open && d.t > .46 && d.t < .54) return false;
    if (!d && !land(x, z)) return false;
    return !obstacles.some(o => (x - o[0]) ** 2 + (z - o[1]) ** 2 < o[2] * o[2]);
  }
  function district(x, z) {
    return land(x, z) || islands.find(i => i.id === deck(x, z)?.b.from) || islands[0];
  }
  const trails = {
    port: [[-4, 60], [-4, 54]], wood: [[-61, 41], [-55, 39]], salt: [[58, 43], [55, 40]], tide: [[0, 5], [-3, 3]],
    bell: [[-62, -21], [-58, -20]], sail: [[62, -22], [58, -22]], star: [[2, -70], [5, -66]]
  };
  function paths(i) {
    const root = trails[i.id][0], knee = trails[i.id][1];
    const roads = bridges.filter(b => b.from === i.id || b.to === i.id).map(b => {
      const end = b.from === i.id ? b.a : b.b;
      return [root, knee, [(end[0] * .6 + knee[0] * .4) + Math.sin(end[0]) * .9, (end[1] * .6 + knee[1] * .4) + .8], end];
    });
    const loops = {
      port: [[-4, 60], [-9, 65], [-6, 69], [3, 70], [9, 67], [9, 62]],
      wood: [[-56, 40], [-62, 35], [-68, 36], [-75, 42], [-67, 45], [-61, 41]],
      salt: [[58, 43], [64, 43], [72, 47], [70, 53], [54, 54], [51, 48], [55, 40]],
      tide: [[0, 5], [-8, 7], [-13, 4], [-8, 0], [-3, 3]],
      bell: [[-62, -21], [-66, -25], [-65, -30], [-60, -33], [-56, -27], [-58, -20]],
      sail: [[62, -22], [57, -26], [52, -32], [58, -36], [65, -32], [66, -26], [62, -22]],
      star: [[2, -70], [-5, -73], [-7, -78], [-2, -80], [7, -79], [10, -74], [6, -68]]
    };
    roads.push(loops[i.id]); return roads;
  }
  return { islands, bridges, resources, species, sites, harborSite, spawn, warps, obstacles, radius, outline, norm, height, floor, land, deck, deckHeight, walkable, district, paths };
})();
