"use strict";

// Emissive-only mip chain. The opaque world, scenery, UI and names never
// enter the extraction pass. No screen readback or extra world
// render. The normal scene still owns its MSAA depth and shadow buffers.
function createCombatFinish(T,scene,camera,streams){
  const {min,max,round}=Math;
  const lightScene=new T.Scene(),screen=new T.Scene();
  const size=new T.Vector2(),black=new T.Color(0),saved=new T.Color();
  const screenCamera=new T.OrthographicCamera(-1,1,1,-1,0,1);
  let target=null,passes=0,active=false,shade=0;
  const emissive=streams.map(({geo,mesh},index)=>{
    const mat=new T.ShaderMaterial({
      vertexShader:ElementShaders.vertex,fragmentShader:ElementShaders.fragment,
      // The three emission streams differ only in gain. Share one program.
      uniforms:{...mesh.material.uniforms,layerWeight:{value:[.28,.61,1.08][index]}},defines:{FX_EMISSION:1},
      transparent:true,depthTest:false,depthWrite:false,toneMapped:false,
      blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true
    });
    const proxy=new T.Mesh(geo,mat);
    proxy.matrixAutoUpdate=false;
    proxy.frustumCulled=false;
    lightScene.add(proxy);
    return proxy;
  });
  const uniforms={emission:{value:null},pixel:{value:new T.Vector2()},gain:{value:1}};
  const mix=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,transparent:true,toneMapped:false,
    blending:T.CustomBlending,blendEquation:T.AddEquation,
    blendSrc:T.OneMinusDstColorFactor,blendDst:T.OneFactor,
    vertexShader:`
      varying vec2 at;
      void main(){ at=uv; gl_Position=vec4(position.xy,0.,1.); }
    `,
    fragmentShader:`
      varying vec2 at;
      uniform sampler2D emission;
      uniform vec2 pixel;
      uniform float gain;
      // Trilinear mip selection and a four-tap tent at each octave. Unlike
      // screen-wide threshold bloom this cannot brighten a cliff or the HUD.
      vec3 octave(float lod){
        vec2 d=pixel*exp2(lod)*.53;
        return (textureLod(emission,at+d,lod).rgb+textureLod(emission,at-d,lod).rgb
          +textureLod(emission,at+vec2(d.x,-d.y),lod).rgb
          +textureLod(emission,at+vec2(-d.x,d.y),lod).rgb)*.25;
      }
      void main(){
        vec3 halo=octave(1.12)*.22+octave(2.29)*.266+octave(3.58)*.27+octave(4.78)*.19;
        // Roll off a white core gradually instead of hard clipping it.
        gl_FragColor=vec4(.74*(1.-exp(-halo*gain)),1.);
      }
    `
  }));
  mix.frustumCulled=false;
  screen.add(mix);
  const mainLights=[];
  function configure(renderer){
    renderer.getDrawingBufferSize(size);
    const ratio=min(.5,704/max(size.x,size.y));
    const w=max(16,round(size.x*ratio)),h=max(16,round(size.y*ratio));
    if(!target){
      const hdr=renderer.extensions.has("EXT_color_buffer_float")||renderer.extensions.has("EXT_color_buffer_half_float");
      target=new T.WebGLRenderTarget(w,h,{type:hdr?T.HalfFloatType:T.UnsignedByteType,
        depthBuffer:false,stencilBuffer:false,generateMipmaps:true,
        minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter});
      target.texture.name="Spell emission";
      target.texture.generateMipmaps=true;
      uniforms.emission.value=target.texture;
      uniforms.gain.value=hdr?.77:1.32;
    }else if(target.width!==w||target.height!==h)target.setSize(w,h);
    uniforms.pixel.value.set(1/w,1/h);
  }
  function preload(renderer){
    // Match the actual target colour space without drawing a dummy frame.
    const before=renderer.getRenderTarget();
    configure(renderer);
    try{
      renderer.setRenderTarget(target);
      renderer.compile(lightScene,camera);
    }finally{renderer.setRenderTarget(before);}
    renderer.compile(screen,screenCamera);
  }
  function prepare(enabled,blackout){
    active=enabled;shade=blackout;
    passes=0;
  }
  function render(renderer){
    if(shade>0){
      mainLights.length=0;
      for(const light of scene.children){
        if(!light.isDirectionalLight&&!light.isHemisphereLight)continue;
        mainLights.push(light,light.intensity);
        light.intensity*=1-.84*shade;
      }
      try{renderer.render(scene,camera);}
      finally{for(let j=0;j<mainLights.length;j+=2)mainLights[j].intensity=mainLights[j+1];}
    }else renderer.render(scene,camera);
    if(!active)return;
    let any=false;
    for(let j=0;j<streams.length;j++){
      emissive[j].visible=streams[j].mesh.visible;
      any=any||emissive[j].visible;
    }
    if(!any)return;
    configure(renderer);
    const auto=renderer.autoClear,alpha=renderer.getClearAlpha(),before=renderer.getRenderTarget();
    renderer.getClearColor(saved);
    try{
      renderer.autoClear=false;
      renderer.setRenderTarget(target);
      renderer.setClearColor(black,0);
      renderer.clear(true,false,false);
      // WebGLRenderer builds the mipmaps here, after drawing all emitters.
      renderer.render(lightScene,camera);
      renderer.setRenderTarget(before);
      renderer.render(screen,screenCamera);
      passes=2;
    }finally{
      renderer.setRenderTarget(before);
      renderer.setClearColor(saved,alpha);
      renderer.autoClear=auto;
    }
  }
  function dispose(){
    target?.dispose();
    for(const mesh of emissive)mesh.material.dispose();
    mix.material.dispose();
    mix.geometry.dispose();
  }
  return {preload,prepare,render,dispose,stats:()=>({passes,width:target?.width||0,height:target?.height||0,
    hdr:target?.texture.type===T.HalfFloatType,levels:target?1+Math.floor(Math.log2(max(target.width,target.height))):0})};
}

