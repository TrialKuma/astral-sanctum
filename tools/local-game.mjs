// Only the loopback editor server installs this handler. Published files have
// no HTTP write handler. Keep local project data out of the static file tree.
import {createReadStream,readFileSync,realpathSync,statSync} from "node:fs";
import {extname,join,resolve,sep} from "node:path";

const types={
  ".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",
  ".css":"text/css; charset=utf-8",".webp":"image/webp",".avif":"image/avif",".jpg":"image/jpeg",
  ".png":"image/png",".svg":"image/svg+xml",".ico":"image/x-icon",
  ".woff2":"font/woff2",".mp3":"audio/mpeg",".mp4":"video/mp4",
  ".glb":"model/gltf-binary",".wasm":"application/wasm",".bin":"application/octet-stream",
  ".jpeg":"image/jpeg",".wav":"audio/wav",".json":"application/json"
};
const program='<script src="/_project/tables.js"></script>';
function entry(text,built){
  const pattern=built?/<script id="grande-entry" /:/<script src="\.\/coast\/config\/tables-data\.js[^"]*"><\/script>/;
  if(!pattern.test(text))throw Error("无法识别游戏入口，请检查版本");
  return text.replace(pattern,tag=>program+(built?tag:""));
}

export function serveGame(project,built=false){
  const root=realpathSync(built?join(project,"web-dist"):project);
  return (req,res)=>{
    function fail(status){res.writeHead(status);res.end();}
    let rel;
    try{rel=decodeURIComponent(req.url.split("?")[0]).slice(1)||"index.html";}
    catch{return fail(400);}
    if(built&&/^halls\/?$/.test(rel))rel="halls/index.html";
    if(/[\\:\0]/.test(rel)||rel.split("/").some(s=>!s||s.startsWith(".")||/[. ]$/.test(s)))return fail(404);
    if(!/^(?:coast|vendor)\//.test(rel)&&!["index.html","bestiary.html","vfx.html"].includes(rel)
      &&!(built&&(/^(?:packs|halls)\//.test(rel)||/^[\w-]+\.html$/.test(rel)||rel==="entry-worker.js")))return fail(404);
    const type=types[extname(rel)];
    if(!type)return fail(404);
    let file,stat;
    try{
      file=realpathSync(resolve(root,rel));
      if(!file.startsWith(root+sep))return fail(404);
      stat=statSync(file);
      if(!stat.isFile())return fail(404);
    }catch{return fail(404);}
    const body=rel==="index.html"?Buffer.from(entry(readFileSync(file,"utf8"),built)):null;
    res.writeHead(200,{
      "Content-Type":type,"Content-Length":body?.byteLength??stat.size,
      "Cache-Control":rel.startsWith("packs/")?"public, max-age=31536000, immutable":"no-store",
      "Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff",
      "Content-Security-Policy":"frame-ancestors 'none'; base-uri 'self'"
    });
    if(req.method==="HEAD"||body)return res.end(req.method==="HEAD"?undefined:body);
    createReadStream(file).on("error",()=>res.destroy()).pipe(res);
  };
}
