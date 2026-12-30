const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const vm=require("node:vm");

// Load the shipped rig and its actual offline packets. Stub only image
// decoding in this renderer-free test, so it does not need a browser.
async function loadHero(ric,field){
  const ctx=vm.createContext({console,TextDecoder,TextEncoder,performance,AbortController,URL,
    Blob,Request,Headers,fetch,AbortSignal,ArrayBuffer,Uint8Array,DataView,setTimeout,clearTimeout,
    createImageBitmap:async()=>({width:4,height:4,close(){}}),
    document:{createElement:()=>({}),head:{append(tag){include(tag.src);tag.onload();}}}});
  ctx.window=ctx.self=ctx;
  function include(name){
    const src=readFileSync(join(__dirname,"..",name),"utf8");
    vm.runInContext(src,ctx,{filename:name});
  }
  for(const name of ["vendor/three.file.min","vendor/gltf.file","coast/platform","coast/presentation","coast/armament","coast/knibbs","coast/ric"]){
    include(name+".js");
  }
  const {T,load}=vm.runInContext("({T:RiftFileThree,load:"+(ric?"loadRic":"loadKnibbs")+"})",ctx);
  const rig=await load(encoded=>new Uint8Array(Buffer.from(encoded,"base64")),field);
  return {...rig,T};
}

for(const ric of [false,true])for(const field of [true,false]){
  test((ric?"雷克":"尼布斯")+(field?"轻量":"精细")+"档握姿与道具同步，释放、翻滚时保持单手和袖口连接",async()=>{
    const {T,actor,update,sockets}=await loadHero(ric,field);
    const node=name=>actor.getObjectByName(name);
    const p={x:0,z:0,dirX:0,dirZ:1,travel:0,moving:false,roll:0,shotCd:0};
    const s={player:p,weapon:"blade",time:1};
    const hand=node("handR"),glove=node("Sidearm_Glove"),cuff=node(glove?"Sidearm_Cuff":"Turned_cuff");
    if(glove){
      assert.equal(glove.parent,hand);
      assert.equal(cuff.parent,node("forearmR"));
      assert.ok(!node("Clasp_wand")&&!node("Clasp_blade"));
      assert.equal(node("Sidearm_TideStar").parent,node("gear_wand"));
    }
    const options=ric?["blade","spear","wand"]:["wand","blade"];
    const jacket=node("Violet_jacquard");
    const open=[];
    if(!ric&&!glove)actor.traverse(o=>{
      if(o.material?.name==="Material_0.002"&&o.geometry.boundingBox.max.x<0)open.push(o);
    });
    if(!ric&&!glove)assert.equal(open.length,2);
    if(ric){
      assert.ok(node("Tailored_yoke")&&node("Filigree"));
      assert.ok(jacket.userData.sleeveIndices>0&&jacket.userData.sleeveIndices<jacket.geometry.index.count);
    }
    function step(slot){
      s.time+=1/60;
      if(p.moving)p.travel+=.1;
      update(s);actor.updateMatrixWorld(true);
      if(glove){
        assert.ok(glove.visible&&cuff.visible);
        const centre=o=>o.getWorldPosition(new T.Vector3());
        assert.ok(centre(cuff).distanceTo(centre(hand))<1e-5);
        assert.equal(node("Scabbard_Grip").visible,slot!=="blade");
        assert.equal(node("Scabbard_Body").visible,true);
        if(slot==="wand"){
          const gun=node("Sidearm_TideStar");
          assert.ok(centre(gun).distanceTo(centre(glove))<1e-5);
          assert.ok(gun.matrixWorld.elements.every((v,i)=>Math.abs(v-glove.matrixWorld.elements[i])<1e-5));
        }else if(slot==="blade"){
          const blade=node("gear_blade");
          assert.ok(centre(glove).distanceTo(centre(blade))<.03);
          const axis=new T.Vector3(0,Math.cos(1.20),-Math.sin(1.20)).transformDirection(glove.matrixWorld);
          assert.ok(axis.dot(new T.Vector3(0,1,0).transformDirection(blade.matrixWorld))>.999);
        }
      }else assert.equal(cuff.visible,!!slot);
      if(ric)assert.equal(jacket.geometry.drawRange.count,slot?jacket.userData.sleeveIndices:jacket.geometry.index.count);
      else for(const part of open)assert.equal(part.visible,!slot);
      for(const key of options){
        const prop=node("gear_"+key),fist=node("Clasp_"+key);
        assert.equal(prop.visible&&prop.parent.visible,key===slot);
        if(glove)continue;
        assert.equal(fist.visible&&fist.parent.visible,key===slot);
        if(key!==slot)continue;
        // The proximal joint stays on the sleeve, the distal joint is
        // rigid in object space even on a fully extended swing.
        const [palm,wrist]=fist.skeleton.bones;
        const pt=wrist.localToWorld(new T.Vector3(...fist.userData.wrist));
        assert.ok(pt.distanceTo(hand.getWorldPosition(new T.Vector3()))<1e-5);
        assert.ok(palm.getWorldPosition(pt).distanceTo(prop.getWorldPosition(new T.Vector3()))<1e-5);
        assert.ok(fist.matrixWorld.elements.every(Number.isFinite));
      }
    }
    for(const key of ric?["blade","spear"]:["wand","blade"]){
      s.weapon=key;step(key);p.moving=true;
      for(let i=0;i<25;i++)step(key);
      p.moving=false;
      const a=p.swing={at:s.time,delay:.2,period:1,side:1,weapon:key,yaw:.15,distance:3,pending:true,height:1.24};
      for(let i=0;i<12;i++)step(key);
      a.pending=false;a.connected=true;a.impactAt=s.time;
      step(ric&&key==="spear"?null:key);
      p.swing=null;step(key);
      p.gesture={at:s.time,name:"Hit",yaw:0};step(key);
      p.gesture={at:s.time,name:"Cast",spell:ric?4:0,held:.1,yaw:0,cue:{}};step(ric?null:"wand");
      p.gesture=null;step(key);
    }
    if(ric){
      const cue={sk:{hits:4,interval:.135}};
      p.gesture={at:s.time,name:"Cast",spell:5,held:.1,yaw:0,cue};
      for(let i=0;i<32;i++)step("wand");
      assert.equal(sockets.gesture.cue.origins.length,4);
      p.gesture=null;step(s.weapon);
    }
    p.evade={at:s.time,ux:0,uz:1,rollTime:.26};p.roll=.26;step(null);
    p.evade=null;p.roll=0;step(s.weapon);
  });
}

