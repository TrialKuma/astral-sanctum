"use strict";

// Browser dependencies stay at the edge. A simulation gets an isolated store,
// a controllable clock and its own random stream without touching a player save.
globalThis.CoastPlatform=(()=>{
  function memory(){
    const data=new Map();
    return {
      getItem:key=>data.get(key)??null,
      setItem(key,value){data.set(key,String(value));},
      removeItem(key){data.delete(key);}
    };
  }
  const noop=()=>{};
  // Headless sessions have no network, workers, device or event listeners.
  // Wall time is for saves. Frame and audio scheduling use independent clocks.
  function create({store=memory(),temporary=memory(),location,replaceURL=noop,
    now=()=>Date.now(),random=()=>Math.random(),time=now,
    frame=fn=>fn(time()),idle=fn=>fn(),whenIdle,wait=()=>Promise.resolve(),
    hidden=()=>false,onGesture=noop,onVisibility=noop,assets={},workers,audio}={}){
    return {store,temporary,location,replaceURL,now,random,time,frame,idle,whenIdle,wait,
      hidden,onGesture,onVisibility,assets,workers,audio};
  }
  // Accessing localStorage itself can throw on a restricted browser. Defer
  // the lookup to the caller's existing try/catch, even on a file:// launch.
  function storage(host,key){
    return {
      getItem:name=>host[key].getItem(name),
      setItem:(name,value)=>host[key].setItem(name,value),
      removeItem:name=>host[key].removeItem(name)
    };
  }
  function browserAssets(host){
    const online=()=>/^https?:$/.test(host.location?.protocol);
    // Only the static web export supplies content versions. Keep file://, the
    // live editor, immutable packs and other origins on their original URLs.
    function versioned(src){
      const versions=online()&&host.CoastCatalog?.revisions;
      if(!versions)return src;
      const base=new host.URL(".",host.document.baseURI);
      const url=new host.URL(src,base);
      if(url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return src;
      const hash=versions[url.pathname.slice(base.pathname.length)];
      if(!hash)return src;
      // A source entry may carry an older revision. Keep its other query
      // bytes verbatim (URLSearchParams.set would also re-encode them).
      const key=/(^\?rev=|&rev=)[^&]*/;
      url.search=key.test(url.search)?url.search.replace(key,"$1"+hash):url.search+(url.search?"&":"?")+"rev="+hash;
      return url.href;
    }
    function base64(text){
      if(text instanceof Uint8Array)return text;
      if(Uint8Array.fromBase64)return Uint8Array.fromBase64(text);
      const bin=host.atob(text),out=new Uint8Array(bin.length);
      for(let j=0;j<bin.length;j++)out[j]=bin.charCodeAt(j);
      return out;
    }
    // Classic packets can export a global or attach a payload to currentScript.
    // In both cases file:// works without a fetch or a local server.
    function script(src,{field,timeout,keep=false,priority}={}){
      return new Promise((resolve,reject)=>{
        const el=host.document.createElement("script");
        let timer;
        function finish(ok){
          if(timer!==undefined)host.clearTimeout(timer);
          el.onload=el.onerror=null;
          if(!keep||!ok)el.remove();
          const data=field&&el[field];
          if(field)delete el[field];
          if(ok)resolve(data);
          else reject(new Error("无法载入 "+src));
        }
        el.onload=()=>finish(true);
        el.onerror=()=>finish(false);
        if(timeout)timer=host.setTimeout(el.onerror,timeout);
        try{
          if(priority)el.fetchPriority=priority;
          el.src=versioned(src);
          host.document.head.append(el);
        }catch{finish(false);}
      });
    }
    // A transfer lives until consume returns. next() yields a byte chunk or
    // undefined at EOF. Reset the stall timeout on every successful read.
    async function request(url,{timeout=18000,...options},consume){
      const controller=new host.AbortController();
      let timer,reader;
      function watchdog(){
        host.clearTimeout(timer);
        timer=host.setTimeout(()=>controller.abort(),timeout);
      }
      try{
        watchdog();
        const res=await host.fetch(versioned(url),{...options,signal:controller.signal});
        async function next(){
          reader??=res.body.getReader();
          const {value,done}=await reader.read();
          if(!done){watchdog();return value;}
        }
        return await consume({status:res.status,ok:res.ok,header:key=>res.headers.get(key),
          next:res.body?.getReader?next:undefined,text:()=>res.text(),blob:()=>res.blob()});
      }finally{
        host.clearTimeout(timer);
        controller.abort();
      }
    }
    // Keep cache names isolated. Classic packets validate their ETag before
    // use, whereas immutable model packs can go straight to decompression.
    function cache(name){
      let service,store;
      try{service=host.caches;}catch{return;}
      if(!service)return;
      const open=()=>store??=service.open(name);
      return {
        async keys(){
          const cache=await open();
          return (await cache.keys()).map(req=>req.url);
        },
        async delete(url){return (await open()).delete(url);},
        async match(url){
          const hit=await (service.match?service.match(url,{cacheName:name}):(await open()).match(url));
          if(hit)return {tag:hit.headers?.get("etag"),blob:()=>hit.blob(),text:()=>hit.text()};
        },
        async put(url,data,tag){
          await (await open()).put(url,new host.Response(data,tag?{headers:{ETag:tag}}:undefined));
        }
      };
    }
    async function withURL(blob,load){
      const src=host.URL.createObjectURL(blob);
      try{return await load(src);}
      finally{host.URL.revokeObjectURL(src);}
    }
    async function decodeImage(blob,flipY){
      // WebGL ignores flipY on ImageBitmap. TextureLoader's guild scans
      // need the same orientation as their original HTMLImageElement.
      if(!flipY&&typeof host.createImageBitmap==="function"){
        try{return await host.createImageBitmap(blob,{colorSpaceConversion:"none",premultiplyAlpha:"none"});}catch{}
      }
      return withURL(blob,async src=>{
        const image=new host.Image();
        image.src=src;await image.decode();return image;
      });
    }
    function gunzip(blob){
      const stream=blob.stream().pipeThrough(new host.DecompressionStream("gzip"));
      return new host.Response(stream).arrayBuffer();
    }
    return {
      get catalog(){return online()&&host.CoastCatalog;},
      get streaming(){return !!(online()&&host.fetch&&host.ReadableStream&&host.AbortController);},
      get gunzip(){return typeof host.DecompressionStream==="function"&&host.Blob?.prototype.stream?gunzip:undefined;},
      connection:()=>host.navigator?.connection,
      register:src=>host.navigator?.serviceWorker?.register(src),
      url:(src,base=host.location.href)=>new host.URL(src,base),
      scriptURL:src=>host.document&&(src?new host.URL(src,host.document.baseURI).href:host.document.currentScript?.src),
      fetch:(url,options)=>host.fetch(url,options),
      blob:(parts,type)=>new host.Blob(parts,{type}),
      utf8:bytes=>new host.TextDecoder().decode(bytes),
      image:()=>new host.Image(),
      request,cache,base64,script,withURL,decodeImage
    };
  }

  // Other hosts can dispatch by task name to preinstalled worker programs.
  // The web version calls source() to build a self-contained file:// script.
  // Use send(result) once or send(part) repeatedly, followed by send(null).
  function browserWorkers(host,assets){
    return {
      get available(){return typeof host.Worker==="function";},
      run(name,data,source,onPart){
        const blob=assets.blob(['"use strict";self.onmessage=({data})=>{\n',
          'const send=(value,transfers=[])=>self.postMessage(value,transfers);\n',
          source(),"\n};"],"text/javascript");
        return assets.withURL(blob,async src=>{
          const worker=new host.Worker(src,{name});
          try{
            return await new Promise((resolve,reject)=>{
              worker.onmessage=event=>{
                if(!onPart||event.data===null)return resolve(event.data);
                try{onPart(event.data);}catch(error){reject(error);}
              };
              worker.onerror=e=>{e.preventDefault();reject(new Error(e.message));};
              worker.onmessageerror=reject;
              worker.postMessage(data);
            });
          }finally{worker.terminate();}
        });
      }
    };
  }

  function forBrowser(host){
    const assets=browserAssets(host);
    const hidden=()=>!!host.document.hidden;
    return create({
      store:storage(host,"localStorage"),temporary:storage(host,"sessionStorage"),
      location:host.location,replaceURL:url=>host.history.replaceState(null,"",url),
      time:()=>host.performance?.now?.()??0,
      frame:fn=>host.requestAnimationFrame(fn),
      // Optional idle-only work must not run on a timeout during startup.
      whenIdle:host.requestIdleCallback?.bind(host),
      idle:(fn,timeout=180,fallback=16)=>host.requestIdleCallback?host.requestIdleCallback(fn,{timeout}):
        fallback?host.setTimeout(fn,fallback):fn(),
      wait:ms=>new Promise(done=>host.setTimeout(done,ms)),
      hidden,
      onGesture(fn){
        for(const type of ["pointerdown","pointerup","touchend","keydown","click"])host.addEventListener(type,fn,true);
      },
      onVisibility(pause,resume){
        host.document.addEventListener("visibilitychange",()=>hidden()?pause():resume());
        host.addEventListener("pagehide",pause);
        host.addEventListener("pageshow",resume);
      },
      assets,workers:browserWorkers(host,assets),
      audio:{
        context:()=>new (host.AudioContext||host.webkitAudioContext)(),
        async music(name,revision=1){
          const file=assets.catalog?.music?.[name];
          if(file){
            const res=await assets.fetch(file,{priority:"low",cache:"force-cache"});
            if(!res.ok)throw Error("Music HTTP "+res.status);
            return res.arrayBuffer();
          }
          const data=await assets.script("./coast/assets/music/"+name+".mp3.js?v="+revision,{field:"bgm",timeout:25000});
          if(!data)throw Error("Missing score: "+name);
          return assets.base64(data).buffer;
        }
      }
    });
  }
  return {create,forBrowser,browser:forBrowser(globalThis)};
})();
