"use strict";

const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const boot=require("./helpers/campaign.cjs");
const {ctx,Coast:world,Expedition}=boot({hero:"knibbs"});
for(const id of ["controllers/lusgate","coordinates"]){
  const file=path.resolve(__dirname,"../coast/"+id+".js");
  vm.runInContext(fs.readFileSync(file,"utf8"),ctx,{filename:file});
}
const api=ctx.CoastCoordinates;
const rise=261/390;
const pick=(x,z,y=world.floor(x,z))=>api.pickGround(world,{x,z:z-y*rise,rise});

test("coordinates round-trip Chinese labels and signed decimal X,Z without camera data",()=>{
  for(const s of ["-847.35, +745.15","−847.35，745.15","Ｘ－８４７．３５，Ｚ７４５．１５","-847.35 745.15",
    "(-847.35, 745.15)","（-847.35，745.15）","[ -847.35,745.15 ]"]){
    const a=api.parse(s);
    assert.equal(a.x,-847.35);
    assert.equal(a.z,745.15);
    assert.equal(a.y,undefined);
  }
  const title="卢斯盖特 · 守望厅 · 室内 · 197号";
  const text=api.format({title,x:-865.05,z:727.36,y:10.27});
  assert.equal(text,title+" ｜ X -865.05, Z 727.36, Y 10.27");
  assert.equal(api.parse(text).title,title);
  assert.equal(api.parse(text).y,10.27);
  assert.equal(api.format({x:-.001,z:345,y:null}),"X 0.00, Z 345.00");
  for(const s of ["1e3,0","0x0,1","Z 1, X 2","1,2,3","-4,","1..2,3","10,2m","X 1 Z 3 Y Infinity","1,,2","明天 123,4",
    "(1,2]","[1,2)","((1,2))","[1,2,3]","(1,2)3","1,2)","(1,2"]){
    assert.equal(api.parse(s),null,s);
  }
  const {minX,minZ,maxX,maxZ}=world.bounds;
  assert.ok(api.within(world,{x:minX,z:maxZ}));
  assert.ok(api.within(world,{x:maxX,z:minZ}));
  assert.ok(!api.within(world,{x:minX-.01,z:maxZ}));
  assert.ok(!api.within(world,{x:maxX,z:maxZ+.01}));
  assert.ok(!api.within(world,{x:NaN,z:0}));
});

test("a personal marker is scoped to the save slot and separate from both the save and trial",()=>{
  const game=Expedition.create(),key=api.keyFor(game,true),trial=api.keyFor(game,false);
  const other=boot({hero:"ric"}).Expedition.create();
  assert.notEqual(key,game.catalogue.campaign.storage+"save");
  assert.notEqual(key,trial);
  assert.notEqual(key,api.keyFor(other,true));
  assert.notEqual(trial,api.keyFor(other,false));
});

test("touch close consumes its compatibility click without swallowing a fresh tap",()=>{
  const body=new EventTarget(),nodes=new Map();
  function getElementById(id){
    if(!nodes.has(id))nodes.set(id,new EventTarget());
    return nodes.get(id);
  }
  const file=path.resolve(__dirname,"../coast/controllers/atlas.js");
  const create=vm.runInNewContext(fs.readFileSync(file,"utf8")+"\ncreateCoastAtlas",{document:{body,getElementById}});
  const session={atlas:true,current:()=>({zone:()=>"port"}),setMode(open){session.atlas=open;}};
  create({session,view:{}});
  const shut=getElementById("chart-close"),touch={clientX:284,clientY:32,button:0,pointerType:"touch",pointerId:7};
  function close(){
    const up=Object.assign(new Event("pointerup"),touch);
    shut.onpointerdown(touch);shut.onpointerup(up);
    assert.ok(!session.atlas);
  }
  const click=detail=>body.dispatchEvent(Object.assign(new Event("click",{cancelable:true}),touch,{detail}));
  close();assert.equal(click(1),false);
  close();assert.equal(click(0),true);
  close();body.dispatchEvent(new Event("pointerdown"));assert.equal(click(1),true);
});

test("atlas picking accounts for height and the last centimetres of the visible shore",()=>{
  for(const [x,z] of [[-702.6,491.53333],[-139.33333,-366.25],[-847.35,745.15],[-142,346]]){
    const at=pick(x,z);
    assert.ok(at.y!==null);
    assert.ok(Math.abs(at.z-z)<.025,at.text);
    assert.ok(Math.abs(world.floor(x,z)-at.y)<.025,at.text);
    assert.equal(at.x,x);
  }
});

test("neither open sea nor a submerged pond bed supplies a fabricated ground altitude",()=>{
  const sea=pick(0,0,0);
  assert.equal(sea.y,null);
  assert.equal(sea.title,"海面");
  assert.doesNotMatch(sea.text,/Y /);
  let count=0;
  for(const [id,pools] of Object.entries(world.pools)){
    const island=world.byId.get(id);
    if(!island)continue;
    for(const [dx,dz] of pools){
      const x=island.x+dx,z=island.z+dz,at=pick(x,z,.76);
      assert.ok(Math.abs(at.z-z)<.025,at.text);
      assert.equal(at.y,null);
      assert.match(at.text,/水面/);
      assert.doesNotMatch(at.text,/Y /);
      count++;
    }
  }
  assert.ok(count>0);
});

test("current position follows the real indoor floor, thresholds and moving lift",()=>{
  const game=Expedition.create();
  assert.ok(game.warpToZone("lusgate"));
  const w=game.state.arch.world,region=world.byId.get("lusgate").survey;
  const hall=ctx.SunWalk.terrain.houses.byId.find(h=>h.role==="hall"),door=hall.doors[0];
  function finish(){
    for(let i=0;i<4000&&w.mode;i++)game.step(1/60);
    assert.ok(!w.mode);
  }
  function sample(){
    const p=api.location(game);
    assert.ok(Math.abs(p.x-(w.p.x+region.x))<.0001);
    assert.ok(Math.abs(p.z-(w.p.z+region.z))<.0001);
    assert.equal(p.y,region.base+w.p.y);
    assert.equal(api.parse(p.text).title,p.title);
    return p;
  }
  w.navigate(door.at(1.86));finish();w.visit(door);finish();
  assert.equal(w.p.kind,"room");
  const inside=sample();
  assert.equal(inside.room,"室内");
  assert.ok(inside.title.includes(hall.name));
  assert.equal(inside.door,(hall.index+1)+"号");
  w.leaveHome();finish();
  assert.equal(sample().room,"");
  w.enter();finish();assert.ok(w.p.on);
  const start=sample();
  assert.equal(start.floor,"1层");
  assert.ok(w.request(3));
  for(let i=0;i<360;i++)game.step(1/60);
  const moving=sample();
  assert.equal(moving.floor,"升降途中");
  for(let i=0;i<720;i++)game.step(1/60);
  const top=sample();
  assert.equal(top.floor,"4层");
  assert.ok(top.y>moving.y&&moving.y>start.y);
  assert.equal(api.distance(top,start),"↑79 米");
  assert.equal(api.distance(start,top),"↓79 米");
  assert.equal(api.distance({...top,y:null},start),"0 米");
  assert.equal(api.distance({...top,x:top.x+14},start),"14 米");
  assert.equal(api.distance({...start,y:start.y+2.9},start),"0 米");
});
