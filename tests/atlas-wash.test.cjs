"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const src=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const window={};
vm.compileFunction(src("vendor/three.file.min.js"),["window"])(window);
const T=window.RiftFileThree;
const {Coast,GrandeWorld}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const wash=vm.runInNewContext(src("coast/atlas-wash.js")+"\nCoastAtlasWash");

test("极窄地图按距离划分信标触区，拖动、缩放和退出会恢复按钮",()=>{
  function pin(x,y){
    const values=new Map(),classes=new Set(["lit"]);
    const beacon={
      classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},
      style:{getPropertyValue:k=>values.get(k),setProperty:(k,v)=>values.set(k,v),removeProperty:k=>values.delete(k)}
    };
    return {x,y,beacon,values,classes};
  }
  function covers(p,x,y){
    const cell=p.values.get("--pin-cell");
    const shape=Array.from(cell.matchAll(/([\d.]+)px ([\d.]+)px/g),m=>[p.x+Number(m[1])-21,p.y+Number(m[2])-21]);
    assert.ok(shape.length>2);
    return shape.every(([ax,ay],j)=>{
      const [bx,by]=shape[(j+1)%shape.length];
      return (bx-ax)*(y-ay)-(by-ay)*(x-ax)>=-.001;
    });
  }
  function restored(p){
    assert.deepEqual(Array.from(p.classes),["lit"]);
    assert.equal(p.values.size,0);
  }
  const a=pin(80,126),b=pin(91,138),c=pin(107,114),d=pin(16,250),cluster=[a,b,c];
  const points=[{x:75,y:108},...cluster,d];
  wash.fitPins(points);
  restored(d);
  for(const p of cluster){
    assert.ok(p.classes.has("adjacent"));
    assert.deepEqual(cluster.filter(q=>covers(q,p.x,p.y)),[p]);
  }
  assert.ok(+a.values.get("--pin-room")<1);
  for(let x=79;x<105;x++)for(let y=116;y<140;y++){
    const near=cluster.map(p=>({p,d:Math.hypot(x-p.x,y-p.y)})).sort((a,b)=>a.d-b.d);
    if(near[1].d-near[0].d>.05)assert.deepEqual(cluster.filter(p=>covers(p,x,y)),[near[0].p]);
  }
  const old=a.values.get("--pin-cell");
  for(const p of cluster){p.x+=4;p.y-=7;}
  wash.fitPins(points);
  assert.equal(a.values.get("--pin-cell"),old);
  b.x+=50;
  wash.fitPins([a,b]);
  for(const p of cluster)restored(p);
  b.x-=50;
  wash.fitPins(cluster);
  wash.fitPins(null);
  for(const p of cluster)restored(p);
});

