"use strict";

// Indicators share the simulation's radius and endpoint. The line behind
// the returning ring is a prediction only; its end follows the actual player.
globalThis.CrosswakeMarks=(()=>{
  const vertexShader=`
    varying vec2 v,world; void main(){
      v=position.xz;
      world=(modelMatrix*vec4(position,1.)).xz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`;
  const fragmentShader=`
    varying vec2 v,world;
    uniform vec3 tint;
    uniform float mode,now,progress,alpha,ratio;
    float band(float pos, float width){
      float aa=max(fwidth(pos),.0001);
      return 1.-smoothstep(width-aa*.32,width+aa,abs(pos));
    }
    void main(){
      float d=length(v), a=atan(v.y,v.x);
      float k=0., core=0.;
      if(mode<1.){
        float aa=fwidth(d);
        float tick=abs(fract(a*7.63944+.5)-.5);
        k=band(d-.93,.009)*.82+band(d-.957,.002)*.68+
           band(tick,.038)*step(.865,d)*step(d,.91)*.56;
        if(mode<.1){
          k+=step(d,.93)*(.09+.11*d*d);
          core=band(d-.92*progress,.009);
          k+=step(d,.92*progress)*(.18+.12*d);
        }else if(mode<.3){
          k+=step(d,.93)*(.06+.11*d*d)+band(d-.854,.004)*.37;
          core=band(abs(fract(a*.63662+now*.11)-.5)*.48+abs(d-.928),.031);
        }else if(mode<.5){
          k=band(d-.92,.022)*.86+band(d-.807,.011)*.37;
          core=band(abs(d-.92)+abs(fract(a*.63662-.5))*.96,.067);
        }else{
          k=band(d-.92,.012)*.65+band(d-.943,.003)*.72;
          k+=.28*band(d-.89,.02)*band(tick,.042);
          core=band(d-.93,.016)*step(fract(-a/6.283185+.75),progress);
        }
      }else if(mode<3.){
        float y=(v.y+1.)*.5;
        float along=y*ratio;
        float glyph=abs(fract(along*.45-now*.95+.16*abs(v.x))-.5);
        if(mode<1.5){
          k=(.12+.2*pow(abs(v.x),3.))+.52*band(abs(v.x)-.97,.022);
          k+=step(y,progress)*.19;
          core=.74*band(y-progress,.009)+.3*band(glyph,.041);
        }else if(mode<2.5){
          k=.11+band(abs(v.x)-.95,.022)*.56;
          core=.48*band(glyph,.03)*(1.-smoothstep(.42,.59,abs(v.x)));
        }else{
          float t=abs(v.x);
          k=.06+.14*smoothstep(.42,.9,t)+band(t-.96,.018)*.44;
          core=.75*band(glyph,.035)*(1.-smoothstep(.4,.67,t))+
            band(v.x,.038)*(.27+smoothstep(.36,.56,fract(along*.63-now*1.93))*.58);
        }
      }else if(mode<3.5){
        float x=abs(v.x);
        float t=(v.y+1.)*.5;
        float w=(.07+.63*sin(3.14159*t))*(1.-progress*.73);
        k=pow(max(0.,1.-x/w),2.)*.92;
        core=band(x,.026)*sin(3.14159*t)+band(x-w*.42,.01)*.36;
      }else{
        k=pow(max(0.,1.-d),2.);
        core=band(d-progress*.91,.018)*.83;
      }
      float fade=clamp((k+core)*alpha,0.,1.);
      if(mode<3.)fade*=1.-smoothstep(${Crosswake.radius-.18},${Crosswake.radius+.01},length(world));
      if(fade<.006)discard;
      gl_FragColor=vec4(mix(tint,vec3(1.),clamp(core,0.,1.)),fade);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  function create(T,scene) {
    const geo=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2),layer=new T.Group();
    layer.name="潮线与预警";scene.add(layer);
    const planes=[];
    let used=0,now=0;
    function mark(x,z,sx,sz,y,rot,mode,tint,alpha,progress) {
      if(sx<.001||sz<.001||alpha<.005)return;
      let node=planes[used++];
      if(!node){
        const uniforms={mode:{},now:{},progress:{},alpha:{},ratio:{},tint:{value:new T.Color()}};
        node=new T.Mesh(geo,new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,
          transparent:true,depthWrite:false,side:T.FrontSide,toneMapped:false}));
        layer.add(node);planes.push(node);
      }
      node.visible=true;
      node.renderOrder=mode===0||mode===1?6:mode>=3?10:5;
      node.position.set(x,y,z);node.rotation.y=rot;node.scale.set(sx,1,sz);
      const u=node.material.uniforms;
      u.mode.value=mode;u.now.value=now;u.progress.value=progress;u.alpha.value=alpha;
      u.ratio.value=sz/Math.max(sx,.25);u.tint.value.set(tint);
    }
    function disc(p,r,mode,tint,alpha=1,progress=0,y=.033) {
      mark(p.x,p.z,r/.93,r/.93,y,0,mode,tint,alpha,progress);
    }
    function line(p,q,w,mode,tint,alpha=1,progress=0,y=.042){
      const x=q.x-p.x,z=q.z-p.z;
      mark((p.x+q.x)/2,(p.z+q.z)/2,w,Math.hypot(x,z)/2,y,Math.atan2(x,z),mode,tint,alpha,progress);
    }
    function warning(w,k,alpha){
      const c=k<.8?0xff5c45:0xff9d37;
      if(w.circle)disc(w,w.radius,0,c,alpha,k,.052);
      else line(w,{x:w.x+w.ux*w.length,z:w.z+w.uz*w.length},w.half,1,c,alpha,k,.052);
    }
    function draw(match){
      const s=match.state,p=s.player,b=s.blade,a=s.aim;
      now=s.time;used=0;
      if(!s.finish){
        disc(p,.69,.4,p.domain?0xf0adff:0xffe5a2,.91);
        if(p.territory){
          const t=p.territory;
          disc(t,t.radius,.8,p.domain?0xc78cff:0x9971cd,1,(t.until-s.time)/match.cards[0].duration,.038);
        }
        for(const m of s.mobs)if(m.warn)warning(m.warn,1-m.windup/m.warn.duration,1);
        if(a&&!a.cancel){
          const card=match.cards[a.slot];
          if(card.shape==="circle")disc(a,card.radius,.2,card.tint,1);
          else line(p,a,card.width*.5,2,card.tint,1);
        }
        if(b){
          const from=b.stage==="back"?b:b.turn;
          line(from,p,.64,2.8,0x74faff,b.stage==="back"?.81:.98);
          if(b.stage!=="back"){
            disc(b.turn,.75,.2,0x7afcff,.87);
            if(b.stage!=="hold")line(b,b.turn,.15,3,0x7fd2ff,.79);
          }
          disc(b,1.14,4,0x61faff,.6,.51);
        }
      }
      for(const e of s.effects){
        const k=e.t/e.life;
        if(e.kind==="swell")warning(e,1,.86*(1-k)**2);
        if(e.kind==="rush"){
          const dest={x:e.X,z:e.Z};
          line(e,dest,1.12,3,0x73ffe7,1-k,k,.34);
          line(e,dest,.72,3,0xe9fffb,1-k,k,.87);
        }
        if(["catch","turn","edge"].includes(e.kind))
          disc(e,1.24,4,e.kind==="edge"?0xb97aff:0x80eeff,1-k,k,e.kind==="edge"?.1:1.03);
      }
      while(used<planes.length)planes[used++].visible=false;
    }
    return {draw};
  }
  return {create};
})();
