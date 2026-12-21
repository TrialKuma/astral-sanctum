"use strict";

// Caches are persistent discoveries, independent of damageable sites, daily
// charges, and the combat event scheduler. All positions below are map-local.
globalThis.GrandeSupplies=(()=>{
  const field=[
    // home, landmark, x, z, facing in quarter turns, contents, name
    ["port","quay",30,94,0,"forge","埠头工具箱"],
    ["port","mill",-90.75,-85.5,0,"folio","风车邮箱"],
    ["guild","market",-103,-5,0,"folio","西市寄存箱"],
    ["guild","foundry",264.85,-90,0,"forge","铜轨备料箱"],
    ["plorant","college",-126,-65,0,"folio","学院书箱"],
    ["plorant","mine",34,103,1,"forge","矿工备料箱"],
    ["north-ebisdo","wharf",-138,9,0,"forge","栈桥修缮箱"],
    ["north-ebisdo","cliff",145.5,-150.4,0,"folio","观潮记录箱"]
  ].flatMap(([home,id,x,z,q,kind,name])=>{
    const map=Coast.byId.get(home);
    return map?[{id:"cache-"+id,name,kind,home,x:x+map.x,z:z+map.z,q}]:[];
  });
  const court=globalThis.MeridianCourt;
  const fittings=(court?.fittings||[]).map(f=>({
    ...f,home:"guild",x:f.x+Grande.guildX+court.x,z:f.z+court.z,q:f.q||0,
    y:court.base+f.level*court.plan.H+(f.level?.021:.053)
  }));
  const [duty,desk,seal]=fittings;
  const clerk=duty&&{...duty,name:"值夜员",model:"herald",zone:"guild"};
  const chests=field.slice();
  if(desk)chests.push({...desk,name:"值房补给箱",kind:"forge"},{...seal,name:"回执箱",kind:"seal"});

  // Equipment in the atrium is never visible outside, through the walls of
  // the annexes, or from an unrelated floor of the cutaway.
  function visible(s,a){
    if(a.level===undefined)return !s.court?.inside;
    const c=s.court;
    return !!c?.inside&&!c.room&&Math.round(c.level/court.plan.H)===a.level;
  }
  const hasTime="receipt-tide",hasRoute="receipt-route";
  const lidTime=1.24;
  const receipts={
    "cache-quay":"这张收据上画着南湾的路牌，旁边还晾着一张渔网。",
    "cache-mill":"看这张，麦壳都压在纸里了。南埃比斯度西北的风车，旁边堆着木料。",
    "cache-market":"这一箱寄放在西市，房檐下有盏小灯，出了巷口就能看见。",
    "cache-foundry":"这张沾了机油。城外铜轨工场，找墙上挂大齿轮的那一间。",
    "cache-college":"这是特纳学院的藏书章。箱子就放在学院的石廊外。",
    "cache-mine":"这张纸背面全是蓝色孢子。博洛伦浅层矿口往西，蘑菇底下找找。",
    "cache-wharf":"北边水货栈的木板上开了条水槽，修船的工具箱就搁在旁边。",
    "cache-cliff":"最后这张被水打湿了。北埃比斯度水幕裂口西边，那块能躲逆流的礁石。"
  };
  function create(game,fx){
    const s=game.state,p=s.player,found=s.worldEvents;
    let pending="",readAt=0;
    const unlocked=()=>!!(found[hasTime]&&found[hasRoute]);
    const blocked=()=>!s.running||!!s.travel||!!s.aim||!!s.activeEvent||s.fallenAt!=null||
      s.recoverUntil!=null||p.hp<=0||!!p.roll||p.stunUntil>s.time||game.inCombat();
    function blocks(x,z){
      for(const a of field){
        const dx=Math.abs(x-a.x),dz=Math.abs(z-a.z);
        if(dx>1.1||dz>1.1)continue;
        const u=Math.max(0,(a.q?dz:dx)-.71),v=Math.max(0,(a.q?dx:dz)-.45);
        if(u*u+v*v<.36*.36)return true;
      }
      return false;
    }
    function reachable(a){
      if(!a||!visible(s,a)||Math.hypot(a.x-p.x,a.z-p.z)>(a===clerk?3.75:2.65))return false;
      if(a.home!==game.zone()||blocked())return false;
      if(a.level!==undefined){
        const c=s.court;
        if(Math.abs(c.level-a.level*court.plan.H)>.12)return false;
        // Ignore just this fixture along the approach. The lid's far corners
        // must not occlude themselves when approached diagonally.
        const len=Math.hypot(a.x-p.x,a.z-p.z);
        for(let d=.22;d<len;d+=.22){
          const x=p.x+(a.x-p.x)*d/len-c.X,z=p.z+(a.z-p.z)*d/len-c.Z;
          if(!court.plan.clear(x,c.level,z,a.id)||court.plan.floor(x,z,c.level)!==c.level)return false;
        }
        return true;
      }
      if(!Coast.clear(p,a))return false;
      if(a.home==="guild"&&globalThis.GrandeCity&&!GrandeCity.clear(p.x-Grande.guildX,p.z,a.x-Grande.guildX,a.z))return false;
      for(let i=1;i<6;i++)if(!Coast.walkable(p.x+(a.x-p.x)*i/6,p.z+(a.z-p.z)*i/6))return false;
      return true;
    }
    function nearby(){
      return chests.find(a=>!found[a.id]&&reachable(a));
    }
    function label(a){
      return (a.kind==="seal"&&!unlocked()?"查看":"打开")+" · "+a.name;
    }
    function hint(){
      if(!found[hasTime]&&!found[hasRoute])return "一楼东机房校潮时，二楼西书库查航线。";
      if(!found[hasTime])return "潮时还空着，去一楼东机房看看。";
      if(!found[hasRoute])return "还差航线，去二楼西书库转转地球仪。";
      return "锁舌弹开了。回执箱在三楼南廊，刚上楼就能看见。";
    }
    function voice(knibbs,ric,haart,face="thoughtful"){
      return [Grande.hero,({knibbs,ric,haart})[Grande.hero],face];
    }
    function objective(){
      if(!clerk||!s.court?.inside)return;
      if(found[seal.id]||!s.story[clerk.id]&&!found[hasTime]&&!found[hasRoute])
        return ["悬潮天衡院",s.court.location()];
      return ["小满号的回执",!found[hasTime]?"一楼东 · 潮汐机房":
        !found[hasRoute]?"二楼西 · 航图书库":"三楼南廊 · 回执箱"];
    }
    function letter(){
      return [
        [Grande.hero,"「小满号拆下来的木板，做了八只补给箱。遇上赶夜路的，替我送一程。」","thoughtful"],
        voice("船长这笔字，还是这么难认。","怪不得收不到酒钱。……算了，算我的。","原来如此。它把最后一趟航程拆成了八段。","wry")
      ];
    }
    const canRead=()=>!!(seal&&found[seal.id]&&!s.story["receipt-open"]&&s.time>=readAt&&reachable(seal));
    function receipt(){
      if(canRead())return {id:"receipt-open",lines:letter()};
    }
    function converse(){
      if(!clerk||!reachable(clerk))return;
      const say=(text,face="neutral")=>["herald",text,face];
      const scene={id:clerk.id,duty:clerk.name};
      if(found[seal.id]){
        if(!s.story["receipt-open"])return {id:"receipt-open",lines:letter()};
        const next=field.find(a=>!found[a.id]);
        return {...scene,lines:next?[
          say("船长在每只箱子上都刻了星印。还有没签收的，我翻给你看。","relieved"),
          say(receipts[next.id],"thoughtful")
        ]:[
          say("八个地方的回执都到了。你看，拼起来正好是一条小船。","relieved"),
          voice("好家伙，拆了船，倒把航线留下了。","行。下次有它的信，送到我店里。","有趣。船走的是水路，信走的是人情。","wry")
        ]};
      }
      if(s.story[clerk.id])return {...scene,lines:[say(hint(),"thoughtful")]};
      return {...scene,lines:[
        say("昨晚，三楼回执箱响了一声。送件的是“小满号”。可那条船，十年前就拆了。","concern"),
        voice("那艘破船？船板还垫在南湾的栈桥底下呢。","这倒稀奇。它还欠我两桶酒钱。","旧式潮印锁。知道送件的时刻和航线就能开。","wry"),
        say(found[hasTime]||found[hasRoute]?hint():"一楼东机房能校潮时，二楼西书库的地球仪上有航线。能帮我看看三楼南廊那只箱子吗？","thoughtful")
      ]};
    }
    function operate(room){
      if(!s.court?.inside||room!==s.court.room||!room||blocked())return;
      const key=room.i===1?hasTime:room.i===2?hasRoute:null;
      if(!key||found[key])return;
      found[key]=true;
      pending=unlocked()?"两道潮印吻合 · 三楼南廊传来一声轻响":
        room.i===1?"潮时 · 子夜　航线藏在二楼西书库":"航线 · 小满号　潮时记在一楼东机房";
      game.save();
    }
    function afterFocus(){
      if(pending&&s.running){
        if(s.court?.inside)game.news(pending);
        pending="";
      }
    }
    function open(id){
      const a=chests.find(b=>b.id===id);
      if(!a||found[id]||!reachable(a))return;
      const final=a.kind==="seal";
      if(final&&!unlocked()){
        return {id:"receipt-lock",lines:[[Grande.hero,"锁面上刻着潮时和航线。"+hint(),"thoughtful"]]};
      }
      const items={};
      if(a.kind!=="folio")items.alloy=1;
      if(a.kind!=="forge"){
        const card=Rift.skills[s.deck[0]]||Rift.skills[Rift.starter];
        items.scroll=1;
        items[card.cost[0]]=1;
      }
      const names=GrandeProgression.money;
      // Bind at collection, not creation. Switching hero replaces the live
      // material pouch, but the lid and both clues belong to the shared world.
      for(const k of Object.keys(items))s.materials[k]+=items[k];
      found[id]=true;
      game.save();
      const reward=Object.keys(items).map(k=>names[k]+" +1").join(" · ");
      fx("release",a.x,a.z,{radius:1.14,color:"#ffe59c",life:.65});
      game.news(reward);
      if(final){
        readAt=s.time+lidTime;
        return {id:"receipt-open",items};
      }
      return {items};
    }
    return {clerk,chests,visible,blocks,nearby,label,open,converse,operate,afterFocus,unlocked,objective,
      canTalk:()=>reachable(clerk),canRead,receipt};
  }

  function makeView(T,scene,ground,light){
    const slots=new Map();
    let build,star;
    function sparkle(){
      if(!star){
        const image=document.createElement("canvas");
        image.width=image.height=64;
        const g=image.getContext("2d"),halo=g.createRadialGradient(32,32,0,32,32,32);
        halo.addColorStop(0,"#fffbd1");halo.addColorStop(.32,"#ffb22a88");halo.addColorStop(1,"#ffc33a00");
        g.fillStyle=halo;g.fillRect(0,0,64,64);
        g.fillStyle="#fffbd1";g.beginPath();g.moveTo(32,0);
        for(const [x,y,u,v] of [[35,29,60,32],[35,35,32,64],[29,35,4,32],[29,29,32,0]])g.quadraticCurveTo(x,y,u,v);
        g.fill();
        const map=new T.CanvasTexture(image);map.colorSpace=T.SRGBColorSpace;
        star=new T.SpriteMaterial({map,depthWrite:false,toneMapped:false});
      }
      return new T.Sprite(star);
    }
    function place(a){
      build??=globalThis.createSupplyArt(T,light);
      const model=build(a.kind),{root}=model,glint=sparkle(),{x,z}=a;
      root.name=a.name;
      root.position.set(x,a.y??ground(x,z),z);
      if(a.y==null){
        const slope=v=>T.MathUtils.clamp(v,-.24,.24);
        const dx=slope(ground(x+.5,z)-ground(x-.5,z)),dz=slope(ground(x,z+.5)-ground(x,z-.5));
        root.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(-dx,1,-dz).normalize());
      }
      root.rotateY(a.q*Math.PI/2);
      root.add(glint);scene.add(root);
      const slot={...model,glint};
      slots.set(a,slot);
      return slot;
    }
    return (game,zone,inView)=>{
      const s=game.state;
      for(const a of chests){
        let slot=slots.get(a);
        if(!game.supplies||a.home!==zone||!inView(a.x,a.z)||!visible(s,a)){
          if(slot)slot.root.visible=false;
          continue;
        }
        slot??=place(a);
        slot.root.visible=true;
        const taken=!!s.worldEvents[a.id];
        if(slot.owner!==s||taken!==slot.taken){
          slot.since=slot.owner===s&&taken?s.time:-Infinity;
          slot.owner=s;slot.taken=taken;
        }
        const open=taken?Math.min(1,(s.time-slot.since)/lidTime):0;
        if(slot.open!==open){slot.setOpen(open);slot.open=open;}
        const glint=slot.glint;
        glint.visible=!taken;
        if(!taken){
          const shimmer=Math.sin(3.3*s.time+a.x);
          glint.position.y=1.17+.055*shimmer;
          glint.scale.setScalar((a.kind==="seal"&&!game.supplies.unlocked()?.48:.86)+.14*shimmer);
        }
      }
    };
  }
  return {create,clerk,visible,makeView};
})();
