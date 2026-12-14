"use strict";
(()=>{
  const {register,tint,blend,smooth,TAU}=TideFauna;
  const {sin,cos,abs,max,PI,pow}=Math;
  const shellfish=bell=>({root,joint,sweep,grid,vertex,cord,ring,dot,rank})=>{
    const body=joint([0,.53,0],root), claws=[],feet=[];
    const rim=bell?0xe5b86d:0xffb85a, flank=bell?0x427c77:rank?0xc73b22:0xcc4125;
    const red=bell?0x315650:0x97251e,low=bell?0x1c3032:0x481625,tip=0x262534;
    const gold=0xf1b75c,cream=0xffe8bb;
    // A heart-shaped dorsal shield with three lobes on each side and
    // fine, mirrored growth lines flowing away from the central ridge.
    const profile=[[.268,.012],[.291,.5],[.377,.77],[.557,.922],[.641,1.006],
      [.694,1],[.761,.91],[.91,.675],[1.014,.38],[1.058,.02],[1.06,0]];
    grid(68,36,(u,v)=>{
      const a=u*TAU, x=sin(a),z=cos(a),k=v*10,j=Math.min(9,Math.floor(k)),f=k-j;
      const y=profile[j][0]*(1-f)+profile[j+1][0]*f;
      const r=profile[j][1]*(1-f)+profile[j+1][1]*f;
      const crest=(.03*cos(a*6)+.026*cos(a*12))*r;
      const w=r*(1+.117*z+crest);
      const X=x*w*.904,Z=z*w*.68-.052;
      const ridge=abs(X)-.29+.093*cos(Z*9)-.11*Z;
      const rel=.035*cos(a*7.0)*r+.021*sin(Z*20+7*abs(X));
      const band=sin(36*r+3*sin(a*4)+.66*cos(10*a));
      let c=blend(0x643022,0xf2bb77,smooth(.08,.24,v));
      if(k>3)c=blend(low,flank,smooth(3,4.35,k));
      if(k>=5){
        c=blend(flank,red,.33+.3*sin(Z*12+.6)*cos(X*12));
        c=blend(c,rim,smooth(.82,.99,band)*smooth(.17,.72,r)*.45);
        c=blend(c,rim,smooth(.917,.993,r));
        c=blend(c,low,smooth(.043,0,abs(ridge))*.54);
        c=blend(c,0xffe3a1,smooth(.037,.005,abs(ridge-.047))*.42);
      }
      vertex([X,y+(k<4?0:rel*.71+crest*.32),Z],tint(c,.95+.14*cos(a*4+Z*8)),body,2);
    },true);
    for(const s of [-1,1]){
      // Four separate setae-bearing legs. The two sides run half a step apart.
      for(let i=0;i<4;i++){
        const q=i/3, z=.211-.222*i, reach=1.51-.125*i;
        const hip=joint([s*.521,.449,z],root);
        const knee=joint([s*reach,.58-.075*q,z*1.78-.17],hip);
        feet.push({s,i,hip,knee});
        const L=(x,y,Z,r,d=r)=>[s*x,y,Z,r,d];
        sweep([L(.386,.442,z,.064),L(.683,.438,z*1.21,.103,.116),
          L(reach-.245,.576-q*.06,z*1.52-.10,.1,.122),L(reach,.58-.075*q,z*1.78-.17,.052,.084)],
          (x,y,t)=>tint(blend(low,flank,smooth(.27,.9,t)),.87+.25*x),hip,{axis:[0,1,0],coat:2,n:8});
        const d=z*1.78-.17;
        sweep([L(reach-.049,.55-.05*q,d,.069),L(reach,.625-.065*q,d,.105),
          L(reach+.108,.503,d-.074,.088),L(reach+.219,.314,d-.174,.05),
          L(reach+.256,.202,d-.24,.046),L(reach+.268,.011,d-.31,.002)],
          (x,y,t)=>tint(blend(blend(flank,rim,smooth(.67,.47,t)*.31),tip,smooth(.6,.88,t)),.85+.2*x),
          knee,{axis:[0,0,1],coat:2,n:9});
        cord([[s*reach,.569,d],[s*(reach+.028),.708,d-.04],[s*(reach+.042),.747,d-.083]],[.067,.044,.004],rim,knee);
      }
      for(let k=0;k<5;k++){
        const angle=.624+k*.441,x=.80*sin(angle),z=.58*cos(angle)-.05;
        const len=.169+.063*sin(k*.92);
        sweep([[s*x,.631,z,.088,.148],[s*(x+len*.61),.688,z-.037,.065,.105],
          [s*(x+len),.729,z-.124,.001,.002]],(q,h,v)=>blend(flank,rim,v*v),body,{axis:[0,1,0],coat:2,n:9});
      }
      sweep([[s*.222,.646,.34,.091],[s*.286,.796,.486,.078],[s*.306,.886,.507,.1],[s*.312,.935,.506,.037]],
        (x,y,t)=>blend(red,rim,t),body,{coat:2,n:10});
      dot([s*.306,.922,.525],[.098,.094,.081],0x1b1324,body,3);
      dot([s*.306,.946,.586],[.061,.038,.023],0xffac36,body,3,.86);
      dot([s*.318,.961,.598],.017,cream,body,3,1.25,6);
      cord([[s*.12,.807,.432],[s*.24,.888,.464],[s*.373,.961,.403],[s*.414,.949,.354]],
        [.058,.055,.036,.002],red,body);
      cord([[s*.138,.584,.599],[s*.148,.539,.704],[s*.039,.47,.739]],[.071,.063,.016],0xd5783d,body);
      cord([[s*.122,.648,.562],[s*.163,.708,.727],[s*.31,.758,.817]],
        [.031,.018,.001],0xffcf76,body);
      // Powerful asymmetrical chelae. Each lower tooth closes against the
      // moving upper finger, leaving negative space between the two hooks.
      const shoulder=joint([s*.513,.474,.278],body);
      const wrist=joint([s*1.099,.529,.651],shoulder);
      const pinch=joint([s*.936,.784,1.004],wrist);claws.push({s,shoulder,wrist,pinch});
      const bulk=(s===1?1.09:.92)*(rank?1.12:1);
      const P=(x,y,z,r,d=r)=>[s*x,y,z,r*bulk,d*bulk];
      sweep([P(.426,.457,.214,.089),P(.721,.444,.292,.148),P(1.023,.476,.327,.185),
        P(1.177,.512,.449,.148),P(1.109,.557,.683,.106)],
        (x,y,v)=>blend(red,flank,.6+.32*sin(v*10)),shoulder,{n:13,axis:[0,1,0],coat:2});
      sweep([P(1.145,.532,.504,.042),P(1.121,.575,.644,.188,.161),P(1.073,.619,.81,.32,.277),
        P(1,.649,.978,.337,.284),P(.895,.598,1.137,.272,.215),P(.755,.555,1.271,.19,.12),
        P(.571,.626,1.38,.088,.071),P(.456,.731,1.369,.002)],
        (x,y,v,u)=>{let tone=blend(red,flank,.36+.6*smooth(-.9,.35,y));
          const mottling=cos(21*u+3*v)*sin(22*v+4*x);
          tone=blend(tone,rim,.38*smooth(.3,.96,mottling)*smooth(.21,.37,v)*smooth(.65,.42,v));
          tone=blend(tone,rim,smooth(-.71,-.97,y)*.92);
          tone=blend(tone,cream,smooth(.63,.785,v));return blend(tone,tip,smooth(.754,.858,v));},
        wrist,{n:21,steps:3,coat:2});
      sweep([P(.99,.742,.884,.072),P(.885,.824,1.009,.192,.153),P(.752,.94,1.124,.14,.109),
        P(.591,.98,1.206,.089,.077),P(.471,.942,1.27,.051,.043),P(.406,.806,1.318,.002)],
        (x,y,v)=>blend(blend(flank,rim,smooth(.24,.585,v)),tip,smooth(.57,.7,v)),pinch,{n:13,steps:3,coat:2});
      for(let q=0;q<3;q++){
        const x=.625+q*.079;
        cord([[s*x,.613,1.326-q*.056],[s*(x-.022),.763-q*.014,1.314-q*.054]],[.05,.004],cream,wrist,{n:7});
        const X=1.26-q*.104;
        cord([[s*X,.686,.682+q*.148],[s*(X+.039),.872,.661+q*.141],[s*(X+.054),.934,.586+q*.136]],
          [.079,.054,.004],(u,v,t)=>blend(flank,rim,t),wrist);
      }
      for(let j=0;j<6;j++){
        const x=.32+.065*j,z=-.271+.075*j;
        dot([s*x,1.017-.416*x*x,z],[.024,.024,.033],rim,body,2,0,6);
      }
      if(rank||bell){
        cord([[s*.562,.838,.061],[s*.707,1.082,-.151],[s*.789,1.211,-.344]],
          [.133,.088,.004],(x,y,t)=>blend(0x82421d,gold,t),body,{n:11,coat:1});
      }
    }
    if(bell){
      sweep([[0,.824,-.104,.47,.418],[0,.91,-.104,.657,.554],[0,1.026,-.11,.591,.508],
        [0,1.24,-.13,.462,.418],[0,1.477,-.15,.423,.381],[0,1.59,-.15,.245,.21],[0,1.63,-.15,.006,.005]],
        (x,y,t,u)=>blend(0x603616,0xc69a53,.51+.3*sin(12*u*TAU)+.157*cos(t*20)),body,{n:40,steps:3,coat:1});
      for(const [y,r]of [[.943,.639],[1.025,.574],[1.286,.46],[1.485,.407]])ring([0,y,-.126],r,r*.89,.031,gold,body);
      for(let j=0;j<11;j++){
        const a=j*TAU/11;
        dot([.514*sin(a),1.144,.46*cos(a)-.11],.048,0x62ead6,body,3,.62,7);
      }
      ring([0,1.716,-.149],.168,.168,.053,gold,body,{face:true});
    }else{
      // Pale salt deposits in the grooves of the carapace.
      for(const [x,z,r]of [[.057,-.302,.078],[.135,-.227,.051],[-.316,.14,.053],[-.36,.019,.038],[-.28,.047,.035]]){
        const h=1.034-.51*x*x-.58*z*z;
        sweep([[x,h-.081,z,r*.91],[x,h+.018,z,r],[x,h+.08,z,r*.654],[x,h+.06,z,r*.242],[x,h+.03,z,.002]],
          (a,b,t)=>blend(0xf3cf96,0x613929,smooth(.48,.79,t)),body,{n:8,steps:1});
      }
    }
    return (b,{time,travel,move,wind,ready,snap,lightPrep,hit,strike,stagger,kick,lag,twist,localX,localZ,cut,point,fall})=>{
      const beat=travel*TAU/.804;
      const raised=ready*(1-smooth(.87,1,wind));
      b[body].position.y+=.018*sin(time*3.6)+.032*move*cos(beat*2)+.145*raised-.05*strike-.028*hit-.064*stagger;
      b[body].rotation.x=-.22*raised+.047*strike-.052*hit+.073*stagger;
      b[body].rotation.z=.049*sin(beat)*move+.048*hit;
      b[body].rotation.x+=(.26*localZ-.09)*kick-.24*fall;
      b[body].rotation.y+=(cut?.57:.43)*twist*kick;
      b[body].rotation.x+=(cut>0?.18:point?-.13:0)*kick;
      b[body].rotation.z-=(.26*localX+.21*twist)*kick;
      b[body].position.y+=(cut>0?-.082:point?.042:.155)*kick-(cut>0?-.043:point?.055:.16)*lag;
      b[body].position.z+=.14*localZ*kick;
      for(const {s,i,hip,knee} of feet){
        const a=beat+i*PI*.87+(s===1?0:PI),lift=max(0,sin(a))*move;
        b[hip].rotation.y=.22*s*cos(a)*move;
        b[hip].rotation.z=s*(.14*lift-.018*raised);
        b[knee].rotation.z=s*(-.18*lift+.074*raised);
        b[hip].rotation.z+=s*(.09*kick-.15*lag+.42*fall);
        b[knee].rotation.z-=s*(.088*kick+.51*fall);
      }
      for(const {s,shoulder,wrist,pinch}of claws){
        b[shoulder].rotation.x=-raised*.91+.142*strike+.058*sin(time*2.49+s)-.108*move*cos(beat+s)+stagger*.073;
        b[shoulder].rotation.z=s*(.26*raised-.12*stagger);
        b[shoulder].rotation.y=s*(.13*ready+.046*sin(time*1.72+s)-.31*strike);
        b[wrist].rotation.z=-s*(.28*raised+.14*sin(time*1.58+s));
        b[pinch].rotation.x=-.09-.38*raised+.16*strike-.127*sin(time*3.2+s);
        const brace=.85+(cut?.55:.25)*s*twist;
        b[shoulder].rotation.z+=cut*.32*(kick-lag);
        b[pinch].rotation.x-=point*.28*kick;
        b[shoulder].rotation.x+=brace*(-.43*kick+.39*lag)+fall*.27;
        b[shoulder].rotation.y+=s*(.32*kick-.25*lag);
        b[wrist].rotation.z+=s*(.46*lag-.22*kick);
        b[shoulder].rotation.y+=s*(.26*lightPrep-.38*snap);
        b[wrist].rotation.x-=.39*snap;
        b[pinch].rotation.x+=.46*snap-.37*lightPrep;
        b[pinch].rotation.x-=.51*lag;
      }
    };
  };
  register("crab",shellfish(false));register("bellcrab",shellfish(true));
})();
