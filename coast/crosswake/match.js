"use strict";

// Optional rehearsal. A match owns its combat state and two local card variants.
// Use the campaign's projectiles, hand-off clocks, break/dye rules and hitscan.
globalThis.Crosswake = (() => {
  const stepTime = 1 / 120, radius = 8.5, edge = radius - .42;
  const names = {knibbs:"尼布斯", ric:"雷克", sia:"汐雅"};
  const dist = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  const unit = (x,z) => { const d=Math.hypot(x,z)||1; return {x:x/d,z:z/d}; };
  function limit(x,z,r=edge) {
    const k = Math.min(1,r/(Math.hypot(x,z)||1));
    return {x:x*k,z:z*k};
  }
  function along(p,d,length) {
    const b=p.x*d.x+p.z*d.z;
    const room=Math.sqrt(Math.max(0,b*b+edge*edge-p.x*p.x-p.z*p.z))-b;
    const n=Math.min(length,Math.max(0,room));
    return {x:p.x+d.x*n,z:p.z+d.z*n};
  }
  // A fixed move order and unchanged positions make a second attempt comparable.
  const drills = [
    {name:"霜甲蟹", title:"破壳", start:3.7, enemies:[
      {name:"霜甲蟹", kind:"crab", element:"ice", x:0,z:-.25, hp:290, poise:80,
        size:1.12, power:24, opener:3.55, interval:4.8, windup:1.2, attack:"claw"}
    ]},
    {name:"追潮守卫", title:"夺位", start:4.6, enemies:[
      {name:"追潮守卫", kind:"brute", element:"light", x:0,z:-1.9, hp:460, poise:120,
        size:1.06, power:34, opener:.74, interval:4.6, windup:1.3, attack:"line"}
    ]},
    {name:"双礁伏击", title:"折返", start:4.6, enemies:[
      {name:"赤礁蟹", kind:"crab", element:"fire", x:0,z:-.50, hp:150, poise:60,
        size:1.03, power:26, opener:.38, interval:4.7, windup:1.35, attack:"line"},
      {name:"焰鳍鳐", kind:"ray", element:"fire", x:2.85,z:.03, hp:60, poise:40,
        size:.93, power:20, opener:2.9, interval:4.9, windup:1.25, attack:"spot"}
    ]},
    {name:"鸣钟礁滩", title:"实战", start:4.5, enemies:[
      {name:"钟岩巨蟹", kind:"bellcrab", element:"earth", x:0,z:-.9, hp:700, poise:140,
        size:1.17, power:32, opener:1.9, interval:4.4, windup:1.35, attack:"claw", roam:true},
      {name:"冰鳍鳐", kind:"ray", element:"ice", x:-3.75,z:-2.45, hp:200, poise:60,
        size:.97, power:24, opener:4.45, interval:5.8, windup:1.45, attack:"spot"}
    ]}
  ];
  const presets = {
    knibbs:[
      {slot:0,id:"N01",name:"聚爆弹",element:"fire",baseDamage:60,breakPower:40,
        shape:"circle",radius:3,range:11,delay:.32,type:"blunt",note:"轰击一片区域。"},
      // It deliberately has its own action ID. The campaign N02 dispels and marks.
      {slot:2,id:"windRound",art:"N02",name:"破虚弹",element:"wind",baseDamage:30,breakPower:80,
        shape:"line",width:2.6,range:11,speed:68,delay:.11,type:"pierce",note:"贯穿直线，擅长染红。"}
    ],
    ric:[
      {slot:4,id:"R01",name:"深渊领域",element:"dark",baseDamage:40,breakPower:60,
        shape:"circle",radius:4.2,range:9,duration:6,delay:.1,type:"slash",note:"置身领域，佩剑化为折射诡弹。"},
      {slot:1,id:"seal",art:"R03",name:"赤符",element:"fire",baseDamage:60,breakPower:40,
        shape:"line",width:1.9,range:11,speed:28,delay:.12,type:"magic",note:"火符沿直线贯穿敌人。"}
    ],
    sia:[
      {slot:1,id:"S01",name:"往返潮刃",element:"ice",baseDamage:20,breakPower:60,
        backDamage:60,backBreak:20,hold:.50,backSpeed:19,shape:"line",width:1.28,range:10.5,
        speed:17,delay:.12,type:"slash",note:"去程染红，回程切向你所在的位置。"},
      {slot:2,id:"S02",name:"一文字·剖切",element:"wind",baseDamage:40,breakPower:40,
        shape:"line",width:1.45,range:4.9,speed:21,delay:.025,type:"slash",note:"向指定方向疾冲并贯穿敌人。"}
    ]
  };

  // Only the temporary training panel reads these knobs. Whitelist numeric
  // properties rather than merging an arbitrary patch into a skill definition.
  const knobs={
    baseDamage:["伤害",0,10000,10],
    breakPower:["击溃力",0,10000,10],
    radius:["半径 · 米",1,8.5,.1],
    duration:["持续 · 秒",1,30,.5],
    backDamage:["回程伤害",0,10000,10],
    backBreak:["回程击溃力",0,10000,10],
    hold:["折返停留 · 秒",0,3,.05],
    backSpeed:["回程速度 · 米/秒",6,80,1]
  };
  function settings(hero){
    return presets[hero].map((card,slot)=>{
      const attributes=["baseDamage","breakPower"];
      if(card.id==="R01")attributes.push("radius","duration");
      if(card.id==="S01")attributes.push("backDamage","backBreak","hold","backSpeed");
      return attributes.map(key=>{
        const [label,min,max,step]=knobs[key];
        const prefix=card.id==="S01"&&(key==="baseDamage"||key==="breakPower")?"去程":"";
        return {slot,key,label:prefix+label,initial:card[key],min,max,step};
      });
    });
  }
  function configure(hero,cards,adjustments){
    if(!adjustments)return;
    for(const group of settings(hero))for(const {slot,key,min,max,step} of group){
      const v=adjustments[slot]?.[key];
      if(v===undefined)continue;
      if(!Number.isFinite(v)||v<min||v>max||step>=1&&!Number.isInteger(v))
        throw new RangeError("演武场参数超出范围");
      cards[slot][key]=v;
    }
  }

  // Only equipment sheets are shared. No expedition, saving callback or player
  // inventory is ever used as live rehearsal state.
  const sheets = new Map();
  function sheetFor(hero) {
    const source=hero==="ric"?"ric":"knibbs";
    if(!sheets.has(source)){
      const entry=Expedition.create({hero:source,platform:CoastPlatform.create({})});
      const sheet=entry.stats();
      entry.state.player.domain={};
      const ranged=entry.stats().weapon;
      const {balance,rift,campaign}=entry.catalogue;
      sheets.set(source,{sheet,ranged,rift,campaign,rules:balance.live});
    }
    return sheets.get(source);
  }

  function create(hero="knibbs",stage=0,adjustments=null) {
    if(!Object.hasOwn(names,hero)||!Number.isInteger(stage)||!drills[stage])throw Error("未知的演武组合");
    const drill=drills[stage],base=sheetFor(hero),ric=hero==="ric",sia=hero==="sia";
    const cards=presets[hero].map(c=>({
      hits:1,heat:10,recovery:.28,delay:0,tint:base.rift.colors[c.element],
      cost:Array(3).fill(c.element),elements:[c.element],tags:["skill",c.element,c.type],...c
    }));
    configure(hero,cards,adjustments);
    const deck=cards.map(c=>c.slot),skills=base.rift.skills.slice();
    for(const card of cards)skills[card.slot]=card;
    const rift={...base.rift,skills,order:deck,palette:cards.map(c=>c.element),
      contains(sk,src,m,lo,hi) {
        // Reuse the campaign's body-vs-swept-strip intersection on both legs.
        return base.rift.contains(sk.shape==="line"?{...sk,id:"N02"}:sk,src,m,lo,hi);
      }
    };
    const campaign={...base.campaign,hero,ric,haart:false};
    const session={rift,campaign,rules:base.rules,random:()=>.5};
    // Match the South coast starter for every contender. No borrowed region
    // stats, weapon perks, marks or random criticals during the comparison.
    const baseline=sheetFor("knibbs").sheet;
    const weapon=sia?{...sheetFor("ric").sheet.weapon,range:3.4,mult:1,breakScale:1,windup:.12,
      name:"分水环刃",sweepAngle:115}:base.sheet.weapon;
    const statsFor=w=>({...baseline,hero,weapon:w,range:w.range,critRate:0,sCritRate:0,
      attackInterval:sia?.58:base.sheet.attackInterval,modifiers:[]});
    const close=statsFor(weapon),far=statsFor(base.ranged);
    const stats=()=>p.domain?far:close;
    const p={x:0,z:drill.start,dirX:0,dirZ:-1,hp:baseline.maxHp,maxHp:baseline.maxHp,
      rollCd:0,roll:0,shotCd:0,travel:0,sequence:0,stunUntil:0,silenceUntil:0,
      moving:false,barrierTime:0,hasteTime:0,haste:0};
    const mobs=drill.enemies.map((spec,j)=>({
      site:{id:"duel-"+j,breakWindow:5,...spec},x:spec.x,z:spec.z,dir:0,step:0,phase:j*1.52,
      maxHp:spec.hp,hp:spec.hp,maxSt:spec.poise,st:spec.poise,red:0,heat:0,broken:0,
      cd:spec.opener,heavyCd:0,flash:0,contactIndex:0,windup:0,shots:0,simCrit:"normal"
    }));
    const state={
      hero,stage,drill,player:p,mobs,deck,weapon:weapon.slot,manual:{x:0,z:0},time:0,clock:0,
      travel:false,running:true,started:false,finish:null,hitstop:0,shake:0,bestHit:0,litBuckets:{},
      orbs:cards.flatMap(c=>c.cost),orbCapacity:10,orbSerial:0,prismSources:[],suppressed:{},
      unlockedSkills:skills.map((_,i)=>deck.includes(i)),effects:[],shots:[],projectiles:[],
      bolts:[],fields:[],drops:[],history:[],breaks:0,taken:0,fieldTime:0,attacks:0,rolls:0,
      castCount:0,domainShots:0,ringHits:0,ringCross:0,firePeak:0
    };
    const s=state;
    const available=m=>!!m&&!m.dead&&m.hp>0;
    const blocked=()=>!!(s.finish||p.hp<=0||p.roll>0||p.dash);
    const flags={},noop=()=>{};
    function fx(kind,x,z,opts={}){
      const e={kind,x,z,t:0,at:s.time,hero,life:.42,...opts};
      s.effects.push(e);
      if(kind==="break"){s.breaks++;s.hitstop=Math.max(s.hitstop,.062);}
      return e;
    }
    const orbKit=createCoastOrbs({session,state,flags,incapacitated:blocked,canDrive:()=>false,fx,save:noop});
    // Training allowance: three on-hit draws match the opening card. After
    // this, use the normal hit chance with a reproducible stream per attempt.
    let seed=9488,paid=0,firstColor=null;
    const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    function gainOrb(chance) {
      if(s.orbs.length>=s.orbCapacity)return;
      if(firstColor&&paid<3){paid++;return orbKit.obtainOrb(firstColor);}
      if(next()<chance)return orbKit.obtainOrb(cards[next()<.5?0:1].element);
    }
    function target(reach=stats().range) {
      let m=null,d=reach+1e-7;
      for(const b of mobs){
        if(!available(b))continue;
        const r=dist(p,b);
        if(r<d){m=b;d=r;}
      }
      return m;
    }
    function syncDomain() {
      if(p.territory&&p.territory.until<=s.time+1e-8)p.territory=null;
      const area=p.territory;
      const next=area&&dist(p,area)<=area.radius+1e-8?area:null;
      if((p.domain||null)===next)return;
      if(p.swing?.pending){p.shotCd=Math.min(p.shotCd,.08);p.swing=null;}
      p.domain=next;
      fx("edge",p.x,p.z,{inside:!!next,life:.26});
    }
    function kill(m) {
      m.dead=true;m.warn=m.action=null;m.fall=s.time;
      fx("release",m.x,m.z,{life:.65,radius:m.site.size,color:"#ffd477"});
    }
    function trackHit(m,action,result,broken,basic) {
      const leg=action.leg||"";
      const entry={at:s.clock,enemy:m.site.id,id:basic?(action.trick?"trick":"basic"):action.id,
        leg,broken,damage:result.damage,dye:!broken&&!basic?Math.min(m.st-m.red,result.poise):0,
        element:result.element,affinity:result.affinity};
      s.history.push(entry);
      if(action.id==="N01"&&broken)s.firePeak=Math.max(s.firePeak,result.damage);
      if(leg==="back"){
        s.ringHits++;
        if(!s.blade.out.seen.has(m))s.ringCross++;
        s.hitstop=Math.max(s.hitstop,.043);s.shake=Math.max(s.shake,.15);
      }
      if(basic&&action.trick)s.domainShots++;
      if(broken&&!basic&&result.damage>=100)s.hitstop=Math.max(s.hitstop,.085);
    }
    const combat=CoastCombat.create({
      session,state,p,mobs,flags,dist,available,stats,fx,kill,target,incapacitated:blocked,
      guideHit:trackHit,syncDomain,save:noop,clearShot:()=>true,inSight:()=>true,guideOrb:()=>false,
      ...orbKit,gainOrb,invalidate:noop
    });
    function ready(slot) {
      const card=cards[slot];
      return !!card&&!blocked()&&orbKit.canCast(card.slot)&&
        !(card.id==="S01"&&s.blade)&&!(s.lock>0);
    }
    function autoAim(slot) {
      const c=cards[slot],m=target(c.range+.5)||target(Infinity);
      const v=s.manual;
      if(c.id==="S02"&&Math.hypot(v.x,v.z)>.08)return along(p,unit(v.x,v.z),c.range);
      if(!m)return along(p,{x:p.dirX,z:p.dirZ},c.range);
      if(c.id==="R01"){
        const d=dist(p,m),k=Math.min(.5,.78*c.radius/(d||1));
        return {x:p.x+(m.x-p.x)*k,z:p.z+(m.z-p.z)*k};
      }
      return {x:m.x,z:m.z};
    }
    function point(slot,x,z) {
      const card=cards[slot];
      if(card.shape==="circle"){
        const at=rift.aim(card,p,x,z);return limit(at.x,at.z,radius);
      }
      const d=dist(p,{x,z})>.001?unit(x-p.x,z-p.z):{x:p.dirX,z:p.dirZ};
      return along(p,d,card.range);
    }
    function begin(slot) {
      if(!ready(slot)||!combat.begin(cards[slot].slot))return false;
      const a=autoAim(slot);
      Object.assign(s.aim,point(slot,a.x,a.z),{slot,poseTime:0});
      return true;
    }
    function aim(x,z) {
      if(!s.aim||!Number.isFinite(x+z))return false;
      Object.assign(s.aim,point(s.aim.slot,x,z));return true;
    }
    function cancel(){s.aim=null;}
    function release() {
      const a=s.aim;
      if(!a||!ready(a.slot)){cancel();return false;}
      const card=cards[a.slot];
      const endpoint=point(a.slot,a.x,a.z);
      const length=dist(p,endpoint);
      if(card.shape==="line"&&length<.32){cancel();return false;}
      // Limit the flight to the actual edge of the court, including its trail.
      if(card.shape==="line")skills[card.slot]={...card,range:length};
      const ok=combat.cast(endpoint.x,endpoint.z);
      skills[card.slot]=card;
      if(!ok)return false;
      s.started=true;s.castCount++;
      firstColor??=card.element;
      s.lock=card.delay+.10;
      p.dirX=Math.sin(p.gesture.yaw);p.dirZ=Math.cos(p.gesture.yaw);
      if(card.id==="S01"){
        const out=s.projectiles.at(-1);
        out.sk={...out.sk,leg:"out"};
        s.blade={x:p.x,z:p.z,stage:"launch",turn:endpoint,out,at:s.time};
      }
      if(card.id==="S02"){
        const q=s.projectiles.at(-1);
        p.dash={q,at:s.time,duration:length/card.speed+card.delay};
        fx("rush",p.x,p.z,{X:endpoint.x,Z:endpoint.z,life:p.dash.duration+.34});
      }
      return true;
    }
    function use(slot,x,z) {
      if(!begin(slot))return false;
      if((x!=null||z!=null)&&!aim(x,z)){cancel();return false;}
      return release();
    }
    function steer(x=0,z=0) {
      if(!Number.isFinite(x+z)||s.finish)return;
      s.manual=limit(x,z,1);
      if(Math.hypot(x,z)>.05)s.started=true;
    }
    function evade() {
      if(blocked()||p.rollCd>0||s.aim)return false;
      const dir=dist(s.manual,{x:0,z:0})>.05?unit(s.manual.x,s.manual.z):{x:p.dirX,z:p.dirZ};
      s.started=true;s.rolls++;
      p.roll=.28;p.rollCd=baseline.rollCooldown;
      p.evade={at:s.time,rollTime:p.roll,ux:dir.x,uz:dir.z,x:p.x,z:p.z};
      p.swing=p.gesture=null;
      fx("evade",p.x,p.z,{life:.39,ux:dir.x,uz:dir.z});
      return true;
    }
    function canBasic(){return !s.blade&&!s.lock&&combat.canBasic();}
    function basic() {
      if(!canBasic()||!combat.basic())return false;
      s.started=true;return true;
    }
    // A single returning blade follows the *live* caster, including a dash
    // after the turn. Sweeps share the campaign hit resolver and one hit set
    // per leg, so a slow frame or a U turn cannot create extra damage.
    function beforeFlight(dt) {
      const b=s.blade;
      if(!b)return;
      const c=cards[0];
      if(b.stage==="hold"&&s.time>=b.until){
        b.stage="back";
        b.back={...b.out,sk:{...c,baseDamage:c.backDamage,breakPower:c.backBreak,leg:"back",
          delay:0,speed:c.backSpeed},seen:new Set(),x:b.x,z:b.z};
        fx("turn",b.x,b.z,{life:.36});
      }
      if(b.stage!=="back")return;
      const q=b.back,range=Math.min(dist(b,p),dt*c.backSpeed);
      if(range<1e-6){s.blade=null;return;}
      const v=unit(p.x-b.x,p.z-b.z);
      Object.assign(q,{x:b.x,z:b.z,ux:v.x,uz:v.z,d:0,t:0,offset:0});
      q.sk.range=range;
      s.projectiles.push(q);
    }
    function afterFlight() {
      const b=s.blade;
      if(!b)return;
      const back=b.stage==="back",q=back?b.back:b.out;
      if(b.stage==="launch"&&q.t>=q.sk.delay)b.stage="out";
      b.x=q.x+q.ux*q.d;b.z=q.z+q.uz*q.d;
      if(q.d+1e-6<q.sk.range)return;
      if(back){
        if(dist(b,p)<1e-4){
          fx("catch",p.x,p.z,{life:.21});
          s.blade=null;
        }
      }else if(b.stage!=="hold"){
        Object.assign(b,{stage:"hold",until:s.time+cards[0].hold});
      }
    }
    function movePlayer(dt) {
      const x=p.x,z=p.z;
      let to;
      if(p.dash){
        const a=p.dash.q;
        to=limit(a.x+a.ux*a.d,a.z+a.uz*a.d);
        if(a.d+1e-5>=a.sk.range)p.dash=null;
      }else if(p.roll>0){
        const e=p.evade;
        p.roll=Math.max(0,p.roll-dt);
        const l=3.35*Math.sin((1-p.roll/e.rollTime)*Math.PI*.5);
        to=limit(e.x+e.ux*l,e.z+e.uz*l);
      }else{
        const v=s.manual;
        if(Math.hypot(v.x,v.z)>.05){
          const u=unit(v.x,v.z);
          p.dirX=u.x;p.dirZ=u.z;
        }
        to=limit(x+v.x*dt*6,z+v.z*dt*6);
        for(const m of mobs)if(available(m)){
          const d=dist(m,to),r=.38+.61*m.site.size;
          if(d<r){
            const n=d>1e-6?unit(to.x-m.x,to.z-m.z):{x:0,z:1};
            to=limit(m.x+n.x*r,m.z+n.z*r);
          }
        }
      }
      const move=dist(p,to);
      p.x=to.x;p.z=to.z;p.moving=move>.0001;
      if(!p.evade||s.time-p.evade.at>.29)p.travel+=move;
      p.speed=dt?move/dt:0;
      syncDomain();
      if(p.domain)s.fieldTime+=dt;
    }
    function warn(m) {
      const site=m.site;
      const dir=unit(p.x-m.x,p.z-m.z);
      const type=site.attack==="claw"&&dist(m,p)>4.8?"spot":site.attack;
      const circle=type==="spot"||type==="claw";
      m.dir=Math.atan2(dir.x,dir.z);
      m.warn={type,duration:site.windup,at:s.time,x:type==="spot"?p.x:m.x,z:type==="spot"?p.z:m.z,
        ux:dir.x,uz:dir.z,radius:type==="spot"?1.65:4.32,length:14,half:1.08,circle};
      m.windup=site.windup;
    }
    function inDanger(who,w) {
      if(w.circle)return dist(who,w)<w.radius;
      const dx=who.x-w.x,dz=who.z-w.z,along=dx*w.ux+dz*w.uz;
      return along>=-.12&&along<w.length&&Math.abs(dx*w.uz-dz*w.ux)<w.half;
    }
    function strike(m) {
      const w=m.warn;
      m.step++;
      m.action={at:s.time,kind:"strike",duration:w.duration,ux:w.ux,uz:w.uz};
      m.warn=null;m.shots++;m.cd=m.site.interval-m.site.windup;
      fx("swell",w.x,w.z,{...w,at:s.time,life:.38});
      if(p.roll>0||!inDanger(p,w))return;
      const amount=m.site.power;
      s.taken+=Math.min(amount,p.hp);
      p.hp=Math.max(0,p.hp-amount);
      s.shake=.19;
      fx("wound",p.x,p.z,{damage:amount,ux:w.ux,uz:w.uz,life:.4});
      fx("number",p.x,p.z,{hurt:true,digits:"−"+amount,text:"−"+amount,y:1.5,life:.72});
    }
    function foe(m,dt) {
      m.flash=Math.max(0,m.flash-dt);
      if(m.dead)return;
      if(m.broken>0){
        m.broken=Math.max(0,m.broken-dt);
        if(m.broken===0){m.st=m.maxSt;m.cd=1.4;}
        return;
      }
      if(m.heat>0){
        m.heat=Math.max(0,m.heat-dt);
        if(!m.heat)m.red=0;
      }
      if(m.warn){
        m.windup=Math.max(0,m.windup-dt);
        if(!m.windup)strike(m);
        return;
      }
      m.dir=Math.atan2(p.x-m.x,p.z-m.z);
      if(m.site.roam&&dist(p,m)>2.75&&s.time-(m.action?.at??-99)>.42){
        const v=unit(p.x-m.x,p.z-m.z);
        m.x+=v.x*1.64*dt;m.z+=v.z*1.64*dt;
      }
      m.cd-=dt;
      if(m.cd<=0)warn(m);
    }
    function advance(dt) {
      if(s.hitstop>0){
        s.hitstop=Math.max(0,s.hitstop-dt);
        return;
      }
      s.time+=dt;
      if(s.aim)s.aim.poseTime+=dt;
      s.shake*=Math.exp(-16*dt);
      for(const e of s.effects)e.t=s.time-e.at;
      s.effects=s.effects.filter(e=>e.t<=e.life);
      if(!s.started||s.finish)return;
      s.clock+=dt;
      p.rollCd=Math.max(0,p.rollCd-dt);
      p.shotCd=Math.max(0,p.shotCd-dt);
      s.lock=Math.max(0,(s.lock||0)-dt);
      if(!p.dash)movePlayer(dt);
      beforeFlight(dt);
      combat.spells(dt);
      if(p.dash)movePlayer(dt);
      afterFlight();
      combat.stars();
      if(p.swing?.pending&&s.time+1e-7>=p.swing.at+p.swing.delay){
        s.attacks++;combat.connect(p.swing);
      }
      if(canBasic()){
        const to=target();
        if(to)combat.startSwing(to,0);
      }
      if(p.swing&&!p.swing.pending&&s.time>p.swing.at+p.swing.period+.15)p.swing=null;
      for(const m of mobs)foe(m,dt);
      if(p.hp<=0||!mobs.some(available)){
        s.finish={win:p.hp>0,at:s.time};
        s.running=false;cancel();p.moving=false;s.manual={x:0,z:0};
        p.swing=null;p.dash=null;s.blade=null;p.roll=0;
        for(const m of mobs)m.warn=null;
      }
    }
    let remainder=0;
    function step(seconds) {
      if(!Number.isFinite(seconds)||seconds<=0)return;
      remainder+=seconds;
      while(remainder+1e-10>=stepTime){
        advance(stepTime);remainder-=stepTime;
      }
    }
    return {state,cards,stats,ready,begin,aim,cancel,release,use,steer,basic,evade,step,autoAim,point,target,
      stock:orbKit.counts,canBasic,inDanger,rift,campaign};
  }
  return {create,drills,names,settings,stepTime,radius};
})();
