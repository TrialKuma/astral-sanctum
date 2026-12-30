"use strict";

// Conversation timing and artwork are browser concerns. The same journal can
// resolve queued scenes and objectives without a DOM, portrait or camera.
globalThis.CoastStoryView=(()=>{
  function connect(game,view,clear,pause,platform=CoastPlatform.browser,book){
    const {npcs,readLine,task,next,hasPortrait}=Prologue;
    const world=globalThis.GrandeWorld,region=world?null:game.catalogue.campaign.region;
    const by=id=>document.getElementById(id),s=game.state,p=s.player;
    const layer=by("story-layer"),line=by("line"),quest=by("quest"),talk=by("speak"),stage=by("app");
    const titleNode=by("quest-title"),goalNode=by("quest-goal");
    const journal=by("journal-open");
    function showTask(title,goal){
      if(titleNode.textContent===title&&goalNode.textContent===goal)return;
      journal?.setAttribute?.("aria-label",["任务",title,goal].filter(Boolean).join("，"));
      if(titleNode.textContent!==title)titleNode.textContent=title;
      if(goalNode.textContent!==goal)goalNode.textContent=goal;
    }
    function action(button,icon,label){
      const mark=button.firstElementChild,text=button.lastElementChild||button;
      if(mark&&mark.dataset.icon!==icon)mark.dataset.icon=icon;
      if(text.textContent!==label)text.textContent=label;
    }
    s.tracking=false;s.trackedTask=null;
    const supplies=game.supplies,clerk=supplies?.clerk;
    const roster=clerk?[...npcs,clerk]:npcs;
    const bubbles=roster.map(n=>{
      const b=document.createElement("button");b.className="npc";b.hidden=true;b.textContent=n.name;b.setAttribute("aria-label",n.name);
      by("play-hud").append(b);
      b.onclick=()=>{
        if(!field?.running||field.aim||b.hidden)return;
        const distance=Math.hypot(n.x-field.player.x,n.z-field.player.z);
        if(distance<4.6)converse(n);
        else fieldGame.news(n.name+" · "+Math.ceil(distance)+" m");
      };
      return b;
    });
    const eventBubbles=new Map();
    function getEventBubble(ev){
      if(eventBubbles.has(ev.id))return eventBubbles.get(ev.id);
      const b=document.createElement("button");
      b.className="npc world-event";b.dataset.eventKind=ev.kind;b.hidden=true;
      b.textContent=ev.name;b.setAttribute("aria-label",ev.name);
      by("play-hud").append(b);
      b.onclick=()=>{
        if(s.aim||!s.running)return;
        const distance=Math.hypot(ev.x-p.x,ev.z-p.z);
        if(distance<4.6)triggerEvent(ev);
        else game.news(ev.name+" · "+Math.ceil(distance)+" m");
      };
      eventBubbles.set(ev.id,b);
      return b;
    }
    const station=by("station");
    station.onclick=()=>{
      if(!s.running)return;
      clear();game.warpToZone(game.zone()==="guild"?"port":"guild");
    };
    let active,page,near,nearEvent,facility,cache,receipt,resume,landing,promptSource;
    // The journal belongs to the campaign. The arch and its lift belong
    // to the game currently on screen, including a separate GM trial.
    let fieldGame=game,field=s,speakerGame;
    const lift=by("reach-lift"),reach=s.reach,transit=by("arch-transit"),actions=by("field-actions");
    function ride(to){
      clear();
      if(!reach.transfer(to.k))return;
      game.news(to.name);
    }
    const guide=by("city-guide");
    let releaseLanding;
    function finishLanding(){
      if(lift.open)return;
      releaseLanding?.();
      releaseLanding=null;
    }
    lift?.addEventListener?.("close",finishLanding);
    function chooseRoute(){
      const w=field?.arch?.world;
      if(!w||field.travel||field.aim||w.mode)return;
      const {heading,choices}=archDirections(w,fieldGame);
      clear();showLandings(heading,choices,true);
    }
    if(guide)guide.onclick=()=>{if(field?.running&&!guide.hidden)chooseRoute();};
    function useLanding(){
      if(field.arch?.active){
        const {heading,choices}=archLanding(field.arch.world,true,fieldGame,book);
        if(!choices.length)return;
        clear();
        if(choices.length===1&&!choices[0].page){choices[0].run();return;}
        showLandings(heading,choices);
        return;
      }
      if(field!==s)return;
      if(reach.lab){reach.toggle();return;}
      const choices=reach.choices();
      if(choices.length===1){ride(choices[0]);return;}
      if(!choices.length||!lift||lift.open)return;
      showLandings(reach.pad().group,choices.sort((a,b)=>b.y-a.y).map(to=>({
        mark:(to.k+1)+"F",label:to.name,run:()=>ride(to)
      })));
    }
    function showLandings(title,choices,directory=false){
      if(!lift||lift.open&&!directory)return;
      const owner=field;
      lift.classList.toggle("city",!!field?.arch?.active);
      lift.classList.toggle("directory",directory);
      by("reach-title").textContent=title;
      const rows=choices.map(to=>{
        const button=document.createElement("button"),floor=document.createElement("span");
        floor.textContent=to.mark;
        if(to.detail){
          const name=document.createElement("b"),note=document.createElement("small");
          name.textContent=to.label;note.textContent=to.detail;
          if(to.selected)button.className="collected";
          button.append(floor,name,note);
        }else button.append(floor,to.label);
        button.onclick=()=>{
          if(!lift.open)return;
          if(to.page==="guide"){chooseRoute();return;}
          // Native close events are queued. Release only the menu's pause
          // before an action opens the loot receipt and owns its own pause.
          lift.close();finishLanding();
          if(owner===field&&owner?.running)to.run();
        };
        return button;
      });
      const list=lift.querySelector("div");
      list.replaceChildren(...rows);
      lift.querySelector("figure")?.remove();
      if(directory){
        const plan=archStreetMap(field.arch.world,rows,choices);
        list.before(plan);
        lift.addEventListener("close",()=>plan.remove(),{once:true});
      }
      if(lift.open){lift.querySelector("div button")?.focus();return;}
      lift.querySelector("header button").onclick=()=>lift.close();
      lift.onclick=e=>{if(e.target===lift)lift.close();};
      releaseLanding??=pause();
      lift.showModal();
    }
    let waitingId="",afterReward=0,quietUntil=0;
    const portrait=by("line-art"),speakerName=by("speaker-name"),speech=by("speech");
    const portraits=new Map();
    function loadPortrait(atlas,cell){
      const frame=globalThis.CoastDelivery?.catalog?.faces?.[atlas]?.[cell];
      const key=frame||atlas;
      if(!portraits.has(key)){
        const img=platform.assets.image();
        img.alt="";img.draggable=false;
        const sheet=atlas.startsWith("./coast/assets/")?atlas:"./coast/assets/dialogue/"+atlas+".webp";
        if(frame){
          img.className="expression";
          img.onerror=()=>{img.onerror=null;img.className="";img.src=sheet;};
        }
        img.src=frame||sheet;
        portraits.set(key,img);
      }
      return portraits.get(key);
    }
    function show(){
      const {id,name,text,expression,atlas,cell}=readLine(active,page,speakerGame.hero);
      const last=page===active.lines.length-1;
      speakerName.textContent=name;
      speech.textContent=text;
      const img=atlas?loadPortrait(atlas,cell):null;
      portrait.hidden=!img;portrait.classList.toggle("single",!!atlas?.startsWith("./coast/assets/"));
      if(portrait.firstChild!==img)portrait.replaceChildren(...(img?[img]:[]));
      portrait.dataset.speaker=id;
      portrait.dataset.expression=expression;
      portrait.dataset.cell=cell;
      line.querySelector("small").textContent=last?"◆":"▾";
      line.setAttribute("aria-label",name+"，"+text+"　"+(last?"结束对话":"下一句"));
      const upcoming=!last&&readLine(active,page+1,speakerGame.hero);
      if(upcoming?.atlas)loadPortrait(upcoming.atlas,upcoming.cell);
    }
    function start(q){
      if(!q||active||!field?.running)return;
      speakerGame=fieldGame;
      waitingId="";
      active=q;page=0;
      if(pause)resume=pause();
      else {clear();speakerGame.setRunning(false);}
      stage.classList.add("speaking");layer.hidden=false;show();
    }
    function advance(){
      if(!active)return;
      if(++page<active.lines.length){show();return;}
      if(speakerGame===game)game.completeDialogue(active);
      portrait.replaceChildren();portraits.clear();
      active=null;layer.hidden=true;stage.classList.remove("speaking");
      if(resume){resume();resume=null;}else speakerGame.setRunning(true);
      quietUntil=s.time+1.2;
      by("terrain").focus({preventScroll:true});
    }
    line.onclick=advance;layer.onclick=e=>{if(e.target===layer)advance();};
    function converse(n){
      if(n.verb==="饮水"){LusgateLife.drink(fieldGame,n);return;}
      if(n===clerk){start(supplies.converse());return;}
      start({...n,lines:field.defeated[n.after]&&n.reply?n.reply:n.lines});
    }
    function triggerEvent(ev){
      const res=game.interactWorldEvent?.(ev.id);
      if(res?.lines?.length&&res.kind!=="purifier")start({id:"ev-"+ev.id,lines:res.lines});
    }
    talk.onclick=()=>{
      if(!field||field.aim||!field.running||field.travel||talk.hidden)return;
      if(landing){useLanding();return;}
      if(field!==s){if(near?.home==="lusgate")converse(near);return;}
      if(facility&&s.running&&facility===s.court?.room){
        clear();
        if(view.useFacility(s))supplies?.operate(facility);
        return;
      }
      if(receipt){start(supplies.receipt());return;}
      if(cache){
        const event=supplies.open(cache.id,!book);
        if(event?.lines)start(event);
        else if(event){
          const name=cache.name;
          cache=null;talk.hidden=true;
          if(event.items)book?.loot(name,event.items);
        }
        return;
      }
      if(nearEvent)triggerEvent(nearEvent);
      else if(near)converse(near);
    };
    let advice=null;
    function update(enabled,occupied=false,current=enabled?game:null){
      fieldGame=current;field=current?.state;
      advice=null;
      const visible=enabled&&!active,street=visible&&!reach?.active&&!s.dwelling?.inside&&(!s.arch?.active||s.arch.outside);
      quest.hidden=!visible;near=null;nearEvent=null;
      const z=game.zone(),[x,y]=Coast.warps[z];
      const canCrossStation=z==="port"?(!!s.defeated.chime&&game.canTravel("guild")):(!!s.defeated[game.gate]||game.canTravel("port"));
      station.hidden=!(visible&&!s.aim&&(z==="port"||z==="guild")&&canCrossStation&&Math.hypot(p.x-x,p.z-y)<Coast.spring.radius);
      if(!station.hidden)action(station,"warp",z==="port"?(world&&!s.story.act2Started?"前往尼布斯拉姆":"前往联合工会"):"前往南埃比斯度");
      const district=!active&&field?.arch?.outside&&!field.travel;
      const walker=field?.player||p;
      let nearest=4.6;
      roster.forEach((n,i)=>{
        const b=bubbles[i],d=Math.hypot(n.x-walker.x,n.z-walker.z);
        const local=n.home==="lusgate";
        b.hidden=!((local?district:street)&&d<15&&(n!==clerk||supplies.visible(s,n)));
        if(b.hidden)return;
        // A wall behind the camera cannot prevent a face-to-face conversation.
        if(local&&d<nearest&&Coast.clear(walker,n)){nearest=d;near=n;}
        if(view.visiblePin?.(n)===false){b.hidden=true;return;}
        if(!local&&d<nearest&&(n!==clerk||supplies.canTalk())){nearest=d;near=n;}
        const pt=view.screenPoint(n.x,view.ground(n.x,n.z)+2.85,n.z);
        // The interaction stays attached to this speaker in screen space.
        b.anchor=pt;
        b.classList.toggle("known",!!field.story[n.id]);
      });
      for(const ev of Coast.worldEvents||[]){
        const st=game.worldEventStatus?.(ev.id);
        const d=ev.home===z?Math.hypot(ev.x-p.x,ev.z-p.z):Infinity;
        if(!street||!st||st.hidden||d>=15||view.visiblePin?.(ev)===false){
          const existing=eventBubbles.get(ev.id);
          if(existing)existing.hidden=true;
          continue;
        }
        const b=getEventBubble(ev);
        b.hidden=false;
        b.anchor=view.screenPoint(ev.x,view.ground(ev.x,ev.z)+2.65,ev.z);
        b.classList.toggle("known",!!st.done);
        if(d<nearest&&!game.inCombat?.()){nearest=d;nearEvent=ev;near=null;}
      }
      const walk=!active&&field?.arch?.active&&!field.travel?field.arch.world:null;
      const arch=walk?archLanding(walk,false,fieldGame):null;
      if(guide)guide.hidden=!arch?.outside||!!field.aim||!!walk.mode;
      actions?.classList.toggle("in-lusgate",!!arch);
      if(transit){
        transit.hidden=!arch?.status;
        if(arch?.status){
          const phase=transit.firstElementChild,height=transit.lastElementChild;
          if(phase.textContent!==arch.status)phase.textContent=arch.status;
          const metres=walk.lift.y.toFixed(1)+" 米";
          if(height.textContent!==metres)height.textContent=metres;
        }
      }
      const pad=visible&&!s.travel&&reach?.pad();
      landing=arch?(arch.priority||!near&&!nearEvent?arch.prompt:""):pad?(pad.group==="校门"?(pad.k<0?"登上"+Coast.reaches.campus.name:"返回三陆大集市"):"选择楼层 · "+pad.group):
        visible&&!s.travel&&reach?.lab?(reach.loaded?"取下砝码":"放上砝码"):"";
      facility=street&&s.running&&!s.aim&&!s.travel&&view.facilityLabel?s.court?.room:null;
      cache=street&&!facility?supplies?.nearby():null;
      receipt=street&&!facility&&!cache&&supplies?.canRead();
      if(visible&&supplies&&!document.body.classList.contains("court-focus"))supplies.afterFocus();
      talk.hidden=(!near&&!nearEvent&&!facility&&!cache&&!receipt&&!landing)||!!field?.aim;
      if(landing){
        action(talk,arch?.icon||(pad?"stairs":"inspect"),landing);
      }else if(facility){
        const label=view.facilityLabel(facility);
        action(talk,facility==="library"?"read":"inspect",label);
      }else if(receipt){
        action(talk,"read","读回执");
      }else if(cache){
        action(talk,"chest",supplies.label(cache));
      }else if(nearEvent){
        const st=game.worldEventStatus(nearEvent.id);
        if(st)action(talk,nearEvent.kind==="trial"?"battle":nearEvent.kind==="adventure"?"inspect":"altar",st.label);
      }else if(near){
        const verb=near.verb||((region||world?.get(near.zone))&&!near.resident&&!near.portrait&&!hasPortrait(near.id)?"查看":"交谈");
        action(talk,verb==="交谈"?"talk":"inspect",verb+" · "+near.name);
      }
      // One touch target per action. Keep other nearby people selectable.
      const source=talk.hidden||landing||facility||receipt||cache?null:
        nearEvent?eventBubbles.get(nearEvent.id):near?bubbles[roster.indexOf(near)]:null;
      if(source!==promptSource){
        promptSource?.classList.toggle("in-action",false);
        source?.classList.toggle("in-action",true);
        promptSource=source;
      }
      if(!visible){book?.showRegion(game,null);quietUntil=s.time+1.2;return;}
      if(arch||reach?.active||s.dwelling?.inside){
        const room=s.dwelling?.current;
        const title=arch?"卢斯盖特":room?room.district:reach.plot.name,goal=arch?arch.title:room?room.layout.name:reach.location();
        if(book?.syncTasks)book.syncTasks(game,[title,goal]);
        else showTask(title,goal);
        book?.showRegion(game,null);
        if(s.guide||s.goalId)game.setObjective(null);
        quietUntil=s.time+1.2;
        return;
      }
      const errand=supplies?.objective();
      const activeTask=book?.syncTasks?.(game,errand);
      const route=activeTask?.route||errand||task(game);
      const [title,goal,id]=route;
      if(!activeTask)showTask(title,goal);
      if(!s.running)return;
      const npc=activeTask?.point||npcs.find(n=>n.id===id);
      if(!errand&&(!activeTask||activeTask.key==="story"))advice=game.advise?.(route,npc);
      if(book?.showRegion(game,id))game.setObjective(null);
      else if(s.tracking)game.setObjective(id,npc);
      else game.setObjective(advice?.lead||id,advice?.lead?undefined:npc);
      const q=next(game);
      if(!q){waitingId="";return;}
      if(!q.settlement){
        if(!s.aim&&!s.travel&&s.time>=quietUntil)start(q);
        return;
      }
      // Give the killing blow, pickup trails and reward banners their own time.
      // Never clear an active stick, camera gesture or follow-up attack.
      if(q.id!==waitingId){waitingId=q.id;afterReward=s.time+2.5;}
      if(occupied||s.travel||s.aim||s.activeEvent||s.court?.inside||s.fallenAt!=null||s.recoverUntil!=null||
          p.moving||p.roll||p.swing?.pending||p.shotCd>0||p.stunUntil>s.time||s.shots.length||
          s.banners.length||s.awakenings?.length||game.inCombat?.()){
        quietUntil=s.time+1.2;
        return;
      }
      if(s.time>=afterReward&&s.time>=quietUntil)start(q);
    }
    return {update,advance,talk:()=>(landing||nearEvent||near||facility||cache||receipt)&&talk.click(),
      get active(){return !!active;},get advice(){return active?null:advice;}};
  }
  function passage(T,scene,scans){
    const bridge=Coast.bridges.find(b=>b.to==="guild"),mid=Coast.crossing(bridge,.5);
    const gatehouse=new T.Group();
    gatehouse.name="七邦商道 · 关卡";
    gatehouse.position.set(mid.x,mid.y-.06,mid.z);
    gatehouse.rotation.y=Math.atan2(mid.dx,mid.dz);
    scene.add(gatehouse);
    let pending=false,grille;
    function assemble(){
      // The 6.2 m deck passes under the same asymmetric arch as the city gates.
      const width=bridge.width/.55;
      const stone=scans.model("entry",width,6.74,2.41);
      const front=scans.model("aisle",width*.89,2.46,1.5);
      grille=scans.model("doors",bridge.width+.26,5.31,.83);
      stone.position.x=width*.019;
      front.position.set(0,6.05,.51);
      const back=front.clone();
      back.rotation.y=Math.PI;back.position.z=-.51;
      gatehouse.add(stone,front,back,grille);
    }
    return (g,atlas)=>{
      const d=Math.hypot(g.state.player.x-mid.x,g.state.player.z-mid.z);
      gatehouse.visible=atlas||d<80;
      if(!grille&&!pending&&(atlas||d<106)){
        pending=true;
        scans.prepare(["entry","aisle","doors"]).then(assemble).catch(error=>{
          console.error(error);pending=false;
        });
      }
      if(grille&&gatehouse.visible){
        const side=g.passageLock(bridge);
        grille.visible=!!side;
        grille.position.z=side*.8;
        return bridge;
      }
    };
  }
  return {connect,passage};
})();