function fixture(detail){
  const scene=new T.Scene(),models=new Map(),jobs=[],frames=[];
  const previous=new T.WebGLRenderTarget(4,4),saved=new T.Color(0x386e9c);
  let background=saved.clone(),opacity=.72,target=previous,repaint=0,disposed=0;
  const renderer={
    domElement:new T.EventDispatcher(),
    getRenderTarget:()=>target,setRenderTarget:next=>{target=next;},
    getClearColor:out=>out.copy(background),getClearAlpha:()=>opacity,
    setClearColor:(colour,alpha)=>{background.set(colour);opacity=alpha;},
    render(plates){
      assert.equal(opacity,0);
      assert.equal(background.getHex(),0);
      assert.notEqual(target,previous);
      assert.equal(target.texture.generateMipmaps,true);
      assert.equal(target.depthBuffer,false);
      frames.push({plates:plates.children,target});
    }
  };
  const mesh=(name,root=scene)=>{
    const o=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial());
    o.name=name;
    o.geometry.addEventListener("dispose",()=>disposed++);
    root.add(o);
    return o;
  };
  const port=mesh("port");
  port.geometry.setAttribute("poolBank",new T.BufferAttribute(new Uint8Array(3),1));
  const hinterland=mesh("草地 / foothills");
  const lane=mesh(Coast.bridges.find(b=>b.pass).name);
  const street=mesh("工会近景");
  street.geometry.setAttribute("apronWeight",new T.BufferAttribute(new Uint8Array(3),1));
  mesh("行人");
  for(const id of ["plorant","lusgate","north-ebisdo"]){
    const r=Coast.byId.get(id),group=new T.Group();
    group.position.set(r.x,0,r.z);group.visible=false;
    const relief=mesh(id,group);relief.material.map=new T.Texture();
    if(id==="lusgate"){
      relief.rotation.x=-Math.PI/2;relief.position.z=-26;
    }else relief.geometry.setAttribute("color",new T.BufferAttribute(new Float32Array(9).fill(1),3));
    models.set(id,group);scene.add(group);
  }
  const visible=wash.create({T,scene,renderer,chart:Coast,models,detail,background:saved,
    idle:f=>jobs.push(f),redraw:()=>repaint++});
  const layer=scene.children.at(-1);
  function flush(){
    assert.equal(jobs.length,1);
    jobs.shift()();
    assert.equal(target,previous);
    assert.ok(saved.equals(background));
    assert.equal(opacity,.72);
    assert.equal(disposed,0);
    assert.equal(repaint,frames.length);
  }
  return {frames,visible,layer,scene,jobs,flush,models,renderer,mesh,port,lane,hinterland};
}

test("展开地图在空闲时合并实测地形、缩景和驿路，拖动缩放及重开共用一份岸线",()=>{
  for(const detail of ["light","full"]){
    const {frames,visible,layer,jobs,flush,models,port,lane,hinterland}=fixture(detail);
    assert.equal(layer.visible,false);
    assert.equal(jobs.length,0);
    visible(true);visible(false);flush();
    assert.equal(frames.length,0,"关闭后不为后台地图占用显卡");
    visible(true);visible(true);flush();
    assert.ok(layer.visible);
    const {target,plates}=frames[0];
    assert.equal(plates.length,6);
    assert.ok(plates.some(p=>p.geometry===port.geometry));
    assert.ok(plates.some(p=>p.geometry===hinterland.geometry&&p.material.uniforms.pigment.value.z===1));
    assert.ok(plates.some(p=>p.geometry===hinterland.geometry&&p.material.uniforms.lane.value));
    assert.ok(plates.some(p=>p.geometry===lane.geometry&&p.material.uniforms.lane.value));
    const road=Coast.bridges.find(b=>b.to==="plorant"&&b.banks);
    const inlet=Coast.approach(Coast.byId.get(road.to),road.b).slice(-2);
    const projected=Array.from(inlet,([x,z])=>[x,z-Coast.floor(x,z)*261/390]).flat();
    assert.deepEqual(Array.from(layer.material.uniforms.landing.value.toArray()),projected);
    assert.equal(layer.material.uniforms.radius.value,road.width/2);
    for(const [,model] of models){
      const source=model.children[0],p=plates.find(m=>m.geometry===source.geometry);
      assert.equal(p.material.uniforms.relief.value,source.material.map);
      assert.ok(p.matrix.equals(source.matrixWorld));
      assert.equal(model.visible,false);
    }
    assert.equal(layer.material.uniforms.shore.value,target.texture);
    assert.ok(Math.abs(layer.material.uniforms.horizon.value.r-0x38/255)<.001);
    assert.ok(target.width*target.height<(detail==="light"?650000:1500000));
    assert.ok(layer.renderOrder>12&&layer.material.transparent);
    assert.equal(layer.material.depthWrite,false);
    for(let i=0;i<180;i++)visible(true);
    visible(false);assert.equal(layer.visible,false);
    visible(true);assert.equal(layer.visible,true);
    assert.equal(jobs.length,0);
    assert.equal(frames.length,1);
  }
});

