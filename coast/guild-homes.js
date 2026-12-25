"use strict";

// Both guild packets project the original scans onto the same two WebP
// sheets. A nearby door reuses that sheet, including the jambs and furniture.
// No new street atlas or model request is needed to open the shop.
globalThis.GuildHomes=(()=>{
  const {sin,cos,min,max,abs,PI}=Math;
  const clamp=(x,lo,hi)=>max(lo,min(x,hi));
  const iw=3.65,depth=2.60,front=2.76,height=3.24;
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
      const entry=entrance(lot,gate,city);
      const yaw=lot.yaw+(entry?.rear?PI:0),c=cos(yaw),s=sin(yaw);
      const single=gate.id==="cottage",jamb=single?.755:1.34,head=single?2.67:2.92;
      const panel=entry?(entry.left?-1:1)*abs(gate.x):gate.x;
      const south=single?1+Math.sign(panel):panel<0?4:3;
      const u=[-2.1,0,2.1,0,-1.85][south],door=panel+(single?.08*gate.w:0);
      // Match the photographed opening, subject to the width of the old
      // perimeter. The mill's sails overhang a much narrower lower floor.
      const halfWidth=(id==="mill"?8.26:w)*.5,span=halfWidth-.36;
      const crest=parts.reduce((high,p)=>["clay","roof","ridge","spire"].includes(p.id)?max(high,p.y+p.h):high,0);
      const roofline={x:lot.x+origin,z:lot.z,w:halfWidth,d:d*.5,base:y,sy:(crest||h)/7.5};
      const k=min(1.42,span/iw,(d-.36)/(front+depth),(span-door+.33)/(iw-u),(span+door+.33)/(iw+u),
        max(.92,gate.w*(single?.275:.55)/(2*jamb)));
      const ox=clamp(door-u*k,iw*k-span,span-iw*k),oz=d*.5-front*k;
      const x=lot.x+ox*c+oz*s,z=lot.z-ox*s+oz*c;
      const level=(a,b)=>city.height(x+k*(a*c+b*s),z+k*(b*c-a*s));
      const base=max(level(u,front),level(u-jamb,front),level(u+jamb,front))+.055;
      // Keep the tallest moving character clear of the lintel on short
      // frontages. The photo above the door absorbs the extra height.
      const sy=clamp((y+gate.h-base)*.755/head,max(.9,2.68/head),min(1.43,k*1.11+.01));
      const spec={w:3.76,d:front,iw,id:depth,jamb,hinge:2.66,floor:0,height,apron:front+.56/k,u,single};
      const variant=(id==="timber"||id==="stone")&&j%5!==0?2:(j+Math.round(abs(x+z)))%2;
      const face={id:gate.id,x,z,lo:(y-base)/sy,hi:(y+gate.h-base)/sy,
        left:(panel-ox-gate.w*.5)/k,right:(panel-ox+gate.w*.5)/k,head};
      register(row,{region:"guild",x:x+origin,z,yaw,base,k,sy,spec,south,entry,face,roofline,plans,variant});
    }
  }

  // The old wall scans have complete backs, and a street can slope by a
  // metre under a shop. Clip only the volume occupied by the loaded floor
  // and lining. The street in front, the next lot and the atlas are untouched.
  function envelope(T,homes){
    const basis={value:new T.Vector4()},top={value:0};
    function update(p,atlas){
      top.value=0;
      if(atlas||!homes.angle)return;
      for(const a of homes.near(p.x,p.z)){
        if(a.region!=="guild"||!homes.angle(a))continue;
        basis.value.set(a.x,a.z,a.c/a.k,a.s/a.k);
        top.value=a.base+a.sy*height+.02;
        break;
      }
    }
    function clip(shader){
      shader.uniforms.shopBasis=basis;shader.uniforms.shopTop=top;
      shader.fragmentShader=`
        uniform vec4 shopBasis;
        uniform float shopTop;
      `+shader.fragmentShader.replace("#include <clipping_planes_fragment>",`
        #include <clipping_planes_fragment>
        if(shopTop>0.){
          vec3 wp=cameraPosition-vViewPosition*mat3(viewMatrix);
          vec2 q=wp.xz-shopBasis.xy;
          vec2 shopLocal=vec2(dot(q,vec2(shopBasis.z,-shopBasis.w)),dot(q,shopBasis.wz));
          if(wp.y<shopTop&&abs(shopLocal.x)<3.675&&abs(shopLocal.y)<2.625)discard;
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
    const {vertex,index,box,geometry}=joinery(T,scan);
    const {left,right,head,lo,hi}=a.face,{u,jamb,single}=a.spec;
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
    for(const x of [l-width,r])box(x,x+width,0,head,2.543,2.757,side);
    const over=single?width+.01:0;
    box(l-over,r+over,head,head+(single?.18:.077),2.537,2.77,cap);
    for(const x of [l-width+.028,r+.022]){
      box(x,x+width-.05,.025,head-.012,2.526,2.557,side);
      box(x-.024,x+width-.025,.016,.26,2.503,2.565,side);
    }
    const sill=index.length,rail=single?[84,468,494,496]:[56,528,143,550];
    const foot=min(lo-.18,-.29);
    box(l-.092,r+.092,foot,-.005,depth-.008,front+.11,rail);
    box(l-.137,r+.137,foot,-.072/a.sy,front+.101,a.spec.apron-.043,rail);
    // The last strips support the exposed floor in cutaway views. Keep
    // the casing when the south wall is the far wall of the room.
    const plinth=index.length;
    for(const x of [-iw-.068,iw-.005])box(x,x+.073,foot,.05,-depth-.057,depth+.057,side);
    box(-iw,iw,foot,.05,-depth-.056,-depth+.009,rail);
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
      if(!shapes.has(id))shapes.set(id,[leaf(T,a,scan,1),a.spec.single?null:leaf(T,a,scan,-1)]);
      const leaves=shapes.get(id);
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
