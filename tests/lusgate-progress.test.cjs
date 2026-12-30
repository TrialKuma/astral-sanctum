"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const src=file=>fs.readFileSync(path.resolve(__dirname,"../coast",file+".js"),"utf8");
const turn=()=>new Promise(resolve=>setImmediate(resolve));
class Bytes extends Uint8Array{
  setFromBase64(code){
    const bytes=Buffer.from(code,"base64");
    this.set(bytes);
    return {read:code.length,written:bytes.length};
  }
}
const {lusgateTransfers,readLusgatePacket,districtReading}=vm.runInNewContext(
  src("lusgate/scene")+"\n"+src("controllers/opening")+"\n({lusgateTransfers,readLusgatePacket,districtReading})",{Uint8Array:Bytes});

test("卢斯盖特首个大包读到中途就有实数，后续分片与重传不重复计数",async()=>{
  const weights={hill:600,arch:200},samples=[];
  const meter=lusgateTransfers(Object.keys(weights),k=>weights[k],s=>samples.push({...s}));
  const raw=Buffer.alloc(600,7).toString("base64");
  const chunks=['window.LusgateAssets["hill"]="'+raw.slice(0,200),raw.slice(200)+'";'];
  const chunksRead=[];
  await readLusgatePacket({utf8:x=>x,request:(_,options,read)=>read({ok:true,next:()=>chunks.shift()})},
    "hill","hill",600,(n,total)=>{
      meter.mark("hill",n,total);
      chunksRead.push(n);
      if(n<total){
        assert.equal(samples.at(-1).loaded,150);
        meter.mark("arch",1,2);
        meter.mark("hill",12,total);
        assert.equal(samples.at(-1).loaded,250);
        assert.equal(samples.at(-1).ready,0);
      }
    });
  assert.deepEqual(chunksRead,[150,600]);
  assert.equal(samples.at(-1).loaded,700);
  meter.ready("hill");meter.ready("arch");
  assert.deepEqual(samples.at(-1),{loaded:800,total:800,ready:2,count:2});
});

test("缓慢网络只推进耗时，真实字节不增加时百分比不动",()=>{
  const state={phase:"street",started:0,changed:2000,detail:{loaded:1e6,total:4e6,count:7,ready:1}};
  const early=districtReading(state,3800),late=districtReading(state,25000);
  assert.equal(early.ratio,.25);
  assert.equal(late.ratio,early.ratio);
  assert.ok(!early.stalled&&late.stalled);
  assert.match(late.label,/1\.0 \/ 4\.0 MB/);
  assert.match(late.elapsed,/25 秒/);
  state.detail.loaded=4e6;
  const parsing=districtReading(state,25001);
  assert.match(parsing.label,/整理街区模型 1 \/ 7/);
  assert.equal(parsing.ratio,undefined);
});

test("地表和整座街区共享一条下载进度，不因换阶段回零",()=>{
  const state={phase:"surfaceFiles",started:0,changed:0,terrainBytes:3e6,streetBytes:57e6,
    detail:{loaded:2.7e6,total:3e6}};
  const first=districtReading(state,5500);
  assert.equal(first.ratio,.045);
  assert.match(first.label,/2\.7 \/ 60\.0 MB/);
  state.phase="street";state.detail={loaded:9e6,total:57e6};
  const next=districtReading(state,6500);
  assert.equal(next.ratio,.20);
  assert.match(next.label,/12\.0 \/ 60\.0 MB/);
});

