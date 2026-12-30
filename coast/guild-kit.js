"use strict";

// Layouts describe the placement of local, independently textured scans.
// A component is positioned at the centre of its bottom face, in metres.
// An empty entry represents a single asset (for example a covered handcart).
const GuildKit=(()=>{
  const half=Math.PI/2,turn=Math.PI;
  const parts={
    cart:["wagon"],stall:["booth"],
    arch:["entry","aisle"],
    gate:["entry","fort","banner","ridge","spire","aisle"],
    tower:["fort","spire","ridge"],
    parapet:["fort"],
    hall:["arches","doors","banner","ridge","aisle","spire"],
    clock:["fort","doors","arches","ridge","spire","clockface","banner"],
    arcade:["arches","doors","ridge","balcony","canopy","aisle"],
    timber:["upper","lower","clay","cottage","dormer","roof","hearth"],
    stone:["lower","arches","cottage","ridge","roof","dormer","balcony"],
    store:["panel","clay","cottage","hearth","canopy"],
    merchant:["lower","cottage","upper","clay","balcony","canopy","dormer"],
    inn:["lower","cottage","upper","roof","balcony","hearth","canopy","dormer"],
    mill:["lower","cottage","upper","wings","ridge"],
    works:["panel","lower","industry","hearth","doors","clay","ridge"],
    bar:["roof","entry","lower","upper","sign","balcony","canopy","dormer"]
  };
  const all=[...Object.keys(parts),"interior","arbor","cypress","elm","outcrop","grove","pines","crag"];
  function layout(kind,w,h,d,variant=0,entry,home){
    const result=[];
    function put(id,x,y,z,width,height,depth,yaw=0,tint=0xffffff,detail=false){
      result.push({id,x,y,z,w:width,h:height,d:depth,yaw,tint,detail});
    }
    const roofTints=[0xffffff,0xfcc9a7,0xd5e6ec,0xffeadb,0xe0d2fc,0xd8eadd];
    const wash=roofTints[variant%roofTints.length];
    // Top and bottom timbers overlap slightly across adjacent bays. Corners
    // retain the actual thickness of the front and end panels.
    function walls(id,width,depth,base,rise,n,m,opts={}){
      const {cx=0,cz=0,front=[],back=id,tint=0xffffff,thick=.58}=opts;
      const W=width/n,D=(depth-thick*1.4)/m;
      for(let i=0;i<n;i++){
        const x=cx+(i-(n-1)/2)*W;
        // The mesh extends farther to the right than to the left of the opening.
        const face=front[i]||id;
        // The arch scan includes the projecting lanterns. Its stone jambs
        // sit 16 cm behind their tips. Bring the jambs up to the runner.
        const arch=face==="entry";
        put(face,x+(arch?.019*W:0),base,cz+(depth-thick)*.5+(arch?.16:0),W*1.048,rise+.08,thick,0,tint);
        put(back,x,base,cz-(depth-thick)*.5,W*1.048,rise+.08,thick,turn,tint,true);
      }
      for(const sign of [-1,1])for(let j=0;j<m;j++)
        put(id,cx+sign*(width-thick)*.5,base,cz+(j-(m-1)/2)*D,D*1.056,rise+.08,thick,sign*half,tint,true);
    }
    // Tower and gate foundations are surveyed separately from their roofs.
    function turret(x,z,W,H,D,flag){
      const crown=H*.63;
      walls("fort",W,D,0,crown*.68,1,1,{cx:x,cz:z,thick:.96});
      walls("fort",W+.34,D+.34,crown*.5,crown*.56,1,1,{cx:x,cz:z,thick:1.06});
      put("ridge",x,crown*1.017,z,W+1.25,H*.105,D+1.25);
      put("spire",x,crown*1.1,z,W*.93,H-crown*1.1,D*.93);
      if(flag)for(const f of [-1,1])
        put("banner",x,H*.16,z+f*(D*.5+.29),W*.44,H*.33,.54,f>0?0:turn,0xffffff,true);
    }
    if(kind==="parapet"){
      put("fort",0,0,0,w,h,d);
    }else if(kind==="tower"){
      turret(0,0,w-.76,h,d-.76,false);
    }else if(kind==="gate"){
      // The arch is asymmetric. Its open span between 0.20 and 0.76 of
      // the width is centred on the surveyed 12 m lane in both directions.
      put("entry",.41,0,0,22.23,h*.46,d*.74);
      for(const x of [-10.45,10.45])turret(x,0,8.77,h,d-.82,true);
      put("ridge",0,h*.442,0,14.4,h*.124,d*.89);
      for(const f of [-1,1])
        put("aisle",0,h*.412,f*d*.446,9.26,h*.145,1.11,f>0?0:turn);
    }else if(kind==="arch"){
      put("entry",.25,0,0,w,h*.76,d*.58);
      put("aisle",0,h*.735,0,w*1.04,h*.265,d*.83);
    }else if(kind==="hall"){
      // Recessed wings flank a central projecting double-height portico.
      const portico=w*.327,wing=(w-portico)/2;
      for(const f of [-1,1]){
        const x=f*(wing+portico)*.49;
        walls("arches",wing+.28,d-2.6,0,h*.287,2,2,{cx:x,cz:-1.1,thick:.91});
        walls("arches",wing+.46,d-2.37,h*.278,h*.311,2,2,{cx:x,cz:-1.1,thick:1});
        put("ridge",x,h*.554,-1.1,wing+1.42,h*.208,d-1.19);
        put("spire",f*w*.334,h*.704,-1.26,6.18,h*.357,6.18);
        put("banner",f*w*.335,h*.142,d*.5-1.97,2.34,h*.381,.61);
      }
      walls("arches",portico+.28,d,0,h*.411,1,2,{front:["doors"],thick:1.4});
      walls("arches",portico+.5,d+.18,h*.399,h*.314,2,2,{thick:1.04});
      put("ridge",0,h*.669,0,portico+1.89,h*.31,d+1.2);
      put("aisle",0,h*.68,d*.54,portico+3.04,h*.252,2.14);
    }else if(kind==="clock"){
      walls("arches",w,d,0,h*.318,1,1,{front:["doors"],thick:1});
      walls("fort",w-.48,d-.48,h*.291,h*.345,1,1,{thick:1.22});
      put("ridge",0,h*.614,0,w+1.37,h*.127,d+1.37);
      put("spire",0,h*.696,0,w*.76,h*.304,d*.81);
      const dia=w*.619;
      for(let j=0;j<4;j++){
        const a=j*half;
        put("clockface",Math.sin(a)*w*.49,h*.456-dia/2,Math.cos(a)*d*.5,dia,dia,.95,a,0xffffff,j!==0);
      }
      for(const f of [-1,1])put("banner",f*w*.379,h*.091,d*.511,1.85,h*.219,.52);
    }else if(kind==="arcade"){
      walls("arches",w,d,0,h*.367,3,2,{front:[null,"doors"],thick:.84});
      walls("arches",w+.1,d+.16,h*.36,h*.366,3,2,{thick:.84});
      put("ridge",0,h*.69,0,w+1.44,h*.31,d+1.42);
      put("aisle",0,h*.676,d*.547,w*.493,h*.239,1.63);
      put("balcony",0,h*.328,d*.5+.68,w*.86,2.02,2.13);
      for(const f of [-1,1])put("canopy",f*w/3,h*.217,d*.5+.86,w*.308,1.39,2.22);
    }else if(kind==="bar"){
      // The west bay's axis is the collision opening at world X=36.
      walls("lower",w,d,0,4.24,3,2,{front:["entry"],thick:.75});
      walls("upper",w+.36,d+.32,4.13,3.86,3,2,{thick:.72});
      put("roof",0,7.26,0,w+1.58,4.88,d+1.82);
      put("dormer",-w/3,8.26,d*.364,4.38,3.49,4.15);
      put("dormer",w*.285,8.34,d*.38,3.64,3.16,3.97);
      put("balcony",w/6,3.52,d*.5+.6,7.57,2.22,1.92);
      put("canopy",w/6,2.55,d*.5+.86,7.66,1.32,2.13);
      put("sign",-w*.494,2.62,d*.5+.57,2.85,3.23,.62,.12);
    }else if(kind==="works"){
      // A low loading bay and a taller furnace share one continuous footprint.
      const furnace=w*.37,bay=w-furnace;
      const cx=-furnace*.5,hot=bay*.5;
      walls("lower",bay+.14,d,0,h*.362,2,2,{cx,front:["doors"],thick:.82});
      walls("panel",bay+.19,d+.06,h*.35,h*.213,2,2,{cx,thick:.71});
      put("clay",cx,h*.538,0,bay+1.24,h*.246,d+1.24);
      walls("panel",furnace+.16,d,0,h*.351,1,2,{cx:hot,thick:.7});
      walls("panel",furnace+.26,d+.17,h*.342,h*.349,1,2,{cx:hot,thick:.84});
      put("industry",hot,h*.326,d*.5+.677,furnace*.703,h*.368,1.42);
      put("ridge",hot,h*.661,0,furnace+1.12,h*.175,d+1.41);
      put("hearth",hot,h*.662,-d*.197,furnace*.56,h*.42,d*.291);
      put("hearth",cx-bay*.22,h*.55,-d*.18,2.41,h*.369,2.12);
    }else if(kind==="mill"){
      const base=8.26;
      walls("lower",base,d,0,h*.311,2,2,{front:["cottage"],thick:.75});
      walls("upper",base-.44,d-.48,h*.298,h*.286,2,2);
      walls("upper",base-1.15,d-1.18,h*.57,h*.228,2,2);
      put("ridge",0,h*.767,0,base+1.23,h*.233,d+.34);
      const dia=w*.832;
      put("wings",0,h*.604-dia/2,d*.5+1.05,dia,dia,1.52);
    }else if(kind==="store"){
      const n=w>13?3:2;
      walls("panel",w,d,0,h*.603,n,2,{front:n===3?[null,"cottage"]:["cottage"],thick:.74});
      put("clay",0,h*.547,0,w+1.2,h*.453,d+1.32,0,wash);
      put("canopy",w*(n===3?.32:.23),h*.352,d*.5+.58,w/n*.97,1.23,1.85);
      if(variant%3!==1)put("hearth",-w*.31,h*.679,-d*.204,1.67,h*.458,1.34);
    }else if(kind==="inn"||kind==="merchant"){
      const inn=kind==="inn";
      walls("lower",w,d,0,h*.351,3,2,{front:[null,"cottage"]});
      walls("upper",w+.26,d+.28,h*.342,h*.306,3,2);
      put(inn?"roof":"clay",0,h*.609,0,w+1.34,h*.391,d+1.38,0,wash);
      put("balcony",inn?0:w*.15,h*.29,d*.5+.59,inn?w*.878:w*.528,1.87,1.99);
      put("canopy",inn?0:-w*.315,h*.208,d*.5+.84,w*.352,1.28,2.1);
      put("dormer",inn?w*.238:-w*.262,h*.707,d*.371,3.26,2.99,3.74);
      if(inn)put("hearth",-w*.29,h*.69,-d*.212,2.22,h*.417,1.92);
    }else if(kind==="stone"){
      walls("lower",w,d,0,h*.351,2,2,{front:["cottage"]});
      walls("arches",w+.06,d+.08,h*.335,h*.369,2,2,{thick:.71});
      if(variant%3){
        put("ridge",0,h*.668,0,w+1.2,h*.332,d+1.2,0,wash);
        put("balcony",w*.218,h*.291,d*.5+.52,w*.432,1.72,1.8);
      }else{
        put("roof",0,h*.641,0,w+1.02,h*.359,d+1.27,0,wash);
        put("dormer",0,h*.712,d*.374,3.56,3.2,3.62);
      }
    }else if(kind==="timber"){
      const floors=h>8.84,roof=floors?h*.626:h*.504;
      const eaves=roof+h*.053;
      const left=entry?entry.left:variant%2;
      walls("lower",w,d,0,floors?eaves*.503:eaves,2,2,{front:left?["cottage"]:[null,"cottage"]});
      if(entry?.rear){
        // Where a stair rail occupies the whole frontage, exchange two
        // opposite lower bays. The roof, dormers and lot stay in place.
        const front=result.find(o=>o.id==="cottage");
        const back=result.find(o=>o.z===-front.z&&o.x===-front.x);
        front.id="lower";back.id="cottage";
      }
      if(floors)walls("upper",w+.22,d+.22,eaves*.49,eaves*.513,2,2);
      put(variant%5<3?"clay":"roof",0,roof,0,w+.87,h-roof,d+1.09,0,wash);
      if(variant%3===0||!floors)put("dormer",w*(variant%2?-.151:.181),eaves-.05,d*.36,2.93,2.68,3.53);
      if(variant%5===1||variant%5===4)put("hearth",-w*.269,h*.656,-d*.218,1.69,h*.444,1.54);
    }else{
      put(kind==="cart"?"wagon":kind==="stall"?"booth":kind,0,0,0,w,h,d);
    }
    if(home){
      // Keep a full lintel beneath the overhang of a shallow upper storey.
      const gate=result.find(o=>o.id===home.face.id);
      const top=home.base-home.roofline.base+2.72;
      for(const obj of result){
        if(kind==="inn"&&(obj.id==="canopy"||obj.id==="balcony"))
          obj.y+=Math.max(0,top-h*.208);
        if(kind==="merchant"&&obj.id==="balcony")obj.y=Math.max(obj.y,top);
        if(obj.id==="upper"&&gate&&obj.yaw===gate.yaw&&Math.abs(obj.x-gate.x)<obj.w*.5&&obj.y<top){
          obj.h-=top-obj.y;
          obj.y=top;
          gate.h=Math.max(gate.h,top+.08);
        }
      }
    }
    return result;
  }
  // All dimensions below are in the scan's local metres. Keep the masonry
  // with its own wall batch when roofs are cut away or the camera turns.
  function support(parts,kind,home,d,y){
    const {bottom,w,pad,tread,count,rise,level}=home.foundation;
    const put=(id,x,z,w,d,lo,hi,tint)=>parts.push({id,x,z,w,d,y:lo-y,h:hi-lo,tint,yaw:0});
    function base(z,width,depth){
      put("course",0,z,width+.27,depth+.12,Math.min(bottom,y-1.8),y-.068,0xae9986);
      put("slab",0,z,width+.34,depth+.18,y-.073,y+.009,0xcab69f);
    }
    if(kind==="hall"){
      // The hall's side wings are set back 2.4 m from the portico.
      base(-1.1,w,d-2.6);
      base(d*.5-1.11,w*.327+.26,2.22);
    }else base(0,w+(kind==="works"?.24:0),d);

    const side=home.entry?.rear?-1:1,x=home.door*home.k*side;
    const width=2*(home.spec.jamb*home.k+(kind==="hall"?.44:.215));
    for(let i=0;i<count;i++){
      const top=level-.011-rise*i/count;
      const z=side*(d*.5+pad+tread*(i+.5));
      const span=width+i*.021;
      put("slab",x,z,span-.06,tread+.008,Math.min(bottom,level-rise-.37),top-.057,0x95806f);
      put("slab",x,z,span,tread+.051,top-.06,top,0xdbc7ad);
    }
  }
  function required(ids=all){
    const set=new Set();
    for(const id of ids)for(const k of parts[id]||[id])set.add(k);
    return set;
  }

  // Instance by component across the district, including repeated wall bays.
  // A house has a single visibility decision so its pieces change together.
  function batches(T,root,model,homes,tree){
    const byPart=new Map(),lots=[],pose=new T.Object3D(),local=new T.Object3D();
    const portals=homes&&globalThis.GuildHomes?.view(T,root,model,homes);
    let pending=true,lastAtlas=false;
    const rotation=new T.Matrix4(),rotated=new T.Matrix4();
    const scanBox=new T.Box3(new T.Vector3(-.5,0,-.5),new T.Vector3(.5,1,.5));
    const partBox=new T.Box3();
    function add(id,x,z,w,h,d,yaw,y,tint=0xffffff,roll=0,variant=0,home){
      const lot={x,z,r:Math.hypot(w,d)*.5+2,h,id,bounds:new T.Box3(),home,tint};
      // Covered wagons and booths can take up most of a shop cutaway
      // when parked directly in front of the visitor's side of the roof.
      if(homes&&(id==="cart"||id==="stall"))
        lot.prop={x:x+Grande.guildX,z,c:Math.cos(yaw),s:Math.sin(yaw),w:w*.5,d:d*.5,base:y,h};
      lots.push(lot);pending=true;
      pose.position.set(x,y,z);pose.rotation.set(0,yaw,roll,"YXZ");pose.updateMatrix();
      const wash=new T.Color(tint);
      const parts=layout(id,w,h,d,variant,home?.entry,home);
      const above=parts.length;
      if(home?.foundation){
        lot.footing={};
        support(parts,id,home,d,y);
      }
      for(const [i,obj] of parts.entries()){
        if(!byPart.has(obj.id))byPart.set(obj.id,{id:obj.id,parts:[],last:[]});
        local.position.set(obj.x,obj.y,obj.z);local.rotation.set(0,obj.yaw,0);
        local.scale.set(obj.w,obj.h,obj.d);local.updateMatrix();
        const matrix=new T.Matrix4().multiplyMatrices(pose.matrix,local.matrix);
        // Scans are normalized around their base. Include every protruding
        // balcony and spire in one local envelope, even before it downloads.
        partBox.copy(scanBox);
        if(obj.id==="wings")partBox.expandByScalar(.5);
        lot.bounds.union(partBox.applyMatrix4(matrix));
        // The overhead camera always faces north. Omit the back of the
        // wall ring in that view only, accounting for the lot's own rotation.
        const hidden=obj.detail&&Math.cos(yaw+obj.yaw)<-.02;
        byPart.get(obj.id).parts.push({lot:i<above?lot:lot.footing,matrix,tint:new T.Color(obj.tint).multiply(wash),hidden});
      }
    }
    function update(x,z,hx,hz,atlas,inside=false,time=0,inFrame){
      let refresh=pending||atlas!==lastAtlas;
      const inShop=!atlas&&homes?.cutRoom?.()?.region==="guild";
      for(const p of lots){
        const dx=p.x-x,dz=p.z-z;
        let visible=!(p.id==="bar"&&inside)&&Math.abs(dx)<hx+p.r+6&&Math.abs(dz)<hz+p.r+Math.max(8,p.h)
          &&(atlas||!inFrame||inFrame(p.bounds));
        if(visible&&inShop&&p.prop&&homes.hidesProp(p.prop))visible=false;
        // A room cut removes the wall ring only. Its stairs and foundation
        // still carry the floor, including while the door swings open.
        if(p.footing&&p.footing.visible!==visible){p.footing.visible=visible;refresh=true;}
        if(p.home&&portals&&(visible||p.kit?.group.visible)){
          const face=portals(p,x,z,visible&&!atlas);
          if(face.hide)visible=false;
          if(p.gate!==face.replace){p.gate=face.replace;refresh=true;}
        }
        if(p.visible!==visible){p.visible=visible;refresh=true;}
      }
      pending=false;lastAtlas=atlas;
      for(const b of byPart.values()){
        const spin=b.id==="wings";
        if(!refresh&&!spin)continue;
        let mesh=b.mesh,count=0,dirty=false;
        for(const p of b.parts){
          if(!p.lot.visible||atlas&&p.hidden||p.lot.gate===b.id)continue;
          if(!mesh){
            const source=model(b.id,1,1,1);
            if(!source){pending=true;break;}
            b.mesh=mesh=new T.InstancedMesh(source.geometry,source.material,b.parts.length);
            mesh.name="尼布斯拉姆 · "+b.id;
            mesh.frustumCulled=false;mesh.receiveShadow=true;
            mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
            if(tree&&["cypress","elm","arbor","pines","grove"].includes(b.id))tree(mesh);
            root.add(mesh);
          }
          if(b.last[count]!==p){
            mesh.setMatrixAt(count,p.matrix);mesh.setColorAt(count,p.tint);
            b.last[count]=p;dirty=true;
          }
          if(spin){
            // The scan origin is the heel of the lower sail. Rotate about
            // the hub, retaining the same matrix in the shadow pass.
            const a=atlas?0:-time*.412;
            rotation.makeRotationZ(a);
            rotation.setPosition(.5*Math.sin(a),.5-.5*Math.cos(a),0);
            mesh.setMatrixAt(count,rotated.multiplyMatrices(p.matrix,rotation));
          }
          count++;
        }
        if(!mesh)continue;
        mesh.visible=count>0;mesh.count=count;mesh.castShadow=!atlas;
        if(dirty||spin)mesh.instanceMatrix.needsUpdate=true;
        if(dirty)mesh.instanceColor.needsUpdate=true;
      }
    }
    return {add,update};
  }
  return {all,layout,required,batches};
})();
