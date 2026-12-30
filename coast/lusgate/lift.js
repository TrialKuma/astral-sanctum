"use strict";
// Coordinate-independent vertical ride. Floor elevations indicate the top of
// the moving deck. Door state is tied to a specific stop, never to proximity.
function createCounterweightLift(levels,options={}) {
  const {maxSpeed=6.4,ramp=1.45,doorTime=.72,initial=0}=options;
  if(!Array.isArray(levels)||levels.length<2||!Number.isInteger(initial)||initial<0||initial>=levels.length||
     [...levels].some((v,i)=>!Number.isFinite(v)||(i&&v<=levels[i-1]))||
     ![maxSpeed,ramp,doorTime].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid lift dimensions');
  const stops=Object.freeze([...levels]),last=stops.length-1;
  let station=initial,from=initial,dest=initial,phase='docked',clock=0,gate=1;
  let y=stops[initial],speed=0,seconds=0,a=0,velocity=0;
  const clamp=t=>Math.max(0,Math.min(1,t));
  const smooth=t=>t*t*(3-2*t);
  const runTime=d=>Math.min(ramp, Math.sqrt(d*ramp/maxSpeed));
  function depart(index) {
    if(phase!=='docked'||!Number.isInteger(index)||index<0||index>last||index===station)return false;
    from=station;dest=index;phase='closing';clock=0;
    const d=Math.abs(stops[index]-stops[from]);
    a=runTime(d);seconds=Math.max(a*2,d/maxSpeed+a);
    velocity=(stops[index]-stops[from])/(seconds-a);
    return true;
  }
  // Integral of a raised cosine speed ramp. Endpoints and acceleration are
  // continuous. Evaluate from elapsed time so a lost frame cannot overshoot.
  function sample(t){
    const q=Math.max(0,Math.min(seconds,t)),delta=Math.min(q,seconds-q);
    if(delta>=a)return [stops[from]+(q-.5*a)*velocity,velocity];
    const u=Math.PI*delta/a;
    const s=.5*velocity*(delta-a*Math.sin(u)/Math.PI);
    return [q<=a?stops[from]+s:stops[dest]-s,.5*velocity*(1-Math.cos(u))];
  }
  function advance(dt){
    if(!Number.isFinite(dt)||dt<0)throw Error('Invalid elapsed time');
    const old=y;
    while(dt>0&&phase!=='docked'){
      const duration=phase==='moving'?seconds:doorTime;
      const take=Math.min(dt,Math.max(0,duration-clock));
      clock+=take;dt-=take;
      if(phase==='moving')[y,speed]=sample(clock);
      else gate=phase==='closing'?1-smooth(clamp(clock/duration)):smooth(clamp(clock/duration));
      if(clock>=duration-1e-10){
        clock=0;
        if(phase==='closing'){gate=0;station=-1;phase='moving'}
        else if(phase==='moving'){y=stops[dest];speed=0;station=dest;phase='opening'}
        else{gate=1;phase='docked'}
      }else break;
    }
    return y-old;
  }
  return {depart,advance,stops,get station(){return station},get destination(){return dest},
    get y(){return y},get velocity(){return speed},get phase(){return phase},
    get open(){return phase==='docked'},gateAt:i=>i===station?gate:0,
    get counterweight(){return stops[0]+stops[last]-y},
    get duration(){return seconds+2*doorTime}};
}
if(typeof module==='object')module.exports=createCounterweightLift;