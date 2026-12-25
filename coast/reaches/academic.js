"use strict";

// Only the resident academy owns these textures. A trip past its distant
// silhouette must not load the courtyard, and the shared city atlases survive
// eviction. The light packet contains no tangent/roughness maps.
async function academySurfaces(T,assets,light){
  const tier=light?"light":"full";
  const source=await assets.script("./coast/assets/reaches/academic-"+tier+".js?v=1",
    {field:"academic",timeout:30000});
  const loader=new T.TextureLoader();
  const textures=await Promise.all(Object.entries(source).map(async([name,data])=>{
    const blob=assets.blob([assets.base64(data)],"image/webp");
    const tex=await assets.withURL(blob,url=>loader.loadAsync(url));
    tex.name=name;
    if(!name.endsWith("-nr"))tex.colorSpace=T.SRGBColorSpace;
    if(name.startsWith("academy")){
      // 16-bit UVs store eight periods. Adjacent arch voussoirs share
      // the course direction; the cap and the tapered roof use their own.
      tex.wrapS=tex.wrapT=T.RepeatWrapping;
      tex.repeat.set(8,8);
    }
    tex.anisotropy=light?4:12;
    return [name,tex];
  }));
  return Object.fromEntries(textures);
}

function academyFinish(m,maps){
  if(m.name==="rock")return academyTrim(m,maps);
  if(m.name==="arborLeaf"){
    m.alphaTest=.34;
    return;
  }
  const detail=maps[m.name+"-nr"];
  if(!detail)return;
  // One linear sample stores the two tangent slopes and absolute roughness.
  // Reconstruct the normal after mip filtering to keep grazing edges stable.
  m.normalMap=detail;
  m.customProgramCacheKey=()=>"academy-relief";
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <roughnessmap_fragment>",`
      vec3 surfaceNR = texture2D(normalMap, vNormalMapUv).rgb;
      float roughnessFactor = clamp(surfaceNR.b, .12, 1.);
    `).replace("#include <normal_fragment_maps>",`
      vec2 slope = (surfaceNR.rg * 2. - 1.) * normalScale;
      vec3 mapN = vec3(slope, sqrt(max(.001, 1. - dot(slope, slope))));
      normal = normalize(tbn * mapN);
    `);
  };
}

// Main campus meshes reserve U16 pairs (16384,0) and (49151,0) for
// cream and sand. Untagged texels retain the original masonry UVs.
// A single projection per flat face, in metres, also spans the long fascia.
// The empty atlas band (.18,.41) stores the developed U/V of the two
// stair timber rails. The horizontal grain follows the slope in metres.
function academyTrim(m,maps){
  const detail=maps["academyStone-nr"];
  if(detail)m.normalMap=detail;
  m.customProgramCacheKey=()=>detail?"academy-rock-full":"academy-rock-lite";
  m.onBeforeCompile=s=>{
    s.uniforms.trimStone={value:maps.academyStone};
    s.uniforms.trimWall={value:maps.academyWall};
    if(detail)s.uniforms.trimWallNR={value:maps["academyWall-nr"]};
    s.vertexShader="varying vec4 vTrim;\n"+s.vertexShader.replace("#include <uv_vertex>",`
      #include <uv_vertex>
      vec3 physical=position;
      #ifdef USE_INSTANCING
        physical=(instanceMatrix*vec4(position,1.)).xyz;
      #endif
      vTrim=vec4(physical/2.4,uv.y<.0001?uv.x:0.);
      if(uv.y>.18 && uv.y<.41){
        vTrim.w=-1.;
        vMapUv=vec2(uv.x*48.,(uv.y-.1875)*32.);
      }
    `);
    s.fragmentShader="varying vec4 vTrim;uniform sampler2D trimStone,trimWall,trimWallNR;\n"+
      s.fragmentShader.replace("#include <map_fragment>",`
        vec3 along=abs(cross(dFdx(vTrim.xyz),dFdy(vTrim.xyz)));
        vec2 trimUV=along.y>max(along.x,along.z)?vTrim.xz:(along.x>along.z?vTrim.zy:vTrim.xy);
        if(vTrim.w<.1)trimUV=vMapUv;
        if(vTrim.w<-.5){
          vec2 grain=1.-abs(fract(trimUV*.5)*2.-1.);
          trimUV=(vec2(48.,17.)+vec2(1166.,144.)*grain)/1254.;
        }
        vec2 trimDx=dFdx(trimUV),trimDy=dFdy(trimUV);
        vec4 baseColor;
        if(vTrim.w<.1)baseColor=textureGrad(map,trimUV,trimDx,trimDy);
        else if(vTrim.w<.5)baseColor=textureGrad(trimStone,trimUV,trimDx,trimDy);
        else baseColor=textureGrad(trimWall,trimUV,trimDx,trimDy);
        // Preserve the warm pigment of the original cream and sand in linear light.
        if(vTrim.w>.5)baseColor.rgb*=vec3(1.089,.972,.836);
        else if(vTrim.w>.1)baseColor.rgb*=vec3(1.063,.879,.658);
        diffuseColor*=baseColor;
      `);
    if(detail)s.fragmentShader=s.fragmentShader.replace("#include <roughnessmap_fragment>",`
        vec3 trimNR=vec3(.5,.5,roughness);
        if(vTrim.w>.5)trimNR=textureGrad(trimWallNR,trimUV,trimDx,trimDy).rgb;
        else if(vTrim.w>.1)trimNR=textureGrad(normalMap,trimUV,trimDx,trimDy).rgb;
        float roughnessFactor=clamp(trimNR.b,.12,1.);
      `).replace("#include <normal_fragment_begin>",`
        #define vNormalMapUv trimUV
        #include <normal_fragment_begin>
        #undef vNormalMapUv
      `).replace("#include <normal_fragment_maps>",`
        vec2 slope=trimNR.xy*2.-1.;
        normal=normalize(tbn*vec3(slope,sqrt(max(.001,1.-dot(slope,slope)))));
      `);
  };
}

// South Court only (Foundation.38, plaza). The old UVs restart every ~4.6 m.
// Project in campus metres so the joints cross the original triangle seams.
function makeAcademyPaving(T,source,courtStone,courtInlay,light){
  const m=source.clone();
  m.name="courtStone";
  m.map=courtStone;
  for(const tex of [courtStone,courtInlay]){
    tex.colorSpace=T.SRGBColorSpace;
    tex.wrapS=tex===courtStone?T.RepeatWrapping:T.MirroredRepeatWrapping;
    tex.wrapT=tex===courtStone?T.RepeatWrapping:T.ClampToEdgeWrapping;
    tex.anisotropy=light?4:12;
    tex.needsUpdate=true;
  }
  m.customProgramCacheKey=()=>light?"academic-paving-lite":"academic-paving";
  m.onBeforeCompile=s=>{
    s.uniforms.courtInlay={value:courtInlay};
    s.vertexShader="varying vec2 vCourt;\n"+s.vertexShader.replace("#include <uv_vertex>",`
      #include <uv_vertex>
      vCourt=position.xz;
    `);
    s.fragmentShader="varying vec2 vCourt;uniform sampler2D courtInlay;\n"+
      s.fragmentShader.replace("#include <map_fragment>",`
        // A processional court bounded between the two stairs, a quiet
        // field beyond. Both bands turn before the indoor wings at x=33.
        vec2 court=vCourt-vec2(0.,91.);
        vec2 dist=abs(court)-vec2(25.,5.);
        float border=max(dist.x,dist.y);
        float fx=dFdx(border),fy=dFdy(border);
        float foot=max(.0004,abs(fx)+abs(fy));
        float ribbon=1.-smoothstep(.288-foot*.55,.288+foot*.55,abs(border));
        float radius=length(court);
        float radial=max(.0004,fwidth(radius));
        float dial=1.-smoothstep(3.06-radial*.55,3.06+radial*.55,radius);
        float trim=max(ribbon,dial);
        // Align two distinct bond directions on either side of the cut
        // border. Both transforms continue underneath its full width.
        bool apron=border>0.;
        vec2 base=apron?court.xy:court.yx;
        float scale=apron ? .1028 : .1131;
        vec2 stoneCoord=base*scale+(apron?vec2(.059,.121):vec2(.423,.714));
        vec2 stoneDx=dFdx(court),stoneDy=dFdy(court);
        vec3 stone=textureGrad(map,stoneCoord,
          scale*(apron?stoneDx:stoneDx.yx),scale*(apron?stoneDy:stoneDy.yx)).rgb;
        float value=dot(stone,vec3(.28,.61,.11));
        float lime=1.-smoothstep(.209,.504,value);
        float walk=1.-smoothstep(-.15,.15,border);
        float tone=.5*sin(dot(court,vec2(.297,.168)))+
                   .31*sin(dot(court,vec2(-.49,.944)))+.19*cos(dot(court,vec2(.21,-1.23)));
        // Neutralise the old orange vertex paint without losing its shadows.
        vec3 field=(stone-.54)*1.11+.54;
        field*=mix(vec3(.969,1.043,1.142),vec3(.781,.906,1.186),walk);
        field*=1.+tone*vec3(.077,.042,-.014);
        field*=1.-.073*lime;
        float burnish=0.;
        float carve=0.;
        float relief=.00436*(1.-lime)+.00167*value;

        vec2 courseAxis=dist.x>dist.y?vec2(0.,1.):vec2(1.,0.);
        vec2 dialScale=vec2(.478,-.403)/3.06;
        if(trim>.001){
          // The upper 5/6 of the atlas holds the wind rose, the lower
          // strip is a mirrored, repeating orbital inlay. Use measured
          // gradients at mitres so the ornament never smears at corners.
          bool onDial=radius<4.;
          vec2 engraving=vec2(.499,.584)+dialScale*court;
          float along=dist.x>dist.y?court.y:court.x;
          vec2 course=vec2(along/5.,.0833333-.1700*border);
          vec2 st=onDial?engraving:course;
          vec2 courtDx=onDial?stoneDx*dialScale:vec2(dot(stoneDx,courseAxis)*.2,-.170*fx);
          vec2 courtDy=onDial?stoneDy*dialScale:vec2(dot(stoneDy,courseAxis)*.2,-.170*fy);
          vec3 inlay=textureGrad(courtInlay,st,courtDx,courtDy).rgb;
          float gold=smoothstep(.085,.29,inlay.r-inlay.b)*smoothstep(.065,.36,inlay.g);
          burnish=gold*trim;
          float joint=onDial?abs(radius-3.05):abs(abs(border)-.28);
          float width=onDial?radial:foot;
          carve=trim*(1.-smoothstep(.005,.022+width*.5,joint))*min(1.,.041/width);
          vec3 finish=inlay*vec3(.968,1.041,1.269);
          float fillet=abs(abs(border)-.246);
          float rim=(1.-smoothstep(.003,.009+foot,fillet))*min(1.,.012/foot);
          finish+=rim*vec3(.38,.21,.044);
          burnish=max(burnish,rim);
          finish+=vec3(.019,.021,.047)*(1.-gold);
          finish*=1.-.38*carve;
          field=mix(field,finish,trim);
          relief=mix(relief,.0065+.0011*gold-.0045*carve,trim);
        }
        diffuseColor.rgb*=max(field,vec3(.012));
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.67+.129*lime-.045*value,.462,trim)-.173*burnish+.19*carve;
      `).replace("#include <metalnessmap_fragment>",`
        #include <metalnessmap_fragment>
        metalnessFactor=.018+.031*trim+.436*burnish;
      `).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        ${light?"":`
        vec3 U=dFdx(-vViewPosition),V=dFdy(-vViewPosition);
        vec3 R=cross(V,normal),S=cross(normal,U);
        float jac=dot(U,R);
        vec3 gradient=(dFdx(relief)*R+dFdy(relief)*S)*sign(jac);
        normal=normalize(normal-gradient/max(.000001,abs(jac)));
        `}
      `).replace("#include <opaque_fragment>",`
        vec3 eye=normalize(vViewPosition);
        float glaze=pow(clamp(1.-abs(dot(eye,normal)),.0,1.),3.);
        vec3 reflected=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        float sky=smoothstep(.13,.54,reflected.y)*pow(max(.0,cos(reflected.x*5.3+reflected.z*7.1)),14.);
        outgoingLight+=vec3(.52,.66,.91)*(.014+.044*trim)*glaze*(1.-.54*lime);
        outgoingLight+=vec3(.97,.724,.425)*burnish*(.085+.282*sky);
        #include <opaque_fragment>
      `);
  };
  return m;
}
