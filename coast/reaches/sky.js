"use strict";
function reachWeather(T,scene,P){
  const cold=P.meta.id==="north-ebisdo",purple=P.campus||P.meta.id==="star",warm=P.meta.id==="kiln"||P.meta.id==="bell";const skyMap=new T.TextureLoader().load(MeridianSky);
  skyMap.colorSpace=T.SRGBColorSpace;skyMap.wrapS=T.MirroredRepeatWrapping;
  const sky=new T.Mesh(new T.SphereGeometry(380,48,28),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{clouds:{value:skyMap}},
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;uniform sampler2D clouds;
      float rnd(float n){return fract(sin(n*43.93)*8483.653);}
      float noise(float t){return mix(rnd(floor(t)),rnd(floor(t)+1.),smoothstep(0.,1.,fract(t)));}
      void main(){
        vec3 d=normalize(dir);float v=asin(d.y);
        vec3 c=textureLod(clouds,vec2(atan(d.x,d.z)*.63662+.3,clamp(.268+.76*v,.01,.999)),.28).rgb;
        c=mix(c,vec3(.03,.157,.55),smoothstep(.68,1.51,v));
        gl_FragColor=vec4(${cold?"mix(c*vec3(.27,.45,.58),vec3(.09,.18,.22),.44)":purple?"mix(c*vec3(1.06,.61,.96),vec3(.82,.47,.66),.19)":warm?"c*vec3(1.03,.68,.54)":"c"},1.);
        vec3 fog=${P.campus?"vec3(.56,.427,.71)":cold?"vec3(.21,.39,.48)":"vec3(.6,.77,.88)"};
        float a=atan(d.x,d.z)+3.14;
        for(int j=0;j<5;j++){
          float r=float(j),z0=a*6.+r*9.8;
          float y=.016-r*.085+noise(z0)*.15+noise(z0*4.)*.051+noise(z0*24.)*.02+noise(z0*85.)*.005;
          vec3 m=mix(fog,fog*vec3(.48,.477,.672),.31+r*.081+noise(z0*12.)*.073);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,m,(1.-smoothstep(y-.006,y,v))*(1.-smoothstep(.015,.176,y-v)));
        }
        gl_FragColor.rgb=mix(gl_FragColor.rgb,fog,smoothstep(.05,.44,-v));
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
        vec2 bd=abs(p-vec2(1.,${(P.deck.maxZ+P.deck.minZ)*.5+.001}))-vec2(${P.F+5.001},${(P.deck.maxZ-P.deck.minZ)*.5+.001});
        float edge=length(max(bd,0.)),w=wave(p)+.42*wave(p*3.);
        vec3 col=mix(vec3(.014,.18,.31),${cold?"vec3(.012,.25,.31)":"vec3(.038,.62,.61)"},.17+.062*w+.51*exp(-edge*.065));
        float light=smoothstep(1.39,1.46,w+sin(17.*p.y+2.*sin(p.x*5.+t)+2.*t)*.51);
        col+=vec3(.6,.73,.76)*light*(.14+.84*pow(1.-v.y,4.));
        col+=vec3(.45,.6,.62)*(1.-smoothstep(.22,.64,edge+.25*w));
        if(${P.campus?"true":"false"})col=vec3(.32,.21,.44);gl_FragColor=vec4(mix(col,vec3(${cold?'.21,.39,.48':'.6,.77,.88'}),1.-exp(-.014*max(0.,length(cameraPosition-pos)-102.))),1.);
        #include <colorspace_fragment>
      }`
  }));
  water.rotation.x=-Math.PI/2;water.position.y=P.campus?-77:-2.21;if(!P.campus)scene.add(water);
  return (t,camera)=>{clock.value=t;sky.position.copy(camera.position)};
}
