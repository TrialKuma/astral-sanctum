"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const boot=require("./helpers/campaign.cjs");

// Use the real campaign, hero catalogues, and GM lifecycle. Make native close
// delivery and asynchronous model completion explicit so races are repeatable.
function element(){
  const attrs=new Map(),events={};
  return {
    children:[],dataset:{},isConnected:true,open:false,style:{setProperty(){},removeProperty(){}},
    classList:{contains:()=>false,toggle(){}},hasAttribute:key=>attrs.has(key),
    setAttribute:(key,value)=>attrs.set(key,value),getAttribute:key=>attrs.get(key),
    removeAttribute:key=>attrs.delete(key),
    append(child){this.children.push(child);},
    replaceChildren(...items){
      for(const child of this.children)child.isConnected=false;
      this.children=items;
    },
    addEventListener(name,fn){events[name]=fn;},
    querySelectorAll(){return this.children;},
    focus(){this.focused=true;},
    showModal(){this.open=true;},
    close(){this.open=false;},
    dispatchClose(){events.close?.();this.onclose?.();}
  };
}

function pending(){
  let resolve;
  const promise=new Promise(done=>{resolve=done;});
  return {promise,resolve};
}

function client(){
  const w=boot({run:"controllers"}),ctx=w.ctx;
  const nodes=new Map();
  const by=id=>{
    if(!nodes.has(id))nodes.set(id,element());
    return nodes.get(id);
  };
  const resets=["hero","world"].map(reset=>({...element(),dataset:{reset},textContent:reset}));
  by("reset-view").replaceChildren(...resets);
  Object.assign(ctx.document,{getElementById:by,createElement:element});
  const urls=[],models=[],loads=[],painted=pending();
  ctx.history={replaceState(a,b,url){urls.push(String(url));}};
  ctx.CoastDelivery={catalog:{},painted:painted.promise,slow:true};
  const gm={open(){this.isOpen=true;},close(){this.isOpen=false;},dispose(){},refresh(){},syncBase(){}};
  ctx.createCoastGM=callbacks=>Object.assign(gm,callbacks);
  ctx.makeCoastSettings=()=>by("settings-view");
  ctx.createBuildPanel=({dialog,show,close})=>{
    dialog.addEventListener("close",close);
    return {open(){show();dialog.showModal();},refresh(){}};
  };
  const editors=[];
  ctx.createSpellEditor=({pause,resume,apply})=>{
    const editor={open(){pause();this.isOpen=true;},close(){resume();this.isOpen=false;},
      apply,dispose(){this.disposed=true;}};
    editors.push(editor);
    return editor;
  };
  w.GrandeTablesLab.mount=()=>({isOpen:false});
  for(const name of ["party","panels","hud"]){
    const file=path.join(__dirname,"../coast/controllers",name+".js");
    vm.runInContext(fs.readFileSync(file,"utf8"),ctx,{filename:file});
  }
  const game=w.Expedition.create();
  const clearInput=()=>party.cancel();
  const session=w.createCoastSession({ordinaryGame:game,clearInput,redraw(){},renderMap(){},
    changeGame(run,changed){party.changeGame(changed);panels.changeGame(changed);}
  });
  const view={runner:game.hero,switchRunner:id=>models.push(id),loadRunner(id){
    const load={id,...pending()};loads.push(load);return load.promise;
  }};
  const party=ctx.createCoastPartyControls({view,session,canSwitch:()=>panels.canSwitch(),
    heroChanged:()=>panels.heroChanged()});
  const panels=ctx.createCoastPanels({view,session,party,opening:{},clearInput,redraw(){},
    atlas:{refresh(){}},hud:{renderDeck(){},repaintCards(){}}});
  session.start();
  party.render();
  return {by,game,gm,session,party,panels,editors,loads,models,urls,painted,ctx};
}

test("慢网不抢首帧，两个模型逆序下载只接受最新选择，试跑不覆盖角色链接",async()=>{
  const {by,game,session,party,loads,models,urls,painted}=client();
  assert.equal(loads.length,0);
  painted.resolve();await painted.promise;
  assert.equal(loads.length,0);
  const [ric,haart]=by("field-party").children;
  const first=ric.onclick(),second=haart.onclick();
  assert.equal(ric.getAttribute("aria-busy"),undefined);
  assert.equal(haart.getAttribute("aria-busy"),"true");
  loads[1].resolve("haart");await second;
  loads[0].resolve("ric");await first;
  assert.deepEqual(models,["haart"]);
  assert.equal(game.hero,"haart");
  assert.equal(party.switching,false);
  assert.equal(new URL(urls[0]).searchParams.get("hero"),"haart");
  session.openGM();session.resumeTrial();
  await by("field-party").children.find(b=>b.dataset.hero==="ric").onclick();
  assert.equal(session.current().hero,"ric");
  assert.equal(game.hero,"haart");
  assert.equal(urls.length,1);
});

