"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {readFileSync}=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=name=>readFileSync(path.join(__dirname,"..",name),"utf8");
function fixture(region="plorant"){
  const scripts=[],ctx=vm.createContext({console,URLSearchParams,atob,TextEncoder,TextDecoder,performance,AbortController,
    location:{search:"?region="+region+"&kit=full&run=haartfx"},
    document:{write:tag=>scripts.push(tag.match(/src="\.\/(.*?)"/)[1])},
    localStorage:{getItem(){return null;},setItem(){},removeItem(){}}});
  ctx.window=ctx.self=ctx;
  const run=file=>vm.runInContext(read(file.split("?")[0]),ctx,{filename:file});
  run("vendor/three.file.min.js");
  for(const k of ["platform","config/tables-data","config/table-codec","presentation","region-entry"])run("coast/"+k+".js");
  if(region!=="plorant")return {scripts};
  for(const file of scripts)if(!/actors|view/.test(file))run(file);
  for(const k of ["grande","guild-kit","guild-frontier","guild-guide","guild","spells","insignia","chart","tuning","model","progression",...require("./helpers/engine.cjs"),
    "vfx/fields","vfx/shaders","vfx/reliquary","vfx/arsenal","vfx/elements","vfx/sound"])run("coast/"+k+".js");
  return vm.runInContext("({T:RiftFileThree,Grande,GrandeInsignia,Rift,Coast,CoastTuning,Expedition,ElementVFX,BattleSound,makeCombatPresentation,sampleHaartSockets})",ctx);
}
const {T,Grande,GrandeInsignia,Rift,Coast,CoastTuning,Expedition,ElementVFX,BattleSound,makeCombatPresentation,sampleHaartSockets}=fixture();
T.TextureLoader.prototype.load=(_url,loaded)=>{
  const texture=new T.Texture();
  loaded(texture);
  return texture;
};
function castRoom(){
  const g=Expedition.create({trialProfile:{...CoastTuning.defaults(),zone:"plorant"}}),s=g.state,p=s.player;
  g.gm.unlockCards();
  for(const f of ["freeCast","stopBasic","freezeFoes","stopRegen","invincible"])g.gm.setFlag(f,true);
  for(const m of s.mobs){m.dead=true;s.cooldowns[m.site.id]=Infinity;}
  const enemy=s.mobs.find(m=>!m.site.resource&&!m.site.leader&&!m.site.elite&&!m.site.isBoss);
  Object.assign(enemy,{dead:false,x:p.x+2,z:p.z,hp:1e6,maxHp:1e6});
  const launch=i=>{if(!s.deck.includes(i))assert.ok(g.equip(i,0));assert.ok(g.begin(i));assert.ok(g.cast(p.x+4,p.z));};
  return {g,s,p,enemy,launch};
}
function makeEffects(){
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-8,8,6,-6,.1,90);
  camera.position.set(1,16,13);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const fx=ElementVFX.create(T,scene,Coast.floor,camera);
  const mineral=scene.children.find(n=>n.name==="spell.mineral");
  assert.equal(mineral.geometry.index.count/3,3164);
  const sockets=makeCombatPresentation();
  function sample(s){
    sampleHaartSockets(s,{palm:()=>[s.player.x+.3,1.21,s.player.z]},sockets.begin(s));
  }
  function render(s){
    sample(s);
    const frame=sockets.project(s);
    fx.draw(frame.effects,frame);
    const {calls,clipped,triangles}=fx.stats();
    assert.ok(calls<=6&&triangles<90000);
    assert.equal(clipped,false);
    for(const m of scene.children.filter(m=>m.isMesh&&m.visible)){
      if(m.isInstancedMesh){
        assert.ok(m.instanceMatrix.array.subarray(0,m.count*16).every(Number.isFinite));
        continue;
      }
      const b=m.geometry.attributes.position.data;
      assert.ok(b.array.subarray(0,b.updateRanges[0].count).every(Number.isFinite),m.name);
    }
    return calls;
  }
  function close(){
    fx.draw([],null);assert.equal(fx.stats().calls,0);
    fx.dispose();assert.equal(scene.children.length,0);
  }
  return {fx,scene,mineral,sample,render,close};
}
test("Haart textures and shader stay out of both original campaigns and North Ebisdo",()=>{
  for(const id of ["","north-ebisdo"])assert.ok(!fixture(id).scripts.some(s=>/haart/.test(s)));
  assert.equal(Grande.hero,"haart");
  assert.deepEqual([...Rift.order].map(i=>Rift.skills[i].id),["H01","H02","H03","H04","H05","H06"]);
});

