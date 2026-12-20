"use strict";
// Work in a local joinery frame. Each finished batch is one indexed mesh per
// finish. Distances in the UV plane are metres, including the sloped soffits.
function meridianCraft(T,light,deferPaint=false){
  let seed=1771;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const PI=Math.PI,tau=2*PI,{cos,sin}=Math,paints={},tints=new Map();
  const hue=c=>{if(!tints.has(c))tints.set(c,new T.Color(c));return tints.get(c)};
  function pattern(mode){
    const c=document.createElement("canvas");c.width=c.height=512;
    const g=c.getContext("2d"),slate=mode==="slate",wood=mode==="wood",carpet=mode==="velvet";
    function grey(k){return "rgb("+k+","+k+","+k+")"}
    g.fillStyle=grey(slate?75:140);g.fillRect(0,0,512,512);
    const rows=wood?12:carpet?1:slate?12:mode==="ashlar"?8:4,cols=wood||carpet?1:slate?12:4;
    const h=512/rows,w=512/cols;
    for(let i=-1;i<=rows;i++)for(let j=-1;j<cols;j++){
      const x=(j+(mode==="tile"?0:.5*(i&1)))*w,y=i*h,k=221+rand()*31;
      const ramp=g.createLinearGradient(x,y,x+3,y+h);
      ramp.addColorStop(0,grey(k*(slate?.56:.93)));ramp.addColorStop(.7,grey(k));ramp.addColorStop(1,grey(k*.95));
      g.fillStyle=ramp;g.beginPath();g.roundRect(x+.6,y+.7,w-1.2,h+(slate?3:-1.4),slate?[0,0,10,10]:1.8);g.fill();
      g.lineWidth=1.4;g.strokeStyle="#ffffff7a";g.stroke();
      if(wood)for(let k=0;k<60;k++){
        const a=rand()*h+y;g.beginPath();g.moveTo(0,a);g.bezierCurveTo(140,a+rand()*4,280,a-rand()*8,512,a);
        g.strokeStyle=rand()<.4?"#472e1838":"#ffffff46";g.lineWidth=rand()*1.7;g.stroke();
      }
      if(mode==="tile"){
        g.save();g.translate(x,y);g.rotate(PI/4);g.fillStyle="#54545a";g.fillRect(-12,-12,24,24);
        g.lineWidth=2;g.strokeStyle="#c0ad89";g.strokeRect(-10,-10,20,20);g.restore();
      }
    }
    if(carpet){
      g.fillStyle="#ccc";g.fillRect(0,0,512,512);
      for(let i=0;i<32;i++)for(let j=0;j<32;j++){
        g.save();g.translate(i*16,j*16);g.rotate(PI/4);g.fillStyle=grey(i%2===j%2?213:196);g.fillRect(-5,-5,10,10);g.restore();
      }
    }
    const im=g.getImageData(0,0,512,512),a=im.data;
    for(let i=0;i<a.length;i+=4){const k=(rand()+rand()-1)*(carpet?23:22);a[i]+=k;a[i+1]+=k;a[i+2]+=k}
    g.putImageData(im,0,0);
    const t=new T.CanvasTexture(c);t.wrapT=t.wrapS=T.RepeatWrapping;t.anisotropy=light?2:6;t.colorSpace=T.SRGBColorSpace;
    return t;
  }
  for(const mode of ["ashlar","wood","tile","pave","slate","velvet","stone","metal","glow"]){
    const lit=mode==="glow",metal=mode==="metal";
    paints[mode]=lit?new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}):
      new T.MeshStandardMaterial({vertexColors:true,roughness:metal?.49:mode==="wood"?.74:.86,
        metalness:metal?.32:mode==="slate"?.16:.018,side:T.DoubleSide,
        map:deferPaint||metal||mode==="stone"?null:pattern(mode)});
    paints[mode].name=mode;
  }
  const repeats={wood:3.5,ashlar:3.7,tile:4,pave:4,slate:4,velvet:1.7},decals=new Set();
  function enamel(id,canvas,bright=0){
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=light?3:8;
    const m=paints[id]=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,map,side:T.DoubleSide});
    if(bright){m.emissiveMap=map;m.emissive.setScalar(bright)}
    m.name=id;decals.add(id);return m;
  }
  function batch(){
    const groups=new Map();
    let section=null,wall=null;
    let origin=new T.Vector3(),u=new T.Vector3(1,0,0),v=new T.Vector3(0,1,0),n=new T.Vector3(0,0,1);
    const vec=([x,y,z])=>new T.Vector3(x,y,z);
    function world(x,y,z){return origin.clone().addScaledVector(u,x).addScaledVector(v,y).addScaledVector(n,z)}
    // A column takes a horizontal section at its axis. A small fitting
    // (lamp, banner) stays in one piece. Both still share the material batch.
    function pivot(x,y,z,whole=false){
      const p=world(x,y,z);
      section=[whole?2:1,p.x,p.y,p.z];
    }
    function clearPivot(){section=null}
    // Mark every part of a wall, including the mouldings and door jambs,
    // with one point on its plane. The axis refers to the building's X/Z.
    function wallPlane(axis,x=0,z=0){
      if(!axis){wall=null;return}
      const p=world(x,0,z);
      wall=[axis==="colonnade"?9:axis==="x"?3:4,p.x,p.y,p.z];
    }
    function coping(w,sill=0,depth=.68,joinLeft=false,joinRight=false){
      if(!wall)return;
      const kind=wall[0];
      // The low sill must stop at a doorway. The cornice spans the lintel.
      for(const [rim,tag] of [[5.6,2],[.96,4]]){
        const y=rim-sill;
        if(y<.14)continue;
        wall[0]=kind+tag;
        block(0,y-.158,0,w,.039,depth+.095,0x996830,"metal",joinLeft,joinRight);
        block(0,y-.12,0,w,.118,depth+.16,0xe7cb9e,"stone",joinLeft,joinRight);
        block(0,y-.094,0,w,.03,depth+.175,0xb18855,"stone",joinLeft,joinRight);
      }
      wall[0]=kind;
    }
    function frame(x,y,z,yaw,fn,pitch=0,roll=0){
      const prev=[origin,u,v,n],o=world(x,y,z);
      const m=new T.Matrix4().makeBasis(u,v,n).multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch,yaw,roll,"YXZ")));
      origin=o;u=new T.Vector3();v=new T.Vector3();n=new T.Vector3();m.extractBasis(u,v,n);
      fn();[origin,u,v,n]=prev;
    }
    function face(a,b,c,d,color,mat="stone",mapped=null){
      let bucket=groups.get(mat);
      if(!bucket){bucket={p:[],uv:[],col:[],idx:[],round:[]};groups.set(mat,bucket)}
      const A=world(...a),B=world(...b),C=world(...c),D=d?world(...d):C;
      const {p,uv,col,idx}=bucket,i=p.length/3,k=hue(color),scale=repeats[mat]||1;
      const w=decals.has(mat)?1:A.distanceTo(B)/scale,h=decals.has(mat)?1:A.distanceTo(D)/scale;
      p.push(A.x,A.y,A.z,B.x,B.y,B.z,C.x,C.y,C.z);uv.push(0,0,w,0,w,h);idx.push(i,i+1,i+2);
      if(d){p.push(D.x,D.y,D.z);uv.push(0,h);idx.push(i,i+2,i+3)}
      if(!d&&mat==="pave")uv.splice(uv.length-6,6,A.x/scale,A.z/scale,B.x/scale,B.z/scale,C.x/scale,C.z/scale);
      const anchor=wall||section;
      if(anchor){
        const a=bucket.anchors??=[];
        while(a.length<4*i)a.push(0,0,0,0);
        for(let j=0;j<(d?4:3);j++)a.push(...anchor);
      }
      if(mapped)for(let j=0;j<mapped.length;j++)uv[i*2+j]=mapped[j];
      for(let j=0;j<(d?4:3);j++)col.push(k.r,k.g,k.b);
    }
    function block(x,y,z,w,h,d,c,m,joinLeft=false,joinRight=false){
      const a=x-w/2,b=x+w/2,l=z-d/2,r=z+d/2,t=y+h;
      // Mitre only the ends meeting another wall. Two square ends would
      // occupy the same quarter-tile and flicker when orbiting a corner.
      const A=joinLeft?d/2:0,B=joinRight?d/2:0;
      face([a-A,y,r],[b+B,y,r],[b+B,t,r],[a-A,t,r],c,m);
      face([b-B,y,l],[a+A,y,l],[a+A,t,l],[b-B,t,l],c,m);
      face([a+A,y,l],[a-A,y,r],[a-A,t,r],[a+A,t,l],c,m);
      face([b+B,y,r],[b-B,y,l],[b-B,t,l],[b+B,t,r],c,m);
      face([a-A,t,r],[b+B,t,r],[b-B,t,l],[a+A,t,l],c,m);
      face([a+A,y,l],[b-B,y,l],[b+B,y,r],[a-A,y,r],c,m);
    }
    // Smooth only neighbouring faces within the same turned band. Brass
    // lips, profile creases and flat end caps retain their hard edges.
    function soften(key,count){
      const bucket=groups.get(key||"stone");
      bucket.round.push([bucket.p.length/3-4*count,count]);
    }
    function lathe(x,y,z,profile,sides=12,phase=0){
      for(let j=1;j<profile.length;j++){
        const [a,r]=profile[j-1],[b,s,c,m]=profile[j];
        const pt=(k,h,R)=>[x+R*sin(phase+tau*k/sides),y+h,z+R*cos(phase+tau*k/sides)];
        for(let i=0;i<sides;i++){
          const A=pt(i,a,r),B=pt(i+1,a,r),C=pt(i+1,b,s),D=pt(i,b,s);
          if(!r)face(A,C,D,null,c,m);else face(A,B,C,s?D:null,c,m);
        }
        if(r&&s&&sides>=8)soften(m,sides);
      }
    }
    function rod(a,b,r,c,m="metal",j=8,r2=r){
      const A=vec(a),B=vec(b),y=B.clone().sub(A).normalize();
      const x=new T.Vector3(0,0,1);if(Math.abs(x.dot(y))>.93)x.set(1,0,0);
      x.cross(y).normalize();const z=x.clone().cross(y);
      const pt=(P,i,k)=>P.clone().addScaledVector(x,sin(i*tau/j)*k).addScaledVector(z,cos(i*tau/j)*k).toArray();
      for(let i=0;i<j;i++)face(pt(A,i,r),pt(A,i+1,r),pt(B,i+1,r2),pt(B,i,r2),c,m);
      if(j>=8)soften(m,j);
    }
    // Extruded annulus in local XY. The same section sweeps an archivolt,
    // entablature moulding, or a rotating instrument rim.
    function arc(x,y,z,r,s,d,c,m="metal",a=0,b=tau,count=48){
      const p=(t,k,f)=>[x+k*cos(t),y+k*sin(t),z+d*f];
      for(let i=0;i<count;i++){
        const t=a+(b-a)*i/count,l=t+(b-a)/count;
        face(p(t,r,0),p(t,s,0),p(l,s,0),p(l,r,0),c,m);
        face(p(t,r,-1),p(l,r,-1),p(l,s,-1),p(t,s,-1),c,m);
        face(p(t,s,-1),p(l,s,-1),p(l,s,0),p(t,s,0),c,m);
        face(p(t,r,0),p(l,r,0),p(l,r,-1),p(t,r,-1),c,m);
      }
    }
    function star(x,y,z,r,col,shade,depth=.09,points=8){
      function p(i){const a=i*PI/points,R=i%2?r*.235:i%4?r*.59:r;return [x+cos(a)*R,y+sin(a)*R,z]}
      for(let i=0;i<points*2;i++)face(p(i),p(i+1),[x,y,z+depth],null,i%2?shade:col,"metal");
    }
    function end(parent,name,cast=true){
      const root=new T.Group();root.name=name;
      for(const [key,{p,uv,col,idx,anchors,round}] of groups){
        const g=new T.BufferGeometry();
        for(const [id,data,size] of [["position",p,3],["uv",uv,2],["color",col,3]])g.setAttribute(id,new T.Float32BufferAttribute(data,size));
        if(anchors){
          const a=new Float32Array(p.length/3*4);a.set(anchors);
          g.setAttribute("meridianPivot",new T.BufferAttribute(a,4));
        }
        g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
        const normals=g.getAttribute("normal"),a=new T.Vector3(),b=new T.Vector3();
        for(const [start,n] of round){
          for(let i=0;i<n;i++){
            const j=start+i*4,k=start+((i+1)%n)*4;
            a.fromBufferAttribute(normals,j+1);b.fromBufferAttribute(normals,k);a.add(b).normalize();
            for(const v of [j+1,j+2,k,k+3])normals.setXYZ(v,a.x,a.y,a.z);
          }
        }
        const mesh=new T.Mesh(g,paints[key]);mesh.castShadow=cast&&key!=="glow";mesh.receiveShadow=true;
        root.add(mesh);
      }
      groups.clear();parent.add(root);return root;
    }
    return {world,block,frame,face,lathe,rod,arc,star,end,pivot,clearPivot,wallPlane,coping};
  }
  return {batch,paints,rand,enamel};
}

