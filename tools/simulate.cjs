"use strict";

// Node only. Execute the same classic scripts in page order. No fake WebGL
// or browser storage. Reuse the definitions, never a previous fight's state.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const page=fs.readFileSync(path.join(root,"index.html"),"utf8");
const order=Array.from(page.matchAll(/<script src="\.\/coast\/([\w\/-]+)\.js/g),m=>m[1]);
const engine=order.filter(name=>/^(?:core\/|combat$|hunt$)/.test(name));
const layers=new Set([
  "platform","config/tables-data","config/table-codec","world","region-entry",
  "plorant","north-ebisdo","lusgate/lift","lusgate/survey","lusgate/homes","lusgate/tour","lusgate/terrain","lusgate/bridle","lusgate/walk","lusgate/life","lusgate/region","meridian/plan","meridian/court","grande","spells",
  "guild-kit","guild-frontier","guild-guide","guild","chart","tuning",
  "progression","supplies","prologue",...engine
]);

function loadGame(){
  // A simulated chapter handoff provides a location, just like a browser.
  // Let the real campaign parser read its travel and playtest parameters.
  const ctx=vm.createContext({URL,URLSearchParams});
  for(const name of order){
    if(!layers.has(name))continue;
    const filename=path.join(root,"coast",name+".js");
    vm.runInContext(fs.readFileSync(filename,"utf8"),ctx,{filename});
  }
  return vm.runInContext("({CoastPlatform,Expedition,GrandeWorld,CoastRuntime,Prologue})",ctx);
}

function sequence(seed){
  let n=seed>>>0;
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}

// Runs the unmodified simulation. The default policy stands its ground and
// auto-attacks. Callers can drive movement and skills through the same API.
function createRunner(){
  const {CoastPlatform,CoastRuntime,Expedition}=loadGame();
  const profiles=new Map();
  return function run({hero="knibbs",site="dock-salt",seed=1,seconds=30,profile,drive}={}){
    if(!["knibbs","ric","haart"].includes(hero))throw Error("Unknown hero: "+hero);
    if(!Number.isFinite(seconds)||seconds<=0||!Number.isSafeInteger(seed))throw Error("Invalid duration or seed");
    let frame=0;
    const platform=CoastPlatform.create({now:()=>1767268800000+Math.round(frame*1000/60),random:sequence(seed)});
    if(!profiles.has(hero))profiles.set(hero,CoastRuntime.open(platform,hero).tuning.defaults());
    const game=Expedition.create({platform,hero,trialProfile:profile||profiles.get(hero)});
    const state=game.state,mob=state.mobs.find(m=>m.site.id===site);
    if(!mob||!game.gm.tryBasic(site,state.weapon,false,true))throw Error("Unknown encounter: "+site);
    if(game.target()!==mob)throw Error("No clear opening attack at "+site);
    let firstBreak=null;
    const limit=Math.ceil(seconds*60);
    while(frame<limit&&!mob.dead&&!state.deaths){
      if(drive)drive(game,mob,frame);
      frame++;
      game.step(1/60);
      if(firstBreak===null&&mob.broken>0)firstBreak=state.time;
    }
    return {hero,site,seed,frames:frame,seconds:state.time,firstBreak,
      outcome:state.deaths?"defeat":mob.dead?"kill":"timeout",
      hp:state.player.hp,enemyHp:mob.hp,peakHit:state.bestHit};
  };
}

module.exports={engine,loadGame,createRunner};
if(require.main===module){
  const [hero,site,runs="1"]=process.argv.slice(2);
  const count=Number(runs);
  if(!Number.isSafeInteger(count)||count<1)throw Error("Expected a positive run count");
  const run=createRunner();
  const display=(_key,value)=>typeof value==="number"?+value.toFixed(4):value;
  for(let seed=1;seed<=count;seed++)console.log(JSON.stringify(run({hero,site,seed}),display));
}
