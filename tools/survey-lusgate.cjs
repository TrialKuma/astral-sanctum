"use strict";
// Regenerate the collision survey from the shipped, UV-mapped district.
// node tools/survey-lusgate.cjs  (no DCC tools or source cache needed)
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.resolve(__dirname,"../coast/lusgate");
const {min,max,floor,abs,ceil,round,hypot}=Math;
const file=name=>fs.readFileSync(path.join(root,name+".js"),"utf8");
const layout=require(path.join(root,"layout.js"));
const town={};
vm.runInNewContext(file("town"),{window:town});
const civic=require(path.join(root,"civic.js")).build(town.LusgateTown,town.LusgateLanes,
  layout,require(path.join(root,"bridle.js")),require(path.join(root,"streets.js")));
const {rows,homes}=civic;
function mesh(name){
  const text=file("mesh/"+name+".glb");
  // The house scripts also carry the shared WebP atlases. Select the GLB
  // by its magic bytes, even when it is not the first assignment.
  const start=text.indexOf('="Z2xU');
  if(start<0)throw Error("Missing glTF buffer: "+name);
  const buf=Buffer.from(text.slice(start+2,text.indexOf('"',start+2)),"base64");
  const n=buf.readUInt32LE(12),g=JSON.parse(buf.toString("utf8",20,20+n));
  if(g.nodes.some(o=>o.matrix||o.translation||o.scale||o.rotation))throw Error("Bake local transforms first: "+name);
  function read(i){
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],size=a.type==="VEC3"?3:1;
    const T=({5123:Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType];
    if(v.byteStride&&v.byteStride!==size*T.BYTES_PER_ELEMENT)throw Error("Interleaved "+name);
    return new T(buf.buffer,buf.byteOffset+n+28+(v.byteOffset||0)+(a.byteOffset||0),a.count*size);
  }
  return g.meshes.flatMap(m=>m.primitives.map(p=>[read(p.attributes.POSITION),read(p.indices)]));
}

// Rasterize the top sheet only. The scanner retained a skirt and an underside.
const rx=204,rz=172,scale=2,nx=2*rx*scale+1,nz=2*rz*scale+1;
const heights=new Float32Array(nx*nz).fill(-Infinity);
for(const [v,f] of mesh("hill")){
  for(let i=0;i<f.length;i+=3){
    const a=f[i]*3,b=f[i+1]*3,c=f[i+2]*3;
    const x=(v[a]+rx)*scale,z=(v[a+2]+rz)*scale;
    const u=(v[b]-v[a])*scale,w=(v[b+2]-v[a+2])*scale,s=(v[c]-v[a])*scale,t=(v[c+2]-v[a+2])*scale;
    const det=u*t-w*s;
    if(abs(det)<1e-9)continue;
    const x0=max(0,ceil(x+min(0,u,s)-1e-6)),x1=min(nx-1,floor(x+max(0,u,s)+1e-6));
    const z0=max(0,ceil(z+min(0,w,t)-1e-6)),z1=min(nz-1,floor(z+max(0,w,t)+1e-6));
    for(let j=z0;j<=z1;j++)for(let k=x0;k<=x1;k++){
      const A=((k-x)*t-(j-z)*s)/det,B=((j-z)*u-(k-x)*w)/det;
      if(A< -1e-6||B< -1e-6||A+B>1.000001)continue;
      const m=j*nx+k;
      heights[m]=max(heights[m],v[a+1]+A*(v[b+1]-v[a+1])+B*(v[c+1]-v[a+1]));
    }
  }
}
if(!heights.every(Number.isFinite))throw Error("Missing hill samples");

