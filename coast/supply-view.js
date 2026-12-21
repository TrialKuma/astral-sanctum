"use strict";

function createSupplyView(T,scene,ground,light,definitions){
  const {chests,visible,lidTime}=definitions;
  const slots=new Map();
  let build,star;
  function sparkle(){
    if(!star){
      const image=document.createElement("canvas");
      image.width=image.height=64;
      const g=image.getContext("2d"),halo=g.createRadialGradient(32,32,0,32,32,32);
      halo.addColorStop(0,"#fffbd1");halo.addColorStop(.32,"#ffb22a88");halo.addColorStop(1,"#ffc33a00");
      g.fillStyle=halo;g.fillRect(0,0,64,64);
      g.fillStyle="#fffbd1";g.beginPath();g.moveTo(32,0);
      for(const [x,y,u,v] of [[35,29,60,32],[35,35,32,64],[29,35,4,32],[29,29,32,0]])g.quadraticCurveTo(x,y,u,v);
      g.fill();
      const map=new T.CanvasTexture(image);map.colorSpace=T.SRGBColorSpace;
      star=new T.SpriteMaterial({map,depthWrite:false,toneMapped:false});
    }
    return new T.Sprite(star);
  }
  function place(a){
    build??=globalThis.createSupplyArt(T,light);
    const model=build(a.kind),{root}=model,glint=sparkle(),{x,z}=a;
    root.name=a.name;
    root.position.set(x,a.y??ground(x,z),z);
    if(a.y==null){
      const slope=v=>T.MathUtils.clamp(v,-.24,.24);
      const dx=slope(ground(x+.5,z)-ground(x-.5,z)),dz=slope(ground(x,z+.5)-ground(x,z-.5));
      root.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-dx,1,-dz).normalize());
    }
    root.rotateY(a.q*Math.PI/2);
    root.add(glint);scene.add(root);
    const slot={...model,glint};
    slots.set(a,slot);
    return slot;
  }
  function update(game,zone,inView){
    const s=game.state;
    for(const a of chests){
      let slot=slots.get(a);
      if(!game.supplies||a.home!==zone||!inView(a.x,a.z)||!visible(s,a)){
        if(slot)slot.root.visible=false;
        continue;
      }
      slot??=place(a);
      slot.root.visible=true;
      const taken=!!s.worldEvents[a.id];
      if(slot.owner!==s||taken!==slot.taken){
        slot.since=slot.owner===s&&taken?s.time:-Infinity;
        slot.owner=s;slot.taken=taken;
      }
      const open=taken?Math.min(1,(s.time-slot.since)/lidTime):0;
      if(slot.open!==open){slot.setOpen(open);slot.open=open;}
      const glint=slot.glint;
      glint.visible=!taken;
      if(!taken){
        const shimmer=Math.sin(3.3*s.time+a.x);
        glint.position.y=1.17+.055*shimmer;
        glint.scale.setScalar((a.kind==="seal"&&!game.supplies.unlocked()?.48:.86)+.14*shimmer);
      }
    }
  }
  update.opening=(game,zone,seen)=>{
    if(!game.supplies||!chests.some(a=>a.home===zone&&visible(game.state,a)&&seen(a.x,a.z,2)))return;
    build??=globalThis.createSupplyArt(T,light);
    return build.ready;
  };
  // All three kinds use the same wood and sparkle materials.
  update.first=()=>slots.values().next().value?.root;
  return update;
}
