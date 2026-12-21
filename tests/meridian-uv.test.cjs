"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,"..");
const load=name=>fs.readFileSync(path.join(root,name),"utf8");
// The workstations, bell tower and dining table now ship in atelier.js.
// meridian-atelier.test.cjs exercises their geometry and both sets of maps.
const shared=["archive","lancet","pediment","gate"];
const furniture=["cabin","botany","chimney"];

test("both court detail levels request exactly the finished runtime packets",()=>{
  for(const tier of ["light","full"]){
    const names=[],ctx={document:{createElement:()=>({}),head:{
      append:el=>names.push(el.src.split("?")[0].replace("./coast/assets/meridian/",""))
    }}};
    vm.runInNewContext(load("coast/platform.js")+"\n"+load("coast/meridian/uv.js"),ctx);
    // Capture the initial parallel requests without starting a texture decoder.
    ctx.meridianIllustrations({},tier==="light",true);
    assert.deepEqual(names.sort(),[
      ...shared.map(k=>k+"-"+tier+".js"),...furniture.map(k=>"rooms/"+k+"-"+tier+".js"),
      "atelier.js","swatches-"+tier+".js"
    ].sort());
  }
});

test("both Meridian entrances register the shared surfaces before constructing the hall",()=>{
  for(const [entry,dir] of [["index.html",""],["meridian.html","rooms/"]]){
    const page=load(entry);
    const defs=page.indexOf("coast/meridian/uv.js"),hall=page.indexOf("coast/meridian/"+dir+"hall.js");
    assert.ok(defs>=0&&hall>defs,entry);
  }
});

for(const id of shared.concat(furniture))test("UV packet and matching light geometry — "+id,()=>{
  let first;
  for(const tier of ["full","light"]){
    const where=furniture.includes(id)?"rooms/":"";
    const filename="coast/assets/meridian/"+where+id+"-"+tier+".js";
    const packets={};
    vm.runInNewContext(load(filename),{window:{MeridianPackets:packets}},{filename});
    const [nv,nt,encoded]=packets[id],b=Buffer.from(encoded,"base64");
    const bytes=nv*13+nt*6;
    assert.equal(b.toString("ascii",bytes,bytes+4),"RIFF");
    assert.equal(b.toString("ascii",bytes+8,bytes+12),"WEBP");
    assert.equal(bytes+8+b.readUInt32LE(bytes+4),b.length);
    if(id==="gate"){assert.equal(bytes,0);continue}
    assert.ok(nv>0&&nt>0&&nv<65536);
    if(first)assert.ok(b.subarray(0,bytes).equals(first));
    else first=b.subarray(0,bytes);
    let nonzero=false;
    for(let i=0;i<nt*3;i++){
      const v=b.readUInt16LE(nv*10+i*2);
      assert.ok(v<nv);
      if(b.readUInt16LE(nv*6+v*4)&&b.readUInt16LE(nv*6+v*4+2))nonzero=true;
    }
    assert.ok(nonzero);
    for(let i=nv*10+nt*6;i<bytes;i+=3){
      const length=Math.hypot(b.readInt8(i),b.readInt8(i+1),b.readInt8(i+2));
      assert.ok(length>125&&length<129);
    }
  }
});
