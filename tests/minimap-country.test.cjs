"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const src=fs.readFileSync(path.resolve(__dirname,"../coast/minimap.js"),"utf8");

function scene(){
  const log=[],water=(x,z)=>(x+4)**2+(z-10)**2<4**2;
  const land=(x,z)=>x< -24&&Math.abs(z)<24;
  const deck=(x,z)=>Math.abs(z)<2.1;
  let sampled=0;
  const road=[[-36,0],[0,0],[36,0]],fork=[[-22,0],[-11,13],[12,14],[20,0]];
  const bridge={points:road,width:5,lowX:-39,highX:39,lowZ:-3,highZ:3};
  const Coast={islands:[],bridges:[bridge],piers:[],pools:{},waypoints:[],obstacles:[],
    land,deck,paths:()=>[],crossing:()=>({x:0,z:0,dx:1,dz:0}),
    uplands:{
      near:(x,z,h)=>Math.abs(x)<88+h&&Math.abs(z)<21+h,
      paths:[fork,[[200,0],[205,3]]],verge:[{key:"pine",x:4,z:-9,radius:1.3}],
      at(x,z){
        sampled++;
        assert.ok(!land(x,z)&&!deck(x,z));
        if(Math.abs(x)<88&&Math.abs(z)<20&&!water(x,z))return {b:bridge,t:x/160+.5,y:3};
      }
    }
  };
  function canvas(){
    const stack=[];
    let points=[];
    const g={
      globalCompositeOperation:"source-over",
      setTransform(){},transform(){},translate(){},scale(){},rotate(){},clip(){},
      fillText(){},strokeText(){},strokeRect(){},beginPath(){points=[]},closePath(){},ellipse(){},
      moveTo(x,z){points.push([x,z])},lineTo(x,z){points.push([x,z])},arc(x,z,r){points.push([x,z,r])},
      fill(){log.push({fill:this.fillStyle,points})},
      stroke(){log.push({stroke:this.strokeStyle,points,mode:this.globalCompositeOperation})},
      fillRect(...box){log.push({fill:this.fillStyle,box,mode:this.globalCompositeOperation})},
      save(){stack.push(this.globalCompositeOperation)},restore(){this.globalCompositeOperation=stack.pop()},
      createRadialGradient:()=>({addColorStop(){}}),
      createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(4*width*height)}),
      getImageData(x,z,w,h){log.push({read:[x,z,w,h]});return this.createImageData(w,h)},
      putImageData(a){this.frame={...a,data:a.data.slice()}},
      drawImage(image,x,z,...args){
        log.push({frame:image.getContext("2d").frame,x,z,args,mode:this.globalCompositeOperation});
      }
    };
    return {width:224,getContext:()=>g};
  }
  const c={Coast,document:{createElement:canvas},Prologue:{npcs:[]}};
  vm.runInNewContext(src,c);
  const chart=c.makeMiniChart();
  function refresh(x,z,band){
    log.length=0;
    chart.refresh(x,z,0,null,band);
    const q=log.find(a=>a.frame);
    return q&&((u,v)=>q.frame.data[4*((v-q.z)*q.frame.width+u-q.x)+3]);
  }
  return {log,c,Coast,canvas,refresh,count:()=>sampled,fork,chart};
}

// Sample the two world-space colour layers, before road ink and compass
// shading. The transparent metre mask remains independent of both colours.
function colourAt(log){
  const land=log.find(q=>q.frame&&q.mode==="source-atop");
  const water=log.find(q=>q.frame&&q.mode==="destination-over");
  assert.ok(land&&water);
  return (x,z,sea=false)=>{
    const {frame,x:u,z:v,args:[w,h,left,top,W,H]}=sea?water:land;
    const p=4*((v+Math.floor((z-top)*h/H))*frame.width+u+Math.floor((x-left)*w/W));
    assert.equal(frame.data[p+3],255);
    return [...frame.data.slice(p,p+3)];
  };
}

