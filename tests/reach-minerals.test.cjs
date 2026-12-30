"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),zlib=require("node:zlib");
const window={},document={currentScript:{}};
const source=f=>fs.readFileSync(path.join(__dirname,"..",f),"utf8");
for(const file of ["vendor/three.file.min.js","coast/assets/reaches/plorant-fixtures.js","coast/assets/reaches/kit.js"]){
  vm.compileFunction(source(file),["window","document"])(window,document);
}
const T=window.RiftFileThree;
const {GrandeMinerals,reachCutFrames,reachJewel}=vm.compileFunction(source("coast/reaches/bundle.js")+
  "\nreturn {GrandeMinerals,reachCutFrames,reachJewel};")();

test("同一帧的晶体只取一次背景，显式选回纹理槽零，轻量档和离屏绘制不复制",()=>{
  const gl={TEXTURE0:33984},sizes=[];
  let width=1520,height=922,bound=3,target=null;
  const renderer={
    info:{render:{frame:1}},getRenderTarget:()=>target,getContext:()=>gl,
    state:{activeTexture(slot){bound=slot;}},
    getDrawingBufferSize:v=>v.set(width,height),
    copyFramebufferToTexture(texture,origin){
      assert.equal(bound,gl.TEXTURE0);
      sizes.push([texture.image.width,texture.image.height,origin.x,origin.y]);
      bound=3;
    }
  };
  const a=new T.MeshStandardMaterial(),b=a.clone(),low=a.clone();
  const first=GrandeMinerals.refraction(T,a,false),second=GrandeMinerals.refraction(T,b,false);
  const lite=GrandeMinerals.refraction(T,low,true);
  a.onBeforeRender(renderer);b.onBeforeRender(renderer);
  assert.deepEqual(sizes,[[1344,864,88,29]]);
  assert.equal(first.underlay.value,second.underlay.value);
  assert(first.bend.value>0);
  renderer.info.render.frame++;
  target={};a.onBeforeRender(renderer);
  assert.equal(first.bend.value,0);
  target=null;low.onBeforeRender(renderer);
  assert.equal(lite.bend.value,0);assert.equal(sizes.length,1);
  b.onBeforeRender(renderer);assert.equal(sizes.length,2);
  width=720;height=428;renderer.info.render.frame++;
  a.onBeforeRender(renderer);assert.deepEqual(sizes[2],[720,428,0,0]);
  assert.notEqual(first.underlay.value,second.underlay.value);
});

function geometry([,n,t,lo,step,encoded]){
  const bytes=zlib.gunzipSync(Buffer.from(encoded,"base64"));
  const g=new T.BufferGeometry(),pos=new Float32Array(n*3),uv=new Uint16Array(n*2);
  for(let i=0;i<n;i++){
    for(let j=0;j<3;j++)pos[3*i+j]=lo[j]+step[j]*bytes.readUInt16LE(16*i+2*j);
    for(let j=0;j<2;j++)uv[2*i+j]=bytes.readUInt16LE(16*i+6+2*j);
  }
  g.setAttribute("position",new T.BufferAttribute(pos,3));
  g.setAttribute("uv",new T.BufferAttribute(uv,2,true));
  g.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer,bytes.byteOffset+n*16,t*3),1));
  return g;
}
test("学院四颗悬晶为闭合切面，晶体、珐琅和石盘分别采样",()=>{
  const f=document.currentScript.fixtures,pad=f.models._pad;
  assert.equal(f.materials.inlay[0],"iris");
  assert.equal(f.materials.champleve[0],"iris-gilt");
  assert.equal(f.materials.navette[0],"amethyst");
  assert(f.gilt&&f.iris&&pad.some(part=>part[0]==="champleve"));
  const g=geometry(pad.find(part=>part[0]==="navette"));
  const m=new T.MeshStandardMaterial();m.name="navette";
  reachJewel(T,g,m,{},false);
  const p=g.attributes.position,counts=[0,0,0,0];
  for(let j=0;j<p.count;j++){
    const x=p.getX(j),z=p.getZ(j);
    counts[Number(x>0)*2+Number(z>0)]++;
    assert(Math.abs(Math.abs(x)-1.44)<.21&&Math.abs(Math.abs(z)-1.44)<.21);
    assert(p.getY(j)>.86&&p.getY(j)<1.78);
  }
  assert.equal(g.index.count,4*64*3);
  assert.deepEqual(counts,[192,192,192,192]);
  assert(g.userData.jewelPlanes.every(p=>p.w>0));
  assert.equal(g.userData.jewelPlanes.length,64);
  for(let i=0;i<g.index.count;i++)assert.equal(g.attributes.bary.array[3*g.index.getX(i)+i%3],1);
});
test("共用贴图的粉晶与布面、潮水与水晶使用各自的着色",()=>{
  const g=geometry(window.ReachKit._salt.find(part=>part[0]==="paint"));
  assert(reachCutFrames(T,"salt","_salt",g,"paint"));
  assert.deepEqual(g.userData.crystalCuts,[0,0,3,0,0]);
  const a=g.attributes.crystalPoint;
  assert.equal(Array.from(g.index.array).filter(i=>a.getW(i)===3).length,3*36*3);
  assert.equal(Array.from(g.index.array).filter(i=>!a.getW(i)).length,12*3);
  assert.equal(reachCutFrames(T,"north-ebisdo","Tide.Run",g,"gem"),false);
});

