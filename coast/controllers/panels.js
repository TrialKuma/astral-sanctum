"use strict";

// The native dialogs keep focus, Escape, and backdrop behavior. The session
// decides when the active clock can resume after overlapping panels close.
function createCoastPanels({session,view,opening,party,atlas,hud,music,sound,clearInput,redraw,book}){
  const by=id=>document.getElementById(id);
  const {current,pause}=session;
  const settings=makeCoastSettings({detail:opening.detail,orient:opening.orient,view,music,sound,
    clearInput,pause,reload:session.reload});
  by("open-gm").onclick=()=>{settings.close();session.openGM();};

  const resetLabel="重置进度",resetView=by("reset-view"),lift=by("reach-lift");
  const choices=resetView.querySelectorAll("[data-reset]");
  let resetScope=null,resumeAfterReset;
  function showReset(){
    const game=current();
    if(game.gm){session.restartTrial();return;}
    if(resetView.open)return;
    resumeAfterReset??=pause();resetScope=null;
    by("reset-title").textContent=resetLabel;
    by("reset-hint").textContent="当前角色 · "+current().catalogue.campaign.title+"。选择范围后需再次确认。";
    for(const option of choices)option.hidden=false;
    by("reset-confirm").hidden=true;
    resetView.showModal();
  }
  by("reset-gear").onclick=()=>{settings.close();showReset();};
  for(const option of choices)option.onclick=()=>{
    resetScope=option.dataset.reset;
    by("reset-title").textContent=option.textContent+"？";
    by("reset-hint").textContent=(resetScope==="hero"
      ?"将清除"+current().catalogue.campaign.title+"在所有地区的养成、信标、刷新记录和剧情，返回起始营地。其他角色保留。"
      :"将清除所有角色在所有地区的进度和解锁记录。画质、屏幕方向和配置表保留。")+" 此操作无法撤销。";
    for(const el of choices)el.hidden=true;
    by("reset-confirm").hidden=false;
    by("reset-cancel").focus();
  };
  by("reset-cancel").onclick=()=>resetView.close();
  resetView.onclose=()=>{
    if(resetView.open)return;
    resetScope=null;
    resumeAfterReset?.();resumeAfterReset=null;
  };
  by("reset-confirm").onclick=()=>{
    if(resetView.open&&resetScope&&!current().resetSave(resetScope))by("reset-hint").textContent="浏览器存储不可用，请检查站点权限。";
  };

  const buildView=by("build-view");
  let buildOwner;
  const build=createBuildPanel({dialog:buildView,chooseHero:party.chooseHero,getGame:current,orbPips:hud.orbPips,
    onLearn:()=>sound.awaken?.(),
    show(){
      buildOwner=current();
      session.setBuilding(true);
    },
    close(){
      // F3 can switch to a trial before the build dialog's queued close.
      if(buildOwner!==current()||buildView.open)return;
      buildOwner=null;
      session.setBuilding(false);
      hud.renderDeck();redraw(true);
      by("terrain").focus({preventScroll:true});
    }
  });
  by("build-open").onclick=()=>build.open();
  by("forge-use").onclick=()=>{
    const game=current(),s=game.state;
    if(s.running&&!s.travel&&game.nearForge()&&!game.inCombat())build.open("forge");
  };
  by("resonate-use").onclick=()=>{
    const game=current(),s=game.state,i=+by("resonate-use").dataset.card;
    if(s.running&&!s.travel&&game.cardInfo(i)?.canResonate)build.openCard(i);
  };

  function refreshBalance(){
    if(buildView.open)build.refresh();
    atlas.refresh();
    session.refreshGM();
    hud.repaintCards();
    redraw(true);
  }
  function apply(stored,practice,patch){
    // Patch only changed base fields. Never replace a campaign's inventory.
    if(!session.applyBalance(patch))stored=false;
    if(practice){
      if(buildView.open)buildView.close();
      session.practice(practice);
    }
    refreshBalance();
    const game=current();
    if(!stored)game.news("本次已应用，浏览器未能保存");
    else if(!practice)game.news("战斗配置已保存");
    else{
      const label=practice.weapon&&practice.index==null?game.stats().weapon.name:"首槽免耗";
      game.news("GM 试打 · "+label+" · F3 继续调校");
    }
  }
  // Construction captures the current hero's catalogue. Delay it until F3
  // is used and dispose its listeners when a different hero takes the field.
  let lab,resumeAfterEdit;
  const editor={
    get isOpen(){return !!lab?.isOpen;},
    open(i){
      lab??=createSpellEditor({dialog:by("spell-editor"),game:current,apply,
        pause(){resumeAfterEdit??=pause();},
        resume(){resumeAfterEdit?.();resumeAfterEdit=null;}
      });
      lab.open(i);
    }
  };
  by("gm-spells").onclick=()=>editor.open();
  const tables=GrandeTablesLab.mount({pause,changed(patch){
    clearInput();
    session.applyBalance(patch,true);
    lab?.refreshTables();
    refreshBalance();
  }});

  function heroChanged(){
    lab?.dispose();lab=null;
    resumeAfterEdit?.();resumeAfterEdit=null;
  }
  function changeGame(changed){
    if(changed)heroChanged();
    buildOwner=null;
    const trial=!!current().gm;
    by("reset-gear").textContent=trial?"按配置重开试跑":resetLabel;
    by("run-camera").hidden=false;
    by("open-gm").textContent=trial?"GM 试跑中":"GM 调试台";
  }
  return {settings,build,editor,heroChanged,changeGame,book,
    get modalOpen(){return settings.open||resetView.open||party.open||!!lift?.open||!!book?.isOpen;},
    openGrid:tables.openGrid,
    get tablesOpen(){return tables.isOpen;},
    get blocked(){return this.modalOpen||buildView.open||editor.isOpen||tables.isOpen;},
    canSwitch(){return !editor.isOpen&&!settings.open&&!tables.isOpen&&!resetView.open&&!book?.isOpen;}
  };
}
