"use strict";

// Reuse the hillside's UV rock once on tall cut banks and retaining faces.
globalThis.loadHeadlandCliff=(()=>{
  let task;
  return T=>task??=(async()=>{
    await CoastPlatform.browser.assets.script("./coast/lusgate/mesh/cliff.js?v=lu15&rev=bead06f56899",{timeout:40000});
    const tex=await new T.TextureLoader().loadAsync(globalThis.HeadlandCliff);
    tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping;
    tex.colorSpace=T.SRGBColorSpace;
    tex.anisotropy=4;
    return tex;
  })().catch(err=>{task=null;throw err;});
})();

// One shared material for the four earthen crossings. The surveyed path UV
// follows the bends. Gravel and brush strokes stay in world space, so the
// texture remains the same size where the shoal fans out into the channel.
globalThis.createHarborCauseway=function(T,trail,redraw){
  const shingle=new T.TextureLoader().load(globalThis.HarborGravel,redraw);
  shingle.wrapS=shingle.wrapT=T.RepeatWrapping;
  shingle.anisotropy=4;
  const bed=new T.MeshStandardMaterial({map:trail.map,vertexColors:true,roughness:.985,side:T.DoubleSide});
  bed.name="南湾 · 浅堤";
  // The far bank can continue the same tracks without loading a second texture.
  bed.trackStone=shingle;
  // The bank meets two independently tessellated slopes. Sample one
  // strip of the same gravel and turf in metre space on both sides of
  // the intersections. Neither surface requires a transparent edge.
  bed.ridgeShader=`
    vec3 ridgeGround(vec2 p, float wash, float stroke, float pebble){
      float upland=smoothstep(359.,501.,p.y+4.*sin(.13*p.x)+8.*(wash-.5));
      float scrub=smoothstep(.32,.63,wash+.52*pebble+.23*(stroke-.5));
      vec3 low=mix(vec3(.168,.185,.084),vec3(.353,.266,.124),scrub);
      vec3 high=mix(vec3(.069,.109,.261),vec3(.108,.182,.102),scrub);
      return mix(low,high,upland)*clamp(1.+.85*pebble+.52*(stroke-.5),.54,1.58);
    }
    vec3 ridgeSample(sampler2D bankDirt,sampler2D bankGrit,vec2 p,vec2 dx,vec2 dz){
      float wash=textureGrad(bankDirt,p*.057,dx*.057,dz*.057).r;
      float stroke=textureGrad(bankDirt,p*.184,dx*.184,dz*.184).r;
      vec2 drift=(vec2(wash,stroke)-.5)*.15;
      float pebble=textureGrad(bankGrit,p*.19+drift,dx*.19,dz*.19).g-.47;
      return ridgeGround(p,wash,stroke,pebble);
    }
  `;
  // Last surveyed sill of the riding road. Follow its tangent across the
  // old hillside, then let two dusty wheel marks unwind into blue grass.
  // The planting margin in tools/survey-meadow.cjs follows the same bend.
  bed.southShader=`
    vec2 southLane(vec2 p){
      vec2 d=p-vec2(-819.28,788.71);
      float t=dot(d,vec2(.399,.917));
      float bend=1.52*smoothstep(.7,10.,t)-1.94*smoothstep(11.,22.,t)-.83*smoothstep(3.,16.,-t);
      return vec2(dot(d,vec2(.917,-.399))-bend,t);
    }
    vec4 southClay(vec2 q,float notch,float stroke,float grain){
      float spread=2.61-1.23*smoothstep(0.,6.5,q.y)-.74*smoothstep(7.,17.,q.y);
      float twist=abs(q.x+.36*notch+.072*sin(q.y*.89));
      float rim=smoothstep(spread-.39,spread+.67,twist+.78*notch);
      float wheel=1.-smoothstep(.04,.25,abs(twist-.44*spread));
      float worn=wheel*smoothstep(.25,.65,stroke+grain*.4);
      float end=1.-smoothstep(10.5,20.4,q.y+notch*3.+1.61*grain-1.4*worn);
      float wear=(1.-rim)*smoothstep(-16.,-7.5,q.y)*end*(1.-smoothstep(18.,20.5,q.y));
      vec3 paint=vec3(.416,.265,.142)*(.678+.57*stroke+.64*grain+.136*worn);
      return vec4(paint,wear);
    }
  `;
  // Reuse the same metre-scale samples on the neighbouring native tiles.
  // Explicit gradients also work inside the narrow falloff on those tiles.
  bed.groundShader=bed.ridgeShader+bed.southShader+`
    vec3 uplandSoil(sampler2D bankDirt,sampler2D bankGrit,vec3 shore,vec3 pigment,
        vec2 roadUV,vec3 dx,vec3 dz,out vec4 relief){
      vec2 p=shore.xz;
      float wash=textureGrad(bankDirt,p*.057,dx.xz*.057,dz.xz*.057).r;
      float stroke=textureGrad(bankDirt,p*.184,dx.xz*.184,dz.xz*.184).r;
      vec2 drift=(vec2(wash,stroke)-.5)*.15;
      vec3 sand=textureGrad(bankGrit,p*.19+drift,dx.xz*.19,dz.xz*.19).rgb;
      vec2 rise=vec2(.143,-.162);
      vec3 shale=textureGrad(bankGrit,p.yx*.083+shore.y*rise,
        dx.zx*.083+dx.y*rise,dz.zx*.083+dz.y*rise).rgb;
      float stone=step(5.,roadUV.x);
      float chip=shale.g-.48;
      float grain=sand.g-.47;
      float notch=(stroke-.5)*.84+(wash-.5)*.61+grain*.3;
      float verge=smoothstep(.72,1.32,abs(roadUV.x)+notch);
      float level=shore.y+notch*.39;
      float wet=1.-smoothstep(-1.43,-.52,level);
      float slope=smoothstep(1.64,2.43,abs(roadUV.x)+notch*.28);
      float scrub=smoothstep(.39,.59,wash+chip*.48+.33*grain);
      // Thinner patches of growing grass between the exposed stones, and
      // two worn wheel paths. Neither track forms an unbroken stripe.
      float rut=abs(abs(roadUV.x+notch*.18+.039*sin(roadUV.y*.66))-.445);
      float wear=(1.-smoothstep(.03,.22,rut))*smoothstep(.28,.6,stroke+chip*.4);
      vec3 path=pigment*vec3(1.04,1.01,1.08)*(.67+.56*stroke+.6*grain+.122*wear);
      vec3 grass=pigment*mix(vec3(.52,.82,.78),vec3(1.13,1.03,.82),scrub);
      grass*=.96+.74*chip+.43*grain+.52*(stroke-.5);
      vec3 ledge=pigment*(.99+chip*1.32+grain*.53);
      ledge*=mix(vec3(.74,.87,1.08),vec3(1.,1.09,.79),scrub);
      vec3 clay=mix(path,grass,verge);
      vec3 soil=mix(clay,ledge,max(stone,slope*.73));
      soil*=mix(vec3(1.),vec3(.47,.76,.78),wet);
      if(p.x< -890. && p.x> -1134. && p.y>328. && p.y<524.){
        float ridge=smoothstep(1.32,1.71,abs(roadUV.x)+.13*notch);
        float ends=smoothstep(329.,346.,p.y)*(1.-smoothstep(487.,503.,p.y));
        float seams=max(ends,smoothstep(492.,505.,p.y)*(1.-smoothstep(513.,522.,p.y)));
        // Follow the shoulder past the bend, then let the grass thin out
        // across the ridge instead of painting a rectangle on the atlas.
        float bank=abs(p.x+1012.+14.*cos((p.y-398.)*.042)+7.*(wash-.5));
        float spread=1.-smoothstep(42.,97.,bank);
        soil=mix(soil,ridgeGround(p,wash,stroke,grain),ridge*seams*spread);
      }
      // The guild's 10.4 m cart road forks south-east from (334,130)
      // to (385,158) in local metres. Keep both wheel tracks visible
      // through the overlapping survey, then feather back into its field.
      if(p.x> -534.&&p.x< -475.&&p.y>121.&&p.y<166.){
        vec2 fork=p-vec2(-526.,130.);
        vec2 heading=normalize(vec2(51.,28.));
        float along=dot(fork,heading);
        float across=abs(dot(fork,vec2(-heading.y,heading.x))+.86*notch);
        float apron=smoothstep(-4.,4.,along)*(1.-smoothstep(27.,49.,along+3.*notch));
        float cart=1.-smoothstep(3.6,5.9,across+grain);
        float rutPair=1.-smoothstep(.13,.65,abs(across-1.32));
        vec3 ochre=vec3(.682,.431,.214)*(.97+.85*grain+.53*chip+.44*(stroke-.5)-.37*rutPair);
        soil=mix(soil,ochre,apron*cart*verge*smoothstep(.35,1.3,level));
      }
      float salt=(1.-smoothstep(-1.48,-1.28,level))*smoothstep(.45,.65,stroke+grain);
      soil+=vec3(.18,.25,.22)*salt;
      if(p.x> -834.&&p.x< -802.&&p.y>770.&&p.y<811.){
        vec4 dust=southClay(southLane(p),notch,stroke,grain);
        soil=mix(soil,dust.rgb,dust.a);
        verge*=1.-dust.a;
      }
      relief=vec4(chip,grain,verge,wet);
      return soil;
    }
  `;
  // The native scan and the added shore meet on near-vertical faces.
  // Match the phase, scale and wet line on both sides of the seam.
  bed.cliffShader=`
    vec3 coastCliff(sampler2D bankGrit,sampler2D bankFace,vec3 p,vec3 sx,vec3 sy,
                    vec3 face,float cliff,vec3 paint,inout vec4 relief){
      float stratum=.6*sin(.09*p.x+.076*p.z)+.37*sin(.14*p.x-.21*p.z);
      vec2 size=vec2(.081,.115);
      vec3 sp=vec3(p.x,p.y+stratum,p.z);
      vec3 east=textureGrad(bankFace,sp.zy*size,sx.zy*size,sy.zy*size).rgb;
      vec3 north=textureGrad(bankFace,sp.xy*size,sx.xy*size,sy.xy*size).rgb;
      vec3 wall=mix(north,east,smoothstep(-.53,.53,face.x-face.z));
      float grit=textureGrad(bankGrit,sp.xy*.217+sp.zy*.161,sx.xy*.217+sx.zy*.161,sy.xy*.217+sy.zy*.161).g-.47;
      vec3 layer=mix(vec3(.56,.59,.66),vec3(.98,.92,.78),smoothstep(.4,7.,sp.y+1.25*grit));
      float damp=1.-smoothstep(-.4,1.05,p.y+grit*.86);
      vec3 rock=wall*layer*(.91+.21*grit+.087*sin(1.36*sp.y+.74*grit));
      rock*=mix(vec3(1.),vec3(.48,.62,.66),damp);
      relief=mix(relief,vec4(wall.g-.36,grit,0.,damp),cliff);
      return mix(paint,rock,cliff);
    }
  `;
  bed.meadowTime={value:0};
  const ledge={value:shingle};
  // The campaign can mount the terrain before loading its coastal scans.
  // Sample the same one-channel crown projection as the grass when ready.
  const hills=globalThis.GrandeWorld?.get?.("lusgate"),empty=new T.Vector4();
  // The north tiles stream in after the common ground material. Reuse
  // their live samplers without retaining unloaded district textures.
  const north=globalThis.GrandeWorld?.get?.("north-ebisdo");
  const groveShade={get value(){return hills?.sward?.shoreShade?.map||null;}};
  const groveFrame={get value(){return hills?.sward?.shoreShade?.frame||empty;}};
  if(globalThis.CoastPlatform?.browser?.assets?.script)loadHeadlandCliff(T).then(tex=>{
    ledge.value=tex;
    redraw?.();
  }).catch(error=>console.warn("海岸岩层暂用砾石",error));
  bed.customProgramCacheKey=()=>"harbor-causeway";
  bed.onBeforeCompile=s=>{
    s.uniforms.shingle={value:shingle};
    s.uniforms.bedrock=ledge;
    s.uniforms.groveShade=groveShade;
    s.uniforms.groveFrame=groveFrame;
    s.uniforms.bankSlate={get value(){return north?.tileTextures?.slate||null;}};
    s.uniforms.bankReef={get value(){return north?.tileTextures?.basalt||null;}};
    s.uniforms.bankReady={get value(){return north?.tileTextures?.slate&&north.tileTextures.basalt?1:0;}};
    const air=globalThis.LusgateWind;
    air?.bind(s,bed.meadowTime);
    trail.westernBank?.(s);
    const state="varying vec3 shore;\n";
    s.vertexShader=state+s.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n shore=position;");
    s.fragmentShader=(air?.pasture||"")+bed.groundShader+bed.cliffShader+state+`
      uniform sampler2D shingle,bedrock,groveShade,bankSlate,bankReef;
      uniform float bankReady;
      uniform vec4 groveFrame;
    `+s.fragmentShader
      .replace("#include <map_fragment>","")
      .replace("#include <color_fragment>",`
        vec4 relief;
        vec3 sx=dFdx(shore),sy=dFdy(shore);
        diffuseColor.rgb=uplandSoil(map,shingle,shore,vColor.rgb,vMapUv,sx,sy,relief);
        // Mud follows the land in XZ. On the cliffs the strata run along
        // the coast and the vertical UV must follow the actual altitude.
        vec3 face=abs(normalize(cross(sx,sy)));
        float strand=0.;
        // Along the low tidal channels, interpolate the grass/rock
        // boundary across the shared bank vertices. Retain the actual
        // face projection for tall cliffs and the original bank UVs.
        #ifndef FLAT_SHADED
        if(shore.y<5.&&shore.x< -140.&&shore.z<355.&&shore.z> -130.&&abs(vMapUv.x)>1.14){
          // Distances along the three crossing axes and their lateral
          // extents. Fade out before reaching the neighbouring headlands.
          vec2 bay=shore.xz+vec2(275.62,28.65);
          vec2 mill=shore.xz+vec2(406.83,-134.91);
          vec2 ford=shore.xz+vec2(1232.23,-223.04);
          float a=max(abs(dot(bay,vec2(.348,.938))),abs(bay.x)-90.);
          float b=max(abs(dot(mill,vec2(.998,.058))),abs(mill.y)-94.);
          float c=max(abs(dot(ford,vec2(.988,-.155))),abs(ford.y)-99.);
          float tide=1.-smoothstep(24.,32.,min(a,min(b,c)));
          tide*=1.-smoothstep(3.,5.,shore.y);
          vec3 bank=abs(normalize(vNormal)*mat3(viewMatrix));
          float channel=tide*smoothstep(1.14,1.6,abs(vMapUv.x));
          face=mix(face,bank,channel);
          float waterMark=shore.y+.18*sin(.63*shore.x+.49*shore.z)+.42*relief.x;
          // Carry the existing gravel through the damp sand on the low banks only.
          strand=channel*(1.-smoothstep(24.,32.,min(a,b)))*(1.-smoothstep(-1.,1.45,waterMark));
        }
        #endif
        float cliff=(1.-smoothstep(.47,.78,face.y))*(1.-smoothstep(.0,.60,strand));
        if(strand>.001){
          vec3 silt=mix(vec3(.18,.135,.087),vec3(.39,.316,.203),smoothstep(-1.57,.24,shore.y));
          diffuseColor.rgb=mix(diffuseColor.rgb,silt*clamp(.99+relief.x+relief.y,.63,1.43),strand*.88);
        }
        if(cliff>.001)diffuseColor.rgb=coastCliff(shingle,bedrock,shore,sx,sy,face,cliff,diffuseColor.rgb,relief);
        // Carry the autumn brush onto the shoulders at the port. Match
        // scenery.js's 16 m ground UVs without changing the road UVs.
        vec2 west=shore.xz-vec2(-288.,144.),inlet=shore.xz-vec2(-230.,126.);
        vec2 portDelta=dot(west,west)<dot(inlet,inlet)?west:inlet;
        float portBlend=0.;
        if((${trail.westernBank?"portJoin.y>.0&&abs(portJoin.x)<18.||":""}abs(portDelta.x)<46.&&abs(portDelta.y)<45.)&&relief.z>.0){
          vec2 uv=shore.xz/16.,du=sx.xz/16.,dv=sy.xz/16.;
          float br=textureGrad(map,uv,du,dv).r;
          float large=textureGrad(map,uv*.27,du*.27,dv*.27).r;
          float dust=textureGrad(map,uv*2.8,du*2.8,dv*2.8).r;
          float gold=smoothstep(.31,.79,large*.75+br*.2+dust*.05);
          vec3 fall=mix(vec3(.026,.152,.137),vec3(.54,.44,.156),gold);
          fall=mix(fall,vColor.rgb*vec3(1.15,.99,1.1),.28)*(.74+.32*br+.18*dust);
          float fringe=1.-smoothstep(14.,39.,length(portDelta)+8.*(br-.5)+3.*relief.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,fall,fringe*relief.z*(1.-cliff)*smoothstep(.1,1.4,shore.y));
          ${trail.westernBank?`
          portBlend=portCover(br)*relief.z*(1.-cliff);
          diffuseColor.rgb=mix(diffuseColor.rgb,portGrass(br,large,dust),portBlend);
          `:""}
        }
        // Match the northern slate grid and oblique basalt projection
        // in north-ebisdo-scene.js. The camp trail turns at (-342,-176).
        vec2 gate=shore.xz-vec2(-342.,-176.);
        float paving=0.;
        if(bankReady>.5&&abs(gate.x)<48.&&abs(gate.y)<28.&&cliff<1.){
          vec2 tile=shore.xz-vec2(-198.,-340.),rise=vec2(-.47,.92);
          vec3 reef=textureGrad(bankReef,(tile+rise*shore.y)/7.42,
            (sx.xz+rise*sx.y)/7.42,(sy.xz+rise*sy.y)/7.42).rgb;
          vec3 slab=textureGrad(bankSlate,tile/8.74,sx.xz/8.74,sy.xz/8.74).rgb;
          float chip=relief.x+.65*relief.y;
          float lane=1.-smoothstep(2.1,3.86,abs(gate.x-.53*max(0.,gate.y))+.85*chip);
          vec3 cut=mix(reef*vec3(.635,.897,1.04),slab*vec3(.85,1.07,1.19),lane);
          float wash=textureGrad(map,shore.xz*.057,sx.xz*.057,sy.xz*.057).r;
          float depth=gate.y+7.*(wash-.5)+3.*chip;
          paving=(1.-smoothstep(5.,19.,depth))*(1.-smoothstep(29.,47.,abs(gate.x)));
          paving*=smoothstep(-28.,-16.,gate.y)*(1.-cliff)*smoothstep(.05,1.1,shore.y);
          diffuseColor.rgb=mix(diffuseColor.rgb,cut*(.82+.36*wash),paving);
        }
        vec2 coastUv=(shore.xz-groveFrame.xy)*groveFrame.zw;
        if(min(coastUv.x,coastUv.y)>0.&&max(coastUv.x,coastUv.y)<1.&&cliff<.98){
          float occlusion=texture2D(groveShade,coastUv).r*(1.-cliff);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.51,.66),occlusion);
        }
        ${air?`
        if(shore.x< -365. && shore.x> -1210. && shore.z>322. && relief.z>.0){
          float reach=smoothstep(322.,430.,shore.z)*relief.z*(1.-relief.w);
          diffuseColor.rgb=mix(diffuseColor.rgb,sweepTurf(diffuseColor.rgb,shore.xz,relief.x+relief.y),reach);
        }`:""}
      `)
      .replace("#include <roughnessmap_fragment>","float roughnessFactor=.98-.43*relief.w-.28*paving;")
      .replace("#include <normal_fragment_maps>",`
        // The last row turns underground to meet the guild fields.
        // Exclude its down-facing skirt normals from the cart tracks.
        vec2 mill=shore.xz-vec2(-1162.,212.),pier=shore.xz-vec2(-525.57,129.96);
        float landing=1.-smoothstep(14.,57.,min(dot(mill,mill),dot(pier,pier)));
        normal=mix(normal,viewMatrix[1].xyz,landing*(1.-cliff)*.94);
        normal=normalize(normal+mat3(viewMatrix)*vec3(relief.x,0.,relief.y)*(.19+.29*relief.z)*(1.-.76*paving));
      `);
  };
  return bed;
};

