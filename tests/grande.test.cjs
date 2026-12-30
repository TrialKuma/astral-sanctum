const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const vm=require("node:vm");

// Same classic-script order as the offline build. No DOM, renderer or GM storage shared.
function campaign(hero="knibbs",store={},seed=1,run="",kit=""){
  const localStorage={getItem:k=>store[k],setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
  const math=Object.create(Math);
  math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const c={Math:math,localStorage,URLSearchParams,location:{search:"?hero="+hero+"&run="+encodeURIComponent(run)+"&kit="+encodeURIComponent(kit)}};
  c.window=c;vm.createContext(c);
  for(const id of ["platform","config/tables-data","config/table-codec","grande","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs"),"prologue"]){
    const file=join(__dirname,"..","coast",id+".js");
    vm.runInContext(readFileSync(file,"utf8"),c,{filename:file});
  }
  const api=vm.runInContext("({Grande,GrandeData,Coast,CoastArt,Rift,CoastBalance,CoastTuning,Expedition,Prologue})",c);
  api.trial=(opts={})=>api.Expedition.create({trialProfile:{...api.CoastTuning.defaults(),...opts}});
  return api;
}
const mob=(g,id)=>g.state.mobs.find(m=>m.site.id===id);
function advance(g,seconds){
  for(let n=Math.round(seconds*60);n>0;n--)g.step(1/60);
}
function jump(g,id,d=2){
  const m=mob(g,id);Object.assign(g.state.player,{x:m.site.x,z:m.site.z+d,inv:0});return m;
}
function beat(g,id){
  const m=jump(g,id);
  m.hp=1;g.state.player.shotCd=0;
  advance(g,.95);assert.ok(m.dead,id);
  return m;
}
function retrieve(g,m){
  const s=g.state,i=m.site.unlockSkill;
  if(i!=null)assert.equal(s.unlockedSkills[i],false,"击杀不直接解锁");
  for(const drop of s.drops.filter(d=>d.source===m.site.id&&d.kind)){
    Object.assign(s.player,{x:drop.x,z:drop.z});advance(g,.7);
    assert.ok(!s.drops.includes(drop),drop.kind);
  }
  if(i!=null){
    assert.ok(g.cardInfo(i).canResonate,m.site.id);
    assert.ok(g.resonate(i));assert.equal(g.resonate(i),false);
  }
}
function returnToForge(g,api){
  const a=api.Coast.forges.find(v=>v.home===api.Grande.home);
  Object.assign(g.state.player,{x:a.x,z:a.z});advance(g,6.2);
  assert.equal(g.inCombat(),false);
  assert.equal(g.state.weapon,api.Grande.primary);
  assert.equal(g.craftWeapon,undefined);
}
function strike(g,i,m){
  assert.ok(g.begin(i),"begin "+i);assert.ok(g.cast(m.x,m.z));
}
test("每轮投放、前庭预算、首领系数和可达性",()=>{
  const {Coast:c,CoastArt,CoastBalance:b,Prologue}=campaign();
  CoastArt.landscape(true);
  function budget(sites,both=true){
    const tally={salt:0,bud:0,dew:0};
    for(const s of sites)if(s.amount&&s.loot in tally)tally[s.loot]+=s.amount*(both?s.charges:1);
    return [tally.salt,tally.bud*5,tally.dew];
  }
  const port=c.sites.filter(a=>a.home==="port"),guild=c.sites.filter(a=>a.home==="guild");
  assert.deepEqual([port.length,guild.length],[88,189]);
  assert.deepEqual(budget(port),[110,1200,20]);
  assert.deepEqual(budget(guild),[122,1930,26]);
  assert.equal(port.filter(s=>s.resource).length,46);
  assert.equal(guild.filter(s=>s.resource).length,122);
  // Two small red crystals and the dock hunt. The other 10 HP now lie farther inland.
  assert.deepEqual(budget(port.filter(s=>/^harvest-[0-5]$|^dock-/.test(s.id)),false),[6,30,0]);
  for(const m of [...port,...guild,...Prologue.npcs,...Prologue.zones]){
    assert.ok(c.walkable(m.x,m.z),m.id);
    if(!m.home)continue;
    const boss=m.leader||m.isBoss;
    assert.equal(m.charges,m.resource||boss||m.elite?2:m.formation==="solo"?3:4,m.id);
    assert.equal(m.recharge,boss?1800:m.elite?1200:300);
  }
  const boss=b.site(port.find(s=>s.id==="chime")),west=b.site(port.find(s=>s.id==="west-pack"));
  assert.deepEqual([boss.hp,boss.poise,boss.power,Math.round(boss.power*boss.heavyMult)],[6800,225,65,163]);
  assert.deepEqual([west.hp,west.poise,west.power],[980,105,21]);
  const pass=c.bridges.find(b=>b.to==="guild");
  for(let j=0;j<=100;j++){const p=c.crossing(pass,j/100);assert.ok(c.walkable(p.x,p.z),"road "+j);}
});
for(const hero of ["knibbs","ric"]){
  test(hero+" 的独立卡池、配置导出、物理索引与 GM 初始珠",()=>{
    const {Grande:h,CoastBalance:b,Rift:r,trial}=campaign(hero);
    b.configure(b.defaults());
    const config=r.tuning.decode(r.tuning.encode(r.tuning.read()));
    assert.equal(Object.keys(config).length,h.ric?6:7);
    assert.deepEqual(Array.from(r.order,i=>r.skills[i].id),Object.keys(config));
    for(const i of r.order){
      const sk=r.skills[i];
      assert.equal(r.index(sk.id),i);
      assert.ok([...sk.cost,...sk.elements].every(e=>h.palette.includes(e)));
    }
    const starts=Object.fromEntries(h.palette.map((k,i)=>[k,i+1]));
    const g=trial(starts);
    assert.deepEqual({...g.counts()},starts);
    assert.deepEqual(Array.from(g.orbSlots(),i=>g.state.orbs[i]),Array.from(h.palette).flatMap((k,i)=>Array(i+1).fill(k)));
    const st=g.stats();
    assert.deepEqual([st.maxHp,st.regen,st.baseAtk,st.moveSpeed,st.enemyDefense,st.breakMult,st.weakMult,st.resistMult],[100,.5,10,6,.5,2,2,.5]);
    assert.deepEqual(Object.values(g.weapons).map(w=>w.range),[h.ric?2.9:4.2]);
    assert.equal(st.orbChance,.6);
  });
  test(hero+" 已学颜色扩展，只有出战卡首槽牵引的颜色获得额外权重",()=>{
    const {Grande:h,Rift:r,trial}=campaign(hero),g=trial({orbChance:100}),s=g.state;
    const site=h.ric?"supplies-0":"harvest-0",m=jump(g,site);m.hp=m.maxHp=1e6;
    g.gm.setFlag("freezeFoes",true);
    function beads(n){
      const list=[];
      for(let j=0;j<n;j++){
        if(s.orbs.length===s.orbCapacity)g.gm.emptyOrbs();
        const serial=s.orbSerial;s.player.shotCd=0;
        advance(g,.4);assert.equal(s.orbSerial,serial+1);list.push(s.orbs.at(-1));
      }
      return list;
    }
    for(let k=1;k<=3;k++){
      s.unlockedSkills[r.order[k-1]]=true;
      const odds=g.orbOdds();
      for(const [j,e] of h.palette.slice(0,k).entries()){
        assert.equal(odds[j].color,e);
        assert.equal(odds[j].chance,(j===0?1.5:1)/(k+.5));
      }
      assert.ok(beads(8).every(e=>g.pool().includes(e)));
      assert.deepEqual(Array.from(g.pool()),Array.from(h.palette.slice(0,k)));
    }
    assert.equal(s.deck.length,1);
    assert.equal(g.cardInfo(s.deck[0]).passive.id,"draw");
    g.applyBalance({orbChance:0});const n=s.orbSerial;advance(g,3);assert.equal(s.orbSerial,n);
  });
  test(hero+" 主线首杀、跨城、冷却保存与分档",()=>{
    const store={},api=campaign(hero,store),{Grande:h,Expedition,Prologue}=api;
    let g=Expedition.create();
    const destination=h.ric?"port":"guild";
    assert.equal(g.zone(),h.home);assert.ok(!g.warpToZone(destination));
    const opening=Prologue.next(g);
    assert.equal(opening.id,h.ric?"bar":"shoal");g.state.story[opening.id]=true;
    for(const id of h.ric?["alley","market","stairs",h.gate]:["west-pack","east-pack",h.gate]){
      jump(g,id);const before=Prologue.next(g);
      if(before)g.state.story[before.id]=true;
      beat(g,id);
      const q=Prologue.next(g);assert.equal(q.id,"end-"+id);g.state.story[q.id]=true;
      assert.ok(g.state.cooldowns[id]-g.state.time>178);
      assert.equal(g.reward(mob(g,id)).qty,0);
      retrieve(g,mob(g,id));
    }
    assert.equal(g.state.deck.length,4);
    assert.deepEqual(Object.keys(g.weapons),[h.primary]);
    returnToForge(g,api);
    assert.ok(g.ownsWeapon(h.primary));
    assert.ok(!g.switchWeapon(h.ric?"spear":"blade"));
    assert.ok(g.warpToZone(destination));
    g.save();g=Expedition.create();
    assert.equal(g.zone(),destination);assert.ok(g.state.story["end-"+h.gate]);
    assert.ok(mob(g,h.gate).dead);
    assert.equal(g.pool().length,3);assert.ok(g.warpToZone(h.home));
    const other=campaign(h.ric?"knibbs":"ric",store).Expedition.create();
    assert.equal(other.state.deck.length,1);assert.equal(other.pool().length,1);
    assert.equal(other.canTravel(h.home),false);
  });
}
test("资源延迟入账、45 秒冷却与当日次数分开，营地 14% 平滑恢复",()=>{
  const {Expedition}=campaign();
  let g=Expedition.create(),p=g.state.player;p.hp=20;advance(g,1);
  assert.ok(Math.abs(p.hp-34)<.01);
  const tree=jump(g,"harvest-0");tree.hp=1;advance(g,.42);
  assert.equal(g.stats().baseAtk,10);assert.equal(g.state.drops.length,1);
  g.save();g=Expedition.create();advance(g,.75);assert.equal(g.stats().baseAtk,11);
  assert.ok(mob(g,"harvest-0").dead);assert.ok(g.state.cooldowns["harvest-0"]>43);
  beat(g,"dock-stag");g.save();g=Expedition.create();
  const m=mob(g,"dock-stag"),s=g.state;
  assert.equal(m.remaining,2);assert.ok(s.cooldowns[m.site.id]>43);
  for(const left of [1,0]){
    s.time=s.cooldowns[m.site.id]-.5;advance(g,.3);assert.ok(m.dead);
    advance(g,.3);assert.ok(!m.dead);beat(g,m.site.id);
    assert.equal(m.remaining,left);
  }
  s.time+=360;advance(g,.05);assert.equal(m.remaining,0);assert.ok(m.dead);
  g.save();g=Expedition.create();assert.equal(mob(g,m.site.id).remaining,0);assert.ok(mob(g,m.site.id).dead);
});
test("雷克的领域、寒渊同调、符咒定身、连射、牵引和范围爆发",()=>{
  const {trial,Rift:r}=campaign("ric"),g=trial(),s=g.state;
  g.gm.unlockCards();g.gm.setFlag("stopBasic",true);g.gm.setFlag("freezeFoes",true);g.gm.setFlag("freeCast",true);
  const m=jump(g,"alley");m.hp=m.maxHp=1e6;
  g.gm.encounter("alley","reset");m.hp=m.maxHp=1e6;
  strike(g,4,m);advance(g,2.3);assert.ok(m.red>0&&m.slow>0);
  const speed=g.stats().attackInterval;strike(g,3,m);
  assert.ok(s.player.barrierTime===6&&g.stats().attackInterval<speed);
  assert.equal(g.switchWeapon("spear"),false);assert.equal(g.state.weapon,"blade");
  advance(g,.2);strike(g,1,m);advance(g,.4);assert.ok(m.rooted>0);
  m.simCrit="normal";
  strike(g,5,m);const hp=m.hp;advance(g,.9);
  assert.equal(hp-m.hp,r.summary(g.stats(),r.skills[5],{target:m.site.element,defense:.5,power:1.3}).total);
  advance(g,2);g.equip(6,0);const z=m.z;
  assert.ok(g.begin(6));g.cast(m.x,m.z-3);advance(g,3);assert.ok(m.z<z-1);
  g.equip(7,0);m.z=s.player.z-7.8;const prev=m.hp;strike(g,7,m);advance(g,.5);assert.ok(m.hp<prev);
});
test("赤符由卡片施放，定身染色后由佩剑普攻削红，无须养第二件武器",()=>{
  const {g,s,targets:[m],cast}=exercise("ric","R03",[[0,-2.4]]);
  assert.equal(g.switchWeapon("spear"),false);
  cast();advance(g,.55);
  assert.ok(m.red>0&&m.rooted>0);assert.equal(m.st,m.maxSt);
  const red=m.red,before=m.st;
  g.gm.setFlag("stopBasic",false);advance(g,.55);
  assert.ok(m.red<red&&m.st<before);assert.equal(s.weapon,"blade");
});
test("同一钟蟹的裸装与推荐配装实战（空袋、默认 60% 产珠、无 GM 免伤）",()=>{
  // Compare the same orb roll with and without dodging the telegraphed slam.
  for(const [rich,dodge] of [[false,false],[true,false],[false,true],[true,true]]){
    const g=campaign("knibbs",{},1).trial(),s=g.state,p=s.player;
    if(rich)for(const [k,n] of Object.entries({salt:41,bud:41,mana:81,focus:52,dew:3}))assert.ok(g.gm.setResource(k,n));
    g.gm.unlockCards();g.gm.emptyOrbs();
    assert.equal(s.weapon,"wand");
    const m=jump(g,"chime",2.3);
    let breaks=0,broken=0,next=0;
    if(rich)for(const i of s.deck)s.cards[g.catalogue.rift.skills[i].id].level=3;
    for(let j=0;j<120*60&&!s.deaths&&!m.dead;j++){
      if(dodge){
        const dx=m.x-p.x,dz=m.z-p.z,d=Math.hypot(dx,dz);
        if(m.warn&&m.windup<.16&&!p.rollCd)g.roll({x:dx,z:dz});
        // Step beyond the claw on its tell, then return to shooting range.
        const retreat=m.action?.pending&&d<4.15||d<3.4;
        const sign=retreat?-1:d>3.85?1:0;
        s.manual={x:sign*dx/d,z:sign*dz/d};
      }
      if(rich&&!p.roll&&p.shotCd>.4&&s.time>next&&!p.swing?.pending)for(const i of [3,0,2]){
        if(i===3&&(m.broken||p.barrierTime||(!m.warn&&p.hp>50)))continue;
        if(i!==3&&m.red>40&&!m.broken)continue;
        if(g.begin(i)){g.cast(m.x,m.z);next=s.time+.52;break;}
      }
      g.step(1/60);
      if(!broken&&m.broken)breaks++;broken=m.broken;
    }
    // Kiting keeps even a starting hero alive. It does not replace investing
    // in a burst, and this is a measurement horizon, not an in-game enrage.
    assert.equal(s.deaths,dodge?0:1);
    assert.equal(m.dead,rich&&dodge);
    if(!rich){assert.equal(breaks,0);assert.ok(m.hp>m.maxHp*.8);continue;}
    assert.equal(breaks,dodge?4:3);
    if(dodge)assert.ok(s.time>=36&&s.time<=75,s.time);
  }
});

