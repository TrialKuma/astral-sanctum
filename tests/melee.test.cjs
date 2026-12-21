const {test}=require("node:test");
const assert=require("node:assert/strict");
const {createHash}=require("node:crypto");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const vm=require("node:vm");

// Exercise the field GLB and production skeleton mixer, without a browser,
// texture decoder, save file or GPU. Only the texture bindings are skipped.
function rehearsal(){
  const ctx=vm.createContext({console,TextDecoder,TextEncoder,performance,AbortController,URL,
    document:{createElement:()=>({}),head:{append:asset=>asset.onload()}}});
  ctx.window=ctx.self=ctx;
  for(const file of ["vendor/three.file.min","vendor/gltf.file","coast/assets/knibbs-field.glb",
      "coast/platform","coast/spells","coast/chart","coast/tuning",...require("./helpers/engine.cjs").map(id=>"coast/"+id),"coast/assets/tide-relics.glb","coast/relics","coast/presentation","coast/armament",
      "coast/knibbs","coast/fauna","coast/stag","coast/crustacea"]){
    vm.runInContext(readFileSync(join(__dirname,"..",file+".js"),"utf8"),ctx,{filename:file});
  }
  const {T,load,fauna,create,defaults}=vm.runInContext(
    "({T:RiftFileThree,load:loadKnibbs,fauna:TideFauna.create(RiftFileThree),create:Expedition.create,defaults:CoastTuning.defaults})",ctx);
  const rig=load(data=>{
    const bytes=Buffer.from(data,"base64"),n=bytes.readUInt32LE(12);
    const gltf=JSON.parse(bytes.toString("utf8",20,20+n));
    for(const m of gltf.materials)delete m.pbrMetallicRoughness.baseColorTexture;
    const json=JSON.stringify(gltf);
    assert.ok(Buffer.byteLength(json)<=n);
    bytes.fill(32,20,20+n);bytes.write(json,20);
    const array=vm.runInContext("new Uint8Array("+bytes.length+")",ctx);
    array.set(bytes);return array;
  },true);
  function setup(id="blade",z=2.38){
    const game=create({trialProfile:{...defaults(),critChance:0,superChance:0,orbChance:0}});
    const s=game.state,p=s.player;
    game.gm.setFlag("freezeFoes",true);
    assert.ok(game.switchWeapon(id));
    const m=s.mobs.find(m=>m.site.id===(id==="spear"?"deer-0":"dock-salt"));
    for(const other of s.mobs)if(other!==m){other.dead=true;s.cooldowns[other.site.id]=Infinity;}
    m.site={...m.site,home:"port",zone:1,gate:0};
    Object.assign(m,{x:p.x,z:p.z+z,hp:1000,maxHp:1000,phase:0,dir:Math.PI});
    p.dirZ=1;p.dirX=0;
    const mesh=fauna.spawn(m.site);
    function draw(runner){
      runner.update(s);
      runner.actor.updateMatrixWorld(true);
      fauna.update(mesh,m,s.time,0);
      mesh.position.x-=p.x;mesh.position.z-=p.z;
      mesh.updateMatrixWorld(true);mesh.skeleton.update();
    }
    function step(runner){
      game.step(1/120);
      draw(runner);
    }
    function hit(runner){
      const before=m.hp;
      for(let i=0;i<160&&m.hp===before;i++)step(runner);
      assert.ok(m.hp<before);
    }
    return {game,s,p,m,mesh,step,hit,draw};
  }
  return {T,rig,setup};
}
const {T,rig,setup}=rehearsal();
const V=(...a)=>new T.Vector3(...a);
const world=o=>o.getWorldPosition(V());
function contact(runner,mesh,id){
  const gear=runner.actor.getObjectByName("gear_"+id);
  const from=V(0,.17,0).applyMatrix4(gear.matrixWorld);
  const tip=V(...gear.userData.tip);
  tip.applyMatrix4(gear.matrixWorld);
  const ray=new T.Raycaster(from,tip.clone().sub(from).normalize(),0,from.distanceTo(tip));
  return ray.intersectObject(mesh,false).length;
}

