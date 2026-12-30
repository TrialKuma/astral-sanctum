"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {ctx,Coast,GrandeWorld}=require("./helpers/campaign.cjs")();
const source=fs.readFileSync(path.join(__dirname,"../coast/lusgate/camera.js"),"utf8");
const camera=vm.runInContext(source+"\ncreateArchCamera",ctx);
const V=ctx.SunWalk,land=V.terrain;

test("城边住宅的门外、门阶和室内都使用防穿墙镜头",()=>{
  const w=V.world(),lens=camera(w,0),p=w.p;
  let doors=0;
  for(const h of land.houses.byId)for(const d of h.doors){
    const id=h.index+"/"+d.index;
    const at=d.at(1.86),spot=land.sample(at.x,at.z);
    assert.ok(spot,id);
    Object.assign(p,at,spot,{home:null,on:false,camY:spot.y});
    assert.equal(lens.approach,1,id);
    const walk=()=>{
      for(let n=0;n<180&&w.mode;n++){
        w.advance(1/60);
        assert.equal(lens.approach,1,id);
      }
      assert.equal(w.mode,"",id);
    };
    assert.ok(w.visit(d),id);
    walk();
    assert.equal(w.home,h,id);
    for(const aspect of [16/9,9/16]){
      const eye=lens.pose(p,p.camY,aspect,1/60);
      assert.ok(eye.hidden,id);
      assert.ok(Math.abs(eye.y-p.camY-1.55)<1e-7,id);
      assert.equal(eye.x,p.x,id);
      assert.equal(eye.z,p.z,id);
    }
    assert.ok(w.leaveHome(d.index),id);
    walk();
    assert.ok(!w.home,id);
    doors++;
  }
  assert.equal(doors,199);
});

test("临海空坡沿草地平滑交还镜头，北边保留的门廊仍提前切到城内镜头",()=>{
  // chart.js binds a lexical const in the campaign page.
  assert.ok(Coast.uplands.coastBoxes.length);
  assert.equal(ctx.Coast,undefined);
  const city=GrandeWorld.get("lusgate"),w=V.world(),lens=camera(w,0);
  for(const [x,z] of [[164.825895,89.114982],[157.041306,98.603574]]){
    const foot=land.sample(x,z);
    assert.ok(foot&&Coast.walkable(city.x+x,city.z+z));
    Object.assign(w.p,{x,z,...foot,camY:foot.y});
    assert.equal(lens.approach,0);
    let previous=0;
    // No doorstep remains here. Follow the full transition over the
    // pasture, checking the same 1.5 cm intervals on the playable surface.
    for(let n=1;n<=2200;n++){
      const t=1-n*.015/Math.hypot(x,z),X=x*t,Z=z*t;
      const floor=land.sample(X,Z);
      assert.ok(floor);
      Object.assign(w.p,{x:X,z:Z,...floor});
      const blend=lens.approach;
      assert.ok(blend>=0&&blend<=1&&Math.abs(blend-previous)<.025);
      if(n===200)assert.ok(blend<.01);
      previous=blend;
    }
    assert.equal(previous,1);
  }
  for(const [id,leaf] of [[123,1],[120,0]]){
    const {x,z}=land.houses.get(id).doors[leaf].at(1.86),foot=land.sample(x,z);
    assert.ok(foot&&(.96-Math.hypot(x/204,z/172))*172<26.5);
    Object.assign(w.p,{x,z,...foot,camY:foot.y});
    assert.equal(lens.approach,1);
  }
  const [x,z]=ctx.LusgateTour.pass[0];
  Object.assign(w.p,{x,z,...land.sample(x,z,false)});
  assert.equal(lens.approach,0);
});

