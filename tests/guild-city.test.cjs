const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const base=path.join(__dirname,"..","coast");
const c={URLSearchParams,location:{search:"?hero=ric&kit=dual&run=frontier"}};
c.window=c;vm.createContext(c);
for(const file of ["platform","config/tables-data","config/table-codec","meridian/plan","meridian/court","grande","guild-kit","guild-frontier","guild-guide","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs"),"prologue"]){
  vm.runInContext(fs.readFileSync(path.join(base,file+".js"),"utf8"),c,{filename:file+".js"});
}
const {Grande,Coast,Prologue,GrandeCity}=vm.runInContext("({Grande,Coast,Prologue,GrandeCity})",c);
const {plan:p,guildX:origin}=Grande;
const walk=(x,z)=>Coast.walkable(x+origin,z);

test("道路中心线、城门和任务落点与正式碰撞一致",()=>{
  for(const {path:points} of p.roads)for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],[u,v]=points[i],n=Math.ceil(4*Math.hypot(u-x,v-z));
    for(let j=0;j<=n;j++)assert.ok(walk(x+(u-x)*j/n,z+(v-z)*j/n),points.slice(i-1,i+1).join(" → "));
  }
  const bridge=Coast.bridges.find(b=>b.to==="guild");
  const route=Coast.approach(Coast.byId.get("guild"),bridge.b);
  assert.deepEqual(route[0],Coast.warps.guild);
  assert.deepEqual(route.at(-1),bridge.b);
  assert.equal(p.gates.length,6);
  for(const {i,x,z,name} of p.gates){
    const [a,b]=p.wall[i],[u,v]=p.wall[(i+1)%p.wall.length],d=Math.hypot(u-a,v-b);
    const across=t=>walk(x+t*(u-a)/d,z+t*(v-b)/d);
    for(const side of [-1,1]){
      assert.ok(across(4*side),name);
      assert.ok(!across(9*side),name);
    }
  }
  for(const m of [...Coast.sites.filter(s=>s.home==="guild"),...Prologue.npcs,...Prologue.zones])
    assert.ok(Coast.walkable(m.x,m.z),m.id);
  for(const [x,z,name] of p.places)assert.ok(walk(x,z),name);
});

test("天衡院只在地面正对广场时展示全景，偏转、进门、上楼与回城恢复跟随",()=>{
  const hall=c.MeridianCourt;
  function frame(x,z,h=0,yaw=0){
    const camera=hall.bind({x:origin+hall.x+x,z:hall.z+z},origin,h);
    return camera.approach(Math.sin(yaw),Math.cos(yaw));
  }
  assert.equal(frame(0,30.5),1);
  assert.equal(frame(0,30.5,0,p.yaw),1);
  assert.ok(frame(0,27)>frame(0,21)&&frame(0,27)<1);
  assert.ok(frame(0,30.5,0,.65)>0&&frame(0,30.5,0,.65)<1);
  for(const args of [[0,34,0,Math.PI],[0,34,0,Math.PI/2],[0,14],[0,9],[0,-20,0,Math.PI],
    [0,14,12.8],[-8,0,3.2],[25.4,24,6],[26,35],[0,38.8],[0,42],[0,251]])assert.equal(frame(...args),0,args.join(","));
  assert.equal(p.roads.filter(r=>r.court).length,2);
  assert.ok(!Coast.sites.some(m=>m.home==="guild"&&hall.paved(m.x-origin,m.z)));
});

test("天衡院贴墙、背面和外廊都在室外，只有越过门槛才打开所在层",()=>{
  const site=c.MeridianCourt,{H}=site.plan;
  const at=(x,z,h=0)=>site.bind({x:origin+site.x+x,z:site.z+z},origin,h);
  for(const [x,z,h] of [[7,12.86],[0,12.01],[0,-12.01],[28.8,-2],[-28.8,-2],
      [22.85,3.51],[-22.85,-7.51,H],[22.85,3.51,2*H],[-9,-14,H],[25.4,19,8.5]]){
    const court=at(x,z,h);
    assert.equal(court.active,true);
    assert.equal(court.inside,false,[x,z,h].join(","));
    assert.equal(court.room,null);
    for(let i=0;i<16;i++){
      const a=Math.PI*i/8;
      assert.ok(court.clearance(Math.sin(a),Math.cos(a),.55,2)>=0);
      assert.equal(court.inside,false);
    }
  }
  for(const d of site.plan.doors){
    if(d.room!=null&&!d.outer)continue;
    const dx=Math.round(Math.sin(d.q*Math.PI/2)),dz=Math.round(Math.cos(d.q*Math.PI/2));
    const court=at(d.x+dx,d.z+dz,d.y);
    court.tick(.55);
    assert.equal(court.opens[d.id],1);
    assert.equal(court.inside,false,d.name);
    court.move(-dx*1.07,-dz*1.07);
    assert.equal(court.inside,true,d.name);
    assert.equal(court.room?.i,d.room,d.name);
    assert.equal(court.clearance(0,1,.56,1),0);
    court.move(dx*.14,dz*.14);
    assert.equal(court.inside,false,d.name);
  }
  const rear=at(0,-13);
  assert.ok(rear.clearance(0,1,.55,2)*Math.cos(.55)>13+12+2);
  assert.ok(at(0,31).clearance(0,-1,.55,2)>0);
});

