"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const boot=require("./helpers/campaign.cjs");
const {ctx,Coast:c,GrandeWorld,CoastArt}=boot({hero:"knibbs"});
const up=c.uplands,ids=["guild","plorant","lusgate"];

// Rebuild only the inter-district field to catch ordering changes where
// the shore meets an existing road, including the buried overlap.
test("沿岸地块不改动原有十五片坡地、十一条支路和驿路封锁",()=>{
  const sheets=ctx.GrandeUplands.filter(a=>!a.coast);
  assert.equal(sheets.length,15);
  const old=ctx.makeUplands(c,sheets,false);
  assert.equal(up.paths.length,11);
  assert.deepEqual(up.paths,old.paths);
  assert.equal(up.wards.length,76);
  assert.deepEqual(up.wards,old.wards);
  for(const a of sheets){
    let hits=0;
    for(let j=.37;j<a.h-1;j+=7)for(let i=.62;i<a.w-1;i+=7){
      const x=a.x+i*a.size,z=a.z+j*a.size,h=old.probe(x,z);
      if(!h)continue;
      const actual=up.probe(x,z);
      assert.equal(actual.b,h.b);
      assert.equal(actual.t,h.t);
      assert.equal(actual.y,h.y);
      if(c.land(x,z)||c.deck(x,z))assert.equal(up.at(x,z),undefined);
      hits++;
    }
    assert.ok(hits,a.name);
  }
});

function radial(id,degrees){
  const r=c.byId.get(id),a=degrees*Math.PI/180,dx=Math.cos(a),dz=Math.sin(a);
  const q=id==="lusgate"?.96:.993;
  return d=>[r.x+dx*(q*r.rx+d),r.z+dz*(q*r.rz+d)];
}

test("三地各有可从旧岸连续走出的长岬，过渡与海湾分布不等距",()=>{
  const worker=ctx.buildCoastChart({...structuredClone(GrandeWorld.scenery(c)),layout:c.layout});
  assert.deepEqual(worker.uplands.coastBoxes,up.coastBoxes);
  assert.deepEqual([...new Set(up.coastBoxes.map(a=>a.id))].sort(),ids.slice().sort());
  for(const {x,z,X,Z} of up.coastBoxes){
    assert.ok(c.bounds.minX<=x&&x<X&&X<=c.bounds.maxX);
    assert.ok(c.bounds.minZ<=z&&z<Z&&Z<=c.bounds.maxZ);
  }
  for(const id of ids){
    let long=0,short=0,open=0;
    for(let angle=0;angle<360;angle+=2){
      const point=radial(id,angle);
      const seam=up.at(...point(.002));
      if(seam?.b.coast){
        assert.equal(seam.b.to,id);
        assert.ok(Math.abs(c.floor(...point(-.002))-seam.y)<.25,id+" / "+angle);
      }
      const [x,z]=point(45),h=up.at(x,z);
      if(!h?.b.coast){
        if(!c.land(x,z)&&!c.deck(x,z)&&!h)short++;
        continue;
      }
      assert.equal(h.b.from,id);
      assert.equal(h.b.to,id);
      assert.equal(h.b.pass,false);
      assert.equal(h.t,1);
      assert.equal(up.zone(x,z),id);
      assert.equal(c.district(x,z).id,id);
      assert.equal(up.approach(x,z).b,h.b);
      assert.equal(up.probe(x,z).y,c.floor(x,z));
      assert.equal(worker.uplands.probe(x,z).y,h.y);
      assert.ok(up.near(x,z)&&up.near(x,z,2));
      assert.ok(up.coastBoxes.some(b=>b.id===id&&x>=b.x&&x<=b.X&&z>=b.z&&z<=b.Z));
      const tone=up.sample(x,z,h.b,h.t,h.y,false,CoastArt.color);
      assert.equal(tone.length,5);
      assert.ok(tone.every(Number.isFinite));
      long++;
      let d=-1;
      for(;d<=45;d+=.5)if(!c.walkable(...point(d),false))break;
      if(d>45)open++;
    }
    assert.ok(short>=5&&long>=10&&open>=4,JSON.stringify({id,short,long,open}));
  }
});