test("Campaign equipment and all four attack channels select their own painted sheets",()=>{
  for(const i of Rift.order){
    const id=Grande.cardId(i),icon=GrandeInsignia.portrait(i);
    assert.ok(icon.includes('data-miniature="'+id+'"'));
    assert.equal(icon,GrandeInsignia.portrait(id));
    const b=readFileSync(path.join(__dirname,"../coast/assets/cards",id+".webp"));
    assert.equal(b.toString("ascii",8,12),"WEBP");
    const metadata=b.toString("ascii",12,16)==="VP8X";
    const size=metadata?[b.readUIntLE(24,3)+1,b.readUIntLE(27,3)+1]:[b.readUInt16LE(26),b.readUInt16LE(28)];
    assert.deepEqual(size,[750,1050],id);
  }
  for(const id of Object.keys(Grande.weapons)){
    assert.ok(GrandeInsignia.weapon(id).includes('data-weapon-art="haart-'+id+'"'));
  }
  for(const id of ["skills","gear",Grande.primary]){
    const b=readFileSync(path.join(__dirname,"../coast/assets/collection","haart-"+id+".webp"));
    assert.ok(b.includes(Buffer.from("ALPH")),id);
  }
});

test("A casting socket follows the hand only until release, including the three separate threads",()=>{
  const sockets=makeCombatPresentation(),volley=Object.freeze({});
  const gather={kind:"wandArc",gather:true},blade={kind:"blade"},bolt={kind:"pulse"};
  const ages=[0,0,0];
  const threads=ages.map((_,index)=>({kind:"element-flight",i:1,index,get t(){return ages[index];},launchDelay:.18,volley}));
  const effects=Object.freeze([gather,blade,bolt,...threads].map(Object.freeze));
  const s=Object.freeze({player:Object.freeze({dirX:1,dirZ:0}),time:0,effects});
  let x=3;
  const runner={palm:(dx,dz,spell)=>[x,1.2,spell??0]};
  for(let i=0;i<3;i++){
    sampleHaartSockets(s,runner,sockets.begin(s));
    ages[i]=.19;
    x++;
    sampleHaartSockets(s,runner,sockets.begin(s));
  }
  const [wind,slash,pulse,...flights]=sockets.project(s).effects;
  assert.deepEqual(Array.from(flights[0].origins,p=>p[0]),[4,5,6]);
  assert.ok(flights.every(e=>e.origin[2]===1));
  assert.equal(pulse.origin[2],0);
  assert.ok(flights.every(e=>e.origins===flights[0].origins&&e.origin===e.origins[e.index]));
  assert.equal(slash.origin[0],3);
  assert.equal(pulse.origin[0],3);
  assert.equal(wind.origin[0],6);
  assert.ok(effects.every(e=>!e.origin&&!e.origins));
});

test("H01–H06 share finite streams across their actual cast timelines with zero mineral rocks and dispose cleanly",async()=>{
  const {g,s,launch}=castRoom(),{fx,render,mineral,close}=makeEffects();
  await fx.ready;
  for(const i of Rift.order)launch(i);
  const events=new Set(),sounds=new Set();
  let crystals=0;
  for(let n=0;n<200;n++){
    if(n%3===0){
      render(s);
      crystals=Math.max(crystals,mineral.count);
    }
    for(const e of s.effects){
      events.add(e);
      const sound=BattleSound.cue(e);
      if(sound)sounds.add(sound[0]);
    }
    g.step(1/60);
  }
  assert.equal(crystals,0,"all legacy falling/wall mineral rocks removed");
  const cues=kind=>[...events].filter(e=>e.kind===kind);
  assert.equal(cues("element-flight").length,3);
  assert.equal(cues("vortex").length,1);
  assert.equal(cues("ward").length,1);
  assert.equal(cues("fan").length,1);
  const strikes=cues("blast").filter(e=>e.sk?.id==="H06"),drops=cues("meteor").filter(e=>e.sk?.id==="H06");
  assert.equal(strikes.length,6);assert.equal(drops.length,6);
  for(const e of drops){
    const hit=strikes.find(h=>h.index===e.index);
    assert.equal(hit.x,e.x);assert.equal(hit.z,e.z);
    assert.ok(Math.abs(hit.at-e.at-e.life)<1/60+.0001);
  }
  for(const name of sounds)assert.ok(BattleSound.synth(name).every(Number.isFinite),name);
  close();
});

