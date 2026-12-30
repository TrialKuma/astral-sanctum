"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");

function setup(){
  const {ctx,Coast,CoastStoryView,CoastTuning,Expedition,storage}=boot({
    wild:{loaded:()=>true,has:()=>true,warm(){}}
  });
  const noop=()=>{},nodes=new Map();
  function element(){
    const subs=new Map();
    return {hidden:false,dataset:{},children:[],classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},
      setAttribute:noop,focus:noop,append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=xs},
      querySelector(q){if(q==="figure")return null;if(!subs.has(q))subs.set(q,element());return subs.get(q)},
      get firstElementChild(){return this.children[0]},get lastElementChild(){return this.children.at(-1)},
      click(){this.onclick?.({target:this})},showModal(){this.open=true},close(){this.open=false}
    };
  }
  function by(id){if(!nodes.has(id))nodes.set(id,element());return nodes.get(id)}
  Object.assign(ctx.document,{getElementById:by,createElement:element,body:by("body")});
  const talk=by("speak"),lift=by("reach-lift");
  talk.append(element(),element());
  const campaign=Expedition.create();
  campaign.save();
  const trial=()=>Expedition.create({trialProfile:CoastTuning.defaults()});
  const g=trial(),s=g.state;
  const receipts=[],book={loot:(name,items)=>receipts.push({name,items}),showRegion:noop,
    syncTasks:()=>assert.fail("试跑不推进普通任务")};
  const view={screenPoint:()=>({x:306,y:302}),ground:()=>0,visiblePin:()=>true,
    facilityLabel:r=>r.action,useFacility:owner=>{assert.equal(owner,s);return true}};
  const story=CoastStoryView.connect(campaign,view,noop,()=>{
    const owner=session;owner.setRunning(false);
    return ()=>owner.setRunning(true);
  },undefined,book);
  let session=g;
  function render(current=g){
    session=current;story.update(false,false,current);
    assert.ok(by("quest").hidden);
    assert.equal(story.advice,null);
    return talk.hidden?"":talk.lastElementChild.textContent;
  }
  const finish=()=>{
    assert.ok(story.active&&!session.state.running);
    while(story.active)story.advance();
    assert.ok(session.state.running);
  };
  return {g,s,ctx,trial,campaign,story,by,talk,lift,finish,Coast,storage,receipts,render};
}

test("GM 魔晶升降台双向运行，多层菜单及迟到的楼层点击只属于开菜单的那次试跑",()=>{
  const {s,g,talk,render,lift,Coast,campaign,trial}=setup();
  Object.assign(s.player,{x:-1474,z:335});
  assert.match(render(),/登上博洛伦特纳大学院/);
  for(const [k,v] of [["aim",{}],["fallenAt",0],["recoverUntil",3],["building",true],["running",false],["travel",{}]]){
    const old=s[k];s[k]=v;talk.click();assert.ok(!s.reach.active,k);
    assert.equal(render(),"",k);s[k]=old;render();
  }
  assert.equal(render(null),"");talk.click();assert.ok(!s.reach.active);
  render();talk.click();assert.equal(s.reach.location(),"南庭学舍");
  assert.equal(render(),"返回三陆大集市");
  talk.click();assert.ok(!s.reach.active);
  assert.ok(!campaign.state.reach.active);
  function enter(g){
    const s=g.state,b=Coast.reaches.campus,pad=b.plan.pads.find(a=>a.group==="封晶院"&&a.k===0);
    const point=b.point(pad.x,pad.z);
    Object.assign(s.player,point);
    s.reach=Coast.reaches.bind(s.player,{...point,reachHeight:0,reachId:b.id},()=>true);
    assert.equal(render(g),"选择楼层 · 封晶院");talk.click();
    assert.ok(lift.open&&!s.running);
    return lift.querySelector("div").children[0];
  }
  const old=enter(g);
  old.click();assert.equal(s.reach.level,42);assert.ok(s.running);
  const fresh=trial(),button=enter(fresh);
  old.click();assert.ok(lift.open&&!fresh.state.running);
  assert.equal(fresh.state.reach.level,0);
  button.click();assert.equal(fresh.state.reach.level,42);
});

