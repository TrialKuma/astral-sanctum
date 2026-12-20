"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const P=require("../coast/meridian/rooms/plan.js");

for(const hz of [15,30,60,144]){
  test("walk all 18 openings in both directions at "+hz+" Hz",()=>{
    const dt=1/hz,path=[[0,27],...P.visit];
    for(const steps of [path,path.slice().reverse()]){
      const m=P.create(),p=m.p,seen=new Set(),entered=new Set();
      for(const [x,z] of steps){
        for(let i=0;i<25*hz;i++){
          const d=Math.hypot(x-p.x,z-p.z);
          if(d<1e-5)break;
          const mul=Math.min(1,(hz===15?9.1:5.9)*dt/d);
          const old=p.y,u=p.x,v=p.z;
          const travel=m.move((x-u)*mul,(z-v)*mul,dt);
          assert.ok(Math.abs(old-p.y)<=travel*.501+1e-6);
          const room=P.roomAt(p.x,p.y,p.z);if(room)entered.add(room.name);
          for(const gate of P.doors){
            if(gate.y!==p.y||m.opens[gate.id]<.25)continue;
            const across=gate.side?(u-gate.x)*(p.x-gate.x):(v-gate.z)*(p.z-gate.z);
            const gap=gate.side?p.z-gate.z:p.x-gate.x;
            if(across<=0&&Math.abs(gap)<gate.w/2)seen.add(gate.id);
          }
        }
        assert.ok(Math.hypot(x-p.x,z-p.z)<.001,"obstructed approach to "+x+", "+z);
      }
      assert.equal(seen.size,18);assert.equal(entered.size,6);
      assert.equal(p.y,0);assert.ok(m.opens.every(o=>o===0));
    }
  });
}
test("tower rooms keep their own floors, solid walls, window sills and door jambs",()=>{
  for(const r of P.rooms){
    const m=P.create();
    function start(){Object.assign(m.p,{x:r.x,y:r.y,z:-2})}
    start();assert.equal(m.location(),r.name);
    m.move(9*r.s,0,1);assert.ok(Math.abs(m.p.x)<27.55);
    start();m.move(0,r.k===1?8:-8,1);assert.ok(m.p.z> -7.5&&m.p.z<3.5);
    for(const id of [r.inner,r.outer]){
      const d=P.doors[id];assert.equal(d.room,r.i);
      for(const direction of [-1,1]){
        const q=P.create(),offset=d.w/2+.22;
        Object.assign(q.p,{x:d.x+(d.side?direction*1.56:offset),z:d.z+(d.side?offset:direction*1.56),y:r.y});
        assert.ok(q.move(d.side?-3*direction:0,d.side?0:-3*direction,1)<1.55);
      }
    }
  }
});
