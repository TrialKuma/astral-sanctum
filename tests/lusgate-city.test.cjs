"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const boot=require("./helpers/campaign.cjs");
const V=require("../coast/lusgate/walk.js"),T=require("../coast/lusgate/tour.js");
const land=V.terrain,H=land.houses.byId;

function finish(w,max=5300){
  for(let i=0;i<max&&w.mode;i++)w.advance(1/30);
  assert.equal(w.mode,"","未抵达目的地");
}
function atDoor(w,h,d,field=land){
  const spot=d.at(1.86),start=field.sample(spot.x,spot.z);
  const id=h.index+"/"+d.index;
  assert.ok(start,"门前被堵 "+id);
  for(const side of [-1.18,1.18]){
    assert.ok(field.clear(spot.x+h.c*side,spot.z-h.s*side,spot.x,spot.z),"门前转身空间不足 "+id);
  }
  Object.assign(w.p,start,spot,{on:false,camY:start.y});
  assert.equal(w.door?.home?.index,h.index,id);
  assert.equal(w.door?.index,d.index,id);
  assert.ok(w.visit(),id);finish(w,135);
  assert.equal(w.home?.index,h.index,id);
  assert.ok((h.local(w.p.x,w.p.z).v-d.v)*h.sz<-.93,id);
}

test("卢斯盖特每扇门都有通路，可由实测门槛进入，使用家具再穿过相邻出口",()=>{
  assert.equal(H.length,100);
  assert.equal(new Set(H.map(h=>h.index)).size,H.length);
  for(const h of H)assert.equal(land.houses.get(h.index),h);
  const roles=new Set(),spawn=V.start.road;
  for(const h of H){
    roles.add(h.role);
    for(const door of h.doors){
      const w=V.world(),loc=door.at(1.86),id=h.index+"/"+door.index;
      assert.ok(land.route(spawn[0],spawn[2],loc.x,loc.z),"与主路隔断 "+id);
      atDoor(w,h,door);
      for(const piece of h.pieces){
        if(!piece.action)continue;
        assert.ok(w.toFitting(piece),id+" "+piece.action);
        finish(w,420);
        assert.equal(w.fitting?.action,piece.action,id);
        assert.ok(w.fitting===piece,id);
      }
      const exit=h.doors[(door.index+1)%h.doors.length];
      assert.ok(w.leaveHome(exit.index),id);
      finish(w,600);assert.ok(!w.home,id);
      const expected=exit.at(1.68);
      assert.ok(Math.hypot(w.p.x-expected.x,w.p.z-expected.z)<.08,id);
    }
  }
  for(const key of ["home","hall","saddler","charts"])assert.ok(roles.has(key));
});

test("老城保留原房号和工坊身份，旧房内的交接坐标可在草坡原地恢复",()=>{
  const {Coast,GrandeWorld}=boot({hero:"knibbs"}),region=GrandeWorld.get("lusgate");
  const player={x:region.x,z:region.z+8},arch=region.bindMovement(player,Coast);
  const parcels=land.houses;
  for(const [id,role] of [[0,"charts"],[3,"saddler"],[9,"saddler"],[13,"charts"],[196,"hall"]])
    assert.equal(parcels.get(id).role,role);
  // These were valid indoor positions in the former west, upper, east
  // and pasture rows. The campaign restores a handoff by world position.
  for(const [id,x,z] of [[133,-54.98085142,39.83748371],[134,-41.5789,38.8031],[33,55.437622,-51.396244],
    [140,99.7811,40.5556],[176,158.851456,85.381378],[188,79.3091,122.0804]]){
    assert.equal(parcels.get(id),undefined);
    player.x=region.x+x;player.z=region.z+z;arch.settle();
    assert.ok(arch.outside);
    assert.ok(Math.hypot(arch.world.p.x-x,arch.world.p.z-z)<1e-6);
    assert.ok(Coast.walkable(player.x,player.z));
    assert.ok(land.route(x,z,...region.camp));
  }
});

