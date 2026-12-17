"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path"), fs=require("node:fs"), vm=require("node:vm");
const root=path.join(__dirname,"..");
const c={URLSearchParams,location:{search:"?run=routes"}};
c.window=c;vm.createContext(c);
for(const file of ["config/tables-data","config/table-codec","grande","guild-kit","guild-frontier",
  "guild-guide","guild","spells","chart","tuning","model","progression","hunt","prologue","table-lab"]){
  vm.runInContext(fs.readFileSync(path.join(root,"coast",file+".js"),"utf8"),c,{filename:file+".js"});
}
const {Coast,Grande,CoastBalance,CoastArt,CoastTables,Expedition,GrandeTablesLab,GrandeCity}=vm.runInContext(
  "({Coast,Grande,CoastBalance,CoastArt,CoastTables,Expedition,GrandeTablesLab,GrandeCity})",c);
CoastArt.landscape(true);
const authored=c.GrandeData;
const daily={
  port:{salt:92,bud:101,dew:16,mana:228,focus:98,resist:50,guard:24,dodge:28,keen:40,swift:4},
  guild:{salt:116,bud:120,dew:32,mana:280,focus:102,swift:30,resist:56,guard:52,keen:116,dodge:66}
};

function direct(a,b,z){
  if(z.id==="guild")return GrandeCity.clear(a.x-z.x,a.z-z.z,b.x-z.x,b.z-z.z);
  const steps=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.8);
  for(let j=1;j<steps;j++){
    if(!Coast.walkable(a.x+(b.x-a.x)*j/steps,a.z+(b.z-a.z)*j/steps))return false;
  }
  return true;
}

// Independent portrait projection. Count actual points, never NPCs or pins.
function fits(a,b,zone){
  const {yaw,portraitWidth:w}=Grande.plan,dx=b.x-a.x,dz=b.z-a.z;
  if(Math.abs(dx)>26||Math.abs(dz)>52)return false;
  const u=dx*Math.cos(yaw)-dz*Math.sin(yaw),v=dz*Math.cos(yaw)+dx*Math.sin(yaw);
  if(Math.abs(u)>15||Math.abs(v)>48||!direct(a,b,zone))return false;
  const h=w*16/9,tilt=36*Math.PI/180,D=h/2/Math.tan(Math.PI/18);
  const alt=Coast.floor(b.x,b.z)-Coast.floor(a.x,a.z)+.9-(zone.id==="guild"?1.42:0);
  const z=v+h*.095+1.15,scale=(D-z*Math.cos(tilt)-alt*Math.sin(tilt))/D;
  const x=.5+u/(w*scale),y=.5+(z*Math.sin(tilt)-alt*Math.cos(tilt))/(h*scale);
  return x>.015&&x<.985&&y>.08&&y<.98&&!(x>.86&&y<.25)&&!(x>.63&&y>.78);
}