test("换人后按塔室所在高度校验落点，不借用一层的家具碰撞",()=>{
  const site=c.MeridianCourt,{plan}=site,library=plan.rooms[2];
  const upper={x:origin+site.x+library.x,z:site.z-6.05,courtHeight:plan.H};
  assert.equal(plan.clear(library.x,0,-6.05),false);
  assert.equal(site.canResume(upper,origin),true);
  assert.equal(site.bind(upper,origin,upper.courtHeight).room,library);
  assert.equal(site.canResume({...upper,courtHeight:2*plan.H},origin),false);
  assert.equal(site.canResume({...upper,courtHeight:plan.H+.5},origin),false);
  assert.equal(site.canResume({...upper,courtHeight:0},origin),undefined);
});

test("主线实走穿过天衡院十八扇门、六间塔室和三道楼梯，再沿商路回城",()=>{
  const game=vm.runInContext("Expedition.create()",c),s=game.state;
  const {player,manual,court}=s,plan=c.MeridianCourt.plan,opened=new Set();
  Object.assign(player,{x:court.X+44,z:court.Z+38.8});
  assert.equal(court.sync(),false);
  const levels=new Set(),rooms=new Set();
  function walkTo(x,z){
    for(let i=0;i<460;i++){
      const dx=court.X+x-player.x,dz=court.Z+z-player.z,d=Math.hypot(dx,dz);
      if(d<.065)return;
      const initial=court.level;
      manual.x=dx/d;manual.z=dz/d;
      game.step(1/60);
      assert.ok(Math.abs(court.level-initial)<.055,"楼面高度不连续");
      if(court.active)assert.ok(Number.isFinite(court.surface(player.x,player.z))||!c.MeridianCourt.paved(player.x-origin,player.z));
      levels.add(court.level);
      if(court.room){
        assert.equal(court.location(),court.room.name);
        assert.equal(court.room.y,court.level);
        assert.equal(court.inside,true);
        rooms.add(court.room.i);
      }
      court.opens.forEach((open,id)=>{if(open===1)opened.add(id)});
    }
    assert.fail("无法从 "+[player.x-court.X,player.z-court.Z]+" 到达 "+[x,z]);
  }
  walkTo(0,38.8);
  for(const [x,z] of plan.route)walkTo(x,z);
  assert.equal(opened.size,6);
  for(const [x,z] of plan.visit)walkTo(x,z);
  assert.equal(opened.size,18);
  assert.equal(rooms.size,6);
  assert.equal(court.room,null);
  for(const level of [0,plan.H,plan.H*2])assert.ok(levels.has(level));
  walkTo(0,38.8);walkTo(44,38.8);
  assert.equal(court.level,0);
  assert.equal(court.active,false);
  assert.equal(court.approach(0,1),0);
});

test("酒馆从南面进入，外墙不能穿过，镜头前留空",()=>{
  const [x,z]=p.camp;
  assert.ok(!GrandeCity.inTavern(x,z));
  assert.equal(GrandeCity.inTavern(36,82.84),false);
  assert.equal(GrandeCity.inTavern(36,82.82),true);
  // Also exercise screen-up when the follow camera looks in from the southeast.
  for(let t=z;t>=79;t-=.125)assert.ok(walk(36,t));
  for(let t=z;t>=81;t-=.125)assert.ok(walk(x+(t-z)*Math.tan(p.yaw),t));
  assert.ok(GrandeCity.inTavern(x+(81-z)*Math.tan(p.yaw),81));
  assert.ok(!walk(40,83)&&!walk(33.82,78)&&!walk(47.8,78));
  assert.ok(!p.blocks.some(([u,v])=>Math.abs(u-x)<7&&v>z&&v<z+14));
});

