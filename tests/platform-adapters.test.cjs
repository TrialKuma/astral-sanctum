"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=id=>fs.readFileSync(path.join(__dirname,"../coast",id+".js"),"utf8");
// No browser globals, URL, timers, storage, fetch or audio polyfills.
const {CoastPlatform,BattleSound,CoastMusic}=vm.runInNewContext(
  ["platform","music","vfx/sound"].map(source).join("\n")+"\n({CoastPlatform,BattleSound,CoastMusic})");
const turn=()=>new Promise(setImmediate);
const button=()=>({setAttribute(k,v){this[k]=v;},contains(node){return node===this;}});

test("flipY maps keep their image orientation and release temporary URLs even on a failed decode",async()=>{
  const revoked=[],opened=[];
  let bitmap=0,broken=false;
  const host={
    URL:{createObjectURL:file=>{opened.push(file);return "blob:"+file;},revokeObjectURL:url=>revoked.push(url)},
    async createImageBitmap(){bitmap++;return {width:256};},
    Image:class{async decode(){if(broken)throw Error("broken texture");}}
  };
  const {assets}=CoastPlatform.forBrowser(host);
  assert.equal((await assets.decodeImage("hero",false)).width,256);
  assert.equal((await assets.decodeImage("inn",true)).src,"blob:inn");
  broken=true;
  await assert.rejects(assets.decodeImage("roof",true),/broken texture/);
  assert.equal(bitmap,1);
  assert.deepEqual(opened,["inn","roof"]);
  assert.deepEqual(revoked,["blob:inn","blob:roof"]);
});

test("disk music consumes currentScript once, while deployed tracks use the immutable binary",async()=>{
  let script,timer,requests=0;
  const host={location:{protocol:"file:"},CoastCatalog:{music:{"port-field":"./packs/field.mp3"}},
    atob,document:{createElement:type=>({type,remove(){this.removed=true;}}),head:{append(el){script=el;}}},
    setTimeout(fn,delay){assert.equal(delay,25000);timer=fn;return 1;},
    clearTimeout(id){assert.equal(id,1);timer=null;},
    async fetch(src,opts){
      requests++;assert.equal(src,"./packs/field.mp3");
      assert.equal(opts.priority,"low");assert.equal(opts.cache,"force-cache");
      return new Response("mp3");
    }
  };
  const {audio,assets}=CoastPlatform.forBrowser(host);
  const plan=assets.script("./packs/plan.js",{priority:"high"});
  assert.equal(script.fetchPriority,"high");
  script.onload();await plan;
  const disk=audio.music("port-field");
  assert.equal(script.fetchPriority,undefined);
  assert.equal(script.src,"./coast/assets/music/port-field.mp3.js?v=1");
  script.bgm="bXAz";script.onload();
  assert.equal(Buffer.from(await disk).toString(),"mp3");
  assert.ok(script.removed&&!script.bgm&&!script.onload&&!script.onerror&&!timer);
  const revised=audio.music("plorant-field",2);
  assert.equal(script.src,"./coast/assets/music/plorant-field.mp3.js?v=2");
  script.bgm="bXAz";script.onload();
  assert.equal(Buffer.from(await revised).toString(),"mp3");
  const delayed=audio.music("port-battle");
  timer();
  await assert.rejects(delayed,/port-battle/);
  assert.ok(script.removed&&!script.onload&&!timer);
  assert.equal(requests,0);
  host.location.protocol="https:";
  assert.equal(Buffer.from(await audio.music("port-field")).toString(),"mp3");
  assert.equal(requests,1);
});

