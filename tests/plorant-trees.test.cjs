"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const {ctx,GrandeWorld,Coast}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const r=ctx.GrandeRegion=GrandeWorld.get("plorant"),lib={};
vm.compileFunction(read("vendor/three.file.min.js"),["window"])(lib);
const T=lib.RiftFileThree;
vm.runInContext(read("coast/plorant-view.js"),ctx);
const beds=ctx.plorantBeds(r,r.lots);
const trees=r.lots.filter(a=>a.kind==="jacaranda");

test("博洛伦高台每棵街树留出树池，天然坡面不铺石边",()=>{
  assert.equal(beds.length,trees.length);
  assert.equal(beds.length,12);
  assert.equal(beds.filter(b=>b.square).length,7);
  assert.equal(ctx.plorantBeds(r,[{...trees[0],x:120,z:68}]).length,0);
  for(const b of beds){
    assert.ok(b.radius>1);
    assert.ok(trees.some(a=>a.x===b.x&&a.z===b.z));
  }
});

// In the game these normalized GLB coordinates are scaled by the surveyed
// instance matrix. The scene node's preview dimensions are not applied.
function rootVertices(tier){
  const script=read("coast/assets/plorant/city-"+tier+".glb.js");
  const glb=Buffer.from(script.slice(script.indexOf('="')+2,script.lastIndexOf('"')),"base64");
  const end=20+glb.readUInt32LE(12),json=JSON.parse(glb.toString("utf8",20,end));
  const node=json.nodes.find(n=>n.name==="jacaranda");
  const attr=json.meshes[node.mesh].primitives[0].attributes;
  const a=json.accessors[attr.POSITION],view=json.bufferViews[a.bufferView],root=[];
  assert.equal(a.componentType,5122);
  assert.ok(a.normalized);
  for(let i=0;i<a.count;i++){
    const offset=end+8+(view.byteOffset||0)+(a.byteOffset||0)+i*(view.byteStride||6);
    const y=glb.readInt16LE(offset+2)/32767;
    if(y<.14)root.push([glb.readInt16LE(offset)/32767,y,glb.readInt16LE(offset+4)/32767]);
  }
  return root;
}

for(const tier of ["light","full"])test("树根入土且不穿低石边，挖去的铺砖与内圈在坡面完整拼接 "+tier,async()=>{
  const script=read("coast/assets/plorant/soil-"+tier+".js"),window={};
  vm.runInNewContext(script,{window});
  const tex=Buffer.from(window[tier==="light"?"PlorantSoilLight":"PlorantSoilFull"],"base64");
  const art=await require("sharp")(tex).metadata();
  assert.equal(art.format,"webp");
  assert.equal(art.width,art.height);
  assert.ok(art.width>=(tier==="light"?448:896));
  const roots=rootVertices(tier),count=tier==="light"?29:42,step=42/count;
  const seen=new Set();
  for(const tree of trees){
    const x0=Math.floor(tree.x/42)*42,z0=Math.floor(tree.z/42)*42,key=x0+","+z0;
    if(seen.has(key))continue;
    seen.add(key);
    const positions=[],indices=[],normals=[],area=[];
    for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){
      const x=x0+i*step,z=z0+j*step;
      positions.push(x,r.height(x,z),z);
      if(i&&j){
        const k=i+j*(count+1),l=k-count-1;
        indices.push(l-1,k-1,k,l-1,k,l);
      }
    }
    const base=positions.length;
    const wells=ctx.plorantTreePits(T,r,beds,x0,z0,step,count,positions,area,normals,indices);
    assert.equal(positions.length/3,wells.length/4);
    assert.ok(wells.every(Number.isFinite));
    let sum=0;
    const faces=[];
    for(let i=0;i<indices.length;i+=3){
      const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2],p=positions;
      const x=p[a],y=p[a+1],z=p[a+2],u=p[b]-x,v=p[b+2]-z,s=p[c]-x,t=p[c+2]-z;
      const det=u*t-v*s;
      assert.ok(det<0);
      sum-=det*.5;
      if(a>=base||b>=base||c>=base)faces.push({x,y,z,u,v,s,t,det,h:p[b+1]-y,k:p[c+1]-y});
    }
    assert.ok(Math.abs(sum-42*42)<1e-6,"overlap or missing pavement");
    for(const a of trees){
      if(a.x<x0||a.z<z0||a.x>x0+42||a.z>z0+42)continue;
      const bed=beds.find(b=>b.x===a.x&&b.z===a.z);
      let buried=0,visible=0;
      const C=Math.cos(a.yaw),S=Math.sin(a.yaw);
      for(const [u,h,v] of roots){
        const dx=(C*u*a.w+S*v*a.d)/2,dz=(C*v*a.d-S*u*a.w)/2;
        const X=a.x+dx,Z=a.z+dz;
        let depth;
        for(const face of faces){
          const {x,y,z,u,v,s,t,det,k}=face;
          const i=((X-x)*t-(Z-z)*s)/det,j=((Z-z)*u-(X-x)*v)/det;
          if(i< -1e-7||j< -1e-7||i+j>1.0000001)continue;
          depth=a.y+h*a.h-y-i*face.h-j*k;
          break;
        }
        assert.ok(Number.isFinite(depth));
        if(depth<-.01)buried++;
        if(depth>.01)visible++;
        const side=bed.square?Math.max(Math.abs(dx),Math.abs(dz)):Math.hypot(dx,dz);
        if(Math.abs(depth)<.09)assert.ok(side<bed.radius-.045,"root crosses stone");
      }
      assert.ok(buried>20&&visible>80,"the trunk crosses the soil");
    }
  }
});

