"use strict";
// In scene.js, after the assembly loop and before progress(.85,'assembled'):
// globalThis.LusgateDrapes?.bind(T,glbs,windTime)?.(scene);
// Local coordinates are those of the three registered Pixal scans. The street
// and return-wall LODs share positions and UVs, but have different index sets.
(function(root){
  const bindings=new WeakMap();
  // The ivy clings to a woody branch along the top. Leave that branch and the
  // wall contacts fixed. Short strands lead the heavier, lower ends of the vine.
  const ivy=`
    float drop=-p.y-.278;
    if(drop<=0. || p.z<=.012)return vec3(0.);
    float freeEnd=p.z+.42*max(0.,drop-.27);
    float flex=smoothstep(.012,.193,freeEnd)*smoothstep(0.,.425,drop);
    float lag=1.65*drop;
  `;
  const canopy=`
    float edge=abs(p.x);
    if(edge>=1.29 || p.z<=-.395)return vec3(0.);
    // The white-striped canvas runs from the back rail to the front batten.
    // Under the batten, keep the compass / horse plaque and its studs still.
    bool sail=p.z<.398 && p.y>.425 && edge<1.23;
    float drop=.377-p.y;
    if(!sail && (drop<=0. || p.z<.478 || edge<.80))return vec3(0.);
    float flex=smoothstep(.80,1.02,edge)*(1.-smoothstep(1.125,1.29,edge));
    float lag=sail ? .17 : .49+1.3*drop;
  `;
  const stable=`
    // Only the two scalloped hems under the forward lintel. The blue ceramic
    // tiles, diagonal braces, trough and posts belong to this same material.
    if(p.y>=2.397 || p.y<2.08 || p.z<1.43 || p.z>1.65)return vec3(0.);
    float margin=max(min(p.x+2.48,-.48-p.x),min(p.x-1.065,3.24-p.x));
    if(margin<=0.)return vec3(0.);
    float drop=2.397-p.y,flex=smoothstep(0.,.31,margin);
    float lag=.66+2.3*drop;
  `;
  const billow=`
    if(sail){
      // A smooth arch along the span has zero slope at both tied edges.
      // Follow its gradient with the shading normal as the gust crosses it.
      float u=(p.z+.395)/.793,v=clamp((edge-.82)/.41,0.,1.);
      float bow=4.*u*(1.-u),side=1.-v*v*(3.-2.*v);
      float crest=.033+.022*sin(phase)+.010*sin(1.65*phase+2.7*p.z);
      // A pitched sail can lift on either side of the street. Allow more
      // downwind travel when the pitch lets the fabric rise freely.
      float pitch=(scale.y*(-.28+.67*p.z)+frame[2].y)/scale.z;
      float drag=.045+max(0.,-pitch*facing);
      float lift=force*crest*bow*bow*side*inversesqrt(1.+drag*drag);
      vec2 slope=vec2(-6.*v*(1.-v)*sign(p.x)*bow*bow/.41,8.*bow*(1.-2.*u)*side/.793);
      n.xz-=n.y*(force*crest/scale.y)*slope;
      return (up+downwind*drag)*lift;
    }
  `;
  const vine=`
    float flutter=sin(phase+2.35*p.x),roll=sin(1.3*phase+1.56*p.y);
    float swing=(.131+.033*flutter+.023*roll)*.90*force*flex;
    // Keep narrow garlands together. A wall reduces the available travel
    // along the wind. Reserve space for the lift on tilted trellises too.
    swing*=min(1.,1.19*scale.x/scale.y)*(1.-.48*max(0.,-facing));
    float inward=drop*scale.y*max(0.,-downwind.z+.1*abs(up.z));
    swing=min(swing,(p.z-.012)/max(.0001,inward));
  `;
  const hem=shade=>`
    float ruffle=sin(phase)+.29*sin(phase*1.73+4.1*p.x);
    float swing=(${shade?".278+.108":".225+.082"}*ruffle)*force*flex*smoothstep(0.,.065,drop);
  `;
  function motion(kind,field){
    const leaf=kind==="ivy",shade=kind==="lu-awning";
    return field+`
  vec3 lusgateDrape(vec3 p,inout vec3 n,vec3 eye){
    ${leaf?ivy:shade?canopy:stable}
    mat4 frame=modelMatrix;
    #ifdef USE_INSTANCING
      frame=frame*instanceMatrix;
    #endif
    vec3 viewDelta=frame[3].xyz-eye;
    float nearWeight=1.-smoothstep(${leaf?"121.,625.":"324.,1225."},dot(viewDelta,viewDelta));
    if(nearWeight<=0.)return vec3(0.);
    vec3 scale=vec3(length(frame[0].xz),frame[1].y,length(frame[2].xz));
    vec2 world=(frame*vec4(p,1.)).xz;
    float force=nearWeight*hillWind(world+lag*luWindAxis).x;
    float phase=meadowTime*${leaf?"4.26":"5.23"}-2.70*dot(world,luWindAxis)-lag*1.79;
    // The scans include sheared awnings, sloping trellises and non-uniform
    // instances. Transform the two world directions back through the full basis.
    mat3 local=inverse(mat3(frame));
    vec3 up=local[1],downwind=local*vec3(luWindAxis.x,0.,luWindAxis.y);
    float facing=dot(luWindAxis,frame[2].xz)/scale.z;
    ${shade?billow:""}
    ${leaf?vine:hem(shade)}
    // Rotate the hanging length in the vertical plane of the common wind.
    float rise=swing*swing/(1.+sqrt(max(0.,1.-swing*swing)));
    float travel=drop*scale.y*swing,lift=drop*scale.y*rise;
    ${leaf?"":`
    // Rotate the measured ply in that same plane, even on oblique facades.
    float ply=(p.z-${shade?".527":"1.565"})*scale.z*facing;
    lift+=ply*swing;
    travel=max(0.,travel-ply*rise);
    n.z-=n.y*swing*facing*scale.z/scale.y;`}
    n.y+=dot(n.xz,downwind.xz)*swing*scale.y;
    return downwind*travel+up*lift;
  }
  `;
  }
  function dress(mat,code,key,time,eye){
    const before=mat.onBeforeCompile,base=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>base+"/LusgateDrapes/"+key;
    mat.onBeforeCompile=function(shader,renderer){
      before.call(this,shader,renderer);
      shader.uniforms.meadowTime=time;
      globalThis.LusgateWind.bind?.(shader,time);
      let vertex=shader.vertexShader;
      if(eye){
        shader.uniforms.drapeEye=eye;
        vertex="uniform vec3 drapeEye;\n"+vertex.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          vec3 unusedDrapeNormal=vec3(0.);
          transformed+=lusgateDrape(position,unusedDrapeNormal,drapeEye);`);
      }else{
        vertex=vertex.replace("#include <beginnormal_vertex>",`
          #include <beginnormal_vertex>
          vec3 drapeOffset=lusgateDrape(position,objectNormal,cameraPosition);`)
          .replace("#include <begin_vertex>","#include <begin_vertex>\n transformed+=drapeOffset;");
      }
      shader.vertexShader=code+vertex;
    };
    mat.needsUpdate=true;
  }
  function bind(T,glbs,windTime){
    const field=root.LusgateWind?.field;
    if(!field)return;
    const ready=new Map();
    for(const kind of ["lu-awning","lu-pergola","ivy"]){
      glbs[kind]?.scene.traverse(o=>{
        if(!o.isMesh)return;
        const mat=o.material;
        let state=bindings.get(mat);
        if(!state){
          const code=motion(kind,field),eye={value:new T.Vector3()};
          const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
          dress(mat,code,kind,windTime);
          dress(depth,code,kind,windTime,eye);
          state={eye,depth};
          bindings.set(mat,state);
          mat.addEventListener("dispose",()=>depth.dispose());
        }
        ready.set(mat,state);
      });
    }
    // Call once after assembly. Mesh and InstancedMesh share these materials,
    // including the return-wall ivy. Fade shadows by the view, not the sun.
    return scene=>scene.traverse(o=>{
      const state=ready.get(o.material);
      if(!state || !o.castShadow || o.customDepthMaterial)return;
      o.customDepthMaterial=state.depth;
      const before=o.onBeforeShadow;
      o.onBeforeShadow=function(renderer,object,camera){
        before.apply(this,arguments);
        state.eye.value.setFromMatrixPosition(camera.matrixWorld);
      };
    });
  }
  root.LusgateDrapes={bind};
})(globalThis);
