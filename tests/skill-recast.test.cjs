"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");

function advance(g,sec){
  const steps=Math.max(1,Math.round(sec*60));
  for(let i=0;i<steps;i++)g.step(1/60);
}
const close=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);

function setupArena(hero="knibbs"){
  const w=boot({hero,kit:"full",run:"recast"});
  const g=w.Expedition.create({trialProfile:{...w.CoastTuning.defaults(),orbChance:0}});
  const s=g.state,p=s.player,Rift=w.Rift;
  g.gm.unlockCards();
  for(const f of ["stopBasic","stopRegen","freezeFoes"])g.gm.setFlag(f,true);
  const candidates=s.mobs.filter(m=>!m.site.resource&&!m.site.isBoss&&m.site.home===g.zone());
  for(const m of s.mobs){m.dead=true;s.cooldowns[m.site.id]=Infinity;}
  function spawn(count,offsets){
    const list=candidates.slice(0,count);
    list.forEach((m,idx)=>{
      const [dx,dz]=offsets[idx];
      Object.assign(m,{
        dead:false,x:p.x+dx,z:p.z+dz,hp:50000,maxHp:50000,
        st:200,maxSt:200,red:0,heat:0,broken:0,
        weakMarkUntil:0,soulBindUntil:0,mindLinkUntil:0,puppetUntil:0,puppetNextHit:0,
        simCrit:"normal"
      });
      m.site={...m.site,element:"none",isBoss:false,resource:false,x:m.x,z:m.z};
    });
    return list;
  }
  function castCode(code,tx=p.x,tz=p.z-4){
    const i=Rift.index(code);
    if(!s.deck.includes(i))assert.ok(g.equip(i,0));
    s.orbs.splice(0,s.orbs.length,...Rift.skills[i].cost);
    assert.ok(g.begin(i)&&g.cast(tx,tz),"cast "+code);
    return g.activeSkill(i);
  }
  return {w,g,s,p,Rift,spawn,castCode};
}

