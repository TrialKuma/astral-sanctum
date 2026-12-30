"use strict";

// The ribbons, book leaves and sockets share the simulation clock. Each flight
// owns its release position; moving, dodging or casting again cannot drag it.
function makeHaartArt(api){
  const {floor,mist,glow,solid,shine,models,frame,groundAt,thread,strip,streak,sprite,
    light,flare,spray,decal,bounce,add,sub,mul,blend,cross,unit,radial,up,
    heading,rng,smooth,out,sat,fade}=api;
  const {PI,sin,cos,min,max,abs,hypot,sqrt,atan2}=Math,turn=PI*2;
  const brass=0xffc458,ivory=0xfff6d5,lapis=0x67dffe,silk=0xe591ff,
    honey=0xffae36,mint=0x72ffd3,amethyst=0xcd85ff;
  const palette={1:silk,3:brass,4:0xf2c96b,5:mint,6:0xf7d488,7:amethyst};
  const tint=i=>palette[i];
  const at=(e,h=.15)=>groundAt([e.x,0,e.z],h);
  const polar=(p,a,r,h=0)=>add(add(p,radial(a),r),up,h);
  const edge=(p,r,a,h=.16)=>groundAt(add(p,radial(a),r),h);
  const castingOrigin=(e,h=1.42)=>e.origin||e.hand||add(at(e,h),heading(e),.7);
  const rise=(t,d)=>smooth(t/d);
  const arch=u=>max(0,sin(PI*u));
  function pointOfLight(p,c,a,r,t){
    if(a<=0)return;
    light(glow,p,r*1.2,c,.37*a);
    flare(add(p,frame.eye,.05),r,c,a,t);
    flare(add(p,frame.eye,.07),r*.52,ivory,a,t);
  }
  function wake(p,r,c,a,t,start=0,extent=turn){
    if(a<=.005||r<.06)return;
    const count=max(22,Math.ceil(extent*r*2.4));
    const path=u=>edge(p,r,start+u*extent);
    thread(shine,count,path,.055,c,u=>a*(extent===turn?1:arch(u)));
    thread(mist,count,path,.23,c,.58*a,7,t);
  }
  function sigil(p,r,t,a){
    if(a<=.01||r<.06)return;
    // The same four-pointed star is engraved on the tome and the pendulum.
    decal(shine,p,r,t*.63,ivory,a,28,t,0,r>2?8:4);
  }
  // The dark face keeps the stroke readable over sand as well as stone.
  // Its bright edge is narrower so the bloom pass retains the silhouette.
  function stroke(path,w,c,a,t,n=24){
    if(a<=.01)return;
    const width=u=>w*arch(u)**.61;
    thread(solid,n,path,width,c,a,32,t);
    thread(shine,n,path,u=>(.052+.14*w)*arch(u)**.36,c,u=>.82*a*arch(u)**.56);
  }
  // A folded, gilt quill seen along the shot axis. Keep its nib fixed on
  // the flight sample even when the camera looks straight down the lane.
  function quill(p,axis,len,c,a,t){
    if(len<=.01||a<=.01)return;
    const wing=mul(unit(cross(frame.eye,axis)),len*.196);
    strip(solid,1,33,t,u=>{
      const q=add(p,axis,len*(u-1));
      return [add(q,wing),add(q,wing,-1),c,a];
    });
    streak(shine,p,add(p,axis,-len*.76),len*.065,ivory,.84*a);
  }
  function gather(p,t,k,c){
    if(!p||k<=0)return;
    const a=rise(k,.38),s=.86-.58*k;
    for(let j=0;j<2;j++){
      const curl=u=>{
        const v=j*PI+u*2.32-k*2.7,w=s*(.24+.76*u);
        return add(add(p,frame.right,w*cos(v)),frame.top,w*sin(v)*.78);
      };
      stroke(curl,.082,j?brass:c,a,t,12);
    }
    pointOfLight(p,c,.78*a,.15+.36*k,t*4);
    bounce(p,c,2.2*a);
  }

  // HW1. One illuminated spine and two small silent tributaries. They
  // share the attack's impact time, including air swings and close shots.
  function stitch(e){
    const t=e.t,D=max(.001,e.duration),k=sat(t/D),a=fade(t,D,D+(e.linked?.14:.105));
    if(!a)return;
    const from=castingOrigin(e),to=groundAt([e.X,0,e.Z],e.y??1);
    const axis=unit(sub(to,from)),n=unit(cross(frame.eye,axis));
    const lead=blend(from,to,k),side=(e.side||1)*out(k*4);
    const tail=blend(from,lead,smooth((t-D)/.12));
    const path=u=>add(blend(tail,lead,u),n,side*arch(u)*(e.linked?.32:.16)*a);
    const w=e.linked?.58:1,c=e.linked?brass:lapis;
    stroke(path,.155*w,c,a,t,14);
    if(!e.linked){
      const lash=u=>add(path(u),n,-.41*side*arch(u)*a);
      thread(shine,16,lash,u=>.046*arch(u),brass,a);
      pointOfLight(from,brass,fade(t,0,.09),.56,t*4);
      bounce(lead,lapis,2.2*a);
    }
    const length=min(1.31*w,hypot(...sub(lead,tail)));
    quill(lead,axis,length,c,a,t);
    pointOfLight(lead,c,a,.5*w,t*3);
  }

  // HW2. A single transverse pulse expands from the wielder to the actual
  // hit radius. The short counter-rotating gilt arcs are the after-oscillation.
  function resonance(e){
    const t=e.t,p=at(e),r=e.reach,a=fade(t,.113,e.life);
    const w=r*(.14+.86*out(t/.18)),theta=atan2(e.uz,e.ux)+e.side*t*4;
    const tip=e.origin||e.trail?.at(-1)?.tip||add(at(e,1.12),heading(e),.91);
    pointOfLight(tip,lapis,fade(t,.03,.18),.72,theta);
    bounce(tip,lapis,7*fade(t,0,.24));
    sigil(p,w*.51,t,.54*a);
    wake(p,w,lapis,a,t);
    decal(glow,p,w*1.19,theta,0x258dff,.55*a,6,t,.078);
    // A second, fainter wave crosses the inner orbit after the first edge.
    const echo=r*out((t-.053)/.25);
    wake(p,echo,lapis,.56*a,t);
    strip(mist,52,7,t,u=>{
      const v=u*turn,b=edge(p,w,v),h=.22+.29*(1+cos(v*3-t*11));
      return [b,add(b,up,h),0x36b1d2,.69*a,lapis,0];
    });
    for(let j=0;j<3;j++){
      const q=theta+j*turn/3;
      wake(p,w*.93,brass,a,t,q,1.39);
      pointOfLight(edge(p,w*.93,q+.8),brass,.64*a,.36,q);
      const curl=u=>edge(p,w*(.46+.47*out(u)),q+.8*u,.23+.29*arch(u));
      thread(shine,18,curl,u=>.06*arch(u),lapis,.73*a);
    }
  }

  // H01. The three shuttles start at successive wrist poses. Open a loop
  // behind each travelling nib, pull it taut, then release it from the fingers.
  function mindThread(e){
    const t=e.t-e.launchDelay;
    if(t<0)return;
    const D=e.range/e.speed,k=sat(t/D),a=fade(t,D+.022,D+.206);
    if(!a)return;
    const j=e.index||0,dir=heading(e),f=unit(cross(frame.eye,dir));
    const center=((e.sk.hits||3)-1)*.5,lane=(j-center)/max(1,center);
    const from=castingOrigin(e),to=groundAt(add(at(e),dir,e.range),1.08);
    // A moving hand can be metres off the cast line at release. Ease only
    // the launch offset away, then track the same distance as the hit sweep.
    const base=[e.x,from[1],e.z],offset=sub(from,base);
    const join=min(e.range,max(2.52,hypot(...offset)*1.62));
    const swing=min(.72,e.width*.31),release=smooth((t-D)/.206);
    const path=u=>{
      const v=k*(u+(1-u)*release),phase=j*turn/3+v*6.1;
      const fold=sin(phase)*arch(v)*(.33+.67*fade(k,.66,1));
      const w=swing*(fold+lane*.45*out(v*5));
      const spine=add(blend(base,to,v),offset,fade(v*e.range,0,join));
      return add(add(spine,f,w),up,.16*arch(v));
    };
    const tip=path(1),pulse=fade(t,D-.006,D+.104);
    const train=u=>path(1-(1-u)*min(1,.31/max(k,.001)));
    const fringe=u=>add(train(u),f,(j%2?1:-1)*.32*arch(u)*out(k*6));
    stroke(path,.127,0xc56dfb,a*.94,t,30);
    stroke(train,.211,silk,.91*pulse,t,14);
    thread(shine,14,fringe,u=>.041*arch(u),brass,.88*pulse);
    // Use the actual chord behind the nib. Extrapolating its tangent can
    // throw a wing behind the hand on the first few frames of a short loop.
    const nib=sub(tip,path(max(0,1-1.17/max(.001,e.range*k))));
    quill(tip,unit(nib),min(1.17,hypot(...nib)),silk,pulse,t);
    pointOfLight(tip,silk,pulse,.48,t*4);
    pointOfLight(from,silk,fade(t,0,.09),.55,.3);
    bounce(tip,silk,3.2*pulse);
  }
  function clasp(m,t){
    const s=min(1.8,m.site.size||1),a=smooth(m.rooted/.21),p=at(m,.23*s);
    // Two turns intersect on the camera side, meeting at a small gold stitch.
    const front=atan2(frame.eye[2],frame.eye[0]),r=.76*s;
    for(const sign of [-1,1]){
      const loop=u=>polar(p,front+turn*u,r,s*(.32+sign*.29*sin(turn*u)));
      thread(solid,24,loop,.112,0x4c1a69,a*.9);
      thread(shine,24,loop,.054,silk,a);
    }
    const knot=polar(p,front,r,.32*s);
    pointOfLight(knot,brass,(.71+.19*sin(t*6))*a,.35*s,0);
  }
  function pinch(e){
    const t=e.t,a=fade(t,.01,.19);
    if(!a)return;
    const q=at(e,e.y??.91),r=min(1.6,e.scale||1)*(.25+.94*a);
    const d=heading(e),n=unit(cross(frame.eye,d)),sign=(e.index||0)===1?-1:1;
    const path=u=>add(add(q,n,sign*(2*u-1)*r),d,(.2-.58*arch(u))*r);
    stroke(path,.158,silk,a,t,11);
    pointOfLight(path(.5),brass,.67*a,.41,t*5);
  }

  // H02 Cognitive Barrier: translucent gold-cyan geometric wave rings & floating rune facets (no mineral rocks).
  function curtain(e){
    const t=e.t,hit=e.sk.delay||0,p=at(e),r=e.radius;
    const age=t-hit,wind=smooth(t/max(.01,hit)),a=fade(age,.18,e.life-hit);
    const far=atan2(-frame.eye[2],-frame.eye[0]);
    const burst=fade(age,.018,.32)*wind;
    const w=r*(.16+.84*wind*wind);
    if(burst>.01){
      sigil(p,w*.92,t*1.4,.72*burst);
      decal(glow,p,w*1.08,t*.5,brass,.46*burst,6,t,.08);
      wake(p,w,brass,burst,t);
      wake(p,w*.68,lapis,.78*burst,-t*1.3);
      for(let j=0;j<6;j++){
        const v=far+turn*j/6+t*.6;
        const chord=u=>blend(edge(p,w*.96,v,.24),edge(p,w*.96,v+turn/6,.24),u);
        thread(shine,10,chord,.046,j%2?brass:lapis,.86*burst);
        pointOfLight(edge(p,w*.96,v,.24),brass,.82*burst,.44,v);
      }
      bounce(add(p,up,1.24),brass,7.2*burst);
      if(age>=0)spray(p,18,age,.38,r*.85,.92,brass);
    }
    if(a<=.01)return;
    for(let j=0;j<6;j++){
      const lift=out((age+.11-.02*abs(j-2.5))/.2);
      const h=1.85*lift*a;
      if(h<.03)continue;
      const start=far+(j-2.5)*.68-.26,extent=.52;
      const base=u=>edge(p,1.18+.36*lift,start+u*extent,.18);
      const crest=u=>{
        const peak=1-.42*abs(2*u-1);
        return polar(base(u),start+u*extent,.08,peak*h);
      };
      strip(mist,12,7,t+j,u=>[crest(u),base(u),lapis,.38*a,brass,.18*a]);
      thread(shine,12,crest,.045,brass,.9*a);
      thread(shine,12,base,.032,lapis,.74*a);
      pointOfLight(crest(.5),ivory,.72*a,.32,start);
    }
  }
  // Floating golden cognitive geometry facets orbiting Haart during the barrier.
  function guarding(p,t){
    const a=smooth(p.barrierTime/.34),q=at(p,.16);
    sigil(q,1.18,t*.8,.42*a);
    for(let i=0;i<4;i++){
      const v=i*turn/4+t*1.15;
      const base=u=>polar(q,v+u*.92,1.06,.24+.08*arch(u));
      const crest=u=>polar(base(u),v+u*.92,.06,.26+.38*arch(u));
      strip(mist,10,7,t+i,u=>[crest(u),base(u),brass,.42*a*arch(u),lapis,.12*a]);
      thread(shine,10,crest,.042,brass,u=>a*arch(u));
      pointOfLight(crest(.5),ivory,.68*a,.26,v);
    }
  }

  // H03 Puppet Decree: overhead golden marionette cross-bar, descending control strings & fluttering tome pages.
  function page(p,velocity,w,roll,t,a){
    const axis=unit(velocity),normal=unit(cross(frame.eye,axis)),binormal=cross(axis,normal);
    const across=add(mul(normal,cos(roll)),binormal,sin(roll)),lift=cross(axis,across);
    strip(solid,8,27,t,u=>{
      const v=2*u-1,bend=.21*sin(t*6+4.5*u)-.32*v*v;
      const q=add(add(p,axis,w*v),lift,w*bend);
      const d=add(mul(across,w*.68),lift,.117*w*v);
      return [add(q,d,-1),add(q,d),ivory,a];
    },roll);
  }
  function vortex(e){
    const p=at(e),t=e.t,r=e.radius,D=e.life;
    const pulse=fade(t%(e.sk.interval||.4),.012,.18);
    const close=1-fade(t,D-min(.24,D*.22),D);
    const a=rise(t+.041,min(.115,D*.3))*fade(t,D-min(.067,D*.12),D);
    const w=r*(.68+.32*out(t/.17))*(1-.71*close);
    if(!a)return;
    decal(floor,p,w*1.04,t*.45,0x492269,.48*a,29,t,pulse,8);
    sigil(p,w*.84,-t*.7,.56*a);
    // Overhead golden puppet control cross-bar & vertical marionette threads.
    const crossH=2.95*(1-.45*close),topCenter=add(p,up,crossH),crossSpan=w*.72;
    const yaw=t*.85;
    for(let bar=0;bar<2;bar++){
      const th=yaw+bar*PI*.5;
      const aEnd=polar(p,th,crossSpan,crossH),bEnd=polar(p,th+PI,crossSpan,crossH);
      const beam=u=>add(blend(aEnd,bEnd,u),up,.08*arch(u));
      stroke(beam,.135,brass,.92*a,t,14);
      for(const tipPt of [aEnd,bEnd]){
        pointOfLight(tipPt,brass,.84*a,.42,th);
        const dropPt=edge(p,w*.56,atan2(tipPt[2]-p[2],tipPt[0]-p[0])-.35*sin(t*3+bar),.22);
        const stringPath=u=>add(blend(tipPt,dropPt,u),radial(th+PI*.5),.14*sin(PI*u*2+t*7));
        thread(glow,14,stringPath,.095,silk,.45*a);
        thread(shine,14,stringPath,.032,ivory,.88*a);
      }
    }
    pointOfLight(topCenter,ivory,.88*a,.62,yaw);
    // Swirling golden-violet command silk spirals & tome pages (no green wind/leaves).
    for(let j=0;j<2;j++){
      const start=PI*j-3.13*t;
      const angle=u=>start+5.09*u;
      const path=u=>{
        const v=angle(u),rad=w*(.12+.85*u);
        const depth=cos(v)*frame.eye[0]+sin(v)*frame.eye[2];
        const h=.21+(1-.8*close)*(.75+.38*j-.55*depth+.22*pulse)*arch(u);
        return polar(p,v,rad,h);
      };
      strip(mist,34,7,t+j,u=>{
        const q=path(u),d=radial(angle(u)),f=arch(u);
        return [add(add(q,up,-.22),d,-.52),add(add(q,up,.28),d,.28),
          0x3c185c,.64*a*f,brass,.52*a*f];
      });
      stroke(path,.26+.08*pulse,j?silk:brass,a,t+j,38);
      const crest=u=>add(add(path(u),up,.38*arch(u)),radial(angle(u)),.16+.18*arch(u));
      thread(shine,32,crest,u=>.048*arch(u),ivory,.78*a);
    }
    for(let j=0;j<9;j++){
      const k=(t*(.68+.31*rng(j+5))+j*.618)%1;
      const v=j*2.4-turn*(k*.88+t*.31),d=w*(1-.91*k);
      const h=.34+(1.16+1.14*rng(j+8))*arch(k)*(1-close);
      const q=polar(p,v,d,h),dir=add(radial(v-PI*.5),up,.51*cos(PI*k)+.17*sin(v));
      const scale=(.34+.22*rng(j+12))*arch(k)**.36*(1-close);
      const opacity=a*min(1,arch(k)*2.7);
      page(q,dir,scale,j*2.4+4.17*t,t,opacity);
    }
    pointOfLight(add(p,up,.36),brass,a*(.48+.41*pulse+.5*close),.76+close*.44,t*1.8);
    bounce(add(p,up,.95),brass,(5+6*pulse+8*close)*a);
  }

  // H04 Mind Drain: sweeping fan arc + cyan-gold mental light streams siphoned back into Haart's tome.
  function mindDrain(e){
    const t=e.t,delay=e.sk?.delay||.14,k=sat(t/e.life),a=fade(k,.28,1);
    if(a<=.005)return;
    const p=at(e,.22),caster=frame.player?at(frame.player,1.18):add(p,up,1.18);
    const f=heading(e),sideVec=[-f[2],0,f[0]],r=e.sk?.range||9;
    const half=(e.sk?.angle||115)*PI/360;
    const sweepProgress=out(sat(t/max(.08,delay+.12)));
    for(let row=0;row<2;row++){
      const rad=r*(.22+.78*sweepProgress)*(row?.76:1);
      const arcPath=u=>{
        const th=(2*u-1)*half;
        const dir=add(mul(f,cos(th)),sideVec,sin(th));
        return groundAt(add(p,dir,rad),.32+.28*row+.35*arch(u));
      };
      stroke(arcPath,row?.14:.22,row?brass:mint,a*(row?.78:.94),t,28);
    }
    const list=e.targets||[];
    if(t>=delay*.65){
      const drainT=sat((t-delay*.65)/max(.15,e.life-delay*.65));
      for(let j=0;j<list.length&&j<8;j++){
        const m=list[j];
        const from=at(m,.92*min(1.6,m.site?.size||1));
        const chord=sub(caster,from),perp=unit(cross(up,chord));
        const siphon=u=>{
          const v=sat(u*out(drainT*1.6));
          return add(add(blend(from,caster,v),up,1.35*arch(v)),perp,(j%2?1:-1)*.42*arch(v));
        };
        thread(glow,18,siphon,u=>.19*arch(u),mint,.68*a);
        thread(shine,18,siphon,u=>.054*arch(u),ivory,.94*a);
        const orbPos=siphon(drainT);
        pointOfLight(orbPos,j%2?mint:brass,.92*a,.48,t*5+j);
      }
      wake(at(frame.player||e,.18),1.35*out(drainT),mint,.78*a,t);
      pointOfLight(caster,mint,.88*a,.68,t*4);
      bounce(caster,mint,6.5*a);
    }
  }

  // H05 Pathway Strangle: taut criss-crossing gold-violet silk web constriction & shock burst.
  function pathwayStrangle(e,landed){
    const p=at(e,.18),r=e.radius||e.sk?.radius||5.5,t=e.t;
    if(!landed){
      const k=sat(t/max(.01,e.life)),a=rise(k,.25);
      sigil(p,r*(1-.18*k),-t*2,.58*a);
      wake(p,r*(1-.22*k),brass,.74*a,t);
      for(let j=0;j<5;j++){
        const th=j*turn/5+k*.4;
        const chord=u=>blend(edge(p,r,th,.25),edge(p,r,th+PI*.8,.25),u);
        thread(shine,10,chord,.038,j%2?brass:silk,.78*a);
      }
      return;
    }
    const k=sat(t/e.life),a=fade(k,.16,.92),snap=out(k*2.4);
    if(a<=.005)return;
    sigil(p,r*(.35+.65*snap),t*1.8,.78*a);
    wake(p,r*snap,brass,.92*a,t);
    wake(p,r*.72*snap,silk,.76*a,-t);
    decal(glow,p,r*1.06,0,amethyst,.44*a,6,t,.08);
    // Criss-crossing mental garrote wires slicing across the field.
    for(let j=0;j<8;j++){
      const th=j*turn/8+.22;
      const from=edge(p,r*.98,th,.28+.18*(j%2)),to=edge(p,r*.98,th+PI*.75,.28+.18*((j+1)%2));
      const wire=u=>add(blend(from,to,u),up,.24*arch(u)*(1-.5*k));
      stroke(wire,.165,j%2?brass:silk,a,t,14);
      pointOfLight(wire(.5),ivory,.75*a,.42,th);
    }
    const list=e.targets||[];
    for(let j=0;j<list.length&&j<8;j++){
      const m=list[j],mp=at(m,.88*min(1.6,m.site?.size||1));
      const next=list[(j+1)%list.length],np=at(next,.88*min(1.6,next.site?.size||1));
      if(m!==next){
        const linkCut=u=>add(blend(mp,np,u),up,.18*arch(u));
        thread(glow,12,linkCut,.18,brass,.72*a);
        thread(shine,12,linkCut,.058,ivory,.96*a);
      }
      pointOfLight(mp,brass,.9*a,.65,t*6+j);
    }
    pointOfLight(add(p,up,.62),ivory,fade(k,.02,.45),1.65,t*3);
    bounce(add(p,up,.85),brass,14*a);
    spray(p,24,t,e.life*.85,r*.92,1.45,brass);
  }

  // H06 Forbidden Chapter · Consciousness Overwrite: overhead twin-ring golden Mind Astrolabe & vertical overwrite beams (no falling purple minerals).
  function orbit(p,r,t,a){
    if(a<=.005)return;
    const theta=t*.72,skyCenter=add(p,up,4.45);
    decal(floor,p,r*1.04,-theta,ivory,.48*a,28,t,0,8);
    // Giant suspended twin-ring golden Mind Astrolabe in the sky.
    const outerRing=u=>polar(skyCenter,turn*u+theta,r*.96,.08*sin(turn*u*2));
    const innerRing=u=>polar(skyCenter,turn*u-theta*1.4,r*.58,-.06*cos(turn*u*2));
    thread(glow,44,outerRing,.16,brass,.52*a);
    thread(shine,44,outerRing,.052,ivory,.92*a);
    thread(glow,36,innerRing,.13,lapis,.48*a);
    thread(shine,36,innerRing,.042,brass,.88*a);
    for(let k=0;k<6;k++){
      const ang=theta+k*turn/6;
      const spoke=u=>blend(polar(skyCenter,ang,r*.22,0),polar(skyCenter,ang,r*.96,0),u);
      thread(shine,8,spoke,.034,k%2?brass:lapis,.78*a);
      pointOfLight(polar(skyCenter,ang,r*.96,0),brass,.76*a,.38,ang);
    }
    pointOfLight(skyCenter,ivory,.86*a,.82,theta);
    frame.darkness=max(frame.darkness,.14*a);
  }
  function drop(e,landed){
    if(e.i===6)return pathwayStrangle(e,landed);
    const t=landed?e.t:e.t-(e.delay||0);
    if(t<0)return;
    const j=e.index||0,delay=e.sk.delay??.22,interval=e.sk.interval??.13;
    const final=j===(e.sk.hits||6)-1;
    const q=at(e,.12),r=e.sk.radius;
    const center=groundAt([landed?e.centerX:e.X,0,landed?e.centerZ:e.Z],.15);
    if(!landed&&!j)orbit(center,r,t,rise(t,min(.15,delay||.15)));
    if(landed&&(t<interval||final)){
      orbit(center,r,delay+j*interval+t,final?fade(t,.038,e.life*.78):1);
    }
    const skyOrigin=add(q,up,4.45);
    const k=landed?1:sat(t/max(.001,delay)),u=landed?sat(t/(final?.54:.38)):0;
    if(!landed){
      const a=rise(k,.22),wide=final?1.28:.92;
      const head=blend(skyOrigin,q,k*k);
      const beam=v=>blend(skyOrigin,head,v);
      thread(glow,12,beam,v=>(.58-.24*v)*wide,j%2?lapis:amethyst,.56*a);
      thread(shine,12,beam,v=>(.12-.04*v)*wide,ivory,.94*a);
      for(const sign of [-1,1]){
        const helix=v=>{
          const ph=v*8-t*18+sign*PI*.5;
          return add(beam(v),radial(ph),wide*.34*arch(v));
        };
        stroke(helix,.12*wide,sign>0?brass:silk,.86*a,t,16);
      }
      pointOfLight(head,j%2?lapis:amethyst,a,.78*wide,t*3);
      sigil(q,(.92-.48*k)*wide,t*2,.74*a);
      bounce(q,amethyst,k*k*6);
      return;
    }
    const shock=fade(t,.016,final?.46:.31);
    if(shock){
      const force=final?1.32:.86,w=(final?r:e.radius)*out(t/(final?.36:.22));
      const beamFade=fade(t,.01,.18);
      if(beamFade>.01){
        const pillar=v=>blend(skyOrigin,q,v);
        thread(glow,10,pillar,.72*force,final?brass:amethyst,.62*beamFade);
        thread(shine,10,pillar,.16*force,ivory,.96*beamFade);
      }
      sigil(q,w*.92,j*1.1+t*1.5,.76*shock);
      for(let i=0;i<(final?6:4);i++){
        const angle=j*2.4+i*(final?turn/6:PI*.5);
        const edgeAt=v=>edge(q,w*(.78+.22*v),angle+(final?.98:1.35)*v,.14+.24*arch(v)*shock);
        stroke(edgeAt,.21*force,i%2?brass:amethyst,shock,t,14);
      }
      const riseAmt=min(1,out(t/.11)),count=final?10:6;
      for(let i=0;i<count;i++){
        const angle=j*1.7+i*turn/count,dist=force*(.44+.88*rng(i+6));
        const peak=polar(q,angle,dist*riseAmt,(.75+1.25*rng(i+15))*force*riseAmt*(1-u));
        const tail=polar(q,angle,dist*riseAmt*u,.09);
        quill(peak,unit(sub(peak,tail)),hypot(...sub(peak,tail))*.84,i%2?brass:lapis,shock,t);
      }
      pointOfLight(add(q,up,.45),final?brass:amethyst,shock,final?1.98:1.12,.25);
      bounce(add(q,up,1.02),final?brass:amethyst,shock*(final?16:9));
    }
    spray(q,final?20:8,t,.42,final?2.85:1.85,1.48,final?brass:0xf5bafe);
  }

  function contact(e){
    const t=e.t,a=fade(t,.032,.26);
    if(!a)return;
    // Put the flare on the near surface of the target, not inside its shell.
    const size=min(1.76,e.scale||1),p=add(at(e,e.y||.93),frame.eye,.56*size);
    const dir=e.i===7?[0,-1,0]:heading(e),side=unit(cross(dir,frame.eye));
    const w=min(1.46,.49+.52*(e.weight||.6))*(e.shatter?1.27:1);
    if(e.i===4){
      const sweep=u=>add(add(p,side,w*(2*u-1)),up,w*(.41*arch(u)-.29+.34*u));
      stroke(sweep,.124,mint,a,t,10);
      return;
    }
    const book=e.i<0&&!e.melee,c=tint(e.i)||(book?lapis:brass);
    const flash=fade(t,.016,.112),r=w*(.58+flash*.44);
    if(flash){
      streak(solid,p,add(p,dir,r),.166*r,0x282744,flash);
      streak(shine,p,add(p,dir,r),.112*r,c,flash);
      streak(shine,p,add(p,dir,-r),.129*r,ivory,flash);
      pointOfLight(p,c,flash*(e.i===1?.49:.86),r,e.side*.58);
      bounce(p,c,3.7*flash*w);
    }
    const count=book?6:e.i===1?3:5;
    for(let j=0;j<count;j++){
      const v=unit(add(add(dir,side,(rng(j)-.5)*3.2),up,rng(j+9)-.31));
      const d=(.42+rng(j+3))*out(t/.25)*w;
      const q=add(p,v,d);
      if(book)quill(q,v,.71*w*a,j%2?brass:lapis,a,t);
      else streak(shine,q,add(q,v,-.38*w*a),.05*w,c,a);
    }
  }

  function trace(e){
    if(e.t>.92||e.i===4)return;
    const p=at(e),age=fade(e.t,.19,.92);
    decal(floor,p,min(e.radius,1.82),e.x,tint(e.i),.48*age,24,e.t,age,4);
  }
  // Follow the hand only through the casting pose. Once the field opens,
  // its centre is an independent world-space point.
  function dispatch(cue,i,k){
    const from=cue.gatherPoint||cue.origin;
    if(!from||!Number.isFinite(cue.X+cue.Z))return;
    const to=groundAt([cue.X,0,cue.Z],i===7?2.04:.52);
    const d=sub(to,from),n=unit(cross(frame.eye,d));
    const crest=i===7?2.47:1.34;
    const path=u=>add(blend(from,to,u),up,crest*arch(u));
    const sweep=u=>path(k*(.34+.66*u));
    const a=arch(k)**.5;
    if(i===4)for(let j=-1;j<=1;j++){
      const f=sat(k+.067*j);
      const q=add(path(f),n,.47*j*arch(f));
      const v=add(d,up,PI*crest*cos(PI*f));
      page(q,v,.39*a,2.4*k+j,.2*k,a);
    }
    stroke(sweep,i===7?.147:.18,tint(i),a,k*.18,19);
    if(i===7){
      const tip=path(k),nib=sub(tip,path(max(0,k-.16)));
      quill(tip,unit(nib),min(1.19*a,hypot(...nib)),brass,a,k);
      pointOfLight(path(k),brass,a,.67,.5*k);
    }
  }

  function mindLinks(s){
    const list=[];
    for(const m of s.mobs||[]){
      if(!m.dead&&!m.site?.resource&&m.mindLinkUntil>s.time)list.push(m);
    }
    if(list.length<2)return;
    let edges=0;
    for(let aIdx=0;aIdx<list.length;aIdx++){
      const a=list[aIdx],pa=at(a,.82*min(1.6,a.site?.size||1));
      const aAlpha=min(1,(a.mindLinkUntil-s.time)/.45);
      pointOfLight(pa,lapis,.44*aAlpha,.25,s.time*2.4+aIdx);
      for(let bIdx=aIdx+1;bIdx<list.length&&edges<12;bIdx++){
        const b=list[bIdx],dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz;
        if(d2>6.8*6.8+.01)continue;
        edges++;
        const pb=at(b,.82*min(1.6,b.site?.size||1));
        const alpha=min(aAlpha,min(1,(b.mindLinkUntil-s.time)/.45));
        const chord=sub(pb,pa),perp=unit(cross(frame.eye,unit(chord)));
        const lift=.24+.06*sin(s.time*3.8+edges);
        const path=u=>{
          const w=arch(u),sway=.075*w*sin(turn*u-s.time*5.2+edges);
          return add(add(blend(pa,pb,u),up,lift*w),perp,sway);
        };
        thread(glow,16,path,.135,amethyst,.42*alpha);
        thread(shine,16,path,u=>.044*(.42+.58*arch(u)),edges%2?lapis:brass,.86*alpha);
      }
    }
  }
  function puppetMark(m,t){
    const s=min(1.7,m.site?.size||1),a=min(1,(m.puppetUntil-t)*2.5);
    const crown=at(m,2.15*s),body=at(m,.95*s),span=.46*s,yaw=t*1.9;
    for(let k=0;k<2;k++){
      const th=yaw+k*PI*.5;
      const p1=polar(crown,th,span,0),p2=polar(crown,th+PI,span,0);
      thread(shine,6,u=>blend(p1,p2,u),.036,brass,.92*a);
      for(const end of [p1,p2]){
        const str=u=>blend(end,polar(body,th+(end===p1?0:PI),span*.55,0),u);
        thread(shine,6,str,.022,ivory,.78*a);
      }
    }
    pointOfLight(crown,brass,.82*a,.34*s,yaw);
  }
  function field(s){
    const p=s.player,g=p?.gesture,cue=g?.cue;
    if(cue&&!s.aim&&g.spell!=null){
      const t=s.time-g.at,d=cue.sk?.delay||.15;
      if(t>=0&&t<d){
        gather(cue.gatherPoint||cue.origin||g.hand,t,t/d,tint(g.spell));
        if(g.spell===4||g.spell===6||g.spell===7)dispatch(cue,g.spell,t/d);
      }
    }
    if(p?.barrierTime>0)guarding(p,s.time);
    for(const m of s.mobs||[]){
      if(m.dead)continue;
      if(m.rooted>0)clasp(m,s.time);
      if(m.puppetUntil>s.time&&!m.site?.resource)puppetMark(m,s.time);
    }
    mindLinks(s);
  }
  function draw(e){
    switch(e.kind){
      case "wandArc":
        if(e.gather)gather(e.origin,e.t,sat(e.t/e.life),lapis);
        return true;
      case "pulse":stitch(e);return true;
      case "blade":resonance(e);return true;
      case "contact":contact(e);return true;
      case "element-flight":mindThread(e);return true;
      case "element-hit":pinch(e);return true;
      case "ward":
        if(!e.sk)return false;
        curtain(e);return true;
      case "vortex":vortex(e);return true;
      case "fan":mindDrain(e);return true;
      case "meteor":drop(e,false);return true;
      case "blast":drop(e,true);return true;
      case "residue":trace(e);return true;
      default:return false;
    }
  }
  return {tint,draw,field};
}

