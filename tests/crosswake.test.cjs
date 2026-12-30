"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

const root=path.resolve(__dirname,"..");
const scope=vm.createContext({URL,URLSearchParams});
const page=fs.readFileSync(path.join(root,"crosswake.html"),"utf8");
// Load the same rule and catalogue files as the standalone page. The presenter,
// assets and DOM listeners are deliberately outside this simulation.
for(const [,id] of page.matchAll(/src="\.\/(coast\/[\w/-]+)\.js/g)){
  if(/insignia|presentation/.test(id))continue;
  if(id==="coast/packet")break;
  vm.runInContext(fs.readFileSync(path.join(root,id+".js"),"utf8"),scope,{filename:id});
}
for(const id of ["match","lessons"]){
  vm.runInContext(fs.readFileSync(path.join(root,"coast/crosswake",id+".js"),"utf8"),scope,{filename:id});
}
const {Crosswake:trial,CrosswakeLessons:lessons}=scope;
const hits=(game,which)=>Array.from(game.state.history.filter(h=>h.id===which),h=>h.damage);
const hp=game=>Array.from(game.state.mobs,m=>m.hp);

test("演武未操作时不偷跑，取消瞄准不扣珠、不改变主线卡",()=>{
  const original=vm.runInContext("JSON.stringify(Rift.skills)",scope);
  assert.ok(original?.length);
  const g=trial.create(),s=g.state;
  g.step(4);
  assert.ok(g.begin(0));assert.ok(g.aim(0,0));
  g.step(2);g.cancel();
  assert.equal(g.release(),false);
  assert.equal(s.orbs.length,6);
  assert.equal(s.clock,0);
  assert.equal(s.history.length,0);
  assert.equal(s.player.hp,100);
  assert.equal(s.mobs[0].cd,s.drill.enemies[0].opener);
  assert.equal(g.use(0,NaN,2),false);
  assert.equal(g.use(4),false);
  assert.equal(s.orbs.length,6);
  assert.equal(vm.runInContext("JSON.stringify(Rift.skills)",scope),original);
  assert.throws(()=>trial.create("haart",3));
  assert.throws(()=>trial.create("ric",-1));
});

test("同样两发聚爆弹，第三枪后 60，第四枪击溃后 240",()=>{
  const run=(t)=>{
    const g=trial.create(),s=g.state;
    assert.equal(g.stats().enemyDefense,.5);
    assert.equal(g.stats().magic,0);
    assert.deepEqual([g.cards[0].baseDamage,g.cards[0].breakPower],[60,40]);
    assert.ok(g.use(0));
    assert.equal(s.orbs.length,3);
    g.step(t);
    assert.equal(g.stock().fire,3);
    assert.ok(g.use(0));g.step(.52);
    return g;
  };
  const early=run(2.31),late=run(3.30);
  assert.deepEqual(hits(early,"N01"),[60,60]);
  assert.equal(early.state.breaks,0);
  assert.deepEqual(hp(early),[155]);
  assert.deepEqual(hits(late,"N01"),[60,240]);
  assert.deepEqual(hits(late,"basic"),[5,5,5,5]);
  assert.equal(late.state.breaks,1);
  assert.equal(late.state.finish.win,true);
  assert.equal(late.state.taken,0);
  const plain=trial.create("knibbs",1);
  plain.use(0);plain.step(.36);
  assert.deepEqual(hits(plain,"N01"),[30]);
});

test("破虚弹只染红，保留正面状态，也不加弱点标记",()=>{
  const g=trial.create(),m=g.state.mobs[0];
  assert.deepEqual([g.cards[1].baseDamage,g.cards[1].breakPower],[30,80]);
  m.buffs=[{name:"ward"}];
  assert.ok(g.use(1));g.step(.3);
  assert.equal(m.hp,275);assert.equal(m.st,80);assert.equal(m.red,80);
  assert.equal(m.broken,0);assert.equal(m.weakMarkUntil,undefined);
  assert.equal(m.buffs.length,1);
  assert.ok(g.use(0));g.step(.39);
  assert.equal(m.broken,0);assert.equal(m.st,80);assert.equal(m.red,80);
});

test("领域同样命中守卫，同样横移，只有人在圈内才能远程击溃",()=>{
  function side(x,z){
    const g=trial.create("ric",1);
    assert.equal(g.stats().range,2.9);
    assert.ok(g.use(0,x,z));
    g.step(1.13);g.steer(1,0);g.step(.35);g.steer();g.step(1.13);
    assert.deepEqual(hits(g,"R01"),[40]);
    assert.equal(g.state.taken,0);
    return g;
  }
  const away=side(0,-1.9),inside=side(1,1.32);
  assert.equal(away.state.player.x,inside.state.player.x);
  assert.equal(away.state.domainShots,0);
  assert.equal(inside.state.domainShots,3);
  assert.equal(inside.state.breaks,1);
  assert.equal(inside.stats().range,7.2);
  inside.steer(1,0);inside.step(.53);
  assert.equal(inside.stats().range,2.9);
  inside.steer(-1,0);inside.step(.53);inside.steer();
  assert.equal(inside.stats().range,7.2);
  inside.step(3.2);
  assert.equal(inside.state.player.territory,null);
  assert.equal(inside.stats().range,2.9);
});

test("去程相同，走位和剖切都能拉动回程，命中名单逐程去重",()=>{
  for(const mode of ["stay","walk","dash"]){
    const g=trial.create("sia",2),s=g.state;
    assert.ok(g.use(0));
    g.step(.51);assert.equal(s.blade.stage,"out");
    assert.equal(g.basic(),false);
    assert.equal(g.use(0),false);
    if(mode==="walk"){g.steer(1,0);g.step(.82);g.steer();}
    if(mode==="dash")assert.ok(g.use(1,4.9,4.6));
    g.step(mode==="walk"?.9:1.72);
    assert.equal(s.blade,null);
    assert.equal(s.ringHits,1);
    assert.deepEqual(hits(g,"S01"),[20,60]);
    const [a,b]=s.history;
    assert.equal(a.leg,"out");assert.equal(b.leg,"back");
    assert.equal(a.enemy,"duel-0");
    assert.equal(b.enemy,mode==="stay"?"duel-0":"duel-1");
    assert.equal(s.ringCross,mode==="stay"?0:1);
    assert.deepEqual(hp(g),mode==="stay"?[70,60]:[130,0]);
    assert.equal(s.taken,mode==="stay"?26:0);
  }
});

test("重开不继承上轮的卡、伤害、领域或输入",()=>{
  const one=trial.create("ric",1);
  one.use(0);one.steer(1,0);one.step(.2);
  one.cards[0].cost.pop();
  const two=trial.create("ric",1);
  assert.equal(two.cards[0].cost.length,3);
  assert.equal(two.state.orbs.length,6);
  assert.equal(two.state.history.length,0);
  assert.equal(two.state.player.territory,undefined);
  assert.equal(two.state.manual.x,0);
  assert.deepEqual(hp(two),[460]);
});

test("微调只覆盖本轮指定属性，重开可用默认值，不能通过改表偷换技能逻辑",()=>{
  const edit=[{baseDamage:80,shock:true,id:"N02",cost:[]},{breakPower:90}];
  const g=trial.create("knibbs",0,edit);
  assert.equal(g.cards[0].id,"N01");
  assert.equal(g.cards[0].shock,undefined);
  assert.equal(g.cards[0].cost.length,3);
  assert.equal(g.cards[1].breakPower,90);
  g.use(0);g.step(3.3);g.use(0);g.step(.5);
  assert.deepEqual(hits(g,"N01"),[80,320]);
  const normal=trial.create();
  assert.equal(normal.cards[0].baseDamage,60);
  assert.equal(normal.cards[1].breakPower,80);
  assert.throws(()=>trial.create("sia",2,[{backSpeed:0}]),/参数/);
  assert.throws(()=>trial.create("ric",1,[{duration:NaN}]),/参数/);
  assert.throws(()=>trial.create("knibbs",0,[{baseDamage:10.5}]),/参数/);
});

test("改半径会改变能否远射，延长停留会改变接刀时间",()=>{
  const ric=trial.create("ric",1,[{radius:7,duration:2}]);
  ric.use(0,0,-1.9);ric.step(1);
  assert.ok(ric.state.player.domain);
  assert.equal(ric.state.player.domain.radius,7);
  assert.equal(ric.state.domainShots,1);
  ric.step(1.01);assert.equal(ric.state.player.domain,null);
  const sia=trial.create("sia",2,[{hold:1.4,backDamage:80}]);
  sia.use(0);sia.step(1.8);
  assert.equal(sia.state.blade.stage,"hold");
  assert.equal(sia.state.ringHits,0);
  sia.step(.98);assert.deepEqual(hits(sia,"S01"),[20,80]);
});

for(const hero of Object.keys(trial.names)){
  for(const [j,drill] of trial.drills.entries()){
    test(trial.names[hero]+" · "+drill.name+"，示范必须能用普通操作取胜",()=>{
      const g=trial.create(hero,j),s=g.state,guide=lessons.player(g);
      for(let frames=0;!s.finish&&frames<60*70;frames++){
        guide.drive();g.step(1/60);
        assert.ok(s.orbs.length<=10&&s.orbs.length>=0);
        assert.ok(Math.hypot(s.player.x,s.player.z)<=trial.radius);
        assert.ok(s.projectiles.length<=2);
      }
      assert.equal(s.finish?.win,true);
      assert.ok(s.mobs.every(m=>m.hp===0));
      assert.ok(s.history.every(h=>Number.isFinite(h.damage)&&Number.isFinite(h.dye)));
      assert.ok(lessons.result(g).length);
      assert.equal(g.use(0),false);
      assert.equal(g.evade(),false);
      assert.equal(g.basic(),false);
      const t=s.clock;g.step(3);assert.equal(s.clock,t);
    });
  }
}
