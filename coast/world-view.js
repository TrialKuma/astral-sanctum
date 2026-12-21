"use strict";

// Keep the two detailed destinations out of a coastal start. The small atlas
// reliefs share the surveyed origins but never act as terrain in play.
function streamWorld({T,scene,sun,hemi,renderer,library,redraw}){
  const world=globalThis.GrandeWorld;
  const coast={sun:sun.clone(),hemi:hemi.clone(),background:scene.background.clone(),fog:null};
  const stages=new Map(),models=new Map();
  const idle=fn=>window.requestIdleCallback?requestIdleCallback(fn,{timeout:500}):setTimeout(fn,16);
  const distance=(p,r)=>Math.hypot(Math.max(0,Math.abs(p.x-r.x)-r.rx),Math.max(0,Math.abs(p.z-r.z)-r.rz));
  const detail=library.detail;
  function install(stage){
    // A mount owns its environment even when hidden. Neither its fog nor its
    // lights should affect the coast while assets finish in the background.
    const group=new T.Group();
    group.name="land-"+stage.r.id;group.visible=false;
    const light=stage.sun=sun.clone(),sky=stage.hemi=hemi.clone();
    stage.mounted=stage.r.mount({T,scene:group,sun:light,hemi:sky,detail,renderer});
    stage.group=group;
    scene.add(group);redraw();
  }
  function request(stage,immediate){
    if(stage.group||stage.loading||performance.now()<stage.retry)return;
    const run=async()=>{
      try{
        if(!stage.r.templates)await stage.r.prepare(T,detail);
        install(stage);
        stage.failure=null;
      }catch(err){
        stage.failure=err;
        stage.retry=performance.now()+3500;
        console.warn("地图加载未完成，将重试",stage.r.id,err);
      }finally{stage.loading=false;}
    };
    stage.loading=true;
    if(immediate)run();else idle(run);
  }
  for(const r of world.regions.values()){
    const bridge=Coast.bridges.find(b=>b.to===r.id);
    const stage={r,bridge,loading:false,retry:0,group:null};
    stages.set(r.id,stage);
    if(r===library.arrival)install(stage);
  }
  let atlasLoading=false,atlasRetry=0;
  async function relief(){
    if(models.size===stages.size||atlasLoading||performance.now()<atlasRetry)return;
    atlasLoading=true;
    try{
      if(!window.GrandeAtlasLOD)await new Promise((resolve,reject)=>{
        const script=document.createElement("script");
        script.src="./coast/assets/atlas-regions.js?v=12i";
        script.onload=resolve;script.onerror=reject;document.head.append(script);
      });
      await Promise.all([...stages.values()].map(async({r})=>{
        if(models.has(r.id))return;
        const group=await GrandeAtlasLOD.create(T,r.id);
        group.position.set(r.x,0,r.z);group.visible=false;
        scene.add(group);models.set(r.id,group);redraw();
      }));
    }catch(err){
      atlasRetry=performance.now()+3500;
      console.warn("地图缩景加载未完成，将重试",err);
    }finally{atlasLoading=false;}
  }
  // Opening the local chart is the first opportunity to switch to the
  // world chart. Avoid competing with the first street and combat assets.
  if(!globalThis.CoastDelivery?.catalog)idle(relief);
  function blocked(p){
    const r=world.at(p),stage=r&&stages.get(r.id);
    if(!stage||stage.group)return "";
    request(stage,true);
    return stage.failure?"正在重新载入"+r.name+"…":"正在载入"+r.name+"…";
  }
  function update(frame){
    const {s,p,atlas,inView}=frame;
    const overview=atlas&&!s.localAtlas;
    if(atlas)relief();
    for(const group of models.values())group.visible=overview;
    let env=coast;
    for(const stage of stages.values()){
      const {r,bridge}=stage;
      const local=atlas&&s.localAtlas&&s.localZone===r.id;
      const approach=Math.hypot(p.x-bridge.b[0],p.z-bridge.b[1]);
      const near=distance(p,r);
      if(!stage.group&&(local||!atlas&&(near<75||approach<226)))request(stage,local||near<50);
      if(!stage.group)continue;
      stage.group.visible=local||!atlas&&(near<76||inView(...bridge.b));
      if(!stage.group.visible)continue;
      stage.mounted.update(frame);
      if(local||world.at(p)===r)env=stage;
    }
    const sky=env.group||env;
    scene.background.copy(sky.background);
    scene.fog=sky.fog||null;
    hemi.color.copy(env.hemi.color);hemi.groundColor.copy(env.hemi.groundColor);
    hemi.intensity=env.hemi.intensity;
    sun.color.copy(env.sun.color);sun.intensity=env.sun.intensity;
  }
  return {blocked,update,ready:id=>!!stages.get(id)?.group};
}
