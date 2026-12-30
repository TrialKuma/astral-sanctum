"use strict";
// Registration points measured on the six UV-covered shells. Local +Z
// faces the street. Lower entrances and the upstairs stair door stay clear.
(function(factory){
  if(typeof module==="object")module.exports=factory(require("./walk.js"));
  else globalThis.LusgateTrim=factory(globalThis.SunWalk);
})(function(V){
  const {abs,sin,cos,PI,min,max,hypot,floor}=Math;
  const assets={
    "lu-stud":{bytes:952004,faces:12892,sha:"7497a6bf32"},
    "lu-compass":{bytes:1401880,faces:17367,sha:"0e71557715"},
    "lu-awning":{bytes:1702140,faces:22454,sha:"9d2ed4183e"},
    "lu-treeseat":{bytes:2395136,faces:22555,sha:"1e6e8383c8"},
    "lu-loggia":{bytes:2733816,faces:36275,sha:"d6145fd452"}
  };
  const white=["terrace","ridge","backlane"];
  // Each member of a family has its own wall depths even when the window
  // painting is shared. The first two sites are the upper window sills.
  const fronts={
    town:    [2.76,2.742,2.851,2.821,2.714,2.742,4.97,4.94],
    vista:   [2.79,2.736,2.858,2.773,2.720,2.706,4.98,4.95],
    backs:   [2.91,2.740,3.015,2.806,2.712,2.66,4.98,4.98],
    terrace: [3.763,3.780,3.397,4.434,4.284,3.38,6.68,6.63],
    ridge:   [3.782,3.778,3.380,4.478,4.203,3.35,6.68,6.64],
    backlane:[3.683,3.825,3.009,4.402,4.189,3.31,6.74,6.22]
  };
  function build(town,M){
    const rows=[],walls=[],trees=[],homes=[],doors=[];
    for(const [key,x,y,z,a,sx,sy=sx,sz=sx]of town){
      if(!Object.hasOwn(fronts,key))continue;
      const wide=white.includes(key),c=cos(a),s=sin(a);
      const h={key,wide,x,y,z,a,sx,sy,sz,c,s};
      homes.push(h);
      for(const [u,v,top]of wide?[[-2.68,3.407,2.49],[.72,3.955,2.42]]:[[-1.43,2.71,2.29],[3,2.967,2.49]]){
        doors.push([x+c*u*sx+s*v*sz,z-s*u*sx+c*v*sz,c,s,y,y+top*sy]);
      }
    }
    const fit=a=>a.map(v=>+v.toFixed(6));
    function clear(x,y,z,r,top,headroom=.18){
      for(const [u,v,c,s,base,lintel]of doors){
        if(y>lintel+headroom||top<base-.1)continue;
        const dx=x-u,dz=z-v;
        if(abs(dx*c-dz*s)>1.2+r)continue;
        const depth=dx*s+dz*c;
        if(depth>-.35-r&&depth<2.1+r)return false;
      }
      return true;
    }
    // Follow the two main climbs, then give the side lanes a single
    // flowering corner at each turn. The positions follow the house when
    // its platform moves, changes aspect or turns to face another street.
    const turns=new Map();
    for(const h of homes){
      const {x,z,a,c,s,key}=h;
      const axis=z>0?V.pathX(z):z< -31?sin((-z-31)*.086)*4.8+(-z-31)*.082:0;
      const flank=axis-x;
      const lower=z>9&&z<126,near=abs(flank)<16;
      const primary=key==="town"||key==="terrace"||lower&&near&&flank*s>4;
      const square=hypot(x-24,z-4.8)<32;
      const cross=x>24&&x<150&&abs(z-19)<10.5;
      const toLane=flank*c>0?1:-1;
      const station=floor((z+2)/11)+floor((x+3)/9);
      const mark=(station%4+4)%4;
      const band="trim:"+floor(x/23)+":"+floor(z/23);
      function attach(name,u,v,bottom,turn,w,height=w,d=w,offset=0){
        const yaw=a+turn;
        const px=x+c*u*h.sx+s*v*h.sz+sin(yaw)*offset;
        const pz=z-s*u*h.sx+c*v*h.sz+cos(yaw)*offset;
        const py=h.y+bottom*h.sy;
        const low=name==="lantern"?py-.456*height:name==="ivy"?py-height:py;
        const canopy=name==="lu-awning";
        const radius=name==="lu-loggia"?1.55*w:name==="urn"?.41*w:name==="lantern"?.14*w:name==="ivy"?1.25*w:canopy?1.55*w:.75*w;
        if(!clear(px,low,pz,radius,py+height,canopy?.075:.18))return;
        const m=M(px,py,pz,yaw,w,height,d);
        if(canopy){
          // Give the textile a steeper fall over the lane. Anchor both
          // vertical brackets at the back of the scan, z = -0.58 m.
          m[6]=(h.wide?-.177:-.153)*h.sy;
          m[7]+=.58*m[6];
        }
        rows.push([name,fit(m),band]);
        if(name==="urn")trees.push(fit([px,pz,.323*w,py+height]));
      }
      const [left,right,leaf,shade,hook,wall,west,east]=fronts[key],wide=h.wide;
      const scale=min(1.13,max(.86,h.sy));
      // The two saddlers and the map rooms at the arch share a blue
      // scalloped shade. The terrace's other door already has a tiled porch.
      const workshop=hypot(x-13.2064,z-37.8)<1||hypot(x-29.54,z-84.1)<1;
      const chart=hypot(x+6.57,z-16.3)<.7||hypot(x-8.6,z+21.8)<1;
      if(workshop||chart){
        const w=(wide?2.24:2.16)*h.sx/3.1,d=(wide?.944:.982)*scale;
        attach("lu-awning",wide?-2.89:-1.43,wide?3.355:2.708,wide?2.613:2.389,0,
          w,h.sy*(wide?.763:.617),d,(wide?.55:.567)*d);
      }
      // A projecting timber gallery fits below the upper pair of windows
      // on taller plots. The brackets and the sill use measured heights.
      const bay=wide?.84:-2.56,deck=wide?3.936:2.98;
      const balcony=!workshop&&!chart&&h.sy*deck>3.39&&
        (hypot(x-40.57,z+31.13)<.3||Math.abs(sin(x*14.31+z*3.49))<.278);
      if(balcony){
        const w=wide?h.sx:.986*h.sx,sz=wide?.93:.867;
        attach("lu-loggia",bay,wide?3.767:2.73,deck-.789/h.sy,0,w,1.012,sz,sz*.359);
      }
      function box(rightSide){
        if(balcony)return;
        const u=wide?(rightSide?1.68:.05):(rightSide?-1.54:-3.63);
        const span=(wide?.62:rightSide?.76:.72)*h.sx;
        const w=min(.86,max(.48,span*1.08));
        attach("lu-pot",u,rightSide?right:left,wide?4.015:2.993,0,w,w*.94,w*.79,w*.134);
      }
      function curtain(rightSide){
        if(balcony&&!wide&&!rightSide)return;
        if(wide){
          attach("ivy",rightSide?4.7:-5.13,rightSide?shade:leaf,rightSide?3.493:3.401,0,
            h.sx*(rightSide?1.19:1.06),h.sy*(rightSide?.77:.94),.91,-.041);
        }else{
          attach("ivy",rightSide?1.06:-4.01,rightSide?shade:leaf,rightSide?2.859:4.49,0,
            h.sx*(rightSide?.491:.653),h.sy*(rightSide?.373:.93),.91,rightSide?-.029:-.048);
        }
      }
      function corner(side){
        const left=side<0;
        if(wide&&!left&&key==="backlane")return curtain(true);
        const depth=left?-west:east;
        const u=wide?(left?1.26:-2.14):left?1.736:.965;
        const height=wide?(left?3.89:5.22):left?4.56:3.516;
        attach("ivy",depth,u,height,side*PI/2,.85*h.sz,1.07*scale,.95,!left&&key==="vista"?-.018:-.045);
      }
      function lamp(side=false){
        const w=.965*scale;
        if(side&&key!=="backlane"){
          const depth=wide?6.658:key==="town"?4.969:4.978;
          attach("lantern",-depth,wide?2.712:1.855,2.43,-PI/2,w,w,w,-.027);
          return;
        }
        attach("lantern",wide?3.065:.03,hook,wide?2.609:2.51,0,w,w,w,-.022);
      }
      function jar(second=false){
        // Rest the foot on the existing limestone course. The larger of
        // the two clearances accounts for the belly of the pot above it.
        const edge=(wide?4.38:3.15)*h.sz+.09;
        const size=min((second?.643:.82)*scale,(edge-wall*h.sz)/.492);
        if(size<.56||key==="backlane")return;
        const x=wide?(second?-4.809:-5.74):(second?1.022:-4.14);
        const z=!wide&&second?2.71:wall;
        attach("urn",x,z,.003/h.sy,0,size,size,size,size*.321);
      }
      if(primary){
        const run=(floor((z-10)/10.5)+(s>0?1:0)+10)%5;
        if(run===0){box(false);lamp();curtain(true);jar(true);}
        if(run===1){box(true);lamp();curtain(false);corner(-1);}
        if(run===2){box(false);box(true);jar();lamp(!wide);}
        if(run===3){curtain(false);lamp();jar();jar(true);}
        if(run===4){box(true);curtain(false);jar();corner(1);}
      }else if(near||square||cross){
        const front=square?(24-x)*s+(4.8-z)*c>0:cross?(19-z)*c>0:flank*s>1.5;
        if(front){
          if(mark===0||mark===2)box(mark===2);
          else lamp();
          if(mark!==2)curtain(mark===0);
        }else{
          if(toLane<0&&mark===3&&key!=="backlane")lamp(true);
          else corner(toLane);
          if(!wide&&mark===1)attach("lu-pot", -4.90,.05,3.20,-PI/2,.641,.6,.45,.068);
        }
      }else{
        // Favor the house whose side wall faces the cross street.
        const score=abs(c)*2+abs(x%17)*.015;
        const k=floor((x+8)/27)+":"+floor((z+8)/26);
        if(!turns.has(k)||score>turns.get(k).score)turns.set(k,{score,corner,toLane,curtain,mark});
      }
    }
    for(const {corner,toLane,curtain,mark}of turns.values()){
      if(mark===0)curtain(false);
      else corner(toLane);
    }
    return {rows,walls,trees,assets};
  }
  // The four broad awnings have a timber batten across the front.
  // Smaller upper-town reading rooms use the lintel of the street door.
  function badge(h,M,rows){
    const tack=h.role==="saddler";
    if(!tack&&h.role!=="charts")return;
    const d=h.doors[0],name=tack?"lu-stud":"lu-compass";
    const shade=rows.find(([k,m])=>k==="lu-awning"&&hypot(m[3]-d.x,m[11]-d.z)<1.34);
    let x,z,bottom,size;
    if(shade){
      const m=shade[1];
      x=m[3]+m[2]*.54+h.s*.034;
      z=m[11]+m[10]*.54+h.c*.034;
      size=tack?.93:.85;
      bottom=max(d.cap+2.21,m[7]+m[6]*.54+m[5]*.33-size*.355);
    }else{
      size=.57;
      const sill=h.type==="terrace"?3.401:2.713;
      ({x,z}=h.toWorld(d.u,sill+.033/h.sz));
      bottom=h.y+h.sy*(h.type==="terrace"?2.632:2.326);
    }
    rows.push([name,M(x,bottom,z,h.a,size,size,size),
      "trim:"+floor(x/26)+":"+floor(z/26)]);
  }
  return {build,assets,badge};
});
