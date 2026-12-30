"use strict";
// Late afternoon on the same terrain. World placement and collision are shared
// with the original coast. The grove, grass and leaf litter use vertex colour.
const AutumnCoast=(()=>{
  const {cos,sin,PI,sqrt}=Math, tau=2*PI;
  // Both meshes use the same world-space brush, tint and lighting on
  // the overlap. The port mesh can cross its survey by several metres.
  function westernBank(s,meadow=false){
    // Follow the native port outline on the western apron. Evaluate the
    // same angular interpolation as chart.radius once per bank vertex.
    const port=typeof Coast!=="undefined"&&Coast.byId?.get?.("port");
    const state="varying vec2 portJoin;\n";
    const bank=port?.shore?`
      if(position.x< -300.&&position.z>125.&&position.z<295.){
        vec2 q=(position.xz-vec2(${port.x.toFixed(3)},${port.z.toFixed(3)}))/vec2(${port.rx.toFixed(3)},${port.rz.toFixed(3)});
        float a=atan(q.y,q.x);
        const int n=${port.shore.length};
        const float radii[n]=float[n](${port.shore.map(r=>r.toFixed(5)).join(",")});
        float u=fract(a/6.28318531+1.)*float(n);
        int k=int(u)%n;
        float r=mix(radii[k],radii[(k+1)%n],smoothstep(0.,1.,fract(u)));
        r+=.025*sin(7.*a+${port.seed.toFixed(1)})+.017*sin(13.*a+${port.seed.toFixed(1)});
        portJoin.x=(length(q)-r)*200.;
        portJoin.y=smoothstep(130.,151.,position.z)*(1.-smoothstep(258.,280.,position.z))
          *(1.-smoothstep(-325.,-302.,position.x))*smoothstep(-.28,.28,position.y);
      }
    `:"";
    s.vertexShader=state+s.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\n portJoin=vec2(100.,0.);"+bank);
    s.fragmentShader=state+`
      float portCover(float brush){
        return portJoin.y*(1.-smoothstep(3.,15.,abs(portJoin.x)+4.*(brush-.5)));
      }
      vec3 portGrass(float br,float large,float dust){
        float mixGrass=smoothstep(.31,.79,large*.75+br*.2+dust*.05);
        vec3 green=mix(vec3(.026,.152,.137),vec3(.54,.44,.156),mixGrass);
        return mix(green,vec3(.36,.361,.155),.28)*(.74+.32*br+.18*dust);
      }
    `+s.fragmentShader.replace("#include <normal_fragment_maps>",
      // CoastFinish adds the port's own tint and micro-relief during
      // roughness and normal mapping. Blend after both of those passes.
      "#include <normal_fragment_maps>\n"+(meadow?
        "if(portBlend>0.)diffuseColor.rgb=mix(diffuseColor.rgb,portGrass(br,large,dust),portBlend);\n":"")+
      "if(portBlend>0.)normal=normalize(mix(normal,viewMatrix[1].xyz,portBlend));");
  }
  function paint(T,grass,trail){
    trail.westernBank=westernBank;
    // Broad broken strokes, with a second scale of dry-brush marks in the same
    // single-channel value map. Repeat the edges so the tile does not show.
    const canvas=document.createElement("canvas"),size=512;
    canvas.width=canvas.height=size;
    const c=canvas.getContext("2d"), r=CoastArt.rng(9045);
    c.fillStyle="#818181";c.fillRect(0,0,size,size);
    for(const [count,length,height,opacity] of [[480,95,43,.28],[2700,36,12,.14],[13400,12,4,.13],[21000,4,2,.2]]){
      for(let j=0;j<count;j++){
        const x=r()*size,y=r()*size,w=(.28+r()*.72)*length,h=(.2+r()*.8)*height;
        const rotation=sin(x*tau/size)*.33+cos(y*tau/size)*.43+.38*(r()-.5);
        c.globalAlpha=opacity*(r()*.72+.28);
        c.fillStyle=r()<.5?"#151515":"#fafafa";
        for(const u of [x,x<size/2?x+size:x-size])for(const v of [y,y<size/2?y+size:y-size]){
          if(u < -w-h || v < -h-w || u>size+w+h || v>size+w+h)continue;
          c.beginPath();c.ellipse(u,v,w,h,rotation,0,tau);c.fill();
        }
      }
    }
    const brush=new T.CanvasTexture(canvas);brush.wrapS=brush.wrapT=T.RepeatWrapping;
    brush.anisotropy=2;
    for(const mat of [grass,trail]) {
      mat.map=brush;
      mat.customProgramCacheKey=()=>mat===grass?"autumn-meadow":"autumn-road";
      mat.onBeforeCompile=s=>{
        if(mat===grass)westernBank(s,true);
        // Vertex colour still carries shore, rock, meadow and road edges.
        s.fragmentShader=s.fragmentShader.replace("#include <color_fragment>",mat===grass?`
          float br=diffuseColor.r;
          float large=texture2D(map,vMapUv*.27).r;
          float dust=texture2D(map,vMapUv*2.8).r;
          float wash=smoothstep(.31,.79,large*.75+br*.2+dust*.05);
          vec3 grassTint=mix(vec3(.026,.152,.137),vec3(.54,.44,.156),wash);
          vec3 moss=mix(grassTint, vColor.rgb*vec3(1.15,.99,1.1),.28);
          diffuseColor.rgb=mix(moss,vec3(.51,.33,.174),smoothstep(.78,1.45,vColor.r/max(.01,vColor.g))*.68)
            *(.74+.32*br+.18*dust);
          float portBlend=portCover(br);`:`
          vec3 worn=vColor.rgb*vec3(1.04,1.01,1.09);
          diffuseColor.rgb=worn*(.69+diffuseColor.r*.55);
        `);
      };
    }
  }
  function geometry(T){
    const position=[],normal=[],color=[],index=[],uv=[];
    const vertex=(x,y,z,n,tint,f=1,u=.5,v=.5)=>{
      uv.push(u,v);
      position.push(x,y,z);normal.push(...n);
      color.push(tint.r*f,tint.g*f,tint.b*f);
      return position.length/3-1;
    };
    const face=(...i)=>index.push(...i);
    function build(){
      const g=new T.BufferGeometry();
      for(const [name,data] of Object.entries({position,normal,color}))g.setAttribute(name,new T.Float32BufferAttribute(data,3));
      g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
      g.setIndex(index);g.computeBoundingSphere();return g;
    }
    return {vertex,face,build};
  }

  // One connected trunk and boughs, with scalloped volumes surrounded by
  // individual leaf sprays. A single instance batch includes timber and leaves.
  function tree(T,evergreen){
    const {vertex,face,build}=geometry(T),r=CoastArt.rng(evergreen?782:4023);
    const bark=new T.Color(evergreen?"#655044":"#684737");
    function branch(a,b,ra,rb){
      const axis=b.clone().sub(a).normalize();
      const side=axis.clone().cross(new T.Vector3(0,0,1)).normalize();
      const up=axis.clone().cross(side), sides=7;
      let first;
      for(let part=0;part<2;part++)for(let i=0;i<sides;i++){
        const angle=i*tau/sides, n=side.clone().multiplyScalar(cos(angle)).addScaledVector(up,sin(angle));
        const q=(part?b:a).clone().addScaledVector(n,part?rb:ra);
        const k=vertex(q.x,q.y,q.z,n.toArray(),bark,.75+.3*r());
        if(!i && !part)first=k;
      }
      for(let i=0;i<sides;i++){
        const k=first+i,j=first+(i+1)%sides;
        face(k,j,k+sides,j,j+sides,k+sides);
      }
    }
    function crown(c,w,h,tint){
      // Each spray bends out from its twig, with the brightest tips at the top.
      for(let i=0;i<32;i++){
        const a=i*2.4+r()*.36,b=r()*1.92-.75;
        const reach=w*(.32+r()*.61)*cos(b),y=c.y+sin(b)*h;
        const nx=cos(a),nz=sin(a),x=c.x+nx*reach,z=c.z+nz*reach;
        const size=w*(.25+r()*.23), rise=(r()-.5)*.46+(evergreen?-.23:.18);
        const n=[nx*.46,.85,nz*.46];
        const shade=(.85+.31*sin(b)+.33*r()),slant=(r()-.5)*1.32;
        const corner=(u,v)=>{
          const d=(v-.5)*size*1.94,e=(u-.5)*size*1.7;
          return vertex(x+d*nx+e*nz,y+rise*(v-.5)+e*slant,z+d*nz-e*nx,n,tint,shade*(.68+v*.52),u,v);
        };
        const k=corner(0,0);corner(1,0);corner(1,1);corner(0,1);
        face(k,k+3,k+2,k,k+2,k+1);
      }
    }
    const v=(x,y,z)=>new T.Vector3(x,y,z);
    const trunk=[v(0,-.24,0),v(.12,1.2,.06),v(-.05,2.18,.13),v(.12,3.05,.04),v(0,evergreen?4.9:3.92,0)];
    for(let j=1;j<trunk.length;j++)branch(trunk[j-1],trunk[j],.29-j*.047,.238-j*.046);
    const count=evergreen?20:19;
    const hues=evergreen?["#35685c","#44816e","#5a9274","#9fab6a"]:["#ad502c","#c8602f","#ed8538","#efac40","#ffcf61"];
    for(let j=0;j<count;j++){
      const k=j/(count-1),theta=j*2.4+r()*.42;
      const y=evergreen?1.62+k*3.79:2.30+k*2.57+.34*sin(theta);
      const spread=evergreen?(1-k)*(1+r()*.45)+.08:sqrt(1-k)*(1.1+r()*.91);
      const end=v(cos(theta)*spread+k*k*.45,y,sin(theta)*spread);
      const start=trunk[evergreen?Math.min(3,Math.floor(k*3)+1):k<.4?1:2];
      const bend=v(end.x*.61,y-(evergreen?.03:.51),end.z*.64);
      branch(start,bend,.12-.05*k,.052);
      branch(bend,end,.056,.011);
      const tone=new T.Color(hues[Math.min(hues.length-1,Math.floor((k*.43+r()*.57)*hues.length))]);
      const size=evergreen?1.01-k*.52:.78+.43*r();
      crown(end,size,evergreen?.33+.12*r():.43+.31*r(),tone);
    }
    // A small cutout makes the edges read as many small leaves instead of
    // individual large polygons. The solid centre also serves the timber UV.
    const canvas=document.createElement("canvas");canvas.width=canvas.height=128;
    const pen=canvas.getContext("2d");
    for(let j=0;j<82;j++){
      const angle=j*2.4, d=sqrt(r())*53;
      const x=64+cos(angle)*d,y=64+sin(angle)*d*.83;
      const grey=165+Math.floor(r()*86);
      pen.fillStyle="rgb("+[grey,grey,grey]+")";
      pen.beginPath();pen.ellipse(x,y,evergreen?4:6,9+r()*9,angle+r()*.88,0,tau);pen.fill();
    }
    pen.fillStyle="white";pen.fillRect(57,57,14,14);
    const mask=new T.CanvasTexture(canvas);
    const mat=new T.MeshLambertMaterial({map:mask,alphaTest:.46,side:T.FrontSide,shadowSide:T.DoubleSide,vertexColors:true});
    const mesh=new T.Mesh(build(),mat);mesh.updateMatrixWorld();
    return {root:mesh,meshes:[mesh],clips:[]};
  }
  function dress(T,templates) {
    templates.set("shoreOak",tree(T,false));
    templates.set("shoreFir",tree(T,true));
    const seen=new Set();
    for(const key of ["chartHouse","tideLight","sailShop"])for(const {material:m} of templates.get(key).meshes){
      if(seen.has(m))continue;
      seen.add(m);
      const role=m.name.split(" / ")[1];
      if(role==="Slate"){m.color.set("#94bdd2");m.emissive.set("#132738");}
      if(role==="Lime"){m.color.set("#ffedc6");m.emissive.set("#312218");}
      if(role==="Copper"){m.color.set("#61b0aa");m.emissive.set("#103137");}
      if(role==="Pane"){m.emissive.set("#dc8e48");m.emissiveIntensity=.76;}
    }
  }
  function plant(T,scene,landscape,surfaceAt,fieldWind){
    const r=CoastArt.rng(2721),tiles=new Map();
    const tile=(x,z)=>{
      const a=Math.floor(x/14),b=Math.floor(z/14),index=a*1024+b;
      if(!tiles.has(index))tiles.set(index,{x:a*14+7,z:b*14+7,patches:[],mesh:null});
      return tiles.get(index);
    };
    const straw=["#ffdfa0","#ebbd61","#e9c558","#adc05e","#90a94b"].map(v=>new T.Color(v));
    const litter=["#d4682d","#fbb534","#f8d05d","#ae531b"].map(v=>new T.Color(v));
    // Reserve the same five random draws for each leaf or blade in the
    // original world order. Off-screen tiles keep only scatter parameters,
    // not vertex arrays. Zooming or visiting a new tile cannot change a seed.
    const up=[0,1,0],port=Coast.byId.get("port"),leaves=115,blades=28;
    for(const p of landscape.props){
      if(p.zone!=="port"||(p.key!=="thrift"&&p.key!=="grove"))continue;
      const {patches}=tile(p.x,p.z);
      if(p.key==="grove")patches.push({tree:p,seed:r.reserve(leaves*5)});
      for(let q=0;q<3;q++){
        const x=p.x+r()*2.9-1.45,z=p.z+r()*1.7-.85;
        if(Coast.norm(port,x,z)>.98 || surfaceAt(x,z)>Coast.height(port,x,z)+.078)continue;
        const h=.12+r()*.28,col=straw[Math.floor(r()*straw.length)];
        patches.push({x,z,h,col,seed:r.reserve(blades*5)});
      }
    }
    const undergrowth=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    fieldWind?.blades(undergrowth);
    function buildTile(t){
      const {vertex,face,build}=geometry(T);
      t.seeds=[];
      for(const patch of t.patches){
        const rand=CoastArt.rng(patch.seed),p=patch.tree;
        if(p){
          for(let j=0;j<leaves;j++){
            const angle=tau*rand(),d=(.4+rand()*3.1)*p.scale;
            const x=p.x+d*cos(angle)+.82,z=p.z+d*sin(angle),y=surfaceAt(x,z)+.048;
            if(j%36===0)t.seeds.push({x,z,kind:0});
            const a=rand()*tau,u=.075+rand()*.12,dx=cos(a)*u,dz=sin(a)*u,col=litter[Math.floor(rand()*litter.length)];
            const first=vertex(x-dx,y,z-dz,up,col,.66);
            vertex(x+dz*.53,y+.023,z-dx*.53,up,col,.89);
            vertex(x+dx,y+.046,z+dz,up,col,1.21);
            vertex(x-dz*.53,y,z+dx*.53,up,col);
            face(first,first+1,first+2,first,first+2,first+3);
          }
          continue;
        }
        const {x,z,h,col}=patch;
        const start=t.seeds.length;
        for(let j=0;j<blades;j++){
          const X=x+(rand()-.5)*2.16,Z=z+rand()-.5;
          const height=h*(rand()*.77+.54),bend=(.14+.55*rand())*height,w=.023+rand()*.037;
          if(CoastArt.onPaving(X,Z,w+bend))continue;
          if(t.seeds.length===start)t.seeds.push({x:X,z:Z,kind:1});
          const Y=Coast.height(port,X,Z)-.035;
          const i=vertex(X-w*.62,Y,Z,up,col,.29);
          vertex(X+w*.62,Y,Z+.01,up,col,.42);
          // Carry the blade's lean and height in the unused UVs. Both feet
          // and the fallen leaves sharing this batch retain neutral (.5,.5).
          vertex(X+bend,Y+height,Z-.03,up,col,1.28,.5+bend,.5+height);
          face(i,i+1,i+2);
        }
      }
      t.patches=null;
      t.mesh=new T.Mesh(build(),undergrowth);t.mesh.receiveShadow=true;
      scene.add(t.mesh);
    }
    const drift=drifting(T,scene,tiles,port,surfaceAt);
    return (time,atlas,focus,inView,nearby,indoors,player=focus,clippings)=>{
      for(const t of tiles.values()){
        const visible=!atlas&&inView(t.x,t.z);
        if(visible&&!t.mesh)buildTile(t);
        if(t.mesh)t.mesh.visible=visible&&(!nearby||nearby(t.x,t.z,focus));
      }
      drift(time,atlas||indoors,player,clippings);
    };
  }
  // One local gust at a time. The leaves and ripe seed heads share the
  // original roadside geometry and one instance batch.
  function drifting(T,scene,tiles,port,surfaceAt){
    const random=CoastArt.rng(38723),air={},o=new T.Object3D();
    const surface=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    const wind=new T.InstancedMesh(undefined,surface,5);
    wind.name="长明渡 · 贴地风穗";
    wind.visible=false;wind.frustumCulled=false;wind.receiveShadow=true;
    wind.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(wind);
    const flight=Array.from({length:wind.count},(_,j)=>{
      wind.setColorAt(j,new T.Color().setRGB(.82+.34*random(),.58+.23*random(),.32+.23*random()));
      return {};
    });
    const yard=Coast.reaches?.byId.get("port");
    function ground(x,z,launch){
      if(Coast.norm(port,x,z)>.98||Coast.deck(x,z)||!Coast.walkable(x,z)||
        Coast.homes?.room(x,z)||CoastArt.onPaving(x,z,.17))return;
      if(yard){
        const q=yard.local(x,z);
        if(Math.abs(q.x)<yard.plan.F+.2&&Math.abs(q.z)<yard.plan.D+.2)return;
      }
      const h=Coast.height(port,x,z),y=surfaceAt(x,z);
      if(h>.8&&y>.8&&y>=h-.2&&y<=h+(launch?.078:.24))return y;
    }
    // A thin kerb can run diagonally between the root and the turning
    // tips. Probe only low tips, within reach of the .235 m stonework.
    const tip=new T.Vector3();
    function clearKerb(floor){
      const points=wind.geometry.attributes.position;
      let raise=0;
      for(let i=0;i<points.count;i++){
        tip.fromBufferAttribute(points,i).applyMatrix4(o.matrix);
        if(tip.y+raise<floor+.31)
          raise=Math.max(raise,surfaceAt(tip.x,tip.z)+.009-tip.y);
      }
      o.matrix.elements[13]+=raise;
      return raise;
    }
    // Search only nearby, already built grass tiles, at most five times
    // per second. No position is relative to the camera or wrapped on a cut.
    function source(p,time,weather){
      const a=Math.floor(p.x/14),b=Math.floor(p.z/14);
      let best=.43,seed;
      for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
        const t=tiles.get(i*1024+j);
        if(!t?.mesh?.visible)continue;
        for(const s of t.seeds){
          const d=(s.x-p.x)**2+(s.z-p.z)**2;
          if(d>14*14||d<2.25)continue;
          weather.air(s.x,s.z,time,1,air);
          const score=air.strength-.0015*d;
          if(score<=best||ground(s.x,s.z,true)===undefined||
            ground(s.x+.83*air.x,s.z+.83*air.z)===undefined)continue;
          best=score;seed=s;
        }
      }
      return seed;
    }
    let last,x,z,amount,next=0,active=false;
    function release(seed,time,clippings){
      wind.geometry=clippings[seed.kind&&random()>.46?1:0];
      amount=3+Math.floor(random()*3);
      for(let i=0;i<amount;i++){
        const f=flight[i],a=random()*tau,d=i?.28*random():0;
        f.x=seed.x+d*cos(a);f.z=seed.z+d*sin(a);
        f.age=-i*(.045+random()*.045);f.life=1.04+.65*random();
        f.speed=1.98+random()*1.66;f.spin=(random()>.5?1:-1)*(5+random()*5);
        f.roll=a;f.size=(.23+random()*.15)/wind.geometry.boundingSphere.radius*.5;
        f.peak=.32+.88*random();f.started=false;
      }
      next=time+2.05+random()*1.45;active=true;
    }
    return (time,hidden,p,clippings)=>{
      const weather=globalThis.LusgateWind;
      if(hidden||!weather?.air||!clippings||Coast.norm(port,p.x,p.z)>1.03){
        wind.visible=active=false;last=undefined;return;
      }
      const elapsed=time-last;
      if(!(elapsed>=0&&elapsed<=.25)||(p.x-x)**2+(p.z-z)**2>25){
        wind.visible=active=false;next=time;
      }
      x=p.x;z=p.z;last=time;
      if(!elapsed||elapsed<0||elapsed>.25)return;
      if(!active&&time>=next){
        next=time+.2;
        const seed=source(p,time,weather);
        if(seed)release(seed,time,clippings);
      }
      if(!active)return;
      active=false;
      let count=0;
      for(let i=0;i<amount;i++){
        const f=flight[i];
        if(f.age>=f.life)continue;
        weather.air(f.x,f.z,time,1,air);
        if(!f.started){
          f.age+=elapsed;
          if(air.strength<.28){f.age=f.life;continue;}
          if(f.age<0){active=true;continue;}
          f.started=true;f.age=0;
          f.lift=f.peak*air.strength;f.yaw=Math.atan2(air.x,air.z);
        }else{
          f.age+=elapsed*(air.strength<.12?2.7:1);
          if(f.age>=f.life)continue;
          const step=elapsed*f.speed*air.strength;
          f.x+=step*air.x;f.z+=step*air.z;
        }
        const floor=ground(f.x,f.z,!f.age);
        if(floor===undefined){f.age=f.life;continue;}
        const u=f.age/f.life,arc=sin(PI*u);
        const scale=f.size*Math.min(1,.1+u*6,(1-u)*6);
        const r=wind.geometry.boundingSphere.radius*scale,rise=f.lift*arc;
        const riseFrom=Coast.height(port,f.x,f.z);
        o.position.set(f.x,.012+Math.max(riseFrom+rise,floor+r),f.z);
        o.rotation.set(PI*.5+f.spin*u,f.yaw+.41*sin(7*u+f.roll),f.roll+u*f.spin*.65,"YXZ");
        o.scale.setScalar(scale);o.updateMatrix();
        if(rise<.32+r&&clearKerb(riseFrom)>.032&&u===0){f.age=f.life;continue;}
        wind.setMatrixAt(count++,o.matrix);active=true;
      }
      wind.visible=count>0;
      wind.count=count;
      if(count)wind.instanceMatrix.needsUpdate=true;
    };
  }
  return {dress,paint,plant};
})();
