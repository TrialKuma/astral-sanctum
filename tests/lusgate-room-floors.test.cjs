"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const V=require("../coast/lusgate/walk.js"),homes=require("../coast/lusgate/homes.js");
const source=file=>fs.readFileSync(path.join(__dirname,"..",file),"utf8");
const lib={};
vm.compileFunction(source("vendor/three.file.min.js"),["window"])(lib);
const T=lib.RiftFileThree;
const rooms=vm.compileFunction(source("coast/lusgate/interiors.js")+"\nreturn createLusgateRooms",
  ["SunWalk","LusgateHomes"])(V,homes);

// Only unpack the real floor and ceiling. The headless test needs neither
// the image decoder nor a second hand-drawn outline of each house.
function shell(type,include=/decking|flagstones|ceiling boards/){
  const src=source("coast/lusgate/mesh/lu-inner-"+type+".glb.js");
  const data=Buffer.from(src.match(/="(Z2xU[^"]+)"/)[1],"base64");
  const end=20+data.readUInt32LE(12),doc=JSON.parse(data.toString("utf8",20,end));
  const scene=new T.Group();
  function attribute(index){
    const a=doc.accessors[index],b=doc.bufferViews[a.bufferView];
    const start=data.byteOffset+end+8+(a.byteOffset||0)+(b.byteOffset||0);
    const ArrayType=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
    const size=a.type==="VEC3"?3:1;
    assert.ok(!b.byteStride||b.byteStride===size*ArrayType.BYTES_PER_ELEMENT);
    return new T.BufferAttribute(new ArrayType(data.buffer,start,a.count*size),size);
  }
  for(const m of doc.meshes)for(const p of m.primitives){
    const {name}=doc.materials[p.material];
    if(!include.test(name))continue;
    const geometry=new T.BufferGeometry().setAttribute("position",attribute(p.attributes.POSITION));
    geometry.setIndex(attribute(p.indices));
    scene.add(new T.Mesh(geometry,new T.MeshStandardMaterial({name})));
  }
  return {scene};
}

test("两种民宅的踢脚和压顶木线沿后墙与侧墙连续，不沉进护墙板",()=>{
  // Slice the actual triangle surfaces just above the panel boundaries.
  // A straight rear-facing sweep catches fragments buried behind plaster.
  for(const type of ["town","terrace"]){
    const {scene}=shell(type,/oak beams and cornice|wall panelling|lime plaster/);
    for(const offset of [.144,.775]){
      const y=homes.plans[type].h+offset,segments=[];
      for(const mesh of scene.children){
        const oak=mesh.material.name.endsWith("oak beams and cornice");
        const pos=mesh.geometry.getAttribute("position"),indices=mesh.geometry.index.array;
        for(let i=0;i<indices.length;i+=3){
          const points=[];
          for(let j=0;j<3;j++){
            const a=indices[i+j],b=indices[i+(j+1)%3],ya=pos.getY(a),yb=pos.getY(b);
            if((ya<y)===(yb<y))continue;
            const f=(y-ya)/(yb-ya);
            points.push([pos.getX(a)*(1-f)+pos.getX(b)*f,pos.getZ(a)*(1-f)+pos.getZ(b)*f]);
          }
          if(points.length===2){
            const [[x,z],[u,v]]=points;
            segments.push({x,z,dx:u-x,dz:v-z,oak});
          }
        }
      }
      for(let i=0;i<720;i++){
        const a=(i+.5)*Math.PI/720,x=Math.cos(a),z=-Math.sin(a);
        let reach=Infinity,first;
        for(const q of segments){
          const det=x*q.dz-z*q.dx;
          if(!det)continue;
          const along=(q.x*z-q.z*x)/det;
          if(along<0||along>1)continue;
          const t=(q.x*q.dz-q.z*q.dx)/det;
          if(t>0&&t<reach){reach=t;first=q;}
        }
        assert.ok(first?.oak,type+" "+offset+" m, ray "+i);
      }
    }
  }
});

