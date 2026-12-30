"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../coast/lusgate");
const SunWalk=require("../coast/lusgate/walk.js"),LusgateTour=require("../coast/lusgate/tour.js");
const survey=require("../coast/lusgate/survey.js"),createField=require("../coast/lusgate/terrain.js");
const field=SunWalk.terrain;
const createCamera=vm.runInNewContext(fs.readFileSync(path.join(root,"camera.js"),"utf8")+
  "\ncreateArchCamera",{SunWalk,LusgateTour});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+" ≠ "+b);
function camera(x,z,aspect=16/9){
  const q=field.sample(x,z);
  assert.ok(q,"walkable camera origin");
  const p={x,z,y:q.y,camY:q.y,kind:q.kind,speed:0,on:false};
  const c=createCamera({p,lift:{open:false}},0);
  let yaw=c.turn(0,0),tilt=SunWalk.clamp(.20-(z-14)*.00375,-.18,.22);
  return {zoom:v=>c.magnify(Math.log(v/10.5)),view(a,t,dt=1/60){
    c.turn(a-yaw,(t-tilt)/1.5);
    const v=c.pose(p,p.camY,aspect,dt);
    yaw=v.yaw;tilt=v.tilt;
    assert.equal(field.cameraBlocked(v.x,v.y,v.z),false,[x,z,a,t].join(","));
    return {...v,arm:Math.hypot(v.x-p.x,v.z-p.z)};
  }};
}

test("楼梯转角原镜位落在蓝瓦内，收回到檐外且能看见角色及楼梯",()=>{
  // The east end of the street has opened up. Use the next inhabited
  // landing on the same climb, looking towards parcel 95.
  assert.equal(field.cameraBlocked(49.6869174932,43.1720376076,-109.9122181494),false);
  const x=29.549,z=-107.301,a=1.665633;
  const old=[41.2567376081,41.8719507664,-109.3589067277];
  assert.equal(field.sample(x,z).kind,"terrace");
  assert.equal(field.obstructed(...old),false);
  assert.equal(field.cameraBlocked(...old),true);
  const c=camera(x,z);
  for(const t of [.63,.32]){
    const v=c.view(a,t);
    near(v.fov,51.6);near(v.tilt,t);near(v.yaw,a);
    assert.ok(v.arm>10&&v.arm<11.8);
    assert.equal(v.hidden,false);
  }
  for(const ratio of [16/9,716/1268,2.33]){
    const orbit=camera(x,z,ratio);
    for(let i=0;i<=180;i++)orbit.view(a+i*Math.PI/90,.63+.58*Math.sin(i*.13));
  }
});

test("拉近和转身同时发生时，检查正在收回的镜头，保留开阔处默认距离",()=>{
  const spawn=camera(28.726,113).view(-.19,-.171);
  const full=10.5*Math.tan(31*Math.PI/180)/Math.tan(25.8*Math.PI/180);
  near(spawn.arm,Math.hypot(full,.94));
  const c=camera(29.549,-107.301);
  near(c.view(4.8,.63).arm,spawn.arm);
  c.zoom(1.5);
  assert.ok(c.view(1.665633,.63,1/120).arm<11.8);
  // On a long arm the curved shoulder offset and straight sight line
  // pass on opposite sides of the same corner.
  const wide=camera(38.019,-107.8581,2.33);
  wide.zoom(18);
  assert.ok(wide.view(4.490633,.65).arm<10);
});

test("以真实扫描顶点核对三份镜头包络，模型旋转和非均匀缩放后仍能覆盖挑檐",()=>{
  for(const type of ["town","terrace","hall"]){
    const name=type==="hall"?"lu-hall":type;
    const text=fs.readFileSync(path.join(root,"mesh",name+".glb.js"),"utf8");
    const data=Buffer.from(text.match(/="(Z2xU[^"]+)"/)[1],"base64");
    const end=20+data.readUInt32LE(12),glb=JSON.parse(data.toString("utf8",20,end));
    const f=createField({...survey,homes:[[type,52,75,-53,1.197,.84,1.51,.62]],walls:[],floors:[],trees:[]});
    const h=f.houses.byId[0];
    let n=0;
    for(const mesh of glb.meshes)for(const p of mesh.primitives){
      const a=glb.accessors[p.attributes.POSITION],b=glb.bufferViews[a.bufferView];
      const offset=end+8+(a.byteOffset||0)+(b.byteOffset||0);
      for(let i=0;i<a.count;i+=11){
        const k=offset+i*(b.byteStride||12),y=data.readFloatLE(k+4);
        if(y<.1)continue;
        const q=h.toWorld(data.readFloatLE(k),data.readFloatLE(k+8));
        assert.ok(f.cameraBlocked(q.x,h.y+y*h.sy,q.z),name+" vertex "+i);
        n++;
      }
    }
    assert.ok(n>1000);
    assert.equal(f.cameraBlocked(h.x,h.y+15,h.z),false);
    assert.equal(f.obstructed(h.x,h.y+3,h.z),false);
  }
});

test("门外踏步与通行面不包含镜头包络，室外眼点留空",()=>{
  const plain=createField({...survey,roofs:undefined});
  for(const h of field.houses.byId)for(const d of h.doors){
    const {x,z}=d.at(d.lead),q=field.sample(x,z);
    assert.ok(q);
    assert.deepEqual(q,plain.sample(x,z));
    assert.equal(field.cameraBlocked(x,q.y+1.55,z),false,h.name+" "+d.index);
  }
  // The old ledge on the slope is gone. The projection at the edge of
  // parcel 126 still needs a clear lens without moving the feet.
  const grass=field.sample(58.805565,-32.078285);
  assert.equal(field.cameraBlocked(58.805565,grass.y+1.55,-32.078285),false);
  const x=47.08,z=18.45,q=field.sample(x,z),c=camera(x,z);
  assert.equal(field.cameraBlocked(x,q.y+1.55,z),true);
  assert.deepEqual(q,plain.sample(x,z));
  for(const a of [-.17371,Math.PI-.17371]){
    const v=c.view(a,.24);
    assert.ok(v.hidden&&v.arm>0&&v.arm<=.85);
    near(v.y,q.y+1.55);
  }
});
