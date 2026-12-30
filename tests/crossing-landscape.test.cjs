"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const {Coast:c,CoastArt,GrandeWorld,Grande,ctx,storage,Expedition}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const paths=c.bridges.filter(b=>b.banks&&!b.pass);
const pass=c.bridges.find(b=>b.pass);
const close=(a,b,epsilon=.001)=>assert.ok(Math.abs(a-b)<epsilon,a+" / "+b);

test("北崖、工会和紫雾三路的弯道两侧均可走，旧关卡前后保持原宽度和区域",()=>{
  assert.deepEqual(Array.from(paths,b=>b.to).sort(),["guild","north-ebisdo","plorant"]);
  for(const b of paths){
    assert.ok(b.banks.length===(b.to==="north-ebisdo"?4:2));
    for(const end of [0,1])assert.equal(c.widthAt(b,end),b.width);
    for(const side of [-1,1]){
      const t=.5+side*6/b.length,p=c.crossing(b,t);
      assert.equal(c.widthAt(b,t),b.width);
      assert.equal(c.district(p.x,p.z).id,side<0?b.from:b.to);
    }
    let broad=0;
    for(let j=0;j<=300;j++){
      const t=j/300,p=c.crossing(b,t),w=c.widthAt(b,t)*.5;
      if(w>10)broad++;
      for(const sign of [-1,1])for(const off of [w*.5,w-.19,w+.17]){
        const x=p.x-sign*p.dz*off,z=p.z+sign*p.dx*off,d=c.deck(x,z);
        if(off>w){
          assert.notEqual(d?.b,b);
          if(!c.land(x,z)){
            const hillside=c.uplands?.at(x,z);
            if(hillside){
              close(c.floor(x,z),hillside.y);
              assert.equal(c.district(x,z).id,hillside.t<.5?hillside.b.from:hillside.b.to);
            }else assert.equal(c.walkable(x,z),false);
          }
        }else{
          assert.equal(d?.b,b);
          assert.ok(c.walkable(x,z),b.name+" / "+t);
          close(c.floor(x,z),c.bankHeight(b,t,x,z,off));
        }
      }
    }
    assert.ok(broad>80);
    assert.ok(b.verge.length>6);
    for(const p of b.verge){
      assert.equal(c.deck(p.x,p.z)?.b,b);
      assert.equal(c.walkable(p.x,p.z),false);
      close(c.floor(p.x,p.z),p.y);
    }
  }
});

test("路面、草坡和礁岸保留 UV，地形生成线程与游戏共用高程",()=>{
  const {groups,props}=CoastArt.landscape(true);
  const worker=ctx.buildCoastChart({...structuredClone(GrandeWorld.scenery(c)),layout:c.layout});
  for(const b of [...paths,pass]){
    const other=worker.bridges.find(v=>v.to===b.to);
    assert.deepEqual(Array.from(other.verge,p=>[p.x,p.y,p.z]),Array.from(b.verge,p=>[p.x,p.y,p.z]));
    for(const p of b.verge)assert.ok(props.includes(p));
    const strips=groups.filter(g=>g.name===b.name&&g.shoal);
    const distances=[];
    for(const g of strips){
      assert.equal(g.vertices.length,g.colors.length);
      assert.equal(g.vertices.length/3,g.uvs.length/2);
      assert.ok(g.indices.every(n=>n>=0&&n<g.uvs.length/2));
      for(let j=0;j<g.uvs.length;j+=2){
        const u=g.uvs[j],v=g.uvs[j+1],t=v/b.length;
        if(!b.banks.some(([lo,hi])=>t>=lo&&t<=hi))continue;
        const [x,y,z]=g.vertices.slice(j*1.5,j*1.5+3),p=c.crossing(b,t);
        const distance=Math.hypot(x-p.x,z-p.z),w=c.widthAt(b,t)*.5;
        if(!u){close(distance,0);distances.push(v);}
        // The field mesh carries the first section and the pass surface
        // feathers in under it at the rise, finishing by northing 345.
        if(distance<=w+.001&&(!b.pass||p.z>=345)){
          const city=b.pass&&p.z>=505?c.height(c.byId.get("lusgate"),x,z):-Infinity;
          close(Math.max(city,y),c.bankHeight(b,t,x,z,distance),b.pass&&p.z>=505?.1:.03);
        }
      }
    }
    for(const [a,h] of b.banks)for(let t=a;t<h;t+=1/b.length){
      if(b.pass&&c.crossing(b,t).z<330)continue;
      assert.ok(distances.some(v=>Math.abs(v-t*b.length)<1),b.name+" / "+t);
    }
  }
});

