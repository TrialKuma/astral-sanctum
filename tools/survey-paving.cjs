"use strict";
// Regenerate the district blend weights after tools/survey-lusgate.cjs.
// This also refreshes the grass roots from the same measured paving.
// Reuse the packaged UV limestone unchanged. Red blends stone, green packed
// dirt, blue the worn ring inside the paddock. Local +Z points south.
const fs=require("node:fs"),vm=require("node:vm"),file=require("node:path"),sharp=require("sharp");
const root=file.join(__dirname,"../coast/lusgate");
const target=file.join(root,"mesh/paving-map.js");
function read(path){
  const window={};
  vm.runInNewContext(fs.readFileSync(path,"utf8"),{window});
  return window;
}
const {rx,rz,homes,trees}=require(file.join(root,"survey.js"));
const V=require(file.join(root,"walk.js")),tour=require(file.join(root,"tour.js"));
const {LusgateTown:town,LusgateLanes:walkways}=read(file.join(root,"town.js"));
const {sqrt,round,min,max,floor,ceil,hypot,abs,sin,cos}=Math;
const scale=5,w=scale*rx*2,h=scale*rz*2;
const clip=x=>min(1,max(0,x));
function smooth(a,b,x){const t=clip((x-a)/(b-a));return t*t*(3-2*t);}
const sample=Buffer.alloc(w*h*3);
function zone(x,z,d,f){
 const x0=max(0,floor((x-d+rx)*scale)),z0=max(0,floor((z-d+rz)*scale));
 const x1=min(w,ceil((x+d+rx)*scale)),z1=min(h,ceil((z+d+rz)*scale));
 for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
  const u=(i+.5)/scale-rx,v=(j+.5)/scale-rz;
  f((i+j*w)*3,u,v);
 }
}
function ink(ix,v){sample[ix]=max(sample[ix],round(255*clip(v)))}
function stamp(x,z,r,f,kind=0){
 zone(x,z,r+f,(i,u,v)=>ink(i+kind,smooth(r+f,r-f,hypot(x-u,z-v))));
}
function path(line,feather=.5,kind=0){
 for(let k=1;k<line.length;k++){
  const [x,z,r]=line[k-1],[u,v,s]=line[k],dx=u-x,dz=v-z,l=dx*dx+dz*dz||.00001;
  zone((x+u)/2,(z+v)/2,sqrt(l)*.5+max(r,s)+feather,(i,X,Z)=>{
   let t=clip(((X-x)*dx+(Z-z)*dz)/l),a=r+(s-r)*t;
   ink(i+kind,smooth(a+feather,a-feather,hypot(X-x-dx*t,Z-z-dz*t)));
  })
 }
}
// Vary wear on the unkerbed shoulders, not the position of the stone
// stair or front door. Keep a continuous, fully clear apron at each sill.
function verge(x,z){
  return .36*sin(.33*x+.23*z+.76*sin(.81*z))+.24*cos(.67*x-.37*z)+
    .15*sin(1.45*x+.49*z)+.08*cos(2.36*z-.87*x);
}
function apron([kind,x,,z,a,sx,,sz]){
  const c=cos(a),s=sin(a),hall=kind==="hall",deep=kind==="terrace";
  const side=hall?5.92:(deep?6.79:4.92)*sx,front=hall?8.69:(deep?4.04:2.91)*sz;
  const close=z< -19&&x> -58&&x<55,outer=z< -40&&x>60;
  const margin=hall?.46:close?3.54:outer?.85:1.27,entry=hall?0:close?2.62:2.28;
  const feather=close?1.82:outer?1.54:.89;
  zone(x,z,side+front+entry+margin+feather+1,(i,X,Z)=>{
    const u=(X-x)*c-(Z-z)*s,v=(X-x)*s+(Z-z)*c;
    const dx=abs(u)-side,dz=abs(v-entry*.5)-front-entry*.5;
    const edge=hypot(max(0,dx),max(0,dz))+min(0,max(dx,dz));
    const bank=margin+verge(X,Z)*(hall?.33:close?1.13:.71);
    const wear=smooth(bank+feather,bank-feather,edge);
    ink(i,wear);
    if(outer)ink(i+1,wear*smooth(.78,-1.7,bank-edge)*.79);
  });
}
// Fading hoof paths, widest at the gates. Their ends wear back into turf.
function track(line){
  for(let k=1;k<line.length;k++){
    const [x,z,r,a]=line[k-1],[u,v,s,b]=line[k],dx=u-x,dz=v-z,l=dx*dx+dz*dz;
    zone((x+u)/2,(z+v)/2,sqrt(l)*.5+max(r,s)+2,(i,X,Z)=>{
      const t=clip(((X-x)*dx+(Z-z)*dz)/l);
      const d=hypot(X-x-dx*t,Z-z-dz*t),width=r+(s-r)*t;
      const grit=verge(X,Z);
      ink(i+1,smooth(width+.93,width-.8,d-grit*.65)*(a+(b-a)*t)*(.87+.21*grit));
    });
  }
}
// Continuous limestone beside the dressed carriageway. It widens into
// aprons at each street mouth instead of ending as an independent strip.
const road=[];
for(let z=139;z>=9;z-=2.5)road.push([V.pathX(z),z,z>124?3.55:z>98?5.35:5.7+.68*sin(z*.128)]);
path(road.concat([[0,2,8.2],[0,-15,7.05],[0,-30,7.8]]),.47);
path([[45,136,3.8],[51,148,3.35],[57,158,2.9]],.88,1);
path(walkways.filter(v=>v[2]==="old-town").map(([,m])=>[m[3],m[11],5.65+sin(m[11]*.18)*.78]),.7);
path(walkways.filter(v=>v[2]==="outer-lane"&&v[1][11]<70).map(([,m])=>[m[3],m[11],4.85+cos(.14*m[3])*.89]),.65);
// Shaded water court and the cross-streets passing under the great arch.
stamp(24,4.8,11.45,.6);stamp(2,11.9,10.3,.63);
path([[-56,10,5.2],[-36,8.4,4.2],[-17,9.7,5.5],[1,12,7.5],[12,11.5,5.5],[23,6.4,8.6],[36,8.3,4.4],[59,10.4,4.6],[77,14.5,4.6],[91,17.5,4.1]],.47);
path([[24,3,7.4],[21,-6,5.1],[8,-13,5.4],[0,-15,7.5],[-20,-15,5.1],[-44,-12,4.5],[-75,-7,2.65],[-96,-6,2.7],[-126,-6.45,5.2]],.65);
path([[-128,-9,4.1],[-122,-3,4.2],[-117,9,4.5],[-106,14,3.4],[-80,12,2.45],[-54,10,4.8]],.77);
path([[-59,11,4.75],[-57,0,3.5],[-51,-10,4.2]],.5);
stamp(-124.5,-3.1,7.5,.65);
path([[12,-19,6],[27,-19,5.9],[52,-19,4.32],[66,-20,3.87],[76,-17,3.38],[83,-11,2.94],[86,-5,4]],.79);
// Retained cross streets between the inhabited courts. Nothing runs
// straight across the pasture where the old rows of houses used to end.
path([[-27,21,2.31],[-22,16,2.79],[-17,10,3.55]],.94);
path([[-18,33.4,3.26],[-10,35.2,2.84],[-6,34.6,2.7],[4,34,3.58],[17,31,2.75],[29,35,2.15]],1.03);
path([[28,34,2.65],[33,41,2.17],[30,52,2.66],[25,59,2.13],[17,58,2.65],[9,61,3.74]],.9);
path([[-6,83,2.62],[0,81,2.19],[6,81,2.43],[12,78,3.48]],1.16);
path([[24,90,4.07],[35,92,3.64],[39,94,2.34],[49,93,2.21]],1.01);
path([[32,109,3.57],[36,114,2.44],[40,121,2.14]],1.04);
for(const home of homes)apron(home);
for(const [k,m,b] of walkways)if(b==="slope-links"&&k==="plinth"){
 const x=m[3],z=m[11];stamp(x,z,4.85,.47)
}
// The old town stays continuous between the high-density terraces.
path([[1,-12,12],[6,-27,17],[8,-59,19],[3,-85,17],[9,-109,19],[10,-130,19],[3,-144,13]],2.42);
path([[-18,-24,10],[-21,-43,17],[-25,-68,19],[-27,-95,19],[-28,-116,17],[-24,-135,19],[-21,-145,11]],2.9);
path([[23,-24,10],[29,-43,15],[27,-62,19],[26,-78,12],[24,-95,15],[31,-117,16],[23,-130,9]],2.89);
path([[-44,3,8],[4,-1,14],[27,2,12],[48,-1,10],[62,-6,7],[82,-3,6.4]],2.14);
path([[17,85,9],[13,67,10],[10,52,12],[7,32,11],[1,10,12]],2.4);
// Bridle yard. A broad, bare-sand circuit, worn track and two gates.
stamp(145.5,18.35,8.2,.7);stamp(137,21.3,5.92,.63,1);
stamp(12.8,115.75,9.69,.3,1);
path([[17,115.75,3.81],[22.3,114.7,2.72],[28.3,112.6,2.55]],.63,1);
path([[5,108,2],[15,104,2.66],[20,105,2.58],[25,105.7,2.3]],.56,1);
zone(12.8,115.75,10,(i,X,Z)=>ink(i+2,smooth(1.25,.37,abs(hypot(X-12.8,Z-115.75)-6.65))));
path([[26.4,109.7,3.3],[35.2,108.3,5.84],[40.7,105,2.45]],.84,1);
path([[13,98,5.74],[19,98.5,4.41],[25,99.5,4.35],[34,100,2.8]],.5);
stamp(13.8,98.8,5.26,.72);
track([[9,99,2.36,1],[3,101,1.65,.89],[-2,103,1.19,.69],[-9,103.7,.79,.44],[-14,102,.28,0]]);
track([[41,108,2.51,1],[47,105,1.41,.93],[52,104,1.19,.81],[59,103,.82,.47],[65,99,.58,.28],[70,93,.27,0]]);
track([[140,21,3.13,1],[137,26,2.21,.94],[131,31,1.37,.89],[129,35,1.09,.66],[126,43,.83,.38],[122,47,.48,0]]);
// The last streets open into a bell court, and a short old spring
// settlement gives way to the unpaved western descent.
stamp(16.82,-143.64,6.78,.59);
path([[12,-135,4.75],[16,-141,5.91],[14,-146,5.1],[6,-149,4]],.84);
// Overlap the gravel on the last bend. The first stone setts appear on
// the drier inside shoulder, close to the first houses.
path(tour.pass.slice(2).map(([x,z],j)=>[x,z,j<3?[.07,1.54,3.43][j]:z< -63?3.55:z< -32?4:4.52]),.95);
path([[-134.9,-133,1.75],[-135.87,-125,2.05],[-136,-120,2.39],[-136,-117,2.5],[-136,-110,2.72]],.91,1);
path(tour.pass.slice(0,6).map(([x,z],j)=>[x,z,[2.72,2.9,3.03,3.14,2.68,.1][j]]),1.25,1);
for(let [x,z,r]of [[-134,-85,1.26],[-139,-81,1.03],[-131,-77,.91],[-137,-78,.68],[-131,-72,1.07]]){
 stamp(x,z,r,.87,1);
}
path([[-137,-36,4],[-126,-40,4.5],[-113,-36,4.6],[-103,-28,3.61],[-106,-10,3]],.81);
path([[-132,-25,5.73],[-127,-19,5.5],[-119,-11,3.7],[-94,-8,3.7]],.61);
// The ground-level arcade turns into the east yard. Avoid projecting
// the former high road onto a sheer face beneath the bridle switchbacks.
path([[59,-3,6.5],[83,-1,4.7],[101,1,3.33],[119,1.7,3.5],[133,4,3.32],[139,12,4.1],[149,17,4]],1.15);

