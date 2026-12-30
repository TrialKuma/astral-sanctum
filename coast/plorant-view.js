"use strict";

// Only the non-interactive crystals outside the old pavement can obstruct a
// new slope. Allow for the camera behind a traveller at the foot of a spire.
function plorantOverhang(r,a,slopes){
  if(!slopes||a.kind!=="cluster"&&a.kind!=="pillar"||r.contains(a.x,a.z))return false;
  const X=r.x+a.x,Z=r.z+a.z,reach=Math.hypot(a.w,a.d)*.5+Math.min(10,a.h*.37);
  if(!slopes.near(X,Z,reach))return false;
  for(let i=-reach;i<=reach;i+=2)for(let j=-reach;j<=reach;j+=2)
    if(i*i+j*j<reach*reach&&slopes.probe(X+i,Z+j,true))return true;
  return false;
}

// Seat displaced outer crystals on the submerged lip. Preserve the scan's
// proportions and leave room for the camera outside each walking surface.
function plorantShoreLots(r,slopes){
  if(!slopes)return r.lots;
  const lots=[],spurs=[],{hypot,min,ceil}=Math;
  for(const a of r.lots){
    if(!plorantOverhang(r,a,slopes)){lots.push(a);continue;}
    if(!coastalRim(slopes,r.id,r.x,r.z,a.x,a.z,r.rx,r.rz))continue;
    const distance=hypot(a.x,a.z),dx=a.x/distance,dz=a.z/distance;
    const rim=.993/hypot(dx/r.rx,dz/r.rz);
    let last=0;
    for(let d=rim+1;d<=rim+240;d++){
      const hit=slopes.at(r.x+dx*d,r.z+dz*d);
      if(hit?.b.coast&&hit.b.to===r.id)last=d;
      else if(last||d>rim+5)break;
    }
    if(last<rim+14)continue;
    // Favour spurs over the coves between them. Small groups should
    // frame the beach without recreating the old ring of pillars.
    const spur=Math.sin(.039*dx*last+.014*dz*last)+.62*Math.cos(.057*dz*last-.03*dx*last);
    if(spur<-.04)continue;
    size:for(const span of [8.4,5.6]){
      const scale=min(.72,span/a.w),w=a.w*scale,h=a.h*scale,depth=a.d*scale;
      const radius=hypot(w,depth)*.5+1.6;
      const x=dx*(last+radius+1.5),z=dz*(last+radius+1.5),X=r.x+x,Z=r.z+z;
      const soil=slopes.probe(X,Z,true);
      if(soil?.b||spurs.some(o=>hypot(o.x-x,o.z-z)<radius+o.radius+5))continue;
      // Concave inlets and smaller islands can wrap around the base.
      const reach=ceil(radius);
      for(let i=-reach;i<=reach;i++)for(let j=-reach;j<=reach;j++){
        if(i*i+j*j>radius*radius)continue;
        if(slopes.probe(X+i,Z+j)||Coast.land(X+i,Z+j)||Coast.deck(X+i,Z+j))continue size;
      }
      spurs.push({x,z,radius});
      // A narrow cut has just one wet vertex at -2.4 m. Carry that
      // submerged footing out to the stem in the water beyond the cut.
      lots.push({...a,x,z,w,d:depth,h,y:min(-2.4,soil?.y??-2.4)-.42});
      break;
    }
  }
  return lots;
}

// Encode which straight run and which doorstep own each patch of ground.
// IDs are fetched without filtering. The shader measures the actual kerb
// in metres, so a low-res survey never turns into a staircase at eye level.
function makePlorantPaving(r,unit,lots=r.lots){
  const {min,max,ceil,abs,hypot,sin,cos}=Math;
  const w=480*unit,h=420*unit,mask=new Uint8Array(w*h*4),near=new Uint16Array(w*h);
  const axes=new Float32Array(256*2*4);
  let segment=0,house=0;
  function visit(x0,z0,x1,z1,pad,fill){
    const L=max(0,Math.floor((min(x0,x1)-pad)*unit+w/2)),R=min(w,ceil((max(x0,x1)+pad)*unit+w/2));
    const T=max(0,Math.floor((min(z0,z1)-pad)*unit+h/2)),B=min(h,ceil((max(z0,z1)+pad)*unit+h/2));
    for(let j=T;j<B;j++)for(let i=L;i<R;i++)
      fill(i+j*w,(i+.5-w/2)/unit-x0,(j+.5-h/2)/unit-z0);
  }
  near.fill(65535);
  for(const path of r.trails)for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[X,Z]=path[i];
    const dx=X-x,dz=Z-z,L=hypot(dx,dz);
    if(L<.01)continue;
    if(++segment>255)throw Error("Too many street runs in Plorant");
    axes.set([x,z,dx,dz],segment*4);
    visit(x,z,X,Z,7.3,(n,u,v)=>{
      const t=min(1,max(0,(u*dx+v*dz)/(L*L)));
      const d=64*((u-dx*t)**2+(v-dz*t)**2);
      if(d>7.3*7.3*64)return;
      const old=near[n],k=n*4;
      // Fade the courses into larger flagstones at intersections and at
      // the bisector of two streets. Adjacent runs never bend the same UVs.
      const joint=min(1,abs(old-d)/max(64,12*Math.sqrt(d)));
      if(d>=old){mask[k+1]=min(mask[k+1],Math.round(255*joint));return;}
      near[n]=Math.round(d);
      mask[k]=segment;
      mask[k+1]=Math.round(255*min(joint,max(0,(min(t,1-t)*L-2.6)/2.9),1));
    });
  }
  near.fill(65535);
  for(const a of lots){
    if(a.kind==="house"){
      if(++house>255)throw Error("Too many frontages in Plorant");
      const c=cos(a.yaw),s=sin(a.yaw),x=a.w*.5,z=a.d*.5;
      axes.set([a.x,a.z,s*x,c*x],(256+house)*4);
      visit(a.x,a.z,a.x,a.z,hypot(x,z)+5,(n,u,v)=>{
        const across=abs(u*c-v*s),along=u*s+v*c;
        const d=128*hypot(max(0,across-x),max(0,abs(along)-z));
        if(d>128*4.6||d>=near[n])return;
        near[n]=Math.round(d);mask[n*4+3]=house;
      });
    }else if(a.kind==="lamp"||a.kind==="pillar"||a.kind==="tower"){
      const span=a.kind==="tower"?8:a.kind==="pillar"?a.w*1.08:4.2;
      visit(a.x,a.z,a.x,a.z,span,(n,u,v)=>{
        const d=hypot(u,v)/span;
        if(d<1)mask[n*4+2]=min(255,mask[n*4+2]+Math.round(255*(1-d)*(1-.4*d)));
      });
    }
  }
  return {mask,axes,w,h};
}

