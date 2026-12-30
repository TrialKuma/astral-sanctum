"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const wind=require("../coast/lusgate/wind.js");
const hills={x:-876,z:632,rx:204,rz:172};
const play=(x,z)=>({player:{x,z},time:3,running:true});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+" / "+b);

// Compare shelter independently of the local strength of the passing front.
function exposure(s,zone,out={},region=hills){
  const {x,z}=s.player,open=wind.air(x,z,s.time);
  const sample=wind.actor(s,region,out,zone);
  assert.equal(sample,out,zone+" 应复用角色的采样对象");
  assert.equal(sample.time,s.time);
  near(sample.x,open.x);near(sample.z,open.z);
  assert.ok(open.strength>0&&sample.strength>0&&sample.strength<=open.strength+1e-9,zone);
  return sample.strength/open.strength;
}

test("同阵内角色、远端风场和野草使用同一世界方向和时钟，风歇后才换向",()=>{
  const scope={LusgateWind:wind};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../coast/field-wind.js"),"utf8"),scope);
  const field=scope.CoastFieldWind.create(),shader={uniforms:{},vertexShader:"#include <begin_vertex>"};
  field.sprig(shader);
  const {luFront,meadowTime}=shader.uniforms;
  assert.equal(meadowTime,field.time);
  assert.equal(luFront,wind.uniform(field.time));
  assert.ok(shader.vertexShader.includes(wind.field));
  const s=play(44,19),out={},remote={},site=exposure(s,"tide");
  let previous,turns=0,calm=0,weak=0,strong=0;
  for(let i=0;i<=1800;i++){
    field.time.value=s.time=i/20;
    const sample=wind.actor(s,hills,out,"tide");
    near(sample.strength,site*wind.air(s.player.x,s.player.z,s.time).strength);
    wind.air(-1492,314,s.time,.92,remote);
    const [x,z,gain]=luFront.value;
    near(Math.hypot(x,z),1);
    for(const air of [sample,remote]){
      assert.equal(air.time,meadowTime.value);
      near(air.x,x);near(air.z,z);
      assert.equal(air.strength===0,gain===0);
    }
    if(previous&&Math.hypot(x-previous.x,z-previous.z)>1e-6){
      assert.equal(previous.gain,0);assert.equal(gain,0);
      turns++;
    }
    if(!gain)calm++;
    else if(sample.strength<.15)weak++;
    else if(sample.strength>.7)strong++;
    previous={x,z,gain};
  }
  assert.ok(turns>=3&&calm>=20&&weak>=20&&strong>=20,JSON.stringify({turns,calm,weak,strong}));
});

test("开放海岸、林地与街区分级遮风，无需先载入卢斯盖特",()=>{
  // Campaign camp positions. Each sample starts fresh to exclude travel blending.
  const camps={port:[-142,346],reed:[47,107],salt:[114,66],sail:[148,-26],
    tide:[44,19],wood:[-59,34],bell:[-125,-37],kiln:[-35,-71],star:[55,-131],
    guild:[-822,89],plorant:[-1329,260],"north-ebisdo":[-341.5,-185.5]};
  const e={};
  for(const [id,point] of Object.entries(camps))e[id]=exposure(play(...point),id,{},null);
  for(const id of ["port","north-ebisdo","salt","sail","tide","star"])assert.ok(e[id]>.8,id);
  for(const id of ["guild","plorant"])assert.ok(e[id]<e.wood&&e[id]<.5,id);
  for(const id of ["reed","bell","kiln"])assert.ok(e[id]>e.wood&&e[id]<e.tide,id);
  assert.equal(wind.actor(play(0,0),null,{},"unknown"),null);
  assert.equal(wind.actor(play(0,0),null,{}),null);
});

test("露台与外廊有风，进入室内、打开地图或停止游戏时清除衣装风和过渡历史",()=>{
  const s=play(-406.8,134.9);
  const street=exposure(s,"guild");
  near(exposure({...s,reach:{active:true,isolated:true,inside:false}},"guild"),street);
  near(exposure({...s,court:{active:true,inside:false}},"guild"),street);
  for(const [reason,gate] of Object.entries({
    map:null,pause:{running:false},travel:{travel:{}},fallen:{fallenAt:0},
    recovering:{fallenAt:null,recoverUntil:s.time+.35},
    noPlayer:{player:null},badTime:{time:NaN},badPosition:{player:{x:0,z:Infinity}},
    house:{dwelling:{current:{id:0}}},court:{court:{inside:true}},
    reach:{reach:{active:true,inside:true}},tavern:{}
  })){
    const out={};
    assert.ok(exposure(s,"port",out)>street);
    // The renderer passes null when the map or a non-playing view owns the frame.
    assert.equal(wind.actor(gate&&{...s,...gate},hills,out,"guild",reason==="tavern"),null,reason);
    near(exposure(s,"guild",out),street);
  }
});

test("卢斯盖特保留局部遮挡，工会至山口的区界不会截断同一阵风",()=>{
  const at=(kind,x,z)=>({...play(hills.x+x,hills.z+z),arch:{world:{p:{kind,x,z}}}});
  const meadow=at("meadow",14,116),top=at("top",81,0),street=at("road",0,6);
  near(exposure(meadow,"lusgate"),1);
  near(exposure(top,"lusgate"),1);
  assert.ok(exposure(street,"lusgate")<.5);
  assert.deepEqual(wind.actor(meadow,hills,{}),wind.actor(meadow,hills,{},"lusgate"));
  for(const kind of ["room","deck","bridge","stairs","entry","hall","gallery"]){
    assert.equal(wind.actor(at(kind,0,0),hills,{},"lusgate"),null,kind);
  }
  const pass=(x,z)=>({...play(x,z),arch:{world:null,onPass:()=>true}});
  const lower=pass(-1009,315),mid=pass(-1031,384),upper=pass(-1010,438);
  const base=exposure(lower,"guild"),ridge=exposure(upper,"lusgate");
  near(base,exposure(play(-1009,315),"guild"));
  near(exposure(mid,"guild"),exposure(mid,"lusgate"));
  assert.ok(base<exposure(mid,"guild")&&exposure(mid,"lusgate")<ridge);
});

test("穿过关道只平滑遮挡，折跃、换人和时钟回退立即按新位置采样",()=>{
  // The Port / Guild boundary lies between these two points on the causeway.
  const s=play(-406.59,134.92),out={};
  const start=exposure(s,"port",out);
  Object.assign(s.player,{x:-407.06,z:134.89});
  const target=exposure(s,"guild");
  assert.ok(start>target);
  let last=start,intermediate=false;
  for(let frame=1;frame<=60;frame++){
    s.time=3+frame/60;
    const current=exposure(s,"guild",out);
    assert.ok(current<=last+1e-6&&current>=target-1e-6);
    assert.ok(last-current<(start-target)*.25,"区界风力突跳");
    if(current>target+.01&&current<start-.01)intermediate=true;
    last=current;
  }
  assert.ok(intermediate);
  near(last,target);
  Object.assign(s.player,{x:44,z:19});
  s.time+=1/60;
  near(exposure(s,"tide",out),exposure(s,"tide"));
  s.player={...s.player};s.time+=1/60;
  near(exposure(s,"guild",out),target);
  s.time=2;
  near(exposure(s,"tide",out),exposure(s,"tide"));
  s.time+=1;
  near(exposure(s,"guild",out),target);
});
