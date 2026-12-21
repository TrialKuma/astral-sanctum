"use strict";

// Device preferences are independent of hero, map, GM and resettable saves.
function makeCoastSettings({detail,view,music,sound,clearInput,pause,orient,reload,platform=CoastPlatform.browser}){
  const by=id=>document.getElementById(id);
  const panel=by("settings-view"),shake=by("screen-shake");
  const levels=panel.querySelectorAll("[data-detail]");
  let selection=detail,resume;
  function read(key){
    try{return platform.store.getItem("astral-coast-"+key);}catch{return null;}
  }
  function save(key,value){
    try{platform.store.setItem("astral-coast-"+key,value);}catch{}
  }
  function audio(id,mixer){
    const range=by(id+"-volume"),toggle=by(id+"-audio");
    const previous=Number(read(range.id));
    if(previous>0&&previous<=100)range.value=previous;
    function change(){
      const value=range.valueAsNumber;
      range.style.setProperty("--fill",value+"%");
      range.setAttribute("aria-valuetext",value+"%");
      mixer.setVolume(value/100);
      if(value)save(range.id,value);
    }
    // Muting keeps the slider's level. Sliding out of silence re-enables the bus.
    range.oninput=()=>{
      change();
      if((range.valueAsNumber>0)!==(toggle.getAttribute("aria-pressed")==="true"))toggle.click();
    };
    toggle.addEventListener("click",()=>{
      if(!range.valueAsNumber&&toggle.getAttribute("aria-pressed")==="true"){
        range.value=range.defaultValue;
        change();
      }
    });
    change();
  }
  audio("music",music);audio("combat",sound);

  function setShake(on){
    shake.setAttribute("aria-pressed",String(on));
    view.setShake(on);
  }
  setShake(read("shake")!=="off");
  shake.onclick=()=>{
    const on=shake.getAttribute("aria-pressed")!=="true";
    setShake(on);save("shake",on?"on":"off");
  };
  by("portrait").onclick=()=>orient(false);
  by("orientation").onclick=()=>orient(true);
  function choose(level){
    selection=level;
    for(const button of levels)button.setAttribute("aria-pressed",String(button.dataset.detail===level));
    by("apply-detail").hidden=selection===detail;
  }
  for(const button of levels)button.onclick=()=>choose(button.dataset.detail);
  by("apply-quality").onclick=()=>{if(selection!==detail)reload(selection);};
  by("open-settings").onclick=()=>{
    if(panel.open)return;
    if(pause)resume??=pause();else clearInput();
    choose(detail);
    panel.showModal();
    panel.querySelector(".settings-body").scrollTop=0;
  };
  panel.addEventListener("close",()=>{
    if(panel.open)return;
    resume?.();resume=null;
  });
  by("settings-close").onclick=()=>panel.close();
  panel.addEventListener("click",e=>{
    if(e.target!==panel)return;
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
  });
  return panel;
}