test("普通启动直入南港，东湾与西市只解锁技能，跨章不发放第二把武器",()=>{
  const store={"grande-v7-hero":"ric"};
  const api=campaign("",store),k=api.Expedition.create();
  assert.equal(api.Grande.hero,"knibbs");
  assert.equal(k.zone(),"port");assert.equal(k.state.weapon,"wand");
  assert.equal(k.ownsWeapon("blade"),false);
  const intro=api.Prologue.next(k);
  assert.deepEqual(Array.from(intro.lines,row=>row[0]),["hunter","knibbs","knibbs"]);
  const rehearsal=api.trial();beat(rehearsal,"east-pack");rehearsal.save();
  const guild=campaign("ric",store);
  const fresh=guild.Expedition.create();
  assert.equal(fresh.ownsWeapon("spear"),false);
  assert.equal(mob(fresh,"market").site.weapon,undefined);
  retrieve(k,beat(k,"east-pack"));k.save();
  assert.equal(guild.Expedition.create().ownsWeapon("spear"),false);
  returnToForge(k,api);k.save();assert.ok(!k.ownsWeapon("blade"));
  const ric=guild.Expedition.create();
  assert.equal(ric.zone(),"guild");assert.equal(ric.state.weapon,"blade");
  assert.ok(!ric.ownsWeapon("spear"));assert.ok(!ric.switchWeapon("spear"));
  assert.equal(mob(ric,"market").site.weapon,undefined);
  assert.equal(ric.ownsWeapon("wand"),false);
  assert.equal(guild.Rift.skills[5].id,"R04");
  assert.equal(ric.state.deck.length,1);assert.equal(ric.state.defeated["east-pack"],0);
  assert.equal(ric.state.defeated.market,0);
  ric.save();delete store[api.Grande.slotKey("knibbs")];
  assert.ok(guild.Expedition.create().ownsWeapon("blade"));
});
test("角色只暴露一项普攻距离，GM 不载入其他武器的配置",()=>{
  for(const id of ["knibbs","ric"]){
    const {Grande:h,CoastBalance:b,Expedition}=campaign(id),g=Expedition.create();
    const ranges=h.ric?{blade:2.9}:{wand:4.2};
    assert.deepEqual(Object.keys(g.weapons),Object.keys(ranges));
    for(const [k,v] of Object.entries(ranges)){
      assert.equal(g.weapons[k].range,v);
      assert.equal(b.defaults()[k].range,v);
    }
    const old=b.expand({blade:{range:3.7},wand:{range:8.8},spear:{range:5.2}});
    assert.equal(old[h.primary].range,h.ric?3.7:8.8);
    assert.equal(old[h.ric?"spear":"blade"],undefined);
    assert.equal(old[h.ric?"wand":"spear"],undefined);
  }
});
test("拖瞄动作蓄势使用输入时间，命中、普攻恢复和技能伤害仍使用战斗时间",()=>{
  const {trial,Rift}=campaign();
  const g=trial(),s=g.state,p=s.player;
  g.gm.unlockCards();g.gm.setFlag("freeCast",true);g.gm.setFlag("freezeFoes",true);
  const m=jump(g,"west-pack",5);
  assert.ok(g.begin(0));advance(g,.2);assert.ok(g.cast(m.x,m.z));
  assert.ok(Math.abs(p.gesture.poseTime-.2)<1e-7);
  assert.ok(p.gesture.held<p.gesture.poseTime);
  assert.equal(p.shotCd,Rift.skills[0].recovery);
  const hp=m.hp;advance(g,.25);assert.equal(m.hp,hp);
  advance(g,.1);assert.ok(m.hp<hp);
});

