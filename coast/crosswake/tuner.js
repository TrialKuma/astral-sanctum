"use strict";

// A/B tuning belongs to this tab. Neither a campaign save nor the GM table
// service participates. Each role remembers only its own applied values.
globalThis.CrosswakeTuner=(()=>{
  function create(onApply){
    const $=id=>document.getElementById(id),form=$("tuner"),title=$("menu").querySelector("h2");
    const active=new Map();
    let game,fields;
    const get=hero=>active.get(hero);
    function panel(editing){
      const id=game.state.hero;
      form.hidden=!editing;$("options").hidden=editing;
      title.textContent=editing?Crosswake.names[id]+" · 技能微调":"潮汐演武场";
      $("adjust").textContent=active.has(id)?"微调中 · 修改":"技能微调";
      $("menu").scrollTop=0;
    }
    function buildField(spec){
      const {key,min,max,step,label,slot}=spec;
      const box=document.createElement("div");
      const id="stat-"+slot+"-"+key;
      box.innerHTML='<label for="'+id+'">'+label+'</label><div><button type="button">−</button>'+
        '<input id="'+id+'" type="number" required><button type="button">+</button></div>';
      const input=box.querySelector("input"),buttons=box.querySelectorAll("button");
      const decimal=step<1,card=game.cards[slot];
      Object.assign(input,{min,max,step:decimal?.01:1,inputMode:decimal?"decimal":"numeric",value:card[key]});
      input.setAttribute("aria-label",card.name+" "+label);
      function mark(){box.classList.toggle("changed",input.valueAsNumber!==spec.initial);}
      input.oninput=mark;mark();
      input.onfocus=()=>input.select();
      for(const [i,b] of buttons.entries()){
        b.setAttribute("aria-label",(i?"增加":"减少")+card.name+label);
        b.onclick=()=>{
          const current=Number.isFinite(input.valueAsNumber)?input.valueAsNumber:spec.initial;
          input.value=Number(Math.max(min,Math.min(max,current+(i?step:-step))).toFixed(decimal?2:0));
          mark();
        };
      }
      fields.push({spec,input,mark});
      return box;
    }
    function edit(){
      fields=[];
      const groups=Crosswake.settings(game.state.hero).map((specs,i)=>{
        const group=document.createElement("section"),c=game.cards[i];
        group.innerHTML='<h3><i>'+CrosswakeView.cardArt(c)+'</i>'+c.name+'</h3>';
        group.append(...specs.map(buildField));
        return group;
      });
      $("values").replaceChildren(...groups);
      panel(true);
    }
    $("adjust").onclick=edit;
    $("back").onclick=()=>panel(false);
    $("defaults").onclick=()=>{
      for(const {spec,input,mark} of fields){input.value=spec.initial;mark();}
    };
    form.onsubmit=e=>{
      e.preventDefault();
      const hero=game.state.hero,edits=game.cards.map(()=>({}));
      let changed=false;
      for(const {spec,input} of fields){
        const value=input.valueAsNumber;
        if(value===spec.initial)continue;
        edits[spec.slot][spec.key]=value;
        changed=true;
      }
      if(changed)active.set(hero,edits);else active.delete(hero);
      onApply();
    };
    return {get,show(match){game=match;panel(false);}};
  }
  return {create};
})();
