"use strict";
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const test=require("node:test"),assert=require("node:assert/strict");
const run=(ctx,name)=>new vm.Script(fs.readFileSync(path.join(__dirname,"..",name+".js"),"utf8"),{filename:name}).runInContext(ctx);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function gate(){
  let resolve,reject;
  const promise=new Promise((ok,fail)=>{resolve=ok;reject=fail;});
  return {promise,resolve,reject};
}

function party(connection={},slow=false,location,both=false){
  const stage=gate(),nodes=new Map(),requests=[],pending=[],news=[],effects=[];
  function element(){
    return {isConnected:true,open:false,dataset:{},append(){},
      setAttribute(k,v){this[k]=v;},removeAttribute(k){delete this[k];},
      replaceChildren(...kids){for(const old of this.children||[])old.isConnected=false;this.children=kids;},
      addEventListener(k,fn){this[k]=fn;}};
  }
  const get=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
  const c=vm.createContext({document:{getElementById:get,createElement:element},Image:class{},console:{error(){}},
    CoastDelivery:{painted:stage.promise,slow,catalog:slow?{}:null},
    CoastPlatform:{browser:{location,assets:{connection:()=>connection}}}});
  run(c,"coast/controllers/party");
  const game={hero:"knibbs",state:{},news:m=>news.push(m),
    catalogue:{campaign:{roster:[{id:"knibbs"},{id:"ric"},{id:"haart"}]}},
    switchHeroCheck:id=>({ok:id!==game.hero&&(both||id!=="haart")})};
  const session={current:()=>game,switchHero:id=>{game.hero=id;effects.push("save:"+id);return {ok:true};}};
  const model={actor:{name:"Ric"}};
  const view={runner:{},loadRunner(id){const p=gate();requests.push({id,...p});return p.promise;},
    prepareRunner(m,direct){if(direct){const p=gate();pending.push(p);return p.promise;}},
    switchRunner(m){assert.equal(m,model);effects.push("view");view.runner=m;}};
  const controls=c.createCoastPartyControls({view,session,canSwitch:()=>true,heroChanged:()=>effects.push("panel")});
  controls.render();
  return {stage,requests,pending,model,news,effects,session,game,controls,delivery:c.CoastDelivery,
    ric:get("field-party").children[0],haart:get("field-party").children[1]};
}

test("折跃让候补角色逐个预备，前一个已在加载时仍可直接点选另一个",async()=>{
  for(const manual of [false,true]){
    const q=party({},false,undefined,true),first=gate(),landing=gate();
    q.delivery.backgroundWait=first.promise;
    q.stage.resolve();await tick();
    assert.equal(q.requests.length,0);
    q.delivery.backgroundWait=null;first.resolve();await tick();
    assert.deepEqual(q.requests.map(r=>r.id),["ric"]);
    q.delivery.backgroundWait=landing.promise;
    q.requests[0].resolve(q.model);await tick();
    assert.equal(q.requests.length,1);
    // The next automatic request waits. A deliberately tapped slot can
    // promote its own loader without changing or advancing the queued one.
    const tap=manual&&q.haart.onclick();
    if(manual)assert.equal(q.requests.length,2);
    if(manual){
      q.requests[1].resolve(q.model);await tick();
      q.pending[0].resolve();await tap;
      assert.deepEqual(q.effects,["save:haart","view","panel"]);
    }
    q.delivery.backgroundWait=null;landing.resolve();
    await tick();
    assert.deepEqual(q.requests.map(r=>r.id),["ric","haart"]);
  }
});

test("首帧及低网期间不抢传输，已汇合的同伴下载失败仍可点击重试",async()=>{
  for(const [hint,slow] of [[{},true],[{saveData:true}],[{effectiveType:"3g"}],[{downlink:2.1}],[{rtt:400}]]){
    const q=party(hint,slow);
    assert.equal(q.requests.length,0);
    q.stage.resolve();await tick();
    assert.equal(q.requests.length,0);
    q.ric.pointerdown();assert.equal(q.requests.length,1);q.requests[0].reject(Error("retry"));await tick();
    assert.deepEqual(q.news,[]);
    const tap=q.ric.onclick();q.requests[1].resolve(q.model);await tick();
    assert.equal(q.game.hero,"knibbs");assert.equal(q.ric["aria-busy"],"true");
    q.pending[0].resolve();await tap;assert.deepEqual(q.effects,["save:ric","view","panel"]);
  }
});