// The play scene draws its tidal shelf at -1.49 m. Intersect the actual
// rendered faces with that plane, including joins across duplicated UVs.
function checkWaterline(group){
  const {vertices:v,indices:t,shoreStart}=group;
  assert.ok(shoreStart>0&&shoreStart<t.length&&shoreStart%3===0);
  const line=new Map(),sea=-1.49;
  function point(a,b){
    const u=(sea-v[a+1])/(v[b+1]-v[a+1]);
    const x=v[a]+u*(v[b]-v[a]),z=v[a+2]+u*(v[b+2]-v[a+2]);
    const id=Math.round(x*1e6)+"/"+Math.round(z*1e6);
    if(!line.has(id))line.set(id,{x,z,links:[]});
    return line.get(id);
  }
  for(let i=shoreStart;i<t.length;i+=3){
    const a=t[i]*3,b=t[i+1]*3,d=t[i+2]*3;
    const x=(v[a]+v[b]+v[d])/3,z=(v[a+2]+v[b+2]+v[d+2])/3;
    const y=(v[a+1]+v[b+1]+v[d+1])/3;
    assert.ok(Number.isFinite(x+y+z));
    const ny=(v[b+2]-v[a+2])*(v[d]-v[a])-(v[b]-v[a])*(v[d+2]-v[a+2]);
    assert.ok(ny>=-1e-7,"岩壁翻面 "+[x,z]);
    const hit=up.at(x,z);
    if(hit)assert.ok(y<=hit.y+.02,"岸壁高于可走地面 "+[x,z]);
    if(c.land(x,z))assert.ok(y<=c.floor(x,z)+.01,"岸壁穿过原生地面 "+[x,z]);
    const above=j=>v[j+1]>sea;
    if(above(a)===above(b)&&above(a)===above(d))continue;
    const p=above(a)!==above(b)?point(a,b):point(a,d);
    const q=above(b)!==above(d)?point(b,d):point(a,d);
    if(p===q)continue;
    p.links.push(q);q.links.push(p);
  }
  // Each of the four open stretches terminates twice on the native shore.
  // Original grid clipping produced 17–20% sharp bends at this scale.
  let ends=0,sharp=0;
  for(const {x,z,links} of line.values()){
    if(links.length===1){ends++;continue;}
    assert.equal(links.length,2);
    const [a,b]=links;
    const dot=(x-a.x)*(b.x-x)+(z-a.z)*(b.z-z);
    const length=Math.hypot(x-a.x,z-a.z)*Math.hypot(x-b.x,z-b.z);
    if(dot<Math.cos(Math.PI/4)*length)sharp++;
    // Both camera positions that exposed the stair pattern in the guild.
    if(Math.hypot(x+1424,z+56)<45||Math.hypot(x+1056,z+522)<45)
      assert.ok(dot>=Math.cos(40*Math.PI/180)*length,"工会岸线急折 "+[x,z]);
  }
  assert.equal(ends,2);
  assert.ok(line.size>100&&sharp<line.size*.02,[sharp,line.size].join(" / "));
}