test("小地图沿真实路肩填色，工会原有的山坡树木不会穿过新路",()=>{
  const source=fs.readFileSync(path.join(__dirname,"../coast/minimap.js"),"utf8")+"\nmakeMiniChart";
  const frontier=ctx.makeGuildFrontier(ctx.Grande.plan);
  frontier.eachPlant((x,z)=>{
    const d=c.deck(x+ctx.Grande.guildX,z);
    assert.ok(!d?.b.banks);
  });
  for(const b of [...paths,pass]){
    const fills=[];
    const g={setTransform(){},fillRect(){},stroke(){},arc(){},closePath(){},
      beginPath(){this.path=[];},lineTo(x,z){this.path.push([x,z]);},fill(){fills.push(this.path);}};
    const make=vm.runInNewContext(source,{document:{createElement:()=>({getContext:()=>g})},
      Coast:{...c,bridges:[b],piers:[],islands:[],obstacles:[],reaches:null}});
    const p=c.crossing(b,.5);
    make().refresh(p.x,p.z);
    assert.ok(fills[0].length>=2*b.length);
    for(const [x,z] of fills[0]){
      const {t,d}=c.bankProjection(b,x,z);
      close(d,c.widthAt(b,t)*.5);
    }
  }
});

test("西坡驿路自磨坊田路经山坳抵达西北缓肩，两端齐平且路口之外不延伸虚拟路面",()=>{
  assert.equal(pass.from,"guild");assert.equal(pass.to,"lusgate");
  assert.deepEqual(Array.from(pass.a),[-1001,246]);
  assert.deepEqual(Array.from(pass.b),[-1012,522]);
  assert.ok(pass.length>300&&pass.length<320);
  const inn=c.homes.list.at(-1),front=c.homes.world(inn,inn.door,inn.spec.apron+1.2);
  assert.equal(inn.layout.name,"田路驿舍");assert.equal(inn.variant,2);
  const lane=GrandeWorld.passAt(259.3),X=c.byId.get("guild").x+lane.x;
  for(let k=0;k<=80;k++)assert.ok(c.walkable(front.x+(X-front.x)*k/80,front.z+(259.3-front.z)*k/80));
  let previous=null,meadows=0;
  for(let j=0;j<=800;j++){
    const t=j/800,p=c.crossing(pass,t),w=c.widthAt(pass,t)*.5;
    if(w>11)meadows++;
    if(previous)assert.ok(Math.abs(p.y-previous.y)<.4*pass.length/800);
    previous=p;
    close(c.floor(p.x,p.z),p.y,.01);
    for(const d of [-w+.14,-2.85,0,2.85,w-.14]){
      const x=p.x-p.dz*d,z=p.z+p.dx*d,hit=c.deck(x,z);
      assert.equal(hit?.b,pass);
      close(hit.t,t);close(hit.d,Math.abs(d));
      if(Math.abs(d)<=2.85)assert.ok(c.walkable(x,z));
    }
  }
  assert.ok(meadows>160);
  for(const v of pass.verge){
    assert.equal(c.walkable(v.x,v.z),false);
    close(c.floor(v.x,v.z),v.y);
  }
  for(const end of [0,1]){
    const sign=end?1:-1,p=c.crossing(pass,end);
    for(const d of [-3,-1,0,1,3]){
      const x=p.x-p.dz*d,z=p.z+p.dx*d;
      const X=x+sign*p.dx*.06,Z=z+sign*p.dz*.06;
      assert.equal(c.land(X,Z).id,end?"lusgate":"guild");
      assert.equal(c.deck(X,Z),undefined);
      close(c.floor(X,Z),c.floor(x,z),.12);
    }
  }
});

test("驿舍货车在两套实装模型下四轮都落地，轮缘不陷入路基十厘米以上",()=>{
  const {blocks}=ctx.makeGuildFrontier(Grande.plan);
  const a=blocks.find(o=>o.id==="cart"&&o.x===-162&&o.z===249.5);
  const C=Math.cos(a.yaw),S=Math.sin(a.yaw),c=Math.cos(a.roll),s=Math.sin(a.roll);
  for(const detail of ["light","full"]){
    const host={window:{GuildPackets:{}}};
    const asset=path.join(__dirname,"../coast/assets/city",detail,"wagon.js");
    vm.runInNewContext(fs.readFileSync(asset,"utf8"),host);
    const [n,,text]=host.window.GuildPackets.wagon,data=Buffer.from(text,"base64");
    const bottom=[Infinity,Infinity,Infinity,Infinity];
    for(let i=0;i<n;i++){
      const x=(data.readUInt16LE(i*6)/65535-.5)*a.w,y=data.readUInt16LE(i*6+2)/65535*a.h;
      if(y>.55)continue;
      const z=(data.readUInt16LE(i*6+4)/65535-.5)*a.d,u=x*c-y*s;
      const field=ctx.GrandeCity.height(a.x+u*C+z*S,a.z-u*S+z*C)-.016;
      const wheel=(x>0?2:0)+(z>0?1:0);
      bottom[wheel]=Math.min(bottom[wheel],a.y+x*s+y*c-field);
    }
    for(const offset of bottom)assert.ok(offset>=-.1&&offset<=0,detail+" / "+offset);
  }
});