test("等待 GPU 链接时可取消，越区和打开地图都不能更换出战者或写存档",async()=>{
  const q=party();
  await tick();assert.equal(q.requests.length,0);q.stage.resolve();await tick();
  assert.deepEqual(q.requests.map(r=>r.id),["ric"]);q.requests[0].resolve(q.model);await tick();
  for(const action of ["cancel","map","travel"]){
    const tap=q.ric.onclick();await tick();
    assert.equal(q.game.hero,"knibbs");
    if(action==="cancel")await q.ric.onclick();
    if(action==="map")q.session.atlas=true;
    if(action==="travel")q.game.state.travel={};
    q.pending.at(-1).resolve();await tap;
    assert.equal(q.controls.switching,false);assert.deepEqual(q.effects,[]);
    q.session.atlas=false;q.game.state.travel=null;
  }
  assert.equal(q.requests.length,1);
});

test("本机打包版慢首帧仍可预备轻量队友，省流或 3G 始终按需",async()=>{
  for(const host of ["localhost","127.0.0.1","[::1]","game.example"]){
    for(const hint of [{effectiveType:"4g",downlink:1.5},{saveData:true},{effectiveType:"3g"}]){
      const q=party(hint,true,new URL("http://"+host+"/#play"));
      assert.equal(q.requests.length,0);
      q.stage.resolve();await tick();
      assert.equal(q.requests.length,host!=="game.example"&&hint.effectiveType==="4g"?1:0);
    }
  }
});

async function loadRic(){
  const c=vm.createContext({
    Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
    ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
    createImageBitmap:async()=>({width:4,height:4,close(){}}),
    document:{createElement:()=>({}),head:{append(tag){run(c,tag.src.slice(0,-3));tag.onload();}}}
  });
  c.window=c.self=c;
  for(const key of ["vendor/three.file.min","vendor/gltf.file","coast/platform","coast/presentation",
    "coast/armament","coast/knibbs","coast/ric","coast/lusgate/cloth","coast/actors"])run(c,key);
  const model=await c.loadRic(str=>new Uint8Array(Buffer.from(str,"base64")),true);
  const {actor}=model,T=c.RiftFileThree,cloth=c.LusgateCloth.create(T);
  return {model,actor,cloth,T,c};
}

