"use strict";

// The same embedded GLB is a classic script on file:// and a data download
// on HTTP. Read the network copy as data, never execute a partial response.
function createCoastPacket(platform,delivery){
  const {assets}=platform;
  if(!assets.streaming)return null;
  const shared=new Map();
  const cache=assets.cache?.("grande-models-v1");
  const tagOf=tag=>(tag||"").replace(/^W\//,"");
  // Browsers need not cache a reassembled 206, and some evict a single
  // large GLB immediately. Only reuse a local copy after server validation.
  async function cached(url,key){
    try{
      const hit=await cache?.match(url),tag=tagOf(hit?.tag);
      if(!tag)return;
      return await assets.request(url,{method:"HEAD",cache:"no-store",timeout:7000,
        headers:{"If-None-Match":tag}},async check=>{
        if(check.status===304||check.ok&&tagOf(check.header("etag"))===tag)
          return unpack(await hit.text(),key);
        if(check.ok)await cache.delete(url);
      });
    }catch{}
  }
  async function remember(url,data,tag){
    try{
      await cache?.put(url,data,tag);
    }catch{} // Storage denied or full. The decoded packet is still usable.
  }
  function bounds(text,key){
    const head=/(?:^|\n)(?:window\.|const )(\w+)\s*=\s*"/.exec(text.slice(0,384));
    if(head?.[1]!==key)throw Error("模型包标识不符");
    const at=head.index+head[0].length;
    if(text.slice(at,at+8)!=="Z2xURgIA")throw Error("模型头无效");
    const info=assets.base64(text.slice(at,at+16));
    const size=new DataView(info.buffer,info.byteOffset,info.byteLength).getUint32(8,true);
    return [at,at+4*Math.ceil(size/3)];
  }
  function unpack(text,key){
    const [at,end]=bounds(text,key);
    if(!/^";\s*$/.test(text.slice(end)))throw Error("模型包不完整");
    packet.progress?.(key,100);
    return text.slice(at,end);
  }
  async function read(url,key){
    if(delivery?.catalog){
      try{
        const model=await delivery.model(url,key,packet.progress,true);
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
    async function consume(res,attempt){
      if(!res.ok)throw Error("HTTP "+res.status);
      const tag=tagOf(res.header("etag"));
      if(res.status===206){
        const m=/^bytes (\d+)-\d+\/\d+$/.exec(res.header("content-range")||"");
        if(!m||+m[1]!==offset||!tag||tag!==etag){
          reset();throw Error("模型包版本变化");
        }
      }else reset(); // Server ignored Range or sent a fresh version.
      etag=tag;
      if(!res.next)return unpack(await res.text(),key);
      for(;;){
        const value=await res.next();
        if(!value)break;
        parts.push(value);offset+=value.byteLength;
        // Content-Length may refer to compressed bytes. Read the actual
        // length from the GLB header even when a response is chunked.
        if(packet.progress&&offset>=384){
          if(!total)total=bounds(await assets.blob(parts).slice(0,384).text(),key)[1];
          const next=Math.min(99,Math.floor(100*offset/total));
          if(next!==percent){percent=next;packet.progress?.(key,percent);}
        }
      }
      const data=assets.blob(parts),validator=etag;
      reset();
      const packed=unpack(await data.text(),key);
      if((attempt||data.size>=16*1024*1024)&&validator&&!/\b(no-store|private)\b/i.test(res.header("cache-control")))
        await remember(url,data,validator);
      return packed;
    }
    for(let attempt=0;attempt<4;attempt++){
      try{
        return await assets.request(url,{
          headers:offset?{Range:"bytes="+offset+"-"}:{},
          cache:attempt?"no-store":"default"},res=>consume(res,attempt));
      }catch(err){
        if(!etag||total&&offset>=total)reset();
        if(attempt===3)throw err;
        await platform.wait(350*(attempt+1));
      }
    }
  }
  function packet(url,key,prefetch=false){
    if(!shared.has(url))shared.set(url,read(url,key).catch(err=>{shared.delete(url);throw err;}));
    const job=shared.get(url);
    // The renderer owns the parsed meshes. Keep early gear requests until
    // the bind step, but never pin a second expanded world in this map.
    if(!prefetch&&delivery?.catalog){
      job.then(()=>{if(shared.get(url)===job)shared.delete(url);},()=>{});
    }
    return job;
  }
  return packet;
}
const CoastPacket=createCoastPacket(CoastPlatform.browser,globalThis.CoastDelivery);
