"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const context={};
function load(file,after=""){
  const source=fs.readFileSync(path.join(__dirname,"..",file),"utf8");
  vm.compileFunction(source+"\n"+after,["window","document"],{filename:file})(context,{currentScript:{}});
}
load("vendor/three.file.min.js");
load("coast/ground-camera.js","window.createGroundCamera=createGroundCamera;");
load("coast/view.js","Object.assign(window,{makeFieldPitch,seesFieldLandmark,makeCoastSight,simplifyShipyardView});");
const T=context.RiftFileThree;
const port={active:true,plot:{campus:false},level:16.8},player={x:0,z:0};

test("南港露天修造甲板越过肩视临界角时保持海雾、天空和相同近景范围",()=>{
  const scene=new T.Scene(),view=context.createGroundCamera(T,scene);
  const pitch=context.makeFieldPitch();
  const eye=new T.Vector3(0,22.28,6.8);
  function sample(delta){
    pitch.adjust(delta);
    pitch.degrees(1,35,0,1,0);
    const deck=view.deckView(port,eye,player,pitch.approach);
    view.horizon(deck);
    assert.ok(scene.fog.near<scene.fog.far&&scene.fog.far<deck.far);
    assert.ok(deck.nearby(40,0,player)&&!deck.nearby(0,60,player));
    return [scene.fog.near,scene.fog.far,deck.far,deck.scatter];
  }
  const a=sample(-1.018);
  assert.ok(pitch.approach>0);
  const b=sample(.02);
  assert.equal(pitch.approach,0);
  assert.ok(a.every((v,i)=>Math.abs(v-b[i])<.1));
  assert.ok(b[0]>16&&b[1]>100&&b[2]<140);
  assert.equal(scene.children.length,1);
  assert.equal(scene.children[0].visible,true);
});

test("以最终视锥保留南港屋顶和边缘灯塔，同时剔除身后与雾外建筑",()=>{
  const scene=new T.Scene(),ground=context.createGroundCamera(T,scene);
  const camera=new T.PerspectiveCamera(63,1312/710,.045,850);
  const sphere=new T.Sphere(),clip=new T.Frustum(),matrix=new T.Matrix4();
  for(let step=0;step<24;step++){
    const yaw=step*Math.PI/12,c=Math.cos(yaw),s=Math.sin(yaw);
    camera.position.set(6.8*s,22.28,6.8*c);
    camera.lookAt(5.8*s,22.28-Math.tan(26.95*Math.PI/180),5.8*c);
    camera.far=ground.deckView(port,camera.position,player,0).far;
    camera.updateProjectionMatrix();camera.updateMatrixWorld();
    clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const visible=(x,z,r,h)=>context.seesFieldLandmark(clip,sphere,
      {position:new T.Vector3(c*x+s*z,1,c*z-s*x)},r,h);
    assert.ok(visible(-4,-77,4.3,6.6));
    assert.ok(visible(62,-79,2.7,13.2));
    assert.ok(!visible(0,40,4,7));
    assert.ok(!visible(0,-165,4,7));
  }
});

test("学院高桥保留扩展远景，离开高层、进入集市或切回地图恢复原场景雾",()=>{
  const scene=new T.Scene(),native=scene.fog=new T.Fog(0x668899,62,310);
  const view=context.createGroundCamera(T,scene),eye=new T.Vector3(0,22,6);
  view.horizon(view.deckView(port,eye,player,0));
  assert.notEqual(scene.fog,native);
  const academy={...port,plot:{campus:true},level:18};
  const bridge=view.deckView(academy,eye,player,0);
  view.horizon(bridge,{id:"plorant"});
  assert.ok(bridge.far>220&&scene.fog.far>210&&scene.fog.near>55);
  const landing={...port,level:0,inside:false};
  assert.ok(view.deckView(landing,eye,player,0));
  assert.equal(view.deckView(landing,eye,player,0,1),null);
  for(const hall of [false,{active:false},{...landing,inside:true},{...academy,level:-48}]){
    const deck=view.deckView(hall,eye,player,0);
    assert.equal(deck,null);
    view.horizon(deck);
    assert.equal(scene.fog,native);
    assert.equal(scene.children[0].visible,false);
  }
});

test("远处带顶点色的屋檐和风翼仅在多重采样时取三角面内的颜色",()=>{
  for(const samples of [0,4])for(const vertexColors of [false,true]){
    const view=context.makeCoastSight(T,{getParameter:()=>samples});
    const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial({vertexColors}));
    view.protect(mesh);
    const shader={...T.ShaderLib.lambert,uniforms:{}};
    mesh.material.onBeforeCompile(shader);
    for(const source of [shader.vertexShader,shader.fragmentShader]){
      assert.equal(source.includes("centroid varying vec3 vColor"),samples>1&&vertexColors);
    }
  }
});

test("船坞远眺保留屋顶和近排阁楼窗，下楼只恢复先前可见的远处小件",()=>{
  function house(z){
    const o=new T.Group();
    o.position.set(0,0,z);
    for(const key of ["Roof","Dormer","WindowBox","Ivy"]){
      const part=new T.Group();
      part.name="chartHouse_"+key;
      part.visible=key!=="Ivy";
      o.add(part);
    }
    return {o,house:true};
  }
  const homes=[house(42),house(81),house(113)];
  const visible=()=>homes.map(({o})=>o.children.map(p=>p.visible));
  const initial=visible(),restore=context.simplifyShipyardView(homes,player);
  assert.deepEqual(visible(),[
    [true,true,true,false],
    [true,true,false,false],
    [true,false,false,false]
  ]);
  restore();
  assert.deepEqual(visible(),initial);
});