test("browser workers stream real sound samples and release their URLs on success and failure",async()=>{
  let terminated=0,revoked=0;
  const host={
    Blob:class{constructor(parts){this.text=parts.join("");}},
    URL:{createObjectURL:b=>b.text,revokeObjectURL(){revoked++;}},
    Worker:class{
      constructor(src,{name}){
        assert.equal(name,"battle-sound");
        const c={postMessage:(data,transfers)=>{
          if(data)assert.equal(transfers[0],data.pcm.buffer);
          this.onmessage({data});
        }};
        c.self=c;vm.runInNewContext(src,c);this.postMessage=data=>c.onmessage({data});
      }
      terminate(){terminated++;}
    }
  };
  const {workers}=CoastPlatform.forBrowser(host);
  let first,run;
  const platform=CoastPlatform.create({workers:{available:true,run(name,data,program,part){
    // Use one of the real timbres to check the same worker source in a separate realm.
    data={...data,sounds:{chime:data.sounds.chime}};
    return run=workers.run(name,data,program,msg=>{first=msg;part(msg);});
  }}});
  BattleSound.create(button(),{automatic:true,platform});
  await run;
  assert.equal(first.name,"chime");
  assert.deepEqual([...first.pcm],[...BattleSound.synth("chime")]);
  assert.equal(terminated,1);assert.equal(revoked,1);
  host.Worker=class{constructor(){throw Error("blocked");}};
  await assert.rejects(workers.run("blocked",{},()=>""),/blocked/);
  assert.equal(revoked,2);
});

// The fake device records sample times and gains without allocating a whole
// soundtrack.
function device(frames=()=>portFrames){
  const param=()=>({value:0,setValueAtTime(v){this.value=v;},linearRampToValueAtTime(v){this.value=v;},
    cancelScheduledValues(){},setTargetAtTime(v){this.value=v;}});
  const connect=function(node){this.output=node;};
  return {
    state:"suspended",sampleRate:44100,currentTime:2.125,destination:{},voices:[],
    async resume(){this.state="running";},async suspend(){this.state="suspended";},
    createGain:()=>({gain:param(),connect}),
    createDynamicsCompressor:()=>({threshold:{},ratio:{},attack:{},release:{},connect}),
    createStereoPanner:()=>({pan:{},connect}),
    async decodeAudioData(track){
      return {length:Math.round((frames(track)+2*2657)*this.sampleRate/44100),numberOfChannels:1,getChannelData:()=>({
        subarray:(from,to)=>({from,to,track})
      })};
    },
    createBuffer(channels,length,rate){
      return {length,duration:length/rate,copyToChannel(data){this.data=data;},
        getChannelData:()=>new Float32Array(length)};
    },
    createBufferSource(){
      const {voices}=this;
      return {connect,playbackRate:{},start(time,offset){voices.push({source:this,time,offset});},
        stop(){this.stopped=true;}};
    }
  };
}