test("两档建筑包的面索引、贴图和运行时读取的字节布局相符",()=>{
  const dir=path.join(base,"assets","city");
  const names=fs.readdirSync(path.join(dir,"light")).filter(n=>n.endsWith(".js")).sort();
  assert.deepEqual(names,fs.readdirSync(path.join(dir,"full")).filter(n=>n.endsWith(".js")).sort());
  const packets={};const ctx=vm.createContext({window:{GuildPackets:packets}});
  for(const file of names){
    const id=file.slice(0,-3);let count=0;
    for(const level of ["light","full"]){
      delete packets[id];
      vm.runInContext(fs.readFileSync(path.join(dir,level,file),"utf8"),ctx);
      const [nv,nt,text]=packets[id],bytes=Buffer.from(text,"base64");
      assert.ok(nv>0&&nv<65536&&nt>count,file);count=nt;
      for(let i=nv*10,end=i+nt*6;i<end;i+=2)
        if(bytes.readUInt16LE(i)>=nv)assert.fail(file+" index overflow");
      // A zero normal renders as a solid black triangle in the lighting pass.
      for(let i=nv*10+nt*6,end=i+nv*3;i<end;i+=3)
        if(!bytes.readUIntLE(i,3))assert.fail(file+" zero normal");
      const webp=bytes.subarray(nv*13+nt*6);
      assert.equal(webp.toString("ascii",0,4),"RIFF",file);
      assert.equal(webp.toString("ascii",8,12),"WEBP",file);
      assert.equal(webp.length,webp.readUInt32LE(4)+8,file);
    }
  }
});

test("九个城外节点有独立目标，跟着任务箭头可以绕过房屋与城墙",()=>{
  const sites=Coast.sites.filter(m=>m.home==="guild");
  assert.equal(sites.length,189);
  assert.equal(sites.filter(m=>m.resource).length,122);
  for(const [x,z,name] of p.places)assert.ok(sites.some(m=>Math.hypot(m.x-origin-x,m.z-z)<13),name);
  const point=([x,z])=>({x:x+origin,z});
  const route=[p.camp,p.pins.informant,p.west,p.pins.herald,p.market,p.stairs,p.rift,[36,80],...p.places,p.camp];
  const follow=(a,b)=>{
    const start={...a};let j=0;
    for(;j<900&&Math.hypot(a.x-b.x,a.z-b.z)>1.7;j++){
      const bend=GrandeCity.waypoint(a,b);
      assert.ok(bend,JSON.stringify({a,b}));
      const u=bend.x-a.x,v=bend.z-a.z,d=Math.hypot(u,v);
      assert.ok(d>0);
      const step=Math.min(1,1.5/d);
      a.x+=u*step;a.z+=v*step;
      assert.ok(Coast.walkable(a.x,a.z),JSON.stringify(a));
    }
    assert.ok(j<900,JSON.stringify({start,b}));
  };
  for(let i=1;i<route.length;i++)follow(point(route[i-1]),point(route[i]));
  for(const m of [...sites,...Coast.waypoints.filter(a=>a.home==="guild"),...Coast.forges.filter(a=>a.home==="guild")])follow(point(p.camp),m);
  assert.ok(GrandeCity.clear(36,89,36,79));
  assert.ok(!GrandeCity.clear(40,89,40,79));
});

test("独立试跑入口落在能看见目标的空地，普通存档不需要指定入口",()=>{
  for(const site of Coast.sites.filter(m=>m.home==="guild")){
    const [x,z]=GrandeCity.approach(site);
    assert.ok(walk(x,z),site.id);
    assert.ok(GrandeCity.clear(x,z,site.x-origin,site.z),site.id);
    const d=Math.hypot(x+origin-site.x,z-site.z);
    assert.ok(d>5&&d<13,site.id);
  }
});