test("街区分片先于地表到达，等待资料、重试和场景接管共用一套进度，进屋另计",async()=>{
  const {ctx,GrandeWorld}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  const city=GrandeWorld.get("lusgate"),platform=ctx.CoastPlatform.browser;
  GrandeWorld.get("plorant").readScans=async()=>new Map();
  let now=0,next,parcel,plans,fail,builds=0,stops=0,reads=0;
  const warm=[],pack={url:"surface",script:"plan",bytes:1e6};
  platform.time=()=>now;
  platform.assets={
    streaming:true,catalog:{lusgatePlans:pack,lusgate:{
      hill:{bytes:1e6},arch:{bytes:2e6},town:{bytes:1e6},tree:{bytes:5e6},bed:{bytes:7e6,room:true}
    }},
    blob:parts=>parts[0],gunzip:data=>data,utf8:()=>JSON.stringify({
      LusgateSky:1,LusgatePaving:1,LusgateLevels:1,LusgateLeaves:1,LusgateStreetLevels:1
    }),
    script:(url,options)=>{
      assert.equal(url,pack.script);assert.equal(options.priority,"high");
      return new Promise((resolve,reject)=>{plans=resolve;fail=reject;});
    },
    request(url,opts,consume){
      reads++;
      return consume({ok:true,next:()=>new Promise(resolve=>next=resolve)});
    }
  };
  ctx.CoastDelivery={warmLusgate(observe,preload){
    assert.ok(plans&&next,"先请求街区脚本与地表，再开始预载");
    warm.push(preload);parcel=observe;
    return ()=>{stops++;};
  }};
  const reading=()=>districtReading(city.loadState,now);
  const first=city.prepare({},"light");
  now=1000;parcel("first",1e6);
  assert.equal(reading().ratio,.1);
  next(new Uint8Array(pack.bytes));await turn();next(null);await turn();
  now=21000;
  assert.ok(reading().stalled);
  parcel("second",2e6);parcel("third",1e6);
  assert.ok(!reading().stalled);
  assert.equal(reading().ratio,.5);
  assert.match(reading().label,/等待街区资料.*5\.0 \/ 10\.0 MB/);
  fail(Error("引导脚本中断"));
  await assert.rejects(first,/引导脚本中断/);
  const retry=city.prepare({},"light");
  parcel("first",1e6);parcel("second",23);
  assert.equal(reading().ratio,.5);
  let report;
  ctx.buildLusgateDistrict=async(t,r,low,notify)=>{
    report=notify;
    const alreadyReceived=builds ? .7 : .5;
    assert.equal(reading().ratio,alreadyReceived);
    notify(.03,"street",{loaded:0,total:9e6,count:4,ready:0});
    assert.equal(reading().ratio,alreadyReceived);
    parcel("fourth",2e6);
    notify(.5,"street",{loaded:4e6,total:9e6,count:4,ready:3});
    assert.equal(reading().ratio,.7);
    if(!builds++)throw Error("街景中断");
    parcel("fourth",5e6);
    assert.match(reading().label,/整理街区模型 3 \/ 4/);
    return ()=>({});
  };
  plans();await assert.rejects(retry,/街景中断/);
  await city.prepare({},"light");
  assert.deepEqual(warm,[true,true,false]);
  assert.equal(reads,1);assert.equal(stops,3);
  now=73000;report(.82,"rooms",{loaded:1e6,total:4e6,ready:0,count:2});
  assert.equal(reading().ratio,.25);
  assert.match(reading().label,/室内资源 1\.0 \/ 4\.0 MB/);
  assert.equal(reading().elapsed,"已用 0 秒");
});

test("过境下载失败可立即重试，直到街区成功挂载才撤开遮罩",async()=>{
  const win={};
  vm.compileFunction(src("../vendor/three.file.min"),["window"])(win);
  const T=win.RiftFileThree,scene=new T.Scene();
  scene.background=new T.Color();
  let now=100,attempt=0,resume,installs=0;
  const region={name:"卢斯盖特",id:"lusgate",x:0,z:0,rx:1,rz:1,
    async prepare(){
      this.loadState={phase:"plans",started:now,changed:now,detail:{ready:0,count:2}};
      if(!attempt++)throw Error("503");
      await new Promise(done=>resume=done);
    },
    mount(){installs++;return {};}
  };
  const world={regions:new Map([[region.id,region]]),at:()=>region};
  const stream=vm.runInNewContext(src("world-view")+"\nstreamWorld",{
    GrandeWorld:world,Coast:{bridges:[]},CoastDelivery:{catalog:{}},console:{warn(){}}
  });
  const api=stream({T,scene,sun:new T.DirectionalLight(),hemi:new T.HemisphereLight(),
    library:{detail:"light"},redraw(){},platform:{time:()=>now}});
  const read=()=>api.blocked({x:0,z:0});
  assert.ok(read());
  await turn();
  now=800;
  const failure=read();
  assert.ok(failure.retryAt>now);
  failure.retry();failure.retry();
  assert.equal(attempt,2);
  assert.equal(read().failures,1);
  assert.equal(read().retry,null);
  assert.equal(installs,0);
  resume();await turn();
  assert.equal(read(),"");
  assert.equal(installs,1);
  failure.retry();
  assert.equal(attempt,2);
});

