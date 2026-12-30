"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),zlib=require("node:zlib");
const boot=require("./helpers/campaign.cjs");
const {Coast,Expedition}=boot({run:"reach-check",kit:"full"});
const {plots,byId,bind,campus,resume}=Coast.reaches;

test("博洛伦特纳大学院的建筑和传送点都使用全名",()=>{
  assert.equal(campus.name,"博洛伦特纳大学院");
  assert.equal(Coast.waypoints.find(p=>p.id==="pl-college").name,campus.name);
});

test("南庭门楼用分材质贴图，轻量档不加载法线，花树叶片保留透明通道",async()=>{
  const sharp=require("sharp");
  const read=id=>fs.readFileSync(path.join(__dirname,"../coast/assets/reaches",id+".js"),"utf8");
  const window={};
  vm.runInNewContext(read("plorant"),{window});
  const {models,materials}=window.ReachBundle;
  const faces=models["South.Gate"].map(([name])=>name);
  const finish=["academyWall","academyStone","academySlate","academyMetal"];
  for(const name of finish)assert.ok(faces.includes(name),name);
  assert.ok(models._post.some(([id])=>id==="academyMetal"),"学院灯柱保留专用铜件");
  assert.ok(models._post.some(([id])=>id==="lit"),"玻璃灯室独立发光");
  for(let n=0;n<7;n++){
    const stair=models["Stair."+n];
    assert.ok(stair.some(([id])=>id==="academyMetal"),"扶手与压条 "+n);
    assert.ok(!stair.some(([id])=>id==="brass"),"停用拉伸的旧铜片 "+n);
  }
  assert.ok(models._tree.some(([id])=>id==="arborLeaf"));
  assert.ok(models["Foundation.38"].some(([id])=>id==="plaza"));
  const sizes={};
  for(const tier of ["light","full"]){
    const document={currentScript:{}};
    vm.runInNewContext(read("academic-"+tier),{document});
    const data=document.currentScript.academic;
    const meta=async key=>{
      const info=await sharp(Buffer.from(data[key],"base64")).metadata();
      assert.equal(info.format,"webp",key);
      return info;
    };
    for(const name of finish){
      const key=materials[name][0],normal=key+"-nr",map=await meta(key);
      assert.equal(map.width,map.height);
      if(tier==="light"){
        assert.ok(!data[normal]);
        sizes[key]=map.width;
      }else{
        assert.ok(map.width>sizes[key]);
        const detail=await meta(normal);
        assert.equal(detail.width,detail.height);
      }
    }
    assert.equal((await meta(materials.arborLeaf[0])).hasAlpha,true);
    const stone=await meta("courtStone"),trim=await meta("courtInlay");
    assert.equal(stone.width,stone.height);
    assert.equal(trim.width*6,trim.height*5,"底部一条纹带，上方为方形星盘");
  }
});

function walk(site,player,r,x,z){
  for(let step=0;step<650;step++){
    const q=site.local(player.x,player.z);
    const dx=x-q.x,dz=z-q.z,d=Math.hypot(dx,dz);
    if(d<.0001)return;
    r.tick(1/12);
    const t=Math.min(.5/d,1);
    const u=(dx*site.c+dz*site.s)*t,v=(dz*site.c-dx*site.s)*t;
    if(r.move(u,v,(X,Z)=>Coast.walkable(X,Z))===undefined){
      assert.ok(Coast.walkable(player.x+u,player.z+v),site.name+" 岸上无路");
      player.x+=u;player.z+=v;
    }
    if(r.active)assert.equal(Coast.district(player.x,player.z).id,site.home.id);
  }
  assert.fail(site.name+" blocked approaching "+[x,z]+" at "+JSON.stringify(r.local));
}

