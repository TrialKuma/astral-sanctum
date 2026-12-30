"use strict";

// Read the active hero on every open. A receipt describes a grant that the
// campaign already saved. Neither switching pages nor closing it can pay twice.
function createCoastFieldBook({session,redraw,atlas}){
  const by=id=>document.getElementById(id),dialog=by("field-book");
  const content=by("book-body"),footer=dialog.querySelector("footer"),heading=by("book-heading");
  const tabs=dialog.querySelectorAll("nav button");
  const icon=kind=>{
    const el=document.createElement("i");
    el.className="field-icon";el.dataset.icon=kind;
    el.setAttribute("aria-hidden","true");return el;
  };
  function node(tag,cls,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    return el;
  }
  function button(label,handler,primary=false){
    const el=node("button",primary?"primary":"",label);
    el.type="button";el.onclick=handler;footer.append(el);return el;
  }
  function caption(title,note){
    const bar=node("div","book-caption");
    bar.append(node("b","",title));
    if(note)bar.append(node("small","",note));
    content.append(bar);
  }
  function goods(items,receipt=false){
    const list=node("ul","book-goods");
    for(const [id,qty] of items){
      const row=node("li"),image=node("div","book-image");
      image.innerHTML=GrandeInsignia.material(id);
      const name=GrandeProgression.money[id];
      row.append(image,node("span","",name),node("strong","",receipt?"+"+qty:"×"+qty));
      list.append(row);
    }
    content.append(list);
  }
  function inventory(game){
    const s=game.state;
    const entries=Object.keys(GrandeProgression.money).filter(k=>s.materials[k]>0).map(k=>[k,s.materials[k]]);
    const marks=game.catalogue.rift.skills.filter((sk,i)=>s.imprints[sk.id]&&!s.unlockedSkills[i]);
    caption(game.catalogue.campaign.title,"持有材料");
    if(entries.length)goods(entries);
    else content.append(node("p","book-empty","还没有材料。可从补给箱和精英敌人处获得。"));
    if(marks.length){
      caption("待共鸣","可在技能卡册中查看");
      const list=node("ul","book-goods");
      for(const sk of marks){
        const row=node("li"),image=node("div","book-image");
        image.innerHTML=GrandeInsignia.portrait(sk.id);
        row.append(image,node("span","",sk.name));list.append(row);
      }
      content.append(list);
    }
  }
  // A chapter may reference the destination's last boss while the next
  // action is simply to travel. Preview that district, never warp from here.
  const routeMap=by("route-map"),journalButton=by("journal-open");
  let destination,preview;
  function remote(game,id){
    const home=game.catalogue.world.bySite.get(id)?.home;
    return home&&home!==game.zone()?home:null;
  }
  const regionName=(game,id)=>id==="guild"?"联合工会":game.catalogue.world.byId.get(id)?.name;
  function showRegion(game,id){
    const next=game.state.tracking&&id?remote(game,id):null;
    if(destination!==next){
      destination=next;
      if(next)routeMap.setAttribute("aria-label","在地图上查看"+regionName(game,next));
    }
    routeMap.hidden=!next||!!game.state.aim||!!game.state.travel||game.state.fallenAt!=null;
    return !!next;
  }
  function viewRegion(id){
    session.setMode(true,true);
    atlas.restore(id);
  }
  routeMap.onclick=()=>{
    if(destination&&!routeMap.hidden&&session.current().state.running)viewRegion(destination);
  };
  const list=by("mission-list"),first=by("main-task");
  const rows=game=>Prologue.tasks?.(game)||[{key:"story",route:Prologue.task(game)}];
  const isPinned=(s,key)=>s.tracking&&(s.trackedTask||"story")===key;
  function pin(s,key){
    s.trackedTask=key;
    s.tracking=!!key;
    journalButton.classList.toggle("pinned",!!key);
  }
  function describe(game,row){
    const id=row.route[2],world=game.catalogue.world;
    const other=remote(game,id),npc=Prologue.npcs.find(a=>a.id===id);
    const site=world.bySite.get(id);
    const live=site&&game.state.mobs.find(m=>m.site.id===id&&!m.dead);
    const waiting=site&&!other&&!live;
    const home=other||npc?.zone||game.zone();
    const kind=other?"warp":site?"battle":npc?"talk":row.icon||"quest";
    return {id,other,live,waiting,home,kind};
  }
  function choose(key){
    const game=session.current(),s=game.state;
    if(!s.running||s.travel||s.aim||s.fallenAt!=null||session.atlas||session.gmOpen)return;
    const row=rows(game).find(r=>r.key===key);
    if(!row)return open("quest");
    const {id,waiting}=describe(game,row);
    if(isPinned(s,key))pin(s,null);
    else if(!id||waiting)return open("quest");
    else pin(s,key);
    redraw(true);
  }
  let previousState,lastStamp;
  function syncTasks(game,location){
    const s=game.state;
    const tasks=location?[{key:"room",icon:"stairs",route:location}]:rows(game);
    const selected=tasks.find(task=>isPinned(s,task.key));
    if(!location&&s.tracking&&!selected)pin(s,null);
    const stamp=tasks.map(t=>[t.key,t.icon,...t.route].join("|")).join("\n")+"/"+selected?.key;
    if(s!==previousState||stamp!==lastStamp){
      lastStamp=stamp;previousState=s;
      const entries=tasks.map(({key,icon:kind,route:[title,goal]},i)=>{
        const row=i?node("button","mission-row"):first;
        row.type="button";
        if(i)row.append(icon(kind||"quest"),node("b"),node("span"));
        row.dataset.task=key;
        const mark=row.children[0];
        if(mark)mark.dataset.icon=kind||"quest";
        (i?row.children[1]:by("quest-title")).textContent=title;
        (i?row.children[2]:by("quest-goal")).textContent=goal;
        const active=key===selected?.key;
        row.classList.toggle("pinned",active);
        row.setAttribute("aria-pressed",String(active));
        const verb=location?"查看任务":active?"取消定位":"定位";
        row.setAttribute("aria-label",verb+"，"+title+"，"+goal);
        row.title=verb+" · "+goal;
        row.onclick=e=>{
          if(e?.detail)row.blur();
          choose(key);
        };
        return row;
      });
      // Retain the visible order while changing direction. An updated count
      // must not scroll a long list back to the first row.
      const top=list.scrollTop;
      list.replaceChildren(...entries);
      list.scrollTop=top;
      journalButton.setAttribute("aria-label",location?"打开任务列表":"任务列表，共 "+entries.length+" 项");
      journalButton.classList.toggle("pinned",!!s.tracking);
    }
    return selected||tasks[0];
  }
  function journal(game){
    const s=game.state,tasks=rows(game);
    const location=s.dwelling?.inside?s.dwelling.current.layout.name:s.reach?.active?s.reach.location():null;
    const local=game.supplies?.objective(),multiple=tasks.length>1;
    caption("进行中",multiple?tasks.length+" 项":regionName(game,describe(game,tasks[0]).home));
    for(const row of tasks){
      const [title,goal]=row.route;
      const {id,other,waiting,live,kind}=describe(game,row);
      const card=node("section","book-task"),copy=node("div"),active=isPinned(s,row.key);
      card.classList.toggle("pinned",!!active);
      copy.append(node("h3","",title),node("p","",goal));
      let note="";
      if(other)note=game.canTravel(other)?"在地图上选择折跃":"尚未开放折跃";
      else if(waiting)note="等待目标刷新";
      else if(row.point)note=row.point.name;
      else if(live&&!goal.includes(live.site.name))note=live.site.name;
      if(note)copy.append(node("small","",note));
      card.append(icon(kind),copy);
      content.append(card);
      const handle=(on,map=false)=>{
        if(map)preview=other;
        pin(s,on?row.key:null);
        dialog.close();
      };
      if(multiple){
        if(!active&&(!id||waiting))continue;
        const action=node("button","track-task",active?"取消定位":other?"查看地图":"定位");
        action.type="button";action.setAttribute("aria-pressed",String(!!active));
        action.onclick=()=>handle(!active,!active&&!!other);
        card.append(action);
      }else{
        if(active)button("取消定位",()=>handle(false));
        if(other)button("查看地图",()=>handle(true,true),true).prepend(icon("warp"));
        else if(!active){
          if(id&&!waiting)button("定位",()=>handle(true),true).prepend(icon("quest"));
          else button("返回",()=>dialog.close(),true);
        }
      }
    }
    if(multiple)button("返回",()=>dialog.close(),true);
    if(local&&!tasks.some(t=>t.route[0]===local[0])){
      caption("院内",local[0]);
      content.append(node("p","book-local",local[1]));
    }
    if(location||local)content.append(node("p","book-note",(location?location+" · ":"")+"离开建筑后显示户外方向"));
  }
  function receipt({name,items}){
    const title=node("h3","loot-source",name);
    title.prepend(icon("chest"));content.append(title);
    goods(Object.entries(items),true);
    button("查看背包",()=>open("bag"));
    button("收下",()=>dialog.close(),true);
  }
  let release;
  function open(page,award){
    const game=session.current(),s=game.state;
    if(!dialog.open&&(!s.running||s.travel||s.fallenAt!=null||session.atlas||session.gmOpen))return;
    release??=session.pause();
    dialog.dataset.page=page;
    heading.textContent=page==="loot"?"获得物品":page==="bag"?"背包":"任务";
    for(const tab of tabs)tab.setAttribute("aria-pressed",String(tab.dataset.page===page));
    content.replaceChildren();footer.replaceChildren();
    if(page==="bag")inventory(game);
    else if(page==="loot")receipt(award);
    else journal(game);
    if(!dialog.open)dialog.showModal();
    content.scrollTop=0;
    (page==="loot"?footer.lastElementChild:by("book-close")).focus({preventScroll:true});
  }
  for(const tab of tabs)tab.onclick=()=>open(tab.dataset.page);
  by("bag-open").onclick=()=>open("bag");
  journalButton.onclick=()=>open("quest");
  by("book-close").onclick=()=>dialog.close();
  dialog.onclick=e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  };
  dialog.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
    const key=e.key.toLowerCase();
    if(key!=="b"&&key!=="l")return;
    e.stopPropagation();e.preventDefault();
    const next=key==="b"?"bag":"quest";
    if(dialog.dataset.page===next)dialog.close();else open(next);
  };
  dialog.onclose=()=>{
    if(dialog.open)return;
    release?.();release=null;
    if(preview){
      const id=preview;preview=null;
      viewRegion(id);
    }else by("terrain").focus({preventScroll:true});
    redraw(true);
  };
  return {open,showRegion,syncTasks,loot:(name,items)=>open("loot",{name,items}),get isOpen(){return dialog.open;}};
}