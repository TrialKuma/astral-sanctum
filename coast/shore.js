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

// Interactive labels clear the fixed controls. Health always follows the model.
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

// One SVG sheet for every hit, with one cell per glyph and two rows per
// element. A row is selected on spawn. No live SVG filters, layout reads,
// per-frame raster work or per-value texture cache.
const DamageReadout=(()=>{
  const chars="0123456789!,";
  const glyphs=[
    [66,"M33 -1C56 -1 65 13 65 33V66Q65 101 33 101Q1 101 1 66V33C1 12 12 -1 33 -1ZM33 15Q22 15 22 34V66Q22 85 33 85Q44 85 44 66V34Q44 15 33 15Z"],
    [47,"M1 22L27 0H39V83L47 99H4L15 84V29L1 36Z"],
    [65,"M1 31L3 13Q15 -1 35 -1Q64 -1 64 26Q64 41 51 53L24 80H52L66 72L62 100H1V83L34 48Q49 33 42 22Q36 11 19 20L3 34Z"],
    [65,"M4 8Q18 -1 34 -1Q62 -1 62 24Q62 40 47 47Q65 52 65 71Q65 101 30 101Q11 101 1 93L0 70Q15 83 29 83Q44 83 44 70Q44 56 24 56H16V40H24Q42 40 42 27Q42 16 30 16Q18 16 3 28Z"],
    [70,"M37 0H60V60H70L68 77H60V100H39V77H0V60ZM39 27L17 60H39Z"],
    [65,"M6 0H64L58 19H24L22 39Q31 34 41 35Q65 37 64 66Q64 101 29 101Q9 101 0 89L3 68Q15 82 29 82Q44 82 44 67Q44 45 13 58L3 53Z"],
    [66,"M58 1L60 19Q24 13 21 43Q30 36 41 36Q65 36 65 67Q65 101 34 101Q0 101 1 58Q1 -3 58 1ZM33 53C17 53 18 84 33 84C49 84 49 53 33 53Z"],
    [65,"M1 0H65V16L29 100H5L41 19H19L1 29Z"],
    [66,"M14 47Q3 39 3 25Q3 -1 33 -1Q63 -1 63 25Q63 39 52 47Q66 53 66 71Q66 101 33 101Q0 101 0 71Q0 55 14 47ZM33 15C19 15 19 40 33 40C47 40 47 15 33 15ZM33 56C17 56 17 85 33 85C49 85 49 56 33 56Z"],
    [66,"M8 99L6 81Q42 87 45 57Q36 64 25 64Q1 64 1 33Q1 -1 32 -1Q66 -1 65 42Q65 103 8 99ZM33 47C49 47 48 16 33 16C17 16 17 47 33 47Z"],
    [28,"M2 1L29 0L22 67L6 69ZM3 78L25 77L24 100L2 100Z"],
    [22,"M2 79L22 78L20 97L9 108H0L6 97H1Z"]
  ];
  // Highlight, core, foot, bevel, then the four transitions out of gold.
  const inks={
    none: ["fff","fff","fff","415965","ffde7a","ffe8a1","fff1c0","fffbeb"],
    fire: ["ffdfad","ff7952","f9432e","aa211b","ffd667","ffc36d","ffa965","ff905c"],
    ice:  ["efffff","73ddff","36abff","11629c","ffda6c","ffe1a1","e5e9d7","abe8fa"],
    wind: ["deffe6","64f2bb","0fd494","008565","ffdc72","f8e597","ceeeac","93f3b9"],
    earth:["ffdfb9","ed995a","a74821","5f2715","ffda67","ffd675","ffc478","f7af6b"],
    dark: ["f4dcff","cb97ff","a965ff","6337a3","ffda6b","ffdfa2","f5d7d1","dfbbf5"],
    light:["fffef0","fff8b0","ffe868","bc922f","ffdb68","ffe894","fff2b1","fff9ce"]
  };
  const elements=Object.keys(inks),tiers=[.52,.75,1];
  function sheet(){
    const paths=glyphs.map(([w,d],i)=>`<path transform="translate(${100*i+58-w/2} 0)" d="${d}"/>`).join("");
    let defs=`<g id="glyphs" fill-rule="evenodd" stroke-linejoin="round" transform="skewX(-9)">${paths}</g>`;
    let rows="";
    for(const name of elements){
      const [high,core,low,edge,honey,soft,mix,tint]=inks[name];
      for(const broken of [0,1]){
        const row=elements.indexOf(name)*2+broken;
        const colors=broken?["ffcb44",honey,soft,mix,tint,core,low]:[high,core,low];
        const stops=broken?[0,.12,.21,.3,.415,.57,1]:[0,.39,1];
        const ramp=colors.map((c,i)=>`<stop offset="${stops[i]}" stop-color="#${c}"/>`).join("");
        defs+=`<linearGradient id="r${row}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">${ramp}</linearGradient>`;
        rows+=`<g transform="translate(0 ${row*124+10})">
          <use href="#glyphs" fill="#21161b" stroke="#21161b" stroke-width="11" y="6"/>
          <use href="#glyphs" fill="#21161b" stroke="#21161b" stroke-width="9"/>
          <use href="#glyphs" fill="#${edge}" stroke="#${edge}" stroke-width="3" y="4"/>
          <use href="#glyphs" fill="url(#r${row})"/></g>`;
      }
    }
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${100*chars.length} ${248*elements.length}" preserveAspectRatio="none"><defs>${defs}</defs>${rows}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  function paint(layer,n,e,w,h){
    if(n.readout?.event===e&&n.readout.w===w&&n.readout.h===h)return n.readout;
    n.lane=null;
    if(e.digits===undefined){
      // A notice may reuse a former damage node. Restore its own content and
      // size, including healing, loot, incoming damage and the BREAK call.
      if(n.readout){
        n.className="notice";
        n.textContent=e.text;n.style.color=e.color;n.style.fontSize=e.size?e.size+"px":"";
        delete n.dataset.tier;delete n.dataset.ink;
      }
      const width=Array.from(e.text).reduce((v,c)=>v+(c.charCodeAt(0)>255?1.02:.62),0);
      return n.readout={event:e,w,h,half:Math.min(w*.38,Math.max(13,width*(e.size||14)/2+5)),hh:(e.size||14)*.59+2};
    }
    if(!layer.hitSheet){
      layer.style.setProperty("--hit-sheet",sheet());layer.hitSheet=true;
    }
    const weak=e.affinity==="weak",resist=e.affinity==="resist";
    const label=[weak?"WEAK":resist?"RESIST":"",e.crit?"CRIT":""].filter(Boolean).join(" ");
    const tier=Number(weak||!!e.crit)+Number(!!e.broken);
    const base=Math.min(50,Math.max(30,Math.min(w,h)*.096))*(e.compact?.85:1);
    const mark=label?Math.max(10,Math.round(base*.31)):0;
    const ink=Object.hasOwn(inks,e.element)?e.element:"none";
    const row=(elements.indexOf(ink)*2+Number(!!e.broken))*100/(elements.length*2-1);
    n.className="damage hit-readout";
    n.dataset.tier=String(tier);n.dataset.ink=ink;
    n.replaceChildren();
    if(label){
      const tag=document.createElement("b");
      tag.textContent=label+" ";tag.style.fontSize=mark+"px";
      if(resist)tag.style.color="#e2e8f0";
      n.append(tag);
    }
    const run=document.createElement("em");
    let width=20;
    for(const ch of e.digits+(e.crit?"!":"")){
      const i=chars.indexOf(ch);
      if(i<0)continue;
      const advance=glyphs[i][0]+6;
      width+=advance;
      const digit=document.createElement("i");
      digit.style.backgroundPosition=i*100/(chars.length-1)+"% "+row+"%";
      digit.style.marginInline=(advance-100)/248+"em";
      digit.textContent=ch;run.append(digit);
    }
    n.append(run);
    const size=Math.min(base*tiers[tier],w*.64*124/width);
    n.style.fontSize=size+"px";
    // Reserve the peak footprint from the first frame, including the tags.
    const half=Math.max(width*size/124*1.055,mark*label.length*.76)*.585+3;
    const hh=(size+mark*1.16)*.585+2;
    return n.readout={event:e,w,h,half,hh,damage:true};
  }
  // Match the actual occupied edges. A fixed step can miss the gap between
  // a health rail and the preceding number, pushing a volley across the hero.
  const columns=[0,1,-1,1.45,-1.45];
  function place(n,x,y,boxes,w,h,top){
    const {half,hh,side}=n.readout,step=Math.min(116,2*half+17)*side;
    let best=Infinity,px=x,py=y;
    for(let k=n.lane?-1:0;k<columns.length*2;k++){
      // Near the top, the only free lane may be below the target.
      const down=k>=columns.length;
      if(down&&best<Infinity)break;
      const dx=k<0?n.lane[0]:columns[k%columns.length]*step;
      const u=Math.min(w-half-3,Math.max(half+3,x+dx));
      const lateral=1.24*Math.abs(u-x);
      if(lateral>=best)continue;
      const base=Math.min(h-hh-3,Math.max(top+hh,y+(k<0?n.lane[1]:0)));
      let v=base;
      for(let pass=0;pass<5;pass++){
        let next=v;
        for(let j=0;j<boxes.length;j++){
          const b=boxes[j];
          if(Math.abs(b[0]-u)<b[2]+half+2&&Math.abs(b[1]-v)<b[3]+hh+3){
            next=down?Math.max(next,b[1]+b[3]+hh+4):Math.min(next,b[1]-b[3]-hh-4);
          }
        }
        if(next===v){
          const cost=lateral+Math.abs(v-y);
          if(cost<best){px=u;py=v;best=cost;}
          break;
        }
        if(next<top+hh||next>h-hh-3||lateral+Math.abs(y-next)>=best)break;
        v=next;
      }
      if((k<0&&best<Infinity)||best<39)break;
    }
    if(n.readout.damage&&best===Infinity){n.hidden=true;return;}
    if(n.hidden)n.hidden=false;
    if(!n.lane)n.lane=[0,0];
    n.lane[0]=px-x;n.lane[1]=py-y;
    boxes.push([px,py,half,hh]);
    n.style.translate=Math.round(px)+"px "+Math.round(py)+"px";
  }
  const visibleHits=new Map(),maxHits=4;
  function layout(layer,rectangles,heroX,w,h,top){
    const nodes=layer.children;
    // Latest hit stays near the enemy. Only retire older entries in the
    // same volley, never hits on the next body in a pack or combat notices.
    visibleHits.clear();
    for(let j=nodes.length-1;j>=0;j--){
      const n=nodes[j];
      if(!n.anchor)continue;
      const {x,y,event:e}=n.anchor;
      // A long-lived crit must not reappear when newer, shorter hits expire.
      if(n.retired===e)continue;
      if(n.retired)n.retired=null;
      if(e.digits===""){n.hidden=true;n.textContent="";n.lane=null;n.retired=e;continue;}
      if(e.readoutKey&&nodes.length>maxHits){
        const prior=visibleHits.get(e.readoutKey)||0;
        if(prior>=maxHits){n.hidden=true;n.retired=e;continue;}
        visibleHits.set(e.readoutKey,prior+1);
      }
      const stamp=paint(layer,n,e,w,h);
      if(stamp.damage&&e.t<.191){
        // A single impact curve for all tiers, including stacked criticals.
        const t=e.t,rise=1-Math.pow(1-Math.min(1,t/.072),3);
        const rest=Math.min(1,Math.max(0,(t-.072)/.119));
        const scale=.72+.45*rise-.17*rest*rest*(3-2*rest);
        n.style.transform="translate(-50%,-50%) scale("+scale+")";
      }
      stamp.side??=(x<heroX?-1:1);
      place(n,x,y,rectangles,w,h,top);
    }
  }
  return {layout};
})();

