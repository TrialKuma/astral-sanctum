const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const read = name => readFileSync(path.join(__dirname, "..", name));
const context = vm.createContext({console, TextDecoder, TextEncoder, performance, AbortController});
context.self = context.window = context;
for (const name of ["vendor/three.file.min.js", "coast/platform.js","coast/spells.js", "coast/chart.js", "coast/tuning.js",
  ...require("./helpers/engine.cjs").map(id=>"coast/"+id+".js"), "coast/vfx/fields.js", "coast/vfx/shaders.js", "coast/vfx/arsenal.js", "coast/vfx/elements.js", "coast/effects.js"]) {
  vm.runInContext(read(name).toString(), context, {filename:name});
}
const {T, art, fields, create, tuning} = vm.runInContext(
  "({T:RiftFileThree, art:ElementVFX, fields:ElementFields, create:Expedition.create, tuning:CoastTuning})", context);

test("offline fields are byte-identical to the editable texture exports", () => {
  for (const [key, size] of Object.entries({flow:512, scar:512, pyro:1152})) {
    const png = read("coast/vfx/"+key+".png");
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
    assert.ok(Buffer.from(fields[key].split(",")[1], "base64").equals(png), key);
  }
});

function rehearsal() {
  const g = create({trialProfile:tuning.defaults()});
  g.gm.unlockCards();
  for (const f of ["freeCast","freezeFoes","stopRegen","stopBasic"]) g.gm.setFlag(f,true);
  const s = g.state, p = s.player;
  for (const m of s.mobs) {
    m.dead = true;
    s.cooldowns[m.site.id] = Infinity;
  }
  const targets = s.mobs.filter(m => m.site.id.startsWith("west-line"));
  assert.equal(targets.length, 3);
  targets.forEach((m,j) => Object.assign(m, {
    dead:false, x:p.x+[3,6,10][j], z:p.z, hp:1e6, maxHp:1e6
  }));
  const launch = i => {
    assert.ok(g.begin(i));
    assert.ok(g.cast(p.x+10,p.z));
  };
  const advance = n => { for (let i=0;i<n;i++) g.step(1/120); };
  const active = () => s.effects.filter(e => e.kind.startsWith("element-"));
  return {g, s, p, launch, advance, active, targets};
}

for (const [id, times] of [[0,[39]], [1,[10,20,33]], [2,[19,38,64]]]) {
  test("S0"+(id+1)+" emits impacts on damage ticks only", () => {
    const {launch, active, advance, targets} = rehearsal();
    launch(id);
    const [flight] = active();
    assert.equal(flight.kind, "element-flight");
    assert.equal(flight.i, id);
    assert.equal(flight.ux, 1);
    assert.equal(flight.t, 0);
    for (let k=1;k<=70;k++) {
      advance(1);
      const hits = active().filter(e => e.kind === "element-hit" && e.i === id);
      const count = times.filter(t => t<=k).length;
      assert.equal(hits.length, count, "tick "+k);
      assert.equal(targets.filter(m => m.hp < 1e6).length, count);
      if (times.includes(k)) assert.equal(hits.at(-1).t, 0);
    }
    advance(200);
    assert.equal(active().length, 0);
  });
}

test("cancel and warp clear flight, delayed bursts and travelling projectiles", () => {
  const {g,s,p,launch,advance,active} = rehearsal();
  assert.ok(g.begin(0));
  s.aim.cancel = true;
  assert.equal(g.cast(p.x+5,p.z), false);
  assert.equal(active().length, 0);
  for (const i of [0,1,2]) launch(i);
  advance(12);
  assert.equal(active().length, 4);
  assert.ok(g.warpToZone("port",true));
  assert.equal(active().length, 0);
  advance(42);
  assert.equal(active().length, 0);
});

