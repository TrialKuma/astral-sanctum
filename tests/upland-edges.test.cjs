"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {ctx,Coast:c,GrandeWorld,Grande}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const guild=c.byId.get("guild"),college=GrandeWorld.get("plorant"),up=c.uplands;
const read=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const lib={};
vm.compileFunction(read("vendor/three.file.min.js"),["window"])(lib);
const T={...lib.RiftFileThree,TextureLoader:class{load(){return new T.Texture();}}};
// Exercise the real terrain meshes without requesting textures or city scans.
const town=ctx.GrandeRegion={...college,lots:[],readScans:async()=>new Map()};
ctx.Uint8Array=Uint8Array; // Three checks the constructor when unpacking normalized attributes.
ctx.PlorantGroundFull=ctx.PlorantGroundLight={};
for(const name of ["guild-land","plorant-view","harbor-rocks"])vm.runInContext(read("coast/"+name+".js"),ctx);
const causeway=ctx.createHarborCauseway(T,{map:new T.Texture()});
ctx.document.createElement=()=>{
  const canvas={};
  canvas.getContext=()=>new Proxy({canvas,createRadialGradient:()=>({addColorStop(){}})},
    {get:(o,k)=>k in o?o[k]:()=>{}});
  return canvas;
};

test("工会坡口在原勘测完成后移除遮路旧景，原建筑、剩余树石顺序和行走碰撞一致",()=>{
  const f=ctx.makeGuildFrontier(Grande.plan),rows=[];
  f.eachPlant((...v)=>rows.push(JSON.stringify(v)));
  const before=new Set(rows),homes=JSON.stringify(f.blocks);
  const retired=f.fitUplands(c),kept=[];
  assert.ok(retired.size>0);
  for(const [x,z] of retired){
    // A retained neighbour can overlap a retired stone. Only a genuinely
    // live footprint may still block its old centre.
    const box=ctx.GrandeCity.obstacles;
    assert.ok(!box.some(o=>o.x===x&&o.z===z));
    assert.equal(ctx.GrandeCity.blocked(x,z),box.some(o=>
      Math.abs((x-o.x)*o.c-(z-o.z)*o.s)<o.w&&Math.abs((x-o.x)*o.s+(z-o.z)*o.c)<o.d));
  }
  f.eachPlant((x,z,r,kind,y)=>{
    const shore=up.at(x+guild.x,z);
    if(y==null)assert.ok(!shore);
    else{
      assert.equal(shore?.b.coast,true);
      assert.equal(shore?.b.to,"guild");
      assert.equal(y,shore.y);
      assert.ok(c.obstacles.some(([u,v])=>u===x+guild.x&&v===z));
    }
    const row=JSON.stringify([x,z,r,kind]);
    assert.ok(before.has(row));
    kept.push(row);
  },true);
  const alive=new Set(kept);
  assert.deepEqual(kept,rows.filter(v=>alive.has(v)));
  assert.ok(kept.length>rows.length*.7&&kept.length<rows.length);
  assert.equal(f.fitUplands(c).size,0);
  assert.equal(JSON.stringify(f.blocks),homes);
});

test("学院新坡只避让外缘装饰紫晶，城内采掘和建筑坐标不变",()=>{
  const cut=college.lots.filter(a=>ctx.plorantOverhang(college,a,up));
  assert.ok(cut.length);
  for(const a of cut){
    assert.ok(!college.contains(a.x,a.z));
    assert.ok(a.kind==="cluster"||a.kind==="pillar");
    assert.ok(!a.roofTrim);
  }
  for(const a of college.lots){
    if(college.contains(a.x,a.z)||a.kind!=="cluster"&&a.kind!=="pillar")continue;
    if(up.at(a.x+college.x,a.z+college.z))assert.ok(cut.includes(a));
    assert.ok(!ctx.plorantOverhang(college,a,undefined));
  }
});

