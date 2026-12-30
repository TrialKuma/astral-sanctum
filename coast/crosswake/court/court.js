"use strict";

// South-facing tide station. All marks are in world metres. The inside of
// the brass threshold is exactly the walkable radius of the rehearsal.
window.CrosswakeCourt=(()=>{
  const here=new URL(".",document.currentScript.src);
  const level=-.91, radius=8.5, edge=9.14, immersion=.36;
  const berth=[9.62,-6.35,-.972];
  const reefs=[
    [-11.9,-5.66,.82,.78,.2],[-10.82,-7.98,.50,.56,1.06],
    [12.57,4.23,.65,.56,.26],[10.71,5.15,.37,.36,-.62],
    [-4.88,12.83,.55,.34,-.98],[4.43,-14.52,.91,.71,-1.3]
  ];
  const packets=new Map();
  function script(path){
    if(packets.has(path))return packets.get(path);
    const promise=new Promise((resolve,reject)=>{
      const s=document.createElement("script");
      s.src=new URL(path,here).href;
      s.onload=()=>{s.remove();resolve(s)};
      s.onerror=()=>{s.remove();packets.delete(path);reject(Error("海岸资源无法载入 "+path))};
      document.head.append(s);
    });
    packets.set(path,promise);
    return promise;
  }

  async function paints(T){
    const loader=new T.TextureLoader();
    // On file:// Chromium disallows uploading a loose neighbouring PNG to
    // WebGL. Use the same script packet the spell renderer already owns.
    if(here.protocol==="file:"&&typeof ElementFields==="undefined")await script("../../vfx/fields.js");
    const fields=typeof ElementFields==="undefined"?new URL("../../vfx/flow.png",here).href:ElementFields.flow;
    const atlas=window.MeridianPackets??={};
    const [flow,dial,veins]=await Promise.all([
      loader.loadAsync(fields),
      (async()=>{
        if(!atlas.court)await script("../../assets/reaches/court.js");
        return loader.loadAsync("data:image/webp;base64,"+atlas.court);
      })(),
      script("../../assets/reaches/mineral.js").then(s=>loader.loadAsync("data:image/webp;base64,"+s.mineral))
    ]);
    flow.wrapS=flow.wrapT=T.RepeatWrapping;
    flow.colorSpace=T.NoColorSpace;
    veins.wrapS=veins.wrapT=T.RepeatWrapping;
    veins.colorSpace=T.NoColorSpace;
    dial.colorSpace=T.SRGBColorSpace;
    dial.anisotropy=4;
    return {flow,dial,veins};
  }

  function stone(T,{flow,dial,veins}){
    const m=new T.MeshStandardMaterial({roughness:.84,metalness:.035});
    m.name="潮汐演武场 · 分水盘";
    m.customProgramCacheKey=()=>"crosswake-stone-1";
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{cwFlow:{value:flow},cwDial:{value:dial},cwVeins:{value:veins}});
      s.vertexShader="varying vec2 cwPoint;\n"+s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\ncwPoint=position.xz;");
      s.fragmentShader=`
        varying vec2 cwPoint;
        uniform sampler2D cwFlow, cwDial, cwVeins;
        float cutLine(float d,float thickness,float aa){
          return (1.-smoothstep(thickness-aa,thickness+aa,abs(d)))*min(1.,1.85*thickness/aa);
        }
        float slateRand(vec2 cell){
          vec3 p=fract(vec3(cell.xyx)*vec3(.1031,.1030,.0973));
          p+=dot(p,p.yzx+33.33);
          return fract((p.x+p.y)*p.z);
        }
      `+s.fragmentShader.replace("#include <color_fragment>",`
        vec2 p=cwPoint;
        float r=length(p),a=atan(p.y,p.x),aa=max(.001,.57*fwidth(r));
        vec4 cloud=texture2D(cwFlow,p*.064);
        vec4 vein=texture2D(cwFlow,p*.29+.081*cloud.rg);
        vec4 grit=texture2D(cwFlow,p*1.68);
        // Broken radial joints, with staggered courses around the dial.
        float band=r<3.94?0.:(r<5.29?1.:(r<6.52?2.:(r<7.69?3.:4.)));
        float count=12.+4.*band;
        float az=a*.15915494309*count+fract(band*.417);
        float across=abs(fract(az+.5)-.5)*r*6.2831853/count;
        float along=min(min(abs(r-2.42),abs(r-3.94)),min(abs(r-5.29),min(abs(r-6.52),abs(r-7.69))));
        float sand=(grit.b-.47)*.021+(vein.b-.53)*.014;
        float joint=min(along,across)+sand;
        float block=slateRand(vec2(mod(floor(az),count),band));
        float shadow=cutLine(joint,.012,aa);
        float lip=cutLine(joint-.031,.009,aa);
        // Keep each block's grain independent without losing mips across joints.
        vec2 grain=p*.139;
        vec3 mineral=textureGrad(cwVeins,grain+vec2(.64,.91)*block,dFdx(grain),dFdy(grain)).rgb;
        float wash=.55+.22*cloud.a+.10*(vein.r-.5)+.15*(grit.g-.5)+.76*mineral.r;
        float flash=.49*cloud.g+.31*vein.b+.20*grit.r;
        vec3 slate=mix(vec3(.026,.071,.093),vec3(.127,.186,.17),smoothstep(.18,.98,flash));
        slate*=wash*(.86+.24*block)*(1.-shadow*.53+lip*.27);
        slate+=vec3(.021,.032,.033)*smoothstep(.58,.78,mineral.r);
        float compass=1.-smoothstep(2.225-aa,2.225+aa,r);
        float stars=1.-smoothstep(2.42-aa,2.42+aa,r);
        vec3 mapInk=texture2D(cwDial,.5+vec2(.5,-.5)*p/2.26).rgb;
        float etching=smoothstep(.29,.76,mapInk.r-mapInk.b)*(1.-smoothstep(.43,.8,mapInk.g));
        vec3 dialStone=vec3(.037,.062,.066)+mapInk*vec3(.12,.16,.19);
        dialStone+=vec3(.018,.072,.078)*smoothstep(.011,.27,mapInk.g-mapInk.r);
        vec3 field=mix(slate,mix(vec3(.029,.056,.059),dialStone,compass)*wash,stars);

        // Radial rhumb lines become a hairline engraving, never a second reticle.
        float ray=abs(sin(a*4.))*r*.25;
        float rule=cutLine(ray,.009,aa)*smoothstep(2.36,2.6,r)*(1.-smoothstep(7.60,7.69,r));
        float frame=smoothstep(7.68,7.70,r)-smoothstep(8.47,8.51,r);
        field=mix(field,vec3(.018,.058,.067)*wash,frame*.88);
        float tick=abs(fract(a*25.46479+.5)-.5)*.0392699*r;
        float large=abs(fract(a*6.366198+.5)-.5)*.1570796*r;
        float marks=cutLine(tick,.012,aa)*smoothstep(8.13,8.17,r)*(1.-smoothstep(8.29,8.32,r));
        marks+=cutLine(large,.019,aa)*smoothstep(7.92,7.95,r)*(1.-smoothstep(8.29,8.32,r));
        float c=abs(fract(a*1.2732395+.5)-.5)*.78539816*r;
        float diamond=abs(r-8.06)+.78*c;
        float points=cutLine(diamond-.265,.023,aa)+.83*(1.-smoothstep(.125-aa,.125+aa,diamond));
        float rim=cutLine(r-7.71,.022,aa)+cutLine(r-7.81,.009,aa)
          +cutLine(r-8.345,.013,aa)+cutLine(r-${radius.toFixed(2)},.035,aa)
          +cutLine(r-9.02,.019,aa);
        float brass=clamp(.88*compass*etching+.18*rule+points+rim+.47*marks
          +.66*cutLine(r-2.25,.025,aa)+.45*cutLine(r-2.37,.013,aa),0.,1.);
        float patina=.48*vein.a+.33*cloud.r+.19*grit.r;
        vec3 metal=mix(vec3(.16,.083,.025),vec3(.72,.47,.15),smoothstep(.26,.91,patina));
        field=mix(field,metal*wash,brass);
        field*=1.-.17*smoothstep(5.8,9.01,r)-.17*smoothstep(8.72,9.15,r);
        field*=mix(vec3(1.),vec3(.69,1.08,1.15),.75*smoothstep(4.,9.15,r));
        diffuseColor.rgb*=field;
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.41,brass);
      `).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        vec2 n=(vec2(vein.g,vein.r)-.5)*.083+(grit.bg-.5)*.058;
        n+=vec2(dFdx(mineral.r),dFdy(mineral.r))*.58;
        normal=normalize(normal+vec3(n,0.));
      `);
    };
    return m;
  }

  function base(T,world,textures,time){
    const apron=new T.Mesh(new T.CircleGeometry(edge,192).rotateX(-Math.PI/2),stone(T,textures));
    apron.receiveShadow=true;world.add(apron);
    // The lip and tidal courses are turned as one continuous profile. Each
    // hard bevel has its own two vertices so the flats catch the key light.
    const brass=0xb48946,cap=0x687a77,recess=0x193639,wall=0x42605d,polish=0xe2b965;
    const profile=[[9.37,-1.4],[9.37,-.71,0x2d4f50],[9.25,-.63,cap],[9.21,-.63,brass],
      [9.21,-.55,wall],[9.09,-.55,recess],[9.09,-.43,recess],[9.18,-.4,cap],
      [9.18,-.32,brass],[9.1,-.30,polish],[9.1,-.22,wall],[9.23,-.17,recess],
      [9.23,-.105,wall],[9.24,-.094,brass],[9.24,-.058,brass],[edge,0,cap]];
    const positions=[],colors=[],index=[],steps=192,tint=new T.Color();
    for(let i=1;i<profile.length;i++){
      const [r,y,color]=profile[i],[pr,py]=profile[i-1],offset=positions.length/3;
      tint.set(color);
      for(let j=0;j<=steps;j++){
        const angle=j/steps*Math.PI*2,s=Math.sin(angle),c=Math.cos(angle);
        positions.push(pr*s,py,pr*c,r*s,y,r*c);
        const gain=1+.056*Math.sin(3*angle)-.038*Math.cos(11*angle);
        for(let k=0;k<2;k++)colors.push(tint.r*gain,tint.g*gain,tint.b*gain);
        if(j){const v=offset+j*2;index.push(v-2,v,v-1,v-1,v,v+1);}
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(positions,3));
    g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    g.setIndex(index);g.computeVertexNormals();
    const rim=new T.MeshStandardMaterial({vertexColors:true,roughness:.65});
    rim.customProgramCacheKey=()=>"crosswake-plinth";
    rim.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{cwWave:{value:textures.flow},cwVeins:{value:textures.veins},cwTime:time});
      s.vertexShader="varying vec3 cwRim;\n"+s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\ncwRim=position;");
      s.fragmentShader=`
        varying vec3 cwRim;
        uniform sampler2D cwWave, cwVeins;
        uniform float cwTime;
      `+s.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        float bearing=atan(cwRim.z,cwRim.x)*.15915494309;
        vec2 uv=vec2(bearing*10.,cwRim.y*.37);
        vec4 tide=texture2D(cwWave,uv+vec2(.009,-.039)*cwTime);
        float stain=texture2D(cwVeins,uv).r;
        float joint=abs(fract(bearing*32.+.5)-.5);
        float split=(1.-smoothstep(.003,.015,joint))*smoothstep(.20,.24,-cwRim.y);
        float heel=smoothstep(.36,.89,-cwRim.y);
        diffuseColor.rgb*=.51+.91*stain+.14*tide.a-.32*split;
        diffuseColor.rgb+=vec3(.002,.072,.092)*heel*smoothstep(.05,.85,tide.g);
      `);
    };
    const plinth=new T.Mesh(g,rim);
    plinth.receiveShadow=true;world.add(plinth);
  }

  function water(T,world,flow,time){
    const surface=new T.MeshBasicMaterial();
    surface.name="格朗德 · 回湾";
    surface.customProgramCacheKey=()=>"crosswake-foam-1";
    surface.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{cwWave:{value:flow},cwTime:time,
        cwHull:{value:new T.Vector4(berth[0],berth[1],Math.cos(berth[2]),-Math.sin(berth[2]))},
        cwReefs:{value:reefs.map(([x,z,k])=>new T.Vector3(x,z,k*2.13))}});
      s.vertexShader="varying vec2 cwWater;\n"+s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\ncwWater=position.xz;");
      s.fragmentShader=`
        varying vec2 cwWater;
        uniform sampler2D cwWave;
        uniform float cwTime;
        uniform vec4 cwHull;
        uniform vec3 cwReefs[${reefs.length}];
      `+s.fragmentShader.replace("#include <color_fragment>",`
        vec2 p=cwWater;
        float t=cwTime;
        vec2 uv=p*.052;
        vec4 shelf=texture2D(cwWave,uv*.61+vec2(.1,.45));
        vec4 a=texture2D(cwWave,uv*vec2(1.3,3.9)+t*vec2(.012,-.026));
        vec4 b=texture2D(cwWave,uv*vec2(2.4,7.1)+.21*a.rg+t*vec2(.019,.024));
        vec4 spray=texture2D(cwWave,p*vec2(.39,1.05)+.096*b.rb+t*vec2(-.032,.068));
        float edge=length(p)-9.37;
        vec2 delta=p-cwHull.xy;
        vec2 boat=vec2(dot(delta,cwHull.zw),dot(delta,vec2(-cwHull.w,cwHull.z)));
        float keel=length(boat*vec2(.242,1.))-.645;
        float dist=edge;
        for(int i=0;i<${reefs.length};i++){
          dist=min(dist,length(p-cwReefs[i].xy)-cwReefs[i].z);
        }
        float shallows=1.-smoothstep(.02,3.7,dist+.62*shelf.a);
        float wash=.34*a.g+.24*shelf.r+.22*b.g+.20*spray.r;
        float ink=smoothstep(.33,.89,wash);
        vec3 blue=mix(vec3(.005,.036,.075),vec3(.008,.141,.185),ink);
        vec3 green=mix(vec3(.008,.115,.151),vec3(.065,.332,.32),ink);
        vec3 sea=mix(blue,green,.71*shallows+.24*shelf.a);
        sea*=1.-.52*(1.-smoothstep(-.2,.62,dist));
        sea*=1.-.82*(1.-smoothstep(-.26,.64,keel));
        float swell=dist-.08-.28*sin(1.14*t+4.9*a.r)-.32*(b.g-.5)-.32*spray.a;
        float top=1.-smoothstep(.025,.164,abs(swell));
        float spume=1.-smoothstep(.00,.042,abs(1.09-b.r-spray.b));
        float fringe=(1.-smoothstep(.075,.95,abs(swell)))*spume;
        float lather=(1.-smoothstep(.03,.68,abs(dist+.48*(a.b-.53))))*smoothstep(.31,.86,spray.a*.51+b.g*.49);
        float bow=1.-smoothstep(.012,.08,abs(keel+.048*sin(t*1.8)+.12*(spray.a-.5)));
        float caustic=1.-smoothstep(.007,.079,abs(a.r+b.b-1.13));
        float arc=sin(11.3*p.y+5.7*a.r+3.67*b.g+1.97*t);
        float shine=smoothstep(.74,.96,spray.r*.54+b.g*.46)*smoothstep(.84,1.,arc);
        float behind=smoothstep(.59,.89,b.b*.62+spray.g*.38);
        float sun=smoothstep(.43,.96,a.g)*(.37+.92*smoothstep(.24,.87,shelf.r));
        sea+=vec3(.61,.91,.88)*(.095*top+.16*fringe+.28*lather+.125*bow+.029*caustic*behind+.043*behind);
        sea+=vec3(.87,.91,.81)*.41*sun*shine;
        diffuseColor.rgb=sea;
      `);
    };
    const waves=new T.Mesh(new T.PlaneGeometry(128,128).rotateX(-Math.PI/2),surface);
    waves.position.y=level;waves.renderOrder=1;world.add(waves);
  }

  async function moorings(T,world,time){
    const data=await script("mooring.glb.js");
    const b=typeof Uint8Array.fromBase64==="function"?Uint8Array.fromBase64(data.mooring):
      Uint8Array.from(atob(data.mooring),c=>c.charCodeAt(0));
    const glb=await new CoastGLTFLoader().parseAsync(b.buffer,"");
    const add=(name,x,y,z,size,yaw)=>{
      const obj=glb.scene.getObjectByName(name).clone();
      obj.position.set(x,y,z);obj.rotation.y=yaw;obj.scale.multiplyScalar(size);
      obj.material.map.anisotropy=3;obj.castShadow=name==="beacon";obj.receiveShadow=true;
      world.add(obj);return obj;
    };
    for(const [x,z,k,sink,angle] of reefs)add("rock",x,level-sink-1.16*k,z,k,angle);
    add("pillar",-12.15,level-1.52,-5.53,.92,.47);
    const crystal=glb.scene.getObjectByName("beacon").material;
    crystal.customProgramCacheKey=()=>"crosswake-crystal";
    crystal.onBeforeCompile=s=>{
      s.uniforms.cwTime=time;
      s.fragmentShader="uniform float cwTime;\n"+s.fragmentShader.replace("#include <emissivemap_fragment>",`
        #include <emissivemap_fragment>
        float aqua=smoothstep(.024,.13,diffuseColor.g-diffuseColor.r);
        float pulse=.85+.12*sin(1.24*cwTime);
        totalEmissiveRadiance+=pulse*vec3(.031,.31,.30)*aqua;
      `);
    };
    // The complete feet fit on the 64 cm lip outside the brass boundary.
    for(const x of [-4.70,4.70])add("beacon",x,0,-7.47,.36,-.14);
    // The lowest point of the scaled deck sits 0.53 m above the keel.
    // Reserve vertical clearance for the combined heave, roll and pitch.
    const boat=add("sloop",berth[0],level-immersion,berth[1],.706,berth[2]);
    boat.rotation.order="YXZ";
    return boat;
  }

  async function create(T,scene){
    const world=new T.Group(),time={value:0};
    world.name="潮汐演武场";
    world.scale.setScalar((window.Crosswake?.radius||radius)/radius);
    const [textures,boat]=await Promise.all([paints(T),moorings(T,world,time)]);
    base(T,world,textures,time);
    water(T,world,textures.flow,time);
    scene.add(world);
    return {
      update(t){
        time.value=t;
        boat.position.y=level-immersion+.048*Math.sin(1.61*t);
        boat.rotation.x=.029*Math.sin(1.21*t);
        boat.rotation.z=.015*Math.sin(1.54*t+.68);
      },
      dispose(){
        world.removeFromParent();
        const assets=new Set(Object.values(textures));
        world.traverse(obj=>{
          if(!obj.isMesh)return;
          assets.add(obj.geometry);assets.add(obj.material);
          if(obj.material.map)assets.add(obj.material.map);
        });
        for(const asset of assets)asset.dispose();
      }
    };
  }
  return {create};
})();
