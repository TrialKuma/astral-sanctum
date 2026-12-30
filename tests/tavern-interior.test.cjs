const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const base=path.join(__dirname,"..","coast");
const c={URLSearchParams,location:{search:"?hero=ric&kit=dual&run=frontier"}};
c.window=c;vm.createContext(c);
for(const file of ["platform","config/tables-data","config/table-codec","meridian/plan","meridian/court","grande","guild-kit","guild-frontier","guild-guide","guild","spells","chart","tuning","model","progression",...require("./helpers/engine.cjs"),"prologue"]){
  vm.runInContext(fs.readFileSync(path.join(base,file+".js"),"utf8"),c,{filename:file+".js"});
}
const {Grande,Coast,GrandeCity}=vm.runInContext("({Grande,Coast,Prologue,GrandeCity})",c);
const {guildX:origin}=Grande;
const walk=(x,z)=>Coast.walkable(x+origin,z);

test("紫面具酒馆可沿门廊从吧台左端绕至柜后，柜体和酒架不穿行",()=>{
  const route=[[36,84.6],[36,80],[38,78.2],[38,75.04],[45.5,75.04]];
  for(let i=1;i<route.length;i++){
    const [x,z]=route[i-1],[a,b]=route[i];
    assert.ok(GrandeCity.clear(x,z,a,b),[x,z,a,b].join(","));
    for(let k=0;k<=80;k++)assert.ok(walk(x+(a-x)*k/80,z+(b-z)*k/80),[i,k].join("/"));
  }
  for(const x of [39.7,42.5,45.4]){
    assert.ok(!walk(x,76.55)&&!walk(x,74.04));
    assert.ok(!GrandeCity.clear(x,75.04,x,78));
    assert.ok(GrandeCity.inTavern(x,75.04));
  }
});

test("两档酒馆柜台实体与后走道使用相同落点",()=>{
  for(const tier of ["light","full"]){
    const w={GuildPackets:{}};
    vm.runInNewContext(fs.readFileSync(path.join(base,"assets","city",tier,"interior.js"),"utf8"),{window:w});
    const [count,,data]=w.GuildPackets.interior,b=Buffer.from(data,"base64");
    let lo=100,hi=0;
    for(let i=0;i<count;i++){
      const x=33.56+14.1*b.readUInt16LE(i*6)/65535,y=4.73*b.readUInt16LE(i*6+2)/65535-.313,z=73.175+9.65*b.readUInt16LE(i*6+4)/65535;
      if(x>40&&x<46&&y>.32&&y<1.8&&z>75.3&&z<78){lo=Math.min(lo,z);hi=Math.max(hi,z)}
    }
    assert.ok(lo>75.70&&lo<75.90&&hi>77.05&&hi<77.40,[tier,lo,hi].join("/"));
  }
});
