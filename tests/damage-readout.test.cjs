"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const boot=require("./helpers/campaign.cjs");

const shore=fs.readFileSync(path.join(__dirname,"../coast/shore.js"),"utf8");
class Node{
  constructor(){this.children=[];this.dataset={};this.style={setProperty(k,v){this[k]=v;}};}
  set textContent(s){this.children=[];this.value=s;}
  get textContent(){return this.children.length?this.children.map(n=>n.textContent).join(""):this.value||"";}
  replaceChildren(...nodes){this.children=nodes;this.value="";}
  append(n){this.children.push(typeof n==="string"?{textContent:n}:n);}
  setAttribute(k,v){this[k]=v;}
  removeAttribute(k){delete this[k];}
}

function field(){
  const layer=new Node(),draw=vm.runInNewContext(shore+"\nDamageReadout.layout",{
    window:{GrandeInsignia:{attribute:k=>'<span data-stat="'+k+'"></span>'}},document:{createElement:()=>new Node()}
  });
  const add=(event,x=195,y=320)=>{
    const n=new Node();
    n.anchor={x,y,event};n.textContent=event.text;layer.append(n);
    return n;
  };
  const render=(boxes=[],w=390,h=780,receipt)=>draw(layer,boxes,[195,390,19,28],w,h,56,receipt);
  return {layer,add,render};
}

test("触发 BREAK 的白字按击溃前结算，下一发弱点超暴击二档，日志仍保留中文",()=>{
  const {Expedition,CoastTuning,Rift}=boot({hero:"knibbs",run:"readout"});
  const g=Expedition.create({trialProfile:CoastTuning.defaults()}),s=g.state,p=s.player;
  const m=s.mobs.find(m=>m.site.id==="dock-salt");
  for(const other of s.mobs)if(other!==m){other.dead=true;s.cooldowns[other.site.id]=Infinity;}
  for(const flag of ["freezeFoes","stopBasic","freeCast","stopRegen"])g.gm.setFlag(flag,true);
  Object.assign(m,{x:p.x+2,z:p.z-2,st:1,red:1,heat:6,hp:1e5,maxHp:1e5,simCrit:"normal"});
  g.gm.setFlag("stopBasic",false);p.shotCd=0;
  for(let j=0;j<120&&!m.broken;j++)g.step(1/120);
  assert.ok(m.broken>0);
  g.gm.setFlag("stopBasic",true);
  const basic=s.effects.find(e=>e.kind==="number"&&e.weight);
  assert.equal(basic.broken,false);assert.equal(basic.element,"none");assert.equal(basic.color,"#ffffff");
  assert.match(basic.digits,/^\d+$/);
  assert.equal(basic.x,m.x);assert.equal(basic.z,m.z);
  const call=s.effects.find(e=>e.kind==="number"&&e.text==="BREAK");
  assert.ok(call);assert.equal(call.digits,undefined);
  m.simCrit="super";
  assert.ok(g.begin(Rift.index("N01"))&&g.cast(m.x,m.z));
  for(let j=0;j<55;j++)g.step(1/120);
  const burst=s.effects.find(e=>e.kind==="number"&&e.skill===Rift.index("N01"));
  assert.ok(burst.broken&&burst.crit);assert.equal(burst.affinity,"weak");
  assert.equal(burst.x,m.x);assert.equal(burst.z,m.z);
  assert.equal(burst.element,"fire");assert.equal(burst.text,"超暴击 克制 "+burst.digits);
  // Later changes to the enemy do not recolour earlier numbers.
  m.broken=0;m.site={...m.site,element:"fire"};
  const ui=field(),first=ui.add(basic),last=ui.add(burst);
  ui.render();
  assert.equal(first.dataset.tier,"0");assert.equal(first.textContent,basic.digits);
  assert.equal(last.dataset.tier,"2");assert.equal(last.textContent,"WEAK CRIT "+burst.digits+"!");
  assert.notEqual(first.children[0].className,"break-focus");
  assert.equal(last.children[1].className,"break-focus");
});

