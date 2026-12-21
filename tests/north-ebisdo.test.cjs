"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,"..");
const read=file=>fs.readFileSync(path.join(root,file),"utf8");
const assets="coast/assets/north-ebisdo/";
function expedition(hero="knibbs",kit="",seed=1,storage={}){
  const random=Object.create(Math);
  random.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const context={Math:random,URLSearchParams,document:{write(){}},
    location:{search:"?hero="+hero+"&region=north-ebisdo&run=survey&kit="+kit},
    localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]}};
  context.window=context;vm.createContext(context);
  for(const file of ["platform","config/tables-data","config/table-codec","region-entry","north-ebisdo",
    "north-ebisdo-actors","north-ebisdo-scene","grande","guild-kit","guild-frontier","guild-guide",
    "guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs"),"prologue"]){
    vm.runInContext(read("coast/"+file+".js"),context,{filename:file+".js"});
  }
  return vm.runInContext("({Coast,Grande,Rift,Prologue,Expedition,region:GrandeRegion})",context);
}
function step(game,frames){for(let i=0;i<frames;i++)game.step(1/60);}

test("North Ebisdo keeps clear walking lanes and a readable portrait view",()=>{
  const {region:r,Coast}=expedition();
  assert.equal(r.rx*2,440);assert.equal(r.rz*2,350);
  assert.equal(r.sites.length,51);
  assert.equal(new Set(r.sites.map(p=>p.id)).size,r.sites.length);
  assert.equal(r.waypoints.length,5);
  assert.equal(r.npcs.length,2);
  assert.equal(r.forges.length,1);
  assert.ok(r.height(181,-141)>r.height(...r.camp)+12);
  const cs=Math.cos(Math.PI/12),sn=Math.sin(Math.PI/12);
  const c=Math.cos(Math.PI/5),s=Math.sin(Math.PI/5);
  function projection(aspect){
    const height=Math.max(r.portraitMinHeight,r.portraitWidth/aspect);
    return {width:height*aspect,height,eye:height*.5/Math.tan(Math.PI/18),lead:height*.095+1.15};
  }
  const phone=projection(9/16);
  // Sight from the balcony crosses an opening with low handrails. Probe
  // the actual line above the lower boardwalk at each rail. Walking routes
  // through the stair and all direct pin-to-pin paths are checked separately.
  function overRail(x,z,q){
    const {decor,trade}=r.landscape;
    if(r.height(x,z)<trade.high-.01||!r.npcs.some(n=>n.x===x&&n.z===z))return false;
    const y=trade.high+1.72,end=r.height(q.x,q.z)+q.labelHeight*.63;
    const extents={rail:[2.06,.25,1.32],lip:[1.56,1.16,11.85],bay:[2.95,2.08,3.53],stall:[1.83,1,3.02],
      warehouse:[3.3,2.73,4.62],coral:[.66,.54,.91],barrel:[.59,.56,1.27],riser:[1.41,2.79,5.13]};
    for(const o of decor){
      const shape=extents[o.kind];
      if(!shape||Math.abs(o.x-x)>16||Math.abs(o.z-z)>16)continue;
      const [sx,sy,sz]=o.stretch||[1,1,1],w=shape[0]*sx*o.scale,d=shape[1]*sz*o.scale,h=shape[2]*sy*o.scale;
      for(let j=0;j<=60;j++){
        const k=j/60,u=x+(q.x-x)*k-o.x,v=z+(q.z-z)*k-o.z;
        const side=u*Math.cos(o.yaw)-v*Math.sin(o.yaw),depth=v*Math.cos(o.yaw)+u*Math.sin(o.yaw);
        if(Math.abs(side)>w||Math.abs(depth)>d)continue;
        const height=o.kind==="riser"?r.height(x+(q.x-x)*k,z+(q.z-z)*k)+.74:o.y+h;
        if(y+(end-y)*k<=height)return false;
      }
    }
    return true;
  }
  function visible(x,z,lens=phone){
    let count=0;
    const {width,height,eye,lead}=lens;
    for(const q of r.sites){
      const a=q.x-x,b=q.z-z,u=a*cs-b*sn,v=a*sn+b*cs;
      if(Math.abs(u)>22||Math.abs(v)>48)continue;
      if(!r.clear(x,z,q.x,q.z)&&!overRail(x,z,q))continue;
      // Project the target centre through the same camera offset and pitch.
      // Uphill and downhill contacts have different apparent screen sizes.
      const dy=r.height(q.x,q.z)-r.height(x,z)+(q.labelHeight-.48)*.5;
      const depth=v+lead,f=1-(depth*c+dy*s)/eye;
      const sx=u/(width*.5*f),sy=(dy*c-depth*s)/(height*.5*f);
      if(Math.max(Math.abs(sx),Math.abs(sy))>.96)continue;
      count++;
    }
    return count;
  }
  for(const p of [...r.sites,...r.waypoints,...r.forges,...r.npcs]){
    const q=Coast.bySite.get(p.id);
    assert.ok(!r.blocked(p.x,p.z),p.id);
    assert.ok(visible(p.x,p.z)<=3,p.id+" too dense");
    if(q){
      for(const ratio of [9/20,.65,3/4,.9,.99])assert.ok(visible(p.x,p.z,projection(ratio))<=4,p.id+" aspect "+ratio);
      assert.equal(q.x,r.x+p.x);assert.equal(q.z,r.z+p.z);
      assert.equal(Coast.floor(q.x,q.z).toFixed(5),r.height(p.x,p.z).toFixed(5));
    }
  }
  for(const bank of r.landscape.banks)for(let j=1;j<bank.length;j++){
    const [x,z]=bank[j-1],[X,Z]=bank[j],d=Math.hypot(X-x,Z-z);
    assert.ok(d>=12&&d<=17,"pin spacing "+d);
    assert.ok(r.clear(x,z,X,Z),"obstacle on pin line "+bank[j-1]+" to "+bank[j]);
  }
  let length=0,samples=0,covered=0;
  for(const line of r.trails)for(let j=1;j<line.length;j++){
    const [x,z]=line[j-1],[X,Z]=line[j],d=Math.hypot(X-x,Z-z),steps=Math.ceil(10*d);
    length+=d;
    for(let k=0;k<=steps;k++){
      const a=x+(X-x)*k/steps,b=z+(Z-z)*k/steps;
      assert.ok(!r.blocked(a,b),"trail at "+a+", "+b);
      const count=visible(a,b);
      assert.ok(count<=3,"crowded trail at "+a+", "+b);
      if(count)covered++;
      samples++;
    }
  }
  assert.ok(length>1200);assert.ok(covered/samples>.75,"coverage "+covered/samples);
});

