"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const field=require("../coast/lusgate/mesh/meadow-mask.js");
const {plot}=require("../coast/lusgate/meadow.js");
const {ctx:g,Coast:c}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const up=c.uplands,city=c.byId.get("lusgate"),{terrain,pathX}=g.SunWalk;
const [x0,z0,x1,z1]=field.bounds;

function random(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function clear(x,z){
  assert.equal(field.density(x,z),0);
  assert.equal(field.at(x,z),null);
  assert.ok(Number.isNaN(field.height(x,z)));
}
function yard({x,z}){clear(x+city.x,z+city.z);}

test("蓝草采样跟随镇内、山口和新岸的可走高程，边界内插不跨层",()=>{
  const rand=random(15300),out={},counts=[0,0,0];
  function check(x,z){
    const h=field.at(x,z,out);
    if(!h)return;
    assert.equal(out,h);
    assert.ok(h.density>0&&h.density<=1);
    assert.equal(field.density(x,z),h.density);
    assert.equal(field.height(x,z),h.y);
    assert.ok(Number.isFinite(h.dx)&&Number.isFinite(h.dz));
    assert.ok(c.walkable(x,z)&&!c.deck(x,z));
    assert.ok(Math.abs(c.floor(x,z)-h.y)<.01,"草根高程 "+[x,z,h.y]);
    assert.ok(up.track(x,z)>2.3);
    if(c.land(x,z)===city){
      assert.equal(terrain.sample(x-city.x,z-city.z)?.kind,"meadow");
      counts[0]++;
    }else{
      const u=up.at(x,z);
      assert.equal(u?.b.to,"lusgate");
      if(u.b.coast){assert.ok(u.y>1.85);counts[2]++;}
      else{assert.ok(u.b.pass&&u.t>.5);counts[1]++;}
    }
  }
  // These three quarter cells have a cut through their interior.
  for(const [x,z] of [[-1065.552,673.333],[-684.441,665.92],[-889.293,796.678]])check(x,z);
  for(let i=0;i<16000;i++)check(x0+(x1-x0)*rand(),z0+(z1-z0)*rand());
  for(const n of counts)assert.ok(n>400,"原生、山口、新岸覆盖 "+counts);
  for(const v of [NaN,Infinity,-Infinity,x0-2,x1+2])clear(v,z0);
});

test("主路、街巷、马道、树根、守望厅和每户室内门槛留空",()=>{
  for(const line of up.paths)for(let i=1;i<line.length;i++){
    const [x,z]=line[i-1],[u,v]=line[i],dx=u-x,dz=v-z,length=Math.hypot(dx,dz);
    for(let s=0;s<length;s++)for(const r of [-2,0,2])
      clear(x+(dx*s-dz*r)/length,z+(dz*s+dx*r)/length);
  }
  for(let z=-31;z<=144;z+=.5)yard({x:pathX(z),z});
  for(const [x,z] of g.LusgateSurvey.floors)yard({x,z});
  for(const [x,z] of g.LusgateSurvey.trees)yard({x,z});
  for(const h of terrain.houses.byId){
    yard(h);
    for(const [u,v] of h.plan.player)yard(h.toWorld(u*.85,v*.85));
    for(const d of h.doors)for(const run of [-.25,0,.25])yard(d.at(run));
  }
});

function verifyDoorsteps(mask,homes){
  // The camera may cut the wall while the player still stands outside.
  // Account for the full square that a lattice point can emit into, not
  // just the door centre and not just the tufts in today's random draw.
  const margin=2.55+Math.SQRT1_2*.5;
  let doors=0;
  for(const h of homes){
    const w=h.sx*({town:4.92,terrace:6.79,hall:3.42})[h.type];
    const d=h.sz*({town:2.91,terrace:4.04,hall:5.28})[h.type];
    const approach=h.doors.map(q=>q.at(1.75));doors+=approach.length;
    const a=Math.round(h.x)+city.x,b=Math.round(h.z)+city.z;
    for(let z=b-14;z<=b+14;z+=.5)for(let x=a-14;x<=a+14;x+=.5){
      if(!mask.density(x,z))continue;
      const {u,v}=h.local(x-city.x,z-city.z);
      function distance(width,depth,offset=0){
        return Math.hypot(Math.max(0,Math.abs(u*h.sx-offset)-width),Math.max(0,Math.abs(v*h.sz)-depth));
      }
      assert.ok(distance(w,d)>=margin,"草叶扫进墙内 "+[h.index,x,z]);
      if(v*h.sz>d)for(const [i,p] of approach.entries()){
        const stop=h.local(p.x,p.z),q=h.doors[i];
        assert.ok(distance(.94,stop.v*h.sz,q.u*h.sx)>=margin,"草叶扫到台阶 "+[h.index,i,x,z]);
      }
    }
  }
  return doors;
}

test("近景原株与远景草叶受强风和脚步同时推压，仍避让全部外墙、门阶和门前落脚点",()=>{
  // The shader rotates a pair of components, leaving the tangent alone.
  // Its swept radius is bounded by the 3D norm before bending, plus foot
  // pressure and the transverse ripple. Include the near scan's 16% boost.
  const scale=.449+.32+.146*(.71+.43)+.052;
  const reach=(x,z,y,k)=>scale*k*(Math.hypot(x,z,y)+.46+.19+.055);
  assert.ok(reach(1.18*.74,.799*.81,1,1.16)<2.55);
  assert.ok(reach(.95,.43,1.01,1)<2.55);
  const homes=terrain.houses.byId;
  assert.equal(homes.length,100);
  assert.equal(verifyDoorsteps(field,homes),199);
  assert.ok(homes.some(h=>h.index>=homes.length));
});

test("旧页保留的引水廊人家等到新版草坡载入时按原屋避让，不遮盖已腾出的新地",()=>{
  const fs=require("node:fs"),vm=require("node:vm");
  const homes=require("../coast/lusgate/homes.js");
  const old=homes.create([["town",-53.3589,.663347,37.9968,-.0793,1.0287,1.085,1.1376,133]]);
  const h=old.get(133),cx=city.x+h.x,cz=city.z+h.z;
  assert.equal(h.name,"引水廊人家");
  assert.ok(!terrain.houses.get(133)&&field.density(cx,cz)>.5);
  const context={SunWalk:{terrain:{houses:old}}};
  vm.runInNewContext(fs.readFileSync(require.resolve("../coast/lusgate/mesh/meadow-mask.js"),"utf8"),context);
  const guarded=context.LusgateMeadow;
  assert.equal(guarded.at(cx,cz),null);
  assert.equal(verifyDoorsteps(guarded,old.byId),2);
  // Reapplying a house exclusion must not offset the height predictor
  // outside that house, including cells later in the compressed stream.
  for(const [x,z] of [[103,72],[88,39],[-46,81],[74,55],[128,57]]){
    const X=x+city.x,Z=z+city.z;
    assert.equal(guarded.density(X,Z),field.density(X,Z));
    assert.equal(guarded.height(X,Z),field.height(X,Z));
  }
});

test("腾出的牧坡有连片可走草地，马场、两座工坊和巡街人行线保持清爽",()=>{
  // One-metre sample centres. Count neighbouring roots only if a player
  // can actually cross the gap along this grade, including at old kerbs.
  function patch(x0,z0,w,h){
    const plants=new Set();
    for(let z=0;z<h;z++)for(let x=0;x<w;x++)
      if(field.density(city.x+x0+x,city.z+z0+z))plants.add(z*w+x);
    let largest=0;
    for(const seed of plants){
      const stack=[seed];plants.delete(seed);
      let n=0;
      while(stack.length){
        const k=stack.pop(),x=k%w,z=Math.floor(k/w);
        n++;
        for(const step of [-1,1,-w,w]){
          const j=k+step;
          if(!plants.has(j)||Math.abs(j%w-x)>1)continue;
          if(!terrain.clear(x0+x,z0+z,x0+j%w,z0+Math.floor(j/w)))continue;
          plants.delete(j);stack.push(j);
        }
      }
      largest=Math.max(n,largest);
    }
    return largest;
  }
  assert.ok(patch(70,32,87,64)>3600);
  assert.ok(patch(53,96,79,44)>1600);
  assert.ok(patch(-57,43,34,51)>1050);
  // A rider can reach both yards via the real crystal outcrops.
  const stops=[city.camp,[60,98],[103,72],[88,39],[145.5,37],[146,17]];
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1],b=stops[i];
    assert.ok(terrain.route(...a,...b)?.length&&terrain.route(...b,...a)?.length);
  }
  for(const [x,z] of [[24,4.8],[12.8,115.75],[34.2,108.25],[145.5,18.35],[7.85,92.5],
                      [13.2064,37.8],[29.5433,84.1],[16.82,-143.64]])yard({x,z});
  for(const {route:[a,b,u,v]} of g.LusgateTour.walkers)
    for(let i=0;i<=40;i++)yard({x:a+(u-a)*i/40,z:b+(v-b)*i/40});
});

