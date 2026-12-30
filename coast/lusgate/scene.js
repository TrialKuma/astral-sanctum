"use strict";
// Plain generated packets contain a single base64 assignment. Stream their
// payload straight into the GLB on HTTP. This keeps the 58 MB hillside out
// of the JS compiler. Composite packets and file:// use the classic loader.
async function readLusgatePacket(assets,url,key,size,onBytes){
  const head='window.LusgateAssets["'+key+'"]="',length=4*Math.ceil(size/3);
  const invalid=()=>Error('文件未完整读取 · '+key);
  return assets.request(url,{timeout:60000},async({ok,next,text})=>{
    if(!ok)throw invalid();
    const bytes=new Uint8Array(size);
    let start=0,end=0,count=0,tail='';
    for(;;){
      const chunk=next?await next():await text();
      if(chunk==null)break;
      let part=next?assets.utf8(chunk):chunk;
      if(start<head.length){
        const n=Math.min(part.length,head.length-start);
        if(part.slice(0,n)!==head.slice(start,start+n))throw invalid();
        start+=n;part=part.slice(n);
      }
      part=tail+part;
      const n=Math.min(length-count,part.length-part.length%4);
      if(n){
        const {read,written}=bytes.subarray(end).setFromBase64(part.slice(0,n));
        if(read!==n)throw invalid();
        count+=read;end+=written;
        onBytes?.(end,size);
      }
      tail=part.slice(n);
      if(tail.length>8)throw invalid();
      if(!next)break;
    }
    if(count!==length||end!==size||tail.trim()!=='";')throw invalid();
    return bytes;
  });
}

// Track what actually arrived, including the original script fallback.
// Parallel streams and retried ranges must never count a byte twice.
function lusgateTransfers(keys,weight,report){
  const received=new Map(keys.map(k=>[k,0]));
  const state={loaded:0,total:keys.reduce((n,k)=>n+weight(k),0),ready:0,count:keys.length};
  report(state);
  function mark(k,loaded,total){
    if(!(total>0&&loaded>=0)||!received.has(k))return;
    const size=weight(k),bytes=loaded>=total?size:Math.floor(size*loaded/total);
    const delta=bytes-received.get(k);
    if(delta<=0)return;
    received.set(k,bytes);
    state.loaded+=delta;
    report(state);
  }
  return {mark,ready(k){mark(k,1,1);state.ready++;report(state);}};
}

// The manifest hashes the embedded images, not their material settings.
// Reuse decoded pixels across GLBs, leaving UV transforms, colour spaces
// and sampler handling to the GLTF loader for each distinct texture.
function lusgateImages(parser,hashes,images){
  const {json,loadImageSource}=parser;
  if(loadImageSource&&json.textures){
    const keys=new Map();
    for(const [slot,hash] of Object.entries(hashes)){
      const [i,role]=slot.split('|'),mat=json.materials[i];
      const info=mat?.pbrMetallicRoughness?.[role]??mat?.[role];
      const tex=json.textures[info?.index];
      const source=tex?.extensions?.EXT_texture_webp?.source??tex?.source;
      if(source!=null)keys.set(source,hash);
    }
    parser.loadImageSource=function(index,loader){
      const key=keys.get(index);
      if(!key)return loadImageSource.call(this,index,loader);
      if(!images.has(key)){
        const pending=loadImageSource.call(this,index,loader).catch(err=>{images.delete(key);throw err;});
        images.set(key,pending);
      }
      // Keep the cached source pristine. The loader will set flipY, colour
      // space and sampler metadata on the returned texture.
      return images.get(key).then(tex=>tex.clone());
    };
  }
  return {name:'LusgateSharedImages'};
}

// Queue the common, unmodified materials as their GLBs become available.
// No canvas draws, no changes to the live scene. The sun, spell light and
// local lamps must match the street or Three will link a second variant.
function primeLusgate(T,view,sky,lights){
  const {scene,renderer,camera}=view||{};
  if(!camera||!renderer?.isWebGLRenderer||!renderer.compile)return;
  const target=new T.Scene();
  target.environment=sky;
  target.fog=new T.FogExp2(0xc5deec,.00312);
  for(const light of [...scene.children,...lights]){
    if(light.isLight&&light.visible)target.add(light.clone());
  }
  const linked=new Set(['deck','arch','watch','hitch','hill']);
  const mapped=new Set(['town','terrace','plinth','pine','grove','lu-horse','lu-hall']);
  const uploaded=new Set();
  const upload=map=>{
    if(map&&!uploaded.has(map)){renderer.initTexture(map);uploaded.add(map);}
  };
  let actor=view.actor;
  return (k,root)=>{
    if(!linked.has(k)&&!mapped.has(k))return;
    if(linked.has(k)){
      const mapping=renderer.toneMapping,clip=renderer.localClippingEnabled;
      try{
        renderer.toneMapping=T.NeutralToneMapping;
        renderer.localClippingEnabled=true;
        renderer.compile(root,camera,target);
        // The world chart hides the actor root. Its active equipment and
        // skin still need the new lighting when the chart closes.
        if(actor?.parent===scene){
          const pass=new T.Group();
          pass.traverse=visit=>{for(const child of actor.children)child.traverseVisible(visit);};
          renderer.compile(pass,camera,target);
          actor=null;
        }
      }finally{
        renderer.toneMapping=mapping;
        renderer.localClippingEnabled=clip;
      }
    }
    root.traverse(o=>{
      if(!o.isMesh)return;
      const m=o.material;
      upload(m.map);upload(m.normalMap);upload(m.roughnessMap);
    });
  };
}

