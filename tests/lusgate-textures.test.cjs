"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path"),sharp=require("sharp");
const source=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const engine={};
vm.compileFunction(source("vendor/three.file.min.js"),["window"])(engine);

// Stop at the first model request. Exercise the shipping district and cliff
// loaders with real image packets, without needing WebGL or the town meshes.
async function checkArrival(detail,warm){
  const ctx=vm.createContext({SunWalk:{},CoastGLTFLoader:class{}});
  ctx.window=ctx;
  for(const name of ["Streets","Civic","Trim","Chime","Neighbors"])ctx["Lusgate"+name]={assets:{}};
  const include=name=>vm.runInContext(source(name),ctx,{filename:name});
  const models=new Error("model phase"),textures=new Map();
  async function script(src){
    const name=src.split("?")[0];
    if(name.endsWith(".glb.js"))throw models;
    include(name);
  }
  ctx.CoastPlatform={browser:{assets:{script}}};
  for(const name of ["harbor-rocks","lusgate/mesh/list","lusgate/scene"])include("coast/"+name+".js");
  const T={...engine.RiftFileThree,TextureLoader:class{
    async loadAsync(uri){
      assert.ok(typeof uri==="string"&&uri.startsWith("data:image/"),"入城时收到无效图片路径 "+String(uri).slice(0,40));
      const {width,height}=await sharp(Buffer.from(uri.split(",")[1],"base64")).metadata();
      assert.ok(width>0&&height>0);
      assert.ok(!textures.has(uri),"重复解码同一张贴图");
      const map=new T.Texture({width,height});
      textures.set(uri,map);
      return map;
    }
  }};
  const region={x:0,z:0,base:0};
  // A coastal start can already have the shared cliff texture in memory.
  const coast=warm?await ctx.loadHeadlandCliff(T):null;
  await assert.rejects(ctx.buildLusgateDistrict(T,region,detail==="light"),err=>err===models);
  assert.equal(textures.size,4);
  const cliff=await ctx.loadHeadlandCliff(T);
  assert.equal(textures.size,4,"取用共享岩层时不应另载一张图");
  if(coast)assert.strictEqual(cliff,coast);
  assert.equal(cliff.anisotropy,detail==="light"?4:8);
  assert.ok([...textures.values()].some(tex=>tex.image===region.streetPlan&&tex.flipY===false));
}

for(const detail of ["light","full"]){
  test("卢斯盖特直接入城载齐天空、铺地、路网和岩层贴图 "+detail,()=>checkArrival(detail,false));
  test("卢斯盖特从南湾入城复用已经载入的海岸岩层贴图 "+detail,()=>checkArrival(detail,true));
}
