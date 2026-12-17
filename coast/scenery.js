"use strict";

// Build from the final float positions, in the same vertex order as Three.
// Computing these on the scenery worker keeps a million static vertices
// out of the first frame on mobile. Normals are shared across tile borders.
function prepareSurface(part){
  const v=part.vertices,idx=part.indices,port=part.zone==="port";
  const terrain=part.kind==="ground"||part.kind==="trail";
  const n=part.normals=new Float32Array(v.length);
  const length=idx?idx.length:v.length/3;
  for(let i=0;i<length;i+=3){
    const a=3*(idx?idx[i]:i),b=idx?3*idx[i+1]:a+3,c=idx?3*idx[i+2]:a+6;
    const x=v[c]-v[b],y=v[c+1]-v[b+1],z=v[c+2]-v[b+2];
    const u=v[a]-v[b],w=v[a+1]-v[b+1],h=v[a+2]-v[b+2];
    const nx=y*h-z*w,ny=z*u-x*h,nz=x*w-y*u;
    n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;
    n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;
    n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz;
  }
  const pitch=port?(part.kind==="ground"?16:5.4):4;
  if(terrain)part.uvs=new Float32Array(v.length/3*2);
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let i=0,j=0;i<v.length;i+=3,j+=2){
    const x=n[i],y=n[i+1],z=n[i+2],scale=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[i]=x*scale;n[i+1]=y*scale;n[i+2]=z*scale;
    const px=v[i],py=v[i+1],pz=v[i+2];
    if(terrain){part.uvs[j]=px/pitch;part.uvs[j+1]=pz/pitch;}
    x0=Math.min(x0,px);x1=Math.max(x1,px);
    y0=Math.min(y0,py);y1=Math.max(y1,py);
    z0=Math.min(z0,pz);z1=Math.max(z1,pz);
  }
  if(!v.length){part.sphere=[0,0,0,0];return;}
  const x=(x0+x1)/2,y=(y0+y1)/2,z=(z0+z1)/2;
  let r=0;
  for(let i=0;i<v.length;i+=3){
    const dx=x-v[i],dy=y-v[i+1],dz=z-v[i+2];
    r=Math.max(r,dx*dx+dy*dy+dz*dz);
  }
  part.sphere=[x,y,z,Math.sqrt(r)];
}

// File URLs cannot import worker scripts in some browsers. Reuse only the game's
// own pure constructors. The worker receives a hero ID, never a save or source text.
function generateScenery(){
  const landscape=CoastArt.landscape(true);
  for(const part of landscape.groups){
    part.vertices=new Float32Array(part.vertices);
    part.colors=new Float32Array(part.colors);
    if(part.indices)part.indices=part.vertices.length<196608?new Uint16Array(part.indices):new Uint32Array(part.indices);
    if(part.uvs)part.uvs=new Float32Array(part.uvs);
    prepareSurface(part);
  }
  return {landscape,obstacles:Coast.obstacles};
}

async function prepareScenery(){
  if(window.Grande?.region&&!globalThis.GrandeWorld)return {groups:[],props:[],guides:[]};
  if(typeof Worker==="undefined")return generateScenery().landscape;
  let worker,url;
  try{
    const program=['"use strict";',makeCoastTables,makeGuildPlan,makeCampaign,makeGuild,buildCoastChart,makeCoastArt,prepareSurface,generateScenery,
      `let Coast,CoastArt;
      self.onmessage=({data})=>{
        self.CoastTables=makeCoastTables();self.GrandeData=data.tables;self.GrandeRoutes=data.routes;
        self.Grande=makeCampaign(data.hero);
        self.GrandeCity=makeGuild();
        Coast=buildCoastChart(data.extensions);
        CoastArt=makeCoastArt();
        const result=generateScenery(),transfers=[];
        for(const group of result.landscape.groups)for(const a of Object.values(group))
          if(ArrayBuffer.isView(a))transfers.push(a.buffer);
        postMessage(result,transfers);
      };`].join("\n");
    url=URL.createObjectURL(new Blob([program],{type:"text/javascript"}));
    worker=new Worker(url);
    const {landscape,obstacles}=await new Promise((resolve,reject)=>{
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=e=>{e.preventDefault();reject(new Error(e.message));};
      worker.onmessageerror=reject;
      worker.postMessage({hero:Grande.hero,tables:GrandeData,routes:GrandeRoutes,
        extensions:globalThis.GrandeWorld?.scenery(Coast)});
    });
    Coast.clearObstacles();
    for(const [x,z,r] of obstacles)Coast.addObstacle(x,z,r);
    return landscape;
  }catch(err){
    console.warn("地形改在主线程生成",err);
    return generateScenery().landscape;
  }finally{
    worker?.terminate();
    if(url)URL.revokeObjectURL(url);
  }
}

// Keep the original shared normals, colours and UVs on both sides of each seam.
// Only index buffers are split, so walking a few metres never rebuilds a mesh.
function terrainTiles(T,source,pitch=48){
  const g=source.geometry,v=g.attributes.position,ids=g.index?.array;
  const coords=v.array,cells=new Map(),Index=v.count<65536?Uint16Array:Uint32Array;
  for(let j=0,n=ids?.length||v.count;j<n;j+=3){
    const a=ids?ids[j]:j,b=ids?ids[j+1]:j+1,c=ids?ids[j+2]:j+2;
    const tx=Math.floor((coords[3*a]+coords[3*b]+coords[3*c])/(3*pitch));
    const tz=Math.floor((coords[3*a+2]+coords[3*b+2]+coords[3*c+2])/(3*pitch));
    const key=tx*65536+tz;
    let cell=cells.get(key);
    if(!cell)cells.set(key,cell={ids:[],box:new T.Box3()});
    cell.ids.push(a,b,c);
  }
  const parent=new T.Group();
  parent.name=source.name;
  for(const cell of cells.values()){
    const part=new T.BufferGeometry();
    for(const [name,attribute] of Object.entries(g.attributes))part.setAttribute(name,attribute);
    part.setIndex(new T.BufferAttribute(new Index(cell.ids),1));
    const {min,max}=cell.box;
    for(const index of cell.ids){
      const i=3*index,x=coords[i],y=coords[i+1],z=coords[i+2];
      min.x=Math.min(min.x,x);min.y=Math.min(min.y,y);min.z=Math.min(min.z,z);
      max.x=Math.max(max.x,x);max.y=Math.max(max.y,y);max.z=Math.max(max.z,z);
    }
    part.boundingBox=cell.box;part.boundingSphere=cell.box.getBoundingSphere(new T.Sphere());
    const mesh=new T.Mesh(part,source.material);
    mesh.receiveShadow=source.receiveShadow;mesh.castShadow=source.castShadow;
    mesh.name=source.name;mesh.matrixAutoUpdate=false;parent.add(mesh);
  }
  return parent;
}
