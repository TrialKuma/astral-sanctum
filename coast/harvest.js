"use strict";

// Harvestables share the skinned surface, light model, culling and LOD of the
// island creatures. Roots stay planted. The trunk bends and the canopy lags.
(()=>{
  const {register,blend,tint,TAU}=TideFauna;
  const {cos,sin,sqrt}=Math;
  register("tree",({joint,sweep,cord,vanes,root})=>{
    let seed=14678;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const trunk=joint([0,.09,0],root),crown=joint([0,1.49,0],trunk);
    const bark=(x,y,v,u)=>tint(0x824328,.7+.15*cos(u*TAU*9+v*2)+v*.4+.1*cos(31*u));
    sweep([[0,-.11,0,.4],[0,.18,0,.26],[.07,.81,-.06,.19],[-.041,1.4,.02,.156],
      [.08,1.8,.02,.093],[.03,2.56,-.15,0]],bark,v=>[trunk,crown,Math.max(0,(v-.65)*2.85)],{n:24,steps:4});
    for(let j=0;j<8;j++){
      const a=j*2.4,x=cos(a),z=sin(a);
      cord([[.05,.58,0],[x*.21,.19,z*.21],[x*.44,.032,z*.44],[x*.73,-.02,z*.66]],
        [.05,.12,.072,0],bark,trunk);
      for(let i=0;i<4;i++)vanes(x*.42,.025,z*.42,a+random(),.18+.28*random(),.056,-.23*random(),0x8bab58,root);
    }
    // Sunlit leaf fans, darker undersides and breaks between the branches.
    for(let j=0;j<13;j++){
      const a=j*2.4,r=j===12?0:1.02-j*.044,x=cos(a)*r,z=sin(a)*r,y=1.68+j*.105;
      cord([[0,1.04+.089*j,0],[x*.48,y-.36,z*.48],[x*.79,y-.29,z*.81],[x,y+.12,z]],
        [.107,.067,.041,0],bark,crown);
      for(let k=0;k<18;k++){
        const h=random()*TAU,d=sqrt(random())*.54;
        const cx=x+cos(h)*d,cz=z+sin(h)*d,cy=y+.25-d*.54+random()*.32;
        const leaf=blend(0x9f4114,0xffcd42,Math.min(1,.07+j*.052+random()*.58-d*.45));
        for(let l=0;l<5;l++)
          vanes(cx,cy,cz,h+l*1.257,.18+random()*.23,.064+.063*random(),.24*random()-.065,
            tint(leaf,.63+random()*.62),crown,-1);
      }
    }
    // Brass logging bands and a narrow strip of dyed sailcloth at axe height.
    for(const [y,w,c] of [[.68,.024,0xe4ab53],[.75,.088,0x166a68],[.83,.02,0xffd46d]]){
      const points=Array.from({length:31},(_,j)=>[.061+.202*cos(j*TAU/30),y+.036*sin(j*TAU/30),-.055+.202*sin(j*TAU/30)]);
      cord(points,w,c,trunk,{n:6,steps:1,coat:1});
    }
    return (b,{time,kick,lag,localX,localZ,fall})=>{
      b[trunk].rotation.x=localZ*(kick*.113+fall*.72);
      b[trunk].rotation.z=-localX*(kick*.113+fall*.72);
      b[crown].rotation.z=sin(time*1.65)*.039-.08*localX*lag;
      b[crown].rotation.x=cos(time*1.14)*.027+.06*localZ*lag;
    };
  });

  // Each cut has a deep foot and a clearer body. Use the settled reward,
  // including route copies whose names and source deposits can disagree.
  const stones={
    mana:[0x091d73,0x2388ff],dew:[0x024a30,0x24ed73],bud:[0x720620,0xff2334],
    focus:[0x742c03,0xffb31b],salt:[0x361162,0xb565ff],
    keen:[0x821740,0xf66bbd],dodge:[0x054a54,0x32e8e1],guard:[0x662b23,0xed7531],
    resist:[0x30145e,0x8072f0],swift:[0x3c5211,0xbad837]
  };
  const pearl=[0x434556,0xd6e0f3];
  function cut(T,stock,loot){
    const stone=Object.hasOwn(stones,loot)?stones[loot]:pearl;
    const cuts=stock.cuts??=new Map();
    if(cuts.has(stone))return cuts.get(stone);
    const foot=TideFauna.rgb(stone[0]),body=TideFauna.rgb(stone[1]);
    const {color,surface}=stock.geo.attributes,paint=color.clone();
    // Only the prisms carry depth, body and white reflection weights. Copy
    // the original rock and leaf colours untouched, even without the inlay.
    for(let i=0;i<color.count;i++)if(surface.getX(i)===3){
      const dark=color.getX(i),lit=color.getY(i),white=color.getZ(i);
      for(let j=0;j<3;j++)paint.array[3*i+j]=foot[j]*dark+body[j]*lit+white;
    }
    function layer(src){
      const g=new T.BufferGeometry();
      for(const [name,attr] of Object.entries(src.attributes))g.setAttribute(name,name==="color"?paint:attr);
      g.setIndex(src.index);g.boundingSphere=src.boundingSphere;
      return g;
    }
    const {joints,animate,asset}=stock;
    const rig={joints,animate,asset,geo:layer(stock.geo),low:layer(stock.low),dye:new T.Color().fromArray(body)};
    cuts.set(stone,rig);
    return rig;
  }
  register("crystal",({root,joint,grid,vertex,dot,vanes})=>{
    const shard=joint([0,.17,0],root);
    for(let j=0;j<14;j++){
      const a=j*2.4,dx=cos(a),dz=sin(a),r=.57+.158*sin(j*13);
      dot([dx*r,.06,dz*r],[.27,.15+.1*cos(a),.28],blend(0x354d58,0x977e52,.5+.42*cos(j)),root,0,0,8);
      for(let k=0;k<3;k++)vanes(dx*r,.12,dz*r,a+.7*k,.47,.074,-.29-.18*sin(j+k),0x628744,root);
    }
    for(let i=0;i<12;i++){
      const a=i*2.4,d=i===0?0:.23+.032*i,x=cos(a)*d,z=sin(a)*d;
      const height=i===0?2.25:1.41+.39*cos(3.8*i)-.048*i,w=i===0?.4:.155+.059*sin(i*1.3);
      for(let j=0;j<6;j++)grid(2,5,(u,v,col,row)=>{
        const phi=j*TAU/6+a;
        const f=[0,.27,.57,.705,.81,1][row],r=w*[.7,.93,.98,1,.94,.008][row];
        const px=x*(1+f*1.12)+r*(cos(phi)*(1-u)+cos(phi+TAU/6)*u);
        const pz=z*(1+f*1.12)+r*(sin(phi)*(1-u)+sin(phi+TAU/6)*u);
        const face=.84+.29*cos(phi*2+2)+.12*sin(phi*3+i);
        const white=row===5?.89:row===4?.16+.14*sin(j):col===2?.085:.004;
        const crown=row===4?1.15:1;
        vertex([px,height*f,pz],[(1-f)*face,f*face*crown*(1-white),white],shard,3,.085+f*.19,[u,f]);
      });
    }
    return (b,{time,kick,localX,localZ,fall})=>{
      b[shard].rotation.y=.012*sin(time*1.71);
      b[shard].rotation.z=-kick*.14*localX;
      b[shard].rotation.x=kick*.14*localZ;
      b[shard].position.y-=fall*.86;
    };
  },cut);
})();
