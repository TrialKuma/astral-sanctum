"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

// Read the published scans with the game's loader. No browser or persistent save.
function region(id){
  const c=vm.createContext({Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
    ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,atob,
    createImageBitmap:async()=>({width:1,height:1,close(){}})});
  c.window=c.self=c;
  const load=name=>vm.runInContext(fs.readFileSync(path.join(__dirname,"..",name+".js"),"utf8"),c,{filename:name});
  c.grandeAsset=async(file,name)=>{load("coast/assets/"+file+".glb");return c[name];};
  for(const file of ["vendor/three.file.min","vendor/gltf.file","coast/platform","coast/"+id,"coast/"+id+"-actors"])load(file);
  return {T:c.RiftFileThree,r:c.GrandeRegion};
}
const body=root=>root.getObjectByProperty("isSkinnedMesh",true);
function sameBinding(mesh,base,second){
  assert.notEqual(mesh.geometry,base.geometry);
  assert.equal(mesh.geometry,second.geometry);
  assert.notEqual(mesh.skeleton,second.skeleton);
  assert.equal(mesh.material.map,base.material.map);
  assert.deepEqual(mesh.geometry.index.array,base.geometry.index.array);
  for(const key of ["uv","skinIndex","skinWeight"])
    assert.deepEqual(mesh.geometry.attributes[key].array,base.geometry.attributes[key].array);
  assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite));
}

test("行者两侧晶簇高低错落，头盔露出，拳脚与首领晶壳保留原绑定",async()=>{
  const {T,r}=region("plorant");
  r.templates=await r.readScans("actors","light",s=>Uint8Array.from(Buffer.from(s,"base64")));
  const base=body(r.templates.get("golem")),site={...r.sites.find(s=>s.skin==="guard"),home:r.id};
  const original=base.geometry.attributes.position.array.slice();
  const make=()=>body(r.spawn(T,site)),mesh=make();
  sameBinding(mesh,base,make());
  const boss=r.spawn(T,r.sites.find(s=>s.skin==="golem"));
  assert.ok(boss.getObjectByName("双系魔晶核心"));
  assert.deepEqual(base.geometry.attributes.position.array,original);
  const p=base.geometry.attributes.position,q=mesh.geometry.attributes.position;
  let high=-Infinity,low=-Infinity,visor=-Infinity,rear=-Infinity,blade=0;
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<=.361)for(const k of ["getX","getY","getZ"])assert.ok(Math.abs(p[k](i)-q[k](i))<1e-6);
    if(q.getX(i)>.18&&p.getZ(i)>.06)high=Math.max(high,q.getY(i));
    if(q.getX(i)>.18&&p.getZ(i)<0)rear=Math.max(rear,q.getY(i));
    if(q.getX(i)<-.18)low=Math.max(low,q.getY(i));
    if(Math.abs(q.getX(i))<.093&&p.getZ(i)>.19)visor=Math.max(visor,q.getY(i));
    if(p.getX(i)<-.3)blade=Math.max(blade,p.getX(i)-q.getX(i));
  }
  // Two distinct ridges above the visor, without the old single high slab.
  assert.ok(high>rear+.02&&rear>low+.07&&low>visor&&visor>.93);
  assert.ok(high-low<.19&&blade>.04&&blade<.07);
  assert.ok(r.pinHeight(site)>high*4.82*.428*site.size);
  assert.equal(r.pinHeight({...site,home:"guild"}),undefined);
});

