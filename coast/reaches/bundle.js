"use strict";
// The campus scan includes its own octagonal planters, root balls and
// weep holes. Six old gallery pedestals still overlap the new vessels.
// Match all three corners of each stone, brass band or lid before culling.
function academyClearSeats(g,trees){
  const rows=trees.filter(a=>a[1]===6);
  const p=g.getAttribute("position"),indices=g.index.array,keep=[];
  function seat(i){
    const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
    if(y<5.998||y>6.632)return -1;
    return rows.findIndex(([X,,Z])=>Math.abs(x-X)<.77&&Math.abs(z-Z)<.963);
  }
  for(let j=0;j<indices.length;j+=3){
    const a=indices[j],b=indices[j+1],c=indices[j+2],k=seat(a);
    if(k<0||seat(b)!==k||seat(c)!==k)keep.push(a,b,c);
  }
  if(keep.length!==indices.length)g.setIndex(keep);
  return keep.length>0;
}

// Isolate the existing triangulated soil by its baked umber pigment.
// Bark, low flowers, stone and gilt retain the authored atlas and normals.
// Rotate the soil UV with each instance so the petal patterns can vary.
function academyRootSoil(T,g,m,soil){
  const p=g.getAttribute("position"),c=g.getAttribute("color"),mask=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++){
    const y=p.getY(i);
    if(y>.63&&y<.8&&Math.hypot(p.getX(i),p.getZ(i))<.704&&
        c.getX(i)<.295&&c.getY(i)<.18&&c.getZ(i)<.11)mask[i]=1;
  }
  g.setAttribute("potSoil",new T.BufferAttribute(mask,1));
  const previous=m.onBeforeCompile,tag=m.customProgramCacheKey();
  m.customProgramCacheKey=()=>"academy-root:"+tag;
  m.onBeforeCompile=shader=>{
    previous.call(m,shader);
    shader.uniforms.courtSoil={value:soil};
    shader.vertexShader="attribute float potSoil; varying vec3 vPot;\n"+shader.vertexShader.replace("#include <uv_vertex>",`
      #include <uv_vertex>
      vec2 patchXZ=(instanceMatrix*vec4(position.x,0.,position.z,0.)).xz;
      vPot=vec3(patchXZ,potSoil);
    `);
    shader.fragmentShader="uniform sampler2D courtSoil; varying vec3 vPot;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      if(vPot.z>.5){
        float d=dot(vPot.xy,vPot.xy);
        float shade=(.55+.58*smoothstep(.061,.17,d))*(1.-.38*smoothstep(.33,.47,d));
        diffuseColor.rgb=texture2D(courtSoil,.5+vPot.xy*.686).rgb*shade;
      }
    `);
  };
}

// Fit the indoor specimens below the 5.19 m beams. The roof marble
// sits 52 mm below the walking datum, with a 19 mm raised inlay.
function academyTreeStations(rows,slabs){
  const rooms=slabs.filter(s=>s.type==="school"),indoor=new Uint8Array(rows.length);
  const seats=rows.map(([x,y,z,q,w,h,d,...rest],i)=>{
    const inside=rooms.some(s=>Math.abs(y-s.y)<.12&&x>s.x1&&x<s.x2&&z>s.z1&&z<s.z2);
    const scale=inside?.76:1,foot=Math.abs(y-24)<.08?23.948:y;
    indoor[i]=inside?1:0;
    return [x,foot,z,q,w*scale,h*scale,d*scale,...rest];
  });
  return {seats,indoor};
}

async function makeReach(T,scene,P,light,live) {
  const {id}=P.meta,assets=CoastPlatform.browser.assets,tier=light?"light":"full";
  const base="./coast/assets/",include=x=>assets.script(base+x+".js"+(x==="reaches/"+id?(P.campus?"?v=6":"?v=4"):""),{keep:true});
  if(!live){
    globalThis.MeridianPackets??={};
    await Promise.all([include("meridian/swatches-"+tier),include("reaches/material-"+tier),include("reaches/"+id),include("reaches/kit"),...(P.campus?[include("reaches/alley"),include("reaches/marble"),include("reaches/plaza"),include("reaches/court"),include("reaches/market"),include("plorant/city-light.glb")]:[])]);
  }
  const {materials,models,positions,actions}=live?.packet||ReachBundle,paints={},maps=live?.maps||{};
  // The campus shell is exported independently. Do not let older door panels
  // from a shell export double up with the fitted models and their hardware.
  let academy;
  if(P.campus){
    const [fixtures,local]=await Promise.all([
      assets.script(base+"reaches/plorant-fixtures.js?v=4",{field:"fixtures",timeout:30000}),
      live?.academy||academySurfaces(T,assets,light)
    ]);
    academy=local;
    // The campaign already owns the soil texture. Only an independent
    // walkthrough needs its own copy, released with the campus surfaces.
    let soil=globalThis.GrandeWorld?.get("plorant")?.treeSoil;
    if(!soil){
      const key=light?"PlorantSoilLight":"PlorantSoilFull";
      if(!globalThis[key])await assets.script(base+"plorant/soil-"+tier+".js?v=1",{keep:true});
      soil=academy.treeSoil=await new T.TextureLoader().loadAsync("data:image/webp;base64,"+globalThis[key]);
      soil.colorSpace=T.SRGBColorSpace;soil.anisotropy=light?2:4;
    }
    Object.assign(maps,academy);maps.treeSoil=soil;
    for(const key in models)if(/^(_leaf|_pull|Thresholds)/.test(key))delete models[key];
    for(const key in positions)if(/^_(leaf|pull)/.test(key))delete positions[key];
    Object.assign(materials,fixtures.materials);
    Object.assign(models,fixtures.models);
    Object.assign(positions,fixtures.positions);
    async function sheet(key,source){
      const blob=assets.blob([assets.base64(source)],"image/webp");
      const map=maps[key]=await assets.withURL(blob,url=>new T.TextureLoader().loadAsync(url));
      map.colorSpace=T.SRGBColorSpace;map.anisotropy=light?2:8;
    }
    await Promise.all([sheet("iris",fixtures.iris),sheet("iris-gilt",fixtures.gilt),
      GrandeMinerals.grain(T,assets).then(g=>maps.amethyst=g)]);
  }
  const swatches=live?null:MeridianPackets["swatches_"+tier];
  if(!live)swatches.regions=RegionPaint;
  if(!live&&P.campus)for(const k of ["alley","plaza","marble","court"])swatches[k]=MeridianPackets[k];
  if(!live)await Promise.all(Object.entries(swatches).map(async([key,image])=>{
    if(key==='voyage')return;
    const blob=assets.blob([assets.base64(image)],"image/webp");
    const map=maps[key]=await assets.withURL(blob,url=>new T.TextureLoader().loadAsync(url));
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=light?4:12;
  }));
  // Both loaders consume the same two wood sheets. Retain a single decoded
  // texture per atlas as plots stream in and out. Only academy doors need the folio.
  const joinery=globalThis.ReachJoinery;
  if(joinery){
    const load=key=>{
      if(!joinery[key])return;
      const id=key+"Map";
      return (joinery[id]??=(async()=>{
        const data=assets.blob([assets.base64(joinery[key])],"image/webp");
        const map=await assets.withURL(data,url=>new T.TextureLoader().loadAsync(url));
        map.colorSpace=T.SRGBColorSpace;map.anisotropy=light?4:12;
        return map
      })().catch(e=>{delete joinery[id];throw e})).then(tex=>{maps[key]=tex})
    };
    await Promise.all([load("guildwood"),P.campus&&load("folio")])
  }
  const inflate=text=>assets.gunzip(assets.blob([assets.base64(text)])),time={value:0};
  for(const [key,[tex,roughness,metalness,glow]] of Object.entries(materials)){
    if(!maps[tex])continue;const map=maps[tex],m=paints[key]=new T.MeshStandardMaterial({map,vertexColors:true,roughness,metalness,side:T.DoubleSide});
    m.name=key;
    if(academy)academyFinish(m,maps);
    if(glow){m.emissiveMap=map;m.emissive.setScalar(glow)}
    if(key==="foundry"){
      m.color.setRGB(1.28,1.28,1.26);
      m.customProgramCacheKey=()=>"brass-window";
      m.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace("#include <opaque_fragment>", `
          vec3 vR=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
          float sky=.075+.18*smoothstep(-.07,.08,vR.y)+.49*pow(max(0.,dot(vR,normalize(vec3(-.45,.46,.72)))),10.)+.25*pow(max(0.,cos(vR.x*11.)),12.);
          outgoingLight+=vec3(1.,.66,.26)*sky*(.21+diffuseColor.r*1.48);
          #include <opaque_fragment>
        `);
      };
    }
    if(key==="folioLeaf"||key==="oakLeaf"){m.color.setRGB(1.32,1.32,1.31);m.emissiveMap=map;m.emissive.setScalar(.126)}
    if(!light&&(key==="folioLeaf"||key==="oakLeaf")){
      m.bumpMap=map;m.bumpScale=.006;
    }
    if(key==="aqua"){
      m.customProgramCacheKey=()=>"tidal-channel";
      m.onBeforeCompile=s=>{
        s.uniforms.flowTime=time;s.fragmentShader="uniform float flowTime;\n"+s.fragmentShader.replace("#include <emissivemap_fragment>",`
          float current=(vMapUv.y-.006)*4.;
          vec2 st=vec2(vMapUv.x,.01+.231*fract(current-flowTime*.32));
          vec3 curl=texture2D(emissiveMap,st).rgb;
          totalEmissiveRadiance+=curl*vec3(.25,.64,.84);
          diffuseColor.rgb*=vec3(.22,.87,1.);
        `);
      };
    }
  }
  async function part([key,nv,nt,lo,step,payload]){
    const buf=await inflate(payload);
    if(buf.byteLength!==nv*16+nt*6)throw Error("Incomplete reach mesh "+key);
    const u16=new Uint16Array(buf,0,nv*8),i8=new Int8Array(buf,0,nv*16),g=new T.BufferGeometry();
    const pos=new Float32Array(3*nv),uv=new Uint16Array(2*nv),norm=new Int8Array(3*nv),ao=new Uint8Array(3*nv);
    for(let i=0;i<nv;i++){
      for(let j=0;j<3;j++){
        pos[3*i+j]=lo[j]+step[j]*u16[8*i+j];
        norm[3*i+j]=i8[16*i+10+j];ao[3*i+j]=i8[16*i+13+j];
      }
      uv[2*i]=u16[8*i+3];uv[2*i+1]=u16[8*i+4];
    }
    g.setAttribute("position",new T.BufferAttribute(pos,3));g.setAttribute("normal",new T.BufferAttribute(norm,3,true));
    g.setAttribute("color",new T.BufferAttribute(ao,3,true));g.setAttribute("uv",new T.BufferAttribute(uv,2,true));
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf,16*nv,nt*3),1));g.computeBoundingSphere();
    return {geometry:g,material:paints[key]};
  }
  const root=new T.Group();root.name=P.meta.name;scene.add(root);
  const mat=new T.Object3D(),motion=[],sets=[],table=[];
  const kit=live?.kit||ReachKit;
  // The academy posts have fluted brass shafts and their own metal UVs.
  for(const k of Object.keys(positions))if(kit[k]&&!(P.campus&&k==="_post"&&models[k]))models[k]=kit[k];
  if(live)live.join(positions,actions);
  // Resolve station coordinates *after* the market's site correction. Source
  // order is the same as in the survey used by transfer and the minimap.
  if(P.campus)for(let i=0;i<P.pads.length;i++){
    const {x,y,z}=P.pads[i],row=positions._pad[i];row[0]=x;row[1]=y;row[2]=z;
  }
  const transit=P.campus?crystalTransit(T,root,positions._pad,light,maps["iris-gilt"]):null;
  const surface=transit?.uniforms||{seconds:time,power:{value:0},wave:{value:0}};
  const crystals=new Map();
  const crystalline=Object.entries(models).some(([k,parts])=>k!=="Resonance"&&k!=="Tide.Run"&&parts.some(r=>r[0]==="gem"));
  const mineral=crystalline||id==="wood"||id==="salt"?await GrandeMinerals.grain(T,assets):null;
  if(P.campus)reachPietra(T,paints,surface,light);
  const paving=academy&&makeAcademyPaving(T,paints.plaza,maps.courtStone,maps.courtInlay,light);
  const data=await Promise.all(Object.entries(models).map(async([key,parts])=>[key,await Promise.all(parts.map(part))]));
  for(const [key,parts] of data){
    let rows=positions[key],op=actions[key],parent=root;
    const planting=academy&&key==="_tree"&&academyTreeStations(rows,P.slabs);
    if(planting)rows=planting.seats;
    if(op){parent=new T.Group();root.add(parent);motion.push([parent,op,key])}
    const set=rows&&{key,rows,parts:[],matrices:[],centers:[],radius:0};
    if(set){
      sets.push(set);
      if(planting){
        set.indoor=planting.indoor;
        set.shelter=new T.InstancedBufferAttribute(set.indoor.slice(),1);
      }
      for(const [x,y,z,q,w,h,d,move] of rows){
        mat.position.set(x,y,z);mat.scale.set(w,h,d);mat.rotation.y=q;mat.updateMatrix();
        set.matrices.push(mat.matrix.clone());set.centers.push(new T.Vector3(x,y,z));
        if(move)table.push({set,j:set.matrices.length-1,move:Array.isArray(move)?move:[move.door,move.direction],x,z,q});
      }
    }
    for(const {geometry:g,material:m} of parts){
      if(live)live.fit(key,g);
      if(academy&&key==="Cloisters"&&(m.name==="rock"||m.name==="brass")&&!academyClearSeats(g,positions._tree))continue;
      if(academy&&key==="_tree"&&m.name==="arborWood")academyRootSoil(T,g,m,maps.treeSoil);
      if(planting)g.setAttribute("treeShelter",set.shelter);
      const mesh=set?new T.InstancedMesh(g,m,rows.length):new T.Mesh(g,m);
      if(paving&&key==="Foundation.38"&&m===paints.plaza)mesh.material=paving;
      if(key==="_pad"&&(m.name==="navette"||m.name==="champleve")){
        reachJewel(T,g,m,surface,light);
        if(m.name==="navette")mesh.renderOrder=-3;
      }else if(mineral&&reachCutFrames(T,id,key,g,m.name)){
        const slot=key==="_pad"?"pad":m.name;
        if(!crystals.has(slot))crystals.set(slot,reachCrystalMaterial(T,light,m,key,mineral,surface));
        mesh.material=crystals.get(slot);mesh.renderOrder=-3;
      }
      if(key==="Resonance"){
        mesh.material=new T.MeshBasicMaterial({color:0x64ece8,blending:T.AdditiveBlending,transparent:true,depthWrite:false,opacity:.58});
      }
      mesh.name=key;mesh.castShadow=key!=="Resonance"&&!key.endsWith("Test")&&!op&&!key.startsWith("_leaf")&&!key.startsWith("_pull")&&key!=="_pad";mesh.receiveShadow=true;
      if(set){
        mesh.frustumCulled=false;set.parts.push(mesh);set.radius=Math.max(set.radius,g.boundingSphere.radius+g.boundingSphere.center.length());
        for(let j=0;j<rows.length;j++)mesh.setMatrixAt(j,set.matrices[j]);
      }
      parent.add(mesh)
    }
  }
  const frustum=new T.Frustum(),vp=new T.Matrix4(),sphere=new T.Sphere(),foot=new T.Vector3();
  const town=[],gauge={loaded:false,y:0,v:0};
  function tick(t,camera,player,opens,overview,first){
    const dt=Math.max(0,Math.min(.1,t-time.value));time.value=t;
    if(P.campus){
      const step=dt/6;
      for(let i=0;i<6;i++){
        gauge.v+=((Number(gauge.loaded)-gauge.y)*42.5-7.8*gauge.v)*step;
        gauge.y+=gauge.v*step
      }
    }
    for(const [parent,[style,speed,ext,x=0,y=0,z=0],key] of motion){
      parent.position.set(x,y,z);
      if(style==="float"){parent.position.y+=Math.sin(t*ext)*.64;parent.rotation.y=t*speed}
      if(style==="spin")parent.rotation.z=t*speed+ext;
      if(style==="swing")parent.rotation.z=Math.sin(t*speed)*ext;
    }
    for(const {set,j,move:[id,s],x,z,q} of table){
      const offset=s*opens[id]*P.doors[id].w*.5,m=set.matrices[j].elements;
      m[12]=x+Math.cos(q)*offset;m[14]=z-Math.sin(q)*offset;
    }
    if(!live)camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    foot.set(player.x,player.y,player.z);
    transit?.update(foot,t,dt,overview);
    for(const {batch,entries} of town){
      let j=0;
      for(const [m,bounds] of entries){
        if(!first&&!frustum.intersectsSphere(bounds))continue;
        if(!first&&bounds.center.y< 0){
          const x=bounds.center.x,z=bounds.center.z;
          if(overview?Math.hypot(x,z-54)>(light?99:145):Math.hypot(x-foot.x,z-foot.z)>(light?88:149))continue;
          if(light&&overview&&camera.position.y>30&&/lamp|pillar/.test(batch.name)&&Math.hypot(x,z-54)>61)continue;
        }
        batch.setMatrixAt(j++,m)
      }
      batch.count=j;batch.visible=j!==0;batch.instanceMatrix.needsUpdate=true;
    }
    for(const set of sets){
      const {key,parts,rows,matrices,centers}=set,prop=/^(ledger|station|nocturne|feast|_shelves|_cargo|_bench|_crystal|_kiln|_bell|_wheel|_salt|_shell|_star|_antler|_beacon)$/.test(key);
      let k=0;
      sphere.radius=set.radius*1.65;
      for(let j=0;j<rows.length;j++){
        const a=centers[j];
        if(key.startsWith("_pull")&&(!first&&(overview||a.distanceToSquared(foot)>(light?256:625))))continue;
        if(!first){
          const street=!P.campus&&a.z>P.D+6;
          if(prop&&!street&&(overview||a.distanceToSquared(foot)>(light?960:2600)))continue;
          if(overview&&key.startsWith("_window")){
            const yaw=rows[j][3],facing=(camera.position.x-a.x)*Math.sin(yaw)+(camera.position.z-a.z)*Math.cos(yaw);
            if(facing<-1.4)continue;
          }
          if(light&&overview&&P.campus&&key==="_rail"&&a.y>=0&&a.z<7&&Math.abs(a.x)<P.W-2)continue;
          if(!overview){sphere.center.copy(a);if(!frustum.intersectsSphere(sphere))continue}
        }
        // Culling compacts both bark and leaf matrices in the same order.
        if(set.shelter)set.shelter.array[k]=set.indoor[j];
        for(const mesh of parts)mesh.setMatrixAt(k,matrices[j]);k++;
      }
      if(set.shelter)set.shelter.needsUpdate=true;
      for(const mesh of parts){
        mesh.count=k;mesh.visible=k>0;mesh.instanceMatrix.needsUpdate=true;
        if(key==="_upperTest"||key==="_loadTest"){
          if(key==="_loadTest"&&!gauge.loaded)mesh.visible=false;
          mesh.position.y=-gauge.y*.32;
        }
      }
    }
  }
  if(live)return {root,paints,tick,maps,gauge,academy};
  const facade=new T.Group();scene.add(facade);
  if(P.campus){
    const glb=await new CoastGLTFLoader().parseAsync(assets.base64(PlorantCityLightGLB).buffer,"");
    const {heights,rows,trails}=CentralMarket;
    for(const tpl of glb.scene.children){
      const lots=rows.filter(v=>v[0]===tpl.name);
      if(!lots.length||!tpl.isMesh)continue;
      if(tpl.name==="cluster"||tpl.name==="pillar")GrandeMinerals.inlay(T,tpl.material,light,"smoothstep(.043,.228,max(diffuseColor.b-diffuseColor.g,diffuseColor.g-diffuseColor.r))","market");
      const batch=new T.InstancedMesh(tpl.geometry,tpl.material,lots.length);batch.name="三陆集市 · "+tpl.name;
      const entries=[];batch.frustumCulled=false;town.push({batch,entries});
      lots.forEach(([,x,y,z,a,w,h,d],i)=>{mat.position.set(x,y,z);mat.scale.set(w/2,h,d/2);mat.rotation.y=a;mat.updateMatrix();batch.setMatrixAt(i,mat.matrix);entries.push([mat.matrix.clone(),new T.Sphere(new T.Vector3(x,y+h*.5,z),Math.hypot(w,h,d)*.58)])});
      facade.add(batch)
    }
    const floor=new T.PlaneGeometry(360,360,120,120);floor.rotateX(-Math.PI/2);
    const a=floor.getAttribute("position");
    for(let j=0;j<a.count;j++)a.setY(j,heights[j]);
    floor.computeVertexNormals();
    const stone=maps.alley.clone();stone.wrapS=stone.wrapT=T.RepeatWrapping;stone.needsUpdate=true;
    const grid=document.createElement('canvas'),size=light?1024:2048;grid.width=grid.height=size;
    const ctx=grid.getContext('2d');
    ctx.scale(size/360,size/360);ctx.translate(180,188);ctx.fillStyle='#000';ctx.fillRect(-180,-188,360,360);ctx.lineCap=ctx.lineJoin='round';
    for(const [color,w] of [['#3a0500',10.4],['#880500',9.55],['#c67c00',8.34],['#891100',7.83],['#ff0300',7.14]]){
      ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=w;
      for(const a of trails){ctx.moveTo(...a[0]);for(let j=1;j<a.length;j++)ctx.lineTo(...a[j])}
      ctx.stroke()
    }
    ctx.globalCompositeOperation='lighter';
    for(const [type,x,y,z,q,w,h,d] of rows)if(['lamp','tower','pillar','stall'].includes(type)){
      const r=type==='tower'?10:4.49;
      const a=ctx.createRadialGradient(x,z-62,0,x,z-62,r);a.addColorStop(0,'#0000ff');a.addColorStop(1,'#000000');
      ctx.fillStyle=a;ctx.fillRect(x-r,z-62-r,r*2,r*2)
    }
    const lanes=new T.CanvasTexture(grid);lanes.anisotropy=4;
    for(const k of ['plaza','alley','marble']){maps[k].wrapS=maps[k].wrapT=T.MirroredRepeatWrapping;maps[k].needsUpdate=true}
    const base=new T.MeshStandardMaterial({map:stone,color:0xffffff,roughness:.88,transparent:true});
    base.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{lane:{value:lanes},quay:{value:maps.plaza},high:{value:maps.marble},court:{value:maps.court}});
      s.fragmentShader='uniform sampler2D lane,quay,high,court;\n'+s.fragmentShader.replace("#include <map_fragment>",`
        vec2 pt=(vMapUv-.5)*vec2(360.,-360.);
        vec3 street=texture2D(lane,vMapUv).rgb;
        vec3 paving=texture2D(map,pt*.165).rgb*vec3(.94,.82,1.27);
        paving=mix(paving,texture2D(quay,pt*.104).rgb*vec3(1.,.83,.82),1.-smoothstep(20.,66.,length(pt)));
        paving=mix(paving,texture2D(high,pt*.118).rgb,1.-smoothstep(31.,58.,length(pt-vec2(-101.,-75.))));
        paving*=.49+.51*street.r;paving+=street.g*vec3(.405,.212,.06);
        vec2 c=pt/vec2(27.,-27.)+.5;
        vec4 crest=texture2D(court,c);
        paving=mix(paving,crest.rgb,crest.a*(1.-smoothstep(.477,.492,max(abs(c.x-.5),abs(c.y-.5)))));
        diffuseColor.rgb*=paving;totalEmissiveRadiance+=street.b*vec3(.3,.093,.04);
        diffuseColor.a*=1.-smoothstep(.397,.51,length(vMapUv-.5));
      `)
    };
    const valley=new T.Mesh(floor,base);valley.receiveShadow=true;valley.position.z=54;facade.add(valley);
    if(motion.length)for(const [group,op,key] of motion)if(key==="Heart")op.splice(3,3,0,71,-2);
  }
  return {root,facade,paints,tick,maps,gauge};
}

// One transient field for the nearest visible landing, in building-local metres.
// The original four cut stones, plinths and walk surface are part of the Blender asset.
function crystalTransit(T,root,pads,light,engraving){
  const ids=[],positions=[],uv=[],parts=[];
  // One transparent batch, with the motes, engraved light, and filaments sharing the clock.
  function quad(tag,number,a=0,b=1,extra=0){
    const start=positions.length/3;
    for(const [x,y] of [[-1,a],[1,a],[1,b],[-1,b]]){
      positions.push(0,0,0);uv.push(x,y);parts.push(tag,number,extra)
    }
    ids.push(start,start+1,start+2,start,start+2,start+3)
  }
  quad(0,0,-1,1);
  for(let j=0;j<4;j++){
    quad(1,j,-1,1);quad(2,j,-1,1);quad(3,j,-1,1);
    const steps=light?20:36;
    for(let k=0;k<2;k++)for(let i=0;i<steps;i++)quad(4,j,i/steps,(i+1)/steps,k);
    const spans=light?28:52;
    for(let i=0;i<spans;i++)quad(5,j,i/spans,(i+1)/spans);
  }
  for(let i=0;i<(light?42:88);i++)quad(6,i,-1,1);
  for(let i=0;i<(light?10:26);i++)quad(7,i,-1,1);
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geo.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
  geo.setAttribute("chord",new T.Float32BufferAttribute(parts,3));geo.setIndex(ids);
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,1.5,0),4.9);
  const uniforms={seconds:{value:0},power:{value:0},wave:{value:0},pass:{value:1},fade:{value:1},seat:{value:new T.Vector3(0,10000,0)}};
  uniforms.ornament={value:engraving};
  const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,transparent:true,depthTest:true,depthWrite:false,
    blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,toneMapped:false,forceSinglePass:true,
    vertexShader:`
      attribute vec3 chord;
      uniform float seconds, power, wave,pass;
      varying vec2 coord;
      varying vec3 what;
      varying float life;
      const float tau=6.2831853;
      float rnd(float n){return fract(sin(n*63.378+9.113)*43758.5);}
      vec2 unitAt(float a){return vec2(cos(a),sin(a));}
      ${reachHoverGLSL}
      vec3 strand(vec2 foot,float t,float k,float side,float id,float top){
        float blossom=sin(3.141593*k);
        float a=k*(4.5+.18*sin(t*1.17))+t*1.62+side*3.141593+id*2.31;
        float r=.008+.078*(1.-k)+.073*blossom+.009*sin(t*2.+id);
        vec2 q=foot+unitAt(a)*r;
        return vec3(q.x,mix(.587,top-.477,k),q.y);
      }
      vec3 swag(float from,float u,float t,float phase,float flare){
        float shape=sin(u*3.14159265);
        vec2 p=unitAt(from+u*tau*.25)*(2.0365+shape*(.122+flare*.11));
        return vec3(p.x,.565-shape*(.337-.053*phase-.171*flare)+shape*.016*sin(t*1.48+u*13.),p.y);
      }
      // Widen the ribbon perpendicular to its projected tangent. The
      // envelope keeps its thickness on both sides of the helix.
      vec2 edgeOn(vec3 tangent){
        vec2 q=(modelViewMatrix*vec4(tangent,0.)).xy;
        return vec2(-q.y,q.x)/max(.000001,length(q));
      }
      void main(){
        what=chord;coord=uv;life=1.;
        float kind=chord.x,index=chord.y,t=seconds,k=uv.y;
        float angle=tau*(.125+.25*index);
        vec2 centre=unitAt(angle)*2.03647;
        float h=1.325+lifted(centre,t,power,wave);
        vec2 billboard=vec2(0.);
        vec3 transformed=vec3(0.);
        if(kind<.5){
          coord=uv*3.36;transformed=vec3(coord.x,.155,coord.y);
        }else if(kind<1.5){
          transformed=vec3(centre.x,h,centre.y);
          billboard=uv*vec2(.52,.771)*(1.+.07*power+.09*wave);
        }else if(kind<2.5){
          transformed=vec3(centre.x,.596,centre.y);
          billboard=uv*vec2(.44,.28);
        }else if(kind<3.5){
          transformed=vec3(centre.x,.607,centre.y);
          transformed.xz+=uv*.42;
        }else if(kind<4.5){
          transformed=strand(centre,t,k,chord.z,index,h);
          vec3 slope=strand(centre,t,k+.005,chord.z,index,h)-strand(centre,t,k-.005,chord.z,index,h);
          billboard=edgeOn(slope)*uv.x*(.05+.039*sin(k*3.141593))*(1.+.17*wave);
        }else if(kind<5.5){
          transformed=swag(angle,k,t,power,wave);
          vec3 slope=swag(angle,k+.002,t,power,wave)-swag(angle,k-.002,t,power,wave);
          billboard=edgeOn(slope)*uv.x*(.105+.103*sin(3.141593*k)+.04*wave);
        }else if(kind<6.5){
          float f=fract(rnd(index)+t*(.26+.23*rnd(index+18.)));
          float a=rnd(index+14.)*tau+t*.35+f*.51;
          float r=(1.32+.87*rnd(index+54.))*(1.-.13*f);
          vec2 q=unitAt(a)*r;
          if(mod(index,3.)<1.)q=unitAt(tau*(.125+.25*mod(index,4.)))*2.036+unitAt(a)*(.14+f*.26);
          transformed=vec3(q.x,.186+f*(1.29+.62*power+1.09*wave)*(.66+.62*rnd(index+9.)),q.y);
          life=(.4+.6*sin(t*4.8+index)*sin(t*4.8+index))*sin(f*3.141593);
          billboard=uv*vec2(.033,.055+.039*rnd(index+13.))*(.41+.83*rnd(index+3.))*(1.+wave);
        }else{
          float a=index*2.39996+t*.126;
          float rise=pow(pass,.85), b=rnd(index+99.);
          vec2 at=unitAt(a)*(1.49+.53*b);
          transformed.xz=at;transformed.y=.16+rise*(.41+b*.89);
          billboard=vec2(uv.x*(.061+b*.123),(.5+.5*uv.y)*(1.37+b*2.11));
          life=wave;
        }
        #include <project_vertex>
        gl_Position.xy+=billboard*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      }`,
    fragmentShader:`
      uniform float seconds,power,wave,pass,fade;
      uniform sampler2D ornament;
      varying vec2 coord;
      varying vec3 what;
      varying float life;
      const float tau=6.2831853;
      const vec3 mint=vec3(.079,.935,1.);
      const vec3 ice=vec3(.58,.985,1.);
      const vec3 gold=vec3(1.,.71,.29);
      const vec3 violet=vec3(.58,.29,1.);
      float fold(float a,float count){return abs(fract(a*count/tau+.5)-.5)*tau/count;}
      // The lower strip of the enamel sheet is a monochrome flourish.
      // Sample it with derivatives from before the wrap, so the drawing
      // stays crisp on the seam and does not pull colour from the mouldings.
      float flourish(float along,float across){
        vec2 coords=vec2(along,.165+.113*across);
        float coverage=textureGrad(ornament,vec2(fract(along),coords.y),dFdx(coords),dFdy(coords)).g;
        return sqrt(max(0.,coverage))*(1.-smoothstep(.85,1.,abs(across)));
      }
      float wick(float d,float w){
        float fw=max(.00015,fwidth(d));
        return (1.-smoothstep(w-.57*fw,w+.57*fw,abs(d)))*min(1.,w*1.85/fw);
      }
      float gleam(float f,float w){
        return 1.-smoothstep(0.,w,abs(fract(f+.5)-.5));
      }
      vec4 silk(float k,float x,float strand,float idx,float time,float boost){
        float t=time*(.74+.11*idx);
        bool loop=strand>.5;
        float bend=k*(loop?12.57:8.62)-t*1.3;
        float flutter=sin(bend+.51*sin(7.*k+t));
        float c=.163*flutter+.061*sin(bend*2.7+1.4*t);
        float side=sin(2.*bend-1.4*t);
        float taper=pow(max(0.,sin(k*3.141593)),.65);
        float span=.14+.37*taper+.089*cos(bend-.63);
        float pulse=gleam(k-(loop?.135:.36)*time+.29*idx,.167);
        float pearl=gleam(k-(loop?.135:.36)*time+.29*idx,.014);
        vec3 violetInk=vec3(.47,.15,.94),lagoon=vec3(.025,.66,.91);
        vec3 dye=mix(lagoon,violetInk,loop?.49+.39*flutter:smoothstep(.19,.94,k));
        if(idx>.5&&!loop)dye=mix(dye,vec3(.97,.57,.18),.46);
        float field=exp2(-4.*((x-c)/span)*((x-c)/span));
        float edgeA=wick(x-c-span*.69,.028);
        float edgeB=wick(x-c+span*.61,.019);
        float wire=wick(x-c+.054*sin(bend*1.2),.047);
        float filament=wick(x-.5*cos(k*9.3-t*.71),.014);
        float detail=flourish(loop?k:1.17*k+.23*idx,x-.07*side);
        float dust=gleam(k*(loop?37.:15.)-t*1.07,.176)*wick(x-c-.74*span,.072);
        float veil=exp2(-6.4*x*x);
        float opacity=.12*veil+.36*field+.24*detail+.21*wire;
        vec3 colour=dye*(.095*veil+.42*field+.21*edgeB+.42*filament);
        colour+=mix(vec3(.99,.71,.33),ice,.44+.4*side)*(.26*edgeA+.21*edgeB+.58*dust);
        colour+=mix(dye,ice,.36+.49*pulse)*(.47*wire+.18*pulse*veil);
        colour+=mix(ice,vec3(1.,.82,.51),.42+.45*flutter)*detail*(loop?1.28:.77);
        colour+=vec3(.76,.84,1.)*(.21*pulse+.72*pearl)*exp2(-19.*(x-c)*(x-c));
        float fade=smoothstep(0.,.092,k)*(1.-smoothstep(.895,1.,k))*(loop?.73:.91);
        return vec4(colour*(.87+boost*.5),opacity)*fade;
      }
      void main(){
        float type=what.x,t=seconds,phase=power,boost=wave;
        float amp=(.68+.218*phase+.265*boost)*fade;
        vec2 q=coord;vec3 rgb=vec3(0.);
        float d=length(q),veil=0.;
        if(type<.5){
          float r=d,a=atan(q.y,q.x);
          if(r>3.31||r<1.62)discard;
          float glint=pow(max(.0,cos((a-t*.34)*4.)),16.);
          float pulse=pow(max(.0,cos((a+t*.22)*8.)),22.);
          float scrolling=a/tau-.008*t;
          float jewel=flourish(scrolling*8.+.5,(r-2.199)*6.35);
          float soft=exp(-abs(r-2.199)*16.);
          float loops=wick(r-2.199-.043*sin(a*8.-t*.39),.0034)+wick(r-2.198+.043*sin(a*8.-t*.39),.003);
          float tick=fold(a,64.)*r;
          float cuts=wick(tick,.009)*wick(r-1.836,.018+.026*step(.65,cos(a*16.)));
          float band=wick(r-1.75,.009)+wick(r-1.731,.0025);
          float wisps=wick(r-2.297,.003)*(.5+.5*cos(8.*a+t*.29));
          vec3 enamel=mix(vec3(.02,.59,.72),violet,.5+.42*sin(4.*a+t*.38));
          rgb=enamel*soft*(.15+.27*glint)+ice*loops*(.18+.17*glint);
          rgb+=mix(ice,vec3(1.,.73,.27),.37+.27*sin(4.*a-.31*t))*jewel*(1.08+.52*glint);
          rgb+=mint*(.32+.26*phase+.17*glint)*band+gold*(.29+.25*glint)*cuts;
          rgb+=ice*wisps*.43+mint*exp(-abs(r-1.745)*18.)*(.043+.23*pulse);
          rgb+=mix(ice,gold,boost)*wick(r-(1.63+1.47*pass),.014)*boost*.632;
          rgb+=enamel*exp(-abs(r-3.09*pass)*9.)*boost*.37;
          veil=.24*soft+.55*jewel+.15*loops;
        }else if(type<2.5){
          float glint=.19+.46*pow(max(0.,sin(t*1.84+what.y*1.46)),5.);
          if(type<1.5){
            float haze=exp(-dot(q*vec2(1.,.69),q*vec2(1.,.69))*6.2);
            rgb=mix(violet,ice,.08+glint*.32)*haze*(.28+.15*phase);
            vec2 p=abs(q-vec2(.0,.57));
            rgb+=vec3(.73,.55,1.)*(exp(-p.y*118.-p.x*9.)+exp(-p.x*170.-p.y*7.))*glint;
          }else{
            rgb=mint*(.25+.069*phase)*exp(-d*d*6.7);
            rgb+=gold*exp(-abs(q.y)*32.-abs(q.x)*6.3)*glint*.7;
          }
          rgb*=1.-smoothstep(.74,1.,d);
        }else if(type<3.5){
          float a=atan(q.x,q.y);
          float petal=.26+.088*cos(8.*a-t*.8);
          float stroke=wick(d-petal,.008)+wick(d-.409,.008);
          rgb=ice*stroke*.41+mint*exp(-d*d*16.)*.181;
          rgb+=gold*wick(d-.474,.007)*(.46+.39*cos(16.*a+t));
        }else if(type<5.5){
          vec4 braid=silk(q.y,q.x,type-4.,what.z,t,boost);
          rgb=braid.rgb;veil=braid.w;
        }else if(type<6.5){
          vec2 p=abs(q);
          float b=exp(-d*d*6.7)*.31+pow(max(0.,1.-p.x-p.y),3.)*.38;
          b+=(exp(-p.x*18.-p.y*3.9)+exp(-p.y*19.-p.x*3.6))*.87;
          rgb=(mod(what.y,5.)<1.?gold:mod(what.y,3.)<1.?vec3(.72,.44,1.):ice)*b;
        }else{
          float k=q.y*.5+.5;
          vec4 plume=silk(k,q.x,.15,what.y,t*1.63,boost);
          rgb=plume.rgb*(1.-k)*.94;veil=plume.a*(1.-k)*.69;
        }
        gl_FragColor=vec4(rgb*amp*life,clamp(veil*amp*life,0.,.92));
      }`
  });
  const fx=new T.Mesh(geo,mat);
  fx.name="晶台 · 对晶共鸣";fx.renderOrder=7;fx.visible=false;root.add(fx);
  let prior=-1,nearby=-1,start=-99;
  function update(p,t,dt,overview){
    uniforms.seconds.value=t;
    let best=25*25,slot=-1;
    if(!overview)for(let i=0;i<pads.length;i++){
      const [x,y,z]=pads[i];if(Math.abs(p.y-y)>2.65)continue;
      const d=(p.x-x)**2+(p.z-z)**2;
      if(d<best){slot=i;best=d}
    }
    if(slot>=0&&prior>=0&&slot!==prior&&best<1.5&&Math.abs(pads[slot][1]-pads[prior][1])>3.4)start=t;
    prior=best<4.25?slot:-1;
    fx.visible=slot>=0;
    if(slot<0){nearby=-1;uniforms.power.value=uniforms.wave.value=0;uniforms.seat.value.set(0,10000,0);return}
    fx.position.fromArray(pads[slot]);uniforms.seat.value.copy(fx.position);
    const proximity=Math.max(0,Math.min(1,(5.6-Math.sqrt(best))*.27));
    uniforms.fade.value=Math.min(1,(25-Math.sqrt(best))*.16);
    const amp=uniforms.power;if(nearby!==slot)amp.value=proximity;
    amp.value+=(proximity-amp.value)*(1-Math.exp(-dt*6));nearby=slot;
    const f=uniforms.pass.value=Math.max(0,Math.min(1,(t-start)/1.18));
    uniforms.wave.value=Math.sin(Math.PI*Math.sqrt(f))**2;
  }
  return {uniforms,update};
}

// Frame-local copy for all crystals in the same WebGL view. A dense group
// has exactly the same copy budget as one prism. No second scene render.
const GrandeMinerals=(()=>{
  const frames=new WeakMap(),textures=new WeakMap();
  function grain(T,assets){
    let job=textures.get(assets);
    if(!job){
      job=(async()=>{
        const encoded=await assets.script("./coast/assets/reaches/mineral.js?v=1",{field:"mineral",timeout:30000});
        const data=assets.blob([assets.base64(encoded)],"image/webp");
        const map=await assets.withURL(data,url=>new T.TextureLoader().loadAsync(url));
        map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
        return map;
      })().catch(error=>{textures.delete(assets);throw error});
      textures.set(assets,job);
    }
    return job;
  }
  function refraction(T,m,light){
    const sample={value:null},windowUV={value:new T.Vector4(0,0,1,1)},bend={value:0};
    if(!light){
      const before=m.onBeforeRender;
      m.onBeforeRender=function(renderer,...args){
        before.call(this,renderer,...args);
        bend.value=0;
        if(renderer.getRenderTarget()||!renderer.copyFramebufferToTexture)return;
        const gl=renderer.info.render;
        let f=frames.get(renderer);
        if(!f){
          f={frame:-1,size:new T.Vector2(),origin:new T.Vector2(),map:null};
          frames.set(renderer,f)
        }
        if(f.frame!==gl.frame){
          renderer.getDrawingBufferSize(f.size);
          const W=f.size.x,H=f.size.y,w=Math.min(1344,W),h=Math.min(864,H);
          if(w<96||h<96)return;
          if(!f.map||f.map.image.width!==w||f.map.image.height!==h){
            f.map?.dispose();
            f.map=new T.FramebufferTexture(w,h);
            f.map.minFilter=f.map.magFilter=T.LinearFilter;
          }
          f.origin.set((W-w)>>1,(H-h)>>1);
          // Three may skip the texture bind when slot zero already holds
          // this target. The copy still uses the active slot, which a prior
          // draw can leave on an atlas, a shadow texture or a bone texture.
          renderer.state.activeTexture(renderer.getContext().TEXTURE0);
          renderer.copyFramebufferToTexture(f.map,f.origin);
          f.frame=gl.frame;
        }
        sample.value=f.map;
        windowUV.value.set(f.origin.x,f.origin.y,f.map.image.width,f.map.image.height);
        bend.value=Math.min(4,Math.max(1.3,f.size.y*.00245));
      }
    }
    return {underlay:sample,crop:windowUV,bend};
  }
  const pass=`
    // The default framebuffer does not expose depth as a texture. Reject
    // large colour jumps so characters do not bleed into the next facet.
    void transmit(inout vec4 pixel,vec3 absorption,float amount,vec2 deflection){
      vec2 at=gl_FragCoord.xy-crop.xy;
      float k=0.;
      if(bend>0.){
        vec2 guard=min(at,crop.zw-at);
        k=smoothstep(3.*bend+1.,3.*bend+34.,min(guard.x,guard.y));
        if(k>0.){
          vec3 a=texture2D(underlay,at/crop.zw).rgb;
          vec3 b=texture2D(underlay,(at+deflection*bend)/crop.zw).rgb;
          vec3 back=mix(b,a,smoothstep(.47,.89,length(b-a)));
          vec3 radiation=pow(back,vec3(2.2))*absorption;
          vec3 body=pow(max(pixel.rgb,vec3(0.)),vec3(2.2));
          pixel.rgb=pow(mix(body,radiation,amount*k),vec3(1./2.2));
        }
      }
      pixel.a*=1.-amount*(1.-k);
    }
  `;
  // Imported scans retain their painted albedo. The caller supplies a mask
  // for the mineral surface only and leaves all rig, fade and hit logic intact.
  function inlay(T,material,light,mask,cache,dye){
    const old=material.onBeforeCompile,tag=material.customProgramCacheKey;
    const sampler=refraction(T,material,light);
    // The harvested crystals share one shader. Each prism keeps the same
    // body colour before and after the mineral inclusions finish loading.
    const raw=cache==="harvest";
    if(raw){
      sampler.harvestDye={value:dye};
      sampler.mineralVein={value:null};sampler.veinReady={value:0};
      grain(T,CoastPlatform.browser.assets).then(map=>{
        sampler.mineralVein.value=map;sampler.veinReady.value=1;
      }).catch(()=>{}); // Keep vertex shading if a streamed map is missing.
    }
    const name=String(tag.call(material));
    material.customProgramCacheKey=()=>"mineral-"+cache+":"+name;
    // Transmitted alpha must blend once. Keep the sight mask on its
    // dithered path even on MSAA hardware.
    material.transparent=true;material.forceSinglePass=true;material.alphaToCoverage=false;
    material.onBeforeCompile=function(shader,renderer){
      old.call(this,shader,renderer);
      Object.assign(shader.uniforms,sampler);
      if(raw){
        const uv="varying vec2 cutFace;\n";
        shader.vertexShader=uv+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ncutFace=uv;");
        shader.fragmentShader=uv+"uniform sampler2D mineralVein;uniform float veinReady;uniform vec3 harvestDye;\n"+shader.fragmentShader;
      }
      shader.fragmentShader="uniform sampler2D underlay;uniform vec4 crop;uniform float bend;\n"+pass+shader.fragmentShader.replace("#include <opaque_fragment>",`
        float crystalMask=clamp(${mask},0.,1.);
        float crystalAmount=0.;
        vec3 crystalAbsorption=vec3(1.);
        if(crystalMask>.001){
          vec3 paintRGB=max(diffuseColor.rgb,vec3(.0001));
          float peak=max(paintRGB.r,max(paintRGB.g,paintRGB.b));
          vec3 hue=paintRGB/peak;
          vec3 V=normalize(vViewPosition);
          float grazing=1.-clamp(dot(normal,V),0.,1.);
          vec3 dir=inverseTransformDirection(reflect(-V,normal),viewMatrix);
          float catchLight=pow(max(0.,dot(dir,normalize(vec3(.46,.82,-.31)))),17.);
          float pane=smoothstep(.01,.145,dir.y)*(.26+.74*pow(max(0.,cos(12.*dir.x+2.*dir.z)),3.));
          float side=pow(grazing,1.8);
          float strength=crystalMask*mix(.59,1.,smoothstep(.02,.67,peak));
          crystalAmount=.56*(.24+.58*side+.12*smoothstep(.28,.87,peak))*strength;
          crystalAbsorption=mix(vec3(.48),vec3(.94),sqrt(hue));
          vec3 skin=outgoingLight*(.77+.21*normal.y)/(.99+.24*peak);
          vec3 glint=mix(hue,vec3(1.),.55)*(.14*pane+.85*catchLight+.18*side);
          ${raw?`
            vec3 tint=harvestDye;
            vec2 sideUV=vec2(hidePoint.x+.74*hidePoint.z,hidePoint.y-.21*hidePoint.z);
            vec2 uvA=fract(sideUV*vec2(.58,.38)+.5);
            vec2 uvB=fract(vec2(sideUV.x-.28*sideUV.y,sideUV.y)*.684+dir.xy*.095);
            float chips=texture2D(mineralVein,uvA).b;
            float inner=texture2D(mineralVein,uvB).b;
            // Use the existing rest-space grain for unloaded or offline cuts.
            float vein=mix(.42+.18*patina+.13*tooth,.64*chips+.48*inner,veinReady);
            float sheen=pow(max(0.,1.-abs(dot(dir,normalize(vec3(.48,.72,-.31)))-.47)*5.6),3.);
            float growth=smoothstep(.06,1.22,hidePoint.y);
            vec3 depthColour=mix(tint*tint,tint,.27+.73*growth);
            float fleckLight=smoothstep(.56,.91,vein);
            // The six faces have separate UVs. Reflect an internal plane
            // against each cut, with narrow highlights where facets meet.
            vec2 aa=clamp(fwidth(cutFace),vec2(.001),vec2(.09,.045));
            float rimCut=min(cutFace.x,1.-cutFace.x);
            float ridge=1.-smoothstep(.003,.018+aa.x,rimCut);
            float girdle=1.-smoothstep(.001,.004+aa.y,abs(cutFace.y-.81));
            float plane=cutFace.y+.42*cutFace.x+.18*dir.x+.24*dir.y+.029*inner*veinReady;
            float fold=smoothstep(.56-aa.y,.57+aa.y,plane);
            float slice=fold*(1.-smoothstep(.58,.84,plane));
            float apex=smoothstep(.79,.84,cutFace.y);
            float edgeLight=max(ridge*(.39+.55*pane),girdle*(.29+.62*sheen));
            skin=skin*(.22+.57*vein+.13*fold)+depthColour*(.055+.29*vein+.10*sheen+.09*growth+.19*slice);
            glint+=mix(tint,vec3(1.),.29)*(.14*side+.18*sheen+.16*fleckLight+.12*slice);
            glint+=mix(tint,vec3(1.),.69)*(.37*edgeLight+.13*apex*pane);
            crystalAbsorption=mix(vec3(.34),vec3(.98),tint);
            strength=crystalMask;
          `:""}
          outgoingLight=mix(outgoingLight,skin+glint+.09*paintRGB,strength);
        }
        #include <opaque_fragment>
      `).replace("#include <colorspace_fragment>",`
        #include <colorspace_fragment>
        if(crystalAmount>0.)transmit(gl_FragColor,crystalAbsorption,crystalAmount,normal.xy);
      `);
    };
  }
  return {refraction,grain,pass,inlay};
})();


// The six lower stones in each academy cradle share an exported cut. Keep
// their original seams, grain UVs and local optical coordinates. The rings
// grow at different angles; a few have a second, smaller intergrown crystal.
function academyQuartz(T,g,stones,seat){
  const twins=stones.filter((s,i)=>(i+seat)%3===0);
  const start=g.attributes.position.count,old=g.index.array,paired=new Map();
  for(const {indices} of twins)for(const i of indices)paired.set(i,start+paired.size);
  for(const [k,a] of Object.entries(g.attributes)){
    const n=a.itemSize,b=new a.array.constructor((start+paired.size)*n);
    b.set(a.array);
    for(const [from,to] of paired)b.set(a.array.subarray(from*n,from*n+n),to*n);
    g.setAttribute(k,new T.BufferAttribute(b,n,a.normalized));
  }
  const added=[];
  for(let i=0;i<old.length;i+=3)if(paired.has(old[i]))
    added.push(paired.get(old[i]),paired.get(old[i+1]),paired.get(old[i+2]));
  g.setIndex(new T.BufferAttribute(new Uint16Array([...old,...added]),1));
  const {position:p,normal,crystalPoint:point}=g.attributes;
  const {sin,cos,atan2}=Math;
  const center=new T.Vector3();
  for(const s of stones)center.add(s.base);
  center.divideScalar(stones.length);
  for(const [i,{indices,base,height,radius}] of stones.entries()){
    const small=height<2,phase=i*2.4+seat*1.67+(small?.85:0);
    const az=atan2(base.z-center.z,base.x-center.x),c=cos(az),s=sin(az);
    const width=.91+.09*cos(phase),twist=.44*sin(phase*3);
    const lift=small?.018:.28+.155*cos(phase*1.7);
    const span=small?.983+.132*sin(phase):.976+.103*sin(phase);
    const side=cos(phase*2)>0?1:-1;
    function shape(j,twin){
      const u=(p.getX(j)-base.x)/radius,v=(p.getZ(j)-base.z)/radius;
      const h=(p.getY(j)-base.y)/height,theta=atan2(v,u);
      const band=h<.1?0:h<.4?1:h<.71?2:h<.9?3:4;
      const slope=sin(theta+phase),chip=cos(theta*2+phase*1.45);
      // Slant the growth planes and leave both tips off the centre line.
      let y=band===0?0:band===1?.237+.081*slope+.047*chip:
        band===2?.625+.073*chip-.064*slope:band===3?.78+.054*chip-.06*slope:1;
      const scale=width*(1+.075*slope-.084*chip)*(band===3?.79+.12*slope:1);
      const dx=scale*(u*cos(twist)-v*sin(twist)),dz=scale*(v*cos(twist)+u*sin(twist));
      let along=dx*c+dz*s,across=-dx*s+dz*c;
      along+=.21*y*cos(phase*3);
      across+=sin(phase+.46)*(.33*y+(band===4?.32:0))-(band===0?.16*side:0);
      if(twin){
        along=.38*along+.35;
        across=.39*across+side*(.32+y*.99);
        y=.155+y*(.51+.09*sin(phase*2));
      }
      p.setXYZ(j,base.x+radius*(c*along-s*across),base.y+lift+height*y*span,
        base.z+radius*(s*along+c*across));
      point.setW(j,2.27+.15*cos(phase+(twin?1.8:0)));
    }
    for(const j of indices){
      shape(j,false);
      if(paired.has(j))shape(paired.get(j),true);
    }
  }
  // Rebuild only the changed flat faces. The purple core and the upper
  // suspended assembly are in the same buffer and keep their baked normals.
  if(normal){
    const temp=new T.BufferGeometry();
    temp.setAttribute("position",p);temp.setIndex(g.index);temp.computeVertexNormals();
    const n=temp.attributes.normal;
    for(let j=0;j<p.count;j++)if(point.getW(j)>2.1&&point.getW(j)<2.5)
      normal.setXYZ(j,n.getX(j),n.getY(j),n.getZ(j));
  }
  g.computeBoundingSphere();
  if(g.boundingBox)g.computeBoundingBox();
  return twins.length;
}

// The Blender exporter duplicates vertices at flat normals and UV seams. Weld
// positions only in this lookup, retaining the shaded vertices and index order.
// Each cut has two tips, three rings of six points and 36 triangles. In particular
// the pink salt prisms share their material with the canvas under the trays.
function reachCutFrames(T,id,key,g,paint){
  const mineral=paint==="gem";
  const mixed=paint==="paint"&&(key==="_salt"||key==="Interior.salt"||key==="Forecourt"&&(id==="salt"||id==="wood"));
  if(!(mineral||mixed)||key==="Tide.Run"||key==="Resonance")return false;
  const pos=g.attributes.position,uv=g.attributes.uv,idx=g.index.array;
  const parent=new Uint16Array(pos.count),points=new Map();
  function find(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i;
  }
  for(let i=0;i<pos.count;i++){
    const p=pos.getX(i)+","+pos.getY(i)+","+pos.getZ(i);
    if(!points.has(p))points.set(p,i);
    parent[i]=points.get(p)
  }
  for(let i=0;i<idx.length;i+=3){
    const first=find(idx[i]);
    parent[find(idx[i+1])]=first;
    parent[find(idx[i+2])]=first
  }
  const pieces=new Map();
  for(const j of points.values()){
    const group=find(j);if(!pieces.has(group))pieces.set(group,{nodes:[],indices:[],tris:0});
    pieces.get(group).nodes.push(j)
  }
  for(let j=0;j<pos.count;j++)pieces.get(find(j)).indices.push(j);
  for(let j=0;j<idx.length;j+=3)pieces.get(find(idx[j])).tris++;
  const coords=new T.BufferAttribute(new Float32Array(4*pos.count),4);
  const axes=new T.BufferAttribute(new Float32Array(4*pos.count),4);
  const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),v=new T.Vector3(),base=new T.Vector3();
  const basis=new T.Matrix4(),turn=new T.Quaternion(),count=[0,0,0,0,0,0];
  const cradle=id==="plorant"&&/^(Cradle|Locks)\.[0-3]$/.test(key),stones=[];
  for(const {nodes,indices,tris} of pieces.values()){
    let type;
    if(nodes.length===20&&tris===36){
      type=mixed?(id==="wood"?4:3):(key==="_pad"||uv.getX(nodes[0])<.25?1:2);
      let bot=nodes[0],top=nodes[0];
      for(const i of nodes){
        if(pos.getY(i)<pos.getY(bot))bot=i;
        if(pos.getY(i)>pos.getY(top))top=i;
      }
      base.fromBufferAttribute(pos,bot);
      y.fromBufferAttribute(pos,top).sub(base);
      const height=y.length();if(height<.0001)continue;
      y.divideScalar(height);
      // Keep the round's own orientation, including the two tilted flanking shards.
      const flank=nodes.find(i=>i!==bot&&i!==top);
      x.fromBufferAttribute(pos,flank).sub(base);
      const lift=x.dot(y);
      x.addScaledVector(y,-lift);
      const radius=x.length()/(lift<height*.5?.98:lift>height*.71?.93:1);
      if(cradle&&type===2&&base.y< -35&&(height<1.36||height>3.9&&height<4.1))
        stones.push({indices,base:base.clone(),height,radius});
      x.normalize().applyAxisAngle(y,Math.PI/6-.14);
      z.crossVectors(x,y);
      turn.setFromRotationMatrix(basis.makeBasis(x,y,z)).invert();
      for(const j of indices){
        v.fromBufferAttribute(pos,j).sub(base).applyQuaternion(turn);
        coords.setXYZW(j,v.x*.205/radius,.79+v.y*.67/height,v.z*.205/radius,type);
        axes.setXYZW(j,turn.x,turn.y,turn.z,turn.w);
      }
    }else if(mineral&&["Landmark","_crystal","_star","_salt","_shell","Jellyfish.Lamps"].includes(key)){
      // Round cabochons and the four blades of the pendant need their own
      // projection. They are not six-sided cuts.
      type=5;base.set(0,0,0);
      for(const j of nodes)base.add(v.fromBufferAttribute(pos,j));
      base.multiplyScalar(1/nodes.length);
      let r=.0001;
      for(const j of nodes)r=Math.max(r,v.fromBufferAttribute(pos,j).distanceTo(base));
      for(const j of indices){
        v.fromBufferAttribute(pos,j).sub(base).multiplyScalar(.19/r);
        coords.setXYZW(j,v.x,1.125+v.y,v.z,type);axes.setXYZW(j,0,0,0,1)
      }
    }else continue;
    count[type]++;
  }
  if(!count.some(Boolean))return false;
  g.setAttribute("crystalFrame",axes);g.setAttribute("crystalPoint",coords);
  if(stones.length===6)count[2]+=academyQuartz(T,g,stones,Number(key.at(-1)));
  g.userData.crystalCuts=count.slice(1);
  return true;
}


function reachCrystalMaterial(T,light,source,key,amethyst,uniforms){
  const stoneMotion=`
    float floatY(vec2 v, float t){
      return .068*sin(t*2.07+dot(sign(v),vec2(.68,.81)));
    }
  `;
    const pad=key==="_pad";
    const m=source.clone();
    if(pad)m.defines={...m.defines,TRANSIT:1};
    m.name=pad?"南庭 · 透光晶座":"透光晶体";
    m.transparent=true;m.depthWrite=true;m.forceSinglePass=true;
    m.roughness=.30;m.metalness=0;m.emissive.set(0);m.emissiveMap=null;
    const sampler=GrandeMinerals.refraction(T,m,light);
    m.customProgramCacheKey=()=>"v03-facet-"+(pad?"pad":"group");
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,uniforms,sampler,{mineral:{value:amethyst}});
      const vary="varying vec3 gemPos,facet,incoming; varying float station,ore;\n";
      s.vertexShader=vary+`
        uniform float seconds,power,wave;
        uniform vec3 seat;
        attribute vec4 crystalFrame,crystalPoint;
        vec3 oriented(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
      `+stoneMotion+s.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        ore=crystalPoint.w;
        gemPos=ore>.5?crystalPoint.xyz:position;
        facet=oriented(normal,crystalFrame);
        station=0.;
        #if defined(USE_INSTANCING) && defined(TRANSIT)
          station=1.-step(.15,distance(instanceMatrix[3].xyz,seat));
          if(ore>.5)transformed.y+=floatY(position.xz,seconds)+station*(power+.9*wave)*.087;
        #endif
      `).replace("#include <project_vertex>",`
        #include <project_vertex>
        mat3 toEye=mat3(modelViewMatrix);
        #ifdef USE_INSTANCING
          toEye=toEye*mat3(instanceMatrix);
        #endif
        vec3 scale2=vec3(dot(toEye[0],toEye[0]),dot(toEye[1],toEye[1]),dot(toEye[2],toEye[2]));
        vec3 eyeRay=(isOrthographic?vec3(0.,0.,-1.):mvPosition.xyz)*toEye/max(scale2,vec3(.00001));
        incoming=oriented(eyeRay,crystalFrame);
      `);
      s.fragmentShader=vary+'uniform sampler2D underlay;uniform vec4 crop;uniform float bend;\n'+GrandeMinerals.pass+`
        uniform float seconds,power,wave;
        uniform sampler2D mineral;
        vec3 stoneHue(){
          if(ore<1.5)return vec3(.54,.115,.93);
          if(ore<2.5||ore>4.5)return vec3(.019,.83,.90);
          if(ore<3.5)return vec3(1.,.235,.31);
          return vec3(.82,.94,.88);
        }
        vec3 grainColour(vec3 dye,vec3 src){
          if(ore<1.5)return src;
          float val=src.b;
          return mix(dye,vec3(1.),.14*smoothstep(.24,.72,val))*val;
        }

        // Find the exit face of the six-sided cut exported by Blender. Planes
        // are in local metres, so a sliver transmits more than the deep centre.
        void testPlane(inout vec4 hit,vec3 p,vec3 ray,vec3 axis,float limit){
          float forward=dot(ray,axis);
          float len=(limit-dot(p,axis))/max(forward,.0001);
          if(forward>.0001&&len>.0001&&len<hit.w)hit=vec4(axis,len);
        }
        vec4 exitFace(vec3 p,vec3 ray){
          vec2 b=vec2(.990216,-.139543);
          vec4 hit=vec4(0.,-1.,0.,2.);
          for(int i=0;i<6;i++){
            testPlane(hit,p,ray,vec3(b.x,-.9618,b.y),0.);
            testPlane(hit,p,ray,vec3(b.x,-.0129,b.y),.17165);
            testPlane(hit,p,ray,vec3(b.x,.3091,b.y),.31836);
            testPlane(hit,p,ray,vec3(b.x,.9478,b.y),.63504);
            b=mat2(.5,.8660254,-.8660254,.5)*b;
          }
          return vec4(normalize(hit.xyz),hit.w);
        }
        float band(float v,float w){return 1.-smoothstep(w,w+max(fwidth(v),.0015),abs(v));}
      `+s.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        bool prism=ore>.5; vec3 dye=stoneHue();
        float charge=station*(.72*power+wave);
        vec3 echo=vec3(0.);vec2 shiftUV=vec2(0.);float glass=0.,trim=0.,tip=0.,white=0.;
        vec3 graded=vec3(0.);
        if(prism){
          if(!gl_FrontFacing&&ore<4.5)discard;
          vec2 q=gemPos.xz;
          vec2 dir=facet.xz/max(.00001,length(facet.xz));
          float u=dot(q,vec2(-dir.y,dir.x)),h=clamp((gemPos.y-.79)/.67,0.,1.);
          // Metric face projection. Preserve the golem's mineral grain, without
          // extending the floor atlas's horizontal stripes up the crystal.
          vec2 st=vec2(u*2.72+.5,.05+h*.88)+vec2(dir.x,-dir.y)*.105;
          bool rough=ore>2.1&&ore<2.5;
          float seed=(ore-2.27)*3.1;
          if(rough)st=vec2(.5)+.76*(st-.5)+vec2(.22*seed-.17*(h-.5),.16*seed);
          vec3 src=grainColour(dye,texture2D(mineral,st).rgb)*vec3(.92,.82,.94);
          float peak=max(.0001,max(src.r,max(src.g,src.b)));
          float sat=(peak-min(src.r,min(src.g,src.b)))/peak;
          white=smoothstep(.24,.82,peak)*(1.-smoothstep(.16,.52,sat));
          float val=pow(peak,1.07)*.74/(1.+.64*peak);
          graded=mix(src/peak,dye,.4+.48*white)*val;
          float body=.95+.48*dot(dir,vec2(.81,.59))+.17*facet.y;
          diffuseColor.rgb=graded*body;
          vec3 at=vec3(q.x,gemPos.y-.79,q.y);
          vec3 refracted=refract(normalize(incoming),normalize(facet),1./1.54);
          vec4 farSide=ore<4.5?exitFace(at,refracted):vec4(-normalize(facet),.32);
          vec3 exitPoint=at+farSide.w*refracted;
          vec3 bounce=reflect(refracted,farSide.xyz);
          float dense=smoothstep(.10,.51,farSide.w);
          float across=abs(dot(refracted,farSide.xyz));
          float internal=1.-smoothstep(.70,.82,across);
          shiftUV=vec2(farSide.z,farSide.y)*1.38;
          vec2 insideUV=.50+vec2(.72*exitPoint.x+.68*exitPoint.z-.28*exitPoint.y,exitPoint.y-.302+.23*exitPoint.x)*1.28;
          vec3 veils=grainColour(dye,texture2D(mineral,insideUV).rgb);
          // A second image of the mineral seams is visible across the back
          // planes. Only the light entering by the plinth rises with charge.
          float caustic=pow(max(0.,dot(bounce,normalize(vec3(.28,-.93,.25)))),6.);
          float skyThrough=pow(max(0.,dot(bounce,normalize(vec3(.5,.78,-.56)))),9.);
          float interior=.41+.51*dot(farSide.xz,vec2(.73,-.57))-.32*farSide.y;
          echo=veils*(.22+1.54*internal+1.08*(1.-dense))*max(.08,interior)*vec3(.83,.56,1.);
          // Reflected highlight of the clear sloping bevels.
          float wedge=abs(dot(bounce,normalize(vec3(-.56,.40,.72))));
          echo+=vec3(.28,.23,.66)*(.72+.24*charge)*pow(max(0.,1.-abs(wedge-.54)*8.),3.)*(1.-dense*.68);
          echo+=vec3(.24,.45,.89)*caustic*(.36+.39*charge);
          echo+=vec3(.78,.63,1.)*skyThrough*.51;
          echo+=vec3(.084,.014,.181)*max(0.,1.-dense)*(.59+.38*charge);
          diffuseColor.rgb*=.47+.83*interior;
          glass=.32*(1.-dense)+.13*abs(farSide.y);

          tip=smoothstep(.70,.98,abs(2.*h-1.));
          float section=min(1.,min(h/.27,(1.-h)/.26));
          trim=band(.101*section-abs(u),.0008)*.54;
          trim=max(trim,max(band(h-.27,.0009),band(h-.74,.0009)));
          trim=max(trim,.18*band(h-.68,.0008));
          trim*=ore<4.5?.14+.55*abs(2.*interior-.55):0.;
          if(rough){
            // Slivers of the existing mineral sheet behind the front faces.
            // Avoid projecting the old horizontal girdle over the new facets.
            float seam=h+.71*u+.35*exitPoint.z+.092*seed+.035*veils.b;
            float fleck=band(seam-.41,.006)+.36*band(seam-.44,.002);
            float cloud=smoothstep(.08,.38,veils.b)*smoothstep(.55,.98,1.-abs(seam-.56));
            echo+=vec3(.075,.27,.36)*(cloud+.39*fleck)*(.22+.66*internal+.24*skyThrough);
            echo+=.23*vec3(.75,.93,1.)*skyThrough;
            diffuseColor.rgb*=vec3(.81,1.+seed*.3,1.08-seed*.14);
            trim=0.;
          }
        }
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        if(prism)roughnessFactor=.30+white*.08;
      `).replace("#include <opaque_fragment>",`
        float pulse=.5+.5*sin(2.4*seconds+length(gemPos.xz)*3.7);
        if(prism){
          vec3 V=normalize(vViewPosition);
          float f=1.-clamp(dot(normal,V),0.,1.);
          float edge=pow(f,4.);
          float thin=pow(f,1.8);
          float root=1.-smoothstep(.787,.934,gemPos.y);
          glass=clamp(.58*(.24+.58*thin+.12*tip)+.45*glass,0.,.70)*(1.-root*.47);
          vec3 reflected=inverseTransformDirection(reflect(-V,normal),viewMatrix);
          float glint=pow(max(0.,dot(reflected,normalize(vec3(.46,.82,-.31)))),16.);
          float skylight=smoothstep(.02,.12,reflected.y)*(.27+.73*pow(max(0.,cos(12.*reflected.x+2.*reflected.z)),3.));
          if(ore>1.5)echo=dye*(.71*max(echo.r,max(echo.g,echo.b))+.036)+.21*echo;
          outgoingLight=outgoingLight*(1.-.24*root)+echo;
          outgoingLight+=dye*.49*edge*.12;
          outgoingLight+=vec3(.41,.40,.78)*(.087*skylight+.84*glint+.25*edge);
          outgoingLight+=mix(dye,vec3(1.),.23)*trim*(.47+.39*pulse+.49*charge);
          outgoingLight+=mix(dye,vec3(.18,.38,.83),.33)*(tip*.08+.019*charge);
        }else{
          #ifdef TRANSIT
            outgoingLight=vec3(.012,.18,.19)*(.57+.15*pulse+charge*.24)+.13*diffuseColor.rgb;
          #endif
        }
        #include <opaque_fragment>
      `).replace("#include <colorspace_fragment>",`
        #include <colorspace_fragment>
        if(prism){
          vec3 absorption=ore<1.5?vec3(.78,.51,.94):mix(vec3(.42),vec3(.93),sqrt(dye));
          transmit(gl_FragColor,absorption,glass,normal.xy+shiftUV);
        }
      `);
    };
    return m;
  }



// The polished stone and the raised metal, mother-of-pearl and coloured
// inlays are coplanar in UV space. They have different optical responses.
function reachPietra(T,paints,u,light){
  for(const name of ["marble","inlay"]){
    const m=paints[name];if(!m)continue;
    const seal=name==="inlay";
    m.roughness=seal?.29:.5;
    if(seal)m.addEventListener("dispose",()=>m.map.dispose());
    else if(m.map.wrapS!==T.RepeatWrapping){
      m.map.wrapS=m.map.wrapT=T.RepeatWrapping;m.map.needsUpdate=true;
    }
    m.bumpMap=m.map;m.bumpScale=seal?.00185:.0036;
    m.customProgramCacheKey=()=>"iris-"+name;
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{seat:u.seat,attuned:u.power,arrival:u.wave,seconds:u.seconds});
      s.vertexShader="varying vec3 stonePoint;varying vec3 padOrigin;\n"+s.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        stonePoint=position;
        padOrigin=vec3(0.);
        #ifdef USE_INSTANCING
          padOrigin=instanceMatrix[3].xyz;
        #endif
      `);
      // One coordinate frame across the landing, even when the exporter
      // has split its triangles into different UV islands or floor pieces.
      if(!seal)s.vertexShader=s.vertexShader.replace("#include <uv_vertex>",`
        #include <uv_vertex>
        vMapUv=(position.xz+.61)/3.66;
        #ifdef USE_BUMPMAP
          vBumpMapUv=vMapUv;
        #endif
      `);
      s.fragmentShader="uniform vec3 seat;uniform float attuned,arrival,seconds;varying vec3 stonePoint,padOrigin;\n"+
      s.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        vec3 pigment=diffuseColor.rgb;
        float vein=min(1.,length(pigment)*1.35);
        ${seal?`
          float plate=1.-smoothstep(1.619,1.621,length(stonePoint.xz));
          float gilt=smoothstep(.02,.19,pigment.r-pigment.b)*smoothstep(.024,.17,pigment.g);
          float jade=smoothstep(.012,.128,min(pigment.g,pigment.b)-pigment.r);
          float lilac=smoothstep(.025,.21,pigment.b-pigment.g)*smoothstep(.012,.17,pigment.r);
          float inset=max(lilac,jade);
          diffuseColor.rgb*=.88;
        `:`
          vec2 joints=(stonePoint.xz+.61)/1.22;
          vec2 width=max(vec2(.00025),fwidth(joints));
          vec2 distToEdge=.5-abs(fract(joints)-.5);
          // Thin, softly chamfered edges with coverage in screen pixels.
          vec2 lines=(1.-smoothstep(vec2(.0021),.0021+width,distToEdge))*min(vec2(1.),.007/width);
          float grout=max(lines.x,lines.y);
          vec2 slope=(1.-smoothstep(vec2(.005),.012+width,distToEdge))*min(vec2(1.),.015/width);
          float bevel=dot(slope*sign(.5-fract(joints)),vec2(.74,.48));
          vec2 block=floor(joints);
          float variation=fract(dot(fract(block*vec2(.1031,.0973)),fract(block.yx*vec2(4.08,8.21)))*38.67);
          vec3 stone=(pigment-.44)*1.19+.44;
          stone*=mix(vec3(.74,.726,.748),vec3(.804,.824,.875),variation);
          diffuseColor.rgb=stone*max(.2,1.+bevel*.28-.64*grout);
        `}
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=${seal?"clamp(.31-.134*gilt-.108*inset+.046*(1.-vein),.16,.47)":".39+.33*grout+.065*variation"};
      `).replace("#include <metalnessmap_fragment>",`
        #include <metalnessmap_fragment>
        ${seal?"metalnessFactor=.028+.38*gilt;":""}
      `).replace("#include <opaque_fragment>",`
        vec3 eye=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        float edge=pow(max(0.,1.-abs(dot(normal,eye))),3.);
        float lightBand=smoothstep(.13,.63,ray.y)*pow(max(0.,cos(ray.x*7.1+ray.z*3.8)),10.);
        float sky=.017+.079*edge+.067*lightBand;
        ${seal?`
          float here=1.-step(.18,distance(padOrigin,seat));
          float power=here*(.51*attuned+.8*arrival),r=length(stonePoint.xz);
          float sweep=.5+.5*sin(r*4.32-2.09*seconds);
          vec2 p=stonePoint.xz;
          vec2 quadrant=abs(p)-1.44;
          float pool=exp(-dot(quadrant,quadrant)*3.);
          vec2 reflected=p+ray.xz*(1.08+.065*sin(seconds*2.07)+.11*power)/max(.12,ray.y);
          vec2 delta=abs(reflected)-1.44;
          float image=exp(-dot(delta,delta)*9.)*smoothstep(.02,.4,ray.y);
          vec3 bronze=vec3(.92,.56,.19),slate=vec3(.36,.56,.89);
          vec3 cold=vec3(.12,.82,1.),warm=vec3(.66,.19,1.);
          outgoingLight+=mix(slate,bronze,gilt)*sky*(.55+.76*vein);
          outgoingLight+=bronze*gilt*vein*(.105+.49*lightBand);
          outgoingLight+=pigment*(.18+power*.21)*inset;
          outgoingLight+=plate*(lilac*warm+jade*cold)*(.024+.061*power)*sweep;
          outgoingLight+=(warm*image*.162+cold*pool*.047)*(.68+power)*(1.-.55*gilt);
        `:`
          vec3 pt=stonePoint-seat;
          float here=(1.-smoothstep(.24,2.,abs(pt.y)))*(1.-smoothstep(1.9,3.5,length(pt.xz)));
          vec2 b=abs(pt.xz)-1.44;
          outgoingLight+=vec3(.51,.68,.9)*sky*(1.-grout)*.72;
          vec2 nearSocket=abs(pt.xz)-1.44;
          float contact=max(1.-smoothstep(1.982,2.16,length(pt.xz)),1.-smoothstep(.228,.405,length(nearSocket)));
          outgoingLight*=1.-.49*here*contact;
          outgoingLight+=here*vec3(.073,.58,.76)*(.074+.113*attuned+.15*arrival)*(.46+exp(-dot(b,b)*3.));
        `}
        #include <opaque_fragment>
      `);
    };
  }
}

// The mounts and the crystals have separate surface responses, but share
// the same pivot, suspension and turn. The lower cup stays on the floor.
const reachHoverGLSL=`
  float floatY(vec2 v, float t){
    return .049*sin(t*1.84+dot(sign(v),vec2(.68,.81)));
  }
  float lifted(vec2 v, float t, float phase, float flash){
    return floatY(v,t)+.078*phase+.064*flash;
  }
