"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const boot=require("./helpers/campaign.cjs");
const {Coast:C,Expedition,GrandeWorld,ctx}=boot({hero:"haart",kit:"full",run:"open-homes"});
const homes=C.homes,town=GrandeWorld.get("plorant");
const front=(a,d=1.25,side=0)=>homes.world(a,a.door+side/a.k,a.spec.d+d/a.k);
const valid=(x,z)=>C.walkable(x,z,true);
const free=()=>true;

test("只有可进入的沿街建筑登记为住宅，外部碰撞不向追兵开放",()=>{
  const count=id=>homes.list.filter(a=>a.region===id).length;
  assert.equal(count("plorant"),town.lots.filter(row=>row.kind==="house").length);
  assert.equal(count("port"),C.layout.port.landmarks.filter(row=>row.model==="chartHouse").length);
  const guild=homes.list.filter(a=>a.region==="guild");
  assert.equal(guild.filter(a=>a.spec.single).length,211);
  assert.deepEqual([...new Set(guild.map(a=>a.south))].sort(),[0,1,2,3,4]);
  assert.equal(guild.filter(a=>!a.spec.single).length,5);
  assert.equal(count("north"),14);
  assert.equal(homes.list.at(-1),homes.lot(ctx.GrandeCity.homeLots().find(l=>l.row.wayside).row));
  assert.ok(homes.list.slice(-15,-1).every(a=>a.region==="north"));
  for(const [id,house] of homes.list.entries()){
    assert.equal(house.id,id);
    assert.ok(house.layout.name&&house.district);
    assert.ok(house.k>0&&house.sy>0&&Number.isFinite(house.y));
    const foot=front(house,-1);
    assert.equal(valid(foot.x,foot.z),false,house.region+" "+id);
    assert.equal(homes.room(foot.x,foot.z)?.id,id);
  }
  for(const row of town.lots.filter(row=>row.kind==="house")){
    const home=homes.lot(row);
    assert.ok(home);
    assert.equal(homes.lot(town.lots[town.lots.indexOf(row)+1]),home);
  }
  for(const site of C.sites)assert.equal(homes.room(site.x,site.z),null,site.id);
});

test("工会斜坡上的门楣、挑檐和北港卷帘都给最高的角色留出通行净高",()=>{
  const kit=vm.runInContext("GuildKit",ctx);
  for(const l of ctx.GrandeCity.homeLots()){
    const a=homes.lot(l.row);
    if(!a)continue;
    const parts=kit.layout(l.id,l.w,l.h,l.d,l.variant,a.entry,a);
    const gate=parts.find(o=>o.id===a.face.id);
    const x=gate.x+Math.cos(gate.yaw)*(a.spec.single?.08*gate.w:0);
    assert.ok(a.face.head*a.sy>=2.67,"门楣 "+a.id);
    for(const b of parts){
      if(b===gate||Math.abs(b.x-x)>b.w*.5+a.spec.jamb*a.k||
         Math.abs(Math.cos(gate.yaw)*b.z-l.d*.5)>b.d*.5+.1)continue;
      assert.ok(b.y+l.y-a.base>=2.7&&b.h>0,"遮住门口 "+a.id+" "+b.id);
    }
  }
  for(const a of homes.list.filter(h=>h.spec.lift))
    assert.ok(a.spec.lift*a.sy>=2.7,"卷帘 "+a.id);
});

const file=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const host={};
vm.compileFunction(file("vendor/three.file.min.js"),["window"])(host);
const T=host.RiftFileThree;

