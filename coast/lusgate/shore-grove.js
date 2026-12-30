"use strict";

// The travelling camera can see these headlands before the city loads.
// Hold the island instances until the district's original scans are ready.
// The chart and movement keep the unmodified uplands survey.
(function(root){
  const {abs,min,max}=Math;
  function create(T,scene,region,coast,library,sight,redraw){
    const uplands=coast.uplands;
    if(!uplands?.coastBoxes?.length)return null;
    const low=library.detail==="light",reach=low?112:165;
    const wind={value:0},air=root.LusgateWind;
    const pineBudget=low?4:7;
    const group=new T.Group(),frustum=new T.Frustum(),clip=new T.Matrix4(),sphere=new T.Sphere();
    group.name="卢斯盖特 · 海岸林";group.visible=false;scene.add(group);
    const trees=[],rocks=[],visible=[],batches=[],pose=new T.Object3D(),up=new T.Vector3(0,1,0);
    const stats=group.userData={trees:0,rocks:0,near:0,draws:0,triangles:0};
    let forest,stone,waiting,retry=0,minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
    let temporaryTrees,temporaryRocks;
    function take(p){
      if(p.zone||!p.radius||p.key!=="pine"&&p.key!=="grove"&&p.key!=="crag")return false;
      const h=uplands.at(p.x,p.z);
      if(h?.b.to!==region.id||!(h.b.coast||h.b.pass&&h.t>.5))return false;
      const rock=p.key==="crag",tall=p.key==="pine";
      minX=min(minX,p.x);minZ=min(minZ,p.z);maxX=max(maxX,p.x);maxZ=max(maxZ,p.z);
      const row={p,rock,tall,r:(rock?2.5:6.1)*p.scale};
      (rock?rocks:trees).push(row);
      return true;
    }
    // Submit one compact instance buffer per visible species and detail
    // level. Neither the district's buffers nor its materials are retouched.
    function batch(geometry,material,count,name,shade,depth,tinted=false){
      const mesh=new T.InstancedMesh(geometry,material,count);
      mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=shade;
      if(depth)mesh.customDepthMaterial=depth;
      mesh.visible=false;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      group.add(mesh);
      // Permanent grove batches use per-instance colour. Request that
      // program before the first visible row writes its final tint.
      if(tinted&&count&&region.queueWarm){
        mesh.setColorAt(0,new T.Color());
        region.queueWarm(mesh);
      }
      const b={mesh,rows:[],n:0};batches.push(b);
      return b;
    }
    function push(b,r,m){
      const i=b.n++;
      if(b.rows[i]===r)return;
      b.rows[i]=r;
      b.mesh.setMatrixAt(i,m);
      if(r.tint)b.mesh.setColorAt(i,r.tint);
      b.dirty=true;
    }
    function commit(){
      stats.draws=stats.triangles=0;
      for(const b of batches){
        const o=b.mesh;
        o.count=b.n;o.visible=!!b.n;
        if(b.n){
          stats.draws++;
          stats.triangles+=b.n*(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
        }
        if(b.dirty){
          o.instanceMatrix.needsUpdate=true;
          if(o.instanceColor)o.instanceColor.needsUpdate=true;
          b.dirty=false;
        }
        b.n=0;
      }
      group.visible=stats.draws>0;
    }
    // Reuse the base island library while the full campaign loads, with
    // the same transforms as a regular island tile. Retire instance buffers
    // only. Geometry, textures and materials are owned by the shared library.
    function base(rows){
      const list=[];
      for(const key of new Set(rows.map(r=>r.p.key))){
        const kind=library.autumn&&({pine:"shoreFir",grove:"shoreOak"})[key];
        const set=rows.filter(r=>r.p.key===key);
        const tmp=library.instances(kind||key,set.map(r=>r.p));
        sight.protect(tmp);
        for(const mesh of tmp.children){
          const b=batch(mesh.geometry,mesh.material,set.length,"海岸 · "+key,true);
          list.push(b);
          set.forEach((r,i)=>{
            const m=new T.Matrix4();mesh.getMatrixAt(i,m);
            (r.base??=[]).push([b,m]);
          });
          mesh.dispose();
        }
      }
      return list;
    }
    function release(list,rows){
      if(!list)return;
      for(const b of list){
        group.remove(b.mesh);b.mesh.dispose();
        batches.splice(batches.indexOf(b),1);
      }
      for(const r of rows)r.base=null;
    }
    function material(source,leaf){
      // Keep each scan's colour, metal/roughness maps and UV samplers.
      // The shoreline owns its shader hook and does not wrap the city's.
      const m=source.clone();
      m.customProgramCacheKey=()=>leaf?"LusgateShoreTree":"LusgateShoreStone";
      m.onBeforeCompile=shader=>{
        if(leaf)air?.foliage(shader,wind,true);
        sight.shade(shader,{target:true});
        // A low branch between the eye and the shoulders should not cover
        // the entire frame, even when the hero is hidden in first person.
        shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",[
          "#include <map_fragment>",
          "if(vViewPosition.z<2.52&&smoothstep(.46,2.52,vViewPosition.z)<fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00583)))))discard;"
        ].join("\n"));
      };
      return sight.prepare(m);
    }
    const level=(x,z,y)=>uplands.at(x,z)?.y??y;
    // The grass shader is independent of the standard shadow pass. Project
    // a sparse sample of each crown down the campaign sunlight onto the
    // uphill or downhill side of its roots, once. One byte per texel.
    function shade(sward){
      const scale=low?1:1.35,x0=minX-16,z0=minZ-16;
      const w=Math.ceil((maxX-x0+16)*scale),h=Math.ceil((maxZ-z0+16)*scale);
      const data=new Uint8Array(w*h);
      function cast(x,z,width,opacity){
        const u=(x-x0)*scale-.5,v=(z-z0)*scale-.5,r=width*scale;
        for(let j=Math.ceil(v-r);j<=v+r;j++)for(let i=Math.ceil(u-r);i<=u+r;i++){
          const a=1-((i-u)**2+(j-v)**2)/(r*r);
          if(a>0)data[j*w+i]=max(data[j*w+i],opacity*a*(2-a));
        }
      }
      for(const {p} of rocks)cast(p.x,p.z,p.scale*1.91,215);
      for(const r of trees){
        const {x,z,y,scale:s}=r.p,m=r.matrix.elements;
        cast(x,z,s*(r.tall?1.5:1.68),201);
        const q=r.near.mesh.geometry.attributes.position;
        const rise=m[5]*.68,ground=level(x+rise*78/83,z-rise*21/83,y);
        const step=min(1.32,max(.71,1+(y-ground)/rise))/83;
        for(let i=0;i<q.count;i+=Math.ceil(q.count/84)){
          const u=q.getX(i),v=q.getZ(i),t=q.getY(i);
          if(t<.19)continue;
          const k=step*t*m[5];
          cast(x+u*m[0]+v*m[8]+78*k,z+u*m[2]+v*m[10]-21*k,.8*s+.33,182);
        }
      }
      const map=new T.DataTexture(data,w,h,T.RedFormat,T.UnsignedByteType);
      map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
      stats.shadeBytes=data.byteLength;
      sward.shoreShade={map,frame:new T.Vector4(x0,z0,scale/w,scale/h)};
    }
    function grow(sward){
      const tree=sward.grove;
      const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
      depth.onBeforeCompile=shader=>air?.foliage(shader,wind,true);
      depth.customProgramCacheKey=()=>"LusgateShoreDepth";
      const tall=trees.filter(r=>r.tall).length,broad=trees.length-tall;
      function scan(k,count,far=false,reduce=low){
        const o=tree[k].scene.getObjectByProperty("isMesh",true);
        const g=reduce&&sward.detail?.get(o.geometry)||o.geometry;
        const mat=material(o.material,true);
        return batch(g,mat,count,"海岸林 · "+k,!far,far?null:depth,true);
      }
      const pine=scan("pine",pineBudget,false,true),grove=scan("grove",broad,true);
      const crown=low?pine:scan("pine",2);
      const cypress=scan("cypress",tall),spire=scan("spire",tall,true);
      for(const r of trees){
        const {x,y,z,yaw,scale:s}=r.p;
        const a=abs(Math.sin(x*7.611+z*2.827)),b=abs(Math.cos(x*4.69-z*6.93));
        const width=s*(r.tall?4.15+.73*b:3.65+.56*b),rise=s*(r.tall?5.35+1.24*a:4.65+.88*a);
        // The wide root can straddle a steep diagonal on the east bluff.
        // Sample its downhill rim so neither UV mesh shows a lifted edge.
        const foot=s*(r.tall?.14:.425),d=foot*Math.SQRT1_2;
        let lo=min(y,level(x-foot,z,y),level(x+foot,z,y),level(x,z-foot,y),level(x,z+foot,y));
        if(!r.tall)lo=min(lo,level(x-d,z-d,y),level(x-d,z+d,y),level(x+d,z-d,y),level(x+d,z+d,y));
        pose.position.set(x,lo-.085*s,z);
        pose.rotation.set(0,yaw,0);pose.scale.set(width,rise,width);pose.updateMatrix();
        r.matrix=pose.matrix.clone();
        // The reduced spreading pine has an offset heel in its own UV mesh.
        r.distant=r.tall?r.matrix:r.matrix.clone().multiply(new T.Matrix4().makeTranslation(-.054,0,-.025));
        r.tint=r.tall?new T.Color(.77+.23*a,.87+.12*b,.74+.24*a):
          new T.Color(.69+.43*b,.59+.34*a,.61+.32*(1-b));
        r.far=r.tall?spire:grove;r.near=r.tall?cypress:pine;
        if(!r.tall)r.crown=crown;
      }
      shade(sward);
      release(temporaryTrees,trees);temporaryTrees=null;forest=true;
    }
    function outcrops(source){
      const normal=new T.Vector3(),spin=new T.Quaternion();
      const b=batch(source.geometry,material(source.material,false),rocks.length,"海岸林 · 岩石",true,null,true);
      for(const r of rocks){
        const {x,y,z,yaw,scale:s}=r.p,d=.74*s;
        const slope=(a,b)=>min(.29,max(-.29,(a-b)/(2*d)));
        normal.set(slope(level(x-d,z,y),level(x+d,z,y)),1,
          slope(level(x,z-d,y),level(x,z+d,y))).normalize();
        const t=abs(Math.sin(x*2.15+z*.79));
        pose.position.set(x,y-.39*s,z);
        pose.quaternion.setFromUnitVectors(up,normal).multiply(spin.setFromAxisAngle(up,yaw));
        pose.scale.set(s*(2.62+.26*t),s*(1.79+.38*t),s*(2.35-.23*t));pose.updateMatrix();
        r.matrix=pose.matrix.clone();r.tint=new T.Color(.72+.19*t,.84+.12*t,.91+.09*t);
        r.near=b;
      }
      release(temporaryRocks,rocks);temporaryRocks=null;stone=true;
    }
    function prepare(){
      if(!forest&&trees.length){
        if(region.sward?.grove)grow(region.sward);
        else temporaryTrees??=base(trees);
      }
      if(!stone&&rocks.length){
        const model=library.guild?.model("outcrop",1,1,1);
        if(model)outcrops(model);
        else{
          temporaryRocks??=base(rocks);
          if(library.guild&&!waiting&&performance.now()>=retry){
            waiting=library.guild.prepare(["outcrop"]).then(redraw).catch(()=>{
              waiting=null;retry=performance.now()+15000;
            });
          }
        }
      }
    }
    function update(s,camera,atlas){
      const {x,z}=s.player;
      group.visible=false;
      stats.trees=stats.rocks=stats.near=stats.draws=stats.triangles=0;
      if(atlas||x<minX-reach||x>maxX+reach||z<minZ-reach||z>maxZ+reach)return;
      prepare();wind.value=s.time;
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      visible.length=0;
      for(const rows of [trees,rocks])for(const r of rows){
        const p=r.p,dx=p.x-x,dz=p.z-z;
        r.d=dx*dx+dz*dz;
        if(r.d>reach*reach)continue;
        sphere.center.set(p.x,p.y+r.r*.43,p.z);sphere.radius=r.r;
        if(!frustum.intersectsSphere(sphere)&&r.d>12*12)continue;
        visible.push(r);
      }
      visible.sort((a,b)=>a.d-b.d);
      let broad=0;
      for(const r of visible){
        if(r.rock)stats.rocks++;else stats.trees++;
        if(r.base){for(const [b,m] of r.base)push(b,r,m);continue;}
        if(r.rock){push(r.near,r,r.matrix);continue;}
        const limit=(r.tall?(low?16:23):(low?25:35))+(r.close?2:0);
        r.close=r.d<limit*limit&&(r.tall||broad<pineBudget);
        if(!r.close){push(r.far,r,r.distant);continue;}
        if(!r.tall)broad++;
        stats.near++;
        push(!r.tall&&broad<=2&&r.d<100?r.crown:r.near,r,r.matrix);
      }
      commit();
    }
    return {take,update,stats};
  }
  const api={create};
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.LusgateShoreGrove=api;
})(globalThis);
