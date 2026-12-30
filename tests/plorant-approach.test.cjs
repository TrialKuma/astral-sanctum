"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {ctx,Coast,CoastArt,GrandeWorld}=require("./helpers/campaign.cjs")({hero:"knibbs"});
const read=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const r=ctx.GrandeRegion=GrandeWorld.get("plorant"),lib={};
vm.compileFunction(read("vendor/three.file.min.js"),["window"])(lib);
vm.runInContext(read("coast/plorant-view.js"),ctx);
const b=Coast.bridges.find(v=>v.to===r.id);

test("博洛伦东入口最后八米随街坡收口，路肩与步行中线不留台阶",()=>{
  const worker=ctx.buildCoastChart({...structuredClone(GrandeWorld.scenery(Coast)),layout:Coast.layout});
  const other=worker.bridges.find(v=>v.to===r.id),street=Coast.byId.get(r.id),w=b.width*.5-.09;
  for(let j=-12;j<=12;j++){
    const side=w*j/12;
    let previous;
    for(let k=80;k>=-2;k--){
      const t=Math.min(1,1-k*.1/b.length),p=Coast.crossing(b,t),along=-Math.min(0,k*.1);
      const x=p.x-p.dz*side+p.dx*along,z=p.z+p.dx*side+p.dz*along;
      const y=Coast.floor(x,z);
      if(k>=0){
        assert.ok(Math.abs(y-worker.bankHeight(other,t,x,z,Math.abs(side)))<.001);
        if(!j)assert.ok(Math.abs(y-p.y)<.001);
      }else{
        assert.equal(Coast.deck(x,z),undefined);
        assert.equal(Coast.land(x,z).id,r.id);
      }
      if(k===0)assert.ok(Math.abs(y-Coast.height(street,x,z))<(j?.026:.01));
      if(previous!=null)assert.ok(Math.abs(y-previous)<.029);
      previous=y;
    }
  }
});

test("紫雾商道与博洛伦路口共用车辙，铺色不会突然占满可走宽度",()=>{
  const sample=CoastArt.collegeTrack(b),p=Coast.crossing(b,1);
  const at=(x,z)=>sample(x,z,Coast.floor(x,z));
  const middle=at(p.x,p.z);
  assert.equal(middle.cover,1);
  assert.ok(middle.u<.001);
  for(const side of [-1,1]){
    const edge=at(p.x-p.dz*side*3,p.z+p.dx*side*3);
    assert.ok(edge.u>1.5&&edge.cover>.99);
    assert.ok(edge.tint[0]<middle.tint[0]);
  }
  const [x,z]=r.trails.at(-1).at(-2);
  const u=x+r.x-p.x,v=z+r.z-p.z,length=Math.hypot(u,v);
  let cover=1;
  for(let i=0;i<length;i+=.2){
    const hit=at(p.x+i*u/length,p.z+i*v/length);
    if(hit)assert.ok(hit.u<.32);
    assert.ok(Math.abs((hit?.cover||0)-cover)<.06);
    cover=hit?.cover||0;
  }
  assert.equal(cover,0);
});

test("紫雾坡的轻雾采样跟随实测驿道高度，路面与雾底不会相差整层",()=>{
  const {field,uv}=ctx.plorantAirFloor(lib.RiftFileThree,r,Coast);
  const {width:w,height:h,data}=field.image;
  assert.ok(data.length<=24576);
  for(let i=57;i<=100;i++){
    const {x,z}=Coast.crossing(b,i/100);
    const a=((x-r.x)*uv.x+uv.z)*w-.5,bz=((z-r.z)*uv.y+uv.w)*h-.5;
    const u=Math.floor(a),v=Math.floor(bz),tx=a-u,tz=bz-v,j=u+w*v;
    const row=k=>data[k]*(1-tx)+data[k+1]*tx;
    const height=(row(j)*(1-tz)+row(j+w)*tz)/5-8;
    assert.ok(Math.abs(height-Coast.floor(x,z))<.33,"fog height at "+i);
  }
});