test("相邻实测地块沿弯曲交界晕染，色带内部既没有海缝也没有硬切",()=>{
  const {Coast,refresh,log}=scene();
  const bend=z=>9*Math.cos(.18*z);
  Coast.uplands=null;
  Coast.islands=[
    {id:"wood",x:0,z:0,rx:120,rz:120,survey:{contains:(x,z)=>x<bend(z)}},
    {id:"salt",x:0,z:0,rx:120,rz:120,survey:{contains:(x,z)=>x>=bend(z)}}
  ];
  const dry=refresh(0,0),color=colourAt(log);
  assert.ok(color(1,17)[0]-color(1,1)[0]>60,"同一横坐标随林缘转入盐田");
  for(const z of [1,17,35]){
    const reds=[];
    for(let x=-25;x<=25;x+=2){
      assert.equal(dry(x,z),255);
      reds.push(color(x,z)[0]);
    }
    assert.ok(reds.at(-1)-reds[0]>70);
    assert.ok(reds.filter(r=>r>85&&r<145).length>=2,"过渡带有多级中间色");
    assert.ok(reds.slice(1).every((r,j)=>Math.abs(r-reds[j])<32),"没有单格硬切");
  }
});

test("短栈桥两头的林地和盐田相互晕染，潮沟仍是水面，远岸不串色",()=>{
  function inlet(joined){
    const {Coast,c,log}=scene();
    Coast.uplands=null;
    Coast.islands=[
      {id:"wood",x:0,z:0,rx:96,rz:96,survey:{contains:x=>x< -4}},
      {id:"salt",x:0,z:0,rx:96,rz:96,survey:{contains:x=>x>4}}
    ];
    if(joined)Object.assign(Coast.bridges[0],{a:[-12,0],b:[12,0],from:"wood",to:"salt",style:"timber",length:24});
    else Coast.bridges=[];
    const chart=c.makeMiniChart();
    chart.refresh(0,0,0,null,null);
    const {frame,x,z}=log.find(q=>q.frame);
    for(let u=-12;u<=12;u++)
      assert.equal(frame.data[((9-z)*frame.width+u-x)*4+3],u>=-4&&u<4?0:255);
    const color=colourAt(log);
    log.length=0;
    chart.refresh(-9,15,0,null,null);
    const next=colourAt(log);
    for(let v=-41;v<46;v+=2)for(let u=-41;u<46;u+=4)
      assert.deepEqual(next(u,v),color(u,v));
    return color;
  }
  const linked=inlet(true),isolated=inlet(false);
  for(const z of [-15,9]){
    assert.ok(linked(-12,z)[0]>isolated(-12,z)[0]+12,"林地逐渐转成暖色");
    assert.ok(linked(12,z)[0]<isolated(12,z)[0]-10,"盐田一侧也向林色过渡");
  }
  for(const x of [-12,12])assert.deepEqual(linked(x,41),isolated(x,41));
});

