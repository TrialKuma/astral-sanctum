"use strict";

// Weather only the observatory. City models such as the cart and elms are
// shared with other districts and already have their baked finishes.
function finishMeridianGuild(T,root,light){
  const hall=root.getObjectByName("悬潮天衡院");
  if(!hall||hall.userData.guildFinish)return;
  let seed=97231;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  function canvas(size){
    const a=document.createElement("canvas");
    a.width=a.height=size;
    return a.getContext("2d");
  }
  // Seamless washes in several scales. Tile the noise with a one-pixel
  // apron before interpolation to keep the rolled edges continuous.
  function wash(c,n,amount){
    const g=canvas(n+2),p=g.createImageData(n+2,n+2),a=p.data;
    for(let j=1;j<=n;j++)for(let i=1;i<=n;i++){
      const k=4*(j*(n+2)+i),v=random();
      if(v>.56){a[k]=255;a[k+1]=238;a[k+2]=205;}
      else {a[k]=44;a[k+1]=32;a[k+2]=33;}
      a[k+3]=Math.abs(v-.56)*amount;
    }
    for(let j=0;j<n+2;j++)for(let i=0;i<n+2;i++){
      if(i&&j&&i<=n&&j<=n)continue;
      const k=4*(j*(n+2)+i),u=4*(((j+n-1)%n+1)*(n+2)+(i+n-1)%n+1);
      a.copyWithin(k,u,u+4);
    }
    g.putImageData(p,0,0);
    c.drawImage(g.canvas,-512/n,-512/n,512+1024/n,512+1024/n);
  }
  function paint(key){
    const roof=key==="slate",wall=key==="ashlar",metal=key==="metal",column=key==="stone";
    const floor=key==="tile",size=light||metal||column?256:512,c=canvas(size);c.scale(size/512,size/512);
    function fill(color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
    function shade(x,y,w,h,stops){
      const grad=c.createLinearGradient(x,y,x,y+h);
      for(const [at,v] of stops)grad.addColorStop(at,v);
      fill(grad,x,y,w,h);
    }
    if(roof||wall||floor||key==="pave"){
      const nx=roof?3:floor||wall?6:7,ny=roof?3:floor?6:wall?11:12,w=512/nx,h=512/ny;
      fill(roof?"#371d16":wall?"#9c897e":"#bdb5a6",0,0,512,512);
      for(let row=0;row<ny;row++)for(let col=0;col<nx;col++){
        const y=row*h,start=w*(col+(!roof&&!floor&&row%2?.5:0));
        const tint=roof?["#3c7767","#36755f","#286655","#2c7767","#41695b"][Math.floor(random()*5)]:
          ["#efece6","#eae4dd","#f5f2eb","#e7e0d8","#e6dfda","#f9f6ef"][Math.floor(random()*6)];
        for(const x of start+w>513?[start,start-512]:[start]){
          fill(tint,x+1,y+1,w-2,h-2);
          shade(x,y,w,h,[[0,"#37251996"],[.04,"#50352340"],[.2,"#513b290a"],[.84,"#ffffff04"],[.95,"#fff9de37"],[1,"#65432e39"]]);
          fill("#fff6ce82",x+1,y+1,1,h-2);
          fill("#422e2942",x+w-3,y+1,2,h-2);
          if(roof){
            fill("#704933",x+1,y+1,w-3,3);
            fill("#c2905c",x+2,y+4,w-5,1.6);
            fill("#966040",x+1,y+1,4,h-2);fill("#ebbf88",x+2,y+1,1.5,h-2);
            const sun=c.createLinearGradient(x,y,x+w,y);
            sun.addColorStop(0,"#522c197e");sun.addColorStop(.16,"#4b271400");
            sun.addColorStop(.84,"#ffe8ad09");sun.addColorStop(1,"#ffffcb47");fill(sun,x,y,w,h);
            fill("#4a3128",x+5,y+1,4,h-2);
          }
          if(floor){
            c.save();c.translate(x,y);c.rotate(.7854);
            fill("#877460", -9,-9,18,18);fill("#48494c",-7,-7,14,14);c.restore();
          }
        }
      }
      if(wall)shade(0,0,512,512,[[0,"#573d29aa"],[.078,"#46373430"],[.27,"#44221d00"],[.85,"#44221d00"],[1,"#54302345"]]);
    }else if(key==="wood"){
      for(let i=0;i<10;i++){
        const x=i*51.2;
        fill(i%3?"#e4caba":"#f3e6d9",x,0,51.3,512);
        fill("#614a3c",x,0,2.5,512);fill("#ffffffce",x+2.5,0,1.8,512);
        for(let k=0;k<77;k++){
          const a=x+48*random(),y=554*random()-65;
          c.beginPath();c.moveTo(a,y);c.bezierCurveTo(a-2.4,y+36,a+1,y+68,a+4*random(),y+97);
          c.strokeStyle=k%2?"#41261a42":"#fff8df4d";c.lineWidth=1+random()*1.2;c.stroke();
        }
      }
    }else if(key==="velvet"){
      fill("#ddd1bb",0,0,512,512);
      for(let i=-1;i<9;i++)for(let j=0;j<9;j++){
        c.save();c.translate(i*64+(j%2?32:0),j*64);c.rotate(.785398);
        c.strokeStyle="#72503457";c.lineWidth=3;c.strokeRect(-18,-18,36,36);
        c.strokeStyle="#ffe7b58d";c.strokeRect(-15,-15,30,30);
        fill("#79492851",-6,-6,12,12);c.restore();
      }
    }else if(column){
      fill("#f6f2ec",0,0,512,512);
      for(let y=0;y<512;y+=256){
        fill("#75645c",0,y,512,2);fill("#fffcee",0,y+2,512,4);
        shade(0,y,512,256,[[0,"#6346324b"],[.17,"#65473803"],[.88,"#fdedcc00"],[1,"#68534b2e"]]);
      }
    }else{
      fill("#f5f3eb",0,0,512,512);
      for(let k=0;k<105;k++)fill(k%2?"#482d1633":"#2c765f55",512*random(),512*random(),random()*17,random()*5);
    }
    wash(c,5,roof?54:30);wash(c,16,roof?50:31);wash(c,72,roof?36:41);
    for(let k=0;k<1750;k++){
      const x=512*random(),y=512*random();
      fill(k%2?"#51382d20":"#ffefd621",x,y,1+random()*(metal?14:8),1+random()*3);
    }
    const t=new T.CanvasTexture(c.canvas);
    t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=light?2:4;
    if(wall)t.repeat.set(3.7/6,3.7/6.4);
    if(roof){t.repeat.set(4/4.5,4/3.57);t.offset.x=-.4/4.5}
    if(column)t.repeat.set(.55,.51);
    if(key==="wood")t.repeat.set(1.14,1.04);
    return t;
  }
  // One local-space wash covers the entire forecourt. Its metre-scale UVs
  // are independent of the tiled brick UVs, including on the bevelled edges.
  function courtyard(m){
    const n=light?256:384,c=canvas(n);
    c.setTransform(n/72,0,0,n/65,n/2,n*24/65);
    c.lineJoin="round";c.lineCap="round";
    function line(points,width,color){
      c.beginPath();for(const [x,z] of points)c.lineTo(x,z);
      c.lineWidth=width;c.strokeStyle=color;c.stroke();
    }
    function patch(x,z,r,color){
      const g=c.createRadialGradient(x,z,0,x,z,r);
      g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+"00");
      c.fillStyle=g;c.fillRect(x-r,z-r,2*r,2*r);
    }
    c.fillStyle="#e9e9e9";c.fillRect(-36,-24,72,65);
    for(let i=0;i<170;i++){
      patch(random()*72-36,random()*65-24,1+random()*9,i%3?"#52433229":"#fffaed8b");
    }
    // Rain runoff along the curb, washed clean at the two road mouths.
    const edge=[[-36,-18],[-30,-24],[30,-24],[36,-18],[36,38],[33,41],[-30,41],[-36,35],[-36,-18]];
    line(edge,6.8,"#89644160");line(edge,3.2,"#88803563");line(edge,1.35,"#658747a0");
    function litter(x,z,r){
      patch(x,z,r,"#77884083");
      for(let i=0;i<9;i++){
        const a=random()*6.283,d=r*random();
        patch(x+Math.cos(a)*d,z+Math.sin(a)*d,.18+r*.38*random(),i%3?"#678438a6":"#845e36bb");
      }
    }
    for(let i=1;i<edge.length;i++){
      const [x,z]=edge[i-1],[X,Z]=edge[i],length=Math.hypot(X-x,Z-z);
      for(let t=0;t<1;t+=(.53+1.15*random())/length){
        litter(x+t*(X-x),z+t*(Z-z),.83+random()*2.7);
      }
    }
    for(const {x,z} of globalThis.MeridianCourt?.plan?.trees||[]){
      litter(x,z,3.65);
      patch(x,z,2.5,"#4d381efa");
    }
    for(const path of [[[0,-27],[0,-12]],[[39,39],[3,39],[0,37],[0,13]]]){
      line(path,6.5,"#ecdcb944");line(path,4.7,"#fee4b867");line(path,3,"#ffeedc68");
    }
    // Contact at the outer walls and aprons stays in place as the camera turns.
    function base(x,z,w,d){
      const outline=[[x,z],[x+w,z],[x+w,z+d],[x,z+d],[x,z]];
      line(outline,4.2,"#63493f4a");line(outline,2.2,"#50392e67");line(outline,1.1,"#392323a0");
    }
    base(-18,-12,36,24);
    for(const side of [-1,1])base(22.75*side-4.96,-7.49,9.92,10.98);
    base(23.4,10.4,4,25.6);
    for(const z of [12,-12])patch(0,z,4.7,"#fde8c6d4");
    // A pale wheel of worn stone beds each brass compass into the paving.
    for(const [z,r] of [[24,3.88],[-20,3.16]]){
      const rim=c.createRadialGradient(0,z,0,0,z,r+.45);
      for(const [at,col] of [[0,"#fffcefff"],[.68,"#fff2dec8"],[.75,"#b8c0baaf"],[.86,"#a2acaaa8"],[.91,"#644931cf"],[1,"#77513300"]]){
        rim.addColorStop(at,col);
      }
      c.fillStyle=rim;c.fillRect(-r-1,z-r-1,2*r+2,2*r+2);
    }
    const map=new T.CanvasTexture(c.canvas);map.flipY=false;
    m.customProgramCacheKey=()=>"meridian-forecourt-1";
    m.onBeforeCompile=shader=>{
      shader.uniforms.meridianWear={value:map};
      shader.vertexShader="varying vec2 courtUV;\n"+shader.vertexShader.replace("#include <begin_vertex>",
        "#include <begin_vertex>\ncourtUV=(position.xz+vec2(36.,24.))/vec2(72.,65.);");
      shader.fragmentShader="varying vec2 courtUV; uniform sampler2D meridianWear;\n"+
        shader.fragmentShader.replace("#include <map_fragment>",`
          #include <map_fragment>
          vec3 patina=texture2D(meridianWear,courtUV).rgb*1.1;
          float damp=(1.-smoothstep(.38,.68,diffuseColor.r))*max(0.,1.-patina.b);
          diffuseColor.rgb*=patina*(1.-damp*.32);
        `);
    };
    m.addEventListener("dispose",()=>map.dispose());
  }
  const finishes={
    ashlar:[0xf7f7fd,.95,.014],stone:[0xede9e5,.94,.02],slate:[0xffffff,.77,.14],
    metal:[0xf2efe3,.64,.27],pave:[0xfbfbff,.96,.005],tile:[0xedeef1,.9,.02],
    wood:[0xfff4ef,.83,.02],velvet:[0xeaeaf4,.96,0],glow:[0xffe1bf]
  };
  const scans={
    pediment:[0xfaf7ee,.13],lancet:[0xdedee1,.072],
    archive:[0xf9f4ec,.086]
  };
  const seen=new Set();
  hall.traverse(o=>{
    const m=o.material;
    if(!m)return;
    if(o.isPoints){m.opacity=.112;return}
    if(!o.isMesh||Array.isArray(m))return;
    const id=m.name;
    // The greenhouse spray shares the lamp shader, but owns its water colour.
    if(id==="glow"&&!m.vertexColors)return;
    const colors=o.geometry.attributes.color;
    if(id==="slate"){colors.array.fill(1);colors.needsUpdate=true}
    // Tie dormers into the copper roof. Keep the coloured glass above
    // the entrance while the wooden leaves pick up the local walnut stain.
    if((id==="stone"&&o.parent.name==="铜脊与穹顶")||id==="wood"){
      const panel=new T.Color(o.parent.parent===hall?0x406d5a:0xa76b44);
      const a=colors.array;
      for(let i=0;i<a.length;i+=3)if(a[i+2]>a[i+1]&&a[i]<.01){
        a[i]=panel.r;a[i+1]=panel.g;a[i+2]=panel.b;
      }
      colors.needsUpdate=true;
    }
    if(seen.has(m))return;
    seen.add(m);
    if(o.isInstancedMesh&&Object.hasOwn(scans,o.name)){
      // The glass, metalwork and stone already have distinct colours in the atlas.
      const [tint,bounce]=scans[o.name];
      m.color.set(tint);m.emissive.setScalar(bounce);m.roughness=.87;m.metalness=.02;
    }else if(Object.hasOwn(finishes,id)){
      const [tint,r,k]=finishes[id];m.color.set(tint);
      if(k===undefined)return;
      m.roughness=r;m.metalness=k;
      m.map=paint(id);
      if(id==="pave")courtyard(m);
      m.needsUpdate=true;
    }
  });
  hall.userData.guildFinish=true;
}