test("按需载入的街道与本页测绘逐门对齐，旧页引水廊人家仍有外墙、基座与门阶",()=>{
  const folder=path.resolve(__dirname,"../coast/lusgate"),read=k=>require(path.join(folder,k+".js"));
  const civic=read("civic"),survey=read("survey"),layout=read("layout"),w={};
  vm.runInNewContext(fs.readFileSync(path.join(folder,"town.js"),"utf8"),{window:w});
  const build=(data,town=w.LusgateTown)=>civic.build(town,w.LusgateLanes,layout,read("bridle"),read("streets"),data);
  const active=build(survey);
  assert.deepEqual(active.homes,survey.homes);
  assert.deepEqual(active.rows,build(null).rows);
  function verify(pack,houses){
    const facades=pack.rows.filter(([k])=>civic.family[k]||k==="lu-hall");
    assert.equal(facades.length,houses.length);
    const plates=pack.rows.filter(([k,,band])=>k==="podium"&&band.startsWith("block_"));
    assert.equal(plates.length,houses.length-1);
    const steps=pack.rows.filter(([k,,band])=>k==="tread"&&band.includes("stoop:"));
    for(const h of houses){
      const here=([,m])=>Math.hypot(m[3]-h.x,m[11]-h.z)<1e-4;
      const model=facades.filter(here);
      assert.equal(model.length,1,h.name);
      const [k,m]=model[0];
      assert.equal(civic.family[k]||"hall",h.type);
      if(h.type!=="hall")assert.equal(plates.filter(here).length,1,h.name);
      for(const d of h.doors){
        const key=h.index+"/"+d.index;
        const x=m[3]+d.u*m[0]+d.v*m[2],z=m[11]+d.u*m[8]+d.v*m[10];
        assert.ok(Math.hypot(x-d.x,z-d.z,m[7]+m[5]*d.l-d.cap)<1e-4,key);
        for(const t of d.steps){
          const spot=d.at(t.run);
          assert.ok(steps.some(([,p])=>Math.hypot(p[3]-spot.x,p[7]-t.top,p[11]-spot.z)<1e-4),key);
        }
      }
    }
  }
  verify(active,H);
  // This retired plot was already loaded by the player before a later
  // visit fetched a street pack without the matching exterior.
  const old=["town",-53.3589,.663347,37.9968,-.0793,1.0287,1.085,1.1376,133];
  const podium=[old[1],old[3],5.30849,.42185,-.291,3.6619,.66735,0,0,3];
  const data={homes:[...survey.homes.slice(0,-1),old,survey.homes.at(-1)],floors:[...survey.floors,podium]};
  const mixed=build(data),legacy=read("homes").create(data.homes);
  verify(mixed,legacy.byId);
  // The opposite combination must leave the vacated grass walkable.
  const stale=[...w.LusgateTown,["backs",...old.slice(1,8),"block_-2_1",133],
    ["podium",old[1],podium[6],old[3],old[4],2.13,7.096774,1.4694,"block_-2_1"]];
  const fresh=build(survey,stale);
  verify(fresh,H);
  assert.deepEqual(fresh.homes,survey.homes);
  for(const d of legacy.get(133).doors){
    const start=d.at(2.15),end=d.at(-4.3),w=V.world();
    Object.assign(w.p,land.sample(start.x,start.z),start,{on:false});
    assert.equal(w.door,null);
    assert.ok(Math.abs(w.move(end.x-start.x,end.z-start.z,1)-6.45)<1e-5);
    assert.equal(w.p.kind,"meadow");
    assert.equal(w.home,null);
  }
});

function start(options={}){
  const {Expedition,ctx,storage}=boot(options),g=Expedition.create();
  assert.ok(g.zone()==="lusgate"||g.warpToZone("lusgate"));
  const w=g.state.arch.world;
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,"../coast/controllers/lusgate.js"),"utf8"),ctx);
  return {g,w,s:g.state,t:ctx.LusgateTour,field:ctx.SunWalk.terrain,storage,
    landing:()=>ctx.archLanding(w,true,g)};
}
function nearPiece(data,h,act){
  const {field,w}=data;atDoor(w,h,h.doors[0],field);
  const piece=h.pieces.find(a=>a.action===act);
  assert.ok(piece&&w.toFitting(piece));
  finish(w,300);assert.ok(w.fitting===piece);
  return piece;
}

test("巡路图可先探索再接触地图桌，四印永久记录且只能在守望厅交回一次",()=>{
  const x=start(),{g,w,t,s,field,storage}=x;
  const byRole=key=>field.houses.byId.find(h=>h.role===key),hall=byRole("hall");
  const table=nearPiece(x,hall,"chart");
  assert.equal(t.use(g,w,hall,table),false);
  assert.ok(w.leaveHome(0));finish(w);
  assert.equal(t.impression(g,w,t.seals[2]),false);
  for(const q of t.seals){
    const dest=w.locations.find(d=>d.seal===q);
    assert.ok(w.travel(dest));finish(w);
    assert.ok(t.impression(g,w,q));assert.equal(t.impression(g,w,q),false);
  }
  assert.ok(t.complete(s));
  assert.ok(w.descend());finish(w);
  const charts=byRole("charts");
  assert.equal(t.use(g,w,charts,nearPiece(x,charts,"chart")),false);
  assert.ok(!s.worldEvents[t.reward]);
  nearPiece(x,hall,"chart");
  const records=[],book={loot:(label,items)=>records.push([label,items])};
  assert.ok(t.use(g,w,hall,table,book));
  assert.equal(t.use(g,w,hall,table,book),false);
  assert.equal(records.length,1);assert.equal(records[0][1].scroll,1);
  const loaded=start({storage});
  assert.ok(loaded.t.complete(loaded.s));
  assert.ok(loaded.s.worldEvents[t.reward]);
});