// Per-region additions to the existing five streams, including the selective
// emissive pass. The painted sheet's horizontal split is at v=.481.
makeHaartArt.fragment=`
  if(mode==27){
    vec3 paper=texture2D(haartMap,vec2(.007,.006)+tex*vec2(.486,.466)).rgb;
    float curve=.78+.26*cos(4.7*u+t*6.+w);
    float foil=pow(max(0.,cos(u*3.+v*2.+w+t*5.)),9.);
    c.rgb=paper*curve+vec3(1.,.91,.55)*foil*.28;
  }else if(mode==28){
    vec3 medal=texture2D(haartMap,vec2(.503,.001)+tex*vec2(.495,.479)).rgb;
    c.rgb=medal;
    c.a*=smoothstep(.13,.56,max(medal.r,medal.g));
  }else if(mode==29){
    float q=atan(p.y,p.x+.00001)-r*5.84+3.13*t;
    vec3 n=texture2D(flowMap,vec2(cos(q),sin(q))*r).rgb;
    float swirl=.5+.5*cos(2.*q+2.8*n.g+1.1*n.r);
    c.rgb=mix(vec3(.09,.035,.16),vec3(.46,.24,.58),n.b*swirl*r);
    c.rgb+=vec3(1.,.85,.48)*pow(swirl,4.)*n.r*(.52+.35*w)*smoothstep(.1,.29,r);
    c.a*=1.-smoothstep(.67,1.,r+.23*(n.b-.5));

  }else if(mode==30){
    vec2 origin=vec2(w>.5?.51:.01,.49);
    vec3 gem=texture2D(haartMap,origin+tex*vec2(.48,.49)).rgb;
    c.rgb=gem*(1.13+.31*sin(t*23.+u));
    c.a*=1.-smoothstep(.82,1.,abs(p.x)+.73*abs(p.y+.13*p.x));
  }else if(mode==31){
    vec3 amber=texture2D(haartMap,vec2(.012,.49)+tex*vec2(.477,.49)).rgb;
    float seam=pow(max(0.,cos(u*17.+v*1.6+t*2.)),11.);
    c.rgb=amber*vec3(1.16,1.02,.89)+vec3(.45,.27,.04)*seam;
    c.a*=(.87-.39*sin(v*3.14))*(1.-smoothstep(.83,1.,v));
  }else if(mode==32){
    // Inked trailing edge with a thin, travelling filament of gold leaf.
    vec3 silk=texture2D(flowMap,vec2(1.47*u-t*1.52,.57*v)).rgb;
    float d=p.y+.27*(silk.b-.5);
    float edge=smoothstep(.01,.72,-d);
    float gold=1.-smoothstep(.02,.25,abs(d-.47+.12*sin(u*9.-t*12.)));
    float beat=.5+.5*cos(11.*u-19.*t);
    vec3 base=c.rgb*c.rgb;
    c.rgb=mix(base*(.32+.27*silk.g),c.rgb*(.71+.26*silk.r),edge);
    c.rgb+=vec3(.96,.77,.4)*gold*(.21+.32*beat);
    c.a*=1.-smoothstep(.59,.95,abs(d)+.18*(silk.r-.5));
  }else if(mode==33){
    // The two vanes of a book nib. The gold slits face the trailing edge.
    float y=abs(p.y);
    float nib=1.-u;
    float cut=abs(u-.53*y-.23);
    float rim=abs(y-nib*1.27);
    float feather=smoothstep(.01,.085,cut);
    vec3 base=c.rgb*(p.y<0.?.45:.87);
    c.rgb=mix(base+vec3(.05,.026,.13),vec3(1.,.8,.4),1.-smoothstep(.016,.099,rim));
    c.rgb+=c.rgb*(.4+.39*smoothstep(.6,.99,u));
    c.a*=(1.-smoothstep(.0,.1,y-nib*1.27))*smoothstep(-.04,.08,u-.47*y);
    c.a*=min(1.,feather+1.-smoothstep(.19,.25,y));
  }
`;

