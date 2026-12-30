"use strict";

// Stream only the building, on top of the game's coast or town. The
// exhibition's substitute sea, market, protagonist and clock stay out.
function createReachScene(T,scene,library,redraw){
  const survey=Coast.reaches,light=library.detail==="light",tier=light?"light":"full";
  const platform=CoastPlatform.browser,{assets}=platform;
  const {abs,hypot,min,max}=Math;
  const wind=globalThis.CoastFieldWind?.create(T),time=wind?.time??{value:0};
  const slots=survey.plots.map(site=>({site,retry:0,used:0}));
  const load=k=>assets.script("./coast/assets/reaches/"+k+".js?v="+(k==="plorant"?6:slots.some(s=>s.site.id===k)?4:["distant","marble"].includes(k)?2:1),{timeout:30000});
  // A decimated outer skin of the actual buildings. No interiors or
  // textures are fetched just for a chart, or a glimpse across the bay.
  let skyline,retrySky=0;
  async function distant(){
    await load("distant");
    const [index,data]=globalThis.ReachDistance;
    delete globalThis.ReachDistance;
    const buf=await assets.gunzip(assets.blob([assets.base64(data)]));
    const xyz=new Int8Array(buf),rgb=new Uint8Array(buf);
    const paint=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    const color=new T.Color();
    for(const [id,unit,start,count] of index){
      const slot=slots.find(slot=>slot.site.id===id);
      if(!slot)continue;
      const {site}=slot,g=new T.BufferGeometry();
      const vertices=new Float32Array(count*9),colors=new Uint8Array(count*9);
      for(let t=0,i=start;t<count;t++,i+=12){
        color.setRGB(rgb[i+9]/255,rgb[i+10]/255,rgb[i+11]/255,T.SRGBColorSpace);
        for(let j=0;j<9;j+=3){
          const k=9*t+j;
          vertices[k]=xyz[i+j]*unit;vertices[k+1]=xyz[i+j+1]*unit;vertices[k+2]=xyz[i+j+2]*unit;
          colors[k]=Math.round(255*color.r);colors[k+1]=Math.round(255*color.g);colors[k+2]=Math.round(255*color.b);
        }
      }
      g.setAttribute("position",new T.BufferAttribute(vertices,3));
      g.setAttribute("color",new T.BufferAttribute(colors,3,true));
      const model=slot.far=new T.Mesh(g,paint);
      model.position.set(site.x,site.base,site.z);model.rotation.y=site.rot;
      model.name=site.name+" · 远景";model.visible=false;scene.add(model);
    }
    redraw();
  }
  function loadDistant(){
    if(skyline||platform.time()<retrySky)return;
    skyline=distant().catch(error=>{
      retrySky=platform.time()+6000;skyline=null;console.warn("远景载入失败",error);
    });
  }
  let shared,marbles,sequence=Promise.resolve(),serial=0;
  // The compact files export the same symbol. Read the payload before
  // allowing the next classic script to run, including after a fast warp.
  function packet(id){
    const job=sequence.then(async()=>{
      await load(id);
      const data=globalThis.ReachBundle;
      delete globalThis.ReachBundle;
      if(!data?.positions)throw Error("建筑资源缺失 "+id);
      return data;
    });
    sequence=job.catch(()=>{});return job;
  }
  async function image(source){
    const blob=assets.blob([assets.base64(source)],"image/webp");
    const map=await assets.withURL(blob,url=>new T.TextureLoader().loadAsync(url));
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=light?4:12;
    return map;
  }
  function common(){
    return shared??=Promise.all([meridianSwatches(assets,tier,24000),load("material-"+tier),load("kit")])
      .then(async([sheet])=>{
        const maps={};
        await Promise.all(Object.entries({...sheet,regions:globalThis.RegionPaint}).map(async([key,text])=>{
          if(key!=="voyage")maps[key]=await image(text);
        }));
        delete globalThis.RegionPaint;
        return {maps,kit:globalThis.ReachKit};
      }).catch(err=>{shared=null;throw err});
  }
  function stone(){
    globalThis.MeridianPackets??={};
    return marbles??=Promise.all(["marble","plaza"].map(async key=>{
      await load(key);const src=MeridianPackets[key];delete MeridianPackets[key];
      return [key,await image(src)];
    })).then(Object.fromEntries).catch(err=>{marbles=null;throw err});
  }
  function fitToLand(site){
    const {campus,plan,end,base}=site;
    // Remove only the rail section which sealed the exhibition route.
    function join(rows,actions){
      rows._rail=rows._rail.filter(([x,y,z])=>campus?
        !(abs(z+23.2)<.05&&abs(x+106)<2):!(abs(z-end)<.05&&abs(x)<3.5));
      if(site.id==="tide"){
        // Small samples on the two existing stone counters, clear of the pier.
        rows._shell.push([10.35,.59,19.96,-.16,.31,.31,.31,""]);
        rows._cargo.push([-10.15,.59,19.97,.06,.44,.44,.44,""]);
      }
      if(campus){
        actions.Heart.splice(3,3,0,71,-2);
        for(const a of [...rows._pad,...rows._post]){
          if(a[1]< -40&&abs(a[0])<10&&a[2]>58){a[0]+=site.offset.x;a[2]+=site.offset.z;}
        }
      }
      else for(const a of rows._rail){
        if(a[2]<=plan.deck.maxZ||abs(a[0])>3.6)continue;
        a[1]+=site.dockHeight(a[0],a[2])-base;
      }
    }
    function fit(key,g){
      if(campus&&(key==="Landings"||key==="Ground.Access")){
        const vertices=g.getAttribute("position");
        for(let i=0;i<vertices.count;i++){
          const x=vertices.getX(i),z=vertices.getZ(i);
          if(vertices.getY(i)< -30&&abs(x)<10&&z>58){
            vertices.setX(i,x+site.offset.x);vertices.setZ(i,z+site.offset.z);
          }
        }
        g.computeBoundingSphere();
        return;
      }
      const pier=!campus&&(key==="Landings"||key.startsWith("Foundation."));
      const pilings=key==="Quayside"&&base>2;
      if(!pier&&!pilings)return;
      const attr=g.getAttribute("position");
      for(let i=0;i<attr.count;i++){
        const y=attr.getY(i),x=attr.getX(i),z=attr.getZ(i);
        if(pier&&z>plan.deck.maxZ&&abs(x)<3.65)attr.setY(i,y+site.dockHeight(x,z)-base);
        if(pilings&&y< -3)attr.setY(i,y-base);
      }
      g.computeBoundingSphere();
    }
    return {join,fit};
  }
  function grove(slot){
    const {group}=slot;
    const m=new T.Object3D();
    for(const key of ["elm","arbor"]){
      const tree=library.guild.model(key,1,1,1);
      const count=key==="arbor"?9:16;
      const o=new T.InstancedMesh(tree.geometry,tree.material,count);o.name="鹿冠巡林庭 · 树冠";
      o.userData.borrowed=true;
      // The field owns the variants of these borrowed city scans. Keep
      // its material and depth pass together across plot evictions.
      if(wind)wind.tree(o,.9);
      else if(globalThis.LusgateWind){
        o.material=tree.material.clone();
        o.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
        for(const m of [o.material,o.customDepthMaterial]){
          m.customProgramCacheKey=()=>"reach-grove";
          m.onBeforeCompile=s=>globalThis.LusgateWind.foliage(s,time,true);
        }
      }
      for(let i=0;i<count;i++){
        const a=i*2.399+(key==="arbor" ? .43 : 0),r=count===9?4.65:8.75;
        const size=11+3*(1+Math.sin(i*4));
        m.position.set(r*Math.sin(a),19.4+(count===9?6:0)+Math.cos(i)*1.39,r*Math.cos(a)*.8);
        m.scale.set(size,size*1.17,size);m.rotation.y=a;m.updateMatrix();
        o.setMatrixAt(i,m.matrix);o.setColorAt(i,new T.Color([0xd6bf74,0xaac778,0x91bf76,0xcfab7e][i%4]));
      }
      o.castShadow=true;o.receiveShadow=true;group.add(o);
    }
  }
  function release(slot){
    const seen=new Set(),free=o=>{if(o&&!seen.has(o)){seen.add(o);o.dispose()}};
    slot.group.removeFromParent();
    slot.group.traverse(o=>{
      if(o.isInstancedMesh)free(o);
      if(o.userData.borrowed){
        if(!wind&&o.customDepthMaterial){free(o.material);free(o.customDepthMaterial);}
        return;
      }
      if(!o.isMesh&&!o.isPoints)return;
      free(o.geometry);free(o.material);free(o.customDepthMaterial);
    });
    if(slot.hall.academy)for(const tex of Object.values(slot.hall.academy))free(tex);
    slot.hall=slot.group=slot.slice=slot.probe=slot.motes=null;
  }
  async function build(slot){
    const {site}=slot;
    const [data,{maps,kit},extra,academy]=await Promise.all([packet(site.id),common(),
      site.campus?stone():null,site.campus?academySurfaces(T,assets,light):null,
      site.id==="wood"?library.guild.prepare(["arbor","elm"]):null]);
    const group=new T.Group();
    group.position.set(site.x,site.base,site.z);group.rotation.y=site.rot;
    group.name=site.name;group.updateMatrixWorld();
    const hall=await makeReach(T,group,site.plan,light,{packet:data,maps:{...maps,...extra},kit,academy,...fitToLand(site)});
    if(site.campus)slot.slice=reachSection(T,group,time);
    slot.inverse=group.matrixWorld.clone().invert();
    slot.group=group;slot.hall=hall;
    if(site.id==="wood")grove(slot);
    slot.motes=reachMotes(T,group,site.plan,time,light);
    slot.shut=site.plan.doors.map(()=>0);
    group.visible=false;scene.add(group);redraw();
  }
  function request(slot){
    if(slot.group||slot.pending||platform.time()<slot.retry)return;
    slot.pending=build(slot).catch(error=>{
      slot.retry=platform.time()+4000;
      console.warn(slot.site.name+"加载失败，将重试",error);
    }).finally(()=>{slot.pending=null;redraw()});
  }
  function near(site,p){
    const q=site.local(p.x,p.z),a=site.plan.deck;
    return site.campus?hypot(max(0,abs(q.x+26)-89),max(0,abs(q.z-45)-69)):
      hypot(max(0,a.minX-q.x,q.x-a.maxX),max(0,a.minZ-q.z,q.z-site.end));
  }
  function preload(p){
    const slot=slots.find(a=>near(a.site,p)<12);
    if(slot){request(slot);return slot.pending;}
  }
  function waiting(p,reach){
    for(const slot of slots){
      if(slot.group||near(slot.site,p)>1.3)continue;
      if(slot.site.campus&&!reach?.active&&!reach?.pad())continue;
      request(slot);
      if(slot.pending)return "正在载入"+slot.site.name+"…";
    }
  }
  const eye={position:new T.Vector3(),matrixWorldInverse:new T.Matrix4()},foot=new T.Vector3();
  function update(s,camera,atlas,shoulder,dt,panorama){
    serial++;
    time.value=s.time;
    const p=s.player,r=s.reach;
    let closest,score=Infinity;
    if(atlas||shoulder>.12||panorama>.17)loadDistant();
    for(const slot of slots){
      const {site,group}=slot,on=r?.plot===site;
      const distance=near(site,p);
      const full=group&&!atlas&&(on||distance<(site.campus?115:67));
      if(slot.far){
        const far=slot.far;
        far.visible=atlas?(!s.localAtlas||s.localZone===site.home.id):!full&&
          distance<190&&(!site.campus||distance>38);
        if(far.visible){
          // Keep the map plan close to ground level so the pinnacles
          // don't cover a neighbouring road, label or clickable beacon.
          far.scale.y=atlas?.22:1;
          far.position.y=site.base-(atlas&&site.campus?19:0);
        }
      }
      if(!atlas&&!group&&distance<(site.campus?74:site.plan.meta.large?52:42)&&distance<score){
        if(!slot.pending&&platform.time()>=slot.retry){closest=slot;score=distance;}
      }
      if(!group)continue;
      group.visible=full;
      if(!group.visible)continue;
      if(slot.motes){
        slot.motes.visible=!r?.inside;
        if(slot.motes.visible)slot.motes.advect();
        slot.motes.material.uniforms.visibility.value=min(1,max(0,(67-distance)/22));
      }
      slot.used=serial;
      eye.position.copy(camera.position).applyMatrix4(slot.inverse);
      eye.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse,group.matrixWorld);
      eye.projectionMatrix=camera.projectionMatrix;
      const q=site.local(p.x,p.z);
      foot.set(q.x,on?r.level:Coast.floor(p.x,p.z)-site.base,q.z);
      if(site.campus)slot.hall.gauge.loaded=!!r?.loaded;
      slot.slice?.(foot,eye.position,on,shoulder);
      slot.hall.tick(s.time,eye,foot,on?r.opens:slot.shut,panorama>.75,false);
    }
    if(closest)request(closest);
    const active=slots.filter(v=>v.group);
    let left=active.length-(light?2:3);
    if(left>0)for(const slot of active.sort((a,b)=>a.used-b.used)){
      if(left<=0)break;
      if(!slot.group.visible&&near(slot.site,p)>125){release(slot);left--;}
    }
  }
  const fit=makeReachCamera(T);
  function frame(reach,...args){
    const slot=reach?.active&&slots.find(s=>s.site===reach.plot&&s.hall);
    return fit(slot,reach,...args);
  }
  return {update,preload,waiting,frame};
}

