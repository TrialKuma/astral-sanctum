"use strict";

const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const {Coast:{homes},ctx}=require("./helpers/campaign.cjs")({hero:"knibbs",run:"guild-rooms"});
const file=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const rows=ctx.GrandeCity.homeLots().filter(l=>homes.lot(l.row)?.fitRoom);
const close=(a,b,msg)=>assert.ok(Math.abs(a-b)<.004,msg+" ("+a+", "+b+")");

test("工会沿街 215 户按墙厚留净空，门扇、家具、活动范围共用各自地块的实测尺寸",()=>{
  const kit=vm.runInContext("GuildKit",ctx);
  assert.equal(rows.length,215);
  for(const l of rows){
    const a=homes.lot(l.row),s=a.spec,tag=l.id+" "+a.id;
    const gate=kit.layout(l.id,l.w,l.h,l.d,l.variant,a.entry,a).find(p=>p.id===a.face.id);
    const b=homes.world(a,a.door,s.d);
    const u=gate.x+Math.cos(gate.yaw)*(s.single?.08*gate.w:0),v=Math.cos(gate.yaw)*l.d/2;
    close(b.x,a.x+Math.cos(l.yaw)*u+Math.sin(l.yaw)*v,tag+" 门中心横轴");
    close(b.z,a.z-Math.sin(l.yaw)*u+Math.cos(l.yaw)*v,tag+" 门中心纵轴");
    close(2*s.w,l.id==="mill"?8.26:l.w,tag);
    close(2*s.d,l.d,tag);
    close(s.w-s.iw,gate.d+.045,tag);
    close(s.d-s.id,gate.d+.045,tag);
    close(a.y,l.foundation.level,tag);
    for(const block of a.blocks){
      const w=block.w*Math.abs(block.c)+block.d*Math.abs(block.s);
      const d=block.d*Math.abs(block.c)+block.w*Math.abs(block.s);
      assert.ok(Math.abs(block.x)+w<s.iw&&Math.abs(block.z)+d<s.id&&block.h<s.height,tag+" 家具不穿墙");
      assert.ok(!homes.resume({...homes.world(a,block.x,block.z),homeId:a.id}),tag+" 家具不可站立");
      for(const sign of s.single?[-1]:[-1,1]){
        const x=Math.max(0,Math.abs(block.x-a.door-sign*s.jamb)-w);
        const z=Math.max(0,Math.abs(block.z-s.hinge)-d);
        assert.ok(Math.hypot(x,z)>s.jamb*(s.single?2:1)+.10,tag+" 门扇扫过范围");
      }
    }
    for(let t=0;t<=1.75;t+=.1)
      assert.ok(homes.resume({...homes.world(a,a.door,s.hinge-t),homeId:a.id}),tag+" 入口过道");
  }
});

test("实装工会内饰复用同一房间时，逐户校验地板拼合、南墙门洞、家具实物及碰撞",async()=>{
  // Use the real glTF buffers. No image decoders are needed for geometry.
  const packet=vm.runInNewContext(file("coast/assets/guild-rooms.glb.js"),{window:{}});
  const data=Buffer.from(packet,"base64"),end=20+data.readUInt32LE(12);
  const doc=JSON.parse(data.toString("utf8",20,end));
  doc.materials=doc.materials.map(({name})=>({name}));
  data.fill(32,20,end);data.write(JSON.stringify(doc),20);
  const window={};
  vm.compileFunction(file("vendor/three.file.min.js"),["window"])(window);
  vm.runInNewContext(file("vendor/gltf.file.js"),{window,ArrayBuffer,TextDecoder,URL,console,AbortController,performance});
  const T=window.RiftFileThree,scene=new T.Scene(),eye=new T.PerspectiveCamera(),registry={...homes};
  const create=vm.runInNewContext(file("coast/homes-view.js")+"\ncreateCoastHomesView",{
    ...window,Uint8Array,console,performance,grandeAsset:()=>Uint8Array.from(data)
  });
  const view=create(T,scene,registry,{protect(){}},"full",()=>{});
  const player={},state={player};
  state.dwelling=homes.bind(player,state);
  const seen=new Set();
  for(const l of rows){
    const a=homes.lot(l.row),{iw,id,jamb}=a.spec,tag=l.id+" "+a.id;
    Object.assign(player,homes.world(a,0,0));
    await view.prepare(player);
    assert.ok(registry.ready(a));
    eye.position.set(player.x,a.y+2.08,player.z);
    eye.lookAt(player.x+a.s,eye.position.y,player.z+a.c);eye.updateMatrixWorld();
    view.update(state,eye,false,()=>true,-a.s,-a.c);
    scene.updateMatrixWorld(true);
    const floor=scene.getObjectByName("Floor_Walnut_Joinery"),box=new T.Box3();
    floor.traverseVisible(tile=>{
      const bounds=tile.geometry.boundingBox.clone().applyMatrix4(tile===floor?floor.matrix:floor.matrix.clone().multiply(tile.matrix));
      box.union(bounds);
    });
    close(box.min.x,-iw,tag);close(box.max.x,iw,tag);close(box.min.z,-id,tag);close(box.max.z,id,tag);
    const wall=scene.getObjectByName("Shell_South_Joinery_Pass"+a.south);
    assert.ok(wall.visible,tag);
    const pos=wall.geometry.getAttribute("position");
    let left=-Infinity,right=Infinity,top=Infinity;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i);
      if(y<1){
        if(x<a.door)left=Math.max(left,x);
        else right=Math.min(right,x);
      }
      if(Math.abs(x-a.door)<jamb-.002)top=Math.min(top,y);
    }
    close(left,a.door-jamb,tag);close(right,a.door+jamb,tag);close(top,a.face.head,tag);
    // These intervals are shared boundaries between desktop and mobile
    // batches. A change to the GLB must never shear a triangle in two.
    const [name,cuts,ids]=[
      ["Room0_Bakery_Joinery",[0,4287,11625,13998],[1,3,4]],
      ["Room1_Loom_Joinery",[0,4894,6213,11146,11889],[1,2,4,5]],
      ["Room2_Household_Joinery",[0,8774,10469,18625,21062,23499],[1,2,3,4,5]]
    ][a.variant];
    const g=scene.getObjectByName(name).geometry;
    if(!seen.has(name)){
      seen.add(name);
      for(let i=0;i<g.index.count;i+=3){
        const tri=g.index.array.subarray(i,i+3);
        for(const cut of cuts)if(Math.min(...tri)<cut&&Math.max(...tri)>=cut)assert.fail(name+" split "+cut);
      }
    }
    const p=g.getAttribute("position");
    for(const [j,n] of ids.entries()){
      const b=a.blocks[n];box.makeEmpty();
      const point=new T.Vector3();
      for(let i=cuts[j];i<cuts[j+1];i++)box.expandByPoint(point.fromBufferAttribute(p,i));
      assert.ok(box.min.x>b.x-b.w-.02&&box.max.x<b.x+b.w+.02&&
        box.min.z>b.z-b.d-.02&&box.max.z<b.z+b.d+.02&&box.max.y<=b.h+.02,tag+" "+n);
      if(a.variant===2&&n===1){
        assert.ok(box.max.z-box.min.z>3.1&&box.max.x-box.min.x>1.75,tag+" 双人床");
      }
    }
  }
  assert.equal(seen.size,3);
});