test("流程试玩链接隔离进度、里程碑和设置，切换主角与预览页沿用同一试玩档",()=>{
  const store={},ordinary=campaign("knibbs",store),a=campaign("knibbs",store,1,"pace-1");
  assert.equal(ordinary.Grande.slotKey("knibbs"),"astral-grande-v7-knibbs-save");
  assert.notEqual(a.Grande.storage,ordinary.Grande.storage);
  const g=a.Expedition.create();retrieve(g,beat(g,"east-pack"));returnToForge(g,a);g.save();
  const next=campaign("ric",store,1,"pace-1");
  assert.ok(a.Expedition.create().state.defeated["east-pack"]);
  assert.equal(ordinary.Expedition.create().state.defeated["east-pack"],0);
  assert.ok(!next.Expedition.create().ownsWeapon("spear"));
  assert.equal(campaign("ric",store,1,"pace-2").Expedition.create().ownsWeapon("spear"),false);
  assert.equal(ordinary.Expedition.create().ownsWeapon("blade"),false);
  assert.equal(next.Grande.pageLink("index"),"./index.html?hero=ric&run=pace-1");
  assert.equal(a.Grande.pageLink("vfx","ric"),"./vfx.html?hero=ric&run=pace-1");
  assert.equal(campaign("knibbs",store,1,"bad id").Grande.run,"");
});

