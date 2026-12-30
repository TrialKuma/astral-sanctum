"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const root=path.join(__dirname,"..");

// Use the shipped loader and both street index sets. Only the image decoder
// is stubbed, so the tests need neither a GPU nor a browser.
async function district(){
  const c=vm.createContext({
    Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
    ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
    createImageBitmap:async()=>({width:4,height:4,close(){}}),LusgateAssets:{}
  });
  c.self=c.window=c;
  function include(file){
    new vm.Script(fs.readFileSync(path.join(root,file+".js"),"utf8"),{filename:file}).runInContext(c);
  }
  for(const file of ["vendor/three.file.min","vendor/gltf.file","coast/lusgate/wind","coast/lusgate/drapes","coast/lusgate/mesh/levels"])include(file);
  const T=c.RiftFileThree,loader=new c.CoastGLTFLoader(),glbs={},meshes={},scene=new T.Group();
  for(const k of ["lu-awning","lu-pergola","ivy"]){
    include("coast/lusgate/mesh/"+k+".glb");
    const bytes=Uint8Array.from(Buffer.from(c.LusgateAssets[k],"base64"));
    const g=await loader.parseAsync(bytes.buffer,"");
    const mesh=g.scene.getObjectByProperty("isMesh",true);
    glbs[k]=g;
    const o=meshes[k]=k==="ivy"?new T.InstancedMesh(mesh.geometry,mesh.material,2):new T.Mesh(mesh.geometry,mesh.material);
    o.castShadow=true;
    scene.add(o);
  }
  const ivy=meshes.ivy,g=ivy.geometry,lod=new T.BufferGeometry();
  const [count,index,step,stream]=c.LusgateLevels.ivy[0];
  assert.equal(g.attributes.position.count,count);assert.equal(g.index.count,index);
  for(const [k,a]of Object.entries(g.attributes))lod.setAttribute(k,a);
  const raw=Uint8Array.from(Buffer.from(stream,"base64")),Type=step===2?Uint16Array:Uint32Array;
  lod.setIndex(new T.BufferAttribute(new Type(raw.buffer),1));
  const reused=new T.Mesh(lod,ivy.material);
  reused.castShadow=true;
  scene.add(reused);
  glbs["lu-return-ivy"]={scene:reused};
  return {c,T,glbs,meshes,scene,reused};
}

test("鞍具铺 97 号棚的墙端、布缝和前檐均遮住原漏光射线",async()=>{
  const {c,T,meshes}=await district(),mesh=meshes["lu-awning"];
  const {assets}=require("../coast/lusgate/trim.js"),meta=assets["lu-awning"];
  const glb=Buffer.from(c.LusgateAssets["lu-awning"],"base64");
  assert.equal(glb.length,meta.bytes);
  assert.equal(mesh.geometry.index.count,meta.faces*3);
  assert.equal(require("node:crypto").createHash("sha256").update(glb).digest("hex").slice(0,10),meta.sha);
  // The #play doorway camera, transformed into the awning's own frame.
  // Each ray originally reached the sunlit wall between the cloth and rib.
  const eye=new T.Vector3(-2.4167361026,-2.0912113725,1.8381545151);
  const rays=[
    [.4862232713,.6829443189,-.5451366688],
    [.5097241724,.6880872294,-.5164467376],
    [.5137343939,.6902300051,-.5095679666],
    [.5449772417,.7035512769,-.4560870606],
    [.5503288902,.7058196226,-.4460457072],
    [.5554666812,.7083380006,-.4355617557],
    [.5623184245,.7119328113,-.4206538501]
  ];
  for(const dir of rays){
    const ray=new T.Raycaster(eye,new T.Vector3(...dir).normalize());
    const [hit]=ray.intersectObject(mesh,false);
    assert.ok(hit?.uv && hit.point.y>.425 && hit.point.x>-.44 && hit.point.x<-.37,
      "Unsealed saddle-shop canopy along "+dir.join(", "));
  }
});