test("十座海上大厅的登船口接陆地，建筑不覆盖旧道路、怪物或设施",()=>{
  assert.equal(plots.length,11);
  const g=Expedition.create();
  for(const site of plots.filter(s=>!s.campus)){
    assert.equal(site.home.id,site.id==="tide"?"port":site.id);
    const {deck}=site.plan;
    for(const x of [-2.4,0,2.4]){
      const q=site.point(x,site.end+.12);
      assert.ok(Coast.walkable(q.x,q.z),site.name+" 岸边 "+x);
      assert.ok(Math.abs(site.dockHeight(x,site.end)-Coast.floor(q.x,q.z))<.85,site.name);
    }
    for(let u=deck.minX+.1;u<deck.maxX;u+=1.5)for(let v=deck.minZ+.1;v<deck.maxZ;v+=1.5){
      const q=site.point(u,v);
      assert.equal(Coast.walkable(q.x,q.z),false,site.name+" 原地块");
      assert.equal(Coast.district(q.x,q.z).id,site.home.id);
    }
    for(const pt of [...g.state.mobs,...Coast.waypoints,...Coast.forges,...Coast.worldEvents])
      assert.equal(site.onDeck(pt.x,pt.z),false,site.name+" "+(pt.site?.id||pt.id));
  }
});

test("东湾螺殿沿用听潮滩进度，闭锁时不挡沙岸，解锁后可原地上船",()=>{
  const {Coast:c,Expedition}=boot({hero:"knibbs"});
  const b=c.reaches.byId.get("tide"),g=Expedition.create(),s=g.state,p=s.player;
  assert.ok(Math.hypot(b.landing.x-13,b.landing.z-326)<.001);
  assert.equal(c.reaches.at(-2.478,66.1772),undefined);
  assert.equal(c.district(-6.75021,33.74732).id,"wood");
  for(let x=-6;x<=6;x+=.25){
    const q=b.point(x,b.end+1);
    assert.ok(c.walkable(q.x,q.z));
    assert.equal(c.district(q.x,q.z).id,"port");
  }
  Object.assign(p,b.view);
  const dir={x:-b.s,z:-b.c};
  g.setRunning(true);g.setMovement(dir);
  assert.match(g.passageHint().join(" "),/回音螺殿.*听潮滩/);
  for(let j=0;j<100;j++)g.step(1/60);
  assert.ok(g.roll(dir));
  for(let j=0;j<55;j++)g.step(1/60);
  assert.equal(s.reach.active,false);
  assert.ok(b.local(p.x,p.z).z>=b.end-1e-5);
  s.defeated["ne-leviathan"]=1;
  assert.equal(g.canTravel("tide"),false);
  s.defeated["keeper-23"]=1;
  assert.equal(g.passageHint(),undefined);
  for(let j=0;j<240&&!s.reach.inside;j++)g.step(1/60);
  assert.equal(s.reach.plot,b);
  assert.equal(s.reach.location(),"听潮厅");
  assert.equal(g.zone(),"port");
});

test("螺殿旧档在楼梯中段换人，按旧朝向恢复并在下次保存后留在新址",()=>{
  const {Coast:c,Expedition,storage,GrandeWorld}=boot({hero:"knibbs"});
  const b=c.reaches.byId.get("tide"),key=GrandeWorld.worldSlot();
  const handoff={hero:"knibbs",zone:"tide",reachId:"tide",reachHeight:2.4,
    x:-2.478-5*Math.cos(-3.8779),z:66.1772+5*Math.sin(-3.8779),hpRatio:.8};
  const record=JSON.stringify({version:9,campaignLedger:1,currentHero:"knibbs",handoff,
    story:{"pl-door":true},defeated:{"ne-leviathan":1,"keeper-23":1}});
  storage.set(key,record);
  for(let read=0;read<2;read++){
    const before=storage.get(key),game=Expedition.create(),r=game.state.reach;
    assert.equal(storage.get(key),before);
    assert.equal(game.zone(),"port");
    assert.equal(r.plot,b);
    assert.ok(Math.hypot(r.local.x+5,r.local.z)<1e-6);
    assert.ok(Math.abs(r.level-2.4)<1e-6);
    assert.equal(r.location(),"潜听梯");
    assert.ok(game.save());
    const saved=JSON.parse(storage.get(key)).handoff;
    assert.equal(saved.zone,"port");assert.equal(saved.reachId,"tide");
    assert.ok(Math.hypot(saved.x-game.state.player.x,saved.z-game.state.player.z)<1e-6);
  }
});