// The visible college paving at this junction sits below the nominal
// floor. Check the rendered upper envelope, not the buried probe sample.
function checkCollegeJoin({vertices:v,indices:t,shoreStart}){
  for(const [x,z] of [[-1276.5,359.5],[-1276.5,360],[-1276.2,359.5]]){
    assert.equal(c.land(x,z).id,"plorant");
    let top=-Infinity;
    for(let i=shoreStart;i<t.length;i+=3){
      const a=t[i]*3,b=t[i+1]*3,d=t[i+2]*3;
      const u=v[b]-v[a],w=v[b+2]-v[a+2],r=v[d]-v[a],s=v[d+2]-v[a+2];
      const det=u*s-w*r;
      if(Math.abs(det)<1e-9)continue;
      const m=((x-v[a])*s-(z-v[a+2])*r)/det,n=(u*(z-v[a+2])-w*(x-v[a]))/det;
      if(m>=0&&n>=0&&m+n<=1)top=Math.max(top,v[a+1]*(1-m-n)+v[b+1]*m+v[d+1]*n);
    }
    assert.ok(top<c.floor(x,z)-.045,"学院东岸压片 "+[x,z,top]);
  }
}
// A vertical height query can miss cracks in an almost vertical cliff.
// Shoot from the inlet towards the reported dark wedge at yaw 180°.
function checkLusgateCliff({vertices:v,indices:t,shoreStart}){
  for(const z of [487.1136,490.1136,493.1136,496.1136,499.1136]){
    const levels=[-1.42,6.7,14.3,20.6,25.2898,28.1],hits=levels.map(()=>[]);
    for(let i=shoreStart;i<t.length;i+=3){
      const a=t[i]*3,b=t[i+1]*3,c=t[i+2]*3;
      if(Math.abs(v[a]+704.6925)>15||Math.abs(v[a+2]-z)>3)continue;
      const u=v[b+1]-v[a+1],w=v[b+2]-v[a+2],r=v[c+1]-v[a+1],s=v[c+2]-v[a+2];
      const det=u*s-w*r;
      if(Math.abs(det)<1e-9)continue;
      levels.forEach((y,j)=>{
        const m=((y-v[a+1])*s-(z-v[a+2])*r)/det,n=(u*(z-v[a+2])-w*(y-v[a+1]))/det;
        if(m>=0&&n>=0&&m+n<=1)hits[j].push(v[a]*(1-m-n)+v[b]*m+v[c]*n);
      });
    }
    for(const row of hits)assert.equal(row.length,1,"卢斯盖特崖面缺失或重叠 "+z);
    if(z===493.1136)assert.ok(Math.abs(hits[4][0]+704.6925)<.02);
  }
}
test("岸顶与行走高度一致，四段岩壁入水连续且不穿过可走面",()=>{
  const checked=new Set(),coasts=ctx.GrandeUplands.filter(a=>a.coast);
  // Check both triangle orientations away from vertices. Process each
  // buffer as it finishes so the test need not retain an entire landscape.
  let group,sheet=-1;
  function verify(){
    if(!group)return;
    const {vertices:v,indices:t,colors,uvs}=group;
    const {size}=coasts[sheet];
    // Freeze the dry topology independently of the visual cliff strips.
    assert.equal(group.shoreStart/3,[106794,12768,65494,230829][sheet]);
    assert.equal(colors.length,v.length);
    assert.equal(uvs.length*3,v.length*2);
    checkWaterline(group);
    if(coasts[sheet].to==="plorant")checkCollegeJoin(group);
    if(coasts[sheet].to==="lusgate")checkLusgateCliff(group);
    for(let i=0;i<group.shoreStart;i+=3){
      const a=t[i]*3,b=t[i+1]*3,d=t[i+2]*3;
      // Inspect every clipped top at the dry edge (its split vertices
      // have non-grid coordinates) and every 113th inland triangle.
      const split=[a,b,d].some(j=>v[j]%size||v[j+2]%size);
      if(!split&&i%(3*113))continue;
      const mean=k=>(v[a+k]+v[b+k]+v[d+k])/3;
      const x=mean(0),z=mean(2),hit=up.at(x,z);
      const visible=up.probe(x,z,true);
      assert.ok(visible&&Math.abs(mean(1)-visible.y)<.001,[x,z,mean(1),visible?.y].join(" / "));
      if(!hit?.b.coast){
        assert.ok(Math.min(v[a+1],v[b+1],v[d+1])<=0||c.land(x,z)||c.deck(x,z)||hit,[x,z].join(" / "));
        continue;
      }
      assert.ok(Math.abs(mean(1)-hit.y)<.001,[x,z,mean(1),hit.y].join(" / "));
      checked.add(hit.b.to);
    }
  }
  ctx.makeUplands(c,coasts,false).draw(()=>{
    verify();
    sheet++;
    return group={vertices:[],colors:[]};
  },[],CoastArt.color);
  verify();
  assert.deepEqual([...checked].sort(),ids.slice().sort());
});

test("博洛伦与港区两条旧河道在桥两侧保留水面",()=>{
  const sections=[[-1301,85],[-1294,100],[-1269,160],[-1245,196],[-1238,209],
    [-1228,240],[-1230,263],[-1223,280],[-1213,304],[-1218,320],
    [-407,85],[-413,100],[-412,120],[-399,160],[-405,184],[-408,209]];
  for(const [centre,z] of sections)for(let x=centre-2;x<=centre+2;x++){
    assert.ok(!c.land(x,z)&&!c.deck(x,z)&&!up.probe(x,z),[x,z].join(" / "));
    assert.equal(c.walkable(x,z),false);
  }
});

test("紫坡谷地桥头三处封闭夹缝沿用原坡高程，保留两端原有归属",()=>{
  for(const [x,z,id,y] of [[-1301.5,229.5,"plorant",16.985],
    [-1296-1/12,237.75,"plorant",17.111],[-1222.75,217.5,"guild",17.958]]){
    assert.ok(!c.land(x,z)&&!c.deck(x,z));
    const hit=up.at(x,z);
    assert.equal(hit.b,c.bridges.find(b=>b.to==="plorant"));
    assert.equal(c.district(x,z).id,id);
    assert.ok(c.walkable(x,z,false));
    assert.ok(Math.abs(c.floor(x,z)-y)<.001);
  }
});