test("真雷克待命时仅链接静止衣摆、影子和原武器，逐帧驻留贴图，进卢城换光后复用",async()=>{
  const {model,actor,cloth,T,c}=await loadRic(),scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const body=actor.getObjectByName("Violet_jacquard"),grip=actor.getObjectByName("Union_grip");
  c.Grande={hero:"knibbs",haart:false};
  run(c,"coast/vfx/radiance");
  const weave=c.createBarrierWeave(T),live=new T.MeshStandardMaterial();
  weave.bind({userData:{bodyMaterials:[live]}});
  const activeKey=live.customProgramCacheKey();
  assert.match(activeKey,/:barrier-weave:true$/);
  scene.fog=new T.FogExp2(0,.01);
  const light=new T.DirectionalLight();scene.add(light);
  const frame=[],mapped=[],links=[],gpu=gate(),initial=body.material;
  let hidden=true;
  const platform={frame:fn=>frame.push(fn),idle:fn=>fn(),hidden:()=>hidden};
  const streamed=body.material.map;
  streamed.onUpdate=()=>assert.fail("后台不能把自适应贴图标记为已出场");
  const snap=()=>{const values=[];actor.traverse(o=>values.push([o.name,o.visible,...o.position,...o.quaternion]));return values;};
  const pose=snap();
  let active=false,bindings=0,target=null;
  const renderer={initTexture:map=>mapped.push(map),getRenderTarget:()=>target,setRenderTarget:t=>target=t,
    compileAsync(o,cam,world){
      assert.equal(cam,camera);
      if(target){
        assert.equal(world.fog,null);assert.equal(world.environment,null);
        const lights=[];world.traverseVisible(n=>{if(n.isLight)lights.push(n);});
        assert.deepEqual(lights,[light]);
      }else assert.equal(world,scene);
      o.traverse(mesh=>{if(mesh.isMesh)links.push([mesh.material,!!target]);});
      return gpu.promise;
    }};
  const prep=c.createCoastRunnerPrep({T,renderer,scene,camera,platform,cloth,
    bind:next=>{bindings++;weave.bind(next.actor,next.actor.name.toLowerCase());},isActive:()=>active});
  prep.prepareRunner(model);prep.prepareRunner(model);
  assert.equal(frame.length,1);assert.equal(bindings,0);
  frame.shift()();assert.equal(frame.length,0);assert.equal(bindings,0);
  hidden=false;prep.refresh();assert.equal(frame.length,1);
  const pending=prep.prepareRunner(model,true);
  assert.equal(pending,prep.prepareRunner(model,true));
  assert.equal(target,null);assert.equal(actor.parent,null);assert.equal(body.material,initial);
  assert.ok(links.some(([m,d])=>!d&&m===body.material));
  assert.ok(links.some(([m,d])=>d&&m===body.customDepthMaterial));
  assert.ok(body.material.customProgramCacheKey().includes("lusgate-folds:Ric"));
  grip.traverse(m=>{if(m.isMesh)assert.ok(links.some(([a])=>a===m.material));});
  const standbyKey=body.material.customProgramCacheKey();
  assert.match(standbyKey,/:barrier-weave:false:lusgate-folds:Ric/);
  assert.equal(live.customProgramCacheKey(),activeKey);assert.equal(c.Grande.hero,"knibbs");
  c.Grande.hero="ric";weave.bind(actor);
  assert.equal(body.material.customProgramCacheKey(),standbyKey);
  const passes=links.length;
  frame.shift()();assert.equal(mapped.length,0);
  gpu.resolve();await pending;
  while(frame.length){const n=mapped.length;frame.shift()();assert.ok(mapped.length-n<=1);}
  assert.ok(mapped.length>=5);assert.equal(new Set(mapped).size,mapped.length);
  assert.ok(!mapped.includes(streamed));
  assert.deepEqual(snap(),pose);assert.equal(bindings,1);assert.equal(prep.prepareRunner(model,true),undefined);
  const resident=mapped.length;
  scene.environment=new T.Texture();prep.refresh();frame.shift()();await tick();
  assert.equal(links.length,passes*2);assert.equal(bindings,1);
  scene.environment=null;prep.refresh();while(frame.length)frame.shift()();
  assert.equal(mapped.length,resident);assert.equal(links.length,passes*2);
  active=true;scene.fog=new T.Fog(0,1,2);prep.refresh();while(frame.length)frame.shift()();
  assert.equal(links.length,passes*2);
  cloth.dispose();weave.dispose();
});

test("已入闲帧队列的换人预热在地图期间暂停，抵达后才按当前光照上传",async()=>{
  const c=vm.createContext({CoastDelivery:{backgroundWait:null}});run(c,"coast/actors");
  const frame=[],scene={},links=[],maps=[],tex={image:{width:128,height:128}};
  const platform={frame:fn=>frame.push(fn),idle:fn=>fn()};
  const renderer={compileAsync(){links.push(scene.environment);},initTexture:map=>maps.push(map)};
  const model={actor:{traverse:fn=>fn({isMesh:true,material:{map:tex}})}};
  const prep=c.createCoastRunnerPrep({platform,scene,renderer,bind(){},isActive:()=>false});
  prep.prepareRunner(model);
  c.CoastDelivery.backgroundWait=gate().promise;
  frame.shift()();assert.deepEqual(links,[]);assert.equal(frame.length,0);
  scene.environment={city:true};prep.refresh();
  frame.shift()();assert.deepEqual(links,[]);assert.deepEqual(maps,[]);
  c.CoastDelivery.backgroundWait=null;prep.refresh();
  frame.shift()();await tick();
  while(frame.length)frame.shift()();
  assert.deepEqual(links,[scene.environment]);assert.deepEqual(maps,[tex]);
});

