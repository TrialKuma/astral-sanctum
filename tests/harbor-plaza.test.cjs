"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

test("南埃比斯度起点的罗盘、砖环和五处路口在实际地形上连续衔接",()=>{
  const {Coast,CoastArt,ctx}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  Object.assign(ctx,{self:ctx,console,performance,AbortController,AbortSignal,TextEncoder,TextDecoder});
  for(const name of ["vendor/three.file.min","coast/scenery","coast/knibbs","coast/harbor-street"]){
    vm.runInContext(fs.readFileSync(path.join(__dirname,"..",name+".js"),"utf8"),ctx,{filename:name});
  }
  const {landscape}=ctx.generateScenery(),surface=ctx.makePortSurface(landscape.groups);
  const T=ctx.RiftFileThree,stones=ctx.HarborStreet.ground(T,new T.Scene(),landscape,surface);
  const {plaza}=CoastArt,port=Coast.byId.get("port"),[cx,cz]=Coast.warps.port;
  const lift=(x,z)=>surface(x,z)-Coast.height(port,x,z);
  // Probe the same float triangles that place the boots and waypoint.
  assert.ok(Math.abs(lift(cx,cz)-plaza.top)<.003);
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
  // A prime sample count avoids stepping along the same mortar joints.
  const samples=127;
  for(let j=0;j<samples;j++){
    const a=j*2*Math.PI/samples;
    for(const r of [.25,1.1,1.65,1.97,2.21,2.29]){
      const h=lift(cx+r*Math.cos(a),cz+r*Math.sin(a));
      assert.ok(h>=plaza.top-.005&&h<=plaza.top+.025,"罗盘被路面遮挡或露出底土");
    }
  }
  let inner=Coast.spring.radius+.022;
  for(const width of CoastArt.courses){
    let covered=0;
    for(let j=0;j<samples;j++){
      const a=j*2*Math.PI/samples,r=inner+width/2,x=cx+r*Math.cos(a),z=cz+r*Math.sin(a);
      assert.ok(Math.abs(lift(x,z)-plaza.bed)<.01,"砖底的高度受路面或碎石影响");
      const top=Coast.height(port,x,z)+plaza.top;
      ray.ray.origin.set(x,top+1,z);
      const hits=ray.intersectObject(stones,true).filter(h=>h.point.y>top-.01);
      assert.ok(hits.length<=1,"砖面互相重叠");
      covered+=hits.length;
    }
    assert.ok(covered/samples>.90,"环形铺砖大面积缺失");
    inner+=width;
  }
  let approaches=0;
  for(const [id,line] of Coast.paths(port).entries()){
    const j=line.findIndex(([x,z])=>x===cx&&z===cz);
    if(j<0)continue;
    for(const [x,z] of [line[j-1],line[j+1]].filter(Boolean)){
      const a=Math.atan2(z-cz,x-cx),c=Math.cos(a),s=Math.sin(a);
      approaches++;
      for(const offset of [-1.4,0,1.4])for(let r=plaza.radius+.025;r<plaza.apron;r+=.15){
        const X=cx+r*c-offset*s,Z=cz+r*s+offset*c;
        const expected=CoastArt.roadLift(id,Math.hypot(X-cx,Z-cz));
        assert.ok(Math.abs(lift(X,Z)-expected)<.01,`第 ${id+1} 条路未与广场平顺衔接`);
        assert.ok(CoastArt.onPaving(X,Z,.3),"路口有植被穿过铺砖");
      }
    }
  }
  assert.equal(approaches,5);
});
