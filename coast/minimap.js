"use strict";

// Both map scales use the same visual language. Local points are a drawing
// layer only: dragging the chart over a monster always pans the map.
const CoastMapPoints=(()=>{
  function tier(site){
    if(site.challenge)return 4;
    if(site.isBoss||site.leader||site.seal||site.type==="warden")return 3;
    if(site.elite)return 2;
    return site.resource?0:1;
  }
  function paint(c,x,y,kind,unit,hazard=false){
    const outline="#10202b",r=[3,3.9,6,8.3,9.5][kind]*unit;
    c.save();c.translate(x,y);
    c.strokeStyle=outline;c.lineJoin="round";c.lineWidth=unit*1.65;
    c.fillStyle=["#e5dcbe","#ed8975","#ffb471","#ffe099","#ff6565"][kind];
    function shape(points){
      c.beginPath();
      for(let i=0;i<points.length;i+=2)c.lineTo(r*points[i],r*points[i+1]);
      c.closePath();c.stroke();c.fill();
    }
    if(kind===0)shape([0,-1,.78,0,0,1,-.78,0]);
    else if(kind===1&&hazard){
      c.fillStyle="#ff6565";
      shape([-1.32,1,0,-1.4,1.32,1,0,.38]);
    }else if(kind===1){
      c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();c.fill();
    }else if(kind===2){
      shape([-1,-.34,0,-1,1,-.34,1,.17,0,-.37,-1,.17]);
      shape([-1,.5,0,-.07,1,.5,1,1,0,.48,-1,1]);
    }else if(kind===4){
      // A horned skull remains distinct from the gold story crown at 12 px.
      shape([-1,-.97,-.45,-.57,0,-.73,.45,-.57,1,-.97,.76,.2,.43,.42,.35,.86,-.35,.86,-.43,.42,-.76,.2]);
      c.fillStyle=outline;
      c.fillRect(-r*.56,-r*.21,r*.4,r*.36);
      c.fillRect(r*.16,-r*.21,r*.4,r*.36);
      c.fillRect(-r*.08,r*.55,r*.16,r*.4);
    }else{
      shape([-1,-.54,-.45,-.04,0,-.96,.45,-.04,1,-.54,.72,.66,-.72,.66]);
      c.fillStyle=outline; c.fillRect(-r*.56,r*.28,1.12*r,.14*r);
    }
    c.restore();
  }
  function closure(c,x,y,scale,heading=0,offset=0){
    // A lock, not a foe or a treasure pin. The bow stays upright as the
    // terrain rotates and the red band crosses the axis of the actual road.
    c.save();c.translate(x,y);c.scale(scale,scale);
    c.rotate(heading);
    c.fillStyle="#351c1c";c.fillRect(-10,-2.2,20,4.4);
    c.fillStyle="#ff7450";c.fillRect(-9.5,-1.3,19,2.6);
    if(offset){
      c.fillStyle="#ffcf77";c.fillRect(-.8,Math.min(0,offset),1.6,Math.abs(offset));
      c.translate(0,offset);
    }
    c.rotate(-heading);
    c.beginPath();c.arc(0,-1.4,3.18,Math.PI,2*Math.PI);
    c.strokeStyle="#281c1a";c.lineWidth=3.8;c.stroke();
    c.strokeStyle="#ffe5ae";c.lineWidth=1.9;c.stroke();
    c.fillStyle="#37221c";c.fillRect(-5.5,-2.45,11,8.5);
    c.fillStyle="#ffcf77";c.fillRect(-4.25,-1.35,8.5,6.15);
    c.fillStyle="#52291b";c.fillRect(-.91,.52,1.82,2.67);
    c.restore();
  }
  function paintEvent(c,x,y,kind,done,unit){
    const r=6.8*unit;
    c.save();c.translate(x,y);
    c.strokeStyle="#0d1e28";c.lineJoin="round";c.lineWidth=unit*1.55;
    c.fillStyle=done?"#82bba9":kind==="adventure"?"#ffe07d":kind==="altar"?"#d79eff":kind==="purifier"?"#6ef7d4":"#ff9c6b";
    c.beginPath();
    const pts=kind==="adventure"?[0,-1.15,.34,-.34,1.15,0,.34,.34,0,1.15,-.34,.34,-1.15,0,-.34,-.34]:
      kind==="altar"?[0,-1.15,.76,-.22,.76,.52,0,1.12,-.76,.52,-.76,-.22]:
      [-.68,.95,-.56,-.64,0,-1.15,.56,-.64,.68,.95];
    for(let i=0;i<pts.length;i+=2)c.lineTo(r*pts[i],r*pts[i+1]);
    c.closePath();c.stroke();c.fill();
    c.restore();
  }
  function draw(canvas,game,project,placed,width,height,scale){
    if(!canvas)return;
    const ratio=Math.min(2,window.devicePixelRatio||1);
    const w=Math.round(width*ratio),h=Math.round(height*ratio);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    const c=canvas.getContext("2d");
    c.setTransform(ratio,0,0,ratio,0,0);
    c.clearRect(0,0,width,height);
    const bands=[[],[],[],[],[]],s=game.state;
    const unit=Math.min(1.25,(width<480?.84:1)+.09*(scale-1));
    for(const head of s.mobs){
      if(head.member||head.site.home!==s.localZone)continue;
      const m=game.available(head)?head:head.group?.find(game.available);
      if(!m)continue;
      const pt=project(m.x,Coast.floor(m.x,m.z)+.3,m.z);
      if(pt.x<0||pt.x>width||pt.y<0||pt.y>height)continue;
      bands[tier(head.site)].push({x:pt.x,y:pt.y,hazard:head.site.hazard});
    }
    // A refuge often sits right next to a boss. Compress the two glyphs at
    // island scale without moving either world anchor or shrinking the button.
    const majors=bands[3].concat(bands[4]);
    for(const pin of placed)if(pin.beacon){
      let nearest=Infinity;
      for(const pt of majors)nearest=Math.min(nearest,Math.hypot(pin.x-pt.x,pin.y-pt.y));
      const base=width<=640?15:18;
      pin.r=Math.max(5,Math.min(base,nearest-10*unit-2));
      const size=(pin.r/base).toFixed(2);
      if(pin.beacon.style.getPropertyValue("--pin-scale")!==size)pin.beacon.style.setProperty("--pin-scale",size);
    }
    // Never move a point into the next street just to fit an icon. Reveal
    // occluded lower tiers as the player zooms in.
    function drawBand(k){
      const radius=[3.6,4.6,7.4,9.6,10][k];
      // At island scale leave negative space between encounters. Small
      // harvest diamonds fill in as the player zooms down to street level.
      const gap=1+Math.max(0,2-scale)*[15,8,4,2,1][k];
      for(const pt of bands[k]){
        let r=radius*unit;
        if(k>=3){
          for(const pin of placed)if(pin.beacon)r=Math.min(r,Math.hypot(pt.x-pin.x,pt.y-pin.y)-pin.r-1);
          if(r<4.5)continue;
        }
        if(placed.some(v=>!(k>=3&&v.beacon)&&(v.x-pt.x)**2+(v.y-pt.y)**2<(r+(v.r??14)+gap)**2))continue;
        paint(c,pt.x,pt.y,k,r/radius,pt.hazard);
        placed.push({x:pt.x,y:pt.y,r,w:r});
      }
    }
    for(const b of Coast.bridges||[]){
      if(b.from!==s.localZone&&b.to!==s.localZone||!game.passageLock(b))continue;
      const mid=Coast.crossing(b,.5),pt=project(mid.x,mid.y,mid.z);
      if(pt.x<0||pt.x>width||pt.y<0||pt.y>height||placed.some(v=>Math.hypot(v.x-pt.x,v.y-pt.y)<20))continue;
      const axis=project(mid.x+mid.dz,mid.y,mid.z-mid.dx);
      closure(c,pt.x,pt.y,unit,Math.atan2(axis.y-pt.y,axis.x-pt.x));
      placed.push({x:pt.x,y:pt.y,r:10*unit,w:10*unit});
    }
    drawBand(4);
    drawBand(3);
    // At the clock tower and academy an event shares a block with a boss.
    // Reserve the crown first. The event returns to full size on zoom.
    for(const ev of Coast.worldEvents||[]){
      if(ev.home!==s.localZone)continue;
      const done=!!s.worldEvents?.[ev.id];
      if(ev.kind==="adventure"&&done)continue;
      const pt=project(ev.x,Coast.floor(ev.x,ev.z)+.5,ev.z);
      if(pt.x<0||pt.x>width||pt.y<0||pt.y>height)continue;
      let r=8*unit;
      for(const pin of placed)r=Math.min(r,Math.hypot(pt.x-pin.x,pt.y-pin.y)-(pin.r??14)-1);
      if(r<4.5)continue;
      paintEvent(c,pt.x,pt.y,ev.kind,done,r/8);
      placed.push({x:pt.x,y:pt.y,r,w:r});
    }
    if(game.wayposts)drawWaypostChart(c,game,project,placed,width,height,unit);
    drawBand(2);
    drawBand(1);
    drawBand(0);
  }
  return {tier,paint,paintEvent,closure,draw};
})();

