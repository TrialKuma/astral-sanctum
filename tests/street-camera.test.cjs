"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {Coast,GrandeWorld}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const source=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const host=vm.createContext({console,URL,Blob,Request,Headers,fetch,performance,AbortController,AbortSignal,TextDecoder,TextEncoder,
  ArrayBuffer,Uint8Array,DataView,setTimeout,clearTimeout,createImageBitmap:async()=>({width:4,height:4,close(){}})});
host.window=host.self=host;
vm.runInContext(source("vendor/three.file.min.js"),host);
const T=host.RiftFileThree,{degToRad:rad}=T.MathUtils;
const makeView=vm.runInNewContext(source("coast/homes-view.js")+"\ncreateCoastHomesView",{GrandeWorld});
const makeSight=vm.runInNewContext(source("coast/view.js")+"\nmakeCoastSight");
const registry=()=>makeView(T,new T.Scene(),{...Coast.homes},{},"light",()=>{});
const p={x:-132.62,z:328.60},ground=Coast.floor(p.x,p.z);
const tilt=(view,angle=35,yaw=15,dt=1/60,snap=true,neutral=35)=>
  view.clearance(p,ground,Math.sin(rad(yaw)),Math.cos(rad(yaw)),rad(angle),0,dt,snap,rad(neutral));

test("南港渔屋背面只轻抬默认视角，手动俯仰不回弹，关图恢复同一角度",()=>{
  const view=registry();
  assert.ok(Coast.walkable(p.x,p.z));
  const a=Coast.homes.room(-136.2,332),local=Coast.homes.local(a,p.x,p.z);
  assert.ok(a.harbor&&local.v< -a.spec.d&&local.v> -a.roofline.d-.05);
  for(const base of [26,35,36]){
    for(let yaw=-180;yaw<180;yaw+=3){
      const value=tilt(view,base,yaw,0,true,base);
      assert.ok(value>=rad(base)&&value<=rad(base+4)+1e-8,yaw);
    }
    for(let yaw=-180;yaw<180;yaw+=5){
      let previous=tilt(view,16,yaw,0,true,base);
      for(let desired=16.5;desired<=56;desired+=.5){
        const value=tilt(view,desired,yaw,1/60,false,base);
        assert.ok(value>previous,"向上拖动时镜头不能反转或停住");
        if(Math.abs(desired-base)>6)assert.equal(value,rad(desired));
        previous=value;
      }
    }
  }
  const street=tilt(view);
  assert.ok(street>rad(35)&&street<=rad(39));
  // The north-east corner and the middle of the same gable cover the
  // whole character in the old camera. Check both ordinary zoom stops.
  for(const q of [{x:-133.32,z:326.78},{x:-136.2,z:326.7}]){
    const y=Coast.floor(q.x,q.z),sn=Math.sin(rad(15)),cs=Math.cos(rad(15));
    assert.ok(Coast.walkable(q.x,q.z));
    for(const base of [26,35]){
      const angle=view.clearance(q,y,sn,cs,rad(base),0,0,true);
      assert.ok(angle<=rad(base+4)+1e-8);
      assert.ok(view.foreground({...q,y},{x:q.x+sn*50,z:q.z+cs*50,y:y+50*Math.tan(angle)}));
    }
  }
  assert.equal(view.clearance(null,0,0,1,.72,0,1/60,false),.72);
  assert.equal(tilt(view),street);
  assert.equal(view.clearance(p,ground,0,1,.23,1,1/60,false),.23);
});

test("离开和重返屋檐的自动增量平滑且与帧率无关，过肩起点不跳角",()=>{
  const measurements=[];
  for(const fps of [30,60,120]){
    const view=registry();
    let prev=tilt(view,35,155);
    assert.equal(prev,rad(35));
    const values=[];
    for(const yaw of [15,155]){
      for(let i=0;i<fps;i++){
        const angle=tilt(view,35,yaw,1/fps,false);
        assert.ok(Math.abs(angle-prev)<=rad(32)/fps);
        assert.ok(yaw===15?angle>=prev:angle<=prev);
        if(i===fps/3-1)values.push(angle);
        prev=angle;
      }
    }
    assert.ok(prev-rad(35)<rad(.04));
    measurements.push(values);
    const low=rad(20);
    view.clearance(p,ground,0,1,low,.001,1/fps,true,rad(35));
    assert.ok(Math.abs(view.passage.pitch-low)<rad(.01));
  }
  for(const row of measurements)row.forEach((v,i)=>assert.ok(Math.abs(v-measurements[0][i])<1e-6));
});

