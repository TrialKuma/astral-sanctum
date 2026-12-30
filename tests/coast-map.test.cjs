const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({Math});
for (const file of ["chart.js","model.js"]) {
  vm.runInContext(readFileSync(path.join(__dirname,"../coast",file),"utf8"),context,{filename:file});
}
const {coast,props} = vm.runInContext("({coast: Coast, props: CoastArt.landscape().props})",context);
const sceneryKeys = new Set(props.map(p=>p.key));

function unpackLibrary(file,name) {
  const packed=readFileSync(path.join(__dirname,"../coast/assets",file+".glb.js"),"utf8");
  const glb=Buffer.from(vm.runInNewContext(packed+";"+name),"base64");
  assert.equal(glb.toString("ascii",0,4),"glTF");
  assert.equal(glb.readUInt32LE(8),glb.length);
  const size=glb.readUInt32LE(12);
  return {doc:JSON.parse(glb.toString("utf8",20,20+size)),bin:glb.subarray(28+size)};
}

const embeddedLibrary=(file,name)=>unpackLibrary(file,name).doc;

test("离线资源包含场景使用的模型、顶点绘色、内嵌纹理和动作轨道", () => {
  const g=embeddedLibrary("isles","CoastGLB");
  const roots=g.scenes[g.scene].nodes.map(j=>g.nodes[j].name);
  const used=new Set(["pilot",...sceneryKeys,...coast.sites.filter(s=>!s.resource).map(s=>s.isBoss?s.type:s.kind)]);
  for(const key of used)assert(roots.includes("lib_"+key),key);
  for(const image of g.images)assert(Number.isInteger(image.bufferView));
  assert(g.images.length>0 && g.buffers.every(b=>!b.uri));
  for(const mesh of g.meshes)for(const p of mesh.primitives){
    assert(Number.isInteger(p.attributes.COLOR_0),mesh.name);
    if(g.materials[p.material].pbrMetallicRoughness.baseColorTexture)assert(Number.isInteger(p.attributes.TEXCOORD_0),mesh.name);
  }
  for(const name of ["Lantern","Windmill","Sidereal","Stride","Threat","Scuttle","Drift"]){
    const clip=g.animations.find(a=>a.name===name);
    assert(clip?.channels.some(c=>g.nodes[c.target.node]&&clip.samplers[c.sampler]),name);
  }
});

test("尼布斯精细档保留六段战斗移动、三段表情、跑步手型和步幅信息",()=>{
  const g=embeddedLibrary("knibbs","NavigatorGLB");
  for(const name of ["Idle","Run","Cast","Hit","Ward","Evade","Listen","Portrait","Watch"]){
    assert.ok(g.animations.find(a=>a.name===name)?.channels.length);
  }
  const run=g.animations.find(a=>a.name==="Run");
  assert.equal(run.channels.filter(c=>c.target.path==="weights").length,4);
  const duration=g.accessors[run.samplers[0].input].max[0];
  assert.ok(Math.abs(duration-.66)<.0001);
  assert.equal(g.asset.extras.Run.cycleTravelMeters,2.67);
  assert.ok(g.images.every(i=>Number.isInteger(i.bufferView)));
});

test("长明渡实装三组建筑、两种树和实体转灯，离线材质带法线及粗糙度", () => {
  const g=embeddedLibrary("harbor","HarborGLB");
  const models=props.filter(p=>p.model);
  const roots=g.scenes[g.scene].nodes.map(j=>g.nodes[j].name);
  assert.deepEqual([...new Set(models.map(p=>p.model))].sort(),["chartHouse","sailShop","tideLight"]);
  for(const {model,x,z,zone} of models){
    assert.equal(zone,"port");
    assert(roots.includes("lib_"+model),model);
    assert(!coast.walkable(x,z),model);
  }
  assert(g.buffers.every(b=>!b.uri));
  assert(g.images?.length && g.images.every(im=>Number.isInteger(im.bufferView)));
  for(const mesh of g.meshes)for(const p of mesh.primitives){
    assert(Number.isInteger(p.attributes.COLOR_0),mesh.name);
    assert(g.accessors[p.indices].count>0,mesh.name);
  }
  for(const key of ["shoreFir","shoreOak"])assert(roots.includes("lib_"+key));
  for(const finish of ["Lime","Stone","Slate","Shutter","Wood","Sill"]){
    const m=g.materials.find(m=>m.name==="Headland / "+finish);
    assert(m?.normalTexture && m.pbrMetallicRoughness?.metallicRoughnessTexture,finish);
  }
  const clip=g.animations.find(c=>c.name==="Lantern");
  const rotation=clip?.channels.find(c=>c.target.path==="rotation"&&g.nodes[c.target.node].name==="tideLight_Fresnel");
  assert(rotation);
  assert(g.accessors[clip.samplers[rotation.sampler].input].count>2);
});

