"use strict";

// The campaign chart projects the same 261:390 slope as its
// pre-rendered reliefs. Bake their visible footprints together with the
// actual foreshore triangles. The camera can then move without moving the ink.
globalThis.CoastAtlasWash=(()=>{
  const stampVertex=`
    varying vec2 paperUV;
    varying float height;
    varying float approach;
    uniform vec4 sheet;
    void main(){
      vec3 p=(modelMatrix*vec4(position,1.)).xyz;
      vec2 chart=vec2(p.x,p.z-p.y*(261./390.));
      gl_Position=vec4((chart-sheet.xy)/sheet.zw*2.-1.,0.,1.);
      paperUV=uv;
      height=p.y;
      // The atlas reliefs already grade their border vertices where
      // terrain from the approaching side rises through the printed mesh.
      // At these vertices the visible bank wins over the hidden print.
      approach=0.;
      #ifdef USE_COLOR
        approach=smoothstep(.14,.29,color.g-1.);
      #endif
    }`;
  const stampFragment=`
    varying vec2 paperUV;
    varying float height;
    varying float approach;
    uniform vec3 pigment;
    uniform sampler2D relief;
    uniform bool printed;
    uniform bool lane;
    void main(){
      if(height< -1.49)discard;
      vec3 ink=pigment;
      if(printed){
        vec4 art=texture2D(relief,paperUV);
        if(art.a<.16)discard;
        // Retain the pale limestone roads crossing the blue hill town.
        // The relief is sRGB and the sampler returns linear light.
        if(ink.g>.5)ink.r=.14*smoothstep(.395,.63,art.r);
        else ink=mix(ink,vec3(0.,0.,1.),approach);
      }
      if(lane)ink.rg=vec2(1.-smoothstep(.9,1.6,abs(paperUV.x)));
      gl_FragColor=vec4(ink,1.);
    }`;
  const washVertex=`
    varying vec2 point;
    void main(){
      vec4 p=modelMatrix*vec4(position,1.);
      point=p.xz;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`;
  const washFragment=`
    varying vec2 point;
    uniform sampler2D shore;
    uniform vec4 sheet;
    uniform float cell;
    uniform vec3 horizon;
    uniform vec4 landing;
    uniform float radius;
    uniform float equator;
    uniform vec2 northGate;
    float hash(vec2 p){
      vec3 t=fract(p.xyx*vec3(.1031,.1030,.0973));
      t+=dot(t,t.yzx+33.33);
      return fract((t.x+t.y)*t.z);
    }
    float grain(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
                 mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
    }
    // Mipmap averages measure what is on each side of the shore. Their
    // radii are in world metres, independent of DPI, zoom and pointer motion.
    vec4 sampleLand(vec2 p,float metres){
      // Red and green normally describe distant districts. A wagon track
      // marks both channels, so subtract their shared part before mixing.
      vec4 ink=textureLod(shore,(p-sheet.xy)/sheet.zw,log2(metres/cell));
      ink.rg-=min(ink.r,ink.g);
      return ink;
    }
    void main(){
      // At the four pan limits the camera can see past the last water
      // triangles. Let the waves subside into the chart's own clear colour.
      vec2 farSea=max(max(sheet.xy-point,point-sheet.xy-sheet.zw)+62.,0.);
      if(dot(farSea,farSea)>0.){
        float haze=smoothstep(0.,224.,length(farSea)*(.81+.45*grain(point/128.)));
        gl_FragColor=vec4(horizon,haze);
        return;
      }
      vec4 wide=sampleLand(point,71.);
      if(wide.a<.001)discard;
      float cloud=grain(point/38.),stain=grain(point/14.),fibre=grain(point/3.6);
      vec2 drift=(vec2(cloud,stain)-.5)*21.+(fibre-.5)*3.;
      vec4 med=sampleLand(point+drift,29.);
      vec4 small=sampleLand(point+drift*.14,8.);
      vec4 contact=sampleLand(point,14.);
      vec4 moss=wide*.23+med*.36+small*.41;
      float tide=clamp(moss.a+.19*(cloud-.5)+.09*(fibre-.5),0.,1.);
      float wet=1.-smoothstep(.46,.96,tide);
      float shoreward=smoothstep(.01,.46,tide);
      vec3 land=moss.rgb/max(.001,moss.a);
      float bay=4.*wide.b*(wide.a-wide.b);
      float verge=4.*med.b*(med.a-med.b);
      // The strongest tint follows the two banks where they actually
      // touch. Across the rest of the apron let trees and land show through.
      float rim=4.*small.b*(small.a-small.b);
      float meeting=max(.47*bay,max(.58*verge,.80*rim));
      float haze=shoreward*wet;
      // The northern port and the college are more than two mip
      // footprints apart on the Z axis, so they can share red.
      float north=1.-smoothstep(equator-64.,equator+64.,point.y);
      float damp=.29*(cloud-.5)+.16*(stain-.5)+.07*(fibre-.5);
      vec2 relief=mix(wide.rg,med.rg,.29);
      vec2 mist=smoothstep(vec2(.018),vec2(.40),relief+damp*.55)*
                (1.-smoothstep(vec2(.58,.46),vec2(.975,.875),relief+damp));
      mist*=smoothstep(vec2(.004),vec2(.065),wide.rg);
      // The painted crystal ridges have a hard alpha cut. Cover the
      // cut itself, then let the colour thin irregularly over both sides.
      float fringe=4.*contact.r*(1.-contact.r);
      float violet=smoothstep(.01,.33,relief.r+damp*.54)*
        (1.-smoothstep(.65,.985,relief.r+damp*.78))*smoothstep(.003,.065,wide.r);
      // Keep the outer mist on open ground. On the built side it should
      // fall off faster so the last row of roofs remains legible.
      float inland=smoothstep(.55,.955,contact.r);
      float edge=max(.955*violet*(1.-.86*inland),.996*smoothstep(.06,.895,fringe));
      // A bank can meet a relief inside the same pixel. Restrict the
      // additional feathering to a dry intersection, clear of tidal cuts.
      float solid=smoothstep(.63,.945,contact.a);
      vec2 joint=smoothstep(vec2(.028),vec2(.58),4.*contact.rg*contact.b)*solid;
      float northern=max(.56*mist.r,.89*joint.r);
      float slope=max(.56*mist.g,.87*joint.g);
      float coast=max(mix(edge,northern,north),slope);
      if(haze+meeting+coast<.002)discard;
      vec3 soil=mix(vec3(.544,.486,.307),vec3(.493,.479,.306),land.b);
      vec3 college=mix(vec3(.487,.414,.435),vec3(.396,.302,.477),smoothstep(.0,.78,relief.r+damp*.54));
      vec3 harbour=mix(vec3(.404,.455,.365),vec3(.212,.338,.407),smoothstep(.0,.68,relief.r+damp*.24));
      vec3 hills=mix(vec3(.361,.426,.382),vec3(.300,.386,.475),smoothstep(.0,.66,relief.g+damp*.54));
      soil=mix(soil,mix(college,harbour,north),smoothstep(.012,.275,wide.r+damp*.23)*smoothstep(.0,.04,wide.r));
      soil=mix(soil,hills,smoothstep(.012,.24,wide.g+damp*.21)*smoothstep(.0,.04,wide.g));
      vec3 water=mix(vec3(.137,.392,.467),vec3(.292,.51,.50),shoreward);
      // A printed crest can miss the adjoining 3D slope by a texel in
      // this oblique projection. Feather just those slivers, leaving real
      // inlets and the open coast free of pigment from the town.
      vec4 pixel=textureLod(shore,(point-sheet.xy)/sheet.zw,0.);
      float overlap=smoothstep(.12,.30,min(wide.g,wide.b))*smoothstep(.74,.92,wide.a);
      float join=overlap*(1.-smoothstep(.36,1.,pixel.a));
      vec3 colour=mix(water,soil,max(join,smoothstep(.2,.82,tide)));
      float nap=grain(point*.82);
      colour+=(cloud*.36+stain*.28+fibre*.22+nap*.14-.5)*vec3(.247,.232,.187);
      // Only glaze real dry ground. Narrow inlets still show the water
      // between them, even when both banks fall within the same mip cell.
      float dry=smoothstep(.12,.86,pixel.a);
      float collegeRim=(1.-north)*smoothstep(.012,.22,wide.r);
      float dampLand=mix(.24+.76*dry,1.,collegeRim);
      float amount=max(.64*haze,max(meeting,coast)*dampLand);
      amount*=smoothstep(.001,.11,wide.a);
      vec2 path=pixel.rg;
      float protect=smoothstep(.04,.7,min(path.x,path.y));
      protect=max(protect,.90*smoothstep(.015,.135,path.x)*smoothstep(.59,.95,path.y));
      float alpha=max(.94*join,amount*(1.-.9*protect));
      // Glaze only the surveyed road at the end of the northern approach.
      // The path mask leaves the timber spans and the inlet untouched.
      if(north>.5&&protect>.0){
        vec2 delta=point-northGate;
        float lane=smoothstep(.26,.84,min(path.x,path.y));
        float wear=lane*(1.-smoothstep(17.,39.,length(delta)));
        vec3 clay=mix(vec3(.47,.539,.55),vec3(.682,.545,.396),smoothstep(-9.,39.,delta.y));
        float glaze=.57*wear;
        alpha=mix(alpha,1.,glaze);
        colour=mix(colour,clay+(nap-.5)*.076,glaze/max(.001,alpha));
      }
      // The baked paving ends at the survey boundary. Keep its last run
      // visible through the mist and tint it toward the adjoining dirt road.
      if(north<.5&&wide.r>.02&&radius>0.){
        vec2 run=landing.zw-landing.xy,d=point-landing.zw;
        float t=dot(d,run)/max(.1,dot(run,run));
        float lane=1.-smoothstep(.52*radius,radius+.35,length(d-t*run)+.4*(fibre-.5));
        float wear=lane*smoothstep(-1.,-.56,t)*(1.-smoothstep(.015,.26,t));
        float glaze=.81*wear*smoothstep(-.64,-.07,t);
        vec3 clay=mix(vec3(.54,.424,.56),vec3(.68,.56,.534),smoothstep(-.58,.145,t));
        alpha=mix(alpha*(1.-wear*.9),1.,glaze);
        colour=mix(colour,clay+(fibre-.5)*.045,glaze/max(.001,alpha));
      }
      gl_FragColor=vec4(colour,alpha);
    }`;

  function create({T,scene,renderer,chart,models,background,detail,idle,redraw}){
    // A single lazy, map-only target. Its alpha is dry coverage. The other
    // channels retain the three printed districts and the adjoining hills.
    const {bounds}=chart,pad=100,cell=detail==="light"?2.8:1.8;
    const roads=new Set(),landing=new T.Vector4();
    const college=chart.byId.get("plorant"),port=chart.byId.get("north-ebisdo");
    const equator=college&&port?(college.z-college.rz+port.z+port.rz)*.5:0;
    const northGate=new T.Vector2();
    const dock=chart.bridges.find(b=>b.to==="north-ebisdo")?.b;
    if(dock)northGate.set(dock[0],dock[1]-chart.floor(...dock)*261/390);
    const road=chart.bridges.find(b=>b.to==="plorant"&&b.banks);
    const lane=road&&chart.approach?.(chart.byId.get(road.to),road.b).slice(-2);
    if(lane?.length===2)landing.fromArray(lane.flatMap(([x,z])=>[x,z-chart.floor(x,z)*261/390]));
    for(const {name} of [...chart.bridges,...chart.piers]){
      roads.add(name);roads.add(name+" / boards");roads.add(name+" / masonry");
    }
    const sheet=new T.Vector4(bounds.minX-pad,bounds.minZ-pad,
      bounds.maxX-bounds.minX+pad*2,bounds.maxZ-bounds.minZ+pad*2);
    const target=new T.WebGLRenderTarget(Math.ceil(sheet.z/cell),Math.ceil(sheet.w/cell),{
      minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,depthBuffer:false
    });
    const material=new T.ShaderMaterial({
      uniforms:{sheet:{value:sheet},cell:{value:cell},shore:{value:target.texture},
        landing:{value:landing},radius:{value:lane?.length===2?road.width/2:0},
        equator:{value:equator},northGate:{value:northGate},
        horizon:{value:background.clone().convertLinearToSRGB()}},
      vertexShader:washVertex,fragmentShader:washFragment,
      transparent:true,depthWrite:false,depthTest:false,toneMapped:false
    });
    const layer=new T.Mesh(new T.PlaneGeometry(sheet.z+960,sheet.w+960),material);
    layer.rotation.x=-Math.PI/2;
    layer.position.set(sheet.x+sheet.z/2,0,sheet.y+sheet.w/2);
    layer.name="海陆图 · 岸色";layer.renderOrder=13;layer.visible=false;
    scene.add(layer);

    function bake(){
      // Borrow only the terrain buffers. Neither the game materials nor
      // the GPU buffers of the source tiles are changed or disposed here.
      const plates=new T.Scene(),brushes=new Map();
      function stamp(mesh,id,order,relief){
        let brush=brushes.get(id);
        if(!brush){
          const pigment=new T.Vector3(+(id==="plorant"||id==="north-ebisdo"||id==="trail"),
            +(id==="lusgate"||id==="trail"),+(id==="foothills"||id==="lane"));
          brush=new T.ShaderMaterial({
            uniforms:{sheet:{value:sheet},pigment:{value:pigment},
              printed:{value:!!relief},relief:{value:relief||null},
              lane:{value:id==="lane"||id==="foothills"}},
            vertexShader:stampVertex,fragmentShader:stampFragment,
            vertexColors:!!relief&&!!mesh.geometry.attributes.color,
            blending:T.NoBlending,side:T.DoubleSide,depthTest:false,depthWrite:false
          });
          brushes.set(id,brush);
        }
        mesh.updateWorldMatrix(true,false);
        const plate=new T.Mesh(mesh.geometry,brush);
        plate.matrixAutoUpdate=false;plate.matrix.copy(mesh.matrixWorld);
        plate.frustumCulled=false;plate.renderOrder=order;
        plates.add(plate);
      }
      scene.traverse(o=>{
        if(!o.isMesh)return;
        if(o.geometry.attributes.poolBank||o.userData.guildOverview)stamp(o,"ground",0);
        else if(o.name.endsWith(" / foothills"))stamp(o,"foothills",1);
        else if(o.name.endsWith(" / paths"))stamp(o,"trail",3);
        else if(roads.has(o.name))stamp(o,"lane",3);
      });
      for(const [id,model] of models)model.traverse(o=>{
        if(o.isMesh&&o.material.map)stamp(o,id,2,o.material.map);
      });
      const previous=renderer.getRenderTarget(),alpha=renderer.getClearAlpha();
      const bg=renderer.getClearColor(new T.Color());
      try{
        renderer.setRenderTarget(target);renderer.setClearColor(0,0);
        renderer.render(plates,new T.OrthographicCamera());
      }finally{
        renderer.setRenderTarget(previous);renderer.setClearColor(bg,alpha);
        for(const brush of brushes.values())brush.dispose();
      }
    }
    let dirty=true,queued=false,active=false;
    function draw(){
      queued=false;
      if(!active||!dirty)return;
      bake();dirty=false;layer.visible=true;
      redraw();
    }
    function touch(){
      dirty=true;
      if(active&&!queued){
        queued=true;
        idle(draw);
      }
    }
    // The guild field and southern islands may arrive independently after
    // the first region chart. Invalidate only on the terrain's first mount.
    scene.addEventListener("atlas-terrain",touch);
    renderer.domElement.addEventListener("webglcontextrestored",touch);
    return visible=>{
      if(active===visible)return;
      active=visible;
      layer.visible=active&&!dirty;
      if(active&&dirty)touch();
    };
  }
  // At the smallest local-map scale several 42px buttons can cover the
  // same town block. Keep each beacon centred on its surveyed position and
  // divide the overlapping hit areas at the perpendicular bisectors.
  const divided=new Set();
  function release(tag){
    if(!divided.delete(tag))return;
    tag.classList.remove("adjacent");
    tag.style.removeProperty("--pin-cell");
    tag.style.removeProperty("--pin-room");
  }
  function fitPins(placed){
    if(!placed&&!divided.size)return;
    const pins=placed?.filter(p=>p.beacon)||[],r=21;
    for(const tag of divided)if(!pins.some(p=>p.beacon===tag))release(tag);
    for(const p of pins){
      let polygon,room=18;
      for(const q of pins){
        const x=q.x-p.x,y=q.y-p.y,m=Math.max(Math.abs(x),Math.abs(y));
        if(!m||m>=2*r)continue;
        const mid=(x*x+y*y)/2;
        // A diamond's farthest corner along (x,y) is m times its radius.
        room=Math.min(room,mid/m-1.5);
        polygon??=[[-r,-r],[r,-r],[r,r],[-r,r]];
        const next=[];
        let a=polygon.at(-1),da=a[0]*x+a[1]*y-mid;
        for(const b of polygon){
          const db=b[0]*x+b[1]*y-mid;
          if(da*db<0){
            const t=da/(da-db);
            next.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
          }
          if(db<=0)next.push(b);
          a=b;da=db;
        }
        polygon=next;
      }
      const tag=p.beacon;
      if(!polygon){release(tag);continue;}
      const path=polygon.map(([x,y])=>(x+r).toFixed(2)+"px "+(y+r).toFixed(2)+"px").join(",");
      const cell="polygon("+path+")",size=Math.max(.33,room/18).toFixed(3);
      if(tag.style.getPropertyValue("--pin-cell")!==cell)tag.style.setProperty("--pin-cell",cell);
      if(tag.style.getPropertyValue("--pin-room")!==size)tag.style.setProperty("--pin-room",size);
      if(!divided.has(tag)){divided.add(tag);tag.classList.add("adjacent");}
    }
  }
  return {create,fitPins};
})();