test("西渠外坡复核混合后的视线，收短穿山的镜臂并保留玩家俯仰",()=>{
  const city=GrandeWorld.get("lusgate");
  // The local orbit was clear at all three stops. The longer world orbit
  // moved the final lens behind the bank during the handoff.
  for(const [x,z,yaw,tilt,X,Y,Z] of [
    [-169,16,.87,.188,-1042.5922,28.4688,649.9279],
    [-174,16,.19,.207,-1049.1706,30.1645,652.3128],
    [-170,11,-.63,.201,-1047.5311,22.1730,645.1495]
  ]){
    const w=V.world(),foot=land.sample(x,z),lens=camera(w,0);
    Object.assign(w.p,foot,{x,z,camY:foot.y});
    const player={x:city.x+x,z:city.z+z},floor=city.base+foot.y;
    const view={x:X,y:Y,z:Z,yaw,tilt,fov:48,hidden:false};
    assert.ok(lens.approach>0&&lens.approach<1);
    assert.ok(land.cameraBlocked(X-city.x,Y-city.base,Z-city.z));
    lens.clipTransition(player,floor,view);
    assert.equal(view.yaw,yaw);assert.equal(view.tilt,tilt);assert.equal(view.fov,48);
    assert.ok(view.hidden);
    const dx=view.x-player.x,dz=view.z-player.z,dy=view.y-floor-1.55;
    assert.ok(Math.hypot(dx,dz)>.8);
    for(let n=0;n<=80;n++){
      const t=n/80;
      assert.ok(!land.cameraBlocked(x+t*dx,foot.y+1.55+t*dy,z+t*dz));
    }
    const open={x:player.x,y:floor+6,z:player.z-14,yaw:Math.PI,tilt:.188,fov:48,hidden:false};
    const expected={...open};
    lens.clipTransition(player,floor,open);
    assert.deepEqual(open,expected);
    if(x===-174){
      // An eye already beyond the crest is clear itself but cannot see
      // the walker through the bank four metres along that same ray.
      const over={x:player.x,y:floor+13.55,z:player.z+24,fov:48,hidden:false};
      assert.ok(!land.cameraBlocked(x,foot.y+13.55,z+24));
      assert.ok(land.cameraBlocked(x,foot.y+3.55,z+4));
      lens.clipTransition(player,floor,over);
      assert.ok(over.hidden&&over.z>player.z&&over.z<player.z+4);
    }
  }
});

test("第一人称只收起脚下方向箭头，锁敌和瞄准仍生效，回到第三人称自动恢复",()=>{
  const read=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
  const scope={TextDecoder,TextEncoder,AbortController,performance};
  scope.self=scope.window=scope;
  const T=vm.runInNewContext(read("vendor/three.file.min.js")+"\nRiftFileThree",scope);
  const scene=new T.Scene(),material=new T.MeshBasicMaterial();
  const spells=vm.runInNewContext(read("coast/effects.js")+"\nmakeSpellView",{
    ElementVFX:{create:()=>({draw(){}})},
    Rift:{skills:[{range:5,radius:1}],aim:()=>({x:4,z:2,ux:1,uz:0})}
  });
  const show=spells(T,scene,()=>0,()=>material),p={x:1,z:2,dirX:1,dirZ:0,shotCd:0};
  const prey={x:4,z:2,site:{size:1}},sockets={project:()=>null};
  const facing=scene.children.find(o=>o.material===material);
  const lock=scene.children.find(o=>o.material.uniforms?.charge);
  const preview=scene.children.find(o=>o.material.uniforms?.target);
  show({},p,prey,false,sockets,true);
  assert.ok(!facing.visible&&lock.visible&&!preview.visible);
  show({aim:{i:0,x:4,z:2}},p,prey,false,sockets,true);
  assert.ok(!facing.visible&&lock.visible&&preview.visible);
  show({},p,prey,false,sockets,false);
  assert.ok(facing.visible&&lock.visible&&!preview.visible);
  show({},p,prey,true,sockets,false);
  assert.ok(!facing.visible&&!lock.visible&&!preview.visible);
});
