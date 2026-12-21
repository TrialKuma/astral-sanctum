"use strict";

const assert=require("node:assert/strict"),test=require("node:test");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const scripts=new Map();
function boot(storage=new Map(),hero="knibbs"){
  const location={search:"?run=receipt-test&hero="+hero};
  location.href="https://example.test/index.html"+location.search;
  const ctx={Date,URL,URLSearchParams,location,document:{write(){}},Image:class{},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)}};
  ctx.window=ctx;vm.createContext(ctx);
  for(const id of ["platform","config/tables-data","config/table-codec","world","region-entry","plorant",
    "north-ebisdo","meridian/plan","meridian/court","grande","spells","guild-kit","guild-frontier",
    "guild-guide","guild","chart","tuning","model","progression","supplies",...require("./helpers/engine.cjs"),"prologue"]){
    if(!scripts.has(id)){
      const file=path.join(root,"coast",id+".js");
      scripts.set(id,new vm.Script(fs.readFileSync(file,"utf8"),{filename:file}));
    }
    scripts.get(id).runInContext(ctx);
  }
  const {Coast,Expedition,MeridianCourt,Prologue}=vm.runInContext("({Coast,Expedition,MeridianCourt,Prologue})",ctx);
  const g=Expedition.create(),s=g.state,q=g.supplies,c=s.court;
  function place(x,z,floor=0){
    Object.assign(s.player,{x,z});
    s.court=MeridianCourt.bind(s.player,ctx.Grande.guildX,floor*MeridianCourt.plan.H);
  }
  const hall=(x,z,k)=>place(c.X+x,c.Z+z,k);
  const room=i=>{
    const r=MeridianCourt.plan.rooms[i];
    hall(r.x,r.z,r.k);
    assert.equal(s.court.room,r);
    q.operate(r);
  };
  return {g,s,q,hall,room,place,Coast,Prologue,ctx};
}

test("the four regions each have two reachable, non-combat, single-use material caches",()=>{
  const {q,s,Coast,place}=boot();
  const field=q.chests.filter(a=>a.level===undefined);
  const original=JSON.stringify(s.bag),cap=s.orbCapacity;
  for(const home of ["port","guild","plorant","north-ebisdo"]){
    const local=field.filter(a=>a.home===home);
    assert.deepEqual(Array.from(local,a=>a.kind).sort(),["folio","forge"]);
    for(const a of local){
      assert.equal(Coast.land(a.x,a.z)?.id,home);
      assert.ok(Coast.walkable(a.x,a.z));
      assert.equal(q.blocks(a.x,a.z),true);
      assert.ok(Coast.sites.every(n=>n.id!==a.id&&Math.hypot(a.x-n.x,a.z-n.z)>5));
      assert.ok([...Coast.worldEvents,...Coast.waypoints,...Coast.forges].every(n=>Math.hypot(a.x-n.x,a.z-n.z)>6));
      let approaches=0;
      for(let i=0;i<16;i++){
        const x=a.x+1.8*Math.sin(i*Math.PI/8),z=a.z+1.8*Math.cos(i*Math.PI/8);
        if(!Coast.walkable(x,z)||q.blocks(x,z))continue;
        place(x,z);
        if(q.nearby()===a)approaches++;
      }
      assert.ok(approaches>=5,a.name);
      place(a.x,a.z+1.8);
      assert.ok(q.open(a.id)?.items,a.name);
      assert.equal(q.nearby(),undefined);
      assert.equal(q.open(a.id),undefined);
    }
  }
  assert.equal(s.materials.alloy,4);assert.equal(s.materials.scroll,4);
  assert.equal(s.materials.fire,4);
  assert.equal(JSON.stringify(s.bag),original);assert.equal(s.orbCapacity,cap);
  assert.equal(Coast.worldEvents.length,12);
});

