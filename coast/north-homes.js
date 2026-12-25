"use strict";

// The original lot still blocks NPCs and shots. Only ground-level doors join
// the player's interior system. Coordinates are metres before instance scaling.
globalThis.NorthHomes=(()=>{
  const store={w:3.22,d:2.63,iw:2.64,id:1.79,u:1.635,jamb:.885,hinge:1.88,
    floor:.272,height:2.57,apron:3.19,lift:2.37};
  const bay={w:2.91,d:1.99,iw:2.54,id:1.30,u:1.65,jamb:.804,hinge:1.314,
    floor:.428,height:2.66,apron:2.55};

  function heightScale(r,row){
    const {kind,x,z,y,scale}=row;
    if(row.cargoBridge||kind!=="warehouse"&&kind!=="bay"||y>r.height(x,z)+.1)return;
    // The three fronts at the exchange form one gallery. Its lower entrance
    // has a raised counter across it and no access from the street.
    if(kind==="bay"&&r.landscape.decor.some(b=>b!==row&&b.kind==="bay"&&
        Math.hypot(b.x-x,b.z-z)<.5))return;
    // Clear the tallest runner (2.56 m) plus the rise of a stride. Keep the
    // same eaves on the distant scan without changing the footprint.
    return Math.max(scale,kind==="bay"?1.075:1.15);
  }

  function register(chart,register){
    const r=chart.byId.get("north-ebisdo")?.survey;
    const decor=r?.landscape?.decor;
    if(!decor)return;
    const next=[0,0];
    for(const row of decor){
      const sy=heightScale(r,row);
      if(!sy)continue;
      const {x,z,y,yaw,scale:k}=row;
      const type=row.kind==="bay"?1:0,plans=NorthHomesLayout[type];
      register(row,{region:"north",type,spec:type?bay:store,plans,variant:next[type]++%plans.length,
        x:r.x+x,z:r.z+z,yaw,k,sy,base:y});
    }
  }
  return {register,heightScale};
})();