test("街砖在真实树根退让，原 UV 石板、马圈沙地和内街各自保留",async()=>{
  const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
  const sharp=require("sharp"),window={};
  for(const file of ["town","mesh/paving-map"])
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../coast/lusgate",file+".js"),"utf8"),{window});
  const {blend,pave}=window.LusgatePaving;
  assert.ok(pave.startsWith("data:image/webp;base64,"));
  const {data,info}=await sharp(Buffer.from(blend.split(",")[1],"base64")).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const {rx,rz}=g.LusgateSurvey;
  assert.equal(info.channels,3);
  const at=(x,z,k=0)=>data[3*(Math.floor((x+rx)*5)+Math.floor((z+rz)*5)*info.width)+k];
  assert.equal(info.width,10*rx);assert.equal(info.height,10*rz);
  assert.ok(at(24,4.8)>240&&at(12.8,115.75,1)>240);
  for(const [x,z] of [[103,72],[88,39],[-46,81],[74,55],[128,57]])assert.equal(at(x,z),0);
  const {M}=require("../coast/lusgate/layout.js");
  const seats=window.LusgateLanes.filter(([k])=>k==="lu-treeseat");
  let bare=0;
  for(const [key,x,y,z,a,sx,sy,sz,b] of window.LusgateTown){
    if(!b.startsWith("tree_"))continue;
    const m=M(x,y,z,a,sx,sy,sz);
    const u=key==="grove"?.086:key==="pine"?.01:.012,v=key==="grove"?.024:key==="pine"?0:-.021;
    const X=x+u*m[0]+v*m[2],Z=z+u*m[8]+v*m[10];
    if(seats.some(([,s])=>Math.hypot(X-s[3],Z-s[11])<.04))continue;
    assert.ok(at(X,Z)<12,"树干穿过铺砖 "+[X,Z]);
    if(at(X,Z,1)>150&&at(X,Z,2)>100)bare++;
  }
  assert.ok(bare>0);
});

