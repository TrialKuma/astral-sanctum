"use strict";

// All meshes come from the same textured libraries used by the adjacent
// settlements. Stream the two inland scans only when approaching their road.
function createWaypostScenery(T,scene,library,ground,sight,redraw){
  const built=new Map();
  let lamps,rotors,lampsReady=false,rotorsReady=false,retry=0;
  function place(a,w){
    const root=new T.Group();
    root.name=a.name;root.position.set(a.x,ground(a.x,a.z)-.055,a.z);
    const slot={root};
    if(a===w.lamp||a.index!=null){
      const post=new T.Group();
      GrandePrismLamp.mount(post);
      const scan=post.children[0];
      if(!scan)return;
      scan.material=scan.material.clone();
      slot.light=scan;
      root.add(post);
      if(a.index!=null){
        // The guild mill scan is based at the tip of its lowest sail.
        const size=a.start?2.45:2.05;
        const sails=library.guild.model("wings",size,size,.32);
        if(!sails)return;
        const pivot=slot.rotor=new T.Group();
        pivot.position.set(0,2.34,.44);
        sails.position.y=-size/2;
        sails.material=sails.material.clone();
        slot.sails=sails;
        pivot.add(sails);root.add(pivot);
        slot.wind={};slot.speed=0;
        pivot.rotation.z=a.index;
      }else{
        root.rotation.y=.43;
        root.scale.setScalar(1.15);
      }
    }else if(a===w.bank){
      const buoy=slot.buoy=library.figure("lantern"),boat=slot.boat=library.figure("skiff");
      buoy.scale.setScalar(1.18);
      boat.scale.setScalar(.94);
      boat.position.set(w.skiff.x-a.x,-1.64-root.position.y,w.skiff.z-a.z);
      boat.rotation.y=1.27;
      root.add(boat,buoy);
    }else{
      const tide=a===w.tide,object=library.figure(tide?"orrery":"nets");
      object.scale.setScalar(tide?.43:.77);
      root.rotation.y=tide?.34:1.17;
      root.add(object);
      if(tide)slot.orrery=object;
    }
    sight.protect(root);
    scene.add(root);
    return slot;
  }
  return (game,show,inView,islandsReady)=>{
    const w=game.wayposts,s=game.state;
    for(const slot of built.values())slot.root.visible=false;
    if(!w||!show)return;
    for(const a of w.points){
      if(!inView(a.x,a.z))continue;
      const key=a.id+(a.index??a.mark);
      let slot=built.get(key);
      if(!slot){
        if(a.index!=null||a===w.lamp){
          lamps??=GrandePrismLamp.prepare().then(()=>{lampsReady=true;redraw();});
          if(a.index!=null&&s.time>=retry)rotors??=library.guild.prepare(["wings"]).then(()=>{rotorsReady=true;redraw();})
            .catch(e=>{rotors=null;retry=s.time+6;console.warn("驿路风轮未载入",e);});
          if(!lampsReady||a.index!=null&&!rotorsReady)continue;
        }else if(!islandsReady)continue;
        slot=place(a,w);
        if(!slot)continue;
        built.set(key,slot);
      }
      slot.root.visible=true;
      const current=w.target()===a;
      if(slot.rotor){
        // Turn into the very same gust that bends the blue grass and cloak.
        // Carry momentum through lulls instead of snapping at a new bearing.
        const wind=LusgateWind.air(a.x,a.z,s.time,1,slot.wind);
        const dt=Math.min(.16,Math.max(0,s.time-(slot.time??s.time)));
        const facing=Math.atan2(-wind.x,-wind.z),angle=facing-slot.root.rotation.y;
        if(slot.time==null)slot.root.rotation.y=facing;
        else slot.root.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-6*dt));
        slot.speed+=(.14+wind.strength*3.5-slot.speed)*(1-Math.exp(-3*dt));
        slot.rotor.rotation.z-=slot.speed*dt;
        slot.time=s.time;
        slot.sails.material.emissiveIntensity=current?2.3:a.start?1.32:.72;
        slot.light.material.emissiveIntensity=current?3.6:1.1;
      }else if(slot.light){
        let intensity=w.done(a)?1.7:1.12+Math.sin(s.time*2.5)*.43;
        if(current){
          const {phase,center,half}=w.beat();
          intensity=.35+4.8*Math.max(0,1-Math.abs(phase-center)/(half*1.55));
        }
        slot.light.material.emissiveIntensity=intensity;
      }else if(slot.orrery)library.pose(slot.orrery,{Sidereal:s.time/21});
      else if(slot.boat){
        library.pose(slot.buoy,{Lantern:s.time/7});
        slot.boat.position.y=-1.64-slot.root.position.y+.11*w.wave();
        slot.boat.rotation.z=.045*Math.cos(s.time*.8);
      }
    }
  };
}