test("悬空学院的十五棵树沿用原有排水盆，纹理只作用于土层，回廊不叠放旧方座",()=>{
  const {academyClearSeats,academyTreeStations,academyRootSoil}=vm.compileFunction(read("coast/reaches/bundle.js")+
    "\nreturn {academyClearSeats,academyTreeStations,academyRootSoil};")();
  const window={};
  vm.runInNewContext(read("coast/assets/reaches/plorant.js"),{window});
  const {positions,models}=window.ReachBundle,rows=positions._tree;
  function geometry([,n,faces,lo,step,payload]){
    const data=require("node:zlib").gunzipSync(Buffer.from(payload,"base64")),g=new T.BufferGeometry();
    const p=[],c=[],index=[];
    for(let i=0;i<n;i++)for(let j=0;j<3;j++){
      p.push(lo[j]+step[j]*data.readUInt16LE(i*16+j*2));
      c.push(data[16*i+13+j]);
    }
    for(let i=0;i<faces*3;i++)index.push(data.readUInt16LE(n*16+i*2));
    g.setAttribute("position",new T.Float32BufferAttribute(p,3));
    g.setAttribute("color",new T.Uint8BufferAttribute(c,3,true));
    g.setIndex(index);
    return g;
  }
  const g=geometry(models._tree.find(([name])=>name==="arborWood"));
  const m=new T.MeshStandardMaterial(),soil=new T.Texture();
  academyRootSoil(T,g,m,soil);
  const {position:p,potSoil:mask}=g.attributes,faces=g.index.array;
  const shader={uniforms:{},vertexShader:"#include <uv_vertex>",fragmentShader:"#include <color_fragment>"};
  m.onBeforeCompile(shader);
  assert.equal(shader.uniforms.courtSoil.value,soil);
  let bottom=Infinity,low=Infinity,high=-Infinity,hits=0;
  const roots=[];
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),d=Math.hypot(p.getX(i),p.getZ(i));
    bottom=Math.min(bottom,y);
    if(mask.getX(i)){
      assert.ok(d<.704);
      low=Math.min(low,y);high=Math.max(high,y);
    }else if(d<.59&&y<1.2)roots.push(y);
  }
  for(let i=0;i<faces.length;i+=3){
    const a=mask.getX(faces[i]),b=mask.getX(faces[i+1]),c=mask.getX(faces[i+2]);
    assert.ok(a===b&&a===c);
    hits+=a;
  }
  assert.equal(hits,80);
  assert.ok(low>.63&&high<.8&&high-low>.14);
  assert.ok(Math.min(...roots)>.6&&Math.min(...roots)<low&&Math.max(...roots)>high);
  assert.equal(rows.length,15);
  const top=Math.max(...models._tree.map(part=>{
    const g=geometry(part);g.computeBoundingBox();return g.boundingBox.max.y;
  }));
  const slabs=Coast.reaches.campus.plan.slabs;
  const {seats,indoor}=academyTreeStations(rows,slabs);
  assert.equal(indoor.filter(Boolean).length,4);
  for(const [i,[x,y,z,,w,h,d]] of seats.entries()){
    assert.equal(x,rows[i][0]);assert.equal(z,rows[i][2]);
    const slab=rows[i][1]===24?23.948:rows[i][1];
    assert.ok(Math.abs(y+bottom*h-slab)<.001);
    assert.ok(w>.75&&d>.75&&h*(low-bottom)>.48);
    assert.equal(indoor[i],y===18?1:0);
    if(y===18)assert.ok(y+top*h<23.18);
  }
  // A planter on the outdoor terrace at the exact same elevation still
  // catches the wind. A small offset on the surveyed room floor does not.
  const sample=[[45,18.02,30,0,1,1,1],[35,18,30,0,1,1,1]];
  assert.deepEqual([...academyTreeStations(sample,slabs).indoor],[1,0]);
  const moved=slabs.map(s=>({...s,y:s.y+2}));
  assert.deepEqual([...academyTreeStations([[45,20,30,0,1,1,1]],moved).indoor],[1]);
  const removed={};
  for(const part of models.Cloisters){
    if(!["rock","brass"].includes(part[0]))continue;
    const mesh=geometry(part),before=mesh.index.count;
    const retained=academyClearSeats(mesh,rows);
    removed[part[0]]=(before-mesh.index.count)/3;
    assert.equal(retained,mesh.index.count>0);
  }
  assert.deepEqual(removed,{rock:144,brass:72});
});

