"use strict";

// The two arrangements share a melody stem and a loop length. Never seek an
// already audible voice: a late decoder joins the same sample clock instead.
const CoastMusic=(()=>{
  const RATE=44100,GUARD=2657;
  // Lengths in the source masters, excluding the MP3 filterbank preroll/tail.
  const scores={
    port:{pair:3735529,scene:2082098,boss:"chime"},
    guild:{pair:3628800,scene:2442462},
    plorant:{pair:3907938,scene:2860541},
    "north-ebisdo":{pair:3320471,scene:2627752,boss:"ne-leviathan"}
  };
  const names=["field","battle","scene"];
  const key="astral-coast-music";
  const smooth=x=>x*x*(3-2*x);

  function situation(game,zone,boss){
    const p=game.state.player;
    if(boss&&!boss.dead&&boss.aggressive)return {mode:2,near:true};
    let inside=false,near=false;
    if(zone==="guild"){
      const x=p.x-Grande.guildX;
      inside=GrandeCity.inTavern(x,p.z);
      near=Math.abs(x-36)<5&&Math.abs(p.z-83)<5;
    }else if(zone==="plorant"){
      const r=globalThis.GrandeWorld?.get(zone)||Grande.region,height=r.terrace(p.x-r.x,p.z-r.z);
      inside=height>=.62;
      near=height>=.35;
    }else if(boss&&!boss.dead){
      near=Math.hypot(p.x-boss.x,p.z-boss.z)<boss.site.notice+20;
    }
    return {mode:game.inCombat()?1:inside?2:0,near:near||inside};
  }

  // Use lazy script payloads like the scene models. This also works when the
  // game is opened from disk, where fetch(file://...) is normally blocked.
  function loadBytes(zone,i){
    const file=globalThis.CoastDelivery?.catalog?.music[zone+"-"+names[i]];
    if(file)return fetch(file,{priority:"low",cache:"force-cache"}).then(res=>{
      if(!res.ok)throw Error("Music HTTP "+res.status);
      return res.arrayBuffer();
    });
    return new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      const timeout=setTimeout(()=>finish(false),25000);
      function finish(ok){
        clearTimeout(timeout);
        script.onload=script.onerror=null;
        script.remove();
        const data=script.bgm;
        delete script.bgm;
        if(!ok||!data)return reject(new Error("Missing score: "+zone+"/"+names[i]));
        try{
          if(Uint8Array.fromBase64)return resolve(Uint8Array.fromBase64(data).buffer);
          const bin=atob(data),bytes=new Uint8Array(bin.length);
          for(let j=0;j<bytes.length;j++)bytes[j]=bin.charCodeAt(j);
          resolve(bytes.buffer);
        }catch(error){reject(error);}
      }
      script.onload=()=>finish(true);
      script.onerror=()=>finish(false);
      script.src="./coast/assets/music/"+zone+"-"+names[i]+".mp3.js?v=1";
      document.head.append(script);
    });
  }

  async function decode(ctx,zone,i){
    const bytes=await loadBytes(zone,i);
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
          if(j===0&&initial)c.gain.setValueAtTime(gains[i],time);
          else c.gain.linearRampToValueAtTime(gains[i],time);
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

  function create(button,context){
    let enabled=true,ctx,output,current,wanted,active,boss,mode=0,nextCheck=0,level=.53;
    try{enabled=localStorage.getItem(key)!=="off";}catch{}
    function describe(){
      button.setAttribute("aria-pressed",String(enabled));
      button.textContent=enabled?"音乐 开":"音乐 关";
    }
    function apply(bank){
      if(bank!==wanted||!enabled||document.hidden)return;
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
        const data=await decode(ctx,bank.zone,i);
        if(wanted!==bank)return;
        bank.install(i,data);
        apply(bank);
      }catch(error){
        // A bad download should never break play or stop the other layers.
        bank.retry[i]=ctx.currentTime+12;
      }finally{bank.pending[i]=false;}
    }
    function update(game,now){
      if(!enabled||!output||document.hidden||game===current&&now<nextCheck)return;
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
      if(!enabled||document.hidden||e&&button.contains(e.target))return;
      try{
        ctx??=context();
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
      if(ctx&&ctx.state!=="running"&&!document.hidden)ctx.resume().catch(()=>{});
      nextCheck=0;
    }
    button.onclick=()=>{
      enabled=!enabled;
      if(enabled)unlock();
      if(button.disabled)return;
      if(output)output.gain.setTargetAtTime(enabled?level:0,ctx.currentTime,.036);
      nextCheck=0;
      try{localStorage.setItem(key,enabled?"on":"off");}catch{}
      describe();
    };
    describe();
    for(const type of ["pointerdown","pointerup","touchend","keydown","click"])window.addEventListener(type,unlock,true);
    document.addEventListener("visibilitychange",()=>document.hidden?pause():resume());
    window.addEventListener("pagehide",pause);
    window.addEventListener("pageshow",resume);
    function setVolume(value){
      level=value*.82;
      if(enabled&&output)output.gain.setTargetAtTime(level,ctx.currentTime,.03);
    }
    return {update,setVolume};
  }
  return {create};
})();
