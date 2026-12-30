// The joinery comes from the registered Pixal houses. Nothing in this file
// changes the doors, collision data, floor plans or the original shell meshes.
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateReturns=factory();
})(function(){
  "use strict";
  const {abs,cos,sin,PI,min,max,floor}=Math;
  const family={town:0,vista:0,backs:0,terrace:1,ridge:1,backlane:1};
  const prefix="lu-return-";

  // Original Pixal vertices and UVs, clipped at the bevels. The common
  // opening stays empty so the house's own recessed glass shows through.
  // One unit spans the original sash, depth is still in metres.
  function reuse(T,glbs,detail){
    if(glbs[prefix+"blue"])return;
    const mesh=k=>glbs[k].scene.getObjectByProperty("isMesh",true);
    const words=b=>{
      const text=atob(b),out=new Uint8Array(text.length);
      for(let i=0;i<out.length;i++)out[i]=text.charCodeAt(i);
      return new Uint16Array(out.buffer);
    };
    function piece(k,g,m,far){
      if(far&&detail){
        const short=new T.BufferGeometry();
        for(const [key,value]of Object.entries(g.attributes))short.setAttribute(key,value);
        short.setIndex(new T.BufferAttribute(words(far),1));
        short.boundingSphere=g.boundingSphere;
        detail.set(g,short);
      }
      const scene=new T.Mesh(g,m);
      scene.updateMatrixWorld(true);
      glbs[prefix+k]={scene};
    }
    // A shared atlas with a separate material keeps the house-door discard
    // shader on its intended surface. No image or sampler is copied here.
    const joinery=mesh("town").material.clone();
    for(const key of ["blue","bloom","stone"]){
      const [stream,close,far]=crop[key],data=words(stream),n=data.length/5;
      const xyz=new Float32Array(3*n),uv=new Uint16Array(2*n);
      for(let i=0;i<n;i++){
        for(let j=0;j<3;j++)xyz[i*3+j]=(data[i*5+j]-32768)/20000;
        uv[i*2]=data[i*5+3];uv[i*2+1]=data[i*5+4];
      }
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.BufferAttribute(xyz,3));
      g.setAttribute("uv",new T.BufferAttribute(uv,2,true));
      g.setIndex(new T.BufferAttribute(words(close),1));
      g.computeVertexNormals();g.computeBoundingSphere();
      piece(key,g,joinery,far);
    }
    // Even at arm's length these are small accents. Start with the existing
    // street LOD and share all its attributes. The second index set is for
    // the narrow strip before the whole trim sector drops out of view.
    for(const key of ["ivy","urn"]){
      const obj=mesh(key),g=detail?.get(obj.geometry)||obj.geometry;
      piece(key,g,obj.material,crop[key]);
    }
    // Reuse the tiled pitch and timber lintel of the Pixal market roof.
    // Its ridge sinks into the front wall. Keep the original UVs, tangent
    // frame and material; only the triangle list differs from the market.
    const canopy=mesh("lu-pergola"),roof=canopy.geometry,p=roof.attributes.position;
    function pitch(index){
      const out=new Uint32Array(index.length);
      let n=0;
      for(let i=0;i<index.length;i+=3){
        const a=index[i],b=index[i+1],c=index[i+2];
        if(min(p.getY(a),p.getY(b),p.getY(c))<2.482)continue;
        const u=p.getZ(a),v=p.getZ(b),w=p.getZ(c);
        if(max(u,v,w)<.21||min(u,v,w)<-.44)continue;
        out[n++]=a;out[n++]=b;out[n++]=c;
      }
      const part=new T.BufferGeometry();
      for(const [key,value]of Object.entries(roof.attributes))part.setAttribute(key,value);
      part.setIndex(new T.BufferAttribute(out.slice(0,n),1));
      part.boundingSphere=roof.boundingSphere;
      return part;
    }
    const porch=pitch(roof.index.array);
    // Clip the same original street LOD for the distant eaves. Like the
    // market, retain the source if the index packet has been superseded.
    const level=globalThis.LusgateStreetLevels?.["lu-pergola"]?.[0];
    function distantPitch([points,indices,size,code]){
      if(points!==p.count||indices!==roof.index.count||!size||size%3||size>indices)return;
      const data=atob(code),ix=new Uint32Array(size);
      let at=0,last=0;
      for(let i=0;i<ix.length;i++){
        let delta=0,b,shift=0;
        do{
          if(at>=data.length||shift>28)return;
          b=data.charCodeAt(at++);delta|=(b&127)<<shift;shift+=7;
        }while(b&128);
        last+=(delta>>>1)^-(delta&1);
        if(last<0||last>=p.count)return;
        ix[i]=last;
      }
      if(at===data.length)detail.set(porch,pitch(ix));
    }
    if(detail&&level)distantPitch(level);
    // The market scan has timber colour baked into the small joins
    // between rolls. Register just its ceramic surface on the house's
    // original tile chart. The beam and brackets keep their own UVs.
    const tiles=canopy.material.clone(),atlas=mesh("terrace").material.map;
    tiles.customProgramCacheKey=()=>"Lusgate-porch";
    tiles.onBeforeCompile=shader=>{
      shader.uniforms.houseTiles={value:atlas};
      shader.vertexShader="varying vec3 pitchUV;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vec2 metres=vec2(3.52+.502*position.x,4.74-.692*position.z);
        pitchUV=vec3((vec2(1220.,3118.)+95.*metres)/4096.,position.y+.609*position.z);`);
      shader.fragmentShader="varying vec3 pitchUV;\nuniform sampler2D houseTiles;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
        #include <map_fragment>
        vec3 tile=texture2D(houseTiles,pitchUV.xy).rgb;
        diffuseColor.rgb=mix(diffuseColor.rgb,tile,.93*smoothstep(3.83,3.929,pitchUV.z));`);
    };
    piece("porch",porch,tiles);
    const vine=mesh("ivy");
    piece("vine",vine.geometry,vine.material);
    // Unroll the original twelve Pixal treads by their scan angle (18–72
    // degrees). Keep the cut-stone edges and original winding. Wrap the
    // treads, risers and outer return onto the terrace's stone chart.
    const stairs=mesh("flight");
    const scan=stairs.geometry;
    const source=scan.attributes.position,norm=scan.attributes.normal;
    const pos=new Float32Array(source.count*3),normal=new Float32Array(pos.length);
    const uv=new Float32Array(source.count*2);
    for(let i=0;i<source.count;i++){
      const x=source.getX(i),z=source.getZ(i),r=Math.hypot(x,z);
      const t=(Math.atan2(z,x)-PI*.25)/(PI*.30),side=(3.65-r)/2.2,taper=1-.47*t;
      pos[3*i]=t;pos[3*i+1]=source.getY(i)/1.965;pos[3*i+2]=side*taper;
      const nx=norm.getX(i),nz=norm.getZ(i);
      const radial=-(x*nx+z*nz)*2.2/(r*taper);
      const run=(x*nz-z*nx)*PI*.30+.47*side*radial,up=norm.getY(i)*1.965;
      const length=Math.hypot(run,up,radial)||1;
      normal[3*i]=run/length;normal[3*i+1]=up/length;normal[3*i+2]=radial/length;
      // Measure developed distance along the full run and rise. The
      // narrow side wraps around the bevel, continuous in both LODs.
      const h=pos[3*i+1],wrap=max(0,min(1,(side-.41)/.07));
      uv[2*i]=(4018-64*side+144*wrap*(h-.584-t))/4096;
      uv[2*i+1]=(2036+140*(2.473+4.086*t+2.176*h))/4096;
      if(side>.482){
        normal[3*i]=normal[3*i+1]=0;normal[3*i+2]=1;
      }
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.BufferAttribute(pos,3));
    g.setAttribute("normal",new T.BufferAttribute(normal,3));
    g.setAttribute("uv",new T.BufferAttribute(uv,2));g.setIndex(scan.index);g.computeBoundingSphere();
    piece("flight",g,mesh("terrace").material,crop.flight);
    for(const key of ["rail","lantern"]){
      const source=mesh(key);
      piece(key,source.geometry,source.material);
    }
  }

  // Slots in measured local coordinates. The values are the horizontal
  // centre, sill elevation, sash width and height, wall depth and the wall
  // slope along its tangent. Slots follow the sign of the actual end wall.
  const small=[
    [-.27,1.27,.68,.97,4.899,.024],
    [ .05,3.26,.68,.97,4.939,.024,.054],
    [-1.30,1.37,.56,.86,4.998,.009],
    [-1.35,2.94,.53,.74,3.066,.008],
    [-3.25,2.94,.53,.74,3.072,-.013]
  ];
  const large=[
    [-2.31,1.61,.63,.93,6.824,-.018,-.091],
    [ 1.70,1.61,.63,.93,6.702,-.017,-.029],
    [-2.93,3.67,.49,.75,6.178,-.047,.044],
    [-3.17,1.45,.68,1.07,4.452,.008],
    [ 1.03,1.49,.72,.98,4.407,.008,.04],
    [ 3.84,4.14,.61,.88,3.661,-.054,-.037],
    [ 5.22,4.14,.61,.88,3.69,-.013,-.014]
  ];
  function build(town,M,trim=[]){
    const homes=[],doors=[],rows=[];
    for(const [key,x,y,z,a,sx,sy=sx,sz=sx]of town){
      if(!Object.hasOwn(family,key))continue;
      const wide=family[key],c=cos(a),s=sin(a);
      const w=(wide?6.77:4.97)*sx,d=(wide?4.29:3.04)*sz;
      homes.push({key,x,y,z,a,sx,sy,sz,c,s,wide,w,d});
      for(const [u,v,h]of wide?[[-2.68,3.407,2.49],[.72,3.955,2.42]]:[[-1.43,2.71,2.29],[3,2.967,2.49]]){
        doors.push([x+c*u*sx+s*v*sz,z-s*u*sx+c*v*sz,c,s,y,y+h*sy]);
      }
    }
    for(const house of homes){
      const {key,x,y,z,a,sx,sy,sz,c,s,wide}=house;
      const neighbors=homes.filter(h=>h!==house&&abs(h.x-x)<25&&abs(h.z-z)<25&&h.y<y+4.1*sy&&h.y+5*h.sy>y+.6);
      const gateways=doors.filter(([u,v])=>abs(u-x)<13&&abs(v-z)<13);
      const previous=trim.filter(([,m])=>abs(m[3]-x)<11&&abs(m[11]-z)<11);
      const band="trim:"+floor(x/23)+":"+floor(z/23);
      const slots=wide?large:small;
      if(wide){
        // The gallery occupies the same bay on a handful of plots.
        // Do not run a second roof through its timber brackets.
        const balcony=previous.some(([k,m])=>k==="lu-loggia"&&
          Math.hypot(m[3]-x-c*.84*sx-s*3.767*sz,m[11]-z+s*.84*sx-c*3.767*sz)<.72);
        if(!balcony){
          function eave(k,u,v,h,w,t,d,fall=0){
            const m=M(x+c*u*sx+s*v*sz,y+h*sy,z-s*u*sx+c*v*sz,a,w*sx,t*sy,d*sz);
            m[1]-=s*fall*sz;m[9]-=c*fall*sz;
            rows.push([prefix+k,m.map(n=>+n.toFixed(6)),band]);
          }
          eave("porch",.659,3.477,1.814,.462,.443,.577);
          eave("vine",-.224,4.394,3.063,.762,.644,1.07,.128);
          eave("vine",1.541,4.382,3.048,.726,.529,1.03,.152);
        }
      }
      // The next house can face any direction. Use sight lines from the
      // actual wall instead of baking a short list of camera coordinates.
      function exposure(side){
        const nx=side?side*c:-s,nz=side?-side*s:-c;
        const step=side?house.w:house.d,spread=(side?house.d:house.w)*.51;
        let clearance=0;
        for(const lane of [-1,0,1]){
          const u=x+nx*step+nz*lane*spread,v=z+nz*step-nx*lane*spread;
          let range=13;
          for(const h of neighbors){
            const dx=u-h.x,dz=v-h.z;
            const xx=dx*h.c-dz*h.s,zz=dx*h.s+dz*h.c;
            const vx=nx*h.c-nz*h.s||1e-8,vz=nx*h.s+nz*h.c||1e-8;
            const t0=(-h.w-xx)/vx,t1=(h.w-xx)/vx,t2=(-h.d-zz)/vz,t3=(h.d-zz)/vz;
            const hit=max(0,min(t0,t1),min(t2,t3));
            if(hit<=min(max(t0,t1),max(t2,t3)))range=min(range,hit);
          }
          clearance+=range;
        }
        return clearance/3;
      }
      const reach=[exposure(-1),exposure(1),exposure(0)];
      const seed=(Math.imul(floor((x+1.7)*3),1619)^Math.imul(floor((z-.8)*3),31337)^floor(a*103))>>>0;
      function place(k,side,u,bottom,depth,width,height,scale,slope=0,rise=0,grade=0){
        const q=side?side*depth:u,t=side?u:-depth;
        const px=x+c*q*sx+s*t*sz,py=y+bottom*sy,pz=z-s*q*sx+c*t*sz;
        const lateral=side?sz:sx,outward=side?sx:sz;
        const yaw=a+(side?side*PI/2:PI),nx=sin(yaw),nz=cos(yaw);
        const ivy=k==="ivy",rail=k==="rail",urn=k==="urn",lamp=k==="lantern",flight=k==="flight";
        const radius=(rail?1.79:ivy?1.25:urn?.43:lamp?.15:flight?.5:1.21)*width*lateral;
        const low=py-(ivy?height:rail?1.1:.24*height)*sy;
        for(const [dx,dz,co,si,base,top]of gateways){
          if(low>top+.14||py+height*sy<base-.14)continue;
          if(abs((px-dx)*co-(pz-dz)*si)>1.04+radius)continue;
          const forward=(px-dx)*si+(pz-dz)*co;
          if(forward>-.28-radius&&forward<1.78+radius)return;
        }
        for(const [kind,o]of previous){
          const r=kind==="ivy"?1.24:kind==="lu-pot"?.58:.15;
          if(abs(o[3]-px)>radius+r||abs(o[11]-pz)>radius+r)continue;
          if(abs((o[3]-px)*nx+(o[11]-pz)*nz)>.41)continue;
          const lo=kind==="ivy"?o[7]-o[5]:o[7]-.08;
          const hi=kind==="ivy"?o[7]:o[7]+o[5]*.68;
          if(hi<low||lo>py+(ivy?0:height*1.1)*sy)continue;
          return;
        }
        const m=M(px,py,pz,yaw,width*lateral,height*sy,scale*outward);
        m[0]+=nx*slope*width*outward;
        m[8]+=nz*slope*width*outward;
        m[1]+=nx*rise*height*outward;
        m[9]+=nz*rise*height*outward;
        m[4]+=grade*width*sy;
        rows.push([prefix+k,m.map(n=>+n.toFixed(6)),band]);
        return true;
      }
      function fit(j,k){
        const [u,b,w,h,d,slope,rise]=slots[j];
        const side=j<2?-1:j===2?1:0;
        const scale=wide&&j===0?1.24:side?1:.91;
        place(k,side,u,b,d,w,h,scale,slope,rise);
      }
      // The two plain end windows flank a projecting garden wall. Leave
      // alternate bays quiet, especially across a narrow passage.
      if(reach[0]>1.25){
        const choice=seed%6;
        const j=wide?choice%2:(choice===3||choice===4?1:0);
        fit(j,choice===1||choice===4?"bloom":"blue");
        if(reach[0]>4.4&&choice!==5){
          fit(1-j,wide&&choice===0?"bloom":wide&&choice===3?"blue":"stone");
          if(wide&&(choice===4||choice===2)&&key!=="backlane"){
            const full=key==="terrace";
            place("urn",-1,-.30,full?1.873:1.674,full?7.19:6.96,1.08,.987,.69);
          }else if(wide&&(choice===1||choice===3)){
            place("ivy",-1,-.95,4.354,6.692,.824,1.078,.87,-.008);
          }
        }
      }
      if(reach[1]>1.35||wide&&reach[1]>.55){
        const choice=(seed>>>5)%5;
        if(wide){
          // At street level all three parcels draw the terrace shell.
          // The last tread meets the upstairs sill at y=3.45 m.
          // Keep the rail foot below the treads and the full run inside
          // the sloping coping, including the narrow alley.
          if(place("rail",1,1.93,2.036,6.973,.97,.751,.495,-.092,0,.535)){
            if(!place("flight",1,1.61,1.272,6.683,4.086,2.176,.746,-.053))rows.pop();
          }
          if(choice!==1&&reach[1]>3.35)fit(2,choice===2?"bloom":"stone");
          if((seed>>>17)%8===0&&reach[1]>5)place("lantern",1,.708,4.284,6.354,.93,.82,.83);
        }else{
          fit(2,choice===1?"bloom":choice===2||choice===3?"blue":"stone");
          if(choice===4&&reach[1]>5.5)place("ivy",1,-.32,3.552,4.95,.714,.731,.91,.004);
        }
      }
      if(reach[2]>2.55){
        const choice=(seed>>>12)%6;
        if(wide){
          const j=choice<4?3+choice%2:choice===4?5:6;
          fit(j,choice===1||choice===4?"bloom":choice===3?"stone":"blue");
          if(reach[2]>6.2&&choice<3)fit(choice%2?6:5,choice===2?"bloom":"stone");
          if(reach[2]>6.2&&choice===3)place("ivy",0,4.55,5.413,3.61,.845,.738,.87,-.017);
        }else{
          fit(3+choice%2,choice===1||choice===4?"bloom":choice===0||choice===5?"blue":"stone");
          if(choice===2||choice===3)place("ivy",0,3.49,2.809,2.754,.711,.988,.923,.012);
        }
      }
    }
    return {rows};
  }
  // Each packed vertex contains the three local coordinates followed by
  // its original two atlas coordinates. No embedded bitmap or extra GLB.
  const crop={
    blue:["pS4AhAiHRFhUY/Q9sYYIh8lamWJGLX2KCIcLWJJhpS6FswiHRFhwVkRF9LQIh/1bDFYfNGK5CIcrWdlU+DqNigiHS1qNYaUu6ZMIh0RYA1+WR2KZCIdeXIddiVFYkuyGAV5wX2hLi4oIh/9cjmF6UTGY/ob/XdpdZlGnuwiH+107VJQ9Jr4Ih7lajlMwQ32KCIelW5JhOEnpxgiHo1wtUe1FvnkgkhlcHWZXXLB0IJLIX3xnJU62eSCScl0fZnJUHn0gknxeMmWgXgp7IJIoYMNlA2NWcyCS4WDaZxmbaHggkhpqemats3J7IJIkbqZl5oCMeCCSy2VwZvizOqQIhzFullqjw9O3CIfEcEVV+rhovgiHBG98U5/BqMAIh3Bw31JExxusCIddcXNYosWCkwiHGHEfX7e72J8Ih3dvxluWy0GgCIcTcqpb1s5PtQiHnHLzVSTQL5QIh9Ny8F72yzTACIcjcv9S8MpDjAiH+HEWYQfQwcoIh85yIlBwwv7OCIeScPxOS9FxqwiHA3OhWKbZJpIIh2N0fl822GPACIcmdPJSptkKrAiHY3R3WKbZHLcIh2N0d1UPJX2K5n+xVpJhTiN0jKx0Z1YJYU4j/IisdGdW+mELQf7OCIdLW/xOWibzzAiH51aKT1omEMMIh+dWOFJaJuqDCIfnVlpjWiYBigiH51azYVomqrMIh+dWZlZaJnKuCIfnVtBXWia6lAiH51bKXlomsY4Ih+dWbmBOI9jMrHRnVpFPWia/pwiH51ahWU4j2MKsdGdWSFJOI5SsrHRnVlJYWiZ2oQiH51ZWW4pBG3msdGBbSWYwQ755C4qlWx1mikFdfax0YFshZRpD/s4Ih6Jb/E7FRFZzIJLoW9pnlkSHeSCS4FssZpZEHn0gkuBbMmV5TCLOCIcsXTdPJkb+zgiHIlz8TkFSfKeAgx9etFlmUeKzCIf7XVdWZlFfqAiH+112WWZRtMYIh/tdO1FmUdeACIf7XTBkZlFDiQiH+13nYXJUzqysdHxeQlhyVGi9rHR8XsFTclQ/j6x0fF5HYHJUzYGsdHxe7WNyVPrMrHR8XohPn10efSCS/l8yZSGtHn0gkhFtMmWWqBZ9IJJSbDRlmq6yywiHT23hT5quKsUIh09tplGaroG+CIdPbXVTmq5NtQiHT230VZqunacIh09tq1martOhCIdPbT1bP8J3hQiHinDvYpquQ4oIh09toWGarrqACIdPbThkmq7tjQiHT22jYJqulJoIh09tNF2OqyLOrHTPbDdPjqvbvax0z2yiU46r7YCsdM9sKmSOq6iQrHTPbOVfjquKqax0z2wlWbbFyosIhxxxN2GOq6CyrHTPbK5Wmq7+zgiHT238Tpqu6ZQIh09tvl6armitCIdPbRhY2rnjzgiHKG8DT2q7VnMgkmpv2mdqux59IJJqbzJl5rz+zgiHqW/8Tna+ZXKsdOtvG2h2vh59rHTrbzJl/M86gAiHzHJaZKbZOoAIh2N0WmSm2fGHCIdjdEJiptnZwgiHY3RHUrLcVo2sdON0zGCy3Fq1rHTjdPFVstwtqax043Q+WbLcFYWsdON0CWOy3J7ErHTjdMxRstwrfqx043TpZKbZnX96g2N0hWSm2ap+MHhjdMdkarvQcmmPam/+Z8SgKnGsdAhrcWi0vCpxrHShb3Fo72dXcgyKsGEfaKVlKnGsdFBhcWgGaSpxrHTeYXFoXI5WcyCSAmjaZySMKnGsdKRncWjya1ZzIJJZYtpnXFYqcax0zF5xaGtaVnMgkndf2me3SlZzIJLiXNpnikEqcax0YFtxaCRCVnMQenlb2mdJfR59IJIzZTJlmq4LfvCKT23yZDOxHn0gkrxtMmVKvB59co6PbzJllkQifsyJ4FvsZHCiHn0gkk9rMmVqV6R9a4/5Xg5ll7YefSCSn24yZXa+LH7UdOtv6WSYvx59rHQacDJlK7EOfsyKu23xZBjBDn6sdFlw8WRquw5+zIpqb/Fkmq7ffnx6T225ZDPDX3+4gLJwlmSXww5+rHTCcPFkKaYOfsyK7GvxZG9fDn7Mikpg8WRNeQ5+zIqLZPFks1cOfsyKBV/xZIpIDn7Miodc8WRmUQ5+zIr7XfFk6NgOfqx0RHTxZHJUtn7jfXxew2SUPw5+rHQNW/FkjqvSfvh6z2y8ZNotDn6sdCNY8WRaJsV+WnnnVr9kTiMOfqx0Z1bxZClU6n7jeHBetmQBYOp+43hiYLZkrHbqfuR4HWS2ZN176n7kePdktmR4XOp+5HjOX7ZkRJzqfuR4S2q2ZIql6n7jeNFrtmT7rUp/iX41bZtk26xKf/94BW2bZL1KSn+8f+Ncm2RVXEp/q3TIX5tk9XdKf6t0U2SbZLedSn+rdIhqm2SOq0p/rHTPbJtkeLxKf7x/l2+bZGZRSn+8f/tdm2R2vq9/JYTrb4Bk+69Kf7x/iW2bZHJUSn+sdHxem2RCQEp/vH8qW5tk1rs6gAiHfG9aZCItOoAIhwVYWmQvNDqACIcuWVpkwTw6gAiHllpaZIMjOoDqdHBWWmRmUTqACIf7XVpkR1I6gFWDIF5aZDlNOoAIh0xdWmSarjqACIdPbVpkQts6gBV9p3RaZHwlOoBpg8NWWmRaJjqACIfnVlpkCUQ6gAiHyVtaZC62OoAIh45uWmSXrDqAmXn6bFpkMsM6gAiHsnBaZGesIs4jePJsN0/AVCLOrHSIXjdP6FMizjB2ZV43T2ZR/s4Ih/td/E4SnSnOpHRtajVPLqE2z4p/GmvsTsCbNs+KfzVq7E7idCLOpHTRYzdPoXI2z4p/cmPsTgdp/s4/fN5h/E7mq/7OP3zdbPxOlqj+zj98Umz8Tt/b/s76d8B0/E7CfP7OP3wdZfxOPos2z4p/fmfsTmSMIs6kdK9nN09F3CrRrHTRdGVOglP+zj98VF78TldYNs+KfyBf7E60XzbPin9WYOxOocf+zgiHbHH8Tlom/s4Ih+dW/E7mZiLOpHSEYTdPWc/+zgiHsXL8TjPY/s4IhyZ0/E5aJhDQwHTnVrFOlqjozy2HUmy8TnR7Ns+Kf+Zk7E74ZmvPm4KHYd5Ok2w2z4p/c2LsTo6rlM/hhM9s007mvE7QA3upb6BOJkZO0FiHIlygThpDkNAceKJbj05RVU7QWIegXqBO5VJO0FiHOl6gTuasTtBYhwdtoE7qTU7QWIdpXaBOaHRO0FiHvWOgTkt5TtBYh4tkoE4Vik7QWIdOZ6BOUphO0FiHpWmgTnpaTtBYh3pfoE5mnU7QWId7aqBOWl9O0FiHR2CgTk66KtE7hztvZU4Ks07QWIcKbqBOc7pO0CeHQm+gTi9lTtBYhzxhoE51pU7QWIfOa6BOmEBO0AN7OFugTmZDKtFBda5bZU6qQirRrHSPW2VOZlGD01iH+13CTSZGv9ZYhyJc4UxxdF7YWIe/Y3FM5rwZ1qx0qW8OTea8KtGsdKlvZU50zyrRrHS2cmVOZicq0ax0E1dlTgNAKtGsdCBbZU5QoyrRWId0a2VOg0Je2Kx0iVtxTPJGXthYh0NccUwDVF7YWIdpXnFMpkxe2FiHNF1xTNq5XthYhyhvcUxFfV7YWIcyZXFMeoZe2FiHtmZxTFRZXthYh0lfcUyHr17YWId2bXFMCTuy26x0TlqJSyu9XtisdLRvcUxeu17YvX9ob3FM2rmc2qx0KG/VSxhlXthYhzlhcUwFSIrarHRxXNpLunmK2qx0nWTaS7ZSitqsdDNe2kvPXIrarHTcX9pLpHKK2qx0c2PaS8+litqsdN1r2ks=","AAABAAIAAwAEAAUAAQAGAAIABgAHAAIACAAEAAcACQAIAAcACgAHAAYACAALAAQABAAMAAUABQAMAA0AAQAOAAYADgAKAAYACgAJAAcADQAMAA8AEAARABIAEAASABMAAQAKAA4ACQALAAgAEgAUABMAEQAUABIAEQAVABQAFgAXABgAGQAaABsAGgAcABsAGQAdABoAGQAeAB8AHgAdAB8AHwAdABkAHgAgAB0AHQAhABoAIgAgAB4AGgAjABwAJAAiAB4AIwAlABwAHAAlACYAIQAjABoAIAAnAB0AHQAnACEAJAAoACIAIAAiACcAIQApACMAIwApACUAKAAqACIAIgAqACcAKgArACcAJwArACEAIQArACkALAAtAC4ALwAwADEALgAyADMABQAxADQAAwA0ADUABwA2ADcAMAA4ADEAMgAAAAIAOQAEAAMAMQA6ADsANAA7ADUANgAtADcAOAA6ADEAMgACADMAMQA7ADQAAwA1ADkABwA8ADYANQA7ADkANwAtACwAPAA7AC0ALAAuADMANwAsADMAPAAtADYAOwA8ADkAPAAHADkADQAPADEAMwACADcAAgAHADcABQANADEAAwAFADQABwAEADkAPQA+AD8ADwBAADEAQAAvADEAPQBBAEIAQQARABAAQQAQAEIAQgA/AD4APgA9AEIAPwBCAEMAQgAQAEMARABFAA8ARQBAAA8ARgBHAEgARwAMAAQASQAPAAwARwAEAEgARgBIAAsASAAEAAsAEwBDABAASQBEAA8AAQAAAEoACgABAEsACgBLAAkAAQBKAEsARgALAEwASQAMAE0ATgALAAkATgAJAEsATwBLAEoAUABJAE0ATgBLAE8ADABHAE0ACwBOAEwATQBHAEwARwBGAEwAFABRABMAUgBTABgAFwBSABgAHABUAFUAGwBWAFcAGQBYAFkAHABVAFYAWgBbAFwAWgBdAFsAGQBZAF4AVABfAGAAVgBgAFcAVQBgAFYAWwBhAFwAXQAkAB4AWwBiAGEAWQBjAF4AXQBaAGQAVABgAFUAYABlAFcAWABjAFkAZgBfAFQAXQBiAFsAYwBiAF4AHgBnAF0AGQBoAFgAZwBiAF0AaABlAGMAaABjAFgAYgBnAF4AZQBoAFcAZwAeABkAaAAZAFcAZwAZAF4AZAAkAF0AGwAcAFYAGQAbAFcAaQBmAFQAFwBqAGsAaQBUAGwAJgBsABwAbABUABwAagBtAG4AawBqAG4AbwBwAHEAKAAkAHEAcQBaAG8AZABaAHEAcgApACsAJABkAHEAcwAoAHEAdAArACoAdQAqACgAdAAqAHUAcwBxAHYAdQAoAHMAcgArAHcAeAB5AHoAcQBwAHYAKwB0AHcAewB8AH0AfgB/AIAAgQCCAHwAfQBtAHsAggCBAH4AfAB7AIEAggB+AIAAGACDAIEAFwCBAGoAhACFAIYAgwB+AIEAPQCHAIgAhQARAIYAgQB7AGoAEQBBAIYAagB7AG0AfgCDABUAEQCFABUAgwAYABQAhQCEABUAQQCHAIYAgwAUABUAhAB/ABUAhwCEAIYAhwBBAIgAgQAXABYAFgAYAIEAfwB+ABUAQQA9AIgAUQAUAIkAFAAYAIkAigBSAIsAawBuAIwAQwCNAD8AjgAYAFMAjwATAFEAFwBrAJAAUgAXAIsAGACOAIkAFwCQAIsAbgCRAIwAkgCRAG4AkQBrAIwAiwCTAIoAkgCUAJEAlQBrAJEAkwCWAIoAlACXAJEAlwCUAJgAkACVAJMAmQCOAFMAmgBRAJsAnABRAJoAnQBDABMAUQCJAJsAnQATAJ4AegCfAHgAoACeAJwAlQCQAGsAigBTAFIAnACPAFEAngATAJwAmwCJAJkAjQBDAJ0AEwCPAJwAiQCOAJkAiwCQAJMAoQA/AI0AUwCKAJkAigCiAJkAowCkAKUAoACmAJ4ApwCaAKgAqACbAKkAqgCaAKcAqQCbAKsAmgCbAKgAnACaAKoApgCcAKoAmwCZAKsArACZAKIAoACcAKYAmQCsAKsAlgCtAK4ArwCdAJ4ArwCNAJ0AsACnALEAsACmAKoAsQCpALIArQCzAK4AlQCRALQArwCeALUApwCoALEAqACpALEAqgCnALAAqQCrALIArACiALMAtgC0AJcAtACRAJcAswCKAK4ArQCWALcAtACTAJUAtQCeAKYAsgCrAKwAogCKALMAigCWAK4AlgCTALcAtQCmALgAsgCsALMAuACmALAAjQC5AKEAjQCvALkAkwC0ALcAtAC6ALcAtgC6ALQAAAC7ALwAAAC8AL0ALgClAL4ASgC/AMAArwC/AMEAuwCjALwAvACjAL0AvwCvALUAvwC1AMAAegB5AG8AowChAL0ArQC3AMIAtQC4AMAAvwBKAMEATwBKAMAAeQBwAG8AeQDDAHAALgC+AMQAAADFALsASgDGAMEAXADCAMcAugBaAFwAwwB2AHAAvgClAKQAxQCkAKMAYQCzAMgAxgC5AK8AwgC3AMcAugBcAMcAlwCYAMkAvgCkAMQAxQCjALsAmACfAG8AswCtAMgAoQC5AL0AxgCvAMEAtwC6AMcApADFAMQAWgC6AMkAmABvAMkArQDCAMgAuQDGAL0AxQAAADIAxQAyAMQAugC2AJcAwwB5AHgAwgBcAMgAxgBKAL0AMgAuAMQAugCXAMkAwwB4AHYAbwBaAMkAnwB6AG8AXABhAMgASgAAAL0AuABPAMAAygBfAGYAUADLAMwAzQBJAFAAzQBQAMwARABJAM0AzgDPANAA0QDSANMAXwDUANUAygBmANQA1gByAHcA0gDRANcA1wDRANgA2ADZANAA1gB3ANoA0QDZANgA2QDOANAAzQDMANsA3ADLAN0A2wDLANwA3gAmACUAzwDOAF8A3wAwAC8A0wDLAOAA3gAlAOEAzwBfANUA4ADRANMAzADLANsAXwDKANQAcgDWAOIAywDTAN0A4QAlAOIA4wA4ADAA4gApAHIAJQApAOIA4wAwAN8A5ADPANUA5QDXANgA0gDXAOUA0gDmAOcA6ADkANQA6ADUAGYA5gDTAOcA5ADVANQA5gDdANMA0wDSAOcA6QBsACYARQDqAOsA2wDsAO0A7gDoAGYA7wBEAM0A6gBFAO8A8ADSAPEA8QDlAPIA8gDYAPMA9ADcAN0A7ADbANwA9QDQAM8AzQDbAO0A7wDNAO0ARQBEAO8AQABFAOsA0gDlAPEA5QDYAPIA2ADQAPMA9ADdAPYA7ADcAPQAaQD3APgA7gBmAPgA+QBpAGwA6wAvAEAA+gDmANIA+wDPAOQA9gDdAPoA9wDuAPgAZgBpAPgA+QBsAOkA+gDSAPAA3QDmAPoAaQD5APcALwDrAPwA0AD1APMAzwD7APUA5ADoAO4A6wD9AP4A/wDvAO0AAAHqAO8AAQHwAPEAAgH3AAMBAQH6APAA/QAAAf4ABAHeAOEABQHfAAYBBAHhAOIABgH8AP4A9wD5AOkA3wAvAAYBBAHiANoA6QAmAAMB9wDpAAMBAAH9AOoA/wDtAOwABAEmAN4ABQHjAN8A2gDiANYABgEvAPwA/QDrAOoA/ADrAP4AJgAEAQMB9QD7AAcB+wDkAAcBAAEIAf4AAAEJAQgB/wAKAQsBDAHkAO4ADQHyAA4BDwHsAPQAEAH1AAcBCQERAQgB8QDyAA0B8gDzAA4B8wD1AA4BAgESARMBFAEMARMBDAHuAPcACQEAAQsBCgH/AA8BDwH2ABUBFQH6AAEBDAH3AAIBCwHvAP8AEAEHAeQADwH0APYAEgEUARMBAAHvAAsBAQHxAA0B/wDsAA8B9gD6ABUBDAECARMBEAHkAAwB9QAQAQ4BCQEWAREBFgEJAQsBFwEBAQ0BGAEKAQ8BGQEVARoBFAEQAQwBDQEOARcBFgELARgBGAEPARkBDwEVARkBFQEBARoBGwEOARABCwEKARgBGwEQARQBAQEXARoBDgEbARcB","NQAEAAUAAQA3AAAACAAEADcACQAIADcACQA3AAEACAAJAAQABABHAAUABQBHAM0AQgAVABMAFQBRABMAFgBqAIkAWAAdABwAWABkAB8AZAAdAB8AHwAdAFgAZAAgAB0AHQArABwAKAAgAGQAIwDiABwAHADiAGwAKwAjABwAIAAqAB0AHQAqACsAIAAoACoAKwByACMAIwByAOIARQDfADEApQDFADcABQAxADUA3wA4ADEAMQA4ADsAxQAAADcAMQA7ADUANQA7AKUANQClADcABQDNADEANwAEADUAzQBFADEAPwBBAEIAQQAVAEIAPwBCAEMARwAEAEgASAAEAAkAEwBDAEIAAQAAAL8AAQC/AAkASAAJAE0AzQBHAE0AuAAJAL8AywDNAE0ACQC4AE0ARwBIAE0AagBTAIkAHABmAFYAHABWAFgAyQBnAFwAZgBfAGUAVgBlAFgAZwCzAFwAWABlAGcAZwDJAGQAZgBlAFYAZQCzAGcAZwBkAFgA+QBmAGwAbABmABwAagBtAG4AawBqAG4AKABkAHAAZADJAHAAdgAoAHAAdAArACoAdAAqACgAdAAoAHYAcgArAHQAagB8AH0AfQBtAGoAfACBAH4AfABqAIEAfAB+AIQAiQAVAIEAhAAVAEEAFQB+AIEAFQCJAFEAhwCEAEEAgQBqABYAFgCJAIEAhAB+ABUAQQA/AIcAagBrAFMAlADJAG4AUwBrAJMAkwCiAFMAowCkAKUAqgBRALEAsQCJAKsAUQCJALEAEwBRAKoAtQATAKoAiQBTAKsAUwCiAKsAtQBDABMAuACqALEAuAC1AKoAwgCzAJYAawBuALQAsQCrALMAtABuAMkAswCTAJYAtACTAGsAswCrAKIAogCTALMAQwC5AD8AQwC1ALkAkwC0AJYAtADJAJYAAADFAL0AxQCjAL0AowA/AL0AtQC4AL8AeAB2AHAAxQCkAKMAvQC5ALUAyQBcAMIApQCkAMUAlAB4AHAAPwC5AL0AvQC1AL8AlgDJAMIAlABwAMkAwgBcALMAvwAAAL0A0QDxANMAXwBmAOgA2gByAHQA8QDRAPIA8gBfAPMA0QBfAPIA0wDLANEA8wBfAOgAcgDaAOIABQE4AN8AZgDzAOgA8QD2ANMA9gDLANMAzQDLAO0A7QDLAPYA+QBsAAMBCQFFAM0AEgH5AAMBAQH2APEA2gBsAOIABQHfAP4A3wBFAP4ACQH+AEUAbADaAAMBCQEIAf4A7QAKAQkBAQHyAA4BCgHtAPYADAHzAGYACQERAQgB8QDyAAEB8gDzAA4BDAFmAPkACgH2ABUBFQH2AAEBDAH5ABIBCQHNAO0AEgEUAQwB8wAMAQ4BCQEWAREBFgEVARoBAQEOARoBCgEVARYBFQEBARoBFAEOAQwBCQEKARYBDgEUARoB"],
    bloom:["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t4kUz0F9Xx96T0yRFM9BfaYgek+ZdBTPQX3RG3pPdnNEzqZ0oBu6T6OAFM9Bfdgdek+foBTPQX07I3pPWdEl0N58cCsmT/3SIM8Ih7crdk9k3iDPrHSjLXZP+Uss0FiH+RQjTw47IM8Ihx8Sdk+slCzQWIc4ISNP2Ygs0FiHOh8jTxpgLNBYh10YI09pVC7QWIdlFiNPN3Us0FiH6xsjTzxqLNBYhxIaI0/2RCzQRoPLEyNPMEQs0H18qRMjTx1fgNhYhzIYkUwdRt/WWIf8ExJNVkMI0fR0hRPfTtW7CNHCetEn306pJQjRrHSFDt9OasUI0ax0binfTltFCNEJh9wT307cQQjRrHRFE99Ou5GA2FiHuSCRTMbTCNGsdNkr307tRIDY64LJE5FMVFeA2FiH4xaRTMZQgNhYh8gVkUzYrIDYWIdKJZFMdZ6A2FiH3iKRTJdGgNhYhxEUkUyru4DYc3zJJ5FMtrxo2qx09if6S8N+gNhYh4cdkUwjiYDYWIdGH5FMAWaA2FiHXBmRTKVzgNhYh6gbkUyJQ2jarHSNE/pLxLBo2qx08yX6S9KAaNqsdOAd+ksWWWjarHQuF/pLp5Fo2qx0tiD6Sw==","AAABAAIAAwAEAAUAAAAGAAcACAAHAAYACQABAAAAAwAHAAgAAQAKAAIAAwALAAcABQAMAAMABwAJAAAAAQAJAAoAAwANAAsABwALAAkADAANAAMADgAPAAkACQAPAAoADAAQABEADAARABIACwAOAAkADQATAAsACwATAA4ADAASAA0AEgARAA0AFAAOABUAFgAXABMAFwAVABMAEwAVAA4ADgAUAA8AFQAYABQAGQAaABsAGwAaABwAGgAdABwAHQAeABwAHwAgACEAIQAgACIAIwAeAB0AJAAeACMAJQAkACMAHwAkACUAIAAfACUAIgAgACYAJwAiACYAKAAnACYAKQAaABkAJQAmACAAGgApACoAHQAaACMAIwAaACoAJgArACgAIwAqACUAKgAsACUALAAmACUAKQAtACoAKgAtACwALAAuACYAKQAvAC0ALQAwACwALAAxAC4AJgAuADIAMAAxACwAMwA0ADUANgA3ADMADAA4ADkANwAGAAAABQAEADgAOgAAAAIAOAA1ADkAOAAMAAUABAAzADgAOwA2ADMAMwA1ADgAOgA3AAAANgA8AAYAEAAMADkAOwAzAAQANgA7ADwAOwAEAAMAPAADAAgAOwADADwACAAGADwANwA2AAYAPQAPABQAPgAXABYAPwAYABUAQAAVABcAFQBAAD8AQQA+AEIAPgAWAEIAFgBDAEIAQABEAEUARABAABcARgBBAEIAPwBAAEUAFwA+AEQAQQBGAEQAPgBBAEQARwBIAEkASgBLAEwATQBOAE8AUABRAFIATQBPAFMAVABNAFMAUABSAFUAVgBXAFUAVwBYAFUAWQBaAFsAWgBcAF0AXgBaAF8AYABbAFoAWgBdAF8AYQBbAGIAYABaAF4AYwBkAGUAHwBmAGcAIgBoAGkAIQBqAGYAYQBrAGcAIQBpAGoAZgBsAGcAbQBeAG4AawBhAGIAagBsAGYAbwBgAF4AaQBwAGwAbABhAGcAXgBfAG4AawBiAG8AaABwAGkAaQBsAGoAHwAhAGYAIQAiAGkAcQBrAG8AbQBuAHIAcQBvAHMAcQBnAGsAZwBxAB8AdABlAGQAJwB1ACIAdgB3AHgAdQAoAHkAegAvACkAewAyAC4ALgB8AH0AfAAuADEAMAAtAH4AfAAxAH4AfwAvAIAALQAvAH8ALwB6AIAALQB/AH4AMQAwAH4AewAuAH0AgQCCAIMAhACCAIUAggCBAIUAhgCHAIMAiACJAIoAiwCBAIMAhwCLAIMAiQCMAI0AjgCKAI8AiACQAJEAkgCQAJMAhgCUAJUAkgCTAJYAlwCUAJgAlwCYAIYAkACSAJkAkACIAJoAkACaAJMAlACXAJUAmwCHAIYAkwCaAJYAkACZAJEAmwCGAJUAmgCFAJYAlACGAJgAmQCMAJEAgQCcAJ0AjACJAIgAgQCLAJwAjACIAJEAigCJAI0AkgCWAIEAnQCcAJsAigCNAI8AlgCFAIEAnACLAJsAiwCHAJsAjQCOAI8AjgCeAJ8AmwCgAJ0AkgChAKIAmwCjAKAApACOAKUAoQCSAIEAjgCNAKUAmQCSAKYAoQCBAJ0AkgCnAKYAowCbAJUAjQCMAKUAowCVAKgAjgCkAJ4AkgCiAKcAjACpAKUAqgCpAJkAmQCrAKwAqACVAJcAqQCqAKUAqQCMAJkArACqAJkAmQCtAKsAogCuAK8AsAChALEArQCZAKYAoQCdALEArQCmALIArQCzAKsArgCiAKEAsgCmAKcAtACnAKIAnQCgALEArgChALAAsgCnALQAtACiAK8AngC1AJ8AqwC2AKwAoAC3ALgAuQCqAKwAtQCkAKUAugCjAKgAugCoAJcAuwCuALAAvACyALQAvQC0AK8AtgBJAKwAuQCsAL4AsACxAL8ArQCyALwAsQCgALgAvAC0AL0ASQC+AKwAwAC3AMEAtwCgAMEAtQCeAKQAtQClAKoAtgCzAK0AoACjAMEAwQCjALoArwCuALsAsQC4AMIAsQDCAL8AuQBJAEgAtgCrALMAuADDAMIAuQBIAKoAtgDEAEkAxABHAEkAxQDGAMcAyADHAMkAtgDKAMQAuwDLAMkAzACwAL8AzQCtALwAzgC/AM8AywC7ALAAxgC8AL0AxwC9AK8AywDMAMgAxwDIAMUAygC2AK0AyQCvALsAzAC/AM4AywCwAMwAxgC9AMcAxwCvAMkAygBHAMQAywDIAMkAygCtAM0AwADQALcA0QDSAMIA0QDCAMMA0ADAANEA0gC/AMIAvwDSAM8AvADGAM0A0gDRAM8AxgDFAM0AzADTANQA1QDWAMAAzwDXANgA2QDRANoA1gDRAMAA2wDKAM0AzgDPANgA2wDNANwA2gDWANkA3QBIAEcA3gCqAEgA3wBHAOAA2wDhAMoA4ADKAOEA1wDPANEA3ADNAMUA3QBHAN8AyADMAOIAwADBAOMARwDKAOAAzADOANMA4ADhAOQA1wDRANkA4gDMANQASADdAN4AqgDeAOUAzgDYANMA2gDRANYAxQDIAOYA3wDgAOQA5gDIAOIA3wDnAN0A3wDkAOcA6ADpAOoA3gDrABEA7ADtABkA7gDvAPAA3QDxAOsA7gCAAO8A2QDyANcA6QA5AOoA7QApABkA1QDAAOMA7wB6APAA1ADTAPMA9ADcAMUA9QDTAPYAOQA1AOoA1QDjAPcAegApAPAA+AD5ABAAgAB6AO8A2wDcAPQA0wDYAPYA+gD7ANUA+wDWANUA8QDdAOcAKQDtAPAAOQDpAPwA2QD7APIAEQD5AOUA+wDZANYA7QDsAPAA6QDoAPwAGQDjAOwA8wDTAPUA7ADuAPAA6AD4APwA3gDdAOsA5QDeABEANQD9AOoA+QARABAA+AAQAPwA4wAZAPcA2ADXAPYAEAA5APwAGQAbAPcA+gDyAPsA/gDXAPIA2wDkAOEA2wD/AOQA5wAAAfEAAQH+APoA/gDyAPoAAgH/AAMBAwH0AAQB/wDbAPQAAAHnAOQABQHmAOIA9ADFAAQB4gDUAAUB/wD0AAMB1ADzAAYBxQDmAAcBAAHkAAgB9gDXAP4ABQHUAAYBCAHkAP8A8wD1AAYB5gAFAQcBxQAHAQQBCQEBAQoB+gALAQoB9wAbAAwBDQECAQ4BAAEPARABEQESARMBAgEUARUBEgERAVQAFgH+AAEBCwEXAQoBDAHVAPcAAgEDAQ4BGAH2ABYBDwEAAQgBEgEFARMBGQEIARoBAQH6AAoBGwAXAQwBAwEEAQ4BDwEbARABBQEGARMB9gD+ABYBCAH/ABoB6wAcAREA+gAMAQsBGwEdARABHgEfARIBDAEXAQsBHQHrAPEAEAHxAAABEwEGASABGAH1APYAHwEHARIBVAAeARIBHQHxABABBgH1ACABIQEIARkBBwEFARIBDwEIASEBBAEHAQ4B6wAdARwBBwEfAQ4BFQEaAQIB9QAYASABHQEbARwBHwEiAQ4BGgH/AAIBIgENAQ4B+gDVAAwBIgEjAQ0BHAAXARsAHAEkAREAJAENABEAFAElASYBTAAnASgBFgEpASoBAQErASkBJQFKACYBJwEZASgBJwEhARkBLAEPAS0BSgBMACYBFgEBASkBGAEWASoBGQEaASgBKQFcACoBEwEgAS4BDwEhAS0BUwAvAVQATAAwASYBIgFPACMBHgFTAE8AMQEyASwBTAAoATABMAEVASYBUwAeAS8BMgEbASwBMwEKARcBNAEJATMBKwEBAQkBKgEgARgBKAEaATABTwAfAR4BFQEUASYBHgFUAC8BGwEPASwBIgEfAU8AFAECATUBCQEKATMBKwEJATQBEQETAS4BHAEbATIBGgEVATABIQEnAS0BAgENATUBIAEqAS4BJwFLAC0BKgFcAC4BTABLACcBKQFdAFwANgEuAVwANwE4AU4AKwFfAF0ANAE5AW4ANAFuAF8AOgE7AUoAOAFPAE4AOQEzARcBOQE0ATMBOQFyAG4AOgFKACUBLAEtATwBFAE1ATsBKwE0AV8AHAEyAT0BOgElATsBcgA5ARwAOQEXARwAVABVAFIAPgExATwBTgBSAFEANwENATgBOwElARQBVQBUAD8BQAEyATEBPwERAS4BPAEtAUsAUQA3AU4ATQBUAFIADQEjATgBMQEsATwBKQErAV0AVAARAT8BIwFPADgBPwEuATYBPAFLAEoANQENATsBDQE3ATsBMgFAAT0BHAE9ASQBPgFBATEBTgBNAFIAQgFDAUQBWABRAFAAQwFCAUUBQwE7AUQBVgBVAD8BVgA/AUYBOwE3AUQBNgFcAEcBQAExAUgBPwE2AUYBWQBHAVoARwFcAFoAbwBtAHIAUABVAFgAQwFKADsBSAE9AUABSAExAUEBPAFKAD4BSQFCAUQBJAE9AQ0AbQBvAF4ANwFRAEQBNgFHAUYBSgBDAT4BUQBYAEkBRwFZAEYBUQBJAUQBWQBWAEYBSgFZAFsAcwAcAB4APgFLAUwBDQA9AU0BWwBgAE4BQQE+AUwBcgAcAHMATwFFAUIBUAFJAVgAUQFYAFcAYABvAGIATAFIAUEBRQE+AUMBSwE+AVIBVwBWAFMBUgE+AVQBbwByAHMASQFQAUIBSAFMAU0BVQFTAUoBPgFFAVQBUwFWAFkARQFPAVQBPQFIAU0BUwFZAEoBYgBbAE4BVQFWAVcBUwFXAVgBQwANAE0BTQFCAEMAWAFRAVcAJAAfAHEASgFbAFYBVwBTAVgBSwFSAVkBUgFaAVkBWABbAVwBQgBNAUYAXQFCAVwBVwFTAVUBWwFYAFEBWgFUAU8BQgFQAVwBUAFYAFwBVQFKAVYBcQBzAB4AUgFUAVoBTQFMAUYADQAWABMAUQFYAVsBWwBhAFYBHgAkAHEATwFCAV0BQwAWAA0APwBeAV8BXwEUABgAdQAnACgAaAAiAHUAcABoAGABXgE/AEUAXgFFAGEBaABiAWABYwEPAD0AYAFkAWUBGAA/AF8BPQAUAF8BZgFhAWcBaAFlAWkBXgFhAWYBagFrAWwBaQFlAW0BYQFrAWcBYwBkAWIBbAFrAWUBZwFrAWoBbQFlAWQBbAFlAWgBZAFgAWIBbgErAG8BfQBwAW8BcQE9AF8BKwAmAG8BcAFuAW8BcgEPAGMBMgB7AG8BbwEmADIAbwF7AH0ACgAPAHIBaQFzAXQBZgF1AXYBagF3AXgBYgFkAGMAdAFqAWwBZQBpAW0BdQFmAXgBdAFsAWgBZABoAHUAeQFjAT0AZABiAWgAZgFnAXgBaAFpAXQBXgFmAXYBZwFqAXgBbQFkAWUAegFjAXkBZQBkAWMAXwFeAXYBYwF6AXIBagF0AXcBaQFlAHMBdQF7AXYBewF1AXgBdABkAHUAfAF9AXoBdwB1AH4BfwECAAoAgAEoACsAgQF5AT0AgQF6AXkBcQF2AYEBdQB3AHQAfwEKAIIBCgByAYIBOgACAH8BdwF7AXgBcQGBAT0AdQB5AH4BeQB4AH4BgwF0AXMBdgFxAV8BhAFuAXABggFyAXoBeAB3AH4BeAB5AIABegF9AYIBgAErAIQBfQF8AYIBKwBuAYQBeQAoAIABgQF8AXoBfAGFAYIBdgGGAYcBZQCIAYkBfAGKAYUBdwCLAXQAdwB2AIsBiAFlAHQAdgCMAYsBjQF3AXQBjQF0AY4BhgF2AXsBigGBAXYBjwF7AXcBjgF0AYMBgwFzAYkBigF2AYcBfAGBAYoBjwF3AZABcwFlAIkBdwGNAZABhQGRAYIBkgGIAXQAkwGNAY4BlAGGAXsBlAGPAZABkwGOAZUBkgF0AIwBigGHAZEBlAGQAZMBjgGDAZUBgwGJAZUBlAGHAYYBlAF7AY8BjAF0AIsBlQGJAZIBkwGQAY0BiQGIAZIBhQGKAZEBhwGUAZEB","AgAAAAoABgA9AQsABgALAAAAOAA9AQYADgBjAQAAAABjAQoAOAD8AOsACwAOAAAAPQEOAAsAOADrAD0BQgBAAA4ADgBAAGMB9wAdADkBMQAfAB0AJgAfADEAbwF1ACYAHQAtADEAMQB7ACYANgA6ADQAOgAGAAAAOgAAAAIAOAA1APwABgA2ADQANAA1ADgABgA0ADgAOgA2AAYAQABMAWEBQABCAEwBUwBOAE8AUwFRAVUAUQFYAFUAUwFaAFsAXgBaAG4AYABbAFoAWgBcAG4AYQBbAGAAYABaAF4AdQBkAGYAYQBuAGYAbgBhAGAAbgBgAF4AZgBgAWEAZABgAWYAHwAmAGYAJgB1AGYAZgBuAB8AdABlAGQAjAF0AHgAdQBvAXgA7wAtAB0AfQB7ADEAMQAtAH0ALQDvAIAALQCAAH0AgQCEAIYAnACBAIYAjgCKAI0AhgCUAJUAugCUAIYAlAC6AJUAlQCcAIYAigCEAJAAmQCNAJAAgQCcAJ0AjQCKAJAAnQCcAJUAkACEAIEAjgCeAJ8AlQCjAJ0AkAChAKIAoQCQAIEAjgCNAKUAmQCQAKcAoQCBAJ0AowCVAKgAjgClAJ4AkACiAKcAqgClAJkAqACVALoApQCNAJkAqwCqAJkAsAChALEAqwCZAKcAoQCdALEAqwCnALQArwCiAKEAtACnAKIAnQCjALEArwChALAAtACiAK8AngCqAJ8AvgCqAKsAugCjAKgAsQCjALgAwAC4AMEAuACjAMEAqgCeAKUAwQCjALoAsQC4ANAAvgBHAKoAqwDKAL4AygBHAL4ABwHNAMcAsADMAMkAzACwALEAzQCrALQAxwC0AK8AxwDJAAcByQCvALAAzACxAM4AzQC0AMcAxwCvAMkAygCrAM0AwADQALgAsQDQAM4AzAD1AAYBzgDXAPYA1wDQANoA2gDAANcA5QCqAEcA3wBHAOAAzQAIAcoA4ADKAAgB1wDOANAAyQDMAAUBwADBAOMARwDKAOAAzADOAPUABQHMAAYBRwDfAOUAzgD2APUA2gDQAMAA3wDgAAgBBwHJAAUB3wAIAQAB3wAAAesA7gCAAO8A9wDAAOMAAgHNAAcB/AA1AOgA6ADlAPwAHQD3AO8A9wDXAMAA9wDjAO8A4wDuAO8A5QDfAOsA5QDrAPwA/gDXAPcAzQACAQgB9gDXAP4ACQH+AAoB/gAMAQoBDQECAR8BAAEtARsBLQEAAQgBKAEIARoBAgEHAR8BCAECARoBHgEfAQUBGwHrAAABBQEGAfUAHwEHAQUBVAAeAQUB6wAbAT0BFAEaAQIBIgENAR8B/gD3AAwBOQEMAfcA9gArASoBLQEIASgBSgAoASYB9gD+ACsBKwFcACoBBQH1AC4BHgFTAE8AUwAeAVQAMgEbAS0BMwEKAQwBKwEJATMBKwH+AAkBKgH1APYAKAEaASYBTwAfAR4BIgEfAU8ACQEKATMBVAAFAS4BPQEbATIBGgEUASYBAgENARQB9QAqAS4BKgFcAC4BKAFKAC0BPwEuAVwAKwFuAFwAKwE5AW4AOAFPAE4AOQEzAQwBOQErATMBSgAmATsBOwEmARQBVQBUAD8BPQEyAS0BPwFUAC4BPgEtAUoAVQA4AU4AUwBUAFUADQEiATgBIgFPADgBFAENATsBDQE4ATsBPgFMAS0BTgBTAFUAQgE7ATgBUwFVAD8BUwE/AUYBPwFcAEYBPQEtAUgBUwFGAVoARgFcAFoASAEtAUwBSgA7AT4BVQBYAEIBVQBCATgBVQFTAVsAPgFLAUwBUAFCAVgAQgE+ATsBSwE+AVIBPgFCAVIBQgFdAVIBUwFWAVsBSAFCAD0BVQFbAFYBUQFTAVsBSwFSAVkBWABbAV0BQgBIAUwBVgFTAVUBWwFYAFEBWQFSAV0BQgFQAV0BUAFYAF0BbgA5AR0APQFCAA4AWwBhAFYBHQAfAG4AXwFAAGEBYwFAAF8BXwFhAXgBeAFgAXQBYQFgAXgBfQBwAW8BcAGEAW8BJgB7AG8BbwF7AH0AZQB0AWABZQBgAWQAYwGCAQoAeAGGAV8BdABkAHUAdAB1AHgAfwECAAoAfwEKAIIBOgACAH8BjgF0AWUAeABvAYQBYwGKAYIBiAFlAHQAjgF4AXQBigFjAV8BjgFlAIgBigFfAYYBhgF4AZABeAGOAZABigGRAYIBjAGIAXQAkQGGAZABigGGAZEBkQGQAZUBjgGIAZUBlQGIAYwBlQGQAY4B"],
    stone:["jE2QcMB0UB+DvEBO6HF7h0EfVLxsRfBw4Xb+H3a8R2GQcMB0qR2DvLRAa3DAdGMgiLyUupt6mJIwFiG7lLrwc5iSMBYMvJe98HPThPAVDLyCjfBzmJL2GQy8wIuQcMB0GxqDvE6ckHDAdLkYg7zvlfBzmJJBGQy8Ip7wc5iSkhgMvINh8HOYkqQdDLwef5BwwHQqG4O8Mazwc5iSZBcMvJS6kHDAdDAWg7y7d/BzmJLIGwy8BIPwc5iS1hoMvFm/kHDAdMoVg7w2sJBwwHQOF4O8bEVUepiS/h8ru2xF8HOYkv4fDLweTPBzmJJuHwy8m0Pwc3yMJSAMvLRAvXjAdGMgY7uUu4R8dJAbFt667LeEfJiSaRbeuiZshHyYksAc3rphYoR8mJKRHd66NFqEfJiSQR7eukWThHyYknoZ3rpAeYR8mJKoG966u5+EfJiSbxjeuuqMhHyYkgIa3rqIU4R8mJLPHt66Hn+EfJiSKhveuu9JhHyYkp0f3roiQ4R8wYkvIN667MCEfMB0qBXeuhenhHyYktIX3rq0QNR+wHRjII26knlQfniIoRufui5tUH54iKocn7oJllB+eIg/GZ+6jp1QfniInhifuomNUH54iPUZn7oef1B+eIgqG5+6bVRQfniIvB6fusipUH54iJgXn7pXX1B+eIjSHZ+6T4RQfniIuxqfuqelUH54iPAXn7psqT9/JXqgF366Wb3kf8B09RVnutp55H/AdJsbZ7qSbOR/wHS3HGe6cF7kf8B05h1nuuCI5H/AdFkaZ7rqUOR/wHQHH2e6hpfkf8B0HxlnutBG5H/AdOAfZ7rso+R/wHQVGGe6OLPkf8B0zhZnug==","AAABAAIAAwABAAAAAAACAAQABQAGAAcACAAJAAoACwAKAAwADQADAA4ADAAKAA8ABgAQAAcACAAKAAsAEQAOABIAEwAFAAcADQAOABEACgAUAA8AEAATAAcAFQAWABcAAgAWABgAFgACABcAFgAVABkAGQAEABgAEgAOAAkABgAUABAAFwABAA0AAgABABcAFgAZABgABAACABgAEgAJAAgAAQADAA0AFAAGAA8ABgAFAA8ABQAaABsADQAcAB0ADQAdAB4AHwAIAAsAIAARABIAHAANABEAHwAMACEAIgASAAgAIwAXAB4ACwAMAB8AIAASACQAHAARACAADAAPACEAIgAIAB8AFwANAB4AFQAlACYAGgAFACcAJQAVABcAKAAPABsAJQApACYABQATACcAJQAXACMADwAFABsAEgAiACQADwAoACEAKQAZABUAKQAVACYAKgAgACQAKwAcACAALAAfAC0ALgAiAB8AKgAkAC8AKwAgACoAHwAhAC0ALgAfACwAIwAeADAAKAAbADEAMgAdACsAMAAeADIAMwAkACIANAAhACgAHQAcACsAHgAdADIAMwAiAC4AIwAwACUAJAAzAC8AKAAxADQAIQA0AC0AMQA1ADQANgAaACcANwAqAC8AOAArACoAOQAyADgAOgAuACwAOwAwADkAOgAzAC4AOAAqADcALAAtADwAOgAsADwAMgArADgAMAAyADkANgAbABoAPQApACUAOwAlADAAOgAvADMAPgAtADQAPQAlADsANAA1AD4AGwA2AD8ALwA6ADcALQA+ADwAPgA1AD8ANQAxAD8AMQAbAD8A","GgAGAAcADQAEAAoACwAKAAYABgATAAcAEgAKAAsAEwAaAAcADQAKABIACgATAAYAFgAVACkAKQAEABYAFgABAA0ABAABABYAAQAEAA0ADQAcACUAHwASAAsAHAANABIAHwALACEAHAASACAACwAGACEAFgANACUAJQAVABYAIQAGABoAJQApABUAGgATACcAEgAfACAAHAAgAC8AHwAhAC0AIQAaAC0ALwAgAB8AJQAcADAANgAaACcAOAAcAC8AOgAfAC0AKQAwADgAOgAvAB8AOgAtAD4AMAAcADgAKQAlADAALwA6ADgAPgAtADYALQAaADYA"],
    ivy:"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",
    urn:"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",
    flight:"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"
  };
  return {build,reuse};
});