for(const field of [true,false])test("尼布斯"+(field?"轻量":"精细")+"档持枪跑动、急停和举枪时，腕轴与枪口随前臂运动",async()=>{
  const {T,actor,update,sockets}=await loadHero(false,field);
  const node=k=>actor.getObjectByName(k),point=k=>node(k).getWorldPosition(new T.Vector3());
  const glove=node("Sidearm_Glove")||node("Clasp_wand"),gun=node("gear_wand");
  const p={x:0,z:0,dirX:0,dirZ:1,travel:0,roll:0,shotCd:0};
  const s={player:p,weapon:"wand",time:0};
  const boots=[],v=new T.Vector3();
  if(node("Sidearm_Glove"))actor.traverse(o=>{if(o.name.startsWith("Tailor_boot"))boots.push(o);});
  const pitch=[],reach=[];
  let last;
  for(let f=0;f<=190;f++){
    s.time=f/60;
    p.moving=f>=5&&f<77||f>=95&&f<139;
    if(p.moving){p.travel+=.1;p.z+=.1;}
    if(f===114)p.swing={at:s.time,delay:.22,period:1.056,pending:true,side:1,
      weapon:s.weapon,yaw:0,distance:1.6,height:1.05};
    if(f===128)Object.freeze(Object.assign(p.swing,{impactAt:s.time,pending:false,connected:true,pulse:Object.freeze({})}));
    update(s);actor.updateMatrixWorld(true);
    if(boots.length&&f>=5&&f<13){
      // A correctly placed ankle can still roll its toe through the floor.
      for(const boot of boots){
        let bottom=Infinity;
        for(let i=0;i<boot.geometry.attributes.position.count;i+=4){
          bottom=Math.min(bottom,boot.getVertexPosition(i,v).applyMatrix4(boot.matrixWorld).y);
        }
        assert.ok(bottom>-.016,boot.name+" 起步陷地，帧 "+f+" 高度 "+bottom);
      }
    }
    const arm=point("handR").sub(point("forearmR")).normalize();
    // The open hand is hidden. Check the actual closed glove and the bore
    // independently so a wrist pinned to a stationary barrel cannot pass.
    const palm=new T.Vector3(...(glove.userData.axis||[0,.95801586,.28671521])).transformDirection(glove.matrixWorld);
    const bore=new T.Vector3(0,1,0).transformDirection(gun.matrixWorld);
    assert.ok(arm.angleTo(palm)<.33,"腕关节反折，帧 "+f);
    if(last)assert.ok(last.angleTo(bore)<.27,"枪口跳变，帧 "+f);
    last=bore;
    if(f>=16&&f<77){
      pitch.push(Math.asin(bore.y));reach.push(point("handR").z);
      assert.ok(bore.z>.68,"枪口偏离前方，帧 "+f);
    }
    if(f===128){
      const tip=new T.Vector3(...gun.userData.tip).applyMatrix4(gun.matrixWorld);
      assert.ok(tip.distanceTo(new T.Vector3(...sockets.swing.pulse.origin))<1e-5);
      assert.equal(p.swing.pulse.origin,undefined);
    }
  }
  assert.ok(Math.max(...pitch)-Math.min(...pitch)>.4,"枪口未随步幅抬落");
  assert.ok(Math.max(...reach)-Math.min(...reach)>.27,"持枪手臂僵在原地");
});