test("南港各宅保留真人尺度的床、桌、凳，实物与碰撞框、过道、地毯和门扇对齐",async()=>{
  // Use the shipped meshes and their actual instance transforms. Skip the
  // texture bindings only, so this test also runs without a browser.
  const packet=vm.runInNewContext(file("coast/assets/harbor-homes.glb.js"),{window:{}});
  const bytes=Buffer.from(packet,"base64"),end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.toString("utf8",20,end));
  doc.materials=doc.materials.map(({name})=>({name}));
  const json=JSON.stringify(doc);
  assert.ok(Buffer.byteLength(json)<=end-20);
  bytes.fill(32,20,end);bytes.write(json,20);
  const window={RiftFileThree:T};
  vm.runInNewContext(file("vendor/gltf.file.js"),{window,ArrayBuffer,TextDecoder,URL,console,AbortController,performance});
  const create=vm.runInNewContext(file("coast/homes-view.js")+"\ncreateCoastHomesView",{
    ...window,Uint8Array,console,performance,grandeAsset:()=>Uint8Array.from(bytes)
  });
  const scene=new T.Scene(),registry={...homes},eye=new T.PerspectiveCamera();
  const view=create(T,scene,registry,{protect(){}},"full",()=>{});
  const player={},s={player};
  s.dwelling=homes.bind(player,s);
  for(const a of homes.list.filter(h=>h.harbor)){
    const {k,sy,variant}=a;
    Object.assign(player,homes.world(a,0,0));
    await view.prepare(player);
    assert.ok(registry.ready(a));
    eye.position.set(player.x,a.y+2.08,player.z);
    eye.lookAt(player.x+a.s,eye.position.y,player.z+a.c);eye.updateMatrixWorld();
    view.update(s,eye,false,(x,z)=>x===a.x&&z===a.z,-a.s,-a.c);
    scene.updateMatrixWorld(true);
    const bounds={};
    for(const [name,[u,v]] of Object.entries(a.layout.fittings)){
      const mesh=scene.getObjectByName(name);
      assert.ok(mesh.visible,name);
      const box=mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrix);
      const size=box.getSize(new T.Vector3()).multiply(new T.Vector3(k,sy,k));
      bounds[name.split("_").pop()]=size;
      assert.ok(Math.abs(mesh.position.x-u)+Math.abs(mesh.position.z-v)<.001);
      assert.ok(Math.abs(mesh.position.y-a.spec.floor)<.001);
      if(name.endsWith("Rug"))continue;
      const centre=box.getCenter(new T.Vector3());
      assert.ok(Math.abs(centre.x-u)+Math.abs(centre.z-v)<.01,name+" 模型中心与碰撞中心");
      const frame=a.blocks.find(b=>b.x===u&&b.z===v);
      assert.ok(frame&&Math.abs(frame.w*2*k-size.x)<.025&&Math.abs(frame.d*2*k-size.z)<.025,name);
      assert.ok(Math.abs(frame.h*sy-size.y)<.02);
    }
    // Deduct both bedposts, then leave room beyond boots and hair.
    assert.ok(bounds.Berth.z-.30>2.46+.18&&bounds.Berth.x>1.35);
    assert.ok(bounds.Stool.y>.6&&bounds.Stool.y<.7);
    assert.ok(bounds.Table.y>1.4&&bounds.Table.y<1.6);
    const door=scene.getObjectByName("DoorL_Leaf"),mat=new T.Matrix4();
    assert.equal(door.count,1);
    door.getMatrixAt(0,mat);
    const rug=scene.getObjectByName("Room"+variant+"_Rug");
    assert.ok(door.geometry.boundingBox.clone().applyMatrix4(mat).min.y>
      rug.geometry.boundingBox.clone().applyMatrix4(rug.matrixWorld).max.y);
    for(const x of [-.16,.16])for(let z=-.35;z<a.spec.d*k;z+=.1){
      const p=homes.world(a,x/k,z/k);
      assert.ok(homes.resume({...p,homeId:a.id}),a.id+" 床边到门外通道");
    }
  }
});

test("工会窄巷调低镜头时越过对面屋檐后再转平，拖到底仍回到眼睛高度",()=>{
  const camera=vm.runInNewContext(file("coast/ground-camera.js")+"\ncreateGroundCamera",{Coast:C})(T,new T.Scene());
  const view=vm.runInNewContext(file("coast/homes-view.js")+"\ncreateCoastHomesView",{GrandeWorld})(T,new T.Scene(),{...homes},{},"full",()=>{});
  const a=homes.list[202],p=front(a,.37,.08);
  const foot=()=>a.y;
  for(const amount of [.2,.32,.38,.45,.54,.7,1]){
    const tilt=view.clearance(p,a.y,a.s,a.c,.31,amount,1/30,true);
    const base={...p,y:a.y+1.1+71*Math.tan(tilt),tilt,run:71,fov:18,passage:view.passage};
    const shot=camera.pose(p,null,foot,a.s,a.c,16/9,base,amount,0,1/30,true);
    assert.ok(shot.run<12.1||shot.tilt>.54,"没有先越过瓦面 "+amount);
    if(amount===1){
      const eye=camera.pose(p,null,foot,a.s,a.c,16/9,base,1,1,1/30,true);
      assert.equal(eye.run,0);
      assert.ok(eye.hidden&&Math.abs(eye.y-a.y-2.08)<.001);
    }
  }
});

