"use strict";

// The street survey, model foundations and terrain share guild-local metres.
// Small repeatable relief maps supply the detail; the two surveys only encode
// colours and land use. Walking never requires repainting a district.
function makeGuildLand(T,world,plan,api){
  const {floor,ceil,min,max,sin,cos,abs,PI}=Math,tau=2*PI;
  const low=plan.low,rand=api.random(18319),stoneSpan=400,ruralSpan=1088;
  const root=new T.Group();
  root.name="尼布斯拉姆 · 石街与麦野";
  world.add(root);
  function sheet(size){
    const c=document.createElement("canvas");
    c.width=c.height=size;
    return c.getContext("2d");
  }
  function ink(c,srgb=false){
    const t=new T.CanvasTexture(c.canvas);
    if(srgb)t.colorSpace=T.SRGBColorSpace;
    t.flipY=false;
    return t;
  }
  function pixels(bytes,n){
    const t=new T.DataTexture(bytes,n,n,T.RGBAFormat);
    t.wrapS=t.wrapT=T.RepeatWrapping;
    t.generateMipmaps=true;t.magFilter=T.LinearFilter;
    t.minFilter=T.LinearMipmapLinearFilter;t.needsUpdate=true;
    return t;
  }
  function survey(n,span){
    const c=sheet(n);
    c.translate(n/2,n/2);c.scale(n/span,n/span);
    c.lineJoin=c.lineCap="round";
    return c;
  }
  function path(c,pts,close=false){
    c.beginPath();c.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1]);
    if(close)c.closePath();
  }
  function line(c,colour,width){
    c.strokeStyle=colour;c.lineWidth=width;c.stroke();
  }
  function fill(c,colour){c.fillStyle=colour;c.fill();}
  function ring(c,r,w,colour){
    c.beginPath();c.arc(0,0,r,0,tau);line(c,colour,w);
  }
  function patch(c,x,z,r,colour){
    const g=c.createRadialGradient(x,z,0,x,z,r);
    g.addColorStop(0,colour);g.addColorStop(1,colour.slice(0,7)+"00");
    c.fillStyle=g;c.fillRect(x-r,z-r,2*r,2*r);
  }

  // R is diffuse variation, GB are the slopes across the chipped bevel,
  // A stores the individual limestone tint. Seams wrap on both axes.
  function flagstones(){
    const n=low?384:512,data=new Uint8Array(n*n*4),h=new Float32Array(n*n);
    const rows=14,rh=n/rows,k=512/n;
    for(let row=0;row<rows;row++){
      const count=7+floor(rand()*4),step=n/count,start=(row%2*.53+rand()*.32)*step;
      let left=start;
      for(let j=0;j<count;j++){
        const right=j===count-1?n+start:start+(j+1+rand()*.41-.205)*step;
        const shade=181+rand()*40,tint=rand()*255,bevel=1.7+rand()*.78;
        const chip=rand()*4+1,corner=rand()*5+.8,breakAt=rand()<.14?.26+rand()*.43:2;
        for(let y=ceil(row*rh-.5);y<(row+1)*rh-.5;y++){
          const t=(y+.5-row*rh)*k,b=rh*k-t;
          for(let x=ceil(left-.5);x<right-.5;x++){
            const i=(x%n)+n*y,u=(x+.5-left)*k,v=(right-x-.5)*k;
            const d=min(u,v,t,b,(u+t-chip)*.72,(v+t-corner)*.72,(u+b-corner*.74)*.72,(v+b-chip)*.72);
            const crack=t<15&&abs(u-(right-left)*k*breakAt-.31*t-(y%4)*.38)<.62;
            const edge=min(1,max(0,(d+rand()*.72-.76)/bevel));
            h[i]=crack?.45:edge;
            data[4*i]=min(255,(shade+(rand()-.5)*14)*(.66+.34*edge)*(crack?.74:1));
            data[4*i+3]=tint;
          }
        }
        left=right;
      }
    }
    for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++){
      data[4*i+1]=128+93*(h[x?i-1:i+n-1]-h[x===n-1?i-n+1:i+1]);
      data[4*i+2]=128+93*(h[y?i-n:i+n*n-n]-h[y===n-1?i-n*n+n:i+n]);
    }
    const t=pixels(data,n);t.anisotropy=low?2:4;return t;
  }
  function flecks(){
    const n=128,a=new Uint8Array(n*n*4);
    for(let i=0;i<a.length;i++)a[i]=floor(rand()*256);
    return pixels(a,n);
  }

  function townPlan(){
    const c=survey(low?896:1280,stoneSpan);
    path(c,plan.wall,true);c.save();c.clip();fill(c,"#ac9780");
    // Older lanes follow garden walls. Newer coach roads are pale enough to
    // remain legible when their paving courses disappear in the overview.
    const ground={bar:"#daaa78",yard:"#b58a60",market:"#dca672",stairs:"#d7bf9a",
      hall:"#e0ccaf",clock:"#988696",works:"#ad8262",out:"#b49270"};
    for(const [x,z,rx,rz,type] of plan.squares)
      patch(c,x,z,2.46*max(rx,rz),(ground[type]||"#c4a581")+"dc");
    for(const [x,z,w,d,,,form,yaw=0] of plan.blocks){
      c.save();c.translate(x,z);c.rotate(-yaw);
      const add=1.15+(form%3||0)*.24;
      c.beginPath();c.roundRect(-w/2-add,-d/2-add,w+2*add,d+2*add,1.03);
      fill(c,"#cdb89ccb");line(c,"#705746b3",.46);line(c,"#e3c69b",.23);
      c.restore();
    }
    const routes=plan.roads.filter(a=>a.kind!=="field");
    const trim=[ [1.98,"#84674d66"],[1.24,"#756554"],[.9,"#d8b786"],[.41,"#746455"],[.13,"#a58d72"],[0,null] ];
    for(const [extra,colour] of trim){
      for(const road of routes){
        path(c,road.path);
        const lane=road.kind==="lane",upper=road.kind==="high";
        line(c,colour||(upper?"#deceb6":lane?"#c5ae91":"#e0c299"),road.width+extra*(lane?.74:1));
      }
    }
    // The ruts are deliberately interrupted at each major square.
    for(const road of routes){
      if(road.kind==="lane")continue;
      path(c,road.path);line(c,"#b38c632f",road.width*.72);line(c,"#fae8cc65",road.width*.61);
    }
    for(const [x,z,rx,rz,type] of plan.squares){
      if(type==="out")continue;
      c.save();c.translate(x,z);
      const col=ground[type]||"#dfc399",yard=type==="yard";
      c.beginPath();c.ellipse(0,0,rx,rz,0,0,tau);fill(c,col);
      line(c,"#9a795a",.79);line(c,"#f1d5a5",.42);
      c.beginPath();c.ellipse(0,0,max(1,rx-.85),max(1,rz-.85),0,0,tau);
      line(c,yard?"#694b3366":"#9572509c",.26);
      patch(c,0,0,min(rx,rz),type==="clock"?"#5e506fc9":"#f9e9c6a3");
      c.restore();
    }
    // Wall shade breaks at the six gates.
    const gates=new Set(plan.gates.map(g=>g.i));
    for(let i=0;i<plan.wall.length;i++){
      const a=plan.wall[i],b=plan.wall[(i+1)%plan.wall.length],gate=gates.has(i);
      c.beginPath();c.moveTo(...a);
      if(gate){
        const dx=b[0]-a[0],dz=b[1]-a[1],gap=6.6/Math.hypot(dx,dz);
        c.lineTo(a[0]+dx*(.5-gap),a[1]+dz*(.5-gap));
        c.moveTo(a[0]+dx*(.5+gap),a[1]+dz*(.5+gap));
      }
      c.lineTo(...b);line(c,"#50372840",10);line(c,"#392c305b",5);
    }
    // Soft foundation occlusion is painted in local house axes, including
    // rotated shopfronts. No blur filters or per-building shadow textures.
    for(const [x,z,w,d,,,form,yaw=0] of plan.blocks){
      c.save();c.translate(x,z);c.rotate(-yaw);
      c.beginPath();c.roundRect(-w/2,-d/2,w,d,.55);
      fill(c,"#534039");line(c,"#51383133",3.35);line(c,"#482b2d53",1.85);line(c,"#27172e94",.69);
      if(w>5){
        const dx=(rand()-.5)*w;
        patch(c,dx,d/2,2.1,"#75462d61");
        patch(c,dx-.66,d/2+.85,.91,"#ecb45b52");
      }
      c.restore();
    }
    c.restore();
    return ink(c,true);
  }

  // A linear mask stores road wear and the direction/type of planted fields.
  // Crop rows are evaluated at metre scale, independent of the map resolution.
  function countryPlan(){
    const c=survey(low?1152:1664,ruralSpan),outer=plan.roads.filter(a=>a.kind==="field"||a.kind==="trade");
    c.fillStyle="#000000";c.fillRect(-ruralSpan/2,-ruralSpan/2,ruralSpan,ruralSpan);
    // Canopy shade and roots use the same survey as collisions. Stamp once
    // into the empty green channel before placing the fields and the roads.
    const shade=sheet(32);
    patch(shade,16,16,16,"#00ff00ff");
    api.eachPlant((x,z,r,type)=>{
      const reach=r*(type==="pine"?.4:type==="rock"?1.04:.71);
      c.drawImage(shade.canvas,x-reach,z-reach,reach*2,reach*2);
    });
    for(const [x,z,w,d,yaw] of plan.fields){
      const axis=Math.round(128+yaw*145);
      c.save();c.translate(x,z);c.rotate(-yaw);
      c.fillStyle="rgb(52 0 0)";c.fillRect(-w/2-2,-d/2-2,w+4,d+4);
      const plots=3+floor(rand()*3);
      for(let j=0;j<plots;j++){
        const X=w*(j/plots-.5),W=w/plots;
        const type=[230,183,122,68][(j+floor(rand()*3))%4];
        c.fillStyle="rgb(0 "+axis+" "+type+")";
        c.fillRect(X+.67,-d/2,W-1.25,d);
        for(let k=0;k<5;k++){
          c.fillStyle="rgba(0,"+axis+","+(type-44)+",.36)";
          c.fillRect(X+1+rand()*(W-3),-d/2,1.55,d);
        }
      }
      c.restore();
    }
    // A cart leaves two polished strips with a darker ridge down the middle.
    for(const [extra,tint] of [[3.1,"#100000"],[1.1,"#470000"],[0,"#940000"],[-1.32,"#cd0000"],[-2.6,"#b90000"]]){
      for(const road of outer){
        path(c,road.path);line(c,tint,max(.36,road.width+extra));
      }
    }
    // Wheel tracks are always the same gauge on narrow and wide roads.
    for(const [width,tint] of [[3.3,"#eaff00"],[2.1,"#af0000"]]){
      for(const road of outer){
        path(c,road.path);line(c,tint,width);
      }
    }
    for(const {x,z} of plan.gates){
      c.beginPath();c.arc(x,z,6.2,0,tau);fill(c,"#d60000");
    }
    for(const [x,z] of plan.places){
      patch(c,x,z,15,"#a30000da");patch(c,x,z,8,"#ee000094");
    }
    return ink(c);
  }

  // Inlaid stone, inset brass and glazed tesserae. These four details share
  // a small local atlas so the centre of a plaza stays sharp at walk height.
  const squares=["bar","market","clock","hall"].map((kind,i)=>{
    const q=plan.squares.find(a=>a[4]===kind);
    if(i===0)return new T.Vector3(...plan.camp,3.87);
    if(!q)return new T.Vector3(900,900,1);
    return new T.Vector3(q[0],q[1],min(q[2],q[3])*(i===2?.83:.72));
  });
  function mosaics(){
    const n=low?384:512,c=sheet(2*n);
    for(let i=0;i<4;i++){
      const clock=i===2,market=i===1,count=clock?12:market?7:8;
      const base=clock?"#4a4357":market?"#7f5237":"#344e53",rim="#eed093";
      c.save();c.translate((.5+i%2)*n,(.5+floor(i/2))*n);c.scale(n/2,n/2);
      c.lineJoin="round";
      function sector(a,b,r,R,col){
        c.beginPath();c.arc(0,0,R,a,b);c.arc(0,0,r,b,a,true);c.closePath();fill(c,col);
      }
      ring(c,.917,.114,"#51392b7d");
      for(let j=0;j<count*6;j++){
        const a=tau*j/(count*6),b=tau*(j+1)/(count*6);
        sector(a+.004,b-.004,.869,.966,["#e3c796","#dfc79e","#dfbc85","#d1b48c"][floor(rand()*4)]);
      }
      ring(c,.962,.008,"#ffdfa9");ring(c,.84,.074,base);
      ring(c,.862,.007,rim);ring(c,.818,.011,"#ba8851");
      ring(c,.726,.144,clock?"#37274799":"#e6d0a373");
      ring(c,.658,.021,base);ring(c,.645,.009,rim);
      for(let j=0;j<count;j++){
        c.save();c.rotate(tau*j/count);
        path(c,[[0,-.944],[.033,-.858],[0,-.779],[-.033,-.858]],true);fill(c,rim);line(c,base,.009);
        if(clock){
          path(c,[[0,-.805],[0,-.689]]);line(c,rim,.031);
          for(let k=1;k<=4;k++){
            c.rotate(tau/60);path(c,[[0,-.805],[0,-.759]]);line(c,"#d2ba84",.013);
          }
        }else{
          const shade=market?["#a75d40","#497373","#b57a37","#6c788b","#985b62","#697950","#5c566c"][j]:base;
          path(c,[[0,-.785],[.082,-.733],[0,-.679],[-.082,-.733]],true);fill(c,shade);line(c,"#f0d29b",.011);
        }
        c.restore();
      }
      if(clock){
        for(let j=0;j<13;j++){
          c.rotate(tau/13);
          c.beginPath();c.moveTo(0,0);
          for(let k=1;k<10;k++)c.lineTo(.095*(rand()-.5),k*.062);
          line(c,"#34243d",.021);line(c,"#cb91e3",.008);
        }
        ring(c,.24,.017,"#97749d");
      }else{
        ring(c,.461,.018,base);ring(c,.442,.008,rim);
        for(let j=0;j<count;j++){
          const L=!market&&j%2?.404:.591;
          c.rotate(tau/count);
          path(c,[[0,-L],[.09,-.116],[0,0],[-.09,-.116]],true);fill(c,base);line(c,"#62462d",.009);
          path(c,[[0,-L],[.09,-.116],[0,0]],true);fill(c,"#d8a353");
        }
        c.beginPath();c.arc(0,0,.148,0,tau);fill(c,base);line(c,rim,.013);
        ring(c,.089,.013,rim);
      }
      c.restore();
    }
    const t=ink(c,true);t.anisotropy=low?2:4;return t;
  }
  const overview={value:0};
  const textures={cityInk:townPlan(),countyInk:countryPlan(),stoneRelief:flagstones(),
    groundFleck:flecks(),guildInlay:mosaics()};
  const material=new T.MeshStandardMaterial({roughness:.9,metalness:.012});
  material.onBeforeCompile=shader=>{
    for(const key in textures)shader.uniforms[key]={value:textures[key]};
    shader.uniforms.insets={value:squares};
    shader.uniforms.surveyMode=overview;
    shader.vertexShader="varying vec4 landPoint;\n"+shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nlandPoint=vec4(position.xz,position.y,normal.y);");
    shader.fragmentShader=`
      varying vec4 landPoint;
      uniform sampler2D cityInk,countyInk,stoneRelief,groundFleck,guildInlay;
      uniform vec3 insets[4];
      uniform float surveyMode;
    `+shader.fragmentShader.replace("#include <map_fragment>",`
      vec2 p=landPoint.xy;
      vec4 districts=texture2D(cityInk,p/${stoneSpan}.0+.5);
      vec4 broad=texture2D(groundFleck,p*.00056);
      vec4 dust=texture2D(groundFleck,p*.0048);
      vec4 grain=texture2D(groundFleck,p*.092);
      vec4 mica=texture2D(groundFleck,p*.31);
      vec2 relief=vec2(0.);
      vec3 limestone=vec3(0.),soil=vec3(0.);
      if(districts.a>.002){
        vec2 q=p+.025*(grain.xy-.5)+.04*(dust.xy-.5);
        vec4 slabs=texture2D(stoneRelief,q*.113);
        vec4 sets=texture2D(stoneRelief,vec2(q.y,-q.x)*.181);
        float streets=smoothstep(.405,.665,districts.r);
        vec4 stone=mix(sets,slabs,streets);
        relief=mix(vec2(.5-sets.b,sets.g-.5),slabs.gb-.5,streets)*.67;
        vec3 facing=districts.rgb;
        for(int i=0;i<4;i++){
          vec2 dial=(p-insets[i].xy)/insets[i].z;
          if(max(abs(dial.x),abs(dial.y))<1.){
            vec2 tile=vec2(mod(float(i),2.),floor(float(i)*.5));
            vec4 metal=texture2D(guildInlay,(dial*.5+.5+tile)*.5);
            facing=mix(facing,metal.rgb,metal.a*.91);
            relief*=1.-metal.a*.68;
          }
        }
        float tint=stone.a-.5;
        float colour=1.+1.19*(stone.r-.78)+.124*(broad.r-.5)+.12*(dust.g-.5)+.132*(grain.b-.5)+.15*(mica.b-.5);
        limestone=facing*vec3(1.+.099*tint,1.+.046*tint,1.-.077*tint)*colour;
        limestone*=1.+surveyMode*(streets*.24-.052);
      }
      if(districts.a<.998){
        vec2 verge=p+(broad.xy-.5)*1.2+.57*(dust.xy-.5)+.26*(grain.yz-.5);
        vec4 useOfLand=texture2D(countyInk,verge/${ruralSpan}.0+.5);
        vec4 gravel=texture2D(groundFleck,p*.032);
        float noiseEdge=.31*(grain.z-.5)+.28*(gravel.a-.5)+.18*(dust.x-.5);
        float wear=smoothstep(.12,.745,useOfLand.r+noiseEdge);
        float tracks=useOfLand.g*smoothstep(.46,.758,useOfLand.r);
        float roots=useOfLand.g*(1.-smoothstep(.0,.25,useOfLand.r+useOfLand.b*4.));
        float reach=length(p/vec2(450.,375.));
        wear*=1.-smoothstep(.847,.939,reach+.06*(dust.z-.5));
        float meadow=.58*broad.g+.29*dust.r+.13*grain.x;
        vec4 region=texture2D(groundFleck,p*.000091+.37);
        float stands=smoothstep(.28,.72,.65*region.g+.35*broad.r+.14*grain.x-.07);
        float cool=smoothstep(52.,276.,-p.y+71.*(region.a-.5));
        float lush=clamp(stands*.52+.56*cool+.19*(broad.g-.5),0.,1.);
        vec3 straw=mix(vec3(.133,.174,.048),vec3(.565,.366,.106),smoothstep(.215,.688,meadow));
        straw=mix(straw,vec3(.742,.493,.176),smoothstep(.483,.831,.57*broad.b+.43*dust.b)*.84);
        straw=mix(straw,mix(vec3(.087,.156,.084),vec3(.329,.378,.124),meadow),lush);
        float upland=smoothstep(.79,1.24,length(p/vec2(450.,375.))+.12*(region.g-.5));
        float rock=smoothstep(.054,.255,(1.-landPoint.w)+.064*(dust.b-.43)+upland*(.089+.185*region.a));
        vec3 granite=mix(vec3(.146,.146,.124),vec3(.405,.357,.287),.72*region.r+.28*grain.r);
        straw=mix(straw,granite*(.73+.53*grain.r),rock);
        straw*=1.-upland*(.22+.24*stands);
        straw=mix(straw,vec3(.565,.442,.279),1.-smoothstep(-1.1,1.1,landPoint.z));
        float soilInk=.95+.39*(grain.g-.5)+.33*(mica.r-.5)+.13*(dust.a-.5)+.25*(gravel.g-.5);
        float grass=smoothstep(.355,.639,gravel.b*.61+.39*grain.a);
        straw*=mix(vec3(.725,.79,.62),vec3(1.132,1.09,1.02),grass);
        straw*=1.-.68*roots;
        float chips=smoothstep(.655,.844,.62*gravel.r+.38*grain.b);
        straw=mix(straw,vec3(.755,.526,.221),chips*.516);
        if(useOfLand.b>.05){
          float theta=(useOfLand.g*255.-128.)/145.;
          float furrow=dot(p,vec2(cos(theta),-sin(theta)))*1.54+.11*grain.g;
          float rows=cos(6.2831853*furrow)*(1.-smoothstep(.12,.59,fwidth(furrow)));
          vec3 harvest=mix(vec3(.268,.105,.037),vec3(.82,.504,.116),smoothstep(.25,.87,useOfLand.b));
          harvest=mix(harvest,vec3(.218,.238,.063),.91*(1.-smoothstep(.017,.17,abs(useOfLand.b-.47))));
          straw=mix(straw,harvest*(1.+.27*rows),smoothstep(.05,.21,useOfLand.b));
        }
        vec3 earth=mix(vec3(.44,.221,.073),vec3(.93,.64,.326),useOfLand.r);
        earth*=.98+.18*(dust.g-.5)+.13*(mica.g-.5)+.14*surveyMode;
        earth*=1.-tracks*(.629-.21*gravel.a)-.127*grass;
        earth=mix(earth,vec3(.367,.241,.134),chips*.738);
        soil=mix(straw,earth,wear)*soilInk;
        relief+=(vec2(grain.z,mica.a)-.5)*(.24-.107*wear)+(gravel.ab-.5)*.183;
      }
      diffuseColor.rgb=mix(soil,limestone,districts.a);
    `).replace("#include <normal_fragment_maps>",`
      #include <normal_fragment_maps>
      normal=normalize(normal+mat3(viewMatrix)*vec3(relief.x,0.,relief.y));
    `);
    api.room?.clip(shader);
  };

  // A mitered pair of pavement edges follows each street. The short ashlar
  // courses stop at crossings and squares, including oblique carriageways.
  const edging=[],verges=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.91});
  if(api.room)verges.onBeforeCompile=api.room.clip;
  const masonryColours=["#cfb696","#dabf95","#bca88f","#c4a788","#ecce99","#927e67","#795e48","#46413e","#ddc295"]
    .map(s=>new T.Color(s));
  function edge(a,b,nx,nz,type){
    const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
    const pieces=max(1,Math.round(len/.94));
    edging.push({a,b,nx,nz,type,pieces,dx:dx/pieces,dz:dz/pieces,
      left:min(a[0],b[0]),right:max(a[0],b[0]),back:min(a[1],b[1]),front:max(a[1],b[1])});
  }
  for(const {path:pts,width,kind} of plan.roads){
    if(kind==="field")continue;
    const norms=[];
    for(let j=1;j<pts.length;j++){
      const dx=pts[j][0]-pts[j-1][0],dz=pts[j][1]-pts[j-1][1],n=Math.hypot(dx,dz);
      norms.push([-dz/n,dx/n]);
    }
    for(const side of [-1,1]){
      let last;
      for(let j=0;j<pts.length;j++){
        const [x,z]=pts[j],[u,v]=norms[j-1]||norms[0],[U,V]=norms[j]||norms.at(-1);
        const k=side*width*.5/max(.58,1+u*U+v*V);
        const next=[x+(u+U)*k,z+(v+V)*k];
        if(last&&plan.inside((last[0]+next[0])*.5,(last[1]+next[1])*.5))
          edge(last,next,u*side,v*side,kind);
        last=next;
      }
    }
  }
  const plazas=plan.squares.filter(q=>q[4]!=="out");
  for(const [x,z,a,b] of plazas){
    const at=t=>[x+cos(t)*a,z+sin(t)*b];
    const steps=Math.round(PI*(a+b)/1.83);
    for(let j=0;j<steps;j++){
      const s=tau*j/steps,t=tau*(j+1)/steps;
      const u=cos((s+t)*.5)/a,v=sin((s+t)*.5)/b,n=Math.hypot(u,v);
      edge(at(s),at(t),u/n,v/n,"square");
    }
  }
  function kerbs(x0,z0,span){
    const pos=[],rgb=[],idx=[],rng=api.random(137*x0+101*z0+425);
    for(const e of edging){
      if(e.left>=x0+span||e.right<x0||e.back>=z0+span||e.front<z0)continue;
      const {a,nx,nz,dx,dz,type}=e;
      const slope=type==="square"?.32:.095;
      for(let i=0;i<e.pieces;i++){
        const x=a[0]+(i+.5)*dx,z=a[1]+(i+.5)*dz;
        if(x<x0||x>=x0+span||z<z0||z>=z0+span)continue;
        if(plan.distance(x+nx*.24,z+nz*.24)<slope)continue;
        if(type!=="square"&&plazas.some(([u,v,w,d])=>((x-u)/(w+.11))**2+((z-v)/(d+.11))**2<1))continue;
        const u=x-dx*.49,v=z-dz*.49,U=x+dx*.49,V=z+dz*.49;
        const y=plan.height(u,v),Y=plan.height(U,V);
        const lean=plan.height(x+nx*.5,z+nz*.5)-plan.height(x-nx*.5,z-nz*.5);
        function strip(t,b,h,H,tone){
          const n=pos.length/3,{r,g,b:blue}=masonryColours[tone];
          pos.push(u+t*nx,y+h+t*lean,v+t*nz,U+t*nx,Y+h+t*lean,V+t*nz,
            U+b*nx,Y+H+b*lean,V+b*nz,u+b*nx,y+H+b*lean,v+b*nz);
          for(let j=0;j<4;j++)rgb.push(r,g,blue);
          idx.push(n,n+1,n+2,n,n+2,n+3);
        }
        const course=floor(rng()*4),level=.048+.018*rng();
        const drain=type!=="square"&&i%16===8;
        strip(-.241,.07,.003,.003,drain?7:5);
        strip(.06,.112,.006,level,6);
        strip(.112,.16,level,level+.009,4);
        strip(.16,.421,level+.009,level,course);
        strip(.421,.452,level,0,5);
        if(drain)for(let j=0;j<5;j++)strip(j*.057-.205,j*.057-.19,.014,.014,8);
      }
    }
    if(!idx.length)return;
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
    g.setAttribute("color",new T.Float32BufferAttribute(rgb,3));
    g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
    const mesh=new T.Mesh(g,verges);
    mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;
    return mesh;
  }

  // Neighbouring patches use identical height samples, including one guard
  // row for normals. Streets and the three stair landings meet on whole metres.
  const college=globalThis.GrandeWorld?.get("plorant");
  const north=globalThis.GrandeWorld?.get("north-ebisdo");
  const chartData=typeof Coast!=="undefined"?Coast:null;
  const port=chartData?.byId?.get("port");
  const pass=college&&chartData?.bridges?.find(b=>b.to===college.id);
  function blend(t){const f=max(0,min(1,t));return f*f*(3-2*f);}
  function surface(x0,z0,cols,rows,step,atlas=false){
    const g=new T.BufferGeometry(),width=cols+1,total=width*(rows+1);
    // Cover coarse atlas triangles whose corners lie outside the rail.
    const apron=atlas?step:0;
    const pos=new Float32Array(total*3),normal=new Float32Array(total*3);
    const idx=new Uint16Array(cols*rows*6),stride=width+2;
    const y=new Float32Array((rows+3)*stride);
    for(let j=-1,k=0;j<=rows+1;j++)for(let i=-1;i<=cols+1;i++,k++)
    {
      const x=x0+step*i,z=z0+step*j;
      let level=plan.height(x,z)-.016;
      // Recess covered terrain only. The walking surface remains flush.
      if(globalThis.MeridianCourt?.paved(x,z))level-=.14;
      if(college&&x< -350&&z>80){
        // Excavate a bed beneath the neighbouring plateau, including its
        // sunken mine. Only the non-walkable fringe of the valley overlaps.
        const dx=x+Grande.guildX-college.x,dz=z-college.z;
        const d=Math.hypot(dx/college.rx,dz/college.rz);
        level-=(level+4)*blend((1.16-d)/.14);
      }
      // The northern quay has square shoulders. Match the rounded inlet
      // used by the frontier survey, beyond the playable guild hills.
      if(north&&x>350&&z< -104){
        const d=((x+Grande.guildX-north.x)/north.rx)**4+((z-north.z)/north.rz)**4;
        level-=(level+5)*blend((2.15-d)/.55);
      }
      if(port&&x>403&&z>35){
        // Keep the headland behind the causeway; slope the far shore away
        // from the south island instead of raising a wall along its beach.
        const d=chartData.norm(port,x+Grande.guildX,z);
        const edge=202-46*blend((x-445)/22);
        const bay=blend((x-403)/(46+6*sin(z*.06)+3*cos(z*.22)))*blend((z-edge)/26);
        level-=(level+5)*max(bay,blend((1.13-d)/.075));
      }
      // The western road crosses a side slope. Cut only the high bank
      // under the stone deck, interpolating its surveyed grade at each post.
      if(pass&&x+Grande.guildX>pass.lowX-apron&&x+Grande.guildX<pass.highX+apron&&z>pass.lowZ-apron&&z<pass.highZ+apron){
        const u=x+Grande.guildX-pass.a[0],v=z-pass.a[1],dx=pass.b[0]-pass.a[0],dz=pass.b[1]-pass.a[1];
        const t=max(0,min(1,(u*dx+v*dz)/(dx*dx+dz*dz)));
        const shoulder=Math.hypot(u-dx*t,v-dz*t)-pass.width*.5;
        level-=max(0,level-chartData.deckHeight(pass,t)+.18+.03*apron)*blend((2.1+apron-shoulder)/1.8);
      }
      // Let the outer headlands dip below the tide before the mesh ends.
      if(atlas&&college&&(abs(z)>330||x< -846)){
        const gap=max(0,abs(z)-330);
        const turn=max(0,x-414+gap*.53),west=max(0,-x-846);
        const front=Math.hypot(turn*1.8+west*2,gap);
        const weather=68*sin(x*.012+z*.008)+36*sin(x*.031-z*.017)+21*sin(x*.047+z*.033);
        const fade=max(0,min(1,(front+weather-415)/50));
        level-=(level+6)*fade*fade*(3-2*fade);
      }
      if(x>445){
        // The inland plateau reaches the South Ebisdo causeway. Only its
        // eastern margin drops into coastal water, beyond the walkable edge.
        const reach=(z-142)/53;
        const rim=488+19*sin(z*.036+.6)+8*cos(z*.079)+4*sin(z*.16)+61*Math.exp(-reach*reach);
        const fade=max(0,min(1,(x-rim+23)/30));
        level-=(level+5)*fade*fade*(3-2*fade);
      }
      y[k]=level;
    }
    let index=0;
    for(let j=0,n=0;j<=rows;j++)for(let i=0;i<=cols;i++,n++){
      const k=(j+1)*stride+i+1;
      pos[n*3]=x0+step*i;pos[n*3+1]=y[k];pos[n*3+2]=z0+step*j;
      const dx=y[k-1]-y[k+1],dz=y[k-stride]-y[k+stride],dy=2*step;
      const inv=1/Math.sqrt(dx*dx+dz*dz+dy*dy);
      normal[n*3]=dx*inv;normal[n*3+1]=dy*inv;normal[n*3+2]=dz*inv;
      if(i&&j){
        idx[index++]=n-width-1;idx[index++]=n-1;idx[index++]=n;
        idx[index++]=n-width-1;idx[index++]=n;idx[index++]=n-width;
      }
    }
    g.setAttribute("position",new T.BufferAttribute(pos,3));
    g.setAttribute("normal",new T.BufferAttribute(normal,3));
    g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingSphere();
    const mesh=new T.Mesh(g,material);
    mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;
    return mesh;
  }
  // A thin band of sea haze hides the last water samples as well as the
  // far side of the hills. The playable plateau and its roads stay clear.
  function horizon(){
    const g=new T.PlaneGeometry(3600,2220,40,40),p=g.attributes.position;
    const color=new Uint8Array(p.count*4).fill(255);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=-p.getY(i);
      const fold=32*sin(.012*x+z*.007)+24*cos(x*.022-z*.013);
      const rx=max(0,-x-748,x-1150)*2.35;
      const rim=Math.hypot(rx,z)+fold;
      const a=max(0,min(1,(rim-445)/355));
      color[4*i+3]=Math.round(255*a*a*(3-2*a));
    }
    g.setAttribute("color",new T.BufferAttribute(color,4,true));
    const haze=new T.Mesh(g,new T.MeshBasicMaterial({color:0x275762,vertexColors:true,transparent:true,depthWrite:false}));
    haze.position.set(0,46,46*652.5/975);haze.rotation.x=-PI/2;
    haze.renderOrder=1;
    return haze;
  }
  const tiles=new Map(),span=36,close=new T.Group();
  let chart,previous;
  root.add(close);
  return (x,z,halfX,halfZ,atlas,time)=>{
    close.visible=!atlas;overview.value=atlas?1:0;
    if(atlas&&!chart){
      // Leave room east of the caravan approach for the other chapter.
      chart=surface(-1168,-928,220,232,8,true);root.add(chart);
      if(college)chart.add(horizon());
    }
    if(chart)chart.visible=atlas;
    if(atlas)return;
    const a=floor((x-halfX-9)/span),b=min(15,floor((x+halfX+9)/span));
    const c=floor((z-halfZ-12)/span),d=floor((z+halfZ+12)/span);
    const key=a+128*b+16384*c+2097152*d;
    if(key===previous)return;
    previous=key;
    for(const mesh of tiles.values())mesh.visible=false;
    for(let i=a;i<=b;i++)for(let j=c;j<=d;j++){
      const id=i*256+j;
      let mesh=tiles.get(id);
      if(!mesh){
        mesh=surface(i*span,j*span,span,span,1);
        const curb=kerbs(i*span,j*span,span);if(curb)mesh.add(curb);
        tiles.set(id,mesh);close.add(mesh);
      }
      mesh.visible=true;
    }
    if(tiles.size>72)for(const [id,mesh] of tiles){
      if(!mesh.visible){
        close.remove(mesh);tiles.delete(id);mesh.traverse(node=>node.geometry.dispose());
        if(tiles.size<=48)break;
      }
    }
  };
}