test("GM 四区宝箱各结算一次，材料跟随出战角色，事件、普通 NPC 与重开试跑相互隔离",()=>{
  const {g,s,ctx,trial,campaign,render,talk,storage,receipts,Coast,finish,story}=setup();
  // Loading another hero can cache that hero's table hash, independently
  // of the campaign journal and of any interaction with a chest.
  const journals=()=>[...storage].filter(([key])=>!key.endsWith("-tables-hash"));
  const saved=journals();
  assert.ok(saved.some(([key])=>key.endsWith("-save")));
  const outdoor=g.supplies.chests.filter(a=>a.level===undefined);
  assert.equal(outdoor.length,8);
  for(const [i,a] of outdoor.entries()){
    if(i===1)assert.ok(g.requestSwitchHero("haart").ok);
    Object.assign(s.player,{x:a.x,z:a.z+1.8});
    assert.equal(render(),"打开 · "+a.name);
    talk.click();talk.click();
    assert.equal(receipts.length,i+1);
    assert.equal(receipts[i].name,a.name);
    assert.ok(s.worldEvents[a.id]&&!campaign.state.worldEvents[a.id]);
    assert.ok(!render().includes(a.name));
  }
  assert.equal(s.materials.scroll,4);
  assert.ok(g.requestSwitchHero("knibbs").ok);
  assert.equal(s.materials.scroll,0);assert.equal(s.materials.alloy,1);
  const npc=ctx.Prologue.npcs.find(n=>n.id==="hunter");
  Object.assign(s.player,{x:npc.x,z:npc.z+1});
  assert.match(render(),/埠头老猎人/);talk.click();finish();
  assert.ok(s.story.hunter&&!campaign.state.story.hunter);
  for(const id of ["altar-plorant","trial-plorant","adv-plorant"]){
    const e=Coast.worldEvents.find(a=>a.id===id);
    Object.assign(s.player,{x:e.x,z:e.z+1});
    assert.ok(render().includes(e.name));talk.click();
    if(story.active)finish();
    assert.ok(s.worldEvents[id]||s.activeEvent?.id===id);
    assert.ok(!campaign.state.worldEvents[id]&&!campaign.state.activeEvent);
  }
  const fresh=trial();
  Object.assign(fresh.state.player,{x:outdoor[0].x,z:outdoor[0].z+1.8});
  assert.ok(render(fresh).includes(outdoor[0].name));
  assert.ok(!fresh.state.story.hunter&&!fresh.state.worldEvents["altar-plorant"]);
  assert.deepEqual(journals(),saved);
});

test("GM 天衡院值夜员、设施与读回执按楼层和试跑时钟结算，不写入普通档",()=>{
  const {s,g,ctx,render,talk,campaign,receipts,storage,finish}=setup();
  const saved=[...storage],court=ctx.MeridianCourt;
  function hall(x,z,floor=0){
    Object.assign(s.player,{x:s.court.X+x,z:s.court.Z+z});
    s.court=court.bind(s.player,ctx.Grande.guildX,floor*court.plan.H);
    return render();
  }
  assert.match(hall(1,7.2),/值夜员/);talk.click();finish();
  assert.ok(s.story["court-duty"]);
  assert.equal(hall(-3.35,6.9),"打开 · 值房补给箱");talk.click();
  assert.equal(hall(7.8,9,2),"查看 · 回执箱");talk.click();finish();
  assert.equal(receipts.length,1);
  for(const i of [1,2]){
    const room=court.plan.rooms[i];
    assert.equal(hall(room.x,room.z,room.k),room.action);talk.click();
  }
  assert.ok(g.supplies.unlocked());
  assert.equal(hall(7.8,9,2),"打开 · 回执箱");talk.click();
  assert.equal(receipts.length,2);assert.notEqual(render(),"读回执");
  s.time+=1.3;
  assert.equal(render(),"读回执");talk.click();finish();
  assert.ok(s.story["receipt-open"]);assert.notEqual(render(),"读回执");
  assert.ok(!campaign.state.story["receipt-open"]&&!campaign.supplies.unlocked());
  assert.deepEqual([...storage],saved);
});
