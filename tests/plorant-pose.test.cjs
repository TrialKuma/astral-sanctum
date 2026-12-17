"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,"..");
const read=rel=>fs.readFileSync(path.join(root,rel),"utf8");
// Run the actual offline GLB loader and Three.js skeletons without a renderer.
// A WebP header is enough here. The pixel and shader checks are in the game.
const c={
  Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
  ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
  createImageBitmap:async data=>{
    assert.equal(data.type,"image/webp");
    assert.equal(Buffer.from(await data.slice(8,12).arrayBuffer()).toString(),"WEBP");
    return {width:1,height:1,close(){}};
  }
};
c.window=c.self=c;
vm.createContext(c);
for(const file of ["vendor/three.file.min","vendor/gltf.file","coast/ric","coast/plorant","coast/plorant-actors"]){
  new vm.Script(read(file+".js"),{filename:file+".js"}).runInContext(c);
}
const T=c.RiftFileThree,r=c.GrandeRegion;
const decode=str=>new Uint8Array(Buffer.from(str,"base64"));
function load(file){new vm.Script(read("coast/assets/"+file+".glb.js"),{filename:file+".glb.js"}).runInContext(c);}
function actorTest(tier){
  test("Dean's "+tier+" armature, fingertips and volumetric page turn use the published game assets",async()=>{
    const light=tier==="light",suffix=light?"-field":"";
    load("haart"+suffix);load("haart-grips"+suffix);
    const runner=await r.loadRunner(decode,light),actor=runner.actor;
    const find=n=>{const obj=actor.getObjectByName(n);assert.ok(obj,n);return obj;};
    const palms=["R","L"].flatMap(d=>[1,2,3,4,5].map(i=>find("H_Finger"+d+i)));
    const tethers=find("心灵通路 · 指间源质"),book=find("哈特蒙斯之本"),wand=find("同调星摆"),leaf=find("哈特蒙斯之本 · 星历页");
    const starThread=find("心灵通路 · 牵星"),gem=find("同调星摆 · 晶坠"),handle=find("orbit");
    assert.ok(gem.geometry.index.count>80);assert.ok(handle.geometry.index.count>9000);
    const hand=[find("H_HandR"),find("H_WristR"),...palms.slice(0,5)];
    const q=new T.Vector3(),inverse=new T.Matrix4();
    let nearest=Infinity,tilt=0;
    const bones=[],surfaces=[];
    actor.traverse(o=>{if(o.isBone)bones.push(o);if(o.isSkinnedMesh)surfaces.push(o);});
    assert.ok(surfaces.length>=5);
    assert.ok(bones.length>=33);
    assert.ok(leaf.geometry.index.count>90);
    const fingertip=new T.Vector3(),line=new T.Vector3(),previous=new T.Vector3(),tip=new T.Vector3();
    let channels=0,leaves=0,maxY=-Infinity;
    actor.position.set(822.72,r.height(142.72,-44),306);
    for(const weapon of ["wand","blade"])for(const spell of [1,3,4,7]){
      const p={x:actor.position.x,z:actor.position.z,dirX:0,dirZ:1,travel:0,roll:0};
      const s={player:p,weapon,time:1};
      runner.update(s);
      const g=p.gesture={at:1,spell,yaw:0,poseTime:0,cue:{}};
      const handoff=1+({1:.4,3:.5,4:.37,7:.36})[spell];
      const delay=weapon==="wand"?.22:.155;
      const period=weapon==="wand"?1.056:.72;
      previous.fromArray(runner.palm());
      for(let i=1;i<=68;i++){
        s.time=1+i/60;
        if(s.time>=handoff&&!p.swing)p.swing={at:handoff,delay,period,side:1,yaw:0,trail:[]};
        runner.update(s);actor.updateMatrixWorld(true);
        if(weapon==="blade"||spell!==3)assert.equal(wand.visible,weapon==="blade");
        else if(i===10||i>=30)assert.equal(wand.visible,i===10,"only borrow the pendulum on ward release");
        assert.equal(book.visible,!wand.visible);
        const delta=tip.fromArray(runner.palm()).distanceTo(previous);
        assert.ok(delta<.58,"wrist must move continuously");
        if(spell===7&&s.time>=handoff&&s.time<handoff+.017)assert.ok(delta<.075);
        previous.copy(tip);
        assert.equal(starThread.visible,wand.visible);
        assert.equal(tethers.visible,book.visible);
        if(starThread.visible){
          inverse.copy(wand.matrixWorld).invert();
          for(const joint of hand){
            q.setFromMatrixPosition(joint.matrixWorld).applyMatrix4(inverse);
            const u=Math.min(.335,Math.max(-.192,q.y));
            nearest=Math.min(nearest,Math.hypot(q.x,q.y-u,q.z));
          }
          tilt=Math.max(tilt,Math.abs(gem.parent.rotation.x));
        }
        if(tethers.visible||starThread.visible){
          const cords=tethers.visible?tethers:starThread;
          const position=cords.geometry.attributes.position;
          const count=cords.geometry.drawRange.count/26;
          assert.ok(count===5||count===10);channels=Math.max(channels,count);
          for(let j=0;j<count;j++){
            line.fromBufferAttribute(position,j*26).applyMatrix4(cords.matrixWorld);
            fingertip.setFromMatrixPosition(palms[j].matrixWorld);
            assert.ok(line.distanceTo(fingertip)<1e-5,"filament follows its own fingertip");
          }
        }
        if(book.visible&&leaf.visible){
          leaves++;
          if(i%5===0)for(let v=0;v<leaf.geometry.attributes.position.count;v++){
            maxY=Math.max(maxY,leaf.geometry.attributes.position.getY(v));
          }
        }
        if(i%8===0){
          for(const joint of bones)assert.ok(joint.matrixWorld.elements.every(Number.isFinite),joint.name);
          for(const mesh of surfaces){
            mesh.skeleton.update();
            assert.ok(mesh.skeleton.boneMatrices.every(Number.isFinite),mesh.name);
          }
        }
      }
      assert.equal(g.cue.origins?.length,spell===1?3:1,"spell "+spell);
      assert.ok(g.cue.origins.flat().every(Number.isFinite));
    }
    assert.ok(nearest>.08,"wand clears open fingers and cuff, nearest "+nearest);assert.ok(tilt>.48);
    assert.equal(channels,10);assert.ok(leaves>50);assert.ok(maxY>2);
  });
}
for(const tier of ["light","full"])actorTest(tier);



