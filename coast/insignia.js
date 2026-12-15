"use strict";

// Enamel crests stay legible at 16px. Keep the directional cue outside the disc.
window.GrandeInsignia=(()=>{
  const emblems={
    fire:["火","#ff8b4f","#98252a",'<path fill="#ff7835" d="M12 1C15 8 6 9 9 14L5 10C1 19 10 24 16 22S24 13 18 7L17 12Q17 5 12 1Z"/><path fill="#fff1a8" d="M12 22C7 19 13 15 13 10Q21 20 12 22Z"/>'],
    ice:["冰","#86e5ff","#145594",'<g stroke="#c3f5ff" fill="none" stroke-linejoin="round" stroke-width="2.1">'+[0,60,120].map(a=>`<path transform="rotate(${a} 12 12)" d="M12 2V22M8.7 4L12 7l3.3-3M8.7 20L12 17l3.3 3"/>`).join("")+'</g><path fill="white" d="m12 7 4 5-4 5-4-5z"/>'],
    wind:["风","#7cf3bd","#116556",'<path fill="none" stroke="#b0ffdc" stroke-width="2.6" stroke-linecap="round" d="M4 9h9a2.65 2.65 0 1 0-2.5-3.7M3 13h15a2.5 2.5 0 1 0-.5-5M6 17h7a2.1 2.1 0 1 1-2 2.5"/>'],
    earth:["土","#ffc264","#9c5723",'<path fill="#ffda7a" d="M1 18 12 2l5 8-2.7 3L12 9l-5.5 9zm8 0 3-4 2 2 4-5 5 7z"/><path fill="#fff4bb" d="M6 19h12l-2 2H8zM8 8l4-6 4 6-4-2z"/>'],
    dark:["暗","#cd97ff","#582594",'<path fill="#dfbdff" d="M12 2A10 10 0 1 0 22 14C16 20 4 12 12 2Z"/><path fill="#fff1ff" d="M16 2l1.6 4.7L22 8l-4.4 1.5L16 14l-1.5-4.5L11 8l3.5-1.3z"/>'],
    none:["无属性","#c9d4e1","#465061",'<circle cx="12" cy="12" r="7" fill="none" stroke="#bbc3cd" stroke-width="1.5"/><path fill="#fffdf3" d="m12 1 2.7 8.3L23 12l-8.3 2.7L12 23l-2.7-8.3L1 12l8.3-2.7Z"/>']
  };
  function crest(element){
    if(!Object.hasOwn(emblems,element))element="none";
    const [name,edge,glaze,path]=emblems[element];
    return `<span role="img" aria-label="${name}" class="sigil" data-element="${element}" style="--edge:${edge};--glaze:${glaze}">
      <svg viewBox="0 0 24 24" aria-hidden="true">${path}</svg>
      <svg class="affinity-arrow" viewBox="0 0 18 17" aria-hidden="true"><path d="M9 1 17 9H13V16H5V9H1Z" stroke="#0b1520" stroke-width="1.6" stroke-linejoin="round"/></svg></span>`;
  }

  // A single offline atlas shared by combat, deck, editor and rehearsal.
  // Card ids stay stable when the two heroes use the same simulation slot.
  const cells=["N01","N02","N03","N04","N05","N06","N07","R01","R02","R03","R04","R05","R06"];
  function portrait(i){
    const id=Rift.skills[i]?.id??i;
    const cell=Math.max(0,cells.indexOf(id));
    return `<span class="tide-art" data-miniature="${cells[cell]}" style="--sx:${cell%4*100/3}%;--sy:${Math.floor(cell/4)*100/3}%" aria-hidden="true"></span>`;
  }

  // The six miniatures are rendered from the meshes on the character rig.
  function weapon(id){
    const hero=window.Grande?.hero==="ric"?"ric":"knibbs";
    const col=Math.max(0,["blade","spear","wand"].indexOf(id));
    return `<span class="weapon-icon" data-weapon-art="${hero}-${id}" aria-hidden="true" style="background-position:${col*50}% ${hero==="ric"?100:0}%"></span>`;
  }
  return {crest,portrait,weapon};
})();
