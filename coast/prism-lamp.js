"use strict";

// The pickup group drives hits, collapse and respawn. Only replace its artwork.
window.GrandePrismLamp=(()=>{
  let prototype,distant,pending;
  async function load(){
    const src=await grandeAsset("grande-prism-lamp","GrandePrismLampGLB");
    const bytes=CoastPlatform.browser.assets.base64(src);
    const glb=await new CoastGLTFLoader().parseAsync(bytes.buffer,"");
    globalThis.CoastDelivery?.refine(glb);
    const {scene}=glb;
    const mesh=scene.getObjectByName("prism");
    if(!mesh?.isMesh)throw new Error("Missing prism mesh");
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.scale.setScalar(3.136);
    mesh.material.emissiveIntensity=1.25;
    distant=scene.getObjectByName("prismFar")?.geometry||mesh.geometry;
    prototype=mesh;
  }
  function prepare(){
    return pending??=load().catch(error=>console.warn("魔导路灯使用备用外观",error));
  }
  function mount(group){
    const install=()=>{
      if(!prototype)return;
      const glow=group.children.find(child=>child.isSprite);
      group.clear().add(prototype.clone());
      if(glow){
        glow.scale.setScalar(1.92);
        glow.position.set(0,2.37,.38);
        group.add(glow);
      }
    };
    if(prototype)install();
    else prepare().then(install);
  }
  // Street lamps share the pickup's metal and glass textures. Tint only the
  // emitting panes, leaving violet reserved for collectible sources.
  function amber(roof){
    const mat=prototype.material.clone();
    mat.emissiveIntensity=.86;mat.alphaToCoverage=roof.alphaToCoverage;
    mat.onBeforeCompile=shader=>{
      roof.onBeforeCompile(shader);
      shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",`
        #include <emissivemap_fragment>
        float lampLight=max(totalEmissiveRadiance.b,totalEmissiveRadiance.r);
        float violet=min(diffuseColor.r,diffuseColor.b)-diffuseColor.g;
        float glass=smoothstep(.004,.044,max(1.65*violet,lampLight));
        float value=clamp(max(diffuseColor.r,diffuseColor.b)+.35*lampLight,.12,1.);
        vec3 amber=vec3(1.,.43,.06)+vec3(0.,.31,.32)*smoothstep(.30,.90,value);
        diffuseColor.rgb=mix(diffuseColor.rgb,amber*value,glass);
        totalEmissiveRadiance=amber*.77*max(value*glass,lampLight);
      `);
    };
    return mat;
  }
  function street(T,root,roof,fallback){
    const sites=[],matrix=new T.Matrix4();
    let cursor=0,near,far,lastX,lastZ,lastHalfX,lastHalfZ;
    function batch(name,geometry,material){
      const mesh=new T.InstancedMesh(geometry,material,256);
      mesh.name=name;
      mesh.count=0;
      mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.castShadow=mesh.receiveShadow=true;
      root.add(mesh);
      return mesh;
    }
    const install=()=>{
      const model=prototype||fallback();
      const mat=prototype?amber(roof):model.material;
      near=batch("Guild amber lamps",model.geometry,mat);
      far=batch("Guild amber lamps · distant",distant||model.geometry,mat);
    };
    if(prototype)install();else prepare().then(install);
    return (x,z,halfX,halfZ)=>{
      if(!near)return;
      if(cursor===root.children.length&&x===lastX&&z===lastZ&&halfX===lastHalfX&&halfZ===lastHalfZ)return;
      lastX=x;lastZ=z;lastHalfX=halfX;lastHalfZ=halfZ;
      // The city appends blocks as they appear. Their lamp anchors are local
      // to the block, so instances of the same house keep their own positions.
      while(cursor<root.children.length){
        const group=root.children[cursor++],p=group.position,c=Math.cos(group.rotation.y),s=Math.sin(group.rotation.y);
        for(const [u,v,w,scale] of group.userData.lampSites||[])
          sites.push({group,x:p.x+c*u+s*w,y:p.y+v,z:p.z+c*w-s*u,scale:scale*(prototype?3.2:1)});
      }
      near.count=far.count=0;
      for(const site of sites){
        const dx=site.x-x,dz=site.z-z;
        if(!site.group.visible||Math.abs(dx)>halfX+4||Math.abs(dz)>halfZ+9)continue;
        // A low street camera can see an entire avenue past a lamp at arm's
        // length. The streaming rectangle only culls, it cannot select LOD.
        // Keep the original glass ribs and fluted post a little past 13 m.
        site.close=dx*dx+dz*dz<(site.close?15*15:13*13);
        const mesh=site.close?near:far;
        const s=site.scale;
        matrix.makeScale(s,s,s).setPosition(site.x,site.y,site.z);
        mesh.setMatrixAt(mesh.count++,matrix);
      }
      for(const mesh of [near,far]){
        mesh.visible=mesh.count>0;
        if(!mesh.visible)continue;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
        mesh.instanceMatrix.needsUpdate=true;
      }
    };
  }
  if(window.Grande?.ric&&!globalThis.CoastDelivery?.catalog)prepare();
  return {mount,street,prepare};
})();
