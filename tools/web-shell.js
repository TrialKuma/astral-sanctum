// Generated web exports prepend entryHTML and requiredFiles for this release.
// Use a fresh navigation normally. A returning player on a stalled connection
// may reuse the last installed page, but only with its exact script and CSS.
// No saved games, network responses or other pages are copied into this worker.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));

async function previousEntry(){
  try{
    const cached=await Promise.all(requiredFiles.map(file=>fetch(new URL(file,self.registration.scope),{
      mode:"same-origin",cache:"only-if-cached"
    })));
    if(cached.some(r=>!r.ok))return;
    return new Response(entryHTML,{headers:{
      "Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Grande-Entry":"local"
    }});
  }catch{} // Browser eviction, disabled caches, or no only-if-cached support.
}

self.addEventListener("fetch",event=>{
  const req=event.request;
  if(req.method!=="GET"||req.mode!=="navigate"||req.cache==="no-cache"||req.cache==="reload")return;
  const url=new URL(req.url),root=new URL(self.registration.scope);
  if(url.origin!==root.origin||(url.pathname!==root.pathname&&url.pathname!==root.pathname+"index.html"))return;
  // The loopback game server injects the current project tables at request
  // time. Its HTML must never fall back to the static export's older CSVs.
  if(root.hostname==="127.0.0.1")return;
  const fresh=fetch(req);
  event.waitUntil(fresh.then(()=>{},()=>{}));
  event.respondWith((async()=>{
    let timer;
    const delay=new Promise(resolve=>{timer=setTimeout(resolve,600);});
    try{
      const response=await Promise.race([fresh.catch(()=>null),delay]);
      if(response&&response.status<500)return response;
      return await previousEntry()||fresh;
    }finally{clearTimeout(timer);}
  })());
});
