"use strict";

// The expedition keeps world coordinates. Each shipyard or hall owns a
// small, rotated walk mesh. Being under the academy is different from
// being on its skywalk, despite identical XZ coordinates.
globalThis.GrandeReaches=(()=>{
  const {abs,sin,cos,hypot,min,max}=Math;
  // Offsets are in the survey's local frame. Keep the whole mouth of
  // each pier on dry land, clear of the final scatter and rock colliders.
  const corrections={"north-ebisdo":[-2,0],bell:[2,.25],reed:[-2.5,-1.5],kiln:[2,-.5],star:[4,-2]};
  // The cape hosts the shell hall. Keep its original survey for old
  // handoffs, its packet, its progression requirement and its pier length.
  const berths={tide:{home:"port",x:13,z:326,rot:-2.94}};
  // East of the market stalls, outside the existing patrol's notice.
  const gateShift={x:6,z:-2};
  const market=-44.36,old=-32.6;
  function survey(meta,world){
    const id=meta.id,data=ReachSites[id],plan=Reaches.plan(meta,true);
    const berth=berths[id],{campus,deck,H}=plan,rot=berth?.rot??data.rot,c=cos(rot),s=sin(rot);
    const offset=campus?gateShift:{x:0,z:0};
    const end=campus?76+offset.z:deck.maxZ+data.dist+1;
    const [dx,dz]=corrections[id]||[0,0];
    const x=berth?berth.x-s*end:data.x+c*dx+s*dz;
    const z=berth?berth.z-c*end:data.z-s*dx+c*dz;
    const local=(u,v)=>({x:(u-x)*c-(v-z)*s,z:(u-x)*s+(v-z)*c});
    const point=(u,v)=>({x:x+u*c+v*s,z:z-u*s+v*c});
    const landing=point(offset.x,end);
    function savedLocal(u,v){
      if(!berth||onDeck(u,v))return local(u,v);
      const x=u-data.x,z=v-data.z,c=cos(data.rot),s=sin(data.rot);
      return {x:x*c-z*s-dx,z:x*s+z*c-dz};
    }
    if(campus){
      const f=plan.slabs.find(f=>f.type==="market");
      f.x1+=offset.x;f.x2+=offset.x;f.z1+=offset.z;f.z2+=offset.z;
      for(const a of [...plan.pads,...plan.props,...plan.blocks]){
        if(a.y< -40&&abs(a.x)<10&&a.z>58){a.x+=offset.x;a.z+=offset.z;}
      }
      for(const step of [plan.visit[0],plan.visit.at(-1)]){step[0]+=offset.x;step[1]+=offset.z;}
    }
    const edgeY=world.floor(landing.x,landing.z);
    const base=campus?edgeY-market+.1:id==="north-ebisdo"?16.95:
      id==="reed"?1.64:max(.92,edgeY+.18);
    function entry(q){
      return campus?abs(q.x+106)<1.62&&abs(q.z+23.2)<.72:
        abs(q.x)<3.06&&abs(q.z-end)<.72;
    }
    function onDeck(u,v){
      if(campus||abs(u-x)>60||abs(v-z)>60)return false;
      const q=local(u,v);
      return q.z>=deck.minZ-1e-5&&(q.z<=deck.maxZ+1e-5?q.x>=deck.minX-1e-5&&q.x<=deck.maxX+1e-5:
        q.z<=end+1e-5&&abs(q.x)<=3.50001);
    }
    // Lower the boards at the last few metres, matching both the render
    // vertices and collision surface to the grade at this shore.
    function dockHeight(u,v){
      if(campus||v<deck.maxZ)return base;
      const k=plan.clamp((v-deck.maxZ)/(end-deck.maxZ));
      const edge=point(min(2.9,max(-2.9,u)),end);
      const lip=max(edgeY-.42,min(edgeY+.42,world.floor(edge.x,edge.z)))+.08;
      // The shell hall packet has one continuous plank from deck to lip.
      return base+(lip-base)*(berth?k:k*k*k);
    }
    function height(q,h){
      const ramp=plan.stairs.some(a=>plan.onStair(a,q.x,h,q.z));
      const pad=campus&&plan.pads.some(a=>abs(a.y-h)<.12&&hypot(a.x-q.x,a.z-q.z)<2.1);
      return dockHeight(q.x,q.z)+h+(ramp ? .12 : pad ? .115 : .025);
    }
    const view=point(offset.x,end+(campus?6.6:4.2));
    const bounds={minX:Infinity,minZ:Infinity,maxX:-Infinity,maxZ:-Infinity};
    if(!campus){
      for(const u of [deck.minX,deck.maxX])for(const v of [deck.minZ,deck.maxZ]){
        const q=point(u,v);
        for(const a of [bounds,world.bounds]){
          a.minX=min(a.minX,q.x-5);a.maxX=max(a.maxX,q.x+5);
          a.minZ=min(a.minZ,q.z-5);a.maxZ=max(a.maxZ,q.z+5);
        }
      }
    }
    return {id,plan,name:meta.name,rot,c,s,x,z,base,point,local,end,view,landing,entry,onDeck,dockHeight,height,
      home:world.byId.get(berth?.home??id),savedLocal,H,campus,bounds,offset,radius:campus?142:meta.large?54:38};
  }
  function create(world){
    const plots=Reaches.catalogue.filter(m=>world.byId.has(m.id)).map(m=>survey(m,world));
    const byId=new Map(plots.map(v=>[v.id,v])),campus=byId.get("plorant");
    const north=byId.get("north-ebisdo");
    if(campus){
      const gate=campus.landing;
      campus.home.survey.academyGate=(x,z)=>{
        const u=abs(x-gate.x),v=z-gate.z;
        return abs(u-4)<1.16&&abs(v)<1.16||
          abs(u-4)<.75&&(abs(v+4)<.75||abs(v-6)<.75);
      };
    }
    if(north){
      const region=north.home.survey;
      region.waterfront=north.onDeck;
      // The coastal heightfield extends beyond the walkable contour.
      // Cut a shallow berth under the actual sloping gangway.
      region.berth=(x,z,y)=>{
        if(z> -109||x> -46||x< -150)return y;
        const q=north.local(x+region.x,z+region.z),deck=north.plan.deck;
        const lip=north.dockHeight(q.x,q.z)-.26;
        const bank=max(abs(q.x)-4.1,q.z-north.end-.05,deck.maxZ-q.z);
        const platform=max(q.z-deck.maxZ-.4,abs(q.x)-37);
        const k=north.plan.clamp(1-min(bank,platform)/1.4);
        return y+min(0,lip-y)*k;
      };
    }
    // A hero switch may be saved while standing halfway up a staircase.
    // Reject stale positions instead of materializing in a wall or in water.
    function resume(a){
      const b=byId.get(a?.reachId);
      if(!b||!Number.isFinite(a.reachHeight)||!Number.isFinite(a.x+a.z))return;
      const q=b.savedLocal(a.x,a.z),P=b.plan,h=P.floor(q.x,q.z,a.reachHeight);
      if(!Number.isFinite(h)||abs(h-a.reachHeight)>.03||b.campus&&h<old-.01)return;
      if(P.blocks.some(o=>h<o.y+o.h-.025&&h+2.3>o.y&&P.hit(q.x,q.z,o)))return;
      return {b,q,h};
    }
    function bind(player,saved,canVisit){
      let plot,motor,lastX,lastZ,loaded=false;
      const publish=()=>{
        const loc=plot.point(motor.p.x,motor.p.z);
        lastX=player.x=loc.x;lastZ=player.z=loc.z;
      };
      function leave(){plot=motor=null;}
      function enter(b,q,y){
        plot=b;motor=b.plan.create();
        Object.assign(motor.p,q,{y});
        publish();
      }
      function sync(){
        if(plot&&(lastX!==player.x||lastZ!==player.z))leave();
      }
      const restored=resume(saved);
      if(restored&&player.x===saved.x&&player.z===saved.z)enter(restored.b,restored.q,restored.h);
      function tick(dt){sync();motor?.stepDoors(dt);}
      const oldLanding=campus?.point(-106,-23.2);
      function move(dx,dz,canStep){
        sync();
        const x=player.x+dx,z=player.z+dz;
        if(!plot){
          for(const b of plots){
            const gate=b.campus?oldLanding:b.landing;
            if(abs(gate.x-x)>5||abs(gate.z-z)>5)continue;
            const next=b.local(x,z);
            if(!b.entry(next))continue;
            const prev=b.local(player.x,player.z);
            const step=b.campus?next.z+23.2:b.end-next.z;
            if(step<0||step>abs(next.z-prev.z)+1e-6)continue;
            if(!canVisit(b.id)){
              if(b.home.id!==b.id)return 0;
              continue;
            }
            if(!canStep(x,z))return 0;
            enter(b,next,b.campus?old:0);
            return hypot(dx,dz);
          }
          return;
        }
        const q=motor.p,b=plot,next=b.local(x,z);
        if(b.entry(next)&&(b.campus?next.z< -23.2&&abs(q.y-old)<.01:next.z>b.end)){
          if(!canStep(x,z))return 0;
          player.x=x;player.z=z;leave();
          return hypot(dx,dz);
        }
        const d=motor.move(dx*b.c-dz*b.s,dx*b.s+dz*b.c,0);
        publish();return d;
      }
      function surface(x,z){
        if(!plot){
          if(!campus)return;
          const dx=x-campus.landing.x,dz=z-campus.landing.z;
          if(abs(dx)<6.5&&dz>=-5&&dz<=8)
            return campus.base+market+(dx*dx+dz*dz<4.4?.115:.025);
          return;
        }
        const q=plot.local(x,z),P=plot.plan,h=P.floor(q.x,q.z,motor.p.y);
        if(Number.isFinite(h))return plot.height(q,h);
        if(hypot(q.x-motor.p.x,q.z-motor.p.z)<8)return plot.base+motor.p.y;
      }
      // The motor and the camera use a continuous ramp. A planted boot,
      // however, rests on the top face of one of the actual stair treads.
      function tread(x,z){
        if(!plot)return;
        const q=plot.local(x,z),P=plot.plan;
        for(const a of P.stairs){
          if(abs((a.cross?q.z:q.x)-a.x)>a.w*.5)continue;
          const t=((a.cross?q.x:q.z)-a.z0)/(a.z1-a.z0);
          if(t<0||t>1||abs(a.y+t*a.h-motor.p.y)>.86)continue;
          const step=min(a.n,Math.floor(t*a.n+1e-7)+1);
          return plot.dockHeight(q.x,q.z)+a.y+step*a.h/a.n;
        }
      }
      function pad(){
        if(!campus||plot&&plot!==campus)return;
        const q=plot?motor.p:campus.local(player.x,player.z);
        return campus.plan.pads.find(t=>abs(t.y-(plot?q.y:market))<.2&&hypot(q.x-t.x,q.z-t.z)<2.04);
      }
      function choices(){
        const a=pad();
        return a?campus.plan.pads.filter(t=>t.group===a.group&&t!==a):[];
      }
      function transfer(k){
        const src=pad(),to=choices().find(t=>t.k===k);
        if(!src||!to||!canVisit(campus.id))return false;
        if(!plot)enter(campus,campus.local(player.x,player.z),market);
        if(!motor.transfer(k)){if(src.y===market)leave();return false;}
        publish();
        if(to.y===market)leave();
        player.moving=false;return true;
      }
      const calibrate=()=>plot?.campus&&motor.location()==="校准室"&&motor.p.z>2;
      let vista;
      function approach(sn,cs){
        if(plot?.campus&&motor.p.y===0&&motor.p.z>91){
          const q=motor.p,f=plot.plan.clamp;
          const a=f((cs-.82)/.16)*f((9-abs(q.x))/6)*f((q.z-91)/15);
          vista=168;
          return a*a*(3-2*a);
        }
        for(const b of plot?[plot]:plots){
          if(b.campus||abs(player.x-b.landing.x)>19||abs(player.z-b.landing.z)>19)continue;
          const q=b.local(player.x,player.z),z=q.z-b.plan.D;
          if(abs(q.x)>7||z<3||q.z>b.end+12)continue;
          const f=b.plan.clamp;
          const a=f((sn*b.s+cs*b.c-.62)/.33)*f((7-abs(q.x))/5)*f((z-4)/13)*f((b.end+12-q.z)/7);
          vista=b.id==="north-ebisdo"?136:b.id==="port"?94:b.id==="reed"?112:104;
          return a*a*(3-2*a);
        }
        return 0;
      }
      // Pull the orbit arm in front of the closed facade. This also runs
      // from the shore, before the player steps onto the walk mesh. Only
      // an actual entry through a door may switch to a cutaway.
      function limitArm(x,z,y,sn,cs,run,slope){
        if(plot&&inside())return run;
        let limit=run;
        for(const b of plots){
          if(plot&&plot!==b||abs(player.x-b.x)>108||abs(player.z-b.z)>108)continue;
          const P=b.plan,q=b.local(x,z),dx=sn*b.c-cs*b.s,dz=sn*b.s+cs*b.c;
          // The academy floats above a playable market. Leave the ground
          // view to the separate underside cut instead of testing its roof.
          if(b.campus&&(!plot||motor.p.y<0))continue;
          if(y>b.base+P.H*3.5)continue;
          const actor=b.local(player.x,player.z);
          const cross=(a,u,v,du,dv,wall,span)=>{
            if(abs(a)<wall-.01||a*du>=0)return;
            const t=(Math.sign(a)*wall-u)/du;
            if(t>run+4)return;
            const side=abs(v+dv*max(t,0));
            const miss=P.clamp((side-span-2)/(2+.13*max(t,0)));
            if(miss===1)return;
            const top=b.base+(side<P.W+3?P.H*(b.id==="north-ebisdo"?15:10):P.H*5);
            const over=P.clamp((y+t*slope-top-3)/8);
            // Keep a useful three-quarter view beneath a deep portico.
            // The exterior mask in reachSection clips the remaining lip.
            const k=max(miss,over),near=min(run,max(10,t-2.25));
            limit=min(limit,near+(run-near)*k*k*(3-2*k));
          };
          cross(actor.z,q.z,q.x,dz,dx,P.D,P.F);
          cross(actor.x,q.x,q.z,dx,dz,P.F,P.D);
        }
        return limit;
      }
      function blocksCamera(x,z,height){
        const q=plot.local(x,z),P=plot.plan,h=motor.p.y+height;
        if(P.blocks.some(b=>b.kind!=="rail"&&h>b.y-.1&&h<b.y+b.h+.15&&P.hit(q.x,q.z,b,.21)))return true;
        for(const d of P.doors){
          if(h<d.y||h>d.y+P.H)continue;
          const a=abs(q.x-d.x),b=abs(q.z-d.z);
          if((d.side?a:b)<.3&&(d.side?b:a)<d.w/2+.2&&
            (h>d.y+3.4||(d.side?b:a)+.18>d.w*.5*motor.opens[d.id]))return true;
        }
        return P.slabs.some(f=>f.y>motor.p.y+.25&&h>=f.y-.6&&
          q.x>f.x1&&q.x<f.x2&&q.z>f.z1&&q.z<f.z2);
      }
      function inside(){
        if(!plot)return false;
        const {x,z,y}=motor.p,P=plot.plan;
        if(abs(x)<P.F&&abs(z)<P.D&&y>=0&&y<3*P.H-.01)return true;
        // A boarded roof is playable too. Above its last flight the ship,
        // the conduit and the lantern tower all overhang the upper terrace.
        if(P.meta.large&&abs(x)<P.W&&abs(z)<P.D&&abs(y-3*P.H)<.02)return true;
        return P.extra.some(r=>x>r.l&&x<r.r&&z>r.a&&z<r.b&&abs(y-r.y)<.6);
      }
      return {sync,tick,move,surface,tread,pad,choices,transfer,leave,approach,limitArm,blocksCamera,get vista(){return vista},
        get plot(){return plot},get active(){return !!plot},get inside(){return inside()},
        get local(){return motor?.p},get level(){return motor?.p.y},get opens(){return motor?.opens},
        get isolated(){return !!plot&&(plot.campus||motor.p.z<plot.plan.deck.maxZ)},
        get lab(){return calibrate()},get loaded(){return loaded},
        toggle(){if(calibrate())loaded=!loaded;},
        location:()=>motor&&(pad()?.name||motor.location())||""};
    }
    return {plots,byId,north,campus,bind,resume,
      at:(x,z)=>plots.find(b=>b.onDeck(x,z))};
  }
  return {create};
})();