test("门外背向屋顶才启用遮挡测试，第一人称跨门槛时保留房顶，打开地图时恢复外观",()=>{
  const create=vm.runInNewContext(file("coast/homes-view.js")+"\ncreateCoastHomesView",
    {GrandeWorld,grandeAsset:()=>new Promise(()=>{})});
  // Use an isolated registry to keep the game's asset gate independent.
  const registry={...homes};
  const view=create(T,new T.Scene(),registry,{},"light",()=>{});
  const player={},s={player},eye=new T.PerspectiveCamera();
  s.dwelling=homes.bind(player,s);
  for(const a of homes.list){
    Object.assign(player,front(a,.28));
    const at=(run,rise)=>({x:player.x+a.s*run,y:a.y+rise,z:player.z+a.c*run});
    assert.ok(view.foreground(at(0,0),at(-18,29)),"屋檐 "+a.id);
    assert.ok(!view.foreground(at(0,0),at(-.2,2.4)));
    if(a.id===351)assert.ok(!view.foreground(at(0,0),at(5,25)));
    Object.assign(player,homes.world(a,a.door,a.spec.hinge-.014));
    const update=atlas=>{
      eye.updateMatrixWorld();
      view.update(s,eye,atlas,free,a.s,a.c);
      return registry.cut(a);
    };
    eye.position.set(player.x,a.y+2.08,player.z);
    assert.ok(!update(false),"门头视角 "+a.id);
    if(a.hall){
      // At the old shop test height we are still under the clerestory.
      eye.position.y=a.y+10.08;
      assert.ok(!update(false),"会馆挑高内保留屋顶");
      const lot=ctx.GrandeCity.homeLots().find(l=>l.id==="hall");
      const parts=vm.runInContext("GuildKit",ctx).layout(lot.id,lot.w,lot.h,lot.d,lot.variant);
      const eave=parts.find(part=>part.id==="ridge"&&part.x===0);
      eye.position.y=lot.y+eave.y+.15;
    }else eye.position.y+=8;
    assert.ok(update(false),"高机位 "+a.id);
    assert.ok(!update(true),"地图 "+a.id);
  }
});

test("联合工会会馆对齐翼楼、门阶与挑高，双翼可达，柜台、地图桌和前柱挡人",()=>{
  const lot=ctx.GrandeCity.homeLots().find(l=>l.id==="hall"),a=homes.lot(lot.row);
  assert.equal(a.hall,true);
  assert.match(a.layout.name,/委托大厅/);
  assert.equal(a.x,ctx.Grande.guildX+lot.x);
  assert.equal(a.z,lot.z);
  assert.equal(a.y,lot.foundation.level);
  assert.ok(a.spec.iw*a.k>lot.w*.45&&a.spec.iw*a.k<lot.w*.5);
  assert.ok(a.spec.height*a.sy>12);
  assert.ok(Math.abs(a.spec.d*a.k-lot.d/2)<1e-6);
  assert.ok(Math.abs((a.spec.apron-a.spec.d)*a.k-lot.foundation.run)<1e-6);
  const p=front(a,1.25),room=homes.bind(p,{});
  const move=(x,z)=>room.move(x,z,valid,free);
  move(0,-8.25);
  assert.equal(room.current,a);
  const pos=(u,v)=>Object.assign(p,homes.world(a,u/a.k,v/a.k));
  const reaches=(u,v)=>assert.ok(Math.hypot(p.x-a.x-u,p.z-a.z-v)<.01);
  reaches(0,0);
  for(const sign of [-1,1]){
    pos(0,1.51);
    move(sign*8.86,0);reaches(sign*8.86,1.51);
    assert.equal(room.current,a);
    assert.equal(room.surface(p.x,p.z),a.y);
    assert.ok(homes.resume({...p,homeId:a.id}));
    move(0,5);
    assert.ok(p.z<a.z+2.25,"候位长凳");
    pos(0,3.2);move(sign*7,0);
    assert.ok(Math.abs(p.x-a.x)<4,"柱座");
    assert.ok(room.blocksCamera(a.x+4.56*sign,a.z+3.17,2));
    pos(sign*5.92,1.51);
    move(0,-4.31);reaches(sign*5.92,-2.8);
    move(sign*2.9,0);reaches(sign*8.82,-2.8);
    assert.equal(room.current,a);
    assert.ok(!homes.resume({x:a.x+sign*8.86,z:a.z+4,homeId:a.id}),"室外凹角");
  }
  pos(0,0);move(0,-6);
  assert.ok(p.z>a.z-3.28,"登记台");
  pos(8.84,1);move(0,-3);
  assert.ok(p.z>a.z,"航图桌");
  pos(-8.84,-2.62);move(0,-4);
  assert.ok(p.z>a.z-4.58,"委托板");
});

