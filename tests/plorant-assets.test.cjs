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
  assert.ok(fs.statSync(path.join(root,"haart-portrait.webp")).size>20000);
});
