"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const {Coast}=require("./helpers/campaign.cjs")({hero:"knibbs",run:"shore-rocks"});
const file=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const w={};
vm.compileFunction(file("vendor/three.file.min.js"),["window"])(w);
const T={...w.RiftFileThree,TextureLoader:class{async loadAsync(){return new T.Texture();}}};
const rows=Coast.layout.port.scatter.filter(p=>p.key==="crag").map(p=>({...p,y:Coast.floor(p.x,p.z)}));

test("苔岩超时仍可开场，网络恢复后一次替换沿途的临时石组",async()=>{
  const ctx=vm.createContext({Coast,console:{warn(){}}});
  vm.runInContext(file("coast/harbor-rocks.js"),ctx);
  let now=0,expire,reject,reads=0,draws=0,released=0;
  const platform={time:()=>now,wait:ms=>new Promise(done=>{expire=()=>{now+=ms;done();};})};
  const guild={
    prepare:()=>++reads===1?new Promise((_,fail)=>{reject=fail;}):Promise.resolve(),
    model:()=>new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
  };
  function instances(){
    const temp=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),1);
    temp.addEventListener("dispose",()=>released++);
    return new T.Group().add(temp);
  }
  const api=ctx.createHarborRocks(T,{guild,instances},{protect(){}},()=>draws++,platform);
  const start=api.opening();
  expire();await start;
  assert.equal(now,1200);
  const first=api.instances(rows.slice(0,1)),retry=api.prepare();
  reject(Error("offline"));await retry;
  const second=api.instances(rows.slice(1,2));
  assert.equal(reads,1);assert.equal(released,0);
  now+=15001;
  const third=api.instances(rows.slice(2,3));
  await api.prepare();
  assert.equal(reads,2);assert.equal(released,3);assert.equal(draws,1);
  for(const group of [first,second,third])assert.equal(group.children[0].name,"南湾 · 苔岩");
});

for(const detail of ["full","light"])test("南湾苔岩按原碰撞位置贴地，跨分区复用岩面和纹理 "+detail,async()=>{
  const ctx=vm.createContext({Coast});
  ctx.window=ctx;
  for(const name of ["guild-kit","guild-models","harbor-rocks"])
    vm.runInContext(file("coast/"+name+".js"),ctx);
  let reads=0,released=0,draws=0;
  const assets={
    script:async name=>{reads++;vm.runInContext(file(name),ctx);},
    base64:text=>Uint8Array.from(Buffer.from(text,"base64")),blob:()=>null,withURL:(_,fn)=>fn("outcrop")
  };
  const guild=ctx.guildModels(T,detail,{assets});
  const instances=(key,list)=>{
    assert.equal(key,"crag");
    const temp=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),list.length);
    temp.addEventListener("dispose",()=>released++);
    return new T.Group().add(temp);
  };
  const api=ctx.createHarborRocks(T,{guild,instances},{protect(){}},()=>draws++);
  const loading=api.instances(rows.slice(0,2));
  await Promise.all([api.prepare(),api.prepare()]);
  assert.equal(reads,1);assert.equal(released,1);assert.equal(draws,1);
  const a=api.instances(rows),b=api.instances([...rows].reverse()),scan=guild.model("outcrop",1,1,1);
  assert.ok(rows.length>0);
  assert.equal(a.count,rows.length);
  assert.equal(a.geometry,scan.geometry);
  assert.equal(a.material,b.material);
  assert.equal(loading.children[0].material,a.material);
  assert.notEqual(a.material,scan.material);
  assert.equal(a.material.map,scan.material.map);
  const pos=a.geometry.attributes.position,m=new T.Matrix4(),back=new T.Matrix4(),v=new T.Vector3();
  for(const [i,p] of rows.entries()){
    a.getMatrixAt(i,m);b.getMatrixAt(rows.length-1-i,back);
    assert.ok(m.equals(back),"分区进入顺序不影响岩石朝向");
    assert.ok(Math.hypot(m.elements[12]-p.x,m.elements[14]-p.z)<.0001);
    let contact=false,highest=-Infinity;
    for(let j=0;j<pos.count;j++){
      v.fromBufferAttribute(pos,j).applyMatrix4(m);
      highest=Math.max(highest,(v.y-p.y)/p.scale);
      const r=Math.hypot(v.x-p.x,v.z-p.z)/p.scale;
      assert.ok(r<1.77,"岩石不能比原石组伸得更远");
      if(!contact&&r<.73&&v.y<Coast.floor(v.x,v.z))contact=true;
    }
    assert.ok(contact,"碰撞范围内有岩体入土 "+i);
    assert.ok(highest>1.4&&highest<1.85,"露出高度与原石组接近 "+i);
  }
});
