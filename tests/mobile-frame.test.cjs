"use strict";
const {readFileSync}=require("node:fs");
const assert=require("node:assert/strict");
const {test}=require("node:test");
const vm=require("node:vm");
const script=readFileSync(require.resolve("../coast/controllers/opening.js"),"utf8");

function device(handset,horizontal,preference){
  const items=new Map(),storage=new Map([["astral-coast-aspect",preference]]);
  const query=matches=>({matches,addEventListener(event,fn){assert.equal(event,"change");this.change=value=>{this.matches=value;fn()};}});
  const fit=query(handset),landscape=query(horizontal);
  const element=()=>({classList:{add(){},toggle(k,v){this[k]=v}},setAttribute(k,v){this[k]=v}});
  const by=id=>{if(!items.has(id))items.set(id,element());return items.get(id);};
  const ctx={window:{matchMedia:q=>q.includes("orientation")?landscape:fit},matchMedia:()=>({matches:false}),
    URLSearchParams,navigator:{},document:{getElementById:by,body:element(),createElement:element,head:{append(){}}},
    Grande:{haart:false}};
  vm.runInNewContext(script,ctx);
  const ui=ctx.createCoastOpening({location:{search:""},store:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  return {fit,landscape,ui,saved:()=>storage.get("astral-coast-aspect"),isWide(wide){
    assert.equal(by("app").classList.wide,wide);
    assert.equal(by("orientation")["aria-pressed"],String(wide));
    assert.equal(by("portrait")["aria-pressed"],String(!wide));
  }};
}
test("旧档横屏偏好不会压缩手机竖屏，旋转或切回宽窗口不篡改偏好",()=>{
  const d=device(true,false,"wide");d.isWide(false);
  d.landscape.change(true);d.isWide(true);
  d.landscape.change(false);d.isWide(false);
  d.ui.orient(false);assert.equal(d.saved(),"wide");
  d.fit.change(false);d.isWide(true);
  d.ui.orient(false);assert.equal(d.saved(),"tall");
  d.landscape.change(true);d.isWide(false);
  d.fit.change(true);d.isWide(true);
});
test("横屏手机首次进入沿用实际宽高，桌面手选比例保留",()=>{
  device(true,true,"tall").isWide(true);
  const d=device(false,true,"tall");d.isWide(false);
  d.ui.orient(true);d.isWide(true);
  assert.equal(d.saved(),"wide");
});
