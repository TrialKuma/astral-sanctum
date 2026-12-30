"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");
function tick(game,seconds){
  for(let i=0;i<Math.round(seconds*60);i++)game.step(1/60);
}

test("卢斯盖特可在普通世界地图往返，沿用当前角色、背包和原有章节锁",()=>{
  const {Coast,GrandeWorld,Expedition,storage}=boot(),game=Expedition.create();
  const {player,bag,story}=game.state,phase=JSON.stringify(story),survey=GrandeWorld.get("lusgate");
  assert.equal(game.gm,null);
  assert.equal(Coast.byId.get("lusgate").survey,survey);
  assert.equal(game.zone(),"port");
  assert.ok(game.canTravel("lusgate"));
  assert.ok(!game.canTravel("north-ebisdo"));
  assert.ok(game.warpToZone("lusgate"));
  assert.equal(GrandeWorld.at(player),survey);
  assert.equal(game.zone(),"lusgate");
  assert.ok(Coast.walkable(player.x,player.z));
  const resume=boot({storage}).Expedition.create();
  assert.equal(resume.zone(),"lusgate");
  assert.ok(resume.state.arch.active);
  assert.ok(game.warpToZone("port"));
  assert.equal(game.zone(),"port");
  assert.equal(game.state.player,player);
  assert.equal(game.state.bag,bag);
  assert.equal(JSON.stringify(story),phase);
  assert.ok(!game.canTravel("north-ebisdo"));
  assert.ok(!game.state.arch.active);
  assert.equal(game.state.arch.surface(player.x,player.z),undefined);
});

test("原生摇杆可以打断引路，升降台随主游戏暂停，拱顶和下方信标的地面分离",()=>{
  const {Expedition,GrandeWorld}=boot(),game=Expedition.create();
  assert.ok(game.warpToZone("lusgate"));
  const {arch,player}=game.state,w=arch.world,r=GrandeWorld.get("lusgate");
  assert.ok(w.enter());
  game.setMovement({x:0,z:-1});tick(game,.2);
  assert.equal(w.mode,"");
  assert.ok(player.z<r.z+r.camp[1]);
  game.setMovement({x:0,z:0});assert.ok(w.enter());
  tick(game,30);
  assert.ok(w.p.on);
  assert.ok(w.request(3));
  tick(game,6);
  assert.ok(w.p.y>1&&w.p.y<78);
  const riding=w.p.y;
  game.setRunning(false);tick(game,3);
  assert.equal(w.p.y,riding);
  game.setRunning(true);tick(game,12);
  assert.equal(w.p.y,78.6);
  assert.ok(w.exit());tick(game,7);
  assert.equal(w.p.kind,"top");
  assert.equal(arch.surface(player.x,player.z),r.base+78.6);
  assert.ok(game.teleport("lu-pier"));tick(game,4);
  assert.equal(game.zone(),"lusgate");
  assert.equal(arch.world.p.kind,"road");
  assert.ok(arch.surface(player.x,player.z)<r.base);
  assert.ok(game.warpToZone("port"));
  assert.ok(game.teleport("lu-slope"));tick(game,4);
  assert.equal(game.zone(),"lusgate");
  assert.ok(arch.active);
});

test("卢斯盖特野外引路、手动转向和新增信标使用相同的地面与普通存档",()=>{
  const {Expedition,GrandeWorld,Coast}=boot(),game=Expedition.create();
  const {arch,player,beacons}=game.state,r=GrandeWorld.get("lusgate");
  assert.ok(game.warpToZone("lusgate"));
  const w=arch.world;
  assert.ok(w.guide("north"));
  game.setMovement({x:-1,z:0});tick(game,1.6);
  assert.equal(w.mode,"");
  assert.equal(w.p.kind,"meadow");
  assert.ok(w.p.x<r.camp[0]-5);
  game.setMovement({x:0,z:0});
  for(const [id,beacon] of [["north","lu-high"],["east","lu-east"],["west","lu-west"]]){
    assert.ok(w.guide(id));
    for(let j=0;j<1400&&w.mode;j++)game.step(.08);
    assert.equal(w.mode,"");
    assert.ok(beacons[beacon]);
    assert.ok(Coast.walkable(player.x,player.z));
    assert.ok(Math.abs(arch.surface(player.x,player.z)-(r.base+w.p.y))<.001);
    assert.equal(game.zone(),"lusgate");
    if(id==="north")assert.ok(w.p.z< -148&&w.p.y>44);
    if(id==="east")assert.ok(w.p.x>145);
    if(id==="west")assert.ok(w.p.x< -129);
  }
  for(const id of ["lu-high","lu-east","lu-west"]){
    assert.ok(game.teleport(id));
    tick(game,3);
    const a=r.waypoints.find(v=>v.id===id);
    assert.ok(Math.hypot(arch.world.p.x-a.x,arch.world.p.z-a.z)<2);
    assert.ok(Math.abs(arch.eyeFloor-Coast.floor(player.x,player.z))<.01);
  }
});
