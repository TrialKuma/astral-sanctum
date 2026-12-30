"use strict";

// The campaign owns one journal per hero. Table rows are immutable templates.
// Saves contain acquisitions, investment steps and casts, never copied balance.
const GrandeProgression=(()=>{
  const positive=n=>Math.max(0,Math.min(1e9,Math.trunc(Number(n))||0));
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const money={alloy:"星纹锻材",scroll:"术式残卷",
    fire:"火共鸣晶髓",ice:"冰共鸣晶髓",earth:"土共鸣晶髓",wind:"风共鸣晶髓",dark:"暗共鸣晶髓",light:"光共鸣晶髓"};
  // This journal uses the northern forge and its local scrolls. The same
  // recipes and quantities apply. Neither material can leak into another save.
  if(!globalThis.GrandeWorld&&globalThis.Grande?.region?.id==="north-ebisdo"){
    money.alloy="高阶武器改造核心";money.scroll="深海术式残卷";
  }
  // Chests and adventures share their one-off flags across the party. Award
  // the active hero's recipe at collection, even after a switch in the field.
  function grantCache(s,rift,kind){
    const items={};
    if(kind!=="folio")items.alloy=1;
    if(kind!=="forge"){
      const skill=rift.skills[s.deck[0]??rift.starter];
      items.scroll=1;
      items[skill.cost[0]]=1;
    }
    const entries=Object.entries(items);
    for(const [key,n] of entries)s.materials[key]+=n;
    return {items,reward:entries.map(([key,n])=>money[key]+" +"+n).join(" · ")};
  }
  function coreColor(a,Rift){
    if(a.elite&&a.coreSlot!=null)return Rift.palette[a.coreSlot];
    const elem=a.element==="ice"&&Rift.palette.includes("light")?"light":a.element;
    return Rift.skills[a.unlockSkill]?.cost[0]||(Rift.palette.includes(elem)?elem:Rift.palette[a.materialIndex||0]);
  }
  // Several former elite stops now share one encounter. GM previews and
  // pickups use the same number of complete material sets.
  function eliteMaterials(a,Rift,cfg){
    const sets=a.materialSets??1;
    return a.eliteReward==="metal"?{alloy:cfg.eliteMetal*sets}:
      {color:coreColor(a,Rift),cores:cfg.coreDrop*sets,scroll:cfg.eliteScroll*sets};
  }
  function eliteLabel(a,short=false,Rift=globalThis.Rift,cfg=globalThis.Grande.tables.formulas){
    const {alloy,color,cores,scroll}=eliteMaterials(a,Rift,cfg);
    if(alloy!==undefined)return short?"锻材":money.alloy+" × "+alloy;
    return short?Rift.elements[color]+"晶髓 · 残卷":money[color]+" × "+cores+" · "+money.scroll+" × "+scroll;
  }
  // Both the overhead preview and the actual drops use the active hero's recipe.
  function materialDrops(a,Rift,cfg){
    if(!a.isBoss&&!a.leader&&!a.elite)return [];
    const elite=a.elite?eliteMaterials(a,Rift,cfg):null;
    const mult=a.id==="warden-32"?3:["grove-gate","keeper-23","skipper-29"].includes(a.id)?2:1;
    const bundles=elite?.alloy!==undefined?[["metal",{alloy:elite.alloy}]]:
      [["core",{[elite?.color??coreColor(a,Rift)]:(elite?.cores??cfg.coreDrop)*mult}],
       ["scroll",{scroll:(elite?.scroll??cfg.lordScroll)*mult}]];
    if(a.leader||a.isBoss)bundles.push(["metal",{alloy:cfg.metalDrop*mult}]);
    return bundles;
  }
  const bonusNames={breakDamage:"痛击",weakDamage:"弱点看破",orbs:"聚能产珠",magic:"同调余韵",
    poise:"摧锋",critDamage:"致命一击",recovery:"咏唱加速"};
  const bonusInfo={breakDamage:"提高击溃伤害",weakDamage:"提高弱点伤害",orbs:"提高普攻产珠率",magic:"提高魔力",
    poise:"提高击溃力强化",critDamage:"提高暴击伤害",recovery:"缩短施法后摇"};
  const extraNames={return:"元素返还",exploit:"破防追击",weakBreak:"弱点破甲",sunder:"致命破绽",quick:"极速衔接"};
  const extraText=(k,n)=>({
    return:"施放后返还 "+n+" 颗首色元素珠。",exploit:"命中已击溃的目标时，伤害提高 "+n+"%。",
    weakBreak:"命中弱点时，击溃力提高 "+n+"%。",sunder:"这张卡的暴击率提高 "+n+"%。",quick:"这张卡的施法后摇缩短 "+n+"%。"
  })[k];
  function passiveInfo(p,Rift){
    if(!p)return null;
    const c=Rift.elements[p.color],n=p.amount;
    const [name,description]={
      starter:["战备充能 · "+c+" +"+n,"进入区域或离营时补足 "+n+" 颗"+c+"珠。"],
      draw:["元素牵引 · "+c+" +"+n+"%","抽取元素珠时，"+c+"珠的随机权重提高 "+n+"%。"],
      prism:["虹珠回响 "+n+"%","消耗元素珠时有 "+n+"% 概率返还等量万能虹珠。"],
      burst:["破防涌珠 +"+n,"将目标击溃时立刻抽取 "+n+" 颗元素珠。"]
    }[p.id];
    const bonus=p.bonus?passiveInfo(p.bonus,Rift):null;
    return {...p,name,description:description+(bonus?"\n"+bonus.name+"　"+bonus.description:"")};
  }
  function dayKey(now=CoastPlatform.browser.now(),cfg=globalThis.Grande.tables.formulas){
    const d=new Date(now);
    if(d.getHours()<cfg.resetHour)d.setDate(d.getDate()-1);
    return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate();
  }
  function gear(s,slot,Grande=globalThis.Grande){
    const row=Grande.weapons[slot]?.[8];
    if(!row)return null;
    const bank=s.forge?.[row.id]||{},stars={},perks={},traits=[];
    for(const k of ["crit","defense","speed"])stars[k]=[Math.min(row[k+"Max"],row[k]+positive(bank[k])),row[k+"Max"]];
    for(let i=1;i<=4;i++){
      const id=row["trait"+i],max=row["max"+i],step=row["step"+i];
      if(id==="none")continue;
      // The journal records successful rolls. A trait grants nothing until
      // its first hit, which pays the activation amount instead of a step.
      const rolls=positive(bank[id]),activation=row["start"+i];
      const value=rolls?Math.min(max,+(activation+step*(rolls-1)).toFixed(6)):0;
      perks[id]=value;
      traits.push({id,name:bonusNames[id],active:rolls>0,activation,value,max,step,unit:"%",
        description:bonusInfo[id]+" "+value+"%。"});
    }
    return {id:row.id,row,stars,perks,traits};
  }
  function card(s,i,sk=Rift.skills[i],weapon=s.weapon,level=s.cards?.[sk?.id]?.level,hero=globalThis.Grande){
    if(!sk?.id||!sk.extras)return sk;
    const rec=s.cards?.[sk.id],lv=Math.min(sk.maxLevel,positive(level)||1),extra={};
    for(const e of sk.extras)if(rec?.lit?.[e.id])extra[e.id]=e.value;
    const reduction=gear(s,weapon,hero)?.perks.recovery||0;
    const levelPercent=CoastTables.skillScale[lv-1];
    return {...sk,level:lv,levelPercent,extra,
      baseDamage:sk.baseDamage*levelPercent/100,breakPower:sk.breakPower*levelPercent/100,
      critChanceBonus:(sk.critChanceBonus||0)+(extra.sunder||0),
      recovery:sk.recovery*(1-(extra.quick||0)/100)*(1-reduction/100)};
  }
  function countCast(progress,token){
    if(!token||token.counted||!token.paid)return;
    token.counted=true;
    const a=token.card,rec=progress[a.id];
    if(!rec)return;
    let changed=false;
    for(const e of a.extras){
      if(rec.lit[e.id]||a.level<e.level)continue;
      rec.casts[e.id]=Math.min(e.required,positive(rec.casts[e.id])+1);
      changed=true;
    }
    return changed;
  }
  function create(ctx){
    const {state:s,saved,trial,save,stats,ownsWeapon,weapons,enqueue,draw,zone,news,fx,resetMob,canTravel,clearSpells,endEncounters,invalidate}=ctx;
    // These references belong to this career, even when the HUD changes heroes.
    const {runtime:{campaign:Grande,rift:Rift,world:Coast},platform}=ctx;
    const f=()=>Grande.tables.formulas;
    const currentCard=(i,sk=Rift.skills[i],weapon=s.weapon,level)=>card(s,i,sk,weapon,level,Grande);
    const sites=s.mobs.filter(m=>!m.member&&!m.eventMob);
    const p=s.player;
    const mats=s.materials=Object.fromEntries(Object.keys(money).map(k=>[k,positive(saved.materials?.[k])]));
    const marks=s.imprints={},progress=s.cards={};
    const valid=i=>Number.isInteger(i)&&Rift.order.includes(i);
    for(const i of Rift.order){
      const sk=Rift.skills[i],r=saved.cards?.[sk.id];
      const rec=progress[sk.id]={level:Math.max(1,positive(r?.level)),casts:{},lit:{}};
      for(const e of sk.extras){
        rec.casts[e.id]=positive(r?.casts?.[e.id]);rec.lit[e.id]=r?.lit?.[e.id]===true;
      }
      if(saved.imprints?.[sk.id]&&!s.unlockedSkills[i])marks[sk.id]=true;
    }
    s.forge={};
    for(const parts of Object.values(Grande.weapons)){
      const id=parts[8].id,record=s.forge[id]={};
      for(const key of ["crit","defense","speed",...Object.keys(bonusNames)])record[key]=positive(saved.forge?.[id]?.[key]);
    }
    if(!ctx.switching){
      s.beacons={};
      for(const a of Coast.waypoints)if(saved.beacons?.[a.id]===true)s.beacons[a.id]=true;
      s.travel=s.relicPulse=null;
    }
    const costs=(pairs)=>{
      const list=pairs.filter(([,n])=>n>0).map(([id,need])=>({id,name:money[id],have:mats[id],need}));
      return {costs:list,ready:list.length>0&&list.every(c=>c.have>=c.need)};
    };
    const pay=offer=>{for(const c of offer.costs)mats[c.id]-=c.need;};
    function cardInfo(i){
      if(!valid(i))return null;
      const a=currentCard(i),rec=progress[a.id],known=!!s.unlockedSkills[i];
      const here=zone();
      const ritual=sites.find(m=>m.site.home===here&&m.site.unlockSkill===i)?.site||sites.find(m=>m.site.unlockSkill===i)?.site;
      const source=ritual?ritual.name:a.id==="H05"?"积灰的废晶箱":"初始术式";
      const up=costs([["scroll",f().scrollBase+f().scrollStep*(a.level-1)],[a.cost[0],f().coreBase+f().coreStep*(a.level-1)]]);
      if(!known||a.level>=a.maxLevel)up.ready=false;
      return {id:a.id,level:a.level,maxLevel:a.maxLevel,levelPercent:a.levelPercent,known,canResonate:!!marks[a.id]&&!known,source,
        ...Rift.cardTotals(stats(),a),
        attack:a.baseDamage,breakPower:a.breakPower,shock:!!a.shock,stars:a.stars,description:a.description,upgrade:up,
        passive:passiveInfo(a.passive,Rift),extras:a.extras.map(e=>({...e,name:extraNames[e.id],description:extraText(e.id,e.value),
          active:!!rec.lit[e.id],progress:Math.min(e.required,rec.casts[e.id]||0)}))};
    }
    function resonate(i){
      const r=cardInfo(i);
      if(!r?.canResonate||s.aim)return false;
      delete marks[r.id];s.unlockedSkills[i]=true;
      s.slots=trial?4:Math.min(4,Rift.order.filter(v=>s.unlockedSkills[v]).length);
      if(s.deck.length<s.slots)s.deck.push(i);
      s.orbSerial++;news("共鸣 · "+Rift.skills[i].name);save();return true;
    }
    function upgradeCard(i){
      const r=cardInfo(i);
      if(!r?.upgrade.ready||s.aim)return false;
      pay(r.upgrade);progress[r.id].level++;s.orbSerial++;
      save();return true;
    }
    function upgradePreview(i){
      if(!valid(i))return null;
      const current=currentCard(i);
      if(current.level>=current.maxLevel)return null;
      const next=currentCard(i,Rift.skills[i],s.weapon,current.level+1);
      const sheet=stats();
      const numbers=sk=>({
        attack:sk.baseDamage,breakPower:sk.breakPower,levelPercent:sk.levelPercent,...Rift.cardTotals(sheet,sk),
        normal:Rift.summary(sheet,sk,{defense:sheet.enemyDefense}).total,
        broken:Rift.summary(sheet,sk,{broken:true}).total
      });
      return {current:numbers(current),next:numbers(next),hits:Rift.ticks(current)};
    }
    const inCombat=()=>s.time<s.dangerUntil||s.mobs.some(m=>!m.dead&&m.aggressive&&!m.site.resource);
    const nearForge=()=>Coast.forges.find(a=>dist(a,p)<=f().forgeRadius);
    function gearInfo(slot){
      if(!Object.hasOwn(weapons,slot))return null;
      const w=weapons[slot],v=gear(s,slot,Grande),{row,stars,traits}=v,owned=ownsWeapon(slot);
      const atForge=!!nearForge()&&!inCombat()&&!s.travel&&s.fallenAt==null&&s.recoverUntil==null;
      const modify=costs([[row.cost,row.costQty]]);
      // Each unfinished stat has one chance, independent of its remaining ranks.
      modify.pool=Object.keys(stars).filter(k=>stars[k][0]<stars[k][1]);
      for(const t of traits)if(t.value<t.max)modify.pool.push(t.id);
      modify.ready&&=atForge&&owned&&!s.aim&&modify.pool.length>0;
      const sheet=ctx.sheet(slot);
      let description=row.description;
      if(row.id==="NW1"){
        const pattern=w.pierceCount>1?`沿射线最多命中 ${w.pierceCount} 名敌人（含主目标）`:"只命中单个目标";
        description=`抵近射击，出手即命中。${pattern}。`;
      }
      return {id:v.id,name:w.name,description,stars,traits,owned,atForge,modify,
        attackRate:w.mult,breakRate:w.breakScale,
        attack:sheet.basicDamage,breakPower:sheet.breakPower,magic:sheet.weaponMagic,
        interval:sheet.attackInterval,range:w.range};
    }
    function modifyWeapon(slot){
      // Reject legacy targeted requests without charging for a different roll.
      if(arguments.length!==1)return false;
      const info=gearInfo(slot);
      if(!info?.modify.ready)return false;
      const {pool}=info.modify;
      const key=pool[Math.floor(platform.random()*pool.length)];
      const trait=info.traits.find(t=>t.id===key);
      const previous=trait?trait.value:info.stars[key][0];
      pay(info.modify);
      const record=s.forge[info.id];
      record[key]=positive(record[key])+1;
      invalidate();s.orbSerial++;save();
      const after=gear(s,slot,Grande);
      const value=trait?after.perks[key]:after.stars[key][0];
      return {key,previous,value,star:!trait,activated:!!trait&&!trait.active};
    }
    function passives(id){
      const effects=[];
      for(const i of s.deck){
        if(!s.unlockedSkills[i])continue;
        const slot=Rift.skills[i].passive;
        if(slot?.id===id)effects.push(slot);
        if(slot?.bonus?.id===id)effects.push(slot.bonus);
      }
      return effects;
    }
    function starter(){
      const totals={};
      for(const b of passives("starter"))totals[b.color]=(totals[b.color]||0)+b.amount;
      for(const e of Rift.palette){
        const need=(totals[e]||0)-s.orbs.filter(c=>c===e).length;
        for(let j=0;j<need&&s.orbs.length<s.orbCapacity;j++)enqueue(e);
      }
    }
    function drawWeight(color){
      return 1+passives("draw").reduce((n,b)=>n+(b.color===color?b.amount:0),0)/100;
    }
    function onBreak(){
      for(const b of passives("burst"))for(let j=0;j<b.amount;j++)draw();
    }
    function refund(sk){
      for(let j=0;j<(sk.extra.return||0);j++)enqueue(sk.cost[0]);
      if(passives("prism").some(b=>platform.random()<b.amount/100))for(let j=0;j<sk.cost.length;j++)enqueue("prism","refund");
    }
    let pending=Rift.order.some(i=>progress[Rift.skills[i].id].level>1);
    function recordCast(token){
      if(countCast(progress,token))pending=true;
    }
    function awaken(){
      if(!pending||inCombat())return;
      pending=false;
      for(const i of Rift.order){
        const a=Rift.skills[i],rec=progress[a.id];
        for(const e of a.extras){
          if(rec.lit[e.id]||rec.level<e.level||!(rec.casts[e.id]>=e.required))continue;
          rec.lit[e.id]=true;
          s.awakenings.push({id:a.id,name:a.name,extra:e.id,title:extraNames[e.id]});
          save();
        }
      }
    }
    const validSite=new Map(sites.map(m=>[m.site.id,m]));
    let serial=0;
    function addDrop(source,kind,home,x,z,items,imprint){
      if(!Object.keys(items).length&&!imprint)return;
      s.drops.push({id:source+"-"+(++serial),source,kind,home,x,z,items,imprint,age:0,spawnAt:s.time});
    }
    function scatter(m){
      const a=m.site,bundles=materialDrops(a,Rift,f());
      if(!bundles.length)return;
      const i=a.unlockSkill,sk=Rift.skills[i],mark=sk&&!s.unlockedSkills[i]?sk.id:null;
      for(let j=0;j<bundles.length;j++){
        const [kind,items]=bundles[j],angle=j*2*Math.PI/bundles.length+.4;
        let x=m.x+.69*Math.cos(angle),z=m.z+.69*Math.sin(angle);
        if(!Coast.walkable(x,z,true)){x=m.x;z=m.z;}
        addDrop(a.id,kind,a.home,x,z,items,kind==="core"?mark:null);
      }
    }
    function restore(list){
      if(!Array.isArray(list))return;
      for(const d of list){
        if(!d||!["core","scroll","metal"].includes(d.kind))continue;
        const site=validSite.get(d.source)?.site;
        if(!site){
          // Retired elites have no position to restore their uncollected
          // drops to. Settle only materials backed by a recorded clear.
          if(saved.defeated?.[d.source]>0&&!d.imprint)
            for(const [k,v] of Object.entries(d.items||{}))if(Object.hasOwn(money,k))mats[k]+=positive(v);
          continue;
        }
        if(!s.defeated[d.source])continue;
        const items={};
        for(const [k,v] of Object.entries(d.items||{}))if(Object.hasOwn(money,k)&&positive(v))items[k]=positive(v);
        const mark=Rift.skills[site.unlockSkill]?.id;
        const ok=Number.isFinite(d.x+d.z)&&dist(d,site)<600&&Coast.walkable(d.x,d.z,true);
        addDrop(site.id,d.kind,site.home,ok?d.x:site.x,ok?d.z:site.z,items,d.imprint===mark?mark:null);
      }
    }
    function pulse(a,kind){s.relicPulse={x:a.x,z:a.z,sourceId:a.id,kind,time:.8};}
    function collect(d){
      if(d.age<.6||dist(d,p)>f().pickupRadius)return false;
      if(Coast.clear&&!Coast.clear(p,d))return false;
      if(d.home==="guild"&&globalThis.GrandeCity?.clear&&!GrandeCity.clear(p.x-Grande.guildX,p.z,d.x-Grande.guildX,d.z))return false;
      for(const [k,v] of Object.entries(d.items))mats[k]+=v;
      const i=Rift.index(d.imprint);
      if(valid(i)&&!s.unlockedSkills[i]){
        marks[d.imprint]=true;
        s.orbSerial++;
      }
      const gains=Object.entries(d.items).map(([material,n])=>({material,value:"+"+n}));
      const label=gains.map(g=>money[g.material]+" "+g.value).join("  ");
      if(gains.length)fx("number",d.x,d.z,{text:label,gains,life:1.4});
      pulse(d,"pickup");
      return true;
    }
    function refreshDay(force=false){
      const day=dayKey(platform.now(),f());
      if(!force&&day===s.day)return false;
      s.day=day;
      for(const m of s.mobs){
        if(m.eventMob)continue;
        m.used=0;m.remaining=m.site.charges;
        if(m.dead){
          s.cooldowns[m.site.id]=0;m.dead=false;
          resetMob(m);
        }
      }
      save();return true;
    }
    function reconcile(){
      invalidate();s.orbSerial++;s.aim=null;
      for(const m of s.mobs){
        if(m.eventMob)continue;
        // Refresh counts come from the current table. Skill rewards stay hero-local.
        const a=Coast.bySite.get(m.site.id);
        m.site.charges=a.charges;
        m.remaining=Math.max(0,a.charges-m.used);
        if(!m.remaining)m.dead=true;
        else if(m.dead&&!m.awaitClear&&s.cooldowns[a.id]<=s.time){m.dead=false;resetMob(m);}
      }
      pending=true;
    }
    function canTeleport(id){
      const a=Coast.waypoints.find(v=>v.id===id);
      return !!(a&&s.fallenAt==null&&s.recoverUntil==null&&s.beacons[id]&&canTravel(a.home)&&!s.travel&&!inCombat()&&!s.aim&&!p.roll);
    }
    function teleport(id){
      if(!canTeleport(id))return false;
      const duration=f().travelTime;
      s.travel={id,remaining:duration,duration};
      s.manual={x:0,z:0};p.swing=null;p.moving=false;
      fx("ring",p.x,p.z,{color:"#7debd9",radius:2.3,life:duration});return true;
    }
    function travel(dt){
      const a=Coast.waypoints.find(v=>v.id===s.travel.id);
      if(!a||inCombat()){s.travel=null;return;}
      s.travel.remaining-=dt;
      if(s.travel.remaining>1e-9)return;
      const prior=zone();
      s.travel=null;
      s.manual={x:0,z:0};
      let destination=a;
      // Keep the crystal beside the player and avoid the nearest wall.
      for(const [dx,dz] of [[-1.59,.43],[1.59,-.43],[.43,1.59],[-.43,-1.59]]){
        const x=a.x+dx,z=a.z+dz;
        if(!Coast.walkable(x,z,true))continue;
        if(Coast.clear&&!Coast.clear(a,{x,z}))continue;
        if(a.home==="guild"&&globalThis.GrandeCity?.clear&&!GrandeCity.clear(a.x-Grande.guildX,a.z,x-Grande.guildX,z))continue;
        destination={x,z};break;
      }
      ctx.relocate(destination.x,destination.z);
      clearSpells();endEncounters();s.shots=[];
      p.inv=1;p.moving=false;
      if(prior!==a.home)starter();
      pulse(a,"arrive");news(a.name);save();
    }
    let lastZone=zone(),inside=false,checkAt=0;
    function entered(home){
      lastZone=home;
      const pt=Coast.warps[home];inside=!!pt&&Math.hypot(pt[0]-p.x,pt[1]-p.z)<=Coast.spring.radius;
      if(!trial)starter();
    }
    function step(dt){
      if(s.relicPulse&&(s.relicPulse.time-=dt)<=0)s.relicPulse=null;
      if(s.time>=checkAt){checkAt=s.time+1;refreshDay();}
      const home=zone(),pt=Coast.warps[home];
      const at=!!pt&&Math.hypot(pt[0]-p.x,pt[1]-p.z)<=Coast.spring.radius;
      if(home!==lastZone)entered(home);
      else if(inside&&!at&&!trial)starter();
      inside=at;
      for(const a of Coast.waypoints){
        if(a.home!==home||s.beacons[a.id]||dist(a,p)>f().beaconRadius)continue;
        s.beacons[a.id]=true;pulse(a,"activate");
        if(!a.camp)news("信标点亮 · "+a.name);
        save();
      }
      awaken();
    }
    function snapshot(){
      return {version:9,day:s.day,learned:Rift.order.filter(i=>s.unlockedSkills[i]).map(i=>Rift.skills[i].id),
        spent:Object.fromEntries(s.mobs.filter(m=>!m.member&&m.used).map(m=>[m.site.id,m.used])),cards:progress,
        imprints:marks,materials:mats,forge:s.forge,beacons:s.beacons,
        relics:s.drops.filter(d=>d.kind).map(({source,kind,x,z,items,imprint})=>({source,kind,x,z,items,imprint}))};
    }
    if(!ctx.switching){
      s.awakenings=[];
      restore(saved.relics);
    }
    if(globalThis.GrandeWorld&&!trial&&!Grande.kit){
      const map=GrandeWorld.heroSkillUnlocks?.[Grande.hero]||{};
      const party=GrandeWorld.partyState(s.story,s.defeated);
      if(party.unlocked.includes(Grande.hero)){
        for(const [siteId,code] of Object.entries(map)){
          if(!s.defeated[siteId])continue;
          const idx=Rift.index(code);
          if(!valid(idx)||s.unlockedSkills[idx]||marks[code])continue;
          if(s.drops.some(d=>d.source===siteId&&d.kind==="core"))continue;
          marks[code]=true;
          const c=Rift.skills[idx].cost[0];
          if(mats[c]<f().coreDrop)mats[c]+=f().coreDrop;
          if(mats.scroll<f().lordScroll)mats.scroll+=f().lordScroll;
        }
      }
    }
    if(!trial&&!Grande.kit&&Grande.hero==="haart"&&s.worldEvents?.["adv-plorant"]){
      const idx=Rift.index("H05");
      if(valid(idx)&&!s.unlockedSkills[idx]&&!marks.H05){
        marks.H05=true;
        const c=Rift.skills[idx].cost[0];
        if(mats[c]<f().coreDrop)mats[c]+=f().coreDrop;
        if(mats.scroll<f().lordScroll)mats.scroll+=f().lordScroll;
      }
    }
    if(!ctx.switching&&!saved.handoff)entered(zone());
    const api={cardInfo,gearInfo,upgradeCard,upgradePreview,resonate,modifyWeapon,nearForge,inCombat,canTeleport,teleport,
      nextSkillSite(home){
        for(const i of Rift.order.slice(1)){
          const target=sites.find(({site:a})=>a.home===home&&a.unlockSkill===i&&!s.defeated[a.id]);
          if(target)return target.site;
        }
      },
      activeSkill:i=>currentCard(i),refreshDaily:()=>refreshDay()};
    return {api,snapshot,scatter,collect,step,travel,entered,reconcile,refreshDay,drawWeight,refund,onBreak,recordCast,inCombat};
  }
  return {create,gear,card,dayKey,money,eliteLabel,materialDrops,grantCache,countCast};
})();
