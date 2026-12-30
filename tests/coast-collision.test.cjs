"use strict";

const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {createHash}=require("node:crypto");

function load(c,...names){
  for(const name of names){
    const file=path.join(__dirname,"../coast",name+".js");
    vm.runInContext(fs.readFileSync(file,"utf8"),c,{filename:file});
  }
}

function start(mode){
  const c=vm.createContext({Math,URL,URLSearchParams,location:{search:"?hero=knibbs"},
    document:{write(){}},localStorage:{getItem(){return null;}}});
  c.window=c.self=c;
  if(mode!=="classic"){
    load(c,"platform","config/tables-data","config/table-codec");
    if(mode==="atlas")load(c,"world","region-entry","plorant","north-ebisdo");
    load(c,"grande","guild-kit","guild-frontier","guild-guide","guild");
  }
  load(c,"chart");
  return {c,chart:vm.runInContext("Coast",c)};
}

// The cottage clears the first firing lane and rocks leave all spawn flanks
// free. Round the surveyed metres to tolerate math-library differences.
function digest(rows){
  const data=JSON.stringify(rows,(_,v)=>typeof v==="number"?Math.round(v*1e6):v);
  return createHash("sha256").update(data).digest("hex");
}
for(const [mode,count,expected] of [
  ["classic",337,"75f7cf6c607a9c001351265105628e66edab5076fdd716e27cda9bd1a0b16110"],
  ["campaign",454,"a09de6ae379577ab91130b88c83ba3f693c11b986c6db22928a9fb8e9b9375d0"],
  ["atlas",449,"2806740f11c71998016c6a833162504bf4672ca99cd85461e0cc399357eaa778"]
]){
  test(mode+" · 无头地图在加载美术前已有当前路线的全部碰撞体",()=>{
    const {chart}=start(mode);
    // Changing a shore must not reshuffle a single existing island rock.
    // The only additional entries belong to actual roadside trees or crags.
    const verge=chart.bridges.flatMap(b=>b.verge||[]);
    assert.equal(verge.length,{classic:0,campaign:28,atlas:84}[mode]);
    assert.equal(chart.obstacles.length,count+verge.length);
    assert.equal(digest(chart.obstacles.slice(0,count)),expected);
    assert.equal(digest(chart.obstacles.slice(count)),digest(verge.map(p=>[p.x,p.z,p.radius])));
    for(const [x,z] of chart.obstacles)assert.equal(chart.walkable(x,z),false);
    assert.equal(chart.walkable(chart.spawn.x,chart.spawn.z),true);
  });
}

test("南埃比斯度四处弃石沿用原碰撞和散布，风车高坡只留下可采晶簇",()=>{
  const {Coast:c,ctx}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  const {landmarks,scatter,pavingSeed}=c.layout.port;
  assert.ok(![...landmarks,...scatter].some(p=>p.key==="crystal"));
  assert.equal(pavingSeed,1004192638);
  const old=[[-263.187108,182.595305,.9],[-256,176,.65],[-273,176,.805],[-33.99945,180.074409,.885]];
  for(const [x,z,r] of old){
    const p=landmarks.find(o=>o.key==="crag"&&Math.hypot(o.x-x,o.z-z)<1e-5);
    assert.ok(p);
    assert.ok(Math.abs(1.12*p.scale-r)<1e-6);
    assert.equal(c.obstacles.find(([u,v])=>u===p.x&&v===p.z)?.[2],r);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,open=d=>c.walkable(p.x+d*Math.cos(a),p.z+d*Math.sin(a));
      assert.ok(!open(r-.015)&&open(r+.015));
    }
  }
  assert.ok(c.walkable(-260,183));
  const ore=c.sites.filter(s=>s.home==="port"&&s.resource&&s.kind==="crystal");
  assert.equal(ore.length,33);
  for(const id of ["vein-mill","vein-wheat"]){
    const s=ore.find(site=>site.id===id),{at,reward:[loot,amount]}=ctx.GrandeRoutes.coast[id];
    const port=c.byId.get("port");
    assert.deepEqual([s.x,s.z],[port.x+at[0],port.z+at[1]]);
    assert.deepEqual([s.role,s.hp,s.loot,s.amount,s.charges,s.respawn],["harvest",150,loot,amount,2,300]);
  }
});

function protectIndex(chart){
  const {x,z}=chart.spawn;
  chart.addObstacle(x,z,.22);
  const last=chart.obstacles.at(-1),before=digest(chart.obstacles);
  chart.clearObstacles=chart.addObstacle=()=>assert.fail("绘制不能修改游戏碰撞");
  return ()=>{
    assert.equal(digest(chart.obstacles),before);
    assert.equal(chart.obstacles.at(-1),last);
    assert.equal(chart.walkable(x,z),false);
  };
}

test("长明渡街屋四角随房屋旋转，门前和房外仍能通行，墙内旧换人位置回营",()=>{
  const storage=new Map();
  const {Coast:chart,Expedition,GrandeWorld}=require("./helpers/campaign.cjs")({hero:"knibbs",storage});
  const houses=chart.layout.port.landmarks.filter(p=>p.model==="chartHouse");
  const point=(p,u,v)=>{
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    return [p.x+p.scale*(u*c+v*s),p.z+p.scale*(v*c-u*s)];
  };
  assert.ok(houses.length>2);
  for(const p of houses){
    const {w,d,apron}=chart.homes.lot(p).spec;
    for(const side of [-1,1])for(const front of [-1,1]){
      const corner=point(p,(w-.04)*side,(d-.03)*front);
      assert.equal(chart.walkable(...corner),false);
    }
    assert.ok(chart.walkable(...point(p,0,apron)));
  }
  const restore=([x,z])=>{
    const handoff={hero:"knibbs",zone:"port",x,z};
    storage.set(GrandeWorld.worldSlot(),JSON.stringify({campaignLedger:1,version:9,currentHero:"knibbs",camp:"port",handoff}));
    const player=Expedition.create().state.player;
    assert.ok(chart.walkable(player.x,player.z));
    return [player.x,player.z];
  };
  const house=houses[0],{w,d,apron}=chart.homes.lot(house).spec;
  const outside=point(house,0,apron+.28);
  assert.deepEqual(restore(point(house,w-.08,d-.04)),Array.from(chart.warps.port));
  assert.deepEqual(restore(outside),outside);
});