test("同区新岬角覆盖旧测绘边，只有真实潮沟显出浅水，树丛压暗地色",()=>{
  const {Coast,refresh,log}=scene();
  Coast.islands=[{id:"wood",x:0,z:0,rx:80,rz:75,survey:{contains:(x,z)=>x<0}}];
  const b={coast:true,from:"wood",to:"wood",pass:false};
  const point={b,t:1,y:28};
  const field={paths:[],verge:[],near:()=>true,coastBoxes:[{x:0,z:-80,X:28,Z:80}],
    probe:(x,z)=>x<20+7*Math.cos(z*.17)?point:null};
  Coast.uplands=field;
  const alpha=refresh(0,0),first=colourAt(log);
  const base=log.find(q=>q.frame),tone=x=>{
    const p=4*(-base.z*base.frame.width+x-base.x);
    return [...base.frame.data.slice(p,p+3)];
  };
  assert.deepEqual(tone(-1),tone(0),"同区海岬的绝对海拔不能描出旧边界");
  assert.equal(alpha(22,0),255);
  assert.equal(alpha(22,18),0);
  const cuts=log.filter(q=>q.mode==="destination-out"&&q.box);
  assert.ok(cuts.length>0);
  for(const {box:[x,z,w,h]} of cuts){
    assert.equal(w,.5);assert.equal(h,.5);
    assert.ok(field.probe(Math.floor(x)+.5,Math.floor(z)+.5));
    assert.ok(!field.probe(x+w/2,z+h/2),"只淡化伸到岩壁外的半米格");
  }
  assert.ok(first(27,1,true)[1]>first(49,1,true)[1]+18,"水色沿着真岸线由浅入深");
  assert.ok(first(1,1).every((c,j)=>Math.abs(c-first(-1,1)[j])<10),"本土与岬角之间没有海岸描线");
  Coast.uplands={...field,verge:[{key:"grove",x:3,z:1,radius:.7},{key:"pine",x:2,z:1,radius:.6}]};
  const next=refresh(0,0),forest=colourAt(log);
  assert.equal(next(3,1),255);
  assert.ok(forest(3,1)[1]<first(3,1)[1]-5,"两棵真树所在的林荫");
  assert.deepEqual(forest(-25,1),first(-25,1),"远处色调保持一致");
});

test("负坐标奇偶切换、返回与重测时，岸线两侧的晕染都锁定世界坐标",()=>{
  const {refresh,log,Coast}=scene();
  refresh(-15,-3);
  const original=colourAt(log);
  for(const [x,z] of [[10,2],[-15,-3],[-11,6]]){
    if(x===-11)Coast.uplands={...Coast.uplands};
    refresh(x,z);
    const next=colourAt(log);
    for(let u=-49;u<47;u+=4)for(let v=-51;v<49;v+=4){
      assert.deepEqual(next(u,v),original(u,v));
      assert.deepEqual(next(u,v,true),original(u,v,true));
    }
  }
});

test("卢斯盖特蓝草用实景密度着色，草尖贴地，浅湾和外海不会跟着变蓝",()=>{
  const {Coast,c,refresh,chart,log}=scene();
  Coast.islands=[{id:"lusgate",x:0,z:0,rx:100,rz:100,survey:{contains:x=>x<0}}];
  const cape={b:{coast:true,from:"lusgate",to:"lusgate"},t:1,y:18};
  Coast.uplands={near:()=>true,probe:(x,z)=>x<22+Math.sin(z*.16)*6?cape:null};
  refresh(0,0);
  const bare=colourAt(log);
  assert.equal(chart.stale,false);
  c.LusgateMeadow={bounds:[-80,-80,80,80],density:(x,z)=>x< -29||!Coast.uplands.probe(x,z)?0:1};
  assert.equal(chart.stale,true,"草地测绘晚于街区到场时应刷新");
  const dry=refresh(0,0),fresh=colourAt(log);
  assert.equal(chart.stale,false);
  const lum=([r,g,b])=>.213*r+.715*g+.072*b;
  let sage=0,blue=0;
  for(let z=-31;z<32;z+=2){
    const bank=Math.ceil(22+Math.sin(z*.16)*6)+1;
    assert.equal(dry(bank,z),0);
    assert.deepEqual(fresh(bank,z,true),bare(bank,z,true));
    assert.deepEqual(fresh(-39,z),bare(-39,z),"未生草的地面保持底色");
    for(let x=-25;x<=11;x+=2){
      const tint=fresh(x,z);
      assert.equal(dry(x,z),255);
      assert.ok(lum(tint)>lum(fresh(bank,z,true))+22,"蓝草比相邻浅湾明亮");
      if(tint[1]>tint[2]+12)sage++;
      if(tint[2]>tint[1]+22)blue++;
    }
  }
  assert.ok(sage>60&&blue>60,"有辨识度的灰绿草地与蓝色草穗");
  // A rectangular survey ends at x=-29. The change from bare ground to
  // meadow should build over several texels, even on that straight cut.
  function grassColour(x){
    let sum=0;
    for(let z=-31;z<32;z+=2){
      const soil=bare(x,z);
      sum+=Math.hypot(...fresh(x,z).map((v,i)=>v-soil[i]));
    }
    return sum/32;
  }
  const edge=grassColour(-29),inside=grassColour(-27),field=grassColour(-25);
  assert.ok(edge>0&&edge<inside&&inside<field&&edge<field*.6,"测绘边缘的草色向内逐步加深");
  const tips=log.find(q=>q.stroke==="#ddf4dc91");
  assert.equal(tips.mode,"source-atop");
  assert.ok(tips.points.length>30);
  refresh(-13,11);
  const next=colourAt(log);
  for(let z=-31;z<=31;z+=2)for(let x=-25;x<=11;x+=2)assert.deepEqual(next(x,z),fresh(x,z));
});

