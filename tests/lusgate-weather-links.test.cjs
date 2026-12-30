"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const read=file=>fs.readFileSync(path.join(__dirname,"..",file+".js"),"utf8");
const wind=require("../coast/lusgate/wind.js"),lib={};
vm.compileFunction(read("vendor/three.file.min"),["window"])(lib);
const T=lib.RiftFileThree;
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+" vs "+b);
const wrap=(v,w)=>v-w*Math.round(v/w);

test("远处的地区地图经过工会边缘不请求城市模型，切换工会与步行仍可加载酒馆内外",async()=>{
  const {Grande}=require("./helpers/campaign.cjs")({survey:true});
  const paint=new Proxy({},{get:()=>()=>paint});
  const scope={Grande,Coast:{},document:{createElement:()=>({getContext:()=>paint})},
    GuildKit:{batches:()=>({add(){},update(){}})},makeGuildLand:()=>()=>{},
    makeGuildFrontier:()=>({eachPlant(){},addNearbyPlants(){},build(){}})};
  vm.runInNewContext(read("coast/guild"),scope);
  const calls=[],scene=new T.Scene(),guild={prepare:async ids=>calls.push(ids),onMaterial(){},model(){}};
  const draw=scope.GrandeCity.build(T,scene,{detail:"light",guild});
  const p={x:Grande.guildX+40,z:78},state={player:p,time:0,localAtlas:true,localZone:"port"};
  for(const z of [346,632]){
    state.localZone=z===346?"port":"lusgate";
    draw(state,true,1/60,440,868,{x:z===346?-142:-875,z});
  }
  assert.equal(calls.length,0);
  state.localZone="guild";
  draw(state,true,1/60,440,868,p);
  assert.equal(calls.length,1);assert.ok(calls[0].has("bar")&&!calls[0].has("interior"));
  draw(state,false,1/60,24,32);
  assert.equal(calls.length,2);assert.ok(calls[1].has("bar")&&calls[1].has("interior"));
});

function street(){
  // Exercise the real street builder. The canvas paint and distant buildings
  // aren't rendered by this CPU test.
  const {Grande}=require("./helpers/campaign.cjs")({survey:true});
  const paint=new Proxy({},{get:()=>()=>paint});
  const scope={Grande,LusgateWind:wind,Coast:{},document:{createElement:()=>({getContext:()=>paint})},
    GuildKit:{batches:()=>({add(){},update(){}})},makeGuildLand:()=>()=>{},
    makeGuildFrontier:()=>({eachPlant(){},addNearbyPlants(){},build(){}})};
  vm.runInNewContext(read("coast/guild"),scope);
  const scene=new T.Scene(),guild={prepare:async()=>{},onMaterial(){},model(){}};
  const draw=scope.GrandeCity.build(T,scene,{detail:"light",guild});
  const player={x:Grande.guildX-81,z:-6};
  const tick=(time,atlas=false)=>draw({time,player},atlas,1/60);
  tick(0);
  return {scene,tick,origin:Grande.guildX};
}

