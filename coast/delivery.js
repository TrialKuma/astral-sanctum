"use strict";

// The deployed entry supplies immutable URLs. Plain static hosting and
// file:// keep the original packets and do not need a server or a build.
globalThis.CoastDelivery=(()=>{
  const catalog=/^https?:$/.test(location.protocol)&&window.CoastCatalog;
  let show,slow=false;
  const painted=new Promise(resolve=>show=resolve);
  const transfers=new Map();
  let notify=null;
  // A service worker is optional; a plain file launch never registers one.
  if(catalog&&globalThis.navigator?.serviceWorker){
    painted.then(()=>navigator.serviceWorker.register("./entry-worker.js")).catch(()=>{});
  }
  function firstFrame(){
    if(!show)return;
    const link=globalThis.navigator?.connection;
    slow=!!link?.saveData||["slow-2g","2g","3g"].includes(link?.effectiveType)||
      link?.downlink>0&&link.downlink<4||link?.rtt>350||globalThis.performance?.now?.()>5000;
    transfers.clear();notify=null;
    requestAnimationFrame(show);show=null;
  }

  // Keep only the compressed model transfers, never the expanded GLBs.
  // A cache miss (including private mode, storage pressure or disabled
  // storage) falls back to the same immutable network URL.
  const limit=64*1024*1024;
  const byURL=new Map(Object.values(catalog?.models||{}).map(m=>[new URL(m.url,location.href).href,m.bytes]));
  let store,writes=Promise.resolve();
  async function disk(){
    if(!globalThis.caches)return;
    return store??=caches.open("grande-packs-v1").catch(()=>null);
  }
  function retain(cache,url,data){
    if(!cache||data.size>limit)return;
    writes=writes.then(async()=>{
      const list=await cache.keys();
      let used=data.size;
      // Cache.keys() is oldest first. Protect the most recent chapter
      // and discard old file revisions without touching other stores.
      for(const req of list.reverse()){
        if(req.url===url)continue;
        const size=byURL.get(req.url);
        if(!size||used+size>limit)await cache.delete(req);
        else used+=size;
      }
      await cache.put(url,new Response(data));
    }).catch(()=>{});
  }
  function unpackColumns(buffer){
    const length=new DataView(buffer).getUint32(12,true);
    const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,length)));
    const cols=doc.asset.extras?.transferColumns;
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
    const stream=blob.stream().pipeThrough(new DecompressionStream("gzip"));
    const buffer=await new Response(stream).arrayBuffer();
    if(buffer.byteLength!==entry.size||new DataView(buffer).getUint32(0,true)!==0x46546c67||
       new DataView(buffer).getUint32(8,true)!==entry.size)throw Error("Invalid GLB transfer");
    unpackColumns(buffer);
    return new Uint8Array(buffer);
  }
  async function download(entry,progress,background=false){
    const buf=new Uint8Array(entry.bytes);
    let cursor=0,lastPercent=-1;
    function report(retry){
      if(!show||!notify||background)return;
      transfers.set(entry,cursor);
      let loaded=0,total=0;
      for(const [asset,bytes] of transfers){loaded+=bytes;total+=asset.bytes;}
      notify(loaded,total,retry);
    }
    for(let attempt=0;attempt<3;attempt++){
      report(attempt>0);
      const controller=new AbortController();
      let timer;
      function watchdog(){
        clearTimeout(timer);timer=setTimeout(()=>controller.abort(),18000);
      }
      try{
        watchdog();
        const res=await fetch(entry.url,{signal:controller.signal,priority:background?"low":"auto",
          cache:attempt?"no-store":"force-cache",headers:cursor?{Range:"bytes="+cursor+"-"}:{}});
        if(res.status===404||res.status===410){transfers.delete(entry);break;}
        if(res.status===416&&cursor){cursor=0;throw Error("Range rejected");}
        if(!res.ok)throw Error("HTTP "+res.status);
        if(res.status===206){
          const range=res.headers.get("Content-Range");
          if(range!=="bytes "+cursor+"-"+(entry.bytes-1)+"/"+entry.bytes){
            cursor=0;throw Error("Bad resume offset");
          }
        }else cursor=0;
        const reader=res.body.getReader();
        while(true){
          const {value,done}=await reader.read();
          if(done)break;
          watchdog();buf.set(value,cursor);cursor+=value.length;
          const percent=Math.min(99,Math.floor(cursor*100/buf.length));
          if(percent!==lastPercent){progress?.(entry.key,percent);lastPercent=percent;report(false);}
        }
        if(cursor===buf.length){report(false);return new Blob([buf]);}
        throw Error("Interrupted transfer");
      }catch(error){
        // Never turn a sustained outage into repeated retries of ever larger
        // fallback files. A missing/corrupt release still has the legacy path.
        if(attempt===2){
          transfers.delete(entry);
          if(error instanceof RangeError)throw error;
          throw Object.assign(new Error("Network transfer stalled",{cause:error}),{transferFailed:true});
        }
        if(cursor>=buf.length)cursor=0;
      }finally{clearTimeout(timer);controller.abort();}
      await new Promise(resolve=>setTimeout(resolve,300*(attempt+1)));
    }
    throw Error("Incomplete model transfer");
  }
  async function model(src,key,progress,opening=false,background=false){
    if(!catalog||typeof DecompressionStream!=="function"||!Blob.prototype.stream)return;
    const id=new URL(src,location.href).pathname.split("/coast/assets/").pop().replace(/\.glb\.js$/,"");
    const entry=catalog.models[id];
    if(!entry||entry.key!==key)return;
    const url=new URL(entry.url,location.href).href;
    const cache=await disk().catch(()=>null);
    const hit=await cache?.match(url).catch(()=>null);
    if(hit){
      try{
        const data=await inflate(await hit.blob(),entry);
        progress?.(key,100);return data;
      }catch{await cache.delete(url).catch(()=>{});}
    }
    // A tap on an uncached companion or a return from an inland map
    // should not block on a multi-megabyte rig on the same slow link.
    // Background refinement always requests the original, never this LOD.
    if(opening&&entry.first&&(show||slow||entry.standby)){
      try{
        const data=await inflate(await download(entry.first,progress),entry.first);
        progress?.(key,100);return data;
      }catch(error){
        if(error.transferFailed)throw error;
        // A cached or partially deployed site can still use the base asset.
      }
    }
    const blob=await download(entry,progress,background);
    const bytes=await inflate(blob,entry);
    retain(cache,url,blob);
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
    if(!street?.parts[id]||typeof DecompressionStream!=="function"||!Blob.prototype.stream)return;
    const [group,start,size,nv,nt,source,map]=street.parts[id],entry=street.bundles[group];
    if(!streets.has(entry)){
      const load=download(entry).then(async blob=>{
        const buffer=await new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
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
  const idle=()=>new Promise(done=>{
    if(window.requestIdleCallback)requestIdleCallback(done,{timeout:180});
    else setTimeout(done,16);
  });
  async function replaceMap(url,textures){
    const guard=new AbortController(),timer=setTimeout(()=>guard.abort(),60000);
    let blob;
    try{
      const response=await fetch(url,{priority:"low",cache:"force-cache",signal:guard.signal});
      if(!response.ok)throw Error("HTTP "+response.status);
      blob=await response.blob();
    }finally{clearTimeout(timer);}
    let image;
    // GLTF textures already use top-left UVs. Guild scans come through
    // TextureLoader with flipY set, which WebGL ignores on ImageBitmap.
    // Keep an HTMLImageElement on that path so both mip levels line up.
    if(typeof createImageBitmap==="function"&&![...textures].some(t=>t.flipY)){
      try{image=await createImageBitmap(blob,{colorSpaceConversion:"none",premultiplyAlpha:"none"});}catch{}
    }
    if(!image){
      const src=URL.createObjectURL(blob);
      try{image=new Image();image.src=src;await image.decode();}
      finally{URL.revokeObjectURL(src);}
    }
    await idle();
    await new Promise(requestAnimationFrame);
    for(const tex of textures){
      tex.dispose();
      tex.image=image;
      tex.needsUpdate=true;
    }
    revision++;
  }
  // A party member can be prepared without ever being displayed. Promote
  // a map only when the renderer has actually used its smaller texture.
  function whenUsed(url,textures){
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
  async function restoreMesh(id,targets,parts){
    const entry=catalog.models[id];
    const data=await model("./coast/assets/"+id+".glb.js",entry.key,null,false,true);
    await idle();
    const exact=await new CoastGLTFLoader().parseAsync(data.buffer,"");
    const source=meshTargets(exact.scene,exact.parser,parts);
    if(source.size!==parts.size||targets.size!==parts.size)throw Error("Incomplete geometry "+id);
    await idle();
    await new Promise(requestAnimationFrame);
    for(const [key,geo] of targets){
      // Keep the BufferGeometry identity used by clones and instanced batches.
      // Release the previous GPU buffers before assigning the original arrays.
      const original=source.get(key);
      geo.dispose();
      for(const field of ["index","attributes","morphAttributes","morphTargetsRelative","groups",
        "boundingBox","boundingSphere","drawRange"])geo[field]=original[field];
      geo.dispatchEvent({type:"detail"});
    }
    revision++;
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
  function refine({scene,parser},extraTextures=[]){
    if(!catalog)return;
    const first=parser.json.asset?.extras?.firstMesh;
    if(first){
      const parts=new Set(first.changed.map(([m,p])=>m+":"+p));
      const targets=meshTargets(scene,parser,parts);
      const promote=()=>{
        detail=detail.then(()=>restoreMesh(first.id,targets,parts)).catch(error=>{
          console.warn("暂时保留首屏网格",first.id,error);
        });
      };
      if(!show&&catalog.models[first.id]?.standby)onFirstDraw(targets,promote);
      else promote();
    }
    const jobs=new Map();
    function collect(t){
      if(!t?.isTexture)return;
      const spec=parser.json.textures?.[parser.associations.get(t)?.textures];
      const i=spec?.extensions?.EXT_texture_webp?.source??spec?.source;
      const url=parser.json.images?.[i]?.extras?.originalMap;
      if(!url)return;
      if(!jobs.has(url))jobs.set(url,new Set());
      jobs.get(url).add(t);
    }
    for(const texture of extraTextures)collect(texture);
    scene.traverse(o=>{
      if(!o.isMesh)return;
      for(const mat of [].concat(o.material))for(const t of Object.values(mat))collect(t);
    });
    for(const [url,textures] of jobs)whenUsed(url,textures);
  }
  return {firstFrame,painted,model,refine,city,whenUsed,catalog,get slow(){return slow;},
    set onTransfer(fn){notify=fn;},
    get revision(){return revision;},get settled(){return Promise.all([detail,queue]);}};
})();