test("穿过暗巷、集市、三段长阶和钟楼，脱战的追兵能绕回出生点",()=>{
  const game=vm.runInContext("Expedition.create()",c),s=game.state,player=s.player;
  const encounters=new Set(),locals=s.mobs.filter(m=>m.site.home==="guild");
  s.running=true;player.inv=600;
  const walkRoute=[[36,79],p.camp,[17,93],[-19,85],[-43,77],[-58,71],[-70,78],[-82,85],p.west,
    [-133,86],[-135,65],[-142,43],[-138,28],[-119,12],[-94,3],p.market,[-37,1],[-3,-9],
    [24,-17],[36,-21],[51,-21],p.stairs,[72,-42],[72,-63],[90,-64],[90,-81],
    [107,-81],[90,-81],[69,-88],[31,-88],[-5,-84],[-32,-84],p.rift];
  for(const [x,z] of walkRoute){
    for(let t=0;t<1200;t++){
      const dx=origin+x-player.x,dz=z-player.z,n=Math.hypot(dx,dz);
      if(n<.22)break;
      s.manual={x:dx/n,z:dz/n};
      game.step(1/60);
      if(t===1199)assert.fail("无法到达 "+[x,z]);
      for(const m of locals)if(m.aggressive){
        if(m.site.leader||m.site.isBoss)encounters.add(m.site.id);
        assert.ok(Coast.walkable(m.x,m.z),m.site.id);
      }
    }
  }
  assert.deepEqual([...encounters],["alley","market","stairs","rift"]);
  s.manual={x:0,z:0};
  for(let i=0;i<900;i++)game.step(1/60);
  for(const m of locals)if(!m.dead&&!m.aggressive){
    assert.equal(m.returning,false,m.site.id);
    assert.ok(Math.hypot(m.x-m.site.x,m.z-m.site.z)<.01,m.site.id);
  }
});

test("各建筑变体均有两档本地构件，所有分件的材质和缩放有效",()=>{
  const kit=vm.runInContext("GuildKit",c);
  const actual=new Set(),packets={};
  for(const name of kit.all){
    const ids=kit.required([name]);
    for(let i=0;i<30;i++)for(const p of kit.layout(name,name==="gate"?30:14,i%2?11:8,9,i)){
      assert.ok(ids.has(p.id),name+" / "+p.id);
      actual.add(p.id);
      assert.ok([p.x,p.y,p.z,p.yaw,p.tint].every(Number.isFinite),p.id);
      assert.ok([p.w,p.h,p.d].every(v=>v>0&&isFinite(v)),p.id);
    }
  }
  assert.deepEqual([...kit.required()].sort(),[...actual].sort());
  const ctx=vm.createContext({window:{GuildPackets:packets}});
  for(const tier of ["full","light"]){
    const folder=path.join(base,"assets","city",tier);
    assert.deepEqual(fs.readdirSync(folder).sort(),[...actual].map(a=>a+".js").sort());
    for(const name of actual){
      vm.runInContext(fs.readFileSync(path.join(folder,name+".js"),"utf8"),ctx);
      assert.equal(packets[name][3],"Pixal3D",name);
    }
    const [vertices,,data]=packets.entry,raw=Buffer.from(data,"base64");
    const arch=kit.layout("gate",30,22.8,8.85).find(piece=>piece.id==="entry");
    let left=-Infinity,right=Infinity;
    for(let i=0;i<vertices;i++){
      if(raw.readUInt16LE(i*6+2)/65535*arch.h>2.6)continue;
      const x=arch.x+arch.w*(raw.readUInt16LE(i*6)/65535-.5);
      if(x<0)left=Math.max(left,x);else right=Math.min(right,x);
    }
    assert.ok(left< -5.84&&right>5.84&&right-left<13.5,tier+" "+[left,right]);
  }
});

