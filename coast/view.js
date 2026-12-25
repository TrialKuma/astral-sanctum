"use strict";
// Resolve the horizontal camera arm against both water curtains. A metre
// sample can move 2.71 m under the northern vertex shader. Test the whole
// player-to-eye path, including oblique approaches between its samples.
function makeCurtainCamera(){
  let previous,extension=1;
  const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  return function fit(bank,focus,sn,cs,lead,reach,rise,tilt,tangent,dt,snap,limitArm){
    if(!bank&&!limitArm){previous=null;extension=1;return;}
    const run=reach-lead,baseX=focus.x+sn*lead,baseZ=focus.z+cs*lead;
    const slope=rise/run;
    let limit=limitArm?limitArm(baseX,baseZ,focus.y,sn,cs,run,slope):run;
    if(bank)for(const a of bank){
      const x=a.x-baseX,z=a.z-baseZ,along=x*sn+z*cs;
      if(along<=0||along>=limit+4)continue;
      const side=Math.abs(x*cs-z*sn);
      // Feather the edges before the turn clips the sheet. Low crests
      // that lie below the sight line don't require a shorter arm.
      const across=ease((side-3.55)/(1+along*.22));
      if(across===1)continue;
      const over=ease((focus.y+along*slope-a.top-4)/7);
      const near=Math.max(.3,along-3.8);
      limit=Math.min(limit,near+(run-near)*Math.max(across,over));
    }
    const fraction=limit/run;
    // Retract on the very frame that would cross water. Ease back out,
    // independent of the player's chosen distance or camera heading.
    extension=snap||previous!==bank?fraction:Math.min(fraction,
      extension+(fraction-extension)*(1-Math.exp(-dt*7)));
    previous=bank;
    if(extension>.99999){extension=1;return;}
    const arm=run*extension;
    // Widen the lens first. Only lift the view when almost against the
    // bank, keeping the runner's original position on the screen.
    const minRise=Math.min(rise,Math.max(6,Math.min(14,reach*tangent*.92)));
    const up=Math.hypot(rise*extension,minRise*(1-extension)**2);
    const pitch=Math.atan2(up,arm);
    const projected=Math.tan(Math.atan2(rise,run)-tilt)/tangent;
    const lens=Math.min(tangent*Math.hypot(run,rise)/Math.hypot(arm,up),
      Math.tan(Math.min(.49,pitch*.56)));
    return {reach:lead+arm,rise:up,tilt:pitch-Math.atan(projected*lens),tangent:lens};
  };
}

// The first travel keeps the original framing. Continuing past the low
// orbit closes the boom to a shoulder view, then to the eyes.
function makeFieldPitch(){
  let target=0,current=0;
  const smooth=v=>v<=0?0:v>=1?1:v*v*(3-2*v);
  return {
    adjust(delta){
      if(Number.isFinite(delta))target=Math.max(-2.5,Math.min(1,target+delta));
    },
    reset(){target=0;},
    get walking(){return target< -1;},
    get approach(){return smooth(-current-1);},
    get eyes(){return smooth((-current-2)*2);},
    degrees(dt,normal,close,room,panorama){
      current+=(target-current)*(1-Math.exp(-dt*(current< -1||target< -1?13:23)));
      if(Math.abs(target-current)<.0001)current=target;
      const low=20-4*close+6*room,high=56-7*close;
      // Ease the tilt back toward the authored reveal only while the entire
      // hall is framed. Leaving it restores the player's own angle.
      return normal+Math.min(1,Math.abs(current))*((current<0?low:high)-normal)*(1-.7*panorama);
    }
  };
}

// Only interrupt an opaque surface where it lies in front of the projected
// body. A shared screen pattern gives overlapping planks, panes and leaves
// the same coverage as a single surface. The rest still writes real depth,
// receives light and casts its normal shadow, even at arm's length.
function makeCoastSight(T,gl){
  const samples=gl.getParameter(gl.SAMPLES);
  const hero={value:new T.Vector4(0,0,0,0)},mark={value:new T.Vector4(0,0,0,0)},cache=new WeakMap();
  const profile={value:new T.Vector4()},point=new T.Vector3();
  let subject,head;
  function locate(point,camera,x,y,z,radius){
    point.set(x,y,z,1).applyMatrix4(camera.matrixWorldInverse);
    point.w=point.z<-.1?radius:0;
  }
  // Project boots and the live head onto the same plane. The window follows
  // a lean or roll without extending past the character's crown.
  function update(camera,actor,enemy,floor){
    hero.value.w=mark.value.w=0;
    if(!actor)return;
    if(subject!==actor){
      subject=actor;
      head=actor.getObjectByName("head")||actor.getObjectByName("H_Head");
    }
    const p=actor.position,c=hero.value;
    locate(c,camera,p.x,p.y+1.24,p.z,1);
    // The walking camera already stops on the player's side of a wall.
    if(c.z> -4.5){c.w=0;return;}
    point.set(p.x,p.y+.21,p.z).applyMatrix4(camera.matrixWorldInverse);
    const x=point.x*c.z/point.z-c.x,y=point.y*c.z/point.z-c.y;
    if(head)head.getWorldPosition(point);
    else point.set(p.x,p.y+2.18,p.z);
    point.y=Math.max(p.y+.91,point.y+.09);
    point.applyMatrix4(camera.matrixWorldInverse);
    profile.value.set(x,y,point.x*c.z/point.z-c.x-x,point.y*c.z/point.z-c.y-y);
    if(enemy){
      const size=Math.min(2.45,Math.max(.65,enemy.site.size*1.12));
      locate(mark.value,camera,enemy.x,floor+size,enemy.z,size);
    }
  }
  function prepare(material){
    material.alphaToCoverage=samples>=4&&!material.transparent&&!material.alphaTest;
    return material;
  }
  function shade(shader,{target=false,skip="",test="true",amount=.65}={}){
    shader.uniforms.coastPlayer=hero;shader.uniforms.coastProfile=profile;
    if(target)shader.uniforms.coastEnemy=mark;
    const eye="varying vec3 coastEye;\n";
    shader.vertexShader=eye+shader.vertexShader.replace("#include <project_vertex>",`
      #include <project_vertex>
      coastEye=mvPosition.xyz;
      ${skip}
    `);
    shader.fragmentShader=eye+`
      uniform vec4 coastPlayer,coastProfile;
      ${target?"uniform vec4 coastEnemy;":""}
      float coastCover(vec4 centre, bool player){
        if(centre.w<=0.||coastEye.z>=0.)return 0.;
        vec3 delta=coastEye-centre.xyz;
        // A tall object behind the shoulders can be closer in camera Z.
        // Remove the vertical component, then compare horizontal depth.
        float ahead=delta.z-dot(delta,viewMatrix[1].xyz)*viewMatrix[1].z;
        if(ahead<=.025)return 0.;
        vec2 offset=(coastEye.xy*(centre.z/coastEye.z)-centre.xy)/centre.w;
        if(any(greaterThan(abs(offset),vec2(1.7,2.))))return 0.;
        float depth=smoothstep(.025,.31,ahead);
        if(!player)return depth*(1.-smoothstep(.48,.91,length(offset*vec2(1.,.78))));
        vec2 base=offset-coastProfile.xy,axis=coastProfile.zw;
        float t=clamp(dot(base,axis)/max(.01,dot(axis,axis)),0.,1.);
        float width=.37+.16*smoothstep(.02,.22,t)-.27*smoothstep(.68,.98,t);
        float edge=length(base-t*axis)-width;
        float foot=mix(.76,1.,smoothstep(.015,.25,t));
        return depth*foot*(1.-smoothstep(-.16,.21,edge));
      }
    `+shader.fragmentShader.replace("#include <clipping_planes_fragment>",`
      #include <clipping_planes_fragment>
      float cover=0.;
      if(${test}){
        cover=${amount}*coastCover(coastPlayer,true);
        ${target?"cover=max(cover,.51*coastCover(coastEnemy,false));":""}
        if(cover>0.){
          float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
          #ifdef ALPHA_TO_COVERAGE
            // Soften the bands between four-sample coverage levels.
            cover=clamp(cover+.23*(grain-.5),0.,.74);
          #else
            if(grain<cover)discard;
          #endif
        }
      }
    `).replace("#include <opaque_fragment>",`
      #include <opaque_fragment>
      #ifdef ALPHA_TO_COVERAGE
        gl_FragColor.a=1.-cover;
      #endif
    `);
  }
  // Shared GLB materials also occur on props that must never be cut away.
  // Keep their paint hooks intact and reuse one variant per source material.
  function material(source){
    if(!cache.has(source)){
      const copy=prepare(source.clone());
      copy.customProgramCacheKey=()=>source.customProgramCacheKey()+"-coast-cover";
      copy.onBeforeCompile=(shader,renderer)=>{
        source.onBeforeCompile.call(copy,shader,renderer);
        shade(shader,{target:true});
      };
      cache.set(source,copy);
    }
    return cache.get(source);
  }
  function protect(root){
    root.traverse(o=>{
      if(o.isMesh&&o.material)o.material=Array.isArray(o.material)?o.material.map(material):material(o.material);
    });
  }
  return {update,shade,protect,prepare};
}

