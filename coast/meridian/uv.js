"use strict";
// The hall and the playable annexes share the same set of illustrated surfaces.
// Coordinates in the helpers below are in the registration grids of the source
// paintings. Texture resolution can change without altering the mesh or its UVs.
function meridianSurfaces(T,craft,collection,light){
  const {sin,cos,PI}=Math,turn=2*PI;
  // Draw these regions from the already decoded illustrations once at load
  // time. The complete door keeps its native resolution. Unrelated UV islands
  // are separated by gutters for mip filtering. Cutout leaves stay separate.
  const dims={gate:[1122,1402],lancet:[267,480],archive:[390,480]};
  // source x, y, w, h in design units, atlas x, y and uniform scale
  const layout={
    gate:[0,0,1122,1402,12,16,1],
    lancet:[21,167,31,263,1770,491,3.4],
    archive:[95,128,193,114,1164,855,2.7]
  };
  const canvas=document.createElement("canvas"),ratio=light?8/15:1;
  canvas.width=1920*ratio;canvas.height=1440*ratio;
  const ctx=canvas.getContext("2d");
  ctx.scale(ratio,ratio);ctx.fillStyle="#71412a";ctx.fillRect(0,0,1920,1440);
  for(const [id,[u,v,w,h,x,y,k]] of Object.entries(layout)){
    const img=collection.maps[id].image;
    const sx=img.width/dims[id][0],sy=img.height/dims[id][1];
    ctx.drawImage(img,u*sx,v*sy,w*sx,h*sy,x,y,w*k,h*k);
  }
  const atlas=new T.CanvasTexture(canvas);
  atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=light?2:8;
  function inlay(key,map,cutout){
    const m=new T.MeshStandardMaterial({map,emissiveMap:map,vertexColors:true,side:T.DoubleSide,roughness:.81,metalness:.035});
    m.name=key;m.emissive.setScalar(cutout ? .068 : .049);m.alphaTest=cutout ? .43 : 0;
    craft.paints[key]=m;
  }
  inlay("marquetry",atlas,false);
  if(collection.maps.botany)inlay("leaves",collection.maps.botany,true);
  for(const [key,roughness,metalness] of [["windows",.69,.026],["opal",.55,.03],["masonry",.56,.21],["chart",.88,0]]){
    const m=craft.paints[key]=new T.MeshStandardMaterial({map:collection.maps[key==="opal"?"windows":key],roughness,metalness,
      side:T.DoubleSide,vertexColors:true});
    m.name="trim-"+key;
    if(key==="opal"){m.emissiveMap=m.map;m.emissive.setScalar(.73)}
    if(key==="windows"){m.emissiveMap=m.map;m.emissive.setScalar(.097)}
  }
  const rect=(x,y,r,b)=>[[x,y],[r,y],[r,b],[x,b]];
  function patch(b,vertices,tex,id="gate",color=0xffffff){
    const uv=[],leaf=id==="botany";
    if(["windows","opal","chart","masonry"].includes(id)){
      for(const [x,y] of tex)uv.push(x/1254,1-y/1254);
      b.face(vertices[0],vertices[1],vertices[2],vertices[3]||null,color,id,uv);
      return;
    }
    if(leaf){
      for(const [x,y] of tex)uv.push(x/468,1-y/347);
    }else{
      const [l,t,,,dx,dy,k]=layout[id];
      for(const [x,y] of tex)uv.push((dx+(x-l)*k)/1920,1-(dy+(y-t)*k)/1440);
    }
    b.face(vertices[0],vertices[1],vertices[2],vertices[3]||null,color,leaf?"leaves":"marquetry",uv);
  }

  function panel(b,x,y,z,w,h,tex,id="gate",color){
    patch(b,[[x-w/2,y+h,z],[x+w/2,y+h,z],[x+w/2,y,z],[x-w/2,y,z]],rect(...tex),id,color);
  }
  function leaf(b,sign,w){
    const r=w/2;
    // A continuous edge in the sliding pocket. Leave the two faces independent
    // so both knockers are adjacent to the moving centre joint on either side.
    for(const s of [-1,1]){
      const x=s*r;
      patch(b,[[x,3.566,-.118],[x,3.566,.118],[x,.016,.118],[x,.016,-.118]],rect(42,510,57,1100));
      const t=s>0?3.566:.016;
      patch(b,[[-r,t,-.118],[r,t,-.118],[r,t,.118],[-r,t,.118]],rect(45,1111,494,1127));
      b.frame(0,0,0,s===1?0:PI,()=>{
        const u=sign*s<0?0:561,skin=.118;
        const rows=[[3.566,459],[2.21+w*.403,593],[2.21-w*.403,1045],[.016,1400]];
        const xs=[[-r,2,skin],[-r+w*.066,37,skin],[-r+w*.094,52,.093],[r-w*.094,507,.093],[r-w*.06,527,skin],[r,559,skin]];
        // Map the central medallion at equal world texel density on narrow leaves.
        for(let j=1;j<xs.length;j++){
          const [x1,a,z1]=xs[j-1],[x2,c,z2]=xs[j];
          for(let k=1;k<rows.length;k++){
            const [t,v]=rows[k-1],[l,d]=rows[k];
            patch(b,[[x1,t,z1],[x2,t,z2],[x2,l,z2],[x1,l,z1]],rect(u+a,v,u+c,d));
          }
        }
      });
    }
  }
  // The door pivots and moving edges are identical for every family. Register
  // the centre seam separately on each face, including the reversed room side.
  function style(d){
    if(d.id===0)return 0;
    if(d.room==null)return d.id===1||d.id===5?3:2;
    if(d.outer)return [3,3,2,2,1,3][d.room];
    return [1,3,1,2,1,2][d.room];
  }
  function joinery(b,sign,w,d){
    const type=style(d),r=w/2;
    if(!type)return leaf(b,sign,w);
    const [a,split,c]=[[6,210,412],[424,627,828],[842,1045,1247]][type-1];
    const hue=[0x6f412c,0x50625b,0x353637][type-1];
    b.block(0,.016,0,w,3.55,.198,hue,"wood");
    for(const s of [1,-1]){
      b.block(s*(r-.006),.016,0,.012,3.55,.246,hue,"wood");
      b.block(0,s>0?3.554:.016,0,w,.012,.246,hue,"wood");
    }
    for(const s of [1,-1])b.frame(0,0,0,s===1?0:PI,()=>{
      const left=s*sign<0,[u,v]=left?[a,split]:[split,c];
      const inset=type===3?0:.029;
      const xs=[[-r,.124],[-r+w*.144,.124],[-r+w*.194,.124-inset*.7],
        [r-w*.194,.124-inset*.7],[r-w*.144,.124],[r,.124]];
      for(let j=1;j<xs.length;j++){
        const [x,z]=xs[j-1],[X,Z]=xs[j],at=p=>u+(v-u)*(p/w+.5);
        patch(b,[[x,3.566,z],[X,3.566,Z],[X,.016,Z],[x,.016,z]],rect(at(x),565,at(X),1248),"windows");
      }
    });
  }
  function header(b,d,r){
    const type=style(d);
    if(!type)return fan(b,r);
    const [l,t,w,h]=[[453,27,346,496],[32,31,352,493],[860,16,369,163]][type-1];
    const at=(a)=>[.5+.5*cos(a),sin(a)],n=light?14:22;
    for(let i=0;i<n;i++){
      const p=[[.5,0],at(i*PI/n),at((i+1)*PI/n)];
      patch(b,p.map(([u,v])=>[(u-.5)*2*(r+.05),3.54+(r-.132)*v,.493]),
        p.map(([u,v])=>[l+u*w,t+h*(1-(type===3?.99:.49)*v)]),"windows",type===3?0xb1b4b9:0xe8e8e7);
    }
    b.block(0,3.432,.515,2*r+.11,.146,.083,0x543722,"wood");
  }

  function fan(b,r){
    const n=light?16:24,base=3.55,z=.518;
    const rim=k=>[(r+.042)*cos(k*PI/n),base+(r-.13)*sin(k*PI/n),z];
    const paint=k=>{
      const a=1.32*(1-2*k/n);
      return [561+551*sin(a)/sin(1.32),436-427*(cos(a)-cos(1.32))/(1-cos(1.32))];
    };
    for(let k=0;k<n;k++)patch(b,[[0,base,z],rim(k),rim(k+1)],[[561,436],paint(k),paint(k+1)]);
    panel(b,0,3.447,.534,2*r+.2,.12,[2,438,1120,457]);
  }
  function seal(b,x,y,z,r,n=light?12:20){
    const pt=a=>[x+r*cos(a),y+r*sin(a),z];
    const uv=a=>[284+172*cos(a),816-172*sin(a)];
    for(let i=0;i<n;i++)patch(b,[[x,y,z+.012],pt(turn*i/n),pt(turn*(i+1)/n)],[[284,816],uv(turn*i/n),uv(turn*(i+1)/n)]);
  }
  // A narrow arc with a painted face and edge. All subdivisions are along
  // the curve. The engraved lines and graduations live in the texture.
  function hoop(b,x,y,z,r,w,n,depth=w*.66,half=false){
    const p=(k,R,d)=>[x+R*cos(k*(half?PI:turn)/n),y+R*sin(k*(half?PI:turn)/n),z+d];
    for(let k=0;k<n;k++){
      const a=p(k,r,0),c=p(k+1,r,0),d=p(k+1,r-w,0),e=p(k,r-w,0);
      const f=p(k,r,-depth),g=p(k+1,r,-depth),h=p(k+1,r-w,-depth),j=p(k,r-w,-depth);
      const l=92+k%6*161;
      patch(b,[a,c,d,e],rect(l,949,l+161,1034),"masonry");
      if(depth>0){
        patch(b,[j,h,g,f],rect(l,949,l+161,1034),"masonry");
        patch(b,[f,g,c,a],rect(61,957,227,1012),"masonry");
        patch(b,[e,d,h,j],rect(36,974,199,1053),"masonry");
      }
    }
  }
  function shaft(b,x,y,z,profile,n,id,span,color=0xffffff){
    for(let j=1;j<profile.length;j++){
      const p=(k,[v,r])=>[x+r*sin(k*turn/n),y+v,z+r*cos(k*turn/n)];
      const a=profile[j-1],c=profile[j];
      for(let k=0;k<n;k++){
        const [l,r]=span;
        patch(b,[p(k,c),p(k+1,c),p(k+1,a),p(k,a)],rect(l,c[2],r,a[2]),id,color);
      }
    }
  }
  function post(b,x,y,z,h,r,trim){
    const t=Math.min(.145*h,r*2.22);
    const sides=trim?light?8:12:8;
    // Split tall masonry shafts into drums. The bands have separate brass UVs.
    const collar=(v,sg)=>{
      const ends=[[0,1.25],[.23,1.26],[.37,1.13],[.71,1.09],[1,1]];
      shaft(b,x,y,z,ends.map(([a,k])=>[v+sg*t*a,k*r,294-a*68]),sides,"masonry",[878,1013],0xfffaf2);
      shaft(b,x,y,z,[[v+sg*t*.36,1.158*r,1045],[v+sg*t*.49,1.15*r,949]],sides,"masonry",[287,408]);
    };
    collar(0,1);collar(h,-1);
    const count=Math.max(1,Math.ceil((h-2*t)/2.72));
    for(let j=0;j<count;j++){
      const a=t+(h-2*t)*j/count,d=t+(h-2*t)*(j+1)/count;
      shaft(b,x,y,z,[[a,r*.998,622],[d,r*.998,9]],sides,"masonry",[894,965],0xfbf8f3);
    }
    b.block(x,y,z,r*2.74,t*.2,r*2.74,0xe5cba3);
    b.block(x,y+h-t*.19,z,r*2.8,t*.19,r*2.8,0xffe4b3);
  }
  function lantern(b,x,y,z,s){
    shaft(b,x,y,z,[[.084*s,.067*s,1054],[.238*s,.23*s,955]],6,"masonry",[77,299]);
    shaft(b,x,y,z,[[.238*s,.23*s,416],[.787*s,.256*s,335]],6,"opal",[579,665],0xffe8cc);
    shaft(b,x,y,z,[[.787*s,.256*s,1054],[.91*s,.274*s,1018],[1.122*s,.079*s,963],[1.215*s,.012*s,944]],6,"masonry",[62,211]);
  }
  function flag(b,x,y,z,w,h){
    const n=light?6:10;
    const p=(i,v)=>[x+(i/n-.5)*w,y-h*v*(1-.23*Math.abs(2*i/n-1)),z+.028*w*sin(i*PI*4/n+.7*v)];
    for(let i=0;i<n;i++){
      b.face(p(i,0),p(i+1,0),p(i+1,.975),p(i,.975),0x713542,"velvet",[i/n,1,(i+1)/n,1,(i+1)/n,0,i/n,0]);
      b.face(p(i,.975),p(i+1,.975),p(i+1,1),p(i,1),0xad8951,"metal");
    }
    b.rod([x-w*.59,y,z],[x+w*.59,y,z],.062,0x9d7845,"metal",6);
  }
  return {panel,patch,joinery,header,seal,hoop,shaft,post,lantern,flag};
}

