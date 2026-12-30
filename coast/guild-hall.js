"use strict";

// The charter hall is a single nave and two recessed wings. Architectural
// dimensions below are in metres. Only the scanned street door uses kit units.
globalThis.GuildHall=(()=>{
  const W=13.21,D=5.99,A=4.56,H=12.4,Y=10.35;
  const columns=[-5.71,-1.16,3.17];
  function register(lot,gate,add){
    const {x,z,w,d,y,yaw,h}=lot;
    const k=d/5.52,jamb=1.34,head=2.92;
    const ground=GrandeCity.height(x,z+d*.5);
    const base=lot.foundation?.level??ground+.086,sy=(y+gate.h-base)*.755/head;
    const boxes=[[0,-3.95,6.96,1.36,0,1.26],[0,-5.74,6.1,.52,0,2.62],
      [-8.83,-4.98,5.71,.92,0,3.82],[8.83,-5.51,5.79,.83,0,3.12],
      [8.85,-1.23,4.19,2.26,0,1.17],[-8.85,.08,3.8,1.12,0,1.06]];
    for(const side of [-1,1]){
      boxes.push([side*9,4.88,9.26,3.04,0,H],
        [side*12.78,-1.22,.86,3.8,0,3.5],
        [side*8.83,2.83,4.12,.93,0,1.12]);
      for(const v of columns)boxes.push([side*A,v,1.1,1.1,0,Y]);
    }
    const layout={name:"八芒星委托大厅",lights:[],
      blocks:boxes.map(([u,v,b,l,r,t])=>[u/k,v/k,b/k,l/k,r,t/sy])};
    const spec={w:w*.5/k,d:2.76,iw:W/k,id:D/k,jamb,hinge:2.66,steps:!!lot.foundation,
      floor:0,height:H/sy,apron:2.76+(lot.foundation?.run??.56)/k,u:0,single:false};
    const face={id:gate.id,x,z,lo:(y-base)/sy,hi:(y+gate.h-base)/sy,left:-gate.w*.5/k,right:gate.w*.5/k,head};
    const roofline={x:x+Grande.guildX,z,w:w*.5,d:d*.5,base:y,sy:h*1.061/7.5};
    add(lot.row,{region:"guild",hall:true,x:x+Grande.guildX,z,base,yaw,k,sy,spec,
      south:3,variant:0,foundation:lot.foundation,face,roofline,layout});
  }

  // This room has its own illumination. It follows the world position of
  // the hall but does not change the outdoor light rig or its shadow map.
  // Per vertex _FINISH packs gain, surface gloss, metallic and emission.
  function finish(T,paint,full){
    paint.map.anisotropy=full?8:4;
    const mat=new T.MeshBasicMaterial({
      map:paint.map,aoMap:paint.aoMap||null,side:T.DoubleSide,vertexColors:true
    });
    mat.customProgramCacheKey=()=>"charter-hall-1";
    mat.onBeforeCompile=shader=>{
      const pairs="varying vec3 hallP, hallN, hallV; varying vec4 hallSurface;\n";
      shader.vertexShader=pairs+"attribute vec4 _finish;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        hallP=position;
        hallN=normal;
        hallSurface=_finish;
        hallV=(cameraPosition-(modelMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix);
      `);
      shader.fragmentShader=pairs+`
        float lamplight(vec3 p,vec3 n,vec3 source){
          vec3 d=source-p;
          float r2=dot(d,d);
          float a=max(0.,1.-r2*.116);
          return a*a*(.25+.75*max(0.,dot(n,d)*inversesqrt(r2+.001)))/(.48+r2);
        }
      `+shader.fragmentShader.replace("#include <opaque_fragment>",`
        vec3 p=hallP, n=normalize(hallN), V=normalize(hallV);
        if(!gl_FrontFacing)n=-n;
        vec3 L=normalize(vec3(.53,.78,.46));
        float key=max(0.,dot(n,L));
        float sky=.5+.5*n.y;
        float aisle=1.-smoothstep(2.8,6.2,abs(p.x));
        vec3 wash=vec3(.64,.63,.65)+vec3(.20,.22,.28)*sky+
          vec3(.31,.24,.15)*key+vec3(.14,.115,.092)*aisle;
        wash*=1.-.26*smoothstep(7.4,12.5,p.y);
        // Two pairs of lamps per side and one at each end of the counter.
        vec3 sideP=vec3(abs(p.x),p.y,p.z),sideN=vec3(sign(p.x)*n.x,n.y,n.z);
        float warm=lamplight(sideP,sideN,vec3(3.,1.56,-3.77));
        vec3 desk=p.x<0.?vec3(1.48,1.28,.06):vec3(1.82,1.31,-1.97);
        vec3 localP=vec3(abs(sideP.x-8.85),p.y,p.z);
        warm+=lamplight(localP,vec3(sign(sideP.x-8.85)*sideN.x,n.y,n.z),desk);
        warm+=lamplight(sideP,sideN,vec3(12.68,1.46,-1.22+sign(p.x)*1.14));
        wash+=vec3(1.46,.72,.21)*warm;
        // Soft window light across the limestone. Projecting in hall space
        // keeps it in place through orbit, cutaway and door transitions.
        vec2 q=p.xz-vec2(.43,.22)*p.y;
        float windowBand=1.-smoothstep(.52,1.78,abs(mod(q.x-.48*q.y+2.28,4.56)-2.28));
        wash+=vec3(.058,.132,.15)*windowBand*max(n.y,0.)*(1.-smoothstep(.3,3.,p.y));
        float shine=hallSurface.y,metal=hallSurface.z,lit=hallSurface.w;
        float glint=pow(max(0.,dot(n,normalize(L+V))),8.+shine*38.);
        float rim=pow(1.-max(0.,dot(n,V)),3.);
        float spec=(glint*.34+rim*.089)*shine;
        vec3 gold=mix(vec3(1.,.91,.77),vec3(1.,.62,.23),metal);
        outgoingLight*=1.+2.*hallSurface.x;
        outgoingLight=outgoingLight*mix(wash,vec3(1.24,1.19,1.15),lit)+gold*spec;
        #include <opaque_fragment>
      `);
    };
    return mat;
  }
  // Axes are local to the shell, +Z at the gate. Keep the walls facing
  // the visitor, hide only the bays in front of the camera and the ceiling.
  function obstructs(name,dx,dz,u){
    const side=name.endsWith("L")?-1:1;
    if(name==="Ceiling"||name==="Pendant")return true;
    if(name.startsWith("North")||name==="Seal")return dz<-.17;
    if(name.startsWith("South")||name==="Portal")return dz>.17;
    if(name.startsWith("End"))return dx*side>.17;
    if(name.startsWith("Entry"))return dx*side>.17||dz>.17;
    if(name.startsWith("Arcade"))return (side*dx>.25&&side*u<A+.3)||
      (side*dx<-.25&&side*u>A-.3)||(Math.abs(u-side*A)<1.6&&Math.abs(dz)>.45);
    return false;
  }
  function makeRoom(T,glb,full){
    const group=glb.scene,materials=new Map(),parts=[];
    group.visible=false;
    group.traverse(o=>{
      if(!o.isMesh)return;
      if(!o.geometry.hasAttribute("_finish")||!o.material?.map)throw Error("工会大厅缺少材质 "+o.name);
      if(!materials.has(o.material))materials.set(o.material,finish(T,o.material,full));
      o.material=materials.get(o.material);
      parts.push(o);
    });
    function place(a,cut,dx,dz,p){
      group.name="联合工会内厅 · "+a.layout.name;
      group.position.set(a.x,a.base,a.z);
      group.rotation.y=a.yaw;
      group.visible=true;
      const u=(p.x-a.x)*a.c-(p.z-a.z)*a.s;
      for(const mesh of parts)mesh.visible=!cut||!obstructs(mesh.name,dx,dz,u);
    }
    return {group,place};
  }
  return {register,makeRoom};
})();