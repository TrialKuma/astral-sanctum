"use strict";

// The inventory owns consumption order. Sorting for the HUD never changes
// the bag or its prism provenance. Always use the current hero's recipes.
function createCoastOrbs({session,state,trial,flags,incapacitated,canDrive,fx,save}){
  const p=state.player;
  function counts() {
    const c=Object.fromEntries(session.rift.palette.map(e=>[e,0]));
    for(const e of state.orbs)c[e]=(c[e]||0)+1;
    return c;
  }

  // Inventory and saves stay oldest-first. The HUD sorts only the indices.
  function orbSlots(){
    const slots=[];
    for(const color of session.campaign?[...session.rift.palette,"prism"]:session.rift.palette)state.orbs.forEach((e,i)=>{if(e===color)slots.push(i);});
    return slots;
  }
  function removeOrb(i){
    if(i<0||i>=state.orbs.length)return;
    const [removed]=state.orbs.splice(i,1);
    if(removed==="prism")state.prismSources.shift();
    // Keep pickups in flight attached to their own bead after a cast.
    for(const e of state.effects)if(e.kind==="bead"&&e.slot>=i)e.slot=e.slot===i?-1:e.slot-1;
    return removed;
  }

  function missingOrbs(i, stock = counts()) {
    if (trial && flags.freeCast) return [];
    const remaining = { ...stock };
    return session.rift.skills[i].cost.filter(e=>{
      if(remaining[e]>0){remaining[e]--;return false;}
      if(remaining.prism>0){remaining.prism--;return false;}
      return true;
    });
  }

  function canCast(i) {
    if(incapacitated())return false;
    return p.stunUntil<=state.time&&p.silenceUntil<=state.time&&!state.travel&&state.deck.includes(i)&&!!state.unlockedSkills[i]&&!!session.rift.skills[i]&&!missingOrbs(i).length;
  }

  function drive(e){
    const n=counts()[e];
    if(!n||!canDrive(e)||state.aim)return false;
    for(let i=state.orbs.length-1;i>=0;i--)if(state.orbs[i]===e)removeOrb(i);
    state.suppressed[e]=session.rules.formula.suppressTime;
    p.barrierTime=session.rules.formula.wardBase+session.rules.formula.wardExtra*n;
    p.gesture={name:"Ward",at:state.time};
    fx("ward",p.x,p.z,{color:session.rift.colors[e],life:.52,n});
    save();return true;
  }
  function enqueue(element,source){
    if(state.orbs.length>=state.orbCapacity)return;
    state.orbs.push(element);
    if(element==="prism")state.prismSources.push(source);
    state.orbSerial++;
    return element;
  }
  function activeDeck(){
    return state.deck.filter(i=>state.unlockedSkills[i]&&session.rift.skills[i]);
  }
  function isDeadlocked(){
    if(!session.campaign||state.orbs.length<state.orbCapacity)return false;
    const equipped=activeDeck();
    return equipped.length>0&&equipped.every(i=>missingOrbs(i).length>0);
  }
  function replaceDeadlockedOrb(element,source){
    if(!isDeadlocked())return;
    const equipped=activeDeck(),stock=counts();
    const helped=equipped.filter(i=>element==="prism"||missingOrbs(i,stock).includes(element));
    if(!helped.length)return;
    helped.sort((a,b)=>missingOrbs(a,stock).length-missingOrbs(b,stock).length);
    const needCount={};
    for(const c of session.rift.skills[helped[0]].cost)needCount[c]=(needCount[c]||0)+1;
    const deckColors=new Set(equipped.flatMap(i=>session.rift.skills[i].cost));
    let victim=state.orbs.findIndex(c=>c!=="prism"&&!deckColors.has(c));
    if(victim<0)victim=state.orbs.findIndex(c=>c!=="prism"&&!needCount[c]);
    if(victim<0){
      const tally={...stock};
      victim=state.orbs.findIndex(c=>c!=="prism"&&tally[c]>(needCount[c]||0));
    }
    if(victim<0)return;
    removeOrb(victim);
    return enqueue(element,source);
  }
  function obtainOrb(element,source){
    if(state.orbs.length<state.orbCapacity)return enqueue(element,source);
    return replaceDeadlockedOrb(element,source);
  }
  function pool(){
    return session.rift.palette.filter(e=>session.rift.order.some(i=>state.unlockedSkills[i]&&session.rift.skills[i].cost.includes(e)));
  }
  function orbOdds(){
    const colors=pool();
    const weights=colors.map(color=>{
      const suppression=flags.legacyDrive&&state.suppressed[color]>0?session.rules.formula.suppressWeight/100:1;
      return suppression*(session.career?.drawWeight(color)??1);
    });
    const total=weights.reduce((sum,w)=>sum+w,0);
    return colors.map((color,i)=>({color,chance:total?weights[i]/total:0}));
  }
  function draw(){
    if(state.orbs.length>=state.orbCapacity&&!isDeadlocked())return;
    const odds=orbOdds();
    let roll=session.random();
    for(const {color,chance} of odds){
      if(roll<chance)return obtainOrb(color);
      roll-=chance;
    }
  }
  function gainOrb(chance){
    if((state.orbs.length>=state.orbCapacity&&!isDeadlocked())||!chance||session.random()>=chance)return;
    if(session.campaign)return draw();
    const weights=session.rift.palette.map(e=>state.suppressed[e]>0?session.rules.formula.suppressWeight/100:1);
    if(!weights.some(Boolean))return;
    let r=session.random()*weights.reduce((a,b)=>a+b,0),i=0;
    while(i<2&&r>=weights[i])r-=weights[i++];
    return enqueue(session.rift.palette[i]);
  }
  return {counts,orbSlots,removeOrb,missingOrbs,canCast,drive,enqueue,obtainOrb,pool,orbOdds,draw,gainOrb};
}
