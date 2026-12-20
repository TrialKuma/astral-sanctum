"use strict";
function meridianCoast(T,scene,craft,collection,light){
  const skyMap=new T.TextureLoader().load(MeridianSky);
  skyMap.colorSpace=T.SRGBColorSpace;skyMap.wrapS=T.MirroredRepeatWrapping;
  const sky=new T.Mesh(new T.SphereGeometry(380,48,28),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{clouds:{value:skyMap}},
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;uniform sampler2D clouds;
      void main(){
        vec3 d=normalize(dir);float v=asin(d.y);
        vec3 c=textureLod(clouds,vec2(atan(d.x,d.z)*.63662+.3,clamp(.068+.97*v,.01,.999)),.28).rgb;
        c=mix(c,vec3(.03,.157,.55),smoothstep(.68,1.51,v));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.renderOrder=-3;scene.add(sky);
  const clock={value:0};
  const water=new T.Mesh(new T.CircleGeometry(369,128),new T.ShaderMaterial({
    uniforms:{t:clock},vertexShader:`varying vec3 pos;
      void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader:`varying vec3 pos;uniform float t;
      float wave(vec2 u){return sin(u.y*.86+sin(u.x*1.2-t*.3)+t*.48)+.54*sin(u.x*.78+u.y*2.3+t*.88)+.35*sin(4.83*u.y-t*.79+sin(u.x*1.71));}
      void main(){
        vec2 p=pos.xz;vec3 v=normalize(cameraPosition-pos);
        vec2 bd=abs(p-vec2(0.,11.5))-vec2(38.2,39.65);
        float edge=length(max(bd,0.)),w=wave(p)+.42*wave(p*3.);
        vec3 col=mix(vec3(.014,.18,.31),vec3(.038,.62,.61),.17+.062*w+.51*exp(-edge*.065));
        float light=smoothstep(1.39,1.46,w+sin(17.*p.y+2.*sin(p.x*5.+t)+2.*t)*.51);
        col+=vec3(.6,.73,.76)*light*(.14+.84*pow(1.-v.y,4.));
        col+=vec3(.45,.6,.62)*(1.-smoothstep(.22,.64,edge+.25*w));
        gl_FragColor=vec4(mix(col,vec3(.64,.843,.918),1.-exp(-.00477*max(0.,length(cameraPosition-pos)-47.))),1.);
        #include <colorspace_fragment>
      }`
  }));
  water.rotation.x=-Math.PI/2;water.position.y=-3.05;scene.add(water);
  const b=craft.batch(),lots=collection(),rand=craft.rand;
  let watch;
  for(let i=0;i<14;i++){
    const a=i*Math.PI/7+.22,d=114+rand()*78,x=d*Math.sin(a),z=d*Math.cos(a);
    const h=rand()*19+9,s=rand()*27+25;
    lots.add("outcrop",x,-9,z,s*1.9,h+7,s*1.4,a);
    for(const dir of [-1,1])lots.add("outcrop",x+dir*s*.57,-12,z+s*.24,s*.88,h*.74+7,s*.97,dir*2);
    if(i%3===1)continue;
    for(let k=-2;k<=2;k++){
      const X=x+k*s*.134,Z=z+rand()*3,H=rand()*10+7,w=rand()*4+6;
      if(i===3&&k===0)watch=new T.Vector3(X,h+H-6,Z);
      lots.add("fort",X,h-13,Z,w,H+9,w,a);
      lots.add(k===0?"spire":"ridge",X,h+H-5,Z,w*1.15,k===0?16:4,w*1.22,a);
      lots.add("cypress",X+3,h-6,Z+4,3,8,3,a);
    }
  }
  for(let i=0;i<10;i++){
    const a=6.28*i/10+.11,d=67+rand()*31;
    b.frame(Math.sin(a)*d,-3.27,Math.cos(a)*d,a*1.4,()=>{
      const r=rand()*1.4+.7;
      b.lathe(0,0,0,[[0,.81*r],[.84*r,1.18*r,0x623924],[.94*r,1.2*r,0xb57e49],[.97*r,0,0x694228]],10);
      b.rod([0,0,0],[0,7*r,0],.064,0x6a4126);
      for(const s of [-1,1]){
        const top=s===-1?6.75:4.6;
        for(let j=0;j<9;j++){
          const p=(u,k)=>[s*r*(.12+u*.226*(1-k)),r*(1.16+k*(top-1.16)),r*Math.sin(u*.349)*.53*(1-k)];
          b.face(p(j,0),p(j+1,0),p(0,1),null,s===-1?0xfff3da:0xe4b983);
        }
      }
    });
  }
  const land=b.end(scene,"海湾与远岸",false);lots.end(land);
  land.traverse(o=>{if(o.isMesh)o.castShadow=false});
  const draw=(t,camera,inside)=>{
    clock.value=t;sky.position.copy(camera.position);water.position.set(camera.position.x,-3.05,camera.position.z);
    land.visible=!inside;water.visible=!inside;
  };
  draw.watch=watch;
  return draw;
}