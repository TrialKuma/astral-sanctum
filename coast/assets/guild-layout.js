"use strict";

// The imported furniture was modelled as three 7.30 x 5.20 display rooms.
// Keep its original pivots here. A placement is shared by the render meshes,
// contact shadows, furniture collision and the local light sources.
globalThis.GuildHomesLayout=(variant,spec)=>{
  const {iw:w,id:d,height}=spec,{max,min}=Math;
  const name=["麦穗烘坊","金线裁缝铺","河谷人家"][variant];
  const blocks=[],lights=[],units={},contacts=[],extras=[];
  function fit(key,ox,oz,x,z,k,width,depth,h){
    units[key]={x:x-ox*k,z:z-oz*k,k};
    if(h){
      contacts.push(units[key]);
      blocks.push([x,z,width*k,depth*k,0,h*k]);
    }
  }
  function lamp(key,x,y,z,tone,power,r){
    const f=units[key];
    lights.push([f.x+x*f.k,y*f.k,f.z+z*f.k,tone,power,r]);
  }
  // The hooks stay underneath the two longitudinal ceiling beams. Their
  // globes retain a round profile, even in the long workshop buildings.
  const drop=height-.15*height/3.24-.35;
  for(const side of [-1,1])
    lights.push([side*1.512*w/3.65,drop,.363*d/2.60,0xffdda3,2.6,min(8,max(5,w*.93))]);

  if(!variant){
    fit("oven",0,-2.027,0,-d+.62,1.055,2.325,1.08,3.09);
    fit("knead",-2.949,-.842,-w+.84,-d+1.93,1.20,1.151,2.635,1.407);
    fit("shelf",3.14,-1.584,w-.66,-d+1.11,1.13,.831,1.618,2.512);
    fit("bakes",2.36,-.269,w-1.54,-d+2.77,1.12,2.294,1.009,1.608);
    fit("flour",-1.734,-1.897,w<3.64?-1.27:-1.70,-d+(w<3.64?1.76:.58),1.12,.713,.789,.781);
    fit("rug",-.115,.555,0,.44,min(1.65,w*.31));
    lamp("oven",0,1.15,-1.545,0xff7f32,3.49,3.29);
  }else if(variant===1){
    fit("cabinet",0,-2.176,0,-d+.55,1.11,2.556,.759,2.671);
    fit("sewing",-2.942,-.804,-w+.91,-d+1.83,1.21,1.24,2.484,1.387);
    fit("stool",-1.967,-.821,-w+2.10,-d+1.81,1.21,.622,.628,.63);
    fit("loom",3.005,-1.192,w-.80,-d+1.56,1.17,1.03,2.25,2.27);
    fit("bust",1.664,-.279,w-2.39,-d+2.56,1.19,.895,.862,2.034);
    fit("basket",2.918,.356,w-.89,-d+3.28,1.17,.665,.566,.932);
    fit("rug",0,.08,0,.10,min(1.42,w*.30));
    lamp("sewing",-3.178,1.116,.166,0xffba5e,1.20,2.84);
  }else{
    // 3.18 m long frame, 2.85 m clear between the head and foot posts for
    // the 2.46 m standing player. The bedside lamp follows its own cabinet.
    fit("dresser",0,-2.139,0,-d+.59,1.11,2.48,.849,2.594);
    fit("bed",-2.792,-1.005,-w+1.11,-d+1.79,1.20,1.585,2.697,1.581);
    fit("night",-1.624,-1.848,-w+2.57,-d+1.60,1.16,.709,.742,1.196);
    const x=w-1.22,z=-d+1.70;
    fit("table",2.686,-1.351,x,z,1.24,1.723,1.723,1.578);
    fit("chair",1.603,-1.085,x-1.55,z+.41,1.24,.704,.695,1.191);
    fit("seat",2.628,-.236,x-.08,z+1.57,1.24,.622,.729,1.191);
    fit("rug",0,.06,0,.43,min(1.46,w*.30));
    lamp("night",-1.737,.922,-1.76,0xffb562,1.33,3.2);
  }
  // A spare bay can take a second work station or a table for customers.
  // Keep an uninterrupted path from the street to the counter.
  function extra(key,ox,oz,x,z,k,width,depth,h,yaw=0){
    extras.push({key,ox,oz,x,z,k,yaw});
    blocks.push([x,z,width*k,depth*k,yaw,h*k]);
  }
  if(w>5.3){
    if((variant===1&&spec.u>=0&&w>5.85)||variant===2){
      const x=variant===2?w-2.10:2.10-w;
      extra("sewing",-2.942,-.804,x,d-.91,1.21,1.24,2.484,1.387,Math.PI/2);
      extra("stool",-1.967,-.821,x,d-2.10,1.21,.622,.628,.63,Math.PI/2);
    }
    if(variant===0&&spec.u<=.6){
      const x=w-1.70,z=d-1.52;
      extra("table",2.686,-1.351,x,z,1.24,1.723,1.723,1.578);
      extra("chair",1.603,-1.085,x-1.55,z+.32,1.24,.704,.695,1.191);
      extra("seat",2.628,-.236,x+.08,z-1.57,1.24,.622,.729,1.191,Math.PI);
    }
    if(w>7.8&&variant===0){
      extra("bakes",2.36,-.269,3.27,-1.33,1.12,2.294,1.009,1.608);
      extra("shelf",3.14,-1.584,3.27,.88-d,1.13,.831,1.618,2.512,Math.PI/2);
      extra("dresser",0,-2.139,-3.76,.59-d,1.11,2.48,.849,2.594);
    }else if(w>6&&variant===1){
      extra("cabinet",0,-2.176,w-.55,d-1.97,1.11,2.556,.759,2.671,-Math.PI/2);
      extra("bust",1.664,-.279,w-2.20,d-1.93,1.19,.895,.862,2.034,-.63);
    }
  }
  return {name,blocks,lights,units,contacts,extras};
};
