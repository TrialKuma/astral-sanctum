"use strict";

// Pose tracks are keyed relative to damage, with distinct approach and
// recovery curves. Both cuts share a pair of guards, never a reset to Idle.
// t, hip yaw, shoulder yaw, pitch, roll, sink, advance, shift,
// right wrist xyz, blade azimuth, elevation, bank, left wrist xyz.
const TidePoses=(()=>{
  const high=[ .04,-.21,.12,-.04,.125,.016,.015, -.69,1.57,.32, -.79,.56,.54, .28,1.74,.51];
  const low= [ .27, .63,.23, .12,.185,.113,.07,   .33,1.14,.66, 1.34,-.45,-.55, .48,1.66,.15];
  const cuts=[
    [[-1,...high],
     [-.69,-.24,-.86,.085,-.134,.183,-.061,-.104, -.81,1.91,.04, -1.43,.79,.48, .04,1.76,.74],
     [-.34, .09,-.69,.27,-.13,.253,.066,-.06, -.94,1.71,.38, -1.51,.23,.72, .25,1.63,.68],
     [0, .39,.57,.36,.07,.247,.318,.074, -.078,1.43,1.43, .04,-.26,.37, .57,1.47,-.16],
     [.087,.51,1.15,.42,.19,.267,.349,.132, .53,1.19,.69, 1.41,-.48,.33, .48,1.61,-.36],
     [.132,.46,1.17,.35,.154,.216,.249,.111, .56,1.14,.56, 1.84,-.59,.17, .49,1.64,-.24],
     [.283, .30,.72,.24,.13,.163,.108,.079, .36,1.18,.61, 1.48,-.41,-.29, .58,1.68,.03],
     [.72,.24,.56,.207,.086,.146,.078,.052, .245,1.24,.645, 1.18,-.294,-.388, .42,1.71,.214],[1,...low]],
    [[-1,...low],
     [-.62,.31,.94,.35,.19,.281,.032,.129, .45,.98,.57, 1.62,-.51,-.89, .53,1.58,.01],
     [-.29,.15,.91,.36,.17,.326,.171,.092, .43,.89,.81, 1.23,-.50,-.94, .53,1.67,.083],
     [0,-.12,.25,.26,-.14,.169,.334,-.047, -.183,1.42,1.48, .08,-.18,-.79, .60,1.38,-.24],
     [.09,-.36,-.62,.12,-.21,.10,.203,-.134, -.83,1.95,.54, -.92,.49,-.96, .42,1.51,.48],
     [.16,-.29,-.89,.063,-.129,.071,.033,-.108, -.78,1.97,.28, -1.38,.91,-1.02, .09,1.68,.56],
     [.32,-.11,-.37,.11,-.07,.148,-.021,-.03, -.71,1.48,.28, -.96,.41,-.04, .18,1.63,.60],
     [.73,.012,-.156,.085,-.031,.096,.041,.028, -.625,1.61,.39, -.69,.71,.61, .29,1.79,.56],[1,...high]]
  ];
  // The leading hand stays on the shaft in both resting poses. The last
  // three channels are hand separation, then two reserved wrist channels.
  const guard=[-.18,-.49,.135,-.07,.13,.01,-.01, -.44,1.44,-.03,.37,.35,.75,.84,0,0];
  const lifted=[-.17,-.42,.105,.04,.11,.07,.035, -.49,1.64,.06,.29,.44,.29,.78,0,0];
  const lance=[
    [[-1,...guard],
     [-.65,-.46,-.92,.09,-.12,.232,-.17,-.112, -.59,1.29,-.52,.54,.355,1.02,.94,0,0],
     [-.28,-.28,-.78,.21,-.11,.33,-.037,-.089, -.56,1.13,-.53,.31,.073,.87,.98,0,0],
     [0,.116,-.21,.445,-.084,.24,.41,.034, -.117,1.415,.618,.02,-.015,.44,.575,0,0],
     [.058,.24,-.10,.5,-.05,.252,.464,.056, -.07,1.42,.75,-.026,.028,.32,.54,0,0],
     [.195,.18,-.17,.35,.03,.216,.26,.069, -.23,1.49,.446,-.014,.122,.26,.69,0,0],
     [.38,-.21,-.62,.16,.13,.183,-.04,.032, -.52,1.31,-.21,.22,.17,-.24,.89,0,0],
     [.69,-.24,-.57,.08,.07,.14,.012,.042, -.49,1.58,-.09,.37,.43,-.06,.84,0,0],
     [1,...lifted]],
    [[-1,...lifted],
     [-.64,-.38,-.85,.025,.11,.178,-.155,-.06, -.6,2.08,-.35,.52,.31,-.29,.92,0,0],
     [-.29,-.3,-.74,.138,.105,.225,-.023,-.046, -.62,1.96,-.34,.32,-.102,-.42,.93,0,0],
     [0,.084,-.155,.346,-.082,.204,.378,.02, -.081,1.64,.605,.02,-.014,-.66,.59,0,0],
     [.061,.19,-.091,.47,-.16,.272,.412,-.028, -.076,1.37,.75,-.057,-.227,-.97,.54,0,0],
     [.186,.09,-.35,.34,-.09,.293,.18,-.037, -.31,1.196,.237,-.082,-.171,-.71,.71,0,0],
     [.465,-.235,-.64,.153,-.09,.155,-.07,-.069, -.44,1.29,-.26,.35,.105,.62,.876,0,0],
     [1,...guard]]
  ];
  // An open wrist and a crossing return share their end poses. The jewel
  // passes forward through the centre on both releases.
  // Hold the focus above shoulder level while the free palm leads. The
  // return rises from the opposite hip and opens the chest on release.
  const open=[-.09,-.35,.041,-.045,.066,0,-.02, -.68,1.79,.31,-.85,.93,.31, .28,1.89,.73];
  const across=[.18,.49,.11,.063,.105,.035,.043, .39,1.56,.63,1.08,.15,-.13,.62,1.74,.46];
  const wand=[
    [[-1,...open],
     [-.65,-.22,-.63,-.043,-.104,.07,-.063,-.065, -.91,2.12,.04,-1.36,1.02,.49, .14,1.93,.82],
     [-.34,-.23,-.67,-.068,-.12,.082,-.091,-.066, -.96,2.21,.11,-1.57,1.08,.56, .105,1.99,.85],
     [-.15,-.06,-.39,.072,-.087,.083,.013,-.029, -.73,2.11,.68,-.95,.68,.41, .328,1.83,.69],
     [0,.12,.33,.167,.033,.101,.135,.015, -.136,1.82,1.21,.052,.096,.225, .66,1.68,-.06],
     [.096,.28,.81,.218,.083,.133,.139,.075, .43,1.51,.81,1.18,-.226,-.27, .71,1.65,-.19],
     [.214,.255,.745,.15,.05,.108,.068,.047, .48,1.41,.63,1.56,-.17,-.42, .73,1.74,.11],
     [.55,.162,.47,.073,.015,.074,.017,.027, .30,1.63,.674,.93,.29,-.20, .56,1.71,.39],
     [1,...across]],
    [[-1,...across],
     [-.66,.25,.78,.16,.09,.131,-.06,.049, .42,1.46,.48,1.46,.35,-.58,.65,1.91,.41],
     [-.32,.26,.82,.176,.094,.15,-.052,.044, .51,1.37,.48,1.68,.24,-.65,.72,2.04,.44],
     [-.14,.163,.57,.136,.051,.13,.042,.022, .31,1.52,.94,1.07,.094,-.54,.78,1.93,.35],
     [0,-.035,.13,.105,-.053,.096,.095,-.024, -.157,1.71,1.17,.052,.218,-.28,.83,1.72,.061],
     [.107,-.20,-.493,.021,-.132,.063,.071,-.047, -.80,2.10,.62,-1.16,.79,.225,.24,1.61,.60],
     [.24,-.25,-.692,-.042,-.08,.045,.027,-.058, -.90,2.29,.23,-1.46,1.11,.39,.08,1.68,.66],
     [.59,-.12,-.333,.044,-.038,.074,-.01,-.03, -.64,1.72,.42,-.89,.82,.26, .31,1.87,.69],
     [1,...open]]
  ];
  // Shape-preserving cubic keys. Keep direction changes sharp at the
  // contact boundary so no overshoot sneaks into the planted pose.
  function sample(keys,t,out){
    let j=1;
    while(j<keys.length-1&&keys[j][0]<t)j++;
    const a=keys[j-1],b=keys[j],p=keys[j-2]||a,q=keys[j+1]||b;
    const dt=b[0]-a[0],u=Math.max(0,Math.min(1,(t-a[0])/dt)),v=1-u;
    for(let k=1;k<a.length;k++){
      const d=b[k]-a[k],l=a[k]-p[k],r=q[k]-b[k];
      const sa=l*d>0?Math.sign(d)*Math.min(2*Math.abs(d),Math.abs((b[k]-p[k])*dt/(b[0]-p[0]))):0;
      const sb=r*d>0?Math.sign(d)*Math.min(2*Math.abs(d),Math.abs((q[k]-a[k])*dt/(q[0]-a[0]))):0;
      out[k-1]=a[k]+u*u*(1+2*v)*d+u*v*(v*sa-u*sb);
    }
    return out;
  }
  const track=(id,side,t,out)=>sample((id==="spear"?lance:id==="wand"?wand:cuts)[side<0?1:0],t,out);
  track.sample=sample;
  return track;
})();

