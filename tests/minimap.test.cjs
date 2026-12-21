const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../coast/minimap.js'),'utf8');
test("地区图和小地图按资源、普通、精英、首领四档绘制，重叠时高阶优先",()=>{
  const c={window:{devicePixelRatio:1},Coast:{floor:()=>0}};
  vm.createContext(c);vm.runInContext(source,c);
  const map=vm.runInContext("CoastMapPoints",c);
  const sites=[{resource:true},{},{elite:true},{leader:true}];
  assert.deepEqual(sites.map(map.tier),[0,1,2,3]);
  assert.equal(map.tier({isBoss:true,elite:true}),3);
  const mobs=sites.map((v,i)=>({site:{home:"port",...v},x:40+i*2,z:100}));
  const game={state:{mobs,localZone:"port"},available:m=>!m.dead};
  const ctx=new Proxy({},{get(obj,key){return obj[key]??(()=>{});}});
  const canvas={getContext:()=>ctx},placed=[];
  map.draw(canvas,game,(x,y,z)=>({x,y:z}),placed,340,600,1);
  assert.equal(placed.length,1);assert.equal(placed[0].x,46);
  assert.ok(mobs.every(m=>!m.tracked));
});
test("险境与主线图标区分，首领与信标相邻时保留两个原坐标",()=>{
  const c={window:{devicePixelRatio:1},Coast:{floor:()=>0}};
  vm.createContext(c);vm.runInContext(source,c);
  const map=vm.runInContext("CoastMapPoints",c);
  assert.equal(map.tier({challenge:true,elite:true}),4);
  const mobs=[{site:{home:"port",isBoss:true},x:90,z:40},{site:{home:"port",elite:true,challenge:true},x:220,z:45}];
  let scale="1";
  const beacon={style:{getPropertyValue:()=>scale,setProperty:(k,v)=>{scale=v;}}};
  const pin={x:106,y:40,beacon},placed=[pin];
  const ctx=new Proxy({},{get(obj,key){return obj[key]??(()=>{});}});
  const game={state:{mobs,localZone:"port"},available:()=>true};
  const draw=()=>map.draw({getContext:()=>ctx},game,(x,y,z)=>({x,y:z}),placed,390,700,1);
  draw();
  assert.deepEqual(placed.map(p=>p.x),[106,220,90]);
  assert.ok(+scale<1&&+scale>0);
  placed.length=1;mobs[0].x=50;draw();
  assert.equal(+scale,1);
});
test("钟楼和学院的王冠优先，放大后原位恢复试炼与奇遇",()=>{
  for(const [home,kind] of [["guild","trial"],["plorant","adventure"]]){
    const ev={home,kind,id:"event",x:92,z:42};
    const c={window:{devicePixelRatio:1},Coast:{floor:()=>0,worldEvents:[ev]}};
    vm.createContext(c);vm.runInContext(source,c);
    const map=vm.runInContext("CoastMapPoints",c);
    const game={state:{mobs:[{site:{home,leader:true},x:82,z:42}],localZone:home},available:()=>true};
    const ctx=new Proxy({},{get(obj,key){return obj[key]??(()=>{});}});
    const draw=scale=>{
      const placed=[];
      map.draw({getContext:()=>ctx},game,(x,y,z)=>({x:x*scale,y:z*scale}),placed,390,700,scale);
      return placed.map(p=>p.x);
    };
    assert.deepEqual(draw(1),[82]);
    assert.deepEqual(draw(3),[246,276]);
  }
});
function scene(id){
  const island={id,x:110,z:55,rx:30,rz:20};
  const markers=[],paints=[],tiles=[],rotations=[],letters=[];
  function context(output){
    return {setTransform(){},rotate(x){rotations.push(x)},translate(x,z){this.translation=[x,z]},save(){},restore(){},scale(){},
      fillText(s){letters.push(s)},strokeText(){},fillRect(){},beginPath(){},closePath(){},clip(){},transform(){},strokeRect(){},ellipse(){},
      createRadialGradient(){return {addColorStop(){}}},lineTo(){},stroke(){assert.ok(this.lineWidth>0)},
      arc(x,z,d){this.point=[x,z,d]},fill(){if(output&&this.fillStyle==='#ed8975')markers.push(this.translation)},
      drawImage(...args){paints.push(args)}};
  }
  const world={region:null,islands:[island],outline:(i,a)=>[i.x+i.rx*Math.cos(a),i.z+i.rz*Math.sin(a)],
    obstacles:[],pools:{},ports:[],bridges:[],piers:[],waypoints:[],
    paths(){tiles.push(id);return [[[110,55],[110,65]],[[110,65],[140,50]]]}};
  if(id==='north-ebisdo')world.region={landscape:{decks:[[0,0]],coast(x,z){return x+z}}};
  if(id==='plorant')world.region={obstacles:[{x:10,z:2,w:1,d:3,c:1,s:0}]};
  const c={Coast:world,Grande:{plan:{wall:[],squares:[],roads:[{width:6}]}},Prologue:{npcs:[]},
    document:{createElement(){return {getContext:()=>context(false)}}}};
  vm.createContext(c);vm.runInContext(source,c);
  const game={state:{mobs:[],player:{x:110,z:55,dirX:0,dirZ:-1},beacons:{}},available:m=>!m.dead&&!m.locked};
  const yaw=Math.PI/12;
  const view={yaw};
  const hud=c.makeMinimap({width:280,getContext:()=>context(true)},view);
  return {game,yaw,view,letters,markers,paints,rotations,tiles,draw:now=>hud.draw(game,now)};
}
test('小地图沿用四地几何，联合工会关道入口可没有独立宽度配置',()=>{
  for(const id of ['guild','north-ebisdo','plorant','port']){
    const s=scene(id);s.draw(0);
    assert.deepEqual(s.tiles,[id]);assert.equal(s.paints.length,1);
    assert.ok(Math.abs(s.rotations[0]-s.yaw)<1e-8);
    assert.equal(s.paints[0][1],-s.paints[0][3]/2);
    assert.equal(s.paints[0][2],-s.paints[0][4]/2);
  }
});
test('原地转镜立即同步小地图与南北指示，不重画地形，停手后继续节流',()=>{
  const s=scene('port');s.draw(0);
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    s.view.yaw=yaw;s.rotations.length=s.letters.length=0;s.draw(5);
    assert.equal(s.rotations[0],yaw);
    assert.deepEqual(s.letters,['N','S']);
  }
  s.draw(8);
  assert.equal(s.paints.length,5);
  assert.equal(s.tiles.length,1);
});
test('移动只平移近景，越过缓存边界重建后仍以玩家为中心',()=>{
  const s=scene('port');s.draw(0);s.draw(80);assert.equal(s.paints.length,1);
  s.game.state.player.x+=2;s.draw(90);assert.equal(s.paints.length,2);assert.ok(s.paints[1][1]<s.paints[0][1]);
  s.game.state.player.z+=29;s.draw(150);assert.equal(s.paints.length,3);assert.equal(s.paints[2][2],s.paints[0][2]);
});
test('同窝只标一个红点，主怪倒下跟随幸存者，清完撤下且复活后恢复',()=>{
  const s=scene('guild'),a={site:{},x:119,z:55},b={site:{},x:122,z:55,member:1};
  a.group=b.group=[a,b];s.game.state.mobs=[a,b,{site:{},x:120,z:60,locked:true}];s.draw(0);
  assert.equal(s.markers.length,1);const [x]=s.markers.pop();
  a.dead=true;s.draw(200);assert.equal(s.markers.length,1);assert.ok(s.markers.pop()[0]>x);
  b.dead=true;s.draw(400);assert.equal(s.markers.length,0);
  a.dead=b.dead=false;s.draw(600);assert.equal(s.markers.length,1);
});
