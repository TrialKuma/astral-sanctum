"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),path=require("node:path"),fs=require("node:fs");
const root=path.join(__dirname,"../coast/assets");
function packet(name){
  const source=fs.readFileSync(path.join(root,name+".glb.js"),"utf8");
  const match=/^window\.(Plorant\w+GLB)="([a-zA-Z0-9+/=]+)";\s*$/.exec(source);
  assert.ok(match,name+" is a self-contained local script");
  const bytes=Buffer.from(match[2],"base64");
  assert.equal(bytes.toString("ascii",0,4),"glTF");
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const end=20+bytes.readUInt32LE(12);
  const meta=JSON.parse(bytes.toString("utf8",20,end));
  const payload=bytes.subarray(end+8);
  assert.equal(meta.buffers[0].byteLength,payload.length);
  const bytesAt=i=>{
    const q=meta.bufferViews[i];
    assert.ok(q.byteOffset>=0&&q.byteOffset+q.byteLength<=payload.length);
    return payload.subarray(q.byteOffset,q.byteOffset+q.byteLength);
  };
  for(const surface of meta.images){
    const image=bytesAt(surface.bufferView);
    assert.equal(surface.mimeType,"image/webp");
    assert.equal(image.toString("ascii",8,12),"WEBP");
    assert.ok(image.length>1024);
  }
  const output=new Map();
  for(const index of meta.scenes[meta.scene].nodes){
    const item=meta.nodes[index],shape=item.mesh!=null?item:meta.nodes[item.children[0]];
    const {indices,attributes}=meta.meshes[shape.mesh].primitives[0];
    const p=meta.accessors[attributes.POSITION],f=meta.accessors[indices];
    assert.equal(f.count%3,0);
    assert.equal(p.count,meta.accessors[attributes.TEXCOORD_0].count);
    assert.equal(p.count,meta.accessors[attributes.NORMAL].count);
    assert.ok(p.count<65536);
    const faces=bytesAt(f.bufferView);
    for(let j=0;j<f.count;j++)assert.ok(faces.readUInt16LE(2*j)<p.count);
    const skin=meta.skins?.[shape.skin];
    if(skin){
      const joints=bytesAt(meta.accessors[attributes.JOINTS_0].bufferView),weights=bytesAt(meta.accessors[attributes.WEIGHTS_0].bufferView);
      assert.equal(meta.accessors[skin.inverseBindMatrices].count,skin.joints.length);
      for(let v=0;v<p.count;v++){
        let n=0;
        for(let i=v*4;i<v*4+4;i++){n+=weights[i];assert.ok(joints[i]<skin.joints.length);}
        assert.equal(n,255,"every vertex has normalized skin weights");
      }
    }
    output.set(item.name,{triangles:f.count/3,bones:skin?.joints.length||0,height:item.scale[1]});
  }
  return {output,bytes:bytes.length};
}

test("Both quality tiers contain distinct scanned architectural parts and weighted playable rigs",()=>{
  const layouts={
    regalia:["folio-violet","orbit"],
    "plorant/actors":["moth","toad","golem","cluster","crate","vessel"],
    "plorant/city":["house","roof","lamp","wagon","stall","counter","dome","tower","spire","arcade","rail","pillar","jacaranda"]
  };
  for(const [key,names] of Object.entries(layouts)){
    const small=packet(key==="regalia"?"haart-grips-field":key+"-light");
    const large=packet(key==="regalia"?"haart-grips":key+"-full");
    assert.ok(small.bytes<large.bytes);
    for(const name of names){
      const a=small.output.get(name),b=large.output.get(name);
      assert.ok(a&&b,name);
      assert.ok(a.triangles>220&&a.triangles<b.triangles,name+" quality tiers");
      assert.equal(a.bones,b.bones);
      if(name==="folio-violet"||name==="orbit"){assert.ok(a.triangles>3200);assert.ok(b.triangles>14000);}
      if(name==="golem"){assert.ok(a.height>4);assert.ok(a.bones>12);}
      if(name==="moth"||name==="toad")assert.ok(a.bones>=5);
    }
  }
});

test("三人角色页和换人头像使用完整场景竖绘，学院与角色册共用哈特立绘",async()=>{
  const sharp=require("sharp");
  const {Expedition,GrandeWorld}=require("../tools/simulate.cjs").loadGame();
  const {roster}=Expedition.create({hero:"haart"}).catalogue.campaign;
  const haart=roster.find(entry=>entry.id==="haart");
  assert.equal(GrandeWorld.get("plorant").portrait,haart.portrait);
  for(const {name,portrait} of roster){
    const art=await sharp(path.resolve(__dirname,"..",portrait)).metadata();
    assert.equal(art.width*4,art.height*3,name+"的角色页需要 3:4 竖构图");
    assert.ok(art.width>=768,name+"的立绘应保留近景细节");
    assert.equal(art.hasAlpha,false,name+"的透明对白切图不能用在角色页");
  }
});

test("哈特的八种对白表情按对白索引从两张透明图集中读取",async()=>{
  const sharp=require("sharp");
  const {Prologue}=require("../tools/simulate.cjs").loadGame();
  const motions=["neutral","wry","concern","resolve","dry","thoughtful","weary","relieved"];
  const scene={id:"test",lines:motions.map(emotion=>["haart","",emotion])};
  for(const [page,atlas] of ["haart","haart-story"].entries()){
    const sheet=sharp(path.join(root,"dialogue",atlas+".webp"));
    const {width,height,hasAlpha}=await sheet.metadata();
    assert.deepEqual([width,height,hasAlpha],[1024,1024,true]);
    for(let cell=0;cell<4;cell++){
      const index=page*4+cell,line=Prologue.readLine(scene,index,"haart");
      assert.deepEqual([line.expression,line.atlas,line.cell],[motions[index],atlas,cell]);
      const alpha=await sheet.clone().extract({left:cell%2*512,top:Math.floor(cell/2)*512,width:512,height:512})
        .extractChannel("alpha").raw().toBuffer();
      assert.ok(alpha.includes(0)&&alpha.includes(255),motions[index]+"应包含人物与透明背景");
    }
  }
});