test("A short diagonal through the rotated quay corner requires a bend",()=>{
  const {Coast}=expedition("knibbs"),r=Coast.byId.get("north-ebisdo");
  const from={x:r.x-89.699,z:r.z+104.679},goal={x:r.x-151,z:r.z+145};
  assert.ok(Coast.walkable(from.x,from.z,true));
  assert.ok(Coast.walkable(goal.x,goal.z,true));
  assert.equal(Coast.clear(from,goal),false);
  assert.equal(Coast.clear(goal,from),false);
});
test("Camp paths reach every site, merchant, beacon and smithy without crossing a wall or open water",()=>{
  const {region:r,Coast}=expedition();
  assert.ok(r.blocked(219,174)&&r.blocked(-119,35));
  assert.ok(r.landscape.decks.length>100);
  for(const [x,z] of r.landscape.decks){
    assert.ok(r.landscape.deckAt(x,z));
    assert.equal(r.height(x,z),r.landscape.tideLevel+r.landscape.galleryRise(x,z));
  }
  for(const {kind,x,z} of r.landscape.decor){
    if(["bay","lip","warehouse","stall","crane","wheel","wagon","rock","pillar"].includes(kind))
      assert.ok(r.blocked(x,z),"no collision at "+kind+" "+x+","+z);
  }
  const {arcade:a,trade}=r.landscape;
  for(const n of r.npcs){
    assert.equal(r.height(n.x,n.z),trade.high,n.id);
    assert.ok(r.clear(n.x,n.z,a.x,n.z)&&r.clear(a.x,n.z,a.x,a.start+.1),n.id+" has no route down the stairs");
  }
  let previous=trade.low;
  for(let z=a.start;z>a.end+.5;z-=.15){
    const h=r.height(a.x,z);
    assert.ok(!r.blocked(a.x,z)&&h>=previous&&h-previous<.125);
    previous=h;
  }
  assert.equal(previous,trade.high);
  assert.ok(r.blocked(trade.x,trade.z));
  assert.ok(r.blocked(a.left,a.top)&&r.blocked(a.right,a.top));
  for(const goal of [...Coast.sites,...Coast.npcs,...Coast.waypoints,...Coast.forges]){
    const start={...Coast.spawn};let n=0;
    while(Math.hypot(start.x-goal.x,start.z-goal.z)>.001){
      const bend=r.waypoint(start,goal);
      assert.ok(bend&&++n<120,"no route to "+goal.id);
      assert.ok(Coast.clear(start,bend),"cut corner towards "+goal.id);
      assert.ok(Math.hypot(start.x-bend.x,start.z-bend.z)>.001,"stuck towards "+goal.id);
      start.x=bend.x;start.z=bend.z;
    }
  }
});