test("港口预览和游戏的离线纹理、天空及岩岸扫描可独立读取",()=>{
  const assets=name=>readFileSync(path.join(__dirname,"../coast/assets",name),"utf8");
  const skyPack=assets("headland.glb.js");
  const sky=Buffer.from(vm.runInNewContext(skyPack+";HarborSky"),"base64");
  assert.match(sky.toString("ascii",0,512),/FORMAT=32-bit_rle_rgbe/);
  const shore=embeddedLibrary("headland","HeadlandGLB");
  assert(shore.nodes.some(n=>n.name==="coast_land_rocks_03"));
  assert(shore.nodes.some(n=>n.name==="coastal_cliff_02"));
  assert(shore.images.every(img=>Number.isInteger(img.bufferView)));
  const maps=vm.runInNewContext(assets("shore_tex.js")+";ShoreMaps");
  for(const key of ["grass","grass_normal","gravel","gravel_normal"]){
    const bytes=Buffer.from(maps[key],"base64");
    assert.equal(bytes.readUInt16BE(0),0xffd8);
    assert.equal(bytes.readUInt16BE(bytes.length-2),0xffd9);
  }
});

test("秋潮轻量档保留尼布斯步幅、九段动作、地标与灯光动画",()=>{
  const runner=embeddedLibrary("knibbs-field","NavigatorGLB");
  const harbor=embeddedLibrary("harbor-field","HarborGLB");
  const expected=["Cast","Evade","Hit","Idle","Run","Ward","Listen","Portrait","Watch"];
  assert.deepEqual(runner.animations.map(a=>a.name).sort(),expected.sort());
  assert.equal(runner.asset.extras.Run.cycleTravelMeters,2.67);
  const triangles=runner.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+runner.accessors[p.indices].count/3,0);
  assert.ok(triangles>0 && triangles<=100000);
  for(const key of ["chartHouse","sailShop","tideLight"])assert.ok(harbor.nodes.some(n=>n.name==="lib_"+key));
  assert.ok(harbor.animations.some(a=>a.name==="Lantern"));
  for(const glb of [harbor,runner]){
    assert.ok(glb.images.every(i=>Number.isInteger(i.bufferView)));
    assert.ok(glb.buffers.every(b=>!b.uri));
  }
});

test("南艾比斯度街屋的两档模型共用完整门扇，最小户型也留出尼布斯的肩宽和身高",()=>{
  const houses=props.filter(p=>p.model==="chartHouse");
  const window={};
  vm.runInNewContext(readFileSync(path.join(__dirname,"../coast/harbor-street.js"),"utf8"),{window});
  const sizes=houses.map(p=>{
    const root={scale:{x:p.scale,y:p.scale,z:p.scale},getObjectByName(){},traverse(){}};
    window.HarborStreet.dress({},root,p);
    assert.equal(root.scale.x,p.scale);
    assert.equal(root.scale.z,p.scale);
    return root.scale;
  });
  assert.ok(sizes.length);
  const inspect=file=>{
    const {doc:g,bin}=unpackLibrary(file,"HarborGLB");
    const house=g.nodes.find(n=>n.name==="lib_chartHouse");
    const models=house.children.map(j=>g.meshes[g.nodes[j].mesh]);
    const wall=models.find(m=>m.name==="chartHouse_House");
    const positions=role=>{
      const part=wall.primitives.find(p=>g.materials[p.material].name==="Headland / "+role);
      const a=g.accessors[part.attributes.POSITION],v=g.bufferViews[a.bufferView];
      assert.equal(a.componentType,5126);
      return Array.from({length:a.count},(_,i)=>{
        const offset=(v.byteOffset||0)+(a.byteOffset||0)+i*(v.byteStride||12);
        const [x,y,d]=[0,4,8].map(j=>bin.readFloatLE(offset+j));
        return {x,y,d};
      });
    };
    // The back face of the inset door is the deepest painted surface.
    // Read the actual vertices, excluding the shutters and porch above it.
    const paint=positions("Shutter"),back=Math.min(...paint.map(p=>p.d));
    const leaf=paint.filter(p=>Math.abs(p.d-back)<.001);
    const half=Math.max(...leaf.map(v=>Math.abs(v.x)));
    const jamb=leaf.filter(v=>Math.abs(v.x)>half-.001).map(v=>v.y);
    const clear=Math.max(...jamb)-Math.min(...jamb);
    for(const {x,y} of sizes){
      // Knibbs' standing mesh is 1.31 wide by 2.46 high in field units.
      assert.ok(half*2*x>1.43&&clear*y>2.58);
    }
    const steps=positions("Sill").filter(p=>p.y<.5&&p.d>2.24);
    assert.ok(steps.some(p=>p.d>3));
    assert.ok(steps.every(p=>Math.hypot(p.x,p.d)<3.08));
    assert.ok(Math.abs(Math.max(...steps.map(p=>p.y))-Math.min(...jamb))<.001);
    const count=models.flatMap(m=>m.primitives).reduce((n,p)=>n+g.accessors[p.indices].count/3,0);
    return {half,clear,count};
  };
  const full=inspect("harbor"),field=inspect("harbor-field");
  assert.equal(full.half,field.half);
  assert.equal(full.clear,field.clear);
  assert.ok(field.count<5000&&field.count<full.count*.5);
});