test("两种户型按原地板裁地，保留门外踏步和楼板上下的外景，离开即恢复",()=>{
  const region={x:470,base:18,z:-157},root=new T.Group();
  root.position.set(region.x,region.base,region.z);
  const glbs={"lu-inner-town":shell("town"),"lu-inner-terrace":shell("terrace")};
  for(const key of ["hill","plinth","town","terrace","tread","lu-panorama"])
    glbs[key]={scene:new T.Group().add(new T.Mesh())};
  const H=V.terrain.houses.byId,home=V.terrain.houses.get;
  for(const h of H)for(const q of h.pieces)glbs[q.model]??={scene:new T.Group()};
  const material=key=>glbs[key].scene.children[0].material;
  const original=material("tread").onBeforeCompile;
  material("hill").onBeforeCompile=shader=>{shader.uniforms.grass={value:1}};
  const active=rooms(T,root,region,glbs,{town:[],terrace:[]});
  const lights=[new T.PointLight(),new T.PointLight()];
  const show=h=>active.sync({p:h?.doors[0]||{x:0,y:0,z:10},home:h},1,lights,{});
  show(home(76));
  const shader=key=>{
    const program={...T.ShaderLib.standard,uniforms:{}};
    material(key).onBeforeCompile(program);
    assert.match(program.vertexShader,/instanceMatrix\*groundPoint/);
    assert.match(program.fragmentShader,/texture2D\(roomMap/);
    return program.uniforms;
  };
  const {roomMap,roomFrame,grass}=shader("hill");
  assert.equal(grass.value,1);
  assert.equal(shader("plinth").roomFrame,roomFrame);
  assert.equal(material("tread").onBeforeCompile,original);
  function cut(x,y,z){
    const point=new T.Vector3(region.x+x,region.base+y,region.z+z).applyMatrix4(roomFrame.value);
    if(!point.toArray().every(n=>n>=0&&n<=1))return false;
    const {width,height,data}=roomMap.value.image;
    const pixel=(n,size)=>Math.min(size-1,Math.floor(size*n));
    return data[pixel(point.z,height)*width+pixel(point.x,width)]===255;
  }
  const samples=[[76,102.741573,-91.941748,1.979],[89,107.973,-103.619,1.405],
    [56,.232,-82.323,.764],[98,92.823,-113.634,.46],[98,85.69,-113.987,.427]];
  for(const [id,x,z,rise] of samples){
    show(home(id));
    assert.ok(cut(x,home(id).level+rise,z),id);
  }
  const maps=new Set();
  for(const h of H){
    if(h.type==="hall")continue;
    show(h);maps.add(roomMap.value);
    assert.ok(cut(h.x,h.level,h.z));
    assert.ok(!cut(h.x,h.level-.1,h.z)&&!cut(h.x,h.level+4*h.sy,h.z));
    for(const d of h.doors){
      const p=d.at(d.lead);
      assert.equal(cut(p.x,h.level+.25,p.z),false,h.index+"/"+d.index);
      // Feet switch to the exposed slope at the edge of the authored
      // deck. It can lie on either side of the moving door leaf.
      const edge=h.plan.deckEdge[d.index];
      for(const side of [-1,0,1]){
        const u=d.u+side*(homes.gateWidth(d)-.001)/h.sx;
        const inner=h.toWorld(u,edge-.026),outer=h.toWorld(u,edge+.001);
        assert.ok(cut(inner.x,h.level+.25,inner.z));
        assert.ok(!cut(outer.x,h.level+.25,outer.z));
      }
    }
    for(const [u,v] of h.plan.player){
      const p=h.toWorld(u,v);
      assert.ok(cut(p.x,h.level+.1,p.z),h.index+" "+u+","+v);
    }
  }
  assert.equal(maps.size,2);
  // A passer-by at this corner should not open either house. An explicit
  // route still cuts away only the chosen one.
  const w=V.world(),x=-23.172532,z=-141.16394;
  Object.assign(w.p,V.terrain.sample(x,z),{x,z,on:false});
  assert.equal(V.terrain.houses.closest(w.p).home,home(113));
  assert.equal(w.door.home,home(122));
  active.sync(w,2,lights,{});
  for(const h of [home(113),home(122)])assert.equal(cut(h.x,h.level+.1,h.z),false);
  assert.ok(w.visit());
  for(let i=0;i<150&&w.mode;i++){
    w.advance(1/60);
    active.sync(w,2+i/60,lights,{});
    assert.ok(cut(home(122).x,home(122).level+.1,home(122).z));
  }
  assert.equal(w.home,home(122));
  for(const h of [H.find(q=>q.type==="hall"),null]){
    show(home(76));show(h);
    assert.equal(cut(home(76).x,home(76).level+1,home(76).z),false);
  }
});
