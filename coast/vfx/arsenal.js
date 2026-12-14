"use strict";

// Curves use metres in a right-handed world. All attacks share the same
// streaming vertex buffers, depth testing and simulation timeline.
function makeCombatArt(api){
  const {floor,mist,glow,solid,shine,groundAt,plane,sprite,strip,thread,streak,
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
    const trace=e.trail;
    if(!trace?.length)return;
    const now=e.at+e.t,tip=trace.at(-1).tip,alpha=fade(e.t,.042,.197);
    const pigment=e.side>0?0xf8ad54:0xffdb93;
    if(!alpha)return;
    if(trace.length<2){
      streak(shine,tip,trace[0].base,.082,ivory,alpha);
      return;
    }
    const first=max(trace[0].t,now-.137),last=trace.at(-1).t;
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
    strip(solid,38,0,e.t,u=>[sweep(u),sample(u,1-.57*taper(u)),
      0xffe4a4,alpha*taper(u)*.79,0xd9742f,.01]);
    thread(glow,38,u=>sample(u,.91),u=>.25*taper(u),pigment,.44*alpha);
    thread(shine,38,sweep,u=>.067*taper(u),ivory,alpha);
    thread(shine,34,u=>sample(u,1.08-.085*u),u=>.017*taper(u),pigment,.8*alpha);
    for(let j=0;j<9;j++){
      const v=rng(5*j),p=add(sample(v,.82+.23*rng(8+j)),up,.28*(rng(j+2)-.45));
      streak(shine,p,add(p,up,.14+.11*rng(j+7)),.025,gold,alpha);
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
  // Only a short wake travels with the star. Its source is captured in
  // world space at the gem when the crossing wrist reaches its release key.
  function pulse(e){
    const {eye,top,right}=frame,t=e.t,D=e.duration,tip=pos({x:e.X,z:e.Z},e.y);
    const source=e.origin||add(pos(e,1.62),heading(e),1.4);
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
    if(e.gather){
      if(!e.origin)return;
      const {right,top}=frame,p=e.origin,u=sat(e.t/e.life),a=out(u*2);
      const point=(v,r)=>add(add(p,right,cos(v)*r),top,sin(v)*r);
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
  function contact(e){
    const {eye,right,top}=frame;
    const t=e.t,dir=heading(e),l=side(e),i=e.i,slash=i===2||i===5||i===4;
    const melee=e.melee,thrust=melee==="spear";
    const tint=e.superCrit?0xff9625:thrust?0x65ebf0:colors[i]||gold;
    const weight=min(1.35,e.weight),s=min(1.54,sqrt(e.scale))*(.63+.62*weight)*(melee?(e.shatter?1.08:e.crit?.86:.61):1);
    const c=pos(e,e.y),p=melee?add(c,eye,.57*e.scale):add(add(c,dir,-.18*e.scale),eye,.76*e.scale);
    const hot=fade(t,.025,melee?.087:.126),cool=fade(t,.053,melee?.18:.298),pop=out(t/.104);
    const dark=slash?0x073c39:i===1?0x103783:0x873212;
    const axis=unit(add(dir,eye,-(eye[0]*dir[0]+eye[2]*dir[2])));
    const normal=unit(cross(axis,eye));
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
      thread(solid,17,mark,u=>.128*s*sin(PI*u),thrust?0x1a505d:0x88462a,.89*cool);
      thread(shine,17,mark,u=>.065*s*sin(PI*u),ivory,hot);
      for(let j=0;j<9;j++){
        const d=unit(add(tangent,l,(rng(j+73)-.5)*1.68)),u=out(t/(.114+.119*rng(j)));
        const tip=add(add(p,d,s*(.45+1.66*rng(j+15))*(.29+u)),up,u*(.36-u*.62));
        streak(shine,tip,add(tip,d,-s*(.14+.48*rng(j+2))),.033*s,tint,cool);
      }
    }
    const star=melee?4:slash?5:i===1?8:7;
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
    flare(p,(.43+.67*hot)*s,ivory,cool,.31*e.side);
    if(i===1){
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

  // S04. Inward current under the feet, an empty eye and three separated
  // spirals. Screen-facing edges do not rotate with the camera.
  function vortex(e){
    const t=e.t,c=pos(e,.22),k=t/e.life;
    const a=out(t/.23)*fade(k,.82,1),r=e.radius*(.77+.23*a);
    decal(floor,c,r*1.05,0,0xffffff,.82*a,12,t,0,10);
    light(glow,c,1.25,0x54efff,.55*a);
    bounce(add(c,up,1.24),0x37bfff,8*a);
    for(let j=0;j<4;j++){
      const path=(u,h=0)=>{
        const q=u*5.25+j*PI*.5-t*4.75, d=(.13+.85*u)*r;
        return add(add(c,radial(q),d),up,.13+(.35+.29*(j%2))*u+(.54+h)*sin(PI*u)+.2*sin(1.9*q+t));
      };
      strip(mist,40,7,t+j,u=>[path(u,-.12),path(u,.59),j%2?0x3ebcee:0x82ffe7,.77*a]);
      thread(solid,38,u=>path(u),u=>.068*sin(PI*u),0x0d86b9,a);
      thread(shine,38,u=>path(u),u=>(.021+.053*u)*sin(PI*u),j%2?blue:0xb8ffec,a);
      thread(shine,35,u=>path(u,.24),u=>.023*sin(PI*u),ivory,a*.71);
      for(let l=0;l<3;l++)flare(path(.2+.32*l),.25,0x99ffff,a,j);
    }
    for(let j=0;j<52;j++){
      const u=(rng(j+4)+t*(.68+.4*rng(j+15)))%1;
      const q=j*2.4-u*5.4-t*1.68,dir=radial(q);
      const d=r*(1-.93*u),height=.25+1.5*u*u+.27*sin(u*PI+j);
      const v=add(add(c,dir,d),up,height),f=radial(q-PI/2);
      const power=sin(PI*u)*a;
      if(j%3===0)crystal(v,add(v,f,-.42*power),.068*power,q,power);
      else if(j%3===1)leaf(v,f,.139*power,q*3,power,j);
      else streak(shine,v,add(v,f,-.82),.066,ivory,power);
    }
    for(let j=0;j<3;j++){
      const path=arc(c,r*.96,-t*3.7+j*2.094,1.71,.16);
      thread(shine,23,path,u=>.061*sin(PI*u),0x68e8ff,a);
    }
  }
  // S05. A sweeping fan has an immediate pressure front across the cone,
  // then a lower roll of fire catches up and disintegrates at the tips.
  function fan(e){
    const t=e.t,f=heading(e),l=side(e),r=e.sk.range,k=sat(t/e.life);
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
  function meteor(e){
    if(e.t<e.delay)return;
    const k=sat((e.t-e.delay)/(e.life-e.delay)),q=1-k*k;
    const s=e.small?.56:1.09,dir=radial(2.4*e.index-.55),dest=pos(e,.3);
    const axis=unit(add(mul(up,9.2),dir,-3.4));
    const center=add(dest,axis,10.25*q);
    const a=out(k*6);
    decal(floor,dest,s*1.83,0,0xff600b,.86*a,6,k,.06,6);
    light(glow,center,3.4*s,0xff4505,.9*a);
    bounce(center,0xff4412,29*s*a);
    for(let j=0;j<5;j++){
      const theta=TAU*j/5+k*3;
      const v=radial(theta),d=add(center,v,s*.45);
      const path=(u,w)=>add(add(d,axis,u*(4.41+s*2)),frame.right,w*s*(1.14-u*.79));
      strip(mist,22,5,k+j,u=>[path(u,-1),path(u,1),ivory,.9*a]);
      thread(shine,22,u=>path(u,.4),u=>.14*s*(1-u),j%2?0xff6807:gold,a);
    }
    for(let j=0;j<13;j++){
      const v=add(add(center,axis,s*rng(j)*3.04),radial(j*2.4+k*3),s*.68);
      const w=(.53+rng(j+1)*.53)*s;
      sprite(solid,v,w,w*1.17,j,ivory,.95*a,3,.085+.5*rng(j),-.086);
    }
    // The dark crust breaks up the bright fire envelope, rotating lava
    // channels come from the continuous flow texture rather than particles.
    sprite(solid,add(center,frame.eye,.49*s),s,s,k*4.3,ivory,a,13,k,0);
    for(let j=0;j<14;j++){
      const v=add(add(center,axis,rng(j+9)*4.9),radial(j*2.4+k),s*(1.28+rng(j+3)));
      streak(shine,v,add(v,axis,.49+rng(j+13)),.052,0xffae38,a);
    }
  }
  function blast(e){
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
      sprite(solid,rock,width,width*.88,j+k*6,ivory,fade(k,.69,1),13,k,0);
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
    if(e.kind==="ring"&&(e.color==="#ff8362"||e.color==="#ff8d48"))return groundStrike(e);
    const t=e.t,k=t/e.life,c=RGB(e.color||(e.kind==="block"?"#7af1ff":"#ff4e23")),r=e.radius||1.6;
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
  const salvos={ray:shoal,snail:pearl,brute:bell,keeper:bell,warden:dusk,skipper:sail};
  const sourceKind=site=>site.isBoss?site.type:site.kind;

  // Contact is already resolved. Follow the exact footprint left by the warning.
  function groundStrike(e){
    const p=pos(e,.09),r=e.radius,k=e.t/e.life,force=fade(k,.16,.95);
    const crest=out(k*1.57),edge=RGB(e.color);
    decal(floor,p,r,.32,0x8d2d26,force*.94,4,e.t,1-k,8);
    for(let j=0;j<9;j++){
      const angle=j*TAU/9,tip=radial(angle);
      const wave=u=>groundAt(add(p,radial(angle+u*.675),r*(.94+.06*sin(PI*u))*crest),.07+.18*sin(k*PI)*sin(u*PI));
      thread(solid,8,wave,u=>.21*force*sin(PI*u),edge,force);
      thread(shine,8,wave,u=>.086*force*sin(PI*u),0xffda83,force);
      const spark=add(add(p,tip,r*(.4+.53*rng(j))*crest),up,sin(PI*k)*(.34+.67*rng(j+7)));
      streak(shine,spark,add(spark,tip,-.38*force),.069,0xffc26a,force);
    }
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
    light(glow,q,.93*size,color.edge,.82);
    if(kind==="warden"){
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
    light(shine,heart,.35,color.fire,.89);
    streak(shine,heart,at(-.64,0),.12,ivory,.94);
    if(homing)flare(heart,.39,ivory,.94,phase*.24);
  }

  function enemyHit(e){
    const k=e.t/e.life,guard=e.kind==="block";
    const edge=guard?0x65dfff:0xff542d,core=guard?0xc0ffff:0xffcc76;
    const p=add(pos(e,1.11),frame.eye,.57);
    const f=out(k*1.58),a=fade(k,.13,.82);
    const r=(guard?1.08:.78)*(.22+f);
    for(let j=0;j<4;j++){
      const arc=u=>{
        const v=j*PI*.5+.36*f+u*(guard?1.49:1.07);
        return add(add(p,frame.right,cos(v)*r),frame.top,sin(v)*r*.83);
      };
      thread(solid,9,arc,u=>.115*(1-u)*a,guard?0x18395c:0x751528,.94*a);
      thread(shine,9,arc,u=>.061*(1-u),core,a);
    }
    flare(p,1.11*(1-k),core,fade(k,.018,.44),-.47);
    light(glow,p,1.52,edge,.82*a);
    spray(p,guard?22:16,e.t,e.life,1.63,1.02,edge,null,.82);
  }

  const sources=new Map();
  function field(s){
    const t=s.time;
    sources.clear();
    for(const m of s.mobs||[]){
      if(s.shots?.length&&m.site.ranged)sources.set(m.site.id,m.site);
      enemyCast(m,t);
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
      const c=RGB(Coast.resources[drop.loot].color),a=t-drop.spawnAt;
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
  const handlers={pulse,wandArc,blade,spear,contact,vortex,fan,meteor,blast,burn,thorns:spines,shatter:spines,evade,
    break:scatter,ward:scatter,block:enemyHit,wound:enemyHit,release:scatter,ring:scatter,
    bolt(e){
      const p=pos(e,.57),q=groundAt([e.X,0,e.Z],.41),d=sub(q,p);
      const f=sat(e.t/e.life);
      enemy(blend(p,q,f),unit(d),"ray",false,e.t,min(1.79,hypot(...d)*f));
    }};
  return {draw(e){handlers[e.kind]?.(e);},field};
}
