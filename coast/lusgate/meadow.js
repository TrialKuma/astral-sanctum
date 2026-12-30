"use strict";

// A continuous meadow sampled in world space. The 3D foreground is the
// original Pixal3D scan. Its ImageGen source is also the UV plate for the
// lower-cost, intersecting layers out on the hill. No per-frame CPU bending.
(function(root){
  const {floor,sin,cos,min,max,abs}=Math,side=6,roots=side*side*9;
  // Nine strata per square metre. Emit the most persistent one first so a
  // change of budget only removes the youngest shoots, never moves a tuft.
  const order=[8,4,0,6,2,7,1,3,5];
  // Every layer has its own fade distance. Match CPU selection to the
  // shader exactly, even when frame time forces a smaller drawing radius.
  const near=11.2,span=50.0,power=3.6;
  const visibility=rank=>near+span*(1-rank)**power;
  function plot(field,c,r){
    let seed=Math.imul(c,295075153)^Math.imul(r,198491327)^0x4ee62df7;
    function next(){
      seed=Math.imul(1664525,seed)+1013904223|0;
      return (seed>>>0)/4294967296;
    }
    const v=new Float32Array(roots*8),cuts=new Float32Array(roots),hit={},steps=[];
    let n=0,lo=Infinity,hi=-Infinity;
    for(let layer=0;layer<9;layer++){
      for(let j=0;j<side;j++)for(let i=0;i<side;i++){
        const cell=(order[layer]+(11*i+7*j)%9)%9;
        const x=side*c+i+(cell%3-.10+next()*1.20)/3;
        const z=side*r+j+(floor(cell/3)-.10+next()*1.20)/3;
        const coin=next(),roll=next(),bend=next(),notice=next();
        if(!field.at(x,z,hit)||coin>hit.density)continue;
        const {density,y,dx,dz}=hit;
        // Bands of ripe, long grass and lower, greener patches follow the
        // slope. The tangent keeps each root on the graded surface.
        const patch=.71*sin(.174*x+.231*z+.97*cos(.34*x-.29*z))+.43*sin(.63*x-.27*z+.58*cos(.85*z));
        const height=(.449+.32*roll+.146*patch+.052*sin(x*1.6-z*.34))*(.47+.53*density);
        const yaw=-.494+1.63*(bend-.5)+.34*patch;
        // The two stored angles are a windward axis and a thinning rank.
        cuts[n/8]=visibility((layer+notice)/9);
        v[n++]=x;v[n++]=y-.025;v[n++]=z;v[n++]=height;
        v[n++]=yaw;v[n++]=(layer+notice)/9;v[n++]=dx;v[n++]=dz;
        lo=min(lo,y);hi=max(hi,y+height);
      }
      steps.push(n);
    }
    return {data:v.slice(0,n),cuts:cuts.slice(0,n/8),steps,lo,hi};
  }
  function create(T,scene,region,low,redraw){
    const fieldTime={value:0},walker={value:new T.Vector3()},range={value:1};
    const group=new T.Group();
    group.name="蓝草丘陵 · 风过草穗";
    group.visible=false;
    const frame={value:new T.Vector4()},light={value:null},air=root.LusgateWind;
    const crowns={value:null},shoreFrame={value:new T.Vector4()};
    let field,ready,retry=0,cover,close,day;
    const plots=new Map(),selected=[],frustum=new T.Frustum(),proj=new T.Matrix4(),sphere=new T.Sphere();
    const last=new T.Vector3(),forward=new T.Vector3(),look=new T.Vector3();
    let posX=Infinity,posZ=Infinity,lastQuality=0;
    const limit=low?8600:18400,plants=low?5:16;
    const stats=group.userData={visibleTufts:0,foreground:0,budget:limit};
    // There is one draw for the scanned foliage and one for all other
    // leaves. No light pass or one-object-per-plant shadow cost.
    function draw(geo,map,count,full){
      const g=new T.InstancedBufferGeometry();
      g.setIndex(geo.index);
      for(const key of ["position","uv"])g.setAttribute(key,geo.attributes[key]);
      const inst=new T.InstancedInterleavedBuffer(new Float32Array(count*8),8,1);
      inst.setUsage(T.DynamicDrawUsage);
      g.setAttribute("seedling",new T.InterleavedBufferAttribute(inst,4,0));
      g.setAttribute("pitch",new T.InterleavedBufferAttribute(inst,4,4));
      const material=new T.ShaderMaterial({
        name:full?"蓝草 · 近景原株":"蓝草 · 丘陵穗叶",fog:true,
        uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),art:{value:map},meadowTime:fieldTime,luFront:air.uniform(fieldTime),
          walker,meadowRange:range,groundDay:light,dayFrame:frame,shoreShade:crowns,shoreFrame},
        side:T.DoubleSide,
        vertexShader:air.field+`
          #include <fog_pars_vertex>
          attribute vec4 seedling,pitch;
          uniform vec3 walker;
          uniform float meadowRange;
          uniform sampler2D shoreShade;
          uniform vec4 shoreFrame;
          varying vec2 artUV;
          varying vec4 growth;
          varying vec4 turf;
          void main(){
            vec3 foot=seedling.xyz;
            float h=seedling.w;
            float rank=pitch.y;
            float turn=pitch.x;
            float angle=turn;
            vec2 wind=hillWind(foot.xz);
            vec2 axis=luWindAxis;
            float gust=wind.x;
            float ripple=sin(4.54*meadowTime+1.97*foot.z+1.61*foot.x+3.1*rank);
            vec2 stepPos=foot.xz-walker.xz;
            float dist=length(stepPos);
            float rangeToEye=distance(cameraPosition,foot);
            ${full?`
            vec3 leaf=position;
            vec2 crossSection=vec2(-leaf.x,leaf.z)*vec2(.74,.81);
            float reach=leaf.y;
            float blade=clamp(reach,0.,1.);
            float show=1.-smoothstep(2.9,5.35,min(dist,rangeToEye));
            `:`
            // Two interleaved, canted sweeps of the curved sward. The
            // planes tilt out of vertical so they also read from overhead.
            angle+=position.z*(.96+.23*sin(foot.x+.4*foot.z));
            float blade=position.y;
            float reach=blade*(.99-.21*position.z);
            float along=position.x*(.68+.165*rank-.09*position.z);
            vec2 crossSection=vec2(along-.112*blade,
              (position.z-.51)*(.45*blade+.24*along)+.073*blade*blade);
            float cut=${near}+${span.toFixed(1)}*pow(1.-rank,${power});
            float show=1.-smoothstep(.70,1.,dist/(cut*meadowRange));
            `}
            float s=sin(angle),c=cos(angle);
            vec2 offset=mat2(c,s,-s,c)*crossSection;
            float loose=clamp(.82*blade+.37*abs(crossSection.x),0.,1.);
            float pulse=(.67+.095*ripple)*gust*loose;
            // Rotate the local tangent instead of translating the tuft.
            // It leans down as the front arrives, rebounds, then shivers.
            float sa=sin(pulse),ca=cos(pulse);
            float u=dot(offset,axis);
            offset+=axis*((ca-1.)*u+sa*reach);
            reach=reach*ca-u*sa*.57;
            float pressure=(1.-smoothstep(.09,.82,dist))*(1.-smoothstep(.31,1.34,abs(foot.y-walker.y)));
            offset+=pressure*loose*(stepPos/max(.14,dist)*.46+axis*.19);
            reach*=1.-.52*pressure;
            offset+=vec2(-axis.y,axis.x)*ripple*.055*loose*loose;
            // For the most distant ranks, sink back into their painted
            // underlayer before culling, never fade the roots to grey.
            float size=h*show;
            vec3 world=foot+size*vec3(offset.x,reach+dot(offset,pitch.zw)*(1.-.67*blade),offset.y);
            artUV=uv;
            float ripeness=sin(dot(foot.xz,vec2(.26,.53))+.62*cos(foot.z*.62))*.21
                 +.19*sin(foot.x*.34-foot.z*.19)+rank*.45+.13*ripple*.04;
            growth=vec4(blade,rank,gust,ripeness);
            float canopy=shoreFrame.z>0.?texture2D(shoreShade,(foot.xz-shoreFrame.xy)*shoreFrame.zw).r:0.;
            turf=vec4(foot.xz,h,canopy);
            vec4 mvPosition=viewMatrix*vec4(world,1.);
            gl_Position=projectionMatrix*mvPosition;
            #include <fog_vertex>
          }
        `,
        fragmentShader:`
          #include <fog_pars_fragment>
          uniform sampler2D art,groundDay;
          uniform vec4 dayFrame;
          varying vec2 artUV;
          varying vec4 growth;
          varying vec4 turf;
          void main(){
            vec4 brush=texture2D(art,artUV);
            ${full?"":"if(brush.a<.41)discard;"}
            float end=clamp(growth.x,0.,1.);
            float wind=growth.z;
            float glint=smoothstep(.26,.94,wind)*smoothstep(.21,.94,end);
            float blue=smoothstep(.015,.24,brush.b-brush.r);
            float seed=smoothstep(.064,.23,brush.r-brush.b)*smoothstep(.46,.74,end);
            if(seed>.27&&growth.w<.49)discard;
            float hue=smoothstep(.27,.83,turf.z+.12*(growth.y-.5));
            // Keep honey-coloured seedheads sparse in the low sward.
            vec3 stem=mix(brush.rgb*vec3(.82,.98,.64),brush.rgb*vec3(.73,.88,1.02),blue);
            float leaf=smoothstep(-.15,.6,growth.w);
            vec3 lowGreen=vec3(.095,.222,.105)+vec3(.028,.053,.033)*end;
            vec3 ultramarine=vec3(.035,.114,.40)+vec3(.026,.097,.158)*end;
            vec3 pigment=mix(lowGreen,ultramarine,clamp(.12+.80*blue+.52*hue-.52*leaf,0.,1.));
            stem=mix(stem,pigment,(.23+.16*hue+.08*blue)*(1.-seed));
            stem=mix(stem,vec3(.68,.61,.32),seed*(.51+.21*glint));
            vec2 coord=(turf.xy-dayFrame.xy)*dayFrame.z;
            vec2 shade=vec2(1.);
            if(dayFrame.w>.5&&min(coord.x,coord.y)>0.&&max(coord.x,coord.y)<1.)
              shade=texture2D(groundDay,coord).rg;
            vec3 sun=mix(vec3(.49,.59,.73),vec3(1.),shade.y)*(.53+.47*shade.x);
            sun*=mix(vec3(1.),vec3(.38,.52,.66),turf.w);
            float light=.24+.66*end+.105*growth.y+.32*wind;
            vec3 color=stem*light*sun;
            color+=sun*(.040+.135*blue)*glint*vec3(.41,.73,1.0);
            gl_FragColor=vec4(color,1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            #include <fog_fragment>
          }
        `
      });
      const mesh=new T.Mesh(g,material);
      mesh.name=material.name;
      mesh.frustumCulled=false;
      mesh.matrixAutoUpdate=false;
      g.instanceCount=0;
      group.add(mesh);
      return {mesh,values:inst.array,set(n){
        mesh.visible=n>0;
        g.instanceCount=n;
        if(n>0){
          inst.clearUpdateRanges();inst.addUpdateRange(0,n*8);
          inst.needsUpdate=true;
        }
      }};
    }
    // The image was drawn for this scan. Its crown is offset from its
    // root. Split at the middle of the stem, not at texture centre.
    function leaves(){
      const pos=[],uv=[],indices=[];
      for(let layer=0;layer<2;layer++){
        const start=pos.length/3;
        for(let i=0;i<4;i++)for(let j=0;j<2;j++){
          pos.push((j-.264)*1.5,(i/3-.084)*1.11,layer);
          uv.push(j,i/3);
          if(i>0&&j===0){
            const a=start+2*i;
            indices.push(a-2,a-1,a,a,a-1,a+1);
          }
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
      g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
      return g;
    }
    function load(){
      const script=name=>root.CoastPlatform.browser.assets.script("./coast/lusgate/mesh/"+name+".js?v=lu17",{timeout:40000});
      ready=Promise.all(["meadow-uv","meadow-mask"].map(script)).then(async()=>{
        const map=await new T.TextureLoader().loadAsync(root.LusgateSwardArt);
        map.colorSpace=T.SRGBColorSpace;
        map.anisotropy=low?1:2;
        cover=draw(leaves(),map,limit,false);
        field=root.LusgateMeadow;
        scene.add(group);
        redraw();
      }).catch(err=>{
        retry=performance.now()+6000;
        ready=null;
        console.warn("蓝草丘陵 · 穗叶加载失败，将重试",err);
      });
    }
    // Only the additional scanned plants compete for these slots. The
    // continuous lower sward stays put while a slot changes hands. Keep
    // roots already in view for an extra half metre to avoid rank chatter.
    const standing=new Map(),shortlist=[];
    let changing=false;
    function choose(snap){
      if(snap)standing.clear();
      for(const [key,f] of standing)if(!f.seen)standing.delete(key);
      shortlist.sort((a,b)=>a.priority-b.priority||a.key-b.key);
      if(shortlist.length>plants)shortlist.length=plants;
      for(const f of shortlist)f.wanted=true;
      changing=true;
    }
    function advanceScans(dt,snap){
      if(!close||!changing)return;
      changing=false;
      const step=snap?1:min(.36,max(0,dt)*4.8);
      for(const [key,f] of standing){
        if(f.wanted)continue;
        f.weight=max(0,f.weight-step);
        if(!f.weight)standing.delete(key);
        else changing=true;
      }
      // Wait for a retiring plant to fold into the painted blades before
      // spending its triangles on the replacement. No extra drawing pass.
      for(const f of shortlist){
        if(!standing.has(f.key)){
          if(standing.size>=plants)continue;
          standing.set(f.key,f);
        }
        f.weight=min(1,f.weight+step);
        if(f.weight<1)changing=true;
      }
      let m=0;
      for(const {data,a,weight} of standing.values()){
        for(let i=0;i<8;i++)close.values[m*8+i]=data[a+i];
        close.values[m*8+3]*=1.16*weight*weight*(3-2*weight);
        m++;
      }
      close.set(m);stats.foreground=m;
    }
    // Cache samples per 6 m plot. Fixed ranks and bounds keep the sweeps
    // stable across camera cuts, frame rates and a return from a room.
    function gather(camera,p,snap){
      frustum.setFromProjectionMatrix(proj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      selected.length=0;
      shortlist.length=0;
      for(const f of standing.values())f.wanted=f.seen=false;
      const radius=range.value*(near+span),reach=radius+7;
      const x=p.x,z=p.z;
      const first=floor((x-reach)/side),last=floor((x+reach)/side);
      const top=floor((z-reach)/side),bottom=floor((z+reach)/side);
      const [x0,z0,x1,z1]=field.bounds;
      for(let r=top;r<=bottom;r++)for(let c=first;c<=last;c++){
        const u=(c+.5)*side,v=(r+.5)*side;
        if(u<x0-3||u>x1+3||v<z0-3||v>z1+3)continue;
        const d=(x-u)**2+(z-v)**2;
        if(d>reach*reach)continue;
        const key=r*8192+c;
        let cell=plots.get(key);
        if(!cell){
          cell=plot(field,c,r);
          cell.x=u;cell.z=v;cell.key=key;plots.set(key,cell);
        }
        if(!cell.data.length)continue;
        const y=.5*(cell.lo+cell.hi);
        sphere.center.set(u,y,v);
        sphere.radius=Math.sqrt(18+(cell.hi-y)**2)+2.2;
        if(!frustum.intersectsSphere(sphere)||Math.abs(y-walker.value.y)>radius+sphere.radius)continue;
        cell.d=d;
        selected.push(cell);
      }
      if(plots.size>740)for(const [key,cell] of plots){
        if(abs(x-cell.x)>reach+6||abs(z-cell.z)>reach+6)plots.delete(key);
      }
      selected.sort((a,b)=>a.d-b.d);
      let n=0;
      const budget=range.value;
      const eye=camera.position;
      for(const cell of selected){
        if(n===limit)break;
        const data=cell.data;
        const factor=(Math.sqrt(cell.d)-6.4)/budget;
        const end=factor<=near?data.length:cell.steps[min(8,max(0,floor(9*(1-((factor-near)/span)**(1/power)))))];
        for(let a=0;a<end&&n<limit;a+=8){
          const x0=data[a],z0=data[a+2];
          const radius=cell.cuts[a/8]*budget+1.8;
          const d=(x-x0)**2+(z-z0)**2;
          if(d>radius*radius)continue;
          for(let i=0;i<8;i++)cover.values[n*8+i]=data[a+i];
          n++;
          if(!close||data[a+5]>(low?.011:.028))continue;
          // Use the same two distances as the vertex fade. The nearest
          // root may live in a plot whose centre is farther away.
          const q=min(d,(x0-eye.x)**2+(data[a+1]-eye.y)**2+(z0-eye.z)**2);
          if(q>5.8**2)continue;
          const key=cell.key*roots+a/8,f=standing.get(key)||{key,data,a,weight:0};
          f.seen=true;
          f.priority=Math.sqrt(q)+data[a+5]*4-(snap?0:f.weight*.5);
          shortlist.push(f);
        }
      }
      cover.set(n);if(close)choose(snap);
      stats.visibleTufts=n;stats.plots=plots.size;stats.scale=range.value;
    }
    let frameTime=0,frames=0,rate=low?.76:1,target=rate;
    function adapt(dt){
      // Ignore tab suspension, first frames and one-off streaming stalls.
      // Accumulate measured time instead of assuming every device is 60 Hz.
      if(dt>0&&dt<.168){
        frameTime+=dt;frames++;
        if(frameTime>2.2&&frames>=18){
          const ms=frameTime*1000/frames;
          if(ms>(low?36:31))target=max(low?.49:.58,target-.10);
          else if(ms<(low?24:21))target=min(low?.82:1,target+.065);
          frameTime=frames=0;
        }
        rate+=(target-rate)*(1-Math.exp(-dt*1.4));
      }
      range.value=rate;
    }
    function preparePasture(){
      if(!ready&&performance.now()>=retry)load();
      return ready;
    }
    function update(state,camera,atlas,dt){
      const p=state.player,w=state.arch?.world;
      const show=!atlas&&state.arch&&abs(p.x-region.x)<region.rx+328&&
        p.z>region.z-388&&p.z<region.z+515&&
        (!w||!["room","hall","entry","deck","bridge","stairs"].includes(w.p.kind));
      group.visible=false;
      if(!show)return;
      if(!ready)preparePasture();
      if(!field)return;
      if(!day&&region.sward){
        day=region.sward;
        const {bounds,scan}=day;
        light.value=day.sunmap;
        frame.value.set(bounds.minX+region.x,bounds.minZ+region.z,1/bounds.extent,1);
        if(scan)close=draw(scan.geometry,scan.material.map,plants,true);
        posX=Infinity;
      }
      if(day?.shoreShade&&crowns.value!==day.shoreShade.map){
        crowns.value=day.shoreShade.map;
        shoreFrame.value.copy(day.shoreShade.frame);
      }
      adapt(dt);
      fieldTime.value=state.time;
      // The chart is a classic script's top-level const, not a window member.
      const y=w?w.p.y+region.base:typeof Coast!=="undefined"?Coast.floor(p.x,p.z):0;
      walker.value.set(p.x,y,p.z);
      camera.getWorldDirection(look);
      const step=(p.x-posX)**2+(p.z-posZ)**2,travel=last.distanceToSquared(camera.position);
      const snap=step>64||travel>144;
      if(step>.67||travel>1||
        forward.dot(look)<.9984||abs(rate-lastQuality)>.018){
        gather(camera,p,snap);
        posX=p.x;posZ=p.z;last.copy(camera.position);forward.copy(look);lastQuality=rate;
      }
      advanceScans(dt,snap);
      group.visible=stats.visibleTufts>0;
    }
    // On a direct resume the district starts preparing before the view
    // exists. A coastal start only registers the callback until arrival.
    region.preparePasture=preparePasture;
    if(region.pastureRequested)preparePasture();
    return {update,stats};
  }
  const lib={create,plot,visibility};
  if(typeof module==="object"&&module.exports)module.exports=lib;
  else root.LusgatePasture=lib;
})(globalThis);
