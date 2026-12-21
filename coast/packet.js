"use strict";

// The same embedded GLB is a classic script on file:// and a data download
// on HTTP. Read the network copy as data, never execute a partial response.
const CoastPacket=(()=>{
  if(!/^https?:$/.test(globalThis.location?.protocol)||!globalThis.fetch||
     !globalThis.ReadableStream||!globalThis.AbortController)return null;
  const shared=new Map();
  const cacheName="grande-models-v1";
  const tagOf=res=>(res.headers.get("etag")||"").replace(/^W\//,"");
  // Browsers need not cache a reassembled 206, and some evict a single
  // large GLB immediately. Only reuse a local copy after server validation.
  async function cached(url,key){
    let timer;
    try{
      const hit=await caches.match(url,{cacheName});
      if(!hit||!tagOf(hit))return;
      const guard=new AbortController();
      timer=setTimeout(()=>guard.abort(),7000);
      const check=await fetch(url,{method:"HEAD",cache:"no-store",
        headers:{"If-None-Match":tagOf(hit)},signal:guard.signal});
      if(check.status===304||check.ok&&tagOf(check)===tagOf(hit))
        return unpack(await hit.text(),key);
      if(check.ok)await (await caches.open(cacheName)).delete(url);
    }catch{}finally{clearTimeout(timer);}
  }
  async function remember(url,data,tag){
    try{
      const store=await caches.open(cacheName);
      await store.put(url,new Response(data,{headers:{ETag:tag}}));
    }catch{} // Storage denied or full. The decoded packet is still usable.
  }
  function bounds(text,key){
    const head=/(?:^|\n)(?:window\.|const )(\w+)\s*=\s*"/.exec(text.slice(0,384));
    if(head?.[1]!==key)throw Error("模型包标识不符");
    const at=head.index+head[0].length;
    if(text.slice(at,at+8)!=="Z2xURgIA")throw Error("模型头无效");
    const info=atob(text.slice(at,at+16));
    const size=new DataView(Uint8Array.from(info,c=>c.charCodeAt(0)).buffer).getUint32(8,true);
    return [at,at+4*Math.ceil(size/3)];
  }
  function unpack(text,key){
    const [at,end]=bounds(text,key);
    if(!/^";\s*$/.test(text.slice(end)))throw Error("模型包不完整");
    packet.progress?.(key,100);
    return text.slice(at,end);
  }
  async function read(url,key){
    if(globalThis.CoastDelivery?.catalog){
      try{
        const model=await CoastDelivery.model(url,key,packet.progress,true);
        if(model)return model;
      }catch(error){
        if(error.transferFailed)throw error;
        // Retain compatibility with a partly refreshed CDN edge.
        console.warn("压缩资源暂不可用，使用原始模型",key,error);
      }
    }
    const local=await cached(url,key);
    if(local)return local;
    // Fetch decodes Brotli before exposing chunks. Their byte count is the
    // offset in the original (uncompressed) script served by a range request.
    let offset=0,etag="",parts=[],total=0,percent=-1;
    const reset=()=>{offset=0;etag="";parts=[];total=0;};
    for(let attempt=0;attempt<4;attempt++){
      const controller=new AbortController();
      let timer;
      function watchdog(){
        clearTimeout(timer);
        timer=setTimeout(()=>controller.abort(),18000);
      }
      try{
        watchdog();
        const res=await fetch(url,{signal:controller.signal,
          headers:offset?{Range:"bytes="+offset+"-"}:{},
          cache:attempt?"no-store":"default"});
        if(!res.ok)throw Error("HTTP "+res.status);
        const tag=(res.headers.get("etag")||"").replace(/^W\//,"");
        if(res.status===206){
          const m=/^bytes (\d+)-\d+\/\d+$/.exec(res.headers.get("content-range")||"");
          if(!m||+m[1]!==offset||!tag||tag!==etag){
            reset();throw Error("模型包版本变化");
          }
        }else reset(); // Server ignored Range or sent a fresh version.
        etag=tag;
        if(!res.body?.getReader)return unpack(await res.text(),key);
        const stream=res.body.getReader();
        for(;;){
          const {done,value}=await stream.read();
          if(done)break;
          parts.push(value);offset+=value.byteLength;
          watchdog();
          // Content-Length may refer to compressed bytes. Read the actual
          // length from the GLB header even when a response is chunked.
          if(packet.progress&&offset>=384){
            if(!total)total=bounds(await new Blob(parts).slice(0,384).text(),key)[1];
            const next=Math.min(99,Math.floor(100*offset/total));
            if(next!==percent){percent=next;packet.progress?.(key,percent);}
          }
        }
        const data=new Blob(parts),validator=etag;
        reset();
        const packed=unpack(await data.text(),key);
        if((attempt||data.size>=16*1024*1024)&&validator&&!/\b(no-store|private)\b/i.test(res.headers.get("cache-control")))
          await remember(url,data,validator);
        return packed;
      }catch(err){
        controller.abort();
        if(!etag||total&&offset>=total)reset();
        if(attempt===3)throw err;
        await new Promise(resolve=>setTimeout(resolve,350*(attempt+1)));
      }finally{clearTimeout(timer);}
    }
  }
  function packet(url,key,prefetch=false){
    if(!shared.has(url))shared.set(url,read(url,key).catch(err=>{shared.delete(url);throw err;}));
    const job=shared.get(url);
    // The renderer owns the parsed meshes. Keep early gear requests until
    // the bind step, but never pin a second expanded world in this map.
    if(!prefetch&&globalThis.CoastDelivery?.catalog){
      job.then(()=>{if(shared.get(url)===job)shared.delete(url);},()=>{});
    }
    return job;
  }
  return packet;
})();
