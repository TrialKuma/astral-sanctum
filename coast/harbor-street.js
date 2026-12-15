"use strict";

// Hand-built details on the existing harbour landmarks. Local +Z faces the
// promenade. The props stay on the original meshes so occlusion, shadows and
// the landmark culler continue to work as a unit.
window.HarborStreet=(()=>{
  const {sin,cos,PI,abs,min,max,round}=Math,tau=2*PI;
  const timber=0x955335,endgrain=0x673a2c,ebony=0x423034,brass=0xf0b350;
  const plaster=0xffe4be,cream=0xffedcf;
  const stones=[0xb49d87,0xcdb398,0xbfa998,0x938579,0xd6bc9b];
  const slate=[0x49708a,0x537690,0x446277,0x688291,0x607682];
  const glass=[0xffce79,0xffae51,0xffd891,0xdd8e4d];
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

  function roof(o,shop,rng,variant){
    const {face,box,beam}=o;
    const W=shop?2.71:3.47,D=shop?1.92:2.48,ridge=shop?4.068:4.994,pitch=shop?.697:.848;
    const rows=shop?7:9;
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
    const count=shop?10:13;
    for(let i=0;i<count;i++){
      const a=-W-.075+i*(W+.075)*2/count,b=a+(W+.075)*2/count-.017;
      const arc=(x,n)=>[x,ridge+.03+.118*sin(n*PI/4),.146*cos(n*PI/4)];
      for(let j=0;j<4;j++)face(0x5a8386,[arc(a,j),arc(b,j),arc(b,j+1),arc(a,j+1)],.94+rng()*.16);
    }
  }

  function dormer({face,beam,box},x,w){
    const y=3.656,z=1.762,h=.832,peak=y+h+w*.90;
    const front=(dx,dy,dz=0)=>[x+dx,y+dy,z+dz];
    face(plaster,[front(-w,0),front(w,0),front(w,h),front(0,peak-y),front(-w,h)]);
    for(const s of [-1,1]){
      const back=(4.994-y-h+.036)/.848;
      face(timber,[front(s*w,0),front(s*w,h),[x+s*w,y+h,back]]);
      const edge=(n,t)=>{
        const r=(peak-.87*(w+.097)*n),end=(5.025-r)/.848;
        return [x+s*n*(w+.097),r,z+.157+(end-z-.157)*t];
      };
      for(let j=0;j<4;j++){
        const a=j/4,b=a+.26;
        face(slate[(j+1)%4],[edge(a,0),edge(b,0),edge(b,1),edge(a,1)]);
        beam(0x395168,edge(b,0),edge(b,1),.03);
      }
      beam(endgrain,edge(0,0),edge(1.06,0),.108,.137);
      beam(timber,front(0,peak-y-.105,.21),front(s*(w+.137),h-.212,.21),.059,.054);
      box(timber,x+s*w,y+h*.47,z+.023,.072,h+.026,.083);
    }
    const b=w*.62;
    face(ebony,[front(-b,.015,.05),front(b,.015,.05),front(b,h-.12,.05),front(0,h+.055,.05),front(-b,h-.12,.05)]);
    for(const s of [-1,1]){
      const a=s*.025,r=s*(b-.046);
      face(0xffc36c,[front(a,.092,.062),front(r,.092,.062),front(r,h-.15,.062),front(a,h-.006,.062)]);
    }
    box(ebony,x,y+.397,z+.076,b*2,.043,.045);
    box(cream,x,y+.009,z+.085,b*2+.205,.124,.226);
  }

  function planter({beam,box,face},x,z,y,w,rng){
    box(0x925137,x,y,z,w,.17,.256);
    box(0xb57147,x,y+.07,z,w+.044,.053,.31);
    for(const s of [-1,1])box(0x393b37,x+s*w*.354,y-.012,z,.059,.214,.34);
    for(let i=0;i<26;i++){
      const dx=x+w*(rng()-.5),dy=y+.153+rng()*.185,dz=z+rng()*.167;
      const d=.093+rng()*.053,tip=[dx+(rng()-.5)*.38,dy-.07+rng()*.194,dz+.078];
      face([0x667229,0x92a837,0xb8bd4b,0x4b6d39][i%4],[[dx,y+.094,dz-.12],[dx-d,dy,dz],tip,[dx+d*.43,dy+.01,dz]]);
      if(i%4===0)face(i%8?0xffbd45:0xffe5a3,[[dx,dy-.036,dz+.028],[dx-.057,dy+.039,dz+.07],[dx+.013,dy+.112,dz+.025],[dx+.072,dy+.044,dz+.036]]);
    }
  }

  function lodge(o,variant,rng){
    const {box,beam,face}=o;
    const dark=variant===1?0x704a35:0x844733;
    const shutter=paint[variant];
    if(variant===2||variant===3)dormer(o,variant===2?-.28:.82,.637);
    if(variant===0||variant===4)for(const s of [-1,1])dormer(o,s*1.47,.494);
    for(const s of [-1,1]){
      // End wall, collar tie, king post and two knee braces.
      const x=s*3.297;
      for(const z of [-2.22,2.22])box(dark,x,.5+1.24,z,.174,2.51,.17);
      for(const y of [.69,2.965])box(dark,x,y,0,.154,.154,4.58);
      for(const z of [-1.204,1.204])box(dark,x,1.85,z,.14,2.36,.141);
      box(dark,x,3.897,0,.143,1.79,.164);
      for(const side of [-1,1]){
        beam(dark,[x,4.831,0],[x,2.97,2.236*side],.148,.182);
        beam(dark,[x,3.046,0],[x,3.92,side*.98],.103,.125);
        box(dark,x,3.497,side*.97,.134,.875,.113);
      }
      for(let row=0;row<2;row++)for(let i=0;i<8;i++)
        box(stones[Math.floor(rng()*5)],x+s*.028,.18+row*.29,-1.97+i*.565,.157,.27,.541);
      // Stone chimney shaft, contrasting terracotta pot caps.
      const f=s*2.99;
      for(let i=0;i<4;i++){
        const y=5.144+i*.18;
        box(stones[(variant+i)%5],f,y,0,.672,.164,.727);
        box(0x91745e,f+(i%2?.092:-.127),y,.369,.016,.164,.011);
      }
      box(0xe8ccab,f,5.922,0,.826,.088,.857);
      for(const z of [-.152,.152])box(0xc2734c,f,5.996,z,.253,.079,.257);
    }
    for(const x of [-.94,.416])box(dark,x,1.783,2.285,.122,2.484,.122);
    box(endgrain,0,2.955,2.31,6.615,.18,.153);
    for(const s of [-1,1]){
      const l=s<0?-3.28:.415,r=s<0?-.922:3.28;
      box(dark,(l+r)/2,.75,2.271,r-l,.112,.121);
      for(let j=0;j<2;j++)for(let i=0;i<5;i++)
        box(stones[Math.floor(rng()*5)],l+(i+.5)*(r-l)/5,.18+j*.29,2.296,(r-l)/5-.022,.271,.119);
    }
    // Transoms, visible stand-off shutters and light catches on the sash.
    for(const [x,w] of [[-2.105,1.115],[1.898,1.291]]){
      for(const s of [-1,1]){
        const a=x+s*w*.76;
        for(let i=0;i<6;i++)box(shutter,a,1.146+.221*i,2.327,w*.385,.199,.029);
        for(const y of [1.22,2.178])box(0x454346,a,y,2.36,w*.427,.049,.04);
      }
      box(0xc78e5d,x,2.47,2.28,w+.18,.117,.135);
      box(timber,x,1.724,2.116,.049,1.271,.065);
      for(const y of [1.475,1.922])box(timber,x,y,2.123,w-.106,.054,.046);
      for(let j=0;j<3;j++)for(let k=0;k<2;k++){
        const x0=x+(k-1)*w*.44+.023,x1=x0+w*.44-.044;
        const y=1.111+j*.432;
        face(glass[(j+2*k+variant)%4],[[x0,y,2.106],[x1,y,2.106],[x1,y+.386,2.106],[x0,y+.386,2.106]],1.48);
        if(variant%2===0)for(const s of [-1,1])
          beam(0x815539,[x0,y+.193-(s*.179),2.14],[x1,y+.193+(s*.179),2.14],.022,.024);
      }
      if(variant!==1||x>0)planter(o,x,2.481,.996,w+.067,rng);
    }
    for(let j=0;j<5;j++)box(shutter,-.588+j*.165,1.03,2.14,.152,1.482,.033);
    for(const y of [.395,1.012,1.763])box(endgrain,-.258,y,2.168,.87,.087,.06);
    box(brass,.019,1.096,2.20,.056,.213,.09);
    // The porch projects above the original threshold and stops within it.
    for(const s of [-1,1]){
      const x=-.26+s*.69;
      beam(endgrain,[x,2.085,2.322],[x,2.638,3.038],.082);
      beam(dark,[x,2.623,2.305],[x,2.623,3.176],.106);
      const p=(u,z,y=0)=>[-.26+s*u,3.228-.647*u+y,z];
      for(let i=0;i<4;i++){
        const a=.205*i,b=a+.213;
        face(slate[(i+1)%5],[p(a,2.25),p(b,2.25,.027),p(b,3.213,.027),p(a,3.213)]);
      }
      beam(timber,p(0,3.208),p(.863,3.208),.114);
      beam(0xf8cc80,p(0,3.27,.021),p(.863,3.27,.021),.029);
    }
    beam(endgrain,[-.26,3.215,2.315],[-.26,3.215,3.222],.107);
    const ivyX=variant%2===0?-3.263:3.253;
    for(let j=0;j<34;j++){
      const y=.22+j*.077,x=ivyX+.119*sin(j*.46),w=.096+rng()*.112,z=2.361+rng()*.061;
      const s=j%2?1:-1;
      face([0x758637,0x81a048,0x56783e,0xa0a63a][j%4],[[x,y,z],[x+s*w*.44,y-.116,z+.068],[x+s*w,y-.186,z+.073],[x+s*w,y+.064,z+.046],[x+s*w*.35,y+.073,z]]);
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

  function dress(T,root,p){
    if(p.zone!=="port"||!(p.model==="chartHouse"||p.model==="sailShop"))return;
    const shop=p.model==="sailShop",variant=abs(round(p.x*5+p.z*11))%5;
    if(!templates.has(T))templates.set(T,new Map());
    const cache=templates.get(T),key=p.model+variant;
    if(!cache.has(key)){
      const o=batch(T),rng=CoastArt.rng(1937+variant*13);
      roof(o,shop,rng,variant);
      if(shop)market(o,variant,rng);else lodge(o,variant,rng);
      const mesh=o.finish(shop?"Dyers' quay — awning":"Southport — joinery");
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
    const point=(x,z,dy=.014)=>[x,surfaceAt(x,z)+dy,z];
    const corner=(r,a)=>{
      const x=cx+r*cos(a),z=cz+r*sin(a);
      return [x,max(surfaceAt(x,z)+.028,Coast.height(port,x,z)+.105),z];
    };
    const square=area(cx,cz);
    let inner=Coast.spring.radius+.022;
    // Three sizes of voussoir, with an inlaid border around the spring.
    for(const step of CoastArt.courses){
      const outer=inner+step,n=round(tau*inner/(step<.25?.414:.702));
      const trim=step<.25,phase=rand()*.8;
      for(let j=0;j<n;j++){
        const a=(j+phase)*tau/n,b=a+tau/n;
        if(step===.43&&rand()>.88)continue;
        const coat=trim?edging:sandstone;
        square.face(pick(coat),[corner(inner,a+.002),corner(outer-.014,a+.002),
          corner(outer-.014,b-.002),corner(inner,b-.002)]);
      }
      inner=outer;
    }
    const frontages=landscape.props.filter(p=>p.zone==="port"&&p.model);
    for(const p of frontages){
      const tower=p.model==="tideLight",shop=p.model==="sailShop",o=area(p.x,p.z);
      const step=(dx,dz,dy=.017)=>point(p.x+p.scale*(dx*cos(p.yaw)+dz*sin(p.yaw)),
        p.z+p.scale*(dz*cos(p.yaw)-dx*sin(p.yaw)),dy);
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
          if(d<inner+.304)continue;
          const near=d<21||frontages.some(p=>(x-p.x)**2+(z-p.z)**2<96);
          if(!near)continue;
          const w=len/steps*.478,o=area(x,z);
          // Match the actual trail elevation instead of following the top
          // of the loose pebbles, which would twist adjacent slab corners.
          const q=(u,v,h=.016)=>{
            const x0=x+u*ux-v*uz,z0=z+u*uz+v*ux;
            return [x0,Coast.height(port,x0,z0)+.146+trailId*.005+h,z0];
          };
          for(const side of [-1,1]){
            if(rand()<.12&&d>10)continue;
            const l=1.252*side,r=(1.517+.065*rand())*side;
            o.face(pick(edging),[q(-w,l),q(w,l),q(w,r),q(-w,r)]);
            if(d<15)o.face(pick(stones),[q(-w,r),q(w,r),q(w,r+.126*side),q(-w,r+.126*side)]);
          }
          for(let i=0;i<5;i++){
            if(d>10&&rand()>.28)continue;
            const l=-1.224+i*.491,r=l+.465;
            o.face(pick(sandstone),[q(-w,l),q(w,l),q(w,r),q(-w+.017,r)]);
          }
          if(k%13===4&&d<14){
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
  return {ground,dress};
})();