async function makeCoastView(canvas,mapLabels,numberLayer,library,sceneryReady,assets,spawnPoint){
  const T=window.RiftFileThree,platform=CoastPlatform.browser;
  const world=globalThis.GrandeWorld;
  const {autumn}=library,region=world?null:window.Grande?.region;
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,library.detail==="full"?2:autumn?1.25:1.65));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  const scene=new T.Scene(),mapCamera=new T.OrthographicCamera(-20,20,20,-20,.1,2000);
  // The root stays at the origin. Only visible branches need a transform
  // pass. Each such branch still traverses its full skeleton and sockets.
  scene.matrixAutoUpdate=false;
  scene.matrixWorldAutoUpdate=false;
  const playCamera=new T.PerspectiveCamera(20,1,.25,850);
  let camera=playCamera;
  scene.background=new T.Color("#275762");
  const groundCamera=createGroundCamera(T,scene);
  const hemi=new T.HemisphereLight("#eaf6ff","#96b2a9",1.53);scene.add(hemi);
  const sun=new T.DirectionalLight("#ffebd0",2.43);
  sun.castShadow=true;const shadowResolution=library.detail==="light"?1024:2048;sun.shadow.mapSize.set(shadowResolution,shadowResolution);sun.shadow.bias=-.00035;sun.shadow.normalBias=.07;
  scene.add(sun,sun.target);
  if(autumn){
    hemi.color.set("#e4f2ff");hemi.groundColor.set("#ac9994");hemi.intensity=1.34;
    sun.color.set("#ffebc5");sun.intensity=2.24;
  }
  // Both terrain textures are seamless in world space, including across mesh boundaries.
  function groundTexture(gravel) {
    const tile=document.createElement("canvas"); tile.width=tile.height=192;
    const ctx=tile.getContext("2d"),random=CoastArt.rng(gravel?71:321);
    ctx.fillStyle=gravel?"#eee9df":"#ecebdd";ctx.fillRect(0,0,192,192);
    for(let j=0;j<(gravel?4600:2500);j++){
      const x=random()*192,y=random()*192,w=random()*1.8+.4;
      ctx.fillStyle=j%3?"rgba(91,85,59,.17)":"rgba(255,252,230,.78)";
      ctx.fillRect(x,y,w,gravel?w*.65:.9);
      if(!gravel&&j%9===0){
        ctx.strokeStyle="rgba(81,92,58,.2)";ctx.lineWidth=.8;ctx.beginPath();
        ctx.moveTo(x,y);ctx.lineTo(x+2,y-3);ctx.moveTo(x,y);ctx.lineTo(x-1.2,y-2);ctx.stroke();
      }
    }
    const texture=new T.CanvasTexture(tile);
    texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    return texture;
  }
  const stone=new T.MeshStandardMaterial({vertexColors:true,roughness:.94,metalness:.025,side:T.DoubleSide});
  const ground=stone.clone(),trail=stone.clone();
  if(!region){ground.map=groundTexture(false);trail.map=groundTexture(true);}
  const tideClock={value:0},waveStrength={value:1},water=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  water.onBeforeCompile=shader=>{
    shader.uniforms.tideClock=tideClock;shader.uniforms.waveStrength=waveStrength;
    shader.vertexShader="varying vec2 chartWater;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nchartWater = position.xz;");
    shader.fragmentShader="varying vec2 chartWater;\nuniform float tideClock;\nuniform float waveStrength;\n"+shader.fragmentShader.replace("#include <color_fragment>",[
      "#include <color_fragment>",
      "vec2 p = chartWater;",
      "float sweep = sin(p.y*1.83 + p.x*.31 + 1.14*sin(p.x*.33+p.y*.16) + tideClock*.8);",
      "float swell = sin(p.x*.61-p.y*.37+.72*sin(p.y*.49-tideClock*.16));",
      "float ripple = smoothstep(.89,.998,sweep)*smoothstep(.31,.93,swell);",
      "diffuseColor.rgb *= .97+.036*sin(p.x*.14+p.y*.26+tideClock*.27);",
      "diffuseColor.rgb += vec3(.050,.090,.081)*ripple*waveStrength;"
    ].join("\n"));
  };
  const foam=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const timber=stone.clone();timber.map=library.brushwork;
  const portGrass=new T.MeshStandardMaterial({...library.grass,vertexColors:true,side:T.DoubleSide,roughness:1,normalScale:new T.Vector2(.53,.53)});
  const portPath=new T.MeshStandardMaterial({...library.gravel,vertexColors:true,side:T.DoubleSide,roughness:.97,normalScale:new T.Vector2(.49,.49)});
  const withRunner=!!(assets||library.runner);
  if(withRunner){portGrass.normalScale.setScalar(.22);portPath.normalScale.setScalar(.24);}
  portGrass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",
      withRunner?"diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.69,.97,1.65),vColor.rgb*vec3(.68,.86,.96),.61);":
        "diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.83,.97,1.55),vColor.rgb,.32);");
  };
  portPath.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",
      withRunner?"diffuseColor.rgb=vColor.rgb*vec3(1.,.966,.94)*(.65+diffuseColor.g*.89);":
        "diffuseColor.rgb=vColor.rgb*(.405+diffuseColor.g*1.428);");
  };
  if(autumn&&!region)AutumnCoast.paint(T,portGrass,portPath);
  const surfaces={ground,trail,structure:stone,timber,water,foam};
  function mesh(part){
    const geo=new T.BufferGeometry();
    geo.setAttribute("position",new T.BufferAttribute(part.vertices,3));
    geo.setAttribute("color",new T.BufferAttribute(part.colors,3));
    if(part.indices)geo.setIndex(new T.BufferAttribute(part.indices,1));
    if(part.uvs)geo.setAttribute("uv",new T.BufferAttribute(part.uvs,2));
    geo.setAttribute("normal",new T.BufferAttribute(part.normals,3));
    const [x,y,z,r]=part.sphere;
    geo.boundingSphere=new T.Sphere(new T.Vector3(x,y,z),r);
    const port=part.zone==="port";
    const surface=port&&part.kind==="ground"?portGrass:port&&part.kind==="trail"?portPath:surfaces[part.kind];
    const o=new T.Mesh(geo,surface);o.name=part.name;
    o.castShadow=part.kind==="structure"||part.kind==="timber";o.receiveShadow=["ground","trail","structure","timber"].includes(part.kind);
    return port&&["trail","ground"].includes(part.kind)?terrainTiles(T,o):o;
  }
  const tiles=new Map(),landmarks=[],guides=[];
  // Materials and the GPU can be prepared while the chart worker is
  // building its terrain. The sampling callback runs only during play.
  let court,visitHall,dwelling;
  const surfaceAt=(x,z)=>visitHall?.surface(x,z)??court?.surface(x,z)??dwelling?.surface(x,z)??terrainAt(x,z);
  const drawTrail=createCoastGuideTrail(T,scene,surfaceAt);
  let trailPlan=null;
  const matCache=new Map();
  function material(hex,opacity=1){
    const k=hex+opacity;
    if(!matCache.has(k))matCache.set(k,new T.MeshBasicMaterial({color:hex,transparent:opacity<1,opacity,depthWrite:false,side:T.DoubleSide}));
    return matCache.get(k);
  }
  // Register the spell light before linking lit shaders. Changing the number
  // of lights after compile would make Three build a second set on first draw.
  const spellView=makeSpellView(T,scene,surfaceAt,material,camera);
  const sockets=makeCombatPresentation();
  spellView.preload(renderer);
  let releaseDepth;
  function warmDepth(){
    // The shadow pass links different programs from the colour pass. Queue
    // its common terrain, vegetation, rig and morph variants while the
    // character is in flight. No geometry is uploaded or drawn here.
    const previous=renderer.getRenderTarget();
    const depth=new T.WebGLRenderTarget(1,1),map=new T.Texture();
    const m=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    const pass=new T.Group();
    pass.traverse=visit=>{
      const geometry=new T.BufferGeometry();
      const node=new T.Mesh(geometry,m);
      // Three checks these against null. Undefined on a regular Mesh would
      // compile an instanced colour + morph variant that foliage never uses.
      node.instanceColor=null;node.morphTexture=null;
      function variant(side,uv,skin=false,instanced=false,morph=false){
        m.side=side;m.map=uv?map:null;
        node.isSkinnedMesh=skin;node.isInstancedMesh=instanced;
        geometry.morphAttributes=morph?{position:[{}],normal:[{}]}:{};
        visit(node);
      }
      variant(T.DoubleSide,true);
      variant(T.DoubleSide,true,false,true);
      variant(T.BackSide,false);
      variant(T.BackSide,true);
      variant(T.BackSide,true,true);
      variant(T.BackSide,false,true);
      variant(T.DoubleSide,false,true);
      variant(T.BackSide,true,true,false,true);
    };
    try{
      renderer.setRenderTarget(depth);
      renderer.compile(pass,camera,scene);
    }finally{
      renderer.setRenderTarget(previous);
      depth.dispose();map.dispose();
    }
    return ()=>m.dispose();
  }
  if(!library.runner&&!library.arrival&&spawnPoint){
    releaseDepth=warmDepth();
    renderer.getContext().flush();
  }
  const landscape=await sceneryReady;
  const terrainAt=region?Coast.floor:makePortSurface(landscape.groups);
  if(autumn&&!region)CoastFinish.surfaces(T,[portGrass,portPath,ground,trail],landscape,water,foam,tideClock);
  const flora=autumn&&!region?CoastFinish.flora(T,scene,landscape,tideClock):null;
  const contacts=autumn?CoastFinish.contacts(T,scene,surfaceAt):null;
  const season=autumn&&!region ? AutumnCoast.plant(T,scene,landscape,surfaceAt) : null;
  const quay=autumn&&!region&&window.HarborStreet?.ground(T,scene,landscape,surfaceAt);
  const pass=region?null:globalThis.CoastStoryView?.passage(T,scene,library.guild);
  const sight=makeCoastSight(T,renderer.getContext());
  const homes=Coast.homes&&createCoastHomesView(T,scene,Coast.homes,sight,library.detail,()=>{dirty=true;});
  const silhouette=homes&&createHomeSilhouette(T,scene);
  const city=region?null:window.GrandeCity?.build(T,scene,library,sight);
  const cityClip=new T.Frustum(),cityMatrix=new T.Matrix4(),cityBounds=new T.Box3();
  const cityOrigin=new T.Matrix4().makeTranslation(Grande.guildX,0,0);
  // Buildings are instanced by material, so Three cannot reject the houses
  // outside the viewport on its own. Include the shadow on sloping roads.
  function cityInFrame(box){
    if(cityClip.intersectsBox(box))return true;
    const span=(box.max.y-box.min.y+2)/(sun.position.y-sun.target.position.y);
    const dx=(sun.target.position.x-sun.position.x)*span;
    const dz=(sun.target.position.z-sun.position.z)*span;
    cityBounds.copy(box);
    cityBounds.min.y-=2;
    cityBounds.min.x+=Math.min(0,dx);cityBounds.max.x+=Math.max(0,dx);
    cityBounds.min.z+=Math.min(0,dz);cityBounds.max.z+=Math.max(0,dz);
    return cityClip.intersectsBox(cityBounds);
  }
  const curtain=region?null:window.GrandeCity?.curtain(T,scene,surfaceAt);
  const waterCamera=makeCurtainCamera();
  const people=region?null:window.GrandePeople?.build(T,scene,surfaceAt);
  let dirty=true,lastTextures=0;
  const venue=library.meridian;
  const halls=Coast.reaches&&createReachScene(T,scene,library,()=>{dirty=true;});
  const showSupplies=globalThis.createSupplyArt&&globalThis.GrandeSupplies&&createSupplyView(T,scene,surfaceAt,library.detail==="light",GrandeSupplies);
  const shrines=window.createWaypointArt?.({T,scene,renderer,camera:playCamera,surfaceAt,sight,detail:library.detail,origin:spawnPoint,onReady:()=>{dirty=true;}});
  const pinLayer=document.getElementById("beacon-pins");
  const beaconPins=pinLayer?Coast.waypoints.map(a=>{
    const tag=document.createElement("button");tag.type="button";tag.dataset.beacon=a.id;tag.hidden=true;
    tag.innerHTML="<i></i><span></span>";tag.lastChild.textContent=a.name;pinLayer.append(tag);
    return {a,tag};
  }):[];
  const silhouettes={mill:[4,12],beacon:[3.8,12],orrery:[3.5,9],belfry:[4.4,7],kiln:[3,5],cottage:[3.6,6],market:[3,4],sailShop:[3,4.9],chartHouse:[4.3,7.5],tideLight:[3.5,17.3],crane:[3,7]};
  const scenery=landscape.groups.map(mesh);
  for(const part of scenery)scene.add(part);
  for(const {x,y,z,lines,frameIndex} of landscape.guides){
    const face=document.createElement("canvas");face.width=640;face.height=lines.length*120+32;
    const ctx=face.getContext("2d");
    ctx.scale(2,2);
    const H=face.height/2,r=CoastArt.rng(167);
    const dye=ctx.createLinearGradient(0,0,0,H);
    dye.addColorStop(0,"#183536");dye.addColorStop(.47,"#285152");dye.addColorStop(1,"#183536");
    ctx.fillStyle=dye;ctx.fillRect(0,0,320,H);
    for(let j=0;j<210;j++){
      const x=r()*320,y=r()*H;
      ctx.strokeStyle=j%2?"#a7bd9f14":"#0a1a2427";ctx.lineWidth=r()+.21;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+63,y+5*r(),x+143,y-.8);ctx.stroke();
    }
    ctx.strokeStyle="#c79f62";ctx.lineWidth=2.25;ctx.strokeRect(5,4,310,H-8);
    ctx.globalAlpha=.52;ctx.lineWidth=1;ctx.strokeRect(10,9,300,H-18);
    for(let j=1;j<lines.length;j++){
      const y=8+j*60;ctx.fillStyle="#c3b07c";ctx.fillRect(39,y,242,1.2);
    }
    ctx.globalAlpha=1;ctx.textBaseline="middle";ctx.textAlign="center";
    ctx.shadowColor="#081917";ctx.shadowOffsetY=3;ctx.shadowBlur=2;
    lines.forEach((line,j)=>{
      ctx.font="700 38px 'Microsoft YaHei',sans-serif";ctx.fillStyle="#f4c56a";ctx.fillText(line[0],56,37+j*60);
      ctx.fillStyle="#fff3d1";ctx.font="700 39px 'Microsoft YaHei',sans-serif";ctx.fillText(line.slice(1).trim(),185,37+j*60,195);
    });
    const texture=new T.CanvasTexture(face);texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    const h=lines.length*.64+.15,o=new T.Mesh(new T.PlaneGeometry(3.4,h),new T.MeshStandardMaterial({map:texture,roughness:.9,emissiveMap:texture,emissive:0x95948a}));
    const sign=new T.Group();
    sign.position.set(x,y,z);
    if(frameIndex>=0){
      sign.attach(scenery[frameIndex]);
    }
    o.position.set(0,1.09+h*.5,.07);sign.add(o);sight.protect(sign);scene.add(sign);guides.push(sign);
  }
  // On the full chart a tree is only a few pixels tall. Keep its position and
  // silhouette there, and draw the Blender branches and leaves at walking scale.
  const distant={
    pine:[new T.ConeGeometry(1.45,3.55,7),2.3,"#4b806a"],
    grove:[new T.IcosahedronGeometry(1.66,0),2.9,"#7c995e"],
    crag:[new T.DodecahedronGeometry(1,0),.5,"#9ca88f"],
    crystal:[new T.ConeGeometry(.47,1.7,5),.70,"#cc9b94"]
  };
  const chartScenery=new T.Group(),dummy=new T.Object3D();scene.add(chartScenery);
  for(const [key,[geometry,dy,tint]] of Object.entries(distant)){
    const list=landscape.props.filter(p=>p.key===key),mat=new T.MeshStandardMaterial({color:tint,roughness:.98});
    const batch=new T.InstancedMesh(geometry,mat,list.length);
    list.forEach((p,j)=>{
      dummy.position.set(p.x,p.y+dy*p.scale,p.z);dummy.rotation.y=p.yaw;
      dummy.scale.set(p.scale,p.scale*(key==="crag"?.76:1),p.scale);dummy.updateMatrix();batch.setMatrixAt(j,dummy.matrix);
    });
    batch.castShadow=true;batch.receiveShadow=true;batch.computeBoundingSphere();chartScenery.add(batch);
  }
  if(!library.runner&&!library.arrival&&spawnPoint){
    const {x,z}=spawnPoint;
    const reach=new T.Sphere(new T.Vector3(x,Coast.floor(x,z),z),34);
    const bounds=new T.Sphere();
    const stage=new T.Group();
    stage.traverse=visit=>{
      for(const o of scenery)o.traverseVisible(node=>{
        const g=node.geometry;
        if(g?.boundingSphere&&reach.intersectsSphere(g.boundingSphere))visit(node);
      });
      for(const o of scene.children){
        if(o.isLight||!o.visible||o===chartScenery)continue;
        if(o.isInstancedMesh||o.isMesh&&o.geometry.boundingSphere){
          const sphere=o.boundingSphere||o.geometry.boundingSphere;
          if(sphere&&reach.intersectsSphere(bounds.copy(sphere).applyMatrix4(o.matrixWorld)))visit(o);
        }
      }
    };
    renderer.compile(stage,camera,scene);
    renderer.getContext().flush();
  }
  await assets;
  let runner=library.runner,playDeath=runner&&makeDeathMotion(runner.actor,surfaceAt);
  const expedition=region?.mount?.({T,scene,sun,hemi,detail:library.detail,renderer,sight});
  venue?.mount(scene,()=>{dirty=true;});
  const stream=world&&streamWorld({T,scene,sun,hemi,renderer,library,sight,redraw:()=>{dirty=true;}});
  const portCover={nets:[2.6,2.6],logpile:[1.8,1.55],cargo:[1.45,1.65],minecart:[1.5,1.8]};
  function attachIslands(){
    for(const p of landscape.props){
      const cover=runner&&p.zone==="port"&&portCover[p.key];
      if(silhouettes[p.key]||cover){
        const o=library.figure(p.model||p.key);o.position.set(p.x,p.y,p.z);o.rotation.y=p.yaw;o.scale.setScalar(p.scale);
        if(autumn&&p.zone==="port")window.HarborStreet?.dress(T,o,p);
        const [r,h]=cover||silhouettes[p.model]||silhouettes[p.key];
        sight.protect(o);
        const house=p.model==="chartHouse"&&Coast.homes?.room(p.x,p.z);
        const width=r*p.scale,height=h*o.scale.y;
        const prop=p.zone==="port"&&!house?{x:p.x,z:p.z,base:p.y,w:width,d:width,h:height,c:1,s:0}:null;
        landmarks.push({o,r:width,h:height,house,prop});scene.add(o);continue;
      }
      const tx=Math.floor(p.x/22),tz=Math.floor(p.z/22),closeOnly=p.detail||p.key in distant,id=[tx,tz,closeOnly].join(",");
      if(!tiles.has(id))tiles.set(id,{x:(tx+.5)*22,z:(tz+.5)*22,closeOnly,items:new Map(),group:null});
      const {items}=tiles.get(id);
      if(!items.has(p.key))items.set(p.key,[]);items.get(p.key).push(p);
    }
    landscape.props.length=0;
    timber.map=library.brushwork;timber.needsUpdate=true;
  }
  // Reuse the same tile and instance buffers on return visits. The view
  // margin brings each tile in well before it can enter the camera frustum.
  function materializeTile(tile){
    tile.group=new T.Group();
    for(const [key,list] of tile.items){
      const variant=(autumn||list[0].zone==="port")&&({pine:"shoreFir",grove:"shoreOak"})[key];
      const group=library.instances(variant||key,list);
      if(key==="pine"||key==="grove"||portCover[key])sight.protect(group);
      if(autumn && variant)for(const batch of group.children){
        list.forEach((p,i)=>{
          const t=Math.abs(Math.sin(p.x*61.15+p.z*13.3));
          const tint=key==="grove"?new T.Color(1,.68+.66*t,.56+.34*t):new T.Color(.65+.45*t,.81+.18*t,1);
          if(p.zone==="wood")tint.multiply(new T.Color(.83,1.17,.86));
          if(p.zone==="star")tint.multiply(new T.Color(1.07,.73,1.32));
          batch.setColorAt(i,tint);
        });
      }
      tile.group.add(group);
    }
    tile.items=null;
    scene.add(tile.group);
  }
  landscape.groups.length=0;
  let islandsReady=!library.preloadIslands,islandsPending=false;
  if(islandsReady)attachIslands();
  function visitIslands(){
    if(islandsReady||islandsPending)return;
    islandsPending=true;
    library.preloadIslands().then(()=>{
      attachIslands();islandsReady=true;dirty=true;
    }).catch(err=>{console.error(err);islandsPending=false;});
  }
  const pilot=runner?new T.Group():library.figure("pilot");pilot.scale.setScalar(1.12);scene.add(pilot);
  if(runner)scene.add(runner.actor);
  const fauna=region?null:TideFauna.create(T,mesh=>renderer.compile(mesh,playCamera,scene),sight,library.detail);
  // These rigs already have explicit visibility bounds. Three still asks
  // for a sphere for depth sorting. Use the GLB's rest centre instead of
  // skinning every vertex on the CPU when a new enemy first enters view.
  function useRigBounds(mesh){
    if(mesh.isSkinnedMesh&&!mesh.frustumCulled&&!mesh.boundingSphere&&mesh.geometry.boundingSphere)
      mesh.boundingSphere=mesh.geometry.boundingSphere.clone();
  }
  runner?.actor.traverse(useRigBounds);
  // Use the same packet as spawn(), including the clock crab's regular shell.
  function skinKey(site){
    if(site.skin)return "guild-"+site.skin;
    return site.isBoss&&!(site.id==="chime"&&site.kind==="bellcrab")?site.type:site.kind;
  }
  function spawn(site){
    const area=world?.get(site.home)||region;
    if(area){
      const o=area.spawn(T,site);
      o.traverse(useRigBounds);
      return o;
    }
    if(site.home==="guild"&&site.resource)return GrandeCity.pickup(T,site.kind);
    if(site.skin&&window.GrandeFoes)return GrandeFoes.spawn(T,site);
    return fauna.spawn(site.id==="chime"&&site.kind==="bellcrab"||site.skin?{...site,isBoss:false}:site);
  }
  // Keep inactive zones as simulation records. Prepare the nearest upcoming
  // mesh outside the viewport rather than spawning all districts at startup.
  const creatures=Array(Coast.sites.length).fill(null);
  if(globalThis.CoastDelivery?.catalog&&runner&&spawnPoint){
    CoastDelivery.painted.then(()=>{
      const chest=showSupplies?.first();
      if(chest)renderer.compile(chest,playCamera,scene);
    }).catch(()=>{});
  }
  // A retreating enemy can stand in front of a kneeling character. Fade
  // only its instance, and restore every shared material before the next pose.
  const occluders=new Map(),ghosts=new WeakMap();
  function fadeOccluder(o){
    const ghost=mat=>{
      if(!ghosts.has(mat)){
        const copy=mat.clone();
        copy.transparent=true;copy.depthWrite=false;copy.opacity=.14;
        copy.side=T.FrontSide;
        ghosts.set(mat,copy);
      }
      return ghosts.get(mat);
    };
    o.traverse(n=>{
      if(!n.isMesh||!n.visible||!n.material)return;
      occluders.set(n,n.material);
      n.material=Array.isArray(n.material)?n.material.map(ghost):ghost(n.material);
    });
  }
  let queued=false,nextSpawn=-1,spawnSite;
  function warmNext(){
    queued=false;
    const i=nextSpawn;
    if(i>=0&&spawnSite&&!creatures[i]){
      const o=creatures[i]=spawn(spawnSite);
      if(autumn)o.traverse(prepareShadow);
      if(o.isSkinnedMesh){
        renderer.compile(o,playCamera,scene);
        if(o.material.map)renderer.initTexture(o.material.map);
      }
    }
  }
  // Only the shadow map uses a coarser index list. Both passes share the
  // original vertex weights, skeleton and pose. Keep the two LODs independent.
  const shadowIndices=new WeakMap();
  function prepareShadow(mesh){
    const geo=mesh.geometry;
    if(!mesh.isMesh||!geo?.index||geo.groups.length||geo.index.count<9000)return;
    if(!shadowIndices.has(geo)){
      const {position:v,skinIndex:joints}=geo.attributes,src=geo.index.array;
      if(!geo.boundingBox)geo.computeBoundingBox();
      const b=geo.boundingBox,cell=b.getSize(new T.Vector3()).length()/42;
      if(!cell)return;
      const lookup=new Map(),remap=new Uint32Array(v.count);
      for(let i=0;i<v.count;i++){
        const key=Math.floor((v.getX(i)-b.min.x)/cell)+64*Math.floor((v.getY(i)-b.min.y)/cell)
          +4096*Math.floor((v.getZ(i)-b.min.z)/cell)+262144*(joints?.getX(i)??0);
        if(!lookup.has(key))lookup.set(key,i);
        remap[i]=lookup.get(key);
      }
      const reduced=[];
      for(let i=0;i<src.length;i+=3){
        const a=remap[src[i]],b=remap[src[i+1]],c=remap[src[i+2]];
        if(a!==b&&b!==c&&a!==c)reduced.push(a,b,c);
      }
      const indices=new src.constructor(src.length+reduced.length);
      indices.set(src);indices.set(reduced,src.length);
      geo.setIndex(new T.BufferAttribute(indices,1));geo.setDrawRange(0,Math.min(src.length,geo.drawRange.count));
      shadowIndices.set(geo,{full:src.length,shadow:reduced.length});
    }
    mesh.onBeforeShadow=beforeShadow;
    mesh.onAfterShadow=afterShadow;
  }
  function beforeShadow(){
    const n=shadowIndices.get(this.geometry);
    if(n){
      n.visibleCount=Math.min(this.geometry.drawRange.count,n.full);
      this.geometry.setDrawRange(n.full,n.shadow);
    }
  }
  function afterShadow(){
    const n=shadowIndices.get(this.geometry);
    if(n)this.geometry.setDrawRange(0,n.visibleCount??n.full);
  }
  const boundShadows=new WeakSet();
  function bindRunnerShadow(mesh){
    prepareShadow(mesh);
    if(!globalThis.CoastDelivery?.catalog||!mesh.isMesh||boundShadows.has(mesh.geometry))return;
    const geo=mesh.geometry,travel=shadowIndices.get(geo);
    boundShadows.add(geo);
    geo.addEventListener("detail",e=>{
      shadowIndices.delete(geo);
      if(!e.field)prepareShadow(mesh);
      else if(travel)shadowIndices.set(geo,travel);
    });
  }
  if(autumn&&runner)runner.actor.traverse(bindRunnerShadow);
  const ringGeometry=new T.RingGeometry(.91,1,42), discGeometry=new T.CircleGeometry(1,38);
  function flat(g,hex,alpha){
    const o=new T.Mesh(g,material(hex,alpha));o.rotation.x=-Math.PI/2;o.renderOrder=3;scene.add(o);return o;
  }
  const heroRing=flat(ringGeometry,"#ffe6a6",.92);
  const shellGlow=flat(ringGeometry,"#ffc677",.85);
  // Only a narrow band is shaded. Sample the ground at the same horizontal
  // range used by target(), so slopes do not turn it into a shorter circle.
  const slices=112,band=new T.BufferGeometry(),axis=[],indices=[],edges=[];
  for(let j=0;j<=slices;j++){
    const a=j*2*Math.PI/slices,k=j*2;
    axis.push([Math.sin(a),Math.cos(a)]);edges.push(-1,1);
    if(j<slices)indices.push(k,k+1,k+2,k+2,k+1,k+3);
  }
  const rim=new T.BufferAttribute(new Float32Array(edges.length*3),3);
  rim.setUsage(T.DynamicDrawUsage);
  band.setAttribute("position",rim);band.setAttribute("edge",new T.Float32BufferAttribute(edges,1));band.setIndex(indices);
  const lineMat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`attribute float edge; varying float r;
      void main(){r=edge;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying float r;
      void main(){
        float core=1.-smoothstep(.02,.29,abs(r));
        float haze=1.-smoothstep(.05,1.,abs(r));
        gl_FragColor=vec4(mix(vec3(.03,.28,.3),vec3(.77,1.,.97),core),.32*core+.115*haze);
      }`
  });
  const reach=new T.Mesh(band,lineMat);reach.frustumCulled=false;reach.renderOrder=1;scene.add(reach);
  const lastCircle={};
  function drawReach(p,r,pixel,hidden){
    reach.visible=!hidden;
    if(hidden||lastCircle.x===p.x&&lastCircle.z===p.z&&lastCircle.r===r&&Math.abs(lastCircle.pixel-pixel)<.0001)return;
    Object.assign(lastCircle,{x:p.x,z:p.z,r,pixel});
    const half=4.6*pixel;
    for(let j=0;j<=slices;j++){
      const [x,z]=axis[j],y=surfaceAt(p.x+x*r,p.z+z*r)+.092;
      rim.setXYZ(2*j,p.x+x*(r-half),y,p.z+z*(r-half));
      rim.setXYZ(2*j+1,p.x+x*(r+half),y,p.z+z*(r+half));
    }
    rim.needsUpdate=true;
  }
  // Inlaid compass at camp. Follow the masonry and only illuminate it on healing.
  const span=Coast.spring.radius*2.06;
  const bloom={value:0};
  const roses=Object.entries(Coast.warps).map(([zone,[cx,cz]])=>{
  const roseGeo=new T.PlaneGeometry(span,span,16,16).rotateX(-Math.PI/2);
  const posAttr=roseGeo.attributes.position;
  for(let j=0;j<posAttr.count;j++){
    const x=cx+posAttr.getX(j),z=cz+posAttr.getZ(j);
    posAttr.setXYZ(j,x,surfaceAt(x,z)+(zone==="port"?.14:.065),z);
  }
  const rose=new T.Mesh(roseGeo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{phase:bloom},
    vertexShader:`varying vec2 v;
      void main(){v=(uv-.5)*2.06;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float phase;
      void main(){
        float r=length(v),a=atan(v.y,v.x);
        float axis=abs(sin(4.*a));
        float rays=(1.-smoothstep(.05,.59,axis*r))*(1.-smoothstep(.56,.94,r));
        float light=exp(-pow(abs(r-1.12*phase)*5.,2.));
        float rim=1.-smoothstep(.012,.054,abs(r-.984));
        float ticks=(1.-smoothstep(.09,.22,abs(sin(32.*a))))*smoothstep(.80,.94,r);
        float k=light*(.24+.8*rays)+(.7*rim+ticks)*smoothstep(.30,.58,phase);
        gl_FragColor=vec4(mix(vec3(.15,1.,.52),vec3(.37,1.,.68),r),
          k*(1.-smoothstep(.63,1.,phase))*(1.-smoothstep(.995,1.025,r)));
      }`
  }));
  rose.renderOrder=2;scene.add(rose);return {rose,cx,cz};
  });
  spellView.bind(runner?.actor);
  const deathMotions=new Map([[runner,playDeath]]);
  function switchRunner(next){
    if(next===runner)return;
    runner.actor.removeFromParent();
    runner=next;
    if(!deathMotions.has(next)){
      next.actor.traverse(useRigBounds);
      if(autumn)next.actor.traverse(bindRunnerShadow);
      deathMotions.set(next,makeDeathMotion(next.actor,surfaceAt));
    }
    playDeath=deathMotions.get(next);
    scene.add(next.actor);
    spellView.bind(next.actor);
    dirty=true;
  }
  const warnings=new Map(),tells=new WeakMap();
  function warning(m){
    if(tells.has(m))return tells.get(m);
    const mat=new T.ShaderMaterial({
      uniforms:{charge:{value:0},disk:{value:1}},transparent:true,depthWrite:false,
      vertexShader:`varying vec2 v;void main(){
        v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader:`varying vec2 v;uniform float charge,disk;
        float line(float x,float width){return 1.-smoothstep(width,width+max(.006,fwidth(x)),abs(x));}
        void main(){
          float r=length(v);
          float a=atan(v.y,v.x);
          float edge=line(r-.957,.025),inner=line(r-.87,.009);
          float ticks=smoothstep(.93,.99,cos(a*32.))*line(r-.82,.044);
          float time=line(r-.948*charge,.013);
          float wave=1.-smoothstep(.0,.28,abs(r-.948*charge));
          float behind=1.-smoothstep(.0,.048,r-charge);
          float alert=smoothstep(.61,1.,charge);
          float arrow=smoothstep(.84,1.,cos(a*4.))*line(r-.79+.04*cos(a*4.),.036);
          float hotMark=clamp(time+.57*inner+.75*ticks+arrow,0.,1.);
          vec3 rgb=mix(vec3(.74,.045,.058),vec3(1.,.22,.095),edge+.38*behind);
          rgb=mix(rgb,vec3(1.,.84,.45),hotMark*(.73+.27*alert));
          float opacity=disk*(.168+.18*r+.115*wave+.078*behind)+.88*edge+.66*hotMark+.135*alert;
          gl_FragColor=vec4(rgb,min(1.,opacity)*(1.-smoothstep(.98,1.,r)));
        }`
    });
    const mesh=new T.Mesh(discGeometry,mat);
    mesh.renderOrder=6;
    tells.set(m,mesh);
    return mesh;
  }
  const gate=region?null:CoastFinish.tideGate(T,scene);
  const focus=new T.Vector3(),desired=new T.Vector3(),tmp=new T.Vector3();
  const faceNormal=new T.Vector3(0,0,1),slope=new T.Vector3();
  function groundMark(o,x,z,lift){
    const y=court?.surface(x,z)??dwelling?.surface(x,z),ground=y===undefined?Coast.floor:surfaceAt;
    const dx=ground(x-.5,z)-ground(x+.5,z),dz=ground(x,z-.5)-ground(x,z+.5);
    slope.set(T.MathUtils.clamp(dx,-.75,.75),1,T.MathUtils.clamp(dz,-.75,.75)).normalize();
    o.position.set(x,(y??Coast.floor(x,z))+lift,z);o.quaternion.setFromUnitVectors(faceNormal,slope);
  }
  const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0);let width=0,height=0,lastMode=null,atlasSelection=null;
  function size(){
    const {width:w,height:h}=canvas.getBoundingClientRect();
    if(w===width&&h===height)return;
    width=w;height=h;dirty=true;
    renderer.setSize(Math.max(1,w),Math.max(1,h),false);
  }
  new ResizeObserver(size).observe(canvas);size();
  function worldPoint(clientX,clientY){
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera({x:(clientX-r.left)/width*2-1,y:1-(clientY-r.top)/height*2},camera);
    plane.constant=-1;ray.ray.intersectPlane(plane,tmp);
    plane.constant=-surfaceAt(tmp.x,tmp.z);ray.ray.intersectPlane(plane,tmp);
    return {x:tmp.x,z:tmp.z};
  }
  function pos(x,y,z){
    tmp.set(x,y,z).project(camera);
    // Points behind a perspective lens otherwise mirror into the viewport.
    if(shoulder>0&&(!(tmp.z<=1&&tmp.z>=-1)||!Number.isFinite(tmp.x+tmp.y)))
      return {x:(x-camera.position.x)*cs-(z-camera.position.z)*sn<0?-width:width*2,y:height*2,behind:true};
    return {x:(tmp.x+1)*width/2,y:(1-tmp.y)*height/2};
  }
  // The regular camera looks over roofs. At walking height, draw pins only
  // on this side of the walls, even if the target itself is still in range.
  function visiblePin(point){
    if(visitHall?.isolated||dwelling?.inside||facadeHeight&&reveal>.38)return false;
    if(shoulder<.65)return true;
    const eye=camera.position,dx=point.x-eye.x,dz=point.z-eye.z;
    if(dx*sn+dz*cs>0)return false;
    if(court?.inside&&!court.contains(point))return false;
    const ox=eye.x-Grande.guildX;
    if(Math.abs(ox)<Grande.plan.rx+8&&Math.abs(eye.z)<Grande.plan.rz+8&&
      globalThis.GrandeCity?.clear(ox,eye.z,point.x-Grande.guildX,point.z)===false)return false;
    if(!Coast.clear(eye,point))return false;
    const length2=dx*dx+dz*dz;
    if(length2<3)return true;
    for(const {o,r,h} of landmarks){
      if(!o.visible||h<3.8)continue;
      const x=o.position.x-eye.x,z=o.position.z-eye.z;
      const t=(x*dx+z*dz)/length2;
      if(t<=0||t>=1||Math.abs(x*dz-z*dx)**2>length2*(r*.8)**2)continue;
      if(o.position.y+h>eye.y+(surfaceAt(point.x,point.z)+1.15-eye.y)*t)return false;
    }
    return true;
  }
  // Keep a distant point readable without changing zoom, pitch or position.
  const edge=document.getElementById("aim-edge");
  function markEdge(aim,p){
    edge.hidden=true;
    if(!aim||aim.cancel||Rift.skills[aim.i].shape!=="circle")return;
    const v=pos(aim.x,surfaceAt(aim.x,aim.z)+.19,aim.z);
    const base=shoulder>.5?{x:width/2,y:height*.56}:pos(p.x,surfaceAt(p.x,p.z)+.19,p.z);
    const dx=v.x-base.x,dy=v.y-base.y;
    const bottom=height-Math.min(143,height*.24);
    if(v.x>9&&v.x<width-9&&v.y>53&&v.y<bottom+20)return;
    const ratio=Math.min((dx>0?width-45-base.x:base.x-45)/Math.max(.01,Math.abs(dx)),
      (dy>0?bottom-base.y:base.y-84)/Math.max(.01,Math.abs(dy)));
    edge.style.left=(base.x+dx*ratio)+"px";edge.style.top=(base.y+dy*ratio)+"px";
    edge.style.setProperty("--angle",Math.atan2(dy,dx)+"rad");
    edge.firstElementChild.textContent=Math.round(Math.hypot(aim.x-p.x,aim.z-p.z))+" m";
    edge.hidden=false;
  }
  function sync(pool,items,make,place){
    const live=new Set(items);
    for(const [key,node] of pool)if(!live.has(key)){node.removeFromParent();pool.delete(key);}
    for(const key of items){
      let node=pool.get(key);if(!node){node=make(key);pool.set(key,node);scene.add(node);}
      place(node,key);
    }
  }
  const labels=[];
  function mapTag(j){
    if(!labels[j]){
      const tag=document.createElement("button");tag.type="button";tag.className="map-tag";
      mapLabels.append(tag);labels[j]=tag;
    }
    return labels[j];
  }
  const chapter=i=>!!i.survey||i.id==="port"||i.id==="guild";
  const atlasOrder=world?Coast.islands.slice().sort((a,b)=>Number(chapter(b))-Number(chapter(a))):Coast.islands;
  atlasOrder.forEach((isle,j)=>{mapTag(j).dataset.zone=isle.id;});
  const position=document.createElement("div");
  position.id="you-are-here";position.setAttribute("aria-label","当前位置");
  mapLabels.after(position);
  const textFx=new Map();
  const mapPoints=document.getElementById("map-points");
  const routeLine=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:"#fff0a9",transparent:true,opacity:.75}));
  scene.add(routeLine);let lastRoute=null;
  const mapRoutes=Coast.bridges.map(b=>{
    const path=[...Coast.approach(Coast.byId.get(b.from),b.a),...b.points.slice(1,-1),...Coast.approach(Coast.byId.get(b.to),b.b).reverse()];
    const points=path.map(([x,z])=>new T.Vector3(x,Coast.floor(x,z)+.36,z));
    const line=new T.Line(new T.BufferGeometry().setFromPoints(points),
      new T.LineDashedMaterial({color:b.gate?"#e8bcad":"#ffe8a1",dashSize:1.4,gapSize:.65,depthTest:false,depthWrite:false,transparent:true}));
    line.computeLineDistances();line.renderOrder=4;scene.add(line);return {b,line};
  });
  // A scenic bookmark can open pulled back. Campaign entry and skill
  // targeting keep the usual framing. Only the wheel changes the distance.
  const visit=window.Grande?.kit&&Grande.run&&new URLSearchParams(platform.location.search).get("visit");
  const scenic=["gate","tower","hall","workshop","mill","inn","market"].includes(visit);
  let reveal=0,manualCourt=false,facadeHeight;
  const bookView=visit==="meridian-book";
  let fieldWidth=42,nearHeight=bookView?7.2:visit==="meridian-robe"?7.6:12.2,
    zoomTarget=scenic?76:bookView||visit==="meridian-robe"?nearHeight:autumn?42:nearHeight,zoom=zoomTarget,wideLimit=42;
  function zoomRun(delta){
    if(venue?.magnify(delta))return zoomTarget<=21;
    if(pitch.walking){
      if(delta){pitch.adjust(-delta*1.8);return true;}
      pitch.reset();zoomTarget=42;manualCourt=true;return false;
    }
    if(reveal>.001)manualCourt=true;
    zoomTarget=delta===0?(zoomTarget>21?nearHeight:42):
      T.MathUtils.clamp(zoomTarget*Math.exp(delta),7.2,wideLimit);
    if(zoomTarget<=21)nearHeight=zoomTarget;
    return zoomTarget<=21;
  }
  let chartScale=1,panX=0,panZ=0,worldPerPixel=1;
  const chartSlope=390/Math.hypot(390,261);
  function zoomChart(delta){
    if(delta===0){chartScale=1;panX=panZ=0;}
    else chartScale=T.MathUtils.clamp(chartScale*Math.exp(delta),1,6);
    dirty=true;
    return chartScale;
  }
  function dragChart(dx,dy){
    panX-=dx*worldPerPixel;panZ-=dy*worldPerPixel/chartSlope;
    dirty=true;
  }
  const placeNames={
    port:[["南港",14,121],["西湾风场",-119,62],["东湾古礁",142,5],["北崖钟台",5,-125],["水幕观测台",...Grande.watch],["旧矿道",-98,-62]],
    guild:[["滑稽小黑屋",40,76],["十字集市",-68,-12],["小黑屋后巷",-110,94],["联合工会",111,-100],["钟楼",-64,-98],["铜轨作坊",140,-30],...Grande.plan.places.map(([x,z,name])=>[name,x,z])]
  };
  if(region)placeNames[region.id]=region.places||[];
  if(venue)placeNames.guild.push(["悬潮天衡院",MeridianCourt.x,MeridianCourt.z]);
  for(const r of world?.regions.values()||[])placeNames[r.id]=r.places||[];
  for(const b of Coast.reaches?.plots||[]){
    const {x,z}=b.campus?b.landing:b;
    placeNames[b.id]=[[b.name,x-b.home.x,z-b.home.z],...(placeNames[b.id]||[])];
  }
  const captions=document.getElementById("districts");
  const districts=Array.from({length:Math.max(...Object.values(placeNames).map(a=>a.length))},()=>{
    const el=document.createElement("span");
    captions.append(el);return el;
  });
  // Play is viewed obliquely so that the street facades have a visible return.
  // Keep one basis for the camera, movement, aiming and route indicator.
  let yaw=bookView?-134*Math.PI/180:visit?.startsWith?.("meridian")?0:(window.Grande?.plan?.yaw??Math.PI/12),cs=Math.cos(yaw),sn=Math.sin(yaw);
  const pitch=makeFieldPitch();
  let shoulder=0,eyeView=false;
  function orbit(delta,p,lift=0){
    if(!Number.isFinite(delta)||!Number.isFinite(lift)||(!delta&&!lift))return;
    if(venue?.turn(delta))return;
    if(lift&&reveal>.001)manualCourt=true;
    pitch.adjust(lift);
    dirty=true;
    if(!delta)return;
    yaw=(yaw+delta)%(Math.PI*2);
    cs=Math.cos(yaw);sn=Math.sin(yaw);
    // Rotate the existing lead as well as the eye. The runner then stays
    // under the same pixel even when the follow spring is catching up.
    if(lastMode===false){
      const x=focus.x-p.x,z=focus.z-p.z,c=Math.cos(delta),s=Math.sin(delta);
      focus.x=p.x+x*c+z*s;
      focus.z=p.z+z*c-x*s;
    }
  }
  let frozen=null,groundRatio=.6,lastCityVersion=0,roomBlend=0;
  let firstPass=true;
  function linkVisible(){
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(
      camera.projectionMatrix,camera.matrixWorldInverse));
    // Queue the visible shader variants together before the first draw.
    // Avoid compiling the rest of the islands, indoor sets and map view.
    const pass=new T.Group();
    pass.traverse=visit=>scene.traverseVisible(o=>{
      if(o.material&&(!o.frustumCulled||frustum.intersectsObject(o)))visit(o);
    });
    renderer.compile(pass,camera,scene);
  }
  const groundVector=(x,z)=>({x:x*cs+z*sn,z:z*cs-x*sn});
  function moveVector(x,z){
    const len=Math.hypot(x,z);
    const gain=len/(Math.hypot(x,z/groundRatio)||1);
    return groundVector(x*gain,z*gain/groundRatio);
  }
  let shakeEnabled=true;
  const streetClip=new T.Frustum(),streetSphere=new T.Sphere();
  // When the eye is low, the back edge of the view can reach several
  // streets ahead. A symmetric box of that length also contains everything
  // behind the runner. Measure how far an object is outside the real planes.
  function outsideStreet(x,y,z){
    const point=streetSphere.center.set(x,y,z);
    let gap=0;
    for(const plane of streetClip.planes)gap=Math.max(gap,-plane.distanceToPoint(point));
    return gap;
  }
  const hideBounds=globalThis.CoastDelivery?.catalog?.hideBounds;
  // A creature may turn during the opening. Use a cylinder enclosing every
  // facing of the baked mesh, with room for idle motion at the screen edge.
  function seesCreature(frustum,mob,floor,key){
    const size=mob.site.size,limits=hideBounds?.[key];
    const r=(limits?limits[0]+.27:3)*size,h=(limits?limits[1]+.42:6)*size*.5;
    const y=floor+h-size*.15;
    for(const plane of frustum.planes){
      const n=plane.normal;
      if(n.x*mob.x+n.y*y+n.z*mob.z+plane.constant+r*Math.hypot(n.x,n.z)+h*Math.abs(n.y)<0)return false;
    }
    return true;
  }
  function projectedHeight(o,h){
    const foot=tmp.copy(o.position).project(camera).y;
    tmp.copy(o.position);tmp.y+=h;
    return Math.abs(tmp.project(camera).y-foot)*canvas.height*.5;
  }
  function loadOpening(game,halfWidth,halfDepth){
    const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(
      playCamera.projectionMatrix,playCamera.matrixWorldInverse));
    const sphere=new T.Sphere();
    const seen=(x,z,radius)=>{
      sphere.center.set(x,surfaceAt(x,z)+radius*.55,z);
      sphere.radius=radius;
      return frustum.intersectsSphere(sphere);
    };
    const s=game.state,p=s.player,zone=game.zone();
    // Chests use a shared embedded atlas. Include the casting margin used
    // by the live scene, otherwise a chest just off screen joins the shadow
    // pass one frame late and stalls the first input on its material.
    const supplyInRange=(x,z)=>Math.abs(x-focus.x)<halfWidth+21&&Math.abs(z-focus.z)<halfDepth+24;
    const work=[shrines?.opening(s,zone,seen),showSupplies?.opening(game,zone,supplyInRange)];
    const local=p.x-Grande.guildX;
    if(Math.abs(local)<Grande.plan.rx+halfWidth+32&&Math.abs(p.z)<Grande.plan.rz+halfDepth+32){
      work.push(library.guild.prepare(GrandeCity.modelsNear(local,p.z,halfWidth,halfDepth)),
        globalThis.GrandePrismLamp?.prepare());
    }
    for(const mob of s.mobs){
      const site=mob.site;
      if(site.resource||site.regionSite||!seen(mob.x,mob.z,3*site.size)||!game.available(mob))continue;
      const key=skinKey(site);
      if(seesCreature(frustum,mob,surfaceAt(mob.x,mob.z),key))work.push(TideFauna.warm(key,true));
    }
    return Promise.all(work);
  }
  return {resize:size,worldPoint,zoomRun,zoomChart,dragChart,switchRunner,loadRunner:library.loadRunner,get runner(){return runner;},
    // Use the actual play camera, including landscape, interiors and water
    // curtains. No gameplay tick or throwaway render before the first frame.
    async opening(game){
      const arrive=halls?.preload(game.state.player);
      const doors=homes?.prepare(game.state.player);
      let width,height;
      do{
        width=canvas.clientWidth;height=canvas.clientHeight;
        await this.render(game,false,null,0,false,true);
      }while(width!==canvas.clientWidth||height!==canvas.clientHeight);
      await Promise.all([arrive,doors]);
    },
    facilityLabel:venue?.label,useFacility:venue?.use,exitFacility:venue?.close,
    get closeUp(){return pitch.walking||zoomTarget<=21;},
    waiting:p=>stream?.blocked(p)||halls?.waiting(p,visitHall)||!!venue?.waiting(p),
    setShake(enabled){shakeEnabled=enabled;},
    orbit,get yaw(){return yaw;},get shoulder(){return shoulder;},groundVector,moveVector,groundScale:()=>groundRatio,
    setTrail(plan){trailPlan=plan;},
    bearing:(x,z)=>Math.atan2((x*sn+z*cs)*groundRatio,x*cs-z*sn),
    ground:surfaceAt,visiblePin,screenPoint:(x,y,z)=>pos(x,y,z),render(game,atlas,selection,dt,dialogue=false,preview=false){
    if(library.guild&&library.guild.version!==lastCityVersion){dirty=true;lastCityVersion=library.guild.version;}
    // Dialogue normally freezes scenery. Upload restored textures as they
    // arrive instead of batching them all into the first movement frame.
    const textures=globalThis.CoastDelivery?.revision||0;
    if(textures!==lastTextures){dirty=true;lastTextures=textures;}
    if(atlas!==lastMode)size();
    if(dialogue&&frozen===game.state&&!dirty&&lastMode===false&&!atlas)return;
    frozen=dialogue?game.state:null;
    const atlasKey=atlas?[selection,game.state.localAtlas,game.state.day].join("/"):null;
    if(atlas&&lastMode===true&&!dirty&&atlasSelection===atlasKey)return;
    dirty=false;atlasSelection=atlasKey;
    const s=game.state,p=s.player,aspect=width/Math.max(1,height);
    court=s.court;
    visitHall=s.reach;
    dwelling=s.dwelling;
    const house=!atlas&&dwelling?.current;
    const area=world?.at(p)||region;
    if(!islandsReady&&(p.x>Grande.guildX+Grande.plan.rx+3&&p.z> -128||atlas&&(!s.localAtlas||!area&&s.localZone!=="guild")))visitIslands();
    const useRunner=!!runner,hero=useRunner?runner.actor:pilot;
    pilot.visible=!useRunner;
    if(runner)runner.actor.visible=useRunner&&!atlas;
    const local=atlas && s.localAtlas, port=Coast.byId.get(s.localZone||"port");
    const chart=local?{minX:port.x-port.rx*1.1,maxX:port.x+port.rx*1.1,minZ:port.z-port.rz*1.1,maxZ:port.z+port.rz*1.1}:Coast.bounds;
    const shore=local&&Coast.reaches?.byId.get(port.id);
    if(shore&&!shore.campus){
      for(const k of ["minX","minZ"])chart[k]=Math.min(chart[k],shore.bounds[k]);
      for(const k of ["maxX","maxZ"])chart[k]=Math.max(chart[k],shore.bounds[k]);
    }
    const tall=aspect<1;
    const inCity=!area&&Math.abs(p.x-Grande.guildX)<Grande.plan.rx+5;
    wideLimit=inCity?78:42;
    zoomTarget=Math.min(zoomTarget,wideLimit);
    fieldWidth=tall?(area?.portraitWidth??Grande.plan.portraitWidth):inCity?43:38;
    zoom+=(zoomTarget-zoom)*(1-Math.exp(-dt*11));
    const wideHeight=Math.max(tall ? (area?.portraitMinHeight??0) : (area?.landscapeMinHeight??20),fieldWidth/aspect);
    // A drag and its release keep the player's framing, even in V close-up.
    const close=useRunner&&!atlas?1-T.MathUtils.smoothstep(zoom,12,30):0;
    const minWidth=tall?T.MathUtils.lerp(8.8,16,T.MathUtils.smoothstep(zoom,7.2,21)):7.2;
    const pullback=Math.max(0,zoom-42);
    const freeHeight=T.MathUtils.lerp(Math.max(zoom,minWidth/aspect),wideHeight,T.MathUtils.smoothstep(zoom,20,42))+pullback;
    // Move in with the visitor only after crossing the threshold. Manual
    // close-up zoom still follows the character, and aiming never changes it.
    const insideBar=inCity&&!atlas&&GrandeCity.inTavern(p.x-Grande.guildX,p.z);
    const hallView=!atlas&&(court?.active||visitHall?.active);
    const indoor=house?1:(insideBar||hallView&&(court?.inside||visitHall?.inside)?1:0)*T.MathUtils.smoothstep(zoom,19,36);
    roomBlend=lastMode===atlas?T.MathUtils.damp(roomBlend,indoor,8,dt):indoor;
    if(Math.abs(roomBlend-indoor)<.002)roomBlend=indoor;
    const roomHeight=house?Math.min(freeHeight,Math.max(8.2,9.4/aspect)):
      hallView?(tall?Math.min(13/aspect,freeHeight):Math.max(12.8,22/aspect)):
      tall?Math.min(16/aspect,freeHeight):Math.max(12.3,21.5/aspect);
    // Keep the player's zoom separate from the one view of the complete
    // facade. The same bookmark can be played all the way back to town.
    const onApproach=!atlas&&visitHall?.approach(sn,cs);
    const front=onApproach||(!atlas&&court?.approach(sn,cs))||0;
    if(front)facadeHeight=onApproach?visitHall.vista:undefined;
    else if(reveal===0)facadeHeight=undefined;
    if(!atlas&&!front)manualCourt=false;
    const panorama=manualCourt||pitch.walking?0:front*T.MathUtils.smoothstep(zoomTarget,30,42);
    reveal=lastMode===atlas?T.MathUtils.damp(reveal,panorama,5,dt):panorama;
    if(Math.abs(reveal-panorama)<.001)reveal=panorama;
    const overlook=atlas?0:reveal*(1-roomBlend);
    const normalHeight=T.MathUtils.lerp(freeHeight,roomHeight,roomBlend);
    const vistaHeight=facadeHeight??(tall?T.MathUtils.clamp(65/aspect,111,120):107);
    const cameraHeight=atlas?Math.max((chart.maxZ-chart.minZ)*chartSlope+19,(chart.maxX-chart.minX+18)/aspect)/chartScale:
      normalHeight*Math.pow(Math.max(1,vistaHeight/normalHeight),overlook);
    if(atlas){
      worldPerPixel=cameraHeight/height;
      const maxX=Math.max(0,(chart.maxX-chart.minX-cameraHeight*aspect*.84)/2);
      const maxZ=Math.max(0,(chart.maxZ-chart.minZ-cameraHeight*.84/chartSlope)/2);
      panX=T.MathUtils.clamp(panX,-maxX,maxX);panZ=T.MathUtils.clamp(panZ,-maxZ,maxZ);
    }
    // Frame an equal span at the focus plane. Actual perspective lets roofs
    // recede in play, while the surveyed map keeps a constant metre scale.
    camera=atlas?mapCamera:playCamera;
    if(s.fallenAt!=null&&pitch.walking)pitch.reset();
    const basePitch=T.MathUtils.lerp(T.MathUtils.lerp(tall?36:35,26,close),18,facadeHeight?overlook:0);
    let tilt=atlas?Math.asin(chartSlope):T.MathUtils.degToRad(pitch.degrees(dt,basePitch,close,roomBlend,overlook));
    if(homes){
      const street=!atlas&&!house&&!hallView&&!insideBar&&!overlook&&
        (area?.id==="plorant"||game.zone()==="port"||inCity);
      tilt=homes.clearance(street?p:null,street?surfaceAt(p.x,p.z):0,sn,cs,tilt,pitch.approach,dt,lastMode!==atlas);
    }
    const fov=T.MathUtils.lerp(tall?20:17,23,close);
    let tangent=Math.tan(T.MathUtils.degToRad(fov*.5));
    let distance=cameraHeight*.5/tangent;
    const streetLead=T.MathUtils.lerp((tall?normalHeight*.095+1.15:inCity?5.2-3.2*close:2)+pullback*.35,
      1.6,roomBlend*(hallView?1:0));
    const lead=atlas?0:T.MathUtils.lerp(streetLead,cameraHeight*.16,overlook);
    if(atlas){
      camera.left=-cameraHeight*aspect/2;camera.right=-camera.left;
      camera.top=cameraHeight/2;camera.bottom=-camera.top;
    }else{
      const minEye=court?.clearance(sn,cs,tilt,lead)||0;
      camera.fov=minEye>distance?T.MathUtils.radToDeg(2*Math.atan(cameraHeight*.5/minEye)):fov;
      distance=Math.max(distance,minEye);
      camera.aspect=aspect;
    }
    desired.set(atlas?(chart.minX+chart.maxX)/2+panX:p.x-lead*sn,
      atlas?0:(visitHall?.surface(p.x,p.z)??court?.surface(p.x,p.z)??dwelling?.surface(p.x,p.z)??Coast.floor(p.x,p.z))+1.14*close,atlas?(chart.minZ+chart.maxZ)/2+panZ:p.z-lead*cs);
    if(house){
      desired.x=T.MathUtils.lerp(desired.x,T.MathUtils.lerp(house.x,p.x,.46),roomBlend);
      desired.z=T.MathUtils.lerp(desired.z,T.MathUtils.lerp(house.z,p.z,.46),roomBlend);
      desired.y=T.MathUtils.lerp(desired.y,house.y+1.14,roomBlend);
    }
    if(!atlas&&!inCity&&overlook)desired.y+=cameraHeight*.217*overlook;
    if(inCity&&!atlas&&!house){
      desired.y+=1.42*(1-close)+pullback*.18*(1-roomBlend);
      if(overlook)desired.y+=cameraHeight*(tall?.116:.18)*overlook;
      if(roomBlend&&!hallView&&insideBar){
        desired.x=T.MathUtils.lerp(desired.x,Grande.guildX+40.42+(p.x-Grande.guildX-40.42)*(tall?.42:.12),roomBlend);
        desired.z=T.MathUtils.lerp(desired.z,78+(p.z-78)*.11,roomBlend);
      }
    }
    const snap=atlas||lastMode!==atlas||focus.distanceToSquared(desired)>25*25;
    if(snap)focus.copy(desired);else focus.lerp(desired,1-Math.exp(-dt*9));
    // Pivot at the runner, not at the lead point down the street. Rotating
    // the lead vector as well keeps the same screen position at either stop.
    const delta=tilt-T.MathUtils.degToRad(basePitch);
    let reach=distance*Math.cos(tilt)+lead*(1-Math.cos(delta));
    let eyeHeight=distance*Math.sin(tilt)-lead*Math.sin(delta);
    const bank=atlas?null:area?area.landscape?.cameraBank:game.zone()==="port"?curtain?.cameraBank:null;
    const touring=!atlas&&visitHall?.active;
    const fitted=waterCamera(bank,focus,sn,cs,lead,reach,eyeHeight,tilt,tangent,dt,snap,!atlas&&!touring&&visitHall?.limitArm);
    if(fitted){
      ({reach,rise:eyeHeight,tilt,tangent}=fitted);
      camera.fov=T.MathUtils.radToDeg(2*Math.atan(tangent));
    }
    const amount=atlas?0:pitch.approach;
    const street=amount?groundCamera.pose(p,court,surfaceAt,sn,cs,aspect,{
      x:focus.x+sn*lead,y:focus.y+eyeHeight,z:focus.z+cs*lead,
      tilt,run:reach-lead,fov:camera.fov,passage:homes?.passage
    },amount,pitch.eyes,dt,snap,house?dwelling:visitHall,touring):null;
    if(!street)groundCamera.reset();
    else{tilt=street.tilt;camera.fov=street.fov;}
    eyeView=!!street?.hidden;
    shoulder=eyeView?1:(street?.close??0);
    if(eyeView)hero.visible=false;
    playCamera.near=street ? .055 : .25;
    playCamera.far=street?.far??850;
    camera.updateProjectionMatrix();
    const camOffset=atlas?[0,975,652.5]:[reach*sn,eyeHeight,reach*cs];
    // The far edge of a perspective ground footprint is wider than the near
    // edge. Give the streamers the full frustum, including uphill approaches.
    const spread=atlas||street?1:1/(1-tangent/Math.tan(tilt));
    const shifted=!atlas&&!street&&(delta!==0||fitted);
    const aimShift=shifted?reach-eyeHeight/Math.tan(tilt):0;
    const span=shifted?2*eyeHeight*tangent/Math.sin(tilt):cameraHeight;
    const widthAtBack=street?.halfWidth??span*aspect*.5*spread;
    const depthAtBack=street?.halfDepth??(span*.5*spread/(atlas?chartSlope:Math.sin(tilt))+Math.abs(aimShift));
    // A temporary facade view can project hundreds of metres past the
    // island. Stream nearby scenery, not the full neighbouring cities.
    const vista=facadeHeight?overlook:0;
    const fieldLimit=vista>0?Math.max(96,street?.halfDepth||0):Infinity;
    const halfWidth=atlas?widthAtBack:Math.min(fieldLimit,Math.abs(cs)*widthAtBack+Math.abs(sn)*depthAtBack);
    const halfDepth=atlas?depthAtBack:Math.min(fieldLimit,Math.abs(cs)*depthAtBack+Math.abs(sn)*widthAtBack);
    const shake=!shakeEnabled||atlas||s.aim?0:Math.min(.25,s.shake)*T.MathUtils.lerp(cameraHeight,2.5,shoulder)/height*26;
    const shakeX=Math.sin(s.time*114)*shake,shakeZ=Math.cos(s.time*79)*shake*.62;
    if(street){
      camera.position.set(street.x+shakeX,street.y,street.z+shakeZ);
      camera.lookAt(camera.position.x-sn,camera.position.y-Math.tan(tilt),camera.position.z-cs);
    }else{
      camera.position.set(focus.x+camOffset[0]+shakeX,focus.y+camOffset[1],focus.z+camOffset[2]+shakeZ);
      camera.lookAt(focus.x+shakeX+aimShift*sn,focus.y,focus.z+shakeZ+aimShift*cs);
    }
    const interior=halls?.frame(touring&&visitHall,camera,p,touring?surfaceAt(p.x,p.z):0,sn,cs,tilt,shoulder,dt,snap,vista);
    if(interior){
      tilt=interior.tilt;
      if(interior.hidden){hero.visible=false;eyeView=true;shoulder=1;}
    }
    camera.updateMatrixWorld();
    if(!atlas){
      const eye=camera.position,alt=eye.y-surfaceAt(p.x,p.z);
      const depth=alt*Math.sin(tilt)+((eye.x-p.x)*sn+(eye.z-p.z)*cs)*Math.cos(tilt);
      groundRatio=T.MathUtils.lerp(T.MathUtils.clamp(alt/Math.max(.01,depth),.2,1),1,shoulder);
    }
    const looking=venue?.compose(s,atlas,camera,aspect);
    if(looking)hero.visible=false;
    if(preview)return loadOpening(game,halfWidth+overlook*31,halfDepth+lead+overlook*36);
    const shadowSize=atlas?210:autumn?Math.min(42,Math.max(14,cameraHeight*aspect*.55)):close>.75?18:38;
    if(lastMode!==atlas||sun.shadow.camera.right!==shadowSize){
      Object.assign(sun.shadow.camera,{left:-shadowSize,right:shadowSize,top:shadowSize,bottom:-shadowSize,near:1,far:750});
      sun.shadow.camera.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true;
    }
    renderer.shadowMap.autoUpdate=!atlas;
    if(atlas)renderer.shadowMap.needsUpdate=true;
    if(atlas)document.querySelector(".scale-mark i").style.width=(20*height/cameraHeight)+"px";
    const lightDistance=atlas?2:1;
    sun.target.position.copy(focus);sun.position.set(focus.x-78*lightDistance,focus.y+(autumn?83:107)*lightDistance,focus.z+(autumn?21:54)*lightDistance);
    lastMode=atlas;
    const t=s.time,rangeX=halfWidth+21,rangeZ=halfDepth+24;
    const inView=(x,z)=>Math.abs(x-focus.x)<rangeX&&Math.abs(z-focus.z)<rangeZ;
    tideClock.value=t;waveStrength.value=atlas?.16:1;
    if(expedition?.update?.({game,s,p,atlas,dt,t,focus,camera,inView}))dirty=true;
    homes?.update(s,camera,atlas,inView,sn,cs);
    stream?.update({game,s,p,atlas,dt,t,focus,camera,inView,homes});
    halls?.update(s,camera,atlas,shoulder,dt,vista);
    groundCamera.horizon(looking?null:street,area,inCity);
    if(season)season(t,atlas,focus,inView);
    flora?.(focus,atlas,vista?Math.min(halfWidth,41):halfWidth,vista?Math.min(halfDepth,41):halfDepth);
    if(quay)quay.visible=!atlas;
    chartScenery.visible=atlas;
    const adapt=globalThis.CoastDelivery?.catalog,lowEye=!atlas&&delta<0;
    if((adapt||lowEye)&&!atlas)streetClip.setFromProjectionMatrix(cityMatrix.multiplyMatrices(
      camera.projectionMatrix,camera.matrixWorldInverse));
    for(const tile of tiles.values()){
      // A tile is 22 m square. Leave space for its trees and their shadows.
      const visible=atlas?!tile.closeOnly:inView(tile.x,tile.z)&&
        (!lowEye||outsideStreet(tile.x,surfaceAt(tile.x,tile.z)+3,tile.z)<30);
      if(visible&&!tile.group)materializeTile(tile);
      if(tile.group)tile.group.visible=visible;
    }
    for(const o of guides)o.visible=!atlas&&inView(o.position.x,o.position.z);
    const portRoom=homes&&Coast.homes.cutRoom()?.region==="port";
    for(const {o,r,h,house,prop} of landmarks){
      o.visible=atlas||(!(house&&homes?.replaced(house))&&inView(o.position.x,o.position.z));
      if(o.visible&&portRoom&&prop&&Coast.homes.hidesProp(prop))o.visible=false;
      if(!o.visible)continue;
      if(adapt){
        streetSphere.center.copy(o.position);streetSphere.center.y+=h*.5;
        streetSphere.radius=Math.hypot(r,h*.5);
        const visible=!atlas&&streetClip.intersectsSphere(streetSphere);
        CoastDelivery.landmark(o,visible?projectedHeight(o,h):0);
      }
      library.pose(o,{Windmill:t/8,Lantern:t/7,Sidereal:t/21});
    }
    sockets.begin(s);
    if(useRunner){
      hero.position.set(p.x,surfaceAt(p.x,p.z)+.012,p.z);
      if(!atlas&&!looking&&!eyeView&&globalThis.CoastDelivery?.catalog){
        // Use a fixed standing span rather than the animated limbs. Projection
        // accounts for pitch, portrait framing, water correction and pixel ratio.
        CoastDelivery.focus(hero,projectedHeight(hero,2.35),zoomTarget<=21);
      }
      const mark=p.swing?.to;
      const elevation=mark&&s.time-p.swing.at<.55?surfaceAt(mark.x,mark.z)-hero.position.y:0;
      if(!playDeath(s)){
        runner.update(s,elevation,sockets);
        if(Grande.haart)sampleHaartSockets(s,runner,sockets);
        if(s.aim&&!sockets.aim.hand)sockets.aim.hand=runner.palm(s.aim.x-p.x,s.aim.z-p.z);
      }
    }else{
      hero.position.set(p.x,surfaceAt(p.x,p.z)+(p.moving ? .045*Math.abs(Math.sin(t*15)) : 0),p.z);
      library.pose(hero,{Stride:p.moving&&!p.roll?t*1.55:0});
      hero.rotation.order="YXZ";hero.rotation.y=Math.atan2(p.dirX,p.dirZ);hero.rotation.x=p.roll>0?(1-p.roll/.27)*Math.PI*2:0;
    }
    drawReach(p,game.stats().range,cameraHeight/height,atlas||!!house||!!looking||!!s.aim||s.fallenAt!=null||shoulder>.75);
    bloom.value=.5+.10*Math.sin(s.time*3.8);
    for(const {rose,cx,cz} of roses)rose.visible=!atlas&&Math.hypot(p.x-cx,p.z-cz)<Coast.spring.radius;
    pass?.(game,atlas);
    // A still atlas can sleep once every visible countryside tile has arrived.
    const scope=looking==="scope";
    if(city&&!atlas)cityClip.setFromProjectionMatrix(cityMatrix.multiplyMatrices(
      camera.projectionMatrix,camera.matrixWorldInverse).multiply(cityOrigin));
    if(city?.(s,atlas,dt,scope?115:halfWidth+overlook*31,scope?115:halfDepth+lead+overlook*36,
      focus,scope?venue.target:null,cityInFrame,shoulder>.95))dirty=true;
    venue?.update(s,atlas,camera,focus,halfWidth,halfDepth+lead,sn,cs,hero);
    curtain?.(s,atlas,dt);people?.(s,atlas,dt);
    showSupplies?.(game,atlas||looking?null:game.zone(),inView);
    shrines?.update(s,dt,atlas?null:game.zone(),inView);
    const prey=atlas?null:game.target();
    // A nearby harvest or idle NPC must not open a hole in a wall.
    const combat=prey&&!prey.site.resource&&(prey.warn||prey.windup||p.swing?.pending&&p.swing.to===prey||s.aim&&!s.aim.cancel);
    const active=!atlas&&!looking&&shoulder<.8;
    const covered=!!(active&&hero.visible&&useRunner&&!house&&!insideBar&&!hallView&&
      homes?.foreground(hero.position,camera.position));
    sight.update(camera,active&&!covered?hero:null,combat?prey:null,combat?surfaceAt(prey.x,prey.z):0);
    const rise=Math.tan(tilt);
    groundMark(heroRing,p.x,p.z,.26);heroRing.scale.setScalar(atlas?1.9:1.05);
    heroRing.visible=!house&&!looking&&shoulder<.75&&s.fallenAt==null&&(!useRunner||close<.5||!!s.aim||atlas);
    const crab=game.harbor;
    shellGlow.visible=!region&&!atlas&&game.available(crab)&&crab.broken>0;
    if(shellGlow.visible){groundMark(shellGlow,crab.x,crab.z,.27);shellGlow.scale.setScalar(2.15+.12*Math.sin(t*7));}
    gate?.(game);
    for(const {b,line} of mapRoutes){
      const selected=b.from===selection||b.to===selection;
      const main=world&&(b.world||b.to==="guild");
      line.visible=atlas&&!local&&(selected||main);
      if(!line.visible)continue;
      line.material.opacity=selected?1:.68;
      // At phone overview scale a one-metre dash is subpixel. Keep the
      // actual road visible at every zoom without moving its endpoints.
      const step=Math.max(.65,worldPerPixel*.96);
      line.material.dashSize=step*2.6;line.material.gapSize=step;
    }
    // The terrain needs room for large tiles, but distant skinned meshes would
    // otherwise stay in the shadow pass long after leaving the camera.
    let nextRange=Infinity;
    nextSpawn=-1;
    if(creatures.length!==s.mobs.length){
      for(const o of creatures.splice(Coast.sites.length))if(o?.parent)scene.remove(o);
      creatures.length=s.mobs.length;
    }
    if(occluders.size){
      for(const [mesh,mat] of occluders)mesh.material=mat;
      occluders.clear();
    }
    for(let j=0;j<creatures.length;j++){
      const m=s.mobs[j];
      let o=creatures[j];
      const pad=3*m.site.size;
      const dx=Math.abs(m.x-focus.x)-halfWidth,dz=m.z-focus.z;
      const nearBox=dx<40&&Math.abs(dz)<halfDepth+40;
      const gap=lowEye&&nearBox?outsideStreet(m.x,surfaceAt(m.x,m.z)+pad*.65,m.z)-pad*1.5:-Infinity;
      if(!o&&!atlas&&nearBox&&gap<28&&!m.site.resource&&!m.site.regionSite){
        TideFauna.warm(skinKey(m.site));
      }
      if(!o&&(atlas||gap>=18||dx>=Math.max(pad,18)||Math.abs(dz)>=halfDepth+Math.max(2*pad,18)))continue;
      const falling=m.dead&&m.fall!=null&&t-m.fall<.38;
      if(m.site.regionSite&&stream&&!stream.ready(m.site.home))continue;
      if(!atlas&&gap<6&&dx<pad&&dz> -halfDepth-pad&&dz<halfDepth+pad*2&&(game.available(m)||falling)){
        if(!o)o=creatures[j]=spawn(m.site);
        if(!o.parent)scene.add(o);
        const survey=world?.get(m.site.home)||region;
        const floor=surfaceAt(m.x,m.z);
        const depth=-tmp.set(m.x,floor+1,m.z).applyMatrix4(camera.matrixWorldInverse).z;
        let pixels=height*playCamera.projectionMatrix.elements[5]/(2*Math.max(1,depth));
        if(adapt&&!survey&&!m.site.resource&&pixels*m.site.size>=37&&
           !seesCreature(streetClip,m,floor,skinKey(m.site)))pixels=0;
        if(survey)survey.updateMob(o,m,t,floor,pixels);
        else if(m.site.resource&&m.site.home==="guild"){
          const wobble=m.flash*Math.sin(52*t)*.42;
          o.rotation.z=wobble;
          o.position.set(m.x,floor,m.z);
          o.scale.setScalar(falling?Math.max(.001,1-(t-m.fall)/.38):1);
        }else if(m.site.skin&&window.GrandeFoes)GrandeFoes.update(o,m,t,floor,pixels);
        else fauna.update(o,m,t,floor,pixels);
        if(autumn&&(o.onBeforeShadow!==beforeShadow||!shadowIndices.has(o.geometry)))prepareShadow(o);
        if(s.fallenAt!=null&&!m.site.resource){
          const x=m.x-p.x,z=m.z-p.z,depth=x*sn+z*cs;
          const radius=m.site.isBoss?2.45:Math.max(.76,m.site.size*.8);
          if(depth>-.1&&depth<(1+radius*2)/rise&&Math.abs(x*cs-z*sn)<radius+.53)
            fadeOccluder(o);
        }
      }else if(o?.parent)scene.remove(o);
      else if(!atlas&&!o&&game.available(m)){
        const range=Math.max(dx,Math.abs(dz)-halfDepth,gap);
        if(range<18&&range<nextRange){nextRange=range;nextSpawn=j;spawnSite=m.site;}
      }
    }
    if(nextSpawn>=0&&!queued){
      queued=true;
      platform.idle(warmNext,180,24);
    }
    contacts?.(hero,creatures,atlas);
    markEdge(!atlas&&s.aim,p);
    spellView(s,p,prey,atlas,sockets);
    sync(warnings,atlas?[]:s.mobs.filter(m=>m.warn&&game.available(m)),warning,(mark,m)=>{
      const warn=m.warn,c=warn.radius?warn:m;
      groundMark(mark,c.x,c.z,.28);
      mark.scale.setScalar(warn.radius||m.site.size*1.42);
      mark.material.uniforms.charge.value=Math.min(1,1-m.windup/warn.duration);
      mark.material.uniforms.disk.value=warn.radius?1:0;
    });
    const words=new Set(atlas?[]:s.effects.filter(e=>e.kind==="number"||e.kind==="bead"));
    for(const [e,n] of textFx)if(!words.has(e)){n.remove();textFx.delete(e);}
    for(const e of words){
      const bead=e.kind==="bead";
      let n=textFx.get(e);
      if(!n){
        n=document.createElement("span");
        if(bead){
          n.className="travelling-bead";
        }else{
          n.textContent=e.text;n.style.color=e.color;
          n.className=e.weight?"damage":"notice";
          if(e.broken)n.classList.add("break-hit");
          if(e.size)n.style.fontSize=(e.size+(e.weight?2.1*e.weight:0))+"px";
        }
        numberLayer.append(n);textFx.set(e,n);
      }
      const k=e.t/e.life;
      if(bead){
        if(n.dataset.element!==e.bead){
          n.dataset.element=e.bead;
        }
        const dst=document.querySelector('#beads [data-queue="'+e.slot+'"]');
        if(!dst||!dst.offsetWidth||s.orbs[e.slot]!==e.bead){n.hidden=true;continue;}
        n.hidden=false;
        const bounds=canvas.getBoundingClientRect(),r=dst.getBoundingClientRect(),origin=eyeView?
          {x:width*.5,y:height*.67}:pos(e.x,surfaceAt(e.x,e.z)+e.y,e.z);
        const f=k*k*(2-k),x=origin.x+(r.x-bounds.left+r.width/2-origin.x)*f;
        const y=origin.y+(r.y-bounds.top+r.height/2-origin.y)*f-53*Math.sin(Math.PI*k);
        n.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-50%) scale("+(1.19-.34*k)+")";
        n.style.opacity=Math.min(1,(1-k)*6,Math.max(0,(e.t-.018)*23));
        continue;
      }
      // Project the impact once. Following a moving camera or the recoil of
      // the next shot makes a short-lived number impossible to read.
      if(!n.anchor||n.anchor.width!==width||n.anchor.height!==height){
        // Use the same centre height as the player's on-screen body. The
        // HUD projects hits along that line, independent of the firing hand.
        const hit=e.digits!==undefined;
        const pt=pos(e.x,surfaceAt(e.x,e.z)+(hit?1.39:e.y?e.y+.56:2.4),e.z);
        if(shoulder>.65){
          if(hit||e.text==="BREAK"){
            // A hit behind the lens must not appear on the opposite edge.
            if(pt.behind||pt.x< -20||pt.x>width+20){n.hidden=true;n.retired=e;}
          }else if(eyeView&&!e.gains&&Math.hypot(e.x-p.x,e.z-p.z)<.5){
            pt.x=width*.5;pt.y=height*.73;
          }
        }
        if(!hit)pt.y-=(e.lift||0)+32;
        n.anchor={x:pt.x,y:pt.y,event:e,width,height};
        n.style.transform="translate(-50%,-50%)";
      }
      n.style.opacity=Math.min(1,(e.life-e.t)*4.6);
    }
    if(s.route[0]!==lastRoute){
      lastRoute=s.route[0];const line=s.route.filter((_,i)=>i%2===0).map(v=>new T.Vector3(v.x,Coast.floor(v.x,v.z)+.25,v.z));
      routeLine.geometry.dispose();routeLine.geometry=new T.BufferGeometry().setFromPoints(line);
    }
    routeLine.visible=!atlas&&s.route.length>1;
    drawTrail(!atlas&&!preview&&!dialogue&&s.running&&trailPlan?.player===p?trailPlan:null,s.time,dt);
    if(atlas)labels.forEach(tag=>tag.hidden=true);
    const placed=[];
    position.hidden=!local;
    if(local){
      const pt=pos(p.x,hero.position.y+1.5,p.z);
      position.style.left=pt.x+"px";position.style.top=pt.y+"px";
      position.style.setProperty("--facing",Math.atan2(p.dirX,-p.dirZ*chartSlope)+"rad");
      placed.push(pt);
    }
    if(local)for(const {a,tag} of beaconPins){
      const pt=pos(a.x,Coast.floor(a.x,a.z)+.15,a.z);
      tag.hidden=a.home!==s.localZone||pt.x<0||pt.y<0||pt.x>width||pt.y>height;
      if(tag.hidden)continue;
      const lit=!!s.beacons[a.id],enabled=game.canTeleport(a.id);
      tag.classList.toggle("lit",lit);tag.setAttribute("aria-disabled",String(!enabled));
      tag.title=tag.ariaLabel=a.name+" · "+(!lit?"尚未点亮":enabled?"传送":"暂不可传送");
      tag.style.left=pt.x+"px";tag.style.top=pt.y+"px";
      placed.push({...pt,beacon:tag});
    }
    if(local)CoastMapPoints.draw(mapPoints,game,pos,placed,width,height,chartScale);
    if(atlas&&!local)atlasOrder.forEach((i,j)=>{
      const tag=mapTag(j);
      tag.dataset.zone=i.id;
      if(world&&!chapter(i)&&i.id!==selection&&worldPerPixel>2.15)return;
      const pt=pos(i.label[0],2.8,i.label[1]);
      if(pt.x<0||pt.y<0||pt.x>width||pt.y>height)return;
      tag.hidden=false;
      tag.classList.toggle("locked",!game.canTravel(i.id));
      tag.textContent=i.id==="guild"?"联合工会":i.name;
      tag.setAttribute("aria-label",tag.textContent);
      tag.setAttribute("aria-pressed",i.id===selection);
      tag.classList.toggle("chosen",i.id===selection);
      {
        // The new inland area changes the atlas scale. Keep chapter labels
        // inside the viewport and out of the way of adjacent islands.
        const small=width<640,w=Math.ceil(i.name.length*(small?5.5:6.5))+(small?7:13);
        const x=T.MathUtils.clamp(pt.x,w+4,width-4-w),h=small?26:30;
        const y=T.MathUtils.clamp(pt.y,x+w>width-58?66:54,height-19);
        let best=Infinity;
        for(const col of [0,-1,1,-2,2])for(let row=-7;row<=7;row++){
          const X=x+col*(w*2+8),Y=y+h*row;
          const score=(X-pt.x)**2+(Y-pt.y)**2;
          if(score>=best||X<w||X>width-w||Y<(X+w>width-58?64:53)||Y>height-19||
             placed.some(v=>Math.abs(v.x-X)<w+v.w+5&&Math.abs(v.y-Y)<h-1))continue;
          best=score;pt.tx=X;pt.ty=Y;
        }
        if(best<Infinity){pt.x=pt.tx;pt.y=pt.ty;}
        else{tag.hidden=true;return;}
        placed.push({x:pt.x,y:pt.y,w});
        if(tag.classList.contains("locked"))tag.setAttribute("aria-label",i.name+" · 封锁");
      }
      tag.style.left=pt.x+"px";tag.style.top=pt.y+"px";
    });
    if(atlas)districts.forEach((el,j)=>{
      const record=local&&placeNames[port.id]?.[j];el.hidden=true;
      if(!record)return;
      const [title,dx,dz]=record,x=port.x+dx,z=port.z+dz;
      const pt=pos(x,Coast.floor(x,z)+4,z),w=title.length*6.5+6;
      for(const d of [0,-16,16,-31,31]){
        const y=pt.y+d;
        if(pt.x<w||pt.x>width-w||y<53||y>height-20)continue;
        if(placed.some(q=>Math.abs(pt.x-q.x)<w+(q.w||12)&&Math.abs(y-q.y)<23))continue;
        el.hidden=false;el.textContent=title;el.style.left=pt.x+"px";el.style.top=y+"px";
        placed.push({x:pt.x,y,w});break;
      }
    });
    for(const node of scene.children)if(node.visible)node.updateMatrixWorld();
    silhouette?.(hero,camera,covered);
    if(atlas)renderer.render(scene,mapCamera);
    else{
      if(firstPass)linkVisible();
      spellView.render(renderer);
      // The first shadow redraw acquires mapped backfaces that are absent
      // from the opening draw. Keep their program alive until that pass.
      if(firstPass){
        firstPass=false;
        // A sky is never needed for the opening shot. Link its single
        // shader after that frame, before the first long tilt gesture.
        if(renderer.compileAsync)platform.whenIdle?.(()=>{
          const sky=groundCamera.skyMesh();
          if(!sky.visible)renderer.compileAsync(sky,playCamera,scene).catch(()=>{});
        });
      }
      else if(releaseDepth){releaseDepth();releaseDepth=null;}
    }
  }};
}