test("四条过境路的两侧路肩在可行走地块边缘与当地高程连成缓坡",()=>{
  for(const b of [...paths,pass])for(let j=0;j<450;j++){
    const t=j/450,p=c.crossing(b,t),w=c.widthAt(b,t)*.5;
    for(const sign of [-1,1]){
      const at=r=>[p.x-sign*p.dz*r,p.z+sign*p.dx*r];
      const a=at(w-.15),e=at(w+.04);
      if(c.land(...e)&&c.walkable(...e)&&c.walkable(...a))close(c.floor(...a),c.floor(...e),.16);
    }
  }
});

test("旧版三路两侧最外一行可落脚的坐标仍可用于换角续行",()=>{
  for(const b of paths){
    const dx=b.b[0]-b.a[0],dz=b.b[1]-b.a[1],length=Math.hypot(dx,dz);
    const n=b.to==="guild"?10:Math.ceil(length/4);
    const bend=b.to==="guild"?2:b.to==="plorant"?0:11;
    const old=j=>{
      const t=j/n,offset=Math.sin(t*Math.PI)*bend/length;
      return [b.a[0]+dx*t-dz*offset,b.a[1]+dz*t+dx*offset];
    };
    for(let j=1;j<=n;j++){
      const [x,z]=old(j-1),[X,Z]=old(j),u=X-x,v=Z-z,L=Math.hypot(u,v);
      for(let k=0;k<=L*2;k++)for(const offset of [-1,0,1]){
        const d=offset*(b.width*.5-.120001);
        assert.ok(c.walkable(x+(k*.5*u-d*v)/L,z+(k*.5*v+d*u)/L),b.name+" / "+j);
      }
    }
  }
});

test("北城旧房号、新旅店和西坡驿路均可按原位续行，旧田地受占时只回落门前",()=>{
  const homes=c.homes,slot=GrandeWorld.worldSlot(),inn=homes.list.at(-1);
  function resume(zone,x,z,homeId){
    const handoff={hero:"knibbs",zone,x,z,homeId};
    const raw=JSON.stringify({campaignLedger:1,version:9,currentHero:"knibbs",camp:"port",
      story:{"pl-door":true},defeated:{"pl-giant":1},handoff});
    storage.set(slot,raw);
    const s=Expedition.create().state;
    assert.equal(storage.get(slot),raw);
    assert.equal(s.dwelling.current?.id,homeId);
    return s.player;
  }
  assert.equal(inn.id,379);
  for(let id=365;id<=379;id++){
    const a=homes.list[id],{x,z}=homes.world(a,a.door,a.spec.hinge-.8);
    const p=resume(id===379?"guild":"north-ebisdo",x,z,id);
    close(p.x,x);close(p.z,z);
  }
  const front=homes.world(inn,inn.door,inn.spec.apron+1.2);
  for(const [x,z] of [[inn.x,inn.z],[-1022,249.5]]){
    const p=resume("guild",x,z);
    close(p.x,front.x);close(p.z,front.z);
  }
  for(const b of [...paths,pass])for(const t of [.13,.46,.57,.93]){
    const {x,z}=c.crossing(b,t),p=resume(t<.5?b.from:b.to,x,z);
    close(p.x,x);close(p.z,z);
  }
  storage.delete(slot);
  for(const worldSave of [true,false]){
    const key=Grande.storage+"save";
    const raw=JSON.stringify({worldSave,version:9,camp:"guild",story:{"pl-door":true},
      handoff:{hero:"knibbs",zone:"guild",x:inn.x,z:inn.z}});
    storage.set(key,raw);
    const p=Expedition.create().state.player;
    close(p.x,front.x);close(p.z,front.z);
    assert.equal(storage.get(key),raw);
    storage.delete(key);
  }
});
