"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const boot=require("./helpers/campaign.cjs");
const source=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");

// Older Node versions lack the browser's native incremental decoder.
class Bytes extends Uint8Array{}
if(!Bytes.prototype.setFromBase64)Bytes.prototype.setFromBase64=function(code){
  const decoded=Buffer.from(code,"base64");
  this.set(decoded);return {read:code.length,written:decoded.length};
};
const ctx=vm.createContext({Uint8Array:Bytes});
vm.runInContext(source("coast/lusgate/scene.js"),ctx);

test("卢城 HTTP 分块按原包逐字节复原，拒绝截断、错名和多余指令",async()=>{
  const key="lu-stud",file="coast/lusgate/mesh/"+key+".glb.js";
  const src=source(file),win={LusgateAssets:{}};
  vm.runInNewContext(src,{window:win});
  const original=Buffer.from(win.LusgateAssets[key],"base64");
  async function read(body,step){
    let i=0;
    const assets={utf8:q=>q,request:(url,options,consume)=>consume({
      ok:true,text:async()=>body,next:step?async()=>{
        if(i===body.length)return;
        const start=i;
        i=Math.min(body.length,i+(i<40?1:step));
        return body.slice(start,i);
      }:undefined
    })};
    return ctx.readLusgatePacket(assets,file,key,original.length);
  }
  for(const n of [0,65535,65536,65537])assert.deepEqual(Buffer.from(await read(src,n)),original);
  for(const bad of [src.slice(0,-12),src.replace(key,"x"),src+"other()"]){
    await assert.rejects(read(bad,65533),/文件未完整读取/);
  }
});

test("卢城共享图片只解一次，材质和采样器各自独立，失败后可以重试",async()=>{
  const images=new Map(),hashes={"0|baseColorTexture":"same"};
  let calls=0;
  const image={width:16};
  function parser(texture){
    const parser={json:{materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0}}}],textures:[texture]},
      async loadImageSource(){
        if(++calls===1)throw Error("图片损坏");
        return {image,flipY:true,clone(){return {...this}}};
      }};
    ctx.lusgateImages(parser,hashes,images);
    return parser;
  }
  const a=parser({source:0}),b=parser({extensions:{EXT_texture_webp:{source:2}}});
  await assert.rejects(a.loadImageSource(0),/图片损坏/);
  const x=await a.loadImageSource(0);
  x.flipY=false;
  const y=await b.loadImageSource(2);
  assert.notEqual(x,y);assert.equal(x.image,y.image);
  assert.equal(y.flipY,true);assert.equal(calls,2);
});

test("演员库首读失败时街区不能提前挂载，重试不清空成功的模型清单",async()=>{
  const {ctx:c,GrandeWorld}=boot({hero:"knibbs"});
  const district=GrandeWorld.get("lusgate"),actors=GrandeWorld.get("plorant");
  const scripts=[];let builds=0,tries=0,paddock=0;
  c.CoastPlatform.browser.assets.script=async src=>{scripts.push(src)};
  c.WildFauna={warm(key,close){assert.equal(key,"windram");assert.equal(close,true);paddock++;}};
  c.buildLusgateDistrict=async()=>{builds++;return ()=>({})};
  actors.readScans=async()=>{
    if(++tries===1)throw Error("演员包不完整");
    return new Map();
  };
  assert.equal(scripts.length,0);assert.equal(paddock,0);
  assert.ok(!district.pastureRequested);
  await assert.rejects(district.prepare({},"full"),/演员包不完整/);
  await new Promise(resolve=>setImmediate(resolve));
  assert.ok(!district.templates);assert.equal(builds,1);assert.ok(district.pastureRequested);
  await Promise.all([district.prepare({},"full"),district.prepare({},"full")]);
  assert.equal(district.templates,true);assert.equal(district.progress,1);
  assert.equal(builds,1);assert.equal(tries,2);assert.equal(paddock,1);
  assert.equal(scripts.filter(src=>src.includes("/mesh/list.js")).length,1);
});

