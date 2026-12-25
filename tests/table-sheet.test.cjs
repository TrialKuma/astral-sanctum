"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const os=require("node:os");
const root=path.join(__dirname,"..");
require("../coast/config/table-codec.js");
require("../coast/config/table-sheet.js");
require("../coast/table-grid.js");
const {CoastTables:C,CoastSheet:S,CoastGrid:G}=globalThis;
const sources=Object.fromEntries(C.keys.map(k=>[k,fs.readFileSync(path.join(root,"tables",k+".csv"),"utf8")]));
const data=C.compile(sources);
const change=(kind,id,key,value)=>({kind,id,key,value:String(value)});
const skill=(key,value)=>change("skills","N01",key,value);
const weapon=(key,value)=>change("weapons","NW1",key,value);

test("旧版怪物表保留现有出手时序，时序缺列和零预警会被拦截",()=>{
  const drop=n=>C.csv(sources.monsters).map(row=>row.slice(0,-n).join(",")).join("\n");
  const legacy=drop(4);
  assert.equal(C.infer(legacy),"monsters");
  assert.deepEqual(C.compile({monsters:legacy},data).monsters,data.monsters);
  assert.throws(()=>C.compile({monsters:drop(1)},data),/缺列/);
  const row=data.monsters.rift;
  const sheet=patch=>C.stringify("monsters",{...data.monsters,rift:{...row,...patch}});
  const timing={windup:.87,heavyCd:10,warning:2,breakWindow:8};
  assert.deepEqual(C.compile({monsters:sheet(timing)},data).monsters.rift,{...row,...timing});
  assert.throws(()=>C.compile({monsters:sheet({warning:0})},data),/预警/);
});

test("配表 · 四张新表头可识别，旧表头兼容，交换列不影响编译",()=>{
  for(const k of C.keys){
    const cols=C.schema[k],raw=sources[k],current=C.stringify(k,data[k]);
    const names=cols.map(c=>c.heading);
    assert.equal(new Set(names).size,cols.length);
    assert.equal(C.infer(raw),k);
    assert.equal(C.csv(current)[0].join(","),names.join(","));
    const old=raw.replace(/^[^\r\n]+/,"\uFEFF"+cols.map(c=>c.label).join(","));
    assert.equal(C.infer(old),k);
    assert.deepEqual(C.compile({[k]:old},data),data);
    const swapped=raw.replace(/^(\uFEFF?)([^,\r\n]+),([^,\r\n]+),/gm,"$1$3,$2,");
    assert.deepEqual(C.compile({[k]:swapped},data),data);
    assert.equal(S.create({...sources,[k]:swapped}).data[k].csv(),swapped);
  }
  assert.throws(()=>C.compile({...sources,skills:sources.skills.replace("Lv1·伤害(点)","Lv1·击溃力(点)")}),/缺列|重复/);
});
test("配表 · 每个可编辑字段有入口，中文显示、数值、单位往返无损",()=>{
  const sheet=S.create(sources);
  for(const k of C.keys){
    const shown=new Set();
    for(const [i,[tab]] of G.views[k].entries()){
      for(let j=1;j<=({觉醒:3,词条:4}[tab]||1);j++){
        const {fields}=G.layout(k,i,j);
        for(const key of fields){
          assert.ok(S.columns[k][key]||key==="bounds");
          shown.add(key);
        }
      }
    }
    for(const r of sheet.data[k].rows)for(const [key,value] of Object.entries(r)){
      if(!S.writable(k,key))continue;
      assert.ok(shown.has(key),k+" · "+key);
      const display=S.show(k,r,key);
      assert.equal(S.parse(k,r,key,display),value,r.id+"."+key);
    }
  }
  assert.deepEqual(G.layout("skills",0,1).fields.slice(0,2),["baseDamage","breakPower"]);
  assert.equal(S.unit("skills",{effect1:"return"},"value1"),"颗");
  assert.equal(S.unit("skills",{effect1:"quick"},"value1"),"%");
  assert.equal(S.unit("skills",{passive:"prism"},"amount"),"%");
});
test("配表 · 成块编辑、单格还原、撤销重做和存盘基线",()=>{
  const m=S.create(sources);
  m.update([skill("baseDamage",71),skill("cost","火＋火+风"),weapon("mult","125%"),change("formulas","magicBase","value","20%")]);
  assert.deepEqual(Object.keys(m.files()),["skills","weapons","formulas"]);
  const next=C.compile({...sources,...m.files()});
  assert.equal(next.skills.N01.cost,"fire+fire+wind");
  assert.equal(next.weapons.NW1.mult,125);
  assert.equal(next.formulas.magicBase,20);
  m.update([skill("baseDamage",data.skills.N01.baseDamage)]);
  assert.equal(m.changes.size,3);
  m.undo();assert.equal(m.changes.size,4);
  m.undo();assert.deepEqual(m.files(),{});
  m.redo();assert.equal(m.changes.size,4);
  m.markSaved();assert.equal(m.canUndo||m.canRedo,false);
  m.update([skill("baseDamage",93)]);
  assert.equal(m.changes.get("skills/N01/baseDamage").before,"71");
});
test("配表 · 批量任意一格出错不改动，锁住身份和公式单位",()=>{
  const m=S.create(sources);
  for(const bad of [skill("id","N02"),skill("hero","ric"),skill("cost","火+暗"),weapon("slot","spear"),
    skill("baseDamage",""),skill("name","=1+1"),skill("hits","1.5"),skill("elements","暗"),
    change("formulas","normalDaily","value","0"),change("formulas","normalDaily","unit","个"),
    change("../file","NW1","cost","fire"),skill("constructor","1")]){
    assert.throws(()=>m.update([skill("baseDamage",444),bad]));
    assert.equal(m.changes.size,0);
    assert.equal(m.row("skills","N01").baseDamage,String(data.skills.N01.baseDamage));
  }
});
test("配表 · 试调记录跨表带回，冲突不覆盖，可一次撤销",()=>{
  const original=S.create(sources),trial=S.create(sources);
  trial.update([skill("baseDamage","741"),skill("description",'试调 "一", 二'),weapon("magic","50%"),skill("ignoreDefense","开")]);
  trial.markSaved();
  const changed=S.diff(trial,original),text=S.copyText(trial,changed);
  assert.match(text,/Lv1·伤害/);
  assert.equal(S.pasteText(original,text),changed.length);
  assert.equal(S.pasteText(original,text),0);
  assert.deepEqual(C.compile({...sources,...original.files()}).weapons.NW1.magic,50);
  original.undo();assert.equal(original.changes.size,0);
  original.update([weapon("magic",107)]);
  assert.throws(()=>S.pasteText(original,text),/已经改变/);
  assert.equal(original.changes.size,1);
});