// The large haze sprites rise from the survey rather than a flat datum.
// One small height map keeps their bases above the road as it crests the
// river bank and descends to the shops, even looking uphill from the bend.
function plorantAirFloor(T,r,chart){
  const dx=r.rx+108,dz=r.rz+108,step=6;
  const gate=chart?.bridges.find(b=>b.to===r.id);
  const w=Math.ceil(dx*2/step)+1,h=Math.ceil(dz*2/step)+1;
  const pixels=new Uint8Array(w*h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=i*step-dx,z=j*step-dz;
    let y=r.height(x,z);
    if(chart&&!r.contains(x,z)){
      const X=x+r.x,Z=z+r.z;
      const a=chart.uplands?.probe(X,Z);
      if(a?.b.to===r.id)y=a.y;
      if(gate&&X>=gate.lowX&&X<=gate.highX&&Z>=gate.lowZ&&Z<=gate.highZ){
        const p=chart.deck(X,Z);
        if(p?.b===gate)y=chart.bankHeight(gate,p.t,X,Z,p.d);
      }
    }
    pixels[i+j*w]=Math.max(0,Math.min(255,Math.round((y+8)*5)));
  }
  const field=new T.DataTexture(pixels,w,h,T.RedFormat);
  field.magFilter=field.minFilter=T.LinearFilter;field.needsUpdate=true;
  return {field,uv:new T.Vector4(1/(w*step),1/(h*step),(dx/step+.5)/w,(dz/step+.5)/h)};
}