test("换人窗口关闭后再打开，旧下载无法替换角色，关闭上层后配卡仍暂停",async()=>{
  const {by,game,party,panels,loads,models}=client();
  panels.build.open();
  party.chooseHero();
  const pick=by("hero-options").children[1].onclick();
  by("hero-back").onclick();
  party.chooseHero();
  by("hero-view").dispatchClose();
  loads[0].resolve("ric");await pick;
  assert.ok(party.open);
  assert.deepEqual(models,[]);
  assert.equal(game.hero,"knibbs");
  by("hero-back").onclick();
  by("hero-view").dispatchClose();
  assert.ok(game.state.building&&!game.state.running);
  by("build-view").close();by("build-view").dispatchClose();
  assert.equal(game.state.running,true);
});

test("试跑雷克停放后，正式档 F3 从当前尼布斯拉姆试打，迟到的配卡关闭不重启 GM 时钟",async()=>{
  const {by,session,game,gm,panels,editors,loads,models,ctx}=client();
  assert.equal(editors.length,0);
  session.openGM();session.resumeTrial();
  const trial=session.current();
  const swap=by("field-party").children[0].onclick();
  loads[0].resolve("ric");await swap;
  session.openGM();gm.leave();
  assert.deepEqual(models,["ric","knibbs"]);
  panels.build.open();
  panels.editor.open();
  editors[0].close();
  assert.equal(game.state.running,false);
  editors[0].apply(true,{index:game.starter,id:"dock-salt"},{});
  const practice=session.current();
  assert.notEqual(practice,trial);
  assert.equal(practice.hero,"knibbs");
  assert.equal(ctx.Grande.hero,"knibbs");
  assert.equal(practice.gm.flags.freeCast,true);
  assert.ok(!game.state.building&&!game.state.running);
  session.openGM();
  by("build-view").dispatchClose();
  assert.equal(practice.state.running,false);
  gm.leave();
  assert.equal(session.current(),game);
  assert.equal(game.state.running,true);
  session.openGM();
  assert.equal(session.current(),trial);
  assert.equal(ctx.Grande.hero,"ric");
  assert.ok(editors[0].disposed);
});

test("重置范围需要再次确认，取消后不沿用旧选项，存储出错时保持暂停",()=>{
  const {by,game,panels}=client(),requests=[];
  game.resetSave=scope=>{requests.push(scope);return false;};
  const reset=by("reset-view");
  by("reset-gear").onclick();
  reset.children[1].onclick();
  assert.ok(by("reset-cancel").focused&&!by("reset-confirm").hidden);
  by("reset-cancel").onclick();
  reset.dispatchClose();
  assert.equal(game.state.running,true);
  by("reset-gear").onclick();
  by("reset-confirm").onclick();
  assert.deepEqual(requests,[]);
  reset.children[0].onclick();
  by("reset-confirm").onclick();
  assert.deepEqual(requests,["hero"]);
  assert.match(by("reset-hint").textContent,/存储不可用/);
  assert.ok(panels.blocked&&!game.state.running);
});


test("战斗 HUD 在产珠时保留按钮，换角色才重建卡面，横幅和消息依次显示",()=>{
  const {by,game,session,ctx}=client(),s=game.state;
  ctx.TideMarks=ctx.GrandeInsignia;
  ctx.document.addEventListener=()=>{};
  const bar=by("skillbar"),beads=by("beads"),banner=by("awakening-banner");
  by("roll").firstElementChild=element();
  banner.firstElementChild=element();banner.hidden=true;
  by("orb-info").hidden=true;
  by("orb-info").querySelector=by;
  beads.childElementCount=s.orbCapacity;
  beads.children=Array.from({length:s.orbCapacity},element);
  let sounds=0;
  const hud=ctx.createCoastHUD({current:session.current,detail:"light",sound:{awaken:()=>sounds++}});
  hud.mountCards();
  const card=bar.children[0];
  assert.match(card.innerHTML,/data-miniature="N01"/);
  s.orbs.splice(0,s.orbs.length,"prism");
  s.prismSources.splice(0,s.prismSources.length,"altar");
  s.orbSerial++;
  hud.syncDeck();
  assert.equal(bar.children[0],card);
  assert.match(by("p").textContent,/激活祭坛 × 1/);
  s.awakenings=[{title:"测试",name:"回响",extra:"return"}];
  s.banners=[{title:"结算",sub:"拾取"}];
  s.events=["完成"];
  hud.update(100,false);
  assert.equal(sounds,1);
  assert.equal(by("awaken-title").textContent,"测试 · 觉醒");
  hud.update(2499,false);
  assert.equal(s.banners.length,1);
  hud.update(2501,false);
  assert.equal(by("awaken-title").textContent,"结算");
  assert.equal(by("status-msg").textContent,"");
  hud.update(5602,false);
  assert.equal(by("status-msg").textContent,"完成");
  assert.equal(session.switchHero("ric").ok,true);
  hud.heroChanged();
  assert.ok(!card.isConnected);
  assert.match(bar.children[0].innerHTML,/data-miniature="R01"/);
  assert.match(by("bestiary-link").href,/hero=ric/);
  assert.match(by("basic").innerHTML,/data-weapon-art="ric-blade"/);
});