// A local chart in world metres, independent of the WebGL camera. The alpha
// of the base layer is the union of land, road banks and actual bridge decks.
function makeMiniChart(){
  const tile=document.createElement("canvas"),half=64,scale=4;
  tile.width=tile.height=half*2*scale;
  const g=tile.getContext("2d");
  const earth=[65,100,83,0,0,0],soil="rgb("+earth.slice(0,3)+")",water="#163644",road="#c5b38a";
  const city=globalThis.GrandeCity;
  const roads=new Map(),limits=new WeakMap();
  function visible(line,x,z,d=half+6){
    let box=limits.get(line);
    if(!box){
      let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
      for(const [a,c] of line){
        l=Math.min(a,l);r=Math.max(a,r);t=Math.min(c,t);b=Math.max(c,b);
      }
      box={l,r,t,b};limits.set(line,box);
    }
    return box.l<=x+d&&box.r>=x-d&&box.t<=z+d&&box.b>=z-d;
  }
  function paintLine(path,width,fill){
    g.beginPath();
    for(const [x,z] of path)g.lineTo(x,z);
    g.lineWidth=width;g.strokeStyle=fill;g.stroke();
  }
  // Sample the native survey and foothills into one dry-land mask. A second
  // antialiased outline where the two overlap would leave a hairline of sea.
  // Keep it on the world lattice, including when scrolling west of zero.
  const blocks=new Map(),span=16,side=2*(half+span),n=side/2;
  const empty=new Uint32Array(span*span);

  // Base RGB and the local colour variation between pools of pigment.
  // Opposing channel shifts preserve the hue of moss, ore and amethyst.
  const tones={
    port:[100,137,89,38,12,-21],reed:[145,158,88,31,8,-18],salt:[176,119,91,22,-9,-24],
    sail:[158,169,89,29,12,-12],tide:[75,148,136,-12,22,33],wood:[54,119,78,30,17,-23],
    bell:[145,111,78,26,9,-17],kiln:[136,104,87,24,2,-24],star:[128,114,155,-20,11,34],
    guild:[139,130,81,35,8,-14],plorant:[126,94,155,-12,19,27],
    lusgate:[119,154,144,11,6,-9],"north-ebisdo":[67,125,142,-10,19,36]
  };
  const fade=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
  function survey(u,v,field){
    const pad=span/2,mx=u+pad,mz=v+pad;
    const locals=Coast.islands.filter(i=>Math.abs(i.x-mx)<i.rx*1.26+pad&&Math.abs(i.z-mz)<i.rz*1.26+pad);
    const pools=[];
    for(const i of locals)for(const p of Coast.pools[i.id]||[]){
      const reach=pad+1.02*(p[2]+p[3]);
      if(Math.abs(i.x+p[0]-mx)<reach&&Math.abs(i.z+p[1]-mz)<reach)pools.push({i,p});
    }
    const slope=field?.near(mx,mz,pad);
    const shoulders=Coast.bridges.filter(b=>(b.banks||b.style==="shoal")&&
      b.lowX<u+span&&b.highX>u&&b.lowZ<v+span&&b.highZ>v);
    if(!locals.length&&!slope&&!shoulders.length)return empty;
    const cells=new Uint8ClampedArray(span*span*4);
    const nearby=valleys.filter(q=>Math.abs(q.x-mx)<pad+q.rx&&Math.abs(q.z-mz)<pad+q.rz);
    for(const b of shoulders)coverBank(b,cells,u,v,nearby);
    for(let j=0;j<span;j++)for(let k=0;k<span;k++){
      const x=u+k+.5,z=v+j+.5,p=(j*span+k)*4;
      if(cells[p+3])continue;
      let a,b,t=0,rise=0;
      for(const i of locals){
        const r=i.survey||Coast.region,dx=x-i.x,dz=z-i.z;
        if(r?.contains){
          if(Math.abs(dx)>=i.rx||Math.abs(dz)>=i.rz||!r.contains(dx,dz))continue;
        }else if(r?.landscape?.coast){
          if(r.landscape.coast(dx,dz)<=1)continue;
        }else{
          const d=(dx/i.rx)**2+(dz/i.rz)**2;
          if(d>1.26**2)continue;
          if(i.shore?Coast.norm(i,x,z)>=.993:d>=.993**2)continue;
        }
        a=tones[i.id]||earth;
        for(const pool of pools)if(pool.i===i&&Coast.basin(i,pool.p,x,z)<1.02){a=null;break;}
        if(a&&i.hill){
          const [cx,cz,h,w]=i.hill;
          rise=h*fade(1-((dx-cx)**2+(dz-cz)**2)/(2*w*w));
        }
        break;
      }
      if(a===null)continue; // A basin takes precedence over buried terrain.
      if(!a&&slope){
        // No nearest-point projection onto long roads per sample. The exact
        // vector decks and their banks are inked on top of the mask below.
        const q=field.probe?field.probe(x,z):Coast.land(x,z)||Coast.deck(x,z)||field.at(x,z);
        if(!q)continue;
        a=tones[q.b?.from]||earth;b=tones[q.b?.to]||a;
        // Headlands extend their own district. Their absolute elevation
        // must not brighten every pixel beyond the former survey edge.
        t=fade(q.t??0);rise=q.b?.coast?0:Math.min(7,q.y||0);
      }
      if(!a)continue;
      paintCell(cells,p,x,z,a,b||a,t,rise,nearby);
    }
    return new Uint32Array(cells.buffer);
  }

  // A few overlapping scales of smoothly interpolated, world-locked noise.
  // Do not move the physical shore or vary the pattern with the active zone.
  const {imul}=Math;
  function seed(u,v){
    let k=imul(u,0x1f123bb5)^imul(v,0x5f356495);
    k=imul(k^(k>>>16),0x45d9f3b);
    return (k^(k>>>16))/2147483648;
  }
  function grain(x,z){
    const u=Math.floor(x),v=Math.floor(z),a=fade(x-u),b=fade(z-v);
    return (seed(u,v)*(1-a)+seed(u+1,v)*a)*(1-b)+(seed(u,v+1)*(1-a)+seed(u+1,v+1)*a)*b;
  }
  const pigment=new Float32Array(n*n*4),work=new Float32Array(pigment.length),trees=new Float32Array(n*n);
  // Two separable box filters form a tent. Accumulating pigment along with
  // coverage prevents dark fringes at an inlet, even on a narrow peninsula.
  function bleed(src,dst,step){
    const end=src.length-2*step;
    for(let p=2*step;p<end;p++)
      dst[p]=(src[p-2*step]+src[p-step]+src[p]+src[p+step]+src[p+2*step])*.2;
  }
  let mask,frame,pixels,dye,wash,source,foliage,meadow;
  // Project one gradient along the valley, across both banks of a ford
  // or bridge. Give the meeting of unlike soils its own accent so that
  // mixing complementary colours does not leave a grey stripe.
  const accents={plorant:[4,-8,19],guild:[-11,8,-3],lusgate:[-16,7,2],"north-ebisdo":[-8,9,1]};
  const valleys=Coast.bridges.filter(b=>b.a&&b.b&&tones[b.from]&&tones[b.to]).map(b=>{
    const dx=b.b[0]-b.a[0],dz=b.b[1]-b.a[1],d=Math.hypot(dx,dz);
    const {x,z}=Coast.crossing(b,.5),width=b.pass?d*1.36:Math.min(198,Math.max(32,d*.99));
    const length=Math.max(56,d),rx=(Math.abs(dx)*length*.8+Math.abs(dz)*width)/d,rz=(Math.abs(dz)*length*.8+Math.abs(dx)*width)/d;
    return {x,z,rx,rz,dx:dx/d,dz:dz/d,d:length,width,accent:accents[b.to],from:tones[b.from],to:tones[b.to]};
  });
  function mix(a,b,t,k,flow){
    const base=a[k]+flow*a[k+3];
    return a===b?base:base+(b[k]+flow*b[k+3]-base)*t;
  }
  function paintCell(dst,p,x,z,a,b,t,rise,nearby){
    const curl=grain(x/34,z/34),stain=grain((x+.29*z+curl*16)/21,(z-.41*x+curl*8)/13);
    const flow=stain*.73+curl*.39;
    let r=mix(a,b,t,0,flow),g=mix(a,b,t,1,flow),blue=mix(a,b,t,2,flow);
    for(const v of nearby){
      // A nearby, unconnected island keeps its own colour.
      const connected=a===b?a===v.from||a===v.to:a===v.from&&b===v.to;
      if(!connected)continue;
      const dx=x-v.x,dz=z-v.z,u=(dx*v.dx+dz*v.dz)/v.d,h=Math.abs(dx*v.dz-dz*v.dx)/v.width;
      const f=fade((.91-h+.08*curl)*3.3)*fade((.76-Math.abs(u)+.035*curl)*2.7);
      if(!f)continue;
      const s=fade(.5+u*(.89+.19*curl)+.124*grain(x/61,z/61)+.084*curl+.046*stain);
      r+=(mix(v.from,v.to,s,0,flow)-r)*f;
      g+=(mix(v.from,v.to,s,1,flow)-g)*f;
      blue+=(mix(v.from,v.to,s,2,flow)-blue)*f;
      if(v.accent){
        const edge=4*s*(1-s)*f*(.88+.24*stain);
        r+=edge*v.accent[0];g+=edge*v.accent[1];blue+=edge*v.accent[2];
      }
    }
    dst[p]=r+rise;dst[p+1]=g+rise;dst[p+2]=blue+rise;dst[p+3]=255;
  }
  // Cache both the exact outline and the scan lines through its interior.
  // The vector pass owns the last fraction of a metre at the waterline.
  // This fills buried cuts without projecting each cell onto a long road.
  const banks=new Map();
  function bank(b){
    if(banks.has(b))return banks.get(b);
    const count=Math.ceil(b.length),left=[],right=[],insetLeft=[],insetRight=[],rows=new Map();
    for(let j=0;j<=count;j++){
      const t=j/count,p=Coast.crossing(b,t),w=Coast.widthAt(b,t)*.5,h=w-.19;
      left.push([p.x+p.dz*w,p.z-p.dx*w]);
      right.push([p.x-p.dz*w,p.z+p.dx*w]);
      insetLeft.push([p.x+p.dz*h,p.z-p.dx*h,t]);
      insetRight.push([p.x-p.dz*h,p.z+p.dx*h,t]);
    }
    let [a,c,t]=insetRight[0];
    for(const [x,z,end] of insetLeft.concat(insetRight.reverse())){
      for(let j=Math.ceil(Math.min(c,z)-.5)+.5;j<Math.max(c,z);j++){
        if(!rows.has(j))rows.set(j,[]);
        const f=(j-c)/(z-c);
        rows.get(j).push({x:a+(x-a)*f,t:t+(end-t)*f});
      }
      a=x;c=z;t=end;
    }
    for(const ends of rows.values())ends.sort((a,b)=>a.x-b.x);
    const result={line:left.concat(right.reverse()),rows};
    banks.set(b,result);
    return result;
  }
  function coverBank(b,cells,x0,z0,nearby){
    const {rows}=bank(b);
    for(let j=0;j<span;j++){
      const z=z0+j+.5,ends=rows.get(z);
      if(!ends)continue;
      for(let i=0;i<ends.length;i+=2){
        const l=ends[i],r=ends[i+1],first=Math.max(0,Math.ceil(l.x-x0-.5));
        for(let k=first;k<span&&x0+k+.5<r.x;k++){
          const p=(j*span+k)*4;
          if(cells[p+3])continue;
          const x=x0+k+.5,t=l.t+(r.t-l.t)*(x-l.x)/(r.x-l.x);
          paintCell(cells,p,x,z,tones[b.from]||earth,tones[b.to]||earth,fade(t),0,nearby);
        }
      }
    }
  }
  // Filter at two metres per texel. The upper half colours dry land, the
  // lower half carries the shallow-to-deep gradient behind the same mask.
  const coverGrass=new Float32Array(n*n),grassWork=work.subarray(0,n*n);
  function saturate(x0,z0,grass){
    const data=frame.data,ink=wash.data;
    for(let j=0;j<n;j++)for(let k=0;k<n;k++){
      const p=(j*n+k)*4,q=(j*side+k)*8;
      for(let l=0;l<4;l++)pigment[p+l]=(data[q+l]+data[q+l+4]+data[q+l+side*4]+data[q+l+side*4+4])*.25;
    }
    for(let j=0;j<2;j++){bleed(pigment,work,4);bleed(work,pigment,n*4);}
    // The grass survey can stop at a straight tile edge. Soften the colour
    // over that boundary, but keep individual seed heads inside the survey.
    if(grass){
      for(let j=0;j<n;j++)for(let k=0;k<n;k++)
        coverGrass[j*n+k]=grass.density(x0+k*2+1,z0+j*2+1);
      for(let j=0;j<3;j++){bleed(coverGrass,grassWork,1);bleed(grassWork,coverGrass,n);}
    }
    trees.fill(0);
    for(const tree of foliage){
      const u=(tree.x-x0-1)/2,v=(tree.z-z0-1)/2;
      if(u<0||u>n||v<0||v>n)continue;
      for(let j=Math.max(0,Math.ceil(v-5));j<=Math.min(n-1,v+5);j++)
        for(let k=Math.max(0,Math.ceil(u-5));k<=Math.min(n-1,u+5);k++){
          const t=Math.max(0,1-((u-k)**2+(v-j)**2)/25);
          trees[j*n+k]+=t*t;
        }
    }
    for(let j=5;j<n-5;j++)for(let k=5;k<n-5;k++){
      const x=x0+k*2+1,z=z0+j*2+1,p=(j*n+k)*4,q=p+n*n*4;
      const cloud=grain(x/38,z/38)*.73+grain((x+z)/21,(z-x)/21)*.37;
      const fleck=grain(x/5,z/5),m=cloud+.19*fleck;
      const cover=pigment[p+3]/255,grove=Math.min(1,trees[j*n+k]*(.25+.16*fleck));
      // Sample six metres into each bank. Only the halo changes width,
      // never the coverage of the land beneath the roads.
      const l=p+3,surround=(pigment[l-12]+pigment[l+12]+pigment[l-12*n]+pigment[l+12*n])/1020;
      const spread=cover+(surround-cover)*(.44+.24*cloud+.16*fleck);
      const tide=fade(Math.sqrt(spread)*1.27+.14*cloud+.09*fleck),wet=fade((.97-spread)*1.96+.23*cloud+.16*fleck);
      const sand=wet*fade(.34+.85*cloud+.69*fleck);
      const r=cover?pigment[p]/cover:earth[0],green=cover?pigment[p+1]/cover:earth[1],b=cover?pigment[p+2]/cover:earth[2];
      const inlet=fade(cover*3)*tide,shore=wet*.73,shade=grove*.61*(1-shore);
      ink[q]=22+tide*(24+7*m)+inlet*(r-60)*.2;
      ink[q+1]=54+tide*(43+12*m)+inlet*(green-101)*.17;
      ink[q+2]=68+tide*(40+8*m)+inlet*(b-103)*.16;ink[q+3]=255;
      ink[p]=r+(47-r)*shade+(79-r)*shore+17*m+33*sand+4*fleck;
      ink[p+1]=green+(83-green)*shade+(113-green)*shore+13*m+24*sand+4*fleck;
      ink[p+2]=b+(69-b)*shade+(103-b)*shore+9*m+9*sand+3*fleck;
      // Blue seed heads break through a lighter sage soil. Use the same
      // half-metre grass survey as the hillside, including the outer capes.
      if(grass&&cover){
        const density=fade((coverGrass[j*n+k]-.42)*1.84+.36*cloud+.14*fleck)*(1-shade)*(1-shore);
        if(density){
          const swath=grain((x-.36*z)/13,(z+.36*x)/5);
          const blue=fade(.46+.6*swath+.38*fleck-.12*cloud);
          ink[p]+=density*(10-42*blue);
          ink[p+1]+=density*(9-26*blue);
          ink[p+2]+=density*(55*blue-16);
        }
      }
      ink[p+3]=255;
    }
    dye.getContext("2d").putImageData(wash,0,0);
  }
  // Two strokes for the whole tile, clipped to the dry mask before any
  // roads or buildings. Anchor each tuft to the world when the chart pans.
  function grassTips(x0,z0){
    g.beginPath();
    for(let j=Math.floor(z0/9);j*9<z0+side;j++)for(let k=Math.floor(x0/9);k*9<x0+side;k++){
      const x=k*9+4+seed(k,j)*3.6,z=j*9+4+seed(j,-k)*3.6;
      const t=seed(-k,j);
      const i=Math.floor((z-z0)/2)*n+Math.floor((x-x0)/2);
      if(meadow.density(x,z)<.69+t*.34||coverGrass[i]<.73+.16*t)continue;
      g.moveTo(x-.8,z-.66);g.lineTo(x,z);g.lineTo(x+.6+t*.28,z-1.34);
      g.moveTo(x+.38,z);g.lineTo(x+1.35,z-.69);
    }
    g.lineWidth=.98;g.strokeStyle="#203e5366";g.stroke();
    g.lineWidth=.42;g.strokeStyle="#ddf4dc91";g.stroke();
  }
  // Some cliff cuts run exactly through metre-cell centres. Half of the
  // coverage on a wet quadrant comes from the softer, metre-wide edge.
  // Keep the cliff face transparent without erasing a narrow walking lip.
  function trimCoast(field,x0,z0){
    if(!field?.coastBoxes?.some(b=>b.x<x0+side&&b.X>x0&&b.z<z0+side&&b.Z>z0))return;
    g.save();
    g.globalCompositeOperation="destination-out";
    g.fillStyle="rgba(0,0,0,.5)";
    for(let j=1;j<side-1;j++)for(let k=1;k<side-1;k++){
      const p=j*side+k;
      if(!pixels[p]||pixels[p-1]&&pixels[p+1]&&pixels[p-side]&&pixels[p+side]&&
        pixels[p-side-1]&&pixels[p-side+1]&&pixels[p+side-1]&&pixels[p+side+1])continue;
      const x=x0+k,z=z0+j;
      if(!field.probe(x+.5,z+.5)?.b?.coast)continue;
      for(let v=z;v<z+1;v+=.5)for(let u=x;u<x+1;u+=.5)
        if(!field.probe(u+.25,v+.25))g.fillRect(u,v,.5,.5);
    }
    g.restore();
  }
  function country(x,z){
    const field=Coast.uplands;
    if(!Coast.islands.length&&!field?.near(x,z,half+1))return;
    if(source!==field||!foliage){
      source=field;blocks.clear();
      foliage=[...(Coast.sites||[]).filter(p=>p.kind==="tree")];
      for(const list of [field?.verge,...Coast.bridges.map(b=>b.verge),...Object.values(Coast.layout||{}).map(q=>q.scatter)])
        for(const p of list||[])if(p.key==="pine"||p.key==="grove")foliage.push(p);
    }
    if(!mask){
      mask=document.createElement("canvas");mask.width=mask.height=side;
      frame=mask.getContext("2d").createImageData?.(side,side);
      if(frame){
        pixels=new Uint32Array(frame.data.buffer);
        dye=document.createElement("canvas");dye.width=n;dye.height=n*2;
        wash=dye.getContext("2d").createImageData(n,n*2);
      }
    }
    // Sixteen metres of padding cover both filters and the final bilinear
    // footprint. The same ground cell has the same neighbours after a pan.
    const x0=Math.floor(x/2)*2-side/2,z0=Math.floor(z/2)*2-side/2;
    for(let v=Math.floor(z0/span)*span;v<z0+side;v+=span){
      for(let u=Math.floor(x0/span)*span;u<x0+side;u+=span){
        const key=u+","+v;
        let cells=blocks.get(key);
        if(cells)blocks.delete(key);
        else{
          cells=survey(u,v,field);
          if(blocks.size>=196)blocks.delete(blocks.keys().next().value);
        }
        blocks.set(key,cells);
        const left=Math.max(u,x0),right=Math.min(u+span,x0+side);
        for(let j=Math.max(v,z0);j<Math.min(v+span,z0+side);j++){
          const a=(j-v)*span-u,p=(j-z0)*side-x0;
          if(pixels){
            for(let k=left;k<right;k++)pixels[p+k]=cells[a+k];
          }else{
            g.fillStyle=soil;
            for(let k=left;k<right;k++)if(cells[a+k])g.fillRect(k,j,1,1);
          }
        }
      }
    }
    if(!frame)return;
    mask.getContext("2d").putImageData(frame,0,0);
    g.drawImage(mask,x0,z0);
    trimCoast(field,x0,z0);
    const box=meadow?.bounds;
    const grass=box&&box[0]<x0+side&&box[2]>x0&&box[1]<z0+side&&box[3]>z0?meadow:null;
    saturate(x0,z0,grass);
    return (sea=false)=>{
      g.drawImage(dye,0,sea?n:0,n,n,x0,z0,side,side);
      if(!sea&&grass)grassTips(x0,z0);
    };
  }
  function crossing(b){
    if(!b.banks&&b.style!=="shoal"){paintLine(b.points,b.width,soil);return;}
    g.beginPath();
    for(const [x,z] of bank(b).line)g.lineTo(x,z);
    g.closePath();g.fillStyle=soil;g.fill();
  }
  function verge(points,x,z){
    for(const p of points||[]){
      if(Math.abs(x-p.x)>half+p.radius||Math.abs(z-p.z)>half+p.radius)continue;
      g.beginPath();g.arc(p.x,p.z,p.radius,0,Math.PI*2);
      g.fillStyle=p.key==="crag"?"#24373d":"#26483d";g.fill();
    }
  }
  // Reuse the walking graph in 48 m blocks. A first glimpse of the western
  // pass should not require classifying all half a million city cells.
  let streets,streetSurvey;
  function streetGround(i,x,z){
    streetSurvey=i.survey;
    const plan=streetSurvey?.streetPlan;
    if(!streets||streets.plan!==plan){
      const {links,nx,nz}=SunWalk.terrain.plan();
      const canvas=document.createElement("canvas");canvas.width=nx;canvas.height=nz;
      const c=canvas.getContext("2d",{willReadFrequently:true});
      streets={plan,canvas,links,nx,nz,c,done:new Set()};
    }
    const {canvas,links,nx,nz,c,done}=streets;
    const sx=2*i.rx/(nx-1),sz=2*i.rz/(nz-1),pass=globalThis.LusgateTour?.pass;
    // Include a pixel beyond the view for filtering the backing canvas.
    const block=96;
    const left=Math.max(0,Math.floor(((x+i.rx-half)/sx-1)/block)*block);
    const top=Math.max(0,Math.floor(((z+i.rz-half)/sz-1)/block)*block);
    const right=Math.min(nx,(x+i.rx+half)/sx+2),bottom=Math.min(nz,(z+i.rz+half)/sz+2);
    const fill=[[30,46,62],null,[211,188,137],[130,131,112],[167,133,91]];
    for(let v=top;v<bottom;v+=block)for(let u=left;u<right;u+=block){
      const key=v*nx+u;
      if(done.has(key))continue;
      const w=Math.min(block,nx-u),h=Math.min(block,nz-v);
      if(plan)c.drawImage(plan,u*plan.width/nx,v*plan.height/nz,w*plan.width/nx,h*plan.height/nz,u,v,w,h);
      const data=plan?c.getImageData(u,v,w,h):c.createImageData(w,h),pixels=data.data;
      for(let j=0;j<h;j++)for(let k=0;k<w;k++){
        const p=(j*w+k)*4,flags=links[(v+j)*nx+u+k];
        const tone=!flags?0:flags&16?2:!plan?1:pixels[p+1]>124?4:pixels[p]>112?3:1;
        const a=(u+k)*sx-i.rx,b=(v+j)*sz-i.rz;
        // Leave bare ground and the exterior transparent. At the pass the
        // dirt texture extends 24 m beyond the handoff, so use the shared
        // route below in place of a second set of road edges.
        if(tone===1||(!tone&&!SunWalk.terrain.contains(a,b))||(tone===4&&pass&&visible(pass,a,b,25))){
          pixels[p+3]=0;continue;
        }
        const color=fill[tone];
        pixels[p]=color[0];pixels[p+1]=color[1];pixels[p+2]=color[2];pixels[p+3]=255;
      }
      c.putImageData(data,u,v);done.add(key);
    }
    g.drawImage(canvas,-i.rx-sx/2,-i.rz-sz/2,nx*sx,nz*sz);
    // Ink entrances after assembling the blocks so doorways don't break
    // across a block edge.
    for(const h of SunWalk.terrain.houses.byId)for(const door of h.doors){
      const p=door.at(.26);
      if(Math.abs(x-p.x)>half+1||Math.abs(z-p.z)>half+1)continue;
      g.save();g.translate(p.x,p.z);g.rotate(-h.a);
      g.fillStyle=h.role==="home"?"#ecdcbc":"#83f6e5";
      g.fillRect(-.88,-.44,1.76,h.role==="home"?.8:1.12);g.restore();
    }
  }
  // The upper gallery and the street share the pier's x/z. Only ink the
  // current walkable floor, so a route under the lift never leads off a ledge.
  function archPlan(i,band,x,z){
    g.save();g.translate(i.x,i.z);
    if(band.startsWith("room/")){
      const houses=SunWalk.terrain.houses,id=Number(band.slice(5));
      const h=houses.get?.(id)??houses.byId.find(q=>q.index===id);
      if(!h){g.restore();return;}
      g.translate(h.x,h.z);g.rotate(-h.a);
      g.fillStyle="#132936";g.fillRect(-36,-36,72,72);
      g.beginPath();
      for(const [u,v]of h.plan.player)g.lineTo(u*h.sx,v*h.sz);
      g.closePath();g.fillStyle="#536f73";g.fill();
      g.strokeStyle="#dbc79c";g.lineWidth=.46;g.stroke();
      for(const q of h.pieces){
        g.save();g.translate(q.x,q.z);g.rotate(-q.a);
        g.fillStyle=q.action&&h.role!=="home"?"#fac36c":"#314354";g.fillRect(-q.w,-q.d,q.w*2,q.d*2);
        g.restore();
      }
      for(const door of h.doors){
        g.fillStyle="#85ffe0";
        g.fillRect(door.u*h.sx-.4,door.v*h.sz-.5,.8,1.13);
      }
      g.restore();return;
    }
    if(band==="street"){
      streetGround(i,x,z);
      paintLine([[0,8],[0,6],[2.43,3.28],[2.43,-3.28],[0,-6],[0,-8]],2.2,road);
    }else{
      const end=band==="patrol"?151.45:band==="gallery"?8.53:0;
      if(end){
        const line=[[0,0],[end,0]];
        paintLine(line,6.4,"#6b95a7");paintLine(line,4.1,road);
        if(band==="patrol"){
          paintLine([[6,0],[118,0]],5.62,road);
          const descent=[[146,0],...LusgateBridle.main.slice(-11).reverse().map(([x,,z])=>[x,z])];
          paintLine(descent,4.36,"#6b95a7");paintLine(descent,2.9,road);
        }
      }
    }
    const cx=SunWalk.cx;
    g.beginPath();g.arc(cx,0,4.75,0,Math.PI*2);
    g.lineWidth=1.65;g.strokeStyle="#8ac7cc";g.stroke();
    g.fillStyle="#273443";g.fill();
    g.beginPath();g.arc(cx,0,3.68,0,Math.PI*2);
    g.lineWidth=1.5;g.strokeStyle=road;g.stroke();
    paintLine([[cx,0],[1,0]],1.25,road);
    g.fillStyle="#83ffed";g.fillRect(cx-1.25,-1.25,2.5,2.5);
    g.restore();
  }
  function streetsOf(i,lines,x,z){
    const r=i.survey||Coast.region,guild=i.id==="guild",plan=guild&&Grande.plan;
    if(i.id==="lusgate"&&globalThis.SunWalk){
      archPlan(i,"street",x-i.x,z-i.z);
      if(!roads.has(i))roads.set(i,(globalThis.LusgateTour?.pass||[]).map(([a,b])=>[i.x+a,i.z+b]));
      const way=roads.get(i);
      if(visible(way,x,z))lines.push([way,3.55]);
      return;
    }
    if(guild){
      g.beginPath();
      for(const [a,b] of plan.wall)g.lineTo(i.x+a,i.z+b);
      g.closePath();g.fillStyle="#646254";g.fill();
      g.fillStyle="#897d62";
      for(const [a,b,w,d] of plan.squares){
        g.beginPath();g.ellipse(i.x+a,i.z+b,w,d,0,0,Math.PI*2);g.fill();
      }
    }
    if(!roads.has(i))roads.set(i,Coast.paths(i));
    roads.get(i).forEach((line,j)=>{
      if(!visible(line,x,z))return;
      // paths() also adds bridge approaches after the designed streets.
      const width=guild?Math.max(2.2,(plan.roads[j]?.width??6.2)*.74):r?3.25:i.id==="port"?4.4:2.8;
      lines.push([line,width]);
    });
  }
  function buildings(i,x,z){
    const r=i.survey||Coast.region,guild=i.id==="guild";
    // Use the actual oriented collision rectangles. Doorways and courtyards
    // must stay open even when the facade model is not streamed in yet.
    for(const b of (guild?city?.obstacles:r?.obstacles)||[]){
      const a=i.x+b.x,c=i.z+b.z,pad=half+b.w+b.d;
      if(Math.abs(x-a)>pad||Math.abs(z-c)>pad||b.w+b.d<1.9)continue;
      g.save();
      g.transform(b.c,-b.s,b.s,b.c,a,c);
      g.fillStyle=r?.id==="plorant"?"#2c2943":"#24373d";
      g.fillRect(-b.w,-b.d,2*b.w,2*b.d);
      g.lineWidth=.52;g.strokeStyle="#ead8aa91";g.strokeRect(-b.w,-b.d,2*b.w,2*b.d);
      g.restore();
    }
  }
  // A cut through the actual floor. Leave a void in the atrium and mark
  // only the doors that can be used on this level.
  function courtPlan(x,z,level){
    const site=globalThis.MeridianCourt;
    if(!site||Math.abs(x-Grande.guildX-site.x)>half+38||Math.abs(z-site.z)>half+42)return;
    const q=site.plan,y=level*q.H;
    g.save();g.translate(Grande.guildX+site.x,site.z);
    g.fillStyle="#243238";
    g.fillRect(-q.W,-q.D,q.W*2,q.D*2);
    g.fillStyle="#897d62";
    if(!level)g.fillRect(-q.W,-q.D,q.W*2,q.D*2);
    else for(const f of q.slabs)if(f.y===y)g.fillRect(f.x1,f.z1,f.x2-f.x1,f.z2-f.z1);
    for(const r of q.rooms)if(r.k===level){
      g.fillStyle="#a38a66";g.fillRect(r.x-4.85,r.z-5.5,9.7,11);
    }
    g.fillStyle="#e6c995";
    for(const b of q.blocks)if(b.y===y&&(b.kind==="tower"||b.kind==="bay"))g.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
    for(const b of q.walls)if(b.y===y)g.fillRect(b.x-b.w/2,b.z-b.d/2,b.w,b.d);
    for(const s of q.stairs)if(y>=s.y&&y<=s.y+s.h){
      const lo=Math.min(s.z0,s.z1),d=Math.abs(s.z1-s.z0);
      g.fillStyle="#544434";g.fillRect(s.x-s.w/2,lo,s.w,d);
      g.fillStyle="#ebca91";
      for(let t=.55;t<d;t+=1.75)g.fillRect(s.x-s.w/2,lo+t,s.w,.67);
    }
    g.fillStyle="#83f6d7";
    for(const d of q.doors)if(d.level===level){
      const w=d.side?1.7:d.w,h=d.side?d.w:1.7;
      g.fillRect(d.x-w/2,d.z-h/2,w,h);
    }
    g.restore();
  }
  // Project the same rotated floors the character walks on. The campus
  // shares a footprint with the market, but not its street map.
  function reachPlan(x,z,reach){
    for(const site of Coast.reaches?.plots||[]){
      if(Math.abs(site.x-x)>half+site.radius||Math.abs(site.z-z)>half+site.radius)continue;
      const P=site.plan,on=reach?.plot===site;
      const h=on?reach.level:site.campus?-44.36:0;
      const y=h<0?h< -38?-44.36:-32.6:Math.round(h/P.H)*P.H;
      g.save();g.translate(site.x,site.z);g.rotate(-site.rot);
      if(site.campus&&on){
        g.fillStyle="#112631";
        const q=site.local(x,z),side=half*1.6;
        g.fillRect(q.x-side,q.z-side,side*2,side*2);
      }
      for(const slab of P.slabs){
        if(Math.abs(slab.y-y)>.05&&!(site.campus&&slab.type==="old"&&y< -38))continue;
        g.fillStyle=slab.type==="pier"||slab.type==="deck"?"#947c5d":"#796c55";
        g.fillRect(slab.x1,slab.z1,slab.x2-slab.x1,slab.z2-slab.z1);
      }
      g.fillStyle="#956f50";
      if(!P.campus)for(const r of P.rooms)if(Math.abs(y-r.y)<.05)g.fillRect(r.l,r.a,r.r-r.l,r.b-r.a);
      g.fillStyle="#ecd2a4";
      for(const b of P.blocks){
        if(Math.abs(b.y-y)>.05||!["wall","pillar","rail"].includes(b.kind))continue;
        const w=Math.max(b.w,.52),d=Math.max(b.d,.52);
        g.fillRect(b.x-w/2,b.z-d/2,w,d);
      }
      for(const a of P.stairs){
        if(y<a.y-.01&&!(a.y<0&&y< -38)||y>a.y+a.h+.01)continue;
        const lo=Math.min(a.z0,a.z1),len=Math.abs(a.z0-a.z1);
        if(a.cross){g.save();g.transform(0,1,1,0,0,0)}
        g.fillStyle="#4d4137";g.fillRect(a.x-a.w/2,lo,a.w,len);
        g.fillStyle="#ffcf7f";
        for(let t=.62;t<len;t+=1.7)g.fillRect(a.x-a.w/2,lo+t,a.w,.75);
        if(a.cross)g.restore();
      }
      g.fillStyle="#8ff7df";
      for(const d of P.doors)if(Math.abs(d.y-y)<.05){
        const w=d.side?1.55:d.w,h=d.side?d.w:1.55;
        g.fillRect(d.x-w/2,d.z-h/2,w,h);
      }
      for(const pad of P.pads)if(Math.abs(pad.y-y)<.05){
        g.beginPath();g.arc(pad.x,pad.z,2.1,0,2*Math.PI);
        g.fillStyle="#162c38";g.fill();g.lineWidth=.54;g.strokeStyle="#fee19b";g.stroke();
        g.fillStyle="#7ffff4";g.fillRect(pad.x-.77,pad.z-.77,1.54,1.54);
      }
      g.restore();
    }
  }
  function refresh(x,z,level,reach,arch){
    streetSurvey=null;
    meadow=globalThis.LusgateMeadow;
    g.setTransform(scale,0,0,scale,(half-x)*scale,(half-z)*scale);
    g.lineCap=g.lineJoin="round";
    if(arch&&arch!=="street"){
      g.fillStyle=water;g.fillRect(x-half,z-half,2*half,2*half);
      archPlan(Coast.byId.get("lusgate"),arch);
      return;
    }
    g.globalCompositeOperation="copy";g.fillStyle="#0000";
    g.fillRect(x-half,z-half,2*half,2*half);
    g.globalCompositeOperation="source-over";
    const regions=Coast.islands.filter(i=>{
      const dx=Math.max(0,Math.abs(x-i.x)-half)/i.rx,dz=Math.max(0,Math.abs(z-i.z)-half)/i.rz;
      return i.id==="lusgate"?dx*dx+dz*dz<.96*.96:dx<1.26&&dz<1.26;
    });
    const decks=[],lines=[];
    const color=country(x,z);
    for(const group of [Coast.bridges,Coast.piers])for(const b of group){
      if(b.lowX>x+half||b.highX<x-half||b.lowZ>z+half||b.highZ<z-half)continue;
      crossing(b);decks.push(b);
    }
    // Clip every centreline to dry ground. Painting all shoulders first
    // leaves the centre of each trail junction open, including road ends.
    g.globalCompositeOperation="source-atop";
    color?.();
    for(const i of regions){
      const decks=(i.survey||Coast.region)?.landscape?.decks;
      if(!decks)continue;
      g.fillStyle="#836f55";
      for(const [a,b] of decks)g.fillRect(i.x+a-4,i.z+b-4,8,8);
    }
    for(const i of regions)streetsOf(i,lines,x,z);
    for(const b of decks)lines.push([b.points,Math.min(b.width,b.style==="pier"?4:3.55)]);
    for(const line of Coast.uplands?.paths||[])if(visible(line,x,z))lines.push([line,2.15]);
    for(const [line,width] of lines)paintLine(line,width+1.18,"#152f3396");
    for(const [line,width] of lines)paintLine(line,width,road);
    for(const i of regions)buildings(i,x,z);
    for(const b of decks)verge(b.verge,x,z);
    verge(Coast.uplands?.verge,x,z);
    g.globalCompositeOperation="destination-over";
    color?.(true);
    g.fillStyle=water;g.fillRect(x-half,z-half,2*half,2*half);
    g.globalCompositeOperation="source-over";
    for(const p of Coast.saltBeds||[]){
      if(Math.abs(p.x-x)>half+p.reach||Math.abs(p.z-z)>half+p.reach)continue;
      const c=p.c*p.scale,s=p.s*p.scale;
      g.save();g.transform(c,-s,s,c,p.x,p.z);
      g.fillStyle="#765446";g.fillRect(-3.02,-1.665,6.04,3.33);
      g.fillStyle="#f6bfb0";
      for(const u of [-2,0,2])g.fillRect(u-.86,-1.4,1.72,2.8);
      g.fillStyle="#543b32";g.fillRect(-.79,1.66,1.58,.35);
      g.restore();
    }
    for(const [a,b,size] of Coast.obstacles||[]){
      if(size<.86||Math.abs(a-x)>half+size||Math.abs(b-z)>half+size)continue;
      g.fillStyle=size>2?"#24373d":"#26483d";
      const home=Coast.homes?.room(a,b);
      if(home?.harbor){
        const {w,d,jamb}=home.spec;
        g.save();g.transform(home.c,-home.s,home.s,home.c,a,b);
        g.fillRect(-w,-d,2*w,2*d);
        g.lineWidth=.52;g.strokeStyle="#ead8aa91";g.strokeRect(-w,-d,2*w,2*d);
        g.fillStyle="#8ff7df";g.fillRect(-jamb,d-.6,2*jamb,1.2);
        g.restore();continue;
      }
      g.beginPath();g.arc(a,b,size,0,Math.PI*2);g.fill();
    }
    courtPlan(x,z,level);
    reachPlan(x,z,reach);
  }
  // Streets can finish streaming while the traveller is standing still.
  return {tile,half,refresh,get stale(){
    return !!streetSurvey&&streetSurvey.streetPlan!==streets.plan||!!frame&&meadow!==globalThis.LusgateMeadow;
  }};
}