test("尼布斯朝采集点走时沿斜墙绕过后角，全程在墙外，松手即停",()=>{
  const {Coast,Expedition}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  const g=Expedition.create(),p=g.state.player;
  // The merchant's rear wall is at an angle to the route to the beech.
  const h=Coast.homes.list.find(a=>a.harbor&&a.variant===1);
  Object.assign(p,Coast.homes.world(h,h.spec.w-.76,-h.spec.d-.56));
  assert.ok(Coast.walkable(p.x,p.z));
  const target=Coast.bySite.get("harvest-4");
  g.state.manual={x:target.x-p.x,z:target.z-p.z};
  for(let frame=0;frame<14;frame++){
    g.step(1/60);
    assert.ok(Coast.walkable(p.x,p.z));
  }
  assert.ok(Coast.homes.local(h,p.x,p.z).u>h.spec.w+.4);
  const stop=[p.x,p.z];
  g.state.manual={x:0,z:0};
  for(let frame=0;frame<6;frame++)g.step(1/60);
  assert.deepEqual([p.x,p.z],stop);
});

test("离线主线程绘制沿用布局并保留运行时添加的障碍",async()=>{
  const {c,chart}=start("classic"),verify=protectIndex(chart);
  load(c,"model","scenery");
  const scene=await c.prepareScenery();
  verify();
  assert.ok(!scene.props.some(p=>p.zone==="port"&&p.key==="crystal"));
  assert.equal(digest(scene.props.map(p=>[p.key,p.x,p.y,p.z,p.yaw,p.scale,p.model,p.detail])),
    "08d531676b4a93b5c00be69e45bdf1146a18d93e33fcca2a2da513dc9eb6efac");
});

test("工作线程失败且降级为空场景时，地图碰撞仍然完整",async()=>{
  const {c,chart}=start("campaign"),verify=protectIndex(chart);
  load(c,"model","scenery");
  let fallback=false;
  c.Blob=Blob;
  c.Worker=class{
    postMessage(){this.onerror({preventDefault(){},message:"worker unavailable"});}
    terminate(){}
  };
  c.console={warn(message,error){assert.equal(error.message,"worker unavailable");}};
  vm.runInContext("CoastArt",c).landscape=()=>{
    fallback=true;
    return {groups:[],props:[],guides:[]};
  };
  await c.prepareScenery();
  assert.ok(fallback);
  verify();
});

test("工作线程执行真实离线脚本，只传回场景，等待期间的碰撞变化仍然有效",async()=>{
  const {c,chart}=start("atlas");
  load(c,"model","scenery");
  // Run the blob in its own realm. Delay its reply until gameplay has changed.
  let deliver,terminated=false;
  c.console={warn(message,error){throw error;}};
  c.Blob=Blob;
  c.URL={createObjectURL:blob=>blob,revokeObjectURL(){}};
  c.Worker=class{
    constructor(blob){this.source=blob.text();}
    postMessage(request){
      const data=structuredClone(request);
      deliver=async()=>{
        const worker=vm.createContext({Math,URLSearchParams,postMessage:(result,transfers)=>{
          assert.deepEqual(Object.keys(result),["landscape"]);
          assert.ok(transfers.length>0);
          this.onmessage({data:result});
        }});
        worker.self=worker;
        vm.runInContext(await this.source,worker);
        worker.onmessage({data});
      };
    }
    terminate(){terminated=true;}
  };
  const pending=c.prepareScenery(),verify=protectIndex(chart);
  await deliver();
  const scene=await pending;
  verify();
  assert.ok(terminated);
  assert.ok(!scene.props.some(p=>p.zone==="port"&&p.key==="crystal"));
  assert.ok(scene.props.some(p=>p.zone==="star"&&p.key==="crystal"));
  // The eight-metre grade into the college changes only the heights of
  // five thrift clumps. Pin the entire previous scatter independently of Y.
  assert.equal(scene.props.length,4166);
  assert.equal(digest(scene.props.map(p=>[p.key,p.x,p.z,p.yaw,p.scale,p.model,p.detail])),
    "5bbf1f93c16d6ba96857a4c24884df75ce2e1106a0580b8100c8fc5580bbd09d");
  const heights=[17.251824,17.319945,17.122308,17.279555,17.050470];
  for(const [i,y] of heights.entries()){
    const p=scene.props[4161+i],hit=chart.deck(p.x,p.z);
    assert.equal(p.key,"thrift");
    assert.equal(hit?.b.to,"plorant");
    assert.ok((1-hit.t)*hit.b.length<8);
    assert.ok(Math.abs(p.y-y)<1e-6);
    // Worker placements use the forward sweep. Inverting a curved cross
    // section on the main thread should recover the same bed within 1 mm.
    assert.ok(Math.abs(p.y-chart.floor(p.x,p.z))<.001);
  }
  assert.equal(digest(scene.props.map(p=>[p.key,p.x,p.y,p.z,p.yaw,p.scale,p.model,p.detail])),
    "a2404e2e6f8d0f49d440b3b3300b6a719e991fc53326916a00674e042cd6fe97");
});
