"use strict";
// Rasterise the *rendered* floor, including its recessed porch and the
// space under furniture. The inset walkable outline would leave a rim of
// hillside along the walls. One single-channel mask per scan, shared by
// every plot with that floor. Test whole texels so shared edges stay shut.
function lusgateFloorMask(T,scene){
  let deck,ceiling;
  scene.traverse(o=>{
    if(!o.isMesh)return;
    if(/decking|flagstones/.test(o.material.name))deck=o.geometry;
    if(/ceiling boards/.test(o.material.name))ceiling=o.geometry;
  });
  deck.computeBoundingBox();ceiling.computeBoundingBox();
  const {min}=deck.boundingBox,span=deck.boundingBox.getSize(new T.Vector3());
  const width=Math.ceil(span.x*40),depth=Math.ceil(span.z*40);
  const data=new Uint8Array(width*depth),pos=deck.getAttribute("position");
  const points=Array.from({length:pos.count},(_,i)=>({
    x:(pos.getX(i)-min.x)*width/span.x,z:(pos.getZ(i)-min.z)*depth/span.z
  }));
  const indices=deck.index.array;
  // Signed edge function enlarged by the projection of a half texel.
  function covers(a,b,x,z,sign){
    const u=b.x-a.x,v=b.z-a.z;
    return sign*(u*(z-a.z)-v*(x-a.x))>=-.5*(Math.abs(u)+Math.abs(v));
  }
  for(let i=0;i<indices.length;i+=3){
    const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]];
    const sign=Math.sign((b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x));
    if(!sign)continue;
    const x0=Math.floor(Math.min(a.x,b.x,c.x)),x1=Math.min(width,Math.ceil(Math.max(a.x,b.x,c.x)));
    const z0=Math.floor(Math.min(a.z,b.z,c.z)),z1=Math.min(depth,Math.ceil(Math.max(a.z,b.z,c.z)));
    for(let j=z0;j<z1;j++)for(let k=x0;k<x1;k++){
      const x=k+.5,z=j+.5;
      if(covers(a,b,x,z,sign)&&covers(b,c,x,z,sign)&&covers(c,a,x,z,sign))data[j*width+k]=255;
    }
  }
  const map=new T.DataTexture(data,width,depth,T.RedFormat);
  map.needsUpdate=true;
  const low=min.y-.015,high=ceiling.boundingBox.max.y+.015;
  const frame=new T.Matrix4().makeScale(1/span.x,1/(high-low),1/span.z)
    .multiply(new T.Matrix4().makeTranslation(-min.x,-low,-min.z));
  return {frame,map};
}

// Link the masked ground in the existing hill pass. Until a furnished
// room is visible, every point maps outside the unit box. Walking up to
// the first doorstep then changes uniforms only, never the program key.
function bindLusgateFloor(T,glbs){
  const roomMap={value:null},roomFrame={value:new T.Matrix4().makeScale(0,0,0).setPosition(2,2,2)};
  // Bind after the street and grass materials have been dressed. Only the
  // two exterior surfaces can intrude. The sill, steps, foundations and
  // building are untouched, including when looking through an open door.
  function maskGround(mat){
    const dress=mat.onBeforeCompile,key=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>key+"/room-floor";
    mat.onBeforeCompile=function(shader,renderer){
      dress.call(this,shader,renderer);
      shader.uniforms.roomFrame=roomFrame;
      shader.uniforms.roomMap=roomMap;
      const varying="varying vec3 roomPoint;\n";
      shader.vertexShader=varying+"uniform mat4 roomFrame;\n"+shader.vertexShader.replace("#include <project_vertex>",`
        #include <project_vertex>
        vec4 groundPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          groundPoint=instanceMatrix*groundPoint;
        #endif
        roomPoint=(roomFrame*(modelMatrix*groundPoint)).xyz;`);
      shader.fragmentShader=varying+"uniform sampler2D roomMap;\n"+shader.fragmentShader.replace("#include <clipping_planes_fragment>",`
        #include <clipping_planes_fragment>
        if(all(lessThanEqual(abs(roomPoint-.5),vec3(.5))) && texture2D(roomMap,roomPoint.xz).r>.5)discard;`);
    };
    mat.needsUpdate=true;
  }
  const materials=new Set();
  for(const key of ["hill","plinth"])glbs[key].scene.traverse(o=>{if(o.isMesh)materials.add(o.material)});
  for(const mat of materials)maskGround(mat);
  return {roomMap,roomFrame};
}

