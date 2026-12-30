const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const source=["insignia","shore"].map(name=>fs.readFileSync(path.join(__dirname,"../coast/"+name+".js"),"utf8")).join("\n");
const p={x:0,z:0,hp:100};
function field(view={}){
  // A CSS-pixel field with deliberately overlapping hero, controller and NPC
  // projections. Count actual node removals, not just a visibility predicate.
  class Part{
    constructor(){
      this.children=[];this.dataset={};this.style={setProperty(){}};
      this.classes=new Set();this.classList={toggle:(k,on)=>on?this.classes.add(k):this.classes.delete(k)};
    }
    get innerHTML(){return this.content;}
    set innerHTML(value){
      this.content=value;
      if(this.className==="crest-anchor"){
        const mark=new Part();
        mark.dataset.element=value.match(/data-element="([^"]+)"/)[1];
        this.children=[mark];this.firstElementChild=mark;
        return;
      }
      if(this.children.length)return;
      if(value==="<b></b><i></i>"){this.firstElementChild=new Part();this.lastElementChild=new Part();return;}
      this.children=[new Part(),new Part(),new Part(),new Part()];
      this.lastElementChild=this.children[3];this.children[2].firstChild=new Part();
    }
    append(x){this.children.push(x);}
    replaceChildren(...nodes){this.children=nodes;}
    remove(){this.removed=true;}
    insertAdjacentHTML(){}
    querySelector(q){const x=new Part();x.dataset.element="ice";this.refs??={};this.refs[q]=x;return x;}
    getBoundingClientRect(){return this.bounds||{top:0,left:0,width:390,height:700};}
    getElementsByClassName(){return this.children;}
    querySelectorAll(){return [];}
    setAttribute(){}
  }
  const ui={},by=k=>ui[k]??=new Part();
  const layer=by("field-labels");layer.clientWidth=390;layer.clientHeight=700;
  by("road-closure").hidden=true;
  by("beads").bounds={left:88,top:10,width:212,height:25};
  by("basic").bounds={left:280,top:570,width:110,height:108};
  by("roll").bounds={left:208,top:609,width:56,height:56};
  by("speak").hidden=true;
  by("quest").bounds={left:4,top:60,width:158,height:28};
  by("build-open").bounds={left:338,top:365,width:42,height:42};
  by("open-settings").bounds={left:274,top:124,width:106,height:36};
  by("show-map").bounds={left:274,top:12,width:106,height:106};
  by("resonate-use").hidden=by("bearing").hidden=true;
  by("bearing").bounds={left:4,top:95,width:158,height:28};
  const c={window:{},document:{getElementById:by,createElement:()=>new Part()},
    performance:{now:()=>2500},Coast:{waypoints:[],resources:{}},Rift:{order:[],skills:[],affinity:()=>1,elements:{}},
    CoastBalance:{live:{combat:{breakTime:6.5},growth:{salt:1}}}};
  vm.createContext(c);vm.runInContext(source,c);
  const m={x:0,z:2.86,site:{id:"stag",name:"stag",size:1,element:"ice",loot:"salt"},maxHp:210,hp:210,maxSt:46,st:46,red:0,broken:0};
  const game={state:{mobs:[m],player:p,cooldowns:{},drops:[],time:1,unlockedSkills:[],imprints:{}},
    available:v=>!v.dead&&!v.locked,stats:()=>({maxHp:100,enemyDefense:.5}),target:()=>m.z<=2.9?m:null,
    inCombat:()=>true,nearForge(){},reward:()=>({qty:1}),gainStats:()=>[{key:"attack",value:"+1"}],gainLabel(){},tagGain(){}};
  let end={x:195,y:361};
  const bearing=by("bearing");bearing.firstElementChild=new Part();bearing.lastElementChild=new Part();
  const hud=c.makeShoreHUD({ground:()=>0,groundVector:(x,z)=>({x,z}),bearing:(x,z)=>Math.atan2(x,z),screenPoint:(x,h,z)=>z===0?{x:195+x*20,y:428-h*22}:{x:end.x,y:end.y+(h?0:68)},...view});
  const run=(pt=end)=>{end=pt;hud.field(game);return layer.children.find(e=>e.dataset.mob==="stag"&&!e.removed);};
  return {c,game,run,m,bearing,layer,ui};
}
test("营地回血点在圈外标距离，站入后区分回血、满血、GM 暂停，进屋与离开即隐藏",()=>{
  let visible=true;
  const {c,game,layer,run}=field({visiblePin:()=>visible});
  game.state.mobs=[];game.state.player={...p};
  game.zone=()=>"plorant";c.Coast.warps={plorant:[0,0]};c.Coast.spring={radius:2.32};
  game.state.player.x=7;
  run();
  const pin=layer.children.find(el=>el.className==="spring-pin");
  assert.ok(pin&&!pin.hidden);
  assert.equal(pin.lastElementChild.textContent,"7 m");
  visible=false;run();assert.ok(pin.hidden);
  visible=true;game.state.player.x=0;run();
  assert.equal(pin.lastElementChild.textContent,"已满血");
  game.state.player.hp=33;run();
  assert.equal(pin.lastElementChild.textContent,"回复中");assert.ok(pin.classes.has("healing"));
  game.gm={flags:{stopRegen:true}};run();
  assert.equal(pin.lastElementChild.textContent,"回复暂停");assert.ok(!pin.classes.has("healing"));
  game.state.dwelling={inside:true};run();assert.ok(pin.hidden);
  game.state.dwelling=null;game.state.player.x=38;run();assert.ok(pin.hidden);
  assert.equal(layer.children.filter(el=>el.className==="spring-pin").length,1);
});
test("灯蕊蛾仅在播粉前摇给触角留出一行，其他血条不跟随抬高",()=>{
  const {m,run}=field();
  Object.assign(m.site,{wild:true,kind:"lanternmoth",labelHeight:2.92});
  const y=pin=>Number(pin.style.transform.match(/translate\(\d+px,(\d+)px/)[1]);
  const rest=y(run());
  m.warn={label:"灯蕊播粉"};
  const cast=run();
  assert.equal(cast.lastElementChild.textContent,"灯蕊播粉");
  assert.equal(y(cast),rest-25);
  m.warn=null;
  assert.equal(y(run()),rest);
  m.site.kind="shaleclaw";
  m.warn={label:"前爪掘扫"};
  assert.equal(y(run()),rest);
});
test("横屏眼高贴近目标时血条避开元素珠，头部出框仍保留，转身和隔墙时隐藏",()=>{
  const view={shoulder:1,visiblePin:()=>visible};
  let visible=true;
  const {run,layer}=field(view);
  layer.clientWidth=844;layer.clientHeight=390;
  const y=pin=>Number(pin.style.transform.match(/translate\(\d+px,(\d+)px/)[1]);
  const near=y(run({x:422,y:12}));
  assert.ok(near>=41+34);
  assert.equal(y(run({x:422,y:-8})),near);
  assert.equal(run({x:422,y:-100}),undefined);
  visible=false;
  assert.equal(run({x:422,y:90}),undefined);
  visible=true;
  assert.equal(y(run({x:422,y:122})),119);
  assert.equal(run({x:-844,y:780}),undefined);
});
test("首领属性与三项材料同时保留，切换角色配方和热改表后奖品同步更新",()=>{
  const {c,game,m,run}=field();
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../coast/progression.js"),"utf8"),c);
  const formulas={metalDrop:1,coreDrop:2,lordScroll:1};
  m.site.leader=true;
  game.catalogue={rift:{skills:[],palette:["fire"]},campaign:{tables:{formulas}}};
  const label=()=>run().children[0];
  const row=label(),materials=()=>label().children.at(-1).innerHTML;
  assert.match(row.innerHTML,/data-stat="attack"/);
  assert.match(materials(),/data-material="fire".*data-material="scroll".*data-material="alloy"/);
  game.hero="ric";game.catalogue.rift.palette=["dark"];
  assert.match(materials(),/data-material="dark"/);
  game.reward=()=>({qty:0});
  assert.match(materials(),/×2/);
  game.catalogue.campaign.tables.formulas={...formulas,coreDrop:7};
  assert.match(materials(),/×7/);
});
test("敌人或物件经过普攻和翻滚按钮时，两枚按钮都保持可见",()=>{
  const {run,m,ui}=field();
  const dim=key=>ui[key].classes.has("over-enemy");
  run({x:345,y:551});assert.ok(!dim("basic"));assert.ok(!dim("roll"));
  run({x:201,y:627});assert.ok(!dim("roll"));assert.ok(!dim("basic"));
  m.dead=true;run();assert.ok(!dim("roll"));
  m.dead=false;m.site.resource=true;run({x:345,y:551});assert.ok(!dim("basic"));
});
test("14m 的最近活体不受武器射程、资源桩或死亡对象影响",()=>{
  const {c,game,m}=field();
  const other={...m,z:12};
  game.state.mobs.push({...m,z:.05,dead:true},{...m,z:.4,site:{resource:true}},{...m,z:1,locked:true},other);
  assert.equal(c.nearestOpponent(game,p),m);
  m.z=12.4;assert.equal(c.nearestOpponent(game,p),other);
  m.z=14;other.z=15;assert.equal(c.nearestOpponent(game,p),m);
  m.z=14.01;assert.equal(c.nearestOpponent(game,p),undefined);
});
test("佩剑拉出射程后，满血目标收起韧性，保留原血条和元素节点",()=>{
  const {run,m}=field(),pin=run();assert.ok(pin);
  const [rail,poise]=pin.children.slice(1,3),badge=rail.children[0];
  for(const d of [2.91,3,3.4,4.9,7.5,13,14,3,2.8]){
    m.z=d;assert.equal(run(),pin);assert.ok(pin.classes.has("protected"));
    assert.equal(pin.children[1],rail);assert.equal(rail.children[0],badge);assert.equal(badge.hidden,false);
    assert.equal(pin.children[2],poise);assert.equal(poise.hidden,d>2.9);
  }
});
test("交战、受伤、染色、击溃和预警时血条固定跟随头顶，出屏即隐藏",()=>{
  for(const flags of [{aggressive:true},{hp:86},{red:5},{broken:2},{warn:{}}]){
    const {run,m}=field(),pin=run();Object.assign(m,flags,{z:18});
    for(const [x,y] of [[195,361],[38,67],[270,19],[386,105],[357,625],[0,699]]){
      assert.equal(run({x,y}),pin,JSON.stringify([flags,x,y]));
      assert.ok(pin.classes.has("protected"));assert.equal(pin.children[2].hidden,false);
      const [,u,v]=pin.style.transform.match(/translate\((\d+)px,(\d+)px/);
      assert.deepEqual([+u,+v],[x,y-3]);
    }
    for(const [x,y] of [[270,-19],[391,120],[-1,380],[110,701]])assert.equal(run({x,y}),undefined);
    assert.ok(pin.removed);
    const returned=run({x:195,y:361});
    m.dead=true;assert.equal(run(),undefined);assert.ok(returned.removed);
  }
});
test("角色和锻造台经过时，NPC 标签不再腾位置，靠屏幕边缘也能点到",()=>{
  const {ui,game,run}=field();
  game.state.running=true;game.inCombat=()=>false;
  const npc=new ui["play-hud"].constructor();
  npc.anchor={x:195,y:468};npc.textContent="埠头老猎人";
  ui["play-hud"].append(npc);
  run();
  const initial=npc.style.transform;
  assert.match(initial,/195px,468px/);
  game.nearForge=()=>({x:0,z:1});
  run({x:196,y:468});assert.equal(npc.style.transform,initial);
  npc.anchor={x:1,y:468};
  run();assert.match(npc.style.transform,/55px,468px/);
  assert.equal(npc.style.visibility,"");
});

test("暴露的核心按有效命中结算，换回本体时无血条残影",()=>{
  const {c,m,run}=field();
  c.window.GrandeRegion={combat:{vitals:m=>m.exposed?{maxHp:6,remaining:.25,labelHeight:2.72}:undefined}};
  m.maxHp=1900;m.hp=19;
  const el=run();
  m.broken=1.6;m.hp=6;m.exposed=true;
  assert.equal(run(),el);
  assert.equal(el.refs["div i"].style.transform,"scaleX(1)");
  assert.equal(el.children[2].firstChild.style.transform,"scaleX(0.75)");
  m.hp=3;run();
  assert.equal(el.refs["div i"].style.transform,"scaleX(0.5)");
  assert.equal(el.refs[".echo"].style.transitionDuration,"250ms");
  m.hp=380;m.exposed=false;m.broken=0;run();
  assert.equal(el.refs["div i"].style.transform,"scaleX(0.2)");
  assert.equal(el.refs[".echo"].style.transitionDuration,"0ms");
});
test("路标转向街角，距离仍指向目标，不把第一段长度标为全程",()=>{
  const {c,run,game,bearing}=field();
  game.state.guide={name:"沧渊",x:0,z:71};
  run();
  assert.equal(bearing.hidden,true);
  game.state.tracking=true;
  c.window.GrandeRegion=c.GrandeRegion={waypoint:()=>({x:8,z:0})};
  run();
  assert.equal(bearing.lastElementChild.textContent,"沧渊 71 m");
  assert.equal(bearing.firstElementChild.style.transform,"rotate("+Math.PI/2+"rad)");
  c.GrandeRegion.waypoint=()=>({x:6,z:3,distance:84.2});
  run();assert.equal(bearing.lastElementChild.textContent,"沧渊 85 m");
});
test("主角血条固定在脚下，重叠群怪给击溃目标让位，BREAK 从空向满恢复",()=>{
  const {run,m,layer,game}=field();
  const position=pin=>pin.style.transform.match(/translate\((\d+)px,(\d+)px/).slice(1).map(Number);
  for(const z of [4.2,2.9,1.1,8,14,2.5]){
    m.z=z;
    const enemy=run({x:195,y:378});
    const pilot=layer.children.find(v=>v.className==="vessel pilot");
    assert.deepEqual(position(pilot),[195,467]);
    assert.deepEqual(position(enemy),[195,375]);
    game.state.player.barrierTime=3;
  }
  delete game.state.player.barrierTime;
  const other={...m,member:1,x:2};
  m.group=other.group=[m,other];game.state.mobs.push(other);
  m.breakDuration=4;
  for(const left of [4,3,2,1]){
    m.broken=left;
    const pin=run({x:195,y:366});
    assert.equal(pin.children[2].firstChild.style.transform,"scaleX("+(1-left/4)+")");
    const pair=layer.children.filter(n=>n.dataset.mob==="stag"&&!n.removed);
    assert.equal(pair.length,2);
    assert.deepEqual(position(pin),[195,363]);
    const [x,y]=position(pair.find(v=>v!==pin));
    assert.equal(x,195);
    assert.ok(363-y>=22&&363-y<=42);
  }
});
test("物件开始扣血、与敌人重合或走过角色身边时，不卸载奖励或改变排版",()=>{
  const {run,m,layer,game}=field();
  const site={...m.site,id:"crate",resource:true,kind:"crate"};
  const crate={...m,site,maxSt:0,z:4};
  game.state.mobs.unshift(crate);
  const pin=run({x:96,y:301});assert.ok(pin.classes.has("protected"));
  const current=()=>layer.children.find(v=>v.dataset.mob==="crate"&&!v.removed);
  const node=current(),reward=node.children[0];
  assert.match(reward.innerHTML,/data-stat="attack"[^>]*><\/span>\+1/);
  for(const [hp,x,y] of [[210,195,361],[193,196,361],[66,195,458],[63,341,594],[8,96,301]]){
    crate.hp=hp;run({x,y});
    assert.equal(current(),node);
    assert.equal(node.children[0],reward);
    assert.equal(node.refs.b.textContent,String(hp));
    assert.equal(reward.hidden,false);
    assert.ok(!node.classes.has("compact"));
  }
  m.dead=true;run({x:96,y:301});assert.equal(current(),node);
  crate.dead=true;run();assert.equal(current(),undefined);
});
test("贴身交战和脱离都不切换玩家血条的锚点",()=>{
  const {run,m,layer,game}=field();
  const y=pin=>Number(pin.style.transform.match(/translate\(\d+px,(\d+)px/)[1]);
  m.aggressive=true;m.red=20;
  const enemy=run({x:160,y:371});
  const pilot=layer.children.find(v=>v.className==="vessel pilot");
  assert.equal(y(enemy),368);
  assert.equal(y(pilot),467);
  run({x:300,y:220});assert.equal(y(pilot),467);
  game.state.time+=.55;
  run({x:300,y:220});assert.equal(y(pilot),467);
});

test("清完一窝才出现一个冷却钟，怪物刷新就撤下，活体从不挂次数",()=>{
  const {run,m,layer,game}=field(),s=game.state;
  Object.assign(m.site,{x:0,z:3,charges:4,recharge:45,respawn:45});
  const active=()=>layer.children.filter(n=>!n.removed&&n.className==="recharge");
  const pos={x:98,y:237};
  m.remaining=4;s.cooldowns.stag=0;
  run(pos);assert.deepEqual(active(),[]);
  const other={...m,member:1,x:1};m.group=other.group=[m,other];s.mobs.push(other);
  m.awaitClear=m.dead=true;s.cooldowns.stag=s.time+45;
  run(pos);assert.deepEqual(active(),[]);
  m.awaitClear=false;other.dead=true;m.remaining=3;
  run(pos);assert.equal(active().length,1);
  const dial=active()[0];assert.equal(dial.dataset.daily,"3/4");
  assert.equal(dial.firstElementChild.textContent,"0:45");
  const v=dial.style.transform;
  s.time+=12;run(pos);assert.equal(active()[0],dial);
  assert.equal(dial.style.transform,v);assert.equal(dial.firstElementChild.textContent,"0:33");
  s.time+=33;other.dead=m.dead=false;run(pos);assert.deepEqual(active(),[]);
  assert.ok(!layer.children.some(n=>n.className==="site-dots"));
});
test("最后一次没有虚假的倒计时，实体掉落优先且空槽短显",()=>{
  const {run,m,game,layer}=field(),s=game.state,pos={x:120,y:245};
  const active=()=>layer.children.filter(n=>!n.removed&&n.className==="recharge");
  Object.assign(m.site,{x:0,z:3,charges:2,recharge:45,respawn:45});
  m.remaining=0;m.dead=true;s.cooldowns.stag=s.time+45;
  s.drops=[{kind:"core",x:.2,z:3}];run(pos);assert.equal(active().length,0);
  s.drops=[];s.time+=1;run(pos);const dial=active()[0];assert.ok(dial);
  assert.ok(dial.classes.has("empty"));assert.equal(dial.firstElementChild.textContent,"");
  s.time+=4;run(pos);assert.equal(active().length,0);
  s.cooldowns.stag=Infinity;
  run(pos);assert.equal(active().length,0,"无刷新时间的遭遇不挂空钟");
  m.remaining=1;
  run(pos);assert.equal(active().length,0,"不把无限冷却格式化为倒计时");
});

test("普攻圈仅由可攻击的活怪触发，守卫算怪，资源、隔墙和未解锁目标不算",()=>{
  const reveal=vm.runInNewContext(fs.readFileSync(path.join(__dirname,"../coast/view.js"),"utf8")+"\nshowsAttackRing");
  const {game,m}=field();
  game.inSight=mob=>!mob.blocked;
  const ring=(distance,showing=false,radius=4.2)=>{
    m.z=distance;return reveal(game,m,radius,showing);
  };
  assert.ok(ring(8));
  assert.equal(ring(8.1),false);
  assert.ok(ring(9.5,true));
  assert.equal(ring(9.6,true),false);
  assert.ok(ring(12,false,9),"长射程武器也在入射程之前提示");
  m.site.hazard=true;
  assert.ok(ring(3),"高危区的守卫仍是敌人");
  for(const [subject,key] of [[m.site,"resource"],[m,"dead"],[m,"locked"],[m,"blocked"]]){
    subject[key]=true;
    assert.equal(ring(.3,true),false,key);
    subject[key]=false;
  }
});

test("过肩和第一人称血条固定在屏幕下方，竖屏让出右手操作区",()=>{
  for(const [width,height,x,y] of [[1320,650,660,621],[390,844,90,807],[844,390,422,373]]){
    for(const shoulder of [.7,1]){
      const {run,layer}=field({shoulder});
      layer.clientWidth=width;layer.clientHeight=height;
      run();
      const pilot=layer.children.find(v=>v.className==="vessel pilot");
      assert.ok(pilot.classes.has("docked"));
      assert.equal(pilot.hidden,false);
      assert.equal(pilot.style.transform,"translate("+x+"px,"+y+"px) translate(-50%,-100%)");
    }
  }
});

test("拾取指引使用实际拾取半径，在触达前不提前收起",()=>{
  const {run,game,bearing}=field();
  game.state.mobs=[];
  const formulas={pickupRadius:2.4};
  game.catalogue={campaign:{tables:{formulas}}};
  game.state.tracking=true;
  game.state.guide={name:"火晶髓",x:0,z:2.65,pickup:true};
  run();assert.equal(bearing.hidden,false);
  assert.equal(bearing.lastElementChild.textContent,"火晶髓 3 m");
  game.state.guide.z=2.4;
  run();assert.equal(bearing.hidden,true);
  formulas.pickupRadius=2.35;
  run();assert.equal(bearing.hidden,false);
});

test("普通怪待机、锁定、受伤、染色、预警和退战复用血条内同一元素挂点",()=>{
  const {game,m,run}=field();
  game.inCombat=()=>false;m.z=8;
  const pin=run();
  assert.ok(pin.classes.has("idle")&&pin.children[0].hidden&&pin.refs.b.hidden);
  const badge=pin.children[1].children.find(child=>child.className==="crest-anchor");
  assert.equal(badge.hidden,false);
  assert.equal(pin.refs["div i"].style.transform,"scaleX(1)");
  assert.equal(badge.firstElementChild.dataset.element,"ice");
  for(const [key,value] of [["z",2],["hp",105],["red",12],["warn",{label:"冲锋"}],["aggressive",true]]){
    const old=m[key];
    m[key]=value;
    assert.equal(run(),pin);assert.ok(!pin.classes.has("idle")&&pin.refs.b.hidden,key);
    assert.equal(badge.hidden,false,key);
    m[key]=old;
    assert.ok(run().classes.has("idle"));
    assert.equal(pin.children[1].children[0],badge);
    assert.equal(badge.hidden,false,key);
    assert.equal(pin.children[0].hidden,true,key);
  }
  const resource=field();
  resource.m.site.resource=true;
  assert.equal(resource.run().refs.b.textContent,"210");
  assert.ok(!resource.run().children[1].children.some(n=>n.className==="crest-anchor"));
});

test("元素换色、贴边裁剪、死亡和回场不会留下旧标，首领和精英保留血条",()=>{
  for(const flags of [{},{isBoss:true},{elite:true},{leader:true}]){
    const {run,m,layer}=field();
    Object.assign(m.site,flags);m.z=8;
    const el=run(),rail=el.children[1],anchor=rail.children[0];
    assert.equal(anchor.hidden,false);
    m.site.element="wind";m.aggressive=true;
    assert.equal(run(),el);
    assert.equal(rail.children.length,1);
    assert.equal(anchor.firstElementChild.dataset.element,"wind");
    assert.ok(!anchor.hidden);
    layer.clientHeight=278;
    run({x:134,y:4});
    assert.equal(anchor.hidden,!flags.elite);
    run({x:132,y:72});assert.ok(!anchor.hidden);
    assert.equal(run({x:400,y:55}),undefined);
    assert.ok(el.removed);
    m.aggressive=false;
    const next=run({x:108,y:95});
    assert.notEqual(next,el);
    assert.equal(next.children[1].children[0].hidden,false);
    m.dead=true;assert.equal(run(),undefined);assert.ok(next.removed);
  }
});

test("四只满血同屏群怪各有一条带元素的血条，靠在一起和手机贴边时不相互盖住",()=>{
  const {m,game,run,layer}=field();
  game.reward=()=>assert.fail("待机群怪没有掉落预告");
  const pack=game.state.mobs=Array.from({length:4},(_,member)=>({...m,z:9+member,member}));
  for(const n of pack)n.group=pack;
  const live=()=>layer.children.filter(el=>el.dataset.mob==="stag"&&!el.removed);
  for(const [w,h,x,y] of [[390,700,195,332],[844,390,4,187],[417,236,414,190]]){
    layer.clientWidth=w;layer.clientHeight=h;
    run({x,y});
    const pins=live();
    assert.equal(pins.length,4);
    const bounds=pins.map(pin=>{
      assert.ok(pin.classes.has("pack")&&pin.classes.has("idle"));
      const [prize,rail,stamina]=pin.children;
      assert.ok(prize.hidden&&pin.refs.b.hidden&&stamina.hidden);
      assert.equal(rail.children.length,1);
      assert.equal(rail.children[0].hidden,false);
      assert.equal(rail.children[0].firstElementChild.dataset.element,"ice");
      const [u,v]=pin.style.transform.match(/translate\((\d+)px,(\d+)px/).slice(1).map(Number);
      assert.ok(u-33>=0&&u+20<=w&&v-11>=0&&v+5<=h);
      return [u,v];
    });
    for(const [i,[u,v]] of bounds.entries())for(const [a,b] of bounds.slice(0,i))
      assert.ok(Math.abs(a-u)>=53||Math.abs(b-v)>=16,JSON.stringify(bounds));
  }
  pack[1].dead=true;pack[2].locked=true;pack[3].hp=0;
  run({x:115,y:167});assert.equal(live().length,1);
});

test("野外和临时遭遇共享生命条，视线不通、超出视距和无有效血量时整组移除",()=>{
  const {m,game,run}=field();
  m.site.wild=true;m.eventMob=true;
  m.z=38;
  let clear=true;
  game.inSight=()=>clear;
  const pin=run();
  assert.ok(pin.classes.has("idle")&&!pin.children[1].children[0].hidden);
  clear=false;assert.equal(run(),undefined);assert.ok(pin.removed);
  clear=true;m.z=38.01;assert.equal(run(),undefined);
  m.z=12;m.maxHp=0;assert.equal(run(),undefined);
  m.maxHp=210;m.site.element="none";
  assert.equal(run().children[1].children[0].firstElementChild.dataset.element,"none");
  game.state.dwelling={inside:true};assert.equal(run(),undefined);
  game.state.dwelling=null;game.state.reach={isolated:true};assert.equal(run(),undefined);
});

test("跨区后按当前怪物的归属地区取头顶高度，独立地区仍可单独运行",()=>{
  const {c,m,run}=field({screenPoint:(x,h)=>({x:185,y:375-h*50})});
  Object.assign(m.site,{home:"plorant",labelHeight:3.2});
  c.window.GrandeRegion={pinHeight:()=>2};
  c.GrandeWorld={get:id=>id==="plorant"?{pinHeight:()=>1.5}:undefined};
  assert.match(run().style.transform,/185px,297px/);
  delete c.GrandeWorld;
  assert.match(run().style.transform,/185px,272px/);
});

test("精英头顶保留强化双槽，永不预告掉落，贴边时让开小地图和珠槽",()=>{
  const {m,run,game,ui}=field();
  ui.quest.hidden=true;
  m.site.elite=true;
  game.reward=()=>assert.fail("精英头顶不需要获取掉落");
  const pin=run();
  assert.equal(pin.className,"vessel elite");
  assert.ok(!pin.classes.has("idle")&&pin.children[0].hidden&&pin.refs.b.hidden&&!pin.children[2].hidden);
  const pos=pt=>run(pt).style.transform.match(/translate\((\d+)px,(\d+)px/).slice(1).map(Number);
  const [x,y]=pos({x:196,y:35});
  assert.ok(x===196&&y-26>=35);
  const [right]=pos({x:384,y:292});
  assert.ok(right+70<=390);
  m.hp=87;m.z=8;
  assert.deepEqual(pos({x:195,y:361}),[195,358]);
  assert.equal(pin.refs["div i"].style.transform,"scaleX("+(87/210)+")");
  assert.ok(pin.children[0].hidden);
});
