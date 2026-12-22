"use strict";

// Each junction belongs to all streets which meet there. Keep this network
// separate from the combat simulation. It is allocated only for a live route.
function makeGuildGuide(plan,clear) {
  return makeRoadGuide(plan.roads,clear,plan.camp);
}

// The harbour has the same kind of authored junctions as the city. Check
// shortcuts against the actual walk mask, including the lighthouse and pools.
function makePortGuide(chart){
  const roads=chart.paths(chart.byId.get("port")).map(path=>({path}));
  const turn=makeRoadGuide(roads,(x,z,u,v)=>{
    const steps=Math.ceil(Math.hypot(u-x,v-z)/.65);
    for(let i=1;i<=steps;i++){
      if(!chart.walkable(x+(u-x)*i/steps,z+(v-z)*i/steps))return false;
    }
    return true;
  });
  // Cache in world metres. Orbiting and standing still never run a search.
  let px,pz,tx,tz,bend;
  return (p,target)=>{
    if(Math.hypot(p.x-px,p.z-pz)<.75&&Math.hypot(target.x-tx,target.z-tz)<.6&&
       (!bend||Math.hypot(p.x-bend.x,p.z-bend.z)>.7))return bend;
    px=p.x;pz=p.z;tx=target.x;tz=target.z;
    return bend=turn(px,pz,tx,tz);
  };
}

function makeRoadGuide(roads,clear,tavern) {
  const nodes=[],index=new Map();
  function junction(x,z){
    const key=x+","+z;
    if(index.has(key))return index.get(key);
    const node={x,z,edges:[],cost:Infinity};
    nodes.push(node);index.set(key,node);return node;
  }
  function edge(a,b){
    const d=Math.hypot(a.x-b.x,a.z-b.z);
    a.edges.push([b,d]);b.edges.push([a,d]);
  }
  for(const {path} of roads){
    let prev=junction(...path[0]);
    for(let j=1;j<path.length;j++){
      const [x,z]=path[j-1],[u,v]=path[j];
      const count=Math.ceil(Math.hypot(u-x,v-z)/7);
      for(let i=1;i<=count;i++){
        const next=i===count?junction(u,v):junction(x+(u-x)*i/count,z+(v-z)*i/count);
        edge(prev,next);prev=next;
      }
    }
  }
  // Include the room's exit even when the counter hides the end of the street.
  if(tavern){
    const door=junction(36,84.6);edge(door,junction(...tavern));
    edge(door,junction(36,79));
  }
  let goalX,goalZ;
  function solve(x,z){
    goalX=x;goalZ=z;
    const open=[];
    for(const n of nodes){
      n.cost=Infinity;
      const d=Math.hypot(n.x-x,n.z-z);
      if(d<42&&clear(n.x,n.z,x,z)){n.cost=d;open.push(n);}
    }
    while(open.length){
      let k=0;
      for(let j=1;j<open.length;j++)if(open[j].cost<open[k].cost)k=j;
      const here=open[k];open[k]=open.at(-1);open.pop();
      for(const [to,length] of here.edges)if(to.cost>here.cost+length+.0001){
        if(to.cost===Infinity)open.push(to);
        to.cost=here.cost+length;
      }
    }
  }
  let previous;
  return (x,z,u,v)=>{
    const direct=Math.hypot(x-u,z-v);
    if(direct<42&&clear(x,z,u,v))return {x:u,z:v,distance:direct};
    if(goalX===undefined||Math.hypot(u-goalX,v-goalZ)>1){solve(u,v);previous=null;}
    if(previous&&Math.hypot(previous.x-x,previous.z-z)>3&&
      Math.hypot(x-previous.startX,z-previous.startZ)<3&&clear(x,z,previous.x,previous.z))
      return {x:previous.x,z:previous.z,distance:previous.cost+Math.hypot(x-previous.x,z-previous.z)};
    // Select a visible point ahead, so the bearing leads around the corner
    // before the avatar reaches it. Never point at a street through a wall.
    let best,score=Infinity;
    for(const radius of [34,92]){
      for(const n of nodes){
        if(!isFinite(n.cost)||Math.abs(n.x-x)>radius||Math.abs(n.z-z)>radius)continue;
        const d=Math.hypot(n.x-x,n.z-z);
        // A narrow alley may only come into view at the actual turn. Dropping
        // the last corner early sends the player back to the preceding node.
        if(d>radius||d<.6&&(d<.03||!clear(n.x,n.z,u,v)))continue;
        const candidate=d+n.cost-Math.min(d,14)*.08+(d<3?3-d:0);
        if(candidate<score&&clear(x,z,n.x,n.z)){score=candidate;best=n;}
      }
      if(best)break;
    }
    if(!best)return null;
    previous={x:best.x,z:best.z,cost:best.cost,startX:x,startZ:z};
    return {x:best.x,z:best.z,distance:best.cost+Math.hypot(best.x-x,best.z-z)};
  };
}