test("Four breaks dislodge real shell fragments, keep weighted limbs closed, expose the reversible core, then reset",async()=>{
  load("plorant/actors-light");
  r.templates=await r.readScans("actors","light",decode);
  const site=r.sites.find(s=>s.skin==="golem");
  assert.ok(site);
  const m={x:site.x+r.x,z:site.z+r.z,site,phase:0,broken:0,flash:0,dir:0,anim:0};
  r.combat.reset(m);
  const o=r.spawn(T,site),core=o.getObjectByName("双系魔晶核心"),body=o.getObjectByName("golem_body");
  assert.ok(body.isSkinnedMesh);assert.equal(core.children.length,2);
  const g=body.geometry,p=g.attributes.position,v=g.attributes.color;
  const all=p.array.slice();
  assert.ok(v.normalized);
  const faces=g.index.count;
  let previous=0;
  for(let stage=1;stage<=4;stage++){
    m.crystal.stage=stage;
    m.crystal.burstAt=stage;
    r.updateMob(o,m,stage+.18,0,48);
    o.updateMatrixWorld(true);
    assert.equal(g.index.count,faces);assert.ok(g.drawRange.count>=faces);
    assert.ok(!core.visible&&body.visible);
    assert.ok(body.parent.children.filter(x=>x.isMesh&&!x.isSkinnedMesh&&x.visible).length>=2);
    let changed=0;
    for(let k=0;k<p.count;k++){
      const distance=Math.hypot(p.getX(k)-all[3*k],p.getY(k)-all[3*k+1],p.getZ(k)-all[3*k+2]);
      assert.ok(distance<.16,"plates settle on their own side of the joint");
      if(distance>.002)changed++;
    }
    assert.ok(changed>previous);previous=changed;
  }
  m.crystal.exposed=6.7;
  r.updateMob(o,m,6.3,0,48);o.updateMatrixWorld(true);
  assert.ok(core.visible&&!body.visible);
  assert.ok(core.children[0].geometry.attributes.position.count>120);
  assert.equal(core.children[1].scale.z,-1);
  const box=new T.Box3().setFromObject(core,true),extent=box.getSize(new T.Vector3());
  assert.ok(extent.x>.8&&extent.y>1&&extent.z>.65);
  m.dead=true;m.fall=7;m.crystal.exposed=0;r.updateMob(o,m,7.16,0,48);
  assert.ok(core.visible&&!body.visible,"slain core cannot flash an intact guardian");
  m.dead=false;r.combat.reset(m);r.updateMob(o,m,12,0,48);
  assert.deepEqual(p.array,all);
  assert.ok(!core.visible&&body.visible);
});