test("工会五串三角旗只弯动下缘，绳、灯、顶边与原 UV 固定，阴影共用变形几何",()=>{
  const {scene,tick,origin}=street(),m=scene.getObjectByName("工会街市 · 三角旗");
  assert.ok(m.castShadow&&m.receiveShadow);
  const {position:p,uv}=m.geometry.attributes,rest=p.array.slice(),tex=uv.array.slice();
  assert.equal(p.count,47*7);
  const decor=m.parent.children.find(o=>o.isGroup&&o.children.some(c=>c.material===m.material&&c.geometry.attributes.position.count>3000));
  const fixed=decor.children.find(c=>c.material===m.material).geometry.attributes.position;
  const before=fixed.array.slice();
  let maxSwing=0;
  for(const t of [2,5.8,7.95,8.1,10,14,16.15,18.7,24.27,34.3]){
    tick(t);
    for(let k=0;k<p.count;k+=7){
      for(const i of [k,k+3])for(let a=0;a<3;a++)assert.equal(p.array[3*i+a],rest[3*i+a]);
      // Both faces of the fold share a seam with no moving gap.
      for(let i=0;i<3;i++){
        assert.equal(p.array[3*(k+1)+i],p.array[3*(k+4)+i]);
        assert.equal(p.array[3*(k+2)+i],p.array[3*(k+6)+i]);
      }
      const tip=3*(k+5),dx=p.array[tip]-rest[tip],dz=p.array[tip+2]-rest[tip+2];
      const root=new T.Vector3().fromBufferAttribute(p,k).lerp(new T.Vector3().fromBufferAttribute(p,k+3),.5);
      const mid=new T.Vector3().fromBufferAttribute(p,k+1).lerp(new T.Vector3().fromBufferAttribute(p,k+2),.5);
      const half=root.distanceTo(new T.Vector3().fromArray(rest,tip))*.5;
      near(root.distanceTo(mid),half);
      near(mid.distanceTo(new T.Vector3().fromBufferAttribute(p,k+5)),half);
      const a=wind.air(origin+root.x,root.z,t,.8);
      if(!a.strength){assert.equal(dx,0);assert.equal(dz,0);continue;}
      assert.ok(dx*a.x+dz*a.z>=-1e-5);
      near(dx*a.z-dz*a.x,0);
      maxSwing=Math.max(maxSwing,Math.hypot(dx,dz));
    }
    assert.deepEqual(uv.array,tex);
  }
  assert.ok(maxSwing>.12&&maxSwing<.43);
  assert.deepEqual(fixed.array,before);
  const version=p.version;tick(34.3);tick(35,true);
  assert.equal(p.version,version);assert.equal(m.parent.visible,false);
  tick(0);assert.deepEqual(p.array,rest);
  assert.equal(scene.getObjectsByProperty("name",m.name).length,1);
});

function autumn(weather=wind,props){
  const focus={x:34,z:-19},player={...focus},port={id:"port"};
  const Coast={byId:new Map([["port",port]]),islands:[],norm:()=>0,deck:()=>false,walkable:()=>true,
    height:(_,x,z)=>2+.035*(x-34)+.021*(z+19)};
  const CoastArt={rng:vm.runInNewContext(read("coast/chart")+"\ncoastRandom"),onPaving:()=>false};
  const surface=(x,z)=>Coast.height(port,x,z)+(Math.abs(x+z*.38-32)<.09?.19:0);
  const ctx={Coast,CoastArt,LusgateWind:weather};
  const season=vm.runInNewContext(read("coast/autumn")+"\nAutumnCoast",ctx);
  const finish=vm.runInNewContext(read("coast/finish")+"\nCoastFinish",ctx);
  const scene=new T.Scene(),flora=new T.Scene();
  const yard={plan:{F:2,D:4},local:(x,z)=>({x:z+19,z:34-x})};
  Coast.reaches={byId:new Map([["port",yard]])};
  const {clippings}=finish.flora(T,flora,{props:[]},{value:0});
  props??=[[34,-27],[27,-15],[43,-19],[34,-11]].map(([x,z],j)=>({x,z,key:j===1?"grove":"thrift",scale:1,zone:"port"}));
  const update=season.plant(T,scene,{props},surface);
  const tick=(t,map=false,inside=false)=>update(t,map,focus,()=>true,null,inside,player,clippings);
  return {tick,scene,player,focus,yard,Coast,CoastArt,surface,clippings,leaves:scene.children[0]};
}