// A coastal hall may prefetch its stone and glass at the same time as
// the guild. A shared promise prevents two readers consuming one packet.
const meridianSwatchRequests=new WeakMap();
function meridianSwatches(assets,tier,timeout){
  let sheets=meridianSwatchRequests.get(assets);
  if(!sheets){sheets={};meridianSwatchRequests.set(assets,sheets);}
  const packets=globalThis.MeridianPackets??=Object.create(null);
  return sheets[tier]??=assets.script("./coast/assets/meridian/swatches-"+tier+".js?v=atelier4",{timeout}).then(()=>{
    const key="swatches_"+tier,images=packets[key];
    delete packets[key];
    if(!images)throw Error("缺少建筑材质 "+tier);
    return images;
  }).catch(error=>{delete sheets[tier];throw error});
}

// Decode the game's compact position / UV / normal layout once per asset.
// Maps used on fitted surfaces are shared with the instanced furniture.
async function meridianIllustrations(T,light,annex,platform=CoastPlatform.browser){
  const ids=["gate","lancet","pediment","archive"];
  if(annex)ids.push("chimney","cabin","botany");
  const tier=light?"light":"full",data={},maps={};
  const packets=globalThis.MeridianPackets??=Object.create(null);
  const {assets}=platform;
  async function fetchPacket(id,legacy=false){
    const sub=["cabin","botany","chimney"].includes(id)?"rooms/":"";
    const src="./coast/assets/meridian/"+sub+id+(legacy?"-"+tier:"")+".js?v="+(id==="archive"?"uv2":"atelier4");
    await assets.script(src);
    const key=id.replace("-","_"),packet=packets[key];
    delete packets[key];
    return packet;
  }
  async function read(id){
    const [nv,nt,text]=await fetchPacket(id,true),b=assets.base64(text);
    const blob=assets.blob([b.subarray(nv*13+nt*6)],"image/webp");
    maps[id]=await assets.withURL(blob,url=>new T.TextureLoader().loadAsync(url));
    const map=maps[id];map.colorSpace=T.SRGBColorSpace;map.anisotropy=light?2:8;
    if(!nv)return;
    const pos=new Uint16Array(b.buffer,0,nv*3),v=new Float32Array(nv*3),g=new T.BufferGeometry();
    for(let i=0;i<v.length;i++)v[i]=pos[i]/65535-(i%3===1?0:.5);
    g.setAttribute("position",new T.BufferAttribute(v,3));
    g.setAttribute("uv",new T.BufferAttribute(new Uint16Array(b.buffer,nv*6,nv*2),2,true));
    g.setIndex(new T.BufferAttribute(new Uint16Array(b.buffer,nv*10,nt*3),1));
    g.setAttribute("normal",new T.BufferAttribute(new Int8Array(b.buffer,nv*10+nt*6,nv*3),3,true));
    const mat=new T.MeshStandardMaterial({map,roughness:.82,metalness:.022,emissiveMap:map,
      alphaTest:.41,side:T.DoubleSide});
    mat.emissive.setScalar(id==="lancet"?.13:id==="pediment"?.044:.056);
    mat.name=id;
    data[id]={geometry:g,material:mat};
  }
  await Promise.all([...ids.map(read),readMeridianAtelier(T,light,fetchPacket,assets,data,maps)]);
  return {data,maps};
}

