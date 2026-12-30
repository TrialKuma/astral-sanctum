"use strict";
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,"..");
test("镜头保留原始角度、俯仰有界、遇到限位后可以立刻反向，缓动与帧率无关",()=>{
  const source=require("node:fs").readFileSync(path.join(root,"coast/view.js"),"utf8");
  const create=require("node:vm").runInNewContext(source+"\nmakeFieldPitch");
  for(const [normal,close,low,high] of [[35,0,20,56],[36,0,20,56],[26,1,16,49]]){
    const pitch=create(),frame=(dt,room=0,front=0)=>pitch.degrees(dt,normal,close,room,front);
    assert.equal(frame(0),normal);
    pitch.adjust(-1);assert.equal(frame(1),low);
    assert.equal(pitch.approach,0);
    pitch.adjust(.05);assert.ok(frame(1/60)>low);
    pitch.adjust(-1);assert.equal(frame(1,1),low+6);
    assert.ok(frame(1,0,1)>low);
    pitch.adjust(100);assert.equal(frame(1),high);
    pitch.adjust(NaN);assert.equal(frame(1),high);
    pitch.adjust(-100);frame(1);
    assert.equal(pitch.eyes,1);assert.equal(pitch.approach,1);
    pitch.adjust(.1);frame(1/60);
    assert.ok(pitch.eyes<1);
    pitch.reset();assert.equal(frame(1),normal);
    assert.equal(pitch.approach,0);assert.equal(pitch.eyes,0);
  }
  const run=hz=>{
    const p=create();p.adjust(-1);let angle;
    for(let i=0;i<hz/10;i++)angle=p.degrees(1/hz,36,0,0,0);
    return angle;
  };
  assert.ok(Math.abs(run(30)-run(120))<1e-8);
});

function checkGroundCamera(T){
  const source=require("node:fs").readFileSync(path.join(root,"coast/ground-camera.js"),"utf8");
  let wall=Infinity;
  const world={Coast:{walkable:(x,z)=>z<wall},MeridianCourt:{plan:{clear:()=>true}}};
  const create=require("node:vm").runInNewContext(source+"\ncreateGroundCamera",world);
  const scene=new T.Scene(),cam=create(T,scene),native=scene.fog;
  const base={x:0,y:24,z:0,run:64,tilt:20*Math.PI/180,fov:17};
  const p={x:0,z:0},ground=()=>2;
  const shot=(progress,eyes,aspect=16/9,hall=null)=>cam.pose(p,hall,ground,0,1,aspect,base,progress,eyes,1/60,false);
  for(const aspect of [9/19.5,1,16/9,21/9]){
    cam.reset();
    for(let i=0;i<=150;i++){
      const pose=shot(Math.min(1,i/100),Math.max(0,(i-100)/50),aspect);
      assert.ok(pose.halfDepth<160&&pose.halfDepth>0);
      assert.ok(pose.halfWidth>0&&pose.halfWidth<140);
      assert.ok([pose.x,pose.y,pose.z,pose.fov,pose.tilt].every(Number.isFinite));
      if(i===100)assert.ok(!pose.hidden&&pose.run>3&&pose.run<3.2&&pose.x>0);
      if(i===150){
        assert.equal(pose.x,p.x);assert.equal(pose.z,p.z);
        assert.ok(pose.hidden&&pose.y-ground()>1.6&&pose.y-ground()<2.2&&pose.tilt<.04);
        cam.horizon(pose,null,true);
        assert.ok(scene.fog.far<pose.far&&scene.fog.near<scene.fog.far);
      }
    }
    // A free camera must return all the way to orbit without a final jump.
    assert.equal(shot(0,0,aspect).run,base.run);
    cam.horizon(null);
    assert.equal(scene.fog,native);
    assert.equal(scene.children.length,1);
    assert.equal(scene.children[0].visible,false);
  }
  cam.reset();
  const full=shot(1,0);
  wall=1.1;
  const tucked=shot(1,0);
  assert.ok(tucked.hidden&&tucked.run<wall);
  wall=Infinity;
  const first=shot(1,0);
  assert.ok(first.run>tucked.run&&first.run<full.run);
  for(let i=0;i<150;i++)shot(1,0);
  assert.ok(!shot(1,0).hidden);
  const hall={active:true,X:0,Z:0,level:6.4,inside:true,contains:p=>p.z<.6};
  assert.ok(shot(1,0,1,hall).run<.6);
}

