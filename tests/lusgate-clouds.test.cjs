"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=name=>fs.readFileSync(path.join(__dirname,"..",name+".js"),"utf8");
const engine={};
vm.compileFunction(read("vendor/three.file.min"),["window"])(engine);
const T=engine.RiftFileThree;
const wind=require("../coast/lusgate/wind.js");
const source=read("coast/lusgate/clouds");
function district(air=wind,low=false){
  const scope={LusgateWind:air};
  vm.runInNewContext(source,scope);
  const parent=new T.Group(),painting=new T.Texture();
  parent.fog=new T.FogExp2(0xc5deec,.00312);
  const group=scope.LusgateClouds.create(T,parent,painting,{x:-876,base:18,z:632},low);
  const sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
  const p={x:-847,z:745},s={arch:{active:true,outside:true,eyeFloor:7}};
  sun.position.set(-78,83,21);
  function draw(time){
    s.time=time;sun.intensity=2.76;hemi.intensity=1.4;
    group.update({s,p},1,sun,hemi);
    return sun.intensity;
  }
  return {group,painting,draw,s,u:group.children[1].material.uniforms};
}

test("卢城云层复用反射原图，两档各两次绘制，暂停、切图和时钟重置不重建贴图",()=>{
  for(const low of [false,true]){
    const {group,painting,draw,u}=district(wind,low);
    const [sky,banks]=group.children;
    assert.equal(group.children.length,2);
    assert.equal(u.painting.value,painting);
    for(const m of [sky,banks]){
      assert.equal(m.material.depthWrite,false);
      assert.equal(m.material.depthTest,true);
      assert.equal(m.castShadow,false);
    }
    const g=banks.geometry;
    assert.ok(g.isInstancedBufferGeometry);
    assert.ok(g.index.count/3*g.instanceCount<(low?3000:9000));
    const vertices=g.attributes.position.array;
    draw(0);draw(.2);draw(.4);
    const held=Array.from(u.drift.value,v=>v.clone()),phase=u.phase.value;
    for(const time of [.4,257,1]){
      draw(time);
      assert.equal(u.phase.value,phase);
      assert.ok(u.drift.value.every((v,i)=>v.equals(held[i])));
      assert.equal(g.attributes.position.array,vertices);
      assert.equal(painting.version,0);
    }
  }
});

test("不同画质共用原画内的云块，天顶薄云先于中近积云绘制",()=>{
  const geometry=low=>district(wind,low).group.children[1].geometry;
  const g=geometry(false),light=geometry(true);
  const {cut,layer,shape}=g.attributes;
  for(const name of ["home","shape","layer","cut","fringe"]){
    const attr=g.attributes[name];
    assert.equal(attr.count,g.instanceCount);
    assert.deepEqual(Array.from(light.attributes[name].array),Array.from(attr.array));
  }
  const depths=new Set();
  let overhead=false,lower=false;
  for(let i=0;i<g.instanceCount;i++){
    const x=cut.getX(i),y=cut.getY(i),w=cut.getZ(i),h=cut.getW(i);
    assert.ok(Math.min(x,x+w)>=0&&Math.max(x,x+w)<=1774);
    assert.ok(y>=0&&h>0&&y+h<=887);
    assert.ok(shape.getW(i)>0&&shape.getW(i)<=1);
    if(layer.getZ(i)===0){
      assert.equal(lower,false);
      overhead=true;
    }else{
      depths.add(layer.getX(i));
      if(layer.getX(i)>0)lower=true;
    }
  }
  assert.ok(overhead&&lower);
  assert.equal(depths.size,3);
});

test("同一阵风下近云先行，反向阵风不翻转位置，变帧率保留位移",()=>{
  function run(fps){
    const axis=new Float32Array([1,0,1,0]);
    const {draw,u}=district({uniform:()=>({value:axis})});
    const [far,mid,near]=u.drift.value;
    for(let i=0;i<=fps*8;i++)draw(i/fps);
    assert.ok(near.x>mid.x&&mid.x>far.x);
    const start=near.x;
    axis[0]=-1;
    draw(8+1/fps);
    assert.ok(near.x>start);
    for(let i=fps*8+2;i<=fps*20;i++)draw(i/fps);
    assert.ok(near.x<start);
    return near.clone();
  }
  assert.ok(run(24).distanceTo(run(120))<1e-8);
});

test("跨云带边界时街上直射光缓变，室内不重调灯光",()=>{
  const {s,draw}=district();
  let last=draw(0),min=last;
  for(let i=1;i<=12000;i++){
    const value=draw(i*.25);
    assert.ok(Math.abs(last-value)<.012);
    min=Math.min(value,min);last=value;
  }
  assert.ok(min<2.72&&min>2.48);
  s.arch.outside=false;
  assert.equal(draw(3000.1),2.76);
});

test("山口只对本地天光交叉淡入，切地图及折返南港恢复原环境",()=>{
  const bridge={b:[0,-100],to:"lusgate",length:200,pass:true};
  const coast={bridges:[bridge],deck:(x,z)=>z< -100&&z> -200?{b:bridge,t:.9}:null};
  const probe=new T.Texture(),ocean=new T.Texture();
  const r={id:"lusgate",x:0,z:0,base:18,rx:100,rz:100,relief:()=>new T.Group(),
    mount({scene}){scene.background=new T.Color(0xa9d9fc);scene.fog=new T.FogExp2(0xc5deec,.00312);
      return {sky:probe,update(){}}}};
  const scope={LusgateWind:wind,Coast:coast,CoastDelivery:{catalog:{}},
    GrandeWorld:{regions:new Map([[r.id,r]]),at:p=>Math.abs(p.z)<=100?r:null}};
  vm.runInNewContext(source,scope);
  const stream=vm.runInNewContext(read("coast/world-view")+"\nstreamWorld",scope);
  const scene=new T.Scene(),sun=new T.DirectionalLight(0xffebc5,2.24),hemi=new T.HemisphereLight();
  sun.position.set(-78,83,21);
  scene.background=new T.Color(0x275762);scene.environment=ocean;
  const renderer={toneMapping:T.NoToneMapping,toneMappingExposure:1,localClippingEnabled:false};
  const world=stream({T,scene,sun,hemi,renderer,library:{arrival:r,detail:"full"},redraw(){},platform:{time:()=>0}});
  const group=scene.getObjectByName("Lusgate sky"),u=group.children[0].material.uniforms;
  const s={time:0,arch:{active:false,get eyeFloor(){throw Error("离城后不存在步行角色")}}};
  function step(z,atlas=false){
    s.time+=.05;
    world.update({p:{x:0,z},s,atlas,inView:()=>true});
  }
  for(let loop=0;loop<2;loop++){
    step(-138);
    assert.ok(Math.abs(u.fade.value-.5)<1e-10);
    assert.equal(scene.environment,probe);
    assert.ok(Math.abs(scene.environmentIntensity-.37)<1e-10);
    step(-90);
    assert.ok(group.visible&&scene.background.isColor);
    assert.equal(u.fade.value,1);
    for(const [z,atlas] of [[-90,true],[-183,false],[-380,false]]){
      step(z,atlas);
      assert.equal(group.visible,false);
      assert.equal(scene.background.getHex(),0x275762);
      assert.equal(scene.environment,ocean);
      assert.equal(scene.environmentIntensity,1);
      assert.equal(renderer.toneMapping,T.NoToneMapping);
      assert.equal(sun.intensity,2.24);
    }
  }
});
