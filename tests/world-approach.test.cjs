"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {Coast,GrandeWorld}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const source=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const lib={};
vm.compileFunction(source("vendor/three.file.min.js"),["window"])(lib);
const T=lib.RiftFileThree;
const script=new vm.Script(source("coast/world-view.js")+"\nstreamWorld");
const turn=()=>new Promise(resolve=>setImmediate(resolve));

function setup(id,{arrived=false,loading,detail="light",chart=Coast}={}){
  const b=Coast.bridges.find(b=>b.to===id),pass=!!b.pass;
  const scene=new T.Scene(),sun=new T.DirectionalLight(0xffebc5,2.24),hemi=new T.HemisphereLight(0xe4f2ff,0xac9994,1.34);
  scene.background=new T.Color(0x275762);
  scene.fog=new T.Fog(0xe4d2b7,10000,20000);
  const renderer={toneMapping:T.NoToneMapping,toneMappingExposure:1,localClippingEnabled:false};
  const sky=pass?new T.Texture():null;
  const fog=pass?new T.FogExp2(0xc5deec,.00312):new T.Fog(0xa588ce,32,106);
  const relief=new T.Group(),loads=[];
  const r={...GrandeWorld.get(id),templates:arrived,relief:async()=>relief,
    async prepare(_,mode){loads.push(mode);await loading;},
    mount({scene,sun,hemi}){
      scene.background=new T.Color(0xa9d9fc);
      scene.fog=fog;
      sun.color.set(0xffe4b5);sun.intensity=2.76;
      hemi.groundColor.set(0xc4b4af);hemi.intensity=1.84;
      return {sky,update(){}};
    }
  };
  const world={regions:new Map([[id,r]]),at:p=>GrandeWorld.at(p)?.id===id?r:undefined};
  const stream=script.runInNewContext({Coast:chart,GrandeWorld:world,CoastDelivery:{catalog:{}},GrandeAtlasLOD:{}});
  const api=stream({T,scene,sun,hemi,renderer,library:{arrival:arrived?r:null,detail},redraw(){},
    platform:{time:()=>10,idle:fn=>fn()}});
  const point=t=>Coast.crossing(b,t);
  const draw=(p,atlas=false,game)=>{
    api.update({p,game,s:{localAtlas:atlas,localZone:id},atlas,inView:()=>false});
    return api.approach?.blend??0;
  };
  return {api,b,point,draw,scene,sun,hemi,fog,renderer,sky,loads,relief};
}

test("海岸与三处外景按距离双向渐变，跨测绘边界前已衔接各自雾场",()=>{
  for(const id of ["north-ebisdo","plorant","lusgate"]){
    const {api,draw,point,scene,sun,hemi,fog,renderer,sky}=setup(id,{arrived:true});
    const samples=[];
    let prev=0;
    for(let j=0;j<=300;j++){
      const blend=draw(point(j/300));
      assert.ok(blend>=prev-1e-6&&blend-prev<.03,id+" "+j);
      assert.ok(Math.abs(sun.intensity-(2.24+.52*blend))<1e-6);
      assert.ok(Math.abs(hemi.intensity-(1.34+.5*blend))<1e-6);
      if(blend>0&&blend<1){
        assert.equal(api.approach.id,id);
        assert.notEqual(scene.fog,fog);
        if(sky){
          assert.equal(scene.environment,sky);
          assert.ok(Math.abs(scene.environmentIntensity-.74*blend)<1e-6);
          assert.ok(Math.abs(scene.fog.density-.00312*blend)<1e-6);
        }else assert.ok(scene.fog.far>106);
      }
      samples.push(blend);prev=blend;
    }
    assert.equal(samples[0],0);assert.equal(samples.at(-1),1);
    assert.equal(scene.fog,fog);
    assert.equal(sky?fog.density:fog.far,sky ? .00312 : 106);
    if(sky)assert.equal(scene.background,sky);
    for(let j=300;j>=0;j--)assert.equal(draw(point(j/300)),samples[j]);
    assert.equal(api.approach,null);
    assert.equal(scene.background.getHex(),0x275762);
    assert.equal(scene.environment,null);
    assert.equal(scene.fog,null);
    assert.equal(renderer.toneMapping,T.NoToneMapping);
    assert.equal(renderer.toneMappingExposure,1);
    assert.equal(renderer.localClippingEnabled,false);
  }
});