test("独立学院复用树冠风和室内标记，重新绑定时颜色、阴影各只挂接一次",async()=>{
  const wind=require("../coast/lusgate/wind.js"),scene=new T.Group();
  const scope={
    LusgateWind:wind,CoastFieldWind:{create:()=>({time:{value:0}})},
    CoastPlatform:{browser:{assets:{}}},guildModels:()=>({prepare:async()=>{}})
  };
  vm.runInNewContext(read("coast/reaches/scene.js"),scope);
  vm.runInNewContext(read("coast/reaches/setting.js"),scope);
  const trees=["arborWood","arborLeaf"].map(name=>{
    const mesh=new T.InstancedMesh(new T.BufferGeometry(),new T.MeshStandardMaterial({name}),2);
    mesh.name="_tree";mesh.castShadow=true;scene.add(mesh);
    return mesh;
  });
  const plan=Coast.reaches.campus.plan;
  for(const time of [3.3,10.1]){
    const tick=await scope.placeLandscape(T,scene,plan,{},true);
    tick(time);
    for(const mesh of trees){
      const clock=mesh.userData.campusWind;
      assert.equal(clock.value,time);
      for(const m of [mesh.material,mesh.customDepthMaterial]){
        const shader={...T.ShaderLib.standard,uniforms:{}};
        m.onBeforeCompile(shader);
        assert.equal(shader.uniforms.luFront,wind.uniform(clock,.16));
        assert.equal(shader.vertexShader.split("attribute float treeShelter;").length,2);
        assert.ok(shader.vertexShader.includes("(1.-treeShelter)"));
      }
    }
  }
});
