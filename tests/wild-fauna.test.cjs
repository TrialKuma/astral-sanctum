"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const sharp=require("sharp");
const root=path.resolve(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
const context=vm.createContext({console,performance,TextDecoder,TextEncoder,AbortController});
context.self=context;context.window=context;
const requests=[];
const assets={
  scriptURL:s=>s,
  async script(name,{field}){
    requests.push(name);
    const document={currentScript:{}};
    vm.runInNewContext(read(name),{document},{filename:name});
    return document.currentScript[field];
  },
  base64:s=>Buffer.from(s,"base64"),
  image:()=>({
    async decode(){
      assert.match(this.src,/^data:image\/webp;base64,/);
      const bytes=Buffer.from(this.src.split(",")[1],"base64");
      const {info,data}=await sharp(bytes).raw().toBuffer({resolveWithObject:true});
      this.width=info.width;this.height=info.height;
      assert.equal(this.width,this.height);
      assert.ok(data.some(v=>v>180)&&data.some(v=>v<65));
    }
  })
};
context.CoastPlatform={browser:{assets}};
for(const name of ["vendor/three.file.min.js","coast/wild-ore.js","coast/wild-fauna.js"])vm.runInContext(read(name),context,{filename:name});
const {RiftFileThree:T,WildFauna:W}=context;
const species={
  tidebill:[.8,.2,.6],windram:[1.1,.4,.7],shaleclaw:[.9,.3,.7],lanternmoth:[1.4,.3,.8]
};
const siteFor=kind=>({id:"wild-"+kind+"-1",kind,wild:true,size:1});
const mob=site=>({site,phase:0,x:0,z:0,dir:0,anim:0,step:0,broken:0,flash:0});

test("野怪模块启动不加载模型，首次解码后才可见，重复请求共享一次传输",async()=>{
  assert.deepEqual(requests,[]);
  assert.deepEqual([...W.keys].sort(),Object.keys(species).sort());
  assert.equal(W.has("stag"),false);
  assert.equal(await W.warm("stag"),false);
  for(const key of W.keys){
    const site=siteFor(key),m=mob(site),actor=W.spawn(T,site),start=requests.length;
    assert.equal(actor.visible,false);
    assert.equal(W.loaded(site),false);
    const first=W.warm(key);
    assert.equal(W.warm(site),first);
    assert.equal(await first,true);
    assert.equal(requests.length,start);
    assert.equal(W.loaded(site),true);
    assert.equal(actor.visible,false);
    m.x=203;m.z=-501;m.dir=1;
    W.update(actor,m,0,17,12);
    assert.equal(actor.visible,true);
    assert.deepEqual([...actor.position.toArray()],[203,17,-501]);
    assert.ok(actor.material.map.image.width<=640);
    assert.equal(actor.material.map.flipY,false);
  }
  assert.equal(requests.length,W.keys.length);
  assert.ok(requests.every(url=>url.endsWith("-far.js")));
});

function verify(actor,key){
  const g=actor.geometry,{position:p,normal:n,uv,skinIndex:j,skinWeight:w}=g.attributes;
  assert.ok(actor.isSkinnedMesh&&actor.skeleton.bones.length>=10,key);
  assert.equal(actor.material.side,T.DoubleSide);
  assert.ok(actor.material.forceSinglePass&&!actor.material.transparent&&actor.material.depthWrite);
  assert.ok(g.index.count>3000&&g.index.count%3===0&&g.index.array.every(i=>i<p.count));
  for(const a of Object.values(g.attributes)){
    assert.equal(a.count,p.count);
    assert.ok(a.array.every(Number.isFinite));
  }
  assert.ok(uv.normalized&&w.normalized&&n.normalized&&!j.normalized);
  assert.ok(j.array.every(i=>i<actor.skeleton.bones.length));
  const used=new Set();
  for(let i=0;i<p.count;i++){
    assert.equal(w.array[i*4]+w.array[i*4+1]+w.array[i*4+2]+w.array[i*4+3],255);
    assert.ok(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))>.93,key+" normal "+i);
    used.add(j.getX(i));
  }
  assert.ok(used.size>=8);
}
for(const key of W.keys)test(key+" 远近景共享贴图和网格，骨骼、接地与攻击时钟逐只独立",async()=>{
  const [duration,active,recovery]=species[key],site=siteFor(key),m=mob(site);
  await W.warm(site,true);
  const a=W.spawn(T,site),other=W.spawn(T,site);
  const low=a.geometry;
  verify(a,key);
  const v=new T.Vector3();
  function pose(t,pixels=95){
    const before=JSON.stringify(m);
    W.update(a,m,t,0,pixels);
    assert.equal(JSON.stringify(m),before);
    a.updateMatrixWorld(true);a.skeleton.update();
    assert.ok(a.skeleton.boneMatrices.every(Number.isFinite));
    const bounds=new T.Box3();
    for(let i=0;i<a.geometry.attributes.position.count;i++)bounds.expandByPoint(a.getVertexPosition(i,v));
    if(!m.dead&&key!=="lanternmoth")
      assert.ok(bounds.min.y>-.094&&bounds.min.y<.11,key+" @ "+t+" floor "+bounds.min.y);
    else if(!m.dead)assert.ok(bounds.min.y>.12);
    const bones=a.skeleton.bones.slice(1).map(b=>b.quaternion.toArray().map(x=>x.toFixed(4)).join());
    return {bounds,bones};
  }
  const rest=pose(.1),high=a.geometry;
  verify(a,key);
  assert.ok(low.index.count<high.index.count*.55);
  assert.ok(a.material.map.image.width>=1024);
  const bones=a.skeleton.bones;
  W.update(other,m,.1,0,95);
  assert.equal(other.geometry,high);
  assert.equal(other.material.map,a.material.map);
  assert.notEqual(other.material,a.material);
  assert.notEqual(other.skeleton.bones[1],bones[1]);
  W.update(a,m,.11,0,38);assert.equal(a.geometry,high);
  W.update(a,m,.12,0,16);assert.equal(a.geometry,low);
  W.update(a,m,.13,0,38);assert.equal(a.geometry,low);
  W.update(a,m,.14,0,88);assert.equal(a.geometry,high);
  assert.equal(a.skeleton.bones,bones);
  const moved=p=>p.bones.filter((r,i)=>r!==rest.bones[i]).length;
  m.anim=.17;assert.ok(moved(pose(.25))>=4);
  m.anim=.76;assert.ok(moved(pose(.39))>=4);
  m.warn={duration};m.windup=.185;m.action={at:2-duration,duration,active,recovery};
  const prep=pose(2-m.windup),p=W.pose(m);
  assert.ok(moved(prep)>=4);
  assert.equal(p.action,m.action);
  assert.ok(p.samples.length&&p.samples.flat().every(Number.isFinite));
  m.warn=null;m.action.release=2;m.step++;m.dash=key==="windram";
  m.windup=0;
  const strike=pose(key==="windram"?2+active*.63:2),s=W.pose(m);
  assert.notDeepEqual(strike.bones,prep.bones);
  assert.ok(s.samples[0].some((n,i)=>Math.abs(n-p.samples[0][i])>.06));
  if(key==="tidebill")assert.ok(s.samples[0][2]>p.samples[0][2]+.7);
  // Zooming during a telegraph or attack should not jump to another part of
  // the horn, lantern, claw or beak. Compare at the exact same timestamp.
  W.update(a,m,s.t,0,14);
  const far=W.pose(m);
  assert.equal(far.samples.length,s.samples.length);
  far.samples.forEach((point,j)=>{
    const gap=Math.hypot(...point.map((c,i)=>c-s.samples[j][i]));
    assert.ok(gap<.035,key+" socket "+j+" drift "+gap);
  });
  m.dash=false;m.action=null;m.reaction={at:3,ux:1,uz:0,weight:1,side:-1};
  const hit=pose(3.064);
  assert.ok(moved(hit)>=3);
  assert.equal(W.pose(m),undefined);
  m.broken=2;pose(3.09);
  const broken=pose(3.3);
  assert.ok(moved(broken)>=3);
  m.broken=0;m.dead=true;m.fall=3.32;
  const death=pose(3.66);
  assert.notDeepEqual(death.bones,broken.bones);
  assert.equal(a.castShadow,false);
  Object.assign(m,mob(site),{dead:false,fall:null,reaction:null});
  assert.deepEqual(pose(.1).bones,rest.bones);
});