test("掉线时能重试，无数据时提供明确的整页重载入口，首帧后收起",()=>{
  const nodes=new Map();
  const node=()=>({hidden:true,dataset:{},classList:{add(){},remove(){},toggle(){}},setAttribute(){},
    style:{setProperty(){}},replaceChildren(...children){this.children=children;}});
  const by=id=>{if(!nodes.has(id))nodes.set(id,node());return nodes.get(id);};
  const matchMedia=()=>({matches:false});
  const create=vm.runInNewContext(src("controllers/opening")+"\ncreateCoastOpening",{
    document:{body:node(),head:{append(){}},getElementById:by,createElement:node},URLSearchParams,
    window:{matchMedia},matchMedia,Grande:{},performance:{mark(){}}
  });
  let now=1000,reloads=0,attempts=0;
  const opening=create({time:()=>now,location:{search:"",reload(){reloads++;}}});
  const status={phase:"street",started:0,changed:1000,detail:{loaded:5,total:20}};
  const wait={message:"正在载入卢斯盖特",state:status};
  opening.present();
  opening.waiting(wait);
  const veil=by("passage-wait"),[title,label,meter,time,button]=veil.children;
  assert.equal(title.textContent,wait.message);
  assert.equal(meter.value,.25);
  assert.match(time.textContent,/25%/);
  assert.ok(button.hidden&&!veil.hidden);
  now=22000;
  opening.waiting(wait);
  assert.equal(reloads,0);
  assert.ok(!button.hidden);assert.match(button.textContent,/重新载入页面/);
  button.onclick();assert.equal(reloads,1);
  opening.waiting({...wait,retryAt:25000,retry(){attempts++;}});
  assert.match(label.textContent,/3 秒后自动重试/);
  assert.equal(button.textContent,"立即重试");
  button.onclick();
  assert.equal(attempts,1);
  assert.equal(reloads,1);
  opening.present();
  assert.equal(veil.hidden,true);
});

test("导出街区资料两包并行，地表断流后仅重试数据，门扇和原图索引与本地一致",async()=>{
  const {lusgatePlans}=await import("../tools/lusgate-plans.mjs");
  const files=new Map();
  const bundle=lusgatePlans(file=>fs.readFileSync(path.resolve(__dirname,"..",file),"utf8"),(id,ext,bytes)=>{
    const name=id+"."+ext;
    files.set(name,bytes);
    return name;
  });
  assert.equal(files.size,2);
  const {ctx,GrandeWorld}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  const city=GrandeWorld.get("lusgate"),called=[],data=files.get(bundle.url);
  const {gunzipSync}=require("node:zlib");
  let trial=0,builds=0;
  ctx.CoastPlatform.browser.assets={
    catalog:{lusgatePlans:bundle},streaming:true,gunzip:gunzipSync,
    utf8:bytes=>bytes.toString("utf8"),blob:parts=>Buffer.concat(parts),
    async script(url){
      called.push(url);
      assert.equal(url,bundle.script);
      vm.runInContext(files.get(url).toString("utf8"),ctx);
      assert.equal(typeof ctx.buildLusgateDistrict,"function");
      assert.equal(typeof ctx.LusgateStreetLOD.create,"function");
      ctx.buildLusgateDistrict=async(t,r,low,notify,batch)=>{
        assert.equal(batch.plans,true);
        builds++;
        return ()=>({});
      };
    },
    async request(url,options,consume){
      called.push(url);
      assert.equal(url,bundle.url);
      const chunks=[data.subarray(0,10000)];
      if(trial++)chunks.push(data.subarray(10000));
      await consume({ok:true,next:async()=>chunks.shift()});
    }
  };
  GrandeWorld.get("plorant").readScans=async()=>new Map();
  await assert.rejects(city.prepare({},"light"),/未完整读取/);
  assert.equal(city.loadState.detail.loaded,10000);
  assert.ok(!city.templates);
  const table=ctx.LusgateAssets;
  await Promise.all([city.prepare({},"light"),city.prepare({},"light")]);
  assert.equal(city.templates,true);
  assert.equal(builds,1);
  assert.equal(ctx.LusgateAssets,table);
  assert.deepEqual(called,[bundle.script,bundle.url,bundle.url]);
  const original={};
  for(const file of ["list","list-b","sky.jpg","levels","paving-map","leaves","street-indices"]){
    vm.runInNewContext(src("lusgate/mesh/"+file),{window:original});
  }
  for(const [key,value] of Object.entries(original)){
    assert.ok(JSON.stringify(ctx[key])===JSON.stringify(value),key);
  }
  const district=Object.fromEntries(["town","lu-fence","lu-pergola","ivy","urn","flight"]
    .map(key=>[key,{detail:{url:key}}]));
  const oldSize=data.length;
  const travel=lusgatePlans(file=>fs.readFileSync(path.resolve(__dirname,"..",file),"utf8"),(id,ext,bytes)=>{
    files.set(id,bytes);
    return id;
  },district);
  assert.ok(travel.bytes<oldSize);
  const reduced=JSON.parse(gunzipSync(files.get(travel.url)));
  delete original.LusgateLevels.town;
  delete original.LusgateStreetLevels["lu-fence"];
  for(const [key,value] of Object.entries(reduced)){
    assert.ok(JSON.stringify(value)===JSON.stringify(original[key]),key);
  }
});
