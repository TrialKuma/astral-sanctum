"use strict";
window.Rift = {};
Rift.bosses = [
    { name: "熔核铁卫", code: "VULCAN SENTINEL", color: "#ff8e43", element: "ice", type: "pierce", resist: "fire", description: "熔炉核心为重装铁卫供能。穿过环形火幕，避开重锤落区。", hp: 3700, poise: 105 },
    { name: "霜棘魔像", code: "GLACIAL COLOSSUS", color: "#82dbff", element: "fire", type: "slash", resist: "ice", description: "棱晶肩甲交替投射旋转冰针。横向走位甩开追踪寒冰球。", hp: 4400, poise: 116 },
    { name: "狂岚统领", code: "TEMPEST MARSHAL", color: "#9ae79c", element: "fire", type: "blunt", resist: "wind", description: "双翼驱动高速突进。观察冲锋航道，从螺旋风弹之间穿过。", hp: 5000, poise: 128 }
];
Rift.elements = { ice: "冰", fire: "火", wind: "风" };
Rift.types = { pierce: "穿刺", slash: "斩击", blunt: "打击", soak: "浸润" };
Rift.colors = { ice: "#71d8ff", fire: "#ff8e46", wind: "#8fe9a0" };
Rift.skills = [
    { name: "寒霜附魔", full: "寒霜附魔", role: "属性武器", cost: ["ice", "ice"], elements: ["ice"], type: "pierce", shape: "circle", range: 1.55, tint: "#5bd9ff", desc: "附魔 10 秒。普攻变为高速冰锥，对 HEAT 目标造成双倍削韧。" },
    { name: "燎原焚风", full: "燎原焚风", role: "染色削韧", cost: ["fire", "wind"], elements: ["fire", "wind"], type: "slash", shape: "fan", range: 9.9, tint: "#ff9862", desc: "沿瞄准方向扫出火风扇面，命中即染色，造成至少 8 秒 HEAT。" },
    { name: "霜烬爆晶", full: "霜烬爆晶", role: "直线破甲", cost: ["fire", "fire", "ice"], elements: ["fire", "ice"], type: "pierce", shape: "line", range: 15, tint: "#79c5f4", desc: "向瞄准方向贯穿战场。命中 HEAT 目标时造成大量额外削韧。" },
    { name: "冰炎双生岚", full: "禁咒 · 冰炎双生岚", role: "多段核爆", cost: ["fire", "fire", "ice", "wind"], elements: ["fire", "ice", "wind"], type: "blunt", shape: "circle", range: 2.75, tint: "#c898ff", desc: "在落点引爆五段冰炎冲击，每段独立检定暴击与超暴击。" },
    { name: "蚀风涡流", full: "蚀风涡流", role: "持续浸润", cost: ["ice", "wind", "wind"], elements: ["ice", "wind"], type: "soak", shape: "circle", range: 2.25, tint: "#78efd0", desc: "在落点留下持续浸润的风涡，六次侵蚀弱点并累积削韧。" }
];
const upgrade = (id, name, tab, base, cap, describe) => ({ id, name, tab, base, cap, describe });
Rift.upgrades = [
    upgrade("attackSpeed", "普攻攻速", 0, 16, 60, n => (1 + n * .105).toFixed(2) + "×"),
    upgrade("move", "机体移速", 0, 14, 30, n => (3.55 + n * .16).toFixed(2) + " m/s"),
    upgrade("drop", "产珠效率", 0, 16, 28, n => Math.round(Math.min(.98, .65 + n * .018) * 100) + "% / " + Math.max(.14, .64 - n * .02).toFixed(2) + "s"),
    upgrade("slots", "珠槽扩容", 0, 22, 6, n => (10 + n) + " 格"),
    upgrade("roll", "翻滚冷却", 0, 18, 30, n => Math.max(.55, 2.5 / (1 + n * .095)).toFixed(2) + "s"),
    upgrade("heat", "HEAT 时长", 1, 20, 30, n => (8 + n * .45).toFixed(1) + "s"),
    upgrade("shave", "普攻削韧", 1, 16, 90, n => (1 + n * .15).toFixed(2) + "×"),
    upgrade("breakTime", "击溃时长", 1, 25, 35, n => (5.5 + n * .32).toFixed(1) + "s"),
    upgrade("attack", "基础攻击", 2, 14, 160, n => Math.round(19 * 1.115 ** n) + " ATK"),
    upgrade("damage", "通用增伤", 2, 18, 100, n => (1 + n * .10).toFixed(2) + "×"),
    upgrade("element", "元素弱点", 2, 19, 90, n => (1.5 + n * .12).toFixed(2) + "×"),
    upgrade("impact", "打击弱点", 2, 19, 90, n => (1.28 + n * .10).toFixed(2) + "×"),
    upgrade("breakAmp", "击溃增伤", 2, 22, 100, n => (2 + n * .25).toFixed(2) + "×"),
    upgrade("crit", "暴击几率", 2, 17, 40, n => Math.round((.19 + n * .019) * 100) + "%"),
    upgrade("critAmp", "暴击倍率", 2, 20, 85, n => (1.8 + n * .14).toFixed(2) + "×"),
    upgrade("superCrit", "超暴击几率", 2, 22, 45, n => Math.round((.18 + n * .017) * 100) + "%"),
    upgrade("superAmp", "超暴击倍率", 2, 24, 90, n => (2.4 + n * .18).toFixed(2) + "×"),
    upgrade("vortex", "解锁蚀风涡流", 1, 120, 1, n => n ? "已解锁" : "冰 + 风 + 风")
];
Rift.clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
Rift.icon = name => '<svg aria-hidden="true"><use href="#i-' + name + '"/></svg>';
Rift.fmt = n => n >= 1e8 ? (n / 1e8).toFixed(1) + "亿" : n >= 1e5 ? (n / 1e4).toFixed(1) + "万" : Math.round(n).toLocaleString("en-US");
Rift.rng = seed => () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
};
