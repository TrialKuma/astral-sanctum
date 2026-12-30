"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

function load(name,context){
  const file=path.join(__dirname,"../coast/controllers",name+".js");
  vm.runInNewContext(fs.readFileSync(file,"utf8"),context,{filename:file});
}

function sessionFixture(hash="",time=1){
  const urls=[],saved=[],map=[],memory=new Map();
  const catalogue={campaign:{storage:"test/"},tuning:{load:()=>({})}};
  function createRun(gm,time){
    return {
      hero:"knibbs",catalogue,gm,state:{time,running:true},zone:()=>"port",
      activate(){this.activations=(this.activations||0)+1;},
      save(){saved.push(this.hero);},
      setRunning(value){this.state.running=value;},
      setBuilding(value){this.state.building=value;},
      setAtlas(local){this.state.localZone=this.zone();this.state.localAtlas=local;}
    };
  }
  const ordinaryGame=createRun(null,time);
  const browser={
    location:{href:"https://game.test/?hero=knibbs&visit=tower"+hash,hash,assign:url=>urls.push(url)},
    temporary:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
    replaceURL(url){browser.location.href=url;}
  };
  const gm={open(){this.isOpen=true;},close(){this.isOpen=false;},dispose(){}};
  const context={
    URL,CoastPlatform:{browser},
    Expedition:{create:()=>createRun({},0)},
    createCoastGM:callbacks=>Object.assign(gm,callbacks)
  };
  load("session",context);
  const session=context.createCoastSession({
    ordinaryGame,clearInput(){},changeGame(){},redraw(){},
    renderMap(open,local){map.push([open,local]);},
    selectedZone:()=>"guild",restoreZone:zone=>map.push(zone)
  });
  session.start();
  return {session,ordinaryGame,gm,urls,saved,map,memory,browser};
}

test("普通游戏改画质会保存，GM 切雷克后的改画质和 pagehide 均不得调用正式档保存",()=>{
  const {session,urls,saved}=sessionFixture();
  session.reload("light");
  assert.deepEqual(saved,["knibbs"]);
  assert.equal(urls[0].href,"https://game.test/?hero=knibbs&detail=light");
  session.openGM();
  session.resumeTrial();
  assert.equal(saved.length,2,"进试跑前保留已开始的正式进度");
  session.current().hero="ric";
  session.heroChanged();
  session.reload("full");
  session.save();
  assert.equal(saved.length,2);
  assert.equal(urls[1].href,"https://game.test/?hero=knibbs&detail=full#trial");
});

test("编辑器保留配卡和地图的暂停状态，从 GM 返回时恢复原世界地图选择",()=>{
  const {session,gm,ordinaryGame,map,memory}=sessionFixture();
  const s=ordinaryGame.state;
  session.setBuilding(true);
  session.pause()();
  assert.equal(s.running,false);
  session.setBuilding(false);
  assert.equal(s.running,true);
  session.setMode(true,false);
  session.pause()();
  assert.equal(s.running,false);
  session.openGM();
  assert.ok(session.gmOpen&&!session.current().state.running);
  assert.equal(session.current().activations,1);
  assert.equal(memory.get("test/gm-active"),"1");
  gm.leave();
  assert.equal(session.current(),ordinaryGame);
  assert.equal(ordinaryGame.activations,2);
  assert.ok(session.atlas&&!s.localAtlas&&!s.running);
  assert.deepEqual(map.slice(-2),[[true,false],"guild"]);
  assert.equal(memory.size,0);
  session.setMode(false);
  assert.equal(s.running,true);
});

test("带 #trial 重新进入时自动继续试跑，零秒正式档保持未写入",()=>{
  const {session,browser,saved}=sessionFixture("#trial",0);
  assert.ok(session.current().gm&&!session.gmOpen&&session.current().state.running);
  assert.equal(browser.location.href,"https://game.test/?hero=knibbs&visit=tower");
  assert.equal(saved.length,0);
});

test("异步关闭多个面板时最后一次释放才恢复计时，之前页面的回调不会唤醒新游戏",()=>{
  const {session,gm,ordinaryGame}=sessionFixture();
  const closeSettings=session.pause(),closeReset=session.pause();
  closeSettings();closeSettings();
  assert.equal(ordinaryGame.state.running,false);
  closeReset();
  assert.equal(ordinaryGame.state.running,true);
  session.setBuilding(true);
  const closeEditor=session.pause();
  session.setBuilding(false);
  assert.equal(ordinaryGame.state.running,false);
  closeEditor();
  assert.equal(ordinaryGame.state.running,true);
  const stale=session.pause();
  session.openGM();
  const trial=session.current();
  stale();
  assert.equal(trial.state.running,false);
  trial.setRunning(true);
  const closeGMEditor=session.pause(),closeTables=session.pause();
  closeGMEditor();
  assert.equal(trial.state.running,false);
  closeTables();
  assert.equal(trial.state.running,true);
  const staleTables=session.pause();
  gm.leave();
  session.setMode(true);
  staleTables();
  assert.equal(ordinaryGame.state.running,false);
  assert.equal(trial.state.running,false);
});