`;
function reachJewel(T,geometry,m,clock,light){
  const crystal=m.name==="navette";
  const us={...clock};
  let faces=0;
  if(crystal){
    const positions=geometry.getAttribute("position"),indices=geometry.index.array;
    // One quadrant supplies the actual planes of a convex jewel, including
    // the staggered shoulder cuts. The other three share this local frame.
    const a=new T.Vector3(),b=a.clone(),c=a.clone(),planes=[];
    const corners=new Uint8Array(positions.count*3);
    function local(v,i){
      v.fromBufferAttribute(positions,indices[i]);
      v.x-=Math.sign(v.x)*1.44;v.z-=Math.sign(v.z)*1.44;v.y-=1.325;
      return v;
    }
    for(let i=0;i<indices.length;i++)corners[3*indices[i]+i%3]=1;
    for(let i=0;i<indices.length/4;i+=3){
      local(a,i);local(b,i+1);local(c,i+2);
      const n=b.sub(a).cross(c.sub(a)).normalize();
      planes.push(new T.Vector4(n.x,n.y,n.z,n.dot(a)));
    }
    geometry.setAttribute("bary",new T.BufferAttribute(corners,3));
    geometry.userData.jewelPlanes=planes;
    faces=planes.length;
    if(!light)us.cutPlanes={value:planes};
    Object.assign(us,GrandeMinerals.refraction(T,m,light));
    m.transparent=true;m.depthWrite=true;m.forceSinglePass=true;m.side=T.FrontSide;
  }else{
    m.addEventListener("dispose",()=>m.map.dispose());
  }
  m.customProgramCacheKey=()=>"iris-chalice-"+m.name+"-"+faces+"-"+Number(light);
  m.onBeforeCompile=s=>{
    Object.assign(s.uniforms,us);
    const both="uniform float seconds,power,wave;varying float heat;varying vec3 pointInCup;\n";
    const shared=crystal?"varying vec3 incidence,cutNormal,edges;\n":"";
    s.vertexShader=both+shared+reachHoverGLSL+"uniform vec3 seat;\n"+(crystal?"attribute vec3 bary;\n":"")+
      s.vertexShader.replace("#include <beginnormal_vertex>",`
        #include <beginnormal_vertex>
        vec2 pivot=sign(position.xz)*1.44;
        float here=1.-step(.15,distance(instanceMatrix[3].xyz,seat));
        heat=here*(.54*power+wave);
        float freeStone=step(.76,position.y);
        float yAngle=freeStone*(seconds*.31+.12*sin(seconds*1.14)+dot(pivot,vec2(1.22,1.76)));
        mat2 spin=mat2(cos(yAngle),-sin(yAngle),sin(yAngle),cos(yAngle));
        objectNormal.xz=spin*objectNormal.xz;
      `).replace("#include <begin_vertex>",`
        #include <begin_vertex>
        pointInCup=position-vec3(pivot.x,0.,pivot.y);
        transformed.xz=pivot+spin*pointInCup.xz;
        transformed.y+=freeStone*lifted(pivot,seconds,here*power,here*wave);
      `).replace("#include <project_vertex>",`
        #include <project_vertex>
        ${crystal?`
          edges=bary;
          cutNormal=normal;
          mat3 localView=mat3(modelViewMatrix)*mat3(instanceMatrix);
          incidence=(isOrthographic?vec3(0.,0.,-1.):mvPosition.xyz)*localView;
          incidence.xz=incidence.xz*spin;
        `:""}
      `);
    if(!crystal){
      s.fragmentShader=both+s.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        float gilt=smoothstep(.015,.23,diffuseColor.r-diffuseColor.b);
        float pool=step(.545,pointInCup.y)*step(pointInCup.y,.611)*(1.-smoothstep(.125,.165,length(pointInCup.xz)));
        diffuseColor.rgb*=mix(vec3(.55,.73,.74),vec3(1.,.93,.86),gilt);
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=.31-.07*gilt-.085*pool;
      `).replace("#include <metalnessmap_fragment>",`
        #include <metalnessmap_fragment>
        metalnessFactor=.055+.48*gilt;
      `).replace("#include <opaque_fragment>",`
        vec3 viewDir=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-viewDir,normal),viewMatrix);
        float ribbon=pow(max(0.,cos(ray.x*10.+ray.y*2.4+ray.z*5.1)),11.);
        float shine=pow(max(0.,dot(ray,normalize(vec3(.64,.71,.25)))),14.);
        float grazing=pow(max(0.,1.-abs(dot(normal,viewDir))),3.);
        outgoingLight+=vec3(1.,.67,.29)*gilt*(.081+.36*ribbon+.43*shine+.18*grazing);
        outgoingLight+=vec3(.13,.64,.92)*(1.-gilt)*(.061*ribbon+.13*grazing);
        float flutes=pow(abs(sin(atan(pointInCup.x,pointInCup.z)*8.+seconds*.39)),8.);
        outgoingLight+=pool*vec3(.035,.61,.78)*(.13+.23*flutes+.29*heat);
        #include <opaque_fragment>
      `);
      return;
    }
    s.fragmentShader=both+shared+"uniform sampler2D underlay;uniform vec4 crop;uniform float bend;\n"+GrandeMinerals.pass+`
      ${light?"":"uniform vec4 cutPlanes["+faces+"];"}
      vec4 pavilion(vec3 p,vec3 r){
        ${light?`
          vec3 k=vec3(5.3,2.23,5.3);
          vec3 q=k*p,t=k*r;
          float b=dot(q,t),a=dot(t,t);
          float d=(-b+sqrt(max(0.,b*b-a*(dot(q,q)-1.))))/a;
          return vec4(normalize(k*(q+t*d)),d);
        `:`
          float dist=1.5;
          vec3 side=vec3(0.,-1.,0.);
          for(int i=0;i<${faces};i++){
            vec4 f=cutPlanes[i];
            float along=dot(r,f.xyz);
            float next=(f.w-dot(p,f.xyz))/max(along,.0001);
            if(along>.0001&&next>.0002&&next<dist){dist=next;side=f.xyz;}
          }
          return vec4(side,dist);
        `}
      }
    `+s.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      vec3 p=pointInCup-vec3(0.,1.325,0.);
      vec3 F=normalize(cutNormal),I=normalize(incidence);
      vec3 into=refract(I,F,1./1.55);
      vec4 exitHit=pavilion(p,into);
      vec3 back=p+into*exitHit.w;
      vec3 reflected=reflect(into,exitHit.xyz);
      float thickness=smoothstep(.07,.58,exitHit.w);
      float thin=1.-thickness;
      float sparkle=pow(max(0.,dot(reflected,normalize(vec3(-.3,-.81,.68)))),8.);
      float flash=pow(max(0.,1.-abs(dot(reflected,normalize(vec3(.24,.72,.58)))-.25)*4.7),3.);
      vec2 backUv=vec2(dot(back.xz,vec2(.93,.57))+.13*back.y,back.y+.16*back.x);
      vec3 inner=texture2D(map,clamp(.5+backUv*vec2(1.54,.94),.012,.988)).rgb;
      float fire=.5+.5*dot(exitHit.xyz,normalize(vec3(.78,-.46,.6)));
      float hair=abs(sin(back.x*15.+back.y*22.+back.z*6.+.29*sin(seconds)+inner.b*.93));
      float thread=pow(max(0.,1.-hair),12.)*smoothstep(.11,.53,inner.b);
      vec3 body=mix(vec3(.071,.005,.21),vec3(.373,.037,.661),thin);
      diffuseColor.rgb=(.23+.42*fire+.35*F.y)*body*(.36+.87*diffuseColor.b);
    `).replace("#include <opaque_fragment>",`
      vec3 V=normalize(vViewPosition),R=inverseTransformDirection(reflect(-V,normal),viewMatrix);
      float fresnel=pow(max(0.,1.-abs(dot(normal,V))),3.);
      float dash=pow(max(0.,cos(13.*R.x-2.*R.z)),12.);
      float sky=smoothstep(-.01,.86,R.y);
      float refractedSun=pow(max(0.,dot(R,normalize(vec3(.42,.89,-.16)))),23.);
      vec3 aa=max(fwidth(edges),vec3(.00001));
      vec3 wire=1.-smoothstep(vec3(0.),aa*.93,edges);
      float ridge=max(wire.x,max(wire.y,wire.z));
      float seed=exp(-6.1*length(back-vec3(0.,-.02,0.)));
      vec3 refire=mix(vec3(.19,.014,.61),vec3(.85,.13,.64),.52+.47*reflected.x);
      vec3 lavender=vec3(.64,.39,1.);
      outgoingLight*=.68;
      outgoingLight+=inner*vec3(.39,.19,.64)*(.23+fire*1.25);
      outgoingLight+=refire*(.04+flash*.74+.36*fire*thin+.49*seed*(.66+.36*heat));
      outgoingLight+=lavender*(thread*.182+.16*heat*thin+sparkle*.74);
      outgoingLight+=vec3(.66,.82,1.)*(.089*sky+.21*fresnel+.17*sky*dash+.82*refractedSun);
      outgoingLight+=mix(lavender,vec3(.76,1.,1.),sky)*ridge*(.075+.27*fresnel+.42*dash);
      float transmission=.135+.216*thin+.09*fresnel;
      #include <opaque_fragment>
    `).replace("#include <colorspace_fragment>",`
      #include <colorspace_fragment>
      transmit(gl_FragColor,vec3(.65,.29,.89),transmission,normal.xy+exitHit.xy*1.2);
    `);
  }
}