test("屋后剪影共享蒙皮，只画在前景深度之后，换人时清空旧骨骼",()=>{
  const create=vm.runInNewContext(file("coast/home-silhouette.js")+"\ncreateHomeSilhouette");
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),actor=new T.Group();
  const update=create(T,scene),shade=scene.children[0];
  const mesh=new T.SkinnedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  mesh.bind(new T.Skeleton([]));
  actor.add(mesh);
  camera.position.set(0,6,12);
  camera.lookAt(actor.position);camera.updateMatrixWorld();
  actor.updateMatrixWorld(true);
  update(actor,camera,false);
  assert.equal(shade.visible,false);
  update(actor,camera,true);
  assert.ok(shade.visible);
  const shell=shade.children[0];
  assert.equal(shell.skeleton,mesh.skeleton);
  assert.equal(shell.geometry,mesh.geometry);
  assert.equal(shell.material.depthFunc,T.GreaterDepth);
  assert.equal(shell.material.depthWrite,false);
  mesh.visible=false;
  update(actor,camera,true);
  assert.equal(shell.visible,false);
  update(new T.Group(),camera,false);
  assert.equal(shade.children.length,0);
});

test("逐户用移动控制进出，验证门前站位、室内标高、外部地面和换角恢复",()=>{
  const game=Expedition.create(),s=game.state,p=s.player,room=s.dwelling;
  s.defeated["pl-giant"]=1;
  Object.assign(s.story,{"end-pl-giant":true,"pl-door":true});
  for(const m of s.mobs)m.dead=true;
  for(const a of homes.list){
    const tag=a.region+" "+a.id;
    Object.assign(p,front(a),{roll:0,swing:null,shotCd:99999});
    assert.ok(valid(p.x,p.z),tag+" 门前原有道路");
    assert.ok(!room.inside,tag);
    const depth=()=>homes.local(a,p.x,p.z).v;
    const walk=dir=>{game.setMovement({x:a.s*dir,z:a.c*dir});game.step(1/30);};
    for(let i=0;i<30&&depth()>a.spec.hinge-.78/a.k;i++)walk(-1);
    assert.equal(room.current?.id,a.id,tag+" 进");
    assert.ok(depth()<a.spec.hinge-.6/a.k,tag+" 穿过门框");
    assert.equal(room.surface(p.x,p.z),a.y);
    assert.equal(room.handoff(),a.id);
    assert.ok(homes.resume({x:p.x,z:p.z,homeId:a.id}));
    assert.ok(!homes.resume({x:p.x,z:p.z,homeId:a.id+1}));
    assert.equal(homes.opening(a,p),1);
    for(let i=0;i<35&&depth()<a.spec.d+1/a.k;i++)walk(1);
    assert.equal(room.inside,false,tag+" 出");
    assert.ok(valid(p.x,p.z),tag+" 门外可走");
  }
});

test("侧墙、背墙、窗下和门框都挡住整段位移，家具和门扇不会把人推进墙内",()=>{
  const p={},room=homes.bind(p,{});
  for(const a of homes.list){
    const {spec:b}=a;
    for(const [u,v,du,dv] of [[b.iw-.38/a.k,0,1,0],[-b.iw+.38/a.k,0,-1,0],[0,-b.id+.38/a.k,0,-1]]){
      Object.assign(p,homes.world(a,u,v));
      assert.equal(room.current?.id,a.id);
      room.move((a.c*du+a.s*dv)*4,(a.c*dv-a.s*du)*4,valid,free);
      assert.equal(room.current?.id,a.id);
    }
    for(const side of [-1,1]){
      Object.assign(p,front(a,.39,side*(b.jamb*a.k-.04)));
      room.move(-a.s*3,-a.c*3,valid,free);
      assert.ok(!room.inside,a.id+" 不能从门框穿过");
    }
    for(const [u,v] of a.layout.blocks){
      const pt=homes.world(a,u,v);
      assert.ok(!homes.resume({...pt,homeId:a.id}),a.id+" 不复位到家具里");
    }
    const wall=homes.world(a,b.iw,0);
    Object.assign(p,front(a,-1));
    assert.ok(room.blocksCamera(wall.x,wall.z,1));
    assert.ok(room.blocksCamera(p.x,p.z,b.height*a.sy));
  }
});