test("对话逐句切换说话人与神情，往返交谈及逐句表情覆盖可用",()=>{
  const {Prologue:a}=campaign(),{Prologue:b}=campaign("ric");
  const sequence=(api,scene)=>Array.from(scene.lines,(_,i)=>{
    const {id,name,text,expression,atlas,cell}=api.readLine(scene,i);
    const extra=id==="knibbs"?["winded","dare","alert","fond"]:id==="ric"?["weary","scorn","worried","tender"]:[];
    const frame=["neutral","wry","concern","resolve","dry","thoughtful","urgent","relieved",...extra].indexOf(expression);
    assert.ok(text&&name&&frame>=0);
    assert.equal(cell,frame%4);
    assert.equal(atlas,id+["","-story","-beats"][Math.floor(frame/4)]);
    return id+"."+expression;
  });
  const shoot=a.zones.find(q=>q.id==="shoal");
  assert.deepEqual(sequence(a,shoot),["hunter.urgent","knibbs.thoughtful","knibbs.resolve"]);
  const memory=a.encounters.find(q=>q.id==="east-pack");
  assert.deepEqual(sequence(a,{id:"end-east-pack",lines:memory.after}),["knibbs.thoughtful","knibbs.fond"]);
  assert.deepEqual(sequence(b,b.zones.find(q=>q.id==="bar")),["informant.urgent","ric.dry","informant.concern","ric.thoughtful"]);
  const npc=a.npcs.find(n=>n.id==="herald");
  assert.deepEqual(sequence(a,{...npc,lines:npc.reply}),["herald.relieved","herald.thoughtful"]);
  assert.deepEqual(sequence(a,{id:"bar",lines:[["hunter","嗯。","resolve"]]}),["hunter.resolve"]);
  assert.deepEqual(sequence(b,{id:"end-rift",lines:b.encounters.find(q=>q.id==="rift").after}),["knibbs.relieved","ric.thoughtful","knibbs.wry","ric.dry"]);
  const finalFace=(api,id)=>api.readLine(api.zones.find(q=>q.id===id),1).expression;
  assert.equal(finalFace(b,"curtain"),"wry");
  assert.equal(finalFace(b,"north-road"),"weary");
  assert.equal(finalFace(a,"steps"),"dry");
  assert.equal(sequence(b,{id:"end-alley",lines:b.encounters.find(q=>q.id==="alley").after})[0],"ric.scorn");
  for(const api of [a,b]){
    for(const scene of [...api.zones,...api.npcs])sequence(api,scene);
    for(const e of api.encounters){
      if(e.before)sequence(api,{id:"pre-"+e.id,lines:e.before});
      sequence(api,{id:"end-"+e.id,lines:e.after});
    }
  }
});

test("短任务保留目的地，战斗中不循环展示操作说明",()=>{
  for(const hero of ["knibbs","ric"]){
    const api=campaign(hero),g=api.Expedition.create();
    const target=()=>api.Prologue.task(g);
    const [npc,id]=hero==="knibbs"?["hunter","west-pack"]:["informant","alley"];
    assert.equal(target()[2],npc);
    g.state.story[npc]=true;
    if(hero==="knibbs"){
      assert.equal(target()[2],id);
      assert.equal(g.advise(target()).lead,"harvest-0");
      g.state.story.firstBurst=true;
    }
    assert.equal(target()[2],id);
    assert.doesNotMatch(target()[1],/红段|自动普攻|右下|BREAK|两颗/);
  }
});

test("左轮在出手帧命中，雷克无领域时不再有远程咒符普攻",()=>{
  const g=campaign("knibbs").trial(),s=g.state;
  g.gm.unlockCards();assert.ok(g.gm.tryBasic("west-pack","wand"));
  const m=jump(g,"west-pack",4.18),hp=m.hp;
  for(let i=0;i<60&&!s.player.pulse;i++)g.step(1/60);
  assert.equal(s.bolts.length,0);
  const e=s.player.pulse;
  assert.equal(e.path,"hitscan");assert.equal(e.duration,0);
  assert.equal(e.at,e.impactAt);assert.equal(e.at,m.reaction.at);assert.ok(m.hp<hp);
  const r=campaign("ric").trial();
  assert.equal(r.gm.tryBasic("alley","spear"),false);
  r.gm.setFlag("freezeFoes",true);
  const other=jump(r,"alley",4.5),before=other.hp;
  advance(r,1.4);assert.equal(other.hp,before);assert.equal(r.state.bolts.length,0);
});
test("五位说话人的常用与剧情表情均为 2×2 透明图集，技能图标单独打包",()=>{
  const read=name=>readFileSync(join(__dirname,"..","coast","assets",name+".webp"));
  for(const id of ["knibbs","ric","hunter","informant","herald"]){
    for(const extra of id==="knibbs"||id==="ric"?["","-story","-beats"]:["","-story"]){
      const webp=read("dialogue/"+id+extra);
      assert.equal(webp.toString("ascii",8,16),"WEBPVP8X",id+extra);
      assert.ok(webp[20]&16,"alpha "+id+extra);
      assert.equal(webp.readUIntLE(24,3)+1,1024);
      assert.equal(webp.readUIntLE(27,3)+1,1024);
    }
  }
  assert.equal(read("grande-abilities").toString("ascii",8,12),"WEBP");
});