// Tree seats already supply their own earth. At the remaining roots cut
// the limestone back to packed soil. Use measured collision centres: the
// base of each scan is offset from its pivot, especially in the groves.
const seats=walkways.filter(([kind])=>kind==="lu-treeseat");
const trunks=town.filter(row=>row[8]?.startsWith("tree_"));
for(const [x,z,r,top] of trees){
  if(!trunks.some(([,a,y,b,,,height])=>abs(y+height-top)<.001&&hypot(a-x,b-z)<1.15))continue;
  if(seats.some(([,m])=>hypot(m[3]-x,m[11]-z)<.04))continue;
  zone(x,z,r+1.2,(i,X,Z)=>{
    if(!sample[i])return;
    const d=hypot(X-x,Z-z)+.09*verge(X,Z);
    const patch=smooth(r+.66,r+.29,d)*sample[i]/255;
    sample[i]=max(0,sample[i]-round(255*patch));
    ink(i+1,patch);
    ink(i+2,patch*smooth(r+.51,r-.05,d));
  });
}
async function write(){
  const raw={width:w,height:h,channels:3};
  const mask=await sharp(sample,{raw}).png({compressionLevel:9}).toBuffer();
  const payload=read(target).LusgatePaving;
  payload.blend="data:image/png;base64,"+mask.toString("base64");
  fs.writeFileSync(target,"window.LusgatePaving="+JSON.stringify(payload)+";\n");
  console.log("Lusgate courts",homes.length,"buildings",w,h,"mask bytes",mask.length);
  require("./survey-meadow.cjs");
}
write().catch(error=>{console.error(error);process.exitCode=1;});
