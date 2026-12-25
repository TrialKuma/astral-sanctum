"use strict";

// Encode which straight run and which doorstep own each patch of ground.
// IDs are fetched without filtering. The shader measures the actual kerb
// in metres, so a low-res survey never turns into a staircase at eye level.
function makePlorantPaving(r,unit){
  const {min,max,ceil,abs,hypot,sin,cos}=Math;
  const w=480*unit,h=420*unit,mask=new Uint8Array(w*h*4),near=new Uint16Array(w*h);
  const axes=new Float32Array(256*2*4);
  let segment=0,house=0;
  function visit(x0,z0,x1,z1,pad,fill){
    const L=max(0,Math.floor((min(x0,x1)-pad)*unit+w/2)),R=min(w,ceil((max(x0,x1)+pad)*unit+w/2));
    const T=max(0,Math.floor((min(z0,z1)-pad)*unit+h/2)),B=min(h,ceil((max(z0,z1)+pad)*unit+h/2));
    for(let j=T;j<B;j++)for(let i=L;i<R;i++)
      fill(i+j*w,(i+.5-w/2)/unit-x0,(j+.5-h/2)/unit-z0);
  }
  near.fill(65535);
  for(const path of r.trails)for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[X,Z]=path[i];
    const dx=X-x,dz=Z-z,L=hypot(dx,dz);
    if(L<.01)continue;
    if(++segment>255)throw Error("Too many street runs in Plorant");
    axes.set([x,z,dx,dz],segment*4);
    visit(x,z,X,Z,7.3,(n,u,v)=>{
      const t=min(1,max(0,(u*dx+v*dz)/(L*L)));
      const d=64*((u-dx*t)**2+(v-dz*t)**2);
      if(d>7.3*7.3*64)return;
      const old=near[n],k=n*4;
      // Fade the courses into larger flagstones at intersections and at
      // the bisector of two streets. Adjacent runs never bend the same UVs.
      const joint=min(1,abs(old-d)/max(64,12*Math.sqrt(d)));
      if(d>=old){mask[k+1]=min(mask[k+1],Math.round(255*joint));return;}
      near[n]=Math.round(d);
      mask[k]=segment;
      mask[k+1]=Math.round(255*min(joint,max(0,(min(t,1-t)*L-2.6)/2.9),1));
    });
  }
  near.fill(65535);
  for(const a of r.lots){
    if(a.kind==="house"){
      if(++house>255)throw Error("Too many frontages in Plorant");
      const c=cos(a.yaw),s=sin(a.yaw),x=a.w*.5,z=a.d*.5;
      axes.set([a.x,a.z,s*x,c*x],(256+house)*4);
      visit(a.x,a.z,a.x,a.z,hypot(x,z)+5,(n,u,v)=>{
        const across=abs(u*c-v*s),along=u*s+v*c;
        const d=128*hypot(max(0,across-x),max(0,abs(along)-z));
        if(d>128*4.6||d>=near[n])return;
        near[n]=Math.round(d);mask[n*4+3]=house;
      });
    }else if(a.kind==="lamp"||a.kind==="pillar"||a.kind==="tower"){
      const span=a.kind==="tower"?8:a.kind==="pillar"?a.w*1.08:4.2;
      visit(a.x,a.z,a.x,a.z,span,(n,u,v)=>{
        const d=hypot(u,v)/span;
        if(d<1)mask[n*4+2]=min(255,mask[n*4+2]+Math.round(255*(1-d)*(1-.4*d)));
      });
    }
  }
  return {mask,axes,w,h};
}

