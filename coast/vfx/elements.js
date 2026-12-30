"use strict";

// All choreography is sampled from simulation time, including on a seek or a
// dropped frame. No secondary clock, setTimeout, frame accumulation or RNG.
const ElementVFX=(()=>{
  const {PI,sin,cos,sqrt,pow,abs,max,min,hypot,exp}=Math,TAU=2*PI;
  const sat=t=>max(0,min(1,t));
  const smooth=t=>(t=sat(t),t*t*(3-2*t));
  const fade=(t,start,end)=>1-smooth((t-start)/(end-start));
  const out=t=>1-(1-sat(t))**3;
  const rng=j=>{let x=sin(76.317*j+3.17)*16439.186;return x-Math.floor(x);};
  const up=[0,1,0],white=0xfffeec;
  const add=(p,d,s=1)=>[p[0]+d[0]*s,p[1]+d[1]*s,p[2]+d[2]*s];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const blend=(a,b,k)=>add(a,sub(b,a),k);
  const unit=a=>mul(a,1/(hypot(...a)||1));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const radial=a=>[cos(a),0,sin(a)];
  const heading=e=>[e.ux,0,e.uz];
  const side=e=>[-e.uz,0,e.ux];
  const texKeys={flow:"flowMap",scar:"scarMap",pyro:"pyroMap"};
  // One bounded stream per blending pass. The GPU objects survive repeated
  // casts; only the part of each buffer authored in this frame is uploaded.
  class Stream {
    constructor(T,scene,uniforms,order,capacity,additive){
      const g=this.geo=new T.BufferGeometry();
      // These world-space streams have explicit renderOrder and no frustum
      // culling. A sort anchor avoids scanning unused capacity on first hit.
      g.boundingSphere=new T.Sphere(new T.Vector3(),0);
      this.capacity=capacity;
      const buf=this.buf=new T.InterleavedBuffer(new Float32Array(capacity*12),12);
      buf.setUsage(T.DynamicDrawUsage);
      for(const [key,n,offset] of [["position",3,0],["uv",2,3],["tint",4,5],["effect",3,9]])
        g.setAttribute(key,new T.InterleavedBufferAttribute(buf,n,offset));
      g.setIndex(new T.BufferAttribute(new Uint16Array(capacity*3),1).setUsage(T.DynamicDrawUsage));
      const mat=new T.ShaderMaterial({uniforms,transparent:true,side:T.DoubleSide,
        depthWrite:false,depthTest:true,forceSinglePass:true,toneMapped:false,
        blending:additive?T.AdditiveBlending:T.NormalBlending,
        vertexShader:ElementShaders.vertex,fragmentShader:ElementShaders.fragment});
      const mesh=this.mesh=new T.Mesh(g,mat);
      mesh.name="element-fx/"+order;mesh.renderOrder=order;
      mesh.visible=false;mesh.frustumCulled=false;scene.add(mesh);
      this.begin();
    }
    begin(){this.v=0;this.i=0;this.trimmed=false;}
    room(n,indices=n*3){
      // Terrain patches share vertices across cells and can fill the index buffer first.
      if(this.v+n>this.capacity||this.i+indices>this.geo.index.count){this.trimmed=true;return false;}
      return true;
    }
    vert(p,u,v,color,opacity,mode,t,f){
      const buf=this.buf.array;let j=(this.v++)*12;
      buf[j++]=p[0];buf[j++]=p[1];buf[j++]=p[2];
      buf[j++]=u;buf[j++]=v;
      buf[j++]=(color>>16&255)/255;buf[j++]=(color>>8&255)/255;buf[j++]=(color&255)/255;
      buf[j++]=opacity;buf[j++]=mode;buf[j++]=t;buf[j]=f;
    }
    tri(a,b,c){
      const idx=this.geo.index.array;
      idx[this.i++]=a;idx[this.i++]=b;idx[this.i++]=c;
    }
    face(a,b,c,col,alpha,col2=col,col3=col){
      if(!this.room(3))return;
      const j=this.v;
      this.vert(a,0,0,col,alpha,0,0,0);this.vert(b,1,0,col2,alpha,0,0,0);
      this.vert(c,.5,1,col3,alpha,0,0,0);this.tri(j,j+1,j+2);
    }
    finish(){
      this.mesh.visible=this.i>0;
      if(!this.i)return;
      const upload=(a,n)=>{a.clearUpdateRanges();a.addUpdateRange(0,n);a.needsUpdate=true;};
      upload(this.buf,this.v*12);upload(this.geo.index,this.i);
      this.geo.setDrawRange(0,this.i);
    }
    dispose(){this.mesh.removeFromParent();this.mesh.material.dispose();this.geo.dispose();}
  }

  function create(T,scene,ground,camera){
    const uniforms={},loader=new T.TextureLoader(),tasks=[];
    const surfaces=globalThis.HaartSurfaces;
    const maps=surfaces?{...texKeys,haart:"haartMap"}:texKeys;
    for(const [key,slot] of Object.entries(maps)){
      tasks.push(new Promise((resolve,reject)=>{
        let tex;
        if(typeof ElementFields==="undefined"&&globalThis.CoastDelivery){
          // A small mip lets spells render while the exact atlas is in flight.
          // Flow shares its first image with the shoreline.
          tex=new T.Texture();
          const field=CoastDelivery.catalog?.fields?.[key];
          const src=field?.first||(key==="haart"?surfaces.map:"./coast/vfx/"+key+".png");
          CoastDelivery.painted.then(()=>new T.ImageLoader().load(src,img=>{
            if(field)CoastDelivery.whenUsed(field.url,[tex]);
            tex.image=img;tex.needsUpdate=true;resolve(tex);
          },undefined,reject)).catch(reject);
        }else tex=loader.load(key==="haart"?surfaces.map:ElementFields[key],resolve,undefined,reject);
        tex.flipY=false;tex.colorSpace=T.NoColorSpace;
        if(key==="flow")tex.wrapS=tex.wrapT=T.RepeatWrapping;
        uniforms[slot]={value:tex};
      }));
    }
    const models=globalThis.window?.Grande&&typeof makeSpellReliefs==="function"?makeSpellReliefs(T,scene,uniforms.haartMap?.value):null;
    if(models)tasks.push(models.ready);
    const ready=Promise.all(tasks);
    let disposed=false;
    const floor=new Stream(T,scene,uniforms,7,16000,false);
    const mist=new Stream(T,scene,uniforms,8,14000,false);
    const glow=new Stream(T,scene,uniforms,9,10000,true);
    const solid=new Stream(T,scene,uniforms,10,40000,false);
    const shine=new Stream(T,scene,uniforms,11,28000,true);
    const streams=[floor,mist,glow,solid,shine];
    const finish=typeof createCombatFinish==="function"?createCombatFinish(T,scene,camera,[glow,solid,shine]):null;
    const weave=typeof createBarrierWeave==="function"?createBarrierWeave(T):null;
    let right,top,eye;
    function plane(batch,p,x,y,col,alpha,mode,t=0,f=0){
      if(alpha<.002||!batch.room(4))return;
      const i=batch.v,l=add(p,x,-1),r=add(p,x);
      batch.vert(add(l,y),0,0,col,alpha,mode,t,f);
      batch.vert(add(r,y),1,0,col,alpha,mode,t,f);
      batch.vert(add(l,y,-1),0,1,col,alpha,mode,t,f);
      batch.vert(add(r,y,-1),1,1,col,alpha,mode,t,f);
      batch.tri(i,i+1,i+2);batch.tri(i+2,i+1,i+3);
    }
    function sprite(batch,p,w,h,rot,col,a,mode,t=0,f=0){
      const x=add(mul(right,cos(rot)*w),top,sin(rot)*w);
      const y=add(mul(top,cos(rot)*h),right,-sin(rot)*h);
      plane(batch,p,x,y,col,a,mode,t,f);
    }
    const light=(b,p,r,c,a)=>sprite(b,p,r,r,0,c,a,1);
    function groundAt(p,h=.115){return [p[0],ground(p[0],p[2])+h,p[2]];}
    // Project wide decals over a subdivided patch, including uneven paths.
    function decal(batch,p,r,angle,c,a,mode,t=0,f=0,steps=6){
      if(a<.005||!batch.room((steps+1)**2,steps*steps*6))return;
      const cosA=cos(angle)*r,sinA=sin(angle)*r;
      for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
        const u=i/steps,v=j/steps,dx=2*u-1,dz=2*v-1;
        const x=p[0]+dx*cosA-dz*sinA,z=p[2]+dz*cosA+dx*sinA;
        const k=batch.v;
        batch.vert([x,ground(x,z)+.116,z],u,v,c,a,mode,t,f);
        if(i&&j){batch.tri(k-steps-2,k-1,k);batch.tri(k-steps-2,k,k-steps-1);}
      }
    }
    // A strip is a pair of completely independent 3D curves. The fragments
    // interpolate them with their own flow, profiles, taper and dissipation.
    function strip(b,n,mode,t,row,w=0){
      if(!b.room((n+1)*2))return;
      for(let j=0;j<=n;j++){
        const u=j/n,k=b.v,[l,r,c,a,d=c,h=a]=row(u);
        b.vert(l,u,0,c,a,mode,t,w);b.vert(r,u,1,d,h,mode,t,w);
        if(j){b.tri(k-2,k-1,k);b.tri(k-1,k+1,k);}
      }
    }
    function thread(b,n,point,size,c,a,mode=2,t=0){
      let current=point(0),next;
      strip(b,n,mode,t,u=>{
        const p=current;
        next=point(min(1,u+1/n));
        const dir=u===1?sub(p,point(1-1/n)):sub(next,p);
        const v=unit(cross(eye,dir));
        current=next;
        const w=typeof size==="function"?size(u):size;
        return [add(p,v,w),add(p,v,-w),c,typeof a==="function"?a(u):a];
      });
    }
    function streak(b,p,q,w,c,a,end=0){
      if(a<.002||!b.room(4))return;
      const d=mul(unit(cross(eye,sub(q,p))),w),i=b.v;
      b.vert(add(p,d),0,0,c,a,2,0,0);b.vert(add(p,d,-1),0,1,c,a,2,0,0);
      b.vert(add(q,d,.1),1,0,c,end,2,0,0);b.vert(add(q,d,-.1),1,1,c,end,2,0,0);
      b.tri(i,i+1,i+2);b.tri(i+2,i+1,i+3);
    }
    function flare(p,r,c,a,rot=0){
      if(a<.02)return;
      light(shine,p,r*.68,c,a*.38);
      for(let i=0;i<4;i++){
        const v=rot+i*PI*.5;
        streak(shine,p,add(p,add(mul(right,cos(v)),top,sin(v)),r*(i%2?.59:1)),r*.062+.012,c,a);
      }
      light(shine,p,r*.24,white,a);
    }
    // Fast individual glints with real elevation and ballistic drag.
    function spray(p,n,age,life,r,h,c,bias=null,wide=1){
      for(let j=0;j<n;j++){
        const seed=j+5,delay=.095*rng(seed+4),u=(age-delay)/(life*(.53+.54*rng(seed)));
        if(u<0||u>=1)continue;
        const d=radial(j*2.4+.51*rng(seed*3)),speed=r*(.34+.68*rng(seed+1));
        const dir=bias?add(mul(d,.48),bias,.88):d;
        const fly=k=>add(add(p,dir,speed*(1-(1-k)**2)),up,h*(.43+rng(2*seed+7))*k*(2.8-3*k));
        const q=fly(u),tail=fly(max(0,u-.035-rng(seed+23)*.112));
        const a=fade(u,.47,1),w=wide*(.019+.048*rng(seed+3))*(1-.53*u);
        streak(solid,q,tail,w,c,a,.025);
        streak(shine,q,tail,w*.58,white,.82*a);
        light(shine,q,w*2.3,c,.55*a);
      }
    }
    function launch(e,start,col){
      const t=e.t,k=t/.28;
      if(k>1)return;
      const strength=fade(k,.14,1);
      const f=heading(e),l=side(e);
      const o=add(start,f,.59);
      light(glow,o,1.76,col,.42*strength);
      flare(o,.89*strength,col,strength,.2);
      for(let i=0;i<2;i++){
        const turn=i===0?1:-1;
        thread(shine,26,u=>{
          const a=turn*(u*2.8+1.4*k)+i*PI,r=(.16+.88*k)*(.55+u*.47);
          return add(add(add(o,l,r*cos(a)),up,r*sin(a)),f,.8*u-.57);
        },u=>.055*sin(PI*u),col,strength);
      }
      spray(o,14,t,.29,1.56,.46,col,f,.8);
    }

    // S01. The wake stays on the old parabola after the projectile lands.
    function emberFlight(e){
      // S01 leaves the releasing hand and still lands on the damage tick.
      const throwAt=e.releaseAt??min(.06,e.duration*.35);
      if(e.t<throwAt)return;
      const t=e.t-throwAt,delay=e.duration-throwAt,k=sat(t/delay);
      const origin=e.hand||add(groundAt([e.x,0,e.z],2.02),heading(e),.76);
      const end=groundAt([e.X,0,e.Z],.23);
      const path=u=>add(blend(origin,end,u),up,8.8*u*(1-u));
      const p=path(k),tail=fade(t,delay,delay+.15),l=side(e);
      launch({...e,t},origin,0xff6819);
      if(tail<=0)return;
      const last=u=>max(0,(t-u*.198)/delay);
      const back=u=>path(min(k,last(u)));
      if(t<delay){
        bounce(p,0xff6a16,14);
        light(glow,p,2.18,0xff470e,.46);
        const foot=groundAt(p);
        decal(glow,foot,2.38,0,0xff760e,.17,1,0,0,3);
      }
      for(let j=0;j<26;j++){
        const u=(j+rng(j+10)*.6)/26,age=last(u);
        if(age<=0||age>1)continue;
        const q=add(add(path(age),up,u*u*(rng(j+22)-.14)*.78),l,(rng(j)-.5)*u*.74);
        const w=(.94-.48*u)*(.67+rng(j+22)*.51);
        sprite(mist,q,w,w,.7*j,0xffffff,.97*tail*(1-u*u),3,.14+u*.61,-.11+.14*(1-u));
      }
      for(let j=0;j<3;j++){
        const tilt=j*2.1+t*8;
        strip(solid,32,5,t+j*.2,u=>{
          const angle=tilt+u*4.1;
          const radius=(.6-j*.085)*pow(1-u,.45);
          const center=add(add(back(u),l,.23*sin(angle)),up,.22*cos(angle));
          const w=add(mul(l,cos(angle*.57)),up,sin(angle*.57));
          return [add(center,w,radius),add(center,w,-radius),0xffffff,tail*sat(last(u)*15)];
        });
      }
      for(let j=0;j<7;j++){
        thread(shine,20,u=>{
          const a=j*1.26-5.8*u+t*8.3;
          return add(add(back(u*.91),l,.47*cos(a)),up,.47*sin(a));
        },u=>.072*(1-u),j%2?0xff4606:0xffaa28,u=>tail*(1-u)*sat(last(u)*18));
      }
      for(let j=0;j<30;j++){
        const u=(rng(j*7+1)+t*4.4)%1;
        const lg=last(u);
        if(lg<=0||lg>=1)continue;
        const a=2.4*j;
        const point=v=>add(add(path(sat(last(v))),l,(.28+v*.98)*cos(a)),up,(.28+v*.98)*sin(a));
        streak(shine,point(u),point(u+.068),.025+.033*rng(j),j%2?0xffc647:0xff7a19,tail);
      }
      if(t>=delay)return;
      const w=.61+.039*sin(79*t);
      sprite(solid,p,w*1.6,w*1.6,4.3*t,0xffffff,1,3,.19+t*.8,.006);
      light(shine,add(p,eye,.27),w,0xffc05b,.32);
      flare(add(p,eye,.46),.55,0xff9324,.95,.4);
    }
    function eruption(e){
      const t=e.t,r=e.radius,p=groundAt([e.x,0,e.z],.14),k=t/e.life;
      const flash=exp(-t*12),settle=fade(t,.16,.65);
      bounce(add(p,up,1.57),0xff5a12,56*flash+28*settle);
      if(e.sk?.id!=="N01")decal(floor,p,r*1.11,.31,0xffffff,fade(k,.53,1),4,t,fade(t,.41,1.27),9);
      decal(glow,p,r*1.64,0,0xff5005,.37*settle+flash,1);
      if(t<.62){
        const wave=out(t/.52);
        decal(mist,p,r*(.37+.99*wave),t*.2,0xb78a64,.84*fade(t,.23,.62),6,t,.22,9);
        decal(shine,p,r*(.42+.91*wave),-.27,0xffb74e,1.2*fade(t,.05,.4),6,t,.06,9);
        // A rolling wave with gaps, lifted slightly at its trailing edge.
        for(let j=0;j<8;j++){
          const radius=r*(.19+.89*wave)*(.91+.112*rng(j));
          const point=u=>add(add(p,radial(.7854*j+.66*u),radius),up,.04+.21*sin(PI*u)*(1-wave));
          thread(shine,16,point,u=>.094*sin(PI*u),0xffda70,fade(t,.14,.52));
        }
      }
      light(glow,add(p,up,.94),r*1.72,0xff460c,flash+.33*settle);
      // A billowing collar rolls across the ground and outlives the flame.
      for(let j=0;j<24;j++){
        const seed=j+21,age=t-.112*rng(seed),u=age/(.66+.59*rng(seed+13));
        if(u<0||u>=1)continue;
        const d=radial(j*2.4);
        const radius=r*(.49+.61*rng(seed+25))*out(u*1.78);
        const pos=add(add(p,d,radius),up,.17+.56*u+.3*rng(seed)*sin(PI*u));
        const w=(.43+.61*rng(seed*8))*out(u*7)*(1+.47*u);
        sprite(mist,pos,w,w*.79,j*4.6+.62*u,0xffe7ca,.84*fade(u,.31,1),3,.23+u*.77,-.25-u*.25);
      }
      for(let j=0;j<18;j++){
        const u=(t-rng(j+1)*.07)/(.26+.29*rng(j+4));
        if(u<=0||u>=1)continue;
        const d=radial(j*2.4),o=add(p,d,.85*sat(u*3));
        const h=(.72+rng(2*j+1)*2.58)*(.26+.74*out(u*3))*(1-.31*u);
        const w=.55+.57*rng(4*j+7),horiz=1.18+1.06*rng(j+26);
        strip(solid,9,10,u+j,v=>{
          const tip=add(add(o,d,v*horiz*(.46+.54*u)),up,h*v*(1-.21*v));
          const move=add(tip,right,sin(6*v+j+u*7)*v*.24);
          const R=w*(1-.52*v);
          // Transpose the local UV axes on these strips in the shader.
          return [add(move,right,-R),add(move,right,R),white,fade(u,.22,1)];
        });
      }
      // The centre rises as the lower, faster lobes split away.
      for(let j=0;j<10;j++){
        const center=j===9,age=t-.065*rng(j+1);
        const u=sat(age/(center?.935:.56+.4*rng(j+13)));
        if(age<0||u>=1)continue;
        const rad=center?0:r*(.19+.46*rng(j+3))*out(u*2.75);
        const q=add(add(p,radial(j*2.4),rad),up,(center?1.92:.84+rng(j))*out(u*2.5)+.37*u);
        const w=(center?1.75:1.01+.52*rng(j+7))*(.18+.82*out(u*5.6))*(1+.34*u);
        sprite(solid,q,w,w*(center?1.19:.96),sin(j+u)*.52,0xfff4e9,fade(u,.4,1),3,u,(center?.01:-.087)-.11*u);
      }
      if(e.sk?.id==="N01")for(let j=0;j<15;j++){
        const k=sat(t/(.44+.36*rng(j+14)));
        if(k===1)continue;
        const d=radial(j*2.4),w=.087+.156*rng(j);
        const q=add(add(p,d,r*(.64+.59*rng(j+6))*out(k)),up,.12+sin(PI*k)*(1.02+2.25*rng(j+19)));
        sprite(solid,q,w,w*.69,j+k*5,white,fade(k,.63,1),13,k,0);
        streak(shine,q,add(q,d,-w*2.3),.048,0xff9b27,1-k);
      }
      for(let j=0;j<14&&t<.33;j++){
        const d=unit(add(radial(j*2.4),up,.14+1.5*rng(j+25)));
        const h=(1.61+2.72*rng(j))*out(t*8);
        streak(shine,add(p,d,h*.26),add(p,d,h),.21*fade(t,0,.32),0xffba3b,fade(t,0,.3));
      }
      flare(add(p,up,.68),4.3*flash+.6,0xffd554,1.43*flash,.06);
      light(shine,add(p,up,.75),2.37,0xff520b,.19*settle+flash*.6);
      spray(p,83,t,.79,r*1.65,3.17,0xff951c,null,1.09);
      for(let j=0;j<38;j++){
        const u=t/(.68+.83*rng(j+1));
        if(u>=1)continue;
        const q=add(add(p,radial(j*2.4+.34*u),(.2+rng(j+19))*r*out(u*1.62)),up,u*(1.6+rng(j+41)*3.4));
        const w=.027+rng(j+25)*.039;
        light(shine,q,w*2.7,0xff6e11,.7*fade(u,.5,1));
        streak(solid,q,add(q,up,-w*2.95),w,0xffce4c,fade(u,.47,1));
      }
    }

    // The spear and its chips have a six-sided asymmetric cross section.
    // Cool faces stay saturated against sunlit soil, even at the widest zoom.
    function crystal(tip,base,r,turn,a,bevel=false){
      const axis=sub(tip,base),vec=unit(axis);
      const right=unit(cross(vec,abs(vec[1])>.91?[1,0,0]:up)),normal=cross(right,vec);
      const waist=add(base,axis,.24);
      function edge(j){
        const angle=turn+TAU*j/6;
        return add(add(waist,right,r*cos(angle)),normal,r*.78*sin(angle));
      }
      const body=[0x2499ff,0x68eeff,0xddfbff,0x2aa9ff,0x3551b4,0x1368cc];
      for(let j=0;j<6;j++){
        const u=edge(j),v=edge(j+1),c=body[j];
        solid.face(tip,u,v,0xf4ffff,a,c,j%2?0x74e6ff:0x286ddd);
        solid.face(base,v,u,0x1f4288,a,c,0x98efff);
        if(bevel){
          streak(shine,u,tip,r*.084,0x6eecff,.41*a,.04*a);
          streak(shine,u,v,r*.076,0x9cfdff,.52*a);
          if(j%2===0){
            const t=blend(u,tip,.51);
            solid.face(u,t,blend(v,tip,.19),0x9afaff,.58*a,0x66d7ff,0xc9fdff);
          }
        }
      }
    }
    function rail(e,x,y=1.27,z=0){
      const a=e.x+e.ux*x-e.uz*z,b=e.z+e.uz*x+e.ux*z;
      return [a,ground(a,b)+y,b];
    }
    function iceFlight(e){
      const lead=e.launchDelay||0,t=e.t-lead,life=e.duration-lead,range=e.range;
      if(t<0)return;
      const spread=e.width/1.4;
      const d=min(range,t*e.speed),a=fade(t,life,life+.095),p=rail(e,d),o=rail(e,0);
      const f=heading(e),l=side(e),base=rail(e,max(0,d-3.63));
      launch(e,o,0x45cbff);
      // Leave a wet, splintered trail in the world after the head has passed.
      for(let j=1;j<=18;j++){
        const x=range*j/19,age=t-x/e.speed;
        if(age<=0||age>.56)continue;
        const z=(rng(j+12)-.5)*.85*spread,alpha=fade(age,.07,.56);
        const c=rail(e,x,.16,z);
        if(j%2===0)decal(floor,c,.67,j,0x92ccff,.28*alpha,8,age,0,3);
        const vel=add(add(mul(f,.12+.39*rng(j+6)),l,z),up,.12+.39*rng(j+7));
        const v=add(c,up,.94*age);
        crystal(add(v,vel,out(age*17)*alpha),v,.098*alpha,age*2+j,.79*alpha);
      }
      if(t>=life+.4)return;
      const start=u=>max(0,d-min(d,2.39)-max(0,min(d-2.39,8.3))*u);
      const tailFade=fade(t,life-.015,life+.33);
      thread(mist,22,u=>rail(e,start(u)),u=>.95*(.34+.76*u),0x2c68d6,.94*tailFade,7,t);
      thread(mist,22,u=>rail(e,start(u),1.04),u=>.49+.21*sin(PI*u),0x8bfaff,.84*tailFade,7,t+.9);
      for(let j=0;j<19;j++){
        const x=range*rng(j+6),age=t-x/e.speed;
        if(age<=0||age>.39)continue;
        const u=age/.39,w=(.14+.55*rng(j+8))*out(u*3);
        const q=rail(e,x+.54*u,1.24+sin(j*3+u)*w,w*cos(j*4.3));
        sprite(mist,q,w*1.34,w,j+u,0xc3f4ff,.36*fade(u,.22,1),11,u+j);
        if(j%4===1)flare(q,.34*fade(u,.45,1),0x91e9ff,sin(u*PI),j);
      }
      for(let j=0;j<18;j++){
        const loc=rng(j+15)*range,age=t-loc/e.speed;
        if(age<0||age>.28)continue;
        const rr=(j%2?1:-1)*(.23+.65*rng(j+5))*spread;
        const head=rail(e,min(d,loc+age*7),.81+rng(j+8)*.9,rr);
        streak(shine,head,add(head,f,-min(d,1.72*rng(j)+.4)),.034,0x6fe8ff,fade(age,.03,.28));
      }
      if(t<life+.24){
        const v=fade(t,life,life+.24);
        for(let i=0;i<2;i++){
          const point=u=>{
            const phase=PI*i+u*(4.63+i*.85)-t*14;
            const r=(.08+.32*sin(PI*u))*out(u*5);
            return rail(e,start(u),1.28+sin(phase)*r,r*cos(phase)*spread);
          };
          thread(solid,30,point,u=>.074*sin(PI*u),0x2964b6,.56*v);
          thread(shine,30,point,u=>.037*sin(PI*u),i?0x76ecff:0xefffff,.65*v);
        }
      }
      if(a<=0)return;
      const h=rail(e,max(0,d-.93));
      bounce(add(h,up,.47),0x31beff,a*11);
      const neck=blend(base,p,.22);
      streak(glow,h,o,1.1,0x0b7fff,.38*a);
      streak(shine,neck,o,.26,0x39b9ff,.7*a);
      streak(shine,neck,o,.057,0xcef9ff,.8*a);
      light(glow,h,1.35,0x0c9bff,.32*a);
      // Distinct dark facets against the glow, with detached ice fins.
      const extent=sat(d/2.3);
      const axis=add(mul(l,cos(t*4.7)),up,sin(t*4.7));
      for(const sign of [-1,1]){
        const wing=mul(axis,sign*extent);
        crystal(add(blend(base,p,.65),wing,.12),add(base,wing,.67),.149*extent,-t*6,a);
        crystal(add(blend(base,p,.29),wing,.14),add(add(base,wing,.38),f,-.61*extent),.103*extent,-t*8,a);
      }
      crystal(p,base,.405*extent,t*5,a,true);
      const edge=unit(cross(f,eye));
      for(const sign of [-1,1]){
        const crosscut=add(add(neck,eye,.38),edge,.355*extent*sign);
        const tip=add(p,eye,.09),mid=add(blend(base,p,.38),eye,.47);
        solid.face(tip,crosscut,mid,0xeaffff,a,sign>0?0x2850ba:0x148fea,sign>0?0x52f7ff:0x143fa5);
        streak(shine,crosscut,tip,.049,0x91eaff,.88*a,.12);
      }
      flare(p,.36,0x8de5ff,.65*a,.81);
      flare(neck,.57,0x6fcfff,.66*a,-.51);
    }
    function pierce(e){
      const t=e.t,k=t/e.life,p=groundAt([e.x,0,e.z],e.y||1.26),f=heading(e),l=side(e);
      const floorPoint=groundAt(p,.15);
      decal(floor,p,1.32,.71,0xd3f6ff,.86*fade(k,.31,1),8,t,0,5);
      light(glow,p,1.84,0x3078ff,.38*fade(t,0,.42));
      const a=fade(t,.02,.16);
      flare(p,1.05*a+.24,0x83ceff,.66*a,.86);
      streak(shine,p,add(p,f,-1.29),.116,0x7aeaff,a);
      for(let j=0;j<13;j++){
        const u=t/(.34+.38*rng(j));
        if(u>=1)continue;
        const dir=add(mul(f,.5+rng(2*j+3)*1.02),l,(rng(j+4)-.5)*3.72);
        const pos=add(add(p,dir,out(u)),up,u*(1.1+rng(j+10)*4.9-6*u));
        const move=add(dir,up,1.14+2.61*rng(j)-6.1*u);
        const length=(.15+.51*rng(j+9))*fade(u,.54,1);
        crystal(pos,add(pos,unit(move),-length),length*.19,j+9*u,fade(u,.34,1));
        if(j%3===0)flare(pos,.23,0xc8fcff,fade(u,.24,.66),j+u);
      }
      for(let j=0;j<6;j++){
        const v=add(mul(f,.13+.39*rng(j+14)),l,(j%2?1:-1)*(.35+.27*rng(j)));
        const h=(.49+.81*rng(j+1))*out(t*9)*fade(t,.29,.74);
        const b=add(floorPoint,l,(j%2?1:-1)*(.42+.19*rng(j+11)));
        crystal(add(add(b,v,h),up,h),b,.165*h,j,fade(k,.48,.96),true);
      }
      spray(p,19,t,.42,1.91,1.38,0x67d9ff,f,.62);
    }

    // The cutting rim spans the actual 3.2 m hit width. The two tapered
    // tip vortices drift outwards behind it. They cannot cause extra hits.
    function leaf(p,d,r,phase,a,j){
      const ax=unit(add(d,up,.42*sin(phase))),other=unit(cross(ax,up));
      const v=add(mul(other,r*.47*cos(phase)),up,r*.31*sin(phase));
      const h=add(p,ax,r),tail=add(p,ax,-r*.88),ridge=add(p,up,r*.22);
      const c=j%3===0?0xffdc68:0x8cffaa;
      solid.face(h,add(p,v),ridge,c,a,0x2cac75,0x83fccc);
      solid.face(tail,ridge,add(p,v),0x107460,a,c,0x32c89a);
      solid.face(h,ridge,add(p,v,-1),0xdcffc4,a,c,0x03a482);
      solid.face(tail,add(p,v,-1),ridge,0x1f7150,a,0x4fbd76,c);
    }
    function windFlight(e){
      const lead=e.launchDelay||0,t=e.t-lead,life=e.duration-lead,range=e.range,half=e.width/2;
      if(t<0)return;
      const d=min(range,t*e.speed),power=out(t/.065)*fade(t,life,life+.145);
      const f=heading(e),l=side(e),head=rail(e,d,1.22);
      launch({...e,t},e.origin||e.hand||rail(e,0),0x58ffb5);
      function curve(u,back=0,spread=1,rise=0){
        const j=2*u-1;
        const x=d-1.38*j*j-back*(1-.77*j*j);
        return rail(e,x,1.23-.18*j+.12*j*j+rise,half*j*spread);
      }
      for(let j=0;j<27;j++){
        const x=(j+.32)*range/27,k=(t-x/e.speed)/(.47+.37*rng(j+7));
        if(k<0||k>1)continue;
        const sign=j%2?-1:1,w=1+.55*sin(k*4+j*.3);
        const pos=rail(e,x+k*(.35+rng(j+1)),.48+.62*rng(j)+1.49*k*sin(k*PI),sign*(.4+w*out(k*1.74)));
        const dir=unit(add(f,l,sign*1.35*cos(k*4+j)));
        leaf(pos,dir,(.081+.12*rng(j+8))*sin(PI*sqrt(k)),k*8+j,fade(k,.62,1),j);
        streak(shine,pos,add(pos,dir,-.45),.035,0xb8f69e,.76*fade(k,.17,.73));
      }
      const wake=out(t/.09)*fade(t,life,life+.43);
      for(const s of [-1,1]){
        const age=max(0,t-life);
        const eddy=u=>{
          const v=u*7.1+t*5;
          const w=(.1+.61*u)*sin(u*PI);
          return rail(e,d-1.15-min(6.15,d)*u,1.26-.17*s+sin(v)*w+.5*age,s*(half+.51*sin(u*PI)+w*cos(v)));
        };
        thread(mist,28,eddy,u=>.61*sin(PI*u),0x62ffcd,wake*.56,7,t*1.55);
        for(let m=0;m<3;m++){
          const stroke=u=>add(add(eddy(u),l,s*m*.12*sin(PI*u)),up,.14*m*sin(u*4));
          thread(shine,28,stroke,u=>(.043+.018*m)*sin(PI*u),m===1?0xcaffc0:0x1bffd2,
            u=>wake*(.79-.2*m)*fade(u,.19,1));
        }
      }
      for(let j=0;j<13;j++){
        const sign=j%2?-1:1,x=rng(j+5)*range,k=(t-x/e.speed)/.5;
        if(k<=0||k>=1)continue;
        const y=.2+rng(j)*.28;
        sprite(mist,rail(e,x+k*.38,y+k*.46,sign*(.54+k*1.35)),.68,.24+.32*k,sign*.48,0xc6fccc,.39*sin(PI*sqrt(k)),11,k);
      }
      if(power<=0)return;
      bounce(add(head,up,.5),0x39ffc5,power*8.4);
      light(glow,head,1.39,0x08e9ac,.46*power);
      decal(glow,head,2.25,t,0x0beaaa,.18*power,1,0,0,4);
      for(let j=0;j<6;j++){
        const x=j/5;
        thread(mist,32,u=>curve(u,1.23+x*1.65,1+.07*x,.04*cos(x*TAU)),
          u=>.49*sin(PI*u),0x088e87,(1-x*.8)*.6*power,7,t+x*.23);
      }
      strip(solid,48,9,t,u=>{
        const w=sin(u*PI);
        return [curve(u,1.28*w,.93,.11*w),curve(u),0xe0fffa,power*sat(w*4)];
      });
      strip(solid,40,9,t+.2,u=>[curve(u,.83*sin(PI*u),.994,-.14),curve(u,.22*sin(PI*u),1,-.09),0x7dfff1,.79*power*sin(PI*u)]);
      thread(solid,44,u=>curve(u),u=>.078*sqrt(sin(PI*u)),0xe0ffcd,power,0);
      thread(shine,44,u=>curve(u),u=>.24*sqrt(sin(PI*u)),0x79ffd4,power*.84);
      thread(shine,40,u=>curve(u,-.11,1,.018),u=>.029*sin(PI*u),white,power);
      for(let j=0;j<4;j++){
        const loc=u=>curve(u,.53+j*.3,1.03+j*.04,.08*sin(u*PI*3+j));
        thread(shine,34,loc,u=>.021+.014*sin(PI*u),j===1?0xffda65:0x2dffad,u=>power*sin(PI*u));
      }
      for(const u of [0,.56,1])flare(curve(u),u===.56?.39:.58,0xb6ffd3,power*.93,-.48);
    }
    function cut(e){
      const t=e.t,p=groundAt([e.x,0,e.z],e.y||1.13);
      const f=heading(e),l=side(e),sgn=e.lean;
      const point=(u,b=0)=>{
        const v=u*2-1;
        return add(add(add(p,f,v*1.28+(1-v*v)*.35),up,sgn*v*.66+b),l,sgn*v*.92);
      };
      const strength=fade(t,.07,.32);
      strip(solid,18,9,t,u=>[point(u,-.23*sin(PI*u)),point(u,.08*sin(PI*u)),white,.88*strength]);
      thread(shine,18,u=>point(u),u=>.107*sin(PI*u),0xf2ffe9,strength);
      flare(p,1.22,0x82ffd1,fade(t,.02,.26),.52*sgn);
      spray(p,21,t,.47,2.13,1.14,0x53f9a3,f,.76);
      for(let j=0;j<2;j++){
        const u=(t-.045*j)/.48;
        if(u<=0||u>=1)continue;
        thread(shine,28,v=>{
          const a=sgn*(v*3.63+u*4.22)+j*PI;
          return add(add(p,radial(a),(.44+1.12*out(u))*(.71+.24*v)),up,v*.63+.3*u-.5*j);
        },v=>.081*sin(PI*v),j?0x60ffad:0xb1fff5,fade(u,.11,1));
      }
    }
    // One constant light slot avoids recompiling the scene for every cast.
    const lamp=new T.PointLight(0xff902b,0,6.5,2);
    lamp.name="Element bounce";scene.add(lamp);
    function bounce(p,c,power){
      if(!(power>lamp.intensity))return;
      lamp.color.setHex(c);
      lamp.position.set(p[0],max(p[1],ground(p[0],p[2])+.88),p[2]);
      lamp.intensity=power;
      lamp.distance=min(9.8,3.7+sqrt(power)*.82);
    }
    function gather(s){
      const {aim,player:p}=s,k=aim.i,sec=s.time-aim.since;
      if(aim.cancel)return;
      const r=smooth(aim.poseTime!=null?aim.poseTime/.112:sec/.052),c=combat.tint(k);
      const dir=k===3?[p.dirX||0,0,p.dirZ||1]:unit([aim.x-p.x,0,aim.z-p.z]);
      const o=aim.hand||add(groundAt([p.x,0,p.z],1.39),dir,.56);
      const l=cross(dir,up);
      const pulse=r*(.91+.09*sin(sec*28));
      light(glow,o,.94*pulse,c,.29*r);
      bounce(o,c,r*2.1);
      for(let j=0;j<15;j++){
        const a=TAU*j/15-4*sec,u=(rng(j)+sec*2.2)%1;
        const v=add(mul(l,cos(a)),up,sin(a));
        const q=add(add(o,v,.1+u*.74),dir,-.71*u);
        streak(shine,q,add(q,v,.13*u),.032,c,pulse*(1-u));
      }
      for(let j=0;j<2;j++){
        thread(shine,22,u=>{
          const f=TAU*.34*u+j*PI+sec*8;
          return add(add(o,l,.47*pulse*cos(f)),up,.32*pulse*sin(f));
        },u=>.043*sin(u*PI),c,pulse);
      }
      flare(o,.36*pulse,c,r,sec*3);
    }
    const frame={};
    const art={models,floor,mist,glow,solid,shine,groundAt,plane,sprite,strip,thread,streak,
      light,flare,crystal,leaf,spray,decal,bounce,add,sub,mul,blend,cross,unit,
      radial,up,side,heading,rng,smooth,out,sat,fade,frame};
    let combat=makeCombatArt(art);
    const styles=new Map([[globalThis.Grande?.hero,combat]]);
    function draw(events,state=null){
      const a=camera.matrixWorld.elements;
      right=[a[0],a[1],a[2]];top=[a[4],a[5],a[6]];eye=[a[8],a[9],a[10]];
      models?.begin();
      for(const b of streams)b.begin();
      lamp.intensity=0;
      Object.assign(frame,{right,top,eye,darkness:0,player:state?.player});
      weave?.update(state);
      let active=!!(state?.aim||state?.shots?.length||state?.player?.barrierTime>0);
      if(state?.aim)gather(state);
      if(state)combat.field(state);
      for(const e of events){
        if(e.t<0||e.t>=e.life)continue;
        const style=styles.get(e.hero)||combat;
        if(e.kind!=="residue"&&e.kind!=="number"&&e.kind!=="bead"&&e.kind!=="gain")active=true;
        if(style.intercept?.(e))continue;
        if(e.kind==="element-flight"){
          if(e.i===1&&style.ric)style.charm(e);
          else if(e.sk?.id==="N01")style.compression(e);
          else if(e.sk?.id==="N02")style.piercingRound(e);
          else if(e.sk?.id==="N06")style.heavyShot(e);
          else if(e.i===0)emberFlight(e);
          else if(e.i===1)iceFlight(e);
          else windFlight(e);
        }else if(e.kind==="element-hit"){
          if(e.i===1&&style.ric)style.seal(e);
          else if(e.sk?.id==="N02")style.piercingImpact(e);
          else if(e.sk?.id==="N06")style.heavyImpact(e);
          else if(e.i===0)eruption(e);
          else if(e.i===1)pierce(e);
          else cut(e);
        }else style.draw(e);
      }
      models?.finish();
      finish?.prepare(active,frame.darkness);
      for(const b of streams)b.finish();
    }
    return {draw,ready,
      preload(renderer){
        // Link once for the common program, retaining the original materials
        // so WebGLRenderer can reuse the program on the first real attack.
        renderer.compile(floor.mesh,camera,scene);
        finish?.preload(renderer);
        // Upload one field texture at a time in idle slots after decoding.
        // The ordinary render path also handles an immediate first attack.
        const {whenIdle}=CoastPlatform.browser;
        if(whenIdle&&renderer.initTexture){
          ready.then(()=>{
            const queue=Object.keys(maps).map(key=>uniforms[maps[key]].value);
            const warm=()=>{
              if(disposed||!queue.length||renderer.getContext().isContextLost())return;
              renderer.initTexture(queue.shift());
              if(queue.length)whenIdle(warm);
            };
            whenIdle(warm);
          },()=>{});
        }
      },
      // Install only the standby body's material hook. Keep the in-flight
      // spells, weapon effects and shared animation clock on the active hero.
      prepareRunner(actor){weave?.bind(actor,actor.name.toLowerCase());},
      bind(actor){
        const id=globalThis.Grande?.hero;
        if(!styles.has(id))styles.set(id,makeCombatArt(art));
        combat=styles.get(id);
        weave?.bind(actor);
      },
      render(renderer){if(finish)finish.render(renderer);else renderer.render(scene,camera);},
      stats(){
        const extra=models?.stats();
        return {calls:streams.filter(b=>b.i>0).length+(extra?.calls||0),
          triangles:streams.reduce((v,b)=>v+b.i,0)/3+(extra?.triangles||0),
          clipped:streams.some(b=>b.trimmed)||!!extra?.clipped,
          bloom:finish?.stats(),light:lamp.intensity};
      },
      dispose(){disposed=true;finish?.dispose();weave?.dispose();models?.dispose();lamp.removeFromParent();streams.forEach(b=>b.dispose());Object.values(uniforms).forEach(u=>u.value.dispose());}
    };
  }
  return {create};
})();