test("两间鞍具工坊各发一次补给，不能隔墙使用，重载保留领取记录",()=>{
  const x=start(),{g,w,t,s,field,storage}=x;
  const shops=field.houses.byId.filter(q=>q.role==="saddler");
  assert.equal(new Set(shops.map(t.supply)).size,2);
  for(const h of shops){
    const tools=h.pieces.find(p=>p.action==="tools");
    assert.equal(t.use(g,w,h,tools),false);nearPiece(x,h,"tools");
    assert.ok(t.use(g,w,h,tools));assert.equal(t.use(g,w,h,tools),false);
    assert.ok(w.leaveHome(0));finish(w);
  }
  const loaded=start({storage});
  for(const h of shops)assert.ok(loaded.s.worldEvents[t.supply(h)]);
});

test("经过全城每扇门不提供进出操作，不抢街道交互，室内功能只跟随实际可用的家具",()=>{
  const x=start(),{w,field,landing}=x;
  for(const h of field.houses.byId)for(const d of h.doors){
    const p=d.at(1.86);
    Object.assign(w.p,field.sample(p.x,p.z),p,{on:false,home:null});
    assert.equal(w.door,d);
    const a=landing();
    assert.doesNotMatch(a.prompt,/进入|屋内|出门|选择出口/);
    assert.ok(!a.choices.some(c=>c.mark==="进"||c.mark==="出"));
    if(!a.prompt)assert.equal(a.priority,false);
  }
  for(const role of ["hall","charts","saddler"]){
    const h=field.houses.byId.find(q=>q.role===role);
    nearPiece(x,h,role==="saddler"?"tools":"chart");
    const a=landing();
    assert.equal(a.prompt,role==="saddler"?"领取工坊补给":"查看地图桌");
    assert.equal(a.priority,true);
    assert.ok(a.choices.length&&!a.choices.some(c=>c.mark==="出"));
    assert.ok(w.leaveHome(0));finish(w);
  }
});

test("民宅床柜只作陈设，门内和床边均无交互，可从另一侧离开",()=>{
  const {g,w,s,t,field,landing}=start(),homes=field.houses.byId.filter(h=>h.role==="home");
  assert.equal(homes.length,89);
  for(const h of homes){
    assert.ok(h.pieces.some(q=>q.model==="lu-bed"));
    assert.ok(h.pieces.some(q=>q.model==="lu-dresser"));
    assert.ok(!h.pieces.some(q=>q.action));
  }
  const h=field.houses.get(6);
  atDoor(w,h,h.doors[0],field);
  assert.equal(landing().prompt,"");
  assert.equal(landing().priority,false);
  assert.equal(landing().choices.length,0);
  s.player.hp=10;
  const points=[{x:-3,z:56},...h.pieces.filter(q=>q.model==="lu-bed"||q.model==="lu-dresser")
    .map(q=>h.toWorld(q.x/h.sx,(q.z+q.d+.61)/h.sz))];
  for(const point of points){
    const hit=field.houses.locate(point.x,point.z);
    assert.equal(hit?.home,h.index);
    Object.assign(w.p,point,hit);
    assert.equal(landing().prompt,"");
    assert.equal(w.fitting,null);
    for(const piece of h.pieces){
      assert.equal(w.toFitting(piece),false);
      assert.equal(t.use(g,w,h,piece),false);
      assert.equal(s.player.hp,10);
    }
    assert.equal(landing().choices.length,0);
  }
  assert.ok(w.leaveHome(1));finish(w);
  assert.equal(w.home,null);
  assert.equal(w.door?.index,1);
});