// Use live campaign cards and the same fixed-step collision loop as the field.
function exercise(hero,card,offsets){
  const api=campaign(hero),g=api.trial(),s=g.state,p=s.player;
  g.gm.unlockCards();
  for(const f of ["stopBasic","stopRegen","freezeFoes","freeCast"])g.gm.setFlag(f,true);
  const i=api.Rift.index(card),sk=api.Rift.skills[i];
  assert.ok(g.equip(i,0));
  const first=jump(g,hero==="ric"?"alley":"west-pack");
  const targets=[first,...s.mobs.filter(m=>m!==first&&!m.site.isBoss&&!m.site.resource&&!m.dead)].slice(0,offsets.length);
  for(const m of s.mobs){
    m.dead=true;s.cooldowns[m.site.id]=Infinity;
  }
  for(const [j,m] of targets.entries()){
    const [x,z]=offsets[j];
    Object.assign(m,{x:p.x+x,z:p.z+z,dead:false,hp:1e6,maxHp:1e6,st:1e4,maxSt:1e4,simCrit:"normal"});
    m.site={...m.site,element:"none",x:m.x,z:m.z};
  }
  const cast=()=>strike(g,i,{x:p.x,z:p.z-10});
  return {...api,g,s,p,sk,targets,cast};
}

test("直感左轮按射线最多命中三名，普攻白字，BREAK 伤害在暴击时也带金边",()=>{
  const {g,s,targets}=exercise("knibbs","N01",[[0,-1],[0,-2],[0,-3],[0,-4],[1,-2]]);
  assert.match(g.gearInfo("wand").description,/最多命中 3 名/);
  Object.assign(targets[0],{simCrit:"super",broken:4,st:0});
  g.gm.setFlag("stopBasic",false);advance(g,.25);
  assert.deepEqual(targets.map(m=>m.hp<1e6),[true,true,true,false,false]);
  const hits=s.effects.filter(e=>e.kind==="number"&&e.weight);
  assert.equal(hits.length,3);
  assert.ok(hits.every(e=>e.color==="#ffffff"));
  assert.equal(hits.filter(e=>e.broken).length,1);
  assert.match(hits[0].text,/超暴击/);
});
test("深渊领域仅在展开时命中一次，后来进圈的敌人只受减速，六秒后收枪",()=>{
  const {g,s,p,targets:[near,late]}=exercise("ric","R01",[[0,-2],[11,-2]]);
  const i=s.deck[0],sk=g.activeSkill(i);
  const base=g.cardInfo(i);
  assert.deepEqual([base.totalDamage,base.totalBreakPower,base.hits],[55,65,1]);
  assert.ok(g.begin(i)&&g.cast(near.x,near.z));
  advance(g,.2);
  const hp=near.hp;
  assert.equal(1e6-hp,g.preview(sk,{defense:g.stats().enemyDefense}).damage);
  assert.equal(near.red,65);
  late.x=p.x+2;
  advance(g,5.5);
  assert.ok(p.domain&&near.slow>0&&late.slow>0);
  assert.deepEqual([near.hp,near.red,late.hp,late.red],[hp,65,1e6,0]);
  advance(g,.4);
  assert.equal(p.domain,null);assert.equal(s.fields.length,0);
  assert.equal(near.hp,hp);assert.equal(near.slow,0);
});

test("雷克同系领域实战染红减半，正向领域佩剑随光属性附魔切换元素和飘字",()=>{
  const {g,s,p,cast,Rift,sk,targets:[m]}=exercise("ric","R01",[[0,-2]]);
  m.site.element="dark";
  const neutral=g.preview(sk);
  const resistant=g.preview(sk,{target:"dark"});
  assert.equal(resistant.poise,neutral.poise/2);
  assert.equal(resistant.raw,neutral.raw/2);
  const preview=g.upgradePreview(Rift.index("R01"));
  assert.deepEqual([preview.hits,preview.current.attack,preview.next.attack],[1,55,60.5]);
  cast();advance(g,.15);
  assert.equal(m.red,resistant.poise);
  assert.match(s.effects.find(e=>e.kind==="number"&&e.weight).text,/抵抗/);
  m.site.element="dark";
  m.z=p.z-1;
  assert.ok(g.equip(3,0));assert.ok(g.begin(3)&&g.cast(p.x,p.z));
  g.gm.setFlag("stopBasic",false);advance(g,.6);
  const holy=s.effects.find(e=>e.kind==="number"&&e.skill===-1);
  assert.equal(holy.color,Rift.colors.light);assert.match(holy.text,/克制/);
  advance(g,6);assert.equal(g.stats().weapon.elements,undefined);
});
test("直感戒备和领域投影·正均在圈内震退染色，障壁刷新、扣血、到期，普攻各自加速",()=>{
  for(const [hero,id] of [["knibbs","N03"],["ric","R02"]]){
    const rad=hero==="ric"?4.5:4.2;
    const {g,s,p,sk,targets:[near,far],cast,Rift:r}=exercise(hero,id,[[0,-2],[0,-(rad+.01)]]);
    const expected=r.summary(g.stats(),sk,{defense:.5}),speed=g.stats().attackInterval;
    assert.equal(sk.radius,rad);assert.equal(sk.duration,6);
    const before=near.z;
    cast();
    assert.equal(p.barrierTime,6);assert.equal("shield" in p,false);
    assert.equal(near.hp,1e6);
    advance(g,.15);
    assert.ok(near.z<before);assert.ok(1e6-near.hp>0);
    assert.equal(1e6-near.hp,expected.total);assert.ok(Math.abs(near.red-expected.poise)<1e-6);
    assert.equal(far.hp,1e6);
    assert.ok(g.stats().attackInterval<speed);
    if(hero==="ric"){
      assert.equal(g.switchWeapon("spear"),false);assert.equal(g.state.weapon,"blade");
      g.switchWeapon("blade");
    }
    function receive(){
      const hp=p.hp;
      p.inv=0;
      g.gm.setFlag("freezeFoes",false);
      s.shots.push({x:p.x,z:p.z,dx:0,dz:0,life:1,power:30});
      advance(g,1/60);g.gm.setFlag("freezeFoes",true);
      return hp-p.hp;
    }
    assert.equal(receive(),20);
    advance(g,2);cast();assert.equal(p.barrierTime,6);assert.equal(receive(),20);
    advance(g,5.93);assert.ok(p.barrierTime>0&&p.barrierTime<.1);
    advance(g,.1);assert.equal(p.barrierTime,0);assert.equal(g.stats().attackInterval,speed);
    assert.equal(receive(),30);
  }
});

