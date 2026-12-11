const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadExpedition() {
  const saves = new Map();
  const context = vm.createContext({
    localStorage: {
      getItem: key => saves.get(key) ?? null,
      setItem: (key, value) => saves.set(key, value),
      removeItem: key => saves.delete(key)
    }
  });
  context.window = context;
  for (const file of ["demo-rift/data.js", "coast/chart.js", "coast/tuning.js", "coast/hunt.js"]) {
    vm.runInContext(readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
  }
  const create = vm.runInContext("Expedition.create", context);
  const tuning = vm.runInContext("CoastTuning", context);
  const coast = vm.runInContext("Coast", context);
  return { game: create(), create, saves, tuning, coast };
}

function finishHunt(game, mob) {
  Object.assign(game.state.player, { x: mob.x, z: mob.z + 1, shotCd: 0 });
  mob.hp = 1;
  game.step(1 / 60);
  assert.equal(mob.dead, true);
}

test("双印开闸，讨伐灯皇后当场应用新阶位的属性", () => {
  const { game, create, saves } = loadExpedition();
  assert.equal(game.warpToZone("star"), false);
  for (const boss of game.state.mobs.filter(m => m.site.seal)) {
    finishHunt(game, boss);
    assert.equal(game.state.unlockedSkills[boss.site.unlockSkill], true);
  }
  assert.equal(game.warpToZone("star"), true);

  const bystander = game.harbor;
  bystander.hp = bystander.maxHp / 2;
  const oldHp = bystander.maxHp;
  const oldCrit = game.stats().sCritRate;
  finishHunt(game, game.state.mobs.find(m => m.site.type === "warden"));
  assert.equal(game.state.worldTier, 2);
  assert.equal(game.stats().sCritRate, oldCrit + 0.06);
  assert.equal(bystander.maxHp, Math.round(oldHp * 2.4));
  assert.equal(bystander.hp, bystander.maxHp / 2);

  // Saves that only recorded the kills can recover their two unlocked cards.
  const [[key, raw]] = saves;
  const saved = JSON.parse(raw);
  delete saved.unlockedSkills;
  saves.set(key, JSON.stringify(saved));
  const restored = create();
  assert.equal(restored.state.worldTier, 2);
  assert.equal(restored.opened(), true);
  assert.deepEqual(Array.from(restored.state.unlockedSkills), [true, true, true, true]);
  assert.equal(restored.stats().sCritRate, game.stats().sCritRate);
});

test("海图暂停战利品和重生计时，恢复后按战斗时间推进", () => {
  const { game } = loadExpedition();
  const crab = game.harbor;
  finishHunt(game, crab);
  game.state.running = false;
  for (let i = 0; i < 420; i++) game.step(1 / 60);
  assert.equal(crab.dead, true);
  assert.equal(game.state.bag.salt, 0);

  game.state.running = true;
  game.state.player.shotCd = 20;
  for (let i = 0; i < 60; i++) game.step(1 / 60);
  assert.equal(game.state.bag.salt, crab.site.amount);
  assert.equal(game.stats().atkMult, 1.16 ** crab.site.amount);
  assert.equal(crab.dead, true);
  for (let i = 0; i < 310; i++) game.step(1 / 60);
  assert.equal(crab.dead, false);
});

test("混珠费用按颗数计算，瞄准期间保留珠槽和原技能", () => {
  const { game } = loadExpedition();
  game.state.orbs = ["ice", "fire", "wind"];
  assert.deepEqual(Array.from(game.missingOrbs(0)), ["ice"]);
  assert.equal(game.begin(0), false);
  game.state.orbs.push("ice");
  assert.equal(game.begin(1), true);
  assert.equal(game.begin(0), false);
  assert.equal(game.state.aim.i, 1);
  assert.deepEqual(Array.from(game.state.orbs), ["ice", "fire", "wind", "ice"]);
  game.cast(game.state.aim.x, game.state.aim.z);
  assert.deepEqual(Array.from(game.state.orbs), ["ice", "ice"]);
});

test("鹿群冲锋落在预警圈内，灵鹿角拾取时立即按新生命上限治疗", () => {
  const { game } = loadExpedition();
  const deer = game.state.mobs.find(m => m.site.type === "deer");
  const p = game.state.player;
  Object.assign(p, { x: deer.x + 7, z: deer.z, shotCd: 30, inv: 30 });
  deer.cd = 0;
  game.step(1 / 60);
  const landing = deer.warn;
  assert.equal(landing.radius, 1.55);
  assert.ok(Math.abs(landing.x - deer.x - 5.2) < 1e-6);
  while (deer.warn) game.step(1 / 60);
  assert.equal(deer.x, landing.x);
  assert.equal(deer.z, landing.z);

  game.state.drops.push({ x: p.x, z: p.z, spawnAt: 0, loot: "bud", qty: 1 });
  game.step(1 / 60);
  assert.equal(game.stats().maxHp, 317);
  assert.equal(p.hp, 317);
});

test("开局配置保留原始默认值，校验精度、珠槽、解锁与文件版本", () => {
  const { tuning, game, create, saves } = loadExpedition();
  const defaults = tuning.defaults();
  const trial = create({ trialProfile: defaults });
  assert.deepEqual(game.stats(), trial.stats());
  assert.deepEqual(Array.from(trial.state.orbs), ["fire", "ice", "ice", "wind", "fire", "ice"]);
  assert.equal(trial.state.orbCapacity, 12);
  assert.equal(defaults.moveSpeed, 11.2);
  assert.equal(tuning.save(defaults), true);
  assert.deepEqual(tuning.load(), defaults);
  assert.deepEqual(tuning.decode(tuning.encode(defaults)), defaults);
  for (const change of [
    { maxHp: 0 }, { orbChance: 101 }, { baseAtk: "80" }, { moveSpeed: .15 }, { fire: 12 },
    { skills: [true, false] }, { zone: "unknown" }, { bag: { ...defaults.bag, silk: -1 } }
  ]) assert.throws(() => tuning.validate({ ...defaults, ...change }));
  assert.throws(() => tuning.decode('{"version":2}'));
  saves.set("astral-coast-gm-profile-v1", "{");
  assert.deepEqual(tuning.load(), defaults);
});

test("配置作用于真实移动、翻滚、普攻冷却、产珠、附魔和最近一击", () => {
  const { tuning, coast, create } = loadExpedition();
  const profile = { ...tuning.defaults(), zone: "wood", worldTier: 4, maxHp: 1000, startHp: 50,
    baseAtk: 71, moveSpeed: 9, rollCooldown: 1.7, attackInterval: .9, critChance: 100, superChance: 100,
    orbChance: 100, orbCapacity: 16, fire: 0, ice: 0, wind: 0 };
  profile.bag.bud = 2;
  const g = create({ trialProfile: profile }), { state: s, gm } = g, p = s.player;
  assert.deepEqual([p.x, p.z], Array.from(coast.warps.wood));
  assert.deepEqual([g.stats().maxHp, p.hp, s.worldTier], [1440, 720, 4]);
  gm.setFlag("freezeFoes", true);
  gm.setFlag("stopBasic", true);
  gm.setFlag("stopRegen", true);
  const x = p.x;
  s.manual.x = 1;
  g.step(.05);
  assert.ok(Math.abs(p.x - x - .45) < 1e-6);
  assert.equal(p.hp, 720);
  g.roll();
  assert.equal(p.rollCd, 1.7);
  s.manual.x = 0;
  const id = g.harbor.site.id;
  gm.encounter(id, "locate");
  gm.encounter(id, "break");
  gm.setFlag("stopBasic", false);
  g.step(.01);
  assert.equal(s.orbs.length, 1);
  assert.equal(p.shotCd, .9);
  const h = gm.lastHit;
  assert.equal(h.source, "普攻");
  assert.equal(h.critFactor, profile.critMult);
  assert.equal(h.superFactor, profile.superMult);
  assert.equal(h.broken, profile.breakMult);
  assert.equal(h.damage, Math.round(h.base * h.skill * h.attack * h.armor * h.elementFactor * h.impactFactor * h.broken * h.critFactor * h.superFactor * h.spread));
  assert.equal(g.harbor.hp, g.harbor.maxHp - h.damage);
  gm.emptyOrbs();
  assert.equal(g.begin(0), false);
  gm.setFlag("freeCast", true);
  assert.equal(g.begin(0), true);
  g.cast(p.x, p.z);
  assert.equal(s.orbs.length, 0);
  gm.recover();
  g.step(.01);
  assert.equal(p.shotCd, .9 * (2 / 3));
  assert.equal(gm.lastHit.source, "附魔普攻");
  assert.equal(gm.lastHit.elementFactor, profile.weakMult);
  assert.equal(gm.lastHit.impactFactor, 1.35);
  assert.equal(p.hp, 1440);
});

test("试跑的击杀、开闸、拾取与重开均与普通存档隔离", () => {
  const { tuning, game, create, saves } = loadExpedition();
  game.state.bag.salt = 9;
  game.state.bestHit = 76543;
  game.save();
  const key = "astral-coast-vblood-v2", saved = saves.get(key);
  const profile = tuning.defaults();
  profile.skills = [false, false, false, false];
  profile.bag.salt = 2;
  const g = create({ trialProfile: profile }), { gm, state: s } = g;
  assert.equal(game.gm, null);
  assert.equal(game.warpToZone("star", true), false);
  assert.equal(s.bag.salt, 2);
  assert.equal(gm.warp("star"), true);
  assert.equal(g.opened(), false);
  gm.setFlag("freeCast", true);
  assert.equal(g.canCast(0), false);
  gm.openGate();
  assert.deepEqual(Array.from(s.unlockedSkills), [false, false, true, true]);
  gm.unlockCards();
  assert.equal(g.canCast(0), true);
  const boss = s.mobs.find(m => m.site.type === "warden");
  gm.encounter(boss.site.id, "locate");
  gm.encounter(boss.site.id, "defeat");
  assert.equal(s.worldTier, 2);
  assert.equal(s.defeated[boss.site.id], 1);
  s.running = false;
  gm.advance(1);
  assert.equal(s.bag.ember, boss.site.amount);
  g.save();
  g.resetSave();
  tuning.save(profile);
  assert.equal(saves.get(key), saved);
  const repeated = create({ trialProfile: tuning.load() });
  assert.equal(repeated.state.bag.ember, 0);
  assert.equal(repeated.gm.flags.freeCast, false);
  assert.equal(repeated.state.worldTier, 1);
  assert.equal(repeated.opened(), false);
  assert.equal(create().state.bestHit, 76543);
});

test("现场指令支持暂停单步、变速、冻结弹幕、调整精华与目标重置", () => {
  const { tuning, create } = loadExpedition();
  const g = create({ trialProfile: tuning.defaults() }), { state: s, gm, harbor: m } = g;
  const p = s.player, id = m.site.id;
  gm.setFlag("stopBasic", true);
  gm.setFlag("stopRegen", true);
  gm.setFlag("freezeFoes", true);
  gm.encounter(id, "locate");
  gm.encounter(id, "heat");
  const shot = { from: id, x: p.x, z: p.z, dx: 0, dz: 0, life: 3, power: 7 };
  s.shots.push(shot);
  s.running = false;
  g.step(.05);
  assert.equal(s.time, 0);
  gm.advance(1);
  assert.ok(Math.abs(m.heat - 7) < 1e-6);
  assert.equal(shot.life, 3);
  gm.encounter(id, "break");
  assert.equal(s.shots.length, 0);
  gm.advance(.1);
  assert.ok(Math.abs(m.broken - 6.4) < 1e-6);
  gm.setSpeed(.25);
  s.running = true;
  const before = s.time;
  gm.advance(1);
  g.step(.04);
  assert.ok(Math.abs(s.time - before - .01) < 1e-6);
  gm.setFlag("freezeFoes", false);
  gm.setFlag("invincible", true);
  p.inv = 0;
  s.shots.push({ ...shot });
  g.step(.01);
  assert.equal(p.hp, 260);
  gm.setFlag("invincible", false);
  s.shots.push({ ...shot });
  g.step(.01);
  assert.equal(p.hp, 253);
  p.hp = 130;
  assert.equal(gm.setResource("bud", 2), true);
  assert.equal(p.hp, Math.round(g.stats().maxHp / 2));
  assert.equal(gm.setResource("bud", -1), false);
  gm.emptyOrbs();
  assert.equal(gm.addOrb("ice"), true);
  gm.fillOrbs();
  assert.equal(s.orbs.length, s.orbCapacity);
  assert.equal(gm.addOrb("fire"), false);
  gm.encounter(id, "defeat");
  assert.equal(gm.encounter(id, "heat"), false);
  assert.ok(s.drops.some(d => d.source === id));
  gm.encounter(id, "reset");
  assert.deepEqual([m.dead, m.hp, m.st, m.heat, m.broken], [false, m.maxHp, m.maxSt, 0, 0]);
  assert.ok(!s.drops.some(d => d.source === id));
});