test("两个待命位共享空闲帧预算，弱设备不自动驻留超额贴图或预读高清",async()=>{
  const c=vm.createContext({navigator:{deviceMemory:4}});run(c,"coast/actors");
  const frame=[],linked=[],uploaded=[],gate1=gate();
  const renderer={compileAsync(actor){linked.push(actor.name);if(linked.length===1)return gate1.promise;},
    initTexture:m=>uploaded.push(m)};
  const platform={frame:fn=>frame.push(fn),idle:fn=>fn()};
  const shared={image:{width:512,height:512}},large={image:{width:4096,height:4096}};
  const auto={image:{width:4,height:4},onUpdate(){}},normal={image:{width:256,height:256}};
  function rig(name,maps){return {actor:{name,traverse:fn=>maps.forEach(map=>fn({isMesh:true,material:{map}}))}};}
  const a=rig("Ric",[shared,large,normal]),b=rig("Haart",[shared,auto]);
  const prep=c.createCoastRunnerPrep({platform,scene:{},renderer,bind(){},isActive:()=>false});
  prep.prepareRunner(a);prep.prepareRunner(b);
  assert.equal(frame.length,1);frame.shift()();
  assert.deepEqual(linked,["Ric"]);assert.equal(frame.length,0);
  gate1.resolve();await tick();assert.equal(frame.length,1);frame.shift()();await tick();
  assert.deepEqual(linked,["Ric","Haart"]);assert.equal(uploaded.length,0);
  while(frame.length){const count=uploaded.length;frame.shift()();assert.ok(uploaded.length-count<=1);}
  assert.deepEqual(uploaded,[shared,normal]);
  for(let i=0;i<120;i++)prep.refresh();
  assert.equal(frame.length,0);assert.equal(linked.length,2);
});

test("驱动尚未就绪时不取 uniform，慢反射分帧且只读该角色新加入的程序",async()=>{
  const c=vm.createContext({});run(c,"coast/actors");
  let time=0,ready=false;
  const frames=[],inspected=[],programs=[];
  const platform={frame:fn=>frames.push(fn),idle:fn=>fn(),time:()=>time};
  const program=id=>({program:{},isReady:()=>ready,getUniforms(){inspected.push(id);time+=17;}});
  programs.push(program("old"));
  const renderer={info:{programs},compileAsync(){programs.push(program("body"),program("gear"));}};
  const prep=c.createCoastRunnerPrep({platform,renderer,scene:{},bind(){},isActive:()=>false});
  const model={actor:{traverse(){}}};
  const done=prep.prepareRunner(model,true);programs.push(program("other"));
  await tick();frames.shift()();assert.equal(inspected.length,0);
  ready=true;frames.shift()();assert.deepEqual(inspected,["body"]);
  frames.shift()();await done;assert.deepEqual(inspected,["body","gear"]);
  assert.equal(prep.prepareRunner(model,true),undefined);
});

test("同地切回上一位出战者无需再次等待隐藏武器，换到新环境才排队",async()=>{
  const c=vm.createContext({});run(c,"coast/actors");
  const frame=[],scene={},model={actor:{traverse(){}}};
  const platform={frame:fn=>frame.push(fn),idle:fn=>fn()};let binds=0;
  const prep=c.createCoastRunnerPrep({platform,scene,renderer:{},bind:()=>binds++,isActive:()=>false});
  model.actor.parent=scene;model.actor.visible=true;
  prep.refresh(model);
  prep.prepareRunner(model);assert.equal(prep.prepareRunner(model,true),undefined);
  while(frame.length)frame.shift()();
  assert.equal(binds,0);
  scene.environment={};prep.refresh();frame.shift()();await tick();
  assert.equal(binds,1);
});