test("卢斯盖特棚布、马棚檐幔和两级门藤共用世界风，保留原索引、UV、街面着色与投影",async()=>{
  const {c,T,glbs,meshes,scene,reused}=await district(),time={value:1.5};
  const before=scene.children.map(o=>[o,o.geometry,o.geometry.index,o.material,o.material.map,
    Object.entries(o.geometry.attributes).map(([name,a])=>[name,a,a.version])]);
  const shade=meshes["lu-awning"].material,prior={value:.7};
  shade.customProgramCacheKey=()=>"DressedMeadowUV";
  shade.onBeforeCompile=function(shader){
    assert.equal(this,shade);shader.uniforms.streetSun=prior;
    shader.fragmentShader+="\n// fitted street";
  };
  let shadows=0;
  meshes.ivy.onBeforeShadow=()=>{shadows++};
  const api=c.LusgateDrapes;
  api.bind(T,glbs,time)(scene);
  const hooks=scene.children.map(o=>[o.material.onBeforeCompile,o.customDepthMaterial,o.onBeforeShadow]);
  api.bind(T,glbs,time)(scene);
  const keys=new Set();
  for(const [i,[o,g,index,mat,texture,attr]] of before.entries()){
    assert.equal(o.geometry,g);assert.equal(g.index,index);assert.equal(o.material,mat);
    assert.equal(mat.map,texture);assert.ok(g.attributes.uv);
    assert.equal(Object.keys(g.attributes).length,attr.length);
    for(const [name,a,v]of attr){assert.equal(g.attributes[name],a);assert.equal(a.version,v)}
    assert.equal(mat.onBeforeCompile,hooks[i][0]);assert.equal(o.customDepthMaterial,hooks[i][1]);
    assert.equal(o.onBeforeShadow,hooks[i][2]);
    const key=mat.customProgramCacheKey();keys.add(key);
    const standard={...T.ShaderLib.standard,uniforms:{}},depth={...T.ShaderLib.depth,uniforms:{}};
    mat.onBeforeCompile(standard);
    assert.equal(o.customDepthMaterial.depthPacking,T.RGBADepthPacking);
    o.customDepthMaterial.onBeforeCompile(depth);
    for(const pass of [standard,depth]){
      assert.equal(pass.uniforms.meadowTime,time);
      assert.equal(pass.vertexShader.split(c.LusgateWind.field).length,2);
      assert.match(pass.vertexShader,/frame=frame\*instanceMatrix/);
      assert.match(pass.vertexShader,/if\(nearWeight<=0\.\)return vec3\(0\.\);[\s\S]+hillWind\(world/);
    }
    if(o.material===shade){
      assert.match(key,/^DressedMeadowUV\//);
      assert.equal(standard.uniforms.streetSun,prior);
      assert.match(standard.fragmentShader,/fitted street/);
    }
    const v=standard.vertexShader;
    assert.ok(v.indexOf("vec3 drapeOffset=")>v.indexOf("#include <beginnormal_vertex>"));
    assert.ok(v.indexOf("vec3 drapeOffset=")<v.indexOf("#include <defaultnormal_vertex>"));
    assert.ok(v.indexOf("transformed+=drapeOffset;")>v.indexOf("#include <begin_vertex>"));
    assert.match(depth.vertexShader,/transformed\+=lusgateDrape\(position,unusedDrapeNormal,drapeEye\)/);
    const camera=new T.PerspectiveCamera();camera.position.set(-875,20,632);camera.updateMatrixWorld();
    o.onBeforeShadow(null,o,camera,new T.OrthographicCamera());
    assert.ok(camera.position.equals(depth.uniforms.drapeEye.value));
  }
  assert.equal(keys.size,3);
  assert.equal(shadows,1);
  assert.equal(reused.customDepthMaterial,meshes.ivy.customDepthMaterial);
  assert.equal(reused.geometry.attributes.position,meshes.ivy.geometry.attributes.position);
  assert.ok(reused.geometry.index.count<meshes.ivy.geometry.index.count);
});

test("软装限定在三件已定位的实件，不接管钟亭旗帜、树、草、人物与定制阴影",async()=>{
  const {c,T,glbs,meshes,scene}=await district(),time={value:3};
  const unrelated=["lu-belfry","belfry","grass","pine","lu-hostler","lu-stud"].map(k=>{
    const o=new T.Mesh();scene.add(o);o.castShadow=true;glbs[k]={scene:o};
    return [o,o.material.onBeforeCompile,o.material.customProgramCacheKey];
  });
  const original=meshes["lu-pergola"].customDepthMaterial=new T.MeshDepthMaterial();
  const api=c.LusgateDrapes,wind=c.LusgateWind;
  c.LusgateWind=null;
  assert.equal(api.bind(T,glbs,time),undefined);
  c.LusgateWind=wind;
  api.bind(T,glbs,time)(scene);
  for(const [o,fn,key]of unrelated){
    assert.equal(o.material.onBeforeCompile,fn);assert.equal(o.material.customProgramCacheKey,key);
    assert.equal(o.customDepthMaterial,undefined);
  }
  assert.equal(meshes["lu-pergola"].customDepthMaterial,original);
  let released=0;
  meshes.ivy.customDepthMaterial.addEventListener("dispose",()=>released++);
  meshes.ivy.material.dispose();
  assert.equal(released,1);
});

test("两侧店棚、斜架花藤与马棚只沿同一世界风轴摆动，厚边不倒吹，投影使用同一段形变",async()=>{
  const {c,T,glbs,meshes,scene,reused}=await district();
  c.LusgateDrapes.bind(T,glbs,{value:1})(scene);
  for(const o of [...Object.values(meshes),reused]){
    const color={...T.ShaderLib.standard,uniforms:{}},shadow={...T.ShaderLib.depth,uniforms:{}};
    o.material.onBeforeCompile(color);o.customDepthMaterial.onBeforeCompile(shadow);
    const body=s=>s.vertexShader.match(/vec3 lusgateDrape\([\s\S]*?\n  \}/)[0];
    const code=body(color);
    assert.equal(code,body(shadow));
    assert.match(code,/hillWind\(world\+lag\*luWindAxis\)\.x/);
    assert.match(code,/inverse\(mat3\(frame\)\)/);
    assert.match(code,/downwind=local\*vec3\(luWindAxis\.x,0\.,luWindAxis\.y\)/);
    assert.match(code,/return downwind\*travel\+up\*lift/);
    if(o===meshes.ivy||o===reused)assert.match(code,/swing=min\(swing,\(p.z-\.012\)/);
    else assert.match(code,/travel=max\(0\.,travel-ply\*rise\)/);
    if(o===meshes["lu-awning"])assert.match(code,/return \(up\+downwind\*drag\)\*lift/);
  }
  // The full basis matters on the two opposite shop fronts and the inclined
  // vine rack. A transposed rotation alone displaces these scans sideways.
  for(const columns of [
    [-.105601,0,-.595509, 0,.827855,0, 1.008506,-.192045,-.178836],
    [.334038,0,.697564, 0,.67253,0, -.9654,-.16677,.462295],
    [1.768527,0,.072189, .070729,6.67,-1.732757, -.114198,0,2.79767]
  ]){
    const frame=new T.Matrix3().fromArray(columns),local=frame.clone().invert();
    for(const angle of [-.49,1.72,3.12]){
      const x=Math.cos(angle),z=Math.sin(angle);
      const axis=new T.Vector3(x,0,z).applyMatrix3(local),up=new T.Vector3(0,1,0).applyMatrix3(local);
      for(const [travel,lift]of [[.001,-.0002],[.039,.004],[.004,.053]]){
        const v=axis.clone().multiplyScalar(travel).addScaledVector(up,lift).applyMatrix3(frame);
        assert.ok(Math.abs(v.x*z-v.z*x)<1e-9);
        assert.ok(Math.abs(v.x*x+v.z*z-travel)<1e-9);
        assert.ok(Math.abs(v.y-lift)<1e-9);
      }
    }
  }
});

test("新阵风的绑定同时到达街面和深度通道，旧版无绑定函数也能装配",async()=>{
  const {c,T,glbs,meshes,scene}=await district(),time={value:3};
  const wind=c.LusgateWind,calls=[],axis={value:new T.Vector2(1,0)};
  c.LusgateWind={field:wind.field,bind(shader,clock){
    assert.equal(clock,time);
    assert.equal(shader.uniforms.meadowTime,time);
    calls.push(shader);
    shader.uniforms.testWind=axis;
  }};
  c.LusgateDrapes.bind(T,glbs,time)(scene);
  for(const o of Object.values(meshes)){
    const color={...T.ShaderLib.standard,uniforms:{}},shadow={...T.ShaderLib.depth,uniforms:{}};
    o.material.onBeforeCompile(color);o.customDepthMaterial.onBeforeCompile(shadow);
    assert.equal(color.uniforms.testWind,axis);assert.equal(shadow.uniforms.testWind,axis);
  }
  assert.equal(calls.length,6);
  delete c.LusgateWind.bind;
  for(const material of [meshes.ivy.material,meshes.ivy.customDepthMaterial]){
    const pass={...(material.isMeshDepthMaterial?T.ShaderLib.depth:T.ShaderLib.standard),uniforms:{}};
    material.onBeforeCompile(pass);
    assert.equal(pass.uniforms.meadowTime,time);
    assert.match(pass.vertexShader,/lusgateDrape/);
  }
  assert.equal(calls.length,6);
});

test("棚幔和花藤共用阵风时钟，上一阵渐息后才能改变方向",async()=>{
  const {c,T,glbs,meshes,scene,reused}=await district(),time={value:0};
  const wind=c.LusgateWind;
  c.LusgateDrapes.bind(T,glbs,time)(scene);
  const passes=[];
  for(const o of [...Object.values(meshes),reused]){
    for(const m of [o.material,o.customDepthMaterial]){
      const shader={...(m.isMeshDepthMaterial?T.ShaderLib.depth:T.ShaderLib.standard),uniforms:{}};
      m.onBeforeCompile(shader);
      assert.equal(shader.uniforms.meadowTime,time);
      passes.push(shader.uniforms.luFront);
    }
  }
  if(!wind.bind)return;
  assert.ok(passes[0]&&passes.every(v=>v===passes[0]));
  let last,turns=0,active=0;
  // Cover late fronts as well. A delayed start once carried the previous
  // gust through the change of bearing just after 510 seconds.
  for(let frame=0;frame<540*60;frame++){
    time.value=frame/60;
    const [x,z,gain]=passes[0].value;
    const air=wind.air(-852,715,time.value);
    assert.ok(Math.hypot(air.x-x,air.z-z)<1e-6);
    if(last&&(x!==last.x||z!==last.z)){
      assert.equal(last.gain,0);assert.equal(gain,0);
      turns++;
    }
    if(gain>0)active++;
    last={x,z,gain};
  }
  assert.ok(turns>=2&&active>0);
});
