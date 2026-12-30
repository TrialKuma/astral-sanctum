"use strict";

// A single compass point hugs the runner's ring. Project onto the walkable
// surface so stairs and slopes cannot turn it into a floating sign.
function createCoastGuideTrail(T,scene,surfaceAt){
  const shape=[],colors=[],indices=[];
  function point(side,forward,strength){
    shape.push(side,forward);
    colors.push(1,.78,.36,strength);
  }
  const segments=16;
  for(let n=0;n<=segments;n++){
    const a=(2*n/segments-1)*.61,x=Math.sin(a),z=Math.cos(a);
    const alpha=1-Math.abs(2*n/segments-1);
    point(x*.92,z*.92,0);
    point(x*1.04,z*1.04,alpha*.78);
    point(x*1.09,z*1.09,0);
    if(n===segments)break;
    for(let j=3*n;j<3*n+2;j++)indices.push(j,j+1,j+3,j+1,j+4,j+3);
  }
  const tip=shape.length/2;
  point(-.19,1.07,.14);point(0,1.37,.94);point(0,1.13,.81);point(.19,1.07,.14);
  indices.push(tip,tip+1,tip+2,tip+2,tip+1,tip+3);
  const geometry=new T.BufferGeometry();
  const pos=new T.BufferAttribute(new Float32Array(shape.length/2*3),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position",pos);
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,4));
  geometry.setIndex(indices);
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:T.DoubleSide,
    toneMapped:false,forceSinglePass:true});
  const mesh=new T.Mesh(geometry,material);
  mesh.visible=false;mesh.frustumCulled=false;mesh.renderOrder=3;
  scene.add(mesh);
  let x0,z0,u0,v0;
  return (plan,time,dt)=>{
    if(!plan){mesh.visible=false;material.opacity=0;return;}
    const {player:p,waypoint:w}=plan,dx=w.x-p.x,dz=w.z-p.z;
    const d=Math.hypot(dx,dz);
    if(d<.65){mesh.visible=false;return;}
    mesh.visible=true;
    material.opacity=Math.min(.72,material.opacity+dt*4);
    const u=dx/d,v=dz/d;
    if(x0===p.x&&z0===p.z&&u===u0&&v===v0)return;
    x0=p.x;z0=p.z;u0=u;v0=v;
    for(let k=0;k<shape.length;k+=2){
      const x=p.x+u*shape[k+1]+v*shape[k],z=p.z+v*shape[k+1]-u*shape[k];
      pos.setXYZ(k/2,x,surfaceAt(x,z)+.085,z);
    }
    pos.needsUpdate=true;
  };
}