test("弱点与暴击共用一档，抵抗不加档，击溃另加一档，所有数字和分隔符都可用",()=>{
  const ui=field(),n=ui.add({});
  const sizes=[];
  for(const [affinity,crit,broken,tier,mark] of [
    ["normal",false,false,0,""],["resist",false,false,0,"RESIST"],
    ["weak",false,false,1,"WEAK"],["normal",true,false,1,"CRIT"],
    ["resist",true,false,1,"RESIST CRIT"],["weak",true,false,1,"WEAK CRIT"],
    ["normal",false,true,1,""],["resist",false,true,1,"RESIST"],
    ["normal",true,true,2,"CRIT"],["weak",false,true,2,"WEAK"],["weak",true,true,2,"WEAK CRIT"]
  ]){
    n.anchor.event={digits:"1,097",crit,broken,affinity,element:"ice",t:.08};
    ui.render();
    assert.equal(n.dataset.tier,String(tier));
    assert.equal(n.textContent,(mark?mark+" ":"")+"1,097"+(crit?"!":""));
    assert.equal(n.children.at(-1).className==="break-focus",broken);
    if(mark)assert.notEqual(n.children[0].className,"break-focus");
    const size=parseFloat(n.style.fontSize);sizes[tier]??=size;assert.equal(size,sizes[tier]);
  }
  assert.ok(sizes[0]<sizes[1]&&sizes[1]<sizes[2]);
});

test("聚光只加在击溃后的数字背面，六元素和无属性共用前后的纯色字形",()=>{
  const ui=field(),n=ui.add({});
  const rows=new Set();
  for(const element of ["none","earth","light","fire","ice","wind","dark"]){
    n.anchor.event={digits:"12,345,678,901",element,t:.2};
    ui.render();
    assert.equal(n.dataset.ink,element);assert.equal(n.textContent,"12,345,678,901");
    const positions=()=>n.children[0].children.map(d=>d.style.backgroundPosition);
    const plain=positions();
    rows.add(plain[0]);
    n.anchor.event={...n.anchor.event,broken:true};
    ui.render();
    assert.equal(n.children[0].className,"break-focus");
    assert.deepEqual(positions(),plain);
  }
  assert.equal(rows.size,7);
  const sheet=decodeURIComponent(ui.layer.style["--hit-sheet"]);
  assert.doesNotMatch(sheet,/Gradient|<filter/);
  for(const color of ["ffffff","ff795f","82d6ff","66dcb0","d38c51","c29afe","fff2af"]){
    assert.ok(sheet.includes('fill="#'+color+'"'));
  }
  assert.doesNotMatch(sheet,/stroke="#ffcb44"/i);
});

test("同一击的节点只绘制一次，空伤害、治疗、格挡和下一次普攻不继承上一个标记",()=>{
  const ui=field(),n=ui.add({digits:"100",crit:true,broken:true,element:"dark",t:.08});
  ui.render();
  const digits=n.children[1];n.anchor.event.t=.14;ui.render();
  assert.equal(n.children[1],digits);
  n.anchor.event={digits:"",text:""};ui.render();assert.ok(n.hidden);
  for(const text of ["+38","格挡 −7","BREAK"]){
    n.anchor.event={text,color:"#ffdf89",size:22};ui.render();
    assert.equal(n.textContent,text);assert.equal(n.dataset.tier,undefined);assert.ok(!n.hidden);
    assert.equal(n.className,text==="BREAK"?"notice hit-break":"notice hit-note");
  }
  assert.ok(ui.layer.style["--hit-seal"]);
  const sealAt=n.style.translate;
  n.anchor.x+=80;n.anchor.y-=120;ui.render();
  assert.equal(n.style.translate,sealAt);
  n.anchor.event={digits:"18",element:"none"};ui.render();
  assert.equal(n.className,"damage hit-readout");
  assert.equal(n.textContent,"18");assert.equal(n.dataset.tier,"0");assert.equal(n.dataset.ink,"none");
  assert.notEqual(n.children[0].className,"break-focus");
});

test("八个方向的每一击都从目标处向外延伸，左右手与暴击不改变方向",()=>{
  for(const [dx,dy] of [[80,0],[60,70],[0,80],[-60,70],[-80,0],[-60,-70],[0,-80],[60,-70]]){
    const x=195+dx,y=390+dy;
    const ui=field(),n=ui.add({},x,y);
    for(const side of [-1,1])for(const crit of [true,false]){
      n.anchor.event={digits:"42",skill:-1,side,crit};
      ui.render();
      const [u,v]=n.lane;
      assert.ok((u-x)*dx+(v-y)*dy>0);
      assert.ok(Math.abs((u-x)*dy-(v-y)*dx)<Math.hypot(dx,dy));
    }
  }
});

