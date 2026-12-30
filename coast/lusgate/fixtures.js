"use strict";
// Grounded fittings of the two saddlers, stable and hitching yard. All
// dimensions are metres in the frame of the parent scan, +Z to the street.
(function(factory){
  if(typeof module==="object")module.exports=factory();
  else globalThis.LusgateFixtures=factory();
})(function(){
  const assets={};
  const {cos,sin,atan2,hypot,PI}=Math;
  const clean=a=>a.map(n=>+n.toFixed(6));
  function build(town,lanes,layout){
    const rows=[],walls=[];
    function frame(m,band){
      const a=atan2(m[2],m[10]),c=cos(a),s=sin(a);
      return (key,u,y,v,turn=0,sx=1,sy=sx,sz=sx,group=band)=>{
        const q=layout.M(m[3]+c*u+s*v,m[7]+y,m[11]-s*u+c*v,a+turn,sx,sy,sz);
        rows.push([key,q,group]);
        return q;
      };
    }
    function block(q,x,z,w,d,h){
      walls.push(clean([q[3]+q[0]*x+q[2]*z,q[11]+q[8]*x+q[10]*z,
        q[0]*w,q[8]*w,q[2]*d,q[10]*d,q[7]+q[5]*h+q[4]*x+q[6]*z]));
    }
    const seat=q=>block(q,0,0,1.138,.396,1.04);
    const tack=q=>block(q,0,0,1.075,.389,2.15);
    const flowers=q=>block(q,0,0,.75,.3,.69);

    for(const [kind,m,band]of lanes){
      if(kind==="lu-pergola"){
        const put=frame(m,band);
        // The horse looks west through the north bay. Its four hooves
        // stand on the level ground beside the existing feed rack.
        const horse=put("lu-horse",-1.53,.009,1.08,PI/2+.12,.943,.943,.943,"riding-ring");
        block(horse,.017,0,.82,.368,1.85);
        block(horse,-1.017,.114,.318,.267,1.63);
        block(horse,1.045,.031,.301,.205,1.42);
        // The short south wall leaves just enough room behind the second
        // bay for the leatherworker's stand, clear of the manger.
        tack(put("lu-workbench",2.54,.016,-.304,.087,.854));
        put("lantern",.34,2.44,1.693,0,.82);
        put("lantern",4.093,2.42,1.51,PI/2,.86);
        put("ivy",4.128,2.936,-.535,PI/2,.666,.695,.86);
        // The regional survey already includes urns in street groups.
        // Keep this one inside the post, clear of the crosswalk at z=113.
        put("urn",3.105,.002,1.64,1.07,.963);
      }else if(kind==="lu-hall"){
        const put=frame(m,band);
        // The two jambs of the actual hall have different depths.
        put("lantern",-2.43,2.836,6.594,0,1.065);
        put("lantern",2.285,2.836,6.139,0,1.065);
        seat(put("lu-bench",2.727,.004,6.95,-.034,.927));
        put("urn",-2.724,.014,7.208,-.526,1.073);
        put("urn",-3.426,.014,7.187,.442,.65);
      }
    }
    for(const [key,x,y,z,a]of town){
      const south=hypot(x-29.5433,z-84.1)<.1,north=hypot(x-13.2064,z-37.8)<.1;
      if(!(south||north)||!["town","terrace","ridge","vista","backs","backlane"].includes(key))continue;
      const put=frame(layout.M(x,y,z,a),north?"trim:0:1":"trim:1:3");
      // A return of the original stone course supports the front feet
      // where the shopfront falls away from the raised second entrance.
      const u=north?3.09:.865,v=north?3.406:3.131,w=north?.837:.792;
      const edge=north?3.01:2.825,end=v+.384;
      put("tread",u,.012,(end+edge)/2,0,(2.15*w+.112)/5,north?1.18:.93,(end-edge)/5);
      tack(put("lu-workbench",u,.006,v,0,w,north?.85:.791,.828));
    }

    // Across the east lane, the seat faces the grazing horses.
    const east=frame(layout.M(144,1.522,12.05,-.086),"east-yard");
    const bench=east("lu-bench",0,-.013,0,0,.966);
    bench[4]=.004;bench[6]=-.002;
    seat(bench);
    flowers(east("lu-pot",1.735,-.009,0,-.038,.682));
    block(east("urn",-1.608,-.036,.061,-.155,.838),0,0,.36,.36,1);
    for(const row of rows)row[1]=clean(row[1]);
    return {rows,walls,assets};
  }
  return {build,assets};
});