test("All five beacons activate, persist and accept return trips without a spawn ambush",()=>{
  const storage={};
  const {Coast,Expedition,Prologue}=expedition("knibbs","",1,storage);
  const g=Expedition.create(),s=g.state,p=s.player;
  step(g,2);
  assert.ok(s.beacons["ne-quay"]);
  assert.ok(!g.canTeleport("ne-cliff"));
  for(const b of Coast.waypoints){
    Object.assign(p,{x:b.x,z:b.z});step(g,4);
    assert.ok(s.beacons[b.id]&&g.canTeleport(b.id),b.id);
    assert.ok(!g.inCombat());
  }
  g.save();
  const resume=expedition("knibbs","",1,storage).Expedition.create();
  for(const b of Coast.waypoints){
    assert.ok(resume.teleport(b.id),b.id);step(resume,60);
    const q=resume.state.player;
    assert.ok(!resume.state.travel&&!resume.inCombat(),b.id);
    assert.ok(Math.hypot(q.x-b.x,q.z-b.z)<2&&Coast.clear(q,b),b.id);
  }
  const forge=Coast.forges[0];
  p.x=forge.x;p.z=forge.z;step(g,4);
  assert.ok(g.nearForge());
  assert.equal(Prologue.npcs.length,2);
  for(const n of Prologue.npcs){
    assert.ok(n.lines.length>=2&&n.reply.length>=1&&n.after);
    assert.ok(n.portrait.startsWith("./"+assets));
    assert.ok(fs.statSync(path.join(root,n.portrait)).size>2000);
  }
  const other=expedition("ric","",1,storage).Expedition.create();
  assert.ok(!other.canTeleport("ne-cliff"),"bound to a different journal");
});

test("Regional daily growth, all three local card carriers and the gate reward remain distinct",()=>{
  for(const hero of ["knibbs","ric"]){
    const {Coast,Grande,Expedition}=expedition(hero);
    const g=Expedition.create(),s=g.state,base=g.stats(),sum={};
    const lords=Coast.sites.filter(p=>p.leader||p.isBoss);
    assert.equal(lords.length,4);
    assert.equal(lords.at(-1).id,"ne-leviathan");
    for(const [i,a] of lords.entries()){
      assert.equal(a.unlockSkill,Grande.order[i+1]);assert.ok(a.firstOnly);
    }
    for(const a of Coast.sites){
      if(a.leader||a.isBoss)continue;
      assert.ok((a.elite?a.amount===0:a.amount>0)&&Number.isSafeInteger(a.amount),a.id);
      sum[a.loot]=(sum[a.loot]||0)+a.amount*a.charges;
    }
    for(const [key,value] of Object.entries({salt:218,bud:584,mana:1452,focus:304,dew:20})){
      assert.equal(sum[key],value,key+" has "+sum[key]);
      s.bag[key]+=sum[key];
    }
    for(const sec of ["keen","dodge","guard","resist","swift"])assert.equal(sum[sec],undefined,sec);
    assert.equal(g.stats().maxHp-base.maxHp,2920);
  }
});