// Assemble the UV-authored district once. The campaign owns the renderer,
// camera, party, simulation clock, and the world-space sun.
async function buildLusgateDistrict(T,region,low,progress,batch={}){
 const V=SunWalk,{cx,stops,rise,unit}=V;
 const {abs,max,min,hypot,floor}=Math;
 const scene=new T.Group();
 const windTime=batch.windTime??={value:0},wind=globalThis.LusgateWind;
 scene.position.set(region.x,region.base,region.z);
 const lights=Array.from({length:low?2:4},()=>{const point=new T.PointLight(0xffb75b,0,5.3,1.77);scene.add(point);return point});
 const platform=CoastPlatform.browser,{assets}=platform;
 const glbs=batch.glbs??={},raw=assets.base64||((str)=>Uint8Array.from(atob(str),q=>q.charCodeAt(0)));
 const url=src=>'./coast/lusgate/'+src+'?v=lu17';
 const local=src=>assets.script(url(src),{timeout:60000});
 const detail=batch.detail??=new WeakMap();
 // Decode unrelated images concurrently. Keep successful requests on a
 // retry, including the two shared façade strings used by distant houses.
 const tasks=batch.tasks??=new Map();
 function once(key,run){
   if(!tasks.has(key))tasks.set(key,run().catch(error=>{tasks.delete(key);throw error;}));
   return tasks.get(key);
 }
 const image=uri=>new T.TextureLoader().loadAsync(uri);
 const surfaces=[
   once('sky',async()=>{if(!batch.plans)await local('mesh/sky.jpg.js');return image(window.LusgateSky)}),
   once('paving',async()=>{if(!batch.plans)await local('mesh/paving-map.js');return Promise.all(['pave','blend'].map(k=>image(window.LusgatePaving[k])))}),
   loadHeadlandCliff(T)
 ];
 if(!batch.plans)surfaces.push(
   once('street-lod',()=>local('street-lod.js')),
   ...['levels','leaves','list-b','street-indices'].map(k=>once(k,()=>local('mesh/'+k+'.js')))
 );
 const surfaceState={ready:0,count:surfaces.length};
 progress?.(.03,'surfaces',surfaceState);
 const [sky,[pave,landUse],cliff]=await Promise.all(surfaces.map(async job=>{
   const value=await job;
   surfaceState.ready++;
   progress?.(.03,'surfaces',surfaceState);
   return value;
 }));
 delete window.LusgateSky;delete window.LusgatePaving;
  function variant(original,stream){
    if(!stream||detail.has(original))return;
    const [points,indices,step,code]=stream;
    if(original.attributes.position.count!==points||original.index.count!==indices)throw Error('远景索引与原件不匹配');
    const short=new T.BufferGeometry();
    for(const [k,v]of Object.entries(original.attributes))short.setAttribute(k,v);
    const bytes=raw(code),typed=step===2?new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2):new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
    short.setIndex(new T.BufferAttribute(typed,1));
    short.boundingBox=original.boundingBox;short.boundingSphere=original.boundingSphere;
    detail.set(original,short);
  }
  const masonry=true;
  Object.assign(LusgateList,LusgateStreets.assets,LusgateCivic.assets,LusgateTrim.assets,LusgateChime.assets,LusgateNeighbors.assets);
  const ids=Object.keys(LusgateList);

 const bytes=key=>LusgateList[key].bytes;
 const mapRefs=batch.maps??=new Map();
 let sunmap,bounds;
 const lightsOnWall=[],maxAniso=low?4:8;
 sky.colorSpace=T.SRGBColorSpace;sky.mapping=T.EquirectangularReflectionMapping;
 pave.colorSpace=T.SRGBColorSpace;
 pave.wrapS=pave.wrapT=T.MirroredRepeatWrapping;
 pave.anisotropy=maxAniso;
 cliff.anisotropy=maxAniso;
 landUse.flipY=false;
 region.streetPlan=landUse.image;
 let causeway=batch.view?.causeway;
 // The survey and the Pixal hillside overlap at the saddle. Carry the
 // branching road and the same world-space pigment onto the city's UV mesh.
 const foothills=typeof Coast!=="undefined"&&Coast.uplands;
 const pass=foothills&&Coast.bridges.find(b=>b.pass);
 function trailAttribute(geo){
   if(!pass)return;
   const position=geo.getAttribute("position"),data=new Uint8Array(position.count*4);
   const bank={coast:true,to:region.id};
   for(let i=0;i<position.count;i++){
     const x=position.getX(i),z=position.getZ(i),y=position.getY(i)+region.base;
     const r=(x/region.rx)**2+(z/region.rz)**2;
     if(y< -2.6||r>1.04||r<.57&&(z> -44||x> -105))continue;
     const X=region.x+x,Z=region.z+z;
     // Continue the measured bank's pigment up to its last native course.
     // The pass follows the saddle. The cape has sand, shale and scrub.
     const edge=r>.87&&foothills.probe(X,Z)?.b;
     const source=edge?.to===region.id?edge:z< -68&&x<80?pass:bank;
     const s=foothills.sample(X,Z,source,1,y);
     for(let j=0;j<3;j++)data[4*i+j]=Math.round(255*min(1,s[j]));
     data[4*i+3]=Math.round(140*s[3]);
   }
   geo.setAttribute("slopeTrack",new T.BufferAttribute(data,4,true));
 }

 function grassMaterial(mat,detail,pattern){
   detail.colorSpace=pattern.colorSpace=T.SRGBColorSpace;
   detail.anisotropy=pattern.anisotropy=low?Math.min(4,maxAniso):maxAniso;
   mat.userData.weave=true;
   mat.customProgramCacheKey=()=>low?'Lusgate-grass-cobalt-low':'Lusgate-grass-cobalt';
   mat.onBeforeCompile=shader=>{
     shader.uniforms.courtArt={value:pave};
     wind?.bind(shader,windTime);
     shader.uniforms.trackSoil={value:causeway?.map||cliff};
     shader.uniforms.trackStone={value:causeway?.trackStone||cliff};
     shader.uniforms.hillRock={value:cliff};
     if(pass&&causeway?.southShader){
       shader.uniforms.laneFace={value:glbs.plinth.scene.getObjectByProperty('isMesh',true).material.map};
       shader.uniforms.laneCourse={value:laneCourse};
     }
     shader.uniforms.courtPlan={value:landUse};
     shader.uniforms.meadow={value:detail};
     shader.uniforms.hillside={value:pattern};
     shader.vertexShader='#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\nvarying vec2 vLusgateGrass; varying vec2 vPavePos; varying float vHillY; varying vec3 vGrade;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvLusgateGrass=uv1; vPavePos=position.xz; vHillY=position.y; vGrade=normal;');
     if(pass&&causeway?.groundShader){
       shader.vertexShader="attribute vec4 slopeTrack; varying vec4 vSlopeTrack;\n"+shader.vertexShader
         .replace("#include <begin_vertex>","#include <begin_vertex>\n vSlopeTrack=slopeTrack;");
       shader.fragmentShader="varying vec4 vSlopeTrack;\n"+shader.fragmentShader;
     }
     const grassFunctions=(wind?.pasture||"")+(causeway?.groundShader||causeway?.ridgeShader||"")+(causeway?.cliffShader||"")+
       (pass&&causeway?.southShader?roadWear+roadBed:"")+`
 uniform sampler2D courtArt;
 uniform sampler2D trackSoil, trackStone;
 uniform sampler2D hillRock;
 uniform sampler2D courtPlan;
 varying vec2 vPavePos; varying float vHillY; varying vec3 vGrade;
 uniform sampler2D meadow;
 uniform sampler2D hillside;
 varying vec2 vLusgateGrass;
 vec3 meadowPatch(sampler2D art,vec2 p,vec2 at,vec2 span,vec2 dx,vec2 dy){
     // Shift the source where the painted contour ends. All three windows
     // never meet on an edge, and the directions of the blades stay intact.
     vec2 u=dx*span,v=dy*span;
     vec2 a=fract(p);
     vec2 border=min(a,1.-a);
     float k=smoothstep(.009,.156,min(border.x,border.y));
     vec3 A=textureGrad(art,at+span*a,u,v).rgb;
     if(k>.999)return A;
     vec2 b=fract(p+vec2(.385,.344));
     vec2 border2=min(b,1.-b);
     float j=smoothstep(.008,.128,min(border2.x,border2.y));
     vec3 B=textureGrad(art,at+span*b,u,v).rgb;
     if(j>.999)return mix(B,A,k);
     vec2 c=fract(p-vec2(.318,.364));
     vec3 C=textureGrad(art,at+span*c,u,v).rgb;
     return mix(mix(C,B,j),A,k);
 }
 vec3 meadowWork(vec2 p,vec2 dx,vec2 dy){
     return meadowPatch(hillside,p,vec2(.113,.267),vec2(.750,.469),dx,dy);
 }
 `;
     const turf=`
 #include <map_fragment>
 vec2 field=vLusgateGrass;
 vec3 baseSoil=diffuseColor.rgb;
 vec2 sun=texture2D(aoMap,vAoMapUv).rg;
 float depthToGround=length(vViewPosition);
 float across=smoothstep(14.,${low?'37.':'50.'},depthToGround);
 float horizon=smoothstep(62.,173.,depthToGround);
 vec2 curl=vec2(sin(dot(field,vec2(.354,.324))),sin(dot(field,vec2(.34,-.263))));
 vec2 slip=vec2(sin(dot(field,vec2(.92,1.04))+.66*curl.x),cos(dot(field,vec2(.89,-1.03))+.58*curl.y));
 vec2 big=mat2(.910,.414,-.414,.910)*field*.0348+vec2(.712,.705)+curl*.009;
 vec2 medium=mat2(.985,-.172,.172,.985)*field*vec2(.109,.141)+vec2(.411,.726)+curl*.035;
 vec2 small=mat2(.897,.442,-.442,.897)*field*vec2(.470,.580)+vec2(.420,.237)+.026*slip+.079*curl;
 vec2 roots=mat2(.914,.406,-.406,.914)*field*.746+vec2(.402,.575)+.071*slip+.131*curl;
 // Derivatives precede every distance branch to keep the mip level stable.
 vec2 bx=dFdx(big),by=dFdy(big),sx=dFdx(small),sy=dFdy(small);
 vec2 rx=dFdx(roots),ry=dFdy(roots);
 vec3 spray=meadowWork(medium,dFdx(medium),dFdy(medium));
 vec3 petals=vec3(0.),bank=vec3(.18,.27,.28),fibre=vec3(.1,.225,.45);
 if(across>0.){
     bank=meadowWork(big,bx,by);
     bank*=1.-.39*smoothstep(.312,.61,min(bank.r,bank.g));
 }
 if(across<1.){
     petals=meadowWork(small,sx,sy);
     vec3 blades=meadowPatch(meadow,roots,vec2(.015),vec2(.97),rx,ry);
     fibre=mix(blades,fibre,across);
 }
 vec3 bands=mix(mix(petals,spray,.153),mix(spray,bank,.19),across);
 bands=mix(bands,mix(spray,bank,.57),horizon);
 float grain=dot(fibre,vec3(.18,.59,.23))-.24;
 float tone=dot(baseSoil,vec3(.27,.56,.17));
 float bright=smoothstep(.42,.79,min(bands.r,bands.g));
 float blueGrass=smoothstep(.015,.32,bands.b-bands.r+grain*.24+.29*(fibre.b-.45)+.081);
 float cobalt=.037+.36*blueGrass;
 vec3 dye=mix(vec3(.038,.122,.283),vec3(.089,.204,.612),smoothstep(.10,.41,bands.g));
 vec3 tint=mix(bands*vec3(.68,.79,.94),dye,cobalt*(1.-bright));
 float stroke=clamp((1.-across)*1.61*grain,-.24,.357);
 tint*=clamp(.647+tone*1.5+grain*.36+stroke,.487,1.48);
 tint+=max(0.,stroke-.012)*mix(vec3(.12,.143,.064),vec3(.078,.124,.186),blueGrass);
 vec3 plants=tint+.083*bright;
 diffuseColor.rgb=mix(plants,baseSoil,.131)*mix(vec3(.49,.55,.71),vec3(1.),sun.g)*mix(.34,1.,pow(sun.r,1.32));
  ${wind?`diffuseColor.rgb=sweepTurf(diffuseColor.rgb,vPavePos+vec2(${region.x.toFixed(1)},${region.z.toFixed(1)}),grain+spray.r-.24);`:""}
 float stemHeight=bands.g*(.048+.099*across+.29*horizon)+.008*fibre.b+.047*spray.r+.177*bank.r*across;
 // The same UV-authored terrain crosses from the blue hills into the
 // town and its sand yards. No coplanar overlays at the district seams.
 vec2 civic=vPavePos/vec2(408.,344.)+.5;
 vec3 paving=texture2D(courtPlan,clamp(civic,.0,1.)).rgb;
 if(civic.x<0.||civic.x>1.||civic.y<0.||civic.y>1.)paving=vec3(0.);
 ${pass&&causeway?.southShader?`
 vec2 laneTail=southLane(vPavePos+vec2(${region.x.toFixed(1)},${region.z.toFixed(1)}));
 float bankApron=smoothstep(-17.,-8.,laneTail.y)*(1.-smoothstep(6.,10.,abs(laneTail.x)));
 paving.rg*=1.-bankApron;`:""}
 vec2 joint=mat2(.9916,.1296,-.1296,.9916)*vPavePos*.256;
 vec3 masonry=texture2D(courtArt,joint).rgb;
 float stoneTone=clamp(sin(.214*vPavePos.x+.08*vPavePos.y)*.041+.89+.08*spray.r, .79,.99);
 float lightness=dot(masonry,vec3(.21,.72,.07));
 float grit=clamp((tone-.35)*.24+.21*(spray.r-.39)+.38*grain,-.23,.18);
 vec3 dust=vec3(.522,.323,.161)*(1.+grit-.36*paving.b);
 // The pass and this hill overlap in space. Keep their sampling phase and
 // rut centres together until the bend, then break up into the setts.
 vec2 wh=vPavePos+vec2(${region.x.toFixed(1)},${region.z.toFixed(1)});
 vec2 wx=dFdx(wh),wz=dFdy(wh);
 if(paving.g>.002){
    float rain=textureGrad(trackSoil,wh*.057,wx*.057,wz*.057).r;
    float strokeR=textureGrad(trackSoil,wh*.184,wx*.184,wz*.184).r;
    vec2 eddy=(vec2(rain,strokeR)-.5)*.15;
    float pebble=textureGrad(trackStone,wh*.19+eddy,wx*.19,wz*.19).g-.47;
    float damp=(strokeR-.5)*.84+(rain-.5)*.61+.3*pebble;
    float saddle=(1.-smoothstep(-109.,-64.,vPavePos.y))*(1.-smoothstep(-125.,-108.,vPavePos.x));
    float rut=abs(abs((vPavePos.x+136.+3.*smoothstep(-103.,-94.,vPavePos.y))/2.63+.18*damp)-.445);
    float tread=(1.-smoothstep(.03,.22,rut))*(1.-smoothstep(-99.,-90.,vPavePos.y));
    float wheel=tread*smoothstep(.28,.6,strokeR);
    vec3 trail=vec3(.386,.245,.118)*(.67+.56*strokeR+.6*pebble+.122*wheel);
    dust=mix(dust*(.98+.24*damp+.26*pebble),trail/stoneTone,saddle);
    grit+=.47*pebble+.24*damp;
    paving.g=clamp(paving.g-damp*paving.g*(1.-paving.g)*2.4,0.,1.);
 }
 vec3 stone=mix(masonry*vec3(.87,.9,.955),vec3(.55,.444,.352),.19);
 float rim=(lightness-.61)*.24;
 float sand=smoothstep(.04,.94,paving.g+.63*grit*paving.g*(1.-paving.g));
 float block=smoothstep(.04,.94,paving.r+rim*4.*paving.r*(1.-paving.r));
 vec3 skyFill=mix(vec3(.54,.59,.76),vec3(1.),sun.g)*mix(.67,1.,sun.r);
 skyFill=mix(skyFill,vec3(.99),sand*.08);
 float cover=max(block,sand);
 diffuseColor.rgb=mix(diffuseColor.rgb,mix(stone,dust,sand)*stoneTone*skyFill,cover);
 stemHeight=mix(stemHeight,mix(.025*lightness,.035*grit,sand),cover);
 // Read strata on the vertical axes of an exposed cut. A projected street
 // or grass texture must not run down the full height of a retaining face.
 vec3 hillPoint=vec3(vPavePos.x,vHillY,vPavePos.y);
 vec3 pane=abs(normalize(cross(dFdx(hillPoint),dFdy(hillPoint))));
 vec3 facing=mix(abs(normalize(vGrade)),pane,.32);
 float exposed=1.-smoothstep(.804,.946,min(facing.y,pane.y+.052));
 vec3 east=texture2D(hillRock,hillPoint.zy*vec2(.081,.115)).rgb;
 vec3 south=texture2D(hillRock,hillPoint.xy*vec2(.081,.115)).rgb;
 vec3 cut=mix(south,east,smoothstep(-.46,.46,facing.x-facing.z));
 diffuseColor.rgb=mix(diffuseColor.rgb,cut*mix(vec3(.78,.81,.87),vec3(1.),sun.g),exposed);
 ${causeway?.ridgeShader?`
 // The west road reaches a saddle, then the wind picks up the blue grass.
 if(wh.y<524. && wh.y>481. && wh.x< -976.){
    float d=abs(wh.x+1012.-12.*(1.-smoothstep(478.,506.,wh.y)));
    float strip=smoothstep(485.,504.,wh.y)*(1.-smoothstep(510.,522.,wh.y));
    float verge=strip*(1.-smoothstep(9.,24.,d+.48*(wh.y-508.)+4.*(tone-.36)));
    vec3 ridge=ridgeSample(trackSoil,trackStone,wh,wx,wz);
    diffuseColor.rgb=mix(diffuseColor.rgb,ridge,verge*(1.-cover));
 }`:""}
 ${pass&&causeway?.groundShader?`
 // Pin the last few metres to the actual slope, then let the original
 // meadow show through the trail until it reaches the laid stones.
 vec3 worldHill=vec3(wh.x,vHillY+${region.base.toFixed(1)},wh.y);
 vec3 slopeDx=dFdx(worldHill),slopeDy=dFdy(worldHill);
 float margin=length(vPavePos/vec2(204.,172.));
 float trackU=vSlopeTrack.a*(255./140.);
 float oldLane=(1.-smoothstep(-78.,-64.,vPavePos.y))*(1.-smoothstep(-147.,-130.,vPavePos.x))*smoothstep(-211.,-168.,vPavePos.x);
 float saltWash=.018*sin(.094*wh.x-.143*wh.y)+.014*cos(.079*wh.y+.133*wh.x)+.022*(tone-.55);
 float meetHill=smoothstep(.804+saltWash,.954,margin);
 // All edges lie within the same material band. Only the elevated
 // retaining cuts keep their own vertical UV projection.
 meetHill*=1.-exposed*(1.-smoothstep(.90,.96,margin));
 float trace=max(meetHill,oldLane*(1.-smoothstep(1.04,1.60,trackU)));
 ${causeway?.southShader?"trace=max(trace,bankApron);":""}
 if(trace>.001){
    vec4 relief;
    vec3 ground=uplandSoil(trackSoil,trackStone,worldHill,vSlopeTrack.rgb,
      vec2(trackU,dot(wh,vec2(.71,.68))),slopeDx,slopeDy,relief);
    ${causeway?.cliffShader?`
    float cliffMix=(1.-smoothstep(.47,.78,pane.y))*smoothstep(.90,.96,margin);
    if(cliffMix>.001)
      ground=coastCliff(trackStone,hillRock,worldHill,slopeDx,slopeDy,pane,cliffMix,ground,relief);`:""}
    ${wind?"ground=mix(ground,sweepTurf(ground,wh,relief.x+relief.y),relief.z*(1.-relief.w));":""}
    diffuseColor.rgb=mix(diffuseColor.rgb,ground*mix(skyFill,vec3(1.),meetHill),trace*(1.-cover));
 }
 ${causeway?.southShader?`
 if(laneTail.y> -21.&&laneTail.y< -4.&&abs(laneTail.x)<4.){
    vec4 inset=buriedStone(vPavePos,wx,wz);
    if(inset.a>0.){
       vec3 face=roadDust(trackSoil,trackStone,wh,wx,wz,laneTail,inset.rgb);
       diffuseColor.rgb=mix(diffuseColor.rgb,face*skyFill,inset.a);
       stemHeight*=1.-inset.a;
    }
 }`:""}`:""}
 stemHeight=mix(stemHeight,.058*cut.r,exposed);`;
     const relief=`
 #include <normal_fragment_maps>
 vec3 hx=dFdx(-vViewPosition),hy=dFdy(-vViewPosition);
 vec3 hu=cross(hy,normal),hv=cross(normal,hx);
 float jac=dot(hx,hu);
 vec3 diff=(dFdx(stemHeight)*hu+dFdy(stemHeight)*hv)*sign(jac)/max(abs(jac),.0000001);
 normal=normalize(normal-diff*min(1.,.162/max(length(diff),.00001)));`;
     shader.fragmentShader=grassFunctions+shader.fragmentShader.replace('#include <map_fragment>',turf);
     if(!low)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',relief);
   };
 }
 const images=batch.images??=new Map();
 let prime=primeLusgate(T,batch.view,sky,lights);
 const facades={backs:'town',vista:'town',ridge:'terrace',backlane:'terrace'};
 const stream=assets.streaming&&typeof Uint8Array.prototype.setFromBase64==='function';
 let meter;
 const transfer=k=>{
    const active=meter;
    return (loaded,total)=>active.mark(k,loaded,total);
 };
 const packet=async k=>{
    const src='mesh/'+(masonry&&k==='arch'?'arch-b':k)+'.glb.js';
    const parent=facades[k];
    // Six façade packets share two atlases. The horse also installs an
    // authored LOD. All seven require their original classic scripts.
    if(stream&&!parent&&k!=='town'&&k!=='terrace'&&k!=='lu-horse')
      return readLusgatePacket(assets,url(src),k,bytes(k),transfer(k));
    if(parent)await once(parent,()=>local('mesh/'+parent+'.glb.js'));
    if(k==='town'||k==='terrace')await once(k,()=>local(src));
    else await local(src);
    const code=LusgateAssets[k];
    delete LusgateAssets[k];
    if(!code)throw Error('未读取模型 · '+k);
    return raw(code);
 };
 const parsing=new Map();
 const unpack=async k=>{
    const packed=await globalThis.CoastDelivery?.lusgate?.(k,transfer(k));
    const arr=packed||await packet(k);
    if(!packed&&arr.length!==bytes(k))throw Error('文件未完整读取 · '+k);
    meter.mark(k,1,1);
    const loader=new CoastGLTFLoader(),hashes=LusgateList[k].textures;
    if(hashes)loader.register?.(parser=>lusgateImages(parser,hashes,images));
    // The shared house chart with the largest first mip must be in the
    // parser cache before distant shells refer to it. Read concurrently.
    if(packed&&facades[k])await parsing.get(facades[k]);
    const g=await loader.parseAsync(arr.buffer,'');
    g.scene.updateMatrixWorld(true);
    const extra=g.parser.json?.asset?.extras;
    const levels=extra?.lusgateLOD||window.LusgateLevels[k];
    const adaptive=new Set(extra?.firstMesh?.changed.map(([m,p])=>m+':'+p));
    let levelIndex=0;
    g.scene.traverse(o=>{
      if(!o.isMesh)return;
      const ref=adaptive.size&&g.parser.associations.get(o);
      // The web travel mesh already carries a compact index. Never address
      // its vertices with an index list authored for the full scan.
      if(ref&&adaptive.has(ref.meshes+':'+(ref.primitives??0))){
        detail.set(o.geometry,o.geometry.clone());
      }else if(!(masonry&&k==='arch')&&levels)variant(o.geometry,levels[levelIndex]);
      levelIndex++;
      if(!o.geometry.attributes.uv||!o.material.map)throw Error('模型缺少 UV 贴图 · '+k+'/'+o.name);
      // Share an uploaded image only when every byte and the sampler match.
      // A cut window and a closed bay may have completely different UV islands.
      const n=g.parser.associations.get(o.material)?.materials;
      if(n!=null&&LusgateList[k]?.textures){
        for(const [prop,role] of [['map','baseColorTexture'],['roughnessMap','metallicRoughnessTexture'],['normalMap','normalTexture']]){
          const key=LusgateList[k].textures[n+'|'+role],tex=o.material[prop];
          if(!tex||!key)continue;
          const id=[key,tex.colorSpace,tex.wrapS,tex.wrapT,tex.magFilter,tex.minFilter,tex.channel,tex.offset.toArray(),tex.repeat.toArray(),tex.rotation].join('/');
          const old=mapRefs.get(id);
          if(!old){mapRefs.set(id,tex);continue}
          if(tex!==old){
            o.material[prop]=old;
            if(tex===o.material.metalnessMap)o.material.metalnessMap=old;
            tex.dispose();
          }
        }
      }
      o.material.map.anisotropy=maxAniso;
      if(o.material.roughnessMap)o.material.roughnessMap.anisotropy=min(maxAniso,4);
    });
    if(k==='hill'){
       const m=g.scene.getObjectByProperty('isMesh',true),q=m.material.userData.meadowTexture;
       if(!q||!m.geometry.attributes.uv1)throw Error('蓝草第二层贴图缺失');
       if(!m.material.aoMap||!m.geometry.attributes.uv2||!m.material.userData.daylight)throw Error('街区遮蔽贴图缺失');
       const pattern=m.material.userData.meadowPattern;
       if(!pattern||pattern.texCoord!==1)throw Error('蓝草丘陵原画贴图缺失');
       batch.grass=await Promise.all([q,pattern].map(v=>g.parser.getDependency('texture',v.index)));
    }
    if(packed)CoastDelivery.refine(g,k==='hill'?batch.grass:[]);
    // A GLTF parser retains its binary chunk and buffer-view cache. The
    // district only needs the mesh hierarchy after extracting the hill maps.
    glbs[k]={scene:g.scene};
    if(k!=='hill')prime?.(k,g.scene);
    if(prime&&causeway&&glbs.hill&&glbs.plinth&&!sunmap)prepareHill();
 };
 const inside=new Set(['lu-inner-terrace','lu-inner-town','lu-bed','lu-dresser','lu-cartography','lu-panorama']);
 const indoor=ids.filter(k=>inside.has(k));
 const street=ids.filter(k=>!inside.has(k));
 const first=['hill','arch','plinth','town','terrace','watch'];
 const priority=k=>first.includes(k)?first.indexOf(k):first.length;
 street.sort((a,b)=>priority(a)-priority(b));
 async function load(keys,limit,report){
   const weight=k=>assets.catalog?.lusgate?.[k]?.bytes||bytes(k);
   meter=lusgateTransfers(keys,weight,state=>{
     const fraction=state.total?state.loaded/state.total:0;
     progress?.(report ? .03+.78*fraction : .82,report?'street':'rooms',state);
   });
   let i=0,failure,grassError;
   async function take(){
     while(!failure&&i<keys.length){
       const k=keys[i++];
       try{
         if(!glbs[k]){
           const pending=unpack(k);
           parsing.set(k,pending);
           await pending;
         }
         meter.ready(k);
       }catch(error){
         if(k==='grass'&&!glbs[k]){grassError=error;continue}
         if(k==='town'||k==='terrace')tasks.delete(k);
         failure??=error;
       }
     }
   }
   // Always drain in-flight requests before allowing a retry.
   await Promise.all(Array.from({length:limit},take));
   if(failure)throw failure;
   if(grassError){
     // The two UV levels share the same blue-sward Pixal scan. Wait for
     // the concurrent street reads before selecting the intact copy.
     if(!glbs.clump)throw grassError;
     glbs.grass=glbs.clump;
   }
 }
 // The shell and furnishings only appear behind an opening door. Start
 // outside on the complete street, but include them in a doorstep resume.
 // Check actual door positions, independent of house IDs or their density.
 const nearDoor=p=>{
   const x=p.x-region.x,z=p.z-region.z;
   const houses=V.terrain.houses;
   return houses.locate(x,z)||houses.byId.some(h=>h&&h.doors.some(d=>hypot(d.x-x,d.z-z)<5));
 };
 let furnished=false,furnishing,retry=0;
 async function furnish(){
   await load(indoor,2,false);
   furnished=true;
   delete window.LusgateLevels;
   images.clear();mapRefs.clear();
 }
 function scheduleRooms(){
   if(furnished||furnishing||platform.time()<retry)return;
   furnishing=furnish().catch(error=>{
     retry=platform.time()+3500;furnishing=null;
     console.warn('室内加载未完成，将重试',error);
   });
 }
 function waiting(p){
   if(furnished||!nearDoor(p))return '';
   scheduleRooms();
   return retry?'正在重新载入卢斯盖特室内…':'正在载入卢斯盖特室内…';
 }
 function dressStreet(mat,k){
   if(mat.userData.courtyardLight)return;
   mat.userData.courtyardLight=true;
   const cap=['sill','podium','tread','plinth','paving'].includes(k),roofs=['town','terrace','backs','backlane','ridge','vista'].includes(k);
   const foliated=['spire','pine','grove','cypress'].includes(k);
   const tuft=['grass','clump','blade'].includes(k);
   const palette=roofs?'varying float glazeTone;\n':'';
   mat.customProgramCacheKey=()=>foliated?'LusgateTreeUV':cap?'DressedRoadUV':roofs?'DressedHomesUV':tuft?'LusgateBreezeUV':'DressedMeadowUV';
   mat.onBeforeCompile=shader=>{
     if(foliated||tuft)wind?.foliage(shader,windTime,foliated);
     shader.uniforms.streetSun={value:sunmap};
     shader.uniforms.streetFrame={value:new T.Vector3(bounds.minX+region.x,bounds.minZ+region.z,bounds.extent)};
     shader.vertexShader=palette+'uniform vec3 streetFrame; varying vec3 streetUv;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',[
       '#include <worldpos_vertex>',
       'vec4 realPoint=vec4(transformed,1.0);',
       '#ifdef USE_INSTANCING',
       ' realPoint=instanceMatrix*realPoint;',
       '#endif',
       roofs?'#ifdef USE_INSTANCING\n glazeTone=fract(dot(instanceMatrix[3].xz,vec2(.277,.171)));\n#else\n glazeTone=fract(dot(modelMatrix[3].xz,vec2(.277,.171)));\n#endif':'',
       'realPoint=modelMatrix*realPoint;',
       'streetUv=vec3((realPoint.xz-streetFrame.xy)/streetFrame.z,realPoint.y-'+region.base.toFixed(2)+');'
     ].join('\n'));
     shader.fragmentShader=palette+'uniform sampler2D streetSun;varying vec3 streetUv;\n'+shader.fragmentShader.replace('#include <map_fragment>',[
       '#include <map_fragment>',
       // Thin out foliage at the orbit lens, also in first person.
       foliated?'if(vViewPosition.z<2.9&&smoothstep(.68,2.9,vViewPosition.z)<fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00583)))))discard;':'',
       'vec3 shelter=texture2D(streetSun,streetUv.xy).rgb;',
       'float rise=max(0.,streetUv.z-(shelter.b*146.-36.));',
       cap?'float level=1.-smoothstep(.48,1.37,rise);':roofs?'float level=1.-smoothstep(.22,2.14,rise);':'float level=1.-smoothstep(.16,1.21,rise);',
       cap?'float ao=.29+.71*shelter.r;':roofs?'float ao=.61+.39*shelter.r;':'float ao=.52+.48*shelter.r;',
       cap?'vec3 glaze=mix(vec3(.57,.64,.77),vec3(1.),shelter.g);':'vec3 glaze=mix(vec3(.77,.81,.89),vec3(1.),shelter.g);',
       // Keep the authored white and gold. Shift only the blue
       // glazed areas, consistently by plot and independently of the eye.
       roofs?'float cobalt=smoothstep(.024,.117,diffuseColor.b-max(diffuseColor.r,diffuseColor.g)); diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.62,1.29,.81),vec3(1.13,.82,1.11),glazeTone),cobalt);':'',
       'diffuseColor.rgb*=mix(vec3(1.),glaze*ao,level);'
     ].join('\n'));
   };
 }
 // The final four UV stone courses descend to the same clay as the bank.
 // Work before modelMatrix so the atlas and the world use the same origin.
 const roadWear=`
    vec3 roadDust(sampler2D dirt,sampler2D grit,vec2 p,vec2 dx,vec2 dz,vec2 lane,vec3 stone){
      float wash=textureGrad(dirt,p*.057,dx*.057,dz*.057).r;
      float stroke=textureGrad(dirt,p*.184,dx*.184,dz*.184).r;
      vec2 drift=(vec2(wash,stroke)-.5)*.15;
      float chip=textureGrad(grit,p*.19+drift,dx*.19,dz*.19).g-.47;
      float wear=(stroke-.5)*.84+(wash-.5)*.61+.3*chip;
      vec4 clay=southClay(lane,wear,stroke,chip);
      float edge=smoothstep(1.12,2.47,abs(lane.x));
      float sand=smoothstep(-14.9,-4.1,lane.y+4.8*edge+6.7*wear+1.9*chip);
      return mix(stone,clay.rgb,sand*(1.-smoothstep(3.3,4.,abs(lane.x))));
    }
 `;
 // The hill crowns above the stone at the bend. Reproject the scan's top
 // UV island there so the cobbles continue beneath the same drifting dust.
 // The bilinear UV coefficients fit the 53 top vertices to within 4e-8.
 const roadBed=`
    uniform vec4 laneCourse[8];
    uniform sampler2D laneFace;
    vec4 buriedStone(vec2 p,vec2 dx,vec2 dz){
      for(int i=0;i<8;i+=2){
        vec4 u=laneCourse[i],v=laneCourse[i+1];
        mat2 frame=mat2(u.x,v.x,u.y,v.y);
        vec2 tile=frame*(p-u.zw);
        if(max(abs(tile.x),abs(tile.y))>2.5)continue;
        vec2 uv=vec2(.48923445+.16842105*tile.x+.00271132*tile.y+.0061244*tile.x*tile.y,
                     .48644338+.14864434*tile.y);
        mat2 slope=mat2(.16842105+.0061244*tile.y,0.,.00271132+.0061244*tile.x,.14864434)*frame;
        vec3 face=textureGrad(laneFace,uv,slope*dx,slope*dz).rgb;
        return vec4(face,1.-smoothstep(2.02,2.5,abs(tile.x)));
      }
      return vec4(0.);
    }
 `;
 function southPavers(source){
   const mat=source.clone();
   mat.customProgramCacheKey=()=>'LusgateRidingRoad';
   mat.onBeforeCompile=shader=>{
     source.onBeforeCompile(shader);
     if(!causeway?.southShader)return;
     shader.uniforms.laneSoil={value:causeway.map};
     shader.uniforms.laneGrit={value:causeway.trackStone};
     const point='varying vec2 laneWorld;\n';
     shader.vertexShader=point+shader.vertexShader.replace('realPoint=modelMatrix*realPoint;',
       `laneWorld=realPoint.xz+vec2(${region.x.toFixed(1)},${region.z.toFixed(1)});
        realPoint=modelMatrix*realPoint;`);
     shader.fragmentShader=point+causeway.southShader+roadWear+'uniform sampler2D laneSoil,laneGrit;\n'+
       shader.fragmentShader.replace('#include <map_fragment>',`
         #include <map_fragment>
         vec2 lane=southLane(laneWorld);
         vec2 dx=dFdx(laneWorld),dz=dFdy(laneWorld);
         if(lane.y> -22.&&abs(lane.x)<4.)
           diffuseColor.rgb=roadDust(laneSoil,laneGrit,laneWorld,dx,dz,lane,diffuseColor.rgb);
       `);
   };
   return mat;
 }
 // The hill shader samples the paving atlas, the bank and the sun map.
 // Link it as soon as those real surfaces are available, overlapping the
 // most expensive terrain program with the remaining model transfers.
 let rows;
 const laneCourse=[];
 function prepareHill(){
   rows=LusgateCivic.build(LusgateTown,LusgateLanes,LusgateLayout,LusgateBridle,LusgateStreets).rows;
   for(const [kind,m,band]of rows)if(kind==='plinth'&&band==='outer-lane'&&m[11]>138){
     const det=m[0]*m[10]-m[2]*m[8];
     laneCourse.push(new T.Vector4(m[10]/det,-m[2]/det,m[3],m[11]),new T.Vector4(-m[8]/det,m[0]/det,0,0));
   }
   const hill=glbs.hill.scene.getObjectByProperty('isMesh',true);
   sunmap=hill.material.aoMap;bounds=hill.material.userData.daylight;
   sunmap.anisotropy=Math.min(4,maxAniso);
   if(!hill.material.userData.weave){
     trailAttribute(hill.geometry);
     grassMaterial(hill.material,...batch.grass);
     LusgateStreets.shade?.(hill.material);
   }
   // Both exterior surfaces need their final shader before the first link.
   // Reuse the binding on an interrupted load, just like the GLB templates.
   glbs.plinth.scene.traverse(o=>{if(o.isMesh)dressStreet(o.material,'plinth')});
   batch.floor??=bindLusgateFloor(T,glbs);
   if(causeway)prime?.('hill',glbs.hill.scene);
 }
 await load(street,low?3:6,true);
 progress?.(.81,'layout');
 if(!sunmap)prepareHill();
 prime=null;
 delete window.LusgateFacades;
 if(!platform.frame||batch.player&&nearDoor(batch.player))await furnish();
 // The close blades retain the original scan's vertices, indices and UVs.
 region.harvestScan=()=>glbs.grass?.scene.getObjectByProperty("isMesh",true);
 region.sward={sunmap,bounds,detail,grove:{pine:glbs.pine,grove:glbs.grove,cypress:glbs.cypress,spire:glbs.spire},
    scan:region.harvestScan()};
 const neighbors=LusgateNeighbors.populate(T,scene,glbs,region,low);
 const belfry=LusgateChime.build(T,glbs['lu-belfry']);
 const {bell}=LusgateTour;
 belfry.object.position.set(bell.x,bell.y,bell.z);
 belfry.object.rotation.y=bell.a;
 scene.add(belfry.object);
 let lastPull;
 LusgateReturns.reuse(T,glbs,detail);
 const rooms=createLusgateRooms(T,scene,region,glbs,LusgateLeaves,batch.floor);delete window.LusgateLeaves;
 const sets=new Map(),groupList=[],stamps=[];
 // The stone, relief and sapphire are one textured scan. Pulse the actual
 // jewel and the tips of the gold rays, never a screen-space marker.
 function dressSeal(source,id){
    const mat=source.clone(),signal={value:0};
    stamps.push([id,signal]);
    mat.customProgramCacheKey=()=>'Lusgate-seal';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.sealLight=signal;
      shader.vertexShader='varying vec3 stonePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nstonePoint=position;');
      shader.fragmentShader='uniform float sealLight;varying vec3 stonePoint;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
 #include <emissivemap_fragment>
 vec3 delta=stonePoint-vec3(-.027492,.678718,.15582);
 float radius=length(delta.xy);
 float crystal=1.-smoothstep(.045,.064,radius);
 float rays=(1.-smoothstep(.196,.239,radius))*smoothstep(.028,.25,diffuseColor.r-diffuseColor.b);
 float glow=1.-smoothstep(.02,.092,abs(delta.z));
 totalEmissiveRadiance+=glow*sealLight*(crystal*vec3(.19,1.42,2.69)+rays*vec3(.73,.4,.072));`);
    };
    return mat;
 }
 const exteriorFlags=['podium','tread','plinth','backs','backlane','backarcade','town','terrace','ridge','vista','hill','pine','grove','clump','blade','grass','waterway','spire','cypress'];
 const pale=['paving','block','window','threshold','west','balcony','niche','rail','landing','flight','baluster','guard','portal'];
 const instances={};let wheel=null;
 const channels=LusgateAqueduct.assemble(rows);
 for(const [kind,m,band]of channels.rows){
    if(!glbs[kind]){
      if(['crown','lantern'].includes(kind))continue;
      throw Error('装配缺件 · '+kind);
    }
    const split=band==='ground'&&kind==='paving'?floor(m[11]/24):band==='patrol'&&['rail','paving'].includes(kind)?floor(m[3]/26):'';
    const key=kind+'#'+band+'/'+split;
    if(!sets.has(key))sets.set(key,{kind,band,matrices:[]});
    const matrix=new T.Matrix4().set(...m);
    sets.get(key).matrices.push(matrix);
    instances[kind]=(instances[kind]||0)+1;
    if(kind==='lantern')lightsOnWall.push(new T.Vector3(0,-.224,.30).applyMatrix4(matrix));
 }
 const post=(d,obj,kind)=>{
    obj.name=kind+' · '+d.band;
    obj.castShadow=!['backs','backlane','plinth','backarcade','ridge','hill','blade','clump','spire','grove','vista','cord'].includes(kind)&&(!low||!['baluster','guard','guide','rail','lantern'].includes(kind));
    obj.receiveShadow=!['backs','backlane','plinth','backarcade','ridge','spire','grove','vista'].includes(kind);
    obj.matrixAutoUpdate=false;obj.frustumCulled=true;
    obj.detail=detail.get(obj.geometry)?[obj.geometry,detail.get(obj.geometry)]:null;
    // Each distant house uses the full original mesh at street level.
    const type=LusgateCivic.family[kind];
    if(type&&type!==kind){
       const original=glbs[type].scene.getObjectByProperty('isMesh',true);
       obj.detail=[original.geometry,obj.geometry];
       obj.material=original.material;
    }
    scene.add(obj);d.draw.push(obj);
 };
 const idMat=new T.Matrix4();
 for(const d of sets.values()){
   const {kind,band,matrices}=d;
   const s=glbs[kind].scene;
   d.draw=[];
   d.lo=[Infinity,Infinity,Infinity];d.hi=[-Infinity,-Infinity,-Infinity];
   for(const m of matrices)for(let a=0;a<3;a++){
      const n=m.elements[a+12];
      d.lo[a]=min(n,d.lo[a]);d.hi[a]=max(n,d.hi[a]);
   }
   d.reach=({arch:232,watch:64,belfry:38,waterway:52,paving:23,rail:24,balcony:27,portal:32,spire:60,clump:20,grass:26,cypress:41,terrace:45,pine:41,lantern:14,urn:19,ivy:16,crest:24,block:14})[kind]||21;
   if(band.startsWith('garden:'))d.reach=6.8;
    d.lvl=Number(band.split(':')[1]);d.line=band.split(':')[0];
   d.inner=['line','wall','stairs'].includes(d.line);
   d.exterior=exteriorFlags.includes(kind);
   s.traverse(o=>{
    if(!o.isMesh)return;
    let mat=o.material;
    if(LusgateStreets.assets[kind]||['paving','podium','tread','plinth','sill','cypress','spire','pine','grove','backs','backlane','town','terrace','ridge','vista','grass','clump','blade','urn'].includes(kind))dressStreet(mat,kind);
    if(kind==='plinth'&&band==='outer-lane')mat=southPavers(mat);
    if(LusgateCivic.family[kind]){
      const type=LusgateCivic.family[kind];
      const high=glbs[type].scene.getObjectByProperty('isMesh',true).material;
      dressStreet(high,type);rooms.cut(high,type);
      d.reach=17.4;
    }
    if(kind==='lu-stamp')mat=dressSeal(mat,band.split(':')[1]);
    if(kind==='lu-horse')LusgateStreets.grazing(mat);
    if(kind==='lu-spring'||kind==='lu-trough')LusgateStreets.water?.(mat,kind);
    if(kind==='waterway')LusgateAqueduct.water(mat,windTime,low,channels.mouths);
    if(kind==='hill'){
      mat.color.set(0xe8faf5);mat.roughness=1;
    }
    if(kind==='pine'||kind==='grove')mat.color.set(0xd0e2ce);
    if(matrices.length>1||d.line==='line'){
      const inst=new T.InstancedMesh(o.geometry,mat,matrices.length);
      matrices.forEach((m,j)=>inst.setMatrixAt(j,idMat.multiplyMatrices(m,o.matrixWorld)));
      inst.computeBoundingSphere();post(d,inst,kind);
      if(kind==='guide'&&d.line==='line'&&glbs.cord){
        const far=glbs.cord.scene.getObjectByProperty('isMesh',true);
        const lite=new T.InstancedMesh(far.geometry,far.material,matrices.length);
        matrices.forEach((m,j)=>lite.setMatrixAt(j,idMat.multiplyMatrices(m,far.matrixWorld)));
        lite.computeBoundingSphere();post(d,lite,'cord');
      }
    }else{
      const mesh=new T.Mesh(o.geometry,mat);
      mesh.matrix.multiplyMatrices(matrices[0],o.matrixWorld);post(d,mesh,kind);
      if(kind==='crown'&&o.name==='Pulley')wheel={mesh,origin:mesh.matrix.clone(),radius:o.userData.wheelRadius,spin:new T.Matrix4()};
    }
   });
   groupList.push(d);
 }
 const streets=LusgateStreetLOD.create(T,scene,groupList,low,raw);
 globalThis.LusgateDrapes?.bind(T,glbs,windTime)?.(scene);
 progress?.(.85,'assembled');
 function dynamic(k,x,y,z){
    if(!glbs[k])return;
    const obj=glbs[k].scene.clone(true);
    obj.position.set(x,y,z);
    obj.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}});
    scene.add(obj);return obj
 }
 const deck=dynamic('deck',cx,0,0),hitch=dynamic('hitch',cx,0,0);
 const weight=dynamic('weight',cx-2.13,79.48,0);
 const gates=stops.map(y=>{
   const obj=dynamic('gate',cx+1.82,y-.02,0);
   const floor=new T.Plane(new T.Vector3(0,1,0),-region.base-y+.011);
   obj.traverse(o=>{if(!o.isMesh)return;o.material=o.material.clone();o.material.clippingPlanes=[floor];o.material.clipShadows=true});
   return obj;
 });
 function cable(x){
   if(!glbs.cable)return ()=>{};
   const part=glbs.cable.scene.getObjectByProperty('isMesh',true); // full-length section
   const matRope=part.material.clone();
   matRope.clippingPlanes=[new T.Plane(new T.Vector3(0,-1,0),region.base+82.519)];
   const mesh=new T.InstancedMesh(part.geometry,matRope,44);mesh.frustumCulled=false;
   mesh.receiveShadow=true;scene.add(mesh);
   return y=>{
     const height=82.515-y,count=Math.ceil(height/unit),n=unit,mat=new T.Matrix4();
     mesh.count=count;
     for(let j=0;j<count;j++){
       mat.makeScale(1,n/unit,1);mat.setPosition(x,y+j*n,0);
       mesh.setMatrixAt(j,mat.multiply(part.matrixWorld))
     }
     mesh.instanceMatrix.needsUpdate=true;
   }
 }
 const tail=cable(cx-2.13),rope=cable(cx-1.4);
 let light,hem;
 function lighting(p){
    const dist=hypot(p.x-cx,p.z);
    const alpha=V.clamp((8.5-abs(p.z))/2.62,0,1)*V.clamp((R-p.y)/2.34,0,1)*V.clamp((12.6-abs(p.x))/3.7,0,1);
    const inside=alpha>.8;
    const k=alpha;
    hem.intensity=1.4+.13*k;
    light.intensity=2.76-.36*k;
    if(k>0){
      const here=new T.Vector3(p.x,p.y+1.21,p.z);
      lightsOnWall.sort((a,b)=>a.distanceToSquared(here)-b.distanceToSquared(here));
    }
    lights.forEach((l,j)=>{
      if(k&&lightsOnWall[j]){
        l.color.set(0xffb75b);l.position.copy(lightsOnWall[j]);
        l.intensity=4.65*k;
      }else l.intensity=0;
    });
    for(const g of groupList){
      const closest=hypot(max(0,g.lo[0]-p.x,p.x-g.hi[0]),max(0,g.lo[1]-p.y,p.y-g.hi[1]),max(0,g.lo[2]-p.z,p.z-g.hi[2]));
      const far=closest>g.reach*(low?.68:1);
      if(g.line==='stoop'||g.line==='inner-stoop'){
         const show=closest<(g.line==='stoop'?(low?30:53):12);
         for(const mesh of g.draw)mesh.visible=show;
         continue;
      }
      if(g.line==='trim'||g.kind==='lu-fence'||g.kind==='lu-pot'){
         const limit=g.kind.startsWith('lu-return-')?(low?28:47):g.line==='trim'?(low?38:62):(low?53:90);
         for(const mesh of g.draw)mesh.visible=closest<limit;
       }
       if(g.far!==far){for(const mesh of g.draw)if(mesh.detail)mesh.geometry=mesh.detail[far?1:0];g.far=far}
      if(!g.inner&&g.band!=='patrol'&&g.band!=='entry'&&!g.exterior) continue;
      let show=true,levelDist=0;
      if(g.inner){
        levelDist=abs(p.y/rise-.5-g.lvl);
        if(g.line==='wall'){
          if(g.kind==='lantern')show=closest<(low?21:36);
          else if(inside&&dist<4.4)show=levelDist<4.5||g.kind.includes('window')||g.kind==='west';
        }else{
          const visibleHall=dist<13.3;
          show=g.kind==='balcony'||visibleHall&&levelDist<(low?3.35:4.95);
        }
      }else if(g.band==='entry')show=!inside||p.y<27;
      else if(g.band==='patrol')show=!inside||p.y>R-30;
      else if(g.line.startsWith('bank_'))show=p.y<49&&abs(Number(g.line.split('_')[1])*17+8.5-p.z)<(low?43:71);
      if(g.line==='line'&&g.kind==='guide'&&g.draw.length>1){
         const near=levelDist<(low?1.3:2.25)&&dist<9.25;
         g.draw[0].visible=show&&near;g.draw[1].visible=show&&!near;
      }else for(const mesh of g.draw)mesh.visible=show;
    }
 }
 const R=V.stops[3];
 let lastY=NaN;
 function sync(w,time){
    const {lift,p}=w;
    if(lift.y!==lastY){
       lastY=lift.y;
       deck.position.y=lift.y;
       if(wheel){wheel.mesh.matrix.multiplyMatrices(wheel.origin,wheel.spin.makeRotationZ(lift.y/wheel.radius));wheel.mesh.matrixWorldNeedsUpdate=true}
       if(hitch)hitch.position.y=lift.y;
       weight.position.y=lift.counterweight+.88;
       tail(weight.position.y+.805);rope(lift.y+1.09);
    }
    gates.forEach((gate,i)=>{
      const a=lift.gateAt(i);gate.position.y=stops[i]-.02-a*.94;
      gate.visible=a<.997&&Math.abs(p.y-stops[i])<(low?19:42);
    });
    lighting(p);
    if(furnished)rooms.sync(w,time,lights,hem);
    if(w.chime!==lastPull){
      lastPull=w.chime;
      if(time-lastPull<1.4)belfry.ring(lastPull);
    }
    belfry.update(time);
 }
 return ({scene:root,sun,hemi,causeway:road,renderer})=>{
   causeway=road;
   root.add(scene);
   root.background=new T.Color(0xa9d9fc);
   root.fog=new T.FogExp2(0xc5deec,.00312);
   light=sun;hem=hemi;
   sun.color.set(0xffe4b5);
   hemi.color.set(0xfffaf2);hemi.groundColor.set(0xc4b4af);
   let scheduled=furnished,roomQueued=false;
   const prepareRoom=warmLusgateRoomMaps(glbs,renderer,platform);
   return {sky,waiting,update({s,dt,camera,atlas}){
     if(!scheduled){
       scheduled=true;
       platform.frame(()=>platform.idle(scheduleRooms,240));
     }
     // Only the glazing adds an emissive map to the street's PBR program.
     // Both room types share it. Queue the first real pane as it arrives.
     if(!roomQueued&&!atlas){
       const room=glbs['lu-inner-town']||glbs['lu-inner-terrace'];
       if(room){
         roomQueued=true;
         room.scene.traverse(o=>{if(o.isMesh&&o.material.emissiveMap)region.queueWarm?.(o)});
       }
     }
     windTime.value=s.time;
     const walk=s.arch?.world;
     const foot=s.arch?.active?walk.p:{x:s.player.x-region.x,z:s.player.z-region.z,y:(s.player.y||0)-region.base};
     neighbors(walk,s.time,dt||0);
     const feed=walk?.feed;
     LusgateStreets.feeding.value=[feed?.x||0,feed?.z||0,Number.isFinite(feed?.at)?feed.at:-100];
     if(LusgateStreets.time)LusgateStreets.time.value=s.time;
     if(s.arch?.active){
       if(furnished&&!atlas)prepareRoom?.(foot);
       sync(s.arch.world,s.time);
       const pulse=.73+.38*Math.sin(s.time*3.4);
       for(const [id,signal] of stamps)signal.value=s.worldEvents[id]?.048:pulse;
     }else{
       lighting(foot);
     }
     streets(camera,foot,atlas);
   }};
 };
}