test("尼布斯拉姆 ·【弱者标记】易伤削韧加成、破虚弹驱散挂标、直感戒备翻滚/受击反击与源证弹凝滞内爆",()=>{
  const {g,s,p,Rift,spawn,castCode}=setupArena("knibbs");
  assert.deepEqual([...Rift.palette],["fire","wind","earth"]);
  const [m,m2]=spawn(2,[[0,-3.5],[1.4,-3.8]]);

  // 1) N02 破虚弹：清除增益并施加 8 秒【弱者标记】，后续伤害与削韧 +20%，N06 触发全额处决加成
  m.shield=120;m.enraged=1;
  const plainN06=Rift.resolveDamage(g.stats(),g.activeSkill(Rift.index("N06")),{defense:.5});
  castCode("N02",m.x,m.z);
  advance(g,.28);
  assert.equal(m.shield,0,"破虚弹清除敌方护体增益");
  assert.equal(m.enraged,0);
  assert.ok(m.weakMarkUntil>s.time+7.5,"施加 8 秒弱者标记");

  // 验证【弱者标记】使普通伤害与染色均 +20%
  const unmarkedN01=Rift.resolveDamage(g.stats(),g.activeSkill(Rift.index("N01")),{defense:.5,weakMarked:false});
  const markedN01=Rift.resolveDamage(g.stats(),g.activeSkill(Rift.index("N01")),{defense:.5,weakMarked:true});
  close(markedN01.raw,unmarkedN01.raw*1.2);
  close(markedN01.poise,unmarkedN01.poise*1.2);

  // 验证未破韧下 N06 单发确认命中【弱者标记】目标触发 +100% 处决追伤 × 1.2 弱者易伤
  const hpBeforeN06=m.hp;
  castCode("N06",m.x,m.z);
  advance(g,.25);
  const expectedExec=Rift.resolveDamage(g.stats(),g.activeSkill(Rift.index("N06")),{defense:.5,weakMarked:true}).damage;
  assert.equal(hpBeforeN06-m.hp,expectedExec);
  assert.ok(expectedExec>plainN06.damage*2.2,"弱者标记触发单发确认全额处决追伤");

  // 2) N03 直感戒备：普攻攻速 +20%，翻滚与受击均触发 120% 瞬发反击并挂【弱者标记】（内置冷却 1.2s）
  m2.weakMarkUntil=0;
  const baseInterval=g.stats().attackInterval;
  castCode("N03",p.x,p.z);
  advance(g,.2);
  close(g.stats().attackInterval,baseInterval/1.2);

  // 翻滚触发自动反击最近敌人（m 为最近目标或将 m2 移近）
  m2.x=p.x;m2.z=p.z-2;m.z=p.z-6;
  const m2HpBefore=m2.hp;
  assert.ok(g.roll({x:1,z:0}));
  const counterDmg=Rift.resolveDamage(g.stats(),g.stats().weapon,{defense:.5,power:1.2}).damage;
  assert.equal(m2HpBefore-m2.hp,counterDmg,"翻滚瞬发 120% 普攻反击");
  assert.ok(m2.weakMarkUntil>s.time+7.5,"直感反击自动挂上弱者标记");
  assert.ok(p.intuitionCd>1.1,"进入 1.2s 反击冷却");

  // 冷却内受击不重复反击，冷却结束后受击再次自动反击
  function takeShot(power,from){
    p.inv=0;
    g.gm.setFlag("freezeFoes",false);
    s.shots.push({x:p.x,z:p.z,dx:0,dz:0,life:1,power,source:from});
    advance(g,1/60);
    g.gm.setFlag("freezeFoes",true);
  }
  advance(g,.4);
  const hpDuringCd=m2.hp;
  takeShot(15,m2);
  assert.equal(m2.hp,hpDuringCd,"1.2s 冷却内不重复触发反击");

  advance(g,.9);
  const hpAfterCd=m2.hp;
  const markedCounterDmg=Rift.resolveDamage(g.stats(),g.stats().weapon,{defense:.5,power:1.2,weakMarked:true}).damage;
  takeShot(15,m2);
  assert.equal(hpAfterCd-m2.hp,markedCounterDmg,"冷却完毕受击自动鸣枪反击");

  // 3) N07 源证弹：Lv1 合计 320 伤 / 90 击溃，首段 1.2s 扰乱凝滞打断动作并挂标，次段奇点坍缩核心内爆
  const n07Info=g.cardInfo(Rift.index("N07"));
  assert.equal(n07Info.totalDamage,320);
  assert.equal(n07Info.totalBreakPower,90);
  m.x=p.x;m.z=p.z-5;m.weakMarkUntil=0;m.rooted=0;
  m.action={name:"Heavy_Sweep",at:s.time,duration:1.5,pending:true};
  m.warn={x:p.x,z:p.z,duration:1.5,radius:2.5};m.windup=1.5;
  const hpBeforeN07=m.hp;
  const skN07=castCode("N07",m.x,m.z);
  advance(g,.25); // 第 1 段锚定命中（delay 0.22s）
  assert.equal(m.action,null,"源证弹扰乱凝滞当场中断敌人读条动作");
  assert.equal(m.warn,null);
  assert.ok(m.rooted>1.1,"施加 1.2s 扰乱定身");
  assert.ok(m.weakMarkUntil>s.time+7.5,"首段挂上弱者标记");
  const hit1=Rift.resolveDamage(g.stats(),skN07,{defense:.5,power:.25,weakMarked:false}).damage;
  assert.equal(hpBeforeN07-m.hp,hit1);
  advance(g,.42); // 第 2 段奇点核心内爆（0.22 + 0.38 = 0.60s）
  const hit2=Rift.resolveDamage(g.stats(),skN07,{defense:.5,power:1.75,weakMarked:true}).damage;
  assert.equal(hpBeforeN07-m.hp,hit1+hit2,"奇点坍缩内爆完整吃满弱者标记加成");
});