test("三道赤符各自贯穿整线，定身从最后一发重新计时，牵引和冲锋不能移走目标",()=>{
  const {g,p,cast,targets:[a,b,c],sk,Rift}=exercise("ric","R03",[[0,-3],[.99,-11.9],[1.01,-3]]);
  const total=Rift.summary(g.stats(),sk,{defense:.5});
  assert.equal(total.n,3);assert.equal(sk.slow,1.6);
  const z=a.z;
  a.dash={ux:0,uz:-1,left:1};
  cast();advance(g,.15);assert.equal(a.hp,1e6);
  advance(g,.05);assert.equal(1e6-a.hp,total.hit.damage);
  assert.equal(a.dash,null);assert.equal(b.hp,1e6);
  advance(g,.35);
  for(const m of [a,b]){
    assert.equal(1e6-m.hp,total.total);
    assert.ok(Math.abs(m.red-total.poise)<1e-6);
  }
  assert.equal(c.hp,1e6);assert.ok(a.rooted>1.3&&a.rooted<1.42);
  g.equip(6,0);strike(g,6,{x:p.x,z:p.z-5});
  advance(g,1.2);assert.equal(a.z,z);
  advance(g,.45);assert.equal(a.rooted,0);assert.ok(a.z<z);
});

test("单发确认无视部分防御并对击溃或弱者标记目标加算处决倍率，13 m × 1.6 m 直线不引发旧灼烧",()=>{
  const {g,s,sk,Rift,targets:[a,b,c,d],cast}=exercise("knibbs","N06",[[0,-3],[.79,-12.95],[.81,-3],[0,-13.1]]);
  b.broken=4;
  const plain=Rift.resolveDamage(g.stats(),sk,{defense:.5}),burst=Rift.resolveDamage(g.stats(),sk,{broken:true});
  assert.match(sk.description,/无视部分防御.*弱者标记/);
  assert.equal(sk.brokenBonus,100);
  assert.equal(sk.stars,2);
  assert.equal(plain.defenseFactor,.75);
  assert.equal(plain.breakFactor,1);assert.equal(plain.punishFactor,1);
  assert.equal(burst.breakFactor,3);assert.equal(burst.punishFactor,1);
  assert.equal(burst.raw,plain.panel*3);
  const marked=Rift.resolveDamage(g.stats(),sk,{defense:.5,weakMarked:true});
  assert.equal(marked.breakFactor,2);
  assert.equal(marked.markFactor,1.2);
  assert.equal(Rift.resolveDamage(g.stats(),{...sk,brokenBonus:50},{broken:true}).breakFactor,2.5);
  assert.equal(Rift.resolveDamage({...g.stats(),breakMult:2.4},sk,{broken:true}).breakFactor,3.4);
  assert.ok(sk.breakPower<Rift.skills[2].breakPower);
  cast();advance(g,.19);
  assert.equal(1e6-a.hp,plain.damage);assert.equal(b.hp,1e6);
  advance(g,.14);assert.equal(1e6-b.hp,burst.damage);
  assert.equal(c.hp,1e6);assert.equal(d.hp,1e6);
  assert.equal(s.fields.length,0);assert.equal(s.projectiles.length,0);
  assert.ok(!s.effects.some(e=>e.kind==="burn"||e.kind==="meteor"));
});

test("扇射逐发计伤并等到最后一发，诡弹的暴击率仅加在本招且服从上限",()=>{
  for(const [hero,id,n] of [["knibbs","N04",5],["ric","R04",4]]){
    const {g,sk,p,Rift:r,targets:[a,b,c],cast}=exercise(hero,id,[[0,-3],[3,-3],[3.01,-3]]);
    const st=g.stats(),last=sk.delay+sk.interval*(n-1);
    const baseCrit=hero==="knibbs"?.04:0;
    assert.ok(Math.abs(r.critChance(st,sk)-(id==="R04"?.4:baseCrit))<1e-8);
    assert.ok(Math.abs(r.critChance(st,st.weapon)-baseCrit)<1e-8);
    if(id==="R04")assert.equal(r.critChance({...st,critRate:.85},sk),st.critCap);
    cast();assert.ok(p.shotCd>last);
    const one=r.resolveDamage(st,sk,{defense:.5,power:id==="R04"?1.3:1}).damage;
    advance(g,last-.03);assert.equal(1e6-a.hp,one*(n-1));
    advance(g,.1);
    for(const t of [a,b])assert.equal(1e6-t.hp,n*one);
    assert.equal(c.hp,1e6);
  }
});

test("终结技按角色分流，源证弹两段凝滞内爆与 0.35 秒后自身 8 m 深渊崩碎",()=>{
  const n=exercise("knibbs","N07",[[0,-10]]);
  n.cast();
  const anchorDmg=n.Rift.resolveDamage(n.g.stats(),n.sk,{defense:.5,power:.25}).damage;
  const implosionDmg=n.Rift.resolveDamage(n.g.stats(),n.sk,{defense:.5,power:1.75,weakMarked:true}).damage;
  advance(n.g,.24);
  assert.equal(1e6-n.targets[0].hp,anchorDmg);
  assert.ok(n.targets[0].rooted>1&&n.targets[0].weakMarkUntil>n.s.time);
  advance(n.g,.42);
  assert.equal(1e6-n.targets[0].hp,anchorDmg+implosionDmg);
  assert.equal(n.s.fields.length,0);
  const r=exercise("ric","R06",[[0,7.99],[0,-8.01],[0,-2]]);
  const [a,b,c]=r.targets;
  r.cast();advance(r.g,20/60);assert.equal(c.hp,1e6);
  advance(r.g,1/60);assert.ok(a.hp<1e6);assert.equal(a.hp,c.hp);assert.equal(b.hp,1e6);
  assert.equal(r.s.fields.length,0);
});