test("eligibility is rechecked on use, including distance, aim, danger, recovery, line of sight and floor",()=>{
  const {g,q,s,Coast,place,hall}=boot();
  const a=q.chests[0],tryOpen=()=>assert.equal(q.open(a.id),undefined);
  tryOpen();
  place(a.x,a.z+1.8);
  assert.equal(q.nearby(),a);
  s.dangerUntil=3;tryOpen();s.dangerUntil=0;
  for(const [k,v] of Object.entries({aim:{},travel:{},activeEvent:{},running:false,fallenAt:0,recoverUntil:1})){
    const old=s[k];s[k]=v;tryOpen();s[k]=old;
  }
  const clear=Coast.clear;Coast.clear=()=>false;tryOpen();Coast.clear=clear;
  assert.equal(s.materials.alloy,0);
  const seal=q.chests.find(a=>a.kind==="seal");
  hall(7.8,9,0);assert.equal(q.open(seal.id),undefined);
  hall(7.8,9,1);assert.equal(q.open(seal.id),undefined);
  hall(7.8,9,2);
  assert.equal(q.open(seal.id).id,"receipt-lock");
  hall(8,9.1,2);
  assert.equal(q.nearby(),seal,"diagonal approach from the final stair");
  assert.equal(s.worldEvents[seal.id],undefined);
  assert.equal(g.inCombat(),false);
  hall(0,13);assert.equal(q.visible(s,q.clerk),false);
  hall(1,7.2);assert.equal(q.canTalk(),true);
  assert.equal(q.converse().lines[0][0],"herald");
  hall(-3.35,6.9);assert.equal(q.nearby().id,"cache-reception");
  assert.ok(q.open("cache-reception"));
});

test("the court puzzle works in either order without quest gating, survives reload, never consumes a second key",()=>{
  for(const [first,last] of [[1,2],[2,1]]){
    const storage=new Map();
    let w=boot(storage);
    w.room(0);assert.equal(Object.keys(w.s.worldEvents).length,0);
    w.room(first);w.room(first);assert.equal(w.q.unlocked(),false);
    w=boot(storage);w.room(last);assert.equal(w.q.unlocked(),true);
    w.hall(7.8,9,2);
    const box=w.q.nearby();
    assert.equal(box.kind,"seal");
    const opened=w.q.open(box.id);
    assert.equal(opened.id,"receipt-open");
    assert.equal(opened.lines,undefined,"loot does not force dialogue");
    assert.equal(w.q.receipt(),undefined,"the lid is still opening");
    w.s.time+=1.3;
    assert.equal(w.q.receipt().id,"receipt-open");
    assert.equal(w.s.materials.alloy,1);assert.equal(w.s.materials.scroll,1);
    assert.equal(w.q.open(box.id),undefined);
    w=boot(storage);w.hall(7.8,9,2);
    assert.equal(w.s.materials.alloy,1);
    assert.equal(w.q.receipt().id,"receipt-open","unread letter stays with the opened chest");
    assert.equal(w.q.nearby(),undefined);
    assert.equal(w.q.open(box.id),undefined);
    w.hall(1,7.2);
    assert.equal(w.q.converse().id,"receipt-open","an interrupted reading is available at the desk");
    w.s.story["receipt-open"]=true;
    assert.match(w.q.converse().lines[0][1],/星印/);
    assert.match(w.q.converse().lines[1][1],/南湾/);
    for(const a of w.q.chests)w.s.worldEvents[a.id]=true;
    assert.match(w.q.converse().lines[0][1],/八个地方/);
    assert.equal(w.s.materials.alloy,1);
  }
});

test("shared lids, personal materials and speaking roles follow the active hero",()=>{
  const storage=new Map(),{g,q,s,place,hall,ctx,Prologue}=boot(storage);
  hall(1,7.2);
  const lines=new Set();
  for(const hero of ["knibbs","ric","haart"]){
    if(hero!==g.hero)assert.ok(g.requestSwitchHero(hero).ok);
    const scene=q.converse();
    assert.equal(Prologue.readLine(scene,0).name,"值夜员");
    assert.equal(Prologue.readLine(scene,0).atlas,"herald");
    assert.equal(Prologue.readLine(scene,0).expression,"concern");
    assert.equal(Prologue.readLine(scene,1).id,hero);
    lines.add(scene.lines[1][1]);
  }
  assert.equal(lines.size,3);
  const a=q.chests.find(b=>b.kind==="folio");
  place(a.x,a.z+1.9);
  const color=ctx.Rift.skills[s.deck[0]].cost[0];
  assert.equal(q.open(a.id).items[color],1);
  assert.equal(s.materials[color],1);
  assert.ok(g.requestSwitchHero("knibbs").ok);
  assert.equal(s.materials.scroll,0);
  assert.equal(q.open(a.id),undefined);
  const second=boot(storage,"haart");
  assert.equal(second.s.materials.scroll,1);
  assert.equal(second.s.worldEvents[a.id],true);
});