test("卢斯盖特角色可从旧城走上海岸，再返回原生地面",()=>{
  const game=boot().Expedition.create();
  assert.ok(game.warpToZone("lusgate"));
  const {arch,player}=game.state;
  for(const angle of [45,90,135]){
    const point=radial("lusgate",angle),a=angle*Math.PI/180;
    [player.x,player.z]=point(-1.25);
    arch.settle();
    assert.ok(arch.active);
    for(const sign of [1,-1]){
      game.setMovement({x:sign*Math.cos(a),z:sign*Math.sin(a)});
      for(let j=0;j<36;j++)game.step(1/60);
      assert.equal(game.zone(),"lusgate");
      assert.equal(arch.active,sign<0);
      if(sign>0)assert.ok(up.at(player.x,player.z)?.b.coast);
      else assert.equal(c.land(player.x,player.z)?.id,"lusgate");
    }
  }
});

test("卢城原生坡沿在山口和长滩都连续，斜切陡坡的半格处也无高台阶",()=>{
  const city=c.byId.get("lusgate"),counts={guild:0,lusgate:0};
  for(let k=0;k<14400;k++){
    const angle=k*Math.PI/7200,dx=Math.cos(angle),dz=Math.sin(angle);
    const x=city.x+city.rx*.96*dx,z=city.z+city.rz*.96*dz;
    const outside=up.at(x+.0001*dx,z+.0001*dz);
    if(!outside||c.deck(x,z))continue;
    const {from,to}=outside.b;
    assert.equal(to,"lusgate");
    counts[from]++;
    const step=Math.abs(outside.y-c.floor(x-.0001*dx,z-.0001*dz));
    assert.ok(step<.15,from+" / "+[x,z,step]);
  }
  assert.ok(counts.guild>4000&&counts.lusgate>9000);
});

test("三条潮沟岸脚无翻面，干面贴原测高，潮瓷鹭湾两岸等高线不再逐米跳格",()=>{
  const sheets=ctx.GrandeUplands.filter(a=>!a.coast&&a.size===1&&a.to!=="lusgate");
  const groups=[],field=ctx.makeUplands(c,sheets,false);
  field.draw(()=>{
    const g={vertices:[],colors:[]};
    groups.push(g);return g;
  },[],CoastArt.color);
  assert.equal(groups.length,3);
  // Sample both banks at 25 cm intervals across the oblique part of
  // the channel. Test the exposed wall and a second line at the toe.
  const profiles=[-1.68,-1.49,0,1.35].map(y=>({y,banks:[[],[]]}));
  groups.forEach(({vertices:v,indices:t,uvs,colors,channelWallStart},sheet)=>{
    assert.equal(v.length,colors.length);
    assert.equal(v.length/3,uvs.length/2);
    let hits=0;
    for(let i=0;i<t.length;i+=3){
      const a=t[i]*3,b=t[i+1]*3,d=t[i+2]*3;
      const area=(v[b+2]-v[a+2])*(v[d]-v[a])-(v[b]-v[a])*(v[d+2]-v[a+2]);
      if(i>=channelWallStart){
        // Closing walls are vertical. They must neither enlarge the
        // horizontal surface nor collapse into zero-area 3D triangles.
        assert.ok(["guild","north-ebisdo","plorant"].includes(sheets[sheet].to));
        assert.ok(area===0);
        const dx=(v[b+1]-v[a+1])*(v[d+2]-v[a+2])-(v[b+2]-v[a+2])*(v[d+1]-v[a+1]);
        const dz=(v[b]-v[a])*(v[d+1]-v[a+1])-(v[b+1]-v[a+1])*(v[d]-v[a]);
        assert.ok(Math.hypot(dx,dz)>.01);
        // A pre-existing submerged endpoint may be deeper than the
        // new toe. Check the vertical pair itself, not the lowest Y.
        const points=[a,b,d];
        assert.ok(points.some(l=>v[l+1]===-2.4&&points.some(r=>
          v[r+1]>-1.58&&v[l]===v[r]&&v[l+2]===v[r+2])));
        continue;
      }
      assert.ok(area>.01);
      const x=(v[a]+v[b]+v[d])/3,y=(v[a+1]+v[b+1]+v[d+1])/3,z=(v[a+2]+v[b+2]+v[d+2])/3;
      if(y>0){
        const p=field.at(x,z);
        if(p?.b.to===sheets[sheet].to){
          assert.ok(Math.abs(p.y-y)<.001);
          hits++;
        }
      }
      if(sheets[sheet].to!=="north-ebisdo"||x< -332||x> -300||z< -35||z>6)continue;
      for(const profile of profiles){
        const points=[];
        for(let j=0;j<3;j++){
          const l=t[i+j]*3,r=t[i+(j+1)%3]*3;
          if((v[l+1]>=profile.y)===(v[r+1]>=profile.y))continue;
          const f=(profile.y-v[l+1])/(v[r+1]-v[l+1]);
          points.push([v[l]+f*(v[r]-v[l]),v[l+2]+f*(v[r+2]-v[l+2])]);
        }
        if(!points.length)continue;
        const [[u,p],[w,q]]=points.sort((a,b)=>a[0]-b[0]);
        for(let k=Math.ceil(u*4);k<w*4;k++){
          if(k< -329*4||k> -303*4)continue;
          const h=p+(q-p)*(k/4-u)/(w-u);
          const [north,south]=profile.banks,key=k+329*4;
          north[key]=Math.min(north[key]??Infinity,h);
          south[key]=Math.max(south[key]??-Infinity,h);
        }
      }
    }
    assert.ok(hits>20000);
  });
  // Test both tides as well as the middle of the slope. The upper
  // contour follows the existing irregular, walkable grass edge.
  for(const {banks} of profiles.slice(0,3))for(const line of banks){
    assert.equal(line.length,105);
    let turns=0;
    for(let j=1;j<104;j++)turns+=Math.abs(line[j-1]-2*line[j]+line[j+1]);
    assert.ok(turns/103<.05);
  }
  for(let i=0;i<=104;i++){
    const [[n,s],[a,b],[p,q],[x,z]]=profiles.map(({banks})=>banks.map(line=>line[i]));
    assert.ok(x<p&&p<a&&a<n&&n<s&&s<b&&b<q&&q<z);
    assert.ok(a-x>1.35&&z-b>1.35);
  }
});

