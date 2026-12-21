"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {engine,loadGame,createRunner}=require("../tools/simulate.cjs");

const root=path.resolve(__dirname,"..");
const source=file=>fs.readFileSync(path.join(root,file),"utf8");
function modules(entry){
  return Array.from(source(entry).matchAll(/<script src="\.\/coast\/([\w\/-]+)\.js/g),m=>m[1]);
}

test("the rehearsal and game ship a single classic-script combat API in the same order",()=>{
  const order=modules("index.html"),rehearsal=modules("vfx.html");
  const files=fs.readdirSync(path.join(root,"coast/core")).filter(id=>id.endsWith(".js"));
  for(const file of files)assert.ok(engine.includes("core/"+file.slice(0,-3)),file);
  assert.deepEqual(rehearsal.filter(id=>engine.includes(id)),engine);
  assert.ok(order.indexOf("platform")<order.indexOf("grande"));
  assert.ok(order.indexOf("presentation")<order.indexOf("view"));
  assert.ok(order.indexOf("story-view")<order.indexOf("app"));
  // A second top-level function with the same name silently replaces the
  // first in a classic script, e.g. an input controller masking the party.
  const names=new Map();
  for(const id of order){
    for(const [,name] of source("coast/"+id+".js").matchAll(/^(?:async )?function\s+(\w+)\s*\(/gm)){
      assert.ok(!names.has(name),name+" declared by "+id+" and "+names.get(name));
      names.set(name,id);
    }
  }
});

test("game logic has no direct browser, renderer or ambient random dependencies",()=>{
  for(const id of [...engine,"prologue","supplies","progression","world"]){
    const text=source("coast/"+id+".js").replace(/^\s*\/\/.*$/gm,"");
    assert.doesNotMatch(text,/\b(?:document|window|localStorage|sessionStorage|THREE|requestAnimationFrame|fetch|AudioContext|Image|Math\.random|Date\.now)\b/,id);
  }
});

test("the offline world advances quests and clears the building floor before the next render",()=>{
  const {Expedition,CoastPlatform,Prologue}=loadGame();
  const platform=CoastPlatform.create({now:()=>1767268800000,random:()=>.5});
  const g=Expedition.create({platform});
  const {player,court}=g.state;
  const input={x:1,z:0};
  g.setMovement(input);
  input.x=0;
  assert.equal(g.state.manual.x,1);
  g.setMovement({x:0,z:0});
  const first=Prologue.next(g);
  assert.equal(first.id,"shoal");
  assert.equal(Prologue.task(g)[2],"hunter");
  g.completeDialogue(first);
  assert.ok(g.supplies.chests.some(a=>a.home==="guild"));
  Object.assign(player,{x:court.X,z:court.Z+7.2});
  g.step(1/60);
  assert.ok(court.active&&court.inside);
  assert.ok(g.warpToZone("port"));
  assert.equal(court.active,false);
  assert.equal(court.inside,false);
  assert.equal(court.level,0);
  const next=Expedition.create({platform});
  assert.ok(next.state.story[first.id]);
  assert.notEqual(Prologue.next(next)?.id,first.id);
});

test("seeded runs repeat after unrelated heroes, custom commands, and a timeout",()=>{
  const run=createRunner();
  const steps=[];
  const sample={seed:811,hero:"knibbs",site:"dock-salt"};
  const expected=run(sample);
  assert.notEqual(expected.outcome,"timeout");
  const quick=run({hero:"ric",site:"alley",seconds:.25,drive(game,mob,t){
    if(!t)assert.ok(game.roll({x:0,z:-1}));
    steps.push(t);
    assert.equal(mob.site.id,"alley");
  }});
  assert.equal(quick.outcome,"timeout");
  assert.equal(steps.length,15);
  assert.equal(run({hero:"haart",site:"pl-haze",seconds:.25}).frames,15);
  assert.deepEqual(run(sample),expected);
  assert.throws(()=>run({site:"missing"}),/Unknown encounter/);
});