// Project a 5 m stone course into its two horizontal half-axes. Keep both
// vertical derivatives so tilted landings and stair treads meet exactly.
const floors=[],walls=[],trees=[];
const fit=a=>a.map(n=>+n.toFixed(5));
function box(m,w,d,y){
  walls.push(fit([m[3],m[11],m[0]*w,m[8]*w,m[2]*d,m[10]*d,y]));
}
for(const [kind,m,band] of rows){
  const street=band==="ground",lane=band==="old-town"||band==="outer-lane";
  const side=band==="slope-links"||band.startsWith("street-");
  const residential=band.startsWith("block_")||band.startsWith("stoop:");
  if((street||lane||side||residential)&&["paving","plinth","sill","tread","podium"].includes(kind)){
    floors.push(fit([m[3],m[11],m[0]*2.5,m[8]*2.5,m[2]*2.5,m[10]*2.5,
      m[7],m[4]*2.5,m[6]*2.5,street?1:lane?2:3]));
  }
  if(side&&kind==="rail")box(m,1.78,.18,m[7]+1.3);
  if((band.startsWith("tree_")||side)&&["cypress","spire","grove","pine"].includes(kind)){
    const h=m[5],wide=kind==="grove"||kind==="pine";
    const u=kind==="grove"?.086:kind==="pine"?.01:.012;
    const v=kind==="grove"?.024:kind==="pine"?0:-.021;
    trees.push(fit([m[3]+m[0]*u+m[2]*v,m[11]+m[8]*u+m[10]*v,h*(wide?.066:.062),m[7]+h]));
  }
  if(kind==="lu-treeseat"){
    trees.push(fit([m[3],m[11],hypot(m[0],m[8])*1.096,m[7]+m[5]*.3]));
  }
  if((side||residential||band==="entry")&&kind==="urn"&&abs(m[11])>6){
    trees.push(fit([m[3],m[11],m[5]*.37,m[7]+m[5]]));
  }
  if((kind==="waterway"||kind==="backarcade")&&(band==="arch"||band==="street-arcade")){
    // The aqueduct has three open bays in each 27.83 m segment.
    for(const [dx,w] of [[-13.22,.73],[-4.63,1.32],[4.63,1.32],[13.28,.67]])
      box(m.map((q,i)=>q+(i===3?dx*m[0]:i===11?dx*m[8]:0)),w,1.78,m[7]+m[5]*10.14);
  }
}

// Predict each centimetre from its three neighbours, pack the small signed
// residuals in printable characters. The browser needs no codec or atob.
function encode(grid,width){
  const out=[],v=Int32Array.from(grid,n=>round(n*100));
  for(let i=0;i<v.length;i++){
    const l=i%width>0,t=i>=width;
    const d=v[i]-(l?v[i-1]:0)-(t?v[i-width]:0)+(l&&t?v[i-width-1]:0);
    let n=d<0?-2*d-1:2*d;
    while(n>=32){out.push(String.fromCharCode(80+(n&31)));n>>>=5;}
    out.push(String.fromCharCode(48+n));
  }
  return out.join("").replace(/0{4,}/g,s=>"!"+s.length.toString(36)+"!");
}

