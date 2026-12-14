"use strict";

// One ground grid follows the terrain. The fragment shader evaluates distances
// in metres using the very same spell parameters as the hit tests.
function makeSpellView(T,scene,surfaceAt,material,camera){
  const elements=ElementVFX.create(T,scene,surfaceAt,camera);
  const {sin,cos,PI}=Math;
  const uniforms={
    origin:{value:new T.Vector2()},target:{value:new T.Vector2()},heading:{value:new T.Vector2()},
    radius:{value:0},reach:{value:0},kind:{value:0},slope:{value:0},cancelled:{value:false}
  };
  const bed=new T.PlaneGeometry(36,36,36,36).rotateX(-PI/2);
  const indicator=new T.Mesh(bed,new T.ShaderMaterial({transparent:true,depthWrite:false,
    side:T.DoubleSide,uniforms,vertexShader:`
    varying vec2 world;
    void main(){world=(modelMatrix*vec4(position,1.)).xz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
    varying vec2 world;
    uniform vec2 origin,target,heading;
    uniform float radius,reach,slope;
    uniform int kind;
    uniform bool cancelled;
    void main(){
      vec2 p=world-origin;
      float r=length(p), a=dot(p,heading), b=abs(p.x*heading.y-p.y*heading.x);
      float end=reach-a;
      float d=length(world-target)-radius;
      float mark=0.;
      if(kind==1){
        d=max(b-radius,max(-a,-end));
        float notch=abs(end-.34-b*1.1);
        mark=(1.-smoothstep(.075,.135,notch))*step(b,radius*.92)
          + (1.-smoothstep(.028,.057,b))*step(a,reach-radius)*.57;
      }
      if(kind==2)d=max(r-reach,(b-a*slope)/sqrt(1.+slope*slope));
      if(kind==0)mark=1.-smoothstep(.07,.14,abs(length(world-target)-.27));
      float edge=1.-smoothstep(.044,.106,abs(d));
      float inner=1.-smoothstep(-.04,.03,d);
      float ring=1.-smoothstep(.029,.085,abs(r-reach));
      float shine=exp(-abs(d)*3.);
      float alpha=max(ring*.91,max(inner*(.27+.29*shine+.64*mark),edge));
      if(kind==0&&reach>0.){
        float guide=(1.-smoothstep(.027,.074,b))*smoothstep(.86,1.1,a)
          *(1.-smoothstep(-.2,.0,a-length(target-origin)+radius));
        alpha=max(alpha,guide*(.27+.4*step(.45,fract(a*1.48))));
      }
      if(alpha<.01)discard;
      vec3 band=cancelled?vec3(.68,.035,.062):vec3(.045,.76,.82);
      vec3 line=cancelled?vec3(.94,.12,.14):vec3(.75,1.,.96);
      gl_FragColor=vec4(mix(band,line,clamp(edge+ring*.73+mark,0.,1.)),alpha);
    }`}));
  indicator.frustumCulled=false;indicator.renderOrder=6;indicator.visible=false;scene.add(indicator);
  let anchor="";
  function preview(a,p){
    indicator.visible=!!a;if(!a)return;
    const sk=Rift.skills[a.i],end=Rift.aim(sk,p,a.x,a.z);
    const scale=Math.max(1,(sk.range+(sk.radius||sk.width/2||0)+1)/18);
    const cx=Math.round(p.x),cz=Math.round(p.z),key=cx+"/"+cz+"/"+scale;
    if(anchor!==key){
      anchor=key;indicator.position.set(cx,0,cz);indicator.scale.set(scale,1,scale);
      const v=bed.attributes.position;
      for(let i=0;i<v.count;i++)v.setY(i,surfaceAt(cx+v.getX(i)*scale,cz+v.getZ(i)*scale)+.19);
      v.needsUpdate=true;
    }
    uniforms.origin.value.set(p.x,p.z);uniforms.target.value.set(end.x,end.z);
    uniforms.heading.value.set(end.ux,end.uz);
    uniforms.radius.value=sk.radius||sk.width/2||0;
    uniforms.reach.value=sk.range;uniforms.cancelled.value=!!a.cancel;
    uniforms.kind.value=sk.shape==="line"?1:sk.shape==="fan"?2:0;
    uniforms.slope.value=Math.tan((sk.angle||0)*PI/360);
  }

  // The lock fills against the same interval as the next automatic attack.
  const lock=new T.Mesh(new T.PlaneGeometry(2,2).rotateX(-PI/2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{charge:{value:0},heat:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      uniform float charge,heat;
      float line(float d,float w){return 1.-smoothstep(w,w+max(.01,fwidth(d)),abs(d));}
      void main(){
        float r=length(v);
        float a=atan(v.x,v.y);
        float k=fract(a/6.283185+.5);
        float ring=line(r-.831,.016);
        float mark=abs(fract(k*4.+.5)-.5);
        float jewel=1.-smoothstep(.074,.108,abs(r-.857)+mark*2.15);
        float tick=line(r-.736,.041)*smoothstep(.92,1.,cos(a*24.));
        float fill=1.-smoothstep(charge,charge+.022,k);
        vec3 tint=mix(vec3(1.,.79,.35),vec3(1.,.33,.11),heat);
        vec3 c=mix(vec3(.28,.163,.065),tint,fill);
        gl_FragColor=vec4(mix(c,vec3(1.,.935,.65),jewel),.78*ring+.93*jewel+tick*.84*fill);
      }`
  }));
  function strip(span,bend){
    const g=new T.BufferGeometry(),positions=[],indices=[];
    for(let i=0;i<=64;i++){
      const v=i/32-1,x=bend(v),z=v*span;
      positions.push(x,0,z,x-Math.max(.007,(1-v*v)*.54),.045,z);
      if(i)indices.push(i*2-2,i*2-1,i*2,i*2,i*2-1,i*2+1);
    }
    g.setAttribute("position",new T.Float32BufferAttribute(positions,3));g.setIndex(indices);
    return g;
  }
  const chevron=strip(1,v=>-Math.abs(v)*.82);
  const facing=new T.Mesh(chevron,material("#ffe6a1",.98));
  facing.scale.set(.57,1,.43);scene.add(facing,lock);
  const shield=new T.Mesh(new T.SphereGeometry(1,32,20),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time:{value:0}},
    vertexShader:`varying vec3 n;varying vec3 pos;
      void main(){pos=position;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 n;varying vec3 pos;uniform float time;
      void main(){
        float rim=pow(1.-abs(normalize(n).z),1.87);
        float band=pow(.5+.5*sin(pos.y*13.-time*4.),19.);
        vec2 xy=vec2(atan(pos.z,pos.x)*3.82,pos.y*4.1);
        vec2 a=fract(xy*vec2(1.,.57735)) * vec2(1.,1.732)-vec2(.5,.866);
        vec2 b=fract(xy*vec2(1.,.57735)+.5) * vec2(1.,1.732)-vec2(.5,.866);
        vec2 d=abs(dot(a,a)<dot(b,b)?a:b);
        float grid=smoothstep(.454,.49,max(d.x,dot(d,vec2(.5,.866))));
        float arc=smoothstep(.25,.99,cos(pos.y*9.+time*3.+pos.x*4.));
        float alpha=.044+rim*.86+band*.13+grid*(.026+arc*.3);
        gl_FragColor=vec4(mix(vec3(.11,.67,.89),vec3(.78,1.,.97),rim+.41*arc),alpha);
      }`
  }));
  scene.add(shield);
  return (s,p,prey,atlas)=>{
    preview(!atlas&&s.aim,p);
    facing.visible=!atlas&&!s.aim;lock.visible=!atlas&&!!prey;
    const angle=Math.atan2(p.dirZ,p.dirX);
    facing.position.set(p.x+1.4*p.dirX,surfaceAt(p.x,p.z)+.25,p.z+1.4*p.dirZ);
    facing.rotation.y=-angle;
    if(lock.visible){
      lock.position.set(prey.x,surfaceAt(prey.x,prey.z)+.21,prey.z);
      lock.scale.setScalar(prey.site.size*1.52);
      lock.material.uniforms.charge.value=1-Math.min(1,p.shotCd/(p.swing?.period||1));
      lock.material.uniforms.heat.value=prey.heat>0?1:0;
    }
    shield.visible=!atlas&&p.shield>0;
    shield.position.set(p.x,surfaceAt(p.x,p.z)+1.17,p.z);shield.scale.set(1.09,1.38,1.09);
    shield.material.uniforms.time.value=s.time;

    elements.draw(atlas?[]:s.effects,atlas?null:s);
  };
}
