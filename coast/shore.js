"use strict";

const TideMarks=window.GrandeInsignia;

// The weapon chooses a hit target. Visibility instead belongs to the encounter,
// including a wounded enemy on its way back and the nearest live opponent.
function nearestOpponent(game,p){
  let nearest,range=14*14;
  for(const m of game.state.mobs){
    if(m.site.resource)continue;
    const d=(m.x-p.x)**2+(m.z-p.z)**2;
    if(d<=range&&game.available(m)){nearest=m;range=d;}
  }
  return nearest;
}
function keepVitals(m,nearest){
  return m===nearest||!!m.warn||m.aggressive||m.hp<m.maxHp||m.red>0||m.broken>0;
}

// A projected head can be above the viewport while the body is still visible.
// Use both ends of the body and never run a protected pin through clutter culling.
function visibleBody(head,foot,w,h,pad){
  return Math.max(head.x,foot.x)>=-pad&&Math.min(head.x,foot.x)<=w+pad&&
    Math.max(head.y,foot.y)>=0&&Math.min(head.y,foot.y)<=h;
}

// Find the first free space above a pin in this column. At the top of the
// screen keep the bars just below the fixed controls instead of clipping them.
function clearPin(x,end,half,above,below,boxes,ceiling,bottom){
  let y=Math.min(bottom-below,end);
  const blocked=(b,y)=>Math.abs(x-b[0])<half+b[2]&&y+below>b[1]-b[3]&&y-above<b[1]+b[3];
  for(let i=0;i<boxes.length;i++){
    const b=boxes.find(b=>blocked(b,y));
    if(!b)break;
    y=b[1]-b[3]-below;
  }
  if(y>=ceiling+above)return y;
  y=ceiling+above;
  for(let i=0;i<boxes.length;i++){
    const b=boxes.find(b=>blocked(b,y));
    if(!b)break;
    y=b[1]+b[3]+above;
  }
  return Math.min(y,bottom-below);
}

