"use strict";
// Local metres, Y up. These are placements of UV-mapped Pixal3D scans.
// The same placements define the outdoor survey for feet, camera and routes.
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateStreets=factory();
})(function(){
  const {sin,cos,PI,abs,hypot,atan2}=Math;
  const assets={
    "lu-horse":{"bytes":5397472,"faces":51979,"sha":"b78fef3366"},
    "lu-trough":{"bytes":3100200,"faces":22045,"sha":"e6f800e279"},
    "lu-fence":{"bytes":2394868,"faces":32507,"sha":"19912eda70"},
    "lu-bench":{"bytes":4050628,"faces":42597,"sha":"4ef1e6ddea"},
    "lu-spring":{"bytes":4977256,"faces":58210,"sha":"076dbb0ef3"}
  };
  const rows=[],walls=[],trees=[],floors=[];
  const fit=a=>a.map(n=>+n.toFixed(6));
  let place;
  function put(kind,x,y,z,a=0,sx=1,sy=sx,sz=sx,dyX=0,dyZ=0){
    const c=cos(a),s=sin(a);
    const m=fit([sx*c,0,sz*s,x, dyX,sy,dyZ,y, -sx*s,0,sz*c,z, 0,0,0,1]);
    rows.push([kind,m,place]);
    return m;
  }
  function box(m,u,v,w,d,top){
    walls.push(fit([m[3]+u*m[0]+v*m[2],m[11]+u*m[8]+v*m[10],
      m[0]*w,m[8]*w,m[2]*d,m[10]*d,m[7]+top*m[5]+u*m[4]+v*m[6]]));
  }
  function round(m,u,v,r,top){
    trees.push(fit([m[3]+u*m[0]+v*m[2],m[11]+u*m[8]+v*m[10],
      r*hypot(m[0],m[8]),m[7]+top*m[5]+u*m[4]+v*m[6]]));
  }
  function paving(x,y,z,w,d,a=0){
    const m=put("paving",x,y,z,a,w/5,1,d/5);
    floors.push(fit([x,z,2.5*m[0],2.5*m[8],2.5*m[2],2.5*m[10],y,0,0,3]));
  }
  function pot(x,y,z,a,h){
    round(put("urn",x,y-.006,z,a,h),0,0,.33,1);
  }
  function bench(x,y,z,a,s=1,dx=0,dz=0){
    box(put("lu-bench",x,y-.018,z,a,s,s,s,dx,dz),0,0,1.13,.354,1.035);
  }
  function basin(x,y,z,a,s){
    // The lowest edge of the pedestal sits below the dressed stone.
    const m=put("lu-spring",x,y-.111*s,z,a,s);
    round(m,0,0,2.878,1.127);
    round(m,0,0,1.31,2.61);
    round(m,0,0,.77,4.02);
  }
  function trough(x,y,z,a){
    // Set the eroded lower course inside the existing limestone sill.
    put("sill",x,y+.253,z,a,2.735/5,.454/.31,1.217/5);
    const m=put("lu-trough",x,y,z,a);
    box(m,0,0,1.367,.609,.59);
    box(m,0,-.374,.42,.156,1.31);
    round(m,-1,.08,.16,.81);
  }
  function horse(x,y,z,a,s,dx,dz){
    // Slopes are measured in the horse's own axes at the four hooves.
    // A separate nose and rump leave room beside the chest and saddle.
    const m=put("lu-horse",x,y,z,a,s,s,s,dx,dz);
    box(m,.045,.01,.801,.321,1.82);
    round(m,-.817,.03,.286,1.67);
    round(m,-1.146,.182,.199,1.54);
    round(m,.864,.034,.245,1.52);
    round(m,1.15,.079,.167,1.42);
  }
  function fence([x,y,z],[u,h,v]){
    const len=hypot(u-x,v-z),a=atan2(z-v,u-x);
    const m=put("lu-fence",(x+u)/2,(y+h)/2-.079,(z+v)/2,a,(len+.064)/3.84,1,1,(h-y)/3.84);
    // Split the long sloped return so the lens can clear its lower end.
    if(abs(h-y)>.26)for(const k of [-.96,.96])box(m,k,0,.96,.145,1.255);
    else box(m,0,0,1.92,.145,1.25);
  }

  // The eastern opening faces the foot of the main street. Each post meets
  // an actual sample of the hill. Keep the narrow road and both gates clear.
  place="riding-ring";
  const grades=[-10.2052,-10.285,-10.2878,-10.2134,-10.0726,-9.8879,-9.6864,-9.4987,
    -9.3547,-9.275,-9.2722,-9.3466,-9.4874,-9.7541,-9.8748,-10.0608];
  const ring=grades.map((y,i)=>[12.8+9.45*cos(i*PI/8),y,115.75+9.45*sin(i*PI/8)]);
  for(let j=1;j<ring.length;j++)fence(ring[j-1],ring[j]);
  horse(17.1,-10.0034,115.8,-2.34,1,.009,.0539);
  horse(9.37,-9.5318,111.83,.83,.95,-.0071,-.0514);
  horse(12.3,-9.9567,121.25,2.75,1.025,.0548,.0118);
  horse(20.14,-10.1543,106.78,-1.23,1.035,-.0316,.0683);
  trough(19,-10.013,105.55,.30);

  // The bridle road ends at a smaller open hitching yard by the east pier.
  // There is a gap to the meadow on the groom's side of the basin.
  place="east-yard";
  const posts=[[133,1.136,20],[132.2,.982,23.5],[135.8,1.059,24.5],[139.3,1.096,25.3]];
  for(let i=1;i<posts.length;i++)fence(posts[i-1],posts[i]);
  trough(142,1.245,20.7,2.8);
  horse(141.9922,1.2642,19.2046,.942185,.997,.0327,.0172);
  horse(136.32,1.1246,21.25,-.23,.955,.0066,-.0278);

  // Two water sources. The smaller basin stands below the aqueduct,
  // with a clear approach from the west beacon and open bays behind it.
  place="sun-court";
  basin(24,.5,4.8,-.46,1);
  place="west-spring";
  paving(-125.7,.688,-2.1,7,5.18);
  basin(-125.7,.688,-1.83,PI-.36,.585);
  bench(-128.57,.688,-2.47,1.52,.93);
  pot(-128.46,.688,-.377,-.48,1.08);
  pot(-127.78,.688,-.276,.18,.69);

  // The narrow upper landing slopes across the street. The approach to
  // the railing remains open on the east side of the existing cypress.
  place="high-lookout";
  bench(8.05,35.896,-127.58,-.073,1,.015,.003);
  pot(6.27,35.87,-125.13,.45,.77);

  const time={value:0},feeding={value:[0,0,-100]};
  const decorated=new WeakSet();
  function animate(mat,id,attribute,vertex,fragment){
    if(decorated.has(mat))return;
    decorated.add(mat);
    const base=mat.onBeforeCompile,cacheKey=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>cacheKey+"/"+id;
    mat.onBeforeCompile=function(shader,renderer){
      base.call(this,shader,renderer);
      shader.uniforms.luTime=time;
      if(id==="LusgateHorse")shader.uniforms.luFeed=feeding;
      shader.vertexShader="uniform float luTime;"+attribute+"\n"+shader.vertexShader
        .replace("#include <begin_vertex>","#include <begin_vertex>\n"+vertex);
      shader.fragmentShader="uniform float luTime;"+attribute+"\n"+shader.fragmentShader
        .replace("#include <map_fragment>","#include <map_fragment>\n"+fragment);
    };
  }
  function grazing(mat){
    // The scan faces -X. Rotate the neck about the withers, leaving the
    // bridle with the muzzle and all four feet fixed on the hillside.
    animate(mat,"LusgateHorse","uniform vec3 luFeed; varying vec2 luCoat;",`
      vec2 stall=vec2(0.);
      #ifdef USE_INSTANCING
        stall=instanceMatrix[3].xz;
      #endif
      float phase=dot(stall,vec2(.613,.347));
      float breath=sin(luTime*1.742+phase);
      float head=smoothstep(.36,.91,-position.x)*smoothstep(.32,.63,position.y);
      float sip=1.-step(.5,min(abs(stall.x-20.14),abs(stall.x-141.9922)));
      float nod=sin(luTime*.736+phase)+.42*sin(luTime*1.23+phase*.8);
      float angle=head*mix(.072*nod-.04,.029*nod+mix(.046,.115,step(100.,stall.x)),sip);
      float elapsed=luTime-luFeed.z;
      float eating=(1.-step(.08,distance(stall,luFeed.xy)))*smoothstep(0.,.56,elapsed)*(1.-smoothstep(1.97,2.74,elapsed));
      angle+=eating*head*(.476+.068*sin(11.8*elapsed));
      vec2 neck=position.xy-vec2(-.36,mix(1.427,1.115,sip));
      transformed.xy+=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*neck-neck;
      float ear=head*smoothstep(1.294,1.42,position.y)*max(smoothstep(1.204,1.35,-position.x),smoothstep(.322,.408,position.z));
      float turn=pow(max(0.,cos(1.63*luTime+phase+position.z*6.)),11.);
      transformed.xz+=ear*turn*vec2(.035,.018);
      float chest=(1.-smoothstep(.19,.61,abs(position.x)))*smoothstep(.62,.95,position.y);
      transformed.z*=1.+.021*chest*breath;
      transformed.y+=.006*chest*breath;
      float tail=smoothstep(.91,1.098,position.x)*(1.-smoothstep(.22,1.405,position.y));
      float flick=pow(max(0.,sin(luTime*.68+phase)),5.);
      transformed.z+=tail*(.025+.16*flick)*sin(luTime*4.7+phase+.89*position.y);
      float flank=max(1.-smoothstep(.74,1.12,position.y),smoothstep(.43,.691,abs(position.x-.168)));
      luCoat=vec2(sin(dot(stall,vec2(1.199,1.37))),flank);`,`
      float fur=smoothstep(.016,.105,diffuseColor.r-diffuseColor.b)*luCoat.y;
      vec3 chestnut=mix(vec3(1.),vec3(.236,.27,.412),smoothstep(.0,.95,-luCoat.x));
      vec3 coat=mix(chestnut,vec3(1.62,2.06,2.41),smoothstep(.0,.95,luCoat.x));
      diffuseColor.rgb*=mix(vec3(1.),coat,fur);`);
  }
  function water(mat,kind){
    // The UV artwork already contains the water. The two measured planes
    // of the fountain and the trough get small highlights on the blue only.
    const spring=kind==="lu-spring";
    animate(mat,kind,"varying vec3 luPool;","luPool=position;",`
      float luWaterLevel=${spring?"min(abs(luPool.y-.883),abs(luPool.y-2.505))":"abs(luPool.y-.47)"};
      float wet=(1.-smoothstep(.022,.058,luWaterLevel))*smoothstep(.008,.046,diffuseColor.g-diffuseColor.r);
      vec2 lake=luPool.xz;
      float ripples=sin(14.7*lake.x+12.7*lake.y+luTime*1.78)
                  +.53*sin(16.7*lake.y-7.6*lake.x-luTime*2.21);
      float glints=sin(length(lake)*31.-luTime*3.8+ripples);
      diffuseColor.rgb+=wet*vec3(.114,.197,.21)*smoothstep(1.72,2.5,glints+ripples);
      diffuseColor.rgb*=1.+.052*ripples*wet;`);
  }
  function shade(mat){
    if(decorated.has(mat))return;
    decorated.add(mat);
    const base=mat.onBeforeCompile,cacheKey=mat.customProgramCacheKey();
    mat.customProgramCacheKey=()=>cacheKey+"/LusgateHooves";
    // Each stance is registered to the scanned horse's four feet. Invert
    // only the horizontal part of the model matrix, retaining uniform scale.
    const stalls=rows.filter(([kind])=>kind==="lu-horse");
    function shadows(band){
      return stalls.filter(([,m,id])=>band===id).map(([,m])=>{
        const norm=m[5]*m[5];
        const rot=[m[0],m[2],m[8],m[10]].map(k=>(k/norm).toFixed(6));
        const pos=[m[3],m[11]].map(k=>k.toFixed(4));
        return "luShade=max(luShade,luFootprint(mat2("+rot+")*(vPavePos-vec2("+pos+"))));";
      }).join("\n");
    }
    const footprint=`
    float luFootprint(vec2 p){
      if(dot(p,p)>3.6)return 0.;
      vec2 a=p-vec2(-.8093,-.1323),b=p-vec2(-.3672,.1357);
      vec2 c=p-vec2(.4366,-.2328),d=p-vec2(.7824,.176);
      float hoof=min(min(dot(a,a),dot(b,b)),min(dot(c,c),dot(d,d)));
      vec2 back=(p-vec2(.08,.032))*vec2(.79,1.32);
      vec2 head=(p-vec2(-.926,.119))*vec2(1.32,2.06);
      float under=.43*(1.-smoothstep(.02,1.,dot(back,back)));
      float muzzle=.27*(1.-smoothstep(.0,1.,dot(head,head)));
      float foot=.44*(1.-smoothstep(.003,.062,hoof));
      return min(.75,max(under,muzzle)+foot);
    }\n`;
    const shadow=`
      float luShade=0.;
      vec2 luRing=vPavePos-vec2(14.5,114.);
      if(dot(luRing,luRing)<132.){
        ${shadows("riding-ring")}
      }else if(abs(vPavePos.x-33.12)<1.9&&abs(vPavePos.y-106.72)<1.9){
        luShade=luFootprint(mat2(.992808,.119712,-.119712,.992808)*(vPavePos-vec2(33.12,106.72))/.943);
      }else if(abs(vPavePos.x-139.)<5.1&&abs(vPavePos.y-20.3)<3.1){
        ${shadows("east-yard")}
      }
      diffuseColor.rgb*=1.-luShade*vec3(1.,.966,.884);
    `;
    mat.onBeforeCompile=function(shader,renderer){
      base.call(this,shader,renderer);
      shader.fragmentShader=footprint+shader.fragmentShader
        .replace("#include <color_fragment>",shadow+"\n#include <color_fragment>");
    };
  }
  return {rows,walls,trees,floors,assets,time,feeding,grazing,water,shade};
});
