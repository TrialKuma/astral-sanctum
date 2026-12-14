"use strict";

// Hand-authored materials for the field renderer and the inspection scene.
// Colours in the vertex stream are already in display space (the same as the HUD).
const ElementShaders={
  vertex:`
    attribute vec4 tint;
    attribute vec3 effect;
    varying vec2 tex;
    varying vec4 ink;
    varying vec3 params;
    void main(){
      tex=uv;ink=tint;params=effect;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragment:`
    varying vec2 tex;
    varying vec4 ink;
    varying vec3 params;
    uniform sampler2D flowMap,scarMap,pyroMap;
    vec3 frame(float n,vec2 uv){
      vec2 cell=vec2(mod(n,6.),floor(n/6.));
      return texture2D(pyroMap,(cell+clamp(uv,.008,.992))/6.).rgb;
    }
    vec3 fire(float v){
      vec3 c=mix(vec3(.12,.058,.073),vec3(.68,.102,.014),smoothstep(.08,.39,v));
      c=mix(c,vec3(1.,.32,.028),smoothstep(.28,.53,v));
      c=mix(c,vec3(1.,.80,.115),smoothstep(.51,.69,v));
      return mix(c,vec3(1.,1.,.87),smoothstep(.67,.92,v));
    }
    void main(){
      int mode=int(params.x+.5);
      float t=params.y, w=params.z;
      vec2 p=tex*2.-1.;
      float r=length(p), u=tex.x, v=tex.y;
      vec4 c=ink;
      if(mode==1){ // smooth local radiance with no fullscreen bloom
        float x=max(0.,1.-r);
        c.a*=x*x*(1.+.58*x*x);
      }else if(mode==2){ // thin filament
        float f=max(0.,1.-abs(p.y));
        c.a*=f*f*(3.-2.*f);
      }else if(mode==3){ // animated atlas of an advected, billowing volume
        float f=clamp(t,0.,1.)*34.999;
        vec3 vol=mix(frame(floor(f),tex),frame(floor(f)+1.,tex),fract(f));
        float light=vol.z/max(.05,vol.x), temp=vol.y/max(.08,vol.x)+w;
        vec3 soot=mix(vec3(.115,.077,.099),vec3(.548,.413,.345),light*light);
        c.rgb*=mix(soot,fire(temp),smoothstep(.04,.31,temp));
        c.a*=vol.x;
      }else if(mode==4){ // char, fissures and cooling fragments
        vec4 m=texture2D(scarMap,tex);
        float hot=m.g*1.32+m.b*.52;
        float rays=max(0.,2.*m.a-1.);
        float front=smoothstep(-.08,.2,t*6.-r);
        c.rgb=mix(vec3(.089,.044,.082),vec3(.34,.112,.045),m.r*w);
        c.rgb=mix(c.rgb,fire(.18+.8*w*hot),min(1.,hot*1.8*w));
        c.a*=min(1.,.84*m.r+m.b*.4+.48*rays)*front;
      }else if(mode==5){ // flame drawn along a world-space trajectory, u=0 at the head
        vec4 n=texture2D(flowMap,vec2(u*.89-t*.89,v*.59+.17*t));
        float a=abs(p.y+.55*(n.g-.5)+.35*(n.b-.5));
        float q=1.-a-u*.52+(n.b-.48)*(.71+u*.76)+(n.a-.58)*.58;
        c.rgb*=fire(q*.78+.18-.31*u);
        c.a*=smoothstep(.02,.32,q)*(1.-smoothstep(.44,1.,u));
      }else if(mode==6){ // shockwave / rolling dust
        vec4 n=texture2D(flowMap,tex*1.34+vec2(-t*.22,t*.18));
        float d=abs(r-.81+(n.b-.5)*w);
        float rim=pow(max(0.,1.-d*6.2),2.);
        c.a*=(.19+1.62*n.b)*rim*(1.-smoothstep(.94,1.,r));
      }else if(mode==7){ // striated ice vapour / air stream
        vec4 n=texture2D(flowMap,vec2(.63*u-t*.58,v*.87+.17*t));
        float a=max(0.,1.-abs(p.y+(n.g-.5)*.28));
        float f=smoothstep(.21,.88,n.b*.56+n.a*.5+.12*a-u*.28);
        c.a*=f*a*(1.-smoothstep(.5,1.,u))*1.62;
      }else if(mode==8){ // cold spall on the ground
        vec4 m=texture2D(scarMap,tex);
        float veins=m.g+m.b*.37;
        c.rgb=mix(vec3(.076,.28,.54),vec3(.45,.91,1.),clamp(m.r+veins,0.,1.));
        c.rgb+=vec3(.57)*veins;
        c.a*=clamp(.57*m.r+veins+.45*max(0.,m.a*2.-1.),0.,1.)*smoothstep(-.1,.22,t*8.-r);
      }else if(mode==9){ // the bevel of a swept jade blade
        vec4 n=texture2D(flowMap,vec2(u*.79+t*.9,v*.31-t));
        float cut=v+.09*(n.g-.5);
        float thread=sin(cut*43.+u*13.-t*29.+n.b*7.);
        vec3 body=mix(vec3(.008,.17,.245),vec3(.018,.82,.625),smoothstep(.1,.77,cut));
        body+=vec3(.32,.32,.18)*smoothstep(.71,1.,thread)*cut;
        body=mix(body,vec3(.78,1.,.86),smoothstep(.68,.856,cut));
        c.rgb*=body;
        c.a*=smoothstep(.015,.18,cut+.39*(n.b-.5));
      }else if(mode==10){ // radial tongue of fire
        vec4 n=texture2D(flowMap,vec2(.53*v+t*.4,u*.68+t*.84));
        float a=abs(p.y+.72*(n.r-.5)*u);
        float f=1.-a-u*.92+(n.b-.52)*.81;
        c.rgb=fire(.27+f*.78);
        c.a*=smoothstep(.02,.22,f)*(1.-smoothstep(.72,1.,u));
      }else if(mode==11){ // fading, granular mist
        vec4 n=texture2D(flowMap,tex*.61+t*.25);
        c.a*=(1.-smoothstep(.12,1.,r))*(.18+n.b*1.28);
      }else if(mode==12){
        vec2 d=vec2(1.,0.);
        if(r>.001)d=p/r;
        float a=atan(d.y,d.x);
        vec2 spiral=vec2(cos(a-4.*r+t*3.8),sin(a-4.*r+t*3.8));
        vec4 n=texture2D(flowMap,.5+spiral*r*.94);
        float eddy=sin(4.*a-15.*r+13.*t+n.g*3.);
        float ring=pow(max(0.,1.-abs(r-.93)*24.),2.);
        float tips=smoothstep(.38,.96,eddy)*n.a;
        c.rgb=mix(vec3(.014,.082,.18),vec3(.06,.58,.71),tips+.34*n.b);
        c.rgb+=vec3(.44,.88,.86)*(ring+smoothstep(.95,.995,eddy)*n.b*.46);
        c.a*=smoothstep(.022,.18,r)*(1.-smoothstep(.91,1.,r))*(.62+.45*n.a);
      }else if(mode==13){
        float z=sqrt(max(0.,1.-r*r));
        vec4 n=texture2D(flowMap,tex*.78+.18*z+t*.11);
        float v=abs(n.b-.54+.09*(n.a-.5));
        float lava=(1.-smoothstep(.013,.08,v))+.97*smoothstep(.79,.99,r);
        float lit=.6-.31*p.y-.21*p.x;
        c.rgb=mix(vec3(.052,.031,.079),vec3(.58,.209,.12),n.r*lit);
        c.rgb=mix(c.rgb,fire(.36+.47*lava),clamp(lava,0.,1.));
        c.a*=1.-smoothstep(.953,1.,r);
      }else if(mode==15){
        // Turquoise glass shell around a warmer, moving star.
        float z=sqrt(max(0.,1.-r*r));
        float a=atan(p.y,p.x);
        float spiral=sin(3.*a+7.*z-t*30.);
        float veil=smoothstep(.13,.94,r)*(.77+.23*spiral);
        float rim=exp(-140.*(r-.81)*(r-.81));
        c.rgb=mix(vec3(1.,.984,.78),vec3(.044,.61,.72),veil);
        c.rgb+=vec3(.57,.72,.62)*rim;
        c.a*=(1.-smoothstep(.82,1.,r))*(1.-veil*.34);
      }else if(mode==14){
        float rim=smoothstep(.68,.78,r);
        c.rgb=mix(vec3(1.,.29,.055),vec3(.38,.04,.073),rim);
        c.rgb=mix(c.rgb,vec3(1.,.88,.49),1.-smoothstep(.32,.59,r));
        c.a*=1.-smoothstep(.92,1.,r);
      }
      if(c.a<.004)discard;
      gl_FragColor=vec4(c.rgb,min(1.,c.a));
    }`
};