test("坡地和旧桥共用底图，池塘与外海仍为水面，岔路沿地形裁切",()=>{
  const {log,refresh,fork}=scene();
  const alpha=refresh(0,0);
  for(const [x,z] of [[-28,13],[22,0],[-20,13],[5,-11]])assert.equal(alpha(x,z),255);
  for(const [x,z] of [[-4,10],[-40,35],[12,26]])assert.equal(alpha(x,z),0);
  const strokes=log.filter(q=>q.stroke&&q.mode==="source-atop");
  assert.equal(strokes.length,4,"只绘出附近主路和岔路各自的路肩与路面");
  assert.equal(log.filter(q=>q.stroke&&q.mode==="source-over").length,1,"旧桥的承重面没有另加外框");
  assert.deepEqual(strokes.at(-1).points,fork);
  assert.equal(strokes.at(-2).stroke,strokes.at(-1).stroke,"路口不断色");
  assert.ok(log.some(q=>q.fill==="#26483d"&&q.points?.[0]?.[0]===4));
  assert.ok(log.some(q=>q.fill==="#163644"&&q.mode==="destination-over"));
});

test("跨越负坐标刷新底图，重合的地形与水岸稳定，折返不重新测量",()=>{
  const {refresh,count}=scene(),first=refresh(-15,-1),n=count();
  const next=refresh(11,-1),m=count();
  assert.ok(n>0&&m>n&&m-n<n/2);
  for(let x=-52;x<48;x++)for(let z=-40;z<40;z++)assert.equal(next(x,z),first(x,z));
  refresh(-15,-1);assert.equal(count(),m);
  assert.equal(refresh(-360,110),undefined);assert.equal(count(),m);
});

test("提供原始地表测量时，缓存底图不重复计算每个米格的桥面和区域归属",()=>{
  const {Coast,refresh,count}=scene();
  Coast.uplands.probe=(x,z)=>Math.abs(x+10)<9&&Math.abs(z-15)<5?{y:4}:undefined;
  Coast.deck=Coast.land=()=>assert.fail("原有地表和桥面有各自的轮廓");
  const alpha=refresh(0,0);
  assert.equal(alpha(-10,15),255);assert.equal(alpha(-10,21),0);
  assert.equal(count(),0);
});