test("Crests spend a single contact, volleys have independent blades and BREAK cancels remaining salvos",()=>{
  const {region:r}=expedition(),mechanic=r.combat;
  const site=r.sites.find(a=>a.isBoss);
  const m={site,wave:2,x:site.x+r.x,z:site.z+r.z,step:0,aggressive:true};
  const p={x:m.x+1,z:m.z+7},state={time:0},volleys=new Map();
  let contacts=0,committedPower=0;
  const ctx={p,state,fx(){},hurt(){contacts++;},
    bullet(source,a,power,homing,token){
      assert.equal(source,m);assert.ok(power>0&&!homing);
      if(!volleys.has(token)){volleys.set(token,[]);committedPower+=power;}
      volleys.get(token).push(+a.toFixed(3));
    }};
  const tick=n=>{for(let j=0;j<n;j++){state.time+=1/60;mechanic.tick(m,1/60,ctx);}};
  function launch(){
    const w=m.warn={x:p.x,z:p.z,duration:m.site.warning};
    tick(1);assert.ok(w.label);
    m.warn=null;m.step++;assert.ok(mechanic.attack(m,w,ctx));
    return w;
  }
  mechanic.reset(m);
  const first=launch();assert.ok(first.crest);
  assert.match(first.label,/潮汐横扫/);
  tick(30);assert.equal(contacts,0);
  tick(6);assert.equal(contacts,1);
  tick(82);assert.equal(contacts,1);assert.equal(m.neCast,null);
  const second=launch();assert.ok(!second.crest);
  assert.match(second.label,/连环水刃/);
  tick(60);
  assert.equal(volleys.size,5);
  assert.ok(Math.abs(committedPower-site.power*site.heavyMult)<.0001);
  for(const line of volleys.values())assert.equal(new Set(line).size,13);
  const opposing=launch();
  assert.equal(opposing.crest.dx,-first.crest.dx);
  m.broken=1;tick(1);assert.equal(m.neCast,null);
  m.broken=0;tick(100);assert.equal(contacts,1);
  volleys.clear();committedPower=0;
  m.site=r.sites.find(a=>a.skin==="jelly");m.wave=0;
  assert.match(launch().label,/电浆/);
  tick(24);assert.equal(volleys.size,2);
  assert.ok(Math.abs(committedPower-m.site.power*m.site.heavyMult)<.0001);
  for(const line of volleys.values())assert.equal(line.length,7);
  launch();mechanic.disengage(m);tick(30);
  assert.equal(volleys.size,3);assert.equal(m.neCast,null);
});

