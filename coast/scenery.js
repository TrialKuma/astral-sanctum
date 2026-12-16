"use strict";

// File URLs cannot import worker scripts in some browsers. Reuse only the game's
// own pure constructors. The worker receives a hero ID, never a save or source text.
function generateScenery(){
  const landscape=CoastArt.landscape(true);
  for(const part of landscape.groups){
    part.vertices=new Float32Array(part.vertices);
    part.colors=new Float32Array(part.colors);
    if(part.indices)part.indices=part.vertices.length<196608?new Uint16Array(part.indices):new Uint32Array(part.indices);
    if(part.uvs)part.uvs=new Float32Array(part.uvs);
  }
  return {landscape,obstacles:Coast.obstacles};
}

async function prepareScenery(){
  if(window.Grande?.region)return {groups:[],props:[],guides:[]};
  if(typeof Worker==="undefined")return generateScenery().landscape;
  let worker,url;
  try{
    const program=['"use strict";',makeCoastTables,makeGuildPlan,makeCampaign,makeGuild,buildCoastChart,makeCoastArt,generateScenery,
      `let Coast,CoastArt;
      self.onmessage=({data})=>{
        self.CoastTables=makeCoastTables();self.GrandeData=data.tables;self.GrandeRoutes=data.routes;
        self.Grande=makeCampaign(data.hero);
        self.GrandeCity=makeGuild();
        Coast=buildCoastChart();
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
      worker.postMessage({hero:Grande.hero,tables:GrandeData,routes:GrandeRoutes});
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
  const cells=new Map(),Index=v.count<65536?Uint16Array:Uint32Array;
  for(let j=0,n=ids?.length||v.count;j<n;j+=3){
    const a=ids?ids[j]:j,b=ids?ids[j+1]:j+1,c=ids?ids[j+2]:j+2;
    const tx=Math.floor((v.getX(a)+v.getX(b)+v.getX(c))/(3*pitch));
    const tz=Math.floor((v.getZ(a)+v.getZ(b)+v.getZ(c))/(3*pitch));
    const key=tx*65536+tz;
    let cell=cells.get(key);
    if(!cell)cells.set(key,cell={ids:[],box:new T.Box3()});
    cell.ids.push(a,b,c);
  }
  const parent=new T.Group(),pt=new T.Vector3();
  parent.name=source.name;
  for(const cell of cells.values()){
    const part=new T.BufferGeometry();
    for(const [name,attribute] of Object.entries(g.attributes))part.setAttribute(name,attribute);
    part.setIndex(new T.BufferAttribute(new Index(cell.ids),1));
    for(const i of cell.ids)cell.box.expandByPoint(pt.fromBufferAttribute(v,i));
    part.boundingBox=cell.box;part.boundingSphere=cell.box.getBoundingSphere(new T.Sphere());
    const mesh=new T.Mesh(part,source.material);
    mesh.receiveShadow=source.receiveShadow;mesh.castShadow=source.castShadow;
    mesh.name=source.name;mesh.matrixAutoUpdate=false;parent.add(mesh);
  }
  return parent;
}
