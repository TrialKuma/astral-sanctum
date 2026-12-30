"use strict";

// The main game can switch party members without loading another page.
(()=>{
  // Regional gameplay helpers below are also used by simulations without a page.
  if(!globalThis.document?.write)return;
  const params=new URLSearchParams(location.search);
  const studio=!!globalThis.document?.body?.hasAttribute?.("data-atelier");
  const review=!!globalThis.document?.body?.hasAttribute?.("data-rehearsal");
  const key=studio&&params.get("compare")==="1"||(studio||review)&&params.get("hero")==="haart"&&!params.get("region")?"plorant":params.get("region");
  const gallery=!!globalThis.document?.body?.hasAttribute?.("data-bestiary");
  if(globalThis.GrandeWorld){
    if(globalThis.HaartSurfaces&&typeof makeHaartArt==="function")return;
    document.write('<script src="./coast/assets/haart-vfx/surfaces.js"><\/script>');
    document.write('<script src="./coast/vfx/haart.js?v=32&rev=4efd74d14bc6"><\/script>');
    return;
  }
  if(gallery&&(key==="plorant"||key==="north-ebisdo")){
    document.write('<script src="./vendor/gltf.file.js"><\/script>');
    document.write('<script src="./coast/ric.js?v=23a&rev=4745979e08b9"><\/script>');
  }
  if(key==="plorant"){
    if(!studio&&!gallery)document.write('<script src="./coast/assets/haart-vfx/surfaces.js"><\/script>');
    if(!studio&&!gallery)document.write('<script src="./coast/vfx/haart.js?v=32&rev=4efd74d14bc6"><\/script>');
    document.write('<script src="./coast/plorant.js?v=20a&rev=8e3b1b3ad3ba"><\/script>');
    document.write('<script src="./coast/plorant-actors.js?v=32&rev=0b6f6e2cccae"><\/script>');
    if(!review&&!gallery)document.write('<script src="./coast/plorant-view.js?v=29a&rev=838e44d83fdc"><\/script>');
  }
  if(key==="north-ebisdo"&&params.get("hero")==="haart"){
    if(!gallery&&!studio){
      document.write('<script src="./coast/assets/haart-vfx/surfaces.js"><\/script>');
      document.write('<script src="./coast/vfx/haart.js?v=32&rev=4efd74d14bc6"><\/script>');
    }
    document.write('<script src="./coast/plorant-actors.js?v=32&rev=0b6f6e2cccae"><\/script>');
  }
  if(!review&&key==="north-ebisdo"){
    document.write('<script src="./coast/north-ebisdo.js?v=20a&rev=820ac613dc78"><\/script>');
    document.write('<script src="./coast/north-ebisdo-actors.js?v=23a&rev=0d84a15dceff"><\/script>');
    if(!gallery)document.write('<script src="./coast/north-ebisdo-scene.js?v=29a&rev=d3d3548c5a0c"><\/script>');
  }
})();

// A survey is in local metres. Convert once at the boundary. Keep the module's
// lists immutable so artisans can preview their scene independently of a save.
function regionalSkill(id,siteId,hero){
  if(id==="plorant"&&hero.haart){
    const map={"pl-haze":3,"pl-scales":4,"pl-orbit":5,"pl-giant":7};
    return map[siteId];
  }
  const bosses=id==="plorant"?["pl-haze","pl-scales","pl-orbit","pl-giant"]:
    ["ne-reefkeeper","ne-lantern","ne-warden","ne-leviathan"];
  const rank=bosses.indexOf(siteId);
  if(rank>=0)return hero.order[rank+1];
}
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
    const skill=regionalSkill(id,s.id,Grande);
    if(skill!=null)s.unlockSkill=skill;
    return s;
  });
  Grande.applyMonsters(sites);
  const bySite=new Map(sites.map(s=>[s.id,s]));
  if((!r.exploration&&!bySite.has(r.gate))||bySite.size!==sites.length)throw Error("区域点位或关底 ID 不正确 · "+id);
  const paths=()=>r.trails.map(path=>path.map(p=>[x+p[0],z+p[1]]));
  const warps={[id]:[spawn.x,spawn.z]};
  const worldEvents=globalThis.Grande?.worldEvents?.(new Map([[id,island]]))||[];
  return {bySite,waypoints,forges,worldEvents,spawn,warps,sites,land,walkable,clear,floor,paths,byId,resources,bounds,monsterDefense,
    spring:{...spawn,radius:2.32},zones:{[id]:1},gates:r.gate?[r.gate]:[],islands:[island],bridges:[],piers:[],pools:{},
    district:()=>island,deck:()=>null,height:(i,X,Z)=>floor(X,Z),harborSite:bySite.get(r.gate),region:r,
    npcs:(r.npcs||[]).map(world),events:(r.events||[]).map(world)};
}

function sampleHaartSockets(s,runner,sockets){
  const p=s.player;
  // Sample the casting hand at release. Advancing the character after
  // launch must not drag a projectile's starting point along with it.
  const pose=p.gesture?.cue;
  if(pose&&pose.sk&&s.time-p.gesture.at<=(pose.sk.delay||0)+.05){
    sockets.gesture.cue.gatherPoint=runner.palm(pose.ux,pose.uz,p.gesture.spell);
  }
  for(const e of s.effects){
    if(e.hero&&e.hero!=="haart")continue;
    if(e.kind!=="pulse"&&e.kind!=="wandArc"&&e.kind!=="element-flight"&&e.kind!=="blade")continue;
    const cue=sockets.effect(e),winding=e.t<(e.launchDelay||0);
    // Include the first released pose. The final wind-up sample can be a
    // whole movement frame behind the tip, especially during a rapid volley.
    if(e.gather||!e.origin&&!cue.origin||winding||cue.winding){
      cue.origin=runner.palm(e.ux??p.dirX,e.uz??p.dirZ,e.kind==="element-flight"?e.i:undefined);
      cue.winding=winding;
      if(cue.origins)cue.origins[e.index]=cue.origin;
    }
  }
}