test("A released shot survives a hero handoff and a parked trial, with independent sockets per scene and rewind",()=>{
  const main=makeCombatPresentation(),other=makeCombatPresentation();
  let x=1,age=.1;
  const runner={palm:()=>[x,1,2]};
  const pulse=Object.freeze({kind:"pulse",hero:"haart",get t(){return age;},get X(){return x+8;}});
  const linked=Object.freeze({kind:"pulse",hero:"haart",origin:Object.freeze([-3,2,1])});
  const number=Object.freeze({kind:"number",t:0});
  const campaign={player:{dirX:1,dirZ:0,swing:Object.freeze({pulse})},time:2,mobs:[],shots:[],drops:[],
    effects:Object.freeze([pulse,linked,number])};
  const trial={...campaign,time:0,player:{...campaign.player}};
  const draw=(s,view)=>{
    sampleHaartSockets(s,runner,view.begin(s));
    return view.project(s);
  };
  const first=draw(campaign,main),shot=first.effects[0];
  assert.equal(shot.origin[0],1);
  assert.equal(main.swing.pulse,shot);
  assert.equal(first.effects[1].origin,linked.origin);
  assert.equal(first.effects[2],number);
  assert.equal(first.mobs,campaign.mobs);
  assert.equal(first.shots,campaign.shots);
  assert.equal(first.drops,campaign.drops);
  x=4;
  assert.equal(draw(campaign,other).effects[0].origin[0],4);
  assert.equal(draw(trial,main).effects[0].origin[0],4);
  x=7;age=.2;
  campaign.time+=.1;campaign.player.swing=null;
  const resumed=main.begin(campaign).project(campaign);
  assert.equal(resumed,first);
  assert.equal(resumed.effects[0],shot);
  assert.equal(shot.origin[0],1);
  assert.equal(shot.X,15);
  assert.equal(shot.t,.2);
  campaign.time=0;
  const replay=draw(campaign,main).effects[0];
  assert.notEqual(replay,shot);
  assert.equal(replay.origin[0],7);
  assert.equal(pulse.origin,undefined);
});

test("The thread light starts at the sampled hand and keeps following the released shot as its caster moves",async()=>{
  const {fx,scene,render,close}=makeEffects();
  await fx.ready;
  let t=0,x=1;
  const pulse=Object.freeze({hero:"haart",kind:"pulse",x,z:0,X:9,Z:0,y:1,life:.42,duration:.3,get t(){return t;}});
  const player=Object.freeze({get x(){return x;},z:0,dirX:1,dirZ:0,swing:Object.freeze({pulse})});
  const s=Object.freeze({get time(){return t;},player,effects:Object.freeze([pulse])});
  const light=scene.getObjectByName("Element bounce");
  assert.ok(render(s)>0);
  assert.ok(Math.abs(light.position.x-1.3)<1e-6);
  x=-4;t=.15;
  assert.ok(render(s)>0);
  assert.ok(Math.abs(light.position.x-(1.3+9)/2)<1e-6);
  assert.equal(light.intensity,2.2);
  t=.43;
  assert.equal(render(s),0);
  assert.equal(light.intensity,0);
  close();
});

test("Tome uses the live thread cue, the pendulum is only a skill prop",async()=>{
  const {fx,render,close}=makeEffects();
  await fx.ready;
  {
    const kind="pulse",sound="thread";
    const {g,s,p,enemy}=castRoom();
    assert.equal(s.weapon,"wand");assert.equal(g.switchWeapon("blade"),false);
    g.gm.setFlag("stopBasic",false);
    let cue;
    for(let n=0;n<65&&!cue;n++){
      g.step(1/60);
      cue=s.effects.find(e=>e.kind===kind);
    }
    assert.ok(cue,kind);
    assert.equal(BattleSound.cue(cue)[0],sound);
    g.step(1/60);assert.ok(render(s)>0);
    assert.equal(cue.origin,undefined);
    assert.ok(BattleSound.synth(sound).every(Number.isFinite));
    for(let n=0;n<21;n++)g.step(1/60);
    assert.ok(enemy.hp<1e6);
  }
  close();
});