test("正式存档的删除监听与 GM 角色无关，退回缓存页时也放弃旧日志",()=>{
  const {session,ordinaryGame,browser,saved}=sessionFixture();
  const page=surface();
  let abandoned=0,reloaded=0;
  ordinaryGame.abandonSave=()=>abandoned++;
  browser.location.reload=()=>reloaded++;
  session.bindPage(page);
  session.openGM();
  session.current().catalogue={campaign:{storage:"ric/"}};
  page.fire("pagehide");
  assert.equal(saved.length,1);
  page.fire("storage",{key:"ric/save",newValue:null});
  page.fire("storage",{key:"test/save",newValue:"{}"});
  page.fire("pageshow",{persisted:false});
  assert.equal(abandoned,0);
  page.fire("storage",{key:"test/save",newValue:null});
  page.fire("pageshow",{persisted:true});
  assert.equal(abandoned,2);
  assert.equal(reloaded,2);
});

function surface(){
  const handlers={},captures=new Set();
  return {
    hidden:true,dataset:{},firstChild:{},firstElementChild:{style:{},offsetWidth:10},
    style:{setProperty(){},removeProperty(){}},classList:{contains:()=>false,add(){},remove(){},toggle(){}},
    setAttribute(key,value){this[key]=value;},
    focus(){this.focused=true;},
    getBoundingClientRect:()=>({left:0,top:0,bottom:800,right:400,width:400,height:800}),
    setPointerCapture:id=>captures.add(id),hasPointerCapture:id=>captures.has(id),
    releasePointerCapture:id=>captures.delete(id),
    addEventListener(type,handler){(handlers[type]??=[]).push(handler);},
    fire(type,options={}){
      const event={type,target:this,currentTarget:this,button:0,pointerId:1,clientX:50,clientY:600,
        timeStamp:0,preventDefault(){},...options};
      for(const handler of handlers[type]||[])handler(event);
    }
  };
}

function inputFixture(){
  const nodes={},by=id=>nodes[id]??=surface();
  const window=surface(),document={...surface(),body:surface(),getElementById:by};
  by("aim-pad").offsetWidth=100;
  by("cancel-cast").getBoundingClientRect=()=>({left:330,top:420,width:40});
  const card=surface();
  card.dataset.skill="1";card.closest=()=>card;
  const context={
    window,document,setTimeout,clearTimeout,
    CoastBalance:{live:{motion:{aimStart:12,aimReach:100,stickDead:5}}},
    Rift:{flick:()=>()=>null,drag:(x,z)=>({x,z})}
  };
  const state={running:true,deck:[1],player:{}},casts=[];
  const game={
    state,catalogue:{rift:context.Rift,balance:context.CoastBalance},
    setMovement:v=>state.manual=v,cancelAim:()=>state.aim=null,
    canCast:()=>true,missingOrbs:()=>[],begin:()=>state.aim={x:1,z:2},
    aimVector:(x,z)=>Object.assign(state.aim,{x,z}),setAimCancelled:v=>state.aim.cancel=v,
    cast:(x,z)=>{casts.push([x,z]);state.aim=null;}
  };
  let turned=false;
  const vector=(x,z)=>turned?{x:-z,z:x}:{x,z};
  const session={current:()=>game,setMode:open=>session.atlas=open};
  const view={orbit(){turned=true;},moveVector:vector,groundVector:vector,groundScale:()=>1};
  load("input",context);
  const controls={session,view,story:{},panels:{editor:{}}};
  const input=context.createCoastInput(controls);
  return {window,state,casts,session,input,controls,card,canvas:by("terrain"),bar:by("skillbar"),map:by("show-map"),field:by("play-hud"),actions:by("field-actions")};
}

test("GM 试跑的 F 与普通游玩使用相同的现场按钮，地图、调试台、恢复与模态窗口不接收",()=>{
  const {window,state,session,actions,controls}=inputFixture();
  session.current().gm={flags:{}};
  let clicks=0;
  actions.querySelector=selector=>{
    assert.equal(selector,"button:not([hidden])");
    return {click:()=>clicks++};
  };
  const key=()=>window.fire("keydown",{key:"f"});
  key();assert.equal(clicks,1);
  for(const [owner,prop,value] of [[session,"atlas",true],[session,"gmOpen",true],[controls.panels,"modalOpen",true],
    [state,"aim",{}],[state,"travel",{}],[state,"fallenAt",0],[state,"recoverUntil",1],[state,"running",false]]){
    const old=owner[prop];owner[prop]=value;key();owner[prop]=old;
    assert.equal(clicks,1,prop);
  }
  key();assert.equal(clicks,2);
});

