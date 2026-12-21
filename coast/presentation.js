"use strict";

// One set of sockets per scene, including all its playable heroes. A projectile
// or a fading slash can outlive the pose that emitted it. Weak keys let it keep
// its release samples until its own last frame without maintaining a second clock.
function makeCombatPresentation(){
  const sessions=new WeakMap();
  let samples,frame;
  const sockets={begin,effect,project,hasOrigin,aim:null,gesture:null,swing:null,
    get barrierBlade(){return frame.player.barrierBlade;},
    set barrierBlade(value){frame.player.barrierBlade=value;}
  };

  function sample(source){
    if(!source)return null;
    let row=samples.get(source);
    if(!row){row={};samples.set(source,row);}
    return row;
  }
  function effect(e){
    if(!e)return null;
    const cue=sample(e);
    if(e.volley)cue.origins=sample(e.volley).origins??=[];
    if(e.swing)cue.trail=sample(e.swing).trail??=[];
    return cue;
  }
  function hasOrigin(e){return !!samples?.get(e)?.origin;}

  function begin(s){
    const p=s.player;
    // A trial can temporarily replace a paused campaign. Resume the old
    // samples on return, but discard them when rewinding the same timeline.
    let run=sessions.get(s);
    if(!run||run.owner!==p||s.time<run.time){
      run={owner:p,samples:new WeakMap(),frame:{player:{barrierBlade:null},effects:[]}};
      sessions.set(s,run);
    }
    run.time=s.time;
    samples=run.samples;frame=run.frame;
    sockets.aim=sample(s.aim);
    const g=p.gesture,a=p.swing;
    sockets.gesture=sample(g);
    if(g)sockets.gesture.cue=effect(g.cue);
    sockets.swing=sample(a);
    if(a){
      sockets.swing.trail??=[];
      sockets.swing.gather=effect(a.gather);
      sockets.swing.pulse=effect(a.pulse);
    }
    return sockets;
  }

  // Only cues carrying sampled data need a view record. Refresh their live
  // timing/targets in place. Monsters, shots, drops and ordinary effects stay
  // read-only references, including the identities used by the enemy pose cache.
  function project(s){
    const p=s.player,hero=frame.player,g=p.gesture;
    frame.time=s.time;frame.mobs=s.mobs;frame.shots=s.shots;frame.drops=s.drops;
    frame.aim=s.aim?Object.assign(sockets.aim,s.aim):null;
    hero.x=p.x;hero.z=p.z;hero.dirX=p.dirX;hero.dirZ=p.dirZ;
    hero.barrierTime=p.barrierTime;
    hero.gesture=sockets.gesture;
    if(g){
      hero.gesture.at=g.at;hero.gesture.spell=g.spell;hero.gesture.yaw=g.yaw;
      if(g.cue)Object.assign(hero.gesture.cue,g.cue);
    }
    const events=s.effects;
    frame.effects.length=events.length;
    for(let i=0;i<events.length;i++){
      const e=events[i],cue=e.volley||e.swing?effect(e):samples.get(e);
      frame.effects[i]=!cue?e:e===g?.cue?cue:Object.assign(cue,e);
    }
    return frame;
  }
  return sockets;
}

// The workshop and standalone rig previews have no scene VFX pass. Their
// private samples use the same animation path as a scene with a shared set.
function combatRunner(actor,animate,palm){
  const sockets=makeCombatPresentation();
  function update(s,elevation=0,output=sockets.begin(s)){
    animate(s,elevation,output);
    return output;
  }
  return {actor,update,palm,sockets};
}
