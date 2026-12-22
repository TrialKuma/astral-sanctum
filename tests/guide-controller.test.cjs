"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const boot=require("./helpers/campaign.cjs");
const script=new vm.Script(fs.readFileSync(path.join(__dirname,"../coast/controllers/guide.js"),"utf8"));

function encounter(){
  const {Expedition,Prologue,createCoastSession,ctx}=boot({seed:4});
  const game=Expedition.create(),s=game.state;
  const session=createCoastSession({ordinaryGame:game,clearInput(){game.setMovement({x:0,z:0});}});
  game.completeDialogue(Prologue.next(game));
  const crab=s.mobs.find(m=>m.site.id==="dock-salt");
  Object.assign(s.player,{x:crab.x,z:crab.z+5});
  s.orbs.push("fire");
  const elements={},window=new EventTarget();
  const node=id=>elements[id]??={
    clientWidth:390,clientHeight:760,firstChild:{},lastChild:{},dataset:{},
    style:{setProperty(key,value){this[key]=value;}},
    setAttribute(){},removeAttribute(){},focus(){ctx.document.activeElement=this;},
    getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
  };
  const skill=node("skill");
  node("skillbar").querySelector=selector=>selector==='[data-skill="0"]'?skill:null;
  skill.getBoundingClientRect=()=>({left:166,top:643,width:52,height:52});
  Object.assign(ctx,{window,AbortController});
  ctx.document.getElementById=node;
  script.runInContext(ctx);
  const guide=ctx.createCoastGuide({session,view:{ground:()=>0,screenPoint:()=>({x:145,y:329})},
    hud:{renderDeck(){}},redraw(){}});
  const key=key=>window.dispatchEvent(Object.assign(new Event("keydown",{cancelable:true}),{key}));
  const update=(busy=false)=>guide.update(game.advise(Prologue.task(game)),busy);
  return {game,s,crab,session,guide,key,update,node};
}

test("the spotlight freezes both clocks, follows layout and pays for each cast exactly once",()=>{
  const {game,s,crab,guide,key,update,node}=encounter();
  update(true);
  assert.equal(guide.paused,false);
  update();
  const overlay=node("cast-lesson"),time=s.time;
  assert.equal(overlay.dataset.phase,"paint");
  assert.equal(overlay.style["--spot-x"],"192px");
  assert.ok(guide.paused&&!s.running);
  key("m");key("2");game.step(1);
  assert.equal(s.time,time);
  assert.equal(s.orbs.length,3);
  node("play-hud").clientWidth=720;
  assert.ok(guide.resized);
  guide.place();
  assert.equal(guide.resized,false);
  key("1");
  assert.ok(!guide.paused&&s.running&&overlay.hidden);
  assert.equal(s.orbs.length,0);
  for(let i=0;i<300&&!guide.paused;i++){game.step(1/30);update();}
  assert.ok(guide.paused&&crab.broken>0);
  assert.equal(overlay.dataset.phase,"burst");
  const before=[s.time,s.orbs.length,crab.hp,crab.broken,s.player.hp];
  game.step(2);
  assert.deepEqual([s.time,s.orbs.length,crab.hp,crab.broken,s.player.hp],before);
  key("Enter");key("Enter");
  assert.equal(s.orbs.length,before[1]-3);
  for(let i=0;i<60&&!crab.dead;i++)game.step(1/30);
  assert.ok(crab.dead&&s.story.firstBurst&&s.running&&!guide.paused);
});

test("a second pause cannot be released by a lesson, and Escape skips without spending",()=>{
  const {s,session,guide,key,update}=encounter();
  update();
  const resume=session.pause();
  key("1");
  assert.ok(!guide.paused&&!s.running);
  assert.equal(s.orbs.length,3);
  resume();update();
  assert.ok(guide.paused);
  key("Escape");
  assert.ok(s.running&&s.story.skipPractice);
  assert.equal(s.orbs.length,3);
  update();
  assert.ok(!guide.paused);
});