test("南港不预下蓝草，折跃与直启各合并同一组请求，加载失败按原时限重试",async()=>{
  const engine={};
  vm.compileFunction(source("vendor/three.file.min.js"),["window"])(engine);
  const T={...engine.RiftFileThree,TextureLoader:class{
    async loadAsync(uri){assert.ok(uri.startsWith("data:image/"));return new T.Texture();}
  }};
  for(const direct of [false,true]){
    let now=0,draws=0,fail=!direct;
    const scripts=[],warnings=[],scene=new T.Scene(),r={pastureRequested:direct};
    const c=vm.createContext({atob,performance:{now:()=>now},console:{warn:e=>warnings.push(e)}});
    c.window=c;
    c.CoastPlatform={browser:{assets:{script:async url=>{
      const file=url.split("?")[0];scripts.push(file);
      if(fail&&file.endsWith("meadow-mask.js"))throw Error("断流");
      vm.runInContext(source(file),c);
    }}}};
    for(const file of ["wind","meadow"])vm.runInContext(source("coast/lusgate/"+file+".js"),c);
    c.LusgatePasture.create(T,scene,r,false,()=>draws++);
    assert.equal(scripts.length,direct?2:0);
    const task=r.preparePasture();
    assert.equal(r.preparePasture(),task);
    await task;
    if(fail){
      assert.equal(warnings.length,1);assert.equal(draws,0);
      now=5999;assert.equal(r.preparePasture(),null);assert.equal(scripts.length,2);
      now=6000;fail=false;
      await r.preparePasture();
    }
    await r.preparePasture();
    assert.equal(scripts.length,direct?2:4);assert.equal(draws,1);
    assert.equal(scene.children.length,1);assert.equal(scene.children[0].visible,false);
  }
});

test("首街预编译复用原材质，保留海岸光照和渲染器状态",()=>{
  const engine={};
  vm.compileFunction(source("vendor/three.file.min.js"),["window"])(engine);
  const T=engine.RiftFileThree,camera=new T.PerspectiveCamera(),scene=new T.Scene();
  scene.add(new T.DirectionalLight(),new T.HemisphereLight(),new T.PointLight());
  const lights=[new T.PointLight(),new T.PointLight()],sky=new T.Texture();
  const map=new T.Texture(),material=new T.MeshStandardMaterial({map});
  const root=new T.Group();
  root.add(new T.Mesh(undefined,material),new T.Mesh(undefined,material));
  let links=0,uploads=0;
  const renderer={isWebGLRenderer:true,toneMapping:T.NoToneMapping,localClippingEnabled:false,
    initTexture(tex){assert.equal(tex,map);uploads++;},
    compile(obj,eye,pass){
      assert.equal(obj,root);assert.equal(eye,camera);
      assert.equal(pass.environment,sky);assert.equal(pass.children.length,5);
      assert.equal(this.toneMapping,T.NeutralToneMapping);assert.ok(this.localClippingEnabled);
      links++;
    }};
  const prime=ctx.primeLusgate(T,{scene,renderer,camera},sky,lights);
  prime("lu-bed",root);assert.equal(links+uploads,0);
  prime("deck",root);prime("town",root);
  assert.equal(links,1);assert.equal(uploads,1);
  assert.equal(scene.children.length,3);assert.equal(scene.environment,null);
  assert.equal(renderer.toneMapping,T.NoToneMapping);assert.equal(renderer.localClippingEnabled,false);
  renderer.compile=()=>{throw Error("编译中断")};
  assert.throws(()=>prime("watch",root),/编译中断/);
  assert.equal(renderer.toneMapping,T.NoToneMapping);assert.equal(renderer.localClippingEnabled,false);
});