async function fixture(t){
  const api=await import("../tools/edit-tables.mjs");
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"astral-sheet-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  for(const file of [...C.keys.map(k=>"tables/"+k+".csv"),"tables/route-points.json","coast/config/tables-data.js"]){
    fs.mkdirSync(path.dirname(path.join(dir,file)),{recursive:true});
    fs.copyFileSync(path.join(root,file),path.join(dir,file));
  }
  const view=()=>api.snapshot(dir);
  const {sources,revision}=view();
  function save(changes){
    const model=S.create(sources);model.update(changes);
    return api.saveChanges({revision,changes:Array.from(model.changes.values())},dir);
  }
  return {api,dir,view,revision,save};
}
test("配表 · 写盘同时同步运行数据，有备份，另开页面的过期更改被拒绝",async t=>{
  const {dir,revision,view,save}=await fixture(t);
  const next=save([skill("baseDamage","745"),weapon("range","6.78")]);
  assert.notEqual(next.revision,revision);
  const state=view();
  assert.equal(state.revision,next.revision);
  const output=C.compile(state.sources);
  assert.equal(output.skills.N01.baseDamage,745);
  assert.equal(output.weapons.NW1.range,6.78);
  for(const k of ["monsters","formulas"])assert.equal(state.sources[k],sources[k]);
  const ctx={};
  require("node:vm").runInNewContext(fs.readFileSync(path.join(dir,"coast/config/tables-data.js"),"utf8"),ctx);
  assert.equal(ctx.GrandeData.skills.N01.baseDamage,745);
  assert.equal(ctx.GrandeData.hash.slice(0,12),next.hash);
  const history=path.join(dir,"tables",".history");
  assert.equal(fs.readFileSync(path.join(history,fs.readdirSync(history)[0],"skills.csv"),"utf8"),sources.skills);
  assert.throws(()=>save([skill("baseDamage","508")]),e=>e.status===409);
  assert.equal(view().revision,state.revision);
});
test("配表 · 跨栏规则或地图首领校验未通过时，表和游戏配置都不落盘",async t=>{
  const {dir,revision,view,save}=await fixture(t);
  assert.throws(()=>save([weapon("range",7),skill("hits",2),skill("interval",0)]),/段间隔/);
  assert.throws(()=>save([skill("baseDamage",65),change("monsters","ne-leviathan","element","none")]),/元素/);
  assert.equal(view().revision,revision);
  assert.equal(fs.existsSync(path.join(dir,"tables",".history")),false);
});
test("配表 · 本机服务只暴露表格和必要资源，不受理跨站写入",async t=>{
  const {api,dir,revision,view}=await fixture(t),server=api.editorServer(dir);
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  t.after(()=>{server.closeAllConnections();server.close();});
  const origin="http://127.0.0.1:"+server.address().port;
  const get=path=>fetch(origin+path);
  const page=await get("/");
  assert.equal(page.status,200);
  for(const [,resource] of (await page.text()).matchAll(/(?:src|href)="(\/[^"]+)"/g))assert.equal((await get(resource)).status,200);
  assert.equal((await get("/tables")).status,200);
  assert.equal((await get("/.git/config")).status,404);
  assert.equal((await get("/tables/.history")).status,404);
  const post=(from,changes)=>fetch(origin+"/save",{method:"POST",headers:{origin:from,"content-type":"application/json"},body:JSON.stringify({revision,changes})});
  const patch={...skill("baseDamage",507),before:String(data.skills.N01.baseDamage)};
  assert.equal((await post("https://example.org",[patch])).status,403);
  assert.equal((await post(origin,[{...patch,key:"id"}])).status,400);
  assert.equal(view().revision,revision);
  assert.equal((await post(origin,[patch])).status,200);
  assert.equal((await post(origin,[patch])).status,409);
});

