"use strict";

// The illuminated control is the equipped skill itself. No mirrored button,
// independent cooldown, or timer that casts on the player's behalf.
function createCoastGuide({session,view,hud,redraw}){
  const by=id=>document.getElementById(id);
  const tip=by("field-tip"),overlay=by("cast-lesson"),skip=by("lesson-skip");
  const stage=by("play-hud"),bar=by("skillbar");
  let active=null;
  function caption(advice){
    const text=advice?.text||"",title=advice?.title||"",cue=advice?.cue||"";
    if(tip.firstChild.textContent!==title)tip.firstChild.textContent=title;
    if(tip.lastChild.textContent!==text)tip.lastChild.textContent=text;
    if(tip.dataset.cue!==cue)tip.dataset.cue=cue;
    tip.hidden=!text;
  }
  function place(){
    const b=active.button.getBoundingClientRect(),frame=stage.getBoundingClientRect();
    if(!b.width||!b.height||!frame.width||!frame.height)return false;
    const x=b.left-frame.left+b.width/2,y=b.top-frame.top+b.height/2;
    active.w=frame.width;active.h=frame.height;
    overlay.style.setProperty("--spot-x",x+"px");
    overlay.style.setProperty("--spot-y",y+"px");
    overlay.style.setProperty("--spot-r",Math.ceil(Math.max(b.width,b.height)/2+7)+"px");
    const m=active.lesson.target;
    const foe=view.screenPoint(m.x,view.ground(m.x,m.z)+2.4,m.z);
    overlay.style.setProperty("--foe-x",foe.x+"px");
    overlay.style.setProperty("--foe-y",foe.y+"px");
    return true;
  }
  function finish(pass){
    const {game,lesson,release,button,events}=active;
    active=null;
    events.abort();
    button.removeAttribute("aria-describedby");
    overlay.hidden=true;
    overlay.removeAttribute("aria-owns");
    by("terrain").focus({preventScroll:true});
    // Release only our own pause. A different session or another owner of
    // the simulation clock must never be unpaused or cast into by this tap.
    release();
    if(game===session.current()&&game.state.running)game.resolveLesson(lesson,pass);
    redraw(true);
  }
  function hold(game,advice,button){
    const {lesson}=advice;
    const events=new AbortController();
    active={game,button,lesson,events,release:session.pause()};
    if(!place()){
      active.release();active=null;return;
    }
    const burst=lesson.phase==="burst";
    caption(null);
    by("lesson-name").textContent=(burst?"再放":"轻点")+game.activeSkill(lesson.i).name;
    by("lesson-effect").textContent=burst?"趁击溃，打出克制爆发":"火克冰，染红韧性条";
    if(!button.id)button.id="guide-skill-"+lesson.i;
    overlay.setAttribute("aria-owns",button.id);
    button.setAttribute("aria-describedby","lesson-name lesson-effect");
    overlay.dataset.phase=lesson.phase;
    overlay.hidden=false;
    game.guideShown(advice);
    button.focus({preventScroll:true});
    const on=(type,f)=>window.addEventListener(type,f,{capture:true,signal:events.signal});
    // session.pause() has already cleared the stick, any captured pointer
    // and held keys. An old finger lifting must not advance the lesson.
    const stop=e=>e.stopImmediatePropagation();
    for(const type of ["pointerdown","pointerup","pointermove","pointercancel","keyup"])on(type,stop);
    for(const type of ["wheel","contextmenu"])window.addEventListener(type,e=>{stop(e);e.preventDefault();},
      {capture:true,passive:false,signal:events.signal});
    on("click",e=>{
      stop(e);e.preventDefault();
      if(button.contains(e.target))finish(false);
      else if(skip.contains(e.target))finish(true);
    });
    on("keydown",e=>{
      if(e.altKey||e.ctrlKey||e.metaKey)return;
      stop(e);e.preventDefault();
      if(e.repeat)return;
      if(e.key==="Tab")(document.activeElement===button?skip:button).focus({preventScroll:true});
      else if(e.key==="Escape")finish(true);
      else if(e.key==="Enter"||e.key===" ")finish(document.activeElement===skip);
      else if(e.key===String(game.state.deck.indexOf(lesson.i)+1))finish(false);
    });
  }
  function update(advice,busy){
    const game=session.current(),s=game.state;
    if(!session.ordinary||session.atlas||session.gmOpen||!s.running||s.aim||busy){
      game.guideShown?.(null);
      caption(null);return;
    }
    caption(advice);
    const lesson=advice?.lesson;
    if(!lesson){game.guideShown?.(advice);return;}
    const {target:m,i}=lesson;
    const point=view.screenPoint(m.x,view.ground(m.x,m.z)+1,m.z);
    // Let the bead reach its socket and the ice crest enter the viewport.
    if(s.effects.some(e=>e.kind==="bead"&&e.slot>=0&&e.t<e.life-.02))return;
    const margin=Math.min(75,.22*stage.clientWidth);
    if(point.behind||!Number.isFinite(point.x+point.y)||
       point.x<margin||point.y<66||point.x>stage.clientWidth-margin||point.y>stage.clientHeight-28)return;
    hud.renderDeck();
    const button=bar.querySelector('[data-skill="'+i+'"]');
    if(button&&!button.hidden&&game.canCast(i))hold(game,advice,button);
  }
  return {update,place,get paused(){return !!active;},
    get resized(){return !!active&&(stage.clientWidth!==Math.round(active.w)||stage.clientHeight!==Math.round(active.h));}
  };
}
