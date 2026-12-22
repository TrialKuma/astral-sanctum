"use strict";

// A single ground pass for the compass and the short, walkable leg ahead.
function createCoastGuideTrail(T,scene,surfaceAt){
  const count=7,step=1.75,slices=48;
  const geometry=new T.BufferGeometry(),coords=[],indices=[];
  // Slot 0 is a narrow annulus. Each remaining slot is a terrain patch
  // for a single feather. The third coordinate selects its pulse and fade.
  function grid(slot,cols,rows){
    const base=coords.length/3;
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      coords.push(slot?2*i/cols-1:4*i/cols,2*j/rows-1,slot);
      if(i===cols||j===rows)continue;
      const k=base+j*(cols+1)+i;
      indices.push(k,k+1,k+cols+1,k+cols+1,k+1,k+cols+2);
    }
  }
  grid(0,slices,2);
  const ringIndices=indices.length,ringVertices=coords.length/3;
  for(let i=1;i<=count;i++)grid(i,2,2);
  const pos=new T.BufferAttribute(new Float32Array(coords.length),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position",pos);
  geometry.setAttribute("mark",new T.Float32BufferAttribute(coords,3));
  geometry.setIndex(indices);
  const lights=new Float32Array(2*(count+1));
  const material=new T.ShaderMaterial({
    transparent:true,depthTest:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    side:T.DoubleSide,forceSinglePass:true,uniforms:{lights:{value:lights}},
    vertexShader:`
      attribute vec3 mark;
      uniform vec2 lights[${count+1}];
      varying vec3 glyph;
      varying vec2 light;
      void main(){
        glyph=mark;
        light=lights[int(mark.z)];
        gl_Position=light.x>0. ? projectionMatrix*modelViewMatrix*vec4(position,1.) : vec4(2.,2.,2.,1.);
      }`,
    fragmentShader:`
      varying vec3 glyph;
      varying vec2 light;
      void main(){
        float x=abs(glyph.x), y=glyph.y;
        float d,shade;
        if(glyph.z<.5){
          // Four diamonds on the cardinal axes, with a break and a
          // shorter tick at each half-wind. Leave the center untouched.
          x=abs(fract(x+.5)-.5);
          float arc=max(abs(y)-.205,max(.119-x,x-.406)*5.);
          float tick=max(abs(y-.08)-.39,(.468-x)*5.);
          float needle=6.3*x+.565*abs(y-.085)-.47;
          d=min(needle,min(tick,arc));
          shade=.6+.36*y;
        }else{
          // A split swallow-tail with a small floating lozenge behind it.
          float tip=(y+1.34*x-.68)*.6;
          float wing=max(tip,(.06-.60*x-y)*.86);
          float tail=x+.59*abs(y+.41)-.15;
          d=min(wing,tail);
          shade=clamp(1.15+tip*2.65-.22*step(0.,glyph.x),0.,1.);
        }
        float aa=clamp(fwidth(d),.012,.34);
        float core=1.-smoothstep(-.55*aa,.55*aa,d);
        float border=1.-smoothstep(.05,.16+.65*aa,d);
        vec3 gold=mix(vec3(1.,.77,.29),vec3(1.,1.,.93),.58*shade+.42*light.y);
        gl_FragColor=vec4(mix(vec3(.025,.16,.17),gold,core),light.x*mix(.83*border,1.,core));
      }`
  });
  const mesh=new T.Mesh(geometry,material);
  mesh.name="引路 · 金羽与方位刻度";
  mesh.frustumCulled=false;mesh.renderOrder=2;mesh.visible=false;scene.add(mesh);

  const axes=new Float32Array(2*(slices+1));
  for(let i=0;i<=slices;i++){
    const a=i*2*Math.PI/slices;
    axes[2*i]=Math.sin(a);axes[2*i+1]=Math.cos(a);
  }
  let ringX,ringZ,ringR;
  function placeRing(x,z,r){
    if(ringX===x&&ringZ===z&&ringR===r)return;
    ringX=x;ringZ=z;ringR=r;
    const width=Math.min(.39,.275*r);
    for(let j=0;j<3;j++)for(let i=0;i<=slices;i++){
      const radius=r+(j-1)*width;
      const u=x+axes[2*i]*radius,v=z+axes[2*i+1]*radius;
      pos.setXYZ(j*(slices+1)+i,u,surfaceAt(u,v)+.095,v);
    }
    pos.needsUpdate=true;
  }
  // Anchor the spacing at the waypoint. Walking straight changes only
  // intensity, so even the ground samples can stay put as the player moves.
  const anchors=new Float64Array(4*count).fill(Infinity);
  function placeFeather(slot,x,z,dx,dz){
    const a=4*slot;
    if(Math.abs(anchors[a]-x)+Math.abs(anchors[a+1]-z)+
      Math.abs(anchors[a+2]-dx)+Math.abs(anchors[a+3]-dz)<.001)return;
    anchors[a]=x;anchors[a+1]=z;anchors[a+2]=dx;anchors[a+3]=dz;
    const start=ringVertices+9*slot;
    for(let i=start;i<start+9;i++){
      const across=coords[3*i]*.68,along=coords[3*i+1]*.81;
      const u=x+dx*along+dz*across,v=z+dz*along-dx*across;
      pos.setXYZ(i,u,surfaceAt(u,v)+.095,v);
    }
    pos.needsUpdate=true;
  }
  const fade=T.MathUtils.smoothstep;
  let id,opacity=0;
  return function update(plan,time,dt){
    mesh.visible=false;
    if(!plan){opacity=0;return;}
    if(id!==plan.id){id=plan.id;opacity=0;}
    opacity=Math.min(1,opacity+dt*6);
    const {player:p,target,waypoint:w,radius}=plan;
    const distance=Math.hypot(target.x-p.x,target.z-p.z);
    lights.fill(0);
    if(plan.ring&&distance<24){
      placeRing(target.x,target.z,radius);
      lights[0]=opacity*(1-fade(distance,15,24));
      lights[1]=.55+.45*Math.sin(time*2.8);
    }
    let feathers=false;
    if(plan.trail&&w){
      const x=w.x-p.x,z=w.z-p.z,length=Math.hypot(x,z);
      const stop=Math.hypot(w.x-target.x,w.z-target.z)<.12?radius+1:.78;
      // Keep a near feather on the player's side of foreground scenery,
      // and a few farther ones that can reappear past a tower or a tree.
      const near=.85,last=Math.floor((length-stop-near)/step);
      for(let n=last;n>=0&&n>last-count;n--){
        const station=stop+n*step,ahead=length-station;
        const alpha=fade(ahead,near,1.65)*(1-fade(ahead,9.65,12.7));
        if(alpha<.01)continue;
        const slot=n%count,dx=x/length,dz=z/length;
        placeFeather(slot,w.x-dx*station,w.z-dz*station,dx,dz);
        const wave=.5+.5*Math.cos(time*4.25+n*1.49),pulse=wave*wave;
        lights[2*slot+2]=opacity*alpha*(.89+.11*pulse);
        lights[2*slot+3]=pulse;
        feathers=true;
      }
    }
    const start=lights[0]>0?0:ringIndices;
    geometry.setDrawRange(start,(feathers?indices.length:ringIndices)-start);
    mesh.visible=geometry.drawRange.count>0;
  };
}