// Coarse and fine tiers read the same survey.
((r)=>{
  const {PI,hypot,sin,cos,max,min,abs,sqrt}=Math;
  const tau=PI*2;
  const sat=x=>max(0,min(1,x));
  const fade=(a,b,v)=>{const t=sat((v-a)/(b-a));return t*t*(3-2*t);};
  let ground,library,catalogue;
  async function readGround(T,detail){
    const tier=detail==="full"?"Full":"Light",key="PlorantGround"+tier;
    if(!globalThis[key]){
      const src="./coast/assets/plorant/ground-"+tier.toLowerCase()+".js?v=31a";
      try{await CoastPlatform.browser.assets.script(src,{keep:true});}
      catch(cause){throw new Error("博洛伦地砖资源未就绪",{cause});}
    }
    const loader=new T.TextureLoader(),maps={};
    await Promise.all(Object.entries(globalThis[key]).map(async([name,bytes])=>{
      const tex=await loader.loadAsync("data:image/webp;base64,"+bytes);
      tex.colorSpace=T.SRGBColorSpace;
      if(name==="flag"||name==="fan")tex.wrapS=tex.wrapT=T.RepeatWrapping;
      else if(name!=="court"&&name!=="altar")tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping;
      tex.anisotropy=detail==="full"?4:2;
      maps[name]=tex;
    }));
    return maps;
  }
  r.prepare=async function(T,detail){
    [ground,library,catalogue]=await Promise.all([readGround(T,detail),r.readScans("city",detail),r.readScans("actors",detail)]);
    r.templates=catalogue;
    r.crystalLight=detail!=="full";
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

  function lightingPlan(T,full){
    const {mask,axes,w,h}=makePlorantPaving(r,full?4:3);
    const plan=new T.DataTexture(mask,w,h,T.RGBAFormat);
    plan.magFilter=plan.minFilter=T.LinearFilter;
    const runs=new T.DataTexture(axes,256,2,T.RGBAFormat,T.FloatType);
    plan.needsUpdate=runs.needsUpdate=true;
    return {plan:{value:plan},pl_runs:{value:runs}};
  }
  function terrain(T,parent,full,clock){
    const mat=new T.MeshStandardMaterial({roughness:.92});
    const data={uTime:clock,...lightingPlan(T,full)};
    for(const [name,texture] of Object.entries(ground))data["pl_"+name]={value:texture};
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,data);
      s.vertexShader="attribute vec3 area;varying vec3 vArea;varying vec2 vMetre;\n"+s.vertexShader.replace(
        "#include <begin_vertex>","#include <begin_vertex>\nvMetre=position.xz;vArea=area;");
      s.fragmentShader=`
        uniform sampler2D pl_alley, pl_marble, pl_plaza, pl_cavern, pl_court, pl_altar, pl_flag, pl_fan, plan;
        uniform highp sampler2D pl_runs;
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
          vec2 survey=at/vec2(480.,420.)+.5;
          vec4 road=texture2D(plan,survey);
          vec4 key=texelFetch(plan,ivec2(clamp(survey,vec2(.0001),vec2(.9999))*vec2(textureSize(plan,0))),0);
          vec4 lane=texelFetch(pl_runs,ivec2(int(key.r*255.+.5),0),0);
          vec4 house=texelFetch(pl_runs,ivec2(int(key.a*255.+.5),1),0);
          float len=max(.01,length(lane.zw));
          vec2 dir=lane.zw/len,dis=at-lane.xy;
          vec2 walk=vec2(dot(dis,vec2(dir.y,-dir.x)),dot(dis,dir));
          float dist=key.r>0.?length(dis-dir*clamp(walk.y,0.,len)):10.;
          float size=max(.01,length(house.zw));
          vec2 front=house.zw/size,offset=at-house.xy;
          vec2 sill=vec2(dot(offset,vec2(front.y,-front.x)),dot(offset,front));
          float skirt=length(max(abs(sill)-size*vec2(1.,.72),0.));
          sill.y-=size*.72;
          float high=vArea.x,deep=vArea.y,market=vArea.z;
          // A gentle warp in the beds, broader staining than a single tile,
          // and a quieter patch along the centre where the stones are worn.
          vec2 bend=sin(at.yx*vec2(.82,.54)+at*vec2(.27,-.37));
          vec2 laid=at+.051*bend;
          float stain=texture2D(pl_flag,laid*.0421).g;
          float dust=clamp((stain-.11)*4.,0.,1.);
          vec2 rock=mat2(.912,.409,-.409,.912)*laid;
          vec3 slabs=texture2D(pl_flag,rock*.227).rgb;
          vec3 stone=texture2D(pl_fan,(walk+.025*bend)*.203).rgb;
          float width=3.64+.14*bend.x+.2*(dust-.5);
          float curb=dist-width;
          float course=smoothstep(.05,.86,road.g);
          float edge=1.-smoothstep(-.18,.28,curb);
          float polish=1.-smoothstep(.3,3.45,dist+.38*bend.y);
          vec3 setts=stone*vec3(.81,.76,1.);
          setts*=mix(.88,1.05,polish);
          vec3 flag=slabs*vec3(.91,.78,1.08);
          vec3 pave=mix(flag*(.83+.22*edge),setts,course*edge);
          // Individual header stones turn with the verge. A few sunken
          // rows still show through the silver-grey repairs.
          vec3 verge=texture2D(pl_alley,vec2(walk.y,abs(walk.x))*.16).rgb;
          float row=1.-smoothstep(.085,.26,abs(curb+.025));
          vec3 repair=verge*vec3(1.27,1.17,1.08);
          pave=mix(pave,repair,course*row*.91);
          float seam=1.-smoothstep(.018,.07,abs(abs(curb+.025)-.185));
          pave*=1.-course*seam*.25;
          vec3 ivory=texture2D(pl_marble,laid*.118).rgb;
          vec3 gold=texture2D(pl_plaza,laid*.105).rgb;
          vec3 basalt=texture2D(pl_cavern,at*.121).rgb;
          vec3 ground=mix(pave,gold*vec3(1.,.91,.81),market);
          ground=mix(ground,ivory,high);
          ground=mix(ground,basalt*vec3(1.31,1.68,2.),deep);
          float laneMask=1.-smoothstep(.2,2.,curb);
          ground*=.77+.23*laneMask;
          ground=mix(ground,pave*vec3(1.11,1.42,1.71),deep*laneMask*.21);
          // Each threshold has its own orientation, squared corners at the
          // sill and a splayed edge where the small masonry joins the street.
          float porch=max(abs(sill.x)-min(2.36,size*.55)-sill.y*.055,abs(sill.y-1.)-1.1);
          float doorstep=(key.a>0.?1.:0.)*(1.-smoothstep(-.03,.15,porch));
          vec3 stepStone=texture2D(pl_alley,(sill+vec2(1.12,.06))*.118).rgb;
          ground=mix(ground,stepStone*mix(vec3(1.21,1.08,1.04),vec3(1.58,1.45,1.15),high),doorstep*.87);
          float ao=key.a>0.?1.-smoothstep(-.02,.94,skirt):0.;
          ground*=1.-.38*ao;
          ground*=mix(vec3(.87,.87,.96),vec3(1.1,1.05,1.01),dust);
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


  function masonry(T,parent,full,clock,sight){
    const surfaces=new Map(),accents=[];
    const tints=["#ffffff","#ddb4ff","#afffeb","#ffbb9b"];
    for(const a of r.lots){
      if(!surfaces.has(a.kind))surfaces.set(a.kind,[]);
      surfaces.get(a.kind).push(a);
      if(a.kind==="lamp"||a.kind==="lantern"||a.kind==="pillar"||a.kind==="spire"||a.kind==="cluster"&&a.variant&&!a.roofTrim){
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
      sight?.prepare(material);
      material.customProgramCacheKey=()=>kind;
      material.onBeforeCompile=shader=>{
        shader.uniforms.uTime=clock;
        // Keep paving and low rails solid. The Y axis stores the height of
        // each scan in this batch, including its in-game scale.
        sight?.shade(shader,{target:true,skip:"if(instanceMatrix[1].y<=1.65)coastEye.z=1.;"});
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
      if(typeof GrandeMinerals!=="undefined"&&(kind==="cluster"||kind==="pillar")){
        GrandeMinerals.inlay(T,material,!full,"max(violet,aqua)","plorant-"+kind);
      }
      const solid=new T.InstancedMesh(template.geometry,material,rows.length);
      solid.name="博洛伦 · "+kind;
      solid.frustumCulled=false;solid.castShadow=solid.receiveShadow=true;
      solid.instanceMatrix.setUsage(T.DynamicDrawUsage);
      parent.add(solid);
      const pale=["stall","counter"].includes(kind);
      for(const a of rows){
        const i=a.variant||0;
        a.tint=new T.Color(pale?[0xffffff,0x89c5ef,0xfcdf88,0xfca7bb][i]:tints[i]);
        if(kind==="pillar"&&i===1)a.tint.set("#e0a6ff");
        a.c=cos(a.yaw);a.s=sin(a.yaw);
      }
      table.push({solid,rows});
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
    function sweep({p,t,atlas,camera,inView,homes}){
      const x=p.x-r.x,z=p.z-r.z,y=r.height(x,z);
      planes.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      const A=camera.position.x-p.x,B=camera.position.z-p.z,d=max(.001,hypot(A,B));
      const vx=A/d,vz=B/d,pitch=(camera.position.y-y)/d;
      for(const {solid,rows} of table){
        solid.count=0;
        for(const a of rows){
          if(homes?.covers(a))continue;
          if(!inView(a.x+r.x,a.z+r.z)){
            const high=a.y+a.h-y;
            if(atlas||high<14||!inView(a.x+r.x-high*vx/pitch,a.z+r.z-high*vz/pitch))continue;
          }
          const base=a.y+(a.motion||0)*sin(.91*t+.045*a.x);
          if(visible(a,base,atlas))position(a,solid,base);
        }
        solid.visible=solid.count>0;
        if(solid.visible){
          solid.instanceMatrix.needsUpdate=true;
          solid.instanceColor.needsUpdate=true;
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

  r.mount=function({T,scene,sun,hemi,detail,renderer,sight}){
    const full=detail==="full",clock={value:0},parent=new T.Group();
    parent.name="紫雾魔晶之都 · 博洛伦";
    parent.position.set(r.x,0,r.z);scene.add(parent);
    terrain(T,parent,full,clock);
    const {sweep,accents}=masonry(T,parent,full,clock,sight);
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
      wards.visible=!atlas&&!s.dwelling?.inside;
      // A high gallery shares its XZ with the mist below. Keep the field
      // mechanics intact, but put the horizon behind the other two wings.
      const elevated=!atlas&&s.reach?.plot?.campus?fade(-32.6,0,s.reach.level):0;
      const law=r.fieldLaw(p,s),low=r.depth(x,z)*(1-elevated),
        high=law==="surge"||law==="clear"?1:max(elevated,r.terrace(x,z)),market=fade(68,22,hypot(x,z+8));
      const distance=camera.position.distanceTo(focus);
      fog.color.copy(mist).lerp(fair,market*.78).lerp(sky,high).lerp(night,low);
      fog.near=max(0,distance-11+high*18+market*3+elevated*64);
      fog.far=distance+43+high*76+market*12+elevated*84;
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
