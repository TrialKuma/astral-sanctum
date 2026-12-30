"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const {ctx,Coast:c,CoastArt:art,GrandeWorld}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const read=file=>fs.readFileSync(path.join(__dirname,"..","coast",file),"utf8");

test("四条主坡在地块与场景线程共用渐变，偏色不越过两端或改变路肩 UV",()=>{
  const worker=vm.runInContext(read("uplands.js")+"\nmakeUplands",ctx)(c,ctx.GrandeUplands,false);
  const routes=c.bridges.filter(b=>b.banks);
  assert.deepEqual(Array.from(routes,b=>b.to).sort(),["guild","lusgate","north-ebisdo","plorant"]);
  const pigment={guild:"#908958",port:"#ADB070",plorant:"#796586","north-ebisdo":"#607D88",lusgate:"#4A698E"};
  for(const b of routes){
    let count=0;
    for(let j=0;j<=100;j++){
      const t=j/100,p=c.crossing(b,t);
      for(const d of [-18,-5,0,5,18]){
        const x=p.x-p.dz*d,z=p.z+p.dx*d;
        const a=c.uplands.sample(x,z,b,t,p.y);
        assert.deepEqual(a,worker.sample(x,z,b,t,p.y,false,art.color));
        assert.ok(a.every(Number.isFinite));
        assert.equal(a[4],x*.71+z*.68);
        if(p.y<.57)continue;
        assert.equal(a[3],Math.min(1.605,c.uplands.track(x,z)/1.51));
        if(a[3]<1.38)continue;
        if(j===0||j===100){
          const rgb=art.color(pigment[j?b.to:b.from]);
          for(let k=1;k<3;k++)assert.ok(Math.abs(a[k]/a[0]-rgb[k]/rgb[0])<1e-6);
          count++;
        }
        const next=worker.sample(x+.1,z,b,t,p.y,false,art.color);
        if(next[3]>=1.38)assert.ok(Math.hypot(...[0,1,2].map(k=>a[k]-next[k]))<.016);
      }
    }
    assert.ok(count>=2,b.to);
  }
});

test("北岸只复用已加载的石板和岩石，未加载及释放时继续显示原路面",()=>{
  const lib={};
  vm.compileFunction(read("../vendor/three.file.min.js"),["window"])(lib);
  const T={...lib.RiftFileThree,TextureLoader:class{load(){return new T.Texture();}}};
  vm.runInContext(read("harbor-rocks.js"),ctx);
  const bed=ctx.createHarborCauseway(T,{map:new T.Texture()});
  const shader={uniforms:{},...T.ShaderLib.standard};
  bed.onBeforeCompile(shader);
  const north=GrandeWorld.get("north-ebisdo"),u=shader.uniforms;
  assert.equal(u.bankReady.value,0);
  north.tileTextures={slate:new T.Texture()};
  assert.equal(u.bankReady.value,0);
  north.tileTextures.basalt=new T.Texture();
  assert.equal(u.bankReady.value,1);
  assert.equal(u.bankSlate.value,north.tileTextures.slate);
  assert.equal(u.bankReef.value,north.tileTextures.basalt);
  assert.doesNotMatch(bed.groundShader,/bankSlate|bankReef/);
  delete north.tileTextures;
  assert.equal(u.bankReady.value,0);
  assert.equal(u.bankReef.value,null);
});

test("南岸原生秋草与跨区坡共享接壤笔触，土路和其他原生地块不套用",()=>{
  const lib={};
  vm.compileFunction(read("../vendor/three.file.min.js"),["window"])(lib);
  const T={...lib.RiftFileThree,TextureLoader:class{load(){return new T.Texture();}}};
  const canvas={getContext:()=>({fillRect(){},beginPath(){},ellipse(){},fill(){}})};
  const env=vm.createContext({Coast:c,CoastArt:art,document:{createElement:()=>canvas}});
  const paint=vm.runInContext(read("autumn.js")+"\nAutumnCoast.paint",env);
  vm.runInContext(read("harbor-rocks.js"),env);
  const grass={},road={};
  paint(T,grass,road);
  const bank=env.createHarborCauseway(T,road);
  function shader(material){
    const s={...T.ShaderLib.standard,uniforms:{}};
    material.onBeforeCompile(s);return s;
  }
  const native=shader(grass),slope=shader(bank);
  assert.equal(bank.map,grass.map);
  for(const s of [native,slope]){
    assert.match(s.vertexShader,/portJoin\.x=/);
    assert.match(s.fragmentShader,/portGrass\(br,large,dust\),portBlend/);
    assert.ok(s.fragmentShader.indexOf("float portBlend=")<s.fragmentShader.indexOf("normal=normalize(mix(normal,viewMatrix"));
  }
  assert.doesNotMatch(shader(road).fragmentShader,/portJoin/);
  assert.doesNotMatch(bank.groundShader,/portJoin/);
});

test("南岸旧浪花不再穿入磨河水面，外海保留碎浪，步行过缝高度连续",()=>{
  const foam=art.landscape(true).groups.find(g=>g.kind==="foam"&&g.zone==="port");
  const v=foam.vertices;
  let open=0;
  for(let i=0;i<v.length;i+=3){
    const x=v[i],z=v[i+2];
    if(x>0)open++;
    assert.ok(!(x< -396&&x> -404&&z>234&&z<244));
  }
  assert.ok(open>30);
  let last=c.floor(-387,230);
  for(let i=1;i<=84;i++){
    const x=-387+i*.1,y=c.floor(x,230);
    assert.ok(c.walkable(x,230,false));
    assert.ok(Math.abs(y-last)<.07);
    last=y;
  }
});
