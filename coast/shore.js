"use strict";

const TideMarks=window.GrandeInsignia;

// All labels and numbers use CSS pixels in the canvas' own coordinate system.
function makeShoreHUD(view){
  const by=id=>document.getElementById(id),layer=by("field-labels"),pins=new Map();
  const project=(m,h)=>view.screenPoint(m.x,view.ground(m.x,m.z)+h,m.z);
  const timers=new Map();
  // Cache actual button bounds in field coordinates. A single equipped skill
  // leaves the rest of the arc available to reward labels and damage numbers.
  let lastDock="",zones=[];
  function dockBounds(w,h){
    const bar=by("skillbar"),arm=by("weapon");
    const key=[w,h,bar.dataset.equipped,arm.hidden].join("/");
    if(key===lastDock)return zones;
    const frame=layer.getBoundingClientRect();
    const controls=[...bar.querySelectorAll("button:not([hidden])")];
    if(!arm.hidden)controls.push(arm);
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
    const extra=!g.state.defeated[a.id]&&a.weapon?g.weapons[a.weapon].name:"";
    if(i!==undefined&&!g.state.unlockedSkills[i])
      return (extra?extra+" · ":"")+"习得 "+Rift.skills[i].name;
    if(a.seal&&!g.state.defeated[a.id])return "通行印记";
    if(a.type==="warden")return "群岛升阶";
    const {qty}=g.reward(m);
    if(!qty)return extra||"区域讨伐";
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
  function field(game){
    const s=game.state,p=s.player,w=layer.clientWidth,h=layer.clientHeight;
    if(!w||!h)return;
    const tiny=h<295,spell=s.aim&&!s.aim.cancel?Rift.skills[s.aim.i]:null;
    const anchor=project(p,0),stat=game.stats();
    const hp=Math.max(1,Math.floor(p.hp+1e-6));
    put(hero.count,hp+" / "+stat.maxHp);
    hero.node.classList.toggle("low",p.hp/stat.maxHp<.31);
    health(hero,p.hp/stat.maxHp);
    hero.prize.hidden=hero.extra.hidden=hero.label.hidden=true;
    hero.node.classList.toggle("barrier",p.barrierTime>0);
    const feet=anchor.y;
    anchor.y=project(p,2.65).y-7;
    track(hero.node,anchor.x,anchor.y);
    const target=game.target(),list=[],seen=new Set();
    const top=tiny?29:h<500?41:56,now=performance.now()*.001;
    const height=Math.max(18,feet-project(p,2.78).y);
    const px=view.screenPoint(p.x+1,view.ground(p.x,p.z),p.z).x-anchor.x;
    const dock=dockBounds(w,h);
    const rectangles=[...dock,[anchor.x,anchor.y-12,50,16],
      [anchor.x,feet-height/2,Math.max(19,px*.86),height/2+6]];
    for(const m of s.mobs){
      const remaining=s.cooldowns[m.site.id]-s.time;
      if(m.dead&&remaining>0&&Math.hypot(m.site.x-p.x,m.site.z-p.z)<28){
        let timer=timers.get(m);
        if(!timer){
          timer=document.createElement("span");timer.className="recharge";layer.append(timer);timers.set(m,timer);
        }
        const v=project(m.site,.16),seconds=Math.ceil(remaining);
        // Stay on the spawn point, even while the player crosses it.
        timer.classList.toggle("covered",Math.abs(v.x-anchor.x)<22&&v.y<feet+9&&v.y>anchor.y-8);
        timer.hidden=v.x<12||v.x>w-12||v.y<top||v.y>h-12||
          dock.some(([x,y,b,c])=>Math.abs(x-v.x)<b+18&&Math.abs(y-v.y)<c+13);
        timer.style.transform="translate("+v.x+"px,"+v.y+"px) translate(-50%,-50%)";
        timer.style.setProperty("--progress",(1-remaining/(m.remaining?m.site.recharge:m.site.respawn))*360+"deg");
        put(timer,Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0"));
        continue;
      }
      if(timers.has(m)){timers.get(m).remove();timers.delete(m);}
      if(!game.available(m))continue;
      const d=Math.hypot(p.x-m.x,p.z-m.z);
      if(d>38)continue;
      // Guild pickups are authored at world scale, independent of combat size.
      const a=m.site,fixed=a.resource&&a.home==="guild";
      const h0=(head[a.skin]||head[a.kind]||2.5)*(fixed?1:a.size);
      const pt=project(m,h0+(fixed ? .09 : .23));
      if(w<960&&pt.y<top+(s.guide?104:74)&&m!==target&&!m.warn)continue;
      if(pt.x<20||pt.x>w-20||pt.y<top+16||pt.y>h-(tiny?42:h<500?65:105))continue;
      if(m!==target&&!m.warn&&dock.some(([x,y,b,c])=>
        Math.abs(x-pt.x)<b+(a.resource?34:58)&&Math.abs(y-(pt.y-22))<c+21))continue;
      list.push({m,a,pt,order:m===target?-200:m.warn?-100:d});
    }
    for(const {m,a,pt} of list.sort((l,r)=>l.order-r.order)){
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
      const arm=!s.defeated[a.id]&&a.weapon?game.weapons[a.weapon].name:null;
      const key=[s.worldTier,a.loot,qty,skill?.id,arm,m.remaining].join("-");
      if(el.dataset.reward!==key||t.rules!==CoastBalance.live){
        t.rules=CoastBalance.live;
        const icon=badge[a.loot],n=+(qty*(icon?CoastBalance.live.growth[a.loot]:1)).toFixed(3);
        const label=icon?'<svg viewBox="0 0 22 22"><path fill-rule="evenodd" d="'+icon[1]+'"/></svg>+'+n:
          ({bronze:"韧",gale:"珠",pearl:"暴",fault:"弱",echo:"破",ember:"超"}[a.loot]||"✦")+" +"+n;
        t.prize.innerHTML=(a.charges===2?'<span class="uses">'+(m.remaining===2?"●●":"●○")+'</span>':"")+(qty?label:"")+(skill?"<u>"+(a.weapon?"✦ ":"")+skill.name+"</u>":arm?"<u>✦ "+arm+"</u>":!qty?"<u>"+a.name+"</u>":"");
        t.prize.style.color=icon?.[0]||Coast.resources[a.loot].color;
        el.dataset.reward=key;
        el.setAttribute("aria-label",a.name+" · "+prize(game,m));
      }
      const phase=m.broken?"break":m.heat?"heat":"normal";
      if(el.dataset.phase!==phase)el.dataset.phase=phase;
      el.classList.toggle("focused",m===target);
      put(t.count,String(m.hp));health(t,m.hp/m.maxHp);
      t.extra.hidden=!m.maxSt;
      if(m.maxSt){
        fill(t.extra.firstChild,m.broken?m.broken/(m.breakDuration||CoastBalance.live.combat.breakTime):m.st/m.maxSt);
        if(m.red>0&&m.st>0)t.extra.style.setProperty("--clean",(100*(1-m.red/m.st)).toFixed(2)+"%");
        el.classList.toggle("defended",!m.broken&&stat.enemyDefense>0);
      }
      const info=m.warn? ({charge:"冲锋",slam:"重砸"}[a.special]||"齐射")+" !":
        m.broken?"BREAK "+m.broken.toFixed(1):"";
      t.label.hidden=!info;put(t.label,info);
      el.classList.toggle("danger",!!m.warn);
      // Keep bars on the projected head. Collisions may reduce secondary
      // copy, but never move a bar sideways or swap two labels on retarget.
      const half=skill?62:48,hh=tiny?17:m.maxSt?25:19;
      const x=Math.min(w-half,Math.max(t.crest?Math.max(half,tiny?39:56):half,pt.x));
      const end=pt.y-3;
      const nearTools=w<720&&x>w-178&&end<122;
      const y=end-hh;
      const cramped=rectangles.some(([u,v,b,c])=>Math.abs(u-x)<b+half&&Math.abs(v-y)<c+hh);
      const priority=m===target||m.warn;
      const compact=(nearTools||end<top+37||cramped)&&!priority;
      const dx=Math.abs(x-anchor.x),dy=end-anchor.y;
      const ceiling=info?41:24;
      const overHero=dx<half+46&&dy>-ceiling&&dy<38;
      const wanted=priority&&overHero?dy+ceiling:0;
      // Ease only the clearance, never the world tracking. A hit or a switch
      // of the nearest target cannot snap a bar into an adjacent column.
      const step=Math.max(0,now-(t.tick??now));
      t.lift=t.lift==null?wanted:t.lift+(wanted-t.lift)*(1-Math.exp(-step*27));
      t.tick=now;
      el.classList.toggle("compact",!!compact);
      el.classList.toggle("crowded",!!(cramped&&!priority));
      if(overHero&&!priority||nearTools&&end<107&&!priority||w<735&&pt.x>w-94&&end<213&&!priority)continue;
      el.hidden=false;track(el,x,end-t.lift);
      rectangles.push([x-(t.crest?9:0),y-t.lift,half+(t.crest?10:0),hh+(info?10:0)]);seen.add(m);
      if(m===target){
        // Reserve the target silhouette and impact point before laying out
        // neighbouring loot. In close view a crystal can otherwise obscure
        // the entire exchange with the crab behind it.
        const foot=project(m,0),extent=Math.max(16,px*a.size);
        rectangles.push([foot.x,(pt.y+foot.y)/2,extent*1.23,(foot.y-pt.y)/2+extent*.37]);
      }
    }
    for(const [m,t] of pins)if(!seen.has(m)){t.node.remove();pins.delete(m);}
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
      const bend=window.GrandeCity?.waypoint(p,goal);
      const dx=(bend||goal).x-p.x,dz=(bend||goal).z-p.z;
      dir.firstElementChild.style.transform="rotate("+view.bearing(dx,dz)+"rad)";
      put(dir.lastElementChild,(goal.site?.name||goal.name)+" "+Math.ceil(bend?.distance??Math.hypot(dx,dz))+" m");
    }
  }
  return {field,prize};
}
