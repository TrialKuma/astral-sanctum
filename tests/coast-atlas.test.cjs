"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {Coast}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const create=vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../coast/view.js"),"utf8")+"\nmakeAtlasViewport");

test("默认倍率横竖屏都能从南港拖到右上方苇舟汊，再跨全图且不改变镜头比例",()=>{
  for(const [w,h] of [[1440,810],[390,844],[844,390]]){
    const chart=create(Coast);
    assert.equal(chart.zoom(0,"port"),1);
    const span=chart.height(w/h),m=span/h;
    for(const id of ["reed","salt","north-ebisdo","guild","plorant",...Coast.byId.keys()]){
      const {x,z}=Coast.byId.get(id);
      const dx=(chart.x-x)/m,dy=(chart.z-z)*chart.slope/m;
      assert.equal(chart.drag(dx,dy,m),id);
      assert.ok(Math.abs(chart.x-x)<1e-6&&Math.abs(chart.z-z)<1e-6);
      assert.equal(chart.height(w/h),span,"跨区仍按手指的世界距离移动");
    }
    assert.equal(chart.zoom(0,null),1);
    const {x,z}=chart;
    chart.drag(-60,35,chart.height(w/h)/h);
    assert.ok(chart.x>x&&chart.z<z,"世界总览可以向右上方拖动");
    chart.drag(-1e5,1e5,1);
    assert.equal(chart.x,Coast.bounds.maxX);assert.equal(chart.z,Coast.bounds.minZ);
  }
});

test("地区定位靠近所选地区，缩放围绕浏览中心，漂到外海时保留原图例",()=>{
  const chart=create(Coast);
  for(const i of Coast.islands){
    assert.ok(chart.zoom(0,i.id,true)>1);
    assert.equal(chart.x,i.x);assert.equal(chart.z,i.z);
    assert.equal(chart.zoom(5),6);
    assert.equal(chart.zoom(-5),1);
    assert.equal(chart.x,i.x);assert.equal(chart.z,i.z);
  }
  assert.equal(chart.drag(-1e5,1e5,1),undefined);
  const site=Coast.reaches.byId.get("reed");
  assert.equal(chart.drag(chart.x-site.x,(chart.z-site.z)*chart.slope,1),"reed");
});

test("拖到远方的地区沿用世界缩景，不触发人物到达时的资源加载",async()=>{
  let loads=0;
  const r={...Coast.byId.get("plorant"),async prepare(){loads++;}};
  const model={position:{set(){}}},color={copy(){},clone(){return this;}};
  const light={color,groundColor:color,clone(){return this;}};
  const stream=vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../coast/world-view.js"),"utf8")+"\nstreamWorld",{
    Coast,CoastDelivery:{catalog:{}},GrandeWorld:{regions:new Map([[r.id,r]])},
    GrandeAtlasLOD:{create:async()=>model}
  });
  const scene={background:color,add(){}},view=stream({scene,sun:light,hemi:light,library:{},redraw(){},platform:{time:()=>1}});
  const frame={atlas:true,s:{localAtlas:true,localZone:"plorant"},p:Coast.byId.get("port")};
  view.update(frame);
  await new Promise(resolve=>setImmediate(resolve));
  view.update(frame);
  assert.equal(model.visible,true);
  assert.equal(loads,0);
  frame.atlas=false;view.update(frame);
  assert.equal(model.visible,false);
});
