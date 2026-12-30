"use strict";

// Keep wind on the outdoor batches. Templates are shared with buildings,
// rooms and boats, and a protected tree also carries the camera cutaway.
(function(root){
  // Local height at the fixed base and at full flex, then the tip slope.
  // Guild scans are a unit tall. Island trees and herbs are authored in metres.
  const oak=[1.22,4.72,.031],reed=[.035,1.36,.215],sprig=[.016,.56,.253];
  const plants={grove:oak,pine:oak,thrift:sprig,reeds:reed};
  const bend=`
    #include <begin_vertex>
    if(luFront.z>0. && position.y>fieldFlex.x){
      mat4 stem=modelMatrix*instanceMatrix;
      vec2 foot=stem[3].xz;
      float flex=smoothstep(fieldFlex.x,fieldFlex.y,position.y);
      float slope=hillWind(foot).x*fieldFlex.z*flex;
      slope*=1.+.085*sin(meadowTime*5.1+dot(foot,vec2(.71,.87))+dot(position,vec3(1.9,3.2,1.3)));
      // A world-space bend and small vertical drop, transformed back down
      // the three orthogonal axes including the scan's non-uniform scale.
      vec3 shift=vec3(luWindAxis.x,-.5*slope,luWindAxis.y)*slope*position.y*length(stem[1].xyz);
      transformed+=vec3(dot(stem[0].xyz,shift)/max(dot(stem[0].xyz,stem[0].xyz),.0001),
                        dot(stem[1].xyz,shift)/max(dot(stem[1].xyz,stem[1].xyz),.0001),
                        dot(stem[2].xyz,shift)/max(dot(stem[2].xyz,stem[2].xyz),.0001));
    }
  `;
  // The harbour grass is already laid out in world space, on slopes.
  // Its root is encoded relative to the tip, independent of ground height.
  const tips=`
    #include <begin_vertex>
    if(luFront.z>0. && uv.y>.5){
      vec2 foot=position.xz+vec2(.5-uv.x,.03);
      float slope=hillWind(foot).x*.237;
      transformed+=vec3(luWindAxis.x,-.5*slope,luWindAxis.y)*slope*(uv.y-.5);
    }
  `;
  function create(T){
    const wind=root.LusgateWind;
    if(!wind?.bind)return null;
    const time={value:0},cache=new WeakMap(),scans=new Map();
    function inject(shader,profile){
      wind.bind(shader,time,profile===reed||profile===sprig?0:.16);
      shader.uniforms.fieldFlex={value:profile};
      shader.vertexShader=wind.field+"uniform vec3 fieldFlex;\n"+
        shader.vertexShader.replace("#include <begin_vertex>",bend);
    }
    function blades(material){
      material.customProgramCacheKey=()=>"field-blades";
      material.onBeforeCompile=shader=>{
        wind.bind(shader,time);
        shader.vertexShader=wind.field+shader.vertexShader.replace("#include <begin_vertex>",tips);
      };
    }
    function attach(mesh,profile){
      const source=mesh.material;
      let variants=cache.get(source);
      if(!variants)cache.set(source,variants=new Map());
      if(!variants.has(profile)){
        const paint=source.clone(),shadows=profile!==reed&&profile!==sprig;
        paint.customProgramCacheKey=()=>source.customProgramCacheKey()+"-field";
        paint.onBeforeCompile=(shader,renderer)=>{
          source.onBeforeCompile(shader,renderer);
          inject(shader,profile);
        };
        let depth;
        if(shadows){
          depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:source.map,
            alphaMap:source.alphaMap,alphaTest:source.alphaTest,side:source.shadowSide??source.side});
          depth.customProgramCacheKey=()=>"field-depth";
          depth.onBeforeCompile=shader=>inject(shader,profile);
        }
        variants.set(profile,{paint,depth});
      }
      const {paint,depth}=variants.get(profile);
      mesh.material=paint;
      if(depth)mesh.customDepthMaterial=depth;
    }
    function island(group,key){
      const profile=plants[key];
      if(profile)for(const mesh of group.children)attach(mesh,profile);
    }
    function tree(mesh,exposure=.8){
      if(!scans.has(exposure))scans.set(exposure,[.25,.86,.037*exposure]);
      attach(mesh,scans.get(exposure));
    }
    return {time,blades,island,tree,cityTree:mesh=>tree(mesh,.42),sprig:shader=>inject(shader,sprig)};
  }
  root.CoastFieldWind={create};
})(globalThis);
