"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),crypto=require("node:crypto");
const A=require("../coast/lusgate/aqueduct.js"),V=require("../coast/lusgate/walk.js");
const base=path.resolve(__dirname,"../coast/lusgate"),read=file=>fs.readFileSync(path.resolve(base,file),"utf8");
const data={LusgateAssets:{}};
for(const f of ["town","mesh/list","mesh/levels","mesh/waterway.glb","mesh/backarcade.glb","mesh/waterends.glb"])
  vm.compileFunction(read(f+".js"),["window"])(data);
const town=require("../coast/lusgate/civic.js").build(data.LusgateTown,data.LusgateLanes,
  require("../coast/lusgate/layout.js"),require("../coast/lusgate/bridle.js"),require("../coast/lusgate/streets.js"));
const channels=A.assemble(town.rows),of=kind=>channels.rows.filter(r=>r[0]===kind);
const half=167/12,point=(m,x,h,z=0)=>[0,4,8].map(a=>m[a]*x+m[a+1]*(h-.005*x)+m[a+2]*z+m[a+3]);
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00002,[a,b].join(" ≠ "));

// Read both the GLB and the separately installed distant index stream. UV
// islands keep separate vertices, even where the physical seam is closed.
function asset(key){
  const src=Buffer.from(data.LusgateAssets[key],"base64"),size=src.readUInt32LE(12);
  const gltf=JSON.parse(src.toString("utf8",20,20+size)),info=data.LusgateList[key];
  assert.equal(src.length,info.bytes);
  assert.equal(crypto.createHash("sha256").update(src).digest("hex").slice(0,10),info.sha);
  function attr(i){
    const acc=gltf.accessors[i],view=gltf.bufferViews[acc.bufferView];
    const Type=acc.componentType===5123?Uint16Array:Float32Array;
    const start=src.byteOffset+28+size+(view.byteOffset||0)+(acc.byteOffset||0);
    return new Type(src.buffer,start,acc.count*({SCALAR:1,VEC2:2,VEC3:3})[acc.type]);
  }
  const parts=gltf.meshes.map(({primitives},i)=>{
    const p=primitives[0],a=p.attributes,pos=attr(a.POSITION),idx=attr(p.indices);
    const levels=[idx],lite=data.LusgateLevels[key]?.[i];
    if(lite){
      const [count,length,step,b64]=lite;
      assert.equal(count,pos.length/3);assert.equal(length,idx.length);assert.equal(step,2);
      levels.push(new Uint16Array(Uint8Array.from(Buffer.from(b64,"base64")).buffer));
      assert.ok(levels[1].length<idx.length);
    }
    return {name:gltf.materials[p.material].name,pos,uv:attr(a.TEXCOORD_0),n:attr(a.NORMAL),levels};
  });
  assert.equal(parts.reduce((s,a)=>s+a.levels[0].length/3,0),info.faces);
  return parts;
}
const [stone,water]=asset("waterway"),caps=asset("waterends"),dry=asset("backarcade");
test("渠身、涵口、水体及干拱的每级实装网格均有 UV，焊合后每条边恰有两个反向邻面",()=>{
  assert.deepEqual([stone.name,water.name,caps[0].name],["Lusgate-voussoirs","Lusgate-course","Lusgate-return"]);
  assert.deepEqual(dry.map(p=>p.name),[stone.name]);
  for(const {name,pos,uv,n,levels} of [stone,water,...caps,...dry]){
    assert.equal(uv.length*3,pos.length*2);assert.equal(pos.length,n.length);
    const ids=new Map(),weld=[];
    for(let j=0;j<pos.length;j+=3){
      const key=pos[j]+","+pos[j+1]+","+pos[j+2];
      if(!ids.has(key))ids.set(key,ids.size);
      weld.push(ids.get(key));
      assert.ok(Math.abs(Math.hypot(n[j],n[j+1],n[j+2])-1)<.001);
    }
    for(const idx of levels){
      const edges=new Map();
      function edge(a,b){
        assert.ok(a!==b&&a!==undefined&&b!==undefined);
        const slot=Math.min(a,b)*ids.size+Math.max(a,b);
        const mask=a>b?1:2;
        assert.ok(!(edges.get(slot)&mask),"重复的有向边 "+name);
        edges.set(slot,(edges.get(slot)||0)|mask);
      }
      for(let j=0;j<idx.length;j+=3){
        const a=idx[j],b=idx[j+1],c=idx[j+2];
        edge(weld[a],weld[b]);edge(weld[b],weld[c]);edge(weld[c],weld[a]);
        const area=(uv[2*b]-uv[2*a])*(uv[2*c+1]-uv[2*a+1])-(uv[2*c]-uv[2*a])*(uv[2*b+1]-uv[2*a+1]);
        assert.ok(Math.abs(area)>1e-12,"UV "+name+" "+j);
      }
      for(const count of edges.values())assert.equal(count,3,name);
    }
  }
});
test("跨段的半墩共用同一道石缝，近看和远景均保持两侧 UV 连续",()=>{
  for(const {pos,uv,levels} of [stone,dry[0]])for(const idx of levels){
    const ends=[new Map(),new Map()];
    for(const i of new Set(idx)){
      const x=pos[i*3],y=pos[i*3+1]+.005*x,z=pos[i*3+2];
      // The dressed pier runs from the foundation through the impost.
      if(Math.abs(Math.abs(x)-half)>.00001||y<-.129||y>4.901||Math.abs(z)<1.2||uv[2*i+1]>.54)continue;
      const id=Math.round(y*1000)+","+Math.round(z*1000);
      ends[+(x>0)].set(id,[uv[i*2],uv[i*2+1]]);
    }
    assert.ok(ends[0].size>18);
    assert.deepEqual(ends[0],ends[1]);
  }
});
test("六段西渠与两段南渠顺坡续接，四座涵口收在首尾，马道承重拱保持干燥",()=>{
  assert.equal(of("waterway").length,8);assert.equal(of("waterends").length,4);
  assert.deepEqual(of("backarcade"),town.rows.filter(([k,,band])=>k==="backarcade"&&band.startsWith("bridle:")));
  assert.equal(of("backarcade").length,14);
  const ends=of("waterends");
  for(const [i,band] of ["arch","street-arcade"].entries()){
    const course=of("waterway").filter(r=>r[2].startsWith("channel:"+band+":")).map(r=>r[1]);
    assert.equal(course.length,[6,2][i]);
    for(const [j,m] of course.entries()){
      assert.ok(point(m,half,9.84)[1]<point(m,-half,9.84)[1]);
      if(j)for(const z of [-1.82,0,1.82]){
        const p=point(course[j-1],half,9.84,z),q=point(m,-half,9.84,z);
        for(let k=0;k<3;k++)close(p[k],q[k]);
      }
      for(let s=0;s<=3;s++)for(const z of [-1.47,0,1.47]){
        const [x,y,v]=point(m,half*(2*s/3-1),-2.12,z);
        assert.ok(V.terrain.sample(x,v,false).y>y,"浮墩 "+[x,y,v]);
      }
    }
    for(const j of [0,1]){
      const p=point(course[j?course.length-1:0],j?half:-half,9.84),k=2*i+j;
      const q=point(ends[k][1],0,9.84);
      p.forEach((value,a)=>close(value,q[a]));
      close(channels.mouths[2*k],p[0]);close(channels.mouths[2*k+1],p[2]);
    }
  }
});