test("拾取属性时只在角色右边显示收益图标和增量，多种属性保留各自的单位",()=>{
  const {Expedition,CoastTuning}=boot({hero:"knibbs",run:"receipt"});
  const g=Expedition.create({trialProfile:CoastTuning.defaults()}),s=g.state,p=s.player;
  const attack=g.stats().baseAtk;
  s.drops.push({sx:p.x,sz:p.z,loot:"salt",qty:1,life:.18,spawnAt:s.time});
  for(let i=0;i<30;i++)g.step(1/120);
  const e=s.effects.find(e=>e.gains);
  assert.equal(g.stats().baseAtk,attack+1);
  assert.equal(e.text,"攻击力 +1");
  const ui=field(),n=ui.add(e,80,40);ui.render();
  assert.equal(n["aria-label"],e.text);
  assert.equal(n.textContent,"+1");
  assert.match(n.children[0].innerHTML,/data-stat="attack"/);
  assert.ok(n.lane[0]-n.lane[2]>195+19);assert.equal(n.lane[1],390);
  const second=ui.add({text:"魔力 +2% · 回复 +1/秒",gains:[{key:"magic",value:"+2%"},{key:"regen",value:"+1/秒"}]});
  ui.render();assert.equal(second.textContent,"+2%+1/秒");assert.equal(second.children.length,2);
  assert.equal(second.lane[0]-second.lane[2],n.lane[0]-n.lane[2]);
  assert.ok(Math.abs(second.lane[1]-n.lane[1])>=second.lane[3]+n.lane[3]);
  n.anchor.event={digits:"15",element:"none"};ui.render();
  assert.equal(n["aria-label"],undefined);assert.equal(n.textContent,"15");
});

test("大横屏的增量、图标与避让区同步变大，转回手机尺寸后恢复紧凑排版",()=>{
  const ui=field(),event={text:"魔力 +4%",gains:[{key:"magic",value:"+4%"}]};
  const a=ui.add(event),b=ui.add({...event});
  for(const [w,h,size] of [[2550,1268,26],[1920,1080,23],[3840,2160,26],[844,390,13],[710,1270,13]]){
    const y=h*.59;
    ui.render([],w,h,[w*.5,y,50]);
    assert.equal(a.style.fontSize,size+"px");
    assert.equal(a.textContent,"+4%");
    assert.ok(a.lane[0]-a.lane[2]>w*.5+50);
    assert.ok(a.lane[2]>size*1.8&&a.lane[3]>=size*.75);
    assert.equal(a.lane[0],b.lane[0]);
    assert.equal(Math.round(y),b.lane[1]);
    assert.ok(Math.abs(a.lane[1]-b.lane[1])>=a.lane[3]+b.lane[3]);
  }
});

test("命中后角色跑动、镜头旋转、新数字出现都不会移动或反复隐藏之前的数字",()=>{
  const ui=field(),e={digits:"220",affinity:"weak",broken:true,t:.05};
  const n=ui.add(e,167,207);
  ui.render();
  const fixed=n.style.translate;
  const next=ui.add({digits:"9",t:.01},167,207);
  for(let j=0;j<9;j++){
    Object.assign(n.anchor,{x:190+j*31,y:489-j*27});
    e.t+=.07;
    ui.render(j%2?[[167,207,71,38]]:[]);
    assert.equal(n.style.translate,fixed);
    assert.ok(!n.hidden&&!next.hidden);
    assert.notEqual(next.style.translate,fixed);
  }
  assert.match(n.style.transform,/scale\(1\)$/);
  ui.layer.replaceChildren(n);
  ui.render();
  assert.equal(n.style.translate,fixed);
  n.anchor.event={digits:"12",t:.03};
  ui.render();
  assert.notEqual(n.style.translate,fixed);
});

test("密集连射只淘汰同一目标的旧飘字，最近的命中不压住血条或玩家",()=>{
  const ui=field(),hits=[];
  const zones=[[232,356,53,27],[193,382,50,16],[242,398,42,44]];
  const other=ui.add({digits:"11",readoutKey:"pack/2",t:.1},47,410);
  for(let j=0;j<7;j++){
    hits.push(ui.add({digits:String(300+j),readoutKey:"pack/1",affinity:"weak",crit:true,broken:true,t:.1},239,353));
  }
  ui.render(zones);
  assert.ok(!other.hidden);assert.ok(hits.slice(0,3).every(n=>n.hidden));
  assert.ok(hits.slice(-4).every(n=>!n.hidden));
  for(const [i,[x,y,w,h]] of zones.entries()){
    if(i<3)continue;
    for(const [u,v,a,b] of zones.slice(0,i)){
      assert.ok(Math.abs(x-u)>=w+a||Math.abs(y-v)>=h+b);
    }
  }
  // Earlier crits can last longer than the hits that retired them.
  ui.layer.replaceChildren(hits[0]);ui.render();assert.ok(hits[0].hidden);
  hits[0].anchor.event={digits:"9",readoutKey:"pack/2"};ui.render();
  assert.equal(hits[0].textContent,"9");assert.ok(!hits[0].hidden);
});
