"use strict";

// The navigation worker and the renderer share the same survey. No renderer,
// file loader or mutable game state is needed to reproduce these footprints.
function makeGuildFrontier(plan) {
  const {sin,cos,PI,atan2,hypot,abs,max,min}=Math,TAU=PI*2;
  const {height,wall,gates,places,fields,rx,rz}=plan;
  const walls=[],blocks=[],lots=[],obstacles=[],districts=new Map();
  const seed=n=>()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296);
  const rng=seed(47703),signs=[-1,1],timber="#884e31",oak="#ad7446";
  function lot(kind,x,z,w,d,yaw,model,extra=1.5) {
    const c=abs(cos(yaw)),s=abs(sin(yaw));
    lots.push({kind,x,z,w:(w*c+d*s)/2+extra,d:(w*s+d*c)/2+extra,yaw,model});
  }
  function occupy(x,z,w,d,yaw=0) {
    walls.push([x,z,w,d,yaw]);
    obstacles.push([x,z,w*.5,d*.5,cos(yaw),sin(yaw)]);
  }
  function overlaps(x,z,r) {
    for(let i=0;i<obstacles.length;i++) {
      const b=obstacles[i],dx=x-b[0],dz=z-b[1];
      if(abs(dx)>r+19||abs(dz)>r+19)continue;
      if(abs(dx*b[4]-dz*b[5])<b[2]+r&&abs(dx*b[5]+dz*b[4])<b[3]+r)return true;
    }
    return false;
  }
  // The foot of each scan sits just beneath the lowest part of its pad.
  // On sloped passes the extra buried depth maintains the crest height.
  function foundation(x,z,w,d,a) {
    const c=cos(a),s=sin(a),center=height(x,z);
    let lo=center,hi=center;
    for(const i of [-.48,0,.48])for(const j of signs) {
      const y=height(x+i*w*c+j*d*.44*s,z-i*w*s+j*d*.44*c);
      lo=min(lo,y);hi=max(hi,y);
    }
    return [lo-.08,hi-lo,center];
  }
  function landmark(id,x,z,w,h,d,yaw,sink=0,roll=0) {
    const [lo,,center]=foundation(x,z,w,d,yaw);
    blocks.push({id,x,y:lo-sink,z,w,h:h+center-lo,d,yaw,roll});
  }
  // The arch spans two individually assembled square gatehouses.
  // The paired foundations leave 12 m between their inner stone edges.
  for(let i=0;i<wall.length;i++) {
    const [x,z]=wall[i],[u,v]=wall[(i+1)%wall.length];
    const length=hypot(u-x,v-z),yaw=atan2(z-v,u-x);
    const gate=gates.find(g=>g.i===i);
    const point=t=>[x+t*cos(yaw),z-t*sin(yaw)];
    const tower=i%3===0;
    occupy(x,z,7.22,7.22,yaw);
    landmark("tower",x,z,7.98,tower?17.9:14.25,7.98,yaw+PI);
    if(gate) {
      // Wall width excludes the roof overhang and the hanging banners.
      for(const sign of signs) {
        const [u,v]=point(length/2+sign*10.45);
        occupy(u,v,8.92,8.03,yaw);
      }
      landmark("gate",gate.x,gate.z,30,22.8,8.85,yaw+PI);
    }
    const ranges=gate?[[2.85,length/2-13.7],[length/2+13.7,length-2.85]]:[[2.85,length-2.85]];
    for(const [a,b] of ranges) {
      if(b<=a)continue;
      const n=max(1,Math.round((b-a)/13.65)),w=(b-a)/n;
      for(let j=0;j<n;j++) {
        const [cx,cz]=point(a+w*(j+.5));
        occupy(cx,cz,w,2.21,yaw);
        landmark("parapet",cx,cz,w+.57,max(5.94,min(7.65,w*.49)),2.53,yaw+PI);
      }
    }
  }

  // Entries in each court run from its landmark to the smaller workshops,
  // then to the trading stands. Width, height, depth are in metres; a fourth
  // value narrows the collision footprint beneath overhanging sails or eaves.
  const layouts=[
    ["inn","cart","stall","stall","cart","stall"],
    ["inn","timber","cart","stone","store","stall"],
    ["works","store","timber","cart","ore","cart"],
    ["tower","stone","stall","stall","cart"],
    ["stall","stall","tower","stall","cart","store"],
    ["arcade","store","ore","cart","ore","cart"],
    ["mill","store","cart","stall","stone","stall"],
    ["timber","store","stone","stall","cart","stall"],
    ["breach","fallen","breach","stall","cart","ore"]
  ];
  const sizes={inn:[13,11.95,11.3],cart:[5.1,3.87,3.1],stall:[6.1,5.2,4.85],
    timber:[10.6,11.74,8.85],stone:[8.6,12.43,8.75],store:[10.45,8.56,9.36],
    works:[14,13.25,11.65],tower:[7.36,14.47,7.36],arcade:[12.75,12.6,10.74],
    mill:[14.2,17.96,9.51,8.3],ore:[5.4,5.1,4.6],breach:[8.6,5.1,3.38],fallen:[5.6,11,5.6]};
  function onField(x,z,r) {
    return fields.some(([u,v,w,d,a])=>abs((x-u)*cos(a)-(z-v)*sin(a))<w*.5+r&&
      abs((x-u)*sin(a)+(z-v)*cos(a))<d*.5+r);
  }
  // Search the ring around each junction. Prefer a level site with its
  // frontage facing the junction; reject any site encroaching on a road.
  for(const [i,[cx,cz]] of places.entries()) {
    for(const [j,type] of layouts[i].entries()) {
      const [w,h,d,pathWidth=w]=sizes[type],r=hypot(w,d)*.5;
      const start=atan2(cx,cz)+j*2.4;
      let best=null;
      for(let t=0;t<90;t++) {
        const a=start+(t%2?-1:1)*Math.ceil((t%30)/2)*TAU/30;
        const reach=10.5+r+6*Math.floor(t/30),x=cx+sin(a)*reach,z=cz+cos(a)*reach;
        if(overlaps(x,z,r+1.3)||plan.distance(x,z)<r+.7||onField(x,z,r)||
          plan.inside(x,z)||hypot(x/rx,z/rz)>.97)continue;
        const grade=foundation(x,z,pathWidth,d,a)[1];
        const score=grade+t*.026;
        if(!best||score<best.score)best={x,z,yaw:a+PI,score};
        if(grade<.32||t*.026>best.score)break;
      }
      if(!best)continue;
      const {x,z}=best;
      // The sails face the open field. Only the mill base blocks movement.
      const yaw=type==="mill"?-.57:best.yaw;
      occupy(x,z,pathWidth,d,yaw);
      if(type==="ore"){
        landmark("outcrop",x,z,w,h*.46,d,yaw,.4);
        lot("ore",x,z,w,d,yaw,ore);
      }
      else if(type==="breach")landmark("parapet",x,z,w,h,d,yaw,1.47,j?.17:-.19);
      else if(type==="fallen")landmark("tower",x,z,w,h,d,yaw,4.82,.18);
      else landmark(type,x,z,w,h,d,yaw);
    }
  }
  for(const [i,[x,z,w,d,a]] of fields.entries()) {
    lot("field",x,z,w,d,a,(m,f)=>crops(m,f,x,z,w,d,a,i));
  }
  // Index only field and caravan roads. A wilderness sample can be outside
  // the city's road look-up table, where a whole-road search would dominate
  // the worker's otherwise inexpensive pass over the valley.
  const tracks=new Map();
  const cell=(x,z)=>Math.floor(x/32)*64+Math.floor(z/32);
  for(const {path,width,kind,court} of plan.roads) {
    if(court)continue; // Trim these later to keep the seeded survey stable.
    if(kind!=="trade"&&kind!=="field")continue;
    for(let j=1;j<path.length;j++) {
      const [a,b]=path[j-1],[u,v]=path[j],dx=u-a,dz=v-b;
      const segment=[a,b,dx,dz,1/(dx*dx+dz*dz||1),width*.5+2],r=width*.5+9;
      for(let i=Math.floor((min(a,u)-r)/32);i<=Math.floor((max(a,u)+r)/32);i++)
        for(let k=Math.floor((min(b,v)-r)/32);k<=Math.floor((max(b,v)+r)/32);k++) {
          const key=i*64+k;
          if(!tracks.has(key))tracks.set(key,[]);
          tracks.get(key).push(segment);
        }
    }
  }
  function clear(x,z,r) {
    if(plan.inside(x,z)||onField(x,z,r)||places.some(([a,b])=>(x-a)**2+(z-b)**2<(13+r)**2))return false;
    const list=tracks.get(cell(x,z));
    if(list)for(const p of list) {
      const dx=x-p[0],dz=z-p[1],t=min(1,max(0,(dx*p[2]+dz*p[3])*p[4]));
      if((dx-t*p[2])**2+(dz-t*p[3])**2<(r+p[5])**2)return false;
    }
    return !overlaps(x,z,r);
  }
  function plant(x,z,r,type) {
    if(x>rx-5||!clear(x,z,type==="rock"?r:1.25))return;
    const a=Math.floor(x/32),b=Math.floor(z/32),key=a*64+b;
    if(!districts.has(key))districts.set(key,{x:a*32+16,z:b*32+16,nodes:[]});
    const nodes=districts.get(key).nodes;
    if(nodes.length>=22||nodes.some(n=>(n[0]-x)**2+(n[1]-z)**2<(type==="rock"?r*.7:2.25)**2))return;
    nodes.push([x,z,r,type,Math.floor(rng()*2147483647)]);
    if(hypot(x/rx,z/rz)<1.025) {
      const size=type==="rock"?r*1.29:r*.098;
      walls.push([x,z,size,size,0]);
    }
  }
  const plantStart=walls.length;
  // Layered spurs at the edge of the valley, broken by pockets of woodland.
  for(let x=-rx-72;x<rx+72;x+=18)for(let z=-rz-72;z<rz+72;z+=18) {
    const cx=x+rng()*18,cz=z+rng()*18,q=hypot(cx/rx,cz/rz);
    if(q<.35||hypot(cx/(rx+69),cz/(rz+69))>1)continue;
    // Broken ridges separated by woodland and open approaches. Avoid a
    // continuous ellipse of equally spaced outcrops around the playable rim.
    const spur=sin(cx*.037+cz*.029)+.64*cos(cz*.061-cx*.013)+.46*sin(cz*.027);
    const crags=rng()<(q>.93?.27+.21*spur:q>.8?.14+.107*spur:.059);
    const density=.54+.22*sin(cx*.051+cz*.037)+.16*cos(cx*.08-cz*.029);
    if(!crags&&rng()>density)continue;
    const tall=rng()>.66,amber=rng()>.5;
    const n=crags?3:3+Math.floor(rng()*5);
    for(let j=0;j<n;j++) {
      const a=TAU*rng(),d=Math.sqrt(rng())*10;
      const u=cx+d*cos(a),v=cz+d*sin(a);
      if(crags&&j<3)plant(u,v,min(8.7,(q>.92?3.5+spur:1.6)+rng()*4),"rock");
      else plant(u,v,4+rng()*(tall?7:4),tall?"pine":amber?"gold":"oak");
    }
  }
  // Cypress pairs and fruit trees give approaches a different silhouette.
  for(const [cx,cz] of [...places,...gates.map(g=>[g.x,g.z])]) {
    for(let j=0;j<16;j++) {
      const a=TAU*j/16+.2*rng(),d=14+rng()*14;
      plant(cx+d*sin(a),cz+d*cos(a),5+rng()*4,j%3?"pine":"gold");
    }
  }

  // Trim only the pass after the seeded survey. Regenerating the forest would
  // move trees onto existing encounters and invalidate their approach paths.
  if(globalThis.GrandeWorld||globalThis.MeridianCourt){
    const college=globalThis.GrandeWorld?.get("plorant"),north=globalThis.GrandeWorld?.get("north-ebisdo");
    function inPass(x,z){
      if(globalThis.MeridianCourt?.reserved(x,z))return true;
      // Match the harbour inlet and the seaward slope beyond the west bay.
      if(north&&x>350&&z< -104&&((x+Grande.guildX-north.x)/north.rx)**4+((z-north.z)/north.rz)**4<2.15)return true;
      if(x>403&&z>202)return true;
      if(x>=-300||z<=80)return false;
      // guild-land cuts this exact ellipse out of the valley. A boulder
      // sampled on the old hillside would float over the academy approach.
      if(college&&x< -350&&hypot((x+Grande.guildX-college.x)/college.rx,(z-college.z)/college.rz)<1.16)return true;
      return x> -445&&abs(z-212+(x+302)*22/140)<12;
    }
    for(const row of districts.values())row.nodes=row.nodes.filter(([x,z])=>!inPass(x,z));
    for(let j=walls.length-1;j>=plantStart;j--)if(inPass(...walls[j]))walls.splice(j,1);
  }

  // The atlas uses small offline reductions of the same tree and stone scans.
  // Their positions and proportions must be identical across the two views.
  function plants(T,root,api){
    const layers=[];
    function buildLayer(atlas){
      const group=new T.Group(),batch=GuildKit.batches(T,group,api.model);
      root.add(group);
      for(const {nodes} of districts.values())for(const [x,z,r,type,id] of nodes){
        const pine=type==="pine",rock=type==="rock";
        const name=atlas?(rock?"crag":pine?"pines":"grove"):(rock?"outcrop":pine?"cypress":"elm");
        const tint=rock?[0xeadccd,0xe3e1de,0xd4c2ba]:pine?[0xb3d8ca,0xd8e5cc,0x9cc6ae]:
          type==="gold"?[0xffb157,0xffcc69,0xfed972]:[0xccdaaa,0xf9ebac,0xb8d1a8];
        const width=r*(rock?1.89:pine?.297:.914),rise=r*(rock?1.46:1.02);
        // On the near bank tall spurs project over the viaduct's railing.
        // Keep their foundations and walking footprints, lower only the crest.
        const bank=rock&&globalThis.GrandeWorld&&x< -300&&x> -445&&abs(z-212+(x+302)*22/140-20)<8;
        batch.add(name,x,z,width,bank?min(rise,6.2):rise,width*(.89+.042*(id%5)),
          (id%785)*.008,height(x,z)-r*(rock?.32:.059),tint[id%3]);
      }
      return {group,apply:batch.update};
    }
    return (x,z,hx,hz,atlas)=>{
      const k=atlas?1:0;
      const active=layers[k]??=buildLayer(atlas);
      if(layers[1-k])layers[1-k].group.visible=false;
      active.group.visible=true;
      active.apply(x,z,hx,hz,atlas);
    };
  }
  // The only architecture source is the baked asset library. Plantings,
  // props and collisions are independent of the asynchronous model loader.
  function buildings(T,root,api) {
    const batch=GuildKit.batches(T,root,api.model,api.homes);
    blocks.forEach(({id,x,y,z,w,h,d,yaw,roll},j)=>batch.add(id,x,z,w,h,d,yaw,y,0xffffff,roll,j,api.homes?.lot(blocks[j])));
    return batch.update;
  }
  function build(T,world,api) {
    const root=new T.Group(),active=new Set();
    root.name="工会城郊";world.add(root);
    const architecture=buildings(T,root,api),trees=plants(T,root,api);
    const scene=lots.map(b=>({...b,near:null,far:null,stamp:0}));
    let stamp=0;
    function make(b,fine) {
      const m=api.masonry(T,true);
      b.model(m,fine,api);
      const part=m.finish(fine);
      part.children.at(-1).material=api.roof;
      part.name=b.kind;part.position.set(b.x,height(b.x,b.z),b.z);part.rotation.y=b.yaw;
      root.add(part);active.add(b);
      return part;
    }
    return function update(x,z,halfX=28,halfZ=28,atlas=false,time=0) {
      architecture(x,z,halfX,halfZ,atlas,false,time);
      trees(x,z,halfX,halfZ,atlas);
      stamp++;
      const chart=atlas||halfX>95||halfZ>95,visible=[];
      for(const b of scene) {
        const dx=max(0,abs(b.x-x)-b.w),dz=max(0,abs(b.z-z)-b.d);
        if(dx>halfX+9||dz>halfZ+17)continue;
        b.dist=dx*dx+dz*dz;b.stamp=stamp;
        visible.push(b);
      }
      for(const b of active)if(b.stamp!==stamp) {
        if(b.near)b.near.visible=false;
        if(b.far)b.far.visible=false;
        if(stamp-b.stamp>210) {
          for(const p of [b.near,b.far])if(p) {
            root.remove(p);p.traverse(t=>t.geometry?.dispose());
          }
          b.far=b.near=null;active.delete(b);
        }
      }
      let budget=chart?6:9,detail=plan.low?1:2,pending=false;
      visible.sort((a,b)=>a.dist-b.dist);
      for(const b of visible) {
        const close=!chart&&b.dist<(plan.low?38*38:56*56);
        if(close&&!b.near&&detail>0) {
          b.near=make(b,true);detail--;
        }
        const high=close&&b.near;
        if(!high&&!b.far&&budget>0) {
          b.far=make(b,false);budget--;
        }
        if(!high&&!b.far)pending=true;
        if(b.near)b.near.visible=!!high;
        if(b.far)b.far.visible=!high;
      }
      return pending;
    };
  }
  function ore(m,f,api) {
    const rand=seed(616);
    for(let i=0;i<8;i++)api.crystal(m,(rand()-.5)*3.4,.16,(rand()-.5)*3,
      1.82+rand()*3.45,.29+rand()*.48,i%2?"#8b55d7":"#603eae",rand()*2-1);
  }
  function crops(m,f,x,z,w,d,yaw,id) {
    const r=seed(1197+id),c=cos(yaw),s=sin(yaw),level=height(x,z);
    const shade=id===2||id===3?["#98a241","#7b913b","#a7a643","#a7af48"]:
      ["#dc9c32","#cc943b","#efbf50","#e3b550"];
    const y=(a,b)=>height(x+a*c+b*s,z+b*c-a*s)-level;
    const gap=(a,b)=>plan.distance(x+a*c+b*s,z+b*c-a*s)<.85;
    const count=Math.floor(d/(f?1.38:2.68)),step=(d-3)/count;
    for(let j=0;j<count;j++) {
      const b=-d*.5+1.5+step*(j+.5);
      const col=shade[j%4],H=.41+.17*r();
      for(let a=-w*.5+1.38;a<w*.5-2;a+=4) {
        if(gap(a,b)||gap(a+4,b))continue;
        const end=min(a+3.98,w*.5-1.24),A=y(a,b),B=y(end,b);
        for(const k of signs) {
          m.face([[a,A-.08,b+k*step*.41],[end,B-.08,b+k*step*.41],[end,B+H,b],[a,A+H,b]],col);
        }
        if(!f)continue;
        for(let k=0;k<11;k++) {
          const t=r(),u=a+(end-a)*t,h=A+(B-A)*t,v=b+(r()-.5)*.58;
          const h2=h+H+.11+r()*.26,tip=u+.1+r()*.17;
          m.face([[u-.087,h+.12,v],[u+.093,h+.13,v],[tip,h2,v+.09]],shade[k%4]);
          m.face([[u,h+.18,v-.02],[tip,h2,v+.09],[tip+.19,h2-.09,v]],k%3?shade[2]:"#f2d676");
        }
      }
    }
    if(!f)return;
    // Low split rails follow each headland, leaving turn-ins to the field.
    for(const side of signs) {
      const b=side*(d*.5-.59);
      for(let x=-w*.5+.5;x<w*.5-2;x+=3.72) {
        if(gap(x,b)||gap(x+3.72,b)||abs(x)<3)continue;
        const A=y(x,b),B=y(x+3.72,b);
        m.box(x,A+.28,b,.16,1.2,.17,timber,3);
        for(const h of [.31,.67])m.pipe([x,A+h,b],[x+3.72,B+h,b],.065,oak,4);
      }
    }
  }
  function addNearbyPlants(ids,x,z,dx,dz){
    for(const area of districts.values()){
      if(abs(area.x-x)>dx+16||abs(area.z-z)>dz+16)continue;
      for(const [u,v,,type] of area.nodes){
        if(abs(u-x)<dx&&abs(v-z)<dz)ids.add(type==="rock"?"outcrop":type==="pine"?"cypress":"elm");
      }
    }
  }
  function eachPlant(visitor){
    for(const area of districts.values())for(const [x,z,r,type] of area.nodes)visitor(x,z,r,type);
  }
  return {walls,blocks,build,addNearbyPlants,eachPlant};
}