// All lengths exclude the mirrored samples on both ends of the MP3.
const portFrames=3386880;
const scoreCases=[
  {zone:"port",pair:portFrames,scene:2116800,version:3,sceneVersion:3,sceneGain:.93875,boss:"chime"},
  {zone:"guild",pair:3175200,scene:2646000,version:3,sceneVersion:3},
  {zone:"north-ebisdo",pair:3175200,scene:1905120,version:3,sceneVersion:3,battleGain:.999655,boss:"ne-leviathan"},
  {zone:"plorant",pair:3528000,scene:2860541,version:2,sceneVersion:1}
];
for(const {zone,pair,scene,version,sceneVersion,battleGain=1,sceneGain=1,boss} of scoreCases){
  test(zone+" music synchronizes both arrangements and uses the matching scene, cache versions and gains",async()=>{
    for(const rate of [44100,48000]){
      let inside=false,combat=false;
      const score=vm.runInNewContext(source("music")+"\nCoastMusic",{
        Grande:{guildX:0,region:{x:0,z:0,terrace:()=>inside?0.7:0}},
        GrandeCity:{inTavern:()=>inside}
      });
      const tracks=[],ctx=device(name=>name===zone+"-scene"?scene:pair);
      ctx.sampleRate=rate;
      const platform=CoastPlatform.create({
        onGesture:fn=>fn(),
        audio:{context:()=>ctx,music(name,revision=1){tracks.push([name,revision]);return name;}}
      });
      const music=score.create(button(),null,platform);
      const enemy={x:100,z:100,site:{id:boss,notice:5},aggressive:false};
      const game={state:{player:{x:0,z:0},mobs:boss?[enemy]:[]},zone:()=>zone,inCombat:()=>combat};
      music.update(game,0);await turn();
      assert.equal(ctx.voices.length,2);
      const [field,battle]=ctx.voices;
      assert.equal(field.source.output.gain.value,1);
      assert.equal(battle.source.output.gain.value,0);
      assert.equal(field.time,battle.time);
      for(const voice of ctx.voices){
        assert.equal(voice.source.buffer.length,Math.round(pair*rate/44100));
        assert.equal(voice.source.buffer.data.from,Math.round(2657*rate/44100));
        assert.equal(voice.source.loopEnd,pair/44100);
      }
      combat=true;ctx.currentTime+=1;music.update(game,100);
      assert.equal(battle.source.output.gain.value,battleGain);
      inside=true;enemy.aggressive=true;combat=false;ctx.currentTime+=2;
      music.update(game,200);await turn();
      assert.deepEqual(tracks,[[zone+"-field",version],[zone+"-battle",version],[zone+"-scene",sceneVersion]]);
      const cue=ctx.voices[2].source;
      assert.equal(cue.buffer.length,Math.round(scene*rate/44100));
      assert.equal(cue.buffer.data.from,Math.round(2657*rate/44100));
      assert.equal(cue.output.gain.value,sceneGain);
    }
  });
}
test("muted preferences, shared gesture unlock and late battle stems preserve the audio clock",async()=>{
  const ctx=device(),gestures=[],tracks=[];
  const fx=button(),bgm=button();
  let contexts=0,hidden=false,pause,resume,finishBattle,fighting=false;
  const platform=CoastPlatform.create({
    onGesture:fn=>gestures.push(fn),onVisibility:(hide,show)=>{pause=hide;resume=show;},hidden:()=>hidden,
    audio:{
      context(){contexts++;return ctx;},
      music(name){
        tracks.push(name);
        return name==="port-battle"?new Promise(done=>{finishBattle=()=>done(name);}):name;
      }
    }
  });
  const {store}=platform;
  store.setItem("astral-coast-music","off");store.setItem("astral-coast-sfx","off");
  const sound=BattleSound.create(fx,{automatic:true,platform});
  const music=CoastMusic.create(bgm,sound.context,platform);
  const game={state:{player:{},mobs:[]},zone:()=>"port",inCombat:()=>fighting};
  const gesture=target=>gestures.forEach(fn=>fn({target}));
  assert.equal(fx["aria-pressed"],"false");assert.equal(bgm["aria-pressed"],"false");
  gesture({});music.update(game,0);
  assert.equal(contexts,0);assert.deepEqual(tracks,[]);
  gesture(bgm);bgm.onclick();
  assert.equal(store.getItem("astral-coast-music"),"on");
  music.update(game,100);await turn();
  assert.deepEqual(tracks,["port-field","port-battle"]);
  const [field]=ctx.voices;
  assert.equal(field.offset,0);
  assert.deepEqual({...field.source.buffer.data},{from:2657,to:2657+portFrames,track:"port-field"});
  ctx.currentTime+=95.27;fighting=true;
  music.update(game,200);finishBattle();await turn();
  const battle=ctx.voices[1],frames=Math.round((battle.time-field.time)*ctx.sampleRate);
  assert.equal(Math.round(battle.offset*ctx.sampleRate),frames%portFrames);
  assert.equal(battle.source.buffer.data.track,"port-battle");
  fighting=false;ctx.currentTime+=.25;music.update(game,300);
  assert.equal(ctx.voices.length,2);
  assert.ok(!field.source.stopped&&!battle.source.stopped);
  gesture(fx);fx.onclick();assert.equal(contexts,1);
  assert.equal(store.getItem("astral-coast-sfx"),"on");
  bgm.onclick();assert.equal(store.getItem("astral-coast-music"),"off");
  hidden=true;pause();sound.awaken();
  assert.equal(ctx.state,"suspended");assert.equal(ctx.voices.length,2);
  hidden=false;resume();sound.awaken();
  assert.equal(ctx.state,"running");assert.equal(ctx.voices.length,3);
  assert.equal(contexts,1);
});

test("automatic sound waits for a gesture and discards effects heard before unlock",()=>{
  const ctx=device(),control=button();
  let unlock,opened=0;
  const platform=CoastPlatform.create({audio:{context(){opened++;return ctx;}},onGesture:fn=>{unlock=fn;}});
  const sound=BattleSound.create(control,{automatic:true,platform});
  const pending={kind:"gain",t:0,x:0},player={x:0};
  sound.listen([pending],player);
  unlock({target:control});
  assert.equal(opened,0);
  unlock();sound.listen([pending],player);
  assert.equal(opened,1);assert.equal(ctx.voices.length,0);
  sound.listen([{...pending}],player);
  assert.equal(ctx.voices.length,1);
});