// A first visit also uploads a 3072px bed, a 4096px dresser and the shell.
// Spread this over idle frames of the approach. Do not request any indoor
// assets or upload the hall or another street's furniture on a distant view.
function warmLusgateRoomMaps(glbs,renderer,platform){
  if(!renderer?.initTexture||!platform.idle)return;
  const maps=new Set();
  let chosen=false,pending=false,x=Infinity,z=Infinity;
  return p=>{
    if(pending)return;
    if(!chosen){
      if(Math.hypot(x-p.x,z-p.z)<2)return;
      x=p.x;z=p.z;
      let home,reach=14;
      for(const h of SunWalk.terrain.houses.byId){
        if(!h||h.type==="hall")continue;
        for(const d of h.doors){
          const r=Math.hypot(x-d.x,z-d.z);
          if(r<reach){reach=r;home=h}
        }
      }
      if(!home)return;
      chosen=true;
      const keys=home.pieces.map(q=>q.model).filter(k=>k==="lu-bed"||k==="lu-dresser");
      // Upload the smaller shell maps while the pane program links. Large
      // furniture uploads can otherwise block behind that link on ANGLE.
      for(const key of ["lu-inner-"+home.type,...keys])glbs[key].scene.traverse(o=>{
        if(!o.isMesh)return;
        const m=o.material;
        for(const map of [m.map,m.normalMap,m.roughnessMap])if(map?.image?.width>=512)maps.add(map);
      });
    }
    if(!maps.size)return;
    pending=true;
    // Continuous movement can starve an unbounded requestIdleCallback.
    platform.idle(()=>{
      pending=false;
      const map=maps.values().next().value;
      maps.delete(map);
      renderer.initTexture(map);
    },88,16);
  };
}

