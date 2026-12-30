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
  const task=()=>Array.from(Prologue.task(game));
  const cue=()=>game.advise(task());
  const spot=()=>{const x=cue()?.spot;return x?.site?.id||x?.id;};
  const wait=(condition,limit=10)=>{
    for(let step=0;step<limit*30;step++){
      if(condition())return;
      assert.equal(s.running,true,"a field cue cannot pause play");
      game.step(1/30);
    }
    assert.fail("stuck at "+task().join(" / "));
  };
  function approach(m,r){
    wait(()=>{
      const x=m.x-p.x,z=m.z-p.z,d=Math.hypot(x,z);
      if(d<=r)return true;
      game.setMovement({x:x/d,z:z/d});
    });
    game.setMovement({x:0,z:0});
  }
  return {game,platform,s,p,site,cue,task,spot,wait,approach};
}

test("one objective covers earning, painting, breaking with basics and applying a real weak burst",()=>{
  const {game,platform,s,site,cue,task,spot,wait,approach}=harbor(),tree=site("harvest-0"),crab=site("dock-salt");
  assert.equal(task()[2],"hunter");
  const openingScene=Prologue.next(game);
  assert.equal(openingScene.id,"shoal");
  assert.equal(openingScene.lines.length,3);
  game.completeDialogue(openingScene);
  const mission=task();
  assert.deepEqual(mission,["浅滩异响","调查西湾","west-pack"]);
  assert.equal(cue().lead,tree.site.id);
  assert.equal(cue().cue,"stock");
  assert.equal(game.canCast(0),false);
  assert.equal(s.orbs.length,2);
  approach(tree,3.4);
  wait(()=>tree.hp<tree.maxHp);
  assert.equal(game.canCast(0),true,"the first successful attack guarantees the missing bead");
  wait(()=>tree.dead);
  assert.equal(cue().lead,crab.site.id);
  assert.deepEqual(task(),mission);
  approach(crab,7.1);
  const fire=phase=>{
    const lesson=cue().lesson;
    assert.equal(lesson.phase,phase);
    assert.equal(lesson.target,crab);
    const before=s.orbs.length;
    assert.ok(game.resolveLesson(lesson));
    assert.equal(s.orbs.length,before-3);
    assert.ok(!game.resolveLesson(lesson),"a second click must not cast twice");
    assert.deepEqual(task(),mission);
  };
  const before=crab.hp,st=crab.st;
  fire("paint");
  wait(()=>crab.red>0);
  assert.equal(crab.st,st);
  assert.equal(crab.broken,0);
  assert.equal(cue().cue,"basic");
  assert.deepEqual(task(),mission);
  const opening=before-crab.hp;
  assert.equal(opening,55);
  wait(()=>crab.broken>0);
  assert.ok(crab.hp>0&&crab.st===0&&game.canCast(0));
  assert.equal(cue().lesson,undefined,"give the BREAK hit time to land");
  wait(()=>cue().lesson);
  fire("burst");
  wait(()=>crab.dead);
  assert.equal(s.deaths,0);
  assert.ok(s.story.firstBurst);
  assert.equal(s.bestHit,opening*4);
  assert.equal(cue().text,opening+" → "+s.bestHit);
  assert.equal(cue().cue,"burst");
  wait(()=>cue()?.cue!=="burst",4);
  assert.equal(spot(),"harvest-3");
  s.defeated["harvest-3"]=1;
  assert.equal(spot(),"harvest-6");
  assert.equal(task()[2],"west-pack");
  assert.ok(game.save());
  const again=Expedition.create({platform});
  assert.ok(again.state.story.firstBurst);
  assert.equal(again.state.defeated["dock-salt"],1);
  assert.ok(!again.advise(Prologue.task(again))?.lesson);
});

test("stock and basic captions end after one showing, with no replay on resource changes or a reload",()=>{
  const {game,platform,s,p,cue,site}=harbor();
  game.completeDialogue(Prologue.next(game));
  const tree=cue(),crab=site("dock-salt");
  assert.equal(tree.cue,"stock");
  game.guideShown(tree);
  s.time+=1;
  assert.equal(cue().text,tree.text);
  s.time+=3;
  assert.equal(cue().text,undefined);
  assert.equal(cue().lead,"harvest-0");
  Object.assign(p,{x:crab.x,z:crab.z+5});
  assert.equal(cue().text,undefined);
  s.orbs.push("fire");
  assert.equal(cue().lesson.phase,"paint");
  s.orbs.length=0;
  assert.equal(cue().text,undefined);
  crab.red=40;
  const basic=cue();
  assert.equal(basic.cue,"basic");
  game.guideShown(basic);
  s.time+=4;
  assert.equal(cue().text,undefined);
  crab.red=0;
  assert.equal(cue().text,undefined);
  const again=Expedition.create({platform}),fresh=again.state;
  const ice=fresh.mobs.find(m=>m.site.id==="dock-salt");
  Object.assign(fresh.player,{x:ice.x,z:ice.z+5});
  for(const red of [40,0]){
    ice.red=red;
    assert.equal(again.advise(Prologue.task(again)).text,undefined);
  }
});