test("本机 GM · 原始入口和打包入口均动态读取项目，换表后无需重新打包",async t=>{
  const {api,dir,revision,view}=await fixture(t);
  const {serveGame}=await import("../tools/local-game.mjs");
  const vm=require("node:vm");
  const start=async built=>{
    const service=api.editorServer(dir,serveGame(dir,built));
    await new Promise(resolve=>service.listen(0,"127.0.0.1",resolve));
    t.after(()=>{service.closeAllConnections();service.close();});
    const site="http://127.0.0.1:"+service.address().port;
    const init=async()=>{
      const page=await fetch(site+"/?detail=full");
      assert.equal(page.status,200);
      const html=await page.text();
      assert.equal(html.match(/\/_project\/tables\.js/g)?.length,1);
      if(built)assert.ok(html.indexOf("/_project/tables.js")<html.indexOf("grande-entry"));
      else assert.doesNotMatch(html,/\/config\/tables-data\.js/);
      const bundle=await fetch(site+"/_project/tables.js");
      assert.equal(bundle.headers.get("cache-control"),"no-store");
      const session={};vm.runInNewContext(await bundle.text(),session);
      return session;
    };
    return {site,init};
  };
  fs.copyFileSync(path.join(root,"index.html"),path.join(dir,"index.html"));
  fs.mkdirSync(path.join(dir,"web-dist"));
  fs.writeFileSync(path.join(dir,"web-dist","index.html"),'<script id="grande-entry" src="./packs/game.js"></script>');
  const source=await start(false),packed=await start(true),loaded=await packed.init();
  assert.equal(loaded.CoastProjectTables.revision,revision);
  assert.equal(loaded.GrandeData.skills.N01.baseDamage,data.skills.N01.baseDamage);
  for(const file of ["/tools/edit-tables.mjs","/tables","/.git/config","/tables/.history","/tables/skills.csv","/coast/..%2ftables%2froute-points.json"]){
    assert.equal((await fetch(source.site+file)).status,404,file);
  }
  const post=(changes,site=packed.site)=>fetch(packed.site+"/save",{
    method:"POST",headers:{origin:site,"content-type":"application/json"},body:JSON.stringify({revision,changes})});
  const original=S.create(sources),trial=S.create(sources);
  trial.update([skill("baseDamage",746)]);
  trial.markSaved();
  trial.update([weapon("magic",57)]);
  const changes=S.diff(trial,original);
  assert.equal(changes.length,2);
  assert.equal((await post(changes,source.site)).status,403);
  assert.equal((await post([{...changes[0],key:"id"}])).status,400);
  assert.equal(view().revision,revision);
  const saved=await post(changes);
  assert.equal(saved.status,200);
  const result=await saved.json();
  assert.equal((await post(changes)).status,409);
  const latest=view();
  assert.equal(latest.revision,result.revision);
  assert.equal(latest.sources.monsters,sources.monsters);
  assert.equal(latest.sources.formulas,sources.formulas);
  for(const app of [source,packed]){
    const fresh=await app.init();
    assert.equal(fresh.GrandeData.skills.N01.baseDamage,746);
    assert.equal(fresh.GrandeData.weapons.NW1.magic,57);
    assert.equal(fresh.CoastProjectTables.revision,result.revision);
    assert.equal(fresh.GrandeData.hash,result.tableHash);
  }
});

test("配表 · 关联字段遗漏时可定位到具体表、行和格子",()=>{
  const m=S.create(sources);
  m.update([skill("hits",2),skill("interval",0)]);
  assert.throws(()=>C.compile({...sources,...m.files()}),err=>{
    assert.match(err.message,/多段命中/);
    assert.deepEqual(err.cell,{kind:"skills",id:"N01",key:"interval"});
    return true;
  });
  m.undo();
  m.update([weapon("crit",5),weapon("critMax",2)]);
  assert.throws(()=>C.compile({...sources,...m.files()}),err=>err.cell?.key==="critMax");
});
