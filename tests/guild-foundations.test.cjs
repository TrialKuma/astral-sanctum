"use strict";

const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const {ctx,Coast}=require("./helpers/campaign.cjs")({hero:"knibbs",run:"guild-paving"});
const {GrandeCity:city,Grande:{guildX:origin}}=ctx;
const {homes}=Coast,plots=city.homeLots().filter(lot=>homes.lot(lot.row));
const near=(a,b,tolerance=.001)=>assert.ok(Math.abs(a-b)<tolerance,Math.abs(a-b)+" m");

// Same diagonal and 1 m grid as the street mesh, including its 16 mm reveal.
function paved(x,z){
  const i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j,y=city.height;
  return (1-Math.max(u,v))*y(i,j)+Math.min(u,v)*y(i+1,j+1)
    +(u>v?(u-v)*y(i+1,j):(v-u)*y(i,j+1))-.016;
}

test("工会城内和郊外的四面外墙均高于铺装，基础落到最低侧以下",()=>{
  assert.equal(plots.length,216);
  for(const lot of plots){
    const {x,z,y,d,yaw,foundation:f}=lot;
    const a=homes.lot(lot.row),c=Math.cos(yaw),s=Math.sin(yaw);
    assert.equal(a.foundation,f);
    near(a.y,y+.045);
    const edge=(u,v)=>{
      const ground=paved(x+u*c+v*s,z-u*s+v*c);
      assert.ok(ground+.075<y&&f.bottom<ground,"墙脚 "+a.id+" "+u+","+v);
    };
    for(const side of [-1,1])for(let j=0;j<=80;j++){
      edge((j/80-.5)*f.w,side*d*.5);
      edge(side*f.w*.5,(j/80-.5)*d);
    }
  }
});

test("工会门口实装台阶与门扇同向，每一级的踏面与角色脚底吻合",()=>{
  const src=fs.readFileSync(path.join(__dirname,"../vendor/three.file.min.js"),"utf8"),host={};
  vm.compileFunction(src,["window"])(host);
  const T=host.RiftFileThree,root=new T.Group(),matrix=new T.Matrix4();
  const piece=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
  const kit=vm.runInContext("GuildKit",ctx),batch=kit.batches(T,root,()=>piece);
  for(const l of plots){
    batch.add(l.id,l.x,l.z,l.w,l.h,l.d,l.yaw,l.y,0xffffff,0,l.variant,homes.lot(l.row));
  }
  batch.update(0,0,1200,1200,false);
  const slabs=root.children.find(m=>m.name.endsWith(" · slab"));
  const bases=root.children.find(m=>m.name.endsWith(" · course"));
  const walk=homes.bind({},{}),point=new T.Vector3();
  let step=0,base=0;
  for(const l of plots){
    const a=homes.lot(l.row),f=l.foundation;
    for(let j=0;j<(l.id==="hall"?2:1);j++){
      bases.getMatrixAt(base++,matrix);
      assert.ok(matrix.elements[13]<=f.bottom+.001);
      slabs.getMatrixAt(step++,matrix);
      near(matrix.elements[13]+matrix.elements[5],l.y+.009);
    }
    near(f.run,(a.spec.apron-a.spec.d)*a.k);
    let last=a.y;
    for(let j=0;j<f.count;j++){
      step++; // The facing under each projecting tread is a separate slab.
      slabs.getMatrixAt(step++,matrix);
      point.set(0,1,0).applyMatrix4(matrix);
      const x=point.x+origin,{u,v}=homes.local(a,x,point.z);
      near(u,a.door);
      assert.ok(v>a.spec.d&&v<a.spec.apron);
      assert.ok(last-point.y>0&&last-point.y<.19);
      near(walk.surface(x,point.z),point.y,.025);
      last=point.y;
    }
    for(const q of [-.7,0,.7]){
      const {x,z}=homes.world(a,a.door+q*a.spec.jamb,a.spec.apron-.0001);
      near(walk.surface(x,z),Coast.floor(x,z));
    }
  }
  assert.equal(step,slabs.count);
  assert.equal(base,bases.count);
});

test("陡坡门阶不能侧穿石壁，最下一级允许从街面上踏",()=>{
  const a=homes.lot(plots.find(l=>l.foundation.count===10).row),p={},walk=homes.bind(p,{});
  const free=()=>true,side=()=>homes.local(a,p.x,p.z).u-a.door;
  function cross(v,dx){
    Object.assign(p,homes.world(a,a.door+a.spec.jamb+.44,v));
    for(let i=0;i<Math.ceil(1/dx);i++)walk.move(-dx*a.c,dx*a.s,free,free);
    return side();
  }
  for(const dx of [.025,.12,.8]){
    assert.ok(cross(a.spec.d+.62,dx)>a.spec.jamb);
    assert.ok(cross(a.spec.apron-.17,dx)<a.spec.jamb);
  }
});