test("矿场与铜轨页岩獾共享骨架、纹理、权重和命中点，形变只动肩晶及爪刃",async()=>{
  const site=siteFor("shaleclaw");
  await W.warm(site,true);
  const start=requests.length;
  const mobs=[mob(site),mob({...site,id:"wild-shaleclaw-2",ecotype:"copper"})];
  const [a,b]=mobs.map(m=>W.spawn(T,m.site));
  const hierarchy=o=>o.skeleton.bones.map(j=>[j.name,o.skeleton.bones.indexOf(j.parent)]);
  const bind=o=>o.skeleton.boneInverses.map(inv=>inv.toArray());
  assert.equal(a.skeleton.bones.length,18);
  assert.deepEqual(hierarchy(a),hierarchy(b));
  assert.deepEqual(bind(a),bind(b));
  assert.notEqual(a.skeleton.bones[1],b.skeleton.bones[1]);
  const frames=[
    [0,{}],[.1,{anim:.2}],[.22,{anim:.68}],
    [.78,{warn:{duration:.9},windup:.22,action:{at:.1,active:.3}}],
    [1,{warn:null,windup:0,action:{release:1,active:.3,recovery:.7}}],
    [1.12,{}],[1.67,{action:null,reaction:{at:1.6,side:-1,ux:1}}],
    [1.7,{broken:2}],[1.92,{}],[2,{broken:0,dead:true,fall:2}],
    ...Array.from({length:22},(_,i)=>[2+(i+1)/60,{}])
  ];
  for(const pixels of [12,92]){
    for(const [t,changes] of frames){
      for(const [i,o] of [a,b].entries()){
        const m=mobs[i];
        if(!t)Object.assign(m,mob(m.site),{dead:false,fall:null,reaction:null});
        W.update(o,Object.assign(m,changes),t,0,pixels);
        o.updateMatrixWorld(true);o.skeleton.update();
        assert.equal(o.morphTargetInfluences[0],i);
      }
      assert.equal(a.geometry,b.geometry);
      assert.equal(a.material.map,b.material.map);
      assert.equal(a.material.map.image.width,pixels===12?512:1536);
      assert.deepEqual(a.skeleton.boneMatrices,b.skeleton.boneMatrices);
      assert.deepEqual(W.pose(mobs[0])?.samples,W.pose(mobs[1])?.samples);
    }
    const g=a.geometry,p=g.attributes.position,d=g.morphAttributes.position[0];
    assert.ok(g.morphTargetsRelative&&g.attributes.oreMask.normalized);
    let fold=0,widen=0,raised=0;
    for(let i=0;i<p.count;i++){
      const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
      const dx=Math.abs(d.getX(i)),dy=d.getY(i),dz=d.getZ(i);
      if(!dx&&!dy&&!dz)continue;
      assert.ok(y>.035&&x>.238&&z>-.158&&z<1.115);
      if(y>.72){
        assert.ok(z<.84&&dy<=0&&dz<=0);
        fold=Math.max(fold,-dz);
      }else{
        assert.ok(y<.372&&z>.678&&dy>=0&&dz===0);
        widen=Math.max(widen,dx);
        raised=Math.max(raised,dy);
      }
    }
    assert.ok(fold>.15&&widen>.03&&raised>.04);
  }
  assert.equal(requests.length,start);
});

