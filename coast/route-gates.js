"use strict";

// A lip of the rising sea. Position in metres along the crossing, so the
// current, seal and response keep their scale on both a rope bridge and a bar.
globalThis.createRouteGates=function(T,scene,world,detail){
  const light=detail==="light";
  const rows=world.bridges.map(b=>{
    const a=world.crossing(b,.5-.1/b.length),z=world.crossing(b,.5+.1/b.length);
    // The centre of the path can be a bend. Bisect its two tangents.
    const angle=Math.atan2(a.dx+z.dx,a.dz+z.dz);
    return {b,mid:world.crossing(b,.5),span:world.widthAt(b,.5)+.5,
      angle,dx:Math.sin(angle),dz:Math.cos(angle),slope:(z.y-a.y)/.2};
  });
  if(world.uplands?.wards)rows.push(...world.uplands.wards);
  if(!rows.length)return;

  // One repeatable current field, shared across crossings. Mipmaps keep the
  // fine streams from sparkling in the distance. No deferred model or image.
  const clock={value:0};
  let field,sheet,wash,droplets;
  function prepare(){
    const bytes=new Uint8Array(128*128*4);
    let seed=716;
    for(let i=0;i<bytes.length;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      bytes[i]=seed>>>24;
    }
    field=new T.DataTexture(bytes,128,128);
    field.wrapS=field.wrapT=T.RepeatWrapping;
    field.magFilter=T.LinearFilter;field.minFilter=T.LinearMipmapLinearFilter;
    field.generateMipmaps=field.needsUpdate=true;
    sheet=new T.PlaneGeometry(1,4,light?44:88,light?8:16).translate(0,1.92,0);
    wash=new T.PlaneGeometry(1,3.2).rotateX(-Math.PI/2);

    // Camera-facing spray, all drops in one draw. Shared with the light path.
    droplets=new T.BufferGeometry();
    const data=[],indices=[];
    for(let i=0;i<(light?46:96);i++){
      const x=(i*.618034+.037)%1-.5,r=(i*.754878+.12)%1;
      for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]])data.push(x,r,(i*.317+.4)%1,u,v);
      const k=i*4;indices.push(k,k+1,k+2,k,k+2,k+3);
    }
    const spray=new T.InterleavedBuffer(new Float32Array(data),5);
    droplets.setAttribute("position",new T.InterleavedBufferAttribute(spray,3,0));
    droplets.setAttribute("uv",new T.InterleavedBufferAttribute(spray,2,3));
    droplets.setIndex(indices);
  }
  const wave=`
    uniform float age,span,fade,release,acrossSlope,bankHeight;
    uniform vec2 impact;
    float crest(float x){
      float u=x/span;
      float swell=sin(x*1.36-.89*age+.5*sin(2.9*x+age));
      float fringe=sin(3.2*x+1.48*age)+.54*sin(6.45*x-1.95*age);
      float peaks=exp2(-78.*(abs(u)-.342)*(abs(u)-.342));
      float nose=exp2(-50.*u*u);
      return bankHeight*(1.85+.81*peaks+.77*nose+.24*swell+.115*fringe)
        *(1.-.83*smoothstep(.412,.52,abs(u)));
    }
    float ring(vec2 p){
      float r=length(p-vec2(impact.x,1.04));
      float d=r-impact.y*4.9;
      return (exp2(-27.*d*d)+.52*exp2(-75.*(d+.48)*(d+.48)))
        *(1.-smoothstep(.18,1.26,impact.y));
    }`;
  const water=`
    uniform sampler2D currents;
    varying vec2 point;
    vec3 field(vec2 p){return texture2D(currents,p/128.).rgb;}
    float ink(float f,float w,float aa){return 1.-smoothstep(max(0.,w-aa),w+aa,abs(f));}
    const vec3 deep=vec3(.006,.068,.141),lagoon=vec3(.005,.56,.64);
    const vec3 ice=vec3(.66,1.,.97),sun=vec3(1.,.765,.32);`;
  const output=`
    gl_FragColor=vec4(col,clamp(alpha*fade,0.,1.));
    #include <colorspace_fragment>
  }`;
  const faceVertex=wave+`
    varying vec2 point;
    varying float lip;
    void main(){
      float x=(uv.x-.5)*span,v=uv.y;
      // Open from the centre. The path is already traversable here.
      float fall=smoothstep(0.,.52,release-.91*abs(x/span));
      lip=crest(x)*(1.-fall);
      float y=v*lip-.10*(1.-v);
      point=vec2(x,y);
      float drift=.38*v*v+.13*sin(2.34*x+.8*age-2.2*y)*v+.09*cos(4.*y-2.7*age+.82*x);
      float bend=.22+.78*smoothstep(.76,1.65,length(point-vec2(0.,1.31)));
      float z=.58+bend*(drift-.09)+.24*ring(point);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y+x*acrossSlope,z,1.);
    }`;
  const facePixel=wave+water+`
    varying float lip;
    uniform float foreground,heroX,sigil;
    void main(){
      float x=point.x,y=point.y,t=age;
      float bank=1.-smoothstep(.466,.5,abs(x/span));
      float pulse=ring(point);
      float h=y-1.33*t;
      float twist=.13*sin(2.3*x+2.4*y-t)+.055*cos(5.7*x-3.2*y+t*.92);
      vec3 flow=field(vec2(x+twist,h*.63)*1.87);
      vec3 veins=field(vec2((x+twist+.19*flow.g)*6.,h*2.2));
      vec3 mist=field(vec2((x+.16*flow.r+twist)*14.,h*6.9));
      float light=.53*flow.r+.34*veins.g+.13*mist.b;
      float slit=ink(light-.54,.018,.015+fwidth(light));
      float silk=ink(flow.b-.45+.26*(veins.r-.5),.014,.014+fwidth(flow.b));
      float root=1.-smoothstep(.0,.44,y-.18*mist.r);
      float rim=lip-y-.115*mist.g-.22*veins.r;
      float froth=1.-smoothstep(-.02,.29,rim);
      float edge=ink(rim-.035,.032,.038+fwidth(rim));
      vec3 col=mix(deep,lagoon,smoothstep(.18,.86,light+.13*y-.11));
      col+=vec3(.14,.57,.57)*(.36*slit+.62*silk+.42*light*light);
      col+=ice*(.74*edge+froth*(.06+.63*mist.r)+root*(.29+.58*mist.b)+pulse*.76);
      float alpha=(.39+.23*light+.18*silk+.12*slit+.39*froth+.38*root+.28*pulse)*smoothstep(-.14,.06,rim);
      // Interrupted gilt arcs and a glint from the compass rose, held in
      // the current. Dimensions are independent of bridge width.
      vec2 q=point-vec2(0.,1.31+.067*sin(t*1.81));
      float d=length(q),aa=max(.008,.65*fwidth(d));
      float cut=abs(q.x*.92+q.y*.392);
      float arc=ink(d-.72,.014,aa)*smoothstep(.12,.265,cut);
      arc+=ink(d-.806,.009,aa)*smoothstep(.36,.56,abs(q.y));
      vec2 star=abs(q);
      float rose=ink(star.x+star.y*.62-.27,.022,aa);
      float ray=ink(min(star.x,star.y),.013,aa)*(1.-smoothstep(.5,.95,d));
      float gem=1.-smoothstep(.125-aa,.125+aa,star.x+star.y*.53);
      float seal=sigil*max(max(arc,rose),max(gem,ray));
      col=mix(col,vec3(1.,.84,.47)+ice*.42*gem,min(1.,seal));
      col+=sun*sigil*(.44*exp2(-24.*d*d)+.09*exp2(-94.*(d-.72)*(d-.72)));
      alpha=max(alpha,seal);
      // When orbiting from the far shore keep the caster visible.
      alpha*=bank*(1.-.69*foreground*(1.-smoothstep(.48,1.27,abs(x-heroX))));
      `+output;
  const washVertex=wave+`
    varying vec2 point;
    uniform float slope;
    void main(){
      float x=(uv.x-.5)*span,z=(.5-uv.y)*3.2+.43;
      point=vec2(x,z-.43);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(x,.085+z*slope+x*acrossSlope,z,1.);
    }`;
  const washPixel=wave+water+`
    void main(){
      float x=point.x,z=point.y;
      vec3 ripple=field(vec2(x*2.41,z*3.7+age*.56));
      vec3 speck=field(point*8.46+ripple.rg-.8*age);
      float lip=abs(z)+.32*(ripple.g-.5)+.14*(speck.g-.5);
      float wet=1.-smoothstep(.2,1.35,lip);
      float foam=ink(lip-.23-.08*sin(age*3.45-x*1.9),.035,.073+fwidth(lip));
      float pulse=ring(vec2(x,z));
      float glow=1.-smoothstep(0.,.51,lip);
      vec3 col=mix(deep,lagoon,.22+.73*glow);
      col+=ice*(foam*.63+glow*(.14+.75*speck.r)+pulse*.42);
      float alpha=(wet*.51+foam*.29+glow*.37)*(1.-smoothstep(.435,.5,abs(x/span)))*(1.-release);
      `+output;
  const dropVertex=wave+`
    varying vec2 v;
    varying float shine;
    void main(){
      float r=position.y,life=fract(age*(.36+.26*r)+position.z);
      float x=position.x*span+.21*sin(5.*r+life*5.)+release*position.x;
      float y=life*(crest(x)+.41+1.14*r)+release*(1.36+r-2.*release);
      float z=.43+.73*sin(6.28*(r+life*.45));
      float scale=(.025+.035*r)*smoothstep(0.,.13,life)*(1.-smoothstep(.74,1.,life));
      vec4 p=modelViewMatrix*vec4(x,y+x*acrossSlope,z,1.);
      p.xy+=uv*scale*vec2(.73,1.18+1.87*position.z);
      v=uv;shine=1.-smoothstep(.445,.51,abs(x/span));
      gl_Position=projectionMatrix*p;
    }`;
  const dropPixel=`
    uniform float fade;
    varying vec2 v;
    varying float shine;
    void main(){
      float d=length(v);
      float alpha=(1.-smoothstep(.14,.94,d))*shine;
      vec3 col=vec3(.8,1.,.97);
      `+output;
  function mount(row){
    if(!field)prepare();
    const root=new T.Group();
    root.name=row.b.name+" · 潮封";
    const uniforms={age:clock,release:{value:0},sigil:{value:1},span:{value:row.span},currents:{value:field},fade:{value:1},
      impact:{value:new T.Vector2(0,2)},slope:{value:0},acrossSlope:{value:0},
      bankHeight:{value:!row.shoulder||row.branch?1:.58},heroX:{value:0},foreground:{value:0}};
    function add(name,geometry,vertexShader,fragmentShader,order){
      const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,
        side:T.DoubleSide,depthWrite:false,forceSinglePass:true});
      const mesh=new T.Mesh(geometry,mat);
      mesh.name=name;mesh.renderOrder=order;
      // The vertex shaders expand in local metres, not unit plane space.
      mesh.boundingSphere=new T.Sphere(new T.Vector3(0,1.6,.45),Math.hypot(row.span/2,3.2));
      root.add(mesh);
    }
    add("返潮",wash,washVertex,washPixel,1);
    add("逆流",sheet,faceVertex,facePixel,2);
    if(!row.shoulder||row.branch)add("飞沫",droplets,dropVertex,dropPixel,3);
    root.position.set(row.mid.x,row.mid.y,row.mid.z);
    scene.add(root);
    Object.assign(row,{root,uniforms});
  }
  function update(game,atlas,covered,camera){
    const {player,reach,court,dwelling,time}=game.state;
    const indoor=reach?.isolated||court?.inside||dwelling?.inside;
    clock.value=time;
    for(const row of rows){
      const {b,mid,dx,dz,span}=row;
      const x=player.x-mid.x,z=player.z-mid.z,distance=x*x+z*z;
      // Permanent architecture takes precedence over a field on an open road.
      const grass=row.shoulder&&!row.branch;
      const display=!atlas&&!indoor&&b!==covered&&distance<(grass?22*22:105*105)&&(!b.gate||game.opened());
      const direction=display?game.passageLock(b):0;
      if(!direction){
        if(!row.root)continue;
        // The visual tail belongs only to an unlock witnessed nearby. Never
        // leave it in the atlas, teleport destination or loaded city arch.
        if(!display||distance>30*30||!game.state.running)row.cleared=undefined;
        else if(row.direction)row.cleared=time;
        row.direction=0;
        const age=row.cleared===undefined ? -1 : time-row.cleared;
        row.root.visible=age>=0&&age<.65;
        if(row.root.visible){
          const u=row.uniforms;
          u.release.value=age/.65;
          u.fade.value=1-T.MathUtils.smoothstep(age,.16,.65);
          u.sigil.value=grass?0:1-T.MathUtils.smoothstep(age,0,.13);
        }else row.cleared=undefined;
        continue;
      }
      if(!row.root)mount(row);
      const {root,uniforms:u}=row;
      root.visible=true;
      if(row.direction!==direction){
        row.direction=direction;
        row.cleared=undefined;u.release.value=0;
        root.rotation.y=row.angle+(direction<0?Math.PI:0);
        u.slope.value=direction*row.slope;
        u.acrossSlope.value=direction*(row.roll||0);
        row.last=-Infinity;row.touch=false;
      }
      u.fade.value=1-(grass?T.MathUtils.smoothstep(distance,9*9,22*22):T.MathUtils.smoothstep(distance,82*82,105*105));
      const across=(x*dz-z*dx)*direction,near=Math.abs(x*dx+z*dz);
      u.heroX.value=across;
      const touching=near<(row.touch ? .53 : .24)&&Math.abs(across)<span*.5;
      const hit=u.impact.value;
      if(time<row.last){row.touch=false;row.last=-Infinity;}
      if(touching&&(!row.touch||time-row.last>.7&&Math.abs(hit.x-across)>1.35)){
        hit.x=across;row.last=time;
      }
      row.touch=touching;
      hit.y=Math.min(2,Math.max(0,time-row.last));
      const back=camera?((camera.position.x-mid.x)*dx+(camera.position.z-mid.z)*dz)*direction:0;
      u.foreground.value=T.MathUtils.smoothstep(back,.15,1.2)*(1-T.MathUtils.smoothstep(near,1.2,4.1));
      // At the centre the glint would sit directly on the player's head.
      u.sigil.value=grass?0:.24+.76*T.MathUtils.smoothstep(x*x+z*z,.15,2.6);
    }
  }
  return {update};
};