test("资源未就绪和剧情禁行时守住入口，进屋后只隔绝室外战斗，出门恢复",()=>{
  const a=homes.list.find(a=>a.region==="plorant"),game=Expedition.create(),s=game.state,p=s.player;
  const room=s.dwelling,arrive=()=>Object.assign(p,front(a,.52));
  const step=permit=>room.move(-2*a.s,-2*a.c,valid,permit);
  try{
    arrive();homes.ready=()=>false;step(free);
    assert.equal(room.current,null);
    arrive();homes.ready=free;step(()=>false);
    assert.equal(room.current,null);
    arrive();step(free);
    assert.equal(room.current,a);
    const foe=s.mobs.find(m=>!m.dead&&m.site.home==="plorant"&&!m.site.resource);
    assert.ok(foe);
    foe.aggressive=true;
    assert.equal(game.available(foe),false);
    assert.equal(game.target(1e6),null);
    const hp=p.hp;
    game.step(.05);
    assert.equal(foe.aggressive,false);
    assert.equal(p.hp,hp);
    const change=game.requestSwitchHero("ric");
    assert.equal(change.handoff.homeId,a.id);
    room.move(2*a.s,2*a.c,valid,free);
    assert.equal(room.current,null);
    assert.equal(game.available(foe),true);
  }finally{homes.ready=null;}
});

test("学院或天衡院高层经过地面房屋投影时不接管角色与镜头",()=>{
  const a=homes.list[0],p=homes.world(a,0,0),s={reach:{active:false},court:{inside:false}};
  const room=homes.bind(p,s);
  assert.equal(room.current,a);
  for(const [key,field] of [["reach","active"],["court","inside"]]){
    s[key][field]=true;
    assert.equal(room.inside,false);
    assert.equal(room.handoff(),undefined);
    assert.equal(room.surface(p.x,p.z),undefined);
    assert.equal(room.move(0,1,valid,free),undefined);
    s[key][field]=false;
  }
});

test("博洛伦轻量和精细地形的实际三角面都低于室内地板，街道与门前铺装方向来自各自的地块",()=>{
  const file=path.resolve(__dirname,"../coast/plorant-view.js");
  const bake=vm.runInNewContext(fs.readFileSync(file,"utf8")+"\nmakePlorantPaving",{GrandeRegion:{}});
  for(const [unit,step] of [[3,42/29],[4,1]]){
    const {axes,mask,w,h}=bake(town,unit);
    assert.equal(mask.length,w*h*4);
    const key=(x,z,channel)=>mask[(Math.floor(x*unit+w/2)+w*Math.floor(z*unit+h/2))*4+channel];
    const height=(x,z)=>{
      const X=Math.floor((x+252)/step)*step-252,Z=Math.floor((z+210)/step)*step-210;
      const u=(x-X)/step,v=(z-Z)/step,hi=Math.max(u,v),lo=Math.min(u,v);
      return town.height(X,Z)*(1-hi)+town.height(X+step,Z+step)*lo+
        (u>v?town.height(X+step,Z):town.height(X,Z+step))*(hi-lo);
    };
    for(const row of town.lots.filter(row=>row.kind==="house")){
      const a=homes.lot(row);
      const id=key(row.x,row.z,3);
      assert.ok(id);
      const at=(256+id)*4;
      assert.ok(Math.abs(axes[at+2]-a.s*row.w/2)<.001&&Math.abs(axes[at+3]-a.c*row.w/2)<.001);
      for(let i=-5;i<=5;i++)for(let j=-4;j<=4;j++){
        const {x,z}=homes.world(a,a.spec.iw*i/5,a.spec.id*j/4);
        assert.ok(height(x-town.x,z-town.z)<a.y-.01,"地板露土 "+a.id);
      }
    }
    for(const line of town.trails)for(let i=1;i<line.length;i++){
      const [x,z]=line[i-1],[X,Z]=line[i];
      if(Math.hypot(x-X,z-Z)<.01)continue;
      const id=key((x+X)*.5,(z+Z)*.5,0);
      assert.ok(id&&Math.hypot(axes[4*id+2],axes[4*id+3])>.01);
    }
  }
});
