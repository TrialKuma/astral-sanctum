"use strict";
// No DOM or file access here. The local writer and the in-game editor use the
// same column permissions, value conversions, batch edits and cross-table rules.
globalThis.CoastSheet=(()=>{
  const C=CoastTables;
  const labels={skills:"技能",weapons:"武器",monsters:"怪物",formulas:"公式"};
  const heroes={knibbs:"尼布斯",ric:"雷克",haart:"哈特蒙斯"};
  const elements={fire:"火",wind:"风",earth:"土",ice:"冰",dark:"暗",light:"光",none:"无"};
  const terms={...elements,blunt:"钝击",pierce:"穿刺",slash:"斩击",magic:"魔法",circle:"圆形",line:"直线",fan:"扇形",self:"自身",
    barrier:"障壁",slow:"减速",root:"定身",return:"元素返还",exploit:"破防追击",weakBreak:"弱点破甲",sunder:"致命破绽",quick:"极速衔接",
    starter:"战备充能",draw:"元素牵引",prism:"虹珠回响",burst:"破防涌珠",swarm:"群怪窝",retinue:"混编",solo:"独行",
    breakDamage:"击溃伤害",weakDamage:"弱点伤害",orbs:"普攻产珠率",poise:"击溃力强化",critDamage:"暴击伤害",recovery:"后摇缩短",
    "1":"开","0":"关"};
  const materials={alloy:"锻材",scroll:"残卷",...Object.fromEntries(Object.entries(elements).map(([k,n])=>[k,n+"晶髓"]))};
  const columns=Object.fromEntries(C.keys.map(k=>[k,Object.fromEntries(C.schema[k].map(c=>[c.key,c]))]));
  function writable(kind,key){
    if(!Object.hasOwn(columns,kind)||!Object.hasOwn(columns[kind],key))return false;
    if(kind==="formulas")return key==="value";
    return !["id","hero","slot","area","ring"].includes(key);
  }
  function definition(kind,row,key){
    const col=columns[kind][key];
    return kind==="formulas"&&key==="value"?C.specs[row.id]:col;
  }
  function unit(kind,row,key){
    if(kind==="skills"){
      if(/^value\d$/.test(key))return row["effect"+key.at(-1)]==="return"?"颗":"%";
      if(key==="amount")return ({starter:"颗",burst:"颗",prism:"%",draw:"%"})[row.passive]||"";
      if(key==="shock"||key==="ignoreDefense")return "";
    }
    return definition(kind,row,key).unit;
  }
  function options(kind,row,key){
    if(kind==="skills"&&key==="elements")return C.palettes[row.hero];
    if(kind==="skills"&&key==="color")return ["none",...C.palettes[row.hero]];
    if(key==="ignoreDefense"||key==="shock")return ["0","1"];
    const values=columns[kind][key].check.values;
    return Array.isArray(values)?values:null;
  }
  function choice(key,value){
    if(key==="cost")return materials[value];
    if(/^trait\d$/.test(key)&&value==="magic")return "魔力";
    return terms[value]??value;
  }
  function show(kind,row,key,value=row[key]){
    if(kind==="skills"&&key==="cost")return value.split("+").map(e=>elements[e]??e).join("+");
    return options(kind,row,key)?choice(key,value):value;
  }
  function parse(kind,row,key,raw){
    if(!writable(kind,key))throw Error("不能修改标识列");
    const col=columns[kind][key],caption=(row.name||row.id)+" · "+col.title;
    let v=String(raw).trim();
    const list=options(kind,row,key);
    if(list){
      v=list.find(x=>x===v||choice(key,x)===v);
      if(v==null)throw Error(caption+" 可选 "+list.map(x=>choice(key,x)).join("、"));
    }
    if(kind==="skills"&&key==="cost"){
      const colors=C.palettes[row.hero];
      const parts=v.replace(/\s+/g,"").split(/[+＋]/).map(x=>colors.find(c=>x===c||x===elements[c]));
      if(parts.some(c=>!c)||parts.length>4)throw Error(caption+" 需要 1–4 颗"+colors.map(x=>elements[x]).join("、")+"珠，用 + 连接");
      v=parts.join("+");
    }
    if(["%","百分点","攻速%"].includes(unit(kind,row,key)))v=v.replace(/[%％]$/,"").trim();
    const value=C.decode(definition(kind,row,key).check,v,caption);
    return String(value);
  }
  // Preserve column order, BOM, line endings, custom formula captions and
  // unchanged cell text. The editor operates on the current four-table schema.
  function sheet(kind,source){
    const [header,...data]=C.csv(source),fields=C.normalizeHeader(kind,header).map(n=>C.schema[kind].find(c=>c.label===n)?.key);
    if(new Set(fields).size!==C.schema[kind].length||fields.includes(undefined)||fields.length!==C.schema[kind].length)
      throw Error(labels[kind]+"表的列不完整，请先用配置表导出当前版本");
    const rows=data.map(values=>Object.fromEntries(fields.map((k,i)=>[k,values[i]])));
    const index=new Map(rows.map(row=>[row.id,row]));
    const eol=source.includes("\r\n")?"\r\n":"\n";
    const quote=x=>/[",\r\n]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x;
    function csv(){
      const lines=[header,...rows.map(r=>fields.map(key=>r[key]))];
      return (source.startsWith("\uFEFF")?"\uFEFF":"")+lines.map(row=>row.map(quote).join(",")).join(eol)+(/\n$/.test(source)?eol:"");
    }
    return {rows,index,csv};
  }
  function create(sources){
    const data=Object.fromEntries(C.keys.map(k=>[k,sheet(k,sources[k])]));
    const past=[],future=[],changes=new Map();
    const row=(kind,id)=>data[kind]?.index.get(id);
    function put(batch){
      for(const item of batch){
        const {kind,id,key,value,before}=item,ref=[kind,id,key].join("/");
        const original=changes.get(ref)?.before??before;
        row(kind,id)[key]=value;
        if(value===original)changes.delete(ref);
        else changes.set(ref,{kind,id,key,value,before:original});
      }
    }
    function update(entries){
      // Check the whole clipboard before writing even the first cell.
      const batch=[];
      for(const {kind,id,key,value} of entries){
        if(!writable(kind,key)||!row(kind,id))throw Error("未知或只读的单元格");
        const r=row(kind,id),v=parse(kind,r,key,value);
        if(v!==r[key])batch.push({kind,id,key,value:v,before:r[key]});
      }
      if(!batch.length)return false;
      put(batch);past.push(batch);future.length=0;
      return true;
    }
    function undo(){
      const b=past.pop();if(!b)return;
      put(b.slice().reverse().map(x=>({...x,before:x.value,value:x.before})));future.push(b);
    }
    function redo(){
      const b=future.pop();if(!b)return;
      put(b);past.push(b);
    }
    function files(){
      const out={};
      for(const {kind} of changes.values())out[kind]??=data[kind].csv();
      return out;
    }
    function markSaved(){past.length=0;future.length=0;changes.clear();}
    return {data,row,changes,update,undo,redo,get canUndo(){return past.length>0;},get canRedo(){return future.length>0;},files,markSaved};
  }
  // Use an explicit, human-readable clipboard format. No clipboard reads on
  // page load. A stale or partially incompatible patch is never half-applied.
  const patchHeader="配表\tID\t名称\t字段\t原值\t新值";
  function diff(model,original){
    const list=[];
    for(const kind of C.keys)for(const row of model.data[kind].rows){
      const initial=original.row(kind,row.id);
      if(!initial)continue;
      for(const [key,value] of Object.entries(row)){
        if(writable(kind,key)&&value!==initial[key])list.push({kind,id:row.id,key,before:initial[key],value});
      }
    }
    return list;
  }
  function copyText(model,changes){
    const lines=Array.from(changes,({kind,id,key,before,value})=>{
      const row=model.row(kind,id);
      return [labels[kind],id,row.name,columns[kind][key].heading,show(kind,row,key,before),show(kind,row,key,value)].join("\t");
    });
    return [patchHeader,...lines].join("\n");
  }
  function pasteText(model,text){
    const [header,...lines]=text.replace(/\r\n?/g,"\n").trimEnd().split("\n");
    if(header!==patchHeader)return null;
    const entries=[],seen=new Set();
    for(const line of lines){
      const fields=line.split("\t"),[label,id,,heading,before,value]=fields;
      const kind=C.keys.find(k=>labels[k]===label);
      const key=kind&&C.schema[kind].find(c=>c.heading===heading)?.key;
      if(fields.length!==6||!kind||!writable(kind,key)||!model.row(kind,id))throw Error("改动清单中有无法识别的字段或 ID");
      const ref=[kind,id,key].join("/"),row=model.row(kind,id);
      if(seen.has(ref))throw Error("清单中有重复改动 · "+id+" "+heading);
      seen.add(ref);
      if(parse(kind,row,key,value)===row[key])continue;
      if(parse(kind,row,key,before)!==row[key])throw Error(row.name+" · "+heading+" 已经改变，整批未粘贴");
      entries.push({kind,id,key,value});
    }
    model.update(entries);
    return entries.length;
  }
  return {diff,copyText,pasteText,labels,heroes,elements,columns,writable,definition,unit,options,choice,show,parse,create};
})();
