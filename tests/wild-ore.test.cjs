"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=name=>fs.readFileSync(path.resolve(__dirname,"..",name),"utf8");
const context=vm.createContext({console,performance,TextEncoder,TextDecoder,AbortController});
context.window=context.self=context;
for(const name of ["vendor/three.file.min.js","coast/wild-ore.js"])
  vm.runInContext(read(name),context,{filename:name});
const {RiftFileThree:T,WildOre:ore}=context;

// Compile the same Three material hook used by WebGLRenderer. Uniform objects
// must stay live across frames, LOD switches and program reuse between actors.
function compile(material){
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  return shader;
}
function sample(){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute([0,0,0,1,0,0,0,1,0],3));
  geometry.setAttribute("uv",new T.Float32BufferAttribute([0,0,1,0,0,1],2));
  geometry.setAttribute("oreMask",new T.BufferAttribute(new Uint8Array([0,192,255]),1,true));
  return new T.SkinnedMesh(geometry,new T.MeshStandardMaterial({map:new T.Texture(),emissive:0x331b07}));
}
const warning={warn:{duration:1},windup:.14,action:{release:2}};
const charge={wind:.86,charge:.96,hit:0,flash:0};

test("紫晶和孔雀石铜脉共用着色程序和底图，逐只控制晶脉，不改全身透明度和受击色",()=>{
  const left=sample(),right=new T.SkinnedMesh(left.geometry,left.material.clone());
  const map=left.material.map,emissive=left.material.emissive.clone();
  assert.ok(ore.dress(T,left,"near"));
  assert.ok(ore.dress(T,right,"near","copper"));
  const a=compile(left.material),b=compile(right.material);
  assert.equal(left.material.customProgramCacheKey(),right.material.customProgramCacheKey());
  assert.equal(a.vertexShader,b.vertexShader);
  assert.equal(a.fragmentShader,b.fragmentShader);
  assert.match(a.vertexShader,/#include <skinning_vertex>/);
  assert.match(a.fragmentShader,/#include <map_fragment>/);
  const samplers=source=>source.match(/\buniform\s+sampler\w*\s+\w+/g)||[];
  for(const stage of ["vertexShader","fragmentShader"])
    assert.deepEqual(samplers(a[stage]),samplers(T.ShaderLib.standard[stage]));
  assert.notEqual(a.uniforms.oreCharge,b.uniforms.oreCharge);
  assert.equal(a.uniforms.oreCopper.value,0);
  assert.equal(b.uniforms.oreCopper.value,1);
  assert.ok(ore.update(right,warning,1.86,charge)>0);
  assert.equal(a.uniforms.oreCharge.value,0);
  assert.ok(b.uniforms.oreCharge.value>0);
  for(const actor of [left,right]){
    const mat=actor.material;
    assert.equal(mat.map,map);
    assert.equal(mat.side,T.DoubleSide,"晶面背侧和前爪内侧应能看到几何");
    assert.equal(mat.transparent,false);
    assert.equal(mat.opacity,1);
    assert.equal(mat.depthWrite,true);
    assert.ok(mat.emissive.equals(emissive));
    assert.deepEqual(Object.values(mat).filter(v=>v?.isTexture),[map]);
  }
  assert.ok(ore.dress(T,right,"far","copper"));
  assert.equal(compile(right.material).uniforms.oreCharge,b.uniforms.oreCharge);
  assert.ok(ore.dress(T,right,"near","unknown"));
  assert.equal(b.uniforms.oreCopper.value,0);
});

test("只在预警尾段短时提亮，释放当帧、受击、倒地及中断均立即复位",()=>{
  const mesh=sample();
  ore.dress(T,mesh,"near");
  const {oreCharge}=compile(mesh.material).uniforms;
  function frame(m,t,s){
    const v=ore.update(mesh,m,t,s);
    assert.equal(v,oreCharge.value);
    assert.ok(v>=0&&v<=1);
    return v;
  }
  for(const duration of [.5,1,2]){
    const at=left=>frame({warn:{duration},windup:left,action:{release:2}},2-left,charge);
    assert.equal(at(duration*.5),0);
    assert.ok(at(duration*.14)>0);
  }
  for(const [label,m,t,s] of [
    ["没有预警",{warn:null}],["预警结束",{windup:0}],["释放当帧",{},2],["释放之后",{},2.01],
    ["已破防",{broken:.1}],["死亡",{dead:true}],["受击闪光",{flash:.1}],
    ["受击动作",{},1.86,{hit:.2}],["闪光叠加",{},1.86,{flash:.4}],
    ["破防姿势",{},1.86,{broken:.2}],["倒地姿势",{},1.86,{death:.1}],
    ["已解除蓄力",{},1.86,{charge:0}],["无效时钟",{},NaN]
  ]){
    assert.ok(frame(warning,1.86,charge)>.5,label);
    assert.equal(frame({...warning,...m},t??1.86,{...charge,...s}),0,label);
  }
});

test("切档缺少对应的归一化 U8 遮罩时安全回退，销毁材质后解除挂钩",()=>{
  const mesh=sample(),mat=mesh.material,mask=mesh.geometry.attributes.oreMask;
  const before=mat.onBeforeCompile,key=mat.customProgramCacheKey,map=mat.map;
  mat.side=T.BackSide;
  for(const invalid of [
    null,new T.BufferAttribute(new Uint8Array(3),1),new T.BufferAttribute(new Int8Array(3),1,true),
    new T.BufferAttribute(new Float32Array(3),1,true),new T.BufferAttribute(new Uint8Array(2),1,true),
    new T.BufferAttribute(new Uint8Array(6),2,true)
  ]){
    mesh.geometry.setAttribute("oreMask",mask);
    assert.ok(ore.dress(T,mesh,"near"));
    assert.ok(ore.update(mesh,warning,1.86,charge)>0);
    if(invalid)mesh.geometry.setAttribute("oreMask",invalid);
    else mesh.geometry.deleteAttribute("oreMask");
    assert.equal(ore.dress(T,mesh,"far"),false);
    assert.equal(ore.update(mesh,warning,1.86,charge),0);
    assert.equal(mat.onBeforeCompile,before);
    assert.equal(mat.customProgramCacheKey,key);
    assert.equal(mat.side,T.BackSide);
  }
  mesh.geometry.setAttribute("oreMask",mask);
  mat.map=null;
  assert.equal(ore.dress(T,mesh,"far"),false);
  mat.map=map;
  assert.ok(ore.dress(T,mesh,"near"));
  mat.dispose();
  assert.equal(ore.update(mesh,warning,1.86,charge),0);
  assert.equal(mat.onBeforeCompile,before);
  assert.equal(mat.customProgramCacheKey,key);
  assert.equal(mat.side,T.BackSide);
});

// Match independent anatomical probes to the existing +Z-forward bind pose.
// Sample the unmodified WebP through the packet UVs, before any shader tint.
function verifyPaint(mesh){
  const {position,uv,oreMask}=mesh.geometry.attributes;
  const {width,height,rgb}=mesh.material.map.image;
  assert.equal(oreMask.count,position.count);
  assert.equal(Object.prototype.toString.call(oreMask.array),"[object Uint8Array]");
  assert.ok(oreMask.normalized&&oreMask.itemSize===1&&uv.count===position.count);
  assert.equal(mesh.material.map.flipY,false);
  let face=0,fur=0,shoulder=0,chisel=0,core=0,violet=0;
  for(let i=0;i<position.count;i++){
    const x=Math.abs(position.getX(i)),y=position.getY(i),z=position.getZ(i),mask=oreMask.array[i];
    if(x<.25&&z>.77&&y>.36&&y<.79){face++;assert.equal(mask,0,"脸与眼周");}
    if(z<-.55&&y>.46){fur++;assert.equal(mask,0,"背后毛皮");}
    if(mask<=192)continue;
    core++;
    if(x>.24&&z>-.09&&y>.775)shoulder++;
    if(x>.29&&z>.52&&y<.55)chisel++;
    const u=Math.min(width-1,Math.floor(uv.getX(i)*width));
    const v=Math.min(height-1,Math.floor(uv.getY(i)*height));
    const j=3*(v*width+u);
    if(rgb[j]>rgb[j+1]+10&&rgb[j+2]>rgb[j+1]+16&&rgb[j+2]>.74*rgb[j])violet++;
  }
  assert.ok(face>50&&fur>50,"需要实际采到脸和毛皮");
  assert.ok(shoulder>20&&chisel>5,"肩晶与凿刃都应有主晶脉");
  assert.ok(violet/core>.8,"主晶脉应对应 UV 原图中的紫色矿石");
}

test("正式双档原图定位肩晶和凿刃，动作叠加、换档与两只交错出招均不串色",async()=>{
  const sharp=require("sharp"),requests=[];
  context.CoastPlatform={browser:{assets:{
    scriptURL:s=>s,base64:s=>Buffer.from(s,"base64"),
    async script(name,{field}){
      requests.push(name);
      const document={currentScript:{}};
      vm.runInNewContext(read(name),{document},{filename:name});
      return document.currentScript[field];
    },
    image:()=>({async decode(){
      const src=Buffer.from(this.src.split(",")[1],"base64");
      const {data,info}=await sharp(src).removeAlpha().raw().toBuffer({resolveWithObject:true});
      this.rgb=data;this.width=info.width;this.height=info.height;
    }})
  }}};
  const name="coast/wild-fauna.js";
  vm.runInContext(read(name),context,{filename:name});
  const W=context.WildFauna;
  const site={id:"wild-shaleclaw-1",kind:"shaleclaw",wild:true,size:1};
  assert.ok(await W.warm(site,true));
  const copper={...site,id:"wild-shaleclaw-2",ecotype:"copper"};
  const a=W.spawn(T,site),b=W.spawn(T,copper);
  assert.ok(a.isSkinnedMesh&&b.isSkinnedMesh);
  assert.notEqual(a.material,b.material);
  const u=compile(a.material).uniforms,v=compile(b.material).uniforms;
  const mob={x:0,z:0,dir:0,phase:0,step:0,anim:0,broken:0,flash:0};
  const warn={warn:{duration:.9},action:{release:2,duration:.9,active:.3,recovery:.7},windup:.14};
  function pair(t,pixels,left={},right={}){
    W.update(a,{...mob,site,...left},t,0,pixels);
    W.update(b,{...mob,site:copper,...right},t,0,pixels);
    assert.equal(a.geometry,b.geometry);
    assert.equal(a.material.map,b.material.map);
    for(const mesh of [a,b]){
      assert.equal(mesh.material.side,T.DoubleSide);
      assert.equal(mesh.material.transparent,false);
      assert.equal(mesh.material.forceSinglePass,true);
    }
    assert.equal(a.morphTargetInfluences[0],0);assert.equal(b.morphTargetInfluences[0],1);
    assert.equal(u.oreCopper.value,0);assert.equal(v.oreCopper.value,1);
  }
  pair(1.6,30);
  const far=a.geometry;
  verifyPaint(a);
  const pose=a.skeleton.bones.map(bone=>bone.quaternion.clone());
  pair(1.86,96,warn);
  assert.notEqual(a.geometry,far);
  verifyPaint(b);
  assert.ok(a.skeleton.bones.some((bone,i)=>bone.quaternion.angleTo(pose[i])>.1));
  assert.ok(u.oreCharge.value>0);assert.equal(v.oreCharge.value,0);
  pair(1.88,30,{...warn,reaction:{at:1.88,weight:1,side:1}},warn);
  assert.equal(a.geometry,far);
  assert.equal(u.oreCharge.value,0);assert.ok(v.oreCharge.value>0);
  assert.ok(a.material.emissive.r>0,"受击闪光独立保留");
  pair(2,96,warn,warn);
  assert.equal(u.oreCharge.value,0);assert.equal(v.oreCharge.value,0);
  assert.equal(requests.length,2,"两个区域共用同一对远近景包");
  for(const kind of ["tidebill","windram","lanternmoth"]){
    assert.ok(await W.warm(kind));
    // Other creatures may use either face mode. Loading ore must not change it.
    let control;
    context.WildOre=undefined;
    try{control=W.spawn(T,{kind});}finally{context.WildOre=ore;}
    const other=W.spawn(T,{kind});
    assert.equal(other.material.side,control.material.side,kind);
    assert.equal(compile(other.material).uniforms.oreCopper,undefined,kind);
    assert.equal(other.geometry.attributes.oreMask,undefined,kind);
  }
});