test("瞄准的手部挂点只进入场景投影，冻结战斗输入后仍能更新",async()=>{
  const {actor,update,sockets}=await loadHero(false,true);
  const player=Object.freeze({x:0,z:0,dirX:0,dirZ:1,travel:0,roll:0,shotCd:0});
  const aim=Object.freeze({i:5,x:0,z:6,poseTime:.2,since:0});
  const s=Object.freeze({time:.2,weapon:"wand",aim,player,effects:Object.freeze([])});
  const frame=update(s).project(s),hand=frame.aim.hand;
  assert.ok(hand.every(Number.isFinite));
  assert.notEqual(frame.aim,aim);
  assert.equal(aim.hand,undefined);
  actor.position.x+=2;
  update(s);
  assert.ok(Math.abs(sockets.project(s).aim.hand[0]-hand[0]-2)<1e-5);
});

for(const ric of [false,true])test((ric?"雷克":"尼布斯")+"施法接普攻连续，定格重绘不会多采样手部轨迹",async()=>{
  const {actor,T,update,sockets}=await loadHero(ric,true);
  const hand=actor.getObjectByName("handR"),head=actor.getObjectByName("head");
  const p={x:0,z:0,dirX:0,dirZ:1,travel:0,moving:false,roll:0,shotCd:0};
  const s={player:p,weapon:ric?"blade":"wand",time:0};
  const sample=()=>{update(s);return hand.getWorldPosition(new T.Vector3());};
  for(const spell of ric?[4,3,1,5,6,7]:[0,2,3,4,5,6,7]){
    p.gesture=p.swing=null;s.time+=1;
    const start=sample(),cue={duration:.32,sk:{hits:4,interval:.135,delay:.12}};
    const g=p.gesture={at:s.time,name:"Cast",spell,yaw:0,held:0,poseTime:0,span:8,cue};
    const launch=sample();
    assert.ok(launch.distanceTo(start)<.04,"点按首帧不跳手 "+spell);
    const frames=ric&&spell===5?29:17;
    let reach=0,end;
    for(let k=1;k<=frames;k++){
      s.time=g.at+k/60;
      end=sample();reach=Math.max(reach,end.distanceTo(start));
      const n=sockets.gesture.trace?.length;
      assert.ok(sample().distanceTo(end)<1e-5);
      assert.equal(sockets.gesture.trace?.length,n);
      assert.ok(Number.isFinite(head.getWorldPosition(new T.Vector3()).y));
    }
    assert.ok(reach>.26,"清楚改变轮廓 "+spell);
    if(ric&&spell===5){
      const release=sockets.gesture.cue;
      assert.equal(release.origins.length,4);
      assert.ok(release.drawLead>0&&release.drawLead<cue.sk.delay);
    }else assert.ok(sockets.gesture.trace?.length>=2);
    p.swing={at:s.time,delay:ric?.15:.22,period:.8,side:1,weapon:s.weapon,yaw:0,distance:2,pending:true,height:1.25};
    s.time+=1/60;
    assert.ok(sample().distanceTo(end)<.06,"普攻接管首帧不回弹 "+spell);
  }
});

for(const ric of [false,true])test((ric?"雷克四次连射":"尼布斯普攻")+"每发出手时肘部伸直，移动和低帧率也保持",async()=>{
  const {actor,T,update,sockets}=await loadHero(ric,true);
  const point=bone=>actor.getObjectByName(bone).getWorldPosition(new T.Vector3());
  const elbow=()=>{
    const pivot=point("forearmR");
    return 180/Math.PI*point("upper_armR").sub(pivot).angleTo(point("handR").sub(pivot));
  };
  const cases=ric?[[0,.12,.135],[.27,.12,.135],[0,.03,.05]]:[[0,.12,.135]];
  for(const fps of [30,60])for(const moving of [false,true])for(const [held,delay,interval] of cases){
    const p={x:0,z:0,dirX:0,dirZ:1,moving,travel:0,roll:0,shotCd:0};
    const s={player:p,weapon:ric?"blade":"wand",time:0};
    const tick=()=>{
      s.time+=1/fps;
      if(moving){p.travel+=6/fps;p.x+=6/fps;}
      update(s);
    };
    for(let k=0;k<8;k++)tick();
    const cue={sk:{hits:4,interval,delay}},at=s.time;
    if(ric)p.gesture={name:"Cast",at,spell:5,held,poseTime:held,span:8,yaw:0,cue};
    else p.swing={weapon:"wand",at,delay:.22,period:1.056,pending:true,side:1,yaw:0,distance:6.5,height:1.24};
    let count=0;
    for(let k=0;k<=fps*.52;k++){
      const a=p.swing;
      if(a?.pending&&s.time+1/fps-at>=a.delay){
        a.impactAt=s.time+1/fps;a.pending=false;a.connected=true;a.pulse={};
      }
      tick();
      const shots=ric?sockets.gesture.cue.origins?.length||0:sockets.swing.pulse?.origin?1:0;
      if(shots>count){
        assert.equal(shots,count+1);
        const angle=elbow();
        assert.ok(angle>175&&angle<180,"第 "+shots+" 发肘角 "+angle);
        const wrist=point("handR");
        update(s);
        assert.ok(wrist.distanceTo(point("handR"))<1e-5);
        count=shots;
      }
    }
    assert.equal(count,ric?4:1);
  }
});

