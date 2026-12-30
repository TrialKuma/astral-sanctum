"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),zlib=require("node:zlib");
const {Coast}=require("./helpers/campaign.cjs")({run:"reach-camera",kit:"full"});
const {campus:site,bind}=Coast.reaches,P=site.plan;
const context={},document={currentScript:{}};
function load(file,after=""){
  const body=fs.readFileSync(path.join(__dirname,"..",file),"utf8");
  vm.compileFunction(body+"\n"+after,["window","document"],{filename:file})(context,document);
}
load("vendor/three.file.min.js");
load("coast/assets/reaches/plorant.js");
load("coast/assets/reaches/plorant-fixtures.js");
load("coast/reaches/camera.js","Object.assign(window,{makeReachProbe,makeReachCamera});");
const T=context.RiftFileThree;

// Use the actual shipped triangles. A plan-only test will miss a turret
// occupying a walkway where the navigation mesh has no obstruction.
function loadHall(fixtures){
  const root=new T.Group();
  const {positions,models,actions}=context.ReachBundle;
  if(fixtures){
    Object.assign(models,fixtures.models);
    Object.assign(positions,fixtures.positions);
  }
  for(const [key,parts] of Object.entries(models)){
    if(positions[key]||actions[key])continue;
    for(const [,nv,nt,lo,scale,packed] of parts){
      const data=zlib.gunzipSync(Buffer.from(packed,"base64"));
      const words=new Uint16Array(data.buffer,data.byteOffset,nv*8+nt*3);
      const xyz=new Float32Array(3*nv),g=new T.BufferGeometry();
      for(let i=0;i<nv;i++)for(let j=0;j<3;j++)xyz[3*i+j]=lo[j]+scale[j]*words[i*8+j];
      g.setAttribute("position",new T.BufferAttribute(xyz,3));
      g.setIndex(new T.BufferAttribute(words.subarray(nv*8),1));
      const mesh=new T.Mesh(g);
      mesh.name=key;
      root.add(mesh);
    }
  }
  return root;
}
const root=loadHall(document.currentScript.fixtures),probe=context.makeReachProbe(T,root,P);
const slot={site,hall:{root},probe};
function at(x,z,h){
  const p=site.point(x,z),r=bind(p,{...p,reachId:site.id,reachHeight:h},()=>true);
  assert.ok(r.active,[x,z,h].join(","));
  return {p,r};
}

test("学院两条天台连廊让角色可走，膝盖到头顶均不穿过塔身或屋顶",()=>{
  for(const side of [-1,1])for(const z of [8.1,9.5,10.8]){
    const {r}=at(16*side,z,18);
    for(let i=0;i<44;i++){
      r.tick(.1);
      r.move(side*.5,0,()=>true);
    }
    assert.ok(Math.abs(r.local.x-38*side)<.01);
    assert.equal(r.local.y,18);
    for(const y of [18.31,19.27,20.43]){
      const d=probe(new T.Vector3(16*side,y,z),new T.Vector3(side,0,0),22,r.opens);
      assert.ok(d>21.99,[side,z,y,d].join(","));
    }
  }
});

test("誊写坊实墙和闭门截断镜头，开门只让出门洞",()=>{
  const closed=P.doors.map(()=>0),open=P.doors.map(d=>+(d.x===-42&&d.z===64&&d.y===0));
  const east=new T.Vector3(1,0,0),clear=(z,doors)=>probe(new T.Vector3(-47,1.3,z),east,12,doors);
  assert.ok(clear(64,closed)<5);
  assert.ok(clear(64,open)>11.9);
  assert.ok(clear(60,open)<5);
});

test("西阶脚底落在台阶平面，逻辑位置仍然平滑爬升",()=>{
  const {r,p}=at(-8,5.9,.05);
  assert.ok(Math.abs(r.local.y-.05)<.001);
  assert.ok(Math.abs(r.tread(p.x,p.z)-site.base-.2)<.001);
  assert.equal(r.tread(p.x+4,p.z),undefined);
});