// One non-blocking field prompt. F and taps dispatch the same command, while
// the stick, roll control and view gestures remain owned by the playfield.
function createWaypostHUD(view){
  const by=id=>document.getElementById(id);
  const hud=by("play-hud"),use=document.createElement("button");
  use.type="button";use.className="place-use";use.id="waypost-use";use.hidden=true;
  use.setAttribute("aria-describedby","waypost-guide");
  use.innerHTML='<i class="field-icon" aria-hidden="true"></i><span></span>';
  by("field-actions").append(use);
  const badge=document.createElement("div"),guide=document.createElement("div");
  badge.id="waypost-pin";guide.id="waypost-guide";badge.hidden=guide.hidden=true;
  guide.innerHTML='<div><i aria-hidden="true"></i><b></b><strong></strong></div><span></span><div class="wp-meter"><em></em><u></u></div>';
  hud.append(guide,badge);
  const [header,line,meter]=guide.children,[arrow,title,score]=header.children;
  let action,owner;
  use.onclick=()=>{
    if(!use.hidden&&action)owner.use(action,view.yaw);
  };
  const put=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
  function point(a,p){
    const dx=a.x-p.x,dz=a.z-p.z;
    arrow.hidden=false;
    arrow.style.transform="rotate("+view.bearing(dx,dz)+"rad)";
    return Math.ceil(Math.hypot(dx,dz))+" 米";
  }
  function label(a,p,caption){
    const at=view.screenPoint(a.x,view.ground(a.x,a.z)+(a.index!=null?4:a.mark==="灯"?3.6:2.8),a.z);
    if(at.behind||at.x<0||at.x>hud.clientWidth||at.y<60||at.y>hud.clientHeight-54||
       view.visiblePin?.(a)===false)return;
    put(badge,caption+" · "+Math.ceil(Math.hypot(a.x-p.x,a.z-p.z))+" 米");
    badge.hidden=false;
    const inset=badge.offsetWidth/2+6,x=Math.max(inset,Math.min(at.x,hud.clientWidth-inset));
    badge.style.transform="translate("+Math.round(x)+"px,"+Math.round(at.y)+"px) translate(-50%,-100%)";
  }
  return game=>{
    const w=game?.wayposts,s=game?.state;
    owner=w;action=null;
    if(!badge.hidden)badge.hidden=true;
    if(!w||!s.running||s.travel||s.aim||s.reach?.active||s.dwelling?.inside||s.court?.inside){
      if(!use.hidden)use.hidden=true;
      if(!guide.hidden)guide.hidden=true;
      return;
    }
    const p=s.player,run=w.active,a=run?.site||w.nearby();
    if(!a){
      if(!use.hidden)use.hidden=true;
      if(!guide.hidden)guide.hidden=true;
      const seen=w.starts.find(q=>Math.hypot(q.x-p.x,q.z-p.z)<23&&!(q===w.net&&w.done(q)));
      if(seen&&!game.inCombat()){
        if(w.available(seen))label(seen,p,(w.done(seen)?"✓ ":"")+seen.name);
        else if(seen===w.tide)label(seen,p,"通往鹿角林后可观潮");
        else if(seen.index!=null)label(seen,p,"驿路两端开放后可逐风");
      }
      return;
    }
    guide.hidden=false;meter.hidden=arrow.hidden=true;
    let caption="",detail="",command="",ready=false;
    if(!run){
      const wind=a.index!=null;
      command=wind?"开始逐风":a===w.lamp?"唤醒雾灯":a===w.tide?"转动潮仪":w.won()?"去收网":"观察潮瓷鹭";
      detail=wind?"依次经过六座风轮":a===w.lamp?"合拍三次，驱散灯下孢子雾":
        a===w.tide?"转动视角，校准两岸方向":w.won()?"循岸灯，等浪头收网":"避开直刺或击退潮瓷鹭，再到岸边收网";
      if(wind)caption=w.limit+" 秒";
      if(w.done(a))detail+=wind?" · 最快 "+w.best.toFixed(2)+" 秒":" · 已完成";
      else detail+=" · "+game.catalogue.world.resources[a.loot].name+" ×2";
    }else if(a.index!=null){
      const next=w.target();
      caption=(w.limit-s.time+run.at).toFixed(1)+" 秒";
      detail="风轮 "+run.count+" / "+run.order.length+"　下一座 "+point(next,p);
      label(next,p,run.count===run.order.length-1?"终点":"风轮 "+(run.count+1));
      view.setTrail({player:p,waypoint:next});
    }else if(a===w.lamp){
      const {phase,center,half,aligned}=w.beat();
      ready=aligned;command="点亮";caption=run.count+" / 3";
      detail=aligned?"就是现在，点亮雾灯":run.missed?"错过了，等光点进入金带":"等光点进入金带";
      meter.hidden=false;
      meter.firstElementChild.style.left=(center-half)*100+"%";
      meter.firstElementChild.style.width=half*200+"%";
      meter.lastElementChild.style.left=phase*100+"%";
    }else if(a===w.tide){
      const {shore,angle,aligned}=w.sight(view.yaw);
      ready=aligned;command="校准";caption=run.count+" / 2";
      detail=aligned?"已对准"+shore.name+"，点按校准":
        "向"+(angle>0?"右":"左")+"拖动小地图 "+Math.round(Math.abs(angle)*180/Math.PI)+"° · "+shore.name;
    }else{
      const m=w.target();
      caption=point(m,p);
      if(m===w.bank){
        const close=Math.hypot(m.x-p.x,m.z-p.z)<=3.6;
        detail=close?"留在岸灯旁 · 等浪头托起小船":
          s.worldEvents["waypost-sidestep"]?"已避开直刺 · 沿岸去渔灯收网":"沿岸去渔灯，趁涨潮收网";
        if(!close)label(m,p,m.name);
      }else detail=m.windup>0?"直刺将至 · 向侧面移动或翻滚":"侧移躲过直刺，或击败潮瓷鹭";
    }
    put(title,a.name);put(score,caption);put(line,detail);
    guide.classList.toggle("wp-ready",ready);
    if(use.hidden===Boolean(command))use.hidden=!command;
    if(command){
      action=a;
      const icon=a===w.net?"battle":a===w.lamp?"altar":"inspect";
      if(use.firstElementChild.dataset.icon!==icon)use.firstElementChild.dataset.icon=icon;
      use.classList.toggle("wp-ready",ready);
      put(use.lastElementChild,command);
    }
  };
}

