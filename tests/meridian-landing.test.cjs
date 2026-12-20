"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {stairs,create}=require("../coast/meridian/plan.js");

test("stepping down off an upper landing cannot get stuck one float before the slab",()=>{
  for(const stair of stairs){
    const {p,move}=create();
    const dir=Math.sign(stair.z1-stair.z0);
    // The last 6 cm substep of a sprint can end just inside the stair
    // while the normalized rise still rounds to exactly one.
    const start=stair.z1+dir*.06-dir*4*Number.EPSILON;
    Object.assign(p,{x:stair.x,y:stair.y+stair.h,z:start});
    for(let i=0;i<10;i++){
      const y=p.y;
      assert.ok(move(0,-dir*.06,1/150)>.059,stair.name+" blocked at "+p.z);
      assert.ok(p.y<=y+1e-9&&p.y>=y-.031,stair.name+" changed floors abruptly");
    }
    assert.ok(p.y<stair.y+stair.h-.25);
  }
});
