"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),zlib=require("node:zlib");
const root=path.join(__dirname,"..");
function packet(id){
  const values={};
  const filename=path.join(root,"coast","assets","meridian",id+".js");
  vm.runInNewContext(fs.readFileSync(filename,"utf8"),{window:{MeridianPackets:values}},{filename});
  return values[id.replace("-","_")];
}
const [finishes,meshes,bounce]=packet("atelier");
for(const tier of ["light","full"])test("Meridian Blender surfaces — "+tier,()=>{
  const images=packet("swatches-"+tier);
  for(const [map,roughness,metalness] of Object.values(finishes)){
    const b=Buffer.from(images[map],"base64");
    assert.equal(b.toString("ascii",0,4),"RIFF");
    assert.equal(b.toString("ascii",8,12),"WEBP");
    assert.equal(b.length,b.readUInt32LE(4)+8);
    assert.ok(roughness>=0&&roughness<=1&&metalness>=0&&metalness<=1);
  }
});
test("three independent decks have baked occlusion and window spill",()=>{
  const rgb=zlib.gunzipSync(Buffer.from(bounce,"base64"));
  const size=560*240*3;
  assert.equal(rgb.length,size*3);
  for(let i=0;i<3;i++){
    const b=rgb.subarray(size*i,size*(i+1));
    assert.ok(b.some(v=>v<84)&&b.some(v=>v>149));
    if(i)assert.ok(!b.equals(rgb.subarray(size*(i-1),size*i)));
  }
});
for(const name of ["canopy","belfry","bearing","orbit","zodiac","celestial","beacon",
  "quarry","crown","oculus","casement","station","ledger","nocturne","armature","geography","reservoir","feast","volumered","volumegreen"]){
  test("Meridian Blender mesh — "+name,()=>{
    let count=0,shade=false;
    for(const [key,nv,nt,origin,step,payload] of meshes[name]){
      assert.ok(Object.hasOwn(finishes,key));
      assert.ok(nt>0&&nv>2&&nv<65536);
      assert.ok(origin.every(Number.isFinite)&&step.every(k=>k>0&&Number.isFinite(k)));
      const bytes=zlib.gunzipSync(Buffer.from(payload,"base64"));
      assert.equal(bytes.length,nv*16+nt*6);
      for(let v=0;v<nv*16;v+=16){
        const len=Math.hypot(bytes.readInt8(v+10),bytes.readInt8(v+11),bytes.readInt8(v+12));
        assert.ok(len>125&&len<129);
        for(const offset of [6,8])assert.ok(bytes.readUInt16LE(v+offset)>0&&bytes.readUInt16LE(v+offset)<65535);
        if(bytes[v+13]<246)shade=true;
      }
      for(let i=nv*16;i<bytes.length;i+=2)assert.ok(bytes.readUInt16LE(i)<nv);
      count+=nt;
    }
    assert.ok(shade&&count>0&&count<22000);
  });
}
test("both entry points mount the same workshop mechanisms and retain both moving leaves",()=>{
  for(const dir of ["","rooms"]){
    const js=fs.readFileSync(path.join(root,"coast/meridian",dir,"hall.js"),"utf8");
    for(const id of ["canopy","belfry","bearing","orbit","celestial","zodiac","beacon","ledger","nocturne"])
      assert.ok(js.includes('"'+id+'"'),id);
    assert.ok(js.includes("surface.joinery(b,s,w,d)"));
    assert.ok(!js.includes("coreGlow"));
  }
});
