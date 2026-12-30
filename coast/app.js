"use strict";
(async () => {
  const platform=CoastPlatform.browser;
  const opening=createCoastOpening(platform);
  const sound=BattleSound.create(document.getElementById("combat-audio"),{automatic:true,platform});
  const music=CoastMusic.create(document.getElementById("music-audio"),sound.context,platform);
  let gmRedraw=false,uiAt=0;
  function redraw(refresh){
    gmRedraw=true;
    if(refresh)uiAt=0;
  }
  function clearInput(){
    input.clear();
    atlas.clear();
    party.cancel();
  }
  function changeGame(game,changed){
    window.__COAST_GAME__=game;
    party.changeGame(changed);
    hud.changeGame(changed);
    panels.changeGame(changed);
    redraw(true);
  }

  let ordinaryGame,session,hud,scene;
  try{
    ordinaryGame=Expedition.create({platform});
    session=createCoastSession({ordinaryGame,clearInput,changeGame,redraw,
      renderMap:(open,local)=>atlas.render(open,local),
      selectedZone:()=>atlas.selected,
      restoreZone:id=>atlas.restore(id)
    });
    hud=createCoastHUD({current:session.current,detail:opening.detail,sound});
    scene=await opening.load(ordinaryGame,hud);
    window.__COAST_GAME__=ordinaryGame;
  }catch(error){
    opening.failed(error);
    return;
  }finally{
    opening.stopProgress();
  }
  const {view,shore,minimap}=scene;
  const atlas=createCoastAtlas({session,view});
  const book=createCoastFieldBook({session,redraw,atlas});
  const story=CoastStoryView.connect(ordinaryGame,view,clearInput,session.pause,platform,book);
  const party=createCoastPartyControls({session,view,
    canSwitch:()=>!hud.fallen&&!story.active&&panels.canSwitch(),
    heroChanged(){
      input.dismissSkill();
      hud.heroChanged();
      panels.heroChanged();
      redraw(true);
    }
  });
  const panels=createCoastPanels({session,view,opening,party,atlas,hud,music,sound,clearInput,redraw,book});
  const input=createCoastInput({view,session,story,panels,chartZoom:atlas.zoom,
    orbPips:hud.orbPips,updateActions:hud.updateActions,get fallen(){return hud.fallen;}
  });
  const guide=createCoastGuide({session,view,hud,redraw});
  const wayposts=createWaypostHUD(view);
  session.bindPage(window);
  session.start(panels.editor.open);
  if(panels.editor.isOpen||session.gmOpen)opening.hide();

  let last=platform.time(),dateCheck=0;
  function frame(now){
    const dt=Math.min(.15,(now-last)/1000);
    last=now;
    const game=session.current(),s=game.state,p=s.player;
    const hidden=platform.hidden();
    if(guide.paused){
      // The first shot and the BREAK window stay exactly where the player
      // saw them. Only a resize needs a new projection while reading.
      if(!hidden&&guide.resized){
        view.resize();
        view.render(game,false,atlas.selected,0);
        const bend=shore.field(game,story.advice);
        minimap.draw(game,now,bend);
        guide.place();
      }
      platform.frame(frame);return;
    }
    // Menus stop simulation time. Daily stock still follows the calendar.
    if(!hidden&&now>=dateCheck){
      dateCheck=now+1000;
      if(game.refreshDaily()){atlas.refresh();redraw(true);}
    }
    party.sync();
    if(!hidden&&!panels.blocked){
      const waiting=!session.atlas&&view.waiting(p);
      globalThis.CoastDelivery?.prioritizeTravel?.(session.atlas||s.travel||waiting);
      if(waiting){
        opening.waiting(waiting);
        platform.frame(frame);return;
      }
      if(s.running){
        let rem=dt;
        while(rem>.0001){
          const step=Math.min(1/60,rem);
          game.step(step);
          rem-=step;
        }
      }
      if(hud.updateDefeat()){clearInput();uiAt=0;}
      if(!session.atlas)hud.syncDeck();
      if(!session.gmOpen||s.running||gmRedraw){
        view.render(game,session.atlas,atlas.selected,dt,story.active);
        if(!session.atlas)input.syncAim();
        opening.present();
      }
      const field=!hud.fallen&&!session.atlas&&!session.gmOpen;
      story.update(field&&session.ordinary,input.occupied||party.switching||hud.occupied(now),field?game:null);
      if(!session.atlas&&(!session.gmOpen||gmRedraw)){
        const bend=shore.field(game,story.advice);
        if(!story.active)minimap.draw(game,now,bend);
        sound.listen(s.effects,p,s.running?1:0);
      }
      wayposts(field&&!story.active?game:null);
      gmRedraw=false;
      if(!session.atlas&&now>uiAt){
        party.render();
        hud.update(now,story.active);
        session.refreshGM();
        uiAt=now+(session.gmOpen?180:75);
      }
      guide.update(story.advice,input.inspecting||party.switching||hud.occupied(now));
    }
    music.update(game,now);
    platform.frame(frame);
  }
  platform.frame(frame);
})();
