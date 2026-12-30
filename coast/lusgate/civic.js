"use strict";
// The same arranged models are surveyed for collision and rendered in game.
// Source coordinates follow the scan (+Z at the door, up along Y).
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateCivic=factory();
})(function(){
  const assets={"lu-hall":{"bytes":8402244,"faces":109257,"sha":"e4dc5e437e"},
    "lu-panorama":{"bytes":2205692,"faces":35584,"sha":"8306d049cb"},
    "lu-stamp":{"bytes":2706188,"faces":28799,"sha":"8ad4b6b385"},
    "lu-workbench":{"bytes":7862668,"faces":102854,"sha":"d8165a06c8"},
    "lu-dresser":{"bytes":3240812,"faces":85606,"sha":"7a140be27a"},
    "lu-bed":{"bytes":4206140,"faces":103970,"sha":"9057b873cd"},
    "lu-pergola":{"bytes":6909352,"faces":102179,"sha":"6c2dd79388"},
    "lu-cartography":{"bytes":3343428,"faces":36999,"sha":"670a36b181"},
    "lu-pot":{"bytes":4450020,"faces":42202,"sha":"1feeb56e37"},
    "lu-inner-town":{"bytes":5523260,"faces":76034,"sha":"c0c8c5d0e1"},
    "lu-inner-terrace":{"bytes":6798428,"faces":93546,"sha":"4aa01fd4bb"}};
  const {abs,sin,cos,hypot}=Math;
  const family={town:"town",backs:"town",vista:"town",terrace:"terrace",ridge:"terrace",backlane:"terrace"};
  // Collision is loaded at page start. The street meshes may arrive much
  // later, after a district update. Always dress the plots this walk uses.
  function streetPlots(town,survey){
    if(!survey?.homes)return town;
    const plots=survey.homes.filter(h=>h[0]!=="hall"),shells=town.filter(r=>family[r[0]]);
    const matches=(h,r)=>r&&family[r[0]]===h[0]&&h.slice(1,8).every((v,k)=>v===r[k+1]);
    if(plots.length===shells.length&&plots.every((h,i)=>matches(h,shells[i])))return town;
    const key=(x,z)=>x+","+z;
    const exterior=new Map(shells.map(r=>[key(r[1],r[3]),r]));
    const bases=new Map(town.filter(r=>r[0]==="podium").map(r=>[key(r[1],r[3]),r]));
    const rows=town.filter(r=>r[0]!=="podium"&&!family[r[0]]);
    for(const [i,h] of plots.entries()){
      const [type,x,y,z,a,sx,sy,sz,parcel=i]=h,at=key(x,z),r=exterior.get(at);
      if(matches(h,r)&&bases.has(at)){
        rows.push([...r.slice(0,9),parcel],bases.get(at));
        continue;
      }
      // Older surveys store the full near model's transform, and the
      // podium's two half-axes and top. Reuse the usual distant variants.
      const band="block_"+Math.floor(x/30)+"_"+Math.floor(z/34);
      rows.push([type==="town"?"backs":"backlane",x,y,z,a,sx,sy,sz,band,parcel]);
      const floor=survey.floors.find(f=>f[9]===3&&abs(f[0]-x)<.001&&abs(f[1]-z)<.001);
      if(floor)rows.push(["podium",x,floor[6],z,a,hypot(floor[2],floor[3])/2.5,
        (z<0?4:2.2)/.31,hypot(floor[4],floor[5])/2.5,band]);
    }
    return rows;
  }
  function build(town,lanes,layout,bridle,streets,survey=typeof module==="object"?null:globalThis.LusgateSurvey){
    town=streetPlots(town,survey);
    const rows=layout.build(town,true).concat(lanes,streets.rows).filter(a=>bridle.retain(...a));
    const extra=[streets,bridle];
    const joinery=typeof module==="object"?require("./trim.js"):LusgateTrim;
    const trim=joinery.build(town,layout.M);
    const returns=(typeof module==="object"?require("./returns.js"):LusgateReturns).build(town,layout.M,trim.rows);
    const fixtures=(typeof module==="object"?require("./fixtures.js"):LusgateFixtures).build(town,lanes,layout);
    rows.push(...bridle.rows,...trim.rows,...returns.rows,...fixtures.rows);
    extra.push({...trim,floors:[]});
    const homes=[];
    for(const [key,x,y,z,a,sx,sy,sz,,parcel] of town){
      if(family[key])homes.push([family[key],x,y,z,a,sx,sy,sz,parcel]);
    }
    const walls=[...fixtures.walls],trees=[],floors=[];
    for(const pack of extra){
      walls.push(...pack.walls);
      trees.push(...pack.trees);
      floors.push(...pack.floors);
    }
    for(const [kind,m,,parcel]of lanes){
      if(kind==="lu-hall"){
        const scale=m[5],a=Math.atan2(m[2],m[10]);
        const id=survey?.homes?.find(h=>h[0]==="hall")?.[8]??parcel;
        homes.push(["hall",m[3],m[7],m[11],a,scale,scale,scale,id]);
      }
      if(kind==="lu-pergola"){
        // Survey the individual posts and rear feed trough. The two bays
        // and the short open side are passable at the height of a person.
        function box(u,v,w,d,h){
          walls.push([m[3]+u*m[0]+v*m[2],m[11]+u*m[8]+v*m[10],
            w*m[0],w*m[8],d*m[2],d*m[10],m[7]+h*m[5]]);
        }
        for(const u of [-3.42,.34,3.96])box(u,1.58,.28,.16,3.22);
        box(-.07,-1.23,4.39,.42,2.82);
        box(-.835,-.445,2.245,.225,1);
        box(3.965,.2,.195,1.4,2.6);
      }
    }
    for(const [type,x,y,z,a,sx,sy,sz]of homes){
      const [u,v]=type==="hall"?[3.42,5.28]:type==="town"?[4.92,2.91]:[6.79,4.04];
      const c=cos(a),s=sin(a),w=u*sx,d=v*sz;
      walls.push([x,z,w*c,-w*s,d*s,d*c,y+sy*(type==="town"?5.54:6.73)]);
    }
    const tour=typeof module==="object"?require("./tour.js"):LusgateTour;
    const chime=(typeof module==="object"?require("./chime.js"):LusgateChime).measure;
    const b=tour.bell,c=cos(b.a),s=sin(b.a);
    function joint([x0,z0,x1,z1]){
      const u=(x0+x1)*.5,v=(z0+z1)*.5,w=(x1-x0)*.5,d=(z1-z0)*.5;
      return [b.x+c*u+s*v,b.z-s*u+c*v,w*c,-w*s,d*s,d*c];
    }
    const bellFloor=[...joint(chime.platform),b.y+chime.floor,0,0,3];
    // Survey the open archways independently; the player can stand under
    // the clapper. Keep the bridle surfaces last for the regional chart.
    floors.splice(floors.length-bridle.floors.length,0,bellFloor);
    for(const r of [...chime.pillars,chime.wheelWall])walls.push([...joint(r),b.y+4.16]);
    for(const q of tour.seals){
      rows.push(["lu-stamp",layout.M(q.x,q.y,q.z,q.a,1,1,1),"seal:"+q.id]);
      if(!q.high)trees.push([q.x,q.z,.401,q.y+1.16]);
    }
    const residential=typeof module==="object"?require("./homes.js"):LusgateHomes;
    for(const h of residential.create(homes).byId){
      residential.courses(h,layout.M,rows);
      joinery.badge(h,layout.M,rows);
    }
    return {rows,homes,walls,trees,floors};
  }
  return {assets,family,build};
});