test("转动镜头同步重投摇杆和瞄准，其他指针抬起不结束施法",()=>{
  const {canvas,map,bar,card,state,casts,input,window}=inputFixture();
  canvas.fire("pointerdown");
  canvas.fire("pointermove",{clientX:84});
  assert.equal(state.manual.x,1);
  const drag={target:card,pointerId:2,clientX:270};
  bar.fire("pointerdown",{...drag,clientX:240});
  bar.fire("pointermove",drag);
  assert.equal(state.aim.x,30);
  map.fire("pointerdown",{pointerId:3});
  map.fire("pointermove",{pointerId:3,clientX:110});
  assert.equal(state.manual.z,1);
  assert.equal(state.aim.z,30);
  bar.fire("pointerup",{pointerId:3});
  assert.equal(casts.length,0);
  bar.fire("pointerup",drag);
  assert.equal(casts.length,1);
  assert.equal(casts[0][1],30);
  window.fire("blur");
  assert.equal(input.occupied,false);
  assert.equal(state.manual.z,0);
  assert.ok(!canvas.hasPointerCapture(1)&&!card.hasPointerCapture(2)&&!map.hasPointerCapture(3));
});

test("拖入取消区、丢失捕获、长按均不施法，点击只施放一次",()=>{
  const {bar,card,casts,state,input}=inputFixture();
  const down=()=>bar.fire("pointerdown",{target:card});
  down();
  bar.fire("pointermove",{clientX:350,clientY:440});
  assert.equal(state.aim.cancel,true);
  bar.fire("pointerup",{clientX:350,clientY:440});
  down();bar.fire("lostpointercapture");
  down();bar.fire("pointerup",{timeStamp:380});
  assert.ok(!input.occupied&&!state.aim);
  assert.equal(casts.length,0);
  down();bar.fire("pointerup",{timeStamp:50});
  bar.fire("click",{detail:1,target:card});
  assert.deepEqual(casts,[[1,2]]);
});

test("右键和罗盘上拖压低视角、下拖拉高，斜拖两轴同时变化，轻触仍打开地图",()=>{
  const {canvas,map,state,controls,session}=inputFixture(),drags=[];
  controls.view.orbit=(yaw,p,lift)=>{assert.equal(p,state.player);drags.push([yaw,lift]);};
  const mouse={pointerType:"mouse",button:2,buttons:2,clientX:80,clientY:500};
  canvas.fire("pointerdown",mouse);
  canvas.fire("pointermove",{...mouse,clientY:496});
  assert.equal(drags.length,0);
  canvas.fire("pointermove",{...mouse,clientY:410});
  assert.equal(drags[0][0],0);assert.ok(drags[0][1]<0);
  canvas.fire("pointermove",{...mouse,clientX:115,clientY:421});
  assert.ok(drags[1][0]<0&&drags[1][1]>0);
  canvas.fire("pointermove",{...mouse,buttons:1});
  assert.equal(drags.length,2);assert.ok(!canvas.hasPointerCapture(1));
  const touch={pointerType:"touch",pointerId:2,clientY:80};
  map.fire("pointerdown",touch);
  map.fire("pointerup",{...touch,clientY:150});
  assert.ok(drags[2][1]>0);assert.equal(drags[2][0],0);
  assert.ok(!session.atlas);
  map.fire("pointerdown",touch);
  map.fire("pointerup",{...touch,clientY:10});
  assert.equal(drags[3][1],-drags[2][1]);assert.equal(drags[3][0],0);
  map.fire("pointerdown",touch);
  map.fire("pointerup",{...touch,clientY:82});
  assert.ok(session.atlas);
  map.fire("pointerdown",touch);
  map.fire("pointermove",{...touch,clientY:200});
  map.fire("pointerup",{...touch,clientY:200});
  assert.equal(drags.length,4);assert.ok(session.atlas);
});

