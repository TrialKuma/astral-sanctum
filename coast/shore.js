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

// One row per element. Broken hits reuse the same ink and put a separate
// light behind the figures. The light atlas follows the same column order.
const DamageReadout=(()=>{
  const chars="0123456789!,";
  // Upright lining figures. Keep counters open at the scale of a basic hit.
  const glyphs=[
    [68,"M34 -1C57 -1 67 22 67 50S57 101 34 101S1 78 1 50S11 -1 34 -1ZM34 7C22 7 18 25 18 50S22 93 34 93S50 75 50 50S46 7 34 7Z"],
    [47,"M1 18L29 0H33V82Q33 94 47 96V100H0V96Q16 94 16 82V19L3 23Z"],
    [64,"M3 26Q7 -1 34 -1Q62 -1 62 25Q62 45 41 64L17 86H43Q55 86 60 74L64 75L59 100H1V94L31 59Q45 42 45 28Q45 11 29 11Q15 11 8 28Z"],
    [62,"M4 21Q12 -1 34 -1Q58 -1 58 20Q58 36 39 46Q61 49 61 69Q61 88 41 97Q18 107 1 93L5 76H9Q14 93 29 93Q44 93 44 72Q44 50 18 52V46Q42 39 42 23Q42 10 29 10Q17 10 9 24Z"],
    [72,"M44 0H55V65H72L69 75H55V86Q55 95 65 96V100H29V96Q40 94 40 86V75H0V68ZM40 20L12 65H40Z"],
    [61,"M11 1H45Q54 1 58 -2L59 0L54 15H18L14 39C38 31 60 42 60 67Q60 87 42 96Q20 107 1 94L5 76H9Q14 93 29 93Q43 93 43 71Q43 44 6 50L4 48Z"],
    [66,"M57 -2L59 4Q26 15 19 47Q28 38 40 38Q65 38 65 67Q65 101 33 101Q1 101 1 62Q1 17 57 -2ZM18 59Q18 93 34 93Q49 93 49 68Q49 47 34 47Q24 47 18 55Z"],
    [63,"M5 -2Q10 1 24 1H62V7L29 100H11L49 15H22Q10 15 5 28H1Z"],
    [63,"M17 49Q4 40 4 25Q4 -1 32 -1Q59 -1 59 23Q59 36 44 46Q62 58 62 73Q62 101 31 101Q1 101 1 76Q1 60 17 49ZM38 42Q47 35 47 23Q47 6 32 6Q18 6 18 19Q18 30 38 42ZM23 53Q14 61 14 75Q14 94 31 94Q48 94 48 79Q48 68 23 53Z"],
    [66,"M9 102L7 96Q40 85 47 53Q38 62 26 62Q1 62 1 33Q1 -1 33 -1Q65 -1 65 38Q65 83 9 102ZM48 41Q48 7 32 7Q17 7 17 32Q17 53 32 53Q42 53 48 45Z"],
    [21,"M3 4L10 -1L18 4L13 68H8ZM1 91L10 82L20 91L10 100Z"],
    [23,"M4 100Q14 94 12 91L3 84L11 75Q20 78 20 86Q20 96 7 104Z"]
  ];
  // Small caps are cut to keep the bowls and horizontal strokes open.
  const caps={
    W:[109,"M0 0H35V6Q27 7 30 18L43 69L56 0H67L82 69L95 16Q97 7 88 6V0H109V6Q104 7 102 17L81 101H71L55 35L41 101H30L9 18Q7 7 0 6Z"],
    E:[66,"M0 0H62V25H57Q54 9 38 9H28V44H40Q49 44 50 32H55V65H50Q49 53 40 53H28V81Q28 91 38 91Q57 91 61 73H66L64 100H0V94Q9 94 9 83V17Q9 6 0 6Z"],
    A:[78,"M34 -1H45L70 84Q73 94 79 94V100H45V94Q55 94 52 84L48 70H22L18 84Q15 94 24 94V100H0V94Q6 94 9 83ZM25 60H45L35 22Z"],
    K:[78,"M0 0H37V6Q28 6 28 17V46L54 14Q60 6 50 6V0H76V6Q69 6 63 14L42 40L69 84Q75 94 80 94V100H55L29 54V83Q29 94 38 94V100H0V94Q9 94 9 83V17Q9 6 0 6Z"],
    C:[68,"M63 5L65 34H60Q56 8 41 8Q21 8 21 50Q21 92 42 92Q56 92 63 66H68L65 94Q55 101 40 101Q1 101 1 50Q1 -1 43 -1Q55 -1 63 5Z"],
    R:[85,"M0 0H41Q74 0 74 26Q74 43 55 51L75 84Q82 94 89 95V100H68Q61 99 56 90L37 56H29V83Q29 94 40 95V100H0V95Q11 94 11 83V17Q11 6 0 5ZM29 10V47H36Q55 47 55 28Q55 10 36 10Z"],
    I:[38,"M0 0H38V6Q29 6 29 17V83Q29 94 38 94V100H0V94Q9 94 9 83V17Q9 6 0 6Z"],
    T:[72,"M1 0H71L72 29H67Q62 9 49 9H46V83Q46 94 57 94V100H15V94Q26 94 26 83V9H23Q10 9 5 29H0Z"],
    S:[59,"M53 5L55 29H50Q47 8 31 8Q17 8 17 21Q17 30 36 40Q58 52 58 72Q58 101 26 101Q13 101 3 95L1 67H6Q11 92 28 92Q42 92 42 77Q42 66 24 57Q2 45 2 28Q2 -1 32 -1Q44 -1 53 5Z"],
    B:[70,"M0 0H37Q66 0 66 23Q66 39 48 46Q69 51 69 71Q69 100 38 100H0V94Q9 94 9 83V17Q9 6 0 6ZM28 9V43H33Q46 43 46 25Q46 9 33 9ZM28 52V81Q28 91 35 91Q49 91 49 72Q49 52 34 52Z"]
  };
  const inks={none:"#ffffff",fire:"#ff795f",ice:"#82d6ff",wind:"#66dcb0",
    earth:"#d38c51",dark:"#c29afe",light:"#fff2af"};
  const elements=Object.keys(inks),tiers=[.52,.75,1];
  function image(width,height,body){
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${body}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  // Bake the ink keyline and penumbra as static vector layers. No live
  // text filter or highlight pass, regardless of the number of projectiles.
  function ink(id,fill,stroke){
    return `<use href="#${id}" fill="#101a20" stroke="#101a20" stroke-width="${stroke+6}" opacity=".34" y="2"/>
      <use href="#${id}" fill="#142027" stroke="#142027" stroke-width="${stroke}" opacity=".9" y="1"/>
      <use href="#${id}" fill="${fill}" stroke="${fill}" stroke-width="${stroke>8?0:1.4}"/>`;
  }
  function sheet(paths,width,colors,stroke){
    const defs=`<g id="glyphs" fill-rule="evenodd" stroke-linejoin="round">${paths}</g>`;
    const rows=colors.map((color,row)=>
      `<g transform="translate(0 ${row*124+11})">${ink("glyphs",color,stroke)}</g>`).join("");
    return image(width,124*colors.length,`<defs>${defs}</defs>${rows}`);
  }

  function lettering(word,tracking){
    let x=0,paths="";
    for(const ch of word){
      if(ch===" "){x+=38;continue;}
      const [advance,d]=caps[ch];
      paths+=`<path transform="translate(${x} 0)" d="${d}"/>`;
      x+=advance+tracking;
    }
    return {paths,width:x-tracking};
  }

  function stampSheet(layer){
    const labels={};
    let x=0,paths="";
    for(const word of ["WEAK","CRIT","RESIST","WEAK CRIT","RESIST CRIT"]){
      const mark=lettering(word,12);
      labels[word]={start:x,width:mark.width+48};
      paths+=`<g transform="translate(${x+24} 0)">${mark.paths}</g>`;
      x+=labels[word].width;
    }
    layer.style.setProperty("--hit-caps",sheet(paths,x,["#fff2d4"],14));
    return {labels,width:x};
  }

  function breakSeal(){
    const mark=lettering("BREAK",24);
    return image(840,160,`<defs>
      <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#fff0be"/><stop offset=".58" stop-color="#f1d18c"/><stop offset="1" stop-color="#d3aa64"/>
      </linearGradient>
      <path id="rule" fill-rule="evenodd" d="M6 80L98 76L118 58L140 80L118 102L98 84ZM106 80L118 92L130 80L118 68ZM112 80L118 74L124 80L118 86Z"/>
      <g id="seal" fill-rule="evenodd" stroke-linejoin="round">
        <use href="#rule"/><use href="#rule" transform="translate(840 0) scale(-1 1)"/>
        <g transform="translate(${(840-mark.width)/2} 30)">${mark.paths}</g>
      </g>
    </defs>${ink("seal","url(#brass)",6)}`);
  }

  const noteColors={
    "#7fffb0":"#ade8bd","#86ffe1":"#ade5ce","#fb7185":"#f79d8a",
    "#ffe3a6":"#f6dda5","#67e8f9":"#b7e5e6","#ffdf89":"#efcf8d"
  };
  function paint(layer,n,e,w,h){
    if(n.readout?.event===e&&n.readout.w===w&&n.readout.h===h)return n.readout;
    n.lane=null;
    if(n.readout?.gain)n.removeAttribute("aria-label");
    if(e.digits===undefined){
      delete n.dataset.tier;delete n.dataset.ink;
      if(e.gains?.length){
        n.className="notice hit-gain";
        n.setAttribute("aria-label",e.text);
        // Measure the actual playfield. A narrow phone and a portrait
        // window on a desktop both keep the original compact receipts.
        const size=w>h?Math.max(13,Math.min(26,Math.round(Math.min(w/78,h/46)))):13;
        n.style.color="";n.style.fontSize=size+"px";
        n.replaceChildren();
        let width=0;
        for(const part of e.gains){
          const line=document.createElement("b");
          line.innerHTML=part.material?TideMarks.material(part.material):TideMarks.attribute(part.key);
          line.append(part.value);n.append(line);
          const units=Array.from(part.value).reduce((v,c)=>v+(c.charCodeAt(0)>255?1.04:c==="%"?.92:.68),0);
          width=Math.max(width,(1.58+units)*size);
        }
        return n.readout={event:e,w,h,half:Math.ceil(width/2),hh:Math.ceil(e.gains.length*size*.75),gain:true};
      }
      n.textContent=e.text;
      if(e.text==="BREAK"){
        if(!layer.seal){
          layer.style.setProperty("--hit-seal",breakSeal());layer.seal=true;
        }
        const size=Math.min(26,Math.max(19,Math.min(w,h)*.055));
        n.className="notice hit-break";
        n.style.color="transparent";n.style.fontSize=size+"px";
        return n.readout={event:e,w,h,half:size*3.39+2,hh:size*.65+2};
      }
      const size=e.size||15;
      n.className="notice hit-note";
      n.style.color=noteColors[e.color]||e.color;n.style.fontSize=size+"px";
      const width=Array.from(e.text).reduce((v,c)=>v+(c.charCodeAt(0)>255?1.02:.62),0);
      return n.readout={event:e,w,h,half:Math.min(w*.38,Math.max(13,width*size/2+5)),hh:size*.66+2};
    }
    if(!layer.hitSheet){
      const paths=glyphs.map(([w,d],i)=>`<path transform="translate(${100*i+50-w/2} 0)" d="${d}"/>`).join("");
      layer.style.setProperty("--hit-sheet",sheet(paths,100*chars.length,Object.values(inks),6));layer.hitSheet=true;
      // Start the small halo sheet with the first regular hit, off the page's
      // loading path. A short burst may end before a cold request finishes.
      if(!e.broken&&window.Image){
        const light=new window.Image();
        light.fetchPriority="low";
        light.src="./coast/assets/ui/break-focus.webp";
      }
    }
    const weak=e.affinity==="weak",resist=e.affinity==="resist";
    const label=[weak?"WEAK":resist?"RESIST":"",e.crit?"CRIT":""].filter(Boolean).join(" ");
    const tier=Number(weak||!!e.crit)+Number(!!e.broken);
    const base=Math.min(50,Math.max(30,Math.min(w,h)*.096))*(e.compact?.85:1);
    const mark=label?Math.max(12,Math.round(base*(tier ? .345 : .31))):0;
    const ink=Object.hasOwn(inks,e.element)?e.element:"none";
    const row=elements.indexOf(ink)*100/(elements.length-1);
    n.className="damage hit-readout";
    n.dataset.tier=String(tier);n.dataset.ink=ink;
    n.replaceChildren();
    let labelWidth=0;
    if(label){
      const atlas=layer.stamps??=stampSheet(layer);
      const {start,width}=atlas.labels[label];
      const tag=document.createElement("b");
      tag.textContent=label+" ";tag.style.fontSize=mark+"px";
      labelWidth=mark*width/124;
      tag.style.width=labelWidth+"px";
      tag.style.backgroundSize=100*atlas.width/width+"% 100%";
      tag.style.backgroundPosition=100*start/(atlas.width-width)+"% 0";
      n.append(tag);
    }
    const run=document.createElement("em");
    if(e.broken)run.className="break-focus";
    let width=20;
    for(const ch of e.digits+(e.crit?"!":"")){
      const i=chars.indexOf(ch);
      if(i<0)continue;
      const advance=glyphs[i][0]+8;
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
    const half=Math.max(width*size/124,labelWidth)*.585+3;
    const hh=(size+mark+(e.broken&&label?size*.055:0))*.54+2;
    return n.readout={event:e,w,h,half,hh,damage:true};
  }
  function pin(n,x,y,boxes){
    n.hidden=false;
    n.lane=[Math.round(x),Math.round(y),n.readout.half,n.readout.hh];
    boxes.push(n.lane);
    n.style.translate=n.lane[0]+"px "+n.lane[1]+"px";
  }

  // A hit belongs on the ray from the hero through the target. Only try a
  // vertical offset when a health rail, another hit or the screen blocks it.
  function place(n,hero,boxes,w,h,top){
    const {half,hh,damage,gain}=n.readout;
    const x=gain?hero[0]+hero[2]+8+half:n.anchor.x,y=gain?hero[1]:n.anchor.y;
    const dx=x-hero[0],dy=y-hero[1],len=Math.hypot(dx,dy);
    const ux=len>2?dx/len:0,uy=len>2?dy/len:-1;
    const min=top+hh,max=h-hh-3;
    const clampX=u=>Math.min(w-half-3,Math.max(half+3,u));
    const clampY=v=>Math.min(max,Math.max(min,v));
    const overlaps=(b,u,v)=>Math.abs(b[0]-u)<b[2]+half+2&&Math.abs(b[1]-v)<b[3]+hh+3;
    let px=clampX(x),py=clampY(y),best=Infinity;
    // Do not alternate columns or follow the player once the hit is placed.
    // Receipts stay in a single column on the right, even for split drops.
    for(let d=damage?16:0;d<=(damage?112:0);d+=8){
      const u=clampX(x+ux*d),base=clampY(y+uy*d);
      for(const dir of [-1,1]){
        let v=base;
        while(v>=min&&v<=max){
          const b=boxes.find(b=>overlaps(b,u,v));
          if(!b){
            const miss=Math.abs((u-x)*uy-(v-y)*ux);
            const behind=(u-x)*ux+(v-y)*uy< -8;
            const cost=damage?Math.hypot(u-x,v-y)+miss*2+(behind?h:0):Math.abs(v-base);
            if(cost<best){px=u;py=v;best=cost;}
            break;
          }
          v=b[1]+dir*(b[3]+hh+4);
        }
      }
      if(best<=d+2)break;
    }
    pin(n,px,py,boxes);
  }
  const visibleHits=new Map(),maxHits=4,fresh=[];
  function layout(layer,rectangles,hero,w,h,top,receipt=hero){
    const nodes=layer.children;
    // Existing numbers own their screen pixels until they expire. Reserve
    // those rectangles before placing anything that arrived this frame.
    visibleHits.clear();fresh.length=0;
    for(let j=nodes.length-1;j>=0;j--){
      const n=nodes[j];
      if(!n.anchor)continue;
      const {event:e}=n.anchor;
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
      if(stamp.damage&&(e.t<.191||!stamp.settled)){
        // A single impact curve for all tiers, including stacked criticals.
        const t=e.t??.191,rise=1-Math.pow(1-Math.min(1,t/.072),3);
        const rest=Math.min(1,Math.max(0,(t-.072)/.119));
        const scale=t>=.191?1:.92+.12*rise-.04*rest*rest*(3-2*rest);
        n.style.transform="translate(-50%,-50%) scale("+scale+")";
        stamp.settled=t>=.191;
      }
      if(n.lane)rectangles.push(n.lane);
      else fresh.push(n);
    }
    for(const n of fresh)place(n,n.readout.gain?receipt:hero,rectangles,w,h,top);
    fresh.length=0;
  }
  return {layout};
})();

// All labels and numbers use CSS pixels in the canvas' own coordinate system.
function makeShoreHUD(view){
  const by=id=>document.getElementById(id),layer=by("field-labels"),pins=new Map();
  const project=(m,h)=>view.screenPoint(m.x,view.ground(m.x,m.z)+h,m.z);
  const timers=new Map(),locals=by("play-hud").getElementsByClassName("npc");
  function landmarks(g,top,dock,w){
    const s=g.state,p=s.player,blocked=!s.running||s.aim||s.travel||g.inCombat();
    // Fixed interaction slots remain tappable while the camera turns.
    const away=blocked||s.dwelling?.inside||s.reach?.active||s.court?.inside;
    by("beacon-use").hidden=!!away||!Coast.waypoints.some(a=>s.beacons[a.id]&&Math.hypot(p.x-a.x,p.z-a.z)<2.35);
    by("forge-use").hidden=!!away||!g.nearForge();
    for(const b of locals){
      if(b.hidden||!b.anchor||b.classList.contains?.("in-action"))continue;
      const ax=Math.round(b.anchor.x),y=Math.round(b.anchor.y);
      if(ax<0||ax>w||y<0||y>layer.clientHeight){b.style.visibility="hidden";continue;}
      b.style.visibility="";
      // Avoid the fixed journal, but keep a label still as the player or
      // contextual actions pass it. Use the cached top controls only.
      const h=layer.clientHeight,phone=w<=640||h<=540;
      const half=22+Math.ceil(b.textContent.length*5.8);
      let x=Math.max(half+4,Math.min(w-half-4,ax)),bottom=y;
      if(phone)[x,bottom]=plateSlot(x,y,38,7,w,h,headerZones,half+3,half+3,108);
      b.style.setProperty("--pin-shift",Math.max(-half+10,Math.min(half-10,ax-x))+"px");
      track(b,x,bottom);
      dock.push([x,bottom-(phone?16:12),half,phone?21:14]);
    }
    const info=by("resonate-use"),pick=Rift.order.find(i=>s.imprints[Rift.skills[i].id]&&!s.unlockedSkills[i]);
    info.hidden=!!(blocked||pick===undefined);
    if(!info.hidden&&info.dataset.imprint!==Rift.skills[pick].id){
      info.dataset.card=pick;
      info.dataset.imprint=Rift.skills[pick].id;
      info.innerHTML=TideMarks.portrait(pick);
      info.append("共鸣 · "+Rift.skills[pick].name);
    }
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
  function drawClocks(clocks,boxes,w,h){
    // A spent site's clock is a ground label. Keep it attached even when
    // the player, an enemy or a skill button crosses its position.
    for(const [m,node] of timers)if(!clocks.has(m)){node.remove();timers.delete(m);}
    for(const [m,left] of clocks){
      const a=m.site,point=project(a,.16),x=Math.round(point.x),y=Math.round(point.y)-12;
      let node=timers.get(m);
      if(x< -22||x>w+22||y< -15||y>h+27||view.visiblePin?.(a)===false){
        if(node)node.hidden=true;
        continue;
      }
      if(!node){
        node=document.createElement("span");node.className="recharge";node.dataset.site=a.id;
        node.innerHTML="<b></b><i></i>";
        layer.append(node);timers.set(m,node);
      }
      node.hidden=false;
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
  const headerZones=[];
  function dockBounds(w,h){
    const bar=by("skillbar"),roll=by("roll"),basic=by("basic"),party=by("field-party"),talk=by("speak");
    const quest=by("quest"),route=by("bearing"),resonate=by("resonate-use"),beads=by("beads");
    const actions=[by("beacon-use"),by("forge-use"),by("station"),by("bag-open"),by("route-map"),by("road-closure")];
    const key=[w,h,beads.childElementCount,by("road-closure").textContent,...actions.map(b=>b.hidden),bar.dataset.loadout,party.childElementCount,talk.hidden,talk.textContent,quest.hidden,quest.textContent,
      route.hidden,route.textContent,resonate.hidden,resonate.textContent].join("/");
    if(key===lastDock&&bar.firstElementChild===lastCard)return zones;
    lastCard=bar.firstElementChild;
    const frame=layer.getBoundingClientRect();
    const controls=[...bar.querySelectorAll("button:not([hidden])")];
    controls.push(basic,roll,by("build-open"),by("open-settings"),by("show-map"),beads);
    if(party.childElementCount)controls.push(party);
    if(!talk.hidden)controls.push(talk);
    for(const el of actions)if(el.hidden===false)controls.push(el);
    for(const el of [quest,route,resonate])if(!el.hidden)controls.push(el);
    zones=[];headerZones.length=0;
    for(const el of controls){
      const box=el.getBoundingClientRect();
      if(!box.width)continue;
      // A skill has a cost above the icon, but no label below it.
      const pip=el.dataset.skill!=null?box.height*.12:0;
      const action=pip>0||el===roll||el===basic;
      const x=box.left-frame.left+box.width/2,y=box.top-frame.top+box.height/2;
      zones.push([x,y-pip/2,box.width/2+3,(box.height+pip)/2+(action?0:10)]);
      if(el===quest||el===route||el===resonate||el===beads||el.id==="show-map")headerZones.push(zones[zones.length-1]);
    }
    lastDock=controls.length===zones.length?key:"";
    return zones;
  }
  // Fit the whole plate, including the disc to the left of the HP fill.
  // Only a collision can move it away from the projected head.
  function plateSlot(x,y,above,below,w,h,dock,left,right,limit){
    const clampX=u=>Math.max(left,Math.min(w-right,u));
    const cx=clampX(x),cy=Math.max(above,Math.min(h-below,y));
    const overlaps=(u,v,b)=>u+right>b[0]-b[2]&&u-left<b[0]+b[2]&&v+below>b[1]-b[3]&&v-above<b[1]+b[3];
    if(!dock.some(b=>overlaps(cx,cy,b)))return [cx,cy];
    let best=Infinity,px=cx,py=cy;
    const candidates=[cx];
    for(const [u,v,a,b] of dock){
      if(Math.abs(v-y)>b+above+limit)continue;
      for(const t of [u-a-right,u+a+left])if(t>=left&&t<=w-right&&Math.abs(t-cx)<limit)candidates.push(t);
    }
    for(const u of candidates){
      for(const sign of [1,-1]){
        let v=cy,hit;
        while((hit=dock.find(b=>overlaps(u,v,b)))){
          v=sign>0?Math.ceil(hit[1]+hit[3]+above+1):Math.floor(hit[1]-hit[3]-below-1);
          if(v<above||v>h-below||Math.abs(v-y)>limit)break;
        }
        const score=(u-x)**2+(v-y)**2;
        if(!hit&&score<best){best=score;px=u;py=v;}
      }
    }
    return [px,py];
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
    node.className=hero?"vessel pilot":site.isBoss?"vessel boss":site.elite?"vessel elite":site.resource?"vessel resource":"vessel";
    node.innerHTML="<strong></strong><div><span class='echo'></span><i></i><b></b></div><em><i></i></em><small></small>";
    layer.append(node);
    const pin={node,echo:node.querySelector(".echo"),prize:node.children[0],hp:node.querySelector("div i"),count:node.querySelector("b"),
      extra:node.children[2],label:node.lastElementChild};
    if(site&&!site.resource){
      // Share the HP rail's visibility, clipping and lifetime. The fill
      // scales independently, so a hit never stretches the element badge.
      pin.anchor=document.createElement("span");
      pin.anchor.className="crest-anchor";
      pin.anchor.innerHTML=TideMarks.crest(site.element,true);
      node.children[1].append(pin.anchor);
      pin.crest=pin.anchor.firstElementChild;
    }
    return pin;
  }
  const hero=make(true);
  let docked=false;
  // Separate the player's gauge from the field of enemy nameplates. Neither
  // changes sides or asks another label to move as an opponent passes.
  const track=(el,x,y)=>{el.style.transform="translate("+Math.round(x)+"px,"+Math.round(y)+"px) translate(-50%,-100%)";};
  const fill=(el,x)=>{el.style.transform="scaleX("+Math.min(1,Math.max(0,x))+")";};
  const put=(el,s)=>{if(el.textContent!==s)el.textContent=s;};
  // The camp is a walk-in healing area, separate from the nearby travel crystal.
  // Pin its actual centre even before the first healing tick or at full health.
  let springPin;
  function markSpring(game,stat,boxes,body,w,h,top){
    const s=game.state,p=s.player,centre=Coast.warps?.[game.zone?.()];
    if(!centre||s.dwelling?.inside||s.reach?.active||s.court?.inside||s.travel||s.fallenAt!=null)return false;
    const [x,z]=centre,d=Math.hypot(p.x-x,p.z-z),inside=d<Coast.spring.radius;
    if(d>32)return false;
    const spot={x,z};
    if(!inside&&view.visiblePin?.(spot)===false)return false;
    const close=inside&&docked;
    const at=close?{x:w/2,y:h-68}:project(spot,1.46);
    if(at.behind||at.x<0||at.x>w||at.y>h||at.y<top-12)return false;
    const recovering=inside&&p.hp<stat.maxHp&&!game.gm?.flags.stopRegen;
    const status=inside?(game.gm?.flags.stopRegen?"回复暂停":recovering?"回复中":"已满血"):Math.round(d)+" m";
    const compact=d>18,half=compact?16:status.length>4?70:64;
    const cx=Math.round(Math.max(half+4,Math.min(w-half-4,at.x)));
    let cy=Math.round(at.y-12);
    if(!close&&Math.abs(cx-body[0])<body[2]+half+5&&Math.abs(cy-body[1])<body[3]+19)cy=Math.round(body[1]-body[3]-21);
    const clear=y=>y>=top+15&&y<h-15&&!boxes.some(b=>Math.abs(cx-b[0])<b[2]+half&&Math.abs(y-b[1])<b[3]+15);
    if(!clear(cy)){
      const free=[cy-32,cy+32,cy-64,cy+64].find(clear);
      if(free==null)return false;
      cy=free;
    }
    if(!springPin){
      springPin=document.createElement("span");
      springPin.className="spring-pin";
      springPin.innerHTML='<i aria-hidden="true"></i><b>回血点</b><em></em>';
      layer.append(springPin);
    }
    springPin.hidden=false;
    springPin.classList.toggle("compact",compact);
    springPin.classList.toggle("healing",recovering);
    put(springPin.lastElementChild,status);
    track(springPin,cx,cy+14);
    boxes.push([cx,cy,half,16]);
    return true;
  }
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
    if(!window.Grande||w>=h||seen.size||guide||aim||fallenAt!=null||game.inCombat()||game.state.court?.inside||game.state.reach?.active||game.state.dwelling?.inside)return;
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
    const lift=globalThis.GrandeSeaForms?.pinLift?.(a)||0;
    const h0=((head[a.skin]||head[a.kind]||2.5)+lift)*(fixed?1:a.size);
    const region=globalThis.GrandeWorld?.get(a.home)??window.GrandeRegion;
    return region?.pinHeight?.(a)??a.labelHeight??(h0+(fixed ? .09 : .23));
  }
  let farGoal=false,portTurn;
  function guide(game,stats){
    const s=game.state,{player:p,guide:goal}=s,dir=by("bearing");
    if(!s.tracking||s.dwelling?.inside||s.court?.inside||s.reach?.active||s.fallenAt!=null||s.travel){
      farGoal=false;dir.hidden=true;view.setTrail?.(null);return;
    }
    const distance=goal?Math.hypot(goal.x-p.x,goal.z-p.z):0;
    const home=goal?.site?.home||goal?.zone||goal?.home;
    const inZone=!home||home===game.zone();
    // Avoid chattering on the edge of a dialogue or combat radius.
    const stop=goal?.pickup?game.catalogue.campaign.tables.formulas.pickupRadius:
      goal?.site?Math.max(2.8,stats.range):2.8;
    if(!goal||distance<=stop)farGoal=false;
    else if(goal.pickup||distance>stop+.45)farGoal=true;
    dir.hidden=!farGoal||!!s.aim;
    let bend;
    if(goal){
      const area=globalThis.GrandeWorld?GrandeWorld.at(p):window.GrandeRegion;
      if(inZone){
        if(home==="port"&&typeof makePortGuide==="function"){
          portTurn??=makePortGuide(Coast);
          bend=portTurn(p,goal);
        }else bend=area?(area.guideWaypoint||area.waypoint)?.(p,goal):window.GrandeCity?.waypoint(p,goal);
      }
      if(!dir.hidden){
        const dx=(bend||goal).x-p.x,dz=(bend||goal).z-p.z;
        dir.firstElementChild.style.transform="rotate("+view.bearing(dx,dz)+"rad)";
        put(dir.lastElementChild,(goal.site?.name||goal.name)+" "+Math.ceil(bend?.distance??distance)+" m");
      }
    }
    if(!view.setTrail)return bend;
    const visible=!dir.hidden&&s.running&&s.recoverUntil==null&&!game.gm&&!game.inCombat()&&
      inZone&&bend!==null&&!goal.aggressive&&(view.shoulder||0)<.65;
    view.setTrail(visible?{player:p,waypoint:bend||goal}:null);
    return bend;
  }
  function field(game,advice){
    const s=game.state,p=s.player,w=layer.clientWidth,h=layer.clientHeight;
    if(!w||!h)return;
    const catalog=game.catalogue,recipe=catalog?.campaign?.tables.formulas;
    const tiny=h<295,spell=s.aim&&!s.aim.cancel?Rift.skills[s.aim.i]:null;
    // Keep the world projection for the runner's footprint only. Shoulder
    // and first-person views share one stable gauge in the bottom HUD.
    const close=view.shoulder||0,stat=game.stats();
    const projected=close<1?project(p,0):null;
    docked=close>(docked ? .32 : .48)||projected?.behind||projected?.y>h-(docked?58:38);
    const foot=docked?{x:w*.5,y:h*.78}:projected;
    const compact=w<532,barWidth=docked?(compact?Math.min(192,Math.round(w*.38)):Math.round(Math.min(318,w*.29))):92;
    const anchor=docked?{x:compact?16+barWidth/2:w*.5,y:h-Math.max(16,Math.min(46,h*.044))}:
      {x:foot.x,y:Math.min(h-6,foot.y+(tiny?32:39))};
    hero.node.classList.toggle("docked",!!docked);
    if(docked&&hero.width!==barWidth){
      hero.width=barWidth;
      hero.node.style.setProperty("--gauge",barWidth+"px");
    }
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
    const height=docked?24:Math.max(18,(foot.y-project(p,2.78).y)*(1-close)+24*close);
    const right=view.groundVector(1,0);
    const px=docked?18:(view.screenPoint(p.x+right.x,view.ground(p.x,p.z),p.z+right.z).x-foot.x)*(1-close)+18*close;
    const dock=dockBounds(w,h).slice();
    const body=[foot.x,foot.y-height/2,Math.max(19,px*.86),height/2+6];
    const clocks=new Map();
    const inside=s.court?.inside;
    for(const m of s.mobs){
      if(s.reach?.isolated||s.dwelling?.inside)break;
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
      const a=m.site;
      if(dist2>38*38&&!(a.resource&&priority))continue;
      if(!game.available(m))continue;
      const combat=(globalThis.GrandeWorld?GrandeWorld.get(a.home):window.GrandeRegion)?.combat;
      const vitals=combat?.vitals?.(m);
      const pool=vitals?.maxHp??m.maxHp;
      if(!a.resource&&!(m.hp>0&&pool>0))continue;
      const pt=project(m,vitals?.labelHeight??pinHeight(a));
      if(pt.behind||pt.x<0||pt.x>w||pt.y>h||view.visiblePin?.(m)===false)continue;
      if(pt.y<3&&(close<=.65||project(m,0).y<=top))continue;
      const focused=line?Rift.contains(spell,line,m):m===target;
      const idle=!a.resource&&!a.elite&&!a.isBoss&&!a.leader&&!focused&&!vitals&&
        !m.warn&&!m.aggressive&&m.hp>=m.maxHp&&!(m.st<m.maxSt||m.red>0||m.broken>0);
      if(idle&&game.inSight?.(m)===false)continue;
      list.push({m,a,pt,vitals,combat,priority,focused,idle,pool});
    }
    hero.node.hidden=false;
    track(hero.node,anchor.x,anchor.y);
    dock.push([anchor.x,anchor.y-12,barWidth*.5+4,docked?22:16]);
    landmarks(game,top,dock,w);
    const rectangles=[...dock,body],plates=dock.slice(),announced=new Set();
    // Keep the order stable within each group. Quiet members make room
    // for combat information, never the reverse.
    list.sort((a,b)=>a.idle-b.idle);
    for(const {m,a,pt,vitals,combat,priority,focused,idle,pool} of list){
      if(!pins.has(m))pins.set(m,make(false,a));
      const t=pins.get(m),el=t.node;
      el.dataset.mob=a.id;
      const pack=!!m.group;
      const showReward=!idle&&!a.elite&&(!pack||!announced.has(m.group));
      if(pack){if(showReward)announced.add(m.group);el.dataset.member=String(m.member);}
      el.classList.toggle("idle",idle);
      t.prize.hidden=!showReward;
      el.classList.toggle("pack",pack);
      if(t.crest){
        if(t.crest.dataset.element!==a.element){
          t.anchor.innerHTML=TideMarks.crest(a.element,true);
          t.crest=t.anchor.firstElementChild;t.factor=null;
        }
        const factor=Rift.affinity(stat,spell,a.element);
        if(factor!==t.factor){
          t.factor=factor;
          const mark=factor>1?"up":factor<1?"down":"";
          if(mark)t.crest.dataset.advantage=mark;
          else delete t.crest.dataset.advantage;
          t.crest.setAttribute("aria-label",TideMarks.elementName(a.element)+(mark?mark==="up"?" · 克制":" · 抵抗":""));
        }
      }
      if(a.elite){
        if(!t.elite){
          t.elite=true;
          el.setAttribute("aria-label",a.name+" · 精英");
        }
      }else if(showReward){
        const {qty}=game.reward(m),skill=!s.unlockedSkills[a.unlockSkill]&&Rift.skills[a.unlockSkill];
        const key=[game.hero,s.worldTier,a.loot,qty,skill?.id,a.loot==="silk"?s.bag.silk:""].join("-");
        if(el.dataset.reward!==key||t.rules!==CoastBalance.live||t.recipe!==recipe){
          t.rules=CoastBalance.live;
          t.recipe=recipe;
          const gains=qty?game.gainStats(a.loot,qty):[];
          const label=gains.map(v=>TideMarks.attribute(v.key)+v.value).join(" ");
          const drops=recipe?GrandeProgression.materialDrops(a,catalog.rift,recipe):[];
          const bonus=drops.length>0||skill||!qty;
          t.prizeHalf=bonus?(label?84:62):0;
          t.prize.replaceChildren();
          if(label)t.prize.innerHTML=label;
          if(bonus){
            const item=document.createElement("u");
            if(drops.length){
              const materials=drops.flatMap(([,items])=>Object.entries(items));
              // If an imprint or stat is also awarded, show just the material
              // icons here. The pickup still shows the exact quantity.
              const compact=!!(skill||label);
              item.innerHTML=materials.map(([id,n])=>TideMarks.material(id)+(compact?"":"×"+n)).join(compact?"":" ");
              item.setAttribute("aria-label",materials.map(([id,n])=>GrandeProgression.money[id]+" × "+n).join(" · "));
              if(skill)item.append(skill.name);
            }else{
              item.innerHTML=TideMarks.attribute("resource");
              item.append(skill?skill.name:a.name);
            }
            t.prize.append(item);
          }
          t.split=!!a.resource&&(bonus||gains.length>1||gains[0]?.value.length>3||String(m.maxHp).length>3);
          el.classList.toggle("separate-reward",t.split);
          t.prize.style.color="#f1e4cb";
          el.dataset.reward=key;
          el.setAttribute("aria-label",a.name+" · "+prize(game,m));
        }
      }
      const phase=m.broken?"break":m.red>0?"heat":"normal";
      if(el.dataset.phase!==phase)el.dataset.phase=phase;
      el.classList.toggle("focused",focused);
      // A detached core switches from body HP to hit counts, then back again.
      if(t.pool!==pool){t.pool=pool;t.lastHp=undefined;}
      t.count.hidden=!a.resource;
      if(a.resource)put(t.count,String(m.hp));
      health(t,m.hp/pool);
      t.extra.hidden=idle||!m.maxSt;
      if(!t.extra.hidden){
        const recovery=m.broken?1-(vitals?.remaining??m.broken/(m.breakDuration||CoastBalance.live.combat.breakTime)):0;
        fill(t.extra.firstChild,m.broken?recovery:m.st/m.maxSt);
        if(m.red>0&&m.st>0)t.extra.style.setProperty("--clean",(100*(1-m.red/m.st)).toFixed(2)+"%");
        el.classList.toggle("defended",!m.broken&&stat.enemyDefense>0);
      }
      // The impact stamp already announces BREAK. Keep the recovery clock
      // short and constant-width for the entire window.
      const countdown=m.broken&&(!pack||m===target)?Math.ceil(m.broken)+"s":"";
      const info=m.warn?(m.warn.label||({charge:"冲锋",slam:"重砸",boss_clock:"钟摆"}[a.special]||"齐射")+" !"):
        (combat?.status?.(m)||countdown);
      t.label.hidden=!info;put(t.label,info);
      el.classList.toggle("danger",!!m.warn);
      // Include the overhanging disc and any affinity arrow. The compact
      // plate also reserves space for damage numbers and nearby packmates.
      const half=Math.max(a.isBoss?75:a.elite?67:pack?22:idle?28:a.resource?34:42,
        showReward?t.prizeHalf:0,Math.min(w*.45,info.length*5.5));
      const left=pack?7:idle?8:t.crest?12:0,below=info?20:idle?6:4;
      const rail=idle?13:a.elite?26:pack?22:a.isBoss?38:m.maxSt?34:25;
      const above=Math.max(rail+(t.split&&showReward?16:0),t.crest?.dataset.advantage?34:0);
      // At street level the target can fill the screen. Keep its bars
      // below the orb strip even if its head is out of frame.
      const y=close>.65?Math.max(pt.y-3,top+above+3):pt.y-3;
      let x=pt.x,end=y;
      // The moth lifts its feelers as the pollen label opens below both
      // gauges. Reserve the label in screen pixels only for this windup.
      if(m.warn&&a.wild&&a.kind==="lanternmoth"){
        end-=Math.min(below+5,Math.max(0,y-top-above-3));
      }
      if(a.elite)[x,end]=plateSlot(x,y,above,below,w,h,dock,84,71,90);
      else if(idle||pack)[x,end]=plateSlot(x,y,above,below,w,h,plates,half+2*left,half,66);
      el.classList.toggle("protected",!!priority);
      // The sigil overhangs the rail. Don't leave its lower edge in the
      // viewport after the last HP pixel has scrolled out above the frame.
      if(t.anchor)t.anchor.hidden=Math.round(end)<=(t.extra.hidden?0:6);
      track(el,x,end);
      seen.add(m);
      const box=[x-left,end+(below-above)*.5,half+left,(above+below)*.5];
      rectangles.push(box);
      plates.push(box);
      if(m===target){
        // Also keep new numbers clear of the impact itself.
        const foot=project(m,0),extent=Math.max(16,px*a.size);
        rectangles.push([foot.x,(pt.y+foot.y)/2,extent*1.23,(foot.y-pt.y)/2+extent*.37]);
      }
    }
    for(const [m,t] of pins)if(!seen.has(m)){t.node.remove();pins.delete(m);}
    if(!markSpring(game,stat,rectangles,body,w,h,top)&&springPin)springPin.hidden=true;
    drawClocks(clocks,rectangles,w,h);
    if(!s.tracking)nextStop(game,seen,w,h);
    else if(nearby)nearby.hidden=true;
    // The close camera docks HP to the bottom. Its synthetic foot point
    // would put a pickup on top of the facing arrow, below the weapon.
    const receipt=docked?[w*.5,h*.59,Math.max(19,Math.min(w*.078,h*.085))]:body;
    DamageReadout.layout(by("numbers"),rectangles,body,w,h,top,receipt);
    return guide(game,stat);
  }
  return {field,prize};
}
