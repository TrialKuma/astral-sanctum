"use strict";

// South harbour cottages use one body scale, from the paving to the eaves.
// Each furniture mesh has its own floor-centred pivot in game units.
globalThis.HarborHomesLayout=floor=>[0,1].map(variant=>{
  const side=variant?1:-1; // bed and workbench side
  const fittings={},blocks=[],lights=[];
  function place(part,x,z,w,d,h){
    fittings["Room"+variant+"_"+part]=[x,z];
    if(h)blocks.push([x,z,w,d,0,h]);
  }
  function lamp(x,y,z,tone,power,r){
    lights.push([x,floor+y,z,tone,power,r]);
  }
  // Under the two side windows leave .26 for the curtains and sills.
  // The bed still has 2.68 between posts for a 2.46 standing figure.
  place("Berth",side*3.20,-1.19,1.40,2.98,1.14);
  const desk=-side*3.455,tableZ=variant?-1.63:-1.55;
  place("Table",desk,tableZ,.89,1.86,variant?1.45:1.56);
  place("Stool",-side*2.67,tableZ+.17,.57,.58,.66);
  // Keep the central rug and aisle free to reach every station. The
  // two diners face each other across the table by the front window.
  place("Rug",0,-.21);
  const dining=-side*3.13;
  place("Dining",dining,1.43,1.46,1,1.55);
  place("SeatA",dining,.55,.60,.60,.64);
  place("SeatB",dining,2.31,.60,.60,.64);
  lamp(dining+.47,1.29,1.19,0xffc277,.91,2.52);
  // Tall storage stays on the solid wall between windows. The front
  // half of the other side wall is reserved for the family's trade.
  if(variant){
    place("North_Cabinet",-.08,-2.45,1.95,.72,2.88);
    place("Cargo",1.74,-2.29,.93,.72,1.08);
    place("East_Stores",3.56,1.56,.88,2.08,2.53);
    lamp(.52,2.22,-2.39,0xffc16b,1.16,2.57);
    lamp(1.45,.87,-2.32,0xffd297,.86,2.39);
  }else{
    place("North_Mantel",.09,-2.47,1.85,.73,2.70);
    place("Creel",-1.67,-2.29,.97,.70,1.02);
    place("West_Netbench",-3.56,1.56,.88,2.08,2.25);
    lamp(.09,.52,-2.01,0xff9854,1.34,2.65);
    lamp(desk-.21,1.53,tableZ+.52,0xffc987,.94,2.53);
  }
  return {name:variant?"归航商舍":"渔火人家",fittings,blocks,lights};
});
