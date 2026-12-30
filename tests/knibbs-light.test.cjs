"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,"..");
for(const light of [true,false])test("尼布斯"+(light?"轻量":"精细")+"档按材质染色，保留线性数据、金属与明暗响应",async()=>{
 const ctx=vm.createContext({Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
   ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
   createImageBitmap:async()=>({width:4,height:4,close(){}}),
   document:{createElement:()=>({}),head:{append(tag){include(tag.src);tag.onload();}}}});
 ctx.window=ctx.self=ctx;
 function include(name){new vm.Script(fs.readFileSync(path.join(root,name),"utf8"),{filename:name}).runInContext(ctx);}
 for(const key of ["vendor/three.file.min","vendor/gltf.file","coast/platform","coast/presentation","coast/armament","coast/knibbs","coast/ric"])include(key+".js");
 const T=ctx.RiftFileThree,runner=await ctx.loadKnibbs(str=>new Uint8Array(Buffer.from(str,"base64")),light);
 const materials=runner.actor.userData.bodyMaterials;
 function inspect(name){
  const mat=materials.find(m=>m.name===name);assert.ok(mat,name);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  mat.onBeforeCompile(shader);
  if(mat.map)assert.equal(mat.map.colorSpace,T.SRGBColorSpace,name);
  for(const map of [mat.roughnessMap,mat.normalMap,mat.metalnessMap])if(map)assert.equal(map.colorSpace,T.NoColorSpace,name);
  assert.equal(mat.emissive.getHex(),0,name);
  assert.equal(mat.opacity,1);
  return {mat,source:shader.fragmentShader,dye:shader.uniforms.knibbsDye?.value};
 }
 const coat=inspect("Coat / Knibbs"),sleeve=inspect("Storm indigo");
 assert.deepEqual(coat.dye,sleeve.dye);
 assert.ok(coat.dye[2]>coat.dye[0]&&coat.dye[1]>coat.dye[0]);
 assert.ok(coat.source.indexOf("diffuseColor.rgb*=")>coat.source.indexOf("#include <color_fragment>"));
 assert.ok(coat.source.includes("#include <lights_physical_fragment>"));
 assert.doesNotMatch(coat.source,/compass|gilt\(|totalEmissiveRadiance\s*\+=/);
 const hair=inspect("Groom / Beard"),face=inspect("Material_0.001");
 assert.ok(face.dye[0]>hair.dye[0]);
 assert.equal(inspect("Cornea / dark chestnut").dye,undefined);
 const brass=inspect("Patinated brass").mat;
 assert.ok(brass.metalnessMap&&brass.roughnessMap&&brass.metalness===1);
});
