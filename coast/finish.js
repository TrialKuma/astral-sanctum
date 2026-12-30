"use strict";

// The island palette comes from the terrain mesh. A shared world-space field
// adds contact at object bases, stranded sea grass and small surface changes
// without generating more colliders or stamping square textures per building.
const CoastFinish=(()=>{
  const {cos,sin,sqrt,PI,max,min,hypot}=Math,TAU=PI*2;
  function shadows(T,props){
    const size=2048,tile=document.createElement("canvas");
    tile.width=tile.height=size;
    const pen=tile.getContext("2d");
    pen.fillStyle="#fff";pen.fillRect(0,0,size,size);
    const stamp=document.createElement("canvas");stamp.width=stamp.height=128;
    const ink=stamp.getContext("2d"),f=ink.createRadialGradient(64,64,0,64,64,64);
    f.addColorStop(0,"#000");f.addColorStop(.27,"#000a");f.addColorStop(.7,"#0002");f.addColorStop(1,"#0000");
    ink.fillStyle=f;ink.fillRect(0,0,128,128);
    const footprint={grove:[2.83,2.32,.56],pine:[2.34,2.01,.6],thrift:[1.29,.91,.25],reeds:[1.3,.93,.34],
      crag:[1.93,1.58,.61],lantern:[.81,.81,.74],crystal:[1.68,1.4,.5],cargo:[2.17,1.9,.64],
      cottage:[6.91,4.69,.77],beacon:[4.83,4.83,.83],mill:[4.1,3.8,.84],market:[4.3,3.15,.74],
      logpile:[2.51,2.29,.72],nets:[2.42,1.68,.39],belfry:[5.28,4.14,.72]};
    const {minX,maxX,minZ,maxZ}=Coast.bounds;
    const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2,span=max(maxX-minX,maxZ-minZ)+32,scale=size/span;
    for(const p of props){
      if(!p.zone||p.y<0)continue;
      const [w,h,alpha]=footprint[p.key]||[1.78,1.45,.42];
      pen.save();pen.translate(size/2+(p.x-cx)*scale,size/2+(p.z-cz)*scale);pen.rotate(-p.yaw);
      pen.scale(scale*p.scale,scale*p.scale);pen.globalAlpha=alpha;
      pen.drawImage(stamp,-w,-h,2*w,2*h);
      if(p.key==="grove"||p.key==="pine"){
        pen.globalAlpha=.64;pen.drawImage(stamp,-.84,-.7,1.68,1.4);
      }
      pen.restore();
    }
    const mask=new T.CanvasTexture(tile);mask.flipY=false;
    mask.userData.coords=new T.Vector3(cx,cz,span);
    return mask;
  }
  // Inland water has a visible bed. Reuse the terrain's flow field for
  // crossed wind ripples and reflect a sky gradient, without a camera pass.
  function pondWater(T,ink,time,strength){
    const pond=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
    pond.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{poolFlow:{value:ink},poolTime:time,poolStrength:strength});
      const links="varying vec3 poolPos; varying vec2 poolDepth;\n";
      s.vertexShader=links+s.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        poolPos=position;poolDepth=uv;`);
      s.fragmentShader=links+`
        uniform sampler2D poolFlow;
        uniform float poolTime,poolStrength;
      `+s.fragmentShader.replace("#include <color_fragment>",`
        vec2 p=poolPos.xz;
        float t=poolTime,amount=poolStrength;
        vec4 bank=texture2D(poolFlow,p*.062);
        vec2 path=mat2(.78,-.626,.626,.78)*p;
        vec4 a=texture2D(poolFlow,p*vec2(.17,.42)+vec2(.012,-.057)*t);
        vec4 b=texture2D(poolFlow,path*vec2(.49,.23)+.12*a.rg+vec2(-.048,.021)*t);
        vec2 wind=sin(vec2(dot(p,vec2(2.3,11.4)),dot(path,vec2(14.3,-3.2)))
            +vec2(1.65,-1.97)*t+8.*vec2(a.b,b.g)+bank.rg*9.);
        vec2 slope=(a.rg+b.br-1.)*.145+wind*.03;
        vec3 normalPond=normalize(vec3(slope.x*amount,1.,slope.y*amount));
        vec3 eye=normalize(cameraPosition-poolPos);
        vec3 bounce=reflect(-eye,normalPond);
        float fresnel=pow(1.-clamp(dot(eye,normalPond),0.,1.),3.);
        vec3 sky=mix(vec3(.76,.76,.66),vec3(.19,.42,.66),smoothstep(.03,.82,bounce.y));
        float clouds=texture2D(poolFlow,bounce.xz*.67/(.35+max(.0,bounce.y))+.0018*t).g;
        sky=mix(sky,vec3(.83,.82,.76),.38*smoothstep(.46,.76,clouds));
        float depth=max(.0,poolDepth.x);
        float eddy=depth+(.076*(bank.r-.5)+.042*(b.g-.5)+.014*wind.y)*amount;
        float wet=smoothstep(.0,.082,eddy)*smoothstep(.0,.025,depth);
        float distanceIn=1.-smoothstep(.26,1.07,poolDepth.y+.23*(bank.g-.5));
        float column=smoothstep(.025,.57,depth);
        float deep=column*(.34+.66*distanceIn);
        vec3 shallows=mix(vec3(.074,.398,.336),vec3(.48,.224,.18),step(vColor.b,vColor.r));
        vec3 body=mix(shallows,vColor.rgb,deep)*(.91+.19*bank.b);
        float reflectance=(.045+.58*fresnel)*amount;
        vec3 pool=mix(body,sky,reflectance);
        float sun=pow(max(0.,dot(bounce,normalize(vec3(-78.,83.,21.)))),240.);
        float peaks=.4*wind.x+.25*wind.y+1.12*(a.g-.5)+.73*(b.r-.5);
        float shine=smoothstep(.71,1.1,peaks)*smoothstep(.45,.72,b.b+.19*bank.b);
        float sheen=(a.g+b.b-1.)*.031+.007*(wind.x+wind.y);
        float edge=(1.-smoothstep(.007,.043,abs(eddy-.068)))*smoothstep(.32,.66,a.b);
        float caustic=(1.-smoothstep(.01,.095,abs(a.b+b.g-1.)))*column*(1.-deep);
        pool+=(vec3(.42,.85,.96)*(sheen+.041*caustic)+vec3(1.,.97,.84)*(.34*sun+(.095+.08*fresnel)*shine+.26*edge))*amount;
        float opacity=mix(.235,.825,column)+.12*distanceIn+.08*fresnel;
        diffuseColor=vec4(pool,wet*min(.965,opacity)*(1.-smoothstep(1.12,1.18,poolDepth.y)));`);
    };
    return pond;
  }

  function surfaces(T,materials,landscape,water,foam,time,strength){
    const field=globalThis.CoastDelivery?.catalog?.fields?.flow;
    const ink=new T.TextureLoader().load(field?.first||
      (typeof ElementFields==="undefined"?"./coast/vfx/flow.png":ElementFields.flow));
    if(field)CoastDelivery.whenUsed(field.url,[ink]);
    ink.wrapS=ink.wrapT=T.RepeatWrapping;ink.colorSpace=T.NoColorSpace;
    const ao=shadows(T,landscape.props);
    for(const [index,m] of materials.entries()){
      const base=m.onBeforeCompile;
      m.customProgramCacheKey=()=>"coast-paint-"+index;
      m.onBeforeCompile=function(shader,...args){
        base.call(this,shader,...args);
        shader.uniforms.soil={value:ink};shader.uniforms.occlude={value:ao};shader.uniforms.soilCoverage={value:ao.userData.coords};
        const clay=index%2;
        const bank=clay?"":"varying float bankMask;\n";
        shader.vertexShader=bank+(clay?"":"attribute float poolBank;\n")+"varying vec3 worldSoil;\n"+shader.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\nworldSoil=(modelMatrix*vec4(position,1.)).xyz;"+(clay?"":"bankMask=poolBank;"));
        shader.fragmentShader=bank+"varying vec3 worldSoil; uniform sampler2D soil,occlude; uniform vec3 soilCoverage;\n"+shader.fragmentShader
          .replace("#include <roughnessmap_fragment>",`
            #include <roughnessmap_fragment>
            vec2 q=worldSoil.xz;
            vec4 largeField=texture2D(soil,q*.0417);
            vec4 weave=texture2D(soil,q*.21+(largeField.rg-.5)*.061);
            vec4 sand=texture2D(soil,q*.93);
            float value=largeField.g*.52+weave.b*.29+sand.a*.19;
            float detail=weave.r+weave.b+sand.g-.5*3.;
            float contact=texture2D(occlude,(q-soilCoverage.xy)/soilCoverage.z+.5).r;
            vec3 meadowInk=mix(vec3(.61,.90,.97),vec3(1.19,1.09,.79),smoothstep(.34,.71,value));
            vec3 path=mix(vec3(.87,.82,.82),vec3(1.08,1.06,1.01),smoothstep(.26,.75,value));
            diffuseColor.rgb*=${clay?"path":"meadowInk"}*(1.+detail*${clay?".265":".184"});
            ${clay?"":`
            if(bankMask>.001){
              float level=worldSoil.y+.24*(weave.r-.5)+.14*(sand.b-.5);
              float bank=bankMask*(1.-smoothstep(.81,1.19,level));
              vec3 gravel=mix(vec3(.24,.175,.098),vec3(.57,.445,.264),smoothstep(.23,.79,value));
              gravel*=.77+.38*sand.g+.22*detail;
              float damp=1.-smoothstep(.78,.96,level);
              diffuseColor.rgb=mix(diffuseColor.rgb,gravel*mix(1.,.76,damp),bank);
              roughnessFactor=mix(roughnessFactor,.64,bank*damp);
            }`}
            diffuseColor.rgb*=mix(vec3(.26,.37,.44),vec3(1.),contact);
            float mica=smoothstep(.77,.89,sand.b)*smoothstep(.43,.71,weave.a);
            diffuseColor.rgb+=vec3(.105,.087,.052)*mica;
          `)
          .replace("#include <normal_fragment_maps>",`
            #include <normal_fragment_maps>
            normal=normalize(normal+vec3(weave.g-.5,sand.b-.5,0.)*.235);
          `);
      };
    }
    const sea=water.onBeforeCompile;
    water.onBeforeCompile=function(s,...args){
      sea.call(this,s,...args);
      s.uniforms.surf={value:ink};
      s.fragmentShader="uniform sampler2D surf;\n"+s.fragmentShader.replace("#include <opaque_fragment>",`
        vec2 uv=chartWater*.052;
        vec4 depthMap=texture2D(surf,uv*.61);
        vec4 swellA=texture2D(surf,uv*vec2(1.3,3.9)+tideClock*vec2(.012,-.026));
        vec4 swellB=texture2D(surf,uv*vec2(2.4,7.1)+.21*swellA.rg+tideClock*vec2(.019,.024));
        float shore=smoothstep(.34,.81,diffuseColor.g);
        float lace=1.-smoothstep(.005,.052,abs(swellA.b+swellB.r-1.04));
        float crest=smoothstep(.63,.86,swellA.a*.56+swellB.g*.44);
        float glint=pow(clamp(swellB.a*.63+swellA.b*.57,0.,1.),9.);
        vec3 shallows=mix(vec3(.048,.42,.41),vec3(.37,.75,.64),smoothstep(.22,.85,depthMap.a));
        outgoingLight=mix(outgoingLight,shallows,.18*shore);
        outgoingLight*=vec3(.91,.997,1.03)*(.78+.32*depthMap.g+.096*swellA.g);
        outgoingLight+=vec3(.54,.74,.65)*waveStrength*(.52*glint+.16*lace*shore+.34*crest);
        #include <opaque_fragment>`);
    };
    foam.transparent=true;foam.depthWrite=false;
    foam.onBeforeCompile=s=>{
      s.uniforms.foamTime=time;s.uniforms.surf={value:ink};
      s.vertexShader="varying vec2 drift;\n"+s.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        drift=position.xz;`);
      s.fragmentShader="varying vec2 drift;uniform float foamTime;uniform sampler2D surf;\n"+s.fragmentShader.replace("#include <opaque_fragment>",`
        vec4 foam=texture2D(surf,drift*.27+foamTime*vec2(.023,-.074));
        diffuseColor.a=.07+.73*smoothstep(.32,.822,foam.r*.48+foam.a*.52);
        #include <opaque_fragment>`);
    };
    return pondWater(T,ink,time,strength);
  }

  // A handful of bent, two-tone leaves, seed spikes and scalloped flower
  // heads, shared by whole patches. The stem stays pinned in wind.
  function sprig(T,variant,clippings){
    const rand=CoastArt.rng(734+variant*37);
    const points=[],colors=[],index=[];
    function vertex(p,c,k=1){
      points.push(...p);colors.push(c.r*k,c.g*k,c.b*k);
      return points.length/3-1;
    }
    // Keep one actual roadside leaf and one ripe stem, folds and shading
    // included, for the harbour gusts. Don't consume another random draw.
    function clip(start,first){
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(points.slice(start*3),3));
      g.setAttribute("color",new T.Float32BufferAttribute(colors.slice(start*3),3));
      g.setIndex(index.slice(first).map(i=>i-start));
      g.center();g.computeVertexNormals();g.computeBoundingSphere();
      clippings.push(g);
    }
    const herb=new T.Color(variant===1?0xa6c16b:0xc7ca76),dark=new T.Color(0x4b8469);
    const head=new T.Color(variant===1?0xffeabb:0xffd99e);
    const count=variant===1?13:variant===2?16:23;
    for(let j=0;j<count;j++){
      const a=2.4*j,b=rand()*TAU,d=sqrt(rand())*.66;
      const x=cos(a)*d,z=sin(a)*d;
      const h=(.23+.32*rand())*(variant===2?1.42:1);
      const bend=h*(variant===1?1.08:.28+rand()*.7),width=(variant===1?.072:.035)*(.72+rand()*.51);
      const c=dark.clone().lerp(herb,rand()*.85+.12);
      let prev=0;
      for(let k=0;k<=3;k++){
        const u=k/3,w=width*(.35+.7*sin(PI*u))*(k===3?.037:1);
        const y=h*(1.57*u-.57*u*u)-.065;
        const X=x+bend*cos(b)*u*u+.09*u,Z=z+bend*sin(b)*u*u;
        const left=vertex([X+sin(b)*w,y,Z-cos(b)*w],c,.23+.86*u);
        vertex([X-sin(b)*w,y+.009,Z+cos(b)*w],c,.32+.87*u);
        if(k)index.push(prev,left,left+1,prev,left+1,prev+1);
        prev=left;
      }
      if(variant===1&&!j)clip(0,0);
    }
    if(variant>0)for(let j=0;j<(variant===1?6:8);j++){
      const a=j*2.4,d=.16+.37*rand(),x=d*cos(a),z=d*sin(a),h=.49+rand()*.32;
      const first=index.length,start=vertex([x-.013,-.04,z],dark,.4);
      vertex([x+.014,-.04,z],herb,.43);
      vertex([x+.134,h,z-.04],herb,.9);
      vertex([x+.111,h,z-.04],herb,.86);
      index.push(start,start+1,start+2,start,start+2,start+3);
      for(let l=0;l<6;l++){
        const b=TAU*l/6;
        const o=variant===1?.088:.035,stem=variant===2?.036*l:0;
        const X=x+.12+stem*.45,Z=z-.04,Y=h+stem;
        const c=vertex([X,Y,Z],head,.74);
        vertex([X+o*cos(b-.67),Y+.028,Z+o*sin(b-.67)],head,1.23);
        vertex([X+o*1.26*cos(b),Y+(variant===1?.048:.079),Z+o*1.26*sin(b)],head,1.56);
        vertex([X+o*cos(b+.67),Y+.031,Z+o*sin(b+.67)],head,1.27);
        index.push(c,c+1,c+2,c,c+2,c+3);
      }
      if(variant===2&&!j)clip(start,first);
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute(points,3));
    g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    const normals=new Float32Array(points.length);
    for(let i=1;i<normals.length;i+=3)normals[i]=1;
    g.setAttribute("normal",new T.BufferAttribute(normals,3));
    g.setIndex(index);g.computeBoundingSphere();return g;
  }
  function flora(T,scene,landscape,time,fieldWind){
    const slots=[[],[],[]],rand=CoastArt.rng(51397);
    const hues={port:[0xe5bb77,0xd7d88e,0x97b581],wood:[0x86ca9a,0xb1d490,0x6ba491],
      tide:[0x81cdab,0xb7cfb1,0x71b496],salt:[0xe8a586,0xdebfa1,0xee9393],
      kiln:[0xc9806b,0xd59251,0xcca467],bell:[0xc78f66,0xe4c197,0xbd9d87],
      star:[0xbab0ee,0xd1a6cc,0x98c3c4],sail:[0xb7c987,0xeacc73,0xccb972],reed:[0x9eb887,0xdbca82,0x84b373]};
    function plant(i,x,z,size,kind){
      if(Coast.norm(i,x,z)>.957||Coast.deck(x,z))return;
      const y=Coast.height(i,x,z);
      if(y<.82)return;
      const ink=new T.Color(hues[i.id][(rand()*3)|0]).lerp(new T.Color(0xffffff),.61);
      const angle=rand()*TAU;
      if(i.id==="port"&&CoastArt.onPaving(x,z,.82*size))return;
      slots[kind].push({x,y,z,size:size*.84,angle,ink});
    }
    for(const i of Coast.islands){
      if(i.id==="guild"||i.survey)continue;
      for(const path of Coast.paths(i)){
        for(let j=1;j<path.length;j++){
          const [x,z]=path[j-1],dx=path[j][0]-x,dz=path[j][1]-z,len=hypot(dx,dz);
          if(len<.3)continue;
          for(let v=rand()*3;v<len;v+=1.25+rand()*3.96){
            const sign=rand()<.5?-1:1;
            const width=(1.97+rand()*.79)*sign;
            const X=x+(v*dx-dz*width)/len,Z=z+(v*dz+dx*width)/len;
            for(let n=0;n<3;n++)plant(i,X+rand()-.5,Z+rand()-.5,.57+rand()*.64,
              n===0&&rand()<.52?(rand()>.47?1:2):0);
          }
        }
      }
    }
    for(const p of landscape.props){
      if(!p.zone||!["grove","pine","thrift","cottage","market","beacon","crag","logpile","crystal","reeds"].includes(p.key))continue;
      const i=Coast.byId.get(p.zone),building=p.key==="beacon"||p.key==="cottage"||p.key==="market";
      if(!i)continue;
      for(let j=0;j<(building?11:3);j++){
        const a=TAU*rand(),r=(building?2.92+rand()*1.04:.42+rand())*p.scale;
        const x=p.x+r*cos(a),z=p.z+r*sin(a);
        plant(i,x,z,.71+rand()*.75,j%3===0?(rand()>.49?1:2):0);
      }
    }
    const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
    const breeze=fieldWind?.sprig||(s=>{
      s.uniforms.grassClock=time;
      s.vertexShader="uniform float grassClock;\n"+s.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vec2 foot=instanceMatrix[3].xz;
        float gust=sin(dot(foot,vec2(.54,.38))+grassClock*1.71);
        transformed.x+=position.y*position.y*(gust*.164+.084*sin(4.*grassClock+foot.x));
        transformed.z+=position.y*position.y*.089*sin(foot.y*1.2+grassClock*2.);
      `);
    });
    mat.customProgramCacheKey=()=>fieldWind?"field-sprig":"coast-sprig";
    mat.onBeforeCompile=s=>{
      breeze(s);
      s.fragmentShader=s.fragmentShader.replace("#include <opaque_fragment>",`
        outgoingLight=mix(outgoingLight,diffuseColor.rgb*.98,.58);
        #include <opaque_fragment>`);
    };
    const dummy=new T.Object3D(),clippings=[];
    const patches=slots.map((plants,j)=>{
      const g=sprig(T,j,clippings),batch=new T.InstancedMesh(g,mat,plants.length);
      batch.receiveShadow=true;batch.frustumCulled=false;
      batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
      scene.add(batch);
      for(const p of plants){
        dummy.position.set(p.x,p.y-.018,p.z);dummy.rotation.y=p.angle;
        dummy.scale.set(p.size,p.size,p.size);dummy.updateMatrix();p.transform=dummy.matrix.clone();
      }
      return {plants,batch};
    });
    let lastX=Infinity,lastZ=Infinity,lastRange=0;
    function update(focus,atlas,rx,rz){
      for(const b of patches)b.batch.visible=!atlas;
      if(atlas||hypot(focus.x-lastX,focus.z-lastZ)<4&&Math.abs(rx-lastRange)<4)return;
      lastX=focus.x;lastZ=focus.z;lastRange=rx;
      for(const {plants,batch} of patches){
        let n=0;
        for(const p of plants){
          if(Math.abs(p.x-focus.x)>rx+6||Math.abs(p.z-focus.z)>rz+6)continue;
          batch.setMatrixAt(n,p.transform);batch.setColorAt(n++,p.ink);
        }
        batch.count=n;
        if(n){
          for(const attr of [batch.instanceMatrix,batch.instanceColor]){
            attr.clearUpdateRanges();attr.addUpdateRange(0,n*attr.itemSize);attr.needsUpdate=true;
          }
        }
      }
    }
    update.clippings=clippings;
    return update;
  }
  function contacts(T,scene,project){
    const geom=new T.PlaneGeometry(2,2).rotateX(-PI/2);
    const ink=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{},
      vertexShader:`varying vec2 point;
        void main(){
          point=2.*uv-1.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 point;
        void main(){
          float a=1.-smoothstep(.0,1.,length(point));
          gl_FragColor=vec4(.05,.081,.098,.56*a*a+.13*a);
        }`
    });
    const batch=new T.InstancedMesh(geom,ink,Coast.sites.length+1),node=new T.Object3D();
    const up=new T.Vector3(0,1,0),slope=new T.Vector3();
    batch.frustumCulled=false;batch.renderOrder=1;scene.add(batch);
    function stamp(x,z,w,d){
      node.position.set(x,project(x,z)+.072,z);
      slope.set(Coast.floor(x-.5,z)-Coast.floor(x+.5,z),1,Coast.floor(x,z-.5)-Coast.floor(x,z+.5)).normalize();
      node.quaternion.setFromUnitVectors(up,slope);node.scale.set(w,1,d);node.updateMatrix();
      batch.setMatrixAt(batch.count++,node.matrix);
    }
    return (hero,targets,atlas)=>{
      batch.visible=!atlas;
      if(atlas)return;
      batch.count=0;stamp(hero.position.x,hero.position.z,.96,.68);
      for(const o of targets)if(o?.parent&&o.visible&&o.castShadow)stamp(o.position.x,o.position.z,1.43*o.scale.x,1.13*o.scale.x);
      batch.instanceMatrix.needsUpdate=true;
    };
  }
  // Twin seals of the final causeway. Bake the fixed metalwork together, so
  // the arch and all of its mouldings share a single opaque submission.
  function tideGate(T,scene){
    const b=Coast.bridges.find(v=>v.gate),p=Coast.crossing(b,.5);
    const gate=new T.Group(),vertices=[],normals=[],colors=[];
    const iron=0x34505b,bronze=0xbf883e,gilt=0xf1c570,oxide=0x338481;
    function part(g,x,y,z,col,roll=0,pitch=0){
      const color=new T.Color(col);
      g.rotateZ(roll);g.rotateX(pitch);g.translate(x,y,z);
      const {position:a,normal:n}=g.attributes;
      const count=g.index?g.index.count:a.count;
      for(let j=0;j<count;j++){
        const id=g.index?g.index.getX(j):j;
        vertices.push(a.getX(id),a.getY(id),a.getZ(id));
        normals.push(n.getX(id),n.getY(id),n.getZ(id));
        colors.push(color.r,color.g,color.b);
      }
      g.dispose();
    }
    const band=(r,y,x,h,c)=>part(new T.CylinderGeometry(r,r,h,12),x,y,0,c);
    const post=new T.LatheGeometry([[0,-.2],[.29,-.2],[.29,.28],[.23,.35],[.19,.43],[.18,3.1],
      [.23,3.24],[.24,3.39],[.13,3.53],[0,3.63]].map(([x,y])=>new T.Vector2(x,y)),16);
    for(const side of [-1,1]){
      const x=side*(b.width*.5-.3);
      part(post.clone(),x,0,0,iron);
      for(const h of [.19,.43,2.63,3.12,3.39])band(h<.34?.31:.245,h,x,.085,bronze);
      part(new T.SphereGeometry(.18,14,10),x,3.61,0,gilt);
    }
    post.dispose();
    const curve=x=>2.72+.92*(1-(2*x/b.width)**2);
    for(let i=-6;i<=6;i++){
      const x=i*b.width/15,h=curve(x);
      part(new T.CylinderGeometry(.059,.092,h,8),x,h/2,0,iron);
      for(const y of [.32,h-.17])band(.117,y,x,.073,bronze);
      part(new T.BoxGeometry(.136,.136,.132),x,h-.46,.064,gilt,PI/4);
    }
    for(const y of [.16,.5])part(new T.BoxGeometry(b.width-.44,.118,.263),0,y,0,bronze);
    for(const height of [-.09,.10]){
      const path=Array.from({length:29},(_,j)=>{
        const x=(j/28-.5)*(b.width-.48);return new T.Vector3(x,curve(x)+height,0);
      });
      part(new T.TubeGeometry(new T.CatmullRomCurve3(path),40,.089,8),0,0,0,height>0?gilt:oxide);
    }
    const seals=Coast.sites.filter(s=>s.seal),jewels=[];
    for(const side of [-1,1]){
      const x=side*1.3,y=1.81;
      part(new T.CylinderGeometry(.72,.72,.24,40),x,y,0,0x152f3b,0,PI/2);
      for(const r of [.62,.74])part(new T.TorusGeometry(r,.044,6,42),x,y,.135,r>.7?bronze:gilt);
      for(let j=0;j<8;j++){
        const angle=j*PI/4,d=j%2?.326:.42;
        part(new T.ConeGeometry(j%2?.103:.148,j%2?.33:.53,4),x-sin(angle)*d,y+cos(angle)*d,.17,
          j%2?oxide:gilt,angle);
      }
      const lens=new T.Mesh(new T.IcosahedronGeometry(.236,1),
        new T.MeshStandardMaterial({color:0x47dcbb,roughness:.23,metalness:.23}));
      lens.position.set(x,y,.21);gate.add(lens);jewels.push(lens);
    }
    const g=new T.BufferGeometry();
    for(const [key,data] of Object.entries({position:vertices,color:colors,normal:normals}))
      g.setAttribute(key,new T.Float32BufferAttribute(data,3));
    const frame=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,metalness:.33,roughness:.46,side:T.DoubleSide}));
    frame.castShadow=frame.receiveShadow=true;gate.add(frame);
    // Keep the relief on the visible (+Z) side even if the path was authored northbound.
    gate.position.set(p.x,p.y,p.z);gate.rotation.y=Math.atan2(p.dx,p.dz)+(p.dz<0?PI:0);scene.add(gate);
    return game=>{
      gate.visible=!game.opened();
      if(!gate.visible)return;
      for(const [i,jewel] of jewels.entries()){
        const lit=seals.some(s=>s.seal===(i?"sail":"bell")&&game.state.defeated[s.id]);
        jewel.material.color.setHex(lit?0x8effd1:0x165254);
        jewel.material.emissive.setHex(lit?0x32cfa2:0x061414);
        jewel.rotation.y=.48*game.state.time;
      }
    };
  }
  return {surfaces,flora,contacts,tideGate};
})();