// Share the guild's local outcrop scan, its reduced mobile mesh and its
// streaming texture. The coast gets a separate finish and instance poses.
globalThis.createHarborRocks=function(T,library,sight,redraw,platform=globalThis.CoastPlatform?.browser){
  const {guild}=library;
  const temporary=new Map();
  let source,pending,retryAfter;
  function prepare(){
    // Tiles are retained on a return visit. Retry a failed transfer on
    // the next new tile, without starting a request for every nearby tile.
    if(retryAfter&&platform.time()<retryAfter)return Promise.resolve();
    return pending??=guild.prepare(["outcrop"]).then(()=>{
      source=guild.model("outcrop",1,1,1);
      const stone=new T.MeshStandardMaterial({map:source.material.map,roughness:.97,side:T.DoubleSide});
      stone.name="南湾 · 苔岩";
      stone.customProgramCacheKey=()=>"harbor-rock";
      stone.onBeforeCompile=shader=>{
        shader.vertexShader="varying vec3 rockFace;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
          float damp=dot(sin(p*vec3(4.1,5.3,3.8)+p.zxy*3.2),vec3(.24,.16,.22));
          rockFace=vec3(smoothstep(.06,.38,position.y),normal.y,damp);
        `);
        // Preserve the painted fissures and the lichen already in the scan.
        // Cool the mineral faces and darken the irregular contact with turf.
        shader.fragmentShader="varying vec3 rockFace;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
          #include <map_fragment>
          vec3 rock=diffuseColor.rgb;
          float moss=smoothstep(.017,.09,rock.g-1.22*rock.b);
          float value=dot(rock,vec3(.25,.64,.11));
          float lichen=smoothstep(.17,.48,rockFace.z+.25*rockFace.y+.15-value);
          vec3 face=mix(rock,vec3(.87,1.,1.1)*value,.56)*1.12+vec3(.017,.025,.029);
          vec3 leaf=vec3(.78,1.17,.36)*(value+.05);
          diffuseColor.rgb=mix(face,leaf,max(.86*moss,.76*lichen))
            *mix(vec3(.47,.62,.56),vec3(1.),rockFace.x);
        `);
      };
      source.material=stone;
      sight.protect(source);
      if(!temporary.size)return;
      for(const [group,list] of temporary){
        for(const m of group.children)m.dispose();
        group.clear().add(batch(list));
      }
      temporary.clear();redraw();
    }).catch(error=>{
      console.warn("沿用海岛石组",error);
      source=pending=null;
      retryAfter=platform&&platform.time()+15000;
    });
  }
  // Visible stones normally arrive with the opening frame. A stalled
  // optional material must not hold up the player or cancel the transfer.
  function opening(){
    return Promise.race([prepare(),platform.wait(1200)]);
  }
  const up=new T.Vector3(0,1,0),normal=new T.Vector3(),turn=new T.Quaternion(),pose=new T.Object3D();
  function batch(list){
    // On a raised embankment a smaller, flatter block breaks up the exposed
    // foot of a large boulder. Keep both in the same draw and out of the map.
    const count=list.reduce((sum,p)=>sum+(p.bank?2:1),0);
    const rocks=new T.InstancedMesh(source.geometry,source.material,count);
    rocks.name="南湾 · 苔岩";rocks.castShadow=rocks.receiveShadow=true;
    let foot=list.length;
    list.forEach(({x,y,z,yaw,scale:s,bank},i)=>{
      // Vary the exposed bedding and silhouette without consuming the
      // chart's random sequence or moving its solid centre.
      let seed=Math.imul(Math.round(x*100),73856093)^Math.imul(Math.round(z*100),19349663);
      seed^=seed>>>16;
      const unit=bit=>((seed>>>bit)&31)/31;
      const width=2.62+.30*unit(11),depth=2.14-.21*unit(11);
      const sink=.30+.095*unit(21),rise=1.53+.19*unit(26);
      const d=.74*s,slope=(lo,hi)=>T.MathUtils.clamp((lo-hi)/(2*d),-.21,.21);
      // Offshore the collision floor stops at the edge of the pathway.
      // Seat these outcrops against the sloping bed instead of the sea.
      if(bank)normal.set(.36*bank[0],1,.36*bank[1]).normalize();
      else normal.set(slope(Coast.floor(x-d,z),Coast.floor(x+d,z)),1,
        slope(Coast.floor(x,z-d),Coast.floor(x,z+d))).normalize();
      const flip=(seed>>>6^seed>>>21)&1;
      turn.setFromAxisAngle(up,yaw+(flip?0:Math.PI)+(seed>0?Math.PI*.5:0)+.64*(unit(1)-.5));
      pose.quaternion.setFromUnitVectors(up,normal).multiply(turn);
      pose.position.set(x,y-s*sink,z);
      if(bank)pose.scale.set(s*width*.86,s*(rise*.86+sink),s*depth*.88);
      else pose.scale.set(s*width,s*(rise+sink),s*depth);
      pose.updateMatrix();rocks.setMatrixAt(i,pose.matrix);
      if(bank){
        const step=.71+unit(9)*.46,slide=s*(unit(15)-.5)*2.35;
        pose.position.set(x+bank[0]*step-bank[1]*slide,y-step-.28*s,z+bank[1]*step+bank[0]*slide);
        pose.scale.set(s*(1.32+.57*unit(3)),s*.89,s*1.15);
        pose.rotateY(.92+unit(6)*2.4);
        pose.updateMatrix();rocks.setMatrixAt(foot++,pose.matrix);
      }
    });
    rocks.computeBoundingSphere();
    return rocks;
  }
  function instances(list){
    if(source)return batch(list);
    // A first visit from another island can happen before the scan arrives.
    // Retire only the temporary instance buffers, never the shared library.
    const group=library.instances("crag",list);
    temporary.set(group,list);
    prepare();
    return group;
  }
  return {prepare,opening,instances};
};
