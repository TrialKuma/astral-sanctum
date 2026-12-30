"use strict";
// Terrain and roads use the same metre coordinates as movement and the atlas.
function makeCoastArt(){
  const TAU=Math.PI*2;
  const palette=new Map();
  // Course widths measured from the compass rose. Shared by the worker,
  // static stonework and foliage so grass never grows through the plaza.
  const courses=[.176,.31,.19,.427,.458,.44,.42,.45,.44,.24,.176,.43];
  const plaza={radius:courses.reduce((sum,w)=>sum+w,Coast.spring.radius+.022),bed:.19,top:.207,apron:10};
  const fromCamp=(x,z)=>Math.hypot(x-Coast.warps.port[0],z-Coast.warps.port[1]);
  // Both grass passes and the extra quay stones must clear the whole
  // house and porch, including walls hidden by the cutaway camera.
  const cottages=Coast.layout?.port?.landmarks?.filter(p=>p.footprint)||[];
  function onFrontage(x,z,margin){
    for(const p of cottages){
      const dx=x-p.x,dz=z-p.z;
      if(Math.abs(dx)>7+margin||Math.abs(dz)>7+margin)continue;
      const {w,d,c,s,apron}=p.footprint,u=Math.abs(c*dx-s*dz),v=s*dx+c*dz;
      if(u<w+.43+margin&&v> -d-.08-margin&&v<apron+.08+margin)return true;
    }
    return false;
  }
  let entrances;
  function onPaving(x,z,margin=0){
    if(!globalThis.Grande)return false;
    if(onFrontage(x,z,margin))return true;
    const distance=fromCamp(x,z);
    if(distance<plaza.radius+margin)return true;
    if(distance>plaza.apron+margin)return false;
    // Keep blades clear of the five paved approaches as well as the disc.
    // Compute their centre lines once, only in scenes with vegetation.
    entrances??=Coast.paths(Coast.byId.get("port"))
      .flatMap(line=>line.slice(1).map((b,j)=>[line[j],b]))
      .filter(([a,b])=>coastSegmentDistance(...Coast.warps.port,a,b)<plaza.apron);
    return entrances.some(([a,b])=>coastSegmentDistance(x,z,a,b)<1.7+margin);
  }
  // The route order separates crossing dirt tracks. At the square every
  // entrance slopes into the same shallow socket below the stone rim.
  function roadLift(id,distance=Infinity){
    const lift=.125+id*.005;
    if(distance>=plaza.apron+1)return lift;
    const t=Math.max(0,(distance-plaza.radius-1)/(plaza.apron-plaza.radius));
    return .13+(lift-.13)*t*t*(3-2*t);
  }
  function color(hex){
    if(!palette.has(hex)){
      const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      palette.set(hex,rgb);
    }
    return palette.get(hex);
  }
  const rng=coastRandom;
  const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), scale=(a,k)=>a.map(x=>x*k);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>scale(a,1/(Math.hypot(...a)||1));
  const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
  function batch(name){return {name,vertices:[],colors:[]};}
  function tri(g,a,b,c,col,light=1){
    g.vertices.push(...a,...b,...c);
    const [r,v,s]=typeof col==="string"?color(col):col;
    for(let k=0;k<3;k++)g.colors.push(r*light,v*light,s*light);
  }
  function quad(g,a,b,c,d,col,light=1){tri(g,a,b,c,col,light);tri(g,a,c,d,col,light);}
  function pole(g,a,b,r0,r1,col,n=8,angle=0){
    const dir=unit(sub(b,a)),u=unit(cross(dir,Math.abs(dir[1])>.94?[0,0,1]:[0,1,0])),v=cross(u,dir);
    const ring=(o,r,i)=>add(o,add(scale(u,r*Math.cos(angle+i*TAU/n)),scale(v,r*Math.sin(angle+i*TAU/n))));
    for(let j=0;j<n;j++){
      const A=ring(a,r0,j),B=ring(b,r1,j),C=ring(b,r1,j+1),D=ring(a,r0,j+1);
      if(r1>.001)quad(g,A,B,C,D,col);else tri(g,A,b,D,col);
      if(r1>.001)tri(g,b,C,B,col);if(r0>.001)tri(g,a,A,D,col);
    }
  }
  function column(g,x,y,z,r0,r1,h,col,n=12){pole(g,[x,y,z],[x,y+h,z],r0,r1,col,n);}
  function box(g,x,y,z,w,h,d,col,yaw=0){
    const p=(a,b,c)=>[x+a*w*Math.cos(yaw)-c*d*Math.sin(yaw),y+b*h,z+a*w*Math.sin(yaw)+c*d*Math.cos(yaw)];
    const lo=[p(-.5,0,-.5),p(.5,0,-.5),p(.5,0,.5),p(-.5,0,.5)];
    const hi=[p(-.5,1,-.5),p(.5,1,-.5),p(.5,1,.5),p(-.5,1,.5)];
    for(let j=0;j<4;j++){let k=(j+1)%4;quad(g,lo[j],hi[j],hi[k],lo[k],col);}
    quad(g,hi[0],hi[3],hi[2],hi[1],col);quad(g,lo[0],lo[1],lo[2],lo[3],col);
  }
  function stone(g,x,y,z,w,h,d,col,seed=1){
    const r=rng(seed|0),a0=r()*TAU,n=7,rows=[];
    for(const [v,k] of [[0,.78],[.25,1],[.72,.89],[1,.54]]){
      rows.push(Array.from({length:n},(_,i)=>{const a=a0+i*TAU/n,t=.86+.22*r();return [x+Math.cos(a)*w*k*t,y+h*v,z+Math.sin(a)*d*k*t];}));
    }
    for(let l=0;l<3;l++)for(let i=0;i<n;i++){
      const j=(i+1)%n;quad(g,rows[l][i],rows[l+1][i],rows[l+1][j],rows[l][j],col,.88+.16*r());
    }
    for(let i=0;i<n;i++)tri(g,rows[3][i], [x,y+h*1.04,z],rows[3][(i+1)%n],col);
  }
  const terrainColors = {
    guild:["#93796c","#8c786f","#564657"],
    port:["#83A979","#B6BC82","#648D69"], reed:["#8FA970","#BCBD7F","#67936D"],
    wood:["#628861","#95A16D","#396F60"], salt:["#D6A98F","#E8BC9F","#AF837A"],
    sail:["#ACB275","#D6C388","#82A27C"], tide:["#7AB1A3","#AAC1A2","#58978D"],
    bell:["#A98B6C","#C0A483","#988069"], kiln:["#9F8867","#B8A07A","#8A7967"],
    star:["#9392A6","#B4AABA","#7D8498"]
  };
  const stoneCols=["#9B9883","#B5A890","#BFB297","#A3A08A","#CDC0A1"];
  function paintedFace(g,a,b,c,ca,cb,cc) {
    g.vertices.push(...a,...b,...c); g.colors.push(...ca,...cb,...cc);
  }
  function landscape(separateSigns=false) {
    const groups=[],props=[],guides=[];
    function take(zone,kind,name) {
      const g=batch(name);g.zone=zone;g.kind=kind;groups.push(g);return g;
    }
    const bounds=Coast.bounds,sea=take(null,"water","Offshore water");
    // Cover the full ±928 m guild relief, including its submerged corners.
    const pad=Coast.islands.some(i=>i.survey)?520:340;
    const x0=bounds.minX-340,x1=bounds.maxX+340,z0=bounds.minZ-pad,z1=bounds.maxZ+pad;
    quad(sea,[x0,-1.58,z0],[x0,-1.58,z1],[x1,-1.58,z1],[x1,-1.58,z0],"#275762");
    // A single bathymetry mesh blends adjacent island shelves in the channels.
    const depths=[[.99,"#CCD6B6"],[1.045,"#B9D9C0"],[1.10,"#91CABA"],[1.17,"#6EB4A9"],[1.30,"#448E93"],[1.55,"#306E79"],[1.74,"#275762"]].map(([r,c])=>[r,color(c)]);
    const cell=globalThis.Grande?5:3,cols=Math.ceil((bounds.maxX-bounds.minX+112)/cell)+1,rows=Math.ceil((bounds.maxZ-bounds.minZ+112)/cell)+1;
    // Locate the shallows from dry land, including the narrow northern
    // inlet and the new headlands. The bounding ellipses of the streamed
    // scenes have no geographical meaning and must not leave glowing rings.
    const tide=new Float32Array(cols*rows).fill(1e4);
    const shoals=Coast.islands.filter(i=>i.survey||i.id==="guild");
    function coastal(x,z){
      if(Coast.uplands?.probe(x,z))return true;
      for(const i of shoals){
        const a=(x-i.x)/i.rx,b=(z-i.z)/i.rz;
        if(Math.abs(a)>1||Math.abs(b)>1)continue;
        if(i.shoreGrid){
          const n=Math.round(Math.sqrt(i.shoreGrid.length))-1;
          if(i.shoreGrid[Math.round((b+1)*n/2)*(n+1)+Math.round((a+1)*n/2)])return true;
        }else if(a*a+b*b<(i.id==="lusgate"?.92:.984))return true;
      }
      return false;
    }
    if(shoals.length)for(let k=0;k<tide.length;k++){
      const x=k%cols,z=Math.floor(k/cols),diag=Math.SQRT2;
      tide[k]=coastal(bounds.minX-56+x*cell,bounds.minZ-56+z*cell)?0:Math.min(
        x?tide[k-1]+1:1e4,z?tide[k-cols]+1:1e4,x&&z?tide[k-cols-1]+diag:1e4,
        z&&x+1<cols?tide[k-cols+1]+diag:1e4);
    }
    if(shoals.length)for(let k=tide.length-1;k>=0;k--){
      const x=k%cols,z=k<tide.length-cols,diag=Math.SQRT2;
      tide[k]=Math.min(tide[k],x+1<cols?tide[k+1]+1:1e4,z?tide[k+cols]+1:1e4,
        x&&z?tide[k+cols-1]+diag:1e4,z&&x+1<cols?tide[k+cols+1]+diag:1e4);
    }
    const islands=Coast.islands.filter(i=>!i.survey&&i.id!=="guild");
    const shelfColors=[];
    for(let iz=0;iz<rows;iz++)for(let ix=0;ix<cols;ix++){
      const x=bounds.minX-56+ix*cell,z=bounds.minZ-56+iz*cell;
      const distance=tide[iz*cols+ix]*cell;
      const chop=Math.sin(x*.047+z*.022)+.72*Math.sin(z*.101-x*.007);
      let d=Math.min(1.75,1.19+distance*(.009+.0017*chop)+.016*chop);
      for(const i of islands){
        if(Math.abs(x-i.x)<i.rx*2.2&&Math.abs(z-i.z)<i.rz*2.2)d=Math.min(d,Coast.norm(i,x,z));
      }
      const j=depths.findIndex(([r])=>d<=r);
      let c=j<0?depths.at(-1)[1]:depths[0][1];
      if(j>0){const [a,lo]=depths[j-1],[b,hi]=depths[j];c=mix(lo,hi,(d-a)/(b-a));}
      const edge=Math.min(ix,iz,cols-1-ix,rows-1-iz);
      shelfColors.push(edge<8?mix(depths.at(-1)[1],c,edge/8):c);
    }
    for(let iz=0;iz<rows-1;iz+=18)for(let ix=0;ix<cols-1;ix+=18){
      const shelf=take(null,"water","Tidal shelf"),w=Math.min(19,cols-ix),h=Math.min(19,rows-iz);
      shelf.indices=[];
      for(let z=0;z<h;z++)for(let x=0;x<w;x++){
        shelf.vertices.push(bounds.minX-56+(ix+x)*cell,-1.49,bounds.minZ-56+(iz+z)*cell);
        shelf.colors.push(...shelfColors[(iz+z)*cols+ix+x]);
        if(x&&z){const k=z*w+x;shelf.indices.push(k-w-1,k-1,k,k-w-1,k,k-w);}
      }
    }
    function ground(i) {
      const land=take(i.id,"ground",i.name+" / ground");
      const foam=take(i.id,"foam",i.name+" / surf");
      const rings=[],basins=!!Coast.pools[i.id],n=basins?224:144,steps=basins?51:32,tones=terrainColors[i.id].map(color);
      const levels=[.001,...Array.from({length:steps},(_,k)=>(k+1)/steps),1.013,1.024,1.039,1.055];
      for(const r of levels) {
        const ring=[];
        for(let k=0;k<n;k++){
          const a=k*TAU/n,[x,z]=Coast.outline(i,a,r);
          const h=r<=1?Coast.height(i,x,z):r===1.013?.31:r===1.024?-.15:r===1.039?-.79:-1.58;
          const patch=.5+.24*Math.sin(x*.16+z*.075)+.21*Math.cos(z*.23-x*.08)+.10*Math.sin(x*.51+z*.34);
          let hue=mix(tones[2],tones[1],Math.min(1,Math.max(0,patch)));
          if(i.id==="port"){
            const s=globalThis.Grande ? .5 : 1,u=(x-i.x)*s,v=(z-i.z)*s;
            const wash=(cx,cz,w,h)=>Math.max(0,1-((u-cx)/w)**2-((v-cz)/h)**2);
            hue=mix(hue,color("#DCCD98"),Math.min(.95,1.55*wash(7,4,81,29)));
            hue=mix(hue,color("#99846C"),Math.min(.95,1.6*wash(-45,-23,48,36)));
            hue=mix(hue,color("#76B65B"),.53*wash(8,52,31,21));
            hue=mix(hue,color("#92B099"),Math.min(1,1.4*wash(9,-50,44,26)));
          }
          if(i.id==="bell"){
            const q=Coast.quarry(x,z);
            if(q<1.18)hue=mix(color(q<.41?"#71817E":q<.76?"#95978A":"#B39577"),hue,Math.min(1,Math.max(.10,(q-.95)*4)));
          }
          if(r>.84)hue=mix(hue,color("#D6BC8C"),Math.min(1,(r-.84)*5.8));
          if(r>1)hue=color(r<1.024?"#D8C39F":r<1.039?"#A99478":i.rock);
          if(r>.88&&Coast.uplands){
            const [u,v]=Coast.outline(i,a,1.008),p=Coast.uplands.probe(u,v);
            if(p){
              const tint=Coast.uplands.sample(x,z,p.b,p.t,h,false,color);
              hue=mix(hue,tint,Math.min(1,(r-.88)*9.5));
            }
          }
          ring.push({v:[x,h,z],c:hue.map(v=>v*(.98+.026*Math.sin(x*.42+z*.27)+.017*Math.cos(z*.81-x*.19)))});
        }
        rings.push(ring);
      }
      land.indices=[];
      for(let j=0;j<rings.length;j++)for(let k=0;k<n;k++){
        const {v,c}=rings[j][k];land.vertices.push(...v);land.colors.push(...c);
        if(j){const a=(j-1)*n+k,b=(j-1)*n+(k+1)%n;land.indices.push(a,b,b+n,a,b+n,a+n);}
      }
      const center=land.vertices.length/3;
      land.vertices.push(i.x,Coast.height(i,i.x,i.z),i.z);land.colors.push(...tones[0]);
      for(let k=0;k<n;k++){
        land.indices.push(center,(k+1)%n,k);
      }
      function shelf(radius,k,y) {const p=Coast.outline(i,k*TAU/n,radius);return [p[0],y,p[1]];}
      for(let k=0;k<n;k++)for(const [band,offset] of [[.0,0],[.027,9]]) {
        if(Math.sin((k+offset)*.39+i.seed)<-.24)continue;
        const r=1.051+band+.006*Math.sin(k*.4+i.seed);
        // A covered port shore is now inland. Its old surf strip can
        // peek through the new channel as a detached white rectangle.
        if(i.id==="port"&&Coast.uplands){
          const [x,z]=Coast.outline(i,(k+.5)*TAU/n,1.008);
          const bank=Coast.uplands.probe(x,z)?.b;
          if(bank?.from==="port"&&bank.banks&&bank.to==="guild")continue;
        }
        quad(foam,shelf(r,k,-1.415),shelf(r,k+1,-1.415),shelf(r+.0039,k+1,-1.415),shelf(r+.006,k,-1.415),"#D9ECD5");
      }
      return land;
    }
    // Project the submerged terrain triangles onto the original water plane.
    // Signed depth interpolates to zero at the visible bank, including across
    // coarse diagonals. This leaves the survey and every land vertex intact.
    function pond(i,land,basin,foundations){
      const patch=take(i.id,"pond","Inshore pool"),level=.76;
      const [ox,oz,rx,rz]=basin,x=i.x+ox,z=i.z+oz,span=1.5*Math.hypot(rx,rz);
      const {vertices,indices}=land,n=vertices.length/3;
      const wet=new Map(),tint=color(i.id==="salt"?"#A6676C":"#105C69");
      land.bank??=new Uint8Array(n);
      patch.indices=[];patch.uvs=[];
      for(let j=0;j<n;j++){
        const X=vertices[3*j],Z=vertices[3*j+2];
        if(Math.abs(X-x)>span||Math.abs(Z-z)>span)continue;
        const radius=Coast.basin(i,basin,X,Z);
        if(radius<1.45)land.bank[j]=Math.max(land.bank[j],Math.min(1,(1.45-radius)/.22)*255);
        if(radius<1.18&&vertices[3*j+1]<level)wet.set(j,radius);
      }
      const mapped=new Map();
      function index(j){
        if(mapped.has(j))return mapped.get(j);
        const k=mapped.size,X=vertices[3*j],Z=vertices[3*j+2];
        patch.vertices.push(X,level,Z);patch.colors.push(...tint);
        patch.uvs.push(level-vertices[3*j+1],wet.get(j)??Coast.basin(i,basin,X,Z));
        mapped.set(j,k);return k;
      }
      for(let j=0;j<indices.length;j+=3){
        const a=indices[j],b=indices[j+1],c=indices[j+2];
        if(wet.has(a)||wet.has(b)||wet.has(c))patch.indices.push(index(a),index(b),index(c));
      }
      if(i.id!=="salt")shingle(patch,foundations,rng(817+x*23+z*59));
    }
    // Small groups of bank stones sit on the actual contour, some partly
    // submerged. They share the static footings batch and never enter the
    // walking-surface index or the prop-placement random stream.
    function shingle({vertices,indices,uvs},g,random){
      const tones=["#978774","#827D6C","#A89C80","#686B60","#88776B"];
      for(let j=0;j<indices.length;j+=3){
        const depth=random()*.46-.14,line=[];
        for(let k=0;k<3;k++){
          const a=indices[j+k],b=indices[j+(k+1)%3],da=uvs[2*a],db=uvs[2*b];
          if((da>depth)===(db>depth))continue;
          const t=(depth-da)/(db-da);
          line.push([vertices[3*a]+t*(vertices[3*b]-vertices[3*a]),vertices[3*a+1]-depth,
            vertices[3*a+2]+t*(vertices[3*b+2]-vertices[3*a+2])]);
        }
        if(line.length<2)continue;
        const [a,b]=line,len=Math.hypot(a[0]-b[0],a[2]-b[2]);
        if(random()>Math.min(.85,len*.58))continue;
        const count=Math.min(4,Math.ceil(len*2.8*random()));
        for(let k=0;k<count;k++){
          const point=mix(a,b,(k+.2+random()*.6)/count);
          const v=indices[j+Math.floor(random()*3)],target=[vertices[3*v],vertices[3*v+1]-uvs[v*2],vertices[3*v+2]];
          const [x,y,z]=mix(point,target,random()*.31);
          const size=.052+random()**2*.255,tint=tones[Math.floor(random()*tones.length)],phase=random()*TAU;
          const ring=[],cap=[x+size*.06,y+size*.56,z-size*.09];
          for(let q=0;q<6;q++){
            const angle=phase+(q+random()*.36)*TAU/6,r=size*(.73+random()*.46);
            ring.push([x+r*Math.cos(angle),y+size*(.13+random()*.23),z+r*.78*Math.sin(angle)]);
          }
          const foot=size>.12&&ring.map(([u,,v])=>[x+.86*(u-x),y-size*.81,z+.86*(v-z)]);
          for(let q=0;q<6;q++){
            const next=(q+1)%6,A=ring[q],B=ring[next];
            tri(g,A,cap,B,tint,.91+random()*.13);
            if(foot)quad(g,A,B,foot[next],foot[q],tint,.74);
            else tri(g,A,B,[x,y-size*.89,z],tint,.69);
          }
        }
      }
    }
    // The clock and floor share a compass rose. The masonry follows the height field.
    function harbourSquare(i,ground,props,place,nearRoad,nearSite) {
      const random=CoastArt.rng(1375);
      const buildings=props.filter(p=>p.zone===i.id&&p.model);
      const [cx,cz]=Coast.warps.port;
      const polar=(r,a,h)=>{
        const x=cx+r*Math.cos(a),z=cz+r*Math.sin(a);
        return [x,Coast.height(i,x,z)+h,z];
      };
      // A continuous bed is both the grout visible through the joints and
      // the walk surface sampled by boots, the forge and the waypoint.
      const rim=Coast.spring.radius,edge=globalThis.Grande?plaza.radius:rim;
      const bands=[[1.6,1.68,"#F0C063"],[1.68,2.17],
        [2.17,2.25,"#4B8078"],[2.25,Coast.spring.radius,"#F4D07D"]];
      const centre=polar(0,0,plaza.top);
      for(let j=0;j<96;j++){
        const a=j*TAU/96,b=(j+1)*TAU/96;
        tri(ground,centre,polar(1.6,b,plaza.top),polar(1.6,a,plaza.top),"#275862");
        for(const [inside,outside,c] of bands){
          quad(ground,polar(inside,a,plaza.top),polar(inside,b,plaza.top),
            polar(outside,b,plaza.top),polar(outside,a,plaza.top),c||stoneCols[Math.floor(j/3)%stoneCols.length]);
        }
        if(edge>rim){
          quad(ground,polar(rim,a,plaza.top),polar(rim,b,plaza.top),
            polar(rim,b,plaza.bed),polar(rim,a,plaza.bed),"#A78341");
          for(let r=rim;r<edge;r+=1.05){
            const next=Math.min(edge,r+1.05);
            quad(ground,polar(r,a,plaza.bed),polar(r,b,plaza.bed),
              polar(next,b,plaza.bed),polar(next,a,plaza.bed),"#90745C");
          }
          quad(ground,polar(edge,a,plaza.bed),polar(edge,b,plaza.bed),
            polar(edge,b,-.04),polar(edge,a,-.04),"#957962");
        }
      }
      for(let k=0;k<8;k++){
        const a=k*TAU/8,b=k%2!==0;
        const level=plaza.top+.02,tip=polar(b?1.79:2.15,a,level),foot=polar(.49,a,level);
        tri(ground,foot,polar(1,a+.288,level),tip,b?"#A3D3BF":"#FFE392");
        tri(ground,tip,polar(1,a-.288,level),foot,b?"#669B99":"#CD8641");
      }

      // Keep the two prey silhouettes and the middle of the road clear.
      for(let j=0;j<178;j++){
        const x=cx+(random()-.5)*49,z=cz+(random()-.6)*30;
        if(fromCamp(x,z)<(globalThis.Grande?edge+.83:3.4)||nearRoad(x,z,1.73)||nearSite(x,z,2.63))continue;
        if(onFrontage(x,z,1.42)||buildings.some(p=>Math.hypot(p.x-x,p.z-z)<2.82))continue;
        const h=Coast.height(i,x,z);
        if(j%4===0)stone(ground,x,h-.089,z,.20+random()*.28,.17+random()*.21,.24+random()*.14,stoneCols[j%5],j+54);
        if(j%3!==0)place("thrift",x,z,random()*TAU,.71+random()*.84,h-.014,true);
        for(let k=0;k<7;k++){
          const dx=x+(random()-.5)*1.68,dz=z+(random()-.5)*.92,y=Coast.height(i,dx,dz)-.03;
          const w=.025+random()*.024,bend=.18*random(),height=.15+random()*.186;
          if(onPaving(dx,dz,.22))continue;
          const start=[dx-w,y,dz],end=[dx+w,y,dz];
          const left=[dx+bend*.24-w*.66,y+.62*height,dz+.03],right=[left[0]+w*1.32,left[1],left[2]];
          quad(ground,start,left,right,end,"#8a934c");
          tri(ground,left,[dx+bend,y+height,dz+.12],right,["#bdcc73","#d6d385","#9bc464","#b5c95c"][k%4]);
        }
      }
    }

    function insetPavers(g,i,x,z,ux,uz,lift,j) {
      const dist=fromCamp(x,z);
      if(dist<(globalThis.Grande?plaza.apron+.5:3.06)||dist>22)return;
      const random=CoastArt.rng(j*971+183);
      const p=(along,across)=>{
        const X=x+ux*along-uz*across,Z=z+uz*along+ux*across;
        return [X,Coast.height(i,X,Z)+lift+.024,Z];
      };
      for(const side of [-1,1]){
        const a=1.10*side,b=(1.32+random()*.067)*side;
        if(random()>.076*(dist-10))quad(g,p(-.43,a),p(-.41,b),p(.43,b),p(.46,a),stoneCols[j%5]);
      }
      for(let k=0;k<3;k++){
        if(random()<dist*.038)continue;
        const s=(k-1)*.64+(random()-.5)*.21,along=(random()-.5)*.34;
        const w=.213+.096*random(),d=.18+.104*random();
        const c=["#DEBF94","#BFA681","#DDBA8C","#D1B791","#D7BE96"][Math.floor(random()*5)];
        quad(g,p(along-d,s-w+.02),p(along-d+.03,s+w),p(along+d,s+w-.03),p(along+d-.05,s-w),c);
      }
    }

    function road(g,i,points,rng,junctions,id) {
      const end=points.at(-1);
      const approach=Coast.bridges.find(b=>{
        if(b.style!=="shoal"&&!b.banks)return false;
        const p=b.from===i.id?b.a:b.to===i.id?b.b:null;
        return p&&Math.hypot(end[0]-p[0],end[1]-p[1])<.01;
      });
      const smooth=[points[0]];
      for(let j=1;j<points.length-1;j++){
        const a=mix(points[j],points[j-1],.20),b=mix(points[j],points[j+1],.20);
        for(let k=0;k<=4;k++)smooth.push(mix(mix(a,points[j],k/4),mix(points[j],b,k/4),k/4));
      }
      smooth.push(points.at(-1));
      const line=[];
      for(let j=1;j<smooth.length;j++) {
        const a=smooth[j-1],b=smooth[j],count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1.05));
        for(let k=0;k<count;k++)line.push(mix(a,b,k/count));
      }
      line.push(smooth.at(-1));
      const gravel=i.id==="star"?"#B4A9AA":i.id==="tide"?"#B4B89B":"#C6AC83";
      const bed=color(gravel),outer=mix(color(terrainColors[i.id][0]),bed,.33);
      const port=i.id==="port"&&!!globalThis.Grande;
      if(approach){
        // Some island trails meet the causeway almost at a right angle.
        // Roll those two square ends into the junction below the track.
        for(const [x,z] of [points[0],end]){
          const cap=(a,r)=>{
            const X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r;
            return [X,Coast.height(i,X,Z)+roadLift(id)-.022-.075*Math.max(0,r-1.26),Z];
          };
          const middle=cap(0,0);
          for(let j=0;j<16;j++){
            const t=TAU*j/16,u=TAU*(j+1)/16;
            const a=cap(t,1.29),b=cap(u,1.29),c=cap(t,1.65),d=cap(u,1.65);
            paintedFace(g,middle,b,a,bed,bed,bed);
            paintedFace(g,a,b,c,bed,bed,outer);
            paintedFace(g,c,b,d,outer,bed,outer);
          }
        }
      }
      let old,oldColors,oldDist;
      for(let j=0;j<line.length;j++) {
        const [x,z]=line[j],a=line[Math.max(0,j-1)],b=line[Math.min(line.length-1,j+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
        const distance=port?fromCamp(x,z):Infinity,paved=distance<plaza.apron+1;
        const offsets=[-1.64,-1.28,-.64,0,.64,1.28,1.64];
        const row=offsets.map((side,k)=>{
          const edge=k===0||k===offsets.length-1;
          const jitter=edge?(rng()-.5)*.28:.045*Math.sin(j*.68);
          const offset=edge&&paved?Math.sign(side)*1.62:side+jitter;
          const vx=x-dz/l*offset,vz=z+dx/l*offset;
          return [vx,Coast.height(i,vx,vz)+roadLift(id,paved?fromCamp(vx,vz):distance),vz];
        });
        const paint=row.map(([x,,z],k)=>{
          if(paved||k!==0&&k!==row.length-1)return bed;
          let dist=2;
          for(const [a,b] of junctions){
            if(x<Math.min(a[0],b[0])-2||x>Math.max(a[0],b[0])+2||
               z<Math.min(a[1],b[1])-2||z>Math.max(a[1],b[1])+2)continue;
            dist=Math.min(dist,coastSegmentDistance(x,z,a,b));
            if(dist<=1.13)break;
          }
          return mix(bed,outer,Math.min(1,Math.max(0,(dist-1.13)/.48)));
        });
        // Keep one short overlap hidden by the curb, even on the bends.
        if(old&&Math.max(distance,oldDist)>plaza.radius-.45){
          for(let k=0;k<offsets.length-1;k++){
            paintedFace(g,old[k],row[k],row[k+1],oldColors[k],paint[k],paint[k+1]);
            paintedFace(g,old[k],row[k+1],old[k+1],oldColors[k],paint[k+1],oldColors[k+1]);
          }
          if(Math.min(distance,oldDist)<plaza.apron+.5)for(const k of [0,offsets.length-1]){
            quad(g,old[k],row[k],add(row[k],[0,-.34,0]),add(old[k],[0,-.34,0]),"#806B58");
          }
        }
        const lift=roadLift(id,distance);
        if(j%3===0) {
          const s=(rng()-.5)*2.7,xx=x-dz/l*s,zz=z+dx/l*s,sz=.10+rng()*.15;
          if(i.id!=="port"||fromCamp(xx,zz)>(port?plaza.apron+.25:2.6))
            stone(g,xx,Coast.height(i,xx,zz)+lift+.008,zz,sz*.92,.042,sz*.57,j%2?"#BAAC8B":"#D2BFA1",j+1);
        }
        if(i.id==="port")insetPavers(g,i,x,z,dx/l,dz/l,lift,j);
        old=row;oldColors=paint;oldDist=distance;
      }
    }
    const footings={chartHouse:[3.3,2.29],tideLight:[2.82,2.82],cottage:[2.30,1.79],saltpan:[3.10,1.75],kiln:[2.02,2.02],mill:[2.27,2.27],orrery:[2.75,2.75],beacon:[2.74,2.74]};
    for(const i of Coast.islands) {
      if(i.id==="guild"||i.survey)continue;
      const land=ground(i);
      const details=take(i.id,"trail",i.name+" / paths"), roads=Coast.paths(i),rng=CoastArt.rng(i.seed*9239);
      const foundations=take(i.id,"structure",i.name+" / foundations");
      const segments=roads.map(p=>p.slice(1).map((v,k)=>[p[k],v]));
      roads.forEach((path,j)=>road(details,i,path,rng,segments.filter((_,k)=>k!==j).flat(),j));
      const plan=Coast.layout[i.id];
      function place(key,x,z,yaw,scale,y=Coast.floor(x,z),detail=false) {
        props.push({key,x,z,y,yaw,scale,zone:i.id,detail});
      }
      for(const {key,x,z,yaw,scale,model,sill} of plan.landmarks){
        // Surveyed homes include a dressed stone plinth and fitted steps.
        // Keep the scenery worker on exactly the same datum as the doorway.
        let y=sill??Coast.height(i,x,z);
        const base=footings[model]||footings[key];
        if(base&&sill==null){
          const [w,d]=base,circle=!["cottage","saltpan"].includes(key),perimeter=[];
          const corners=circle?Array.from({length:20},(_,k)=>[Math.cos(k*TAU/20),Math.sin(k*TAU/20)]):[[-1,-1],[-1,1],[1,1],[1,-1]];
          for(const [u,v] of corners){
            const X=x+scale*(u*w*Math.cos(yaw)+v*d*Math.sin(yaw)),Z=z+scale*(-u*w*Math.sin(yaw)+v*d*Math.cos(yaw));
            const h=Coast.height(i,X,Z);perimeter.push([X,h-.17,Z]);y=Math.max(y,h);
          }
          y+=.045;
          for(let k=0;k<perimeter.length;k++){
            const a=perimeter[k],b=perimeter[(k+1)%perimeter.length];
            quad(foundations,a,b,[b[0],y,b[2]],[a[0],y,a[2]],stoneCols[k%5]);
          }
        }
        props.push({key,x,z,y,yaw,scale,model,zone:i.id,detail:false});
      }
      if(plan.guide){
        const {x,z}=plan.guide,exits=Coast.bridges.filter(b=>b.from===i.id||b.to===i.id);
        const y=Coast.height(i,x,z),lines=i.id==="port"?["↖  西湾","↗  东湾"]:exits.map(b=>{
          const end=i.id===b.from?b.a:b.b,angle=Math.atan2(end[1]-z,end[0]-x);
          const arrow=["→","↘","↓","↙","←","↖","↑","↗"][(Math.round(angle/(TAU/8))+8)%8];
          return arrow+"  "+Coast.byId.get(i.id===b.from?b.to:b.from).name;
        });
        // A close camera needs to fade both the text and its wooden frame.
        const frame=separateSigns?take(i.id,"structure",i.name+" / wayfinder"):foundations;
        guides.push({x,y,z,lines,frameIndex:separateSigns?groups.length-1:-1});
        const h=lines.length*.64+.15,top=1.09+h;
          box(frame,x,y+top-h,z,3.4,h,.13,"#513827");
          box(frame,x,y+top-.042,z,3.73,.136,.34,"#5f432c");
          box(frame,x,y+top+.087,z,3.81,.061,.39,"#386466");
          box(frame,x,y+1.005,z,3.58,.11,.24,"#775336");
          box(frame,x,y+1.087,z+.041,3.58,.028,.245,"#c9944e");
        for(const side of [-1,1]){
            const sx=x+1.48*side;
            box(frame,sx,y-.27,z-.065,.19,top+.45,.21,"#5c422f");
            column(frame,sx,y+top+.14,z-.065,.16,.096,.126,"#c89a55",8);
            column(frame,sx,y+top+.265,z-.065,.102,.012,.137,"#498485",8);
            column(frame,sx,y-.14,z-.065,.236,.186,.44,"#746452",8);
            for(const dy of [.32,.87,.946])box(frame,sx,y+dy,z-.065,.234,.053,.247,"#ad8551");
            for(const dy of [1.21,top-.175])pole(frame,[sx,y+dy,z+.073],[sx,y+dy,z+.126],.049,.033,"#edbd6c",8);
            for(let j=0;j<4;j++)stone(frame,sx+side*(.18+.3*j),y-.038,z+Math.sin(j*2.4)*.24,.26-j*.037,.22-j*.037,.22,"#8e8973",3+j);
        }
      }
      for(const pier of Coast.piers.filter(b=>b.from===i.id)){
        for(const [t,side,s] of (i.id==="port"?[[.51,-1,1],[.83,1,.79]]:[[.73,1,.85]])){
          const p=Coast.crossing(pier,t),off=side*(pier.width*.5+1.05*s);
          place("skiff",p.x-p.dz*off,p.z+p.dx*off,Math.atan2(p.dx,p.dz),s,-1.64);
        }
      }
      for(const basin of Coast.pools[i.id]||[]){
        const [ox,oz,rx,rz,angle]=basin,salt=i.id==="salt";
        pond(i,land,basin,foundations);
        const cx=i.x+ox,cz=i.z+oz,cs=Math.cos(angle),sn=Math.sin(angle);
        function poolPoint(t,r,y){
          let x=Math.cos(t),z=Math.sin(t);
          if(salt){x=Math.sign(x)*Math.abs(x)**(1/3);z=Math.sign(z)*Math.abs(z)**(1/3);}
          return [cx+r*(cs*x*rx-sn*z*rz),y,cz+r*(sn*x*rx+cs*z*rz)];
        }
        for(let k=0;k<(salt?7:25);k++){
          const [x,,z]=poolPoint(rng()*TAU,1.08+rng()*.14,.76);
          place(salt?"crystal":"reeds",x,z,rng()*TAU,salt?.25+rng()*.27:.76+rng()*.42,Math.max(.66,Coast.height(i,x,z)),!salt);
        }
      }
      for(const {x,z,yaw} of plan.lamps)place("lantern",x,z,yaw,.95,Coast.height(i,x,z)+.095);
      for(const {key,x,z,yaw,scale,detail} of plan.scatter){
        place(key,x,z,yaw,scale,detail?Coast.height(i,x,z):Coast.floor(x,z),detail);
      }
      if(i.id==="port"){
        const {nearRoad,nearSite}=coastClearance(Coast,i);
        harbourSquare(i,details,props,place,nearRoad,nearSite);
      }
      // The harbour already has its own inlay. Keep the smaller camp stones on the other islands.
      if(["kiln","star","bell"].includes(i.id)){
        const rng=CoastArt.rng(plan.pavingSeed);
        const [cx,cz]=Coast.warps[i.id];
        for(let ring=1;ring<=6;ring++){
          const count=ring*6,radius=ring*.43;
          for(let j=0;j<count;j++){
            if(ring===6&&rng()<.22)continue;
            const a=(j+.5*(ring%2))*TAU/count;
            const v=(r,u)=>{const x=cx+r*Math.cos(u),z=cz+r*Math.sin(u);return [x,Coast.height(i,x,z)+.19,z];};
            const b=a+TAU/count,inner=Math.max(.045,radius-.40);
            quad(details,v(inner,a+.015),v(inner,b-.015),v(radius,b-.012),v(radius,a+.012),stoneCols[Math.floor(rng()*5)]);
          }
        }
      }
    }
    for(const b of [...Coast.bridges,...Coast.piers]){
      const zone=b.style==="pier"?b.from:null;
      // A single bounding sphere for a long crossing can span both islands.
      // Partition while generating it, before normals, bounds and GPU upload.
      // All parts still sample the same curve and the same seeded RNG.
      const timber=["timber","rail","rope","pier"].includes(b.style);
      const sections=Array.from({length:Math.max(1,Math.ceil(b.length/32))},()=>({}));
      function section(t,shore=false){
        const part=sections[Math.min(sections.length-1,Math.floor(t*sections.length))];
        if(shore)return part.shore??=Object.assign(take(zone,"structure",b.name),{shoal:true,uvs:[],indices:[]});
        return part.span??={
          rail:take(zone,"structure",b.name),
          wood:timber?Object.assign(take(zone,"timber",b.name+" / boards"),{uvs:[]}):null
        };
      }
      let start=0;
      if(b.verge)props.push(...b.verge);
      for(const [lo,hi] of b.banks||[]){
        if(lo>start)buildPassage(b,props,section,timber,start,lo);
        buildBank(b,props,section,lo,hi);
        start=hi;
      }
      if(start<1)buildPassage(b,props,section,timber,start,1);
      // The causeway material's exposed-stone band also weathers the
      // remaining short spans, with the same texel scale on vertical faces.
      if(b.banks&&!timber)for(const {span} of sections){
        if(!span)continue;
        const g=span.rail;
        g.name=b.name+" / masonry";g.shoal=true;g.uvs=[];
        for(let j=0;j<g.vertices.length;j+=3)g.uvs.push(6,g.vertices[j]+g.vertices[j+2]);
      }
      if(b.from==="port"&&b.to==="guild"){
        // The old checkpoint arch overhangs the rails. Its stone feet
        // rest on outcrops in the new inlet, even when the grille is open.
        const p=Coast.crossing(b,.5);
        for(const side of [-1,1]){
          const dx=-p.dz*side,dz=p.dx*side;
          props.push({key:"crag",x:p.x+dx*4.23,y:p.y-3.62,z:p.z+dz*4.23,yaw:side*.81,
            scale:2.74,zone:null,detail:false,bank:[dx,dz]});
        }
      }
    }
    Coast.uplands?.draw(take,props,color);
    return {groups,props,guides};
  }
  function indexRow(g,row){
    const start=g.vertices.length/3;
    for(const v of row){g.vertices.push(...v.p);g.colors.push(...v.tint);g.uvs.push(v.u,v.v);}
    return start;
  }
  // Paint across the *existing* deck. U is signed distance in half-track
  // widths, V follows the path in metres. Carry both through the 32 m cuts.
  function buildShoal(b,props,section,point,r){
    const basalt=b.from==="tide",salt=b.from==="reed",n=Math.ceil(b.length);
    const cut=rng(1889+b.name.charCodeAt(0));
    const track=color(basalt?"#B2AC99":salt?"#D3B597":"#C6AC83");
    const turf=color(basalt?"#869588":salt?"#BDA98D":"#989565");
    const bank=color(basalt?"#657575":salt?"#B39986":"#8B876E");
    const chip=basalt?["#596969","#74807D","#697879"]:salt?["#B39079","#B49886","#BFA899"]:
      ["#94896F","#928C74","#8D876D"];
    // Gravel caught on the verge shares the road batch. It never enters
    // navigation or the chart's scatter stream. U=6 denotes exposed stone.
    function gravel(g,p,rise,radius,col,sides=5){
      const start=g.vertices.length,angle=cut()*TAU;
      const ring=[],top=[],[x,y,z]=p;
      for(let k=0;k<sides;k++){
        const a=angle+TAU*k/sides,r=radius*(.79+.36*cut());
        const dx=Math.cos(a)*r,dz=Math.sin(a)*r;
        ring.push([x+dx,y-radius*1.44,z+dz*.83]);
        const size=(sides===6?.72:.43)+cut()*.22;
        top.push([x+dx*size,y+rise*(.42+.45*cut()),z+dz*size*.83]);
      }
      const cap=[x+.1*radius,y+rise,z-.1*radius];
      for(let k=0;k<sides;k++){
        const j=(k+1)%sides;
        quad(g,ring[k],top[k],top[j],ring[j],col,.81+cut()*.13);
        tri(g,top[k],cap,top[j],col,.99+cut()*.18);
      }
      for(let k=start;k<g.vertices.length;k+=3){g.uvs.push(6,0);g.indices.push(k/3);}
    }
    let old,previous,last;
    for(let j=0;j<=n;j++){
      const t=j/n,along=t*b.length,w=Coast.widthAt(b,t)*.5,g=section(t).rail;
      g.shoal=true;g.uvs??=[];g.indices??=[];
      const mid=Coast.crossing(b,t),join=Math.min(1,Math.min(t,1-t)*b.length/5);
      const width=1.48+(w*.54-1.48)*join;
      const i=Coast.byId.get(t<.5?b.from:b.to);
      const road=join<1?mix(color(i.id==="tide"?"#B4B89B":"#C6AC83"),track,join):track;
      const row=[{p:point(t,0,.035),tint:road,u:0,v:along}];
      for(const s of [-1,1]){
        function append(off,h,tone){
          const v={p:point(t,s*off,h),tint:tone,u:s*off/width,v:along};
          if(join<1&&off>width){
            const floor=Coast.height(i,v.p[0],v.p[2])-.28;
            v.p[1]-=(1-join)**2*Math.max(0,v.p[1]-floor);
          }
          if(off>w){
            const c=Coast.uplands?.probe(v.p[0],v.p[2]);
            if(c)v.p[1]=Math.min(v.p[1],c.y-.32);
          }
          if(s<0)row.unshift(v);else row.push(v);
        }
        const bend=.21*Math.sin(along*1.17+s)+.29*Math.sin(along*.52+3*s);
        const lip=bend*.24+cut()*.09;
        // Shape only the non-walkable bank. Bed the outer toe below the
        // tidal shelf even at the high point of an arch.
        append(width*.75,.026,road);
        append(width*1.28,.014-.11*(1-join),mix(road,turf,.73));
        append(w,-.12*(1-join),turf);
        append(w+.46+lip,-.29-.13*cut(),mix(turf,bank,.59));
        append(w+1.43+.58*bend+.23*cut(),-1.37-.3*cut(),bank);
        append(w+2.78+bend+.24*cut(),-1.74-mid.y,bank);
      }
      // Keep the original seven samples per section so every existing
      // outcrop and clump of reeds retains its scale and orientation.
      if(old)for(let k=0;k<row.length;k+=2)row[k].tint=scale(row[k].tint,.97+r()*.06);
      // Shared bank normals soften the break in slope into the shingle.
      if(old&&previous!==g)last=indexRow(g,old);
      const start=indexRow(g,row);
      if(old)for(let k=0;k<row.length-1;k++){
        const a=last+k,b=start+k;
        g.indices.push(a,a+1,b+1,a,b+1,b);
      }
      old=row;previous=g;last=start;
      for(const s of [-1,1]){
        if(join>.65&&cut()<.52){
          const near=w-.09-(w-width)*cut()*.93,radius=.07+.15*cut();
          gravel(g,point(t,s*near,.01),radius*.5,radius,chip[j%3]);
        }
        if(join>.65&&cut()<.68){
          const d=.6+cut()*1.33,radius=.16+.24*cut();
          gravel(g,point(t,s*(w+d),.09-d),radius*.75,radius,chip[(j+2)%3]);
        }
      }
      if(j%4===0){
        const s=j%8?-1:1,[x,y,z]=point(t,s*(w+.43),-.35);
        if(basalt){
          for(let k=0;k<3;k++)gravel(g,[x+s*r()*.56,y-.33,z+s*r()*.56],.59+r()*.66,.46,chip[k],6);
        }else{
          const rock={key:"crag",x,y,z,yaw:r()*TAU,scale:.56+r()*.48,zone:null,detail:false,
            bank:[-mid.dz*s,mid.dx*s]};
          if(!Coast.uplands?.probe(x,z))props.push(rock);
        }
      }
      if(j%5===0){
        const [x,y,z]=point(t,(j%10?1:-1)*(w-.38),.02);
        props.push({key:"reeds",x,y,z,yaw:r()*TAU,scale:.7,zone:null,detail:true});
      }
    }
  }
  // Both the surveyed embankment and the old streets sample this bend.
  // The pedestrian track keeps its own width as the walkable shoulder
  // narrows. Only the dust between the wheel marks reaches the flagstones.
  function collegeTrack(b){
    if(!Coast.uplands?.sample)return;
    const p=Coast.crossing(b,1),r=Coast.byId.get(b.to);
    const lane=r?.trails?.find(line=>Math.hypot(line.at(-1)[0]+r.x-p.x,line.at(-1)[1]+r.z-p.z)<.1);
    const next=lane?.at(-2);
    const runX=next?r.x+next[0]-p.x:p.dx,runZ=next?r.z+next[1]-p.z:p.dz;
    const len=Math.hypot(runX,runZ)||1;
    const clay=color("#B49798");
    const ease=(a,b,v)=>{const k=Math.min(1,Math.max(0,(v-a)/(b-a)));return k*k*(3-2*k);};
    return (x,z,y)=>{
      const a=x-p.x,c=z-p.z,t=a*p.dx+c*p.dz;
      if(t< -9||t>14)return;
      const left=c*p.dx-a*p.dz,right=(c*runX-a*runZ)/len;
      const d=Math.abs(left+(right-left)*ease(-1.5,6,t));
      const width=1.65+.16*Math.sin(.48*t+.9)+.47*ease(0,9,t);
      const span=1-ease(4.1,7.3,d);
      const cover=ease(-9,-3,t)*(1-ease(.6,12.8+.92*Math.sin(1.27*z),t))*span;
      if(!cover)return;
      const field=Coast.uplands.sample(x,z,b,1,y,false,color),q=d/width;
      return {tint:mix(clay,field,ease(.66,1.38,q)),u:Math.min(q,field[3]),cover};
    };
  }

  // A single indexed surface runs from the worn road across both walkable
  // shoulders to the seabed. Its signed UVs use the existing shingle shader.
  function buildBank(b,props,section,lo,hi){
    const north=b.to==="north-ebisdo",high=b.to==="plorant";
    const landing=high&&hi===1&&collegeTrack(b);
    const trackColor=color(high?"#C1AC95":"#C7AF89");
    const turf=color(high?"#9B9C87":north?"#819B78":"#A6A06A");
    const rock=color(high?"#807B87":north?"#708689":"#8E896E");
    const ease=(a,b,x)=>{const f=Math.max(0,Math.min(1,(x-a)/(b-a)));return f*f*(3-2*f);};
    const n=Math.ceil((hi-lo)*b.length/.84),r=rng(1273+b.name.charCodeAt(0)+Math.round(lo*100));
    let old,previous,last;
    for(let j=-1;j<=n+1;j++){
      const t=lo+(hi-lo)*Math.max(0,Math.min(1,j/n)),p=Coast.crossing(b,t);
      // On the plain the actual guild field shader carries the wheel ruts
      // and the fork to the inn. Blend in the pass only beyond its first rise.
      if(b.pass&&p.z<329)continue;
      const g=section(t,true),v=b.length*t,w=Coast.widthAt(b,t)*.5;
      const cold=b.pass?ease(359,501,p.z+6*Math.sin(.16*v)):0;
      const inlet=b.pass?1-ease(335,381,p.z):1-ease(1,17,Math.min(v,b.length-v));
      const shore=t<.5?b.from:b.to;
      const roadTone=shore==="north-ebisdo"?"#657F8E":shore==="plorant"?"#7D6D8A":shore==="port"?"#C5AC8C":"#CAAA77";
      const turfTone=shore==="north-ebisdo"?"#526A78":shore==="plorant"?"#715A84":shore==="port"?"#96934F":"#84814D";
      const village=b.pass?ease(491,515,p.z):0;
      const uphill=mix(color("#C7BDAC"),color("#A4875D"),b.pass?ease(489,514,p.z):0);
      const blue=mix(color("#47679E"),color("#638054"),.22+.22*Math.cos(.34*v));
      const intoTown=!b.pass&&shore!=="guild"&&shore!=="port"?ease(.55,.95,t):0;
      const clay=mix(trackColor,color(roadTone),inlet);
      const road=cold?mix(trackColor,uphill,cold):mix(clay,color(shore==="plorant"?"#B49798":"#829798"),intoTown);
      const grass=cold?mix(turf,blue,cold):mix(turf,color(turfTone),Math.max(inlet,intoTown));
      // The wide wagon tracks on either side of the guild valley run all
      // the way across the landing. Let the verge taper out before them.
      const mouth=!b.pass&&(shore==="guild"||shore==="plorant"&&!landing)?
        1-ease(.7,9,Math.min(v,b.length-v)):0;
      const end=j<0?-1:j>n?1:0,join=t===0||t===1;
      const row=[];
      function addPoint(side,h,tint,u,across=0){
        const run=end*(join?.91:2.05+.65*Math.cos(side*.79+v)+.37*Math.sin(side*.96));
        const off=end&&!join?side*.71:side;
        const x=p.x-p.dz*off+p.dx*run-across,z=p.z+p.dx*off+p.dz*run;
        // Overlap the native field and city road meshes. Fade each edge
        // below the receiving ground at a different station so there is no
        // transverse cut through the wheel tracks at the map boundary.
        const buried=b.pass?.46*(1-ease(329,343,p.z-.29*Math.abs(side)+.84*Math.sin(side)))+
          .082*ease(510,520,p.z+.58*Math.abs(side)+.81*Math.sin(side*1.82+.67)+.42*Math.cos(side*3.68)):0;
        let y=end?Math.min(h,join?p.y-.56:-1.87):h-buried;
        if(Coast.uplands?.near(x,z)){
          // The outer lip used to fan out into a free-standing embankment.
          // Tuck it under the field, so a walker leaving either verge never
          // disappears inside the old hill. Paint the fork on the road too.
          const margin=Math.abs(side)-w;
          if(margin>.001){
            const next=Coast.uplands.probe(x,z,true);
            if(next)y=Math.min(y,next.y-.12-.56*ease(0,2.5,margin));
          }
          const verge=ease(.88,1.53,Math.abs(u))*(1-ease(1.85,2.25,Math.abs(u)));
          if(verge){
            const tintAt=Coast.uplands.sample(x,z,b,t,y,false,color);
            tint=mix(tint,tintAt,verge);
          }
          const branch=Coast.uplands.track(x,z)/1.51;
          if(branch<Math.abs(u)){
            u=Math.sign(side)*branch;
            tint=mix(road,tint,ease(.66,1.38,branch));
            if(landing){
              // The detour carries warmer soil onto the violet hillside.
              // Match it at the outer lip and let the two ruts meet gradually.
              const field=Coast.uplands.sample(x,z,b,t,y,false,color);
              tint=mix(tint,field,ease(1.3,w-.2,Math.abs(side)));
            }
          }
        }
        if(mouth){
          const wear=mouth*(1-ease(w,w+.86,Math.abs(side)));
          tint=mix(tint,road,wear);u+=(side/(w*1.36)-u)*wear;
        }
        const lane=landing&&landing(x,z,y);
        if(landing)u=Math.abs(u);
        if(lane){
          tint=mix(tint,lane.tint,lane.cover);
          u+=(lane.u-u)*lane.cover;
        }
        // Keep station distances on the causeway even where the surveyed
        // approach starts bending toward the inner street.
        const entry={p:[x,y,z],tint,u:side?u:0,v:v+run};
        if(side<0)row.unshift(entry);else row.push(entry);
      }
      addPoint(0,p.y+.023,road,0);
      for(const s of [-1,1]){
        const pos=d=>[p.x-p.dz*s*d,p.z+p.dx*s*d];
        const level=d=>Coast.bankHeight(b,t,...pos(d),d);
        const wave=Math.sin(.49*v+s*1.6)+.53*Math.sin(.95*v+2*s);
        const track=Math.min(w/1.31-.04,1.61+.11*Math.sin(.34*v+s)+village*1.03);
        addPoint(s*track*.74,level(track*.74)+.021,road,s*.74);
        const edge=track*1.31;
        addPoint(s*edge,level(edge)+.017,mix(road,grass,.79),s*1.31);
        const strips=b.pass?12:5;
        for(let k=1;k<=strips;k++){
          const d=edge+(w-edge)*k/strips;
          const shade=b.pass?(1-cold)*ease(348,380,p.z)*ease(.22,.98,k/strips):0;
          const tint=shade?mix(grass,color("#777259"),shade):grass;
          addPoint(s*d,level(d)+.014,scale(tint,1+.053*Math.sin(v*.61+d*s)),s*(1.31+.275*k/strips));
        }
        const y=level(w),rise=Math.max(0,y-3);
        if(b.pass){
          // Extend east and west from the lip, keeping the hillsides apart
          // on the inside of a bend. The next valley is above sea level.
          const rim=ease(340,380,p.z)*(1-ease(497,522,p.z));
          const bank=1.1+1.65*Math.sin(.061*v+1.3*s)+.91*Math.sin(.145*v-.6*s);
          const spur=rim*bank;
          const reach=s*(1-.98*ease(451,522,p.z));
          addPoint(s*(w+.7),y-.13+.16*spur,grass,s*1.67);
          addPoint(s*(w+2.4),y-.46+.66*spur,mix(grass,rock,.17),s*1.8);
          addPoint(s*(w+3),y-1.42+1.8*spur,mix(grass,rock,.34),s*1.96,4*reach);
          addPoint(s*(w+3),y-4.5+2.6*spur,mix(grass,rock,.46),s*2.1,12*reach);
          addPoint(s*(w+3),y-13+1.2*spur,rock,s*2.6,24*reach);
          addPoint(s*(w+3),-2.2,rock,s*3.25,48*reach);
        }else{
          addPoint(s*(w+.74+.11*wave),y-.19-.05*wave,mix(grass,rock,.51),s*1.96);
          addPoint(s*(w+1.6+.31*wave),y-.88-.13*wave,rock,s*2.48);
          addPoint(s*(w+2.7+.61*wave+.13*rise),y-1.8-.61*rise,scale(rock,.86),s*2.79);
          addPoint(s*(w+4.8+.9*wave+.34*rise),-1.87,rock,s*3.25);
        }
        function plant(key,d,h,size,detail=false){
          const [x,z]=pos(d),prop={key,x,y:h,z,yaw:r()*TAU,scale:size,zone:null,detail};
          if(Coast.uplands&&(Coast.uplands.track(x,z)<2.1||d>w&&Coast.uplands.probe(x,z)))return;
          if(key==="crag")prop.bank=[-p.dz*s,p.dx*s];
          props.push(prop);
        }
        if(b.pass){
          if(j<4||j>n-4)continue;
          if(r()<.36){
            const d=2.41+r()*(w-2.69);
            plant("thrift",d,level(d)-.038,.58+.54*r(),true);
          }
          if(p.z<348||p.z>508||w<5.5)continue;
          if(r()<.19){
            const size=.78+r()*1.02;
            plant("crag",w+size*1.47,y-.67,size);
          }else if(r()<.16)plant(r()<.7?"pine":"grove",w+.67,y-.27,.74+r()*.72);
          continue;
        }
        if(j===1&&lo>0||j===n-1&&hi<1){
          const size=.8+r()*.48;
          plant("crag",w+1.18*size,y-.5,size);
        }
        if(j<4||j>n-4||w<4.6)continue;
        if(r()<.36){
          const d=2.85+r()*(w-3.17);
          plant(north&&r()<.63?"reeds":"thrift",d,level(d),.58+.55*r(),true);
        }
        // Solid scans live beyond the walkable lip, on its shallow ledge.
        if(Coast.land(...pos(w+.64)))continue;
        if(r()<.21){
          const size=.48+r()*(high?1.25:.86);
          plant("crag",w+size*1.19,y-.33-.14*size,size);
        }else if(w>8&&r()<.095)plant(north||r()<.44?"pine":"grove",w+.55,y-.16,.67+r()*.55);
      }
      if(old&&g!==previous)last=indexRow(g,old);
      const start=indexRow(g,row);
      if(old)for(let k=0;k<row.length-1;k++){
        const a=last+k,b=start+k;
        g.indices.push(a,a+1,b+1,a,b+1,b);
      }
      old=row;previous=g;last=start;
    }
  }
  function buildPassage(b,props,part,timber,from,to) {
    const length=b.length*(to-from),sample=t=>from+(to-from)*t;
    const section=t=>part(sample(t)),r=rng(531+b.name.charCodeAt(0)+Math.round(100*from));
    const point=(t,side=0,dy=0)=>{
      const p=Coast.crossing(b,sample(t));return [p.x-p.dz*side,p.y+dy,p.z+p.dx*side];
    };
    if(b.style==="shoal")return buildShoal(b,props,section,point,r);
    const steps=Math.ceil(length/(timber?.52:1.23));
    for(let j=0;j<steps;j++){
      const {rail:g,wood}=section((j+.5)/steps);
      const p=Coast.crossing(b,sample((j+.5)/steps)),yaw=Math.atan2(-p.dx,p.dz);
      const t0=(j+.014)/steps,t1=(j+.987)/steps,w=b.width/2+(timber?r()*.06:.09);
      const edges=timber?[-w,w]:j%2?[-w,-w*.64,.04,w*.64,w]:[-w,-w*.34,w*.33,w];
      for(let k=1;k<edges.length;k++){
        const lo=edges[k-1]+.009,hi=edges[k]-.009;
        const top=[point(t0,lo),point(t0,hi),point(t1,hi),point(t1,lo)],drop=timber?.22:.35;
        const col=timber?["#BB9673","#CAAB84","#B39170","#C1A17D"][j%4]:stoneCols[(j+k)%5];
        if(timber){
          quad(wood,...top,col);
          const v=.035+r()*.63;
          for(const [u,z] of [[.02,v],[.98,v],[.98,v+.26],[.02,v],[.98,v+.26],[.02,v+.26]])wood.uvs.push((1+u)/3,z/2);
        }else quad(g,...top,col);
        for(let a=0;a<4;a++){
          const A=top[a],B=top[(a+1)%4];quad(g,A,B,add(B,[0,-drop,0]),add(A,[0,-drop,0]),col,.83);
        }
      }
      if(timber && j%2===0)for(const off of [-w+.29,w-.29]){
        const [x,y,z]=point((j+.51)/steps,off,.013);column(g,x,y,z,.052,.047,.019,"#716B56",6);
      }
      if(b.style==="rail"){
        for(const off of [-1,1]){const [x,y,z]=point((j+.5)/steps,off,.016);box(g,x,y,z,.13,.12,length/steps+.11,"#657273",yaw);}
      }
    }
    const bays=Math.ceil(length/(timber?4.1:6.4));
    for(const side of [-1,1])for(let j=0;j<=bays;j++){
      const t=j/bays,w=side*(b.width*.5-.18),p=point(t,w),h=b.style==="rope"?1.13:.93;
      const g=section(t).rail;
      if(timber){
        pole(g,[p[0],-1.65,p[2]],[p[0],p[1]+h,p[2]],.15,.12,"#715742",8);
        for(const dy of [.0,.047,.094])column(g,p[0],p[1]+h-.22+dy,p[2],.15,.149,.038,"#C2AA7B",8);
        column(g,p[0],p[1]+h-.055,p[2],.146,.141,.064,"#48625d",10);
        column(g,p[0],p[1]+h+.009,p[2],.142,.066,.031,"#c89850",10);
      }else{
        box(g,p[0],p[1]-.31,p[2],.57,1.14,.65,"#A6997C",0);
        box(g,p[0],p[1]+.82,p[2],.7,.17,.75,"#D6C39D",0);
        column(g,p[0],-1.7,p[2],.55,.411,p[1]+1.58,"#837865",8);
        column(g,p[0],p[1]-.44,p[2],.48,.49,.22,"#b6a383",8);
        column(g,p[0],p[1]+.72,p[2],.383,.392,.072,"#806346",8);
        column(g,p[0],p[1]+.99,p[2],.35,.254,.102,"#ab9165",8);
        column(g,p[0],p[1]+1.09,p[2],.239,.045,.15,"#488183",8);
      }
      if(j===bays || b.style==="pier")continue;
      const e=point((j+1)/bays,w);
      if(timber){
        for(const high of [.45,h-.08]){
          const sag=b.style==="rope"?.31:.13;
          let a=add(p,[0,high,0]);
          for(let k=1;k<=6;k++){
            const v=k/6,z=add(mix(p,e,v),[0,high-4*sag*v*(1-v),0]);
            pole(g,a,z,.04,.04,"#CCB587",6);a=z;
          }
        }
        if(b.style==="rail"){
          pole(g,add(p,[0,-.27,0]),[e[0],-1.36,e[2]],.12,.13,"#7D624B",7);
          pole(g,[p[0],-1.36,p[2]],add(e,[0,-.27,0]),.13,.12,"#846950",7);
        }
      }else{
        pole(g,add(p,[0,.70,0]),add(e,[0,.70,0]),.14,.14,"#C3B497",6);
        pole(g,add(p,[0,.18,0]),add(e,[0,.18,0]),.084,.084,"#90836f",6);
        for(let k=1;k<=5;k++){
          const x=mix(p,e,k/6);
          pole(g,add(x,[0,.17,0]),add(x,[0,.66,0]),.081,.057,"#897054",8);
        }
        for(let k=0;k<8;k++){
          const a=k/8,z=(k+1)/8,lo=v=>-2.97+2.26*Math.sin(Math.PI*v)**.69;
          const A=mix(p,e,a),B=mix(p,e,z);
          quad(g,add(A,[0,-.31,0]),add(B,[0,-.31,0]),add(B,[0,lo(z),0]),add(A,[0,lo(a),0]),stoneCols[(j+k)%5]);
          pole(g,add(A,[0,lo(a),0]),add(B,[0,lo(z),0]),.149,.149,"#cabc96",6);
        }
      }
    }
  }
  return {landscape,rng,color,courses,plaza,onPaving,roadLift,collegeTrack};
}
const CoastArt=makeCoastArt();
