"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {createHash}=require("node:crypto");
const model="lu-dresser",root=path.join(__dirname,"..");

// Both detail settings load this single room mesh. Exercise the shipped parser
// and check the embedded WebP headers without starting a browser.
async function load(){
  const c=vm.createContext({
    Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
    ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
    createImageBitmap:async blob=>{
      const b=Buffer.from(await blob.arrayBuffer());
      assert.equal(b.toString("ascii",0,4),"RIFF");
      assert.equal(b.toString("ascii",8,12),"WEBP");
      assert.equal(b.readUInt32LE(4)+8,b.length);
      return {width:4,height:4,close(){}};
    },LusgateAssets:{}
  });
  c.window=c.self=c;
  for(const src of ["vendor/three.file.min","vendor/gltf.file","coast/lusgate/mesh/levels","coast/lusgate/mesh/lu-dresser.glb"]){
    new vm.Script(fs.readFileSync(path.join(root,src+".js"),"utf8"),{filename:src}).runInContext(c);
  }
  assert.equal(c.LusgateLevels[model],undefined);
  const bytes=Uint8Array.from(Buffer.from(c.LusgateAssets[model],"base64"));
  const info=require("../coast/lusgate/civic.js").assets[model];
  assert.equal(bytes.length,info.bytes);
  assert.equal(createHash("sha256").update(bytes).digest("hex").slice(0,10),info.sha);
  const doc=await new c.CoastGLTFLoader().parseAsync(bytes.buffer,"");
  const mesh=doc.scene.getObjectByProperty("isMesh",true);
  assert.ok(mesh.material.map&&mesh.material.roughnessMap&&mesh.material.metalnessMap);
  assert.equal(mesh.geometry.index.count,3*info.faces);
  return {mesh,T:c.RiftFileThree};
}

test("拱脚石屋、普通民居和商铺共用原餐柜与占地尺寸",()=>{
  const houses=require("../coast/lusgate/walk.js").terrain.houses;
  const h=houses.get(6);
  assert.equal(h.type,"town");
  assert.equal(h.name,"拱脚石屋");
  const item=h.pieces.find(p=>p.model===model);
  assert.equal(item.scale,.96);
  assert.ok(Math.abs(item.w-.872*.96)<1e-6&&Math.abs(item.d-.3*.96)<1e-6);
  for(const house of houses.byId.filter(h=>["home","saddler","charts"].includes(h.role))){
    assert.equal(house.pieces.filter(p=>p.model===model).length,1,house.name);
  }
});

test("高低档共用完整 UV 餐柜，柜背、瓷器和布边闭合，孔隙不靠双面材质遮盖",async()=>{
  const {mesh,T}=await load(),g=mesh.geometry;
  assert.equal(mesh.material.side,T.FrontSide);
  g.computeBoundingBox();
  const box=g.boundingBox,size=box.getSize(new T.Vector3());
  assert.ok(Math.abs(size.x-1.74449)<.001&&Math.abs(size.y-2.1)<.001&&Math.abs(size.z-.60)<.001);
  assert.ok(Math.abs(box.min.y)<.0001);
  const {position:p,normal:n,uv:u}=g.attributes;
  assert.equal(p.count,u.count);assert.equal(n.count,p.count);
  const ids=new Map(),weld=new Uint32Array(p.count);
  for(let i=0;i<p.count;i++){
    const key=[p.getX(i),p.getY(i),p.getZ(i)].join(",");
    if(!ids.has(key))ids.set(key,ids.size);
    weld[i]=ids.get(key);
    assert.ok(Math.abs(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))-1)<.001);
    assert.ok(u.getX(i)>=0&&u.getX(i)<=1&&u.getY(i)>=0&&u.getY(i)<=1);
  }
  const edges=new Map(),index=g.index.array;
  for(let i=0;i<index.length;i+=3){
    const a=index[i],b=index[i+1],c=index[i+2];
    const area=(u.getX(b)-u.getX(a))*(u.getY(c)-u.getY(a))-(u.getX(c)-u.getX(a))*(u.getY(b)-u.getY(a));
    assert.ok(Math.abs(area)>1e-14,"UV 折叠");
    for(let k=0;k<3;k++){
      const v=weld[index[i+k]],w=weld[index[i+(k+1)%3]];
      assert.notEqual(v,w);
      const key=Math.min(v,w)*ids.size+Math.max(v,w);
      const old=edges.get(key)||0;
      assert.ok(old!==3,"非流形边");
      const order=v<w?1:2;
      assert.notEqual(old,order,"相邻三角面方向不一致");
      edges.set(key,old+order);
    }
  }
  for(const state of edges.values())assert.equal(state,3,"未封闭的边");
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1));
  for(const [x,y] of [[.765,1.68],[.764,1.55],[0,1.94],[.24,.97],[-.60,1.30],[.54,.75]]){
    ray.ray.origin.set(x,y,1);
    const [hit]=ray.intersectObject(mesh,false);
    assert.ok(hit,"餐柜漏空 "+[x,y]);
    if(x===.54)assert.ok(hit.point.z>.27,"围布未垂过台沿");
    if(x===-.60)assert.ok(hit.point.z>0,"罐体缺失");
    if(x===.24)assert.ok(hit.point.z>-.15,"盘心破损");
  }
});