test("The six regional meshes clear their spawn footprints and a halted hop returns to ground",async()=>{
  load("plorant/actors-light");
  r.templates=await r.readScans("actors","light",decode);
  const radius=new Map(),vertex=new T.Vector3();
  for(const kind of ["golem","guard","toad","moth","cluster","crate","vessel"]){
    const site={...r.sites.find(q=>q.skin===kind),size:1,elite:false};
    const m={site,x:0,z:0,phase:.15,broken:0,flash:0,dir:0,anim:0,dead:false};
    r.combat.reset(m);
    const o=r.spawn(T,site);
    let extent=0;
    function frame(t,measure=true){
      r.updateMob(o,m,t,0,48);
      if(!measure)return;
      o.updateMatrixWorld(true);
      let floor=Infinity;
      o.traverseVisible(mesh=>{
        if(!mesh.isMesh)return;
        const positions=mesh.geometry.attributes.position;
        for(let i=0;i<positions.count;i++){
          mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld);
          floor=Math.min(floor,vertex.y);
          extent=Math.max(extent,Math.hypot(vertex.x,vertex.z));
        }
      });
      assert.ok(Number.isFinite(floor)&&Number.isFinite(extent),kind);
      return floor;
    }
    const suspended=kind==="moth";
    const atRest=frame(0);
    assert.ok(suspended?atRest>.35:Math.abs(atRest)<.07,kind+" support");
    if(kind==="toad"||suspended){
      // m.anim accumulates distance. Stopping at a positive peak should
      // let the model settle even when no further distance is travelled.
      m.anim=Math.PI/(2*4.59);
      const raised=frame(1/30);
      for(let k=2;k<12;k++)frame(k/30,false);
      const landed=frame(12/30);
      if(!suspended){
        assert.ok(raised>.15);
        assert.ok(Math.abs(landed)<.035);
      }
      m.warn={duration:.83};m.windup=.06;
      frame(.88);
      m.warn=null;m.flash=.094;m.broken=1;
      frame(.99);
    }
    const surface=o.getObjectByProperty("isMesh",true).material;
    m.warn=null;m.broken=0;m.flash=0;frame(1,false);
    const before=surface.emissive.r;
    m.flash=.096;
    const struck=frame(1.01);
    if(site.resource)assert.ok(Math.abs(struck)<.035,kind+" must rock on its base");
    assert.ok(surface.emissive.r>before+.4,kind+" missing impact");
    m.flash=0;frame(1.18,false);
    assert.equal(surface.emissive.r,before);
    radius.set(kind,extent);
    m.dead=true;m.fall=1;frame(1.44,false);
    assert.ok(o.scale.x<=.002);
  }
  const sn=Math.sin(Math.PI/12),cs=Math.cos(Math.PI/12),tilt=Math.tan(Math.PI/5);
  const size=q=>radius.get(q.skin)*(q.isBoss?1:q.size);
  for(const [index,site] of r.sites.entries()){
    if(site.resource){
      const x=site.x+r.x,z=site.z+r.z,ground=r.height(site.x,site.z);
      const o=r.spawn(T,site);
      const m={site,x,z,phase:0,dir:index*2.1,anim:0,broken:0,flash:0,dead:false};
      r.updateMob(o,m,1,ground,48);
      o.updateMatrixWorld(true);
      let support=0,top=-Infinity,reach=radius.get(site.skin);
      o.traverseVisible(mesh=>{
        if(!mesh.isMesh)return;
        const pos=mesh.geometry.attributes.position;
        for(let i=0;i<pos.count;i++){
          mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld);
          const extent=Math.hypot(vertex.x-x,vertex.z-z)/site.size;
          reach=Math.max(reach,extent);
          const depth=(vertex.x-x)*sn+(vertex.z-z)*cs;
          top=Math.max(top,vertex.y-ground-depth*tilt);
          if(pos.getY(i)>.001)continue;
          const dy=vertex.y-r.height(vertex.x-r.x,vertex.z-r.z);
          assert.ok(Math.abs(dy)<.035,site.id+" sits above or below the slope");
          support++;
        }
      });
      radius.set(site.skin,reach);
      assert.ok(support>=3,site.id+" needs a contact plane");
      assert.ok(top<site.labelHeight,site.id+" obscures the label");
    }
  }
  for(const site of r.sites){
    const reach=size(site);
    assert.ok(Number.isFinite(reach)&&reach>0);
    for(let k=0;k<24;k++){
      const angle=k*Math.PI/12;
      const dx=reach*Math.cos(angle),dz=reach*Math.sin(angle);
      assert.ok(!r.blocked(site.x+dx,site.z+dz),site.id+" crosses a wall");
    }
    for(const other of r.sites){
      if(site===other)continue;
      assert.ok(Math.hypot(site.x-other.x,site.z-other.z)>reach+size(other),site.id+" overlaps "+other.id);
    }
  }
});
