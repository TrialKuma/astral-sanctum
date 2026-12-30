"use strict";

// Both guild packets project the original scans onto the same two WebP
// sheets. A nearby door reuses that sheet, including the jambs and furniture.
// No new street atlas or model request is needed to open the shop.
globalThis.GuildHomes=(()=>{
  const {sin,cos,min,max,abs,PI}=Math;
  const clamp=(x,lo,hi)=>max(lo,min(x,hi));
  // The scanned door is authored around z=2.76. Only the frame uses this
  // reference plane. The actual house origin is the surveyed lot centre.
  const front=2.76;
  function entrance(lot,gate,city){
    // The timber kit has interchangeable bays. Several end lots face a
    // corner, and one backs directly onto a stair rail. Keep the footprint
    // intact and put the door on the first bay with an actual landing.
    if(lot.id!=="timber")return;
    const {x,z,d,yaw}=lot;
    for(const rear of [false,true])for(const side of [gate.x,-gate.x]){
      const a=yaw+(rear?PI:0),c=cos(a),s=sin(a),u=side+.08*gate.w;
      const clear=[-.45,0,.45].every(shift=>{
        const X=x+(u+shift)*c+d*.5*s,Z=z-(u+shift)*s+d*.5*c;
        return city.clear(X+.42*s,Z+.42*c,X+1.48*s,Z+1.48*c);
      });
      if(clear)return {left:side<0,rear};
    }
  }
  function register(chart,register){
    const city=globalThis.GrandeCity,plans=globalThis.GuildHomesLayout;
    if(!chart.byId.has("guild")||!city?.homeLots||!plans||typeof GuildKit==="undefined")return;
    const origin=Grande.guildX;
    for(const lot of city.homeLots()){
      const {id,w,h,d,y,variant:j,row}=lot;
      if(!["timber","stone","store","merchant","inn","mill","works","hall","arcade"].includes(id))continue;
      const parts=GuildKit.layout(id,w,h,d,j);
      const gate=parts.find(o=>o.id==="cottage"||o.id==="doors");
      if(!gate)continue;
      if(id==="hall"&&globalThis.GuildHall){
        GuildHall.register(lot,gate,register);continue;
      }
      const entry=entrance(lot,gate,city);
      const yaw=lot.yaw+(entry?.rear?PI:0),c=cos(yaw),s=sin(yaw);
      const single=gate.id==="cottage",head=single?2.84:3.12;
      const panel=entry?(entry.left?-1:1)*abs(gate.x):gate.x;
      const south=single?1+Math.sign(panel):panel<0?4:3;
      const u=panel+(single?.08*gate.w:0);
      city.fitLanding?.(lot,u,yaw);
      // The mill's sails overhang its narrow masonry base. All the other
      // kits use the lot perimeter. Leave the full external wall thickness
      // plus the inset lining outside the clear floor.
      const halfWidth=(id==="mill"?8.26:w)*.5,halfDepth=d*.5,wall=gate.d+.045;
      // The short works bay places the doors close to the west corner.
      // Always leave room for both the casing and the open leaf there.
      const jamb=min(single?.84:1.41,halfWidth-wall-abs(u)-.23);
      const crest=parts.reduce((high,p)=>["clay","roof","ridge","spire"].includes(p.id)?max(high,p.y+p.h):high,0);
      const roofline={x:lot.x+origin,z:lot.z,w:halfWidth,d:d*.5,base:y,sy:(crest||h)/7.5};
      const {x,z,foundation}=lot;
      const level=a=>city.height(x+a*c+halfDepth*s,z+halfDepth*c-a*s);
      const base=foundation?.level??(max(level(u),level(u-jamb),level(u+jamb))+.055);
      const height=clamp(y+gate.h-base-.17,head+.51,single?4.12:4.48);
      const spec={w:halfWidth,d:halfDepth,iw:halfWidth-wall,id:halfDepth-wall,jamb,hinge:halfDepth-.10,
        floor:0,height,apron:halfDepth+(foundation?.run??.56),u,single};
      const variant=row.wayside||(id==="timber"||id==="stone")&&j%5!==0?2:
        (id==="works"||id==="mill"||id==="inn")?0:(j+Math.round(abs(x+z)))%2;
      const face={id:gate.id,x,z,lo:y-base,hi:y+gate.h-base,
        left:panel-gate.w*.5,right:panel+gate.w*.5,head};
      const layout=plans(variant,spec);
      if(row.wayside)layout.name="田路驿舍";
      register(row,{region:"guild",x:x+origin,z,yaw,base,k:1,sy:1,spec,south,entry,face,roofline,layout,variant,foundation,fitRoom});
    }
  }

  // Contiguous, independently modelled pieces in guild-rooms.glb. These
  // are exclusive vertex ends, never triangle cuts. Keeping their original
  // batches avoids extra draw calls and a second geometry download.
  const pieces={
    Room0_North_Joinery:"oven",Room0_North_Cinder:"oven",Room0_North_Candle:"oven",
    Room0_East_Joinery:[6007,"shelf",6761,"east"],
    Room0_Bakery_Joinery:[4287,"knead",11625,"bakes",13998,"flour",16422,"rug"],
    Room0_Bakery_Candle:[62,"knead",116,"bakes"],
    Room1_North_Joinery:"cabinet",
    Room1_East_Joinery:[2304,"loom",2495,"east"],
    Room1_Loom_Joinery:[4894,"sewing",6213,"stool",11146,"bust",11889,"basket",14313,"rug"],
    Room1_Loom_Candle:"sewing",Room2_North_Joinery:"dresser",
    Room2_Household_Joinery:[8774,"bed",10469,"night",18625,"table",21062,"chair",23499,"seat",25923,"rug"],
    Room2_Household_Candle:"night",
    Ceiling_Oak_Joinery:[688,"ceiling",1096,"left",1504,"right"],
    Ceiling_Oak_Candle:[18,"left",36,"right"]
  };
  // The scene reuses a single room instance. Refit once on entry, always
  // from the immutable imported vertices, never from the last visitor's room.
  const rest=new WeakMap();
  // Furnish spare bays with selected pieces of the original batches.
  // Share the packed UVs, colours, normals and materials with the source.
  const spares=new WeakMap();
  function spareBays(T,parts,extras){
    let cache=spares.get(parts);
    if(!cache){cache=new Map();spares.set(parts,cache);}
    for(const meshes of cache.values())for(const m of meshes)m.visible=false;
    for(const {key,ox,oz,x,z,k,yaw} of extras){
      if(!cache.has(key)){
        const group=[];
        for(const {mesh} of parts){
          const range=pieces[mesh.name],src=mesh.geometry;
          const end=typeof range==="string"?-1:range?.indexOf(key)??-1;
          if(end===-1&&range!==key)continue;
          const g=new T.BufferGeometry();
          for(const [name,attr] of Object.entries(src.attributes))g.setAttribute(name,attr);
          if(rest.has(src))g.setAttribute("position",rest.get(src));
          if(end===-1)g.setIndex(src.index);
          else{
            const start=range[end-3]??0,limit=range[end-1];
            g.setIndex(new T.BufferAttribute(src.index.array.filter(v=>v>=start&&v<limit),1));
          }
          const m=new T.Mesh(g,mesh.material);
          m.name="Guild_"+key;m.receiveShadow=m.castShadow=true;
          mesh.parent.add(m);group.push(m);
        }
        cache.set(key,group);
      }
      for(const m of cache.get(key)){
        m.position.set(x-k*(ox*cos(yaw)+oz*sin(yaw)),0,z-k*(oz*cos(yaw)-ox*sin(yaw)));
        m.rotation.y=yaw;m.scale.setScalar(k);m.visible=true;
      }
    }
  }
  function reshape(T,g,write){
    let src=rest.get(g);
    if(!src){
      src=g.getAttribute("position");rest.set(g,src);
      g.setAttribute("position",new T.BufferAttribute(new Float32Array(src.count*3),3));
    }
    const pos=g.getAttribute("position");
    for(let i=0;i<src.count;i++)write(pos,i,src.getX(i),src.getY(i),src.getZ(i));
    pos.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
  }
  function fitRoom(T,a,parts){
    const {iw:w,id:d,height,u,jamb}=a.spec,{head}=a.face;
    const sx=w/3.65,sz=d/2.60,sy=height/3.24;
    const off=[-2.1,0,2.1,0,-1.85][a.south],half=a.spec.single?.755:1.34;
    const top=a.spec.single?2.67:2.92;
    const {units}=a.layout;
    spareBays(T,parts,a.layout.extras);
    const motion={...units,east:{x:w-3.65,z:1.35*(sz-1),k:1},
      left:{x:-1.512*(sx-1),y:3.09*(sy-1),z:.363*(sz-1),k:1},
      right:{x:1.512*(sx-1),y:3.09*(sy-1),z:.363*(sz-1),k:1}};
    for(const {mesh,side,variant,pass} of parts){
      if(variant>=0&&variant!==a.variant||pass!=null&&pass!==a.south)continue;
      const {name,geometry:g}=mesh,range=pieces[name];
      if(typeof range==="string"){
        const f=units[range];
        mesh.scale.setScalar(f.k);mesh.position.set(f.x,0,f.z);
      }else if(range){
        let key=0;
        reshape(T,g,(p,i,x,y,z)=>{
          if(i>=range[key])key+=2;
          const f=motion[range[key+1]];
          if(f)p.setXYZ(i,x*f.k+f.x,y*f.k+(f.y??0),z*f.k+f.z);
          else p.setXYZ(i,x*sx,y*sy,z*sz);
        });
      }else if(name.endsWith("_Contact")){
        // One gridded shadow per collider, in the same order.
        const groups=a.layout.contacts,stride=g.getAttribute("position").count/groups.length;
        reshape(T,g,(p,i,x,y,z)=>{
          const f=groups[Math.floor(i/stride)];
          p.setXYZ(i,clamp(x*f.k+f.x,-w,w),y,clamp(z*f.k+f.z,-d,d));
        });
      }else if(side==="South"){
        // Fit the two spans independently. This keeps the visible opening
        // directly on the physical hinges, including the reversed cottages.
        reshape(T,g,(p,i,x,y,z)=>{
          const q=x-off;
          const X=q< -half?-w+(x+3.65)*(w+u-jamb)/(3.65+off-half):
            q>half?w+(x-3.65)*(w-u-jamb)/(3.65-off-half):u+q*jamb/half;
          const Y=y<top?y*head/top:head+(y-top)*(height-head)/(3.24-top);
          p.setXYZ(i,X,Y,z+d-2.60);
        });
      }else if(name.startsWith("Room")){
        // Wall hangings follow the plaster rather than the table below.
        reshape(T,g,(p,i,x,y,z)=>p.setXYZ(i,x+Math.sign(x)*(w-3.65),y+.9*(sy-1),z+Math.sign(z)*1.32*(sz-1)));
      }else if(side==="North"){
        mesh.scale.set(sx,sy,1);mesh.position.z=2.60-d;
      }else if(side){
        mesh.scale.set(1,sy,sz);mesh.position.x=(side==="East"?1:-1)*(w-3.65);
      }else{
        // Repeat the boards in wide shops instead of stretching the grain
        // over a whole market building.
        const cols=max(1,Math.round(sx)),rows=max(1,Math.round(sz));
        mesh.scale.set(sx/cols,1,sz/rows);
        mesh.position.set(3.65*mesh.scale.x-w,0,2.60*mesh.scale.z-d);
        for(let k=1;k<cols*rows;k++){
          let tile=mesh.children[k-1];
          if(!tile){tile=new T.Mesh(g,mesh.material);tile.receiveShadow=true;mesh.add(tile);}
          tile.position.set(k%cols*7.30,0,Math.floor(k/cols)*5.20);
        }
        mesh.children.forEach((m,k)=>{m.visible=k+1<cols*rows;});
      }
    }
  }

  // The old wall scans have complete backs, and a street can slope by a
  // metre under a shop. Clip only the volume occupied by the loaded floor
  // and lining. The street in front, the next lot and the atlas are untouched.
  function envelope(T,homes){
    const basis={value:new T.Vector4()},span={value:new T.Vector2()},top={value:0},bottom={value:0};
    function update(p,atlas){
      span.value.set(0,0);
      if(atlas||!homes.angle)return;
      for(const a of homes.near(p.x,p.z)){
        if(a.region!=="guild"||!homes.angle(a))continue;
        basis.value.set(a.x,a.z,a.c/a.k,a.s/a.k);
        span.value.set(a.hall?5.9/a.k:a.spec.iw+.025,a.spec.id+.025);
        top.value=a.base+a.sy*a.spec.height+.02;
        bottom.value=a.base-.018;
        break;
      }
    }
    function clip(shader){
      shader.uniforms.shopBasis=basis;shader.uniforms.shopTop=top;shader.uniforms.shopSpan=span;
      shader.uniforms.shopBottom=bottom;
      shader.fragmentShader=`
        uniform vec4 shopBasis;
        uniform vec2 shopSpan;
        uniform float shopTop;
        uniform float shopBottom;
      `+shader.fragmentShader.replace("#include <clipping_planes_fragment>",`
        #include <clipping_planes_fragment>
        if(shopSpan.x>0.){
          vec3 wp=cameraPosition-vViewPosition*mat3(viewMatrix);
          vec2 q=wp.xz-shopBasis.xy;
          vec2 shopLocal=vec2(dot(q,vec2(shopBasis.z,-shopBasis.w)),dot(q,shopBasis.wz));
          if(wp.y>shopBottom&&wp.y<shopTop&&all(lessThan(abs(shopLocal),shopSpan)))discard;
        }
      `);
    }
    return {update,clip};
  }


  // Heights sampled offline from the original front scans on a nonuniform
  // pixel grid. Dense knots follow the window lead, lamp and carved stone.
  const scans={
    cottage:{width:587,height:537,L:265,R:402,T:138,B:464,
      xs:[46,80,121,137,189,213,241,265,318,402,426,440,447,466,494,507,541],ys:[47,78,110,127,138,165,179,250,321,338,464,469,491],
      profile:["APPPPPPPPPPPPPPPQ",
        "FONNOMONMOMNOOOPP",
        "OMKKKKMOMOLKKJJNO",
        "OMKKKKMOMOLKKJJNO",
        "ONLLNLLMLNLKKKJNO",
        "ONLKHKKKIJLKJWLNO",
        "ONLKFLKKIKLKPYJNO",
        "OMKKIJLJIKMKJUKMO",
        "OLLNKKKLILLJJJLNO",
        "OMKMLKLKILLJJJJMO",
        "GLLLKLLLLMMLLMMNI",
        "FMMMLLLNNMMMMNMNG",
        "BONNNNNNNNNNNNNOB"]},
    doors:{width:648,height:600,L:175,R:471,T:208,B:557,
      xs:[53,82,118,128,148,169,175,258,318,324,471,480,492,514,523,551,595],ys:[53,73,100,125,150,177,208,241,471,485,508,537,557],
      profile:["TUTTQONNNNOPRTTST",
        "PSSRPLLLOPLKKQSRL",
        "KSSRNLLNPPKKKPRSI",
        "JQRQNMMMKKKKLMQRI",
        "JRQOMMNFGGNMLMPRJ",
        "JQQNNNNFGGNNMLNSJ",
        "KQRQONMFGGLNNLNRJ",
        "KRQPPMLGGGIMONORJ",
        "MUURONLIIILMNQSUM",
        "MWUTONMIIILMNSTWO",
        "QYYYQNMHIIJNOXYYT",
        "YZZYTNLIIIHOSXYYY",
        "YZZYTNLIIIHOSXYYY"]},
  };

  function joinery(T,scan){
    const pos=[],index=[],uv=[];
    function vertex(x,y,z,u,v){
      const i=pos.length/3;
      pos.push(x,y,z);uv.push(u/scan.width,1-v/scan.height);
      return i;
    }
    function panel(a,b,c,d,[l,t,r,f]){
      const i=vertex(...a,l,f);
      vertex(...b,r,f);vertex(...c,r,t);vertex(...d,l,t);
      index.push(i,i+1,i+2,i,i+2,i+3);
    }
    function box(x,X,y,Y,z,Z,skin,edge=skin,back=edge){
      if(skin)panel([x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z],skin);
      panel([X,y,z],[x,y,z],[x,Y,z],[X,Y,z],back);
      panel([x,y,z],[x,y,Z],[x,Y,Z],[x,Y,z],edge);
      panel([X,y,Z],[X,y,z],[X,Y,z],[X,Y,Z],edge);
      panel([x,Y,Z],[X,Y,Z],[X,Y,z],[x,Y,z],edge);
      panel([x,y,z],[X,y,z],[X,y,Z],[x,y,Z],edge);
    }
    function geometry(){
      const g=new T.BufferGeometry();
      g.setAttribute("position",new T.Float32BufferAttribute(pos,3));
      g.setAttribute("uv",new T.Float32BufferAttribute(uv,2));
      g.setIndex(index);g.computeVertexNormals();g.computeBoundingSphere();
      return g;
    }
    return {vertex,index,box,panel,geometry};
  }
  function frame(T,a,scan){
    const {vertex,index,box,geometry:build}=joinery(T,scan);
    const {left,right,head,lo,hi}=a.face,{u,jamb,single,iw,id}=a.spec;
    const shift=a.spec.d-front,depth=id-shift,back=-id-shift;
    const geometry=()=>build().translate(0,0,shift);
    const {xs,ys,L,R,T:lintel,B,profile}=scan;
    const l=u-jamb,r=u+jamb,top=max(hi,head+.26);
    const bottom=min(-.09,lo-.02);
    // Move the corner knots onto the measured door surround. Only the
    // rails above and below the opening absorb the varying plinth height.
    const X=x=>x<L?left+(x-xs[0])*(l-left)/(L-xs[0]):x>R?r+(x-R)*(right-r)/(xs.at(-1)-R):l+(x-L)*(r-l)/(R-L);
    const Y=y=>{
      if(y>B)return bottom*(y-B)/(ys.at(-1)-B);
      if(y>=lintel)return head*(B-y)/(B-lintel);
      if(single&&top-head>.68){
        if(y>=110)return head+.21*(lintel-y)/(lintel-110);
        if(y>=78)return head+.21+(top-head-.55)*(110-y)/32;
        return top-.34*(y-ys[0])/(78-ys[0]);
      }
      return head+(lintel-y)*(top-head)/(lintel-ys[0]);
    };
    for(let j=0;j<ys.length;j++)for(let i=0;i<xs.length;i++){
      const x=xs[i],y=ys[j],z=2.664+.0058*(profile[j].charCodeAt(i)-65);
      const k=vertex(X(x),Y(y),z,x,y);
      if(!i||!j||x>L&&x<=R&&y>lintel&&y<=B)continue;
      const above=k-xs.length;
      index.push(k-1,k,above,k-1,above,above-1);
    }
    // The inner casing and the return into the reveal share a single
    // grain. The arch above the double doors stays fixed as a fanlight.
    // The stone scan stops at the sill. Continue each column down to
    // the buried pad so that even the downhill edge sits on masonry.
    if(!single)for(const [a,b] of [[left,l],[r,right]])
      box(a,b,bottom-.07,.045,2.64,2.811,[57,530,141,555]);
    const casing=index.length;
    const side=single?[243,149,261,451]:[137,291,167,482];
    const cap=single?[242,111,425,132]:[288,162,356,180];
    const width=single?.185:.183;
    for(const x of [l-width,r])box(x,x+width,0,head,depth-.057,2.757,side);
    const over=single?width+.01:0;
    box(l-over,r+over,head,head+(single?.18:.077),depth-.063,2.77,cap);
    for(const x of [l-width+.028,r+.022]){
      box(x,x+width-.05,.025,head-.012,depth-.074,depth-.043,side);
      box(x-.024,x+width-.025,.016,.26,depth-.097,depth-.035,side);
    }
    const sill=index.length,rail=single?[84,468,494,496]:[56,528,143,550];
    const foot=min(lo-.18,-.29);
    box(l-.092,r+.092,foot,-.005,depth-.008,front+.11,rail);
    if(!a.foundation)box(l-.137,r+.137,foot,-.072/a.sy,front+.101,a.spec.apron-shift-.043,rail);
    // The last strips support the exposed floor in cutaway views. Keep
    // the casing when the south wall is the far wall of the room.
    const plinth=index.length;
    if(a.hall)return {geometry:geometry(),casing,sill,plinth};
    for(const x of [-iw-.068,iw-.005])box(x,x+.073,foot,.05,back-.057,depth+.057,side);
    box(-iw,iw,foot,.05,back-.056,back+.009,rail);
    box(-iw,l,foot,.05,depth-.009,depth+.061,rail);
    box(r,iw,foot,.05,depth-.009,depth+.061,rail);
    return {geometry:geometry(),casing,sill,plinth};
  }

  function leaf(T,a,scan,sign){
    const {box,geometry,vertex,index}=joinery(T,scan);
    const {jamb,single}=a.spec,{head}=a.face;
    const {L,R,T:cap,B}=scan,inside=single?2*jamb:jamb;
    const l=sign===1?0:-inside,r=sign===1?inside:0;
    const lo=-.004,hi=head,z=.039;
    const x1=single?R:sign===1?L:325,x2=single?L:sign===1?323:R;
    const skin=[x1,cap,x2,B],edge=single?[269,146,285,453]:[191,279,214,418];
    // The green lock is on the free edge. Its reverse is visible from
    // the shop as the door folds back against the adjoining wall.
    box(l,r,lo,hi,-z,z,single?skin:null,edge,[x2,cap,x1,B]);
    const X=u=>l+(r-l)*(u-x1)/(x2-x1),Y=v=>lo+(hi-lo)*(B-v)/(B-cap);
    if(single){
      for(const [top,bt] of [[169,193],[406,430]])
        box(l+.004,r-.004,Y(bt),Y(top),z-.004,z+.016,[x1,top,x2,bt]);
      box(X(289),X(275),Y(352),Y(304),z,z+.024,[289,304,275,352]);
      box(X(312),X(281),Y(325),Y(316),z+.022,z+.064,[312,316,281,325]);
    }else{
      // Preserve the photographed lion relief and lift the two bronze rings
      // from the boards. Project each facet back to its own patch of brass.
      const centre=sign===1?257:390;
      const xs=[x1,x1+8,centre-34,centre-24,centre-15,centre,centre+15,centre+24,centre+34,x2-8,x2];
      const ys=[cap,225,231,242,254,262,277,302,313,329,340,346,355,365,390,438,452,460,476,483,498,B];
      for(let j=0;j<ys.length;j++)for(let i=0;i<xs.length;i++){
        const x=xs[i],y=ys[j],iron=min(abs(y-245),abs(y-468));
        const lion=1-((x-centre)/31)**2-((y-337)/30)**2;
        const v=vertex(X(x),Y(y),z+.015*clamp((18-iron)*.17,0,1)+.072*max(0,lion),x,y);
        if(i&&j)index.push(v-1,v,v-xs.length,v-1,v-xs.length,v-xs.length-1);
      }
      function rim(i,j){
        const theta=i*PI/10,f=j*PI/3,rad=20.25+2.72*cos(f);
        const x=centre+rad*cos(theta),y=374+rad*sin(theta);
        return [X(x),Y(y),.089+.024*sin(f),x,y];
      }
      for(let i=0;i<20;i++)for(let j=0;j<6;j++){
        const v=vertex(...rim(i,j));
        vertex(...rim(i,j+1));vertex(...rim(i+1,j+1));vertex(...rim(i+1,j));
        index.push(v,v+1,v+2,v,v+2,v+3);
      }
    }
    return geometry();
  }

  function view(T,root,model,homes){
    const original={},hidden={hide:true},swap={cottage:{replace:"cottage"},doors:{replace:"doors"}};
    const shapes=new Map();
    function install(lot){
      const a=lot.home,{id,x,z}=a.face,source=model(id,1,1,1);
      if(!source)return;
      const scan=scans[id],mat=source.material.clone();
      mat.side=T.FrontSide;mat.color.multiply(new T.Color(lot.tint));
      mat.onBeforeCompile=source.material.onBeforeCompile;
      const group=new T.Group();
      group.name="联合工会 · "+a.layout.name;
      group.position.set(x,a.base,z);group.rotation.y=a.yaw;group.scale.set(a.k,a.sy,a.k);
      function mesh(g,name){
        const m=new T.Mesh(g,mat);
        m.name=name;m.receiveShadow=m.castShadow=true;
        group.add(m);return m;
      }
      const shape=frame(T,a,scan);
      mesh(shape.geometry,"门楣与廊柱");
      const key=id+":"+a.spec.jamb+":"+a.face.head;
      if(!shapes.has(key))shapes.set(key,[leaf(T,a,scan,1),a.spec.single?null:leaf(T,a,scan,-1)]);
      const leaves=shapes.get(key);
      const left=mesh(leaves[0],"左门"),right=leaves[1]&&mesh(leaves[1],"右门");
      left.position.set(a.door-a.spec.jamb,0,a.spec.hinge);
      right?.position.set(a.door+a.spec.jamb,0,a.spec.hinge);
      root.add(group);
      return {group,shape,left,right};
    }
    return (lot,x,z,visible)=>{
      const a=lot.home,f=a.face;
      let kit=lot.kit;
      const blocked=visible&&homes.occluded?.(a);
      const cut=visible&&homes.cut?.(a),turn=visible&&homes.angle?.(a);
      if(!visible||blocked||(!turn&&!cut&&(x-f.x)**2+(z-f.z)**2>17**2)){
        if(kit)kit.group.visible=false;
        return blocked?hidden:original;
      }
      kit??=lot.kit=install(lot);
      if(!kit)return original;
      kit.group.visible=true;
      const {geometry,plinth,sill,casing}=kit.shape;
      if(cut)geometry.setDrawRange(homes.frontCut?.(a)?sill:casing,Infinity);
      else geometry.setDrawRange(0,plinth);
      kit.left.visible=!cut;
      kit.left.rotation.y=(a.spec.single?1.62:PI*.5)*(turn||0);
      if(kit.right){
        kit.right.visible=!cut;kit.right.rotation.y=-PI*.5*(turn||0);
      }
      return cut?hidden:swap[f.id];
    };
  }
  return {register,envelope,view};
})();
