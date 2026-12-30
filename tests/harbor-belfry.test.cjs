"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),crypto=require("node:crypto");
const sharp=require("sharp");
const text=fs.readFileSync(path.join(__dirname,"../coast/assets/isles.glb.js"),"utf8");
const bytes=Buffer.from(vm.runInNewContext(text+";CoastGLB"),"base64");
const size=bytes.readUInt32LE(12),g=JSON.parse(bytes.toString("utf8",20,20+size));
const parts=g.meshes.find(m=>m.name==="belfry_Body").primitives;
function view(i){
  const {byteOffset=0,byteLength}=g.bufferViews[i],at=28+size+byteOffset;
  return bytes.subarray(at,at+byteLength);
}
function read(i){
  const a=g.accessors[i],b=view(a.bufferView),C=({5126:Float32Array,5123:Uint16Array})[a.componentType];
  return new C(b.buffer,b.byteOffset+(a.byteOffset||0),a.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4})[a.type]);
}
test("南湾大钟的两组绘制保留每个原三角形的位置、绕向和顶点法线",()=>{
  // The UV seam may split a vertex, so compare the expanded triangle stream.
  const original=[
    "5652059e3df426562f729721b96990bb819670eea76172d5690e8ff0a7fb2bfc",
    "45fbc678c94647d52009d0be254964c29459e0d5627edb1537cebceb093045ff"
  ];
  assert.equal(parts.length,2);
  for(const [j,part] of parts.entries()){
    const t=read(part.indices),p=read(part.attributes.POSITION),n=read(part.attributes.NORMAL);
    const raw=new Float32Array(t.length*6);
    t.forEach((v,i)=>{
      raw.set(p.subarray(v*3,v*3+3),i*6);
      raw.set(n.subarray(v*3,v*3+3),i*6+3);
    });
    assert.equal(crypto.createHash("sha256").update(raw).digest("hex"),original[j]);
  }
});
test("钟架端面、扣箍与钟裙均有有效 UV 和正交切线，图集不影响其他模型",async()=>{
  const id=parts[0].material,mat=g.materials[id],pbr=mat.pbrMetallicRoughness;
  assert.ok(parts.every(p=>p.material===id));
  assert.ok(g.meshes.filter(m=>m.name!=="belfry_Body").every(m=>m.primitives.every(p=>p.material!==id)));
  for(const p of parts){
    const t=read(p.indices),uv=read(p.attributes.TEXCOORD_0),tan=read(p.attributes.TANGENT),n=read(p.attributes.NORMAL);
    assert.ok(uv.every(x=>x>=0&&x<=1));
    for(let i=0;i<t.length;i+=3){
      const a=t[i]*2,b=t[i+1]*2,c=t[i+2]*2;
      assert.ok(Math.abs((uv[b]-uv[a])*(uv[c+1]-uv[a+1])-(uv[b+1]-uv[a+1])*(uv[c]-uv[a]))>1e-12);
    }
    for(let i=0,j=0;i<tan.length;i+=4,j+=3){
      assert.ok(Math.abs(Math.hypot(tan[i],tan[i+1],tan[i+2])-1)<.0001);
      assert.ok(Math.abs(tan[i]*n[j]+tan[i+1]*n[j+1]+tan[i+2]*n[j+2])<.001);
      assert.equal(Math.abs(tan[i+3]),1);
    }
  }
  const slots=[pbr.baseColorTexture,mat.normalTexture,pbr.metallicRoughnessTexture];
  for(const slot of slots){
    const tex=g.textures[slot.index],image=g.images[tex.source??tex.extensions.EXT_texture_webp.source];
    const stats=await sharp(view(image.bufferView)).stats();
    assert.ok(stats.channels[1].stdev>6);
  }
});
