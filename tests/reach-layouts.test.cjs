"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");
const {Coast}=boot({run:"reach-layout-check",kit:"full"});
const sites=Coast.reaches.plots.filter(s=>!s.campus);
test("十座地域建筑的房间、楼梯和挑空与各自的分层图一致",()=>{
  const footprints=new Set();
  for(const site of sites){
    const P=site.plan;
    assert.equal(P.rooms.length,6,site.id);
    assert(P.landmarks.length&&P.courts.length,site.id);
    const signature=[];
    for(let k=0;k<3;k++){
      const r=P.rooms.filter(r=>r.k===k);
      signature.push([r.length,P.courts.filter(t=>t.k===k).length,
        ...P.stairs.filter(s=>s.y===k*P.H&&s.h===P.H).map(s=>(s.cross?"x":"z")+Math.sign(s.z1-s.z0))]);
      for(const a of r){
        assert.equal(P.roomAt(a.x,a.y,a.z),a,site.id);
        assert(P.props.some(o=>o.type===P.meta.stock[a.i]&&o.y===a.y&&o.x>a.l&&o.x<a.r&&o.z>a.a&&o.z<a.b),a.name);
        assert(Number.isFinite(P.floor(a.x,a.z,a.y)));
        for(const b of r)if(a.i!==b.i)assert(a.l>=b.r||a.r<=b.l||a.a>=b.b||a.b<=b.a);
      }
    }
    footprints.add(JSON.stringify(signature));
    for(const gap of P.courts)for(const s of P.slabs){
      if(s.y!==gap.k*P.H)continue;
      assert(gap.l>=s.x2||gap.r<=s.x1||gap.a>=s.z2||gap.b<=s.z1,site.id+" 挑空被楼板覆盖");
    }
    for(const gate of P.doors){
      for(const sign of [1,-1]){
        const x=gate.x+(gate.side?sign*1.45:0),z=gate.z+(gate.side?0:sign*1.45);
        assert(Number.isFinite(P.floor(x,z,gate.y)),gate.name+" 门外无地面");
        assert(!P.blocks.some(b=>gate.y<b.y+b.h-.025&&gate.y+2.3>b.y&&P.hit(x,z,b)),site.id+" "+gate.name+" 被挡");
      }
    }
  }
  assert.equal(footprints.size,sites.length);
});
test("每座楼的横梯、纵梯和旁路都能双向走完，旋转后的落脚点可以恢复",()=>{
  for(const b of sites){
    const P=b.plan;
    for(const a of P.stairs)for(const ascending of [true,false]){
      const from=ascending?a.z0:a.z1,to=ascending?a.z1:a.z0,s=Math.sign(to-from);
      const start=ascending?a.y:a.y+a.h,end=ascending?a.y+a.h:a.y;
      const m=P.create(),q=m.p;
      Object.assign(q,{x:a.cross?from-s*.79:a.x,z:a.cross?a.x:from-s*.79,y:start});
      for(let step=0;step<240;step++){
        const u=a.cross?q.x:q.z,d=to+s*.79-u;
        if(Math.abs(d)<.00001)break;
        const v=s*Math.min(.173,Math.abs(d)),h=q.y;
        assert(m.move(a.cross?v:0,a.cross?0:v,.03)>.000001,b.id+" "+a.name);
        assert(Math.abs(h-q.y)<.12);
        if(Math.abs(q.y-a.y-a.h/2)<.046){
          assert(P.onStair(a,q.x,q.y,q.z));
          const world=b.point(q.x,q.z);
          assert(Coast.reaches.resume({...world,reachId:b.id,reachHeight:q.y}),a.name);
        }
      }
      assert(Math.abs(q.y-end)<.00001,b.id+" "+a.name);
      assert(Math.abs((a.cross?q.x:q.z)-to-s*.79)<.0001);
    }
  }
});
