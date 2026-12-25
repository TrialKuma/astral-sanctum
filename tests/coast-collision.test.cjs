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
  ["classic",337,"799e70334acaf68db419950271c845ad71c5c9464a6ec5b5140f6e622539f7b0"],
  ["campaign",454,"5bcbd069691b515506c05a6bf1adf091e976a69dcf327692f8689b82918826a6"],
  ["atlas",449,"0601e7fa25149e4c7759d40304d5afbbffbd0c548c8bb0358ec2d663ae1d380c"]
]){
  test(mode+" · 无头地图在加载美术前已有当前路线的全部碰撞体",()=>{
    const {chart}=start(mode);
    assert.equal(chart.obstacles.length,count);
    assert.equal(digest(chart.obstacles),expected);
    for(const [x,z] of chart.obstacles)assert.equal(chart.walkable(x,z),false);
    assert.equal(chart.walkable(chart.spawn.x,chart.spawn.z),true);
  });
}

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
    for(const side of [-1,1])for(const front of [-1,1]){
      const corner=point(p,3.24*side,2.21*front);
      assert.equal(chart.walkable(...corner),false);
    }
    assert.ok(chart.walkable(...point(p,0,3.22)));
  }
  const restore=([x,z])=>{
    const handoff={hero:"knibbs",zone:"port",x,z};
    storage.set(GrandeWorld.worldSlot(),JSON.stringify({campaignLedger:1,version:9,currentHero:"knibbs",camp:"port",handoff}));
    const player=Expedition.create().state.player;
    assert.ok(chart.walkable(player.x,player.z));
    return [player.x,player.z];
  };
  const house=houses.find(p=>p.scale===.78),outside=point(house,0,3.5);
  assert.deepEqual(restore(point(house,3.2,2.2)),Array.from(chart.warps.port));
  assert.deepEqual(restore(outside),outside);
});

test("尼布斯朝采集点走时沿斜墙绕过后角，全程在墙外，松手即停",()=>{
  const {Coast,Expedition}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  const g=Expedition.create(),p=g.state.player;
  const h=Coast.layout.port.landmarks.find(q=>q.model==="chartHouse");
  const c=Math.cos(h.yaw),s=Math.sin(h.yaw);
  p.x=h.x+h.scale*(2.6*c-2.48*s);
  p.z=h.z+h.scale*(-2.48*c-2.6*s);
  const target=Coast.bySite.get("harvest-4");
  g.state.manual={x:target.x-p.x,z:target.z-p.z};
  for(let frame=0;frame<14;frame++){
    g.step(1/60);
    assert.ok(Coast.walkable(p.x,p.z));
  }
  assert.ok((p.x-h.x)*c-(p.z-h.z)*s>3.36*h.scale);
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
  assert.equal(digest(scene.props.map(p=>[p.key,p.x,p.y,p.z,p.yaw,p.scale,p.model,p.detail])),
    "362102e949fbfb4328f12e0ee813f51fc46c90400e2ba56ffb7fe061d179f879");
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
  assert.equal(digest(scene.props.map(p=>[p.key,p.x,p.y,p.z,p.yaw,p.scale,p.model,p.detail])),
    "aa272e329275878fecbeb85d22238a32a9d1c2d3f9364c6f8e80d0bb64ba58c6");
});