// Mesh vertices on both sides of the seam use the same centimetre survey.
// UV.x is packed as normalized bytes over [0, 2.5], not [0, 1].
function checkPatch(g,r){
  const {position:p,hillCover,hillInk}=g.attributes;
  let count=0,coloured=0;
  for(let j=0;j<p.count;j++){
    const X=p.getX(j)+r.x,Z=p.getZ(j)+r.z,h=up.at(X,Z);
    if(!h)continue;
    assert.ok(p.getY(j)<=h.y-.08,`${r.id} ${X} / ${Z}`);
    count++;
    if(hillCover.getX(j)<.99)continue;
    const tone=up.sample(X,Z,h.b,h.t,p.getY(j));
    const ink=[hillInk.getX(j),hillInk.getY(j),hillInk.getZ(j),hillInk.getW(j)*2.5];
    for(let i=0;i<4;i++)assert.ok(Math.abs(tone[i]-ink[i])<.005);
    coloured++;
  }
  return [count,coloured];
}

// These half-metre steps straddle the last native triangle and a steep
// submerged skirt. Checking only the vertices misses an unsupported foot.
function checkStep(tiles,r,x,z){
  const ray=new T.Raycaster(new T.Vector3(x-r.x,120,z-r.z),new T.Vector3(0,-1,0));
  const [hit]=ray.intersectObjects(tiles,false);
  assert.ok(hit);
  const field=up.probe(x,z,true);
  const top=Math.max(hit.point.y,field?.y??-Infinity);
  assert.ok(Math.abs(top-c.floor(x,z))<=.22,`${x} / ${z} / ${top}`);
  if(up.at(x,z))assert.ok(hit.point.y<field.y);
}

test("工会实景、缩图和近岸同用一条自然岸线，三处坡口旧地面均在新地面之下",()=>{
  const scene=new T.Group(),f=ctx.makeGuildFrontier(Grande.plan);
  f.fitUplands(c);
  const tick=ctx.makeGuildLand(T,scene,Grande.plan,{eachPlant:f.eachPlant,random:ctx.coastRandom,causeway});
  const root=scene.children[0];
  for(const [x,z] of [[-421,78],[-1170,269],[-850,375]]){
    tick(x-guild.x,z,14,14,false,0);
    let coloured=0;
    for(const mesh of root.children[0].children)if(mesh.visible)coloured+=checkPatch(mesh.geometry,guild)[1];
    assert.ok(coloured>12,`${x} / ${z}`);
  }
  for(const [x,z] of [[-1144.5,287],[-415,43.5],[-1212,229.5]]){
    tick(x-guild.x,z,4,4,false,0);
    checkStep(root.children[0].children.filter(o=>o.visible),guild,x,z);
  }
  tick(0,0,40,40,true,0);
  const map=root.children[1].geometry,p=map.attributes.position;
  assert.ok(checkPatch(map,guild)[0]>100);
  for(let j=0;j<p.count;j++){
    const d=Math.hypot(p.getX(j)/guild.rx,p.getZ(j)/guild.rz);
    if(d>1.3)assert.ok(p.getY(j)<-3,"缩图中旧工会地板不能在远海重新露出");
  }
});

for(const detail of ["light","full"])test("博洛伦外缘与新坡共用一米网格、纹理坐标及着色器 "+detail,async()=>{
  await town.prepare(T,detail);
  const scene=new T.Scene();
  town.mount({T,scene,detail,causeway});
  const tiles=scene.children[0].children.filter(o=>o.name==="博洛伦 · 街面");
  let count=0;
  for(const {geometry:g} of tiles){
    const [overlap,painted]=checkPatch(g,college);
    if(overlap)assert.equal(g.attributes.position.count,43*43);
    count+=painted;
  }
  assert.ok(count>100);
  for(const [x,z] of [[-1273.5,346.5],[-1412,153.5],[-1407,154.5]])checkStep(tiles,college,x,z);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  tiles[0].material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.ridgeDirt.value,causeway.map);
  assert.equal(shader.uniforms.ridgeGrit.value,causeway.trackStone);
  assert.equal(shader.fragmentShader.split("vec3 uplandSoil(").length,2);
});
