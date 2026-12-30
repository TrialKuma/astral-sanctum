"use strict";
// Measured in the two reference scans, before applying each plot's transforms.
// The inset outline already allows for the player's shoulder. Door fields are
// x, z, sill, clear width, head height, arch rise, back face of the opening.
// deckEdge is the outer edge of the rendered floor mask at each opening,
// measured along local +Z. Recessed door leaves need not sit on that edge.
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateHomes=factory();
})(function(){
  const {min,max,abs,hypot,sin,cos,floor,PI}=Math;
  const plans={
    town:{h:0.08,deckEdge:[2.737431,2.712432],
      player:[[-4.2195,2.0501],[-1.9561,2.0146],[-1.6716,2.1342],[-1.5758,2.3094],
        [-1.2824,2.3094],[-1.1864,2.14],[-0.8981,2.0224],[2.1275,1.9918],
        [2.4091,2.0467],[2.6326,2.2635],[4.0413,2.2421],[4.1999,2.0933],
        [4.23,-2.0873],[2.4758,-2.1188],[2.2152,-2.2319],[2.0019,-2.4572],
        [-0.0186,-2.4491],[-0.4122,-2.332],[-3.5425,-2.3738],[-3.7897,-2.3029],
        [-4.1394,-2.1261]],
      doors:[[-1.43,2.71043,0.08,1.04,2.21,0,2.52],[3,2.96727,0.65,1.04,1.84,0,2.69]]},
    terrace:{h:0.2,deckEdge:[3.115147,3.989060],
      player:[[-5.918,-3.6607],[-5.8958,2.6451],[-3.235,2.6775],[-2.9448,2.7939],
        [-2.8394,3.0055],[-2.5262,3.0055],[-2.3311,2.7088],[-1.9846,2.6155],
        [-1.762,2.6322],[-1.5031,2.7902],[-1.4154,2.9337],[-1.1516,3.006],
        [-0.9482,3.1643],[0.3266,3.2291],[0.5301,3.4158],[0.5728,3.5543],
        [0.8712,3.5543],[0.965,3.3261],[1.2177,3.192],[2.6229,3.0821],
        [2.9958,3.2364],[3.1761,3.471],[5.42,3.5569],[5.3754,2.2806],
        [5.5717,1.7685],[5.5507,0.6097],[5.4823,-1.9978],[5.3369,-2.2891],
        [5.2987,-2.9501],[2.8027,-2.9608],[2.5984,-3.0723],[2.4176,-3.2973],
        [2.3825,-3.7854],[1.7199,-3.6327],[0.0349,-3.6891]],
      doors:[[-2.68,3.40653,0.25,1.08,2.24,0.41134,2.96],[0.72,3.9553,0.18,1.08,2.24,0.41134,3.63]]},
    hall:{h:0.235,
      player:[[-0.86,4.21],[-0.9,3.26],[-1,2.08],[-1.11,1.43],[-1.18,0.16],[-1.26,-0.45],[-1.52,-0.72],
        [-1.99,-0.74],[-2.08,-1.44],[-1.49,-1.88],[-1.42,-2.04],[1.41,-2.04],[1.455,-1.03],[0.82,-1.03],[0.625,-0.77],
        [0.28,-0.67],[0.162,-0.07],[0.245,1.19],[0.415,1.71],[0.48,3.55],[0.58,3.88],[0.226,4.21]],
      doors:[[-0.1005,5.2908,0.1511,1.199,2.4699,0.34,5.07]]}
  };
  function inside(outline,x,z){
    let odd=false;
    for(let i=0,j=outline.length-1;i<outline.length;j=i++){
      const [u,v]=outline[i],[s,t]=outline[j];
      if((v>z)!==(t>z)&&x<(s-u)*(z-v)/(t-v)+u)odd=!odd;
    }
    return odd;
  }
  // Positions for furniture use world metres, not the scale of the building.
  // A narrow terrace and a large street house therefore use identical beds.
  function furnish(h){
    const pieces=[];
    const {type,sx,sz,role,index}=h;
    const add=(model,x,z,a,width,depth,scale=1,action="")=>{
      pieces.push({model,x,z,a,scale,w:width*scale*.5,d:depth*scale*.5,c:cos(a),s:sin(a),action});
    };
    if(type==="hall"){
      add("lu-bench",-2.239,.851,PI/2,2.28,.79,.823);
      add("lu-bench",-2.108,3.332,PI/2,2.28,.79,.836);
      add("lu-bench",1.178,.794,-PI/2,2.28,.79,.787);
      add("lu-bench",1.735,3.427,-PI/2,2.28,.79,.82);
      add("lu-cartography",-.025,-2.45,0,2,1,1.15,"chart");
      add("urn",-1.66,-2.56,.17,.8,.8,.7);
      add("urn",1.64,-2.64,.21,.8,.8,.72);
      return pieces;
    }
    const row=type==="terrace";
    const left=-(row?5.87:4.19)*sx,right=(row?5.28:4.13)*sx;
    const far=-(row?3.04:2.13)*sz;
    const flip=(index%2)?1:-1;
    if(role==="saddler"){
      add("lu-workbench",0,far+.48,0,2.14,.78,1,"tools");
      add("lu-bench",left+.36,-.35,PI/2,2.26,.71,.82);
      add("lu-dresser",right-.43,-.48,-PI/2,1.75,.62,.94);
      add("urn",right-.49,.98,-.26,.76,.8,.65);
    }else if(role==="charts"){
      add("lu-cartography",0,-.64,-.15*flip,2,1,.96,"chart");
      add("lu-dresser",left+.45,-.75,PI/2,1.74,.6,1);
      add("lu-bench",right-.37,-.37,-PI/2,2.26,.71,.85);
      add("urn",left+.48,1.05,-.43,.78,.7,.7);
    }else{
      const bedside=flip===1?left+1.16:right-1.16;
      add("lu-bed",bedside,far+.68,0,2.12,1.21);
      const dresser=flip===1?right-1.06:left+1.06;
      add("lu-dresser",dresser,far+.36,0,1.744,.6,.96);
      if(index%3!==1)add("lu-bench",left+.38,.58,PI/2,2.26,.71,.72);
      add("urn",.13,far+.48,.27,.74,.75,.86);
    }
    return pieces;
  }
  function house(data,slot){
    const [type,x,y,z,a,sx,sy,sz,index=slot]=data,plan=plans[type],s=sin(a),c=cos(a);
    const local=(X,Z)=>({u:((X-x)*c-(Z-z)*s)/sx,v:((X-x)*s+(Z-z)*c)/sz});
    const toWorld=(u,v)=>({x:x+sx*u*c+sz*v*s,z:z-sx*u*s+sz*v*c});
    const choice=type==="hall"?"hall":hypot(x-13.2064,z-37.8)<1||hypot(x-29.54,z-84.1)<1?"saddler":
      hypot(x+6.57,z-16.3)<.7||hypot(x-8.6,z+21.8)<1||z< -75&&index%8===3?"charts":"home";
    const district=z< -23?"上城":x< -32?"引水廊":z>75?"马场":x>38?"东坡":"拱脚";
    const name=({hall:"守望厅",saddler:"鞍具工坊",charts:"制图室"})[choice]||district+["小院","人家","石屋","民居"][index%4];
    const h={index,type,x,y,z,a,sx,sy,sz,s,c,local,toWorld,plan,name,role:choice,level:y+sy*plan.h};
    h.pieces=furnish(h);
    h.doors=plan.doors.map(([u,v,l,width,height,rise,cut],i)=>{
      const at=d=>toWorld(u,v+d/sz);
      const cap=y+sy*l,high=type==="town"&&i===1;
      // The measured right-hand threshold is raised. Both sides use the
      // same course schedule for the stone instances and for foot contacts.
      const depth=({hall:5.28,town:2.91,terrace:4.04})[type];
      const lead=max(.42,(depth-v)*sz+.39);
      const steps=[];
      if(type!=="hall"){
        const count=high?5:type==="terrace"?2:1;
        const run=high?.265:type==="terrace"?(lead+.12)/2:.45;
        for(let j=0;j<count;j++)steps.push({run:(j+.5)*run,length:run,top:cap-j*(l*sy+(high?.134:.073))/count});
        if(high){
          const run=min(.287,.34*sz);
          for(let j=0;j<4;j++)steps.push({run:-(j+.5)*run,length:run,top:cap-j*(cap-h.level)/4});
        }
      }
      return {index:i,home:h,u,v,l,width,height,rise,cut,at,cap,steps,lead,high,...at(0)};
    });
    return h;
  }
  function free(h,u,v){
    return !h.pieces.some(q=>{
      const x=u*h.sx-q.x,z=v*h.sz-q.z;
      return abs(x*q.c-z*q.s)<q.w+.205&&abs(x*q.s+z*q.c)<q.d+.205;
    });
  }
  const gateWidth=(d)=>d.home.type==="hall"?.205:max(.215,min(.36,d.width*d.home.sx*.5-.114));
  function passage(h,u,v){
    for(const d of h.doors){
      const run=(v-d.v)*h.sz,across=abs(u-d.u)*h.sx;
      if(run>1.38||run< -(h.type==="hall"?2:1.48)||across>gateWidth(d))continue;
      return d;
    }
  }
  function floorAt(h,u,v){
    for(const d of h.doors){
      if(abs(u-d.u)*h.sx>stepWidth(d)*.5)continue;
      const z=(v-d.v)*h.sz;
      if(h.type==="hall")return h.level+(d.cap-h.level)*max(0,min(1,(z+1.48)/.91));
      for(const t of d.steps)if(abs(z-t.run)<t.length*.5+.00001)return t.top;
    }
    return h.level;
  }
  function stepWidth(d){return max(1.18,d.home.sx*(d.width+.4))}
  function courses(h,M,rows){
    if(h.type==="hall")return;
    const band="stoop:"+floor(h.x/21)+"_"+floor(h.z/19);
    for(const d of h.doors)for(const t of d.steps){
      const pt=d.at(t.run),below=t.run<0?h.level-.025:h.y-.32;
      const m=M(pt.x,t.top,pt.z,h.a,stepWidth(d)/5,(t.top-below)/.31,t.length/5);
      rows.push(["tread",m,t.run<0?"inner-"+band:band]);
    }
  }
  // A threshold is a short passage on the same continuous collision sheet.
  // The outdoor A* never shortcuts through a dwelling or across a raised sill.
  function create(data,terrainHeight){
    // Iterate occupied homes only. Permanent parcel numbers still select the
    // same doors, furnishing and room when the street loses its outer rows.
    // A cached walker reads its transient room key as a list offset.
    // Keep that convention only for it. Parcel IDs on the houses never change.
    const legacy=globalThis.SunWalk?.world&&!globalThis.SunWalk.parcelIds;
    const byId=data.map(house),parcels=new Map(byId.map((h,i)=>[legacy?i:h.index,h])),cells=new Map();
    const roomKey=legacy?h=>byId.indexOf(h):h=>h.index;
    const get=index=>parcels.get(index);
    const cell=(x,z)=>floor(x/10)+64*floor(z/10);
    for(const h of byId)for(const d of h.doors){
      const k=cell(d.x,d.z);
      if(!cells.has(k))cells.set(k,[]);
      cells.get(k).push(d);
    }
    function closest(p,reach=2.95,accept){
      if(p.on||p.kind==="top"||p.kind==="stairs"||p.kind==="gallery")return null;
      let best=null,dist=reach;
      const k=cell(p.x,p.z);
      for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
        const set=cells.get(k+64*i+j);
        if(!set)continue;
        for(const d of set){
          const h=d.home;
          if(abs(h.level-p.y)>1.75)continue;
          const r=hypot(p.x-d.x,p.z-d.z);
          if(r>dist)continue;
          const {u,v}=h.local(p.x,p.z);
          if((v-d.v)*h.sz< -.55||abs((u-d.u)*h.sx)>2.2)continue;
          if(accept&&!accept(d))continue;
          dist=r;best=d;
        }
      }
      return best;
    }
    // The hill can rise above an exposed stoop. The room deck takes over
    // inside the opening, where the renderer cuts the hillside away.
    function contact(h,u,v,door,x,z){
      const y=floorAt(h,u,v);
      if(!door||!h.plan.deckEdge)return y;
      if(v<=h.plan.deckEdge[door.index])return max(y,h.level);
      return terrainHeight?max(y,terrainHeight(x,z)):y;
    }
    function go(p,x,z){
      const inRoom=p.kind==="room";
      const h=inRoom?get(p.home):closest(p,1.57)?.home;
      if(!h)return;
      const {u,v}=h.local(x,z),door=passage(h,u,v);
      if(door&&(v-door.v)*h.sz>door.lead)return;
      if(!inRoom&&!door)return;
      if(inRoom&&!door&&!inside(h.plan.player,u,v))return null;
      if(!free(h,u,v))return null;
      const y=contact(h,u,v,door,x,z);
      if(abs(p.y-y)>.345)return null;
      return {kind:"room",y,home:roomKey(h)};
    }
    function action(h,p){
      const q=h.local(p.x,p.z);
      let minDist=1.68,target=null;
      for(const piece of h.pieces){
        if(!piece.action)continue;
        const x=q.u*h.sx-piece.x,z=q.v*h.sz-piece.z;
        const d=hypot(max(0,abs(x*piece.c-z*piece.s)-piece.w),max(0,abs(x*piece.s+z*piece.c)-piece.d));
        if(d<minDist){minDist=d;target=piece}
      }
      return target;
    }
    function locate(x,z){
      for(const h of byId){
        if(abs(h.x-x)>12||abs(h.z-z)>12)continue;
        const {u,v}=h.local(x,z);
        const d=passage(h,u,v);
        if((d&&(v-d.v)*h.sz<d.lead||inside(h.plan.player,u,v))&&free(h,u,v))
          return {kind:"room",y:contact(h,u,v,d,x,z),home:roomKey(h)};
      }
    }
    // Plan only on the active floor. The visibility sweep keeps rounded
    // turns from cutting a table corner or jumping off the high threshold.
    function route(p,target){
      const h=get(p.home);
      if(!h||p.kind!=="room")return null;
      const sweep=(from,to)=>{
        const dx=to.x-from.x,dz=to.z-from.z,n=max(1,Math.ceil(hypot(dx,dz)/.034));
        let at=from;
        for(let i=1;i<=n;i++){
          const x=from.x+dx*i/n,z=from.z+dz*i/n,hit=go(at,x,z);
          if(!hit)return;
          if(n>4&&i>1&&i<n-1){
            const radius=.021/hypot(dx,dz);
            if(!go(at,x+dz*radius,z-dx*radius)||!go(at,x-dz*radius,z+dx*radius))return;
          }
          at={x,z,...hit};
        }
        return at;
      };
      if(sweep(p,target))return [target];
      return localPath(p,target,sweep);
    }
    // Outside, align the search grid with the doorway. Limit bends to the
    // immediate approach, so a high curb cannot trigger a trip around town.
    function localPath(p,target,sweep,frame){
      const unit=frame?.1:.112,limit=frame?2048:16000;
      const {c,s}=frame||{c:1,s:0};
      const span=hypot(p.x-target.x,p.z-target.z)+1.5;
      const moves=[[1,0],[-1,0],[0,1],[0,-1]];
      if(frame)moves.push([1,1],[-1,1],[1,-1],[-1,-1]);
      const visited=new Set([0]),points=[{...p,i:0,j:0}];
      for(let n=0;n<points.length&&n<limit;n++){
        const q=points[n];
        if(n&&hypot(q.x-target.x,q.z-target.z)<.25&&sweep(q,target)){
          let prev=q;
          const path=[target];
          while(prev.prev){path.push(prev);prev=prev.prev}
          const result=[];
          while(path.length){
            let j=0;
            while(j<path.length-1&&!sweep(prev,path[j]))j++;
            prev=path[j];path.length=j;
            result.push({x:prev.x,z:prev.z});
          }
          return result;
        }
        for(const [dx,dz] of moves){
          const i=q.i+dx,j=q.j+dz,k=i+j*512;
          if(visited.has(k))continue;
          const x=p.x+(i*c+j*s)*unit,z=p.z+(j*c-i*s)*unit;
          if(frame&&hypot(x-p.x,z-p.z)+hypot(x-target.x,z-target.z)>span)continue;
          if(!frame&&!go(q,x,z))continue;
          const hit=sweep(q,{x,z});
          if(!hit)continue;
          visited.add(k);
          points.push({i,j,x,z,...hit,prev:q});
        }
      }
      return null;
    }
    return {byId,get,closest,go,locate,action,route,localPath};
  }
  return {create,plans,inside,free,gateWidth,courses};
});
