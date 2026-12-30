'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const B=require('../coast/lusgate/bridle.js');
const V=require('../coast/lusgate/walk.js'),land=V.terrain;
const survey=require('../coast/lusgate/survey.js');
const distance=([x,,z],[u,,v])=>Math.hypot(x-u,z-v);
const gate=[[146,78.6,-3.8],[146,78.6,0],[150,78.6,0]];
function follow(path){
  const [x,y,z]=path[0],w=V.world(),floor=w.ground(x,z,y);
  assert.ok(floor,'无法出发 '+path[0]);
  Object.assign(w.p,{x,y:floor.y,z,kind:floor.kind,camY:floor.y});
  for(const [u,h,v] of path.slice(1)){
    const dx=u-w.p.x,dz=v-w.p.z;
    w.move(dx,dz,Math.hypot(dx,dz)/5.45);
    assert.ok(Math.hypot(u-w.p.x,v-w.p.z)<.001,'通行受阻 '+[u,h,v]);
    assert.ok(Math.abs(h-w.p.y)<.085,'路面标高偏离 '+[u,h,v,w.p.y]);
  }
  return w;
}
test('马院、上城与巡道之间能双向步行，能从北廊进入守望者驻地',()=>{
  const climb=B.main.concat(gate);
  const junction=B.main.findIndex(point=>distance(B.branch[0],point)<.001);
  assert.ok(junction>0&&junction<B.main.length-1);
  assert.deepEqual(B.main[junction],B.branch[0]);
  const north=B.branch.slice().reverse().concat(climb.slice(junction+1));
  for(const path of [climb,north]){
    assert.equal(follow(path).p.kind,'top');
    assert.equal(follow(path.slice().reverse()).p.kind,'lane');
  }
  assert.ok(B.top(146,-6,78.6));
  for(const [x,z,y] of [[146,-6,0],[146,-6,53],[144.5,-6,78.6],[147.5,-6,78.6]])
    assert.equal(B.top(x,z,y),null);
});
test('实测地形沿路保留两米净宽，歇脚处和观景台都能经石路到达',()=>{
  for(const path of [B.main,B.branch]){
    for(let j=1;j<path.length;j++){
      const p=path[j-1],q=path[j],d=distance(p,q);
      assert.ok(d>0&&Math.abs(q[1]-p[1])/d<.35);
      for(const side of [-1,0,1]){
        const x=side*(q[2]-p[2])/d,z=side*(p[0]-q[0])/d;
        assert.ok(land.clear(p[0]+x,p[2]+z,q[0]+x,q[2]+z),'净空不足 '+[j,side,p,q]);
      }
    }
    const [x,,z]=path[0],[u,,v]=path.at(-1);
    const route=land.route(x,z,u,v);
    assert.ok(route?.length);
    assert.deepEqual(route.at(-1),{x:u,z:v});
  }
  assert.equal(B.views.length,2);
  for(const view of B.views){
    const [x,y,z]=view;
    assert.ok(Math.abs(land.sample(x,z)?.y-y)<.02);
    const approach=B.main.find(p=>distance(p,view)<5&&land.clear(p[0],p[2],x,z));
    assert.ok(approach,'观景台入口 '+view);
    follow([approach,view,approach]);
  }
});
test('发布的地形勘测含有全部马道板、花钵、树干、座椅和栏杆碰撞',()=>{
  for(const kind of ['floors','trees','walls']){
    const baked=new Set(survey[kind].map(row=>JSON.stringify(row)));
    for(const row of B[kind])assert.ok(baked.has(JSON.stringify(row)),'碰撞数据过期 '+kind+' '+row);
  }
});
test('马道外侧的栏杆、花钵与巡道开口对应实景碰撞',()=>{
  for(const path of [B.main,B.branch]){
    const j=Math.floor(path.length*.37),p=path[j],q=path[j+1],d=distance(p,q);
    const x=(p[0]+q[0])/2,z=(p[2]+q[2])/2;
    for(const side of [-1,1]){
      const w=follow([[x,(p[1]+q[1])/2,z]]);
      w.move(side*(q[2]-p[2])*4/d,side*(p[0]-q[0])*4/d,1);
      assert.ok(Math.hypot(w.p.x-x,w.p.z-z)<2.4,'走穿护栏 '+[x,z]);
    }
  }
  for(const [kind,m] of B.rows)if(kind==='urn')assert.equal(land.sample(m[3],m[11]),null);
  const rail=[1,0,0,146.675,0,1,0,78.6,0,0,1,-3.42];
  assert.equal(B.retain('rail',rail,'patrol'),false);
  rail[11]=3.42;
  assert.equal(B.retain('rail',rail,'patrol'),true);
});
test('沿坡回填，马院、上城原街面与东拱下通路不抬高',()=>{
  for(const [x,z,y] of [[146,17,1.62126],[145.7,15.1,1.61053],[12.2,-115,30.16541],[6.5,-149,44.82082]]){
    assert.equal(B.adjust(x,z,0),0);
    assert.equal(B.adjust(x,z,100),100);
    assert.ok(Math.abs(land.sample(x,z)?.y-y)<.005);
  }
  for(let x=15;x<=141;x+=.5){
    assert.equal(B.adjust(x,0,3.7),3.7);
    assert.ok(land.sample(x,0));
  }
  for(const [x,y,z] of B.main.concat(B.branch)){
    if(x<17||y<5||y>71)continue;
    const h=B.adjust(x,z,0);
    assert.ok(h<y&&h>y-.32,'路基悬空或露出路面 '+[x,y,z,h]);
  }
});
test('弯道跨出山肩后由实景拱廊承托，路面下方没有悬空间隔',()=>{
  const arches=B.rows.filter(([kind])=>kind==='backarcade').map(([,m])=>m);
  // Invert each sloping arcade placement and sample the stone crown in
  // model coordinates. Test the load-bearing strip on both sides.
  function height(x,z){
    let support=B.adjust(x,z,0);
    for(const m of arches){
      const dx=x-m[3],dz=z-m[11],det=m[0]*m[10]-m[2]*m[8];
      const u=(m[10]*dx-m[2]*dz)/det,v=(m[0]*dz-m[8]*dx)/det;
      if(Math.abs(u)<13.9&&Math.abs(v)<2.02)
        support=Math.max(support,m[7]+m[4]*u+10.13*m[5]);
    }
    return support;
  }
  const deck=B.main.filter(([,y,z])=>y>71&&z> -34);
  assert.ok(deck.length>2);
  for(let i=1;i<deck.length;i++){
    const p=deck[i-1],q=deck[i],d=distance(p,q);
    for(let j=0;j<=10;j++)for(const side of [-1,0,1]){
      const x=p[0]+(q[0]-p[0])*j/10+side*(q[2]-p[2])/d;
      const z=p[2]+(q[2]-p[2])*j/10-side*(q[0]-p[0])/d;
      const gap=p[1]+(q[1]-p[1])*j/10-height(x,z);
      assert.ok(gap>0&&gap<1.52,'承托面与路面高差 '+[x,z,gap]);
    }
  }
});
test('马道路面、两道承重拱廊与沿线植被复用带 UV 的原件',()=>{
  const kinds=new Set();
  for(const [kind,m] of B.rows){
    kinds.add(kind);
    assert.equal(m.length,16);
    assert.ok(m.every(Number.isFinite));
    if(['clump','grove','pine','spire','cypress'].includes(kind))
      assert.ok(m[7]<=land.sample(m[3],m[11],false).y,'路旁树根悬空 '+[kind,m[3],m[11]]);
  }
  for(const name of ['paving','rail','backarcade','ivy','urn','lu-bench'])assert.ok(kinds.has(name));
  for(const kind of kinds){
    const file=path.join(__dirname,'../coast/lusgate/mesh',kind+'.glb.js');
    const data=fs.readFileSync(file,'utf8');
    const buf=Buffer.from(data.slice(data.indexOf('="')+2,data.lastIndexOf('"')),'base64');
    const model=JSON.parse(buf.toString('utf8',20,20+buf.readUInt32LE(12)));
    assert.ok(model.images.length,kind);
    for(const m of model.meshes)for(const p of m.primitives)assert.ok('TEXCOORD_0' in p.attributes,kind);
  }
});