test("第一人称未显示的角色不冒充就绪，WebGL 重建后重排程序和驻留预算",async()=>{
  const c=vm.createContext({navigator:{deviceMemory:4}});run(c,"coast/actors");
  const jobs=[],scene={},events={},frame=fn=>jobs.push(fn),old=gate();
  const platform={frame,idle:fn=>fn()},maps=[],base={image:{width:2048,height:2048}};
  let links=0;
  const renderer={domElement:{addEventListener(name,fn){events[name]=fn;}},
    compileAsync(){if(++links===1)return old.promise;},initTexture:m=>maps.push(m)};
  const model={actor:{parent:scene,visible:false,traverse:fn=>fn({isMesh:true,material:{map:base}})}};
  const prep=c.createCoastRunnerPrep({platform,renderer,scene,bind(){},isActive:()=>false});
  prep.refresh(model);
  prep.prepareRunner(model);jobs.shift()();assert.equal(links,1);
  const restore=async()=>{
    events.webglcontextlost();prep.refresh(model);assert.equal(prep.prepareRunner(model,true),undefined);
    events.webglcontextrestored();prep.refresh(model);
    while(jobs.length){jobs.shift()();await tick();}
  };
  await restore();assert.equal(links,2);assert.deepEqual(maps,[base]);
  old.resolve();await tick();assert.equal(jobs.length,0);
  await restore();assert.equal(links,3);assert.deepEqual(maps,[base,base]);
});

test("城外链接中进入城内再点击，追到新环境一次，复用程序也要传当前贴图",async()=>{
  const c=vm.createContext({});run(c,"coast/actors");
  const T={Group:class{}},scene={},frames=[],loading=gate(),timeout=gate(),requests=[],uploads=[];
  const platform={frame:fn=>frames.push(fn),idle:fn=>fn(),wait:()=>timeout.promise};
  const map={image:{width:128,height:128}};
  const model={actor:{traverse:fn=>fn({isMesh:true,material:{map}})}};
  const renderer={isWebGLRenderer:true,properties:{get:()=>({})},initTexture:t=>uploads.push(t),
    compileAsync(o,cam,world){requests.push(world.environment);return requests.length===1?loading.promise:undefined;}};
  const prep=c.createCoastRunnerPrep({T,renderer,scene,platform,bind(){},isActive:()=>false});
  prep.prepareRunner(model);frames.shift()();assert.deepEqual(requests,[undefined]);
  scene.environment="city";prep.refresh();
  let done=false;
  const tap=prep.prepareRunner(model,true).then(()=>done=true);
  loading.resolve();await tick();
  assert.deepEqual(requests,[undefined,"city"]);assert.equal(done,false);
  prep.beforeDraw();assert.deepEqual(uploads,[map]);
  prep.beforeDraw();await tap;
  assert.equal(done,true);assert.equal(prep.prepareRunner(model,true),undefined);
});

test("链接拒绝、卡住、驱动永久未就绪与上下文丢失均让出切换，后续仍可重试",async()=>{
  for(const state of ["reject","pending","never","lost"]){
    const c=vm.createContext({});run(c,"coast/actors");
    const frames=[],timeout=gate(),never=gate(),programs=[];
    let now=0,healthy=false,calls=0;
    const platform={time:()=>now,frame:fn=>frames.push(fn),idle:fn=>fn(),
      wait:()=>healthy?never.promise:timeout.promise};
    const renderer={getContext(){return {isContextLost:()=>!healthy&&state==="lost"};},
      info:{programs},compileAsync(){
        calls++;
        if(healthy)return;
        if(state==="reject")return Promise.reject(Error("no shader"));
        if(state==="pending")return never.promise;
        if(state==="never")programs.push({program:{},isReady:()=>false,getUniforms:()=>assert.fail()});
      }};
    const prep=c.createCoastRunnerPrep({platform,renderer,scene:{},bind(){},isActive:()=>false});
    const model={actor:{traverse(){}}};
    const pending=prep.prepareRunner(model,true);await tick();
    if(state==="never")frames.shift()();
    now=1800;timeout.resolve();await pending;
    const n=calls;
    assert.equal(prep.prepareRunner(model,true),undefined);
    while(frames.length)frames.shift()();
    assert.equal(calls,n);
    now=4100;healthy=true;
    await prep.prepareRunner(model,true);
    assert.equal(calls,n+1);
    assert.equal(prep.prepareRunner(model,true),undefined);
  }
});

