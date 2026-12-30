"use strict";

// One instance pool per exterior part. Only a door in use needs furnishings.
// Keep the indoor lighting local to its GLB; adding point lights to the world
// would recompile the materials of every character and tree on entry.
function createCoastHomesView(T,scene,homes,sight,detail,redraw){
  const {abs,cos,sin,hypot,min,max}=Math;
  const full=detail==="full",model=new T.Object3D(),sphere=new T.Sphere();
  const colours=[0xffffff,0xf4faff,0xfff5e7,0xede6ff,0xd8f3ff].map(k=>new T.Color(k));
  const white=new T.Color(),planes=new T.Frustum(),vp=new T.Matrix4();
  const shown=new Set(),sources=new Map(),frontages=[],interiors=[];
  const area={
    port:{building:"harbor-homes",room:"harbor-homes",radius:21},
    plorant:{building:"plorant/homes-exterior",room:"plorant/homes-interior",radius:56},
    north:{building:"north-homes",room:"north-homes",radius:38},
    // The existing street batches include their own doors and hinges.
    guild:{room:"guild-rooms"}
  };
  const fields={"harbor-homes":"HarborHomesGLB","plorant/homes-exterior":"PlorantHomesExteriorGLB",
    "plorant/homes-interior":"PlorantHomesInteriorGLB","north-homes":"NorthHomesGLB","guild-rooms":"GuildRoomsGLB",
    "guild-hall":"GuildHallGLB"};
  const location=a=>area[a.region].building;
  const furniture=a=>a.hall?"guild-hall":area[a.region].room;
  const available=id=>!id||sources.get(id)?.loaded;
  // A guild roof can overhang the playable ground floor by several metres.
  const roofs=new Map(homes.list.map(a=>{
    const roof=a.roofline??{x:a.x,z:a.z,w:a.k*a.spec.w,d:a.k*a.spec.d,base:a.base,sy:a.sy};
    return [a,{...roof,c:a.c,s:a.s,h:roof.h??7.5*roof.sy,wall:roof.wall??(a.roofline?5.65:a.spec.height)*roof.sy}];
  }));
  const rooflines=homes.list.filter(a=>a.region!=="north").map(a=>roofs.get(a));
  // At the foot of an eave even a steep tilt cannot see the actor.
  // Open a local patch only when a roof is between the two.
  // Use the actual eye position after the camera arm and water constraints.
  function foreground(p,eye){
    const dx=eye.x-p.x,dz=eye.z-p.z,dy=eye.y-p.y;
    if(dx*dx+dy*dy+dz*dz<4.5**2)return false;
    for(const a of roofs.values()){
      const x=a.x-p.x,z=a.z-p.z;
      if(x*x+z*z>32*32||dx*x+dz*z<=0)continue;
      const u=x*a.c-z*a.s,v=x*a.s+z*a.c;
      const du=dx*a.c-dz*a.s||1e-7,dv=dx*a.s+dz*a.c||1e-7;
      const w=a.w+.8,d=a.d+.95;
      const near=max(0,(u-Math.sign(du)*w)/du,(v-Math.sign(dv)*d)/dv);
      const far=min(1,(u+Math.sign(du)*w)/du,(v+Math.sign(dv)*d)/dv);
      if(near<far&&p.y+near*dy<a.base+a.h+.3)return true;
    }
    return false;
  }
  const plorant=globalThis.GrandeWorld?.get("plorant");
  // A free-standing crystal or tower across a narrow lane can hide the
  // same door. Keep tall silhouettes in the camera survey, off the navmesh.
  const spires=(plorant?.lots||[]).filter(o=>o.h>=5&&["tower","spire","pillar","jacaranda"].includes(o.kind))
    .map(row=>({row,x:row.x+plorant.x,z:row.z+plorant.z,y:row.y+row.h,r:.44*max(row.w,row.d)}));
  // Keep a small, damped lift in the default street view. Damping the
  // *extra* angle keeps a nearby wall from pinning the boom at its limit.
  // The much shorter shoulder arm still needs the distance to the eave.
  let lift=0,shoulder=0;
  const passage={end:Infinity,pitch:0};
  function clearance(p,ground,sn,cs,tilt,amount,dt,snap,neutral=tilt){
    let required=0;
    passage.end=Infinity;
    if(p&&amount<1){
      for(const a of rooflines){
        const x=a.x-p.x,z=a.z-p.z;
        if(x*x+z*z>27*27||x*sn+z*cs<0)continue;
        const u=x*a.c-z*a.s,v=x*a.s+z*a.c;
        const dx=sn*a.c-cs*a.s,dz=sn*a.s+cs*a.c;
        const w=a.w,d=a.d;
        const margin=w*abs(dz)+d*abs(dx)-abs(u*dz-v*dx);
        if(margin< -1.9)continue;
        // The eave and ridge have different horizontal silhouettes.
        const rise=a.base-ground;
        const edge=inset=>max(.15,
          (u*Math.sign(dx)-w*inset)/max(.001,abs(dx)),
          (v*Math.sign(dz)-d*inset)/max(.001,abs(dz)));
        const slope=(inset,height)=>Math.atan2(max(0,rise+height*a.sy),edge(inset));
        const needed=max(slope(1.06,max(4.44,a.wall/a.sy)),slope(.65,.848*a.h/a.sy),slope(.22,a.h/a.sy));
        const blend=T.MathUtils.smoothstep(margin,-1.9,.16);
        if(amount>0&&blend>.02)passage.end=min(passage.end,edge(1.08)/blend);
        required=max(required,min(1.04,needed)*blend);
      }
      for(const a of spires){
        const x=a.x-p.x,z=a.z-p.z,along=x*sn+z*cs;
        if(along<=0||along>32)continue;
        const lateral=abs(x*cs-z*sn),blend=T.MathUtils.smoothstep(a.r-lateral,-1.45,.55);
        if(!blend)continue;
        const needed=Math.atan2(a.y-ground,max(.15,along-.75*a.r));
        required=max(required,min(1.14,needed)*blend);
      }
    }
    const extra=min(Math.PI/45,max(0,required-neutral));
    lift=snap?extra:T.MathUtils.damp(lift,extra,extra>lift?8:5,dt);
    // Hand the pitch back to a manual drag. As the arm retracts, ease
    // over the opposite roof without a one-frame jump at the transition.
    const auto=max(0,1-abs(tilt-neutral)/.09);
    const crossing=T.MathUtils.smoothstep(amount,0,.20);
    const eave=min(.67,required);
    shoulder=snap?eave:T.MathUtils.damp(shoulder,eave,eave>shoulder?14:5.7,dt);
    passage.pitch=tilt+max(0,shoulder-tilt)*crossing;
    return p?tilt+lift*auto*(1-amount):tilt;
  }
  function read(id){
    const old=sources.get(id);
    if(old&&(!old.failed||performance.now()-old.failed<5000))return old.work;
    const item={};sources.set(id,item);
    item.work=(async()=>{
      const src=await grandeAsset(id,fields[id]);
      const bytes=src instanceof Uint8Array?src:CoastPlatform.browser.assets.base64(src);
      const glb=await new CoastGLTFLoader().parseAsync(bytes.buffer,"");
      item.detail=globalThis.CoastDelivery?.refine(glb,[],detail);
      if(id==="guild-hall"){
        const room=globalThis.GuildHall.makeRoom(T,glb,full);
        scene.add(room.group);
        interiors.push({id,...room});
        item.loaded=true;redraw();return;
      }
      const coats=new Map(),groups=new Map();
      glb.scene.traverse(o=>{
        if(!o.isMesh)return;
        // A single transport may contain several footprints, each with a
        // different set of furniture, wall segments and door hinges.
        const prefix=/^Type(\d+)_/.exec(o.name);
        const type=prefix?Number(prefix[1]):undefined;
        const name=o.name.slice(prefix?.[0].length??0);
        if(!groups.has(type)){
          const rows=homes.list.filter(a=>(location(a)===id||furniture(a)===id)&&(type==null||a.type===type));
          groups.set(type,{rows,batch:[],decor:[]});
        }
        const {rows,batch,decor}=groups.get(type);
        if(!rows.length)return;
        if(o.material.map)o.material.map.anisotropy=full?8:4;
        if(/^(Shell|Room\d|Baseboard|Floor|Ceiling)_/.test(name)){
          decor.push({name,geometry:o.geometry,material:o.material});
          return;
        }
        if(!coats.has(o.material)){
          const m=o.material.clone();
          if(o.geometry.attributes._finish){
            m.customProgramCacheKey=()=>"coast-painted-craft";
            m.onBeforeCompile=shader=>shadeCoastCraft(shader);
          }
          const holder=new T.Mesh(o.geometry,m);
          sight.protect(holder);coats.set(o.material,holder.material);
        }
        const far=name.startsWith("Far_"),part=far?name.slice(4):name;
        const pool=new T.InstancedMesh(o.geometry,coats.get(o.material),rows.length);
        pool.name=name;pool.frustumCulled=false;pool.count=0;
        pool.castShadow=pool.receiveShadow=true;
        pool.instanceMatrix.setUsage(T.DynamicDrawUsage);
        pool.setColorAt(0,white);
        pool.instanceColor.setUsage(T.DynamicDrawUsage);
        batch.push({pool,part,far});
      });
      for(const [type,{rows,batch,decor}] of groups){
        if(batch.length){
          for(const {pool} of batch)scene.add(pool);
          frontages.push({rows,batch,far:batch.some(b=>b.far)});
        }
        if(decor.length){
          const interior=makeRoom(decor);
          scene.add(interior.group);
          interiors.push({id,type,...interior});
        }
      }
      item.loaded=true;redraw();
    })().catch(e=>{
      item.failed=performance.now();
      console.warn("房舍载入未完成，保留原有外观",id,e);
    });
    return item.work;
  }
  function makeRoom(nodes){
    const group=new T.Group(),mats=new Map(),lights=[],tones=[],parts=[];
    const worldToRoom=new T.Matrix4(),side={};
    let placed;
    group.visible=false;
    for(let i=0;i<3;i++){lights.push(new T.Vector4());tones.push(new T.Color(0));}
    for(const o of nodes){
      if(!mats.has(o.material)){
        const m=o.material.clone();
        const painted=!!o.geometry.attributes._finish;
        m.customProgramCacheKey=()=>painted?"home-wash-crafted":"home-wash";
        m.onBeforeCompile=shader=>{
          if(painted)shadeCoastCraft(shader);
          shader.uniforms.homeLight={value:lights};shader.uniforms.homeTone={value:tones};
          shader.uniforms.worldToRoom={value:worldToRoom};
          shader.vertexShader="uniform mat4 worldToRoom; varying vec3 vCabin;\n"+shader.vertexShader.replace("#include <begin_vertex>",
            "#include <begin_vertex>\nvCabin=(worldToRoom*(modelMatrix*vec4(position,1.))).xyz;");
          shader.fragmentShader="varying vec3 vCabin; uniform vec4 homeLight[3]; uniform vec3 homeTone[3];\n"+
            shader.fragmentShader.replace("#include <opaque_fragment>",`
              vec3 glow=vec3(.084,.064,.055);
              for(int j=0;j<3;j++){
                vec3 delta=vCabin-homeLight[j].xyz;
                float d2=dot(delta,delta);
                float a=max(0.,1.-d2*homeLight[j].w);
                glow+=homeTone[j]*(a*a/(1.6+d2));
              }
              outgoingLight+=diffuseColor.rgb*glow;
              #include <opaque_fragment>
            `);
        };
        mats.set(o.material,m);
      }
      const mesh=new T.Mesh(o.geometry,mats.get(o.material));
      mesh.name=o.name;mesh.receiveShadow=true;mesh.castShadow=o.name.startsWith("Room");
      const side=o.name.match(/_(North|South|East|West)(_|$)/)?.[1];
      const pass=o.name.match(/_Pass(\d+)$/);
      parts.push({mesh,side,pass:pass?Number(pass[1]):null,variant:o.name.startsWith("Room")?Number(o.name[4]):-1,ceiling:o.name.startsWith("Ceiling")});
      group.add(mesh);
    }
    function place(a,cut,dx,dz){
      group.visible=true;
      if(placed!==a){
        placed=a;
        group.position.set(a.x,a.base,a.z);group.rotation.y=a.yaw;group.scale.set(a.k,a.sy,a.k);
        group.updateMatrix();worldToRoom.copy(group.matrix).invert();
        a.fitRoom?.(T,a,parts);
        // Keep the furniture in the same units as the skinned player even
        // when the wall kit has been stretched to fit a particular lot.
        if(a.layout.fittings)for(const {mesh} of parts){
          const point=a.layout.fittings[mesh.name];
          if(!point)continue;
          mesh.position.set(point[0],a.spec.floor,point[1]);
          const rug=a.harbor&&mesh.name.endsWith("_Rug")?1.52:1;
          mesh.scale.set(rug/a.k,1/a.sy,rug/a.k);
        }
        for(let j=0;j<lights.length;j++){
          const data=a.layout.lights[j];
          if(!data){tones[j].set(0);continue;}
          const [x,y,z,tone,power,r]=data;
          lights[j].set(x,y,z,1/(r*r));tones[j].set(tone).multiplyScalar(power*.68);
        }
      }
      side.North=-dz;side.South=dz;side.East=dx;side.West=-dx;
      for(const b of parts){
        const front=cut&&side[b.side]>.18&&!b.mesh.name.startsWith("Baseboard");
        b.mesh.visible=!front&&(!cut||!b.ceiling)&&(b.variant<0||a.variant===b.variant)&&(b.pass==null||b.pass===a.south);
      }
    }
    return {group,place};
  }
  // Rotation about the measured door hinge. GLB pivots are baked in house
  // space so the hinge has to be put back after rotating the leaf.
  function emit(pool,a,colour,dx=0,dz=0,turn=0,ys=1,dy=0){
    model.position.set(a.x+a.k*(a.c*dx+a.s*dz),a.base+a.sy*dy,a.z+a.k*(a.c*dz-a.s*dx));
    model.rotation.y=a.yaw+turn;
    model.scale.set(a.k,a.sy*ys,a.k);model.updateMatrix();
    pool.setMatrixAt(pool.count,model.matrix);
    pool.setColorAt(pool.count++,colour);
  }
  function draw(a,batch,lod,cut,angle){
    const variant=abs(Math.round(a.x*5+a.z*11))%5;
    for(const {pool,part,far} of batch){
      if(far!==lod)continue;
      if(a.harbor&&part==="Plinth_Steps"){
        const ys=a.porchDepth/.54;
        emit(pool,a,white,0,0,0,ys,a.spec.floor*(1-ys));continue;
      }
      if(part.startsWith("Plinth_")){
        emit(pool,a,white,0,0,0,a.foundation??1);continue;
      }
      if(cut)continue;
      if(part.startsWith("Trim")&&Number(part[4])!==a.variant)continue;
      if(part.startsWith("RoofB_")&&a.id%3!==0)continue;
      const col=part.startsWith("Roof")||a.harbor&&part==="House"?colours[variant]:white;
      if(part.startsWith("Door")&&a.spec.lift){
        emit(pool,a,col,0,0,0,1-.9*angle,(a.spec.lift+.9*a.spec.floor)*angle);
      }else if(part.startsWith("Door")){
        const sign=part[4]==="L"?1:-1,rx=a.door-sign*a.spec.jamb,rz=a.spec.hinge;
        const turn=sign*(a.spec.single?1.62:Math.PI*.5)*angle;
        // At shoulder height an open inward leaf lies right across the
        // camera arm when circling a small entrance.
        if(a.harbor&&a===peelLeaf)continue;
        emit(pool,a,col,rx*(1-cos(turn))-rz*sin(turn),rz*(1-cos(turn))+rx*sin(turn),turn);
      }else emit(pool,a,col);
    }
  }
  const ready=a=>available(location(a))&&available(furniture(a));
  homes.ready=ready;
  // In a cutaway the camera may sit behind the next roof. Test the
  // visitor's room against that facade, not a radius around the visitor.
  // On the street and at eye level all neighbouring walls remain solid.
  let onDoor=null,peel=null,peelLeaf=null,peelFront=false,turn=0;
  let alongX=0,alongZ=0,slope=0;
  function hidesProp(a){
    if(!peel)return false;
    const dx=a.x-peel.x,dz=a.z-peel.z,along=dx*alongX+dz*alongZ;
    if(along<=0)return false;
    const rx=abs(alongX*a.c-alongZ*a.s),rz=abs(alongX*a.s+alongZ*a.c);
    const spread=rx*a.d+rz*a.w;
    if(abs(dx*alongZ-dz*alongX)>spread+peel.k*peel.spec.iw)return false;
    const edge=rx*a.w+rz*a.d,rise=a.base-peel.y;
    const reach=along-peel.k*peel.spec.id;
    return rise+(a.wall??a.h)>max(0,reach-edge)*slope||rise+a.h>max(0,reach-edge*.64)*slope;
  }
  function prepare(p){
    const work=new Set();
    for(const a of homes.near(p.x,p.z)){
      const d=hypot(a.x-p.x,a.z-p.z);
      if(d<10&&location(a))work.add(location(a));
      if(!furniture(a))continue;
      if(d<7.2||a.hall&&d<20||a.region==="guild"&&d<hypot(a.spec.u,a.spec.d)+3.2)work.add(furniture(a));
    }
    return Promise.all(Array.from(work,read));
  }
  const hiddenByRoom=new Set(),hiddenSpires=new Set();
  function update(s,camera,atlas,inView,sn,cs){
    const p=s.player,active=s.dwelling?.current;
    shown.clear();hiddenByRoom.clear();hiddenSpires.clear();
    let open=atlas?null:active,angle=open?1:0;
    for(const item of sources.values())item.nearest=Infinity;
    // The port has its own thatched silhouette all the way to the horizon.
    // Use it on the atlas too, so zooming never swaps back to a gabled villa.
    if(!available(area.port.building)&&homes.list.some(a=>a.harbor&&(atlas||inView(a.x,a.z))))read(area.port.building);
    if(!atlas&&!s.reach?.active&&!s.court?.inside)for(const a of homes.list){
      const d2=(p.x-a.x)**2+(p.z-a.z)**2;
      const warm=a.hall?28:16;
      if(d2>(area[a.region].radius??warm)**2)continue;
      if(!available(location(a)))read(location(a));
      if(d2<warm**2&&!available(furniture(a)))read(furniture(a));
      const shell=sources.get(location(a)),room=sources.get(furniture(a));
      if(shell?.detail)shell.nearest=min(shell.nearest,d2/16**2);
      if(room?.detail&&room!==shell){
        const x=p.x-a.x,z=p.z-a.z;
        const door=(x*a.c-z*a.s-a.door*a.k)**2+(x*a.s+z*a.c-a.spec.d*a.k)**2;
        room.nearest=min(room.nearest,active===a?0:door/6**2);
      }
      if(active||d2>10**2&&a.region!=="guild"||!ready(a))continue;
      const w=homes.opening(a,p);
      if(w>angle){open=a;angle=w;}
    }
    if(!atlas)for(const item of sources.values()){
      if(!item.detail)continue;
      // Keep the texture through a turn, a street crossing or a map check.
      if(item.nearest<=1)item.detail(true);
      else if(item.nearest>9)item.detail(false);
    }
    const eye=camera.position;
    const inside=open&&homes.local(open,eye.x,eye.z);
    // An open leaf pivots slightly in front of its interior wall. A low
    // camera in this reveal can already see through the door. Do not
    // peel the roof for the few frames it takes to cross the sill.
    const inReveal=!atlas&&active&&inside.v>=active.spec.id&&inside.v<=active.spec.d+.06&&
      abs(inside.u-active.door)<active.spec.jamb-.06;
    const cut=!atlas&&!!active&&(abs(inside.u)>active.spec.iw||abs(inside.v)>active.spec.id&&!inReveal||
      eye.y>active.y+(active.spec.height-.06)*active.sy);
    peelLeaf=null;
    if(active?.harbor&&inside&&!cut&&inside.v>active.spec.hinge-active.spec.jamb*2-.12){
      const u=active.door-active.spec.jamb;
      const actor=homes.local(active,p.x,p.z);
      if(abs(inside.u-u)<.24||(inside.u-u)*(actor.u-u)<0)peelLeaf=active;
    }
    onDoor=open;turn=angle;peel=cut?active:null;
    peelFront=cut&&cs*active.c+sn*active.s>.18;
    if(cut){
      alongX=sn;alongZ=cs;
      slope=(eye.y-active.y)/max(.1,(eye.x-active.x)*sn+(eye.z-active.z)*cs);
      for(const a of homes.list){
        if(a!==active&&a.region===active.region&&hidesProp(roofs.get(a)))hiddenByRoom.add(a);
      }
    }
    if(cut&&active.region==="plorant"){
      for(const a of spires){
        const x=a.x-active.x,z=a.z-active.z,along=x*sn+z*cs;
        if(along>0&&abs(x*cs-z*sn)<a.r+3.5&&a.y-active.y>max(0,along-a.r-2)*slope)
          hiddenSpires.add(a.row);
      }
    }
    for(const room of interiors){
      room.group.visible=false;
      if(open&&room.id===furniture(open)&&(room.type==null||room.type===open.type)&&ready(open))
        room.place(open,cut,sn*open.c-cs*open.s,cs*open.c+sn*open.s,p);
    }
    planes.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    for(const set of frontages){
      for(const {pool} of set.batch)pool.count=0;
      for(const a of set.rows){
        const d2=(p.x-a.x)**2+(p.z-a.z)**2;
        if(!a.harbor){
          if(atlas&&(a.region!=="plorant"||!s.localAtlas||s.localZone!=="plorant"))continue;
          if(a.region!=="plorant"&&d2>(area[a.region].radius-1)**2)continue;
          if(!inView(a.x,a.z))continue;
        }
        shown.add(a);
        if(hiddenByRoom.has(a))continue;
        sphere.center.set(a.x,a.y+3.8,a.z);sphere.radius=5*a.k+5.5;
        if(!planes.intersectsSphere(sphere))continue;
        const limit=a.harbor?(full?26:17):(full?18:11.5);
        const lod=set.far&&(atlas||d2>limit**2||a.harbor&&!inView(a.x,a.z));
        draw(a,set.batch,lod,!atlas&&cut&&active===a,open===a?angle:0);
      }
      for(const {pool} of set.batch){
        pool.visible=pool.count>0;
        if(pool.visible)pool.instanceMatrix.needsUpdate=pool.instanceColor.needsUpdate=true;
      }
    }
  }
  const cut=a=>!!a&&a===peel,angle=a=>a===onDoor?turn:0,occluded=a=>hiddenByRoom.has(a);
  Object.assign(homes,{cut,angle,occluded,frontCut:a=>cut(a)&&peelFront,cutRoom:()=>peel,hidesProp});
  return {prepare,update,clearance,passage,foreground,covers:a=>shown.has(homes.lot(a))||hiddenSpires.has(a),replaced:a=>shown.has(a)};
}