test("延迟加载的工会与洲岛在同一次绘制中并入岸色，恢复绘图上下文可重建",()=>{
  const {frames,visible,scene,renderer,flush,mesh,jobs}=fixture("light");
  visible(true);flush();
  const guild=mesh("内陆商道");guild.userData.guildOverview=true;
  const bank=mesh("北海岬 / foothills");
  scene.dispatchEvent({type:"atlas-terrain"});
  scene.dispatchEvent({type:"atlas-terrain"});
  flush();
  assert.equal(frames.length,2);
  for(const o of [guild,bank])assert.ok(frames[1].plates.some(p=>p.geometry===o.geometry));
  assert.equal(frames[0].target,frames[1].target);
  visible(false);
  renderer.domElement.dispatchEvent({type:"webglcontextrestored"});
  assert.equal(jobs.length,0);
  visible(true);flush();
  assert.equal(frames.length,3);
});

test("北岸与博洛伦按实际投影范围共享色道，原生小径保留独立路面标记",()=>{
  const {mesh,frames,visible,models,flush,layer}=fixture("full");
  const way=mesh("南埃比斯度 / paths");
  visible(true);flush();
  const brush=o=>frames[0].plates.find(p=>p.geometry===o.geometry).material;
  const ink=o=>brush(o).uniforms;
  const pigment=id=>ink(models.get(id).children[0]).pigment.value;
  const port=Coast.byId.get("north-ebisdo"),college=Coast.byId.get("plorant");
  const limit=layer.material.uniforms.equator.value;
  assert.ok(port.z+port.rz<limit-64);
  assert.ok(college.z-college.rz>limit+64);
  assert.ok(pigment(port.id).equals(pigment(college.id)));
  assert.ok(!pigment(port.id).equals(pigment("lusgate")));
  for(const id of [port.id,college.id,"lusgate"]){
    const model=models.get(id).children[0];
    assert.equal(brush(model).vertexColors,!!model.geometry.attributes.color);
  }
  const [x,z]=Coast.bridges.find(b=>b.to===port.id).b;
  const gate=layer.material.uniforms.northGate.value;
  assert.equal(gate.x,x);
  assert.equal(gate.y,z-Coast.floor(x,z)*261/390);
  const path=ink(way);
  assert.equal(path.pigment.value.x,1);
  assert.equal(path.pigment.value.y,1);
  assert.equal(path.lane.value,false,"原生小径无需桥面 UV 数据");
});

test("角色已到达时，地区和世界地图仍共用岸形，地图关闭后恢复原街景",async()=>{
  const scene=new T.Scene(),sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
  scene.background=new T.Color(0x275762);
  const relief=new T.Group(),id="plorant",p=Coast.byId.get(id);
  const r={...GrandeWorld.get(id),mount:({scene})=>{
    scene.background=new T.Color(0x9067ba);
    return {update(){}};
  }};
  const source=src("coast/world-view.js")+"\nstreamWorld";
  let creations=0;
  const stream=vm.runInNewContext(source,{Coast,CoastDelivery:{catalog:{}},
    GrandeWorld:{regions:new Map([[id,r]]),at:()=>r},
    GrandeAtlasLOD:{create:async()=>relief},
    CoastAtlasWash:{create(){creations++;return ()=>{};}}
  });
  const api=stream({T,scene,sun,hemi,renderer:{isWebGLRenderer:true},
    library:{arrival:r},redraw(){},platform:{time:()=>1}});
  const frame={p,atlas:false,s:{localZone:id,localAtlas:true}};
  const city=scene.getObjectByName("land-"+id);
  api.update(frame);assert.equal(creations,0);assert.ok(city.visible);
  frame.atlas=true;api.update(frame);
  await new Promise(resolve=>setImmediate(resolve));
  for(const zone of [id,"guild","north-ebisdo",id]){
    frame.s.localZone=zone;
    for(const local of [true,false]){
      frame.s.localAtlas=local;api.update(frame);
      assert.equal(creations,1);
      assert.ok(relief.visible&&!city.visible);
      assert.equal(scene.background.getHex(),0x275762);
    }
  }
  frame.atlas=false;api.update(frame);
  assert.ok(city.visible&&!relief.visible);
});
