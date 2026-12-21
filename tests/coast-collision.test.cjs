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
