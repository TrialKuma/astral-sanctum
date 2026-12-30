"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const wind=require("../coast/lusgate/wind.js"),lib={};
vm.compileFunction(read("vendor/three.file.min.js"),["window"])(lib);
const T=lib.RiftFileThree;
const create=vm.runInNewContext(read("coast/plorant-view.js")+"\nplorantWind",{GrandeRegion:{}});

test("蓝花楹原件和深度阴影共用世界风向与时钟，进室内或展开地图立即静止",()=>{
  const breeze=create(T,wind);
  const shader=id=>{
    const stage={uniforms:{},vertexShader:T.ShaderLib[id].vertexShader};
    breeze.crown(stage);
    assert.ok(stage.vertexShader.includes(wind.field));
    assert.ok(stage.vertexShader.includes("hillWind(foot)"));
    return stage.uniforms;
  };
  const tree=shader("physical"),shadow=shader("depth");
  assert.equal(tree.luFront,shadow.luFront);
  assert.equal(tree.plWindEye,shadow.plWindEye);
  const x=-1641,z=281;
  for(const t of [2.7,13.7,21,35]){
    breeze.update(t,x,z,.65);
    const [u,v,gain]=tree.luFront.value;
    const air=wind.air(x,z,t);
    assert.ok(Math.hypot(air.x-u,air.z-v)<1e-6&&gain>0);
    assert.equal(tree.meadowTime.value,t);
    assert.deepEqual(Array.from(tree.plWindEye.value.toArray()),[x,z]);
    breeze.update(t,x,z,0);
    assert.equal(shadow.luFront.value[2],0);
  }
  assert.equal(create(T,undefined).crown,null);
});

test("轻孢子和雾团沿同一阵风分别漂移，风歇时保持位置，跨区重载不积攒位移",()=>{
  const breeze=create(T,wind),x=-1492,z=314;
  const state=()=>[...breeze.drift.value.toArray(),breeze.lift.value];
  const diff=(x,y)=>(x-y+102)%68-34;
  let quiet=0,moving=0;
  breeze.update(0,x,z,.4);
  for(let i=1;i<=3600;i++){
    const t=i/30,before=state();
    const air=wind.air(x,z,t,.4);
    breeze.update(t,x,z,.4);
    const after=state();
    if(!air.strength){
      assert.deepEqual(after,before);
      quiet++;continue;
    }
    moving++;
    const u=diff(after[0],before[0]),v=diff(after[1],before[1]);
    assert.ok(Math.abs(u*air.z-v*air.x)<1e-10);
    assert.ok(u*air.x+v*air.z>0&&after[4]>before[4]);
    assert.ok(Math.abs(diff(after[2],before[2])-.4*u)<1e-10);
    assert.ok(Math.abs(diff(after[3],before[3])-.4*v)<1e-10);
  }
  assert.ok(quiet>60&&moving>900);
  const end=state();
  breeze.update(120.05,x,z,0);
  breeze.update(122,x,z,.65);
  breeze.update(235,x,z,.65);
  assert.deepEqual(state(),end);
});
