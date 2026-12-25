"use strict";

const GrandeTablesLab=(()=>{
  let compiled=GrandeData;
  const project=globalThis.location?.hostname==="127.0.0.1"&&globalThis.CoastProjectTables;
  const keys=CoastTables.keys,labels={skills:"技能",weapons:"武器",formulas:"公式",monsters:"怪物"};
  function apply(next){
    // Views retain references to live objects. Rebuild their defaults in place.
    const previous=GrandeData,reset=next===compiled;
    const weapons=reset||previous.weapons!==next.weapons;
    const formulas=reset||previous.formulas!==next.formulas;
    const skills=reset||previous.skills!==next.skills||previous.formulas.skillCrit!==next.formulas.skillCrit;
    const monsters=reset||previous.monsters!==next.monsters;
    if(monsters)CoastTables.checkMonsters(next.monsters,Coast.sites);
    return CoastRuntime.refreshTables(next,{weapons,formulas,skills,monsters,hot:!reset});
  }
  async function parse(files){
    if(!files.length)throw Error("请选择 CSV 文件");
    const input={};
    for(const file of files){
      if(file.size>2*1024*1024||!file.name.toLowerCase().endsWith(".csv"))throw Error("请选择 2 MB 内的 CSV UTF-8 表格");
      const raw=await file.text(),k=CoastTables.infer(raw);
      if(input[k]!=null)throw Error("重复的"+labels[k]+"表");
      input[k]=raw;
    }
    return {next:CoastTables.compile(input,GrandeData),kinds:Object.keys(input)};
  }
  function exported(k){
    if(k==="formulas")return CoastTables.stringify(k,GrandeData.formulas);
    const rows=JSON.parse(JSON.stringify(GrandeData[k]));
    const round=n=>+n.toFixed(8);
    if(k==="monsters"){
      for(const a of Coast.sites){
        if(a.resource||a.monsterId)continue;
        const row=rows[a.id],current=CoastBalance.live[CoastBalance.siteKey(a)];
        for(const key of ["hp","poise","power","heavyMult","element","interval","windup","heavyCd","warning","breakWindow"])if(current[key]!=null)row[key]=current[key];
      }
      CoastTables.checkMonsters(rows,Coast.sites);
    }else if(k==="skills"){
      for(const i of Rift.order){
        const s=Rift.skills[i],r=rows[s.id];
        for(const key of Rift.tuning.fields[i])if(Object.hasOwn(r,key))r[key]=s[key];
        r.cost=s.cost.join("+");r.elements=s.elements.join("+");r.type=s.type;r.ignoreDefense=Number(s.ignoreDefense);r.shock=Number(!!s.shock);
        if(s.barrier){r.statusTime=s.duration;r.duration=0;}
        if(s.slow!=null){r.statusTime=s.slow;r.status=!s.slow?"none":s.slowSpeed?"slow":"root";}
      }
    }else if(k==="weapons"){
      for(const [slot,parts] of Object.entries(Grande.weapons)){
        const r=rows[parts[8].id],v=CoastBalance.live[slot];
        for(const key of ["mult","breakScale","range","windup","hitStop","boltSpeed","pierceCount","dye"])if(v[key]!=null)r[key]=v[key];
        r.interval=round(v.tempo*GrandeData.formulas.heroInterval);r.magic=round((v.skillMult-1)*100);
      }
    }
    const csv=CoastTables.stringify(k,rows);
    CoastTables.compile({[k]:csv},GrandeData);
    return csv;
  }
  function mount({changed,pause}){
    let resume;
    const dialog=document.createElement("dialog");
    dialog.id="table-lab";dialog.setAttribute("aria-labelledby","table-name");
    dialog.innerHTML='<header><h2 id="table-name">外部配置表</h2><code></code><button data-close aria-label="返回">×</button></header>'+
      '<section><button class="csv-target">拖入 CSV 文件，或点击选择热重载</button><input id="csv-files" type="file" accept=".csv,text/csv" multiple hidden>'+
      '<p class="csv-help">可同时选择四张表。全部通过校验后立即替换本页配置，刷新后恢复磁盘版本。请先保存 F3 草稿。</p>'+
      '<div class="csv-links">'+keys.map(k=>'<button data-csv="'+k+'">导出'+labels[k]+'表</button>').join("")+'<button data-restore>还原磁盘表</button></div>'+
      '<p role="status" id="csv-status"></p>'+
      '<div class="curve-head"><h3>点数转化</h3><label>试算点数 <input id="csv-rating" type="number" min="0" value="100" step="1"></label></div>'+
      '<div class="curves"></div><h3>全局参数</h3><input class="csv-find" type="search" placeholder="查找参数名或 ID" aria-label="查找参数">'+
      '<form id="csv-form"><div class="csv-grid"></div></form></section>'+
      '<footer><span>参数试调限本页，持久化请导出 CSV 并同步。</span><button form="csv-form">应用参数</button></footer>';
    document.body.append(dialog);
    const by=q=>dialog.querySelector(q),file=by("input[type=file]"),output=by("#csv-status");
    const say=(text,err=false)=>{output.textContent=text;output.classList.toggle("bad",err);};
    const field=by("#csv-rating");
    const collect=()=>Object.fromEntries(Array.from(by("#csv-form").elements).filter(el=>el.name).map(el=>[el.name,el.valueAsNumber]));
    const channel=(key,f,n)=>{
      const p=f[key+"Power"],h=f[key+"HighPower"],k=f[key+"K"];
      const percent=x=>Number((x*100).toFixed(4))+"%";
      const name={crit:"暴击率",evasion:"闪避率",block:"格挡率",blockAmount:"格挡减免",resist:"全抗减伤",swift:"移速加成",super:"超暴击率"}[key];
      const expr=p?f[key+"Factor"]+" × (点数 / "+k+")^"+p+
        (!h?"":"<br>换算值 "+(key==="crit"?"&gt;":"≥")+" "+f[key+"Pivot"]+" 时 "+f[key+"HighFactor"]+" × (点数 / "+k+")^"+h+" + "+f[key+"Offset"]):
        f[key+"Soft"]+"% × 点数 / (点数 + "+k+")";
      const result=CoastTables.rating(key,n,f);
      return '<div><b>'+name+'</b><strong>'+percent(result)+'</strong><span>'+expr+' · 上限 '+f[key+"Cap"]+'%</span></div>';
    };
    function update(){
      const f=collect(),n=Math.max(0,field.valueAsNumber||0);
      by(".curves").innerHTML=["crit","evasion","block","blockAmount","resist","swift","super"].map(k=>channel(k,f,n)).join("");
    }
    function render(){
      by("code").textContent=Grande.hot?"热重载 · 本页":compiled.hash.slice(0,12);
      by(".csv-grid").innerHTML=Object.entries(CoastTables.specs).map(([k,d])=>{
        const [lo,hi,integer]=d.check;
        return '<label><span>'+d.name+' · '+d.unit+'<small>'+k+'</small></span><input required type="number" name="'+k+'" min="'+lo+'" max="'+hi+'" step="'+(integer?1:"any")+'" value="'+GrandeData.formulas[k]+'"></label>';
      }).join("");
      by(".csv-find").value="";update();
    }
    function install(next,msg){
      const prev=GrandeData;
      try{const patch=apply(next);changed(patch);}
      catch(e){const patch=apply(prev);changed(patch);throw e;}
      render();say(msg);by("section").scrollTop=0;
    }
    let serial=0;
    async function handle(files){
      const token=++serial;
      try{
        const {next,kinds}=await parse(files);
        if(serial!==token||!dialog.open)return;
        install(next,kinds.map(k=>labels[k]).join("、")+"表已在本页生效。");
      }catch(e){if(serial===token)say(e.message,true);}
    }
    function open(){
      if(dialog.open)return;
      ++serial;render();say("当前角色 · "+Grande.title+"　技能 "+Rift.order.length+" 张　武器 "+Object.keys(Grande.weapons).length+" 件");
      resume??=pause?.();
      dialog.showModal();by("section").scrollTop=0;
    }
    for(const host of [document.getElementById("gm-dialog"),document.getElementById("spell-editor"),dialog]){
      host.addEventListener("dragover",e=>{e.preventDefault();e.dataTransfer.dropEffect="copy";host.classList.add("csv-over");});
      host.addEventListener("dragleave",e=>{if(!host.contains(e.relatedTarget))host.classList.remove("csv-over");});
      host.addEventListener("drop",e=>{
        e.preventDefault();host.classList.remove("csv-over");open();handle([...e.dataTransfer.files]);
      });
      host.addEventListener("click",e=>{if(e.target.closest("[data-open-tables]"))open();});
    }
    by(".csv-target").onclick=()=>file.click();
    file.addEventListener("change",()=>{const files=[...file.files];file.value="";if(files.length)handle(files);});
    by(".csv-find").oninput=e=>{
      const term=e.target.value.trim().toLowerCase();
      for(const l of by(".csv-grid").children)l.hidden=!l.textContent.toLowerCase().includes(term);
    };
    for(const el of [by("#csv-form"),field])el.addEventListener("input",update);
    by("#csv-form").onsubmit=e=>{
      e.preventDefault();++serial;
      try{install(CoastTables.compile({formulas:CoastTables.stringify("formulas",collect())},GrandeData),"全局参数已应用。");}
      catch(err){say(err.message,true);by("section").scrollTop=0;}
    };
    by("[data-restore]").onclick=()=>{++serial;install(compiled,"已还原本页最近的正式配置。");};
    for(const button of dialog.querySelectorAll("[data-csv]"))button.onclick=()=>{
      try{
        const k=button.dataset.csv,a=document.createElement("a");
        const url=URL.createObjectURL(new Blob([exported(k)],{type:"text/csv;charset=utf-8"}));
        a.href=url;a.download=k+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
        say("已导出 "+a.download+"（已应用的表格参数）");
      }catch(e){say(e.message,true);}
    };
    by("[data-close]").onclick=()=>dialog.close();
    // A queued close event may arrive after the next drag has already reopened the dialog.
    dialog.addEventListener("close",()=>{
      if(dialog.open)return;
      ++serial;
      resume?.();resume=null;
    });
    // Keep the editor and its grid styles out of the initial game download.
    let resources,grid,position;
    function loadGrid(){
      if(resources)return resources;
      const style=document.createElement("link");
      style.rel="stylesheet";style.href="./coast/table-grid.css?v=3";
      const css=new Promise((resolve,reject)=>{
        style.onload=resolve;style.onerror=()=>reject(Error("无法载入配表样式"));
        document.head.append(style);
      });
      const script=src=>CoastPlatform.browser.assets.script("./coast/"+src+".js?v=3",{timeout:15000});
      const js=script("config/table-sheet").then(()=>script("table-grid"));
      resources=Promise.all([css,js]).catch(e=>{style.remove();resources=null;throw e;});
      return resources;
    }
    async function writeProject({files,changes}){
      // Validate the full staged edit, including earlier trial changes, before
      // contacting the writer. Only cell changes cross the write boundary.
      const next=CoastTables.compile(files,compiled);
      CoastTables.checkMonsters(next.monsters,Coast.sites);
      const {revision}=project;
      const result=await CoastPlatform.browser.assets.request("/save",{
        method:"POST",mode:"same-origin",redirect:"error",cache:"no-store",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({revision,changes})
      },async res=>{
        const data=JSON.parse(await res.text());
        return {...data,ok:res.ok,status:res.status};
      }).catch(()=>{throw Error("未确认写入结果。改动已保留，请检查本地游戏服务后重试。");});
      if(!result.ok){
        if(result.status===409)throw Error("表格已在别处更新，未覆盖。请复制改动清单，刷新后核对。");
        throw Object.assign(Error(result.error||"写表失败，改动已保留。"),{cell:result.cell});
      }
      if(!result.revision||!result.tableHash)throw Error("未收到新的表格版本，请检查本地游戏服务。");
      project.revision=result.revision;
      next.hash=result.tableHash;
      compiled=next;
      try{install(next,"已写入项目配置。");}
      catch{return "CSV 已写入，当前游戏未能更新，请刷新。";}
      return "已写入 "+changes.length+" 格 · CSV 和游戏配置已同步，本页已生效。";
    }
    async function openGrid(){
      if(grid||dialog.open)return;
      const panel=document.createElement("dialog"),release=pause?.();
      grid=panel;
      panel.id="table-grid";
      panel.setAttribute("aria-label",project?"配表 · 本地项目":"配表 · 本页试调");
      panel.innerHTML='<div class="coast-sheet">正在读取配置…</div>';
      document.body.append(panel);
      let ui;
      const close=()=>panel.close();
      panel.addEventListener("cancel",e=>{
        if(ui?.reviewing){e.preventDefault();ui.dismiss();}
        else if(ui&&(ui.saving||!ui.mayClose()))e.preventDefault();
      });
      panel.addEventListener("close",()=>{
        ui?.cleanup();panel.remove();grid=null;release?.();
      },{once:true});
      panel.showModal();
      try{
        await loadGrid();
        if(!panel.open)return;
        const sources=Object.fromEntries(keys.map(k=>[k,exported(k)]));
        const original=Object.fromEntries(keys.map(k=>[k,CoastTables.stringify(k,compiled[k])]));
        ui=CoastGrid.mount(panel.firstElementChild,{sources,original,close,initial:position,remember:value=>position=value,
          writeProject:project?.revision?writeProject:undefined,
          save({files,changes}){
            const next=CoastTables.compile(files,GrandeData);
            install(next,"已临时保存。");
            return "已临时保存 "+changes.length+" 格，仅当前页生效，刷新后恢复。";
          }
        });
        panel.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      }catch(e){
        const msg=document.createElement("p"),back=document.createElement("button");
        msg.textContent="配表暂时无法打开 · "+e.message;
        back.textContent="返回";back.onclick=close;
        panel.replaceChildren(msg,back);
      }
    }
    document.getElementById("gm-grid").onclick=openGrid;
    return {open,openGrid,get isOpen(){return dialog.open||!!grid;}};
  }
  return {mount,apply,exported,parse};
})();
