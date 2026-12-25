"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const host={};
vm.compileFunction(source("vendor/three.file.min.js"),["window"])(host);
const T=host.RiftFileThree,create=vm.runInNewContext(source("coast/view.js")+"\nmakeCoastSight");

function sight(samples=4){
  return create(T,{SAMPLES:32937,getParameter(id){assert.equal(id,this.SAMPLES);return samples;}});
}
function shader(kind="standard"){
  const {vertexShader,fragmentShader}=T.ShaderLib[kind];
  return {vertexShader,fragmentShader,uniforms:{}};
}

test("晒网架、木架及共用材质的相邻实例保留原有实色、深度、投影和绘色",()=>{
  const view=sight(),paint=new T.MeshStandardMaterial({map:new T.Texture()});
  const ink=new T.MeshBasicMaterial({transparent:true,opacity:.83,depthWrite:false});
  const geo=new T.BoxGeometry(),rack=new T.Mesh(geo,[paint,ink]),winch=new T.InstancedMesh(geo,paint,3);
  rack.castShadow=winch.castShadow=true;
  paint.onBeforeCompile=s=>{s.uniforms.tint={value:3};};
  paint.customProgramCacheKey=()=>"quay";
  view.protect(rack);view.protect(winch);
  const [coat,text]=rack.material;
  assert.equal(winch.material,coat);
  assert.notEqual(coat,paint);
  assert.notEqual(coat.customProgramCacheKey(),paint.customProgramCacheKey());
  assert.equal(coat.map,paint.map);
  assert.equal(paint.alphaToCoverage,false);
  assert.equal(coat.alphaToCoverage,true);
  assert.equal(coat.transparent,false);
  assert.equal(coat.opacity,1);
  assert.equal(coat.depthWrite,true);
  assert.equal(text.opacity,.83);
  assert.equal(text.depthWrite,false);
  assert.equal(text.alphaToCoverage,false);
  assert.ok(rack.castShadow&&winch.castShadow);
  const scan=shader(),sign=shader("basic");
  coat.onBeforeCompile(scan);text.onBeforeCompile(sign);
  assert.equal(scan.uniforms.tint.value,3);
  assert.equal(scan.uniforms.coastPlayer,sign.uniforms.coastPlayer);
  for(const s of [scan,sign]){
    assert.match(s.vertexShader,/coastEye=mvPosition/);
    assert.match(s.fragmentShader,/coastCover\(coastPlayer,true\)/);
    assert.match(s.fragmentShader,/ALPHA_TO_COVERAGE/);
    assert.match(s.fragmentShader,/discard/);
  }
});

test("无多重采样、低采样及镂空贴图沿用深度写入，不切换透明材质",()=>{
  for(const samples of [0,2,4,8])for(const alphaTest of [0,.45]){
    const mat=sight(samples).prepare(new T.MeshStandardMaterial({alphaTest}));
    assert.equal(mat.alphaToCoverage,samples>=4&&!alphaTest);
    assert.equal(mat.alphaTest,alphaTest);
    assert.ok(mat.depthWrite&&!mat.transparent&&mat.opacity===1);
  }
});

test("不同俯仰、横竖屏和角色切换时，遮挡范围始终跟随当前动作的头顶和靴子",()=>{
  const view=sight(),s=shader();
  view.shade(s);
  assert.equal(s.uniforms.coastEnemy,undefined);
  const centre=s.uniforms.coastPlayer.value,span=s.uniforms.coastProfile.value;
  const actor=new T.Group(),head=new T.Bone(),camera=new T.PerspectiveCamera();
  actor.position.set(-136.4,2.3,351.98);actor.rotation.y=.53;
  const p=actor.position;
  for(const name of ["head","H_Head",null]){
    const model=actor.clone();
    if(name){head.name=name;model.add(head);}
    for(const [yaw,pitch,aspect] of [[.26,.45,16/9],[Math.PI/2,.29,9/16],[-1.43,.94,2.1]]){
      camera.aspect=aspect;camera.fov=23;camera.updateProjectionMatrix();
      camera.position.set(p.x+19*Math.sin(yaw),p.y+19*Math.tan(pitch),p.z+19*Math.cos(yaw));
      camera.lookAt(p.x-1.2,p.y+1.05,p.z-.6);camera.updateMatrixWorld();
      for(const pose of [[0,2.1,0],[.33,1.6,.47],[-.15,.6,.77]]){
        head.position.set(...pose);
        view.update(camera,model);
        const foot=p.clone(),crown=name?head.getWorldPosition(new T.Vector3()):p.clone();
        foot.y+=.21;crown.y=name?Math.max(p.y+.91,crown.y+.09):p.y+2.27;
        const project=(x,y)=>new T.Vector3(centre.x+x,centre.y+y,centre.z).applyMatrix4(camera.projectionMatrix);
        function matches(a,b){
          b.project(camera);
          assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<1e-8,name+" "+pose);
        }
        matches(project(span.x,span.y),foot);
        matches(project(span.x+span.z,span.y+span.w),crown);
      }
    }
  }
});

test("地图、近眼视角、反向镜头和脱战不会留下遮挡缺口",()=>{
  const view=sight(),camera=new T.PerspectiveCamera(),actor=new T.Group(),s=shader();
  view.shade(s,{target:true});
  const player=s.uniforms.coastPlayer.value,enemy=s.uniforms.coastEnemy.value;
  const threat={x:2,z:3,site:{size:1.45}};
  const closed=()=>assert.ok(!player.w&&!enemy.w);
  closed();
  camera.position.z=20;camera.updateMatrixWorld();
  view.update(camera,actor,threat,0);
  assert.ok(player.w&&enemy.w);
  view.update(camera,actor);
  assert.ok(player.w&&!enemy.w);
  view.update(camera,null,threat,0);closed();
  for(const z of [3,0,-20]){
    camera.position.z=z;camera.updateMatrixWorld();
    view.update(camera,actor,threat,0);closed();
  }
});