test("港口碎穗与弯叶从已铺草簇和树下卷起，跟实际风向翻动，贴地落下，不随镜头循环",()=>{
  const {tick,scene,leaves,clippings,focus,yard,surface}=autumn();
  assert.ok(leaves.isInstancedMesh&&leaves.material.isMeshLambertMaterial);
  assert.equal(leaves.instanceMatrix.count,5);
  assert.equal(clippings[0].attributes.position.count,8);
  assert.equal(clippings[1].attributes.position.count,28);
  const m=new T.Matrix4(),v=new T.Vector3(),kinds=new Set(),sources=[];
  tick(0);assert.ok(!leaves.visible);
  for(const tile of scene.children.slice(1)){
    const {position,uv}=tile.geometry.attributes;
    for(let i=0;i<position.count;){
      const leaf=uv.getY(i+2)===.5,j=i+(leaf?2:1);
      sources.push([(position.getX(i)+position.getX(j))*.5,position.getZ(i)]);
      i+=leaf?4:3;
    }
  }
  let lifted=0,loops=0,tracked=0,peak=0,still=0,old=[];
  for(let j=1;j<=1500;j++){
    const t=j/30,now=[];
    focus.x=j%2?41:28; // camera, never the world anchor
    tick(t);
    if(!leaves.visible){if(old.length)loops++;old=[];still++;continue;}
    kinds.add(leaves.geometry);
    assert.ok(leaves.count>0&&leaves.count<=5);
    const points=leaves.geometry.attributes.position;
    for(let i=0;i<leaves.count;i++){
      leaves.getMatrixAt(i,m);
      const a=m.elements,x=a[12],z=a[14],height=a[13]-surface(x,z);
      peak=Math.max(peak,height);
      assert.ok(height>=0&&height<1.26);
      const q=yard.local(x,z);
      assert.ok(Math.abs(q.x)>=yard.plan.F||Math.abs(q.z)>=yard.plan.D);
      for(let k=0;k<points.count;k++){
        v.fromBufferAttribute(points,k).applyMatrix4(m);
        assert.ok(v.y>surface(v.x,v.z)-.001,"草叶穿入路沿");
      }
      const moved=old.some(([u,w])=>{
        const a=wind.air(u,w,t),dx=x-u,dz=z-w,d=dx*a.x+dz*a.z;
        return Math.abs(dx*a.z-dz*a.x)<1e-5&&d>=-1e-5&&d<=3.65*a.strength/30+1e-5;
      });
      if(moved)tracked++;
      else{
        assert.ok(height<.08,"从空中出现 "+height);
        assert.ok(sources.some(([u,w])=>Math.hypot(u-x,w-z)<.32),"从空地出现");
        lifted++;
      }
      now.push([x,z]);
    }
    old=now;
    const revision=leaves.instanceMatrix.version;tick(t);
    assert.equal(leaves.instanceMatrix.version,revision);
  }
  assert.ok(loops>=8&&lifted>=20&&tracked>400&&still>300&&peak>.65);
  assert.equal(kinds.size,2);
  for(const g of clippings)assert.ok(kinds.has(g));
  assert.equal(scene.children.filter(m=>m.isInstancedMesh).length,1);
});

test("无草地、平静、室内、码头、地图、换区和湿地不刷风穗，阵风停止不逆飘",()=>{
  let strength=.9;
  const air={air(x,z,time,exposure,out){return Object.assign(out,{x:1,z:0,strength});}};
  const {tick,leaves,Coast,CoastArt,player}=autumn(air);
  tick(0);tick(.04);tick(.1);assert.ok(leaves.visible);
  const x=leaves.instanceMatrix.array[12];strength=0;tick(.14);
  near(leaves.instanceMatrix.array[12],x);
  for(let j=5;j<38;j++)tick(j*.04);
  assert.ok(!leaves.visible);
  strength=1;
  for(const [map,inside] of [[true,false],[false,true]]){
    tick(0);tick(.04);assert.ok(leaves.visible);
    tick(.08,map,inside);assert.ok(!leaves.visible);
  }
  tick(.12);tick(.16);assert.ok(leaves.visible);
  player.x+=40;tick(.2);assert.ok(!leaves.visible);
  player.x-=40;
  for(const [object,key,value] of [[Coast,"homes",{room:()=>true}],[Coast,"walkable",()=>false],
    [Coast,"deck",()=>true],[Coast,"height",()=>.42],[CoastArt,"onPaving",()=>true],
    [Coast,"norm",()=>1.15]]){
    const before=object[key];object[key]=value;
    for(let j=0;j<40;j++){tick(j*.05);assert.ok(!leaves.visible,key);}
    object[key]=before;
  }
  const empty=autumn(air,[]);
  for(let j=0;j<40;j++){empty.tick(j*.05);assert.ok(!empty.leaves.visible);}
});

