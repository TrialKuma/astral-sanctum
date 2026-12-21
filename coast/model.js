"use strict";
// Terrain and roads use the same metre coordinates as movement and the atlas.
function makeCoastArt(){
  const TAU=Math.PI*2;
  const palette=new Map();
  // Course widths measured from the compass rose. Shared by the worker,
  // static stonework and foliage so grass never grows through the plaza.
  const courses=[.176,.31,.19,.427,.458,.44,.42,.45,.44,.24,.176,.43];
  const pavedWidth=courses.reduce((sum,w)=>sum+w,0)+.022;
  const onPaving=(x,z,margin=0)=>globalThis.Grande&&
    Math.hypot(x-Coast.warps.port[0],z-Coast.warps.port[1])<Coast.spring.radius+pavedWidth+margin;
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
    const shelfColors=[];
    for(let iz=0;iz<rows;iz++)for(let ix=0;ix<cols;ix++){
      const x=bounds.minX-56+ix*cell,z=bounds.minZ-56+iz*cell;
      let d=1.75;
      for(const i of Coast.islands){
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
        quad(foam,shelf(r,k,-1.415),shelf(r,k+1,-1.415),shelf(r+.0039,k+1,-1.415),shelf(r+.006,k,-1.415),"#D9ECD5");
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
      for(let j=0;j<64;j++){
        const a=j*TAU/64,b=(j+1)*TAU/64;
        for(const [inside,outside,c] of [[.01,1.6,"#275862"],[1.6,1.68,"#F0C063"],[2.17,2.25,"#4B8078"],[2.26,Coast.spring.radius,"#F4D07D"]]){
          quad(ground,polar(inside,a,.207),polar(inside,b,.207),polar(outside,b,.207),polar(outside,a,.207),c);
        }
      }
      for(let k=0;k<8;k++){
        const a=k*TAU/8,b=k%2!==0;
        const tip=polar(b?1.79:2.15,a,.227),foot=polar(.49,a,.227);
        tri(ground,foot,polar(1,a+.288,.227),tip,b?"#A3D3BF":"#FFE392");
        tri(ground,tip,polar(1,a-.288,.227),foot,b?"#669B99":"#CD8641");
      }

      // Keep the two prey silhouettes and the middle of the road clear.
      for(let j=0;j<178;j++){
        const x=cx+(random()-.5)*49,z=cz+(random()-.6)*30;
        if(Math.hypot(x-cx,z-cz)<3.4||onPaving(x,z,.83)||nearRoad(x,z,1.73)||nearSite(x,z,2.63))continue;
        if(buildings.some(p=>Math.hypot(p.x-x,p.z-z)<2.82))continue;
        const h=Coast.height(i,x,z);
        if(j%4===0)stone(ground,x,h-.089,z,.20+random()*.28,.17+random()*.21,.24+random()*.14,stoneCols[j%5],j+54);
        if(j%3!==0)place("thrift",x,z,random()*TAU,.71+random()*.84,h-.014,true);
        for(let k=0;k<7;k++){
          const dx=x+(random()-.5)*1.68,dz=z+(random()-.5)*.92,y=Coast.height(i,dx,dz)-.03;
          const w=.025+random()*.024,bend=.18*random(),height=.15+random()*.186;
          const start=[dx-w,y,dz],end=[dx+w,y,dz];
          const left=[dx+bend*.24-w*.66,y+.62*height,dz+.03],right=[left[0]+w*1.32,left[1],left[2]];
          quad(ground,start,left,right,end,"#8a934c");
          tri(ground,left,[dx+bend,y+height,dz+.12],right,["#bdcc73","#d6d385","#9bc464","#b5c95c"][k%4]);
        }
      }
    }

    function insetPavers(g,i,x,z,ux,uz,lift,j) {
      const dist=Math.hypot(x-Coast.warps.port[0],z-Coast.warps.port[1]);
      if(dist<3.06||dist>22)return;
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

    function road(g,i,points,rng,junctions,lift) {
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
      let old,oldColors;
      for(let j=0;j<line.length;j++) {
        const [x,z]=line[j],a=line[Math.max(0,j-1)],b=line[Math.min(line.length-1,j+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;
        const offsets=[-1.64,-1.28,-.64,0,.64,1.28,1.64];
        const row=offsets.map((side,k)=>{
          const offset=side+(k===0||k===offsets.length-1?(rng()-.5)*.28:.045*Math.sin(j*.68));
          const vx=x-dz/l*offset,vz=z+dx/l*offset;
          return [vx,Coast.height(i,vx,vz)+lift,vz];
        });
        const paint=row.map(([x,,z],k)=>{
          if(k!==0&&k!==row.length-1)return bed;
          let dist=2;
          for(const [a,b] of junctions){
            if(x<Math.min(a[0],b[0])-2||x>Math.max(a[0],b[0])+2||
               z<Math.min(a[1],b[1])-2||z>Math.max(a[1],b[1])+2)continue;
            dist=Math.min(dist,coastSegmentDistance(x,z,a,b));
            if(dist<=1.13)break;
          }
          return mix(bed,outer,Math.min(1,Math.max(0,(dist-1.13)/.48)));
        });
        if(old)for(let k=0;k<offsets.length-1;k++){
          paintedFace(g,old[k],row[k],row[k+1],oldColors[k],paint[k],paint[k+1]);
          paintedFace(g,old[k],row[k+1],old[k+1],oldColors[k],paint[k+1],oldColors[k+1]);
        }
        if(j%3===0) {
          const s=(rng()-.5)*2.7,xx=x-dz/l*s,zz=z+dx/l*s,sz=.10+rng()*.15;
          if(i.id!=="port"||Math.hypot(xx-Coast.warps.port[0],zz-Coast.warps.port[1])>2.6)
            stone(g,xx,Coast.height(i,xx,zz)+lift+.008,zz,sz*.92,.042,sz*.57,j%2?"#BAAC8B":"#D2BFA1",j+1);
        }
        if(i.id==="port")insetPavers(g,i,x,z,dx/l,dz/l,lift,j);
        old=row;oldColors=paint;
      }
    }
    const footings={chartHouse:[3.3,2.29],tideLight:[2.82,2.82],cottage:[2.30,1.79],saltpan:[3.10,1.75],kiln:[2.02,2.02],mill:[2.27,2.27],orrery:[2.75,2.75],beacon:[2.74,2.74]};
    for(const i of Coast.islands) {
      if(i.id==="guild"||i.survey)continue;
      ground(i);
      const details=take(i.id,"trail",i.name+" / paths"), roads=Coast.paths(i),rng=CoastArt.rng(i.seed*9239);
      const foundations=take(i.id,"structure",i.name+" / foundations");
      const segments=roads.map(p=>p.slice(1).map((v,k)=>[p[k],v]));
      roads.forEach((path,j)=>road(details,i,path,rng,segments.filter((_,k)=>k!==j).flat(),.125+j*.005));
      const plan=Coast.layout[i.id];
      function place(key,x,z,yaw,scale,y=Coast.floor(x,z),detail=false) {
        props.push({key,x,z,y,yaw,scale,zone:i.id,detail});
      }
      for(const {key,x,z,yaw,scale,model} of plan.landmarks){
        let y=Coast.height(i,x,z);
        const base=footings[model]||footings[key];
        if(base){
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
        const [ox,oz,rx,rz,angle]=basin,salt=i.id==="salt",patch=take(i.id,"water","Inshore pool");
        const cx=i.x+ox,cz=i.z+oz,cs=Math.cos(angle),sn=Math.sin(angle);
        function poolPoint(t,r,y){
          let x=Math.cos(t),z=Math.sin(t);
          if(salt){x=Math.sign(x)*Math.abs(x)**(1/3);z=Math.sign(z)*Math.abs(z)**(1/3);}
          return [cx+r*(cs*x*rx-sn*z*rz),y,cz+r*(sn*x*rx+cs*z*rz)];
        }
        const rings=[[.0001,"#528F8A"],[.66,"#76ADA0"],[.94,"#A9CCAD"],[1.18,"#C2CAA2"]];
        if(salt)["#B77981","#D59695","#E6B6A4","#E8D3B4"].forEach((c,j)=>rings[j][1]=c);
        for(let k=0;k<48;k++)for(let j=1;j<rings.length;j++){
          const [r0,c0]=rings[j-1],[r1,c1]=rings[j],a=k*TAU/48,b=(k+1)*TAU/48;
          const A=poolPoint(a,r0,.76),B=poolPoint(b,r0,.76),C=poolPoint(b,r1,.76),D=poolPoint(a,r1,.76);
          paintedFace(patch,A,B,C,color(c0),color(c0),color(c1));paintedFace(patch,A,C,D,color(c0),color(c1),color(c1));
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
      // Curved stone paving gives port traffic and quarry yards a different surface from the trails.
      if(["port","kiln","star","bell"].includes(i.id)){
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
      const sections=Array.from({length:Math.max(1,Math.ceil(b.length/32))},()=>({
        rail:take(zone,"structure",b.name),
        wood:timber?Object.assign(take(zone,"timber",b.name+" / boards"),{uvs:[]}):null
      }));
      buildPassage(b,props,t=>sections[Math.min(sections.length-1,Math.floor(t*sections.length))]);
    }
    return {groups,props,guides};
  }
  function buildPassage(b,props,section) {
    const r=rng(531+b.name.charCodeAt(0)),timber=!!section(0).wood;
    const point=(t,side=0,dy=0)=>{
      const p=Coast.crossing(b,t);return [p.x-p.dz*side,p.y+dy,p.z+p.dx*side];
    };
    if(b.style==="shoal"){
      const basalt=b.from==="tide"&&b.to==="kiln";
      const surf=basalt?["#5C7475","#778987","#8E9B8D","#9D9D8E","#86918A","#7A8985","#697F80"]:
        b.from==="reed"?["#9A9990","#C6AF96","#C9AE8F","#D2B698","#BCAB8C","#CAB296","#939F95"]:
        ["#7B8C81","#A6A58B","#A4A47E","#BFB194","#A1A37E","#B5A487","#809184"];
      const n=Math.ceil(b.length/1.00);let old;
      for(let j=0;j<=n;j++){
        const t=j/n,w=Coast.widthAt(b,t)*.5,g=section(t).rail;
        const row=[[-w-2.2,-2.7],[-w-.48,-.41],[-w,.00],[-w*.60,.035],[w*.60,.035],[w,0],[w+.48,-.44],[w+2.2,-2.7]].map(([off,y])=>point(t,off,y));
        if(old)for(let k=0;k<row.length-1;k++)quad(g,old[k],row[k],row[k+1],old[k+1],surf[k],.97+r()*.06);
        old=row;
        if(j%4===0){
          const side=(j%8?-1:1)*(w+.43),[x,y,z]=point(t,side,-.35);
          if(basalt){
            for(let k=0;k<3;k++)column(g,x+r()*.78,y-.90,z+r()*.78,.41,.43,1.02+r()*.66,["#566D70","#758784","#647677"][k],6);
          }else props.push({key:"crag",x,y,z,yaw:r()*TAU,scale:.56+r()*.48,zone:null,detail:false});
        }
        if(j%5===0){
          const [x,y,z]=point(t,(j%10?1:-1)*(w-.38),.02);
          props.push({key:"reeds",x,y,z,yaw:r()*TAU,scale:.7,zone:null,detail:true});
        }
      }
      return;
    }
    const steps=Math.ceil(b.length/(timber?.52:1.23));
    for(let j=0;j<steps;j++){
      const {rail:g,wood}=section((j+.5)/steps);
      const p=Coast.crossing(b,(j+.5)/steps),yaw=Math.atan2(-p.dx,p.dz);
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
        for(const off of [-1,1]){const [x,y,z]=point((j+.5)/steps,off,.016);box(g,x,y,z,.13,.12,b.length/steps+.11,"#657273",yaw);}
      }
    }
    const bays=Math.ceil(b.length/(timber?4.1:6.4));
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
  return {landscape,rng,color,courses,onPaving};
}
const CoastArt=makeCoastArt();
