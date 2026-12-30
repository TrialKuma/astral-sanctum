"use strict";

// Local Pixal3D surfaces. The common hide was UV-baked against the original
// near and far poses. The accessories use the existing chest, head and arm
// indices, so the mesh still has one skeleton, one material and one draw.
globalThis.GrandeBruteGear=(()=>{
  const assets=CoastPlatform.browser.assets,geometry=new Map();
  let pending,packet,texture;
  function install(data,paint){
    const image=assets.image();
    image.onload=()=>{packet={data,image};};
    image.onerror=()=>{pending=null;};
    image.src=paint;
  }
  function request(){
    if(packet||pending||!assets.scriptURL)return;
    const url=assets.scriptURL("./coast/assets/brute-gear.js?rev=9f0d687e40b7");
    if(url)pending=assets.script(url).catch(()=>{pending=null;});
  }
  function unpack([count,stream,open],gauntlet){
    const bytes=assets.base64(stream),words=new Uint16Array(bytes.buffer,bytes.byteOffset,11*count);
    const indices=gauntlet?assets.base64(open):bytes.subarray(22*count);
    return {count,bytes,words,signed:new Int16Array(words.buffer,words.byteOffset,words.length),
      packed:new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length),
      index:new Uint16Array(indices.buffer,indices.byteOffset,indices.length/2)};
  }
  function surface(T,home,far){
    const key=home+(far?"-far":"-near");
    if(geometry.has(key))return geometry.get(key);
    const data=packet.data,body=unpack(data[far?"far":"near"],home==="kiln");
    const kit=data[home]&&unpack(data[home][+far]),paired=home==="kiln"||home==="port";
    const parts=[[body,false]];
    if(kit)parts.push([kit,false]);
    if(paired)parts.push([kit,true]);
    const g=new T.BufferGeometry(),count=parts.reduce((n,[p])=>n+p.count,0);
    const idx=new Uint16Array(parts.reduce((n,[p])=>n+p.index.length,0));
    const pos=new Float32Array(count*3),norm=new Int8Array(count*3),uv=new Uint16Array(count*2);
    const color=new Float32Array(count*3),finish=new Float32Array(count*2);
    const bones=new Uint16Array(count*4),weights=new Float32Array(count*4),metal=new Uint8Array(count*2);
    let offset=0,o=0;
    for(const [{words,signed,packed,bytes,index,count:n},mirror] of parts){
      const sign=mirror?-1:1;
      for(let i=0;i<n;i++){
        const p=offset+i,b=22*i,w=11*i;
        pos[3*p]=signed[w]*sign/8192;
        pos[3*p+1]=signed[w+1]/8192;
        pos[3*p+2]=signed[w+2]/8192;
        uv[2*p]=words[w+3];uv[2*p+1]=words[w+4];
        norm[3*p]=sign*packed[b+16];norm[3*p+1]=packed[b+17];norm[3*p+2]=packed[b+18];
        bones[4*p]=mirror?(home==="kiln"?5:8):bytes[b+10];
        bones[4*p+1]=bytes[b+11];bones[4*p+2]=bytes[b+12];
        const f=bytes[b+13]/255,h=bytes[b+14]/255;
        weights[4*p]=1-f-h;weights[4*p+1]=f;weights[4*p+2]=h;
        color[3*p]=color[3*p+1]=color[3*p+2]=bytes[b+15]/160;
        metal[2*p]=bytes[b+19];metal[2*p+1]=bytes[b+20];
        finish[2*p]=1;finish[2*p+1]=bytes[b+21]/255;
      }
      for(let k=0;k<index.length;k+=3){
        idx[o++]=index[k]+offset;idx[o++]=index[k+(mirror?2:1)]+offset;idx[o++]=index[k+(mirror?1:2)]+offset;
      }
      offset+=n;
    }
    for(const [name,a,w,normalized] of [["position",pos,3],["normal",norm,3,true],["uv",uv,2,true],
        ["color",color,3],["surface",finish,2],["skinIndex",bones,4],["skinWeight",weights,4],["alloy",metal,2,true]])
      g.setAttribute(name,new T.BufferAttribute(a,w,normalized));
    g.setIndex(new T.BufferAttribute(idx,1));
    g.computeBoundingSphere();g.name="brute-"+key;
    geometry.set(key,g);
    return g;
  }
  function enamel(mat){
    const base=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=>"brute-uv-1";
    mat.onBeforeCompile=(shader,renderer)=>{
      base.call(mat,shader,renderer);
      shader.vertexShader="attribute vec2 alloy; varying vec2 castFinish;\n"+shader.vertexShader
        .replace("#include <begin_vertex>","#include <begin_vertex>\n castFinish=alloy;");
      shader.fragmentShader="varying vec2 castFinish;\n"+shader.fragmentShader
        .replace("#include <lights_physical_fragment>",
          "roughnessFactor=clamp(castFinish.x,.32,.94); metalnessFactor=castFinish.y*.48;\n#include <lights_physical_fragment>")
        .replace("diffuseColor.rgb*(finish.y+.054)","diffuseColor.rgb*.054 + vec3(1.9,.56,.052)*finish.y*smoothstep(.012,.074,diffuseColor.r-diffuseColor.g)*smoothstep(.007,.042,diffuseColor.g-diffuseColor.b)");
    };
    mat.needsUpdate=true;
  }
  function bind(T,mesh,home,halo){
    request();
    let original,ready=false,far=false;
    function dress(source,small=false){
      original=source;far=small;
      if(!packet)return source;
      if(!ready){
        if(!texture){
          texture=new T.Texture(packet.image);
          texture.flipY=false;texture.colorSpace=T.SRGBColorSpace;
          texture.anisotropy=4;texture.needsUpdate=true;
        }
        mesh.material.map=texture;
        enamel(mesh.material);ready=true;
      }
      return surface(T,home,far);
    }
    dress.tickHalo=(m,t)=>{
      if(!ready&&packet&&original)mesh.geometry=dress(original,far);
      halo?.(m,t);
    };
    return dress;
  }
  return {install,bind};
})();
