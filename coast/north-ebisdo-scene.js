"use strict";

// All geography is local to the survey. Only render camera and focus positions
// cross the world-space boundary. Meshes and albedos come from the GLB archive.
((r)=>{
  const {sin,cos,PI,max,min,abs,hypot,floor}=Math;
  const {coast,roadDistance,tideLevel,decor,decks}=r.landscape;
  const poolY=1.732;
  function smooth(a,b,x){
    const u=max(0,min(1,(x-a)/(b-a)));
    return u*u*(3-2*u);
  }
  function dice(n){const x=sin(n*658.976+894.334)*35641.851;return x-floor(x);}
  const noise=`
    float shuffle(vec2 q){
      vec3 a=fract(vec3(q.xyx)*vec3(.1231,.1089,.1123));
      a+=dot(a,a.zxy+17.73);
      return fract((a.x+a.y)*a.z);
    }
    float waveNoise(vec2 p){
      vec2 c=floor(p),u=fract(p);
      u=u*u*(3.-2.*u);
      return mix(mix(shuffle(c),shuffle(c+vec2(1,0)),u.x),
        mix(shuffle(c+vec2(0,1)),shuffle(c+1.),u.x),u.y);
    }
    float tide(vec2 p){
      mat2 m=mat2(1.69,1.19,-1.19,1.69);
      return .57*waveNoise(p)+.28*waveNoise(m*p)+.15*waveNoise(m*m*p);
    }
    float ripple(vec2 q,float t){
      vec2 cell=floor(q);
      float n=shuffle(cell);
      float w=fract(1.26*t+n*6.81);
      float dist=length(fract(q)-.5-(vec2(n,shuffle(-cell))-.5)*.28);
      return (1.-w)*smoothstep(.11,.31,w)*(1.-smoothstep(.011,.047,abs(dist-.41*w)));
    }
  `;
  const output=`
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  `;
  // The three custom water surfaces do not use Three's built-in fog.
  // Only blend them at the gallery's horizon, before the far plane.
  const waterMist=`
    uniform vec4 horizon;
    vec3 misted(vec3 water){
      if(horizon.w<=0.)return water;
      return mix(water,horizon.rgb,smoothstep(horizon.w*.15,horizon.w,1./gl_FragCoord.w));
    }
  `;

  // Each 32 m patch uses shared integer vertices at the border. Central
  // differences sample both sides of each seam so lighting remains continuous.
  function grid(T,w,d,n,m,point){
    const g=new T.BufferGeometry(),vertices=[],data=[],indices=[];
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const x=i/n*w,z=j/m*d;
      const [y,a=0,b=0]=point(x,z);
      vertices.push(x,y,z);data.push(a,b);
      if(i<n&&j<m){
        const k=j*(n+1)+i;
        indices.push(k,k+n+1,k+1,k+1,k+n+1,k+n+2);
      }
    }
    g.setIndex(indices);
    g.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    g.setAttribute("survey",new T.Float32BufferAttribute(data,2));
    return g;
  }
  function relief(x,z,h=coast(x,z)){
    const land=-3.1+(3.1+r.height(x,z))*smooth(-2.75,1.05,h);
    return r.berth?r.berth(x,z,land):land;
  }
  function land({T,world,full,clock,atlas}){
    const material=new T.MeshStandardMaterial({color:"#eefbff",roughness:.74,metalness:.13});
    const {slate,basalt,mosaic}=r.tileTextures;
    material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{neSlate:{value:slate},neBasalt:{value:basalt},neMosaic:{value:mosaic},
        neTime:clock,neMap:atlas});
      shader.vertexShader=`attribute vec2 survey;
        varying vec3 neGround;
        varying vec4 neSurvey;
      `+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        neGround=(modelMatrix*vec4(position,1.)).xyz-vec3(${r.x}.,0.,${r.z}.);
        neSurvey=vec4(survey,abs(normal.xz));
      `);
      shader.fragmentShader=`
        uniform sampler2D neSlate,neBasalt,neMosaic;
        uniform float neTime,neMap;
        varying vec3 neGround;
        varying vec4 neSurvey;
        ${noise}
      `+shader.fragmentShader.replace("#include <color_fragment>",`
        #include <color_fragment>
        vec2 tile=neGround.xz;
        float drip=waveNoise(tile*.32);
        float grout=tide(tile*.75+17.1);
        float ledge=smoothstep(.6,2.6,neSurvey.y);
        float road=1.-smoothstep(2.84,4.49,neSurvey.x+grout*1.32);
        float court=1.-smoothstep(28.,42.,distance(tile,vec2(19.,6.))+grout*4.);
        float arena=1.-smoothstep(14.,22.,distance(tile,vec2(181.,-141.))+grout*4.);
        vec3 stone=texture2D(neSlate,tile/8.74).rgb;
        vec3 cliffUV=neGround/7.42;
        vec3 reef=texture2D(neBasalt,cliffUV.xz+vec2(-.47,.92)*cliffUV.y).rgb;
        // Near the waterline the oblique UVs can collapse into a line.
        // Use vertical planes on steep faces, preserving the path texture.
        float cliff=max(neSurvey.z,neSurvey.w);
        vec3 dx=dFdx(cliffUV),dy=dFdy(cliffUV);
        if(cliff>.19){
          vec3 south=textureGrad(neBasalt,cliffUV.xy,dx.xy,dy.xy).rgb;
          vec3 east=textureGrad(neBasalt,cliffUV.zy,dx.zy,dy.zy).rgb;
          vec3 face=mix(south,east,smoothstep(-.32,.32,neSurvey.z-neSurvey.w));
          reef=mix(reef,face,smoothstep(.19,.51,cliff));
        }
        vec2 stoneUV=tile*.068;
        stoneUV+=.009*vec2(waveNoise( tile*.81),waveNoise(-tile*.74));
        vec3 pavers=texture2D(neMosaic,stoneUV).rgb;
        vec3 route=mix(reef*vec3(.74,.93,1.04),stone*vec3(.99,1.11,1.19),road*ledge);
        float worn=smoothstep(.39,.94,drip*.62+grout*.53);
        vec3 ground=mix(route,pavers*vec3(.84,1.06,1.16),max(court,arena)*ledge*(.96-.34*worn));
        float rippleArc=distance(tile,vec2(180.78,-141.34))+.02*grout;
        float rim=1.-smoothstep(.038,.145,abs(rippleArc-7.85));
        rim+=.63*(1.-smoothstep(.03,.083,abs(rippleArc-8.23)));
        float engraving=smoothstep(.37,.71,grout*.5+drip*.7);
        ground+=rim*vec3(.018,.166,.21)*(.41+engraving*.59);
        float pool=smoothstep(.54,.69,drip+.24*(grout-.5))*ledge;
        float drops=(1.-neMap)*ripple(tile*1.76,neTime);
        ground*=.79+.41*waveNoise(tile*.113);
        ground=mix(ground,ground*vec3(.63,.78,.86)+vec3(.013,.04,.064),pool*.65);
        float shine=pow(.5+.5*sin(grout*8.+tile.y*2.14+neTime*1.35),12.);
        ground+=vec3(.15,.44,.58)*(pool*shine*.12+drops*(pool*.27+.035));
        ground=mix(ground,ground*vec3(.83,1.11,1.36),arena);
        diffuseColor.rgb*=ground;
      `).replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(.8,.31,pool);
      `).replace("#include <normal_fragment_maps>",`
        #include <normal_fragment_maps>
        // Use the original paving detail for shallow, wet relief. Derivatives
        // keep the effect at a stable physical scale across the zoom range.
        float stoneHeight=dot(ground,vec3(.19,.67,.14));
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        vec3 u=cross(sy,normal),v=cross(normal,sx);
        float area=dot(sx,u);
        vec3 gradient=sign(area)*(dFdx(stoneHeight)*u+dFdy(stoneHeight)*v);
        normal=normalize((abs(area)+.000001)*normal-gradient*.078*(1.-neMap));
      `);
    };
    // The mainland connection is registered after the local terrain grid.
    const landing=r.trails.find(path=>path.length===2&&path[0]===r.camp);
    const n=full?32:22,tiles=[];
    for(let z=-176;z<176;z+=32)for(let x=-224;x<224;x+=32){
      let land=false;
      for(let v=0;v<=32&&!land;v+=4)for(let u=0;u<=32;u+=4)if(coast(x+u,z+v)>-4.8)land=true;
      if(!land)continue;
      const g=grid(T,32,32,n,n,(u,v)=>{
        const i=x+u,j=z+v,h=coast(i,j);
        let road=roadDistance(i,j);
        if(landing&&j>r.camp[1]-5){
          const [[a,b],[u,v]]=landing,dx=u-a,dz=v-b;
          const t=max(0,min(1,((i-a)*dx+(j-b)*dz)/(dx*dx+dz*dz)));
          road=min(road,hypot(i-a-t*dx,j-b-t*dz));
        }
        return [relief(i,j,h),road,h];
      });
      const normals=[],p=new T.Vector3();
      for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
        const u=x+32*i/n,v=z+32*j/n;
        p.set(relief(u-.48,v)-relief(u+.48,v),.96,relief(u,v-.48)-relief(u,v+.48)).normalize();
        normals.push(p.x,p.y,p.z);
      }
      g.setAttribute("normal",new T.Float32BufferAttribute(normals,3));
      const patch=new T.Mesh(g,material);
      patch.name="雨蚀岩床";patch.receiveShadow=true;patch.position.set(x,0,z);
      world.add(patch);tiles.push(patch);
    }
    return ({atlas:map,inView,galleryView})=>{
      if(galleryView)inView=galleryView;
      for(const tile of tiles)tile.visible=map||inView(r.x+tile.position.x+16,r.z+tile.position.z+16);
    };
  }

  function ocean({T,world,full,clock,atlas,horizon}){
    const joined=!!globalThis.GrandeWorld,approach={value:1};
    const material=new T.ShaderMaterial({
      transparent:joined,depthWrite:true,
      uniforms:{time:clock,chart:atlas,approach,horizon},
      vertexShader:`
        attribute vec2 survey;
        varying vec4 inlet;
        uniform float time,chart;
        void main(){
          vec3 p=position;
          vec2 v=(modelMatrix*vec4(p,1.)).xz;
          p.y+=(sin(v.x*.54+v.y*.87+time*1.93)*.105+
            sin(v.y*.39-v.x*.36+time*1.4)*.08)*(1.-chart);
          inlet=vec4(v,survey);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        varying vec4 inlet;
        uniform float time,chart,approach;
        ${waterMist}
        ${noise}
        void main(){
          vec2 q=inlet.xy;
          float k=time*(1.-chart);
          float surface=tide(q*vec2(.23,.49)+vec2(.26,-.19)*k);
          float alpha=approach;
          if(inlet.w>0.){
            // Break up the offshore front without touching inshore waves.
            float drift=waveNoise(q*.071+vec2(.017,-.012)*k);
            float front=inlet.w+14.*(drift-.5)+4.*(surface-.5);
            alpha*=1.-smoothstep(10.,49.,front);
          }
          if(alpha<.001)discard;
          float p=tide(q*vec2(.65,1.3)+vec2(surface*1.2,k*.51));
          float bank=inlet.z;
          float shallow=smoothstep(-19.,0.,bank+surface*2.);
          vec3 water=mix(vec3(.007,.049,.084),vec3(.017,.245,.276),shallow);
          water+=vec3(.046,.166,.27)*smoothstep(.32,.83,surface);
          float foam=1.-smoothstep(.07,.78,abs(bank+1.83+.66*sin(k+bank)+p));
          float undertow=smoothstep(.5,.93,p)*smoothstep(-6.,-.73,bank);
          float glint=pow(p,7.)*1.8;
          water+=vec3(.52,.9,.93)*(.76*foam*surface+.42*undertow+glint+.17*ripple(q*1.66,k));
          gl_FragColor=vec4(misted(water),alpha);
          ${output}
        }`
    });
    const sea=grid(T,600,480,full?300:180,full?240:144,(x,z)=>{
      x-=300;z-=240;
      if(!joined)return [-.13,coast(x,z)];
      // Continue the surveyed shallows past the last valid depth sample.
      // Keep the moving surface clear of the shared shelf at -1.49 m.
      const u=max(1-r.rx,min(r.rx-1,x)),v=max(1-r.rz,min(r.rz-1,z));
      const d=hypot(x-u,z-v);
      return [-.13-1.1*smooth(5,51,d),max(-40,coast(u,v)-d),d];
    });
    const surface=new T.Mesh(sea,material);
    surface.name="栈桥下的深海潮汐";surface.position.set(-300,0,-240);world.add(surface);
    if(!joined)return;
    // Blend over the opaque sea first so submerged props remain occluded.
    surface.renderOrder=-2;
    // The far end of the channel can be on screen as the region streams in.
    return ({p,atlas})=>{
      const dx=max(0,abs(p.x-r.x)-r.rx),dz=max(0,abs(p.z-r.z)-r.rz);
      approach.value=atlas?1:smooth(72,50,hypot(dx,dz));
    };
  }

  // Render the actual pillar meshes through a reflected perspective camera.
  // A small isolated pass avoids recursion, shadow updates and doubled mobs.
  function mirror({T,world,full,clock,renderer}){
    const target=new T.WebGLRenderTarget(full?400:240,full?520:324);
    const echo=new T.Scene(),eye=new T.PerspectiveCamera(),sky=new T.Color("#70b7c8");
    echo.background=sky;
    const light=new T.DirectionalLight("#c4e7fc",2.12);
    light.position.set(-2,4,1);
    echo.add(new T.HemisphereLight("#d4ecff","#589ca9",1.48),light);
    for(const d of decor){
      if(d.kind!=="pillar"||hypot(d.x-19,d.z-6)>45)continue;
      const pillar=r.templates.get("pillar").clone(true);
      pillar.position.set(r.x+d.x,d.y,r.z+d.z);
      pillar.rotation.y=d.yaw;pillar.scale.multiplyScalar(d.scale);
      echo.add(pillar);
    }
    const projection={value:new T.Matrix4()};
    const surface=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{time:clock,reflection:{value:target.texture},refractView:projection},
      vertexShader:`
        uniform mat4 refractView;
        varying vec4 projected;
        varying vec2 tile;
        void main(){
          vec4 location=modelMatrix*vec4(position,1.);
          tile=position.xz;
          projected=refractView*location;
          gl_Position=projectionMatrix*viewMatrix*location;
        }`,
      fragmentShader:`
        varying vec2 tile;
        varying vec4 projected;
        uniform sampler2D reflection;
        uniform float time;
        ${noise}
        void main(){
          vec2 uv=tile-vec2(36.);
          float perimeter=length(uv);
          float blend=1.-smoothstep(27.8,35.,perimeter+waveNoise(tile*.38)*3.);
          if(blend<.01)discard;
          float a=tide(uv*vec2(.66,1.5)+time*.21),b=ripple(uv*1.27,time);
          vec2 lookup=projected.xy/projected.w*.5+.5;
          lookup+=vec2(a-.5,b)*vec2(.033,.021);
          vec3 echo=texture2D(reflection,clamp(lookup,.003,.997)).rgb;
          float sparkle=pow(a,7.)*1.68;
          vec3 color=echo*vec3(.62,.86,.93)+vec3(.009,.078,.093);
          color+=vec3(.55,.96,1.)*(sparkle+.35*b);
          gl_FragColor=vec4(color,(.48+.2*b+.31*max(0.,.51-echo.g))*blend);
          ${output}
        }`
    });
    const pool=new T.Mesh(grid(T,72,72,1,1,()=>[0]),surface);
    pool.name="浸水古庭 · 镜池";pool.renderOrder=1;pool.position.set(-17,poolY,-30);world.add(pool);
    const look=new T.Vector3();
    let last=-1;
    return ({camera,focus,atlas,t})=>{
      pool.visible=!atlas&&abs(focus.x-r.x-19)<78&&abs(focus.z-r.z-6)<83;
      if(!pool.visible||t>=last&&t-last<(full?.067:.1))return;
      last=t;
      eye.position.copy(camera.position);eye.position.y=2*poolY-eye.position.y;
      look.copy(focus);look.y=2*poolY-focus.y;
      eye.up.set(0,-1,0);eye.lookAt(look);eye.updateMatrixWorld();
      eye.projectionMatrix.copy(camera.projectionMatrix);
      projection.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
      const saved=renderer.getRenderTarget(),shadow=renderer.shadowMap.enabled;
      renderer.shadowMap.enabled=false;renderer.setRenderTarget(target);renderer.render(echo,eye);
      renderer.setRenderTarget(saved);renderer.shadowMap.enabled=shadow;
    };
  }


  // A continuous 142 m sheet wraps around the open harbour, curves past the
  // steps and turns along the eastern headland. UV.y is height above the sea.
  function curtain({T,world,full,clock,atlas,storm,horizon}){
    const coastPath=r.landscape.wallPath.slice();
    // Wrap the tidal sheet behind the outlying market. Keep both mouths
    // of the cargo streams and the encounter at the far eastern tear.
    if(r.waterfront)coastPath.splice(4,3,[-164,-119],[-181,-184],[-150,-227],
      [-83,-243],[-32,-218],[-18,-170],[-15,-144]);
    const arc=new T.CatmullRomCurve3(coastPath.map(([x,z])=>new T.Vector3(x,0,z)));
    const distance=arc.getLength(),n=full?346:224,m=full?78:43;
    // Share the rendered spline with the chase camera. Sampling by metre
    // keeps the wave clearance independent of the render quality setting.
    r.landscape.cameraBank=arc.getSpacedPoints(Math.ceil(distance))
      .map(p=>({x:p.x+r.x,z:p.z+r.z,top:142}));
    const g=new T.BufferGeometry(),pos=[],uvs=[],indices=[],facing=[];
    for(let i=0;i<=n;i++){
      const point=arc.getPointAt(i/n),direction=arc.getTangentAt(i/n);
      for(let j=0;j<=m;j++){
        const k=i*(m+1)+j,y=-3+145*(j/m)**1.27;
        pos.push(point.x,y,point.z);uvs.push(distance*i/n,y);
        facing.push(-direction.z,direction.x);
        if(j<m&&i<n)indices.push(k,k+m+1,k+m+2,k,k+m+2,k+1);
      }
    }
    g.setIndex(indices);
    g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    g.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
    g.setAttribute("facing",new T.Float32BufferAttribute(facing,2));
    const surface=new T.ShaderMaterial({
      side:T.DoubleSide,uniforms:{time:clock,chart:atlas,storm,horizon},
      vertexShader:`
        uniform float time,chart;
        varying vec2 sheet,tear;
        attribute vec2 facing;
        void main(){
          vec3 p=position;
          sheet=uv;
          tear=vec2(position.x-174.8,position.y-23.2);
          float wave=.73*sin(uv.x*.31-p.y*.19+time*2.38)+
            .41*cos(uv.x*.83+p.y*.34-time*4.7)+.25*sin(uv.x*1.71-p.y*.75+time*5.34);
          p.xz+=facing*(wave+1.32*sin(uv.x*.117+.056*p.y));
          p.y=mix(p.y,.115*p.y,chart);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        uniform float time,chart,storm;
        varying vec2 sheet,tear;
        ${waterMist}
        ${noise}
        // Move the noise domain downward over the mesh. Every highlighted
        // fibre, eddy and streak consequently travels upward in world space.
        void main(){
          vec2 v=sheet;
          float t=time;
          float depth=tide(vec2(.072*v.x,.05*(v.y-t*5.4)));
          float warp=1.46*sin(v.y*.144-t*1.37+depth*3.8)+
            .68*cos(v.x*.46+v.y*.315-t*2.6);
          float spin=length(tear*vec2(1.,.58));
          float phase=spin*1.87-t*3.28;
          float wake=sin(phase)*exp(-.046*spin);
          float bend=v.x+warp+.68*wake;
          float flow=tide(vec2(bend*.31,(v.y-t*8.32)*.132));
          vec2 current=vec2((bend+.73*flow)*1.35,(v.y-t*12.25)*.182);
          float column=tide(current);
          float filaments=waveNoise(current*vec2(3.1,1.2)+flow*1.8);
          float threads=smoothstep(.51,.81,.52*filaments+.48*column);
          float froth=smoothstep(.57,.89,flow*.32+column*.68);
          float light=smoothstep(.04,.84,.23*depth+.53*flow+.24*column);
          vec3 base=mix(vec3(.011,.084,.179),vec3(.031,.43,.525),light);
          base=mix(base,vec3(.034,.617,.68),smoothstep(.55,.76,depth)*.61);
          vec3 foam=vec3(.48,1.08,1.18)*(threads*.57+froth*.64);
          vec3 water=base+foam;
          float baseSpray=1.-smoothstep(1.,7.,v.y+2.*flow);
          water+=vec3(.36,.71,.81)*baseSpray;
          float pulse=mod(.31*v.x+v.y*.049-t*.67,12.);
          float ring=pow(max(0.,cos(6.3*pulse+flow*4.)),14.)*(1.-smoothstep(0.,1.9,pulse));
          water+=vec3(.08,.27,.56)*ring;
          // The glowing edge follows a narrow jagged aperture. Its black
          // centre reveals stars and several asynchronous concentric wakes.
          if(abs(tear.x)<42.){
            float lens=1.-smoothstep(0.,31.,abs(tear.y));
            float slit=tear.x-1.89*sin(tear.y*.27+t*.36)-1.48*(tide(vec2(tear.y*.44,t*.43))-.5);
            float border=abs(slit)-(2.68+.63*sin(t*1.9)+1.45*flow)*lens;
            float fade=1.-smoothstep(17.,26.,abs(tear.y));
            float rim=exp(-1.31*abs(border))*fade;
            vec3 edge=mix(vec3(.28,.18,.98),vec3(.25,1.18,1.27),.5+.5*sin(tear.y*.71+t));
            float arc=1.-smoothstep(.015,.16,abs(border-.36*sin(tear.y*2.41-t*7.45)-.42*filaments));
            float gap=(1.-smoothstep(-.3,.45,border))*fade;
            float stars=smoothstep(.944,1.,waveNoise(tear*4.+vec2(.03*t,-.32*t)));
            vec3 darkness=mix(vec3(.001,.004,.032),vec3(.089,.026,.249),depth*flow*1.17);
            water=mix(water,darkness+stars,gap);
            float halo=pow(max(0.,wake+.34),4.)*fade;
            water+=edge*(1.19*rim+1.32*arc*fade+.16*halo);
            water+=vec3(.29,.11,.64)*smoothstep(.42,.85,depth)*fade*exp(-abs(border)*.18);
          }
          water*=1.-.17*storm;
          water=mix(water,vec3(.21,.55,.66),.42*smoothstep(48.,142.,sheet.y));
          gl_FragColor=vec4(misted(water),1.);
          ${output}
        }`
    });
    const wall=new T.Mesh(g,surface);wall.name="通天水幕 · 异常交界缺口";world.add(wall);
  }

  // The wave's local +z axis is the simulation normal. Its front, warning
  // chevrons and roll-through damage check all use the very same offset.
  function broadside({T,world,clock}){
    const cast={value:0},charge={value:0};
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{time:clock,launched:cast,charge},
      vertexShader:`
        varying vec2 spot;
        uniform float time,launched,charge;
        void main(){
          spot=position.xz;
          vec3 p=position;
          float wave=sin(p.x*.92+time*8.54)*.21+cos(p.x*2.32-time*5.34)*.115;
          float peak=exp(-pow(abs(spot.y+.06),1.4)*3.14);
          p.z=mix(p.z*4.8,p.z,launched);
          p.y+=launched*(peak*(1.23+wave)+.26*(1.-smoothstep(0.,.2,p.z)));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`
        varying vec2 spot;
        uniform float time,launched,charge;
        ${noise}
        void main(){
          float d=spot.y;
          float crest=exp(-abs(d)*4.);
          float bubbles=tide(spot*vec2(.86,2.75)-vec2(.45,3.2)*time);
          float edge=1.-smoothstep(25.,29.,abs(spot.x));
          float back=smoothstep(-3.6,-.12,d)*(1.-smoothstep(.066,.88,d));
          float ripple=abs(fract(spot.x*.33)-.5);
          float arrows=1.-smoothstep(.09,.17,abs(fract(d*1.82-time*1.84-ripple*.76)-.5));
          float moving=1.-smoothstep(.012,.073,abs(d-sin(time*3.+spot.x*.7)*.033));
          vec3 flow=mix(vec3(.029,.216,.59),vec3(.172,.91,1.28),crest+bubbles*.31);
          flow+=vec3(.73,.88,1.)*smoothstep(.5,.8,bubbles)*back;
          vec3 warn=mix(vec3(.66,.084,.027),vec3(1.19,.53,.16),arrows+moving);
          float tell=.093+.31*arrows+.54*moving;
          gl_FragColor=vec4(mix(warn,flow,launched),edge*mix(tell*back*(.76+.24*charge),
            back*(.42+.27*bubbles+.38*crest),launched));
          ${output}
        }`
    });
    const g=grid(T,58,4.6,86,18,()=>[0]);g.translate(-29,0,-3.6);
    const mesh=new T.Mesh(g,mat);
    mesh.name="沧渊龙鳐 · 潮汐横扫";mesh.renderOrder=3;mesh.visible=false;world.add(mesh);
    const jets=new T.ShaderMaterial({
      uniforms:{time:clock},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        attribute vec4 seed;
        uniform float time;
        varying vec2 dotUv;
        varying float alpha;
        void main(){
          float age=fract(time*(1.87+.92*seed.z)+seed.y);
          float h=1.14+(.77+seed.z)*4.1*age*(1.-age*1.42);
          vec3 local=vec3((seed.x-.5)*56.,h,-(1.3+seed.w*2.46)*age);
          vec4 p=modelViewMatrix*vec4(local,1.);
          dotUv=vec2(position.x,position.y*2.-1.);
          p.xy+=dotUv*vec2(.047,.095)*(.48+seed.w);
          alpha=smoothstep(.0,.13,age)*(1.-smoothstep(.56,.94,age));
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec2 dotUv;
        varying float alpha;
        void main(){
          float edge=1.-smoothstep(.26,1.,length(dotUv));
          gl_FragColor=vec4(.44,.96,1.,edge*alpha);
          ${output}
        }`
    });
    const splash=new T.Mesh(sprayField(T,438,26172),jets);
    splash.renderOrder=4;splash.frustumCulled=false;mesh.add(splash);
    const current=new T.Mesh(mesh.geometry,mat.clone());
    current.material.uniforms.launched.value=1;
    current.material.uniforms.charge.value=1;
    current.rotation.y=Math.PI;
    current.scale.y=.78;
    world.add(current);
    const index=r.sites.findIndex(m=>m.isBoss);
    let chief;
    return ({s,atlas})=>{
      current.visible=!atlas&&!!s.tide;
      if(current.visible){
        current.material.uniforms.time.value=s.time;
        current.position.set(s.tide.x,r.height(s.tide.x,s.tide.z)+.12,s.tide.z);
      }
      chief??=s.mobs[index]?.site.id===r.gate?s.mobs[index]:s.mobs.find(m=>m.site.id===r.gate);
      const launched=chief?.neCast?.crest,wave=launched||chief?.warn?.crest;
      mesh.visible=!atlas&&!!wave&&chief.aggressive&&!chief.broken&&!chief.dead;
      if(!mesh.visible)return;
      splash.visible=!!launched;
      cast.value=launched?1:0;charge.value=launched?1:1-chief.windup/chief.warn.duration;
      const v=launched?wave.offset:1.54;
      const x=wave.x-r.x+v*wave.dx,z=wave.z-r.z+v*wave.dz;
      mesh.position.set(x,r.height(x,z)+.14,z);
      mesh.rotation.y=Math.atan2(wave.dx,wave.dz);
    };
  }


  function sprayField(T,count,seed){
    const g=new T.InstancedBufferGeometry();
    g.setIndex([0,1,2,2,3,0]);
    g.setAttribute("position",new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
    const seeds=[];
    for(let i=0;i<count;i++)for(let k=0;k<4;k++)seeds.push(dice(seed+4*i+k));
    g.setAttribute("seed",new T.InstancedBufferAttribute(new Float32Array(seeds),4));
    g.instanceCount=count;
    return g;
  }
  function rain({T,world,full,clock,storm,origin,updraft,drizzle}){
    // One moving sheet samples the air at the player, never at the camera.
    // xy is distance already travelled, zw is the current velocity in m/s.
    const rainFlow={value:new T.Vector4()},fall={value:0},air={};
    let last;
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,
      uniforms:{fall,storm,origin,rainFlow},
      vertexShader:`
        attribute vec4 seed;
        uniform vec3 origin;
        uniform vec4 rainFlow;
        uniform float fall,storm;
        varying vec2 streak;
        varying float opacity;
        void main(){
          float rate=1.12+.44*seed.x;
          float f=fract(seed.z-fall*rate);
          // Modulo world coordinates keep drops stationary under camera pans.
          vec2 q=vec2(43.,72.);
          vec2 xz=mod(seed.xy*q-origin.xz+rainFlow.xy,q)-q*.5;
          float size=(.42+.49*seed.y)*(1.+.43*storm);
          vec3 p=origin+vec3(xz.x,(f-.24)*23.,xz.y);
          p.y+=position.y*size;
          // The high end of the streak trails the falling drop upwind.
          p.xz-=rainFlow.zw*(position.y*size)/(23.*rate*(.57+.28*storm));
          vec4 view=modelViewMatrix*vec4(p,1.);
          view.x+=position.x*.024;
          streak=position.xy;
          opacity=(.16+.23*seed.w+.11*storm)*smoothstep(.07,.32,f)*(1.-smoothstep(.7,1.,f));
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`
        varying vec2 streak;
        varying float opacity;
        void main(){
          gl_FragColor=vec4(.51,.84,1.,opacity*(1.-abs(streak.x))*(1.-streak.y*.85));
          ${output}
        }`
    });
    const falling=new T.Mesh(sprayField(T,full?3360:2176,17004),material);
    falling.name="栈市细雨";falling.frustumCulled=false;falling.renderOrder=6;world.add(falling);
    const veil=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      uniforms:{time:clock,storm,origin},
      vertexShader:`
        attribute vec4 seed;
        uniform vec3 origin;
        uniform float time,storm;
        varying vec2 coord;
        varying float opacity,phase;
        void main(){
          vec2 q=vec2(86.,72.);
          vec2 center=mod(seed.xy*q+vec2(time*.89,time*.064)-origin.xz,q)-q*.5;
          float level=seed.z*4.7+sin(time*.36+seed.y*12.);
          vec3 p=origin+vec3(center.x,level,center.y);
          vec4 view=modelViewMatrix*vec4(p,1.);
          coord=vec2(position.x,position.y*2.-1.);
          view.xy+=coord*vec2(18.+seed.w*12.,2.6+2.42*seed.z);
          opacity=(.18+storm*.11)*(1.-smoothstep(16.,36.,abs(center.y)));
          phase=seed.w*97.;
          gl_Position=projectionMatrix*view;
        }`,
      fragmentShader:`
        uniform float time;
        varying vec2 coord;
        varying float opacity,phase;
        ${noise}
        void main(){
          float shape=1.-smoothstep(.02,1.,dot(coord,coord));
          float mist=tide(coord*vec2(7.,2.)+vec2(phase-.16*time,time*.12));
          gl_FragColor=vec4(.28,.66,.76,opacity*shape*mist);
          ${output}
        }`
    });
    const fog=new T.Mesh(sprayField(T,full?18:11,14414),veil);
    fog.name="青蓝海雾";fog.frustumCulled=false;fog.renderOrder=5;world.add(fog);
    const mist=new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{time:clock,origin,updraft},
      vertexShader:`
        attribute vec4 seed;
        uniform vec3 origin;
        uniform float time,updraft;
        varying vec2 sphere;
        varying float opacity;
        void main(){
          vec2 q=vec2(39.,48.);
          vec2 xz=mod(seed.xy*q-origin.xz,q)-q*.5;
          float f=fract(seed.w+time*(.085+.156*seed.z));
          vec3 p=origin+vec3(xz.x+.6*sin(f*5.+seed.x*8.),f*16.-2.,xz.y+.4*sin(f*8.));
          vec4 v=modelViewMatrix*vec4(p,1.);
          sphere=vec2(position.x,position.y*2.-1.);
          v.xy+=sphere*vec2(.066,.093)*(.61+seed.y);
          opacity=updraft*smoothstep(.06,.17,f)*(1.-smoothstep(.68,.94,f))*.84;
          gl_Position=projectionMatrix*v;
        }`,
      fragmentShader:`
        varying vec2 sphere;
        varying float opacity;
        void main(){
          float d=length(sphere);
          vec3 drop=mix(vec3(.06,.51,.69),vec3(.58,1.,1.),1.-smoothstep(.09,.39,d));
          gl_FragColor=vec4(drop,opacity*(1.-smoothstep(.32,1.,d)));
          ${output}
        }`
    });
    const rising=new T.Mesh(sprayField(T,full?724:452,1515),mist);
    rising.name="逆流阶地 · 上升水珠";rising.frustumCulled=false;rising.renderOrder=4;world.add(rising);
    const count=falling.geometry.instanceCount;
    return ({atlas,s,p})=>{
      const shelter=s?.dwelling?.current?.region==="north"||
        s?.reach?.plot?.id==="north-ebisdo"&&s.reach.inside&&
        (s.reach.level<3*s.reach.plot.H||s.reach.local.z<=2.3);
      falling.visible=fog.visible=!atlas&&!shelter;
      rising.visible=!atlas&&!shelter&&updraft.value>.001;
      falling.geometry.instanceCount=floor(count*drizzle.value);
      const t=clock.value,flow=rainFlow.value,weather=globalThis.LusgateWind;
      const restart=last===undefined||t<last,dt=restart?0:min(.25,t-last);
      if(restart)flow.set(0,0,0,0);
      last=t;
      // Integrate storm speed too. Multiplying the entire game clock by
      // a changing local storm factor would teleport every drop at once.
      const rate=.57+.28*storm.value;
      fall.value=restart?t*rate:fall.value+dt*rate;
      if(!falling.visible||!weather?.air||!p){flow.z=flow.w=0;return;}
      weather.air(p.x,p.z,t,1,air);
      const speed=air.strength*(4.6+1.2*storm.value);
      flow.z=air.x*speed;flow.w=air.z*speed;
      if(dt>0){
        flow.x=(flow.x+dt*flow.z)%43;flow.y=(flow.y+dt*flow.w)%72;
      }
    };
  }

  // A broken-off piece of the scanned basalt headlands drifts along each
  // column of reverse gravity. Each fragment has its own speed and tumble.
  function drift({T,world,full,updraft}){
    const count=full?86:62,rock=r.templates.get("rock");
    const swarm=new T.InstancedMesh(rock.geometry,rock.material,count),temp=new T.Object3D();
    swarm.name="向天漂移的玄武碎石";swarm.frustumCulled=false;
    swarm.instanceMatrix.setUsage(T.DynamicDrawUsage);world.add(swarm);
    const seeds=Array.from({length:count},(_,i)=>[dice(i+19),dice(i+514),dice(i+934),dice(i+1713)]);
    return ({t,focus,atlas})=>{
      swarm.visible=!atlas&&updraft.value>.01;
      if(!swarm.visible)return;
      const a=focus.x-r.x,b=focus.z-r.z;
      let i=0;
      for(const [v,w,h,k] of seeds){
        const x=v*46+46*floor((a-v*46+23)/46);
        const z=w*64+64*floor((b-w*64+32)/64);
        if(z> -36||coast(x,z)<-3.6)continue;
        const f=(t*(.04+.045*h)+k)%1;
        const span=(.019+.067*h)*smooth(.01,.17,f)*smooth(.94,.67,f)*updraft.value;
        temp.position.set(x+.52*cos(t*.83+h),r.height(x,z)+11.46*f,z+.48*sin(t*.71+h));
        temp.scale.copy(rock.scale).multiplyScalar(span);
        temp.rotation.set(t*.43+k*12,t*.74+h*6,t*.2-w*8);
        temp.updateMatrix();swarm.setMatrixAt(i++,temp.matrix);
      }
      swarm.count=i;swarm.instanceMatrix.needsUpdate=true;
    };
  }


  const illumination=`
    uniform vec4 neLights[10];
    uniform float neTime;
    varying vec3 nePlank;
    varying float neTop;
    uniform sampler2D neDriftwood,neLane;
    vec3 deckLight(){
      vec3 light=vec3(0.);
      for(int i=0;i<10;i++){
        vec4 lamp=neLights[i];
        vec2 d=lamp.xz-nePlank.xz;
        float atten=max(0.,1.-.036*dot(d,d));
        vec3 glow=lamp.w>.0?vec3(.06,.6,.7):vec3(.9,.36,.064);
        light+=glow*atten*atten*abs(lamp.w)*(.84+.16*sin(neTime*1.79+lamp.x));
      }
      return light;
    }
  `;
  // Material variations all preserve the original baked colour layers. Only
  // bright amber window interiors and turquoise jelly lamps emit light.
  function cityPaint(o,kind,lamps,{clock,sight},lane,overhang){
    const mat=o.material.clone();
    const deck=kind==="pier";
    const lantern=["gate","bay","warehouse","stall","wagon","steps"].includes(kind);
    if(kind==="rock"){mat.color.set("#8499a7");mat.roughness=.57;}
    if(kind==="riser"||kind==="rail")mat.color.set("#9eb5c3");
    if(kind==="wagon")mat.color.set("#bed2d8");
    if(kind==="bay")mat.color.set("#faece6");
    const veil=(!deck||overhang)&&kind!=="rail"&&kind!=="sloop";
    mat.emissive.setRGB(.046,.081,.084);mat.emissiveMap=mat.map;
    if(deck){
      mat.color.set("#aab2ba");mat.roughness=.43;
      mat.metalness=.16;mat.emissive.setRGB(0,0,0);
    }
    if(!(lantern||veil||deck))return mat;
    const awning=kind==="stall";
    if(veil)sight?.prepare(mat);
    mat.customProgramCacheKey=()=>"north-"+[deck,lantern,veil,awning].join("-");
    mat.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{neTime:clock,neLights:lamps});
      if(veil)sight?.shade(shader,{target:true});
      if(awning){
        shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",`
          #include <color_fragment>
          vec3 linen=vec3(.52,.6,.585)*dot(diffuseColor.rgb,vec3(.21,.71,.08));
          diffuseColor.rgb=mix(diffuseColor.rgb,linen,.54);
        `);
      }
      if(deck){
        shader.uniforms.neLane={value:lane};
        shader.uniforms.neDriftwood={value:r.tileTextures.weathered};
        shader.vertexShader="varying vec3 nePlank; varying float neTop;\n"+shader.vertexShader.replace("#include <project_vertex>",`
          #include <project_vertex>
          nePlank=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
          neTop=position.y;
        `);
      }
      if(deck){
        const {trade,canals}=r.landscape;
        const cuts=canals.map(([x,z,w,d])=>`if(abs(nePlank.x-(${r.x+x}))<${w}&&abs(nePlank.z-(${r.z+z}))<${d})discard;`).join("\n");
        shader.fragmentShader=shader.fragmentShader.replace("#include <color_fragment>",`
          #include <color_fragment>
          vec2 hatch=nePlank.xz-vec2(${r.x+trade.x},${r.z+trade.z});
          if(dot(hatch*vec2(.74,1.),hatch)<1.03)discard;
          if(nePlank.y<6.42){${cuts}}
          vec2 boards=nePlank.xz/vec2(7.93,5.33);
          vec3 fibre=texture2D(neDriftwood,boards).rgb;
          vec3 worn=mix(diffuseColor.rgb,fibre*vec3(1.04,1.,.93),.985);
          float glaze=.5+.5*cos(dot(nePlank.xz,vec2(.53,.31))+1.4*sin(nePlank.x*.77+nePlank.z*.59));
          float edge=exp(-.35*abs(nePlank.x-(${r.x+canals[2][0]})))*(1.-smoothstep(6.,11.,abs(nePlank.z-(${r.z+canals[2][1]}))));
          worn*=mix(vec3(.68,.78,.82),vec3(1.09,1.15,1.12),glaze);
          vec2 uvLane=(nePlank.xz-vec2(${r.x-196},${r.z-64}))/vec2(144.,128.);
          float span=8.*texture2D(neLane,uvLane).r+.35*(fibre.g-.5);
          float lane=(1.-smoothstep(2.15,3.94,span))*(1.-smoothstep(.06,.43,abs(nePlank.y-5.25)));
          worn*=mix(vec3(.93,.94,.97),vec3(1.24,1.14,1.03),lane);
          worn+=vec3(.023,.014,.004)*lane;
          worn+=edge*vec3(.008,.19,.23)*(.6+.4*sin(neTime*2.+nePlank.z));
          diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.66,.86,.95),worn,smoothstep(.969,.995,neTop));
        `);
      }
      shader.fragmentShader=(deck?illumination:"uniform float neTime;\n")+
        shader.fragmentShader.replace("#include <emissivemap_fragment>",`
          #include <emissivemap_fragment>
          ${deck?`
            float drip=sin(neTime*1.17+nePlank.x*2.23+nePlank.z*.94);
            float dx=sin(nePlank.x*1.71+nePlank.z*3.27);
            totalEmissiveRadiance+=deckLight()*diffuseColor.rgb*.97;
            totalEmissiveRadiance+=vec3(.029,.057,.077)*pow(max(.0,drip*dx),4.)*.18;
          `:""}
          ${lantern?`
            vec3 ink=diffuseColor.rgb;
            float aqua=smoothstep(.23,.52,ink.g-ink.r)*smoothstep(.11,.37,ink.b-ink.r);
            float flame=smoothstep(.16,.5,ink.r)*smoothstep(.078,.26,ink.g-ink.b);
            totalEmissiveRadiance+=ink*(aqua*1.94+flame*2.13)*(.88+.12*sin(neTime*2.1));
          `:""}
        `);
    };
    return mat;
  }

  function harbour(env){
    const {T,world}=env,lampData=[],batches=new Map();
    const lamps={value:Array.from({length:10},()=>new T.Vector4(0,0,0,0))};
    // Bare wood shows through the weathering on the busy quay. Bake the
    // same path distance field as the stone road once, in local metres.
    const wear=new Uint8Array(144*128);
    for(let j=0;j<128;j++)for(let i=0;i<144;i++)wear[j*144+i]=Math.round(255*min(1,roadDistance(i-195.5,j-63.5)/8));
    const lane=new T.DataTexture(wear,144,128,T.RedFormat);
    lane.minFilter=lane.magFilter=T.LinearFilter;lane.needsUpdate=true;
    // Keep the survey identity on the two replaceable frontages. The gallery
    // and hoisted store retain their original, permanently fixed facade.
    const all=decor.map(item=>{
      const sy=globalThis.NorthHomes?.heightScale(r,item);
      return sy?{...item,frontage:item,sy}:{...item};
    });
    // Place the foot of the asymmetric derrick on its collision rectangle.
    // The hook line is narrower than the baked mesh's simplification tolerance.
    const cranes=all.filter(a=>a.kind==="crane");
    const lines=new T.InstancedMesh(new T.CylinderGeometry(.034,.036,1,6),
      new T.MeshStandardMaterial({color:0xc59452,roughness:.6}),cranes.length);
    const cable=new T.Object3D();
    cranes.forEach((a,i)=>{
      const u=cos(a.yaw)*a.scale,v=sin(a.yaw)*a.scale;
      a.x+=1.9*u;a.z-=1.9*v;
      cable.position.set(a.x+3.18*u-1.31*v,a.y+4.18*a.scale,a.z-3.18*v-1.31*u);
      cable.scale.set(a.scale,3.52*a.scale,a.scale);
      cable.updateMatrix();lines.setMatrixAt(i,cable.matrix);
    });
    world.add(lines);
    const floorHeight=r.templates.get("pier").scale.y;
    for(const [x,z] of decks)all.push({kind:"pier",x,z,y:tideLevel-floorHeight,scale:1,yaw:PI*.5*floor(4*dice(x+103*z))});
    for(const a of all){
      const {kind,x,z,y,scale,yaw}=a;
      const key=kind+(kind==="pier"&&a.cargoBridge?"-upper":a.mirror?"-left":a.side!=null?"-"+a.side:"");
      if(!batches.has(key))batches.set(key,{kind,items:[]});
      const batch=batches.get(key);
      a.sway=kind==="wheel"||kind==="sloop";a.model=new T.Matrix4();
      batch.items.push(a);
      if(kind==="bay"||kind==="warehouse"||kind==="gate"||kind==="stall"||kind==="wagon"||kind==="steps"){
        const offset={bay:2.03,warehouse:2.24,stall:1.1,wagon:.96,steps:.81,gate:0}[kind]*scale;
        const hue={bay:-1.28,warehouse:-1.01,stall:1.43,gate:1.87,wagon:-1.18,steps:-.84}[kind];
        lampData.push({x:r.x+x+sin(yaw)*offset,z:r.z+z+cos(yaw)*offset,y:y+2.1,hue,dist:0});
      }
    }
    const turn=new T.Object3D(),centre=new T.Matrix4();
    function transform(item,base,t){
      const {kind,x,y,z,yaw,scale}=item;
      turn.position.set(x,y,z);turn.rotation.set(item.pitch||0,yaw,item.roll||0,"YXZ");
      turn.scale.copy(base.scale).multiplyScalar(scale);
      if(item.frontage)turn.scale.y=base.scale.y*item.sy;
      if(item.stretch)turn.scale.multiply(new T.Vector3(...item.stretch));
      if(kind==="wheel"){
        // The wheel rotates about the axle at mid-height. Translation is in
        // normalized mesh coordinates before non-uniform scan scaling.
        turn.position.y+=.5*turn.scale.y;
        turn.rotation.z=t*.36+.62*x;
        turn.updateMatrix();
        item.model.copy(turn.matrix).multiply(centre.makeTranslation(0,-.5,0));
      }else{
        if(kind==="sloop"){
          turn.position.y+=.11*sin(t*1.84+x)+.08*cos(t*.62+z);
          turn.rotation.x=.076*sin(t*1.12+x);turn.rotation.z=.034*cos(t*.9+z);
        }
        turn.updateMatrix();item.model.copy(turn.matrix);
      }
    }
    for(const batch of batches.values()){
      const {kind,items}=batch;
      const o=batch.original=r.templates.get(kind);
      let geometry=o.geometry;
      if(kind==="gate"){
        // Shorten the hanging chain without moving the two stone piers.
        geometry=o.geometry.clone();
        const point=geometry.attributes.position;
        for(let j=0;j<point.count;j++){
          if(abs(point.getX(j))<.24&&point.getY(j)<.58)
            point.setY(j,.58+(point.getY(j)-.58)*.62);
        }
      }
      if(kind==="riser"&&items[0].side!=null){
        // Preserve the end posts and ropes on the outside of the joined
        // flights. The handrail inside the apron would obstruct walkers.
        geometry=o.geometry.clone();
        const index=geometry.index,point=geometry.getAttribute("position"),faces=[];
        for(let j=0;j<index.count;j+=3){
          const i=index.getX(j),k=index.getX(j+1),l=index.getX(j+2);
          const x=(point.getX(i)+point.getX(k)+point.getX(l))/3;
          const y=(point.getY(i)+point.getY(k)+point.getY(l))/3;
          const z=(point.getZ(i)+point.getZ(k)+point.getZ(l))/3;
          if(y+.336*z<.491||x*items[0].side>.42)faces.push(i,k,l);
        }
        geometry.setIndex(faces);
        for(let i=0;i<point.count;i++){
          const deck=.455-.336*point.getZ(i),above=point.getY(i)-deck;
          if(above>.071)point.setY(i,deck+.071+.37*(above-.071));
        }
        geometry.computeBoundingSphere();
      }
      if(items[0].mirror){
        geometry=o.geometry.clone();
        geometry.scale(-1,1,1);
        const a=geometry.index.array;
        for(let i=0;i<a.length;i+=3)[a[i],a[i+1]]=[a[i+1],a[i]];
      }
      const m=batch.mesh=new T.InstancedMesh(geometry,cityPaint(o,kind,lamps,env,lane,items[0].cargoBridge),batch.items.length);
      m.name="北埃比斯度 · "+kind;
      m.castShadow=kind!=="pier"&&kind!=="sloop";m.receiveShadow=true;
      m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);world.add(m);
      for(const item of batch.items)transform(item,o,0);
    }
    return ({p,t,inView,atlas,homes,galleryView})=>{
      if(galleryView)inView=galleryView;
      for(const {mesh,items,original} of batches.values()){
        let count=0;
        for(const item of items)if(atlas||inView(item.x+r.x,item.z+r.z)){
          if(item.frontage&&homes?.covers(item.frontage))continue;
          if(item.sway)transform(item,original,t);
          mesh.setMatrixAt(count++,item.model);
        }
        mesh.visible=!!count;mesh.count=count;
        mesh.instanceMatrix.needsUpdate=true;
      }
      if(atlas)return;
      for(const lamp of lampData)lamp.dist=(lamp.x-p.x)**2+(lamp.z-p.z)**2;
      lampData.sort((a,b)=>a.dist-b.dist);
      for(let i=0;i<lamps.value.length;i++){
        const a=lampData[i];
        if(a)lamps.value[i].set(a.x,a.y,a.z,a.hue);
        else lamps.value[i].w=0;
      }
    };
  }


  // Carry a broad, uneven sheet through the flood well and along the
  // mineral channel to the water wall. Keep the cross-section upright even
  // where the flow turns ninety degrees above the service window.
  function waterway({T,world,full,clock,atlas,origin,traffic,horizon}){
    const {flows,trade,canals}=r.landscape;
    const [inlet,,lane]=canals;
    const bridgeStart=inlet[1]+inlet[3],bridgeEnd=lane[1]-lane[3];
    const channels=[];
    for(const {name,width,points} of flows){
      const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      const well=!channels.length;
      // Clip at the same two openings as the deck. The upper branches
      // never pass under the crosswalk and keep their original shader.
      const cover=well||points===flows.at(-1).points
        ?`if(neLocal.z>${bridgeStart}&&neLocal.z<${bridgeEnd})discard;`:"";
      const length=curve.getLength(),rings=Math.ceil(length*(full?2.4:1.69)),sides=full?30:18;
      const g=new T.BufferGeometry(),pos=[],normal=[],field=[],indices=[];
      const up=new T.Vector3(1,0,0),across=new T.Vector3();
      for(let j=0;j<=rings;j++){
        const u=j/rings,q=curve.getPointAt(u),tangent=curve.getTangentAt(u);
        across.crossVectors(tangent,up).normalize();
        up.crossVectors(across,tangent).normalize();
        const arclength=u*length;
        const turn=smooth(5.31,8.04,q.y)*smooth(15.93,14.29,q.y)*(well?1:0);
        const span=width*(1.07+.062*sin(arclength*1.61)+.059*cos(arclength*.719)+.34*turn);
        const surge=.104*sin(arclength*.944)-.064*cos(arclength*2.042);
        for(let i=0;i<=sides;i++){
          const a=i/sides*2*PI,k=j*(sides+1)+i;
          const portion=cos(a),angle=sin(a),fold=portion*span;
          const lip=angle*(.54+.13*sin(5.27*portion+surge)-.21*turn);
          const depth=lip+surge+.101*cos(portion*8.27+arclength*.34)+.122*portion*portion;
          const n=up.clone().multiplyScalar(.35*portion).addScaledVector(across,angle).normalize();
          const p=q.clone().addScaledVector(up,fold).addScaledVector(across,depth);
          pos.push(p.x,p.y,p.z);normal.push(n.x,n.y,n.z);field.push(portion,angle,arclength);
          if(i<sides&&j<rings)indices.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);
        }
      }
      g.setIndex(indices);
      g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
      g.setAttribute("normal",new T.Float32BufferAttribute(normal,3));
      g.setAttribute("stream",new T.Float32BufferAttribute(field,3));
      const mat=new T.ShaderMaterial({
        uniforms:{time:clock,chart:atlas,origin,horizon},transparent:true,depthWrite:false,
        vertexShader:`
          attribute vec3 stream;
          uniform float time;
          varying vec3 trace,neLocal;
          varying float rim;
          void main(){
            trace=stream;
            float beat=stream.z*1.84-time*3.95;
            float g=.104*sin(beat+stream.x*3.4+stream.y)+.077*cos(beat*1.7-stream.y*5.51);
            g+=.06*sin(16.8*stream.x+1.62*time+stream.z*.31);
            g+=.08*sin(1.32*stream.z-time*2.64+stream.x*4.74);
            vec3 v=position+normal*g;
            neLocal=v;
            vec4 view=modelViewMatrix*vec4(v,1.);
            rim=1.-max(.0,dot(normalize(normalMatrix*normal),normalize(-view.xyz)));
            gl_Position=projectionMatrix*view;
          }`,
        fragmentShader:`
          uniform float time,chart;
          uniform vec3 origin;
          varying vec3 trace,neLocal;
          varying float rim;
          ${waterMist}
          ${noise}
          void main(){
            ${cover}
            float travel=trace.z-time*3.83;
            float x=trace.x*4.38+.36*trace.y;
            vec2 coord=vec2(x,travel);
            float surge=tide(coord*vec2(.41,.28));
            float distortion=tide(vec2(1.48*x+surge*2.42,travel*.43));
            x+=.87*distortion+.09*sin(travel*1.19+trace.x*9.);
            float streaks=tide(vec2(x*3.46+distortion*2.64,travel*.52));
            float crest=.5+.5*sin(x*5.46-travel*.92+4.7*distortion);
            float glaze=smoothstep(.42,.87,streaks);
            float foam=smoothstep(.932,.994,crest)*glaze;
            float pearls=smoothstep(.85,.975,waveNoise(vec2(x*4.11,travel*5.83)));
            float shore=smoothstep(.86,.992,abs(trace.x)+.23*(distortion-.5));
            float edge=shore*.65+smoothstep(.51,.93,rim)*.25;
            float sheen=pow(glaze,.82)*.62+pow(surge,3.)*.46;
            vec3 c=mix(vec3(.001,.097,.136),vec3(.006,.458,.475),distortion);
            c+=vec3(.027,.29,.236)*sheen;
            c+=vec3(.38,.78,.834)*(edge*(.33+glaze)+pearls+.98*foam);
            vec2 gap=(neLocal.xz-origin.xz);
            // Currents may cross above the camera path. Fade their centre so
            // neither the player nor a customer inside the river disappears.
            float overhead=smoothstep(2.7,5.5,neLocal.y-origin.y)*(1.-smoothstep(2.,8.,length(gap)));
            float alpha=clamp(.54+sheen*.17+edge*.28+pearls+foam*.52,.34,.943)*(1.-.63*overhead);
            if(abs(trace.x)+.072*(glaze-.5)>.994)discard;
            gl_FragColor=vec4(misted(c),mix(alpha,.91,chart));
            ${output}
          }`
      });
      const m=new T.Mesh(g,mat);m.name=name;m.renderOrder=2;world.add(m);
      channels.push({curve,m,width});
    }

    // Each droplet follows the actual current through the window, bends and
    // fork. The same path carries the visiting trader while away from the sill.
    const flow=traffic.route=channels[0].curve;
    const street=channels.at(-1).curve;
    const school=Array.from({length:6},(_,i)=>{
      const creature=r.lightJelly(T,i*3.726+.74);
      creature.o.name="过街游灯";
      creature.o.scale.setScalar(.203+.127*dice(i+252));
      world.add(creature.o);
      return creature;
    });
    const bubbles=new T.BufferGeometry(),count=full?246:133;
    const v=new T.BufferAttribute(new Float32Array(count*3),3);
    v.setUsage(T.DynamicDrawUsage);bubbles.setAttribute("position",v);
    const dust=new T.Points(bubbles,new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_PointSize=clamp(185./max(1.,-p.z),1.3,4.6);
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        void main(){
          float d=length(gl_PointCoord-.5);
          gl_FragColor=vec4(.48,.89,.99,.81*(1.-smoothstep(.23,.49,d)));
          ${output}
        }`
    }));
    dust.frustumCulled=false;dust.renderOrder=3;dust.name="穿楼水珠";world.add(dust);
    const particle=new T.Vector3();
    return ({t,atlas:map,inView})=>{
      dust.visible=!map&&(inView(r.x+trade.x,r.z+trade.z)||inView(r.x-141.16,r.z+9.65));
      if(!dust.visible){for(const fish of school)fish.o.visible=false;return;}
      for(let j=0;j<school.length;j++){
        const {o,pulse}=school[j];
        const u=(t*.125+j/6+.019*sin(j*5.2))%1;
        const well=u>.84;
        if(well)flow.getPoint(.25+(u-.84)*1.43,o.position);
        else street.getPointAt(u/.84,o.position);
        o.position.y+=.135-.089*cos(4.8*t+j*.75);
        o.position.x+=.62*sin(1.6*t+3.83*j);
        o.rotation.set(well?-.13:-1.19,.17*cos(1.95*t+j),.28*sin(t*3.3+j));
        o.visible=(o.position.z>bridgeEnd+.13||o.position.z<bridgeStart-.13)&&u<.972;
        if(o.visible)pulse(t);
      }
      for(let i=0;i<count;i++){
        const f=(dice(i+28)+t*(.052+.057*dice(i+972)))%1;
        const lane=i%3===1;
        (lane?street:flow).getPointAt(f,particle);
        v.setXYZ(i,particle.x+(lane?.84:1.11)*sin(i*2.4+f*8.),
          particle.y+(lane?.41:0)+.19*cos(i*1.4+f*4.12),particle.z+.61*cos(i*2.4+f*9.6));
      }
      v.needsUpdate=true;
    };
  }


  // The water trader rides the same spline as the glints. When approached,
  // settle at the window until the conversation is over.
  function lamps({T,world}){
    const positions=[[-139.63,11.14,-15.21,.414],[-134.47,8.12,-17.14,.338]];
    for(const item of decor){
      const {kind,x,y,z,yaw,scale}=item;
      if(kind==="gate"||kind==="stall"&&dice(x+z*83)<.37){
        const edge=(kind==="gate"?-2.41:-1.28)*scale;
        const front=(kind==="gate"?.68:1.22)*scale;
        positions.push([x+edge*cos(yaw)+front*sin(yaw),y+(kind==="gate"?3.35:1.28)*scale,
          z-edge*sin(yaw)+front*cos(yaw),kind==="gate"?.465:.323]);
      }
    }
    const all=positions.map(([x,y,z,s],j)=>{
      const light=r.lightJelly(T,j*1.942);
      world.add(light.o);light.o.scale.setScalar(s);
      return {...light,x,y,z};
    });
    return ({t,inView,atlas})=>{
      for(const {o,x,y,z,pulse} of all){
        o.visible=!atlas&&inView(r.x+x,r.z+z);
        if(!o.visible)continue;
        o.rotation.y=x*.46+.31*sin(t*.64+z);
        o.position.set(x+.043*cos(t*2.44+x),y+.071*sin(t*2+x),z);
        pulse(t);
      }
    };
  }
  function market({T,world,traffic}){
    const {trade}=r.landscape;
    const [fish,human]=r.npcs;
    const trader=r.visitor(T,fish),clerk=r.visitor(T,human);
    world.add(trader.o,clerk.o);
    const swimmer=new T.Vector3(),ledge=new T.Vector3(fish.x,trade.high,fish.z);
    const parcel=r.templates.get("coral").clone(true);
    parcel.name="刚送到的珊瑚";world.add(parcel);
    const scale=parcel.scale.clone();
    const current=traffic.route;
    return ({t,p,inView,atlas})=>{
      const active=!atlas&&inView(r.x+trade.x,r.z+trade.z);
      clerk.o.visible=active;
      trader.o.visible=parcel.visible=active;
      if(!active)return;
      const {climb,trade:pass,phase,stay}=traffic;
      const lift=abs(climb),docked=1-smooth(.035,.274,lift);
      const u=.423+climb*(climb<0?.423:.577);
      current.getPoint(max(0,min(1,u)),swimmer);
      trader.o.position.copy(swimmer).lerp(ledge,docked);
      trader.o.position.y+=.054+.068*sin(2.37*t)+pass*.054;
      trader.o.position.x+=.19*pass;
      trader.o.visible=climb<.993;
      const arrive=smooth(.49,.85,climb);
      trader.o.scale.setScalar(1-.94*arrive);
      const glance=stay*(1-pass);
      trader.o.rotation.y=1.245-.71*glance+.12*sin(t*2.23)+climb*.66;
      trader.o.rotation.x=-.432*lift;
      const nod=sin(phase*5.98)*pass;
      trader.animate(t,lift,pass,nod,-glance);
      clerk.o.position.set(human.x-.211*pass,trade.high+.003,human.z);
      clerk.o.rotation.y=-1.14+.98*glance-.078*sin(t*1.34);
      clerk.animate(t,0,pass,-nod*.58,glance);
      // Lift the basket from the floating courier's side. Hold it above
      // the counter, then set it on the receiving shelf by the dry lane.
      const a=smooth(3.8,5.4,phase),b=smooth(6.07,8.92,phase);
      const c=smooth(9.8,11.4,phase),display=min(a,1-c);
      parcel.visible=display>.001;
      parcel.scale.copy(scale).multiplyScalar(.442*display);
      parcel.position.set(fish.x+.61+b*.83,trade.high+1.12+.2*sin(PI*b)-.51*c,fish.z+.39-.22*b);
      parcel.rotation.y=.182+.12*pass-.38*b;
    };
  }


  r.mount=function({T,scene,sun,hemi,detail,renderer,sight}){
    const full=detail==="full",world=new T.Group();
    world.name=r.name;world.position.set(r.x,0,r.z);scene.add(world);
    scene.background=new T.Color("#4c97ab");
    const fog=scene.fog=new T.Fog("#7dc0d1",60,145);
    hemi.color.set("#b3e3ff");hemi.groundColor.set("#7cabb0");hemi.intensity=1.87;
    sun.color.set("#d4edff");sun.intensity=2;
    const clock={value:0},atlas={value:0},storm={value:0},updraft={value:0},origin={value:new T.Vector3()};
    const drizzle={value:0},traffic={stay:0,phase:0,climb:0,trade:0};
    const horizon={value:new T.Vector4(fog.color.r,fog.color.g,fog.color.b,0)};
    const env={T,world,full,clock,atlas,storm,origin,updraft,renderer,drizzle,traffic,sight,horizon};
    const tick=[land,ocean,curtain,harbour,mirror,drift,rain,broadside,waterway,lamps,market].map(add=>add(env)).filter(Boolean);
    return {
      update(frame){
        const {focus,camera,p,t,atlas:map,s}=frame;
        const x=p.x-r.x,z=p.z-r.z;
        const chief=s.mobs.find(m=>m.site.id===r.gate);
        const danger=smooth(122,172,x)*smooth(-73,-134,z)*(chief?.dead?.44:1);
        const nearby=hypot(x-r.landscape.trade.x,z-r.landscape.trade.z)<5.35;
        traffic.stay+=((nearby?1:0)-traffic.stay)*(1-Math.exp(-min(.1,frame.dt||.016)*4.3));
        const a=traffic.phase=(t+5.6)%15.9;
        const rise=smooth(.4,4.6,a),leave=smooth(10.8,15.74,a);
        traffic.climb=(rise-1+leave)*(1-traffic.stay);
        traffic.trade=smooth(4.42,6.81,a)*smooth(10.64,9.26,a);
        const turbulence=smooth(.89,.28,abs(traffic.climb));
        const activity=min(1,.14+.36*turbulence+.45*traffic.trade+.37*traffic.stay);
        drizzle.value=r.landscape.rainfall(x,z,t,activity,danger);
        storm.value=danger;updraft.value=smooth(-17,-73,z);
        clock.value=t;atlas.value=map?1:0;
        origin.value.copy(focus).sub(world.position);
        const distance=camera.position.distanceTo(focus);
        const gallery=s.reach?.plot?.id==="north-ebisdo"?smooth(0,18,s.reach.level):0;
        horizon.value.w=frame.galleryView?camera.far-12:0;
        fog.near=map?1e5:max(.2,distance-11.4-danger*3.+gallery*26);
        fog.far=map?2e5:distance+62.3-danger*12.+gallery*91;
        sun.intensity=2.18-danger*.69;hemi.intensity=1.87-danger*.33;
        for(const draw of tick)draw(frame);
      }
    };
  };
})(globalThis.GrandeRegion);
