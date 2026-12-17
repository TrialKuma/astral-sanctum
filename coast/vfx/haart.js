"use strict";

// The ribbons, book leaves and sockets share the simulation clock. Each flight
// owns its release position; moving, dodging or casting again cannot drag it.
function makeHaartArt(api){
  const {floor,mist,glow,solid,shine,models,frame,groundAt,thread,strip,streak,sprite,
    light,flare,spray,decal,bounce,add,sub,mul,blend,cross,unit,radial,up,
    heading,rng,smooth,out,sat,fade}=api;
  const {PI,sin,cos,min,max,hypot,sqrt,atan2}=Math,turn=PI*2;
  const brass=0xffc458,ivory=0xfff6d5,lapis=0x42e9ff,silk=0xff5bd8,
    honey=0xffae36,mint=0x72ffd3,amethyst=0xcd85ff;
  const palette={1:silk,3:honey,4:mint,7:amethyst};
  const tint=i=>palette[i];
  const at=(e,h=.15)=>groundAt([e.x,0,e.z],h);
  const polar=(p,a,r,h=0)=>add(add(p,radial(a),r),up,h);
  const edge=(p,r,a,h=.16)=>groundAt(add(p,radial(a),r),h);
  const grimoire=(e,h=1.42)=>e.origin||e.hand||add(at(e,h),heading(e),.7);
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
  function gather(p,t,k,c){
    if(!p||k<=0)return;
    const a=rise(k,.46),s=.63-.42*k;
    for(let i=0;i<3;i++){
      const f=u=>add(add(p,frame.right,s*cos(i*turn/3+u*1.97-t*7)*u),
        frame.top,s*sin(i*turn/3+u*1.97-t*7)*u);
      thread(shine,12,f,.033,i===1?brass:c,u=>a*(1-u));
    }
    pointOfLight(p,c,.78*a,.18+.23*k,t);
    bounce(p,c,2.2*a);
  }

  // HW1. A bright needle draws a gold hairline from the spine of the book.
  // Its cyan helix stays behind the tip and contracts back into the line.
  function stitch(e){
    const t=e.t,D=max(.001,e.duration),k=sat(t/D),a=fade(t,D,D+.096);
    if(!a)return;
    const from=grimoire(e),to=groundAt([e.X,0,e.Z],e.y??1);
    const axis=unit(sub(to,from)),n=unit(cross(frame.eye,axis)),l=cross(n,axis);
    const head=blend(from,to,k),tail=blend(from,to,sat((t-.142)/D));
    const strand=u=>blend(tail,head,u);
    if(t<D+.052){
      thread(solid,14,strand,.054,0xd57b21,u=>a*u);
      thread(shine,14,strand,.073,brass,u=>a*sqrt(u));
      thread(shine,14,strand,.028,ivory,u=>a*u);
      const twist=u=>{
        const q=8*u-18*t,w=.13*arch(u)*a;
        return add(add(strand(u),n,w*cos(q)),l,w*sin(q));
      };
      thread(shine,19,twist,u=>.035*arch(u),lapis,a);
      streak(shine,head,add(head,axis,-min(.8,hypot(...sub(head,from)))),.107,lapis,a);
    }
    pointOfLight(from,brass,fade(t,0,.086),.52,t*4);
    pointOfLight(head,lapis,a,.56,t*3);
    bounce(head,lapis,2*a);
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

  // H01 launches three times. Each launch supplies exactly one thread.
  function mindThread(e){
    const t=e.t-e.launchDelay;
    if(t<0)return;
    const D=e.range/e.speed,k=sat(t/D),a=fade(t,D+.035,D+.235);
    if(!a)return;
    const n=(e.index||0)-1,dir=heading(e),f=unit(cross(frame.eye,dir));
    const from=grimoire(e),to=groundAt(add(at(e),dir,e.range),1.08);
    const path=u=>{
      const d=u*k,rise=.13*sin(PI*d);
      const off=n*min(.41,e.width*.19)*out(d*5);
      return add(add(blend(from,to,d),f,off),up,rise);
    };
    const tip=path(1),pulse=fade(t,D-.006,D+.13);
    thread(solid,24,path,.102,0x4f145f,a*.77);
    thread(glow,24,path,.24,0xa30695,a*.46);
    thread(shine,24,path,.06,silk,a);
    thread(shine,24,path,.021,0xffddfe,a);
    streak(shine,tip,path(.73),.126,0xffa6f0,pulse);
    pointOfLight(tip,silk,pulse,.52,.52);
    pointOfLight(path(sat(.1+t*2.8)),ivory,a*.78,.24,.3);
    pointOfLight(from,silk,fade(t,0,.091),.46,.3);
    bounce(tip,silk,3.2*pulse);
  }
  function clasp(m,t){
    const s=min(1.8,m.site.size||1),a=sat(m.rooted*5),p=at(m,.35*s);
    for(let j=0;j<2;j++){
      const loop=u=>polar(p,turn*u+t*.67,s*.64,s*(.23+.36*sin(turn*u+j*PI)));
      thread(solid,22,loop,.071,0x630b66,a*.9);
      thread(shine,22,loop,.042,silk,a);
      pointOfLight(loop((t*.39)%1),silk,.84*a,.29,0);
    }
  }
  function pinch(e){
    const t=e.t,a=fade(t,.021,.25);
    if(!a)return;
    const q=at(e,e.y??.91),r=.84*(e.scale||1)*a;
    const n=unit(cross(frame.eye,heading(e)));
    for(const sign of [-1,1]){
      const b=add(q,n,r*sign);
      streak(shine,b,q,.049,0xf2baff,a);
      streak(shine,b,add(q,up,.54*r),.038,silk,a);
      streak(shine,b,add(q,up,-.54*r),.038,silk,a);
    }
  }

  // The large minerals instance the same detailed relief. Camera-facing
  // fragments catch a few last flashes of the matching mineral texture.
  function chips(p,t,count,r,night){
    if(t<0||t>.55)return;
    for(let j=0;j<count;j++){
      const k=(t-.06*rng(j+6))/(.27+.21*rng(j+7));
      if(k<0||k>=1)continue;
      const v=j*2.4+1.1,w=(.063+.107*rng(j+4))*fade(k,.55,1);
      const q=polar(p,v,r*(.25+.77*rng(j))*out(k),(.3+rng(j+5))*4*k*(1-k));
      sprite(solid,q,w*.64,w*1.49,v+k*4,ivory,fade(k,.71,1),30,t,night?1:0);
      if(j%3===0)pointOfLight(q,night?amethyst:honey,fade(k,.27,.84),w*1.8,v);
    }
  }
  // H02. Open the foreground of the wall so the player stays readable.
  // At expiry the remnants sink into the terrain instead of vanishing.
  function curtain(e){
    const t=e.t,hit=e.sk.delay||0,p=at(e),r=e.radius;
    const a=fade(t,hit+.23,e.life),k=out(t/max(.07,hit));
    const far=atan2(-frame.eye[2],-frame.eye[0]);
    const w=r*(.24+.76*k);
    wake(p,w,honey,a,t);
    decal(mist,p,w*1.19,far,0xdd893e,.87*a,6,t,.163);
    decal(shine,p,w*1.18,far,0xffbe57,.93*fade(t,hit,hit+.28),6,t,.042);
    // Lapping shell segments bridge the separate mineral buttresses.
    // The high central crest faces away from the camera in both views.
    for(let j=-1;j<=1;j++){
      const age=t-.031*Math.abs(j),h=(2.04-.41*Math.abs(j))*out(age/.186)*a;
      if(h<.03)continue;
      const start=far-j*1.28-.72,base=u=>edge(p,1.41+.37*k,start+u*1.44,.06);
      const crest=u=>{
        const peak=.68+.32*(1-Math.abs(2*u-1));
        return polar(base(u),start+u*1.44,.25*h,peak*h);
      };
      strip(solid,18,31,t,u=>[crest(u),base(u),ivory,a]);
      thread(shine,18,crest,.041,ivory,a);
      thread(shine,18,u=>blend(crest(u),base(u),.17),.025,brass,.81*a);
    }
    for(let j=-2;j<=2;j++){
      const v=far+j*.78,q=edge(p,1.23+.28*k,v,0);
      const age=t-.025*Math.abs(j),h=(2.28-.26*Math.abs(j))*out(age/.2);
      if(h<.035||!a)continue;
      const z=add(q,up,-h*(.22+.84*(1-a))),angle=PI*.5-v;
      const release=fade(age,hit,hit+.19);
      models?.put("mineral",z,h*1.39,h,h*1.14,angle,.25+.12*k,.05*j,t,release);
      const peak=polar(z,v,h*.36,.93*h);
      pointOfLight(peak,honey,release,.64,.08*j);
      sprite(mist,q,.94,.52,v,0xffbf69,.61*a,11,t+j);
      chips(q,age-max(.074,hit-.096),5,1.38,false);
    }
    const burst=fade(t,hit,hit+.24)*k;
    if(burst){
      bounce(add(p,up,1.24),honey,13*burst);
      spray(p,26,max(0,t-max(0,hit-.17)),.49,r*.94,1.15,honey);
    }
  }
  function guarding(p,t){
    const a=sat(p.barrierTime*3.8),q=at(p,.33);
    for(let i=0;i<3;i++){
      const v=i*turn/3+t*1.25;
      const path=u=>polar(q,v+u*1.16,1.03,.16+.13*arch(u));
      thread(shine,13,path,.033,honey,u=>a*arch(u));
      pointOfLight(path(.5),brass,.65*a,.21,v);
    }
  }

  // H03. Independent bent pages fold along their spines, follow the
  // tangential current, roll, then tumble into the eye and disappear.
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
    const pulse=1-sat((t%(e.sk.interval||.4))/.165);
    const close=1-fade(t,D-min(.31,D*.27),D);
    const a=rise(t+.045,min(.18,D*.3))*fade(t,D-min(.106,D*.15),D);
    const w=r*(.72+.28*out(t/.22))*(1-.93*close);
    if(!a)return;
    decal(floor,p,w,.9,0x014334,.83*a,29,t,pulse,8);
    wake(p,w*.96,mint,.55*a,t);
    for(let j=0;j<3;j++){
      const start=turn*j/3-3.28*t;
      const path=u=>polar(p,start+4.5*u,w*(.15+.83*u),
        .23+(1-.8*close)*(.78*sin(u*2.4)+.24*sin(u*6.4+j*2.3+t*5)));
      strip(mist,36,7,t+j,u=>{
        const b=path(u),d=radial(start+4.5*u),f=arch(u);
        return [add(add(b,up,-.34),d,-.47),add(add(b,up,.59),d,.37),
          0x14b77d,a*f,mint,.78*a*f];
      });
      thread(solid,32,path,u=>.154*arch(u),0x096852,.79*a);
      thread(shine,36,path,u=>(.074+.042*pulse)*arch(u),mint,a);
      for(const sign of [-1,1]){
        const fringe=u=>add(add(path(u),up,.24*sin(5*u+t+j)),radial(start+4.5*u),
          sign*(.19+.19*sin(6*u+4*t+j)));
        thread(shine,32,fringe,u=>.043*arch(u),sign>0?ivory:mint,.66*a);
      }
    }
    for(let j=0;j<13;j++){
      const k=(t*(.73+.39*rng(j+5))+j*.618)%1;
      const v=j*2.4-turn*(k*.91+t*.32),d=w*(1-.91*k);
      const h=.43+(.75+.98*rng(j+8))*arch(k)*(1-close);
      const q=polar(p,v,d,h),dir=add(radial(v-PI*.5),up,.54*cos(PI*k)+.17*sin(v));
      const scale=(.28+.23*rng(j+12))*arch(k)**.36*(1-close);
      page(q,dir,scale,j*2.4+4.17*t,t,a*min(1,arch(k)*2.7));
    }
    pointOfLight(add(p,up,.34),mint,a*(.6+.35*pulse+.5*close),.72+close*.47,t*1.8);
    bounce(add(p,up,.75),mint,(4+6*pulse+9*close)*a);
  }

  // H04. One continuous astrolabe spans all six independent drops.
  // The meteor cue ends on the exact frame where its blast begins.
  function orbit(p,r,t,a){
    sigil(p,r,t,a);
    const theta=t*.91,cosine=cos(theta),sine=sin(theta);
    const ring=u=>{
      const phi=turn*u,x=cos(phi)*r*.78,z=sin(phi)*r*.49;
      return add(p,[x*cosine-z*sine,.54+.51*sin(phi),x*sine+z*cosine]);
    };
    thread(shine,48,ring,.031,brass,a*.8);
    pointOfLight(ring((t*.58)%1),brass,a,.47,t*.24);
    pointOfLight(add(p,up,.49),lapis,.79*a,.76,0);
    frame.darkness=max(frame.darkness,.12*a);
  }
  function drop(e,landed){
    const t=landed?e.t:e.t-(e.delay||0);
    if(t<0)return;
    const j=e.index||0,delay=e.sk.delay||.36,interval=e.sk.interval||.19;
    const final=j===(e.sk.hits||6)-1;
    const q=at(e,.1),r=e.sk.radius;
    const center=groundAt([landed?e.centerX:e.X,0,landed?e.centerZ:e.Z],.15);
    if(!landed&&!j)orbit(center,r,t,rise(t,.093));
    if(landed&&(t<interval||final)){
      orbit(center,r,delay+j*interval+t,final?fade(t,.038,e.life*.78):1);
    }
    const h=final?2.93:2.12,angle=.62+.19*sin(j*1.8),pitch=.39;
    const axis=[-sin(angle)*sin(pitch),cos(pitch),-cos(angle)*sin(pitch)];
    const k=landed?1:sat(t/delay),u=landed?sat(t/.47):0;
    const d=landed?-h*(.29*out(t/.115)+1.04*smooth(u)):8.6*(1-k*k);
    const tip=add(q,axis,d),end=add(tip,axis,h),a=fade(u,.3,1);
    // A flash value above two identifies the amethyst surface in this pool.
    if(a){
      models?.put("mineral",end,h*1.4,h,h*1.27,angle,-pitch,PI,t,2+(landed?fade(t,0,.17):k*.36));
    }
    if(!landed){
      const tail=add(end,axis,3.6);
      const trail=v=>blend(tip,tail,v);
      thread(mist,18,trail,v=>.38+.53*v,0x9624ce,.89,7,t*2);
      thread(glow,18,trail,.69,amethyst,v=>.51*(1-v));
      for(const sign of [-1,1]){
        const strand=v=>add(trail(v),frame.right,sign*.38*arch(v));
        thread(shine,16,strand,.053,amethyst,v=>1-v);
      }
      pointOfLight(tip,amethyst,1,.72,t*.64);
      wake(q,.42+.75*(1-k),amethyst,rise(k,.3),t);
      bounce(q,amethyst,k*k*8);
      return;
    }
    const shock=fade(t,.047,.39),w=(final?r*.68:e.radius)*out(t/.28);
    if(shock){
      wake(q,w,amethyst,shock,t);
      decal(glow,q,w*1.27,j,0x9e3cff,shock,6,t,.24);
      pointOfLight(add(q,up,.41),amethyst,shock,final?1.82:1.24,.25);
      bounce(add(q,up,1.06),amethyst,shock*(final?21:11));
    }
    chips(q,t,final?17:9,final?2.26:1.72,true);
    spray(q,final?21:10,t,.43,final?2.87:1.91,1.53,0xf5bafe);
  }

  function contact(e){
    const t=e.t,a=fade(t,.031,.25);
    if(!a)return;
    const c=tint(e.i)||(e.melee?lapis:brass);
    const p=add(at(e,e.y||.93),frame.eye,.23*min(2,e.scale||1));
    const dir=heading(e),side=unit(cross(dir,frame.eye));
    const w=min(1.46,.49+.52*(e.weight||.6))*(e.shatter?1.27:1);
    const count=e.i===4?3:e.melee?8:5;
    const flash=fade(t,.016,.109),r=w*(.58+flash*.44);
    if(flash){
      const tail=add(p,dir,-r*.92),exit=add(p,dir,r);
      streak(solid,p,exit,.168*r,0x282744,flash);
      streak(shine,p,exit,.116*r,c,flash);
      streak(shine,p,tail,.135*r,ivory,flash);
      pointOfLight(p,c,flash,r,e.side*.58);
      bounce(p,c,3.7*flash*w);
    }
    for(let j=0;j<count;j++){
      const v=unit(add(add(dir,side,(rng(j)-.5)*3.2),up,rng(j+9)-.31));
      const d=(.42+rng(j+3))*out(t/.25)*w;
      const q=add(p,v,d);
      streak(shine,q,add(q,v,-.38*w*a),.045*w,c,a);
    }
  }
  function trace(e){
    if(e.t>.92||e.i===4)return;
    const p=at(e),age=fade(e.t,.19,.92);
    decal(floor,p,min(e.radius,1.82),e.x,tint(e.i),.48*age,24,e.t,age,4);
  }
  // Follow the book only through the casting pose. Once the field opens,
  // its centre is an independent world-space point.
  function dispatch(cue,i,k){
    const from=cue.gatherPoint||cue.origin;
    if(!from||!Number.isFinite(cue.X+cue.Z))return;
    const to=groundAt([cue.X,0,cue.Z],i===7?2.04:.52);
    const d=sub(to,from),n=unit(cross(frame.eye,d));
    const crest=i===7?2.14:1.12;
    const path=u=>add(blend(from,to,u),up,crest*arch(u));
    const glowAt=u=>path(k*u);
    const a=arch(k)**.5;
    if(i===4)for(let j=-1;j<=1;j++){
      const f=sat(k+.061*j);
      const q=add(path(f),n,.39*j*arch(f));
      const v=add(d,up,PI*crest*cos(PI*f));
      page(q,v,.31*a,2.4*k+j,.2*k,a);
    }
    thread(shine,19,glowAt,u=>.063*u,tint(i),u=>a*u);
    if(i===7)pointOfLight(path(k),brass,a,.61,.5*k);
  }
  function field(s){
    const p=s.player,g=p?.gesture,cue=g?.cue;
    if(cue&&!s.aim&&g.spell!=null){
      const t=s.time-g.at,d=cue.sk?.delay||.15;
      if(t>=0&&t<d){
        gather(cue.gatherPoint||cue.origin||g.hand,t,t/d,tint(g.spell));
        if(g.spell===4||g.spell===7)dispatch(cue,g.spell,t/d);
      }
    }
    if(p?.barrierTime>0)guarding(p,s.time);
    for(const m of s.mobs||[])if(!m.dead&&m.rooted>0)clasp(m,s.time);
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
    float q=atan(p.y,p.x+.00001)+r*3.9+3.28*t;
    vec3 n=texture2D(flowMap,vec2(cos(q),sin(q))*r).rgb;
    float swirl=.5+.5*cos(3.*q+5.*n.g+1.86*n.r);
    c.rgb=mix(vec3(.011,.084,.081),vec3(.06,.59,.4),n.b*swirl*r);
    c.rgb+=vec3(.62,1.,.77)*pow(swirl,4.)*n.r*(.46+.33*w)*smoothstep(.1,.29,r);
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
  }
`;

// Original 3,164-triangle relief. Align the mesh at the root and tip once
// so the rendered point reaches the struck ground at t=delay, even on slopes.
makeHaartArt.crystalMesh=function(T){
  const {vertices:n,crystal}=globalThis.HaartSurfaces;
  const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(crystal):Uint8Array.from(atob(crystal),v=>v.charCodeAt(0));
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