function checkCurtainCamera(r){
  const source=require("node:fs").readFileSync(path.join(root,"coast/view.js"),"utf8");
  const fit=require("node:vm").runInNewContext(source+"\nmakeCurtainCamera()");
  const bank=r.landscape.cameraBank;
  assert.ok(bank.length>400);
  for(const [x,z] of [[-39.4,-116],[8,-106],[168,-136],[183.7,-80.5],[-163.8,-54.6]]){
    for(const [reach,lead,deg,fov] of [[80,4.5,36,20],[54,2,35,17],[16,2,26,23],
      [119,5.2,20,20],[71,5.2,56,20],[29,2,16,23],[20,2,49,23]]){
      const tilt=deg*Math.PI/180,rise=reach*Math.tan(tilt),tangent=Math.tan(fov*Math.PI/360);
      const screenY=(run,h,angle,lens)=>Math.tan(Math.atan2(h,run)-angle)/lens;
      const original=screenY(reach-lead,rise,tilt,tangent);
      const sample=(yaw,snap=false,water=bank)=>{
        const sn=Math.sin(yaw),cs=Math.cos(yaw);
        const focus={x:x+r.x-lead*sn,z:z+r.z-lead*cs,y:r.height(x,z)};
        return fit(water,focus,sn,cs,lead,reach,rise,tilt,tangent,1/60,snap);
      };
      for(let i=0;i<360;i+=2){
        const yaw=i*Math.PI/180,sn=Math.sin(yaw),cs=Math.cos(yaw);
        const eye=sample(yaw,i===0)||{reach,rise,tilt,tangent},run=eye.reach-lead;
        assert.ok(run>0&&eye.reach<=reach);
        assert.ok(Math.abs(screenY(run,eye.rise,eye.tilt,eye.tangent)-original)<1e-7);
        for(const p of bank){
          const dx=p.x-r.x-x,dz=p.z-r.z-z;
          const t=Math.max(0,Math.min(run,dx*sn+dz*cs));
          assert.ok((dx-sn*t)**2+(dz-cs*t)**2>3**2,"water crossed the sight line at "+[x,z,i]);
        }
      }
      if(x===-39.4&&reach===80){
        assert.ok(sample(-98*Math.PI/180,true)?.reach<reach);
        const tucked=sample(Math.PI,true);
        const out=sample(0);
        assert.ok(out.reach>tucked.reach&&out.reach<reach);
        for(let n=0;n<120;n++)sample(0);
        assert.equal(sample(0),undefined);
        assert.equal(sample(Math.PI,true,null),undefined);
        assert.equal(sample(Math.PI,true,[{x:r.x+x,z:r.z+z-40,top:1}]),undefined);
      }
    }
  }
}
test("The north scene uses the actual Three and GLTF loaders and the market stops at the upper window",async()=>{
  const saved=new Map();
  function globalForScene(name,obj){
    saved.set(name,Object.getOwnPropertyDescriptor(globalThis,name));globalThis[name]=obj;
  }
  for(const [name,value] of Object.entries({window:globalThis,self:globalThis,ProgressEvent:class{},
    createImageBitmap:async()=>({width:32,height:32}),grandeAsset:async(key,name)=>globalThis[name]})){
    globalForScene(name,value);
  }
  try{
    saved.set("CoastPlatform",Object.getOwnPropertyDescriptor(globalThis,"CoastPlatform"));
    for(const n of ["vendor/three.file.min","vendor/gltf.file","coast/platform","coast/north-ebisdo","coast/north-ebisdo-actors","coast/north-ebisdo-scene"]){
      require(path.join(root,n+".js"));
    }
    const T=globalThis.RiftFileThree,r=globalThis.GrandeRegion;
    checkGroundCamera(T);
    const detail="light";
    require(path.join(root,"coast/assets/north-ebisdo",detail+".glb.js"));
    await r.prepare(T,detail,{});
    const scene=new T.Scene(),sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
    const renderer={shadowMap:{enabled:true},getRenderTarget(){},setRenderTarget(){},render(){}};
    const view=r.mount({T,scene,sun,hemi,renderer,detail});
    checkCurtainCamera(r);
    const camera=new T.PerspectiveCamera(20,9/16,.35,1750),focus=new T.Vector3();
    const p={x:0,z:0},s={mobs:r.sites.map(site=>({site,x:site.x+r.x,z:site.z+r.z,
      step:0,dir:0,anim:0,flash:0,broken:0,neBurst:-10,aggressive:false}))};
    const inView=(x,z)=>Math.abs(x-focus.x)<52&&Math.abs(z-focus.z)<52;
    const game={available:()=>true};
    const draw=(x,z,t,atlas=false)=>{
      p.x=x+r.x;p.z=z+r.z;
      focus.set(p.x,r.height(x,z),p.z);
      camera.position.copy(focus).add(new T.Vector3(17,59,78));
      camera.lookAt(focus);camera.updateMatrixWorld();
      view.update({game,s,p,t,dt:1/30,focus,camera,inView,atlas});
      scene.updateMatrixWorld(true);
    };
    draw(...r.camp,0);
    const fish=scene.getObjectByName(r.npcs[0].name),cargo=scene.getObjectByName("刚送到的珊瑚");
    assert.ok(fish&&cargo);
    assert.equal(fish.visible,false);
    const nearWindow=t=>draw(-136,-8,t);
    nearWindow(11.1);
    const start=fish.position.y;
    nearWindow(14.94);
    const raised=fish.position.y;
    assert.ok(raised-start>5);
    assert.ok(Math.abs(raised-r.landscape.trade.high)<.21);
    nearWindow(.93);const from=cargo.position.x;assert.ok(cargo.visible);
    nearWindow(3.48);assert.ok(cargo.visible&&cargo.position.x-from>.62);
    nearWindow(8.58);assert.ok(fish.position.y>raised+3);
    const broker=r.npcs[0];
    for(let i=0;i<50;i++)draw(broker.x,broker.z,8.5+i/30);
    assert.ok(Math.abs(fish.position.y-r.landscape.trade.high)<.22);
    assert.ok(Math.hypot(fish.position.x-broker.x,fish.position.z-broker.z)<.37);
    for(const m of s.mobs){
      const o=r.spawn(T,m.site);
      r.updateMob(o,m,1.4,r.height(m.site.x,m.site.z),28);
      o.updateMatrix();assert.ok(o.matrix.elements.every(Number.isFinite),m.site.id);
    }
    for(const q of r.waypoints)draw(q.x,q.z,1.82);
    // From the gallery a patch can be outside the old orbit rectangle
    // while still appearing in front of the water. Keep both passes.
    const sea=scene.getObjectByName("栈桥下的深海潮汐");
    const sheet=scene.getObjectByName("通天水幕 · 异常交界缺口");
    const shore=scene.getObjectByName("雨蚀岩床");
    const horizon=sea.material.uniforms.horizon;
    assert.equal(horizon,sheet.material.uniforms.horizon);
    assert.equal(horizon.value.w,0);
    const far=camera.far;
    camera.far=129;
    view.update({game,s,p,t:2,dt:1/30,focus,camera,atlas:false,inView:()=>false,galleryView:()=>true});
    assert.equal(shore.visible,true);
    assert.equal(horizon.value.w,117);
    camera.far=far;
    draw(...r.camp,2.1);
    assert.equal(horizon.value.w,0);
    draw(0,0,12.66,true);
    assert.equal(horizon.value.w,0);
    let active=0;
    scene.traverse(o=>{
      if(!o.isMesh)return;
      active++;
      assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name);
      if(o.isInstancedMesh){
        const m=new T.Matrix4();
        for(let i=0;i<o.count;i++){
          o.getMatrixAt(i,m);assert.ok(m.elements.every(Number.isFinite),o.name+" "+i);
        }
      }
    });
    assert.ok(active>45,active+" meshes");
  }finally{
    for(const [k,desc] of saved)if(desc)Object.defineProperty(globalThis,k,desc);else delete globalThis[k];
  }
});