test("雷克老板 · 光暗火调色盘、正负翻转【混沌】攻防双效、赤符负域联动、魂缚剑轮与深渊崩碎收束返虹珠",()=>{
  const {g,s,p,Rift,spawn,castCode}=setupArena("ric");
  assert.deepEqual([...Rift.palette],["dark","light","fire"]);
  const [m]=spawn(1,[[0,-3]]);

  // 1) R01 负领域 -> R02 正领域：触发 6 秒【混沌】（下一次攻击 +45% 伤 & 额外抵消一次受击 40%）
  castCode("R01",m.x,m.z);
  advance(g,.15);
  assert.equal(p.chaosTime,0,"首次单开领域不触发翻转混沌");
  castCode("R02",p.x,p.z);
  assert.equal(p.chaosTime,6,"负切正翻转触发 6 秒混沌");
  assert.equal(p.chaosAtkReady,true);
  assert.equal(p.chaosGuardReady,true);
  assert.deepEqual([...g.stats().weapon.elements],["light"],"正向领域赋予光属性佩剑附魔");

  // 验证【混沌】受击额外减免 40%（消耗一次）
  function takeRicShot(power,from){
    p.inv=0;
    g.gm.setFlag("freezeFoes",false);
    s.shots.push({x:p.x,z:p.z,dx:0,dz:0,life:1,power,source:from});
    advance(g,1/60);
    g.gm.setFlag("freezeFoes",true);
  }
  p.hp=g.stats().maxHp;
  const barrierHit=Rift.incoming(50,1,g.catalogue.balance.live,true,g.stats().armorMult).damage;
  const chaosProtectedHit=Rift.incoming(50,1,g.catalogue.balance.live,true,g.stats().armorMult*.6).damage;
  takeRicShot(50,m);
  assert.equal(g.stats().maxHp-p.hp,chaosProtectedHit,"混沌抵消本次受击伤害的 40%");
  assert.ok(chaosProtectedHit<barrierHit);
  assert.equal(p.chaosGuardReady,false,"混沌减伤仅生效一次");
  assert.equal(p.chaosAtkReady,true,"攻击充能依然保留");

  // 验证【混沌】使下一次技能（R03 三连赤符）伤害提高 +45%，随后从正切回负再次刷新【混沌】
  advance(g,.25); // 先让 R02 自身的震退伤害结算完毕
  m.x=p.x;m.z=p.z-3;
  const hpBeforeR03=m.hp;
  const skR03=castCode("R03",m.x,m.z);
  assert.equal(p.chaosAtkReady,false,"施放攻击技能消耗混沌攻击充能");
  advance(g,.45);
  const boostedR03=Rift.resolveDamage(g.stats(),skR03,{defense:.5,power:1.45}).damage*3;
  assert.equal(hpBeforeR03-m.hp,boostedR03,"整次三连赤符吃满 +45% 混沌增伤");

  // 从【正】（hasteTime 仍在持续）切入【负】（R01）：再次翻转触发【混沌】！
  assert.ok(p.hasteTime>0);
  castCode("R01",p.x,p.z-6);
  assert.equal(p.chaosTime,6,"正切负反向翻转同样触发混沌");
  // 先用一次普攻消耗掉混沌攻击充能，以便单独测量赤符负域联动与崩碎 +40%
  p.chaosAtkReady=false;

  // 2) R03 咒缚·赤符命中【深渊领域·负】内敌人：定身时长 (1.6*1.5=2.4s) 与染色量额外 +50%
  m.x=p.x;m.z=p.z-6;m.red=0;m.rooted=0;
  advance(g,.15);
  m.red=0;
  const normalRed=Rift.resolveDamage(g.stats(),skR03,{defense:.5}).poise*3;
  castCode("R03",m.x,m.z);
  advance(g,.4);
  close(m.red,normalRed*1.5,1e-4);
  assert.ok(m.rooted>2.1,"负向领域内赤符定身时长提高 50% 至 2.4s");

  // 3) R05 魂缚剑轮：施加 5 秒【魂缚】（敌伤 -15%，雷克自身伤害 +15%）
  const atkMultBefore=g.stats().atkMult;
  castCode("R05",m.x,m.z);
  advance(g,.3);
  assert.ok(m.soulBindUntil>s.time+4.5,"目标陷入 5 秒魂缚");
  close(g.stats().atkMult,atkMultBefore*1.15);
  p.chaosGuardReady=false;p.barrierTime=0;p.hp=g.stats().maxHp;
  const rawEnemyHit=Rift.incoming(40*.85,1,g.catalogue.balance.live,false,g.stats().armorMult).damage;
  takeRicShot(40,m);
  assert.equal(g.stats().maxHp-p.hp,rawEnemyHit,"魂缚降低敌方造成的伤害 15%");

  // 4) R06 深渊崩碎：远端存在【深渊领域·负】时，直接以远端领域为中心引爆收束，伤害 +40% 并当场返还 2 颗虹珠
  advance(g,5.5); // 等待魂缚与负向领域自然结束
  p.hasteTime=0;p.chaosTime=0;p.chaosAtkReady=false;
  const farCenter={x:p.x,z:p.z-10}; // 距雷克 10m > 自身 8m，但在远端负领域 (radius 8.5m) 中心！
  m.x=farCenter.x;m.z=farCenter.z-4; // 距雷克 14m（自身 8m 绝对炸不到，唯有引爆远端领域才能命中！）
  castCode("R01",farCenter.x,farCenter.z);
  advance(g,.15);
  assert.ok(p.territory,"场上存在负向领域");
  s.orbs=[];
  const hpBeforeR06=m.hp;
  const skR06=castCode("R06",p.x,p.z);
  assert.equal(p.territory,null,"R06 提前收束取消在场负向领域");
  assert.deepEqual([...s.orbs],["prism","prism"],"收束领域当场返还 2 颗万能虹珠");
  assert.deepEqual([...s.prismSources],["collapse","collapse"]);
  advance(g,.4);
  const expectedCollapseDmg=Rift.resolveDamage(g.stats(),skR06,{defense:.5,power:1.4}).damage;
  assert.equal(hpBeforeR06-m.hp,expectedCollapseDmg,"以远端负领域为中心引爆并造成 +40% 伤害");
});