function shower(full,weather=wind){
  // Isolate the private rain factory from the unrelated actors and sea GLBs.
  const r={landscape:{}},source=read("coast/north-ebisdo-scene");
  vm.runInNewContext(source.replace("  r.mount=function","  r.rain=rain; r.mount=function"),
    {GrandeRegion:r,LusgateWind:weather});
  const world=new T.Group(),clock={value:0},storm={value:0},origin={value:new T.Vector3()};
  const updraft={value:1},drizzle={value:1},p={x:-338,z:-359};
  const update=r.rain({T,world,full,clock,storm,origin,updraft,drizzle});
  const [rain,fog,rising]=world.children;
  const tick=(t,s={},atlas=false)=>{clock.value=t;update({atlas,s,p});};
  return {rain,fog,rising,tick,p,storm,origin,updraft,drizzle};
}

test("北岸高低画质雨幕顺风只积分一次，雨尾朝上风，停风仍下落，风暴切换和卡帧不跳相位",()=>{
  for(const full of [false,true]){
    const {rain,tick,p,storm,origin,drizzle}=shower(full);
    const {rainFlow,fall}=rain.material.uniforms,v=rainFlow.value;
    const shader=rain.material.vertexShader;
    assert.match(shader,/seed\.xy\*q-origin\.xz\+rainFlow\.xy/);
    assert.match(shader,/p\.xz-=rainFlow\.zw\*\(position\.y\*size\)\/\(23\.\*rate\*\(\.57\+\.28\*storm\)\)/);
    assert.doesNotMatch(shader,/2\.63,-\.76|size\*\.129/);
    const count=full?3360:2176;
    tick(0);assert.equal(rain.geometry.instanceCount,count);
    let moving=0,still=0;
    drizzle.value=.617;
    for(let j=1;j<=400;j++){
      const prev=v.clone(),t=j*.08,start=fall.value;
      storm.value=.5+.5*Math.sin(t*.74);
      tick(t);
      const a=wind.air(p.x,p.z,t),speed=a.strength*(4.6+1.2*storm.value);
      near(v.z,a.x*speed);near(v.w,a.z*speed);
      near(wrap(v.x-prev.x,43),v.z*.08);near(wrap(v.y-prev.y,72),v.w*.08);
      near(fall.value-start,.08*(.57+.28*storm.value));
      if(!speed){assert.equal(v.x,prev.x);assert.equal(v.y,prev.y);still++;}else moving++;
      const same=v.clone(),level=fall.value;
      origin.value.set(j*.21,3,j*-.35);tick(t);
      assert.deepEqual(v,same);assert.equal(fall.value,level);
    }
    assert.ok(moving>200&&still>20);
    assert.equal(rain.geometry.instanceCount,Math.floor(count*drizzle.value));
    const before=fall.value;storm.value=1;tick(33.1);near(fall.value-before,.25*.85);
    tick(0);assert.equal(fall.value,0);assert.equal(v.length(),0);
  }
});

test("室内、下层廊道和地图收起雨、雾、逆流，露天平台和原上升水珠仍然生效",()=>{
  const {rain,fog,rising,tick,updraft}=shower(false);
  const reach={inside:true,plot:{id:"north-ebisdo",H:6.4},local:{z:5},level:12.8};
  const check=(expected)=>assert.deepEqual([rain.visible,fog.visible,rising.visible],expected);
  const off=[false,false,false],on=[true,true,true];
  tick(2);check(on);
  tick(2.1,{dwelling:{current:{region:"north"}}});check(off);
  tick(2.2,{reach});check(off);
  reach.level=3*reach.plot.H;
  tick(2.3,{reach});check(on);
  reach.local.z=1;tick(2.4,{reach});check(off);
  tick(2.5,{},true);check(off);
  updraft.value=0;tick(2.6);check([true,true,false]);
  assert.equal(rising.material.uniforms.updraft,updraft);
  const offline=shower(false,null);offline.tick(4);
  assert.equal(offline.rain.material.uniforms.rainFlow.value.length(),0);
  assert.ok(offline.rain.material.uniforms.fall.value>0);
});
