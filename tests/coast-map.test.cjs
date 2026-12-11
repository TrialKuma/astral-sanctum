const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({Math});
for (const file of ["chart.js","model.js"]) {
  vm.runInContext(readFileSync(path.join(__dirname,"../coast",file),"utf8"),context,{filename:file});
}
const {coast,sceneryKeys} = vm.runInContext(
  "({coast: Coast, sceneryKeys: [...new Set(CoastArt.landscape().props.map(p => p.key))]})",context
);

test("离线资源包含场景使用的模型、顶点绘色、内嵌纹理和动作轨道", () => {
  const packed=readFileSync(path.join(__dirname,"../coast/assets/isles.glb.js"),"utf8");
  const glb=Buffer.from(vm.runInNewContext(packed+";CoastGLB"),"base64");
  assert.equal(glb.toString("ascii",0,4),"glTF");
  assert.equal(glb.readUInt32LE(8),glb.length);
  const g=JSON.parse(glb.toString("utf8",20,20+glb.readUInt32LE(12)));
  const roots=g.scenes[g.scene].nodes.map(j=>g.nodes[j].name);
  const used=new Set(["pilot",...sceneryKeys,...coast.sites.map(s=>s.isBoss?s.type:s.kind)]);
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