test("a manual weak opener counts, and old saves with a paid opener do not teach stock again",()=>{
  const {game,platform,s,p,site,wait,cue}=harbor(),crab=site("dock-salt");
  s.story.shoal=true;
  Object.assign(p,{x:crab.x,z:crab.z+5});
  s.orbs.push("fire");
  assert.ok(game.begin(0)&&game.cast(s.aim.x,s.aim.z));
  wait(()=>crab.red>0);
  assert.equal(cue().cue,"basic");
  const again=Expedition.create({platform}),fresh=again.state;
  const target=fresh.mobs.find(m=>m.site.id==="west-pack");
  Object.assign(fresh.player,{x:target.x,z:target.z+5});
  assert.ok(fresh.story["practice-paint"]);
  assert.equal(again.advise(Prologue.task(again)).text,undefined);
  fresh.orbs.push("fire","fire","fire");
  assert.equal(again.advise(Prologue.task(again)).lesson,undefined);
  Object.assign(target,{breakDuration:6,broken:5});
  assert.equal(again.advise(Prologue.task(again)).lesson.phase,"burst");
});

test("missing the crab is recoverable at the second ice target and neither is a forced checkpoint",()=>{
  const {game,s,p,site,cue,task}=harbor(),ray=site("west-pack");
  s.story.shoal=true;
  Object.assign(p,{x:ray.x,z:ray.z+3});
  assert.equal(cue().lead,"west-pack");
  assert.equal(cue().cue,"stock");
  s.orbs.push("fire");
  assert.equal(cue().lesson.phase,"paint");
  s.defeated["west-pack"]=1;
  assert.equal(task()[2],"east-pack");
  assert.ok(!s.defeated["dock-salt"]&&!s.defeated["harvest-0"]);
  s.drops.push({id:"q",home:"port",kind:"core",imprint:"N02"});
  assert.equal(task()[2],"drop/q");
  assert.equal(cue(),undefined);
  s.drops.length=0;
  assert.ok(game.requestSwitchHero("ric",{freePlay:true}).ok);
  s.defeated["west-pack"]=0;
  assert.ok(!cue()?.lesson&&!cue()?.lead);
});

test("skipping leaves the stock alone, persists across reloads and turns off subsequent prompts",()=>{
  const {game,s,site,p,platform,cue}=harbor(),crab=site("dock-salt");
  s.story.shoal=true;s.orbs.push("fire");
  Object.assign(p,{x:crab.x,z:crab.z+5});
  const {lesson}=cue(),hp=crab.hp;
  assert.equal(lesson.phase,"paint");
  assert.ok(game.resolveLesson(lesson,true));
  assert.equal(s.orbs.length,3);assert.equal(crab.hp,hp);
  assert.ok(!cue()?.lesson&&!cue()?.lead);
  assert.ok(!game.resolveLesson(lesson));
  const again=Expedition.create({platform});
  assert.ok(again.state.story.skipPractice);
  assert.ok(!again.advise(Prologue.task(again))?.lead);
});

test("do not pause a drag, roll, other target, empty slot, silence, or a stale offer",()=>{
  const {game,s,p,cue,site}=harbor(),crab=site("dock-salt"),tree=site("harvest-0");
  s.story.shoal=true;s.orbs.push("fire");
  Object.assign(p,{x:crab.x,z:crab.z+5});
  const {lesson}=cue();
  for(const key of ["roll","silenceUntil","stunUntil"]){
    p[key]=1;assert.ok(!cue()?.lesson);p[key]=0;
  }
  assert.ok(game.begin(0));assert.ok(!cue()?.lesson);game.cancelAim();
  s.deck=[];assert.ok(!cue()?.lesson);s.deck=[0];
  Object.assign(tree,{x:p.x+2,z:p.z});
  assert.ok(!cue()?.lesson);
  assert.ok(!game.resolveLesson(lesson));
  assert.equal(s.orbs.length,3);
});

test("nearby optional stops yield to combat without rewriting the quest or turning the player back",()=>{
  const {s,p,task,spot,site}=harbor(),point=site("harvest-6"),ray=site("west-pack");
  Object.assign(s.story,{shoal:true,firstBurst:true});
  Object.assign(p,{x:point.x,z:point.z+2});
  assert.equal(spot(),point.site.id);
  assert.equal(task()[2],ray.site.id);
  ray.aggressive=true;
  assert.equal(spot(),undefined);
  ray.aggressive=false;
  Object.assign(p,{x:ray.x,z:ray.z+1});
  assert.equal(spot(),undefined);
  assert.equal(task()[2],ray.site.id);
  s.defeated["west-pack"]=s.defeated["east-pack"]=1;
  Object.assign(p,{x:site("chime").x,z:site("chime").z+4});
  assert.equal(task()[2],"chime");
});

