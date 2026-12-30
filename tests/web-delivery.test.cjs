"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),{gzipSync}=require("node:zlib");
const source=name=>fs.readFileSync(path.resolve(__dirname,"../coast",name+".js"),"utf8");

// First view is column-major, second is differenced with byte wraparound.
function fixture(){
  const json=Buffer.from(JSON.stringify({asset:{version:"2.0",extras:{transferColumns:[[0,2],[1,-2]]}},
    bufferViews:[{byteOffset:0,byteLength:4},{byteOffset:4,byteLength:4}]}));
  const length=(json.length+3)&~3,header=Buffer.alloc(28+length,32);
  [0x46546c67,2,header.length+8,length,0x4e4f534a].forEach((x,i)=>header.writeUInt32LE(x,4*i));
  json.copy(header,20);header.writeUInt32LE(8,20+length);header.writeUInt32LE(0x004e4942,24+length);
  const model=Buffer.concat([header,Buffer.from([1,2,3,4,255,10,1,9])]);
  const blob=gzipSync(Buffer.concat([header,Buffer.from([1,3,2,4,255,2,10,255])]));
  const entry={url:"./packs/test.123.bin",key:"TestGLB",size:model.length,bytes:blob.length};
  return {entry,blob,model};
}
const url="./coast/assets/demo.glb.js?v=12";
const client=["platform","delivery","packet"].map(source).join("\n")+"\nthis.packet=CoastPacket;";
function boot(entry,extra){
  const c={location:new URL("https://example.invalid/"),CoastCatalog:{models:{demo:entry}},
    URL,Blob,Uint8Array,DataView,TextDecoder,AbortController,ReadableStream,Response,DecompressionStream,
    console,atob,clearTimeout,setTimeout,requestAnimationFrame:cb=>setImmediate(cb),requestIdleCallback:cb=>setImmediate(cb),...extra};
  c.window=c;
  vm.runInNewContext(client,c);
  return c;
}
test("a host without browser globals can stream, retry, cache and paint its own model",async()=>{
  const c={},writes=new Map(),events=[];
  vm.runInNewContext(client,c);
  assert.equal(c.packet,null);
  const {blob,entry,model}=fixture();
  const assets={
    streaming:true,catalog:{models:{demo:entry}},
    url:src=>({pathname:src.split("?")[0],href:src}),
    blob:parts=>({size:parts[0].byteLength,bytes:parts[0]}),utf8:bytes=>Buffer.from(bytes).toString(),
    gunzip:data=>Uint8Array.from(require("node:zlib").gunzipSync(data.bytes)).buffer,
    register:file=>events.push(file),
    cache:name=>{
      assert.ok(["grande-packs-v1","grande-models-v1"].includes(name));
      return {
        keys:async()=>[...writes.keys()],
        match:async key=>writes.has(key)?{blob:()=>writes.get(key)}:null,
        put:async(key,data)=>writes.set(key,data)
      };
    },
    async request(src,opts,consume){
      events.push(src);
      if(events.length===1)throw Error("retry");
      const parts=[blob.subarray(0,13),blob.subarray(13)];
      return consume({status:200,ok:true,next:()=>parts.shift()});
    }
  };
  let draw;
  const platform=c.CoastPlatform.create({assets,now:()=>5100,frame:fn=>{draw=fn;},wait:ms=>events.push(ms)});
  const delivery=c.createCoastDelivery(platform),read=c.createCoastPacket(platform,delivery);
  assert.ok(model.equals(await read(url,entry.key)));
  await new Promise(setImmediate);
  assert.ok(blob.equals(writes.get(entry.url).bytes));
  assert.ok(model.equals(await read(url,entry.key)));
  delivery.firstFrame();delivery.firstFrame();
  assert.equal(delivery.slow,true);
  assert.deepEqual(events,[entry.url,300,entry.url]);
  draw();await delivery.painted;
  assert.deepEqual(events,[entry.url,300,entry.url,"./entry-worker.js"]);
});
test("classic packets resume a dropped connection and revalidate their ETag on the next visit",async()=>{
  const {entry,model}=fixture(),payload=model.toString("base64");
  const data=Buffer.from('window.TestGLB="'+payload+'";');
  const methods=[],etag='"v3"';
  let saved;
  const host={
    CoastCatalog:undefined,
    setTimeout:(fn,ms)=>setTimeout(fn,ms<1000?0:ms),
    caches:{
      async match(src,{cacheName}){
        assert.equal(cacheName,"grande-models-v1");
        assert.equal(src,url);
        return saved?.clone();
      },
      async open(name){
        assert.equal(name,"grande-models-v1");
        return {async put(src,res){assert.equal(src,url);saved=res;}};
      }
    },
    async fetch(src,options){
      assert.equal(src,url);
      methods.push(options.method||"GET");
      if(options.method==="HEAD"){
        assert.equal(options.headers["If-None-Match"],etag);
        return new Response(null,{status:304});
      }
      if(!options.headers.Range){
        return new Response(new ReadableStream({
          start(controller){controller.enqueue(data.subarray(0,30));},
          pull(controller){controller.error(new Error("disconnected"));}
        }),{headers:{ETag:"W/"+etag}});
      }
      assert.equal(options.headers.Range,"bytes=30-");
      return new Response(data.subarray(30),{status:206,
        headers:{ETag:etag,"Content-Range":"bytes 30-"+(data.length-1)+"/"+data.length}});
    }
  };
  assert.equal(await boot(entry,host).packet(url,entry.key),payload);
  assert.equal(saved.headers.get("etag"),etag);
  assert.equal(await boot(entry,host).packet(url,entry.key),payload);
  assert.deepEqual(methods,["GET","GET","HEAD"]);
});
test("web models resume an interrupted transfer and undo both lossless byte filters",async()=>{
  const {blob,entry,model}=fixture(),events=[];
  let n=0;
  const w=boot(entry,{fetch:async(file,opts)=>{
    assert.equal(file,entry.url);
    if(!n++)return new Response(blob.subarray(0,23));
    assert.equal(opts.headers.Range,"bytes=23-");
    return new Response(blob.subarray(23),{status:206,headers:{"Content-Range":"bytes 23-"+(entry.bytes-1)+"/"+entry.bytes}});
  }});
  const data=await w.CoastDelivery.model(url,entry.key,(_,n)=>events.push(n));
  assert.ok(model.equals(data));assert.equal(n,2);
  assert.equal(events.at(-1),100);assert.ok(events.slice(0,-1).every(n=>n<100));
});
test("model cache stores the compressed file, evicts stale data and repairs a broken hit",async()=>{
  const {blob,entry,model}=fixture(),cache=new Map([["https://example.invalid/packs/stale",new Response("old")]]);
  const key=new URL(entry.url,"https://example.invalid/").href;
  cache.set(key,new Response("incomplete"));
  let downloads=0;
  const w=boot(entry,{fetch:async()=>{downloads++;return new Response(blob);},caches:{open:async()=>({
    keys:async()=>[...cache.keys()].map(url=>({url})),delete:async k=>cache.delete(k.url||k),
    match:async u=>cache.get(u)?.clone(),put:async (u,v)=>cache.set(u,v)
  })}});
  for(let i=0;i<2;i++){
    assert.ok(model.equals(await w.CoastDelivery.model(url,entry.key)));
    await new Promise(setImmediate);
  }
  assert.equal(cache.size,1);assert.equal(downloads,1);
  assert.ok(blob.equals(Buffer.from(await cache.get(key).arrayBuffer())));
});
test("denying CacheStorage access still delivers the compressed pack",async()=>{
  const {blob,entry,model}=fixture();
  const w=boot(entry,{fetch:async()=>new Response(blob)});
  Object.defineProperty(w,"caches",{get(){throw Error("disabled");}});
  const delivery=w.createCoastDelivery(w.CoastPlatform.browser);
  assert.ok(model.equals(await delivery.model(url,entry.key)));
});
test("unsupported decompression or missing binary uses the original classic packet",async()=>{
  const {model,entry}=fixture(),payload=model.toString("base64");
  for(const support of [true,false]){
    const requested=[];
    const w=boot(entry,{console:{warn(){}},DecompressionStream:support?DecompressionStream:undefined,
      fetch:async u=>{requested.push(u);return u===url?new Response('window.TestGLB="'+payload+'";'):new Response(null,{status:404});}});
    assert.equal(await w.packet(url,entry.key),payload);
    assert.deepEqual(requested,support?[entry.url,url]:[url]);
  }
});
test("gear preloads are reused until binding, then expanded buffers can be released",async()=>{
  const {model,blob,entry}=fixture();let hits=0;
  const w=boot(entry,{fetch:async()=>{hits++;return new Response(blob);}});
  const first=await w.packet(url,entry.key,true);
  assert.equal(await w.packet(url,entry.key),first);
  assert.equal(hits,1);
  assert.ok(model.equals(await w.packet(url,entry.key)));
  assert.equal(hits,2);
});
test("texture promotion waits for first paint and actual use, and keeps the mip on failure",async()=>{
  const {entry}=fixture();
  for(const ok of [false,true]){
    let calls=0,uploads=0;
    const w=boot(entry,{fetch:async()=>{calls++;return new Response("map",{status:ok?200:404});},
      createImageBitmap:async()=>({width:2048})});
    const map={isTexture:true,image:{width:256},dispose(){},onUpdate(){uploads++;}};
    const other={...map},delivery=w.CoastDelivery;
    delivery.refine({scene:{traverse:fn=>fn({isMesh:true,material:{map,normalMap:other}})},
      parser:{associations:new Map([[map,{textures:0}],[other,{textures:1}]]),json:{
        textures:[{source:0},{source:1}],images:["active","unused"].map(name=>({extras:{originalMap:name}}))}}});
    map.onUpdate();await new Promise(setImmediate);assert.equal(calls,0);
    delivery.firstFrame();await delivery.settled;
    assert.equal(uploads,1);assert.equal(calls,1);assert.equal(map.image.width,ok?2048:256);
    assert.equal(other.image.width,256);assert.equal(delivery.revision,ok?1:0);
  }
});
test("after a slow opening a new companion still uses the smaller rig before refinement",async()=>{
  const {entry,blob}=fixture();
  entry.first={...entry,url:"./packs/companion-first.bin"};
  for(const downlink of [1.5,20]){
    const requested=[];
    const w=boot(entry,{navigator:{connection:{downlink}},fetch:async file=>{
      requested.push(file);return new Response(blob);
    }});
    w.CoastDelivery.firstFrame();
    await w.CoastDelivery.painted;
    await w.packet(url,entry.key);
    await w.CoastDelivery.model(url,entry.key,null,false,true);
    assert.deepEqual(requested,[downlink<4?entry.first.url:entry.url,entry.url]);
  }
});
function lodAsset(geometry,extras={},map){
  const o={isMesh:true,geometry,material:{map}};
  return {scene:{traverse:visit=>visit(o)},parser:{associations:new Map([[o,{meshes:1}],[map,{textures:0}]]),
    json:{asset:{extras},textures:[{source:0}],images:[{extras:{fieldMap:"medium",originalMap:"large"}}]}}};
}
function districtMaterial(tex,url,{slot="map",name="Lusgate town | lime",clone=false}={}){
  const role=slot==="aoMap"?"occlusionTexture":"baseColorTexture";
  const material={name,[slot]:tex},associations=new Map([[material,{materials:0}]]);
  if(!clone)associations.set(tex,{textures:0});
  const binding={[role]:{index:0,texCoord:clone?2:0}};
  return {scene:{traverse:fn=>fn({isMesh:true,material})},parser:{associations,json:{
    asset:{},materials:[slot==="map"?{pbrMetallicRoughness:binding}:binding],
    textures:[{extensions:{EXT_texture_webp:{source:0}}}],images:[{extras:{originalMap:url}}]
  }}};
}
test("卢城非零 UV 的遮蔽贴图按材质恢复，街景同图不同采样和迟到室内件只下载一次",async()=>{
  const {entry}=fixture(),requests=[];
  const delivery=boot(entry,{fetch:async url=>{requests.push(url);return new Response(url);},
    createImageBitmap:async blob=>({width:2304,key:await blob.text()})}).CoastDelivery;
  const url="./packs/lu-map.land.webp",src={width:384};
  const tex=channel=>({isTexture:true,channel,image:src,dispose(){this.count=(this.count||0)+1;}});
  const a=tex(2),b=tex(0),late=tex(1),native=tex(0),ao={slot:"aoMap",clone:true};
  const material=districtMaterial(a,url,ao);
  delivery.refine(material);delivery.refine(material);delivery.refine(districtMaterial(b,url));
  delivery.refine(districtMaterial(native,null));
  delivery.refine(districtMaterial(native,"./packs/lu-map.low-alias.webp",{clone:true}));
  assert.equal(native.onUpdate,undefined);
  delivery.firstFrame();await delivery.settled;
  assert.deepEqual(requests,[]);
  a.onUpdate();b.onUpdate();await delivery.settled;
  delivery.refine(districtMaterial(late,url));
  assert.deepEqual(requests,[url]);
  assert.deepEqual([a,b,late].map(t=>t.channel),[2,0,1]);
  for(const t of [a,b,late]){
    assert.equal(t.image,a.image);assert.equal(t.image.width,2304);
    assert.equal(t.count,1);assert.ok(t.needsUpdate);
  }
});
test("卢城到达时主墙图先于道具，独立两路，不被港口等待队列占用",async()=>{
  const {entry}=fixture(),requests=[];
  let start,release,unlock;
  const first=new Promise(resolve=>{start=resolve;}),pending=new Promise(resolve=>{release=resolve;});
  const hold=new Promise(resolve=>{unlock=resolve;});
  const delivery=boot(entry,{fetch:async url=>{
    requests.push(url);
    if(url==="harbor"){start();await hold;}
    else await pending;
    return new Response(url,{status:url.endsWith("old.webp")?404:200});
  },createImageBitmap:async()=>({width:2048})}).CoastDelivery;
  const texture=()=>({isTexture:true,image:{width:384},dispose(){}});
  const prior=texture();delivery.whenUsed("harbor",[prior]);prior.onUpdate();
  delivery.firstFrame();await first;
  delivery.prioritizeTravel(true);
  const urls=["old","arch","town","terrace"].map(name=>"./packs/lu-map."+name+".webp");
  const list=urls.map((url,i)=>{
    const tex=texture();delivery.refine(districtMaterial(tex,url,{name:["rail","vault","Lusgate town","Lusgate terrace"][i]}));
    tex.onUpdate();return tex;
  });
  await new Promise(setImmediate);assert.deepEqual(requests,["harbor"]);
  delivery.prioritizeTravel(false);await new Promise(setImmediate);
  assert.deepEqual(requests,["harbor",...urls.slice(2)]);
  release();unlock();await delivery.settled;
  assert.equal(requests.length,5);
  assert.deepEqual(list.map(tex=>tex.image.width),[384,2048,2048,2048]);
});
test("省流或 3G 一次只送一张卢城细节，回到地图时新请求继续让路",async()=>{
  for(const connection of [{saveData:true},{effectiveType:"3g"}]){
    const {entry}=fixture(),requests=[];
    let release,applied;
    const firstApplied=new Promise(resolve=>{applied=resolve;});
    const pending=new Promise(resolve=>{release=resolve;});
    const delivery=boot(entry,{navigator:{connection},fetch:async url=>{
      requests.push(url);await pending;return new Response(url);
    },createImageBitmap:async()=>({width:2048})}).CoastDelivery;
    const urls=["./packs/lu-map.one.webp","./packs/lu-map.two.webp"];
    const textures=urls.map(url=>{
      const t={isTexture:true,image:{width:384},dispose(){applied();}};
      delivery.whenUsed(url,[t]);t.onUpdate();return t;
    });
    delivery.firstFrame();await delivery.painted;await new Promise(setImmediate);
    assert.deepEqual(requests,[urls[0]]);
    delivery.prioritizeTravel(true);release();
    await firstApplied;await new Promise(setImmediate);
    assert.deepEqual(textures.map(t=>t.image.width),[2048,384]);
    assert.deepEqual(requests,[urls[0]]);
    delivery.prioritizeTravel(false);await delivery.settled;
    assert.deepEqual(requests,urls);
    assert.equal(textures[1].image.width,2048);
  }
});
test("地图与传送连续时，已有传输收完，抵达资源直通，失效的近景不再下载",async()=>{
  const {entry,blob,model}=fixture(),requests=[];
  entry.player=true;entry.first={...entry,url:"./packs/first.bin"};
  let finish,begin;
  const started=new Promise(resolve=>{begin=resolve;});
  const pending=new Promise(resolve=>{finish=resolve;});
  const delivery=boot(entry,{fetch:async (file,options)=>{
    requests.push([file,options.priority]);
    if(file==="before"){begin();await pending;}
    return new Response(file.endsWith(".bin")?blob:"image");
  },createImageBitmap:async()=>({width:1024})}).CoastDelivery;
  const texture=()=>({isTexture:true,image:{width:64},dispose(){}});
  const before=texture(),after=texture(),room=texture();
  delivery.firstFrame();
  delivery.whenUsed("before",[before]);before.onUpdate();await started;
  delivery.prioritizeTravel(true);
  const map=delivery.backgroundWait;
  delivery.prioritizeTravel({id:"lusgate"});
  assert.equal(delivery.backgroundWait,map);
  delivery.whenUsed("after",[after]);after.onUpdate();
  const inside=delivery.refine(lodAsset({}, {},room),[],"full");
  inside(true);
  const actor=lodAsset({},{playerPack:"demo",firstMesh:{id:"demo",changed:[[1,0]]}});
  delivery.refine(actor);delivery.focus(actor.scene,300);
  finish();
  const urgent=await delivery.model(url,entry.key,null,true);
  assert.ok(model.equals(urgent));
  assert.deepEqual(requests,[["before","low"],[entry.first.url,"auto"]]);
  inside(false);delivery.focus(actor.scene,50);
  delivery.prioritizeTravel(false);
  delivery.prioritizeTravel(true);
  await new Promise(setImmediate);
  assert.equal(requests.length,2);
  delivery.prioritizeTravel(false);await delivery.settled;
  assert.equal(delivery.backgroundWait,null);
  assert.equal(before.image.width,1024);assert.equal(after.image.width,1024);
  assert.equal(room.image.width,64);
  assert.deepEqual(requests,[["before","low"],[entry.first.url,"auto"],["after","low"]]);
});
test("shared room paint loads on approach, falls back on departure and ignores late network results",async()=>{
  const {entry}=fixture(),requests=[];
  let complete,begin,closed=0;
  const sent=new Promise(resolve=>{begin=resolve;});
  const delayed=new Promise(resolve=>{complete=resolve;});
  const delivery=boot(entry,{
    fetch:async url=>{
      requests.push(url);
      if(requests.length===2){begin();await delayed;}
      return new Response("room");
    },
    createImageBitmap:async()=>({width:4096,close(){closed++;}})
  }).CoastDelivery;
  const small={width:1024},tex={isTexture:true,image:small,dispose(){}};
  const focus=delivery.refine(lodAsset({}, {},tex),[],"full");
  delivery.firstFrame();await delivery.settled;
  assert.equal(requests.length,0);
  focus(true);focus(true);await delivery.settled;
  assert.equal(requests.length,1);assert.equal(tex.image.width,4096);
  focus(false);assert.equal(tex.image,small);
  focus(true);await sent;
  focus(false);complete();await delivery.settled;
  assert.equal(tex.image,small);assert.equal(closed,1);assert.equal(requests.length,2);
  const light=delivery.refine(lodAsset({}, {},tex),[],"light");
  light(true);await delivery.settled;
  assert.deepEqual(requests,["large","large","medium"]);
  light(false);assert.equal(tex.image,small);
});
test("running keeps the travel rig and atlas even on fast connections, inspect and return restore both",async()=>{
  const {entry,blob}=fixture(),requests=[],swaps=[];
  entry.first={...entry,url:"./packs/hero-first.bin"};entry.player=true;
  const delivery=boot(entry,{navigator:{connection:{downlink:80}},
    fetch:async src=>{requests.push(src);return new Response(src===entry.url||src===entry.first.url?blob:src);},
    createImageBitmap:async data=>({width:(await data.text())==="medium"?640:2048}),
    CoastGLTFLoader:class{async parseAsync(){return lodAsset({attributes:{position:{count:600}},morphAttributes:{position:[6]}});}}
  }).CoastDelivery;
  const field={attributes:{position:{count:100}},morphAttributes:{position:[1]},dispose(){},
    dispatchEvent(e){swaps.push(e.field);}};
  const tex={isTexture:true,image:{width:256},dispose(){}};
  const actor=lodAsset(field,{playerPack:"demo",firstMesh:{id:"demo",changed:[[1,0]]}},tex);
  delivery.firstFrame();await delivery.model(url,entry.key,null,true);
  delivery.refine(actor);delivery.focus(actor.scene,72);
  tex.onUpdate();await delivery.settled;
  assert.deepEqual(requests,[entry.first.url,"medium"]);
  assert.equal(tex.image.width,640);
  const saved=field.attributes,grip=field.morphAttributes;
  delivery.focus(actor.scene,156);await delivery.settled;
  assert.equal(tex.image.width,2048);
  assert.equal(field.attributes.position.count,600);
  delivery.focus(actor.scene,122);assert.deepEqual(swaps,[false]);
  delivery.focus(actor.scene,65);
  assert.equal(field.attributes,saved);assert.equal(field.morphAttributes,grip);
  assert.equal(tex.image.width,640);
  // An explicit close-up also works on a small screen. Switching party
  // members releases the previous hero even if the camera stays close.
  delivery.focus(actor.scene,82,true);await delivery.settled;
  delivery.focus({traverse(){}},82,true);
  assert.deepEqual(swaps,[false,true,false,true]);
  assert.equal(field.attributes,saved);assert.equal(tex.image.width,640);
});
test("an inspect download finishing after zoom-out cannot overwrite the travel mesh",async()=>{
  const {entry,blob}=fixture();
  let begin,finish;
  const started=new Promise(resolve=>{begin=resolve;});
  const delivery=boot(entry,{fetch:()=>new Promise(resolve=>{finish=resolve;begin();})}).CoastDelivery;
  let swapped=false;
  const actor=lodAsset({attributes:{},dispose(){swapped=true;},dispatchEvent(){swapped=true;}},
    {playerPack:"demo",firstMesh:{id:"demo",changed:[[1,0]]}});
  delivery.refine(actor);delivery.firstFrame();delivery.focus(actor.scene,200);await started;
  delivery.focus(actor.scene,60);finish(new Response(blob));await delivery.settled;
  assert.equal(swapped,false);assert.equal(delivery.revision,0);
});
test("two harbour buildings sharing one template select independent detail levels",async()=>{
  const {entry,blob}=fixture(),requests=[];
  entry.scenery=true;
  const travel={},close={};
  const delivery=boot(entry,{fetch:async src=>{requests.push(src);return new Response(blob);},
    CoastGLTFLoader:class{async parseAsync(){return lodAsset(close);}}}).CoastDelivery;
  delivery.refine(lodAsset(travel,{firstMesh:{id:"demo",changed:[[1,0]]}}));
  const a={geometry:travel,traverse(f){f(this);}},b={...a};
  delivery.firstFrame();delivery.landmark(a,120);delivery.landmark(b,104);
  await delivery.settled;assert.deepEqual(requests,[]);
  delivery.landmark(a,410);await delivery.settled;
  delivery.landmark(a,360);delivery.landmark(b,92);
  assert.equal(a.geometry,close);assert.equal(b.geometry,travel);
  delivery.landmark(a,191);delivery.landmark(b,411);
  assert.equal(a.geometry,travel);assert.equal(b.geometry,close);
  assert.deepEqual(requests,[entry.url]);
});
test("preparing a reserve hero keeps the compact rig until its first GPU upload",async()=>{
  const {entry,blob}=fixture(),requests=[];
  entry.standby=true;
  entry.first={...entry,url:"./packs/standby.bin"};
  let uploads=0,rebound=0;
  const position={onUploadCallback(){uploads++;}};
  const original=position.onUploadCallback;
  const rig={attributes:{position},dispose(){},dispatchEvent(){rebound++;}};
  const part=(geometry,firstMesh)=>{
    const o={isMesh:true,geometry,material:{}};
    return {scene:{traverse:fn=>fn(o)},parser:{associations:new Map([[o,{meshes:1}]]),
      json:{asset:{extras:{firstMesh}}}}};
  };
  const w=boot(entry,{fetch:async src=>{requests.push(src);return new Response(blob);},
    CoastGLTFLoader:class{async parseAsync(){return part({attributes:{position:{count:7}}});}}});
  w.CoastDelivery.firstFrame();
  await w.CoastDelivery.painted;
  await w.packet(url,entry.key);
  w.CoastDelivery.refine(part(rig,{id:"demo",changed:[[1,0]]}));
  await w.CoastDelivery.settled;
  assert.deepEqual(requests,[entry.first.url]);
  position.onUploadCallback();
  assert.equal(position.onUploadCallback,original);
  position.onUploadCallback();
  await w.CoastDelivery.settled;
  assert.equal(uploads,2);assert.equal(rebound,1);
  assert.equal(rig.attributes.position.count,7);
  assert.deepEqual(requests,[entry.first.url,entry.url]);
});
test("the opening mesh is replaced in-place only after paint, including morph targets",async()=>{
  const {entry,blob}=fixture(),requested=[];
  entry.first={...entry,url:"./packs/fast.bin"};
  for(const complete of [false,true]){
    requested.length=0;
    let disposed=0,events=0;
    function glb(geometry,preview){
      const mesh={isMesh:true,material:{},geometry};
      const firstMesh=preview?{id:"demo",changed:[[1,0]]}:undefined;
      return {scene:{traverse:visit=>visit(mesh)},parser:{
        associations:new Map([[mesh,{meshes:complete||preview?1:2,primitives:0}]]),
        json:{asset:{extras:{firstMesh}}}
      }};
    }
    const original={index:{count:12},attributes:{position:{count:8}},morphAttributes:{position:[{count:8}]}};
    const shared={index:{count:6},attributes:{position:{count:4}},dispose(){disposed++;},
      dispatchEvent(e){assert.equal(e.type,"detail");events++;}};
    const w=boot(entry,{console:{warn(){}},fetch:async src=>{requested.push(src);return new Response(blob);},
      CoastGLTFLoader:class{async parseAsync(){return glb(original,false);}}});
    await w.packet(url,entry.key);
    w.CoastDelivery.refine(glb(shared,true));
    await new Promise(setImmediate);
    assert.deepEqual(requested,[entry.first.url]);
    assert.equal(shared.attributes.position.count,4);
    w.CoastDelivery.firstFrame();
    await w.CoastDelivery.settled;
    assert.deepEqual(requested,[entry.first.url,entry.url]);
    assert.equal(disposed,+complete);assert.equal(events,+complete);
    assert.equal(shared.attributes.position.count,complete?8:4);
    assert.equal(shared.index.count,complete?12:6);
    assert.equal(shared.morphAttributes?.position[0].count,complete?8:undefined);
  }
});
test("returning users prefer cached full detail, and a missing first mesh still falls back",async()=>{
  const {entry,blob,model}=fixture();
  entry.first={...entry,url:"./packs/first.bin"};
  const calls=[];
  const fetch=async src=>{
    calls.push(src);
    return src===entry.first.url?new Response("",{status:404}):new Response(blob);
  };
  const fresh=boot(entry,{fetch});
  assert.ok(model.equals(await fresh.packet(url,entry.key)));
  assert.deepEqual(calls,[entry.first.url,entry.url]);
  const saved=boot(entry,{fetch,caches:{open:async()=>({match:async()=>new Response(blob)})}});
  assert.ok(model.equals(await saved.packet(url,entry.key)));
  assert.equal(calls.length,2);
});
test("an outage retries the compact file without cascading into larger downloads",async()=>{
  const {entry}=fixture(),calls=[],status=[];
  entry.first={...entry,url:"./packs/first.bin"};
  const w=boot(entry,{fetch:async src=>{calls.push(src);throw Error("offline");},
    setTimeout:(fn,ms)=>setTimeout(fn,ms<1000?0:ms)});
  w.CoastDelivery.onTransfer=(loaded,size,retrying)=>status.push([loaded,size,retrying]);
  await assert.rejects(w.packet(url,entry.key),e=>!!e.transferFailed);
  assert.deepEqual(calls,Array(3).fill(entry.first.url));
  assert.deepEqual(status,[[0,entry.bytes,false],[0,entry.bytes,true],[0,entry.bytes,true]]);
});
test("卢城预取按街区文件报告，合包不重复，重连可读已有进度，室内不混入",async()=>{
  const {entry,blob,model}=fixture();
  const pack=(url,start=0,count=1)=>({...entry,url,start,total:blob.length*count});
  const paths=[],seen=[],resumed=[];
  let writer;
  const w=boot(entry,{fetch:async src=>{
    paths.push(src);
    if(src==="first")return new Response(new ReadableStream({start(c){
      writer=c;c.enqueue(blob.subarray(0,13));
    }}));
    return new Response(blob);
  }});
  w.CoastCatalog.lusgate={
    bed:{...pack("indoor"),room:true},hill:pack("first",0,2),arch:pack("first",blob.length,2),
    town:pack("second"),watch:pack("third"),tree:pack("fourth"),grass:pack("fifth")
  };
  const delivery=w.CoastDelivery;
  const stop=delivery.warmLusgate((url,n)=>seen.push([url,n]));
  await new Promise(setImmediate);
  assert.deepEqual(paths,["first","second","third","fourth","fifth"]);
  assert.deepEqual(seen.filter(([url])=>url==="first"),[["first",13]]);
  const resume=delivery.warmLusgate((url,n)=>resumed.push([url,n]),false);
  stop();
  assert.deepEqual(resumed,[["first",13],["second",blob.length],["third",blob.length],["fourth",blob.length],["fifth",blob.length]]);
  writer.enqueue(Buffer.concat([blob.subarray(13),blob]));writer.close();
  for(const key of ["hill","arch","town","watch","bed","tree"])assert.ok(model.equals(await delivery.lusgate(key)));
  assert.deepEqual(resumed.slice(5),[["first",2*blob.length]]);
  resume();
  await delivery.lusgate("grass");
  assert.equal(resumed.length,6);
  assert.deepEqual(paths,["first","second","third","fourth","fifth","indoor"]);
});
test("街区预载三个并行，读完即补位，解除等待后不再新开，按需读取不会重复",async()=>{
  const {entry,blob,model}=fixture(),pending=new Map(),paths=[];
  const w=boot(entry,{fetch:src=>new Promise(resolve=>{
    paths.push(src);pending.set(src,()=>resolve(new Response(blob)));
  })});
  const keys=["hill","town","arch","trim","gate","horse","lamp","bed"];
  w.CoastCatalog.lusgate=Object.fromEntries(keys.map(k=>[k,{...entry,start:0,url:k,total:blob.length,room:k==="bed"}]));
  const d=w.CoastDelivery,stop=d.warmLusgate(()=>{});
  assert.deepEqual(paths,keys.slice(0,3));
  const take=d.lusgate("gate");
  pending.get("town")();await new Promise(setImmediate);
  assert.deepEqual(paths,["hill","town","arch","gate"]);
  pending.get("gate")();assert.ok(model.equals(await take));
  assert.deepEqual(paths,["hill","town","arch","gate","trim"]);
  stop();
  for(const k of ["hill","arch","trim"])pending.get(k)();
  await new Promise(setImmediate);
  assert.equal(paths.length,5);
  assert.ok(model.equals(await d.lusgate("trim")));
  assert.equal(paths.length,5);
});
test("guild scans share one compressed transfer and expose independent aligned views",async()=>{
  const {entry}=fixture();
  const data=Buffer.from([1,2,3,4,5,6,7]),packet=gzipSync(data);
  let count=0;
  const w=boot(entry,{fetch:async()=>{count++;return new Response(packet);}});
  w.CoastCatalog.city={light:{bundles:{inn:{url:"street.bin",size:data.length,bytes:packet.length}},
    parts:{door:["inn",0,3,1,1,"test","door.webp"],roof:["inn",3,4,1,1,"test",null]}}};
  const [door,roof]=await Promise.all(["door","roof"].map(id=>w.CoastDelivery.city("light",id)));
  assert.equal(count,1);
  assert.equal(door.map,"door.webp");assert.equal(roof.map,null);
  assert.equal(roof.b.byteOffset,0);
  assert.deepEqual([...door.b,...roof.b],[...data]);assert.notEqual(door.b.buffer,roof.b.buffer);
  assert.equal(await w.CoastDelivery.city("light","missing"),undefined);
});
test("slow return navigation needs both matching files and never overrides a reload or another page",async()=>{
  const handlers={},origin="https://example.invalid/";
  let delay=false,missing=false;
  vm.runInNewContext(source("../tools/web-shell"),{
    self:{registration:{scope:origin},addEventListener:(k,fn)=>handlers[k]=fn},
    URL,Response,requiredFiles:["app.js","app.css"],entryHTML:"previous",clearTimeout,
    setTimeout:fn=>setTimeout(fn,1),
    fetch:async (req,init)=>{
      if(init?.cache==="only-if-cached"){
        assert.equal(init.mode,"same-origin");
        return new Response("",{status:missing&&req.pathname==="/app.css"?504:200});
      }
      if(delay)await new Promise(r=>setTimeout(r,20));
      return new Response("fresh");
    }
  });
  async function navigate(path="",cache="default"){
    let response;
    handlers.fetch({request:{method:"GET",mode:"navigate",cache,url:origin+path},
      waitUntil(){},respondWith(value){response=value;}});
    return (await response)?.text();
  }
  assert.equal(await navigate(),"fresh");
  delay=true;
  assert.equal(await navigate("index.html?hero=ric"),"previous");
  assert.equal(await navigate("","reload"),undefined);
  assert.equal(await navigate("","no-cache"),undefined);
  assert.equal(await navigate("bestiary.html"),undefined);
  missing=true;
  assert.equal(await navigate(),"fresh");
});

test("a local GM game always loads its live table entry even on a slow return",()=>{
  const handlers={},scope="http://127.0.0.1:4812/";
  vm.runInNewContext(source("../tools/web-shell"),{
    self:{registration:{scope},addEventListener:(key,fn)=>handlers[key]=fn},
    URL,fetch(){assert.fail("the worker must leave the dynamic HTML to the server");}
  });
  for(const path of ["","index.html?hero=ric"]){
    handlers.fetch({request:{method:"GET",mode:"navigate",cache:"default",url:scope+path},
      respondWith(){assert.fail("the build-time configuration is not the local configuration");}});
  }
});
