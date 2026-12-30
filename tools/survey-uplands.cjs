"use strict";
// Bake the ground between the existing, independently streamed districts.
// The saved points, thresholds, roads and chapter controls stay in world metres.
// Run with node tools/survey-uplands.cjs after changing any neighbouring survey.
const fs=require("node:fs"),path=require("node:path");
const {Coast:C,ctx}=require("../tests/helpers/campaign.cjs")({hero:"knibbs",survey:true});
const {min,max,floor,ceil,hypot,sin,cos,abs,sqrt,round,PI}=Math;
const clamp=(u,a=0,b=1)=>min(b,max(a,u));
const smooth=(a,b,u)=>{const t=clamp((u-a)/(b-a));return t*t*(3-2*t);};
const mix=(a,b,t)=>a+(b-a)*t;
const dot=(a,b,c,d)=>a*c+b*d;
const dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1]);
const xy=(b,t,d=0)=>{const p=C.crossing(b,t);return [p.x-p.dz*d,p.z+p.dx*d];};
// These are watersheds, not road widths. In particular the western uplands
// join the windmill fields from the head of the valley as far as the aqueduct.
// The stream intersects the existing tidal ward only at its old ford.
const hills=[
  {to:"lusgate",name:"蓝草丘陵",size:1,river:0,
   rim:[[-1162,318],[-1127,278],[-1058,279],[-997,315],[-896,330],[-808,333],
     [-752,363],[-741,417],[-718,462],[-757,531],[-857,524],[-935,545],
     [-1004,568],[-1054,588],[-1082,581],[-1108,553],[-1130,548],[-1142,494],
     [-1175,460],[-1149,420],[-1173,375]],
   ridges:[[-986,411,40,26,5],[-1064,444,33,42,6],[-1093,478,24,24,-3],[-920,428,30,48,8],[-851,421,37,47,-5]],
   ways:[
    [[-1016,358],[-1038,371],[-1069,356],[-1098,365],[-1113,395],[-1104,427],[-1084,452],[-1052,463],[-1028,482],[-1007,493]],
    [[-1026,408],[-1002,429],[-969,436],[-944,422],[-930,395],[-934,377],[-962,371],[-995,358],[-1009,346]],
    [[-1104,427],[-1073,410],[-1057,407],[-1031,406]],
    [[-1028,482],[-1029,493],[-1026.7,503.5],[-1025.6,510],[-1025.1,516],[-1027.6,520.2],
      [-1035,522.5],[-1043.3,525.8],[-1047.3,530.3],[-1047.6,534.7],[-1045.8,537.7],
      [-1041.8,538.9],[-1036.918,537.89],[-1031,537.9],[-1023.3,541],[-1016,547],[-1012,550]]]},
  {to:"guild",name:"磨河两岸",size:1,river:6,
   rim:[[-498,64],[-451,37],[-403,48],[-370,64],[-336,89],[-324,113],[-284,141],
     [-305,224],[-345,300],[-372,277],[-392,238],[-441,219],[-462,198],[-518,188]],
   ridges:[[-364,177,19,34,2.4],[-348,109,17,18,2.2],[-414,72,28,35,1],[-461,194,34,30,1.7]],
   ways:[
    [[-324,139],[-342,154],[-369,160],[-388,149],[-393,136]],
    [[-420,134],[-425,122],[-425.8,108],[-423.5,96],[-428,100],[-431.8,112],[-440,134]]]},
  {to:"north-ebisdo",name:"潮退长洲",size:1,river:8,
   rim:[[-302,126],[-298,81],[-339,42],[-352,-3],[-333,-26],[-355,-58],[-402,-94],
     [-386,-131],[-412,-182],[-387,-220],[-312,-206],[-261,-172],[-250,-130],[-221,-92],
     [-240,-53],[-221,-23],[-202,29],[-173,60],[-184,113],[-235,128]],
   ridges:[[-288,44,21,28,2.6],[-236,19,12,30,1.8],[-353,-106,30,25,3.5],[-278,-101,23,39,1.7]],
   ways:[
    [[-240,91],[-256,76],[-284,56],[-296,36],[-289,11],[-266,-7]],
    [[-286,-50],[-310,-59],[-331,-70],[-343,-87],[-336,-110],[-310,-108]],
    [[-288,-56],[-275,-78],[-281,-100],[-302,-125],[-329,-150]]]},
  {to:"plorant",name:"紫坡谷地",size:1,river:5,
   rim:[[-1409,134],[-1350,86],[-1291,89],[-1242,130],[-1170,158],[-1130,205],
     [-1165,272],[-1185,316],[-1229,349],[-1256,332],[-1297,365],[-1335,363],[-1378,289]],
   ridges:[[-1268,160,19,37,4],[-1260,276,36,30,3],[-1201,281,19,25,1.9]],
   ways:[
    [[-1250,225],[-1258,206],[-1280,199],[-1290,207],[-1295,231]],
    [[-1220,221],[-1219,246],[-1209,264],[-1197,254],[-1209,238],[-1211,220]]]}
];
// In the outer hunting grounds the islands and the locks are intentional.
// Alternate headlands, tidal flats and isolated shelves keep the channels
// open. The timber decks and stone locks are the dry way through a stream.
const coves=[
  ["port","reed",15,20,13,9,4],
  ["reed","salt",7,12,14,11,2.3],
  ["salt","sail",11,11,10,13,3.4],
  ["sail","tide",12,7,13,15,5.5],
  ["reed","tide",14,21,11,10,5.5],
  ["port","wood",22,35,16,24,3.3],
  ["wood","bell",12,13,8,18,3.4],
  ["wood","tide",10,9,12,7,2.7],
  ["bell","kiln",11,9,7,10,2.8],
  ["tide","kiln",15,23,20,16,2.9],
  ["kiln","star",9,11,13,8,4]
];
function spline(row,close=false,step=1.7){
  const pts=[];
  for(let j=0;j<row.length-(close?0:1);j++){
    const a=row[j-1]||(close?row.at(-1):row[0]),b=row[j],c=row[(j+1)%row.length];
    const d=row[j+2]||(close?row[(j+2)%row.length]:c);
    const n=ceil(dist(b,c)/step);
    for(let i=0;i<n;i++){
      const u=i/n,v=1-u;
      pts.push(b.map((p,k)=>+((p+(c[k]-p)*u*u*(1+2*v)+u*v*.5*(v*(c[k]-a[k])-u*(d[k]-p))).toFixed(3))));
    }
  }
  pts.push(close?pts[0]:row.at(-1));
  return pts;
}
const sections=hills.map(o=>({...o,b:C.bridges.find(b=>b.to===o.to)}));
for(const [from,to,l,r,q,s,river] of coves){
  const b=C.bridges.find(b=>b.from===from&&b.to===to);
  const rim=[[0,-l*.69],[.21,-l],[.35,-l*.78],[.48,-l*.83],[.64,-q],[.82,-q*1.11],[1,-q*.57],
    [1,s*.61],[.80,s],[.58,s*.8],[.41,r*.77],[.26,r],[.10,r*.86],[0,r*.58]].map(([t,d])=>xy(b,t,d));
  sections.push({b,rim,river,size:.5,name:b.name+"浅岸",ways:[],ridges:[]});
}

