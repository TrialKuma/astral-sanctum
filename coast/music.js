"use strict";

// The two arrangements share a melody stem and a loop length. Never seek an
// already audible voice: a late decoder joins the same sample clock instead.
const CoastMusic=(()=>{
  const RATE=44100,GUARD=2657;
  // Lengths in the source masters, excluding the MP3 filterbank preroll/tail.
  const scores={
    port:{pair:3386880,pairVersion:3,scene:2116800,sceneVersion:3,sceneGain:.93875,boss:"chime"},
    guild:{pair:3175200,pairVersion:3,scene:2646000,sceneVersion:3},
    lusgate:{pair:3528000,pairVersion:1,scene:2646000,sceneVersion:1},
    plorant:{pair:3528000,pairVersion:2,scene:2860541,sceneVersion:1},
    "north-ebisdo":{pair:3175200,pairVersion:3,battleGain:.999655,scene:1905120,sceneVersion:3,boss:"ne-leviathan"}
  };
  const names=["field","battle","scene"];
  const key="astral-coast-music";
  const smooth=x=>x*x*(3-2*x);
  const archRooms=new Set(["room","hall","entry","deck","stairs","bridge","gallery","top"]);

  function situation(game,zone,boss){
    const p=game.state.player;
    if(boss&&!boss.dead&&boss.aggressive)return {mode:2,near:true};
    let inside=false,near=false;
    if(zone==="guild"){
      const x=p.x-Grande.guildX;
      inside=GrandeCity.inTavern(x,p.z);
      near=Math.abs(x-36)<5&&Math.abs(p.z-83)<5;
    }else if(zone==="lusgate"){
      // Roads and galleries can share XZ. Use the walker's actual contact,
      // and the door index alone for prefetch, without planning a route.
      const q=game.state.arch?.world?.p;
      if(q){
        inside=q.on||archRooms.has(q.kind);
        near=inside||(Math.abs(q.x)<5&&Math.abs(q.z)<12)||
          !!globalThis.SunWalk?.terrain?.houses?.closest(q,5);
      }
    }else if(zone==="plorant"){
      const r=globalThis.GrandeWorld?.get(zone)||Grande.region,height=r.terrace(p.x-r.x,p.z-r.z);
      inside=height>=.62;
      near=height>=.35;
    }else if(boss&&!boss.dead){
      near=Math.hypot(p.x-boss.x,p.z-boss.z)<boss.site.notice+20;
    }
    return {mode:game.inCombat()?1:inside?2:0,near:near||inside};
  }

  async function decode(audio,ctx,zone,i){
    const bytes=await audio.music(zone+"-"+names[i],i===2?scores[zone].sceneVersion:scores[zone].pairVersion);
    const raw=await ctx.decodeAudioData(bytes);
    const ratio=ctx.sampleRate/RATE;
    const length=Math.round(scores[zone][i===2?"scene":"pair"]*ratio);
    const guard=Math.round(GUARD*ratio);
    const extra=raw.length-length-guard*2;
    // Decoders ignoring the gapless header also return the MP3 encoder delay.
    if(extra < -3||extra>Math.ceil(3500*ratio))throw new Error("Unexpected music duration");
    const offset=guard+(extra>512?Math.min(extra,Math.round(1105*ratio)):0);
    const out=ctx.createBuffer(raw.numberOfChannels,length,ctx.sampleRate);
    for(let ch=0;ch<raw.numberOfChannels;ch++){
      out.copyToChannel(raw.getChannelData(ch).subarray(offset,offset+length),ch);
    }
    return out;
  }

  // For the correlated pair, complementary levels preserve the centered lead.
  // The independent set piece uses an equal-power dissolve over both layers.
  function weights(battle,scene){
    const a=scene*Math.PI/2,base=Math.cos(a)*(1+.35*battle*(1-battle));
    return [(1-battle)*base,battle*base,Math.sin(a)];
  }
  function createBank(ctx,output,zone){
    // Keep the audition's per-track levels separate from the crossfade curve.
    const trim=[1,scores[zone].battleGain??1,scores[zone].sceneGain??1];
    const volume=ctx.createGain(),channels=[],buffers=[],sources=[];
    volume.gain.value=0;
    volume.connect(output);
    for(let i=0;i<3;i++){
      const channel=ctx.createGain();
      channel.gain.value=0;channel.connect(volume);channels.push(channel);
    }
    let epoch,mode=-1,at=0,duration=0,from=[0,0],target=[0,0];
    const sampleRate=ctx.sampleRate;
    const nextFrame=()=>Math.ceil((ctx.currentTime+.032)*sampleRate);
    function start(i,frame,preroll=0){
      const buf=buffers[i],node=ctx.createBufferSource(),t=frame/sampleRate;
      if(i!==2)epoch??=frame;
      const offset=i===2?(buf.length-Math.round(preroll*sampleRate))%buf.length:(frame-epoch)%buf.length;
      node.buffer=buf;node.loop=true;node.loopEnd=buf.duration;
      node.connect(channels[i]);
      sources[i]?.stop(t);
      node.start(t,offset/sampleRate);
      sources[i]=node;
    }
    function position(t){
      const x=duration?smooth(Math.max(0,Math.min(1,(t-at)/duration))):1;
      return from.map((v,i)=>v+(target[i]-v)*x);
    }
    function select(next){
      // Stop spending CPU on the one-off cue after its fade has finished.
      if(mode!==2&&sources[2]&&ctx.currentTime>=at+duration){
        sources[2].stop();sources[2]=null;
      }
      if(next===mode||!buffers[next])return;
      const frame=nextFrame(),t=frame/sampleRate;
      const initial=mode===-1;
      const now=position(t);
      if(next===2&&now[1]<.0001)start(2,frame,initial?0:1.34);
      mode=next;at=t;
      // Keep the outgoing arrangement under a scene until it is silent.
      target=next===2?[now[0],1]:[Number(next===1),0];
      if(now[1]===1)now[0]=target[0];
      from=initial?target:now;
      // The audio clock keeps ticking through dialogue and open menus.
      // Ease back to the field track without a stop or a fresh downbeat.
      duration=initial?0:next===2?2.56:next===0?2.4:now[1]>.0001?2:.82;
      // Reversing at any point starts from the actual intermediate mix.
      for(const c of channels)c.gain.cancelScheduledValues(at);
      for(let j=0;j<=(initial?0:48);j++){
        const time=at+duration*j/48;
        const gains=weights(...position(time));
        channels.forEach((c,i)=>{
          const gain=gains[i]*trim[i];
          if(j===0&&initial)c.gain.setValueAtTime(gain,time);
          else c.gain.linearRampToValueAtTime(gain,time);
        });
      }
      if(initial){
        volume.gain.setValueAtTime(0,t);
        volume.gain.linearRampToValueAtTime(1,t+.8);
      }
    }
    function retire(){
      const t=ctx.currentTime+.032,level=volume.gain.value;
      volume.gain.cancelScheduledValues(t);
      volume.gain.setValueAtTime(level,t);
      volume.gain.linearRampToValueAtTime(0,t+.8);
      for(const src of sources)if(src)src.stop(t+.82);
      buffers.length=0;
    }
    return {zone,select,retire,buffers,pending:[],retry:[],
      install(i,buffer){
        buffers[i]=buffer;
        if(i!==2)start(i,nextFrame());
      }
    };
  }

  function create(button,context,platform=CoastPlatform.browser){
    let enabled=true,ctx,output,current,wanted,active,boss,mode=0,nextCheck=0,level=.53;
    try{enabled=platform.store.getItem(key)!=="off";}catch{}
    function describe(){
      button.setAttribute("aria-pressed",String(enabled));
      button.textContent=enabled?"音乐 开":"音乐 关";
    }
    function apply(bank){
      if(bank!==wanted||!enabled||platform.hidden())return;
      // Don't mute a playing region while its successor is still in transit.
      const ready=bank.buffers[mode]?mode:bank.buffers[0]?0:-1;
      if(ready<0)return;
      if(active!==bank){active?.retire();active=bank;}
      active.select(ready);
    }
    async function request(bank,i){
      if(bank.pending[i]||bank.buffers[i]||ctx.currentTime<bank.retry[i])return;
      bank.pending[i]=true;
      try{
        const data=await decode(platform.audio,ctx,bank.zone,i);
        if(wanted!==bank)return;
        bank.install(i,data);
        apply(bank);
      }catch(error){
        // A bad download should never break play or stop the other layers.
        bank.retry[i]=ctx.currentTime+12;
      }finally{bank.pending[i]=false;}
    }
    function update(game,now){
      if(!enabled||!output||platform.hidden()||game===current&&now<nextCheck)return;
      nextCheck=now+85;
      const zone=game.zone();
      if(!scores[zone])return;
      if(game!==current||zone!==wanted?.zone){
        current=game;
        const id=scores[zone].boss;
        boss=id&&game.state.mobs.find(m=>m.site.id===id);
        if(zone!==wanted?.zone){
          if(wanted!==active)wanted?.retire();
          wanted=zone===active?.zone?active:createBank(ctx,output,zone);
        }
      }
      const state=situation(game,zone,boss);
      mode=state.mode;
      if(mode===2)request(wanted,2);
      request(wanted,mode===1?1:0);
      request(wanted,mode===1?0:1);
      if(state.near&&mode!==2)request(wanted,2);
      apply(wanted);
    }
    function unlock(e){
      if(!enabled||platform.hidden()||e&&button.contains(e.target))return;
      try{
        ctx??=context?context():platform.audio.context();
        if(!output){
          output=ctx.createGain();output.gain.value=level;output.connect(ctx.destination);
        }
        if(ctx.state!=="running")ctx.resume().catch(()=>{});
      }catch{
        enabled=false;describe();button.disabled=true;button.textContent="音乐不可用";
      }
    }
    function pause(){
      if(ctx?.state==="running")ctx.suspend().catch(()=>{});
    }
    function resume(){
      // A muted BGM must not strand the effects bus on return to the page.
      if(ctx&&ctx.state!=="running"&&!platform.hidden())ctx.resume().catch(()=>{});
      nextCheck=0;
    }
    button.onclick=()=>{
      enabled=!enabled;
      if(enabled)unlock();
      if(button.disabled)return;
      if(output)output.gain.setTargetAtTime(enabled?level:0,ctx.currentTime,.036);
      nextCheck=0;
      try{platform.store.setItem(key,enabled?"on":"off");}catch{}
      describe();
    };
    describe();
    platform.onGesture(unlock);
    platform.onVisibility(pause,resume);
    function setVolume(value){
      level=value*.82;
      if(enabled&&output)output.gain.setTargetAtTime(level,ctx.currentTime,.03);
    }
    return {update,setVolume};
  }
  return {create};
})();