test("three concurrent spells share bounded, finite draw streams and release cleanly", async () => {
  // Geometry and timing run in Node. GPU compilation and texture decoding run in the browser.
  T.TextureLoader.prototype.load = (_,onload) => {
    const texture = new T.Texture();
    onload(texture);
    return texture;
  };
  const {g,s,launch,advance} = rehearsal();
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-8,8,6,-6,.1,90);
  camera.position.set(1,16,13);
  camera.lookAt(0,0,0);
  camera.updateMatrixWorld();
  const fx = art.create(T, scene, (x,z)=>.02*x+.04*z, camera);
  await fx.ready;
  g.begin(0);
  advance(44);
  fx.draw(s.effects,s);
  assert.ok(fx.stats().calls>0);
  s.aim.cancel=true;
  fx.draw(s.effects,s);
  assert.equal(fx.stats().calls,0);
  g.cast(0,0);
  for (const i of [1,2,0]) launch(i);
  for (const n of [0,11,12,16,11,8,6,12,23,40,46]) {
    advance(n);
    fx.draw(s.effects,s);
    const {calls, triangles, clipped} = fx.stats();
    assert.ok(calls>0 && calls<=5 && triangles>0);
    assert.equal(clipped, false);
    for (const mesh of scene.children.filter(m => m.isMesh && m.visible)) {
      const geo = mesh.geometry, data = geo.attributes.position.data;
      const end = data.updateRanges[0].count;
      assert.ok(data.array.subarray(0,end).every(Number.isFinite));
      assert.ok(geo.index.array.subarray(0,geo.drawRange.count).every(i=>i<end/data.stride));
    }
  }
  fx.draw([],null);
  assert.equal(fx.stats().calls,0);
  assert.equal(scene.children.find(n=>n.isPointLight).intensity,0);
  fx.dispose();
  assert.equal(scene.children.length,0);
});

test("短杖先挥动，再发光弹，到达同帧扣血和产珠，普攻没有元素状态", () => {
  const {g,s,advance,targets}=rehearsal();
  const m=targets[0], {x,z}=m;
  assert.ok(g.switchWeapon("wand"));
  g.gm.setFlag("stopBasic",false);
  s.orbs.length=0;
  advance(1);
  assert.equal(s.player.swing.pending,true);
  assert.equal(s.bolts.length,0);
  for(let j=0;j<55&&!s.bolts.length;j++)advance(1);
  const pulse=s.effects.find(e=>e.kind==="pulse");
  assert.ok(pulse);
  assert.ok(pulse.at>s.player.swing.at);
  assert.equal(m.hp,1e6);
  assert.equal(s.orbs.length,0);
  assert.equal(pulse.duration,3/12.5);
  advance(Math.ceil(pulse.duration*120-1e-7)-1);
  assert.equal(m.hp,1e6);
  assert.equal(s.effects.some(e=>e.kind==="contact"||e.kind==="number"),false);
  advance(1);
  assert.equal(s.bolts.length,0);
  assert.equal(pulse.impactAt,m.reaction.at);
  assert.equal(m.reaction.i,-1);
  assert.equal(m.reaction.ux,1);
  assert.equal(m.reaction.uz,0);
  assert.ok(m.hp<1e6);
  assert.deepEqual([m.x,m.z,m.slow,m.rooted,m.heat],[x,z,0,0,0]);
  assert.equal(s.effects.some(e=>e.kind==="bolt"),false);
  const number=s.effects.find(e=>e.kind==="number");
  assert.equal(number.at,pulse.impactAt);
  assert.equal(s.effects.filter(e=>e.kind==="bead").length,s.orbs.length);
  g.gm.setFlag("stopBasic",true);
  advance(75);
  assert.equal(s.effects.some(e=>e.kind==="contact"||e.kind==="pulse"),false);
  assert.deepEqual([m.x,m.z],[x,z]);
});

