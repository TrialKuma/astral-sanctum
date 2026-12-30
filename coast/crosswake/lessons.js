"use strict";

// A demonstration presses the same inputs as the player. No scripted hits,
// invulnerability or position edits. Moving a stick immediately hands it back.
globalThis.CrosswakeLessons=(()=>{
  const signature={knibbs:0,ric:1,sia:2};
  const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  const lines={
    knibbs:["先放聚爆弹，下一发留给击溃。","普攻打空红条，先留住火珠。","现在用聚爆弹！"],
    ric:["拖动领域，让自己站在圈内。","往侧面躲，别出圈。","留在领域内，诡弹会继续折射。"],
    sia:["掷出潮刃，打中蟹后向右走。","向右移，让回程穿过焰鳍鳐。","走近红条目标，用普攻击溃。"]
  };
  function tip(g){
    const s=g.state,p=s.player,who=s.hero,focus=g.target(100);
    if(s.finish||s.aim)return "";
    if(!s.started)return s.stage===signature[who]?lines[who][0]:"靠近自动普攻，拖动技能瞄准";
    if(who==="ric"&&p.territory&&!p.domain)return "回到领域内，恢复远程攻击";
    if(who==="sia"&&s.blade){
      if(s.stage===2&&!s.mobs[1].dead&&s.castCount===1&&p.x<3.7)return lines.sia[1];
      return "";
    }
    if(focus?.broken>0&&g.ready(0)&&who==="knibbs"&&focus.site.element==="ice")return lines.knibbs[2];
    if(who==="ric"&&p.domain&&s.stage===1){
      if(s.mobs[0].warn&&s.mobs[0].shots===0)return lines.ric[1];
      if(s.clock<3.6)return lines.ric[2];
    }
    if(s.stage===0&&who==="knibbs"&&focus?.red)return lines.knibbs[1];
    if(s.stage===2&&who==="sia"&&s.ringCross&&s.clock<3.8)return "回刃命中另一只！";
    if(focus&&dist(focus,p)>g.stats().range+.1&&s.clock>2&&s.clock<6&&!p.moving&&!p.dash)return focus.red?"靠近目标，普攻打空红条":"靠近目标就会自动普攻";
    return "";
  }
  function result(g){
    const s=g.state;
    const skills=s.history.filter(h=>h.id!=="basic"&&h.id!=="trick");
    const peak=Math.max(0,...skills.map(h=>h.damage));
    if(!s.finish.win)return "本轮击溃 "+s.breaks+" 次　·　最高伤害 "+s.bestHit;
    if(s.hero==="knibbs"){
      const f=skills.find(h=>h.id==="N01"&&!h.broken);
      const burst=skills.find(h=>h.id==="N01"&&h.enemy===f?.enemy&&h.broken);
      if(f&&burst)return "聚爆弹　"+f.damage+"　→　"+burst.damage+"　·　击溃后";
    }
    if(s.hero==="ric")return "领域诡弹命中 "+s.domainShots+" 次　·　承伤 "+s.taken;
    if(s.hero==="sia")return "回刃命中 "+s.ringHits+" 次　·　改线命中 "+s.ringCross+" 次";
    return "击溃 "+s.breaks+" 次　·　最高伤害 "+(peak||s.bestHit);
  }

  function player(g){
    const s=g.state,p=s.player,hero=s.hero;
    let nextCast=0,breakAt=-1,previous=0;
    function walk(x,z){
      const d=Math.hypot(x-p.x,z-p.z);
      if(d<.06){g.steer();return;}
      const a=Math.max(.12,d);
      g.steer((x-p.x)/a,(z-p.z)/a);
    }
    function cast(i,x,z){
      if(!g.use(i,x,z))return false;
      nextCast=s.clock+.55;
      return true;
    }
    function drive(){
      if(s.finish)return;
      const t=s.clock,first=s.mobs[0],m=g.target(Infinity);
      if(!m)return;
      if(!s.started){
        if(s.stage===1&&hero==="ric")cast(0,1.0,1.32);
        else if(s.stage===2&&hero==="sia")cast(0,0,first.z);
        else if(hero==="knibbs"&&s.stage===3)cast(1,first.x,first.z);
        else cast(0);
        return;
      }
      if(s.breaks!==previous){previous=s.breaks;breakAt=t;}
      const d=dist(p,m),free=!p.roll&&!p.dash;
      if(hero==="sia"&&s.stage===2&&s.castCount===1){
        if(t<1.97||s.blade){
          if(t>.39)walk(4.98,4.6);
          return;
        }
        const live=first.dead?m:first;
        if(dist(p,live)>g.cards[1].range-.18)walk(live.x,live.z);
        else if(g.ready(1)){g.steer();cast(1,live.x,live.z);}
        return;
      }
      if(hero==="ric"&&s.stage===1&&t<2.28){
        if(t>1.13)walk(2.12,4.44);
        return;
      }
      if(!free)return;
      const danger=s.mobs.find(b=>b.warn&&b.windup<.47&&g.inDanger(p,b.warn)&&!b.dead);
      if(danger&&!p.rollCd){
        const w=danger.warn;
        if(w.circle)g.steer(p.x-w.x||1,p.z-w.z);
        else g.steer(w.uz,-w.ux);
        g.evade();return;
      }
      if(d>g.stats().range-.09)walk(m.x,m.z);
      else g.steer();
      if(t<nextCast||s.blade)return;
      const fire=m.site.element==="ice";
      const burst=m.broken>0&&t-breakAt>.29;
      if(m.broken&&!burst)return;
      if(hero==="ric"){
        if(!p.domain&&g.ready(0)){cast(0);return;}
        if(burst&&g.ready(1)){cast(1);return;}
        if(burst&&g.ready(0)){cast(0);return;}
      }
      if(!burst&&m.red>=m.st-.01)return;
      const order=hero==="knibbs"&&m.site.element==="earth"&&!burst?[1,0]:
        hero==="ric"&&fire?[1,0]:[0,1];
      for(const i of order){
        const c=g.cards[i];
        if(d>c.range+.05||!g.ready(i))continue;
        if(hero==="sia"&&i===1&&d<1.25&&!burst)continue;
        if(cast(i))return;
      }
    }
    return {drive};
  }
  return {signature,player,tip,result};
})();
