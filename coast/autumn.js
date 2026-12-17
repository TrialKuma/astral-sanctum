"use strict";
// Late afternoon on the same terrain. World placement and collision are shared
// with the original coast. The grove, grass and leaf litter use vertex colour.
const AutumnCoast=(()=>{
  const {cos,sin,PI,sqrt}=Math, tau=2*PI;
  function paint(T,grass,trail){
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
        // Vertex colour still carries shore, rock, meadow and road edges.
        s.fragmentShader=s.fragmentShader.replace("#include <color_fragment>",mat===grass?`
          float br=diffuseColor.r;
          float large=texture2D(map,vMapUv*.27).r;
          float dust=texture2D(map,vMapUv*2.8).r;
          float wash=smoothstep(.31,.79,large*.75+br*.2+dust*.05);
          vec3 grassTint=mix(vec3(.026,.152,.137),vec3(.54,.44,.156),wash);
          vec3 moss=mix(grassTint, vColor.rgb*vec3(1.15,.99,1.1),.28);
          diffuseColor.rgb=mix(moss,vec3(.51,.33,.174),smoothstep(.78,1.45,vColor.r/max(.01,vColor.g))*.68)
            *(.74+.32*br+.18*dust);`:`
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
  function plant(T,scene,landscape,surfaceAt){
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
    function buildTile(t){
      const {vertex,face,build}=geometry(T);
      for(const patch of t.patches){
        const rand=CoastArt.rng(patch.seed),p=patch.tree;
        if(p){
          for(let j=0;j<leaves;j++){
            const t=tau*rand(),d=(.4+rand()*3.1)*p.scale;
            const x=p.x+d*cos(t)+.82,z=p.z+d*sin(t),y=surfaceAt(x,z)+.048;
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
        for(let j=0;j<blades;j++){
          const X=x+(rand()-.5)*2.16,Z=z+rand()-.5;
          const height=h*(rand()*.77+.54),bend=(.14+.55*rand())*height,w=.023+rand()*.037;
          if(CoastArt.onPaving(X,Z,.08))continue;
          const Y=Coast.height(port,X,Z)-.035;
          const i=vertex(X-w*.62,Y,Z,up,col,.29);
          vertex(X+w*.62,Y,Z+.01,up,col,.42);
          vertex(X+bend,Y+height,Z-.03,up,col,1.28);
          face(i,i+1,i+2);
        }
      }
      t.patches=null;
      t.mesh=new T.Mesh(build(),undergrowth);t.mesh.receiveShadow=true;
      scene.add(t.mesh);
    }
    // A few drifting leaves provide motion at rest. The air is clear of the
    // warm orange combat markers at ground level.
    const leaf=new T.PlaneGeometry(.093,.16),surface=new T.MeshBasicMaterial({color:"#ffe185",side:T.DoubleSide});
    const wind=new T.InstancedMesh(leaf,surface,64),o=new T.Object3D();
    wind.frustumCulled=false;scene.add(wind);
    const flight=Array.from({length:wind.count},(_,i)=>{
      wind.setColorAt(i,new T.Color(i%3?"#ffe1b2":"#f49963"));
      return {x:r(),z:r(),y:r(),speed:.7+r()*.5,phase:r()*tau};
    });
    return (time,atlas,focus,inView)=>{
      for(const t of tiles.values()){
        const visible=!atlas&&inView(t.x,t.z);
        if(visible&&!t.mesh)buildTile(t);
        if(t.mesh)t.mesh.visible=visible;
      }
      wind.visible=!atlas && Coast.norm(port,focus.x,focus.z)<1.04;
      if(!wind.visible)return;
      const wrap=(v,w)=>v-w*Math.floor(v/w+.5);
      flight.forEach((f,j)=>{
        const a=time*f.speed+f.phase,progress=(f.y+time*.107*f.speed)%1;
        const x=focus.x+wrap(f.x*41+time*1.16+.38*sin(a*2)-focus.x,41);
        const z=focus.z+wrap(f.z*35+time*.23+cos(a)-focus.z,35);
        o.position.set(x,Coast.height(port,x,z)+6.4*(1-progress),z);
        o.rotation.set(a*2.2,sin(a*1.5),a);
        o.scale.setScalar(Math.min(1,progress*8,(1-progress)*7));
        o.updateMatrix();wind.setMatrixAt(j,o.matrix);
      });
      wind.instanceMatrix.needsUpdate=true;
    };
  }
  return {dress,paint,plant};
})();