test("field, volley, barrier, dodge and defeat layers finish and stay in bounds", async () => {
  T.TextureLoader.prototype.load = (_,onload) => {
    const texture = new T.Texture();
    onload(texture);
    return texture;
  };
  const scene=new T.Scene(),cam=new T.OrthographicCamera(-11,11,7,-7,.1,90);
  cam.position.set(0,19,17);cam.lookAt(0,0,0);cam.updateMatrixWorld();
  const fx=art.create(T,scene,()=>0,cam);
  await fx.ready;
  const check=s=>{
    fx.draw(s.effects,s);
    const {calls,clipped}=fx.stats();
    assert.ok(calls<=5);
    assert.equal(clipped,false);
    for(const m of scene.children.filter(m=>m.isMesh&&m.visible)){
      const buf=m.geometry.attributes.position.data;
      const end=buf.updateRanges[0].count;
      assert.ok(buf.array.subarray(0,end).every(Number.isFinite));
      assert.ok(m.geometry.index.array.subarray(0,m.geometry.drawRange.count).every(i=>i*buf.stride<end));
    }
  };
  for(const [i,layers] of [[3,["ward"]],[4,["vortex"]],[5,["fan"]],[6,["meteor","burn","blast"]],[7,["meteor","blast"]]]){
    const {s,g,launch,advance,targets}=rehearsal();
    if(i>=4)g.equip(i,0);
    launch(i);
    const events=new Set();
    for(let tick=0;tick<=480;tick+=6){
      s.effects.forEach(e=>events.add(e));
      check(s);
      advance(6);
    }
    for(const kind of layers)assert.ok([...events].some(e=>e.kind===kind),kind);
    if(i===3){
      assert.ok(s.player.barrierTime>0);
      assert.ok(targets[0].slide);
      assert.equal(targets[0].hp,1e6);
      assert.equal(fx.stats().calls,0);
      continue;
    }
    if(i===5){
      assert.ok(targets[0].hp<1e6&&targets[1].hp<1e6);
      assert.equal(targets[2].hp,1e6,"fire fan ends at 8.5 metres");
    }else assert.ok(targets[2].hp<1e6);
    assert.ok([...events].some(e=>e.kind==="contact"&&e.i===i));
    if(i===7){
      assert.equal([...events].filter(e=>e.kind==="blast").length,6);
      const falls=[...events].filter(e=>e.kind==="meteor");
      for(const e of [...events].filter(e=>e.kind==="blast")){
        assert.ok(falls.some(o=>Math.hypot(o.x-e.x,o.z-e.z)<.0001));
      }
    }
    assert.equal(fx.stats().calls,0);
  }
  const {s,g,targets,advance,launch}=rehearsal();
  targets[0].hp=1;
  launch(2);
  advance(22);
  assert.ok(targets[0].dead);
  assert.ok(targets[0].fall>0);
  g.gm.setFlag("legacyDrive",true);
  assert.ok(g.drive("fire"));
  assert.ok(g.roll());
  s.shots.push({x:1,z:1,dx:3,dz:1});
  for(let i=0;i<9;i++){advance(6);check(s);}
  assert.ok(g.gm.encounter(targets[0].site.id,"reset"));
  assert.equal(targets[0].reaction,null);
  assert.equal(targets[0].fall,null);
  fx.dispose();
});

test("audio generation has bounded finite samples and distinct contact cues",()=>{
  const audio=vm.runInContext(read("coast/vfx/sound.js").toString()+"\nBattleSound;",context);
  const names=[-1,0,1,2].map(i=>audio.cue({kind:"contact",i})[0]);
  assert.equal(new Set(names).size,4);
  const shot=audio.cue({kind:"element-flight",i:6,sk:{id:"N06"},hero:"knibbs"});
  assert.equal(shot[0],"round");
  for(const cue of [shot,audio.cue({kind:"element-flight",i:6})]){
    assert.ok(cue[2]>0&&Number.isFinite(cue[2]));
  }
  for(const name of [...names,"pulse","vortex","fall","break","ward","chime"]){
    const pcm=audio.synth(name);
    assert.ok(pcm.length>2100);
    assert.ok(pcm.some(n=>Math.abs(n)>.15));
    assert.ok(pcm.every(n=>Math.abs(n)<=1));
  }
});
