"use strict";

// Species have bespoke, single-beat casts. Their stats enter the regular
// balance editor, independently of the road and chapter CSV roster.
globalThis.WildEncounters=(()=>{
  const species={
    stag:{reach:2.85,notice:6,moveSpeed:3.8,loot:"bud",amount:1},
    windram:{name:"Ram_Charge",label:"低头冲顶",shape:"lane",radius:1.05,active:.4,recovery:.7,
      reach:6.4,notice:7,moveSpeed:4.4,labelHeight:2.33,loot:"swift",amount:1},
    lanternmoth:{name:"Pollen_Rain",label:"灯蕊播粉",shape:"disk",radius:2.45,active:.3,recovery:.8,
      reach:8,notice:8,moveSpeed:3.4,labelHeight:2.92,loot:"mana",amount:2},
    shaleclaw:{name:"Shale_Sweep",label:"前爪掘扫",shape:"fan",radius:3.35,halfAngle:Math.PI/3,active:.3,recovery:.7,
      reach:3.35,notice:7,moveSpeed:4.1,size:1.18,labelHeight:1.82,loot:"guard",amount:1},
    tidebill:{name:"Bill_Thrust",label:"长喙直刺",shape:"lane",radius:.63,active:.2,recovery:.6,
      reach:3.8,notice:7,moveSpeed:4.6,labelHeight:2.65,loot:"resist",amount:1}
  };
  const stats={
    stag:{name:"苔角鹿",element:"fire",interval:3.2,windup:.7},
    windram:{name:"穗角岩羊",ring:"蓝草岬岸",element:"wind",hp:1200,poise:110,power:40,interval:4,windup:1.1},
    lanternmoth:{name:"灯蕊蛾",ring:"紫雾商道",element:"light",hp:1000,poise:100,power:30,interval:4.2,windup:1.4},
    shaleclaw:{name:"页岩獾",ring:"晶石矿场与铜轨工场",element:"earth",hp:1600,poise:130,power:40,interval:3.6,windup:.9},
    tidebill:{name:"潮瓷鹭",ring:"南湾潮线",element:"ice",hp:700,poise:90,power:30,interval:3.4,windup:.8}
  };
  // World metres. Keep dens away from road shoulders, doors and waypoints.
  const dens=[
    ["windram",1,"lusgate",-805,817,9],
    ["windram",2,"lusgate",-1043,716],
    ["windram",3,"lusgate",-998,414,12],
    ["windram",4,"lusgate",-665,625],
    ["lanternmoth",1,"plorant",-1294,181],
    ["lanternmoth",2,"plorant",-1463,499],
    ["lanternmoth",3,"plorant",-1255,263],
    ["shaleclaw",1,"guild",-1148,-13,12],
    ["shaleclaw",2,"guild",-571,-74,12,"copper"],
    ["tidebill",1,"port",-316,-6,12],
    ["tidebill",2,"port",-399,230,12],
    ["tidebill",3,"port",-81.5,249,8]
  ];
  // Pasture coordinates are local to the west pier. Keep these after the
  // original twelve so their editor, save and encounter ids remain stable.
  // A swarm splits its health/poise budget and settles a single reward.
  const pasture=[
    ["windram",5,62,91,9,{ring:"蓝草马场外坡",hp:240,poise:50,power:20,notice:6,windup:1.2}],
    ["stag",1,78,120,7,{ring:"南坡草甸",hp:200,poise:50,power:10}],
    ["windram",6,66,141,10,{ring:"南坡风口",hp:480,poise:80,power:20,loot:"focus"}],
    ["windram",7,112,62,11,{ring:"东坡双角",hp:1360,poise:160,power:40,notice:7,
      size:1.2,formation:"swarm",count:2,stands:[-5,-3],amount:2}],
    ["windram",8,98,42,11,{ring:"马道外沿",hp:800,poise:100,size:1.1,loot:"focus",amount:2}],
    ["stag",2,-44,82,10,{ring:"西坡鹿群",hp:800,poise:150,power:40,
      size:1.15,formation:"swarm",count:3,stands:[-4,-3,4,-2],amount:2}],
    ["windram",9,-79,41,10,{ring:"引水廊西坡",hp:500,poise:90,power:30,reach:4.4,interval:3.4}]
  ];
  const pier=globalThis.GrandeWorld?.origins?.lusgate;
  if(pier)for(const [kind,n,u,v,leash,patch] of pasture){
    dens.push([kind,n,"lusgate",pier[0]+u,pier[1]+v,leash,null,{pasture:true,...patch}]);
  }
  const sites=dens.map(([kind,n,home,x,z,leash=15,ecotype,patch])=>{
    const {reach,notice,moveSpeed,size=1,labelHeight,loot,amount}=species[kind];
    const site={id:"wild-"+kind+"-"+n,monsterId:"wild-"+kind,...stats[kind],formation:"solo",count:1,breakWindow:6,
      home,x,z,wild:true,kind,type:kind,...(ecotype?{ecotype}:{}),role:"supply",size,leash,reach,notice,moveSpeed,
      loot,amount,ranged:kind==="lanternmoth",gate:0,...patch};
    // Keep the same antler clearance as the blue cliff stag. Swarm
    // members use 74% of the authored size in createCoastEncounters.
    const scale=site.size*(site.formation==="swarm"?.74:1);
    if(kind==="stag"){
      site.coastRig="cliff";
      site.labelHeight=3.48*scale+.23;
    }else site.labelHeight=labelHeight*scale;
    site.notice=Math.min(site.notice,leash-2);
    return site;
  });
  // The deer uses the existing painted coastal rig, never the regional
  // crystal pickup. A cold or missing skin cannot attack an arriving player.
  function loaded(site){
    return site.coastRig?typeof TideFauna!=="undefined"&&TideFauna.loaded(site.kind):WildFauna.loaded(site);
  }
  function warm(site,opening=false){
    if(!site.coastRig)return WildFauna.warm(site,opening);
    if(!loaded(site))return TideFauna.warm(site.kind,opening)??TideFauna.ready;
  }
  function install(chart,campaign){
    const live=sites.filter(s=>s.coastRig||globalThis.WildFauna?.has(s)).map(s=>({
      ...s,zone:chart.zones[s.home],stage:chart.zones[s.home],defense:chart.monsterDefense
    }));
    for(const site of live){
      campaign.daily(site);
      chart.sites.push(site);
      chart.bySite.set(site.id,site);
    }
  }

  // The towns' ray tests require BOTH endpoints on their own native mesh.
  // Clip at a survey edge and test the remaining stretch on the open ground.
  function clear(chart,atlas,a,b){
    const dx=b.x-a.x,dz=b.z-a.z;
    if((b.site||b).home==="guild"&&globalThis.GrandeCity?.clear){
      const x=chart.byId.get("guild").x;
      if(!GrandeCity.clear(a.x-x,a.z,b.x-x,b.z))return false;
    }
    const native=p=>{
      const r=atlas.at(p);
      return r?.clear&&r.contains(p.x-r.x,p.z-r.z)?r:null;
    };
    const test=(r,p,q)=>r.clear(p.x-r.x,p.z-r.z,q.x-r.x,q.z-r.z);
    let r=native(a),start=a,prev=a;
    if(r&&r===native(b))return test(r,a,b);
    const count=Math.ceil(Math.hypot(dx,dz)/.4);
    for(let j=1;j<=count;j++){
      const p=j===count?b:{x:a.x+dx*j/count,z:a.z+dz*j/count};
      const next=native(p);
      if(next!==r){
        if(r&&!test(r,start,prev))return false;
        start=p;r=next;
      }
      if(!r&&j<count&&!chart.walkable(p.x,p.z))return false;
      prev=p;
    }
    return !r||test(r,start,b);
  }

  function aim(m,p,d,duration){
    const s=m.site,k=species[s.kind],ux=d?(p.x-m.x)/d:Math.sin(m.dir),uz=d?(p.z-m.z)/d:Math.cos(m.dir);
    const length=s.kind==="windram"?Math.min(s.reach+.8,d+1.4):s.reach;
    return {ox:m.x,oz:m.z,ux,uz,x:p.x,z:p.z,length,duration,shape:k.shape,radius:k.radius,halfAngle:k.halfAngle,label:k.label};
  }
  function covers(w,p,from=0,to=w.length){
    if(w.shape==="disk")return Math.hypot(p.x-w.x,p.z-w.z)<=w.radius;
    const x=p.x-w.ox,z=p.z-w.oz,along=x*w.ux+z*w.uz;
    if(w.shape==="fan"){
      const d=Math.hypot(x,z);
      return d<=w.radius&&along>=d*Math.cos(w.halfAngle);
    }
    return along>=from&&along<=to&&Math.abs(x*w.uz-z*w.ux)<=w.radius;
  }
  // Called after the common aggro, control, puppet and cooldown steps. A
  // false result leaves normal obstacle routing and pursuit in charge.
  function act(m,dt,c,d,rate,inSight){
    const {state,p,move,hurt}=c,now=state.time,s=m.site,k=species[s.kind];
    const a=m.action;
    if(!a?.area){
      m.dash=null;
      if(d>s.reach||m.rooted&&s.kind==="windram")return false;
      // The ram plants its feet at the far end of the run. A heron closes
      // with a slower measuring step before committing its beak.
      if(m.cd>0){
        if(s.kind!=="windram"&&s.kind!=="tidebill"||!inSight(m))return false;
        if(d>.001)m.dir=Math.atan2(p.x-m.x,p.z-m.z);
        if(s.kind==="tidebill"&&!m.rooted&&d>2.75){
          const step=Math.min(d-2.75,dt*Math.min(1.45,m.slow>0?m.slowSpeed:s.moveSpeed));
          m.anim+=move(m,Math.sin(m.dir)*step,Math.cos(m.dir)*step);
        }
        return true;
      }
      if(!inSight(m))return false;
      // A second ram answers the first. Never stack two warnings or start
      // the second dash while the player is still avoiding the first.
      if(m.group?.some(b=>b!==m&&!b.dead&&(b.warn||b.dash))){
        m.cd=.45;
        return true;
      }
      const duration=s.windup/rate,area=aim(m,p,d,duration);
      m.dir=Math.atan2(area.ux,area.uz);
      m.action={name:k.name,at:now,duration,active:k.active,recovery:k.recovery,area,release:null,dazedScaled:rate<1};
      m.warn=area;m.windup=duration;m.cd=s.interval;
      return true;
    }
    const w=a.area;
    // Knockback and pulls can move the caster off the committed footprint.
    // Drop the attack instead of applying a bite or a charge from empty ground.
    const travel=m.dash?w.length-m.dash.left:0;
    if((m.warn||m.dash)&&Math.hypot(m.x-w.ox-w.ux*travel,m.z-w.oz-w.uz*travel)>.45){
      m.action=m.warn=m.dash=null;m.windup=0;
      return true;
    }
    if(m.warn){
      if(rate<1&&!a.dazedScaled){
        a.duration=w.duration=a.duration+m.windup*(1/rate-1);
        m.windup/=rate;
        a.dazedScaled=true;
      }
      m.windup=Math.max(0,m.windup-dt);
      if(m.windup>1e-8)return true;
      m.windup=0;m.warn=null;m.step++;a.release=now;
      if(s.kind==="windram"){
        if(!m.rooted)m.dash={ux:w.ux,uz:w.uz,left:w.length,hit:false};
      }else if(covers(w,p)&&inSight(m))hurt(s.power,null,m);
      return true;
    }
    const age=now-a.release;
    if(m.dash){
      const dash=m.dash;
      if(m.rooted){m.dash=null;return true;}
      const step=Math.min(dash.left,w.length*dt/a.active);
      const before=w.length-dash.left;
      const walked=move(m,w.ux*step,w.uz*step);
      m.anim+=walked;dash.left-=walked;
      if(!dash.hit&&covers(w,p,Math.max(0,before-.35),Math.min(w.length,before+walked+.65))&&inSight(m)){
        dash.hit=true;
        hurt(s.power,null,m);
      }
      if(dash.left<.001||walked<step-.001||age>=a.active-1e-8)m.dash=null;
    }
    if(age<a.active+a.recovery)return true;
    m.action=null;
    return false;
  }
  return {sites,install,clear,act,covers,loaded,warm};
})();
