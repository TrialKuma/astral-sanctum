"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const V=require("../coast/lusgate/walk.js"),homes=require("../coast/lusgate/homes.js");
const land=V.terrain,H=land.houses.byId,home=land.houses.get;

test("缓存中的旧行走脚本按顺序寻址，新版继续保留引水廊房号",()=>{
  const {readFileSync}=require("node:fs"),vm=require("node:vm");
  const source=readFileSync(require.resolve("../coast/lusgate/homes.js"),"utf8");
  const plot=require("../coast/lusgate/survey.js").homes.find(row=>row[8]===177);
  for(const walker of [V,{world(){}}]){
    const ctx={SunWalk:walker};
    vm.runInNewContext(source,ctx);
    const houses=ctx.LusgateHomes.create([plot]),h=houses.byId.find(q=>q.index===177);
    const p=h.doors[0].at(-.97),room=houses.locate(p.x,p.z);
    assert.equal(room.home,walker===V?177:0);
    assert.equal(houses.get(room.home),h);
    assert.equal(houses.go({...p,...room},p.x,p.z).home,room.home);
  }
});

function outside(w,d,run=1.86,offset=0){
  const h=d.home,p=h.toWorld(d.u+offset/h.sx,d.v+run/h.sz);
  const surface=land.sample(p.x,p.z);
  assert.ok(surface,h.index+"/"+d.index);
  w.cancel();
  Object.assign(w.p,p,surface,{home:null,on:false,camY:surface.y});
}
function enter(w,d){
  const h=d.home,key=h.index+"/"+d.index;
  assert.equal(w.door,d,key);
  const before=w.distance;
  assert.ok(w.visit(),key);
  const times=[1/60,1/30,.008,.045,.021];
  for(let i=0;i<140&&w.mode;i++)w.advance(times[i%times.length]);
  assert.equal(w.mode,"",key);
  assert.equal(w.home,h,key);
  assert.ok((h.local(w.p.x,w.p.z).v-d.v)*h.sz<-.93,key);
  assert.ok(w.distance-before<7,key+" 绕远");
}

test("上城坡边点进门只走门前短路，可取消后重选",()=>{
  const w=V.world();
  for(const [id,k,run,offset] of [[84,0,1.08,-2.05],[108,1,1.86,2.05]]){
    const d=home(id).doors[k];
    outside(w,d,run,offset);
    const p={...w.p};
    assert.equal(w.door,d);
    assert.ok(w.visit(d));
    w.cancel();
    assert.deepEqual(w.p,p);
    enter(w,d);
  }
});

test("手动走到门框边缘仍可向外让步，再走上高门阶",()=>{
  const w=V.world(),h=home(113),d=h.doors[1];
  outside(w,d);
  for(let i=0;i<9;i++)w.move(.1*h.c,-.1*h.s,1/60);
  for(let i=0;i<24;i++)w.move(-.1*h.s,-.1*h.c,1/60);
  assert.ok(land.sample(w.p.x,w.p.z));
  assert.equal(land.sample(w.p.x,w.p.z,true,land.margin),null);
  enter(w,d);
});

test("高坎下不提示绕街进门，最近的门被挡时能选到旁边的门",()=>{
  const w=V.world();
  for(const id of [48,109]){
    const d=home(id).doors[1];
    outside(w,d,.86,2.05);
    assert.equal(land.houses.closest(w.p),d);
    assert.equal(w.door,null);
    assert.equal(w.visit(d),false);
    outside(w,d);
    enter(w,d);
  }
  const x=-23.172532,z=-141.16394;
  Object.assign(w.p,land.sample(x,z),{x,z,home:null,on:false});
  assert.equal(land.houses.closest(w.p),home(113).doors[1]);
  enter(w,home(122).doors[0]);
});

test("每扇门沿左右边缘可手动进出，直面过高的侧阶仍会被挡住",()=>{
  const w=V.world();
  for(const h of H)for(const d of h.doors)for(const side of [-1,1]){
    const key=[h.index,d.index,side].join("/");
    outside(w,d,1.86,side*(homes.gateWidth(d)-.012));
    for(let i=0;i<30;i++)w.move(-h.s*.1,-h.c*.1,1/60);
    assert.equal(w.home,h,key);
    for(let i=0;i<30;i++)w.move(h.s*.1,h.c*.1,1/60);
    assert.ok(land.outdoor(w.p.kind),key);
    assert.equal(w.door,d,key);
  }
  const h=home(116),d=h.doors[1];
  const side=h.toWorld(d.u+.45/h.sx,d.v+1.59/h.sz);
  assert.equal(land.sample(side.x,side.z),null);
});

test("户外坡地盖住门阶时跟随地表，凹口和室内地板按实际边界切换",()=>{
  const h=home(98);
  for(const [x,z,level] of [[90.610073,-110.727317,42.793659],[87.759085,-110.800479,42.775887]]){
    const saved=land.houses.locate(x,z);
    assert.ok(Math.abs(saved.y-level)<.002);
    assert.deepEqual(saved,land.houses.go(saved,x,z));
    assert.equal(land.houses.go({...saved,y:saved.y-.5},x,z),null);
  }
  const left=h.doors[0],right=h.doors[1];
  for(const [d,run,exposed] of [[left,-.14,true],[left,-.25,false],[right,.01,false],[right,.06,true]]){
    const p=d.at(run),q=land.houses.locate(p.x,p.z);
    assert.equal(q.home,h.index);
    const ground=land.sample(p.x,p.z,false).y;
    assert.ok(ground>h.level);
    assert.equal(q.y,exposed?ground:h.level);
  }
});