// Both characters have the same day's available resources. A fixed seed
// makes critical hits reproducible. Use normal casts, movement and rolls.
for(const hero of ["knibbs","ric"])test(hero+" clears the gate with the full deck and takes both local materials",()=>{
  const {Coast,Expedition}=expedition(hero,"full",1);
  const g=Expedition.create(),s=g.state,m=s.mobs.find(m=>m.site.isBoss),p=s.player;
  let odd=0;
  for(const a of Coast.sites)if(!a.leader&&!a.isBoss)s.bag[a.loot]+=a.amount*(Math.floor(a.charges/2)+(a.charges%2?odd++%2:0));
  Object.assign(p,{x:m.x,z:m.z+2,hp:g.stats().maxHp});
  assert.equal(s.weapon,hero==="knibbs"?"wand":"blade");
  let broken=false,breaks=0,sweeps=0,fans=0;
  for(const i of s.deck)s.cards[g.catalogue.rift.skills[i].id].level=5;
  for(let i=0;i<180*60&&!m.dead&&!s.deaths;i++){
    const dx=m.x-p.x,dz=m.z-p.z,d=Math.hypot(dx,dz);
    const near=s.shots.some(q=>q.homing&&Math.hypot(q.x-p.x,q.z-p.z)<2.79);
    const crest=m.neCast?.crest,fan=m.warn&&!m.warn.crest&&m.warn.label;
    const approach=crest?(p.x-crest.x)*crest.dx+(p.z-crest.z)*crest.dz-crest.offset:Infinity;
    if(!p.roll&&p.rollCd<=0){
      if(crest&&approach<5.21&&approach>0){
        if(g.roll({x:-crest.dx,z:-crest.dz}))sweeps++;
      }else if(fan&&m.windup<=.07){
        if(g.roll({x:dx,z:dz}))fans++;
      }else if(near&&m.heavyCd>.96&&!m.neCast&&!m.warn)g.roll({x:dx,z:dz});
    }
    const moving=d>2.78&&!m.warn&&!crest;
    s.manual.x=moving?dx/d:0;s.manual.z=moving?dz/d:0;
    if(!p.roll&&!p.swing?.pending&&i%6===0)for(const j of hero==="knibbs"?[5,0,2,3]:s.deck)if(g.canCast(j)&&g.begin(j)){g.cast(m.x,m.z);break;}
    g.step(1/60);
    if(m.broken&&!broken)breaks++;
    broken=m.broken>0;
  }
  assert.ok(m.dead&&!s.deaths,"the character must survive");
  assert.ok(sweeps>0&&fans>0,"both specials must be seen and rolled through");
  // The standalone region uses the original four cards. No campaign finisher
  // or awakened passives. The light boss is weak to Ric's dark attacks.
  assert.equal(breaks,hero==="knibbs"?14:5,hero+" · "+breaks);
  assert.equal(m.neCast,null);
  assert.ok(s.drops.some(d=>d.source===m.site.id&&d.items?.alloy>0));
  assert.ok(s.drops.some(d=>d.source===m.site.id&&d.items?.scroll>0));
  Object.assign(p,{x:m.x,z:m.z});s.manual.x=s.manual.z=0;
  step(g,90);
  assert.ok(s.materials.alloy>0&&s.materials.scroll>0);
});



test("The ascending market streams join the water wall and local rain responds to traffic",()=>{
  const {region:r}=expedition();
  const {trade,flows,rainfall,wallPath}=r.landscape;
  assert.equal(flows.length,5);
  for(const {points,name} of flows){
    for(let j=1;j<points.length;j++)assert.ok(points[j][1]>points[j-1][1],name);
    const [x,y,z]=points.at(-1);
    const next=flows.some(f=>f.points.some(q=>q===points.at(-1))&&f.points!==points);
    assert.ok(next||wallPath.some(([a,b])=>x===a&&z===b),name+" stops in midair");
  }
  const [counter,rise,bay,cross]=flows;
  assert.ok(counter.points[0][1]<0&&bay.points[0][1]<0);
  assert.equal(counter.points.at(-1),rise.points[0]);
  assert.equal(bay.points.at(-1),rise.points[0]);
  assert.equal(cross.points[0],counter.points.at(-2));
  assert.equal(flows[4].points.at(-1),counter.points[2]);
  for(const [x,z] of r.landscape.canals)assert.ok(r.blocked(x,z));
  assert.ok(counter.points.some(([x,h,z])=>h>trade.high&&Math.hypot(x-trade.x,z-trade.z)<.4));
  for(let t=0;t<30;t+=.25){
    const dry=rainfall(...r.camp,t,0,0);
    const byWall=rainfall(-127,-84,t,0,0);
    const idle=rainfall(trade.x,trade.z,t,0,0),busy=rainfall(trade.x,trade.z,t,1,0);
    const breach=rainfall(180,-145,t,0,1);
    assert.ok(dry<.12&&byWall>dry+.37);
    assert.ok(busy-idle>.32&&busy<=1);
    assert.ok(breach>.96&&breach<=1);
    assert.equal(rainfall(...r.camp,t,1,0),dry);
  }
});


