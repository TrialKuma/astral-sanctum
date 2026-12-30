"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const SunWalk=require("../coast/lusgate/walk.js");
const root=path.resolve(__dirname,"..");
const music=vm.runInNewContext(fs.readFileSync(path.join(root,"coast/music.js"),"utf8")+"\nCoastMusic",{SunWalk});
const turn=()=>new Promise(resolve=>setImmediate(resolve));

// Capture scheduling and loop boundaries without loading the MP3 files.
function setup(sampleRate){
  const requests=[],voices=[],gains=[];
  let finish;
  const late=new Promise(resolve=>{finish=()=>resolve("lusgate-battle");});
  const gain=()=>({value:0,cancelScheduledValues(){},setValueAtTime(v){this.value=v;},linearRampToValueAtTime(v){this.value=v;}});
  const ctx={
    sampleRate,currentTime:1,state:"running",
    createGain(){const g=gain();gains.push(g);return {gain:g,connect(){}};},
    async decodeAudioData(track){
      const samples=track==="lusgate-scene"?2646000:3528000;
      return {length:Math.round((samples+5314)*sampleRate/44100),numberOfChannels:1,
        getChannelData:()=>({subarray:(a,b)=>({a,b,track})})};
    },
    createBuffer(n,length,rate){return {length,duration:length/rate,copyToChannel(s){this.clip=s;}};},
    createBufferSource(){
      return {connect(){},start(time,offset){voices.push({time,offset,buffer:this.buffer});},stop(){}};
    }
  };
  const platform={store:{getItem:()=>null},hidden:()=>false,onGesture:fn=>fn(),onVisibility(){},
    audio:{music(name,version){requests.push([name,version]);return name==="lusgate-battle"?late:name;}}};
  const score=music.create({setAttribute(){}},()=>ctx,platform);
  const game={state:{player:{},arch:{}},zone:()=>"lusgate",inCombat:()=>game.fighting};
  async function update(q,fighting=false){
    game.state.arch.world=q?{p:q}:null;game.fighting=fighting;
    ctx.currentTime+=3;
    assert.equal(score.update(game,ctx.currentTime*1000),undefined);
    await turn();
  }
  return {requests,voices,gains,finish,update};
}

for(const rate of [44100,48000])test("卢斯盖特街道与战斗同相，门前预取，楼内与开阔路面分轨 "+rate,async()=>{
  const {requests,voices,gains,finish,update}=setup(rate);
  await update(SunWalk.world("road").p);
  assert.deepEqual(requests,[["lusgate-field",1],["lusgate-battle",1]]);
  assert.equal(voices.length,1);
  assert.equal(voices[0].buffer.length,80*rate);
  await update(null,true);
  assert.equal(gains[2].value,1);
  finish();await turn();
  assert.equal(voices[1].offset,voices[1].time-voices[0].time);
  assert.equal(voices[1].buffer.length,80*rate);
  assert.equal(gains[3].value,1);
  const h=SunWalk.terrain.houses.byId[0];
  await update({...h.doors[0].at(1.84),y:h.level,kind:"lane"});
  assert.deepEqual(requests[2],["lusgate-scene",1]);
  assert.equal(voices.length,2);
  for(const at of ["pier","lift","stairs","overlook","gallery","top"]){
    await update(SunWalk.world(at).p);
    assert.equal(gains[4].value,1,at);
  }
  assert.equal(voices[2].buffer.length,60*rate);
  for(const kind of ["road","lane","terrace","meadow"]){
    await update({x:0,z:0,y:0,kind});
    assert.equal(gains[2].value,1,kind);
    await update({x:0,z:0,y:0,kind:"room"});
    assert.equal(gains[4].value,1);
  }
  await update({kind:"bridge",on:false},true);
  assert.equal(gains[3].value,1);
  await update({kind:"bridge",on:false});
  assert.equal(gains[4].value,1);
  assert.equal(requests.length,3);
});

test("拱门前只预取，网页包收录卢斯盖特三个独立音轨",async()=>{
  const {requests,voices,update}=setup(44100);
  await update(SunWalk.world("porch").p);
  assert.equal(requests[2][0],"lusgate-scene");
  assert.equal(voices.length,1);
  const {webAssets}=await import("../tools/web-assets.mjs");
  const files=webAssets(root);
  for(const track of ["field","battle","scene"])
    assert(files.has("coast/assets/music/lusgate-"+track+".mp3.js"));
});