// Blender exports in metres, with a dedicated UV island for each surface.
// Split by finish so that the moving dials share the same geometry and paints
// as their static counterparts. The AO and pigment are stored in linear space.
async function readMeridianAtelier(T,light,fetchPacket,assets,data,maps){
  const [[finishes,models,spill],swatches]=await Promise.all([
    fetchPacket("atelier"),meridianSwatches(assets,light?"light":"full")
  ]);
  await Promise.all(Object.entries(swatches).map(async([key,image])=>{
    const blob=assets.blob([assets.base64(image)],"image/webp");
    const map=maps[key]=await assets.withURL(blob,url=>new T.TextureLoader().loadAsync(url));
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=light?4:12;
  }));
  const inflate=text=>assets.gunzip(assets.blob([assets.base64(text)]));
  const pixels=new Uint8Array(await inflate(spill));
  if(pixels.length!==560*720*3)throw Error("Incomplete Meridian light bake");
  const rgba=new Uint8Array(560*720*4);
  for(let i=0,j=0;i<pixels.length;i+=3,j+=4){
    rgba[j]=pixels[i];rgba[j+1]=pixels[i+1];rgba[j+2]=pixels[i+2];rgba[j+3]=255;
  }
  const floor=maps.bounce=new T.DataTexture(rgba,560,720,T.RGBAFormat);
  floor.magFilter=floor.minFilter=T.LinearFilter;floor.needsUpdate=true;
  const paints={};
  for(const [key,[id,roughness,metalness,lightLevel]] of Object.entries(finishes)){
    const map=maps[id],m=paints[key]=new T.MeshStandardMaterial({
      map,vertexColors:true,roughness,metalness,side:T.DoubleSide
    });
    m.name="atelier-"+key;
    if(lightLevel){m.emissiveMap=map;m.emissive.setScalar(lightLevel)}
  }
  async function part([key,nv,nt,lo,step,payload]){
    const buf=await inflate(payload);
    if(buf.byteLength!==nv*16+nt*6)throw Error("Incomplete Meridian mesh "+key);
    const u16=new Uint16Array(buf,0,nv*8),i8=new Int8Array(buf,0,nv*16),g=new T.BufferGeometry();
    const pos=new Float32Array(3*nv),uv=new Uint16Array(2*nv),norm=new Int8Array(3*nv),ao=new Uint8Array(3*nv);
    for(let i=0;i<nv;i++){
      for(let j=0;j<3;j++){
        pos[3*i+j]=lo[j]+step[j]*u16[8*i+j];
        norm[3*i+j]=i8[16*i+10+j];ao[3*i+j]=i8[16*i+13+j];
      }
      uv[2*i]=u16[8*i+3];uv[2*i+1]=u16[8*i+4];
    }
    g.setAttribute("position",new T.BufferAttribute(pos,3));
    g.setAttribute("normal",new T.BufferAttribute(norm,3,true));
    g.setAttribute("color",new T.BufferAttribute(ao,3,true));
    g.setAttribute("uv",new T.BufferAttribute(uv,2,true));
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf,16*nv,nt*3),1));
    g.computeBoundingSphere();
    return {geometry:g,material:paints[key]};
  }
  await Promise.all(Object.entries(models).map(async([name,pieces])=>{
    data[name]={parts:await Promise.all(pieces.map(part))};
  }));
}

