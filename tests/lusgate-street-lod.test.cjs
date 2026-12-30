"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");

// Use the shipped GLB loader so vertex order, index format and UVs are genuine.
async function scanFile(name){
  const c=vm.createContext({
    Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
    ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
    createImageBitmap:async()=>({width:4,height:4,close(){}}),LusgateAssets:{}
  });
  c.self=c.window=c;
  for(const file of ["vendor/three.file.min","vendor/gltf.file","coast/lusgate/street-lod",
    "coast/lusgate/mesh/street-indices","coast/lusgate/mesh/"+name+".glb"]){
    vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file+".js"),"utf8"),c);
  }
  const bytes=Uint8Array.from(Buffer.from(c.LusgateAssets[name],"base64"));
  const scan=await new c.CoastGLTFLoader().parseAsync(bytes.buffer,"");
  return {c,T:c.RiftFileThree,scan,mesh:scan.scene.getObjectByProperty("isMesh",true)};
}

test("马场围栏逐件选级，保留原 UV、镜外投影和玩家身边的原件",async()=>{
  const {c,T,mesh}=await scanFile("lu-fence");
  const scene=new T.Group(),sun=new T.DirectionalLight(),eye=new T.PerspectiveCamera(56,1.6,.1,140);
  new T.Scene().add(new T.Group().add(scene),sun,sun.target);
  scene.position.set(-876,18,632);
  sun.castShadow=true;
  sun.target.position.copy(scene.position);
  sun.position.copy(scene.position).add(new T.Vector3(-78,83,21));
  Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:1,far:750});
  sun.shadow.camera.updateProjectionMatrix();
  const source=new T.InstancedMesh(mesh.geometry,mesh.material,4);
  source.castShadow=source.receiveShadow=true;
  const positions=[-4,-70,6,90];
  positions.forEach((z,i)=>source.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z)));
  scene.add(source);
  const update=c.LusgateStreetLOD.create(T,scene,[{kind:"lu-fence",reach:21,draw:[source]}],false,s=>Buffer.from(s,"base64"));
  function frame(cameraZ,playerZ){
    eye.position.copy(scene.position);eye.position.z+=cameraZ;eye.updateMatrixWorld(true);
    update(eye,{x:0,y:0,z:playerZ},false);
    const visible=new Map(),mat=new T.Matrix4();
    for(const o of scene.children)if(o.visible){
      assert.equal(o.material,mesh.material);
      assert.equal(o.geometry.attributes.uv,mesh.geometry.attributes.uv);
      assert.equal(o.geometry.attributes.position,mesh.geometry.attributes.position);
      assert.equal(o.receiveShadow,true);
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,mat);
        assert.ok(!visible.has(mat.elements[14]));
        visible.set(mat.elements[14],o);
      }
    }
    return visible;
  }
  const first=frame(0,0);
  assert.equal(first.size,3);
  assert.equal(first.get(-4).geometry,mesh.geometry);
  assert.equal(first.get(6).castShadow,true);
  assert.ok(first.get(-70).geometry.index.count<mesh.geometry.index.count);
  const versions=scene.children.map(o=>o.instanceMatrix.version);
  frame(0,0);
  assert.deepEqual(scene.children.map(o=>o.instanceMatrix.version),versions);
  assert.equal(frame(-65,0).get(-70).geometry,mesh.geometry);
  assert.equal(frame(0,-69).get(-70).geometry,mesh.geometry);
  source.visible=false;
  assert.equal(frame(0,0).size,0);
});

test("路过 11 号住宅不剖开地面，进出时只更新地板遮罩，不切换草坡和铺路程序",async()=>{
  const {c,T,scan}=await scanFile("lu-inner-town");
  c.SunWalk=require("../coast/lusgate/walk.js");
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../coast/lusgate/interiors.js"),"utf8"),c);
  const glbs={"lu-inner-town":scan},materials={};
  // Only the shader state of the exterior is needed. The deck and ceiling
  // used for the mask come from the real shell, loaded after the street.
  for(const key of ["hill","plinth","town","terrace"]){
    const material=materials[key]=new T.MeshStandardMaterial();
    material.customProgramCacheKey=()=>key;
    glbs[key]={scene:{traverse:visit=>visit({isMesh:true,material}),getObjectByProperty:()=>({material})}};
  }
  const floor=c.bindLusgateFloor(T,glbs);
  const keys=["hill","plinth"];
  const state=()=>keys.map(key=>[materials[key].version,materials[key].customProgramCacheKey()]);
  const initial=state();
  assert.deepEqual(initial.map(v=>v[1]),["hill/room-floor","plinth/room-floor"]);
  assert.equal(floor.roomMap.value,null);
  for(const key of keys){
    const shader={...T.ShaderLib.standard,uniforms:{}};
    materials[key].onBeforeCompile(shader);
    assert.equal(shader.uniforms.roomFrame,floor.roomFrame);
    assert.equal(shader.uniforms.roomMap,floor.roomMap);
    assert.match(shader.vertexShader,/roomFrame\*\(modelMatrix\*groundPoint\)/);
    assert.match(shader.fragmentShader,/texture2D\(roomMap,roomPoint\.xz\)/);
  }
  const outside=()=>assert.deepEqual(Array.from(new T.Vector3(5,8,2).applyMatrix4(floor.roomFrame.value).toArray()),[2,2,2]);
  outside();
  const rooms=c.createLusgateRooms(T,new T.Group(),{x:0,z:0,base:0},glbs,{town:[],terrace:[]},floor);
  const home={...c.SunWalk.terrain.houses.get(11),pieces:[]};
  const lights=[new T.PointLight(),new T.PointLight()];
  rooms.sync({p:home.doors[0],door:{home}},1,lights,{});
  assert.equal(floor.roomMap.value,null);
  outside();
  rooms.sync({p:home.doors[0],home},1.1,lights,{});
  assert.ok(floor.roomMap.value.isDataTexture);
  assert.ok(floor.roomFrame.value.determinant()!==0);
  assert.deepEqual(state(),initial);
  rooms.sync({p:{x:0,y:0,z:10}},2,lights,{});
  outside();
  assert.deepEqual(state(),initial);
});

test("普通住宅首访只分帧预备附近原图，不阻塞入城或重复上传共享图",()=>{
  const c=vm.createContext({SunWalk:require("../coast/lusgate/walk.js")});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../coast/lusgate/interiors.js"),"utf8"),c);
  const tasks=[],uploaded=[],glbs={};
  const renderer={initTexture:t=>uploaded.push(t.name)},platform={idle:f=>tasks.push(f)};
  const prepare=c.warmLusgateRoomMaps(glbs,renderer,platform);
  prepare({x:500,z:500});
  assert.equal(tasks.length,0);
  const shared={name:"shared",image:{width:768}};
  for(const name of ["lu-bed","lu-dresser","lu-inner-town"]){
    const material={map:{name,image:{width:2048}},normalMap:shared,roughnessMap:{image:{width:100}}};
    glbs[name]={scene:{traverse:f=>f({isMesh:true,material})}};
  }
  const camp={x:28.7256,z:113};
  for(let i=0;i<4;i++){
    prepare(camp);prepare(camp);
    assert.equal(tasks.length,1);
    assert.equal(uploaded.length,i);
    tasks.shift()();
  }
  prepare(camp);
  assert.equal(tasks.length,0);
  assert.deepEqual(uploaded,["lu-inner-town","shared","lu-bed","lu-dresser"]);
  assert.equal(c.warmLusgateRoomMaps(glbs,renderer,{}),undefined);
});
