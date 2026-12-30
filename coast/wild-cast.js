"use strict";

// Ground cues use the locked hit test. Only the glints and trails follow the
// moving skeleton. Keep the footprint readable even outside the rig's LOD.
globalThis.drawWildCast=(()=>{
  const {PI,sin,cos,ceil,min,max,abs}=Math,TAU=2*PI;
  const accents={windram:0x75ddff,shaleclaw:0xffbd75,tidebill:0x65ffe9,lanternmoth:0xffe475};
  const footprints=new WeakMap();
  function survey(w,groundAt,start=0){
    const lane=w.shape==="lane",disk=w.shape==="disk",r=w.radius;
    const depth=lane?w.length-start:r,span=lane?0:disk?TAU:w.halfAngle*2;
    const count=ceil(depth/.58),width=lane?4:ceil(r*span/.39);
    // u advances along the lane or out from the centre of a circle/sector.
    function point(u,v){
      const a=(v-.5)*span;
      const x=lane?start+depth*u:r*u*cos(a),z=lane?r*(2*v-1):r*u*sin(a);
      return groundAt(disk?[w.x+x,0,w.z+z]:
        [w.ox+w.ux*x-w.uz*z,0,w.oz+w.uz*x+w.ux*z],.24);
    }
    const rows=Array.from({length:count+1},(_,i)=>
      Array.from({length:width+1},(_,j)=>point(i/count,j/width)));
    const edges=[rows[count]];
    if(!disk)edges.push(rows.map(row=>row[0]),rows.map(row=>row[width]));
    if(lane)edges.push(rows[0]);
    const grid={point,rows,edges,width,count};
    if(!start)footprints.set(w,grid);
    return grid;
  }
  function warning(api,grid,w,charge,alpha,ram){
    const {floor,solid,shine,strip,thread,smooth,add,up}=api;
    const {rows,edges,width,count,point}=grid;
    const hot=smooth((charge-.72)/.28),glint=.6+.38*hot;
    const fill=u=>alpha*(.24+.09*u+.12*smooth((charge-u+.1)*7)+.06*hot);
    for(let i=0;i<count;i++){
      const inner=fill(i/count),outer=fill((i+1)/count);
      strip(floor,width,0,0,v=>{
        const j=Math.round(v*width);
        return [rows[i][j],rows[i+1][j],0xce1721,inner,0xef3118,outer];
      });
    }
    for(const edge of edges){
      const n=edge.length-1,path=u=>edge[Math.round(u*n)];
      thread(solid,n,path,.128,0xa90e12,.92*alpha);
      // The blue meadow can hide a ground line at shoulder height.
      if(ram)strip(solid,n,0,0,u=>{
        const p=path(u);
        return [p,add(p,up,.32),0xff5424,.5*alpha,0xffb348,0];
      });
      thread(shine,n,ram?u=>add(path(u),up,.24):path,.074,0xff963b,alpha*glint);
    }
    // The leading edge reaches the limit exactly when the warning ends.
    if(w.shape==="lane"){
      const tip=.24+.76*charge;
      thread(shine,6,v=>point(tip-abs(2*v-1)*min(.21,.52/w.length),.12+.76*v),
        .069,0xffed93,.84*alpha);
    }else{
      thread(shine,width,v=>point(charge,v),.054,0xffcc72,alpha*glint);
    }
  }
  function sockets(api,m,t,charge,age,color){
    const pose=globalThis.WildFauna?.pose?.(m);
    if(!pose||pose.action!==m.action||abs(t-pose.t)>.08)return;
    const {light,glow,flare,streak,shine,fade,add,frame}=api;
    const power=(.32+.68*charge)*fade(age,0,m.action.active);
    const {samples,trace}=pose;
    for(const tip of samples){
      const p=add(tip,frame.eye,.075);
      if(m.site.kind==="lanternmoth")light(glow,p,.35+charge*.24,color,.56*power);
      flare(p,.06+.12*charge,color,.72*power,t*2);
    }
    if(age>=0&&trace)for(let i=trace.length-1;i>0;i--){
      const a=trace[i],b=trace[i-1],k=fade(t-a.t,0,.13);
      if(k<=0)break;
      streak(shine,a.p,b.p,.065,color,power*k,power*k*.4);
    }
    return samples[0];
  }
  function meadow(api,m,w,t,charge,age,alpha){
    const {groundAt,add,up,streak,solid,thread,shine,rng,heading,side}=api;
    const d=heading(w),l=side(w),gust=globalThis.LusgateWind?.air(m.x,m.z,t);
    const air=gust?[gust.x*gust.strength,0,gust.z*gust.strength]:[0,0,0];
    const run=age>=0,hoof=[m.x,0,m.z];
    // Ripe husks rise from the hooves and drift with the same gust as the grass.
    for(let i=0;i<16;i++){
      const f=(rng(i)+charge*.63+max(0,age)*2.9)%1,sign=i%2?1:-1;
      const power=alpha*sin(PI*f)*(run?1:charge*.65);
      if(power<.03)continue;
      const back=run?min(1.84*f,w.length-m.dash.left):.42*f;
      const foot=add(add(hoof,l,sign*(.27+.56*f*rng(i+2))),d,-back);
      const p=groundAt(add(foot,air,.78*f),.29+(.36+.53*rng(3*i))*sin(PI*f));
      const tip=add(add(p,d,-.26),up,.17*sin(i+f*5));
      streak(solid,p,tip,.047,i%3?0x5386cf:0xeab950,power,power*.35);
      streak(shine,p,tip,.018,i%3?0x8cdaff:0xffec97,.78*power);
    }
    if(!run)return;
    for(const sign of [-1,1]){
      const path=u=>groundAt(add(add(hoof,l,sign*(.38+.29*u)),d,-u*min(2,w.length-m.dash.left)),
        .48+.23*sin(u*PI));
      thread(shine,9,path,u=>.042*sin(u*PI),accents.windram,alpha*.74);
    }
  }
  function pollen(api,point,tip,charge,attack,alpha){
    const {add,up,light,glow,shine,streak,rng,sprite,mist,blend}=api;
    // Draw the arc from the live lamp to the locked patch, then let the
    // grains fall through violet banks with a backlit, honey-coloured core.
    for(let i=0;i<14;i++){
      const u=(rng(i)+charge*1.23)%1,f=u+(1-u)*attack;
      const p=point(.14+.74*rng(i+19),i/14+.14*charge);
      const from=tip||add(p,up,1.3);
      const q=add(blend(from,p,f),up,1.03*sin(PI*f));
      const c=i%3?accents.lanternmoth:0xd6a1ff,k=alpha*min(1,6*u,6*(1-u));
      light(glow,q,.14,c,.5*k);
      streak(shine,q,add(q,up,.09+.07*u),.039,c,.95*k);
    }
    for(let i=0;i<7;i++){
      const phase=i/7+.18*charge+.06*attack;
      const p=add(point(.47+.16*attack,phase),up,.31+.14*cos(i+charge*7));
      const w=.57+.48*charge+.29*attack;
      sprite(mist,p,w,w*.57,cos(i)*.46,i%2?0x884bb0:0xc593ec,.53*alpha*charge,11,phase);
    }
    const center=add(point(0,0),up,.44);
    sprite(mist,center,1.28,.69,-.21,0xf9ae6d,.5*alpha*charge,11,charge);
    light(glow,center,1.43,accents.lanternmoth,.31*alpha*charge);
  }
  function quarry(api,point,tip,attack,alpha,copper){
    const {thread,solid,shine,sprite,mist,add,up,rng,streak,out,groundAt,blend}=api;
    // Parallel gouges cross the fan. Dust hugs the slope and shale chips
    // tumble out of the fresh edge, dark on one face and pale on the other.
    for(let i=0;i<3;i++){
      const path=u=>point(.49+.19*i,u*out(attack));
      thread(solid,16,path,.099,0x632e22,.85*alpha);
      thread(shine,16,path,.041,accents.shaleclaw,alpha*.83);
    }
    for(let i=0;i<19;i++){
      const v=rng(i+1),k=(attack-.35*v)/.65;
      if(k<0||k>1)continue;
      const foot=point(.32+.38*rng(i+6)+.24*k,v);
      const p=add(foot,up,(.24+.5*rng(i+3))*4*k*(1-k));
      const angle=8*k+i,axis=[cos(angle),sin(angle),sin(i)];
      const end=add(p,axis,.09+.09*rng(i));
      const a=alpha*min(1,6*k,7*(1-k));
      streak(solid,p,end,.077,0x523d38,a,.83*a);
      streak(solid,add(p,up,.045),end,.042,i%3?0xb7aca0:0xe9bf74,a,.7*a);
      if(i%3===0)sprite(mist,foot,.61,.34,i,0xd1ae7c,.67*a,11,k);
    }
    // Only the striking claw sheds ore. Short copper sparks skate
    // along the cut, below the shoulder crystals and inside the fan.
    if(!tip)return;
    for(let i=0;i<9;i++){
      const chip=i%2===1,v=.1+.1*i,k=(attack-.39*v)/(chip?.58:.37);
      if(k<=0||k>=1)continue;
      const landing=point(.54+.25*rng(i+27),v);
      const arc=u=>groundAt(blend(tip,landing,u),.15+(chip?1.42:.68)*u*(1-u));
      const p=arc(k),a=alpha*min(1,9*k,4*(1-k));
      if(chip){
        const spin=i+6*k,end=add(p,[sin(spin),cos(spin),sin(i)],.18);
        streak(solid,p,end,.084,copper?0x813b22:0x642e94,a,.8*a);
        streak(solid,add(p,up,.045),end,.049,copper?0xeea24c:0xc48aff,a,.76*a);
        streak(shine,add(p,up,.068),end,.02,copper?0xffedab:0xfcd4ff,.78*a);
      }else streak(shine,p,arc(max(0,k-.19)),.033,0xff9548,.96*a);
    }
  }
  function shallows(api,w,point,tip,charge,age,attack,alpha){
    const {add,up,side,radial,thread,solid,shine,groundAt,streak,rng,blend}=api;
    const ripple=(p,r,a)=>{
      const path=u=>groundAt(add(p,radial(u*TAU),r),.105);
      thread(solid,18,path,.043,0x368f9f,.67*a);
      thread(shine,18,path,u=>.031*(.68+.31*cos(4*PI*u)),0xcbfff8,a);
    };
    if(age<0){
      for(const sign of [-1,1]){
        const k=charge-(sign>0?.22:0);
        if(k>0)ripple(add(point(0,.5),side(w),sign*.16),.08+.57*k,.77*sin(PI*k));
      }
      return;
    }
    // The beak drives down to the marked waterline. A ring spreads from
    // the point of entry while the displaced water falls on both sides.
    const end=groundAt(point(.96,.5),.1),from=tip||add(point(.3,.5),up,.83);
    thread(shine,7,u=>blend(from,end,u),u=>.056*sin(PI*u),accents.tidebill,alpha);
    ripple(end,.1+.77*attack,alpha);
    for(let i=0;i<12;i++){
      const d=radial(i*2.4),v=.24+.53*rng(i);
      const jet=k=>add(add(end,d,k*v),up,4*k*(1-k)*(.21+.56*rng(i+8)));
      const head=jet(attack),tail=jet(max(0,attack-.14));
      streak(solid,head,tail,.049,0x4ab8c7,alpha,.5*alpha);
      streak(shine,head,tail,.028,0xe2fffc,alpha);
    }
  }
  return function drawWildCast(api,m,t){
    const a=m.action,w=a?.area;
    if(!w||m.dead||m.broken>0||a.release==null&&!m.warn)return;
    const {groundAt,sat,fade}=api;
    const kind=m.site.kind,color=accents[kind],ram=kind==="windram";
    const age=a.release==null?-m.windup:t-a.release;
    if(age>=a.active+.12||ram&&age>=0&&!m.dash)return;
    const charge=sat(1+age/a.duration),attack=sat(age/a.active);
    // Only the untraversed part can still hit. Slide the rear edge with
    // the actual collision-resolved charge, including its contact margin.
    const start=ram&&m.dash&&!m.dash.hit?max(0,w.length-m.dash.left-.35):0;
    const grid=start?survey(w,groundAt,start):footprints.get(w)||survey(w,groundAt);
    const alpha=fade(age,ram?a.active-.09:0,ram?a.active:.14);
    if(alpha>0&&!(ram&&m.dash?.hit))warning(api,grid,w,charge,alpha,ram);
    const tip=sockets(api,m,t,charge,age,color);
    const point=grid.point,fadeOut=fade(age,a.active*.55,a.active+.12);
    if(ram)meadow(api,m,w,t,charge,age,fadeOut);
    else if(kind==="lanternmoth")pollen(api,point,tip,charge,attack,fadeOut);
    else if(kind==="tidebill")shallows(api,w,point,tip,charge,age,attack,fadeOut);
    else if(age>=0)quarry(api,point,tip,attack,fadeOut,m.site.ecotype==="copper");
  };
})();