test("紫雾街四名岩晶行者与尼布斯同量级，靠近时收肘，战斗比例和精英不变",async()=>{
  const {Expedition}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  const members=Expedition.create().state.mobs.filter(m=>m.site.id==="pl-224");
  assert.equal(members.length,4);
  const {T,r}=region("plorant");
  r.templates=await r.readScans("actors","light",s=>Uint8Array.from(Buffer.from(s,"base64")));
  const site=members[0].site,actor=r.spawn(T,site),mesh=body(actor);
  const m={site,x:0,z:0,phase:0,broken:0,flash:0,dir:0,anim:0};
  const other={x:3,z:0};m.group=[m,other];
  const v=new T.Vector3(),hero=2.467;
  function pose(){
    r.updateMob(actor,m,0,0);actor.updateMatrixWorld(true);mesh.skeleton.update();
    let visor=0,tip=0,width=0;
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
      if(Math.abs(v.x)<.165&&v.z>.12)visor=Math.max(visor,v.y);
      tip=Math.max(tip,v.y);
      if(v.y<1.1)width=Math.max(width,Math.abs(v.x)*2);
    }
    return {visor,tip,width};
  }
  const standing=pose();
  assert(standing.visor>.9*hero&&standing.visor<hero);
  assert(standing.tip>hero&&standing.tip<r.pinHeight(site)-.1);
  assert(standing.width<2.15);
  other.x=1.58;
  assert(pose().width<standing.width-.12);
  assert.equal(site.size,.92*.74);
  assert.equal(actor.scale.x,.428*site.size);
  assert.equal(r.pinHeight({...site,elite:true}),site.size*2.63);
  assert.equal(r.pinHeight({...site,leader:true}),site.size*2.63);
  assert.equal(r.pinHeight({...site,formation:null}),site.size*2.63);
});

test("紫雾街行者追击拐弯时错肩，保留出手、移动速度和原地归队",()=>{
  const {Expedition}=require("./helpers/campaign.cjs")({hero:"haart"});
  for(const angle of [0,Math.PI/2,Math.PI]){
    const g=Expedition.create(),s=g.state,p=s.player;
    const crew=s.mobs.filter(m=>m.site.id==="pl-224");
    s.mobs.splice(0,s.mobs.length,...crew);s.running=true;
    let swings=0;
    for(let j=0;j<360;j++){
      const yaw=angle+.095*Math.sin(j*.1),radius=7.5-5.1*Math.sin(Math.PI*j/120);
      p.x=j<140?crew[0].site.x+Math.cos(yaw)*radius:-1528;
      p.z=j<140?crew[0].site.z+Math.sin(yaw)*radius:339;
      p.inv=3;
      const old=crew.map(m=>[m.x,m.z]);
      g.step(.05);
      for(const m of crew){
        if(m.dead)continue;
        if(m.action?.pending)swings++;
        const [x,z]=old[m.member];
        assert(Math.hypot(m.x-x,m.z-z)<=.05*m.site.moveSpeed+.001);
        for(const o of crew)if(!o.dead&&o.member>m.member&&o.aggressive&&m.aggressive)
          assert(Math.hypot(m.x-o.x,m.z-o.z)>1.73);
      }
    }
    assert(swings>0);
    assert(crew.every(m=>m.dead||(!m.returning&&Math.hypot(m.x-m.site.x,m.z-m.site.z)<.01)));
  }
});

test("北方外叉仅展宽齿腹，水母仅展宽外须，栈市水母灯保持原貌",async()=>{
  const {T,r}=region("north-ebisdo");
  await r.prepare(T,"light");
  for(const skin of ["hunter","jelly"]){
    const site={...r.sites.find(s=>s.skin===skin),regionSite:true};
    const make=()=>body(r.spawn(T,site)),base=body(r.templates.get(skin)),mesh=make();
    sameBinding(mesh,base,make());
    const p=base.geometry.attributes.position,q=mesh.geometry.attributes.position;
    let span=0;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i);
      assert.equal(q.getY(i),y);assert.equal(q.getZ(i),p.getZ(i));
      if(skin==="hunter"?x<.59||y<=1.5||y>=2.08:y<=.265||y>=1.105||Math.abs(x)<=.465)
        assert.equal(q.getX(i),x);
      span=Math.max(span,Math.abs(q.getX(i)-x));
    }
    assert.ok(span>(skin==="hunter"?.08:.21));
  }
  assert.equal(body(r.lightJelly(T,0).o).geometry,body(r.templates.get("jelly")).geometry);
});
