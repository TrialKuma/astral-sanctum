"use strict";

// Curves use metres in a right-handed world. All attacks share the same
// streaming vertex buffers, depth testing and simulation timeline.
function makeCombatArt(api){
  const {models,floor,mist,glow,solid,shine,groundAt,plane,sprite,strip,thread,streak,
    light,flare,crystal,leaf,spray,decal,bounce,add,sub,mul,blend,cross,unit,
    radial,up,side,heading,rng,smooth,out,sat,fade,frame}=api;
  const {PI,cos,sin,sqrt,max,min,pow,abs,hypot}=Math,TAU=PI*2;
  const ivory=0xfff8df, gold=0xffc148, blue=0x58dfff, jade=0x4cffc4;
  const colors=[0xff7833,blue,jade,0x81c8ff,0x67f1ff,0xff9b37,0xff6419,0xffa52c];
  const RGB=c=>typeof c==="number"?c:parseInt(c.slice(1),16);
  const pos=(e,h)=>groundAt([e.x,0,e.z],h);
  function arc(p,r,start,span,height=0){
    return u=>add(add(p,radial(start+span*u),r),up,height*sin(u*PI));
  }
  function shard(p,axis,length,w,color,alpha){
    const {eye}=frame;
    const l=unit(cross(axis,eye)),q=add(p,axis,length),m=add(p,axis,length*.31);
    const a=add(m,l,w),b=add(m,l,-w),c=add(m,eye,w*.33);
    solid.face(p,a,c,color,alpha,color,ivory);
    solid.face(p,b,c,0x174161,alpha,color,color);
    solid.face(q,a,c,ivory,alpha,color,ivory);
    solid.face(q,b,c,color,alpha,0x326084,ivory);
  }
  // The ribbon follows the posed tip and spine, including during strafing.
  // Interpolate around the shoulder to avoid straight chords at low FPS.
  function blade(e){
    if(e.ice){
      const a=fade(e.t,.052,.24),f=heading(e),l=side(e),o=pos(e,1.1);
      const cut=u=>add(add(add(o,f,e.reach*(.51+.46*sin(PI*u)+e.t)),l,(u-.5)*3.6),up,(u-.5)*e.side);
      thread(glow,24,cut,u=>.38*sin(PI*u),0xffbd38,a*.84);
      thread(shine,24,cut,u=>.092*sin(PI*u),0xfff8df,a);
    }
    const trace=e.trail;
    if(!trace?.length)return;
    const now=e.at+e.t,tip=trace.at(-1).tip,alpha=fade(e.t,.042,.197);
    const pigment=e.ice?0xffe28a:ric?(e.side>0?purple:orchid):(e.side>0?0xf8ad54:0xffdb93);
    if(!alpha)return;
    if(trace.length<2){
      streak(shine,tip,trace[0].base,.082,ivory,alpha);
      return;
    }
    const first=max(trace[0].t,now-(ric?.143:.151)),last=trace.at(-1).t;
    if(first>=last)return;
    const centre=pos(e,1.32);
    function sample(u,f=1){
      const at=first+(last-first)*u;
      let i=1;
      while(i<trace.length-1&&trace[i].t<at)i++;
      const a=trace[i-1],b=trace[i],x=sat((at-a.t)/max(.00001,b.t-a.t));
      const p=blend(a.base,a.tip,f),q=blend(b.base,b.tip,f);
      // Tangents from adjacent poses smooth the fast change of direction
      // between the wind-up and the stop, even on a 30 Hz display.
      const before=trace[max(0,i-2)],after=trace[min(trace.length-1,i+1)];
      const prev=blend(before.base,before.tip,f),next=blend(after.base,after.tip,f);
      const dt=b.t-a.t;
      const pa=mul(sub(q,prev),dt/max(.00001,b.t-before.t));
      const pb=mul(sub(next,p),dt/max(.00001,after.t-a.t));
      const v=sub(add(add(blend(p,q,x*x*(3-2*x)),pa,x*(1-x)*(1-x)),pb,-x*x*(1-x)),centre);
      const radius=(1-x)*hypot(...sub(p,centre))+x*hypot(...sub(q,centre));
      return add(centre,unit(v),radius);
    }
    const sweep=u=>sample(u);
    const taper=u=>pow(max(0,sin(PI*u)),.61);
    strip(solid,38,0,e.t,u=>[sweep(u),sample(u,1-(ric?.38:.62)*taper(u)),
      ric?0xf6e0ff:0xffe4a4,alpha*taper(u)*.79,ric?0x602597:0xd9742f,.01]);
    thread(glow,38,u=>sample(u,.91),u=>(ric?.17:.25)*taper(u),pigment,.44*alpha);
    thread(solid,28,u=>sample(u,1-taper(u)*(ric?.32:.54)),u=>.035*taper(u),ric?ink:0x9e461b,alpha*.69);
    if(ric)thread(shine,28,u=>sample(u,.86+.08*u),u=>.016*taper(u),orchid,.71*alpha);
    // A short wake lifts off the outside of the actual sword. Preserve the
    // strike plane on a thrust even when the camera sees the blade edge-on.
    const slip=(u,f=1)=>sample(u,1+(.34+.14*f)*taper(u)*(1-.52*u));
    strip(mist,30,7,e.t,u=>[sample(u,.93),slip(u),pigment,.51*taper(u)*alpha]);
    thread(shine,30,slip,u=>.041*taper(u),pigment,.74*alpha);
    thread(shine,38,sweep,u=>.095*taper(u),ivory,alpha);
    thread(shine,32,u=>sample(u,1.15-.12*u),u=>.031*taper(u),pigment,.76*alpha);
    thread(shine,34,u=>sample(u,1.08-.085*u),u=>.017*taper(u),pigment,.8*alpha);
    for(let j=0;j<9;j++){
      const v=rng(5*j),p=add(sample(v,.82+.23*rng(8+j)),up,.28*(rng(j+2)-.45));
      streak(shine,p,add(p,up,.14+.11*rng(j+7)),.025,ric?orchid:gold,alpha);
    }
    flare(tip,.34*alpha,pigment,.66*alpha,.52*e.side);
  }
  function spear(e){
    const stroke=e.trail?.find(a=>a.t>=e.at-.0001)||e.trail?.at(-1);
    if(!stroke)return;
    const t=e.t,h=fade(t,.02,.182),d=unit(sub(stroke.tip,stroke.base));
    const end=add(stroke.tip,d,.2),l=side(e),k=out(t/.21);
    const line=u=>blend(stroke.base,end,.48*k+(1-.48*k)*u);
    thread(glow,26,line,u=>.36*h*sin(u*PI),0x17cbda,.59*h);
    thread(solid,26,line,u=>.074*h*sin(u*PI),0x6aede3,.86*h);
    thread(shine,26,line,u=>.039*sin(u*PI),ivory,h);
    for(const sign of [-1,1]){
      const path=u=>add(line(u),l,sign*(.22+.23*k)*pow(sin(u*PI),.77));
      thread(shine,20,path,u=>.031*sin(u*PI),0x84faff,.75*h);
      for(let j=0;j<5;j++){
        const q=add(add(line(.48+.47*rng(1+j)),l,sign*(.12+rng(j+6)*.32)),up,.4*rng(j+12));
        streak(shine,q,add(q,d,-.52*h),.026,0x8afff3,h);
      }
    }
    shard(add(end,d,-.54*h),d,.65*h,.061*h,0x88faff,h);
  }
  // The field, skill preview and hand trails share the same hero and palette.
  const hero=globalThis.window?.Grande?.hero,ric=hero==="ric",knibbs=hero==="knibbs";
  const haart=hero==="haart"&&typeof makeHaartArt==="function"?makeHaartArt(api):null;
  const hues=ric?[0,0xff562c,0,0xffdc78,0xb976ff,0xdf88ff,0xf4c76b,0xca7bff]:
    knibbs?[0xff8033,0,0xa8f7dc,0xffc957,0xe2ba78,0xff9538,0xff6419,0xffd07a]:colors;
  const tint=i=>haart?.tint(i)||hues[i]||gold;
  const purple=0xbc7aff,orchid=0xf6c4ff,ink=0x39155f,cyan=0x95faff;
  function charmPaper(p,r,angle,a){
    sprite(solid,p,r*.42,r,angle,ivory,a,19);
    light(glow,p,r*1.58,0xff6c19,.61*a);
  }

  // Compact converging filaments are driven entirely by the pose clock.
  function gatherAt(p,d,k,c,scale=1){
    if(!p||k<=0||k>=1)return;
    const a=smooth(k),s=scale*.83,perp=unit(cross(d,frame.eye)),across=cross(perp,d);
    light(glow,p,s*(.32+.53*k),c,.49*a);
    for(let j=0;j<8;j++){
      const theta=j*2.4+k*.71,n=add(mul(perp,cos(theta)),across,sin(theta));
      const f=1-(k*.85+rng(j)*.76)%1;
      const q=add(add(p,n,s*f*(.32+.34*rng(j+21))),d,-.28*f);
      streak(shine,q,add(q,n,s*(.1+.25*f)),.026*scale,c,a*(1-f));
    }
    flare(add(p,frame.eye,.09),s*(.17+.37*a),ivory,.78*a,.11+.63*k);
    bounce(p,c,2.72*a*s);
  }
  function muzzle(p,d,t,c,s=1){
    if(!p||t<0||t>.169)return;
    const spark=fade(t,.008,.063),burn=fade(t,.023,.106);
    const n=unit(cross(frame.eye,d)),m=cross(d,n);
    const h=add(p,d,.075*s);
    if(burn){
      const length=s*(.72+.56*spark);
      const jet=(f,w)=>add(add(h,d,f*length),n,s*w*(.094+.14*sin(PI*f))*(1-f*f));
      strip(solid,14,25,t,f=>[jet(f,-1),jet(f,1),ivory,burn]);
      streak(shine,h,add(h,d,length*1.14),.157*s,ivory,burn);
      for(const sign of [-1,1]){
        const spoke=add(mul(d,.16),n,sign*.47);
        streak(solid,h,add(h,spoke,s),.126*s,c,burn);
        streak(shine,h,add(h,spoke,s*.81),.067*s,ivory,spark);
        streak(shine,h,add(add(h,m,sign*.36*s),d,.19*s),.076*s,0xffc955,burn);
      }
      light(glow,h,s*.96,c,.75*burn);
      flare(h,.36*s,ivory,spark,.25);
      bounce(add(h,d,.075),c,s*6.24*burn);
    }
    for(let j=0;j<6;j++){
      const v=unit(add(add(d,n,(rng(j)-.5)*1.63),m,rng(j+8)-.56));
      const f=sat(t/(.107+.06*rng(j+5))),q=add(h,v,s*(.21+1.48*rng(j+12))*out(f));
      streak(shine,q,add(q,v,-.22*s),.024*s,j%2?c:ivory,1-f);
    }
  }
  function ringStrike(p,d,t,life,s,color){
    const k=sat(t/life),a=fade(k,.13,1);
    if(!a)return;
    const n=unit(cross(frame.eye,d)),m=unit(cross(n,d));
    const r=s*(.17+.87*out(k)),c=add(p,d,(.35*k-.07)*s);
    const path=u=>add(add(c,n,r*cos(TAU*u)),m,r*sin(TAU*u));
    thread(glow,28,path,s*.092,color,a*.66);
    thread(shine,28,path,u=>s*(.035+.01*cos(8*PI*u)),color,.94*a);
  }

  // N01 passes through the entire segment before the final 100 ms implosion.
  function compression(e){
    const delay=e.duration,start=e.releaseAt??e.launchDelay??min(.1,delay*.33);
    const D=max(.001,delay-start-min(.10,delay*.35)),t=e.t-start;
    if(t<0)return;
    const src=e.origin||e.hand||add(pos(e,1.63),heading(e),1.25);
    const dest=groundAt([e.X,0,e.Z],.54);
    const d=unit(sub(dest,src)),speed=hypot(...sub(dest,src))/D;
    const n=unit(cross(d,frame.eye)),m=cross(n,d);
    const at=u=>blend(src,dest,sat(u));
    const wake=f=>at((t-f*min(.076,4.32/max(.1,speed)))/D);
    const a=fade(t,D,D+.07),p=at(t/D);
    muzzle(src,d,t,0xff821a,1.39);
    if(a){
      const tail=(v,w)=>add(wake(v),n,w*(.58-.42*v));
      strip(solid,22,5,t,v=>[tail(v,-1),tail(v,1),ivory,a*.94]);
      thread(glow,23,wake,f=>.67*(1-f),0xff4810,a*.76);
      thread(shine,23,wake,f=>.133*(1-f),0xffcc4c,a);
      for(let j=0;j<2;j++){
        const curl=f=>{
          const angle=f*7.4+j*PI-t*26;
          return add(add(wake(f),n,.29*cos(angle)),m,.29*sin(angle));
        };
        thread(shine,24,curl,f=>.052*(1-f),j?gold:ivory,a);
      }
      streak(solid,p,add(p,d,-.93),.28,0xff7826,a);
      streak(shine,p,add(p,d,-.79),.174,ivory,a);
      light(glow,p,1.22,0xff5608,a*.76);
      bounce(p,0xff6514,14*a);
    }
    const u=(t-D)/max(.001,delay-start-D);
    if(u<0||u>=1)return;
    const collapse=1-smooth(u),r=(e.sk?.radius||2.8)*(.11+.77*collapse);
    decal(glow,dest,r,0,gold,.76,6,u,.037);
    light(mist,dest,1.34,0x820c00,.84);
    for(let j=0;j<15;j++){
      const axis=unit(add(radial(j*2.4),up,.89*rng(j+8)));
      const head=add(dest,axis,r*(.51+.47*rng(j)));
      streak(shine,head,add(head,axis,.29+r*.26),.073,j%3?gold:ivory,1-u*.54);
    }
    flare(dest,.68+1.27*u,ivory,.78+.22*u,.07);
    light(glow,dest,.61+u*.83,0xffbd35,.82);
    bounce(add(dest,up,.48),0xff7c1a,15+19*u);
  }

  // N02: High-velocity rifled armor-piercing round with spiral air-cone shockwaves.
  function piercingRound(e){
    const delay=e.launchDelay??e.releaseAt??.11,t=e.t-delay;
    if(t<0)return;
    const f=heading(e),l=side(e),src=e.origin||e.hand||add(pos(e,1.58),f,1.26);
    const D=max(.001,e.duration-delay),u=sat(t/D),a=fade(t,D+.02,D+.22);
    const end=groundAt(add([e.x,0,e.z],f,e.range),1.18);
    const path=v=>blend(src,end,v*u);
    muzzle(src,f,t,0x9effdf,1.54);
    if(a){
      const cone=(v,w)=>add(path(v),l,w*(.16+.34*(1-v)*sin(v*PI))*a);
      strip(mist,32,7,t,v=>[cone(v,-1),cone(v,1),0x7cebd2,.68*a]);
      thread(glow,26,path,v=>a*(.52+.16*sin(PI*v)),0x46e6be,.84*a);
      thread(shine,26,path,v=>a*(.105+.05*sin(PI*v)),ivory,.96*a);
      for(let j=0;j<2;j++){
        const rifling=v=>{
          const r=(.24+.14*j)*a*(.35+.65*sin(PI*v)),angle=j*PI+16*v-36*t;
          return add(add(path(v),l,r*cos(angle)),up,r*sin(angle));
        };
        thread(shine,36,rifling,.036,j?gold:0xb8fff0,a*.92);
      }
      for(let j=0;j<4;j++){
        const k=t-(.01+.028*j);
        if(k<0||k>.15)continue;
        ringStrike(blend(src,end,.12+.22*j),f,k,.15,.54+.06*j,j%2?gold:0x9effdf);
      }
      const head=path(1);
      streak(solid,head,add(head,f,-1.15),.14,0xd6fff0,a);
      flare(head,1.08,ivory,a,.35);
      bounce(head,0x7bf5d4,15*a);
    }
  }
  function piercingImpact(e){
    const p=pos(e,e.y||1.14),f=heading(e),l=side(e),t=e.t;
    const hot=fade(t,.015,.18),cool=fade(t,.06,.38);
    ringStrike(p,f,t,.19,1.05,0xa8ffe4);
    ringStrike(add(p,f,.32),f,max(0,t-.025),.17,.74,gold);
    bounce(add(p,up,.35),0x7ef5d5,22*hot);
    flare(add(p,frame.eye,.28),1.22,ivory,hot,.24);
    for(const sign of [-1,1]){
      const mark=u=>add(add(p,l,sign*(u-.5)*.92),up,(u-.5)*.92);
      thread(shine,10,mark,.038,gold,cool*.88);
    }
    spray(p,20,t,.38,1.95,1.28,0xb8ffe8,f,.74);
  }

  // The bright head of the rifle beam is clipped to the current swept extent.
  function heavyShot(e){
    const delay=e.launchDelay??e.releaseAt??.15,t=e.t-delay;
    if(t<0)return;
    const f=heading(e),l=side(e),src=e.origin||e.hand||add(pos(e,1.63),f,1.29);
    const D=max(.001,e.duration-delay),u=sat(t/D),a=fade(t,D+.025,D+.29);
    const end=groundAt(add([e.x,0,e.z],f,e.range),1.17);
    const path=v=>blend(src,end,v*u);
    muzzle(src,f,t,0xff6725,1.83);
    if(a){
      const ripple=(v,w)=>add(path(v),l,w*(.38+.22*sin(v*PI)+.08*cos(v*14+t*47))*a);
      strip(solid,42,21,t,v=>[ripple(v,-1),ripple(v,1),0xff6011,a]);
      thread(glow,28,path,v=>a*(.78+.19*sin(PI*v)),0xff3911,.88*a);
      thread(shine,28,path,v=>a*(.124+.061*sin(PI*v)),ivory,.93*a);
      for(let j=0;j<3;j++){
        const trace=v=>{
          const r=(.32+.16*j)*a,angle=j*TAU/3+11*v-28*t;
          return add(add(path(v),l,r*cos(angle)),up,r*sin(angle));
        };
        thread(shine,40,trace,.038,j%2?gold:0xff8016,a*.9);
      }
      for(let j=0;j<5;j++){
        const k=t-(.013+.023*j);
        if(k<0||k>.164)continue;
        const at=blend(src,end,(.13+.177*j));
        ringStrike(at,f,k,.164,.51+.056*j,j%2?0xff8a22:gold);
      }
      const head=path(1);
      flare(head,1.34,gold,a,.27);
      bounce(head,0xff7921,19*a);
    }
    for(let j=0;j<29;j++){
      const x=(j+.59)/29,k=(t-D*x)/(.28+.23*rng(j+1));
      if(k<0||k>=1)continue;
      const origin=groundAt(blend(src,end,x),.17);
      const d=add(mul(l,j%2?1:-1),f,.51);
      const q=add(add(origin,d,k*(.71+.77*rng(j))),up,4*k*(1-k)*(.28+.71*rng(j+5)));
      streak(shine,q,add(q,d,-.28*(1-k)),.047,0xffb233,1-k);
      if(j%2)decal(glow,origin,.86,0,0xff750c,.42*(1-k),1,0,0,2);
      if(j%4===1)sprite(mist,q,.58,.33,j,0xb47954,.69*(1-k),11,k);
    }
  }
  function heavyImpact(e){
    const p=pos(e,e.y||1.11),f=heading(e),t=e.t,scale=e.broken?1.63:.93;
    const hot=fade(t,.014,.19),cool=fade(t,.07,.44);
    ringStrike(p,f,t,.21,scale,0xffd580);
    bounce(add(p,up,.38),0xff5612,34*scale*hot);
    flare(add(p,frame.eye,.33),1.53*scale,gold,hot,.11);
    spray(p,e.broken?48:22,t,.49,2.45*scale,1.67*scale,0xff8b16,f);
    for(let j=0;j<(e.broken?9:4);j++){
      const x=t/(.33+.13*rng(j)),h=.27+.83*rng(j+7);
      if(x>=1)continue;
      const q=add(add(add(p,f,out(x)*scale*(.68+.87*rng(j+5))),radial(j*2.4),scale*.64*out(x)),up,x*h);
      sprite(solid,q,scale*.61,scale*h,j,ivory,cool,3,x,-.019);
    }
  }

  function residue(e){
    const p=pos(e,.118),k=e.t/e.life,a=fade(k,.37,1),r=e.radius||1;
    if(a<.01)return;
    if(!ric&&e.i===6&&e.range){
      const f=heading(e),l=side(e),half=(e.width||1.5)*.57;
      const len=e.range*sat(e.t/max(.001,e.range/(e.sk?.speed||100)));
      const edge=(u,v)=>groundAt(add(add(p,f,u*len),l,v*half),.116);
      strip(floor,38,23,e.t,u=>[edge(u,-1),edge(u,1),ivory,a,ivory,a],fade(k,.07,1));
      return;
    }
    const burned=ric?e.i===1:![2,3,4].includes(e.i);
    const mode=burned?4:24;
    const groundAlpha=burned?.77:e.i===3?.62:e.i===7?.43:.36;
    const color=ric?e.i===3?0xffe28a:0xc198ff:e.i===2?0x68ffd0:0xd19c4e;
    decal(floor,p,min(6.74,r*1.14),.37+(e.x%1),burned?ivory:color,a*groundAlpha,mode,e.t,fade(k,.031,.58),8);
  }

  // R04 uses the four timed, curved volleys from its own hand track.
  function dart(p,q,t,duration,curve,first){
    if(t<0||t>=duration+.065)return;
    const D=max(.001,duration),u=sat(t/D),a=fade(t,D-.006,D+.061),delta=sub(q,p);
    const len=max(.01,hypot(...delta)),l=unit(cross(up,delta));
    const path=k=>{
      const bend=sin(PI*k)*min(1,len*.24);
      return add(add(blend(p,q,k),l,curve*bend),up,(.18+.21*abs(curve))*bend);
    };
    const head=path(u),tail=min(.95,6.84/len);
    const wake=f=>path(sat(u+max(0,t-D)*12-f*tail));
    const flash=first?fade(t,.005,.068):0;
    if(flash){
      const dir=unit(sub(path(.09),p));
      light(glow,p,.83,purple,flash*.71);
      streak(shine,p,add(p,dir,.92),.113,gold,flash);
    }
    thread(glow,21,wake,v=>.24*(1-v),purple,.68*a);
    const redline=v=>add(wake(v),l,.18*sin(PI*v));
    thread(solid,23,redline,v=>.073*(1-v),0xb41254,a);
    thread(shine,23,redline,v=>.029*(1-v),0xff866f,.87*a);
    thread(shine,21,v=>add(wake(v),up,.14*sin(PI*v)),v=>.039*(1-v),gold,a*.92);
    thread(solid,17,wake,v=>.102*(1-v),0x8e36d8,a);
    thread(shine,17,wake,v=>.045*(1-v),orchid,a);
    if(u<1){
      const dir=unit(sub(head,wake(.2)));
      streak(solid,head,add(head,dir,-.63),.117,gold,a,a);
      streak(shine,head,add(head,dir,-.51),.065,ivory,a);
      light(shine,head,.21,gold,a);
    }
    bounce(head,purple,a*1.87);
  }
  // The chain of four ricochets has one primary projectile per trigger
  // pull. Only its terminal split branches across the other affected targets.
  function ricochet(source,path,t,D){
    if(!path||t<0||t>D+.155)return;
    const nodes=path.nodes.map(n=>pos(n,n.y)),m=path.target;
    const points=[source,...nodes,pos(m,m.site?Math.min(1.98,m.site.size*1.04):m.y)];
    const clocks=[0,.31,.67,1],u=sat(t/D),a=fade(t,D,D+.155);
    muzzle(source,unit(sub(points[1],source)),t,purple,.81);
    for(let j=0;j<3&&u>=clocks[j];j++){
      const v=sat((u-clocks[j])/(clocks[j+1]-clocks[j]));
      const start=points[j],end=blend(start,points[j+1],v);
      const k=a*(1-.34*(u-clocks[j]));
      streak(glow,start,end,.58,0x902dff,k);
      streak(solid,start,end,.176,0x842aff,k);
      streak(shine,start,end,.069,0xffc658,k);
      if(v<1||j===2){
        light(glow,end,.92,purple,a*.88);
        flare(end,.39+j*.12,ivory,a,t*16);
      }else{
        flare(end,.7,gold,k,PI*.25);
      }
    }
  }
  function refraction(e){
    const p=pos(e,e.y),a=1-sat(e.t/e.life);
    light(glow,p,1.15,purple,a);
    flare(p,.92,gold,a,.7);
    for(let j=0;j<6;j++){
      const n=add(mul(frame.right,cos(j*1.047)),frame.top,sin(j*1.047));
      streak(shine,add(p,n,.26*(1-a)),add(p,n,.77*(1-a)),.046,j%2?gold:orchid,a);
    }
  }
  function salvo(e){
    const {sk}=e,count=sk.hits||1,interval=sk.interval||0,hit=sk.delay||.12;
    const f=heading(e),l=side(e),o=pos(e,1.55),half=sk.angle*PI/360;
    const list=e.targets||[];
    for(let j=0;j<count;j++){
      if(e.paths){
        const p=e.origins?.[j]||e.gatherPoint||add(o,f,.92);
        const path=e.paths[j],t=e.t-j*interval;
        ricochet(p,path,t,Math.max(.001,hit));
        if(path&&t>=hit&&t<hit+.12){
          const from=pos(path.target,1.16);
          for(const m of list)if(m!==path.target){
            const to=pos(m,1.04*m.site.size);
            thread(shine,10,u=>add(blend(from,to,u),up,.4*sin(PI*u)),
              u=>.095*sin(PI*u),gold,1-(t-hit)/.12);
          }
        }
        continue;
      }
      const start=j===0?min(hit*.82,e.releaseAt??e.drawLead??.071):0;
      const D=max(.001,hit-start),t=e.t-j*interval-start;
      if(t<0)break;
      if(t>D+.115)continue;
      const sign=j%2?-1:1,selected=j%max(1,list.length);
      const p=e.origins?.[j]||add(add(o,l,sign*.23),f,.93);
      const target=list[selected],theta=half*.79*(2*(j+.5)/count-1);
      const q=target?pos(target,(target.site?.size||1)*1.07):
        add(add(p,f,cos(theta)*(sk.range-.93)),l,sin(theta)*sk.range);
      muzzle(p,unit(sub(q,p)),t,purple,.73);
      dart(p,q,t,D,sign*(2.18+.53*cos(j*2.4)),true);
      if(t<D*.61||t>D+.08)continue;
      const a=fade(t,D-.006,D+.068);
      for(let k=0;k<list.length;k++){
        if(k===selected)continue;
        const end=pos(list[k],(list[k].site?.size||1)*1.04);
        const bend=u=>add(blend(q,end,u),up,.44*sin(PI*u));
        thread(shine,15,bend,u=>.026*sin(PI*u),0xffb9ee,a*.81);
      }
    }
  }
  function fusillade(e){
    const sk=e.sk,count=sk.hits||5,interval=sk.interval||.095;
    const first=sk.delay||.13,draw=min(first*.89,e.releaseAt??e.drawLead??.09);
    const f=heading(e),l=side(e),half=sk.angle*PI/360;
    for(let j=0;j<count;j++){
      const t=e.t-j*interval-draw,D=max(.009,first-draw);
      if(t<0)break;
      if(t>D+.241)continue;
      const theta=half*(count===1?0:2*j/(count-1)-1);
      const d=add(mul(f,cos(theta)),l,-sin(theta)),n=unit(cross(d,up));
      const start=e.origins?.[j]||add(pos(e,1.57),d,1.45);
      const end=groundAt(add([e.x,0,e.z],d,sk.range),.82);
      const path=u=>blend(start,end,u),a=fade(t,D-.004,D+.109);
      const head=sat(t/D),tail=sat((t-D)/.111);
      const wake=v=>path(head-(head-tail)*v);
      muzzle(start,e.axes?.[j]||d,t,0xffad38,.87);
      if(a){
        thread(glow,17,wake,v=>.36*(1-v),0xff5b1c,.87*a);
        thread(solid,19,wake,v=>.126*(1-v),0xef680c,a);
        thread(shine,19,wake,v=>.072*(1-v),ivory,a);
        for(const sign of [-1,1]){
          const spiral=v=>{
            const phase=14*v-j*.75-t*38;
            return add(add(wake(v),n,sign*.21*cos(phase)),up,sign*.24*sin(phase));
          };
          thread(solid,22,spiral,v=>.057*(1-v),sign>0?0xe16c17:0x0f9288,.85*a);
          thread(shine,22,spiral,v=>.039*(1-v),sign>0?gold:0x68ffbd,.91*a);
        }
      }
      if(t>D){
        const k=t-D;
        const pressure=fade(k,.017,.209);
        thread(shine,18,path,v=>.026*sin(PI*v),0xf88f26,.63*pressure);
        thread(mist,18,path,v=>.177*sin(PI*v),0xc77b45,.58*pressure,7,k*2);
        ringStrike(end,d,k,.159,.64,0xffbb4e);
        spray(end,8,k,.216,.69,1.14,gold,d,.72);
        sprite(mist,end,.52,.76,j,ivory,fade(k,.072,.21),3,k*4.25,-.082);
        bounce(end,0xff8222,9.5*fade(k,.034,.169));
      }
    }
  }
  function charm(e){
    const lead=e.launchDelay??e.releaseAt??min(.06,e.duration*.35),t=e.t-lead;
    const D=max(.001,e.duration-lead),f=heading(e),l=side(e),a=fade(t,D,D+.095);
    if(t<0||!a)return;
    const j=e.index||0,sign=[0,-1,1][j%3];
    const src=e.origins?.[j]||e.origin||add(pos(e,1.39),f,.81);
    const dst=groundAt(add(add([e.x,0,e.z],f,e.range),l,sign*e.width*.31),1.09+sign*.28);
    const axis=unit(sub(dst,src)),n=unit(cross(frame.eye,axis)),along=cross(n,frame.eye);
    const wake=v=>blend(src,dst,sat((t-v*.122)/D)),q=wake(0);
    const trail=(v,w)=>add(wake(v),n,(w*.44+.06*sin(v*12+t*19))*(1-.76*v));
    strip(mist,22,5,t+j,v=>[trail(v,-1),trail(v,1),ivory,a]);
    for(const sign of [-1,1]){
      thread(shine,17,v=>trail(v,sign*.51),v=>(1-v)*.039,0xffb733,a);
      thread(solid,17,v=>trail(v,sign*.37),v=>(1-v)*.063,0xdf2414,a);
    }
    if(t<D){
      const w=.29+.03*sin(j+t*26);
      plane(solid,q,mul(n,w),mul(along,.61),ivory,a,19,t);
      light(glow,add(q,along,.31),.92,0xff4e19,.43);
      bounce(q,0xff401e,7.4*a);
    }
    ringStrike(src,axis,t,.13,.43,gold);
  }
  function seal(e){
    const t=e.t,p=pos(e,e.y||1.2),r=sqrt(e.scale||1),a=fade(t,.06,.32);
    if(!a)return;
    ringStrike(p,heading(e),t,.19,.71*r,0xffb541);
    bounce(add(p,up,.35),0xff4810,13*a);
    if(!e.index){
      // A lotus unfolds once per target at the first root hit.
      for(let j=0;j<7;j++){
        const d=radial(TAU*j/7),f=out(t/.24),h=(.41+.78*f)*r;
        const ray=u=>add(add(p,d,h*u),up,h*(.15*u+.47*u*u));
        thread(solid,9,ray,u=>r*.163*sin(PI*u),0xc6270e,a);
        thread(shine,9,ray,u=>r*.068*sin(PI*u),gold,.94*a);
      }
    }
    spray(p,12,t,.33,1.49*r,1.43*r,0xff5b18,heading(e),.87);
  }
  function bind(m,t){
    const a=sat(m.rooted*6),r=(m.site.size||1),p=pos(m,.17);
    const size=2.23*r*(.84+.16*a),center=add(p,up,.71*r);
    decal(floor,p,size*.62,0,0xff4a19,a*.87,6,t,.094);
    for(const sign of [-1,1]){
      const angle=t*.77*sign;
      const chain=add(center,up,sign*.31*r);
      models?.put("chain",chain,size*a,size*a,size*a*.57,angle,-PI*.5+sign*.38,.78*sign,t,a*.34);
      const path=u=>add(arc(p,r*.89,-t*1.16*sign,PI*1.67)(u),up,(.34+.66*u)*r);
      thread(shine,26,path,.023,0xffbb51,.82*a);
      charmPaper(path(.83),.328*r,.41*sign,a*.89);
    }
  }

  // The body always follows the simulation's straight segment. Only smoke,
  // streamers and detached sparks are free to deviate. In particular the
  // paper axis never rotates to follow a target after the moment of release.
  function straight(source,tip,t,duration,seal){
    const {eye}=frame,D=max(.001,duration),u=sat(t/D);
    const delta=sub(tip,source),len=hypot(...delta);
    if(len<.001||t<0)return;
    const d=unit(delta),normal=unit(cross(eye,d)),visible=unit(cross(normal,eye));
    const head=blend(source,tip,u);
    // The simulation owns the hit and projectile position. Let a fading
    // afterimage run out independently, including on the shortest GM flight.
    const tail=seal?2.31:min(4.7,max(3.36,len*.094/D)),fadeTime=seal?.078:.086;
    const remaining=1-sat((t-D)/fadeTime);
    const walk=dist=>blend(source,tip,sat(u-dist*remaining/len));
    const a=fade(t,D,D+fadeTime),flash=fade(t,.006,seal?.108:.064);
    const ink=seal?0x91201e:0xbf5319,hot=seal?0xff541a:0xffac43;
    const bright=seal?0xffbf53:0xffefb7;
    if(flash){
      const r=out(t/.1);
      const v=unit(cross(normal,d));
      if(!seal)muzzle(source,d,t,0xff8e21,.99);
      const ring=x=>{
        const k=x*TAU,rad=(seal?.56:.47)*(.39+.61*r);
        return add(add(add(source,d,.16+.31*r),normal,rad*cos(k)),v,rad*sin(k));
      };
      thread(shine,23,ring,.041,bright,flash*.77);
      light(glow,source,.85,hot,.55*flash);
      bounce(source,hot,3.15*flash);
    }
    if(!seal){
      const age=sat(t/.218);
      if(age<1){
        for(let j=0;j<3;j++){
          const smoke=add(add(add(source,d,.24+age*(.61+.58*rng(j))),up,(.22+.68*rng(j+8))*age),normal,(j-1)*.32*age);
          sprite(mist,smoke,.31+.34*age,.23+.22*age,j*2+age*.56,0xe4d4bd,.27*sin(PI*age),11,t+j);
          if(!j){
            const curl=v=>add(add(add(source,d,(.34+.63*v)*age),up,.47*v*v*age),normal,.134*sin(v*8+age*4));
            thread(mist,11,curl,v=>.047*sin(PI*v),0xffd5af,.38*sin(PI*age));
          }
        }
      }
    }
    if(!a)return;
    const wake=f=>walk(f*tail);
    thread(glow,16,wake,f=>(seal?.28:.21)*(1-f),hot,a*.69);
    thread(solid,16,wake,f=>(seal?.107:.088)*(1-f),ink,.94*a);
    thread(shine,16,wake,f=>(seal?.058:.054)*(1-f),bright,a);
    if(seal){
      for(const sign of [-1,1]){
        const ribbon=f=>add(walk(.19+f*1.68),normal,sign*(.106+.065*sin(f*6.3-t*19))*(1-.88*f));
        thread(solid,12,ribbon,f=>.045*(1-f),0xe82f12,a);
        thread(shine,12,ribbon,f=>.019*(1-f),gold,.81*a);
      }
      const dashes=f=>add(walk(.09+.83*f),normal,.217*sin(PI*f));
      thread(shine,12,dashes,f=>.026*sin(PI*f),gold,a);
      const radius=.429;
      if(u<1){
        const edge=add(mul(normal,.205),eye,.071*cos(22*t));
        plane(solid,head,edge,mul(visible,radius),ivory,1,19,t);
        const lead=add(head,visible,.379);
        streak(shine,lead,add(lead,visible,-.36),.065,bright,a);
        light(glow,lead,.33,hot,.56*a);
      }
    }else{
      streak(solid,head,walk(.99),.093,0xffcc6b,a,.74*a);
      streak(shine,head,walk(.83),.054,ivory,a,a);
      light(shine,head,.139,ivory,.79*a);
      if(u<1)for(const sign of [-1,1]){
        const offset=mul(normal,sign*.064);
        streak(shine,add(walk(.28),offset),add(walk(1.74),offset),.016,gold,a*.72);
      }
    }
    for(let j=0;j<(seal?7:4);j++){
      const f=.17+.71*rng(j+19),k=(t-D*f)/.098;
      if(k<0||k>1)continue;
      const s=add(add(blend(source,tip,f),normal,k*(rng(j+13)-.5)*.58),up,k*.14);
      streak(shine,s,add(s,d,-.19),.024,bright,.81*(1-k));
    }
    if(u<1)bounce(head,hot,a*(seal?2.3:1.41));
  }

  function pulse(e){
    const {eye,top,right}=frame,t=e.t,D=e.duration,tip=pos({x:e.X,z:e.Z},e.y);
    const source=e.origin||add(pos(e,1.62),heading(e),1.4);
    if(e.trick)return ricochet(source,e.trick,t,D);
    if(e.path==="hitscan"){
      const a=fade(t,.014,.145),d=unit(sub(tip,source));
      muzzle(source,d,t,0xff8423,1.27);
      streak(glow,source,tip,.64,0xff5711,a);
      streak(solid,source,tip,.178,0xff8f19,a);
      streak(shine,source,tip,.092,ivory,a);
      if(e.miss)return;
      light(glow,tip,1.4,0xff771c,a);
      flare(tip,1.08,0xffd977,a,t*13);
      for(let i=0;i<8;i++){
        const n=add(mul(right,cos(i*2.4)),top,sin(i*2.4));
        const r=(.52+.69*rng(i+5))*out(t/.155);
        streak(shine,add(tip,n,.4*r),add(tip,n,r),.072,i%2?gold:ivory,a);
      }
      return;
    }
    if(e.path==="straight"||hero)return straight(source,tip,t,D,e.weapon==="spear");
    const axis=unit(sub(tip,source)),n=unit(cross(eye,axis)),u=sat(t/D);
    const arcHeight=min(.72,.118*hypot(...sub(tip,source)));
    const path=k=>add(add(blend(source,tip,k),up,arcHeight*sin(k*PI)),n,.23*e.side*sin(k*PI));
    const now=path(u),a=fade(t,D-.006,D+.056),pop=fade(t,.008,.097);
    const honey=0x64ffeb,white=0xfff9cd;
    if(pop){
      light(glow,source,.83,honey,.46*pop);
      flare(add(source,eye,.08),.38,honey,.91*pop,e.side*.43);
      for(let j=0;j<6;j++){
        const theta=j*TAU/6+t*11,offset=add(mul(right,cos(theta)),top,sin(theta));
        const q=add(source,offset,.19+.31*out(t/.09));
        streak(shine,q,add(q,offset,-.132*pop),.033,gold,pop);
      }
    }
    const d=hypot(...sub(tip,source)),tail=min(.38,1.42/max(.01,d));
    const wake=f=>path(sat(t/D-f*tail));
    const ember=u=>.185*pow(1-u,.73)*a;
    thread(glow,16,wake,f=>2.32*ember(f),honey,a*.74);
    thread(solid,18,wake,ember,0xffc44c,.94*a);
    thread(shine,14,wake,f=>.072*(1-f),white,a);
    for(const sign of [-1,1]){
      const strand=f=>add(add(wake(f),n,sign*(.16-.068*f)*cos(t*39-f*4)),up,sign*.086*sin(t*39-f*4));
      thread(shine,16,strand,f=>.037*(1-f),ivory,.91*a);
    }
    if(a>0){
      light(glow,now,1.04,0x18d8e4,.66*a);
      sprite(solid,now,.36,.36,t*7,0xffe9af,a,15,t,0);
      const orbit=f=>add(add(now,right,.241*cos(TAU*f+t*5)),top,.208*sin(TAU*f+t*5));
      thread(shine,20,orbit,()=>.016,honey,a*.69);
      light(shine,add(now,eye,.043),.212,white,.88*a);
      flare(add(now,eye,.08),.48,white,.91*a,t*5);
      bounce(now,honey,3.48*a);
    }
    for(let j=0;j<10;j++){
      const loc=rng(23+j),age=(t-loc*D)/.092;
      if(age<0||age>1)continue;
      const q=add(add(path(loc),n,(rng(j+4)-.5)*age*.6),up,age*.17);
      streak(shine,q,add(q,axis,-.104),.032,gold,(1-age)*.86);
    }
  }
  function wandArc(e){
    if(hero&&!e.gather)return;
    if(e.gather){
      if(!e.origin)return;
      const {right,top}=frame,p=e.origin,u=sat(e.t/e.life),a=out(u*2);
      const point=(v,r)=>add(add(p,right,cos(v)*r),top,sin(v)*r);
      if(hero){
        const spell=e.weapon==="spear",c=spell?0xff4713:ric?purple:gold;
        if(spell)charmPaper(p,.32*u,-.48,a*.83);
        gatherAt(p,[frame.player?.dirX??0,0,frame.player?.dirZ??1],u,c,.81);
        return;
      }
      light(glow,p,.23+.65*u,0x52eddc,.51*a);
      flare(p,.16+.28*u,ivory,.88*a,u*1.1);
      for(let k=0;k<3;k++){
        const arc=f=>point(k*TAU/3+e.side*(u*3+f*1.78),(.32+.22*(1-f))*(1-u*.82));
        thread(shine,14,arc,f=>.024*sin(PI*f),k===0?gold:jade,.94*a);
        light(shine,arc(.94),.062,ivory,a);
      }
      return;
    }
    const trace=e.trail;
    if(!trace?.length)return;
    const q=trace.at(-1).tip,k=fade(e.t,.046,.19);
    const f=u=>{
      const j=u*(trace.length-1),i=Math.floor(j);
      return blend(trace[i].tip,trace[min(trace.length-1,i+1)].tip,j-i);
    };
    thread(glow,20,f,u=>.134*sin(u*PI),0x57e3cf,.65*k);
    thread(shine,20,f,u=>.041*sin(u*PI),0xc3fff3,k);
    flare(q,.245,0x86ffe3,.74*k,e.side*.54);
  }
  function shotImpact(p,n,d,t,s,seal,crit){
    const axis=unit(cross(frame.eye,n)),hot=fade(t,.016,.083),after=fade(t,.041,.239);
    const front=out(t/.156),color=seal?0xff5b1d:0xffbd56;
    const size=s*(crit?1.17:1);
    if(!after)return;
    light(mist,p,1.08*size,seal?0x5a0808:0x683319,.57*after);
    light(glow,p,1.13*size,color,.61*hot);
    bounce(p,color,hot*4.2);
    if(seal){
      // A red seal briefly locks onto the surface with a gold cross.
      for(const v of [n,axis]){
        const r=(v===n?1.44:1.21)*size*(.53+.51*front);
        for(const sign of [-1,1]){
          const q=add(p,v,r*sign);
          streak(solid,p,q,.197*size,0xb71e0a,after);
          streak(shine,p,q,.128*size,gold,after);
          streak(shine,p,blend(p,q,.88),.061*size,ivory,after);
        }
      }
      const diamond=x=>{
        const side=x*4,theta=PI*.5*Math.floor(side)+.21,f=side%1;
        return add(add(p,axis,(cos(theta)*(1-f)-sin(theta)*f)*size*(.26+.44*front)),
          n,(sin(theta)*(1-f)+cos(theta)*f)*size*(.32+.52*front));
      };
      thread(solid,16,diamond,.084*size,0xb72617,after);
      thread(shine,16,diamond,.036*size,0xffcb61,after*.76);
      for(let j=-1;j<=1;j+=2){
        const scrap=add(add(p,n,j*(.21+.77*front)*size),axis,j*.41*front*size);
        sprite(solid,scrap,.09*after,.21*after,j*front*4,ivory,after,19,t);
      }
    }else{
      const ring=x=>add(add(p,n,(.17+.4*front)*size*sin(x*TAU)),axis,(.087+.16*front)*size*cos(x*TAU));
      thread(shine,22,ring,.029*size,gold,after*.83);
      streak(shine,p,add(p,axis,-1.14*size),.133*size,ivory,hot);
      const smoke=add(p,up,.48*front);
      sprite(mist,smoke,.65*size,.49*size,t,0xcab9a9,.54*after,11,t);
    }
    for(let j=0;j<12;j++){
      const age=t/(.115+.149*rng(j+32));
      if(age>=1)continue;
      const ray=unit(add(add(d,n,(rng(j+8)-.5)*3.2),up,rng(j+3)-.41));
      const len=(.45+1.55*rng(j+19))*size;
      const at=u=>add(add(p,ray,len*(.076+.92*out(u))),up,-.49*u*u);
      const end=at(age),start=at(max(0,age-.23));
      streak(solid,end,start,.047*size,color,1-age);
      streak(shine,end,start,.025*size,ivory,1-age);
    }
  }
  // A light shower of seed husks and reflected sky on Lusgate's ripe ears.
  function shedDew(e,harvest){
    const k=sat(e.t/e.life),a=fade(k,.31,1),p=pos(e,harvest?1.12:e.y);
    const r=harvest?.77:.34;
    for(let j=0;j<(harvest?12:4);j++){
      const d=radial(j*2.4),lift=(.4+.52*rng(j+3))*k-k*k;
      const q=add(add(p,d,r*out(k)*(.56+.46*rng(j))),up,lift);
      if(j%3===0)leaf(q,d,.13*a,6*k+j,a,j);
      else light(shine,q,.074*a,j%2?ivory:0xa7f1ff,a);
    }
    light(glow,p,r*.76,0xffdf8d,.42*fade(k,.05,.53));
  }
  function contact(e){
    if(e.kindHit==="dewgrass")return shedDew(e,false);
    const {eye,right,top}=frame;
    const t=e.t,dir=heading(e),l=side(e),i=e.i,slash=i===2||!hero&&(i===5||i===4);
    const melee=e.melee,thrust=melee==="spear";
    const tint=e.superCrit?0xff9625:thrust?0x65ebf0:ric&&i<0?purple:hues[i]||gold;
    const weight=min(1.35,e.weight),s=min(1.54,sqrt(e.scale))*(.63+.62*weight)*(melee?(e.shatter?1.08:e.crit?.86:.61):1);
    const c=pos(e,e.y),p=melee?add(c,eye,.57*e.scale):add(add(c,dir,-.18*e.scale),eye,.76*e.scale);
    const hot=fade(t,.025,melee?.087:.126),cool=fade(t,.053,melee?.18:.298),pop=out(t/.104);
    const dark=ric?i===1?0x71130c:ink:slash?0x073c39:i===1?0x103783:0x873212;
    const axis=unit(add(dir,eye,-(eye[0]*dir[0]+eye[2]*dir[2])));
    const normal=unit(cross(axis,eye));
    if(hero&&i<0&&!melee&&e.kindHit!=="tree"&&e.kindHit!=="crystal"){
      shotImpact(p,normal,dir,t,s,ric,e.crit||e.broken);
      return;
    }
    // Repeated area contacts have their own smaller exit sparks. A full
    // contact star for every tick used to obscure both the shot and target.
    if(hero&&i>=0&&i!==3&&!(i===5&&ric)){
      const burst=fade(t,.007,i===5?.069:.092);
      const r=(i===5?.82:i===7?.72:.49)*min(s,1.24);
      const c=i===5?0xff8e2b:tint;
      if(i===5||i===7)ringStrike(p,dir,t,.102,r*.78,c);
      if(!burst)return;
      flare(p,.34*r,c,.86*burst,.17);
      for(let j=0;j<6;j++){
        const d=unit(add(axis,normal,3.52*(rng(j+7)-.5)));
        const q=add(p,d,r*(.18+out(t/.071)*(.43+.76*rng(j+13))));
        streak(shine,q,add(q,d,-.51*r),.047,j%2?ivory:c,burst);
      }
      return;
    }
    if(ric&&i===5){
      // A fast volley is four impacts. Keep each hit shorter than its interval.
      const hit=fade(t,.013,.091),trail=fade(t,.022,.133);
      light(mist,p,1.06*s,ink,.51*trail);
      light(glow,p,.88*s,purple,hit*.69);
      const ring=v=>add(add(p,normal,sin(v*TAU)*(.14+.29*pop)*s),axis,cos(v*TAU)*(.073+.11*pop)*s);
      thread(shine,25,ring,.041,orchid,trail*.92);
      for(const v of [normal,axis])for(const f of [-1,1]){
        streak(solid,p,add(p,v,s*f*.78),.14,ink,trail);
        streak(shine,p,add(p,v,s*f*.71),.072,v===axis?gold:orchid,hit);
      }
      for(let j=0;j<7;j++){
        const ray=unit(add(axis,normal,3.2*(rng(j+7)-.5)));
        const at=add(p,ray,s*(.18+pop*(.34+.72*rng(j+13))));
        streak(shine,at,add(at,ray,-.36*s),.039,j%2?orchid:gold,trail);
      }
      return;
    }
    light(mist,p,1.54*s,dark,.76*cool);
    light(glow,p,1.91*s,tint,.66*hot);
    bounce(add(p,up,.41),tint,hot*weight*(melee?3.5:10));
    if(e.dot){flare(p,.59,tint,hot,.88);return;}
    const rotate=a=>add(mul(axis,cos(a)),normal,sin(a));
    // A hard-edged, asymmetric contact star. Champagne sparks stay smaller
    // for normal attacks, leaving room for a full-width skill follow-through.
    if(melee){
      const tangent=unit(add(axis,normal,thrust?.04:e.side>0?.31:-.62));
      const l=unit(cross(eye,tangent));
      const mark=u=>add(add(p,tangent,(u-.5)*(thrust?1.46:2.15)*s),l,.08*sin(u*PI)*s);
      thread(solid,17,mark,u=>.128*s*sin(PI*u),thrust?0x1a505d:ric?0x471867:0x88462a,.89*cool);
      thread(shine,17,mark,u=>.065*s*sin(PI*u),ivory,hot);
      for(let j=0;j<9;j++){
        const d=unit(add(tangent,l,(rng(j+73)-.5)*1.68)),u=out(t/(.114+.119*rng(j)));
        const tip=add(add(p,d,s*(.45+1.66*rng(j+15))*(.29+u)),up,u*(.36-u*.62));
        streak(shine,tip,add(tip,d,-s*(.14+.48*rng(j+2))),.033*s,tint,cool);
      }
    }
    const star=melee?3:slash?5:i===1?6:ric?4:7;
    for(let j=0;j<star;j++){
      const a=TAU*j/star+(rng(j+8)-.5)*.44+(slash?.48:.06)*e.side;
      const v=rotate(a),across=rotate(a+PI/2);
      const length=s*(.28+.72*rng(j+2))*(.76+.87*pop)*(i<0?.72:1);
      const q=add(p,v,length),b=add(p,v,length*.18);
      const width=(.077+.092*rng(j+24))*s*cool;
      solid.face(p,add(b,across,width),q,ivory,hot,tint,tint);
      solid.face(p,q,add(b,across,-width),ivory,hot,tint,ivory);
      streak(shine,p,q,width*.69,ivory,hot);
    }
    flare(p,(.37+.49*hot)*s,ivory,cool*.76,.31*e.side);
    if(i===1&&!ric){
      // A thin, tilted compression wave and a second exit splinter.
      const exit=add(p,dir,.69*e.scale);
      for(let j=0;j<2;j++){
        const u=(t-j*.049)/.263;
        if(u<0||u>=1)continue;
        const q=add(p,dir,(out(u)*1.32-.56)*s);
        const ring=v=>add(add(q,normal,(.22+out(u)*.82)*s*cos(v*TAU)),axis,.28*s*sin(v*TAU));
        thread(glow,36,ring,()=>.18,0x1695ff,1-u);
        thread(shine,36,ring,v=>.082*(1-u)*(.71+.29*cos(v*19)),0xaff6ff,1-u);
      }
      for(let j=0;j<9;j++){
        const f=unit(add(add(dir,normal,(rng(j)-.5)*2.6),up,rng(j+8)-.33));
        const k=sat(t/(.24+.13*rng(j+3)));
        const point=add(add(exit,f,(.29+1.48*rng(j+1))*s*out(k)),up,-.68*k*k);
        crystal(point,add(point,f,-(.33+.51*rng(j+5))*(1-k)*s),.105*s*(1-k),j+t*9,1-k);
      }
    }
    if(slash){
      const a=rotate(.68*e.side),v=unit(cross(a,eye)),r=(i===4?1:1.68)*s;
      const tour=u=>{
        const q=2*u-1;
        return add(add(p,a,r*q),v,(1-q*q)*.26*s);
      };
      const start=smooth((t-.075)/.198),end=.55+.45*out(t/.082);
      const path=u=>tour(start+(end-start)*u);
      const taper=u=>pow(max(0,sin(PI*u)),.72);
      thread(solid,22,path,u=>.24*s*taper(u),dark,.9*cool);
      thread(glow,22,path,u=>.58*s*taper(u),tint,.83*cool);
      thread(solid,22,path,u=>.143*s*taper(u),tint,cool);
      thread(shine,22,path,u=>.081*s*taper(u),ivory,cool);
      for(const sign of [-1,1]){
        const q=u=>add(path(u),v,sign*(.19+.35*pop)*s*taper(u));
        thread(shine,24,q,u=>.044*taper(u),tint,cool*.84);
      }
      flare(tour(end),.68*s,tint,cool,.76);
    }
    if(e.kindHit==="tree"||e.kindHit==="crystal"){
      const wood=e.kindHit==="tree";
      for(let j=0;j<16;j++){
        const k=t/.38,d=radial(j*2.4),u=1-k;
        const q=add(add(p,d,k*(.56+1.18*rng(j))),up,k*(3.8*rng(j+8)+.48)-4.86*k*k);
        const v=add(mul(axis,cos(k*8+j)),normal,sin(k*8+j));
        if(wood){
          const tip=add(q,v,.25*u);
          solid.face(q,tip,add(q,d,.11*u),0x90491c,u,0xffd080,0xf9a139);
          if(j%3===0)leaf(q,d,.17*u,k*6+j,u,j);
        }else crystal(q,add(q,v,.27*u),.103*u,j,u);
      }
    }
    const count=i<0?11:18;
    for(let j=0;j<count;j++){
      const k=sat(t/(.188+.174*rng(j+11)));
      if(k>=1)continue;
      const theta=rng(j+23)*TAU;
      const d=unit(add(add(rotate(theta),dir,melee?.68:.23),eye,.35*rng(j+5)));
      const len=(.28+1.61*rng(j+19))*s;
      const q=u=>add(add(p,d,len*out(u)),up,-.58*u*u);
      const head=q(k),tail=q(max(0,k-.156));
      streak(solid,tail,head,.044*s,tint,1-k,.74*(1-k));
      streak(shine,head,tail,.029*s,ivory,1-k);
      if(j%4===0)light(glow,head,.23*s,tint,1-k);
    }
    if(e.crit||e.broken){
      for(let j=0;j<5;j++){
        const d=add(mul(right,cos(j*2.4)),top,sin(j*2.4));
        const q=add(p,d,(.66+.78*pop)*s);
        flare(q,(.18+.18*rng(j+4))*s,gold,cool,j);
      }
    }
  }

  // Tactical blast ring & crosshair for Knibbs (N03), gilt sword-aura burst for Ric (R02).
  function ward(e){
    if(!hero||!e.radius)return scatter(e);
    const delay=e.sk?.delay||0,t=e.t-delay,k=t/max(.001,e.life-delay),a=fade(k,.54,1),p=pos(e,.18);
    if(t<0||a<=.005)return;
    const r=e.radius,c=knibbs?0xffc14d:0xffe28a;
    const front=r*(.24+.76*out(k*1.85));
    bounce(add(p,up,1.08),c,9.5*a);
    decal(floor,p,front*1.08,0,c,.64*a,6,t,.09,9);
    dial(p,front*.92,t*(knibbs?2.2:-2.6),a*.92,knibbs?16:24);
    ringStrike(add(p,up,.32),up,t,max(.26,e.life-delay),r*.95,c);
    if(knibbs){
      // Gunfire shockwave + golden tactical reticle spokes (no earth stone pillars).
      for(let j=0;j<4;j++){
        const d=radial(j*PI*.5+t*.45);
        const inner=groundAt(add(p,d,.95),.24),outer=groundAt(add(p,d,front*.96),.24);
        streak(solid,inner,outer,.092,0xd98a2b,a*.88);
        streak(shine,inner,outer,.044,ivory,a);
        flare(outer,.26,gold,a,j);
      }
      for(let j=0;j<18;j++){
        const u=sat((t-.03*rng(j))/(.34+.22*rng(j+9)));
        if(u<=0||u>=1)continue;
        const d=radial(j*TAU/18+.18),q=add(groundAt(add(p,d,.8+front*out(u)),.22),up,.45*sin(PI*u));
        streak(shine,q,add(q,d,-.46),.045,j%2?gold:ivory,1-u);
      }
    }else{
      // Gilt swordsman aura slashes + rising golden spirit ribbons (no ice blocks).
      for(let j=0;j<6;j++){
        const baseAngle=j*TAU/6+t*3.8;
        const slash=u=>{
          const th=baseAngle+u*1.45,rad=front*(.38+.62*sin(PI*.5*u));
          return add(groundAt(add(p,radial(th),rad),.22),up,.18+.72*sin(PI*u));
        };
        strip(mist,18,7,t+j,u=>[slash(u),add(slash(u),up,.34),0xffbe42,.58*a*sin(PI*u)]);
        thread(glow,18,slash,u=>.22*sin(PI*u),0xffb833,.72*a);
        thread(shine,18,slash,u=>.062*sin(PI*u),ivory,.95*a);
      }
    }
    spray(p,28,t,max(.38,e.life-delay),r*.92,1.85,c);
  }

  // A rotating reflected brass dial, with its perspective anchored to the floor.
  function dial(p,r,t,a,n=24){
    const at=(angle,f,h=.25)=>groundAt(add(p,radial(angle),r*f),h);
    for(let j=0;j<2;j++){
      const s=j?.81:.968;
      thread(solid,72,u=>at(TAU*u,s),.033,0xb27a4a,a);
      thread(shine,72,u=>at(TAU*u,s+.008),.015,0xffd073,.69*a);
    }
    for(let j=0;j<n;j++){
      const angle=j*TAU/n+t*.58;
      const q=at(angle,.961),b=at(angle,j%3?.905:.831);
      streak(solid,q,b,j%3?.032:.064,0xffcb72,.95*a);
      if(j%3===0){
        flare(b,.163,gold,a,angle);
        for(const f of [-1,1]){
          const mid=at(angle+f*.033,.91);
          streak(shine,q,mid,.021,gold,.92*a);
          streak(shine,b,mid,.022,gold,.86*a);
        }
      }
    }
  }
  function rotor(e){
    const t=e.t,k=t/e.life,r=e.radius,a=out(.42+t*7)*fade(k,.8,1);
    if(a<.007)return;
    const p=pos(e,.19),q=add(p,up,.87+.19*cos(t*5.8)),s=2.72*r/4.2*a;
    const yaw=9.6*t+.28*sin(t*6.3),tilt=.17*cos(t*4.2);
    decal(floor,p,r*1.053,0,ivory,.72*a,17,t,1,12);
    dial(p,r*.94,-t*1.8,a*.75,18);
    models?.put("wheel",q,2*s,2*s,2*s,yaw,-PI*.5+tilt,0,t,.18+.36*pow(.5+.5*sin(t*11),4));
    models?.put("chain",q,1.45*s,1.45*s,.72*s,-yaw*.65,-PI*.5-tilt*.8,.42,t,a*.38);
    bounce(q,gold,a*9.2);
    for(let j=0;j<2;j++){
      const c=j?0xb86bff:0xffcf54;
      const path=(u,h=0,move=0)=>{
        const theta=-yaw+j*PI-.11+u*3.84;
        const rad=s*(.855+.66*u+.075*sin(PI*u))+move;
        return add(add(q,radial(theta),rad),up,tilt*rad*sin(theta+yaw)+h+.12*sin(u*PI*3)-.21*u);
      };
      strip(mist,33,7,t+j,u=>[path(u,-.22,-.41),path(u,.41,.39),c,.88*a*fade(u,.52,1)]);
      thread(glow,38,u=>path(u),u=>.31*(1-u),c,a*.76);
      thread(solid,38,u=>path(u),u=>.129*(1-u),c,a);
      thread(shine,38,u=>path(u,0,.045),u=>.073*(1-u),ivory,.95*a);
      thread(shine,38,u=>path(u,.28,.19),u=>.039*sin(PI*u),j?orchid:gold,.84*a);
      const h=path(.012);
      flare(h,.39,c,a,j+t*5);
      light(glow,h,.88,c,.49*a);
      charmPaper(path(.42),.34*a,yaw+j*PI,a*.86);
    }
    for(let j=0;j<22;j++){
      const k=(.65*rng(j+1)+t*(.72+.51*rng(j+14)))%1;
      const theta=j*2.41-3.61*t-3.29*k;
      const v=add(add(p,radial(theta),r*(.97-.64*k)),up,.21+k*k*2.03),f=sin(k*PI)*a;
      streak(shine,v,add(v,radial(theta+PI*.5),.41),.043,j%2?orchid:gold,f);
      if(j%4===0)flare(v,.21,j%2?purple:gold,f,t);
    }
  }
  function domain(e){
    if(e.i===6)return rotor(e);
    const t=e.t,p=pos(e,.196),r=e.radius;
    const a=out(t*6)*fade(t/e.life,.83,1);
    if(a<=.006)return;
    decal(floor,p,r*1.075,0,ivory,a,17,t,0,12);
    dial(p,r,t,a);
    const centre=add(p,up,.98+.15*sin(t*5)),s=.92+.061*sin(t*6);
    bounce(centre,purple,9.4*a);
    light(glow,centre,s*1.98,purple,.48*a);
    sprite(solid,centre,1.53*s,s*(.035+.92*smooth((t-.06)*2.34)),0,ivory,a,20,t);
    for(let j=0;j<2;j++){
      const ellipse=u=>{
        const theta=TAU*u+t*2.87;
        return add(add(add(centre,frame.right,s*1.47*cos(theta)),frame.top,s*((j?-.46:.46)*cos(theta)+.25*sin(theta))),frame.eye,s*sin(theta));
      };
      thread(shine,42,ellipse,u=>s*(.022+.021*sin(u*PI)),j?orchid:gold,u=>a*sat(.79+sin(TAU*u+t*2.87)));
      flare(ellipse(j*.5),.24,gold,.83*a,t);
    }
    for(let j=0;j<3;j++){
      const stream=u=>{
        const theta=u*3.9+j*TAU/3+t*2.33;
        return add(add(p,radial(theta),r*(.13+.8*u)),up,.71-.54*u+.25*sin(u*PI));
      };
      thread(mist,25,stream,u=>.46*sin(u*PI),0x663888,a*.69,7,t+j);
      thread(shine,25,stream,u=>.022*sin(u*PI),purple,.64*a);
    }
    for(let j=0;j<34;j++){
      const k=(rng(j)*1.52+t*(.46+.25*rng(j+18)))%1;
      const theta=j*2.4+.34*t+.49*k;
      const q=add(add(p,radial(theta),r*(.92+.04*sin(j))),up,k*(.49+1.74*rng(j+9))),f=sin(k*PI)*a;
      if(j%2===0)sprite(mist,q,.86,1.07,j+k,0x431363,.75*f,11,t+j);
      streak(shine,q,add(q,up,-.22),.041,j%3?purple:gold,f);
      if(j%5===0)flare(q,.25,orchid,f,j+t);
    }
  }

  // Concentric helixes wrap the shock column. The vertical axis is shared
  // by the targeting beam and the impact so the two never slide apart.
  function column(p,t,s,a,abyss=false){
    if(a<=.005)return;
    const h=18,heat=abyss?purple:0xff8c1c,core=abyss?0xebccff:ivory;
    const w=s*(.58+.42*a),q=add(p,up,.34);
    const spine=(u,f=0)=>add(add(p,up,h*u),frame.right,w*f*(1+.39*Math.exp(-u*16)+.09*sin(27*u+t*19)));
    strip(solid,28,abyss?22:21,t,u=>[spine(u,-1.43),spine(u,1.43),heat,a]);
    thread(glow,28,u=>spine(u),1.62*w,heat,.51*a);
    thread(shine,28,u=>spine(u),.21*w,core,(abyss?.38:.91)*a);
    for(let j=0;j<3;j++){
      const path=(u,d=0)=>{
        const theta=j*TAU/3+u*9.16+t*9.1,rad=w*(.79+.31*cos(u*24-t*12));
        return add(add(spine(u),radial(theta),rad),frame.right,w*d);
      };
      strip(mist,29,abyss?22:25,t+j,u=>[path(u,-.39),path(u,.39),heat,.73*a]);
      thread(shine,32,u=>path(u),w*(j?.083:.13),abyss?(j?purple:cyan):gold,.79*a);
    }
    bounce(q,heat,(abyss?24:12)*a);
    for(let j=0;j<15;j++){
      const f=(t*1.8+rng(j)*.98)%1;
      const z=add(add(p,radial(j*2.4+t*.47),w*(1.04+1.81*rng(j+13))),up,f*7.53);
      streak(shine,z,add(z,up,-s*(.36+1.15*rng(j+5))),s*.042,j%3?heat:core,a*sin(f*PI));
    }
  }
  function singularity(e){
    const lead=e.delay||0,t=e.t-lead;
    if(t<0)return;
    const k=sat(t/max(.001,e.life-lead)),p=pos(e,.19);
    const c=e.origin||e.hand||add(p,up,2.49);
    const a=out(k*4),s=.21+.67*sin(PI*k);
    frame.darkness=max(frame.darkness,.93*smooth(k*1.38));
    const r=min(e.radius||11,10.9)*(1-.87*k*k);
    decal(floor,p,r*1.04,0,ivory,.82*a,17,t*3,0,14);
    dial(p,r,t*4,a,36);
    light(glow,c,2.13*s,purple,.69*a);
    sprite(solid,c,.78*s,.78*s,0,ivory,a,18,t*2);
    bounce(c,purple,8*a);
    for(let j=0;j<11;j++){
      const d=radial(j*2.4+k*.41),v=cross(up,d),span=r*(.68+.37*rng(31+j));
      const curve=u=>{
        const f=u*10;
        const seed=j*15+Math.floor(f+.001);
        const delta=(rng(seed+114)-.5)*span*.16;
        return add(add(add(c,d,span*u),v,delta*sqrt(u)),up,(rng(j+3)-.56)*3.5*u+.39*u*sin(u*21+j));
      };
      const color=j%3?orchid:gold;
      thread(glow,10,curve,u=>.296*sin(PI*u),purple,.37*a);
      thread(solid,10,curve,u=>.154*sin(PI*u),ink,a);
      thread(shine,10,curve,u=>.057*sin(PI*u),color,.89*a);
      for(let h=0;h<2;h++){
        const root=curve(h?.6:.3),f=h?-1:1;
        const branch=u=>add(add(add(root,v,f*span*(.21*u+.047*sin(PI*3*u))),d,span*.14*u),up,f*.63*u);
        thread(shine,5,branch,u=>.039*(1-u),color,.88*a);
      }
      const tip=curve(1);
      if(j%2)flare(tip,.24,color,a,k*4);
    }
  }
  function rupture(e){
    const t=e.t,k=sat(t/e.life),p=pos(e,.23),c=add(p,up,2.62);
    const a=fade(k,.2,.89),flash=fade(k,.016,.203),r=e.radius;
    frame.darkness=max(frame.darkness,.72*fade(t,.01,.17));
    column(p,t,1.59,fade(k,.17,.59),true);
    decal(floor,p,min(8.6,r*.95),0,ink,a*.84,1,t,0,11);
    decal(glow,p,min(9.5,r*1.08),0,purple,flash*.42,1,t,0,12);
    flare(c,2.85,orchid,flash*.68,.04);
    decal(floor,p,min(r,8.6),0,ivory,a*.65,17,t*3.11,0,12);
    dial(p,min(r,8.5)*(1-.18*k),t*2.4,a*.78,24);
    for(let j=0;j<3;j++){
      const u=sat(k*1.81-j*.158);
      if(!u||u===1)continue;
      const d=r*(.02+.98*out(u)),power=fade(u,.42,1);
      const at=v=>groundAt(add(p,radial(v*TAU),d),.47+j*.12);
      thread(shine,78,at,.058,j===1?gold:j?orchid:ivory,.74*power);
      decal(glow,p,d*1.21,0,j===1?gold:purple,.36*power,6,t,.026,16);
    }
    for(let j=0;j<14;j++){
      const u=sat(k*(1.18+.41*rng(j+5)));
      if(u===1)continue;
      const d=unit(add(radial(j*2.4),up,rng(j+15)-.28)),D=min(r,10)*(.49+.57*rng(j+11));
      const q=add(add(c,d,D*out(u)),up,-3.4*u*u);
      const color=[purple,gold,orchid,0xffd875][j%4];
      const f=fade(u,.29,1),size=(.58+.85*rng(j))*f;
      shard(q,d,size*1.12,size*.18,color,.86*f);
      streak(shine,q,add(q,d,-1.54*f),.094,color,.85*f);
    }
    spray(c,44,t,e.life*.91,6.41,3.39,gold);
  }

  // N05: Heavy expedition grappling anchor spike & taut steel cable pulses.
  function grappleAnchor(e){
    const t=e.t,c=pos(e,.2),k=t/e.life;
    const a=out(t/.16)*fade(k,.84,1),r=e.radius;
    if(a<=.006)return;
    // Initial shot of the grappling anchor from caster into the centre.
    if(t<.18&&Number.isFinite(e.launchX+e.launchZ)){
      const from=groundAt([e.launchX,0,e.launchZ],1.38),u=sat(t/.12),fly=fade(t,.11,.18);
      const head=blend(from,add(c,up,.42),u);
      streak(solid,from,head,.11,0xd8e2ec,fly);
      streak(shine,from,head,.052,ivory,fly);
      flare(head,.58,gold,fly,t*9);
    }
    decal(floor,c,r*1.02,0,0xffcf78,.54*a,6,t,.08,9);
    dial(c,r*.96,t*.9,a*.82,18);
    // Central steel anchor spike driven into the ground.
    const hub=add(c,up,.78+.06*sin(t*14));
    shard(c,up,1.18*a,.22*a,0xcfdbe6,.95*a);
    shard(add(c,up,.45),up,.76*a,.14*a,gold,.9*a);
    light(glow,hub,1.35,gold,.56*a);
    bounce(hub,0xffbd4a,7.8*a);
    // Six taut steel grappling cables reeling targets toward the anchor hub.
    const pulse=(t*2.5)%1,waveR=r*(1-.82*out(pulse));
    thread(shine,48,u=>groundAt(add(c,radial(TAU*u),waveR),.24),.042,0xd8ecff,a*(1-pulse)*.85);
    for(let j=0;j<6;j++){
      const angle=j*TAU/6+.18*sin(t*4+j),d=radial(angle);
      const stake=groundAt(add(c,d,r*.94),.22);
      const cable=u=>add(blend(hub,stake,u),up,-.14*sin(PI*u)+.025*sin(t*34+u*12));
      thread(solid,16,cable,.064,0x6e7f91,.92*a);
      thread(shine,16,cable,.028,0xeaf4ff,.94*a);
      const barb=add(stake,d,-.32);
      shard(stake,mul(d,-1),.42*a,.095*a,gold,.9*a);
      const sparkPos=cable(1-((t*2.2+j*.17)%1));
      flare(sparkPos,.24,gold,a*.85,t*8+j);
    }
    if((t%.4)<.16)spray(c,12,t%.4,.24,r*.75,.95,gold);
  }

  // S04. Inward current under the feet, an empty eye and three separated
  // spirals. Screen-facing edges do not rotate with the camera.
  function vortex(e){
    if(ric)return domain(e);
    if(knibbs)return grappleAnchor(e);
    const t=e.t,c=pos(e,.22),k=t/e.life;
    const a=out(t/.23)*fade(k,.82,1),r=e.radius*(.77+.23*a);
    decal(floor,c,r*1.05,0,0xffffff,.82*a,knibbs?16:12,t,0,10);
    light(glow,c,1.25,knibbs?0xffc263:0x54efff,.55*a);
    bounce(add(c,up,1.24),knibbs?0xffb246:0x37bfff,8*a);
    for(let j=0;j<4;j++){
      const path=(u,h=0)=>{
        const q=u*5.25+j*PI*.5-t*4.75, d=(.13+.85*u)*r;
        return add(add(c,radial(q),d),up,.13+(.35+.29*(j%2))*u+(.54+h)*sin(PI*u)+.2*sin(1.9*q+t));
      };
      strip(mist,40,7,t+j,u=>[path(u,-.12),path(u,.59),knibbs?(j%2?0xe49d4a:0xffcf76):(j%2?0x3ebcee:0x82ffe7),.77*a]);
      thread(solid,38,u=>path(u),u=>.068*sin(PI*u),knibbs?0xad6721:0x0d86b9,a);
      thread(shine,38,u=>path(u),u=>(.021+.053*u)*sin(PI*u),j%2?(knibbs?gold:blue):0xb8ffec,a);
      thread(shine,35,u=>path(u,.24),u=>.023*sin(PI*u),ivory,a*.71);
      for(let l=0;l<3;l++)flare(path(.2+.32*l),.18,knibbs?0xffdea6:0x99ffff,.71*a,j);
    }
    for(let j=0;j<52;j++){
      const u=(rng(j+4)+t*(.68+.4*rng(j+15)))%1;
      const q=j*2.4-u*5.4-t*1.68,dir=radial(q);
      const d=r*(1-.93*u),height=knibbs?.13+(.76+.71*rng(j+24))*(1-u)+.25*sin(PI*u):.25+1.5*u*u+.27*sin(u*PI+j);
      const v=add(add(c,dir,d),up,height),f=radial(q-PI/2);
      const power=sin(PI*u)*a;
      if(knibbs&&j%3===0){
        const size=(.23+.14*rng(j+12))*power;
        if(size>.01)sprite(solid,v,size*.62,size*.51,q+u*9,0xcf8844,power,26,u,.27);
        if(j%2===0)sprite(mist,v,.83,.59,j+u*2,0xc38438,.53*power,11,t+j);
      }
      else if(j%3===0)crystal(v,add(v,f,-.42*power),.068*power,q,power);
      else if(j%3===1)leaf(v,f,.139*power,q*3,power,j);
      else streak(shine,v,add(v,f,-.82),.066,ivory,power);
    }
    for(let j=0;j<3;j++){
      const path=arc(c,r*.96,-t*3.7+j*2.094,1.71,.16);
      thread(shine,23,path,u=>.043*sin(PI*u),knibbs?0xffbd5d:0x68e8ff,a*.77);
    }
  }
  // S05. A sweeping fan has an immediate pressure front across the cone,
  // then a lower roll of fire catches up and disintegrates at the tips.
  function fan(e){
    if(ric)return salvo(e);
    if(knibbs)return fusillade(e);
    const span=max(1,e.life/.57),t=e.t/span,f=heading(e),l=side(e),r=e.sk.range,k=sat(e.t/e.life);
    const edge=.5*e.sk.angle*PI/180;
    const ray=(v,d,h)=>groundAt(add(add([e.x,0,e.z],f,d*cos(v)),l,d*sin(v)),h);
    for(let row=0;row<3;row++){
      const u=sat((t-row*.042)/.44);
      if(!u)continue;
      const a=fade(u,.34,1),reach=r*(.09+.91*out(u*1.64));
      const curve=(v,back=0,up=0)=>{
        const angle=(2*v-1)*edge;
        const d=max(.1,reach-back*(.32+.68*sin(v*PI)));
        return ray(angle,d,.31+.36*row+up+.53*sin(PI*v)*sin(u*PI));
      };
      strip(solid,48,5,t+row,v=>[curve(v,2.47,.14),curve(v),0xffad62,a]);
      thread(glow,48,v=>curve(v),()=>.75,0xff601e,.58*a);
      thread(shine,48,v=>curve(v),v=>.118*sin(PI*v),row?gold:ivory,a);
      for(let j=0;j<16;j++){
        const v=(j+rng(row+j+1))/16,point=curve(v,rng(j+4)*1.05,.16*sin(v*37));
        const w=(.44+.61*rng(j+31))*sin(PI*sqrt(u))*(.73+.27*sin(PI*v));
        sprite(mist,point,w,w*(1.24+row*.25),j+u,ivory,a,3,.09+u*.85,-.05);
      }
    }
    for(let j=0;j<31;j++){
      const th=(rng(j+72)*2-1)*edge,k=sat((t-.047*rng(j+4))/.53);
      const d=(.72+.31*rng(j))*r;
      const h=.3+sin(k*PI)*(.54+1.73*rng(j+23));
      const path=v=>ray(th+v*.035,d*(1-v*.76)*(.32+.68*out(k*1.27)),h*(1-.67*v));
      thread(shine,9,path,v=>.037*(1-v),j%2?gold:0xff882c,fade(k,.05,.72));
      if(j%4===0)flare(path(0),.35,ivory,fade(k,.14,.79),j);
    }
    bounce(ray(0,r*out(k),1.68),0xff5514,34*(1-k));
  }
  // N07 Origin Bullet: flat-fired black-gold singularity slug -> stasis field collapse -> core implosion.
  function bombard(e){
    const hitAt=e.sk?.delay||.22,span=max(.08,e.life-hitAt),t=e.t;
    const dest=pos(e,.22),r=e.radius||4.8;
    const src=e.origin||e.origins?.[0]||e.hand||(Number.isFinite(e.launchX+e.launchZ)?groundAt([e.launchX,0,e.launchZ],1.54):add(dest,heading(e),-8));
    const dir=unit(sub(dest,src)),n=unit(cross(dir,frame.eye));
    if(t<hitAt+.08){
      const u=sat(t/max(.001,hitAt)),a=fade(t,hitAt-.01,hitAt+.08),head=blend(src,add(dest,up,.38),u);
      muzzle(src,dir,t,0xffcf68,1.72);
      const wake=f=>blend(src,head,sat(1-f*.38));
      thread(solid,20,wake,f=>.24*(1-f),0x23142e,.95*a);
      thread(glow,20,wake,f=>.62*(1-f),0xff9b2f,.78*a);
      thread(shine,20,wake,f=>.12*(1-f),ivory,a);
      for(const sign of [-1,1]){
        const helix=f=>{
          const th=f*10-t*32+sign*PI*.5;
          return add(add(wake(f),n,.32*(1-f)*cos(th)),up,.32*(1-f)*sin(th));
        };
        thread(shine,22,helix,f=>.048*(1-f),sign>0?gold:0xd99bff,.92*a);
      }
      flare(head,1.18,ivory,a,t*12);
      bounce(head,0xffb84a,16*a);
    }
    const d=t-hitAt;
    if(d<0)return;
    const k=sat(d/span),collapse=1-smooth(k),a=out(min(1,d/.06))*fade(k,.88,1);
    if(a<=.005)return;
    frame.darkness=max(frame.darkness,.58*sin(PI*k));
    const curR=r*(.14+.86*collapse);
    decal(floor,dest,r*1.04,0,0x24132d,.76*a,1,d,0,10);
    decal(glow,dest,curR*1.12,0,gold,.54*a,6,d,.08,10);
    dial(dest,curR,-d*4.5,a,24);
    const core=add(dest,up,.86-.32*k);
    sprite(solid,core,.88*(.45+.55*collapse),.88*(.45+.55*collapse),d*5,0x190e24,a,18,d*2);
    flare(core,1.35*(.5+.5*k),ivory,a,d*9);
    light(glow,core,2.1,0xffae38,.78*a);
    bounce(core,0xffa62b,14*a);
    for(let j=0;j<12;j++){
      const th=j*TAU/12+k*1.6,edgePt=groundAt(add(dest,radial(th),curR),.26);
      const ray=u=>add(blend(edgePt,core,u),up,.38*sin(PI*u)*collapse);
      thread(solid,12,ray,u=>.095*sin(PI*u),0x2d163b,.88*a);
      thread(shine,12,ray,u=>.042*sin(PI*u),j%2?gold:ivory,.92*a);
    }
  }
  function impactColumn(e){
    const t=e.t,k=sat(t/e.life),p=pos(e,.22),core=add(p,up,.72);
    const a=fade(k,.14,.86),flash=fade(k,.01,.24),s=e.radius||4.8;
    frame.darkness=max(frame.darkness,.64*flash);
    decal(floor,p,s*1.08,0,ivory,.74*fade(k,.35,1),4,t,a,9);
    decal(shine,p,s*1.28*out(k*2.2),0,0xffbd45,a,6,t,.09,10);
    dial(p,s*out(k*1.9),t*2.8,fade(k,.22,.78),24);
    ringStrike(core,up,t,.36,s*1.02,gold);
    ringStrike(add(core,up,.28),up,max(0,t-.04),.34,s*.78,ivory);
    flare(core,3.2,ivory,flash,.12);
    light(glow,core,s*1.65,0xff9424,.88*a);
    bounce(core,0xff8c1a,42*a);
    for(let j=0;j<16;j++){
      const u=sat(k*(1.12+.36*rng(j+4)));
      if(u>=1)continue;
      const d=unit(add(radial(j*TAU/16+.21),up,.18+.55*rng(j+9)));
      const q=add(core,d,s*(.25+.88*out(u)));
      const col=j%3===0?0xd896ff:j%2?gold:ivory;
      shard(q,d,.64*(1-u),.12*(1-u),col,.88*fade(u,.3,1));
      streak(shine,q,add(q,d,-1.1*(1-u)),.068,col,fade(u,.25,1));
    }
    spray(p,46,t,e.life*.88,s*1.24,2.45,gold);
  }
  function meteor(e){
    if(knibbs)return bombard(e);
    if(ric)return singularity(e);
    if(e.t<e.delay)return;
    const k=sat((e.t-e.delay)/(e.life-e.delay)),q=1-k*k;
    const s=e.small?.62:1.09,dir=radial(2.4*e.index-.55),dest=pos(e,.3);
    const axis=unit(add(mul(up,9.2),dir,-3.4));
    const center=add(dest,axis,(e.small?6.76:10.25)*q);
    const tail=add(add(center,axis,.93*s),frame.eye,-1.68*s);
    const a=out(k*6);
    decal(floor,dest,s*1.83,0,0xff600b,.86*a,6,k,.06,6);
    light(glow,center,3.4*s,0xff4505,.9*a);
    bounce(center,0xff4412,29*s*a);
    for(let j=0;j<5;j++){
      const theta=TAU*j/5+k*3;
      const v=radial(theta),d=add(tail,v,s*.39);
      const path=(u,w)=>add(add(d,axis,u*(4.41+s*2)),frame.right,w*s*(1.14-u*.79));
      strip(mist,22,5,k+j,u=>[path(u,-1),path(u,1),ivory,.9*a]);
      thread(shine,22,u=>path(u,.4),u=>.065*s*(1-u),j%2?0xff6807:gold,.7*a);
    }
    for(let j=0;j<13;j++){
      const v=add(add(tail,axis,s*rng(j)*3.04),radial(j*2.4+k*3),s*.68);
      const w=(.53+rng(j+1)*.53)*s;
      sprite(solid,v,w,w*1.17,j,ivory,.95*a,3,.085+.5*rng(j),-.086);
    }
    sprite(solid,add(center,frame.eye,.49*s),s,s,k*4.3,ivory,a,13,k,0);
    for(let j=0;j<14;j++){
      const v=add(add(center,axis,rng(j+9)*4.9),radial(j*2.4+k),s*(1.28+rng(j+3)));
      streak(shine,v,add(v,axis,.49+rng(j+13)),.052,0xffae38,a);
    }
  }
  function blast(e){
    if(ric)return rupture(e);
    if(knibbs)return impactColumn(e);
    const p=pos(e,.2),t=e.t,u=t/e.life,r=e.radius,small=e.small;
    const a=fade(u,.18,.78),size=small?.57:1,front=out(u*2.4);
    const h=add(p,up,.65);
    light(glow,h,r*2.1,0xff6817,.89*a);
    bounce(add(p,up,2),0xff6018,(small?26:61)*a);
    flare(h,3.6*size,0xffde7d,fade(t,.003,.22),.06);
    decal(floor,p,1.31*r,1.07,ivory,fade(u,.49,1),4,t,a,8);
    decal(shine,p,r*1.56*front,0,0xffa537,a,6,t,.13,8);
    if(small){
      // Every star damages the same circle even when its core lands off-centre.
      const center=groundAt([e.centerX,0,e.centerZ],.13);
      decal(mist,center,e.extent*1.19,.07,0xffb352,.63*fade(t,.06,.25),6,t,.16,8);
    }
    const n=small?8:17;
    for(let j=0;j<n;j++){
      const d=radial(2.4*j),k=sat((u-rng(j+1)*.067)/(.54+.32*rng(j+2)));
      const w=(.63+.52*rng(j+12))*size*(.32+.68*out(k*5));
      const pos=add(add(p,d,r*(.27+.64*rng(j+4))*out(k*2.39)),up,(.27+1.71*rng(j+15))*size*sin(k*PI)+.39);
      sprite(mist,pos,w,w*(1.1+sin(k*PI)),j+.48*k,0xffeddb,fade(k,.39,1),3,k,-.14);
      const plume=add(add(p,d,r*.39*front),up,size*(.21+2.97*rng(j+23)*sin(k*PI)));
      sprite(solid,plume,w*.72,w*1.13,j,ivory,fade(k,.28,.85),3,k,-.106);
      const rock=add(add(p,d,r*(.84+.62*rng(j+2))*out(k)),up,size*(.39+3.45*rng(j+9))*4*k*(1-k));
      const width=(.066+.19*rng(j+7))*size*(1-k*.63);
      const chip=width*1.97*fade(k,.69,1);
      if(chip>.01){
        sprite(solid,rock,width,width*.88,j+k*6,ivory,fade(k,.69,1),13,k,0);
      }
      streak(shine,rock,add(rock,d,-width*2),.047,0xffab12,a);
    }
    spray(p,small?32:73,t,e.life*.83,r*1.5,r*.91,0xff951a,null,1.1);
  }
  function burn(e){
    const p=pos(e,.15),r=e.radius,t=e.t,a=out(t*4)*fade(t,e.life-.45,e.life);
    decal(floor,p,r*1.1,0,ivory,.91*a,4,t,.79+.16*sin(t*5.1),10);
    decal(mist,p,r*1.21,0,0xff6812,.92*a,6,t,.27,9);
    bounce(add(p,up,1.29),0xff5412,10*a);
    for(let j=0;j<34;j++){
      const u=(t*(.81+.41*rng(j+5))+rng(j))%1,d=radial(j*2.4);
      const root=groundAt(add(p,d,r*(.36+.63*rng(j+19))),.19);
      const q=add(add(root,up,u*(.62+.87*rng(j+6))),d,.13*sin(u*PI));
      const w=(.32+.33*rng(j))*sin(PI*u);
      sprite(mist,q,w,w*1.56,j+u,ivory,a,3,.08+.71*u,-.086);
      const spark=add(q,up,1.22*u);
      streak(shine,spark,add(spark,up,-.24),.043,gold,a*(1-u));
    }
  }
  function spines(e){
    const p=pos(e,.14),r=e.radius,k=e.t/e.life,burst=e.kind==="shatter";
    const strength=burst?1-k:out(k*3);
    decal(floor,p,r*1.08,.23,0x86ecff,.86*strength,8,e.t,0,10);
    decal(glow,p,r*1.28,0,0x5cbdff,.73*strength,6,e.t,.17,9);
    bounce(add(p,up,1.35),0x519aff,22*strength);
    if(burst){
      flare(add(p,up,.72),3,0xa4fbff,fade(k,0,.51),.16);
      spray(p,49,e.t,.38,r*1.35,2.67,blue,null,1.27);
    }
    for(let j=0;j<25;j++){
      const d=radial(j*2.4),u=sqrt((j+.56)/25),base=groundAt(add(p,d,r*u*.93),.05);
      const w=.18+.33*rng(j+29),h=(.93+2.34*rng(j+31))*(1.08-.21*u);
      const a=burst?1:out((k-u*.22)*3.1);
      const b=add(add(base,d,a*(.22+.67*u)),up,h*a);
      if(!burst){
        crystal(b,base,w*a,j,1,true);
        const v=add(add(base,d,-.34),up,h*a*.59);
        crystal(v,base,w*a*.62,j+1,1);
        if(j%2===0)flare(b,.66,0x8efcff,fade(k,.37,.96)*a,j);
      }else{
        for(let m=0;m<4;m++){
          const phase=2.4*m+j;
          const q=add(add(blend(base,b,(m+.5)/4),radial(phase),k*.92),d,k*1.79);
          const head=add(q,up,k*(1-k)*3.1);
          const offset=add(mul(up,cos(k*6+j)),radial(phase),sin(k*6+j));
          crystal(head,add(head,offset,-.65*strength),w*.46*strength,phase,fade(k,.61,1));
        }
      }
      const smoke=add(base,up,.21+.34*sin(k*PI));
      sprite(mist,smoke,.86,.59,j,0x97edff,strength*.57,11,k+j);
    }
  }

  function scatter(e){
    if(e.kind==="release"&&e.kindHit==="dewgrass")return shedDew(e,true);
    if(e.kind==="ring"&&(e.color==="#ff8362"||e.color==="#ff8d48"))return groundStrike(e);
    const t=e.t,k=t/e.life,c=RGB(e.color||(e.barrier?"#7af1ff":"#ff4e23")),r=e.radius||1.6;
    const ward=e.kind==="ward",breaking=e.kind==="break",release=e.kind==="release";
    const p=pos(e,.17),q=add(p,up,breaking?.66*r:1.13);
    const s=fade(k,.23,1);
    const w=breaking?1.2:release?.67:1;
    const ring=out(k*1.4)*r;
    if(breaking){
      // Split armour in two oppositely rotating rings; hot metal travels out
      // while the slower chunks fall back into the ground.
      decal(floor,p,r,.34,0xffc056,.76*s,4,t,1-k,7);
      for(let j=0;j<20;j++){
        const d=radial(j*TAU/20),v=radial((j+.82)*TAU/20);
        const u=sat(k*(1+.38*rng(j)));
        const m=add(add(q,d,(.2+.69*out(u))*r),up,u*(2.35+3*rng(j+2))-u*u*6);
        const tip=add(m,up,.64*(1-k));
        const left=add(m,v,.42*(1-k)),right=add(m,v,-.38*(1-k));
        solid.face(m,left,tip,0x3e2531,s,0xff9834,0xffdc69);
        solid.face(m,right,tip,0x673120,s,0x462928,0xffde71);
        streak(shine,left,tip,.063,ivory,s);
      }
      bounce(q,0xff8e27,s*29);
    }
    if(ward){
      for(let j=0;j<3;j++){
        const path=u=>{
          const v=j*2.094+t*6+u*2.44;
          return add(add(p,radial(v),.36+(1-k)*1.48),up,.12+(u+k)*1.28);
        };
        thread(solid,18,path,u=>.096*sin(PI*u),c,s);
        thread(shine,18,path,u=>.044*sin(PI*u),ivory,s);
        flare(path(1),.42,c,s,j);
      }
    }
    decal(glow,p,ring*1.32,0,c,.87*s,6,t,.11,6);
    for(let j=0;j<5;j++)thread(shine,15,arc(p,ring,j*1.256+k,1.14,.09),u=>.077*sin(PI*u),c,s);
    flare(add(q,frame.eye,.51),w*(1.47-1.09*k),c,fade(k,.02,.44),-.58);
    spray(q,breaking?52:21,t,e.life,r*(release?1.22:1.48),1.37*w,c,null,w);
    if(release)for(let j=0;j<16;j++){
      const h=add(add(q,radial(2.4*j),r*out(k)*(.42+.52*rng(j))),up,2.12*k*rng(j+7));
      shard(h,up,.27*(1-k),.083*s,c,s);
      light(glow,h,.35,c,s*.72);
    }
  }
  function evade(e){
    const p=pos(e,.07),q=pos({x:e.X,z:e.Z},.065),d=heading(e),l=side(e);
    const distance=hypot(...sub(q,p));
    // Ground grit is deposited only on travelled ground, also at walls.
    for(let j=0;j<26;j++){
      const f=rng(j+1),age=(e.t-f*.238)/(.19+.081*rng(j+8));
      if(f*5.46>distance||age<=0||age>=1)continue;
      const a=add(add(p,d,5.46*f),l,(rng(j+18)-.5)*(.67+age));
      const b=groundAt(a,.08+age*rng(j+3)*.44);
      sprite(mist,b,.44+.19*age,.27+.21*age,j,0xe6cca3,.51*sin(PI*age),11,age);
      if(j%3===0)leaf(b,d,.071*sin(PI*age),j+age*3,1-age,j);
    }
    // Two short wake ribbons sit low on the flanks. No corkscrew.
    const k=fade(e.t,.133,.272)*sat(distance/.96);
    for(const sign of [-1,1]){
      const path=u=>groundAt(add(add(q,d,-min(distance,2.36)*u),l,sign*(.28+.155*sin(PI*u))),.23+.12*sin(PI*u));
      thread(glow,16,path,u=>.121*sin(PI*u),0x91dfd9,.38*k);
      thread(shine,16,path,u=>.025*sin(PI*u),0xfce9c3,.8*k);
    }
    if(e.t>.222){
      const f=sat((e.t-.222)/.26);
      for(let j=0;j<10;j++){
        const v=radial(j*2.4);
        const dust=groundAt(add(q,v,.25+out(f)*(.38+rng(j+2)*.67)),.092+.108*f);
        sprite(mist,dust,.326,.278,j,0xe8c693,.54*sin(PI*sqrt(f)),11,f);
      }
    }
  }
  // Every shot is anchored to the live simulation. Widths refer to the
  // illuminated core, the translucent wake always trails behind it.
  const shoal={ink:0x531731,edge:0xff472b,fire:0xffb653,height:1.03,reach:.96};
  const pearl={ink:0x431636,edge:0xe43e69,fire:0xff9c79,height:.57,reach:1.08};
  const bell={ink:0x451920,edge:0xed5222,fire:0xffca5c,height:1.48,reach:.64};
  const dusk={ink:0x341439,edge:0xe93573,fire:0xff9fc7,height:2.39,reach:.45};
  const sail={ink:0x282453,edge:0xff593a,fire:0xffdb87,height:1.19,reach:1.01};
  const rift={ink:0x240d41,edge:0xe332ab,fire:0x89faff,height:1.44,reach:1.38};
  const clock={ink:0x341622,edge:0xff8126,fire:0xafffff,height:1.26,reach:.39};
  const salvos={ray:shoal,snail:pearl,jelly:pearl,brute:bell,keeper:bell,warden:dusk,skipper:sail,rift,clock};
  const sourceKind=site=>site.skin||(site.isBoss?site.type:site.kind);
  const marks=new WeakMap(),landings=[];

  // Contact is already resolved. Follow the exact footprint left by the warning.
  function groundStrike(e){
    const p=pos(e,.09),r=e.radius,k=e.t/e.life,force=fade(k,.16,.95);
    const mark=landings.find(w=>w.x===e.x&&w.z===e.z&&w.radius===r);
    const abyss=mark?.skin==="rift",iron=mark?.skin==="guard";
    const crest=out(k*1.57),edge=abyss?rift.edge:iron?0x3690bb:mark?0xb3319e:RGB(e.color);
    const sparkColor=abyss?rift.fire:iron?0xffd375:mark?0xff995e:0xffc26a;
    decal(floor,p,r,.32,0x8d2d26,force*.94,4,e.t,1-k,8);
    // Only a resolved stamp connects the last pose to the marked floor.
    // This stays at the original target if the attacker immediately moves on.
    if(mark?.origin&&e.t<.14){
      const beat=fade(e.t,.015,.14),start=out(e.t/.135);
      const source=mark.origin,transverse=unit(cross(up,sub(p,source)));
      const edgeAt=u=>{
        const v=start+(1-start)*u;
        const sweep=sin(PI*v);
        return add(add(blend(source,p,v),up,.16*sweep),transverse,(iron?.042:-.53)*sweep);
      };
      thread(solid,12,edgeAt,u=>.146*sin(PI*u),iron?0x20749a:0x871668,.86*beat);
      thread(shine,12,edgeAt,u=>.064*sin(PI*u),iron?0xaaefff:0xffc176,beat);
      flare(add(p,up,.112),.67*beat,sparkColor,beat,.16);
    }
    if(iron){
      for(let j=0;j<4;j++){
        const axis=radial(j*PI/2+.29),tip=add(p,axis,r*crest*.94);
        const mid=add(p,axis,r*crest*.32);
        const crossbar=mul(cross(up,axis),.22*force);
        solid.face(p,add(mid,crossbar),tip,0x255c77,.85*force,0x51dfff,ivory);
        solid.face(p,sub(mid,crossbar),tip,0x285170,.83*force,0xd18b35,ivory);
        streak(shine,p,tip,.074,0xaaffff,force);
      }
    }
    for(let j=0;j<9;j++){
      const angle=j*TAU/9,tip=radial(angle);
      const wave=u=>groundAt(add(p,radial(angle+u*.675),r*(.94+.06*sin(PI*u))*crest),.07+.18*sin(k*PI)*sin(u*PI));
      thread(solid,8,wave,u=>.21*force*sin(PI*u),edge,force);
      thread(shine,8,wave,u=>.086*force*sin(PI*u),mark?sparkColor:0xffda83,force);
      const spark=add(add(p,tip,r*(.4+.53*rng(j))*crest),up,sin(PI*k)*(.34+.67*rng(j+7)));
      streak(shine,spark,add(spark,tip,-.38*force),.069,sparkColor,force);
      if(mark){
        const base=groundAt(add(p,tip,r*crest*(.65+.2*rng(j))),.06);
        const axis=unit(add(tip,up,abyss?2.8:iron?1.12:.49));
        const h=(.43+rng(j+9))*(abyss?1.63:iron?1.21:.9)*sin(PI*sqrt(k));
        const point=add(base,axis,h);
        if(h>.001&&!iron)shard(base,axis,h,h*.173,abyss?0xa763fa:0xc257ed,force);
        streak(shine,point,base,.089,sparkColor,force);
      }
    }
    if(mark)spray(p,25,e.t,.21,r,.95,sparkColor);
    light(glow,p,2.2,edge,force);
    bounce(p,edge,force*12);
  }

  function bossCast(kind,center,d,size,color,wind,release,power){
    const flank=[d[2],0,-d[0]];
    const lift=kind==="warden"?0x8ceaff:color.fire;
    const n=kind==="warden"?6:4;
    for(let j=0;j<n;j++){
      const sign=j%2?-1:1,layer=j>>1;
      const path=u=>{
        const v=u*(.39+wind*.61)+release*.48;
        if(kind==="skipper"){
          // Flow off the wing tips and cross just past the prow.
          const x=sign*(1-v)*(1.86-.18*layer)*size;
          return add(add(add(center,flank,x),d,(v-.83)*size),up,(.52+.25*layer)*sin(v*PI));
        }
        if(kind==="warden"){
          const angle=j*TAU/n+wind*1.8+v*.76;
          const r=size*(1.12-.91*v);
          return add(add(center,frame.right,cos(angle)*r),frame.top,sin(angle)*r);
        }
        // A pair of tolls moves outwards from the clapper.
        const angle=(u-.5)*2.15,r=size*(.4+layer*.27+release*.64-wind*.17);
        return add(add(center,frame.right,sign*cos(angle)*r),frame.top,sin(angle)*r);
      };
      thread(solid,14,path,u=>.146*sin(PI*u),color.ink,power*.83);
      thread(shine,14,path,u=>.076*sin(PI*u),lift,power);
      flare(path(.09+.8*((wind*1.7+layer*.28)%1)),.34,lift,power,.24);
    }
    bounce(center,lift,power*8);
  }

  // Pose samples belong to the renderer. Keep the old footprint through the
  // release even when a new light attack has already replaced the heavy one.
  function guildCast(m,t){
    const a=m.action,skin=m.site.skin;
    if(!a||m.broken>0||m.dead){marks.delete(m);return;}
    if(m.warn?.radius){
      marks.set(m,{x:m.warn.x,z:m.warn.z,radius:m.warn.radius,skin,step:m.step,end:t+m.windup});
    }else{
      const w=marks.get(m);
      if(w&&w.step+1===m.step&&abs(t-w.end)<.33){
        if(!w.origin&&(skin==="thug"||skin==="guard")){
          const pose=globalThis.GrandeFoes?.pose?.(m);
          if(pose&&abs(t-pose.t)<.08)w.origin=pose.samples[0];
        }
        landings.push(w);
      }else marks.delete(m);
    }
    const age=t-a.at-a.duration;
    if(age< -a.duration||age>.25)return;
    const pose=globalThis.GrandeFoes?.pose?.(m);
    const live=pose?.action===a&&abs(pose.t-t)<.08?pose:null;
    const d=[sin(m.dir),0,cos(m.dir)],side=[d[2],0,-d[0]],size=m.site.size;
    const wind=m.warn?sat(1-m.windup/a.duration):sat(1+age/a.duration);
    const release=out(age/.225),alpha=smooth(wind*1.58)*fade(age,.026,.243);
    if(!alpha)return;
    if(!m.site.ranged){
      if(live)guildMelee(m,live,d,side,wind,age,alpha);
      return;
    }
    const color=salvos[skin],abyss=skin==="rift";
    if(!color)return;
    const power=(a.name==="Barrage"?1:.61)*size,opacity=alpha*(.3+wind*.7);
    const samples=live?.samples;
    const muzzle=samples?.[0]||add(pos(m,color.height*size),d,color.reach*size);
    const p=add(add(muzzle,d,.135*size),frame.eye,.19);
    for(let j=1;j<(samples?.length||0);j++){
      const start=add(samples[j],frame.eye,.11),sign=j===1?-1:1;
      const path=u=>{
        const v=u*(.41+.59*wind),bow=sin(PI*v);
        const rise=abyss?.38+j*.112:j===3?-.087:.24;
        const curl=sign*(abyss?.3+.12*j:.13)*bow;
        return add(add(blend(start,p,v),up,size*rise*bow),side,size*curl);
      };
      const flow=(wind*1.85+j*.314)%1;
      const tail=opacity*(1-release);
      thread(solid,16,path,u=>.117*power*sin(u*PI),abyss?0x8942de:0xda5821,tail);
      thread(shine,16,path,u=>.033*power*sin(u*PI),color.fire,tail*.84);
      light(glow,start,.49*power,color.edge,tail*.56);
      flare(path(flow),.193*power,color.fire,tail*.77,.33);
    }
    if(!abyss){
      const r=power*(.89-.31*wind+.49*release);
      const dial=(a,s)=>add(add(p,frame.right,r*s*cos(a)),frame.top,r*s*sin(a));
      for(let j=0;j<12;j++){
        const v=PI/2-TAU*j/12;
        streak(shine,dial(v,1),dial(v,j%3?.83:.67),.05*power,j<12*wind?gold:color.fire,alpha,.6*alpha);
      }
      const hand=PI/2-TAU*wind;
      streak(shine,p,dial(hand,.96),.068*power,ivory,alpha,alpha);
      thread(shine,22,u=>dial(hand+u*PI*1.41,.96),u=>.039*power*(1-u),gold,alpha);
    }else{
      for(const sign of [-1,1]){
        const path=u=>{
          const v=(wind+release)*3.7+PI*u,r=power*sign*(1.05-.82*wind+.93*release);
          return add(add(p,frame.right,r*cos(v)),frame.top,.84*r*sin(v));
        };
        thread(solid,16,path,u=>.135*power*sin(u*PI),0x8436cb,opacity);
        thread(shine,16,path,u=>.046*power*sin(u*PI),0xffa6fc,opacity);
      }
    }
    light(glow,p,1.28*power,color.edge,opacity*.68);
    flare(p,(.12+.436*wind+.28*release)*power,color.fire,opacity*.89,.27);
    if(age>0)spray(p,19,age,.22,power,.84,color.fire,d);
    bounce(p,color.edge,opacity*power*2.7);
  }

  function guildSwing(m,pose,wind,age,alpha){
    const court=m.site.skin==="guard",size=m.site.size,heavy=m.action.name==="Ground_Slam";
    const {trace,samples}=pose,head=samples[0],off=samples[1];
    const ink=court?0x104b74:0x56164b,tint=court?0x39caff:0xb538eb;
    const hot=court?0xffdf81:0xff9c47,core=court?0xd1ffff:0xffbded;
    const power=alpha*(heavy?1:.77),pop=age>=0?fade(age,.022,.14):0;
    const point=add(head,frame.eye,(court?.045:.285)*size);
    light(glow,point,(.36+.34*wind+.24*pop)*size,tint,power*.85);
    flare(point,(.094+.144*wind+.225*pop)*size,core,power,.32);
    if(court&&heavy){
      const boss=add(off,frame.eye,.045*size);
      flare(boss,(.088+.192*wind)*size,hot,power*(1-pop),.09);
    }
    if(trace.length<2)return;
    // Catch the approach as well as contact. Let the glint die away
    // before the guard draws the blade back across the same line.
    const stroke=heavy?smooth((age+.169)/.056)*fade(age,.018,.17):
      smooth((age+(court?.131:.119))/.087)*fade(age,.018,court?.122:.157);
    if(!stroke)return;
    const first=trace[0].t,span=pose.t-first;
    if(span<=0)return;
    // Sweep between timed grip and tip samples. Restore the radius through
    // sparse samples so the ribbon follows the arc even at a low frame rate.
    const sample=(u,offset=1)=>{
      const at=first+span*u;
      let i=1;
      while(i<trace.length-1&&trace[i].t<at)i++;
      const a=trace[i-1],b=trace[i],f=sat((at-a.t)/max(.00001,b.t-a.t));
      const grip=blend(a.grip,b.grip,f),axis=unit(sub(blend(a.p,b.p,f),grip));
      return add(grip,axis,hypot(...sub(a.p,a.grip))*offset);
    };
    const force=power*stroke;
    const sweep=u=>sample(u);
    strip(solid,18,0,age,u=>[sweep(u),sample(u,court?.28:.57),tint,force*u*.78,ink,0]);
    thread(shine,18,sweep,u=>size*(court?.045:.071)*u,core,force);
    thread(shine,15,u=>sample(u,court?.83:1.19),u=>size*.026*u,hot,force*.86);
    if(!court)thread(mist,16,sweep,u=>size*.174*u,ink,force*.72,7,pose.t);
    for(let j=0;j<6;j++){
      const u=.17+rng(j+5)*.72;
      const p=add(sample(u,.8+.39*rng(j)),up,(rng(j+12)-.5)*.34*size);
      streak(shine,p,add(p,up,.12*size),.028*size,j%2?hot:core,force);
    }
    if(age>0)spray(head,court?8:14,age,.178,size*.8,.52,hot);
  }
  function guildMelee(m,pose,d,side,wind,age,alpha){
    if(m.site.skin==="guard"||m.site.skin==="thug")return guildSwing(m,pose,wind,age,alpha);
    const size=m.site.size,hound=m.site.skin==="hound";
    const tint=hound?0xc94bff:0xff9d36,core=hound?0xe0c1ff:0xffdf88;
    const width=size*.88,f=out((age+.069)/.144);
    const force=alpha*fade(age,.048,.178);
    const {trace,samples}=pose;
    for(let j=1;j<trace.length;j++){
      const tail=trace[j-1],head=trace[j];
      const gain=force*fade(pose.t-head.t,.023,.123);
      const from=add(tail.p,frame.eye,.062*size),to=add(head.p,frame.eye,.062*size);
      streak(solid,to,from,.126*width,tint,.78*gain,.49*gain);
      streak(shine,to,from,.047*width,core,gain,.83*gain);
    }
    const p=add(samples[0],frame.eye,.17*size);
    const pop=age>=0?fade(age,.017,.101):0;
    light(glow,p,width*(.41+wind*.26+.23*pop),tint,force);
    flare(p,width*(.075+.208*wind+.163*pop),core,force,.62);
    if(!f||!force)return;
    for(const sign of [-1,1]){
      const arc=u=>{
        const v=u*f,bend=sin(v*PI);
        const h=hound?sign*(.49-.47*v):.46-.51*v+sign*.142;
        return add(add(add(p,d,v*(hound?1.11:1.08)),side,hound?sign*.31*bend:.57-1.07*v),up,h);
      };
      thread(solid,14,arc,u=>width*.141*sin(PI*u),tint,.84*force);
      thread(shine,14,arc,u=>width*.055*sin(PI*u),core,force);
      if(age>0)spray(arc(.82),6,age,.17,.84,.51,core,d,.69);
    }
  }

  function enemyCast(m,t){
    const a=m.action;
    if(!a||m.dead||m.broken>0||!m.site.ranged)return;
    const heavy=a.name==="Barrage";
    if(!heavy&&a.name!=="Spit")return;
    const age=t-a.at-a.duration;
    if(age< -a.duration||age>.235)return;
    const kind=sourceKind(m.site),color=salvos[kind]||shoal;
    const d=[sin(m.dir),0,cos(m.dir)],size=m.site.size;
    const power=heavy?1.22:.83;
    const wind=sat(1+age/a.duration),release=out(age/.21);
    const lift=kind==="warden"?.093*sin((t+(m.phase||0))*2.14)+.28*smooth(wind/.79)*(1-release):0;
    const p=add(pos(m,size*(color.height+lift)),d,size*color.reach);
    const strength=power*smooth(wind)*fade(age,.015,.2);
    const center=add(p,frame.eye,.16);
    light(glow,center,1.18*power,color.edge,strength);
    flare(center,(.21+.39*wind+.54*release)*power,color.fire,strength,.27);
    const radius=(.86-.64*wind+release*.94)*power;
    if(heavy&&m.site.isBoss)bossCast(kind,center,d,size,color,wind,release,strength);
    else for(let j=0;j<3;j++){
      const curl=u=>{
        const v=j*TAU/3+wind*2.2+release*.64+u*1.45;
        return add(add(center,frame.right,cos(v)*radius),frame.top,sin(v)*radius*.81);
      };
      thread(solid,8,curl,u=>.054*sin(PI*u),color.ink,strength*.86);
      thread(shine,8,curl,u=>.034*sin(PI*u),color.fire,strength);
    }
    if(age>0)spray(p,heavy?18:9,age,.23,power,.62,color.fire,d,.77);
  }

  function enemy(q,d,kind,homing,t,length){
    const color=salvos[kind]||shoal;
    const {eye}=frame,across=unit(cross(eye,d)),along=unit(cross(across,eye));
    const size=homing?1.08:.94;
    const at=(x,y)=>add(add(q,along,x*size),across,y*size);
    const phase=t*13+d[0]*3+d[2]*2;
    // A shadowed keel and split, curling tips keep the leading edge
    // legible against both pale sand and dark water.
    const wake=u=>add(add(q,d,-length*u),across,.101*u*sin(phase-5*u));
    thread(mist,9,wake,u=>.37*(1-u*u),color.ink,.92,7,t);
    thread(solid,10,wake,u=>.205*(1-u),color.edge,.89);
    for(const sign of [-1,1]){
      const path=u=>add(wake(u),across,sign*(.19+.075*cos(phase-7*u))*(1-u*.77));
      thread(shine,10,path,u=>.045*(1-u),color.fire,.88);
      const f=(t*3.3+sign*.28+d[0]+2)%1;
      const spark=add(path(f),across,sign*.16*f);
      streak(shine,spark,add(spark,d,-.18),.038,ivory,1-f);
    }
    const city=kind==="rift"||kind==="clock";
    light(glow,q,(city?.796:.93)*size,color.edge,city?.59:.82);
    if(kind==="rift"){
      const point=at(.52,0),heel=at(-.41,0);
      for(const sign of [-1,1]){
        const ridge=at(-.07,.222*sign),spur=at(-.51,.345*sign);
        solid.face(point,ridge,heel,ivory,1,sign<0?0x6336be:color.edge,color.ink);
        solid.face(ridge,heel,spur,0xc385ff,1,color.ink,color.edge);
        streak(shine,point,ridge,.066,0xacebff,1,.34);
        const barb=u=>at(-.13-.59*u,sign*(.185+.14*sin(u*2.7)+.075*u));
        thread(shine,6,barb,u=>.05*(1-u),0xfa87ff,.95);
      }
      streak(shine,point,heel,.093,color.fire,1,.24);
    }else if(kind==="clock"){
      // An escapement: the hand leads, two broken gilt crescents trail the pivot.
      const needle=at(.59,0),pivot=at(-.105,0);
      for(const sign of [-1,1]){
        const flank=at(.166,sign*.124);
        solid.face(needle,flank,pivot,ivory,1,sign<0?0xa74019:gold,color.edge);
        const bow=u=>at(.276*cos(.42+u*2.59)-.105,sign*.276*sin(.42+u*2.59));
        thread(solid,9,bow,.075,color.ink,1,0);
        thread(shine,9,bow,u=>.064-.042*u,0xffd266,1);
        streak(shine,flank,needle,.067,0xffe18c,1);
      }
      light(shine,pivot,.248,0x23fbff,.77);
    }else if(kind==="warden"){
      // Four points of lantern glass around a white-hot spark.
      const star=(a,r)=>at(cos(a)*r,sin(a)*r);
      for(let j=0;j<4;j++){
        const a=phase*.26+j*PI*.5,tip=star(a,j%2?.36:.49);
        const l=star(a-.78,.144),r=star(a+.78,.144);
        solid.face(l,tip,r,color.ink,1,0xa04693,color.edge);
        solid.face(l,r,q,color.edge,1,color.fire,ivory);
        streak(shine,q,tip,.092,0xffd9ff,1);
      }
    }else if(kind==="keeper"){
      const nose=at(.42,0);
      for(const sign of [-1,1]){
        const shoulder=at(.022,sign*.249),tail=at(-.43,sign*.108);
        solid.face(nose,shoulder,tail,ivory,1,color.edge,color.ink);
        solid.face(nose,tail,q,color.fire,1,color.ink,color.fire);
        streak(shine,nose,shoulder,.085,color.fire,1);
        const wave=u=>at(.048-.39*u,sign*(.309-.27*u*u));
        thread(shine,7,wave,u=>.063*sin(u*PI),color.fire,1);
      }
    }else if(kind==="skipper"){
      for(const sign of [-1,1]){
        const fin=u=>at(.4-.96*u,sign*(.52*u-.067*sin(PI*u)));
        strip(solid,9,0,t,u=>[fin(u),at(.36-1.14*u,sign*(.51*u-.31*sin(PI*u))),color.edge,1,color.ink,1]);
        thread(shine,9,fin,u=>.075*(1-u*u),color.fire,1);
      }
    }else if(kind==="snail"){
      // A hollow, spinning whorl like the shell that cast it.
      const spiral=u=>{
        const a=TAU*1.53*u-phase*.65,r=.058+.274*u;
        return at(cos(a)*r,sin(a)*r);
      };
      thread(solid,23,spiral,u=>.19-.12*u,color.ink,1,0);
      thread(solid,23,spiral,u=>.127-.09*u,color.edge,1,0);
      thread(shine,23,spiral,u=>.083-.062*u,color.fire,.99);
    }else{
      const wing=kind==="ray"||!kind;
      const curve=u=>{
        const f=u*2-1;
        return wing?.32-.65*f*f:.46-.75*abs(f);
      };
      const edge=u=>at(curve(u),(u*2-1)*(wing?.397:.267));
      strip(solid,12,0,t,u=>[edge(u),at(curve(u)-.42*sin(PI*u),(u*2-1)*(wing?.397:.267)),
        color.edge,1,color.ink,1]);
      thread(solid,12,edge,u=>.082*sin(PI*u),color.ink,1,0);
      thread(shine,12,edge,u=>.045*sin(PI*u),color.fire,1);
    }
    const heart=add(q,eye,.035);
    light(shine,heart,city?.246:.35,color.fire,city?.65:.89);
    streak(shine,heart,at(-.64,0),city?.085:.12,ivory,city?.8:.94);
    if(homing)flare(heart,.39,ivory,.94,phase*.24);
  }

  function enemyHit(e){
    const k=e.t/e.life,guard=e.barrier;
    const amber=guard&&(knibbs||ric);
    const edge=amber?0xffc84a:guard?0x65dfff:0xff542d;
    const core=amber?0xfff3be:guard?0xc0ffff:0xffcc76;
    const p=add(pos(e,1.11),frame.eye,.57);
    const f=out(k*1.58),a=fade(k,.13,.82);
    const r=(guard?1.08:.78)*(.22+f);
    for(let j=0;j<4;j++){
      const arc=u=>{
        const v=j*PI*.5+.36*f+u*(guard?1.49:1.07);
        return add(add(p,frame.right,cos(v)*r),frame.top,sin(v)*r*.83);
      };
      thread(solid,9,arc,u=>.115*(1-u)*a,amber?0x572409:guard?0x18395c:0x751528,.94*a);
      thread(shine,9,arc,u=>.061*(1-u),core,a);
    }
    flare(p,1.11*(1-k),core,fade(k,.018,.44),-.47);
    light(glow,p,1.52,edge,.82*a);
    spray(p,guard?22:16,e.t,e.life,1.63,1.02,edge,null,.82);
  }

  // Each drop owns one receipt, but travels as two to four clustered sparks.
  // Recompute the tail from the same current destination to support dodging.
  function essence(drop,player,c){
    const split=.12,n=2+Math.floor(3*rng(drop.sx*3.71+drop.sz)),age=drop.age;
    const from=pos({x:drop.sx,z:drop.sz},.65);
    const chest=add(pos(player,1.31),frame.eye,.48);
    for(let j=0;j<n;j++){
      const d=radial(j*TAU/n+drop.sx),spread=.61+.62*rng(j+drop.sz);
      const at=t=>{
        const u=sat((t-split)/(drop.life-split)),b=out(t/split)*(1-u*u);
        const h=(.47+.69*rng(j+drop.sx))*b+.91*sin(PI*u);
        return add(add(blend(from,chest,u*u),d,spread*b),up,h);
      };
      const q=at(age),r=.142+.056*sin(age*9+j*3);
      const trail=u=>at(max(0,age-u*.092));
      thread(glow,9,trail,u=>.212*(1-u),c,.73);
      thread(shine,9,trail,u=>.059*(1-u),c,.96);
      light(mist,q,r*1.91,c,.94);
      light(glow,q,r*4.43,c,.92);
      light(shine,q,r*1.39,ivory,.97);
      flare(q,r*1.81,c,.89,j-age*3);
    }
  }
  function gain(e){
    const c=RGB(e.color||"#ffdc71"),a=1-e.t/e.life,p=add(pos(e,1.31),frame.eye,.52);
    light(glow,p,1.24,c,.81*a);
    flare(p,.73,c,a,.18);
  }

  // Spell gestures leave short traces from the actual FK/IK hand samples.
  // This pass adds no projectiles, target searches or combat timers.
  function barrier(s){
    const p=s.player;
    if(!(p?.barrierTime>0))return;
    const a=sat(p.barrierTime*3.18),t=s.time,c=ric?0xffe28a:gold,at=pos(p,.06);
    const blade=p.barrierBlade;
    if(ric&&blade?.base&&blade.tip){
      const edge=u=>blend(blade.base,blade.tip,u);
      thread(glow,11,edge,.17,0xffbd38,.62*a);
      thread(shine,11,edge,.052,ivory,.88*a);
      flare(edge(.84+.16*sin(6*t)),.26,0xffe28a,.76*a,t);
    }
    if(knibbs){
      dial(at,1.18,t*1.6,a*.72,12);
    }
    for(let j=0;j<(ric?9:5);j++){
      const k=(rng(j)+t*(.77+.41*rng(j+3)))%1;
      const yaw=j*2.4-2.83*t;
      const q=add(add(at,radial(yaw),.52+.17*rng(j+14)),up,.18+.78*k);
      const f=sin(PI*k)*a;
      streak(shine,q,add(add(q,radial(yaw+PI*.5),.095),up,-.16),.033,c,f);
      if(ric)flare(q,.089+.052*rng(j),ivory,f,t+j);
    }
  }
  function handLight(s){
    const g=s.player?.gesture,last=g?.trace?.at(-1),cue=g?.cue;
    if(!cue||s.aim||g.spell==null)return;
    const t=s.time-g.at,i=g.spell,dir=[sin(g.yaw),0,cos(g.yaw)];
    const release=cue.releaseAt??cue.launchDelay??cue.sk?.delay??.12;
    const tip=cue.gatherPoint||g.hand||cue.hand||last?.tip||last?.right;
    if(t<0||t>max(.38,release+.16))return;
    const c=tint(i),k=sat(t/max(.001,release));
    if(ric&&i===6&&t<cue.sk.delay){
      const at=cue.origin||tip||pos(s.player,1.36);
      const f=sat((t-min(.105,release))/(max(.11,cue.sk.delay)-min(.105,release)));
      const centre=blend(at,groundAt([cue.X,0,cue.Z],1.24),f);
      const w=.18+.83*out(k)+3.37*f*f;
      models?.put("wheel",centre,w,w,w,t*16,-.42-1.1*f,0,t,.47);
      if(f>0)thread(shine,14,u=>blend(at,centre,u),u=>.128*u,gold,.69*fade(f,.56,1));
    }
    if(!tip)return;
    gatherAt(tip,dir,k,c,!ric&&i===6?1.73:.94);
    if(ric&&i===3){
      const trail=cue.trace||g.trace;
      if(!trail||trail.length<2||!last?.tip||!last.base)return;
      const f=out(t*14)*fade(t,release+.052,release+.19);
      const path=(u,s)=>{
        const n=u*(trail.length-1),j=min(trail.length-2,Math.floor(n)),a=trail[j],b=trail[j+1];
        return blend(blend(a.base||a.right,a.tip||a.right,s),blend(b.base||b.right,b.tip||b.right,s),n-j);
      };
      strip(solid,24,0,t,u=>[path(u,1),path(u,.43),ivory,f*u,c,.025]);
      thread(shine,24,u=>path(u,1),u=>.072*u,c,f);
    }
    if(t>release+.12)return;
    if(ric&&(i===4||i===7)){
      const v=unit(cross(dir,up)),theta=6*t,r=.097+.23*k;
      const ring=u=>add(add(tip,v,cos(theta+TAU*u)*r),up,sin(theta+TAU*u)*r);
      const a=out(k*2.3)*fade(t,release,release+.12);
      thread(shine,24,ring,.023,c,a);
      for(let j=0;j<4;j++)streak(shine,ring(j*.25),ring(j*.25+.25),.021,gold,.76*a);
    }
  }
  const sources=new Map();
  function field(s){
    const t=s.time;
    sources.clear();
    landings.length=0;
    if(haart)haart.field(s);
    else if(hero){handLight(s);barrier(s);}
    for(const m of s.mobs||[]){
      if(s.shots?.length&&m.site.ranged)sources.set(m.site.id,m.site);
      if(m.site.wild)globalThis.drawWildCast(api,m,t);
      else if(m.site.skin)guildCast(m,t);
      else enemyCast(m,t);
      if(ric&&m.rooted>0&&!m.dead)bind(m,t);
      if(knibbs&&m.weakMarkUntil>t&&!m.dead&&!m.site.resource){
        const mr=min(1.5,m.site.size||1),mp=pos(m,.18),ma=min(1,(m.weakMarkUntil-t)*2);
        dial(mp,.88*mr,-t*2.4,ma*.78,8);
      }
    }
    for(const o of s.shots||[]){
      const d=unit([o.dx,0,o.dz]);
      const source=sources.get(o.from);
      const kind=source&&sourceKind(source),style=salvos[kind]||shoal;
      const age=o.life==null?.2:(o.homing?4:1.5)-o.life;
      const h=.86+(style.height*(source?.size||1)-.86)*fade(age,0,.16);
      enemy(pos(o,h),d,kind,o.homing,t,min(1.79,max(0,age)*(o.speed??hypot(o.dx,o.dz))));
    }
    for(const drop of s.drops||[]){
      if(drop.kind)continue;
      const c=RGB(Coast.resources[drop.loot].color),a=t-drop.spawnAt;
      if(drop.life>.12&&s.player){essence(drop,s.player,c);continue;}
      const h=.84+.2*sin(t*6)+.6*sin(PI*sat(a/.29));
      const q=pos(drop,h),tip=add(q,up,.39),b=add(q,up,-.37);
      light(glow,q,1.02,c,.81);
      for(let j=0;j<6;j++){
        const v=add(q,radial(t*2.7+j*PI/3),.29);
        const w=add(q,radial(t*2.7+(j+1)*PI/3),.29);
        solid.face(v,tip,w,c,1,ivory,j%2?c:0xd18754);
        solid.face(v,b,w,c,1,0x184141,j%2?c:ivory);
        streak(shine,v,tip,.027,ivory,.88);
      }
      const hoop=arc(q,.48,t*3,TAU,.16);
      thread(shine,32,hoop,()=>.036,c,.89);flare(tip,.39,ivory,.84,t*3);
      for(let j=0;j<4;j++){
        const v=add(q,radial(t*4+j*1.57),.31);
        streak(shine,v,add(v,up,1.63),.075,c,.55);
      }
    }
  }
  const handlers={pulse,refraction,wandArc,blade,spear,contact,vortex,fan,meteor,blast,burn,residue,thorns:spines,shatter:spines,evade,
    break:scatter,ward,gain,wound:enemyHit,release:scatter,ring:scatter,
    bolt(e){
      const p=pos(e,.57),q=groundAt([e.X,0,e.Z],.41),d=sub(q,p);
      const f=sat(e.t/e.life);
      enemy(blend(p,q,f),unit(d),"ray",false,e.t,min(1.79,hypot(...d)*f));
    }};
  return {draw(e){handlers[e.kind]?.(e);},field,intercept:haart?.draw,ric,tint,charm,seal,compression,piercingRound,piercingImpact,heavyShot,heavyImpact};
}