// Keep the cached tile north-up. Project it and the pins through the live
// camera heading; compass letters and landmark silhouettes stay upright.
function makeMinimap(canvas,view){
  const c=canvas.getContext("2d",{alpha:false}),size=112,half=size/2;
  const chart=makeMiniChart(),radius=38;
  const crossings=Coast.bridges.map(b=>({b,mid:Coast.crossing(b,.5)}));
  // Only actual path crossings on the two side trails receive a lock.
  // The intervening pieces of the same barrier are not additional gates.
  for(const {b,mid,dx,dz,branch} of Coast.uplands?.wards||[]){
    if(branch)crossings.push({b,mid:{x:mid.x,z:mid.z,dx,dz}});
  }
  let lastYaw,lastFloor,lastHall;
  const ink="#0b1c29",gold="#ffda74",light="#fff2c9",tau=Math.PI*2;
  let last=-Infinity,x=Infinity,z=Infinity,owner,heads=[],px,pz,dx,dz,tracking;
  const coordinates=globalThis.CoastCoordinates;
  const copy=canvas.id==="mini-map"&&document.getElementById("map-coordinates");
  const metres=copy&&document.getElementById("map-distance"),digits=copy&&copy.querySelectorAll("span");
  if(copy&&coordinates){
    // A sibling of the orbit surface. Don't transfer tap focus to a game
    // button or turn keyboard activation into a simultaneous dodge.
    copy.addEventListener("pointerdown",e=>{if(e.button===0)e.preventDefault()});
    copy.addEventListener("keydown",e=>{if(e.key===" "||e.key==="Enter")e.stopPropagation()});
    copy.addEventListener("click",e=>{e.stopPropagation();coordinates.copyCurrent()});
    coordinates.onChange(()=>{last=-Infinity});
  }
  let shownX,shownZ,shownPin,shownHeight;
  function readout(pin,height,moved){
    if(!copy||!coordinates)return;
    // Resolving an address includes the deck, floor and nearest landmark.
    // A camera orbit does not change the displayed metre.
    let at;
    if(!coordinates.visible()){
      if(!copy.hidden)copy.hidden=true;
    }else if(copy.hidden||shownX!==Math.round(px)||shownZ!==Math.round(pz)){
      at=coordinates.current();
      copy.hidden=!at;
      if(at){
        shownX=Math.round(at.x);shownZ=Math.round(at.z);
        digits[0].textContent=String(shownX);digits[1].textContent=String(shownZ);
        copy.setAttribute("aria-label","复制当前位置 X "+shownX+"，Z "+shownZ);
      }
    }
    const noPin=!pin;
    if(metres.hidden!==noPin)metres.hidden=noPin;
    if(pin&&(pin!==shownPin||height!==shownHeight||moved)){
      const text=coordinates.distance(pin,at);
      if(metres.textContent!==text)metres.textContent=text;
    }
    shownPin=pin;shownHeight=height;
  }
  function circle(a,b,d,fill,line,width=1){
    c.beginPath();c.arc(a,b,d,0,tau);
    if(fill){c.fillStyle=fill;c.fill();}
    if(line){c.strokeStyle=line;c.lineWidth=width;c.stroke();}
  }
  function mark(path,fill,outline=ink,width=1.2){
    c.beginPath();
    for(let j=0;j<path.length;j+=2)c.lineTo(path[j],path[j+1]);
    c.closePath();c.fillStyle=fill;c.fill();
    c.lineWidth=width;c.strokeStyle=outline;c.stroke();
  }
  function jewel(a,b,d,color){
    mark([a,b-d,a+d*.82,b,a,b+d,a-d*.82,b],color);
    circle(a,b,d*.33,ink);
  }
  // Draw in the same rotated world as the roads. An off-chart bearing has
  // an inner lane so it can point due north beside the quest and compass.
  function personal(a,b,yaw,taskX,taskZ){
    const d=Math.hypot(a,b),coral="#ff966c",edge="#132c40",shine="#fff1c8";
    if(d<=11){
      circle(0,0,10.5,null,edge,3.6);circle(0,0,10.5,null,coral,1.65);
      if(d>.6)circle(10.5*a/d,10.5*b/d,2.3,shine,edge,1);
    }else if(d>46||d>38&&Math.abs(a)<9){
      let tip=39;
      if(Math.hypot(35*a/d-taskX,35*b/d-taskZ)<10.5)tip=Math.hypot(taskX,taskZ)<28?43:21;
      c.save();c.rotate(Math.atan2(b,a));c.translate(tip,0);
      mark([0,0,-9,-5.5,-7.3,0,-9,5.5],coral,edge,1.6);
      circle(-5.2,0,1.2,shine);c.restore();
    }else if(Math.hypot(a-taskX,b-taskZ)<11.5){
      // The quest may point to a bend a few metres from the pin. Leave
      // its centre open and keep the halo on the exact marked position.
      circle(a,b,7.25,null,edge,3.5);circle(a,b,7.25,null,coral,1.7);
    }else{
      c.save();c.translate(a,b);c.rotate(-yaw);
      mark([0,-6,4.8,-1,0,5.8,-4.8,-1],coral,edge,1.5);
      circle(0,-1,1.75,shine);c.restore();
    }
  }
  function rim(yaw){
    circle(0,0,53.4,null,"#142d37",3.4);
    circle(0,0,54.4,null,"#dcc38e",1.2);
    circle(0,0,51.9,null,"#f4deb579",.8);
    c.save();
    for(let j=0;j<4;j++){
      if(!(j%2)){
        const color=!j?"#ffda81":"#e0f6fc";
        mark([0,-56,3.1,-52,0,-53,-3.1,-52],color,ink,.7);
        c.save();c.translate(0,-46.6);c.rotate(-yaw-j*tau/4);
        c.font="bold 11.6px system-ui,sans-serif";c.textAlign="center";c.textBaseline="middle";
        c.strokeStyle=ink;c.lineWidth=3.2;c.fillStyle=color;
        c.strokeText(j?"S":"N",0,0);c.fillText(j?"S":"N",0,0);
        c.restore();
      }else mark([0,-55.6,1.9,-53,0,-50,-1.9,-53],"#d9bf94",ink,.55);
      c.rotate(tau/4);
    }
    c.restore();
  }
  function draw(game,now,bend){
    const s=game.state,p=s.player,goal=s.tracking&&!s.dwelling?.inside&&!s.court?.inside&&
      !s.reach?.active&&!s.travel&&s.fallenAt==null?s.guide:null;
    const elapsed=now-last,yaw=view.yaw,level=s.court?.active?Math.round(s.court.level/MeridianCourt.plan.H):0;
    const feet=s.arch?.world?.p,h=feet?.y;
    const insideHome=feet?.kind==="room",unit=52/(insideHome?7:radius);
    const arch=h==null?null:insideHome?"room/"+feet.home:SunWalk.terrain.outdoor(feet.kind)||h<.15?"street":h>78.5?"patrol":[23.58,47.16].some(y=>Math.abs(y-h)<.1)?"gallery":"stairs";
    const r=s.reach,hall=arch||(r?.active?r.plot.id+":"+Math.round(r.level/r.plot.H):null);
    const height=r?.active?r.level:s.court?.active?s.court.level:h,moved=px!==p.x||pz!==p.z;
    if(yaw===lastYaw&&lastHall===hall&&level===lastFloor&&s===owner&&tracking===goal&&elapsed<160){
      if(elapsed<32||!moved&&dx===p.dirX&&dz===p.dirZ){
        // A lift changes the indicated height without moving the map.
        if(!moved&&shownPin&&shownHeight!==height)readout(shownPin,height,false);
        return;
      }
    }
    lastYaw=yaw;last=now;px=p.x;pz=p.z;dx=p.dirX;dz=p.dirZ;tracking=goal;
    const pin=coordinates?.marker();
    readout(pin,height,moved||owner!==s||lastHall!==hall);
    if(owner!==s||level!==lastFloor||lastHall!==hall||chart.stale||Math.abs(px-x)>chart.half-radius-2||Math.abs(pz-z)>chart.half-radius-2){
      x=Math.round(px);z=Math.round(pz);owner=s;
      lastFloor=level;lastHall=hall;chart.refresh(x,z,level,r,arch);
      // Only heads are indexed. If the leader falls, follow a living packmate.
      heads=s.mobs.filter(m=>!m.member&&Math.abs(m.x-x)<110&&Math.abs(m.z-z)<110);
    }
    const k=canvas.width/size;
    c.setTransform(k,0,0,k,canvas.width/2,canvas.height/2);
    c.lineJoin="round";c.fillStyle=ink;c.fillRect(-half,-half,size,size);
    c.save();c.rotate(yaw);
    c.beginPath();c.arc(0,0,53,0,tau);c.clip();
    c.drawImage(chart.tile,(x-chart.half-px)*unit,(z-chart.half-pz)*unit,
                2*chart.half*unit,2*chart.half*unit);
    const mist=c.createRadialGradient(0,0,32,0,0,53);
    mist.addColorStop(0,"#0c192000");mist.addColorStop(1,"#06152380");
    c.fillStyle=mist;c.fillRect(-54,-54,108,108);
    const near=(a,b)=>a*a+b*b<49*49&&a*a+b*b>6*6;
    if(!insideHome)for(const head of heads){
      const m=game.available(head)?head:head.group?.find(game.available);
      if(!m||m===goal||m.site===goal?.site||m.group?.includes(goal))continue;
      const a=(m.x-px)*unit,b=(m.z-pz)*unit;
      if(!near(a,b))continue;
      const tier=CoastMapPoints.tier(m.site);
      // North rotates with the terrain projection, but crowns stay upright.
      if(tier>=2||m.site.hazard){
        c.save();c.translate(a,b);c.rotate(-yaw);
        CoastMapPoints.paint(c,0,0,tier,.62,m.site.hazard);c.restore();
      }else CoastMapPoints.paint(c,a,b,tier,.58);
    }
    if(!r?.active)for(const {b,mid} of crossings){
      const a=(mid.x-px)*unit,z=(mid.z-pz)*unit;
      if(a*a+z*z>=49*49)continue;
      const lock=game.passageLock(b);
      if(!lock)continue;
      // At a closed gate the player can stand right against the barrier.
      // Keep its bar on the road and lift just the bolt past the arrow.
      const shift=Math.sign(lock)*Math.max(0,14-Math.hypot(a,z));
      c.save();c.translate(a,z);c.rotate(-yaw);
      CoastMapPoints.closure(c,0,0,.8,yaw-Math.atan2(mid.dx,mid.dz),shift/.8);
      c.restore();
    }
    if(arch==="street"||arch==="patrol"){
      for(const stamp of LusgateTour.seals){
        if(!!stamp.high!==(arch==="patrol")||s.worldEvents[stamp.id])continue;
        const a=(stamp.x-feet.x)*unit,b=(stamp.z-feet.z)*unit;
        if(!near(a,b))continue;
        circle(a,b,4.4,"#ffda7a",ink,1.2);
        circle(a,b,2.1,"#347ca4",ink,.74);
      }
    }
    if(arch==="street"){
      // Only show useful nearby services. Their positions track the room
      // entrance or the named landmark used by the actual walking route.
      for(const d of s.arch.world.locations){
        if(d.seal||d.id==="pier"||d.id==="yard")continue;
        const a=(d.x-feet.x)*unit,b=(d.z-feet.z)*unit;
        if(!near(a,b))continue;
        const hall=d.id==="brief";
        c.save();c.translate(a,b);c.rotate(-yaw);
        circle(0,0,5.62,ink,hall?gold:"#94dfda",.85);
        c.textBaseline="middle";c.textAlign="center";
        c.font="bold 8px system-ui,sans-serif";c.fillStyle=hall?gold:"#f9efcd";
        c.fillText(d.mark,0,.48);
        c.restore();
      }
      for(const q of s.arch.world.walkers){
        const a=(q.x-feet.x)*unit,b=(q.z-feet.z)*unit;
        if(near(a,b))circle(a,b,1.98,"#c3ebf6",ink,.95);
      }
    }
    if(!r?.active&&(!arch||arch==="street"))for(const n of Prologue.npcs){
      const a=(n.x-px)*unit,b=(n.z-pz)*unit;
      if(near(a,b)&&n!==goal)circle(a,b,2.8,"#fff3cf",ink,1.35);
    }
    // Nearby discoveries only. No permanent pins or full-map checklist.
    if(game.supplies&&!r?.active&&!arch){
      const {clerk,chests,visible}=game.supplies;
      if(clerk&&visible(s,clerk)&&near((clerk.x-px)*unit,(clerk.z-pz)*unit))
        circle((clerk.x-px)*unit,(clerk.z-pz)*unit,2.8,"#fff3cf",ink,1.35);
      for(const chest of chests){
        const a=(chest.x-px)*unit,b=(chest.z-pz)*unit;
        if(s.worldEvents[chest.id]||a*a+b*b>30*30||!near(a,b)||!visible(s,chest))continue;
        c.save();c.translate(a,b);c.rotate(-yaw);
        mark([-3.6,2.8,-3.6,-1.5,-2.3,-3,2.3,-3,3.6,-1.5,3.6,2.8],gold,ink,1.35);
        c.fillStyle=ink;c.fillRect(-3.6,-.9,7.2,1);c.fillRect(-.8,-.6,1.6,2);
        c.restore();
      }
    }
    if(!r?.active&&(!arch||arch==="street"))for(const w of Coast.waypoints){
      const a=(w.x-px)*unit,b=(w.z-pz)*unit;
      if(!near(a,b))continue;
      jewel(a,b,4.6,s.beacons[w.id]?"#68ffeb":"#acbfc5");
    }
    if(!r?.active&&!insideHome)for(const ev of Coast.worldEvents||[]){
      const done=!!s.worldEvents?.[ev.id];
      if(ev.kind==="adventure"&&done)continue;
      const a=(ev.x-px)*unit,b=(ev.z-pz)*unit;
      if(!near(a,b))continue;
      c.save();c.translate(a,b);c.rotate(-yaw);
      CoastMapPoints.paintEvent(c,0,0,ev.kind,done,.56);
      c.restore();
    }
    if(game.wayposts&&!r?.active&&!insideHome&&!s.dwelling?.inside&&!s.court?.inside){
      const w=game.wayposts,next=w.target();
      for(const q of w.points){
        const a=(q.x-px)*unit,b=(q.z-pz)*unit;
        if(!near(a,b)||q.start===false&&next!==q||!w.available(q))continue;
        c.save();c.translate(a,b);c.rotate(-yaw);
        paintWaypost(c,0,0,q,w,6.3);c.restore();
      }
    }
    let taskX=Infinity,taskZ=Infinity,arrow,inset=0;
    if(goal){
      const a=(goal.x-px)*unit,b=(goal.z-pz)*unit,d=Math.hypot(a,b);
      if(d>45){
        const t=bend||goal;
        arrow=Math.atan2(t.z-pz,t.x-px);inset=Math.abs(t.x-px)<.23*Math.abs(t.z-pz)?10:0;
        taskX=(46-inset)*Math.cos(arrow);taskZ=(46-inset)*Math.sin(arrow);
      }else if(d>6){taskX=a;taskZ=b;}
    }
    if(pin)personal((pin.x-px)*unit,(pin.z-pz)*unit,yaw,taskX,taskZ);
    if(arrow!==undefined){
      c.save();c.rotate(arrow);c.translate(-inset,0);
      mark([50,0,42,-5,43.3,0,42,5],gold,ink,1.3);c.restore();
    }else if(taskX!==Infinity)jewel(taskX,taskZ,5.25,gold);
    c.rotate(Math.atan2(dz,dx));
    // The ivory tip remains legible over both pale paving and dark water.
    circle(0,0,7.6,"#0b333ee6","#97ece2",.8);
    mark([10,0,-4.8,-5.2,-2.3,0,-4.8,5.2],"#fffdf3",ink,1.1);
    c.restore();c.rotate(yaw);rim(yaw);
  }
  return {draw};
}