test("从岸上反向进门先避屋顶，正向远观与进门后的室内镜头不受限",()=>{
  for(const site of plots.filter(s=>!s.campus)){
    const p={...site.view},r=bind(p,null,()=>true);
    const arm=sign=>r.limitArm(p.x,p.z,site.base,site.s*sign,site.c*sign,65,.68);
    assert.ok(arm(-1)<site.end+4.2-site.plan.D,site.name);
    assert.equal(arm(1),65,site.name);
    walk(site,p,r,0,site.plan.D+2.5);
    assert.ok(arm(-1)>=9&&arm(-1)<15,site.name);
    assert.equal(arm(1),65,site.name);
    walk(site,p,r,0,site.plan.D-1.2);
    assert.ok(r.inside);assert.equal(arm(-1),65);
  }
  const p={...campus.landing},r=bind(p,null,()=>true);
  assert.equal(r.limitArm(p.x,p.z,Coast.floor(p.x,p.z),0,-1,90,.68),90);
});

test("旋转后的入口连通各层和室内外门，完整原路回岸，学院高桥连旧庭",()=>{
  let doors=0;
  for(const site of plots){
    const p={...site.view},r=bind(p,null,()=>true),levels=new Set(),rooms=new Set();
    const go=(x,z)=>walk(site,p,r,x,z);
    for(const [x,z,f] of site.plan.visit){
      go(x,z);
      if(r.active){
        assert.equal(r.plot,site);
        assert.ok(Number.isFinite(r.surface(p.x,p.z)));
        if(site.plan.meta.large&&Math.abs(x)<site.plan.W&&Math.abs(z)<site.plan.D&&r.level===site.H*3)
          assert.ok(r.inside,site.name+" 顶层遮挡");
        levels.add(Math.round(r.level/site.H));rooms.add(r.location());
      }
      if(f?.warp!=null){
        assert.ok(r.choices().some(a=>a.k===f.warp));
        assert.ok(r.transfer(f.warp));
      }
    }
    for(const room of site.plan.rooms)assert.ok(rooms.has(room.name),site.name+" · "+room.name);
    if(!site.campus)go(0,site.end+2);
    assert.equal(r.active,false,site.name);
    assert.equal(levels.size,site.campus?6:site.plan.meta.large?4:3,site.name);
    if(site.campus){
      Object.assign(p,site.point(-106,-25));
      go(-106,-18);go(-110.5,-18);go(-110.5,55.2);go(-68,55.2);
      assert.equal(r.location(),"西院高桥");assert.equal(r.level,0);
      go(-110.5,55.2);go(-110.5,-18);go(-106,-18);go(-106,-25);
      assert.equal(r.active,false);
    }
    doors+=site.plan.doors.length;
  }
  assert.equal(doors,226);
});

test("一层开门不带开其他层，墙壁挡住角色与低机位，换人保留楼层",()=>{
  const b=byId.get("port"),g=Expedition.create(),r=g.state.reach,p=g.state.player;
  g.visitPreview("reach-port");
  const go=(x,z)=>walk(b,p,r,x,z);
  go(0,b.plan.D+1.3);
  r.tick(.55);
  assert.equal(r.opens[0],1);
  assert.ok(r.opens.every((value,i)=>i===0||value===0));
  assert.equal(r.inside,false);
  const wall=b.point(4,b.plan.D);
  assert.equal(r.blocksCamera(wall.x,wall.z,2),true);
  go(0,2);r.tick(.9);
  assert.equal(r.opens[0],0);assert.equal(r.inside,true);
  assert.equal(g.target(),null);
  assert.ok(g.state.mobs.every(m=>!g.available(m)));
  const hand=g.requestSwitchHero("ric").handoff;
  assert.equal(hand.reachId,"port");
  assert.equal(r.location(),"收货大堂");
  const restored=bind({...p},hand,()=>true);
  assert.equal(restored.level,r.level);assert.equal(restored.plot,b);
  assert.equal(resume({...hand,reachHeight:222}),undefined);
  assert.equal(resume({...hand,...wall}),undefined);
  assert.equal(resume({...hand,reachId:"absent"}),undefined);
  assert.ok(r.isolated);
  Object.assign(p,b.view);r.tick(.02);
  assert.equal(r.active,false);
});

