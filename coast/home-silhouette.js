"use strict";

function createHomeSilhouette(T,scene){
  const shade=new T.Group(),eye=new T.Vector3(),probe={value:new T.Vector2()};
  shade.name="民居 · 屋后人影";shade.visible=false;shade.renderOrder=7;
  scene.add(shade);
  // Max blending keeps overlapping sleeves, collars and hair at one light
  // level. No depth or stencil writes are needed for the marker.
  const ink=new T.ShaderMaterial({
    uniforms:{probe},transparent:true,depthFunc:T.GreaterDepth,depthWrite:false,
    blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
    toneMapped:false,vertexShader:`
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      uniform vec2 probe;
      varying vec3 facing;
      varying float lift;
      void main(){
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        facing=normalize(transformedNormal);
        lift=(modelMatrix*vec4(transformed,1.)).y-probe.y;
        gl_Position.z=gl_Position.w*probe.x;
      }
    `,fragmentShader:`
      varying vec3 facing;
      varying float lift;
      void main(){
        // Soften the many sub-pixel folds and ornaments inside the coat.
        float az=abs(normalize(facing).z);
        float edge=(1.-smoothstep(.01,.45,az))*(1.-.75*smoothstep(.24,.85,fwidth(az)));
        float rise=smoothstep(-1.15,1.09,lift);
        vec3 amber=mix(vec3(.734,.558,.333),vec3(.864,.738,.536),rise);
        gl_FragColor=vec4(mix(amber,vec3(.992,.914,.752),.82*edge),1.);
      }
    `
  });
  let subject;
  const parts=[];
  function bind(hero){
    subject=hero;
    const body=hero.userData.bodyMaterials;
    hero.traverse(o=>{
      if(!o.isMesh||(!o.isSkinnedMesh&&body&&!body.includes(o.material)))return;
      // Knibbs has a separate skinned mesh for every stitch on his pouch.
      if(/^ANIM_pouch_|thumb_window_local_cover/.test(o.name))return;
      const mesh=o.isSkinnedMesh?new T.SkinnedMesh(o.geometry,ink):new T.Mesh(o.geometry,ink);
      if(o.isSkinnedMesh){
        mesh.skeleton=o.skeleton;
        mesh.bindMatrix.copy(o.bindMatrix);
        mesh.bindMode=o.bindMode;
        mesh.boundingSphere=o.boundingSphere||o.geometry.boundingSphere;
      }
      mesh.frustumCulled=false;mesh.matrixAutoUpdate=false;
      mesh.matrix=o.matrixWorld;
      mesh.morphTargetInfluences=o.morphTargetInfluences;
      parts.push({o,mesh});shade.add(mesh);
    });
  }
  return (hero,camera,enabled)=>{
    shade.visible=false;
    if(subject&&subject!==hero){
      shade.clear();parts.length=0;subject=null;
    }
    if(!enabled||!hero?.visible)return;
    // Keep each live vertex in screen XY, but test the whole body at a
    // depth just ahead of the outstretched arms, hair and flowing coat.
    eye.setFromMatrixPosition(hero.matrixWorld);eye.y+=1.19;
    probe.value.y=eye.y;
    eye.applyMatrix4(camera.matrixWorldInverse);
    if(eye.z> -3)return;
    eye.z+=1.84;
    probe.value.x=eye.applyMatrix4(camera.projectionMatrix).z;
    if(subject!==hero)bind(hero);
    for(const {o,mesh} of parts){
      mesh.visible=o.material.visible;
      for(let n=o;n&&n!==hero;n=n.parent)if(!n.visible){mesh.visible=false;break;}
    }
    shade.visible=true;shade.updateMatrixWorld(true);
  };
}
