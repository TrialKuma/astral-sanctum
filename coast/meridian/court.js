"use strict";
// Same walk mesh as the exhibition building, with the seafront parapet
// omitted. Its plaza joins two existing routes on the guild's north shelf.
globalThis.MeridianCourt=(()=>{
  const plan=makeMeridianPlan(true);
  const x=9,z=-177,shelf=1.54+1.65*3,apron=.043;
  const roads=[
    {kind:"trade",court:true,width:6.5,path:[[75,-159],[68,-146],[55,-141],[44,-138],[x,-138],[x,z+18]]},
    {kind:"field",court:true,width:5.3,path:[[1,-206],[x,-201],[x,z-18]]}
  ];
  // The reception desks face the front door. Keep these fixtures on the
  // actual walking mesh. The receipt box faces the landing from the south wall.
  const fittings=[
    {id:"court-duty",x:3.35,z:4.72,level:0},
    {id:"cache-reception",x:-3.35,z:5.18,level:0},
    {id:"cache-receipts",x:6.15,z:10.02,q:2,level:2}
  ];
  for(const f of fittings){
    const person=f.id==="court-duty";
    plan.blocks.push({fixture:f.id,x:f.x,z:f.z,y:f.level*plan.H,w:person?.66:1.43,h:person?2:1,d:person?.66:.89,kind:"furniture"});
  }
  const ground=plan.blocks.filter(b=>b.y<2.35&&b.y+b.h>.03);
  const smooth=t=>{const v=plan.clamp(t);return v*v*(3-2*v)};
  const onPlot=(u,v,margin=0)=>Math.abs(u)<=36+margin&&v>=-24-margin&&v<=41+margin&&
    Math.abs(u)-v<=54+2*margin&&Math.abs(u)+v<=(u>0?74:71)+2*margin;
  function terrain(a,b,h){
    const d=Math.max(Math.abs(a-x)-38,z-26-b,b-z-43);
    if(d>=8)return h;
    if(d<=0)return shelf;
    const k=d/8;
    return shelf+(h-shelf)*k*k*(3-2*k);
  }
  // Cut only the finished plant survey. Do not reroll distant groves,
  // surrounding buildings or the resources which depend on the old survey.
  function reserved(a,b){
    if(onPlot(a-x,b-z,4))return true;
    if(b< -215||b> -129||a< -35||a>84)return false;
    for(const {path,width} of roads)for(let i=1;i<path.length;i++){
      const [u,v]=path[i-1],dx=path[i][0]-u,dz=path[i][1]-v;
      const t=plan.clamp(((a-u)*dx+(b-v)*dz)/(dx*dx+dz*dz));
      if((a-u-t*dx)**2+(b-v-t*dz)**2<(width/2+4.25)**2)return true;
    }
    return false;
  }
  // A bed on floor three need not have the same footprint as the dining
  // table downstairs. Test party handoffs against the saved floor.
  function canResume(point,guildX){
    const u=point.x-guildX-x,v=point.z-z,prev=point.courtHeight;
    if(!onPlot(u,v)||!Number.isFinite(prev)||prev<=0)return;
    const h=plan.floor(u,v,prev);
    return Number.isFinite(h)&&Math.abs(h-prev)<.02&&plan.clear(u,h,v);
  }
  function bind(player,guildX,previous){
    const X=guildX+x,motor=plan.create(),q=motor.p;
    let active=false,lastX,lastZ;
    function sync(){
      const u=player.x-X,v=player.z-z;
      if(!onPlot(u,v,1)){
        if(active)motor.opens.fill(0);
        active=false;q.y=0;return false;
      }
      if(!active||lastX!==player.x||lastZ!==player.z){
        Object.assign(q,{x:u,z:v,y:0});
        active=true;lastX=player.x;lastZ=player.z;
      }
      return true;
    }
    if(sync()&&canResume({x:player.x,z:player.z,courtHeight:previous},guildX))q.y=plan.floor(q.x,q.z,previous);
    function move(dx,dz){
      if(!sync())return;
      const travelled=motor.move(dx,dz,0);
      lastX=player.x=X+q.x;lastZ=player.z=z+q.z;
      return travelled;
    }
    function tick(dt){if(sync())motor.stepDoors(dt)}
    // Only the central approach on the ground floor has a clear view of
    // both towers. Looking back at the city should keep the street camera.
    function approach(sn,cs){
      if(!active||q.y>.01||q.z<=18||q.z>=38.5||Math.abs(q.x)>=21)return 0;
      const facing=(q.x*sn+q.z*cs)/Math.hypot(q.x,q.z);
      return smooth((q.z-18)/11)*smooth((38.5-q.z)/7)*
        smooth((21-Math.abs(q.x))/15)*smooth((facing-.65)/.31);
    }
    // XZ alone cannot distinguish the three floors. Carry the bearing
    // height on the expedition, never on a globally shared terrain tile.
    function surface(a,b){
      if(!active)return;
      const u=a-X,v=b-z;
      if(!onPlot(u,v))return;
      const h=plan.floor(u,v,q.y);
      if(!Number.isFinite(h))return;
      if(plan.roomAt(u,h,v))return shelf+apron+h+.10;
      const inHall=Math.abs(u)<plan.W&&Math.abs(v)<plan.D;
      const ramp=plan.stairs.some(s=>Math.abs(u-s.x)<s.w/2&&v>Math.min(s.z0,s.z1)&&v<Math.max(s.z0,s.z1)&&Math.abs(plan.rise(s,v)-h)<.025);
      return shelf+apron+h+(ramp?.115:inHall&&h===0?.053:.021);
    }
    // The gallery and the two bays are connected, but the bridges remain
    // outdoors. Use their actual walls for both camera easing and HUD culling.
    function depth(point){
      const u=Math.abs(point.x-X),v=point.z-z;
      return Math.min(Math.max(u-plan.W,Math.abs(v)-plan.D),Math.max(u-27.7,Math.abs(v+2)-5.5));
    }
    const contains=point=>depth(point)<0;
    // For a manually zoomed camera the eye itself can enter a tower even
    // though the player is outdoors. Put the eye beyond its far wall while
    // retaining exactly the requested image scale at the focus plane.
    function clearance(sn,cs,tilt,lead){
      if(active&&contains(player))return 0;
      const u=player.x-X,v=player.z-z,across=Math.abs(u*cs-v*sn),along=u*sn+v*cs;
      if(across>=41||along< -125||along>=34+lead)return 0;
      return Math.min((34+lead-along)/Math.cos(tilt),48/Math.sin(tilt))*
        smooth((41-across)/8)*smooth((125+along)/20);
    }
    return {X,Z:z,move,tick,sync,surface,approach,contains,clearance,get active(){return active},get level(){return q.y},
      get depth(){return active?depth(player):Infinity},
      get room(){return active&&contains(player)?plan.roomAt(q.x,q.y,q.z):null},
      get inside(){return active&&contains(player)},
      opens:motor.opens,location:motor.location};
  }
  return {plan,x,z,terrain,reserved,ground,bind,roads,fittings,canResume,base:shelf+apron,
    paved:(a,b)=>onPlot(a-x,b-z,-1)};
})();