test("学院 14 个传送点分组双向校验，禁止从地面直接越层，校准室交互只在本层生效",()=>{
  const b=campus,P=b.plan;
  assert.equal(P.pads.length,14);
  assert.ok(Coast.walkable(b.landing.x,b.landing.z));
  assert.equal(Coast.walkable(b.landing.x+4,b.landing.z),false);
  for(const m of Expedition.create().state.mobs){
    if(!m.site.notice)continue;
    assert.ok(Math.hypot(m.x-b.landing.x,m.z-b.landing.z)>m.site.notice+2.04,m.site.id);
  }
  const gate=bind({...b.landing},null,()=>false);
  assert.equal(gate.transfer(0),false);
  for(const pad of P.pads){
    const p=b.point(pad.x,pad.z),init=pad.k<0?null:{...p,reachId:b.id,reachHeight:pad.y};
    const r=bind(p,init,()=>true);
    assert.equal(r.pad(),pad);
    assert.equal(r.transfer(pad.k),false);
    assert.equal(r.transfer(46),false);
    for(const choice of r.choices()){
      assert.equal(choice.group,pad.group);
      assert.ok(r.transfer(choice.k));
      assert.equal(r.pad(),choice);
      assert.equal(r.active,choice.k>=0);
      assert.ok(r.transfer(pad.k));assert.equal(r.pad(),pad);
    }
  }
  const p=b.point(-26,7);
  const r=bind(p,{...p,reachId:b.id,reachHeight:12},()=>true);
  assert.ok(r.lab);r.toggle();assert.ok(r.loaded);
  walk(b,p,r,-26,0);r.toggle();assert.ok(!r.lab&&r.loaded);
});

test("学院双层回廊两翼的每根挑梁从墙上连续托到外拱，廊下留出通高",()=>{
  const window={};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../coast/assets/reaches/plorant.js"),"utf8"),{window});
  // Use the actual compressed game mesh. Test a cross-section under the
  // springing, so neither an unconnected arch nor an extra post can pass.
  for(const side of [-1,1]){
    const rows=window.ReachBundle.models["Arcade."+side];
    for(const z of [7.18,11.79]){
      const spans=[];
      for(const [,nv,nt,lo,step,data] of rows){
        const bytes=zlib.gunzipSync(Buffer.from(data,"base64"));
        const vertices=Array.from({length:nv},(_,i)=>lo.map((base,j)=>base+bytes.readUInt16LE(i*16+2*j)*step[j]));
        assert.ok(!vertices.some(([x,y,v])=>x*side>33&&x*side<41&&Math.abs(v-z)<.7&&y>6.1&&y<9),
          "回廊通道被占用 "+side+" / "+z);
        for(let i=0;i<nt;i++){
          const triangle=[0,1,2].map(j=>vertices[bytes.readUInt16LE(nv*16+i*6+j*2)]);
          if(!triangle.every(([x,y,v])=>x*side>=31.8&&Math.abs(v-z)<.7&&y>=10.2&&y<=15.25))continue;
          const ends=triangle.map(([x])=>x*side);
          spans.push([Math.min(...ends),Math.max(...ends)]);
        }
      }
      let edge=32.54;
      for(const [l,r] of spans.sort((a,b)=>a[0]-b[0])){
        if(l>edge+.01)break;
        edge=Math.max(edge,r);
      }
      assert.ok(edge>=41.6,"拱脚缺少托臂 "+side+" / "+z+" @ "+edge);
    }
  }
});

test("实装包和远景的目录一致，门扇与楼层表匹配，不加载独立试玩的替代地形",()=>{
  const ctx=vm.createContext({}),assets=id=>vm.runInContext(fs.readFileSync(path.join(__dirname,"../coast/assets/reaches",id+".js"),"utf8"),ctx);
  ctx.window=ctx;
  assets("distant");
  const [index,packed]=ctx.ReachDistance,bytes=zlib.gunzipSync(Buffer.from(packed,"base64"));
  assert.equal(index.length,plots.length);
  for(const site of plots){
    const [,unit,start,count]=index.find(row=>row[0]===site.id);
    assert.ok(unit>0&&count>0&&start+count*12<=bytes.length);
    assets(site.id);
    const {positions}=ctx.ReachBundle;
    const leaves=Object.values(positions).flat().filter(row=>Array.isArray(row[7]));
    assert.equal(leaves.length,site.plan.doors.length*2,site.name);
    for(const door of site.plan.doors){
      const pair=leaves.filter(row=>row[7][0]===door.id);
      assert.equal(pair.length,2,door.name);
      assert.equal(pair[0][7][1],-pair[1][7][1]);
    }
  }
});
