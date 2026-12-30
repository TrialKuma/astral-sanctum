"use strict";

// Hand-built details on the existing harbour landmarks. Local +Z faces the
// promenade. The props stay on the original meshes so occlusion, shadows and
// the landmark culler continue to work as a unit.
window.HarborStreet=(()=>{
  const {sin,cos,PI,abs,min,max,round}=Math,tau=2*PI;
  const timber=0x955335,endgrain=0x673a2c,ebony=0x423034,brass=0xf0b350;
  const stones=[0xb49d87,0xcdb398,0xbfa998,0x938579,0xd6bc9b];
  const slate=[0x49708a,0x537690,0x446277,0x688291,0x607682];
  const paint=[0x527d72,0x525f73,0x527e96,0x487981,0xa5543d];
  const materials=new WeakMap(),templates=new WeakMap();
  // One 128² repeating monochrome pigment map. Irregular stone grain and
  // weathered wood share the same draw call and do not add another asset.
  function pigment(T){
    const n=128,rng=CoastArt.rng(512),pixels=new Uint8Array(n*n*4);
    const field=Float32Array.from({length:n*n},()=>rng()-.5);
    const at=(x,y)=>field[(x&(n-1))+n*(y&(n-1))];
    const sample=(x,y,scale)=>{
      const u=x/scale,v=y/scale,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
      return (at(i*scale,j*scale)*(1-a)+at((i+1)*scale,j*scale)*a)*(1-b)
        +(at(i*scale,(j+1)*scale)*(1-a)+at((i+1)*scale,(j+1)*scale)*a)*b;
    };
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const i=(x+n*y)*4;
      const val=205+at(x,y)*53+sample(x,y,4)*49+sample(x,y,16)*56+sample(x,y,32)*27;
      pixels[i]=pixels[i+1]=pixels[i+2]=min(255,val);pixels[i+3]=255;
    }
    const texture=new T.DataTexture(pixels,n,n,T.RGBAFormat);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
    texture.generateMipmaps=true;texture.needsUpdate=true;
    return texture;
  }
  function batch(T){
    const P=[],C=[],uv=[],faces=[],colors=new Map();
    // Faces share vertices only within a plane to preserve the edges of
    // roof courses and the mitres of the joinery under the moving camera.
    function face(c,points,light=1){
      if(!colors.has(c))colors.set(c,new T.Color(c));
      const {r,g,b}=colors.get(c),start=P.length/3;
      const [a,e,f]=points;
      const ux=e[0]-a[0],uy=e[1]-a[1],uz=e[2]-a[2],vx=f[0]-a[0],vy=f[1]-a[1],vz=f[2]-a[2];
      const nx=abs(uy*vz-uz*vy),ny=abs(uz*vx-ux*vz),nz=abs(ux*vy-uy*vx);
      light*=1.235;
      for(const [x,y,z] of points){
        P.push(x,y,z);C.push(r*light,g*light,b*light);
        uv.push((nx>ny&&nx>nz?z:x)*.54,(ny>nx&&ny>nz?z:y)*.54);
      }
      for(let i=2;i<points.length;i++)faces.push(start,start+i-1,start+i);
    }
    function box(c,x,y,z,w,h,d){
      const a=x-w/2,b=x+w/2,l=y-h/2,u=y+h/2,s=z-d/2,t=z+d/2;
      const A=[a,l,s],B=[b,l,s],D=[a,l,t],E=[b,l,t],F=[a,u,s],G=[b,u,s],I=[a,u,t],J=[b,u,t];
      face(c,[D,E,J,I]);face(c,[B,A,F,G],.81);
      face(c,[I,J,G,F],1.08);face(c,[A,B,E,D],.65);
      face(c,[A,D,I,F],.91);face(c,[E,B,G,J],.86);
    }
    function beam(c,a,b,w,d=w){
      const u=new T.Vector3().fromArray(a),v=new T.Vector3().fromArray(b);
      const axis=v.clone().sub(u).normalize();
      const n=abs(axis.z)<.96?new T.Vector3(0,0,1):new T.Vector3(0,1,0);
      const side=n.cross(axis).normalize(),up=axis.clone().cross(side);
      const ring=o=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>
        o.clone().addScaledVector(side,s*w*.5).addScaledVector(up,t*d*.5).toArray());
      const r=ring(u),q=ring(v);
      face(c,r,.8);face(c,q,.8);
      for(let i=0,j=3;i<4;j=i++)face(c,[r[i],r[j],q[j],q[i]],i===1?.73:1);
    }
    function finish(name){
      if(!faces.length)return;
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(P,3));
      g.setAttribute("color",new T.Float32BufferAttribute(C,3));
      g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
      g.setIndex(faces);g.computeVertexNormals();g.computeBoundingSphere();
      if(!materials.has(T))materials.set(T,new T.MeshLambertMaterial({map:pigment(T),vertexColors:true,side:T.DoubleSide}));
      const mesh=new T.Mesh(g,materials.get(T));
      mesh.name=name;mesh.receiveShadow=true;return mesh;
    }
    return {face,box,beam,finish,colors:C};
  }

  function shopRoof(o,rng,variant){
    const {face,box,beam}=o;
    const W=2.71,D=1.92,ridge=4.068,pitch=.697,rows=7;
    // The weather edge of every slate actually overlaps the course below.
    // Keep the original continuous rain gutters, flues and underside.
    for(const sign of [-1,1]){
      const point=(x,d,h)=>[x,ridge-pitch*d+h,d*sign];
      for(let j=0;j<rows;j++){
        const z=j*D/rows,next=(j+1)*D/rows;
        let x=-W;
        while(x<W-.001){
          const width=x===-W&&j%2?.21:.38+rng()*.12;
          const end=x+width>W-.16?W:x+width;
          const a=point(x+.006,z,.028),b=point(end-.006,z,.028);
          const d=next+rng()*.016,angle=.058+rng()*.008;
          const c=point(end-.01,d,angle),e=point(x+.01,d,angle);
          const color=slate[Math.floor(rng()*5)];
          const tint=(sign>0?1:.87)*(variant===3?.86:variant===1?1.08:1);
          face(color,[a,b,c,e],tint);
          // Soot under the overlapping slate above this course.
          const i=o.colors.length-12;
          for(let j=i;j<i+6;j++)o.colors[j]*=.76;
          face(color,[e,c,point(end-.01,d,.021),point(x+.01,d,.021)],.48*tint);
          x=end;
        }
      }
      beam(endgrain,point(-W-.05,D,-.066),point(W+.05,D,-.066),.145,.15);
      beam(0xb5784b,point(-W-.05,D+.036,.02),point(W+.05,D+.036,.02),.047,.14);
      for(const s of [-1,1]){
        const x=s*(W+.023);
        beam(timber,point(x,.01,0),point(x,D+.05,0),.147,.15);
        beam(0xc28f61,point(x,.017,.079),point(x,D+.046,.079),.10,.042);
      }
      for(let j=0;j<11;j++){
        const x=(j-5)*(W-.22)/5;
        box(endgrain,x,ridge-pitch*D-.185,D*sign-sign*.06,.123,.178,.276);
      }
    }
    const count=10;
    for(let i=0;i<count;i++){
      const a=-W-.075+i*(W+.075)*2/count,b=a+(W+.075)*2/count-.017;
      const arc=(x,n)=>[x,ridge+.03+.118*sin(n*PI/4),.146*cos(n*PI/4)];
      for(let j=0;j<4;j++)face(0x5a8386,[arc(a,j),arc(b,j),arc(b,j+1),arc(a,j+1)],.94+rng()*.16);
    }
  }

  function market(o,variant,rng){
    const {face,box,beam}=o;
    const green=[0x32878d,0xb3563d,0x27878c,0x4b648a,0xa85e37][variant];
    const edge=(u,v)=>[(u-.5)*4.66,2.39+.363*v-.108*sin(PI*v)-.041*sin(PI*u),2.74-1.04*v];
    const drops=10;
    for(let j=0;j<drops;j++){
      const c=j%2?green:0xf4d6a2,u=j/drops,w=(j+1)/drops;
      for(let n=0;n<5;n++){
        const a=n/5,b=(n+1)/5;
        face(c,[edge(u,a),edge(u,b),edge(w,b),edge(w,a)]);
      }
      const hem=t=>{
        const [x,y,z]=edge(u+t/drops,0);
        return [x,y-.167-.123*sin(t*PI),z+.049];
      };
      for(let i=0;i<4;i++){
        const a=i/4,b=a+.25;
        face(c,[edge(u+a/drops,0),edge(u+b/drops,0),hem(b),hem(a)],.96);
        beam(0xdba457,hem(a),hem(b),.024);
      }
    }
    for(const s of [-1,1]){
      const x=s*2.244;
      box(timber,x,1.262,2.517,.113,2.526,.113);
      for(const y of [.254,1.107,2.017])box(brass,x,y,2.517,.153,.055,.153);
      box(timber,s*2.543,2.773,0,.114,.162,3.537);
      beam(timber,[s*2.543,2.79,0],[s*2.543,3.927,0],.136);
    }
    box(timber,0,1.071,2.377,4.512,.163,.105);
    for(let i=0;i<9;i++)box(i%2?0x855338:0x985d3e,(i-4)*.429,.663,2.326,.417,.655,.061);
    for(let i=0;i<15;i++){
      const x=(i-7)*.235,y=1.792+rng()*.12;
      face([0x7b9677,0xd7b37d,0x75afb5][i%3],[[x-.054,1.685,1.22],[x+.054,1.685,1.22],[x+.033,y,1.22],[x-.033,y,1.22]]);
    }
    // A carved fish suspended from a forged hook.
    const x=2.578,y=2.578,z=2.82;
    beam(endgrain,[2.3,2.686,1.74],[x,3.28,z],.104);
    beam(ebony,[x-.44,3.255,z],[x+.47,3.255,z],.062);
    for(const s of [-1,1])box(brass,x+s*.275,3.059,z,.029,.398,.031);
    const circle=(r,t)=>[x+r*cos(t),y+r*sin(t),z];
    for(let i=0;i<18;i++){
      const a=circle(.445,tau*i/18),b=circle(.445,tau*(i+1)/18);
      face(0x203e47,[[x,y,z],a,b]);beam(brass,a,b,.035);
    }
    const pt=(dx,dy)=>[x+dx,y+dy,z+.02];
    face(brass,[pt(.265,0),pt(.08,.144),pt(-.14,.108),pt(-.196,0),pt(-.145,-.109),pt(.093,-.123)]);
    face(brass,[pt(-.15,0),pt(-.29,.138),pt(-.29,-.124)]);
    box(ebony,x+.117,y+.039,z+.036,.051,.048,.015);
  }

  // The two harbour libraries share the same door clearance and roof pitch.
  // Reuse the baked dormer instead of layering extra geometry over the slate.
  const finishes=new WeakMap();
  function residence(T,root,p,variant){
    root.scale.y=.78+(p.scale-.78)*.46;
    const dormer=root.getObjectByName("chartHouse_Dormer");
    if(dormer){
      if(variant===1)dormer.removeFromParent();
      else if(variant===2)dormer.position.x=-3.76;
      else if(variant===0||variant===4){
        const second=dormer.clone();second.position.x=-3.76;root.add(second);
      }
    }
    const planter=root.getObjectByName("chartHouse_WindowBox");
    if(planter){
      if(variant===1||variant===3)planter.scale.x=-1;
      if(variant===0||variant===4){
        const second=planter.clone();second.scale.x=-1;root.add(second);
      }
    }
    const vine=root.getObjectByName("chartHouse_Ivy");
    if(vine){
      if(variant===3||variant===1)vine.scale.x=-1;
      if(variant===0||variant===2)vine.removeFromParent();
    }
    root.traverse(n=>{
      if(!n.isMesh)return;
      const source=n.material,role=source.name.split(" / ")[1];
      if(!["Lime","Shutter","Slate","Wood","Pane","Copper","Stone","Sill"].includes(role))return;
      if(!finishes.has(source))finishes.set(source,new Map());
      const cache=finishes.get(source),key=role==="Shutter"||role==="Pane"?variant:0;
      if(!cache.has(key)){
        const m=source.clone();m.onBeforeCompile=source.onBeforeCompile;
        if(role==="Lime")m.emissive.set(0x5e412c);
        if(role==="Wood")m.color.setRGB(2.28,1.34,.85);
        if(role==="Stone")m.color.setRGB(1.54,1.52,1.49);
        if(role==="Sill")m.color.setRGB(1.78,1.77,1.78);
        if(role==="Copper"){m.color.set("#687677");m.emissive.set("#231f1c");}
        if(role==="Pane"){
          m.emissive.set("#fff3e8");m.emissiveIntensity=[.48,.46,.53,.50,.59][variant];
          m.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",
              "#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;");
          };
        }
        if(role==="Slate"){
          m.color.setRGB(.5,1.3,2.41);
          m.normalScale.multiplyScalar(.46);
          m.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",
              `#include <map_fragment>
              float tone=dot(diffuseColor.rgb,vec3(.25,.61,.14));
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.61,1.05,1.52)*mix(tone,.128,.23),.82);`);
          };
        }
        if(role==="Shutter"){
          const c=new T.Color(paint[variant]);
          m.color.setRGB(c.r/.078,c.g/.117,c.b/.12);
        }
        cache.set(key,m);
      }
      n.material=cache.get(key);
    });
  }

  // Authored in art/portcraft.py. Pass local units both to the mesh fitter
  // and to foot placement. Preserve the outermost corner's distance from
  // the tower even at the smallest scale.
  function treads(scale){
    const half=.986/scale,mx=half/.894;
    const mz=(Math.sqrt(4.01**2+.894**2-half**2)-2.31)/1.70;
    const steps=Array.from({length:5},(_,j)=>({
      front:2.31+(.360+.335*j)*mz,top:.6315-.163*j
    }));
    return {half,mx,mz,steps,radius:2.918,deck:.649};
  }

  function dress(T,root,p){
    if(p.zone==="port"&&p.model==="tideLight")return TideLamp.dress(T,root,p.scale,treads(p.scale));
    if(p.zone!=="port"||!(p.model==="chartHouse"||p.model==="sailShop"))return;
    const variant=abs(round(p.x*5+p.z*11))%5;
    if(p.model==="chartHouse")return residence(T,root,p,variant);
    if(!templates.has(T))templates.set(T,new Map());
    const cache=templates.get(T),key=p.model+variant;
    if(!cache.has(key)){
      const o=batch(T),rng=CoastArt.rng(1937+variant*13);
      shopRoof(o,rng,variant);
      market(o,variant,rng);
      const mesh=o.finish("Dyers' quay — awning");
      mesh.castShadow=true;cache.set(key,mesh);
    }
    root.traverse(n=>{
      if(!n.isMesh)return;
      const name=n.material.name;
      if(name==="Headland / Lime"||name==="Headland / Shutter"){
        const original=n.material;
        n.material=original.clone();n.material.onBeforeCompile=original.onBeforeCompile;
        n.material.emissive.set(name.endsWith("Lime")?0x5e412c:0x233331);
      }
    });
    root.add(cache.get(key).clone());
  }

  // The paving is decorative. Sample the immutable field surface without
  // appending any path, obstacle, character or saved state.
  function ground(T,scene,landscape,surfaceAt){
    const rows=new Map(),root=new T.Group(),port=Coast.byId.get("port");
    const [cx,cz]=Coast.warps.port;
    const area=(x,z)=>{
      const k=Math.floor((x-cx+22)/44)+Math.floor((z-cz+22)/44)*1024;
      if(!rows.has(k))rows.set(k,batch(T));
      return rows.get(k);
    };
    const rand=CoastArt.rng(563);
    const sandstone=[0xc09c79,0xbea585,0xe2be93,0xd9bc96,0xd7af84,0xcba37c,0xb6987d];
    const edging=[0x817c76,0x927d6d,0x687078,0x75818a,0x796e60];
    const pick=palette=>palette[Math.floor(rand()*palette.length)];
    const {plaza}=CoastArt;
    const point=(x,z,dy=.014)=>[x,Math.hypot(x-cx,z-cz)<plaza.radius+.38?
      Coast.height(port,x,z)+.15:surfaceAt(x,z)+dy,z];
    const corner=(r,a,lift=plaza.top)=>{
      const x=cx+r*cos(a),z=cz+r*sin(a);
      return [x,Coast.height(port,x,z)+lift,z];
    };
    const square=area(cx,cz);
    let inner=Coast.spring.radius+.022;
    // Three sizes of voussoir, with an inlaid border around the spring.
    for(const step of CoastArt.courses){
      const outer=inner+step,n=round(tau*inner/(step<.25?.414:.702));
      const trim=step<.25,phase=rand()*.8,curb=outer===plaza.radius;
      const slices=trim?1:2,joint=.008/inner;
      for(let j=0;j<n;j++){
        const start=(j+phase)*tau/n+joint,span=(tau/n-2*joint)/slices;
        const tint=pick(trim?edging:sandstone);
        // Keep the chord error smaller than the mortar joint, so the long
        // stones never cross a shorter course where their phases differ.
        for(let k=0;k<slices;k++){
          const a=start+k*span,b=a+span,A=corner(outer-.016,a),B=corner(outer-.016,b);
          square.face(tint,[corner(inner,a),A,B,corner(inner,b)]);
          if(curb){
            const r=outer+.018,C=corner(r,a,plaza.bed),D=corner(r,b,plaza.bed);
            square.face(tint,[A,C,D,B],.93);
            square.face(tint,[C,corner(r,a,-.04),corner(r,b,-.04),D],.78);
          }
        }
      }
      inner=outer;
    }
    const frontages=landscape.props.filter(p=>p.zone==="port"&&p.model);
    for(const p of frontages){
      const tower=p.model==="tideLight",shop=p.model==="sailShop",o=area(p.x,p.z);
      const step=(dx,dz,dy=.017)=>point(p.x+p.scale*(dx*cos(p.yaw)+dz*sin(p.yaw)),
        p.z+p.scale*(dz*cos(p.yaw)-dx*sin(p.yaw)),dy);
      const home=p.model==="chartHouse"&&Coast.homes?.room(p.x,p.z);
      if(home?.harbor){
        // The floor and porch have their own surfaces. Start outside both
        // so the reveal never exposes a strip of street over the floorboards.
        const {w,d,jamb,apron}=home.spec;
        for(const side of [-1,1]){
          const l=w+.06,r=l+.31,course=2*d/11;
          for(let j=0;j<11;j++){
            const z=-d+j*course,t=z+course-.025;
            o.face(pick(stones),[step(l*side,z),step(r*side,z),step(r*side,t),step(l*side,t)]);
          }
          const gap=jamb+.45,width=(r-gap)/6;
          for(let j=0;j<6;j++){
            const a=side*(gap+j*width),b=a+side*(width-.024);
            const front=d+.09,end=front+.42;
            o.face(pick(edging),[step(a,front),step(b,front),step(b,end),step(a,end)]);
          }
        }
        const z=apron+.025;
        for(let j=-3;j<3;j++){
          const a=j*.42,b=a+.398;
          o.face(pick(sandstone),[step(a,z),step(b,z),step(b,z+.34),step(a,z+.34)]);
        }
        continue;
      }
      const w=tower?1.78:shop?3.21:3.47;
      const count=tower?6:12;
      const a=tower?2.63:shop?1.83:2.25;
      for(let j=0;j<(shop?5:4);j++){
        const z=a+j*.404;
        for(let k=0;k<=count;k++){
          if(j===3&&!shop&&rand()>.59)continue;
          const x=-w+(k-j%2*.5)*2*w/count;
          const l=max(-w,x),r=min(w,x+2*w/count-.025);
          if(r-l<.102)continue;
          o.face(pick(j===0?edging:sandstone),[step(l,z),step(r,z),step(r,z+.382),step(l,z+.382)]);
        }
      }
      if(!tower)for(const s of [-1,1]){
        for(let j=0;j<9;j++){
          const w=shop?2.636:3.38;
          const z=-a+j*.57;
          o.face(pick(stones),[step(w*s,z),step((w+.31)*s,z),step((w+.31)*s,z+.543),step(w*s,z+.543)]);
        }
      }
    }

    // Follow the same quadratic corner interpolation as the existing trails.
    // Hand-laid curbs are dense near the quay and erode into fragments towards
    // outlying cottages. Do not repave the whole island.
    const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
    for(const [trailId,trail] of Coast.paths(port).entries()){
      const path=[trail[0]];
      for(let i=1;i<trail.length-1;i++){
        const p=trail[i],a=mix(p,trail[i-1],.2),b=mix(p,trail[i+1],.2);
        for(let j=0;j<=4;j++)path.push(mix(mix(a,p,j/4),mix(p,b,j/4),j/4));
      }
      path.push(trail.at(-1));
      for(let j=1;j<path.length;j++){
        const a=path[j-1],b=path[j],dx=b[0]-a[0],dz=b[1]-a[1];
        const len=Math.hypot(dx,dz);
        if(len<.1)continue;
        const steps=Math.ceil(len/.73),ux=dx/len,uz=dz/len;
        for(let k=0;k<steps;k++){
          const [x,z]=mix(a,b,(k+.5)/steps),d=Math.hypot(x-cx,z-cz);
          if(d<plaza.radius-.55)continue;
          const near=d<21||frontages.some(p=>(x-p.x)**2+(z-p.z)**2<96);
          if(!near)continue;
          const w=len/steps*.478,o=area(x,z);
          // Match the actual trail elevation instead of following the top
          // of the loose pebbles, which would twist adjacent slab corners.
          const q=(u,v,h=.016)=>{
            const x0=x+u*ux-v*uz,z0=z+u*uz+v*ux;
            const lift=CoastArt.roadLift(trailId,Math.hypot(x0-cx,z0-cz));
            return [x0,Coast.height(port,x0,z0)+lift+.021+h,z0];
          };
          for(const side of [-1,1]){
            if(rand()<.12&&d>plaza.apron)continue;
            const l=1.252*side,r=(1.517+.065*rand())*side;
            o.face(pick(edging),[q(-w,l),q(w,l),q(w,r),q(-w,r)]);
            if(d<15){
              const v=d<=plaza.apron?1.69*side:r+.126*side,tint=pick(stones),A=q(-w,v),B=q(w,v);
              o.face(tint,[q(-w,r),q(w,r),B,A]);
              if(d<=plaza.apron)o.face(tint,[A,B,q(w,v,-.33),q(-w,v,-.33)],.74);
            }
          }
          for(let i=0;i<5;i++){
            if(d>plaza.apron&&rand()>.28)continue;
            const l=-1.224+i*.491,r=l+.465;
            o.face(pick(sandstone),[q(-w,l),q(w,l),q(w,r),q(-w+.017,r)]);
          }
          if(k%13===4&&d<14&&d>plaza.radius+.75){
            o.face(0x343d48,[q(-w,1.245,.027),q(w,1.245,.027),q(w,1.539,.027),q(-w,1.539,.027)]);
            for(let i=0;i<5;i++){
              const u=(i-2)*w*.37;
              o.face(0xb09874,[q(u-.02,1.23,.038),q(u+.02,1.23,.038),q(u+.02,1.54,.038),q(u-.02,1.54,.038)]);
            }
          }
        }
      }
    }
    for(const o of rows.values()){
      const mesh=o.finish("Southport paving");
      if(mesh)root.add(mesh);
    }
    scene.add(root);
    return root;
  }
  return {ground,dress,treads};
})();
