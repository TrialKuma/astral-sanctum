"use strict";
globalThis.CoastGrid=(()=>{
  const S=CoastSheet,C=CoastTables;
  // A view only names fields in the shared codec. Repeated fields (e.g. the
  // range shown on two tabs) edit one record without a shadow data source.
  const views={
    skills:[
      ["常用",["Lv1 面板","baseDamage breakPower"],["元素","cost elements"],["施法","range hits delay recovery"]],
      ["范围与弹道",["指示器","shape range radius width angle"],["弹道","speed hits interval"]],
      ["施法时序",["动作","delay recovery"],["命中","hits interval duration"],["元素","heat"]],
      ["攻击",["面板","baseDamage breakPower type stars"],["判定与加成","ignoreDefense shock brokenBonus haste"]],
      ["控制",["位移","push pull"],["附加状态","status statusTime slowSpeed"],["场地","duration"]],
      ["觉醒",["等级","maxLevel"],["觉醒 #","effect# value# level# casts#"]],
      ["珠子被动",["常驻","passive color amount"],["首槽附带","bonus bonusCount"]],
      ["名称与说明",["技能","name description"]]
    ],
    weapons:[
      ["常用",["角色系数","mult breakScale magic"],["普攻","range interval windup boltSpeed pierceCount"]],
      ["出手与命中",["出手","type interval windup hitStop"],["弹道","range boltSpeed pierceCount dye"]],
      ["星级与改造",["暴击星","crit critMax"],["防御星","defense defenseMax"],["迅捷星","speed speedMax"],["每次改造","cost costQty"]],
      ["词条",["词条 #","trait# start# step# max#"]],
      ["名称与说明",["武器","name description"]]
    ],
    monsters:[
      ["常用",["生存","hp poise"],["输出","power heavyMult interval"],["属性与编组","element formation count"]],
      ["编组与属性",["地图","area ring"],["编组","formation count"],["生存","element hp poise"]],
      ["出手与击溃",["普攻","power interval windup"],["重击","heavyMult heavyCd warning"],["破绽","poise breakWindow"]],
      ["名称与位置",["地图","area ring"],["目标","name"]]
    ],
    formulas:["全部","战斗与星级","暴击与闪避","格挡与抗性","每日刷新","养成与掉落","探索"].map(n=>[n,["参数","value unit bounds id"]])
  };
  const kinds=Object.keys(views);
  const group=id=>{
    if(/^(crit|evasion|super)/.test(id))return 2;
    if(/^(block|resist|swift)/.test(id))return 3;
    if(/Daily$|Wait$|^resetHour$/.test(id))return 4;
    if(/^(scroll|core|elite|lord|metal)/.test(id))return 5;
    if(/^(beacon|travel|pickup|forge)/.test(id))return 6;
    return 1;
  };
  const heading={skills:"技能名称",weapons:"武器名称",monsters:"怪物名称",formulas:"参数名称"};
  const units={m:"米",s:"秒",ms:"毫秒","m/s":"米/秒","°":"度"};
  const hints={
    cost:"选用角色可用元素，用 + 连接",mult:"填 100 表示普攻使用角色攻击力的 100%",breakScale:"填 100 表示普攻使用角色击溃力的 100%",
    magic:"填 35 表示魔力加成 +35%",heavyMult:"未配置重击填 0",pierceCount:"包括主目标",count:"独行 1 只，混编 3–4 只，群怪窝 4–6 只",
    baseDamage:"Lv1 技能伤害",breakPower:"Lv1 技能击溃力",hits:"超过 1 段时，段间隔至少 0.05 秒",
    speed:"直线弹道至少 1 米/秒",statusTime:"无状态时填 0",slowSpeed:"减速后的移速，非减速填 0",radius:"圆形与自身技能至少 0.1 米"
  };
  function layout(kind,tab,stage){
    const groups=views[kind][tab].slice(1).map(([label,keys])=>({
      label:label.replace("#",stage),fields:keys.replaceAll("#",stage).split(" ")
    }));
    return {groups,fields:groups.flatMap(x=>x.fields)};
  }
  const range=check=>Array.isArray(check)?check[0]+" ~ "+check[1]+(check[2]?" · 整数":""):check.limit?"最多 "+check.limit+" 字":"";
  const esc=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const button=(key,text,title="")=>'<button type="button" data-cmd="'+key+'" title="'+esc(title||text)+'">'+text+'</button>';
  const glyph=(name)=>{
    const paths={undo:'M9 5 3 11l6 6M4 11h10a6 6 0 0 1 6 6v2',redo:'m15 5 6 6-6 6m5-6H10a6 6 0 0 0-6 6v2',
      search:'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',close:'M6 6l12 12M6 18 18 6',
      save:'M5 3h12l4 4v14H3V3h2Zm3 0v6h8V3M7 21v-7h10v7',
      grid:'M3 4h18v16H3zM3 10h18M3 15h18M10 4v16'};
    return '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[name]+'"/></svg>';
  };
  function mount(root,{sources,original,save,writeProject,close,refresh,initial,remember}){
    let book=S.create(sources),kind=initial?.kind||"skills",saving=false,pending=null;
    const state=initial?.state||Object.fromEntries(kinds.map(k=>[k,{tab:k==="formulas"?1:0,stage:1,filter:"",text:"",top:0}]));
    let rows=[],fields=[],found=[],noticeTimer;
    const by=q=>root.querySelector(q);
    const cmd=name=>by('[data-cmd="'+name+'"]');
    const local=!!refresh,canWrite=!local&&typeof writeProject==="function";
    // book.changes follows the live page. A temporary save must not advance
    // the project snapshot, including when a previously applied grid reopens.
    let baseline=local?null:S.create(original||sources),project=[],items=[];
    const writeHint=canWrite?"同步项目表格，并在本页生效":"当前地址不能写表，可复制试调到本地配表工具。";
    const saveButtons=(head=false)=>
      button("save",(head&&local?glyph("save"):"")+'<span>'+(local?"保存并同步":"临时保存")+'</span>',
        (local?"保存并同步":"仅在本页生效，刷新后恢复")+" Ctrl+S")+
      (local?"":button("write","写表保存",writeHint));
    root.dataset.mode=local?"local":canWrite?"project":"trial";
    root.innerHTML='<div class="sg-head"><div class="sg-title">'+glyph("grid")+'配表</div>'+
      '<nav class="sg-tabs" aria-label="配置表">'+kinds.map((k,i)=>button("sheet-"+k,S.labels[k]+'<small>'+book.data[k].rows.length+'</small>',S.labels[k]+" · Alt+"+(i+1))).join("")+'</nav>'+
      '<div class="sg-actions"><span class="sg-mode">'+(local?"本地项目":canWrite?"项目配表":"仅本页")+'</span>'+
      button("undo",glyph("undo"),"撤销 Ctrl+Z")+button("redo",glyph("redo"),"重做 Ctrl+Y")+
      button("carry","复制试调","复制全部试调差异，到本地配表工具按 Ctrl+V")+button("changes","改动 0","查看改动")+saveButtons(true)+
      (close?button("close",glyph("close"),"关闭 Esc"):"")+'</div></div>'+
      '<div class="sg-bar"><nav class="sg-views" aria-label="字段分组"></nav><div class="sg-tools"><select aria-label="筛选" data-filter></select>'+
      '<label class="sg-search">'+glyph("search")+'<input aria-label="查找名字、ID、表头" type="search" autocomplete="off" placeholder="搜名称、ID 或表头"><kbd>Ctrl K</kbd></label></div></div>'+
      '<div class="sg-scroll"><table><thead></thead><tbody></tbody></table><div class="sg-empty" hidden></div></div>'+
      '<div class="sg-foot"><span class="sg-count"></span><span class="sg-tip"></span>'+
      (local?"":'<span class="sg-scope">'+(canWrite?"临时保存仅本页生效 · 写表保存同步项目":"写表不可用 · 可复制试调到本地配表工具")+'</span>')+
      '<span class="sg-keys"><kbd>Tab</kbd> 横移　<kbd>Enter</kbd> 向下　<kbd>Ctrl S</kbd> '+(local?"保存":"临时保存")+'</span></div>'+
      '<div class="sg-message" role="status" hidden></div><div class="sg-mask" hidden><section class="sg-review" aria-label="改动清单" role="dialog" aria-modal="true"></section></div>';
    const scroll=by(".sg-scroll"),filter=by("[data-filter]"),find=by(".sg-search input"),mask=by(".sg-mask"),review=by(".sg-review");
    const message=by(".sg-message");
    function notify(text="",bad=false){
      clearTimeout(noticeTimer);message.hidden=!text;message.textContent=text;
      message.classList.toggle("sg-error",bad);
      if(text)noticeTimer=setTimeout(()=>message.hidden=true,bad?8000:3300);
    }
    function status(){
      if(!pending){
        const edits=Array.from(book.changes.values());
        project=local?edits:S.diff(book,baseline);
        // Restoring an applied trial to its original value is a page edit
        // even though that cell no longer needs to be written to the project.
        items=local?edits:project.concat(edits.filter(c=>baseline.row(c.kind,c.id)?.[c.key]===c.value));
      }
      cmd("undo").disabled=!book.canUndo;
      cmd("redo").disabled=!book.canRedo;
      cmd("changes").textContent="改动 "+items.length;
      cmd("changes").disabled=!items.length&&!pending;
      cmd("carry").hidden=local;
      cmd("carry").disabled=!project.length&&!pending;
      for(const el of root.querySelectorAll('[data-cmd="save"]'))el.disabled=saving||(!book.changes.size&&!pending);
      for(const el of root.querySelectorAll('[data-cmd="write"]'))el.disabled=saving||!canWrite||(!project.length&&!pending);
      const touched=new Set(items.map(c=>c.kind));
      for(const k of kinds)cmd("sheet-"+k).classList.toggle("sg-dirty",touched.has(k));
      by(".sg-count").textContent=rows.length+" / "+book.data[kind].rows.length+" 行";
    }
    function title(key){
      if(key==="bounds")return "可填范围";
      if(kind==="formulas")return {value:"生效值",unit:"单位",id:"参数 ID"}[key];
      const c=S.columns[kind][key];
      return c.title;
    }
    function head(key){
      const c=S.columns[kind][key],unit=c?.unit;
      const badge=unit&&!unit.startsWith("0关")?'<small>'+esc(units[unit]||unit)+'</small>':"";
      return '<th scope="col" data-key="'+key+'" title="'+esc(c?.heading||title(key))+'">'+title(key)+badge+'</th>';
    }
    function cell(r,key){
      if(key==="bounds")return '<td class="sg-meta">'+range(C.specs[r.id].check)+'</td>';
      if(!S.writable(kind,key))return '<td class="sg-meta">'+esc(r[key])+'</td>';
      const list=S.options(kind,r,key),spec=S.definition(kind,r,key),numeric=Array.isArray(spec.check);
      const unit=S.unit(kind,r,key);
      const suffix=unit&&unit!==S.columns[kind][key].unit&&kind!=="formulas";
      const attrs=' data-key="'+key+'" aria-label="'+esc(r.name+" "+title(key))+'"';
      const changed=book.changes.get([kind,r.id,key].join("/"));
      const field=key==="description"?'<textarea rows="1" spellcheck="false"'+attrs+'>'+esc(r[key])+'</textarea>':
        list?'<select'+attrs+'>'+list.map(v=>'<option value="'+esc(v)+'"'+(v===r[key]?" selected":"")+'>'+esc(S.choice(key,v))+'</option>').join("")+'</select>':
        '<input'+attrs+' value="'+esc(S.show(kind,r,key))+'" autocomplete="off" spellcheck="false"'+(numeric?' inputmode="decimal"':'')+'>';
      return '<td data-field="'+key+'" class="'+(numeric?"sg-num ":"")+(changed?"sg-edited ":"")+(suffix?"sg-suffix ":"")+'"'+(changed?' title="原值 '+esc(S.show(kind,r,key,changed.before))+'"':"")+'>'+field+(suffix?'<small>'+esc(unit)+'</small>':"")+'</td>';
    }
    function first(r){
      const id=kind==="formulas"?"":'<span class="sg-id" data-hero="'+(r.hero||"")+'">'+esc(r.id)+'</span>';
      if(fields.includes("name"))return '<th scope="row">'+(r.hero?id+esc(S.heroes[r.hero]):esc(r.id))+'</th>';
      const location=r.hero?S.heroes[r.hero]:kind==="formulas"?views.formulas[group(r.id)][0]:r.area+" · "+r.ring;
      return '<th scope="row" title="'+esc(location+" · "+r.id+" · "+r.name)+'">'+
        (kind==="monsters"?'<span class="sg-name">'+esc(r.name)+'</span><small>'+esc(r.ring)+' · '+esc(r.id)+'</small>':id+'<span class="sg-name">'+esc(r.name)+'</span>')+'</th>';
    }
    function filterRows(){
      const {text,filter,tab}=state[kind],term=text.trim().toLowerCase();
      return book.data[kind].rows.filter(r=>{
        if(filter&&filter!==(r.hero||r.area))return false;
        if(kind==="formulas"&&tab&&group(r.id)!==tab)return false;
        return !term||[r.id,r.name,r.area,r.ring,S.heroes[r.hero],S.elements[r.element||r.elements],r.formation&&S.choice("formation",r.formation)].filter(Boolean).join(" ").toLowerCase().includes(term);
      });
    }
    function matches(){
      const query=state[kind].text.trim().toLowerCase();
      if(!query)return [];
      const results=[];
      for(const k of [kind,...kinds.filter(k=>k!==kind)]){
        for(const c of C.schema[k]){
          if(!S.writable(k,c.key)||![c.heading,c.key,c.label].some(t=>t.toLowerCase().includes(query)))continue;
          const stage=Number(c.key.match(/\d$/)?.[0])||1;
          const tab=views[k].findIndex((_,i)=>layout(k,i,stage).fields.includes(c.key));
          if(tab>=0)results.push({kind:k,tab,stage,key:c.key,caption:c.heading});
        }
        if(k!==kind||state[kind].filter||state[kind].tab&&k==="formulas")for(const r of book.data[k].rows){
          if((r.id+" "+r.name).toLowerCase().includes(query))results.push({kind:k,tab:k==="formulas"?group(r.id):0,stage:1,id:r.id,caption:r.name+" · "+r.id});
        }
      }
      return results.slice(0,20);
    }
    function renderTable(keep=false){
      const x=keep?scroll.scrollLeft:0,y=keep?scroll.scrollTop:state[kind].top;
      rows=filterRows();
      const {tab,stage}=state[kind],lay=layout(kind,tab,stage);
      fields=lay.fields;
      root.dataset.sheet=kind;
      by("thead").innerHTML='<tr><th scope="col" rowspan="2">'+(fields.includes("name")?(kind==="monsters"?"怪物 ID":"ID / 角色"):heading[kind])+'</th>'+
        lay.groups.map((g,i)=>'<th scope="colgroup" colspan="'+g.fields.length+'" data-band="'+i+'">'+g.label+'</th>').join("")+
        '</tr><tr>'+fields.map(head).join("")+'</tr>';
      by("tbody").innerHTML=rows.map((r,i)=>{
        const prev=rows[i-1],divider=prev&&(r.hero!==prev.hero||r.area!==prev.area||kind==="formulas"&&group(r.id)!==group(prev.id));
        return '<tr data-id="'+esc(r.id)+'"'+(divider?' class="sg-divider"':"")+'>'+first(r)+fields.map(key=>cell(r,key)).join("")+'</tr>';
      }).join("");
      found=rows.length?[]:matches();
      const empty=by(".sg-empty");
      empty.hidden=!!rows.length;
      empty.innerHTML=found.length?"<strong>匹配的字段和记录</strong>"+found.map((x,i)=>button("match-"+i,S.labels[x.kind]+" / "+views[x.kind][x.tab][0]+"　"+esc(x.caption),"定位到此处")).join(""):"没有匹配的记录　"+button("clear","清空筛选");
      by(".sg-tip").textContent=local?"保存时自动同步，可用 Ctrl+V 粘贴 GM 试调。":"临时改动在刷新后恢复。";
      status();
      scroll.scrollTo(x,y);
    }
    function render(){
      const cur=state[kind];
      for(const k of kinds)cmd("sheet-"+k).setAttribute("aria-pressed",String(k===kind));
      const count=views[kind][cur.tab][0]==="觉醒"?3:views[kind][cur.tab][0]==="词条"?4:0;
      cur.stage=Math.min(cur.stage,count||1);
      by(".sg-views").innerHTML=views[kind].map(([label],i)=>button("tab-"+i,label)).join("")+
        (count?'<div class="sg-stage">'+Array.from({length:count},(_,i)=>button("stage-"+(i+1),String(i+1),"第 "+(i+1)+" 组")).join("")+"</div>":"");
      cmd("tab-"+cur.tab).setAttribute("aria-pressed","true");
      cmd("stage-"+cur.stage)?.setAttribute("aria-pressed","true");
      const area=kind==="monsters";
      const choices=area?Array.from(new Set(book.data[kind].rows.map(r=>r.area))).map(v=>[v,v]):Object.entries(S.heroes);
      filter.hidden=kind==="formulas";
      filter.innerHTML='<option value="">'+(area?"全部区域":"全部角色")+'</option>'+choices.map(([v,label])=>'<option value="'+esc(v)+'">'+esc(label)+'</option>').join("");
      filter.value=cur.filter;
      find.value=cur.text;
      renderTable();
    }
    const ref=el=>({kind,id:el.closest("tr").dataset.id,key:el.dataset.key});
    const isCell=el=>el?.matches?.("td input[data-key],td select[data-key],td textarea[data-key]");
    const locate=(id,key)=>by('tbody tr[data-id="'+CSS.escape(id)+'"] [data-key="'+key+'"]');
    function focusCell(el){
      if(!el)return;
      el.focus({preventScroll:true});el.select?.();
      const rect=el.getBoundingClientRect(),panel=scroll.getBoundingClientRect(),sticky=by("thead th").getBoundingClientRect();
      if(rect.top<sticky.bottom)scroll.scrollTop-=sticky.bottom-rect.top+2;
      if(rect.bottom>panel.bottom-14)scroll.scrollTop+=rect.bottom-panel.bottom+16;
      if(rect.left<sticky.right)scroll.scrollLeft-=sticky.right-rect.left+2;
      if(rect.right>panel.right-14)scroll.scrollLeft+=rect.right-panel.right+16;
    }
    function navigate(target){
      const {id,key,kind:k}=target;
      let {stage,tab}=target;
      stage??=Number(key?.match(/\d$/)?.[0])||1;
      if(k==="skills"&&key==="interval")tab??=2;
      tab??=views[k].findIndex((_,i)=>layout(k,i,stage).fields.includes(key));
      state[kind].top=scroll.scrollTop;
      if(found.length)state[kind].text="";
      kind=k;
      Object.assign(state[k],{tab:Math.max(0,tab),stage,filter:"",text:"",top:0});
      render();
      const rowId=id||rows[0]?.id;
      const el=locate(rowId,key||fields.find(f=>S.writable(k,f)));
      focusCell(el);
    }
    function tip(el){
      const {id,key}=ref(el),r=book.row(kind,id),d=S.definition(kind,r,key);
      const context=key==="cost"&&kind==="skills"?C.palettes[r.hero].map(x=>S.elements[x]).join(" / ")+"，用 + 连接":hints[key];
      const before=book.changes.get([kind,id,key].join("/"))?.before;
      const u=S.unit(kind,r,key);
      by(".sg-tip").textContent=[r.name,title(key)+(u?" ("+(units[u]||u)+")":""),before!=null?"原值 "+S.show(kind,r,key,before):"",range(d.check),context].filter(Boolean).join("　");
    }
    function commit(){
      if(!pending)return true;
      const el=pending,edit=ref(el),{id,key}=edit,r=book.row(kind,id);
      try{
        const changed=book.update([{...edit,value:el.value}]);
        el.value=el.tagName==="SELECT"?r[key]:S.show(kind,r,key);
        pending=null;
        el.removeAttribute("aria-invalid");
        if(changed){
          const tr=el.closest("tr"),td=el.closest("td");
          const dirty=book.changes.get([kind,id,key].join("/"));
          td.classList.toggle("sg-edited",!!dirty);
          td.title=dirty?"原值 "+S.show(kind,r,key,dirty.before):"";
          if(key==="name")tr.querySelector("th").outerHTML=first(r);
          const other=key==="passive"?"amount":key.startsWith("effect")?"value"+key.at(-1):null;
          if(other)tr.querySelector('[data-field="'+other+'"]').outerHTML=cell(r,other);
        }
        notify();tip(el);status();return true;
      }catch(e){
        el.setAttribute("aria-invalid","true");
        notify(e.message+"。按 Esc 可还原此格。",true);
        return false;
      }
    }
    function resetEdit(){
      const el=pending;
      if(!el)return;
      const {id,key}=ref(el),row=book.row(kind,id);
      el.value=el.tagName==="SELECT"?row[key]:S.show(kind,row,key);
      pending=null;el.removeAttribute("aria-invalid");notify();status();focusCell(el);
    }
    function move(el,horizontal,delta){
      const editable=fields.filter(k=>S.writable(kind,k));
      const {id,key}=ref(el);
      let x=editable.indexOf(key),y=rows.findIndex(r=>r.id===id);
      if(horizontal){
        x+=delta;
        if(x===editable.length){x=0;y++;}
        if(x<0){x=editable.length-1;y--;}
      }else y+=delta;
      if(y>=0&&y<rows.length)focusCell(locate(rows[y].id,editable[x]));
      else if(horizontal)find.focus();
    }
    async function copyChanges(list){
      if(!list.length)return;
      const text=S.copyText(book,list);
      try{
        await navigator.clipboard.writeText(text);
        notify("已复制 "+list.length+" 格。可到本地配表页按 Ctrl+V 预览。");
      }catch{
        const area=document.createElement("textarea");
        area.className="sg-copy";area.readOnly=true;area.value=text;root.append(area);area.select();
        notify("请按 Ctrl+C 复制，点击其他位置返回。");
        area.addEventListener("blur",()=>area.remove(),{once:true});
      }
    }
    function paste(e){
      if(!mask.hidden||saving)return;
      const text=e.clipboardData.getData("text/plain").replace(/\r\n?/g,"\n").replace(/\n$/,"");
      if(text.startsWith("配表\tID\t")){
        e.preventDefault();
        if(!commit())return;
        try{
          const n=S.pasteText(book,text);
          if(n==null)throw Error("请复制完整改动清单");
          if(!n){notify("清单里的数值已经一致");return;}
          renderTable(true);reviewChanges();
          notify("已带入 "+n+" 格。"+(local?"保存前不会写入项目。":"应用前不会修改战斗。"));
        }catch(err){notify(err.message,true);}
        return;
      }
      if(!isCell(e.target))return;
      if(!text.includes("\n")&&!text.includes("\t")&&e.target.tagName!=="SELECT")return;
      e.preventDefault();
      if(!commit())return;
      const {id,key}=ref(e.target),y=rows.findIndex(r=>r.id===id),x=fields.indexOf(key);
      const entries=[],block=text.split("\n").map(s=>s.split("\t"));
      try{
        if(block.some(line=>line.length!==block[0].length)||y+block.length>rows.length||x+block[0].length>fields.length)throw Error("粘贴区域超出当前表格，或每行列数不同");
        for(const [i,line] of block.entries())for(const [j,value] of line.entries()){
          entries.push({kind,id:rows[y+i].id,key:fields[x+j],value});
        }
        book.update(entries);renderTable(true);focusCell(locate(id,key));notify("已粘贴 "+entries.length+" 格，可整批撤销");
      }catch(err){notify(err.message+"，整批未粘贴",true);}
    }
    function revise(direction){
      if(direction==="undo"&&pending){resetEdit();return;}
      if(!commit())return;
      const el=document.activeElement,active=isCell(el)&&ref(el);
      book[direction]();renderTable(true);
      if(active)focusCell(locate(active.id,active.key));
      notify();
    }
    function reviewChanges(){
      if(!items.length)return;
      const scope=!project.length?"已与项目原值一致。临时保存后，本页也会恢复。":
        canWrite?"写表保存会同步项目并生效，共 "+project.length+" 格。":writeHint;
      review.innerHTML='<header><strong>'+(local?"待保存的改动":"改动清单")+' · '+items.length+' 格</strong>'+button("dismiss",glyph("close"),"关闭")+'</header><div class="sg-list">'+
        items.map(({kind:k,id,key,before,value},i)=>{
          const r=book.row(k,id),c=S.columns[k][key];
          const reverting=i>=project.length;
          const label=reverting?"待恢复本页":book.changes.has([k,id,key].join("/"))?"待生效":"仅本页生效";
          return '<div><button type="button" data-cmd="go-'+i+'"><small>'+S.labels[k]+" · "+esc(id)+"　"+esc(c.heading)+
            (local?"":"　<em>"+label+"</em>")+'</small><b>'+esc(r.name)+'</b><span><del>'+esc(S.show(k,r,key,before))+'</del> → '+esc(S.show(k,r,key,value))+'</span></button>'+
            button("revert-"+i,reverting?"撤回":"还原",reverting?"保留本页试调":"还原这一格")+"</div>";
        }).join("")+'</div><footer>'+
        (local?"":'<small>'+scope+'</small>')+
        button("dismiss","继续编辑")+button("copy","复制清单")+saveButtons()+'</footer>';
      cmd("copy").disabled=!project.length;
      status();
      mask.hidden=false;cmd("dismiss").focus();
    }
    let reconcile=null;
    function dismiss(){mask.hidden=true;review.replaceChildren();reconcile=null;}
    function rebase(fresh){
      const next=S.create(fresh.sources),keep=[],conflicts=[];
      for(const change of book.changes.values()){
        const {kind:k,id,key,value,before}=change,r=next.row(k,id);
        if(!r)throw Error("磁盘已删除 "+id+"，无法自动合并。原改动仍保留。");
        if(r[key]===value)continue;
        if(r[key]!==before)conflicts.push(change);
        else keep.push(change);
      }
      function accept(mine){
        next.update([...keep,...mine]);
        dismiss();
        book=next;fresh.accept();renderTable(true);
        if(book.changes.size)reviewChanges();
        notify(book.changes.size?"已保留磁盘上的其他改动。核对后再保存。":"本页与磁盘已一致。");
      }
      if(!conflicts.length){accept([]);return;}
      review.innerHTML='<header><strong>两边都改过 · '+conflicts.length+' 格</strong>'+button("dismiss",glyph("close"),"取消")+'</header>'+
        '<div class="sg-list sg-conflicts">'+conflicts.map(({kind:k,id,key,before,value},i)=>{
          const r=next.row(k,id),show=v=>esc(S.show(k,r,key,v));
          return '<div><b>'+esc(r.name)+' · '+esc(S.columns[k][key].heading)+'</b>'+
            '<small>'+esc(id)+'　原值 '+show(before)+'</small>'+
            '<div>'+button("mine-"+i,"本页　"+show(value),"保留本页的修改")+button("disk-"+i,"磁盘　"+show(r[key]),"使用磁盘上的修改")+'</div></div>';
        }).join("")+'</div><footer>'+button("dismiss","取消")+button("merge","核对合并结果")+'</footer>';
      const selected=new Map();
      cmd("merge").disabled=true;
      reconcile=(where,i)=>{
        if(where==="merge"){
          if(selected.size===conflicts.length){
            try{accept(conflicts.filter((_,j)=>selected.get(j)==="mine"));}
            catch(e){notify(e.message,true);}
          }
          return;
        }
        selected.set(i,where);
        for(const k of ["mine","disk"])cmd(k+"-"+i).setAttribute("aria-pressed",String(k===where));
        cmd("merge").disabled=selected.size!==conflicts.length;
      };
      mask.hidden=false;notify();cmd("dismiss").focus();
    }
    function orphan(e){
      if(saving||book.changes.size||pending){e.preventDefault();e.returnValue="";}
    }
    function mayClose(){
      return !(pending||book.changes.size)||window.confirm("有尚未应用的改动。放弃改动并关闭？");
    }
    function cleanup(){
      clearTimeout(noticeTimer);
      window.removeEventListener("beforeunload",orphan);
      controller.abort();
      state[kind].top=scroll.scrollTop;
      remember?.({kind,state});
    }
    async function submit(write=false){
      if(!commit()){focusCell(pending);return;}
      if(saving||write&&!canWrite)return;
      const changes=write?S.diff(book,baseline):Array.from(book.changes.values());
      if(!changes.length)return;
      const active=document.activeElement,cell=isCell(active)&&ref(active);
      dismiss();
      try{
        saving=true;root.inert=true;status();
        const files=book.files();
        let result;
        if(write){
          // Include previously applied tables, plus any pending page-only
          // reversions. Only the patch carries permission to write cells.
          for(const {kind:k} of changes)files[k]??=book.data[k].csv();
          const next=S.create(Object.fromEntries(C.keys.map(k=>[k,files[k]??book.data[k].csv()])));
          notify("正在写入项目…");
          result=await writeProject({files,changes});
          baseline=next;
        }else result=await save({files,changes});
        book.markSaved();
        renderTable(true);
        notify(result||(write?"已写入项目并在本页生效":"已应用"));
      }catch(e){
        if(e.status===409&&local){
          try{
            const fresh=await refresh();
            root.inert=false;
            rebase(fresh);
          }catch(err){notify(err.message,true);}
        }else{
          if(e.cell&&S.writable(e.cell.kind,e.cell.key)&&book.row(e.cell.kind,e.cell.id)){
            const {id,key}=e.cell;
            root.inert=false;
            if(kind===e.cell.kind&&locate(id,key))focusCell(locate(id,key));
            else navigate(e.cell);
            locate(id,key)?.setAttribute("aria-invalid","true");
          }
          notify(e.message||"保存失败，改动仍保留",true);
        }
      }finally{
        saving=false;root.inert=false;status();
        if(!local&&!root.contains(document.activeElement)){
          const target=cell&&locate(cell.id,cell.key);
          (target||cmd("sheet-"+kind)).focus({preventScroll:true});
        }
      }
    }
    function act(action){
      if(!action||saving)return;
      if(action==="dismiss"){dismiss();return;}
      if(reconcile){
        const [which,index]=action.split("-");
        if(["mine","disk","merge"].includes(which))reconcile(which,Number(index));
        return;
      }
      if(action==="close"){if(close&&mayClose())close();return;}
      if(action==="undo"||action==="redo"){revise(action);return;}
      if(!commit()){focusCell(pending);return;}
      if(action==="carry"||action==="copy"){copyChanges(project);return;}
      const [type,num]=action.split("-");
      if(type==="sheet"){
        state[kind].top=scroll.scrollTop;kind=num;render();
      }else if(type==="tab"||type==="stage"){
        state[kind][type]=Number(num);
        render();
        by(".sg-views [aria-pressed=true]")?.scrollIntoView({block:"nearest",inline:"nearest"});
      }else if(type==="match")navigate(found[Number(num)]);
      else if(action==="clear"){Object.assign(state[kind],{filter:"",text:"",top:0});render();}
      else if(type==="go"||type==="revert"){
        const item=items[Number(num)];
        dismiss();
        if(type==="go")navigate(item);
        else{
          book.update([{...item,value:item.before}]);renderTable(true);
          if(items.length)reviewChanges();
        }
      }else if(action==="save")submit();
      else if(action==="write")submit(true);
      else if(action==="changes")reviewChanges();
    }
    function keydown(e){
      if(e.isComposing||saving)return;
      const mod=e.ctrlKey||e.metaKey,key=e.key.toLowerCase(),el=e.target;
      if(!mask.hidden){
        if(key==="escape"){e.preventDefault();dismiss();cmd("changes").focus();}
        else if(key==="tab"){
          const actions=Array.from(review.querySelectorAll("button:enabled"));
          if(e.shiftKey&&el===actions[0]){e.preventDefault();actions.at(-1).focus();}
          if(!e.shiftKey&&el===actions.at(-1)){e.preventDefault();actions[0].focus();}
        }else if(key==="s"&&mod){e.preventDefault();if(!reconcile)submit();}
        return;
      }
      if(key==="escape"){
        e.preventDefault();
        if(pending)resetEdit();
        else if(el===find&&find.value)act("clear");
        else if(close)act("close");
        else el.blur();
        return;
      }
      if(mod&&key==="s"){e.preventDefault();submit();return;}
      if(mod&&(key==="k"||key==="f")){e.preventDefault();find.focus();find.select();return;}
      if(mod&&["z","y"].includes(key)&&el!==find){
        e.preventDefault();revise(key==="y"||e.shiftKey?"redo":"undo");return;
      }
      if(e.altKey&&/^[1-4]$/.test(key)){e.preventDefault();act("sheet-"+kinds[Number(key)-1]);return;}
      if(el===find&&key==="enter"){
        e.preventDefault();
        if(found.length)navigate(found[0]);
        else if(rows.length)focusCell(locate(rows[0].id,fields.find(f=>S.writable(kind,f))));
        return;
      }
      if(!isCell(el)||mod||e.altKey)return;
      const arrows=el.tagName==="INPUT"&&["arrowup","arrowdown"].includes(key);
      if(arrows||key==="tab"||key==="enter"){
        e.preventDefault();
        if(commit())move(el,key==="tab",e.shiftKey||key==="arrowup"?-1:1);
        else focusCell(el);
      }
    }
    const controller=new AbortController();
    function on(type,handler){root.addEventListener(type,handler,{signal:controller.signal});}
    (local?document:root).addEventListener("keydown",keydown,{signal:controller.signal});
    (local?document:root).addEventListener("paste",paste,{signal:controller.signal});
    on("click",e=>{
      if(e.target===mask)dismiss();
      else act(e.target.closest("button")?.dataset.cmd);
    });
    on("focusin",e=>{
      if(!isCell(e.target))return;
      if(pending&&pending!==e.target&&!commit()){focusCell(pending);return;}
      tip(e.target);
      e.target.select?.();
    });
    on("focusout",e=>{if(pending===e.target)commit();});
    on("input",e=>{
      const el=e.target;
      if(el===find){
        if(!commit()){el.value=state[kind].text;focusCell(pending);return;}
        state[kind].text=find.value;state[kind].top=0;renderTable();return;
      }
      if(isCell(el)){
        pending=el;el.removeAttribute("aria-invalid");status();
      }
    });
    on("change",e=>{
      const el=e.target;
      if(el===filter){
        if(!commit()){el.value=state[kind].filter;focusCell(pending);return;}
        state[kind].filter=filter.value;state[kind].top=0;renderTable();
      }else if(isCell(el)&&el.tagName==="SELECT"){pending=el;commit();}
    });
    window.addEventListener("beforeunload",orphan);
    render();
    return {mayClose,cleanup,get saving(){return saving;},get reviewing(){return !mask.hidden;},dismiss};
  }

  async function local(root){
    async function request(path,options){
      const response=await fetch(path,options).catch(()=>{throw Error("配表服务已断开，请重新双击配表工具再保存。");});
      const result=await response.json();
      if(!response.ok)throw Object.assign(Error(result.error),{status:response.status,cell:result.cell});
      return result;
    }
    try{
      let {sources,revision}=await request("/tables");
      mount(root,{sources,
        async refresh(){
          const fresh=await request("/tables");
          return {sources:fresh.sources,accept(){revision=fresh.revision;}};
        },
        async save({changes}){
          const result=await request("/save",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({revision,changes})});
          revision=result.revision;
          return "已保存 "+changes.length+" 格并同步配置。刷新项目里的 index.html 即可试玩。";
        }
      });
    }catch(e){root.textContent=e.message;}
  }
  return {mount,local,views,layout};
})();