// Cast keys are seconds after release. The first row doubles as the held
// aim. Angles drive the pelvis and shoulders, followed by the two IK goals.
// The same keys work on a running lower body and on a planted stance.
const TideCasting=[
  // S01: one high gather, a step through the throw, then a cross-body catch.
  [[0, -.32,-.81,-.115,-.18,.153,-.052, -.52,2.49,-.27, .07,1.87,.89],
   [.063, .085,.26,.13,-.085,.167,.173, -.41,2.37,.77, .54,1.66,.41],
   [.117, .38,.85,.39,.073,.228,.325, .13,1.59,1.38, .62,1.32,-.27],
   [.202, .39,1.03,.432,.15,.254,.318, .45,1.07,.72, .52,1.46,-.37],
   [.421, .02,.19,.126,.025,.084,.045, -.39,1.52,.33, .38,1.44,.13]],
  // S02: two hands bracket the ice point, the left peels away on release.
  [[0,-.19,-.39,.074,-.09,.215,-.066, -.29,1.86,.19, -.065,1.95,.71],
   [.078,.236,.495,.239,-.064,.174,.321, -.01,1.86,1.38, .63,1.68,-.32],
   [.163,.204,.371,.221,-.053,.153,.237, -.081,1.85,1.18, .68,1.67,-.15],
   [.355,0,.07,.085,0,.063,.02, -.476,1.71,.34, .44,1.43,.174]],
  // S03: level, sweeping release across the body.
  [[0,-.41,-.94,.175,-.175,.244,-.124,-1.037,1.56,-.067,.074,1.94,.69],
   [.069,.085,.26,.272,-.103,.228,.15,-.26,1.75,1.19,.67,1.71,.225],
   [.151,.506,1.183,.221,.17,.171,.193,.755,1.99,.64,.36,1.42,-.6],
   [.23,.409,.99,.167,.14,.115,.13,.68,1.91,.36,.34,1.57,-.37],
   [.426,.03,.174,.153,.04,.085,.056,-.316,1.37,.35,.465,1.72,.29]],
  // S04: crossed wrists open out from a low brace.
  [[0,-.028,.038,.24,.015,.287,-.06,.15,1.62,.666,-.161,1.87,.627],
   [.082,.014,-.055,-.15,-.022,.144,.01,-.985,2.09,.24,.985,2.09,.24],
   [.191,-.04,-.08,-.188,0,.081,.044,-.901,2.279,.16,.967,2.21,.115],
   [.397,0,-.021,.062,0,.108,0,-.578,1.49,.301,.58,1.47,.338]],
  // S05: a broad, counter-rotating pull towards the sternum.
  [[0,-.226,-.53,.28,-.094,.267,.15,-.955,1.307,.596,.472,2.298,.564],
   [.113,.12,.27,.31,.037,.234,.187,-.066,1.378,1.063,.234,2.193,.926],
   [.218,.225,.58,-.144,.12,.118,-.131,.109,2.149,.341,.15,1.412,.374],
   [.309,.066,.23,-.144,.046,.166,-.069,-.251,2.078,.364,.401,1.363,.383],
   [.45,-.018,.043,.077,0,.08,.014,-.5,1.562,.264,.454,1.444,.231]],
  // S06: lift a low wave on both palms and fan it out.
  [[0,-.124,-.308,.425,.08,.365,-.079,-.492,.874,.305,.158,1.045,.47],
   [.088,.011,.194,.241,0,.21,.266,-.165,1.45,1.14,.166,1.45,1.14],
   [.184,.13,.239,-.065,-.043,.098,.136,-.93,2.113,.663,.989,2.014,.49],
   [.377,.015,.042,.073,0,.076,.022,-.61,1.573,.33,.666,1.507,.317]],
  // S07: heave overhead, drive both hands low, stay with the landing.
  [[0,-.16,-.22,-.236,-.074,.089,-.078,-.288,2.752,.016,.127,2.708,.072],
   [.126,-.025,.064,.21,.051,.221,.096,-.263,2.114,.9,.133,2.078,.936],
   [.222,.198,.35,.633,.095,.41,.31,-.184,.645,.976,.016,.757,.984],
   [.307,.189,.282,.572,.121,.379,.27,-.23,.706,.85,.202,.797,.89],
   [.504,-.02,.031,.113,.027,.113,.035,-.392,1.39,.34,.426,1.52,.39]],
  // S08: open skyward, lead with the high hand, then pull down in two beats.
  [[0,.123,.255,-.055,.101,.194,-.066,-.82,2.027,.4,.956,1.714,.183],
   [.103,-.156,-.42,-.199,-.147,.064,-.06,-.513,2.778,.027,.616,2.343,.486],
   [.227,.181,.474,.05,.11,.135,.105,.047,1.924,.931,.749,2.613,.037],
   [.363,-.16,-.39,.292,-.078,.243,.261,-.649,1.613,-.24,-.053,1.428,1.185],
   [.562,-.055,-.088,.094,0,.091,.052,-.429,1.53,.31,.487,1.667,.384]]
];

