"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {gunzipSync}=require("node:zlib");
const read=file=>fs.readFileSync(path.resolve(__dirname,"..",file),"utf8");

function parse(bytes){
  const buf=Buffer.from(bytes),n=buf.readUInt32LE(12),doc=JSON.parse(buf.subarray(20,20+n));
  const body=buf.subarray(28+n);
  function view(i){
    const {byteOffset=0,byteLength}=doc.bufferViews[i];
    return body.subarray(byteOffset,byteOffset+byteLength);
  }
  return {doc,body,view,attribute:i=>view(doc.accessors[i].bufferView)};
}
function fixture(count,legacy=false){
  const pos=new Float32Array(count*3),normal=new Int16Array(count*4);
  for(let i=0;i<count;i++){
    // Reuse two extreme triples at distances 65535 and 65536 respectively.
    const j=i===65535?0:i===65537?1:i<2?i:2+(i%4000);
    const x=j===0?-32768:j===1?32767:(j*13717<<16>>16);
    const y=j===0?32767:j===1?-32768:(j*9131<<16>>16);
    pos.set([x/4096,y/4096,j/4096],3*i);
    normal.set([x,y,j,0],4*i);
  }
  if(legacy){pos[0]=9;normal[3]=1;}
  const body=Buffer.concat([Buffer.from(pos.buffer),Buffer.from(normal.buffer)]);
  const doc={asset:{version:"2.0"},nodes:[{mesh:0}],buffers:[{byteLength:body.length}],meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1}}]}],
    accessors:[{type:"VEC3",componentType:5126,bufferView:0,count},{type:"VEC3",componentType:5122,bufferView:1,count}],
    bufferViews:[{buffer:0,byteLength:pos.byteLength},{buffer:0,byteOffset:pos.byteLength,byteLength:normal.byteLength,byteStride:8}]};
  const json=Buffer.from(JSON.stringify(doc)),n=(json.length+3)&~3,head=Buffer.alloc(28+n,32);
  [0x46546c67,2,head.length+body.length,n,0x4e4f534a].forEach((x,i)=>head.writeUInt32LE(x,4*i));
  json.copy(head,20);head.writeUInt32LE(body.length,20+n);head.writeUInt32LE(0x004e4942,24+n);
  return Buffer.concat([head,body]);
}
async function build(sources){
  const {packLusgate}=await import("../tools/lusgate-web.mjs");
  const files=new Map(),other=fixture(3);
  const keys=["hill","arch","plinth","town","terrace","watch",...Object.keys(sources)];
  const catalog=await packLusgate(file=>{
    if(file.endsWith("street-indices.js"))return "window.LusgateStreetLevels={};";
    const k=path.basename(file,".glb.js").replace("arch-b","arch"),src=sources[k]||other;
    return typeof src==="string"?src:'window.LusgateAssets["'+k+'"]="'+src.toString("base64")+'";\n';
  },(id,ext,buf)=>{
    const url=id+"-"+files.size+"."+ext;
    files.set(url,buf);return url;
  },keys);
  return async(key,edit)=>{
    const assets={catalog:{lusgate:catalog},streaming:true,utf8:b=>Buffer.from(b).toString(),blob:b=>new Blob(b),
      async gunzip(blob){
        const data=Uint8Array.from(gunzipSync(await blob.arrayBuffer()));
        edit?.(data,parse(data));
        return data.buffer;
      },
      request(url,opts,consume){
        const queue=[files.get(url)];
        return consume({status:200,ok:true,next:()=>queue.shift()});
      }};
    const ctx={CoastPlatform:{browser:{assets,time:()=>0,frame:queueMicrotask}}};
    vm.runInNewContext(read("coast/delivery.js"),ctx);
    return parse(await ctx.CoastDelivery.lusgate(key));
  };
}
test("卢城原人马包保留顶点序、每条 UV 缝、完整法线、主索引与原马匹远景",async()=>{
  const keys=["lu-keeper","lu-hostler","lu-surveyor","lu-groom","lu-horse"];
  const sources=Object.fromEntries(keys.map(k=>[k,read("coast/lusgate/mesh/"+k+".glb.js")]));
  const load=await build(sources);
  for(const k of keys){
    const window={LusgateLevels:{},LusgateAssets:{}};
    vm.runInNewContext(sources[k],{window});
    const original=parse(Buffer.from(window.LusgateAssets[k],"base64")),out=await load(k);
    assert.equal(out.doc.asset.extras.transferRepeat.length,2,k);
    assert.equal(JSON.stringify(out.doc.asset.extras.lusgateLOD),JSON.stringify(window.LusgateLevels[k]),k);
    const {attributes:a,indices}=original.doc.meshes[0].primitives[0];
    for(const i of [a.NORMAL,a.TEXCOORD_0,indices])assert.ok(original.attribute(i).equals(out.attribute(i)),k);
    const p=original.attribute(a.POSITION),xyz=new Float32Array(p.buffer,p.byteOffset,p.length/4);
    const expected=Float32Array.from(xyz,x=>Math.round(x*4096)/4096||0);
    assert.ok(Buffer.from(expected.buffer).equals(out.attribute(a.POSITION)),k);
  }
});
test("跨过 16 位回指上限仍还原字节，超界坐标和非零填充退回旧编码，拒绝坏引用",async()=>{
  const rows=fixture(65540),old=fixture(4000,true),load=await build({rows,old});
  const got=await load("rows"),legacy=await load("old");
  assert.equal(got.doc.asset.extras.transferRepeat.length,2);
  assert.ok(got.body.equals(parse(rows).body));
  assert.equal(legacy.doc.asset.extras.transferRepeat,undefined);
  assert.ok(legacy.body.equals(parse(old).body));
  await assert.rejects(load("rows",(data,{body})=>{data[data.length-body.length]=1;}),/Invalid attribute reference/);
});
