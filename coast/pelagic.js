"use strict";
(()=>{
  const {register,tint,blend,smooth,TAU}=TideFauna;
  const {cos,sin,PI,abs,min,max,pow,sqrt,exp}=Math;
  const manta=sail=>({root,joint,sweep,grid,vertex,cord,dot,rank})=>{
    const fins=[], spine=joint([0,1,0],root);
    for(const s of [-1,1]){
      const middle=joint([s*.33,1.077,0],spine);
      const tip=joint([s*1.08,1,-.07],middle);
      fins.push({s,middle,tip});
    }
    const ink=sail?0x303047:0x12334d, sea=sail?0x716c87:0x197889;
    const glint=sail?0xffd17e:0x70f3e3, lip=sail||rank?0xffc456:0xdce7c6;
    // Leading edge, camber and the scalloped trailing edge belong to the
    // same two-sided membrane. The wing bones bend it continuously.
    function wing(q,t,side){
      const r=abs(q),cx=exp(-42*r*r),lean=pow(r,1.37);
      const width=pow(max(0,1-r),.67);
      const leading=.741-.977*lean+.208*cx+.044*sin(r*PI*2);
      const trailing=-.253-width*(.166+.554*exp(-r*4.25)+.054*sin(r*15));
      const z=trailing*(1-t)+leading*t;
      const h=(.058+.218*cx)*pow(sin(t*PI),.67)*width;
      const y=1.04+.23*lean+.078*sin(t*PI)+.047*sin(r*9-1.3*t)+h*side;
      const x=1.962*q;
      return [x,y,z];
    }
    const bind=q=>{
      const {middle,tip}=fins[q<0?0:1];
      return abs(q)<.44?[spine,middle,smooth(.11,.37,abs(q))]:[middle,tip,smooth(.44,.81,abs(q))];
    };
    for(const side of [1,-1]){
      grid(82,34,(u,t)=>{
        const q=2*u-1,r=abs(q),v=wing(q,t,side);
        let c=side===1?blend(ink,sea,.27+.67*sin(PI*t)*smooth(.03,.4,r)):blend(0x728f96,0xfff3d5,t);
        const crest=.8-r*.19-.23*sin(5.6*r);
        const swirl=.186+.155*sin(4.4*r)+.074*cos(7*r);
        const stripe=smooth(.037,0,abs(t-crest))*.82+smooth(.026,0,abs(t-swirl))*.56;
        const waves=smooth(.75,.99,cos(55*r-t*5.3))*.34*smooth(.52,.16,t)*smooth(.13,.43,r);
        let emission=0;
        if(side===1){
          const sparkle=smooth(.72,.97,sin(t*39+cos(r*15)*1.7)*cos(r*54))*smooth(.075,.23,r);
          const stripeMask=smooth(.09,.205,r)*smooth(.96,.7,r);
          c=blend(c,glint,stripe*stripeMask+waves+sparkle);
          emission=stripe*stripeMask*.33+sparkle*.64;
        }
        c=blend(c,lip,max(smooth(.948,1,t),smooth(.072,.021,t),smooth(.931,.99,r)));
        vertex(v,c,bind(q),2,emission);
      },false,side===1);
    }
    const whipA=joint([0,1.03,-.628],spine),whipB=joint([0,1.025,-1.41],whipA);
    sweep([[0,1.031,-.47,.142,.087],[0,1.032,-.807,.094,.06],[0,1.031,-1.071,.052,.044],
      [.043,1.013,-1.41,.035],[.098,1.074,-1.758,.025],[.1,1.268,-2.039,.014],[.021,1.473,-2.216,.001]],
      (x,y,v)=>blend(ink,glint,smooth(.62,1,v)),v=>v<.38?[spine,whipA,smooth(.08,.34,v)]:[whipA,whipB,smooth(.433,.813,v)],{n:9,steps:4,coat:2});
    for(const s of [-1,1]){
      const p=wing(s*.099,.816,1);
      dot([p[0],p[1]-.014,p[2]],[.094,.061,.111],ink,spine,2);
      dot([p[0]+s*.058,p[1]+.012,p[2]+.05],[.049,.04,.061],0x071822,spine,3);
      dot([p[0]+s*.079,p[1]+.02,p[2]+.077],[.03,.018,.036],0xfcb847,spine,3,.9);
      sweep([[s*.102,1.056,.74,.077,.069],[s*.201,1.067,.886,.092,.084],
        [s*.287,1.152,1.047,.082,.069],[s*.287,1.258,1.131,.063,.055],
        [s*.189,1.353,1.149,.039,.034],[s*.13,1.344,1.089,.002,.002]],
        (u,v,t)=>blend(sea,lip,smooth(.33,1,t)),spine,{axis:[1,0,0],n:13,steps:4,coat:2});
      for(let j=0;j<4;j++)cord([[s*.063,.956,.647-.085*j],[s*.173,.911,.614-.085*j],[s*.266,.942,.595-.084*j]],
        [.002,.014,.003],ink,spine);
      for(let j=0;j<7;j++){
        const a=s*(.28+j*.081);
        const [x,y,z]=wing(a,.713+.083*cos(j*.9),1);
        dot([x,y+.005,z],[.025,.017,.031],glint,bind(a),3,.63,7);
      }
      if(sail||rank) {
        const base=wing(s*.94,.52,1);
        const {tip}=fins[s>0?1:0];
        sweep([[...base,.066,.039],[s*2.04,1.32,-.39,.097,.036],[s*2.08,1.43,-.668,.066,.031],
          [s*2.06,1.45,-.932,.034,.022],[s*1.9,1.358,-1.251,.001,.001]],(x,y,v)=>blend(lip,sea,v),tip,{n:9,coat:1});
      }
    }
    sweep([[0,1.12,-.247,.064,.23],[0,1.285,-.351,.053,.19],[0,1.474,-.529,.024,.109],[0,1.555,-.664,.002,.001]],
      (x,y,t)=>blend(sea,lip,t*t),spine,{n:11,coat:2});
    return(b,{time,move,ready,snap,stagger,strike,hit,kick,lag,twist,localX,localZ,fall})=>{
      const phase=3.27*time+.46*sin(time*2.3);
      b[spine].position.y+=.105*sin(phase)-.075*hit-.397*stagger+.13*ready;
      b[spine].rotation.x=.083*sin(phase+1.14)-ready*.21+strike*.321;
      b[spine].rotation.z=.06*sin(time*1.57)+.09*hit;
      b[spine].rotation.z-=kick*(.42*twist+.28*localX);
      b[spine].rotation.x+=.35*localZ*kick-.51*fall;
      b[spine].rotation.y+=.28*twist*lag;
      b[spine].position.y+=.17*kick-.36*lag;
      for(const {s,middle,tip} of fins){
        b[middle].rotation.z=s*(.26*sin(phase-.3)*(1-.77*stagger)+.39*ready-.223*strike-.047*stagger);
        b[tip].rotation.z=s*(.37*sin(phase-1.5)*(1-.81*stagger)+.1*move+.27*ready-.19*strike-.37*snap);
        b[middle].rotation.z+=s*(.56*kick-.39*lag);
        b[tip].rotation.z-=s*(.52*kick-.82*lag+.57*fall);
      }
      b[whipA].rotation.y=.26*sin(phase*.66);
      b[whipA].rotation.y-=twist*lag*.66;
      b[whipB].rotation.y=.58*sin(phase*.66-1.13);
      b[whipB].rotation.x=.18*cos(phase*.61);
    };
  };
  register("ray",manta(false));register("skipper",manta(true));

  register("snail",({root,joint,sweep,vertex,grid,dot,cord,rank})=>{
    const shell=joint([0,.48,-.118],root),face=joint([0,.311,.55],root),eyes=[];
    const jade=0x53a697, under=0xd2c581,shadow=0x19444c;
    sweep([[.057,.083,-1.098,.003,.006],[.049,.124,-.762,.283,.117],[0,.193,-.445,.453,.166],
      [0,.222,-.115,.548,.196],[0,.25,.328,.497,.192],[0,.313,.623,.369,.237],
      [0,.429,.836,.334,.229],[0,.431,1.036,.231,.13],[0,.426,1.13,.003,.002]],
      (x,y,v,u)=>tint(blend(under,jade,smooth(-.61,-.11,y)),.84+.125*sin(u*TAU*12)+.065*cos(121*v)),
      v=>[root,face,smooth(.5,.8,v)],{n:27,steps:4,coat:2});
    // Two faces of a single vaulted, closed shell. A spiral ridge wraps out
    // from the depressed umbilicus to the gold lip along the dorsal seam.
    for(const s of [-1,1]){
      grid(62,38,(u,t)=>{
        const a=TAU*u, q=t*PI*.5, r=sin(q), x=cos(q);
        const path=TAU*(r*1.84-u);
        const ridge=pow(.5+.5*cos(path),8)*smooth(.02,.24,r)*smooth(.97,.72,r);
        const flute=cos(a*23-r*4)*smooth(.52,.88,r);
        const depth=x*(.364+.2*smooth(0,.4,r)+.051*ridge+.009*flute);
        const radius=r*(.788+.058*cos(a-1.05)+.012*flute);
        const night=blend(shadow,0x599e9a,.38+.34*cos(path-.46)+.084*flute);
        const pearl=rank?blend(night,0x7e64bd,.54):night;
        const enamel=blend(pearl,rank?0xffde9f:0xf3cf86,Math.min(1,ridge*.99+smooth(.935,.985,r)*.94));
        const vein=smooth(.42,.57,r)*smooth(.96,.79,r)*pow(.5+.5*cos(21*a+5.1*r+sin(13*r)),5);
        vertex([s*depth,.986+sin(a)*radius,-.177+cos(a)*radius],
          tint(blend(enamel,rank?0xedd6ff:0x84d8ba,vein*.58),.98+.082*sin(a*53+r*4)),shell,2,vein*(rank?.38:.08));
      },true,s===1);
      for(let j=0;j<10;j++){
        const a=.04+j*.314,c=cos(a),v=sin(a);
        const horn=rank?1.024:.907;
        sweep([[s*.184,.986+.71*v,-.177+.71*c,.072],
          [s*.135,.986+.844*v,-.177+.841*c,.081],
          [s*.104,.986+horn*v,-.214+horn*c,.003]],
          (x,y,t)=>blend(0x36787b,0xeac887,t),shell,{n:7,coat:2});
      }
      const eye=joint([s*.177,.571,.864],face);eyes.push({eye,s});
      sweep([[s*.162,.513,.849,.059],[s*.212,.692,.926,.056],[s*.268,.837,1.032,.037],
        [s*.31,.93,1.147,.042]],(x,y,t)=>blend(shadow,jade,1-t*.9),eye,{n:10});
      dot([s*.304,.939,1.158],.067,shadow,eye,3);
      dot([s*.31,.949,1.208],.038,0xfbd379,eye,3,.53);
      cord([[s*.168,.437,1.043],[s*.309,.427,1.148],[s*.428,.473,1.207]],[.046,.025,.003],jade,face);
      for(let j=0;j<5;j++){
        const z=.367-.182*j;
        dot([s*(.504-.015*abs(j-2)),.288,z],[.044,.027,.046],0x97ecd2,root,2,.33,7);
      }
    }
    return (b,{time,ready,lightPrep,snap,strike,stagger,travel,hit,kick,lag,twist,localX,localZ,fall})=>{
      b[face].rotation.x=.103*cos(3.2*time)-.39*ready+.54*strike+.29*stagger;
      b[shell].rotation.x=.056*cos(travel*5)+.158*hit+.19*stagger;
      b[shell].rotation.z=.054*sin(time*3.14);
      b[shell].rotation.z-=(.34*localX+.24*twist)*kick;
      b[shell].rotation.x+=.39*kick-.25*lag;
      b[shell].rotation.y+=.42*twist*lag;
      b[face].position.z-=.32*kick;
      b[face].position.z+=.18*snap-.23*lightPrep;
      b[face].rotation.x+=.42*lag+.3*fall;
      for(const {eye,s}of eyes)b[eye].rotation.z=s*(.092*sin(time*2+s)+.21*ready-.32*hit);
    };
  });
})();
