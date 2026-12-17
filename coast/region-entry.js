"use strict";

// Standalone galleries load the selected survey. The main game registers both
// surveys statically, but only needs Haart's spells when he is the runner.
(()=>{
  const params=new URLSearchParams(location.search);
  const studio=!!globalThis.document?.body?.hasAttribute?.("data-atelier");
  const review=!!globalThis.document?.body?.hasAttribute?.("data-rehearsal");
  const key=studio&&params.get("compare")==="1"||(studio||review)&&params.get("hero")==="haart"&&!params.get("region")?"plorant":params.get("region");
  const gallery=!!globalThis.document?.body?.hasAttribute?.("data-bestiary");
  if(globalThis.GrandeWorld){
    const savedHero=!params.has("hero")&&!key?GrandeWorld.currentHero(params.get("run")||"",params.get("kit")||""):"";
    if(params.get("hero")==="haart"||savedHero==="haart"||key==="plorant"&&!params.has("hero")){
      document.write('<script src="./coast/assets/haart-vfx/surfaces.js"><\/script>');
      document.write('<script src="./coast/vfx/haart.js"><\/script>');
    }
    return;
  }
  if(gallery&&(key==="plorant"||key==="north-ebisdo")){
    document.write('<script src="./vendor/gltf.file.js"><\/script>');
    document.write('<script src="./coast/ric.js"><\/script>');
  }
  if(key==="plorant"){
    if(!studio&&!gallery)document.write('<script src="./coast/assets/haart-vfx/surfaces.js"><\/script>');
    if(!studio&&!gallery)document.write('<script src="./coast/vfx/haart.js"><\/script>');
    document.write('<script src="./coast/plorant.js?v=12i"><\/script>');
    document.write('<script src="./coast/plorant-actors.js?v=12d"><\/script>');
    if(!review&&!gallery)document.write('<script src="./coast/plorant-view.js"><\/script>');
  }
  if(key==="north-ebisdo"&&params.get("hero")==="haart"){
    if(!gallery&&!studio){
      document.write('<script src="./coast/assets/haart-vfx/surfaces.js"><\/script>');
      document.write('<script src="./coast/vfx/haart.js"><\/script>');
    }
    document.write('<script src="./coast/plorant-actors.js?v=12d"><\/script>');
  }
  if(!review&&key==="north-ebisdo"){
    document.write('<script src="./coast/north-ebisdo.js?v=12i"><\/script>');
    document.write('<script src="./coast/north-ebisdo-actors.js"><\/script>');
    if(!gallery)document.write('<script src="./coast/north-ebisdo-scene.js?v=12i"><\/script>');
  }
})();

// A survey is in local metres. Convert once at the boundary. Keep the module's
// lists immutable so artisans can preview their scene independently of a save.
function buildExpeditionChart(r,base,resources,monsterDefense){
  const {id,x,z,rx,rz}=r;
  const world=a=>({...a,x:a.x+x,z:a.z+z,home:id,zone:id});
  const island={id,x,z,rx,rz,camp:r.camp,name:r.name,icon:r.icon,trails:r.trails,text:r.text,label:[x,z+3]};
  const byId=new Map(base);byId.set(id,island);
  const spawn={x:x+r.camp[0],z:z+r.camp[1]};
  const bounds={minX:x-rx,maxX:x+rx,minZ:z-rz,maxZ:z+rz};
  const inside=(X,Z)=>Math.abs(X-x)<rx&&Math.abs(Z-z)<rz;
  const walkable=(X,Z)=>inside(X,Z)&&!r.blocked?.(X-x,Z-z);
  const land=(X,Z)=>inside(X,Z)?island:undefined;
  const floor=(X,Z)=>r.height(X-x,Z-z);
  const clear=(a,b)=>r.clear?r.clear(a.x-x,a.z-z,b.x-x,b.z-z):true;
  const waypoints=r.waypoints.map(world),forges=r.forges.map(world);
  const sites=r.sites.map(point=>{
    const a=world(point);
    const role=a.isBoss?"tower":a.leader||a.elite?"reef":a.resource?"harvest":"supply";
    const s={role,kind:a.type,type:a.kind,element:"none",size:1,amount:1,loot:"bud",poise:0,power:0,...a,
      regionSite:true,zone:1,stage:1,gate:Number(a.id===r.gate)};
    if(!Object.hasOwn(resources,s.loot))throw Error("未知掉落 · "+s.id+" "+s.loot);
    if(!s.resource){
      s.defense??=monsterDefense;
      s.ranged??=s.kind==="snail"||s.kind==="ray";
      s.reach??=s.ranged?(s.isBoss?12.5:9.6):s.isBoss?4:3.35;
      s.special??=s.pattern||null;
      if(s.isBoss||s.leader)s.firstOnly=true;
    }
    if(id==="plorant"&&!Grande.haart){
      const rank=["pl-haze","pl-scales","pl-orbit","pl-giant"].indexOf(s.id);
      if(rank>=0)s.unlockSkill=Grande.order[rank+1];
    }
    if(id==="north-ebisdo"){
      const rank=["ne-reefkeeper","ne-lantern","ne-warden","ne-leviathan"].indexOf(s.id);
      if(rank>=0&&Grande.order[rank+1]!==undefined)s.unlockSkill=Grande.order[rank+1];
    }
    return s;
  });
  Grande.applyMonsters(sites);
  const bySite=new Map(sites.map(s=>[s.id,s]));
  if(!bySite.has(r.gate)||bySite.size!==sites.length)throw Error("区域点位或关底 ID 不正确 · "+id);
  const paths=()=>r.trails.map(path=>path.map(p=>[x+p[0],z+p[1]]));
  const warps={[id]:[spawn.x,spawn.z]};
  const worldEvents=globalThis.Grande?.worldEvents?.(new Map([[id,island]]))||[];
  return {bySite,waypoints,forges,worldEvents,spawn,warps,sites,land,walkable,clear,floor,paths,byId,resources,bounds,monsterDefense,
    spring:{...spawn,radius:2.32},zones:{[id]:1},gates:[r.gate],islands:[island],bridges:[],piers:[],pools:{},
    district:()=>island,deck:()=>null,height:(i,X,Z)=>floor(X,Z),harborSite:bySite.get(r.gate),region:r,
    npcs:(r.npcs||[]).map(world),events:(r.events||[]).map(world)};
}

function sampleHaartSockets(s,runner){
  const p=s.player;
  // Sample the moving book at release. Advancing the character after
  // launch must not drag a projectile's starting point along with it.
  const pose=p.gesture?.cue;
  if(pose&&pose.sk&&s.time-p.gesture.at<=(pose.sk.delay||0)+.05){
    pose.gatherPoint=runner.palm(pose.ux,pose.uz);
  }
  for(const e of s.effects){
    if(e.kind!=="pulse"&&e.kind!=="wandArc"&&e.kind!=="element-flight"&&e.kind!=="blade")continue;
    const winding=e.t<(e.launchDelay||0);
    // Include the first released pose. The final wind-up sample can be a
    // whole movement frame behind the tip, especially during a rapid volley.
    if(e.gather||!e.origin||winding||e.winding){
      e.origin=runner.palm(e.ux??p.dirX,e.uz??p.dirZ);
      e.winding=winding;
      if(e.origins)e.origins[e.index]=e.origin;
    }
  }
}