test("七匹马都可从街面靠近，喂食要对准马头、远离战斗并等待上次动作完成",()=>{
  const {g,w,s,t,field,landing}=start();
  assert.equal(t.horses.length,7);
  for(const q of t.horses){
    let found=false;
    for(let j=0;j<48&&!found;j++){
      const phi=j*Math.PI/24,x=q.u+1.15*Math.cos(phi),z=q.v+1.15*Math.sin(phi);
      const on=field.sample(x,z);
      if(!on||!field.route(V.start.road[0],V.start.road[2],x,z))continue;
      Object.assign(w.p,on,{x,z,camY:on.y,speed:0});
      found=t.muzzle(w.p)===q&&landing().prompt==="喂马 · 蓝草";
    }
    assert.ok(found,q.x+" / "+q.z);
    const next=landing();
    assert.ok(next.priority);
    assert.equal(t.feed(g,w,t.horses.find(r=>r!==q)),false);
    s.aim={};assert.equal(next.choices[0].run(),false);s.aim=null;
    assert.ok(next.choices[0].run());
    assert.equal(w.feed.x,q.x);assert.equal(w.feed.z,q.z);
    assert.ok(!t.feed(g,w,q));assert.notEqual(landing().prompt,"喂马 · 蓝草");
    s.time+=2.81;
  }
});

test("上城钟亭从马场可达，敲钟从摆锤到发声只触发一次，不能离场操作",()=>{
  const {g,w,s,t,landing}=start();
  assert.ok(!t.ring(g,w));
  assert.ok(w.travel(w.locations.find(q=>q.id==="chime")));finish(w);
  const page=landing();
  assert.equal(page.prompt,"敲响铜钟");
  assert.ok(!t.ring({state:s,inCombat:()=>true},w));
  assert.ok(page.choices[0].run());
  assert.equal(landing().prompt,"钟声回荡");
  assert.ok(!t.ring(g,w));
  const effects=s.effects.filter(e=>e.kind==="belfry");
  assert.equal(effects.length,1);
  assert.ok(effects[0].delay>0&&effects[0].delay<effects[0].life);
  s.time+=1.38;assert.ok(t.ring(g,w));
  assert.ok(w.travel(w.locations.find(q=>q.id==="spring")));finish(w);
  s.time+=2;assert.ok(!page.choices[0].run());
});

test("街坊沿可通行地面往返，玩家靠近停步、让路并指向存在的街区",()=>{
  const {w,field,t,landing}=start();
  const list=w.walkers,far={x:900,z:900};
  assert.ok(list.length>=7);
  const n=t.walkers;
  const directions=list.map(()=>new Set());
  for(let step=0;step<960;step++){
    t.updateLocals(list,far,.09,field);
    for(const q of list){
      assert.ok(field.sample(q.x,q.z),n[q.index].name);
      if(q.motion>.9)directions[q.index].add(Math.cos(q.yaw-n[q.index].yaw)>0);
    }
  }
  for(const q of list){
    const guide=n[q.index],x=q.x,z=q.z;
    assert.equal(directions[q.index].size,2);
    const ground=field.sample(x,z);
    Object.assign(w.p,ground,{x,z,on:false,camY:ground.y});
    const clock=q.clock;
    for(let i=0;i<60;i++)t.updateLocals(list,w.p,1/60,field);
    assert.equal(q.clock,clock);
    assert.ok(Math.abs(q.step)>.50&&Math.abs(q.step)<.96);
    assert.ok(field.clear(x,z,q.x,q.z));
    assert.equal(t.regular(w,field),guide);
    const page=landing();
    assert.equal(page.prompt,"问路 · "+guide.name);
    for(const id of guide.stops){
      const dest=w.locations.find(d=>d.id===id);
      assert.ok(dest&&page.choices.some(a=>a.label==="去"+dest.name));
    }
    t.updateLocals(list,far,.1,field);assert.ok(q.clock>clock);
  }
});

test("引路图预览从真实房门出街、沿马道登高，不中断当前行程",()=>{
  const w=V.world(),h=H.find(h=>h?.role==="charts");
  const watch=w.locations.find(q=>q.seal?.high),other=w.locations.find(q=>q.id==="shop");
  atDoor(w,h,h.doors[0]);
  const before={...w.p};
  const exits=w.locations.map(d=>w.preview(d));
  assert.deepEqual(w.p,before);
  assert.equal(w.mode,"");assert.ok(!w.target);
  for(const [i,path] of exits.entries()){
    const d=w.locations[i],end=path.at(-1);
    assert.ok(path.some(p=>h.doors.some(a=>Math.hypot(a.x-p.x,a.z-p.z)<.001)),d.name);
    assert.ok(Math.hypot(end.x-d.x,end.z-d.z)<.001,d.name);
    assert.ok(path.every(p=>Number.isFinite(p.x+p.z)));
    if(d===watch)assert.ok(path.some(p=>p.y>45&&p.y<70));
  }
  assert.equal(w.preview({...watch}),null);
  assert.ok(w.travel(watch));
  const next=w.next;
  w.preview(other);
  assert.equal(w.next,next);assert.equal(w.target,watch);
  finish(w,9000);assert.equal(w.p.kind,"top");
  assert.ok(Math.hypot(w.p.x-watch.x,w.p.z-watch.z)<.05);
});
