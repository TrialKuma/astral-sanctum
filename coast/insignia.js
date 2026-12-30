"use strict";

// All affinity badges and orb sockets sample the same artwork. Only field
// badges carry an independent targeting arrow above the face.
window.GrandeInsignia=(()=>{
  const emblems={
    fire:"火",ice:"冰",wind:"风",earth:"土",dark:"暗",light:"光",prism:"虹",none:"无属性"
  };
  const elementName=key=>Object.hasOwn(emblems,key)?emblems[key]:emblems.none;
  const arrow='<svg class="affinity-arrow" viewBox="0 0 18 17" aria-hidden="true"><path d="M9 1 17 9H13V16H5V9H1Z" stroke="#0b1520" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  function crest(element,aimable=false){
    if(!Object.hasOwn(emblems,element))element="none";
    return `<span role="img" aria-label="${elementName(element)}" class="sigil" data-element="${element}">${aimable?arrow:""}</span>`;
  }

  // Cards keep stable IDs even where different heroes share the same animation slot.
  // Keep the regional sheets separate so the original maps never prefetch them.
  const cells=["N01","N02","N03","N04","N05","N06","N07","R01","R02","R03","R04","R05","R06"];
  const haart=["H01","H02","H03","H04","H05","H06"];
  function portrait(i){
    const id=Rift.skills[i]?.id??i;
    const regional=haart.includes(id),sheet=regional?haart:cells;
    const cell=Math.max(0,sheet.indexOf(id)),cols=regional?3:4,step=100/(cols-1);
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
  const materials=["fire","ice","wind","earth","dark","light","scroll","alloy"];
  function material(id){
    return materials.includes(id)?`<span class="material-icon" data-material="${id}" aria-hidden="true"></span>`:"";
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
      const key=Object.keys(emblems).find(k=>emblems[k]+"属性"===word);
      const color=Rift.colors[key]||(key==="light"?"#fff4b2":null);
      return color?`<strong class="skill-element" style="color:${color}">${word}</strong>`:word;
    }).replace("震荡",()=>term("shock")).replace("附魔",()=>term("enchant"));
    return body+notes.join("");
  }
  return {crest,elementName,portrait,weapon,attribute,material,skillStats,skillDescription};
})();
