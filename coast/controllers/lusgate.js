"use strict";
// The menu only keeps an itinerary for the session that opened it.
function archDirections(w,game){
  const s=game.state,T=LusgateTour;
  const choices=w.locations.map(dest=>({
    mark:dest.mark,label:dest.name,selected:dest.seal&&s.worldEvents[dest.id],
    detail:dest.seal&&s.worldEvents[dest.id]?"已拓印":dest.seal?dest.note+" · 拓印":dest.note,
    run:()=>{if(!w.travel(dest))game.news("先走到街上再出发");}
  }));
  return {heading:T.label(s),choices};
}
function archLanding(w,menu=true,game,book){
  const {p,lift}=w,{stops,names}=SunWalk,outside=SunWalk.terrain.outdoor(p.kind);
  const s=game?.state,T=LusgateTour,h=w.home,door=w.door;
  const seal=s&&(outside||p.kind==="top")&&T.near(p);
  const level=outside?0:SunWalk.findStop(p.y);
  const bell=outside&&T.chamber(p);
  const horse=outside&&s&&T.muzzle(p),local=outside&&s&&T.regular(w,SunWalk.terrain);
  const stairs=p.kind==="stairs"&&w.localStation()<0;
  const far=p.kind==="top"&&p.x>18;
  const porch=outside&&Math.abs(p.x)<5.5&&Math.abs(p.z)<19;
  const atYard=outside&&Math.hypot(p.x-146,p.z-17)<5.2;
  const atFork=outside&&Math.hypot(p.x-6.5,p.z+149)<5;
  const district=bell?"上城钟亭":p.x< -91&&p.z< -16?"西坡驿路":p.z>97&&p.x<37&&p.x>0?"蓝草马场":
    Math.hypot(p.x-7.85,p.z-92.5)<13?"守望厅前":
    Math.hypot(p.x-24,p.z-4.8)<13?"日轮广场":
    p.x>105&&p.z<36?"东拱马道":p.x< -16&&Math.abs(p.z)<16?"西侧引水廊":
    p.z< -26?"上城老街":p.z>17&&p.z<70&&Math.abs(p.x)<19?"鞍具工坊街":
    p.kind==="meadow"&&Math.abs(p.x)>43?"蓝草丘陵":"蓝草坡街";
  const title=h?h.name:p.on&&!lift.open?"西拱升降台":porch?"日轮大拱":outside?district:
    far&&p.x>118?"守望者驻地":stairs?"西拱环梯":names[level]||"日轮大拱";
  const choices=[];
  const add=(mark,label,run,page)=>choices.push({mark,label,run,page});
  const here=!stairs&&!far&&(!outside||porch);
  let prompt="",status="",heading=title,icon="stairs";
  if(p.on&&!lift.open){
    const phase=lift.phase==="closing"?"关门":lift.phase==="opening"?"到站开门":
      lift.velocity>0?"上行":"下行";
    status=phase+" · "+(lift.destination+1)+"F "+names[lift.destination];
  }else if(w.mode){
    if(w.mode==="board"){
      prompt=w.waiting?"等候升降台 · 取消":"前往升降台 · 取消";
      if(w.destination>=0)status="前往 "+(w.destination+1)+"F "+names[w.destination];
      if(w.waiting)status="呼梯中 · "+(level+1)+"F "+names[level];
    }else if(w.mode==="visit"||w.mode==="leave-home"&&!w.target||w.mode==="walk-to"){
      prompt="";
    }else prompt=w.mode==="leave"?"走出升降台 · 取消":"停止引路";
    if(menu&&prompt)add("停",prompt,w.cancel);
  }else if(h){
    const q=h.role!=="home"&&h.pieces.find(piece=>piece.action);
    if(q){
      const chart=q.action==="chart",close=w.fitting===q;
      const delivery=h.role==="hall"&&T.complete(s)&&!s.worldEvents[T.reward];
      const taken=h.role==="saddler"&&s.worldEvents[T.supply(h)];
      const label=chart?(delivery?"交回巡路图":"查看地图桌"):(taken?"工坊补给已领":"领取工坊补给");
      prompt=close?label:h.name+" · 屋内";
      icon=chart?"read":"chest";
      if(menu){
        if(taken)add("引","找下一处地标",null,"guide");
        else if(!close)add("往",chart?"走近地图桌":"走近鞍具台",()=>w.toFitting(q));
        else if(!chart||delivery)add(chart?"图":"领",label,()=>T.use(game,w,h,q,book));
        if(chart&&close)add("引","查阅地图 · "+T.label(s),null,"guide");
      }
    }else if(h.doors.some(d=>Math.hypot(p.x-d.x,p.z-d.z)<1.9)){
      prompt="选择出口";icon="inspect";
    }
    if(menu)for(const d of h.doors)add("出",h.doors.length===1?"回到厅前":"出门 · "+(d.index===0?"左门":"右门"),()=>w.leaveHome(d.index));
  }else if(seal&&!s.worldEvents[seal.id]){
    prompt="拓印 · "+seal.name;icon="altar";
    if(menu)add("印",prompt,()=>T.impression(game,w,seal));
  }else if(bell){
    const ringing=s&&s.time-w.chime<1.37;
    prompt=ringing?"钟声回荡":"敲响铜钟";icon="altar";
    if(menu&&!ringing)add("钟",prompt,()=>T.ring(game,w));
  }else if(door){
    prompt="进入 · "+door.home.name;icon=door.home.role==="charts"||door.home.role==="hall"?"read":"inspect";
    if(menu)add("进",prompt,()=>w.visit(door));
  }else if(horse&&s.time-w.feed.at>=2.8){
    prompt="喂马 · 蓝草";icon="inspect";
    if(menu)add("马",prompt,()=>T.feed(game,w,horse));
  }else if(local&&!porch){
    prompt="问路 · "+local.name;icon="talk";heading=local.name+" · 去哪儿？";
    if(menu){
      for(const id of local.stops){
        const dest=w.locations.find(a=>a.id===id);
        add(dest.mark,"去"+dest.name,()=>{if(!w.travel(dest))game.news("先走到街上再出发");});
      }
      add("引","其他街区",null,"guide");
    }
  }else if(outside&&!porch){
    if(atYard||atFork){
      prompt=atFork?"上城岔路":"东拱马道";icon="stairs";
      if(menu){
        add("上","沿马道去守望者驻地",()=>w.travel(w.locations.find(q=>q.seal?.high)));
        add("引","其他街区",null,"guide");
      }
    }
  }else{
    prompt=here?"升降台 · 选择楼层":stairs?"沿环梯行走":far?"日轮巡道":"城内引路";
    if(menu){
      if(here){
        heading=(level+1)+"F · "+names[level];
        for(let k=stops.length-1;k>=0;k--){
          if(k!==level)add((k+1)+"F",names[k]+" · "+stops[k].toFixed(1)+" 米",()=>w.rideTo(k));
          else if(p.on)add((k+1)+"F","走出升降台 · "+names[k],w.exit);
        }
      }
      if(!p.on){
        if(!stairs&&!far){
          const docked=lift.open&&lift.station===level;
          add("◇",outside?"前往升降台":docked?"走上升降台":"呼梯并登台",w.enter);
        }
        if(!outside&&level===3&&!stairs)add("↔",p.x>146?"返回西拱墩":"沿巡道东行",w.cross);
        if(!far&&level!==3)add("↑","沿环梯上行",()=>w.climb(1));
        if(!far&&p.y>.1&&!outside)add("↓","沿环梯下行",()=>w.climb(-1));
        if(!stairs&&(level===1||level===2)&&p.x<=4.55)add("◈","走到望城窗前",w.lookout);
        if(p.kind==="top"&&p.x>=118){
          add("坡","沿马道下至马院",()=>w.descend());
          add("街","半山转入上城老街",()=>w.descend(true));
        }
      }
    }
  }
  const priority=bell||!!h||!!door||!!seal&&!s.worldEvents[seal.id]||
    !!horse&&s.time-w.feed.at>=2.8||!!w.mode;
  return {title,heading,prompt,choices,status,icon,priority,outside};
}

