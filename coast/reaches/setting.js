"use strict";
async function placeLandscape(T,scene,P,maps,light){
 const kit=guildModels(T,"light"),id=P.meta.id,north=id==="north-ebisdo",campus=P.campus,shore=P.deck;
 // The standalone walk has no campaign script list. Missing weather
 // should never hold up a visit or suppress the campus crystal markers.
 const load=CoastPlatform.browser.assets.script;
 const optional=src=>load(src,{timeout:4000}).catch(()=>{});
 await Promise.all([kit.prepare(["elm","arbor","outcrop"]),campus?null:load("./coast/assets/reaches/"+id+"-terrain.js"),
  !globalThis.LusgateWind&&optional("./coast/lusgate/wind.js?rev=34c2ac7721b4"),
  !(campus?globalThis.reachSection:globalThis.reachMotes)&&optional("./coast/reaches/scene.js?rev=9d5201fe886c"),
  !globalThis.CoastFieldWind&&optional("./coast/field-wind.js?rev=3fdaef6563e4")]);
 const wind=globalThis.LusgateWind,field=wind&&globalThis.CoastFieldWind?.create(T);
 const time=field?.time??{value:0};
 function canopy(o){
  if(!wind)return;
  if(field)field.tree(o,.9);
  else{
   o.material=o.material.clone();
   o.material.customProgramCacheKey=()=>"reach-grove";
   o.material.onBeforeCompile=s=>wind.foliage(s,time,true);
  }
 }
 // The market scans have normalized heights. The campus uses the same
 // paired bark and leaf meshes as the campaign, measured in metres.
 const clocks=[];
 if(campus)scene.traverse(o=>{
  if(!o.isInstancedMesh)return;
  if(o.name==="三陆集市 · jacaranda")canopy(o);
  if(o.name==="_tree"&&wind&&globalThis.reachSection){
   if(!o.userData.campusWind){
    const clock={value:time.value};
    globalThis.reachSection(T,o,clock);
    o.userData.campusWind=clock;
   }
   clocks.push(o.userData.campusWind);
  }
 });
 let rows=[],seed=1637;const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 if(!campus){
  const {heights,trees,color,rock}=ReachCoast;
  const g=new T.PlaneGeometry(300,300,120,120);g.rotateX(-Math.PI/2);
  const xyz=g.getAttribute("position"),col=[],tint=new T.Color(),land=new T.Color(color),stone=new T.Color(rock);
  for(let j=0;j<heights.length;j++){
    const y=heights[j];xyz.setY(j,y);
    tint.copy(land).lerp(stone,y<-.9?.95:rnd()*.36).multiplyScalar(.82+rnd()*.35);col.push(tint.r,tint.g,tint.b);
  }
  g.setAttribute("color",new T.Float32BufferAttribute(col,3));g.computeVertexNormals();
  const m=new T.MeshStandardMaterial({roughness:1,map:maps.regions,vertexColors:true});
  m.onBeforeCompile=s=>s.fragmentShader=s.fragmentShader.replace("#include <map_fragment>","diffuseColor.rgb*=texture2D(map,fract(vMapUv*35.)*.238+vec2(.007,.506)).rgb*1.62;");
  const terrain=new T.Mesh(g,m);scene.add(terrain);
  for(const t of trees)rows.push([...t,t[0]==="outcrop"?0xb8becb:id==="port"?0xd69e55:id==="wood"?0x839957:0xb9d39b]);
  for(const s of [-1,1]){
    for(let j=0;j<7;j++){
      let z=shore.minZ+2+(shore.maxZ-shore.minZ-4)*j/6,x=(s<0?shore.minX:shore.maxX)+s*2;
      if(id!=="reed"&&id!=="port")rows.push(["outcrop",x,-6,z,6+rnd()*6,5+rnd()*3.1,8+rnd()*6,j,0xaaaaae])
    }
  }
 }
 if(id==="wood"){
  for(let j=0;j<25;j++){
   const f=j*2.399,k=j<17?8.84:4.52,y=19+rnd()*3+(j>=17?6:0),h=11+rnd()*6;
   rows.push([j%3?"elm":"arbor",Math.sin(f)*k,y,Math.cos(f)*k*.8,11+rnd()*6,h,11+rnd()*7,f,[0xd6bf74,0xaac778,0x91bf76,0xcfab7e][j%4]])
  }
 }
 // A second ring below the horizon disguises the edge of the sampled survey.
 for(let j=0;j<(campus||north?0:12);j++){
  const a=2*Math.PI*j/12,k=campus?209:179,h=(north?16:1)+rnd()*(north?28:11),r=k+rnd()*30;
  const x=r*Math.sin(a),z=r*Math.cos(a)+(campus?54:0);
  rows.push(["outcrop",x,campus?-85:-14,z,37+rnd()*48,h+15,33+rnd()*31,a,campus?0x9483b9:north?0x75879b:0xa7aeae]);
 }
 const m=new T.Object3D();
 for(const k of ["elm","arbor","outcrop"]){
  let r=rows.filter(o=>o[0]===k);if(!r.length)continue;
  const tpl=kit.model(k,1,1,1),o=new T.InstancedMesh(tpl.geometry,tpl.material,r.length);
  if(k!=="outcrop")canopy(o);
  o.name="周边地貌";for(const [j,[,x,y,z,w,h,d,a,col]] of r.entries()){
   m.position.set(x,y,z);m.rotation.y=a;m.scale.set(w,h,d);m.updateMatrix();
   o.setMatrixAt(j,m.matrix);o.setColorAt(j,new T.Color(col));
  }
  o.computeBoundingSphere();scene.add(o);
 }
 // Particles mark actual locations of the pair of crystals, never a navigation barrier.
 const motes=!campus&&wind&&globalThis.reachMotes?.(T,scene,P,time,light);
 const a=[],kind=[];
 if(campus){
  for(const [x,z,y] of [[-48,39,-39.41],[50,36,-44.67],[-44,79,-45.11],[53,87,-44.78]]){
   for(let i=0;i<112;i++){a.push(x,y+4,z);kind.push(rnd()*6.28,rnd(),-y-25,1)}
  }
  for(const r of P.pads)for(let j=0;j<48;j++){a.push(r.x,r.y+.26,r.z);kind.push(rnd()*6.28,rnd(),2.08,.59)}
 }
 if(a.length){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(a,3));g.setAttribute('flight',new T.Float32BufferAttribute(kind,4));
  const mat=new T.ShaderMaterial({uniforms:{clock:time,ink:{value:new T.Color(campus||north?0x9deaff:0xffbe56)}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute vec4 flight;uniform float clock;varying float f;
      void main(){float q=fract(flight.y+clock*(flight.w==0.?-.23:.21));float t=flight.x+clock*.44+q*3.;
      vec3 p=position+vec3(cos(t)*flight.w*2.2,q*flight.z,sin(t)*flight.w*2.2);
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp((flight.w==0.?48.:112.)/(-v.z),1.2,12.);
      f=sin(q*3.141592);}`,
    fragmentShader:`uniform vec3 ink;varying float f;void main(){float t=length(gl_PointCoord-.5);gl_FragColor=vec4(ink,1.2*f*(1.-smoothstep(0.,.49,t)));}`});
  const mote=new T.Points(g,mat);mote.frustumCulled=false;scene.add(mote)
 }
 if(north){
  const g=new T.PlaneGeometry(580,148,102,9);const a=g.getAttribute("position");
  for(let j=0;j<a.count;j++){const x=a.getX(j);a.setZ(j,.0008*x*x+Math.sin(x*.13)*3.7)}
  const m=new T.ShaderMaterial({uniforms:{time},side:T.DoubleSide,transparent:true,depthWrite:false,vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`varying vec2 v;uniform float time;void main(){float t=v.y-time*.032;
    float s=v.x+.007*sin(13.*t+sin(56.*v.x))+sin(v.x*314.+17.*t)*.0007;
    float r=.32+.21*sin(s*86.+t*7.)+.06*sin(s*1186.+13.*t)+.1*sin(1569.*s+sin(t*42.))+pow(abs(sin(740.*s+5.*t)),59.)*.39;
    gl_FragColor=vec4(mix(vec3(.035,.265,.39),vec3(.56,.91,.96),r),.82*(1.-smoothstep(.54,1.,v.y))*(1.-smoothstep(.39,.49,abs(v.x-.5))));}`});
  const curtain=new T.Mesh(g,m);curtain.position.set(0,62,-77);scene.add(curtain)
 }
 return t=>{time.value=t;for(const c of clocks)c.value=t;if(motes)motes.advect();}
}