test("竖屏从右上角起手可转镜头，两指交叉后各自保留控制权",()=>{
  const {canvas,state,controls,field,session}=inputFixture(),drags=[];
  controls.view.orbit=(yaw,p,lift)=>drags.push([yaw,lift]);
  canvas.getBoundingClientRect=()=>({left:10,top:17,width:710,height:1270});
  const move={pointerType:"touch",pointerId:1,clientX:120,clientY:966};
  const look={pointerType:"touch",pointerId:2,clientX:531,clientY:365};
  canvas.fire("pointerdown",move);
  canvas.fire("pointermove",{...move,clientX:148});
  assert.ok(state.manual.x>0);
  canvas.fire("pointerdown",look);
  canvas.fire("pointermove",{...look,clientX:220,clientY:295});
  assert.ok(drags[0][0]>0&&drags[0][1]<0&&state.manual.x>0);
  canvas.fire("pointerup",{...look,clientX:220,clientY:295});
  assert.ok(canvas.hasPointerCapture(1));
  canvas.fire("pointerup",move);
  assert.equal(state.manual.x,0);
  canvas.fire("pointerdown",{...look,clientY:1088});
  canvas.fire("pointermove",{...look,clientY:307});
  assert.ok(state.manual.z<0,"右下起手跨进转向区仍保持移动");
  canvas.fire("pointerup",{...look,clientY:307});
  assert.equal(drags.length,1);
  assert.equal(state.manual.z,0);
  const label={...look,target:{closest:()=>true}};
  field.fire("pointerdown",label);
  field.fire("pointermove",{...label,clientX:474});
  assert.equal(drags.length,2);
  field.fire("lostpointercapture",label);
  canvas.fire("pointermove",{...look,clientX:525,clientY:713});
  assert.ok(canvas.hasPointerCapture(2));
  assert.equal(drags.length,3,"移动标签交还触控后继续转镜头");
  canvas.fire("pointercancel",label);
  assert.ok(!canvas.hasPointerCapture(2));
  session.atlas=true;
  canvas.fire("pointerdown",look);
  canvas.fire("pointerup",{...look,clientX:608});
  assert.equal(drags.length,3);
});

test("竖屏中间、左上及右下空地与人物名牌都可起摇杆，边界按画布计算",()=>{
  for(const [x,y] of [[0,0],[239,108],[200,400],[240,320],[385,400],[303,648]]){
    for(const label of [false,true]){
      const {canvas,field,state,controls}=inputFixture(),surface=label?field:canvas;
      canvas.getBoundingClientRect=()=>({left:15,top:40,width:400,height:800});
      controls.view.orbit=()=>assert.fail("移动不应转镜头");
      const start={pointerType:"touch",clientX:x+15,clientY:y+40,target:{closest:()=>label}};
      surface.fire("pointerdown",start);
      surface.fire("pointermove",{...start,clientY:start.clientY+38});
      assert.ok(state.manual.z>0);
      canvas.fire("pointercancel",start);
      assert.equal(state.manual.z,0);
    }
  }
});

test("横屏下半部的摇杆区域保持不变",()=>{
  const {canvas,state,controls}=inputFixture();
  canvas.getBoundingClientRect=()=>({left:0,top:0,width:900,height:435});
  const opt={pointerType:"touch",clientX:505,clientY:330};
  controls.view.orbit=()=>assert.fail("Unexpected rotation");
  canvas.fire("pointerdown",opt);
  canvas.fire("pointermove",{...opt,clientX:539});
  assert.ok(state.manual.x>0);
  canvas.fire("pointerup",opt);
});

test("上拖到元素栏后，右键可直接从栏上回拉，左键不会转镜头",()=>{
  const {field,controls}=inputFixture(),drags=[];
  controls.view.orbit=(yaw,p,lift)=>drags.push([yaw,lift]);
  for(const button of [0,2]){
    const opt={pointerType:"mouse",clientX:200,clientY:20,button,buttons:button===2?2:1};
    field.fire("pointerdown",opt);
    assert.equal(field.hasPointerCapture(1),button===2);
    field.fire("pointerup",{...opt,clientY:155});
    assert.equal(field.hasPointerCapture(1),false);
  }
  assert.equal(drags.length,1);
  assert.equal(drags[0][0],0);
  assert.ok(drags[0][1]>0);
});

test("俯仰缓动时保持摇杆和瞄准的屏幕方向，取消施法时不重新锁定",()=>{
  const {controls,input,state,canvas,card,bar,session}=inputFixture();
  let scale=1;
  controls.view.groundScale=()=>scale;
  controls.view.moveVector=(x,z)=>({x,z:z/scale});
  session.current().catalogue.rift.drag=(x,z,r,s)=>({x,z:z/s});
  canvas.fire("pointerdown");
  canvas.fire("pointermove",{clientX:84,clientY:634});
  const z=state.manual.z;
  bar.fire("pointerdown",{target:card,pointerId:2,clientX:240,clientY:600});
  bar.fire("pointermove",{target:card,pointerId:2,clientX:270,clientY:570});
  assert.equal(state.aim.z,-30);
  scale=.5;input.syncAim();
  assert.equal(state.manual.z,z*2);
  assert.equal(state.aim.z,-60);assert.equal(state.aim.x,30);
  state.aim.cancel=true;scale=.25;input.syncAim();
  assert.equal(state.aim.z,-60);
  input.clear();
});

test("键盘优先处理弹窗和对话，点按罗盘只在抬起时切地图",()=>{
  const {window,controls,map,session,state,casts}=inputFixture();
  controls.panels.modalOpen=true;
  window.fire("keydown",{key:"1"});
  controls.panels.modalOpen=false;
  let advanced=0;
  Object.assign(controls.story,{active:true,advance:()=>advanced++});
  window.fire("keydown",{key:"1"});
  window.fire("keydown",{key:"Enter"});
  assert.equal(advanced,1);
  assert.equal(casts.length,0);
  controls.story.active=false;
  window.fire("keydown",{key:"w"});
  assert.equal(state.manual.z,-1);
  window.fire("keyup",{key:"w"});
  assert.equal(state.manual.z,0);
  map.fire("pointerdown");
  assert.ok(!session.atlas);
  map.fire("pointerup");
  assert.equal(session.atlas,true);
});