test("室内、楼梯和桥面旋转镜头时保留角色和头部视线",()=>{
  for(const [x,z,h] of [[-47,64,0],[-40,64,0],[-8,-.5,3.25],[28,9.7,18],[13,9.47,18]]){
    const {p,r}=at(x,z,h);
    for(let i=0;i<16;i++)r.tick(1/30);
    const fit=context.makeReachCamera(T),cam=new T.PerspectiveCamera(17,2,.25,850);
    const foot=site.base+h+.025;
    for(let i=0;i<24;i++){
      const yaw=i*Math.PI/12,sn=Math.sin(yaw),cs=Math.cos(yaw),tilt=.61;
      cam.fov=17;
      cam.position.set(p.x+sn*41*Math.cos(tilt),foot+1.24+41*Math.sin(tilt),p.z+cs*41*Math.cos(tilt));
      const result=fit(slot,r,cam,p,foot,sn,cs,tilt,0,1/60,i===0);
      const label=[x,z,h,i].join(",");
      assert.equal(result.hidden,false,label);
      assert.ok(cam.position.y>foot&&cam.fov<90,label);
      const loc=site.local(cam.position.x,cam.position.z);
      if(x===-47)assert.ok(loc.x< -42&&cam.position.y<site.base+6,label);
      for(const dy of [1.26,2.18]){
        const a=new T.Vector3(x,h+.025+dy,z);
        const b=new T.Vector3(loc.x,cam.position.y-site.base,loc.z).sub(a);
        const d=b.length();
        assert.ok(probe(a,b.normalize(),d,r.opens)>=d-.21,label);
      }
    }
  }
});

test("拾潮船坞门框两侧转过一周，过肩视角保持焦距、俯角和连续避障",()=>{
  load("coast/assets/reaches/port.js");
  load("coast/ground-camera.js","window.ground=createGroundCamera;");
  const port=Coast.reaches.byId.get("port"),hall=loadHall();
  const ray=context.makeReachProbe(T,hall,port.plan);
  const slot={site:port,probe:ray};
  const door=port.plan.doors.find(a=>a.name==="航海档案室门"&&!a.side);
  for(const [aspect,dx,dz] of [[2.08,0,0],[2.08,.78,-1.25],[.56,0,0]]){
    const p=port.point(door.x+dx,door.z+dz);
    const r=bind(p,{...p,reachId:port.id,reachHeight:door.y},()=>true);
    assert.ok(r.active);
    for(let j=0;j<18;j++)r.tick(1/30);
    const fit=context.makeReachCamera(T),ground=context.ground(T,new T.Scene());
    const cam=new T.PerspectiveCamera(17,aspect,.25,850),dt=1/60;
    const foot=port.base+door.y+.025,from=new T.Vector3(r.local.x,foot-port.base+1.76,r.local.z);
    let last;
    for(let i=0;i<=120;i++){
      const yaw=port.rot+i*Math.PI/60,sn=Math.sin(yaw),cs=Math.cos(yaw);
      const pose=ground.pose(p,null,()=>foot,sn,cs,aspect,
        {x:p.x,z:p.z,y:foot+25,tilt:.61,run:35,fov:17},1,0,dt,!i,r,true);
      cam.fov=pose.fov;
      cam.position.set(pose.x,pose.y,pose.z);
      const result=fit(slot,r,cam,p,foot,sn,cs,pose.tilt,pose.close,dt,!i);
      assert.equal(cam.fov,pose.fov);
      assert.equal(result.tilt,pose.tilt);
      if(last)assert.ok(cam.position.distanceTo(last)<.5,"每帧转 3° 时不可瞬移到角色头部");
      last=cam.position.clone();
      const q=port.local(last.x,last.z);
      const direction=new T.Vector3(q.x,last.y-port.base,q.z).sub(from),length=direction.length();
      assert.ok(ray(from,direction.normalize(),length,r.opens)>=length-.001);
    }
  }
});