test("an optional altar gets a ground ring without taking over the route",()=>{
  const {game,s,p,task,spot}=harbor();
  Object.assign(s.story,{shoal:true,firstBurst:true});
  s.defeated["west-pack"]=s.defeated["vein-edge"]=1;
  const altar=game.catalogue.world.worldEvents.find(e=>e.id==="altar-port");
  Object.assign(p,{x:altar.x-1,z:altar.z});
  assert.equal(spot(),altar.id);
  assert.equal(task()[2],"east-pack");
  assert.ok(game.interactWorldEvent(altar.id).ok);
  assert.notEqual(spot(),altar.id);
  assert.equal(task()[2],"east-pack");
});

test("one available pickup on recovery, no loop and no override during the fall",()=>{
  const {s,spot,task,site}=harbor();
  Object.assign(s.story,{shoal:true,firstBurst:true});
  const original=task();
  s.deaths++;s.fallenAt=0;
  assert.equal(spot(),undefined);
  site("harvest-0").dead=true;
  s.fallenAt=null;s.recoverUntil=2;
  assert.equal(spot(),undefined);
  s.recoverUntil=null;
  assert.equal(spot(),"harvest-1");
  site("harvest-1").dead=true;
  assert.equal(spot(),undefined);
  s.deaths++;
  assert.equal(spot(),undefined);
  assert.deepEqual(task(),original);
});

test("the first island's ground prompts lead around pools, even when skipping the tree or crab",()=>{
  const {Coast,ctx}=require("./helpers/campaign.cjs")();
  const turn=ctx.makePortGuide(Coast);
  const {site}=harbor();
  for(const [start,end] of [
    ["camp","harvest-0"],["camp","dock-salt"],["camp","west-pack"],
    ["harvest-0","dock-salt"],["dock-salt","west-pack"],["west-pack","east-pack"],
    ["east-pack","cliff-mill"],["cliff-mill","chime"],["camp","chime"]
  ]){
    const {x,z}=start==="camp"?Coast.spawn:site(start),p={x,z},goal=site(end);
    const label=start+" to "+end;
    for(let steps=0;Math.hypot(goal.x-p.x,goal.z-p.z)>3;steps++){
      assert.ok(steps<1000,"loop on "+label);
      const bend=turn(p,goal);
      assert.ok(bend,"missing turn on "+label);
      const dx=bend.x-p.x,dz=bend.z-p.z,length=Math.hypot(dx,dz);
      assert.ok(length>.001,"stalled at junction on "+label);
      const scale=Math.min(.6/length,1);
      p.x+=dx*scale;p.z+=dz*scale;
      assert.ok(Coast.walkable(p.x,p.z),"blocked step on "+label);
    }
  }
});

test("context tips are short, quiet after dismissal, and never change combat state",()=>{
  const {s,p,game,site,cue}=harbor();
  const a=site("cliff-watch");
  s.story.shoal=s.story.firstBurst=true;
  Object.assign(p,{x:a.x,z:a.z+12});
  const hp=p.hp,stock=s.orbs.join();
  assert.equal(cue()?.title,a.site.sector);
  assert.equal(cue()?.title,a.site.sector);
  assert.ok(cue().text.length<=14&&s.running);
  game.guideShown(cue());
  s.time+=4;
  assert.notEqual(cue()?.title,a.site.sector);
  s.time+=15;
  assert.notEqual(cue()?.title,a.site.sector);
  assert.equal(p.hp,hp);
  assert.equal(s.orbs.join(),stock);
  assert.equal(a.aggressive,false);
  game.setRunning(false);
  s.imprints.N02=true;
  assert.notEqual(cue()?.cue,"resonate");
  game.setRunning(true);
  assert.equal(cue()?.cue,"resonate");
  assert.ok(game.resonate(game.catalogue.rift.index("N02")));
  assert.notEqual(cue()?.cue,"resonate");
});

test("only a visible field hint consumes its one showing and closing the HUD never restarts it",()=>{
  const {s,p,game,site,cue,platform}=harbor();
  const guard=site("cliff-watch");
  s.story.shoal=s.story.firstBurst=true;
  Object.assign(p,{x:guard.x,z:guard.z+12});
  assert.equal(cue().title,guard.site.sector);
  game.guideShown(null);
  assert.ok(!s.story["tip-danger"]);
  const row=cue();
  assert.equal(row.title,guard.site.sector);
  game.guideShown(row);
  assert.equal(cue().text,row.text);
  game.guideShown(null);
  assert.notEqual(cue()?.text,row.text);
  assert.equal(Expedition.create({platform}).state.story["tip-danger"],true);
});