for(const home of ["port","guild"]){
  const zone=Coast.byId.get(home);
  const sites=Coast.sites.filter(a=>a.home===home);
  const stops=sites.concat(Coast.waypoints.filter(a=>a.home===home));
  if(home==="guild")test("联合工会 · 街道补给远离主路，桶、灯、箱子不扎堆",()=>{
    const boxes=sites.filter(a=>a.resource);
    const inCity=boxes.filter(b=>Grande.plan.inside(b.x-zone.x,b.z));
    assert.ok(inCity.length<=45&&inCity.length>=25);
    assert.ok(inCity.filter(a=>a.kind==="barrel").length<=7);
    assert.ok(inCity.filter(a=>a.kind==="lamp").length<=10);
    for(const a of boxes){
      assert.ok(Coast.walkable(a.x,a.z),a.id);
      for(const b of boxes)if(a!==b)
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=15-1e-5,a.id+" "+b.id);
    }
  });
  test(zone.name+" · 出生点只看见一个起步目标，补给和怪群有独立的战斗空间",()=>{
    const [x,z]=Coast.warps[home];
    assert.deepEqual(Array.from(sites.filter(a=>fits({x,z},a,zone)),a=>a.id),[home==="port"?"harvest-0":"supplies-1"]);
    for(const a of stops)assert.ok(Coast.walkable(a.x,a.z),a.id);
    for(const a of sites)for(const b of sites)if(a!==b){
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=(!a.resource&&!b.resource?22:16),a.id+" "+b.id);
    }
  });
  test(zone.name+" · 路上实际视野以单个可接近目标为主，不用走进每个营地",()=>{
    let samples=0,covered=0,one=0;
    for(const [index,path] of zone.trails.entries()){
      const pts=path.map(a=>a==="camp"?zone.camp:a);
      for(let j=1;j<pts.length;j++){
        const [ax,az]=pts[j-1],[bx,bz]=pts[j];
        const steps=Math.ceil(Math.hypot(ax-bx,az-bz)/1.5);
        for(let k=0;k<=steps;k++){
          const x=zone.x+ax+(bx-ax)*k/steps,z=zone.z+az+(bz-az)*k/steps;
          if(!Coast.walkable(x,z))continue;
          const n=sites.filter(a=>fits({x,z},a,zone)).length;
          assert.ok(n<=3,index+" · "+x+", "+z+" crowded");
          if(n===1)one++;
          if(n)covered++;
          samples++;
        }
      }
    }
    assert.ok(samples>1000);
    assert.ok(covered/samples>.60,"reachable "+home+" "+covered/samples);
    assert.ok(one/samples>.50,"single "+home+" "+one/samples);
  });
  test(zone.name+" · 每次结算整点成长，逐项核对十类精华",()=>{
    const sums={};
    for(const a of sites){
      if(a.amount===0){assert.ok(a.firstOnly||a.leader||a.isBoss||a.elite,a.id);continue;}
      assert.ok(Number.isSafeInteger(a.amount)&&a.amount>0,a.id);
      sums[a.loot]=(sums[a.loot]||0)+a.amount*a.charges;
    }
    assert.deepEqual(sums,daily[home]);
  });
}
test("怪物表逐行驱动实战，全区域精英均有元素，未破韧减伤与首领重击完整保留",()=>{
  const g=Expedition.create(),all=g.state.mobs.filter(m=>!m.site.resource);
  assert.ok(all.filter(m=>m.site.element!=="none").length>=.9*all.length);
  assert.equal(g.stats().enemyDefense,.5);assert.equal(g.stats().moveSpeed,6);
  for(const m of all){
    const s=m.site,r=authored.monsters[s.monsterId||s.id];
    if(s.elite||s.leader||s.isBoss)assert.notEqual(s.element,"none",s.id);
    const swarm=r.formation==="swarm",helper=r.formation==="retinue"&&m.member;
    const factor=swarm?.35:helper?.30:1;
    assert.deepEqual([s.name,m.maxHp,m.maxSt,s.power,s.element],
      [r.name+(helper?" · 侍从":""),Math.round(r.hp*(swarm?.25:helper?.20:1)),Math.round(swarm?r.poise/r.count:helper?r.poise*30/(100*(r.count-1)):r.poise),r.power*factor,r.element],s.id);
    if(s.special)assert.equal(s.heavyMult,r.heavyMult,s.id);
  }
  for(const [id,v] of Object.entries({"dock-stag":[210,46,6],"dock-salt":[210,46,6],"west-line-1":[540,80,15],
    "west-pack":[920,112,18],"east-pack":[1100,126,21],chime:[3200,270,48,120],
    "patrol-0":[260,54,8],"patrol-6":[680,92,16],rift:[5350,350,68,170]})){
    const s=CoastBalance.site(Coast.bySite.get(id));
    assert.deepEqual([s.hp,s.poise,s.power,Math.round(s.power*s.heavyMult)].slice(0,v.length),v,id);
  }
});
test("第四张表可独立热导，保留当前百分比，错误行与空白首领不能污染游戏",()=>{
  const g=Expedition.create(),m=g.state.mobs.find(a=>a.site.id==="chime"),lab=GrandeTablesLab;
  const compile=changes=>{
    const rows=JSON.parse(JSON.stringify(authored.monsters));
    Object.assign(rows.chime,changes);
    return CoastTables.compile({monsters:CoastTables.stringify("monsters",rows)},authored);
  };
  const old=lab.exported("monsters");
  m.hp=m.maxHp*.4;m.st=m.maxSt*.6;
  try{
    assert.throws(()=>compile({hp:-1}),/怪物/);
    assert.throws(()=>lab.apply(compile({element:"none"})),/配置元素/);
    assert.throws(()=>lab.apply(compile({heavyMult:0})),/重击倍率/);
    assert.equal(c.GrandeData,authored);
    const next=compile({hp:2000,poise:200,power:25,heavyMult:3,element:"earth",interval:2.7});
    g.applyBalance(lab.apply(next),true);
    assert.deepEqual([m.hp,m.maxHp,m.st,m.maxSt,m.site.power,m.site.heavyMult,m.site.element],[800,2000,120,200,25,3,"earth"]);
    assert.equal(m.site.interval,2.7);
    assert.equal(CoastTables.compile({monsters:lab.exported("monsters")},authored).monsters.chime.hp,2000);
  }finally{g.applyBalance(lab.apply(authored),true);}
  assert.equal(lab.exported("monsters"),old);
});
