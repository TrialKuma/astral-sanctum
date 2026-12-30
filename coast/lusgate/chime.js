"use strict";
// The belfry stands on its plinth at the local origin. Front faces +Z.
// Dimensions are metres. Footprints use minX, minZ, maxX, maxZ.
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateChime=factory();
})(function(){
  const {sin,cos,max,min,floor,sqrt}=Math;
  const assets={"lu-belfry":{"bytes":5011460,"faces":61106,"sha":"e6a9016e35"}};
  const measure={
    floor:.158,platform:[-2.045,-2.07,2.05,2.045],
    pillars:[[-1.98,-1.981,-.939,-.913],[-1.922,.87,-.891,1.902],
             [.972,-1.954,1.964,-.913],[.927,.902,1.924,1.959]],
    wheelWall:[-6.02,-.97,-1.7,-.348],
    dial:[-6.126,.890,-.945,-1.70,5.332,-.452],
    bounds:[-6.12528,0,-2.07033,9.61226,9.84308,2.06963],
    clapper:[.024,2.90367,.207],clearance:2.74
  };
  // Follow the existing cloth columns from the staff to the free corner.
  // Transport their rest lengths and normals with the changing wind angle.
  function pennant(T,mesh){
    const g=mesh.geometry=mesh.geometry.clone(),{position,normal}=g.attributes;
    position.setUsage(T.DynamicDrawUsage);
    normal.setUsage(T.DynamicDrawUsage);
    const p=position.array,n=normal.array,P=p.slice(),N=n.slice(),rows=new Map();
    for(let i=0;i<p.length;i+=3){
      const x=p[i];
      if(!rows.has(x))rows.set(x,{x,y:0,z:0,ids:[]});
      const row=rows.get(x);
      row.ids.push(i);row.y+=p[i+1];row.z+=p[i+2];
    }
    const columns=Array.from(rows.values()).sort((a,b)=>a.x-b.x);
    let prev=columns[0];
    for(const q of columns){
      q.y/=q.ids.length;q.z/=q.ids.length;
      q.dx=q.x-prev.x;q.dy=q.y-prev.y;q.dz=q.z-prev.z;
      q.u=max(0,(q.x-.05)/(columns[columns.length-1].x-.05));
      prev=q;
    }
    g.computeBoundingSphere();
    g.boundingSphere.radius+=.75;
    g.boundingBox?.expandByScalar(.75);
    return t=>{
      let x=columns[0].x,y=columns[0].y,z=columns[0].z;
      for(const q of columns){
        const u=q.u,v=3.25*t-9.7*u,w=5.35*t-15.3*u;
        const a=u*(.198*sin(v)+.058*sin(w)),b=u*.062*sin(v*.8+.45),c=u*.13*sin(w+.55);
        const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b),cc=cos(c),sc=sin(c);
        const xx=cb*ca,xy=cb*sa*sc-sb*cc,xz=cb*sa*cc+sb*sc;
        const yx=sb*ca,yy=sb*sa*sc+cb*cc,yz=sb*sa*cc-cb*sc;
        const zx=-sa,zy=ca*sc,zz=ca*cc;
        x+=xx*q.dx+xy*q.dy+xz*q.dz;
        y+=yx*q.dx+yy*q.dy+yz*q.dz;
        z+=zx*q.dx+zy*q.dy+zz*q.dz;
        for(const i of q.ids){
          const dy=P[i+1]-q.y,dz=P[i+2]-q.z;
          p[i]=x+xy*dy+xz*dz;p[i+1]=y+yy*dy+yz*dz;p[i+2]=z+zy*dy+zz*dz;
          n[i]=xx*N[i]+xy*N[i+1]+xz*N[i+2];
          n[i+1]=yx*N[i]+yy*N[i+1]+yz*N[i+2];
          n[i+2]=zx*N[i]+zy*N[i+1]+zz*N[i+2];
        }
      }
      position.needsUpdate=normal.needsUpdate=true;
    };
  }
  function build(T,glb){
    const object=glb.scene.clone(true);
    const bell=object.getObjectByName("Bell"),tongue=object.getObjectByName("Clapper");
    const wind=pennant(T,object.getObjectByName("Pennant"));
    object.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true});
    const [,by,bz]=bell.userData.pivot,[,ty,tz]=tongue.userData.pivot;
    const dy=ty-by,dz=tz-bz;
    let q=0,w=0,j=0,v=0,start=null,steps=0,last=0;
    function pose(){
      const s=sin(q),c=cos(q);
      bell.rotation.x=q;
      bell.position.set(0,by-c*by+s*bz,bz-s*by-c*bz);
      tongue.rotation.x=j;
      // The tongue's hinge travels with the bell.
      tongue.position.set(0,by+c*dy-s*dz-cos(j)*ty+sin(j)*tz,
                             bz+s*dy+c*dz-sin(j)*ty-cos(j)*tz);
    }
    function reset(){
      q=w=j=v=0;start=null;pose();
    }
    // Integrate the bell and the moving hinge of its tongue at 240 Hz.
    function advance(collide){
      const a=-17.025*sin(q)-1.27*w;
      const b=-9.91*sin(j)-1.27*v-.073*(a*cos(q-j)-w*w*sin(q-j));
      w+=a/240;v+=b/240;
      q+=w/240;j+=v/240;
      // The two stops are measured on the asymmetric inner lip.
      if(collide&&(j-q<-.465||j-q>.49)){
        j=q+max(-.465,min(.49,j-q));
        v=w+.15*(w-v);
      }
    }
    function update(t){
      if(!Number.isFinite(t))return;
      if(t!==last)wind(t);
      last=t;
      if(start===null)return;
      const elapsed=t-start;
      if(elapsed<0||elapsed>=11){reset();return}
      const count=floor(elapsed*240+1e-7);
      while(steps<count){advance(true);steps++}
      pose();
    }
    function ring(t=last){
      if(!Number.isFinite(t)||t===start)return;
      update(t);
      // A second pull starts from the current pose. Drive across the free
      // gap and limit the energy so repeated pulls cannot overturn the bell.
      const direction=j<q?-1:1;
      w=direction*sqrt(max(0,2.18*2.18+34.05*(cos(q)-1)));
      const Q=q,J=j,W=w,target=direction>0?.4655:-.4905;
      // Find the impulse for contact at 66/240 s. Over that interval a
      // 1 rad/s kick advances the damped tongue by approximately .205 rad.
      v=0;
      for(let pass=0;pass<2;pass++){
        const kick=v;
        for(let i=0;i<66;i++)advance(false);
        v=kick+(q-j-target)/.205;
        q=Q;j=J;w=W;
      }
      start=t;steps=0;
    }
    return {object,ring,update};
  }
  return {assets,measure,build};
});
