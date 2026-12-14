"use strict";
(()=>{
  const {register,tint,blend,TAU,smooth}=TideFauna;
  const {sin,cos,abs,max,min,PI,pow}=Math;
  const iron=0x202632,gilt=0xefaf54,bronze=0x985027,edge=0xffd58b;
  const titan=keeper=>({joint,vertex,grid,sweep,cord,ring,dot,rank})=>{
    const rib=joint([0,.953,0],0),helm=joint([0,1.847,.13],rib);
    const lens=joint([0,1.47,.57],rib),limbs=[];
    const base=keeper?0x434459:rank?0x315755:0x426562;
    const high=keeper?0x786976:0x6d9890, core=keeper?0xff9f36:0x33f7e2;
    const recess=keeper?0x1f1927:0x162f31;
    // Curved cast plates, ribs and stepped gold inlay. Rows give elevation,
    // lateral/depth radius, metal and fore/aft shift for a leaning silhouette.
    function plate(b,x,z,rows,grooves=8,scallop=0,n=28){
      grid(n,rows.length-1,(u,v,i,j)=>{
        const [y,w,d,color,dz=0]=rows[j];
        const a=u*TAU,k=cos(a*grooves);
        const flute=.94+.05*k+.01*cos(2*a*grooves);
        const val=.88+.166*k+.061*sin(17*a)+.058*cos(11*a);
        vertex([x+sin(a)*w*flute,y+scallop*(1-v)*cos(a*2),z+dz+cos(a)*d*flute],
          tint(color,val),b,1);
      },true);
    }
    function bossGem(x,y,z,r,b){
      ring([x,y,z],r,r,r*.17,bronze,b,{face:true,n:20});
      ring([x,y,z+.03],r*.792,r*.792,r*.085,gilt,b,{face:true,n:20});
      dot([x,y,z+.025],[r*.705,r*.705,r*.462],core,b,3,.86,14);
      dot([x,y,z+r*.445],[r*.182,r*.46,r*.11],0xfff4b1,b,3,1.1,8);
    }
    plate(0,0,0,[[.561,.25,.234,iron],[.688,.47,.335,bronze],[.724,.472,.346,gilt],[.898,.406,.319,base],
      [.968,.372,.277,iron],[1.126,.359,.281,bronze]],8);
    plate(rib,0,0,[[.856,.388,.265,iron],[.932,.472,.384,base],[1.006,.502,.417,high],
      [1.036,.512,.428,bronze],[1.069,.521,.437,gilt],[1.103,.5,.433,iron],[1.226,.61,.5,base],
      [1.289,.649,.535,high],[1.331,.634,.538,gilt],[1.374,.616,.529,bronze],
      [1.462,.744,.592,base],[1.727,.807,.57,base,-.072],[1.855,.72,.531,high,-.072],
      [1.905,.713,.544,gilt,-.074],[1.937,.638,.494,bronze,-.068],[1.924,.43,.392,iron,-.062],[1.894,.018,.017,iron]],
    10,.028,40);
    bossGem(0,1.492,.557,.265,rib);
    for(let i=0;i<8;i++){
      const a=i*PI*.25;
      cord([[.174*sin(a),1.49+.174*cos(a),.624],[.25*sin(a),1.49+.25*cos(a),.663],
        [.327*sin(a),1.49+.323*cos(a),.537]],[.008,.043,.006],(x,y,v)=>blend(gilt,bronze,v),lens,{coat:1,n:6});
    }
    // A deep-set mask under the lip of a bronze bell.
    plate(helm,0,.211,[[1.746,.113,.183,bronze],[1.799,.242,.288,iron],[2.087,.321,.332,iron],
      [2.101,.325,.371,bronze],[2.121,.388,.397,gilt],[2.151,.406,.398,bronze],[2.191,.376,.384,recess],[2.237,.394,.385,gilt],
      [2.257,.343,.316,base],[2.401,.277,.271,high,-.048],[2.482,.138,.131,bronze,-.071],
      [2.511,.032,.028,gilt,-.072]],8,0,32);
    for(const s of [-1,1]){
      // Folded visor with a raised central keel and swept side flanges.
      sweep([[0,1.871,.529,.004],[s*.011,2.128,.633,.024],[s*.042,2.274,.547,.029],
        [s*.087,2.404,.426,.025],[s*.077,2.477,.261,.004]],(x,y,t)=>blend(bronze,gilt,t),
        helm,{n:7,coat:1});
      cord([[s*.008,1.98,.534],[s*.097,1.997,.534],[s*.213,2.047,.436]],
        [.02,.046,.013],core,helm,{glow:1.28,coat:3,n:8});
      cord([[s*.044,1.844,.501],[s*.193,1.902,.471],[s*.262,2.071,.38],[s*.225,2.21,.34]],
        [.009,.054,.061,.007],gilt,helm,{coat:1,axis:[0,0,1]});
      for(let j=0;j<3;j++){
        const k=j*.071;
        cord([[s*(.183+k),1.699,.45],[s*(.33+k),1.786,.464],[s*(.608+k),1.834+j*.025,.205]],
          [.009,.029,.007],j===1?gilt:bronze,rib,{coat:1});
      }
      sweep([[s*.267,2.199,.188,.102,.148],[s*.437,2.248,.164,.093,.104],
        [s*.531,2.404,.076,.083,.072],[s*.611,2.603,-.039,.009,.011]],
        (x,y,t)=>blend(bronze,edge,t),helm,{axis:[0,0,1],coat:1});
      const shoulder=joint([s*.702,1.759,-.018],rib),elbow=joint([s*1.05,1.235,.035],shoulder);
      const hip=joint([s*.275,.862,0],0),knee=joint([s*.336,.45,.095],hip);
      limbs.push({shoulder,elbow,hip,knee,s});
      plate(shoulder,s*1.008,0,[[1.185,.207,.213,iron],[1.232,.234,.246,gilt],
        [1.27,.23,.215,bronze],[1.439,.211,.211,iron],[1.622,.227,.231,bronze]],6,0,18);
      // Layered, flared pauldrons and a crown of raised vents.
      for(let layer=0;layer<2;layer++){
        const h=1.348+.262*layer,c=layer===0?base:keeper?bronze:high;
        plate(shoulder,s*.973,-.041,[[h,.372,.408,iron],[h+.025,.432,.472,bronze],
          [h+.065,.437,.475,gilt],[h+.109,.412,.444,c],[h+.316,.31,.377,c,-.049],
          [h+.421,.143,.18,keeper?gilt:high,-.064],[h+.433,.002,.003,base,-.065]],6,.074,24);
      }
      for(let j=0;j<3;j++){
        const u=s*(.884+.149*j),h=2.005-j*.083;
        sweep([[u,h-.22,-.082,.126],[u+s*.057,h,-.11,.079],[u+s*.139,h+(keeper?.294:rank?.217:.144),-.16,.001]],
          (x,y,t)=>blend(keeper?bronze:base,gilt,t),shoulder,{n:8,coat:1});
      }
      for(let j=-1;j<=1;j++){
        const x=s*(.977+j*.17);
        cord([[x,1.692,.396-abs(j)*.038],[x,1.814,.349-abs(j)*.034],
          [x,1.93,.275-abs(j)*.058],[x,2.018,.055-abs(j)*.032]],
          [.008,.02,.026,.009],j===0?gilt:bronze,shoulder,{n:6,coat:1});
      }
      bossGem(s*.988,1.76,.403,.114,shoulder);
      dot([s*1.055,1.216,.068],[.231,.219,.218],iron,elbow,1,0,10);
      plate(elbow,s*1.117,.149,[[.568,.018,.025,iron,.134],[.579,.221,.23,iron,.134],[.627,.356,.365,bronze,.129],
        [.654,.359,.376,gilt,.125],[.68,.347,.362,recess,.121],[.71,.345,.36,gilt,.113],
        [.741,.334,.33,base,.105],[.966,.277,.299,base,.017],[1.01,.278,.299,high],
        [1.046,.291,.304,recess,-.007],[1.076,.301,.31,gilt,-.021],[1.134,.278,.284,bronze,-.06],[1.283,.207,.204,iron,-.101]],
      8,.026,24);
      for(const side of [-1,1]){
        const x=s*1.117;
        cord([[x,.76,.602],[x+side*.132,.877,.494],[x+side*.193,.997,.369]],
          [.029,.025,.013],bronze,elbow,{coat:1});
        cord([[x,.829,.571],[x+side*.092,.898,.517],[x+side*.144,.977,.446]],
          [.011,.015,.008],gilt,elbow,{coat:1});
      }
      // A palm rim and a separate curled thumb close the hand from both sides.
      dot([s*1.105,.584,.291],[.288,.225,.218],iron,elbow,1,0,11);
      sweep([[s*.943,.636,.307,.119],[s*.839,.538,.375,.097],[s*.875,.477,.521,.087],
        [s*.999,.481,.564,.033]],(x,y,v)=>blend(bronze,iron,v),elbow,{n:9,coat:1});
      for(let j=0;j<4;j++){
        const x=s*(.906+.126*j);
        sweep([[x,.749,.325,.055,.077],[x,.622,.394,.086,.163],[x,.441,.413,.078,.153],
          [x,.39,.305,.066,.076],[x,.49,.235,.049,.068]],(a,b,t)=>blend(iron,bronze,.49+.47*cos(t*25)),elbow,
          {n:9,steps:2,coat:1});
      }
      plate(hip,s*.292,0,[[.401,.145,.176,iron],[.471,.199,.2,bronze],[.619,.209,.22,base],
        [.766,.249,.27,high],[.826,.258,.282,gilt],[.866,.19,.182,iron]],6,0,18);
      plate(knee,s*.344,.061,[[.006,.001,.006,iron,.068],[.007,.233,.366,iron,.068],[.059,.251,.379,iron,.069],
        [.073,.249,.375,bronze,.069],[.09,.246,.37,gilt,.072],[.141,.243,.366,base,.075],
        [.17,.232,.321,high,.049],[.198,.202,.279,recess],[.235,.214,.268,base],[.398,.218,.237,base],
        [.44,.225,.247,gilt],[.496,.18,.206,bronze],[.51,.02,.015,iron]],6,0,24);
      for(let j=-1;j<=1;j++){
        const x=s*(.343+j*.128),z=.025*abs(j);
        sweep([[x,.06,.409-z,.047,.066],[x,.117,.456-z,.078,.07],[x,.158,.429-z,.078,.058],[x,.181,.298,.04,.026]],
          (a,b,v)=>blend(base,bronze,.59+.4*a),knee,{n:8,coat:1});
      }
      ring([s*.343,.326,.317],.078,.081,.015,gilt,knee,{face:true,n:14});
      dot([s*.343,.326,.314],[.059,.064,.022],recess,knee,1);
      dot([s*.343,.326,.341],[.015,.043,.015],core,knee,3,.56,7);
    }
    return (b,{time,travel,move,ready,wind,snap,lightPrep,hit,stagger,strike,kick,lag,twist,localX,localZ,fall})=>{
      const walk=travel*TAU/1.396,up=ready*(1-smooth(.84,.986,wind));
      b[rib].rotation.x=.036*sin(time*2.5)-.15*up+.273*strike+.448*stagger-.087*hit;
      b[rib].rotation.y=.09*move*sin(walk)+.58*lightPrep-.63*snap;
      b[rib].position.y+=.023*cos(walk*2)*move-.24*stagger;
      b[helm].rotation.x=.349*stagger+.116*up;
      b[helm].rotation.y=.082*sin(time*1.36);
      b[lens].rotation.z=time*.36+2.13*up;
      b[rib].rotation.x+=(.25*localZ-.16)*kick+.51*fall;
      b[rib].rotation.y+=.49*twist*kick;
      b[rib].rotation.z-=.24*localX*kick;
      b[helm].rotation.x-=.33*lag;
      b[helm].rotation.z+=.28*twist*lag;
      b[lens].rotation.z+=1.28*kick;
      for(const {shoulder,elbow,hip,knee,s}of limbs){
        const str=s*sin(walk)*move;
        b[shoulder].rotation.x=.32*str-1.773*up+.12*strike+.064*sin(time*2+s);
        b[shoulder].rotation.z=s*(.07+.44*up+.066*hit);
        b[elbow].rotation.x=-.36*up-.14+.184*strike;
        b[hip].rotation.x=-.415*str;
        b[knee].rotation.x=.419*max(0,s*cos(walk))*move;
        if(s>0){
          b[shoulder].rotation.x-=1.06*snap;
          b[shoulder].rotation.y+=.67*lightPrep-1.23*snap;
        }
        b[shoulder].rotation.z+=s*(.47*lag-.18*kick);
        b[elbow].rotation.x-=.58*lag+.45*fall;
        b[knee].rotation.x+=.26*lag+.72*fall;
      }
    };
  };
  register("brute",titan(false));register("keeper",titan(true));
  register("warden",({joint,vertex,grid,sweep,cord,ring,dot})=>{
    const torso=joint([0,1.61,0],0),crown=joint([0,2.38,-.24],torso);
    const indigo=0x38255e,opal=0x68d5fa,arms=[],train=[];
    // An open pleated mantle, individual hanging pennants and moving shoulder joints.
    const robe=(x,y,t,u)=>blend(0x151a38,0x715796,.56+.28*sin(TAU*u*11)+.12*cos(40*t));
    sweep([[0,.201,-.161,.034,.031],[0,.234,-.148,.721,.542],[0,.96,-.071,.51,.368],
      [0,1.44,.01,.357,.275],[0,1.701,0,.526,.32],[0,1.938,0,.598,.366],
      [0,2.061,0,.36,.271],[0,2.04,0,.021,.021]],robe,torso,{n:60,steps:4,shape:(p,x,y,v,u)=>{
        p[1]+=.15*cos(13*TAU*u)*smooth(.38,0,v);p[0]*=1+.066*cos(u*TAU*11);
      }});
    for(let i=0;i<10;i++){
      const theta=(i+.5)*TAU/10,base=joint([.354*sin(theta),1.42,.284*cos(theta)],torso);
      train.push(base);
      grid(7,12,(u,v)=>{
        const angle=theta+(u-.5)*.552-.16*v,w=.39+.414*v*v;
        const line=u<.16||u>.84||v>.9;
        vertex([w*sin(angle),1.392-1.138*v+.244*abs(u-.5)*v,.784*w*cos(angle)-.122*v],
          line?gilt:blend(indigo,0x9e78b1,u*.63),base,line?1:0);
      });
    }
    ring([0,1.434,0],.412,.325,.063,gilt,torso);
    ring([0,1.891,0],.602,.373,.062,bronze,torso);
    sweep([[0,1.996,.061,.098,.143],[0,2.121,.113,.222,.24],[0,2.371,.074,.337,.305],
      [0,2.625,-.013,.274,.25],[0,2.853,-.235,.058,.088],[0,2.915,-.285,.003,.002]],robe,torso,{n:26,steps:3});
    dot([0,2.284,.271],[.207,.246,.157],iron,torso,1);
    ring([0,1.822,.368],.21,.24,.038,gilt,torso,{face:true});
    dot([0,1.822,.367],[.145,.174,.086],opal,torso,3,.771);
    for(const s of [-1,1]){
      const shoulder=joint([s*.423,1.919,0],torso),hand=joint([s*.867,1.457,.254],shoulder);
      arms.push({s,shoulder,hand});
      cord([[0,2.04,.281],[s*.174,2.21,.358],[s*.226,2.43,.343],[s*.117,2.616,.168]],
        [.021,.042,.03,.01],gilt,torso,{coat:1});
      cord([[s*.026,2.305,.432],[s*.097,2.316,.414],[s*.149,2.362,.373]],
        [.018,.028,.015],opal,torso,{glow:1.42});
      sweep([[s*.391,1.879,0,.229,.258],[s*.589,1.889,.003,.267,.253],[s*.76,1.61,.034,.167,.157],
        [s*.886,1.397,.253,.268,.206],[s*.964,1.387,.389,.205,.144],[s*.976,1.412,.42,.009,.009]],
        (x,y,v,u)=>v>.662&&v<.78?gilt:robe(x,y,v,u),shoulder,{n:21,steps:3});
      cord([[s*.416,1.754,0],[s*.666,1.896,0],[s*.867,2.142,-.051]],
        [.182,.163,.002],(x,y,v)=>blend(bronze,edge,v),shoulder,{axis:[0,0,1],coat:1,n:9});
      for(let j=0;j<4;j++){
        const x=s*(.868+j*.061);
        cord([[x,1.413,.39],[x,1.407,.587],[x,1.498,.669]],
          [.041,.038,.014],bronze,hand,{n:7,coat:1});
      }
      dot([s*.973,1.721,.589],.154,opal,hand,3,1.27,14);
      ring([s*.973,1.721,.589],.203,.201,.017,gilt,hand);
    }
    return(b,{time,move,ready,hit,strike,stagger,kick,lag,twist,localX,localZ,fall})=>{
      b[torso].position.y+=.186+.093*sin(time*2.14)+.28*ready-.084*stagger;
      b[torso].rotation.x=.11*move+.28*stagger-.14*hit;
      b[crown].rotation.y=.095*sin(time*1.7)*(1-ready);
      b[crown].rotation.x=.14*ready-.087*strike;
      b[torso].rotation.y+=.41*twist*kick;
      b[torso].rotation.x+=.31*localZ*kick;
      b[torso].rotation.z-=.25*localX*kick;
      b[crown].rotation.x-=.45*lag;
      b[torso].position.y+=.18*kick-.26*lag-.4*fall;
      for(const [i,j]of train.entries())b[j].rotation.x=.127*sin(time*3+i)-.27*move;
      for(const {s,shoulder,hand} of arms){
        b[shoulder].rotation.z=s*(.088*sin(time*2+s)+1.21*ready-.194*strike);
        b[shoulder].rotation.x=-ready*.512;
        b[hand].rotation.z=-s*ready*.711;
        b[shoulder].rotation.z+=s*(.57*kick-.31*lag);
        b[hand].rotation.z-=s*.52*lag;
      }
    };
  });
})();
