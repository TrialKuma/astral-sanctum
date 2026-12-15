"use strict";

// A terrace eroded down to the granite scans. In local coordinates the last tread
// of the tower is at z = 4, the house and shop thresholds are at z = 3 and 2.
function makeHeadland(T, stage, library) {
  const {sin,cos,abs,exp,hypot,min,max}=Math, tau=Math.PI*2;
  let seed=14079;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const smooth=(a,b,x)=>{
    const t=min(1,max(0,(x-a)/(b-a)));
    return t*t*(3-2*t);
  };
  function cliff(x,z){
    const u=Math.atan2(z+.31,x+1.7);
    const r=hypot((x+1.7)/8.65,(z+.31)/6.27);
    return r*(1+.049*sin(5*u)+.036*sin(7*u-.54)+.023*sin(11*u+3.2)+.016*sin(17*u));
  }
  function relief(x,z){
    const d=cliff(x,z),rough=.36*sin(x*1.31+z*.53)+.19*cos(x*2.4-z*2.9)+.105*sin(x*3.18+z*2.15);
    return -.057+.055*rough+.093*sin(x*1.3)*smooth(3,5,abs(x))-
      1.58*smooth(.766,1.068,d)+.38*rough*smooth(.64,.94,d);
  }
  function clearing(x,z){
    // Path from both doors to the landing, and an apron around the lantern foot.
    const porch=smooth(.56,1.48,abs(x+.39*sin(z*1.1)))*smooth(2.46,3.47,hypot(x,z));
    const house=smooth(.41,1.47,abs(z-2.156+.117*x))*.84;
    const path=min(porch,x<.5&&x>-7.2?house:1);
    return min(path,smooth(.17,.69,max(abs(x+5.74)-3.43,abs(z+1.29)-2.09))+.08);
  }
  const land={v:[],uv:[],color:[],indices:[]},grasses={v:[],color:[],indices:[]};
  const w=148,h=115;
  for(let j=0;j<=h;j++)for(let k=0;k<=w;k++){
    const x=(k/w-.5)*21.8-1.68,z=(j/h-.5)*15.8-.31;
    const y=relief(x,z),green=clearing(x,z);
    land.v.push(x,y,z);
    land.uv.push(x/8,z/8);
    land.color.push(green,1-.34*smooth(.8,1,cliff(x,z)),1);
    if(k<w&&j<h){
      const i=j*(w+1)+k;
      land.indices.push(i,i+w+1,i+1,i+1,i+w+1,i+w+2);
    }
  }
  function make(data,material){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(data.v,3));
    geometry.setAttribute("color",new T.Float32BufferAttribute(data.color,3));
    if(data.uv)geometry.setAttribute("uv",new T.Float32BufferAttribute(data.uv,2));
    geometry.setIndex(data.indices);geometry.computeVertexNormals();
    const model=new T.Mesh(geometry,material);
    model.receiveShadow=true;stage.add(model);
    return model;
  }
  const turf=new T.MeshStandardMaterial({map:library.grass.map,normalMap:library.grass.normalMap,
    normalScale:new T.Vector2(.48,.48),roughness:1,vertexColors:true});
  turf.onBeforeCompile=shader=>{
    shader.uniforms.shingle={value:library.gravel.map};
    shader.fragmentShader="uniform sampler2D shingle;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
      vec3 path=texture2D(shingle, vMapUv*2.17).rgb*vec3(.86,.81,.68);
      float grass=smoothstep(.21,.77,vColor.r+diffuseColor.g*.45-path.r*.58);
      diffuseColor.rgb=mix(path,diffuseColor.rgb*vec3(.81,.94,1.25),grass)*vColor.g;
    `);
  };
  make(land,turf);
  // Tufts bend as a group in the shore wind. Dark roots, bleached tips and seed heads.
  for(let clump=0;clump<2409;clump++){
    const x=rand()*18.7-11,z=rand()*12.64-6.42;
    if(cliff(x,z)>.926||clearing(x,z)<.38+rand()*.33||hypot(x,z)<2.84)continue;
    const size=(.13+.28*rand())*(.84+.32*cos(x*2+z));
    const color=new T.Color().setHSL(.163+.089*rand(),.249+rand()*.203,.226+.232*rand());
    for(let k=0;k<15;k++){
      const u=tau*rand(),v=tau*rand(),d=.205*rand(),w=.011+rand()*.019;
      const X=x+sin(u)*d,Z=z+d*cos(u),Y=relief(X,Z)-.027;
      const H=size*(rand()*.86+.54),dx=H*(sin(u)*.56+.46),dz=H*cos(u)*.54;
      const a=grasses.v.length/3;
      for(let j=0;j<5;j++){
        const f=Math.floor(j/2)*.5,b=(j%2?1:-1)*(1-f*.72)*w,m=.42+f*.86;
        grasses.v.push(X+dx*f*f+cos(v)*b,Y+H*f,Z+dz*f*f+sin(v)*b);
        grasses.color.push(color.r*m,color.g*m,color.b*m);
      }
      grasses.indices.push(a,a+1,a+2,a+2,a+1,a+3,a+2,a+3,a+4);
    }
  }
  const blades=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:1});
  make(grasses,blades);
}
