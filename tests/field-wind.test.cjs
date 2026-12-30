"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const src=name=>fs.readFileSync(path.join(__dirname,"..",name+".js"),"utf8");
const window={};
vm.compileFunction(src("vendor/three.file.min"),["window"])(window);
const T=window.RiftFileThree,weather=require("../coast/lusgate/wind.js");
const load=(file,expr,c={})=>vm.runInNewContext(src("coast/"+file)+"\n"+expr,c);
const factory=load("field-wind","CoastFieldWind",{LusgateWind:weather});
const geo=new T.BoxGeometry();
function pass(material){
  const template=material.isMeshDepthMaterial?T.ShaderLib.depth:T.ShaderLib.lambert;
  const shader={...template,uniforms:{}};
  material.onBeforeCompile(shader);
  return shader;
}
function batch(field,source,id){
  const mesh=new T.InstancedMesh(geo,source,2);
  field.island({children:[mesh]},id);
  return mesh;
}

test("同一块地上的草木按世界风向弯曲，公共模型、视线裁切和其他景物保持独立",()=>{
  const field=factory.create(T),source=new T.MeshLambertMaterial();
  source.customProgramCacheKey=()=>"protected";
  source.onBeforeCompile=function(s){s.uniforms.cover={value:this===source};};
  const herb=batch(field,source,"thrift"),reed=batch(field,source,"reeds"),pine=batch(field,source,"pine");
  for(const key of ["cargo","boat","chartHouse","crystal","crag"]){
    const prop=batch(field,source,key);
    assert.equal(prop.material,source);
    assert.equal(prop.customDepthMaterial,undefined);
  }
  assert.equal(batch(field,source,"grove").material,pine.material);
  assert.equal(batch(field,source,"thrift").material,herb.material);
  assert.notEqual(herb.material,reed.material);
  assert.notEqual(herb.material.customProgramCacheKey(),source.customProgramCacheKey());
  assert.equal(herb.customDepthMaterial,undefined);
  for(const m of [herb,reed,pine]){
    const {uniforms:u,vertexShader:v}=pass(m.material);
    assert.equal(u.cover.value,true);
    assert.equal(u.meadowTime,field.time);
    assert.equal(u.luFront,weather.uniform(field.time,m===pine?.16:0));
    assert.equal(v.split(weather.field).length,2);
    assert.match(v,/modelMatrix\s*\*\s*instanceMatrix/);
    assert.match(v,/hillWind\(foot\)/);
    assert.match(v,/position.y>fieldFlex.x/);
    assert.ok(u.fieldFlex.value[0]>0);
    assert.equal(m.geometry,geo);
  }
  assert.equal(pass(source).uniforms.luFront,undefined);
  assert.equal(load("field-wind","CoastFieldWind").create(T),null);
});

test("树冠与影子共用同一阵风，地图时钟归零后两者同步静止",()=>{
  const field=factory.create(T),map=new T.Texture();
  const m=batch(field,new T.MeshLambertMaterial({map,alphaTest:.46,shadowSide:T.DoubleSide}),"grove");
  const c=pass(m.material),d=pass(m.customDepthMaterial);
  assert.equal(m.customDepthMaterial.map,map);
  assert.equal(m.customDepthMaterial.alphaTest,.46);
  assert.equal(m.customDepthMaterial.side,T.DoubleSide);
  assert.equal(c.uniforms.luFront,d.uniforms.luFront);
  assert.equal(c.uniforms.fieldFlex.value,d.uniforms.fieldFlex.value);
  for(const t of [0,3.8,11.24,27,0]){
    field.time.value=t;
    assert.equal(d.uniforms.meadowTime.value,t);
    assert.equal(c.uniforms.luFront.value[2]>0,t>0);
    assert.equal(d.uniforms.luFront.value,c.uniforms.luFront.value);
  }
});

test("城内、郊外与远景树木使用不同遮蔽强度，切至地图不改变实例和原有阴影开关",()=>{
  const field=factory.create(T),kit=load("guild-kit","GuildKit"),material=new T.MeshStandardMaterial();
  const model=()=>({geometry:geo,material});
  const rates=[];
  for(const tree of [field.tree,field.cityTree]){
    const root=new T.Group(),group=kit.batches(T,root,model,null,tree);
    for(const id of ["arbor","cypress","elm","grove","pines","crag","cart"])group.add(id,3,6,2,7,4,.32,9);
    group.update(3,6,30,30,false);
    assert.equal(root.children.length,7);
    const matrices=root.children.map(m=>m.instanceMatrix.array.slice());
    for(const mesh of root.children){
      if(/crag|wagon/.test(mesh.name)){
        assert.equal(mesh.material,material);
        continue;
      }
      assert.equal(mesh.castShadow,true);
      assert.ok(mesh.customDepthMaterial);
      const {fieldFlex}=pass(mesh.material).uniforms;
      assert.ok(fieldFlex.value[0]>=.2&&fieldFlex.value[1]<=1);
      if(mesh.name.endsWith("elm"))rates.push(fieldFlex.value[2]);
    }
    group.update(3,6,30,30,true);
    root.children.forEach((mesh,i)=>{
      assert.equal(mesh.castShadow,false);
      assert.deepEqual(mesh.instanceMatrix.array,matrices[i]);
    });
  }
  assert.ok(rates[0]>rates[1]&&rates[1]>0);
});

test("港口草尖可弯，落叶和草根固定，路边花草不会叠加旧的局部风",()=>{
  const field=factory.create(T),scene=new T.Scene();
  const h=()=>4,port={id:"port"},Coast={islands:[],byId:new Map([["port",port]]),height:h,norm:()=>0,deck:()=>false};
  const CoastArt={rng:load("chart","coastRandom"),onPaving:()=>false};
  const landscape={props:[{key:"grove",zone:"port",x:5,z:8,scale:1}]};
  const season=load("autumn","AutumnCoast",{Coast,CoastArt}).plant(T,scene,landscape,h,field);
  season(0,false,{x:0,z:0},()=>true,null,true);
  const floor=scene.children.find(o=>o.isMesh&&!o.isInstancedMesh);
  const {uv,position}=floor.geometry.attributes;
  let tips=0;
  for(let i=0;i<position.count;i++){
    const rise=uv.getY(i)-.5;
    if(rise>0){
      tips++;
      assert.ok(Math.abs(position.getY(i)-position.getY(i-1)-rise)<.00001);
      assert.equal(uv.getY(i-1),.5);assert.equal(uv.getY(i-2),.5);
    }else assert.equal(rise,0);
  }
  assert.equal(tips,3*28);
  assert.equal(uv.count,115*4+tips*3);
  assert.match(pass(floor.material).vertexShader,/uv.y>\.5/);
  const flowers=new T.Scene();
  load("finish","CoastFinish",{Coast,CoastArt}).flora(T,flowers,landscape,{value:3},field);
  assert.equal(flowers.children.length,3);
  for(const group of flowers.children){
    const s=pass(group.material);
    assert.equal(s.uniforms.grassClock,undefined);
    assert.equal(s.uniforms.luFront,weather.uniform(field.time));
    assert.match(s.fragmentShader,/outgoingLight=mix/);
  }
});
