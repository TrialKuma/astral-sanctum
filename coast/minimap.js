"use strict";

// Both map scales use the same visual language. Local points are a drawing
// layer only: dragging the chart over a monster always pans the map.
const CoastMapPoints=(()=>{
  function tier(site){
    if(site.challenge)return 4;
    if(site.isBoss||site.leader||site.seal||site.type==="warden")return 3;
    if(site.elite)return 2;
    return site.resource?0:1;
  }
  function paint(c,x,y,kind,unit,hazard=false){
    const outline="#10202b",r=[3,3.9,6,8.3,9.5][kind]*unit;
    c.save();c.translate(x,y);
    c.strokeStyle=outline;c.lineJoin="round";c.lineWidth=unit*1.65;
    c.fillStyle=["#e5dcbe","#ed8975","#ffb471","#ffe099","#ff6565"][kind];
    function shape(points){
      c.beginPath();
      for(let i=0;i<points.length;i+=2)c.lineTo(r*points[i],r*points[i+1]);
      c.closePath();c.stroke();c.fill();
    }
    if(kind===0)shape([0,-1,.78,0,0,1,-.78,0]);
    else if(kind===1&&hazard){
      c.fillStyle="#ff6565";
      shape([-1.32,1,0,-1.4,1.32,1,0,.38]);
    }else if(kind===1){
      c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();c.fill();
    }else if(kind===2){
      shape([-1,-.34,0,-1,1,-.34,1,.17,0,-.37,-1,.17]);
      shape([-1,.5,0,-.07,1,.5,1,1,0,.48,-1,1]);
    }else if(kind===4){
      // A horned skull remains distinct from the gold story crown at 12 px.
      shape([-1,-.97,-.45,-.57,0,-.73,.45,-.57,1,-.97,.76,.2,.43,.42,.35,.86,-.35,.86,-.43,.42,-.76,.2]);
      c.fillStyle=outline;
      c.fillRect(-r*.56,-r*.21,r*.4,r*.36);
      c.fillRect(r*.16,-r*.21,r*.4,r*.36);
      c.fillRect(-r*.08,r*.55,r*.16,r*.4);
    }else{
      shape([-1,-.54,-.45,-.04,0,-.96,.45,-.04,1,-.54,.72,.66,-.72,.66]);
      c.fillStyle=outline; c.fillRect(-r*.56,r*.28,1.12*r,.14*r);
    }
    c.restore();
  }
  function paintEvent(c,x,y,kind,done,unit){
    const r=6.8*unit;
    c.save();c.translate(x,y);
    c.strokeStyle="#0d1e28";c.lineJoin="round";c.lineWidth=unit*1.55;
    c.fillStyle=done?"#82bba9":kind==="adventure"?"#ffe07d":kind==="altar"?"#d79eff":kind==="purifier"?"#6ef7d4":"#ff9c6b";
    c.beginPath();
    const pts=kind==="adventure"?[0,-1.15,.34,-.34,1.15,0,.34,.34,0,1.15,-.34,.34,-1.15,0,-.34,-.34]:
      kind==="altar"?[0,-1.15,.76,-.22,.76,.52,0,1.12,-.76,.52,-.76,-.22]:
      [-.68,.95,-.56,-.64,0,-1.15,.56,-.64,.68,.95];
    for(let i=0;i<pts.length;i+=2)c.lineTo(r*pts[i],r*pts[i+1]);
    c.closePath();c.stroke();c.fill();
    c.restore();
  }
  function draw(canvas,game,project,placed,width,height,scale){
    if(!canvas)return;
    const ratio=Math.min(2,window.devicePixelRatio||1);
    const w=Math.round(width*ratio),h=Math.round(height*ratio);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const c=canvas.getContext("2d");
    c.setTransform(ratio,0,0,ratio,0,0);
    c.clearRect(0,0,width,height);
    const bands=[[],[],[],[],[]],s=game.state;
    const unit=Math.min(1.25,(width<480?.84:1)+.09*(scale-1));
    for(const head of s.mobs){
      if(head.member||head.site.home!==s.localZone)continue;
      const m=game.available(head)?head:head.group?.find(game.available);
      if(!m)continue;
      const pt=project(m.x,Coast.floor(m.x,m.z)+.3,m.z);
      if(pt.x<0||pt.x>width||pt.y<0||pt.y>height)continue;
      bands[tier(head.site)].push({x:pt.x,y:pt.y,hazard:head.site.hazard});
    }
    // A refuge often sits right next to a boss. Compress the two glyphs at
    // island scale without moving either world anchor or shrinking the button.
    const majors=bands[3].concat(bands[4]);
    for(const pin of placed)if(pin.beacon){
      let nearest=Infinity;
      for(const pt of majors)nearest=Math.min(nearest,Math.hypot(pin.x-pt.x,pin.y-pt.y));
      const base=width<=640?15:18;
      pin.r=Math.max(5,Math.min(base,nearest-10*unit-2));
      const size=(pin.r/base).toFixed(2);
      if(pin.beacon.style.getPropertyValue("--pin-scale")!==size)pin.beacon.style.setProperty("--pin-scale",size);
    }
    // Never move a point into the next street just to fit an icon. Reveal
    // occluded lower tiers as the player zooms in.
    function drawBand(k){
      const radius=[3.6,4.6,7.4,9.6,10][k];
      // At island scale leave negative space between encounters. Small
      // harvest diamonds fill in as the player zooms down to street level.
      const gap=1+Math.max(0,2-scale)*[15,8,4,2,1][k];
      for(const pt of bands[k]){
        let r=radius*unit;
        if(k>=3){
          for(const pin of placed)if(pin.beacon)r=Math.min(r,Math.hypot(pt.x-pin.x,pt.y-pin.y)-pin.r-1);
          if(r<4.5)continue;
        }
        if(placed.some(v=>!(k>=3&&v.beacon)&&(v.x-pt.x)**2+(v.y-pt.y)**2<(r+(v.r??14)+gap)**2))continue;
        paint(c,pt.x,pt.y,k,r/radius,pt.hazard);
        placed.push({x:pt.x,y:pt.y,r,w:r});
      }
    }
    drawBand(4);
    drawBand(3);
    // At the clock tower and academy an event shares a block with a boss.
    // Reserve the crown first. The event returns to full size on zoom.
    for(const ev of Coast.worldEvents||[]){
      if(ev.home!==s.localZone)continue;
      const done=!!s.worldEvents?.[ev.id];
      if(ev.kind==="adventure"&&done)continue;
      const pt=project(ev.x,Coast.floor(ev.x,ev.z)+.5,ev.z);
      if(pt.x<0||pt.x>width||pt.y<0||pt.y>height)continue;
      let r=8*unit;
      for(const pin of placed)r=Math.min(r,Math.hypot(pt.x-pin.x,pt.y-pin.y)-(pin.r??14)-1);
      if(r<4.5)continue;
      paintEvent(c,pt.x,pt.y,ev.kind,done,r/8);
      placed.push({x:pt.x,y:pt.y,r,w:r});
    }
    drawBand(2);
    drawBand(1);
    drawBand(0);
  }
  return {tier,paint,paintEvent,draw};
})();