// The engine's quantized city packet layout, with a separate asset namespace.
async function meridianScans(T,light,guild){
  const instances=[],kit=guild||guildModels(T,"light");
  const others=guild?["elm","arbor","wagon"]:["elm","arbor","cypress","outcrop","spire","ridge","arches","fort","wagon"];
  const [{data,maps}]=await Promise.all([meridianIllustrations(T,light,true),kit.prepare(others)]);
  for(const id of others){
    const o=data[id]=kit.model(id,1,1,1);
    if(guild)o.material=o.material.clone();
  }
  function collection(){
    const lots=new Map();
    function add(id,x,y,z,w,h,d,angle=0,tint=0xffffff){
      if(!lots.has(id))lots.set(id,[]);
      lots.get(id).push({x,y,z,w,h,d,angle,tint});
    }
    function end(parent,part){
      const dummy=new T.Object3D();
      for(const [id,list] of lots)for(const o of data[id].parts||[data[id]]){
        const m=new T.InstancedMesh(o.geometry,o.material,list.length);
        list.forEach(({x,y,z,w,h,d,angle,tint},i)=>{
          dummy.position.set(x,y,z);dummy.rotation.y=angle;dummy.scale.set(w,h,d);dummy.updateMatrix();
          m.setMatrixAt(i,dummy.matrix);m.setColorAt(i,new T.Color(tint));
        });
        m.name=id;m.receiveShadow=true;m.castShadow=id!=="lancet";m.computeBoundingSphere();parent.add(m);
        if(list.length>2||part==="walls"||part==="fittings"){
          const mats=m.instanceMatrix.array.slice(),colors=m.instanceColor.array.slice();
          const bounds=list.map(({x,y,z,w,h,d})=>new T.Sphere(new T.Vector3(x,y+h/2,z),Math.hypot(w,h,d)*.5));
          instances.push({m,part,list,bounds,mats,colors,visible:[]});
        }
      }
      lots.clear();
    }
    return {add,end};
  }
  const frustum=new T.Frustum(),vp=new T.Matrix4();
  // Matrices are compacted only when the visible set changes. Leave the
  // initial draw intact so the static shadow map sees every caster.
  collection.cull=(camera,inside,overview,origin,player)=>{
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const eye=camera.position.clone();
    if(origin){
      eye.sub(origin);
      vp.multiply(new T.Matrix4().makeTranslation(origin.x,origin.y,origin.z));
      frustum.setFromProjectionMatrix(vp);
    }
    for(const {m,part,list,bounds,mats,colors,visible} of instances){
      let n=0,changed=false;
      for(let j=0;j<list.length;j++){
        if(!frustum.intersectsSphere(bounds[j]))continue;
        const {x,y,z}=list[j];
        if(inside&&player&&(m.name==="elm"||m.name==="arbor")){
          // A tree on the outside of the bay can project over the whole
          // interior once the wall below it has been lowered.
          const dx=x-player.x,dz=z-player.z,vx=eye.x-player.x,vz=eye.z-player.z;
          if(y+list[j].h>player.y&&dx*vx+dz*vz>0&&
             Math.abs(dx*vz-dz*vx)<(list[j].w*.5+1)*Math.hypot(vx,vz))continue;
        }
        if(part==="fittings"){
          if(overview)continue;
          // A bookcase is one solid piece fixed to the side wall. It has
          // no cutaway surface and must not be sliced as the camera turns.
          if(inside&&player){
            if(y>player.y+.35)continue;
            const wallX=Math.sign(x)*18;
            if(m.name==="archive"&&(eye.x-wallX)*(player.x-wallX)<0)continue;
          }
        }
        if(part==="walls"||part==="towers"){
          const outer=part==="towers"||Math.abs(x)>18||Math.abs(z)>12;
          if(inside&&outer||overview&&!outer)continue;
          if(inside&&player){
            // Treat each relief as part of its own wall, never clip the
            // glass or mullions by their individual distance to the eye.
            const side=Math.abs(x)>17.5;
            const plane=side?Math.sign(x)*18:Math.sign(z)*12;
            const axis=side?"x":"z";
            if(y>player.y+3.03||(eye[axis]-plane)*(player[axis]-plane)<0)continue;
          }
          // These reliefs are backed by solid masonry. Omit the far side.
          const a=list[j].angle;
          if((eye.x-x)*Math.sin(a)+(eye.z-z)*Math.cos(a)<-.9)continue;
        }
        if(visible[n]!==j){
          for(let a=0;a<16;a++)m.instanceMatrix.array[16*n+a]=mats[16*j+a];
          for(let a=0;a<3;a++)m.instanceColor.array[3*n+a]=colors[3*j+a];
          visible[n]=j;changed=true;
        }
        n++;
      }
      m.count=n;m.visible=!!n;
      if(changed)m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;
    }
  };
  // Moving parts keep their Blender pivots, local units and split normals.
  collection.mount=(parent,id)=>{
    const group=new T.Group();group.name=id;
    for(const {geometry,material} of data[id].parts){
      const part=new T.Mesh(geometry,material);
      part.name=id;part.receiveShadow=true;group.add(part);
    }
    parent.add(group);
    return group;
  };
  collection.maps=maps;
  return collection;
}