test("出生点直达两只首猎的两米通道不会被灯塔与渔市挡住",()=>{
  const {x,z}=coast.spawn;
  const hunts=coast.sites.filter(s=>s.role==="dock");
  assert.equal(hunts.length,2);
  for(const target of hunts){
    const dx=target.x-x,dz=target.z-z,d=Math.hypot(dx,dz);
    for(let k=0;k<=80;k++)for(const side of [-1,-.5,0,.5,1]){
      assert(coast.walkable(x+dx*k/80+dz*side/d,z+dz*k/80-dx*side/d,false),target.id+" / "+k);
    }
  }
});

test("通道两侧、埠头与海图上的进出路线在场景布置后仍可通行", () => {
  for (const b of [...coast.bridges,...coast.piers]) {
    for (let step=0;step<=60;step++) {
      const t=step/60,p=coast.crossing(b,t);
      for (const offset of [-.25,0,.25]) {
        const side=offset*coast.widthAt(b,t),x=p.x-side*p.dz,z=p.z+side*p.dx;
        assert(coast.walkable(x,z,true),b.name+" at "+step+" / "+offset);
        assert(Number.isFinite(coast.floor(x,z)));
      }
    }
    for (const [id,socket] of [[b.from,b.a],[b.to,b.b]]) {
      if(b.style==="pier" && socket===b.b)continue;
      const trail=coast.approach(coast.byId.get(id),socket);
      assert.deepEqual(Array.from(trail[0]),Array.from(coast.warps[id]),b.name+" / "+id);
      assert.deepEqual(Array.from(trail.at(-1)),Array.from(socket));
    }
  }
});

// Flood fill the real collision mask in metre squares. A graph of island names
// alone cannot catch a blocked entrance or a second ungated route to the summit.
function reachable(open) {
  const x0=Math.floor(coast.bounds.minX)-4,z0=Math.floor(coast.bounds.minZ)-4;
  const width=Math.ceil(coast.bounds.maxX)-x0+5,height=Math.ceil(coast.bounds.maxZ)-z0+5;
  const visited=new Uint8Array(width*height),queue=new Int32Array(visited.length);
  const index=(x,z)=>(Math.round(z)-z0)*width+Math.round(x)-x0;
  const first=index(coast.spawn.x,coast.spawn.z);
  let head=0,tail=1;
  queue[0]=first;visited[first]=2;
  while(head<tail){
    const current=queue[head++];
    for(const delta of [-1,1,-width,width]){
      const next=current+delta;
      if(next<0||next>=visited.length||visited[next])continue;
      const x=x0+next%width,z=z0+Math.floor(next/width);
      if(!coast.walkable(x,z,open)){visited[next]=1;continue;}
      visited[next]=2;queue[tail++]=next;
    }
  }
  return (x,z)=>visited[index(x,z)]===2;
}

test("从长明渡步行可达全部营地与猎物，逆星台只在双印潮闸开放后连通", () => {
  const locked=reachable(false),open=reachable(true);
  const positions=[
    ...Object.entries(coast.warps).map(([home,[x,z]])=>({id:home,home,x,z})),
    ...coast.sites
  ];
  for(const {id,home,x,z} of positions){
    assert(coast.walkable(x,z,true),id);
    assert.equal(locked(x,z),home!=="star",id+" / closed");
    assert(open(x,z),id+" / open");
  }
  for(const [id,pools] of Object.entries(coast.pools)){
    const island=coast.byId.get(id);
    for(const [x,z] of pools)assert.equal(coast.walkable(island.x+x,island.z+z),false,id);
  }
});

test("猎场内没有可走到的装饰树，营地治疗点可达",()=>{
  for(const p of props)if(p.key==="pine"||p.key==="grove")assert.equal(coast.walkable(p.x,p.z,true),false);
  assert.ok(coast.walkable(coast.spring.x,coast.spring.z,true));
  for(const m of coast.sites)assert.ok(m.resource?m.poise===0:m.poise>0);
});
