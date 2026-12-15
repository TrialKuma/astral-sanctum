const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");

function packet(name){
  const script=readFileSync(join(__dirname,"..","coast","assets",name+".glb.js"));
  const start=script.indexOf("Z2xU");
  assert.ok(start>=0,name);
  const glb=Buffer.from(script.toString("ascii",start),"base64");
  assert.equal(glb.toString("ascii",0,4),"glTF");
  assert.equal(glb.readUInt32LE(8),glb.length);
  const end=20+glb.readUInt32LE(12);
  const header=glb.toString("utf8",20,end);
  assert.doesNotMatch(header,/\b[a-z]:[\\/]|file:\/\//i);
  const g=JSON.parse(header);
  for(const image of g.images)assert.ok(!image.uri&&g.bufferViews[image.bufferView].byteLength>0);
  const array=i=>{
    const acc=g.accessors[i],view=g.bufferViews[acc.bufferView];
    const Typed={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[acc.componentType];
    const count=acc.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[acc.type]);
    const offset=end+8+(view.byteOffset||0)+(acc.byteOffset||0);
    return new Typed(glb.buffer,glb.byteOffset+offset,count);
  };
  return {g,array};
}

for(const id of ["knibbs-field","ric-field","ric"]){
  test(id+" 的脸和外衣保持独立贴图，减面后没有跨图集的长条三角形",()=>{
    const {g,array}=packet(id);
    const surfaces=g.meshes.flatMap(m=>m.primitives);
    const names=id==="knibbs-field"?["Material_0.001","Material_0"]:["Portrait","Damask"];
    const [head,suit]=names.map(name=>surfaces.find(p=>g.materials[p.material].name===name));
    assert.notEqual(head.material,suit.material);
    assert.ok(g.accessors[head.indices].count/3>=(id==="ric"?200000:25000));
    assert.equal(g.animations.length,6);
    for(const p of [head,suit]){
      const f=array(p.indices),uv=array(p.attributes.TEXCOORD_0);
      let span=0;
      for(let i=0;i<f.length;i+=3){
        for(let k=0;k<2;k++){
          const a=uv[2*f[i]+k],b=uv[2*f[i+1]+k],c=uv[2*f[i+2]+k];
          span=Math.max(span,Math.max(a,b,c)-Math.min(a,b,c));
        }
      }
      // A triangle spanning unrelated atlas islands used to smear the scarf over the jacket.
      assert.ok(span<.1,"UV span "+span);
    }
  });
}

test("两位主角的六件实装装备均带贴图和动作锚点，网格闭合",()=>{
  for(const [id,slot] of Object.entries({"ric-domain":"blade","ric-seal":"spear","ric-gift":"wand",
    "tide-blade":"blade","tide-spear":"spear","tide-star":"wand"})){
    const {g,array}=packet(id),node=g.nodes.find(n=>n.name==="gear_"+slot);
    assert.ok(node&&node.extras.tip.length===3&&node.extras.tip.every(Number.isFinite),id);
    const p=g.meshes[node.mesh].primitives[0];
    assert.ok(g.materials[p.material].pbrMetallicRoughness.baseColorTexture,id);
    const f=array(p.indices),n=g.accessors[p.attributes.POSITION].count;
    assert.equal(g.accessors[p.attributes.TEXCOORD_0].count,n);
    const edges=new Map();
    for(let i=0;i<f.length;i++){
      const a=f[i],b=f[i%3===2?i-2:i+1];
      const e=Math.min(a,b)*n+Math.max(a,b);
      edges.set(e,(edges.get(e)||0)+1);
    }
    assert.ok([...edges.values()].every(count=>count===2),id);
  }
});