// The three horizontal light bakes are in hall coordinates. UVs are attached
// only to static receivers, so moving doors, the party and the city are untouched.
function meridianFloorLight(T,root,map){
  const changed=new Map(),where=new T.Vector3();
  root.updateMatrixWorld(true);
  const inverse=root.matrixWorld.clone().invert(),matrix=new T.Matrix4();
  root.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh||!o.material.isMeshStandardMaterial)return;
    const m=o.material,g=o.geometry;
    if(!/^(tile|wood|stone|velvet|marquetry|textile\d|trim-chart)$/.test(m.name))return;
    const {position:p,normal:n}=g.attributes;
    matrix.multiplyMatrices(inverse,o.matrixWorld);
    let uv=null;
    for(let i=0;i<p.count;i++){
      if(n.getY(i)<.97)continue;
      where.fromBufferAttribute(p,i).applyMatrix4(matrix);
      const {x,y,z}=where,k=Math.round(y/6.4);
      if(k<0||k>2||Math.abs(k*6.4-y)>.111||Math.abs(x)>28||Math.abs(z)>12.01)continue;
      uv??=new Float32Array(p.count*2);
      uv[2*i]=.5+x/56;uv[2*i+1]=(k+.5+Math.max(-11.91,Math.min(11.91,z))/24)/3;
    }
    if(!uv)return;
    g.setAttribute("floorBake",new T.BufferAttribute(uv,2));
    if(!changed.has(m)){
      const copy=m.clone();
      copy.customProgramCacheKey=function(){return "deck-illumination-"+this.onBeforeCompile.toString()};
      copy.onBeforeCompile=shader=>{
        shader.uniforms.deckLight={value:map};
        shader.vertexShader="attribute vec2 floorBake; varying vec2 deckUV;\n"+shader.vertexShader
          .replace("#include <begin_vertex>","#include <begin_vertex>\n deckUV=floorBake;");
        shader.fragmentShader="varying vec2 deckUV; uniform sampler2D deckLight;\n"+shader.fragmentShader
          .replace("#include <color_fragment>","#include <color_fragment>\n if(deckUV.y>0.)diffuseColor.rgb*=2.*texture2D(deckLight,deckUV).rgb;");
      };
      changed.set(m,copy);
    }
    o.material=changed.get(m);
  });
}