test("学院四座环阵的下层青晶各有晶形，保留上层悬晶、主晶与石座",()=>{
  const data={};
  vm.compileFunction(source("coast/assets/reaches/plorant.js"),["window"])(data);
  for(let seat=0;seat<4;seat++)for(const set of ["Cradle","Locks"]){
    const key=set+"."+seat;
    const g=geometry(data.ReachBundle.models[key].find(p=>p[0]==="gem"));
    const {position:original,uv}=g.attributes,oldFaces=g.index.count;
    g.setAttribute("normal",new T.BufferAttribute(new Int8Array(original.count*3),3,true));
    assert(reachCutFrames(T,"plorant",key,g,"gem"));
    const {position:p,normal,crystalPoint:point}=g.attributes;
    assert.equal(g.index.count,oldFaces+2*36*3);
    assert.deepEqual(uv.array,g.attributes.uv.array.subarray(0,uv.array.length));
    const id=i=>point.getW(i),isLower=i=>id(i)>2.1&&id(i)<2.5,heights=new Map();
    for(let i=0;i<original.count;i++){
      if(!isLower(i)){
        for(const read of ["getX","getY","getZ"])assert.equal(p[read](i),original[read](i));
      }else{
        if(!heights.has(id(i)))heights.set(id(i),[]);
        heights.get(id(i)).push(p.getY(i));
      }
    }
    assert.equal(heights.size,6);
    const spans=Array.from(heights.values(),ys=>Math.max(...ys)-Math.min(...ys));
    assert(Math.max(...spans)-Math.min(...spans)>(set==="Cradle"?.5:.2));
    const xyz=i=>new T.Vector3().fromBufferAttribute(p,i);
    for(let j=0;j<g.index.count;j+=3){
      const [a,b,c]=g.index.array.subarray(j,j+3);
      if(!isLower(a))continue;
      const face=xyz(b).sub(xyz(a)).cross(xyz(c).sub(xyz(a))).normalize();
      assert(face.dot(new T.Vector3().fromBufferAttribute(normal,a))>.98);
    }
  }
});

test("阶梯讲堂和封晶实验室最上面的一层是石板，支撑墙面不穿过可行走面",()=>{
  const data={};
  vm.compileFunction(source("coast/assets/reaches/plorant.js"),["window"])(data);
  const pieces=[],mat=new T.MeshBasicMaterial({side:T.DoubleSide});
  for(const name of ["Landings","Containment"]){
    for(const row of data.ReachBundle.models[name]){
      const mesh=new T.Mesh(geometry(row),mat);
      mesh.name=row[0];pieces.push(mesh);
    }
  }
  for(const level of [30,42]){
    for(const [x,z] of [[12.8,-4],[10.4,-3.7],[12.75,-1.05],[14.65,-2.24]]){
      const ray=new T.Raycaster(new T.Vector3(x,level+.35,z),new T.Vector3(0,-1,0),0,1);
      const hits=ray.intersectObjects(pieces,false);
      assert.equal(hits[0].object.name,"marble");
      assert(Math.abs(hits[0].point.y-level)<.002);
      assert(!hits.some(h=>h.object.name!=="marble"&&h.point.y>level-.03));
    }
  }
});
