"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const root=path.join(__dirname,"..");
const {Coast}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const stations=Coast.layout.port.landmarks.filter(p=>p.model==="tideLight");

// Both offline packs, plus the production web simplifier. Keep glTF's
// interleaved attributes and shared primitives. Stub only image decoding.
async function load(id){
  const c=vm.createContext({atob,console,performance,URL,Blob,Request,Headers,fetch,TextDecoder,TextEncoder,
    AbortController,AbortSignal,ArrayBuffer,Uint8Array,DataView,setTimeout,clearTimeout,
    createImageBitmap:async()=>({width:4,height:4,close(){}})});
  c.self=c.window=c;
  c.document={createElementNS:()=>new EventTarget()};
  for(const name of ["vendor/three.file.min","vendor/gltf.file","coast/platform","coast/delivery","coast/tide-light","coast/harbor-street"])
    vm.runInContext(fs.readFileSync(path.join(root,name+".js"),"utf8"),c,{filename:name});
  const {firstMesh}=await import("../tools/web-mesh.mjs");
  const asset=fs.readFileSync(path.join(root,"coast/assets",id+".glb.js"),"utf8");
  const original=Buffer.from(asset.split('"')[1],"base64"),end=20+original.readUInt32LE(12);
  const source=JSON.parse(original.toString("utf8",20,end));
  const {doc,bin}=await firstMesh(id,source,original.subarray(end+8));
  doc.buffers[0].byteLength=bin.length;
  const json=Buffer.from(JSON.stringify(doc)),n=(json.length+3)&~3;
  const travel=Buffer.alloc(n+28+bin.length,32);
  original.copy(travel,0,0,20);json.copy(travel,20);bin.copy(travel,n+28);
  travel.writeUInt32LE(travel.length,8);travel.writeUInt32LE(n,12);
  travel.writeUInt32LE(bin.length,20+n);travel.writeUInt32LE(0x004e4942,24+n);
  const entry={key:"HarborGLB",url:id,size:original.length,bytes:original.length,scenery:true};
  let requests=0;
  const assets={catalog:{models:{[id]:entry}},url:x=>new URL(x,"https://example.test/"),
    utf8:v=>new TextDecoder().decode(v),blob:([bytes])=>bytes,gunzip:bytes=>bytes.buffer,
    request:(_,options,receive)=>{
      requests++;
      const parts=[original];return receive({ok:true,status:200,next:()=>parts.shift()});
    }};
  const delivery=c.CoastDelivery=c.createCoastDelivery(c.CoastPlatform.create({assets}));
  const pack=await new c.CoastGLTFLoader().parseAsync(Uint8Array.from(travel).buffer,"");
  delivery.refine(pack);delivery.firstFrame();
  return {T:c.RiftFileThree,street:c.HarborStreet,delivery,requests:()=>requests,
    template:pack.scene.getObjectByName("lib_tideLight"),pack};
}

