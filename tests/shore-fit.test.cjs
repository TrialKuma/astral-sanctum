"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {ctx:g,Coast:c,GrandeWorld:world,Grande}=require("./helpers/campaign.cjs")({hero:"knibbs",survey:true});
g.GrandeRegion=world.get("plorant");
for(const id of ["uplands","guild-land","plorant-view"]){
  const src=fs.readFileSync(path.join(__dirname,"../coast/"+id+".js"),"utf8");
  vm.runInContext(src,g);
}
const guild=c.byId.get("guild"),college=world.get("plorant");
// Use the same centimetre grid, flags and triangle diagonals as a shipped
// survey. The two flanks of a bay occupy one box with open water between.
function coast(r,side){
  const x=r.x-165,z=r.z+(side<0?-450:130),w=331,h=145;
  const grid=new Uint16Array(w*h);
  for(let i=0;i<grid.length;i++){
    const X=x+i%w,Z=z+Math.floor(i/w),u=X-r.x,v=Z-r.z;
    const q=Math.hypot(u/r.rx,v/r.rz),d=(q-.993)*r.rz;
    if(Math.abs(u)<26||d< -4||d>68)continue;
    const y=c.height(c.byId.get(r.id),r.x+u*.993/q,r.z+v*.993/q);
    const top=Math.max(.9,y-.21*Math.max(0,d-1.5));
    const drop=Math.min(1,Math.max(0,(d-55)/10));
    grid[i]=((d<0?2:d<55?1:3)<<14)+1536+Math.round(100*(top-(top+2.2)*drop));
  }
  return {name:r.id,from:r.id,to:r.id,x,z,w,h,size:1,coast:true,grid,boxes:[[x,z,x+w-1,z+h-1]]};
}
const up=c.uplands=g.makeUplands(c,[coast(guild,-1),coast(college,1)],true);
test("同一勘测框内仅真实接壤的岸段盖住旧地形，空海湾不染成草地",()=>{
  for(const r of [guild,college]){
    const z=r===guild?-r.rz:r.rz;
    const arc=x=>g.coastalRim(up,r.id,r.x,r.z,x,z,r.rx,r.rz);
    assert.equal(arc(0),0);
    assert.ok(arc(-86)>.99&&arc(82)>.99);
    assert.equal(g.coastalRim(up,r.id,r.x,r.z,0,-z,r.rx,r.rz),0);
    assert.equal(g.coastalRim(undefined,r.id,r.x,r.z,80,z,r.rx,r.rz),0);
  }
});
test("旧工会树石在缓岸沿用原位置、对应高度和唯一碰撞，海面上不留树根",()=>{
  const f=g.makeGuildFrontier(Grande.plan),before=new Set(),coastal=[];
  f.eachPlant((x,z,r,k)=>before.add(JSON.stringify([x,z,r,k])));
  f.fitUplands(c);
  f.eachPlant((x,z,r,k,y)=>{
    assert.ok(before.has(JSON.stringify([x,z,r,k])));
    if(y==null)return;
    const X=x+guild.x,base=up.at(X,z);
    assert.equal(base.b.to,"guild");assert.equal(y,base.y);
    assert.equal(c.obstacles.filter(m=>m[0]===X&&m[1]===z).length,1);
    coastal.push([X,z,y]);
  },true);
  assert.ok(coastal.length>5);
  const size=c.obstacles.length;
  assert.equal(f.fitUplands(c).size,0);
  assert.equal(c.obstacles.length,size);
});
test("博洛伦外缘矿晶只落在海岸的不可走底层，原内城矿晶和门前地块保持原位",()=>{
  const fitted=g.plorantShoreLots(college,up),original=new Set(college.lots);
  const moved=fitted.filter(q=>!original.has(q));
  assert.ok(moved.length>0);
  for(const q of moved){
    const x=q.x+college.x,z=q.z+college.z,bottom=up.probe(x,z,true);
    assert.ok(!bottom?.b&&q.y< -2.4&&(!bottom||bottom.y>q.y));
    const radius=Math.hypot(q.w,q.d)*.5;
    for(let j=0;j<16;j++){
      const a=j*Math.PI/8;
      assert.ok(!up.at(x+radius*Math.cos(a),z+radius*Math.sin(a)));
    }
  }
  const retained=new Set(fitted);
  for(const lot of college.lots)if(college.contains(lot.x,lot.z))assert.ok(retained.has(lot));
});

test("半格潮缘沿相同三角线让出旧坡，内侧游人脚下保留台沿",()=>{
  for(const id of ["guild","plorant"]){
    const lip={coastBoxes:[{}],probe(x,z,buried){
      if(x===.5&&z===.5)return {b:{coast:true,to:id},y:9.48};
      if(buried)return {y:-2.4};
    }};
    const bed=d=>g.nativeCoastBed(lip,id,0,0,d,10);
    assert.ok(bed(.24)>=9.91);
    assert.ok(bed(.94)<9.48);
    assert.ok(g.nativeCoastBed(lip,id,.5,.5,.3,10)<=9.4);
  }
});

test("高岸回望按镜头补齐低谷，转身不保留背后地块，南端全图无海雾遮陆",()=>{
  const lib={};
  vm.compileFunction(fs.readFileSync(path.join(__dirname,"../vendor/three.file.min.js"),"utf8"),["window"])(lib);
  const T={...lib.RiftFileThree,TextureLoader:class{load(){return new T.Texture();}}};
  g.document.createElement=()=>{
    const canvas={};
    canvas.getContext=()=>new Proxy({canvas,createRadialGradient:()=>({addColorStop(){}})},
      {get:(o,k)=>k in o?o[k]:()=>{}});
    return canvas;
  };
  const scene=new T.Group(),api={eachPlant:()=>{},random:g.coastRandom};
  const tick=g.makeGuildLand(T,scene,Grande.plan,api),root=scene.children[0];
  const covers=box=>box.min.x<=-35&&box.max.x>=-35&&box.min.z<=-269&&box.max.z>=-269;
  const distant=()=>root.children[0].children.some(o=>{
    if(!o.visible)return false;
    o.geometry.computeBoundingBox();return covers(o.geometry.boundingBox);
  });
  tick(-55,-379,37,52,false,0,covers);
  assert.ok(distant()&&api.treeView.extra>0);
  tick(-55,-379,37,52,false,0,()=>false);
  assert.ok(!distant());

  // Project a southern tip beyond the original islands' bounding box.
  up.coastBoxes.push({id:"lusgate",x:-820,z:900,X:-460,Z:978});
  try{tick(0,0,40,40,true,0);}finally{up.coastBoxes.pop();}
  const chart=root.children.find(o=>o.userData.guildOverview);
  assert.ok(chart?.visible);
  const {position:p,color:rgba}=chart.children[0].geometry.attributes;
  let samples=0;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+guild.x,z=-p.getY(i);
    if(Math.abs(x+520)<100&&Math.abs(z-970)<63){
      assert.equal(rgba.array[i*4+3],0);samples++;
    }
  }
  assert.ok(samples>0);
});
