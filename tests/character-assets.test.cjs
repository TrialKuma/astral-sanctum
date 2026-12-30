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

for(const id of ["knibbs-field","knibbs","ric-field","ric"]){
  test(id+" 的脸和外衣保持独立贴图，减面后没有跨图集的长条三角形",()=>{
    const {g,array}=packet(id);
    const tailored=id.startsWith("knibbs");
    const surfaces=g.meshes.flatMap(m=>m.primitives);
    const names=tailored?["Material_0.001","Coat / Knibbs"]:["Portrait","Damask"];
    const [head,suit]=names.map(name=>surfaces.find(p=>g.materials[p.material].name===name));
    assert.notEqual(head.material,suit.material);
    if(tailored){
      assert.equal(g.asset.extras.Knibbs.wardrobe,"live-1230");
      for(const name of ["Sidearm_Glove","Sidearm_Cuff","Sidearm_TideStar"]){
        assert.equal(g.nodes.filter(n=>n.name===name).length,1,name);
      }
      const mat=g.materials[suit.material],pbr=mat.pbrMetallicRoughness;
      assert.notEqual(pbr.baseColorTexture.index,g.materials[head.material].pbrMetallicRoughness.baseColorTexture.index);
      assert.ok(g.accessors[suit.indices].count/3>(id==="knibbs"?28000:6000));
      // A dedicated repeating textile has no neighbouring atlas islands.
      // Its weave has its own metre-scaled UVs. The albedo and MR share a layout.
      assert.equal(pbr.baseColorTexture.texCoord,pbr.metallicRoughnessTexture.texCoord);
      assert.equal(pbr.baseColorTexture.texCoord,1);
      assert.equal(mat.normalTexture.texCoord,2);
      assert.equal(mat.alphaMode??"OPAQUE","OPAQUE");
      for(const map of [pbr.baseColorTexture,pbr.metallicRoughnessTexture,mat.normalTexture]){
        const uv=suit.attributes["TEXCOORD_"+(map.texCoord||0)];
        assert.equal(g.accessors[uv].count,g.accessors[suit.attributes.POSITION].count);
        assert.ok(array(uv).every(Number.isFinite));
      }
    }
    const minFace={ric:200000,"ric-field":25000,knibbs:55000,"knibbs-field":11000};
    assert.ok(g.accessors[head.indices].count/3>=minFace[id]);
    assert.equal(g.animations.length,tailored?9:6);
    for(const p of tailored?[head]:[head,suit]){
      const texture=g.materials[p.material].pbrMetallicRoughness.baseColorTexture;
      const f=array(p.indices),uv=array(p.attributes["TEXCOORD_"+(texture.texCoord||0)]);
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

for(const name of ["knibbs-field","knibbs"]){
  test(name+" 下颌和胡须随头骨整体转动，后颈保留柔性过渡",()=>{
    const {g,array}=packet(name);
    const isHead=p=>g.materials[p.material].name==="Material_0.001";
    const id=g.meshes.findIndex(m=>m.primitives.some(isHead));
    const attr=g.meshes[id].primitives.find(isHead).attributes;
    const skin=g.skins[g.nodes.find(n=>n.mesh===id).skin];
    const names=skin.joints.map(i=>g.nodes[i].name);
    const xyz=array(attr.POSITION),joint=array(attr.JOINTS_0),weight=array(attr.WEIGHTS_0);
    let chin=0,blend=0,collar=0;
    for(let i=0;i<xyz.length/3;i++){
      const y=xyz[3*i+1],z=xyz[3*i+2];
      let head=0,neck=0;
      for(let k=4*i;k<4*i+4;k++){
        if(names[joint[k]]==="head")head+=weight[k];
        if(names[joint[k]]==="neck")neck+=weight[k];
      }
      // The old beard stretched 13.27 mm during a run even though the eyes
      // and mouth remained rigid. Include the low chin in the bind pose.
      if(y>1.54||z>.085&&y>1.50){
        if(y<=1.54)chin++;
        assert.ok(Math.abs(head-1)<1e-5&&neck<1e-5,"mandible "+i);
      }else if(y<1.45){
        assert.ok(neck>.995);
        collar++;
      }else if(head>.01&&neck>.01)blend++;
    }
    assert.ok(chin>(g.asset.extras?.Knibbs?.wardrobe==="live-1230"&&name==="knibbs-field"?20:100)&&blend>50&&collar>100,JSON.stringify({chin,blend,collar}));
  });
}
