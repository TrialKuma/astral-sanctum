"use strict";

// World-coordinate ground that joins two otherwise independent surveys.
// The main thread and scenery worker each read the same compact centimetre
// field. The worker never has to import the city, college or northern scene.
function makeUplands(chart,surveys,register){
  const {abs,floor,min,max,sqrt,sin,cos,hypot}=Math;
  const sheets=[],cells=new Map(),tracks=new Map(),paths=[],verge=[];
  const coastBoxes=[],coastIndex=new Map();
  const clamp=v=>min(1,max(0,v));
  const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
  const key=(x,z)=>floor(x/16)*2048+floor(z/16);
  function store(m,x,z,data){
    const k=x*2048+z;
    if(!m.has(k))m.set(k,[]);
    m.get(k).push(data);
  }
  function index(m,x,z,X,Z,o){
    for(let i=floor(x/16);i<=floor(X/16);i++)
      for(let j=floor(z/16);j<=floor(Z/16);j++)store(m,i,j,o);
  }
  // Index just the occupied coastal blocks. A single continuous mesh can
  // curl around a whole city without making its centre a candidate slope.
  function coastBlock(sheet,[x,z,X,Z]){
    const box={x,z,X,Z,id:sheet.to};
    coastBoxes.push(box);
    for(let i=floor(x/96);i<=floor(X/96);i++)
      for(let j=floor(z/96);j<=floor(Z/96);j++)store(coastIndex,i,j,box);
    for(let i=floor(x/16);i<=floor(X/16);i++)for(let j=floor(z/16);j<=floor(Z/16);j++){
      if(cells.get(i*2048+j)?.at(-1)!==sheet)store(cells,i,j,sheet);
    }
  }
  // Never insert a district's own headlands into the travel graph. The
  // older surveys retain their order even when a new sheet overlaps a lip.
  const crossings=surveys.filter(a=>!a.coast);
  for(const a of crossings.concat(surveys.filter(a=>a.coast))){
    const {from,to,x,z,w,h,size}=a;
    const b=a.coast?{from,to,coast:true,pass:false,name:a.name}:
      chart.bridges.find(v=>v.from===from&&v.to===to);
    if(!b)continue;
    const sheet={...a,b,mid:a.coast?null:chart.crossing(b,.5),X:x+(w-1)*size,Z:z+(h-1)*size};
    sheets.push(sheet);
    if(a.coast){
      for(const box of a.boxes)coastBlock(sheet,box);
      continue;
    }
    index(cells,x,z,sheet.X,sheet.Z,sheet);
    for(const line of a.paths){
      paths.push(line);
      for(let k=1;k<line.length;k++){
        const [x,z]=line[k-1],[X,Z]=line[k],u=X-x,v=Z-z,r=1/(u*u+v*v||1);
        index(tracks,min(x,X)-6,min(z,Z)-6,max(x,X)+6,max(z,Z)+6,{x,z,u,v,r});
      }
    }
  }
  function track(x,z){
    const list=tracks.get(key(x,z));
    let d=64;
    if(list)for(const s of list){
      const u=x-s.x,v=z-s.z,k=clamp((u*s.u+v*s.v)*s.r);
      const i=u-k*s.u,j=v-k*s.v;
      d=min(d,i*i+j*j);
    }
    return sqrt(d);
  }
  function near(x,z,r=0){
    if(r<=0)return cells.has(key(x,z));
    const overlaps=a=>x+r>=a.x&&x-r<=a.X&&z+r>=a.z&&z-r<=a.Z;
    for(const a of sheets){
      if(a.coast)break;
      if(overlaps(a))return true;
    }
    if(r>192)return coastBoxes.some(overlaps);
    for(let i=floor((x-r)/96);i<=floor((x+r)/96);i++)
      for(let j=floor((z-r)/96);j<=floor((z+r)/96);j++)
        if(coastIndex.get(i*2048+j)?.some(overlaps))return true;
    return false;
  }
  function decode(a){
    if(a.grid)return a.grid;
    const src=a.data.replace(/~([0-9a-z]+)~/g,(_,n)=>"0".repeat(parseInt(n,36)));
    const {w,h}=a,v=new Uint16Array(w*h);
    for(let j=0,k=0;j<v.length;j++){
      let b,n=0,s=0;
      do{
        b=src.charCodeAt(k++)-48;
        n|=(b&31)<<s;s+=5;
      }while(b>=32);
      const l=j%w>0,t=j>=w;
      v[j]=((n>>>1)^-(n&1))+(l?v[j-1]:0)+(t?v[j-w]:0)-(l&&t?v[j-w-1]:0);
    }
    return a.grid=v;
  }
  const level=n=>((n&16383)-1536)*.01;
  const solid=n=>n>0&&n<49152;
  // Wet corners carry the continued top height, so the edge can be cut
  // halfway across each triangle. Below the cut the skirt ends at -2.4 m.
  // Walkable samples only ever use the original upper plane.
  function coastSkirt(p,q,r,m,n,f,upper,y){
    const corners=upper?[p,q,r]:[p,r,q],weights=upper?[m,n,f]:[m,f,n];
    for(let i=0;i<3;i++){
      const b=(i+1)%3,c=(i+2)%3;
      if(solid(corners[i])||!solid(corners[c]))continue;
      if(solid(corners[b]))return y-max(0,2*weights[i]-1)*(level(corners[i])+2.4);
      const a=max(0,weights[i]-weights[c]),v=max(0,1-2*weights[c]-a);
      return y-a*(level(corners[i])+2.4)-v*(level(corners[b])+2.4);
    }
    return solid(p)?y:-2.4;
  }
  // Continue the tide barrier across the pass crest. Unlike the river
  // crossings, all the ground on both sides of this path can be crossed.
  function station(a,x,z){
    if(a.coast)return 1;
    const {b,mid:m}=a,dx=x-m.x,dz=z-m.z;
    let u=dx*m.dx+dz*m.dz;
    const v=dz*m.dx-dx*m.dz;
    if(b.pass){
      u+=(dz-u)*smooth(5,27,abs(v));
      return .5+.5*max(-1,min(1,u/(u<0?m.z-b.a[1]:b.b[1]-m.z)));
    }
    const big=a.size===1;
    const bend=big?(b.to==="guild"?5*sin(v*.076)+7*sin(v*.029):4*sin(v*.1)-2.8*sin(v*.063)):1.36*sin(v*.48);
    u-=bend*smooth(b.width*.48,big?18:9,abs(v));
    return clamp(.5+u/b.length);
  }
  // Interpolate on the exact same diagonal as the visible mesh. A patch
  // also has a buried underlap and a submerged skirt. Only the upper
  // surface is traversable. Native terrain always takes precedence.
  function probe(x,z,buried=false){
    const list=cells.get(key(x,z));
    if(!list)return;
    let lip,seam;
    for(const a of list){
      if(x<a.x||x>=a.X||z<a.z||z>=a.Z)continue;
      const u=(x-a.x)/a.size,v=(z-a.z)/a.size,i=floor(u),j=floor(v);
      const ar=decode(a),k=j*a.w+i,p=ar[k],q=ar[k+1+a.w],s=u-i,t=v-j;
      const r=s>t?ar[k+1]:ar[k+a.w],m=1-max(s,t),n=min(s,t),f=abs(s-t);
      if(!p||!q||!r)continue;
      const y=level(p)*m+level(q)*n+level(r)*f;
      // A triangle cut wholly from buried overlaps and the underwater
      // skirt is never a separate ledge to stand on.
      const land=(p>>>14)===1||(q>>>14)===1||(r>>>14)===1;
      // At a headland's return into the city, a cut can be supported
      // only by native vertices. Match the dry face up to the same lip
      // in both worker and game. at() retains native/deck priority.
      if(m*solid(p)+n*solid(q)+f*solid(r)>=.5&&
         (land||a.coast&&(!solid(p)||!solid(q)||!solid(r))))
        return {b:a.b,t:station(a,x,z),y};
      // On the old one-metre passes a curved deck and a city can cover
      // all three vertices but leave a tiny enclosed gap between them.
      // Keep the existing triangle only in that gap. Never fill a skirt
      // or displace a regular hit in another overlapping pass.
      if(!a.coast&&a.size===1&&!seam&&(p>>>14)===2&&(q>>>14)===2&&(r>>>14)===2&&
         !chart.land(x,z)&&!chart.deck(x,z))seam={b:a.b,t:station(a,x,z),y};
      if(buried)lip=a.coast?coastSkirt(p,q,r,m,n,f,s>t,y):y;
    }
    if(seam)return seam;
    if(lip!==undefined)return {y:lip};
  }
  function at(x,z){
    const hit=probe(x,z);
    if(hit&&!chart.land(x,z)&&!chart.deck(x,z))return hit;
  }
  function zone(x,z){
    const hit=at(x,z);
    if(hit)return hit.t<.5?hit.b.from:hit.b.to;
  }
  function approach(x,z){
    const hit=chart.deck(x,z);
    return hit||at(x,z);
  }
  // Continue the existing tidal lock across the open pass. The curve
  // inverts station() at t=.5, so a side path, the walking check and the
  // minimap all meet the same contour. Keep the central gate on the road.
  const wards=[];
  for(const a of sheets)if(!a.coast&&a.b.pass){
    const {b,mid:m}=a,edge=chart.widthAt(b,.5)*.5;
    function crest(v){
      const k=smooth(5,27,abs(v)),u=-k*v*m.dx/(1-k+k*m.dz);
      const x=m.x+u*m.dx-v*m.dz,z=m.z+u*m.dz+v*m.dx;
      const p=probe(x,z);
      return p?.b===b?{x,z,y:p.y}:undefined;
    }
    // Align each lit seal with the road centre even when the fork is
    // half way between two height samples.
    const gates=[];
    for(const path of a.paths)for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1],[X,Z]=path[i];
      const start=station(a,x,z)-.5,end=station(a,X,Z)-.5;
      if((start>=0)===(end>=0))continue;
      const t=start/(start-end);
      gates.push((z+(Z-z)*t-m.z)*m.dx-(x+(X-x)*t-m.x)*m.dz);
    }
    const r=hypot(a.X-a.x,a.Z-a.z);
    for(const side of [-1,1]){
      const stops=gates.map(v=>v*side).filter(v=>v>edge+6).sort((a,b)=>a-b);
      let first=crest(side*edge),prev=edge;
      // Short facets around the bend, longer along the contour.
      while(prev<r){
        const gate=stops[0],branch=gate!==undefined&&abs(prev-gate+3)<.001;
        let next=prev+.5,last=crest(side*next);
        if(branch){
          next=stops.shift()+3;last=crest(side*next);
        }else if(first&&last){
          const target=min(prev+(prev<28?3:6),gate===undefined?r:gate-3);
          while(next<target){
            const v=min(target,next+.5),p=crest(side*v);
            if(!p)break;
            next=v;last=p;
          }
        }
        if(first&&last){
          const l=side>0?first:last,h=side>0?last:first;
          const span=hypot(h.x-l.x,h.z-l.z),dx=(h.z-l.z)/span,dz=(l.x-h.x)/span;
          const x=(l.x+h.x)/2,z=(l.z+h.z)/2,y=(l.y+h.y)/2;
          const left=probe(x-.8*dx,z-.8*dz),right=probe(x+.8*dx,z+.8*dz);
          const slope=((right?.y??y)-(left?.y??y))/1.6;
          wards.push({b,mid:{x,z,y},span:span+.4,dx,dz,angle:Math.atan2(dx,dz),
            slope,roll:(l.y-h.y)/span,shoulder:true,branch});
        }
        first=last;prev=next;
      }
    }
  }
  // Tree groups sit back from the roads and the old stream beds. Use the
  // same samples and original UV-mapped species on both render tiers.
  for(const a of sheets){
    const random=coastRandom(3491+a.x*17+a.z),wide=a.coast||a.size===1;
    const count=floor(a.w*a.h/(a.coast?403/(a.size*a.size):wide?356:825));
    const out=new Map(),b=a.b;
    for(let j=0;j<count;j++){
      const x0=a.x+(a.X-a.x)*random(),z0=a.z+(a.Z-a.z)*random();
      const colony=random(),n=wide?1+floor(random()*4):1;
      for(let r=0;r<n;r++){
        const x=x0+r*(random()-.5)*6,z=z0+r*(random()-.5)*6;
        const college=a.coast&&b.to==="plorant";
        const tree=wide&&colony>(college?.79:.31);
        const species=tree?(colony>.61?"pine":"grove"):"crag";
        const scale=(wide?.79:.52)+random()*(wide?.63:.39),yaw=random()*Math.PI*2;
        const radius=(tree?.46:1.36)*scale;
        if(x<a.x||x>a.X||z<a.z||z>a.Z)continue;
        const i=Math.round((x-a.x)/a.size),q=Math.round((z-a.z)/a.size),grid=decode(a),k=q*a.w+i;
        if(grid[k]>>>14!==1||track(x,z)<2.65+radius)continue;
        const d=Math.ceil((radius+.89)/a.size);
        if([k-d,k+d,k-d*a.w,k+d*a.w].some(l=>grid[l]>>>14!==1||abs(grid[l]-grid[k])>46*d*a.size))continue;
        if(out.get(key(x,z))?.some(v=>(v.x-x)**2+(v.z-z)**2<(radius+v.radius+.47)**2))continue;
        const p=probe(x,z);
        if(!p||p.b!==b||!a.coast&&abs(p.t-.5)*b.length<7)continue;
        const v={x,z,key:species,y:p.y,radius,scale,yaw,zone:null,detail:false};
        // Two maximum-size crags and their clearance fit within 5 m.
        index(out,x-5,z-5,x+5,z+5,v);verge.push(v);
        if(register)chart.addObstacle(x,z,radius);
      }
    }
  }
  const tint={guild:"#908958",port:"#ADB070",plorant:"#796586","north-ebisdo":"#607D88",
    lusgate:"#4A698E",salt:"#C09277",reed:"#A5A76D",tide:"#759B7B",wood:"#71905C",kiln:"#887A5D",
    star:"#887E9F",bell:"#A18D6A",sail:"#ADAB7A"};
  const mix=(a,b,t)=>[a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),a[2]+t*(b[2]-a[2])];
  // Between districts, carry both soils across the same terraces instead
  // of grading the whole width of a road by its distance along the route.
  // The causeways and native aprons also sample this in world metres.
  const strata={
    plorant:["#84795F","#986F97"],
    guild:["#89A366","#B6925B"],
    "north-ebisdo":["#7C9D76","#587E90"],
    lusgate:["#958053","#5079A0"]
  };
  function foothill(x,z,b,t,y,color){
    const [lo,hi]=strata[b.to];
    const fold=sin(.079*x+.043*z)+.58*cos(.125*z-.037*x)+.38*sin(.248*x-.163*z);
    const run=smooth(.04,.97,t+.376*fold*t*(1-t));
    const base=mix(color(tint[b.from]),color(tint[b.to]),run);
    const clay=smooth(-.96,.96,fold+.53*sin(.26*y+.189*z)+.34*cos(.35*x+.37*z));
    const vein=mix(color(lo),color(hi),smooth(.03,.97,run+.55*(clay-.5)));
    return mix(base,vein,(.13+.44*clay)*4*run*(1-run));
  }
  // Adjacent districts continue this exact pigment and road UV in their
  // own vertex buffers. The scenery worker supplies its own colour cache.
  function sample(x,z,b,t,y=1,edge=false,color=CoastArt.color){
    const u=min(1.605,track(x,z)/1.51)+smooth(.57,-.87,y)*.76;
    const r=.91+.073*cos(.16*x+.041*z)+.077*sin(.09*z-.073*x)+.046*sin(.51*x+.46*z);
    let grass=b.coast?color(tint[b.to]):
      b.banks&&strata[b.to]?foothill(x,z,b,t,y,color):
      mix(color(tint[b.from]),color(tint[b.to]),smooth(.04,.97,t+.071*sin(x*.046-z*.035)));
    if(b.coast){
      // Weathered rock on the upper spurs and sand in the low tidal cuts.
      // Use the same pigments when queried from the inboard city mesh.
      const wash=sin(x*.043+z*.026)+.68*cos(z*.087-x*.02)+.3*sin(.14*x-.11*z);
      grass=mix(grass,color("#A79E77"),.27*smooth(-.4,1.8,wash)+.52*smooth(3.6,.1,y));
    }
    if(edge)grass=mix(grass,color("#8F846E"),smooth(1.1,-.3,y)*.73);
    const c=mix(color("#C3AD86"),grass,smooth(.66,1.38,u));
    return [c[0]*r,c[1]*r,c[2]*r,u,x*.71+z*.68];
  }
  // The dry grid has a precise half-cell cut. Its right angles should
  // disappear into a weathered stone lip before the cliff falls into the
  // tide. Keep the original top and build only on its seaward side.
  function outcrop(g,links,anchors,size,color){
    const {vertices:v,indices:idx}=g;
    g.shoreStart=idx.length;
    const tails=new Set(links.values());
    for(const first of links.keys()){
      if(tails.has(first))continue;
      const edge=[];
      for(let k=first;k!==undefined;k=links.get(k)){
        edge.push({id:k,x:v[k*3],y:v[k*3+1],z:v[k*3+2]});
      }
      const n=edge.length,last=n-1;
      // A short, symmetric filter removes the quantisation of the survey
      // along the arc. Keep the termini fixed at their native landings.
      function fair(values,passes){
        const tmp=new Float64Array(n);
        for(let p=0;p<passes;p++){
          for(let i=1;i<last;i++)tmp[i]=.25*(values[i-1]+values[i+1])+.5*values[i];
          for(let i=1;i<last;i++)values[i]=tmp[i];
        }
        return values;
      }
      const X=fair(edge.map(p=>p.x),9),Z=fair(edge.map(p=>p.z),9);
      const Y=fair(edge.map(p=>p.y),5),reach=new Float64Array(n);
      for(let i=0;i<n;i++){
        const p=edge[i],l=max(i-2,0),h=min(i+2,last);
        const dx=X[h]-X[l],dz=Z[h]-Z[l],r=1/hypot(dx,dz);
        p.nx=dz*r;p.nz=-dx*r;
        p.wave=.57*sin(.43*X[i]+.27*Z[i])+.36*cos(.128*X[i]-.414*Z[i]);
        const clearance=(p.x-X[i])*p.nx+(p.z-Z[i])*p.nz;
        reach[i]=max(clearance+.13*size,(.39+.07*p.wave)*size);
      }
      // Carry the allowance for the tip of a stair onto its neighbours.
      for(let i=1;i<n;i++)reach[i]=max(reach[i],reach[i-1]-.045*size);
      for(let i=last-1;i>=0;i--)reach[i]=max(reach[i],reach[i+1]-.045*size);
      fair(reach,4);
      // At the inside of a tight inlet a full-width offset can double
      // back on itself. Taper only the cliff toe near these turns.
      const notch=new Float32Array(n);
      for(let i=1;i<last;i++){
        const p=edge[i-1],q=edge[i+1];
        if(p.nz*q.nx-p.nx*q.nz<=.53)continue;
        for(let j=max(0,i-8);j<=min(last,i+8);j++)
          notch[j]=max(notch[j],smooth(8,3,abs(i-j)));
      }
      function add(x,y,z,tint,u){
        const k=v.length/3;
        v.push(x,y,z);g.colors.push(...color(tint));g.uvs.push(u,.71*x+.68*z);
        return k;
      }
      for(let i=0;i<n;i++){
        const p=edge[i],x=X[i]+reach[i]*p.nx,z=Z[i]+reach[i]*p.nz;
        // Bury the lip at the native landings, where the old render mesh
        // can sit below its survey. Leave the shared dry edge untouched.
        const bury=smooth(10,2,min(i,last-i)*size),crest=Y[i]+.12+.09*p.wave;
        const y=crest+(min(Y[i],p.y)-.48-crest)*bury,fall=y+2.4;
        const run=size*(.58+.12*p.wave)*(1-.68*notch[i]);
        p.rim=add(x,y,z,"#998C70",2.18+.14*p.wave);
        p.face=add(x+p.nx*run*.29,y-min(.58,fall*.13),z+p.nz*run*.29,"#92836A",2.46);
        p.foot=add(x+p.nx*run,-2.4,z+p.nz*run,"#81796A",2.55);
      }
      // The turns of the grid and the smoothed arc are at different
      // stations. Stitch nearby pairs in order, choosing the shortest
      // outward triangles instead of folding a quad over an inside bend.
      const span=6,w=2*span+1,step=new Int8Array(n*w),cost=new Float64Array(n*w).fill(Infinity);
      cost[span]=0;
      function area(a,b,c){
        return (v[3*b+2]-v[3*a+2])*(v[3*c]-v[3*a])-(v[3*b]-v[3*a])*(v[3*c+2]-v[3*a+2]);
      }
      for(let i=0;i<n;i++)for(let j=max(0,i-span);j<=min(last,i+span);j++){
        if(!i&&!j)continue;
        const k=i*w+span+j-i,p=edge[i],b=edge[j].rim;
        const d=(p.x-v[3*b])**2+(p.z-v[3*b+2])**2;
        if(i&&j-i<span&&area(edge[i-1].id,p.id,b)>0){
          cost[k]=cost[k-w+1]+d;step[k]=1;
        }
        if(j&&i-j<span&&area(p.id,b,edge[j-1].rim)>0&&cost[k-1]+d<cost[k]){
          cost[k]=cost[k-1]+d;step[k]=2;
        }
      }
      let i=last,j=last;
      while(i||j){
        const mode=step[i*w+span+j-i],p=edge[i],b=edge[j].rim;
        if(mode===1)idx.push(edge[--i].id,p.id,b);
        else if(mode===2)idx.push(p.id,b,edge[--j].rim);
        else throw Error("Disconnected shore: "+g.name+" "+i+" / "+j);
      }
      for(let i=1;i<n;i++){
        const p=edge[i-1],q=edge[i];
        idx.push(p.rim,q.rim,q.face,p.rim,q.face,p.face,
          p.face,q.face,q.foot,p.face,q.foot,p.foot);
      }
      // Fold the two ends back under the neighbouring native tile. The
      // last dry half-edge and every row of the cliff share these faces.
      for(const k of [0,last]){
        const p=edge[k],d=anchors.get(p.id),sign=k?1:-1;
        const tx=-p.nz*sign,tz=p.nx*sign;
        const x=v[3*d]+size*.69*tx,z=v[3*d+2]+size*.69*tz;
        const base=add(x,-2.4,z,"#81796A",2.55);
        const side=(a,b,c)=>k?idx.push(b,a,c):idx.push(a,b,c);
        side(d,p.id,base);
        side(p.id,p.rim,base);
        side(p.rim,p.face,base);
        const x0=v[3*p.foot],z0=v[3*p.foot+2];
        let prev=p.foot;
        for(let j=1;j<=6;j++){
          const t=j/6,s=1-t;
          const ox=x0+size*.57*tx,oz=z0+size*.57*tz;
          const a=x0*s*s+2*ox*t*s+x*t*t,b=z0*s*s+2*oz*t*s+z*t*t;
          const next=j===6?base:add(a,-2.4,b,"#81796A",2.55);
          side(p.face,prev,next);
          prev=next;
        }
      }
    }
  }
  // At a channel the old survey falls from the grass to the bed in
  // one metre. Fit both rows to a continuous waterline in plan view.
  // Regrade only the wet half of the two low riverbanks. Dry heights,
  // pigments and the original path and stone UVs stay attached.
  function fairChannel(g,{w,b:bridge,mid:midpoint},grid,ids){
    const {vertices:v,indices:tri,uvs,colors}=g;
    const shift=new Map(),kernel=[1,8,28,56,70,56,28,8,1];
    function fit(i){
      // Separate the crest, bevel and toe. A diagonal neighbour of a
      // dry vertex lies on the bevel, not the adjacent row of the crest.
      const y=level(grid[i]);
      let dryDist=6,lo=y,hi=y;
      for(let j=-2;j<=2;j++)for(let k=-2;k<=2;k++){
        const b=grid[i+j*w+k];
        if(solid(b))dryDist=min(dryDist,k*k+j*j);
        if(b){lo=min(lo,level(b));hi=max(hi,level(b));}
      }
      if(dryDist>5||lo> -1.35||hi<.25)return;
      // First moment of a separable binomial window points landward.
      // Its total weight is 256². Invert the blurred coverage near the
      // half-cell contour, ignoring weak gradients around isolated tips.
      let f=0,dx=0,dz=0;
      for(let j=-4;j<=4;j++)for(let k=-4;k<=4;k++){
        if(!solid(grid[i+j*w+k]))continue;
        const weight=kernel[j+4]*kernel[k+4];
        f+=weight;dx+=k*weight;dz+=j*weight;
      }
      const r=hypot(dx,dz);
      if(r<6800)return;
      const d0=1-2*f/65536;
      const signed=d0*(1.8+d0*d0*(.29+.95*d0*d0));
      const target=dryDist===1?.64:dryDist===2?.96:dryDist===4?1.46:1.82;
      const offset=signed-target;
      const d=max(-.34,min(.34,offset))/r;
      if(abs(d*r)>.003)shift.set(ids[i],[dx*d,dz*d]);
    }
    function grade(i){
      const y=level(grid[i]);
      const id=ids[i],x=v[3*id],z=v[3*id+2];
      const along=abs((x-midpoint.x)*midpoint.dx+(z-midpoint.z)*midpoint.dz);
      if(along>=34)return;
      // Leave overlaps with the native terrain and high bluffs intact.
      let crest=-10,gap=25;
      for(let j=-4;j<=4;j++)for(let k=-4;k<=4;k++){
        const b=grid[i+j*w+k],dist=k*k+j*j;
        if(!b)gap=min(gap,dist);
        if((b>>>14)===1)crest=max(crest,level(b)-.13*sqrt(dist));
        if((b>>>14)===2&&dist<=9)return;
      }
      if(crest>=5)return;
      // Sample the original relief at the fitted point. The gradient
      // of the same radial kernel points inland, even around a bend.
      const move=shift.get(id)||[0,0];
      const f=smooth(34,19,along)*smooth(5,2.6,crest);
      let sum=0,weight=0,gx=0,gz=0;
      for(let j=-3;j<=3;j++)for(let k=-3;k<=3;k++){
        const b=grid[i+j*w+k],d=(j-move[1])**2+(k-move[0])**2;
        const q=max(0,1-d/12),wt=q*q*q;
        const depth=b?level(b)+2.4:0;
        sum+=wt*depth;weight+=wt;
        gx+=q*q*(k-move[0])*depth;
        gz+=q*q*(j-move[1])*depth;
      }
      const mean=sum/weight-2.4;
      const h=mean-.18*smooth(-2.2,.36,mean);
      // Keep the outermost row submerged, and limit any rise in
      // the bed so that a low tide cannot expose a second shoreline.
      const outer=gap<=2?min(-1.86,y):min(h,y+.07+1.3*smooth(-1.78,-.45,y));
      move[2]=f*(outer-y);
      // Leave more room for water in the narrow mill race.
      const reach=bridge.to==="guild" ? .32 : .72;
      const r=hypot(gx,gz),width=reach*f*smooth(0,8,r)*smooth(0,5,gap);
      const advance=width*(.48+.52*smooth(1.5,-1.8,y))/max(r,.01);
      move[3]=-advance*gx;move[4]=-advance*gz;
      shift.set(id,move);
    }
    const low=bridge.to==="north-ebisdo"||bridge.to==="guild";
    for(let i=4*w;i<grid.length-4*w;i++){
      if(grid[i]>>>14!==3||i%w<4||i%w>=w-4)continue;
      fit(i);
      if(low)grade(i);
    }
    if(!shift.size)return;
    // Split along probe's dry half-plane BEFORE moving any wet corner.
    // Both halves share the same interpolated position, colour and UV.
    const count=tri.length,mid=new Map(),dry=new Uint8Array(v.length/3);
    for(let i=0;i<grid.length;i++)if(solid(grid[i]))dry[ids[i]]=1;
    const edgeKey=(a,b)=>min(a,b)*dry.length+max(a,b);
    function half(a,b){
      const key=edgeKey(a,b);
      if(mid.has(key))return mid.get(key);
      const id=v.length/3;
      for(const data of [v,colors,uvs]){
        const n=data===uvs?2:3;
        for(let i=0;i<n;i++)data.push((data[n*a+i]+data[n*b+i])*.5);
      }
      mid.set(key,id);return id;
    }
    const untouched=[];
    for(let i=0;i<count;i+=3){
      let a=tri[i],b=tri[i+1],c=tri[i+2];
      if(dry[a]===dry[b]&&dry[a]===dry[c])continue;
      if(!shift.has(a)&&!shift.has(b)&&!shift.has(c)){untouched.push(i);continue;}
      if(dry[a]===dry[b])[a,b,c]=[c,a,b];
      else if(dry[a]===dry[c])[a,b,c]=[b,c,a];
      const p=half(a,b),q=half(a,c);
      tri[i]=a;tri[i+1]=p;tri[i+2]=q;
      if(dry[a]&&v[3*b+1]>v[3*c+1])tri.push(p,b,q,q,b,c);
      else tri.push(p,b,c,p,c,q);
    }
    // Continue a split across an unmoved neighbour, without extending
    // the fitted bank or leaving a T-junction in the rendered surface.
    for(const i of untouched){
      let a=tri[i],b=tri[i+1],c=tri[i+2];
      if(dry[a]===dry[b])[a,b,c]=[c,a,b];
      else if(dry[a]===dry[c])[a,b,c]=[b,c,a];
      const p=mid.get(edgeKey(a,b)),q=mid.get(edgeKey(a,c));
      if(p===undefined&&q===undefined)continue;
      tri[i]=a;tri[i+1]=p??b;tri[i+2]=q??c;
      if(p!==undefined)tri.push(p,b,c);
      if(q!==undefined)tri.push(p??b,c,q);
    }
    for(const [i,[dx,dz]] of shift){v[3*i]+=dx;v[3*i+2]+=dz;}
    // The survey's fixed diagonal can drop from a grass corner straight
    // to the riverbed. Where two crest samples straddle that diagonal,
    // join the crest pair instead, only on the seaward side of the cut.
    function area(a,b,c){
      return (v[3*b+2]-v[3*a+2])*(v[3*c]-v[3*a])-(v[3*b]-v[3*a])*(v[3*c+2]-v[3*a+2]);
    }
    const edges=new Map();
    // Resolve the new crest edges before inspecting the lower wall.
    for(let h=0;h<tri.length;h+=3){
      const i=(count+h)%tri.length;
      if(dry[tri[i]]||dry[tri[i+1]]||dry[tri[i+2]])continue;
      if(!shift.has(tri[i])&&!shift.has(tri[i+1])&&!shift.has(tri[i+2]))continue;
      for(let j=0;j<3;j++){
        const a=tri[i+j],b=tri[i+(j+1)%3];
        if(abs(v[a*3+1]-v[b*3+1])<.5)continue;
        const k=min(a,b)*v.length+max(a,b),p=edges.get(k);
        if(p===undefined){edges.set(k,i);continue;}
        const c=tri[i+(j+2)%3],d=tri[p]+tri[p+1]+tri[p+2]-a-b;
        if((tri[p]!==a&&tri[p+1]!==a&&tri[p+2]!==a)||(tri[p]!==b&&tri[p+1]!==b&&tri[p+2]!==b))continue;
        if((c>=dry.length||d>=dry.length)&&min(a,b)<dry.length)continue;
        if(abs(v[c*3+1]-v[d*3+1])+.2>=abs(v[a*3+1]-v[b*3+1]))continue;
        if(area(a,d,c)<.012||area(b,c,d)<.012)continue;
        tri[i]=a;tri[i+1]=d;tri[i+2]=c;
        tri[p]=b;tri[p+1]=c;tri[p+2]=d;
        break;
      }
    }
    // Finish the slope after choosing diagonals from the surveyed
    // heights. The split vertices on the walkable boundary stay fixed.
    if(low)for(const [i,[,,dy,x,z]] of shift)if(dy!==undefined){
      v[3*i+1]+=dy;v[3*i]+=x;v[3*i+2]+=z;
    }
    closeChannelEnds(g,dry);
  }
  // At the mouths of the tidal channels the sloped outer apron and the
  // steep river wall end at different rows. Close only exposed runs of
  // skirt edges that start AND finish underwater. Never join opposite
  // banks or extend a dry triangle into the channel.
  function closeChannelEnds(g,dry){
    const {vertices:v,indices:t,colors,uvs}=g,n=dry.length;
    const edges=new Map(),water=-1.58;
    for(let i=0;i<t.length;i+=3){
      const a=t[i],b=t[i+1],c=t[i+2];
      if(dry[a]&&dry[b]&&dry[c])continue;
      for(let k=0;k<3;k++){
        const p=t[i+k],q=t[i+(k+1)%3];
        if(dry[p]!==0||dry[q]!==0||max(v[3*p+1],v[3*q+1])<=water)continue;
        if(!edges.delete(q*n+p))edges.set(p*n+q,[p,q]);
      }
    }
    const next=new Map(edges.values());
    g.channelWallStart=t.length;
    for(const first of next.keys()){
      if(v[first*3+1]>water)continue;
      const run=[first];
      for(let j=first;next.has(j)&&run.length<=next.size;){
        j=next.get(j);run.push(j);
        if(v[3*j+1]<=water)break;
      }
      if(v[3*run.at(-1)+1]>water)continue;
      // Drop the existing rim vertically. Reuse the original edge in
      // reverse winding and share a single toe at each interior corner.
      let a=first,bottom=a;
      for(let i=1;i<run.length;i++){
        const b=run[i],toe=i===run.length-1?b:v.length/3;
        if(toe!==b){
          v.push(v[3*b],-2.4,v[3*b+2]);
          colors.push(colors[3*b],colors[3*b+1],colors[3*b+2]);
          uvs.push(uvs[2*b],uvs[2*b+1]);
        }
        if(a!==bottom)t.push(b,a,bottom);
        if(b!==toe)t.push(b,bottom,toe);
        a=b;bottom=toe;
      }
    }
  }
  function draw(take,props,color){
    props.push(...verge);
    for(const a of sheets){
      const {w,h,size,b}=a,grid=decode(a);
      const g=Object.assign(take(null,"structure",a.name+" / foothills"),{shoal:true,upland:true,indices:[],uvs:[]});
      const ids=new Int32Array(grid.length).fill(-1);
      // Shared vertices keep the normal continuous from soil to stone.
      const cuts=new Map(),links=new Map(),anchors=new Map();
      function cut(i,k){
        const key=min(i,k)*3+(abs(i-k)===1?0:abs(i-k)===w?1:2);
        if(cuts.has(key))return cuts.get(key);
        const x=a.x+((i%w)+(k%w))*size*.5,z=a.z+(floor(i/w)+floor(k/w))*size*.5;
        const y=(level(grid[i])+level(grid[k]))*.5;
        const c=sample(x,z,b,1,y,false,color);
        const j=g.vertices.length/3;
        g.vertices.push(x,y,z);g.colors.push(c[0],c[1],c[2]);
        g.uvs.push(1.85,c[4]);cuts.set(key,j);
        anchors.set(j,ids[solid(grid[i])?i:k]);
        return j;
      }
      function face(i,j,k){
        const l=solid(grid[i]),m=solid(grid[j]),n=solid(grid[k]);
        if(l&&m&&n){g.indices.push(ids[i],ids[j],ids[k]);return;}
        if(!l&&!m&&!n)return;
        // Cyclically rotate so the first corner is wet and the last dry.
        if(!m&&l){const tmp=i;i=j;j=k;k=tmp;}
        else if(!n&&m){const tmp=k;k=j;j=i;i=tmp;}
        const p=ids[i],q=ids[j],r=ids[k],end=cut(i,k);
        if(solid(grid[j])){
          const start=cut(i,j);
          g.indices.push(start,q,r,start,r,end);links.set(start,end);
        }else{
          const start=cut(j,k);
          g.indices.push(start,r,end);links.set(start,end);
        }
      }
      for(let j=0;j<grid.length;j++){
        const height=grid[j];
        if(!height)continue;
        const x=a.x+j%w*size,z=a.z+floor(j/w)*size,t=station(a,x,z);
        const y=a.coast&&!solid(height)?-2.4:level(height);
        const c=sample(x,z,b,t,y,height>>>14===3,color);
        if((height>>>14)===3){
          // Expose cut strata on a cliff, not the grass at the top.
          const slope=max(...[j-1,j+1,j+w,j-w].map(i=>grid[i]?abs(level(grid[i])-y)/size:0));
          const face=smooth(.47,1.6,slope),stone=color("#88816E");
          for(let k=0;k<3;k++)c[k]+=(stone[k]-c[k])*.68*face;
          c[3]=max(c[3],1.56+face*.87);
        }
        ids[j]=g.vertices.length/3;
        g.vertices.push(x,y,z);g.colors.push(c[0],c[1],c[2]);g.uvs.push(c[3],c[4]);
        if(j<w||j%w===0)continue;
        const l=ids[j-w-1],m=ids[j-1],n=ids[j-w],k=ids[j];
        if(l<0)continue;
        if(a.coast){
          if(m>=0)face(j-w-1,j-1,j);
          if(n>=0)face(j-w-1,j,j-w);
          continue;
        }
        if(m>=0)g.indices.push(l,m,k);
        if(n>=0)g.indices.push(l,k,n);
      }
      if(a.coast)outcrop(g,links,anchors,size,color);
      else if(size===1&&!b.pass)fairChannel(g,a,grid,ids);
      const random=coastRandom(17245+a.z);
      for(let j=0;j<grid.length/(a.coast?47/(size*size):29);j++){
        const i=floor(random()*grid.length);
        if(grid[i]>>>14!==1)continue;
        const x=a.x+i%w*size,z=a.z+floor(i/w)*size;
        if(track(x,z)<1.43)continue;
        props.push({x,z,y:level(grid[i])-.037,key:"thrift",scale:.52+random()*.67,
          yaw:random()*Math.PI*2,detail:true,zone:null});
      }
    }
  }
  return {at,zone,probe,approach,near,paths,track,verge,wards,sample,draw,coastBoxes};
}