test("雷克从酒馆出发，沿路拾取、共鸣、升级并靠普攻与翻滚打完四场战斗",()=>{
  const g=vm.runInContext("Expedition.create()",c),s=g.state,h=s.player;
  assert.equal(g.gm,null);
  assert.deepEqual(Array.from(s.deck),[4]);
  const locals=s.mobs.filter(m=>m.site.home==="guild");
  const path=["supplies-0","supplies-1","supplies-10","patrol-0","supplies-2","patrol-1",
    "supplies-11","patrol-2","supplies-4","alley","supplies-3","supplies-12","patrol-4",
    "supplies-5","patrol-6","lane-g-138","supplies-20","lane-g-775","market","supplies-14","patrol-8","supplies-16",
    "patrol-11","stairs","supplies-18","patrol-12","supplies-9",
    // Revisit the first district once, paying the second charge at each stop.
    "supplies-0","supplies-1","supplies-10","patrol-0","supplies-2","patrol-1","supplies-11","patrol-2","supplies-4",
    "supplies-3","supplies-12","patrol-4","supplies-5","supplies-20","patrol-13","supplies-19","rift"];
  const cleared=new Set();
  let next=0,seed=1;
  const random=vm.runInContext("Math",c),previous=random.random;
  random.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const approach=m=>{
    const clear=GrandeCity.clear(h.x-origin,h.z,m.x-origin,m.z);
    const waypoint=(clear?m:GrandeCity.waypoint(h,m))||m;
    const dx=waypoint.x-h.x,dz=waypoint.z-h.z,d=Math.hypot(dx,dz);
    s.manual=clear&&d<=2.36?{x:0,z:0}:{x:dx/d,z:dz/d};
    const enemy=g.target(3.6);
    const risk=(!enemy?.site.isBoss||!enemy.warn&&enemy.heavyCd>.96)&&s.shots.some(q=>Math.hypot(q.x-h.x,q.z-h.z)<2.5);
    if(!enemy||enemy.site.resource){
      if(!h.rollCd&&risk)g.roll({x:dx,z:dz});
      return;
    }
    const swing=enemy.action;
    const strike=swing?.pending&&!enemy.site.ranged&&swing.at+swing.duration-s.time<.115;
    const area=enemy.warn&&enemy.windup<.11;
    if(!h.rollCd&&!h.roll&&(strike||area||risk))g.roll({x:enemy.x-h.x,z:enemy.z-h.z});
    if(h.roll||h.shotCd<=.29||s.time<=next||h.swing?.pending)return;
    for(const i of [3,1,4,5]){
      if(i===3&&(h.barrierTime>1||s.orbs.length<7&&(enemy.broken||h.hp>g.stats().maxHp*.9)))continue;
      if(i===4&&(h.barrierTime>2||enemy.red>15&&!enemy.broken))continue;
      if(g.begin(i)){g.cast(enemy.x,enemy.z);next=s.time+.52;break;}
    }
  };
  try{
    s.running=true;
    for(const id of path){
      const target=locals.find(m=>m.site.id===id);
      // Cross the clocktower approach at high HP. Cutting across to the last
      // crystal can put the pursuer in range before that pickup is collected.
      const rest=["supplies-19","market","stairs","rift"].includes(id) ? .88 : ["supplies-3","supplies-14","supplies-18"].includes(id) ? .65 : 0;
      if(h.hp<rest*g.stats().maxHp){
        const wait=t=>{s.manual={x:0,z:0};for(let j=0;j<Math.round(t*60);j++)g.step(1/60);};
        wait(7);
        if(g.teleport("tavern")){
          wait(.5);
          const [x,z]=Coast.warps.guild;
          for(let j=0;j<40&&Math.hypot(x-h.x,z-h.z)>1;j++){
            s.manual={x:(x-h.x)/4,z:(z-h.z)/4};g.step(1/60);
          }
          wait(7);
        }
      }
      // Only revisit a cooling stop if the walk takes longer than the remaining cooldown.
      const onRoute=()=>target.remaining&&s.cooldowns[id]>s.time&&
        s.cooldowns[id]-s.time<(Math.hypot(h.x-target.x,h.z-target.z)-2.4)/g.stats().moveSpeed;
      for(let j=0;j<7200&&(!target.dead||target.awaitClear||onRoute())&&!s.deaths;j++){
        const pursuer=locals.find(m=>m.aggressive&&m!==target&&!m.dead&&Math.hypot(m.x-h.x,m.z-h.z)<5);
        approach(pursuer||target.group?.find(b=>!b.dead)||target);
        g.step(1/60);
        for(const m of locals)if((m.site.isBoss||m.site.leader)&&m.dead)cleared.add(m.site.id);
      }
      assert.equal(s.deaths,0,id);
      assert.ok(target.dead&&!target.awaitClear,id);
      if(!target.site.isBoss&&!target.site.leader)continue;
      const pickups=()=>s.drops.filter(d=>d.source===id&&d.kind);
      assert.ok(pickups().length>0);
      for(let j=0;j<900&&pickups().length;j++){
        const a=pickups()[0],dx=a.x-h.x,dz=a.z-h.z,d=Math.hypot(dx,dz);
        s.manual=d>1.5?{x:dx/d,z:dz/d}:{x:0,z:0};g.step(1/60);
      }
      assert.equal(pickups().length,0,id);
      if(target.site.unlockSkill!=null)assert.ok(g.resonate(target.site.unlockSkill),id);
      // Invest only the actual loot from this route. No GM flags or seeded inventory.
      for(const i of [4,3,1])while(g.upgradeCard(i))assert.ok(g.cardInfo(i).level<=10);
    }
    const returnStops=path.filter((id,index)=>path.indexOf(id)!==index);
    assert.ok(returnStops.filter(id=>s.defeated[id]>=2).length>=13);
    assert.deepEqual([...cleared],["alley","market","stairs","rift"]);
    assert.deepEqual(Array.from(s.deck),[4,3,1,5]);
    assert.ok(g.cardInfo(3).level>=3&&g.cardInfo(1).level>=2);
  }finally{random.random=previous;}
});
