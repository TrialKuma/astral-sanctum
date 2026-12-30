"use strict";

// Survey coordinates are relative to the western pier. Conversation and
// harvest records are converted to world coordinates by buildExpeditionChart.
globalThis.LusgateLife=(()=>{
  const {sin,cos,hypot,atan2,min,max,PI}=Math;
  const residents=[
    {id:"lu-reaper",name:"采穗人",mesh:"lu-hostler",x:21.1,z:105.5,yaw:1.05,after:"lu-sheaf",
      lines:["手轻些，蓝草一沾露，穗子就往袖口里钻。你瞧，我这两只袖子都沉了。","看饮水槽西边那两只荧蛾。跟它们走，等它们绕起圈来，就能看见低垂的金白露穗。"],
      reply:["找着啦？我头一回跟过去，光顾着看它们，回来才发现草筐落在坡底了。","东拱那头也有一对。饮水槽边那个缠蓝头巾的，认得它们。"]},
    {id:"lu-watcher",name:"巡路绘师",mesh:"lu-surveyor",x:6.59,z:31,yaw:-.78,after:"lu-verge",
      lines:["沿石路进西拱墩，升降台能上巡道。想看清老街的屋顶，半路在望城窗廊下。","要是你也在找荧蛾，先往我身后的东坡走。小心别踩着那丛挂满露水的金穗。"],
      reply:["东坡的草都让风压平了，远看像一片水。","真想听水声，去西侧引水廊。泉沿上刻着好几道深浅不一的线。"]},
    {id:"lu-groom",name:"饲马人",mesh:"lu-groom",x:144,z:20.35,yaw:2.57,after:"lu-pasture",
      lines:["喂马到它鼻子前面去，别站在后蹄边上。刚才两只荧蛾把它逗得直打响鼻。","顺着槽边往南看，它们又往草场里飞了。那儿有一丛金白露穗，别让马蹄给踏平了。"],
      reply:["这下牵马过去，不用再绕那一脚了。","看见山腰那条回头弯了么？顺着马道走，能一直上到守望者驻地。"]},
    {id:"lu-keeper",name:"看钟人",mesh:"lu-keeper",x:19.58,z:-140.85,yaw:-.85,
      lines:["想敲一声？站到铜钟底下，轻轻拉一下就够了。以前在马场干活，我就听着它收工。","往下走，第一个有长椅的街角就是拓印台。"]}
  ];
  const sights=[
    {id:"lu-paddock",name:"围栏边的牧马",x:18.5,z:114.4,
      lines:["马鬃里缠着几根带穗的蓝草，穗尖上还挂着水珠。","风从饮水槽那边吹过来。马耳朵微微一转，草丛里响起一阵细细的扑翅声。"]},
    {id:"lu-spring",name:"泉沿的水痕",x:-125.7,z:-4.3,after:"lu-springbank",
      lines:["浅浅的刻线没入水里，最深的一道伸出泉沿，指向西边的草坡。","两只荧蛾掠过水面，沿着刻线的方向飞了出去。"],
      reply:["水面平了。那道深痕尽头，挂着一粒蓝草籽。"]},
    {id:"lu-bench",name:"树荫下的长椅",x:8.7,z:-126.4,
      lines:["椅背上留着两行小字。","“我在拱顶往北挥手。你看见了吗？”","“看见了。下回换我上去，你坐这儿。”"]}
  ];
  const fountain={id:"lu-fountain",name:"日轮泉",x:24,z:4.8,verb:"饮水",rim:2.9,
    lines:["一捧清水下肚，赶路的疲乏散了。"]};
  function drink(game,source){
    const s=game.state,p=s.player;
    if(source.id!==fountain.id||!s.arch?.outside||!s.running||s.travel||s.aim||p.roll||
      s.fallenAt!=null||s.recoverUntil!=null||p.hp<=0||p.stunUntil>s.time||
      hypot(p.x-source.x,p.z-source.z)>=4.6||!game.catalogue.world.clear(p,source))return false;
    if(game.inCombat()){game.news("脱离战斗后才能饮水");return false;}
    const hp=game.stats().maxHp,amount=Math.ceil(hp-p.hp);
    if(amount>0){
      p.hp=hp;
      s.healedAt=s.time;
      game.news("饮下泉水，生命恢复至上限");
    }else game.news("泉水清凉，生命已满");
    s.effects.push({kind:"number",x:p.x,z:p.z,at:s.time,t:0,life:1,
      text:amount>0?"生命 +"+amount:"生命已满",color:"#7fffb0",size:16});
    return true;
  }
  // A pair of moths ferries the eye from each of the first four landmarks
  // to the nearby ripe ears. The rest sit farther out on the undisturbed hills.
  const sheaves=[
    ["sheaf","蓝草坡金白露穗",5,104,"mana",2,[17,105.5]],
    ["verge","拱前金白露穗",23,27,"focus",1,[11.6,29.7]],
    ["pasture","牧草地金白露穗",145.5,37,"swift",1,[145.9,23.7]],
    ["springbank","泉畔金白露穗",-145,-8,"dew",1,[-130,-6]],
    ["south","南坡金白露穗",21,147,"swift",1],
    ["hollow","背风坡金白露穗",60,98,"guard",1],
    ["sunrise","向阳坡金白露穗",103,72,"mana",3],
    ["bridle","马道旁的金白露穗",88,39,"focus",2],
    ["brook","引水廊下的金白露穗",-87,23,"dew",1],
    ["sunset","西坡金白露穗",-149,43,"resist",1],
    ["wind","风口金白露穗",-85,79,"swift",1],
    ["grass","草海金白露穗",-46,98,"mana",2],
    ["shade","背阴坡金白露穗",-66,-34,"focus",2],
    ["ridge","远丘金白露穗",-122,-73,"guard",2]
  ];
  // A sight line has no walking radius. In particular the camera can
  // look across a kerb, even with its ground projection against a wall.
  function clearView(x,z,u,v){
    const land=SunWalk.terrain;
    if(!land.contains(x,z)||!land.contains(u,v))return false;
    // The prompt sits over the centre, but the player drinks at the rim.
    if(hypot(u-fountain.x,v-fountain.z)<.001){
      const k=min(1,(fountain.rim+.32)/hypot(x-u,z-v));
      u+=(x-u)*k;v+=(z-v)*k;
    }
    const h=land.sample(x,z,false).y,k=land.sample(u,v,false).y;
    const steps=Math.ceil(hypot(u-x,v-z)/.16);
    for(let i=1;i<steps;i++){
      const f=i/steps;
      if(land.obstructed(x+(u-x)*f,h+1.3+(k-h)*f,z+(v-z)*f))return false;
    }
    return true;
  }
  async function readMoth(detail){
    const academy=GrandeWorld.get("plorant"),resident=academy.templates?.get?.("moth");
    if(resident)return resident;
    const tier=detail==="full"?"full":"light",delivery=globalThis.CoastDelivery;
    const entry=delivery?.catalog?.lusgateMoth?.[tier],assets=globalThis.CoastPlatform?.browser?.assets;
    if(entry&&assets?.gunzip&&assets.request){
      try{
        const blob=await assets.request(entry.url,{cache:"force-cache",timeout:45000},response=>{
          if(!response.ok)throw Error("Missing moth");
          return response.blob();
        });
        if(blob.size!==entry.bytes)throw Error("Incomplete moth");
        const buffer=await assets.gunzip(blob);
        if(buffer.byteLength!==entry.size)throw Error("Invalid moth");
        const glb=await new CoastGLTFLoader().parseAsync(buffer,"");
        const insect=glb.scene.getObjectByName("moth"),body=insect?.getObjectByProperty("isSkinnedMesh",true);
        if(!body?.material.map||!body.skeleton?.bones.length)throw Error("Missing moth rig");
        delivery.refine(glb);
        body.castShadow=body.receiveShadow=true;
        body.material.map.anisotropy=tier==="full"?4:2;
        insect.removeFromParent();
        return insect;
      }catch{
        // A partial deployment can still serve the academy's shared rig.
      }
    }
    return (await academy.readScans("actors",detail)).get("moth");
  }
  function install(region){
    region.npcs.push(...residents.map(a=>({...a,resident:true})),...sights,fountain);
    region.clear=clearView;
    region.sites.push(...sheaves.map(([key,name,x,z,loot,amount,flight])=>({
      id:"lu-"+key,name,x,z,loot,amount,flight,resource:true,type:"dewgrass",kind:"dewgrass",skin:"dewgrass",
      size:flight?1.12:1,hp:flight?84:130,labelHeight:flight?1.85:1.65
    })));
    // A failed street read may be retried without re-decoding the rig.
    // Never mark the academy or its terrain ready from this district.
    const prepare=region.prepare;
    let ready,rig;
    region.prepare=(T,detail)=>ready??=(async()=>{
      const [template]=await Promise.all([
        rig??=readMoth(detail).catch(error=>{rig=null;throw error;}),prepare(T,detail)
      ]);
      const mount=region.mount;
      // Street loading and the meadow can finish in either order. Read the
      // scan only at first sight, and retry on the same root after a delay.
      let stand;
      function dress(root){
        if(!stand){
          const scan=region.sward?.scan||region.harvestScan?.();
          if(!scan?.geometry?.attributes.uv||!scan.material?.map)return false;
          stand=ripeSward(T,scan);
        }
        if(!root.children.length){
          const fans=new T.Group(),first=stand.spray.clone();
          const second=first.clone();
          second.rotation.y=2.91;second.scale.set(.89,.86,.87);
          fans.add(first,second);
          fans.rotation.y=root.userData.bearing;
          root.add(fans);
        }
        return true;
      }
      region.spawn=(T,site)=>{
        const root=dewgrass(T,region,site);
        dress(root);
        return root;
      };
      region.updateMob=(root,m,t)=>{
        if(!root.children.length&&!dress(root))return;
        stand.clock.value=t;
        updateDewgrass(root,m,t);
      };
      region.mount=options=>{
        const stage=mount(options),scene=options.scene;
        const flight=flightPaths(T,scene,template,region);
        return {...stage,update(frame){
          stage.update(frame);
          flight(frame);
        }};
      };
    })().catch(error=>{ready=null;throw error;});
  }

  // The foreground blue-sward scan has two ripened ears. Follow their
  // original grain axes, bending the rachis under the weight of the dew.
  // Keep the scanned kernels, UV islands and cut leaf edges on both fans.
  function ripeSward(T,scan){
    const geometry=scan.geometry.clone(),p=geometry.attributes.position;
    const grain=new Float32Array(p.count);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      let X=.82*(x+.36*y),Y=y*1.53,Z=z*.82;
      if(x<-.39&&y>.81&&z<-.215){
        const u=min(1,max(0,(-x-.397)/.425)),w=min(1,u*3);
        const axis=.816+.162*(1-(1-u)**4)-.012*sin(u*PI)+.014*u;
        const b=(y-axis)*(1+3.8*w),d=(z+.26+.018*w)*(1+1.7*w);
        X=-.086-.28*u-.70*d;
        Y=1.245+.22*sin(PI*u)-.16*u*u+b;
        Z=-.212-.31*u+.70*d;
        grain[i]=w;
      }else if(x<-.60&&y>.78&&z>.02){
        const u=min(1,max(0,(-x-.65)/.295));
        const b=3.35*(y-.837-.024*u),d=2.12*(z-.134-.044*u*u);
        X=-.135-.39*u+.37*d;
        Y=1.23+.16*sin(PI*u)-.19*u*u+b;
        Z=.196+.17*u+.93*d;
        grain[i]=1;
      }else{
        // Gather the basal leaves, preserving the asymmetric blue fringe.
        const edge=min(1,(X*X+Z*Z)*1.5);
        const curl=min(1,max(0,(y-.56)*2.7));
        // The short sheath on the back of the scan reaches the higher ear.
        const lift=min(1,max(0,(-z-.04)*10))*curl*curl;
        X-=.29*curl*curl+.11*lift;
        Z+=.45*curl*z-.103*lift;
        Y=Y*(1-.22*edge)-.16*curl*curl+.30*lift;
        grain[i]=min(.97,curl*1.18);
      }
      p.setXYZ(i,X,Y,Z);
    }
    geometry.setAttribute("ripeness",new T.BufferAttribute(grain,1));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();geometry.computeBoundingSphere();
    const clock={value:0},mat=scan.material.clone();
    mat.name="金白露穗 · 蓝草";
    mat.customProgramCacheKey=()=>"LusgateDew";
    mat.onBeforeCompile=shader=>{
      LusgateWind.foliage(shader,clock,false);
      shader.vertexShader="attribute float ripeness; varying float ear;\n"+
        shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n ear=ripeness;");
      shader.fragmentShader="varying float ear;\n"+shader.fragmentShader
        .replace("#include <map_fragment>",`
          #include <map_fragment>
          float vein=dot(diffuseColor.rgb,vec3(.29,.53,.18));
          vec3 silk=mix(vec3(.91,.46,.038),vec3(1.,.94,.72),smoothstep(.18,.86,vein));
          vec3 blade=diffuseColor.rgb*vec3(.72,1.06,1.12);
          blade=mix(blade,vec3(.055,.42,.39)*(.45+vein),sin(3.14159*ear)*.88);
          diffuseColor.rgb=mix(blade,silk,smoothstep(.35,.93,ear));
        `)
        .replace("#include <roughnessmap_fragment>",`
          #include <roughnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,.21,ear*ear);
        `)
        .replace("#include <emissivemap_fragment>",`
          #include <emissivemap_fragment>
          float dew=pow(max(0.,1.-abs(dot(normalize(vViewPosition),normal))),3.);
          totalEmissiveRadiance+=ear*ear*(silk*.24+dew*vec3(.33,.52,.72));
        `);
    };
    // Fill out the nodding seed heads with alternate ranks of the scan's
    // own kernels. The leaf base stays a single fan, even at close range.
    const tips=[],index=geometry.index.array;
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];
      if(min(grain[a],grain[b],grain[c])>.98)tips.push(a,b,c);
    }
    const spray=new T.Mesh(geometry,mat);
    if(tips.length){
      const head=geometry.clone();
      head.attributes=geometry.attributes;
      head.setIndex(tips);
      const ranks=new T.InstancedMesh(head,mat,7),pose=new T.Matrix4();
      for(let i=0;i<ranks.count;i++){
        const a=(i+1)*2.4,spread=.94+.19*cos(a);
        pose.makeRotationY(.29*sin(a)).scale(new T.Vector3(spread,1+.073*cos(a+.85),spread));
        ranks.setMatrixAt(i,pose);
      }
      spray.add(ranks);
    }
    return {spray,clock};
  }
  function dewgrass(T,region,site){
    const root=new T.Group();
    root.userData.bearing=(site.surveyIndex??0)*2.1;
    const x=site.x-region.x,z=site.z-region.z,h=region.height;
    const dx=h(x+.5,z)-h(x-.5,z),dz=h(x,z+.5)-h(x,z-.5);
    root.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-dx,1,-dz).normalize());
    root.userData.groundY=h(x,z);
    root.name=site.name;
    return root;
  }
  function updateDewgrass(root,m,t){
    const fans=root.children[0],hit=sin(PI*min(1,max(0,m.flash/.16)));
    const fall=m.dead?min(1,max(0,(t-m.fall)/.38)):0;
    root.position.set(m.x,root.userData.groundY-.035,m.z);
    root.scale.setScalar(m.site.size*max(.001,1-fall*fall));
    fans.rotation.z=.20*hit+.95*fall;
    fans.scale.y=1-.11*hit-.58*fall;
  }

  function moth(T,template){
    const insect=template.clone(true),mesh=insect.getObjectByProperty("isSkinnedMesh",true);
    const {bones,boneInverses}=mesh.skeleton;
    const joints=bones.map(b=>insect.getObjectByName(b.name));
    mesh.bind(new T.Skeleton(joints,boneInverses),mesh.bindMatrix);
    mesh.material=mesh.material.clone();
    mesh.material.emissiveMap=mesh.material.map;
    mesh.material.emissive.setRGB(.63,.79,.84);
    const wings=["L","R"].map(side=>["Wing","Tip","Fan"].map(part=>insect.getObjectByName("M_"+part+side)));
    return {insect,wings};
  }
  function flightPaths(T,scene,template,region){
    const paths=region.sites.filter(a=>a.flight).map((a,i)=>{
      const pair=[moth(T,template),moth(T,template)],nest=new T.Group();
      nest.name="荧蛾 · "+a.name;scene.add(nest);
      pair.forEach(({insect},j)=>{
        insect.scale.multiplyScalar(.27-.044*j);
        nest.add(insect);
      });
      const [x,z]=a.flight,dx=a.x-x,dz=a.z-z,length=hypot(dx,dz);
      return {id:a.id,pair,nest,x,z,dx,dz,length,i};
    });
    let owner;
    return ({s,p,dt})=>{
      if(owner!==s){
        owner=s;
        for(const path of paths){
          path.mob=s.mobs.find(m=>m.site.id===path.id);
          path.distance=0;
        }
      }
      const px=p.x-region.x,pz=p.z-region.z;
      for(const path of paths){
        const {mob,nest,pair,x,z,dx,dz,length,i}=path;
        const distance=hypot(px-x,pz-z);
        nest.visible=!!mob&&!mob.dead&&distance<46;
        if(!nest.visible){path.distance=0;continue;}
        // Stay a few paces ahead. Return to the verge if the walker leaves.
        const along=((px-x)*dx+(pz-z)*dz)/length;
        const target=distance>length+9?0:min(length,max(0,along+5));
        const delta=s.running?min(dt,.1):0,speed=delta*7.2;
        const stride=max(-speed,min(speed,target-path.distance));
        path.distance+=stride;
        const motion=delta?stride/(delta*length):0;
        const u=path.distance/length;
        for(let j=0;j<2;j++){
          const {insect,wings}=pair[j],t=s.time+i*3.82+j*2.1;
          const a=t*1.75+j,flap=sin(t*16.7);
          const X=x+dx*u+.74*sin(a),Z=z+dz*u+.56*cos(a);
          insect.position.set(region.x+X,region.height(X,Z)+1.34+.23*sin(t*3.4)+.25*j,region.z+Z);
          const yaw=atan2(motion*dx+1.295*cos(a),motion*dz-.98*sin(a));
          const turn=yaw-insect.rotation.y;
          const facing=insect.rotation.y+atan2(sin(turn),cos(turn))*min(1,delta*11);
          insect.rotation.set(.14+.05*flap,facing,.16*sin(a),"YXZ");
          wings.forEach(([wing,tip,fan],side)=>{
            const sign=side?-1:1;
            wing.rotation.y=sign*(.37+.81*flap);
            tip.rotation.y=sign*(.13+.36*sin(t*16.7-.62));
            fan.rotation.y=sign*(.17+.23*sin(t*16.7-.38));
          });
        }
      }
    };
  }
  return {install,drink};
})();