test("哈特蒙斯 · 6 卡纯正心智操纵师构筑、认知障壁反挂通路、傀儡敕令敌群倒戈互殴、汲取增幅、通路绞杀与光暗双克覆写",()=>{
  const {g,s,p,Rift,spawn,castCode}=setupArena("haart");
  assert.deepEqual([...Rift.palette],["dark","light","wind"]);
  assert.deepEqual(Array.from(Rift.order,i=>Rift.skills[i].id),["H01","H02","H03","H04","H05","H06"]);

  // 验证 6 选 4 构筑自由切换
  s.deck=[1,3,5,6];
  assert.equal(s.deck.length,4);
  assert.ok(g.equip(7,3));
  assert.deepEqual([...s.deck],[1,3,5,7]);

  const mobs=spawn(5,[[0,-2.5],[1.6,-2.5],[-1.6,-2.5],[0,-4.2],[1.8,-4.2]]);

  // 1) H02 认知障壁：受击自动将攻击者及同伴挂入 6 秒【心智通路】
  castCode("H02",p.x,p.z);
  advance(g,.2);
  for(const m of mobs)m.mindLinkUntil=0;
  p.inv=0;
  g.gm.setFlag("freezeFoes",false);
  s.shots.push({x:p.x,z:p.z,dx:0,dz:0,life:1,power:12,source:mobs[3]});
  advance(g,1/60);
  g.gm.setFlag("freezeFoes",true);
  assert.ok(mobs[3].mindLinkUntil>s.time+5.5,"攻击障壁的敌人自动被挂上 6s 心智通路");

  // 2) H03 傀儡敕令：非首领敌人陷入 3 秒【倒戈 / 心智支配】，互相攻击造成伤害与削韧；单怪时攻速减半
  for(const m of mobs){m.hp=50000;m.st=200;m.red=0;m.mindLinkUntil=0;m.aggressive=true;}
  g.gm.setFlag("freezeFoes",false);
  p.inv=999;
  castCode("H03",p.x,p.z-3);
  advance(g,.2);
  assert.ok(mobs.every(m=>m.puppetUntil>s.time+2.5),"圈内非首领敌人全部陷入 3 秒倒戈支配");
  const totalHpAfterCast=mobs.reduce((sum,m)=>sum+m.hp,0);
  const totalStAfterCast=mobs.reduce((sum,m)=>sum+m.st,0);
  // 停止后续场地 tick 的干扰，专门观察 0.9s 内怪物友军互殴造成的伤害与削韧
  s.fields.length=0;
  advance(g,.95);
  assert.ok(mobs.reduce((sum,m)=>sum+m.hp,0)<totalHpAfterCast,"受控怪物对 4m 内同伙发动友军互殴扣血");
  assert.ok(mobs.reduce((sum,m)=>sum+m.st,0)<totalStAfterCast,"受控怪物互殴直接削减同伙韧性");
  assert.ok(s.effects.some(e=>e.kind==="number"&&String(e.text).startsWith("倒戈 ")),"弹出倒戈互殴伤害飘字");

  // 验证单怪场景下【倒戈】转为精神恍惚攻速减半
  for(let k=1;k<mobs.length;k++)mobs[k].dead=true;
  const solo=mobs[0];
  solo.x=p.x;solo.z=p.z-2;solo.cd=2;solo.action=null;solo.puppetUntil=s.time+3;
  advance(g,1);
  close(solo.cd,1.5,0.05); // 正常 1s 减 1.0，精神恍惚攻速减半只减 0.5！
  g.gm.setFlag("freezeFoes",true);
  for(let k=1;k<mobs.length;k++)mobs[k].dead=false;

  // 3) H04 心智汲取：抽击前方与场外连线敌人，每名恢复 6% 最大生命并叠 1 层【心智增幅】（每层 +8% 魔力，上限 5 层）
  mobs.forEach((m,idx)=>{
    m.x=p.x+(idx===4?0:idx-1.5);
    m.z=idx===4?p.z+10:p.z-3; // 第 5 只怪在背后 10m 扇形外，但挂有心智通路！
    m.mindLinkUntil=s.time+6;m.puppetUntil=0;
  });
  const magicBefore=g.stats().magic;
  const maxHp=g.stats().maxHp;
  p.hp=Math.round(maxHp*.4);
  const hpBeforeDrain=p.hp;
  const behindHpBefore=mobs[4].hp;
  castCode("H04",p.x,p.z-5);
  advance(g,.25);
  assert.ok(mobs[4].hp<behindHpBefore,"处于心智通路的扇形外敌人一并受到精神抽击");
  assert.equal(p.mindAmpStacks,5,"命中 5 名连线敌人叠满 5 层心智增幅");
  close(g.stats().magic-magicBefore,.40,1e-5); // 5 × 8% = +40% 魔力
  assert.equal(p.hp-hpBeforeDrain,Math.round(maxHp*.30),"恢复 5 × 6% = 30% 最大生命");

  // 4) H05 通路绞杀：按在场【心智通路】人数提升伤害与震荡削韧（1 人 1.0×，5 人 +80% = 1.8×）
  advance(g,5.2); // 等待心智增幅自然结束，不覆盖测试靶属性
  const skH05=g.activeSkill(Rift.index("H05"));
  // 单目标测试（1 名连线 -> 1.0×）
  for(let k=1;k<5;k++){mobs[k].dead=true;mobs[k].mindLinkUntil=0;}
  mobs[0].x=p.x;mobs[0].z=p.z-4;mobs[0].hp=50000;mobs[0].st=500;mobs[0].red=0;mobs[0].mindLinkUntil=s.time+6;
  castCode("H05",mobs[0].x,mobs[0].z);
  advance(g,.25);
  const singleLoss=50000-mobs[0].hp,singlePoise=500-mobs[0].st;

  // 五目标连线测试（5 名连线 -> 1 + 4*20% = 1.8×！）
  for(let k=0;k<5;k++){
    mobs[k].dead=false;mobs[k].x=p.x+(k-2)*.8;mobs[k].z=p.z-4;
    mobs[k].hp=50000;mobs[k].st=500;mobs[k].red=0;mobs[k].broken=0;mobs[k].mindLinkUntil=s.time+6;
  }
  castCode("H05",p.x,p.z-4);
  advance(g,.25);
  const fiveLoss=50000-mobs[0].hp,fivePoise=500-mobs[0].st;
  const expectedFive=Rift.resolveDamage(g.stats(),skH05,{defense:.5,power:1.8}).damage;
  assert.equal(fiveLoss,expectedFive,"5 名心智通路敌人触发满额 +80% 通路绞杀伤害");
  assert.ok(fiveLoss>singleLoss*1.75&&fivePoise>singlePoise*1.75,"伤害与震荡削韧同步放大 1.8 倍");

  // 5) H06 禁章·意识覆写：首击附加 1s 精神凝滞，且对光属性与暗属性敌人均取双元素最优 2× 弱点克制！
  const skH06=g.activeSkill(Rift.index("H06"));
  const vsNeutral=Rift.resolveDamage(g.stats(),skH06,{target:"none",defense:.5});
  const vsLight=Rift.resolveDamage(g.stats(),skH06,{target:"light",defense:.5});
  const vsDark=Rift.resolveDamage(g.stats(),skH06,{target:"dark",defense:.5});
  assert.equal(vsLight.affinity,"weak","对光怪取暗属性触发 2× 弱点");
  assert.equal(vsDark.affinity,"weak","对暗怪取光属性触发 2× 弱点");
  close(vsLight.raw,vsNeutral.raw*2);
  close(vsDark.raw,vsNeutral.raw*2);

  mobs[0].rooted=0;
  castCode("H06",mobs[0].x,mobs[0].z);
  advance(g,.26);
  assert.ok(mobs[0].rooted>.9,"禁章首击剥夺意识附加 1s 精神凝滞");
});