// A two-way chamfer pass gives both shores and the road bed a fixed metric
// overlap, even on a tight bend or against the side of a surveyed building.
function distances(mark,w,h){
  const n=w*h,d=new Float32Array(n),q=Math.SQRT2;
  for(let i=0;i<n;i++){
    if(mark(i))continue;
    const a=i%w,b=i>=w;
    d[i]=min(a?d[i-1]+1:1e4,b?d[i-w]+1:1e4,b&&a?d[i-w-1]+q:1e4,b&&a+1<w?d[i-w+1]+q:1e4);
  }
  for(let i=n-1;i>=0;i--){
    const a=i%w,b=i<n-w;
    d[i]=min(d[i],a+1<w?d[i+1]+1:1e4,b?d[i+w]+1:1e4,b&&a+1<w?d[i+w+1]+q:1e4,b&&a?d[i+w-1]+q:1e4);
  }
  return d;
}
function compress(a,w){
  const s=[];
  for(let j=0;j<a.length;j++){
    const d=a[j]-(j%w?a[j-1]:0)-(j>=w?a[j-w]:0)+(j%w&&j>=w?a[j-w-1]:0);
    let u=(d<<1)^(d>>31);
    while(u>=32){s.push(String.fromCharCode(80+(u&31)));u>>>=5;}
    s.push(String.fromCharCode(48+u));
  }
  return s.join("").replace(/0{5,}/g,t=>"~"+t.length.toString(36)+"~");
}
const encode=(n,y)=>n*16384+round(y*100)+1536;
function trace(points,xmin,zmin,size,w,h){
  const paint=new Uint8Array(w*h);
  for(let j=0;j<h;j++){
    const z=zmin+j*size+1e-6,row=[];
    for(let k=1;k<points.length;k++){
      const [x1,z1]=points[k-1],[x2,z2]=points[k];
      if((z1>z)!==(z2>z))row.push(x1+(x2-x1)*(z-z1)/(z2-z1));
    }
    row.sort((a,b)=>a-b);
    for(let k=0;k<row.length;k+=2){
      for(let i=ceil((row[k]-xmin)/size);i<=(row[k+1]-xmin)/size;i++)paint[j*w+i]=1;
    }
  }
  return paint;
}
function segment({b,rim,river,size,ways,ridges,name}){
  const big=size===1,points=spline(rim,true,big?3:1.5);
  const margin=big?16:6;
  const xmin=floor(min(...points.map(p=>p[0])))-margin,zmin=floor(min(...points.map(p=>p[1])))-margin;
  const xmax=ceil(max(...points.map(p=>p[0])))+margin,zmax=ceil(max(...points.map(p=>p[1])))+margin;
  const w=1+(xmax-xmin)/size,h=1+(zmax-zmin)/size,n=w*h;
  const px=j=>xmin+j%w*size,pz=j=>zmin+floor(j/w)*size;
  const m=C.crossing(b,.5);
  const banks=new Uint8Array(n),height=new Float64Array(n),base=new Float64Array(n),strength=new Float64Array(n);
  const paint=trace(points,xmin,zmin,size,w,h),under=new Uint8Array(n),spill=new Uint8Array(n);
  const flood=({x,z})=>{
    if(!river)return false;
    const u=dot(x-m.x,z-m.z,m.dx,m.dz),v=dot(x-m.x,z-m.z,-m.dz,m.dx);
    const bend=big?(b.to==="guild"?5*sin(v*.076)+7*sin(v*.029):4*sin(v*.1)-2.8*sin(v*.063)):1.36*sin(v*.48);
    const fall=smooth(b.width*.48,big?18:9,abs(v));
    const r=river*(1+fall*(.21*cos(.18*v)+.37*sin(v*.081)));
    const offset=u-bend*fall;
    // North of the college ford the guild hill curves west past the
    // axis of the river. Follow its foot instead of crossing the hill.
    if(b.to==="plorant"&&offset>=0&&C.norm(src,x,z)<.993+(9+3*cos(.15*z))/src.rx)return true;
    // Leave a continuous dark current after rounding the two banks.
    // A narrow channel must not close where the mesh crosses it obliquely.
    return abs(offset)<(big?max(4.7,r):r);
  };
  const src=C.byId.get(b.from),dst=C.byId.get(b.to),buffer=distances(i=>paint[i],w,h);
  // Survey the inlet itself. Moving the offshore hall must not reclaim
  // the water beside the west bank of the tidal causeway.
  if(b.from==="reed"&&b.to==="tide"){
    const inlet=trace([[23,67.8],[26,67.8],[26.65,68.5],[26.1,69.5],[24.6,71],[23,71.2],[23,67.8]],
      xmin,zmin,size,w,h);
    for(let j=0;j<n;j++)if(inlet[j])paint[j]=0;
  }
  for(let j=0;j<n;j++){
    if(buffer[j]*size>margin-2)continue;
    const x=px(j),z=pz(j);
    const i=C.land(x,z),d=C.deck(x,z),cross=d?.b===b;
    const native=i===src||i===dst;
    const cut=flood({x,z});
    if(cut)spill[j]=1;
    if((i&&!native)||(d&&!cross))continue;
    // The north quay is a surveyed estuary, with an exposed landing and
    // deep tidal basins inland. Do not turn its interior pools into land.
    if(b.to==="north-ebisdo"&&z+136+57*Math.exp(-(((x+346)/46)**2))+6*sin(.109*x)+4*sin(.27*x)<0)continue;
    if(cross||native){
      const road=cross?(b.banks?C.bankHeight(b,d.t,x,z,d.d):C.deckHeight(b,d.t)):null;
      height[j]=road??(i.id==="guild"?C.westLanding(x,z,C.height(i,x,z)):C.height(i,x,z));
      under[j]=cross?1:2;
      if(cross&&!native&&cut)under[j]=0;
      if(native||cross&&!cut){banks[j]=2;continue;}
    }
    if(!paint[j]||cut)continue;
    const u=dot(x-m.x,z-m.z,m.dx,m.dz);
    const t=b.pass?clamp((z-246)/276):clamp(.5+u/b.length);
    const wish=b.pass?C.deckHeight(b,smooth(.0,1,t)*.25+t*.75):C.deckHeight(b,t);
    let y=wish;
    if(big){
      const salt=b.to==="north-ebisdo"||b.to==="guild";
      const slope=b.pass?1.42:salt?.5:.86;
      y+=slope*(.76*sin(.099*x+.028*z)+.97*cos(.072*z-.031*x)+.27*sin(.18*z-.213*x));
      for(const [a,b,w,d,h] of ridges)y+=h*Math.exp(-(((x-a)/w)**2+((z-b)/d)**2));
      if(b.pass)y+=3*smooth(28,110,abs(x+1012));
      if(salt)y=1.18+.62*(y-1.18);
    }else{
      y=.44+.38*y+.31*cos(.46*x+.14*z)+.23*sin(.27*z-.14*x);
    }
    banks[j]=1;
    height[j]=base[j]=max(.32,y);
  }
  const sea=distances(j=>!banks[j],w,h),land=distances(j=>banks[j]===1,w,h);
  const paved=distances(j=>under[j]===1,w,h),fixed=distances(j=>under[j]===2,w,h);
  // Pin the last metre to the adjoining survey as well. Sampling only
  // the *inside* corners leaves a serrated step where a curved boundary
  // cuts a metre cell diagonally, especially at the tips of an inlet.
  const lip=new Float64Array(n).fill(NaN);
  function tie(j){
    if(!big||min(paved[j],fixed[j])>1.42)return NaN;
    const x=px(j),z=pz(j);
    if(paved[j]<=fixed[j]){
      const {t,d}=C.bankProjection(b,x,z);
      return C.bankHeight(b,t,x,z,d);
    }
    const neighbours=[j-1,j+1,j-w,j+w,j-w-1,j-w+1,j+w-1,j+w+1];
    const k=neighbours.find(q=>under[q]===2);
    if(k===undefined)return NaN;
    const i=C.land(px(k),pz(k));
    if(i===dst&&b.pass){
      const u=x-i.x,v=z-i.z,r=hypot(u/i.rx,v/i.rz);
      // Extrapolate from two points inside the city. The outer mesh
      // itself is cut down under this slope and is not a height source.
      const at=s=>C.height(i,i.x+u*s/r,i.z+v*s/r);
      const y=at(.95994);
      return y+clamp(y-at(.95394),-.76,.76)*clamp((r-.95994)/.006,0,1.5);
    }
    const y=C.height(i,x,z);
    return i?.id==="guild"?C.westLanding(x,z,y):y;
  }
  // Round over small inlets and shear into a rocky bluff above the water.
  // A short stair of a few pixels cannot be a separate walkable pocket.
  for(let j=0;j<n;j++)if(banks[j]===1){
    let y=base[j];
    const beach=b.to==="guild"||b.to==="north-ebisdo"||!big;
    const edge=smooth(0,big?12:5,sea[j]*size);
    if(beach)y=mix(.30,y,edge);
    strength[j]=(big?b.pass?.0007:.009:.065)*smooth(.5,big?9:4,min(paved[j],fixed[j])*size);
    const edgeY=tie(j);
    if(Number.isFinite(edgeY))lip[j]=y=edgeY;
    height[j]=base[j]=y;
  }
  // Solve one screened Laplace patch against both sets of measured edge
  // heights. Fixed samples are never averaged, even across the carriageway.
  const core=Array.from(banks,(_,j)=>j).filter(j=>banks[j]===1);
  // Limit the gradient before relaxing the interior. Two envelopes
  // propagated from the surveyed ground bound the solution near a high
  // ridge. If the two fixed slopes conflict, share the rise between
  // them instead of leaving it all in the last metre at the city lip.
  const lo=new Float64Array(n).fill(-1e3),hi=new Float64Array(n).fill(1e3);
  for(let j=0;j<n;j++)if(banks[j]===2||Number.isFinite(lip[j]))lo[j]=hi[j]=height[j];
  const rate=(b.pass?.49:.46)*size;
  function extend(j,k,r){
    lo[j]=max(lo[j],lo[k]-r);
    hi[j]=min(hi[j],hi[k]+r);
  }
  const diagonal=rate*Math.SQRT2;
  for(let k=0;k<4;k++){
    for(const j of core){
      extend(j,j-1,rate);extend(j,j-w,rate);
      extend(j,j-w-1,diagonal);extend(j,j-w+1,diagonal);
    }
    for(let i=core.length-1;i>=0;i--){
      const j=core[i];
      extend(j,j+1,rate);extend(j,j+w,rate);
      extend(j,j+w-1,diagonal);extend(j,j+w+1,diagonal);
    }
  }
  for(const j of core){
    if(Number.isFinite(lip[j]))continue;
    if(hi[j]<lo[j])lo[j]=hi[j]=(hi[j]+lo[j])*.5;
    height[j]=clamp(height[j],lo[j],hi[j]);
  }
  const sweeps=big?360:44,settle=big?347:sweeps;
  for(let pass=0;pass<sweeps;pass++)for(const j of core){
    if(Number.isFinite(lip[j]))continue;
    let sum=0,count=0;
    if(banks[j-w]){sum+=height[j-w];count++;}
    if(banks[j-1]){sum+=height[j-1];count++;}
    if(banks[j+w]){sum+=height[j+w];count++;}
    if(banks[j+1]){sum+=height[j+1];count++;}
    if(!count)continue;
    const t=strength[j];
    const ideal=(sum+t*base[j])/(count+t);
    const next=height[j]+(ideal-height[j])*(pass<345?1.72:1.08);
    height[j]=pass<settle?clamp(next,lo[j],hi[j]):next;
  }
  // Extend the solved edge into the cut, then put a submerged skirt along
  // the coastline. A small overlap is buried under the native tiles.
  const near=new Float32Array(n),patch=new Int32Array(n);
  for(const j of core){near[j]=height[j];patch[j]=encode(1,height[j]);}
  const outside=[];
  for(let j=0;j<n;j++){
    if(banks[j]===1||land[j]>margin/size-1)continue;
    if(banks[j]===2){
      if(land[j]*size>3.75)continue;
      near[j]=height[j];patch[j]=encode(2,height[j]-.014-.36*smooth(.62,3,land[j]*size));
    }else outside.push(j);
  }
  outside.sort((a,b)=>land[a]-land[b]);
  for(const j of outside){
    let sum=0,k=0;
    for(const q of [j-w,j-1,j+w,j+1,j-w-1,j-w+1,j+w+1,j+w-1]){
      if(patch[q]&&land[q]<land[j]){sum+=near[q];k++;}
    }
    if(!k)continue;
    const edge=tie(j);
    near[j]=Number.isFinite(edge)?edge:sum/k;
    const x=px(j),z=pz(j);
    const f=land[j]*size;
    const ridge=.35+.20*sin(.27*x+.15*z)+.18*cos(.37*z-.112*x);
    const width=big?spill[j]?2.25:7+5*ridge:2.39;
    let level=mix(near[j],-2.12,smooth(big?(spill[j]?.89:1.45):.55,width,f))-.035*f;
    if(f>width+size*2)continue;
    if(Number.isFinite(edge)&&f<size*2)level=edge-.04;
    patch[j]=encode(3,level);
  }
  if(b.pass&&dst.id==="lusgate"){
    // A few steep cuts of the metre grid meet a bilinear height field
    // on the native hill. Fit only the exposed corners
    // of those triangles, holding the town and carriageway fixed.
    const rows=new Map();
    for(let k=0;k<14400;k++){
      const a=k*PI/7200,x=dst.x+.96*dst.rx*cos(a),z=dst.z+.96*dst.rz*sin(a);
      const u=(x-xmin)/size,v=(z-zmin)/size,i=floor(u),j=floor(v);
      if(i<0||i>=w-1||j<0||j>=h-1||C.deck(x,z))continue;
      const l=j*w+i,s=u-i,t=v-j,keys=[l,l+w+1,l+(s>t?1:w)];
      if(keys.some(q=>!patch[q]||banks[q]===0||under[q]===1))continue;
      const weights=[1-max(s,t),min(s,t),abs(s-t)];
      const err=C.height(dst,x,z)*100-keys.reduce((v,q,i)=>v+weights[i]*((patch[q]&16383)-1536),0);
      const row={err};
      for(let r=0;r<3;r++)if(banks[keys[r]]===1){
        const q=keys[r];
        if(!rows.has(q))rows.set(q,[]);
        rows.get(q).push([row,weights[r]]);
      }
    }
    // Coordinate descent in centimetres. Ignore sub-9 cm residuals
    // when selecting vertices and regularize weakly sampled corners.
    const shifts=new Map();
    for(let pass=0;pass<5;pass++)for(const [j,samples] of rows){
      if(!shifts.has(j)&&!samples.some(([r,w])=>abs(r.err)>9&&w>.1))continue;
      const old=shifts.get(j)||0;
      let sum=-.15*old,norm=.15;
      for(const [row,w] of samples){sum+=w*row.err;norm+=w*w;}
      const move=clamp(old+round(sum/norm),-54,54)-old;
      shifts.set(j,old+move);
      for(const [row,w] of samples)row.err-=move*w;
    }
    for(const [j,d] of shifts)patch[j]+=d;
  }
  const paths=ways.map(row=>spline(row,false,3));
  const data=compress(patch,w);
  console.log(name,core.length*size*size,"m²",data.length);
  return {name,from:b.from,to:b.to,x:xmin,z:zmin,size,w,h,data,paths};
}
// A coast is a tracing in world metres. The last few points of each line
// return through the native district. Keep the four river mouths and both
// ends of the guarded pass clear, including their submerged abutments.
const shores=[
  {id:"guild",name:"远麦岬",size:2,
   rim:[[-1260,58],[-1311,64],[-1341,49],[-1373,18],[-1416,-5],[-1426,-21],
     [-1441,-25],[-1442,-37],[-1447,-67],[-1425,-102],[-1418,-144],[-1445,-184],
     [-1478,-197],[-1493,-210],[-1521,-219],[-1541,-237],[-1553,-256],[-1542,-274],
     [-1552,-293],[-1541,-297],[-1537,-319],[-1524,-326],[-1467,-341],[-1434,-368],
     [-1393,-374],[-1334,-406],[-1326,-401],[-1302,-404],[-1267,-427],[-1182,-476],
     [-1149,-482],[-1106,-506],[-1094,-518],[-1087,-542],[-1056,-552],[-1048,-550],
     [-1023,-549],[-1018,-533],[-1036,-487],[-1023,-461],[-1040,-424],[-1034,-406],
     [-1017,-410],[-1008,-431],[-997,-439],[-1000,-446],[-984,-458],[-974,-481],
     [-963,-520],[-930,-535],[-882,-527],[-872,-518],[-846,-517],[-835,-509],
     [-757,-471],[-718,-462],[-678,-443],[-640,-425],[-615,-421],[-602,-417],
     [-598,-408],[-571,-413],[-552,-407],[-506,-371],[-486,-335],[-464,-331],
     [-443,-304],[-448,-272],[-475,-252],[-476,-220],[-447,-197],[-440,-159],
     [-423,-128],[-412,-116],[-414,-93],[-405,-59],[-396,-23],[-387,-10],
     [-395,14],[-425,35],[-506,26],[-826,-42],[-1148,11]],
   ridges:[[-1462,-278,89,56,20],[-1339,-240,89,109,22],[-1357,-18,67,99,19],
     [-1262,-361,99,54,11],[-1166,-367,79,114,26],[-1074,-476,50,76,18],
     [-1018,-380,63,77,17],[-929,-480,55,83,20],[-857,-407,78,53,11],
     [-736,-402,96,75,20],[-588,-335,122,63,22],[-506,-234,62,85,13],
     [-448,-139,48,69,18],[-416,-25,43,48,8]]},
  {id:"guild",name:"磨河南麓",size:2,
   rim:[[-523,165],[-488,191],[-465,222],[-442,254],[-444,276],[-481,282],
     [-498,303],[-493,311],[-471,300],[-441,298],[-417,307],[-399,327],
     [-374,335],[-367,361],[-386,379],[-431,379],[-457,366],[-491,361],
     [-545,339],[-580,341],[-639,367],[-697,372],[-721,345],[-720,300],
     [-609,239]],
   ridges:[[-666,345,94,44,18],[-534,290,84,62,20],[-456,250,38,68,6],
     [-424,351,58,28,7]]},
  {id:"plorant",name:"紫晶台地",size:2,
   rim:[[-1420,181],[-1416,154],[-1429,147],[-1438,127],[-1460,100],[-1502,77],
     [-1547,58],[-1642,34],[-1671,42],[-1712,38],[-1754,25],
     [-1796,29],[-1809,36],[-1823,37],[-1835,67],[-1837,107],[-1864,154],
     [-1857,173],[-1865,191],[-1881,209],[-1884,239],[-1872,278],[-1856,283],
     [-1839,302],[-1812,316],[-1792,356],[-1771,424],[-1738,486],[-1708,510],
     [-1652,543],[-1594,558],[-1487,521],[-1419,530],[-1369,531],[-1335,552],
     [-1317,574],[-1292,588],[-1231,595],[-1204,572],[-1222,568],[-1267,564],
     [-1290,544],[-1294,520],[-1281,484],[-1293,467],[-1280,444],[-1260,388],
     [-1275,361],[-1312,347],[-1450,305]],
   ridges:[[-1818,162,66,95,7],[-1702,88,89,60,6],[-1610,156,47,120,5],
     [-1749,317,74,78,7],[-1688,454,36,62,3],[-1312,498,44,78,2.3]]},
  {id:"lusgate",name:"日轮长滩",size:1,
   rim:[[-767,556],[-730,527],[-717,519],[-696,477],[-680,454],[-640,463],[-610,471],
     [-601,490],[-589,498],[-556,529],[-530,575],[-537,609],[-571,630],
     [-616,634],[-644,655],[-637,679],[-607,711],[-564,718],[-536,732],
     [-502,750],[-490,783],[-481,818],[-446,857],[-436,875],[-439,898],
     [-419,924],[-428,946],[-463,949],[-493,970],[-535,964],[-550,970],
     [-577,960],[-626,932],[-726,905],[-784,872],[-819,870],[-878,862],
     [-961,823],[-1035,760],[-1067,717],[-1099,696],[-1114,644],[-1103,624],
     [-1081,618],[-1072,611],[-1066,592],[-1054,577],[-1016,574],[-907,559]],
   ridges:[[-682,525,49,82,35],[-629,544,70,62,18],[-592,585,73,48,10],
     [-662,665,57,91,24],[-1060,673,74,76,32],[-980,757,66,79,23],
     [-794,797,58,57,4],[-675,784,80,84,15],[-556,824,77,81,11],
     [-481,908,61,35,5]]}
];

