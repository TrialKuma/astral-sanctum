"use strict";

// One attempt belongs to one running expedition. Only first clears and the
// fastest crossing go into the existing, party-wide world event journal.
function createCoastWayposts(game,atlas,{grantBag,fx,pushBanner,invalidate}){
  const s=game.state,p=s.player,log=s.worldEvents,world=game.catalogue.world;
  const distance=a=>Math.hypot(p.x-a.x,p.z-a.z);
  const limit=35,record="waypost-wind-ms",birdId="wild-tidebill-1";
  const bird=s.mobs.find(m=>m.site.id===birdId&&m.site.wild);
  const race=world.byId.has("lusgate")?[315,338,360,386,410,434,458].map((z,i)=>{
    const x=world.byId.get("guild").x+atlas.passAt(z).x+(i%2?-3:3);
    return {id:"waypost-wind",name:"驿路逐风",mark:"风",x,z,home:world.district(x,z).id,
      loot:"swift",index:i,start:i===0||i===6};
  }):[];
  const lamp={id:"waypost-lamp",name:"雾灯合拍",mark:"灯",home:"plorant",x:-1310,z:231,loot:"mana"};
  const tide={id:"waypost-tide",name:"双岸观潮",mark:"潮",home:"port",x:-92,z:99,loot:"resist"};
  const net=bird&&{id:"waypost-bill",name:"浅湾避喙",mark:"鹭",home:bird.site.home,
    x:-296,z:18,loot:"dodge"};
  // The net is by the trail. The lamp stands on dry rock above a moored
  // skiff, beyond the bird's leash on the same shore of the chapter gate.
  const bank=net&&{id:net.id,name:"潮汐渔灯",mark:"汐",home:net.home,x:-330,z:10,start:false};
  const skiff={x:-335.5,z:4};
  const points=[...race,lamp,tide,net,bank].filter(a=>a&&world.byId.has(a.home));
  if(log[lamp.id])s.litMistLamp=lamp;
  const starts=points.filter(a=>a.start!==false);
  const shores=["wood","port"].map(id=>{
    const [x,z]=world.warps[id];
    return {x,z,name:world.byId.get(id).name};
  });
  const done=a=>!!log[a.id],won=()=>s.defeated[birdId]>0||!!log["waypost-sidestep"];
  // Use the sweep phase of the coast's water shader at this hull.
  function wave(){
    const {x,z}=skiff;
    return Math.sin(z*1.83+x*.31+1.14*Math.sin(x*.33+z*.16)+s.time*.8);
  }
  const available=a=>{
    if(a.index!=null){
      // The first arrival from Lusgate can hand the party to Ric and reload.
      if(!game.gm&&!game.catalogue.campaign.kit&&!s.story.freePlay&&s.defeated.chime&&!s.story.act2Started)return false;
      return game.canTravel("guild")&&game.canTravel("lusgate");
    }
    if(a===tide&&!game.canTravel("wood"))return false;
    if((a===net||a===bank)&&globalThis.WildFauna&&!WildFauna.has(bird.site))return false;
    return game.canTravel(a.home);
  };
  const inside=()=>s.dwelling?.inside||s.reach?.active||s.court?.inside||s.arch?.active&&!s.arch.outside;
  const interrupted=()=>s.travel||s.activeEvent||s.fallenAt!=null||s.recoverUntil!=null||p.hp<=0||inside();
  const radius=a=>a.index==null?4.6:5.8;
  const bayRadius=net&&Math.max(30,Math.hypot(net.x-bird.site.x,net.z-bird.site.z)+radius(net)+3);
  const canUse=a=>s.running&&!interrupted()&&!p.roll&&!s.aim&&p.stunUntil<=s.time&&!game.inCombat()&&
    distance(a)<=radius(a)&&available(a)&&world.clear(p,a);
  let run=null;
  function nearby(){
    if(run||interrupted())return;
    return starts.find(a=>distance(a)<=radius(a)&&canUse(a)&&!(a===net&&done(a)));
  }
  const pulse=(a,color="#8affdd")=>fx("ring",a.x,a.z,{radius:2.4,color,life:.62});
  function finish(a,result=""){
    const first=!done(a),time=run&&a.index!=null?Math.round((s.time-run.at)*1000):0;
    const best=time&&(!log[record]||time<log[record]);
    run=null;
    if(time)result=(best&&!first?"新纪录 ":"用时 ")+(time/1000).toFixed(2)+" 秒";
    if(best)log[record]=time;
    if(first){
      const gain=game.gainLabel(a.loot,2);
      log[a.id]=true;
      if(a===lamp)s.litMistLamp=lamp;
      grantBag(a.loot,2);
      invalidate();
      pushBanner(a.name+" · "+(result||"完成"),"首次完成　"+world.resources[a.loot].name+" ×2　"+gain);
    }else game.news(a.name+" · "+(result||"已完成"));
    if((first||best)&&game.save()===false)game.news("存档写入失败，请检查本地存储空间");
    pulse(p,"#ffda83");
    return true;
  }
  function leave(message){
    run=null;
    if(message)game.news(message);
  }
  // A moving glint crosses three different windows. Each press is judged
  // against simulation time so pausing never costs a beat.
  function beat(){
    const phase=Math.min(1,(s.time-run.at)/2.6);
    const center=[.46,.68,.38][run.count],half=.15;
    return {phase,center,half,aligned:Math.abs(phase-center)<=half};
  }
  function sight(yaw){
    const shore=shores[run.count];
    const delta=yaw-Math.atan2(tide.x-shore.x,tide.z-shore.z);
    const angle=Math.atan2(Math.sin(delta),Math.cos(delta));
    return {shore,angle,aligned:Math.abs(angle)<=Math.PI/12};
  }
  function use(a,yaw){
    if(!starts.includes(a)||!canUse(a))return false;
    if(!run){
      if(a===net){
        if(done(a))return false;
        if(!won()&&!game.available(bird)){
          game.news("潮瓷鹭尚未现身，稍后再来");return false;
        }
      }
      run={site:a,count:0,at:s.time};
      if(a.index!=null){
        run.order=a.index?race.slice(0,-1).reverse():race.slice(1);
        run.target=run.order[0];
      }
      pulse(a);
      return true;
    }
    if(a!==run.site||a.index!=null||a===net)return false;
    if(a===lamp){
      if(s.time-run.at<.18)return false;
      if(!beat().aligned){
        run.at=s.time;run.missed=true;
        pulse(a,"#dfa2ff");
        return false;
      }
      if(++run.count===3)return finish(a,"灯下孢子雾已散");
      run.at=s.time;run.missed=false;
    }else if(a===tide){
      if(!Number.isFinite(yaw)||!sight(yaw).aligned)return false;
      if(++run.count===2)return finish(a,"两岸已定向");
    }
    pulse(a);
    return true;
  }
  // Observe the real bird's committed attack. A cancelled warning, a block,
  // or a retreat during windup cannot masquerade as a lateral sidestep.
  function observe(){
    if(distance(bird.site)>bayRadius)return leave("已离开浅湾，可回渔网旁重试");
    if(won()){
      if(distance(bank)<=3.6&&wave()>=.68)finish(net,"趁涨潮收网");
      return;
    }
    const action=bird.action;
    if(action?.name!=="Bill_Thrust"){run.strike=null;return;}
    if(action.release==null){
      if(run.strike?.at!==action.at){
        const {x,z,ux,uz}=action.area;
        run.strike={at:action.at,x,z,ux,uz,hp:p.hp};
      }
      return;
    }
    const q=run.strike;
    if(!q||q.at!==action.at)return;
    if(p.hp<q.hp||globalThis.WildEncounters?.covers(action.area,p))q.hit=true;
    if(s.time<action.release+action.active)return;
    run.strike=null;
    const side=Math.abs((p.x-q.x)*q.uz-(p.z-q.z)*q.ux);
    if(!q.hit&&side>action.area.radius){
      log["waypost-sidestep"]=true;
      if(game.save()===false)game.news("存档写入失败，请检查本地存储空间");
    }
  }
  function tick(){
    if(!run)return;
    const a=run.site;
    if(interrupted()||!available(a))return leave();
    if(a===net)return observe();
    if(a.index!=null){
      if(s.time-run.at>=limit)return leave("逐风超时 · 回任一端的风轮重试");
      const d=distance(run.target);
      if(d>49)return leave("偏离驿路 · 回任一端的风轮重试");
      if(d<=radius(run.target)){
        pulse(run.target);
        if(++run.count===run.order.length)return finish(a);
        run.target=run.order[run.count];
      }
    }else if(distance(a)>radius(a)||game.inCombat()){
      leave("已离开"+a.name+" · 可随时重试");
    }else if(a===lamp&&s.time-run.at>=2.6){
      run.at=s.time;run.missed=false;
    }
  }
  function target(){
    if(!run)return;
    if(run.site===net)return won()?bank:bird;
    return run.target||run.site;
  }
  return {points,starts,race,lamp,tide,net,bank,skiff,wave,limit,available,done,nearby,won,beat,sight,use,tick,target,
    get active(){return run;},get best(){return log[record]/1000||0;}};
}