test("A follow-up basic may start on H04's first impact without retargeting any of its six drops",()=>{
  for(const step of [1/120,1/60]){
    const {g,s,p,enemy,launch}=castRoom();
    const w=s.weapon;assert.equal(w,"wand");
    enemy.waitForSkill=false;
    launch(7);
    g.gm.setFlag("stopBasic",false);
    const pending=s.effects.filter(e=>e.kind==="meteor");
    assert.equal(pending.length,6);
    const center=[pending[0].X,pending[0].Z],start=pending[0].at;
    const impacts=new Set();
    let swing;
    for(let n=0;n<1.75/step;n++){
      g.step(step);
      if(p.swing&&!swing)swing=p.swing;
      for(const e of s.effects)if(e.kind==="blast")impacts.add(e);
      if(n===Math.floor(.58/step)){
        p.x-=.81;p.z+=.44;
        enemy.x=p.x-1.7;enemy.z=p.z;
      }
    }
    const shots=[...impacts];
    assert.equal(shots.length,6);
    assert.ok(swing,w);
    assert.ok(Math.abs(swing.at-start-pending[0].sk.recovery)<1/60,w);
    assert.ok(Math.abs(shots[0].at-swing.at)<=1/60,w);
    for(const e of shots){
      const aim=pending[e.index];
      assert.deepEqual([e.centerX,e.centerZ],center);
      assert.deepEqual([e.x,e.z],[aim.x,aim.z]);
      assert.ok(Math.abs(e.at-start-aim.life)<1/60);
    }
    assert.deepEqual([shots[5].x,shots[5].z],center);
  }
});

test("Modifying skill delay, hits, interval and duration extends VFX lifetimes without early cutoff",async()=>{
  const {fx,sample,render,close}=makeEffects();
  await fx.ready;
  const saved=Rift.tuning.read();
  try{
    const edited=JSON.parse(JSON.stringify(saved));
    Object.assign(edited.H01,{delay:.45,hits:4,interval:.2});
    Object.assign(edited.H02,{delay:1.2});
    Object.assign(edited.H03,{delay:.35,hits:8,interval:.4,duration:2});
    Object.assign(edited.H06,{delay:.6,hits:4,interval:.85});
    assert.ok(Rift.tuning.configure(edited));
    const {g,s,launch}=castRoom();
    for(const i of Rift.order)launch(i);
    const ward=s.effects.find(e=>e.kind==="ward");
    assert.ok(Math.abs(ward.life-(1.2+.74))<1e-6);
    const drops=s.effects.filter(e=>e.kind==="meteor"&&e.sk?.id==="H06");
    assert.equal(drops.length,4);
    assert.ok(Math.abs(drops[3].life-(3*.85+.6))<1e-6);
    const seen=new Set();
    for(let n=0;n<260;n++){
      for(const e of s.effects)seen.add(e);
      if(n%4===0)render(s);else sample(s);
      g.step(1/60);
    }
    const vortex=[...seen].find(e=>e.kind==="vortex");
    assert.ok(vortex&&vortex.life>=7*.4+.2,"vortex covers extended hit span");
    const blasts=[...seen].filter(e=>e.kind==="blast"&&e.sk?.id==="H06");
    assert.equal(blasts.length,4);
    assert.ok(blasts[0].life>=.85,"astrolabe bridge covers extended interval");
    assert.equal([...seen].filter(e=>e.kind==="element-flight").length,4);
  }finally{
    Rift.tuning.configure(saved);
    close();
  }
});

test("Mind Link arcs render cleanly between linked targets in field(s) with zero extra texture cost",async()=>{
  const {fx,render,close}=makeEffects();
  await fx.ready;
  const {g,s,p}=castRoom();
  const peers=s.mobs.filter(m=>!m.site.resource&&!m.site.isBoss).slice(0,4);
  peers.forEach((m,idx)=>{
    Object.assign(m,{dead:false,x:p.x+Math.cos(idx)*2.4,z:p.z+Math.sin(idx)*2.4,hp:500,maxHp:500,mindLinkUntil:s.time+6});
  });
  const calls=render(s);
  assert.ok(calls>=2&&calls<=6);
  g.step(.25);
  assert.ok(render(s)>=2);
  close();
});