test("近战两次扣血帧均穿过蟹的蒙皮，顿帧不漂移，反手不退回待机",async()=>{
  const runner=await rig,{p,m,s,mesh,hit,step,draw}=setup();
  const bone=name=>runner.actor.getObjectByName(name);
  const foot=bone("footR"),hand=bone("handR"),hip=bone("pelvis");
  draw(runner);
  const idle=world(hip);
  for(const side of [1,-1]){
    hit(runner);
    assert.equal(m.reaction.melee,"blade");
    assert.equal(m.reaction.side,side);
    assert.ok(m.reaction.ux*side>.5);
    assert.ok(contact(runner,mesh,"blade")>0);
    assert.ok(world(hip).y<idle.y-.1);
    assert.ok(world(hip).z>idle.z+.22);
    const trail=runner.sockets.swing.trail;
    const palm=world(hand),boot=world(foot),samples=trail.length,now=s.time;
    assert.ok(samples>1);
    const slash=runner.sockets.project(s).effects.find(e=>e.kind==="blade"&&e.swing===p.swing);
    assert.equal(slash.trail,trail);
    assert.equal(p.swing.trail,undefined);
    assert.ok(s.effects.every(e=>!e.trail));
    for(let n=0;n<5;n++)step(runner);
    assert.equal(s.time,now);
    assert.ok(world(hand).distanceTo(palm)<1e-6);
    assert.ok(world(foot).distanceTo(boot)<1e-6);
    assert.equal(runner.sockets.swing.trail.length,samples);
    if(side===1){
      const a=p.swing;
      while(p.swing===a&&s.time<1.1)step(runner);
      assert.equal(p.swing.chain,true);
      assert.ok(world(hand).x>.08);
    }
  }
});

test("长矛前送时支撑手贴杆，出手命中鹿，腿部不累积偏移",async()=>{
  const runner=await rig,{p,m,mesh,hit,draw}=setup("spear",3.9);
  hit(runner);
  assert.equal(m.reaction.melee,"spear");
  assert.ok(contact(runner,mesh,"spear")>0);
  const actor=runner.actor,gear=actor.getObjectByName("gear_spear");
  const aim=V(0,1,0).applyQuaternion(gear.getWorldQuaternion(new T.Quaternion()));
  const ray=new T.Ray(world(gear),aim);
  assert.ok(ray.distanceToPoint(world(actor.getObjectByName("handL")))<.12);
  const root=world(actor.getObjectByName("pelvis"));
  for(let i=0;i<15;i++)draw(runner);
  assert.ok(world(actor.getObjectByName("pelvis")).distanceTo(root)<1e-6);
  assert.ok(runner.sockets.swing.trail.length<40);
});

test("双手握枪覆盖起势、两侧连击和回收，前手沿杆滑动",async()=>{
  const runner=await rig,{p,step,draw}=setup("spear",4.3);
  const gear=runner.actor.getObjectByName("gear_spear"),front=runner.actor.getObjectByName("handL");
  const sides=new Set(),grips=[];
  draw(runner);
  for(let i=0;i<230;i++){
    const axis=V(0,1,0).applyQuaternion(gear.getWorldQuaternion(new T.Quaternion()));
    const offset=world(front).sub(world(gear)),along=axis.dot(offset);
    assert.ok(along>.45&&along<1.1,"两手应分开握杆");
    assert.ok(offset.addScaledVector(axis,-along).length()<.055,"前手脱离枪杆，帧 "+i);
    grips.push(along);
    if(p.swing?.connected)sides.add(p.swing.side);
    step(runner);
  }
  assert.deepEqual([...sides],[1,-1]);
  assert.ok(Math.max(...grips)-Math.min(...grips)>.22);
});

test("法杖两次从相反方向挥过，光弹起点跟随杖头宝石",async()=>{
  const runner=await rig,{p,m,step,game}=setup("wand",6);
  const gear=runner.actor.getObjectByName("gear_wand");
  const gem=()=>V(-.011,.828,0).applyMatrix4(gear.matrixWorld);
  const sides=[];
  let prev,windUp,firstShot;
  for(let i=0;i<237;i++){
    step(runner);
    const a=p.swing;
    if(a?.pending&&Math.abs(gem().x)>.8)windUp=gem().x;
    if(!p.pulse||p.pulse===prev)continue;
    prev=p.pulse;
    const pulse=runner.sockets.project(game.state).effects.find(e=>e.kind==="pulse"&&e.at===prev.at);
    assert.ok(V(...pulse.origin).distanceTo(gem())<1e-5);
    assert.equal(prev.origin,undefined);
    assert.ok(windUp*prev.side<-.8);
    sides.push(prev.side);
    if(sides.length===1){firstShot=prev.at;assert.equal(m.hp,1000);}
    else assert.ok(Math.abs(prev.at-firstShot-game.stats().attackInterval)<=1/120);
  }
  assert.deepEqual(sides,[1,-1]);
  assert.ok(m.hp<1000);
});