// Body-space cloth inlay shares the skinning pass. Hide it on faces and
// props, and preserve all character-specific material callbacks and keys.
function createBarrierWeave(T){
  const phase={value:new T.Vector3()};
  const wrapped=new Map();
  function bind(actor,hero=window.Grande?.hero){
    if(!actor)return;
    const amber=hero==="knibbs"||hero==="haart";
    const materials=new Set(actor.userData.bodyMaterials||[]);
    if(!materials.size)actor.traverse(n=>{
      if(n.isSkinnedMesh)materials.add(n.material);
    });
    for(const mat of materials){
      if(!mat?.isMeshStandardMaterial||/portrait|face/i.test(mat.name)||wrapped.has(mat))continue;
      const hook=mat.onBeforeCompile,cache=mat.customProgramCacheKey,key=cache.call(mat);
      wrapped.set(mat,{hook,cache});
      mat.customProgramCacheKey=()=>key+":barrier-weave:"+amber;
      mat.onBeforeCompile=function(shader,...args){
        hook.call(this,shader,...args);
        shader.uniforms.barrierClock=phase;
        shader.vertexShader="varying vec3 weavePos;\n"+shader.vertexShader.replace(
          "#include <begin_vertex>","#include <begin_vertex>\nweavePos=position;"
        );
        shader.fragmentShader="varying vec3 weavePos; uniform vec3 barrierClock;\n"+shader.fragmentShader.replace(
          "#include <opaque_fragment>",`
            if(barrierClock.x>.001){
              vec3 b=weavePos;
              float t=barrierClock.y;
              float h=smoothstep(.07,.29,b.y)*(1.-smoothstep(1.33,1.62,b.y));
              vec2 cell=vec2(2.228*atan(b.z,b.x+.00001),b.y*4.22-.34*t);
              vec2 cut=fract(vec2(cell.x+cell.y,cell.x-cell.y))-.5;
              float d=max(abs(cut.x),abs(cut.y));
              float width=clamp(fwidth(d)*.52,.021,.107);
              float rim=1.-smoothstep(.018,.018+width,abs(d-.415));
              float glint=1.-smoothstep(.012,.012+width,abs(d-.17));
              float band=pow(.5+.5*sin(5.4*b.y-4.9*t+1.2*b.x),5.);
              float facing=1.-min(1.,abs(dot(normalize(normal),normalize(vViewPosition))));
              vec3 color=${amber?"vec3(1.,.39,.036)":"vec3(.064,.62,1.)"};
              float charge=barrierClock.x*h;
              float etch=(rim*.66+glint*.35)*(.16+band*.85);
              outgoingLight+=color*charge*(.05+etch+.77*facing*facing+.31*barrierClock.z);
              outgoingLight+=vec3(1.,.95,.81)*band*rim*charge*.28;
            }
            #include <opaque_fragment>
          `);
      };
      mat.needsUpdate=true;
    }
  }
  function update(s){
    const remaining=s?.player?.barrierTime||0;
    phase.value.set(Math.min(1,remaining*4),s?.time||0,0);
    if(remaining>0)for(const e of s.effects||[]){
      if(e.barrier&&e.kind==="wound")phase.value.z=Math.max(phase.value.z,1-e.t/.245);
    }
  }
  function dispose(){
    for(const [m,{hook,cache}] of wrapped){m.onBeforeCompile=hook;m.customProgramCacheKey=cache;m.needsUpdate=true;}
    wrapped.clear();
  }
  return {bind,update,dispose};
}