test("过驿路时沿用街道测绘，登上巡道或进入屋内不再透出下层路网",()=>{
  const {log,c,Coast,refresh}=scene();
  const i={id:"lusgate",x:0,z:0,rx:20,rz:20,survey:{}};
  Coast.islands.push(i);Coast.byId=new Map([[i.id,i]]);
  const listing={index:122,x:0,z:0,a:0,sx:1,sz:1,role:"home",
    pieces:[{x:0,z:0,a:0,w:1,d:.5,action:"legacy"}],
    doors:[{u:0,v:1,at:()=>({x:0,z:1})}],plan:{player:[[-2,-1],[2,-1],[2,1],[-2,1]]}};
  let plans=0;
  const houses={byId:[listing],get:id=>id===listing.index?listing:undefined};
  c.SunWalk={cx:2,terrain:{houses,contains:(x,z)=>x*x+z*z<380,plan(){
    plans++;
    const links=new Uint8Array(25);links[6]=1;links[7]=16;
    return {links,nx:5,nz:5};
  }}};
  c.LusgateTour={pass:[[-17,0],[-12,0]]};c.LusgateBridle={main:[[150,44,1],[150,44,0]]};
  function streets(band){
    refresh(0,0,band);
    return log.find(q=>q.frame?.width===5)?.frame;
  }
  const a=streets(null);
  assert.ok(log.some(q=>q.fill==="#ecdcbc"));
  const b=streets("street");
  assert.equal(a,b);assert.equal(plans,1);
  assert.equal(a.data[3],0,"测绘范围之外不会出现方形墙体");
  assert.equal(a.data[6*4+3],0,"草地露出下方统一的地表底色");
  assert.equal(a.data[7*4+3],255,"马道");
  assert.equal(a.data[12*4+3],255,"墙体");
  assert.equal(streets("patrol"),undefined);
  assert.ok(!log.some(q=>q.frame));
  assert.ok(log.some(q=>q.stroke&&q.points.at(-1)?.[0]===151.45));
  assert.equal(streets("room/122"),undefined);
  assert.ok(log.some(q=>q.fill==="#85ffe0"));
  assert.ok(log.some(q=>q.fill==="#314354")&&!log.some(q=>q.fill==="#fac36c"));
  listing.role="saddler";listing.pieces[0].action="tools";
  streets("room/122");
  assert.ok(log.some(q=>q.fill==="#fac36c"));
  listing.role="home";
  // A page opened before the street update still has the earlier house list.
  delete houses.get;
  streets("room/122");
  assert.ok(log.some(q=>q.fill==="#85ffe0"));
  streets("room/133");
  assert.ok(!log.some(q=>q.fill==="#85ffe0"));
});

test("街图只读取邻近街区，进入下一街区只补新格，返回时复用已有测绘",()=>{
  const {log,c,Coast,canvas}=scene();
  const i={id:"lusgate",x:-876,z:632,rx:204,rz:172,survey:{}};
  Coast.islands.push(i);Coast.byId=new Map([[i.id,i]]);
  const nx=817,nz=689,links=new Uint8Array(nx*nz).fill(1);
  c.SunWalk={cx:2,terrain:{houses:{byId:[]},plan:()=>({links,nx,nz})}};
  const map=c.makeMinimap(canvas(),{yaw:0});
  const player={x:i.x,z:i.z,dirX:1,dirZ:0},state={player,mobs:[],beacons:{}};
  let clock=0;
  const visit=x=>{
    log.length=0;player.x=i.x+x;
    map.draw({state},clock+=200);
    return log.filter(q=>q.read).map(q=>q.read);
  };
  // Assets can arrive after the first view of the buildings.
  assert.deepEqual(visit(0),[]);
  i.survey.streetPlan=Object.assign(canvas(),{width:2040,height:1720});
  const first=visit(0);
  const area=rows=>rows.reduce((sum,[,,w,h])=>sum+w*h,0);
  assert.ok(area(first)>0&&area(first)<nx*nz/3);
  assert.deepEqual(visit(0),[]);
  const next=visit(55);
  assert.ok(area(next)>0&&area(next)<area(first));
  for(const [x,z] of next)assert.ok(!first.some(([a,b])=>a===x&&b===z));
  assert.deepEqual(visit(0),[]);
});