test("海上、沙滩禁种，新增草坡连到原有的半米遮罩",()=>{
  let shore=0,grass=0,sand=0;
  for(const b of up.coastBoxes)if(b.id==="lusgate"){
    for(let z=b.z;z<=b.Z;z+=5)for(let x=b.x;x<=b.X;x+=5){
      const u=up.at(x,z);
      if(!u){if(!c.land(x,z))clear(x,z);continue;}
      if(!u.b.coast||u.b.to!=="lusgate")continue;
      if(u.y<1.85){clear(x,z);sand++;continue;}
      shore++;
      if(field.at(x,z))grass++;
    }
  }
  assert.ok(sand>25&&shore>500&&grass>shore*.35,JSON.stringify({sand,shore,grass}));
});

test("南路石板能斜穿，通往草坡的车辙跨过旧城界仍可双向通行",()=>{
  const courses=g.LusgateSurvey.floors.filter(q=>q[9]===2&&q[1]>138);
  assert.equal(courses.length,4);
  function trace(points,step,open=false){
    let y;
    for(const [x,z]of points){
      const h=c.floor(x,z);
      assert.ok(c.walkable(x,z),"石板边缘卡脚 "+[x,z]);
      if(y!=null)assert.ok(Math.abs(h-y)<step,"坡面高差 "+[x,z,h-y]);
      if(open)clear(x,z);
      y=h;
    }
  }
  // Sweep the full soles across each stone's two long sides and joints.
  for(const [x,z,a,b,d,e]of courses)for(const k of [-.86,-.43,0,.43,.86]){
    const cut=Array.from({length:71},(_,i)=>{
      const u=(i-35)/25,v=k+u*.15;
      return [city.x+x+a*u+d*v,city.z+z+b*u+e*v];
    });
    trace(cut,.3);
  }
  const path=[[-828.38,771],...courses.map(q=>[city.x+q[0],city.z+q[1]]),
    [-819.28,788.71],[-817.38,792.16],[-813.90,797.27],[-812.23,802.07]];
  const line=[];
  for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[a,b]=path[i];
    for(let j=0;j<70;j++)line.push([x+(a-x)*j/70,z+(b-z)*j/70]);
  }
  assert.equal(c.land(...line[0]),city);
  assert.equal(up.at(...line.at(-1))?.b.to,"lusgate");
  trace(line,.11,true);
  trace(line.reverse(),.11,true);
  const [x,z]=courses.at(-1);
  assert.ok(terrain.route(x,z,...city.camp)?.length);
  assert.ok(terrain.route(...city.camp,x,z)?.length);
});