test("首次折跃只预编译一次最终可见的全场材质，保留既有绘制回调和室内等待",async()=>{
  const engine={};
  vm.compileFunction(source("vendor/three.file.min.js"),["window"])(engine);
  const T=engine.RiftFileThree,scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
  const actor=new T.Mesh(),house=new T.Mesh(),hidden=new T.Mesh();
  actor.frustumCulled=house.frustumCulled=hidden.frustumCulled=false;
  actor.visible=false;hidden.visible=false;
  scene.background=new T.Color(0x123456);scene.add(sun,hemi,actor,hidden);
  let links=0,original=0,doors=false;
  const before=scene.onBeforeRender=()=>original++;
  const renderer={toneMapping:0,toneMappingExposure:1,compile(pass,eye,root){
    assert.equal(root,scene);assert.equal(eye,camera);
    const visible=[];pass.traverse(o=>visible.push(o));
    assert.ok(visible.includes(actor)&&visible.includes(house)&&!visible.includes(hidden));
    links++;
  }};
  const r={id:"lusgate",x:0,z:0,rx:10,rz:10,prepare:async()=>{},
    mount({scene}){scene.background=new T.Color();scene.add(house);return {
      sky:new T.Texture(),update(){},waiting:()=>doors?"室内":""
    }}};
  const world={regions:new Map([[r.id,r]]),at:()=>r};
  const stream=vm.runInNewContext(source("coast/world-view.js")+"\nstreamWorld",{
    GrandeWorld:world,Coast:{bridges:[]},CoastDelivery:{catalog:{}}
  });
  const api=stream({T,scene,sun,hemi,renderer,library:{detail:"full"},redraw(){},platform:{time:()=>1}});
  const frame={p:{x:0,z:0},s:{},atlas:false,camera};
  assert.ok(api.blocked(frame.p));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(api.blocked(frame.p),"");
  api.update(frame);
  assert.equal(links,0);actor.visible=true;
  scene.onBeforeRender(renderer,scene,camera);
  assert.equal(scene.onBeforeRender,before);
  api.update(frame);scene.onBeforeRender(renderer,scene,camera);
  assert.equal(links,1);assert.equal(original,2);
  doors=true;assert.equal(api.blocked(frame.p),"室内");
});

test("卢城转镜分批预热真实材质，离开或切地图时暂停，回到原地不重复",()=>{
  const engine={};
  vm.compileFunction(source("vendor/three.file.min.js"),["window"])(engine);
  const T=engine.RiftFileThree,scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const sky=scene.environment=new T.Texture(),group=new T.Group();
  const stage={group,r:{},mounted:{sky}};
  const frames=[],idle=[],links=[];
  const platform={frame:fn=>frames.push(fn),idle:fn=>idle.push(fn)};
  const renderer={isWebGLRenderer:true,compile(pass,eye,root){
    assert.equal(eye,camera);assert.equal(root,scene);
    const batch=[];pass.traverse(o=>batch.push(o));
    assert.ok(batch.length>0&&batch.length<=3);links.push(...batch);
  }};
  const schedule=vm.runInNewContext(source("coast/world-view.js")+"\nwarmLusgateViews",{Coast:{bridges:[]}});
  const warm=schedule(T,scene,renderer,platform,stage);
  scene.add(group);
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute([0,0,0],3));
  const add=(name,mat)=>{
    const o=new T.Mesh(geo,mat);o.name=name;o.visible=false;group.add(o);return o;
  };
  const leaf=add("blade · ground");
  add("blade · ground",leaf.material);
  const drawn=add("lu-pot · trim");drawn.frustumCulled=false;drawn.visible=true;
  add("lu-pot · other",drawn.material);
  stage.r.queueWarm(drawn);assert.equal(frames.length,0);
  const sea=add("waterway · street-arcade"),cloud=add("LusgateBanks");
  const tree=add("海岸林 · pine"),unused=add("lu-bed");
  const ground=add("沉钟采场 / ground"),path=add("沉钟采场 / paths");
  const walker=new T.SkinnedMesh(geo);walker.name="马具学徒";walker.material.name="lu-groom";
  walker.material.customProgramCacheKey=()=>"LusgateCloth/1/1.519";
  walker.visible=false;group.add(walker);
  add("长明渡埠头 / ground",ground.material);
  warm(camera);warm(camera);assert.equal(frames.length,1);assert.equal(links.length,0);
  frames.shift()();warm(null);idle.shift()();assert.equal(links.length,0);
  warm(camera);frames.shift()();idle.shift()();assert.equal(links.length,3);
  scene.environment=null;frames.shift()();idle.shift()();assert.equal(links.length,3);
  scene.environment=sky;warm(camera);frames.shift()();idle.shift()();
  frames.shift()();idle.shift()();
  assert.deepEqual(new Set(links),new Set([leaf,sea,cloud,tree,ground,path,walker]));
  assert.equal(links.length,7);assert.equal(unused.visible,false);assert.equal(walker.visible,false);
  assert.equal(links.includes(drawn),false);
  const surface=add("canal");stage.r.queueWarm(surface);stage.r.queueWarm(surface);
  frames.shift()();idle.shift()();assert.equal(links.length,8);assert.equal(links[7],surface);
  warm(camera);assert.equal(frames.length,0);
});