// One furnished room is live at a time. The original plot, walls, surveyed
// openings and door leaves all share the scan's coordinate system.
function createLusgateRooms(T,root,region,glbs,leaves,floor=bindLusgateFloor(T,glbs)){
  const {abs,min,max,hypot}=Math;
  const focus=new T.Vector3(0,-10000,0);
  const forms=new Map(),hinges={},fixed={},decor=new T.Group();
  const active=new T.Group();
  active.add(decor);root.add(active);
  const masks=new Map(),{roomMap,roomFrame}=floor;
  function fitFloor(type,shell){
    if(!masks.has(type))masks.set(type,lusgateFloorMask(T,glbs["lu-inner-"+type].scene));
    const {map,frame}=masks.get(type);
    shell.updateWorldMatrix(true,false);
    roomMap.value=map;
    roomFrame.value.copy(shell.matrixWorld).invert().premultiply(frame);
  }
  let house=null,panels=[],last=0;
  for(const type of ["town","terrace"]){
    const source=glbs[type].scene.getObjectByProperty("isMesh",true);
    function leaf(data){
      const geometry=new T.BufferGeometry();
      for(const [key,size] of [["position",3],["normal",3],["uv",2],["tangent",4]])
        if(data[key])geometry.setAttribute(key,new T.Float32BufferAttribute(data[key],size));
      geometry.setIndex(data.index);
      const door=new T.Mesh(geometry,source.material.clone());
      door.position.fromArray(data.pivot);door.receiveShadow=true;
      return door;
    }
    hinges[type]=leaves[type].map(leaf);
    fixed[type]=leaves[type].filter(d=>d.crown).map(d=>leaf(d.crown));
  }
  function cut(mat,type){
    if(forms.has(mat))return;
    forms.set(mat,type);
    const dress=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=>"LusgateDoor-"+type;
    mat.onBeforeCompile=shader=>{
      dress(shader);
      shader.uniforms.doorPlot={value:focus};
      const varying="varying vec3 localFront; varying float onPlot;\n";
      shader.vertexShader=varying+"uniform vec3 doorPlot;\n"+shader.vertexShader.replace("#include <begin_vertex>",[
        "#include <begin_vertex>",
        "vec4 foot=vec4(0.,0.,0.,1.);",
        "#ifdef USE_INSTANCING",
        "foot=instanceMatrix*foot;",
        "#endif",
        "onPlot=1.-step(.045,distance((modelMatrix*foot).xyz,doorPlot));",
        "localFront=position;"
      ].join("\n"));
      const f=n=>n.toFixed(6);
      const cuts=LusgateHomes.plans[type].doors.map(([u,v,y,width,height,rise,cut])=>{
        const lateral="((localFront.x-("+f(u)+"))/"+f(width*.5+.00054)+")";
        const head=f(y+height-rise+.00053)+(rise>0?"+"+f(rise)+"*sqrt(max(0.,1.-"+lateral+"*"+lateral+"))":"");
        return "if(localFront.z>"+f(cut-.018)+" && abs("+lateral+")<=1. && localFront.y>="+f(y-.001)+" && localFront.y<"+head+")discard;";
      });
      shader.fragmentShader=varying+shader.fragmentShader.replace("#include <map_fragment>",
        "if(onPlot>.5){\n"+cuts.join("\n")+"\n}\n#include <map_fragment>");
    };
  }
  function assign(h){
    active.clear();decor.clear();panels=[];
    active.visible=!!h;house=h;
    focus.set(0,-10000,0);
    roomFrame.value.makeScale(0,0,0).setPosition(2,2,2);
    if(!h)return;
    active.position.set(h.x,h.y,h.z);active.rotation.y=h.a;
    if(h.type!=="hall"){
      focus.set(h.x+region.x,h.y+region.base,h.z+region.z);
      const shell=glbs["lu-inner-"+h.type].scene.clone(true);
      shell.scale.set(h.sx,h.sy,h.sz);
      shell.traverse(o=>{if(o.isMesh)o.receiveShadow=true});
      panels=hinges[h.type];
      for(const arch of fixed[h.type])shell.add(arch);
      for(const door of panels){door.rotation.y=0;shell.add(door)}
      active.add(shell);
      fitFloor(h.type,shell);
    }else{
      // The rear wall is angled relative to the hall's front door. Anchor
      // the back of the relief to the stone, clear of the timber braces.
      const relief=glbs["lu-panorama"].scene.clone(true);
      const angle=.484,depth=.069;
      relief.rotation.y=angle;
      relief.position.set(-.625*h.sx+Math.sin(angle)*depth,2.245*h.sy-.61,
        -3.265*h.sz+Math.cos(angle)*depth);
      relief.traverse(o=>{if(o.isMesh)o.receiveShadow=true});
      active.add(relief);
    }
    // Furniture is sized for the player, independently of the shell's scale.
    decor.position.y=h.plan.h*h.sy;
    for(const q of h.pieces){
      const obj=glbs[q.model].scene.clone(true);
      obj.position.set(q.x,0,q.z);obj.rotation.y=q.a;obj.scale.setScalar(q.scale);
      obj.traverse(m=>{if(m.isMesh){m.receiveShadow=true;m.castShadow=true}});
      decor.add(obj);
    }
    active.add(decor);
  }
  function sync(w,seconds,lights,hem){
    const p=w.p;
    const dt=max(0,min(.12,seconds-last));last=seconds;
    // Two doorways may share a corner. Show the reachable door the player
    // selected, even while the approach first steps away from its jamb.
    const target=w.mode==="visit"?w.target?.look:null;
    const h=w.home||target?.home||w.door?.home||SunWalk.terrain.houses.closest(p,3.62)?.home||null;
    if(h!==house)assign(h);
    if(!h)return;
    for(const d of h.doors){
      const panel=panels[d.index];
      if(!panel)continue;
      const distance=hypot(d.x-p.x,d.z-p.z);
      const angle=1.493*(1-SunWalk.clamp((distance-1.25)/.92,0,1));
      panel.rotation.y+=(angle-panel.rotation.y)*(1-Math.exp(-dt*23));
      if(distance<.71)panel.rotation.y=1.493;
    }
    const interior=w.home===h,publicHall=h.type==="hall";
    if(interior)hem.intensity=1.69;
    const a=h.toWorld(0,publicHall?-1.2:-.66);
    lights[0].position.set(a.x,h.level+(publicHall?3.21:min(2.17,1.87*h.sy)),a.z);
    lights[0].color.set(0xffdbab);lights[0].intensity=publicHall?9.6:5.75;
    const b=h.toWorld(publicHall?-.29:-1.24,publicHall?2.72:1.18);
    lights[1].position.set(b.x,h.level+1.85,b.z);
    lights[1].color.set(0xd5e5ff);lights[1].intensity=publicHall?4:2.38;
  }
  return {sync,cut};
}
