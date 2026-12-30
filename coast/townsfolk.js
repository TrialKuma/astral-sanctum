"use strict";

// Three residents of Port and the Union. Authoring space is human-scale, +Z forward.
// Smooth profile rings describe tailoring. Narrow swept paths add stitching and hair.
window.GrandePeople=(()=>{
  const PI=Math.PI,tau=2*PI,s=Math.sin,c=Math.cos;
  const amber=0xdeac54,gilt=0xffda88,bronze=0x916039,linen=0xeed9ae,leather=0x563025,
    navy=0x223256,red=0x8f2830,sole=0x291f23,green=0x586236;
  function tailor(T,cloth,seed) {
    const pos=[],colors=[],uv=[],indices=[],palette=new Map();
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const V=(x,y,z)=>new T.Vector3(x,y,z);
    function vertex(p,tint,shade=1) {
      if(!palette.has(tint))palette.set(tint,new T.Color(tint));
      const tone=palette.get(tint);
      pos.push(...p);colors.push(tone.r*shade,tone.g*shade,tone.b*shade);
      uv.push((p[0]+p[2]*.46)*3.4,p[1]*3.4);
    }
    function tessellate(a,b,n) {
      for(let j=0;j<n;j++) {
        const k=(j+1)%n;
        indices.push(a+j,a+k,b+k,a+j,b+k,b+j);
      }
    }
    // A fitted cross section is [height, half width, depth, centre z, centre x].
    function shape(knots,color,n=16,pattern=null) {
      let prev=-1;
      for(let i=0;i<knots.length;i++) {
        const [y,w,d=w,z=0,x=0]=knots[i],row=pos.length/3;
        for(let j=0;j<n;j++) {
          const a=tau*j/n,r=[x+w*s(a),y,z+d*c(a)];
          let k=.97+.06*rand();
          if(pattern)k*=pattern(r,a,i)??1;
          vertex(r,Array.isArray(color)?color[i]:color,k);
        }
        if(prev!==-1)tessellate(prev,row,n);
        prev=row;
      }
    }
    function oval(x,y,z,w,h,d,color,n=10) {
      const rows=[];
      for(let j=0;j<=6;j++){
        const a=j*PI/6,q=Math.max(.012,s(a));
        rows.push([y-h*c(a),w*q,d*q,z,x]);
      }
      shape(rows,color,n);
    }
    function ribbon(points,color,radius=.01,n=6) {
      let prev=-1,normal;
      points.forEach(([x,y,z,r=radius],i)=>{
        const p=points[Math.max(0,i-1)],q=points[Math.min(points.length-1,i+1)];
        const dir=V(q[0]-p[0],q[1]-p[1],q[2]-p[2]).normalize();
        if(!normal)normal=Math.abs(dir.y)>.92?V(1,0,0):V(0,1,0);
        const bin=dir.clone().cross(normal).normalize();
        normal=bin.clone().cross(dir);
        const row=pos.length/3;
        for(let j=0;j<n;j++){
          const a=tau*j/n;
          const v=V(x,y,z).addScaledVector(normal,r*c(a)).addScaledVector(bin,r*s(a));
          vertex([v.x,v.y,v.z],color,.88+.16*rand());
        }
        if(prev!==-1)tessellate(prev,row,n);
        prev=row;
      });
    }
    function patch(points,color) {
      const k=pos.length/3;
      for(const point of points)vertex(point,color);
      for(let j=2;j<points.length;j++)indices.push(k,k+j-1,k+j);
    }
    function end(name){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute("position",new T.Float32BufferAttribute(pos,3));
      geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
      geometry.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
      geometry.setIndex(indices);geometry.computeVertexNormals();
      const mesh=new T.Mesh(geometry,cloth);
      mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;
      return mesh;
    }
    return {rand,shape,ribbon,patch,oval,end};
  }

  function buildFace(t,role) {
    const {shape,oval,ribbon,rand}=t;
    const old=role==="hunter",young=role==="herald";
    const skin=young?0xf0bb98:old?0xbf7752:0xce8259;
    const hair=young?0xc9934f:old?0xddc99f:0x4b271e;
    const glint=young?0xffdd88:old?0xffefd1:0x874635;
    shape([[1.507,.048,.045,.068],[1.524,.065,.083,.051],[1.568,.096,.104,.03],
      [1.601,.11,.113,.018],[1.641,.116,.127,.009],[1.68,.113,.123,.005],
      [1.71,.127,.132,.004],[1.767,.126,.133,-.004],[1.815,.104,.106,-.012],[1.86,.001,.001,-.016]],skin,22,
      (p,a,i)=>{
        if(young)p[0]*=.92;
        return i<2?.68:i===5?.69:1;
      });
    shape([[1.602,.018,.011,.137],[1.616,.024,.018,.147],[1.635,.015,.021,.145],
      [1.691,.012,.012,.127]],skin,10);
    for(const q of [-1,1]) {
      oval(.115*q,1.635,.002,.028,.049,.019,skin);
      oval(.128*q,1.639,.014,.012,.026,.009,0xa76048,7);
      if(young) {
        ribbon([[.132*q,1.603,.011],[.138*q,1.566,.014]],amber,.004);
        oval(.138*q,1.56,.014,.008,.014,.008,gilt,6);
      }
      oval(.048*q,1.659,.12,.027,.009,.007,0xe4cfb2,10);
      oval(.046*q,1.658,.126,.011,.01,.005,young?0x527056:0x493834,8);
      oval(.046*q,1.658,.131,.006,.006,.002,0x1b1920,6);
      ribbon([[.02*q,1.659,.126,.001],[.044*q,1.669,.131,.004],[.071*q,1.664,.12,.003],[.083*q,1.666,.11,.001]],0x57342a);
      ribbon([[.017*q,1.681,.131,.004],[.047*q,1.692,.128,young?.006:.011],[.068*q,1.693,.118,.008],[.092*q,1.682,.101,.001]],hair);
      ribbon([[.016*q,1.605,.147,.004],[.023*q,1.605,.145,.001]],0x703c31);
      if(!young)ribbon([[.034*q,1.598,.129,.002],[.052*q,1.575,.122,.001]],0x965641);
    }
    ribbon([[-.04,1.569,.124,.001],[0,1.566,.137,.006],[.024,1.567,.131,.005],[.046,1.577,.122,.001]],young?0xbc5550:0x652d27);
    ribbon([[-.022,1.559,.131,.001],[0,1.556,.135,.005],[.028,1.561,.126,.001]],young?0xd17a69:0xcb7757);
    // Layered hairline, wisps and distinct silhouettes, including at play zoom.
    shape([[1.575,.113,.13,-.029],[1.714,.137,.149,-.008],[1.78,.141,.156,-.006],
      [1.835,.102,.129,-.003],[1.873,.006,.01,0]],hair,20,(p,a,i)=>{
        if(i===0)p[1]+=.17*Math.max(0,c(a))**.55;
        if(young){p[0]*=.91;p[2]*=.92;p[1]=Math.min(1.786,p[1]);}
        return .81+.19*s(6*a);
      });
    for(let i=0;i<24;i++){
      const a=i*tau/24,h=1.567+.189*Math.max(0,c(a))+.036*rand();
      const u=s(a),v=c(a),k=.008*rand();
      const lock=[[.088*u,1.779,.08*v,.011],[.134*u,1.736,.14*v,.015+k],
        [.14*u+.024,h+.039,.143*v,.013+k],[.15*u+.012,h,.143*v+.018,.001]];
      if(!young||v<.57)ribbon(lock,i%5?hair:glint);
    }
    if(old) {
      for(let i=0;i<21;i++){
        const a=(i/20-.5)*PI;
        ribbon([[.094*s(a),1.575,.127*c(a),.024],[.106*s(a),1.51,.161*c(a),.024+rand()*.009],
          [.067*s(a)+.01,1.436,.155*c(a)+.027,.021],[.038*s(a),1.375+.066*rand(),.187,.001]],
          i%3===0?glint:hair,0,7);
      }
      for(const q of [-1,1])for(let j=0;j<4;j++)ribbon([[q*.003,1.584+j*.003,.134,.014],[q*.042,1.578,.156,.019],[q*.095,1.58,.122,.012],[q*.132,1.606+j*.006,.119,.001]],j%2?glint:hair);
      shape([[1.731,.15,.15],[1.742,.322,.307],[1.753,.334,.313],[1.77,.171,.169],[1.898,.145,.156],[1.922,.113,.127],[1.927,.001,.002]],leather,32,
        (p,a,i)=>{if(i===1||i===2)p[1]+=.038*s(2*a)-.023*c(a);});
      shape([[1.774,.175,.171],[1.821,.165,.169]],green,28);
      shape([[1.816,.17,.171],[1.826,.168,.17]],bronze,28);
    }else if(young) {
      oval(0,1.677,-.164,.129,.12,.123,hair,16);
      for(let i=0;i<14;i++) {
        const a=i*tau/14;
        oval(.112*s(a),1.669+.102*c(a),-.174,.034,.04,.046,i%2?hair:glint,7);
      }
      for(const j of [-1,1])ribbon([[.077*j,1.765,.107,.014],[.105*j,1.693,.112,.017],[.097*j,1.59,.094,.012],[.112*j,1.535,.078,.007],[.105*j,1.487,.109,.001]],glint);
      shape([[1.72,.151,.161],[1.763,.169,.171],[1.815,.168,.174],[1.875,.114,.122],[1.9,.001,.001]],
        navy,24,(p,a,i)=>{p[1]+=.041*s(a);p[0]+=.009*i;});
      for(const h of [1.74,1.824])shape([[h,.17,.172],[h+.01,.17,.172]],amber,24,(p,a)=>{p[1]+=.041*s(a);p[0]+=h===1.74?.013:.029;});
      oval(.114,1.819,.155,.038,.041,.009,amber);
      oval(.116,1.817,.164,.019,.019,.009,red);
    }else {
      for(let i=0;i<79;i++){
        const a=i*2.39,y=i/79,d=Math.sqrt(1-y*y);
        const X=.145*d*s(a),Y=1.746+.102*y+.021*s(a*4),Z=.155*d*c(a),k=.013+rand()*.025;
        const bias=.052*rand()-.026;
        ribbon([[X,Y,Z,k*.5],[X+bias,Y+.023,Z+.012,k],[X+bias*2,Y+.033,Z-.014,k*.65],[X+bias,Y+.021,Z-.039,.001]],i%5?hair:glint,0,6);
      }
      shape([[1.49,.044,.053,.056],[1.52,.081,.072,.056],[1.57,.101,.109,.022],[1.633,.107,.103,.004]],0x734731,18,
        (p,a,i)=>{if(i===3)p[1]-=.087*Math.max(0,c(a));});
      for(const q of [-1,1])ribbon([[q*.006,1.585,.142,.006],[q*.035,1.581,.14,.009],[q*.069,1.56,.113,.001]],0x573324);
    }
    if(old||young) {
      const a=old?.144:.113,b=old?.036:.139,h=old?1.798:1.822;
      ribbon([[a,h,b,.006],[a+.078,h+.075,b,.026],[a+.127,h+.163,b-.043,.018],[a+.19,h+.214,b-.085,.001]],old?0xb88b59:linen);
      ribbon([[a,h,b+.007],[a+.072,h+.078,b+.021],[a+.128,h+.158,b-.025],[a+.19,h+.214,b-.085]],gilt,.003);
    }
  }


  function boots(t,role) {
    const {shape,ribbon,oval}=t;
    const young=role==="herald",old=role==="hunter";
    for(const q of [-1,1]) {
      const x=(young?.122:.166)*q,z=.058*q;
      shape([[.14,.061,.065,z,x],[.43,.073,.084,z,x*.95],[.51,.084,.08,z+.028,x*.91],
        [.56,.09,.08,z+.03,x*.89],[.65,.107,.112,z+.01,x*.84],
        [.80,.124,.125,0,x*.71],[.96,.114,.133,0,x*.67],[1.015,.093,.10,0,x*.6]],
        young?0x192239:old?0x413d32:0x463238,14,(p,a,i)=>{
          if(i===4)p[2]+=.013*s(a*3);
          return .87+.12*c(4*a+i*.85);
        });
      const top=young?.55:.43;
      shape([[.003,.079,.157,z+.051,x],[.046,.085,.166,z+.05,x],[.087,.086,.161,z+.05,x],
        [.117,.078,.126,z+.032,x],[.155,.074,.083,z,x],[.213,.067,.078,z,x],
        [.261,.083,.081,z,x],[top-.039,.091,.089,z+.013,x],[top,.101,.091,z+.019,x],[top+.02,.076,.075,z+.015,x]],
        [sole,sole,leather,leather,leather,leather,leather,leather,bronze,sole],14);
      for(const h of [top-.06,.19]) {
        shape([[h,.091,.096,z+.013,x],[h+.031,.093,.096,z+.012,x]],0x382024,12);
        oval(x+q*.065,h+.014,z+.078,.017,.014,.011,amber,6);
      }
      for(let j=0;j<3;j++){
        const y=.166+j*.023;
        ribbon([[x-.031,y,z+.077],[x+.031,y+.012,z+.082]],bronze,.0045,4);
      }
    }
  }
  function uniform(t,role) {
    const {shape,ribbon,patch,oval,rand}=t;
    const old=role==="hunter",young=role==="herald";
    const body=young?navy:old?0x465637:0x663825;
    const shoulder=young?.19:.224,mid=young?.139:old?.196:.183;
    const skin=young?0xf0bb98:old?0xbf7752:0xce8259;
    shape([[.812,.197,.121],[.89,.205,.138],[1.017,mid,.131],[1.12,mid,.123],
      [1.227,shoulder,.149],[1.31,shoulder+.012,.152],[1.377,shoulder+.009,.125],
      [1.427,.138,.104],[1.448,.076,.079]],body,24,(p,a,i)=>{
        if(i===6)p[1]-=.047*Math.abs(s(a));
        return .91+.068*c(a*11+i*.64);
      });
    shape([[1.382,.097,.087],[1.574,.068,.069]],skin);
    // Tailored coat skirt and folded hem with an opening above the leading boot.
    if(young||old) {
      const L=young?.39:.54;
      const cut=(p,a,i)=>{
        const wave=.014*s(a*11+i*.34);
        p[0]+=s(a)*wave;p[2]+=c(a)*wave;
        if(i<2)p[1]+=(old?.213:.294)*Math.max(0,c(a))**2.71;
        return .8+.2*c(a*11+i*.34);
      };
      shape([[L,.269,.22,-.058],[L+.044,.265,.218,-.056],
        [.864,.239,.195],[1.018,mid+.018,.148]],body,36,cut);
      shape([[L,.275,.226,-.058],[L+.017,.271,.225,-.056]],young?amber:bronze,36,cut);
    }
    shape([[1.012,mid+.02,.153],[1.098,mid+.018,.145]],leather,24);
    for(const h of [1.015,1.09])shape([[h,mid+.023,.155],[h+.009,mid+.023,.155]],bronze,24);
    oval(0,1.051,.152,.046,.037,.009,amber);
    oval(0,1.051,.163,.031,.021,.004,sole,8);
    ribbon([[0,1.052,.17],[.053,1.052,.17]],amber,.004);
    for(const q of [-1,1]){
      const a=shoulder;
      patch([[q*.018,1.112,.145],[q*(a-.05),1.345,.114],[q*.092,1.421,.106],[q*.011,1.384,.166]],body);
      ribbon([[q*.012,1.109,.145],[q*(a-.061),1.325,.132],[q*.092,1.42,.114]],young?gilt:bronze,.01);
      for(let j=0;j<4;j++)oval(q*.044,1.126+.055*j,.149,.012,.012,.009,amber,7);
    }
    if(old) {
      const fold=(p,a,i)=>{p[1]+=.022*s(a*3)-.06*c(a);return .88+.13*s(6*a);};
      shape([[1.22,.315,.2],[1.295,.313,.183],[1.407,.249,.17],[1.483,.168,.163],[1.521,.108,.111]],green,28,fold);
      for(let j=0;j<48;j++){
        const a=j*tau/48;
        oval(.196*s(a),1.432+.029*s(a*3)-.044*c(a),.142*c(a),.053,.056+rand()*.025,.049,
          [0x9b8062,0xc4a67a,0xd2bf99][j%3],6);
      }
      ribbon([[-.192,1.415,.137],[-.09,1.279,.193],[.087,1.106,.164],[.212,.992,.078]],leather,.04,6);
      oval(-.121,1.337,.183,.04,.042,.017,amber);
      shape([[.769,.112,.068,.033,.214],[.79,.144,.073,.033,.221],[1.018,.14,.076,.034,.228],
        [1.031,.119,.069,.033,.228]],leather,12);
      oval(.236,.905,.11,.018,.026,.012,amber,7);
    }else if(young) {
      shape([[1.407,.132,.108],[1.489,.138,.112],[1.511,.133,.111]],navy,18);
      shape([[1.495,.14,.118],[1.509,.137,.118]],amber);
      for(let i=0;i<3;i++){
        oval(0,1.384+i*.028,.138,.058-i*.009,.027,.049,linen);
        patch([[-.061,1.363+i*.034,.173],[.069,1.363+i*.034,.169],[.035,1.31+i*.041,.177],[-.04,1.317+i*.041,.183]],linen);
      }
      const sash=[[-.176,1.401,.097],[-.079,1.307,.177],[.07,1.158,.16],[.152,1.092,.111]];
      ribbon(sash,red,.043,6);
      for(const d of [-.024,.024])ribbon(sash.map(([x,y,z])=>[x+d,y+d,z+.032]),gilt,.0045);
      oval(-.12,1.352,.189,.029,.029,.012,amber);
      oval(-.122,1.354,.202,.013,.013,.008,0x569a9d);
      for(const side of [-1,1])for(let j=0;j<9;j++) {
        const x=side*(.166+.119*j/8);
        ribbon([[x,1.382,.047],[x,1.308-.013*c(j),.079]],j%2?gilt:amber,.009,4);
      }
    }else {
      // Deep crimson scarf tied loosely over an open linen shirt.
      patch([[-.125,1.386,.134],[.125,1.386,.134],[0,1.141,.17]],linen);
      for(let j=0;j<3;j++){
        const y=1.377+.035*j,w=.173-.008*j;
        shape([[y-.029,w-.004,w+.027],[y,w+.011,w+.036],[y+.042,w,w+.035]],
          j===1?0xbd4530:red,24,(p,a,i)=>{p[1]-=.102*c(a)+.019*s(a*3+i*.7);p[2]+=.016;});
      }
      ribbon([[.082,1.381,.128,.037],[.12,1.267,.147,.042],[.131,1.173,.098,.025],[.156,1.087,.085,.008]],red);
    }
    for(const q of [-1,1]) {
      const lift=q===-1&&!old;
      const X=q*shoulder;
      const forearm=young?navy:old?0x465534:linen;
      const B=[q*(shoulder+.078),1.065,.021],C=lift?[q*.155,1.191,.258]:[q*(shoulder+.031),.851,.12];
      ribbon([[X,1.387,-.008,.042],[X,1.343,.003,.092],[q*(shoulder+.045),1.25,.001,.095],
        [q*(shoulder+.067),1.173,.006,.076],[...B,.082]],forearm,12);
      oval(...B,.082,.081,.082,forearm,12);
      if(young)oval(X,1.371,.0,.107,.029,.107,amber);
      for(let k=0;k<3;k++) {
        const h=1.126+k*.043,a=q*(shoulder+.071-k*.011);
        ribbon([[a+.057*q,h-.028,.054,.005],[a,h,.082,.008],[a-.041*q,h+.015,.073,.002]],
          young?0x334472:old?0x576339:0xcfae8c,.004,5);
      }
      const point=(a,r)=>B.map((v,i)=>v+(C[i]-v)*a).concat(r);
      ribbon([point(0,.081),point(.32,.071),point(.64,.062),point(.95,.045),point(1,.041)],young||old?forearm:skin,.05,12);
      if(!young&&!old){
        ribbon([point(-.12,.082),point(.01,.106),point(.15,.091),point(.23,.096),point(.29,.077)],linen,.05,12);
      }else{
        ribbon([point(.66,.068),point(.7,.064),point(.82,.059),point(.91,.056)],old?leather:navy,.05,12);
        for(const h of [.71,.91])ribbon([point(h,.066),point(h+.035,.066)],amber,.05,12);
      }
      const [x,y,z]=C,hand=old?leather:skin;
      oval(x,y-(lift?0:.047),z+.025,.043,.072,.042,hand);
      oval(x-q*.032,y-(lift?-.02:.047),z+.041,.019,.042,.028,hand,8);
      for(let j=0;j<4;j++) {
        const v=(j-1.5)*.016;
        if(lift)ribbon([[x,y+v,z+.024,.013],[x+.011,y+v,z+.075,.012],[x+.04,y+v,z+.088,.01]],skin,.01,6);
        else ribbon([[x,y-.061,z+.024+v,.013],[x,y-.117,z+.011+v,.011],[x-q*.02,y-.127,z+.009+v,.009]],hand,.01,6);
      }
      if(lift&&young) {
        const a=[x+.068,y-.142,z-.009],b=[x+.165,y+.276,z+.034];
        const scroll=(h,r)=>a.map((v,i)=>v+(b[i]-v)*h).concat(r);
        ribbon([scroll(0,.012),scroll(.02,.048),scroll(.25,.049),scroll(.83,.047),scroll(.99,.046),scroll(1,.003)],linen,.04,12);
        ribbon([scroll(.53,.05),scroll(.64,.05)],red,.04,12);
        oval(x+.128,y+.105,z+.065,.027,.027,.013,amber);
      }else if(lift) {
        const X=x+.118,Z=z+.038;
        shape([[y-.083,.076,.076,Z,X],[y-.071,.076,.076,Z,X],[y+.111,.081,.081,Z,X],
          [y+.116,.082,.082,Z,X],[y+.116,.071,.071,Z,X],[y+.103,.068,.068,Z,X],[y+.102,.002,.002,Z,X]],
          [sole,bronze,0x786556,amber,linen,amber,0xab6333],16);
        ribbon([[X-.061,y-.048,Z],[X-.111,y-.048,Z],[X-.14,y-.026,Z],[X-.14,y+.054,Z],[X-.081,y+.069,Z]],amber,.012);
      }
    }
  }


  function clothMaterial(T) {
    const cloth=document.createElement("canvas");cloth.width=cloth.height=96;
    const ctx=cloth.getContext("2d");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,96,96);
    for(let x=0;x<96;x++)for(let y=0;y<96;y++){
      const grain=(Math.sin(72*x+29*y)*53)%1;
      ctx.fillStyle="rgba(40,25,15,"+(.062+.033*grain+.042*((x+y)%2))+")";
      ctx.fillRect(x,y,1,1);
    }
    const map=new T.CanvasTexture(cloth);map.wrapS=map.wrapT=T.RepeatWrapping;
    return new T.MeshStandardMaterial({map,vertexColors:true,side:T.DoubleSide,metalness:.06,roughness:.78});
  }
  function build(T,scene,surfaceAt) {
    const roster=(window.Prologue?.npcs||[]).filter(n=>!globalThis.GrandeWorld?.get(n.zone));
    const clerk=globalThis.GrandeSupplies?.clerk;
    if(clerk)roster.push(clerk);
    return residents(T,scene,surfaceAt,roster,clerk);
  }
  function residents(T,scene,surfaceAt,roster,clerk) {
    const fabric=clothMaterial(T);
    const people=roster.map((n,i)=>{
      const role=n.model||n.id;
      const face=tailor(T,fabric,101+i),torso=tailor(T,fabric,421+i),legs=tailor(T,fabric,871+i);
      buildFace(face,role);uniform(torso,role);boots(legs,role);
      const person=new T.Group(),chest=new T.Group(),head=new T.Group();
      const body=torso.end("coat"),features=face.end("face");
      person.name=n.name;
      chest.position.y=.99;body.position.y=-.99;
      head.position.y=.51;features.position.y=-1.50;
      head.add(features);chest.add(body,head);person.add(legs.end("boots"),chest);
      const ground=n===clerk?n.y:surfaceAt(n.x,n.z);
      person.position.set(n.x,ground+(n.resident?-.021:.015),n.z);
      const contact=n.resident&&typeof CoastFinish!=="undefined"?CoastFinish.contacts(T,scene,surfaceAt):null;
      person.scale.setScalar(role==="herald"?1.267:role==="hunter"?1.301:1.364);
      const yaw=n.yaw??(role==="hunter"?.76:role==="herald"?-.69:-.62);
      person.rotation.y=yaw;head.rotation.x=-.106;
      scene.add(person);return {person,chest,head,n,yaw,contact};
    });
    return (state,atlas,dt)=>{
      for(let i=0;i<people.length;i++){
        const {n,person,head,chest,yaw}=people[i],dx=state.player.x-n.x,dz=state.player.z-n.z;
        const d2=dx*dx+dz*dz;
        person.visible=!atlas&&d2<44*44&&(n!==clerk||globalThis.GrandeSupplies.visible(state,n));
        people[i].contact?.(person,[],!person.visible);
        if(!person.visible)continue;
        const t=state.time+i*3.64,greet=d2<7.2*7.2;
        const angle=greet?Math.atan2(dx,dz):yaw;
        const turn=angle-person.rotation.y,arc=Math.atan2(s(turn),c(turn));
        person.rotation.y+=arc*(1-Math.exp(-Math.min(dt||.016,.12)*4.2));
        chest.rotation.x=.015*s(t*2.34)+.018;
        chest.rotation.z=.008*s(t*1.83+1.5);
        chest.position.y=.99+.006*c(t*2.31);
        head.rotation.y=.055*s(t*1.45)+T.MathUtils.clamp(arc,-.41,.41);
        head.rotation.x=-.093+.035*s(t*2.02)+(greet?.021*s(t*5):0);
      }
    };
  }
  return {build,residents};
})();
