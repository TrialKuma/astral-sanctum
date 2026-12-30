"use strict";

// Only the reflected light uses the equirectangular panorama. For the eye,
// lay the painter's banks and small brush strokes out over the actual hills.
// None of these patches is parented to the camera or turned to face it.
(function(root){
  const TAU=Math.PI*2;
  const periods=[14600,4600,3200];
  const ranges=[3830,997,621];
  const wrap=(x,side)=>x-side*Math.floor(x/side+.5);
  // Source rectangles in the 1774 x 887 painting and margins for the
  // four outside edges. Keep the entire crown and its natural underside.
  const cuts={
    tower:[1,1,918,491,.156,.093,.055,.024],
    trail:[663,287,440,136,.313,.093,.072,.139],
    tuft:[761,281,329,127,.319,.072,.062,.06],
    island:[890,393,394,86,.12,.086,.144,.119],
    strand:[896,71,287,123,.16,.26,.06,.04],
    feather:[1101,265,387,114,.081,.14,.11,.1],
    brush:[1367,145,277,125,.08,.1,.11,.18],
    shelf:[866,387,827,129,.1,.12,.14,.26],
    tail:[1314,379,371,133,.095,.15,.17,.12],
    wool:[552,435,232,68,.18,.13,.05,.17]
  };
  // Bearing (north = 0, west = 90), range, elevation, signed width and
  // height in metres, crop, opacity, roll and optional horizontal veil.
  const strata=[
    [
      [4,5250,650,4950,1250,"shelf",.83], [41,4680,925,-3910,1540,"trail",.77],
      [82,4930,540,3520,896,"tail",.78], [108,5590,1060,4840,1880,"tower",.8],
      [151,4520,660,-4180,1070,"shelf",.84], [190,5100,780,3250,1210,"tuft",.75],
      [222,5560,899,-4220,1700,"shoulder",.77], [258,4990,520,5430,940,"shelf",.87],
      [294,5420,1090,-5840,2080,"tower",.78], [337,4600,655,-3000,1080,"island",.86]
    ],[
      // High wisps cross above the cumulus. Draw them before those banks
      // so the original blue wash cannot streak across lit cloud tops.
      // Compensate for the slope of each stroke (also when mirrored) so
      // neighbouring threads in the high wind shear in the same direction.
      [4,690,994,817,317,"strand",.44,-.14,1],
      [56,264,922,925,371,"feather",.38,.04,1],
      [129,870,1015,1030,375,"brush",.43,-.17,1],
      [207,469,1025,-882,432,"strand",.42,.58,1],
      [276,805,910,1121,349,"feather",.4,.08,1],
      [321,1000,963,855,386,"brush",.34,-.22,1],
      [233,424,943,869,242,"island",.71,.12,1],
      [101,1980,1064,1350,578,"strand",.43,-.07,1],
      [162,1775,1100,-1523,631,"feather",.42,.46,1],
      [197,1520,943,-1021,326,"tuft",.61,.3,1],
      [243,1910,1014,1734,598,"feather",.4,-.04,1],
      [301,1998,1024,-1599,615,"brush",.32,.63,1],
      [22,1823,1138,1610,584,"island",.65,.02,1],
      [31,1180,566,-1450,812,"tower",1,.035],
      [83,1470,394,1060,366,"trail",.92,-.033],
      [148,1330,634,-1600,871,"crown",.99,-.08],
      [202,1590,455,1020,307,"wool",.91,.056],
      [237,1170,680,-1310,766,"tower",1,-.025],
      [304,1380,430,1150,378,"trail",.93,.048],
      [346,1450,415,-730,226,"island",.92,.102]
    ],[
      [7,837,290,436,143,"tuft",.9,.1],
      [84,728,695,954,498,"shoulder",.99,.047],
      [147,958,295,-670,181,"island",.92,-.06],
      [187,855,690,726,245,"trail",.96,.09],
      [278,1007,376,720,246,"tuft",.98,-.08],
      [349,838,790,1240,705,"crown",1,-.05]
    ]
  ];

  // Each stratum integrates the same gust as the grass, but with a
  // different response time. Bound the offsets, never the velocity.
  function weather(T){
    const clock={value:0},wind=root.LusgateWind?.uniform(clock);
    const flow=periods.map(()=>new T.Vector2());
    const speed=periods.map(()=>new T.Vector2(1.62,-.37));
    let last,phase=0;
    function update(time){
      const elapsed=time-last;last=time;
      // A chart or a warp can suspend this district for a long time.
      if(!(elapsed>0&&elapsed<1))return phase;
      phase=(phase+elapsed*.157)%(TAU*100);
      clock.value=time;
      const w=wind?.value,x=w?w[0]*w[2]:0,z=w?w[1]*w[2]:0;
      for(let i=0;i<3;i++){
        // Integrate velocity over the step, including its initial lag.
        const v=speed[i],p=flow[i],lag=9-3.55*i,k=1-Math.exp(-elapsed/lag);
        const tx=1.13+.31*i+(1.69+i*1.05)*x,tz=-.32+(1.69+i*1.05)*z;
        const dx=(tx-v.x)*k,dz=(tz-v.y)*k;
        p.set(wrap(p.x+tx*elapsed-lag*dx,periods[i]),wrap(p.y+tz*elapsed-lag*dz,periods[i]));
        v.x+=dx;v.y+=dz;
      }
      return phase;
    }
    return {flow,update};
  }

  function patches(T,low){
    const mesh=new T.InstancedBufferGeometry();
    const plane=new T.PlaneGeometry(1,1,low?8:14,low?4:7);
    mesh.setIndex(plane.index);mesh.setAttribute("position",plane.attributes.position);
    const home=[],shape=[],cut=[],layer=[],fringe=[],shadows=[];
    for(const [i,rows] of strata.entries()){
      for(const [deg,d,h,w,b,k,a,roll=0,flat=0] of rows){
        const angle=TAU*deg/360,x=-Math.sin(angle)*d,z=-Math.cos(angle)*d;
        home.push(x,h,z,deg*.371);
        shape.push(Math.abs(w),b,roll,a);
        const crest=k==="crown"? .29:k==="shoulder"?-.24:0;
        let [u,v,du,dv,l,base,r,top]=cuts[crest?"tower":k];
        if(w<0){u+=du;du=-du;[l,r]=[r,l];}
        cut.push(u,v,du,dv);
        fringe.push(l,base,r,top);
        layer.push(i,periods[i],flat?0:ranges[i],Math.sign(w)*crest);
        if(i&&!flat)shadows.push({x,h,z,i,w2:w*w,b2:b*b,a});
      }
    }
    for(const [name,array,size] of [["home",home,4],["shape",shape,4],["cut",cut,4],["layer",layer,4],["fringe",fringe,4]]){
      mesh.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(array),size));
    }
    mesh.instanceCount=home.length/4;
    return {mesh,shadows};
  }

  const airVertex=`
    varying vec3 ray;
    void main(){
      ray=vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
      gl_Position=vec4(position.xy,1.,1.);
    }`;
  const atmosphere=`
    uniform vec3 lightDir, mist;
    uniform float fade;
    varying vec3 ray;
    void main(){
      vec3 d=normalize(ray);
      float y=max(0.,d.y),s=max(0.,dot(d,lightDir));
      float s2=s*s,s4=s2*s2,s8=s4*s4,s16=s8*s8;
      vec3 sky=mix(vec3(.037,.155,.526),vec3(.112,.53,1.181),exp2(-3.25*y));
      sky+=vec3(.154,.138,.108)*s4*y+vec3(.337,.322,.265)*s16*s16;
      sky+=vec3(1.,.891,.668)*(.52*exp2(-413.*(1.-s))+2.7*smoothstep(.99966,.99993,s));
      gl_FragColor=vec4(sky,fade);
      #include <tonemapping_fragment>
      // Fog is applied after exposure on the landscape as well.
      gl_FragColor.rgb=mix(mist,gl_FragColor.rgb,1.-exp2(-9.95*y));
      #include <colorspace_fragment>
      // Half a display step breaks up 8-bit gradients without temporal noise.
      float subpixel=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
      gl_FragColor.rgb+=(subpixel-.5)/255.;
    }`;

  const bankVertex=`
    attribute vec4 home, shape, cut, fringe;
    attribute vec4 layer;
    uniform vec3 origin, lightDir;
    uniform vec2 drift[3];
    uniform float phase;
    varying vec2 local, pixel;
    varying vec4 rim, relief;
    varying vec3 illumination;
    void main(){
      vec2 p=home.xz+drift[int(layer.x)];
      p-=layer.y*floor(p/layer.y+.5);
      float edge=max(abs(p.x),abs(p.y))/layer.y;
      float strength=shape.w*(1.-smoothstep(.392,.493,edge));
      vec3 center=vec3(p.x,home.y,p.y);
      vec3 facing=normalize(center);
      vec3 right,up;
      if(layer.z==0.){
        // A geographic plane crosses the zenith with no longitude or pole.
        right=vec3(1.,0.,0.);up=vec3(0.,0.,1.);facing=vec3(0.,1.,0.);
      }else{
        float r=max(.001,length(p));
        // Distant banks lose contrast before they can grow into a wall.
        strength*=smoothstep(.52,1.,r/layer.z);
        right=vec3(-p.y,0.,p.x)/r;
        up=cross(right,facing);
      }
      vec2 q=position.xy;
      float breathe=sin(phase+home.w+4.6*q.x+1.4*q.y);
      float curl=sin(home.w*3.3-phase*.73-6.5*q.y+2.3*q.x);
      float a=shape.z;
      vec2 crown=q+vec2(.005*curl,.012*breathe);
      crown.x+=layer.w*(q.x*q.x-.25);
      crown.y+=layer.w*(.065*sin(q.x*7.1+home.w)+.046*q.x);
      vec2 offset=mat2(cos(a),sin(a),-sin(a),cos(a))*(crown*shape.xy);
      float bulge=dot(q,q)-.3+.047*curl;
      vec3 point=center+right*offset.x+up*offset.y+facing*(shape.x*.24*bulge);
      vec3 v=point+(origin-cameraPosition);
      vec3 d=normalize(v);
      vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*v,1.);
      gl_Position=clip.xyww;
      local=q+.5;
      rim=fringe;
      pixel=cut.xy+vec2(local.x,1.-local.y)*cut.zw;
      mat3 basis=mat3(right,up,facing);
      vec2 span=cut.zw/vec2(1774.,887.);
      relief=vec4((lightDir*basis).xy*span*.044,(d*basis).xy*span*.009);
      float haze=1.-exp2(-length(v)*.000103);
      illumination=vec3(strength*smoothstep(.006,.119,d.y),haze,max(0.,dot(d,lightDir)));
    }`;
  const paintClouds=`
    uniform sampler2D painting;
    uniform float fade;
    uniform vec3 mist;
    varying vec2 local,pixel;
    varying vec4 rim, relief;
    varying vec3 illumination;
    void main(){
      vec2 st=vec2(pixel.x/1774.,1.-pixel.y/887.);
      float shade=0.,edge=0.;
      #ifdef LIGHT_SKY
        vec3 c=texture2D(painting,st).rgb;
      #else
        // Optical thickness from the artist's underpainting. The highlights
        // sit in front of the shaded base as the eye moves across the hill.
        vec3 broad=textureLod(painting,st,2.15).rgb;
        vec3 c=texture2D(painting,st+relief.zw*(broad.r-.31)).rgb;
        float front=textureLod(painting,st+relief.xy,3.1).r;
        shade=smoothstep(.08,.74,front-broad.r);
        // Sample across the contour, in texels. Where the stroke directly
        // adjoins bare blue, carry its warm colour to the translucent rim.
        vec2 n=(dFdx(st)*dFdx(c.r)+dFdy(st)*dFdy(c.r))*vec2(1774.,887.);
        vec2 delta=n*inversesqrt(.00001+dot(n,n))*vec2(2.3/1774.,2.3/887.);
        float inside=textureLod(painting,st+delta,.65).r;
        float outside=textureLod(painting,st-delta,.65).r;
        edge=smoothstep(.13,.58,inside-c.r)*(1.-smoothstep(.1,.25,outside));
        c+=clamp(.28*(c-broad),vec3(-.041),vec3(.048));
      #endif
      // Estimate the blue wash at this height, in perceptual red.
      float clear=.035+.37*(pixel.y/500.)*(pixel.y/500.);
      float density=smoothstep(.025,.365,sqrt(max(c.r,0.))-clear);
      // Where the crop crosses a larger bank, taper along the artist's
      // strokes, leaving the original, clean silhouette untouched elsewhere.
      vec4 border=max(vec4(0.),1.-vec4(local,1.-local)/rim);
      vec2 q=local*2.-1.;
      float fray=dot(border,border)+.41*dot(q,q)+.28*abs(q.x*q.y);
      float feather=1.-smoothstep(.735,1.17,fray+.21*(.4-c.r));
      float cover=feather*density*illumination.x;
      float s=illumination.z,s4=s*s*s*s;
      float lit=smoothstep(.16,.925,c.r);
      vec3 cloud=c*vec3(.987,.966,.896)+vec3(.083,.074,.082);
      cloud+=vec3(.194,.161,.111)*lit*(.49+.65*s4);
      cloud*=1.-vec3(.12,.092,.052)*shade;
      // The painting already contains blue behind the fine edges. Remove
      // that spill before layering those edges over another white bank.
      vec3 rimLight=mix(vec3(.61,.712,.938),vec3(1.,.939,.83),lit);
      float spill=smoothstep(.129,.23,c.g-c.r);
      cloud=mix(rimLight,cloud,smoothstep(.3,.99,density)*(1.-.82*spill));
      cloud=mix(cloud,max(cloud,vec3(.89,.86,.93)),edge);
      cloud=mix(cloud,mist,illumination.y*.84);
      cloud+=vec3(.28,.211,.115)*s4*s4*(1.-density*.84);
      gl_FragColor=vec4(cloud,fade*cover);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // Project the street-to-sun ray onto the moving banks, in the very same
  // basis as their vertices. Only the soft core casts a shadow.
  function shade(p,height,region,dir,flow,shadows){
    const px=p.x-region.x,py=height-region.base,pz=p.z-region.z;
    let cover=0;
    for(const c of shadows){
      const wind=flow[c.i],span=periods[c.i];
      const x=wrap(c.x+wind.x,span),z=wrap(c.z+wind.y,span);
      const dot=dir.x*x+dir.y*c.h+dir.z*z;
      if(dot<=0)continue;
      const r2=x*x+z*z,d2=r2+c.h*c.h;
      const rmin=ranges[c.i];
      if(r2<(.52*rmin)**2)continue;
      const t=(d2-x*px-c.h*py-z*pz)/dot;
      const side=x*(pz+t*dir.z)-z*(px+t*dir.x);
      const up=py+t*dir.y-c.h;
      const a=1-4*(side*side/c.w2+up*up*d2/c.b2)/r2;
      if(a>0){
        const near=Math.min(1,(Math.sqrt(r2)/rmin-.52)/.48);
        const far=Math.max(0,Math.min(1,(.493-Math.max(Math.abs(x),Math.abs(z))/span)/.101));
        cover=Math.max(cover,c.a*a*a*near*near*(3-2*near)*far*far*(3-2*far));
      }
    }
    return cover;
  }

  function create(T,parent,sky,region,low){
    const air=weather(T),{mesh,shadows}=patches(T,low);
    const group=new T.Group(),dir=new T.Vector3();
    group.name="Lusgate sky";group.visible=false;group.renderOrder=901;
    const uniforms={
      origin:{value:new T.Vector3(region.x,region.base,region.z)},
      painting:{value:sky},lightDir:{value:dir},mist:{value:parent.fog.color},
      fade:{value:1},phase:{value:0},drift:{value:air.flow}
    };
    // Draw last in the opaque pass at depth one. Early depth testing skips
    // the roofs and ground, while particles and glass still draw on top.
    function add(geometry,name,order,vertexShader,fragmentShader){
      const material=new T.ShaderMaterial({name,uniforms,vertexShader,fragmentShader,
        defines:low?{LIGHT_SKY:1}:{},blending:T.CustomBlending,depthWrite:false,
        blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor});
      const band=new T.Mesh(geometry,material);
      band.name=name;band.frustumCulled=false;band.renderOrder=order;
      group.add(band);
    }
    add(new T.PlaneGeometry(2,2),"LusgateAir",901,airVertex,atmosphere);
    add(mesh,"LusgateBanks",902,bankVertex,paintClouds);
    group.update=function({s,p},blend,sun,hemi){
      group.visible=true;
      uniforms.phase.value=air.update(s.time);
      uniforms.fade.value=blend;
      dir.subVectors(sun.position,sun.target.position).normalize();
      if(dir.y>.1&&(!s.arch?.active||s.arch.outside)){
        const height=(s.arch?.active?s.arch.eyeFloor:p.y)??region.base;
        const shadow=shade(p,height,region,dir,air.flow,shadows)*blend;
        sun.intensity*=1-.091*shadow;
        hemi.intensity*=1+.031*shadow;
      }
    };
    parent.add(group);
    return group;
  }
  root.LusgateClouds={create};
})(globalThis);