// Use the exhibition's snow and warm airborne seeds on the same six
// outdoor plots. Crystal markers, transit effects and tide channels have
// their own motion and do not use this material.
function reachMotes(T,group,P,time,light){
  const wind=globalThis.LusgateWind,id=P.meta.id,snow=id==="north-ebisdo";
  if(!wind||!snow&&!["wood","bell","star","reed","kiln"].includes(id))return;
  let seed=1637;
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const pos=[],flight=[],count=snow?(light?820:1800):(light?160:330);
  for(let i=0;i<count;i++){
    const x=(rnd()-.5)*(snow?150:2*P.F+32),z=(rnd()-.5)*(snow?144:2*P.D+37);
    // Leave room for an entire flight in a sustained gust, even at an
    // open door. The roof remains clear when looking in from above.
    if(Math.abs(x)<P.F+5.5&&Math.abs(z)<P.D+5.5)continue;
    pos.push(x,0,z);flight.push(rnd()*6.28,rnd(),snow?81:41,snow?0:1.21);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute("flight",new T.Float32BufferAttribute(flight,4));
  const mat=new T.ShaderMaterial({
    uniforms:{visibility:{value:1},ink:{value:new T.Color(snow?0x9deaff:0xffbe56)}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`uniform float meadowTime;
      attribute vec4 flight;
      varying float glow;
      void main(){
        bool snow=flight.w==0.;
        float q=fract(flight.y+meadowTime*(snow?-.23:.21));
        vec4 v=modelViewMatrix*vec4(position+vec3(0.,q*flight.z,0.),1.);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((snow?48.:112.)/max(.1,-v.z),1.2,10.);
        glow=sin(q*3.141592)*(1.-smoothstep(42.,82.,-v.z));
      }`,
    fragmentShader:`uniform vec3 ink;uniform float visibility;varying float glow;
      void main(){float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(ink,.78*visibility*glow*(1.-smoothstep(0.,.49,r)));}`
  });
  mat.uniforms.meadowTime=time;
  const points=new T.Points(geometry,mat);
  points.name=snow?"海岸飘雪":"庭外飞絮";points.frustumCulled=false;
  // Integrate velocity. Applying an instantaneous offset would pull
  // particles back upwind as a gust fades. Reset only at zero opacity.
  const vertices=geometry.attributes.position.setUsage(T.DynamicDrawUsage);
  const a=vertices.array,air={},rate=snow?-.23:.21;
  let last=time.value;
  points.advect=()=>{
    const t=time.value,dt=t-last;
    if(dt>=0&&dt<1/30)return;
    const e=group.matrixWorld.elements;
    // Halls use a rigid yaw + translation. Sample in world coordinates,
    // then rotate the displacement back onto the two local axes.
    for(let i=0,j=0;i<a.length;i+=3,j+=4){
      const start=geometry.attributes.flight.array[j+1];
      if(dt<0||dt>.25||Math.floor(start+rate*t)!==Math.floor(start+rate*last)){
        a[i]=pos[i];a[i+2]=pos[i+2];continue;
      }
      const x=a[i],z=a[i+2];
      wind.air(e[12]+e[0]*x+e[8]*z,e[14]+e[2]*x+e[10]*z,t,.92,air);
      const d=air.strength*dt*1.19;
      a[i]+=(air.x*e[0]+air.z*e[2])*d;
      a[i+2]+=(air.x*e[8]+air.z*e[10])*d;
    }
    vertices.needsUpdate=true;
    last=t;
  };
  group.add(points);return points;
}

// The market is playable far below the academy. Mask its upper structure
// only while looking down into the market from above the floating island.
// No part of a room or furniture is sliced when visiting the academy.
function reachSection(T,group,time){
  const ceiling={value:1e4};
  const wind=globalThis.LusgateWind;
  function patch(m,tree=false){
    const base=m.onBeforeCompile,tag=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>(tree?"reach-market-tree:":"reach-market:")+tag;
    m.onBeforeCompile=shader=>{
      base.call(m,shader);
      // The two pieces of the academy tree are in metres, unlike the
      // unit city scans. Bend them identically before computing the cut.
      if(tree&&wind&&time){
        wind.bind(shader,time,.16);
        shader.vertexShader="attribute float treeShelter;\n"+wind.field+shader.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          mat4 treeFrame=modelMatrix*instanceMatrix;
          float bend=(1.-treeShelter)*smoothstep(1.5,6.55,position.y)*hillWind(treeFrame[3].xz).x;
          vec2 shift=luWindAxis*(.88*.031*position.y*bend);
          transformed.xz+=vec2(dot(treeFrame[0].xz,shift),dot(treeFrame[2].xz,shift));
        `);
      }
      shader.uniforms.academyCeiling=ceiling;
      shader.vertexShader="varying float academyY;\n"+
        shader.vertexShader.replace("#include <project_vertex>",`
          #include <project_vertex>
          vec4 reachVertex=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            reachVertex=instanceMatrix*reachVertex;
          #endif
          academyY=(modelMatrix*reachVertex).y;
        `);
      shader.fragmentShader="varying float academyY; uniform float academyCeiling;\n"+
        shader.fragmentShader.replace("#include <clipping_planes_fragment>",`
          #include <clipping_planes_fragment>
          if(academyY>academyCeiling)discard;
        `);
    };
  }
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
  patch(depth);
  const treeDepth=new Map();
  const seen=new Set();
  group.traverse(o=>{
    if(!o.isMesh)return;
    const tree=o.name==="_tree"&&o.isInstancedMesh&&
      (o.material.name==="arborLeaf"||o.material.name==="arborWood");
    if(o.castShadow){
      if(tree&&!treeDepth.has(o.material)){
        const shadow=depth.clone();
        if(o.material.alphaTest){
          shadow.map=o.material.map;shadow.alphaTest=o.material.alphaTest;
        }
        patch(shadow,true);treeDepth.set(o.material,shadow);
      }
      o.customDepthMaterial=tree?treeDepth.get(o.material):depth;
    }
    if(!seen.has(o.material)){patch(o.material,tree);seen.add(o.material);}
  });
  return (foot,eye,on,shoulder)=>{
    ceiling.value=!on&&foot.y< -24&&eye.y> -9&&shoulder<.92?group.position.y+foot.y+23:1e4;
  };
}