// Solve a shore with a fixed native lip, a hand placed spine and a low
// gradient toward the open sea. The original surveys are read only.
function shore({id,name,rim,size,ridges},previous){
  const island=C.byId.get(id),{rx,rz}=island;
  const limit=id==="lusgate"?.96:.993;
  const points=spline(rim,true,2);
  const xmin=floor(min(...points.map(p=>p[0]))/size)*size-8;
  const zmin=floor(min(...points.map(p=>p[1]))/size)*size-8;
  const w=ceil((max(...points.map(p=>p[0]))+8-xmin)/size)+1;
  const h=ceil((max(...points.map(p=>p[1]))+8-zmin)/size)+1,n=w*h;
  const px=j=>xmin+j%w*size,pz=j=>zmin+floor(j/w)*size;
  const neighbours=[-1,1,-w,w,-w-1,-w+1,w-1,w+1];
  const paint=trace(points,xmin,zmin,size,w,h),bank=new Uint8Array(n);
  const y=new Float64Array(n),target=new Float64Array(n),fixed=new Uint8Array(n),gradeAt=new Float32Array(n);
  const core=[];
  for(let j=0;j<n;j++){
    const x=px(j),z=pz(j),q=hypot((x-island.x)/rx,(z-island.z)/rz);
    if(q<limit){bank[j]=2;continue;}
    if(!paint[j]||C.land(x,z)||C.deck(x,z)||previous.probe(x,z,true))continue;
    bank[j]=1;core.push(j);
  }
  const tide=distances(j=>!bank[j],w,h),native=distances(j=>bank[j]===2,w,h);
  function lip(x,z){
    // Never read the cut-down outer shelf of the scanned city. Project its
    // measured last two courses onto the first seaward row instead.
    if(id!=="lusgate")return C.height(island,x,z);
    const u=x-island.x,v=z-island.z,q=hypot(u/rx,v/rz);
    if(q<limit)return C.height(island,x,z);
    const at=t=>C.height(island,island.x+u*t/q,island.z+v*t/q);
    const y=at(limit-.00001);
    return y+clamp(y-at(limit-.00501),-.63,.63)*(q-limit)/.005;
  }
  const low=new Float64Array(n).fill(-100),high=new Float64Array(n).fill(100);
  for(const j of core){
    const x=px(j),z=pz(j);
    if(native[j]<=1.42){
      fixed[j]=1;
      low[j]=high[j]=y[j]=lip(x,z);
      continue;
    }
    const wash=.77*sin(.087*x+.039*z)+.42*cos(.12*z-.049*x)+.23*sin(.22*x-.21*z);
    let ridge=0;
    for(const [X,Z,a,b,h] of ridges)ridge+=h*Math.exp(-(((x-X)/a)**2+((z-Z)/b)**2));
    const rock=smooth(-.35,.85,sin(.036*x+.028*z)+.6*cos(.083*z-.04*x));
    const inland=smooth(.5,(id==="plorant"?47:27)+11*rock,tide[j]*size);
    const dune=1.34+wash+.48*sin(x*.036-z*.012);
    // Continue the college's upper terrace over the north-west headland.
    // The southern side is low enough to form one long intertidal beach.
    if(id==="plorant")ridge+=max(0,C.height(island,x,z)-1.4);
    const bluff=id==="plorant"?.54+.36*rock:.22+.61*rock;
    let y0=.24+max(.1,dune)*inland+ridge*mix(bluff,1,inland);
    // Carry the surveyed grade several metres past the last native course.
    // The high spurs then take over at different distances along the coast,
    // so there is no common break in slope around the old town perimeter.
    if(native[j]*size<83){
      const u=x-island.x,v=z-island.z,q=hypot(u/rx,v/rz);
      const measured=t=>C.height(island,island.x+u*t/q,island.z+v*t/q);
      const edge=measured(limit-.00001),distance=(q-limit)*rz;
      const grade=clamp((edge-measured(limit-3/rz))/3,-.48,.48);
      const continuation=edge+grade*13*(1-Math.exp(-distance/13));
      const run=52+13*sin(.015*x+.021*z)+12*cos(.033*z-.026*x);
      gradeAt[j]=continuation;
      y0=mix(continuation,y0,smooth(4,run,distance));
    }
    target[j]=y[j]=max(.23,y0);
  }
  // Propagate a grade envelope outward. Screened relaxation then removes
  // the corners of the envelope while holding the measured seam in place.
  const rate=.385*size,diag=rate*Math.SQRT2;
  function bound(j,k,d){
    low[j]=max(low[j],low[k]-d);
    high[j]=min(high[j],high[k]+d);
  }
  for(let pass=0;pass<3;pass++)for(const sign of [-1,1]){
    for(let k=0;k<core.length;k++){
      const j=core[sign<0?k:core.length-1-k];
      if(fixed[j])continue;
      bound(j,j+sign,rate);bound(j,j+sign*w,rate);
      bound(j,j+sign*w-1,diag);bound(j,j+sign*w+1,diag);
    }
  }
  const free=core.filter(j=>!fixed[j]);
  for(const j of free){
    if(low[j]>high[j])low[j]=high[j]=(low[j]+high[j])/2;
    target[j]=y[j]=clamp(y[j],low[j],high[j]);
  }
  const pull=.012*size*size;
  for(let pass=0;pass<142;pass++)for(const j of free){
    let count=0,sum=0;
    if(bank[j-1]){sum+=y[j-1];count++;}
    if(bank[j+1]){sum+=y[j+1];count++;}
    if(bank[j-w]){sum+=y[j-w];count++;}
    if(bank[j+w]){sum+=y[j+w];count++;}
    if(!count)throw Error(name+" disconnected sample at "+px(j)+","+pz(j));
    const ideal=(sum+pull*target[j])/(count+pull);
    y[j]=pass<132?y[j]+1.68*(ideal-y[j]):ideal;
  }
  const patch=new Uint16Array(n),blocks=new Map();
  for(const j of core){
    if(id==="guild"&&!fixed[j]&&native[j]*size<23){
      const ease=smooth(2,21+2*sin(px(j)*.07),native[j]*size);
      y[j]=mix(gradeAt[j],y[j],ease);
    }
    patch[j]=encode(1,y[j]);
  }
  // One ring of support vertices is enough to cover every cut triangle.
  // Wet values store the continued upper plane. At runtime the dry half
  // goes right up to the collision contour and the wet half falls away.
  for(const j of core)for(const off of neighbours){
    const k=j+off;
    if(patch[k])continue;
    if(bank[k]===2){patch[k]=encode(2,lip(px(k),pz(k))-.025);continue;}
    let sum=0,count=0;
    for(const d of neighbours)if(bank[k+d]===1){sum+=y[k+d];count++;}
    patch[k]=encode(3,native[k]<=1.42?lip(px(k),pz(k)):sum/count);
  }
  // The lower city's measured bank has a few short, oblique notches.
  // Fit their seaward vertices to actual sub-metre steps on the seam,
  // keeping all native samples and the buried overlap untouched.
  if(id==="lusgate"){
    const edge=new Map();
    for(let k=0;k<14400;k++){
      const a=k*PI/7200,x=island.x+rx*limit*cos(a),z=island.z+rz*limit*sin(a);
      const u=(x-xmin)/size,v=(z-zmin)/size,i=floor(u),j=floor(v);
      if(i<0||i>=w-1||j<0||j>=h-1)continue;
      const l=j*w+i,s=u-i,t=v-j,keys=[l,l+w+1,l+(s>t?1:w)];
      if(keys.some(k=>!patch[k]))continue;
      const weights=[1-max(s,t),min(s,t),abs(s-t)];
      const err=C.height(island,x,z)-keys.reduce((v,k,i)=>v+weights[i]*((patch[k]&16383)-1536)*.01,0);
      for(let r=0;r<3;r++)if(bank[keys[r]]===1&&weights[r]>.25){
        const p=keys[r],range=edge.get(p)||[0,0];
        range[0]=min(range[0],err);range[1]=max(range[1],err);edge.set(p,range);
      }
    }
    for(const [k,[lo,hi]] of edge)patch[k]+=round(clamp(.79*(lo+hi),-.22,.22)*100);
  }
  for(let j=0;j<n;j++){
    if(!patch[j]||!patch[j+w+1]||!patch[j+1]&&!patch[j+w])continue;
    const x=px(j),z=pz(j),k=floor(x/96)*2048+floor(z/96);
    if(!blocks.has(k))blocks.set(k,[x,z,x+size,z+size]);
    const b=blocks.get(k);
    b[0]=min(b[0],x);b[1]=min(b[1],z);b[2]=max(b[2],x+size);b[3]=max(b[3],z+size);
  }
  const data=compress(patch,w),boxes=Array.from(blocks.values());
  console.log(name,core.length*size*size,"m²",data.length,boxes.length,"blocks");
  return {name,from:id,to:id,coast:true,x:xmin,z:zmin,size,w,h,data,paths:[],boxes};
}

const file=path.join(__dirname,"..","coast","assets","uplands.js");
const data=process.argv.includes("--shores")?
  JSON.parse(fs.readFileSync(file,"utf8").split("globalThis.GrandeUplands=")[1].trim().slice(0,-1)).filter(a=>!a.coast):
  sections.map(segment);
// Use the same interpolation as the live collision survey, including the
// old underwater skirts. No rendered geometry or saved campaign is loaded.
require("node:vm").runInContext(fs.readFileSync(path.join(__dirname,"..","coast","uplands.js"),"utf8"),ctx);
const previous=ctx.makeUplands(C,data,false);
data.push(...shores.map(s=>shore(s,previous)));
const output='"use strict";\n// Generated by tools/survey-uplands.cjs. Shared edge elevations in centimetres.\n'+
  'globalThis.GrandeUplands='+JSON.stringify(data)+';\n';
fs.writeFileSync(file+".tmp",output);
fs.renameSync(file+".tmp",file);