test("过界或转身无需重建地表，路锁、奇遇与当前路线仍独立更新",()=>{
  const {c,canvas,log,Coast,count}=scene();
  const view={yaw:0},map=c.makeMinimap(canvas(),view);
  Coast.worldEvents=[{id:"bank",x:11,z:4,kind:"adventure"}];
  const player={x:-10,z:0,dirX:1,dirZ:0},state={player,mobs:[],worldEvents:{},beacons:{}};
  let locked=true;
  const game={state,passageLock:()=>locked};
  map.draw(game,0);const n=count();
  assert.ok(n>0&&log.some(q=>q.fill==="#ff7450"));
  assert.ok(log.some(q=>q.fill==="#ffe07d"));
  log.length=0;view.yaw=.2;player.x=10;locked=false;state.worldEvents.bank=true;
  state.tracking=true;state.guide={x:25,z:2};
  map.draw(game,170);
  assert.equal(count(),n);
  assert.ok(!log.some(q=>q.fill==="#ff7450"||q.fill==="#ffe07d"));
  assert.ok(log.some(q=>q.fill==="#ffda74"));
});

test("主锁离开视野后，仅在支路穿过封锁线的地点标锁",()=>{
  const {c,Coast,canvas,log}=scene(),b=Coast.bridges[0];
  Coast.uplands.wards=[false,true,false].map((branch,j)=>({b,branch,mid:{x:-72,z:7*j},dx:0,dz:1}));
  const map=c.makeMinimap(canvas(),{yaw:1.1});
  const state={player:{x:-64,z:7,dirX:-1,dirZ:0},mobs:[],beacons:{}};
  map.draw({state,passageLock:q=>q===b},0);
  assert.equal(log.filter(q=>q.fill==="#ff7450").length,1);
  state.player.x=-71;log.length=0;
  map.draw({state,passageLock:()=>-1},80);
  assert.equal(log.filter(q=>q.fill==="#ff7450").length,1,"站到锁前仍可分辨封锁线");
  assert.ok(log.some(q=>q.fill==="#ffcf77"&&q.box?.[1]<-10),"锁移向封闭的一侧");
  log.length=0;
  map.draw({state,passageLock:()=>0},200);
  assert.ok(!log.some(q=>q.fill==="#ff7450"));
});

function traveller(){
  const {c,Coast,canvas,log}=scene(),screen=canvas(),g=screen.getContext("2d");
  Coast.uplands=null;Coast.bridges=[];screen.id="mini-map";
  const digits=[{},{}],events={},distance={hidden:true},button={hidden:true,
    querySelectorAll:()=>digits,setAttribute(k,v){this[k]=v},addEventListener(k,v){events[k]=v}};
  c.document.getElementById=id=>id==="map-coordinates"?button:id==="map-distance"?distance:null;
  const player={x:-1174.76,z:862.07,dirX:1,dirZ:0},state={player,beacons:{},mobs:[]},view={yaw:0};
  const api={show:true,place:null,copies:0,ready:true,measurements:0,
    visible(){return this.show},current(){return this.ready?player:null},marker(){return this.place},
    distance(pin,at=this.current()){this.measurements++;return require("../coast/coordinates.js").distance(pin,at)},
    copyCurrent(){this.copies++},onChange(fn){this.notify=fn}};
  c.CoastCoordinates=api;
  // Record just the dial's transforms in the same logical units as its rim.
  const stack=[];let x=0,y=0,angle=0,t=0;
  g.setTransform=()=>{x=y=angle=0};
  g.save=()=>stack.push([x,y,angle]);g.restore=()=>{[x,y,angle]=stack.pop()};
  g.rotate=a=>angle+=a;
  const project=(u,v)=>[x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle)];
  g.translate=(u,v)=>{[x,y]=project(u,v)};
  const line=g.lineTo;g.lineTo=(u,v)=>line(...project(u,v));
  const map=c.makeMinimap(screen,view);
  const draw=(dt=201,bend=null)=>{log.length=0;map.draw({state},t+=dt,bend);return log.find(q=>q.fill==="#ff966c")};
  return {state,view,api,button,digits,distance,events,draw,log};
}

