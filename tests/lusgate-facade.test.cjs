"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const {createHash}=require("node:crypto"),sharp=require("sharp");
const root=path.join(__dirname,"../coast/lusgate");
const hash=data=>createHash("sha256").update(data).digest("hex");
const family=["terrace","ridge","backlane"];
// The near and distant meshes sample these same ten 4096px atlas charts.
// A triangle can have a perfectly non-zero UV area yet straddle two charts.
const charts=[[16,16,4026,1990],[16,2036,2061,1019],[16,3118,1162,940],
  [2352,2036,1280,1035],[1220,3118,1530,935],[2780,3120,635,453],
  [3440,3120,591,478],[3500,3670,346,346],[2780,3650,615,308],[3664,2036,404,1020]];
function packets(...files){
  const window={};
  for(const file of files)vm.runInNewContext(fs.readFileSync(path.join(root,file+".js"),"utf8"),{window});
  return window;
}
function scan(bytes){
  assert.equal(bytes.readUInt32LE(8),bytes.length);
  const end=20+bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.toString("utf8",20,end)),primitive=doc.meshes[0].primitives[0];
  function view(i){
    const v=doc.bufferViews[i],offset=end+8+(v.byteOffset||0);
    return bytes.subarray(offset,offset+v.byteLength);
  }
  function field(i){
    const a=doc.accessors[i],b=view(a.bufferView);
    const Type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
    return new Type(b.buffer,b.byteOffset+(a.byteOffset||0),a.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]));
  }
  return {doc,view,attr:key=>field(primitive.attributes[key]),index:field(primitive.indices)};
}

test("卢城台阶房三档共享实测贴图，近远网格、UV 及切线对应同一版索引",async()=>{
  const {LusgateAssets:assets,LusgateList:list,LusgateLevels:lod}=packets(
    "mesh/list","mesh/levels",...family.map(k=>"mesh/"+k+".glb"));
  let color,bounds;
  for(const k of family){
    const bytes=Buffer.from(assets[k],"base64"),entry=list[k];
    assert.equal(bytes.length,entry.bytes);
    assert.equal(hash(bytes).slice(0,10),entry.sha);
    const {doc,view,attr,index}=scan(bytes);
    const p=attr("POSITION"),uv=attr("TEXCOORD_0"),n=attr("NORMAL"),t=attr("TANGENT");
    assert.equal(index.length,entry.faces*3);
    if(k==="terrace"){
      assert.ok(entry.faces>=46950,"近景应保留原件的全部细节");
      bounds=[doc.accessors[0].min,doc.accessors[0].max];
    }else{
      assert.deepEqual([doc.accessors[0].min,doc.accessors[0].max],bounds,"楼梯外沿和主屋边界应保持一致");
      assert.equal(doc.asset.extras.lodOf,list.terrace.sha);
    }
    assert.deepEqual(entry.textures,list.terrace.textures);
    for(const [j,key]of ["baseColorTexture","metallicRoughnessTexture","normalTexture"].entries()){
      const image=view(doc.images[j].bufferView);
      assert.equal(hash(image),entry.textures["0|"+key]);
      if(!color&&!j)color=image;
    }
    const count=p.length/3;
    const chart=new Int8Array(count),weld=new Uint32Array(count),points=new Map();
    assert.equal(uv.length,2*count);assert.equal(n.length,p.length);assert.equal(t.length,4*count);
    for(let i=0;i<count;i++){
      const a=i*3,b=i*4;
      const x=4096*uv[2*i],y=4096*uv[2*i+1];
      chart[i]=charts.findIndex(([u,v,w,h])=>x>=u-2&&x<=u+w+2&&y>=v-2&&y<=v+h+2);
      assert.ok(chart[i]>=0);
      // The original vertical return beside the upper door shares a
      // position with the upper landing, but the two surfaces face apart.
      if(p[a]>6.43&&p[a]<6.772&&p[a+2]<-1.425&&p[a+2]>-1.79&&p[a+1]>3.459&&p[a+1]<4.01){
        assert.ok(n[a]>.95,"门右白墙与压顶交界不应出现反光三角 "+k);
      }
      if(k==="terrace"){
        const x=p[a],y=p[a+1],z=p[a+2];
        const level=Math.max(1.225,Math.min(3.385,3.132-.542*z));
        if(x>6.86&&x<7.35&&z>-.8&&z<1.92&&y>.55&&y<level-.34){
          assert.equal(chart[i],3,"梯侧砌体应连续使用侧墙贴图");
          assert.ok(n[a]>.95,"梯侧斜缝处法线突变");
        }
      }
      const pos=[p[a],p[a+1],p[a+2]].join();
      if(!points.has(pos))points.set(pos,points.size);
      weld[i]=points.get(pos);
      assert.ok(Math.abs(Math.hypot(n[a],n[a+1],n[a+2])-1)<1e-5);
      assert.ok(Math.abs(Math.hypot(t[b],t[b+1],t[b+2])-1)<1e-5&&Math.abs(t[b+3])===1);
      assert.ok(Math.abs(n[a]*t[b]+n[a+1]*t[b+1]+n[a+2]*t[b+2])<1e-5);
    }
    const streams=[index];
    if(k!=="backlane"){
      const [points,indices,step,code]=lod[k][0];
      assert.equal(points,count);assert.equal(indices,index.length);assert.equal(step,2);
      const b=Buffer.from(code,"base64");
      streams.push(new Uint16Array(b.buffer,b.byteOffset,b.length/2));
    }
    for(const ix of streams){
      assert.ok(ix.length>0&&ix.length%3===0);
      const edges=new Set();
      let slope=0,landing=0;
      for(let i=0;i<ix.length;i+=3){
        const a=ix[i],b=ix[i+1],c=ix[i+2];
        assert.ok(a<count&&b<count&&c<count);
        assert.ok(chart[a]===chart[b]&&chart[b]===chart[c],"三角面跨越不同贴图区 "+k);
        const x=(p[3*a]+p[3*b]+p[3*c])/3,y=(p[3*a+1]+p[3*b+1]+p[3*c+1])/3,z=(p[3*a+2]+p[3*b+2]+p[3*c+2])/3;
        if(chart[a]===9){
          if(z<-.46)landing++;
          else if(z<3.52)slope++;
        }
        if(k==="terrace"&&ix===index&&x>6.49&&z>-2.24&&z<3.6){
          const level=Math.max(1.225,Math.min(3.385,3.132-.542*z));
          if(y>level-.28&&y<Math.min(level+.107,3.454))assert.equal(chart[a],9,"门台或压顶石误采墙面");
        }
        for(let j=0;j<3;j++)edges.add(weld[ix[i+j]]*count+weld[ix[i+(j+1)%3]]);
        const area=(uv[2*b]-uv[2*a])*(uv[2*c+1]-uv[2*a+1])-(uv[2*c]-uv[2*a])*(uv[2*b+1]-uv[2*a+1]);
        assert.ok(Math.abs(area)>1e-13,"UV 三角形坍缩 "+k);
      }
      assert.ok(landing>0&&slope>0,"两档都应保留门台和斜坡石材 "+k);
      assert.equal(edges.size,ix.length,"重复有向边 "+k);
      for(const e of edges)assert.ok(edges.has((e%count)*count+Math.floor(e/count)),"未闭合边 "+k);
    }
  }
  const {data,info}=await sharp(color).removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(info.width,4096);
  // Both index sets of the unrolled Pixal steps read this strip. A bake
  // limited to the house shell would incorrectly leave it untextured.
  for(let i=0;i<12;i++){
    const colors=new Set();
    for(let y=2104+73*i;y<2164+73*i;y+=3)for(let x=3980;x<4050;x+=3){
      const j=(info.width*y+x)*info.channels;
      colors.add(data.readUIntBE(j,3));
    }
    assert.ok(colors.size>60,"踏步石材没有烘入共享贴图 "+i);
  }
  // These are the two different wall charts of the registered terrace atlas.
  function sample(side,u,y){
    const scale=side?130:250;
    const x=Math.round((side?2352:16)+(u+(side?4.92:8.05))*scale);
    const row=Math.round((side?2036:16)+(7.72-y)*scale);
    const i=(row*info.width+x)*info.channels;
    return data.subarray(i,i+3);
  }
  const plaster=([r,g,b])=>r>192&&g>182&&b>166&&r>=g&&g>=b;
  for(const x of [-.65,-.35,.22,.7,1.13,1.9,2.49]){
    for(const y of [2.76,2.92,3.05,3.17,3.3,3.57])assert.ok(plaster(sample(false,x,y)),"不在白墙上烘入整片花藤和瓦棚");
  }
  for(const z of [1.82,2.04,2.55,3.1,3.49,3.77]){
    assert.ok(plaster(sample(true,z,3.05)));
    const [r,,b]=sample(true,z,3.75);
    assert.ok(b>r+60,"侧面瓦口需沿水平檐线");
  }
});