function meshes(root){
  const nodes=[];root.traverse(o=>{if(o.isMesh)nodes.push(o);});return nodes;
}
const role=o=>o.material.name.split(" / ")[1];
const geometries=root=>meshes(root).map(o=>o.geometry);
function measure({T,street},root,p){
  root.updateMatrixWorld();
  const byRole=name=>meshes(root).filter(o=>role(o)===name);
  const [leaf]=byRole("Shutter"),box=new T.Box3().setFromObject(leaf,true);
  const size=box.getSize(new T.Vector3()),base=.646*p.scale;
  assert.ok(Math.abs(box.min.y-base)<.002);
  assert.ok(Math.abs(size.x-1.48)<.005&&Math.abs(size.y-2.909)<.005);
  assert.ok(leaf.material.map&&leaf.geometry.attributes.uv);
  const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1));
  // In particular check both jambs: a decimated plaster triangle used
  // to cross the left corner when the front opening was enlarged.
  for(const x of [-.705,-.44,0,.44,.705])for(const y of [.12,1.36,2.23,2.70,2.775]){
    ray.ray.origin.set(x,base+y,4.4);
    const [front]=ray.intersectObject(root,true);
    assert.ok(["Shutter","Iron","Copper","Ring"].includes(role(front.object)),
      `tower ${p.scale} door ${x},${y} covered by ${role(front.object)}`);
  }
  // A 2.46 m walker fits the spring line. Check the crown, both returns,
  // all seven windows and the projecting handle.
  const forward=(x,y)=>{
    ray.ray.origin.set(x,y,4.4);ray.ray.direction.set(0,0,-1);
    return ray.intersectObject(root,true)[0];
  };
  for(const x of [-.65,0,.65])assert.equal(role(forward(x,base+2.98).object),"Painted");
  assert.equal(role(forward(0,base+2.88).object),"Shutter");
  const k=p.scale,first=Math.max(4.89*k,base+4.067),second=Math.max(7.90*k,first+1.89*k);
  const windows=[
    [0,first,1.391*k],[0,second,Math.min(1.32*k,9.472*k-second)],
    [1,3.208*k,1.28],[1,6.69*k,1.22],[2,5.17*k,1.26],
    [3,3.65*k,1.28],[3,7.035*k,1.22]
  ];
  for(const [side,y,height] of windows){
    const sn=Math.sin(side*Math.PI/2),cs=Math.cos(side*Math.PI/2);
    ray.ray.direction.set(-sn,0,-cs);
    for(const x of [-.2,.2])for(const h of [.17,.5,.835]){
      ray.ray.origin.set(4*sn+x*cs,y+h*height,4*cs-x*sn);
      const [pane]=ray.intersectObject(root,true);
      assert.equal(role(pane.object),"Pane");
      assert.equal(pane.object.material.map,leaf.material.map);
    }
  }
  const leafZ=forward(0,base+1.5).point.z;
  for(const side of [-1,1]){
    const jamb=forward(side*.79,base+1.5);
    assert.equal(role(jamb.object),"Painted");
    assert.ok(jamb.point.z>leafZ+.18);
    // Front-only UV projection produced conspicuous lines along the jamb.
    const inside=depth=>{
      ray.ray.origin.set(0,base+1.5,leafZ+depth);ray.ray.direction.set(side,0,0);
      const [hit]=ray.intersectObject(root,true);
      assert.equal(role(hit.object),"Painted");
      return hit.uv.x;
    };
    assert.ok(Math.abs(inside(.046)-inside(.169))>.012);
  }
  const [ring]=byRole("Ring");
  assert.ok(ring.geometry.attributes.uv&&ring.geometry.index.count>600);
  assert.ok(new T.Box3().setFromObject(ring,true).max.z>leafZ+.035);
  const {steps,half,mz}=street.treads(p.scale);
  const knob=new T.Box3(),lamp=new T.Box3(),tip=new T.Vector3();
  let railTop=-Infinity,lane=Infinity;
  for(const o of meshes(root)){
    const q=o.geometry.attributes.position,r=role(o);
    if(!["Copper","Light","Iron"].includes(r))continue;
    for(let i=0;i<q.count;i++){
      const v=tip.fromBufferAttribute(q,i).applyMatrix4(o.matrixWorld);
      if(r==="Copper"&&v.z>0&&v.y<base+2)knob.expandByPoint(v);
      if(r==="Light"&&v.z>0&&v.y<base+5)lamp.expandByPoint(v);
      if(r==="Iron"&&v.z>2.2*p.scale&&Math.abs(v.x)>1&&v.y<base+1.6){
        railTop=Math.max(railTop,v.y-base);
        if(p===stations[0])lane=Math.min(lane,2.5922+.77847*v.x-.62768*v.z);
      }
    }
  }
  assert.ok(Math.abs(knob.getCenter(tip).y-base-1.449)<.003);
  assert.ok(Math.abs(lamp.getCenter(tip).y-base-3.447)<.004);
  assert.ok(railTop>1.075&&railTop<1.145&&lane>.30);

  assert.ok(Math.abs(half*p.scale-.986)<.001);
  assert.ok(Math.hypot(steps.at(-1).front,half)<=Math.hypot(4.01,.894)+1e-5);
  ray.ray.direction.set(0,-1,0);
  for(const step of steps.slice(2)){
    ray.ray.origin.set(0,2,(step.front-.085*mz)*p.scale);
    const [tread]=ray.intersectObject(root,true);
    assert.ok(Math.abs(tread.point.y-step.top*p.scale)<.002);
  }
}

for(const id of ["harbor-field","harbor"])test(id+" 三座灯塔按人物尺度开门，M 地图往返各自复用原画质",async()=>{
  const state=await load(id),{template,street,delivery,T}=state;
  const raw=geometries(template),rawLeaf=meshes(template).find(o=>role(o)==="Shutter");
  const lights=stations.map(p=>{
    const o=template.clone(true);o.scale.setScalar(p.scale);
    street.dress(T,o,{zone:"port",...p});
    measure(state,o,p);
    const field=geometries(o);
    street.dress(T,o,{zone:"port",...p});
    geometries(o).forEach((g,i)=>assert.equal(g,field[i]));
    assert.notEqual(meshes(o).find(o=>role(o)==="Shutter").material,rawLeaf.material);
    const m=meshes(o).find(o=>role(o)==="Shutter").material;
    assert.notEqual(m.map,rawLeaf.material.map);
    assert.equal(m.bumpMap,m.map);assert.equal(m.map.flipY,false);
    geometries(o.getObjectByName("tideLight_Fresnel")).forEach((g,i)=>
      assert.equal(g,geometries(template.getObjectByName("tideLight_Fresnel"))[i]));
    delivery.landmark(o,0);return {o,p,field};
  });
  assert.equal(lights.length,3);
  assert.equal(state.requests(),0);
  delivery.landmark(lights[0].o,470);await delivery.settled;
  assert.equal(state.requests(),1);assert.equal(delivery.revision,1);
  for(const {o,p,field} of lights){
    geometries(o).forEach((g,i)=>assert.equal(g,field[i]));
    delivery.landmark(o,480);measure(state,o,p);
    const lens=o.getObjectByName("tideLight_Fresnel"),start=lens.quaternion.clone();
    const mixer=new T.AnimationMixer(o);
    mixer.clipAction(state.pack.animations.find(a=>a.name==="Lantern")).play();
    mixer.update(.4);assert.ok(start.angleTo(lens.quaternion)>.01);
    const near=geometries(o);
    assert.ok(near.some((g,i)=>g.index.count>field[i].index.count));
    for(const pixels of [0,420,0,420]){
      delivery.landmark(o,pixels);
      geometries(o).forEach((g,i)=>assert.equal(g,(pixels?near:field)[i]));
    }
    assert.ok(Coast.obstacles.some(([x,z,r])=>x===p.x&&z===p.z&&r===2.95*p.scale));
  }
  geometries(template).forEach((g,i)=>assert.equal(g,raw[i]));
  assert.equal(state.requests(),1);
});