test("屋檐前景沿用角色深度和动态轮廓，转向、地图和近眼状态清除遮挡",()=>{
  const view=registry(),actor=new T.Group(),head=new T.Bone();
  actor.position.set(p.x,ground,p.z);head.name="head";head.position.y=2.1;actor.add(head);
  const camera=new T.PerspectiveCamera(17,16/9,.25,850);
  const slant=tilt(view),yaw=rad(15);
  for(const samples of [0,4]){
    camera.position.set(p.x+60*Math.sin(yaw),ground+60*Math.tan(slant),p.z+60*Math.cos(yaw));
    camera.lookAt(p.x,ground,p.z);camera.updateMatrixWorld();
    const covered=view.foreground(actor.position,camera.position);
    assert.ok(covered);
    const sight=makeSight(T,{getParameter:()=>samples});
    const shader={...T.ShaderLib.standard,uniforms:{}};
    sight.shade(shader,{target:true});
    const {coastRoof:roof,coastPlayer:hero,coastProfile:profile,coastEnemy:enemy}=shader.uniforms;
    const threat={x:p.x+.5,z:p.z,site:{size:.8}};
    sight.update(camera,actor,threat,ground,covered,1/60);
    assert.ok(roof.value>0&&roof.value<1);
    assert.ok(hero.value.w&&enemy.value.w);
    const before=profile.value.clone();
    head.position.x=.3-head.position.x;
    for(let i=0;i<20;i++)sight.update(camera,actor,null,0,covered,1/60);
    assert.ok(roof.value>.999&&!enemy.value.w);
    assert.ok(!before.equals(profile.value));
    sight.update(camera,actor,null,0,false,1/60);
    assert.ok(roof.value>.1&&roof.value<.95);
    sight.update(camera,null,null,0,false,0,true);
    assert.equal(roof.value,0);assert.equal(hero.value.w,0);
    sight.update(camera,actor,null,0,true,0,true);
    assert.equal(roof.value,1);
    camera.position.set(p.x,ground+2,p.z+1);camera.lookAt(p.x,ground,p.z);camera.updateMatrixWorld();
    sight.update(camera,actor,null,0,true,1/60);
    assert.equal(roof.value,0);assert.equal(hero.value.w,0);
  }
});

test("南港灯塔栏杆、玻璃和转灯重合时完整剔除人物前景，只有边缘参加抖动",async()=>{
  host.atob=atob;host.document={createElementNS:()=>new EventTarget()};
  for(const file of ["vendor/gltf.file.js","coast/tide-light.js","coast/harbor-street.js"])vm.runInContext(source(file),host);
  const bytes=Buffer.from(source("coast/assets/harbor-field.glb.js").split('"')[1],"base64");
  const pack=await new host.CoastGLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,"");
  const lamp=Coast.layout.port.landmarks.find(p=>p.model==="tideLight"&&p.x===-148.45);
  const tower=pack.scene.getObjectByName("lib_tideLight");
  tower.position.set(lamp.x,1.76766,lamp.z);
  tower.scale.setScalar(lamp.scale);tower.rotation.y=lamp.yaw;
  host.HarborStreet.dress(T,tower,{...lamp,zone:"port"});
  tower.updateMatrixWorld(true);
  const camera=new T.PerspectiveCamera(17,16/9,.25,850),ray=new T.Raycaster();
  const sight=makeSight(T,{getParameter:()=>4}),actor=new T.Group(),layers=new Set();
  sight.protect(tower);
  // Recorded in #play facing south past the yellow sapling at the first
  // light. Moving back two metres lines up the revolving lantern as well.
  for(const [x,z] of [[-150.75636,328.72887],[-151.39565,326.34304]]){
    assert.ok(Coast.walkable(x,z));
    actor.position.set(x,Coast.floor(x,z),z);
    camera.position.copy(actor.position).add(new T.Vector3(14.644,41.017,54.651));
    camera.lookAt(x-2*Math.sin(rad(15)),actor.position.y,z-2*Math.cos(rad(15)));
    camera.updateMatrixWorld();
    sight.update(camera,actor);
    for(let y=0;y<2.5;y+=.1){
      ray.setFromCamera(actor.position.clone().add(new T.Vector3(0,y,0)).project(camera),camera);
      for(const hit of ray.intersectObject(tower,true))layers.add(hit.object.material);
    }
  }
  for(const part of ["Lime","Iron","Sill","Glass","Copper","Optic"]){
    const m=[...layers].find(v=>v.name==="Headland / "+part);
    assert.ok(m,part);
    assert.equal(m.transparent,part==="Glass");
    assert.equal(m.alphaToCoverage,part!=="Glass");
    const shader={...T.ShaderLib.standard,uniforms:{}};
    m.onBeforeCompile(shader);
    assert.match(shader.fragmentShader,/cover=coastCover\(coastPlayer,true\);/);
    assert.match(shader.fragmentShader,/if\(cover>=\.999\)discard;[\s\S]+?float grain=/);
    assert.ok(shader.uniforms.coastPlayer.value.w);
    sight.update(camera,null);
    assert.equal(shader.uniforms.coastPlayer.value.w,0);
    sight.update(camera,actor);
  }
});