test("西坡鹿群只准备一个现有渲染槽，皮肤失败和中途换档均不创建模型",async()=>{
  const creatures=[],seen=[];
  let fetched=0,created=0,loaded=false,locked=true;
  const game={state:{mobs:[
    {site:{kind:"windram",home:"lusgate"}},
    {site:{kind:"stag",home:"lusgate",coastRig:"cliff"},dead:true},
    ...[1,2].map(i=>({site:{kind:"stag",home:"lusgate",coastRig:"cliff",id:i}}))
  ]},canTravel:()=>!locked};
  const warm=vm.runInNewContext(source("coast/world-view.js")+"\nwarmLusgateHerd",{
    WildEncounters:{loaded:()=>loaded,warm:()=>{fetched++;}}
  });
  const spawn=site=>{created++;return {site};};
  const run=()=>warm(game,(i,site)=>creatures[i]??=spawn(site),o=>seen.push(o));
  await run();assert.equal(fetched,0);
  locked=false;await run();assert.equal(fetched,1);assert.equal(created,0);
  loaded=true;
  const switched=run();game.state.mobs[2]={...game.state.mobs[2]};await switched;
  assert.equal(created,0);
  await run();await run();
  assert.equal(created,1);assert.deepEqual(seen,[creatures[2],creatures[2]]);
  assert.equal(creatures[2].site,game.state.mobs[2].site);assert.equal(creatures[3],undefined);
  creatures[2].parent={};await run();assert.equal(seen.length,3);assert.equal(created,1);
});

test("海岸林预热使用带实例颜色的实际批次，不改变最终矩阵、颜色和显隐",()=>{
  const engine={};
  vm.compileFunction(source("vendor/three.file.min.js"),["window"])(engine);
  const T=engine.RiftFileThree,shore=require("../coast/lusgate/shore-grove.js");
  const coast={uplands:{coastBoxes:[{}],at:()=>({b:{coast:true,to:"lusgate"},y:0})}};
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute([0,0,0],3));
  const model=new T.Mesh(geo,new T.MeshStandardMaterial());
  const library={detail:"light",guild:{model:()=>model}};
  const p={key:"crag",x:2,y:0,z:-1,radius:1,scale:1,yaw:.5};
  function sample(warm){
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(),region={id:"lusgate"};
    let queued;
    if(warm)region.queueWarm=o=>{
      assert.ok(o.instanceColor);assert.equal(o.visible,false);queued=o;
    };
    const grove=shore.create(T,scene,region,coast,library,{prepare:m=>m});
    assert.ok(grove.take(p));
    grove.update({player:p,time:0},camera,false);
    const batch=scene.getObjectByName("海岸林 · 岩石");
    if(warm)assert.equal(batch,queued);
    return [batch.visible,batch.count,...batch.instanceColor.array,...batch.instanceMatrix.array];
  }
  assert.deepEqual(sample(false),sample(true));
});

test("引水廊人家只在海岸林石组到位后准备一格，原格可见时不隐藏",async()=>{
  const engine={};
  vm.compileFunction(source("vendor/three.file.min.js"),["window"])(engine);
  const T=engine.RiftFileThree,scene=new T.Scene(),group=new T.Group();
  const stage={r:{x:-876,z:632,rx:204,rz:172},group,mounted:{sky:scene.environment=new T.Texture()}};
  const camera=new T.PerspectiveCamera(),jobs=[],submitted=[];
  const tiles=new Map(),ready=[],created=[];
  for(const [x,z] of [[-1001,429],[-1001,495],[-1001,473]]){
    tiles.set(z,{x,z,items:new Map(["pine","grove","thrift","harborRock"].map(k=>[k,[]]))});
  }
  const bank=()=>({tiles,harborRocks:{prepare:()=>ready.push(1)},materializeTile(tile){
    created.push(tile);tile.items=null;
    tile.group=new T.Group();scene.add(tile.group);
    tile.group.add(new T.InstancedMesh(geo,new T.MeshStandardMaterial(),1));
  }});
  const geo=new T.BufferGeometry();geo.setAttribute("position",new T.Float32BufferAttribute([0,0,0],3));
  const ctx=vm.createContext({Coast:{bridges:[]}});vm.runInContext(source("coast/world-view.js"),ctx);
  const warm=ctx.warmLusgateViews(T,scene,{isWebGLRenderer:true,compile:p=>p.traverse(o=>submitted.push(o))},
    {frame:f=>jobs.push(f),idle:f=>f()},stage,null,bank);
  const drain=async()=>{
    while(jobs.length){jobs.shift()();await new Promise(resolve=>setImmediate(resolve));}
  };
  scene.add(group);warm(camera);await drain();
  assert.equal(ready.length,0);assert.equal(created.length,0);
  const stone=new T.InstancedMesh(geo,new T.MeshStandardMaterial(),1);
  stone.name="海岸林 · 岩石";stone.visible=false;scene.add(stone);
  warm(null);stage.r.queueWarm(stone);await drain();assert.equal(ready.length,0);
  warm(camera);await drain();
  const tile=tiles.get(495);
  assert.deepEqual(created,[tile]);assert.equal(ready.length,1);
  assert.equal(tile.group.visible,false);assert.ok(submitted.includes(tile.group.children[0]));
  tile.group.visible=true;stage.r.queueWarm(stone);warm(camera);await drain();
  assert.equal(tile.group.visible,true);assert.equal(ready.length,1);
});

