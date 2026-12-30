"use strict";

const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const source=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const ids=["mill","sails","kiln","crane","minecart","logpile","crystal"];

test("港口工坊的各部件共享 UV 图集，风轮以独立网格绕原轴转动",()=>{
  const window={};
  vm.compileFunction(source("coast/assets/harbor-works.glb.js"),["window"])(window);
  const packet=Buffer.from(window.HarborWorksGLB,"base64");
  assert.equal(packet.readUInt32LE(8),packet.length);
  const doc=JSON.parse(packet.subarray(20,20+packet.readUInt32LE(12)));
  assert.equal(doc.images.length,1);
  assert.equal(doc.images[0].mimeType,"image/webp");
  const bounds={};
  for(const id of ids){
    const node=doc.nodes.find(n=>n.name==="Bay_"+id);
    const [part]=doc.meshes[node.mesh].primitives;
    const attr=k=>doc.accessors[part.attributes[k]];
    bounds[id]=attr("POSITION");
    assert.equal(part.material,0);
    for(const name of ["TEXCOORD_0","NORMAL","_FINISH"])assert.equal(attr(name).count,bounds[id].count);
  }
  assert.ok(1.78+bounds.sails.min[2]<bounds.mill.max[2],"轮轴应深入轴座");
  assert.ok(4.69+bounds.sails.min[1]>0,"风叶转动时不应入地");
  assert.ok(bounds.minecart.min[1]>=-.07&&bounds.minecart.max[1]<=1.83,"矿车沿用原高度");
  assert.ok(bounds.minecart.max[0]<=1.12&&Math.abs(bounds.minecart.max[2]-1.925)<.001,"矿车轨道应保持原朝向与长度");
});

test("加载时保留原模型，切换地图时恢复并继续同步风轮",async()=>{
  const w={};vm.compileFunction(source("vendor/three.file.min.js"),["window"])(w);
  const T=w.RiftFileThree,scene=new T.Group(),root=new T.Group(),driver=new T.Group();
  driver.name="mill_Sails";driver.position.set(0,4.69,1.78);root.add(driver);
  for(const id of ids){
    const geo=new T.BoxGeometry();
    geo.setAttribute("_finish",new T.BufferAttribute(new Uint8Array(4*geo.attributes.position.count),4,true));
    const m=new T.Mesh(geo,new T.MeshStandardMaterial({map:new T.Texture()}));
    m.name="Bay_"+id;scene.add(m);
  }
  let requests=0,redraws=0;
  const ctx=vm.createContext({
    Coast:{floor:(x,z)=>.037*x+.09*z},
    grandeAsset:async()=>{requests++;return "";},
    CoastGLTFLoader:class{async parseAsync(){return {scene};}}
  });
  vm.runInContext(source("coast/harbor-works.js"),ctx);
  const library={instances:(_,list)=>new T.Group().add(new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),list.length))};
  const api=ctx.createHarborWorks(T,library,{protect(){}},()=>redraws++,{assets:{base64:()=>new Uint8Array()}});
  api.show(root,"mill",0);
  assert.equal(requests,0);
  api.show(root,"mill",120);
  assert.ok(driver.visible);
  const ore=api.ore([{}]).children[0],pose=ore.instanceMatrix;
  await api.prepare();
  assert.equal(requests,1);assert.equal(redraws,1);
  assert.equal(ore.geometry,scene.getObjectByName("Bay_crystal").geometry);
  assert.equal(ore.instanceMatrix,pose);
  assert.equal(api.includes("minecart"),true);
  const cart=new T.Group(),low=new T.Group();
  cart.rotation.y=1.05;cart.scale.setScalar(1.17);
  cart.add(low);
  api.show(cart,"minecart",105);
  const body=cart.getObjectByName("Bay_minecart");
  assert.ok(body.visible&&!low.visible);
  const normal=new T.Vector3(0,1,0).applyQuaternion(body.quaternion).applyQuaternion(cart.quaternion);
  assert.ok(normal.distanceTo(new T.Vector3(-.037,1,-.09).normalize())<1e-6);
  api.show(cart,"minecart",0);
  assert.ok(low.visible&&!body.visible);
  for(const [pixels,active] of [[140,true],[30,true],[0,false],[30,false],[145,true]]){
    driver.rotation.z+=.7;
    api.show(root,"mill",pixels);
    const rotor=root.getObjectByName("Bay_sails");
    assert.equal(rotor.visible,active);
    assert.equal(driver.visible,!active);
    assert.ok(rotor.position.equals(driver.position));
    if(active)assert.ok(rotor.quaternion.equals(driver.quaternion));
    assert.equal(root.children.length,3);
  }
});

test("浅堤分段处的 UV 与高度连续，仍按原路线通过",()=>{
  const {Coast:c,CoastArt:art}=require("./helpers/campaign.cjs")({hero:"knibbs",run:"shoal"});
  const {groups,props}=art.landscape(true);
  const roads=c.bridges.filter(b=>b.style==="shoal");
  assert.ok(roads.length>=4);
  for(const b of roads){
    const pieces=groups.filter(g=>g.shoal&&g.name===b.name);
    assert.equal(pieces.length,Math.ceil(b.length/32));
    let last=0;
    for(const g of pieces){
      assert.equal(g.vertices.length,g.colors.length);
      assert.equal(g.vertices.length/3,g.uvs.length/2);
      assert.ok(g.indices.every(i=>i>=0&&i<g.uvs.length/2));
      const ticks=[];
      for(let j=0;j<g.uvs.length;j+=2){
        if(g.uvs[j]!==0)continue;
        const along=g.uvs[j+1],p=c.crossing(b,along/b.length),[x,y,z]=g.vertices.slice(j*1.5,j*1.5+3);
        assert.ok(Math.hypot(p.x-x,p.z-z)<1e-4);
        assert.ok(Math.abs(p.y-y)<.04);
        ticks.push(along);
      }
      assert.ok(ticks.length>1);
      assert.equal(ticks[0],last);
      last=ticks.at(-1);
    }
    assert.equal(last,b.length);
  }
  assert.ok(props.some(p=>p.bank&&p.key==="crag"));
});
