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
    ${globalThis.HaartSurfaces?"uniform sampler2D haartMap;":""}
    #ifdef FX_EMISSION
      uniform float layerWeight;
    #endif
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
      ${globalThis.HaartSurfaces&&typeof makeHaartArt==="function"?makeHaartArt.fragment:""}
      if(mode==1){ // smooth local radiance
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
      }else if(mode==16){ // sand bands, darkening as they descend into the eye
        float a=atan(p.y,p.x+.00001);
        float q=a-3.8*r+2.42*t;
        vec4 n=texture2D(flowMap,.5+vec2(cos(q),sin(q))*r);
        float gust=sin(q*5.+2.4*n.g+3.7*n.b);
        float fine=sin(q*28.+n.a*7.+7.*r);
        float lit=.12+.33*n.r+.24*gust+.12*fine+.26*r;
        c.rgb=mix(vec3(.19,.075,.066),vec3(.91,.57,.21),clamp(lit,0.,1.));
        c.rgb+=vec3(.43,.38,.18)*smoothstep(.49,1.,gust)*n.b;
        c.rgb=mix(c.rgb,vec3(.11,.57,.52),.47*smoothstep(.84,1.,r));
        c.rgb*=.52+.48*smoothstep(.0,.32,r);
        c.a*=(.78+.28*n.a)*(1.-smoothstep(.78,1.,r+(.5-n.b)*.19));
      }else if(mode==17){ // ink wash bounded by a brass and silver chapter ring
        float a=atan(p.y,p.x+.00001);
        float q=a+.29*t+1.65*r;
        vec4 n=texture2D(flowMap,vec2(cos(q),sin(q))*r*.95+t*.017);
        float gas=smoothstep(.22,.92,n.b+.12*cos(6.*q+n.g*5.));
        float marks=1.-smoothstep(.005,.016,abs(r-.921));
        float trim=1.-smoothstep(.002,.008,abs(r-.86));
        float inner=1.-smoothstep(.004,.01,abs(r-.697));
        float spokes=1.-smoothstep(.006,.02,abs(sin((a-.18)*3.)));
        float tick=smoothstep(.78,.92,cos(48.*(a-.18)));
        float tooth=tick*step(.86,r)*step(r,.903);
        float lozenge=abs(sin((a-.18)*6.))*.14+abs(r-.784);
        float jewel=1.-smoothstep(.008,.017,abs(lozenge-.059));
        vec3 cold=mix(vec3(.75,.52,.85),vec3(.45,.81,.94),step(.5,w));
        c.rgb=mix(vec3(.035,.015,.084),vec3(.27,.115,.42),gas*(.52+.42*r));
        c.rgb+=cold*(.84*marks+.42*trim+.48*tooth+.58*jewel+.28*inner);
        c.rgb+=vec3(.85,.64,.33)*spokes*(.42*step(.14,r)+.32*step(.7,r));
        c.rgb+=vec3(.15,.07,.23)*gas*gas;
        c.a*=(.69+.24*gas)*(1.-smoothstep(.93,.994,r));
      }else if(mode==18){ // void bead, thin rim with an asymmetric streak of light
        float a=atan(p.y,p.x+.00001),q=a+3.*r+t*3.1;
        vec4 n=texture2D(flowMap,vec2(sin(q),cos(q))*r*.82);
        float rim=pow(max(.0,1.-abs(r-.713)*6.),2.);
        float glint=smoothstep(.15,1.,sin(q+.82));
        c.rgb=mix(vec3(.026,.009,.068),vec3(.21,.038,.45),r*r*n.a);
        c.rgb+=vec3(.74,.51,.91)*rim*(.55+.65*glint);
        c.rgb+=vec3(.62,.15,.83)*smoothstep(.57,.96,r)*n.b;
        c.a*=1.-smoothstep(.72,.99,r);
      }else if(mode==19){ // vermilion charm, gilt borders and diamond seal
        vec2 f=abs(p);
        float edge=max(f.x,f.y);
        float mark=1.-smoothstep(.065,.19,abs(f.x*.84+f.y*1.72-.55));
        mark=max(mark,1.-smoothstep(.075,.17,f.x+f.y*.8));
        mark=max(mark,step(.27,f.y)*(1.-smoothstep(.09,.21,f.x)));
        float line=max(1.-smoothstep(.015,.061,abs(f.y-.76)),step(.84,edge));
        c.rgb=mix(vec3(.66,.021,.064),vec3(1.,.27,.051),u);
        c.rgb=mix(c.rgb,vec3(1.,.73,.24),line);
        c.rgb=mix(c.rgb,vec3(1.,.98,.69),mark);
        c.a*=1.-smoothstep(.935,1.,edge);
      }else if(mode==20){ // the iris in a field opens as the enemy slows
        vec2 d=vec2(p.x,p.y+.13*p.x);
        float opening=.25+.67*smoothstep(.01,.24,t);
        float lid=abs(d.y)/opening+.49*d.x*d.x+.32*abs(d.x);
        float iris=length(vec2(d.x*1.34,d.y*1.06));
        float rays=atan(d.y,d.x+.00001);
        float veins=.5+.5*cos(21.*rays+sin(iris*8.+t*1.6));
        vec3 sclera=mix(vec3(.97,.84,1.),vec3(.51,.14,.78),smoothstep(.13,.83,iris));
        sclera+=vec3(.12,.17,.29)*veins*(1.-smoothstep(.36,.72,iris));
        float slit=abs(d.x+.018*sin(t*3.))+.47*d.y*d.y;
        c.rgb=mix(vec3(.056,.006,.18),sclera,smoothstep(.084,.145,slit));
        c.rgb=mix(c.rgb,vec3(.16,.018,.35),smoothstep(.53,.69,lid));
        c.rgb+=vec3(.74,.46,.94)*(1.-smoothstep(.014,.072,abs(lid-.718)));
        c.rgb+=.81*(1.-smoothstep(.017,.089,length(d+vec2(.17,.17))));
        c.a*=1.-smoothstep(.74,.91,lid);
      }else if(mode==21){ // pressure beam, axial brush streaks and white ridge
        vec4 n=texture2D(flowMap,vec2(u*1.64-t*2.72,v*.47));
        vec4 m=texture2D(flowMap,vec2(u*.53-t*.83,v*1.52+t*.091));
        float folded=abs(p.y+(m.r-.5)*.29+(n.b-.5)*.16);
        float braid=sin(p.y*35.+n.g*3.47+u*6.-t*11.);
        float core=1.-smoothstep(.025,.14,folded);
        float outer=1.-smoothstep(.24,.95,folded+.31*(n.b-.48));
        float streak=.64+.27*braid+.41*n.b;
        c.rgb*=mix(vec3(.64),vec3(1.28),streak);
        c.rgb=mix(c.rgb,vec3(1.42,1.18,.98),core*.81);
        c.a*=outer*(.36+.69*streak)+.54*core;
      }else if(mode==22){ // rippling dark-violet flame skin, cold refraction
        vec4 n=texture2D(flowMap,vec2(u*1.6-t*1.9,v*.58+t*.22));
        float ridge=abs(p.y+(n.g-.5)*.44);
        float hot=1.-smoothstep(.09,.59,ridge+(n.r-.5)*.43);
        vec3 dark=vec3(.044,.009,.117);
        c.rgb=mix(dark,vec3(.287,.037,.475),n.b);
        c.rgb=mix(c.rgb,vec3(.656,.224,1.),hot);
        c.rgb+=vec3(.23,.48,.88)*smoothstep(.68,.93,n.b);
        c.a*=1.-smoothstep(.41,.96,ridge+(n.b-.5)*.64);
      }else if(mode==23){ // the hot edges of a cooling linear gouge
        vec4 n=texture2D(flowMap,vec2(u*3.83,v*.91));
        vec4 fine=texture2D(flowMap,vec2(u*13.68,v*1.63));
        float slit=abs(p.y+.38*(n.r-.5)+.3*(fine.g-.5));
        float vein=1.-smoothstep(.019,.18,slit);
        float heated=vein*(.54+fine.b*.57)*w;
        float edge=1.-smoothstep(.022,.113,abs(slit-.32+n.b*.16));
        c.rgb=mix(vec3(.07,.028,.045),vec3(.39,.129,.053),fine.b*.59);
        c.rgb=mix(c.rgb,fire(.22+.69*heated),min(1.,heated+.52*edge*w));
        c.a*=(1.-smoothstep(.15,.94,slit+.28*(n.g-.5)))*smoothstep(-.04,.04,u)*(1.-smoothstep(.86,1.,u));
      }else if(mode==24){ // directional residual marks, tint from the spell
        vec4 m=texture2D(scarMap,tex);
        float rays=max(.0,2.*m.a-1.);
        float veins=smoothstep(.08,.81,m.g+m.b*.47);
        float dust=clamp(.69*m.r+.54*rays+.56*veins,0.,1.);
        c.rgb=mix(c.rgb*.13,c.rgb,veins*(.31+.92*w)+.38*w*rays);
        vec4 n=texture2D(flowMap,tex*4.09);
        c.rgb*=.63+.41*n.b;
        c.a*=dust*(1.-smoothstep(.65,1.,r+(n.r-.5)*.11));
      }else if(mode==25){ // the heads of a burning paper seal
        float f=abs(p.y);
        float n=texture2D(flowMap,vec2(u,v*.86+t*.6)).r;
        c.rgb=fire(.18+.67*(1.-f)+.26*(n-.3));
        c.a*=smoothstep(.0,.43,u)*(1.-smoothstep(.47,1.,f));
      }else if(mode==26){ // ballistic stone chips, warm seams under a dark crust
        vec4 n=texture2D(flowMap,tex*.78+t*.037);
        float edge=max(abs(p.x-.18*p.y),max(abs(.78*p.y+.66*p.x),abs(.91*p.y-.34*p.x)));
        float shade=.35+.65*(1.-p.x*.31-p.y*.46)*n.b;
        float vein=1.-smoothstep(.012,.066,abs(n.a-.543+.06*n.b));
        c.rgb=mix(vec3(.082,.053,.066),vec3(.48,.32,.23),clamp((shade-.42)*1.53,0.,1.));
        c.rgb+=vec3(1.,.54,.09)*w*(.76*vein+.47*smoothstep(.58,.86,edge));
        c.a*=1.-smoothstep(.73,.92,edge+.21*(n.b-.53));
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
      // Emission is expressed in radiance, independently of how much of a
      // surface the base translucent pass covers. Preserve values above one
      // in the floating-point target before mip generation.
      float peak=max(c.r,max(c.g,c.b));
      float edge=smoothstep(.57,1.,peak);
      float core=mode==2||mode==19||mode==9||mode==21||mode==22?1.64:
        mode==3||mode==5||mode==10?1.35:.69;
      vec3 radiance=c.rgb*(1.+core*edge*edge);
      #ifdef FX_EMISSION
        float weight=layerWeight;
        if(mode==3)weight*=.18+.32*smoothstep(.46,.99,c.g);
        if(mode==6||mode==7||mode==11)weight*=.24;
        gl_FragColor=vec4(max(vec3(0.),radiance*edge*weight),min(1.,c.a));
      #else
        c.rgb+=c.rgb*pow(min(1.,peak),4.)*edge*(.084*core);
        gl_FragColor=vec4(c.rgb,min(1.,c.a));
      #endif
    }`
};