async function makeArmament(T,model,actor,decode){
  const bone=k=>model.getObjectByName(k),hand=bone("handR");
  const mount=await makeTideRelics(T,hand,decode);
  // Mesh-local centre of the crystal, shared by the ribbon and the projectile.
  const crystal=new T.Vector3(-.011,.828,0);
  const equipment=Object.fromEntries(mount.children.map(o=>[o.name.slice(5),o]));
  const V=(...a)=>new T.Vector3(...a),Q=()=>new T.Quaternion();
  const {sin,cos,PI,max,min,abs,atan2}=Math;
  const clamp=(x,a,b)=>max(a,min(b,x));
  const ease=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
  const mix=(a,b,w)=>a+(b-a)*w;
  const pelvis=bone("pelvis"),spine=bone("spine"),chest=bone("chest"),head=bone("neck");
  const right=bone("upper_armR"),fore=bone("forearmR"),left=bone("upper_armL"),off=bone("forearmL");
  const collar=bone("clavicleR"),collarL=bone("clavicleL");
  const up=V(0,1,0),axis=V(),q=Q(),parent=Q(),dir=V(),to=V(),euler=new T.Euler();
  const base=Q(),inv=Q(),work=V(),tmp=Q(),mat=new T.Matrix4();
  const data=new Float32Array(16);
  const stance=["L","R"].map((s,i)=>({
    sign:i?-1:1,a:bone("thigh"+s),b:bone("shin"+s),foot:bone("foot"+s),
    toe:V(),orientation:Q(),cloth:bone("coat_front"+s),tail:bone("coat_back"+s)
  }));
  const fromWorld=new T.Matrix4();
  function local(o,result){return o.getWorldPosition(result).applyMatrix4(fromWorld);}
  // All joint goals are in character coordinates. Keep the original twist
  // about a bone's long axis so forearms, shins and cuffs follow the bend.
  function direct(b,x,y,z,w){
    b.getWorldQuaternion(base);
    axis.copy(up).applyQuaternion(base);
    to.set(x,y,z).normalize().applyQuaternion(actor.quaternion);
    q.setFromUnitVectors(axis,to).multiply(base);
    b.parent.getWorldQuaternion(parent);
    b.quaternion.slerp(q.premultiply(parent.invert()),w);
  }
  function twist(b,yaw,bend=0,roll=0){
    b.parent.getWorldQuaternion(parent);
    inv.copy(actor.quaternion).invert().multiply(parent);
    q.setFromEuler(euler.set(bend,yaw,roll,"YXZ"));
    b.quaternion.premultiply(q.multiply(inv).premultiply(inv.invert()));
  }
  const start=V(),ray=V(),bendAxis=V(),joint=V(),end=V();
  function solve(a,b,c,goal,pole,w=1){
    local(a,start);
    const ab=local(b,joint).distanceTo(start),bc=local(c,end).distanceTo(joint);
    ray.subVectors(goal,start);
    const d=clamp(ray.length(),abs(ab-bc)+.001,ab+bc-.006);
    ray.normalize();
    const h=(ab*ab-bc*bc+d*d)/(2*d);
    bendAxis.copy(pole).addScaledVector(ray,-pole.dot(ray)).normalize();
    joint.copy(ray).multiplyScalar(h).addScaledVector(bendAxis,Math.sqrt(max(0,ab*ab-h*h)));
    end.copy(ray).multiplyScalar(d).sub(joint);
    direct(a,joint.x,joint.y,joint.z,w);
    direct(b,end.x,end.y,end.z,w);
  }
  const wrist=V(),other=V(),pole=V(),rootOffset=V(),anchor=V(),goal=V();
  function plant(hip,pitch,roll,sink,advance,shift,post,w,stamp,forwardLeft=false){
    if(w<.001)return;
    for(const leg of stance){
      local(leg.foot,leg.toe);
      leg.foot.getWorldQuaternion(leg.orientation);
    }
    // Offset the pelvis only. The game collider and movement track stay put.
    const scale=pelvis.parent.getWorldScale(work).y/actor.getWorldScale(goal).y;
    rootOffset.set(shift,-sink,advance).multiplyScalar(w/scale);
    pelvis.parent.getWorldQuaternion(tmp).invert().multiply(actor.quaternion);
    pelvis.position.add(rootOffset.applyQuaternion(tmp));
    twist(pelvis,hip*w,pitch*.31*w,roll*.29*w);
    for(const leg of stance){
      const {sign,a,b,foot,toe,orientation,cloth,tail}=leg,lead=forwardLeft?sign>0:sign<0;
      const lift=lead?stamp*.094:.045*ease(advance/.35);
      goal.set(sign*(lead?.338:.316),.165+lift,lead?(forwardLeft?.592:.447):-.287).lerp(toe,1-w);
      solve(a,b,foot,goal,pole.set(.36*sign,-.08,1));
      foot.parent.getWorldQuaternion(parent);
      foot.quaternion.copy(parent.invert().multiply(orientation));
      twist(foot,(lead?-.07:.38)*w,(lead?-.14*stamp:.23*ease(advance/.35))*w);
      // Front panels clear the forward knee. Back panels trail the hips.
      twist(cloth,-hip*.63*w,-(lead?.19+sink*.64:.056+sink*.27)*w,.051*sign*w);
      twist(tail,(-hip*.68+.12*sin(post*8))*w,(.091+advance*.29)*w,-sign*.063*w);
    }
  }
  const support=bone("handL");
  const nearShoulder=V(),farShoulder=V(),farReach=V();
  function twoHands(delta,gap){
    // Solve for a common anchor in the intersection of the two reachable
    // volumes. One error correction here moves both palms together.
    local(right,nearShoulder);
    local(left,farShoulder);
    const radius=.718,offset=.104;
    const span=gap+offset;
    farReach.copy(farShoulder).addScaledVector(dir,-span);
    for(let j=0;j<5;j++){
      for(const origin of [farReach,nearShoulder]){
        work.subVectors(wrist,origin);
        const length=work.length();
        if(length>radius)wrist.copy(origin).addScaledVector(work,radius/length);
      }
    }
    solve(right,fore,hand,wrist,pole.set(-.92,-.59,-.83).applyAxisAngle(up,delta));
    direct(hand,dir.x,dir.y-.09,dir.z,1);
    local(mount,anchor);
    const axisDistance=other.subVectors(farShoulder,anchor).dot(dir);
    const room=Math.sqrt(max(0,radius*radius-other.lengthSq()+axisDistance*axisDistance));
    const space=clamp(gap,axisDistance-room,axisDistance+room);
    other.copy(anchor).addScaledVector(dir,space);
    other.y-=.022;
    solve(left,off,support,other,pole.set(.82,-.91,-.42).applyAxisAngle(up,delta));
    direct(support,dir.x,dir.y+.18,dir.z,.97);
  }
  function castPose(s,aimed,cast,phase,run){
    const i=aimed?s.aim.i:cast.spell,keys=TideCasting[i];
    const held=aimed?s.time-s.aim.since:cast.held;
    const age=aimed?0:phase,duration=keys.at(-1)[0];
    const w=ease((held+age)/.052)*ease((duration-age)/(.42*duration));
    if(!w)return;
    const [hip,turn,bow,lean,sink,step,rx,ry,rz,lx,ly,lz]=TidePoses.sample(keys,age,data);
    actor.updateWorldMatrix(true,false);fromWorld.copy(actor.matrixWorld).invert();
    const feet=(1-run)*w;
    const target=aimed?atan2(s.aim.x-s.player.x,s.aim.z-s.player.z):cast.yaw;
    const offset=i===3?0:clamp(atan2(sin(target-actor.rotation.y),cos(target-actor.rotation.y)),-1.18,1.18);
    const twistY=(turn+offset)*w-hip*feet;
    const fold=bow*(w-.31*feet);
    plant(hip,bow,lean,sink,step,turn*.076,age,feet,aimed?0:sin(PI*ease(age/.089)),i===1||i===6);
    twist(spine,twistY*.43,fold*.61,lean*w*.43);
    twist(chest,twistY*.57,fold*.39,lean*w*.57);
    twist(head,(-.77*turn-.24*offset)*w,-bow*w*.65,-lean*.74*w);
    twist(collar,w*.082,w*(ry-1.65)*.22);
    twist(collarL,-w*.082,w*(ly-1.65)*.22);
    const high=ry>2.29;
    wrist.set(rx,ry,rz).applyAxisAngle(up,offset);
    other.set(lx,ly,lz).applyAxisAngle(up,offset);
    solve(right,fore,hand,wrist,pole.set(-.99,high?.12:-.88,-.68).applyAxisAngle(up,offset),w);
    solve(left,off,support,other,pole.set(.99,ly>2.29?.18:-.81,-.66).applyAxisAngle(up,offset),w);
    direct(hand,rx*.46+sin(offset),clamp(ry-1.6,-.87,.96),rz+.21,.75*w);
    direct(support,lx*.46+sin(offset),clamp(ly-1.61,-.87,.96),lz+.21,.75*w);
    if(aimed){
      local(hand,work);
      if(i===3||i===4||i===5||i===6)work.lerp(local(support,other),.5);
      s.aim.hand=work.applyMatrix4(actor.matrixWorld).toArray();
    }else if(i===0&&cast.cue&&!cast.cue.hand&&phase>=.06){
      cast.cue.hand=hand.getWorldPosition(work).toArray();
    }
  }
  // The simulation supplies horizontal movement. Rotate the articulated
  // pose about its hips and fit the lowest contact back onto the terrain.
  const pivot=model.parent,hipPoint=V(),tuckPoint=V(),touchPoint=V();
  const contacts=[[pelvis,.164],[spine,.192],[chest,.214],[bone("head"),.226],
    [right,.155],[left,.155],[off,.12],[fore,.12],[support,.113,.121],[hand,.113,.121]];
  for(const leg of stance){
    contacts.push([leg.b,.141],[leg.foot,.15],[leg.foot,.078,.301]);
    leg.panel=leg.cloth.scale.y;leg.back=leg.tail.scale.y;
  }
  const tumbleKeys=[
    // time, turns, tuck, side tilt, left foot y/z, right foot y/z, reach
    [0,0,0,0, -1.19,.08, -1.18,-.1,0],
    [.034,.023,.25,-.063,-.94,.22,-1.035,-.31,.79],
    [.079,.19,.74,-.284,-.715,.285,-.765,-.556,1],
    [.123,.383,1,-.323,-.539,.207,-.492,-.233,.21],
    [.163,.561,1,-.255,-.475,.031,-.565,.042,0],
    [.198,.73,.955,-.197,-.456,-.127,-.61,.32,.31],
    [.223,.817,.84,-.163,-.628,-.177,-.55,.257,.47],
    [.25,.916,.673,-.12,-.733,.136,-.41,-.174,.67],
    [.274,.974,.544,-.084,-.753,.36,-.59,-.36,.6],
    [.311,1,.34,-.047,-.923,.438,-.876,-.414,.42],
    [.39,1,0,0,-1.19,-.05,-1.19,.02,0]
  ];
  function tumble(age,w){
    const [turns,tuck,bank,ly,lz,ry,rz,reach]=TidePoses.sample(tumbleKeys,age,data);
    actor.updateWorldMatrix(true,false);fromWorld.copy(actor.matrixWorld).invert();
    local(pelvis,hipPoint);
    const angle=turns*2*PI;
    twist(pelvis,bank*.44,tuck*.18,bank*.28);
    twist(spine,bank*.31,.68*tuck);
    twist(chest,-bank*.45,.6*tuck);
    twist(head,.36*tuck,.61*tuck,-.23*tuck);
    for(const leg of stance){
      const {sign,a,b,foot,cloth,tail}=leg;
      goal.set(.224*sign,sign>0?ly:ry,sign>0?lz:rz).add(hipPoint);
      solve(a,b,foot,goal,pole.set(sign*.185,.14,1),w);
      const flex=sin(angle);
      direct(foot,.032*sign,-.275+.56*flex-.49*tuck,.89-.47*tuck,w*.92);
      // Tuck the coat with the legs instead of letting its hem pole-vault.
      cloth.scale.y=leg.panel*(1-.326*tuck);
      tail.scale.y=leg.back*(1-.295*tuck);
      twist(cloth,sign*.064*tuck,-.93*tuck,sign*.093*tuck);
      twist(tail,sign*bank*.37,-.53*tuck,-.086*sign*tuck);
    }
    const landing=ease((age-.181)/.087);
    wrist.set(-.353,.11-.54*reach,.426+.524*reach).add(hipPoint);
    other.set(.36,.179-.27*reach,.37+.351*reach).add(hipPoint);
    wrist.z-=.58*landing;other.z+=.18*landing;
    solve(right,fore,hand,wrist,pole.set(-1,-.61,.62),w);
    solve(left,off,support,other,pole.set(.93,-.27,.78),w);
    direct(hand,.41,-.61,.44,.76*w);
    direct(support,-.51,-.54,.28,.76*w);
    curve.setFromEuler(euler.set(angle,bank*.44,bank,"YXZ"));
    let height=-Infinity;
    for(const [joint,radius,offset] of contacts){
      const pt=local(joint,touchPoint).sub(hipPoint);
      if(offset){
        joint.getWorldQuaternion(parent);
        axis.copy(up).applyQuaternion(parent).applyQuaternion(inv.copy(actor.quaternion).invert());
        pt.addScaledVector(axis,offset);
      }
      pt.applyQuaternion(curve);
      height=max(height,radius-pt.y);
    }
    pivot.quaternion.copy(curve);
    tuckPoint.copy(hipPoint).applyQuaternion(curve);
    pivot.position.set(hipPoint.x+bank*.38,mix(hipPoint.y,height,w),hipPoint.z+.13*sin(angle))
      .sub(tuckPoint);
  }
  const bladeSide=V(),bladeNormal=V(),p1=V(),p2=V(),curve=Q();
  function update(s,roll,run=0,elevation=0){
    const p=s.player,t=s.time,id=s.weapon||"blade",a=p.swing,cast=p.gesture;
    const phase=cast?.spell!=null?t-cast.at:99;
    for(const leg of stance){leg.cloth.scale.y=leg.panel;leg.tail.scale.y=leg.back;}
    const rollAge=p.evade?(t-p.evade.at)*.26/(p.evade.rollTime??.26):1;
    if(rollAge<.39&&roll>.001){
      tumble(rollAge,roll);
      if(rollAge<.29){mount.visible=false;return;}
    }
    const aimed=s.aim&&!s.aim.cancel;
    const casting=aimed||(!a&&phase<(TideCasting[cast?.spell]?.at(-1)[0]||0));
    const lance=id==="spear",wand=id==="wand";
    const active=a&&a.weapon===id&&!casting&&t-a.at<a.period+.22&&roll<.998;
    // Keep the blade ahead of the grip, tip up on both sides of a turn.
    let yaw=lance?.37:wand?-.52:-.21;
    let tilt=lance?.35:wand?1.07-.21*run:.78-.07*run;
    let bank=lance?.75:wand?.105:-1.24;
    let strength=0,beat=-2;
    const readySpear=lance&&!casting&&roll<.998;
    if(readySpear){
      actor.updateWorldMatrix(true,false);fromWorld.copy(actor.matrixWorld).invert();
    }
    if(active){
      const dt=t-a.at,span=max(.021,a.delay);
      const released=a.impactAt!=null;
      const post=released?max(0,t-a.impactAt):0;
      const length=max(.025,a.period-span);
      beat=released?post/length:clamp(dt/span-1,-1,0);
      if(wand&&a.pulse&&!a.pulse.origin)beat=0;
      const enter=a.chain?1:ease(dt/(span*.56));
      const exit=(a.to?.dead||a.connected===false)?min(a.period,.388):a.period+.015;
      strength=enter*(1-ease((dt-exit)/.195))*(1-roll);
      actor.updateWorldMatrix(true,false);
      fromWorld.copy(actor.matrixWorld).invert();
      const turn=atan2(sin(a.yaw-actor.rotation.y),cos(a.yaw-actor.rotation.y));
      const delta=clamp(turn,-1.76,1.76);
      const [hip,shoulders,pitch,lean,sink,advance,shift,x,y,z,az,el,bankKey,ox,oy,oz]=TidePoses(id,a.side,beat,data);
      const brace=strength*(1-run);
      const hit=beat<0?ease(1+beat/(lance?.32:.43)):1-ease(beat/(lance?.27:.106));
      const height=clamp((a.height??1.1)+elevation,.44,2.36);
      const depth=clamp(a.distance??2.65,.76,lance?5.2:3.2);
      const low=wand?0:clamp(1.28-height,-.75,.8)*hit;
      const stamp=a.chain?0:(wand?.22:1)*sin(PI*ease((dt/span)/.88));
      const bodyPitch=pitch+.175*low;
      plant(hip,bodyPitch,lean,sink+.118*low,advance,shift,beat,brace,stamp,lance);
      const twistY=(shoulders+delta)*strength-hip*brace;
      const fold=bodyPitch*(strength-.31*brace);
      twist(spine,twistY*.44,fold*.56,lean*(strength*.59-.29*brace));
      twist(chest,twistY*.56,fold*.44,lean*strength*.41);
      twist(head,(-shoulders*.81-.16*delta)*strength,(-.63*bodyPitch+.107*low)*strength,-lean*.54*strength);
      twist(collar,hit*.16*strength,0,-.11*strength);
      twist(collarL,-hit*.15*strength);
      const pull=wand?0:hit*clamp((lance?1.63:2.08)-depth,0,.69);
      wrist.set(x-.32*pull,y-low*.57-.21*pull,z-pull).applyAxisAngle(up,delta);
      if(lance)wrist.lerp(goal.set(-.44,1.44,-.03),1-strength);
      else solve(right,fore,hand,wrist,pole.set(-.82,-.84,-.48).applyAxisAngle(up,delta),strength);
      const palm=lance?wrist:local(hand,work);
      const axial=atan2(-palm.x*cos(delta)+palm.z*sin(delta),max(.45,depth-.24-palm.x*sin(delta)-palm.z*cos(delta)));
      const edgeBias=lance||wand?0:-a.side*clamp((3.4-depth)*.345,.048,.522);
      const aim=delta+clamp(axial,-.49,.62)+(lance?0:.064)+edgeBias;
      const inclination=atan2(height-palm.y,max(.41,depth-.22-palm.x*sin(delta)-palm.z*cos(delta)));
      // Pull the motion towards the actual target only around contact. The
      // rest of each arc is authored, including the crossed low return.
      const yRot=delta+az+(wand?0:hit)*(aim-delta-(lance?.03:a.side>0?.04:.08));
      const xRot=el+(wand?0:hit)*(clamp(inclination,-.95,.62)-(lance?0:a.side>0?-.26:-.18));
      yaw=mix(yaw,yRot,strength);tilt=mix(tilt,xRot,strength);bank=mix(bank,bankKey,strength);
      dir.set(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt));
      if(lance)twoHands(delta,mix(.84,ox,strength));
      else{
        direct(hand,dir.x,-.31+dir.y,dir.z,.84*strength);
        other.set(ox,oy,oz).applyAxisAngle(up,delta*.72);
        solve(left,off,support,other,pole.set(.94,-1,-.62).applyAxisAngle(up,delta),strength);
      }
    }else if(wand&&!casting&&run<.999){
      actor.updateWorldMatrix(true,false);fromWorld.copy(actor.matrixWorld).invert();
      const w=1-run;
      twist(chest,-.14*w,.018*w,-.027*w);
      solve(right,fore,hand,wrist.set(-.68,1.46+.022*sin(t*2.3),.39),pole.set(-.96,-.61,-.31),w);
      direct(hand,-.38,.79,.39,.87*w);
      solve(left,off,support,other.set(.49,1.31,.49),pole.set(.96,-.83,-.42),w*.77);
    }else if(readySpear){
      dir.set(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt));
      wrist.set(-.44,1.44,-.03);
      twoHands(0,.84);
    }else if(casting){
      castPose(s,aimed,cast,phase,run);
    }
    mount.visible=roll<.6&&!casting;
    for(const gear of mount.children)gear.visible=gear.name==="gear_"+id;
    if(!mount.visible)return;
    dir.set(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt));
    bladeSide.set(cos(yaw),0,-sin(yaw)).applyAxisAngle(dir,bank);
    bladeNormal.crossVectors(bladeSide,dir);
    curve.setFromRotationMatrix(mat.makeBasis(bladeSide,dir,bladeNormal));
    hand.getWorldQuaternion(inv);
    mount.quaternion.copy(inv.invert()).multiply(actor.quaternion).multiply(curve);
    if(active&&wand&&a.pending&&a.gather){
      equipment.wand.updateWorldMatrix(true,false);
      a.gather.origin=p2.copy(crystal).applyMatrix4(equipment.wand.matrixWorld).toArray();
    }
    if(active&&wand&&a.pulse&&!a.pulse.origin){
      equipment.wand.updateWorldMatrix(true,false);
      a.pulse.origin=p2.copy(crystal).applyMatrix4(equipment.wand.matrixWorld).toArray();
    }
    if(active&&a.trail&&strength>.35&&beat>=-.53&&beat<.19&&a.trail.at(-1)?.t!==t){
      // Sample the rendered tip, in world space, only once per animation tick.
      // A frozen GM or hitstop frame contributes no duplicate point.
      mount.updateWorldMatrix(true,true);
      const bladeTransform=equipment[id].matrixWorld;
      p1.set(0,lance?.12:.37,0).applyMatrix4(bladeTransform);
      if(wand)p2.copy(crystal);
      else p2.fromArray(equipment[id].userData.tip);
      p2.applyMatrix4(bladeTransform);
      const trail=a.trail;
      trail.push({t,base:p1.toArray(),tip:p2.toArray()});
      if(trail.length>40)trail.shift();
    }
  }
  return update;
}
