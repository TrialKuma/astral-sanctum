"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const V=require("../coast/lusgate/walk.js"),tour=require("../coast/lusgate/tour.js");
function load(file,name){
  const code=fs.readFileSync(path.resolve(__dirname,"../coast/"+file+".js"),"utf8");
  return vm.compileFunction(code+"\nreturn "+name,["SunWalk","LusgateTour"])(V,tour);
}
const camera=load("lusgate/camera","createArchCamera");
const landing=load("controllers/lusgate","archLanding");

test("环梯下到一楼，镜头对准出口，直走可回街，仍可折返登台",()=>{
  for(const fps of [120,60,30,17,10]){
    const w=V.world("overlook"),lens=camera(w,0),dt=1/fps;
    let view;
    function tick(x=0,z=0){
      w.advance(dt,x,z);
      view=lens.pose(w.p,w.p.camY,16/9,dt);
    }
    assert.ok(w.climb(-1));
    for(let i=0;i<fps*50&&w.mode;i++)tick();
    assert.equal(w.mode,"");
    assert.equal(w.localStation(),0);
    assert.equal(w.p.kind,"hall");
    assert.match(landing(w,false).title,/出街/);
    for(let i=0;i<fps*2;i++)tick();
    // Hold only forward in the camera frame. No manual orbit at the bend.
    for(let i=0;i<fps*4;i++)tick(-Math.sin(view.yaw),-Math.cos(view.yaw));
    assert.ok(V.terrain.outdoor(w.p.kind)&&w.p.z>9,JSON.stringify(w.p));
    assert.ok(w.enter());
    for(let i=0;i<fps*30&&w.mode;i++)tick();
    assert.equal(w.mode,"");
    assert.ok(w.p.on&&w.lift.station===0);
  }
});