test("卢城的迎风和侧风取自身坐标系，时钟独立于步态和镜头",async()=>{
  const site=siteFor("windram"),m=mob(site),air=require("../coast/lusgate/wind.js");
  Object.assign(m,{x:-805,z:817,phase:1.42});
  const sample=air.air(m.x,m.z,3.1);
  assert.ok(sample.strength>0);
  const pose=(t,dir,wind)=>{
    context.LusgateWind=wind;
    const a=W.spawn(T,site);m.dir=dir;
    W.update(a,m,t,0,95);
    return {nod:a.getObjectByName("neck").rotation.x,tail:a.getObjectByName("tail").rotation.y};
  };
  const heading=Math.atan2(sample.x,sample.z);
  assert.deepEqual(pose(0,heading,air),pose(0,heading,null));
  assert.ok(pose(3.1,heading+Math.PI,air).nod>pose(3.1,heading,air).nod);
  assert.ok(pose(3.1,heading+Math.PI/2,air).tail>pose(3.1,heading-Math.PI/2,air).tail);
  context.LusgateWind=undefined;
});

test("完整足底跟随斜坡，转身不改变采样平面",()=>{
  const v=new T.Vector3(),floor=(x,z)=>12+.113*(x-4)-.087*(z+5);
  for(const key of W.keys.filter(k=>k!=="lanternmoth")){
    const site=siteFor(key),a=W.spawn(T,site),m=mob(site);
    Object.assign(m,{x:4,z:-5,phase:-1});
    for(const dir of [0,.71,1.65,Math.PI]){
      m.dir=dir;
      W.update(a,m,1+dir,12,100,floor);
      a.updateMatrixWorld(true);
      let bottom=Infinity;
      for(let i=0;i<a.geometry.attributes.position.count;i++){
        a.getVertexPosition(i,v).applyMatrix4(a.matrixWorld);
        bottom=Math.min(bottom,v.y-floor(v.x,v.z));
      }
      assert.ok(Math.abs(bottom)<.045,key+" @ "+dir+" "+bottom);
    }
  }
});