test("实机草丛的落点和切面匹配，重复访问同一地块不会重新撒种",()=>{
  const rand=random(32749);
  let plots=0,roots=0;
  for(let i=0;i<60;i++){
    const col=Math.floor((x0+rand()*(x1-x0))/6),row=Math.floor((z0+rand()*(z1-z0))/6);
    const a=plot(field,col,row);
    if(!a.data.length)continue;
    if(!plots++)assert.deepEqual(a,plot(field,col,row));
    for(let j=0;j<a.data.length;j+=8){
      const x=a.data[j],y=a.data[j+1],z=a.data[j+2];
      assert.ok(Math.abs(y+.025-c.floor(x,z))<.01);
      assert.ok(up.track(x,z)>2.3);
      assert.ok(Number.isFinite(a.data[j+6]+a.data[j+7]));
      roots++;
    }
  }
  assert.ok(plots>6&&roots>1000);
});

test("横穿草坡时近景原株逐渐交替，不抢走脚边草丛或增加两档面数",async()=>{
  const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
  const source=k=>fs.readFileSync(path.join(__dirname,"..",k+".js"),"utf8"),engine={};
  vm.compileFunction(source("vendor/three.file.min"),["window"])(engine);
  const T={...engine.RiftFileThree,TextureLoader:class{async loadAsync(){return new T.Texture();}}};
  const env={LusgateWind:require("../coast/lusgate/wind.js"),LusgateMeadow:field,
    CoastPlatform:{browser:{assets:{script:async()=>{}}}},performance,console};
  vm.runInNewContext(source("coast/lusgate/meadow"),env);
  // Bind the actual foreground scan without decoding its image in Node.
  const window={LusgateAssets:{}};
  vm.runInNewContext(source("coast/lusgate/mesh/grass.glb"),{window});
  const b=Buffer.from(window.LusgateAssets.grass,"base64"),size=b.readUInt32LE(12);
  const doc=JSON.parse(b.toString("utf8",20,20+size)),p=doc.meshes[0].primitives[0];
  function attribute(k,n){
    const a=doc.accessors[k],v=doc.bufferViews[a.bufferView];
    const data=a.componentType===5123?Uint16Array:Float32Array;
    return new T.BufferAttribute(new data(b.buffer,b.byteOffset+28+size+v.byteOffset+(a.byteOffset||0),n*a.count),n);
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(attribute(p.indices,1));
  geometry.setAttribute("position",attribute(p.attributes.POSITION,3));
  geometry.setAttribute("uv",attribute(p.attributes.TEXCOORD_0,2));
  assert.equal(geometry.index.count,7810*3);
  for(const low of [true,false]){
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,1.73,.08,2400);
    const region={...city,base:18,sward:{bounds:{minX:-204,minZ:-172,extent:408},scan:{geometry,material:{}}}};
    const state={time:0,player:{},arch:{world:{p:{kind:"meadow"}}}};
    const draw=env.LusgatePasture.create(T,scene,region,low,()=>{});
    await region.preparePasture();
    const group=scene.children[0],old=new Map(),roots=new Map();
    let revision,transitions=0,peak=0;
    for(let j=0;j<116;j++){
      const x=77+j*.233,z=61+5*Math.sin(j*.022),X=city.x+x,Z=city.z+z;
      const y=terrain.sample(x,z).y;
      state.player.x=X;state.player.z=Z;state.arch.world.p.y=y;
      camera.position.set(X,region.base+y+16,Z+19);
      camera.lookAt(X+.7,region.base+y+1.45,Z-2);camera.updateMatrixWorld();
      state.time+=.04;draw.update(state,camera,false,.04);
      const [lower,close]=group.children,base=lower.geometry,near=close.geometry;
      assert.equal(group.children.length,2);
      assert.equal(near.index,geometry.index);
      assert.equal(near.attributes.uv,geometry.attributes.uv);
      assert.equal(close.material.uniforms.luFront,lower.material.uniforms.luFront);
      assert.ok(base.instanceCount<=(low?8600:18400)&&near.instanceCount<=(low?5:16));
      peak=Math.max(peak,near.instanceCount);
      const grass=base.attributes.seedling.data;
      if(grass.version!==revision){
        revision=grass.version;roots.clear();
        for(let i=0;i<base.instanceCount*8;i+=8)if(grass.array[i+5]<=.029)
          roots.set(grass.array[i]*4096+grass.array[i+2],i);
      }
      const now=new Map(),a=near.attributes.seedling.data.array;
      for(let i=0;i<near.instanceCount*8;i+=8){
        const key=a[i]*4096+a[i+2],n=roots.get(key);
        assert.ok(n!==undefined);
        for(const k of [0,1,2,4,5,6,7])assert.equal(a[i+k],grass.array[n+k]);
        // This high camera always sees the player-side fade. A root
        // farther than 5.35 m is already at zero in the vertex shader.
        const r=Math.hypot(X-a[i],Z-a[i+2]);
        const t=Math.max(0,Math.min(1,(r-2.9)/(5.35-2.9)));
        const weight=a[i+3]/(grass.array[n+3]*1.16)*(1-t*t*(3-2*t));
        if(weight>.01&&weight<.99)transitions++;
        if(j)assert.ok(Math.abs(weight-(old.get(key)||0))<.31,"新原株突然弹出");
        now.set(key,weight);
      }
      for(const [key,value] of old)if(!now.has(key))assert.ok(value<.15,"活跃原株直接消失");
      old.clear();for(const [k,v] of now)old.set(k,v);
    }
    assert.equal(peak,low?5:16);assert.ok(transitions>30);
    state.arch.world.p.kind="room";draw.update(state,camera,false,.04);
    assert.equal(group.visible,false);
  }
});
