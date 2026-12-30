"use strict";
// East pier survey. Local metres, Y up. The two roads share their centre
// lines, heights and masonry courses with the scene and the walking graph.
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateBridle=factory();
})(function(){
  const {abs,min,max,hypot,sin,cos,ceil,floor,PI}=Math;
  const clamp=t=>max(0,min(1,t));
  function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t);}
  const dist=(p,q)=>hypot(p[0]-q[0],p[2]-q[2]);
  const rounded=a=>a.map(v=>+v.toFixed(6));
  const fork=[121,40.7,-112];
  const ascent=[
    [155.04,2.016,18.91],[167,3.81,20.2],[179,5.7,16.25],[187.5,8.1,4.5],
    [188.2,10.66,-16.2],[181.6,13.32,-36.8],[174.2,14.4,-44],
    [168.3,15.86,-37.2],[171.1,18.04,-23.5],[176,20.04,-10.8],
    [172.9,21.37,-4.7],[166.9,22.54,-8.6],[160.5,25.63,-30],
    [156.1,29.32,-55.5],[145.6,34.11,-84],[132,38.32,-104],fork,
    [115.7,42.29,-105],[113.6,44.53,-94],[119.4,46.79,-85.5],
    [133.25,49.71,-77.2],[139.15,51.75,-68.4],[133.85,53.29,-63],
    [120.9,56.12,-68.5],[114.45,57.74,-63.45],[120.25,60.09,-55.4],
    [134.82,63.66,-49.5],[140.3,65.73,-42.15],[134.58,67.54,-35.82],
    [124.12,69.83,-40.63],[119.6,71.75,-33.97],[130.16,74.8,-25.55],
    [141.3,77.36,-22.16],[146,78.6,-16.4],[146,78.6,-9.5]
  ];
  const ridge=[fork,[113.5,42.2,-119],[96,45.32,-126],[75,48.51,-132],
    [54,50.33,-143],[29,48.82,-153],[13,46.74,-153.3],[7.89,46.086,-153]];
  // Cubic tangents are scaled to the local chord. A long hillside run
  // cannot pull a short switchback outside the surveyed mountain.
  function curve(points){
    const path=[points[0]];
    for(let i=1;i<points.length;i++){
      const a=points[i-2]||points[0],p=points[i-1],q=points[i],b=points[i+1]||q;
      const length=dist(p,q),n=ceil(length/(length<10?1.58:3.35));
      const u=length/dist(a,q),v=length/dist(p,b);
      for(let k=1;k<n;k++){
        const t=k/n,s=1-t;
        path.push(rounded(p.map((x,j)=>q[j]===x?x:x+(q[j]-x)*t*t*(3-2*t)
          +t*s*(s*u*(q[j]-a[j])-t*v*(b[j]-x)))));
      }
      path.push(q);
    }
    return path;
  }
  const climb=curve(ascent),spur=curve(ridge);
  const main=[[146,1.62126,17],[149.59,1.71173,17.46],[153.2,1.89635,18.42],...climb];
  const branch=[...spur,[6,45.82957,-152],[6.5,44.82082,-149]];
  const rows=[],floors=[],walls=[],trees=[],courses=[];
  const views=[[174.2,14.66,-48.04],[110.47,57.94789,-63.65]];
  const band=(x,z)=>"bridle:"+floor(x/28)+":"+floor(z/28);
  function put(kind,m){
    const a=rounded(m);
    rows.push([kind,a,band(a[3],a[11])]);
    return a;
  }
  function slab(kind,p,q,width,thick=.31){
    const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],s=width/(dist(p,q)*5);
    // The final stones share the crossfall of the old street's top panel.
    const bank=(-.05253*dz+.355424*dx)*s*smooth(16,8,(p[0]+q[0])/2);
    const m=put(kind,[dz*s,0,dx/5,(p[0]+q[0])/2, bank,thick/.31,dy/5,(p[1]+q[1])/2,
      -dx*s,0,dz/5,(p[2]+q[2])/2, 0,0,0,1]);
    floors.push(rounded([m[3],m[11],2.5*m[0],2.5*m[8],2.5*m[2],2.5*m[10],m[7],2.5*m[4],2.5*m[6],2]));
  }
  const between=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
  function rail(p,q){
    const count=ceil(dist(p,q)/3.88);
    for(let i=0;i<count;i++){
      const a=between(p,q,i/count),b=between(p,q,(i+1)/count),l=dist(a,b);
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
      const m=put("rail",[dx/3.55,0,-dz/l,(a[0]+b[0])/2, dy/3.55,1,0,(a[1]+b[1])*.5,
        dz/3.55,0,dx/l,(a[2]+b[2])/2, 0,0,0,1]);
      walls.push(rounded([m[3],m[11],dx*.5,dz*.5,-dz*.18/l,dx*.18/l,max(a[1],b[1])+1.26]));
    }
  }
  function joint(path,i){
    const p=path[i],a=path[i-1]||p,b=path[i+1]||p;
    const dir=(x,z)=>{const l=hypot(x,z);return [x/l,z/l];};
    const u=a===p?dir(b[0]-p[0],b[2]-p[2]):dir(p[0]-a[0],p[2]-a[2]);
    const v=b===p?u:dir(b[0]-p[0],b[2]-p[2]);
    const d=1+u[0]*v[0]+u[1]*v[1];
    const dx=(u[1]+v[1])/d,dz=-(u[0]+v[0])/d;
    const apron=3.5*smooth(9,1,min(dist(p,ascent[6]),dist(p,ascent[24])));
    return {point:(s,h=0)=>[p[0]+dx*s,p[1]+h,p[2]+dz*s],turn:abs(dx*u[0]+dz*u[1]),apron};
  }
  function pave(path,w){
    const line=path.map((p,j)=>joint(path,j));
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],len=dist(a,b),u=line[i-1],v=line[i];
      const bay=max(u.apron,v.apron);
      const lo=between(a,b,-(.012+u.turn*(w+bay))/len),hi=between(a,b,1+(.012+v.turn*(w+bay))/len);
      for(const p of [lo,hi]){
        p[0]-=(b[2]-a[2])*bay/(2*len);p[2]+=(b[0]-a[0])*bay/(2*len);
      }
      slab("paving",lo,hi,2*w+bay,a[1]>70&&a[2]> -34?1.52:.31);
      courses.push({a,b,w,len});
      for(const s of [-1,1]){
        const p=u.point(s*(w-.08)-(s<0?u.apron:0),.023);
        const q=v.point(s*(w-.08)-(s<0?v.apron:0),.023);
        if(min(dist(p,fork),dist(q,fork))<6.2||path===spur&&(i<3||i>path.length-4))continue;
        if(path===climb&&i<4)continue;
        slab("sill",p,q,.31,.415);
        rail(p,q);
      }
    }
  }
  pave(climb,2.36);
  pave(spur,2.08);
  // A low stone seat plinth faces back down the first, sheltered bend.
  // Keep the outer edge of the upper lookout open to the old town.
  slab("sill",[174.2,14.66,-49.28],[174.2,14.66,-47.53],2.61,.44);
  put("lu-bench",[.91,0,0,174.2,0,.91,0,14.642,0,0,.91,-48.81,0,0,0,1]);
  walls.push([174.2,-48.81,1.03,0,0,.322,15.59]);
  for(const [x,y,z] of views){
    for(const s of [-1,1]){
      const X=x+(x>150?s*1.97:0),Z=z+(x<150?s*1.97:0);
      const ground=floors.reduce((h,[a,b,u,v,m,n,k,i,j])=>{
        const det=u*n-v*m,U=((X-a)*n-(Z-b)*m)/det,V=((Z-b)*u-(X-a)*v)/det;
        return abs(U)<=1&&abs(V)<=1?max(h,k+i*U+j*V):h;
      },-Infinity);
      if(!Number.isFinite(ground))continue;
      put("urn",[.91,0,0,X,0,.91,0,ground-.035,0,0,.91,Z,0,0,0,1]);
      trees.push([X,Z,.345,ground+.91]);
    }
  }
  // The last landing passes through a measured opening between two
  // columns of the existing blue-roofed gallery, above the east pier.
  slab("paving",[146,78.6,-9.54],[146,78.6,-3.42],2.94,1.22);
  for(const s of [-1,1]){
    rail([146+s*2.28,78.6,-9.5],[146+s*1.31,78.6,-8.51]);
    rail([146+s*1.31,78.6,-8.51],[146+s*1.31,78.6,-3.45]);
  }
  function top(x,z,y){
    if(abs(y-78.6)<.29&&abs(x-146)<.88&&z>=-10&&z<=-1.8)return {y:78.6,kind:"top"};
    return null;
  }
  // Bearing arches extend into the pier at one end and the hillside at
  // the other. The lower bays disappear progressively into the slope.
  function arcade(m){
    put("backarcade",m);
    // The aqueduct scan has an open water channel. Close it with stone
    // courses under the feet of each consecutive row of piers.
    const pitch=27.86/5;
    for(let i=-2;i<=2;i++){
      const u=i*pitch;
      put("sill",[m[0]*pitch/5,0,m[2]*.46,m[3]+m[0]*u,
        m[4]*pitch/5,.79,0,m[7]+m[4]*u+m[5]*10.045,
        m[8]*pitch/5,0,m[10]*.46,m[11]+m[8]*u,0,0,0,1]);
    }
  }
  for(let j=0;j<8;j++)arcade([0,0,1.21,146, 0,.975,0,77.48-9.835*(j+1),
    -.71,0,0,-14.9, 0,0,0,1]);
  // A second arcade follows the rising curve into the head of the pier.
  // It allows the ridge below it to run down into the grass on both sides.
  for(let j=0;j<6;j++)arcade([28.5/27.86,0,-.78,131.95,
    6.54/27.86,.975,0,74.20-9.835*(j+1),11.84/27.86,0,1.60,-26.32, 0,0,0,1]);
  for(const side of [-1,1])for(let j=0;j<5;j++){
    const h=2.8+.87*cos(j*4.55+side);
    put("ivy",[0,0,side*2.12,146+side*2.45, 0,h,0,77.2-j*9.82,
      -side*1.52,0,0,-13.7+sin(j*3.1)*2.7, 0,0,0,1]);
  }
  const bins=new Map();
  function cell(x,z){return floor(x/8)+100*floor(z/8);}
  for(const c of courses){
    const {a,b,len}=c;
    c.dx=(b[0]-a[0])/len;c.dz=(b[2]-a[2])/len;
    const r=33;
    for(let k=floor((min(a[0],b[0])-r)/8);k<=floor((max(a[0],b[0])+r)/8);k++)
      for(let j=floor((min(a[2],b[2])-r)/8);j<=floor((max(a[2],b[2])+r)/8);j++){
        const id=k+100*j;
        if(!bins.has(id))bins.set(id,[]);
        bins.get(id).push(c);
      }
  }
  // A short shoulder seats the outside edge of each fitted panel, including
  // the two widened overlooks. The final raised landing rests on arches.
  const bed=new Map();
  for(const [x,z,a,b,c,d,y,u,v] of floors){
    const w=hypot(a,b),l=hypot(c,d);
    if(w<1.6||x>142&&x<151&&z> -17)continue;
    const slab={x,z,y,u,v,w,l,ax:a/w,az:b/w,bx:c/l,bz:d/l};
    const r=w+l+4;
    for(let i=floor((x-r)/8);i<=floor((x+r)/8);i++)for(let j=floor((z-r)/8);j<=floor((z+r)/8);j++){
      const id=i+100*j;
      if(!bed.has(id))bed.set(id,[]);
      bed.get(id).push(slab);
    }
  }
  function footing(x,z){
    const set=bed.get(cell(x,z));
    if(!set)return;
    let nearest=16,high=-Infinity;
    for(const b of set){
      const dx=x-b.x,dz=z-b.z,u=dx*b.ax+dz*b.az,v=dx*b.bx+dz*b.bz;
      const d=max(0,abs(u)-b.w)**2+max(0,abs(v)-b.l)**2;
      if(d>nearest)continue;
      const h=b.y+b.u*max(-1,min(1,u/b.w))+b.v*max(-1,min(1,v/b.l));
      high=d<nearest?h:max(h,high);nearest=d;
    }
    if(high===-Infinity)return;
    const d=Math.sqrt(nearest);
    return {d,y:high-.134-.13*d};
  }
  function sample(x,z){
    const set=bins.get(cell(x,z));
    if(!set)return null;
    let total=0,sum=0,near=Infinity,grade=0;
    for(const {a,b,dx,dz,len} of set){
      const u=x-a[0],v=z-a[2],s=min(len,max(0,u*dx+v*dz));
      const d=(u-s*dx)**2+(v-s*dz)**2;
      if(d>1024)continue;
      const y=a[1]+(b[1]-a[1])*s/len;
      if(d<near){near=d;grade=y;}
      const k=(1-d/1024)/(d+7),weight=len*k*k;
      total+=weight;sum+=y*weight;
    }
    if(!total)return null;
    const d=Math.sqrt(near);
    return {d,y:grade+(sum/total-grade)*smooth(2.7,6,d)};
  }
  function profile(x,z){
    if(x<=8||z>=29||x<90&&z>=-108||x<=141&&z>=-9&&z<=9)return;
    const base=footing(x,z);
    const p=sample(x,z);
    if(!p)return;
    const north=smooth(108,121,-z);
    const west=smooth(91,115,x)*smooth(95,83,-z);
    const edge=max(west,north,smooth(106,113,x))*smooth(8,10,x);
    const toe=149-3*smooth(3,16,z);
    const apron=smooth(toe,toe+9,x)*smooth(29,23,z);
    const back=smooth(8,20,-z);
    const reach=max(apron,back);
    const fade=1-smooth(3,32-20*north,p.d);
    const texture=smooth(3,9,p.d)*(.71*sin(x*.33+z*.15)+.46*cos(z*.44-x*.13));
    const shelf=base?smooth(3.5,.73,base.d)*smooth(8,10,x):0;
    const cut=1-smooth(50,69,p.y)*(1-smooth(7,34,-z));
    const weight=(edge*reach*fade*(1-shelf)+shelf)*cut;
    if(weight<.0001)return;
    const y=p.y-.17+texture;
    return {weight,level:weight*(base?y+(base.y-y)*shelf:y),fixed:shelf===1&&cut===1};
  }
  // Smooth the free hillside between surveyed courses. Keep both the
  // elevation and its blend with the original meadow so the old city,
  // the foot of the pier and the two existing street sockets stay fixed.
  const x0=6,z0=-187,nx=437,nz=441;
  let levels,weights;
  function slope(){
    levels=new Float32Array(nx*nz);weights=new Float32Array(nx*nz);
    const free=[];
    for(let j=1;j<nz-1;j++)for(let i=1;i<nx-1;i++){
      const k=i+j*nx,p=profile(x0+i*.5,z0+j*.5);
      if(!p)continue;
      levels[k]=p.level;weights[k]=p.weight;
      if(!p.fixed)free.push(k);
    }
    for(let pass=0;pass<94;pass++){
      const step=pass%2?-1:1;
      for(let j=step>0?0:free.length-1;j>=0&&j<free.length;j+=step){
        const k=free[j];
        levels[k]=(levels[k-1]+levels[k+1]+levels[k-nx]+levels[k+nx])*.25;
        weights[k]=(weights[k-1]+weights[k+1]+weights[k-nx]+weights[k+nx])*.25;
      }
    }
  }
  function adjust(x,z,h){
    const u=(x-x0)*2,v=(z-z0)*2;
    if(u<0||v<0||u>=nx-1||v>=nz-1)return h;
    if(!levels)slope();
    const a=u-floor(u),b=v-floor(v),k=floor(u)+floor(v)*nx;
    const value=g=>(g[k]*(1-a)+g[k+1]*a)*(1-b)+(g[k+nx]*(1-a)+g[k+nx+1]*a)*b;
    return h*(1-value(weights))+value(levels);
  }
  // The exported hillside has a coarser triangulation than the road bed.
  // Recess roots at the surveyed cut edges by the measured drop in metres.
  const recess={4:.11,37:.29,64:.40,67:.72,70:.14,103:.1,106:.21,115:.69,118:.77,121:.13,154:.39,163:.34,166:.68};
  function root(key,x,y,z,a,h){
    const c=cos(a)*h,s=sin(a)*h;
    put(key,[c,0,s,x,0,h,0,y,-s,0,c,z,0,0,0,1]);
    if(key==="clump")return;
    const oak=key==="grove",pine=key==="pine";
    const u=oak?.086:pine?.01:.012,v=oak?.024:pine?0:-.021;
    trees.push(rounded([x+c*u+s*v,z-s*u+c*v,h*((oak||pine)?.066:.062),y+h]));
  }
  function plant(path,w,phase){
    for(let i=4;i<path.length-4;i+=3){
      const a=i*2.41+phase,p=path[i];
      if(dist(p,fork)<8||dist(p,ascent[6])<9||dist(p,ascent[24])<9)continue;
      const [x,,z]=joint(path,i).point((w+.43)*(sin(a)<0?-1:1));
      const support=footing(x,z);
      if(!support||support.d<.23||!profile(x,z)?.fixed)continue;
      const key=i%2===0?"clump":i===115?"cypress":i%5===0?"grove":i%7===0?"cypress":"spire";
      const h=key==="clump"?.74+.21*sin(a):key==="grove"?4.38:6.43+1.62*sin(3*a);
      root(key,x,support.y-(key==="clump"?.06:.12)-(recess[i]||0),z,a,h);
    }
  }
  plant(climb,2.36,0);plant(spur,2.08,1.4);
  // Two small stands at the foot of the escarpment, clear of the arch.
  root("pine",91.9,4,-43.3,.8,8.2);
  root("grove",91.8,2.4,-39.6,.46,6.8);
  root("cypress",93.55,2.88,-34.1,-.04,8.7);
  root("spire",91.3,1.66,-31.4,-.02,6.2);
  root("spire",109,2.53,-8.6,1.22,9.5);
  root("grove",111.8,2.56,-8.8,1.3,7.4);
  root("cypress",115.5,2.82,-8.25,1.37,10.1);
  root("pine",119.3,2.96,-8.9,1.45,6.6);
  // On exposed stone the trailing stems follow the measured inclination
  // and aspect of each part of the face, including its southward turn.
  const vines=[
    [100.35,29.05,-65.11,.05,3.74,1.04,.43],[100.54,29.16,-63.25,.09,2.67,1.04,.4],
    [100.73,29.11,-61.39,.14,1.77,1.04,.38],[100.91,28.78,-59.53,.19,4.22,1.04,.37],
    [109.75,45.32,-47.33,.05,2.11,1.57,.36],[109.64,45.17,-44.5,-.08,4.94,1.57,.32],
    [109.53,45.8,-41.66,-.11,4.91,1.57,.29],
    [106.64,29.5,-27.49,.46,2.37,1.4,.29],[108.23,30.61,-25.53,.64,5.71,1.4,.3],
    [109.82,29.94,-23.56,.86,1.88,1.4,.3],[111.41,27.65,-21.59,1.04,4.41,1.4,.3],
    [125.84,36.86,-20.67,1.48,3.38,1.77,.27],[129,36.32,-20.29,1.51,4.14,1.77,.27],
    [132.17,35.42,-19.91,1.53,6.67,1.77,.26],[135.34,34.56,-19.52,1.52,2.03,1.77,.26]
  ];
  for(const [x,y,z,a,h,w,grade] of vines){
    const c=cos(a),s=sin(a),run=h*grade;
    put("ivy",[s*w,c*run,-c*2.8,x,0,h,0,y,c*w,-s*run,s*2.8,z,0,0,0,1]);
  }
  function retain(kind,m,band){
    if(band==="patrol"&&kind==="rail"&&m[11]<0&&abs(m[3]-146.675)<.05)return false;
    if(!["pine","grove","spire","cypress","clump","grass","blade","urn"].includes(kind))return true;
    const x=m[3],z=m[11];
    if(x<9||z>29||abs(z)<9&&x<163)return true;
    const p=profile(x,z);
    return !p||p.weight<.02;
  }
  return {main,branch,views,rows,walls,trees,floors,top,adjust,retain};
});
