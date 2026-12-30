"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const wind=require("../coast/lusgate/wind.js");
const read=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const lib={};
vm.compileFunction(read("vendor/three.file.min.js"),["window"])(lib);
const T=lib.RiftFileThree;
function load(file,scope={LusgateWind:wind}){
  vm.runInNewContext(read(file),scope);
  return scope;
}
function compile(m){
  const s={...T.ShaderLib.standard,uniforms:{}};
  m.onBeforeCompile(s);
  return s;
}
function headland(scope,time){
  const stage=new T.Scene();
  load("coast/headland.js",scope).makeHeadland(T,stage,{grass:{map:new T.Texture(),normalMap:null},gravel:{map:new T.Texture()}},time);
  return stage;
}
test("灯塔岬只让草叶上段受风，根部和地形固定，阵风来自世界坐标",()=>{
  const time={value:2.7},[land,grass]=headland({LusgateWind:wind},time).children;
  assert.equal(compile(land.material).uniforms.luFront,undefined);
  const {uniforms,vertexShader}=compile(grass.material);
  assert.equal(uniforms.meadowTime,time);
  assert.equal(uniforms.luFront,wind.uniform(time));
  assert.match(vertexShader,/modelMatrix\*vec4\(position.*\n\s*float bend=.*hillWind\(shoreWorld.xz\)/);
  const flex=grass.geometry.getAttribute("bladeFlex");
  assert.ok(flex.count>1000);
  for(let i=0;i<flex.count;i+=5){
    assert.equal(flex.getX(i),0);
    assert.equal(flex.getX(i+1),0);
    assert.ok(flex.getX(i+2)>0);
    assert.equal(flex.getX(i+2)*4,flex.getX(i+4));
  }
});
test("灯塔独立页延迟加载风场，跟随潮汐时钟重置",async()=>{
  const scope={CoastPlatform:{browser:{assets:{async script(){scope.LusgateWind=wind;}}}}};
  const stage=headland(scope),grass=stage.children[1],tide={value:2.7};
  await new Promise(resolve=>setImmediate(resolve));
  stage.add(new T.Mesh(undefined,new T.ShaderMaterial({uniforms:{tide}})));
  grass.onBeforeRender();
  const s=compile(grass.material);
  assert.equal(s.uniforms.meadowTime.value,2.7);
  assert.ok(s.uniforms.luFront.value[2]>0);
  tide.value=0;grass.onBeforeRender();
  assert.equal(s.uniforms.luFront.value[2],0);
});
const {reachMotes,reachSection}=load("coast/reaches/scene.js");
test("庭外飞絮和飘雪给室内留足无风范围，其他场景不生成粒子",()=>{
  const time={value:4},scene=new T.Scene();
  for(const id of ["wood","reed","bell","kiln","star","north-ebisdo","port","plorant"]){
    const P={meta:{id},F:13,D:11};
    const m=reachMotes(T,scene,P,time,true);
    if(["port","plorant"].includes(id)){assert.equal(m,undefined);continue;}
    assert.equal(m.material.uniforms.meadowTime,time);

    const p=m.geometry.getAttribute("position");
    assert.ok(p.count>0);
    for(let i=0;i<p.count;i++)assert.ok(Math.abs(p.getX(i))>=P.F+5.5||Math.abs(p.getZ(i))>=P.D+5.5);
  }
});
test("学院树冠与枝干的深度和颜色同阵滞后，建筑仅参与剖切",()=>{
  const time={value:10.8},group=new T.Group();
  for(const name of ["arborLeaf","arborWood","stone"]){
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({name}),1);
    mesh.name=name==="stone"?"wall":"_tree";mesh.castShadow=true;group.add(mesh);
  }
  const slice=reachSection(T,group,time);
  slice({y:-30},{y:3},false,0);
  for(const o of group.children)for(const m of [o.material,o.customDepthMaterial]){
    const s=compile(m);
    assert.equal(s.uniforms.academyCeiling.value,-7);
    assert.equal(s.uniforms.luFront,o.name==="wall"?undefined:wind.uniform(time,.16));
  }
});

test("旋转后的林庭与北岸粒子按世界风向前进，阵风消退不会逆向回弹",()=>{
  for(const id of ["wood","north-ebisdo"]){
    const time={value:4},group=new T.Group();
    group.rotation.y=1.86;group.position.set(-150,12,34);group.updateMatrixWorld();
    const m=reachMotes(T,group,{meta:{id},F:13,D:11},time,true);
    const {position:p,flight}=m.geometry.attributes,rate=id==="wood"?.21:-.23;
    const point=i=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(group.matrixWorld);
    let moving=0,still=0;
    for(let n=0;n<50;n++){
      const before=Array.from({length:p.count},(_,i)=>point(i)),last=time.value;
      time.value+=.08;m.advect();
      for(let i=0;i<p.count;i++){
        const phase=flight.getY(i);
        if(Math.floor(phase+rate*time.value)!==Math.floor(phase+rate*last))continue;
        const b=before[i],d=point(i).sub(b),a=wind.air(b.x,b.z,time.value,.92);
        if(a.strength>0){
          assert.ok(d.x*a.x+d.z*a.z>-.00001);
          assert.ok(Math.abs(d.x*a.z-d.z*a.x)<.00001);
          if(d.length()>.001)moving++;
        }else{assert.equal(d.length(),0);still++;}
      }
    }
    assert.ok(moving>100&&still>100);
  }
});
