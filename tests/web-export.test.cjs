"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {createHash}=require("node:crypto");
const {gunzipSync}=require("node:zlib");
const root=path.resolve(__dirname,"..");
const manifest=import("../tools/web-assets.mjs");
const read=(dir,file)=>fs.readFileSync(path.join(dir,file),"utf8");

test("公开入口、技能插画与延迟资源由实际引用决定，排除草稿与编辑器历史",async()=>{
  const {pages,models,webAssets,checkAssets}=await manifest;
  const files=webAssets(root);
  checkAssets(root,["index.html",...pages,...files]);
  // Also check nested requests and document.write in the authored scripts,
  // independently of the build's HTML matcher and dynamic asset families.
  for(const file of files){
    if(!/^coast\/.*\.js$/.test(file)||/\/(?:assets|mesh)\//.test(file))continue;
    for(const [,ref] of read(root,file).matchAll(/\.\/(coast\/[\w./-]+\.(?:js|css|webp|jpg|png|woff2))(?=[?"'\x60])/g))
      assert.ok(files.has(ref),file+" → "+ref);
  }
  const entry=read(root,"index.html");
  for(const [,ref] of entry.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)=["']\.\/([^"'?#]+\.(?:js|css))/g)){
    if(ref!=="coast/loading.css")assert.ok(files.has(ref),ref);
  }
  for(const [before,after] of [["coordinates","minimap"],["wild-ore","wild-fauna"]]){
    const first="coast/"+before+".js",next="coast/"+after+".js";
    if(files.has(first))assert.ok(entry.indexOf(first)>=0&&entry.indexOf(first)<entry.indexOf(next),first+" → "+next);
  }
  for(const page of ["vfx.html","bestiary.html","crosswake.html","reaches.html"])assert.ok(pages.includes(page));
  for(const model of models)assert.ok(files.has("coast/assets/"+model+".glb.js"),model);
  if(files.has("coast/wild-fauna.js")){
    const ctx={};
    vm.runInNewContext(read(root,"coast/wild-fauna.js"),ctx);
    for(const key of ctx.WildFauna.keys)for(const tier of ["far","near"]){
      const packet="coast/assets/wild/"+key+"-"+tier+".js";
      assert.ok(files.has(packet),packet);
    }
  }
  for(const file of ["assets/cards/H05.webp","assets/cards/H06.webp","assets/plorant/soil-full.js","assets/plorant/soil-light.js",
    "assets/harbor-works.glb.js","assets/guild-hall.glb.js","assets/atlas-regions.js","assets/reaches/north-ebisdo-terrain.js",
    "assets/reaches/court.js","crosswake/actors/portrait.webp","crosswake/actors/sia.glb.js","crosswake/court/mooring.glb.js",
    "lusgate/mesh/arch-b.glb.js","lusgate/mesh/lu-horse.glb.js","lusgate/mesh/meadow-mask.js","lusgate/mesh/atlas-image.js",
    "lusgate/street-lod.js","lusgate/mesh/street-indices.js",
    "field-wind.js","controllers/lusgate.js","table-grid.css","config/table-sheet.js"])
    assert.ok(files.has("coast/"+file),file);
  for(const file of ["coast/assets/road-gate.glb.js","coast/assets/cards/H99.webp","coast/lusgate/mesh/draft.glb.js",
    "coast/assets/north-ebisdo/concepts/draft.webp","tables/.history/skills.csv","art/test.js","coast/assets/loading/grande.woff2"])
    assert.ok(!files.has(file),file);
  assert.throws(()=>checkAssets(root,["coast/../index.html"]),/Invalid web asset/);
  assert.throws(()=>checkAssets(root,["coast/assets/missing-web-test.glb.js"]),/missing-web-test/);
});

test("独立页和动态脚本保留原查询、子目录与片段，仅给已发布的本地文件追加内容版本",async()=>{
  const {pageAssets,revision,withRevision}=await manifest;
  const code="coast/path/nested.js",hash=revision("old");
  const html='<script src="./'+code+'?v=old&x=a%20b#mark"></script><link rel="stylesheet" href="./coast/path/a.css">';
  assert.equal(pageAssets("index.html",html,()=>hash),html.replace("#mark","&rev="+hash+"#mark").replace('.css"','.css?rev='+hash+'"'));
  assert.notEqual(hash,revision("new"));
  const stale="./"+code+"?v=old&rev=earlier&x=a%20b#mark",current=stale.replace("earlier",hash);
  assert.equal(withRevision(stale,hash),current);
  assert.equal(withRevision(code+"?next=?rev=nested#part",hash),code+"?next=?rev=nested&rev="+hash+"#part");
  const oldEntry='<script src="'+stale+'"></script>',newEntry='<script src="'+current+'"></script>';
  assert.equal(pageAssets("index.html",oldEntry,()=>hash),newEntry);
  assert.equal(pageAssets("index.html",newEntry,()=>hash),newEntry);
  const {CoastPlatform}=vm.runInNewContext(read(root,"coast/platform.js")+"\n;({CoastPlatform})");
  const base="https://example.invalid/edition/",sent=[];
  const host={URL,location:new URL(base+"index.html?foo=1"),CoastCatalog:{revisions:{[code]:hash}},
    document:{baseURI:base,createElement:()=>({remove(){}}),head:{append(el){sent.push(el.src);el.onload();}}}};
  const {assets}=CoastPlatform.forBrowser(host);
  for(const url of ["./"+code+"?v=old&x=a%20b#mark",base+code,"https://other.invalid/edition/"+code,"./packs/other.js",stale,current])await assets.script(url);
  assert.deepEqual(sent,[base+code+"?v=old&x=a%20b&rev="+hash+"#mark",base+code+"?rev="+hash,
    "https://other.invalid/edition/"+code,"./packs/other.js",base+current.slice(2),base+current.slice(2)]);
});

// Opt in to checking a built site without invoking the default build. Check
// source drift separately: other developers may keep working during packing.
const out=process.env.GRANDE_WEB_EXPORT;
if(out)test("尼布斯两档首屏和回切跑图都保留脸部 UV 边缘，近看可用原图",async()=>{
  const sharp=require("sharp");
  const {models}=JSON.parse(read(out,"index.html").match(/<script>window\.CoastCatalog=(.*?)<\/script>/s)[1]);
  for(const [id,min] of [["knibbs",1280],["knibbs-field",768]]){
    let firstEyes;
    for(const part of [models[id].first,models[id]]){
      const glb=gunzipSync(fs.readFileSync(path.join(out,part.url))),length=glb.readUInt32LE(12);
      const doc=JSON.parse(glb.toString("utf8",20,20+length));
      if(id==="knibbs-field"){
        const eyes=["Eye_L","Eye_R"].map(name=>doc.accessors[doc.meshes.find(m=>m.name===name).primitives[0].indices].count);
        if(firstEyes)assert.deepEqual(firstEyes,eyes,"轻量首屏不能再简化眼球");
        firstEyes=eyes;
      }
      const face=doc.images.find(img=>img.name==="Knibbs · face & groom");
      const view=doc.bufferViews[face.bufferView],start=28+length+view.byteOffset;
      const preview=await sharp(glb.subarray(start,start+view.byteLength)).metadata();
      const field=await sharp(path.join(out,face.extras.fieldMap)).metadata();
      const original=await sharp(path.join(out,face.extras.originalMap)).metadata();
      assert.ok(preview.width>=min&&preview.height>=min,part.url);
      assert.ok(field.width>=preview.width&&field.height>=preview.height,part.url);
      assert.ok(original.width>field.width&&original.height>field.height,part.url);
    }
  }
});

if(out)test("发布包内容版本、目录、首屏和缓存入口一致",async()=>{
  const {pages,models,webAssets,checkAssets,revision}=await manifest;
  const files=webAssets(root);
  checkAssets(out,[...pages,...files,"index.html","entry-worker.js"]);
  const html=read(out,"index.html");
  const catalog=JSON.parse(html.match(/<script>window\.CoastCatalog=(.*?)<\/script>/s)[1]);
  const hashes=file=>revision(fs.readFileSync(path.join(out,file)));
  for(const [file,hash] of Object.entries(catalog.revisions))assert.equal(hashes(file),hash,file);
  for(const file of files){
    if(file.startsWith("coast/")&&file.endsWith(".js"))assert.ok(catalog.revisions[file],file);
  }
  for(const page of pages){
    for(const [,src] of read(out,page).matchAll(/<(?:script\b[^>]*?\bsrc|link\b[^>]*?\bhref)=["']([^"']+)["']/gi)){
      const url=new URL(src,"https://example.invalid/"+page);
      if(url.origin!=="https://example.invalid"||!/\.(?:js|css)$/.test(url.pathname))continue;
      assert.deepEqual(url.searchParams.getAll("rev"),[hashes(url.pathname.slice(1))],page+" "+src);
    }
  }
  if(files.has("coast/wild-fauna.js")){
    const ctx={};
    vm.runInNewContext(read(out,"coast/wild-fauna.js"),ctx);
    for(const key of ctx.WildFauna.keys)for(const tier of ["far","near"]){
      const file="coast/assets/wild/"+key+"-"+tier+".js",document={currentScript:{}};
      assert.ok(catalog.revisions[file],file);
      vm.runInNewContext(read(out,file),{document});
      const packet=document.currentScript.wild;
      assert.equal(packet.key,key,file);assert.equal(packet.tier,tier,file);
      // These textures are embedded in the classic packets, so a network
      // success alone cannot prove that the model can actually be dressed.
      const header="data:image/webp;base64,";
      assert.ok(packet.paint.startsWith(header),file);
      const texture=Buffer.from(packet.paint.slice(header.length),"base64");
      const {info}=await require("sharp")(texture).raw().toBuffer({resolveWithObject:true});
      assert.ok(info.width>0&&info.height>0,file);
      const tail=Buffer.from(packet.mesh,"base64").length-22*packet.n;
      assert.ok(packet.n>0&&packet.n<65536&&tail>0&&tail%6===0,file);
    }
  }
  assert.deepEqual(Object.keys(catalog.models),models);
  for(const id of ["H05","H06"])assert.ok(catalog.cards[id].includes("cards/"+id+".webp"));
  const js=html.match(/id="grande-entry" src="([^"]+)"/)[1],css=html.match(/id="grande-style" rel="stylesheet" href="([^"]+)"/)[1];
  assert.ok(read(out,"entry-worker.js").startsWith("const entryHTML="+JSON.stringify(html)+",requiredFiles="+JSON.stringify([js,css])+";"));
  for(const [,file] of html.matchAll(/\.\/((?:packs|coast)\/[\w./-]+\.\w+)/g))checkAssets(out,[file]);
  // Material upgrades live inside compressed GLBs; skin detail links are in
  // the first JSON packet. Neither is visible in the entry's own URL list.
  for(const model of Object.values(catalog.models)){
    for(const part of [model,model.first].filter(Boolean)){
      const glb=gunzipSync(fs.readFileSync(path.join(out,part.url)));
      assert.equal(glb.length,part.size,part.url);
      const doc=JSON.parse(glb.toString("utf8",20,20+glb.readUInt32LE(12)));
      for(const img of doc.images||[])for(const url of [img.extras?.originalMap,img.extras?.fieldMap])
        if(url)checkAssets(out,[path.posix.normalize(url)]);
    }
  }
  for(const url of Object.values(catalog.hides))checkAssets(out,[path.posix.normalize(JSON.parse(read(out,url)).near)]);
  for(const [,url] of read(out,css).matchAll(/url\(\s*["']?([\w./-]+\.(?:webp|png|jpg|woff2|svg))(?=[?'")])/gi))
    checkAssets(out,[path.posix.join("packs",url)]);
  for(const file of fs.readdirSync(path.join(out,"packs"))){
    const bytes=fs.readFileSync(path.join(out,"packs",file));
    assert.equal(file.split(".").at(-2),createHash("sha256").update(bytes).digest("hex").slice(0,20),file);
  }
  for(const name of [".git","tables/.history","node_modules","tools","art","coast/assets/road-gate.glb.js","relics.html"])
    assert.equal(fs.existsSync(path.join(out,name)),false,name);
});

if(out)test("标出导出后工作区又修改过的源文件",async t=>{
  const {pages,webAssets,revision,pageAssets}=await manifest;
  const hashes=file=>fs.existsSync(path.join(out,file))?revision(fs.readFileSync(path.join(out,file))):null;
  // Also compare packet families registered by shipped() outside the page
  // graph. Their animation or texture bytes can change without a script edit.
  const catalog=JSON.parse(read(out,"index.html").match(/<script>window\.CoastCatalog=(.*?)<\/script>/s)[1]);
  const files=new Set([...webAssets(root),...Object.keys(catalog.revisions)]);
  const changed=[...files].filter(file=>!fs.existsSync(path.join(root,file))||
    hashes(file)!==revision(fs.readFileSync(path.join(root,file))));
  for(const page of pages)if(read(out,page)!==pageAssets(page,read(root,page),hashes))changed.push(page);
  if(process.env.GRANDE_WEB_STRICT==="1")assert.deepEqual(changed,[]);
  else if(changed.length)t.diagnostic("工作区与导出不同，请按需重新构建: "+changed.join(", "));
});