// Keep one pair of height maps per scan, in the building's local frame.
// Include lower window boxes directly under the eaves. Only the first
// centimetre at the footing belongs exclusively to ordinary ground checks.
// A point sample can miss a narrow gutter or a vertical gable. Clip each
// triangle to the cell first, so both faces of every overhang are retained.
function roof(name){
  const pieces=mesh(name),density=8,base=.01;
  let w=0,d=0,top=0;
  for(const [v] of pieces)for(let i=0;i<v.length;i+=3){
    w=max(w,ceil(abs(v[i])*density));d=max(d,ceil(abs(v[i+2])*density));top=max(top,v[i+1]);
  }
  const low=new Float64Array(4*w*d),high=new Float64Array(low.length);
  function clip(poly,axis,edge,side){
    const out=[];
    let a=poly.at(-1);
    for(const b of poly){
      const u=side*(a[axis]-edge),v=side*(b[axis]-edge);
      if((u<0)!==(v<0))out.push(a.map((n,i)=>n+(b[i]-n)*u/(u-v)));
      if(v>=0)out.push(b);
      a=b;
    }
    return out;
  }
  for(const [v,f] of pieces){
    const vertex=i=>[v[3*i]*density+w,v[3*i+1],v[3*i+2]*density+d];
    for(let i=0;i<f.length;i+=3){
      const a=vertex(f[i]),b=vertex(f[i+1]),c=vertex(f[i+2]);
      if(max(a[1],b[1],c[1])<base)continue;
      const face=clip([a,b,c],1,base,1);
      const endZ=min(2*d-1,floor(max(a[2],b[2],c[2])));
      for(let z=floor(min(a[2],b[2],c[2]));z<=endZ;z++){
        const row=clip(clip(face,2,z,1),2,z+1,-1);
        if(!row.length)continue;
        const xs=row.map(p=>p[0]),endX=min(2*w-1,floor(max(...xs)));
        for(let x=floor(min(...xs));x<=endX;x++){
          const cell=clip(clip(row,0,x,1),0,x+1,-1);
          const k=z*2*w+x;
          for(const [,y] of cell){
            low[k]=min(low[k]||Infinity,y);
            high[k]=max(high[k],y);
          }
        }
      }
    }
  }
  return {density,w,d,base,top,low:encode(low,2*w),high:encode(high,2*w)};
}
const places=civic;
walls.push(...places.walls);trees.push(...places.trees);floors.push(...places.floors);
const relief=encode(heights,nx);
const survey={rx,rz,scale,relief,floors,walls,trees,homes};
// A half-metre graph is only used to plan routes, never to quantize feet.
// Include a link only when a real walk across it has no excessive step.
const field=require(path.join(root,"terrain.js"))(survey);
// Bits 5..7 and 8..10 store the grade of the positive X and Z links.
// Store the grade of the link, not the hillside. A contour can be level
// along the street even where crossing its outer edge is precipitous.
const links=new Uint16Array(nx*nz);
function grade(q,x,z){
  const slope=round(abs(q.y-field.sample(x,z).y)*scale*100);
  return slope<=35?0:slope<=54?1:slope<=68?2:slope<=81?3:
    slope<=97?4:slope<=118?5:slope<=143?6:7;
}
for(let j=1;j<nz-1;j++)for(let i=1;i<nx-1;i++){
  const x=i/scale-rx,z=j/scale-rz,k=j*nx+i;
  const q=field.sample(x,z,true,field.margin);
  if(!q)continue;
  if(q.kind==="road"||q.kind==="lane"||q.kind==="terrace")links[k]|=16;
  if(field.sample(x+1/scale,z,true,field.margin)&&field.clear(x,z,x+1/scale,z,false,true)){links[k]|=1|(grade(q,x+1/scale,z)<<5);links[k+1]|=4;}
  if(field.sample(x,z+1/scale,true,field.margin)&&field.clear(x,z,x,z+1/scale,false,true)){links[k]|=2|(grade(q,x,z+1/scale)<<8);links[k+nx]|=8;}
}
// A small isolated footing should never be offered as a walking destination.
const next=[1,nx,-1,-nx],seen=new Uint8Array(links.length);
const queue=[(rz+8)*scale*nx+rx*scale];
seen[queue[0]]=1;
for(let j=0;j<queue.length;j++){
  const i=queue[j];
  for(let d=0;d<4;d++)if(links[i]&(1<<d)){
    const n=i+next[d];
    if(!seen[n]){queue.push(n);seen[n]=1;}
  }
}
const runs=[];
for(let i=0;i<links.length;i++)if(!seen[i])links[i]=0;
for(let i=0;i<links.length;){
  let end=i+1;
  while(end<links.length&&links[end]===links[i])end++;
  let n=end-i;
  runs.push(String.fromCharCode(48+links[i]));
  while(n>=32){runs.push(String.fromCharCode(80+(n&31)));n>>>=5;}
  runs.push(String.fromCharCode(48+n));i=end;
}
survey.paths=runs.join("");
survey.roofs={town:roof("town"),terrace:roof("terrace"),hall:roof("lu-hall")};
console.log("Connected outdoor grid",queue.length,"nodes,",queue.length/(scale*scale),"m²");
const output='"use strict";\n// Generated by tools/survey-lusgate.cjs. Coordinates in metres relative to the west pier.\n'+
  '(function(data){if(typeof module==="object")module.exports=data;else globalThis.LusgateSurvey=data;})(\n'+
  JSON.stringify(survey).replaceAll("],[", "],\n[") + ');\n';
fs.writeFileSync(path.join(root,"survey.js"),output);
console.log({columns:nx,rows:nz,floors:floors.length,walls:walls.length,trees:trees.length,bytes:output.length});