test("卢城台阶房保留木阳台，其余门上配瓦棚与两丛花藤，完整楼梯对齐楼上门槛",()=>{
  const {LusgateTown:town}=packets("town");
  const {M}=require("../coast/lusgate/layout.js");
  const trim=require("../coast/lusgate/trim.js").build(town,M);
  const {rows}=require("../coast/lusgate/returns.js").build(town,M,trim.rows);
  const pieces=name=>rows.filter(([k])=>k==="lu-return-"+name);
  const porches=pieces("porch"),vines=pieces("vine"),stairs=pieces("flight");
  const rails=pieces("rail");
  assert.ok(porches.length>0&&stairs.length>0);
  assert.equal(porches.length*2,vines.length);
  assert.equal(stairs.length,rails.length);
  for(const [key,x,y,z,a,sx,sy,sz]of town){
    if(!family.includes(key))continue;
    const c=Math.cos(a),s=Math.sin(a);
    const near=(m,u,v,tol=.001)=>Math.hypot(m[3]-x-c*u*sx-s*v*sz,m[11]-z+s*u*sx-c*v*sz)<tol;
    const gallery=trim.rows.some(([k,m])=>k==="lu-loggia"&&near(m,.84,3.767,.72));
    assert.equal(porches.filter(([,m])=>near(m,.659,3.477)).length,gallery?0:1);
    const flights=stairs.filter(([,m])=>near(m,6.683,1.61));
    const posts=rails.filter(([,m])=>near(m,6.973,1.93));
    assert.equal(flights.length,1);
    assert.equal(posts.length,1);
    const foot=posts[0][1];
    for(const end of [-1.48,1.48]){
      const bottom=(foot[7]-y+end*foot[4])/sy;
      const ramp=1.272+2.176*(.5+(1.61-1.93+end*.97)/4.086);
      assert.ok(bottom<ramp&&ramp-bottom<.2,"栏杆底梁需落在踏步内");
    }
    assert.ok(Math.abs((flights[0][1][7]+flights[0][1][5]-y)/sy-3.45)<.005);
  }
});
