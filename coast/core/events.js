"use strict";

// Shared field events outlive a hero switch. Invalidate the current sheet
// when a permanent perk is earned, without giving this system ownership of it.
function createCoastEvents({
  session,state,atlas:world,resetMob,obtainOrb,draw,incapacitated,news,fx,grantBag,
  gainStats,pushBanner,invalidate,save,calcOrbCapacity,dist
}){
  const {worldEvents,eventPerks,mobs,player:p}=state;
  const worldEventMap=new Map((Coast.worldEvents||[]).map(e=>[e.id,e]));
  function worldEventStatus(id){
    const ev=worldEventMap.get(id);
    if(!ev)return null;
    if(state.activeEvent?.id===id){
      return {id,ev,active:true,done:!!worldEvents[id],ready:false,
        remaining:state.activeEvent.endsAt?Math.max(0,state.activeEvent.endsAt-state.time):null,
        label:ev.kind==="trial"?"试炼进行中 · "+ev.name:"奇遇进行中 · "+ev.name};
    }
    if(ev.kind==="adventure"){
      const done=!!worldEvents[id];
      return {id,ev,done,hidden:done,ready:!done&&!state.activeEvent,label:"奇遇 · "+ev.name};
    }
    if(ev.kind==="purifier"){
      const done=!!worldEvents[id];
      return {id,ev,done,hidden:false,ready:!done,label:done?"已点亮 · "+ev.name:"点亮 · "+ev.name};
    }
    const cd=Math.max(0,(state.altarCooldowns[id]||0)-state.time);
    if(ev.kind==="altar"){
      return {id,ev,done:!!worldEvents[id],cooldown:cd,ready:cd<=0,
        label:cd>0?`充能 ${Math.ceil(cd)}s · ${ev.name}`:`激活 · ${ev.name}`};
    }
    const done=!!worldEvents[id];
    return {id,ev,done,cooldown:cd,ready:cd<=0&&!state.activeEvent,
      label:cd>0?`冷却 ${Math.ceil(cd)}s · ${ev.name}`:(done?"再战 · ":"开启试炼 · ")+ev.name};
  }
  function clearEventMobs(eventId){
    for(let i=mobs.length-1;i>=0;i--){
      if(mobs[i].eventMob===eventId){
        const victim=mobs[i];
        state.shots=state.shots.filter(q=>q.source!==victim&&q.from!==victim.site.id);
        mobs.splice(i,1);
      }
    }
  }
  function spawnEventMobs(ev){
    const spec=ev.spawns,count=spec.count||1,spawned=[];
    for(let k=0;k<count;k++){
      const angle=k*2*Math.PI/count+.35,rad=count===1?1.8:2.65;
      let x=ev.x+Math.sin(angle)*rad,z=ev.z+Math.cos(angle)*rad;
      if(!Coast.walkable(x,z,true)||!Coast.clear(ev,{x,z})){x=ev.x;z=ev.z;}
      const site={
        id:ev.id+"-mob-"+k,home:ev.home,zone:1,stage:1,role:"supply",
        loot:"salt",amount:0,charges:1,respawn:9999,recharge:9999,
        defense:Coast.monsterDefense,moveSpeed:4.35,interval:3.6,windup:.55,
        ranged:false,reach:3.3,notice:14,heavyMult:spec.heavyMult||2,
        heavyCd:spec.heavyCd||7.2,warning:spec.warning||1.15,
        ...spec,x,z
      };
      const m={site,eventMob:ev.id,phase:k*1.3,dead:false,dir:Math.atan2(p.x-x,p.z-z),remaining:1,used:0};
      resetMob(m);
      // Do not release the entire event wave on the same frame.
      m.cd+=k*.36;
      if(!site.resource){
        m.aggressive=true;
        state.dangerUntil=Math.max(state.dangerUntil,state.time+session.rules.combat.disengageTime);
      }
      mobs.push(m);
      spawned.push(m);
    }
    return spawned;
  }
  // Only a one-time discovery outside the starting island grants a wild orb.
  // Repeatable bonuses draw from the same learned colours as a normal hit.
  function eventOrb(ev,first){
    return first&&ev.home!=="port"?obtainOrb("prism",ev.kind):draw();
  }
  function interactWorldEvent(id){
    const status=worldEventStatus(id);
    if(!status||incapacitated()||state.aim||state.travel)return false;
    const {ev}=status;
    if(ev.kind==="altar"){
      if(!status.ready){news(status.label);return false;}
      state.frenzyUntil=state.time+(ev.duration||45);
      state.altarCooldowns[id]=state.time+(ev.cooldown||180);
      eventOrb(ev,!worldEvents[id]);
      fx("ring",ev.x,ev.z,{color:"#d896ff",radius:3.6,life:.65});
      if(!worldEvents[id]){
        worldEvents[id]=true;
        const gains=gainStats(ev.firstLoot,ev.firstQty);
        const gainText=gains.map(part=>part.label+" "+part.value).join(" · ");
        grantBag(ev.firstLoot,ev.firstQty);
        pushBanner("元素狂热激活 · 45秒","移速 +15% · 普攻产珠时多抽一颗 · 首通 "+gainText);
        fx("number",p.x,p.z,{text:"首通 "+gainText,gains,life:1.3});
      }else{
        news("元素狂热 45秒 · 移速 +15% · 普攻产珠时多抽一颗");
      }
      invalidate();save();
      return {ok:true,kind:"altar"};
    }
    if(ev.kind==="purifier"){
      if(!status.ready){news("大型净雾导魔塔已常驻运行 · 周围 11.5m 魔素涌流");return false;}
      worldEvents[id]=true;
      eventPerks[ev.perkKey]=ev.perkValue;
      invalidate();
      fx("ring",ev.x,ev.z,{color:"#6ef7d4",radius:ev.clearRadius||11.5,life:.95});
      pushBanner("大型净雾导魔塔已点亮","周围 11.5m 魔素涌流 · 首通奖励："+ev.perkLabel);
      save();
      return {ok:true,kind:"purifier",lines:ev.lines||null};
    }
    if(!status.ready){
      if(status.cooldown>0)news(status.label);
      else if(state.activeEvent)news("请先完成当前事件挑战");
      return false;
    }
    const spawned=spawnEventMobs(ev);
    state.activeEvent={id:ev.id,kind:ev.kind,ev,mobs:spawned,endsAt:ev.duration?state.time+ev.duration:0};
    fx("ring",ev.x,ev.z,{color:ev.kind==="trial"?"#ff9666":"#ffd97d",radius:3.5,life:.6});
    if(ev.kind==="trial")news("⚔ 试炼开启 · 限时 "+ev.duration+" 秒清剿狂暴兽潮！");
    return {ok:true,kind:ev.kind,lines:ev.intro||null};
  }
  function tickWorldEvents(){
    for(let i=mobs.length-1;i>=0;i--){
      const m=mobs[i];
      if(m.eventMob&&m.dead&&m.eventMob!==state.activeEvent?.id&&state.time-(m.fall??state.time)>.45){
        mobs.splice(i,1);
      }
    }
    const cur=state.activeEvent;
    if(!cur)return;
    if(cur.mobs.every(m=>m.dead)){
      const {id,kind,ev,endsAt}=cur;
      state.activeEvent=null;
      if(kind==="adventure"){
        worldEvents[id]=true;
        state.orbCapacity=calcOrbCapacity();
        state.orbSerial++;
        eventOrb(ev,true);
        pushBanner("城邦奇遇完成 · 元素珠槽上限 +1","全队珠槽容量已永久提升至 "+state.orbCapacity+" 格");
        save();
      }else if(kind==="trial"){
        state.altarCooldowns[id]=state.time+90;
        if(!worldEvents[id]){
          worldEvents[id]=true;
          eventPerks[ev.perkKey]=ev.perkValue;
          invalidate();
          pushBanner("古战试炼突破！","首通永久奖励 · "+ev.perkLabel);
          const key=ev.perkKey==="orbRate"?"orb":ev.perkKey;
          fx("number",p.x,p.z,{text:ev.perkLabel,gains:[{key,value:"+"+ev.perkValue+"%"}],life:1.5});
        }else{
          const elapsed=Math.max(.1,(ev.duration||35)-Math.max(0,endsAt-state.time));
          news("试炼完成 · 用时 "+Math.round(elapsed)+" 秒");
        }
        save();
      }
      return;
    }
    if((cur.endsAt>0&&state.time>=cur.endsAt)||state.fallenAt!=null||dist(p,cur.ev)>34){
      clearEventMobs(cur.id);
      state.activeEvent=null;
      if(state.fallenAt==null){
        news(cur.kind==="trial"?"试炼超时未清完 · 可随时重新挑战古碑":"事件脱离范围 · 可返回重新触发");
      }
    }
  }
  // Dialogue rendering is optional. The same command records a completed
  // scene, unlocks party/story flags, and journals progress on any client.
  function completeDialogue(active){
    const {id:finishedId}=active;
    state.story[finishedId]=true;
    if(world&&finishedId==="end-market"){
      pushBanner("尼布斯拉姆入队","点头像换人，野外属性两人共享");
    }else if(world&&finishedId==="pl-door"){
      pushBanner("全员汇合","点头像换人，野外属性三人共享");
    }else if(world&&finishedId==="end-rift"){
      pushBanner("第三幕开启 · 前往博洛伦",active.reward||"紫雾商道已开放");
    }else if(world&&finishedId==="end-pl-giant"){
      pushBanner("第四幕开启 · 前往北埃比斯度",active.reward||"北崖航线已开放");
    }else if(world&&finishedId==="end-ne-leviathan"){
      pushBanner("外海险境开放 · 巡猎群岛巨兽",active.reward||"东北八座群岛航线已解锁");
    }else if(active.reward||active.route){
      pushBanner(active.route||active.reward,active.route?active.reward:"");
    }
    save();
  }
  return {worldEventStatus,interactWorldEvent,tickWorldEvents,completeDialogue};
}
