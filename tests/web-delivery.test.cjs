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
function boot(entry,extra){
  const c={location:new URL("https://example.invalid/"),CoastCatalog:{models:{demo:entry}},
    URL,Blob,Uint8Array,DataView,TextDecoder,AbortController,ReadableStream,Response,DecompressionStream,
    console,atob,clearTimeout,setTimeout,requestAnimationFrame:cb=>setImmediate(cb),requestIdleCallback:cb=>setImmediate(cb),...extra};
  c.window=c;
  vm.runInNewContext(source("delivery")+"\n"+source("packet")+"\nthis.packet=CoastPacket;",c);
  return c;
}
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
