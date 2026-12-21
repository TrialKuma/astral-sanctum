"use strict";

// +Z is forward. Each creature is a single skinned surface, including its trim.
window.GrandeFoes=(()=>{
  const {register,tint,blend,smooth,TAU}=TideFauna;
  const {PI,cos,sin,abs,max}=Math;
  const sides=[-1,1],bronze=0x986039,gold=0xe5ad59,brass=0xffdc89,iron=0x344152,
    leather=0x512e28,black=0x1c1720,linen=0xe0b989,ivory=0xffebbd,glass=0x4deaff;
  const metal={n:12,coat:1,steps:1},fur={n:12,coat:4,steps:2};

  // Shared diagonal trot, with different spines, muzzles and leg proportions.
  function beast(kind){
    const rat=kind==="rat",boss=kind==="rift";
    return ({joint,sweep,cord,ring,dot,grid,vertex})=>{
      const hip=rat?.43:boss?.93:.81,shoulder=rat?.43:boss?1.21:.98;
      const H=rat?.59:boss?1.49:1.18,Z=rat?.63:boss?.93:.89;
      const chest=joint([0,shoulder,.33],0),head=joint([0,H,Z-.21],chest),
        jaw=joint([0,rat?.375:boss?1.29:1.214,rat?.84:boss?1.064:1.134],head),
        tail=joint([0,rat?.415:boss?.85:.897,rat?-.88:boss?-1.14:-.982],0);
      const legs=[],ears=[];
      const back=rat?0x29253a:boss?0x27132e:0x171727;
      const base=rat?0x615267:boss?0x583061:0x433750;
      const belly=rat?0xb2978d:boss?0x342342:0x837281;
      const eyes=rat?0xff6931:boss?0x4bf5ff:0xdb71ff;
      const hide=(x,y,v,u,p)=>{
        const upper=blend(base,back,smooth(.08,.85,y+.04*sin(u*31)));
        const band=.92+.13*sin(p[2]*22+p[1]*5+sin(33*u));
        return tint(blend(upper,belly,smooth(-.45,-.86,y)),band);
      };
      const spine=rat?[
        [0,.42,-.81,.02,.02],[0,.44,-.72,.28,.265],[0,.48,-.46,.418,.373],
        [0,.48,-.11,.395,.36],[0,.455,.23,.32,.32],[0,.51,.43,.27,.24],[0,.57,.61,.13,.16]
      ]:[
        [0,hip,-.96,.02,.025],[0,hip,-.83,.261,.28],[0,hip,-.62,.32,.34],
        [0,hip,-.38,.298,.29],[0,hip+.038,-.15,.28,.25],[0,shoulder-.072,.095,.333,.383],
        [0,shoulder,.327,.39,.46],[0,shoulder+.05,.5,.352,.4],
        [0,H-.03,Z-.21,.284,.32],[0,H,Z,.22,.23]
      ];
      if(boss)for(const p of spine){p[3]*=1.47;p[4]*=1.24;}
      sweep(spine,hide,v=>[0,chest,smooth(.33,.68,v)],{n:24,steps:3,coat:4});
      const scale=rat?.95:boss?1.35:1;
      const at=(x,y,z,w,d=w)=>[x*scale,H+y*scale,Z+z*scale,w*scale,d*scale];
      const point=(x,y,z)=>at(x,y,z,0).slice(0,3);
      sweep(rat?[
        at(0,0,-.28,.1),at(0,.04,-.1,.31,.29),at(0,.02,.09,.297,.267),
        at(0,-.025,.25,.213,.175),at(0,-.074,.43,.111,.09),at(0,-.083,.54,.042)
      ]:[
        at(0,0,-.28,.11),at(0,.019,-.09,.301,.304),at(0,.008,.123,.288,.28),
        at(0,-.045,.26,.197,.151),at(0,-.061,.405,.153,.12),at(0,-.05,.553,.128,.102),at(0,-.05,.595,.048)
      ],hide,head,{n:22,steps:3,coat:4});
      if(!rat){
        sweep([at(0,-.15,.074,.185,.106),at(0,-.211,.25,.138,.081),
          at(0,-.198,.468,.123,.057),at(0,-.19,.56,.024)],0x3f283e,jaw,fur);
        sweep([at(0,-.17,.2,.155,.041),at(0,-.159,.41,.131,.038),at(0,-.15,.54,.01)],black,head);
        // A ridge of darker fur sweeps back from the withers.
        for(let j=0;j<(boss?6:4);j++){
          const z=.39-j*.205,h=(boss?1.69:1.36)-.109*j;
          const w=(boss?.158:.102)*(1-j*.085);
          sweep([[0,h-.23,z+.031,w*.7],[0,h,z,w],[0,h+.12,z-.14,w*.76],
            [0,h+.172,z-.36,.002]],(x,y,v)=>blend(back,0x85609d,v*v),chest,{n:7,steps:2,coat:2});
        }
      }
      dot(point(0,rat?-.064:-.027,rat?.508:.557),rat?[.081,.061,.061]:[.137*scale,.09,.095],rat?0xdd8886:black,head,3);
      for(const s of sides){
        const ear=joint(point(s*.168,.154,-.054),head);
        ears.push({s,ear});
        const earPoint=(x,y,z)=>point(s*x,y,z);
        if(rat){
          grid(16,6,(u,v)=>{
            const theta=u*TAU;
            const p=earPoint(.252+.17*v*cos(theta),.26+.189*v*sin(theta),-.055+.067*v*v-.052*v*sin(theta));
            vertex(p,blend(0xb56570,base,smooth(.7,.94,v)),ear,4);
          },true,s<0);
          dot(earPoint(.253,.266,-.115),[.152,.177,.021],base,ear,4);
          if(s>0)ring(earPoint(.374,.197,-.002),.071,.089,.016,gold,ear,{face:true,n:14});
          for(let j=0;j<3;j++){
            cord([earPoint(.087,-.065,.4),earPoint(.236,-.091+.04*j,.444),
              earPoint(.419,-.124+.069*j,.47-j*.045)],[.013,.008,.001],0xdfcbb6,head,{n:4,steps:1});
          }
          dot(earPoint(.034,-.133,.472),[.032,.081,.035],ivory,jaw,0,0,7);
        }else{
          sweep([at(s*.15,.087,-.109,.133,.095),at(s*.205,.23,-.113,.12,.083),
            at(s*.233,.375,-.143,.072,.038),at(s*.296,.517,-.225,.002)],base,ear,fur);
          sweep([at(s*.18,.19,-.026,.071,.023),at(s*.223,.303,-.061,.065,.015),
            at(s*.279,.445,-.149,.004)],0x996776,ear,{n:7,coat:4});
          for(let j=0;j<3;j++){
            sweep([at(s*.26,-.055+j*.06,.013,.062),at(s*.33,-.114+j*.081,-.105,.104),
              at(s*(.399+.046*j),-.248+j*.1,-.305,.001)],
              (x,y,v)=>blend(base,boss?0xfb8eff:0xa398ad,v*.87),head,{n:7,steps:2,coat:4});
            const x=s*(.158-.018*j),z=.291+.102*j;
            sweep([at(x,-.128,z,.034),at(x,-.163,z,.028),at(x,-.217-.078*(j===1),z+.02,.002)],ivory,head,{n:6,steps:1});
          }
          for(let j=0;j<3;j++){
            const v=.26-.183*j,r=boss?.47:.32,h=shoulder+.29-.058*j;
            sweep([[s*r,h-.22,v,.086],[s*r,h-.027,v-.032,.13],[s*(r+.099),h+.106,v-.17,.083],
              [s*(r+.166),h+.17,v-.314,.003]],(x,y,u)=>blend(iron,boss?0xb962e4:0x736897,u),chest,{n:7,steps:2,coat:1});
          }
          if(boss){
            sweep([at(s*.16,.13,.008,.141),at(s*.32,.231,.01,.143),
              at(s*.505,.234,-.142,.116),at(s*.592,.353,-.323,.083),
              at(s*.544,.502,-.44,.038),at(s*.43,.654,-.508,.001)],
              (x,y,v)=>tint(blend(black,0xb687ff,v**1.5),.96+.31*sin(v*39)),head,{n:11,steps:5,coat:2});
            for(let j=0;j<3;j++){
              const side=s*(.872-.11*j),z=.12-.231*j,h=1.47-.08*j;
              sweep([[side*.49,h-.28,z,.1],[side*.745,h,z-.06,.156],
                [side*.84,h+.24,z-.14,.128],[side,h+.521,z-.33,.001]],
                (x,y,v)=>blend(0x48208c,j===0?0xb8f5ff:0xf2a1ff,v*v),chest,{n:5,steps:2,coat:3,glow:.44});
              cord([[side*.712,h-.02,z+.026],[side*.902,h+.246,z-.083],[side,h+.521,z-.33]],
                [.023,.038,.001],j?0xce71ff:glass,chest,{glow:.68});
            }
          }
        }
        const x=rat?.199:.197,y=rat?.082:.083,z=rat?.202:.226;
        dot(point(s*x,y,z),[.061,.058,.058],black,head,3,0,12);
        dot(point(s*(x+.026),y+.008,z+.048),[.033,rat?.032:.021,.029],eyes,head,3,1.32);
        dot(point(s*(x+.024),y+.026,z+.082),.014,ivory,head,3,1.12,6);
        if(!rat)cord([point(s*.086,.14,.238),point(s*.193,.16,.236),point(s*.278,.192,.108)],
          [.024,.039,.008],boss?0x774791:0x514458,head,{coat:4});
        for(const front of [true,false]){
          const z=front?(rat?.354:boss?.637:.504):(rat?-.48:boss?-.68:-.71);
          const x=s*(rat?.241:front?(boss?.422:.292):boss?.346:.258);
          const h=front?shoulder:hip,w=rat?.085:front?(boss?.178:.115):boss?.133:.109;
          const thigh=joint([x,h,z],front?chest:0);
          const kneeZ=z+(front?.013:-.052)*(rat?.5:1);
          const knee=joint([x,h*.53,kneeZ],thigh),foot=joint([x,.14,z],knee);
          legs.push({thigh,knee,foot,s,front});
          sweep([[x,h+.093,z,.009],[x,h,z,w*1.38,w*1.54],[x,h*.777,z,w*1.54,w*1.6],
            [x,h*.509,kneeZ,w*.95,w*1.09],[x,h*.31,z-(front?.007:rat?.049:.11),w*.81,w*.862],
            [x,.105,z,w*.63,w*.77],[x,.056,z+.073,w*.52]],
            (a,b,v)=>blend(base,rat?0xbf7b74:back,smooth(.28,.74,v)),
            v=>[thigh,knee,smooth(.36,.683,v)],{n:11,steps:2,coat:4});
          dot([x,w*.71,z+w*.61],[w*1.1,w*.742,w*1.34],rat?0xab7670:back,foot,4);
          for(let k=-1;k<=1;k++){
            const px=x+k*w*.674;
            sweep([[px,w*.76,z+w*.94,w*.42],[px,w*.59,z+w*1.81,w*.44],
              [px,w*.24,z+w*2.29,.002]],rat?0xefbb9c:boss?0xb995d1:0x9e918d,foot,{n:6,steps:1});
          }
          if(!rat&&front){
            sweep([[x,h*.257,z-.003,w*.821],[x,h*.3,z,w],[x,h*.363,z-.013,w*1.03],[x,h*.41,z-.028,w*.872]],bronze,knee,metal);
            ring([x,h*.367,z-.01],w*.998,w*1.064,.017,gold,knee,{n:12});
          }
        }
      }
      if(!rat){
        // Worn harness and hammered clasps follow the movement of the shoulder.
        const w=boss?.549:.373,h=boss?.552:.449;
        for(const s of sides){
          const across=a=>[s*w*sin(a),shoulder+h*cos(a),.231-.101*cos(a)];
          const path=Array.from({length:8},(_,j)=>across(j*PI/7));
          cord(path,.068,leather,chest,{n:7,coat:0});
          cord(path.map(([x,y,z])=>[x,y,z+.054]),.017,gold,chest,{n:6,coat:1});
          for(let j=1;j<4;j++){
            const [x,y,z]=across(j*.375);
            dot([x+s*.033,y+.043,z],.043,j%2?bronze:brass,chest,1,0,7);
          }
        }
      }
      if(rat){
        sweep([[0,hip,-.713,.08],[.036,.27,-.92,.066],[.201,.127,-1.16,.055],[.49,.089,-1.202,.042],
          [.73,.138,-1.062,.031],[.78,.226,-.833,.022],[.733,.272,-.699,.003]],
          (x,y,v)=>tint(blend(base,0xd4877c,v*2),.86+.16*sin(v*102)),tail,{steps:5,n:8,axis:[0,1,0]});
      }else{
        sweep([[0,hip,-.763,.142],[0,hip+.065,-1,.161],[0,hip-.052,-1.26,.147],
          [.045,hip-.26,-1.48,.133],[.148,hip-.35,-1.68,.088],[.23,hip-.241,-1.87,.002]],
          (x,y,v)=>blend(base,boss?0xbd6fff:0x9d809f,smooth(.49,.99,v)),tail,{coat:4,n:12,steps:3});
        if(boss){
          dot(point(0,.233,.132),[.105,.19,.122],0x4d1a89,head,3,.61);
          dot(point(0,.231,.19),[.051,.124,.049],glass,head,3,1.12);
        }
      }
      return (b,{time,travel,move,ready,strike,snap,kick,lag,twist,localX,localZ,stagger,fall})=>{
        const cycle=travel*TAU/(rat?.78:boss?2.06:1.56),breath=sin(time*(rat?4.4:2.5));
        b[0].position.y+=(boss?-.019:0)+move*.026*abs(sin(cycle))-(boss?.011:.007)*ready+(boss?0:.02)*stagger;
        b[chest].rotation.x=.026*breath+.149*ready-.134*strike+.29*stagger+.41*fall+.22*kick*localZ;
        b[chest].rotation.y=.049*move*sin(cycle)+.215*kick*twist;
        b[chest].rotation.z=-.177*localX*kick;
        b[chest].position.z+=.069*strike-.057*kick;
        b[head].rotation.x=.046*breath-.167*ready+.244*strike-.252*lag+.34*stagger;
        b[head].rotation.y=.115*sin(time*1.77)*(1-ready)+.21*lag*twist;
        b[head].position.z+=.052*strike;
        b[jaw].rotation.x=.054+.038*breath+.354*ready+.177*strike+.088*lag;
        // Rear into the howl. The smaller animals coil, lunge and close the jaw.
        if(boss){
          b[chest].position.y+=.124*ready-.079*strike;
          b[chest].position.z-=.133*ready;
          b[head].rotation.x+=-.25*ready+.16*strike;
          b[tail].rotation.z=.11*sin(time*4);
        }else{
          b[0].position.z+=snap*(rat?.146:.211)-.132*ready;
          b[chest].position.y+=snap*(rat?.087:.095);
          b[head].rotation.y+=snap*(rat?-.24:.15);
          b[jaw].rotation.x+=.26*ready-.2*snap;
        }
        b[tail].rotation.y=.202*sin(time*3.1)+move*.313*cos(cycle);
        b[tail].rotation.x=.072*breath+.249*ready+.209*kick-.124*stagger;
        for(const {s,ear} of ears)b[ear].rotation.z=s*(.069*sin(4*time+s)+.36*ready+.13*lag);
        for(const {thigh,knee,foot,s,front} of legs){
          const f=cycle+(s>0?PI:0)+(front?0:PI),lift=max(0,sin(f))*move;
          b[thigh].rotation.x=.403*cos(f)*move+(front?-.439:.277)*lift+(front?.132:-.161)*ready+(front?-.041:.274)*stagger;
          b[knee].rotation.x=(front?.604:-.561)*lift+(front?-.089:.183)*ready+(front?-.392:-.447)*stagger+(front?-.6:.48)*fall;
          b[foot].rotation.x=-.27*cos(f)*move-.23*lift;
        }
      };
    };
  }

  function patrol(guard){
    return ({joint,sweep,cord,ring,dot,rank,grid,vertex})=>{
      // Rest pivots measured on the two baked silhouettes, in metres.
      const hip=joint([0,guard?1.011:.973,0],0),chest=joint([0,guard?1.228:1.143,.022],hip);
      const head=joint([0,guard?1.795:1.663,guard?.047:.086],chest),limbs=[];
      const skin=0xb97452,hair=0x4b2a24,red=rank?0xa62a25:0x822120;
      const cloth=guard?0x1c5363:red,trim=rank?brass:gold;
      const coat=guard?0x536679:linen,hose=guard?0x223144:0x393946;
      const collar=[0,1.57,.079];
      // A broad upper back and inset waist read from the steep field camera.
      sweep([[0,.83,0,.22,.14],[0,.938,0,.292,.217],[0,1.04,0,.29,.224],
        [0,1.153,.015,.312,.252],[0,1.29,.021,.365,.27],
        [0,1.435,.041,.407,.24],[0,1.513,.061,.336,.201],[0,1.6,.075,.164,.145],
        [0,1.636,.076,.051,.052]],(x,y,v,u)=>{
          const ridge=.935+.142*cos(18*u+.46*sin(17*v));
          return tint(guard?blend(iron,coat,smooth(.16,.59,v)):abs(x)<.345&&y<0?linen:red,ridge);
        },v=>[hip,chest,smooth(.1,.46,v)],{n:30,steps:3,coat:guard?1:0});
      dot(collar,[.162,.166,.155],guard?black:skin,chest);
      ring([0,.984,.005],.306,.218,.068,leather,hip,{coat:0});
      ring([0,1.048,.005],.314,.227,.015,bronze,hip);
      ring([0,.922,.005],.311,.22,.014,bronze,hip);
      ring([0,.98,.292],.09,.056,.021,trim,hip,{face:true,n:10});
      dot([0,.98,.288],[.046,.032,.026],brass,hip,1);
      // Embroidered tabard and split rear tails.
      if(guard){
        grid(14,12,(u,v)=>{
          const x=(u-.5)*(.276+.117*v);
          const lower=.276*v+.116*(1-abs(2*u-1))*v*v;
          const y=.941-lower,z=.244+.073*v+.018*cos(6*PI*u);
          vertex([x,y,z],u<.09||u>.91||v>.91?trim:cloth,hip);
        });
        grid(18,12,(u,v)=>{
          const x=(u-.5)*(.56+.147*v),y=1.505-v*.727-.137*abs(2*u-1)*v;
          vertex([x,y,-.202-.109*v+.043*cos(6*PI*u)],
            u<.06||u>.94||v>.91?trim:cloth,chest);
        });
        for(const s of sides){
          cord([[0,1.076,.26],[s*.17,1.28,.264],[s*.28,1.439,.219]],
            [.03,.029,.058],trim,chest,{coat:1});
          cord([[0,1.206,.304],[s*.103,1.331,.292],[0,1.458,.294]],.014,brass,chest,{coat:1});
        }
        dot([0,1.345,.312],[.051,.08,.03],glass,chest,3,.49);
        // Open visor slit, nose ridge, and swept horsehair plume.
        sweep([[0,1.501,.087,.148,.125],[0,1.603,.089,.213,.203],
          [0,1.746,.102,.221,.238],[0,1.832,.084,.228,.226],
          [0,1.924,.06,.171,.17],[0,1.998,.044,.062,.065],[0,2,.047,.001]],
          (x,y,v)=>blend(iron,0x89919b,smooth(.26,.8,v)),head,{n:20,steps:2,coat:1});
        ring([0,1.803,.091],.229,.231,.025,trim,head);
        ring([0,1.584,.091],.21,.204,.023,trim,head);
        for(const s of sides){
          cord([[s*.022,1.735,.339],[s*.105,1.755,.321],[s*.187,1.759,.228]],
            [.046,.043,.015],black,head);
          cord([[s*.039,1.738,.38],[s*.104,1.751,.362],[s*.155,1.759,.295]],
            [.015,.017,.004],glass,head,{glow:.97});
          for(let j=0;j<3;j++){
            const x=s*(.065+.038*j);
            cord([[x,1.613,.293-.009*j],[x,1.683,.341-.019*j]],.011,black,head,{n:5,steps:1});
          }
        }
        cord([[0,1.575,.299],[0,1.792,.358],[0,1.972,.167],[0,1.991,.043]],
          [.022,.049,.034,.068],trim,head,{coat:1});
        for(let j=rank?-1:0;j<=(rank?1:0);j++){
          sweep([[0,1.962,.066,.038],[j*.068,2.057,.043,.075,.082],
            [j*.109,2.086,-.112,.078,.127],[j*.134,2.015,-.294,.05,.15],
            [j*.155,1.846,-.447,.019,.092],[j*.163,1.659,-.502,.002]],
            (x,y,v)=>blend(j?red:0xe05637,j?0xe77632:0x771619,v),head,fur);
        }
      }else{
        // A knotted bandanna, battered waistcoat, and bottle of contraband.
        for(const s of sides){
          cord([[s*.121,1.033,.244],[s*.106,1.304,.285],[s*.163,1.479,.276],[s*.23,1.541,.164]],
            [.014,.021,.046,.042],leather,chest);
          for(let j=0;j<3;j++)dot([s*.154,1.105+.117*j,.262],.021,brass,chest,1,0,6);
        }
        sweep([[0,1.498,.151,.061,.072],[0,1.587,.16,.145,.153],
          [0,1.683,.135,.19,.165],[0,1.779,.107,.181,.182],
          [0,1.86,.087,.152,.137],[0,1.903,.078,.017]],skin,head,{n:18,steps:2});
        dot([0,1.682,.303],[.052,.072,.054],0xc6845c,head);
        dot([0,1.571,.259],[.138,.111,.078],hair,head,4);
        for(const s of sides){
          dot([s*.176,1.699,.108],[.049,.071,.053],skin,head);
          dot([s*.077,1.726,.273],[.042,.016,.027],black,head);
          cord([[s*.023,1.745,.302],[s*.078,1.762,.282],[s*.152,1.757,.233]],
            [.025,.031,.009],hair,head,{coat:4});
          cord([[0,1.631,.316],[s*.065,1.621,.315],[s*.15,1.596,.255]],
            [.025,.039,.013],0x341f1a,head,{coat:4});
          cord([[s*.151,1.758,.181],[s*.173,1.648,.199],[s*.117,1.539,.24]],
            [.044,.046,.026],hair,head,{coat:4});
        }
        ring([.211,1.658,.131],.041,.067,.013,gold,head,{n:10,face:true});
        sweep([[0,1.757,.09,.19,.206],[0,1.804,.08,.21,.22],
          [0,1.878,.063,.201,.197],[0,1.933,.018,.126,.131],[0,1.964,-.006,.004]],
          (x,y,v)=>tint(rank?0x233b47:red,.92+.19*cos(v*29)),head,{n:18,steps:2});
        ring([0,1.789,.087],.203,.21,.017,rank?gold:0xee7151,head);
        for(const s of sides)cord([[.122,1.823,-.097],[.22,1.788,-.211],[.26+s*.081,1.684,-.29]],
          [.057,.044,.011],red,head);
        if(rank){
          ring([0,1.868,.072],.291,.302,.047,leather,head);
          ring([0,1.891,.072],.309,.319,.017,brass,head);
          dot([0,1.92,.054],[.226,.132,.229],iron,head);
          cord([[.171,1.936,.172],[.233,2.059,-.016],[.19,2.16,-.283]],
            [.022,.071,.003],0xe96c37,head,{coat:4});
        }
        sweep([[-.287,.692,.136,.001],[-.291,.697,.135,.069],[-.303,.897,.138,.083],
          [-.318,.931,.137,.039],[-.33,1.033,.131,.039]],0x207365,hip,metal);
        ring([-.296,.853,.138],.082,.082,.023,brass,hip,{n:9});
        dot([-.33,1.039,.13],.044,bronze,hip);
      }
      for(const s of sides){
        const x=s*.17,thigh=joint([s*.209,guard?.961:.924,.011],hip);
        const knee=joint([s*.26,guard?.568:.528,.059],thigh),foot=joint([s*.294,.19,.019],knee);
        const shoulder=joint(guard?[s*.401,1.55,.047]:[s*.386,1.482,.084],chest);
        const elbow=joint(guard?[s*.482,1.305,.055]:[s*.522,1.195,.129],shoulder);
        limbs.push({s,thigh,knee,foot,shoulder,elbow});
        sweep([[x,.942,0,.128],[x,.82,.027,.177],[x,.664,.045,.162,.174],
          [x,.49,.071,.122,.146],[x,.34,.024,.112],[x,.142,.008,.087]],hose,
          v=>[thigh,knee,smooth(.44,.773,v)],{n:12,steps:2});
        sweep([[x,.1,0,.108],[x,.21,-.023,.107],[x,.333,.016,.138],
          [x,.422,.052,.13],[x,.446,.064,.139]],guard?iron:leather,knee,metal);
        ring([x,.414,.054],.133,.14,.021,guard?gold:0x96634b,knee,{n:12});
        sweep([[x,.188,0,.107,.113],[x,.125,.049,.132,.194],[x,.08,.085,.138,.227],
          [x,.022,.085,.14,.231],[x,.017,.075,.003]],(a,b,v)=>v>.57?black:guard?iron:leather,foot,metal);
        if(guard)dot([x,.486,.18],[.131,.127,.065],coat,knee,1);
        sweep([[s*.316,1.483,.046,.085],[s*.413,1.392,.063,.154],[s*.477,1.261,.062,.136],
          [s*.52,1.126,.086,.114],[s*.521,1.017,.152,.129],[s*.511,.944,.24,.119],
          [s*.496,.891,.322,.079]],guard?iron:skin,v=>[shoulder,elbow,smooth(.36,.603,v)],{n:14,steps:2});
        const plate=guard||rank&&s===-1;
        sweep([[s*.287,1.462,.043,.137],[s*.394,1.448,.048,.211,.23],
          [s*.457,1.388,.066,.21,.22],[s*.512,1.31,.069,.169,.192]],
          plate?coat:linen,shoulder,{n:14,steps:2,coat:plate?1:0});
        sweep([[s*.486,1.349,.067,.191,.205],[s*.495,1.334,.068,.195,.21],
          [s*.509,1.309,.069,.175,.205]],plate?trim:0xb38462,shoulder,metal);
        if(plate){
          dot([s*.449,1.45,.068],[.208,.151,.208],iron,shoulder,1);
          for(let k=-1;k<=1;k++)dot([s*(.51+.076*k),1.483,.239-.016*k*k],.028,brass,shoulder,1,0,7);
          ring([s*.449,1.458,.072],.207,.212,.024,trim,shoulder,{n:12});
          if(rank)dot([s*.47,1.599,.113],[.06,.035,.072],glass,shoulder,3,.63);
        }
        sweep([[s*.532,1.093,.104,.139],[s*.529,1.019,.152,.148],
          [s*.511,.926,.257,.129],[s*.496,.893,.327,.098]],guard?coat:0xd3ab79,elbow,metal);
        for(let j=0;j<3;j++){
          const p=[s*(.528-.012*j),1.063-.059*j,.126+.082*j];
          const [px,py,pz]=p,w=.147-j*.015;
          sweep([[px,py+.011,pz-.014,w],[px,py,pz,w+.01],[px,py-.011,pz+.014,w]],
            guard?trim:0xba885b,elbow,metal);
        }
        dot([s*.482,.85,.382],[.113,.136,.14],guard?iron:leather,elbow,1);
        for(let j=0;j<4;j++){
          dot([s*(.407+.046*j),.84,.477],[.031,.07,.066],guard?coat:0x72412c,elbow,1,0,7);
        }
      }
      // The new surfaces are rigid skin islands. Each wrist inherits the
      // elbow's translation and has an independent orientation in chest space.
      const right=limbs[0],left=limbs[1];
      const main=joint(guard?[-.497,.976,.2]:[-.559,.884,.279],right.elbow);
      const shield=guard?joint([.503,.978,.203],left.elbow):null;
      let inverse;
      function wrist(b,arm,id,pitch,yaw,bank){
        const q=b[id].quaternion;
        inverse??=q.clone();
        inverse.copy(b[arm.shoulder].quaternion).multiply(b[arm.elbow].quaternion).invert();
        b[id].rotation.set(pitch,yaw,bank,"YXZ");
        q.premultiply(inverse);
      }
      function watch(b,p){
        const {load,drive,draw,jab,torso,tip,stagger,step,lag,breath,twist,recoil}=p;
        // Fold the elbow beside the shield, level the point and extend it
        // along the line of sight. Hold that line as the shoulder comes back.
        b[hip].rotation.y+=-.07*load+.064*drive+.053*torso;
        b[chest].rotation.x+=-.104*load+.25*drive+.126*torso;
        b[chest].rotation.y+=-.21*load+.174*drive-.049*draw+.14*torso;
        b[head].rotation.y+=.112*load-.102*drive-.118*torso;
        b[right.shoulder].rotation.set(-.218+.207*step-.679*load-.974*drive-.911*jab+.12*draw+.115*lag,
          -.09-.155*load+.206*drive+.228*jab,-.105-.158*load+.109*drive-.055*draw+.079*jab);
        b[right.elbow].rotation.x=-.196+.038*step-.685*load-.394*draw+.089*drive+.134*jab+.09*lag;
        b[left.shoulder].rotation.set(-.247-.078*step-.346*load+.09*drive-.21*draw+.081*torso+.092*lag,
          -.161+.149*drive,-.086-.158*load+.316*drive+.149*torso);
        b[left.elbow].rotation.x=-.484-.256*load+.194*drive+.143*stagger;
        wrist(b,right,main,1.822+.041*breath-.113*step-1.977*load+.099*drive
          -.311*draw-.379*tip+.073*lag-.21*stagger,
          -.307+.215*draw+.581*drive+.294*tip-.096*load,
          .174-.142*draw-.286*drive-.24*tip+.093*twist*recoil);
        wrist(b,left,shield,-.193-.091*step-.16*drive+.11*stagger,
          .033-.205*load+.47*drive+.213*torso,-.091-.085*step+.181*lag);
      }
      function tavern(b,p){
        const {load,drive,draw,jab,torso,tip,stagger,step,lag,time,recoil,charge:cock,follow:carry}=p;
        // The shoulder reverses first. The cask lags behind the torso,
        // swings through the turn, and rocks once before settling.
        const sway=sin(2.43*time)*(1-Math.max(load,drive,draw,jab));
        b[hip].rotation.y+=-.115*load+.109*drive+.039*sway-.035*draw+.116*torso;
        b[chest].rotation.x+=.068+.076*load+.175*drive+.041*draw+.048*torso;
        b[chest].rotation.y+=-.41*load+.369*drive-.091*draw+.292*torso+.063*sway;
        b[chest].rotation.z+=-.081*sway-.099*load+.109*drive-.084*draw+.084*torso;
        b[head].rotation.y+=.201*load-.176*drive+.08*sway-.179*torso;
        b[right.shoulder].rotation.set(-.113+.187*step+.079*load-1.07*drive
          -.839*jab+.101*lag,-.1-.224*load+.152*drive+.206*jab,-.175-.548*load-.211*draw+.148*drive+.168*jab);
        b[right.elbow].rotation.x=-.17-.666*cock-.24*draw-.092*jab+.083*lag;
        b[left.shoulder].rotation.set(-.212-.37*step-.6*load+.592*drive+.389*torso+.17*lag,
          -.16-.13*load,.094+.425*drive+.214*draw+.203*lag);
        b[left.elbow].rotation.x=-.28-.3*load-.142*sway+.13*drive;
        wrist(b,right,main,1.919+.083*sway-.089*step-1.41*cock-.153*carry
          -.219*draw-.534*tip-.175*stagger+.06*recoil,
          -.356-.614*cock+.876*carry-.068*draw+.786*tip,
          .241+.517*cock-.422*carry+.086*draw-.314*tip+.101*sway);
        b[main].rotateY(1.213*cock-.284*carry+.153*draw-.296*tip);
      }
      const pose=guard?watch:tavern;
      return (b,{time,travel,move,charging,wind,elapsed,sweepTime,sweepDuration,
        kick,lag,twist,localX,localZ,stagger,fall,contactAge})=>{
        const phase=travel*TAU/(guard?1.62:1.78),breath=sin(time*2.91);
        const active=(1-stagger)*(1-fall);
        const drop=charging?smooth(guard?.742:.596,1,wind):0;
        const load=charging?smooth(.018,guard?.663:.561,wind)*(1-drop)*active:0;
        // u=1 is the gameplay contact. Lead with the trunk and let the cask
        // pass through contact later than the point. Recovery uses seconds.
        const u=sweepDuration?sweepTime/sweepDuration:0,after=sweepTime-sweepDuration;
        const light=active*(charging?1-smooth(0,.31,wind):1);
        const torso=smooth(0,guard?.96:1,u)*(1-smooth(.021,guard?.292:.358,after))*light;
        const jab=smooth(.1,guard?1.09:1.16,u)*(1-smooth(.043,guard?.337:.392,after))*light;
        const tip=smooth(guard?0:.19,guard?1.06:1.31,u)*(1-smooth(.079,guard?.397:.442,after))*light;
        // The slam already brings the arm into the next ready pose. Let it
        // settle there briefly if the normal attack is still on cooldown.
        // If both attacks are ready, fold out of extension ahead of the
        // follow-up instead of keeping the arm straight through both hits.
        const release=1-smooth(0,guard?.724:.655,u);
        const drive=(charging?drop:(1-smooth(.049,guard?.439:.49,elapsed))*release)*active;
        const rest=smooth(.1,.488,elapsed)*(1-smooth(.568,.89,elapsed));
        const gather=smooth(0,.4,u)*(guard?.51:.62);
        const draw=charging?0:(rest+(1-rest)*gather)*(1-smooth(0,.96,u))*active;
        const extend=drive+jab,coil=load+draw*.38;
        const motion=move*(1-Math.max(coil,extend))*(1-.72*stagger);
        const step=motion*sin(phase),bob=motion*abs(sin(phase));
        const recoil=(guard?.79:1)*(kick-.23*lag);
        const bend=.083*coil+.122*drive+.046*jab+.162*stagger;
        b[hip].position.y+=.008-.022*bob-.33*bend-.061*fall;
        b[hip].position.z+=-.047*coil+.061*extend+(guard?.057:.019)*jab+.022*localZ*(lag+kick);
        b[hip].rotation.y=.044*step+.049*twist*recoil;
        b[chest].rotation.x=.032+.019*breath+.087*motion+.212*localZ*recoil+.32*stagger+.216*fall;
        b[chest].rotation.y=-.104*step+.19*twist*recoil;
        b[chest].rotation.z=.038*step-.137*localX*recoil;
        b[head].rotation.x=-.064*motion+.092*coil-.125*drive-.075*jab
          -.177*lag+.189*stagger+.043*(1-smooth(.025,.095,contactAge))*kick;
        b[head].rotation.y=.062*sin(time*1.93)-.55*b[chest].rotation.y+.105*twist*lag;
        for(const {s,thigh,knee,foot} of limbs){
          const lift=max(0,s*cos(phase))*motion;
          const compress=bend+lift*.23;
          b[thigh].rotation.x=s*.278*step-compress;
          b[knee].rotation.x=compress*1.93+.42*fall;
          b[foot].rotation.x=-s*.21*step-.85*compress;
        }
        const turn=charging?smooth(.732,1,wind):0;
        const charge=charging?smooth(.061,.704,wind)*(1-turn)*active:0;
        const follow=(charging?turn:(1-smooth(.092,.542,elapsed))*release)*active;
        pose(b,{time,step,lag,recoil,twist,stagger,breath,load,drive,draw,jab,torso,tip,charge,follow});
      };
    };
  }

  // The new watch levitates on its central pivot. The dial is part of the body.
  function clock({joint,sweep,cord,dot,ring,rank}){
    const hub=joint([0,1.13,0],0),rim=joint([0,1.244,-.214],hub);
    const face=joint([0,1.228,.453],hub),weight=joint([0,.759,.031],hub);
    const hand=joint([0,1.228,.473],face),arms=[];
    const rimColor=rank?brass:gold;
    const arc=(a,r,z=-.214)=>[r*cos(a),1.244+r*sin(a),z];
    ring([0,1.244,-.214],.659,.659,.064,bronze,rim,{face:true,n:32});
    ring([0,1.244,-.166],.642,.642,.021,brass,rim,{face:true,n:32});
    for(let j=0;j<16;j++){
      const a=TAU*j/16;
      const pts=[arc(a,.626),arc(a,.711),arc(a,.767),arc(a,.774)];
      sweep(pts.map((p,i)=>[...p,i===3?.001:.062,i===3?.001:.083]),
        rimColor,rim,{n:4,steps:1,coat:1,axis:[0,0,1]});
      if(j%2)cord([arc(a,.39),arc(a,.605)],.046,bronze,rim,{coat:1,n:6,steps:1});
    }
    dot([0,1.15,0],[.498,.527,.421],0x226071,hub,1,0,22);
    for(const h of [.884,1.14,1.516]){
      const w=h>1.5?.368:h<1?.44:.493;
      ring([0,h,0],w,w*.862,.035,rimColor,hub);
    }
    sweep([[0,1.215,.179,.392],[0,1.228,.348,.414],[0,1.228,.412,.347],
      [0,1.228,.46,.348],[0,1.228,.469,.002]],(x,y,v)=>v<.72?bronze:0x123041,face,metal);
    ring([0,1.228,.452],.355,.355,.047,rimColor,face,{face:true,n:26});
    ring([0,1.228,.477],.296,.296,.015,glass,face,{face:true,n:24,glow:.77});
    for(let j=0;j<12;j++){
      const a=j*TAU/12;
      const point=r=>[r*cos(a),1.228+r*sin(a),.481];
      cord([point(.262),point(j%3?.23:.176)],j%3?.013:.022,ivory,face,{n:5,steps:1,glow:.41});
      if(j%3===0)dot(point(.347),.042,bronze,face,1);
    }
    dot([0,1.228,.487],.118,0x103849,face,3);
    dot([0,1.228,.554],.09,glass,face,3,1.31);
    ring([0,1.228,.592],.084,.084,.015,brass,face,{face:true,n:16});
    cord([[0,1.228,.492],[.124,1.396,.492]],[.033,.014],brass,hand,{coat:1,steps:1});
    cord([[0,1.228,.492],[-.113,1.292,.492]],[.035,.013],rimColor,hand,{coat:1,steps:1});
    cord([[0,.785,.037],[0,.389,.056]],.048,gold,weight,{coat:1});
    dot([0,.362,.056],[.176,.189,.11],bronze,weight,1);
    dot([0,.362,.148],[.121,.136,.06],glass,weight,3,.59);
    ring([0,.362,.161],.132,.143,.022,rimColor,weight,{face:true,n:12});
    for(const s of sides){
      const arm=joint([s*.445,1.126,.019],hub);
      arms.push({s,arm});
      dot([s*.512,1.098,.047],[.145,.142,.144],iron,arm,1);
      ring([s*.52,1.128,.052],.143,.137,.026,rimColor,arm,{n:12});
      cord([[s*.523,1.059,.061],[s*.682,.918,.157],[s*.689,.755,.229]],
        [.099,.069,.081],bronze,arm,{coat:1});
      dot([s*.686,.748,.218],.138,0x226071,arm,1);
      dot([s*.686,.745,.326],.069,glass,arm,3,.86);
      for(const n of sides){
        sweep([[s*.689+n*.043,.737,.243,.059],[s*.688+n*.122,.672,.287,.053],
          [s*.689+n*.129,.555,.437,.034],[s*.688+n*.042,.522,.467,.001]],
          (x,y,v)=>blend(gold,brass,v),arm,metal);
      }
      if(rank){
        for(let j=0;j<3;j++){
          sweep([[s*.51,1.219,.015,.07],[s*.747,1.333-j*.08,-.048,.102],
            [s*.91,1.419-j*.118,-.072,.078],[s*(1.14-j*.071),1.63-j*.221,-.149,.001]],
            j===1?0x258a9b:brass,hub,{coat:1,n:7,steps:2});
        }
      }
    }
    return (b,{time,move,ready,strike,kick,lag,twist,stagger,fall})=>{
      b[hub].position.y+=.083*sin(3.34*time)+.21*ready-.123*strike-.158*stagger-.431*fall;
      b[hub].rotation.x=-.092+.059*sin(2.11*time)+.17*move-.204*ready+.237*strike-.26*kick;
      b[hub].rotation.z=.112*sin(2.57*time)+.42*twist*kick+.55*fall;
      b[rim].rotation.z=time*.73+ready*1.81+strike*1.06;
      b[face].rotation.x=-.442-.069*sin(3.04*time)+.18*lag;
      b[hand].rotation.z=-time*1.59-.8*strike;
      b[weight].rotation.z=.47*sin(time*4.7)+.37*lag;
      for(const {s,arm} of arms){
        b[arm].rotation.z=s*(.033+.1*sin(time*3.29)+.49*ready-.36*strike+.27*lag);
        b[arm].rotation.x=-.2-.21*move-.684*strike+.208*kick+.17*stagger;
      }
    };
  }

  for(const key of ["rat","hound","rift"])register("guild-"+key,beast(key));
  register("guild-thug",patrol(false));
  register("guild-guard",patrol(true));
  register("guild-clock",clock);
  const rigs=new WeakMap(),controllers=new WeakMap();
  // The baked upper arm and chest meet in a narrow strip beside the collar.
  // Widen just that blend at both axillae. Preserve the elbow, head and rigid
  // prop influences. Both LODs and all patrols share this weight buffer.
  const fitted=new WeakSet();
  function fitCoat({position,skinWeight,skinIndex},guard){
    if(fitted.has(skinWeight))return;
    fitted.add(skinWeight);
    const index=skinIndex.array,weight=skinWeight.array,armY=guard?1.55:1.482;
    for(let i=0;i<position.count;i++){
      const x=abs(position.getX(i)),dy=position.getY(i)-armY;
      if(x<=.169||x>=.60||dy<=-.334||dy>=.38)continue;
      const bone=position.getX(i)<0?7:12;
      let arm=-1,chest=-1;
      for(let j=4*i;j<4*i+3;j++){
        if(index[j]===bone)arm=j;
        else if(index[j]===2)chest=j;
      }
      if(arm<0||chest<0)continue;
      const feather=.69*smooth(-.334,-.162,dy)*(1-smooth(.24,.38,dy))
        *smooth(.169,.31,x)*(1-smooth(.43,.6,x));
      const sum=weight[arm]+weight[chest],share=smooth(.135,.58,x-.073*dy);
      weight[arm]+=(sum*share-weight[arm])*feather;
      weight[chest]=sum-weight[arm];
    }
    skinWeight.needsUpdate=true;
  }
  // Fixed points on the bind surface, resolved once per shared geometry.
  // The strike trails follow the posed prop tips, teeth and dorsal crystals.
  const sockets={
    rift:[[0,1.41,1.43],[0,1.96,.16],[0,1.78,-.23],[0,1.54,-.64]],
    clock:[[0,1.2,.39],[-1.1,1.75,0],[1.1,1.75,0],[0,.39,.068]],
    guard:[[-.402,2.426,.2],[.503,1.211,.503]],
    thug:[[-.56,1.56,.591],[-.56,1.56,-.032]],
    hound:[[0,1.21,1.407]],rat:[[0,.42,1.12]]
  };
  const indices=new WeakMap(),poses=new WeakMap();
  function onSurface(mesh,m,t){
    if(!m.action||m.dead||m.broken>0||t>m.action.at+m.action.duration+.34)return;
    const geo=mesh.geometry,points=geo.attributes.position,skin=m.site.skin;
    const held=skin==="guard"||skin==="thug";
    if(!indices.has(points)){
      const vertex=mesh.position.clone();
      indices.set(points,sockets[skin].map(([x,y,z],slot)=>{
        let result=0,distance=Infinity;
        for(let i=0;i<points.count;i++){
          if(held&&mesh.material.map&&geo.attributes.skinIndex.getX(i)!==14+(skin==="guard"?slot:0))continue;
          vertex.fromBufferAttribute(points,i);
          const r=(vertex.x-x)**2+(vertex.y-y)**2+(vertex.z-z)**2;
          if(r<distance){distance=r;result=i;}
        }
        return result;
      }));
    }
    mesh.updateMatrixWorld(true);
    const v=mesh.position.clone();
    const samples=indices.get(points).map(i=>mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).toArray());
    if(held){
      samples.push(v.setFromMatrixPosition(mesh.skeleton.bones[14].matrixWorld).toArray());
      if(skin==="thug")samples[0]=samples[0].map((x,i)=>(x+samples[1][i])*.5);
    }
    const old=poses.get(m);
    const trace=old&&old.action===m.action&&old.t<=t?old.trace:[];
    if(!trace.length||t!==old?.t)trace.push({t,p:samples[0],grip:samples[2]});
    while(trace.length>16||trace[0]?.t<t-.142)trace.shift();
    poses.set(m,{t,action:m.action,samples,trace});
  }
  function spawn(T,site){
    if(!globalThis.CoastDelivery?.catalog)preload();
    if(!rigs.has(T))rigs.set(T,TideFauna.create(T));
    const fauna=rigs.get(T);
    const mesh=fauna.spawn({...site,kind:"guild-"+site.skin,isBoss:false,role:site.leader?"reef":"supply"});
    controllers.set(mesh,fauna);
    return mesh;
  }
  function update(mesh,m,t,floor,pxPerMetre){
    controllers.get(mesh).update(mesh,m,t,floor,pxPerMetre);
    const skin=m.site.skin;
    if(mesh.material.map&&(skin==="guard"||skin==="thug"))fitCoat(mesh.geometry.attributes,skin==="guard");
    onSurface(mesh,m,t);
  }
  let city;
  const preload=()=>city??=TideFauna.load("assets/guild-hide.js");
  if(!globalThis.CoastDelivery?.catalog&&globalThis.Grande?.ric&&!globalThis.Grande?.region)preload();
  return {spawn,update,get ready(){return preload();},pose:m=>poses.get(m)};
})();
