'use strict';
const test = require('node:test'),assert=require('node:assert/strict');
const V=require('../coast/lusgate/walk.js');
function march(w,dt=1/60,cap=180){
 const start=w.mode;let tick=0;
 while(w.mode&&tick*dt<cap){
  const y=w.p.y;
  w.advance(dt);
  assert.ok(Math.abs(w.p.y-y)<=Math.max(.164,dt*6.401,.164*Math.ceil(4*dt/.19)),'jump at '+JSON.stringify(w.p));
  if(w.p.on)assert.equal(w.p.y,w.lift.y);
  tick++;
 }
 assert.ok(tick*dt<cap,'path timed out '+start+JSON.stringify(w.p));
 return tick;
}
for(const dt of [1/120,1/60,1/30,1/17,.10]){
 test('从坡街登台，逐站离台换乘和返回 '+dt.toFixed(3),()=>{
  const w=V.world();
  assert.ok(w.enter());
  march(w,dt);assert.ok(w.p.on,JSON.stringify(w.p));
  for(const j of [1,2,3,1,0]){
    assert.ok(w.request(j),JSON.stringify(w.p));assert.equal(w.request(j),false);
    while(!w.lift.open){const y=w.p.y;w.advance(dt);assert.ok(Math.abs(w.p.y-y)<=dt*6.401);assert.equal(w.p.y,w.lift.y)}
    assert.equal(w.p.y,V.stops[j]);assert.equal(w.lift.station,j);
    assert.ok(w.exit());march(w,dt);
    assert.ok(!w.p.on&&w.p.x>1.7||j===0&&w.p.z>9.5,JSON.stringify(w.p));
    assert.ok(w.enter());march(w,dt);assert.ok(w.p.on,JSON.stringify(w.p));
  }
 });
 test('十圈四百八十级走上巡道再步行返回，召回电梯 '+dt.toFixed(3),()=>{
   const w=V.world('pier');
   for(const i of [1,2,3,2,1,0]){
     assert.ok(w.climb(i>w.p.y/23.58?1:-1),i+' '+JSON.stringify(w.p));march(w,dt);
     assert.ok(w.localStation()===i&&Math.abs(w.p.y-V.stops[i])<1e-5,i+' '+JSON.stringify(w.p));
     if(i===2&&w.lift.station===0){assert.ok(w.summon());while(!w.lift.open)w.advance(dt);assert.equal(w.lift.station,2)}
   }
   assert.ok(w.enter());march(w,dt);assert.ok(w.p.on&&w.lift.station===0);
 });
}
test('飞行中脚、相机跟随，门闩不能走穿',()=>{
 const w=V.world('lift');assert.ok(w.request(3));
 for(let j=0;j<700;j++){
  w.advance(1/60,1,0,true);assert.ok(w.p.on&&w.p.x<V.cx+1.26&&w.p.camY===w.lift.y);
 }
 assert.ok(w.lift.y>55);
 w.advance(20);assert.equal(w.p.y,78.6);
});
test('离台爬楼后缺席的台不可走上去',()=>{
 const w=V.world('stairs');w.climb();march(w);
 for(let i=0;i<240;i++)w.advance(1/60,-1,0);
 assert.ok(w.p.x>V.cx+1.98&&!w.p.on,JSON.stringify(w.p));
 assert.ok(w.summon());w.advance(20);assert.ok(w.lift.open&&w.lift.station===1);
 for(let i=0;i<45;i++)w.advance(1/60,-1,0);
 assert.ok(w.p.on);
});

