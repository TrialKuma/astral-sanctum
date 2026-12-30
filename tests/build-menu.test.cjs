const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const vm=require("node:vm");

// Isolate the classic scripts and save state. Only dialog events and markup
// need a stand-in here. Equip, slot counts, recipes and progression run live.
function book(hero,kit="full"){
  function panel(){
    const events={};
    return {open:false,style:{setProperty(){}},dataset:{},classList:{add(){},remove(){}},
      setAttribute(){},focus(){},append(){},querySelector(){},querySelectorAll(){return [];},
      showModal(){this.open=true;},close(){this.open=false;},replaceChildren(){this.innerHTML="";},
      addEventListener(k,fn){events[k]=fn;},
      click(dataset){events.click({target:{closest:()=>({dataset})}});}
    };
  }
  const body=panel(),dialog=panel(),editButton=panel(),children=[];
  dialog.querySelector=s=>s==="#build-body"?body:s.includes("edit-deck")?editButton:{};
  dialog.append=(...els)=>children.push(...els);
  const env={URLSearchParams,location:{search:"?hero="+hero+"&kit="+kit},
    localStorage:{getItem(){},setItem(){},removeItem(){}},document:{write(){},createElement:panel},clearTimeout(){},setTimeout(){}};
  env.window=env;vm.createContext(env);
  const files=hero==="haart"
    ?["platform","config/tables-data","config/table-codec","world","region-entry","plorant","north-ebisdo","grande","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs"),"insignia","build"]
    :["platform","config/tables-data","config/table-codec","grande","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs"),"insignia","build"];
  for(const name of files){
    const file=join(__dirname,"..","coast",name+".js");
    vm.runInContext(readFileSync(file,"utf8"),env,{filename:file});
  }
  const game=vm.runInContext("Expedition.create()",env),order=Array.from(env.Rift.order);
  const ui=env.createBuildPanel({dialog,getGame:()=>game,show(){},close(){},
    orbPips:colors=>colors.map(c=>`<i class="pip ${c}"></i>`).join("")});
  ui.open("deck");
  return {ui,env,game,body,order,editButton,skills:env.Rift.skills,click:dialog.click,detail:children[0],popup:children[1]};
}
const pips=markup=>Array.from(markup.matchAll(/<i class="pip ([a-z]+)"><\/i>/g),m=>m[1]);

test("七种珠面和怪物、技能的元素标识共用同一图集坐标，克制箭头独立显示",()=>{
  const {env}=book("knibbs"),marks=env.GrandeInsignia;
  const css=readFileSync(join(__dirname,"..","coast/insignia.css"),"utf8");
  for(const [i,key] of ["fire","ice","wind","earth","dark","light","prism","none"].entries()){
    const card=marks.crest(key),target=marks.crest(key,true);
    assert.ok(card.includes('data-element="'+key+'"'));
    assert.ok(target.includes('data-element="'+key+'"'));
    assert.doesNotMatch(card,/<svg/);
    assert.equal((target.match(/<svg/g)||[]).length,1);
    assert.match(target,/class="affinity-arrow"/);
    const rule=css.split("\n").find(line=>line.includes("[data-element="+key+"]"));
    if(key!=="none")assert.ok(rule.includes(".pip"));
    assert.equal(parseInt(rule.split("--orb-cell:")[1],10),i);
  }
  assert.match(css,/\.sigil,\.pip:not\(\.empty\)[^}]+orb-faces\.webp/);
  assert.match(css,/\.pip,\.sigil,\.travelling-bead\{[^}]*800% 100%/);
  assert.doesNotMatch(css,/orb-neutral\.webp/);
  assert.equal(marks.crest("invalid"),marks.crest("none"));
  assert.equal(marks.elementName("light"),"光");
  assert.equal(marks.elementName("none"),"无属性");
});

