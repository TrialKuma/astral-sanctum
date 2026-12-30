"use strict";

// Only decoded sea-hide vertices participate. UVs, bind poses, joint weights
// and the authored index lists stay shared. A region owns no second skeleton.
globalThis.GrandeSeaForms=(()=>{
  const {abs,min,max,sign,sin,cos}=Math;
  const s=(a,b,v)=>{const q=max(0,min(1,(v-a)/(b-a)));return q*q*(3-2*q);};
  const forms={
    stag:["wood","bell","cliff"],crab:["salt","reed","wood","cliff"],
    snail:["reed","tide","cliff"],ray:["kiln","wood","star","port"],
    brute:["star","wood","kiln","port"],keeper:["wood"]
  };
  function profile(site,key){
    if(site.resource||site.skin||site.regionSite||site.wild||!forms[key])return;
    const bank=site.home==="port"&&site.id?.startsWith("cliff-")&&forms[key].includes("cliff")?"cliff":site.home;
    if(forms[key].includes(bank))return bank;
  }
  // Each mask is defined on the original bind surface, never a previous frame.
  function shape(key,bank,x,y,z,paint){
    const u=abs(x),side=sign(x);
    if(key==="stag"){
      // The bases of the two beams leave the brow near z=.85. The last
      // three tines run back along -Z, rigid to the skull in both LODs.
      const upper=max(s(2.35,2.431,y),s(.74,.684,z));
      const run=max(0,.845-z)*s(.29,.39,u),tip=s(.35,-.19,z),high=s(2.39,2.88,y);
      const rack=s(.84,.58,z)*s(.3,.44,u);
      if(bank==="wood"){
        paint(0x527021,upper*rack*.91);
        paint(0xfbe28b,rack*high*.85);
        x+=side*upper*(.56*run+1.18*max(0,u-.465)*rack);
      }else if(bank==="bell"){
        paint(0x974313,upper*rack*.91);
        paint(0xffcb71,rack*tip*.92);
        const arc=.36-Math.sqrt((z-.516)*(z-.516)+.0144);
        x+=side*upper*s(.3,.392,u)*s(.884,.719,z)*(.94*arc-.02*high*rack);
      }else{
        const fork=s(.72,.31,z),crown=s(2.38,2.82,y),mask=upper*rack;
        paint(0x295478,mask*.91);
        paint(0x85d4e4,mask*max(crown,tip)*.95);
        paint(0xe6f7e9,mask*s(2.70,2.87,y)*.94);
        x+=side*upper*s(.3,.44,u)*s(.86,.48,z)*(1.02*(y-2.51)-.075*fork);
        z-=.57*max(0,.53-z)*s(.65,.10,z)*s(.32,.47,u);
      }
    }else if(key==="crab"){
      // Shell only. Keep both leg seams, eye rims and the ventral plate fixed.
      const tail=s(.39,-.58,z),front=s(.32,-.07,z);
      const shell=front*s(.86,.29,u)*s(.67,1.1,y),mantle=tail*shell;
      const plate=s(.50,.10,z)*s(.91,.55,u)*s(.8,1.08,y);
      if(bank==="salt"){
        const shelf=mantle*(.56+.19*u-.68*(y-1));
        // Lines of salt follow the receding waterline on the terrace.
        const level=z+.66*u*u+.13*u;
        paint(0x983020,plate*.79);
        paint(0xffb46a,plate*s(.16,-.18,level));
        paint(0xfff7df,plate*max(s(-.24,-.37,level),s(.09,.034,abs(level-.045))));
        paint(0xac341e,plate*s(.065,.014,abs(level+.20))*.87);
        x*=1+.62*mantle;
        y+=shelf;
        z-=.35*mantle;
      }else if(bank==="reed"){
        const fold=s(.14,-1.06,z),bow=tail*front*s(.46,1.09,y)*s(.61,.018,u);
        const vein=plate*s(.12,.016,u)*s(.21,-.27,z),leaf=z+.97*u;
        paint(0x254728,plate*.95);
        paint(0xa1ad2f,.85*plate*s(.55,-.59,leaf));
        paint(0x37551b,plate*s(.13,.05,abs(leaf-.13)));
        paint(0xffe686,.95*vein);
        x*=1-.14*mantle;
        y+=bow*(.04+.575*fold);
        z-=bow*(.22+.435*fold);
      }else if(bank==="wood"){
        const lobe=s(.0,.33,u),petal=tail*front*s(.9,.36,u)*s(.7,1.05,y)*lobe;
        const seam=s(.24,.025,u);
        paint(0x05372a,plate*.98);
        paint(0x77b03d,plate*s(.09,.48,u)*s(.24,-.30,z));
        paint(0xdfdf75,plate*s(.09,.013,abs(u+.42*z-.16))*s(.25,-.14,z));
        x*=1+.45*mantle;
        y+=petal*(.28+.64*u)-.03*seam*shell;
        z-=.26*petal;
      }else{
        // A symmetric shelf with three worn teeth along the trailing edge.
        const stone=tail*front*s(.9,.4,u)*s(.72,1.135,y);
        const ridge=cos(14.8*u),layer=z+.3*u*u-.044*ridge;
        paint(0x16334d,.93*plate);
        paint(0x4491a9,plate*s(.15,-.56,layer));
        paint(0xb4edfa,plate*max(s(-.52,-.71,layer),s(.115,.025,abs(layer+.27))));
        paint(0x4f8ba7,plate*s(.075,.018,abs(layer-.06)));
        x*=1+.94*stone;
        y+=stone*(.27+.32*u+.14*ridge-.06*(y-1));
        z-=stone*(.12+.04*ridge);
      }
    }else if(key==="snail"){
      // Keep the head, shell lip and the entire creeping foot in place.
      const height=s(.87,1.86,y),root=s(.48,1.46,y)*s(.39,-.25,z);
      const lift=max(height,root);
      if(bank==="reed"){
        // Tall, closed reed bud with two overlapping bracts.
        const seam=y-.70*z,tip=s(1.23,2.34,seam),d=x+.08*tip;
        paint(0x296431,lift*.9);
        paint(0xd6a323,lift*s(1.05,1.70,y-.91*abs(d)));
        paint(0xffed90,lift*max(s(.078,.018,abs(d)),s(.11,.02,abs(y-.94*abs(d)-1.49))));
        x=d*(1+.05*lift-.76*tip);
        y+=.26*height;
        z-=.44*tip;
      }else if(bank==="tide"){
        // A broad fan shell with three ridges along the rim.
        const rim=s(.8,1.51,y);
        paint(0x0f4892,lift*.78);
        paint(0x49ded1,rim*s(.15,.60,u)*.84);
        paint(0xdffff7,rim*s(1.72,1.83,y+.32*u)*.83);
        const wave=cos(15.5*x);
        paint(0x044878,.42*rim*(.5-.5*wave));
        x*=1+.76*lift;
        y+=rim*(.19*s(.04,.52,u)-.035+.06*wave);
        z+=lift*(.17-.23*(z+.35));
      }else{
        // Stacked slate lips follow the grain of the shell.
        const ridge=y-.57*z,tip=s(1.25,2.17,ridge),ledge=cos((ridge-1.32)*10.2);
        paint(0x1b3658,.92*lift);
        paint(0x6699b6,lift*s(-.41,.64,ledge));
        paint(0xf5fcff,lift*max(s(.46,.94,ledge)*s(1.00,1.97,ridge),s(2.01,2.23,ridge)));
        x=(x+.082*tip)*(1+lift*(.345+.139*ledge)-.16*tip);
        y+=.245*height;
        z+=lift*(-.06-.14*(z+.32));
      }
    }else if(key==="ray"){
      // Only the pectoral fins lie outside the original half-metre body.
      const t=s(.50,1.26,u),span=max(0,u-.50),fin=s(.61,1.90,u);
      const rim=s(.72,1.12,u)*s(.29,.49,z+.53*max(0,u-1.32));
      if(bank==="kiln"){
        const flow=t*s(.19,-.07,z+.25*max(0,u-1.31));
        paint(0xb22512,.87*t);paint(0xff8b19,.96*flow);paint(0xffdc65,.84*rim);
        x+=side*.075*fin;
        z+=s(.50,2.22,u)*(1.30*(z-.22)-.18)+1.71*s(.63,2.25,u);
        y+=.25*fin;
      }else if(bank==="wood"){
        paint(0x438524,.86*t);paint(0xe5bf48,.90*rim);
        x+=side*(-.29*fin+.45*t*(z-.1));
        z-=.94*fin;
      }else if(bank==="star"){
        paint(0x6724c4,.89*t);paint(0xe7dcff,.94*rim);
        x+=side*(-.43*fin-.48*t*(z-.12));
        z+=1.43*s(.65,2.17,u);
      }else{
        const wave=sin(span*4.1+1.15)*s(.5,.99,u);
        paint(0x016a97,.91*t);paint(0xd3fffb,.93*rim);
        x+=side*.025*fin;
        z+=.155*wave+.56*fin-.26*t*(z-.16);
        y+=.235*t-.115*wave+.08*fin;
      }
    }else if(key==="keeper"){
      const cap=s(1.44,2.08,y)*s(.75,1.34,u);
      const leaf=s(1.44,2.35,y)*s(.75,1.33,u);
      paint(0x1d7651,cap*.97);paint(0xd9d556,leaf*s(1.17,1.35,u)*.9);
      x+=side*.21*cap;
      y+=leaf*.60;z-=.25*leaf;
    }
    return [x,y,z];
  }

  // Pigment is premultiplied. Retain painted luminance, rank livery, AO
  // and the existing hit feedback. Never patch a shared base material.
  function finish(material){
    const compile=material.onBeforeCompile,cache=material.customProgramCacheKey;
    material.customProgramCacheKey=()=>cache()+(material.map?"-sea-dye":"");
    material.onBeforeCompile=(program,renderer)=>{
      compile.call(material,program,renderer);
      if(!material.map)return;
      const varying="varying vec4 shoreDye;\n";
      program.vertexShader=varying+"attribute vec4 tidePigment;\n"+program.vertexShader.replace(
        "#include <begin_vertex>","#include <begin_vertex>\nshoreDye=tidePigment;");
      program.fragmentShader=varying+program.fragmentShader.replace("diffuseColor.rgb*=paint;",
        "float pigmentLight=.46+1.45*dot(paint,vec3(.26,.58,.16));\n"+
        "paint=paint*(1.-shoreDye.a)+shoreDye.rgb*pigmentLight;\ndiffuseColor.rgb*=paint;");
    };
  }
  const byMesh=new WeakMap(),byPosition=new WeakMap(),colors=new Map();
  function variant(T,source,key,bank){
    let group=byMesh.get(source);
    if(!group)byMesh.set(source,group=new Map());
    if(group.has(bank))return group.get(bank);
    const g=new T.BufferGeometry();
    for(const [name,attr] of Object.entries(source.attributes))g.setAttribute(name,attr);
    // The main view may already have appended a private shadow index tail.
    const n=min(source.index.count,source.drawRange.count);
    g.setIndex(new T.BufferAttribute(source.index.array.subarray(0,n),1));
    // Classic near/far lists share the same vertex buffer. The web tier
    // streams a compact prefix instead, with its own position attribute.
    const base=source.attributes.position;
    let surfaces=byPosition.get(base);
    if(!surfaces)byPosition.set(base,surfaces=new Map());
    if(surfaces.has(bank)){
      const shared=surfaces.get(bank);
      for(const name of ["position","normal","tidePigment"])g.setAttribute(name,shared.attributes[name]);
      g.boundingSphere=shared.boundingSphere;
      group.set(bank,g);return g;
    }
    const p=base.clone(),pigment=new Uint8Array(p.count*4);
    g.setAttribute("position",p);g.deleteAttribute("normal");
    let offset;
    function paint(hex,f){
      if(f<=0)return;
      let color=colors.get(hex);
      if(!color)colors.set(hex,color=new T.Color(hex).toArray());
      for(let j=0;j<4;j++)pigment[offset+j]=Math.round(pigment[offset+j]*(1-f)+255*f*(j===3?1:color[j]));
    }
    for(let i=0;i<p.count;i++){
      offset=i*4;
      const joint=source.attributes.skinIndex.getX(i);
      if(((key==="crab"||key==="snail")&&joint!==1)||(key==="stag"&&joint!==3))continue;
      const [x,y,z]=shape(key,bank,p.getX(i),p.getY(i),p.getZ(i),paint);
      p.setXYZ(i,x,y,z);
    }
    g.setAttribute("tidePigment",new T.BufferAttribute(pigment,4,true));
    g.computeVertexNormals();g.computeBoundingSphere();
    surfaces.set(bank,g);
    group.set(bank,g);return g;
  }
  // Web catalog bounds describe the original shell. Preserve the idle
  // allowance above the tallest regional back, including the cliff ledge.
  const shellRise=site=>site.kind==="brute" ? (profile(site,"brute")==="star" ? 1.23 : 0) : profile(site,"crab") ? .56 : 0;
  // The overhead rail also has to clear the rearward projection of a
  // crest. Keep it stable as the creature turns or recoils.
  const clearance={
    stag:{wood:.22,bell:.13,cliff:.46},
    crab:{salt:.65,reed:.93,wood:.54,cliff:.39},
    snail:{reed:.89,tide:.19,cliff:.49},
    ray:{kiln:.44,wood:.58,star:.42,port:.44},
    brute:{star:1.24},keeper:{wood:.31}
  };
  // One shared, camera-facing light stamp. This is never a shadow caster.
  const starLights=new WeakMap();
  function attachStarHalo(T,mesh){
    let material=starLights.get(T);
    if(!material){
      const w=256,h=96,rgba=new Uint8Array(w*h*4);
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const x=abs(i+.5-128),y=j+.5-48,dy=abs(y-19);
        const r=Math.hypot(x/106,y/19),edge=abs(r-1);
        const d=edge*max(19,r/max(.001,Math.hypot(x/(106*106),y/(19*19))));
        const ring=s(3.25,1.15,d),light=s(10,0,d);
        // Four concave rays on the upper arc. A single knot of light
        // occupies the centre line so it never implies a facing direction.
        const flare=s(1.13,.89,Math.sqrt(x/16)+Math.sqrt(dy/22));
        const core=s(7.5,2,Math.hypot(x,dy));
        const aura=s(21,0,Math.hypot(x,dy));
        const hot=max(core,flare,ring*(.42+.46*s(19,-17,y)));
        const a=max(ring*.97,core,flare,light*light*.45,aura*aura*.64);
        const n=4*(i+j*w);
        rgba[n]=255;rgba[n+1]=150+102*hot;rgba[n+2]=31+163*hot;rgba[n+3]=255*a;
      }
      const map=new T.DataTexture(rgba,w,h);
      map.colorSpace=T.SRGBColorSpace;
      map.generateMipmaps=true;map.minFilter=T.LinearMipmapLinearFilter;
      map.magFilter=T.LinearFilter;map.needsUpdate=true;
      material=new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false});
      starLights.set(T,material);
    }
    const star=new T.Sprite(material);
    star.name="逆星台·悬星环";
    star.castShadow=star.receiveShadow=false;
    star.scale.set(1.54,.5775,1);
    star.position.set(0,3.48,0);
    mesh.add(star);
    return (m,t)=>{
      star.visible=!m.dead;
      star.position.y=3.48+.026*sin(2.18*t+(m.phase||0));
    };
  }
  function pinLift(site){
    const key=site.isBoss?site.type:site.kind;
    return clearance[key]?.[profile(site,key)]||0;
  }
  return {shellRise,pinLift,bind(T,mesh,key,site){
    const bank=profile(site,key);
    if(key==="brute"&&!site.resource&&!site.skin&&!site.regionSite&&!site.wild){
      const halo=T&&bank==="star"?attachStarHalo(T,mesh):null;
      if(T&&globalThis.GrandeBruteGear)return GrandeBruteGear.bind(T,mesh,bank||"bell",halo);
      if(!halo)return;
      const original=source=>source;
      original.tickHalo=halo;
      return original;
    }
    if(!bank)return;
    finish(mesh.material);
    return source=>variant(T,source,key,bank);
  }};
})();
