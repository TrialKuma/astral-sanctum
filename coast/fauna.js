"use strict";

// Character coordinates are in metres, upright on Y and facing +Z. Each animal
// has a single skinned surface. Bind-pose geometry is shared between hunts.
const TideFauna=((platform)=>{
  const {assets}=platform;
  const kinds=new Map();
  // The packed meshes are a classic local script so the game can still be
  // opened from disk. The original rigs also work while the paint decodes.
  const hides=new Map(),decoding=[];
  function install(name,asset){
    const image=assets.image();
    const ready=new Promise(done=>{
      image.onload=()=>{hides.set(name,{...asset,image});done(true);};
      image.onerror=()=>done(false);
    });
    decoding.push(ready);
    image.src=asset.paint;
    return ready;
  }
  // The field swaps skins on the next tick. A one-shot thumbnail render
  // can instead wait for the local script and all its textures.
  const packs=globalThis.CoastDelivery?.catalog?.hides;
  const base=assets.scriptURL?.(packs?"./coast/fauna.js":undefined);
  async function load(file){
    if(!base)return;
    try{await assets.script(assets.url(file,base).href,{keep:true});}
    catch{return;} // Keep the procedural rig when the local pack is unavailable.
    return Promise.all(decoding);
  }
  let sea;
  const preload=()=>sea??=load("assets/sea-hide.js");
  const pending=new Map();
  function warm(key,opening=false){
    if(!packs?.[key]||hides.has(key))return;
    if(pending.has(key))return pending.get(key);
    const job=(opening?Promise.resolve():CoastDelivery.painted).then(async()=>{
      const response=await assets.fetch(packs[key],{cache:"force-cache",priority:opening?"high":"low"});
      if(!response.ok)throw Error("Missing skin "+key);
      if(!await install(key,await response.json()))throw Error("Missing paint "+key);
    }).catch(()=>{
      // Fall back to the original local atlas if an individual skin is unavailable.
      if(key.startsWith("guild-"))return globalThis.GrandeFoes?.ready;
      return preload();
    });
    pending.set(key,job);
    return job;
  }
  // Expeditions ship their own rigged creatures. The bestiary can still request both packs.
  if(!packs&&!globalThis.Grande?.region&&!globalThis.Grande?.ric)preload();
  const {sin,cos,PI,abs,min,max,sqrt,pow,hypot}=Math, TAU=2*PI;
  const clamp=(v,a=0,b=1)=>max(a,min(v,b));
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const grade=(a,b,t)=>a.map((x,i)=>mix(x,b[i],clamp(t)));
  const scale=(a,t)=>[a[0]*t,a[1]*t,a[2]*t];
  const palette=new Map();
  function rgb(hex){
    if(typeof hex!=="number")return hex;
    if(!palette.has(hex))palette.set(hex,[16,8,0].map(k=>pow(((hex>>k)&255)/255,2.2)));
    return palette.get(hex);
  }
  const tint=(a,f)=>scale(rgb(a),f);
  const blend=(a,b,f)=>grade(rgb(a),rgb(b),f);
  function grain(T){
    let seed=793;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const n=128,values=new Float32Array(n*n);
    for(let width=4;width<=n;width*=2){
      const field=Float32Array.from({length:width*width},random);
      const f=(x,y)=>field[(x%width)+width*(y%width)];
      for(let i=0;i<n;i++)for(let j=0;j<n;j++){
        const x=i*width/n,y=j*width/n,u=x|0,v=y|0;
        values[i+n*j]+=mix(mix(f(u,v),f(u+1,v),x-u),mix(f(u,v+1),f(u+1,v+1),x-u),y-v);
      }
    }
    const texture=new T.DataTexture(Uint8Array.from(values,v=>255*clamp(.5+(v-3)*.29)),n,n,T.RedFormat);
    texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.magFilter=T.LinearFilter;
    texture.minFilter=T.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;
    return texture;
  }

  // Surface stores the finish and light contribution. The grain is sampled
  // in rest space, so painted details follow bending limbs without swimming.
  function enamel(T,map,feedback,canopy){
    const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.8});
    canopy?.prepare(mat);
    mat.customProgramCacheKey=()=>(mat.map?"fauna-paint":"fauna-grain")+(canopy?"-tree":"");
    mat.onBeforeCompile=s=>{
      s.uniforms.fleck={value:map};
      s.uniforms.impact={value:feedback.impact};
      s.uniforms.rim={value:feedback.rim};
      canopy?.shade(s,{test:"finish.x<-.5",amount:.63});
      s.uniforms.livery={value:feedback.livery};
      s.uniforms.beacon=feedback.beacon;
      s.uniforms.city=feedback.city;
      const data="varying vec3 hidePoint; varying vec2 finish;\n";
      s.vertexShader=data+"attribute vec2 surface;\n"+s.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\n hidePoint=position; finish=surface;");
      s.fragmentShader=data+"uniform sampler2D fleck; uniform vec4 impact, rim; uniform vec2 city; uniform float livery,beacon;\n"+s.fragmentShader
        .replace("#include <map_fragment>",`
          #ifdef USE_MAP
          vec3 paint=texture2D(map,vMapUv).rgb;
          bool outfitted=city.x==3.||city.x==4.;
          bool prop=outfitted&&vMapUv.x>.674;
          // A front projection would repeat the buckle, chain and shirt on the
          // back. Continue the tabard or waistcoat in the actor's rest space.
          if(outfitted&&!prop&&hidePoint.z<0.){
            bool watch=city.x==3.;
            float x=hidePoint.x,y=hidePoint.y,w=abs(x);
            float waist=watch?1.23:1.13;
            float shoulder=watch?1.8:1.71;
            float back=smoothstep(.015,.142,-hidePoint.z)*(1.-smoothstep(.24,.361,w))*
              smoothstep(watch?.55:.925,watch?.68:.99,y)*(1.-smoothstep(shoulder-.045,shoulder+.064,y));
            vec3 cloth=watch?vec3(.011,.084,.109):vec3(.168,.038,.025);
            float seam=abs(w-.154+.045*(y-waist));
            cloth*=.74+.33*smoothstep(.001,.039,seam);
            vec3 brass=vec3(.405,.196,.047);
            float trim=watch?abs(y-(1.448+.53*w)):abs(y-1.54-.36*x);
            vec3 panel=watch?vec3(.059,.071,.096):cloth*.71;
            panel=mix(panel,vec3(.041,.015,.012),1.-smoothstep(.029,.043,trim));
            panel=mix(panel,brass,1.-smoothstep(.004,.013,watch?trim:abs(trim-.025)));
            cloth=mix(cloth,panel,smoothstep(.016,.046,y-waist));
            float strap=abs(y-waist-.064*w);
            vec3 belt=mix(vec3(.063,.023,.014),brass,1.-smoothstep(.006,.014,abs(w-.188)));
            cloth=mix(cloth,belt,1.-smoothstep(.042,.067,strap));
            paint=mix(paint,cloth,back);
            if(!watch){
              float hair=smoothstep(0.,.072,-hidePoint.z)*(1.-smoothstep(.092,.17,w))*
                smoothstep(1.633,1.744,y)*(1.-smoothstep(1.818,1.896,y));
              paint=mix(paint,vec3(.053,.018,.011),hair);
            }
          }
          float value=dot(paint,vec3(.23,.64,.13));
          if(livery==1.){
            if(city.x==0.)paint=mix(paint*vec3(1.13,.88,.82),vec3(1.,.59,.21),smoothstep(.22,.62,value)*.57);
            if(city.x==2.||city.x==3.){
              float enamel=smoothstep(.006,.07,min(paint.g,paint.b)-paint.r);
              paint=mix(paint,vec3(.35,.96,1.13)*value*1.57,enamel);
              paint+=vec3(.28,.15,.027)*smoothstep(.09,.38,paint.r-paint.b);
            }
            if(city.x==4.&&!prop){
              float band=smoothstep(.011,.046,paint.r-paint.g)*(1.-smoothstep(.038,.055,vMapUv.y));
              paint=mix(paint,vec3(.22,.75,1.29)*value,band);
            }
          }
          if(livery==3.)paint*=vec3(.86,.88,.98);
          if(livery==4.||livery==6.){
            float sash=smoothstep(.025,.14,paint.r-paint.g*2.1)*(1.-smoothstep(.12,.23,paint.g));
            vec3 dye=livery==4.?vec3(.34,1.,.48):vec3(.23,.81,1.);
            paint=mix(paint,dye*(value*2.2+.035),sash);
          }
          diffuseColor.rgb*=paint;
          #endif
        `)
        .replace("#include <color_fragment>",`
          #include <color_fragment>
          vec2 st=vec2(hidePoint.x+hidePoint.z*.61,hidePoint.z*.55-hidePoint.y);
          float fur=step(3.5,finish.x);
          float patina=texture2D(fleck,st*1.2).r-.5;
          float tooth=texture2D(fleck,st*vec2(5.+7.*fur,5.-3.8*fur)).r-.5;
          float stria=texture2D(fleck,st*vec2(17.,2.)+patina*.14).r;
          float coat=step(1.5,finish.x)*(1.-step(2.5,finish.x));
          float scaleMark=smoothstep(.68,.80,stria+.2*patina)*coat;
          diffuseColor.rgb*=1.+patina*.39+tooth*(.22+fur*.47)+scaleMark*.41;
          diffuseColor.rgb+=vec3(.041,.034,.018)*scaleMark;
          float ash=.68*(patina+.55)+tooth*.28+hidePoint.y*.125;
          if(rim.w>.0 && ash<rim.w*1.45)discard;
        `)
        .replace("#include <roughnessmap_fragment>",`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp((finish.x<.5?.84:finish.x<1.5?.48:finish.x<2.5?.53:finish.x<3.5?.18:.87)+tooth*.17,.12,1.);
        `)
        .replace("#include <metalnessmap_fragment>",`
          #include <metalnessmap_fragment>
          metalnessFactor=(finish.x>.5 && finish.x<1.5)?.36:.025;
        `)
        .replace("#include <emissivemap_fragment>",`
          #include <emissivemap_fragment>
          totalEmissiveRadiance+=diffuseColor.rgb*(finish.y+.054);
          #ifdef USE_MAP
          if(livery>=2.&&livery!=3.){
            bool keeper=livery!=5.;
            totalEmissiveRadiance+=diffuseColor.rgb*.106;
            vec3 lightColor=keeper?vec3(1.,.37,.03):vec3(.11,.64,1.);
            float glass=keeper?smoothstep(.52,.88,paint.r)*smoothstep(.08,.19,paint.g):smoothstep(.16,.74,paint.b);
            float center=1.-smoothstep(.115,.27,abs(hidePoint.x));
            totalEmissiveRadiance+=lightColor*center*glass*beacon*smoothstep(.04,.21,hidePoint.z);
          }
          if(city.x>0.){
            totalEmissiveRadiance+=paint*.13;
            vec2 uv=outfitted?vMapUv*vec2(1.5,1.):vMapUv;
            vec3 lightInk=vec3(0.);
            if(prop){
              float azure=smoothstep(.115,.64,paint.b-paint.r);
              float crack=smoothstep(.101,.46,paint.b-max(paint.r,paint.g));
              lightInk=city.x==3.?vec3(.023,.25,.48)*azure:vec3(.65,.062,.94)*crack;
            }else if(city.x==1.){
              float crystal=smoothstep(.06,.37,paint.b-paint.r);
              float fissure=smoothstep(.083,.27,paint.g-paint.r);
              lightInk=vec3(.27,.05,.72)*crystal+vec3(.11,.93,1.)*fissure;
              lightInk+=vec3(.3,.92,1.)*(1.-smoothstep(.002,.009,length(uv-vec2(.931,.256))));
            }else if(city.x==2.){
              vec2 dial=uv-vec2(.5,.429);
              float range=length(dial);
              lightInk=vec3(.05,.84,1.)*smoothstep(.11,.45,paint.g-paint.r);
              // The second hand sweeps on the actual painted dial, even at a steep angle.
              vec2 hand=vec2(sin(city.y),cos(city.y));
              float needle=(1.-smoothstep(.002,.006,abs(dot(dial,hand))))*
                smoothstep(.043,.065,range)*(1.-smoothstep(.132,.153,range))*
                step(0.,dot(dial,vec2(hand.y,-hand.x)))*step(.13,hidePoint.z);
              lightInk+=vec3(1.,.67,.22)*needle;
            }else if(city.x==3.){
              vec2 slit=(uv-vec2(.5,.11))*vec2(1.,5.);
              lightInk=vec3(.06,.86,1.)*smoothstep(0.,.117,hidePoint.z)*((1.-smoothstep(.006,.054,length(slit)))+
                smoothstep(.11,.38,paint.g-paint.r));
            }else if(city.x==5.||city.x==6.){
              bool rat=city.x==6.;
              vec2 eye=rat?vec2(.893,.431):vec2(.911,.177);
              lightInk=(rat?vec3(1.,.32,.04):vec3(.86,.25,1.))*
                (1.-smoothstep(.001,.012,length((uv-eye)*vec2(1.38,1.))));
            }
            totalEmissiveRadiance+=lightInk*(.46+.73*beacon);
          }
          #endif
        `)
        .replace("#include <opaque_fragment>",`
          float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.55);
          vec3 warm=mix(vec3(.082,.11,.132),vec3(.54,.22,.041),rim.z);
          outgoingLight+=warm*(edge+.024);
          // A coloured edge across the entry side of the body. Never flash the whole pack.
          float wave=dot(hidePoint.xz,rim.xy)+.16*hidePoint.y+tooth*.17;
          float mark=.19+.66*(1.-smoothstep(-.9,.85,wave))+.55*edge;
          // Preserve the dark side of a city enemy at contact. The near
          // edge catches the flash, leaving the silhouette and gait legible.
          if(city.x>0.&&impact.w>0.){
            float nearSide=1.-smoothstep(-.26,.27,wave-.16*hidePoint.y);
            mark=.055+nearSide*(.52+1.41*edge);
          }
          outgoingLight+=impact.xyz*mark*impact.w+vec3(.36,.52,.64)*scaleMark*edge;
          if(rim.w>0.)outgoingLight+=vec3(3.,1.35,.31)*(1.-smoothstep(0.,.13,ash-rim.w*1.45));
          #include <opaque_fragment>
        `);
    };
    return mat;
  }

  function sculpt(T,form,rank,rigOnly){
    const points=[],colors=[],finishes=[],bones=[],weights=[],triangles=[],distant=[],joints=[];
    let uvs;
    const vec=p=>new T.Vector3(p[0],p[1],p[2]);
    function joint(p,parent=-1){
      joints.push({p,parent});return joints.length-1;
    }
    const root=joint([0,0,0]);
    function vertex(p,col,bone=0,coat=0,glow=0,uv){
      if(uv&&!uvs)uvs=Array(points.length/3*2).fill(0);
      if(uvs)uvs.push(uv?.[0]??0,uv?.[1]??0);
      points.push(p[0],p[1],p[2]);
      colors.push(...rgb(col));finishes.push(coat,glow);
      if(typeof bone==="number"){
        bones.push(bone,0,0,0);weights.push(1,0,0,0);
      }else{
        const [a,b,f]=bone;
        bones.push(a,b,0,0);weights.push(1-f,f,0,0);
      }
    }
    function grid(w,h,fn,wrap=false,reverse=false,verticalStep=0){
      if(rigOnly)return;
      const first=points.length/3,stride=w+(wrap?0:1);
      for(let j=0;j<=h;j++)for(let i=0;i<stride;i++)fn(i/w,j/h,i,j);
      // Reuse the original skin and normals when the actor covers few pixels.
      // Keep curve control rings, both sides of seams and all end caps.
      function connect(out,cols,rows){
        for(let j=0;j<rows;j++){
          const base=first+Math.round(j*h/rows)*stride;
          const step=first+Math.round((j+1)*h/rows)*stride-base;
          for(let i=0;i<cols;i++){
            const a=base+Math.round(i*w/cols),b=base+Math.round((i+1)*w/cols)%stride;
            if(reverse)out.push(a,a+step,b,b,a+step,b+step);
            else out.push(a,b,a+step,b,b+step,a+step);
          }
        }
      }
      connect(triangles,w,h);
      const cols=w<=4?w:Math.max(4,Math.ceil(w/2));
      connect(distant,cols,verticalStep?Math.ceil(h/verticalStep):h>4?Math.ceil(h/2):h);
    }
    // Cubic cross sections, with optional asymmetric profile and joint blend.
    function curve(knots,v){
      const l=knots.length-1,k=clamp(v)*l,i=min(l-1,Math.floor(k)),t=k-i;
      const a=knots[max(0,i-1)],b=knots[i],c=knots[i+1],d=knots[min(l,i+2)];
      return b.map((n,j)=>{
        const q=c[j],r=n+(q-n)*(3-2*t)*t*t+.5*t*(1-t)*((1-t)*(q-a[j])-t*(d[j]-n));
        return j<3?r:max(.00015,r);
      });
    }
    function sweep(knots,color,bone=0,opt={}){
      // Interpolate round and oval sections in the same five coordinates.
      knots=knots.map(k=>k.length===4?[...k,k[3]]:k);
      const {n=10,steps=2,axis=[1,0,0],coat=0,glow=0,shape}=opt;
      const rings=(knots.length-1)*steps;
      let center,A,B;
      grid(n,rings,(u,v,i)=>{
        if(!i){
          center=curve(knots,v);
          const D=vec(curve(knots,v+.001)).sub(vec(curve(knots,v-.001))).normalize();
          const a=vec(axis).projectOnPlane(D);
          if(a.lengthSq()<.0001)a.set(0,0,1).projectOnPlane(D);
          A=a.normalize();B=D.clone().cross(A);
        }
        const theta=TAU*u,x=cos(theta),y=sin(theta);
        const p=vec(center).addScaledVector(A,x*center[3]).addScaledVector(B,y*(center[4]??center[3])).toArray();
        if(shape)shape(p,x,y,v,u,center);
        vertex(p,typeof color==="function"?color(x,y,v,u,p):color,
          typeof bone==="function"?bone(v,p):bone,coat,glow);
      },true,false,steps>3?2:steps);
    }
    function dot(p,r,c,b=0,coat=0,glow=0,n=9){
      const [x,y,z]=p,[w,h,d]=typeof r==="number"?[r,r,r]:r;
      grid(n,Math.max(4,Math.floor(n*.59)),(u,v)=>{
        const a=u*TAU,l=(v-.5)*PI;
        vertex([x+w*cos(l)*cos(a),y+h*sin(l),z-d*cos(l)*sin(a)],c,b,coat,glow);
      },true);
    }
    function cord(path,r,c,b=0,opt={}){
      const dx=abs(path[0][0]-path.at(-1)[0]),dz=abs(path[0][2]-path.at(-1)[2]);
      sweep(path.map((p,i)=>[...p,typeof r==="number"?r:r[i]]),c,b,
        {n:6,steps:2,axis:dx>dz?[0,0,1]:[1,0,0],...opt});
    }
    function ring(p,w,h,t,c,b=0,opts={}){
      const {face=false,coat=1,glow=0,n=24}=opts;
      grid(6,n,(u,v)=>{
        const q=TAU*u,a=TAU*v,x=(w+cos(q)*t)*cos(a),z=(h+cos(q)*t)*sin(a),y=sin(q)*t;
        vertex([p[0]+x,p[1]+(face?z:y),p[2]+(face?y:z)],c,b,coat,glow);
      },true,face);
    }
    function vanes(x,y,z,angle,len,width,drop,col,bone,coat=0){
      grid(2,4,(u,v)=>{
        const side=(u*2-1)*sin(v*PI)*width;
        vertex([x+len*v*cos(angle)-side*sin(angle),y-drop*v+.04*sin(PI*v)-abs(side)*.5,z+len*v*sin(angle)+side*cos(angle)],
          tint(col,.67+.47*v+.2*sin(u*PI)),bone,coat);
      },false,false,2);
    }
    function stretchLegs(scale){
      for(let i=1;i<points.length;i+=3)points[i]+=scale*clamp(points[i]);
      for(const {p} of joints)p[1]+=scale*clamp(p[1]);
    }
    const animate=form({root,grid,joint,vertex,sweep,cord,dot,ring,vanes,curve,rank,stretchLegs});
    if(rigOnly)return {joints,animate};
    const geo=new T.BufferGeometry();
    if(uvs)geo.setAttribute("uv",new T.Float32BufferAttribute(uvs,2));
    for(const [key,list,size]of [["position",points,3],["color",colors,3],["surface",finishes,2],["skinWeight",weights,4]])
      geo.setAttribute(key,new T.Float32BufferAttribute(list,size));
    geo.setAttribute("skinIndex",new T.Uint16BufferAttribute(bones,4));
    geo.setIndex(triangles);geo.computeVertexNormals();geo.computeBoundingSphere();
    const low=new T.BufferGeometry();
    for(const key of Object.keys(geo.attributes))low.setAttribute(key,geo.attributes[key]);
    low.setIndex(distant);low.boundingSphere=geo.boundingSphere;
    return {geo,low,joints,animate};
  }

  // See art/monsters/bake.py. Three joint weights and both index lists share
  // one bind pose. Each variant still has an independent pose and feedback.
  const decode=assets.base64;
  function geometry(T,bytes,{count,full,coat,normals}){
    const words=new Uint16Array(bytes.buffer),coords=new Int16Array(bytes.buffer);
    const geo=new T.BufferGeometry();
    for(const [name,width] of [["position",3],["color",3],["surface",2],["uv",2],["skinWeight",4]])
      geo.setAttribute(name,new T.BufferAttribute(new Float32Array(count*width),width));
    geo.setAttribute("skinIndex",new T.BufferAttribute(new Uint16Array(count*4),4));
    const {position,skinIndex,skinWeight,color,surface,uv}=geo.attributes;
    for(let i=0;i<count;i++){
      const j=i*8,k=j*2+10;
      position.setXYZ(i,coords[j]/8192,coords[j+1]/8192,coords[j+2]/8192);
      uv.setXY(i,words[j+3]/65535,words[j+4]/65535);
      skinIndex.setXYZ(i,bytes[k],bytes[k+1],bytes[k+2]);
      const f=bytes[k+3]/255,g=bytes[k+4]/255,ao=bytes[k+5]/160;
      skinWeight.setXYZ(i,1-f-g,f,g);
      color.setXYZ(i,ao,ao,ao);
      surface.setXY(i,coat,0);
    }
    geo.setIndex(new T.BufferAttribute(words.subarray(count*8,count*8+full),1));
    if(normals)geo.setAttribute("normal",new T.BufferAttribute(new Int8Array(decode(normals).buffer),3,true));
    else geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }
  function closeSurface(T,asset,bytes){
    // Each species shares one in-flight request. Its existing mesh and pose
    // remain valid while the additional vertices are decoded or unavailable.
    const lod={geo:null};
    let pending=false,retryAt=0;
    lod.request=()=>{
      if(pending||lod.geo||platform.time()<retryAt)return;
      pending=true;
      CoastDelivery.painted.then(async()=>{
        const response=await assets.fetch(asset.near,{cache:"force-cache",priority:"low"});
        if(!response.ok)throw Error("Missing close surface");
        const data=await response.json();
        const tail=decode(data.mesh),offset=asset.count*16;
        if(data.count<asset.count||offset+tail.byteLength!==data.count*16+data.full*2)throw Error("Incomplete close surface");
        await new Promise(done=>platform.idle(done,180,0));
        const all=new Uint8Array(offset+tail.byteLength);
        all.set(bytes.subarray(0,offset));all.set(tail,offset);
        lod.geo=geometry(T,all,{...data,coat:asset.coat});
      }).catch(()=>{retryAt=platform.time()+30000;}).finally(()=>{pending=false;});
    };
    return lod;
  }
  function unpack(T,asset){
    const bytes=decode(asset.mesh),geo=geometry(T,bytes,asset);
    let low=geo,lod;
    if(asset.near)lod=closeSurface(T,asset,bytes);
    else{
      // Classic local packets already contain both index buffers.
      low=new T.BufferGeometry();
      for(const [name,attr] of Object.entries(geo.attributes))low.setAttribute(name,attr);
      low.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer,asset.count*16+asset.full*2),1));
      low.boundingSphere=geo.boundingSphere;
    }
    const texture=new T.Texture(asset.image);
    texture.flipY=false;texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=4;texture.needsUpdate=true;
    return {geo,low,texture,lod};
  }

  function create(T,linkPaint,sight,detail){
    const shared=new Map(),actors=new WeakMap(),map=grain(T);
    let paintQueued=false;
    const skins=new Map();
    function dress(rig){
      if(!skins.has(rig.asset))skins.set(rig.asset,unpack(T,hides.get(rig.asset)));
      rig.geo?.dispose();rig.low?.dispose();
      Object.assign(rig,skins.get(rig.asset));
    }
    const flashes=[0xff852a,0x48caff,0x39ffc1,0x89bbff,0x55f6fb,0xffb239,0xff6415,0xff9b43];
    function spawn(site){
      const key=site.isBoss?site.type:site.kind;
      // Reward colours are independent of the creature/boss uniform.
      const rank=!site.resource&&["reef","bonus","mine","echo"].includes(site.role)?1:0;
      const {form,variant}=kinds.get(key);
      if(packs)warm(key);
      else if(!site.skin)preload();
      const id=key+"-"+rank;
      if(!shared.has(id)){
        const rig=sculpt(T,form,rank,hides.has(key));
        rig.asset=key;
        if(hides.has(key))dress(rig);
        shared.set(id,rig);
      }
      const stock=shared.get(id),rig=variant?variant(T,stock,site.loot):stock;
      const {geo,joints,animate}=rig;
      const livery=key==="keeper"?(site.home==="wood"?4:site.home==="bell"?6:2):
        key==="skipper"?3:key==="warden"?5:rank;
      const cityType={rift:1,clock:2,guard:3,thug:4,hound:5,rat:6}[site.skin]||0;
      const feedback={livery,city:{value:new T.Vector2(cityType,0)},beacon:{value:0},impact:new T.Vector4(0,0,0,0),rim:new T.Vector4(0,0,0,0)};
      const mesh=new T.SkinnedMesh(geo,enamel(T,map,feedback,key==="tree"?sight:null)), chain=[];
      if(rig.dye){
        feedback.dye=rig.dye.clone();
        if(typeof GrandeMinerals!=="undefined")
          GrandeMinerals.inlay(T,mesh.material,detail!=="full","1.-smoothstep(.04,.29,abs(finish.x-3.))","harvest",feedback.dye);
      }
      for(const {p,parent} of joints){
        const bone=new T.Bone();
        bone.position.fromArray(p);
        if(parent>=0)bone.position.sub(new T.Vector3().fromArray(joints[parent].p));
        (chain[parent]||mesh).add(bone);chain.push(bone);
      }
      // An already decoded hide is part of the shader variant we pre-link.
      if(rig.texture)mesh.material.map=rig.texture;
      mesh.bind(new T.Skeleton(chain));
      mesh.name=site.id;mesh.castShadow=mesh.receiveShadow=true;
      // The first downloaded skin adds USE_MAP to the same skinned shader.
      // Link that variant while the image loads. Keep the unpainted material
      // for live frames until the matching UVs and skin arrive together.
      if(linkPaint&&!paintQueued&&packs?.[key]&&!mesh.material.map){
        paintQueued=true;
        CoastDelivery.painted.then(()=>{
          if(mesh.material.map)return;
          mesh.material.map=map;
          try{linkPaint(mesh);}
          finally{mesh.material.map=null;mesh.material.needsUpdate=true;}
        }).catch(()=>{}); // A lost GL context can rebuild on normal use.
      }
      mesh.boundingSphere=geo.boundingSphere.clone();mesh.boundingSphere.radius+=.75;
      const coastForm=globalThis.GrandeSeaForms?.bind(T,mesh,key,site);
      const surface=coastForm&&rig.texture?geo:null;
      if(surface)mesh.geometry=coastForm(surface);
      actors.set(mesh,{feedback,rig,variant,stock,loot:site.loot,coastForm,surface,chain,base:chain.map(b=>b.position.clone()),animate,last:-1});
      return mesh;
    }
    function update(mesh,m,t,floor,pixelsPerMetre=Infinity){
      const a=actors.get(mesh), fresh=a.last<0||t<a.last||t-a.last>.32||m.step<a.step;
      if(a.variant&&a.loot!==m.site.loot){
        a.loot=m.site.loot;
        a.rig=a.variant(T,a.stock,a.loot);
        a.feedback.dye.copy(a.rig.dye);
      }
      const rig=a.rig;
      if(!rig.texture&&hides.has(rig.asset))dress(rig);
      if(rig.texture&&!mesh.material.map){
        mesh.material.map=rig.texture;mesh.material.needsUpdate=true;
        mesh.boundingSphere.copy(rig.geo.boundingSphere);mesh.boundingSphere.radius+=.75;
      }
      // Compare the original tier, even when it has a local painted surface.
      const small=pixelsPerMetre*m.site.size<((a.surface||mesh.geometry)===rig.low?41:37);
      if(!small&&rig.lod&&!rig.lod.geo)rig.lod.request();
      const surface=small?rig.low:(rig.lod?.geo||rig.geo);
      if(a.coastForm&&rig.texture){
        if(a.surface!==surface){
          // Classic near and far share the original full-resolution normals.
          if(!a.surface&&surface!==rig.geo)a.coastForm(rig.geo);
          mesh.geometry=a.coastForm(surface,small);
          a.surface=surface;
        }
      }else mesh.geometry=surface;
      const delta=fresh?0:max(0,t-a.last);
      // When a guard break cancels a loaded blow the combat state changes
      // immediately. Carry the previous pose into the stagger for a few frames.
      if(m.site.skin){
        const interrupted=m.broken>0||m.dead;
        if(fresh||!interrupted)a.release=null;
        else if(!a.interrupted){
          a.release={at:t,pose:a.chain.map(o=>[o.position.clone(),o.quaternion.clone()])};
        }
        a.interrupted=interrupted;
      }
      if(fresh){
        a.motion=0;a.yaw=m.dir;a.impact=-1;a.travel=0;a.x=m.x;a.z=m.z;
      }
      if(!fresh && a.step!==m.step){
        a.impact=t;
        a.fromX=a.x-m.x;a.fromZ=a.z-m.z;
      }
      const move=hypot(m.x-a.x,m.z-a.z);
      if(delta>0){
        const d=Math.atan2(sin(m.dir-a.yaw),cos(m.dir-a.yaw));
        a.yaw+=d*(1-Math.exp(-(m.warn?19:11)*delta));
        if(move<.6)a.travel+=move;
        a.motion=mix(a.motion,clamp(move/(delta*1.45)),1-Math.exp(-delta*15));
      }
      a.x=m.x;a.z=m.z;a.last=t;a.step=m.step;
      const elapsed=a.impact<0?20:t-a.impact;
      const dash=1-smooth(0,.105,elapsed);
      mesh.position.set(m.x+(a.fromX||0)*dash,floor,m.z+(a.fromZ||0)*dash);
      mesh.rotation.y=a.yaw;
      mesh.scale.setScalar(m.site.size);
      for(let i=0;i<a.chain.length;i++){
        const o=a.chain[i];o.position.copy(a.base[i]);o.rotation.set(0,0,0);
      }
      const wind=m.warn?clamp(1-m.windup/m.warn.duration):0;
      const strike=Math.exp(-elapsed*9);
      // Keep the wind-up for a moment through impact. The raised claws and
      // fists have already dropped at that point and must not pop up again.
      const ready=smooth(0,.79,wind);
      a.prepared=fresh?ready:max(ready,a.prepared*Math.exp(-delta*11));
      const action=m.action,sec=action?t-action.at:99;
      const short=!!action&&action.duration<.3;
      const lightPrep=short?smooth(0,action.duration*.73,sec)*(1-smooth(action.duration*.74,action.duration+.03,sec)):0;
      const snap=short?smooth(action.duration-.067,action.duration,sec)*(1-smooth(action.duration+.032,action.duration+.21,sec)):0;
      const cue=m.reaction,age=cue?t-cue.at:10;
      const fighter=m.site.skin==="guard"||m.site.skin==="thug";
      // A new warning can replace the combat action on the very next tick.
      // Keep the arm's return on its original clock while the warning starts.
      if(fighter){
        if(m.dead||m.broken>0)a.sweep=null;
        else if(action?.name==="Heavy_Sweep"||(short&&!action.name))a.sweep=action;
        else if(fresh||!m.warn)a.sweep=null;
      }
      const death=m.dead&&m.fall!=null?clamp((t-m.fall)/.38):0;
      const stagger=smooth(0,.4,m.broken);
      // The old flash channel remains useful to the bestiary pose inspector.
      const hit=cue?0:sin(clamp(m.flash/.16)*PI);
      const {impact,rim}=a.feedback;
      if(a.feedback.city.value.x===2)a.feedback.city.value.y=t*1.59+ready*2.84+.8*strike;
      a.feedback.beacon.value=(.62+.16*sin(3.2*t+m.phase)+1.65*ready+1.1*lightPrep+2*strike)*(1-stagger);
      impact.w=0;rim.set(0,0,m.heat>0?.55+.28*sin(6*t):0,smooth(.19,1,death));
      if(m.warn){
        rim.z=wind;
        if(m.site.ranged&&!m.site.isBoss)impact.set(.19,.38,.51,ready*(.14+.07*sin(t*24)));
      }
      let kick=0,twist=0,lag=0,localX=0,localZ=0,hold=0,cut=0,point=0;
      if(cue && age>=0 && age<.55){
        const {ux,uz,i,side,weight,melee}=cue;
        cut=melee==="blade"?side:0;point=melee==="spear"?1:0;
        localX=ux*cos(a.yaw)-uz*sin(a.yaw);
        localZ=ux*sin(a.yaw)+uz*cos(a.yaw);
        rim.x=localX;rim.y=localZ;
        const color=rgb(cue.superCrit?0xff8b36:point?0x84f3fd:flashes[i]??0xffcd74);
        // A salvo needs a dark interval between contacts. Stacking the normal
        // 148 ms flash over every shot washes out all of the shell detail.
        const volley=cue.sk?.hits>1&&cue.sk.interval>0&&cue.sk.interval<.16;
        const flashEnd=volley?min(.076,cue.sk.interval*.76):melee?.107:.148;
        const strength=volley?.13+.18*weight:melee?.23+.18*weight:.29+weight*.56;
        impact.set(...color,(1-smooth(min(.012,flashEnd*.2),flashEnd,age))*strength);
        if(m.site.skin)impact.w*=1.35-.88*smooth(.017,.079,age);
        const dur=cue.shatter?.41:volley?cue.sk.interval:melee?(cut<0?.30:.263):i<0?.225:i===1?.35:.39;
        // Pose the hit before stop time. The leading joint is caught in the
        // impact while the more distant joints still retain their prior pose.
        // Catch the colliding shoulder on the very first frame. The feet
        // stay planted on ordinary hits, with a shorter recoil in plate.
        const u=age/dur+(fighter&&!cue.dot?.073:melee?.057:0);
        const mass=(m.site.isBoss?.54:1)/sqrt(max(.87,m.site.size));
        const power=min(1.35,weight*mass*(cue.shatter?1.55:volley?.38:1));
        const impulse=x=>smooth(-.041,.132,x)*(1-smooth(.245,.78,x))
          -.183*smooth(.53,.77,x)*(1-smooth(.77,1,x));
        kick=impulse(u)*power;
        lag=impulse(u-(melee?.147:.118))*power;
        twist=side*(cut?.86:point?.10:i===2?1.28:i===5?.81:i===1?.21:.39);
        hold=power*(1-smooth(.036,.125,age));
        const brace=fighter?(m.site.skin==="guard"?.36:.56):1;
        const dx=(m.site.resource?0:cut?.235:point?.32:i===1?.41:i===2?.22:.17)*kick*brace;
        const dz=(m.site.resource?0:melee?.035:.18)*twist*kick*brace;
        mesh.position.x+=ux*dx-uz*dz;
        mesh.position.z+=uz*dx+ux*dz;
        if(!m.site.resource&&!fighter)mesh.position.y+=max(0,kick)*(cut>0?.015:cut<0?.093:point?.026:.076);
      }
      if(m.slide && t>=m.slide.at){
        const k=(1-clamp((t-m.slide.at)/.18))**3;
        mesh.position.x+=m.slide.dx*k;mesh.position.z+=m.slide.dz*k;
      }
      // Halt just the body's oscillation for the contact beat. Attack clocks and
      // the player's movement keep running even on long multi-target attacks.
      a.animate(a.chain,{time:t+m.phase-Math.min(.042,Math.max(0,age))*hold,travel:a.travel/m.site.size,move:a.motion,
        ready:Math.min(1,a.prepared+lightPrep*.46+(m.dash?.89:0)),wind:!m.warn&&elapsed<.4?1:wind,
        strike:Math.max(strike,snap*.82),hit,snap,lightPrep,action:action?.name,stagger,
        charging:!!m.warn,elapsed,contactAge:age,
        sweepTime:a.sweep?t-a.sweep.at:0,sweepDuration:a.sweep?.duration??0,
        kick,lag,twist,localX,localZ,cut,point,fall:smooth(.06,.91,death)});
      if(snap&&!fighter)a.chain[0].position.z+=snap*(m.site.ranged?.1:.245);
      a.coastForm?.tickHalo?.(m,t);
      mesh.castShadow=death<.49;
      if(death>0){
        a.chain[0].position.y-=.54*smooth(.28,1,death);
        a.chain[0].rotation.z+=.54*smooth(.18,.93,death)*(cue?.side||1);
      }
      if(a.release){
        const remain=1-smooth(-.018,.091,t-a.release.at);
        if(!remain)a.release=null;
        else for(let i=0;i<a.chain.length;i++){
          const [position,rotation]=a.release.pose[i];
          a.chain[i].position.lerp(position,remain);
          a.chain[i].quaternion.slerp(rotation,remain);
        }
      }
    }
    return {spawn,update};
  }
  return {create,install,load,warm,loaded:key=>hides.has(key),get ready(){return preload();},register:(kind,form,variant)=>kinds.set(kind,{form,variant}),rgb,tint,blend,mix,clamp,smooth,TAU};
})(CoastPlatform.browser);
