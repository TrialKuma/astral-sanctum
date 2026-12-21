"use strict";

const test=require("node:test"),assert=require("node:assert/strict");
const {CoastPlatform,Expedition,Prologue}=require("../tools/simulate.cjs").loadGame();

function harbor(seed=4){
  let n=seed;
  const platform=CoastPlatform.create({
    now:()=>1767268800000,random:()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
  });
  const game=Expedition.create({platform}),s=game.state,p=s.player;
  const site=id=>s.mobs.find(m=>m.site.id===id);
  const cue=()=>Array.from(Prologue.task(game));
  const wait=(condition,limit=10)=>{
    for(let step=0;step<limit*30;step++){
      if(condition())return;
      assert.equal(s.running,true,"a field cue cannot pause play");
      game.step(1/30);
    }
    assert.fail("stuck at "+cue().join(" / "));
  };
  function approach(m,r){
    wait(()=>{
      const x=m.x-p.x,z=m.z-p.z,d=Math.hypot(x,z);
      if(d<=r)return true;
      game.setMovement({x:x/d,z:z/d});
    });
    game.setMovement({x:0,z:0});
  }
  return {game,platform,s,p,site,cue,wait,approach};
}

test("a fresh save earns fire orbs, paints, breaks with basics, then lands the real weak burst",()=>{
  const {game,platform,s,site,cue,wait,approach}=harbor(),tree=site("harvest-0"),crab=site("dock-salt");
  assert.equal(cue()[2],"hunter");
  const openingScene=Prologue.next(game);
  assert.equal(openingScene.id,"shoal");
  assert.equal(openingScene.lines.length,3);
  game.completeDialogue(openingScene);
  assert.equal(cue()[2],tree.site.id);
  assert.equal(cue()[3],"stock");
  assert.equal(game.canCast(0),false);
  assert.equal(s.orbs.length,2);
  approach(tree,3.4);
  wait(()=>tree.dead);
  assert.equal(game.canCast(0),true);
  assert.equal(cue()[2],crab.site.id);
  approach(crab,7.1);
  const fire=()=>{
    assert.equal(cue()[3],"skill");
    assert.ok(game.begin(0)&&game.cast(crab.x,crab.z));
  };
  const before=crab.hp,st=crab.st;
  fire();
  wait(()=>crab.red>0);
  assert.equal(crab.st,st);
  assert.equal(crab.broken,0);
  assert.equal(cue()[3],"basic");
  const opening=before-crab.hp;
  assert.equal(opening,55);
  wait(()=>crab.broken>0&&game.canCast(0));
  assert.ok(crab.hp>0&&crab.st===0);
  assert.match(cue()[1],/火克冰/);
  fire();
  wait(()=>crab.dead);
  assert.equal(s.deaths,0);
  assert.ok(s.story.firstBurst);
  assert.equal(s.bestHit,opening*4);
  assert.equal(cue()[1],opening+" → "+s.bestHit);
  assert.equal(cue()[3],"burst");
  wait(()=>cue()[3]!=="burst",4);
  assert.equal(cue()[2],"harvest-3");
  s.defeated["harvest-3"]=1;
  assert.equal(cue()[2],"harvest-6");
  assert.ok(game.save());
  const again=Expedition.create({platform});
  assert.ok(again.state.story.firstBurst);
  assert.equal(again.state.defeated["dock-salt"],1);
  assert.notEqual(Prologue.task(again)[2],"dock-salt");
});

test("missing the crab is recoverable at the second ice target and neither is a forced checkpoint",()=>{
  const {game,s,p,site,cue}=harbor(),ray=site("west-pack");
  s.story.shoal=true;
  Object.assign(p,{x:ray.x,z:ray.z+3});
  assert.equal(cue()[2],"west-pack");
  assert.equal(cue()[3],"stock");
  s.orbs.push("fire");
  assert.equal(cue()[3],"skill");
  s.defeated["west-pack"]=1;
  assert.equal(cue()[2],"east-pack");
  assert.ok(!s.defeated["dock-salt"]&&!s.defeated["harvest-0"]);
  s.drops.push({id:"q",home:"port",kind:"core",imprint:"N02"});
  assert.equal(cue()[2],"drop/q");
  s.drops.length=0;
  assert.ok(game.requestSwitchHero("ric",{freePlay:true}).ok);
  s.defeated["west-pack"]=0;
  assert.doesNotMatch(cue()[1],/火克冰|聚爆弹|金叶榉/);
});

test("practice stops yield to combat and passing them restores the main destination",()=>{
  const {s,p,cue,site}=harbor(),point=site("harvest-6"),ray=site("west-pack");
  Object.assign(s.story,{shoal:true,firstBurst:true});
  Object.assign(p,{x:point.x,z:point.z+2});
  assert.equal(cue()[2],point.site.id);
  ray.aggressive=true;
  assert.equal(cue()[2],ray.site.id);
  ray.aggressive=false;
  Object.assign(p,{x:ray.x,z:ray.z+1});
  assert.equal(cue()[2],ray.site.id);
  s.defeated["west-pack"]=s.defeated["east-pack"]=1;
  Object.assign(p,{x:site("chime").x,z:site("chime").z+4});
  assert.equal(cue()[2],"chime");
});

test("the east route shows a nearby optional altar, then releases its bearing once lit",()=>{
  const {game,s,p,cue}=harbor();
  Object.assign(s.story,{shoal:true,firstBurst:true});
  s.defeated["west-pack"]=s.defeated["vein-edge"]=1;
  const spot=game.catalogue.world.worldEvents.find(e=>e.id==="altar-port");
  Object.assign(p,{x:spot.x-1,z:spot.z});
  assert.equal(cue()[2],spot.id);
  game.setObjective(spot.id);
  assert.equal(s.guide.name,spot.name);
  assert.ok(game.interactWorldEvent(spot.id).ok);
  assert.equal(cue()[2],"east-pack");
});

test("one available pickup on recovery, no loop and no override during the fall",()=>{
  const {s,cue,site}=harbor();
  Object.assign(s.story,{shoal:true,firstBurst:true});
  const original=cue()[2];
  s.deaths++;s.fallenAt=0;
  assert.equal(cue()[2],original);
  site("harvest-0").dead=true;
  s.fallenAt=null;s.recoverUntil=2;
  assert.equal(cue()[2],original);
  s.recoverUntil=null;
  assert.equal(cue()[2],"harvest-1");
  site("harvest-1").dead=true;
  assert.equal(cue()[2],original);
  s.deaths++;
  assert.equal(cue()[2],original);
});

test("context tips are short, quiet after dismissal, and never change combat state",()=>{
  const {s,p,game,site,cue}=harbor();
  const a=site("cliff-watch");
  s.story.shoal=s.story.firstBurst=true;
  Object.assign(p,{x:a.x,z:a.z+12});
  const hp=p.hp,stock=s.orbs.join();
  assert.equal(cue()[0],a.site.sector);
  assert.equal(cue()[0],a.site.sector);
  assert.ok(cue()[1].length<=14&&s.running);
  s.time+=4;
  assert.notEqual(cue()[0],a.site.sector);
  s.time+=15;
  assert.notEqual(cue()[0],a.site.sector);
  assert.equal(p.hp,hp);
  assert.equal(s.orbs.join(),stock);
  assert.equal(a.aggressive,false);
  game.setRunning(false);
  s.imprints.N02=true;
  assert.notEqual(cue()[3],"resonate");
  game.setRunning(true);
  assert.equal(cue()[3],"resonate");
  assert.ok(game.resonate(game.catalogue.rift.index("N02")));
  assert.notEqual(cue()[3],"resonate");
});
