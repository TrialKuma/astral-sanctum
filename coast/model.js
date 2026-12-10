"use strict";
// Geometry is authored in metres, Y-up. The game and Blender export use these same meshes.
const CoastArt = (() => {
  const TAU=Math.PI*2;
  const palette=new Map();
  function color(hex){
    if(!palette.has(hex)){
      const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      palette.set(hex,rgb);
    }
    return palette.get(hex);
  }
  function rng(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};}
  const add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), scale=(a,k)=>a.map(x=>x*k);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit=a=>scale(a,1/(Math.hypot(...a)||1));
  const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
  function batch(name){return {name,vertices:[],colors:[],glow:false};}
  function tri(g,a,b,c,col,light=1){
    g.vertices.push(...a,...b,...c);
    const [r,v,s]=typeof col==="string"?color(col):col;
    for(let k=0;k<3;k++)g.colors.push(r*light,v*light,s*light);
  }
  function quad(g,a,b,c,d,col,light=1){tri(g,a,b,c,col,light);tri(g,a,c,d,col,light);}
  function pole(g,a,b,r0,r1,col,n=8,angle=0){
    const dir=unit(sub(b,a)),u=unit(cross(dir,Math.abs(dir[1])>.94?[0,0,1]:[0,1,0])),v=cross(u,dir);
    const ring=(o,r,i)=>add(o,add(scale(u,r*Math.cos(angle+i*TAU/n)),scale(v,r*Math.sin(angle+i*TAU/n))));
    for(let j=0;j<n;j++){
      const A=ring(a,r0,j),B=ring(b,r1,j),C=ring(b,r1,j+1),D=ring(a,r0,j+1);
      if(r1>.001)quad(g,A,B,C,D,col);else tri(g,A,b,D,col);
      if(r1>.001)tri(g,b,C,B,col);if(r0>.001)tri(g,a,A,D,col);
    }
  }
  function column(g,x,y,z,r0,r1,h,col,n=12){pole(g,[x,y,z],[x,y+h,z],r0,r1,col,n);}
  function box(g,x,y,z,w,h,d,col,yaw=0){
    const p=(a,b,c)=>[x+a*w*Math.cos(yaw)-c*d*Math.sin(yaw),y+b*h,z+a*w*Math.sin(yaw)+c*d*Math.cos(yaw)];
    const lo=[p(-.5,0,-.5),p(.5,0,-.5),p(.5,0,.5),p(-.5,0,.5)];
    const hi=[p(-.5,1,-.5),p(.5,1,-.5),p(.5,1,.5),p(-.5,1,.5)];
    for(let j=0;j<4;j++){let k=(j+1)%4;quad(g,lo[j],hi[j],hi[k],lo[k],col);}
    quad(g,hi[0],hi[3],hi[2],hi[1],col);quad(g,lo[0],lo[1],lo[2],lo[3],col);
  }
  function stone(g,x,y,z,w,h,d,col,seed=1){
    const r=rng(seed|0),a0=r()*TAU,n=7,rows=[];
    for(const [v,k] of [[0,.78],[.25,1],[.72,.89],[1,.54]]){
      rows.push(Array.from({length:n},(_,i)=>{const a=a0+i*TAU/n,t=.86+.22*r();return [x+Math.cos(a)*w*k*t,y+h*v,z+Math.sin(a)*d*k*t];}));
    }
    for(let l=0;l<3;l++)for(let i=0;i<n;i++){
      const j=(i+1)%n;quad(g,rows[l][i],rows[l+1][i],rows[l+1][j],rows[l][j],col,.88+.16*r());
    }
    for(let i=0;i<n;i++)tri(g,rows[3][i], [x,y+h*1.04,z],rows[3][(i+1)%n],col);
  }
  function hoop(g,center,u,v,rad,thick,col,parts=28,start=0,arc=TAU){
    const point=i=>add(center,add(scale(u,rad*Math.cos(start+arc*i/parts)),scale(v,rad*Math.sin(start+arc*i/parts))));
    for(let i=0;i<parts;i++)pole(g,point(i),point(i+1),thick,thick,col,5);
  }
  const X=[1,0,0],Y=[0,1,0],Z=[0,0,1];
  const wood="#705140",plank="#b48b59",sandstone="#d8bc91",blue="#397f81",copper="#b37b4e",gold="#edbd69",iron="#485558";
  function landscape(){
    const groups=[], take=name=>{const g=batch(name);groups.push(g);return g;};
    Coast.obstacles.length=0;
    const fixed=(x,z,r)=>Coast.obstacles.push([x,z,r]);
    // Sea floor plus broken streaks of reflected light. The very large plane fills the whole follow camera.
    const sea=take("Water / Open sea");
    quad(sea,[-126,-1.9,-108],[-126,-1.9,98],[126,-1.9,98],[126,-1.9,-108],"#163844");
    const ripples=take("Water / Tidal currents"),wr=rng(907);
    for(let k=0;k<2350;k++){
      const x=(wr()-.5)*246,z=(wr()-.5)*199-5,w=.4+wr()**2*3.1;
      const cols=["#235261","#1e4957","#316875","#285c6b"];
      quad(ripples,[x,-1.84,z],[x+w*.30,-1.84,z+.065],[x+w,-1.84,z-.11],[x+w*.62,-1.84,z-.14],cols[k%4]);
    }
    function needle(g,x,y,z,h,r){
      const tint=["#2e6055","#376d58","#42795d","#357064"][Math.floor(r()*4)];
      column(g,x,y,z,.19*h/4,.12*h/4,h*.69,wood,6);
      for(let j=0;j<3;j++)column(g,x+.09*j,y+h*(.18+.20*j),z,h*(.32-.065*j),0,h*(.53-.07*j),j===2?"#5c8f69":tint,7+j);
    }
    function crown(g,x,y,z,h,r){
      const a=r()*TAU;column(g,x,y,z,.22,.12,h*.72,"#746347",7);
      for(let j=0;j<3;j++){
        const ang=a+j*2.1,ex=x+Math.cos(ang)*h*.20,ez=z+Math.sin(ang)*h*.20,ey=y+h*(j===2?.8:.65);
        pole(g,[x,y+h*.45,z],[ex,ey,ez],.13,.055,wood,6);
        stone(g,ex,ey-.5,ez,h*.32,h*.40,h*.30,["#769959","#a7ad61","#5f8b5c"][j],Math.floor(r()*9999));
      }
    }
    function distanceToLine(x,z,a,b){
      const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
      return Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz);
    }
    function road(g,i,points){
      // Round the bends before laying a narrow gravel bed across the terrain.
      let smooth=[points[0]];
      for(let n=0;n<points.length-1;n++){
        smooth.push(mix(points[n],points[n+1],.23),mix(points[n],points[n+1],.77));
      }
      smooth.push(points.at(-1));points=smooth;
      const line=[];
      for(let j=0;j<points.length-1;j++){
        const a=points[j],b=points[j+1],len=Math.hypot(a[0]-b[0],a[1]-b[1]),count=Math.max(1,Math.ceil(len/1.6));
        for(let k=0;k<count;k++)line.push(mix(a,b,k/count));
      }
      line.push(points.at(-1));
      let old;
      for(let k=0;k<line.length;k++){
        const p=line[k],A=line[Math.max(0,k-1)],B=line[Math.min(line.length-1,k+1)],dx=B[0]-A[0],dz=B[1]-A[1],l=Math.hypot(dx,dz)||1;
        const w=1.36+.16*Math.sin(k*.81+i.seed),node=t=>{let x=p[0]-dz/l*t*w,z=p[1]+dx/l*t*w;return [x,Coast.height(i,x,z)+.115,z];};
        const now=[node(-1),node(1)];
        if(old)quad(g,old[0],old[1],now[1],now[0],i.id==="star"?"#b2a8ae":"#c5ab84",1+.014*Math.sin(k));
        old=now;
      }
    }
    function lantern(g,x,y,z,s=1){
      column(g,x,y,z,.32*s,.23*s,1.8*s,iron,7);
      column(g,x,y+1.8*s,z,.44*s,.36*s,.66*s,"#ffda80",6);
      column(g,x,y+2.43*s,z,.52*s,0,.42*s,blue,7);
    }
    function house(g,x,z,yaw=0,s=1){
      const y=Coast.floor(x,z),w=3.6*s,d=2.6*s,h=2.3*s;
      box(g,x,y-.17,z,w+.25*s,.43*s,d+.25*s,"#937e65",yaw);
      box(g,x,y+.23*s,z,w,h,d,"#efcda0",yaw);
      const p=(A,B,C)=>[x+A*Math.cos(yaw)-C*Math.sin(yaw),y+B,z+A*Math.sin(yaw)+C*Math.cos(yaw)];
      const roof="#598e87",L=w*.57,D=d*.62,H=h+.25*s,top=H+1.30*s;
      quad(g,p(-L,H,-D),p(-L,top,0),p(L,top,0),p(L,H,-D),roof);
      quad(g,p(-L,top,0),p(-L,H,D),p(L,H,D),p(L,top,0),"#4d7876");
      tri(g,p(-L,H,D),p(-L,top,0),p(-L,H,-D),sandstone);tri(g,p(L,H,-D),p(L,top,0),p(L,H,D),sandstone);
      for(const off of [-.98,.98]){
        const wpos=p(off*s,1*s,d*.506);box(g,...wpos,.56*s,.76*s,.08*s,blue,yaw);
      }
      const door=p(0,.24*s,d*.51);box(g,...door,.75*s,1.47*s,.1*s,"#705446",yaw);
      fixed(x,z,Math.min(w,d)*.52);
    }
    function beacon(g,x,z){
      const y=Coast.floor(x,z);
      column(g,x,y-.3,z,2.9,2.6,1.1,sandstone,12);
      column(g,x,y+.8,z,2.05,1.32,7,"#edcf9f",10);
      column(g,x,y+3.0,z,1.86,1.68,1.46,"#40928e",10);
      column(g,x,y+7.8,z,1.85,1.7,.40,iron,12);
      column(g,x,y+8.2,z,1.14,.95,1.8,"#ffe298",10);
      for(let j=0;j<8;j++){const a=j*TAU/8;column(g,x+Math.cos(a)*1.3,y+8.1,z+Math.sin(a)*1.3,.08,.08,1.96,iron,5);}
      column(g,x,y+10,z,1.95,0,2.3,blue,10);fixed(x,z,2.45);
    }
    function boat(g,x,z,a,s){
      const y=-1.42;
      const p=(l,v,w)=>[x+(l*Math.cos(a)-w*Math.sin(a))*s,y+v*s,z+(l*Math.sin(a)+w*Math.cos(a))*s];
      const rail=[p(-2.6,.6,0),p(-1.1,.4,-.78),p(1.3,.4,-.78),p(2.2,.55,0),p(1.3,.4,.78),p(-1.1,.4,.78)];
      for(let k=0;k<6;k++){tri(g,rail[k],rail[(k+1)%6],p(0,-.2,0),wood);tri(g,rail[(k+1)%6],rail[k],p(0,.17,0),plank);}
      pole(g,p(.1,.3,0),p(.1,4,0),.08,.045,wood,6);
      tri(g,p(.12,3.9,0),p(-1.7,.8,.45),p(.12,.95,0),"#f7dbaa");
      tri(g,p(.22,3.35,0),p(.22,1,0),p(1.38,.85,-.26),"#c47756");
    }
    function cask(g,x,z,s){
      const y=Coast.floor(x,z);
      column(g,x,y,z,.48*s,.58*s,.63*s,plank,10);
      column(g,x,y+.63*s,z,.58*s,.46*s,.63*s,plank,10);
      for(const h of [.19,.92])column(g,x,y+h*s,z,.55*s,.55*s,.10*s,iron,10);
    }
    function portStores(g){
      for(const [x,z,s] of [[0,69,1.2],[1.2,69.4,.92],[-11.9,69.8,1.15],[-12.8,70.5,.83],[6.7,71.3,1.12]])cask(g,x,z,s);
      for(const [x,z] of [[7.3,68.9],[8.45,69.2],[7.5,70.1]]){
        const y=Coast.floor(x,z);box(g,x,y,z,1.0,.9,.93,plank,-.16);
        for(const off of [-.36,.36])box(g,x+off,y+.88,z,.1,.08,.94,wood,-.16);
      }
      const root=[-13,77],y=.49;
      for(let j=0;j<15;j++)box(g,root[0]-j*.46,y,root[1]+j*.18,.57,.20,1.85,plank,-.32);
      for(let j=0;j<3;j++)for(const side of [-1,1])column(g,-13-j*2.7,-1.86,77+j*1.05+side*.85,.13,.13,2.85,wood,6);
      for(let k=0;k<3;k++)hoop(g,[3.9,.67+k*.084,78.1],X,Z,.36-k*.035,.049,"#cfa56b",12);
    }
    function saltworks(g){
      for(let row=0;row<2;row++)for(let col=0;col<3;col++){
        const x=56+col*4.6,z=48+row*3.05,y=Coast.floor(x,z)+.22;
        box(g,x,y-.32,z,4.55,.45,2.98,"#c5a185");
        box(g,x,y+.13,z,4.02,.05,2.48,["#ce827d","#e1a599","#dba5aa","#d97b83","#dfacaa","#b57e80"][row*3+col]);
      }
      const x=77,z=37,y=Coast.floor(x,z);
      for(let j=0;j<3;j++)column(g,x+j*1.4,y,z+(j%2)*1.1,1.8,0,1.65,"#f2dbc2",9);
      house(g,49,51,-.22,.82);
      pole(g,[75,y,33],[75,y+4.8,33],.32,.22,wood);
      pole(g,[75,y+4.4,33],[71.9,y+5.7,33],.18,.12,wood);
      pole(g,[71.9,y+5.7,33],[71.9,y+.8,33],.05,.05,iron,5);
      const sluiceY=Coast.floor(61,46);
      box(g,61,sluiceY+.10,46,13,.22,.78,"#b9a084");
      box(g,61,sluiceY+.31,46,12.7,.04,.39,"#91bec0");
      for(const xx of [55.4,59.4,64.2,66.5]){
        column(g,xx,sluiceY,45.52,.11,.11,1.12,wood,6);
        column(g,xx,sluiceY,46.47,.11,.11,1.12,wood,6);
        box(g,xx,sluiceY+.82,46,.16,.15,1.22,plank);
      }
      for(let j=0;j<4;j++){
        const xx=68+j%2*1.72,zz=50+Math.floor(j/2)*1.69;
        column(g,xx,Coast.floor(xx,zz),zz,1.12,0,1.25+j*.12,"#f2d6c5",9);
      }
    }
    function gong(g){
      const x=-72,z=-32,y=Coast.floor(x,z),bronze="#7a9d88";
      for(const sx of [-4.8,4.8]){
        box(g,x+sx,y-.2,z,1.8,1.0,2.3,sandstone);
        box(g,x+sx,y+.7,z,.75,6.7,.83,wood);
        pole(g,[x+sx,y+4.2,z],[x+sx*.52,y+7,z],.25,.21,wood);
        fixed(x+sx,z,1);
      }
      box(g,x,y+7.1,z,11,.55,1,wood);
      const ring=[[-.15,3.0],[.1,3.1],[.42,2.65],[1,2.18],[3.2,1.65],[3.7,1.17],[3.85,.42]];
      for(let k=0;k<ring.length-1;k++)column(g,x,y+1.2+ring[k][0],z,ring[k][1],ring[k+1][1],ring[k+1][0]-ring[k][0],k===1||k===4?gold:bronze,20);
      hoop(g,[x,y+6.0,z],X,Y,.7,.16,copper,16);fixed(x,z,2.8);
      for(let j=0;j<5;j++)box(g,-84+j*1.2,Coast.floor(-84+j*1.2,-18)+j*.25,-18,2.8,.65,4.2,"#a29681");
      for(let j=0;j<10;j++){
        const xx=-82+j,zz=-25,y=Coast.floor(xx,zz);
        box(g,xx,y+.12,zz,.25,.14,1.72,wood);
        for(const offset of [-.58,.58])box(g,xx,Coast.floor(xx,zz+offset)+.29,zz+offset,1.08,.10,.12,iron);
      }
      const cartX=-79,cartZ=-25,cartY=Coast.floor(cartX,cartZ);
      box(g,cartX,cartY+.56,cartZ,2.65,.92,1.75,"#896b4c");
      for(const xx of [-.85,.85])for(const zz of [-.79,.79]){
        pole(g,[cartX+xx,cartY+.44,cartZ+zz-.10],[cartX+xx,cartY+.44,cartZ+zz+.10],.4,.4,iron,10);
      }
      for(let j=0;j<4;j++)stone(g,cartX+(j%2-.5)*.82,cartY+1.23,cartZ+(Math.floor(j/2)-.5)*.62,.56,.61,.47,j%2?copper:"#82a48f",68+j);
    }
    function mill(g,x,z,s){
      const y=Coast.floor(x,z);
      column(g,x,y-.15,z,2*s,1.1*s,5.1*s,"#dfc7a1",10);
      column(g,x,y+4.9*s,z,1.6*s,.15*s,1.7*s,"#5c8881",10);
      const center=[x,y+4.7*s,z+1.36*s];
      for(let k=0;k<4;k++){
        const a=.45+k*Math.PI/2,rad=[Math.cos(a),Math.sin(a),0],side=[-Math.sin(a),Math.cos(a),.02];
        const tip=add(center,scale(rad,3.7*s));
        pole(g,center,tip,.12*s,.07*s,wood,6);
        quad(g,add(center,scale(rad,1.05*s)),tip,add(tip,scale(side,.96*s)),add(add(center,scale(rad,1.4*s)),scale(side,.58*s)),"#f4deaf");
      }
      fixed(x,z,1.8*s);
    }
    function orrery(g,x,z,s,ancient){
      const y=Coast.floor(x,z),stoneCol=ancient?"#645c78":"#859b8c";
      for(let k=0;k<3;k++)column(g,x,y-.25+k*.45*s,z,(4.0-k*.5)*s,(3.9-k*.5)*s,.5*s,stoneCol,16);
      const center=[x,y+4.4*s,z];column(g,x,y+1.1*s,z,.95*s,.50*s,3.05*s,stoneCol);
      hoop(g,center,X,Y,3.55*s,.18*s,gold,36);
      hoop(g,center,[.72,0,.694],[.36,.86,-.374],2.95*s,.13*s,ancient?"#9dbbb5":copper,32);
      hoop(g,center,X,[0,.27,.963],2.25*s,.11*s,copper,28);
      stone(g,x,y+3.55*s,z,.72*s,1.7*s,.72*s,ancient?"#bfc7fb":"#70cfc1",45);
      fixed(x,z,2.6*s);
    }
    for(const island of Coast.islands){
      const terrain=take(island.name+" / Land"),plants=take(island.name+" / Growth"),detail=take(island.name+" / Structures"),r=rng(island.seed*3321);
      // Tessellated ground, a pale beach lip, two rock strata, and overlapping shallow-water ledges.
      const N=88,rows=[],landColor=color(island.color);
      for(const k of [.001,.12,.24,.36,.48,.60,.72,.82,.91,.965,1,1.026,1.039,1.066,1.108,1.14]){
        rows.push(Array.from({length:N},(_,j)=>{
          const a=j*TAU/N,[x,z]=Coast.outline(island,a,k);
          const h=k<=1?Coast.height(island,x,z):k<=1.026?.24:k<=1.039?-.63:k<=1.066?-1.45:-1.83+(k===1.108?.035:.012);
          return [x,h,z];
        }));
      }
      for(let l=0;l<rows.length-1;l++)for(let j=0;j<N;j++){
        const t=(j+1)%N,A=rows[l][j],B=rows[l][t],C=rows[l+1][t],D=rows[l+1][j];
        const col=l<8?landColor:l===8?"#c6ba8d":l===9?"#e1caa1":l===10?"#bb9c7d":l===11?island.rock:l===12?"#737b75":l===13?"#6ca397":"#59938c";
        const light=l<8 ? .96+.105*Math.sin(A[0]*.12+A[2]*.09)+.025*Math.cos(A[0]*.35-A[2]*.23) : .95+.06*r();
        tri(terrain,A,B,C,col,light);tri(terrain,A,C,D,col,light);
        if(l===13&&j%9<6){
          const p=mix(B,C,.38),q=mix(A,D,.4);p[1]=q[1]=-1.77;
          const P=mix(B,C,.48),Q=mix(A,D,.5);P[1]=Q[1]=-1.77;
          quad(terrain,q,p,P,Q,"#b2d5ba");
        }
      }
      for(let j=0;j<N;j++)tri(terrain,[island.x,Coast.height(island,island.x,island.z),island.z],rows[0][(j+1)%N],rows[0][j],landColor);
      const paths=Coast.paths(island);
      for(const path of paths)road(detail,island,path);
      const hub=paths[0][0],hubY=Coast.height(island,...hub);
      column(detail,hub[0],hubY+.075,hub[1],1.86,1.85,.075,island.id==="star"?"#b2a8ae":"#c5ab84",18);
      if(island.id==="port"){
        beacon(detail,-16,64);house(detail,-10,72,.12,1.05);house(detail,0,73,-.15,.85);house(detail,11,67,-.24,.93);
        for(let j=0;j<24;j++)box(detail,5,.42,72+j*.5,2.5,.19,.43,plank);
        for(let j=0;j<5;j++)for(const side of [-1,1])column(detail,5+side*1.3,-1.86,73+j*2.4,.13,.13,2.8,wood,6);
        boat(detail,8,82,.28,1.18);boat(detail,-19,82,-.35,.87);
        lantern(detail,-7,Coast.floor(-7,57),57,1);portStores(detail);
      }else if(island.id==="salt")saltworks(detail);
      else if(island.id==="bell")gong(detail);
      else if(island.id==="sail"){mill(detail,69,-33,1.22);mill(detail,79,-26,.72);house(detail,53,-16,.30,.85);}
      else if(island.id==="tide")orrery(detail,4,-2,.78,false);
      else if(island.id==="star"){
        orrery(detail,3,-81,1.52,true);
        for(const s of [-1,1])for(let j=0;j<3;j++){
          const x=3+s*(9+j*2),z=-70-j*3,y=Coast.floor(x,z);
          column(detail,x,y,z,1.2,.68,2+j*1.4,"#7e798c",6);
          column(detail,x,y+2+j*1.4,z,.80,0,.86,gold,6);fixed(x,z,1.1);
        }
      }else if(island.id==="wood"){
        const x=-72,z=49,y=Coast.floor(x,z);crown(detail,x,y,z,6.8,r);fixed(x,z,.92);
        for(const s of [-1,1])pole(detail,[x,y+2.3,z],[x+s*2.3,y+4.8,z-.6],.36,.1,wood);
      }
      const sites=Coast.sites.filter(s=>s.home===island.id&&!s.once);
      const onRoute=(x,z)=>paths.some(p=>p.some((a,k)=>k&&distanceToLine(x,z,p[k-1],a)<2.55))||
        sites.some(s=>Math.hypot(x-s.x,z-s.z)<3.9)||Coast.obstacles.some(o=>Math.hypot(x-o[0],z-o[1])<o[2]+1.35);
      for(let j=0;j<165;j++){
        const ar=r()*TAU,rr=.13+.85*Math.sqrt(r()),[x,z]=Coast.outline(island,ar,rr),y=Coast.height(island,x,z);
        if(onRoute(x,z))continue;
        if(rr>.83&&j%4===0){const w=.5+r()*.95;stone(plants,x,y-.27,z,w,w*.82,w*.72,island.rock,j+island.seed*3);continue;}
        const plant=island.id==="wood"?.56:island.id==="port"?.14:island.id==="sail"?.08:.025;
        if(r()<plant&&rr<.89){
          const h=2.6+r()*2.7;if(r()<.7)needle(plants,x,y,z,h,r);else crown(plants,x,y,z,h,r);
          fixed(x,z,.30);continue;
        }
        if(island.id==="star"&&j%4===0){column(plants,x,y,z,.35+r()*.5,.06,1+r()*2.5,"#a2adc8",5);continue;}
        for(let k=0;k<4;k++){
          const xx=x+r()*.5,zz=z+r()*.5,h=.18+r()*.45,w=.07+r()*.13;
          tri(plants,[xx-w,y,zz],[xx+w,y,zz+.06],[xx+.12,y+h,zz],j%7===0?"#dcc181":island.id==="salt"?"#c58779":"#7c995e");
        }
      }
    }
    const bridgeMesh=take("Passages / Decks and causeway");
    for(const b of Coast.bridges){
      const [x0,z0]=b.a,[x1,z1]=b.b,dx=x1-x0,dz=z1-z0,len=Math.hypot(dx,dz),px=-dz/len,pz=dx/len,yaw=Math.atan2(-dx,dz),n=Math.ceil(len/(b.gate?1.65:.78));
      const P=(t,side=0)=>[x0+dx*t+px*side,Coast.deckHeight(b,t),z0+dz*t+pz*side];
      for(let j=0;j<n;j++){
        const p=P((j+.5)/n),mat=b.gate?(j%4===0?"#b6aa91":"#c9bd9d"):(j%5===0?"#b99569":"#c8a77b");
        box(bridgeMesh,p[0],p[1]-.28,p[2],b.width,.28,len/n+.015,mat,yaw);
      }
      for(const side of [-1,1]){
        const posts=Math.ceil(len/(b.gate?5.3:3.7));
        for(let j=0;j<=posts;j++){
          const p=P(j/posts,side*(b.width/2-.13)),raised=add(p,[0,.73,0]);
          pole(bridgeMesh,[p[0],-1.86,p[2]],raised,b.gate?.45:.17,b.gate?.32:.14,b.gate?sandstone:wood,b.gate?6:7);
          if(j<posts){
            const q=P((j+1)/posts,side*(b.width/2-.13));
            pole(bridgeMesh,raised,add(q,[0,.73,0]),b.gate?.15:.075,b.gate?.15:.075,b.gate?copper:wood,6);
          }
        }
        const p=P(.03,side*(b.width/2+.22));lantern(bridgeMesh,...p,.67);
      }
      if(b.gate){
        for(let j=0;j<2;j++){const p=P(.5,(j?1:-1)*(b.width*.56));
          column(bridgeMesh,p[0],p[1]-.4,p[2],1.02,.74,4.25,"#576e75",6);
          column(bridgeMesh,p[0],p[1]+3.85,p[2],.84,0,1.55,gold,6);}
      }
    }
    const stacks=take("Coast / Sea stacks and outcrops");
    for(const [x,z,s] of [[-99,16,2.3],[-34,-44,1.8],[32,-61,2.1],[93,8,1.6],[29,75,1.5],[-89,-29,3.1],[-84,-33,2.8],[85,-34,2.4],[-15,-82,1.8]]){
      for(let j=0;j<4;j++){
        const xx=x+Math.cos(j*2.3)*s*1.2,zz=z+Math.sin(j*2.3)*s*1.2;
        const land=Coast.land(xx,zz),y=land?Coast.floor(xx,zz)-.3:-2.15,k=s*(1.24-j*.17);
        stone(stacks,xx,y,zz,k,k*(1.8+j*.24),k*.77,land?land.rock:"#82918c",j+52);
        if(land)fixed(xx,zz,k*.75);
      }
    }
    return groups;
  }
  return {TAU,batch,tri,quad,pole,column,box,stone,hoop,landscape,color,rng};
})();