const keys=["ray","hunter","jelly","shell","broker","bay","lip","pier","riser",
  "coral","barrel","nacre","rail","stall","rock","wagon","envoy","warehouse","gate","steps","wheel","pillar","crane","sloop"];

function archive(level){
  const source=read(assets+level+".glb.js");
  const raw=Buffer.from(source.slice(source.indexOf('"')+1,source.lastIndexOf('"')),"base64");
  assert.equal(raw.toString("ascii",0,4),"glTF");
  assert.equal(raw.readUInt32LE(4),2);assert.equal(raw.readUInt32LE(8),raw.length);
  const n=raw.readUInt32LE(12);
  const doc=JSON.parse(raw.toString("utf8",20,20+n));
  const body=raw.subarray(28+n);
  function view(i){
    const v=doc.bufferViews[i],offset=v.byteOffset||0;
    assert.ok(offset>=0&&offset+v.byteLength<=body.byteLength);
    return body.subarray(offset,offset+v.byteLength);
  }
  return {doc,view,raw};
}
test("Both self-contained art tiers include the modular harbour, creature and merchant rigs and projected surfaces",()=>{
  const {doc:low}=archive("light");
  for(const tier of ["light","full"]){
    const {doc,view}=archive(tier),roots=doc.scenes[0].nodes.map(i=>doc.nodes[i].name);
    assert.deepEqual(new Set(roots),new Set(keys));
    assert.equal(doc.skins.length,6);
    assert.equal(doc.meshes.length,keys.length);
    assert.equal(doc.images.length,keys.length+4);
    assert.equal(doc.textures.length,doc.images.length);
    for(const tex of doc.textures){
      const image=doc.images[tex.extensions.EXT_texture_webp.source];
      assert.equal(image.mimeType,"image/webp");
      const bytes=view(image.bufferView);
      assert.ok(bytes.length>1000);
      assert.equal(bytes.toString("ascii",8,12),"WEBP");
    }
    for(const [j,name] of roots.entries()){
      const a=doc.meshes[j].primitives[0],count=doc.accessors[a.indices].count;
      assert.ok(count>900&&count<=50000&&count%3===0,name);
      if(tier==="full")assert.ok(count>low.accessors[low.meshes[j].primitives[0].indices].count,name);
      const vertexCount=doc.accessors[a.attributes.POSITION].count;
      const indices=view(doc.accessors[a.indices].bufferView);
      for(let i=0;i<count;i++)assert.ok(indices.readUInt16LE(i*2)<vertexCount,name);
      const actors=["hunter","ray","jelly","shell","broker","envoy"];
      if(!actors.includes(name)){
        assert.equal(doc.accessors[a.attributes.POSITION].componentType,5122);
        continue;
      }
      const skin=doc.skins.find(s=>s.name===name+"_bones");
      assert.ok(skin&&skin.joints.length>=10,name);
      const ibm=doc.accessors[skin.inverseBindMatrices];
      assert.equal(ibm.type,"MAT4");assert.equal(ibm.count,skin.joints.length);
      const weights=view(doc.accessors[a.attributes.WEIGHTS_0].bufferView);
      const joints=view(doc.accessors[a.attributes.JOINTS_0].bufferView);
      assert.equal(weights.length,vertexCount*4);assert.equal(joints.length,weights.length);
      const used=new Set();
      for(let i=0;i<weights.length;i+=4){
        let sum=0;
        for(let k=i;k<i+4;k++){
          assert.ok(joints[k]<skin.joints.length);
          if(weights[k]>0)used.add(joints[k]);
          sum+=weights[k];
        }
        assert.equal(sum,255,name+" has a detached skin vertex");
      }
      assert.equal(used.size,skin.joints.length,name+" has a joint with no influence");
    }
  }
  for(const k of ["envoy","broker"]){
    const reference=fs.readFileSync(path.join(root,assets,"concepts",k+".webp"));
    assert.equal(reference.toString("ascii",8,12),"WEBP");
  }
});