// One outdoor clock for the original flowering trees and luminous spores.
// Spores keep their last position during a lull, even if the next front
// arrives from the opposite side of the terraces.
function plorantWind(T,wind){
  const time={value:0},eye={value:new T.Vector2()},drift={value:new T.Vector4(0,0,0,0)};
  const lift={value:0},sample={};
  let last;
  function update(t,x,z,exposed){
    time.value=exposed?t:0;
    eye.value.set(x,z);
    const dt=t-last;
    last=exposed?t:undefined;
    if(!wind?.air||!exposed||!(dt>0&&dt<.35))return;
    wind.air(x,z,t,exposed,sample);
    const step=dt*sample.strength;
    if(!step)return;
    const d=drift.value,u=step*sample.x,v=step*sample.z;
    d.set((d.x+2.15*u)%68,(d.y+2.15*v)%68,(d.z+.86*u)%68,(d.w+.86*v)%68);
    lift.value+=1.9*step;
  }
  function crown(shader){
    wind.bind(shader,time);
    shader.uniforms.plWindEye=eye;
    shader.vertexShader=wind.field+"uniform vec2 plWindEye;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      // Both scans are a unit tall. Hold the trunk below the fork and
      // release the outer limbs before the wood in the centre of the crown.
      if(luFront.z>0. && position.y>.37){
        mat4 tree=modelMatrix*instanceMatrix;
        vec2 foot=tree[3].xz,dist=foot-plWindEye;
        float nearTree=1.-smoothstep(2304.,6400.,dot(dist,dist));
        if(nearTree>0.){
          float leafy=smoothstep(.19,.54,length(position.xz));
          float flex=smoothstep(.37,.86,position.y)*mix(smoothstep(.50,.71,position.y),1.,leafy);
          float openAir=.40+.25*smoothstep(73.,162.,length(instanceMatrix[3].xz));
          float rustle=sin(meadowTime*4.6+dot(foot,vec2(.76,.58))+dot(position,vec3(3.7,4.5,2.4)));
          float tilt=hillWind(foot).x*openAir*nearTree*flex*(.052+.006*rustle);
          vec3 shift=vec3(luWindAxis.x,-.5*tilt,luWindAxis.y)*tilt*length(tree[1].xyz);
          transformed+=vec3(dot(tree[0].xyz,shift)/dot(tree[0].xyz,tree[0].xyz),
                            dot(tree[1].xyz,shift)/dot(tree[1].xyz,tree[1].xyz),
                            dot(tree[2].xyz,shift)/dot(tree[2].xyz,tree[2].xyz));
        }
      }
    `);
  }
  return {update,drift,lift,crown:wind?.bind?crown:null};
}

// The upper walks use marble all the way to the old wall. Cut the actual
// paving around planted trees, keeping the scan's roots and the surveyed
// walking surface. The roadside stones sit just above a shallow soil bed.
function plorantBeds(r,lots){
  const {abs,hypot,min,round}=Math;
  return lots.filter(a=>a.kind==="jacaranda"&&r.terrace(a.x,a.z)>.5&&r.contains(a.x,a.z)).map(a=>{
    const {x,z,w,yaw}=a;
    const margin=min(abs(x-42*round(x/42)),abs(z-42*round(z/42)));
    const square=margin<2||r.terrace(x,z)>.98&&hypot(x+101,z+83)>27;
    const radius=min(.249*w+(square?0:.04),margin-.265);
    return {x,z,radius,square,seed:.37*yaw+(a.variant||0)};
  });
}

function plorantTreePits(T,r,beds,x0,z0,step,count,points,area,normals,indices){
  const {min,max,abs,cos,sin,PI,hypot,floor,ceil,round}=Math;
  const trees=beds.filter(b=>b.x>x0&&b.x<x0+42&&b.z>z0&&b.z<z0+42);
  if(!trees.length)return;
  const attr=new Array(points.length/3*4).fill(0);
  for(const {x,z,radius:R,square,seed} of trees){
    const angle=square?round(seed)*PI/2:seed,c0=cos(angle)/(2*R+.1),s0=sin(angle)/(2*R+.1);
    const reach=R+.25;
    const left=max(0,floor((x-reach-x0)/step)),right=min(count,ceil((x+reach-x0)/step));
    const back=max(0,floor((z-reach-z0)/step)),front=min(count,ceil((z+reach-z0)/step));
    // Keep the surrounding vertex loop shared with the original tiles.
    const grid=(i,j)=>i+(count+1)*j;
    const loop=[];
    for(let i=left;i<right;i++)loop.push(grid(i,back));
    for(let j=back;j<front;j++)loop.push(grid(right,j));
    for(let i=right;i>left;i--)loop.push(grid(i,front));
    for(let j=front;j>back;j--)loop.push(grid(left,j));
    for(let j=back;j<front;j++)for(let i=left;i<right;i++)indices.fill(-1,(i+j*count)*6,(i+j*count+1)*6);
    const point=(u,v,h,nx,nz,d,course)=>{
      const X=x+u,Z=z+v,id=points.length/3;
      const dx=(r.height(X-.2,Z)-r.height(X+.2,Z))/.4+nx;
      const dz=(r.height(X,Z-.2)-r.height(X,Z+.2))/.4+nz;
      const m=1/hypot(dx,1,dz);
      points.push(X,r.height(X,Z)+h,Z);
      normals.push(m*dx,m,m*dz);
      area.push(r.terrace(X,Z),r.depth(X,Z),max(0,min(1,(68-hypot(X,Z+8))/46)));
      // Edge inset, mortar course and a rotated square of real soil albedo.
      attr.push(.25-d,course+round(7*seed),.5+c0*u-s0*v,.5+s0*u+c0*v);
      return id;
    };
    const corner=.20,side=R-corner,blocks=round(2*side/.47);
    const n=square?4*(blocks+5):64;
    const countStones=round(2*PI*(R+.09)/.48);
    const center=point(0,0,-.009,0,0,-R,0);
    let last;
    // Metres from the soil edge, local height and outward normal slope.
    for(const [d,h,slope] of [[-.44*R,-.015,0],[-.057,-.043,0],[0,-.049,-.26],
      [.012,.035,-3.6],[.034,.059,-.34],[.17,.059,.16],[.193,.044,1.25],
      [.21,-.005,.45],[.25,0,0]]){
      const ring=[];
      for(let k=0;k<=n;k++){
        let u,v,a,b,course;
        const i=k%n;
        if(square){
          const q=blocks+5,j=i%q,turn=floor(i/q)*PI/2,c=round(cos(turn)),s=round(sin(turn));
          const t=max(0,j-blocks)*PI/10;
          a=j<=blocks?c:cos(t+turn);b=j<=blocks?s:sin(t+turn);
          const along=side*(min(1,j/blocks)*2-1);
          const lip=corner+max(-.057,d),scale=min(1,(R+d)/(R-.057));
          u=(side*c-along*s+a*lip)*scale;
          v=(side*s+along*c+b*lip)*scale;
          course=floor(k/q)*(blocks+1)+min(j,blocks)+max(0,j-blocks)/5;
        }else{
          const t=i*2*PI/n;
          a=cos(t);b=sin(t);u=a*(R+d);v=b*(R+d);course=k*countStones/n;
        }
        const id=point(u,v,h,a*slope,b*slope,d,course);
        if(k){
          if(last)indices.push(last[k-1],last[k],id,last[k-1],id,id-1);
          else indices.push(center,id,id-1);
        }
        ring.push(id);
      }
      last=ring;
    }
    last.pop();
    const at=i=>new T.Vector2(Math.fround(points[3*i]),Math.fround(points[3*i+2]));
    const merged=loop.concat(last);
    for(const [a,b,c] of T.ShapeUtils.triangulateShape(loop.map(at),[last.map(at)]))
      indices.push(merged[a],merged[c],merged[b]);
  }
  let end=0;
  for(const id of indices)if(id>=0)indices[end++]=id;
  indices.length=end;
  return attr;
}

// Coarse and fine tiers read the same survey.
((r)=>{
  const {PI,hypot,sin,cos,max,min,abs,sqrt}=Math;
  const tau=PI*2;
  const sat=x=>max(0,min(1,x));
  const fade=(a,b,v)=>{const t=sat((v-a)/(b-a));return t*t*(3-2*t);};
  let ground,library,catalogue;
  async function readGround(T,detail){
    const tier=detail==="full"?"Full":"Light",key="PlorantGround"+tier,soil="PlorantSoil"+tier;
    const load=async(name,id,version)=>{
      if(!globalThis[id]){
        const src="./coast/assets/plorant/"+name+"-"+tier.toLowerCase()+".js?v="+version;
        await CoastPlatform.browser.assets.script(src,{keep:true});
      }
    };
    try{
      const fetchSoil=!globalThis[key]||globalThis[key].marble;
      await Promise.all([load("ground",key,"31a"),fetchSoil&&load("soil",soil,"1")]);
    }catch(cause){throw new Error("博洛伦地砖资源未就绪",{cause});}
    const loader=new T.TextureLoader(),maps={};
    const surfaces={...globalThis[key]};
    if(globalThis[soil])surfaces.soil=globalThis[soil];
    await Promise.all(Object.entries(surfaces).map(async([name,bytes])=>{
      const tex=await loader.loadAsync("data:image/webp;base64,"+bytes);
      tex.colorSpace=T.SRGBColorSpace;
      if(name==="flag"||name==="fan")tex.wrapS=tex.wrapT=T.RepeatWrapping;
      else if(name!=="court"&&name!=="altar")tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping;
      tex.anisotropy=detail==="full"?4:2;
      maps[name]=tex;
    }));
    return maps;
  }
  r.prepare=async function(T,detail){
    [ground,library,catalogue]=await Promise.all([readGround(T,detail),r.readScans("city",detail),r.readScans("actors",detail)]);
    r.templates=catalogue;
    r.treeSoil=ground.soil;
    r.crystalLight=detail!=="full";
    // The lamp crown is cast once. Market keepers suspend that same glass
    // housing in garlands and leave the street-lamp post in the foundry.
    const lamp=library.get("lamp");
    if(lamp&&!library.has("lantern")){
      const globe=lamp.clone(),g=globe.geometry=lamp.geometry.clone();
      const pos=g.attributes.position,ids=g.index,faces=[];
      for(let i=0;i<ids.count;i+=3){
        const a=ids.getX(i),b=ids.getX(i+1),c=ids.getX(i+2);
        if((pos.getY(a)+pos.getY(b)+pos.getY(c))/3>.586)faces.push(a,b,c);
      }
      g.setIndex(faces);
      for(let i=0;i<pos.count;i++)pos.setY(i,max(0,(pos.getY(i)-.586)/.414));
      g.computeBoundingBox();g.computeBoundingSphere();
      library.set("lantern",globe);
    }
  };

  function lightingPlan(T,full,lots){
    const {mask,axes,w,h}=makePlorantPaving(r,full?4:3,lots);
    const plan=new T.DataTexture(mask,w,h,T.RGBAFormat);
    plan.magFilter=plan.minFilter=T.LinearFilter;
    const runs=new T.DataTexture(axes,256,2,T.RGBAFormat,T.FloatType);
    plan.needsUpdate=runs.needsUpdate=true;
    return {plan:{value:plan},pl_runs:{value:runs}};
  }
  // The earth road ends a few metres inside town. Carry its wheel tracks
  // onto the last surveyed run, letting the flagstones reappear between
  // the two shop fronts instead of cutting the road off at a straight edge.
  function approach(){
    const road=Coast.bridges.find(b=>b.to===r.id&&b.banks);
    if(!road)return;
    const sample=CoastArt.collegeTrack(road);
    if(!sample)return;
    return (x,z,a,w,y)=>{
      const lane=sample(x+r.x,z+r.z,y);
      if(!lane)return w;
      const weight=w+lane.cover*(1-w);
      for(let i=0;i<4;i++){
        const value=i===3?lane.u:lane.tint[i];
        a[i]+=(value-a[i])*lane.cover/weight;
      }
      return weight;
    };
  }
  function terrain(T,parent,full,clock,causeway,lots,beds=plorantBeds(r,lots||r.lots)){
    const mat=new T.MeshStandardMaterial({roughness:.92});
    const uplands=globalThis.GrandeWorld&&Coast.uplands;
    const verge=uplands&&makeUplandVerge(T,uplands,r,causeway,approach());
    const data={uTime:clock,...lightingPlan(T,full,lots)};
    for(const [name,texture] of Object.entries(ground))data["pl_"+name]={value:texture};
    mat.onBeforeCompile=s=>{
      Object.assign(s.uniforms,data);
      s.vertexShader="attribute vec3 area;attribute vec4 well;varying vec4 vWell;varying vec3 vArea;varying vec2 vMetre;\n"+s.vertexShader.replace(
        "#include <begin_vertex>","#include <begin_vertex>\nvMetre=position.xz;vArea=area;vWell=well;");
      s.fragmentShader=`
        uniform sampler2D pl_alley, pl_marble, pl_plaza, pl_cavern, pl_court, pl_altar, pl_flag, pl_fan, plan;
        uniform highp sampler2D pl_runs;
        uniform sampler2D pl_soil;
        varying vec4 vWell;
        uniform float uTime;
        varying vec3 vArea;
        varying vec2 vMetre;
        vec4 insignia(sampler2D painting, vec2 origin, float diameter){
          vec2 uv=(vMetre-origin)*vec2(1.,-1.)/diameter+.5;
          vec4 pigment=texture2D(painting,uv);
          pigment.a*=1.-smoothstep(.487,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
          return pigment;
        }\n`+s.fragmentShader.replace("#include <map_fragment>",`
          vec2 at=vMetre;
          vec2 survey=at/vec2(480.,420.)+.5;
          vec4 road=texture2D(plan,survey);
          vec4 key=texelFetch(plan,ivec2(clamp(survey,vec2(.0001),vec2(.9999))*vec2(textureSize(plan,0))),0);
          vec4 lane=texelFetch(pl_runs,ivec2(int(key.r*255.+.5),0),0);
          vec4 house=texelFetch(pl_runs,ivec2(int(key.a*255.+.5),1),0);
          float len=max(.01,length(lane.zw));
          vec2 dir=lane.zw/len,dis=at-lane.xy;
          vec2 walk=vec2(dot(dis,vec2(dir.y,-dir.x)),dot(dis,dir));
          float dist=key.r>0.?length(dis-dir*clamp(walk.y,0.,len)):10.;
          float size=max(.01,length(house.zw));
          vec2 front=house.zw/size,offset=at-house.xy;
          vec2 sill=vec2(dot(offset,vec2(front.y,-front.x)),dot(offset,front));
          float skirt=length(max(abs(sill)-size*vec2(1.,.72),0.));
          sill.y-=size*.72;
          float high=vArea.x,deep=vArea.y,market=vArea.z;
          // A gentle warp in the beds, broader staining than a single tile,
          // and a quieter patch along the centre where the stones are worn.
          vec2 bend=sin(at.yx*vec2(.82,.54)+at*vec2(.27,-.37));
          vec2 laid=at+.051*bend;
          float stain=texture2D(pl_flag,laid*.0421).g;
          float dust=clamp((stain-.11)*4.,0.,1.);
          vec2 rock=mat2(.912,.409,-.409,.912)*laid;
          vec3 slabs=texture2D(pl_flag,rock*.227).rgb;
          vec3 stone=texture2D(pl_fan,(walk+.025*bend)*.203).rgb;
          float width=3.64+.14*bend.x+.2*(dust-.5);
          float curb=dist-width;
          float course=smoothstep(.05,.86,road.g);
          float edge=1.-smoothstep(-.18,.28,curb);
          float polish=1.-smoothstep(.3,3.45,dist+.38*bend.y);
          vec3 setts=stone*vec3(.81,.76,1.);
          setts*=mix(.88,1.05,polish);
          vec3 flag=slabs*vec3(.91,.78,1.08);
          vec3 pave=mix(flag*(.83+.22*edge),setts,course*edge);
          // Individual header stones turn with the verge. A few sunken
          // rows still show through the silver-grey repairs.
          vec3 verge=texture2D(pl_alley,vec2(walk.y,abs(walk.x))*.16).rgb;
          float row=1.-smoothstep(.085,.26,abs(curb+.025));
          vec3 repair=verge*vec3(1.27,1.17,1.08);
          pave=mix(pave,repair,course*row*.91);
          float seam=1.-smoothstep(.018,.07,abs(abs(curb+.025)-.185));
          pave*=1.-course*seam*.25;
          vec3 ivory=texture2D(pl_marble,laid*.118).rgb;
          vec3 gold=texture2D(pl_plaza,laid*.105).rgb;
          vec3 basalt=texture2D(pl_cavern,at*.121).rgb;
          vec3 ground=mix(pave,gold*vec3(1.,.91,.81),market);
          ground=mix(ground,ivory,high);
          ground=mix(ground,basalt*vec3(1.31,1.68,2.),deep);
          float laneMask=1.-smoothstep(.2,2.,curb);
          ground*=.77+.23*laneMask;
          ground=mix(ground,pave*vec3(1.11,1.42,1.71),deep*laneMask*.21);
          // Each threshold has its own orientation, squared corners at the
          // sill and a splayed edge where the small masonry joins the street.
          float porch=max(abs(sill.x)-min(2.36,size*.55)-sill.y*.055,abs(sill.y-1.)-1.1);
          float doorstep=(key.a>0.?1.:0.)*(1.-smoothstep(-.03,.15,porch));
          vec3 stepStone=texture2D(pl_alley,(sill+vec2(1.12,.06))*.118).rgb;
          ground=mix(ground,stepStone*mix(vec3(1.21,1.08,1.04),vec3(1.58,1.45,1.15),high),doorstep*.87);
          float ao=key.a>0.?1.-smoothstep(-.02,.94,skirt):0.;
          ground*=1.-.38*ao;
          ground*=mix(vec3(.87,.87,.96),vec3(1.1,1.05,1.01),dust);
          vec4 seal=insignia(pl_court,vec2(-101.,-83.),24.);
          vec4 coin=insignia(pl_court,vec2(0.,-8.),29.6);
          vec4 ore=insignia(pl_altar,vec2(-122.,101.),28.);
          ground=mix(ground,seal.rgb,seal.a);
          ground=mix(ground,coin.rgb,coin.a*.87);
          ground=mix(ground,ore.rgb*1.22,ore.a);
          if(vWell.x>.001){
            float d=.25-vWell.x,run=vWell.y;
            vec3 earth=texture2D(pl_soil,vWell.zw).rgb*vec3(1.24,1.16,1.23);
            float root=smoothstep(.045,.35,length(vWell.zw-.5));
            earth*=(.52+.48*root)*(1.-.44*smoothstep(-.22,-.015,d));
            float vein=texture2D(pl_flag,rock*.39).r;
            float change=fract(17.91*sin(floor(run)*7.1));
            float groove=1.-smoothstep(.01,.043,abs(fract(run+.5)-.5));
            vec3 cap=mix(ivory*vec3(.72,.68,.7),slabs*vec3(1.19,1.16,1.33),.39);
            cap*=.77+.17*change+.27*vein;
            cap*=1.-.56*groove;
            cap*=.88+.16*smoothstep(.01,.045,d)-.24*smoothstep(.158,.21,d);
            vec3 cut=mix(earth,cap,smoothstep(-.012,.012,d));
            ground*=1.-.32*(1.-smoothstep(.199,.249,d));
            ground=mix(cut,ground,smoothstep(.207,.222,d));
          }
          diffuseColor.rgb*=ground;
          vec3 wash=mix(vec3(.32,.117,.032),vec3(.009,.142,.235),deep);
          totalEmissiveRadiance+=road.b*wash*(.91+.09*sin(.25*at.x+uTime*1.8));
          totalEmissiveRadiance+=(ore.rgb*ore.a+.27*basalt)*(.18+.11*cos(2.3*uTime))*deep;
        `);
      verge?.shade(s);
    };
    // Small contiguous patches give hardware frustum rejection on a phone.
    const size=42,empty=new Map();
    const coastal=uplands?.coastBoxes?.some(b=>b.id===r.id);
    for(let bx=-6;bx<6;bx++)for(let bz=-5;bz<5;bz++){
      const x0=bx*size,z0=bz*size;
      if(hypot(max(0,abs(x0+21)-21)/r.rx,max(0,abs(z0+21)-21)/r.rz)>1.15)continue;
      // Keep only the adjoining outer tiles on the metre grid in both
      // tiers. The hill and pavement share vertices and triangle diagonals.
      const outer=(coastal||uplands?.near(x0+21+r.x,z0+21+r.z,23))&&
        hypot((abs(x0+21)+21)/r.rx,(abs(z0+21)+21)/r.rz)>=.993;
      const count=full||outer?42:29,step=size/count;
      const points=[],area=[],indices=[],normals=[];
      for(let j=0;j<=count;j++)for(let i=0;i<=count;i++){
        const x=x0+i*step,z=z0+j*step,edge=hypot(x/r.rx,z/r.rz);
        let y=r.height(x,z)-32*fade(1.011,1.17,edge);
        if(outer&&edge>=.993){
          const d=(edge-.993)*min(r.rx,r.rz);
          const coast=coastalRim(uplands,r.id,r.x,r.z,x,z,r.rx,r.rz);
          // Continue the covered bank under the new peninsula, including
          // the water between its lobes. Preserve the original plateau lip.
          y-=max(0,y+5)*coast*fade(1,8,d);
          y=nativeCoastBed(uplands,r.id,r.x+x,r.z+z,d,y);
        }
        const a=r.height(x-.2,z)-r.height(x+.2,z),b=r.height(x,z-.2)-r.height(x,z+.2),d=1/hypot(a,.4,b);
        points.push(x,y,z);normals.push(a*d,.4*d,b*d);
        area.push(r.terrace(x,z),r.depth(x,z),fade(68,22,hypot(x,z+8)));
        if(j&&i){
          const n=i+j*(count+1),m=n-count-1;
          indices.push(m-1,n-1,n,m-1,n,m);
        }
      }
      const wells=plorantTreePits(T,r,beds,x0,z0,step,count,points,area,normals,indices);
      const geo=new T.BufferGeometry();
      if(!wells&&!empty.has(count))empty.set(count,new T.BufferAttribute(new Uint8Array((count+1)**2*4),4));
      geo.setAttribute("well",wells?new T.Float32BufferAttribute(wells,4):empty.get(count));
      geo.setAttribute("position",new T.Float32BufferAttribute(points,3));
      geo.setAttribute("normal",new T.Float32BufferAttribute(normals,3));
      geo.setAttribute("area",new T.Float32BufferAttribute(area,3));
      verge?.paint(geo);
      geo.setIndex(indices);geo.computeBoundingSphere();
      const tile=new T.Mesh(geo,mat);
      tile.receiveShadow=true;tile.name="博洛伦 · 街面";
      parent.add(tile);
    }
  }


  function masonry(T,parent,full,clock,sight,lots,breeze){
    const surfaces=new Map(),accents=[];
    // Cull accents together with each instance, after the seeded survey.
    const tints=["#ffffff","#ddb4ff","#afffeb","#ffbb9b"];
    for(const a of lots){
      if(!surfaces.has(a.kind))surfaces.set(a.kind,[]);
      surfaces.get(a.kind).push(a);
      if(a.kind==="lamp"||a.kind==="lantern"||a.kind==="pillar"||a.kind==="spire"||a.kind==="cluster"&&a.variant&&!a.roofTrim){
        const lamp=a.kind==="lamp"||a.kind==="lantern",blue=a.kind==="pillar"||a.kind==="spire";
        accents.push([a.x,a.y+a.h*(lamp?.72:blue?.75:.54),a.z,lamp?[1,.51,.13]:blue?[.04,.66,1]:[.54,.12,1],
          lamp?(a.kind==="lantern"?1.83:2.6):blue?a.w*1.26:a.w*.87]);
      }
    }
    const table=[],dummy=new T.Object3D(),tone=new T.Color();
    const planes=new T.Frustum(),vp=new T.Matrix4();
    for(const [kind,rows] of surfaces){
      const template=library.get(kind)||catalogue.get(kind);
      if(!template)throw new Error("博洛伦分件丢失 · "+kind);
      const material=template.material.clone();
      material.map.anisotropy=full?4:2;
      material.color.setScalar(1.16);
      const luminous=["lamp","lantern","cluster","pillar","spire","dome","counter"].includes(kind);
      sight?.prepare(material);
      const crown=kind==="jacaranda"&&breeze.crown;
      material.customProgramCacheKey=()=>crown?"plorant-tree":kind;
      material.onBeforeCompile=shader=>{
        shader.uniforms.uTime=clock;
        if(crown)crown(shader);
        // Keep paving and low rails solid. The Y axis stores the height of
        // each scan in this batch, including its in-game scale.
        sight?.shade(shader,{target:true,skip:"if(instanceMatrix[1].y<=1.65)coastEye.z=1.;"});
        shader.fragmentShader="uniform float uTime;\n"+shader.fragmentShader.replace("#include <emissivemap_fragment>",`
          #include <emissivemap_fragment>
          vec3 base=diffuseColor.rgb;
          float violet=smoothstep(.06,.31,base.b-base.g);
          float aqua=smoothstep(.13,.38,base.g-base.r);
          float amber=smoothstep(.14,.4,base.r-base.b)*smoothstep(.13,.4,base.g);
          float plorantGlow=${luminous?".34":".11"}+.058*sin(2.05*uTime);
          totalEmissiveRadiance+=base*max(violet,aqua)*plorantGlow;
          totalEmissiveRadiance+=base*amber*${kind==="lamp"||kind==="lantern"?".86":".23"};
        `);
      };
      if(typeof GrandeMinerals!=="undefined"&&(kind==="cluster"||kind==="pillar")){
        GrandeMinerals.inlay(T,material,!full,"max(violet,aqua)","plorant-"+kind);
      }
      const solid=new T.InstancedMesh(template.geometry,material,rows.length);
      if(crown){
        const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
        depth.customProgramCacheKey=()=>"plorant-tree-depth";
        depth.onBeforeCompile=crown;
        solid.customDepthMaterial=depth;
      }
      solid.name="博洛伦 · "+kind;
      solid.frustumCulled=false;solid.castShadow=solid.receiveShadow=true;
      solid.instanceMatrix.setUsage(T.DynamicDrawUsage);
      parent.add(solid);
      const pale=["stall","counter"].includes(kind);
      for(const a of rows){
        const i=a.variant||0;
        a.tint=new T.Color(pale?[0xffffff,0x89c5ef,0xfcdf88,0xfca7bb][i]:tints[i]);
        if(kind==="pillar"&&i===1)a.tint.set("#e0a6ff");
        a.c=cos(a.yaw);a.s=sin(a.yaw);
      }
      table.push({solid,rows});
    }

    // The renderer has only one draw per part, so its built-in frustum
    // rejection cannot discard individual instances. Test the oriented
    // bounds here and retain off-screen roofs that can still cast a shadow.
    function visible(a,base,atlas){
      const x=r.x+a.x,y=base+a.h*.5,z=r.z+a.z;
      for(const plane of planes.planes){
        const {x:u,y:v,z:w}=plane.normal;
        const extent=(abs(u*a.c-w*a.s)*a.w+abs(v)*a.h+abs(u*a.s+w*a.c)*a.d)*.5;
        const shade=atlas?0:max(0,1.05*u-.335*w)*a.h;
        if(u*x+v*y+w*z+plane.constant+extent+shade<-.46)return false;
      }
      return true;
    }
    function position(item,target,y){
      const index=target.count++;
      dummy.position.set(item.x,y,item.z);
      dummy.scale.set(item.w/2,item.h,item.d/2);
      dummy.rotation.y=item.yaw;
      dummy.updateMatrix();target.setMatrixAt(index,dummy.matrix);
      target.setColorAt(index,tone.copy(item.tint));
    }
    function sweep({p,t,atlas,camera,inView,homes}){
      const x=p.x-r.x,z=p.z-r.z,y=r.height(x,z);
      planes.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      const A=camera.position.x-p.x,B=camera.position.z-p.z,d=max(.001,hypot(A,B));
      const vx=A/d,vz=B/d,pitch=(camera.position.y-y)/d;
      for(const {solid,rows} of table){
        solid.count=0;
        for(const a of rows){
          if(homes?.covers(a))continue;
          if(!inView(a.x+r.x,a.z+r.z)){
            const high=a.y+a.h-y;
            if(atlas||high<14||!inView(a.x+r.x-high*vx/pitch,a.z+r.z-high*vz/pitch))continue;
          }
          const base=a.y+(a.motion||0)*sin(.91*t+.045*a.x);
          if(visible(a,base,atlas))position(a,solid,base);
        }
        solid.visible=solid.count>0;
        if(solid.visible){
          solid.instanceMatrix.needsUpdate=true;
          solid.instanceColor.needsUpdate=true;
        }
      }
    }
    return {sweep,accents};
  }

  // These are light volumes only. Geometry, silhouettes, rooflines and props
  // all come from the independently scanned and texture-baked pieces.
  function lights(T,parent,accents,clock){
    const values=[],colours=[],sizes=[];
    for(const [x,y,z,rgb,d] of accents){values.push(x,y,z);colours.push(...rgb);sizes.push(d);}
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(values,3));
    geometry.setAttribute("tint",new T.Float32BufferAttribute(colours,3));
    geometry.setAttribute("diameter",new T.Float32BufferAttribute(sizes,1));
    const mat=new T.ShaderMaterial({
      uniforms:{uTime:clock,pixelHeight:{value:980}},
      vertexShader:`
        attribute float diameter;
        attribute vec3 tint;
        uniform float pixelHeight,uTime;
        varying vec3 colour;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          p.z+=diameter*.24;
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(diameter*pixelHeight*projectionMatrix[1][1]*.5/max(1.,-p.z),.3,210.);
          colour=tint*(.94+.08*sin(uTime*1.7+position.x));
        }`,
      fragmentShader:`
        varying vec3 colour;
        void main(){
          vec2 d=gl_PointCoord-.5;
          float r=dot(d,d);
          float opacity=.36*exp(-25.*r)+.13*exp(-138.*r);
          gl_FragColor=vec4(colour,opacity);
        }`,
      blending:T.AdditiveBlending,depthWrite:false,transparent:true
    });
    const mesh=new T.Points(geometry,mat);
    mesh.renderOrder=4;parent.add(mesh);
    return (atlas,h)=>{mesh.visible=!atlas;mat.uniforms.pixelHeight.value=h;};
  }


  function spores(T,parent,full,breeze){
    const floor=plorantAirFloor(T,r,globalThis.GrandeWorld&&Coast);
    const count=full?1360:710,clouds=full?116:78;
    const geo=new T.BufferGeometry(),xyz=new Float32Array(count*3),traits=new Float32Array(count*3);
    let seed=860657;
    function draw(){return (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;}
    for(let i=0;i<count;i++){
      xyz[3*i]=draw()*68;
      xyz[3*i+1]=draw();
      xyz[3*i+2]=draw()*68;
      traits[3*i]=i<clouds?6+7*draw():.044+draw()*.067;
      traits[3*i+1]=draw()*tau;traits[3*i+2]=draw();
    }
    geo.setAttribute("position",new T.BufferAttribute(xyz,3));
    geo.setAttribute("bias",new T.BufferAttribute(traits,3));
    const mat=new T.ShaderMaterial({
      uniforms:{uTime:breeze.lift,plDrift:breeze.drift,eye:{value:new T.Vector2()},pixelHeight:{value:990},underground:{value:0},weight:{value:1},
        fogFloor:{value:floor.field},fogToUv:{value:floor.uv}},
      vertexShader:`
        uniform float pixelHeight,uTime,underground,weight;
        uniform sampler2D fogFloor;
        uniform vec4 fogToUv;
        uniform vec2 eye;
        uniform vec4 plDrift;
        attribute vec3 bias;
        varying vec3 colour;
        varying vec4 falloff;
        void main(){
          float cloud=step(1.,bias.x);
          float angle=bias.y;
          vec2 drift=mix(plDrift.xy,plDrift.zw,cloud);
          vec2 uv=mod(position.xz+drift-eye+34.,68.)-34.;
          vec2 q=eye+uv;
          float ground=texture2D(fogFloor,q*fogToUv.xy+fogToUv.zw).r*51.-8.;
          float life=fract(position.y+.051*uTime);
          float h=mix(.18+6.*life+.28*sin(uTime+angle),1.55+position.y*1.9,cloud);
          vec4 v=modelViewMatrix*vec4(q.x,ground+h,q.y,1.);
          gl_Position=projectionMatrix*v;
          gl_PointSize=clamp(bias.x*pixelHeight*projectionMatrix[1][1]*.5/max(1.,-v.z),1.,380.);
          colour=mix(vec3(.89,.58,1.),vec3(.27,.94,1.),underground*bias.z);
          colour=mix(colour,vec3(.61,.34,.86),.67*cloud);
          float strength=mix(.76*min(1.,8.*min(life,1.-life)),.12,cloud);
          strength*=smoothstep(1.3,4.5,length(uv))*(1.-smoothstep(21.,33.,length(uv)));
          // Fade the lower part before this billboard intersects the
          // sloping bank. Project its real vertical extent at this pitch.
          float height=bias.x*modelViewMatrix[1].y;
          falloff=vec4(strength*weight,cloud,h,height);
        }`,
      fragmentShader:`
        varying vec3 colour;
        varying vec4 falloff;
        void main(){
          vec2 point=gl_PointCoord-.5;
          float shape=mix(1.-smoothstep(.0,.25,dot(point,point)),exp(-23.*dot(point,point)),falloff.y);
          float above=falloff.z-point.y*falloff.w;
          shape*=mix(1.,smoothstep(.78,2.16,above),falloff.y);
          gl_FragColor=vec4(colour,falloff.x*shape);
        }`,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending
    });
    const field=new T.Points(geo,mat);
    field.name="博洛伦 · 孢子雾";
    field.frustumCulled=false;field.renderOrder=6;
    parent.add(field);
    return (atlas,w,h,x,z,low)=>{
      field.visible=!atlas&&w>.001;
      mat.uniforms.weight.value=w;
      mat.uniforms.pixelHeight.value=h;
      mat.uniforms.eye.value.set(x,z);
      mat.uniforms.underground.value=low;
    };
  }

  r.mount=function({T,scene,sun,hemi,detail,renderer,sight,causeway}){
    const full=detail==="full",clock={value:0},parent=new T.Group();
    parent.name="紫雾魔晶之都 · 博洛伦";
    parent.position.set(r.x,0,r.z);scene.add(parent);
    const lots=plorantShoreLots(r,globalThis.GrandeWorld&&Coast.uplands);
    const beds=plorantBeds(r,lots);
    terrain(T,parent,full,clock,causeway,lots,beds);
    const breeze=plorantWind(T,globalThis.LusgateWind);
    const {sweep,accents}=masonry(T,parent,full,clock,sight,lots,breeze);
    const lanterns=lights(T,parent,accents,clock),haze=spores(T,parent,full,breeze);
    const tint=(...codes)=>codes.map(code=>new T.Color(code));
    const [mist,sky,night,fair]=tint("#a588ce","#cbd8e8","#383474","#d4b2bb");
    const [lilac,white,indigo,warm]=tint("#efdaff","#fff2de","#a5caff","#ffe3a9");
    const [plum,chalk,carbon]=tint("#9172ae","#a1b6c5","#6d567f");
    // Drape the ward over the same sampled terrain used for movement.
    const vertices=[],wardRadius=r.lampRadius||7.5;
    for(const l of r.lamps){
      // Break the painted arc at the stone edge. Ward reach remains unchanged.
      const near=beds.filter(b=>abs(hypot(l.x-b.x,l.z-b.z)-wardRadius)<3.2);
      const steps=near.length?192:64;
      function edge(i,radius){
        const angle=i*tau/steps,x=l.x+radius*Math.sin(angle),z=l.z+radius*Math.cos(angle);
        return [x,r.height(x,z)+.086,z];
      }
      for(let i=0;i<steps;i++){
        if(near.length){
          const angle=(i+.5)*tau/steps,u=l.x+(wardRadius-.06)*sin(angle),v=l.z+(wardRadius-.06)*cos(angle);
          if(near.some(b=>(b.square?max(abs(u-b.x),abs(v-b.z)):hypot(u-b.x,v-b.z))<b.radius+.29))continue;
        }
        const a=edge(i,wardRadius),b=edge(i+1,wardRadius),c=edge(i,wardRadius-.12),d=edge(i+1,wardRadius-.12);
        vertices.push(...a,...b,...c,...c,...b,...d);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
    const wards=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x94ffe9,side:T.DoubleSide,
      transparent:true,opacity:.56,depthWrite:false,blending:T.AdditiveBlending}));
    parent.add(wards);
    const fog=new T.Fog(mist,32,106);
    scene.background=new T.Color();
    return {update(frame){
      const {t,p,atlas,camera,focus,s}=frame;
      clock.value=t;
      const x=p.x-r.x,z=p.z-r.z;
      wards.visible=!atlas&&!s.dwelling?.inside;
      // A high gallery shares its XZ with the mist below. Keep the field
      // mechanics intact, but put the horizon behind the other two wings.
      const elevated=!atlas&&s.reach?.plot?.campus?fade(-32.6,0,s.reach.level):0;
      const law=r.fieldLaw(p,s),low=r.depth(x,z)*(1-elevated),
        high=law==="surge"||law==="clear"?1:max(elevated,r.terrace(x,z)),market=fade(68,22,hypot(x,z+8));
      const distance=camera.position.distanceTo(focus);
      fog.color.copy(mist).lerp(fair,market*.78).lerp(sky,high).lerp(night,low);
      fog.near=max(0,distance-11+high*18+market*3+elevated*64);
      fog.far=distance+43+high*76+market*12+elevated*84;
      scene.fog=atlas?null:fog;
      scene.background.copy(atlas?night:fog.color);
      const roof=atlas?.48:high,deep=atlas?.18:low;
      hemi.color.copy(lilac).lerp(white,roof).lerp(indigo,deep);
      hemi.groundColor.copy(plum).lerp(chalk,roof).lerp(carbon,deep);
      hemi.intensity=1.84+.29*roof+.24*deep;
      sun.color.copy(white).lerp(warm,market*.56).lerp(indigo,deep*.63);
      sun.intensity=2.04+.28*roof-.52*deep;
      sweep(frame);
      const h=renderer.domElement.height;
      lanterns(atlas,h);
      const boss=s.mobs.find(m=>m.site.id===r.gate);
      const outbreak=boss?.crystal?.mist&&boss.aggressive?1.53:1;
      const quiet=atlas||s.dwelling?.inside||s.reach?.isolated;
      const exposure=(.40+.25*fade(73,162,hypot(x,z)))*(1-low);
      breeze.update(t,p.x,p.z,quiet?0:exposure);
      // A streamed school is already visible from the guild side. Keep
      // its local spores on this bank and follow the raised approach.
      const path=globalThis.GrandeWorld&&!quiet&&Coast.uplands?.approach?.(p.x,p.z);
      const here=path?.b?.to===r.id;
      const strength=here&&!path.b.coast?fade(.49,.91,path.t):Number(here||r.contains(x,z));
      haze(quiet,strength*(1-.93*high-.25*market)*outbreak,h,x,z,low);
    }};
  };
})(globalThis.GrandeRegion);