// A local chart in world metres. Keep a single piece of terrain in memory,
// independent of the WebGL scene, camera zoom and the size of the world.
function makeMiniChart(){
  const tile=document.createElement("canvas"),half=64,scale=4;
  tile.width=tile.height=half*2*scale;
  const g=tile.getContext("2d",{alpha:false});
  const water="#163644",ink="#12252e",shore="#729c89",road="#baab81";
  const city=globalThis.GrandeCity;
  const roads=new Map();
  function paintLine(path,width,fill){
    g.beginPath();
    for(const [x,z] of path)g.lineTo(x,z);
    g.lineWidth=width;g.strokeStyle=fill;g.stroke();
  }
  function northGround(i,x,z){
    // The playable shoreline follows the same sampled bed as the tide.
    // Group equal runs in a row so we never have to paint per screen pixel.
    const {coast,decks}=(i.survey||Coast.region).landscape;
    g.save();g.translate(i.x,i.z);
    const x0=x-i.x-half,z0=z-i.z-half;
    const swatches=[water,"#235060","#547c7d","#39635f"];
    for(let v=z0;v<z0+half*2;v++){
      let last=0,start=x0;
      for(let u=x0;u<=x0+half*2;u++){
        const h=coast(u+.5,v+.5);
        const next=u===x0+half*2||Math.abs(u)>=i.rx||Math.abs(v)>=i.rz||h< -3?0:h<1?1:h<2.8?2:3;
        if(next===last)continue;
        if(last){g.fillStyle=swatches[last];g.fillRect(start,v,u-start,1);}
        start=u;last=next;
      }
    }
    g.fillStyle="#836f55";
    for(const [a,b] of decks)g.fillRect(a-4,b-4,8,8);
    g.restore();
  }
  function terrain(i,x,z){
    const r=i.survey||Coast.region,guild=i.id==="guild",plan=guild&&Grande.plan;
    if(r?.landscape?.coast)northGround(i,x,z);
    else{
      g.beginPath();
      if(r||guild)g.ellipse(i.x,i.z,i.rx*.993,i.rz*.993,0,0,2*Math.PI);
      else for(let j=0;j<192;j++)g.lineTo(...Coast.outline(i,j*Math.PI/96,.993));
      g.closePath();
      g.strokeStyle=shore;g.lineWidth=3;g.stroke();
      g.fillStyle=guild?"#485949":r?"#554d68":"#416453";g.fill();
      for(const [a,b,w,d,rot] of Coast.pools[i.id]||[]){
        g.beginPath();g.ellipse(i.x+a,i.z+b,w,d,rot,0,2*Math.PI);
        g.lineWidth=1.45;g.stroke();g.fillStyle=water;g.fill();
      }
    }
    if(guild){
      g.beginPath();
      for(const [a,b] of plan.wall)g.lineTo(i.x+a,i.z+b);
      g.closePath();g.fillStyle="#646254";g.fill();
      g.fillStyle="#897d62";
      for(const [a,b,w,d] of plan.squares){
        g.beginPath();g.ellipse(i.x+a,i.z+b,w,d,0,0,Math.PI*2);g.fill();
      }
    }
    if(!roads.has(i))roads.set(i,Coast.paths(i));
    const paths=roads.get(i);
    for(const edge of [true,false])paths.forEach((line,j)=>{
      // paths() also adds bridge approaches after the designed streets.
      const width=guild?Math.max(2.2,(plan.roads[j]?.width??6.2)*.74):r?3.25:i.id==="port"?4.4:2.8;
      paintLine(line,width+(edge?1.2:0),edge?"#17293485":road);
    });
    // Use the actual oriented collision rectangles. Doorways and courtyards
    // must stay open even when the facade model is not streamed in yet.
    for(const b of (guild?city?.obstacles:r?.obstacles)||[]){
      const a=i.x+b.x,c=i.z+b.z,pad=half+b.w+b.d;
      if(Math.abs(x-a)>pad||Math.abs(z-c)>pad||b.w+b.d<1.9)continue;
      g.save();
      g.transform(b.c,-b.s,b.s,b.c,a,c);
      g.fillStyle=r?.id==="plorant"?"#2c2943":"#24373d";
      g.fillRect(-b.w,-b.d,2*b.w,2*b.d);
      g.lineWidth=.52;g.strokeStyle="#ead8aa91";g.strokeRect(-b.w,-b.d,2*b.w,2*b.d);
      g.restore();
    }
  }
  // A cut through the actual floor. Leave a void in the atrium and mark
  // only the doors that can be used on this level.
  function courtPlan(x,z,level){
    const site=globalThis.MeridianCourt;
    if(!site||Math.abs(x-Grande.guildX-site.x)>half+38||Math.abs(z-site.z)>half+42)return;
    const q=site.plan,y=level*q.H;
    g.save();g.translate(Grande.guildX+site.x,site.z);
    g.fillStyle="#243238";
    g.fillRect(-q.W,-q.D,q.W*2,q.D*2);
    g.fillStyle="#897d62";
    if(!level)g.fillRect(-q.W,-q.D,q.W*2,q.D*2);
    else for(const f of q.slabs)if(f.y===y)g.fillRect(f.x1,f.z1,f.x2-f.x1,f.z2-f.z1);
    for(const r of q.rooms)if(r.k===level){
      g.fillStyle="#a38a66";g.fillRect(r.x-4.85,r.z-5.5,9.7,11);
    }
    g.fillStyle="#e6c995";
    for(const b of q.blocks)if(b.y===y&&(b.kind==="tower"||b.kind==="bay"))g.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
    for(const b of q.walls)if(b.y===y)g.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
    for(const s of q.stairs)if(y>=s.y&&y<=s.y+s.h){
      const lo=Math.min(s.z0,s.z1),d=Math.abs(s.z1-s.z0);
      g.fillStyle="#544434";g.fillRect(s.x-s.w/2,lo,s.w,d);
      g.fillStyle="#ebca91";
      for(let t=.55;t<d;t+=1.75)g.fillRect(s.x-s.w/2,lo+t,s.w,.67);
    }
    g.fillStyle="#83f6d7";
    for(const d of q.doors)if(d.level===level){
      const w=d.side?1.7:d.w,h=d.side?d.w:1.7;
      g.fillRect(d.x-w/2,d.z-h/2,w,h);
    }
    g.restore();
  }
  // Project the same rotated floors the character walks on. The campus
  // shares a footprint with the market, but not its street map.
  function reachPlan(x,z,reach){
    for(const site of Coast.reaches?.plots||[]){
      if(Math.abs(site.x-x)>half+site.radius||Math.abs(site.z-z)>half+site.radius)continue;
      const P=site.plan,on=reach?.plot===site;
      const h=on?reach.level:site.campus?-44.36:0;
      const y=h<0?h< -38?-44.36:-32.6:Math.round(h/P.H)*P.H;
      g.save();g.translate(site.x,site.z);g.rotate(-site.rot);
      if(site.campus&&on){
        g.fillStyle="#112631";
        const q=site.local(x,z),side=half*1.6;
        g.fillRect(q.x-side,q.z-side,side*2,side*2);
      }
      for(const slab of P.slabs){
        if(Math.abs(slab.y-y)>.05&&!(site.campus&&slab.type==="old"&&y< -38))continue;
        g.fillStyle=slab.type==="pier"||slab.type==="deck"?"#947c5d":"#796c55";
        g.fillRect(slab.x1,slab.z1,slab.x2-slab.x1,slab.z2-slab.z1);
      }
      g.fillStyle="#956f50";
      if(!P.campus)for(const r of P.rooms)if(Math.abs(y-r.y)<.05)g.fillRect(r.l,r.a,r.r-r.l,r.b-r.a);
      g.fillStyle="#ecd2a4";
      for(const b of P.blocks){
        if(Math.abs(b.y-y)>.05||!["wall","pillar","rail"].includes(b.kind))continue;
        const w=Math.max(b.w,.52),d=Math.max(b.d,.52);
        g.fillRect(b.x-w/2,b.z-d/2,w,d);
      }
      for(const a of P.stairs){
        if(y<a.y-.01&&!(a.y<0&&y< -38)||y>a.y+a.h+.01)continue;
        const lo=Math.min(a.z0,a.z1),len=Math.abs(a.z0-a.z1);
        if(a.cross){g.save();g.transform(0,1,1,0,0,0)}
        g.fillStyle="#4d4137";g.fillRect(a.x-a.w/2,lo,a.w,len);
        g.fillStyle="#ffcf7f";
        for(let t=.62;t<len;t+=1.7)g.fillRect(a.x-a.w/2,lo+t,a.w,.75);
        if(a.cross)g.restore();
      }
      g.fillStyle="#8ff7df";
      for(const d of P.doors)if(Math.abs(d.y-y)<.05){
        const w=d.side?1.55:d.w,h=d.side?d.w:1.55;
        g.fillRect(d.x-w/2,d.z-h/2,w,h);
      }
      for(const pad of P.pads)if(Math.abs(pad.y-y)<.05){
        g.beginPath();g.arc(pad.x,pad.z,2.1,0,2*Math.PI);
        g.fillStyle="#162c38";g.fill();g.lineWidth=.54;g.strokeStyle="#fee19b";g.stroke();
        g.fillStyle="#7ffff4";g.fillRect(pad.x-.77,pad.z-.77,1.54,1.54);
      }
      g.restore();
    }
  }
  function refresh(x,z,level,reach){
    g.setTransform(scale,0,0,scale,(half-x)*scale,(half-z)*scale);
    g.lineCap=g.lineJoin="round";
    g.fillStyle=water;g.fillRect(x-half,z-half,2*half,2*half);
    for(const i of Coast.islands){
      if(Math.abs(x-i.x)<half+1.26*i.rx&&Math.abs(z-i.z)<half+1.26*i.rz)terrain(i,x,z);
    }
    for(const [a,b,size] of Coast.obstacles||[]){
      if(size<.86||Math.abs(a-x)>half+size||Math.abs(b-z)>half+size)continue;
      g.fillStyle=size>2?"#24373d":"#26483d";
      g.beginPath();g.arc(a,b,size,0,Math.PI*2);g.fill();
    }
    for(const decks of [Coast.bridges,Coast.piers])for(const b of decks){
      if(b.lowX>x+half||b.highX<x-half||b.lowZ>z+half||b.highZ<z-half)continue;
      paintLine(b.points,b.width+1,ink);paintLine(b.points,b.width,road);
    }
    courtPlan(x,z,level);
    reachPlan(x,z,reach);
  }
  return {tile,half,refresh};
}

