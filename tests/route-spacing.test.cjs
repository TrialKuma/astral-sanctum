"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const root=path.resolve(__dirname,".."),scripts=new Map();
function world(hero,region="",suffix="",storage=new Map()){
  let seed=97;
  const math=Object.create(Math);
  math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const search="?hero="+hero+"&region="+region+suffix;
  const location={search,href:"https://example.test/index.html"+search,replace(url){this.next=new URL(url);}};
  const c={Math:math,Date,URLSearchParams,URL,location,document:{write(){}},localStorage:{
    getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
  }};
  c.window=c;vm.createContext(c);
  for(const k of ["platform","config/tables-data","config/table-codec","world","region-entry","plorant","north-ebisdo","grande","guild-kit",
    "guild-frontier","guild-guide","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs")].filter(Boolean)){
    if(!scripts.has(k))scripts.set(k,new vm.Script(fs.readFileSync(path.join(root,"coast",k+".js"),"utf8"),{filename:k+".js"}));
    scripts.get(k).runInContext(c);
  }
  return {...vm.runInContext("({CoastArt,Coast,Grande,GrandeWorld,CoastBalance,CoastTuning,Expedition,Rift})",c),location,storage};
}
const w=world("knibbs"),{Grande:G,Coast:C,Expedition:E,CoastArt:A,GrandeWorld:W}=w;
A.landscape(true);
const g=E.create(),s=g.state;
for(const home of ["port","guild","plorant","north-ebisdo"]){
  const b=C.byId.get(home),r=W.get(home);
  const sites=C.sites.filter(a=>a.home===home),mobs=s.mobs.filter(m=>m.site.home===home);
  test(home+" · 成员落脚、整队视线及道路中心仇恨",()=>{
    for(const a of sites)for(const other of sites){
      if(a===other)continue;
      const gap=Math.hypot(a.x-other.x,a.z-other.z);
      assert.ok(gap>=(a.resource||other.resource?16:22),a.id+" "+other.id);
    }
    for(const m of mobs){
      const a=m.site,label=a.id+"/"+(m.member||0);
      assert.equal(C.land(m.x,m.z)?.id,home,label);
      if(m.member){
        assert.ok(C.clear(m.group[0],m),label);
        for(const u of m.group)if(m!==u)assert.ok(Math.hypot(m.x-u.x,m.z-u.z)>2.49,label);
      }
      const rad=a.resource?.85:a.isBoss?1.42:a.size*.61+.39;
      for(let j=0;j<12;j++)assert.ok(C.walkable(m.x+Math.cos(j*Math.PI/6)*rad,m.z+Math.sin(j*Math.PI/6)*rad),label);
      if(a.resource||a.leader||a.isBoss)continue;
      for(const line of b.trails){
        const path=line.map(q=>q==="camp"?b.camp:q);
        for(let j=1;j<path.length;j++){
          const [x,z]=path[j-1],u=path[j][0]-x,v=path[j][1]-z;
          const px=m.x-b.x-x,pz=m.z-b.z-z;
          const k=Math.max(0,Math.min(1,(px*u+pz*v)/(u*u+v*v||1)));
          const d=Math.hypot(px-k*u,pz-k*v);
          assert.ok(d>a.notice,label+" road="+d+" aggro="+a.notice);
        }
      }
    }
  });
  test(home+" · 9:16 逐米数实际视野内的整处目标，主路保留空隙",()=>{
    const h=Math.max(r?.portraitMinHeight||0,(r?.portraitWidth??G.plan.portraitWidth)*16/9),width=h*9/16;
    const cs=Math.cos(G.plan.yaw),sn=Math.sin(G.plan.yaw),D=h/2/Math.tan(Math.PI/18);
    const units=mobs.map(m=>({x:m.x,z:m.z,y:C.floor(m.x,m.z)+(m.site.labelHeight||m.site.size*2.35)*.48,id:m.site.id}));
    let n=0,one=0,empty=0,worst=0,gap=0;
    for(const line of b.trails){
      const path=line.map(q=>q==="camp"?b.camp:q);
      gap=0;
      for(let j=1;j<path.length;j++){
        const [x,z]=path[j-1],u=path[j][0]-x,v=path[j][1]-z;
        const len=Math.ceil(Math.hypot(u,v));
        for(let k=0;k<len;k++){
          const X=x+b.x+k*u/len,Z=z+b.z+k*v/len;
          const Y=C.floor(X,Z)+(home==="guild"?1.42:0);
          const seen=new Set();
          // Count before any nameplate budget, sorting, wall or foliage culling.
          for(const a of units){
            const dx=a.x-X,dz=a.z-Z;
            if(Math.abs(dx)>35||Math.abs(dz)>60)continue;
            const depth=dz*cs+dx*sn+h*.095+1.15,alt=a.y-Y;
            const scale=1-(depth*.809016994+alt*.587785252)/D;
            const px=.5+(dx*cs-dz*sn)/(width*scale),py=.5+(depth*.587785252-alt*.809016994)/(h*scale);
            if(px<=0||px>=1||py<=.077||py>=.99||px>.755&&py<.36||px>.60&&py>.837||px<.35&&py<.177)continue;
            seen.add(a.id);
          }
          n++;
          if(!seen.size){empty++;worst=Math.max(worst,++gap);}else gap=0;
          if(seen.size===1)one++;
          assert.ok(seen.size<=2,home+" "+[X,Z]+" "+[...seen]);
        }
      }
    }
    assert.ok(n>500&&one/n>.72&&empty/n<.16&&worst<=31,JSON.stringify({home,n,one,empty,worst}));
  });
}
test("出门一颗小奖励、支路与后期大额同区保留，四区精英不兼送属性",()=>{
  const get=id=>C.bySite.get(id);
  for(const [id,loot,n] of [
    ["harvest-0","salt",1],["harvest-4","salt",2],["north-snail","salt",3],["harvest-16","salt",4],
    ["west-line-1","mana",5],["cliff-otter","mana",12],
    ["supplies-1","salt",1],["supplies-5","salt",2],["supplies-9","salt",4],["lane-g-138","dew",1],
    ["pl-285","salt",1],["pl-52","salt",3],["pl-41","salt",4],["pl-61","mana",12],
    ["ne-002","salt",1],["ne-032","salt",1],["ne-080","salt",4],["ne-096","mana",12]
  ])assert.deepEqual([get(id).loot,get(id).amount],[loot,n],id);
  for(const a of C.sites)if(a.elite)assert.equal(a.amount,0,a.id);
});
test("稀疏化前的未到账奖励按原数值入袋一次，存活点保持次数和计时",()=>{
  const storage=new Map(),v=world("knibbs","","",storage),key=v.Grande.storage+"save",g=v.Expedition.create();
  g.state.bag.salt=7;g.save();
  const old=JSON.parse(storage.get(key));
  Object.assign(old.defeated,{"lane-g-001":1,"ne-064":1,"harvest-0":1});
  old.spent["harvest-0"]=1;old.respawn["harvest-0"]=150;
  old.pending=[{source:"lane-g-001",loot:"salt",qty:2},{source:"harvest-0",loot:"salt",qty:1},{source:"none",loot:"salt",qty:55}];
  old.relics=[{source:"ne-064",kind:"metal",items:{alloy:2}},{source:"none",kind:"metal",items:{alloy:55}}];
  storage.set(key,JSON.stringify(old));
  const fresh=v.Expedition.create();
  assert.equal(fresh.state.bag.salt,9);assert.equal(fresh.state.materials.alloy,2);
  assert.ok(fresh.state.cooldowns["harvest-0"]>147);
  for(let i=0;i<60;i++)fresh.step(1/60);
  fresh.save();
  const again=v.Expedition.create();
  assert.equal(again.state.bag.salt,10);assert.equal(again.state.materials.alloy,2);
  assert.ok(!again.state.defeated["lane-g-001"]&&!again.state.defeated["ne-064"]);
});
for(const hero of ["knibbs","ric","haart"])test(hero+" · 四区精英只给材料，三系和锻材全日总量正确",()=>{
  const {Coast,CoastTuning,CoastBalance,Expedition,Rift}=world(hero);
  const g=Expedition.create({trialProfile:CoastTuning.defaults()});
  // The reef hunter is earth. Ric and Haart's palettes use its dark fallback.
  const reef={knibbs:[8,8,32],ric:[32,8,8],haart:[32,8,8]};
  for(const [home,cores,alloy] of [["port",[8,4,12],2],["guild",[4,4,16],2],["plorant",[8,8,8],14],["north-ebisdo",reef[hero],4]]){
    const totals={};
    for(const a of Coast.sites.filter(s=>s.home===home&&s.elite)){
      assert.ok(g.gm.encounter(a.id,"defeat"));
      const drops=g.state.drops.filter(d=>d.source===a.id);
      for(const d of drops){
        assert.ok(!d.qty&&!d.imprint);
        for(const [key,n] of Object.entries(d.items))totals[key]=(totals[key]||0)+n*a.charges;
      }
    }
    assert.equal(totals.alloy,alloy);
    assert.equal(totals.scroll,cores.reduce((sum,v)=>sum+v,0),home);
    for(const [i,element] of Rift.palette.entries())assert.equal(totals[element]||0,cores[i],home+" · "+element);
  }
  const next=Expedition.create({trialProfile:CoastTuning.defaults()});
  const a=Coast.bySite.get("ne-155"),id=CoastBalance.siteKey(a),rules=CoastBalance.defaults();
  assert.equal(rules[id].materialSets,2);
  rules[id].materialSets=3;next.applyBalance(CoastBalance.configure(rules).patch);
  assert.ok(next.gm.encounter(a.id,"defeat"));
  assert.equal(next.state.drops.find(d=>d.source===a.id).items.alloy,3);
});test("斜着离开南湾，穿过灯塔北侧，再沿原路返回，不擦路牌或被动清点",()=>{
  const v=world("knibbs");v.CoastArt.landscape(true);
  const game=v.Expedition.create(),q=game.state,b=v.Coast.byId.get("port");
  assert.equal(game.gm,null);
  for(const [x,z] of [[18,92],[17,86],[18,92],[16,104]]){
    const dx=()=>x+b.x-q.player.x,dz=()=>z+b.z-q.player.z;
    for(let i=0;i<180&&Math.hypot(dx(),dz())>.15;i++){
      q.manual={x:dx(),z:dz()};
      game.step(1/60);
    }
    assert.ok(Math.hypot(dx(),dz())<.2);
    assert.equal(q.bag.salt,0);assert.equal(q.player.hp,100);
    assert.ok(!game.inCombat());
  }
});
test("四图道路的中线和左右半米均可连续通行",()=>{
  for(const home of ["port","guild","north-ebisdo","plorant"]){
    const b=C.byId.get(home);
    for(const line of b.trails){
      const path=line.map(p=>p==="camp"?b.camp:p);
      for(let i=1;i<path.length;i++){
        const [x,z]=path[i-1],dx=path[i][0]-x,dz=path[i][1]-z,L=Math.hypot(dx,dz);
        for(let j=0;j<=L;j+=.2){
          const X=b.x+x+dx*j/L,Z=b.z+z+dz*j/L;
          for(const d of [-.55,0,.55])if(!C.walkable(X+d*dz/L,Z-d*dx/L))assert.fail(home+" "+X+" "+Z);
        }
      }
    }
  }
});