test("八种施法分别驱动双臂，护盾撑开、冰枪前指、重陨举过头顶",async()=>{
  const runner=await rig;
  const wrist=name=>runner.actor.worldToLocal(world(runner.actor.getObjectByName(name)));
  const poses=[];
  for(let i=0;i<8;i++){
    const {game,s,m,step}=setup("blade",6);
    game.gm.unlockCards();
    for(const id of ["stopBasic","freeCast"])game.gm.setFlag(id,true);
    if(i>=4)game.equip(i,0);
    assert.ok(game.begin(i));
    Object.assign(s.aim,{x:m.x,z:m.z});
    for(let k=0;k<12;k++)step(runner);
    assert.ok(game.cast(m.x,m.z));
    for(let k=0;k<11;k++)step(runner);
    const r=wrist("handR"),l=wrist("handL");
    for(const [a,b] of poses)assert.ok(a.distanceTo(r)+b.distanceTo(l)>.18);
    if(i===1)assert.ok(r.z>1.1&&l.z<0);
    if(i===3)assert.ok(l.x-r.x>1.6);
    if(i===6)assert.ok(Math.min(l.y,r.y)>2.2);
    poses.push([r,l]);
  }
});

test("翻滚时肩背越过髋部并重新站稳，无敌在原时限结束",async()=>{
  const runner=await rig,{game,s,p,step,draw}=setup("blade",7);
  const height=name=>world(runner.actor.getObjectByName(name)).y;
  game.gm.setFlag("stopBasic",true);
  draw(runner);
  s.manual.z=1;
  assert.ok(game.roll());
  s.manual.z=0;
  assert.equal(p.inv,.34);
  for(let i=1;i<=52;i++){
    step(runner);
    if(i===16)assert.ok(height("head")+.4<height("pelvis")&&height("head")>.15);
    if(i===40)assert.ok(p.roll===0&&p.inv>0);
    if(i===41)assert.equal(p.inv,0);
  }
  assert.ok(height("head")>2.1&&height("pelvis")>1.2);
  assert.equal(game.roll(),false);
});

test("首岛和图鉴共用三件带贴图的封闭模型，拖尾锚点落在真实网格上",async()=>{
  const {actor}=await rig;
  const base=join(__dirname,"..");
  // SHA-256 from the original Tide-v07 exports. A checkout only needs the packed game assets.
  const expected={
    blade:"dd309ef6fcbdbf7e6378d20355f9c12c01f25f5b57957d8d220d3139a1a9a2c8",
    spear:"33139e475c86b8d1a7f74dc2259b6e53e13034ff6807c2db86fbd6ec90ccc3e4",
    wand:"d41bda3251b2e0b9ec3a89ee064a2891f934dd6a0450df10d4b422a855349a77",
  };
  const packed=vm.runInNewContext(readFileSync(join(base,"coast/assets/tide-relics.glb.js"),"utf8")+"\nTideRelicGLB");
  for(const id of ["blade","spear","wand"]){
    const item=actor.getObjectByName("gear_"+id);
    assert.ok(item.isMesh);
    const file=Buffer.from(packed[id],"base64");
    assert.equal(createHash("sha256").update(file).digest("hex"),expected[id],id);
    const meta=JSON.parse(file.toString("utf8",20,20+file.readUInt32LE(12)));
    assert.equal(meta.materials[0].pbrMetallicRoughness.baseColorTexture.index,0);
    const picture=meta.images[meta.textures[0].source];
    assert.ok(meta.bufferViews[picture.bufferView].byteLength>0);
    const {position,uv}=item.geometry.attributes;
    assert.equal(position.count,uv.count);
    let farthest=0;
    for(let i=1;i<position.count;i++)if(position.getY(i)>position.getY(farthest))farthest=i;
    assert.ok(V().fromBufferAttribute(position,farthest).distanceTo(V(...item.userData.tip))<.00001);
    const faces=item.geometry.index.array;
    assert.ok(faces.length/3<=13000);
    const edges=new Map();
    for(let i=0;i<faces.length;i++){
      const a=faces[i],b=faces[i%3===2?i-2:i+1];
      const edge=Math.min(a,b)*position.count+Math.max(a,b);
      edges.set(edge,(edges.get(edge)||0)+1);
    }
    assert.ok([...edges.values()].every(n=>n===2));
  }
});

test("八方向持刀的刀尖都在握点前上方，转身时不横穿身侧或贴脸",async()=>{
  const runner=await rig,{game,p,step}=setup("blade",14);
  game.gm.setFlag("stopBasic",true);
  const {actor}=runner,blade=actor.getObjectByName("gear_blade");
  for(const moving of [false,true])for(let i=0;i<8;i++){
    p.dirX=Math.sin(i*Math.PI/4);p.dirZ=Math.cos(i*Math.PI/4);
    if(moving)game.state.manual={x:p.dirX,z:p.dirZ};
    for(let j=0;j<29;j++)step(runner);
    assert.equal(!!p.moving,moving);
    const tip=actor.worldToLocal(V(...blade.userData.tip).applyMatrix4(blade.matrixWorld));
    const hand=actor.worldToLocal(world(blade));
    assert.ok(tip.y>hand.y+(moving?.8:.86));
    assert.ok(tip.z>hand.z+.6&&Math.abs(tip.x-hand.x)<.35);
  }
});