test("编辑器、GM、地图和瞄准先处理 Escape，避免误退出场景设施",()=>{
  const {controls,window,session,bar,card}=inputFixture();
  let exits=0;
  controls.view.exitFacility=()=>++exits;
  const escape=()=>window.fire("keydown",{key:"Escape"});
  controls.panels.editor.isOpen=true;
  escape();
  controls.panels.editor.isOpen=false;
  session.gmOpen=true;
  escape();
  session.gmOpen=false;
  session.atlas=true;
  escape();
  assert.equal(session.atlas,false);
  bar.fire("pointerdown",{target:card});
  escape();
  assert.ok(!card.hasPointerCapture(1));
  assert.equal(exits,0);
  escape();
  assert.equal(exits,1);
});

test("地图拖动结束时释放捕获，忽略罗盘穿透点击并按当前世界选择目的地",()=>{
  const nodes={},by=id=>nodes[id]??=surface();
  const context={document:{body:surface(),getElementById:by},
    Coast:{byId:new Map([["port",{name:"港口"}],["guild",{name:"工会"}]])}};
  load("atlas",context);
  const trips=[],moves=[];
  const game={catalogue:{world:context.Coast},zone:()=>"port",state:{localZone:"port",player:{x:1,z:2}},canTravel:()=>true,inCombat:()=>false,
    warpToZone(id){trips.push(id);return true;}};
  const session={current:()=>game,setMode(open,local=true){
    session.atlas=open;game.state.localAtlas=local;
    atlas.render(open,local);
  }};
  const view={resize(){},zoomChart:()=>1,dragChart:(x,y)=>moves.push([x,y]),ground:()=>0,centerChart(){}};
  const atlas=context.createCoastAtlas({session,view});
  session.setMode(true);
  by("chart-close").onclick({detail:1});
  assert.equal(session.atlas,true);
  const canvas=by("terrain");
  canvas.fire("pointerdown");
  canvas.fire("pointermove",{clientX:63,clientY:604});
  assert.deepEqual(moves,[[13,4]]);
  by("sail").onclick();
  assert.ok(!canvas.hasPointerCapture(1)&&!game.state.localAtlas);
  const zone={dataset:{zone:"guild"}};
  by("tags").onclick({target:{closest:()=>zone}});
  assert.equal(atlas.selected,"guild");
  assert.equal(game.state.localAtlas,true);
  assert.deepEqual(trips,[]);
  game.inCombat=()=>true;
  atlas.refresh();
  assert.equal(by("depart").disabled,true);
  game.inCombat=()=>false;
  atlas.refresh();
  by("depart").onclick();
  assert.deepEqual(trips,["guild"]);
  assert.ok(!session.atlas&&canvas.focused);
});

test("地图跨区只切换图例，拖动信标不触发传送，定位和折跃分别操作",()=>{
  const nodes={},by=id=>nodes[id]??=surface();
  const world={byId:new Map([["port",{name:"南港"}],["reed",{name:"苇舟汊"}]]),
    waypoints:[{home:"port",id:"quay",name:"南港"}]};
  const ctx={document:{body:surface(),getElementById:by}};
  load("atlas",ctx);
  const trips=[],frames=[],state={player:{x:6,z:12},visited:{port:true},beacons:{quay:true}};
  let unlocked=false;
  const game={catalogue:{world},state,zone:()=>"port",inCombat:()=>false,
    canTravel:id=>id==="port"||unlocked,
    teleport:id=>{trips.push(id);return true;},warpToZone:id=>{trips.push(id);return true;}};
  const session={current:()=>game,setMode(open,local=true){
    session.atlas=open;state.localAtlas=local;state.localZone=game.zone();
    atlas.render(open,local);
  }};
  const centers=[];
  const view={resize(){},zoomChart(d,id,near){frames.push([d,id,near]);return 1;},dragChart:()=>"reed",
    ground:(x,z)=>x+z,centerChart:p=>centers.push({...p})};
  const atlas=ctx.createCoastAtlas({session,view});
  session.setMode(true);
  assert.deepEqual(centers,[{x:6,z:12,mapY:18}]);
  const pins=by("beacon-pins"),beacon=surface();
  beacon.dataset.beacon="quay";beacon.closest=()=>beacon;
  pins.fire("pointerdown",{target:beacon});
  pins.fire("pointermove",{target:beacon,clientX:10});
  assert.equal(state.localZone,"reed");
  assert.equal(frames.length,1,"拖动越过地区边界不能触发缩放");
  pins.fire("pointerup",{target:beacon});
  assert.equal(centers.length,1,"拖动后不追随玩家");
  by("chart-fit").onclick();
  assert.equal(centers.length,2);
  assert.deepEqual(centers[1],{x:6,z:12,mapY:18});
  pins.onclick({target:beacon,detail:1});
  assert.deepEqual(trips,[],"拖动后合成的信标点击必须忽略");
  const sail=by("sail"),finger={pointerType:"touch",pointerId:5,button:0,clientX:90,clientY:20};
  sail.onpointerdown(finger);sail.onpointerup(finger);sail.onclick({detail:1});
  assert.equal(state.localAtlas,false,"快速轻触切换地图只执行一次");
  by("chart-places").onclick({target:{closest:()=>({dataset:{region:"reed"}})}});
  assert.equal(state.localAtlas,true);assert.equal(state.localZone,"reed");
  assert.deepEqual(frames.at(-1),[0,"reed",true]);
  assert.equal(centers.length,2,"主动选别的地区不拉回角色");
  assert.equal(by("depart").disabled,true);
  by("depart").onclick();
  assert.deepEqual(trips,[]);
  by("chart-close").onclick({detail:0});
  assert.equal(state.localZone,"port");
  assert.deepEqual(state.player,{x:6,z:12});assert.deepEqual(state.visited,{port:true});
  assert.deepEqual(state.beacons,{quay:true});
  unlocked=true;session.setMode(true);
  by("chart-places").onclick({target:{closest:()=>({dataset:{region:"reed"}})}});
  assert.deepEqual(trips,[]);
  by("depart").onclick();assert.deepEqual(trips,["reed"]);assert.ok(!session.atlas);
});


