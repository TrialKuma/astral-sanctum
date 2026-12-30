"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
const w={};
vm.compileFunction(source("vendor/three.file.min.js"),["window"])(w);
vm.compileFunction(source("coast/assets/guild-hall.glb.js"),["window"])(w);
const bytes=Buffer.from(w.GuildHallGLB,"base64"),end=20+bytes.readUInt32LE(12);
const doc=JSON.parse(bytes.toString("utf8",20,end)),T=w.RiftFileThree;

test("八芒星大厅的实装模型为地砖、石拱和柜台各自展开 UV，地板另有遮蔽贴图",()=>{
  assert.equal(bytes.length,bytes.readUInt32LE(8));
  const used=new Set();
  for(const node of doc.nodes){
    const part=doc.meshes[node.mesh].primitives[0],attr=k=>doc.accessors[part.attributes[k]];
    const mat=doc.materials[part.material];
    const channels=[mat.pbrMetallicRoughness.baseColorTexture];
    if(node.name==="Pavement"){
      assert.equal(mat.occlusionTexture.texCoord,1);
      channels.push(mat.occlusionTexture);
    }
    for(const channel of channels){
      const index=doc.textures[channel.index].extensions.EXT_texture_webp.source;
      const img=doc.images[index],view=doc.bufferViews[img.bufferView];
      used.add(index);
      assert.equal(img.mimeType,"image/webp");
      const start=end+8+view.byteOffset;
      assert.equal(bytes.toString("ascii",start+8,start+12),"WEBP");
      const uv=attr("TEXCOORD_"+(channel.texCoord||0));
      assert.equal(uv.count,attr("POSITION").count,node.name);
      assert.ok(uv.normalized&&uv.componentType===5123);
      const v=doc.bufferViews[uv.bufferView];
      let loU=65535,hiU=0,loV=65535,hiV=0;
      for(let t=0;t<uv.count;t++){
        const offset=end+8+v.byteOffset+(uv.byteOffset||0)+t*(v.byteStride||4);
        const u=bytes.readUInt16LE(offset),z=bytes.readUInt16LE(offset+2);
        loU=Math.min(loU,u);hiU=Math.max(hiU,u);
        loV=Math.min(loV,z);hiV=Math.max(hiV,z);
      }
      assert.ok(hiU>loU&&hiV>loV,node.name+" 缺少有效纹理坐标");
    }
    for(const k of ["NORMAL","COLOR_0","_FINISH"])assert.equal(attr(k).count,attr("POSITION").count);
    assert.ok(attr("_FINISH").normalized);
  }
  assert.equal(used.size,2);
});

test("大厅近景显示吊灯与顶棚，切到俯视按镜头方向打开近侧墙，接待、委托和地图区持续可见",()=>{
  const ctx=vm.createContext({});
  vm.runInContext(source("coast/guild-hall.js"),ctx);
  const scene=new T.Group();
  const materials=doc.materials.map(m=>new T.MeshStandardMaterial({map:new T.Texture(),aoMap:m.occlusionTexture?new T.Texture():null}));
  for(const node of doc.nodes){
    const part=doc.meshes[node.mesh].primitives[0],geo=new T.BufferGeometry();
    geo.setAttribute("_finish",new T.BufferAttribute(new Uint8Array(4),4,true));
    const mesh=new T.Mesh(geo,materials[part.material]);
    mesh.name=node.name;scene.add(mesh);
  }
  const room=ctx.GuildHall.makeRoom(T,{scene},true);
  const visible=n=>scene.getObjectByName(n).visible;
  const a={x:10,z:-9,base:3,yaw:0,c:1,s:0,layout:{name:"八芒星委托大厅"}};
  const place=(cut,dx,dz)=>room.place(a,cut,dx,dz,a);
  assert.ok(!room.group.visible);
  place(true,0,1);
  assert.ok(scene.visible&&visible("NorthL")&&!visible("SouthL")&&visible("Seal"));
  assert.ok(!visible("Ceiling")&&!visible("Pendant"));
  assert.ok(scene.getObjectByName("Pavement").material.aoMap);
  place(true,0,-1);
  assert.ok(visible("SouthL")&&!visible("NorthL")&&!visible("Seal"));
  for(const side of [-1,1]){
    place(true,side,0);
    assert.equal(visible("ArcadeL"),side>0);
    assert.equal(visible("ArcadeR"),side<0);
    for(const name of ["Pavement","Requests","Counter","Archive"])assert.ok(visible(name));
  }
  place(false,0,1);
  assert.ok(scene.children.every(m=>m.visible&&m.material.map&&m.material.vertexColors));
  assert.deepEqual(Array.from(room.group.position.toArray()),[10,3,-9]);
});