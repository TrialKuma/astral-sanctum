"use strict";
// Run node tools/survey-paving.cjs after changing the streets or houses.
// For elevation alone rerun this file. Positions use a 0.5 m world grid.
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),sharp=require("sharp");
const {Coast:C,GrandeWorld:W,ctx:g}=require("../tests/helpers/campaign.cjs")({hero:"knibbs"});
const {abs,min,max,round,floor,ceil,hypot}=Math;
const dir=path.resolve(__dirname,"../coast/lusgate/mesh");
const city=W.get("lusgate"),native=C.byId.get("lusgate"),pass=C.bridges.find(b=>b.pass);
const {x:cx,z:cz,rx,rz,base}=city,{terrain,pathX}=g.SunWalk,U=C.uplands;
// Include the pass and every surveyed coastal spur. Keep the sampling
// lattice aligned to the native half-metre grid even if the shore moves.
const sheets=g.GrandeUplands.filter(a=>a.to==="lusgate");
const x0=floor(min(cx-rx,...sheets.map(a=>a.x)))-2,z0=floor(min(cz-rz,...sheets.map(a=>a.z)))-2;
const x1=ceil(max(cx+rx,...sheets.map(a=>a.x+a.size*(a.w-1))))+2;
const z1=ceil(max(cz+rz,...sheets.map(a=>a.z+a.size*(a.h-1))))+2;
const w=2*(x1-x0)+1,h=2*(z1-z0)+1,count=w*h;
const open=new Uint8Array(count),owner=new Uint8Array(count),clear=new Uint8Array(count),bare=new Uint8Array(count);
const height=new Float32Array(count).fill(NaN),density=new Uint8Array(count);
const plan=new Float32Array(count),distance=new Float32Array(count).fill(8);
const verge=new Float32Array(count).fill(8),station=new Float32Array(count);
const ramp=(a,b,x)=>min(1,max(0,(x-a)/(b-a)));
// The last stone points along (.399,.917). Share the southern wheel
// marks in harbor-rocks.js and close the margin as the dirt disappears.
function ridingRoad(x,z){
  const dx=x+819.28,dz=z-788.71,t=.399*dx+.917*dz;
  if(t< -14||t>20.5)return 8;
  const ease=(a,b,x)=>{const u=ramp(a,b,x);return u*u*(3-2*u);};
  const bend=1.52*ease(.7,10,t)-1.94*ease(11,22,t)-.83*ease(3,16,-t);
  const spread=2.61-1.23*ease(0,6.5,t)-.74*ease(7,17,t);
  const end=ease(12,20.5,t);
  return abs(.917*dx-.399*dz-bend)-spread*(1-end)+.35+.68*end;
}
async function paving(){
  const box={window:{}};
  vm.runInNewContext(fs.readFileSync(path.join(dir,"paving-map.js"),"utf8"),box);
  const src=Buffer.from(box.window.LusgatePaving.blend.split(",")[1],"base64");
  const {data,info}=await sharp(src).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const {width,height,channels}=info;
  if(channels!==3)throw Error("Expected the three-channel Lusgate court plan");
  // This map uses local x,z, unflipped. Red is stone, green is packed sand.
  return (x,z)=>{
    const u=(x/(2*rx)+.5)*width-.5,v=(z/(2*rz)+.5)*height-.5;
    const i=floor(u),j=floor(v),a=u-i,b=v-j;
    if(i<0||i>=width-1||j<0||j>=height-1)return 0;
    const p=3*(j*width+i),r=p+3*width;
    function sample(c){
      return (1-b)*((1-a)*data[p+c]+a*data[p+3+c])+b*((1-a)*data[r+c]+a*data[r+3+c]);
    }
    return max(sample(0),sample(1))/255;
  };
}
function keepOut(x,z,r){
  const u=2*(x-x0),v=2*(z-z0),k=ceil(2*(r+1.3));
  for(let j=max(0,ceil(v-k));j<=min(h-1,floor(v+k));j++){
    for(let i=max(0,ceil(u-k));i<=min(w-1,floor(u+k));i++){
      const n=j*w+i;
      verge[n]=min(verge[n],.5*hypot(i-u,j-v)-r);
    }
  }
}
function read(planAt){
  for(const [x,z,r] of g.LusgateSurvey.trees)keepOut(cx+x,cz+z,r);
  for(const p of [...U.verge,...pass.verge])keepOut(p.x,p.z,p.radius);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const n=j*w+i,X=x0+i*.5,Z=z0+j*.5,x=X-cx,z=Z-cz;
    if(C.deck(X,Z))continue;
    const land=C.land(X,Z);
    if(land===native){
      owner[n]=1;open[n]=+C.walkable(X,Z);
      const hit=terrain.sample(x,z);
      height[n]=base+(hit||terrain.sample(x,z,false)).y;
      plan[n]=planAt(x,z);
      if(hit?.kind!=="meadow")bare[n]=2;
      else if(plan[n]>.15)bare[n]=1;
      if(bare[n]||plan[n]>.075)continue;
      // Clear the aqueduct apron, riding rings, spring and sundial court.
      if(abs(z)<8.7||hypot(x-12.8,z-115.75)<10.1||
         x>128&&x<148&&z>16&&z<29||hypot(x+125.7,z+1.83)<8.1||hypot(x-24,z-4.8)<11)continue;
      if(z>=-31&&z<=144&&abs(x-pathX(z))<3.55)continue;
    }else if(!land){
      const u=U.at(X,Z),shore=u?.b.coast&&u.b.to==="lusgate";
      if(!u?.b.pass&&!shore)continue;
      owner[n]=2;open[n]=+C.walkable(X,Z);height[n]=u.y;station[n]=shore?-1:u.t;
      if(shore?u.y<2.1:(u.t-.5)*pass.length<3.1)continue;
      // Near the join, an edge of the scanned hill can still be higher.
      if(abs(x)<=rx&&abs(z)<=rz&&base+terrain.sample(x,z,false).y>u.y+.04)continue;
    }else continue;
    if(X> -834&&X< -802&&Z>770&&Z<811)verge[n]=min(verge[n],ridingRoad(X,Z));
    distance[n]=U.track(X,Z);
    if(distance[n]>=2.3&&open[n])clear[n]=1;
  }
}
// Every accepted point can emit roots up to a quarter metre either side.
// Test the corners of that square where a rut or the adjoining survey cuts
// through it. Keep continuous grass across a gentle, unpainted district seam.
function borders(n,X,Z,mixed,stone,planAt){
  const field=owner[n]===2,track=distance[n]<2.66,paved=!field&&stone<=1.5;
  if(!track&&!paved&&!mixed)return true;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const x=X+i*.25,z=Z+j*.25;
    if(track&&U.track(x,z)<2.31)return false;
    if(paved&&planAt(x-cx,z-cz)>.058)return false;
    if(!mixed)continue;
    const y=C.floor(x,z),a=height[n],b=height[n+i],c=height[n+j*w],d=height[n+j*w+i];
    const fit=field?(i===j?a+d:b+c)*.5:(a+b+c+d)*.25;
    const hill=base+terrain.sample(x-cx,z-cz,false).y;
    const upland=U.probe(x,z,true)?.y;
    // The district boundary can cross the interior of this quarter cell.
    // A corner on the other side can agree with floor() there even when
    // it would pull the root above the first surface just inside the cut.
    const surface=field?upland:hill;
    if(surface==null||abs(surface-fit)>.0045)return false;
    if(abs(y-fit)>.0045||hill>y+.02||upland>y+.02)return false;
  }
  return true;
}
// The horses leave close-cropped patches below both gates. Vary the
// density along the slope without disturbing the seeded root positions.
function pasture(x,z){
  const {sin,cos}=Math;
  const east=hypot((x-112)*.91,(z-48)*1.12);
  const south=hypot((x-42)*.82,(z-106)*1.35);
  const near=max(ramp(68,16,east),ramp(48,8,south));
  if(!near)return 1;
  const rough=.58*sin(.194*x+.219*z+.76*sin(.31*x))+.31*cos(.431*x-.33*z);
  const grazed=.56+.31*sin(.139*x-.18*z+rough)+.47*rough;
  return 1-near*ramp(.18,1.13,grazed)*.59;
}
function classify(planAt){
  // Distance to the player collision boundary, independent of the painted
  // street margin. A candidate on the far side of a gate must stay there.
  const offsets=[];
  for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)offsets.push([j*w+i,hypot(i,j)*.5]);
  for(let j=2;j<h-2;j++)for(let i=2;i<w-2;i++){
    const n=j*w+i;if(!clear[n])continue;
    const field=owner[n]===2,ground=height[n];
    let stone=2,room=verge[n],available=true,mixed=false;
    for(const [k,r] of offsets){
      const q=n+k;
      if(r<=.71&&(!owner[q]||bare[q]===2)){available=false;break;}
      if(owner[q]!==owner[n])mixed=true;
      if(bare[q])stone=min(stone,r);
      if(!open[q])room=min(room,r-.25);
    }
    if(!available||room<(field?.58:.62)||stone<.70)continue;
    const sx=height[n+1]-height[n-1],sz=height[n+w]-height[n-w];
    const ax=max(abs(sx),abs(height[n+2]-ground),abs(height[n-2]-ground));
    const az=max(abs(sz),abs(height[n+2*w]-ground),abs(height[n-2*w]-ground));
    const grade=hypot(ax,az);
    if(!(grade<(field?.56:.52)))continue;
    // Exclude sharp steps. On a smooth incline the two sides of a clump
    // are at different heights but lie on a single tangent plane.
    const bend=max(abs(height[n+1]+height[n-1]-2*ground),abs(height[n+w]+height[n-w]-2*ground))*.5;
    if(bend>.045)continue;
    // Reject a saddle or diagonal crease whose centre alone looks flat.
    const cross=max(
      abs(height[n+1+w]+ground-height[n+1]-height[n+w]),
      abs(height[n-1+w]+ground-height[n-1]-height[n+w]),
      abs(height[n+1-w]+ground-height[n+1]-height[n-w]),
      abs(height[n-1-w]+ground-height[n-1]-height[n-w]));
    if(cross>(field?.085:.055))continue;
    if(!borders(n,x0+i*.5,z0+j*.5,mixed,stone,planAt))continue;
    const slope=field?ramp(.56,.46,grade):ramp(.52,.40,grade);
    // Keep the wet sand clear and feather into the blue turf over the
    // same elevation band as the pigment in uplands.sample().
    const margin=station[n]<0?ramp(2.1,3.9,ground):field?ramp(.50,.62,station[n]):
      min(ramp(.55,1.35,stone),ramp(.075,.035,plan[n]));
    const weight=min(slope,margin,ramp(.55,.94,room),ramp(2.5,2.9,distance[n]),ramp(.045,.02,bend));
    const growth=field?1:pasture(x0+i*.5-cx,z0+j*.5-cz);
    density[n]=(field?4:0)+1+round(3*weight*growth);
  }
}
// Shelter the whole rotated shell, the exterior stairs and the doorstep.
// The longest leaf can reach 2.55 m from a root under a full gust plus
// foot pressure. A half-metre sample can emit .354 m off its centre.
function clearHomes(mask,x0,z0,w,h,cx,cz,houses){
  const {abs,min,max,floor,ceil}=Math,pad=2.55+.354;
  for(const home of houses){
    if(!home)continue;
    const {x,z,c,s,sx,sz,type,doors}=home;
    const side=sx*(type==="hall"?3.42:type==="town"?4.92:6.79);
    const depth=sz*(type==="hall"?5.28:type==="town"?2.91:4.04);
    const gates=doors.map(d=>({
      u:d.u*sx,w:max(.94,sx*(d.width+.4)*.5),
      end:d.v*sz+max(1.75,...d.steps.map(t=>t.run+t.length*.5))
    }));
    const reach=side+max(depth,...gates.map(d=>d.end))+pad;
    const a=cx+x-x0,b=cz+z-z0;
    const left=max(0,ceil((a-reach)*2)),right=min(w-1,floor((a+reach)*2));
    const top=max(0,ceil((b-reach)*2)),bottom=min(h-1,floor((b+reach)*2));
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
      const n=i+j*w;
      if(!mask[n])continue;
      const dx=i*.5-a,dz=j*.5-b,u=dx*c-dz*s,v=dx*s+dz*c;
      if(max(0,abs(u)-side)**2+max(0,abs(v)-depth)**2<pad*pad){
        mask[n]=0;continue;
      }
      if(v>depth)for(const d of gates){
        if(max(0,abs(u-d.u)-d.w)**2+max(0,v-d.end)**2<pad*pad){mask[n]=0;break;}
      }
    }
  }
}
// Codes 1..4 use the town survey. Codes 5..8 follow the exact upland
// diagonal. The one-cell halo lets roots at a margin sample all four
// corners without mixing missing heights into the slope.
function halo(mask,w){
  const use=new Uint8Array(mask.length);
  for(let i=0;i<mask.length;i++)if(mask[i]){
    for(let k=i-w;k<=i+w;k+=w)use[k-1]=use[k]=use[k+1]=1;
  }
  return use;
}
function predict(y,use,i,w){
  const left=use[i-1],above=use[i-w];
  if(left&&above&&use[i-w-1])return y[i-1]+y[i-w]-y[i-w-1];
  if(left)return use[i-2]?2*y[i-1]-y[i-2]:y[i-1];
  if(above)return y[i-w];
  return 0;
}
function encode(){
  const runs=[],residuals=[],extra=[];
  function write(out,n){
    while(n>=32){out.push(String.fromCharCode(80+(n&31)));n>>>=5;}
    out.push(String.fromCharCode(48+n));
  }
  for(let i=0;i<count;){
    let end=i+1;
    while(end<count&&density[end]===density[i])end++;
    write(runs,(end-i)*16+density[i]);i=end;
  }
  const use=halo(density,w),y=new Int16Array(count);
  let bits=0,k=0;
  for(let i=0;i<count;i++)if(use[i]){
    if(!Number.isFinite(height[i]))throw Error("Missing meadow halo at "+i);
    y[i]=round(height[i]*100);
    const d=y[i]-predict(y,use,i,w),s=d<0?-2*d-1:d*2;
    if(s>=3)write(extra,s-3);
    bits|=min(s,3)<<(k*2);
    if(++k===3){residuals.push(String.fromCharCode(48+bits));bits=0;k=0;}
  }
  if(k)residuals.push(String.fromCharCode(48+bits));
  return [runs.join(""),residuals.join(""),extra.join("")];
}
function unpack(x0,z0,w,h,runs,residuals,extra,cx,cz,houses){
  const mask=new Uint8Array(w*h),y=new Int16Array(w*h);
  let ptr=0;
  function read(s){
    let b,n=0,k=0;
    do{b=s.charCodeAt(ptr++)-48;n|=(b&31)<<k;k+=5;}while(b>=32);
    return n;
  }
  for(let i=0;ptr<runs.length;){
    const n=read(runs),end=i+(n>>>4);mask.fill(n&15,i,end);i=end;
  }
  const use=halo(mask,w);
  ptr=0;
  for(let i=0,j=0,k=0,b=0;i<use.length;i++)if(use[i]){
    if(!k)b=residuals.charCodeAt(j++)-48;
    const code=(b>>(2*k))&3,s=code===3?3+read(extra):code;
    y[i]=predict(y,use,i,w)+((s>>>1)^-(s&1));
    k=(k+1)%3;
  }
  // A still-open page may have the older, more populated street plan
  // before streaming this mask. Preserve its actual doorways too. Never
  // change the predictor halo until the last height has been decoded.
  if(houses)clearHomes(mask,x0,z0,w,h,cx,cz,houses);
  const bounds=[x0,z0,x0+(w-1)*.5,z0+(h-1)*.5];
  function sample(x,z,kind,out){
    const u=(x-x0)*2,v=(z-z0)*2,i=Math.floor(u),j=Math.floor(v);
    const empty=kind===0?null:kind===1?0:NaN;
    if(!(i>=0&&j>=0&&i<w-1&&j<h-1))return empty;
    const a=u-i,b=v-j,n=i+j*w,m=n+w;
    const tag=mask[n+(a>=.5?1:0)+(b>=.5?w:0)];
    if(!tag)return empty;
    const l=mask[n],r=mask[n+1],s=mask[m],t=mask[m+1];
    const d0=l&&((l-1)&3)+1,d1=r&&((r-1)&3)+1,d2=s&&((s-1)&3)+1,d3=t&&((t-1)&3)+1;
    const density=((1-b)*(d0+(d1-d0)*a)+b*(d2+(d3-d2)*a))*.25;
    if(kind===1)return density;
    const A=y[n],B=y[n+1],C=y[m],D=y[m+1];
    const field=tag>4;
    const dx=field?(a>b?B-A:D-C):(B-A)*(1-b)+(D-C)*b;
    const dz=field?(a>b?D-B:C-A):(C-A)*(1-a)+(D-B)*a;
    const level=(A+dx*a+(field?dz:C-A)*b)*.01;
    if(kind===2)return level;
    out??={};out.y=level;out.density=density;out.dx=dx*.02;out.dz=dz*.02;
    return out;
  }
  return {bounds,at:(x,z,out)=>sample(x,z,0,out),density:(x,z)=>sample(x,z,1),height:(x,z)=>sample(x,z,2)};
}
async function main(){
  const planAt=await paving();read(planAt);classify(planAt);
  clearHomes(density,x0,z0,w,h,cx,cz,terrain.houses.byId);
  const packed=encode(),stats=new Uint32Array(9);
  const field=unpack(x0,z0,w,h,...packed);
  for(let i=0;i<count;i++){
    const d=density[i];stats[d]++;
    if(!d)continue;
    const hit=field.at(x0+(i%w)*.5,z0+floor(i/w)*.5);
    if(!hit||abs(hit.y-height[i])>.0051||hit.density!==(((d-1)&3)+1)*.25)throw Error("Meadow mismatch at "+i);
  }
  const script='"use strict";\n// Generated by node tools/survey-meadow.cjs. Positions and height are in world metres.\n'+
    '(function(g){\n'+[clearHomes,halo,predict,unpack].join("\n")+'\nconst field=unpack('+
    [x0,z0,w,h,...packed,cx,cz].map(v=>JSON.stringify(v)).join(",")+
    ',g.SunWalk?.terrain?.houses?.byId);\n'+
    'if(typeof module==="object"&&module.exports)module.exports=field;\nelse g.LusgateMeadow=field;\n})(globalThis);\n';
  fs.writeFileSync(path.join(dir,"meadow-mask.js"),script);
  console.log("Meadow survey",field.bounds,"0.5 m samples",Array.from(stats),"bytes",Buffer.byteLength(script));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