function openingFixture({streamed=true}={}){
  const nodes={},by=id=>nodes[id]??=surface();
  const order=[],images=[],marks=[],saved=new Map([["astral-coast-aspect","wide"]]);
  const platform={location:{search:"?visit=curtain&detail=light",reload(){order.push("reload");}},time:()=>10,
    store:{getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)}};
  let finishModels;
  const models=new Promise(done=>{finishModels=done;});
  const view={yaw:0,resize(){order.push("resize");},orbit(){order.push("orbit");},
    opening(){order.push("opening");}};
  const ctx={URLSearchParams,window:{},matchMedia:()=>({matches:true}),console:{error(){}},
    navigator:{hardwareConcurrency:16},performance:{mark:name=>marks.push(name)},
    document:{getElementById:by,body:surface(),createElement:()=>({}),head:{append:node=>images.push(node.href)}},
    Grande:{haart:true,run:"probe",kit:"full"},
    CoastDelivery:streamed?{catalog:{faces:{face:["face.webp"]}},firstFrame(){order.push("painted");}}:null,
    CoastPacket(){},
    Prologue:{next:()=>({lines:["…"]}),readLine:()=>({atlas:"face",cell:0})},
    guildModels:()=>({}),prepareScenery(){order.push("scenery");},
    loadCoastLibrary(){order.push("models");return models;},
    makeCoastView(){order.push("view");return view;},
    makeShoreHUD:()=>({field(){}}),makeMinimap:()=>({draw(){order.push("minimap");}})
  };
  load("opening",ctx);
  const opening=ctx.createCoastOpening(platform);
  const game={hero:"haart",state:{player:{}},zone:()=>"north",
    catalogue:{campaign:{},world:{byId:new Map([["north",{name:"北岸"}]])}},
    visitPreview:id=>id==="curtain"};
  const ready=opening.load(game,{updateRegion(){},mountCards(){order.push("cards");}});
  return {by,opening,ctx,order,images,marks,saved,finishModels,ready};
}

test("首帧预载当前角色和首句立绘，模型下载、地形构建与卡槽挂载并行",async()=>{
  const {by,opening,ctx,order,images,marks,saved,finishModels,ready}=openingFixture();
  assert.equal(opening.detail,"light");
  assert.equal(saved.has("astral-coast-detail"),false);
  assert.equal(by("orientation")["aria-pressed"],"true");
  assert.deepEqual(images,["./coast/assets/collection/haart-gear.webp",
    "./coast/assets/collection/haart-skills.webp","./coast/assets/ui/orb-faces.webp",
    "./coast/assets/ui/orb-trail.webp","face.webp"]);
  assert.deepEqual(order,["scenery","models","cards","view"]);
  finishModels({});
  await ready;
  opening.stopProgress();
  assert.equal(ctx.CoastDelivery.onTransfer,null);
  opening.waiting("区域载入");
  opening.present();
  opening.orient(false);
  assert.deepEqual(order.slice(4),["orbit","opening","minimap","painted","resize"]);
  assert.deepEqual(marks,["grande-assets-ready","grande-first-frame"]);
  assert.equal(saved.get("astral-coast-aspect"),"tall");
});