// Original 3,164-triangle relief. Align the mesh at the root and tip once
// so the rendered point reaches the struck ground at t=delay, even on slopes.
makeHaartArt.crystalMesh=function(T){
  const {vertices:n,crystal}=globalThis.HaartSurfaces;
  const bytes=CoastPlatform.browser.assets.base64(crystal);
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const p=new Float32Array(3*n),normal=new Int8Array(3*n);
  for(let i=0;i<n;i++){
    const x=data.getInt16(i*10,true)/32767,y=data.getInt16(i*10+2,true)/32767,z=data.getInt16(i*10+4,true)/32767;
    p.set([x+.021-.132*y,y,z-.143+.344*y],i*3);
    const nx=data.getInt8(i*10+6),ny=data.getInt8(i*10+7),nz=data.getInt8(i*10+8);
    normal.set([nx,Math.min(127,Math.max(-127,ny+.132*nx-.344*nz)),nz],i*3);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.BufferAttribute(p,3));
  geo.setAttribute("normal",new T.BufferAttribute(normal,3,true));
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer,bytes.byteOffset+10*n),1));
  geo.rotateY(1.42);
  return geo;
};
makeHaartArt.crystalShader=`
  if(kind==4){
    bool purple=tick.y>=2.;
    float flash=purple?tick.y-2.:tick.y;
    vec2 uv=vec2(.5+2.22*P.x+1.14*P.z,.97-P.y*.94);
    uv+=.024*sin(P.xy*7.+n.xz+tick.x*5.);
    vec2 corner=vec2(purple?.51:.01,.49);
    vec3 gem=texture2D(painted,corner+vec2(.48,.49)*clamp(uv,.0,1.)).rgb;
    vec3 c=purple?vec3(.69,.33,1.):vec3(1.,.54,.064);
    float split=pow(max(.0,cos(dot(P,vec3(11.,7.,-5.))-tick.x*12.)),9.);
    col=pow(gem,vec3(2.2))*(.46+warm+.26*sweep+flash*.43);
    col+=c*(.24*rim+.19*split*warm+.21*flash);
    col+=vec3(1.,.95,.86)*(.64*pow(gloss,39.)+.11*rim*rim);
  }
`;
