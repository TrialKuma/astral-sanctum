"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

function headless(){
  // No window, document, URL polyfills, storage, models or Three.js.
  const ctx=vm.createContext({});
  for(const name of [
    "platform","config/tables-data","config/table-codec","world","region-entry",
    "plorant","north-ebisdo","grande","guild-kit","guild-frontier","guild-guide","guild",
    "spells","chart","tuning","progression",...require("./helpers/engine.cjs")
  ]){
    const file=path.resolve(__dirname,"../coast",name+".js");
    vm.runInContext(fs.readFileSync(file,"utf8"),ctx,{filename:file});
  }
  vm.runInContext("Math.random=Date.now=()=>{throw Error('Use the session clock and random stream')}",ctx);
  return vm.runInContext("({CoastPlatform,Expedition,GrandeWorld})",ctx);
}

test("the four-region game runs combat, switches heroes and resumes in a bare JavaScript VM",()=>{
  const {CoastPlatform,Expedition,GrandeWorld}=headless();
  const platform=CoastPlatform.create({now:()=>1797830700000,random:()=>.35});
  const game=Expedition.create({platform}),s=game.state;
  for(const zone of ["port","guild","plorant","north-ebisdo"]){
    assert.ok(s.mobs.some(m=>m.site.home===zone),zone);
  }
  const m=s.mobs.find(v=>v.site.id==="dock-salt"),before=m.hp;
  Object.assign(s.player,{x:m.x,z:m.z+2});
  assert.equal(game.target(),m);
  const {cost}=game.activeSkill(game.starter);
  s.orbs.splice(0,s.orbs.length,...cost);
  assert.ok(game.begin(game.starter)&&game.cast(m.x,m.z));
  assert.equal(s.orbs.length,0);
  for(let k=0;k<90;k++)game.step(1/60);
  assert.ok(m.hp<before);
  assert.ok(s.player.sequence>0);
  assert.ok(game.requestSwitchHero("haart",{freePlay:true}).ok);
  assert.ok(game.save());
  const stored=platform.store.getItem(GrandeWorld.worldSlot());
  assert.equal(JSON.parse(stored).currentHero,"haart");
  const restored=Expedition.create({platform});
  assert.equal(restored.hero,"haart");
  assert.equal(restored.activeSkill(restored.starter).id,"H01");
  assert.equal(Expedition.create({platform:CoastPlatform.create({now:()=>1797830700000,random:()=>.35})}).hero,"knibbs");
});
