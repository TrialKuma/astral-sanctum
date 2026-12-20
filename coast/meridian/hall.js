"use strict";
function buildMeridian(T,scene,craft,collection,light,P=MeridianPlan){
  const {H,L}=P,{cos,sin,PI}=Math,TAU=PI*2,half=PI/2;
  const wax=0xffe7bc,ivory=0xedd6ae,stone=0xd1ad85,ash=0xa57a5a,shadow=0x664233,
    gold=0xb48c54,brass=0x83562f,gleam=0xd4ba82,teal=0x164557,peacock=0x137381,
    wine=0x64363b,walnut=0x58382d,iron=0x283343,sea=0x0a777e;
  const root=new T.Group();root.name="悬潮天衡院";scene.add(root);
  const batches=[],doors=[],rotors=[],masks=[],lights=[];
  const surface=meridianSurfaces(T,craft,collection,light);
  let b=craft.batch(),scans=collection();
  function finish(name,part="outer",cast=true){
    const group=b.end(root,name,cast);scans.end(group,part);
    batches.push({group,part});return group;
  }
  function course(x,y,z,w,h,d,c=ivory){
    b.block(x,y,z,w,h,d,c);
    b.block(x,y+h*.12,z,w+.13,h*.24,d+.13,stone);b.block(x,y+h*.75,z,w+.18,h*.21,d+.18,wax);
    b.block(x,y+h*.58,z,w+.035,h*.105,d+.035,gold,"metal");
  }
  function post(x,y,z,h,r,trim=true){
    if(P.inland)b.pivot(x,y,z);
    surface.post(b,x,y,z,h,r,trim);
    // Finish both exposed column sections with a solid stone and bronze lip.
    if(P.inland&&h>2)for(let offset=0;offset+.92<h;offset+=H){
      for(const rim of [.958,5.598])if(offset+rim<=h){
        const radius=r*(1.04-.1*(offset+rim)/h);
        b.lathe(x,y+offset,z,[[rim-.105,radius*.9],[rim-.081,radius*1.09,brass,"metal"],
          [rim-.046,radius*1.11,gold,"metal"],[rim,radius*1.037,ivory],[rim,0,stone]],trim&&!light?12:8);
      }
    }
    if(P.inland)b.clearPivot();
  }
  function lamp(x,y,z,s=1){
    if(P.inland)b.pivot(x,y+.55*s,z,true);
    lights.push([b.world(x,y+.56*s,z),s]);
    surface.lantern(b,x,y,z,s);
    if(P.inland)b.clearPivot();
  }
  function pennant(x,y,z,w,h){
    if(P.inland)b.pivot(x,y-h*.45,z,true);
    surface.flag(b,x,y,z,w,h);
    if(P.inland)b.clearPivot();
  }
  function rose(x,y,z,r){
    b.frame(x,y,z,0,()=>surface.seal(b,0,0,0,r,light?20:32),-half);
  }
  function runner(x,z,y,w,d){
    b.block(x,y+.01,z,w,.024,d,wine,"velvet");
    for(const s of [-1,1])for(const a of [.43,.46])b.block(x+s*w*a,y+.034,z,.04,.006,d,gold,"metal");
  }
  // The waterfront plinth, paving and plaza inlay.
  if(P.inland){
    const edge=[[-30,-24],[-36,-18],[-36,35],[-30,41],[33,41],[36,38],[36,-18],[30,-24]];
    for(let j=0;j<edge.length;j++){
      const [x,z]=edge[j],[u,v]=edge[(j+1)%edge.length];
      b.face([0,0,8],[x,0,z],[u,0,v],null,0xe3c8a8,"pave");
      b.face([x,0,z],[x,-.28,z],[u,-.28,v],[u,0,v],ash,"ashlar");
      b.frame((x+u)/2,0,(z+v)/2,Math.atan2(z-v,u-x),()=>{
        b.block(0,-.10,0,Math.hypot(u-x,v-z),.113,.39,stone,"ashlar");
        b.block(0,.013,0,Math.hypot(u-x,v-z),.01,.083,0x9d805b);
      });
    }
  }else{
    b.block(0,-5,11.5,76.5,4.9,79.5,ash,"ashlar");course(0,-.72,11.5,76.6,.62,79.7);
    b.block(0,-.1,11.5,76,.1,79,0xe3c8a8,"pave");
  }
  for(const s of [-1,1]){
    for(const x of P.inland?[4.4,4.72,20.6]:[4.4,4.72,20.6,35.4])
      b.block(s*x,.003,P.inland?25:30,.175,.008,P.inland?31:41,x===4.72?gold:0x986554,"stone");
    for(const z of P.inland?[-23.5,-20,20,30,40]:[-24,-20,20,30,40,48]){
      const span=P.inland?Math.min(36,54+z,(s>0?74:71)-z):38;
      b.block(s*span/2,.003,z,span-.2,.01,.15,0xaa835d);
    }
  }
  for(const z of P.inland?[24,-20]:[24,39,-22])rose(0,.023,z,z===24?3.88:3.16);
  for(const {x,z,h} of P.trees){
    b.lathe(x,0,z,[[0,1.24],[.23,1.46,stone],[.34,1.4,ivory],[.68,1.17,ash],[.93,1.44,wax],[1.03,1.48,brass,"metal"],[1.08,1.46,wax],[1.09,0,0x614130]],10);
    scans.add(x<0?"elm":"arbor",x,.83,z,h*.76,h,h*.75,craft.rand()*TAU,0xffcd81);
  }
  for(const s of [-1,1])for(const z of P.inland?[20,30,-23]:[20,30,40,-23]){
    const x=s*(z>0?6.1:9);
    b.lathe(x,0,z,[[0,.48],[.18,.44,iron],[.32,.29,gold,"metal"],[.79,.2,teal],[.93,.11,brass],[3.09,.094,iron],[3.17,.28,gleam,"metal"]],8);lamp(x,3.16,z,1.19);
  }
  scans.add("wagon",-26,0,20,4,3.53,2.42,.45);
  finish("星标广场","quay");
  for(const f of [{x1:-18,x2:18,z1:-12,z2:12,y:.021,type:"hall"},...P.slabs.filter(a=>a.y&&a.type!=="room")]){
    const {x1,x2,z1,z2,y,type}=f,x=(x1+x2)/2,z=(z1+z2)/2,w=x2-x1,d=z2-z1;
    b.block(x,y-.4,z,w,.4,d,type==="hall"?0xeecea1:0xffedc9,"tile");
    if(y>1){
      b.block(x,y-.48,z,w+.012,.1,d+.012,ash);
      b.block(x,y-.38,z,w+.02,.055,d+.02,gold,"metal");
      b.block(x,y-.23,z,w+.017,.07,d+.017,teal);
    }
  }
  runner(0,0,.026,3.95,23.99);rose(0,.079,-3.4,1.81);
  for(let k=1;k<3;k++){
    for(const z of [-9,9]){
      runner(0,z,k*H,21,2.45);
      for(const off of [-1,1])b.block(0,k*H+.038,z+off*1.05,21,.008,.045,gold);

    }
  }
  for(const {x,y,z,h,r} of P.pillars)if(!P.inland||Math.abs(z)<P.D&&Math.abs(x)<P.W){
    if(P.inland)b.wallPlane("colonnade",x,z);
    post(x,y,z,h,r);
    if(P.inland)b.wallPlane(null);
  }
  for(const x of [-5.78,5.78]){
    if(P.inland)b.wallPlane("colonnade",x);
    for(let k=0;k<3;k++)for(const z of [-L,0,L]){
      const y=k*H;course(x,y+5.52,z,.97,.42,.97);course(x,y+.01,z,.89,.42,.89);
      b.rod([x,y+3.6,z],[x-Math.sign(x)*.77,y+3.6,z],.049,brass);lamp(x-Math.sign(x)*.69,y+2.45,z,.92);
    }
    for(let k=0;k<3;k++)for(const z of [-3.2,3.2])b.frame(x,H*k,z,half,()=>{
      b.arc(0,3.27,.2,2.97,3.32,.4,ivory,"stone",0,PI,24);
      for(const dz of [-.205,.23])surface.hoop(b,0,3.27,dz,3.035,.09,18,0,true);
    });
    if(P.inland)b.wallPlane(null);
  }
  finish("中庭 · 楼板与柱廊","hall");
  // Stair edges are specified at the exact endpoints of the swept capsule ramp.
  function balustrade(x,y,z,X,Y,Z,style){
    const dx=X-x,dz=Z-z,dy=Y-y,len=Math.hypot(dx,dz),golden=style==="gold";
    const pt=(t,h)=>[x+t*dx,y+t*dy+h,z+t*dz],count=Math.ceil(len/(golden?.52:light?.82:.61));
    const edge=(a,r,c)=>b.rod(pt(0,a),pt(1,a),r,c,"metal",6);
    edge(1.21,.09,gold);edge(1.08,.053,golden?brass:ash);edge(.19,.08,golden?teal:ivory);
    for(let i=0;i<=count;i++){
      const major=i%6===0||i===count,[u,v,w]=pt(i/count,0);
      if(major){
        surface.shaft(b,u,v,w,[[-.11,.17,417],[.29,.139,365],[1.16,.117,198],[1.29,.17,185],[1.47,.081,175],[1.53,.012,173]],6,"lancet",[26,46]);
      }else{
        surface.shaft(b,u,v,w,[[.165,.077,401],[.57,.052,318],[1.15,.071,180]],4,"lancet",[28,45],golden?0xeac287:0xfff8ed);
      }
    }
  }
  for(const r of P.rails){
    if(P.inland)b.pivot(r.x,r.y+.35,r.z,true);
    balustrade(r.x,r.y,r.z,r.X,r.y,r.Z,r.style);
    if(P.inland)b.clearPivot();
  }
  if(P.inland)finish("中庭与外廊护栏","rails");
  for(const a of P.stairs){
    const {x,z0,z1,y,h,n,w}=a,run=(z1-z0)/n,rise=h/n,outer=n===64;
    // The rail, side stringers and treads form a single flight. Never clip
    // across the underside of the steps the player is standing on.
    if(P.inland&&!outer)b.pivot(x,y+.2,0,true);
    for(let i=0;i<n;i++){
      const height=y+(i+1)*rise,z=z0+(i+.5)*run;
      b.block(x,height-rise,z,w,rise,Math.abs(run),outer?ivory:0xd49d68,outer?"ashlar":"wood");
      // Keep the full tread and riser. The brass nosing and carpet weave share
      // the walking surface, without solid bars under the carpet.
      const lead=z-run*.5,back=z+run*.5;
      const strip=(l,r,a,c,h,tex,id)=>surface.patch(b,[[x+l,height+h,a],[x+r,height+h,a],[x+r,height+h,c],[x+l,height+h,c]],tex,id);
      strip(-w/2,w/2,lead,lead+run*.13,.003,[[84,948],[1192,948],[1192,968],[84,968]],"masonry");
      if(outer){
        for(const side of [-1,1])strip(side*1.61-.045,side*1.61+.045,lead,back,.007,
          [[234,938],[259,938],[259,1045],[234,1045]],"masonry");
      }else{
        const u=w*.29,lip=lead-Math.sign(run)*.004;
        strip(-u,u,lead,back,.009,[[366,847],[556,847],[556,887],[366,887]],"chart");
        surface.patch(b,[[x-u,height+.009,lip],[x+u,height+.009,lip],[x+u,height-rise,lip],[x-u,height-rise,lip]],
          [[367,886],[554,886],[554,907],[367,907]],"chart");
      }
    }
    for(const s of [-1,1]){
      const u=x+s*w/2;
      // The cheek is a trapezoid. Project in metres: mapping its full
      // rise to the 17 cm starter step smears the masonry up the slope.
      const scale=outer?3.7:3.5,length=Math.abs(z1-z0)/scale;
      b.face([u,y,z0],[u,y,z1],[u,y+h,z1],[u,y+.17,z0],outer?stone:walnut,outer?"ashlar":"wood",
        [0,0,length,0,length,h/scale,0,.17/scale]);
      b.rod([u,y+.13,z0],[u,y+h+.07,z1],.145,ivory,"stone");
      b.rod([u,y+.01,z0],[u,y+h-.27,z1],.103,gold);
      balustrade(u,y+.06,z0,u,y+h+.06,z1,outer?"ivory":"gold");
      if(outer)for(let j=1;j<7;j++){
        const t=j/7;
        b.frame(u,y,z0+(z1-z0)*t,half*s,()=>{post(0,0,0,h*t-.35,.29,false);lamp(0,h*t+1.3,0,.92)});
      }
    }
    b.block(x,y,z1,w,h-.12,.11,outer?stone:walnut,outer?"ashlar":"wood");
    b.face([x-w/2,y,z0],[x+w/2,y,z0],[x+w/2,y+h-.17,z1],[x-w/2,y+h-.17,z1],shadow);
    if(P.inland&&!outer){
      b.clearPivot();
      finish(a.name,"steps").userData.flight=a;
    }
  }
  if(P.inland){
    // The exterior flight and its landing have no stop on floor two.
    // Keep each support with the deck it actually carries.
    for(const p of P.pillars)if(p.z>P.D||p.z>0&&Math.abs(p.x)>P.W)post(p.x,p.y,p.z,p.h,p.r);
    finish("落潮阶与南廊承柱","southFlight");
    for(const p of P.pillars)if(p.z< -P.D||p.z<0&&Math.abs(p.x)>P.W)post(p.x,p.y,p.z,p.h,p.r);
    finish("北廊承柱","northPier");
  }else finish("三道阶梯与护栏","steps");
  for(const {x,y,z,q,w,h} of P.walls)b.frame(x,y,z,q*half,()=>{
    if(P.inland)b.wallPlane(q%2?"x":"z");
    b.block(0,0,0,w,h,.68,ivory,"ashlar");
    if(P.inland){
      const atCorner=u=>{
        const p=b.world(u,0,0);
        return Math.abs(p.x)>P.W-.01&&Math.abs(p.z)>P.D-.01;
      };
      b.coping(w,H-h,.68,atCorner(-w/2),atCorner(w/2));
    }
    for(const s of [-1,1]){
      b.block(0,0,s*.36,w,.34,.16,s>0?stone:walnut);
      b.block(0,.34,s*.361,w,.09,.18,gold,"metal");
      b.block(0,h-.31,s*.385,w,.3,.23,stone);
      b.block(0,h-.48,s*.39,w,.17,.135,s===1?ivory:teal);
      b.block(0,h-.52,s*.39,w,.065,.172,gold,"metal");
    }
    if(P.inland)b.wallPlane(null);
  });
  for(let k=0;k<3;k++){
    for(let q=0;q<4;q++){
      const side=q%2,y=H*k,s=q<2?1:-1;
      const bays=side?[-9,-3,3,9]:[-15,-9,-3,3,9,15];
      for(const u of bays){
        const cuts=P.doors.filter(d=>!d.outer&&d.q===q&&d.level===k);
        if(cuts.some(d=>Math.abs(u-(side?d.z:d.x))<d.w*.5+1.4))continue;
        function windowAt(a,exterior){
          const x=side?s*(18+a):u,z=side?u:s*(12+a);
          const center=Math.abs(u)===3,edge=Math.abs(u)===15;
          const type=k===2?(center?"crown":edge?"oculus":"quarry"):
            k===1?(center?"oculus":"casement"):q===0&&Math.abs(u)===9?"lancet":"quarry";
          const h=type==="oculus"?2.62:type==="casement"?3.71:type==="lancet"?4.87:4.36;
          scans.add(type,x,y+3.03-h/2,z,type==="casement"?2.91:2.57,h,.65,(q+(exterior?0:2))*half);
        }
        if(!side||Math.abs(u)>6)windowAt(.399,true);
        if(!side||k===2&&u!==-9&&u!==3)windowAt(-.396,false);
      }
      for(const t of (side?[-12,-6,0,6,12]:[-18,-12,-6,0,6,12,18])){
        if(P.inland&&Math.abs(t)===(side?P.D:P.W))continue;
        if(P.doors.some(d=>!d.outer&&d.q===q&&d.level===k&&Math.abs(t-(side?d.z:d.x))<d.w/2+.6))continue;
        const x=side?s*18:t,z=side?t:s*12;
        b.frame(x,y,z,q*half,()=>{
          if(P.inland)b.wallPlane(side?"x":"z");
          if(!side||Math.abs(t)>7)post(0,0,.41,H,.315,false);
          if(!side&&Math.abs(t)!==18){
            b.block(0,.4,-.4,.56,5.38,.23,walnut,"wood");
            b.block(0,.4,-.529,.046,5.38,.05,brass,"metal");
            if(t!==0)lamp(0,2.57,-.67);
          }
          if(k===0&&!side&&Math.abs(t)===6)pennant(0,5.39,.95,1.45,3.5);
          if(P.inland)b.wallPlane(null);
        });
      }
    }
  }
  // The exterior arch and interior lining share a clear rectangular pocket.
  for(const d of P.doors){
    b.frame(d.x,d.y,d.z,d.q*half,()=>{
      if(P.inland)b.wallPlane(d.side?"x":"z");
      const r=d.w/2;
      for(const sign of [-1,1]){
        b.frame(0,0,0,sign===1?0:PI,()=>{
          for(const j of [-1,1]){
            const u=j*(r+.29);
            if(d.id===0)post(u,0,.44,3.47,.26,false);
            else {
              const accent=d.room==null?0x94755b:d.room%2?0x344842:0x5e4031;
              b.block(u,0,.387,.396,3.64,.295,accent,"wood");
              b.block(u,.031,.413,.458,.462,.321,stone);
              b.block(u,3.236,.442,.438,.212,.351,stone);
            }
            b.block(j*(r+.06),0,.27,.13,4.2,.2,brass,"metal");
            if(d.id===0||j===1&&d.room==null)lamp(j*(r+.85),2.1,.59,.97);
          }
          if(d.room!=null){
            b.block(0,3.57,.391,d.w+.96,.64,.15,walnut,"wood");
            b.block(0,4.139,.442,d.w+1.134,.097,.22,stone);
            return;
          }
          surface.header(b,d,r);
          b.arc(0,3.35,.69,r+.026,r+.38,.25,stone,"stone",0,PI,light?14:22);
          surface.hoop(b,0,3.35,.733,r+.14,.095,light?14:22,0,true);
          if(d.id===0)surface.seal(b,0,3.34+r,.77,.198);
        });
      }
      if(P.inland)b.wallPlane(null);
    });
  }
  finish("叠券外墙与彩窗","walls");
  // Separate leaves slide into the wall. Decoration is present on both faces.
  for(const d of P.doors){
    const group=new T.Group();group.name=d.name;root.add(group);group.position.set(d.x,d.y,d.z);group.rotation.y=d.q*half;
    const leaves=[];
    for(const s of [-1,1]){
      const w=d.w/2;
      if(P.inland)b.wallPlane(d.side?"x":"z");
      surface.joinery(b,s,w,d);
      if(P.inland)b.wallPlane(null);
      leaves.push(b.end(group,d.name,false));
    }
    doors.push({d,leaves,group});
  }
  for(const f of P.furniture){
    const {x,y,z,w,h,d,q,id}=f;
    if(id==="station"||id==="archive"){
      const fitting=id!=="station"?id:y>H?"nocturne":y>0||x<0?"ledger":"station";
      scans.add(fitting,x,y,z,w,h,d,q*half,id==="archive"?0xe1d9d0:0xffffff);
      continue;
    }
    b.frame(x,y,z,q*half,()=>{
      if(id==="bench"){
        if(P.inland)b.pivot(0,.36,0,true);
        for(const j of [-1,1]){
          b.block(j*w*.4,0,0,.22,.78,.92,walnut,"wood");b.block(j*w*.4,.74,0,.27,.1,1,brass,"metal");
        }
        b.block(0,.45,0,w,.18,.92,walnut,"wood");b.block(0,.59,0,w*.97,.13,.83,wine,"velvet");
        b.block(0,.56,-.39,w,.77,.16,walnut,"wood");
        surface.panel(b,0,.68,-.303,w-.095,.626,[37,1094,1191,1234],"masonry");
      }else{
        if(P.inland)b.pivot(0,.4,0,true);
        for(let k=0;k<3;k++)b.frame(0,0,0,k*TAU/3,()=>b.rod([0,0,.59],[0,1.49,0],.082,walnut,"wood",7));
        b.lathe(0,1.28,0,[[0,.13],[.14,.25,gold,"metal"],[.33,.14,brass,"metal"]]);
        b.frame(0,1.57,0,0,()=>{
          b.frame(0,0,0,0,()=>surface.shaft(b,0,0,0,[[-.94,.109,1122],[-.73,.145,1097],[.62,.213,589],[.91,.255,479],[.962,.243,461]],12,"gate",[68,126]),half);
          surface.seal(b,0,0,.964,.243,12);
          surface.seal(b,0,0,-.944,.111,10);
        },-.29);
      }
      if(P.inland)b.clearPivot();
    });
  }
  finish("海图室 · 书库与观测镜","fittings");

  // The assembled roof has its own eaves, slate courses, gables and rafters.
  scans.add("canopy",0,19.32,0,1,1,1);
  for(const z of [-6.4,0,6.4]){
    b.arc(0,16.1,.17+z,5.42,5.92,.34,walnut,"wood",0,PI,32);
    b.arc(0,16.1,.2+z,5.39,5.48,.42,gold,"metal",0,PI,32);
  }
  // One exterior pier per corner, kept with the uncut facade.
  if(P.inland)for(const sx of [-1,1])for(const sz of [-1,1])for(let k=0;k<3;k++)
    post(sx*(P.W+.22),k*H,sz*(P.D+.22),H,.425,false);
  finish("铜脊与穹顶","roof");
  for(const s of [-1,1]){
    const x=s*22.75,z=-2;
    b.block(x,3*H,z,9.92,29.43-3*H,10.99,ivory,"ashlar");
    for(const y of [18.77,28.7])course(x,y,z,10.23,y===0?1.2:.63,11.3);
    for(let q=0;q<4;q++){
      const a=q*half,dx=sin(a),dz=cos(a),w=q%2?5:5.5;
      b.frame(x+dx*w,0,z+dz*w,a,()=>{
        for(const j of [-1,1]){
          const u=j*(q%2?4.9:4.32);
          if(q%2===0||dx*s>0)post(u,0,.17,18.9,.45);post(u,19,.15,10.1,.51);
        }
        if(q===0||q===2)pennant(0,q===2?18.18:11.76,.516,1.32,3.91);
        if(q%2===0)pennant(0,28.67,.547,1.862,5.814);
      });
      for(const t of [-1,1])for(const y of [.95,6.56,12.94,19.99]){
        if(y<19&&(q%2||!q&&y!==6.56||q===2&&y===6.56))continue;
        const type=y>19?"quarry":y>10?"oculus":"casement";
        scans.add(type,x+dx*(w+.398)+dz*t*2.64,y+(type==="oculus"?1.05:.32),z+dz*(w+.398)-dx*t*2.64,
          2.36,y>19?6.27:type==="oculus"?2.38:4.128,.774,a);
      }
    }
    scans.add("belfry",x,29,z,1,1,1,s===1?PI:0);
  }
  for(const x of [-3.83,3.83]){
    post(x,0,13.52,8.92,.61);lamp(x,4.44,14.42,1.55);
  }
  b.arc(0,5.6,14.03,3.29,3.99,1.87,walnut,"wood",0,PI,32);
  surface.hoop(b,0,5.6,14.105,3.98,.716,32,.115,true);
  for(const i of [-1,1])b.block(i*3.77,0,12.59,.98,8.73,1.3,ash,"ashlar");
  scans.add("pediment",0,8.39,14,10.89,3.91,3.6);
  scans.add("pediment",0,4.13,-13.25,5.46,1.78,2,PI);
  for(const s of [-1,1]){
    b.frame(0,0,0,s===1?0:PI,()=>{
      for(let i=0;i<(s===1?2:1);i++){
        const y=(s===1?2:1)*H;
        for(const j of [-1,1]){
          const x=s===1?[6.4,11.8][i]:8.95,z=s===1?16:17,r=s===1?2.39:4.66;
          b.arc(j*x,y-r-.63,z+.23,r,r+.43,.46,stone,"stone",0,PI,24);
          b.arc(j*x,y-r-.63,z+.28,r-.06,r+.06,.064,gold,"metal",0,PI,24);
          b.star(j*x,y-.49,z+.33,.4,gleam,brass);
        }
      }
    });
  }
  finish("双钟楼与海豚门楣","towers");
  // Only positioning, visibility and rotation are done here. Shapes, dials
  // and baked contact shading come from the Blender workshop.
  const machine=new T.Group();machine.name="悬潮仪";machine.position.set(0,41.23,-2);
  root.add(machine);masks.push(machine);
  collection.mount(machine,"bearing");
  for(const name of ["zodiac","orbit","celestial"]){
    rotors.push({name,group:collection.mount(machine,name)});
  }
  const beacon=collection.mount(root,"beacon");
  beacon.name="潮汐摆";beacon.position.set(0,10.62,0);masks.push(beacon);
  // Recessed coffers along the edges of the atrium, with brass corner studs.
  for(const y of [H-.564,H*2-.564]){
    for(const side of [-1,1]){
      for(let i=-5;i<=5;i++){
        const x=i*3.1,z=side*9.15;
        b.block(x,y-.11,z,.18,.18,5.42,shadow,"wood");
        b.block(x,y-.122,z,.06,.035,5.21,gold,"metal");
      }
      for(const z of [7,11.14]){
        b.block(0,y-.12,z*side,35,.21,.15,walnut,"wood");
        b.block(0,y-.135,z*side,35,.04,.055,brass,"metal");
      }
      for(let j=-2;j<=2;j++){
        const z=j*3.05;
        b.block(side*14,y-.13,z,7.97,.2,.19,shadow,"wood");
        b.block(side*14,y-.145,z,7.97,.038,.06,brass,"metal");
      }
    }
  }
  for(const s of [-1,1]){
    for(let k=0;k<3;k++)for(const j of [-12,-6,0,6,12]){
      if(P.doors.some(d=>d.z===12*s&&d.x===j&&d.level===k))continue;
      b.rod([j,k*H+3.57,11.53*s],[j,k*H+3.57,11.33*s],.048,brass);
    }
  }
  finish("藻井与梁饰","detail",false);
  const wings=meridianWings(T,root,craft,collection,light,surface,P);
  // Grounding at the feet of each fitting, independent of the static sun.
  const shadeCanvas=document.createElement("canvas");shadeCanvas.width=shadeCanvas.height=96;
  const ctx=shadeCanvas.getContext("2d"),grad=ctx.createRadialGradient(48,48,0,48,48,48);
  grad.addColorStop(0,"#201012ca");grad.addColorStop(.63,"#30151864");grad.addColorStop(1,"#26130e00");
  ctx.fillStyle=grad;ctx.fillRect(0,0,96,96);
  const pads=[];
  for(const a of P.blocks)if(["cart","tree","pole"].includes(a.kind)||a.kind==="pillar"&&Math.abs(a.z)>12.1){
    for(let k=0;k<3;k++){
      if(a.y>k*H||a.y+a.h<=H*k)continue;
      if(k&&!P.slabs.some(f=>f.y===k*H&&a.x>=f.x1&&a.x<=f.x2&&a.z>=f.z1&&a.z<=f.z2))continue;
      const off=P.roomAt(a.x,k*H,a.z) ? .099 : k===0?.043:.022;
      pads.push([a.x,k*H+off,a.z,a.w*1.55+.84,a.d*1.51+.84]);
    }
  }
  const pad=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map:new T.CanvasTexture(shadeCanvas),
    depthWrite:false,transparent:true,polygonOffset:true,polygonOffsetFactor:-1}),pads.length);
  const o=new T.Object3D();o.rotation.x=-half;
  pads.forEach(([x,y,z,w,d],i)=>{o.position.set(x,y,z);o.scale.set(w,d,1);o.updateMatrix();pad.setMatrixAt(i,o.matrix)});
  root.add(pad);
  const glowCanvas=document.createElement("canvas");glowCanvas.width=glowCanvas.height=128;
  const gg=glowCanvas.getContext("2d"),gr=gg.createRadialGradient(64,64,0,64,64,64);
  for(const [t,a] of [[0,1],[.11,.78],[.27,.33],[.64,.079],[1,0]])gr.addColorStop(t,"rgba(255,255,255,"+a+")");
  gg.fillStyle=gr;gg.fillRect(0,0,128,128);
  const gtex=new T.CanvasTexture(glowCanvas);
  const motes=new T.BufferGeometry();
  motes.setAttribute("position",new T.Float32BufferAttribute(lights.flatMap(([p])=>p.toArray()),3));
  const flares=new T.Points(motes,new T.PointsMaterial({map:gtex,color:0xffad48,size:1.85,opacity:.23,depthTest:true,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  root.add(flares);
  function tick(t,opens,inside,overview,closedOutside,player){
    wings.tick(t,opens,player,overview);
    for(const {d,group,leaves} of doors){
      if(d.room!=null)group.visible=d.outer||!overview&&(!player||Math.abs(player.y-d.y)<5.6);
      leaves.forEach((leaf,j)=>{
        const o=opens[d.id];leaf.position.x=(j===0?-1:1)*d.w*(.25+.5*o);
      });
    }
    for(const {group,name} of rotors){
      const p=t*.047;
      if(name==="zodiac")group.rotation.set(.77,-.365,p,"YXZ");
      if(name==="orbit")group.rotation.set(-.91,.71,-p*1.51,"YXZ");
      if(name==="celestial")group.rotation.y=p*.49;
    }
    for(const {part,group} of batches){
      group.visible=part==="interior"||part==="detail"?!overview&&!closedOutside:part==="towers"?!inside||overview:true;
    }
    for(const {group,part} of batches)if(part==="fittings"){
      for(const node of group.children)if(node.isInstancedMesh)node.visible=node.count>0&&!closedOutside&&!overview;
    }
    masks[0].visible=!inside||overview;
    masks[1].visible=!overview&&!closedOutside;

  }
  meridianFloorLight(T,root,collection.maps.bounce);
  return {tick,root,batches,doors,wings};
}
