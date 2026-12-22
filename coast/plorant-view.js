"use strict";

// Coarse and fine use the same survey. Only the baked resolution and terrain
// tessellation change, so a lane or a fight never moves when detail changes.
((r)=>{
  const {PI,hypot,sin,cos,max,min,abs,sqrt}=Math;
  const tau=PI*2;
  const sat=x=>max(0,min(1,x));
  const fade=(a,b,v)=>{const t=sat((v-a)/(b-a));return t*t*(3-2*t);};
  let ground,library,catalogue;
  async function readGround(T,detail){
    const tier=detail==="full"?"Full":"Light",key="PlorantGround"+tier;
    if(!globalThis[key]){
      const src="./coast/assets/plorant/ground-"+tier.toLowerCase()+".js";
      try{await CoastPlatform.browser.assets.script(src,{keep:true});}
      catch(cause){throw new Error("博洛伦地砖资源未就绪",{cause});}
    }
    const loader=new T.TextureLoader(),maps={};
    await Promise.all(Object.entries(globalThis[key]).map(async([name,bytes])=>{
      const tex=await loader.loadAsync("data:image/webp;base64,"+bytes);
      tex.colorSpace=T.SRGBColorSpace;
      if(name!=="court"&&name!=="altar")tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping;
      tex.anisotropy=detail==="full"?4:2;
      maps[name]=tex;
    }));
    return maps;
  }
  r.prepare=async function(T,detail){
    [ground,library,catalogue]=await Promise.all([readGround(T,detail),r.readScans("city",detail),r.readScans("actors",detail)]);
    r.templates=catalogue;
    // The lamp crown is cast once. Market keepers suspend that same glass
    // housing in garlands and leave the street-lamp post in the foundry.
    const lamp=library.get("lamp");
    if(lamp&&!library.has("lantern")){
      const globe=lamp.clone(),g=globe.geometry=lamp.geometry.clone();
      const pos=g.attributes.position,ids=g.index,faces=[];
      for(let i=0;i<ids.count;i+=3){
        const a=ids.getX(i),b=ids.getX(i+1),c=ids.getX(i+2);
        if((pos.getY(a)+pos.getY(b)+pos.getY(c))/3>.586)faces.push(a,b,c);
      }
      g.setIndex(faces);
      for(let i=0;i<pos.count;i++)pos.setY(i,max(0,(pos.getY(i)-.586)/.414));
      g.computeBoundingBox();g.computeBoundingSphere();
      library.set("lantern",globe);
    }
  };

  // A top-down survey texture encodes the graded roadway, inlaid curbs and
  // pools cast by fixed lanterns. No district art is drawn into this mask.
  function lightingPlan(T,full){
    const c=document.createElement("canvas"),unit=full?6:4;
    c.width=480*unit;c.height=420*unit;
    const g=c.getContext("2d");
    g.scale(unit,unit);g.translate(240,210);
    g.fillStyle="#000";g.fillRect(-241,-211,482,422);
    g.lineCap=g.lineJoin="round";
    for(const [width,tone] of [[10.5,"#310000"],[9.4,"#600000"],[8.6,"#b44000"],[8.03,"#fca400"],[7.63,"#e21200"],[7.42,"#ffc700"],[7.19,"#ff1800"],[5.9,"#ff0000"]]){
      g.strokeStyle=tone;g.lineWidth=width;
      g.beginPath();
      for(const path of r.trails){
        g.moveTo(...path[0]);for(let i=1;i<path.length;i++)g.lineTo(...path[i]);
      }
      g.stroke();
    }
    g.globalCompositeOperation="lighter";
    for(const a of r.lots){
      if(a.kind!=="lamp"&&a.kind!=="pillar"&&a.kind!=="tower")continue;
      const span=a.kind==="tower"?8:a.kind==="pillar"?a.w*1.08:4.2;
      const gradient=g.createRadialGradient(a.x,a.z,0,a.x,a.z,span);
      gradient.addColorStop(0,"#0000ff");gradient.addColorStop(.48,"#000064");gradient.addColorStop(1,"#000000");
      g.fillStyle=gradient;
      g.fillRect(a.x-span,a.z-span,span*2,span*2);
    }
    const mask=new T.CanvasTexture(c);
    mask.flipY=false;mask.anisotropy=2;
    return mask;
  }
  function terrain(T,parent,full,clock){
    const mat=new T.MeshStandardMaterial({roughness:.92});
    const data={uTime:clock,plan:{value:lightingPlan(T,full)}};
    for(const [name,texture] of Object.entries(ground))data["pl_"+name]={value:texture};
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,data);
      s.vertexShader="attribute vec3 area;varying vec3 vArea;varying vec2 vMetre;\n"+s.vertexShader.replace(
        "#include <begin_vertex>","#include <begin_vertex>\nvMetre=position.xz;vArea=area;");
      s.fragmentShader=`
        uniform sampler2D pl_alley, pl_marble, pl_plaza, pl_cavern, pl_court, pl_altar, plan;
        uniform float uTime;
        varying vec3 vArea;
        varying vec2 vMetre;
        vec4 insignia(sampler2D painting, vec2 origin, float diameter){
          vec2 uv=(vMetre-origin)*vec2(1.,-1.)/diameter+.5;
          vec4 pigment=texture2D(painting,uv);
          pigment.a*=1.-smoothstep(.487,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
          return pigment;
        }\n`+s.fragmentShader.replace("#include <map_fragment>",`
          vec2 at=vMetre;
          vec3 road=texture2D(plan,at/vec2(480.,420.)+.5).rgb;
          vec3 stone=texture2D(pl_alley,at*.168).rgb;
          vec3 ivory=texture2D(pl_marble,at*.118).rgb;
          vec3 gold=texture2D(pl_plaza,at*.105).rgb;
          vec3 basalt=texture2D(pl_cavern,at*.121).rgb;
          float high=vArea.x,deep=vArea.y,market=vArea.z;
          vec3 ground=stone*vec3(.84,.78,1.07);
          ground=mix(ground,gold*vec3(1.,.91,.81),market);
          ground=mix(ground,ivory,high);
          ground=mix(ground,basalt*vec3(1.31,1.68,2.),deep);
          vec3 shoulder=mix(ground*.62,basalt*vec3(1.1,.8,1.4),.32);
          ground=mix(shoulder,ground,road.r);
          ground=mix(ground,stone*vec3(1.11,1.42,1.71),deep*road.r*.22);
          ground+=road.g*mix(vec3(.3,.187,.063),vec3(.014,.157,.19),deep);
          vec4 seal=insignia(pl_court,vec2(-101.,-83.),24.);
          vec4 coin=insignia(pl_court,vec2(0.,-8.),29.6);
          vec4 ore=insignia(pl_altar,vec2(-122.,101.),28.);
          ground=mix(ground,seal.rgb,seal.a);
          ground=mix(ground,coin.rgb,coin.a*.87);
          ground=mix(ground,ore.rgb*1.22,ore.a);
          diffuseColor.rgb*=ground;
          vec3 wash=mix(vec3(.32,.117,.032),vec3(.009,.142,.235),deep);
          totalEmissiveRadiance+=road.b*wash*(.91+.09*sin(.25*at.x+uTime*1.8));
          totalEmissiveRadiance+=(ore.rgb*ore.a+.27*basalt)*(.18+.11*cos(2.3*uTime))*deep;
        `);
    };
    // Small contiguous patches give hardware frustum rejection on a phone.
    const count=full?42:29,size=42,step=size/count;
    for(let bx=-6;bx<6;bx++)for(let bz=-5;bz<5;bz++){
      const x0=bx*size,z0=bz*size;
      if(hypot(max(0,abs(x0+21)-21)/r.rx,max(0,abs(z0+21)-21)/r.rz)>1.15)continue;
      const points=[],area=[],indices=[],normals=[];
      for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){
        const x=x0+i*step,z=z0+j*step,edge=hypot(x/r.rx,z/r.rz);
        const y=r.height(x,z)-32*fade(1.011,1.17,edge);
        const a=r.height(x-.2,z)-r.height(x+.2,z),b=r.height(x,z-.2)-r.height(x,z+.2),d=1/hypot(a,.4,b);
        points.push(x,y,z);normals.push(a*d,.4*d,b*d);
        area.push(r.terrace(x,z),r.depth(x,z),fade(68,22,hypot(x,z+8)));
        if(j&&i){
          const n=i+j*(count+1),m=n-count-1;
          indices.push(m-1,n-1,n,m-1,n,m);
        }
      }
      const geo=new T.BufferGeometry();
      geo.setAttribute("position",new T.Float32BufferAttribute(points,3));
      geo.setAttribute("normal",new T.Float32BufferAttribute(normals,3));
      geo.setAttribute("area",new T.Float32BufferAttribute(area,3));
      geo.setIndex(indices);geo.computeBoundingSphere();
      const tile=new T.Mesh(geo,mat);
      tile.receiveShadow=true;tile.name="博洛伦 · 街面";
      parent.add(tile);
    }
  }


  function masonry(T,parent,full,clock){
    const origin={value:new T.Vector3()},surfaces=new Map(),accents=[];
    const sight={value:[new T.Vector4(),new T.Vector4(),new T.Vector4()]},projected=new T.Vector3();
    const tints=["#ffffff","#ddb4ff","#afffeb","#ffbb9b"];
    for(const a of r.lots){
      if(!surfaces.has(a.kind))surfaces.set(a.kind,[]);
      surfaces.get(a.kind).push(a);
      if(a.kind==="lamp"||a.kind==="lantern"||a.kind==="pillar"||a.kind==="spire"||a.kind==="cluster"&&a.variant){
        const lamp=a.kind==="lamp"||a.kind==="lantern",blue=a.kind==="pillar"||a.kind==="spire";
        accents.push([a.x,a.y+a.h*(lamp?.72:blue?.75:.54),a.z,lamp?[1,.51,.13]:blue?[.04,.66,1]:[.54,.12,1],
          lamp?(a.kind==="lantern"?1.83:2.6):blue?a.w*1.26:a.w*.87]);
      }
    }
    const table=[],dummy=new T.Object3D(),tone=new T.Color();
    const planes=new T.Frustum(),vp=new T.Matrix4();
    for(const [kind,rows] of surfaces){
      const template=library.get(kind)||catalogue.get(kind);
      if(!template)throw new Error("博洛伦分件丢失 · "+kind);
      const material=template.material.clone();
      material.map.anisotropy=full?4:2;
      material.color.setScalar(1.16);
      const luminous=["lamp","lantern","cluster","pillar","spire","dome","counter"].includes(kind);
      material.customProgramCacheKey=()=>kind;
      material.onBeforeCompile=shader=>{
        shader.uniforms.uTime=clock;
        shader.fragmentShader="uniform float uTime;\n"+shader.fragmentShader.replace("#include <emissivemap_fragment>",`
          #include <emissivemap_fragment>
          vec3 base=diffuseColor.rgb;
          float violet=smoothstep(.06,.31,base.b-base.g);
          float aqua=smoothstep(.13,.38,base.g-base.r);
          float amber=smoothstep(.14,.4,base.r-base.b)*smoothstep(.13,.4,base.g);
          float plorantGlow=${luminous?".34":".11"}+.058*sin(2.05*uTime);
          totalEmissiveRadiance+=base*max(violet,aqua)*plorantGlow;
          totalEmissiveRadiance+=base*amber*${kind==="lamp"||kind==="lantern"?".86":".23"};
        `);
      };
      const glass=material.clone();
      glass.transparent=true;glass.depthWrite=false;glass.opacity=.23;
      glass.customProgramCacheKey=()=>"plorant-veil";
      glass.onBeforeCompile=shader=>{
        shader.uniforms.visitor=origin;
        shader.uniforms.sight=sight;
        shader.fragmentShader="uniform vec3 visitor;uniform vec4 sight[3];\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
          vec3 sightline=(viewMatrix*vec4(visitor,1.)).xyz;
          float scale=max(.05,-vViewPosition.z/min(-.1,sightline.z));
          float radius=length(vViewPosition.xy+scale*sightline.xy);
          diffuseColor.a*=smoothstep(1.8,5.9,radius);
          for(int i=0;i<3;i++){
            if(sight[i].w<=0.)continue;
            vec3 quarry=(viewMatrix*vec4(sight[i].xyz,1.)).xyz;
            float distanceHere=max(.05,-vViewPosition.z/min(-.1,quarry.z));
            float windowSize=length(vViewPosition.xy+distanceHere*quarry.xy);
            diffuseColor.a*=smoothstep(sight[i].w,sight[i].w+1.46,windowSize);
          }
          #include <opaque_fragment>
        `);
      };
      function group(mat,shade){
        const batch=new T.InstancedMesh(template.geometry,mat,rows.length);
        batch.name="博洛伦 · "+kind;
        batch.frustumCulled=false;batch.castShadow=shade;batch.receiveShadow=true;
        batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
        parent.add(batch);
        return batch;
      }
      const solid=group(material,true),ghost=group(glass,false);
      const pale=["stall","counter"].includes(kind);
      for(const a of rows){
        const i=a.variant||0;
        a.tint=new T.Color(pale?[0xffffff,0x89c5ef,0xfcdf88,0xfca7bb][i]:tints[i]);
        if(kind==="pillar"&&i===1)a.tint.set("#e0a6ff");
        a.radius=.52*hypot(a.w,a.d);
        a.c=cos(a.yaw);a.s=sin(a.yaw);
      }
      table.push({solid,ghost,rows});
    }

    // The renderer has only one draw per part, so its built-in frustum
    // rejection cannot discard individual instances. Test the oriented
    // bounds here and retain off-screen roofs that can still cast a shadow.
    function visible(a,base,atlas){
      const x=r.x+a.x,y=base+a.h*.5,z=r.z+a.z;
      for(const plane of planes.planes){
        const {x:u,y:v,z:w}=plane.normal;
        const extent=(abs(u*a.c-w*a.s)*a.w+abs(v)*a.h+abs(u*a.s+w*a.c)*a.d)*.5;
        const shade=atlas?0:max(0,1.05*u-.335*w)*a.h;
        if(u*x+v*y+w*z+plane.constant+extent+shade<-.46)return false;
      }
      return true;
    }
    function position(item,target,y){
      const index=target.count++;
      dummy.position.set(item.x,y,item.z);
      dummy.scale.set(item.w/2,item.h,item.d/2);
      dummy.rotation.y=item.yaw;
      dummy.updateMatrix();target.setMatrixAt(index,dummy.matrix);
      target.setColorAt(index,tone.copy(item.tint));
    }
    function sweep({game,s,p,t,atlas,camera,inView}){
      const x=p.x-r.x,z=p.z-r.z,y=r.height(x,z);
      origin.value.set(p.x,y+1.18,p.z);
      planes.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      const A=camera.position.x-p.x,B=camera.position.z-p.z,d=max(.001,hypot(A,B));
      const vx=A/d,vz=B/d,pitch=(camera.position.y-y)/d;
      // The shoulder camera already stays on the walkable side of a wall.
      // At eye level the projected player-to-camera vector can be zero.
      const cutaway=!atlas&&d>4.5;
      const pins=sight.value;
      for(const point of pins)point.w=0;
      if(cutaway){
        // Reserve a clear window for the selected target and two nearby
        // discoveries. The camera can be behind a roof even with a clear
        // horizontal line of sight from the player to the target.
        const nearby=[],selected=game.target?.();
        if(selected)nearby.push({m:selected,d:-1});
        for(const m of s.mobs){
          if(m===selected||m.dead)continue;
          const a=m.x-p.x,b=m.z-p.z,d=a*a+b*b;
          if(d<4||d>1225||game.available&&!game.available(m))continue;
          const y=r.height(m.x-r.x,m.z-r.z)+(m.site.skin==="moth"?1.38:m.site.resource?.69:1.17);
          projected.set(m.x,y,m.z).project(camera);
          if(abs(projected.x)>.95||abs(projected.y)>.92||projected.z>1)continue;
          nearby.push({m,d});
        }
        nearby.sort((a,b)=>a.d-b.d);
        let n=0;
        for(const {m} of nearby){
          const u=m.x-r.x,v=m.z-r.z;
          if(!r.clear(x,z,u,v))continue;
          const k=min(3.25,max(1.15,m.site.size*1.32));
          pins[n++].set(m.x,r.height(u,v)+k*.77,m.z,k);
          if(n===pins.length)break;
        }
      }
      for(const {solid,ghost,rows} of table){
        solid.count=ghost.count=0;
        for(const a of rows){
          if(!inView(a.x+r.x,a.z+r.z)){
            const high=a.y+a.h-y;
            if(atlas||high<14||!inView(a.x+r.x-high*vx/pitch,a.z+r.z-high*vz/pitch))continue;
          }
          const u=a.x-x,v=a.z-z;
          const near=u*vx+v*vz,lateral=abs(u*vz-v*vx);
          const base=a.y+(a.motion||0)*sin(.91*t+.045*a.x);
          if(!visible(a,base,atlas))continue;
          let hides=cutaway&&a.h>1.65&&near>-.42*a.radius&&near<d+a.radius&&lateral<a.radius+2.98&&
            y+pitch*max(0,near-a.radius)<base+a.h+1.65&&y+pitch*(near+a.radius)+2.5>base;
          if(!hides&&cutaway&&a.h>1.75)for(const q of pins){
            if(!q.w)break;
            const dx=a.x+r.x-q.x,dz=a.z+r.z-q.z;
            const depth=dx*vx+dz*vz;
            if(depth<-.35*a.radius||depth>d+a.radius||abs(dx*vz-dz*vx)>a.radius+q.w)continue;
            const ray=q.y+pitch*depth;
            if(ray-(pitch*a.radius+q.w)<base+a.h&&ray+(pitch*a.radius+q.w)>base){hides=true;break;}
          }
          position(a,hides?ghost:solid,base);
        }
        for(const mesh of [solid,ghost]){
          mesh.visible=mesh.count>0;
          if(mesh.visible){
            mesh.instanceMatrix.needsUpdate=true;
            mesh.instanceColor.needsUpdate=true;
          }
        }
      }
    }
    return {sweep,accents};
  }

  // These are light volumes only. Geometry, silhouettes, rooflines and props
  // all come from the independently scanned and texture-baked pieces.
  function lights(T,parent,accents,clock){
    const values=[],colours=[],sizes=[];
    for(const [x,y,z,rgb,d] of accents){values.push(x,y,z);colours.push(...rgb);sizes.push(d);}
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(values,3));
    geometry.setAttribute("tint",new T.Float32BufferAttribute(colours,3));
    geometry.setAttribute("diameter",new T.Float32BufferAttribute(sizes,1));
    const mat=new T.ShaderMaterial({
      uniforms:{uTime:clock,pixelHeight:{value:980}},
      vertexShader:`
        attribute float diameter;
        attribute vec3 tint;
        uniform float pixelHeight,uTime;
        varying vec3 colour;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          p.z+=diameter*.24;
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(diameter*pixelHeight*projectionMatrix[1][1]*.5/max(1.,-p.z),.3,210.);
          colour=tint*(.94+.08*sin(uTime*1.7+position.x));
        }`,
      fragmentShader:`
        varying vec3 colour;
        void main(){
          vec2 d=gl_PointCoord-.5;
          float r=dot(d,d);
          float opacity=.36*exp(-25.*r)+.13*exp(-138.*r);
          gl_FragColor=vec4(colour,opacity);
        }`,
      blending:T.AdditiveBlending,depthWrite:false,transparent:true
    });
    const mesh=new T.Points(geometry,mat);
    mesh.renderOrder=4;parent.add(mesh);
    return (atlas,h)=>{mesh.visible=!atlas;mat.uniforms.pixelHeight.value=h;};
  }


  function spores(T,parent,full,clock){
    const count=full?1360:710,clouds=full?116:78;
    const geo=new T.BufferGeometry(),xyz=new Float32Array(count*3),traits=new Float32Array(count*3);
    let seed=860657;
    function draw(){return (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;}
    for(let i=0;i<count;i++){
      xyz[3*i]=draw()*68;
      xyz[3*i+1]=draw();
      xyz[3*i+2]=draw()*68;
      traits[3*i]=i<clouds?6+7*draw():.044+draw()*.067;
      traits[3*i+1]=draw()*tau;traits[3*i+2]=draw();
    }
    geo.setAttribute("position",new T.BufferAttribute(xyz,3));
    geo.setAttribute("bias",new T.BufferAttribute(traits,3));
    const mat=new T.ShaderMaterial({
      uniforms:{uTime:clock,eye:{value:new T.Vector2()},pixelHeight:{value:990},underground:{value:0},weight:{value:1}},
      vertexShader:`
        uniform float pixelHeight,uTime,underground,weight;
        uniform vec2 eye;
        attribute vec3 bias;
        varying vec3 colour;
        varying vec2 falloff;
        void main(){
          float cloud=step(1.,bias.x);
          float angle=bias.y;
          float drift=sin(.22*uTime+angle);
          vec2 uv=mod(position.xz+vec2(uTime*.59+1.13*drift,1.75*drift)-eye+34.,68.)-34.;
          vec2 q=eye+uv;
          float k=smoothstep(36.,111.,q.y-.094*q.x+5.*sin(.033*q.x));
          float high=smoothstep(12.,65.,-.74*q.x-.68*q.y-14.)*(1.-smoothstep(-43.,28.,q.x))*(1.-smoothstep(-30.,27.,q.y));
          float ground=17.2+11.8*high-14.5*k;
          float life=fract(position.y+.051*uTime);
          float h=mix(.18+6.*life+.28*sin(uTime+angle),.85+position.y*1.94,cloud);
          vec4 v=modelViewMatrix*vec4(q.x,ground+h,q.y,1.);
          gl_Position=projectionMatrix*v;
          gl_PointSize=clamp(bias.x*pixelHeight*projectionMatrix[1][1]*.5/max(1.,-v.z),1.,380.);
          colour=mix(vec3(.89,.58,1.),vec3(.27,.94,1.),underground*bias.z);
          colour=mix(colour,vec3(.61,.34,.86),.67*cloud);
          float strength=mix(.76*min(1.,8.*min(life,1.-life)),.12,cloud);
          strength*=smoothstep(1.3,4.5,length(uv))*(1.-smoothstep(21.,33.,length(uv)));
          falloff=vec2(strength*weight,cloud);
        }`,
      fragmentShader:`
        varying vec3 colour;
        varying vec2 falloff;
        void main(){
          vec2 point=gl_PointCoord-.5;
          float shape=mix(1.-smoothstep(.0,.25,dot(point,point)),exp(-23.*dot(point,point)),falloff.y);
          gl_FragColor=vec4(colour,falloff.x*shape);
        }`,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending
    });
    const field=new T.Points(geo,mat);
    field.frustumCulled=false;field.renderOrder=6;
    parent.add(field);
    return (atlas,w,h,x,z,low)=>{
      field.visible=!atlas&&w>.05;
      mat.uniforms.weight.value=w;
      mat.uniforms.pixelHeight.value=h;
      mat.uniforms.eye.value.set(x,z);
      mat.uniforms.underground.value=low;
    };
  }

  r.mount=function({T,scene,sun,hemi,detail,renderer}){
    const full=detail==="full",clock={value:0},parent=new T.Group();
    parent.name="紫雾魔晶之都 · 博洛伦";
    parent.position.set(r.x,0,r.z);scene.add(parent);
    terrain(T,parent,full,clock);
    const {sweep,accents}=masonry(T,parent,full,clock);
    const lanterns=lights(T,parent,accents,clock),haze=spores(T,parent,full,clock);
    const tint=(...codes)=>codes.map(code=>new T.Color(code));
    const [mist,sky,night,fair]=tint("#a588ce","#cbd8e8","#383474","#d4b2bb");
    const [lilac,white,indigo,warm]=tint("#efdaff","#fff2de","#a5caff","#ffe3a9");
    const [plum,chalk,carbon]=tint("#9172ae","#a1b6c5","#6d567f");
    // Drape the ward over the same sampled terrain used for movement.
    const vertices=[],wardRadius=r.lampRadius||7.5;
    for(const l of r.lamps){
      function edge(i,radius){
        const angle=i*Math.PI/32,x=l.x+radius*Math.sin(angle),z=l.z+radius*Math.cos(angle);
        return [x,r.height(x,z)+.086,z];
      }
      for(let i=0;i<64;i++){
        const a=edge(i,wardRadius),b=edge(i+1,wardRadius),c=edge(i,wardRadius-.12),d=edge(i+1,wardRadius-.12);
        vertices.push(...a,...b,...c,...c,...b,...d);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    const wards=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x94ffe9,side:T.DoubleSide,
      transparent:true,opacity:.56,depthWrite:false,blending:T.AdditiveBlending}));
    parent.add(wards);
    const fog=new T.Fog(mist,32,106);
    scene.background=new T.Color();
    return {update(frame){
      const {t,p,atlas,camera,focus,s}=frame;
      clock.value=t;
      const x=p.x-r.x,z=p.z-r.z;
      wards.visible=!atlas;
      const law=r.fieldLaw(p,s),low=r.depth(x,z),high=law==="surge"||law==="clear"?1:r.terrace(x,z),market=fade(68,22,hypot(x,z+8));
      const distance=camera.position.distanceTo(focus);
      fog.color.copy(mist).lerp(fair,market*.78).lerp(sky,high).lerp(night,low);
      fog.near=max(0,distance-11+high*18+market*3);
      fog.far=distance+43+high*76+market*12;
      scene.fog=atlas?null:fog;
      scene.background.copy(atlas?night:fog.color);
      const roof=atlas?.48:high,deep=atlas?.18:low;
      hemi.color.copy(lilac).lerp(white,roof).lerp(indigo,deep);
      hemi.groundColor.copy(plum).lerp(chalk,roof).lerp(carbon,deep);
      hemi.intensity=1.84+.29*roof+.24*deep;
      sun.color.copy(white).lerp(warm,market*.56).lerp(indigo,deep*.63);
      sun.intensity=2.04+.28*roof-.52*deep;
      sweep(frame);
      const h=renderer.domElement.height;
      lanterns(atlas,h);
      const boss=s.mobs.find(m=>m.site.id===r.gate);
      const outbreak=boss?.crystal?.mist&&boss.aggressive?1.53:1;
      haze(atlas,(1-.93*high-.25*market)*outbreak,h,x,z,low);
    }};
  };
})(globalThis.GrandeRegion);