test("载入进度在新增下载包、重连时不倒退，首帧完成后换区只显示短提示",async()=>{
  const {by,opening,ctx,marks,order,finishModels,ready}=openingFixture();
  const transfer=ctx.CoastDelivery.onTransfer;
  const value=()=>Number(by("loading-track")["aria-valuenow"]);
  assert.equal(by("app").inert,true);
  assert.equal(by("loading-place").textContent,"北岸");
  transfer(0,0,false);
  const start=value();
  transfer(50,100,false);
  const half=value();
  assert.ok(half>start);
  transfer(55,300,false);
  transfer(0,300,true);
  assert.equal(value(),half);
  assert.match(by("loading-step").textContent,/重新连接/);
  transfer(300,300,false);
  const downloaded=value();
  assert.ok(downloaded>half&&downloaded<100);
  finishModels({});
  await ready;
  opening.stopProgress();
  opening.waiting("正在准备港口…");
  assert.ok(value()>downloaded&&value()<100);
  assert.equal(by("loading-step").textContent,"正在准备港口…");
  assert.equal(by("passage-wait").hidden,true);
  assert.equal(by("loading").hidden,false);
  opening.present();
  assert.equal(by("app").inert,false);
  assert.equal(value(),100);
  assert.equal(by("loading-percent").textContent,"100");
  opening.waiting("正在载入大学院…");
  assert.equal(by("loading").hidden,true);
  assert.equal(by("passage-wait").hidden,false);
  assert.equal(by("passage-wait").textContent,"正在载入大学院…");
  opening.present();
  assert.equal(by("passage-wait").hidden,true);
  assert.deepEqual(marks,["grande-assets-ready","grande-first-frame"]);
  assert.equal(order.filter(action=>action==="painted").length,1);
});

test("本地载入只统计首屏模型，失败后的回调不会覆盖重试入口",async()=>{
  const {ctx,by,opening,order,finishModels,ready}=openingFixture({streamed:false});
  const report=ctx.CoastPacket.progress;
  const value=()=>Number(by("loading-percent").textContent);
  const start=value();
  report("UnrelatedGLB",100);
  assert.equal(value(),start);
  report("CoastGLB",100);
  const coast=value();
  report("HarborGLB",100);
  const harbor=value();
  report("PlorantHaartLightGLB",50);
  assert.ok(start<coast&&coast<harbor&&harbor<value());
  const beforeFailure=value();
  opening.failed({transferFailed:true});
  opening.stopProgress();
  assert.equal(ctx.CoastPacket.progress,null);
  report("PlorantHaartLightGLB",100);
  finishModels({});
  await ready;
  opening.waiting("即将进入场景");
  opening.present();
  assert.equal(value(),beforeFailure);
  assert.equal(by("loading").hidden,false);
  assert.equal(by("loading").dataset.phase,"failed");
  assert.match(by("loading-step").textContent,/网络连接/);
  assert.equal(by("loading-retry").hidden,false);
  by("loading-retry").onclick();
  assert.equal(order.at(-1),"reload");
});

function journalFixture(){
  const {session,ordinaryGame:game}=sessionFixture();
  function element(){
    return {...surface(),children:[],
      append(...list){this.children.push(...list);},
      prepend(...list){this.children.unshift(...list);},
      replaceChildren(...list){this.children=list;},
      get lastElementChild(){return this.children.at(-1);}
    };
  }
  const nodes={},by=id=>nodes[id]??=element();
  const dialog=by("field-book"),body=by("book-body"),footer=element();
  Object.assign(dialog,{open:false,querySelector:()=>footer,querySelectorAll:()=>[],
    showModal(){this.open=true;},close(){this.open=false;this.onclose();}});
  const pages=[];
  const context={
    document:{getElementById:by,createElement:element},
    GrandeInsignia:{material:id=>id,portrait:id=>id},GrandeProgression:{money:{alloy:"星纹锻材",fire:"火晶髓"}},
    Prologue:{npcs:[],task:()=>game.route,tasks:()=>game.tasks}
  };
  const boss={id:"rift",name:"钟楼拟态巨兽",home:"guild"};
  Object.assign(game.catalogue,{campaign:{title:"尼布斯"},rift:{skills:[{id:"N03",name:"新卡"}]},
    world:{bySite:new Map([["rift",boss]]),byId:new Map([["port",{name:"南港"}]])}});
  Object.assign(game.state,{materials:{alloy:2,fire:0},imprints:{N03:true},unlockedSkills:[],mobs:[{site:boss}]});
  game.route=["关道已通","前往联合工会","rift"];
  game.canTravel=()=>true;
  load("field-book",context);
  const book=context.createCoastFieldBook({session,redraw(){},atlas:{restore:id=>pages.push(id)}});
  const text=node=>[node.textContent||"",...node.children.map(text)].join("");
  return {book,by,game,footer,session,pages,text:()=>text(body)};
}