for(const fail of [false,true])test(fail?
  "预绘遇到渲染异常后也要复原相机、剪裁框、视口、阴影和原模型，放行正常切换":
  "预绘仅走正式清屏前一帧，一个三角形、独立相机、原小图且不触发首见下载",async()=>{
  const {model,actor,cloth,T,c}=await loadRic();
  const mesh=actor.getObjectByName("Violet_jacquard"),map=mesh.material.map;
  const originalRange=mesh.geometry.drawRange,originalParent=mesh.parent;
  const camera=new T.PerspectiveCamera(28,1.7,.12,220),scene=new T.Scene();
  const viewport=new T.Vector4(8,5,1200,700),scissor=new T.Vector4(4,2,800,650);
  const initial=[...viewport,...scissor];
  const jobs=[],budget=gate(),calls=[];
  let target=null,test=false,now=0,downloads=0,finished=false,timeouts=1,deletes=0;
  const gl={fenceSync:()=>({}),TIMEOUT_EXPIRED:4,clientWaitSync:()=>timeouts-->0?4:1,
    deleteSync:()=>deletes++,isContextLost:()=>false};
  const platform={frame:fn=>jobs.push(fn),time:()=>now,wait:()=>budget.promise,idle:fn=>fn()};
  map.onUpdate=()=>downloads++;
  const program={program:{},isReady:()=>true,getUniforms(){}};
  const renderer={isWebGLRenderer:true,info:{programs:[]},autoClear:true,
    shadowMap:{autoUpdate:true,needsUpdate:true},getContext:()=>gl,
    properties:{get:m=>({currentProgram:m===mesh.material?program:null})},
    compile(o){o.traverse(node=>{if(node===mesh)this.info.programs.push(program);});},
    getRenderTarget:()=>target,setRenderTarget:t=>target=t,initTexture:m=>m.onUpdate?.(),
    getPixelRatio:()=>2,getScissorTest:()=>test,setScissorTest:v=>test=v,
    getViewport:v=>v.copy(viewport),getScissor:s=>s.copy(scissor),
    setViewport:(...args)=>args.length===1?viewport.copy(args[0]):viewport.set(...args),
    setScissor:(...args)=>args.length===1?scissor.copy(args[0]):scissor.set(...args),
    render(world,eye){
      const node=world.children.find(o=>o.isMesh);
      calls.push({node,eye,count:node.geometry.drawRange.count,clip:[...viewport,...scissor],clear:this.autoClear,
        shadows:this.shadowMap.autoUpdate,test,material:node.material});
      node.material.map.onUpdate?.();
      if(fail)throw Error("driver rejected the probe draw");
    }};
  const prep=c.createCoastRunnerPrep({T,renderer,scene,camera,platform,cloth,bind(){},isActive:()=>false});
  const warm=prep.prepareRunner(model,true,()=>true).then(()=>finished=true);
  await tick();
  while(jobs.length){jobs.shift()();await tick();}
  assert.equal(calls.length,0);
  for(let j=0;j<28&&!finished;j++){now+=16;prep.beforeDraw();await tick();}
  assert.ok(finished);await warm;
  assert.equal(calls.length,1);
  const p=calls[0];
  assert.notEqual(p.node,mesh);assert.notEqual(p.eye,camera);
  assert.deepEqual([...p.eye.projectionMatrix.elements],[...camera.projectionMatrix.elements]);
  assert.deepEqual(p.clip,[0,0,.5,.5,0,0,.5,.5]);assert.equal(p.count,3);
  assert.ok(p.test&&!p.clear&&!p.shadows);
  assert.notEqual(p.material,mesh.material);assert.notEqual(p.material.map,map);
  assert.equal(p.material.map.image,map.image);assert.equal(p.material.customProgramCacheKey(),mesh.material.customProgramCacheKey());
  assert.equal(downloads,0);assert.equal(deletes,fail?0:1);
  assert.ok(renderer.autoClear&&renderer.shadowMap.autoUpdate&&renderer.shadowMap.needsUpdate&&!test);
  assert.equal(target,null);assert.deepEqual([...viewport,...scissor],initial);
  assert.equal(mesh.geometry.drawRange,originalRange);assert.equal(mesh.parent,originalParent);assert.equal(actor.parent,null);
  cloth.dispose();
});