// All labels and numbers use CSS pixels in the canvas' own coordinate system.
function makeShoreHUD(view){
  const by=id=>document.getElementById(id),layer=by("field-labels"),pins=new Map();
  const project=(m,h)=>view.screenPoint(m.x,view.ground(m.x,m.z)+h,m.z);
  const timers=new Map(),dots=new Map(),locals=by("play-hud").getElementsByClassName("npc");
  const metal=a=>a.id==="east-pack"?"东湾岩钢":a.id==="market"?"西市印芯":"星纹锻材";
  const status={bronze:"韧",gale:"珠",pearl:"暴击",fault:"弱",echo:"破",ember:"超",
    mana:"魔力",focus:"击溃",keen:"暴击",dodge:"闪避",guard:"格挡",resist:"抗性",swift:"移速"};
  function landmarks(g,top,dock,head,w){
    const s=g.state,p=s.player,blocked=!s.running||s.aim||s.travel||g.inCombat();
    const placed=[];
    const place=(id,a,h)=>{
      const btn=by(id);btn.hidden=blocked||!a;
      if(btn.hidden)return;
      const pt=project(a,h);
      const x=Math.min(w-32,Math.max(32,Math.round(pt.x)));
      // World buttons stay above the crystal/anvil, clear of both lines of player HP.
      let y=Math.round(pt.y)-3;
      if(Math.abs(x-head.x)<80)y=Math.min(y,Math.floor(head.y)-39);
      for(const v of placed)if(Math.abs(x-v.x)<62&&Math.abs(y-v.y)<36)y=v.y-37;
      y=Math.max(top+25,y);placed.push({x,y});
      btn.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-100%)";
      dock.push([x,y-15,33,15]);
    };
    place("beacon-use",Coast.waypoints.find(a=>s.beacons[a.id]&&Math.hypot(p.x-a.x,p.z-a.z)<2.35),4.38);
    place("forge-use",g.nearForge(),2.42);
    // Two neighbours may share the same counter. Keep both nameplates
    // selectable and let the pointer follow the NPC, even if its label shifts.
    const labels=[];
    for(const b of locals){
      if(b.hidden||!b.anchor)continue;
      const ax=Math.round(b.anchor.x),ay=Math.round(b.anchor.y);
      if(ax<0||ax>w||ay<top||ay>layer.clientHeight){b.style.visibility="hidden";continue;}
      b.style.visibility="";
      const half=22+Math.ceil(b.textContent.length*5.8);
      labels.push({b,ax,ay,half,x:Math.max(half+4,Math.min(w-half-4,ax))});
    }
    labels.sort((a,b)=>a.ax-b.ax);
    for(let i=1;i<labels.length;i++){
      const a=labels[i-1],b=labels[i],gap=a.half+b.half+4;
      if(Math.abs(a.ay-b.ay)>36||b.x-a.x>=gap||2*gap+4>w)continue;
      const left=Math.max(a.half+4,Math.min(w-b.half-gap-4,Math.round((a.ax+b.ax-gap)*.5)));
      if(left<=a.ax+a.half-9&&left+gap>=b.ax-b.half+9){a.x=left;b.x=left+gap;}
    }
    for(const {b,ax,ay,half,x} of labels){
      let y=ay;
      if(Math.abs(x-head.x)<half+53&&y>head.y-34&&y<head.y+32)y=Math.floor(head.y)-35;
      for(const v of placed){
        if(Math.abs(x-v.x)<half+(v.half||34)&&y>v.y-35&&y<v.y+34)y=v.y-36;
      }
      y=clearPin(x,y,half,25,6,dock,top,layer.clientHeight);
      placed.push({x,y,half});
      b.style.setProperty("--pin-shift",Math.max(-half+10,Math.min(half-10,ax-x))+"px");
      b.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-100%)";
      dock.push([x,y-12,half,14]);
    }
    const info=by("resonate-use"),pick=Rift.order.find(i=>s.imprints[Rift.skills[i].id]&&!s.unlockedSkills[i]);
    info.hidden=!!(blocked||pick===undefined);
    if(!info.hidden){info.dataset.card=pick;put(info,"共鸣 · "+Rift.skills[pick].name);}
  }
  function anchorDots(m,base,w,h,top,dock){
    if(!base){if(dots.has(m)){dots.get(m).remove();dots.delete(m);}return;}
    let el=dots.get(m);
    if(!el){
      el=document.createElement("span");el.dataset.uses=m.site.id;el.className="site-dots";
      layer.append(el);dots.set(m,el);
    }
    const x=Math.round(base.x),y=Math.round(base.y)+(m.dead&&m.remaining?22:9);
    el.hidden=x<14||x>w-14||y<top||y>h-8||dock.some(([ox,oy,a,b])=>Math.abs(x-ox)<a+14&&Math.abs(y-oy)<b+4);
    if(el.hidden)return;
    const key=m.remaining+"/"+m.site.charges;
    if(el.dataset.daily!==key){
      el.dataset.daily=key;
      el.innerHTML="<i></i>".repeat(m.remaining)+"<i class=spent></i>".repeat(m.site.charges-m.remaining);
      el.setAttribute("aria-label",m.site.name+" 今日剩余 "+key);
    }
    el.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-50%)";
  }
  // Cache actual button bounds in field coordinates. A single equipped skill
  // leaves the rest of the arc available to reward labels and damage numbers.
  let lastDock="",zones=[];
  function dockBounds(w,h){
    const bar=by("skillbar"),arm=by("weapon");
    const quest=by("quest");
    const key=[w,h,bar.dataset.equipped,arm.hidden,quest.hidden,quest.textContent].join("/");
    if(key===lastDock)return zones;
    const frame=layer.getBoundingClientRect();
    const controls=[...bar.querySelectorAll("button:not([hidden])")];
    if(!arm.hidden)controls.push(arm);
    controls.push(by("tools"));
    if(!quest.hidden)controls.push(quest);
    zones=[];
    for(const el of controls){
      const box=el.getBoundingClientRect();
      if(box.width)zones.push([box.left-frame.left+box.width/2,box.top-frame.top+box.height/2,
        box.width/2+3,box.height/2+(el===arm?0:10)]);
    }
    if(controls.length===zones.length)lastDock=key;
    return zones;
  }
  const head={rat:1.1,thug:2.15,hound:1.72,clock:2.25,guard:2.48,rift:2.47,crate:1.73,barrel:1.6,amethyst:1.74,lamp:3.14,canister:1.85,stag:3.02,crab:1.88,bellcrab:2.15,ray:2.1,brute:2.87,snail:2.03,keeper:3.5,skipper:2.7,warden:3.97,tree:3.77,crystal:2.35};
  const badge={
    salt:["#ffda80","M2 17l6-6-2-2 2-2 2 2 5-6 5-1-1 5-7 5 2 2-2 2-2-2-6 6z"],
    bud:["#ff918a","M11 20 3 12C-4 4 6-2 11 5 16-2 26 4 19 12Z"],
    dew:["#7af6e5","M11 1C8 6 4 10 4 13a7 7 0 0 0 14 0C18 10 14 6 11 1Z M10 9h2v3h3v2h-3v3h-2v-3H7v-2h3Z"]
  };
  function prize(g,m){
    const a=m.site,i=a.unlockSkill;
    const extra=a.weapon&&!g.ownsWeapon(a.weapon)?metal(a):"";
    if(i!==undefined&&!g.state.unlockedSkills[i])
      return Rift.skills[i].name+" · 源质核"+(extra?" / "+extra:"");
    if(extra)return extra;
    if(a.seal&&!g.state.defeated[a.id])return "通行印记";
    if(a.type==="warden")return "群岛升阶";
    const {qty}=g.reward(m);
    if(!qty&&a.isBoss&&a.home==="north-ebisdo")return "高阶武器改造核心 · 深海术式残卷";
    if(!qty)return a.isBoss||a.leader?"源质核 · 残卷 · 锻材":"区域讨伐";
    return [g.gainLabel(a.loot,qty),g.tagGain(a.loot,qty)].filter(Boolean).join(" · ");
  }
  function make(hero,site){
    const node=document.createElement("div");
    node.className=hero?"vessel pilot":site.isBoss?"vessel boss":site.resource?"vessel resource":"vessel";
    node.innerHTML="<strong></strong><div><span class='echo'></span><i></i><b></b></div><em><i></i></em><small></small>";
    layer.append(node);
    const pin={node,echo:node.querySelector(".echo"),prize:node.children[0],hp:node.querySelector("div i"),count:node.querySelector("b"),
      extra:node.children[2],label:node.lastElementChild};
    if(site&&!site.resource){
      pin.prize.insertAdjacentHTML("afterend",'<span class="crest-anchor">'+TideMarks.crest(site.element)+'</span>');
      pin.crest=node.querySelector(".sigil");
    }
    return pin;
  }
  const hero=make(true);
  const track=(el,x,y)=>{el.style.transform="translate("+Math.round(x)+"px,"+Math.round(y)+"px) translate(-50%,-100%)";};
  const fill=(el,x)=>{el.style.transform="scaleX("+Math.min(1,Math.max(0,x))+")";};
  const put=(el,s)=>{if(el.textContent!==s)el.textContent=s;};
  function health(pin,fraction){
    fill(pin.hp,fraction);
    // One CSS transition on damage, no lag on healing, spawn or a reset.
    if(fraction===pin.lastHp)return;
    pin.echo.style.transitionDuration=fraction<pin.lastHp?"250ms":"0ms";
    fill(pin.echo,fraction);
    pin.lastHp=fraction;
  }
  // When a point has been harvested or the player walks beyond a bend,
  // keep bearings to two distinct live sites without drawing duplicate packs.
  const bearings=[];
  function neighbours(game,seen,w,h){
    const need=window.Grande&&w<h?Math.max(0,2-seen.size):0;
    const candidates=[];
    if(need){
      const {player:p,mobs}=game.state,area=game.zone();
      const used=new Set([...seen].map(m=>m.site.id));
      for(const m of mobs){
        if(m.site.home!==area||used.has(m.site.id)||!game.available(m))continue;
        const dx=m.x-p.x,dz=m.z-p.z,d=dx*dx+dz*dz;
        if(d<1||candidates.length===need&&d>=candidates[need-1].d)continue;
        used.add(m.site.id);
        candidates.push({dx,dz,d,m});
        candidates.sort((a,b)=>a.d-b.d);
        if(candidates.length>need)candidates.pop();
      }
    }
    for(let j=0;j<Math.max(candidates.length,bearings.length);j++){
      let tag=bearings[j];
      if(!tag){
        tag=document.createElement("span");tag.className="nearby-site";
        tag.innerHTML="<i>➤</i><b></b>";
        tag.style.bottom=(17+j*28)+"px";
        layer.append(tag);bearings.push(tag);
      }
      tag.hidden=!candidates[j];
      if(tag.hidden)continue;
      const {dx,dz,d,m}=candidates[j],a=m.site;
      const name=a.leader||a.isBoss?a.name.split("·").pop().trim():status[a.loot]||Coast.resources[a.loot].name;
      tag.firstElementChild.style.transform="rotate("+view.bearing(dx,dz)+"rad)";
      put(tag.lastElementChild,name+" "+Math.ceil(Math.sqrt(d))+" m");
    }
  }
  function field(game){
    const s=game.state,p=s.player,w=layer.clientWidth,h=layer.clientHeight;
    if(!w||!h)return;
    const tiny=h<295,spell=s.aim&&!s.aim.cancel?Rift.skills[s.aim.i]:null;
    const anchor=project(p,0),stat=game.stats();
    const hp=Math.max(1,Math.floor(p.hp+1e-6));
    put(hero.count,hp+" / "+Math.max(1,Math.floor(stat.maxHp+1e-6)));
    hero.node.classList.toggle("low",p.hp/stat.maxHp<.31);
    health(hero,p.hp/stat.maxHp);
    hero.prize.hidden=hero.extra.hidden=hero.label.hidden=true;
    hero.node.classList.toggle("barrier",p.barrierTime>0);
    // The 4.2 m forward shot crosses an overhead player bar. Reserve a
    // fixed strip below the feet so aiming never moves the health readout.
    const feet=anchor.y,headY=project(p,2.65).y-7;
    anchor.y=feet+36;
    track(hero.node,anchor.x,anchor.y);
    const nearest=nearestOpponent(game,p),target=game.target(),list=[],seen=new Set();
    const top=tiny?29:h<500?41:56,now=performance.now()*.001;
    const height=Math.max(18,feet-project(p,2.78).y);
    const px=view.screenPoint(p.x+1,view.ground(p.x,p.z),p.z).x-anchor.x;
    const dock=dockBounds(w,h).slice();
    dock.push([anchor.x,anchor.y-12,50,16]);
    landmarks(game,top,dock,{x:anchor.x,y:headY},w);
    const rectangles=[...dock,
      [anchor.x,feet-height/2,Math.max(19,px*.86),height/2+6]];
    for(const set of [timers,dots]){
      if(set.size&&!s.mobs.includes(set.keys().next().value)){for(const el of set.values())el.remove();set.clear();}
    }
    for(const m of s.mobs){
      // A pack pays once. Show the target's HP or that of a living neighbour.
      const dx=m.x-p.x,dz=m.z-p.z,dist2=dx*dx+dz*dz;
      if(!m.member){
        const remaining=s.cooldowns[m.site.id]-s.time;
        const close=(m.site.x-p.x)**2+(m.site.z-p.z)**2<28*28;
        if(close||dots.has(m))anchorDots(m,close&&m.site.charges&&!m.comboDummy?project(m.site,.05):null,w,h,top,rectangles);
        // Keep the clock anchored. A physical reward on the pedestal gets the foreground until collected.
        const coveredByLoot=m.dead&&close&&s.drops.some(d=>d.kind&&Math.hypot(d.x-m.site.x,d.z-m.site.z)<2.1);
        if(m.dead&&m.remaining&&remaining>0&&close&&!coveredByLoot){
          let timer=timers.get(m);
          if(!timer){
            timer=document.createElement("span");timer.className="recharge";layer.append(timer);timers.set(m,timer);
          }
          const v=project(m.site,.16),seconds=Math.ceil(remaining);
          // Stay on the spawn point, even while the player crosses it.
          timer.classList.toggle("covered",Math.abs(v.x-anchor.x)<22&&v.y<feet+9&&v.y>headY-8);
          timer.hidden=v.x<12||v.x>w-12||v.y<top||v.y>h-12||
            Math.abs(v.x-anchor.x)<68&&Math.abs(v.y-anchor.y+12)<27||
            dock.some(([x,y,b,c])=>Math.abs(x-v.x)<b+18&&Math.abs(y-v.y)<c+13);
          timer.style.transform="translate("+v.x+"px,"+v.y+"px) translate(-50%,-50%)";
          timer.style.setProperty("--progress",(1-remaining/(m.remaining?m.site.recharge:m.site.respawn))*360+"deg");
          put(timer,Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0"));
          continue;
        }
        if(timers.has(m)){timers.get(m).remove();timers.delete(m);}
      }
      const priority=keepVitals(m,nearest)||m===target;
      if((!priority&&dist2>38*38)||!game.available(m))continue;
      if(m.group){
        const face=target?.group===m.group?target:nearest?.group===m.group?nearest:m.group.find(b=>!b.dead);
        if(m!==face)continue;
      }
      const a=m.site,fixed=a.resource&&a.home==="guild";
      const h0=(head[a.skin]||head[a.kind]||2.5)*(fixed?1:a.size);
      const vitals=window.GrandeRegion?.combat?.vitals?.(m);
      const pt=project(m,vitals?.labelHeight??a.labelHeight??(h0+(fixed ? .09 : .23)));
      if(priority){
        if(!visibleBody(pt,project(m,0),w,h,Math.max(4,px*a.size*.6)))continue;
      }else{
        if(w<960&&pt.y<top+(s.guide?104:74))continue;
        if(pt.x<20||pt.x>w-20||pt.y<top+16||pt.y>h-(tiny?42:h<500?65:105))continue;
        if(dock.some(([x,y,b,c])=>Math.abs(x-pt.x)<b+(a.resource?34:58)&&Math.abs(y-(pt.y-22))<c+21))continue;
      }
      // Keep the order stable across weapon swaps and target changes.
      list.push({m,a,pt,vitals,priority,order:priority?-1:dist2});
    }
    for(const {m,a,pt,vitals,priority} of list.sort((l,r)=>l.order-r.order)){
      if(!pins.has(m))pins.set(m,make(false,a));
      const t=pins.get(m),el=t.node;
      el.dataset.mob=a.id;
      if(t.crest){
        if(t.crest.dataset.element!==a.element){
          const anchor=t.crest.parentNode;
          anchor.innerHTML=TideMarks.crest(a.element);
          t.crest=anchor.firstElementChild;t.factor=null;
        }
        const factor=Rift.affinity(stat,spell,a.element);
        if(factor!==t.factor){
          t.factor=factor;
          const mark=factor>1?"up":factor<1?"down":"";
          if(mark)t.crest.dataset.advantage=mark;
          else delete t.crest.dataset.advantage;
          t.crest.setAttribute("aria-label",(Rift.elements[a.element]||"无属性")+(mark?mark==="up"?" · 克制":" · 抵抗":""));
        }
      }
      const {qty}=game.reward(m),skill=!s.unlockedSkills[a.unlockSkill]&&Rift.skills[a.unlockSkill];
      const arm=a.weapon&&!game.ownsWeapon(a.weapon)?metal(a):null;
      const key=[s.worldTier,a.loot,qty,skill?.id,arm,m.remaining,m.group?.filter(b=>!b.dead).length].join("-");
      if(el.dataset.reward!==key||t.rules!==CoastBalance.live){
        t.rules=CoastBalance.live;
        const icon=badge[a.loot],n=+(qty*(icon?CoastBalance.live.growth[a.loot]:1)).toFixed(3);
        const label=icon?'<svg viewBox="0 0 22 22"><path fill-rule="evenodd" d="'+icon[1]+'"/></svg>+'+n:
          (status[a.loot]||"✦")+" +"+n;
        const material=a.home==="north-ebisdo"?"核心 · 深海残卷":"源质核 · 锻材";
        const bonus=skill?skill.name+"核":arm||(!qty&&(a.leader||a.isBoss)?material:!qty?a.name:null);
        t.prize.innerHTML=(m.group?"×"+m.group.filter(b=>!b.dead).length+" ":"")+(qty?label:"")+(bonus?"<u>"+bonus+"</u>":"");
        // Leave the entire rail for three-digit HP and fractional drops.
        // Width is known from the table and cached, without measuring DOM.
        t.split=!!(m.group||bonus||qty&&(!icon||String(n).length>2));
        el.classList.toggle("separate-reward",t.split);
        t.prize.style.color=icon?.[0]||Coast.resources[a.loot].color;
        el.dataset.reward=key;
        el.setAttribute("aria-label",a.name+" · "+prize(game,m));
      }
      const phase=m.broken?"break":m.red>0?"heat":"normal";
      if(el.dataset.phase!==phase)el.dataset.phase=phase;
      el.classList.toggle("focused",m===target);
      // A detached core switches from body HP to hit counts, then back again.
      const pool=vitals?.maxHp??m.maxHp;
      if(t.pool!==pool){t.pool=pool;t.lastHp=undefined;t.lift=null;}
      put(t.count,String(m.hp));health(t,m.hp/pool);
      t.extra.hidden=!m.maxSt;
      if(m.maxSt){
        fill(t.extra.firstChild,vitals?.remaining??(m.broken?m.broken/(m.breakDuration||CoastBalance.live.combat.breakTime):m.st/m.maxSt));
        if(m.red>0&&m.st>0)t.extra.style.setProperty("--clean",(100*(1-m.red/m.st)).toFixed(2)+"%");
        el.classList.toggle("defended",!m.broken&&stat.enemyDefense>0);
      }
      const info=m.warn?(m.warn.label||({charge:"冲锋",slam:"重砸"}[a.special]||"齐射")+" !"):
        (window.GrandeRegion?.combat?.status?.(m)||(m.broken?"BREAK "+m.broken.toFixed(1):""));
      t.label.hidden=!info;put(t.label,info);
      el.classList.toggle("danger",!!m.warn);
      const half=Math.max(a.isBoss?48:a.resource?34:42,skill?62:0,Math.min(w*.45,info.length*5.5));
      const x=Math.min(w-half-3,Math.max(t.crest?Math.max(half,tiny?51:a.isBoss?71:62):half+3,pt.x));
      const end=pt.y-3,left=t.crest?11:0,below=info?20:4;
      const rail=a.isBoss?38:m.maxSt?34:25,fullHeight=rail+(t.split?16:0);
      const cramped=rectangles.some(([u,v,b,c])=>Math.abs(u-x+left)<b+half+left&&end+below>v-c&&end-fullHeight<v+c);
      const overHero=Math.abs(x-anchor.x)<half+46&&end>anchor.y-(info?41:24)&&end<anchor.y+38;
      if(!priority&&(overHero||w<735&&pt.x>w-94&&end<213))continue;
      const compact=cramped||end<top+fullHeight;
      const above=compact?rail:fullHeight;
      const wanted=priority||cramped?clearPin(x-left,end,half+left,above,below,rectangles,top,h-3):end;
      // Keep reward and health attached to their model. If dropping the
      // reward alone cannot fit an idle prop, let the combat rail win.
      // Never cull a current, injured, marked or nearest opponent.
      if(!priority&&cramped&&Math.abs(end-wanted)>(a.resource?10:28))continue;
      // Ease only avoidance, not movement of the projected point. The hard
      // bounds keep a fast dodge at the edge of the viewport readable.
      const step=Math.max(0,now-(t.tick??now));
      const lift=end-wanted;
      t.lift=t.lift==null?lift:t.lift+(lift-t.lift)*(1-Math.exp(-step*27));
      t.tick=now;
      const settled=priority?Math.min(h-3-below,Math.max(top+above,end-t.lift)):wanted;
      el.classList.toggle("compact",!!compact);
      el.classList.toggle("crowded",!!(cramped&&!priority));
      el.classList.toggle("protected",!!priority);
      track(el,x,settled);
      rectangles.push([x-left,settled+(below-above)*.5,half+left,(above+below)*.5]);seen.add(m);
      if(m===target){
        // Reserve the target silhouette and impact point before laying out
        // neighbouring loot. In close view a crystal can otherwise obscure
        // the entire exchange with the crab behind it.
        const foot=project(m,0),extent=Math.max(16,px*a.size);
        rectangles.push([foot.x,(pt.y+foot.y)/2,extent*1.23,(foot.y-pt.y)/2+extent*.37]);
      }
    }
    for(const [m,t] of pins)if(!seen.has(m)){t.node.remove();pins.delete(m);}
    neighbours(game,seen,w,h);
    // Pack floating numbers last. Retain the last collision-free lane while
    // a single number rises, so repeated strikes do not flicker across an HP bar.
    for(const n of by("numbers").children){
      if(!n.anchor)continue;
      const {x,y,event:e}=n.anchor;
      const half=Math.min(w*.38,Math.max(13,Array.from(e.text).reduce((a,c)=>a+(c.charCodeAt(0)>255?.51:.31),0)*(e.size||14)+5));
      const hh=(e.size||14)*.59+2,side=x<anchor.x?-1:1;
      const lanes=[[0,0],[0,-23],[side*36,0],[-side*36,0],[0,-47],[side*66,-8],[-side*66,-8],[0,-76]];
      let location;
      for(const [dx,dy] of [n.lane||lanes[0],...lanes]){
        const u=Math.min(w-half-3,Math.max(half+3,x+dx)),v=y+dy;
        if(v<hh+5||rectangles.some(([x0,y0,a,b])=>Math.abs(x0-u)<a+half+2&&Math.abs(y0-v)<b+hh+3))continue;
        location=[u,v];n.lane=[dx,dy];break;
      }
      const [px,py]=location||[x,y];
      rectangles.push([px,py,half,hh]);
      n.style.translate=Math.round(px)+"px "+Math.round(py)+"px";
    }
    // Follow street bends for both the quest and an explicit atlas pin.
    const dir=by("bearing"),goal=s.tracked||s.guide;
    dir.hidden=!goal||seen.has(goal)||!!s.aim||Math.hypot(goal.x-p.x,goal.z-p.z)<6;
    if(!dir.hidden){
      const bend=window.GrandeRegion?GrandeRegion.waypoint?.(p,goal):window.GrandeCity?.waypoint(p,goal);
      const dx=(bend||goal).x-p.x,dz=(bend||goal).z-p.z;
      dir.firstElementChild.style.transform="rotate("+view.bearing(dx,dz)+"rad)";
      // The next bend supplies a direction only. A partial leg is never the target distance.
      const distance=bend?.distance??Math.hypot(goal.x-p.x,goal.z-p.z);
      put(dir.lastElementChild,(goal.site?.name||goal.name)+" "+Math.ceil(distance)+" m");
    }
  }
  return {field,prize};
}
