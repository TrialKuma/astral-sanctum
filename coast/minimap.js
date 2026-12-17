"use strict";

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
  function refresh(x,z){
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
  }
  return {tile,half,refresh};
}

// North is fixed to the same ground axes as movement and aiming. Walking
// pans the chart. Only the player arrow turns.
function makeMinimap(canvas,view){
  const c=canvas.getContext("2d",{alpha:false}),size=112,half=size/2;
  const chart=makeMiniChart(),radius=38,unit=52/radius;
  const axis=view.groundVector(1,0),yaw=Math.atan2(-axis.z,axis.x);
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
  function rim(){
    circle(0,0,53.4,null,"#142d37",3.4);
    circle(0,0,54.4,null,"#dcc38e",1.2);
    circle(0,0,51.9,null,"#f4deb579",.8);
    c.save();
    for(let j=0;j<4;j++){
      if(!j){
        mark([0,-56,4.1,-49,0,-50.5,-4.1,-49],light,ink,.8);
      }else mark([0,-55.6,1.9,-53,0,-50,-1.9,-53],"#d9bf94",ink,.55);
      c.rotate(tau/4);
    }
    c.restore();
  }
  function draw(game,now,bend){
    const s=game.state,p=s.player,goal=s.tracked||s.guide;
    const elapsed=now-last;
    if(s===owner&&tracking===goal&&elapsed<160){
      if(elapsed<32||px===p.x&&pz===p.z&&dx===p.dirX&&dz===p.dirZ)return;
    }
    last=now;px=p.x;pz=p.z;dx=p.dirX;dz=p.dirZ;tracking=goal;
    if(owner!==s||Math.abs(px-x)>chart.half-radius-2||Math.abs(pz-z)>chart.half-radius-2){
      x=Math.round(px);z=Math.round(pz);owner=s;
      chart.refresh(x,z);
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
      const site=m.site;
      if(site.resource)circle(a,b,1.6,"#f0e0b5","#1c3339",.8);
      else if(site.isBoss||site.leader||site.elite)jewel(a,b,4.2,"#ff8069");
      else circle(a,b,2.35,"#ff7967","#491f2c",1);
    }
    for(const n of Prologue.npcs){
      const a=(n.x-px)*unit,b=(n.z-pz)*unit;
      if(near(a,b)&&n!==goal)circle(a,b,2.8,"#fff3cf",ink,1.35);
    }
    for(const w of Coast.waypoints){
      const a=(w.x-px)*unit,b=(w.z-pz)*unit;
      if(!near(a,b))continue;
      jewel(a,b,4.6,s.beacons[w.id]?"#68ffeb":"#acbfc5");
    }
    if(goal){
      const a=(goal.x-px)*unit,b=(goal.z-pz)*unit,d=Math.hypot(a,b);
      if(d>45){
        const t=bend||goal;
        c.save();c.rotate(Math.atan2(t.z-pz,t.x-px));
        mark([50,0,42,-5,43.3,0,42,5],gold,ink,1.3);c.restore();
      }else if(d>6)jewel(a,b,5.25,gold);
    }
    c.rotate(Math.atan2(dz,dx));
    // The ivory tip remains legible over both pale paving and dark water.
    circle(0,0,7.6,"#0b333ee6","#97ece2",.8);
    mark([10,0,-4.8,-5.2,-2.3,0,-4.8,5.2],"#fffdf3",ink,1.1);
    c.restore();c.rotate(yaw);rim();
  }
  return {draw};
}
