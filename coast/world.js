"use strict";

// Only the playable world loads this registry. The atelier and the bestiary
// continue to work with one local survey, without loading the other scenes.
globalThis.GrandeWorld=(()=>{
  const origins={plorant:[-1480,322],"north-ebisdo":[-198,-340]};
  const regions=new Map();
  function register(r){
    if(!Object.hasOwn(origins,r.id)||regions.has(r.id))throw Error("地图注册冲突 · "+r.id);
    regions.set(r.id,r);
    // Extend the roads after scattering the scenery. Moving an exit should
    // never reroll the buildings or move a fight in an existing journal.
    if(r.id==="plorant")r.trails.push([r.camp,[151,-78],[155,-89],[178,-88]]);
    else r.trails.push([r.camp,[-144,164]]);
  }
  const get=id=>regions.get(id);
  function at(p){
    if(!p)return;
    for(const r of regions.values()){
      const x=p.x-r.x,z=p.z-r.z;
      if(Math.abs(x)<r.rx&&Math.abs(z)<r.rz&&r.contains(x,z))return r;
    }
  }
  function islands(){
    return Array.from(regions.values(),r=>{
      const {id,name,icon,x,z,rx,rz,camp,trails,text}=r;
      return {id,name,icon,x,z,rx,rz,camp,trails,text,survey:r};
    });
  }
  // Both ends coincide with trail junctions. The walk mesh, painted atlas,
  // mini-map and the scenery worker all consume these same deck samples.
  function connect(byId,makeDeck,height){
    return [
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
  }
  function scenery(chart){
    return {islands:chart.islands.filter(i=>i.survey).map(i=>({...i,survey:true})),
      bridges:chart.bridges.filter(b=>b.world)};
  }
  // Import area-specific history once. Old linked saves contain copies of
  // the same inventory. Select one ledger, never sum the copies. An old
  // independent visit cannot overwrite a character's main build.
  function resume(campaign,read,day){
    const primary=read(campaign.storage+"save");
    if(primary.worldSave)return primary;
    const saves=campaign.saveKeys(false).map(read).filter(a=>a.version||a.savedAt||a.bag);
    if(!saves.length)return {};
    saves.sort((a,b)=>(b.savedAt||0)-(a.savedAt||0));
    const ledger=saves.find(a=>a.linked&&(a.savedAt||0)>(primary.savedAt||0))||
      (primary.version||primary.bag?primary:saves[0]);
    // Very old pre-journal saves still use fractional growth migration.
    if(!ledger.version)return ledger;
    const merged={...ledger,day,savedAt:Date.now(),learned:[],imprints:{},forged:{},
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
      for(const k of ["forged","imprints"])for(const [id,v] of Object.entries(a[k]||{}))if(v)merged[k][id]=true;
      for(const id of Array.isArray(a.learned)?a.learned:[])if(!merged.learned.includes(id))merged.learned.push(id);
    }
    return merged;
  }
  function connected(id,origin,hero){
    // The two old shores keep their existing chapter lock. Each new road is
    // open in both directions from its adjoining shore, including old saves.
    const bank=id=>id==="north-ebisdo"?"port":id==="plorant"?"guild":id;
    return bank(id)===bank(origin)||bank(id)===(hero==="knibbs"?"port":"guild");
  }
  return {get,at,register,regions,origins,islands,connect,scenery,resume,connected};
})();
