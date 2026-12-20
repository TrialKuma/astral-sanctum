"use strict";
function meridianWings(T,root,craft,collection,light,surface,P=MeridianPlan){
  const {H,rooms}=P,{PI,sin,cos,abs,exp,min,max}=Math,Q=PI/2,TAU=PI*2;
  const bone=0xf7ddb4,ivory=0xe5c699,stone=0xc39772,oak=0x664131,dark=0x42231f,
    gold=0xaf854c,shine=0xdabc84,copper=0xac582c,iron=0x152634,teal=0x136373,red=0xa72f37;
  meridianFinishes(craft,light,rooms);
  craft.paints.atlas=new T.MeshStandardMaterial({
    name:"cartography",map:collection.maps.voyage,side:T.DoubleSide,roughness:.84
  });
  const b=craft.batch(),scans=collection(),nodes=[],clocks=[],fire=[],spray=[],actions=rooms.map(()=>false);
  let seed=39237;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const ring=(x,y,z,r,w,col=gold,n=40)=>b.arc(x,y,z,r-w,r,w,col,"metal",0,TAU,n);
  const bead=(x,y,z,h,r,col=gold,m="metal",s=10)=>b.lathe(x,y,z,[[0,0],[h*.18,r*.75,col,m],[h*.48,r,col,m],[h*.8,r*.8,col,m],[h,0,col,m]],s);
  const floorArt=(x,y,z,w,d,mat)=>b.face([x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2],0xffffff,mat);
  const print=(x,y,z,w,h,mat)=>b.face([x-w/2,y,z],[x+w/2,y,z],[x+w/2,y+h,z],[x-w/2,y+h,z],0xffffff,mat);
  const gild=(x,y,z,w,h,d)=>b.block(x,y,z,w,h,d,gold,"metal");
  function brassFrame(x,y,z,w,h,border=.075){
    // Inlaid trim lies on a closed panel. Only its visible surface is drawn.
    for(const t of [-1,1]){
      surface.panel(b,x+t*(w-border)/2,y,z+border*.5,border,h,[128,941,155,1056],"masonry",0xc0ac95);
      surface.panel(b,x,y+(t===1?h-border:0),z+border*.5,w,border,[189,946,936,970],"masonry",0xc0ac95);
    }
  }
  function plaque(r,y=3.49){
    b.block(0,y-.054,.82,3.16,.84,.144,dark,"wood");
    brassFrame(0,y-.09,.914,3.22,.89,.066);
    print(0,y,.915,2.96,.74,"plaque"+r.i);

  }
  function chain(x,y,z,h){
    surface.shaft(b,x,y,z,[[0,.027,1047],[h,.027,947]],4,"masonry",[167,211]);
  }
  function candle(x,y,z,k=1){
    surface.shaft(b,x,y,z,[[0,.161*k,1040],[.13*k,.056*k,1033],[.42*k,.046*k,976],[.51*k,.119*k,969],[.805*k,.085*k,955]],6,"masonry",[243,316]);
    b.lathe(x,y+.81*k,z,[[0,0],[.062*k,.067*k,0xffce62,"glow"],[.233*k,0,0xfff0bf,"glow"]],7);
  }
  function urn(x,y,z,r,h,col=teal){
    b.lathe(x,y,z,[[0,r*.49],[h*.15,r*.7,gold,"metal"],[h*.44,r,col],[h*.72,r*.86,col],[h*.91,r*.37,col],[h,r*.47,gold,"metal"],[h,r*.29,dark]],12);
  }
  function scroll(x,y,z,n=4){
    for(let j=0;j<n;j++){
      const dx=x+j*.135,h=.68+(j%3)*.06;
      b.frame(dx,y+.076,z,0,()=>{
        surface.shaft(b,0,0,0,[[0,.067,1213],[h,.067,978]],10,"chart",[715,814]);
        for(const t of [0,h])b.lathe(0,t,0,[[0,.068],[.005,0,0xdec399,"stone"]],10);
      },Q);
      for(const a of [.21,.54])b.rod([dx,y+.076,z+a],[dx,y+.076,z+a+.037],.07,red,"velvet",8);
    }
  }
  function volumes(x,y,z,n=5){
    for(let j=0;j<n;j++)scans.add(j%2?"volumegreen":"volumered",x,y+j*.149,z,.472,.149,.736,Q+random()*.331-.165);
  }
  function chair(x,y,z,a,col){
    b.frame(x,y,z,a,()=>{
      for(const s of [-1,1]){
        for(const t of [-1,1])b.lathe(.412*s,0,.355*t,[[0,.064],[.086,.091,gold,"metal"],[.28,.044,oak],[.45,.085,dark],[.6,.055,gold,"metal"]],6);
        b.rod([s*.42,.53,-.36],[s*.42,1.48,-.54],.055,oak,"wood");
        bead(.42*s,1.41,-.53,.188,.095,gold);
      }
      b.block(0,.49,0,.93,.1,.84,oak,"wood");b.block(0,.595,0,.92,.126,.84,col,"velvet");
      floorArt(0,.722,0,.894,.824,"textile0");
      b.frame(0,.77,-.411,0,()=>{
        b.block(0,0,0,.87,.68,.085,dark,"wood");
        b.block(0,.067,.049,.73,.552,.085,col,"velvet");
        brassFrame(0,.05,.093,.766,.59,.032);
      },-.18);
    });
  }
  function drape(x,y,z,sign,col,h=4.48,width=.95){
    const at=(u,v)=>[x+sign*((u-.5)*width*(.96-.73*sin(v*PI))+.34*sin(v*PI)),
      y+v*h-.12*(1-v)*sin(u*PI),z+.09*cos(34*u+.71*v)+.14*cos(v*TAU)];
    const row=[0,.034,.063,.25,.416,.44,.49,.51,.81,.98,1];
    for(let j=1;j<row.length;j++)for(let i=0;i<24;i++){
      const a=i/24,c=(i+1)/24,t=row[j-1],l=row[j],trim=j===2||j===6||i===0;
      b.face(at(a,t),at(c,t),at(c,l),at(a,l),trim?gold:col,trim?"metal":"velvet");
    }
    b.rod([x+.3*sign,y+h*.45,z+.1],[x-.11*sign,y+h*.36,z+.19],.038,gold);
    b.lathe(x-.11*sign,y+h*.36-.39,z+.19,[[0,.11],[.28,.048,gold,"metal"],[.35,.078,shine],[.43,0,copper]],8);
  }
  // Real masonry reveals surround an open sea-facing bay, with a stone
  // sill, a fanlight and a pair of side lights. The mullions are modelled.
  function bay(r){
    const s=r.s;
    b.frame(s*4.85,0,0,-s*Q,()=>{
      if(P.inland){b.wallPlane("x");b.coping(11)}
      b.block(0,0,0,11,.91,.68,stone,"ashlar");
      b.block(0,5.3,0,11,1.1,.68,ivory,"ashlar");
      if(P.inland){
        const glass=[[447,19,805,537],[21,23,398,535],[862,28,1227,535]][r.i===5?2:r.i%2];
        for(const [a,c] of [[-2.74,-1.41],[-1.41,1.41],[1.41,2.74]]){
          // The narrow side lights share the centre pane's texel density.
          const [l,t,right,base]=glass;
          const cut=(right-l)*.5*(1-(c-a)/2.82);
          surface.panel(b,(a+c)*.5,.95,0,c-a,4.39,[l+cut,t,right-cut,base],"windows",0xdfe5e6);
        }
      }
      for(const a of [-1,1])b.block(a*4.1,.91,0,2.8,4.39,.68,ivory,"ashlar");
      for(const j of [-1,1]){
        b.block(0,.855,j*.16,6.08,.14,.82,bone);gild(0,.786,j*.24,6.27,.071,.56);
        for(const k of [-1,1]){
          const x=2.73*k;
          b.block(x,.97,j*.311,.24,4.45,.21,teal);
          b.block(x,.97,j*.457,.062,4.45,.12,gold,"metal");
          b.block(x,.91,j*.338,.49,.23,.45,ivory);gild(x,1.16,j*.34,.49,.1,.47);
        }
        b.block(0,5.18,j*.33,6.3,.15,.24,teal);gild(0,5.125,j*.35,6.4,.065,.28);
      }
      for(const x of [-1.41,1.41]){
        b.block(x,1,0,.112,4.22,.18,teal);
        for(const y of [1.1,3.8,4.14])gild(x,y,0,.178,.115,.25);
      }
      for(const x of [-2.05,0,2.05]){
        const R=x?.648:1.403;
        surface.hoop(b,x,3.77,.09,R,.119,light?10:16,.17,true);

      }
      gild(0,1.38,0,5.42,.076,.112);gild(0,3.726,0,5.42,.065,.123);
      for(let j=-9;j<=9;j++){
        const x=j*.286;
        b.rod([x-.14,1,0],[x+.14,1.38,0],.022,gold,"metal",4);
        b.rod([x+.14,1,0],[x-.14,1.38,0],.022,teal,"metal",4);
      }
      for(const t of [-1,1]){
        b.block(t*3.85,1.12,.356,1.64,3.89,.09,r.ink,"wood");
        brassFrame(t*3.85,1.14,.424,1.57,3.79,.045);
      }
      if(r.i%2===0){
        b.rod([-3.5,5.26,.59],[3.5,5.26,.59],.061,gold);
        for(const t of [-1,1])drape(t*2.63,.38,.62,t,r.cloth,4.84,1.38);
      }
      if(P.inland)b.wallPlane(null);
    });
  }
  // The doors abut the original hall. Only the outer three walls and the
  // occupied floors are new. The curved tower crowns above are unchanged.
  function shell(r){
    const end=r.k===1?-1:1;
    const w=P.doors[r.outer].w;
    b.block(0,-.351,0,9.7,.38,11,stone,"wood");
    b.block(0,5.89,0,9.71,.51,11,dark,"wood");
    if(P.inland)b.wallPlane("z",0,-5.5*end);
    b.block(0,0,-5.5*end,9.7,H,.68,ivory,"ashlar");
    if(P.inland)b.frame(0,0,-5.5*end,0,()=>b.coping(9.7));
    for(const sign of [-1,1]){
      if(P.inland)b.wallPlane("z",0,5.5*end);
      b.block(sign*(9.7+w)/4,0,5.5*end,(9.7-w)/2,H,.68,ivory,"ashlar");
      if(P.inland)b.frame(sign*(9.7+w)/4,0,5.5*end,0,()=>b.coping((9.7-w)/2));
      b.frame(0,0,5.5*sign,sign>0?0:PI,()=>{
        if(P.inland)b.wallPlane("z");
        b.block(0,H-.68,.28,9.92,.27,.47,stone);gild(0,H-.78,.31,9.95,.105,.516);
        b.block(0,H-.43,.24,10.05,.31,.69,bone);
      });
    }
    if(P.inland)b.wallPlane("z",0,5.5*end);
    b.block(0,3.58,5.5*end,w,H-3.58,.68,ivory,"ashlar");
    if(P.inland)b.frame(0,3.58,5.5*end,0,()=>b.coping(w,3.58));
    b.frame(4.85*r.s,0,0,r.s*Q,()=>{
      if(P.inland)b.wallPlane("x");
      b.block(0,H-.68,.28,11.12,.27,.47,stone);gild(0,H-.78,.31,11.14,.105,.516);
      b.block(0,H-.43,.24,11.18,.31,.69,bone);
      for(const j of [-1,1]){
        b.block(j*3.94,.316,.37,1.52,4.8,.139,r.ink,"wood");
      }
    });
    bay(r);
    if(P.inland)b.wallPlane("z",0,end*5.5);
    for(const a of [0,PI])b.frame(0,0,end*5.5,(end>0?0:PI)+a,()=>plaque(r));
    if(P.inland)b.wallPlane("x",-r.s*4.85);
    for(const a of [0,PI])b.frame(-r.s*4.85,0,0,r.s*Q+a,()=>plaque(r));
    if(P.inland)b.wallPlane(null);
  }

  function paneling(r,g){
    const {i,s,k,ink,cloth}=r,end=k===1?-1:1;
    const steel=i===1,base=steel?iron:dark;
    // Local coffer, wainscot, corner shades and parquet.
    b.block(0,0,0,9,.06,10.36,base);
    for(let a=0;a<16;a++)for(let j=0;j<3;j++){
      const u=a*.55-4.125,d=3.42;
      const col=steel?(a%2?0x4a6162:0x607076):i===3?0xcfb68a:[0xae6639,0xbc7745,0xcb8953,0xb47244][Math.floor(random()*4)];
      b.face([u-.271,.07,(j-1.5)*d],[u-.271,.07,(j-.5)*d-.012],[u+.271,.07,(j-.5)*d-.012],[u+.271,.07,(j-1.5)*d],col,i===3?"tile":steel?"stone":"wood");
    }
    for(const a of [-1,1]){
      gild(3.984*a,.07,0,.059,.008,9.32);gild(0,.07,4.591*a,7.97,.008,.052);
    }
    if(!steel&&i!==3){
      floorArt(0,.082,0,6.97,7.8,"textile"+(i===5?2:i===2?1:0));
      for(const t of [-1,1])b.frame(0,.081,t*3.944,0,()=>surface.panel(b,0,-.062,0,6.95,.124,[52,1357,1062,1395]),-Q);
    }
    if(steel||i===3){
      for(const j of [-1,1])b.frame(j*2.96,.086,0,Q,()=>surface.panel(b,0,-.155,0,9.69,.31,[45,1081,1063,1117]),-Q);

    }
    for(let a=0;a<4;a++){
      const h=a%2?4.85:5.5,l=a%2?5.14:4.49,window=a===(s===1?3:1),door=a===(s===1?1:3)||a===(end>0?2:0);
      b.frame(-sin(a*Q)*h,0,-cos(a*Q)*h,a*Q,()=>{
        if(P.inland)b.wallPlane(a%2?"x":"z");
        if(!window){
          for(const t of [-1,1]){
            const strut=door?1.72:0,w=l-strut,x=t*(l+strut)/2;
            b.block(x,.24,.39,w,5.51,.084,ink,"wood");
            b.block(x,.07,.44,w,1.21,.11,base,"wood");
            for(const y of [.143,1.31,4.93,5.41,5.68]){
              b.block(x,y,.48,w,.115,.167,steel?teal:oak,"wood");gild(x,y+.097,.528,w,.032,.103);
            }
            for(let n=0;n<3;n++){
              const u=t*(strut+w*(n+.5)/3);
              b.block(u,.352,.499,w/3-.15,.756,.048,steel?teal:oak,"wood");
              brassFrame(u,.315,.54,w/3-.079,.847,.027);
            }
            if(door){
              brassFrame(x,1.55,.467,w-.32,3.16,.048);
              b.block(x,1.67,.444,w-.57,2.86,.07,cloth,"velvet");

            }
          }
        }
        for(const t of [-1,1]){
          b.block(t*(l-.135),0,.495,.244,5.8,.24,base,"wood");
          gild(t*(l-.135),.31,.643,.056,5.26,.077);
        }
        if(P.inland)b.wallPlane(null);
      });
    }
    // In the game the overhead section must also remove the pendant and
    // exposed beams. Keep them together for the interior inspection camera.
    if(P.inland)b.end(g,"护墙板与地面",false);
    if(i===5)floorArt(0,5.76,0,8.8,9.7,"zodiac");
    if(i!==5){
      b.block(0,5.78,0,9,.11,10.22,ink,"wood");
      for(let j=-2;j<=2;j++){
        const x=j*2.08;
        b.block(x,5.48,0,.192,.34,10.16,base,"wood");gild(x,5.475,0,.078,.031,10.08);
        b.block(0,5.5,j*2.36,8.98,.317,.173,base,"wood");gild(0,5.49,j*2.36,8.98,.036,.073);
      }
      for(let j=-1;j<=1;j+=2)for(let a=-1;a<=1;a+=2){
        b.frame(j*2.08,5.48,a*2.36,0,()=>b.star(0,0,0,.28,shine,copper),Q);
      }
    }
    // Pendant with scalloped brass gallery and downward glass drops.
    if(i!==1&&i!==5){
      chain(0,4.66,0,1.12);b.frame(0,4.42,0,0,()=>{
        for(const y of [0,.121])ring(0,0,y,1.28,.074,gold);
        for(let j=0;j<12;j++)b.frame(0,0,0,0,()=>{
          b.rod([0,0,.47],[1.223,0,.071],.026,gold,"metal",5);
          bead(1.217,-.06,0,.12,.085,shine,"metal",6);
          b.rod([1.21,0,0],[1.21,0,-.15],.049,ivory);
          b.rod([1.21,0,-.14],[1.21,0,-.37],.062,0xffd891,"glow",6,0);
        },0,j*PI/6);
      },-Q);
      for(let j=0;j<6;j++)candle(1.21*cos(j*PI/3),4.49,1.21*sin(j*PI/3),.72);
      bead(0,4.21,0,.8,.258,0xffdd85,"glow");
    }
  }
  function chest(x,z,w=1.88,rot=0){
    b.frame(x,.08,z,rot,()=>{
      b.block(0,0,0,w,.769,1.04,oak,"wood");
      surface.panel(b,0,.012,.532,w-.02,.749,[13,1130,550,1381]);
      b.frame(0,.742,0,Q,()=>b.arc(0,0,w/2,.014,.522,w,oak,"wood",0,PI,10));
      for(const side of [-1,1])b.frame(side*(w*.5+.008),0,0,side*Q,()=>surface.panel(b,0,.04,0,.977,.68,[49,1144,511,1351]));
      for(const t of [-.405,.405])surface.panel(b,t*w,0,.539,.092,.763,[7,477,32,1100]);
      surface.seal(b,0,.612,.55,.13);
    });
  }
  function vaseWithFlowers(x,y,z,h=1.51,flowers=10){
    urn(x,y,z,h*.22,h*.55,0x2d7067);
    for(let j=0;j<flowers;j++){
      const a=TAU*j/flowers,dx=sin(a)*h*(.1+.25*random()),dz=cos(a)*h*(.09+.24*random());
      const X=x+dx,Z=z+dz,Y=y+h*(.65+random()*.35);
      b.rod([x,y+h*.44,z],[X,Y,Z],.015,0x466e32,"stone",4);
      const color=[0xf57869,0xeace63,0xfff5bb,0x875bd1][j%4];
      for(let k=0;k<5;k++){
        const u=cos(TAU*k/5)*h*.052,v=sin(TAU*k/5)*h*.052;
        b.rod([X,Y,Z],[X+u,Y+h*.056,Z+v],.015,color,"stone",4,h*.041);
      }
      bead(X,Y,Z,.086,.045,gold,"metal",5);
    }
  }
  function dining(g){
    scans.add("chimney",0,.07,-4.05,5.32,4.02,1.76);
    scans.add("feast",-2.55,.085,.41,3.86,1.91,1.71,Q);
    chair(-2.55,.094,3.37,PI,red);
    // Translucent sheets at different depths sit behind the hearth lip.
    // The same clock drives the embers and the falloff on the mantle.
    const geo=new T.PlaneGeometry(2.36,1.55);
    for(let j=0;j<3;j++){
      const mat=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
        uniforms:{seconds:{value:0},strength:{value:0},offset:{value:j*8.1}},
        vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader:`varying vec2 v; uniform float seconds,strength,offset;
        float h(vec2 a){return fract(sin(dot(a,vec2(29.21,74.78)))*3917.85);}
        float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.)),f.x),f.y);}
        void main(){
          float x=v.x*2.-1., y=v.y, t=seconds+offset;
          vec2 q=vec2(x*5.,y*3.-t*1.9);
          q.x+=.44*sin(x*5.+y*5.-t*2.)+.55*noise(vec2(x*7.,t*2.9-y*4.));
          float n=.51*noise(q)+.28*noise(q*2.12)+.14*noise(q*4.11)+.07*noise(q*8.03);
          float rim=1.-x*x;
          float temp=clamp(n*1.79-y*(2.3-strength*.8)-.42*x*x-.08,0.,1.);
          float a=smoothstep(0.,.11,y)*smoothstep(0.,.32,rim)*smoothstep(.035,.5,temp);
          vec3 col=mix(vec3(.95,.032,.002),vec3(1.,.38,.014),smoothstep(.13,.87,temp));
          col=mix(col,vec3(1.,.92,.36),smoothstep(.77,1.,temp));
          gl_FragColor=vec4(col,a*.76);
          #include <colorspace_fragment>
        }`});
      const plane=new T.Mesh(geo,mat);plane.name="炉膛火光";plane.position.set(0,1.22,-3.54-j*.221);
      g.add(plane);fire.push(mat.uniforms);
    }
    for(const x of [-3.44,3.44]){
      b.lathe(x,.06,-4,[[0,.49],[.11,.51,copper],[.47,.42,oak],[.81,.52,gold],[.91,0,dark]],10);
      if(x>0)vaseWithFlowers(x,.97,-4,1.61);
      else for(let i=0;i<7;i++)b.rod([x+(i-3)*.102,.78,-4],[x+(i-3)*.144,1.48+random()*.5,-4.11],.11,oak,"wood",8);
    }
  }
  function wheel(parent,x,y,z,r,teeth,speed,trim){
    const a=craft.batch(),shade=trim?teal:copper;
    for(let n=0;n<teeth;n++)a.frame(0,0,0,0,()=>{
      a.block(0,r-.072,0,PI*r/teeth*.88,.163,.159,trim?gold:stone,"metal");
      if(n%4===0)a.rod([0,r-.18,.089],[0,r-.18,.153],.052,shine,"metal",6,.022);
    },0,TAU*n/teeth);
    for(let i=0;i<8;i++)a.frame(0,0,0,0,()=>{
      a.block(0,.136,0,.138,r-.23,.12,shade,"metal");
      a.block(0,.136,.067,.055,r-.23,.034,shine,"metal");
    },0,i*PI/4);
    for(const R of [.32,r-.08]){
      surface.hoop(a,0,0,.088,R,.173,light?20:32,.19);
    }
    a.rod([0,0,-.46],[0,0,.29],.179,gold,"metal",10);
    surface.seal(a,0,0,.308,.238);
    const p=a.end(parent,"机芯 · "+teeth+" 齿",false);
    p.position.set(x,y,z);clocks.push({p,speed,offset:trim?0:PI/teeth});
  }
  // Machinery and pictures must leave with their backing wall, including
  // moving pieces. Free-standing props don't belong to this group.
  const mounts=new Map();
  function wallFixture(g,side){
    if(!P.inland)return g;
    const node=new T.Group();g.add(node);mounts.set(node,side);return node;
  }
  function engine(g){
    const gears=wallFixture(g,"north");
    b.block(0,.14,-4.56,7.89,4.98,.519,iron,"wood");
    brassFrame(0,.24,-4.2,7.62,4.71,.098);
    for(const j of [-1,1]){
      for(let k=0;k<3;k++){
        const x=j*(3.09+.259*k);
        surface.shaft(b,x,.18,-3.7,[[0,.107,1051],[5.28,.107,945]],6,"masonry",[31,114]);
      }
      for(let n=0;n<4;n++){
        b.rod([3.61*j,.6+n*1.26,-4.22],[j*.09,.6+n*1.26,-4.22],.081,teal,"metal");
      }
      surface.shaft(b,j*2.75,.1,-3.32,[[0,.49,1054],[.19,.49,1048],[.39,.38,1015],[1.16,.401,972],[1.31,.45,959],[1.53,.014,941]],10,"masonry",[47,274]);
    }
    surface.hoop(b,0,2.76,-4.093,2.221,.23,light?28:44,.04);
    surface.seal(b,0,2.76,-4.149,2.12,40);
    wheel(gears,0,2.76,-3.68,1.59,40,.164,true);
    for(const a of [-1,1])wheel(gears,a*2.26,3.49,-3.68,.794,20,-.328,false);
    for(const sign of [-1,1]){
      wheel(gears,sign*1.755,1.265,-3.68,.715,18,-.364,false);
      // Paired steam pressure indicators and inspection collars.
      const x=2.75*sign;
      b.frame(x,.786,-2.899,0,()=>{
        print(0,-.296,.04,.592,.592,"dial");
        b.rod([-.048*sign,-.06,.055],[.13*sign,.137,.055],.017,red,"metal",6);
      });
    }
    b.block(0,0,-3.79,4.667,.302,.912,iron,"metal");
    gild(0,.296,-3.771,4.746,.061,1.023);
    surface.panel(b,0,.055,-3.318,4.58,.153,[45,1082,1071,1115]);
    b.block(0,.42,-4.029,.433,.83,.23,copper,"metal");gild(0,.414,-3.96,.21,.91,.195);
    ring(0,2.76,-4.03,1.209,.052,copper);ring(0,2.76,-4.015,.901,.061,gold);
    print(0,1.631,-4.101,2.258,2.258,"zodiac");
    for(let j=0;j<8;j++)b.frame(0,2.76,-3.986,0,()=>b.star(0,1.033,.01,.119,shine,copper),0,j*PI/4);
    if(P.inland)b.end(gears,"机芯背板",false);
    for(let i=0;i<2;i++){
      const z=-.89+i*1.88;
      scans.add("reservoir",3.08,0,z,1,1,1);
      b.frame(2.412,1.14,z,-Q,()=>{
        print(0,-.375,.183,.75,.75,"dial");
        b.rod([0,0,.214],[.154,.176,.214],.028,red,"stone",4);
      });
    }
    chest(-2.91,3.53,1.48,Q);
  }

  let globe,lightCut;
  function library(g){
    for(const x of [-1.91,1.91])scans.add("archive",x,.087,4.19,3.78,4.61,1.54,PI);
    const x=-2.53,z=.29;
    scans.add("armature",x,.08,z,1,1,1);
    const stand=new T.Group();g.add(stand);stand.position.set(x,2.24,z);
    stand.rotation.set(0,.71,-.414,"YXZ");
    globe=collection.mount(stand,"geography");globe.name="航图地球仪";
    for(let j=0;j<2;j++){
      const u=1.67+j*.72;
      b.frame(u,.11,2.26,0,()=>surface.shaft(b,0,0,0,[[0,.062,1241],[4.5,.062,1087]],6,"masonry",[308,351]),.335);
    }
    for(let n=0;n<12;n++)b.frame(1.62,.246+n*.33,2.3+n*.116,0,()=>{
      surface.shaft(b,0,0,0,[[0,.054,1051],[.098,.054,1018],[.722,.054,968],[.817,.054,948]],6,"masonry",[161,261]);
    },0,-Q);
    volumes(3.19,.09,2.49,6);scroll(3.06,.98,2.18,3);
    if(P.inland)b.end(g,"书梯与地球仪",false);
    b.frame(-4.44,0,-3.63,Q,()=>{brassFrame(0,1.53,.082,2.39,2.91);print(0,1.62,.13,2.19,2.72,"zodiac")});
    if(P.inland)b.end(wallFixture(g,"outer"),"书库星图",false);
  }
  function herb(x,y,z,h,kind=0){
    // Folded sprays use the foliage painted on the outer edge of the cabinet.
    const n=light?5:8;
    for(let j=0;j<n;j++){
      const a=j*2.399,dx=sin(a),dz=cos(a),w=h*(.12+.032*(j%3)),len=h*(.35+.047*j);
      const f=(t,s)=>[x+dx*len*t+s*dz*w*(t===.5?1:.045),y+t*h*(1.22-.056*j)-t*t*len*.48,z+dz*len*t-s*dx*w*(t===.5?1:.045)];
      const l=kind%4===0&&j%3===0?7:16,top=l===7?74:151;
      for(let i=0;i<2;i++){
        const t=i*.5;
        surface.patch(b,[f(t,-1),f(t,1),f(t+.5,1),f(t+.5,-1)],[[l,top+41-i*20],[l+31,top+41-i*20],[l+31,top+21-i*20],[l,top+21-i*20]],"botany");
      }
    }
  }
  function greenhouse(g){
    scans.add("botany",0,.076,3.99,5.73,4.17,2,PI);
    b.block(2.9,.09,.03,1.81,.521,4.69,0x91452a,"wood");
    b.frame(1.988,0,.03,-Q,()=>surface.panel(b,0,.154,0,4.64,.433,[54,238,413,309],"botany"));
    for(const y of [.164,.542])gild(2.9,y,.03,1.856,.061,4.73);
    b.block(2.9,.612,.03,1.684,.093,4.48,0x372516);
    for(let i=0;i<9;i++){
      const x=2.65+.5*(i%2),z=-1.97+i*.489;
      herb(x,.675,z,.867+random()*.853,i);
      if(i%2===1)vaseWithFlowers(x,.59,z,1.63,8);
    }
    for(const z of [-1.86,1.86])b.rod([3.536,.59,z],[3.536,2.744,z],.044,copper);
    b.rod([3.536,2.74,-1.872],[3.536,2.74,1.89],.042,gold);
    const droplets=new T.InstancedMesh(new T.OctahedronGeometry(1,0),craft.paints.glow.clone(),48);
    droplets.material.vertexColors=false;droplets.material.color.setHex(0xaafcff);
    droplets.frustumCulled=false;droplets.name="喷淋水滴";g.add(droplets);spray.mesh=droplets;
    spray.matrix=new T.Matrix4().makeScale(.016,.078,.016);
    for(const z of [-1.49,0,1.49]){
      b.rod([3.54,2.746,z],[2.72,2.746,z],.049,copper);
      b.lathe(2.74,2.49,z,[[0,.231],[.153,.064,teal],[.31,.053,gold]],9);
      for(let n=0;n<16;n++){
        const x=2.74+random()*.34-.17;
        spray.push({x,z,a:random()*TAU,start:random()});
      }
    }
    urn(-3.01,.082,-3.51,.72,1.1,0xad6848);herb(-3.01,1.08,-3.51,1.829,2);
    if(P.inland)b.end(g,"花槽与喷淋架",false);
    for(const t of [-1,1]){
      const x=t*3.01;
      for(const v of [-2.99,2.39]){
        chain(x,4.077,v,1.64);
        b.lathe(x,3.62,v,[[0,0],[.12,.342,teal],[.39,.55,copper],[.53,.53,gold]],12);
        herb(x,4,v,1.03,t===1?3:0);
        for(let k=0;k<8;k++){
          const a=k*PI/4,l=.417+random()*.921;
          const X=x+.53*sin(a),Z=v+.53*cos(a);
          const u=.102*cos(a),w=.102*sin(a);
          surface.patch(b,[[X-u,4.12,Z+w],[X+u,4.12,Z-w],[X+u*.033,4.11-l,Z-w*.033],[X-u*.033,4.11-l,Z+w*.033]],
            [[17,159],[44,159],[36,191],[17,191]],"botany");
        }
      }
    }
    if(P.inland)b.end(ceilings[3],"吊篮",false);
  }
  function quarters(g){
    scans.add("cabin",-.64,.092,-3.089,3.88,3.94,3.879,0);
    scans.add("ledger",-3.277,.086,1.723,2.855,1.723,1.365,Q);
    chest(2.71,3.49,1.941);
    b.block(-3.17,.13,-3.81,1.06,.893,1.17,oak,"wood");
    surface.panel(b,-3.17,.136,-3.215,1.04,.873,[45,1170,500,1352]);
    for(const y of [.11,.986])gild(-3.17,y,-3.81,1.11,.073,1.222);
    volumes(-3.17,1.064,-3.946,2);candle(-3.17,1.366,-3.91,1.44);
    const bulb=craft.batch();surface.lantern(bulb,0,-.23,0,1.12);
    const bracket=wallFixture(g,"north");
    lightCut=bulb.end(bracket,"床头灯",false);lightCut.position.set(-3.17,2.219,-3.91);
    if(P.inland)b.end(g,"床头柜",false);
    chain(-3.17,2.71,-3.91,2.958);
    if(P.inland)b.end(bracket,"灯链",false);
    b.frame(2.888,0,-5.017,0,()=>{
      b.block(0,1.946,0,2.51,1.961,.114,oak,"wood");
      brassFrame(0,1.981,.086,2.436,1.867,.089);
      b.face([-1.086,2.102,.13],[1.086,2.102,.13],[1.086,3.712,.13],[-1.086,3.712,.13],0xffffff,"atlas",[0,0,1,0,1,1,0,1]);
      for(const a of [-1,1])for(const j of [2.012,3.79])b.star(a*1.174,j,.132,.135,shine,copper);
    });
    if(P.inland)b.end(wallFixture(g,"north"),"领航图",false);
  }
  function telescope(g){
    scans.add("nocturne",0,.094,-4.109,3.656,1.936,1.578,0);
    const x=2.5;
    for(let i=0;i<3;i++)b.frame(x,.09,0,i*TAU/3,()=>{
      b.rod([0,0,1.136],[0,2.45,0],.135,oak,"wood",8,.088);
      for(const h of [.033,.19,1.34,2.06]){
        const p=t=>[0,t,1.136*(1-t/2.45)];
        b.rod(p(h),p(h+.09),.161,gold,"metal",9);
      }
      b.rod([0,.62,.839],[0,.76,0],.049,gold,"metal",8);
    });
    b.lathe(x,2.17,0,[[0,.27],[.127,.32,gold],[.21,.186,teal],[.41,.319,copper],[.493,.287,gold]],14);
    b.frame(x,2.825,0,Q,()=>{
      b.frame(0,0,0,0,()=>surface.shaft(b,0,0,0,[[-1.73,.212,1387],[-1.58,.224,1355],[-1.47,.197,1325],
        [.44,.351,1040],[.53,.38,1026],[1.43,.43,587],[1.59,.471,506],[1.73,.442,461]],light?10:16,"gate",[9,34]),Q);
      b.arc(0,0,1.742,0,.44,.012,0x37b6c5,"glow",0,TAU,16);
      b.arc(0,0,-1.742,0,.207,.012,0x123861,"metal",0,TAU,12);
      bead(.055,.031,-1.767,.061,.029,0xe0f3ff,"glow",6);
      b.rod([0,.409,-.89],[0,.409,.846],.084,shine,"metal",10,.128);
      for(let j=-6;j<=6;j++){
        const z=1.119+j*.024;
        b.rod([0,0,z],[0,0,z+.008],.404,gold,"metal",18);
      }
      for(const j of [-.723,.657])b.rod([0,0,j],[0,.409,j],.063,copper);
    },-.305);
    surface.seal(b,x,2.635,.53,.543);
    if(P.inland)b.end(g,"观星镜",false);
    print(0,1.566,-5.006,3.93,3.912,"zodiac");
    ring(0,3.537,-4.97,1.953,.052,gold,72);
    if(P.inland)b.end(wallFixture(g,"north"),"观星图",false);
    for(let j=0;j<18;j++){
      const x=(random()-.5)*6.218,z=-3+random()*4,h=4.13+random();
      b.rod([x,h,z],[x,5.78,z],.007,gold,"metal",4);
      bead(x,h-.097,z,.184,.095,0xffdf8f,"glow",7);
    }
    if(P.inland)b.end(ceilings[5],"星幕吊饰",false);
    urn(-2.98,.091,3.57,.594,1.195,teal);
    for(let j=0;j<12;j++){
      const a=TAU*j/12;
      const q=t=>[-2.98+t*.5*sin(a),1.087+t*(1+random()*.28),3.57+t*.5*cos(a)];
      b.rod(q(.11),q(1),.082,bone,"stone",7);
    }
  }

  // Recessed panelled soffits and arcade spandrels carry the two bridges.
  for(const s of [-1,1]){
    for(const [z,y,x] of [[-15,H,20],[8,H*2,21]]){
      for(let j=-1;j<=1;j++){
        b.block(s*x,y-.582,z+1.8*j,7.87,.137,.18,dark,"wood");
        gild(s*x,y-.593,z+1.8*j,7.8,.061,.081);
      }
    }
    b.frame(19.31*s,0,-16.91,0,()=>{
      for(const v of [-1,1]){
        b.arc(0,1.41,.188*v,4.367,4.64,.227,stone,"stone",0,PI,32);
        b.arc(0,1.41,.244*v,4.367,4.46,.244,gold,"metal",0,PI,32);
      }
    });
  }
  const soffits=P.inland?b.end(root,"外廊桥拱"):null;
  // Double-sided signs face the two walks around the atrium.
  for(const r of rooms){
    const {y,s,k}=r;
    // Signs suspended from a removed ceiling would hang in midair.
    // The game already has an identical plaque at each door.
    if(!P.inland)for(const z of [-6.46,6.46])b.frame(s*12.61,y,z,0,()=>{
      for(const v of [-1,1])chain(v*1.176,4.49,0,1.31);
      for(const a of [0,PI])b.frame(0,0,-.79*(a?-1:1),a,()=>plaque(r,3.79));
    });
    for(const t of [-1,1]){
      floorArt(s*14.11,y+.052,t*7.84,4.74,5.38,"textile"+(k===2?2:k===1?1:0));
    }
    for(const z of [-4.93,1.02]){
      b.frame(17.625*s,y,z,-s*Q,()=>{
        b.block(0,1.348,.068,1.578,3.183,.093,oak,"wood");
        brassFrame(0,1.393,.131,1.481,3.098,.063);print(0,1.509,.172,1.271,2.834,"textile"+(k===2?2:s<0?0:1));

      });
    }
  }
  b.end(root,"海桥托拱与引路牌");
  const ceilings=[],covers=[],fixtures=[],equipment=new WeakSet();
  for(const r of rooms){
    const shellGroup=new T.Group();shellGroup.position.set(r.x,r.y,-2);shellGroup.name=r.name+" · 门厅";root.add(shellGroup);
    shell(r);b.end(shellGroup,"临海窗及外墙");
    if(P.inland){
      // Seal an unoccupied wing at sill height when it would hide the
      // player. The actual floor and all six furnished interiors stay put.
      b.block(0,.811,0,9.88,.136,11.2,oak,"wood");
      for(const j of [-1,1]){
        gild(4.27*j,.947,0,.049,.008,9.62);gild(0,.947,4.81*j,8.57,.008,.049);
      }
      covers[r.i]=b.end(shellGroup,"侧厅封顶",false);
      covers[r.i].visible=false;
    }
    const g=new T.Group();shellGroup.add(g);g.name=r.name;nodes.push(g);
    paneling(r,g);
    if(P.inland)ceilings[r.i]=b.end(g,"藻井与吊灯",false);
    const firstProp=g.children.length;
    [dining,engine,library,greenhouse,quarters,telescope][r.i](g);
    b.end(g,"灯具与陈设",false);scans.end(g);
    if(P.inland)for(const o of g.children.slice(firstProp)){
      o.traverse(node=>equipment.add(node));
      const side=mounts.get(o)||({botany:"south",archive:"south",chimney:"north",cabin:"north","炉膛火光":"north"})[o.name];
      if(side)fixtures.push({o,r,side});
    }
  }
  function section(room,p,eye,cut,lowered,sliceY){
    if(!P.inland)return;
    if(soffits)soffits.visible=!cut;
    const current=cut&&P.roomAt(p.x,p.y,p.z);
    for(const r of rooms){
      ceilings[r.i].visible=room===r;
      covers[r.i].visible=cut&&lowered===r.s&&sliceY===r.y;
      if(cut&&current!==r)nodes[r.i].visible=false;
    }
    for(const {o,r,side} of fixtures){
      o.visible=!!room||!cut||(side==="outer"?(eye.x-r.x)*r.s<4.85:
        side==="north"?eye.z>r.z-5.5:eye.z<r.z+5.5);
    }
  }
  const pool=new T.PointLight(0,0,9,1.7);root.add(pool);
  let last=0,clock=0,turn=0,flow=0;
  const hues=[0xff8d39,0x59ceff,0xffce73,0xb7ffe1,0xffae60,0x84b5ff];
  const focals=[[0,1.42,-2.38],[0,3.59,-1.35],[-1.21,3.74,1.64],[1.39,2.81,1],[-2.76,2.03,-2.95],[1.51,3.94,0]];
  function tick(t,opens,p,overview){
    const dt=max(0,min(t-last,.1));last=t;
    clock+=dt*(actions[1]?5:1);
    turn+=dt*(actions[2]?1.25:.036);
    flow+=dt;
    globe.rotation.y=turn-1.91;
    for(const {p:wheel,offset,speed} of clocks)wheel.rotation.z=offset+clock*speed;
    lightCut.visible=!actions[4];
    for(const f of fire){f.seconds.value=t;f.strength.value=+actions[0]}
    spray.mesh.visible=actions[3];
    if(actions[3]){
      for(let i=0;i<spray.length;i++){
        const {x,z,a,start}=spray[i],v=(flow*1.68+start)%1;
        spray.matrix.setPosition(x+v*.41*cos(a),2.412-1.33*v*v,z+v*.54*sin(a));
        spray.mesh.setMatrixAt(i,spray.matrix);
      }
      spray.mesh.instanceMatrix.needsUpdate=true;
    }
    const sealed=p&&!P.inland&&!overview&&P.roomAt(p.x,p.y,p.z);
    const closed=sealed&&opens[sealed.inner]===0&&opens[sealed.outer]===0;
    pool.intensity=0;
    for(const r of rooms){
      const local=p&&abs(r.y-p.y)<.8&&abs(r.x-p.x)<6.5&&abs(r.z-p.z)<7.38;
      nodes[r.i].visible=closed?r===sealed:!p||!overview&&(local||opens[r.inner]>0||opens[r.outer]>0||
        abs(p.x-r.x)<13.7&&abs(p.z-r.z)<15.6&&abs(p.y-r.y)<(P.inland?3.2:7.5));
      if(local){
        const [u,v,w]=focals[r.i];
        pool.color.setHex(hues[r.i]);pool.position.set(r.x+u,r.y+v,r.z+w);
        pool.intensity=r.i===4&&actions[4]?0:r.i===0?(actions[0]?18:8)+1.1*sin(9*t):r.i===4?10:8;
      }
    }
  }
  function interact(r){actions[r.i]=!actions[r.i];return actions[r.i]}
  function clear(){actions.fill(false)}
  return {tick,actions,interact,clear,section,equipment};
}
