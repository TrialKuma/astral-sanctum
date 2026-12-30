const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

test("铜甲战兽异步穿戴后按原视距换档，四个地区沿用同一骨架和材质图",()=>{
  const ctx=vm.createContext({console,TextDecoder,TextEncoder,performance,AbortController,atob});
  ctx.window=ctx.self=ctx;
  const run=file=>vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),ctx,{filename:file});
  run("vendor/three.file.min.js");
  run("coast/platform.js");
  const assets=ctx.CoastPlatform.browser.assets;
  let deferred=false,finish,requests=0;
  assets.scriptURL=()=>undefined;
  assets.image=()=>({set src(value){
    assert.match(value,/^data:image\/webp;base64,/);
    if(deferred)finish=()=>this.onload();
    else this.onload();
  }});
  for(const file of ["fauna","guardians","assets/sea-hide","brute-outfit","sea-forms"])run("coast/"+file+".js");
  const T=ctx.RiftFileThree,fauna=vm.runInContext("TideFauna.create(RiftFileThree)",ctx);
  deferred=true;
  assets.scriptURL=url=>url;
  assets.script=async url=>{
    assert.match(url,/^\.\/coast\/assets\/brute-gear\.js\?rev=/);
    requests++;
    run("coast/assets/brute-gear.js");
  };
  const records=["wood","port","star","kiln"].map(home=>{
    const site={id:home+"-test",home,kind:"brute",size:1};
    const actor=fauna.spawn(site),skeleton=actor.skeleton;
    const m={site,x:0,z:0,step:0,dir:0,flash:0,broken:0,windup:0,warn:null,phase:0};
    const tick=(t,pixels)=>fauna.update(actor,m,t,0,pixels);
    tick(.1,12);
    assert.ok(!actor.geometry.name.startsWith("brute-"));
    return {home,actor,skeleton,tick};
  });
  assert.equal(requests,1);
  finish();
  let map;
  for(const {home,actor,skeleton,tick} of records){
    tick(.2,12);
    const far=actor.geometry;
    assert.equal(far.name,"brute-"+home+"-far");
    // Shadow preparation may append additional depth-only indices.
    const saved=far.index;
    far.setIndex(new T.BufferAttribute(new Uint16Array(saved.count+132),1));
    tick(.3,58);
    const near=actor.geometry;
    assert.equal(near.name,"brute-"+home+"-near");
    tick(.4,10);
    assert.equal(actor.geometry,far);
    far.setIndex(saved);
    tick(.5,63);
    assert.equal(actor.geometry,near);
    assert.equal(actor.skeleton,skeleton);
    assert.equal(skeleton.bones.length,12);
    assert.ok(near.index.count>far.index.count);
    map??=actor.material.map;
    assert.equal(actor.material.map,map);
    for(const geo of [near,far]){
      const {position,skinIndex,skinWeight,uv,alloy}=geo.attributes;
      assert.equal(uv.count,position.count);
      assert.equal(alloy.count,position.count);
      assert.ok(geo.index.array.every(i=>i<position.count));
      assert.ok(skinIndex.array.every(i=>i<12));
      for(let i=0;i<position.count;i++){
        const w=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i);
        assert.ok(Math.abs(w-1)<1e-6);
      }
    }
    assert.equal(actor.children.filter(o=>o.isSprite).length,home==="star"?1:0);
  }
});
