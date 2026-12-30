"use strict";

// One shared set of UV meshes for the southern mine and wind farms. Keep
// the original island figures alive for the atlas, distant views and the
// windmill animation mixer. The chart still owns placement and collision.
globalThis.createHarborWorks=function(T,library,sight,redraw,platform=CoastPlatform.browser){
  const figures=new Set(["mill","kiln","crane","minecart","logpile"]);
  const mounts=new WeakMap(),waiting=new Set();
  let models,loading,retryAt=0;
  function finish(material){
    material.map.anisotropy=library.detail==="light"?2:4;
    material.customProgramCacheKey=()=>"southern-workshop";
    material.onBeforeCompile=s=>{
      s.vertexShader="attribute vec4 _finish; varying vec4 surface;\n"+s.vertexShader.replace(
        "#include <begin_vertex>","#include <begin_vertex>\n surface=_finish;");
      s.fragmentShader="varying vec4 surface;\n"+s.fragmentShader
        .replace("#include <color_fragment>",`
          #include <color_fragment>
          diffuseColor.rgb*=1.+2.*surface.x;
        `)
        .replace("#include <roughnessmap_fragment>","float roughnessFactor=.931-.664*surface.y;")
        .replace("#include <metalnessmap_fragment>","float metalnessFactor=.76*surface.z;")
        .replace("#include <emissivemap_fragment>",`
          totalEmissiveRadiance+=diffuseColor.rgb*surface.w*1.52;
        `)
        .replace("#include <opaque_fragment>",`
          // Cool skylight at a grazing angle distinguishes the cut edges of
          // the rose quartz. The mineral stays opaque and casts a solid shadow.
          float grazing=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
          float gem=smoothstep(.72,.81,surface.y);
          outgoingLight+=gem*(vec3(.29,.16,.23)*grazing*grazing+.1*diffuseColor.rgb);
          outgoingLight+=surface.z*diffuseColor.rgb*(.39+.52*grazing);
          outgoingLight+=.028*sqrt(diffuseColor.rgb);
          #include <opaque_fragment>
        `);
    };
  }
  function replaceOre(group){
    const model=models.crystal;
    // The old crystal mesh has the identity transform. Its existing instance
    // matrices retain exact placement and size, including on sloping ground.
    for(const batch of group.children){
      batch.geometry=model.geometry;batch.material=model.material;
      batch.name=model.name;batch.computeBoundingSphere();
    }
  }
  async function load(){
    const data=await grandeAsset("harbor-works","HarborWorksGLB");
    const bytes=platform.assets.base64(data);
    const glb=await new CoastGLTFLoader().parseAsync(bytes.buffer,"");
    globalThis.CoastDelivery?.refine(glb);
    const shared={};
    for(const id of [...figures,"sails","crystal"]){
      const model=glb.scene.getObjectByName("Bay_"+id);
      if(!model?.geometry?.attributes._finish||!model.material.map)throw Error("南湾模型缺件 "+id);
      model.castShadow=model.receiveShadow=true;
      finish(model.material);
      shared[id]=model;
    }
    sight.protect(glb.scene);
    models=shared;
    for(const group of waiting)replaceOre(group);
    waiting.clear();
    redraw();
  }
  function prepare(){
    if(models||retryAt&&platform.time()<retryAt)return Promise.resolve();
    return loading??=load().catch(e=>{
      console.warn("南湾工坊暂用海岛模型",e);
      loading=null;retryAt=platform.time()+15000;
    });
  }
  function ore(list){
    const batch=library.instances("crystal",list);
    if(models)replaceOre(batch);
    else{waiting.add(batch);prepare();}
    return batch;
  }
  function seatRails(root,body){
    // Rail beds cross gentle slopes in both directions. Tilt only the
    // dressed mesh, leaving the chart anchor and its blocker untouched.
    const {x,z}=root.position,s=root.scale.x,a=root.rotation.y,c=Math.cos(a),t=Math.sin(a);
    const sample=(u,v)=>Coast.floor(x+s*(u*c+v*t),z+s*(v*c-u*t));
    const dx=(sample(-1,0)-sample(1,0))/(2*s),dz=(sample(0,-1.7)-sample(0,1.7))/(3.4*s);
    body.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,1,dz).normalize());
  }
  function show(root,key,pixels){
    let mount=mounts.get(root);
    const distant=pixels<(mount&&!mount.distant?28:37);
    if(!mount){
      if(distant)return;
      if(!models){prepare();return;}
      const original=[...root.children],body=models[key].clone();
      const pivot=key==="mill"?root.getObjectByName("mill_Sails"):null;
      if(key==="mill"&&!pivot)return;
      const rotor=pivot?models.sails.clone():null;
      if(key==="minecart")seatRails(root,body);
      root.add(body);
      if(rotor){rotor.position.copy(pivot.position);root.add(rotor);}
      mount={original,body,pivot,rotor};
      mounts.set(root,mount);
    }
    if(mount.distant!==distant){
      mount.distant=distant;
      for(const child of mount.original)child.visible=distant;
      mount.body.visible=!distant;
      if(mount.rotor)mount.rotor.visible=!distant;
    }
    if(!distant&&mount.rotor)mount.rotor.quaternion.copy(mount.pivot.quaternion);
  }
  function opening(){
    return Promise.race([prepare(),platform.wait(1200)]);
  }
  return {prepare,opening,ore,show,includes:key=>figures.has(key)};
};
