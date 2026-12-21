"use strict";

// One short instruction replaces the current quest line. No pause, rewards,
// input masks or scripted hits. A player can walk past every practice stop.
function createCoastFieldGuide({session,state:s,zone,stats,dist,canCast,save}){
  const {player:p,story,defeated:d}=s;
  const heads=new Map(s.mobs.filter(m=>!m.member).map(m=>[m.site.id,m]));
  const sentries=s.mobs.filter(m=>m.site.hazard);
  let previous=null,receipt=null,tip=null,quietUntil=0,resistedUntil=0,nextUpgradeCheck=0;
  const near=(m,r)=>!!m&&!m.dead&&dist(p,m)<=r;
  function hit(m,action,result,broken,basic){
    if(basic||m.site.resource||m.practice||!result.damage)return;
    if(result.affinity==="resist")resistedUntil=s.time+3;
    if(result.affinity!=="weak"||m.site.home!=="port"||
       story.firstBurst||session.campaign.hero!=="knibbs"||d.chime)return;
    if(!broken){
      previous={m,life:m.used,card:action.id,number:result.damage,crit:result.critFactor,super:result.superFactor,at:s.time};
      return;
    }
    // Compare the same card on the same life, using the two committed hits
    // including overkill. Never manufacture a multiplier or a sample number.
    const pair=previous?.m===m&&previous.life===m.used&&previous.card===action.id&&
      previous.crit===result.critFactor&&previous.super===result.superFactor&&s.time-previous.at<24;
    receipt={until:s.time+3.1,note:pair?previous.number+" → "+result.damage:result.damage+" 伤害"};
    previous=null;
    story.firstBurst=true;
    // Lethal hits are journalled with the kill, including the remaining charge.
    if(m.hp>0)save();
  }
  function harbor(){
    const crab=heads.get("dock-salt"),tree=heads.get("harvest-0"),ray=heads.get("west-pack");
    const i=session.rift.index("N01"),skill=session.rift.skills[i];
    if(!skill||!s.deck.includes(i)||!skill.elements.includes("fire")||d["west-pack"]||d["east-pack"]||d.chime||
      story.firstBurst||!story.shoal&&!story.hunter)return;
    // The second ice encounter doubles as a retry if the player killed the crab
    // with basic hits, missed a cast, or simply kept walking west.
    const retry=near(ray,18);
    const m=retry?ray:crab;
    if(!near(m,46)||m.site.element!=="ice"||!retry&&(d["dock-salt"]||p.x<m.site.x-18))return;
    const id=m.site.id,range=dist(p,m),ready=canCast(i);
    const cue=(title,text,focus="note")=>[title,text,id,focus];
    if(!retry&&!d["harvest-0"]&&near(tree,17)&&range>13&&(!ready||dist(p,tree)<stats().range))
      return ["得珠","靠近金叶榉，普攻攒珠",tree.site.id,"stock"];
    const firing=s.fields.some(f=>f.sk.id===skill.id&&!f.count);
    if(m.broken>0){
      if(firing)return cue("爆发","火克冰，聚爆弹追击");
      if(ready&&range<=skill.range)return cue("爆发","火克冰，再放聚爆弹","skill");
      return cue("击溃","普攻攒珠，趁机放火","stock");
    }
    if(m.red>0){
      if(range>stats().range)return cue("击溃",m.aggressive?"等它靠近，普攻打红条":"靠近目标，普攻打红条","basic");
      return cue("击溃","留火珠，普攻打空红条","basic");
    }
    if(firing)return cue("染色","火克冰，韧性条染红");
    if(!ready)return cue("得珠","靠近目标，普攻攒火珠","stock");
    if(range>Math.min(8,skill.range))return cue("克制","火克冰，靠近"+m.site.name);
    return cue("染色","点聚爆弹，染红韧性条","skill");
  }
  // Only point out a stop alongside the current leg. Passing it, reaching
  // the fight or taking another path immediately resumes the main bearing.
  const landmarks=new Map((session.world.worldEvents||[]).map(e=>[e.id,e]));
  const stops={
    "west-pack":[["harvest-3",26],["harvest-6",42]],
    "east-pack":[["vein-cantor",24],["vein-edge",32],["altar-port",25],["vein-coast",28]],
    "cliff-mill":[["harvest-15",27],["vein-mill",30]],
    "chime":[["harvest-16",26]],
    "alley":[["supplies-10",27],["supplies-2",29],["supplies-11",24]],
    "market":[["lane-g-010",22]],
    "stairs":[["lane-g-775",22],["supplies-16",28]],
    "rift":[["lane-g-172",26],["lane-g-599",26],["trial-guild",18]],
    "pl-haze":[["pl-270",24]],
    "pl-scales":[["pl-226",24],["altar-plorant",29]],
    "pl-door":[["pl-95",26],["pl-100",29]],
    "pl-orbit":[["pl-42",18],["pl-26",22]],
    "pl-giant":[["pl-37",28],["pl-55",23],["pl-25",24]],
    "ne-reefkeeper":[["ne-001",26],["ne-007",28]],
    "ne-lantern":[["ne-020",26],["altar-north",26]],
    "ne-warden":[["ne-068",24]],
    "ne-leviathan":[["ne-092",28]]
  };
  const gains={bud:"血量上限",dew:"回血速度",salt:"攻击力",focus:"击溃力",mana:"魔力"};
  let deaths=s.deaths,retry=null;
  // Offer one nearby, available pickup on the first return to each camp.
  // Never re-route a loaded save just because it has a death on record.
  function recovery(here){
    if(deaths!==s.deaths){
      deaths=s.deaths;
      retry=null;
      const key="tip-return-"+here;
      if(!story[key]){
        let closest=40;
        for(const m of heads.values()){
          const a=m.site;
          if(a.home!==here||a.hazard||!a.resource||m.dead||!gains[a.loot])continue;
          const score=dist(p,m);
          if(score>=closest)continue;
          retry=m;
          closest=score;
        }
        if(retry){
          story[key]=true;
          quietUntil=s.time+6;
        }
      }
    }
    if(!retry)return;
    if(retry.site.home!==here||s.time>=quietUntil||!near(retry,40)||s.time<s.dangerUntil){
      retry=null;
      return;
    }
    return ["再战","顺路提升"+gains[retry.site.loot],retry.site.id,"note"];
  }
  function waypoint(route,m){
    const leg=stops[route[2]];
    if(!leg||!m||m.aggressive||s.aim||s.activeEvent||s.time<s.dangerUntil)return;
    const remaining=dist(p,m);
    if(remaining<14||m.site&&m.site.home!==zone())return;
    let best=null,closest=Infinity;
    for(const [id,reach] of leg){
      const point=heads.get(id)||landmarks.get(id);
      if(!point||(point.site||point).home!==zone()||point.dead||d[id]||s.worldEvents[id]||s.altarCooldowns[id]>s.time)continue;
      const delta=dist(p,point),ahead=dist(m,point);
      if(delta>reach||delta>=closest||ahead>remaining+2||delta+ahead>remaining+17)continue;
      const site=point.site;
      if(site&&gains[site.loot])best=[site.sector,"顺路提升"+gains[site.loot],id,"note"];
      else if(point.kind==="altar")best=["共鸣方碑","点亮后产珠多一颗",id,"note"];
      else if(point.kind==="trial")best=["可选试炼",point.perkLabel,id,"note"];
      else continue;
      closest=delta;
    }
    return best;
  }
  function hint(route,key,title,note,focus){
    if(story["tip-"+key]||s.time<quietUntil)return;
    story["tip-"+key]=true;
    tip={until:s.time+3.6,zone:zone(),row:[title,note,route[2],focus||"note"]};
    quietUntil=s.time+9;
    return tip.row;
  }
  function advise(route,npc){
    if(s.fallenAt!=null||s.recoverUntil!=null||s.travel||s.court?.inside||!s.running)return route;
    const here=zone(),hero=session.campaign.hero;
    if(receipt?.until>s.time&&here==="port")return ["击溃 + 克制",receipt.note,undefined,"burst"];
    if(route[2]?.startsWith("drop/"))return route;
    const back=recovery(here);
    if(back)return back;
    if(here==="port"&&hero==="knibbs"){
      const first=harbor();
      if(first)return first;
    }
    const m=heads.get(route[2]);
    if(m?.warn&&!story["tip-roll"]&&!p.roll&&near(m,14)){
      const tell=hint(route,"roll","躲避","重击落下前翻滚","roll");
      if(tell)return tell;
    }
    if(tip?.until>s.time&&tip.zone===here&&tip.row[2]===route[2]&&
       !(tip.row[3]==="resonate"&&!Object.values(s.imprints).some(Boolean)))return tip.row;
    if(s.aim||s.activeEvent)return route;
    if(s.time<quietUntil)return waypoint(route,m||npc)||route;
    const local=(key,title,note,focus)=>hint(route,key,title,note,focus)||route;
    if(!story["tip-danger-"+here]){
      const guard=sentries.find(b=>b.site.home===here&&near(b,21));
      if(guard)return local("danger-"+here,guard.site.sector,"强敌可绕行，强化后再战");
    }
    if(!story["tip-resist"]&&resistedUntil>s.time)
      return local("resist","抵抗","同系伤害低，换个属性");
    if(!story["tip-wild"]&&s.orbs.includes("prism"))
      return local("wild","虹珠","可替代任意一颗珠","stock");
    if(!story["tip-resonate"]&&Object.values(s.imprints).some(Boolean))
      return local("resonate","共鸣","点共鸣，学会新技能","resonate");
    // A card preview computes every modifier and upgrade cost. Keep it out
    // of the normal HUD frame loop, especially while hunting for more cores.
    if(!story["tip-upgrade"]&&s.materials.scroll>0&&s.time>=nextUpgradeCheck&&s.time>=s.dangerUntil){
      nextUpgradeCheck=s.time+1;
      if(s.deck.some(i=>session.career.api.cardInfo(i)?.upgrade.ready))
        return local("upgrade","强化","在技能卡册升级术式","build");
    }
    if(!story["tip-ward"]&&p.barrierTime>0)
      return local("ward","障壁","持续期间减伤 33%");
    if(!story["tip-ric"]&&hero==="ric"&&here==="guild"&&story.informant&&!d.alley)
      return local("ric","领域","站在圈内，普攻变诡弹");
    if(!story["tip-link"]&&hero==="haart"&&here==="plorant"&&near(m,24))
      return local("link","牵心丝","连住近敌，一起受击");
    if(!story["tip-surge"]&&here==="plorant"&&["surge","clear"].includes(stats().law))
      return local("surge","涌流","交战时自动补珠","stock");
    if(!story["tip-wet"]&&here==="north-ebisdo"&&stats().law==="wet")
      return local("wet","共鸣","冰、暗术式更强");
    if(!story["tip-rest"]&&p.hp<stats().maxHp*.45&&s.time>s.dangerUntil&&!s.mobs.some(m=>m.aggressive&&!m.dead))
      return local("rest","休整","回营地罗盘回血");
    if(!story["tip-forge"]&&s.materials.alloy>0&&session.career.api.nearForge())
      return local("forge","锻造","用锻材改造武器","forge");
    if(!story["tip-beacon"]&&s.relicPulse?.kind==="activate"&&s.relicPulse.time>0&&s.time>8)
      return local("beacon","信标","脱战后可传送回来");
    if(!story["tip-aim"]&&s.deck.length>=2&&near(m,18)&&!m.aggressive)
      return local("aim","技能","长按查看，拖出瞄准");
    if(!story["tip-full"]&&s.orbs.length===s.orbCapacity&&s.deck.some(canCast)&&s.time>=s.dangerUntil)
      return local("full","珠满","先放技能，再攒新珠","stock");
    return waypoint(route,m||npc)||route;
  }
  return {hit,advise};
}