// These offsets separate the six clustered labels on phone screens. Their
// leader lines end at surveyed coordinates, including the upper bridge.
function archStreetMap(w,rows,choices){
  const region=GrandeWorld.get("lusgate");
  const pins={
    brief:[43,80],"lu-seal-field":[66,87],shop:[57,68],charts:[34,60],
    spring:[66,48],pier:[47,40],"lu-seal-spring":[15,42],"lu-seal-court":[42,14],
    yard:[88,63],"lu-seal-watch":[87,36],chime:[62,9],valley:[13,16]
  };
  const node=(type,cls,text)=>{
    const e=document.createElement(type);
    if(cls)e.className=cls;
    if(text)e.textContent=text;
    return e;
  };
  const place=(e,[x,z])=>{e.style.left=x+"%";e.style.top=z+"%";};
  const vector=(type,attrs)=>{
    const e=document.createElementNS("http://www.w3.org/2000/svg",type);
    for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
    return e;
  };
  const figure=node("figure"),image=node("img"),spot=node("i","here");
  figure.id="lu-city-plan";
  figure.setAttribute("aria-label","卢斯盖特步行图");
  image.alt="俯瞰卢斯盖特，从南坡马场沿主街上行至钟亭";
  image.draggable=false;
  spot.title="所在位置";
  place(spot,region.project(w.p));
  const drawing=vector("svg",{viewBox:"0 0 100 100",preserveAspectRatio:"none","aria-hidden":"true"});
  const road=vector("polyline",{class:"path"}),edge=vector("polyline",{class:"outline"});
  const info=node("figcaption"),name=node("strong"),hint=node("small");
  info.append(name,hint);
  figure.append(image,drawing,spot,info);
  drawing.append(edge,road);
  region.art().then(uri=>{image.src=uri}).catch(()=>{image.remove()});
  const places=w.locations.map((dest,i)=>{
    const row=rows[i],pin=node("button",choices[i].selected?"collected":"",dest.mark);
    const [x1,y1]=region.project({...dest,y:dest.seal?.y});
    const [x2,y2]=pins[dest.id]||[x1,y1];
    const leader=vector("line",{x1,y1,x2,y2});
    pin.type="button";pin.title=dest.name;pin.dataset.site=dest.id;
    pin.setAttribute("aria-label","引路至"+dest.name);
    pin.tabIndex=-1; // The list offers the same controls in keyboard order.
    place(pin,[x2,y2]);drawing.append(leader);figure.append(pin);
    return {row,pin,leader,dest};
  });
  let current=null;
  function preview(item){
    if(item===current)return;
    current=item;
    for(const q of places)for(const e of [q.pin,q.row,q.leader])e.classList.toggle("lit",q===item);
    const {dest}=item;
    const path=w.preview(dest);
    let distance=0,a=w.p;
    for(const q of path||[]){
      distance+=Math.hypot(q.x-a.x,q.z-a.z);
      a=q;
    }
    const line=path?[w.p,...path].map(p=>region.project(p).join(",")).join(" "):"";
    for(const e of [edge,road])e.setAttribute("points",line);
    name.textContent=dest.name;
    hint.textContent=!path?"请先回到街上":distance<1.5?"已抵达":"沿街约 "+Math.round(distance)+" 米";
  }
  for(const item of places){
    item.pin.onclick=()=>item.row.click();
    for(const target of [item.pin,item.row]){
      target.onpointerenter=()=>preview(item);
      target.onfocus=()=>preview(item);
    }
  }
  preview(places.find((q,i)=>q.dest.seal&&!choices[i].selected)||places[0]);
  return figure;
}
