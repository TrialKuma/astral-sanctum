// Editor for a single checkout. No directory serving, shell commands from
// requests or generic file writes. Only the four CSV schemas can be patched.
import {createHash,randomUUID} from "node:crypto";
import {spawn} from "node:child_process";
import {readFileSync,writeFileSync,mkdirSync,renameSync,rmSync,existsSync} from "node:fs";
import {createServer} from "node:http";
import {dirname,join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {compileConfig} from "./sync-tables.mjs";
import "../coast/config/table-sheet.js";

const project=dirname(dirname(fileURLToPath(import.meta.url)));
const host="127.0.0.1";
const digest=text=>createHash("sha256").update(text).digest("hex");
const csvPath=(root,k)=>join(root,"tables",k+".csv");
const runtime=root=>join(root,"coast","config","tables-data.js");
const read=f=>readFileSync(f,"utf8");
function load(root){
  const sources=Object.fromEntries(CoastTables.keys.map(k=>[k,read(csvPath(root,k))]));
  const routes=read(join(root,"tables","route-points.json"));
  const revision=digest(JSON.stringify([sources,routes,read(runtime(root))]));
  return {sources,routes,revision};
}
export function snapshot(root=project){
  const {sources,revision}=load(root);
  return {sources,revision};
}
function conflict(){
  return Object.assign(Error("磁盘上的表已更新，未覆盖。请先合并改动。"),{status:409});
}
function replaceBatch(root,entries,revision){
  const id=new Date().toISOString().replace(/[:.]/g,"-")+"-"+randomUUID().slice(0,8);
  const dir=join(root,"tables",".history",id);
  const files=entries.map(([file,text])=>({file,text,old:read(file),temp:file+"."+id+".tmp"}));
  const written=[];
  try{
    for(const f of files)writeFileSync(f.temp,f.text,{flag:"wx"});
    if(load(root).revision!==revision)throw conflict();
    mkdirSync(dir,{recursive:true});
    for(const f of files){
      writeFileSync(join(dir,f.file.split(/[\\/]/).pop()),f.old,{flag:"wx"});
    }
    for(const f of files){
      if(read(f.file)!==f.old)throw conflict();
      renameSync(f.temp,f.file);
      written.push(f);
    }
  }catch(e){
    for(const f of written.reverse()){
      if(read(f.file)===f.text){
        writeFileSync(f.temp,f.old,{flag:"wx"});
        renameSync(f.temp,f.file);
      }
    }
    throw e;
  }finally{
    for(const f of files)if(existsSync(f.temp))rmSync(f.temp,{force:true});
  }
}
export function saveChanges({revision,changes},root=project,fromGame=false){
  const current=load(root);
  if(revision!==current.revision)throw conflict();
  if(!Array.isArray(changes)||!changes.length||changes.length>10000)throw Error("请提交有效的单元格改动");
  const model=CoastSheet.create(current.sources);
  const seen=new Set();
  for(const {kind,id,key,value,before} of changes){
    if(![kind,id,key,value,before].every(x=>typeof x==="string")||!CoastSheet.writable(kind,key))throw Error("未知或只读的字段");
    const ref=[kind,id,key].join("/");
    const row=model.row(kind,id);
    // The game displays canonical values (e.g. 0.5 for a CSV cell of 0.50).
    // Keep the original text in every untouched cell.
    if(seen.has(ref)||!row||row[key]!==before&&(!fromGame||CoastSheet.parse(kind,row,key,row[key])!==before))throw conflict();
    seen.add(ref);
  }
  model.update(changes);
  const files=model.files(),sources={...current.sources,...files};
  const {code,hash}=compileConfig(sources,current.routes);
  const entries=Object.entries(files).map(([k,csv])=>[csvPath(root,k),csv]);
  if(entries.length)replaceBatch(root,[...entries,[runtime(root),code]],revision);
  return {revision:load(root).revision,hash:hash.slice(0,12),...(fromGame?{tableHash:hash}:{})};
}

const page='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<title>乘区叠叠乐 · 配表</title><link rel="icon" href="data:,">'+
  '<link rel="stylesheet" href="/coast/table-grid.css"></head><body class="sheet-page">'+
  '<main id="sheet-root" class="coast-sheet">正在读取项目配置…</main>'+
  '<script src="/coast/config/table-codec.js"></script><script src="/coast/config/table-sheet.js"></script>'+
  '<script src="/coast/table-grid.js"></script><script src="/start.js"></script></body></html>';
const assets=new Set(["/coast/config/table-codec.js","/coast/config/table-sheet.js","/coast/table-grid.js","/coast/table-grid.css"]);
export function editorServer(root=project,game=null){
  const instance=(game?"astral-game-":"astral-tables-")+digest(root).slice(0,12);
  const server=createServer(async(req,res)=>{
    const origin="http://"+host+":"+server.address().port;
    const reply=(status,body,type="application/json")=>{
      res.writeHead(status,{"Content-Type":type+"; charset=utf-8","Cache-Control":"no-store",
        "Content-Security-Policy":"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
        "X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"});
      res.end(typeof body==="string"?body:JSON.stringify(body));
    };
    try{
      const url=req.url;
      if(req.headers.host!==origin.slice(7)||req.headers.origin&&req.headers.origin!==origin)return reply(403,{error:"仅限本机"});
      if(req.method==="GET"&&url==="/instance")return reply(200,instance,"text/plain");
      if(game&&(req.method==="GET"||req.method==="HEAD")){
        if(url==="/_project/tables.js"){
          // Capture the revision together with the data at page load. A
          // later spreadsheet edit must not be overwritten by an old tab.
          const {sources,routes,revision}=load(root);
          const {code}=compileConfig(sources,routes);
          return reply(200,code+"\nglobalThis.CoastProjectTables="+JSON.stringify({revision})+";","text/javascript");
        }
        return game(req,res);
      }
      if(req.method==="GET"){
        if(url==="/")return reply(200,page,"text/html");
        if(url==="/start.js")return reply(200,"CoastGrid.local(document.getElementById('sheet-root'));","text/javascript");
        if(assets.has(url))return reply(200,read(join(project,url)),url.endsWith(".js")?"text/javascript":"text/css");
        if(url==="/tables")return reply(200,snapshot(root));
      }
      if(req.method==="POST"&&url==="/save"){
        if(req.headers.origin!==origin||req.headers["content-type"]!=="application/json")return reply(403,{error:"只接受本页保存"});
        const chunks=[];let size=0;
        for await(const chunk of req){
          size+=chunk.length;
          if(size>2*1024*1024)return reply(413,{error:"单次改动过大"});
          chunks.push(chunk);
        }
        const result=saveChanges(JSON.parse(Buffer.concat(chunks).toString("utf8")),root,!!game);
        return reply(200,result);
      }
      reply(404,{error:"未找到"});
    }catch(e){
      const message=e.code==="EPERM"||e.code==="EBUSY"?"文件正在使用，关闭占用 CSV 的程序后重试":e.message;
      reply(e.status||400,{error:message,cell:e.cell});
    }
  });
  server.instance=instance;
  return server;
}
async function start(){
  const args=process.argv.slice(2);
  const play=args.includes("--play");
  const serve=play?(await import("./local-game.mjs")).serveGame(project,args.includes("--built")):null;
  const server=editorServer(project,serve);
  const port=args.includes("--port")?Number(args[args.indexOf("--port")+1]):play?4812:43140;
  let url="http://"+host+":"+port+"/";
  const open=()=>{
    console.log((play?"格朗德 · 本机游戏  ":"配表工具  ")+url+"\n关闭本窗口即可停止服务。");
    if(args.includes("--open")&&process.platform==="win32")
      spawn("explorer.exe",[url],{windowsHide:true,detached:true,stdio:"ignore"}).unref();
  };
  server.once("error",async e=>{
    if(e.code!=="EADDRINUSE")throw e;
    const existing=await fetch(url+"instance",{redirect:"error",signal:AbortSignal.timeout(1500)}).then(r=>r.text()).catch(()=>"");
    if(existing===server.instance){server.removeAllListeners("listening");open();return;}
    server.listen(0,host);
  });
  server.once("listening",()=>{url="http://"+host+":"+server.address().port+"/";open();});
  server.listen(port,host);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await start();