// Keep the cached tile north-up. Project it and the pins through the live
// camera heading; compass letters and landmark silhouettes stay upright.
function makeMinimap(canvas,view){
  const c=canvas.getContext("2d",{alpha:false}),size=112,half=size/2;
  const chart=makeMiniChart(),radius=38,unit=52/radius;
  let lastYaw,lastFloor,lastHall;
  const ink="#0b1c29",gold="#ffda74",light="#fff2c9",tau=Math.PI*2;
  let last=-Infinity,x=Infinity,z=Infinity,owner,heads=[],px,pz,dx,dz,tracking;
  function circle(a,b,d,fill,line,width=1){
    c.beginPath();c.arc(a,b,d,0,tau);
    if(fill){c.fillStyle=fill;c.fill();}
    if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke();}
  }
  function mark(path,fill,outline=ink,width=1.2){
    c.beginPath();
    for(let j=0;j<path.length;j+=2)c.lineTo(path[j],path[j+1]);
    c.closePath();c.fillStyle=fill;c.fill();
    c.lineWidth=width;c.strokeStyle=outline;c.stroke();
  }
  function jewel(a,b,d,color){
    mark([a,b-d,a+d*.82,b,a,b+d,a-d*.82,b],color);
    circle(a,b,d*.33,ink);
  }
  function rim(yaw){
    circle(0,0,53.4,null,"#142d37",3.4);
    circle(0,0,54.4,null,"#dcc38e",1.2);
    circle(0,0,51.9,null,"#f4deb579",.8);
    c.save();
    for(let j=0;j<4;j++){
      if(!(j%2)){
        const color=!j?"#ffda81":"#e0f6fc";
        mark([0,-56,3.1,-52,0,-53,-3.1,-52],color,ink,.7);
        c.save();c.translate(0,-46.6);c.rotate(-yaw-j*tau/4);
        c.font="bold 11.6px system-ui,sans-serif";c.textAlign="center";c.textBaseline="middle";
        c.strokeStyle=ink;c.lineWidth=3.2;c.fillStyle=color;
        c.strokeText(j?"S":"N",0,0);c.fillText(j?"S":"N",0,0);
        c.restore();
      }else mark([0,-55.6,1.9,-53,0,-50,-1.9,-53],"#d9bf94",ink,.55);
      c.rotate(tau/4);
    }
    c.restore();
  }
  function draw(game,now,bend){
    const s=game.state,p=s.player,goal=s.guide;
    const elapsed=now-last,yaw=view.yaw,level=s.court?.active?Math.round(s.court.level/MeridianCourt.plan.H):0;
    const r=s.reach,hall=r?.active?r.plot.id+":"+Math.round(r.level/r.plot.H):null;
    if(yaw===lastYaw&&lastHall===hall&&level===lastFloor&&s===owner&&tracking===goal&&elapsed<160){
      if(elapsed<32||px===p.x&&pz===p.z&&dx===p.dirX&&dz===p.dirZ)return;
    }
    lastYaw=yaw;last=now;px=p.x;pz=p.z;dx=p.dirX;dz=p.dirZ;tracking=goal;
    if(owner!==s||level!==lastFloor||lastHall!==hall||Math.abs(px-x)>chart.half-radius-2||Math.abs(pz-z)>chart.half-radius-2){
      x=Math.round(px);z=Math.round(pz);owner=s;
      lastFloor=level;lastHall=hall;chart.refresh(x,z,level,r);
      // Only heads are indexed. If the leader falls, follow a living packmate.
      heads=s.mobs.filter(m=>!m.member&&Math.abs(m.x-x)<110&&Math.abs(m.z-z)<110);
    }
    const k=canvas.width/size;
    c.setTransform(k,0,0,k,canvas.width/2,canvas.height/2);
    c.lineJoin="round";c.fillStyle=ink;c.fillRect(-half,-half,size,size);
    c.save();c.rotate(yaw);
    c.beginPath();c.arc(0,0,53,0,tau);c.clip();
    c.drawImage(chart.tile,(x-chart.half-px)*unit,(z-chart.half-pz)*unit,
                2*chart.half*unit,2*chart.half*unit);
    const mist=c.createRadialGradient(0,0,32,0,0,53);
    mist.addColorStop(0,"#0c192000");mist.addColorStop(1,"#06152380");
    c.fillStyle=mist;c.fillRect(-54,-54,108,108);
    const near=(a,b)=>a*a+b*b<49*49&&a*a+b*b>6*6;
    for(const head of heads){
      const m=game.available(head)?head:head.group?.find(game.available);
      if(!m||m===goal||m.site===goal?.site||m.group?.includes(goal))continue;
      const a=(m.x-px)*unit,b=(m.z-pz)*unit;
      if(!near(a,b))continue;
      const tier=CoastMapPoints.tier(m.site);
      // North rotates with the terrain projection, but crowns stay upright.
      if(tier>=2||m.site.hazard){
        c.save();c.translate(a,b);c.rotate(-yaw);
        CoastMapPoints.paint(c,0,0,tier,.62,m.site.hazard);c.restore();
      }else CoastMapPoints.paint(c,a,b,tier,.58);
    }
    if(!r?.active)for(const n of Prologue.npcs){
      const a=(n.x-px)*unit,b=(n.z-pz)*unit;
      if(near(a,b)&&n!==goal)circle(a,b,2.8,"#fff3cf",ink,1.35);
    }
    // Nearby discoveries only. No permanent pins or full-map checklist.
    if(game.supplies&&!r?.active){
      const {clerk,chests,visible}=game.supplies;
      if(clerk&&visible(s,clerk)&&near((clerk.x-px)*unit,(clerk.z-pz)*unit))
        circle((clerk.x-px)*unit,(clerk.z-pz)*unit,2.8,"#fff3cf",ink,1.35);
      for(const chest of chests){
        const a=(chest.x-px)*unit,b=(chest.z-pz)*unit;
        if(s.worldEvents[chest.id]||a*a+b*b>30*30||!near(a,b)||!visible(s,chest))continue;
        c.save();c.translate(a,b);c.rotate(-yaw);
        mark([-3.6,2.8,-3.6,-1.5,-2.3,-3,2.3,-3,3.6,-1.5,3.6,2.8],gold,ink,1.35);
        c.fillStyle=ink;c.fillRect(-3.6,-.9,7.2,1);c.fillRect(-.8,-.6,1.6,2);
        c.restore();
      }
    }
    if(!r?.active)for(const w of Coast.waypoints){
      const a=(w.x-px)*unit,b=(w.z-pz)*unit;
      if(!near(a,b))continue;
      jewel(a,b,4.6,s.beacons[w.id]?"#68ffeb":"#acbfc5");
    }
    if(!r?.active)for(const ev of Coast.worldEvents||[]){
      const done=!!s.worldEvents?.[ev.id];
      if(ev.kind==="adventure"&&done)continue;
      const a=(ev.x-px)*unit,b=(ev.z-pz)*unit;
      if(!near(a,b))continue;
      c.save();c.translate(a,b);c.rotate(-yaw);
      CoastMapPoints.paintEvent(c,0,0,ev.kind,done,.56);
      c.restore();
    }
    if(goal){
      const a=(goal.x-px)*unit,b=(goal.z-pz)*unit,d=Math.hypot(a,b);
      if(d>45){
        const t=bend||goal;
        c.save();c.rotate(Math.atan2(t.z-pz,t.x-px));
        if(Math.abs(t.x-px)<.23*Math.abs(t.z-pz))c.translate(-10,0);
        mark([50,0,42,-5,43.3,0,42,5],gold,ink,1.3);c.restore();
      }else if(d>6)jewel(a,b,5.25,gold);
    }
    c.rotate(Math.atan2(dz,dx));
    // The ivory tip remains legible over both pale paving and dark water.
    circle(0,0,7.6,"#0b333ee6","#97ece2",.8);
    mark([10,0,-4.8,-5.2,-2.3,0,-4.8,5.2],"#fffdf3",ink,1.1);
    c.restore();c.rotate(yaw);rim(yaw);
  }
  return {draw};
}
