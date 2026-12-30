"use strict";

const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {Coast:C,CoastArt,ctx}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const homes=C.homes,port=homes.list.filter(a=>a.harbor),{abs,hypot,max}=Math;

test("南港十二处新宅的檐口不接邻居、门阶不占路，实铺地面和草丛止于门外",()=>{
  assert.equal(port.length,12);
  Object.assign(ctx,{self:ctx,console,performance,AbortController,AbortSignal,TextEncoder,TextDecoder});
  for(const file of ["vendor/three.file.min","coast/scenery","coast/knibbs","coast/harbor-street"])
    vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file+".js"),"utf8"),ctx,{filename:file});
  const {landscape}=ctx.generateScenery(),surface=ctx.makePortSurface(landscape.groups);
  const dwelling=homes.bind({},{}),T=ctx.RiftFileThree;
  const stone=ctx.HarborStreet.ground(T,new T.Scene(),landscape,(x,z)=>dwelling.surface(x,z)??surface(x,z));
  const road=landscape.groups.find(g=>g.zone==="port"&&g.kind==="trail").vertices;
  for(const a of port){
    const tag="住宅 "+a.id,{w,d,apron}=a.spec,roof=a.roofline;
    const prop=landscape.props.find(p=>p.model==="chartHouse"&&a.x===p.x&&a.z===p.z);
    assert.equal(prop.y,a.base,tag+" 地基标高");
    assert.equal(prop.yaw,a.yaw,tag+" 外壳朝向");
    assert.equal(prop.scale,1);
    for(const other of port)if(other!==a)
      assert.ok(hypot(other.x-a.x,other.z-a.z)>2*hypot(roof.w,roof.d),tag+" 檐口留缝");
    for(let u=-w;u<=w;u+=.36)for(let v=-d;v<=d;v+=.36){
      const {x,z}=homes.world(a,u,v),y=surface(x,z);
      assert.ok(y<a.base&&y>a.base-.8,tag+" 地形在地脚与室内之间");
      assert.ok(CoastArt.onPaving(x,z),tag+" 室内不长草");
    }
    const foot=homes.world(a,0,apron);
    assert.ok(abs(surface(foot.x,foot.z)-(a.y-a.porchDepth))<.065,tag+" 台阶接地");
    assert.ok(C.walkable(foot.x,foot.z),tag+" 门前可走");
    for(const u of [-2.6,2.6]){
      const lip=homes.world(a,u,d+.89);
      assert.ok(!C.walkable(lip.x,lip.z),tag+" 渔网和柜台外保留角色半径");
    }
    for(let j=0;j<road.length;j+=3){
      const x=road[j],z=road[j+2];
      if(abs(x-a.x)>8||abs(z-a.z)>8)continue;
      const {u,v}=homes.local(a,x,z);
      assert.ok(abs(u)>roof.w||abs(v)>roof.d,tag+" 主路留在屋檐以外");
      assert.ok(abs(u)>1.25||abs(v)>apron,tag+" 台阶不占路");
    }
    for(const mesh of stone.children){
      const p=mesh.geometry.getAttribute("position");
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),z=p.getZ(j);
        if(abs(x-a.x)>7||abs(z-a.z)>7)continue;
        const {u,v}=homes.local(a,x,z);
        assert.ok(abs(u)>=w||abs(v)>=d,tag+" 地板不露铺路石");
        assert.ok(abs(u)>1.25||v<d||v>apron,tag+" 台阶不叠砖");
      }
    }
  }
});

test("南港两户型均能从门口走到床、收纳、书桌、双人餐位和工作区，家具不叠放",()=>{
  assert.equal(port.filter(a=>a.variant===0).length,6);
  for(const a of port){
    const {iw,id,hinge}=a.spec,tag=a.layout.name+" "+a.id;
    assert.ok(iw*id*4>=48&&a.sy===1&&a.k===1,tag);
    const name=suffix=>Object.keys(a.layout.fittings).some(k=>k.endsWith("_"+suffix));
    for(const item of ["Berth","Table","Stool","Dining","SeatA","SeatB",a.variant?"Stores":"Netbench",a.variant?"Cabinet":"Mantel"])
      assert.ok(name(item),tag+" 缺少 "+item);
    for(const [i,b] of a.blocks.entries()){
      assert.ok(abs(b.x)+b.w<iw&&abs(b.z)+b.d<id&&b.h<a.spec.height,tag+" 贴合内墙");
      for(const c of a.blocks.slice(i+1))
        assert.ok(abs(b.x-c.x)>b.w+c.w||abs(b.z-c.z)>b.d+c.d,tag+" 家具相交");
    }
    // Flood the actual motor's standing space with a 0.1 grid from the
    // doorstep. A large room is only useful if it is all reachable.
    const queue=[[0,Math.round(hinge*10)]],seen=new Set(),near=new Set();
    let n=0;
    for(let j=0;j<queue.length;j++){
      const [i,k]=queue[j],key=i*1000+k,x=i*.1,z=k*.1;
      if(seen.has(key)||z>hinge+.01)continue;
      seen.add(key);
      if(!homes.resume({...homes.world(a,x,z),homeId:a.id}))continue;
      if(z<id)n++;
      for(const b of a.blocks)
        if(hypot(max(0,abs(b.x-x)-b.w),max(0,abs(b.z-z)-b.d))<.62)near.add(b);
      queue.push([i-1,k],[i+1,k],[i,k-1],[i,k+1]);
    }
    assert.equal(near.size,a.blocks.length,tag+" 每件家具均可走近");
    assert.ok(n*.01>18,tag+" 通行面积");
  }
});
