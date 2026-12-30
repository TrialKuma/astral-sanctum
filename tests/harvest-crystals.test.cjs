"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const boot=require("./helpers/campaign.cjs");

const {Coast}=boot({hero:"knibbs"});
function page(withMinerals){
  const ctx=vm.createContext({console,performance,AbortController,TextDecoder,TextEncoder});
  ctx.self=ctx.window=ctx;
  const load=name=>vm.runInContext(fs.readFileSync(path.join(__dirname,"..",name+".js"),"utf8"),ctx,{filename:name});
  for(const name of ["vendor/three.file.min","coast/platform","coast/fauna","coast/harvest"])load(name);
  if(withMinerals)load("coast/reaches/bundle");
  return {ctx,T:ctx.RiftFileThree,fauna:vm.runInContext("TideFauna",ctx)};
}
const stocks=Coast.sites.filter(s=>s.resource&&s.kind==="crystal"&&!s.skin&&!s.regionSite);
const sample=site=>({site,step:0,x:site.x,z:site.z,dir:.23,flash:0,phase:0,windup:0,broken:0,warn:null});
const shader=(T,actor)=>{
  const {vertexShader,fragmentShader}=T.ShaderLib.standard;
  const s={vertexShader,fragmentShader,uniforms:{}};
  actor.material.onBeforeCompile(s);
  return s;
};
const next=()=>new Promise(ok=>setImmediate(ok));
function hue([r,g,b]){
  if(b>2*g&&b>8*r)return "mana";
  if(g>3*b&&g>8*r)return "dew";
  if(r>8*g&&r>8*b)return "bud";
  if(r>1.5*g&&g>6*b)return "focus";
  if(b>1.3*r&&r>2*g)return "salt";
  return "other";
}
function average(g){
  const {color,surface,uv}=g.attributes;
  const sums=[0,0,0];let n=0;
  for(const i of g.index.array){
    if(surface.getX(i)!==3||uv.getY(i)>.8||uv.getY(i)<.18)continue;
    for(let c=0;c<3;c++)sums[c]+=color.array[i*3+c];
    n++;
  }
  assert.ok(n>100);
  return sums.map(v=>v/n);
}
const sampleByLoot=loot=>stocks.find(s=>s.home==="port"&&s.loot===loot);

test("南湾与岛屿上同形晶簇按真实掉落显色，缺矿物着色器时近远两档仍同色",()=>{
  const {T,fauna}=page(false);
  const view=fauna.create(T);
  const forms=new Map();
  for(const site of stocks){
    const actor=view.spawn(site),m=sample(site);
    assert.equal(shader(T,actor).uniforms.livery.value,0);
    const full=actor.geometry;
    if(!forms.has(site.loot)){
      view.update(actor,m,1,0,1);
      const low=actor.geometry;
      assert.ok(low.index.count<full.index.count);
      assert.equal(low.attributes.color,full.attributes.color);
      assert.equal(low.attributes.uv,full.attributes.uv);
      for(const g of [full,low])assert.equal(hue(average(g)),site.loot,site.id);
      view.update(actor,m,1.1,0,200);
      assert.equal(actor.geometry,full);
      forms.set(site.loot,full);
    }
    assert.equal(full,forms.get(site.loot),site.id);
  }
  assert.ok(stocks.some(s=>s.home!=="port"));
  for(const key of ["mana","dew","bud","focus","salt"])assert.ok(forms.has(key),key);
  const base=forms.get("mana"),attr=base.attributes;
  assert.equal(attr.uv.count,attr.position.count);
  const cuts=new Set();let ground=0;
  for(let i=0;i<attr.surface.count;i++){
    if(attr.surface.getX(i)===3){
      cuts.add(attr.uv.getX(i)+"/"+attr.uv.getY(i));
      continue;
    }
    for(const g of forms.values())for(let c=0;c<3;c++)
      assert.equal(g.attributes.color.array[i*3+c],attr.color.array[i*3+c]);
    ground++;
  }
  assert.ok(ground>100&&cuts.size>=12);
  for(const g of forms.values()){
    for(const key of ["position","normal","skinIndex","skinWeight","surface","uv"])assert.equal(g.attributes[key],attr[key]);
    assert.equal(g.index,base.index);
  }
  const tree=Coast.sites.find(s=>s.kind==="tree"&&s.resource);
  const bark=view.spawn(tree);
  assert.equal(view.spawn({...tree,loot:"mana"}).geometry,bark.geometry);
  assert.equal(bark.geometry.attributes.uv,undefined);
  assert.equal(shader(T,bark).uniforms.harvestDye,undefined);
});

test("真实着色器复用同一程序，矿脉离线及重试不串色，热重载只替换自己的晶体",async()=>{
  const {ctx,T,fauna}=page(true);
  const a=ctx.CoastPlatform.browser.assets;
  let reads=0;
  a.script=async()=>{if(++reads===1)throw Error("offline");return "";};
  a.blob=()=>({});a.base64=()=>new Uint8Array();
  const texture=new T.Texture();
  a.withURL=async()=>texture;
  const view=fauna.create(T,null,null,"full");
  const site={...sampleByLoot("mana")},m=sample(site),actor=view.spawn(site);
  const before=actor.geometry,start=shader(T,actor),uniform=start.uniforms;
  await next();
  assert.equal(uniform.veinReady.value,0);
  assert.equal(hue(uniform.harvestDye.value.toArray()),"mana");
  assert.equal(hue(average(actor.geometry)),"mana");
  const cache=actor.material.customProgramCacheKey();
  const twin=view.spawn(site),other=shader(T,twin).uniforms;
  assert.equal(twin.geometry,before);
  await next();
  assert.equal(reads,2);assert.equal(other.veinReady.value,1);
  assert.equal(other.mineralVein.value,texture);
  for(const detail of ["light","full"]){
    const group=fauna.create(T,null,null,detail);
    for(const loot of ["mana","dew","bud","focus","salt"]){
      // Even two samples sharing a journal id/name can have different loot.
      const o=group.spawn({...site,loot}),s=shader(T,o);
      await next();
      assert.equal(o.material.customProgramCacheKey(),cache);
      assert.equal(s.vertexShader,start.vertexShader);
      assert.equal(s.fragmentShader,start.fragmentShader);
      assert.equal(s.uniforms.veinReady.value,1);
      assert.equal(s.uniforms.livery.value,0);
      assert.equal(hue(s.uniforms.harvestDye.value.toArray()),loot);
      assert.equal(hue(average(o.geometry)),loot);
    }
  }
  assert.equal(reads,2);
  const version=actor.material.version;
  site.loot="bud";
  view.update(actor,m,1,0,1);
  assert.equal(hue(average(actor.geometry)),"bud");
  assert.equal(hue(uniform.harvestDye.value.toArray()),"bud");
  assert.equal(hue(other.harvestDye.value.toArray()),"mana");
  assert.equal(twin.geometry,before);
  site.loot="mana";
  view.update(actor,m,1.1,0,200);
  assert.equal(actor.geometry,before);
  assert.equal(actor.material.version,version);
  const market=new T.MeshStandardMaterial();
  vm.runInContext("GrandeMinerals",ctx).inlay(T,market,true,"1.","market");
  assert.equal(shader(T,{material:market}).uniforms.harvestDye,undefined);
});
