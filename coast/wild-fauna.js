"use strict";

// Pixal3D field creatures. Coordinates in metres, Y up, +Z forward.
// The classic packets also work on file://. Loading this module alone starts no requests.
globalThis.WildFauna=(()=>{
  const keys=Object.freeze(["tidebill","windram","lanternmoth","shaleclaw"]);
  const assets=globalThis.CoastPlatform?.browser?.assets;
  const actors=new WeakMap(),poses=new WeakMap(),packets=new Map();
  const kind=site=>typeof site==="string"?site:site?.kind;
  const has=site=>keys.includes(kind(site));
  const loaded=site=>!!packets.get(kind(site)+"-far")?.data;
  const clamp=x=>Math.min(1,Math.max(0,x));
  const smooth=(a,b,x)=>{const v=clamp((x-a)/(b-a));return v*v*(3-2*v);};
  const {sin,cos,PI,atan2,hypot}=Math;
  const wrap=x=>atan2(sin(x),cos(x));

  function unpack(pack){
    const {n,bones,socket}=pack,src=assets.base64(pack.mesh),view=new DataView(src.buffer,src.byteOffset,src.length);
    if(!(n>0&&n<65536&&src.length>22*n&&(src.length-22*n)%6===0&&bones.length&&socket.length))
      throw Error("Invalid wild mesh");
    const position=new Float32Array(n*3),normal=new Int8Array(n*3),uv=new Uint16Array(n*2);
    const joints=new Uint8Array(n*4),weight=new Uint8Array(n*4);
    const oreMask=pack.key==="shaleclaw"?new Uint8Array(n):null;
    for(let i=0,o=0;i<n;i++,o+=22){
      if(oreMask)oreMask[i]=src[o+9];
      for(let j=0;j<3;j++){
        position[3*i+j]=view.getInt16(o+j*2,true)/8192;
        normal[3*i+j]=view.getInt8(o+6+j);
      }
      uv[i*2]=view.getUint16(o+10,true);uv[i*2+1]=view.getUint16(o+12,true);
      for(let j=0;j<4;j++){joints[i*4+j]=src[o+14+j];weight[i*4+j]=src[o+18+j];}
    }
    const index=new Uint16Array((src.length-22*n)/2);
    for(let j=0;j<index.length;j++)index[j]=view.getUint16(22*n+2*j,true);
    // Retain extremal surface samples on each joint for the short knockdown.
    // A side roll can bring a horn, shoulder or talon below the planted soles.
    const scores=new Float32Array(bones.length*26).fill(-Infinity),extremes=new Uint16Array(scores.length);
    for(let i=0;i<n;i++){
      const x=position[i*3],y=position[i*3+1],z=position[i*3+2],offset=joints[i*4]*26;
      // Include the face and edge normals of the box. Diagonals alone
      // miss the outside of the curled horns when the ram tips sideways.
      for(let j=0;j<26;j++){
        const k=j<13?j:j+1;
        const v=(k%3-1)*x+((k/3|0)%3-1)*y+((k/9|0)-1)*z;
        if(v>scores[offset+j]){scores[offset+j]=v;extremes[offset+j]=i;}
      }
    }
    const contacts=Uint16Array.from(new Set(extremes));
    return {position,normal,uv,joints,weight,oreMask,index,bones,socket,contacts,tier:pack.tier,shared:new WeakMap()};
  }
  function request(key,tier){
    const id=key+"-"+tier,old=packets.get(id);
    if(old&&(!old.retry||Date.now()<old.retry))return old.promise;
    const entry={};
    packets.set(id,entry);
    entry.promise=(async()=>{
      const url=assets.scriptURL("./coast/assets/wild/"+id+".js");
      if(!url)throw Error("Missing wild asset URL");
      const pack=await assets.script(url,{field:"wild",timeout:20000});
      if(pack?.key!==key||pack.tier!==tier)throw Error("Wrong wild mesh packet");
      const image=assets.image();
      image.src=pack.paint;
      const data=unpack(pack);
      await image.decode();
      data.image=image;
      entry.data=data;
      return true;
    })().catch(()=>{
      entry.retry=Date.now()+5000;
      return false;
    });
    return entry.promise;
  }
  function warm(site,opening=false){
    if(!has(site)||!assets?.scriptURL)return Promise.resolve(false);
    const key=kind(site),far=request(key,"far");
    return opening?far.then(async ok=>{if(ok)await request(key,"near");return ok;}):far;
  }

  function surface(T,data){
    if(data.shared.has(T))return data.shared.get(T);
    const geometry=new T.BufferGeometry();
    for(const [name,a,n,normalized] of [
      ["position",data.position,3,false],["normal",data.normal,3,true],["uv",data.uv,2,true],
      ["skinIndex",data.joints,4,false],["skinWeight",data.weight,4,true]
    ])geometry.setAttribute(name,new T.BufferAttribute(a,n,normalized));
    if(data.oreMask){
      geometry.setAttribute("oreMask",new T.BufferAttribute(data.oreMask,1,true));
      // One relative target on the same UV/skin buffers. Preserve all sole
      // vertices and the end of each chisel along the forward axis.
      const p=data.position,offset=new Float32Array(p.length);
      for(let j=0;j<p.length;j+=3){
        const x=p[j],y=p[j+1],z=p[j+2],side=x<0?-1:1,r=Math.abs(x);
        const ridge=smooth(.72,1.36,y)*smooth(.238,.486,r)*smooth(-.158,.15,z)*(1-smooth(.69,.84,z));
        const blade=smooth(.035,.104,y)*(1-smooth(.244,.372,y))*smooth(.678,.932,z)*
          smooth(.263,.399,r)*(1-smooth(.779,.926,r))*(1-smooth(1.025,1.115,z));
        const split=r-(side<0?.621:.552);
        offset[j]=side*(.055*ridge+blade*(.018*Math.tanh(split*48)+.166*split));
        offset[j+1]=-.067*ridge+.048*blade;
        offset[j+2]=-.204*ridge;
      }
      geometry.morphTargetsRelative=true;
      geometry.morphAttributes.position=[new T.BufferAttribute(offset,3)];
    }
    geometry.setIndex(new T.BufferAttribute(data.index,1));
    geometry.computeBoundingSphere();
    const map=new T.Texture(data.image);
    map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;map.needsUpdate=true;
    const model={geometry,map};
    data.shared.set(T,model);
    return model;
  }
  function dress(mesh,a,data){
    const {T}=a;
    if(!a.b){
      const chain=[],b=Object.create(null);
      for(const {name,p,parent} of data.bones){
        const bone=new T.Bone();
        bone.name=name;bone.position.fromArray(p);
        if(parent>=0)bone.position.sub(new T.Vector3().fromArray(data.bones[parent].p));
        (chain[parent]||mesh).add(bone);
        b[name]=bone;chain.push(bone);
      }
      // Always bind in model space, including after a delayed download.
      mesh.position.set(0,0,0);mesh.rotation.set(0,0,0);mesh.scale.setScalar(1);
      mesh.bind(new T.Skeleton(chain));
      a.b=b;a.chain=chain;a.base=chain.map(bone=>bone.position.clone());
      a.point=new T.Vector3();
      mesh.boundingSphere=new T.Sphere(new T.Vector3(0,1.25,0),3.1);
    }
    const {geometry,map}=surface(T,data);
    mesh.geometry=geometry;mesh.material.map=map;
    if(a.key==="shaleclaw"){
      mesh.updateMorphTargets();
      mesh.morphTargetInfluences[0]=a.ecotype==="copper"?1:0;
      globalThis.WildOre?.dress(T,mesh,data.tier,a.ecotype);
    }
    if(!a.data)mesh.material.needsUpdate=true;
    a.data=data;
    mesh.visible=true;
  }
  function spawn(T,site){
    if(!has(site))throw Error("Unknown wild creature "+kind(site));
    // All four Pixal masters are opaque, double-sided surfaces. Preserve
    // their reverse facets across UV seams, even without the ore shader.
    const key=kind(site),mat=new T.MeshStandardMaterial({roughness:.79,metalness:0,side:T.DoubleSide});
    mat.forceSinglePass=true;
    const mesh=new T.SkinnedMesh(undefined,mat);
    mesh.visible=false;mesh.name=site.id||key;mesh.receiveShadow=true;
    if(key==="shaleclaw")mesh.userData.ecotype=site.ecotype==="copper"?"copper":"crystal";
    const a={key,T,ecotype:site.ecotype,last:-Infinity,motion:0,fast:0,near:false};
    if(key==="lanternmoth"){
      // Use the amber pigment within the lantern, leaving the velvet and
      // wing spots lit by the scene. No second draw or extra light source.
      a.lamp={value:0};
      mat.customProgramCacheKey=()=>"wild-lantern";
      mat.onBeforeCompile=shader=>{
        shader.uniforms.lanternPower=a.lamp;
        shader.vertexShader="varying vec2 lanternMask;\n"+shader.vertexShader.replace("#include <begin_vertex>",
          `#include <begin_vertex>
           lanternMask.x=(1.-smoothstep(1.21,1.53,position.y))*(1.-smoothstep(.31,.55,abs(position.x)));
           lanternMask.y=(1.-smoothstep(.74,1.14,position.y))*(1.-smoothstep(.34,.59,position.z));`);
        shader.fragmentShader="uniform float lanternPower; varying vec2 lanternMask;\n"+shader.fragmentShader.replace("#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
           float gold=smoothstep(.035,.23,diffuseColor.g-diffuseColor.b);
           totalEmissiveRadiance+=vec3(1.,.68,.19)*lanternMask.x*max(gold,lanternMask.y*1.28)*lanternPower;`);
      };
    }
    actors.set(mesh,a);
    if(loaded(site))dress(mesh,a,packets.get(key+"-far").data);
    else warm(site);
    return mesh;
  }

  // Strike sockets are actual weighted vertices. Effects sample the current LOD,
  // even after the view has appended a second index range for the shadow pass.
  function trace(mesh,a,m,t){
    if(!m.action||m.dead||m.broken>0){poses.delete(m);return;}
    const prev=poses.get(m);
    const points=prev?.action===m.action&&prev.t<=t?prev.trace:[];
    mesh.updateMatrixWorld(true);
    const samples=a.data.socket.map(i=>mesh.getVertexPosition(i,a.point).applyMatrix4(mesh.matrixWorld).toArray());
    if(!points.length||prev.t!==t)points.push({t,p:samples[0]});
    while(points.length>16||points[0]?.t<t-.15)points.shift();
    poses.set(m,{action:m.action,t,samples,trace:points});
  }

  function signals(a,m,t,scale){
    const anim=m.anim??0,dir=m.dir??0,step=m.step??0;
    const fresh=t<a.last||t-a.last>.32||step<a.step||anim<a.anim;
    const dt=fresh?0:t-a.last,interrupted=m.dead||m.broken>0;
    if(fresh){
      a.yaw=dir;a.motion=a.fast=0;a.release=null;
    }else if(dt>0){
      a.yaw+=wrap(dir-a.yaw)*(1-Math.exp(-dt*(m.warn||m.dash?24:13)));
      const speed=(anim-a.anim)/(dt*scale);
      a.motion+=(clamp(speed/1.15)-a.motion)*(1-Math.exp(-dt*17));
      a.fast+=(smooth(1.75,4.4,speed)-a.fast)*(1-Math.exp(-dt*11));
    }
    if(!fresh&&interrupted&&!a.interrupted)
      a.release={at:t,pose:a.chain.map(o=>[o.position.clone(),o.quaternion.clone()])};
    if(!interrupted)a.release=null;
    a.interrupted=interrupted;a.last=t;a.step=step;a.anim=anim;
    const act=m.action,wind=m.warn?clamp(1-m.windup/(m.warn.duration||act?.duration||1)):0;
    const sec=act?.release!=null?t-act.release:m.warn?-m.windup:Infinity;
    const active=act?.active||.3,recovery=act?.recovery||.7;
    // The ram collides during its dash. The other three resolve at release.
    // Open the final arc during the last beat of the still-dodgeable warning.
    const ram=a.key==="windram",lead=ram?0:Math.min(.17,active*.63);
    const cast=interrupted?0:smooth(-lead,ram?.09:0,sec);
    const charge=interrupted?0:(m.warn?smooth(0,.75,wind):1)*(1-cast);
    const strike=cast*(1-smooth(active*.72,active+recovery*.78,sec));
    const reaction=m.reaction,age=reaction?t-reaction.at:Infinity;
    const pulse=u=>u<0?0:smooth(-.035,.046,u)*(1-smooth(.07,.29,u));
    const force=Math.min(1.3,(reaction?.weight??1)*(reaction?.shatter?1.5:1));
    const hit=reaction?pulse(age)*force:sin(PI*clamp((m.flash||0)/.16));
    const lag=reaction?pulse(age-.05)*force:hit*.6;
    const side=reaction?.side||1;
    const twist=reaction?(reaction.ux||0)*cos(a.yaw)-(reaction.uz||0)*sin(a.yaw):0;
    const death=m.dead?smooth(0,.38,t-(m.fall??t)):0;
    const broken=smooth(0,.28,m.broken||0);
    const move=interrupted?0:a.motion;
    const breeze=ram&&globalThis.LusgateWind?.air(m.x,m.z,t,1,a.air??={});
    const cross=breeze?(breeze.x*cos(a.yaw)-breeze.z*sin(a.yaw))*breeze.strength:0;
    const against=breeze?Math.max(0,-breeze.x*sin(a.yaw)-breeze.z*cos(a.yaw))*breeze.strength:0;
    return {time:t+(m.phase||0),travel:anim/scale,move,run:a.fast*move,wind,charge,strike,cross,against,
      attack:clamp(sec/active),dash:!!m.dash,broken,death,side,hit,lag,twist,
      flash:reaction&&age>=0?(1-smooth(0,.127,age))*force:hit*.58};
  }
  // Solve in the sagittal plane. The two lengths and the bend direction come
  // from each actual limb. The distal joint cancels both rotations on contact.
  function plant(upper,lower,foot,dy,dz,pitch=0){
    const a=lower.position,b=foot.position;
    const l=hypot(a.y,a.z),r=hypot(b.y,b.z);
    const y=a.y+b.y+dy,z=a.z+b.z+dz;
    const rest=atan2(-a.z,-a.y),bend=wrap(atan2(-b.z,-b.y)-rest);
    const angle=(bend<0?-1:1)*Math.acos(Math.min(1,Math.max(-1,(y*y+z*z-l*l-r*r)/(2*l*r))));
    upper.rotation.x=wrap(atan2(-z,-y)-atan2(r*sin(angle),l+r*cos(angle))-rest);
    lower.rotation.x=angle-bend;
    foot.rotation.x=pitch-upper.rotation.x-lower.rotation.x;
  }
  const sides=[-1,1],animate={};
  function stride(b,prefix,dy,dz,phase,s,reach,lift,fold){
    const swing=sin(phase),up=Math.max(0,cos(phase));
    plant(b[prefix],b[prefix+"K"],b[prefix+"F"],
      dy+s.move*lift*up*up,dz+s.move*reach*swing,fold-.3*s.move*up*swing);
  }
  animate.windram=(b,s)=>{
    const {time:t,move,run,hit,lag,broken:h,death:d}=s;
    const beat=s.travel*2*PI/1.37,weight=cos(2*beat);
    const k=s.strike,q=s.charge;
    const free=(1-move)*(1-k)*(1-q)*(1-h)*(1-d);
    const sniff=(.5+.5*sin(1.37*t+.49))**4*(.83+.17*sin(10.4*t))*free;
    const gust=(s.against+.39*Math.abs(s.cross))*free;
    const sink=.044*move+.024*move*weight+.097*q+.037*k+.219*h+.208*d;
    const shift=-.10*q+.123*k-.032*hit;
    b.root.position.y+=.17*d*d-sink;b.root.position.z+=shift;
    b.root.rotation.z=d*1.19*s.side;
    b.chest.rotation.set(.016*sin(3.7*t)*(1-.7*h)+.068*sniff+.066*move*weight+.161*q+.072*k+.167*h-.084*hit,
      .034*move*sin(beat),.039*move*cos(beat)+.094*s.twist*hit);
    b.neck.rotation.set(.335*sniff+.245*gust+.051*sin(t*3.7-.8)*(1-.8*h)+.431*q+.186*k+.295*h+.46*d-.26*hit,
      -.071*sin(t*1.54)*(1-q)*(1-k)+.134*s.twist*hit+.109*s.cross*free,-.069*s.cross*free);
    b.head.rotation.set(.173*sniff+.057*move*sin(beat*2-.6)+.28*q+.37*k+.186*h+.123*d-.187*lag,
      .098*s.cross*free-.13*lag*s.side,.068*sniff+.153*lag*s.twist);
    b.tail.rotation.set(.203*sin(t*5.1)-.23*q+.27*k-.39*h-.57*d,
      .12*sin(t*7.1)+.16*move*cos(beat)-.59*s.cross,-.23*s.cross);
    for(const i of sides){
      const phase=beat+(i>0?PI:0);
      stride(b,"front"+i,sink,-shift+.116*i*move+.089*q-.146*h,
        phase,s,.225+.041*run,.143+.055*run,.5*d);
      stride(b,"back"+i,sink,-shift+.16*i*move-.088*q+.116*h,
        phase+PI-.55*(1-run),s,.227+.038*run,.167+.052*run,.64*d);
    }
  };
  animate.lanternmoth=(b,s)=>{
    const {time:t,move,run,wind,charge:q,strike:k,broken:h,death:d,hit,lag}=s;
    const pulse=13.4*t+1.06*s.travel,beat=sin(pulse),bob=sin(3.53*t);
    const hold=smooth(.32,.81,wind)*q,flutter=(1-.87*hold)*(1-.79*k)*(1-.92*h)*(1-d);
    b.root.position.y+=.075+.071*bob+.042*beat*flutter+.16*q-.126*k-.247*h-.75*d;
    b.root.position.z+=.091*k-.09*hit;
    b.root.rotation.set(-.062+.09*move+.06*run+.025*bob-.029*q+.074*k-.17*hit+.98*d,
      .083*sin(2.16*t)+.039*move,.053*sin(2.64*t)+.17*s.twist*hit+.14*h+.51*d*s.side);
    b.chest.rotation.x=.038*beat*flutter-.06*q-.127*lag;
    b.head.rotation.set(.051*bob+.074*q+.117*k-.146*lag+.28*h+.29*d,.123*sin(t*1.77),0);
    b.wick.rotation.set(.605+.08*sin(3.53*t-1)+.019*q+.012*k+.034*move-.18*lag,
      .058*sin(2.8*t),.066*sin(t*3.11)+.183*s.twist*lag);
    b.lamp.position.y-=.276+.061*q-.089*h;
    b.lamp.position.z-=.114;
    b.lamp.rotation.x=-.039+.066*q-.081*k+.052*sin(3.53*t-1.52)+.154*h;
    for(const i of sides){
      b["comb"+i].rotation.set(.089*sin(6.72*t-i*.27)-.16*q+.211*lag+.18*h,0,i*(.057*bob-.074*k));
      b["fore"+i].rotation.set(.095*beat*flutter+.15*k,
        i*(.39*beat*flutter-.231-.26*hold-.362*k+.46*h+.62*d),
        i*(.119*sin(pulse-.81)*flutter+.164*q-.416*k-.475*h-.563*d));
      b["edge"+i].rotation.set(0,i*(.173*sin(pulse-.96)*flutter+.22*k),i*(.097*beat*flutter-.084*h));
      b["hind"+i].rotation.set(.09*sin(pulse-.9)*flutter,i*.166*sin(pulse-1.23)*flutter,i*(-.137*q+.119*k));
      b["claw"+i].rotation.set(.098*beat-.167*q+.189*k-.29*h,0,i*(.134*q-.162*k));
      b["tarsus"+i].rotation.set(.101*sin(pulse-.73)-.109*move-.16*h,0,i*(.11*bob+.23*q));
    }
  };
  animate.shaleclaw=(b,s)=>{
    const {time:t,move,run,wind,charge:q,strike:k,broken:h,death:d,hit,lag}=s;
    const beat=s.travel*2*PI/1.033,breath=sin(t*3.86);
    const paw=(.5+.5*sin(t*2.27))**6*(1-move)*(1-h)*(1-d)*(1-k)*(1-q);
    const gather=q*smooth(.07,.58,wind),sweep=k*(1-smooth(.16,.95,s.attack));
    const lower=.033*move+.022*move*cos(2*beat)+.075*q+.051*k+.101*h+.166*d;
    const lean=.125*k-.065*q-.052*hit;
    // Compress the low rear fringe above the ground as the haunches drop.
    b.fringe.position.y+=.94*lower;
    b.root.position.y-=lower;b.root.position.z+=lean;
    b.root.rotation.z=.676*d*s.side;
    b.chest.rotation.set(.017*breath*(1-.7*h)+.056*move*cos(2*beat)+.134*q+.11*k+.181*h+.22*d-.146*hit,
      .065*move*sin(beat)-.164*gather+.216*sweep-.159*k+.12*s.twist*hit,
      .065*move*sin(beat)-.119*gather+.067*k+.093*paw+.19*d*s.side);
    b.neck.rotation.set(.076*sin(3.86*t-.87)*(1-.8*h)+.203*q-.13*k+.179*h+.31*d-.287*hit,
      -.14*paw+.058*sin(1.91*t)+.135*lag*s.twist,0);
    b.head.rotation.set(.147*paw+.107*q+.067*k+.083*h+.102*d-.113*lag,
      -.148*sin(1.8*t)*(1-q-k)+.31*d*s.side,-.127*paw+.17*s.twist*lag);
    b.tail.rotation.set(.073*breath+.18*q-.15*k-.39*d,.24*sin(t*4.7)-.28*gather+.26*k,0);
    for(const i of sides){
      const phase=beat+(i>0?PI:0),rake=i<0?gather:0;
      const dig=i<0?paw:0;
      const tuck=d*(.145-.22*i*s.side);
      // The original chisel soles sit 30 / 25 mm above the back pad.
      // Settle them during support and leave the attack sockets untouched.
      const pad=(i<0?.026:.021)*(1-k)*(1-h)*(1-d)*(1-dig)*(1-q);
      stride(b,"back"+i,lower+tuck,-lean+.062*i*move+.073*h,
        phase+PI-.38*(1-run),s,.161+.044*run,.13+.029*run,.24*d);
      stride(b,"front"+i,lower+.166*rake+.076*dig+.054*k+tuck-pad,
        -lean-.129*rake-.146*dig+.017*k-.063*h,
        phase,s,.177+.032*run,.118+.047*run,.276*rake+.159*dig+.21*k+.167*d);
      const arm=b["front"+i],fore=b["front"+i+"K"];
      // Wind the left chisel across the breast, then cut outwards.
      if(i<0){
        arm.rotation.z=-.149*rake+.185*sweep-.336*k;
        arm.rotation.y=.146*rake+.306*sweep-.572*k;
        fore.rotation.y=.108*rake+.221*sweep-.325*k;
      }else arm.rotation.z=.094*q+.132*k;
    }
  };
  animate.tidebill=(b,s)=>{
    const {time:t,move,run,charge:q,strike:k,broken:h,death:d,hit,lag}=s;
    const beat=s.travel*2*PI/1.46,breath=sin(3.36*t);
    const free=(1-q)*(1-k)*(1-h)*(1-d),glide=move*free;
    // On a cross-slope the toes follow the bank. Counterbalance at the
    // breast and skull so the tip, unlike the feet, follows the warning.
    const bank=b.plume?Math.max(-.28,Math.min(.28,b.root.parent.rotation.z))*(.44+.56*(q+k))*(1-h)*(1-d):0;
    const probe=(.5+.5*sin(t*1.47))**4*(1-move)*free;
    const lower=.057*glide+.027*run*free+.028*glide*cos(2*beat)+.089*q+.131*k+.208*h+.383*d;
    const lean=.171*k-.078*q-.027*hit;
    b.root.position.y-=lower;b.root.position.z+=lean;
    b.root.rotation.z=s.side*d*1.07;
    b.body.position.z+=.115*k-.041*q;
    b.body.position.x+=.695*sin(bank);
    b.body.rotation.set(.018*breath+.072*glide+.055*q+.218*k+.136*h+.31*d-.135*hit,
      -.058*cos(beat)*glide,.042*glide*sin(beat)-.119*s.twist*hit-1.31*bank);
    // The low S straightens from the breast. The skull cancels the two
    // neck angles so that the long bill stays on the locked attack line.
    const neck=.032*breath+.079*probe+.038*glide*sin(2*beat)-.312*q+.904*k+.136*h+.16*d-.22*hit;
    const throat=.021*sin(3*t-.8)+.18*q-.665*k+.179*h+.102*d+.117*lag;
    b.neck.rotation.set(neck,.061*sin(1.65*t)*free,0);
    b.throat.rotation.x=throat;
    const aim=.021*sin(2.3*t)*free+.15*probe+.085*q+.021*k+.246*h+.269*d-.214*lag;
    b.head.rotation.set(aim-neck-throat-b.body.rotation.x,
      .145*sin(t*1.53)*free+.143*s.twist*lag-.012*(q+k)-bank*(.164*q+.258*k),.31*bank);
    // Flex the trailing plume, keeping the wave aperture rigid over the eyes.
    b.crest.rotation.x=.038*sin(3.36*t-1.26)+.044*q+.122*k-.069*lag+.108*d;
    if(b.plume)b.plume.rotation.set(.074*sin(t*3.36-1.84)+.105*q-.174*k+.052*h,
      .071*sin(t*1.53-1.07)*free+.12*lag*s.side,0);
    b.tail.rotation.x=-.052*breath-.073*glide*cos(2*beat)+.102*q-.182*k-.161*d;
    for(const i of sides){
      b["wing"+i].rotation.set(.02*sin(t*2.8)+.047*glide-.078*k+.07*h,
        i*(.015*breath-.045*run*free-.115*hit-.181*h-.29*d),i*(.041*glide+.046*q-.091*k-.162*h));
      const swing=i*sin(beat),lift=Math.max(0,i*cos(beat));
      // In the cleaned stance the right toes lead. Alternate support at
      // the ankle and lift the probing foot without pulling its wing along.
      plant(b["leg"+i],b["shin"+i],b["foot"+i],
        lower+(.161*glide+.059*run*free)*lift*lift+(i===1?.071*probe:0),
        -lean+glide*(-i*.382+.263*swing)-i*.066*h+i*.082*d,
        -.237*glide*lift*swing+.45*d);
    }
  };
  // Fit a support plane in the animal's own frame, using the same rendered
  // terrain sampler as the player. A bird's long stride and a badger's wide
  // stance need different baselines. Exclude cliff faces beyond walkable grade.
  function ground(mesh,a,scale,t,surfaceAt){
    if(!surfaceAt||a.key==="lanternmoth"){mesh.rotation.set(0,a.yaw,0,"YXZ");return;}
    const {x,y,z}=mesh.position,cs=cos(a.yaw),sn=sin(a.yaw);
    let g=a.plane;
    if(!g||g.at>t||t-g.at>.24||Math.abs(g.x-x)+Math.abs(g.z-z)>.018||
       Math.abs(g.yaw-a.yaw)>.013||Math.abs(g.y-y)>.007){
      const span=(a.key==="shaleclaw"?.43:a.key==="windram"?.30:.19)*scale;
      const reach=(a.key==="tidebill"?.53:.75)*scale;
      const sample=(i,j)=>{
        const h=surfaceAt(x+i*cs+j*sn,z+j*cs-i*sn)-y;
        return Number.isFinite(h)?Math.min(.44,Math.max(-.44,h)):0;
      };
      const lf=sample(-span,reach),rf=sample(span,reach),lb=sample(-span,-reach),rb=sample(span,-reach);
      const roll=Math.atan(Math.min(.52,Math.max(-.52,(rf+rb-lf-lb)/(4*span))));
      const pitch=-Math.atan((lf+rf-lb-rb)/(4*reach));
      const lift=Math.min(.15,Math.max(-.095,(lf+rf+lb+rb+Math.abs(lf+rb-rf-lb)*.6)/4));
      g=a.plane={x,y,z,at:t,yaw:a.yaw,pitch,roll,lift};
    }
    mesh.rotation.set(g.pitch,a.yaw,g.roll,"YXZ");
    mesh.position.y+=g.lift;
  }
  function update(mesh,m,t,floor,pixels=Infinity,surfaceAt){
    const a=actors.get(mesh),key=a.key,scale=m.site.size||1;
    if(!loaded(key)){warm(key);return;}
    a.near=pixels*scale>(a.near?35:44);
    const detail=a.near&&packets.get(key+"-near")?.data;
    if(a.near&&!detail)request(key,"near");
    const data=detail||packets.get(key+"-far").data;
    if(data!==a.data)dress(mesh,a,data);
    const s=signals(a,m,t,scale);
    mesh.position.set(m.x,floor,m.z);
    if(m.slide&&t>=m.slide.at){
      const f=(1-clamp((t-m.slide.at)/.18))**3;
      mesh.position.x+=m.slide.dx*f;mesh.position.z+=m.slide.dz*f;
    }
    ground(mesh,a,scale,t,surfaceAt);mesh.scale.setScalar(scale);
    for(let i=0;i<a.chain.length;i++){
      const o=a.chain[i];
      o.position.copy(a.base[i]);o.rotation.set(0,0,0);
    }
    animate[key](a.b,s);
    if(a.release){
      const blend=1-smooth(0,.085,t-a.release.at);
      if(blend===0)a.release=null;
      else for(let i=0;i<a.chain.length;i++){
        const [p,q]=a.release.pose[i];
        a.chain[i].position.lerp(p,blend);a.chain[i].quaternion.slerp(q,blend);
      }
    }
    if(s.death>0){
      mesh.updateMatrixWorld(true);
      let bottom=Infinity;
      // Contact compensation follows the shared bind surface. A copper
      // bevel must never shift the skeleton, even partway through a roll.
      const positions=mesh.geometry.attributes.position;
      for(const i of data.contacts){
        a.point.fromBufferAttribute(positions,i);
        bottom=Math.min(bottom,mesh.applyBoneTransform(i,a.point).y);
      }
      a.b.root.position.y-=Math.min(bottom,.11*smooth(.75,1,s.death));
    }
    mesh.castShadow=s.death<.63;
    mesh.material.emissive.setRGB(.49*s.flash,.22*s.flash,.085*s.flash);
    if(key==="shaleclaw")globalThis.WildOre?.update(mesh,m,t,s);
    if(a.lamp)a.lamp.value=(.33+.041*sin(4.8*s.time)+.82*smooth(0,.49,s.wind)+1.03*s.strike)
      *(1-.9*s.broken)*(1-s.death);
    trace(mesh,a,m,t);
  }
  return {keys,has,loaded,warm,spawn,update,pose:m=>poses.get(m)};
})();
