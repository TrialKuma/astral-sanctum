"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const P=require("../coast/meridian/plan.js");
const {H}=P;
function go(m,x,z,dt,speed=7){
  const p=m.p;
  for(let n=0;n<Math.ceil(12/dt);n++){
    const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
    if(d<1e-5)return;
    const scale=Math.min(1,speed*dt/d),before=p.y;
    const ds=m.move(dx*scale,dz*scale,dt);
    assert.ok(Math.abs(p.y-before)<=ds*.501+1e-6,"discontinuous step");
  }
  assert.fail("stuck on "+[p.x,p.y,p.z]+" trying to reach "+[x,z]);
}
for(const hz of [15,30,60,144]){
  test("continuous round trip at "+hz+" Hz, both ways, all six openings",()=>{
    const m=P.create(),dt=1/hz;
    const path=[[0,27],...P.route];path.splice(3,0,[0,-16],[0,8.9]);
    for(const points of [path,path.slice().reverse()]){
      const passed=new Set();
      for(const [x,z] of points){
        const {x:X,z:Z}=m.p;
        go(m,x,z,dt,hz%2?9.1:5.9);
        for(const d of P.doors)if(m.opens[d.id]>0&&Math.abs(d.y-m.p.y)<.001&&
          (d.side?(X-d.x)*(x-d.x)<0:(Z-d.z)*(z-d.z)<0))passed.add(d.id);
      }
      assert.equal(passed.size,6);
      assert.equal(m.p.y,0);
    }
    assert.ok(m.opens.every(v=>v===0));
  });
}
test("solid leaves, jambs and offset approaches work from either side",()=>{
  for(const d of P.doors)for(const dir of [-1,1]){
    const w=d.w/2-P.R-.22;
    const point=(a,b)=>d.side?[d.x+b,d.z+a]:[d.x+a,d.z+b];
    for(const a of [-w,0,w]){
      const m=P.create(),[x,z]=point(a,1.92*dir),[X,Z]=point(a,-1.92*dir);
      Object.assign(m.p,{x,z,y:d.y});
      m.move(X-x,Z-z,0);
      assert.ok(Math.hypot(m.p.x-X,m.p.z-Z)>2);
      go(m,X,Z,1/60);go(m,x,z,1/60);
      assert.equal(m.opens[d.id],1);
    }
    const m=P.create(),[x,z]=point(d.w/2+.16,1.43*dir),[X,Z]=point(d.w/2+.16,-1.43*dir);
    Object.assign(m.p,{x,z,y:d.y});m.move(X-x,Z-z,1);
    assert.ok(Math.hypot(m.p.x-X,m.p.z-Z)>2);
  }
});
test("rails, furnishings, solid walls and open void stop a long movement",()=>{
  for(const [x,y,z,dx,dz] of [[0,H,9,0,-10],[0,H*2,-9,0,8],[-12,H*2,14,0,7],
    [0,H,-15,0,-9],[14,0,9,0,8],[0,0,2.1,4,0],[0,0,45,0,20]]){
    const m=P.create();Object.assign(m.p,{x,y,z});
    assert.ok(m.move(dx,dz,1)<Math.hypot(dx,dz)-.5);assert.equal(m.p.y,y);
  }
  for(const a of P.stairs)for(const s of [-1,1]){
    const m=P.create();Object.assign(m.p,{x:a.x,z:(a.z0+a.z1)/2,y:a.y+a.h/2});
    assert.ok(m.move(s*10,0,1)<2);
    assert.equal(m.p.y,a.y+a.h/2);
  }
});
test("same XZ can be visited at different heights without floor selection drift",()=>{
  for(const y of [0,H,H*2]){
    const m=P.create();Object.assign(m.p,{x:0,z:9,y});
    for(let i=0;i<200;i++)m.move(.03*Math.sin(i),.02*Math.cos(i),1/60);
    assert.equal(m.p.y,y);
  }
});
