"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {Coast:C}=require("./helpers/campaign.cjs")({hero:"knibbs"});

function world(p,u,v){
  return [p.x+p.scale*(u*p.c+v*p.s),p.z+p.scale*(v*p.c-u*p.s)];
}
function distance(p,x,z){
  const u=(x-p.x)*p.c-(z-p.z)*p.s,v=(x-p.x)*p.s+(z-p.z)*p.c;
  // A conservative box includes the wheel on the +Z side of the trays.
  return Math.hypot(Math.max(0,Math.abs(u)-3.02*p.scale),Math.max(0,-1.665*p.scale-v,v-2.014*p.scale));
}
function paved(points){
  // Follow the rounded corners of CoastArt. Also test the unsmoothed atlas.
  const mix=(a,b,t)=>a.map((x,i)=>x+t*(b[i]-x)),line=[points[0]];
  for(let j=1;j<points.length-1;j++){
    const v=points[j],a=mix(v,points[j-1],.2),b=mix(v,points[j+1],.2);
    for(const t of [0,.25,.5,.75,1])line.push(mix(mix(a,v,t),mix(v,b,t),t));
  }
  return [...line,points.at(-1)];
}

test("晒池四角和木架均避开原始道路、铺装弯道、路肩、传送点和采集点",()=>{
  assert.equal(C.saltBeds.length,6);
  for(const id of ["port","salt"]){
    const island=C.byId.get(id),paths=C.paths(island).flatMap(path=>[path,paved(path)]);
    const pans=C.saltBeds.filter(p=>C.land(p.x,p.z)===island);
    assert.equal(pans.length,3);
    for(const p of pans){
      let nearest=Infinity;
      for(const path of paths)for(let j=1;j<path.length;j++){
        const [x,z]=path[j-1],dx=path[j][0]-x,dz=path[j][1]-z;
        const n=Math.ceil(Math.hypot(dx,dz)/.2)||1;
        for(let k=0;k<=n;k++)nearest=Math.min(nearest,distance(p,x+dx*k/n,z+dz*k/n));
      }
      // The largest offset is 1.64 m plus .14 m of jitter. The nearest
      // sample is within .10 m of any point on the continuous segment.
      assert.ok(nearest-.10>=1.64+.14+.35,`路肩距离不足 (${p.x}, ${p.z})`);
      for(const q of [...C.sites,...C.waypoints,...C.forges]){
        assert.ok(distance(p,q.x,q.z)>1.8,`遮挡 ${q.id} (${p.x}, ${p.z})`);
      }
      for(const q of C.layout[id].landmarks){
        if(q.key!=="saltpan")assert.ok(distance(p,q.x,q.z)>1.8,`地标 ${q.key}`);
      }
      for(const q of C.layout[id].scatter)assert.ok(distance(p,q.x,q.z)>.25,q.key);
    }
  }
});

test("各尺寸与朝向均能横穿三格晒池，纵向可跨木沿，仅挡住后侧高木架",()=>{
  for(const p of C.saltBeds){
    for(const v of [-1.38,-.9,0,.9,1.38]){
      for(let k=-66;k<=66;k++)assert.ok(C.walkable(...world(p,k/20,v)));
    }
    for(const u of [-2,2])for(let k=-44;k<=44;k++)assert.ok(C.walkable(...world(p,u,k/20)));
    for(const u of [-.68,0,.68])assert.equal(C.walkable(...world(p,u,1.85)),false);
    for(const u of [-1.06,1.06])assert.equal(C.walkable(...world(p,u,1.85)),true);
    for(const [u,v,h] of [[-2,0,.185],[0,0,.185],[2,0,.185],[-1,0,.12],[1,0,.12],[2,-1.38,.29],[0,1.38,.29]]){
      assert.ok(Math.abs(C.floor(...world(p,u,v))-p.sill-p.scale*h)<.001,`脚面高度异常 ${u}, ${v}`);
    }
    for(const u of [-3.02,0,3.02])for(const v of [-1.665,0,1.665]){
      const [x,z]=world(p,u,v),ground=C.height(C.land(x,z),x,z);
      assert.ok(ground>=p.sill-.24*p.scale&&ground<p.sill+.12*p.scale,"石基悬空或埋没");
    }
  }
});
