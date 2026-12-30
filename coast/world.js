"use strict";

// Only the playable world loads this registry. The atelier and the bestiary
// continue to work with one local survey, without loading the other scenes.
globalThis.GrandeWorld=(()=>{
  const origins={plorant:[-1480,322],"north-ebisdo":[-198,-340],lusgate:[-876,632]};
  const regions=new Map();
  function register(r){
    if(!Object.hasOwn(origins,r.id)||regions.has(r.id))throw Error("地图注册冲突 · "+r.id);
    regions.set(r.id,r);
    // Extend the roads after scattering the scenery. Moving an exit should
    // never reroll the buildings or move a fight in an existing journal.
    if(r.id==="plorant")r.trails.push([r.camp,[151,-78],[155,-89],[178,-88]]);
    else if(r.id==="north-ebisdo")r.trails.push([r.camp,[-144,164]]);
  }
  const get=id=>regions.get(id);
  function at(p){
    if(!p)return;
    for(const r of regions.values()){
      const x=p.x-r.x,z=p.z-r.z;
      if((Math.abs(x)<r.rx&&Math.abs(z)<r.rz&&r.contains(x,z))||r.waterfront?.(p.x,p.z))return r;
    }
  }
  function islands(){
    return Array.from(regions.values(),r=>{
      const {id,name,icon,x,z,rx,rz,camp,trails,text}=r;
      // A sampled shoreline fits through the worker boundary. This keeps
      // the northern channels in the atlas without loading an entire town.
      let shoreGrid;
      if(r.landscape?.coast){
        const cells=96;
        shoreGrid=new Uint8Array((cells+1)**2);
        for(let j=0;j<=cells;j++)for(let k=0;k<=cells;k++){
          const h=r.landscape.coast((2*k/cells-1)*rx,(2*j/cells-1)*rz);
          shoreGrid[j*(cells+1)+k]=h>0?1:0;
        }
      }
      return {id,name,icon,x,z,rx,rz,camp,trails,text,survey:r,shoreGrid};
    });
  }
  // Survey from the mill road to the western aqueduct. Stations are in
  // guild coordinates (northing, easting, walkable width, world altitude).
  // The same section is used when grading the outer hills of Lusgate.
  const passStations=[
    [246,-141,7.2,6.8],[267,-154,11,6.1],[287,-159,17,5.6],
    [314,-149,16,6.6],[335,-146,20,9.6],[360,-157,28,16.1],
    [386,-172,8,20.2],[405,-171,22,22.8],[430,-156,36,25.6],
    [454,-139,23,29.5],[475,-138,28,34.8],[500,-150,18,39.3],
    [512,-152,11,40.1],[522,-152,7.2,37.7],[531,-152,7.2,34.8]
  ];
  function passAt(z){
    const s=passStations;
    let i=1;
    while(i<s.length-1&&s[i][0]<z)i++;
    const a=s[i-2]||s[0],b=s[i-1],c=s[i],d=s[i+1]||c;
    const len=c[0]-b[0],t=Math.max(0,Math.min(1,(z-b[0])/len)),u=1-t;
    const sample=k=>b[k]+(c[k]-b[k])*t*t*(1+2*u)+len*t*u*
      (u*(c[k]-a[k])/(c[0]-a[0])-t*(d[k]-b[k])/(d[0]-b[0]));
    return {x:z>=512?-152:sample(1),width:Math.max(7.2,sample(2)),y:sample(3)};
  }
  // Both ends coincide with trail junctions. The walk mesh, painted atlas,
  // mini-map and the scenery worker all consume these same deck samples.
  function connect(byId,makeDeck,height){
    const routes=[
      ["port","north-ebisdo","北崖长栈","timber",7.2,[-72,-116],[-144,164],11],
      ["guild","plorant","紫雾商道","stone",7.6,[-302,212],[178,-88],0]
    ].map(([from,to,name,style,width,a,b,bend])=>{
      const src=byId.get(from),dest=byId.get(to);
      const x=a[0]+src.x,z=a[1]+src.z,dx=b[0]+dest.x-x,dz=b[1]+dest.z-z;
      const distance=Math.hypot(dx,dz),n=Math.ceil(distance/4),points=[],levels=[];
      const start=height(src,x,z),end=height(dest,x+dx,z+dz);
      for(let j=0;j<=n;j++){
        const t=j/n,arc=Math.sin(t*Math.PI),offset=bend*arc/distance;
        const u=x+dx*t-dz*offset,v=z+dz*t+dx*offset;
        points.push([u,v]);
        // The western approach climbs the final hillside before the viaduct.
        const ramp=from==="guild"?Math.min(1,t/.38):t;
        const grade=start+(end-start)*ramp+(from==="guild"?.94:.7)*arc;
        levels.push(.15+Math.max(grade,t<.48?height(src,u,v):-Infinity));
      }
      return {...makeDeck(from,to,name,style,width,points,start,end),world:true,levels};
    });
    if(byId.has("lusgate")){
      const src=byId.get("guild"),points=[],levels=[],widths=[];
      for(let z=246;z<=522;z++){
        const p=passAt(z),x=src.x+p.x;
        const k=Math.max(0,Math.min(1,(z-307)/29)),w=k*k*(3-2*k);
        levels.push((1-w)*height(src,x,z)+w*p.y);
        widths.push(p.width);
        points.push([x,z]);
      }
      const route=makeDeck("guild","lusgate","西坡驿路","stone",7.2,points,levels[0],levels.at(-1));
      routes.push({...route,world:true,pass:true,levels,widths});
    }
    return routes;
  }
  function scenery(chart){
    return {islands:chart.islands.filter(i=>i.survey).map(i=>({...i,survey:true})),
      bridges:chart.bridges.filter(b=>b.world),uplands:globalThis.GrandeUplands};
  }

  function hashText(str){
    if(typeof str!=="string")return "";
    let h=0x811c9dc5;
    for(let i=0;i<str.length;i++)h=Math.imul(h^str.charCodeAt(i),0x01000193)>>>0;
    return h.toString(16)+":"+str.length;
  }

  function worldSlot(run="",kit=""){
    return "astral-grande-v7-"+(kit?"preview-"+kit+"-":"")+(run?"play-"+run+"-":"")+"campaign-party";
  }

  function currentHero(run="",kit="",platform=CoastPlatform.browser){
    if(kit)return "";
    try{
      const raw=platform.store.getItem(worldSlot(run,kit));
      if(!raw)return "";
      const data=JSON.parse(raw);
      return ["knibbs","ric","haart"].includes(data?.currentHero)?data.currentHero:"";
    }catch{return "";}
  }

  // Five-stage campaign party progression:
  // 1: Knibbs solo in South Ebisdo (port)
  // 2: Ric solo in Nibbsram first half (guild, before end-market)
  // 3: Knibbs + Ric converged at market (after end-market)
  // 4: Haart solo in Plorant first half (before pl-door)
  // 5: Full trio converged at Turner Academy office (after pl-door)
  function partyState(story={},defeated={}){
    if(story["pl-door"]){
      return {phase:5,party:["knibbs","ric","haart"],activeParty:["knibbs","ric","haart"],
        unlocked:["knibbs","ric","haart"]};
    }
    if(story.act3Started){
      return {phase:4,party:["haart"],activeParty:["haart"],
        unlocked:["knibbs","ric","haart"]};
    }
    if(story["end-market"]){
      return {phase:3,party:["knibbs","ric"],activeParty:["knibbs","ric"],
        unlocked:["knibbs","ric"]};
    }
    if(story.act2Started){
      return {phase:2,party:["ric"],activeParty:["ric"],
        unlocked:["knibbs","ric"]};
    }
    return {phase:1,party:["knibbs"],activeParty:["knibbs"],
      unlocked:defeated.chime?["knibbs","ric"]:["knibbs"]};
  }

  const heroSkillUnlocks={
    knibbs:{"west-pack":"N02","east-pack":"N03",chime:"N04",alley:"N05",stairs:"N06",rift:"N07"},
    ric:{alley:"R02",stairs:"R03",rift:"R04","east-pack":"R05",chime:"R06"},
    haart:{"pl-haze":"H02","pl-scales":"H03","pl-orbit":"H04","ne-reefkeeper":"H05","pl-giant":"H06"}
  };
  function convertOrbs(orbs,from,to){
    const order=["fire","ice","wind","earth","light","dark"];
    const outgoing=order.filter(c=>from.includes(c)&&!to.includes(c));
    const incoming=order.filter(c=>to.includes(c)&&!from.includes(c));
    const map=new Map(outgoing.map((color,i)=>[color,incoming[i]]));
    return orbs.map(color=>map.get(color)??color);
  }

  function canReachZone(id,story={},defeated={},stage=1,opened=false,currentZone="port",zoneRank=5){
    if(id===currentZone||get(id)?.openTravel)return true;
    if(story.freePlay){
      if(["port","guild","plorant","north-ebisdo"].includes(id))return true;
      return zoneRank<=Math.max(2,stage)&&(id!=="star"||opened);
    }
    const {phase}=partyState(story,defeated);
    if(id==="port")return phase===1||phase===3||phase===5;
    if(id==="guild")return phase===2||phase===3||phase===5||!!defeated.chime;
    if(id==="plorant")return phase===4||phase===5||!!defeated.rift;
    if(id==="north-ebisdo")return phase===5&&!!defeated["pl-giant"];
    // Outlying 8 archipelago islands unlock as endgame hunting grounds after North Ebisdo boss.
    if(!defeated["ne-leviathan"])return false;
    const islandStage=defeated["skipper-29"]&&defeated["keeper-23"]?5:defeated["keeper-23"]?4:defeated["grove-gate"]?3:2;
    return zoneRank<=islandStage&&(id!=="star"||opened);
  }

  // A camp can be over 400 metres from the watershed. Save the actual
  // crossing position on open roads and their walkable shoulders.
  function passHandoff(player,hero,zone,maxHp){
    if(!player||!(player.hp>0)||!Number.isFinite(player.x+player.z)||typeof Coast==="undefined")return;
    const {x,z,hp}=player;
    const route=Coast.deck(x,z)||Coast.uplands?.at(x,z);
    if(!route||!route.b.coast&&route.b.from===route.b.to||zone!==route.b.from&&zone!==route.b.to||!Coast.walkable(x,z))return;
    const handoff={hero,zone,x,z};
    if(maxHp>0)handoff.hpRatio=Math.min(1,hp/maxHp);
    return handoff;
  }

  // An old field handoff can now be underneath the new inn or cart.
  // Only relocate obstructed outdoor positions on this lot. Never rewrite
  // the ledger or a stored room position during a read.
  function fieldHandoff(p){
    if(!p||p.zone!=="guild"||p.homeId!=null||p.reachId||!Number.isFinite(p.x+p.z)||
      typeof Coast==="undefined"||!Coast.homes)return p;
    const homes=Coast.homes,inn=homes.list.find(a=>a.wayside);
    if(!inn||Math.hypot(p.x-inn.x,p.z-inn.z)>16||Coast.walkable(p.x,p.z))return p;
    const front=homes.world(inn,inn.door,inn.spec.apron+1.2);
    return Coast.walkable(front.x,front.z)?{...p,...front}:p;
  }

  // Import area-specific history once. Old linked saves contain copies of
  // the same inventory. Select one ledger, never sum the copies. An old
  // independent visit cannot overwrite a character's main build.
  function resume(campaign,read,day,platform=CoastPlatform.browser){
    const record=loadJournal(campaign,read,day,platform);
    if(record.handoff?.hero!==campaign.hero)return record;
    const handoff=fieldHandoff(record.handoff);
    return handoff===record.handoff?record:{...record,handoff};
  }
  function loadJournal(campaign,read,day,platform){
    const hero=campaign.hero;
    const wKey=worldSlot(campaign.run,campaign.kit);
    const ledger=campaign.kit?{}:read(wKey);
    let rawHero="";
    try{rawHero=platform.store.getItem(campaign.storage+"save")||"";}catch{}
    const primary=read(campaign.storage+"save");
    const externalEdit=!!(rawHero&&(!ledger.campaignLedger||ledger.heroDigests?.[hero]!==hashText(rawHero)));

    if(ledger.campaignLedger&&!externalEdit){
      const rec=ledger.heroes?.[hero]||{};
      const heroBags=ledger.heroBags||{};
      const bag=heroBags[hero]||rec.bag||{};
      return {
        version:9,worldSave:1,campaignLedger:1,
        day:ledger.day||day,savedAt:ledger.savedAt||platform.now(),
        story:ledger.story||{},defeated:ledger.defeated||{},
        spent:ledger.spent||{},respawn:ledger.respawn||{},
        beacons:ledger.beacons||{},relics:ledger.relics||[],pending:ledger.pending||[],
        worldEvents:ledger.worldEvents||{},eventPerks:ledger.eventPerks||{},
        worldTier:ledger.worldTier||1,bestHit:ledger.bestHit||0,firstBreak:!!ledger.firstBreak,
        camp:ledger.handoff?.hero===hero?ledger.handoff.zone:(rec.camp||ledger.camp),
        handoff:ledger.handoff?.hero===hero?ledger.handoff:null,
        heroBags,heroes:ledger.heroes||{},
        bag,wholeGrowth:true,
        origin:hero==="haart"?"plorant":hero==="ric"?"guild":"port",
        learned:rec.learned||[],imprints:rec.imprints||{},cards:rec.cards||{},
        forge:rec.forge||{},materials:rec.materials||{},deck:rec.deck,
        orbs:rec.orbs,prismSources:rec.prismSources,suppressed:rec.suppressed,weapon:rec.weapon
      };
    }

    if(primary.worldSave){
      const heroBags=ledger.heroBags||{...primary.heroBags,[hero]:primary.bag||{}};
      return {...primary,heroBags,heroes:ledger.heroes||{},
        worldEvents:primary.worldEvents||ledger.worldEvents||{},
        eventPerks:primary.eventPerks||ledger.eventPerks||{}};
    }
    const saves=campaign.saveKeys(false).map(read).filter(a=>a.version||a.savedAt||a.bag);
    if(!saves.length)return {};
    saves.sort((a,b)=>(b.savedAt||0)-(a.savedAt||0));
    const chosen=saves.find(a=>a.linked&&(a.savedAt||0)>(primary.savedAt||0))||
      (primary.version||primary.bag?primary:saves[0]);
    // Very old pre-journal saves still use fractional growth migration.
    if(!chosen.version)return chosen;
    const merged={...chosen,day,savedAt:platform.now(),learned:[],imprints:{},
      story:{},beacons:{},defeated:{},respawn:{},spent:{},relics:[],pending:[]};
    // One encounter may leave several identical drops. Keep that whole set
    // from the newest copy of its journal, never a second copy from a linked slot.
    const sourceSlots=new Map();
    function keep(a,key){
      if(!sourceSlots.has(key))sourceSlots.set(key,a);
      return sourceSlots.get(key)===a;
    }
    for(const a of saves){
      Object.assign(merged.beacons,a.beacons);
      for(const [key,val] of Object.entries(a.story||{}))if(val)merged.story[key]=val;
      const elapsed=Math.max(0,(merged.savedAt-(a.savedAt||merged.savedAt))/1000);
      for(const [key,n] of Object.entries(a.defeated||{}))merged.defeated[key]=Math.max(merged.defeated[key]||0,n);
      if(a.day===day)for(const [key,n] of Object.entries(a.spent||{}))merged.spent[key]=Math.max(merged.spent[key]||0,n);
      for(const [key,t] of Object.entries(a.respawn||{}))merged.respawn[key]=Math.max(merged.respawn[key]||0,t-elapsed);
      for(const d of Array.isArray(a.relics)?a.relics:[]){
        if(!d||!keep(a,d.source+"/"+d.kind))continue;
        const r=get(Coast.bySite.get(d.source)?.home);
        merged.relics.push(r?{...d,x:d.x+r.x-680,z:d.z+r.z-(r.id==="plorant"?350:-240)}:d);
      }
      for(const d of Array.isArray(a.pending)?a.pending:[]){
        if(d&&keep(a,d.source+"/pending"))merged.pending.push(d);
      }
      for(const [id,v] of Object.entries(a.imprints||{}))if(v)merged.imprints[id]=true;
      for(const id of Array.isArray(a.learned)?a.learned:[])if(!merged.learned.includes(id))merged.learned.push(id);
    }
    return merged;
  }

  function write(campaign,storeKey,heroPayload,sharedPayload,platform=CoastPlatform.browser){
    const heroJson=JSON.stringify(heroPayload);
    platform.store.setItem(storeKey,heroJson);
    if(campaign.kit)return;
    const wKey=worldSlot(campaign.run,campaign.kit);
    let prev={};
    try{prev=JSON.parse(platform.store.getItem(wKey)||"{}")||{};}catch{}
    const hero=campaign.hero;
    const heroes={...(prev.heroes||{}),[hero]:{
      learned:heroPayload.learned,imprints:heroPayload.imprints,cards:heroPayload.cards,
      forge:heroPayload.forge,materials:heroPayload.materials,deck:heroPayload.deck,
      orbs:heroPayload.orbs,prismSources:heroPayload.prismSources,suppressed:heroPayload.suppressed,
      weapon:heroPayload.weapon,camp:heroPayload.camp
    }};
    // Preserve the parked caster without changing the active hero or camp.
    for(const [id,{owner,record}] of sharedPayload.lateCards||[]){
      if(owner!==hero&&heroes[owner]?.cards?.[id])heroes[owner].cards[id]=record;
    }
    const heroBags={...(prev.heroBags||{}),...(sharedPayload.heroBags||{}),[hero]:heroPayload.bag};
    const heroDigests={...(prev.heroDigests||{}),[hero]:hashText(heroJson)};
    const next={
      campaignLedger:1,version:9,
      savedAt:heroPayload.savedAt,day:heroPayload.day,
      currentHero:sharedPayload.nextHero||hero,
      camp:sharedPayload.nextCamp||heroPayload.camp,
      handoff:sharedPayload.handoff!==undefined?sharedPayload.handoff:null,
      story:heroPayload.story,defeated:heroPayload.defeated,
      spent:heroPayload.spent,respawn:heroPayload.respawn,
      beacons:heroPayload.beacons,relics:heroPayload.relics,pending:heroPayload.pending,
      worldEvents:sharedPayload.worldEvents||{},eventPerks:sharedPayload.eventPerks||{},
      worldTier:heroPayload.worldTier,bestHit:heroPayload.bestHit,firstBreak:heroPayload.firstBreak,
      heroes,heroBags,heroDigests
    };
    platform.store.setItem(wKey,JSON.stringify(next));
  }

  function connected(id,origin,hero){
    // The two old shores keep their existing chapter lock. Each new road is
    // open in both directions from its adjoining shore, including old saves.
    const bank=id=>id==="north-ebisdo"?"port":id==="plorant"?"guild":id;
    return bank(id)===bank(origin)||bank(id)===(hero==="knibbs"?"port":"guild");
  }
  return {get,at,register,regions,origins,islands,connect,passAt,passHandoff,scenery,resume,write,worldSlot,currentHero,partyState,canReachZone,heroSkillUnlocks,convertOrbs,connected};
})();
