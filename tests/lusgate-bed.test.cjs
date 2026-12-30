"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),vm=require("node:vm");
const sharp=require("sharp");
const root=path.resolve(__dirname,"../coast/lusgate");
const src=name=>fs.readFileSync(path.join(root,name),"utf8");
const info=require(path.join(root,"civic.js")).assets["lu-bed"];
const win={LusgateAssets:{}};
vm.runInNewContext(src("mesh/lu-bed.glb.js"),{window:win});
const bytes=Buffer.from(win.LusgateAssets["lu-bed"],"base64");
const size=bytes.readUInt32LE(12),g=JSON.parse(bytes.toString("utf8",20,20+size));
const mesh=g.meshes[0].primitives[0],material=g.materials[mesh.material];
function view(i){
  const {byteOffset=0,byteLength}=g.bufferViews[i],start=28+size+byteOffset;
  return bytes.subarray(start,start+byteLength);
}
function attr(i){
  const a=g.accessors[i],data=view(a.bufferView);
  const Type=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
  return new Type(data.buffer,data.byteOffset+(a.byteOffset||0),a.count*({SCALAR:1,VEC2:2,VEC3:3})[a.type]);
}
const p=attr(mesh.attributes.POSITION),uv=attr(mesh.attributes.TEXCOORD_0),idx=attr(mesh.indices);
test("卢城共用卧床保留原尺寸与扫描来源，两档均使用同一套闭合表面",()=>{
  assert.equal(info.bytes,bytes.length);
  assert.equal(info.faces,idx.length/3);
  assert.equal(info.sha,crypto.createHash("sha256").update(bytes).digest("hex").slice(0,10));
  assert.equal(g.asset.extras.pixalInput,"lu-bed-pixal-1024-9247.glb");
  vm.runInNewContext(src("mesh/levels.js"),{window:win});
  assert.equal(win.LusgateLevels["lu-bed"],undefined);
  assert.equal(material.doubleSided,false);
  const a=g.accessors[mesh.attributes.POSITION];
  for(let i=0;i<3;i++){
    assert.ok(Math.abs(a.min[i]-[-1.06,0,-.605][i])<.0001);
    assert.ok(Math.abs(a.max[i]-[1.06,1.171865,.605][i])<.0001);
  }
});
test("床架和卧具 UV 缝两侧共边反向，每个三角面都有有效纹理坐标",()=>{
  const weld=new Map(),id=[];
  for(let i=0;i<p.length;i+=3){
    const k=p[i]+","+p[i+1]+","+p[i+2];
    if(!weld.has(k))weld.set(k,weld.size);
    id.push(weld.get(k));
  }
  const edges=new Set(),n=weld.size;
  for(let i=0;i<idx.length;i+=3){
    const a=2*idx[i],b=2*idx[i+1],c=2*idx[i+2];
    assert.ok(Math.abs((uv[b]-uv[a])*(uv[c+1]-uv[a+1])-(uv[c]-uv[a])*(uv[b+1]-uv[a+1]))>1e-13);
    for(let j=0;j<3;j++){
      const x=id[idx[i+j]],y=id[idx[i+(j+1)%3]];
      assert.ok(x!==y&&!edges.has(x*n+y));
      edges.add(x*n+y);
    }
  }
  for(const e of edges)assert.ok(edges.has((e%n)*n+Math.floor(e/n)));
});
test("蓝被保留靛蓝织物反射，避免被误作金属",async()=>{
  const mat=material.pbrMetallicRoughness;
  const image=async slot=>{
    const tex=g.textures[slot.index],im=g.images[tex.source??tex.extensions.EXT_texture_webp.source];
    return sharp(view(im.bufferView)).removeAlpha().raw().toBuffer({resolveWithObject:true});
  };
  const color=await image(mat.baseColorTexture),mr=await image(mat.metallicRoughnessTexture);
  const channel=(im,i,c)=>{
    const {width,height,channels}=im.info;
    const x=Math.min(width-1,Math.floor(uv[i*2]*width)),y=Math.min(height-1,Math.floor(uv[i*2+1]*height));
    return im.data[(y*width+x)*channels+c];
  };
  const blue=[],metal=[];
  for(let i=0;i<p.length/3;i++){
    if(p[3*i]<0||p[3*i]>.8||Math.abs(p[3*i+2])>.41||p[3*i+1]<.45)continue;
    blue.push(channel(color,i,2));metal.push(channel(mr,i,2)*mat.metallicFactor/255);
  }
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
  assert.ok(blue.length>100&&median(blue)>80);
  assert.ok(median(metal)<.08);
});
