"use strict";

// Conversation timing and artwork are browser concerns. The same journal can
// resolve queued scenes and objectives without a DOM, portrait or camera.
globalThis.CoastStoryView=(()=>{
  function connect(game,view,clear,pause,platform=CoastPlatform.browser){
    const {npcs,readLine,task,next,hasPortrait}=Prologue;
    const world=globalThis.GrandeWorld,region=world?null:game.catalogue.campaign.region;
    const by=id=>document.getElementById(id),s=game.state,p=s.player;
    const layer=by("story-layer"),line=by("line"),quest=by("quest"),talk=by("speak"),stage=by("app");
    const supplies=game.supplies,clerk=supplies?.clerk;
    const roster=clerk?[...npcs,clerk]:npcs;
    const bubbles=roster.map(n=>{
      const b=document.createElement("button");b.className="npc";b.hidden=true;b.textContent=n.name;b.setAttribute("aria-label",n.name);
      by("play-hud").append(b);
      b.onclick=()=>{
        if(s.aim||!s.running)return;
        const distance=Math.hypot(n.x-p.x,n.z-p.z);
        if(distance<4.6)converse(n);
        else game.news(n.name+" · "+Math.ceil(distance)+" m");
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
    let active,page,near,nearEvent,facility,cache,receipt,resume,landing;
    const lift=by("reach-lift"),reach=s.reach;
    function ride(to){
      clear();
      if(!reach.transfer(to.k))return;
      game.news(to.name);
    }
    function useLanding(){
      if(reach.lab){reach.toggle();return;}
      const choices=reach.choices();
      if(choices.length===1){ride(choices[0]);return;}
      if(!choices.length||!lift||lift.open)return;
      by("reach-title").textContent=reach.pad().group;
      const rows=choices.sort((a,b)=>b.y-a.y).map(to=>{
        const button=document.createElement("button"),floor=document.createElement("span");
        floor.textContent=(to.k+1)+"F";
        button.append(floor,to.name);
        button.onclick=()=>{ride(to);lift.close();};
        return button;
      });
      lift.querySelector("div").replaceChildren(...rows);
      lift.querySelector("header button").onclick=()=>lift.close();
      lift.onclick=e=>{if(e.target===lift)lift.close();};
      const release=pause();
      lift.addEventListener("close",release,{once:true});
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
      const {id,name,text,expression,atlas,cell}=readLine(active,page,game.hero);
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
      const upcoming=!last&&readLine(active,page+1,game.hero);
      if(upcoming?.atlas)loadPortrait(upcoming.atlas,upcoming.cell);
    }
    function start(q){
      if(!q||active||!s.running)return;
      waitingId="";
      active=q;page=0;
      if(pause)resume=pause();
      else {clear();game.setRunning(false);}
      stage.classList.add("speaking");layer.hidden=false;show();
    }
    function advance(){
      if(!active)return;
      if(++page<active.lines.length){show();return;}
      game.completeDialogue(active);
      portrait.replaceChildren();portraits.clear();
      active=null;layer.hidden=true;stage.classList.remove("speaking");
      if(resume){resume();resume=null;}else game.setRunning(true);
      quietUntil=s.time+1.2;
      by("terrain").focus({preventScroll:true});
    }
    line.onclick=advance;layer.onclick=e=>{if(e.target===layer)advance();};
    function converse(n){
      if(n===clerk){start(supplies.converse());return;}
      start({...n,lines:s.defeated[n.after]&&n.reply?n.reply:n.lines});
    }
    function triggerEvent(ev){
      const res=game.interactWorldEvent?.(ev.id);
      if(res?.lines?.length&&res.kind!=="purifier")start({id:"ev-"+ev.id,lines:res.lines});
    }
    talk.onclick=()=>{
      if(s.aim||!s.running||s.travel||talk.hidden)return;
      if(landing){useLanding();return;}
      if(facility&&s.running&&facility===s.court?.room){
        clear();
        if(view.useFacility(s))supplies?.operate(facility);
        return;
      }
      if(receipt){start(supplies.receipt());return;}
      if(cache){
        const event=supplies.open(cache.id);
        if(event?.lines)start(event);
        else if(event){cache=null;talk.hidden=true;}
        return;
      }
      if(nearEvent)triggerEvent(nearEvent);
      else if(near)converse(near);
    };
    let advice=null;
    function update(enabled,occupied=false){
      advice=null;
      const visible=enabled&&!active,street=visible&&!reach?.active&&!s.dwelling?.inside;
      quest.hidden=!visible;near=null;nearEvent=null;
      const z=game.zone(),[x,y]=Coast.warps[z];
      const canCrossStation=z==="port"?(!!s.defeated.chime&&game.canTravel("guild")):(!!s.defeated[game.gate]||game.canTravel("port"));
      station.hidden=!(visible&&!s.aim&&(z==="port"||z==="guild")&&canCrossStation&&Math.hypot(p.x-x,p.z-y)<Coast.spring.radius);
      if(!station.hidden)station.textContent=z==="port"?(world&&!s.story.act2Started?"前往尼布斯拉姆":"前往联合工会"):"前往南埃比斯度";
      let nearest=4.6;
      roster.forEach((n,i)=>{
        const b=bubbles[i],d=Math.hypot(n.x-p.x,n.z-p.z);
        b.hidden=!(street&&d<15&&(n!==clerk||supplies.visible(s,n)));
        if(b.hidden)return;
        if(view.visiblePin?.(n)===false){b.hidden=true;return;}
        if(d<nearest&&(n!==clerk||supplies.canTalk())){nearest=d;near=n;}
        const pt=view.screenPoint(n.x,view.ground(n.x,n.z)+2.85,n.z);
        // The interaction stays attached to this speaker in screen space.
        b.anchor=pt;
        b.classList.toggle("known",!!s.story[n.id]);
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
      const pad=visible&&!s.travel&&reach?.pad();
      landing=pad?(pad.group==="校门"?(pad.k<0?"登上"+Coast.reaches.campus.name:"返回三陆大集市"):"选择楼层 · "+pad.group):
        visible&&!s.travel&&reach?.lab?(reach.loaded?"取下砝码":"放上砝码"):"";
      facility=street&&s.running&&!s.aim&&!s.travel&&view.facilityLabel?s.court?.room:null;
      cache=street&&!facility?supplies?.nearby():null;
      receipt=street&&!facility&&!cache&&supplies?.canRead();
      if(visible&&supplies&&!document.body.classList.contains("court-focus"))supplies.afterFocus();
      talk.hidden=(!near&&!nearEvent&&!facility&&!cache&&!receipt&&!landing)||!!s.aim;
      if(landing){
        if(talk.textContent!==landing)talk.textContent=landing;
      }else if(facility){
        const label=view.facilityLabel(facility);
        if(talk.textContent!==label)talk.textContent=label;
      }else if(receipt){
        if(talk.textContent!=="读回执")talk.textContent="读回执";
      }else if(cache){
        const label=supplies.label(cache);
        if(talk.textContent!==label)talk.textContent=label;
      }else if(nearEvent){
        const st=game.worldEventStatus(nearEvent.id);
        if(st&&talk.textContent!==st.label)talk.textContent=st.label;
      }else if(near){
        const verb=(region||world?.get(near.zone))&&!near.portrait&&!hasPortrait(near.id)?"查看":"交谈";
        const label=verb+" · "+near.name;
        if(talk.textContent!==label)talk.textContent=label;
      }
      if(!visible){quietUntil=s.time+1.2;return;}
      if(reach?.active||s.dwelling?.inside){
        const room=s.dwelling?.current;
        const title=room?room.district:reach.plot.name,goal=room?room.layout.name:reach.location();
        if(quest.firstChild.textContent!==title)quest.firstChild.textContent=title;
        if(quest.lastChild.textContent!==goal)quest.lastChild.textContent=goal;
        if(!room&&(s.guide||s.goalId))game.setObjective(null);
        quietUntil=s.time+1.2;
        return;
      }
      const errand=supplies?.objective(),route=errand||task(game);
      const [title,goal,id]=route;
      if(quest.firstChild.textContent!==title||quest.lastChild.textContent!==goal){
        quest.firstChild.textContent=title;quest.lastChild.textContent=goal;
      }
      if(!s.running)return;
      const npc=npcs.find(n=>n.id===id);
      if(!errand)advice=game.advise?.(route,npc);
      game.setObjective(advice?.lead||id,advice?.lead?undefined:npc);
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
      if(grille)grille.visible=!g.canTravel("port")||!g.canTravel("guild");
    };
  }
  return {connect,passage};
})();