test("角色坐标使用世界米，复制独立于开图，隐藏读数仍可保留个人标记",()=>{
  const {state,api,button,digits,distance,events,draw}=traveller();
  api.ready=false;draw();assert.ok(button.hidden&&distance.hidden);
  api.ready=true;draw();
  assert.equal(button.hidden,false);
  assert.deepEqual(digits.map(n=>n.textContent),["-1175","862"]);
  assert.match(button["aria-label"],/X -1175，Z 862/);
  let consumed=0;
  const event={button:0,key:" ",preventDefault(){consumed++},stopPropagation(){consumed++}};
  events.pointerdown(event);events.keydown(event);events.click(event);
  assert.equal(consumed,3);assert.equal(api.copies,1);
  api.show=false;api.place={x:state.player.x+300,z:state.player.z+400};api.notify();
  draw(1);assert.ok(button.hidden&&!distance.hidden);assert.equal(distance.textContent,"500 米");
  api.show=true;api.notify();
  Object.assign(state.player,{x:-.16,z:-415.97});draw(1);
  assert.deepEqual(digits.map(n=>n.textContent),["0","-416"]);
  assert.equal(distance.textContent,Math.round(Math.hypot(api.place.x+.16,api.place.z+415.97))+" 米");
  api.place=null;api.notify();
  assert.equal(draw(1),undefined);assert.ok(distance.hidden&&!button.hidden);
});

test("同一坐标升降时立刻更新楼层高差，静止和转身不重复寻址",()=>{
  const {state,view,api,distance,draw,log}=traveller(),p=state.player;
  state.reach={active:true,plot:{id:"lift",H:10},level:0};p.y=18;
  api.place={x:p.x,z:p.z,y:96.6};draw();
  assert.equal(distance.textContent,"↑79 米");
  state.reach.level=2;p.y=20;draw(16);
  assert.equal(distance.textContent,"↑77 米");
  assert.equal(log.length,0,"同层乘梯时只需更新读数");
  const n=api.measurements;
  draw(60);draw(200);view.yaw+=1.2;draw(1);
  assert.equal(api.measurements,n);
  state.reach.level=78.6;p.y=96.6;draw(16);
  assert.equal(distance.textContent,"0 米");
  api.place={x:p.x,z:p.z,y:18};api.notify();draw(1);
  assert.equal(distance.textContent,"↓79 米");
  api.place={x:p.x,z:p.z,y:null};api.notify();draw(1);
  assert.equal(distance.textContent,"0 米","水面不补出虚构的高差");
  api.place={x:p.x+15,z:p.z,y:18};api.notify();draw(1);
  assert.equal(distance.textContent,"15 米");
});

test("个人方位跟随转向，近点固定在实地，远点与黄任务、罗盘字母错开",()=>{
  const {state,view,api,distance,draw,log}=traveller(),p=state.player;
  const close=(a,b)=>assert.ok(Math.abs(a-b)<.001,a+" ≠ "+b);
  for(const yaw of [0,Math.PI/2,Math.PI,-.871]){
    view.yaw=yaw;
    api.place={x:p.x+1100,z:p.z-1100};
    const [x,y]=draw().points[0];
    close(x,39*Math.cos(yaw-Math.PI/4));close(y,39*Math.sin(yaw-Math.PI/4));
    assert.equal(distance.textContent,"1556 米");
    api.place={x:p.x+22,z:p.z};
    const [u,v]=draw().points[0];
    close(u,22*52/38*Math.cos(yaw));close(v,22*52/38*Math.sin(yaw)-6);
  }
  view.yaw=0;state.tracking=true;state.guide={x:p.x+25,z:p.z-300};
  api.place={x:p.x,z:p.z-640};
  const pointer=draw(200,{x:p.x,z:p.z-48}).points;
  const quest=log.find(q=>q.fill==="#ffda74"&&q.points.length===4&&q.points[0][1]<-30);
  assert.ok(quest&&Math.max(...quest.points.map(p=>p[1]))<Math.min(...pointer.map(p=>p[1]))-2);
  close(pointer[0][0],0);assert.equal(distance.textContent,"640 米");
  state.guide={x:p.x+17,z:p.z};
  api.place={x:p.x+20,z:p.z};draw();
  const halo=log.findIndex(q=>q.stroke==="#ff966c");
  assert.ok(halo>=0&&halo<log.findIndex(q=>q.fill==="#ffda74"));
  close(log[halo].points[0][0],20*52/38);
  assert.equal(distance.textContent,"20 米","邻近任务时标记仍保留实际地点和距离");
  api.place={x:p.x,z:p.z};draw();
  assert.ok(log.some(q=>q.stroke==="#ff966c"));assert.equal(distance.textContent,"0 米");
});