test("全员技能卡名、详情与升级标题使用该技能的主元素珠面，耗珠按实际配方展示",()=>{
  for(const hero of ["knibbs","ric","haart"]){
    const {env,order,skills,body,detail,popup,click}=book(hero);
    const tiles=body.innerHTML.match(/<li class="bp-tile"[\s\S]*?<\/li>/g);
    for(const [n,i] of order.entries()){
      const sk=skills[i],face=env.GrandeInsignia.crest(sk.elements[0]);
      assert.ok(tiles[n].includes('class="bp-name">'+face),sk.name);
      click({card:String(i)});
      assert.ok(detail.innerHTML.includes('id="bp-card-heading">'+face+sk.name),sk.name);
      assert.deepEqual(pips(detail.innerHTML),Array.from(sk.cost));
      click({act:"upgrade"});
      assert.ok(popup.open&&popup.innerHTML.includes(face+sk.name),sk.name);
      click({act:"dismiss"});click({act:"back"});
    }
  }
});

test("三位角色和四地的每种属性收益都有同源图素，数字和单位与无障碍文本一致",()=>{
  const css=readFileSync(join(__dirname,"..","coast/insignia.css"),"utf8");
  const keys=new Set();
  for(const hero of ["knibbs","ric","haart"]){
    const {game,env,ui,body,click,popup}=book(hero);
    ui.open("gear");click({act:"stats"});
    for(const panel of [body,popup])assert.doesNotMatch(panel.innerHTML,/<dt>(?!<span class="stat-icon")/);
    for(const m of game.state.mobs){
      const {qty}=game.reward(m);
      if(!qty)continue;
      const parts=game.gainStats(m.site.loot,qty);
      assert.ok(parts.length,m.site.id);assert.equal(game.gainLabel(m.site.loot,qty),parts.map(x=>x.label+" "+x.value).join(" · "));
      for(const part of parts){
        keys.add(part.key);
        assert.ok(env.GrandeInsignia.attribute(part.key).includes('data-stat="'+part.key+'"'));
        assert.ok(css.includes('[data-stat="'+part.key+'"]'));
      }
    }
  }
  for(const key of ["attack","hp","magic","regen","poise","crit"])assert.ok(keys.has(key),key);
});
test("卡册和出战槽共用缩图，打开详情加载原画",()=>{
  const {ui,env,skills,order,body,click,detail}=book("knibbs");
  const i=order[0],id=skills[i].id,full="assets/cards/"+id+".webp";
  env.CoastDelivery={catalog:{cards:{[id]:"./packs/small.webp 256w, ./packs/large.webp 432w"}}};
  ui.open("deck");
  assert.equal((body.innerHTML.match(/srcset="\.\/packs\/small\.webp 256w/g)||[]).length,2);
  click({card:String(i)});
  assert.ok(detail.innerHTML.includes(full));
  assert.doesNotMatch(detail.innerHTML,/srcset=/);
});
for(const hero of ["knibbs","ric","haart"]){
  test(hero+" 出战四槽和全部术式使用同一套卡画与配方，点击方卡可查看详情",()=>{
    const {body,order,skills,detail,click}=book(hero);
    const slots=body.innerHTML.match(/<button class="bp-card"[\s\S]*?<\/button>/g);
    assert.equal(slots.length,4);
    slots.forEach((markup,k)=>assert.deepEqual(pips(markup),Array.from(skills[order[k]].cost)));
    const rows=body.innerHTML.match(/<li class="bp-tile"[\s\S]*?<\/li>/g);
    assert.equal(rows.length,order.length);
    assert.doesNotMatch(body.innerHTML,/class="bp-(cost|inspect|metrics|detail)"/);
    for(const [index,i] of order.entries()){
      const recipe=Array.from(skills[i].cost);
      assert.deepEqual(pips(rows[index]),recipe);
      assert.match(rows[index],/class="bp-card bp-entry"/);
      assert.ok(rows[index].includes("assets/cards/"+skills[i].id+".webp"));
      assert.match(rows[index],/Lv\.1/);
      click({card:String(i)});
      assert.equal(detail.open,true);
      assert.deepEqual(pips(detail.innerHTML),recipe);
      assert.equal((detail.innerHTML.match(/data-extra=/g)||[]).length,3);
      assert.equal((detail.innerHTML.match(/<dt>/g)||[]).length,4);
      assert.doesNotMatch(detail.innerHTML,/bp-cost/);
      click({act:"back"});
      assert.equal(detail.open,false);
    }
  });
  test(hero+" 点击出战卡面查看详情，返回后快捷替换原位置，卸下后直接装入空槽",()=>{
    const {game,order,detail,click,body}=book(hero);
    const [a,b,c,d,e]=order;
    const deck=()=>Array.from(game.state.deck);
    click({deckSlot:"1"});
    assert.equal(detail.open,true);
    assert.match(detail.innerHTML,/data-act="fit"/);
    click({act:"back"});click({quick:String(e)});
    assert.deepEqual(deck(),[a,e,c,d]);assert.equal(detail.open,false);
    click({quick:String(d)});
    assert.deepEqual(deck(),[a,d,c,e]);assert.equal(detail.open,false);
    click({card:String(d)});click({act:"fit"});
    assert.deepEqual(deck(),[a,c,e]);assert.equal(detail.open,false);
    assert.match(body.innerHTML,/装入/);
    click({quick:String(b)});
    assert.deepEqual(deck(),[a,c,e,b]);
  });
}

test("编辑卡组可直接上下阵、交换、满编替换，操作不会打开详情或重复装卡",()=>{
  const {game,order,editButton,click,body,detail}=book("knibbs");
  const [a,b,c,d,e]=order;
  const deck=()=>Array.from(game.state.deck);
  click({act:"edit-deck"});
  assert.equal(editButton.textContent,"完成编辑");
  assert.doesNotMatch(body.innerHTML,/data-quick=|aria-haspopup="dialog"/);
  click({deckSlot:"1"});
  assert.match(body.innerHTML,/data-deck-slot="1"[^>]*aria-pressed="true"/);
  assert.match(body.innerHTML,/data-deck-slot="2"[^>]*data-candidate="true"/);
  click({deckSlot:"2"});assert.deepEqual(deck(),[a,c,b,d]);
  click({card:String(c)});assert.deepEqual(deck(),[a,b,d]);
  click({card:String(e)});assert.deepEqual(deck(),[a,b,d,e]);
  click({card:String(c)});assert.deepEqual(deck(),[a,b,d,e]);
  click({deckSlot:"0"});assert.deepEqual(deck(),[c,b,d,e]);
  click({deckSlot:"2"});click({card:String(a)});assert.deepEqual(deck(),[c,b,a,e]);
  assert.equal(detail.open,false);
  click({act:"edit-deck"});click({card:String(c)});assert.equal(detail.open,true);
});

test("新档锁定卡可预览，HUD 共鸣与升级保留二级卡片",()=>{
  const {game,order,ui,detail,click,popup,body}=book("knibbs","");
  assert.equal((body.innerHTML.match(/class="bp-seal"/g)||[]).length,order.length-1);
  assert.doesNotMatch(body.innerHTML,/bp-mini|>未习得</);
  const [a,b]=order;
  click({deckSlot:"3"});
  assert.equal(detail.open,false);
  click({card:String(b)});
  assert.match(detail.innerHTML,/bp-source/);click({act:"back"});
  game.state.imprints[game.cardInfo(b).id]=true;
  for(const k in game.state.materials)game.state.materials[k]=50;
  ui.openCard(b);assert.equal(detail.open,true);
  assert.match(detail.innerHTML,/data-act="resonate"/);
  click({act:"resonate"});assert.deepEqual(Array.from(game.state.deck),[a,b]);
  assert.equal(detail.dataset.learned,"equipped");
  assert.match(detail.innerHTML,/class="bp-learned"/);
  click({act:"upgrade"});assert.equal(popup.open,true);
  assert.match(popup.innerHTML,/总基础伤害.*?50.*?55/s);
  assert.match(popup.innerHTML,/总击溃力.*?75.*?83/s);
  assert.match(popup.innerHTML,/弱点破甲/);
  assert.doesNotMatch(popup.innerHTML,/等级倍率|每段|常态伤害|击溃伤害|满级|估算|实战施放/);
  click({act:"level-up"});assert.equal(popup.open,false);
  assert.equal(detail.open,true);assert.equal(game.cardInfo(b).level,2);
  assert.equal(detail.dataset.learned,undefined);
  assert.doesNotMatch(detail.innerHTML,/class="bp-learned"/);
  assert.match(detail.innerHTML,/Lv\.2/);
});

test("满编共鸣提示收入卡册，切换卡片不重播，也不挤掉已装备的技能",()=>{
  const {game,order,ui,detail,click}=book("knibbs","");
  for(const i of order.slice(1,4)){
    game.state.imprints[game.cardInfo(i).id]=true;
    assert.ok(game.resonate(i));
  }
  const next=order[4];
  game.state.imprints[game.cardInfo(next).id]=true;
  ui.openCard(next);assert.doesNotMatch(detail.innerHTML,/bp-learned/);
  click({act:"resonate"});
  assert.equal(detail.dataset.learned,"stored");
  assert.match(detail.innerHTML,/新技能[\s\S]*已收入卡册/);
  assert.deepEqual(Array.from(game.state.deck),order.slice(0,4));
  click({act:"back"});ui.openCard(next);
  assert.equal(detail.dataset.learned,undefined);
  assert.doesNotMatch(detail.innerHTML,/bp-learned/);
});

test("未提供卡图或觉醒配置时仍可查看四项读数并返回",()=>{
  const {game,order,ui,detail,click}=book("knibbs");
  const original=game.cardInfo;
  game.cardInfo=i=>({...original(i),id:null,extras:[null],passive:null,description:'<b>表格文本</b>'});
  ui.refresh();click({card:String(order[0])});
  assert.match(detail.innerHTML,/class="bp-emblem"/);
  assert.match(detail.innerHTML,/&lt;b&gt;表格文本&lt;\/b&gt;/);
  assert.doesNotMatch(detail.innerHTML,/data-extra=|bp-passive/);
  assert.equal((detail.innerHTML.match(/<dt>/g)||[]).length,4);
  click({act:"back"});assert.equal(detail.open,false);
});

test("哈特蒙斯角色面板近览链接与无 region 独立预览页均识别为哈特蒙斯，更多属性拆清章节起点",()=>{
  const {ui,env,body,popup,click}=book("haart");
  ui.open("gear");
  const match=body.innerHTML.match(/class="bp-model"[^>]*href="([^"]+)"/);
  assert.ok(match,"包含近览链接");
  const href=match[1].replace(/&amp;/g,"&");
  assert.match(href,/^\.\/atelier\.html\?hero=haart&region=plorant&kit=full&gear=wand$/);
  assert.equal(env.Grande.pageLink("atelier","haart",null),"./atelier.html?hero=haart&region=plorant&kit=full");
  assert.equal(env.Grande.pageLink("vfx","haart",null),"./vfx.html?hero=haart&region=plorant&kit=full");
  assert.equal(env.Grande.pageLink("index","haart",null),"./index.html?hero=haart&kit=full");

  for(const [attr,search] of [
    ["data-atelier","?"+href.split("?")[1]],
    ["data-atelier","?hero=haart"],
    ["data-rehearsal","?hero=haart"],
    ["data-rehearsal","?hero=haart&region=plorant"]
  ]){
    const loaded=[];
    const sub={URLSearchParams,location:{search},localStorage:{getItem(){},setItem(){},removeItem(){}},
      document:{body:{hasAttribute:k=>k===attr||k==="data-rehearsal"},
        write:tag=>loaded.push(tag.match(/src="\.\/(.*?)"/)[1])}};
    sub.window=sub;vm.createContext(sub);
    for(const name of ["platform","config/tables-data","config/table-codec","region-entry"]){
      vm.runInContext(readFileSync(join(__dirname,"..","coast",name+".js"),"utf8"),sub);
    }
    assert.ok(loaded.some(s=>s.startsWith("coast/plorant.js")),attr+" "+search);
    assert.ok(loaded.some(s=>s.startsWith("coast/plorant-actors.js")),attr+" "+search);
    for(const s of loaded)if(s.startsWith("coast/plorant.js")){
      vm.runInContext(readFileSync(join(__dirname,"..",s.split("?")[0]),"utf8"),sub);
    }
    vm.runInContext(readFileSync(join(__dirname,"..","coast","grande.js"),"utf8"),sub);
    assert.equal(sub.Grande.hero,"haart");
    assert.equal(sub.Grande.haart,true);
    assert.equal(sub.Grande.home,"port","排练场仅载入港口及工会，不包含博洛伦的地图数据");
  }

  click({act:"stats"});
  assert.equal(popup.open,true);
  const labels=el=>el.innerHTML.replace(/<span class="stat-icon"[^>]*><\/span>/g,"");
  assert.doesNotMatch(popup.innerHTML,/<dt>(?!<span class="stat-icon")/);
  assert.match(labels(popup),/<div><dt>角色成长<\/dt><dd>0%<\/dd><\/div><div><dt>章节起点<\/dt><dd>30%<\/dd><\/div>/);

  const knibbs=book("knibbs");
  knibbs.ui.open("gear");knibbs.click({act:"stats"});
  assert.match(labels(knibbs.popup),/<div><dt>角色<\/dt><dd>0%<\/dd><\/div>/);
  assert.doesNotMatch(knibbs.popup.innerHTML,/章节起点/);

  const ric=book("ric");
  ric.ui.open("gear");ric.click({act:"stats"});
  assert.match(labels(ric.popup),/<div><dt>角色成长<\/dt><dd>0%<\/dd><\/div><div><dt>章节起点<\/dt><dd>12%<\/dd><\/div>/);
});

test("普通卡显示总击溃力，震荡卡按原技能系数显示整数百分比",()=>{
  for(const [hero,normalId,shockId,coefficient] of [["knibbs","N01","N04",35],["ric","R01","R05",25],["haart","H01","H02",160]]){
    const {env,detail,popup,click,game,body}=book(hero);
    const ni=env.Rift.index(normalId),si=env.Rift.index(shockId);
    click({card:String(ni)});
    assert.equal(detail.open,true);
    const html=detail.innerHTML;
    const posTitle=html.indexOf('class="bp-card-title"');
    const posDesc=html.indexOf('class="bp-sentence"');
    const posMetrics=html.indexOf('class="bp-metrics"');
    const posExtras=html.indexOf('class="bp-extras"');
    const posActions=html.indexOf('class="bp-actions"');
    assert.ok(posTitle>0&&posTitle<posDesc&&posDesc<posMetrics&&posMetrics<posExtras&&posExtras<posActions,hero+" layout order");
    assert.doesNotMatch(html,/bp-passive|bp-squares/);
    const squares=html.match(/<button class="bp-awake"[\s\S]*?<\/button>/g)||[];
    assert.equal(squares.length,4,hero+" 4 square passive slots");
    assert.match(squares[0],/data-act="passive"\s+data-state="active"/);
    assert.match(html,/总击溃力<\/dt><dd>/);
    assert.match(html,/总基础伤害<\/dt><dd>/);
    click({act:"passive"});
    assert.equal(popup.open,true);
    assert.match(popup.innerHTML,/常驻被动/);
    click({act:"dismiss"});
    assert.equal(popup.open,false);
    click({act:"back"});

    click({card:String(si)});
    assert.equal(detail.open,true);
    const sk=game.activeSkill(si);
    assert.ok(body.innerHTML.includes(`震荡系数 ${coefficient}%`));
    assert.ok(detail.innerHTML.includes(`震荡系数</dt><dd>${coefficient}%</dd>`));
    assert.ok(detail.innerHTML.includes("总基础伤害</dt><dd>"+sk.baseDamage*sk.hits+"</dd>"));
    assert.doesNotMatch(detail.innerHTML,/每段|总击溃力|等级倍率/);
    assert.match(detail.innerHTML,/属性<\/strong>伤害和<button [^>]*data-term="shock"[^>]*>震荡<\/button>/);
    assert.doesNotMatch(detail.innerHTML,/【震荡】|跳过染红/);
    click({act:"upgrade"});
    const text=popup.innerHTML.replace(/<[^>]*>/g," ").replace(/\s+/g," ");
    assert.ok(text.includes(`震荡系数 ${coefficient}% ${Math.round(coefficient*1.1)}%`),text);
    assert.doesNotMatch(text,/每段|总击溃力|等级倍率|估算|常态伤害|击溃伤害|满级|\d\.\d/);
    click({act:"dismiss"});
    click({act:"back"});
  }
});

test("六种晶髓、残卷与锻材各有对应图标，升级按技能实际消耗显示",()=>{
  const {env,game,click,popup}=book("knibbs");
  const css=readFileSync(join(__dirname,"..","coast/insignia.css"),"utf8");
  const ids=["fire","ice","wind","earth","dark","light","scroll","alloy"];
  assert.deepEqual(Object.keys(game.state.materials).sort(),[...ids].sort());
  for(const id of ids){
    assert.ok(env.GrandeInsignia.material(id).includes('data-material="'+id+'"'));
    assert.ok(css.includes("[data-material="+id+"]"));
  }
  assert.equal(env.GrandeInsignia.material("unknown"),"");
  click({card:String(env.Rift.index("N02"))});click({act:"upgrade"});
  assert.match(popup.innerHTML,/data-material="scroll"/);
  assert.match(popup.innerHTML,/data-material="wind"/);
  assert.doesNotMatch(popup.innerHTML,/data-material="fire"/);
});
test("锻造台只有一个随机强化按钮，抽中前显示锁，命中后反馈首次激活和单次增幅",()=>{
  const {ui,game,body,click,env}=book("knibbs");
  game.state.materials.alloy=2;
  ui.open("forge");
  assert.equal(body.innerHTML.match(/data-act="modify"/g)?.length,1);
  assert.doesNotMatch(body.innerHTML,/data-mod=/);
  assert.equal(body.innerHTML.match(/data-active="false"/g)?.length,4);
  assert.match(body.innerHTML,/data-material="alloy"/);
  vm.runInContext("CoastPlatform.browser.random=()=>5.5/7",env);
  click({act:"modify"});
  assert.match(body.innerHTML,/弱点伤害 激活 \+20%/);
  assert.match(body.innerHTML,/每次 \+5%/);
  assert.equal(body.innerHTML.match(/data-active="true"/g)?.length,1);
  assert.equal(body.innerHTML.match(/is-hit/g)?.length,1);
  click({act:"modify"});
  assert.match(body.innerHTML,/弱点伤害 \+20% → \+25%/);
  assert.match(body.innerHTML,/data-act="modify" disabled>材料不足/);
});
test("技能卡按合计值取整，升级后与预览一致并保留实战精度",()=>{
  const {env,game,body,click,detail,popup}=book("ric");
  const i=env.Rift.index("R03");
  game.state.materials.fire=game.state.materials.scroll=1;
  click({card:String(i)});click({act:"upgrade"});
  const text=popup.innerHTML.replace(/<[^>]*>/g," ").replace(/\s+/g," ");
  assert.match(text,/总基础伤害 54 59 总击溃力 84 92/);
  click({act:"level-up"});
  assert.match(body.innerHTML,/咒缚·赤符，总基础伤害 59，总击溃力 92/);
  assert.match(detail.innerHTML,/总击溃力<\/dt><dd>92<\/dd>/);
  assert.ok(Math.abs(game.activeSkill(i).breakPower-30.8)<1e-6);
});
