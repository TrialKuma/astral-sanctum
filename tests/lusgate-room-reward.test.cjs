"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const boot=require("./helpers/campaign.cjs");

// Native dialog.close() clears .open immediately but fires "close" in a
// later task. Keep the story, inventory, session and rewards real here.
function fixture(){
  const {ctx,Expedition,CoastStoryView,createCoastSession}=boot();
  const pending=[],nodes=new Map(),noop=()=>{};
  function element(){
    const queries=new Map(),listeners=new Set();
    return {
      children:[],style:{},dataset:{},classList:{toggle:noop,contains:()=>false},
      setAttribute:noop,focus:noop,hidden:false,open:false,
      append(...items){this.children.push(...items);},
      prepend(...items){this.children.unshift(...items);},
      replaceChildren(...items){this.children=items;},
      get firstElementChild(){return this.children[0];},
      get lastElementChild(){return this.children.at(-1);},
      querySelectorAll(){return [];},
      querySelector(q){
        if(q==="figure")return null;
        if(!queries.has(q))queries.set(q,element());
        return queries.get(q);
      },
      addEventListener(type,fn){if(type==="close")listeners.add(fn);},
      click(){this.onclick?.({target:this});},
      showModal(){assert.equal(this.open,false);this.open=true;},
      close(){
        if(!this.open)return;
        this.open=false;
        pending.push(()=>{for(const f of listeners)f();this.onclose?.();});
      }
    };
  }
  function by(id){
    if(!nodes.has(id))nodes.set(id,element());
    return nodes.get(id);
  }
  Object.assign(ctx.document,{createElement:element,getElementById:by,body:by("body")});
  by("speak").append(element(),element());
  for(const name of ["lusgate","field-book"]){
    const file=path.join(__dirname,"../coast/controllers",name+".js");
    vm.runInContext(fs.readFileSync(file,"utf8"),ctx,{filename:file});
  }
  const game=Expedition.create();
  assert.ok(game.warpToZone("lusgate"));
  const session=createCoastSession({ordinaryGame:game,clearInput:noop,renderMap:noop,redraw:noop});
  session.setMode(false);
  const book=ctx.createCoastFieldBook({session,atlas:{},redraw:noop});
  const story=CoastStoryView.connect(game,{visiblePin:()=>false},noop,session.pause,undefined,book);
  const s=game.state,w=s.arch.world,land=ctx.SunWalk.terrain;
  const finish=()=>{
    for(let i=0;i<500&&w.mode;i++)w.advance(1/60);
    assert.equal(w.mode,"");
  };
  function approach(h){
    const d=h.doors[0],spot=d.at(1.86),q=land.sample(spot.x,spot.z);
    Object.assign(w.p,spot,q,{on:false,camY:q.y,home:undefined});
    assert.ok(w.visit(d));finish();
    assert.ok(w.toFitting(h.pieces.find(p=>p.action)));finish();
    assert.equal(w.home,h);
  }
  const menu=by("reach-lift");
  function options(){
    story.update(true,false,game);
    by("speak").click();
    assert.ok(menu.open&&!s.running);
    return menu.querySelector("div").children;
  }
  return {s,by,book,session,approach,options,T:ctx.LusgateTour,H:land.houses.byId,
    flush(){while(pending.length)pending.shift()();}};
}
const text=e=>typeof e==="string"?e:(e.textContent||"")+e.children.map(text).join("");
const claim=rows=>rows.find(button=>/领取工坊补给|交回巡路图/.test(text(button)));

test("两间工坊和守望厅都显示已到账明细，旧菜单的 close 不会提前恢复游戏",()=>{
  const {s,by,book,approach,options,T,H,flush}=fixture();
  for(const h of H.filter(h=>h.role==="saddler"||h.role==="hall")){
    const hall=h.role==="hall",flag=hall?T.reward:T.supply(h);
    if(hall)for(const q of T.seals)s.worldEvents[q.id]=true;
    approach(h);
    const before={...s.materials},button=claim(options());
    assert.ok(button);
    button.click();button.click();
    assert.ok(book.isOpen);
    flush();
    assert.ok(s.worldEvents[flag]&&book.isOpen&&!s.running);
    assert.equal(by("field-book").dataset.page,"loot");
    assert.match(text(by("book-body")),hall?/巡路图收录.*术式残卷\+1.*晶髓\+1/:/鞍具工坊补给.*星纹锻材\+1/);
    assert.equal(s.materials[hall?"scroll":"alloy"]-before[hall?"scroll":"alloy"],1);
    const paid={...s.materials};
    by("field-book").querySelector("footer").firstElementChild.click();
    assert.equal(by("field-book").dataset.page,"bag");
    by("book-close").click();flush();
    assert.ok(!book.isOpen&&s.running);
    assert.equal(claim(options()),undefined);
    by("reach-lift").close();flush();
    assert.deepEqual({...s.materials},paid);
  }
});

test("另一层暂停未释放时，关闭工坊菜单不会耗掉补给",()=>{
  const {s,session,book,approach,options,T,H,flush}=fixture();
  const h=H.find(h=>h.role==="saddler");
  approach(h);
  const button=claim(options()),resume=session.pause(),before=s.materials.alloy;
  button.click();flush();
  assert.ok(!s.running&&!book.isOpen&&!s.worldEvents[T.supply(h)]);
  assert.equal(s.materials.alloy,before);
  resume();
  claim(options()).click();flush();
  assert.ok(book.isOpen&&s.worldEvents[T.supply(h)]);
  assert.equal(s.materials.alloy,before+1);
});
