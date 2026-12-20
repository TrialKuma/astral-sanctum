"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const c={console,performance,URL,TextDecoder,TextEncoder,AbortController,AbortSignal,Grande:{guildX:700}};
c.window=c.self=c;vm.createContext(c);
for(const file of ["vendor/three.file.min","coast/meridian/plan","coast/meridian/court","coast/meridian/craft","coast/meridian/guild-view"])
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,"..",file+".js"),"utf8"),c,{filename:file});
const {RiftFileThree:T,MeridianCourt:site}=c;

test("天衡院 · 同一墙面共用剖切轴，压顶在门洞处断开",()=>{
  const b=c.meridianCraft(T,true,true).batch();
  b.frame(18,0,0,Math.PI/2,()=>{
    b.wallPlane("x");
    b.block(0,0,0,6,6.4,.68,0xffffff);
    b.coping(6,0,.68,true,false);
    b.wallPlane(null);
  });
  b.frame(0,4.17,12,0,()=>{
    b.wallPlane("z");
    b.coping(4.6,4.17);
    b.wallPlane(null);
  });
  const group=b.end(new T.Group(),"wall"),tags=new Set(),corner=new Set();
  for(const {geometry:g} of group.children){
    const anchor=g.getAttribute("meridianPivot"),p=g.getAttribute("position");
    assert.equal(anchor.count,p.count);
    for(let j=0;j<p.count;j++){
      const kind=anchor.getX(j);
      tags.add(kind);
      if(kind%2)assert.equal(anchor.getY(j),18);
      else assert.equal(anchor.getW(j),12);
      if(kind===5&&p.getY(j)>5.59&&p.getZ(j)>0)
        corner.add([p.getX(j).toFixed(2),p.getZ(j).toFixed(2)].join(","));
    }
  }
  assert.deepEqual([...tags].sort(),[3,5,6,7]);
  assert.deepEqual([...corner].sort(),["17.58,2.58","18.42,3.42"]);
});

test("天衡院 · 门外不开剖面，厅内遮挡的侧厅保持封闭，攀爬时保留脚下整段楼梯",async()=>{
  const root=new T.Group(),groups={},wing={equipment:new WeakSet()};
  const batches=["quay","walls","fittings","roof","southFlight","northPier","steps"].map(part=>{
    const group=groups[part]=new T.Group();root.add(group);
    return {part,group};
  });
  groups.steps.userData.flight=site.plan.stairs[0];
  let section;
  wing.section=(inspect,local,eye,cut,side,y)=>{section={cut,side,y}};
  c.meridianScans=async()=>({cull(){}});
  c.finishMeridianGuild=()=>{};
  c.buildMeridian=()=>({root,batches,wings:wing,tick(){for(const {group} of batches)group.visible=true}});
  const view=c.createGuildMeridian(T,{},"light");
  const origin=new T.Vector3(c.Grande.guildX+site.x,site.base,site.z);
  await view.preload(origin);
  function sample(x,z,height,angle,atlas=false){
    const player={x:origin.x+x,z:origin.z+z},court=site.bind(player,c.Grande.guildX,height);
    assert.ok(Math.abs(court.level-height)<.001);
    const sn=Math.sin(angle*Math.PI/180),cs=Math.cos(angle*Math.PI/180);
    const camera={position:new T.Vector3(player.x+sn*25,origin.y+height+15,player.z+cs*25)};
    view.update({player,court,time:1},atlas,camera,player,20,20,sn,cs);
    return section;
  }
  assert.equal(sample(5.5,13.43,0,-177).cut,false);
  assert.ok(groups.roof.visible&&groups.southFlight.visible);
  assert.deepEqual(sample(15.18,6.95,0,-134),{cut:true,side:0,y:0});
  assert.ok(!groups.roof.visible&&!groups.southFlight.visible&&!groups.northPier.visible);
  assert.equal(sample(14.83,6.66,0,146).side,1);
  assert.equal(sample(-14.83,6.66,0,-146).side,-1);
  assert.equal(sample(22.85,-2,0,146).side,0);
  sample(-12,-3,0,90);assert.equal(groups.steps.visible,false);
  assert.equal(sample(-8,-1,3.7,39).y,site.plan.H);
  assert.ok(groups.steps.visible);
  assert.equal(sample(15.18,6.95,0,-134,true).cut,false);
  assert.ok(groups.roof.visible);
});
