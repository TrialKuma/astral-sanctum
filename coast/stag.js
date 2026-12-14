"use strict";
(()=>{
  const {tint,blend,smooth,TAU}=TideFauna;
  const {sin,cos,PI,abs,max,pow}=Math;
  TideFauna.register("stag",({joint,sweep,cord,vanes,dot,rank,stretchLegs})=>{
    const chest=joint([0,1,.34],0),neck=joint([0,1.24,.55],chest);
    const skull=joint([0,1.86,.88],neck),tail=joint([0,1.27,-.76],0);
    const hide=rank?0x914529:0xaf5625, back=0x50291f,straw=0xe6a55a,ivory=0xffe1a3;
    const legs=[],ears=[];
    // One skin from the haunches over the shoulder and up to the poll. Sections
    // turn with the spine, so the throat and nape remain joined on a charge.
    const body=[
      [0,1.09,-.897,.004,.028],[0,1.09,-.81,.212,.231],[0,1.106,-.655,.313,.318],
      [0,1.081,-.435,.316,.328],[0,1.047,-.23,.282,.306],[0,1.024,.003,.29,.316],
      [0,1.031,.228,.323,.36],[0,1.062,.405,.317,.365],[0,1.13,.532,.275,.303],
      [0,1.29,.62,.232,.275],[0,1.459,.666,.204,.24],[0,1.62,.733,.177,.206],
      [0,1.762,.798,.149,.17],[0,1.89,.872,.123,.12],[0,1.94,.931,.02,.042]
    ];
    sweep(body,(x,y,v,u,p)=>{
      const n=smooth(.48,.79,v);
      const bib=smooth(.578,.81,v+.018*cos(119*u))*smooth(-.635,-.963,y-.09*cos(76*u)-.049*sin(85*v));
      const flank=blend(hide,straw,.25+sin(v*11)*.1);
      let c=blend(flank,back,smooth(.23,1,y)*.92+n*.38);
      c=blend(c,0xffdfad,smooth(-.45,-.9,y)*(1-n)*.95);
      c=blend(c,0x542b21,n*.74);c=blend(c,ivory,bib*(.85+.135*cos(108*u+10*v)));
      const stars=sin(p[2]*37+.75*sin(p[1]*29)+.56*sin(p[2]*20))*cos(31*p[1]+.44*cos(p[2]*13));
      if(v>.118&&v<.55&&y>-.12&&y<.78)c=blend(c,ivory,smooth(.53,.82,stars)*.87);
      if(v<.136)c=blend(c,0xf6d899,smooth(.14,.035,v)*.85);
      return tint(c,1-.12*cos(39*v+.8*y));
    },v=>v<.6?[0,chest,smooth(.33,.58,v)]:[chest,neck,smooth(.61,.83,v)],
    {n:44,steps:6,coat:4,shape:(p,x,y,v,u,center)=>{
      // Spread the turn over the whole withers so the inner skin cannot fold.
      const angle=1.24*smooth(.271,.736,v)-.46*smooth(.796,1,v);
      p[1]=center[1]+center[4]*y*cos(angle);
      p[2]=center[2]-center[4]*y*sin(angle);
      p[0]*=1-.07*cos(31*v)*smooth(.15,.49,v)*smooth(.84,.56,v);
      if(v>.52){
        const ruff=smooth(.52,.64,v)*smooth(.87,.674,v)*pow(max(0,-y),4);
        p[1]-=.042*ruff;p[2]+=(.058+.014*cos(102*u))*ruff;
      }
    }});
    // A tapering face with flat cheek planes, dark eye stripes and a soft muzzle.
    sweep([[0,1.844,.714,.007,.027],[0,1.858,.805,.134,.172],[0,1.854,.921,.196,.222],
      [0,1.843,1.03,.181,.188],[0,1.794,1.152,.129,.132],[0,1.731,1.283,.102,.099],
      [0,1.706,1.359,.102,.075],[0,1.703,1.385,.009,.017]],
    (x,y,v)=>{
      const c=blend(0xc4773c,0x4c291f,smooth(.04,.92,y)*.75+smooth(.65,.98,v)*.35);
      return blend(c,0xffe1ae,smooth(-.14,-.77,y)+smooth(.64,.98,v)*.48);
    },skull,{n:22,steps:3,coat:4});
    sweep([[0,1.745,1.31,.037,.018],[0,1.735,1.358,.101,.054],[0,1.726,1.401,.083,.044],
      [0,1.715,1.418,.01,.008]],0x231d20,skull,{coat:3,n:14});
    cord([[0,1.291,-.685],[0,1.313,-.866],[0,1.205,-.946],[0,1.071,-.951]],
      [.029,.094,.081,.004],(x,y,v)=>blend(0x5b3322,ivory,smooth(.24,.86,v)),tail,{n:12,coat:4});
    for(const s of [-1,1]){
      const ear=joint([s*.13,1.965,.87],skull);ears.push([s,ear]);
      sweep([[s*.11,1.955,.868,.03,.02],[s*.22,2.001,.807,.096,.055],
        [s*.358,2.043,.732,.096,.052],[s*.514,2.067,.662,.004,.002]],
        (x,y,v)=>blend(blend(0x572a24,0xc5874a,smooth(.3,.74,v)),ivory,smooth(.55,.92,x)*.93),
        ear,{n:12,axis:[0,0,1],coat:4});
      cord([[s*.149,1.973,.914],[s*.265,2.022,.824],[s*.385,2.05,.748],[s*.486,2.068,.683]],
        [.008,.041,.025,.002],0x633b2e,ear,{n:8,axis:[0,1,0],coat:4});
      cord([[s*.136,1.943,.94],[s*.182,1.92,1.011],[s*.149,1.876,1.113]],
        [.012,.031,.008],0xf5ba74,skull);
      cord([[s*.177,1.889,.963],[s*.173,1.868,1.045],[s*.123,1.808,1.159]],
        [.011,.044,.004],0x3b201a,skull);
      dot([s*.176,1.88,1.037],[.029,.035,.045],0x211615,skull,3);
      dot([s*.198,1.884,1.055],[.014,.023,.021],0xe18d2a,skull,3,.4);
      dot([s*.207,1.889,1.067],.009,0xfff8be,skull,3,1.5,6);
      dot([s*.062,1.732,1.397],[.018,.011,.012],0x090905,skull);
      cord([[s*.118,1.754,1.169],[s*.097,1.691,1.274],[s*.091,1.684,1.352],[s*.016,1.682,1.394]],
        [.001,.008,.007,.002],0x4b261c,skull,{n:6,axis:[0,1,0]});
      // Forking beams sweep back before curling forward. Their ridges follow
      // the grain from a dark velvet base to the pale tips.
      function antler(data,root=false){
        const points=data.map(([x,y,z,w])=>[s*x,2+(y-2)*(rank?1.14:1),z,w]);
        sweep(points,(x,y,v,u)=>tint(blend(root?0x513123:0xa66838,0xffda8b,smooth(0,.86,v)),
          .83+.21*sin(u*TAU*4)+.25*v),skull,{n:9,steps:3,axis:[0,0,1]});
      }
      antler([[.101,1.97,.862,.072],[.167,2.098,.80,.084],[.274,2.186,.701,.066],
        [.396,2.25,.56,.059],[.568,2.36,.425,.048],[.71,2.506,.38,.034],
        [.768,2.631,.425,.024],[.757,2.754,.529,.002]],true);
      antler([[.169,2.093,.795,.058],[.20,2.19,.932,.046],[.225,2.314,1.024,.03],[.23,2.428,1.014,.002]]);
      antler([[.36,2.236,.592,.055],[.418,2.339,.702,.044],[.47,2.50,.80,.028],[.46,2.638,.807,.002]]);
      antler([[.562,2.361,.437,.043],[.565,2.519,.482,.039],[.565,2.672,.595,.024],[.527,2.764,.641,.002]]);
      antler([[.679,2.471,.394,.038],[.817,2.518,.376,.029],[.931,2.649,.388,.002]]);
      if(rank)antler([[.404,2.25,.551,.052],[.457,2.299,.278,.041],[.486,2.428,.137,.028],[.472,2.559,.122,.002]]);
      for(let j=0;j<14;j++){
        const v=j/14;
        vanes(s*(.173+.417*v),2.129+.218*v,.786-.342*v,j*2.4,.109+.072*sin(j*7)**2,.031,.02+.09*sin(j*5)**2,
          [0x41542d,0x789135,0xbcad4c][j%3],skull);
      }
      for(const front of [false,true]){
        const z=front?.418:-.572;
        const pivot=joint([s*.205,1.135,z],front?chest:0);
        const knee=joint([s*.222,.576,z+(front?-.033:-.104)],pivot);
        const foot=joint([s*.221,.176,z-.052],knee);
        legs.push({s,front,pivot,knee,foot});
        const leg=front?[
          [s*.124,1.244,.315,.042,.058],[s*.18,1.035,.387,.139,.191],[s*.215,.86,.409,.111,.144],
          [s*.229,.674,.406,.071,.082],[s*.231,.551,.39,.062,.077],[s*.226,.407,.382,.043,.058],
          [s*.22,.214,.374,.042,.046],[s*.22,.151,.392,.055,.061],[s*.22,.078,.453,.039,.052]
        ]:[
          [s*.119,1.278,-.624,.058,.069],[s*.16,1.091,-.608,.164,.212],[s*.184,.903,-.545,.152,.213],
          [s*.209,.752,-.501,.107,.145],[s*.22,.552,-.665,.069,.097],[s*.218,.457,-.691,.049,.058],
          [s*.217,.228,-.632,.043,.05],[s*.217,.15,-.602,.056,.062],[s*.218,.082,-.558,.041,.05]
        ];
        sweep(leg,(x,y,v)=>{
          const shoulder=blend(hide,back,smooth(.28,.025,v)*.61);
          return blend(blend(shoulder,straw,.044+.14*y),0x382620,smooth(.36,.81,v));
        },v=>v<.27?[front?chest:0,pivot,smooth(.075,.27,v)]:
          v<.68?[pivot,knee,smooth(.411,.575,v)]:[knee,foot,smooth(.74,.92,v)],
          {n:13,steps:3,coat:4,shape:(p,x,y,v,u,center)=>{
            // Keep consecutive rings in order through the tight bend at the hock.
            p[1]=center[1]+(p[1]-center[1])*.23;
            p[2]=center[2]+center[4]*y;
          }});
        for(const toe of [-1,1]){
          const x=s*.22+.029*toe,z=front?.447:-.553;
          sweep([[x,.135,z-.02,.013,.023],[x,.09,z,.037,.062],[x,.03,z+.02,.042,.087],
            [x,.006,z+.019,.039,.086],[x,.005,z+.019,.001,.001]],0x261d1b,foot,{steps:1,n:9});
        }
      }
    }
    stretchLegs(.136);
    return (b,{time,travel,move,ready,strike,snap,lightPrep,action,hit,stagger,kick,lag,twist,localX,localZ,cut,point,fall})=>{
      const phase=travel*TAU/1.42,breath=sin(time*2.36);
      b[chest].rotation.x=.038*move*sin(phase*2)-.025*breath+.13*ready-.12*hit+.38*stagger;
      b[neck].rotation.x=-.047*breath+.075*sin(phase*2)*move+1.04*ready+.11*strike+.48*stagger;
      b[skull].rotation.x=.046*sin(time*1.76)+.395*ready-.13*hit;
      b[skull].rotation.y=sin(time*1.36)*.112*(1-ready);
      b[tail].rotation.y=.27*sin(time*4)+.48*move*sin(phase);
      b[chest].rotation.x+=(localZ*.18-.12)*kick+.43*fall;
      b[chest].rotation.y+=(.22*twist+.14*localX)*kick;
      b[chest].rotation.z-=(.16*localX+cut*.19)*kick;
      b[chest].position.z-=.12*point*kick;
      b[chest].position.y-=(point*.082+Math.max(0,cut)*.072)*kick;
      b[neck].rotation.x+=.43*lightPrep-.32*snap;
      b[skull].rotation.y+=.48*snap-.23*lightPrep;
      b[neck].rotation.x+=(-.36-.16*point)*kick+.22*lag;
      b[neck].rotation.y+=cut*.32*kick;
      b[skull].rotation.x+=point*(.24*kick-.26*lag);
      b[neck].rotation.y+=twist*.28*lag;
      b[skull].rotation.x-=.27*lag;
      b[skull].rotation.z+=.25*twist*lag;
      b[tail].rotation.x+=.62*kick;
      for(const [s,i] of ears)b[i].rotation.z=s*(.09*sin(time*3+s)+.54*ready+.24*pow(max(0,sin(time*4+s)),12));
      for(const {s,front,pivot,knee,foot} of legs){
        const a=phase+(s>0?0:PI)+(front?0:PI),lift=max(0,sin(a))*move;
        b[pivot].rotation.x=.34*cos(a)*move+(front?-.32:.27)*lift+(front?-.17:.22)*ready;
        b[knee].rotation.x=(front?.76:-.74)*lift+(front?.22:-.29)*ready;
        b[foot].rotation.x=lift*.33-.18*move*cos(a);
        if(action==="Charge_Dash"&&front&&s>0){
          b[pivot].rotation.x+=.34*ready*sin(time*24);
          b[knee].rotation.x+=.34*ready;
        }
        b[pivot].rotation.x+=(front?-.21:.12)*kick;
        b[knee].rotation.x+=(front?.34:-.2)*lag+(front?.88:-.64)*fall;
      }
    };
  });
})();