test("驿路上先预载后显景，慢速网络保留完整地面，未过山口时不会被加载提示拦下",async()=>{
  for(const detail of ["light","full"]){
    let finish;
    const loading=new Promise(resolve=>finish=resolve);
    const {api,draw,point,scene,loads}=setup("lusgate",{detail,loading});
    draw(point(.18));
    assert.deepEqual(loads,[]);
    draw(point(.4));
    assert.deepEqual(loads,[detail]);
    assert.equal(api.blocked(point(.49)),"");
    assert.equal(api.blocked(point(.51)),"");
    assert.match(api.blocked(point(.86)),/载入卢斯盖特/);
    assert.equal(api.ready("lusgate"),false);
    finish();await turn();
    assert.equal(api.blocked(point(.86)),"");
    assert.equal(api.ready("lusgate"),true);
    draw(point(.4));
    const group=scene.getObjectByName("land-lusgate");
    assert.ok(group&&!group.visible);
    assert.ok(draw(point(.8))>0&&group.visible);
    assert.deepEqual(loads,[detail]);
  }
});

test("群岛与未解锁的北岸保持独立，开放北崖后从南岸提前预载一次",async()=>{
  const {draw,point,loads,api}=setup("north-ebisdo");
  const [x,z]=Coast.warps.star;
  draw({x,z});
  draw(point(.39),false,{passageLock:()=>1});
  assert.deepEqual(loads,[]);
  draw(point(.39),false,{passageLock:()=>0});
  await turn();
  assert.equal(api.ready("north-ebisdo"),true);
  assert.deepEqual(loads,["light"]);
  assert.equal(draw({x,z}),0);
});

test("延伸海岸归属本区，读档时等本区载入，沿岸行走不检查跨区封锁",async()=>{
  for(const id of ["north-ebisdo","plorant","lusgate"]){
    const r=GrandeWorld.get(id),cape={x:r.x-r.rx-145,z:r.z-70};
    const b={from:id,to:id,coast:true};
    const chart={...Coast,deck:()=>null,uplands:{at:()=>({b,y:3,t:1})}};
    const {api,draw,loads,scene,fog}=setup(id,{chart});
    const game={passageLock(){assert.fail("本区岬角不能当成远行驿路");}};
    draw(cape,true,game);await turn();
    assert.deepEqual(loads,[]);
    assert.match(api.blocked(cape),/载入/);
    await turn();
    assert.equal(api.blocked(cape),"");
    assert.equal(draw(cape,false,game),1);
    assert.equal(scene.fog,fog);
    assert.deepEqual(loads,["light"]);
    assert.ok(scene.getObjectByName("land-"+id).visible);
    b.from=b.to="guild";
    assert.equal(draw(cape,false,game),0);
    assert.equal(api.blocked(cape),"");
  }
});

test("实测岬角上的高地与滩涂均保持所属城镇的场景和光照",()=>{
  const game={passageLock(){assert.fail("岬角不应触发远行锁");}};
  const boxes=Coast.uplands.coastBoxes;
  for(const id of ["plorant","lusgate"]){
    const {api,draw,scene,fog}=setup(id,{arrived:true});
    const group=scene.getObjectByName("land-"+id);
    let high=0,low=0;
    for(const box of boxes){
      if(box.id!==id)continue;
      for(let x=box.x+1;x<box.X;x+=9)for(let z=box.z+1;z<box.Z;z+=9){
        const ground=Coast.uplands.at(x,z);
        if(!ground?.b.coast||ground.b.to!==id||!Coast.walkable(x,z))continue;
        if(ground.y<3)low++;
        if(ground.y>12)high++;
        assert.equal(api.blocked({x,z}),"");
        assert.equal(draw({x,z},false,game),1);
        assert.ok(group.visible&&scene.fog===fog);
      }
    }
    assert.ok(low>0&&high>0,id+" 高岸和低滩都应纳入测绘");
  }
});

test("从驿路两侧的山坡接近也能预取和渐变，浏览地图不触发整片场景加载",async()=>{
  for(const id of ["north-ebisdo","plorant","lusgate"]){
    const {b,draw,loads,api,relief}=setup(id);
    let hillside;
    for(const d of [-65,65,-45,45,-30,30]){
      const p=Coast.crossing(b,.78),x=p.x-p.dz*d,z=p.z+p.dx*d;
      if(Coast.uplands.at(x,z)?.b===b&&Coast.walkable(x,z)){hillside={x,z};break;}
    }
    assert.ok(hillside,id);
    assert.equal(Coast.deck(hillside.x,hillside.z),undefined);
    draw(hillside,true);await turn();draw(hillside,true);
    assert.deepEqual(loads,[]);
    assert.equal(relief.visible,true);
    assert.equal(api.approach,null);
    draw(hillside);await turn();
    assert.equal(relief.visible,false);
    assert.deepEqual(loads,["light"]);
    assert.ok(draw(hillside)>0,id);
    assert.equal(api.approach.id,id);
    draw(hillside,true);
    assert.equal(api.approach,null);
  }
});