// All labels and numbers use CSS pixels in the canvas' own coordinate system.
function makeShoreHUD(view){
  const by=id=>document.getElementById(id),layer=by("field-labels"),pins=new Map();
  const project=(m,h)=>view.screenPoint(m.x,view.ground(m.x,m.z)+h,m.z);
  const timers=new Map(),locals=by("play-hud").getElementsByClassName("npc");
  function landmarks(g,top,dock,head,w){
    const s=g.state,p=s.player,blocked=!s.running||s.aim||s.travel||g.inCombat();
    const placed=[];
    const place=(id,a,h)=>{
      const btn=by(id);btn.hidden=blocked||!a;
      if(btn.hidden)return;
      const pt=project(a,h);
      let x=Math.min(w-34,Math.max(34,Math.round(pt.x)));
      // World buttons stay above the crystal/anvil, clear of both lines of player HP.
      let y=Math.round(pt.y)-3;
      if(Math.abs(x-head.x)<80)y=Math.min(y,Math.floor(head.y)-39);
      for(const v of placed)if(Math.abs(x-v.x)<62&&Math.abs(y-v.y)<36)y=v.y-37;
      // If a row of buttons blocks the anvil, prefer a small lateral shift
      // to placing its action on the opposite side of the character.
      const pinY=y,pinX=x,bottom=layer.clientHeight;
      y=clearPin(x,pinY,33,31,4,dock,top,bottom);
      let distance=Math.abs(y-pinY);
      if(distance>34)for(const offset of [-12,12,-28,28,-48,48]){
        const next=pinX+offset;
        if(next<34||next>w-34||Math.abs(offset)>=distance)continue;
        const row=clearPin(next,pinY,33,31,4,dock,top,bottom);
        const d=Math.hypot(offset,row-pinY);
        if(d<distance){x=next;y=row;distance=d;}
      }
      placed.push({x,y});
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
  // A site has one clock. No charge ornament on a live target, and no
  // countdown for a group that still has a living member.
  function clockFor(m,s){
    const a=m.site,left=s.cooldowns[a.id]-s.time;
    if(!m.dead||m.member||m.awaitClear||m.comboDummy||!Number.isFinite(left)||left<=0)return 0;
    if(!m.remaining&&a.respawn-left>=5)return 0;
    const p=s.player;
    if((a.x-p.x)**2+(a.z-p.z)**2>=28*28)return 0;
    if(s.drops.some(d=>d.kind&&(d.x-a.x)**2+(d.z-a.z)**2<2.1**2))return 0;
    return left;
  }
  function drawClocks(clocks,boxes,body,w,h,top){
    // Give combat, the player and pickups priority. Never move a spent
    // site's clock to the side of a passing character.
    for(const [m,node] of timers)if(!clocks.has(m)){node.remove();timers.delete(m);}
    for(const [m,left] of clocks){
      // Anchor the bottom of the ring to the ground. A passing hero may
      // dim it but cannot displace it or make it vanish above their head.
      const a=m.site,point=project(a,.16),x=Math.round(point.x),y=Math.round(point.y)-12;
      let node=timers.get(m);
      if(x<22||x>w-22||y<top+27||y>h-15||
        boxes.some(box=>box!==body&&Math.abs(x-box[0])<box[2]+20&&Math.abs(y-6-box[1])<box[3]+20)){
        if(node)node.hidden=true;
        continue;
      }
      if(!node){
        node=document.createElement("span");node.className="recharge";node.dataset.site=a.id;
        node.innerHTML="<b></b><i></i>";
        layer.append(node);timers.set(m,node);
      }
      node.hidden=false;
      node.classList.toggle("covered",Math.abs(x-body[0])<body[2]&&Math.abs(y-body[1])<body[3]-6);
      node.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-50%)";
      const key=m.remaining+"/"+a.charges,changed=node.dataset.daily!==key;
      if(changed){
        node.dataset.daily=key;
        node.classList.toggle("empty",!m.remaining);
        node.lastElementChild.innerHTML="<i></i>".repeat(m.remaining)+"<i class=spent></i>".repeat(a.charges-m.remaining);
      }
      const seconds=Math.ceil(left);
      const time=m.remaining?Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0"):"";
      if(changed||node.firstElementChild.textContent!==time){
        put(node.firstElementChild,time);
        node.setAttribute("aria-label",a.name+"，今日剩余 "+key+(time?"，刷新倒计时 "+time:""));
      }
      const degrees=m.remaining?Math.min(360,Math.ceil(left/(a.recharge||a.respawn)*360)):0;
      node.style.setProperty("--sweep",degrees+"deg");
      boxes.push([x,y-6,20,20]);
    }
  }
  // Cache actual button bounds in field coordinates. A single equipped skill
  // leaves the rest of the arc available to reward labels and damage numbers.
  let lastDock="",lastCard,zones=[];
  const actions=[];
  // Test a round key against a projected rectangle, ignoring grazes at the rim.
  function covers(b,left,right,top,bottom){
    const dx=Math.max(0,left-b.x,b.x-right),dy=Math.max(0,top-b.y,b.y-bottom);
    return dx*dx+dy*dy<b.r*b.r*.72;
  }
  function dockBounds(w,h){
    const bar=by("skillbar"),roll=by("roll"),basic=by("basic"),party=by("field-party"),talk=by("speak");
    const quest=by("quest"),route=by("bearing"),resonate=by("resonate-use");
    const key=[w,h,bar.dataset.loadout,party.childElementCount,talk.hidden,talk.textContent,quest.hidden,quest.textContent,
      route.hidden,route.textContent,resonate.hidden,resonate.textContent].join("/");
    if(key===lastDock&&bar.firstElementChild===lastCard)return zones;
    lastCard=bar.firstElementChild;
    actions.length=0;
    const frame=layer.getBoundingClientRect();
    const controls=[...bar.querySelectorAll("button:not([hidden])")];
    controls.push(basic,roll,by("build-open"),by("open-settings"),by("show-map"));
    if(party.childElementCount)controls.push(party);
    if(!talk.hidden)controls.push(talk);
    for(const el of [quest,route,resonate])if(!el.hidden)controls.push(el);
    zones=[];
    for(const el of controls){
      const box=el.getBoundingClientRect();
      if(!box.width)continue;
      // A skill has a cost above the icon, but no label below it.
      const pip=el.dataset.skill!=null?box.height*.12:0;
      const action=pip>0||el===roll||el===basic;
      const x=box.left-frame.left+box.width/2,y=box.top-frame.top+box.height/2;
      zones.push([x,y-pip/2,box.width/2+3,(box.height+pip)/2+(action?0:10)]);
      if(action)actions.push({el,x,y,r:box.width/2,overlap:false});
    }
    lastDock=controls.length===zones.length?key:"";
    return zones;
  }
  const head={rat:1.1,thug:2.15,hound:1.72,clock:2.25,guard:2.48,rift:2.47,crate:1.73,barrel:1.6,amethyst:1.74,lamp:3.14,canister:1.85,stag:3.02,crab:1.88,bellcrab:2.15,ray:2.1,brute:2.87,snail:2.03,keeper:3.5,skipper:2.7,warden:3.97,tree:3.77,crystal:2.35};
  function prize(g,m){
    const a=m.site,i=a.unlockSkill;
    if(i!==undefined&&!g.state.unlockedSkills[i])return Rift.skills[i].name+" · 共鸣晶髓";
    if(a.seal&&!g.state.defeated[a.id])return "通行印记";
    if(a.type==="warden")return "群岛升阶";
    if(a.elite)return GrandeProgression.eliteLabel(a);
    const {qty}=g.reward(m);
    if(!qty&&a.isBoss&&a.home==="north-ebisdo")return "高阶武器改造核心 · 深海术式残卷";
    if(!qty)return a.isBoss||a.leader?"共鸣晶髓 · 残卷 · 锻材":"区域讨伐";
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
  // The enemy's two rails always stay on its head. If they cross the player's
  // health, tuck just the player's rail underfoot until the two separate.
  let tuckedUntil=0;
  function pilotHeight(list,anchor,foot,now,h){
    let clearAbove=anchor.y,overlap=false,below=true;
    const lower=foot.y+39;
    for(const {a,pt,m,priority} of list){
      if(!priority||a.resource||!(m.aggressive||m.red||m.broken||m.warn)||
         Math.abs(pt.x-anchor.x)>(m.group?84:112))continue;
      const top=pt.y-(a.isBoss?43:m.group?28:38);
      const end=pt.y+(m.warn||m.broken?18:2);
      if(end>anchor.y-30&&top<anchor.y+3){
        overlap=true;
        clearAbove=Math.min(clearAbove,top-5);
      }
      if(end>lower-30&&top<lower+3)below=false;
    }
    if(overlap)tuckedUntil=now+.45;
    if(below&&lower<h-4&&(overlap||now<tuckedUntil))return lower;
    return clearAbove;
  }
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
  // One optional bearing on a quiet road. An active quest or visible
  // encounter already tells the player where to go.
  let nearby;
  function nextStop(game,seen,w,h){
    if(nearby)nearby.hidden=true;
    const {player:p,mobs,guide,aim,fallenAt}=game.state;
    if(!window.Grande||w>=h||seen.size||guide||aim||fallenAt!=null||game.inCombat()||game.state.court?.inside||by("quest").dataset.cue==="burst")return;
    const area=game.zone();
    let best,range=Infinity;
    for(const m of mobs){
      if(m.site.home!==area||m.dead||m.site.hazard)continue;
      const d=(m.x-p.x)**2+(m.z-p.z)**2;
      if(d<1||d>=range||!game.available(m))continue;
      best=m;range=d;
    }
    if(!best)return;
    if(!nearby){
      nearby=document.createElement("span");nearby.className="nearby-site";
      nearby.innerHTML="<i>➤</i><b></b>";nearby.style.bottom="17px";layer.append(nearby);
    }
    const a=best.site,name=a.leader||a.isBoss?a.name.split("·").pop().trim():status[a.loot]||Coast.resources[a.loot].name;
    nearby.hidden=false;
    nearby.firstElementChild.style.transform="rotate("+view.bearing(best.x-p.x,best.z-p.z)+"rad)";
    put(nearby.lastElementChild,name+" "+Math.ceil(Math.sqrt(range))+" m");
  }
  function pinHeight(a){
    const fixed=a.resource&&a.home==="guild";
    const h0=(head[a.skin]||head[a.kind]||2.5)*(fixed?1:a.size);
    return window.GrandeRegion?.pinHeight?.(a)??a.labelHeight??(h0+(fixed ? .09 : .23));
  }
  function field(game){
    const s=game.state,p=s.player,w=layer.clientWidth,h=layer.clientHeight;
    if(!w||!h)return;
    const tiny=h<295,spell=s.aim&&!s.aim.cancel?Rift.skills[s.aim.i]:null;
    const foot=project(p,0),anchor=project(p,2.65),stat=game.stats();
    anchor.y-=7;
    const hp=p.hp<=0?0:Math.max(1,Math.floor(p.hp+1e-6));
    put(hero.count,hp+" / "+Math.max(1,Math.floor(stat.maxHp+1e-6)));
    hero.node.classList.toggle("low",p.hp/stat.maxHp<.31);
    health(hero,p.hp/stat.maxHp);
    hero.prize.hidden=hero.extra.hidden=true;
    hero.label.hidden=s.recoverUntil==null;
    if(!hero.label.hidden)put(hero.label,"营地恢复中");
    hero.node.classList.toggle("barrier",p.barrierTime>0);
    const nearest=nearestOpponent(game,p),target=game.target(),list=[],seen=new Set();
    const line=spell?.shape==="line"?{...Rift.aim(spell,p,s.aim.x,s.aim.z),x:p.x,z:p.z}:null;
    const top=tiny?29:h<500?41:56;
    const height=Math.max(18,foot.y-project(p,2.78).y);
    const right=view.groundVector(1,0);
    const px=view.screenPoint(p.x+right.x,view.ground(p.x,p.z),p.z+right.z).x-foot.x;
    const dock=dockBounds(w,h).slice();
    for(const button of actions)button.overlap=false;
    const body=[foot.x,foot.y-height/2,Math.max(19,px*.86),height/2+6];
    const clocks=new Map();
    const inside=s.court?.inside;
    for(const m of s.mobs){
      // Resource labels on the road outside should not show through the
      // walls of the gallery. Keep combatants, including pursuers, visible.
      if(inside&&m.site.resource&&!s.court.contains(m))continue;
      if(m.dead){
        const left=clockFor(m,s);
        if(left)clocks.set(m,left);
        continue;
      }
      const dx=m.x-p.x,dz=m.z-p.z,dist2=dx*dx+dz*dz;
      const priority=keepVitals(m,nearest)||m===target||!!m.group&&dist2<38*38;
      if((!priority&&dist2>38*38)||!game.available(m))continue;
      const a=m.site;
      const combat=(globalThis.GrandeWorld?GrandeWorld.get(a.home):window.GrandeRegion)?.combat;
      const vitals=combat?.vitals?.(m);
      const pt=project(m,vitals?.labelHeight??pinHeight(a));
      if(pt.x<0||pt.x>w||pt.y<3||pt.y>h)continue;
      if(a.resource&&!priority){
        if(w<960&&pt.y<top+(s.guide?104:74))continue;
        if(pt.x<20||pt.x>w-20||pt.y<top+16||pt.y>h-(tiny?42:h<500?65:105))continue;
        if(dock.some(([x,y,b,c])=>Math.abs(x-pt.x)<b+34&&Math.abs(y-(pt.y-22))<c+21))continue;
      }
      // Keep the order stable across weapon swaps and target changes.
      list.push({m,a,pt,vitals,combat,priority,order:priority?(m.group?-1:-2):dist2});
    }
    anchor.y=pilotHeight(list,anchor,foot,s.time,h);
    track(hero.node,anchor.x,anchor.y);
    dock.push([anchor.x,anchor.y-12,50,16]);
    landmarks(game,top,dock,anchor,w);
    const rectangles=[...dock,body],announced=new Set();
    for(const {m,a,pt,vitals,combat,priority} of list.sort((l,r)=>l.order-r.order)){
      if(!pins.has(m))pins.set(m,make(false,a));
      const t=pins.get(m),el=t.node;
      el.dataset.mob=a.id;
      // HP, affinity, colour and BREAK belong to each body. Only the payout
      // is shared, and follows the first surviving member in the viewport.
      const pack=!!m.group,showReward=!pack||!announced.has(m.group);
      if(pack){announced.add(m.group);el.dataset.member=String(m.member);}
      t.prize.hidden=!showReward;
      el.classList.toggle("pack",pack);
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
      const key=[game.hero,s.worldTier,a.loot,qty,skill?.id,a.eliteReward,a.loot==="silk"?s.bag.silk:""].join("-");
      if(el.dataset.reward!==key||t.rules!==CoastBalance.live){
        t.rules=CoastBalance.live;
        const gains=qty?game.gainStats(a.loot,qty):[];
        const label=gains.map(v=>TideMarks.attribute(v.key)+v.value).join(" ");
        const material=a.home==="north-ebisdo"?"核心 · 深海残卷":"共鸣晶髓 · 锻材";
        const bonus=a.elite?GrandeProgression.eliteLabel(a,true):skill?skill.name+"晶髓":
          !qty&&(a.leader||a.isBoss)?material:!qty?a.name:null;
        t.prize.replaceChildren();
        if(label)t.prize.innerHTML=label;
        if(bonus){
          const item=document.createElement("u");
          item.innerHTML=TideMarks.attribute("resource");
          item.append(bonus);t.prize.append(item);
        }
        t.split=!!(m.group||bonus||gains.length>1||gains[0]?.value.length>3);
        el.classList.toggle("separate-reward",t.split);
        t.prize.style.color=a.elite?"#ffe399":"#f1e4cb";
        el.dataset.reward=key;
        el.setAttribute("aria-label",a.name+" · "+prize(game,m));
      }
      const phase=m.broken?"break":m.red>0?"heat":"normal";
      if(el.dataset.phase!==phase)el.dataset.phase=phase;
      el.classList.toggle("focused",line?Rift.contains(spell,line,m):m===target);
      // A detached core switches from body HP to hit counts, then back again.
      const pool=vitals?.maxHp??m.maxHp;
      if(t.pool!==pool){t.pool=pool;t.lastHp=undefined;}
      put(t.count,String(m.hp));health(t,m.hp/pool);
      t.extra.hidden=!m.maxSt;
      if(m.maxSt){
        const recovery=m.broken?1-(vitals?.remaining??m.broken/(m.breakDuration||CoastBalance.live.combat.breakTime)):0;
        fill(t.extra.firstChild,m.broken?recovery:m.st/m.maxSt);
        if(m.red>0&&m.st>0)t.extra.style.setProperty("--clean",(100*(1-m.red/m.st)).toFixed(2)+"%");
        el.classList.toggle("defended",!m.broken&&stat.enemyDefense>0);
      }
      // During the rising BREAK call the rail needs only its countdown.
      const countdown=m.broken&&(!pack||m===target)?
        (m.breakDuration-m.broken<1?Math.ceil(m.broken)+"s":"BREAK "+Math.ceil(m.broken)):"";
      const info=m.warn?(m.warn.label||({charge:"冲锋",slam:"重砸",boss_clock:"钟摆"}[a.special]||"齐射")+" !"):
        (combat?.status?.(m)||countdown);
      t.label.hidden=!info;put(t.label,info);
      el.classList.toggle("danger",!!m.warn);
      // The bottom edge of the rails is the head anchor. Crowding can hide
      // a payout or an idle prop, never move the target under a different bar.
      const half=Math.max(pack?23:a.isBoss?48:a.resource?34:42,skill?62:0,Math.min(w*.45,info.length*5.5));
      const x=pt.x,end=pt.y-3,left=pack?6:t.crest?11:0,below=info?20:4;
      const rail=pack?22:a.isBoss?38:m.maxSt?34:25,fullHeight=rail+(t.split?16:0);
      const cramped=rectangles.some(([u,v,b,c])=>Math.abs(u-x+left)<b+half+left&&end+below>v-c&&end-fullHeight<v+c);
      if(a.resource&&!priority&&cramped)continue;
      const compact=cramped||end<top+fullHeight||!showReward||pack&&(m.aggressive||m.broken>0);
      const above=compact?rail:fullHeight;
      el.classList.toggle("compact",compact);
      el.classList.toggle("protected",!!priority);
      track(el,x,end);
      rectangles.push([x-left,end+(below-above)*.5,half+left,(above+below)*.5]);seen.add(m);
      // Keep touch targets fixed. Only fade a key if it actually covers an
      // opponent, its health rail or its attack warning. Ignore scenery.
      if(!a.resource){
        const radius=Math.max(10,px*(a.size||1)*.85);
        let feet;
        for(const b of actions){
          if(b.overlap||Math.abs(b.x-x)>b.r+Math.max(half+left*2,radius))continue;
          if(priority&&covers(b,x-half-left*2,x+half,end-rail*.6,end+(info?16:0))){
            b.overlap=true;
          }else if(b.y+b.r>=pt.y){
            feet??=project(m,0);
            b.overlap=covers(b,x-radius,x+radius,pt.y,feet.y);
          }
        }
      }
      if(m===target){
        // Reserve the target silhouette and impact point before laying out
        // neighbouring loot. In close view a crystal can otherwise obscure
        // the entire exchange with the crab behind it.
        const foot=project(m,0),extent=Math.max(16,px*a.size);
        rectangles.push([foot.x,(pt.y+foot.y)/2,extent*1.23,(foot.y-pt.y)/2+extent*.37]);
      }
    }
    for(const [m,t] of pins)if(!seen.has(m)){t.node.remove();pins.delete(m);}
    for(const b of actions)b.el.classList.toggle("over-enemy",b.overlap);
    drawClocks(clocks,rectangles,body,w,h,top);
    nextStop(game,seen,w,h);
    DamageReadout.layout(by("numbers"),rectangles,anchor.x,w,h,top);
    const dir=by("bearing"),goal=s.guide;
    dir.hidden=!goal||seen.has(goal)||!!s.aim||Math.hypot(goal.x-p.x,goal.z-p.z)<6;
    if(!dir.hidden){
      const area=globalThis.GrandeWorld?GrandeWorld.at(p):window.GrandeRegion;
      const bend=area?area.waypoint?.(p,goal):window.GrandeCity?.waypoint(p,goal);
      const dx=(bend||goal).x-p.x,dz=(bend||goal).z-p.z;
      dir.firstElementChild.style.transform="rotate("+view.bearing(dx,dz)+"rad)";
      // The next bend supplies a direction only. A partial leg is never the target distance.
      const distance=bend?.distance??Math.hypot(goal.x-p.x,goal.z-p.z);
      put(dir.lastElementChild,(goal.site?.name||goal.name)+" "+Math.ceil(distance)+" m");
      return bend;
    }
  }
  return {field,prize};
}
