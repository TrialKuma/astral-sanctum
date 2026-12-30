'use strict';
// Only matrices of UV-mapped assets live here. All dimensions are
// metres, the centreline of a tread and the rider share one coordinate frame.
(function(factory){
 if(typeof module==='object')module.exports=factory(require('./walk.js'));
 else window.LusgateLayout=factory(SunWalk);
})(function(V){
 const {PI,cos,sin,hypot,abs,round,ceil}=Math;
 const M=(x,y,z,a=0,sx=1,sy=sx,sz=sx)=>[sx*cos(a),0,sz*sin(a),x,0,sy,0,y,-sx*sin(a),0,sz*cos(a),z,0,0,0,1];
 const {cx,unit,rise,stops}=V,R=stops[3];
 function build(exterior=[],masonry=false){
  const rows=[];
  let batch='ground';
  const item=(key,m,id=batch)=>rows.push([key,m,id]);
  const put=(key,...args)=>item(key,M(...args));
  function paving(x,y,z,w=5,d=5,h=.31,a=0){
    put('paving',x,y,z,a,w/5,h/.31,d/5)
  }
  // Set a scanned stone course upright with its dressed side toward the visitor.
  function wall(x0,z0,x1,z1,b,t,depth=.28){
    const dx=x1-x0,dz=z1-z0,L=hypot(dx,dz);
    item('paving',[dx/5,-dz/L*depth/.31,0,(x0+x1)/2, 0,0,-(t-b)/5,(t+b)/2, dz/5,dx/L*depth/.31,0,(z0+z1)/2, 0,0,0,1]);
  }
  function slab(x0,x1,z0,z1,h,thick=.31){paving((x0+x1)/2,h,(z0+z1)/2,x1-x0,z1-z0,thick)}
  function passage(z0,z1,x0,x1,y0,y1,w,thick=.31){
    item('paving',[w/5,0,(x1-x0)/5,(x0+x1)*.5, 0,thick/.31,(y1-y0)/5,(y0+y1)*.5, 0,0,(z1-z0)/5,(z0+z1)*.5, 0,0,0,1]);
  }
  put('hill',0,0,0);
  for(let i=0;i<22;i++){
    const z=9+i*5,a=V.road(z),b=V.road(z+5);
    passage(z,z+5,a.x,b.x,a.y,b.y,5.04);
    for(const side of [-1,1]){
      item('sill',[.38/5,0,(b.x-a.x)/5,(a.x+b.x)/2+2.706*side, 0,.269/.31,(b.y-a.y)/5,(a.y+b.y)/2+.031, 0,0,1,z+2.5, 0,0,0,1]);
    }
  }
  for(let z=-31;z< -6;z+=5)slab(-2.52,2.52,z,z+5,0);
  slab(-2.52,2.52,6,9,0);
  for(const s of [-1,1])put('sill',2.706*s,.031,7.5,0,.38/5,.269/.31,3/5);
  // The end of the street continues up the hill behind the player.
  for(let i=0;i<4;i++){
    const z=119+i*5,a=V.road(z),b=V.road(z+5);
    passage(z,z+5,a.x,b.x,a.y,b.y,5.04);
  }
  batch='arch';
  put('arch',0,0,0);
  for(let n=0;n<6;n++){
    const t=(n+.5)*167/6;
    put(n<2?'waterway':'backarcade',-9.79-t,.005*(t+9.79),3.83);
  }
  put('waterends',-9.79,.04895,3.83);
  // Dress the traced openings with the entrance's own carved jamb and arch.
  // Preserve the view from the riders' eye level at every turn.
  for(const side of [-1,1]){
    for(let j=0;j<10;j++){
      batch='returns:'+j;
      const y=rise*j+(j?3.0:4.18);
      put('portal',cx,y,side*5.862,side>0?0:PI,1.276,j?1.14:.89,.56);
      put('sill',cx,y+.085,side*5.932,0,.944,.953,.23);
      if(j===3||j===6){
        const f=j*rise;
        put('rail',5.68,f+.43,side*6.105,side>0?0:PI,1.082,.988,1.02);
        put('sill',5.68,f+.444,side*5.985,0,.818,1.12,.26);
        put('portal',5.68,f+.358,side*5.862,side>0?0:PI,1.458,.963,.59);
      }
    }
  }
  batch='spandrels';
  // The four high reveals sit on the rising shoulder of the measured span.
  for(const side of [-1,1]){
    for(const [x,y,w] of [[16.54,66.45,9.81],[26.37,70.59,9.61],[126.19,70.74,9.68],[135.86,66.66,9.45]]){
      put('portal',x,y,side*5.519,side>0?0:PI,w/3.48,(77.29-y)/4.18,1.037);
      put('sill',x,y+.17,side*5.804,0,(w+.14)/5,1.39,.353);
    }
  }
  // Interlocking galleries in the pier. +Z is the south entrance.
  batch='entry';
  for(const side of [-1,1]){
    put('portal',0,0,side*5.865,side>0?0:PI,1.025,1.006,.74);
    if(side>0){
      wall(-1.26,6.04,1.17,3.33,-.08,4.045);
      wall(3.69,3.33,1.26,6.04,-.08,4.045);
      passage(3.33,6,2.43,0,-.006,-.006,2.725);
      passage(3.28,6.1,2.48,-.065,4.24,4.24,3.12,.235);
    }else{
      wall(1.17,-3.33,-1.26,-6.04,-.08,4.045);
      wall(1.26,-6.04,3.69,-3.33,-.08,4.045);
      passage(-6,-3.33,0,2.43,-.006,-.006,2.725);
      passage(-6.1,-3.28,-.065,2.48,4.24,4.24,3.12,.235);
    }
    slab(1.1,3.8,Math.min(0,side*3.36),Math.max(0,side*3.36),.001);
    // A medallion, set flush, at each side of the lower vaulted entry.
    put('crest',0,.005,side>0?7.79:-9,side>0?0:PI,side>0?.239:.47,.55,side>0?.239:.47);
  }
  wall(3.68,-3.34,3.68,3.34,-.04,4.04,.325);
  slab(1.09,3.88,-3.38,3.38,4.26,.27);
  for(const s of [-1,1])slab(.77,1.108,Math.min(s*.002,s*.948),Math.max(s*.002,s*.948),0);
  put('urn',-2.073,.002,6.58,.61,.87);
  put('urn',-1.84,.002,7.18,.51,.58);
  put('urn',1.954,.002,-6.644,-2.3,.83);
  put('urn',3.321,.003,2.67,-PI/2,.64);
  put('ivy',-.72,4.165,6.58,0,.84,1.175,1.31);
  put('ivy',.95,4.175,6.573,0,.57,.843,1.19);
  put('ivy',-1.09,4.126,-6.566,PI,.55,.811,.91);
  put('lantern',-2.031,2.936,5.848,-.081,1.23);
  put('lantern',2.031,2.936,5.848,.081,1.23);
  put('crest',2.45,.008,0,PI*.5,.218,.3,.218);
  // Extend the first landing to the paved foot of the brushed-stone stair.
  put('crest',cx,-.019,0,0,1.007,1.1,1.007);
  for(const side of [-1,1])put('lantern',3.652,2.63,side*1.63,-PI/2);
  const landings=[0,12,24,40];
  for(let n=0;n<=40;n++){
    const h=n*unit,theta=n*PI/2;
    batch='stairs:'+Math.floor(n/4);
    put('landing',cx,h,0,-theta);
    if(n<40){
      put('flight',cx,h,0,-theta);
      put('baluster',cx,h,0,-theta);
    }
    if(!landings.includes(n))put('guard',cx,h,0,-theta);
    else{
      const i=landings.indexOf(n);
      // Bridge footing encloses the vertical pocket of the lowered barrier.
      put('socket',cx+2.1185,h-.012,0);
      slab(cx+4.645,2.15,-.912,.912,h-.006,.37);
      if(i===1||i===2){
        for(let k=0;k<2;k++){
          slab(1.655+3.65*k,5.305+3.65*k,-2.14,2.14,h);
          slab(1.47+3.74*k,5.21+3.74*k,-2.3,2.3,h+5.093,.282);
        }
        for(const s of [-1,1]){
          put('balcony',5.70,h,s*(masonry?5.829:6.044),s===1?PI:0,1,1,masonry ? .9464:1);
          put('lantern',8.896,h+2.64,s*1.13,-PI/2);
        }
        wall(8.98,-2.135,8.98,2.135,h-.05,h+4.88,.2);
        put('urn',8.518,h+.003,(i===1?-1:1)*1.43,-1.24,.79);
        put('crest',5.61,h+.006,0,0,.364,.7,.364);
      }
    }
  }
  // Each turn meets a different side of the tower. Register the high windows
  // to the step below each reveal, and finish the final course at the parapet.
  for(let k=0;k<8;k++){
    const a=PI*k/4,open=k===2||k===4||k===6;
    const offset=0;
    for(let j=0;j<10;j++){
      const y=offset+j*rise,y2=Math.min(R,y+rise),h=y2-y;
      batch='wall:'+j;
      if(k===0&&(j===0||j===3||j===6)){
        put('threshold',cx,y,0);
        put('block',cx,y+5.93,0,0,1,3.986,1);
      }else if(open){
        put(k===4?'west':'window',cx,y,0,-a,1,h/rise,1);
      }else{
        put('niche',cx,y,0,-a);
        put('block',cx,y+4.65,0,-a,1,4.928,1);
      }
      if(k%2===1&&k%4===1){
        const l=y+k*rise/8+2.59;
        if(l<R-.38)put('lantern',cx+4.65*cos(a),l,4.65*sin(a),-a-PI/2,.88);
      }
    }
  }
  // Counterweight guides, spaced to clear the moving handrails and stair nosing.
  for(let i=0;i<42;i++){
    batch=i>=40?'patrol':'line:'+Math.floor(i/4);
    for(const sx of [-1,1])for(const sz of [-1,1]){
       put('guide',cx+sx*1.29,i*unit,sz*1.72,sz*PI/2);
    }
  }
  batch='patrol';
  put('crown',cx,R,0);
  put('cornice',0,0,0);
  put('watch',152,R,0);
  put('belfry',152,R,0);
  // Curved rim and return at the last landing.
  for(let n=1;n<10;n++)put('guard',cx,R,0,-n*PI/5,1.843,1.13,1.843);
  const height=R+.004;
  slab(1.19,5.62,-2.57,2.57,height);
  slab(5.62,10,-3.51,3.51,height);
  for(let m=0;m<32;m++){
    const u=10+m*142/32,b=u+142/32;
    slab(u,b,-3.51,3.51,height,.2);
  }
  for(const s of [-1,1]){
    for(let i=0;i<40;i++)put('rail',10+3.55*(i+.5),R,s*3.36,s>0?PI:0);
    put('rail',7.81,R,s*3.36,s>0?PI:0,1.24,1,1);
    put('rail',3.4,R,s*2.44,s>0?PI:0,1.26,1,1);
    put('rail',5.56,R,s*2.935,PI/2,.329,1,1);
  }
  put('crest',8.2,height+.009,0,0,.512,.7,.512);
  // Trim above head level. The two through-balconies and stair lights stay open.
  if(masonry){
   for(const side of [1,-1]){
    const angle=side===1?0:PI;
    const vine=(x,y,d,w,h)=>put('ivy',x,y,side*d,angle,w/2.5,h,Math.max(1.06,h*.83));
    const pot=(x,y,d,s)=>put('urn',x,y,side*d,angle+.13*x,s);
    batch='garden:0';
    for(const [i,y]of [8.795,32.375,55.961].entries()){
     batch='garden:'+(10+i);
     const b=side===1?[1,0,1][i]:[0,1,1][i];
     vine(b?3.34:6.98,y+1.219,7.292,3.63,i===0?1.912:2.481);
     vine(b?5.53:4.524,y+1.11,7.337,2.504,.97);
     if(b)pot(7.353,y+.997,6.938,1.165);
     else pot(2.6,y+.995,6.941,1.379);
    }
    for(const [i,y]of [23.58,47.16].entries()){
      batch='garden:'+(14+i);
      vine((i?4.055:7.476),y+1.36,7.84,2.754,1.83);
    }
    batch='garden:1';
    for(const y of [6.519,31.827]){
      for(const dx of [-4.745,4.512]){
        const h=dx<0?(y>15?5.68:4.42):3.852;
        put('spire',152+dx,y+1.458,side*7.42,.2*dx,h);
      }
      const bias=y<15?-1:1;
      vine(152+3.848*bias,y+1.878,8.42,5.46,3.63);
      vine(152+.344*bias,y+1.77,8.401,3.684,1.763);
      vine(152-4.73*bias,y+1.831,8.433,2.874,2.365);
    }
    batch='garden:2';
    for(const sign of [1,-1]){
     const cx=76+sign*(76-12.919);
     vine(cx+sign*1.35,57.727,5.642,3.56,2.742);
     vine(cx-sign*.672,57.632,5.706,2.234,1.493);
     vine(cx-sign*4.966,67.006,5.138,3.432,2.287);
     pot(cx-sign*1.96,56.801,4.68,1.393);
    }
    for(const [x,y,h]of [[-4.643,11.04,1.206],[-3.979,42.49,1.927],[-2.811,66.04,1.401]]){
     batch='garden:7';
     vine(x,y,6.832,2.18,h);
    }
   }
  }
  batch='distant';
  for(const [key,x,y,z,a,sx,sy=sx,sz=sx,tag=batch] of exterior) item(key,M(x,y,z,a,sx,sy,sz),tag);
  return masonry?rows.filter(([key,m,band])=>band!=='spandrels'&&!band.startsWith('returns:')):rows;
 }
 return {M,build};
})
