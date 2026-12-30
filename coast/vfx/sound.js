"use strict";

// Short, event-driven layers. They are synthesized once per timbre, never
// scheduled on the assumption that a projectile will find a target.
const BattleSound=(()=>{
  const rate=48000, tau=Math.PI*2;
  const {min,max,cos,sin,exp}=Math;
  // Each layer has onset, length, gain, start/end frequency and attack.
  // n uses resonant band-limited noise. t is a pitch sweep with a second mode.
  const sounds={
    thread:[["t",0,.134,.36,1532,634,.002],["n",0,.103,.24,4700,1650,.003],
      ["t",.017,.238,.16,1053,982,.001],["t",.029,.21,.083,2106,1990,.002]],
    pendulum:[["n",0,.143,.41,1200,440,.002],["t",0,.216,.61,243,69,.001],
      ["t",.012,.41,.19,530,520,.002],["t",.014,.46,.12,783,776,.002],["t",.02,.39,.11,1568,1568,.004]],
    awaken:[["t",0,.58,.25,1046,1046,.0015],["t",.052,.7,.18,1568,1568,.003],
      ["t",.126,.95,.17,2093,2093,.002],["t",.132,.72,.055,3142,3142,.002],["n",0,.042,.05,4400,7700,.004]],
    receipt:[["t",0,.19,.23,1174,1174,.0015],["t",.045,.23,.21,1760,1760,.001],
      ["t",.083,.37,.15,2348,2348,.002],["n",0,.05,.09,5800,2500,.003]],
    round:[["n",0,.04,.66,6230,1900,.0008],["t",0,.107,.78,290,68,.001],
      ["n",.015,.16,.54,1200,512,.002],["t",.007,.23,.11,1880,1650,.002]],
    abyss:[["n",0,.79,.69,1676,239,.016],["t",0,.63,.52,91,48,.012],
      ["t",.054,1.35,.26,514,291,.105],["t",.18,1.45,.23,255,90,.088],["n",.25,1.26,.43,731,1814,.038]],
    pulse:[["t",0,.101,.42,1340,305,.001],["n",0,.086,.36,5200,1300,.001],["t",.005,.22,.17,1760,1580,.002]],
    shell:[["n",0,.043,.78,6310,2130,.0006],["t",0,.16,.72,315,89,.0006],
      ["n",.011,.118,.54,1840,272,.0006],["t",.013,.18,.13,1920,1440,.001],["t",.034,.22,.092,964,732,.002]],
    drive:[["n",0,.064,.73,3650,449,.0006],["t",0,.186,.79,211,61,.0008],
      ["n",.009,.138,.55,1300,792,.003],["t",.019,.17,.22,96,48,.002],["t",.032,.13,.12,781,617,.004]],
    timber:[["t",0,.135,.82,272,118,.0006],["n",0,.089,.64,1650,315,.0004],
      ["n",.014,.047,.59,6100,3811,.0006],["n",.039,.121,.29,3970,1493,.001]],
    knock:[["t",0,.104,.69,202,76,.0006],["n",0,.098,.51,1050,334,.001],["n",0,.042,.43,5030,2830,.0008]],
    ice:[["t",0,.19,.72,236,63,.0007],["n",0,.083,.72,4510,1000,.0007],["n",.018,.24,.44,2100,7020,.005],
      ["t",.005,.27,.19,2144,2087,.001],["t",.034,.26,.15,3221,3133,.001],["t",.057,.24,.12,4147,4056,.001]],
    slice:[["n",0,.113,.79,6431,370,.003],["n",.009,.199,.48,1520,330,.001],["t",0,.15,.69,248,58,.002],
      ["t",.009,.145,.25,1740,531,.001],["t",.012,.29,.12,2902,2740,.005]],
    thud:[["t",0,.39,.84,168,36,.001],["n",0,.38,.86,948,122,.002],["n",0,.093,.68,6220,1450,.002],
      ["n",.053,.63,.63,366,67,.023],["t",.074,.25,.21,89,47,.004]],
    cast:[["n",0,.26,.56,380,1600,.027],["n",.034,.32,.36,3400,510,.017],["t",0,.18,.25,248,76,.01]],
    sweep:[["n",0,.32,.68,620,3200,.025],["t",.008,.185,.26,1032,325,.017],["n",.049,.42,.57,1900,358,.034]],
    vortex:[["n",0,1.91,.67,306,1240,.071],["n",.22,1.64,.69,1680,210,.115],["t",0,.81,.21,480,302,.053],
      ["t",.09,1.71,.11,697,411,.19],["n",.68,1.28,.45,412,1371,.15]],
    fall:[["n",0,.4,.79,380,1970,.101],["t",.026,.32,.33,783,217,.12],["n",.105,.28,.47,3510,620,.09]],
    break:[["t",0,.28,.76,291,44,.0008],["n",.004,.36,.89,5142,104,.001],["n",.01,.5,.74,530,173,.003],
      ["t",.012,.91,.38,606,536,.001],["t",.026,1.02,.24,883,818,.001],["t",.04,.7,.12,1530,1492,.001]],
    ward:[["t",0,.44,.31,393,586,.014],["t",.038,.61,.23,794,879,.008],["n",.01,.31,.43,3000,760,.01]],
    loot:[["t",0,.31,.23,932,966,.004],["t",.049,.32,.19,1396,1450,.003],["t",.104,.47,.12,2093,2093,.001]],
    // A bronze clapper impact with slowly decaying, inharmonic partials.
    belfry:[["n",0,.07,.087,3880,840,.001],["t",0,4.24,.32,169,168.8,.006],
      ["t",.002,4.72,.39,337.2,337.1,.004],["t",.005,3.4,.17,339.1,339,.005],
      ["t",.003,2.46,.18,408,408,.003],["t",.001,1.83,.17,503,502,.003],
      ["t",.002,2.7,.2,686.9,686.8,.003],["t",0,1.17,.105,923,922,.002],
      ["t",.001,.77,.077,1684,1683,.002],["t",0,.32,.068,2523,2519,.002]],
    chime:[["t",0,.117,.29,980,1320,.002],["t",.01,.216,.12,1960,2560,.002]]
  };
  function synth(name){
    const layers=sounds[name],samples=new Float32Array(Math.ceil(rate*max(...layers.map(l=>l[1]+l[2]))));
    let seed=7919;
    for(const [kind,start,len,amp,from,to,attack] of layers){
      let phase=0,low=0,band=0;
      const count=Math.floor(len*rate),first=Math.round(rate*start);
      for(let i=0;i<count;i++){
        const t=i/rate,u=i/count,f=from+(to-from)*(1-(1-u)**2);
        phase+=tau*f/rate;
        const envelope=min(1,t/attack)*(1-u)**2*exp(-.83*u);
        let x;
        if(kind==="t")x=.87*sin(phase)+.13*sin(phase*2.06);
        else{
          seed=Math.imul(seed,1664525)+1013904223>>>0;
          const step=2*sin(Math.PI*f/rate);
          low+=step*band;
          band+=step*(seed/2147483648-1-low-.77*band);
          x=band*min(4.5,1.06/Math.sqrt(step));
        }
        samples[first+i]+=amp*x*envelope;
      }
    }
    for(let i=0;i<samples.length;i++)samples[i]=Math.tanh(samples[i]*1.08);
    return samples;
  }
  function cue(e){
    const hero=e.hero??globalThis.Grande?.hero;
    if(e.kind==="belfry")return ["belfry",.74,1];
    if(e.kind==="refraction")return ["chime",.48,e.index===1?1.35:1.8];
    if(e.kind==="awaken")return ["awaken",.8,1];
    if(e.kind==="gain")return ["receipt",.63,1];
    if(hero==="haart"){
      if(e.kind==="pulse")return ["thread",.65,1,e.side];
      if(e.kind==="blade")return ["pendulum",.62,1,e.side];
      if(e.kind==="element-flight")return ["thread",.56,.71+(e.index||0)*.15];
      if(e.kind==="contact"&&e.i===1)return ["knock",.38,1.26];
      if(e.kind==="ward"&&e.sk)return ["chime",.64,.82];
      if(e.kind==="fan")return ["thread",.66,.92];
      if(e.kind==="blast"&&e.sk?.id==="H05")return ["break",.78,.96];
      if(e.kind==="blast"&&e.sk?.id==="H06")return e.index===e.sk.hits-1?["break",.74,.83]:["chime",.46,.87+e.index*.061];
    }
    if(hero){
      if(e.kind==="pulse")return e.weapon==="spear"?["cast",.38,1.5]:["round",.57,hero==="ric"?.94:1.13,e.side];
      if(e.kind==="release")return ["chime",.37,.76];
      if(hero==="ric"){
        if(e.kind==="vortex")return ["abyss",.74,e.i===6?1.14:.88];
        if(e.kind==="fan")return ["round",.65,1.24];
        if(e.kind==="contact"&&e.i===5)return ["round",.39,e.side>0?1.32:1.12];
        if(e.kind==="contact"&&e.i===1)return ["drive",.51,1.21];
        if(e.kind==="meteor")return ["fall",.71,.88];
        if(e.kind==="blast")return ["break",.92,.68];
      }else if(e.kind==="ward")return ["round",.72,.82];
    }
    if(e.kind==="contact"){
      if(e.melee){
        const key=e.kindHit==="tree"?"timber":e.kindHit==="crab"||e.kindHit==="bellcrab"?"shell":
          e.kindHit==="crystal"?"ice":"drive";
        const stress=e.shatter||e.superCrit?1.26:e.crit?1.13:1;
        return [key,(e.side<0?.65:.56)*stress,e.side<0?.88:1.03,e.side];
      }
      const key=e.i===1?"ice":e.i===2||e.i===5?"slice":e.i===0||e.i===6||e.i===7?"thud":"knock";
      return [key,e.dot?.11:e.i<0?.31:e.i===4?.24:.63,e.crit?1.12:.99,e.side];
    }
    if(e.kind==="element-flight"){
      if(e.sk?.id==="N06"||e.sk?.id==="N02")return ["round",.8,e.sk?.id==="N02"?1.15:.73];
      return [e.i===2?"sweep":"cast",.44,[.89,1.74,1.24][e.i]??1];
    }
    if(e.kind==="element-hit"&&e.i===0)return ["thud",.68,.88];
    if(e.kind==="meteor")return ["fall",e.small?.26:.57,e.small?1.35:1];
    return ({blade:["slice",.41,e.side>0?1.03:.87],spear:["sweep",.49,1.46],pulse:["pulse",.39,1],vortex:["vortex",.76,1],fan:["sweep",.65,.81],
      blast:["thud",e.small?.51:.78,e.small?1.47:.69],thorns:["ice",.59,.74],
      shatter:["ice",.67,1.31],release:["loot",.67,1],bead:["chime",.32,1],
      evade:["sweep",.29,1.06],break:["break",1,.84],ward:["ward",.65,1],
      wound:["knock",.86,.71],block:["ward",.57,.72]})[e.kind];
  }
  function create(button,{automatic=false,onChange,platform=CoastPlatform.browser}={}){
    const key="astral-coast-sfx";
    const bank=new Map(),seen=new WeakSet(),limiter=new Map();
    // Generate the same PCM off the interaction path. This does not open an
    // AudioContext, unlock sound, or play anything before a user gesture.
    const prepared=new Map();
    let started=false;
    async function precompute(){
      if(started||!platform.workers?.available)return;
      started=true;
      try{
        const program=()=>[
          'const {min,max,sin,exp}=Math,tau=Math.PI*2,{sounds,rate}=data;',
          synth,
          'for(const name of Object.keys(sounds)){const pcm=synth(name);send({name,pcm},[pcm.buffer]);}send(null);'
        ].join("\n");
        await platform.workers.run("battle-sound",{sounds,rate},program,data=>{
          if(!bank.has(data.name))prepared.set(data.name,data.pcm);
        });
      }catch{} // Direct synthesis remains available for local files.
    }
    let ctx,bus,enabled=false,level=.67;
    // Music and effects share one device clock but have independent output gains.
    function context(){
      return ctx??=platform.audio.context();
    }
    if(automatic){
      enabled=true;
      try {enabled=platform.store.getItem(key)!=="off";}catch{}
    }
    if(enabled)precompute();
    function describe(){
      button.setAttribute("aria-pressed",String(enabled));
      button.textContent=enabled?"音效 开":"音效 关";
    }
    describe();
    function toggle(on,save=false){
      try{
        if(on)precompute();
        if(on&&!bus){
          context();
          bus=ctx.createGain();
          const comp=ctx.createDynamicsCompressor();
          comp.threshold.value=-15;comp.ratio.value=4;comp.attack.value=.002;comp.release.value=.16;
          bus.connect(comp);comp.connect(ctx.destination);
        }
        if(on)ctx.resume().catch(()=>toggle(false));
        if(bus)bus.gain.setTargetAtTime(on?level:0,ctx.currentTime,.008);
        enabled=on;
        if(save)try{platform.store.setItem(key,on?"on":"off");}catch{}
        describe();
        onChange?.(enabled);
      }catch{
        enabled=false;button.textContent="音效不可用";button.disabled=true;
      }
    }
    button.onclick=()=>toggle(!enabled,automatic);
    if(automatic){
      // A user gesture can resume Web Audio. Do not queue old effects before it.
      function unlock(e){
        if(enabled&&(!bus||ctx.state!=="running")&&(!e||!button.contains(e.target)))toggle(true);
      }
      platform.onGesture(unlock);
    }
    function listen(events,player,speed=1){
      for(const event of events){
        const age=event.t-(event.delay||0);
        if(age<0||seen.has(event))continue;
        seen.add(event);
        // Music may have opened the shared context before the effects bus exists.
        if(!enabled||!bus||ctx.state!=="running"||speed===0||platform.hidden()||age>.18)continue;
        const spec=cue(event);
        if(!spec)continue;
        const [name,gain,pitch,side]=spec,now=ctx.currentTime;
        if(limiter.has(name)&&now-limiter.get(name)<.036)continue;
        limiter.set(name,now);
        if(!bank.has(name)){
          const pcm=prepared.get(name)||synth(name),buffer=ctx.createBuffer(1,pcm.length,rate);
          prepared.delete(name);
          buffer.getChannelData(0).set(pcm);bank.set(name,buffer);
        }
        const source=ctx.createBufferSource(),amp=ctx.createGain(),pan=ctx.createStereoPanner();
        source.buffer=bank.get(name);
        const playbackRate=pitch*max(.65,speed)*(side===-1?.963:1);
        source.playbackRate.value=Number.isFinite(playbackRate)?playbackRate:1;
        amp.gain.value=gain;pan.pan.value=max(-.57,min(.57,(event.x-player.x)/19));
        source.connect(amp);amp.connect(pan);pan.connect(bus);source.start();
      }
    }
    function setVolume(value){
      level=value*.8375;
      if(enabled&&bus)bus.gain.setTargetAtTime(level,ctx.currentTime,.012);
    }
    return {listen,toggle,context,setVolume,awaken(){listen([{kind:"awaken",x:0,t:0}],{x:0});},get enabled(){return enabled;}};
  }
  return {create,cue,synth,rate};
})();
