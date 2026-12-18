"use strict";

// Enamel crests stay legible at 16px. Keep the directional cue outside the disc.
window.GrandeInsignia=(()=>{
  const emblems={
    light:["光","#fff4b2","#906229",'<path fill="#fff8c2" d="M12 0l2.2 6.5L20 4l-2.5 5.8L24 12l-6.5 2.2L20 20l-5.8-2.5L12 24l-2.2-6.5L4 20l2.5-5.8L0 12l6.5-2.2L4 4l5.8 2.5Z"/><circle cx="12" cy="12" r="4.2" fill="#ffc34c" stroke="#fff" stroke-width="1.3"/>'],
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

  // Cards keep stable IDs even where different heroes share the same animation slot.
  // Keep the regional sheets separate so the original maps never prefetch them.
  const cells=["N01","N02","N03","N04","N05","N06","N07","R01","R02","R03","R04","R05","R06"];
  const haart=["H01","H02","H03","H04"];
  function portrait(i){
    const id=Rift.skills[i]?.id??i;
    const regional=haart.includes(id),sheet=regional?haart:cells;
    const cell=Math.max(0,sheet.indexOf(id)),cols=regional?2:4,step=100/(cols-1);
    return `<span class="tide-art" data-miniature="${sheet[cell]}" style="--sx:${cell%cols*step}%;--sy:${Math.floor(cell/cols)*step}%" aria-hidden="true"></span>`;
  }

  function weapon(id){
    const hero=window.Grande?.hero;
    if(hero==="haart"){
      const slot=id==="blade"?"blade":"wand";
      return `<span class="weapon-icon" data-weapon-art="haart-${slot}" aria-hidden="true"></span>`;
    }
    const col=Math.max(0,["blade","spear","wand"].indexOf(id));
    return `<span class="weapon-icon" data-weapon-art="${hero==="ric"?"ric":"knibbs"}-${id}" aria-hidden="true" style="background-position:${col*50}% ${hero==="ric"?100:0}%"></span>`;
  }
  // Same 6 × 4 sprite sheet for character, cards, forge and world rewards.
  const attributes=["hp","attack","poise","magic","regen","crit",
    "critDamage","superCrit","superDamage","breakDamage","weakDamage","orb",
    "dodge","defense","block","reduction","resist","speed",
    "range","interval","haste","recovery","focus","resource"];
  const names={
    血量:"hp",生命:"hp",总基础伤害:"attack",总击溃力:"poise",攻击力:"attack",攻击系数:"attack",击溃力:"poise",击溃系数:"poise",震荡系数:"poise",
    魔力:"magic",魔力加成:"magic",生命回复:"regen",暴击:"crit",暴击率:"crit",暴击伤害:"critDamage",
    超暴击率:"superCrit",超暴击伤害:"superDamage",击溃伤害:"breakDamage",弱点伤害:"weakDamage",
    击溃力强化:"focus",普攻产珠率:"orb",耗珠:"orb",闪避率:"dodge",防御:"defense",格挡率:"block",
    格挡减免:"reduction",全抗性:"resist",移动速度:"speed",攻速:"haste",迅捷:"haste",
    射程:"range",攻击间隔:"interval",施法后摇:"recovery",翻滚冷却:"recovery"
  };
  function attribute(key){
    const index=attributes.indexOf(names[key]||key);
    if(index<0)return "";
    const x=(index%6)*20,y=Math.floor(index/6)*100/3;
    return `<span class="stat-icon" data-stat="${attributes[index]}" aria-hidden="true" style="background-position:${x}% ${y}%"></span>`;
  }
  // Shock is a percentage on the skill itself. Ordinary cards show points
  // across the whole cast. Only round the final numbers presented to players.
  function skillStats(card,shock=card.shock){
    return [
      {label:"总基础伤害",value:Math.round(card.totalDamage)},
      shock?{label:"震荡系数",value:Math.round(card.breakPower)+"%"}:
        {label:"总击溃力",value:Math.round(card.totalBreakPower)}
    ];
  }
  const terms={
    shock:["震荡","按自身击溃力的一定比例，直接削减目标韧性。"],
    enchant:["附魔","附魔期间，普攻造成对应属性的伤害。"]
  };
  function skillDescription(skill,text,scope){
    const notes=[];
    function term(key){
      const [word,meaning]=terms[key],id=scope+"-"+key;
      notes.push(`<span id="${id}" class="skill-note" role="tooltip" popover="auto">${meaning}</span>`);
      return `<button type="button" class="skill-term" data-term="${key}" popovertarget="${id}" aria-describedby="${id}">${word}</button>`;
    }
    // CSV descriptions are plain text. Only the game supplies markup and colours.
    let plain=String(text??"").replace(/^【震荡】/,"")
      .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    if(!skill.shock)plain=plain.replace("伤害和震荡","伤害");
    else if(!plain.includes("震荡"))plain=plain.replace("伤害","伤害和震荡");
    const body=plain.replace(/[火冰风土光暗]属性/g,word=>{
      const key=Object.keys(Rift.elements).find(k=>Rift.elements[k]+"属性"===word);
      const color=Rift.colors[key]||emblems[key]?.[1];
      return color?`<strong class="skill-element" style="color:${color}">${word}</strong>`:word;
    }).replace("震荡",()=>term("shock")).replace("附魔",()=>term("enchant"));
    return body+notes.join("");
  }
  return {crest,portrait,weapon,attribute,skillStats,skillDescription};
})();