for(const ric of [false,true])test((ric?"雷克":"尼布斯")+"逐招核对临时道具、发射挂点及收招后的装备",async()=>{
  const {T,actor,update,sockets}=await loadHero(ric,true);
  const node=id=>actor.getObjectByName(id);
  const point=id=>node(id).getWorldPosition(new T.Vector3());
  const visible=id=>node("gear_"+id).visible&&node("gear_"+id).parent.visible;
  // spell, damage delay, visual release, pose prop, repeats, interval
  const cases=ric?[
    [4,.1,.1,null],[3,.12,.12,"blade"],[1,.10,.1,"spear",3,.06],
    [5,.12,.078,"wand",4,.135],[6,.2,.2,null],[7,.35,.35,null]
  ]:[
    [0,.32,.10,"wand"],[2,.11,.11,"wand"],[3,.12,.12,null],[5,.13,.09,"wand",5,.095],
    [4,.10,.1,null],[6,.15,.15,"wand"],[7,.22,.12,"wand",2,.38]
  ];
  let at=0;
  for(const [spell,delay,release,prop,hits=1,interval] of cases){
    // Cast while the other weapon is equipped, including the first sword wave
    // before the sword has actually been earned.
    const weapon=ric?prop==="spear"?"blade":"spear":prop==="blade"?"wand":"blade";
    const p={x:0,z:0,dirX:0,dirZ:1,travel:0,moving:false,roll:0,shotCd:0};
    const s={player:p,weapon,time:at+=2};
    const sk=Object.freeze({delay,hits,interval});
    update(s);
    p.gesture=Object.freeze({name:"Cast",at,spell,held:0,poseTime:0,span:8,yaw:0,cue:Object.freeze({sk})});
    if(ric&&spell===3)p.barrierTime=6;
    Object.freeze(p);
    const shots=spell===7?1:hits;
    let count=0,azimuth=-Infinity;
    for(let frame=0;frame<96;frame++){
      const age=frame/120;
      s.time=at+age;update(s);
      const cue=sockets.gesture.cue;
      assert.equal(s.weapon,weapon);
      assert.ok(Math.abs(cue.releaseAt-release)<1e-6);
      if(ric&&spell===7&&frame===44)assert.ok(node("Violet_jacquard").morphTargetInfluences[0]>.9);
      if((cue.origins?.length||0)===count)continue;
      // R04 pays the draw time on its first shot only.
      const expected=(ric&&spell===5&&count?0:release)+count*(interval||0);
      assert.ok(age>=expected-1e-6&&age<expected+1/120+1e-6,"出手时点 "+spell+" / "+count);
      assert.equal(cue.origins.length,++count);
      assert.ok(cue.origins.at(-1).every(Number.isFinite));
      if(count===1){
        for(const id of ric?["blade","wand","spear"]:["blade","wand"])assert.equal(visible(id),prop===id);
        if(ric&&spell===3)assert.ok(sockets.barrierBlade.tip.every(Number.isFinite));
      }
      if(!ric&&spell===5){
        const [x,,z]=cue.axes.at(-1),angle=Math.atan2(x,z);
        assert.ok(angle>azimuth,"五发依次扫过扇面");
        if(count===1)assert.ok(angle<-.7);
        if(count===5)assert.ok(angle>.7);
        azimuth=angle;
      }
      if(!ric&&(spell===6||spell===7))assert.ok(point("handL").distanceTo(point("handR"))<.21);
      if(!ric&&spell===7)assert.ok(cue.axes[0][2]>.75,"源证弹由左轮向水平前方轰射而非朝天信号弹");
      if(ric&&spell===1)assert.equal(node("gear_spear").children.filter(c=>c.visible).length,3-count);
    }
    assert.equal(count,shots);
    s.time=at+1.4;update(s);
    assert.ok(visible(weapon));assert.equal(sockets.barrierBlade,null);
    if(ric)assert.equal(node("Violet_jacquard").morphTargetInfluences[0],0);
  }
});
