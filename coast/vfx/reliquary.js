"use strict";

// Opaque, depth-tested components of the spells. The original textures are
// sRGB. Shade them in linear space with a sky fill and a cool reflected key.
// Per-instance phases are simulation time, so scrub and live play agree.
function makeSpellReliefs(T,scene,atlas){
  const pools=new Map(),dummy=new T.Object3D();
  let dead=false,clipped=false;
  const vertexShader=`
    attribute vec2 phase;
    varying vec3 N,V,P;
    varying vec2 tex,tick;
    void main(){
      mat3 axes=mat3(instanceMatrix);
      vec3 sq=vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
      N=normalize(axes*(normal/max(sq,vec3(1.e-6))));
      vec4 pos=instanceMatrix*vec4(position,1.);
      V=cameraPosition-pos.xyz;
      P=position;
      tex=uv;
      tick=phase;
      gl_Position=projectionMatrix*viewMatrix*pos;
    }`;
  const fragmentShader=`
    uniform sampler2D painted;
    uniform int kind;
    varying vec3 N,V,P;
    varying vec2 tex,tick;
    void main(){
      vec3 n=normalize(N),v=normalize(V);
      vec3 key=normalize(vec3(-.57,.83,.45)),back=normalize(vec3(.51,.42,-.68));
      float facing=clamp(dot(n,v),0.,1.);
      float rim=pow(1.-facing,2.8);
      float warm=clamp(.5+.5*dot(n,key),0.,1.);
      float kick=max(0.,dot(n,back));
      float gloss=max(0.,dot(n,normalize(key+v)));
      float sweep=pow(max(0.,cos(P.y*6.-tick.x*5.+P.x*2.)),7.);
      vec3 albedo=texture2D(painted,tex).rgb;
      vec3 light=vec3(.39,.38,.44)+vec3(.89,.84,.80)*warm*warm+.18*kick;
      vec3 col=albedo*light;
      if(kind==0){
        // Earth. Pick up only the metal and seams in the hand-painted atlas.
        float brass=smoothstep(.08,.32,albedo.r-albedo.b);
        col+=vec3(1.,.49,.085)*(brass*(.39+.6*sweep+tick.y*.55)+.18*rim);
        col+=vec3(1.,.65,.36)*(.08+brass)*pow(gloss,24.);
      }else if(kind==1){
        // Ice. A restrained internal blue, high sheen and a silver rim.
        col+=vec3(.005,.12,.26)*(.32+.6*tick.y)*(.21+albedo.b);
        col+=vec3(.38,.8,1.)*(.37*rim+.084*sweep*warm+.093*kick*kick);
        col+=vec3(.72,.94,1.)*pow(gloss,33.);
      }else if(kind==2){
        // Silver cutting edges pass through a cold stripe, aged brass stays warm.
        float brass=smoothstep(.04,.31,albedo.r-albedo.b);
        float silver=smoothstep(.16,.54,albedo.b)*(1.-brass);
        float glint=pow(max(0.,cos(P.x*9.+P.y*3.-tick.x*16.)),12.);
        col+=vec3(.79,.39,.086)*brass*(.47+.56*glint);
        col+=vec3(.036,.44,.85)*silver*(.46+.89*glint);
        col+=vec3(.24,.32,.64)*rim*(.64+.56*silver);
        col+=vec3(.44,.74,1.)*pow(gloss,27.);
      }else if(kind==3){
        // The raised script lights up after the two chains cross.
        float gilt=smoothstep(.054,.39,albedo.r-albedo.b)*smoothstep(.04,.21,albedo.g);
        float lightBand=pow(max(0.,sin(atan(P.x,P.y+.00001)*4.-tick.x*11.)),9.);
        col+=vec3(1.,.19,.011)*(.033+.49*gilt+.31*gilt*tick.y);
        col+=vec3(.82,.48,.037)*(.46*rim+.65*lightBand*gilt+pow(gloss,32.));
      }
      ${atlas&&typeof makeHaartArt==="function"?makeHaartArt.crystalShader:""}
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`;
  function pool(id,kind,geo,map,capacity){
    const phase=new T.InstancedBufferAttribute(new Float32Array(capacity*2),2);
    phase.setUsage(T.DynamicDrawUsage);
    geo.setAttribute("phase",phase);
    const mat=new T.ShaderMaterial({vertexShader,fragmentShader,
      uniforms:{painted:{value:map},kind:{value:kind}},toneMapped:false});
    const mesh=new T.InstancedMesh(geo,mat,capacity);
    mesh.name="spell."+id;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;
    mesh.count=0;
    mesh.visible=false;
    scene.add(mesh);
    pools.set(id,{mesh,phase,map,capacity,triangles:(geo.index||geo.attributes.position).count/3});
  }
  async function load(){
    if(atlas&&typeof makeHaartArt==="function"){
      pool("mineral",4,makeHaartArt.crystalMesh(T),atlas,24);
      if(!globalThis.GrandeWorld)return;
    }
    if(globalThis.CoastDelivery?.catalog)await CoastDelivery.painted;
    const src=await grandeAsset("grande-wards","GrandeWardsGLB");
    if(dead)return;
    const bytes=src instanceof Uint8Array?src:Uint8Array.fromBase64?Uint8Array.fromBase64(src):Uint8Array.from(atob(src),c=>c.charCodeAt(0));
    const glb=await new CoastGLTFLoader().parseAsync(bytes.buffer,"");
    globalThis.CoastDelivery?.refine(glb);
    glb.scene.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const id=mesh.name,kind=["earth","ice","wheel","chain"].indexOf(id);
      const map=mesh.material.map;
      if(dead||kind<0||!map||(!globalThis.GrandeWorld&&(window.Grande.ric?kind===0:kind!==0))){
        mesh.geometry.dispose();
        map?.dispose();
      }else{
        map.colorSpace=T.SRGBColorSpace;
        pool(id,kind,mesh.geometry,map,kind===2?6:kind===3?52:32);
      }
      mesh.material.dispose();
    });
  }
  const ready=load().catch(error=>console.warn("Spell meshes unavailable",error));
  function begin(){
    clipped=false;
    for(const {mesh} of pools.values())mesh.count=0;
  }
  function put(id,at,sx,sy,sz,yaw,pitch,roll,time,flash=0){
    const entry=pools.get(id);
    if(!entry)return false;
    const {mesh,capacity,phase}=entry;
    if(mesh.count===capacity){clipped=true;return false;}
    dummy.position.fromArray(at);
    dummy.scale.set(sx,sy,sz);
    dummy.rotation.set(pitch,yaw,roll,"YXZ");
    dummy.updateMatrix();
    phase.setXY(mesh.count,time,flash);
    mesh.setMatrixAt(mesh.count++,dummy.matrix);
    return true;
  }
  function finish(){
    for(const {mesh,phase} of pools.values()){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;
      phase.needsUpdate=true;
    }
  }
  function stats(){
    let calls=0,triangles=0;
    for(const p of pools.values())if(p.mesh.count){
      calls++;triangles+=p.mesh.count*p.triangles;
    }
    return {calls,triangles,clipped};
  }
  function dispose(){
    dead=true;
    for(const {mesh,map} of pools.values()){
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
      if(map!==atlas)map?.dispose();
    }
    pools.clear();
  }
  return {ready,begin,put,finish,dispose,stats};
}
