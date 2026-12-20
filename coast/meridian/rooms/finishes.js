"use strict";
// Ornamental textiles, enamel signs, etched sky and the survey globe. Each
// design is drawn once, then UV mapped on its dedicated piece of joinery.
function meridianFinishes(craft,light,rooms=MeridianPlan.rooms){
  const {PI,cos,sin}=Math,tau=2*PI;
  let seed=365;
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  function paint(id,w,h,fn,lit=0){
    const c=document.createElement("canvas");c.width=w;c.height=h;
    const ctx=c.getContext("2d");fn(ctx,w,h);return craft.enamel(id,c,lit);
  }
  function gild(c,x,y,r,n=8){
    c.save();c.translate(x,y);
    for(let i=0;i<n;i++){
      c.rotate(tau/n);const d=i%2?r*.64:r;
      for(const s of [-1,1]){
        c.beginPath();c.moveTo(0,0);c.lineTo(0,-d);c.lineTo(s*r*.11,-r*.24);
        c.fillStyle=s>0?"#b56f30":"#ffe8ad";c.fill();
      }
    }c.restore();
  }
  function ring(c,r,ink,w=1){
    c.strokeStyle=ink;c.lineWidth=w;c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
  }
  function flourish(c,x,y,r,num=8){
    c.save();c.translate(x,y);
    for(let i=0;i<num;i++){
      c.rotate(tau/num);c.beginPath();c.moveTo(0,.12*r);
      c.bezierCurveTo(-.51*r,.51*r,0,.71*r,0,r);
      c.bezierCurveTo(0,.71*r,.51*r,.51*r,0,r*.12);
      c.fillStyle=i%2?"#8ba995":"#c57743";c.fill();c.strokeStyle="#ffe1a3";c.lineWidth=r*.047;c.stroke();
    }
    ring(c,r*.2,"#efbc67",r*.11);c.restore();
  }
  for(const r of rooms)paint("plaque"+r.i,640,160,c=>{
    const grd=c.createLinearGradient(0,0,0,160);
    grd.addColorStop(0,'#100f18');grd.addColorStop(.56,"#"+r.cloth.toString(16).padStart(6,"0"));grd.addColorStop(1,"#100f18");
    c.fillStyle=grd;c.fillRect(0,0,640,160);c.fillStyle="#0a121b77";c.fillRect(0,0,640,160);
    for(const i of [4,12]){c.strokeStyle="#e99f59";c.lineWidth=i===4?5:2;c.strokeRect(i,i,640-2*i,160-2*i)}
    for(const x of [72,568]){c.save();c.translate(x,80);ring(c,31,"#d5a556",3);gild(c,0,0,45);c.restore()}
    c.font='bold 79px "STSong","SimSun",serif';c.fillStyle="#ffe8b6";c.textAlign="center";c.textBaseline="middle";
    c.shadowColor="#17080a";c.shadowOffsetY=4;c.fillText(r.name,320,85,417);
  },.21);
  for(let j=0;j<3;j++)paint("textile"+j,light?512:1024,light?512:1024,(c,w)=>{
    c.scale(w/1024,w/1024);
    const ground=["#663b3a","#2c4b49","#333d51"][j];
    c.fillStyle=ground;c.fillRect(0,0,1024,1024);
    for(const [a,color,width] of [[7,"#291f1d",14],[21,"#967454",5],[46,"#39262b",33],[72,"#aa845b",3],[89,"#513732",4]]){
      c.strokeStyle=color;c.lineWidth=width;c.strokeRect(a,a,1024-2*a,1024-2*a);
    }
    c.save();c.translate(512,512);c.globalAlpha=.31;
    for(let i=0;i<4;i++){
      c.rotate(PI/2);
      for(let a=-455;a<460;a+=46)flourish(c,a,-466,14,4);
    }
    c.restore();
    c.scale(1024/w,1024/w);
    const img=c.getImageData(0,0,w,w),d=img.data;
    for(let i=0;i<d.length;i+=4){
      const f=.86+rand()*.2+((i/4/w|0)%2)*.08;
      d[i]*=f;d[i+1]*=f;d[i+2]*=f;
    }c.putImageData(img,0,0);
  });
  paint("zodiac",1024,1024,c=>{
    c.fillStyle="#0c1f3a";c.fillRect(0,0,1024,1024);c.translate(512,512);
    for(let k=0;k<11;k++)ring(c,48+44*k,"#987b49",1.5);
    for(let i=0;i<36;i++){
      c.rotate(PI/18);c.fillStyle="#88785d";c.fillRect(-.75,34,1.5,465);
      if(i%3===0){
        c.beginPath();c.moveTo(0,120);
        for(let j=0;j<5;j++){
          const x=rand()*92-46,y=137+j*61+rand()*39;
          c.lineTo(x,y);c.save();gild(c,x,y,7+rand()*16,4);c.restore();c.beginPath();c.moveTo(x,y);
          c.lineTo(x+15,y+37);c.strokeStyle="#e2c97d";c.stroke();
        }
        gild(c,0,457,35);
      }
    }
    for(let i=0;i<1500;i++){c.fillStyle=rand()>.5?"#f6dba8":"#b4dcff";c.fillRect(rand()*1024-512,rand()*1024-512,2.3,2.3)}
    gild(c,0,0,123,16);ring(c,452,"#eabe6f",5);ring(c,491,"#eabe6f",4);
  },.21);
  // One face for every pressure instrument; the needles remain independent.
  paint("dial",384,384,c=>{
    c.translate(192,192);
    const g=c.createRadialGradient(-54,-57,12,0,0,189);
    g.addColorStop(0,"#fff6cf");g.addColorStop(.82,"#e8c693");g.addColorStop(.84,"#213839");
    g.addColorStop(.9,"#ffda88");g.addColorStop(.94,"#a26328");g.addColorStop(1,"#392316");
    c.fillStyle=g;c.beginPath();c.arc(0,0,191,0,2*PI);c.fill();
    ring(c,139,"#866137",2);ring(c,174,"#ffe1a8",3);
    c.textAlign="center";c.textBaseline="middle";c.font="bold 21px Georgia";
    for(let j=-20;j<=20;j++){
      c.save();c.rotate(j*.109);c.fillStyle=j>11?"#ac3822":"#283631";
      c.fillRect(-1.5,-137,3,j%5?10:24);
      if(!(j%5)){c.translate(0,-93);c.rotate(-j*.109);c.fillText(String((j+20)/5),0,0)}
      c.restore();
    }
    gild(c,0,71,25);ring(c,13,"#594021",7);
  },.11);
  craft.paints.dial.alphaTest=.42;
}
