"use strict";

// The deployed entry supplies immutable URLs. Plain static hosting and
// file:// keep the original packets and do not need a server or a build.
function createCoastDelivery(platform){
  const {assets}=platform,{catalog}=assets;
  let show,slow=false;
  const painted=new Promise(resolve=>show=resolve);
  // Only hold work that has not started. A map can lead straight into a
  // beacon jump and a cold district, without an intervening play frame.
  let backgroundWait=null,resumeBackground;
  function prioritizeTravel(active){
    if(!!active===!!backgroundWait)return;
    if(active)backgroundWait=new Promise(resolve=>{resumeBackground=resolve;});
    else{
      backgroundWait=null;
      resumeBackground();
      resumeBackground=null;
    }
  }
  const transfers=new Map();
  let notify=null;
  // A service worker is optional; a plain file launch never registers one.
  if(catalog&&assets.register)painted.then(()=>assets.register("./entry-worker.js")).catch(()=>{});
  function firstFrame(){
    if(!show)return;
    const link=assets.connection?.();
    slow=!!link?.saveData||["slow-2g","2g","3g"].includes(link?.effectiveType)||
      link?.downlink>0&&link.downlink<4||link?.rtt>350||platform.time()>5000;
    transfers.clear();notify=null;
    platform.frame(show);show=null;
  }

  // Keep only the compressed model transfers, never the expanded GLBs.
  // A cache miss (including private mode, storage pressure or disabled
  // storage) falls back to the same immutable network URL.
  const limit=64*1024*1024;
  const byURL=new Map(Object.values(catalog?.models||{}).map(m=>[assets.url(m.url).href,m.bytes]));
  const cache=catalog&&assets.cache?.("grande-packs-v1");
  let writes=Promise.resolve();
  function retain(url,data){
    if(!cache||data.size>limit)return;
    writes=writes.then(async()=>{
      const list=await cache.keys();
      let used=data.size;
      // Cache.keys() is oldest first. Protect the most recent chapter
      // and discard old file revisions without touching other stores.
      for(const key of list.reverse()){
        if(key===url)continue;
        const size=byURL.get(key);
        if(!size||used+size>limit)await cache.delete(key);
        else used+=size;
      }
      await cache.put(url,data);
    }).catch(()=>{});
  }
  function unpackColumns(buffer){
    const length=new DataView(buffer).getUint32(12,true);
    const doc=JSON.parse(assets.utf8(new Uint8Array(buffer,20,length)));
    const {transferColumns:cols,transferFixed:fixed}=doc.asset.extras||{};
    // A zero distance consumes a literal triple. Other rows copy a previous
    // row in this view, preserving every UV seam and the original index table.
    for(const [i,stride,n] of doc.asset.extras?.transferRepeat||[]){
      const {byteOffset,byteLength}=doc.bufferViews[i],count=byteLength/stride;
      if((stride!==8&&stride!==12)||!Number.isInteger(count)||!Number.isInteger(n)||n<=0||n>count)
        throw Error("Invalid repeated attribute");
      const base=28+length+byteOffset,src=new Uint8Array(buffer,base,2*count+6*n).slice();
      const Type=stride===12?Float32Array:Int16Array,step=stride===12?3:4,scale=stride===12?4096:1;
      const dst=new Type(buffer,base,count*step);
      // Each component's literal stream has an independent predictor.
      // Copying a previous row must not advance any of the three streams.
      let x=0,y=0,z=0,at=2*count;
      for(let j=0,k=0;j<count;j++,k+=step){
        const back=src[j]|src[j+count]<<8;
        if(back){
          if(back>j)throw Error("Invalid attribute reference");
          const old=k-back*step;
          dst[k]=dst[old];dst[k+1]=dst[old+1];dst[k+2]=dst[old+2];
        }else{
          const a=src[at]|src[at+n]<<8,b=src[at+2*n]|src[at+3*n]<<8,c=src[at+4*n]|src[at+5*n]<<8;
          x=(x+((a>>>1)^-(a&1)))<<16>>16;
          y=(y+((b>>>1)^-(b&1)))<<16>>16;
          z=(z+((c>>>1)^-(c&1)))<<16>>16;
          dst[k]=x/scale;dst[k+1]=y/scale;dst[k+2]=z/scale;
          at++;
        }
        if(step===4)dst[k+3]=0;
      }
      if(at!==2*count+n)throw Error("Invalid attribute literals");
    }
    // Restore the original GLB layout before the loader sees any data.
    // Fixed-point streams are component-major, signed deltas (ZigZag).
    for(const [i,lanes,scale] of fixed||[]){
      const {byteOffset,byteLength}=doc.bufferViews[i];
      const count=byteLength/(4*lanes);
      if(!Number.isInteger(count)||lanes<1||lanes>4||!(scale>0))throw Error("Invalid fixed-point attribute");
      const target=new Float32Array(buffer,28+length+byteOffset,byteLength/4);
      const src=new Uint8Array(target.buffer,target.byteOffset,byteLength).slice();
      for(let d=0;d<lanes;d++){
        let at=d*count*4,value=0;
        for(let j=d;j<target.length;j+=lanes,at++){
          const code=src[at]|src[at+count]<<8|src[at+count*2]<<16|src[at+count*3]<<24;
          value+=(code>>>1)^-(code&1);
          target[j]=value/scale;
        }
      }
    }
    for(const [uv,pos,xx,xz,x0,zx,zz,z0] of doc.asset.extras?.transferPlanar||[]){
      const floats=i=>{
        const v=doc.bufferViews[i];
        return new Float32Array(buffer,28+length+v.byteOffset,v.byteLength/4);
      };
      const dst=floats(uv),xyz=floats(pos);
      if(dst.length*3!==xyz.length*2)throw Error("Invalid ground chart");
      for(let i=0,j=0;i<xyz.length;i+=3){
        const x=xyz[i],z=xyz[i+2];
        dst[j++]=x*xx+z*xz+x0;
        dst[j++]=x*zx+z*zz+z0;
      }
    }
    if(!cols)return;
    const scratch=new Uint8Array(Math.max(...cols.map(([i])=>doc.bufferViews[i].byteLength)));
    for(const [i,mode] of cols){
      const {byteOffset,byteLength}=doc.bufferViews[i];
      const stride=Math.abs(mode);
      if(!Number.isInteger(stride)||!stride||stride>252||byteLength%stride)throw Error("Invalid attribute stride");
      const dst=new Uint8Array(buffer,28+length+byteOffset,byteLength);
      scratch.set(dst);
      let n=0;
      for(let k=0;k<stride;k++){
        let last=0;
        for(let j=k;j<byteLength;j+=stride){
          dst[j]=last+scratch[n++];
          if(mode<0)last=dst[j];
        }
      }
    }
  }
  async function inflate(blob,entry){
    const buffer=await assets.gunzip(blob);
    if(buffer.byteLength!==entry.size||new DataView(buffer).getUint32(0,true)!==0x46546c67||
       new DataView(buffer).getUint32(8,true)!==entry.size)throw Error("Invalid GLB transfer");
    unpackColumns(buffer);
    return new Uint8Array(buffer);
  }
  async function download(entry,progress,background=false,onBytes){
    const buf=new Uint8Array(entry.bytes);
    let cursor=0,lastPercent=-1;
    function report(retry){
      if(!show||!notify||background)return;
      transfers.set(entry,cursor);
      let loaded=0,total=0;
      for(const [asset,bytes] of transfers){loaded+=bytes;total+=asset.bytes;}
      notify(loaded,total,retry);
    }
    async function consume(res){
      if(res.status===404||res.status===410){transfers.delete(entry);return;}
      if(res.status===416&&cursor){cursor=0;throw Error("Range rejected");}
      if(!res.ok)throw Error("HTTP "+res.status);
      if(res.status===206){
        const range=res.header("Content-Range");
        if(range!=="bytes "+cursor+"-"+(entry.bytes-1)+"/"+entry.bytes){
          cursor=0;throw Error("Bad resume offset");
        }
      }else cursor=0;
      for(;;){
        const value=await res.next();
        if(!value)break;
        buf.set(value,cursor);cursor+=value.length;
        onBytes?.(cursor,buf.length);
        const percent=Math.min(99,Math.floor(cursor*100/buf.length));
        if(percent!==lastPercent){progress?.(entry.key,percent);lastPercent=percent;report(false);}
      }
      if(cursor===buf.length){report(false);return assets.blob([buf]);}
      throw Error("Interrupted transfer");
    }
    for(let attempt=0;attempt<3;attempt++){
      while(background&&backgroundWait)await backgroundWait;
      report(attempt>0);
      try{
        const blob=await assets.request(entry.url,{priority:background?"low":"auto",
          ...(onBytes?{timeout:45000}:{}),
          cache:attempt?"no-store":"force-cache",headers:cursor?{Range:"bytes="+cursor+"-"}:{}},consume);
        if(!blob)break;
        return blob;
      }catch(error){
        // Never turn a sustained outage into repeated retries of ever larger
        // fallback files. A missing/corrupt release still has the legacy path.
        if(attempt===2){
          transfers.delete(entry);
          if(error instanceof RangeError)throw error;
          throw Object.assign(new Error("Network transfer stalled",{cause:error}),{transferFailed:true});
        }
        if(cursor>=buf.length)cursor=0;
      }
      await platform.wait(300*(attempt+1));
    }
    throw Error("Incomplete model transfer");
  }
  // A street parcel contains independently compressed GLBs. Start the
  // first parcels while the plan is being decoded, then let the normal
  // scene jobs consume their ranges. Do not hold on to inflated buffers.
  const parcels=new Map();
  let streetProgress,streetQueue;
  // Browsers can be waiting for the plan script, or decoding several
  // neighbours in the same parcel. Keep three transfers moving independently
  // of those jobs. A direct request counts towards the same prefetch limit.
  function fillStreet(){
    if(!streetQueue?.size)return;
    let slots=3,ahead=6;
    for(const p of parcels.values())if(!p.room){
      if(!p.done)slots--;
      if(!p.claimed)ahead--;
    }
    // Bound retained data if the script or the main thread stalls.
    while(slots-->0&&ahead-->0&&streetQueue.size){
      const entry=streetQueue.values().next().value;
      districtParcel(entry).blob.catch(()=>{ /* retried on demand */ });
    }
  }
  function districtParcel(entry){
    const {url,total}=entry;
    streetQueue?.delete(url);
    if(parcels.has(url))return parcels.get(url);
    const pending=new Set(Object.values(catalog.lusgate).filter(v=>v.url===url));
    const parcel={pending,listeners:new Set(),loaded:0,room:entry.room};
    parcels.set(url,parcel);
    parcel.blob=download({url,bytes:total},null,false,n=>{
      parcel.loaded=Math.max(parcel.loaded,n);
      if(!parcel.room)streetProgress?.(url,parcel.loaded);
      for(const notify of parcel.listeners)notify(n);
    }).then(blob=>{
      parcel.done=true;
      if(!parcel.room)fillStreet();
      return blob;
    }).catch(error=>{
      if(parcels.get(url)===parcel)parcels.delete(url);
      throw error;
    });
    return parcel;
  }
  function warmLusgate(progress,preload=true){
    if(!catalog?.lusgate||!assets.gunzip||!assets.streaming)return;
    // A retry can rejoin a parcel while the plans are still on the wire.
    // Keep its download independent of the observer's lifetime.
    if(progress){
      streetProgress=progress;
      for(const [url,p] of parcels)if(!p.room&&p.loaded)progress(url,p.loaded);
    }
    const queue=streetQueue=preload?new Map():null;
    if(queue){
      for(const entry of Object.values(catalog.lusgate)){
        if(!entry.room&&!parcels.has(entry.url))queue.set(entry.url,entry);
      }
      fillStreet();
    }
    return ()=>{
      if(streetProgress===progress)streetProgress=null;
      if(streetQueue===queue)streetQueue=null;
    };
  }
  async function lusgate(key,progress){
    const entry=catalog?.lusgate?.[key];
    if(!entry||!assets.gunzip||!assets.streaming)return;
    const {start,bytes,url}=entry,parcel=districtParcel(entry);
    if(!parcel.room&&!parcel.claimed){parcel.claimed=true;fillStreet();}
    const mark=n=>progress?.(Math.min(bytes,Math.max(0,n-start)),bytes);
    parcel.listeners.add(mark);
    try{
      mark(parcel.loaded);
      const blob=await parcel.blob;
      return await inflate(blob.slice(start,start+bytes),entry);
    }finally{
      parcel.listeners.delete(mark);
      parcel.pending.delete(entry);
      if(!parcel.pending.size&&parcels.get(url)===parcel)parcels.delete(url);
    }
  }
  async function model(src,key,progress,opening=false,background=false){
    if(!catalog||!assets.gunzip)return;
    const id=assets.url(src).pathname.split("/coast/assets/").pop().replace(/\.glb\.js$/,"");
    const entry=catalog.models[id];
    if(!entry||entry.key!==key)return;
    const url=assets.url(entry.url).href;
    // A cached close-up should never force a full rig or every landmark
    // into a normal run. Use the same policy when returning to the coast.
    const adaptive=opening&&entry.first&&(entry.player||entry.scenery);
    const hit=adaptive?null:await cache?.match(url).catch(()=>null);
    if(hit){
      try{
        const data=await inflate(await hit.blob(),entry);
        progress?.(key,100);return data;
      }catch{await cache.delete(url).catch(()=>{});}
    }
    // A tap on an uncached companion or a return from an inland map
    // should not block on a multi-megabyte rig on the same slow link.
    // Background refinement always requests the original, never this LOD.
    if(opening&&entry.first&&(show||slow||entry.standby||adaptive)){
      try{
        const data=await inflate(await download(entry.first,progress,background),entry.first);
        progress?.(key,100);return data;
      }catch(error){
        if(error.transferFailed)throw error;
        // A cached or partially deployed site can still use the base asset.
      }
    }
    const blob=await download(entry,progress,background);
    const bytes=await inflate(blob,entry);
    retain(url,blob);
    progress?.(key,100);return bytes;
  }

  // Resolve materials before their template roots are reparented. Reuse the
  // same texture objects (including normal/emissive maps and material clones)
  // so the shaders and already-instanced props receive the original mip too.
  let queue=painted,revision=0;
  let detail=painted;
  const streets=new Map();
  async function city(tier,id){
    const street=catalog?.city?.[tier];
    if(!street?.parts[id]||!assets.gunzip)return;
    const [group,start,size,nv,nt,source,map]=street.parts[id],entry=street.bundles[group];
    if(!streets.has(entry)){
      const load=download(entry).then(async blob=>{
        const buffer=await assets.gunzip(blob);
        if(buffer.byteLength!==entry.size)throw Error("Invalid street package");
        return buffer;
      });
      streets.set(entry,load.finally(()=>streets.delete(entry)));
    }
    const data=await streets.get(entry);
    // Independent buffers keep the offsets of the Uint16 views aligned and
    // let the other scans go as soon as they have been decoded.
    return {nv,nt,source,map,b:new Uint8Array(data.slice(start,start+size))};
  }
  const idle=()=>new Promise(done=>platform.idle(done));
  const frame=()=>new Promise(done=>platform.frame(done));
  async function replaceMap(url,textures,wanted){
    while(backgroundWait)await backgroundWait;
    if(wanted&&!wanted())return;
    const blob=await assets.request(url,{priority:"low",cache:"force-cache",timeout:60000},response=>{
      if(!response.ok)throw Error("HTTP "+response.status);
      return response.blob();
    });
    const image=await assets.decodeImage(blob,[...textures].some(t=>t.flipY));
    await idle();
    await frame();
    if(wanted&&!wanted()){image.close?.();return;}
    uploadMap(textures,image);
    return image;
  }
  function uploadMap(textures,image){
    for(const tex of textures){
      tex.dispose();
      tex.image=image;
      tex.needsUpdate=true;
    }
    revision++;
  }
  // The district shares scans between its facades, interiors and LODs.
  // Reuse pixels, preserving each texture's sampler, UV channel and colour
  // space. Prioritise the house walls facing the arrival point over props.
  const districtMap=url=>/(?:^|\/)lu-map\./.test(url);
  const districtPaint=new Map(),mapWorkers=new Set(),pendingMaps=[];
  const nativeMaps=new WeakSet();
  function promoteMap(job){
    if(job.pending||job.image)return;
    job.pending=true;
    pendingMaps.push(job);
    const link=assets.connection?.();
    const limited=link?.saveData||["slow-2g","2g","3g"].includes(link?.effectiveType);
    if(mapWorkers.size>=(limited?1:2))return;
    const worker=painted.then(async()=>{
      try{
        while(pendingMaps.length){
          while(backgroundWait)await backgroundWait;
          // Another worker may have claimed the last item on release.
          if(!pendingMaps.length)break;
          pendingMaps.sort((a,b)=>a.rank-b.rank);
          const next=pendingMaps.shift();
          try{
            next.image=await replaceMap(next.url,next.textures);
            next.textures.clear();
          }catch{ /* keep the embedded mip on a lost connection */ }
          finally{next.pending=false;}
        }
      }finally{mapWorkers.delete(worker);}
    });
    mapWorkers.add(worker);
  }
  function watchDistrictMap(url,textures,rank){
    for(const t of textures){
      const key=t.flipY?"flip:"+url:url;
      let job=districtPaint.get(key);
      if(!job){job={url,rank,textures:new Set()};districtPaint.set(key,job);}
      job.rank=Math.min(job.rank,rank);
      if(job.image){
        if(t.image!==job.image)uploadMap([t],job.image);
        continue;
      }
      if(job.textures.has(t))continue;
      job.textures.add(t);
      const original=t.onUpdate;
      t.onUpdate=function(...args){
        t.onUpdate=original;
        original?.apply(this,args);
        promoteMap(job);
      };
    }
  }
  // A party member can be prepared without ever being displayed. Promote
  // a map only when the renderer has actually used its smaller texture.
  function whenUsed(url,textures,rank=3){
    if(districtMap(url))return watchDistrictMap(url,textures,rank);
    let requested=false;
    for(const t of textures){
      const original=t.onUpdate;
      t.onUpdate=function(...args){
        t.onUpdate=original;
        original?.apply(this,args);
        if(requested)return;
        requested=true;
        queue=queue.then(()=>replaceMap(url,textures)).catch(()=>{ /* keep the embedded mip */ });
      };
    }
  }
  function meshTargets(scene,parser,parts){
    const targets=new Map();
    scene.traverse(o=>{
      if(!o.isMesh)return;
      const ref=parser.associations.get(o);
      const key=ref?.meshes+":"+(ref?.primitives??0);
      if(parts.has(key))targets.set(key,o.geometry);
    });
    return targets;
  }
  const geometryFields=["index","attributes","morphAttributes","morphTargetsRelative","groups",
    "boundingBox","boundingSphere","drawRange"];
  function swapMesh(geo,source,field){
    // Mesh identity, skinning, the pose mixer and material overrides survive
    // a swap. Release the outgoing buffers and vertex array objects first.
    geo.dispose();
    for(const key of geometryFields)geo[key]=source[key];
    geo.dispatchEvent({type:"detail",field});
  }
  async function readDetail(id,targets,parts,pack){
    while(backgroundWait)await backgroundWait;
    if(pack&&!pack.near)return;
    const district=id.startsWith("lusgate/")&&catalog.lusgate?.[id.slice(8)]?.detail;
    const data=district?await inflate(await download(district,null,true),district):
      await model("./coast/assets/"+id+".glb.js",catalog.models[id].key,null,false,true);
    await idle();
    if(pack&&!pack.near)return;
    const exact=await new CoastGLTFLoader().parseAsync(data.buffer,"");
    const source=meshTargets(exact.scene,exact.parser,parts);
    if(source.size!==parts.size||targets.size!==parts.size||[...targets.keys()].some(k=>!source.has(k)))
      throw Error("Incomplete geometry "+id);
    await idle();
    await frame();
    if(pack&&!pack.near)return;
    return source;
  }
  async function restoreMesh(id,targets,parts,pack){
    const source=await readDetail(id,targets,parts,pack);
    if(!source||pack&&!pack.near)return;
    if(pack)pack.travel=new Map();
    for(const [key,geo] of targets){
      if(pack)pack.travel.set(geo,Object.fromEntries(geometryFields.map(k=>[k,geo[k]])));
      swapMesh(geo,source.get(key),false);
    }
    revision++;
  }

  // Resolve the actual assembled rig once. The body, glove, weapon and book
  // can come from different GLBs and some are cloned during binding.
  const partOwner=new WeakMap(),rigs=new WeakMap();
  let selected,close=false,portrait=painted,paintDetail=painted;
  function rigParts(actor){
    if(!rigs.has(actor)){
      const packs=new Set();
      actor.traverse(node=>{
        const owner=partOwner.get(node.geometry);
        if(owner)packs.add(owner);
      });
      rigs.set(actor,packs);
    }
    return rigs.get(actor);
  }
  function updatePaint(pack,layer){
    if(!layer.used)return;
    if(!pack.near&&layer.large){
      uploadMap(layer.textures,layer.travel);
      layer.large=false;
    }
    const near=pack.near;
    if(near?layer.large||layer.gettingLarge:layer.ready||layer.gettingTravel)return;
    const loading=near?"gettingLarge":"gettingTravel";
    layer[loading]=true;
    const job=async()=>{
      try{
        if(pack.near!==near)return;
        const image=await replaceMap(near?layer.url:layer.mid,layer.textures,()=>pack.near===near);
        if(!image)return;
        if(near)layer.large=true;
        else{layer.travel=image;layer.ready=true;}
      }catch{/* Keep the last working mip on a lost connection. */}
      finally{layer[loading]=false;}
    };
    if(near)paintDetail=paintDetail.then(job);
    else queue=queue.then(job);
  }
  function watchPaint(pack,url,mid,textures){
    const layer={url,mid,textures,travel:textures.values().next().value.image};
    pack.paint.push(layer);
    for(const tex of textures){
      const original=tex.onUpdate;
      tex.onUpdate=function(...args){
        tex.onUpdate=original;
        original?.apply(this,args);
        if(!layer.used){layer.used=true;updatePaint(pack,layer);}
      };
    }
  }
  function chooseDetail(pack,near){
    if(pack.near===near)return;
    pack.near=near;
    for(const layer of pack.paint)updatePaint(pack,layer);
    if(!near){
      if(pack.travel){
        for(const [geo,source] of pack.travel)swapMesh(geo,source,true);
        pack.travel=null;
        revision++;
      }
    }else if(pack.targets&&!pack.loading){
      pack.loading=true;
      portrait=portrait.then(async()=>{
        try{if(pack.near)await restoreMesh(pack.id,pack.targets,pack.parts,pack);}
        catch(error){console.warn("暂时保留跑图模型",pack.id,error);}
        finally{pack.loading=false;}
      });
    }
  }
  // A two-threshold band keeps head bob and camera shake from changing LOD.
  // The deliberate inspect gesture can request the original before zoom ends.
  function focus(actor,pixels,inspect=false){
    if(!catalog)return;
    const near=inspect||pixels>=(close?108:148);
    if(actor===selected&&near===close)return;
    if(selected&&selected!==actor)for(const pack of rigParts(selected))chooseDetail(pack,false);
    selected=actor;close=near;
    if(actor)for(const pack of rigParts(actor))chooseDetail(pack,near);
  }
  // Clones in different streets share their source geometry. Choose per
  // landmark, without replacing a distant clone's mesh or its animation.
  const sceneryParts=new WeakMap(),landmarks=new WeakMap();
  // Keep the shared template registered as-is. Each fitted instance gets
  // one distance mesh and, on first approach, its own matching close-up.
  function fitLandmark(source,fit){
    const field=fit(source),part=sceneryParts.get(source);
    if(part&&field!==source)sceneryParts.set(field,{...part,field,fit});
    return field;
  }
  function landmark(root,pixels){
    if(!catalog)return;
    let refs=landmarks.get(root);
    if(!refs){
      refs=[];
      root.traverse(o=>{
        const item=sceneryParts.get(o.geometry);
        if(item)refs.push({o,item});
      });
      landmarks.set(root,refs);
    }
    const close=pixels>=(refs.close?230:320);
    if(refs.close===close&&(!close||refs.ready))return;
    refs.close=close;refs.ready=true;
    for(const {o,item} of refs){
      const {group,key,field}=item;
      const full=close&&group.full?.get(key);
      o.geometry=!full?field:item.fit?(item.fitted??=item.fit(full)):full;
      if(!close||group.full)continue;
      refs.ready=false;
      if(group.queued)continue;
      group.queued=true;
      detail=detail.then(async()=>{
        group.full=await readDetail(group.id,group.targets,group.parts);
        revision++;
      }).catch(error=>{
        console.warn("暂时保留远景网格",group.id,error);
        // A failed background transfer must not be retried every frame.
      });
    }
  }
  // Preparing a party button should not pull several megabytes of detail
  // for a hero who might never be selected. GPU upload follows the shared
  // geometry even when the character rig was cloned after parsing.
  function onFirstDraw(targets,load){
    const pending=new Map();
    for(const geo of targets.values()){
      const position=geo.attributes.position;
      const attr=position?.isInterleavedBufferAttribute?position.data:position;
      if(typeof attr?.onUploadCallback==="function")pending.set(attr,attr.onUploadCallback);
    }
    if(!pending.size)return load();
    for(const [attr,original] of pending){
      attr.onUploadCallback=function(...args){
        for(const [item,prior] of pending)item.onUploadCallback=prior;
        pending.clear();
        original.apply(this,args);
        load();
      };
    }
  }
  function refine({scene,parser},extraTextures=[],roomTier=null){
    if(!catalog)return;
    const {firstMesh:first,playerPack:id}=parser.json.asset?.extras||{};
    const pack=id?{id,paint:[],near:false}:null;
    if(pack)scene.traverse(node=>{if(node.isMesh)partOwner.set(node.geometry,pack);});
    if(first){
      const parts=new Set(first.changed.map(([m,p])=>m+":"+p));
      const targets=meshTargets(scene,parser,parts);
      const promote=()=>{
        detail=detail.then(()=>restoreMesh(first.id,targets,parts)).catch(error=>{
          console.warn("暂时保留首屏网格",first.id,error);
        });
      };
      if(pack){pack.parts=parts;pack.targets=targets;}
      else if(first.id.startsWith("lusgate/"))onFirstDraw(targets,promote);
      else if(catalog.models[first.id]?.scenery){
        const group={id:first.id,parts,targets};
        for(const [key,field] of targets)sceneryParts.set(field,{key,field,group});
      }
      else if(!show&&catalog.models[first.id]?.standby)onFirstDraw(targets,promote);
      else promote();
    }
    const jobs=new Map(),mips=new Map(),ranks=new Map();
    const slots={map:"baseColorTexture",roughnessMap:"metallicRoughnessTexture",
      metalnessMap:"metallicRoughnessTexture",aoMap:"occlusionTexture",normalMap:"normalTexture",emissiveMap:"emissiveTexture"};
    function collect(t,mat,slot){
      if(!t?.isTexture)return;
      const json=parser.json,ref=parser.associations.get(t)?.textures;
      let spec=json.textures?.[ref];
      // GLTFLoader clones a map on a non-zero texCoord. That clone and a
      // texture shared from another parser can lack a texture association.
      if(!spec&&mat&&slots[slot]&&!nativeMaps.has(t)){
        const material=json.materials?.[parser.associations.get(mat)?.materials];
        const role=slots[slot],binding=material?.pbrMetallicRoughness?.[role]??material?.[role];
        spec=json.textures?.[binding?.index];
      }
      const i=spec?.extensions?.EXT_texture_webp?.source??spec?.source;
      const {originalMap:url,fieldMap}=json.images?.[i]?.extras||{};
      if(!url){
        // The close-up may already include the full map. Do not let an
        // alias with a smaller preview request a redundant replacement.
        if(ref!=null&&i!=null)nativeMaps.add(t);
        return;
      }
      if(districtMap(url)){
        const rank=slot==="map"?(/^Lusgate (town|terrace)\b/i.test(mat.name)?0:1):slot==="aoMap"?1:2;
        ranks.set(url,Math.min(rank,ranks.get(url)??rank));
      }else if(ref==null)return;
      if(fieldMap)mips.set(url,fieldMap);
      if(!jobs.has(url))jobs.set(url,new Set());
      jobs.get(url).add(t);
    }
    for(const texture of extraTextures)collect(texture);
    scene.traverse(o=>{
      if(!o.isMesh)return;
      for(const mat of [].concat(o.material))for(const slot in mat)collect(mat[slot],mat,slot);
    });
    // A room is shared by an entire neighbourhood. Warm its original
    // atlas on approach, then release GPU memory after leaving the area.
    // Reuse the same upload queue and late-callback guard as the actors.
    const room=roomTier?{near:false,paint:[]}:null;
    for(const [url,textures] of jobs){
      if(room){
        const source=roomTier==="light"&&mips.get(url)||url;
        room.paint.push({url:source,textures,travel:textures.values().next().value.image,ready:true,used:true});
      }
      else if(pack&&mips.has(url))watchPaint(pack,url,mips.get(url),textures);
      else whenUsed(url,textures,ranks.get(url));
    }
    if(room)return near=>chooseDetail(room,near);
  }
  return {firstFrame,painted,model,refine,city,whenUsed,focus,landmark,fitLandmark,catalog,warmLusgate,lusgate,get slow(){return slow;},
    prioritizeTravel,get backgroundWait(){return backgroundWait;},
    set onTransfer(fn){notify=fn;},
    get revision(){return revision;},get settled(){return Promise.all([detail,queue,portrait,paintDetail,...mapWorkers]);}};
}
globalThis.CoastDelivery=createCoastDelivery(CoastPlatform.browser);
