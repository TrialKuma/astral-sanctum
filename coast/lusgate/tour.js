"use strict";
// Four impressions are kept in the party's ordinary world-event ledger.
// There is no acceptance step. Finding a marker before the map room counts.
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateTour=factory();
})(function(){
  const {hypot,abs,min,max}=Math;
  // The western saddle and the bell platform are real places; neither is
  // required for the four impressions or the campaign.
  const pass=[[-136,-110],[-136,-103],[-139,-94],[-136,-82],[-130,-73],
    [-127,-62],[-128.6,-51],[-128,-39],[-134,-29],[-131,-18],[-126.43,-5.66]];
  const bell={x:16.82,z:-143.64,y:44.119,a:-.26};
  const chamber=p=>Math.abs(p.y-bell.y)<.41&&Math.hypot(p.x-bell.x,p.z-bell.z)<3.62;
  const seals=[
    {id:"lu-seal-field",name:"蓝草马场",x:22.33,y:-10.184,z:110.78,a:1.05,at:[24.18,111.84]},
    {id:"lu-seal-spring",name:"西侧引水廊",x:-128.16,y:.665,z:-4.4,a:2.2,at:[-126.43,-5.66]},
    {id:"lu-seal-court",name:"上城老街",x:9.04,y:35.881,z:-125.47,a:1.75,at:[11.14,-125.85]},
    {id:"lu-seal-watch",name:"守望者驻地",x:149.68,y:78.578,z:1.34,a:Math.PI,at:[149.84,-.82],high:true}
  ];
  function near(p){
    return seals.find(q=>abs(p.y-q.y)<1.08&&hypot(q.x-p.x,q.z-p.z)<2.41);
  }
  // Each regular has a short home street, a pair of local directions
  // and one independent walk cycle per session. Paused games stay still.
  const walkers=[
    ["马具学徒","groom",1,[6,56.7,9,72],["shop","lu-seal-field"]],
    ["守望厅抄录员","keeper",0,[29,5,27,15],["brief","charts"]],
    ["归家的牧人","hostler",2,[3,-16,22,-14],["lu-seal-court","pier"]],
    ["巡道员","surveyor",3,[39,-21,66,-21],["yard","spring"]],
    ["送水人","groom",1,[-72,-8,-97,-6],["lu-seal-spring","valley"]],
    ["旧街巡路人","surveyor",2,[2,-38,9,-56],["chime","lu-seal-court"]],
    ["驿舍看马人","hostler",3,[-131,-41,-129,-24],["valley","brief"]]
  ].map(([name,model,dye,route,stops],index)=>{
    const [x,z,u,v]=route,length=hypot(x-u,z-v),speed=1.04+(index%4)*.074;
    return {name,index,mesh:"lu-"+model,dye,route,stops,length,speed,yaw:Math.atan2(u-x,v-z)};
  });
  function updateLocals(walks,p,dt,land){
    for(const q of walks){
      const n=walkers[q.index],leg=n.length/n.speed,wait=2.7+q.index%3;
      // Soft stops keep feet on the ground while the body turns.
      const near=hypot(p.x-q.x,p.z-q.z);
      const pace=clamp01((near-2.48)/1.81);
      const t=(q.clock+=dt*pace)%(2*(leg+wait)),back=t>leg+wait;
      const u=back?t-leg-wait:t,f=min(1,u/leg);
      const [x,z,a,b]=n.route;
      q.x=x+(a-x)*(back?1-f:f);q.z=z+(b-z)*(back?1-f:f);
      // A guide keeps the middle of the road open. Choose one side of the
      // pedestrian's route and hold it until the player has passed.
      const lateral=Math.cos(n.yaw),depth=-Math.sin(n.yaw);
      if(near>=1.82||!land)q.yield=0;
      else if(near<1.48&&!q.yield){
        const sign=(p.x-q.x)*lateral+(p.z-q.z)*depth<0?1:-1;
        for(const d of [sign*.94,-sign*.94,sign*.58,-sign*.58]){
          if(!land.clear(q.x,q.z,q.x+lateral*d,q.z+depth*d))continue;
          q.yield=d;break;
        }
      }
      const prev=q.step||0;
      q.step=prev+((q.yield||0)-prev)*(1-Math.exp(-dt*4.25));
      if(Math.abs(q.step)<.006)q.step=0;
      if(q.step&&land?.clear(q.x,q.z,q.x+lateral*q.step,q.z+depth*q.step)){
        q.x+=q.step*lateral;q.z+=q.step*depth;
      }
      q.yaw=n.yaw+Math.PI*((back?1:0)+clamp01((u-leg-1)/1.06));
      q.motion=pace*min(1,5*u,5*max(0,leg-u));
      q.shifting=dt?min(1,abs(q.step-prev)/dt*.59):0;
      q.stride=(back?leg+min(leg,u):min(leg,u))*n.speed*(Math.PI/.53);
    }
  }
  function clamp01(v){return min(1,max(0,v));}
  function createLocals(){
    const list=walkers.map(n=>({index:n.index,clock:(n.index*2.7+3.9)%(n.length/n.speed),x:n.route[0],z:n.route[1]}));
    updateLocals(list,{x:0,z:0},0);return list;
  }
  function regular(w,land){
    const q=w.walkers?.find(a=>hypot(a.x-w.p.x,a.z-w.p.z)<2.4&&(!land||land.clear(w.p.x,w.p.z,a.x,a.z)));
    return q&&walkers[q.index];
  }
  // Same registered muzzles used by the horse animation. The player
  // offers a handful of grass from the rack, no inventory item is spent.
  const horses=[
    [17.1,115.8,-2.34,1],[9.37,111.83,.83,.95],[12.3,121.25,2.75,1.025],
    [20.14,106.78,-1.23,1.035],[141.9922,19.2046,.942185,.997],
    [136.32,21.25,-.23,.955],[33.12,106.72,.12,.943]
  ].map(([x,z,a,r])=>({x,z,u:x+r*(-1.146*Math.cos(a)+.15*Math.sin(a)),v:z+r*(1.146*Math.sin(a)+.15*Math.cos(a))}));
  function muzzle(p){
    if(p.z<15||p.z>125||p.x<4||p.y>6)return;
    return horses.find(q=>hypot(p.x-q.u,p.z-q.v)<1.76);
  }
  function feed(game,w,q){
    const {time}=game.state;
    if(!allowed(game,w)||!q||w.home||w.mode||muzzle(w.p)!==q||time-w.feed.at<2.8)return false;
    w.feed={x:q.x,z:q.z,at:time};
    const p=game.state.player,d=hypot(w.p.x-q.u,w.p.z-q.v)||1;
    p.dirX=(q.u-w.p.x)/d;p.dirZ=(q.v-w.p.z)/d;
    game.news("马儿低头吃起了蓝草");
    return true;
  }
  const reward="lu-atlas-return";
  const count=s=>seals.reduce((n,q)=>n+Number(!!s.worldEvents[q.id]),0);
  const complete=s=>count(s)===seals.length;
  const label=s=>s.worldEvents[reward]?"巡路图已收录":complete(s)?"回守望厅交图":("巡路拓印 "+count(s)+" / "+seals.length);
  const supply=h=>"lu-bench-supply-"+(h.z>60?"south":"north");
  function destinations(houses){
    const find=(role,where)=>houses.byId.find(h=>h.role===role&&where(h));
    const site=(id,mark,h,note)=>({id,mark,name:h.name,note,...h.doors[0].at(1.84),look:h.doors[0]});
    const seal=(i,mark,note)=>{
      const q=seals[i], [x,z]=q.at;
      return {id:q.id,mark,name:q.name,note,x,z,look:q,seal:q};
    };
    return [
      site("brief","图",find("hall",()=>true),"查看巡路图"),
      seal(0,"马","围场与饮水槽"),
      site("shop","鞍",find("saddler",h=>h.z<60),"工坊补给"),
      site("charts","绘",find("charts",h=>h.z>0),"选择行程"),
      {id:"spring",mark:"泉",name:"日轮广场",note:"饮水恢复",x:21.16,z:7.11,look:{x:24,z:4.8}},
      {id:"pier",mark:"升",name:"西拱升降台",note:"前往巡道",x:0,z:11.42,look:{x:0,z:0}},
      seal(1,"水","廊下泉池"),
      seal(2,"街","街角观景台"),
      {id:"yard",mark:"坡",name:"东拱马道",note:"沿山上行",x:146,z:17,look:{x:153.2,z:18.42}},
      seal(3,"塔","经马道上山"),
      {id:"chime",mark:"钟",name:"上城钟亭",note:"敲响铜钟",x:15.98,z:-140.54,look:bell},
      {id:"valley",mark:"驿",name:"西坡驿路",note:"通往尼布斯拉姆",x:-136,z:-106,look:{x:-136,z:-116}}
    ];
  }
  function allowed(game,w){
    const s=game?.state,p=s?.player;
    return !!(p&&s.arch?.world===w&&!s.travel&&!s.aim&&!p.roll&&p.hp>0&&
      s.fallenAt==null&&s.recoverUntil==null&&!(p.stunUntil>s.time)&&!game.inCombat());
  }
  function ring(game,w){
    const s=game.state;
    if(!allowed(game,w)||w.home||w.mode||!chamber(w.p)||s.time-w.chime<1.37)return false;
    w.chime=s.time;
    s.effects.push({kind:"belfry",x:s.player.x,z:s.player.z,at:s.time,t:0,delay:.275,life:.91});
    return true;
  }
  function impression(game,w,q){
    if(!allowed(game,w)||!q||near(w.p)!==q||w.home||w.mode)return false;
    const s=game.state;
    if(s.worldEvents[q.id])return false;
    s.worldEvents[q.id]=true;
    s.effects.push({kind:"number",x:s.player.x,z:s.player.z,at:s.time,t:0,life:1.22,
      text:"拓印 "+count(s)+" / "+seals.length,color:"#ffdd80",size:18});
    game.news(q.name+" · "+label(s));
    game.save();
    return true;
  }
  function use(game,w,h,piece,book){
    if(!allowed(game,w)||w.home!==h||!piece||!h.pieces.includes(piece)||w.mode)return false;
    const s=game.state;
    const turnIn=piece.action==="chart"&&h.role==="hall"&&complete(s);
    if(!turnIn&&!(piece.action==="tools"&&h.role==="saddler"))return false;
    if(w.fitting!==piece){
      game.news("请走近一些");return false;
    }
    const key=turnIn?reward:supply(h);
    if(s.worldEvents[key])return false;
    const {items,reward:text}=GrandeProgression.grantCache(s,game.catalogue.rift,turnIn?"folio":"forge");
    s.worldEvents[key]=true;
    game.save();
    const title=turnIn?"巡路图收录":"鞍具工坊补给";
    if(book&&!game.gm)book.loot(title,items);
    else game.news(title+" · "+text);
    return true;
  }
  return {walkers,createLocals,updateLocals,regular,horses,feed,muzzle,pass,bell,chamber,ring,seals,near,supply,reward,label,count,complete,destinations,impression,use};
});