test("v0.7 配置只迁移已改参数，旧单发改为全中，多余白盾参数不再保存",()=>{
  for(const [hero,guard,salvo] of [["knibbs","N03","N04"],["ric","R02","R03"]]){
    const {Rift,Grande:h,GrandeData,CoastBalance:b}=campaign(hero);
    const cfg=Rift.tuning,old=cfg.defaults();
    old[guard]={cost:old[guard].cost,ignoreDefense:false,baseDamage:0,breakPower:0,
      heat:8,recovery:.28,radius:4,duration:h.ric?6:8,shieldRatio:.45,push:2.1};
    const shots=old[salvo].hits;
    delete old[salvo].hits;delete old[salvo].interval;delete old[salvo].delay;
    old[salvo].baseDamage=90;old[salvo].breakPower=h.ric?60:58;
    if(!h.ric)Object.assign(old.N06,{range:11,type:"blunt",breakPower:78,baseDamage:180,delay:.45,burnPower:.09});
    const imported=JSON.stringify({version:1,skills:old}),next=cfg.decode(imported);
    assert.equal(next[guard].duration,6);assert.equal(next[guard].baseDamage,h.ric?40:35);
    assert.equal(next[guard].radius,h.ric?4.5:4.2);assert.equal(next[guard].push,2.1);
    assert.equal(next[salvo].baseDamage,90/shots);
    assert.equal(next[salvo].breakPower,cfg.defaults()[salvo].breakPower);
    if(!h.ric){
      assert.equal(next.N06.range,13);assert.equal(next.N06.breakPower,5);
      assert.equal(next.N06.baseDamage,180);assert.equal(next.N06.type,"pierce");
    }
    const out=cfg.encode(next);assert.doesNotMatch(out,/shield|burnPower/);
    assert.deepEqual(cfg.decode(out),next);
    const custom={formula:{wardRate:.12,armorMult:.8},hero:{moveSpeed:5.9}};
    const balance=b.expand(custom);
    assert.equal(balance.formula.armorMult,.8);assert.equal(balance.formula.barrierReduction,33);
    assert.equal(balance.hero.moveSpeed,5.9);assert.equal("wardRate" in balance.formula,false);
    const reloaded=campaign(hero,{[h.storage+"tables-hash"]:GrandeData.hash,[h.storage+"spells"]:imported,[h.storage+"balance"]:JSON.stringify(custom)});
    assert.equal(reloaded.Rift.tuning.read()[salvo].baseDamage,90/shots);
    assert.equal(reloaded.CoastBalance.live.hero.moveSpeed,5.9);
    delete old[salvo];assert.throws(()=>cfg.decode(JSON.stringify({version:1,skills:old})));
  }
});

test("雷克观光与配装试玩只借技能，不串档或代打任务",()=>{
  const store={};
  for(const [kit,count] of [["dual",1],["full",6],["",1]]){
    const {Expedition,Grande:h}=campaign("ric",store,1,"city",kit);
    const g=Expedition.create(),s=g.state;
    assert.equal(g.zone(),"guild");
    assert.equal(g.ownsWeapon("spear"),false);
    assert.equal(s.unlockedSkills.filter(Boolean).length,count);
    assert.equal(s.deck.length,Math.min(count,4));assert.equal(s.weapon,"blade");
    assert.equal(s.stage,1);assert.ok(!Object.values(s.defeated).some(Boolean));
    assert.ok(!g.gm);assert.equal(h.pageLink("vfx").includes("kit="),!!kit);
    if(kit)assert.ok(!g.switchWeapon("spear"));
    g.save();
  }
  assert.equal(Object.keys(store).filter(k=>k.endsWith("-save")).length,3);
  assert.equal(Object.keys(store).filter(k=>k.endsWith("-tables-hash")).length,3);
});

test("清掉最后一个追兵立即解战，另有仇恨或刚刚脱离的战斗不提前结算",()=>{
  const g=campaign().trial(),s=g.state;
  g.gm.setFlag("freezeFoes",true);
  for(const id of ["dock-stag","west-pack"])mob(g,id).aggressive=true;
  s.dangerUntil=s.time+6;
  assert.ok(g.gm.encounter("dock-stag","defeat"));
  assert.ok(g.inCombat());assert.equal(s.dangerUntil,s.time+6);
  assert.ok(g.gm.encounter("west-pack","defeat"));
  assert.equal(g.inCombat(),false);
  s.dangerUntil=s.time+6;
  assert.ok(g.gm.encounter("harvest-0","defeat"));
  assert.ok(g.inCombat());
  advance(g,5);assert.ok(g.inCombat());
  advance(g,1.1);assert.equal(g.inCombat(),false);
});

test("满槽普攻和击溃涌珠均不挤珠，花掉后再次独立产珠",()=>{
  const g=campaign().trial({orbChance:100}),s=g.state;
  g.gm.setFlag("freezeFoes",true);g.gm.unlockCards();g.gm.emptyOrbs();
  const m=jump(g,"west-pack");m.hp=m.maxHp=1e6;
  advance(g,.35);assert.equal(s.orbs.length,1);
  assert.equal(s.drawBag,undefined);
  g.gm.fillOrbs();const before=[...s.orbs],n=s.orbSerial;
  m.st=m.red=1;m.heat=6;advance(g,1.25);assert.ok(m.broken>0);
  assert.deepEqual([...s.orbs],before);
  assert.equal(s.orbSerial,n);assert.equal(g.gm.addOrb("prism"),false);
  strike(g,0,m);assert.ok(s.orbs.length<10);
  const after=s.orbs.length;
  advance(g,1);
  assert.ok(g.pool().includes(s.orbs.at(-1)));assert.ok(s.orbs.length>after);
});