for(const [to,label,faces,sites] of [
  ["guild","磨河两岸",0,[[-401,45],[-411,233],[-401,238]]],
  ["north-ebisdo","潮退长洲",0,[[-235,-46],[-226,-37],[-356,1],[-355,11]]],
  ["plorant","紫坡谷地",26,[[-1309,78],[-1211,346],[-1220,351]]]
])test(label+"崖脚在近海与外海水位上闭合，保留原有岸顶与朝向",()=>{
  const sheets=ctx.GrandeUplands.filter(a=>!a.coast&&a.size===1&&a.to===to);
  let g;
  ctx.makeUplands(c,sheets,false).draw(()=>g={vertices:[],colors:[]},[],CoastArt.color);
  const {vertices:v,indices:t,channelWallStart:start}=g,n=v.length/3;
  assert.ok(start>0&&start<=t.length);
  assert.equal((t.length-start)/3,faces);
  const sides=new Map();
  for(let i=0;i<t.length;i+=3)for(let k=0;k<3;k++){
    const a=t[i+k],b=t[i+(k+1)%3];
    assert.ok(!sides.has(a*n+b));
    sides.set(a*n+b,i);
  }
  // Check both ends of the channel, including the opposite bank.
  for(const [x,z] of sites){
    const local=i=>Math.abs(v[3*i]-x)<=3&&Math.abs(v[3*i+2]-z)<=4;
    let joins=0;
    for(const [edge,i] of sides){
      const a=Math.floor(edge/n),b=edge%n;
      if(!local(a)||!local(b))continue;
      if(Math.max(v[a*3+1],v[b*3+1])<=-1.58)continue;
      const reverse=sides.get(b*n+a);
      assert.ok(reverse!==undefined);
      if(i>=start&&reverse<start)joins++;
    }
    if(faces)assert.ok(joins>=2);
    for(const water of [-1.49,-1.58]){
      let sections=0;
      for(let i=faces?start:0;i<t.length;i+=3){
        if(!local(t[i]))continue;
        const p=t.slice(i,i+3);
        if(p.every(local)&&p.some(j=>v[3*j+1]>water)&&p.some(j=>v[3*j+1]<water))sections++;
      }
      assert.ok(sections>0);
    }
  }
});
