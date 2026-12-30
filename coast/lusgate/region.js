"use strict";
// The west pier is the survey origin. Heights in the art pack are relative
// to the ground floor, including the downhill approach from the south.
(()=>{
  const V=SunWalk,id="lusgate",[x,z]=GrandeWorld.origins[id],base=18,{rx,rz}=LusgateSurvey;
  const land=V.terrain;
  const camp=[V.start.road[0],V.start.road[2]];
  const street=[camp];
  for(let v=109;v>=9;v-=5)street.push([V.pathX(v),v]);
  street.push([0,6],[2.43,3.28],[2.43,0],[2.43,-3.28],[0,-6],[0,-31]);
  const {contains}=land;
  // The chart uses the centres of the same sloped courses as the planner.
  const horseRoad=[[18,8]],outskirts=[camp];
  for(let v=114;v<=139;v+=5)outskirts.push([V.pathX(v),v]);
  for(const course of LusgateSurvey.floors.slice(0,-LusgateBridle.floors.length)){
    const [u,v]=course;
    if(course[9]!==2||!contains(u,v))continue;
    (v<0?street:v>139?outskirts:horseRoad).push([u,v]);
  }
  const ridgeTrails=[LusgateBridle.main,LusgateBridle.branch].map(path=>path.map(([u,,v])=>[u,v]));
  const height=(u,v)=>base+(Math.abs(u)<4&&Math.abs(v)<6?0:land.sample(u,v,false).y);
  const script=file=>CoastPlatform.browser.assets.script("./coast/lusgate/"+file+".js?v=lu17",{timeout:60000});
  // A retry can arrive while sibling scripts are still in flight. In
  // particular, executing mesh/list twice would empty the live packet table.
  const scripts=new Map(),batch={};
  const include=(file,run=script)=>{
    if(!scripts.has(file))scripts.set(file,run(file).catch(error=>{scripts.delete(file);throw error;}));
    return scripts.get(file);
  };
  async function readSurfaces(assets,pack,report){
    const bytes=new Uint8Array(pack.bytes);
    await assets.request(pack.url,{timeout:60000},async({ok,next})=>{
      if(!ok||!next)throw Error("无法读取卢斯盖特地表");
      let loaded=0;
      for(let part;part=await next();){
        bytes.set(part,loaded);
        loaded+=part.byteLength;
        report(.03*loaded/pack.bytes,"surfaceFiles",{loaded,total:pack.bytes});
      }
      if(loaded!==bytes.length)throw Error("卢斯盖特地表未完整读取");
    });
    const raw=await assets.gunzip(assets.blob([bytes],"application/gzip"));
    const data=JSON.parse(assets.utf8(raw));
    const fields=["LusgateSky","LusgatePaving","LusgateLevels","LusgateLeaves","LusgateStreetLevels"];
    if(fields.some(k=>!data[k]))throw Error("卢斯盖特地表不完整");
    for(const k of fields)window[k]=data[k];
  }
  let preparing;
  async function prepare(T,detail){
    if(!preparing)preparing=(async()=>{
      region.progress=0;
      const clock=()=>CoastPlatform.browser.time();
      const status=region.loadState={started:clock()};
      function report(value,phase,detail){
        // A deferred indoor read has its own clock, not the age of the city.
        if(phase==="rooms"&&status.phase!=="rooms")status.started=clock();
        status.phase=phase;status.detail=detail;status.changed=clock();
        if(!region.templates)region.progress=value;
      }
      const {assets}=CoastPlatform.browser,pack=assets.catalog?.lusgatePlans;
      // Once the plans are ready, the street builder can request only
      // missing parts on retry. A second warm-up would re-fetch used packs.
      if(pack&&!batch.plans)globalThis.CoastDelivery?.warmLusgate?.();
      // The paddock is visible at the arrival point. Let its real skinned
      // material join the first link pass. The fauna loader owns retries.
      globalThis.WildFauna?.warm?.("windram",true);
      region.pastureRequested=true;
      region.preparePasture?.();
      if(pack&&assets.gunzip&&assets.streaming){
        // Use one byte scale for terrain and the outdoor parcels. Include
        // neither indoor-only data nor optional close-up refinements.
        status.terrainBytes=pack.bytes;
        status.streetBytes=Object.values(assets.catalog.lusgate||{}).reduce((n,part)=>n+(part.room?0:part.bytes),0);
        if(scripts.has(pack.url))report(.03,"plans",{ready:0,count:1});
        else report(0,"surfaceFiles",{loaded:0,total:pack.bytes});
        // Start the independent transfers together. Retain a completed
        // sibling across failures without evaluating the plan twice.
        const results=await Promise.allSettled([
          include(pack.script,url=>assets.script(url,{timeout:60000})),
          include(pack.url,()=>readSurfaces(assets,pack,report))
        ]);
        const failed=results.find(result=>result.status==="rejected");
        if(failed)throw failed.reason;
        batch.plans=true;
      }else{
        const files=["scene","clouds","aqueduct","layout","town","streets","civic","trim","chime","drapes","returns","fixtures","neighbors","interiors","mesh/list"];
        const plans={ready:0,count:files.length};
        report(0,"plans",plans);
        await Promise.all(files.map(async file=>{
          await include(file);
          plans.ready++;status.changed=clock();
        }));
      }
      report(.03,"surfaces");
      region.mount=await buildLusgateDistrict(T,region,detail==="light",report,batch);
      report(.9,"actors");
    })().catch(error=>{preparing=null;throw error;});
    return preparing;
  }
  // The walking guide looks almost straight down. The campaign chart
  // projects by 261/390 and includes the 18 m base altitude. Give it its
  // own rendering so the two mountain trails meet at the right height.
  let image,worldImage;
  function art(){
    return image??=script("mesh/atlas-image").then(()=>{
      const uri=window.LusgateAtlasImage;
      worldImage=window.LusgateWorldImage;
      delete window.LusgateAtlasImage;
      delete window.LusgateWorldImage;
      if(!uri)throw new Error("未载入卢斯盖特街区图");
      return uri;
    }).catch(error=>{image=null;throw error});
  }
  function project({x,z,y}){
    const height=y??land.sample(x,z,false)?.y??0;
    return [50+50*x/rx,50+50*(z-.24*height)/rz];
  }
  async function relief(T){
    const guide=await art();
    const map=await new T.TextureLoader().loadAsync(worldImage||guide);
    map.colorSpace=T.SRGBColorSpace;
    const chart=new T.Mesh(new T.PlaneGeometry(2*rx,worldImage?408:2*rz),
      new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,depthTest:false,fog:false,toneMapped:false}));
    chart.rotation.x=-Math.PI/2;
    if(worldImage)chart.position.z=-26;
    chart.name="卢斯盖特 · 世界地图";
    const root=new T.Group();
    // Draw this map-only layer above the guild's feathered southern fringe.
    chart.renderOrder=12;
    root.add(chart);
    return root;
  }
  // One walk state per game. The player stays in the campaign's world
  // coordinates even while riding the lift or crossing a stacked floor.
  function bindMovement(player,coast){
    // Terrain overlaps the graded pass for a few metres. The road owns
    // its actual width through the saddle, including the last cross-section.
    const mouth=z+LusgateTour.pass[0][1];
    const onPass=(X,Z)=>{
      if(Z<=mouth+.001&&coast?.deck?.(X,Z)?.b.pass)return true;
      const b=coast?.uplands?.at(X,Z)?.b;
      return !!(b?.pass||b?.coast&&b.to===id);
    };
    const owns=(X,Z)=>contains(X-x,Z-z)&&!onPass(X,Z);
    let w,stepTime=1/60;
    function publish(){
      player.x=x+w.p.x;player.z=z+w.p.z;
    }
    function settle(){
      const u=player.x-x,v=player.z-z;
      if(!owns(player.x,player.z)){w=null;return;}
      w=V.world();
      const hit=land.houses.locate(u,v)||w.ground(u,v,height(u,v)-base);
      if(hit)Object.assign(w.p,{x:u,z:v,y:hit.y,camY:hit.y,kind:hit.kind,home:hit.home,on:hit.kind==="deck"});
      publish();
    }
    function move(dx,dz){
      w.cancel();
      const walked=w.move(dx,dz,stepTime);
      publish();
      return walked;
    }
    function tick(dt,manual){
      stepTime=dt;
      if(manual)w.cancel();
      const auto=!!w.mode,before=w.distance;
      w.advance(dt);
      if(auto){
        const walked=w.distance-before;
        player.moving=walked>1e-6;
        if(player.moving){
          player.travel+=walked;
          player.dirX=Math.sin(w.p.angle);player.dirZ=Math.cos(w.p.angle);
        }
      }
      publish();
      return auto;
    }
    function surface(X,Z){
      if(!w||!owns(X,Z))return;
      if(land.outdoor(w.p.kind))return height(X-x,Z-z);
      return base+(w.ground(X-x,Z-z)?.y??w.p.y);
    }
    // Heroes in the open combat field are enlarged for the high camera.
    // Fade that enlargement along the pass. Doorways, furniture and the
    // 1.55 m eye in this district all use the same architectural metre.
    function actorScale(){
      if(w)return .75;
      if(player.z<mouth-196)return 1;
      const d=coast?.deck?.(player.x,player.z)||coast?.uplands?.at(player.x,player.z);
      if(d?.b.coast&&d.b.to===id)return .75;
      if(!d?.b.pass)return 1;
      const r=Math.hypot((player.x-x)/rx,(player.z-z)/rz);
      const q=Math.min(1,Math.max(0,(d.t-.57)/.34,1-(r-.96)*3.8));
      return 1-.25*q*q*(3-2*q);
    }
    settle();
    return {settle,move,tick,surface,owns,onPass,actorScale,get active(){return !!w;},get outside(){return !!w&&land.outdoor(w.p.kind);},get world(){return w;},get eyeFloor(){return base+w.p.camY;}};
  }
  let ground;
  const region={id,name:"卢斯盖特",icon:"日",text:"从蓝草马场进守望厅认路。穿过山腰工坊街，在日轮泉边分道，乘升降台或沿马道登上守望者驻地。",
    exploration:true,openTravel:true,x,z,base,rx,rz,camp,trails:[street,horseRoad,outskirts,...ridgeTrails,LusgateTour.pass],contains,height,bindMovement,
    blocked:(u,v)=>!contains(u,v)||!(land.sample(u,v)||
      Math.abs(u)<8.3&&Math.abs(v)<6.5&&(ground??=V.world()).ground(u,v,0)),
    sites:[],npcs:[],forges:[],events:[],encounters:[],
    waypoints:[{id:"lu-slope",name:"蓝草坡街",x:V.pathX(110)-1.86,z:110,camp:true},
      {id:"lu-pier",name:"日轮大拱",x:V.pathX(14)+1.88,z:14},
      {id:"lu-high",name:"上城老街",x:12.2,z:-115},
      {id:"lu-east",name:"东拱马道",x:145.7,z:15.1},
      {id:"lu-west",name:"西侧引水廊",x:-129.5,z:-5.9}],
    places:[["蓝草马场",14,116],["守望厅",6,87],["鞍具工坊街",-2,44],
      ["日轮广场",25,9],["日轮巡道",81,-21],["守望者驻地",148,-10],
      ["上城老街",3,-111],["上城钟亭",17,-144],["西坡驿路",-121,-72],["东拱马道",133,-61],["西侧引水廊",-107,-5]],
    prepare,relief,art,project};
  LusgateLife.install(region);
  // The actor library and street are prepared concurrently. Neither alone
  // can be mounted, even if the street finishes after an actor load failed.
  const withActors=region.prepare;
  region.prepareRenderer=view=>{batch.view=view;};
  region.prepare=async(T,detail,game)=>{
    batch.player=game?.state?.player;
    await withActors(T,detail);
    // Give the crossing notice a paint before the first district draw
    // compiles the remaining visible materials on the main thread.
    const platform=CoastPlatform.browser;
    if(batch.view?.renderer&&!region.templates&&!platform.hidden()){
      region.loadState.phase="drawing";
      region.loadState.changed=platform.time();
      await new Promise(resolve=>platform.frame(resolve));
    }
    batch.view=null;batch.player=null;
    region.templates=true;
    region.progress=1;
  };
  GrandeWorld.register(region);
})();