test("开箱回执读取实际奖励，切到背包不发第二份，关页才释放暂停",()=>{
  const {book,game,footer,by,text}=journalFixture();
  book.loot("埠头工具箱",{alloy:1});
  assert.match(text(),/埠头工具箱星纹锻材\+1/);
  assert.equal(game.state.running,false);
  footer.children[0].onclick();
  assert.match(text(),/星纹锻材×2/);
  assert.ok(!text().includes("火晶髓"));
  assert.match(text(),/待共鸣.*新卡/);
  assert.equal(game.state.running,false);
  by("book-close").onclick();
  assert.ok(game.state.running);
  assert.equal(game.state.materials.alloy,2);
  game.state.unlockedSkills[0]=true;
  by("bag-open").onclick();
  assert.ok(!text().includes("新卡"));
  by("book-close").onclick();
});

test("跨章定位只预览目的地区域，不显示尚未接到的最终讨伐目标或直接传送",()=>{
  const {by,game,session,footer,pages,text}=journalFixture();
  by("journal-open").onclick();
  assert.match(text(),/前往联合工会/);
  assert.ok(!text().includes("钟楼拟态巨兽"));
  footer.lastElementChild.onclick();
  assert.ok(game.state.tracking&&session.atlas);
  assert.deepEqual(pages,["guild"]);
  assert.equal(game.zone(),"port");
  assert.equal(game.state.running,false);
  session.setMode(false);
  assert.equal(game.state.running,true);
});

test("本地已死亡的讨伐目标等待刷新，出现后可反复开启与取消定位",()=>{
  const {by,game,footer,text}=journalFixture();
  game.zone=()=>"guild";game.route=["歇业盘点","击败钟楼拟态巨兽","rift"];
  game.state.mobs[0].dead=true;
  by("journal-open").onclick();
  assert.match(text(),/等待目标刷新/);
  assert.equal(footer.lastElementChild.textContent,"返回");
  footer.lastElementChild.onclick();
  game.state.mobs[0].dead=false;
  for(const expected of [true,false]){
    by("journal-open").onclick();
    footer.lastElementChild.onclick();
    assert.equal(game.state.tracking,expected);
    assert.ok(game.state.running);
  }
});

test("左上任务列表切换定位只改变当前路线，进屋保留选择，结项撤销引导",()=>{
  const {book,by,game,text}=journalFixture(),s=game.state;
  const list=by("mission-list");
  game.tasks=[{key:"story",route:game.route},{key:"mill",route:["风车高坡","拾取火晶髓","drop/23"],icon:"inspect"}];
  assert.equal(book.syncTasks(game).key,"story");
  assert.equal(list.children.length,2);
  list.children[1].onclick();
  assert.equal(book.syncTasks(game).key,"mill");assert.ok(s.tracking);
  assert.equal(by("main-task")["aria-pressed"],"false");
  assert.equal(list.children[1]["aria-pressed"],"true");
  by("journal-open").onclick();
  assert.match(text(),/前往联合工会.*拾取火晶髓/);
  by("book-close").onclick();
  book.syncTasks(game,["南港","归航商舍"]);
  assert.equal(list.children.length,1);assert.ok(s.tracking);
  assert.equal(book.syncTasks(game).key,"mill");assert.equal(list.children.length,2);
  list.children[0].onclick();
  assert.equal(book.syncTasks(game).key,"story");assert.ok(s.tracking);
  list.children[1].onclick();book.syncTasks(game);
  assert.equal(s.trackedTask,"mill");
  game.tasks.pop();
  assert.equal(book.syncTasks(game).key,"story");
  assert.ok(!s.tracking&&!s.trackedTask);assert.equal(list.children.length,1);
});

test("真实序章同时列主线、区域事件、宝物和风车任务，风车精英死后引向晶髓本身",()=>{
  const {Prologue,Expedition}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  const g=Expedition.create(),s=g.state,rows=()=>Array.from(Prologue.tasks(g),t=>[t.key,t.route[2]]);
  Object.assign(s.story,{hunter:true,shoal:true,skipPractice:true});
  s.defeated["west-pack"]=1;
  assert.deepEqual(rows(),[["story","east-pack"],["mill","cliff-mill"]]);
  s.activeEvent={id:"bay",ev:{home:"port",name:"港口遇袭"},mobs:[{dead:true},{}]};
  s.drops.push({home:"port",id:14,source:"west-pack",imprint:1});
  s.defeated["cliff-mill"]=1;
  s.drops.push({home:"port",id:18,source:"cliff-mill",items:{fire:1}});
  assert.deepEqual(rows(),[["story","east-pack"],["event/bay","bay"],["drop/14","drop/14"],["mill","drop/18"]]);
  assert.equal(Prologue.tasks(g)[1].route[1],"击败敌人 1 / 2");
  s.drops.length=0;s.activeEvent=null;
  assert.deepEqual(rows(),[["story","east-pack"]]);
});
