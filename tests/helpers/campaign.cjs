"use strict";
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

const root=path.resolve(__dirname,"../..");
const scripts=new Map();

function boot({hero="",run="",kit="",storage=new Map(),seed=42,survey=false,wild}={}){
  const math=Object.create(Math);
  math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const params=new URLSearchParams();
  if(hero)params.set("hero",hero);
  if(run)params.set("run",run);
  if(kit)params.set("kit",kit);
  const search=params.toString()?"?"+params.toString():"";
  const navigated=[];
  const location={
    search,
    href:"https://example.test/index.html"+search,
    assign(url){navigated.push(String(url));},
    replace(url){navigated.push(String(url));}
  };
  const c={
    Math:math,Date,URL,URLSearchParams,location,
    document:{write(){}},Image:class{},
    localStorage:{
      getItem:k=>storage.get(k)??null,
      setItem:(k,v)=>storage.set(k,String(v)),
      removeItem:k=>storage.delete(k)
    }
  };
  c.window=c;
  if(wild)c.WildFauna=wild;
  vm.createContext(c);
  const order=[
    "platform","config/tables-data","config/table-codec","world","region-entry",
    "plorant","north-ebisdo","lusgate/lift","lusgate/survey","lusgate/homes","lusgate/tour","lusgate/terrain","lusgate/bridle","lusgate/walk","lusgate/life","lusgate/region",
    ...wild?["meridian/plan","meridian/court"]:[],"grande","guild-kit","guild-frontier",
    "guild-guide","guild","spells","reaches/sites","reaches/design","reaches/link",
    "assets/harbor-layout","assets/plorant/homes-layout","assets/north-layout","north-homes","assets/guild-layout","guild-hall","guild-homes",
    "homes",...survey?[]:["assets/uplands","uplands"],...wild?["wild-encounters"]:[],"chart","tuning","model",...wild?["supplies"]:[],
    "progression",...require("./engine.cjs"),"insignia","build","prologue","story-view","table-lab","controllers/session"
  ];
  for(const id of order){
    if(!scripts.has(id)){
      const file=path.join(root,"coast",id+".js");
      scripts.set(id,new vm.Script(fs.readFileSync(file,"utf8"),{filename:file}));
    }
    scripts.get(id).runInContext(c);
  }
  const api=vm.runInContext("({Coast,CoastArt,Grande,GrandeWorld,GrandeProgression,CoastTuning,CoastBalance,Expedition,Rift,Prologue,CoastStoryView,GrandeTablesLab,createCoastSession})",c);
  return {...api,storage,navigated,ctx:c};
}

module.exports=boot;