function campaignChart(){
  const {ctx,Coast}=require("./helpers/campaign.cjs")();
  const {canvas,log}=scene();
  ctx.document.createElement=canvas;
  vm.runInContext(src,ctx);
  return {Coast,chart:ctx.makeMiniChart(),field:Coast.uplands,log};
}

test("三地实景的新海岬与原有城郊共用一层地面，轮廓以实测潮线为准",()=>{
  const {Coast,chart,field,log}=campaignChart();
  for(const id of ["guild","plorant","lusgate"]){
    const i=Coast.byId.get(id);
    // Look just outside the old town, away from a bridge or another town.
    const [cx,cz]=Array.from({length:48},(_,j)=>Coast.outline(i,j*Math.PI/24,1.04))
      .find(([x,z])=>{
        const q=field.probe(x,z);
        return q?.b.coast&&q.b.from===id&&!Coast.land(x,z)&&!Coast.deck(x,z);
      });
    log.length=0;
    chart.refresh(Math.round(cx),Math.round(cz),0,null,null);
    const {frame,x,z}=log.find(q=>q.frame);
    let town=0,cape=0;
    for(let j=4;j<frame.height-4;j+=4)for(let k=4;k<frame.width-4;k+=4){
      const a=x+k+.5,b=z+j+.5;
      if(Coast.deck(a,b))continue;
      const land=Coast.land(a,b),hit=land?null:field.at(a,b);
      if(land?.id===id)town++;
      if(hit?.b.coast&&hit.b.from===id)cape++;
      assert.equal(frame.data[(j*frame.width+k)*4+3],land||hit?255:0);
    }
    assert.ok(town&&cape,id);
  }
});

test("实景过河：工会与北崖的河岸和支路随测绘显示，桥面不把两侧水域涂成陆地",()=>{
  const {Coast,chart,field,log}=campaignChart();
  for(const dest of ["guild","north-ebisdo"]){
    const road=Coast.bridges.find(b=>b.from==="port"&&b.to===dest);
    const mid=Coast.crossing(road,.5);
    log.length=0;
    chart.refresh(Math.round(mid.x),Math.round(mid.z),0,null,null);
    const {frame,x,z}=log.find(q=>q.frame);
    let dry=0,wet=0;
    for(let j=4;j<frame.height-4;j+=3)for(let k=4;k<frame.width-4;k+=3){
      const a=x+k+.5,b=z+j+.5;
      if(Coast.land(a,b)||Coast.deck(a,b))continue;
      const shown=!!frame.data[(j*frame.width+k)*4+3];
      assert.equal(shown,!!field.at(a,b));
      if(shown)dry++;else wet++;
    }
    assert.ok(dry&&wet);
    assert.ok(log.some(q=>q.mode==="source-atop"&&field.paths.some(line=>
      q.points?.length===line.length&&q.points[0][0]===line[0][0]&&q.points[0][1]===line[0][1])));
  }
});