test("地图只在打开时预链接现成浅堤、工会地表和岸色，晚到与重开不重复",async()=>{
  const engine={};
  vm.compileFunction(source("vendor/three.file.min.js"),["window"])(engine);
  const T=engine.RiftFileThree,scene=new T.Scene(),camera=new T.OrthographicCamera();
  scene.background=new T.Color(0x012345);
  const ground=vm.runInNewContext(source("coast/ground-camera.js")+"\ncreateGroundCamera")(T,scene);
  const clear=scene.fog;
  assert.ok(clear.isFog);
  const sun=new T.DirectionalLight(),hemi=new T.HemisphereLight(),sky=new T.Texture();
  scene.add(sun,hemi);
  const shore=new T.Mesh(),overview=new T.Mesh(),wash=new T.Mesh(),links=[];
  scene.add(shore);overview.add(new T.Mesh());overview.userData.guildOverview=true;
  wash.visible=false;wash.name="海陆图 · 岸色";
  let loads=0,creation=0,flushed=0;
  const r={id:"lusgate",x:0,z:0,rx:10,rz:10,templates:true,
    mount({scene}){scene.background=new T.Color();return {sky,update(){}};},
    async relief(){loads++;return new T.Group();}
  };
  const world={regions:new Map([[r.id,r]]),at:()=>r};
  const stream=vm.runInNewContext(source("coast/world-view.js")+"\nstreamWorld",{
    GrandeWorld:world,Coast:{bridges:[]},CoastDelivery:{catalog:{}},GrandeAtlasLOD:{},
    CoastAtlasWash:{create(){creation++;scene.add(wash);return ()=>{};}}
  });
  const renderer={isWebGLRenderer:true,toneMapping:0,toneMappingExposure:1,localClippingEnabled:false,
    getContext(){return {flush(){flushed++;}};},
    compile(pass,eye,root){
      assert.equal(eye,camera);assert.equal(root,scene);assert.equal(scene.environment,null);
      assert.equal(scene.fog,clear);assert.equal(renderer.toneMapping,0);assert.equal(renderer.localClippingEnabled,false);
      pass.traverse(o=>links.push(o));
    }};
  const state=stream({T,scene,sun,hemi,renderer,causeway:shore.material,library:{arrival:r,detail:"full"},redraw(){},platform:{time:()=>1}});
  const field={p:{x:0,z:0},s:{},atlas:false,camera:new T.PerspectiveCamera()};
  const map={...field,atlas:true,camera};
  state.update(field);assert.equal(scene.environment,sky);assert.equal(links.length,0);assert.equal(loads,0);
  const open=()=>{state.update(map);ground.horizon(null);state.warmAtlas(camera);};
  open();assert.equal(creation,0);assert.deepEqual(links,[shore]);
  scene.dispatchEvent({type:"atlas-terrain"});assert.equal(links.length,1);
  state.update(field);assert.equal(scene.environment,sky);
  scene.dispatchEvent({type:"atlas-terrain"});assert.equal(links.length,1);
  await new Promise(resolve=>setImmediate(resolve));
  open();assert.deepEqual(links,[shore,wash]);assert.equal(wash.visible,false);
  scene.add(overview);scene.dispatchEvent({type:"atlas-terrain"});
  assert.deepEqual(links,[shore,wash,overview]);assert.equal(overview.children.length,1);
  state.update(field);open();scene.dispatchEvent({type:"atlas-terrain"});
  assert.equal(loads,1);assert.equal(creation,1);assert.equal(links.length,3);assert.equal(flushed,3);
});