// Intersect a vertical line with the actual projected triangles. This catches
// tall stray stones even if the outline still looks intact from below.
function span(part,idx,x,z){
  let lo=Infinity,hi=-Infinity;
  const a=part.pos;
  for(let k=0;k<idx.length;k+=3){
    const p=idx[k]*3,q=idx[k+1]*3,r=idx[k+2]*3;
    const u=a[q]-a[p],v=a[q+2]-a[p+2],s=a[r]-a[p],t=a[r+2]-a[p+2],det=u*t-v*s;
    if(Math.abs(det)<1e-10)continue;
    const b=((x-a[p])*t-(z-a[p+2])*s)/det,c=(u*(z-a[p+2])-v*(x-a[p]))/det;
    if(b< -1e-7||c< -1e-7||b+c>1.0000001)continue;
    const y=a[p+1]*(1-b-c)+b*a[q+1]+c*a[r+1]+x*.005;
    lo=Math.min(lo,y);hi=Math.max(hi,y);
  }
  return {lo,hi};
}
test("两级渠底与波谷保持净距，外沿高于波峰，拱腹贯通，涵口有进深",()=>{
  for(const [level,idx] of stone.levels.entries()){
    for(let i=0;i<=36;i++){
      const x=(i/18-1)*(half-.022);
      for(const z of [-.818,.02,.818]){
        const bed=span(stone,idx,x,z),surface=span(water,water.levels[level],x,z);
        assert.ok(surface.hi>9.83&&surface.hi<9.85);
        assert.ok(bed.hi<surface.hi-.10&&bed.hi>surface.lo,"穿石或空底 "+[x,z,bed.hi,surface.hi]);
      }
      for(const z of [-1.28,1.28])assert.ok(span(stone,idx,x,z).hi>9.96);
      for(const z of [-.94,.94])assert.ok(span(stone,idx,x,z).hi>9.89,"浪峰露出渠帮 "+[x,z]);
    }
    for(const x of [-167/18,0,167/18]){
      assert.ok(span(stone,idx,x,0).lo>7.1);
      assert.ok(span(dry[0],dry[0].levels[0],x,0).hi>10);
    }
    const grille=caps[0],lip=span(grille,grille.levels[level],-.72,.05);
    assert.ok(lip.lo>10.35&&lip.hi>10.79);
    assert.ok(span(grille,grille.levels[level],-.064,.05).lo<9.62);
  }
});
test("近远渠段沿用同一时钟与波相，低画质省去第二次水纹采样，石材不挂水流着色器",()=>{
  const engine={};vm.compileFunction(read("../../vendor/three.file.min.js"),["window"])(engine);
  const clock={value:2},plain={name:stone.name};
  A.water(plain,clock,false,channels.mouths);assert.equal(plain.onBeforeCompile,undefined);
  for(const low of [false,true]){
    const m={name:water.name},s={...engine.RiftFileThree.ShaderLib.standard,uniforms:{}};
    A.water(m,clock,low,channels.mouths);m.onBeforeCompile(s);
    assert.equal(s.uniforms.courseTime,clock);assert.equal(s.uniforms.courseMouths.value.length,8);
    assert.equal(s.fragmentShader.match(/texture2D\(map,/g).length,low?1:2);
    assert.match(s.fragmentShader,/foamBand/);assert.match(s.vertexShader,/transformed\.y\+=/);
  }
  for(const idx of water.levels){
    const start=[],end=[];
    for(const i of new Set(idx)){
      const x=water.pos[3*i],z=water.pos[3*i+2];
      if(Math.abs(Math.abs(x)-half)>.001||water.pos[3*i+1]+x*.005<9.8)continue;
      if(Math.abs(water.uv[2*i]-(x<0?0:6))<.001)(x<0?start:end).push(z);
    }
    assert.ok(start.length>3);assert.deepEqual(start.sort(),end.sort());
  }
});