// The small compass rotates beneath upright seals. The district chart also
// prints the activity name where there is room between existing map pins.
function paintWaypost(c,x,y,a,w,r){
  const color=w.done(a)?"#9dd9bf":"#ffdb8e";
  c.save();c.translate(x,y);
  c.beginPath();c.arc(0,0,r,0,Math.PI*2);
  c.fillStyle="#102e3c";c.fill();c.strokeStyle=color;c.lineWidth=1.2;c.stroke();
  c.font="bold "+Math.round(r*1.34)+"px system-ui,sans-serif";
  c.textAlign="center";c.textBaseline="middle";c.fillStyle=color;
  c.fillText(w.done(a)?"✓":a.mark,0,.4);
  c.restore();
}
function drawWaypostChart(c,game,project,placed,width,height,unit){
  const w=game.wayposts,r=9*unit;
  for(const a of w.starts){
    if(a.home!==game.state.localZone||!w.available(a))continue;
    const {x,y}=project(a.x,game.catalogue.world.floor(a.x,a.z)+.4,a.z);
    if(x<0||y<0||x>width||y>height)continue;
    const free=!placed.some(p=>Math.hypot(x-p.x,y-p.y)<r+(p.r??14));
    if(free)paintWaypost(c,x,y,a,w,r);
    const dy=[y+(free?r+10:28),y-(free?r+10:28)].find(v=>v>9&&v<height-9&&
      !placed.some(p=>Math.abs(x-p.x)<33+(p.w??14)&&Math.abs(v-p.y)<10+(p.r??14)));
    if(x>35&&x<width-35&&dy!=null){
      c.save();c.textAlign="center";c.textBaseline="middle";c.font="bold 12px system-ui,sans-serif";
      c.lineWidth=3;c.strokeStyle="#112731";c.fillStyle="#fff0bf";c.lineJoin="round";
      const name=w.done(a)?"✓ "+a.name:a.name;
      c.strokeText(name,x,dy);c.fillText(name,x,dy);c.restore();
      placed.push({x,y:dy,r:12,w:27});
    }
    if(free)placed.push({x,y,r,w:r});
  }
}
