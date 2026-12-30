"use strict";
// The printed chart, flyout and compass share one absolute coordinate system.
// Never use these records as movement commands, checkpoints or gate keys.
(function(root,make){
  const api=make(root);
  if(typeof module==="object"&&module.exports)module.exports=api;
  else root.CoastCoordinates=api;
})(globalThis,function(root){
  const {abs,hypot,round}=Math,finite=Number.isFinite;
  const display=n=>(abs(n)<.005?0:n).toFixed(2);
  const number="([+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+))";
  const pair=new RegExp("^"+number+"(?:\\s*[,;、]\\s*|\\s+)"+number+"$");
  const named=new RegExp("^(?:(.{1,130}?)\\s*\\|\\s*)?X\\s*[:=]?\\s*"+number+
    "(?:\\s*[,;、·]\\s*|\\s+)Z\\s*[:=]?\\s*"+number+
    "(?:(?:\\s*[,;、·]\\s*|\\s+)Y\\s*[:=]?\\s*"+number+")?$","i");
  function parse(value){
    if(typeof value!=="string"||value.length>256)return null;
    const text=value.normalize("NFKC").replace(/[−–—]/g,"-").trim();
    const wrapped=text[0]==="("&&text.endsWith(")")||text[0]==="["&&text.endsWith("]");
    const label=named.exec(text),digits=label||pair.exec(wrapped?text.slice(1,-1).trim():text);
    if(!digits)return null;
    const x=Number(digits[label?2:1]),z=Number(digits[label?3:2]);
    if(!finite(x)||!finite(z))return null;
    const point={x,z};
    if(label?.[1])point.title=label[1].trim();
    if(label?.[4]!=null){
      const y=Number(label[4]);
      if(!finite(y)||abs(y)>500)return null;
      point.y=y;
    }
    return point;
  }
  function format({title,x,z,y}){
    return (title?title+" ｜ ":"")+"X "+display(x)+", Z "+display(z)+(finite(y)?", Y "+display(y):"");
  }
  function within(world,p){
    const b=world?.bounds;
    return !!(b&&p&&finite(p.x)&&finite(p.z)&&p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ);
  }
  function address(home){
    if(home.address||home.doorplate)return home.address||home.doorplate;
    // Homes have persistent zero-based plot IDs, even when several cottages
    // share a name. Display them as one-based door numbers for players.
    const n=home.index??home.id;
    return Number.isInteger(n)?(n+1)+"号":"";
  }
  function floorLabel(level,H){
    if(!finite(level)||!H||level<-.05)return "";
    const n=round(level/H);
    return abs(level-n*H)<.12?(n+1)+"层":"楼梯";
  }
  function point(world,x,z,y,zone,place="",floor="",room="",door=""){
    const title=Array.from(new Set([world.byId.get(zone)?.name||"海面",place,room,floor,door].filter(Boolean))).join(" · ");
    const data={x,z,y:finite(y)?y:null,zone,place,floor,room,door,title};
    data.text=format(data);
    return data;
  }
  // The outdoor floor() also has an internal default for missing terrain.
  // Only read it where a surveyed land or bridge actually exists.
  function terrain(world,x,z){
    const deck=world.deck(x,z),plot=world.reaches?.at(x,z);
    if(plot){
      const q=plot.local(x,z),y=plot.height(q,0);
      if(finite(y))return {y,zone:plot.home.id,place:plot.name};
    }
    const island=world.land(x,z);
    if(deck||island){
      const zone=island?.id||(deck.t<.5?deck.b.from:deck.b.to);
      // A pond's surveyed bed is below the water mesh. Keep its visible
      // plane for projection only, never offer a submerged floor as footing.
      if(!deck&&world.pools?.[zone]?.some(pool=>world.basin(island,pool,x,z)<1.02))
        return {y:.76,water:true,zone,place:"水面"};
      return {y:world.floor(x,z),zone,place:deck?.b.name||""};
    }
    const u=world.uplands?.at(x,z);
    if(u&&finite(u.y))return {y:u.y,zone:u.t<.5?u.b.from:u.b.to,place:u.b.coast?"海岬":u.b.name||""};
    return null;
  }
  function describe(world,p){
    const q=terrain(world,p.x,p.z);
    const r=point(world,p.x,p.z,finite(p.y)?p.y:q?.water?null:q?.y,q?.zone,q?.place);
    if(q?.water&&r.y===null)r.mapY=q.y;
    if(p.title){r.title=p.title;r.text=format(r);}
    return r;
  }
  function location(game){
    const s=game?.state,p=s?.player,world=game?.catalogue?.world;
    if(!world||!finite(p?.x)||!finite(p.z))return null;
    const {x,z}=p,zone=game.zone(),arch=s.arch?.world;
    if(arch&&s.arch.active){
      const {p:foot,home}=arch,area=world.byId.get("lusgate")?.survey;
      const y=finite(area?.base)&&finite(foot.y)?area.base+foot.y:s.arch.surface?.(x,z);
      const i=root.SunWalk?.findStop(foot.y)??-1;
      const floor=home||s.arch.outside?"":i>=0?(i+1)+"层":foot.on?"升降途中":foot.kind==="stairs"?"环梯":"";
      const name=home?.name||root.archLanding?.(arch,false,game)?.title||root.SunWalk?.names[i]||"";
      return point(world,x,z,y,"lusgate",name,floor,home?"室内":"",home?address(home):"");
    }
    const r=s.reach,c=s.court,d=s.dwelling;
    if(r?.active){
      const area=r.plot,room=r.location();
      return point(world,x,z,r.surface(x,z),area.home.id,area.name,
        floorLabel(r.level,area.H),[room,r.inside?"室内":""].filter(Boolean).join(" · "));
    }
    if(c?.active){
      const room=c.room?.name||c.location?.()||"";
      return point(world,x,z,c.surface(x,z),zone,"悬潮天衡院",floorLabel(c.level,root.MeridianCourt?.plan.H),
        [room,c.inside?"室内":""].filter(Boolean).join(" · "));
    }
    const home=d?.current;
    if(home)return point(world,x,z,d.surface(x,z)??home.y,zone,home.layout?.name||home.name,"","室内",address(home));
    const q=terrain(world,x,z);
    return point(world,x,z,r?.surface?.(x,z)??d?.surface?.(x,z)??(q?.water?null:q?.y),zone||q?.zone,q?.place);
  }
  // For an orthographic ray, z = z0 + rise * altitude. Search from above
  // so a near slope hides ground behind it. A missed cliff or water pixel
  // retains its sea-plane X/Z and gets no artificial height.
  function pickGround(world,plane){
    if(!plane||!finite(plane.x)||!finite(plane.z))return null;
    const {x,z,rise}=plane;
    let above=140;
    for(let y=138;y>=-6;){
      const ground=terrain(world,x,z+rise*y);
      if(ground&&finite(ground.y)&&ground.y>=y){
        let lo=y,hi=above;
        for(let i=0;i<14;i++){
          const mid=(lo+hi)*.5,s=terrain(world,x,z+rise*mid);
          if(s&&s.y>=mid)lo=mid;else hi=mid;
        }
        const Z=z+rise*lo,q=terrain(world,x,Z);
        if(q&&abs(q.y-lo)<.025)return describe(world,{x,z:Z});
      }
      above=y;
      // Slow the ray just above the ground. The next full stride may lie
      // offshore even when this ray intersects a narrow strip of coast.
      const gap=y-ground?.y;
      y-=gap>0?Math.max(.01,Math.min(2,gap*.8)):2;
    }
    return point(world,x,z,null,null);
  }
  function keyFor(game,ordinary){
    const storage=game.catalogue.campaign?.storage||"astral-coast-";
    return storage+(ordinary?"":"trial-")+"map-marker-v1";
  }
  let runtime,enabled=true;
  const watchers=new Set();
  function onChange(fn){watchers.add(fn);return ()=>watchers.delete(fn);}
  function notify(){for(const fn of watchers)fn();}
  function current(){return runtime?location(runtime.session.current()):null;}
  function distance(to,from=current()){
    if(!to||!from)return "";
    const planar=hypot(to.x-from.x,to.z-from.z);
    if(planar<=8&&finite(to.y)&&finite(from.y)){
      const height=to.y-from.y;
      if(abs(height)>=3)return (height>0?"↑":"↓")+round(abs(height))+" 米";
    }
    return round(planar)+" 米";
  }
  function marker(){return runtime?.readMarker()||null;}
  function copyCurrent(){return runtime?.copy(current())??false;}
  function project(pos,placed,w,h){runtime?.project(pos,placed,w,h);}
  function connect({session,view,selectZone,hideMenu}){
    const doc=root.document,by=id=>doc.getElementById(id);
    const dock=by("chart-coordinates");
    if(!dock)return;
    const store=root.CoastPlatform.browser.store,world=()=>session.current().catalogue.world;
    const pref="astral-coast-map-coordinates";
    const toggle=by("show-coordinates"),strip=by("coordinate-copy"),digits=strip.querySelectorAll("span");
    const search=by("coordinate-search"),input=by("coordinate-input"),find=by("coordinate-find");
    const msg=by("coordinate-message"),dialog=by("coordinate-dialog"),manual=by("coordinate-text");
    const choice=by("coordinate-choice"),confirm=by("coordinate-confirm"),clear=by("coordinate-clear");
    const mine=by("coordinate-mine"),flag=by("coordinate-marker"),cross=by("coordinate-target");
    const bubble=by("coordinate-hover"),error=by("coordinate-feedback");
    let selected,over,timer,resume,hoverFrame,mouse,open=false;
    const pins=new Map(),storageKey=()=>keyFor(session.current(),session.ordinary);
    const equal=(a,b)=>!!(a&&b&&hypot(a.x-b.x,a.z-b.z)<.009&&
      (a.y==null&&b.y==null||finite(a.y)&&finite(b.y)&&abs(a.y-b.y)<.011));
    function readMarker(){
      const key=storageKey();
      if(!pins.has(key)){
        let entry=null;
        try{
          const data=JSON.parse(store.getItem(key));
          if(within(world(),data)&&(data.y==null||finite(data.y)&&abs(data.y)<=500)){
            if(typeof data.title!=="string"||data.title.length>130)delete data.title;
            entry=describe(world(),data);
          }
        }catch{}
        pins.set(key,entry);
      }
      return pins.get(key);
    }
    function saveMarker(p){
      const key=storageKey();
      pins.set(key,p);
      let saved=true;
      try{
        if(p)store.setItem(key,JSON.stringify({x:p.x,z:p.z,y:p.y,title:p.title}));
        else store.removeItem(key);
      }catch{saved=false;}
      notify();
      return saved;
    }
    function preference(value){
      enabled=value;
      toggle.setAttribute("aria-pressed",String(value));
      notify();
    }
    try{preference(store.getItem(pref)!=="off");}catch{preference(true);}
    toggle.onclick=()=>{
      preference(!enabled);
      try{store.setItem(pref,enabled?"on":"off");}catch{}
    };
    root.addEventListener("storage",e=>{
      if(e.key===pref||e.key===null)preference(e.newValue!=="off");
      if(e.key===null||e.key?.endsWith("map-marker-v1")){
        if(e.key===null)pins.clear();else pins.delete(e.key);
        notify();
        if(open)sync();
      }
    });
    function notice(text){
      root.clearTimeout(timer);
      msg.textContent=text;msg.hidden=false;
      timer=root.setTimeout(()=>{msg.hidden=true;},1800);
    }
    function selectText(){
      manual.focus();manual.select();manual.setSelectionRange(0,manual.value.length);
    }
    async function copy(p){
      if(!p)return false;
      msg.hidden=true;
      try{
        await root.navigator.clipboard.writeText(p.text);
        notice("已复制地点坐标");
        return true;
      }catch{
        manual.value=p.text;
        if(!dialog.open){
          resume=session.pause();
          dialog.showModal();
        }
        selectText();
        return false;
      }
    }
    by("coordinate-select").onclick=selectText;
    dialog.addEventListener("close",()=>{resume?.();resume=null;});
    dialog.addEventListener("keydown",e=>e.stopPropagation());
    dialog.addEventListener("keyup",e=>e.stopPropagation());
    function readout(p){
      if(!p)return;
      const x=display(p.x),z=display(p.z);
      digits[0].textContent=x;digits[1].textContent=z;
      strip.setAttribute("aria-label","复制"+p.title+"，X "+x+"，Z "+z);
    }
    function sync(){
      const pin=readMarker();
      mine.hidden=!pin;
      choice.hidden=!selected;
      readout(selected||over||current());
      if(selected){
        const saved=equal(pin,selected);
        confirm.hidden=saved;clear.hidden=!saved;
        confirm.textContent=pin?"替换标记":"标记这里";
        const name=by("coordinate-name");
        name.textContent=selected.title;name.title=selected.title;
        by("coordinate-note").textContent=(saved?"我的标记 · ":"")+distance(selected)+
          (selected.y==null?"":" · Y "+display(selected.y));
      }
      view.refreshChart();
    }
    function leave(){
      if(hoverFrame)root.cancelAnimationFrame(hoverFrame);
      hoverFrame=mouse=undefined;bubble.hidden=true;
      if(over){
        over=null;
        if(!selected)readout(current());
      }
    }
    // Some phone browsers slide the keyboard over the bottom controls
    // without resizing the layout viewport. Keep the input above that edge.
    const viewport=root.visualViewport;
    function fitEditor(){
      if(!viewport||search.hidden)return;
      const edge=by("terrain").getBoundingClientRect().bottom;
      const inset=Math.ceil(edge-viewport.offsetTop-viewport.height);
      dock.style.bottom=inset>48?inset+8+"px":"";
      dock.classList.toggle("typing",inset>48);
    }
    viewport?.addEventListener("resize",fitEditor);
    viewport?.addEventListener("scroll",fitEditor);
    function editor(value){
      search.hidden=!value;find.setAttribute("aria-expanded",String(value));
      input.removeAttribute("aria-invalid");error.textContent="";
      if(value)fitEditor();
      else{dock.style.bottom="";dock.classList.remove("typing");}
      if(!value&&doc.activeElement===input)input.blur();
    }
    function reset(){
      leave();editor(false);selected=null;cross.hidden=true;
      if(open)sync();
    }
    function show(value){
      open=value;dock.hidden=!value;msg.hidden=true;
      reset();
      if(!open)flag.hidden=true;
    }
    function preview(p,center){
      if(!within(world(),p))return;
      hideMenu();leave();editor(false);selected=p;
      if(center){
        if(p.zone)selectZone(p.zone);
        view.centerChart(p);
      }
      sync();
    }
    function pick({clientX,clientY}){
      if(!open)return;
      const p=pickGround(world(),view.chartPlane(clientX,clientY));
      if(!within(world(),p)){reset();notice("这里在地图范围外");return;}
      preview(p,false);
    }
    function hover({clientX,clientY}){
      if(!open||!search.hidden)return;
      mouse={clientX,clientY};
      if(hoverFrame)return;
      hoverFrame=root.requestAnimationFrame(()=>{
        hoverFrame=0;
        if(!mouse||!open)return;
        const {clientX:x,clientY:y}=mouse;
        const p=pickGround(world(),view.chartPlane(x,y));
        if(!within(world(),p)){leave();return;}
        over=p;
        if(!selected)readout(p);
        bubble.textContent="X "+display(p.x)+"   Z "+display(p.z);
        bubble.hidden=false;
        const r=by("terrain").getBoundingClientRect(),w=bubble.offsetWidth,h=bubble.offsetHeight;
        const u=x-r.left,v=y-r.top;
        bubble.style.left=Math.max(2,u+w+20<r.width?u+14:u-w-14)+"px";
        bubble.style.top=Math.max(3,v>h+14?v-h-10:v+13)+"px";
      });
    }
    function project(pos,placed,w,h){
      if(!open)return;
      const pin=readMarker();
      function place(node,p){
        if(!p){node.hidden=true;return;}
        const at=pos(p.x,p.mapY??p.y??0,p.z);
        node.hidden=at.x<0||at.y<0||at.x>w||at.y>h;
        if(node.hidden)return;
        node.style.left=at.x+"px";node.style.top=at.y+"px";
        const close=placed.filter(q=>Math.abs(q.x-at.x)<24&&Math.abs(q.y-at.y)<24);
        if(node===flag){
          // Keep the anchor at the selected pixel. A beacon or the player
          // occupies that pixel too, so lift the pennant just past its rim.
          const side=at.x>w-40?-1:1,dir=at.y<88?1:-1;
          const gap=close.reduce((d,q)=>Math.max(d,(q.y-at.y)*dir+24),0);
          flag.classList.toggle("turn",side<0);
          flag.classList.toggle("below",dir>0);
          flag.style.setProperty("--offset",gap*dir+"px");
          placed.push({x:at.x+side*9,y:at.y+dir*(gap+25),w:15});
        }else{
          cross.classList.toggle("around",close.length>0);
        }
        placed.push({x:at.x,y:at.y,w:16});
      }
      place(flag,pin);
      place(cross,equal(pin,selected)?null:selected);
    }
    strip.onclick=()=>copy(selected||over||current());
    mine.onclick=()=>preview(readMarker(),true);
    confirm.onclick=()=>{
      if(!selected||!open)return;
      const saved=saveMarker(selected);
      notice(saved?"已放置个人标记":"标记仅在本次游戏保留");sync();
    };
    clear.onclick=()=>{
      if(!open||!equal(selected,readMarker()))return;
      const saved=saveMarker(null);
      reset();notice(saved?"已清除个人标记":"仅在本次游戏清除标记");
    };
    by("coordinate-dismiss").onclick=reset;
    function endSearch(){editor(false);find.focus({preventScroll:true});sync();}
    by("coordinate-cancel").onclick=endSearch;
    find.onclick=()=>{
      if(!search.hidden){endSearch();return;}
      hideMenu();reset();editor(true);
      input.focus({preventScroll:true});input.select();
    };
    search.onsubmit=e=>{
      e.preventDefault();
      const p=parse(input.value);
      if(!within(world(),p)){
        error.textContent=p?"坐标超出地图范围":"请按 X, Z 输入，例如 -876, 632";
        input.setAttribute("aria-invalid","true");input.focus();
        return;
      }
      preview(describe(world(),p),true);
      (confirm.hidden?clear:confirm).focus({preventScroll:true});
    };
    input.oninput=()=>{error.textContent="";input.removeAttribute("aria-invalid");};
    search.addEventListener("keydown",e=>{
      e.stopPropagation();
      if(e.key==="Escape"&&!e.isComposing){e.preventDefault();endSearch();}
    });
    search.addEventListener("keyup",e=>e.stopPropagation());
    root.addEventListener("keydown",e=>{
      if(!open||!search.hidden||dialog.open||session.gmOpen||e.defaultPrevented||
        !e.ctrlKey&&!e.metaKey||e.key.toLowerCase()!=="c"||e.target.closest?.("input,textarea,[contenteditable]"))return;
      e.preventDefault();copy(over||selected||current());
    });
    runtime={session,readMarker,project,copy};
    return {reset,show,leave,hover,pick};
  }
  return {current,copyCurrent,marker,distance,onChange,visible:()=>enabled,connect,project,
    parse,format,within,location,keyFor,pickGround};
});