test("失去仇恨后立即重置韧性，生命恢复精确到最后一次交手，逐秒回 10% 并封顶",()=>{
  const {g,s,p,targets:[m]}=exercise("knibbs","N01",[[0,-3]]);
  m.hp=600;m.maxHp=1000;
  strike(g,0,m);advance(g,.4);
  const hp=m.hp,hit=m.lastExchange;
  assert.ok(hp<600&&Number.isFinite(hit));
  g.gm.setFlag("freezeFoes",false);
  m.cd=90;m.heavyCd=90;
  advance(g,2);
  s.shots.push({source:m,from:m.site.id,x:p.x,z:p.z,dx:0,dz:0,life:1,power:5});
  advance(g,1/60);assert.ok(m.lastExchange>hit+2);
  assert.equal(p.hp,95);
  Object.assign(m,{st:14,red:7,heat:8});
  p.z=m.z+21.1;
  g.step(1/60);
  assert.deepEqual([m.st,m.heat,m.red,m.broken],[m.maxSt,0,0,0]);
  advance(g,6-1/60);assert.equal(m.hp,hp);assert.equal(m.aggressive,false);
  advance(g,1);assert.equal(m.hp,hp+100);
  advance(g,1);assert.equal(m.hp,hp+200);
  advance(g,6);assert.equal(m.hp,m.maxHp);
  assert.equal(s.defeated[m.site.id],0);
});

test("持有仇恨不回血，超过任一距离边界撤回，重新受击重计六秒",()=>{
  for(const edge of ["player","spawn"]){
    const {g,p,targets:[m]}=exercise("knibbs","N01",[[0,-3]]);
    g.gm.setFlag("freezeFoes",false);
    Object.assign(m,{hp:200,maxHp:1000,cd:90,heavyCd:90,lastExchange:0,aggressive:true});
    advance(g,7);assert.ok(m.aggressive);assert.equal(m.hp,200);
    const home=m.site.z;
    m.z=home+5;p.z=edge==="spawn"?home+24.1:m.z-21.1;
    advance(g,.1);
    assert.equal(m.aggressive,false);assert.ok(m.z<home+5&&m.z>home);
    assert.equal(m.hp,210);assert.ok(!m.warn&&!m.action&&!m.dash);
    advance(g,1.5);assert.ok(Math.abs(m.z-home)<.01);
    p.z=home+3;
    strike(g,0,m);advance(g,.4);assert.ok(m.aggressive);
    const hp=m.hp;
    p.z=home+32;advance(g,5.8);assert.equal(m.hp,hp);
    advance(g,.3);assert.ok(m.hp>hp&&m.hp<hp+25);
  }
});

test("单卡期防废珠污染，满槽有卡可放严格不顶珠，全卡缺色死锁时精准替换多余废珠解锁",()=>{
  // 1. Single unlocked card only produces its own recipe color
  const solo=campaign("knibbs").trial({orbChance:100}),ss=solo.state;
  solo.gm.setFlag("freezeFoes",true);
  const tree=jump(solo,"harvest-0");tree.hp=tree.maxHp=1e6;
  for(let j=0;j<15;j++){
    if(ss.orbs.length>=9)solo.gm.emptyOrbs();
    ss.player.shotCd=0;advance(solo,.4);
  }
  assert.deepEqual([...solo.pool()],["fire"]);
  assert.ok(ss.orbs.length>0&&ss.orbs.every(c=>c==="fire"));

  // 2. Full slot (10/10) with at least 1 castable card NEVER replaces orbs;
  //    Full slot with 100% deadlocked deck replaces a non-essential waste orb until unlocked
  const g=campaign("knibbs").trial({orbChance:100}),s=g.state;
  g.gm.setFlag("freezeFoes",true);
  g.gm.unlockCards();
  s.deck=[0,5]; // N01 (fire*3), N04 (fire*2+wind)
  const dummy=jump(g,"west-pack");dummy.hp=dummy.maxHp=1e6;

  // Case A: 10/10 orbs, N04 is castable (2 fire + 8 earth), N01 is not -> NOT deadlocked, no replacement!
  s.orbs=["fire","fire",...Array(8).fill("earth")];
  assert.equal(g.canCast(0),false);
  assert.equal(g.canCast(5),false); // wait: N04 needs wind! Let's put 1 wind + 7 earth so N04 IS castable
  s.orbs=["fire","fire","wind",...Array(7).fill("earth")];
  assert.equal(g.canCast(5),true);
  const snapshot=[...s.orbs],serialBefore=s.orbSerial;
  for(let j=0;j<6;j++){s.player.shotCd=0;advance(g,.4);}
  assert.deepEqual([...s.orbs],snapshot);
  assert.equal(s.orbSerial,serialBefore);

  // Case B: 10/10 orbs, 100% deadlocked (1 fire + 5 wind + 4 earth -> N01 lacks 2 fire, N04 lacks 1 fire)
  s.orbs=["fire",...Array(5).fill("wind"),...Array(4).fill("earth")];
  assert.equal(g.canCast(0),false);
  assert.equal(g.canCast(5),false);
  for(let j=0;j<15&&!g.canCast(5);j++){s.player.shotCd=0;advance(g,.4);}
  assert.equal(s.orbs.length,10);
  assert.equal(g.canCast(5),true,"deadlock valve should supply fire and unlock N04");
  assert.equal(s.orbs.filter(c=>c==="earth").length,3,"unequipped earth waste orb evicted first");

  // Once N04 is castable again, full-slot lock resumes immediately!
  const afterUnlock=[...s.orbs],serialUnlocked=s.orbSerial;
  for(let j=0;j<6;j++){s.player.shotCd=0;advance(g,.4);}
  assert.deepEqual([...s.orbs],afterUnlock);
  assert.equal(s.orbSerial,serialUnlocked);

  // Case C: All colors belong to equipped cards, but counts deadlock: N05(2wind+2earth) & N06(3fire+1earth)
  s.deck=[4,6];
  s.orbs=["fire","fire","wind",...Array(7).fill("earth")];
  assert.equal(g.canCast(4),false);
  assert.equal(g.canCast(6),false);
  for(let j=0;j<15&&!g.canCast(4)&&!g.canCast(6);j++){s.player.shotCd=0;advance(g,.4);}
  assert.equal(s.orbs.length,10);
  assert.ok(g.canCast(4)||g.canCast(6),"excess earth replaced to break multi-color deadlock");
});