for(const [at,first,dir,to]of [['road',0,1,1],['approach',0,1,1],['porch',0,1,1],['lift',0,1,1],['stairs',0,1,1],['gallery',2,1,3],['top',3,-1,2],['overlook',1,-1,0]]){
 test(at+' 连续步行转环梯',()=>{
  const w=V.world(at);assert.equal(w.lift.station,first);assert.ok(w.climb(dir));
  march(w);assert.equal(w.localStation(),to,JSON.stringify(w.p));assert.equal(w.p.on,false);
  assert.ok(w.enter());march(w);assert.ok(w.p.on);assert.equal(w.lift.station,to);
 });
}
test('透过两扇不同高度的拱窗看城，随后穿过守望长廊再回到底层',()=>{
 const w=V.world('lift');
 for(const i of [1,2,3,0]){
   assert.ok(w.request(i));
   while(!w.lift.open)w.advance(1/30);
   if(i===0)break;
   assert.ok(w.exit());march(w);
   if(i===3){
     assert.ok(w.cross());march(w);assert.ok(w.p.x>149.5&&w.p.x<150);assert.equal(w.p.kind,'top');
     assert.ok(w.cross());march(w);assert.ok(Math.abs(w.p.x-7)<.1);
   }else{
     assert.ok(w.climb(-1));march(w);assert.equal(w.localStation(),i-1);
     assert.ok(w.climb(1));march(w);assert.equal(w.localStation(),i);
     assert.ok(w.lookout());march(w);assert.equal(w.p.kind,'gallery');assert.ok(w.p.z< -1.2);
   }
   assert.ok(w.enter());march(w);assert.equal(w.lift.station,i);assert.ok(w.p.on);
 }
});
test('从两扇门边和斜坡不同位置登台',()=>{
  let runs=0;
  for(const z of [-26,-8.65,-7.11,-6.13,-5.935,-3.7,-2.3,1.62,3.33,5.59,5.93,6.25,6.995,7.25,8.46,11.52,45.28,82,113.11]){
    for(const dx of [-2.13,-.77,0,.77,2.13]){
     const w=V.world('pier'),x=V.pathX(z)+V.entry(z)+dx,y=V.road(z).y;
     const b=w.ground(x,z,y);if(!b||!['hall','road','entry'].includes(b.kind))continue;
     Object.assign(w.p,{x,y,z,kind:b.kind});assert.ok(w.enter(),[x,z].join('/'));march(w);
     assert.equal(w.p.on,true,JSON.stringify({x,z,p:w.p}));runs++;
    }
  }
  assert.ok(runs>60);
});

function outside(x,z){
  const w=V.world(),foot=V.terrain.sample(x,z);
  assert.ok(foot,"blocked starting point "+[x,z]);
  Object.assign(w.p,{x,z,camY:foot.y},foot);
  return w;
}

test('可横穿蓝草坡，房屋和两侧拱墩仍会挡住长距离移动',()=>{
  const w=V.world();
  assert.ok(w.move(-15,0,1)>14.9);
  assert.equal(w.p.kind,'meadow');
  assert.ok(w.p.y>V.start.road[1]+.5);
  w.move(30,0,1);
  assert.ok(w.p.x>37&&w.p.x<38);
  const under=outside(15,0);
  under.move(155,0,1);
  assert.ok(under.p.x>141&&under.p.x<142);
  under.move(-155,0,1);
  assert.ok(under.p.x>10&&under.p.x<11);
  assert.equal(under.p.kind,'meadow');
  assert.equal(under.cross(),false);
});

test('西侧引水廊可穿拱洞、不可穿桥柱，上城横巷可踏上石阶',()=>{
  const bay=outside(-33,9),post=outside(-37.6,9);
  assert.ok(bay.move(0,-13,1)>12.9);
  assert.ok(post.move(0,-13,1)<3.2);
  const steps=outside(1,-33.5),y=steps.p.y;
  assert.ok(steps.move(-7,0,1)>6.9);
  assert.equal(steps.p.kind,'terrace');
  assert.ok(steps.p.y-y>.35);
});

test('日轮巡道能走到两边栏杆，接近守望长廊时不能穿柱或跌落',()=>{
  const w=V.world('top');
  w.move(50,0,10);w.move(0,8,1);
  assert.ok(w.p.z>2.7&&w.p.z<2.82);
  w.move(0,-12,2);
  assert.ok(w.p.z< -2.7&&w.p.z> -2.82);
  w.move(112,0,18);
  assert.ok(w.p.x>118&&w.p.x<118.16);
  assert.ok(w.cross());march(w);
  assert.ok(w.p.x>149&&w.p.y===V.stops[3]);
});

// Outdoor curbs and terraced streets have taller risers than the 16 cm
// spiral steps. At 120 Hz, measure individual contacts, not the camera.
function walkOutside(w){
  let i=0;
  while(w.mode&&i++<24000){
    const {y}=w.p;
    w.advance(1/120);
    assert.ok(Math.abs(w.p.y-y)<V.terrain.step+.04);
  }
  assert.equal(w.mode,"");
}

test('四个方向的引路都实际移动，抵达后能从相应拱门返回升降台',()=>{
  const t=V.terrain,{links}=t.plan();
  assert.ok(links.reduce((n,k)=>n+Number(k!==0),0)/4>75000);
  for(const to of V.walks){
    const w=outside(-33,9);
    assert.ok(w.guide(to.id));
    walkOutside(w);
    assert.ok(Math.hypot(w.p.x-to.x,w.p.z-to.z)<.01);
    assert.ok(w.distance>80);
    assert.ok(w.enter());
    walkOutside(w);
    assert.equal(w.p.on,true);
    assert.equal(w.guide(to.id),false);
  }
});
