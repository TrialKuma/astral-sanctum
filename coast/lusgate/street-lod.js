"use strict";
// Outdoor visibility for the UV scans. Collision, doors, the lift and the
// aqueduct keep their own transforms. No changes to the GLTF templates.
(function(root){
  const clustered=new Set([
    "sill","rail","paving","podium","plinth","spire","grove","clump","ivy","urn",
    "lu-fence","lu-pot","lu-bench","lu-treeseat","lu-loggia","lu-horse",
    "lu-return-blue","lu-return-stone","lu-return-bloom","lu-return-ivy","lu-return-urn"
  ]);
  // The largest props have a slightly longer range. All new index lists
  // address the original positions, normals and UV islands.
  const reach={"lu-hall":45,"lu-pergola":39,"lu-spring":32,"lu-horse":25,"lu-fence":24};
  function indexed(T,source,index){
    const geo=new T.BufferGeometry();
    for(const key in source.attributes)geo.setAttribute(key,source.attributes[key]);
    geo.setIndex(new T.BufferAttribute(index,1));
    geo.boundingBox=source.boundingBox;
    geo.boundingSphere=source.boundingSphere;
    return geo;
  }
  function streetIndex(T,geo,stream,bytes){
    if(!stream)return;
    const [points,length,n,code]=stream;
    // A newly exported asset can keep using the original if its LOD has
    // not been regenerated yet.
    if(geo.attributes.position.count!==points||geo.index?.count!==length)return;
    const src=bytes(code),indices=points<65535?new Uint16Array(n):new Uint32Array(n);
    let at=0,v=0;
    for(let i=0;i<n;i++){
      let b,delta=0,shift=0;
      do{
        if(at===src.length||shift>28)return;
        b=src[at++];delta|=(b&127)<<shift;shift+=7;
      }while(b&128);
      v+=(delta>>>1)^-(delta&1);
      if(v<0||v>=points)return;
      indices[i]=v;
    }
    if(at===src.length)return indexed(T,geo,indices);
  }
  // Bucket the original triangles once. The outlying skirt shares the
  // outermost bins. Cull with the bounds of the complete triangles, never
  // the nominal tile boundary, so an edge cannot open up during a turn.
  function hillside(T,mesh){
    const src=mesh.geometry,p=src.attributes.position;
    if(!src.index||p.isInterleavedBufferAttribute||mesh.castShadow||mesh.detail||Array.isArray(mesh.material))return;
    const xyz=p.array,idx=src.index.array,side=20,width=28;
    const ids=new Uint16Array(idx.length/3),counts=new Uint32Array(side*side);
    const cell=n=>Math.min(side-1,Math.max(0,Math.floor(n/(3*width))+side/2));
    for(let j=0,i=0;j<idx.length;j+=3,i++){
      const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
      const id=cell(xyz[a]+xyz[b]+xyz[c])+side*cell(xyz[a+2]+xyz[b+2]+xyz[c+2]);
      ids[i]=id;counts[id]+=3;
    }
    const starts=new Uint32Array(counts.length),blocks=[],order=new idx.constructor(idx.length);
    for(let i=0,n=0;i<counts.length;i++){
      starts[i]=n;
      if(counts[i])blocks.push({start:n,count:counts[i],box:new T.Box3()});
      n+=counts[i];
    }
    for(let j=0,i=0;i<ids.length;j+=3,i++){
      const id=ids[i],k=starts[id];
      order[k]=idx[j];order[k+1]=idx[j+1];order[k+2]=idx[j+2];starts[id]+=3;
    }
    for(const {start,count,box} of blocks){
      const a=box.min,b=box.max;
      for(let i=start;i<start+count;i++){
        const k=order[i]*3,x=xyz[k],y=xyz[k+1],z=xyz[k+2];
        a.x=Math.min(a.x,x);a.y=Math.min(a.y,y);a.z=Math.min(a.z,z);
        b.x=Math.max(b.x,x);b.y=Math.max(b.y,y);b.z=Math.max(b.z,z);
      }
      box.applyMatrix4(mesh.matrix).expandByScalar(.1);
    }
    const geo=mesh.geometry=indexed(T,src,order);
    mesh.material=[mesh.material];
    geo.addGroup(0,order.length,0);
    const runs=blocks.map(()=>({start:0,count:0,materialIndex:0}));
    return frustum=>{
      let next=0,last;
      for(const b of blocks){
        if(frustum&&!frustum.intersectsBox(b.box))continue;
        if(last&&last.start+last.count===b.start)last.count+=b.count;
        else{
          last=runs[next];last.start=b.start;last.count=b.count;
          geo.groups[next++]=last;
        }
      }
      geo.groups.length=next;
    };
  }

  // Compact only when a source enters or leaves a batch. The wrapping
  // meshes still own visibility, so their existing wall/trim rules win.
  function pool(T,scene,kind,source,geo,capacity,shadow){
    const out=new T.InstancedMesh(geo,source.material,capacity);
    out.name=kind+" · "+(shadow?"sun":"street");
    out.castShadow=shadow;out.receiveShadow=source.receiveShadow;
    out.matrixAutoUpdate=false;out.instanceMatrix.setUsage(T.DynamicDrawUsage);
    out.boundingSphere=new T.Sphere();
    out.visible=false;
    scene.add(out);
    const members=[];
    let n=0,dirty=false;
    return {
      add(item){
        if(members[n]!==item){
          members[n]=item;
          out.setMatrixAt(n,item.matrix);
          dirty=true;
        }
        n++;
      },
      finish(){
        out.visible=n>0;
        if(n&&(dirty||n!==out.count)){
          const sphere=out.boundingSphere.makeEmpty();
          for(let i=0;i<n;i++)sphere.union(members[i].sphere);
          if(dirty)out.instanceMatrix.needsUpdate=true;
        }
        out.count=n;n=0;dirty=false;
      }
    };
  }

  function create(T,scene,groups,low,bytes){
    const chunks=new Map(),singles=[],streams=root.LusgateStreetLevels||{},levels=new WeakMap();
    const box=new T.Box3();
    let hill,light;
    for(const g of groups){
      const kind=g.kind,sourceLevels=streams[kind];
      if(kind==="hill")hill=hillside(T,g.draw[0]);
      if(g.inner||g.line==="stoop"||g.line==="inner-stoop"||!sourceLevels&&!clustered.has(kind))continue;
      for(let j=0;j<g.draw.length;j++){
        const src=g.draw[j],geo=src.geometry;
        if(Array.isArray(src.material)||src.material.transparent)continue;
        if(!levels.has(geo))levels.set(geo,src.detail?.[1]||streetIndex(T,geo,sourceLevels?.[j],bytes));
        const short=levels.get(geo),range=reach[kind]||g.reach;
        const merge=clustered.has(kind);
        if(!merge&&(!short||src.isInstancedMesh))continue;
        if(!geo.boundingBox)geo.computeBoundingBox();
        const key=kind+"/"+geo.id+"/"+src.material.id+"/"+src.castShadow+"/"+src.receiveShadow;
        if(merge&&!chunks.has(key))chunks.set(key,{kind,src,geo,short,items:[]});
        const count=src.isInstancedMesh?src.count:1;
        for(let i=0;i<count;i++){
          const matrix=src.matrix.clone();
          if(src.isInstancedMesh)src.getMatrixAt(i,matrix);
          const sphere=box.copy(geo.boundingBox).applyMatrix4(matrix).getBoundingSphere(new T.Sphere());
          sphere.radius+=kind==="lu-horse"?1:.55;
          const near=Math.max(9,range*(low?.78:1))+sphere.radius*.35;
          const item={src,matrix,sphere,near2:near*near,far2:(near+2)*(near+2),far:false};
          if(merge)chunks.get(key).items.push(item);
          else singles.push({item,geo,short});
        }
        if(merge)scene.remove(src);
      }
    }
    const batches=[];
    for(const {kind,src,geo,short,items} of chunks.values()){
      const draws=[];
      for(const geometry of short?[geo,short]:[geo]){
        draws.push(pool(T,scene,kind,src,geometry,items.length,false));
        if(src.castShadow)draws.push(pool(T,scene,kind,src,geometry,items.length,true));
      }
      batches.push({items,draws,short,cast:src.castShadow});
    }
    const eye=new T.Vector3(),visible=new T.Frustum(),shadow=new T.Frustum();
    const transform=new T.Matrix4(),sunView=new T.Matrix4(),offset=new T.Matrix4().makeTranslation(...scene.position.toArray());
    function distant(it,p){
      const c=it.sphere.center,x=c.x-p.x,y=c.y-p.y,z=c.z-p.z;
      const d=Math.min(x*x+y*y+z*z,c.distanceToSquared(eye));
      // Keep full detail at both ends of the orbit arm. The two metre
      // hysteresis prevents alternating levels on a stationary camera.
      return it.far=d>(it.far?it.near2:it.far2);
    }
    return (camera,p,atlas)=>{
      if(!camera)return;
      // The district's colour/intensity proxy is not the world shadow caster.
      light??=scene.parent?.parent?.children.find(o=>o.isDirectionalLight&&o.castShadow);
      eye.setFromMatrixPosition(camera.matrixWorld).sub(scene.position);
      visible.setFromProjectionMatrix(transform.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(offset));
      hill?.(atlas?null:visible);
      const sun=light?.shadow.camera;
      // World-view moved the sun just before this update. Its shadow camera
      // still describes the previous frame, so use today's light transform.
      if(sun){
        sunView.lookAt(light.position,light.target.position,sun.up).setPosition(light.position).invert();
        shadow.setFromProjectionMatrix(transform.multiplyMatrices(sun.projectionMatrix,sunView).multiply(offset));
      }
      for(const {item,geo,short} of singles){
        item.src.geometry=distant(item,p)?short:geo;
      }
      for(const {items,draws,short,cast} of batches){
        for(const it of items){
          if(!it.src.visible)continue;
          const lit=cast&&(!sun||shadow.intersectsSphere(it.sphere));
          if(!lit&&!visible.intersectsSphere(it.sphere))continue;
          const level=short&&distant(it,p)?(cast?2:1):0;
          draws[level+(lit?1:0)].add(it);
        }
        for(const d of draws)d.finish();
      }
    };
  }
  root.LusgateStreetLOD={create};
})(globalThis);
