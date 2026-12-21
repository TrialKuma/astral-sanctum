const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"..");
test("预装的地形任务只需要静态布局，不依赖浏览器或动态脚本",async()=>{
  const landscape={groups:[],props:[{key:"demo"}],guides:[]};
  const c=vm.createContext({Grande:{hero:"ric"},GrandeData:{},GrandeRoutes:{},Coast:{layout:{id:7}}});
  for(const file of ["platform","scenery"])vm.runInContext(fs.readFileSync(path.join(root,"coast",file+".js"),"utf8"),c);
  const platform=c.CoastPlatform.create({workers:{available:true,async run(name,data){
    assert.equal(name,"scenery");
    assert.deepEqual(Object.keys(data),["hero","tables","routes","extensions"]);
    assert.equal(data.hero,"ric");
    assert.equal(data.extensions.layout,c.Coast.layout);
    return {landscape};
  }}});
  assert.equal(await c.prepareScenery(platform),landscape);
});
test("场景工作线程法线、纹理坐标和可见性边界与原网格逐顶点一致",()=>{
  const c={console,AbortController,AbortSignal,performance,URL,TextDecoder,TextEncoder,URLSearchParams,location:{search:"?hero=knibbs"},localStorage:{getItem(){}}};
  c.window=c.self=c;vm.createContext(c);
  for(const file of ["vendor/three.file.min",...["platform","config/tables-data","config/table-codec","grande","guild-kit","guild-frontier","guild-guide","guild","spells","chart","tuning","model","scenery"].map(n=>"coast/"+n)])
    vm.runInContext(fs.readFileSync(path.join(root,file+".js"),"utf8"),c,{filename:file});
  const parts=vm.runInContext("generateScenery().landscape.groups",c);
  const T=c.RiftFileThree;
  let total=0,normalError=0,sphereError=0;
  for(const part of parts){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.BufferAttribute(part.vertices,3));
    if(part.indices)g.setIndex(new T.BufferAttribute(part.indices,1));
    g.computeVertexNormals();g.computeBoundingSphere();
    const ns=g.attributes.normal.array;
    for(let i=0;i<ns.length;i++)normalError=Math.max(normalError,Math.abs(ns[i]-part.normals[i]));
    const [x,y,z,r]=part.sphere;
    sphereError=Math.max(sphereError,new T.Vector3(x,y,z).distanceTo(g.boundingSphere.center),Math.abs(r-g.boundingSphere.radius));
    total+=ns.length/3;
    if(part.kind==="trail"||part.kind==="ground"){
      const pitch=part.zone==="port"?(part.kind==="ground"?16:5.4):4;
      for(let i=0,j=0;i<part.vertices.length;i+=3,j+=2){
        assert.equal(part.uvs[j],Math.fround(part.vertices[i]/pitch));
        assert.equal(part.uvs[j+1],Math.fround(part.vertices[i+2]/pitch));
      }
    }
  }
  assert.ok(total>100000);
  assert.equal(normalError,0);assert.equal(sphereError,0);
});
test("按块装载草叶保持随机种子和顺序，经过地图不重新分配",()=>{
  const c={console,AbortController,AbortSignal,performance,URL,TextDecoder,TextEncoder,URLSearchParams,location:{search:"?hero=knibbs"},localStorage:{getItem(){}}};
  c.window=c.self=c;vm.createContext(c);
  for(const file of ["vendor/three.file.min",...["platform","config/tables-data","config/table-codec","grande","guild-kit","guild-frontier","guild-guide","guild","spells","chart","tuning","model","autumn"].map(n=>"coast/"+n)])
    vm.runInContext(fs.readFileSync(path.join(root,file+".js"),"utf8"),c,{filename:file});
  const [T,art,autumn,coast]=vm.runInContext("[RiftFileThree,CoastArt,AutumnCoast,Coast]",c);
  const a=art.rng(2721),b=art.rng(2721);
  for(const n of [575,140,575]){
    const delayed=art.rng(b.reserve(n));
    for(let i=0;i<n;i++)assert.equal(delayed(),a());
    assert.equal(a(),b());
  }
  const scene=new T.Scene(),props=[-154,-112].map(x=>({zone:"port",key:"grove",scale:1,x,z:336}));
  const update=autumn.plant(T,scene,{props},coast.floor),focus={x:-150,z:335};
  assert.equal(scene.children.length,1);
  update(1,true,focus,()=>true);assert.equal(scene.children.length,1);
  update(2,false,focus,x=>x< -135);assert.equal(scene.children.length,2);
  const first=scene.children[1];assert.ok(first.geometry.attributes.position.count>=460);
  update(3,false,focus,x=>x>= -135);assert.equal(scene.children.length,3);
  assert.equal(first.visible,false);
  update(4,false,focus,x=>x< -135);assert.equal(scene.children.length,3);
  assert.equal(first.visible,true);assert.equal(first,scene.children[1]);
});
