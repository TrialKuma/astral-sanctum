"use strict";

// Each wet scan is three arches long. In its own frame +X is downstream.
// The stacked bearing arches under the east road use a closed stone top.
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateAqueduct=factory();
})(function(){
  const length=167/6,grade=-.005;
  function assemble(rows){
    const courses=new Map(),other=[],mouths=[];
    for(const row of rows){
      const [kind,m,band]=row;
      if(kind==="waterends")continue;
      if((kind==="waterway"||kind==="backarcade")&&(band==="arch"||band==="street-arcade")){
        if(!courses.has(band))courses.set(band,[]);
        courses.get(band).push(m);
      }else other.push(row);
    }
    for(const [band,stations]of courses){
      // The south channel falls westwards. Keep its surveyed pier centres
      // and fit the small missing shear to meet the actual next station.
      stations.sort((a,b)=>b[7]-a[7]);
      const first=stations[0],last=stations[stations.length-1],run=length*(stations.length-1);
      const dir=last[3]>first[3]?1:-1;
      for(const [i,base]of stations.entries()){
        const m=base.slice();
        m[0]=(last[3]-first[3])/run;m[8]=(last[11]-first[11])/run;
        m[4]=(last[7]-first[7])/run-grade*m[5];
        m[2]*=dir;m[10]*=dir;
        // Two neighbouring bays share a draw and LOD range.
        other.push(["waterway",m,"channel:"+band+":"+Math.floor(i/2)]);
        if(i&&i!==stations.length-1)continue;
        const side=i?1:-1,cap=m.slice();
        for(const axis of [0,4,8]){
          const slope=m[axis]+grade*m[axis+1];
          cap[axis+3]+=side*length*.5*slope;
          cap[axis]=side*slope-grade*m[axis+1];
          cap[axis+2]*=side;
        }
        mouths.push(cap[3],cap[11]);
        other.push(["waterends",cap,"channel:terminals"]);
      }
    }
    return {rows:other,mouths:new Float32Array(mouths)};
  }

  function water(mat,time,low,mouths){
    if(mat.name!=="Lusgate-course")return;
    mat.customProgramCacheKey=()=>low?"Lusgate-current-low":"Lusgate-current";
    mat.onBeforeCompile=shader=>{
      shader.uniforms.courseTime=time;
      shader.uniforms.courseMouths={value:mouths};
      const declaration=`
        uniform float courseTime;
        varying vec2 courseUv;
        varying vec3 courseAlong;
        varying vec2 courseEnd;
      `;
      shader.vertexShader="uniform vec2 courseMouths[4];\n"+declaration+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        courseUv=uv;
        vec3 direction=vec3(1.,0.,0.);
        vec2 station=position.xz;
        #ifdef USE_INSTANCING
          direction=mat3(instanceMatrix)*direction;
          station=(instanceMatrix*vec4(position,1.)).xz;
        #endif
        courseEnd=vec2(
          min(distance(station,courseMouths[0]),distance(station,courseMouths[2])),
          min(distance(station,courseMouths[1]),distance(station,courseMouths[3])));
        courseAlong=normalize(mat3(modelViewMatrix)*direction);
        // Six whole texture periods meet at every station. The end faces
        // and submerged bed remain below the lip even on the widest ripple.
        if(position.y+.005*position.x>9.8){
          float run=(position.x*(36./167.)+3.)*6.2831853;
          float acrossWater=.5+position.z/1.88;
          transformed.y+=.011*sin(run-courseTime*2.1+1.6*acrossWater)
                        +.005*sin(3.*run-courseTime*4.7-3.7*acrossWater);
        }
      `);
      shader.fragmentShader=declaration+shader.fragmentShader
        .replace("#include <map_fragment>",`
          float across=courseUv.y*2.-1.;
          float along=6.2831853*courseUv.x;
          float edge=smoothstep(.63,1.,abs(across));
          float nearFlow=1.-smoothstep(38.,91.,vViewPosition.z);
          float longWave=sin(along-courseTime*2.1+courseUv.y*1.6);
          float riffle=sin(3.*along-courseTime*4.7-3.7*courseUv.y);
          float shore=sin(5.*along-courseTime*4.15+9.*abs(across)+longWave);
          vec2 channel=vec2(courseUv.x, .5+.423*across);
          vec2 drift=vec2(-.334*courseTime+.036*riffle,.038*longWave);
          vec3 tide=texture2D(map,channel+drift).rgb;
          ${low?"":`
            vec2 crossWave=vec2(2.*channel.x-.431*courseTime+.021*shore,1.-channel.y+.042*riffle);
            tide=mix(tide,texture2D(map,crossWave).rgb,.37*nearFlow);
          `}
          float glint=smoothstep(.46,.93,tide.g+.08*riffle);
          float seam=edge*(.54+.44*shore);
          // Follow the two surveyed intake grilles and the two outfalls.
          float throat=min(courseEnd.x,courseEnd.y);
          float openWater=smoothstep(.68,1.43,throat);
          float foamBand=1.-smoothstep(.84,2.47,min(courseEnd.x,.15+1.24*courseEnd.y)+.18*riffle);
          float foam=foamBand*smoothstep(.26,.82,tide.g+.23*shore+.16*riffle);
          vec3 stream=mix(vec3(.009,.12,.17),vec3(.068,.444,.481),tide.g);
          stream+=vec3(.071,.132,.151)*glint;
          stream=mix(stream,vec3(.215,.54,.506),seam*.53);
          stream=mix(stream,vec3(.58,.832,.82),foam*.89);
          diffuseColor.rgb*=stream*(.37+.63*openWater);
        `).replace("#include <normal_fragment_maps>",`
          #include <normal_fragment_maps>
          vec3 acrossRun=cross(normal,courseAlong);
          float tiltWater=.056*longWave+nearFlow*(.048*riffle+.071*glint);
          normal=normalize(normal+courseAlong*tiltWater+acrossRun*(.044*riffle+.049*shore*edge));
        `).replace("#include <opaque_fragment>",`
          float skyLight=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
          outgoingLight+=vec3(.047,.107,.121)*(.18+skyLight+.64*glint+seam)*openWater;
          outgoingLight+=vec3(.104,.147,.158)*foam*openWater;
          #include <opaque_fragment>
        `);
    };
  }
  return {assemble,water};
});
