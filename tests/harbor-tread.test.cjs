"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

test("南港三座灯塔按朝向和缩放贴住可走踏面，阶边接回原地面",()=>{
  const {Coast,ctx}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  for(const file of ["scenery","knibbs","harbor-street","view"]){
    const src=fs.readFileSync(path.join(__dirname,"../coast",file+".js"),"utf8");
    vm.runInContext(src,ctx,{filename:file+".js"});
  }
  const {groups,props}=ctx.generateScenery().landscape,ground=ctx.makePortSurface(groups);
  const lamps=props.filter(p=>p.model==="tideLight"),{treads}=ctx.HarborStreet;
  assert.equal(lamps.length,3);
  assert.equal(ctx.makeHarborFooting(ground,props,null),ground);
  assert.equal(ctx.makeHarborFooting(ground,[],treads),ground);
  const foot=ctx.makeHarborFooting(ground,props,treads);
  props.length=0; // The renderer releases these after attaching the islands.
  for(const p of lamps){
    const {scale:k,yaw}=p,c=Math.cos(yaw)*k,s=Math.sin(yaw)*k;
    const {half,steps,radius,deck}=treads(k);
    const at=(u,v)=>[p.x+u*c+v*s,p.z+v*c-u*s];
    const same=(u,v)=>assert.equal(foot(...at(u,v)),ground(...at(u,v)));
    const level=(u,v,top)=>{
      const q=at(u,v);
      assert.ok(Coast.walkable(...q));
      assert.ok(Math.abs(foot(...q)-Math.max(ground(...q),p.y+k*top))<1e-5,q.join(","));
    };
    assert.ok(!Coast.walkable(p.x,p.z));
    assert.equal(foot(...at(0,radius-.01)),p.y+k*deck);
    // The first slab sits under the circular landing. At the next one
    // the outer corners clear the round collider before the centre does.
    for(const side of [-1,1]){
      for(const {front,top} of steps.slice(1))level(side*.86*half,front-.105/k,top);
      same(side*(half+.001),steps[2].front);
      same(side*steps[2].front,0);
    }
    const nose=steps[2].front;
    level(0,nose-.07/k,steps[2].top);
    assert.ok(Math.abs(foot(...at(0,nose-.001))-foot(...at(0,nose+.001)))<.002);
    same(0,-nose);
    same(0,steps.at(-1).front+.001);
    const edge=at(half-.001,nose);
    assert.ok(Math.abs(foot(...edge)-ground(...edge))<.002);
  }
  for(const {x,z} of [Coast.spawn,Coast.bySite.get("harvest-0"),{x:-695,z:480}])
    assert.equal(foot(x,z),ground(x,z));
  // Only one corner brushes the straight line to the crab. A regular
  // running stride can easily skip over it, so sample every centimetre.
  const a=Coast.spawn,b=Coast.bySite.get("dock-salt"),dx=b.x-a.x,dz=b.z-a.z;
  const length=Math.hypot(dx,dz);
  for(let d=0;d<length;d+=.01){
    const x=a.x+dx*d/length,z=a.z+dz*d/length;
    assert.ok(foot(x,z)-ground(x,z)<.015);
  }
});
