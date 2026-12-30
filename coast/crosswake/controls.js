"use strict";

(async()=>{
  const $=id=>document.getElementById(id),wait=$("wait"),canvas=$("scene");
  const {signature,tip,result,player}=CrosswakeLessons;
  const params=new URLSearchParams(location.search);
  const names=Crosswake.names,heroes=Object.keys(names);
  const hero=heroes.includes(params.get("hero"))?params.get("hero"):"knibbs";
  const stages=Crosswake.drills;
  const initial=Number(params.get("stage"));
  let fixed=params.has("stage")&&Number.isInteger(initial)&&!!stages[initial];
  const start=fixed?initial:signature[hero];
  const skillButtons=Array.from(document.querySelectorAll("#hands [data-skill]"));
  const pilots=[...$("pilots").children];
  const stock=Array.from({length:10},()=>document.createElement("i"));
  $("stock").replaceChildren(...stock);
  const menu=$("menu"),hint=$("line").firstElementChild,watch=$("watch");
  const audio=BattleSound.create($("audio"),{automatic:true});
  audio.setVolume(.62);
  let game,view,takeover,loading=true,error=false,visible=true,hold=false;
  let count=0,last,watchDelay=0,aim=null,joystick=null,lastKey="",lastLine="";
  const keys=new Set();
  const tuner=CrosswakeTuner.create(()=>open(game.state.hero,game.state.stage));

  function fail(reason) {
    if(error)return;
    error=true;loading=true;
    console.error(reason);
    wait.hidden=false;
    wait.querySelector("p").textContent="暂时无法开场 · "+(reason.message||String(reason)).slice(0,120);
    wait.querySelector("button").hidden=false;
    wait.querySelector("button").onclick=()=>location.reload();
  }
  function markWatch(auto){
    takeover=auto?player(game):null;
    watchDelay=auto?.64:0;
    watch.setAttribute("aria-pressed",String(auto));
    watch.innerHTML=auto?"示范中　·　接手":'<svg viewBox="0 0 18 18"><path d="M3 2 16 9 3 16Z"/></svg>看打法';
  }
  function take(){
    if(!takeover)return;
    markWatch(false);game.steer();
  }
  function weaponArt(name){
    return name==="knibbs"?'<span class="weapon-icon" data-weapon-art="knibbs-wand" style="background-position:100% 0;width:100%"></span>':
      name==="ric"?'<span class="weapon-icon" data-weapon-art="ric-blade" style="background-position:0 100%;width:100%"></span>':
        '<span style="display:block;width:100%;height:100%;background:url(./coast/crosswake/relics/blade.webp) center/89% no-repeat"></span>';
  }
  function detail(c) {
    const num=c.backDamage?"去程 "+c.baseDamage+" / "+c.breakPower+"　回程 "+c.backDamage+" / "+c.backBreak:
      "伤害 "+c.baseDamage+"　击溃力 "+c.breakPower;
    return "<b>"+c.name+"</b><br>"+c.note+"<span>"+num+"</span>";
  }
  const nextLabel=s=>!s.finish?.win?"看打法":fixed?"下个对手":s.hero==="sia"&&s.stage!==3?"挑战巨蟹":"换人试试";
  function initPanel(){
    const s=game.state;
    $("drill-name").textContent=s.drill.name;
    $("swing").firstElementChild.innerHTML=weaponArt(s.hero);
    for(const b of pilots)b.setAttribute("aria-current",String(b.dataset.pilot===s.hero));
    for(const [i,b] of skillButtons.entries()){
      const c=game.cards[i];
      b.setAttribute("aria-label",c.name);
      b.firstElementChild.innerHTML=CrosswakeView.cardArt(c);
      b.querySelector("div").innerHTML=c.cost.map(x=>GrandeInsignia.crest(x)).join("");
    }
    $("handbook").innerHTML=game.cards.map(c=>'<div><i>'+CrosswakeView.cardArt(c)+
      '</i><div><b>'+c.name+'</b><em>'+(c.backDamage?"去 "+c.baseDamage+" / "+c.breakPower+
        "　回 "+c.backDamage+" / "+c.backBreak:"伤害 "+c.baseDamage+"　击溃力 "+c.breakPower)+
        '</em><br>'+c.note+'</div></div>').join("");
    $("controls").textContent=matchMedia("(pointer:coarse)").matches?
      "左侧滑动走位　·　拖动技能瞄准　·　长按看说明":
      "WASD 移动　·　1 / 2 施法　·　空格翻滚　·　R 重试";
    $("stages").replaceChildren(...stages.map((d,i)=>{
      const b=document.createElement("button");
      b.innerHTML="<small>0"+(i+1)+"</small>"+d.name;
      b.setAttribute("aria-current",String(i===s.stage));
      b.onclick=()=>open(s.hero,i);
      return b;
    }));
    $("pinned").checked=fixed;
    lastKey=lastLine="";hint.textContent="";
  }
  function clearInput(){
    keys.clear();
    aim=null;joystick=null;hold=false;
    $("stick").classList.remove("touch");$("stick").removeAttribute("style");
    $("stick").querySelector("i").removeAttribute("style");
    $("cancel").hidden=true;$("card").hidden=true;
    for(const b of skillButtons)b.classList.remove("active");
    game?.steer();game?.cancel();
  }
  async function open(id,stage,auto=false) {
    const ticket=++count;
    try{
      clearInput();menu.close();loading=true;last=undefined;
      $("outcome").hidden=true;
      wait.querySelector("p").textContent="正在准备"+names[id]+"的试演";
      if(game){
        setTimeout(()=>{if(ticket===count&&loading)wait.hidden=false;},180);
      }
      const next=Crosswake.create(id,stage,tuner.get(id));
      const model=await view.load(id);
      if(ticket!==count)return;
      game=next;view.attach(game,model);
      initPanel();markWatch(auto);refresh();
      loading=false;wait.hidden=true;last=undefined;
    }catch(e){if(ticket===count)fail(e);}
  }
  function refresh(){
    const s=game.state,p=s.player;
    const counts=game.stock();
    const key=s.orbs.join(",")+"|"+game.ready(0)+game.ready(1)+!!p.domain+!!s.mobs[0].broken+!!s.blade;
    if(key!==lastKey){
      lastKey=key;
      $("swing").setAttribute("aria-disabled",String(!!s.blade));
      const sorted=game.cards.flatMap(c=>Array(counts[c.element]||0).fill(c.element));
      for(const [j,node] of stock.entries()){
        if(node.dataset.orb===(sorted[j]||""))continue;
        node.dataset.orb=sorted[j]||"";
        node.innerHTML=sorted[j]?GrandeInsignia.crest(sorted[j]):"";
      }
      $("stock").setAttribute("aria-label",game.cards.map(c=>GrandeInsignia.elementName(c.element)+"珠 "+counts[c.element]).join("，"));
      for(const [i,b] of skillButtons.entries()){
        const c=game.cards[i],lit=game.ready(i);
        b.setAttribute("aria-disabled",String(!lit));
        for(const [j,node] of b.querySelectorAll(".sigil").entries())node.classList.toggle("spent",j>=counts[c.element]);
        b.classList.toggle("lit",s.hero==="knibbs"&&s.mobs[0].broken>0&&i===0&&lit);
      }
    }
    const roll=$("roll");
    roll.setAttribute("aria-disabled",String(p.rollCd>0));
    roll.querySelector("span").textContent=p.rollCd>0?(Math.ceil(p.rollCd*10)/10).toFixed(1):"";
    let text=tip(game);
    if(aim||menu.open||s.finish)text="";
    if(text!==lastLine){hint.textContent=text;lastLine=text;}
    if(s.finish&&s.time-s.finish.at>1.44&&$("outcome").hidden){
      $("outcome").hidden=false;
      const win=s.finish.win;
      const high=win&&s.taken===0;
      $("outcome").querySelector("small").textContent=names[s.hero]+"　/　"+s.drill.name;
      $("outcome").querySelector("h1").textContent=!win?"再整旗鼓":high?"无伤取胜":"取胜";
      $("outcome").querySelector("p").textContent=result(game);
      $("next").textContent=nextLabel(s);
      markWatch(false);
    }
  }
  const locked=()=>!game||loading||error||menu.open;
  const paused=()=>locked()||!visible;
  function menuOpen(){
    if(locked())return;
    clearInput();tuner.show(game);menu.showModal();last=undefined;
  }
  const menuClose=()=>{menu.close();last=undefined;};
  function replay(auto=false){if(!locked())open(game.state.hero,game.state.stage,auto);}
  function switchTo(name){
    if(locked())return;
    open(name,fixed?game.state.stage:signature[name]);
  }
  for(const b of pilots)b.onclick=()=>switchTo(b.dataset.pilot);
  $("pinned").onchange=e=>{fixed=e.target.checked;$("next").textContent=nextLabel(game.state);};
  $("station").onclick=menuOpen;$("pause").onclick=menuOpen;
  $("resume").onclick=$("continue").onclick=menuClose;
  $("next").onclick=()=>{
    const s=game.state;
    if(!s.finish?.win){replay(true);return;}
    if(fixed)open(s.hero,(s.stage+1)%stages.length);
    else if(s.hero==="sia"&&s.stage!==3){fixed=true;open(s.hero,3);}
    else switchTo(heroes[(heroes.indexOf(s.hero)+1)%heroes.length]);
  };
  $("retry").onclick=$("reset").onclick=()=>replay();
  watch.onclick=()=>takeover?take():replay(true);
  function hotkey(ev){
    if(ev.repeat||ev.ctrlKey||ev.metaKey||ev.altKey||loading)return;
    const code=ev.code;
    if(menu.open)return;
    if(code==="Escape"){if(aim)clearInput();else menuOpen();return;}
    if(code==="KeyR")return replay();
    if(code==="KeyV")return watch.click();
    if(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight"].includes(code)){
      ev.preventDefault();take();keys.add(code);driveKeys();return;
    }
    if(code==="Space"||code==="KeyQ"||code==="Digit1"||code==="Digit2"){
      ev.preventDefault();take();
      if(code==="Space")game.evade();
      else if(code==="KeyQ")game.basic();
      else game.use(code==="Digit1"?0:1);
    }
  }
  function driveKeys(){
    if(!game||joystick||takeover)return;
    const down=(a,b)=>Number(keys.has(a)||keys.has(b));
    game.steer(down("KeyD","ArrowRight")-down("KeyA","ArrowLeft"),down("KeyS","ArrowDown")-down("KeyW","ArrowUp"));
  }
  window.addEventListener("keydown",hotkey);
  window.addEventListener("keyup",e=>{if(keys.delete(e.code))driveKeys()});
  window.addEventListener("blur",()=>{clearInput();last=undefined;});
  document.addEventListener("visibilitychange",()=>{visible=!document.hidden;clearInput();last=undefined;});
  window.addEventListener("contextmenu",e=>e.preventDefault());
  function down(el,fn) {
    el.addEventListener("pointerdown",e=>{
      if(locked()||e.button!==0||game.state.finish)return;
      e.preventDefault();take();el.setPointerCapture(e.pointerId);fn(e);
    });
  }
  const stick=$("stick");
  down(canvas,e=>{
    if(joystick)return;
    joystick={id:e.pointerId,x:e.clientX,y:e.clientY};
    stick.classList.add("touch");
    stick.style.left=e.clientX+"px";stick.style.top=e.clientY+"px";
  });
  canvas.onpointermove=e=>{
    if(!joystick||joystick.id!==e.pointerId||paused())return;
    const dx=e.clientX-joystick.x,dy=e.clientY-joystick.y,len=Math.hypot(dx,dy);
    const r=stick.clientWidth*.34,n=Math.max(len,r);
    stick.querySelector("i").style.transform="translate("+(dx*r/n)+"px,"+(dy*r/n)+"px)";
    if(len<4)game.steer();else game.steer(dx/n,dy/n);
  };
  canvas.onpointerup=canvas.onlostpointercapture=canvas.onpointercancel=e=>{
    if(joystick?.id!==e.pointerId)return;
    joystick=null;stick.classList.remove("touch");stick.removeAttribute("style");
    stick.querySelector("i").removeAttribute("style");driveKeys();
  };
  down($("swing"),()=>game.basic());
  down($("roll"),()=>game.evade());
  function redrawAim(e){
    if(aim?.id!==e.pointerId)return;
    const dx=e.clientX-aim.x,dy=e.clientY-aim.y;
    if(!aim.drag&&Math.hypot(dx,dy)<9)return;
    aim.drag=true;hold=false;
    $("card").hidden=true;
    if(!aim.live)return;
    $("cancel").hidden=false;
    const bounds=$("cancel").getBoundingClientRect();
    aim.cancel=Math.hypot(e.clientX-bounds.x-bounds.width/2,e.clientY-bounds.y-bounds.height/2)<bounds.width*.72;
    $("cancel").classList.toggle("hot",aim.cancel);
    if(game.state.aim)game.state.aim.cancel=aim.cancel;
    if(aim.cancel)return;
    const {player:p}=game.state,card=game.cards[aim.slot];
    const offset=game.rift.drag(dx,dy,Math.min(143,Math.max(88,innerHeight*.16)),view.vertical);
    if(Math.hypot(dx,dy)<9){
      const pt=game.autoAim(aim.slot);game.aim(pt.x,pt.z);
    }else game.aim(p.x+offset.x*card.range,p.z+offset.z*card.range);
  }
  for(const [i,b] of skillButtons.entries()){
    down(b,e=>{
      if(aim)return;
      const ptr=aim={id:e.pointerId,x:e.clientX,y:e.clientY,slot:i,drag:false,cancel:false,live:game.begin(i)};
      b.classList.add("active");
      setTimeout(()=>{
        if(aim!==ptr||ptr.drag||paused())return;
        hold=true;$("card").innerHTML=detail(game.cards[i]);$("card").hidden=false;
      },350);
    });
    b.onpointermove=redrawAim;
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
      if(aim?.id!==e.pointerId)return;
      const ok=e.type==="pointerup";
      if(ok)redrawAim(e);
      if(ok&&aim.live&&!hold&&!aim.cancel&&!paused())game.release();
      else game.cancel();
      aim=null;hold=false;
      b.classList.remove("active");$("cancel").hidden=true;$("card").hidden=true;
    };
  }
  window.addEventListener("resize",()=>{
    if(!view||error)return;
    clearInput();view.resize();view.draw();
  });
  function tick(dt) {
    if(paused())return;
    let span=dt*(hold?.07:aim?.drag?.20:1);
    if(takeover){
      if(watchDelay>0){watchDelay-=dt;game.step(dt);span=0;}
      while(span>1e-7){
        const slice=Math.min(1/60,span);
        takeover.drive();game.step(slice);span-=slice;
      }
    }else game.step(span);
    const s=game.state;
    view.draw();audio.listen(s.effects,s.player);refresh();
  }
  function frame(now) {
    if(error)return;
    try{
      const dt=last===undefined?0:Math.max(0,Math.min(.10,(now-last)/1000));
      last=now;
      if(!paused()&&$("outcome").hidden)tick(dt);
      requestAnimationFrame(frame);
    }catch(e){fail(e);}
  }

  try{
    view=await CrosswakeView.create();
    await open(hero,start,params.get("demo")==="1");
    if(!error)requestAnimationFrame(frame);
  }catch(e){fail(e);}
})();
