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
  // N01 Cast from beside the ear. The palm leads the
  // shoulder at departure, then falls across the body under its momentum.
  [[0,-.227,-.566,-.074,-.113,.173,-.082,-.654,2.168,.298,.184,1.768,.617],
   [.028,.043,-.018,.107,-.072,.193,.094,-.469,2.189,.789,.434,1.696,.402],
   [.06,.262,.582,.234,-.023,.226,.283,-.215,1.962,1.242,.643,1.482,-.014],
   [.114,.423,.913,.364,.064,.249,.403,.102,1.595,1.46,.691,1.365,-.336],
   [.19,.461,1.031,.387,.117,.244,.358,.388,1.266,.934,.59,1.379,-.402],
   [.264,.411,.973,.313,.131,.223,.239,.357,1.221,.72,.533,1.455,-.268],
   [.423,.257,.586,.187,.086,.167,.123,-.089,1.273,.479,.517,1.518,.015],
   [.618,.115,.217,.065,-.022,.095,.032,-.472,1.355,.331,.377,1.556,.338]],
  // S02: two hands bracket the ice point, the left peels away on release.
  [[0,-.19,-.39,.074,-.09,.215,-.066, -.29,1.86,.19, -.065,1.95,.71],
   [.078,.236,.495,.239,-.064,.174,.321, -.01,1.86,1.38, .63,1.68,-.32],
   [.163,.204,.371,.221,-.053,.153,.237, -.081,1.85,1.18, .68,1.67,-.15],
   [.355,0,.07,.085,0,.063,.02, -.476,1.71,.34, .44,1.43,.174]],
  // N02 A wide level sweep. Extend before the sternum turns, carry the
  // arm round rather than cutting through the opposite shoulder.
  [[0,-.321,-.772,.152,-.138,.225,-.095,-1.028,1.413,.215,.138,1.883,.65],
   [.044,-.128,-.517,.198,-.122,.229,-.018,-.911,1.581,.661,.388,1.813,.458],
   [.104,.219,.399,.283,-.016,.241,.235,-.171,1.696,1.391,.682,1.585,-.054],
   [.173,.44,1.124,.257,.127,.199,.292,.68,1.909,.975,.463,1.381,-.463],
   [.25,.429,1.206,.187,.15,.148,.22,.839,2.033,.539,.302,1.448,-.574],
   [.322,.361,.996,.146,.121,.131,.15,.661,1.964,.511,.361,1.497,-.362],
   [.495,.204,.551,.105,.071,.099,.067,-.051,1.522,.615,.447,1.491,.069],
   [.69,.124,.242,.056,-.012,.097,.038,-.47,1.363,.319,.342,1.526,.34]],
  // N03 Counter-brace. Uncross, drive the heels down and brace the wall
  // at uneven heights. Keep the hands forward of the shoulders.
  [[0,-.124,-.245,.219,-.046,.263,-.057,.123,1.485,.672,-.109,1.896,.591],
   [.035,-.118,-.186,.279,-.052,.324,-.031,-.244,1.484,.857,.251,1.899,.787],
   [.089,-.091,-.177,.131,-.059,.289,.112,-.992,1.636,.611,.984,2.023,.562],
   [.182,-.067,-.158,.051,-.053,.269,.167,-1.04,1.751,.599,1.013,2.064,.64],
   [.282,-.039,-.099,.12,-.043,.298,.093,-.953,1.666,.63,.92,1.91,.694],
   [.412,-.035,-.126,.127,-.048,.247,.075,-.873,1.655,.584,.914,1.899,.614],
   [.69,.13,.241,.069,-.016,.107,.045,-.499,1.34,.341,.411,1.573,.309]],
  // N05 Two hands wind the vortex on opposite sides of its axis. Pull
  // back against the weight, then let the elbows settle.
  [[0,-.215,-.487,.241,-.118,.26,.103,-.927,1.237,.58,.385,2.194,.601],
   [.075,-.136,-.244,.323,-.021,.284,.235,-.595,1.103,.941,.454,2.168,.844],
   [.143,.132,.359,.286,.066,.244,.295,-.107,1.362,1.321,.379,2.045,.947],
   [.226,.327,.795,.129,.131,.173,.164,.416,1.804,.841,.41,1.255,.531],
   [.305,.342,.877,-.074,.145,.131,-.041,.107,2.172,.491,.671,1.172,.19],
   [.422,.254,.66,-.116,.093,.109,-.088,-.173,2.111,.374,.612,1.298,.187],
   [.542,.165,.375,.028,-.035,.133,.013,-.422,1.748,.251,.415,1.412,.242],
   [.749,.116,.26,.071,-.03,.102,.039,-.454,1.349,.314,.386,1.576,.342]],
  // N04 A low scoop into a travelling wave. The near palm presents the
  // wave while the other continues out sideways.
  [[0,-.158,-.321,.387,-.089,.355,-.092,-.535,.992,.341,.196,1.167,.473],
   [.071,.04,.074,.372,-.049,.307,.124,-.313,1.142,.894,.251,1.208,.963],
   [.125,.165,.382,.216,-.054,.234,.303,-.219,1.639,1.337,.365,1.448,1.047],
   [.232,.218,.507,.073,-.087,.151,.239,-.502,2.355,.984,.973,1.711,.307],
   [.335,.177,.463,.031,-.087,.122,.155,-.828,2.303,.699,1.063,1.86,.209],
   [.529,.101,.234,.083,-.045,.133,.071,-.727,1.711,.397,.779,1.586,.354],
   [.72,.097,.241,.064,-.024,.106,.031,-.471,1.352,.341,.372,1.529,.316]],
  // N06 Lift close together. Lag behind the descending hips, carry the
  // load into the ground and stay there before standing back up.
  [[0,-.184,-.357,-.074,-.083,.125,-.067,-.463,2.491,.347,.118,2.451,.371],
   [.073,-.195,-.347,-.226,-.097,.087,-.118,-.339,2.786,.113,.091,2.721,.168],
   [.157,-.128,-.223,-.202,-.053,.116,-.048,-.286,2.727,.288,.136,2.699,.316],
   [.233,.059,.169,.23,.046,.269,.146,-.26,1.981,1.113,.143,2.017,1.142],
   [.302,.266,.495,.636,.096,.463,.371,-.241,.627,1.15,.121,.671,1.071],
   [.358,.245,.482,.664,.108,.488,.374,-.26,.542,1.057,.128,.566,.969],
   [.475,.182,.368,.551,.097,.406,.285,-.33,.728,.816,.205,.809,.847],
   [.632,.138,.304,.318,.049,.262,.179,-.473,1.09,.447,.386,1.221,.53],
   [.851,.104,.264,.079,-.037,.106,.041,-.47,1.341,.336,.377,1.536,.347]],
  // N07 One hand calls the sky. The other commands the impact line.
  [[0,.131,.318,.176,.119,.227,-.081,-.818,1.754,.574,.941,1.37,.061],
   [.073,-.083,-.213,.017,-.051,.12,-.077,-.821,2.241,.442,.916,1.786,.406],
   [.129,-.214,-.548,-.183,-.182,.081,-.051,-.461,2.784,.189,.659,2.199,.591],
   [.196,-.178,-.409,-.153,-.134,.114,-.039,-.318,2.669,.457,.764,2.32,.435],
   [.295,.172,.489,.111,.129,.191,.197,-.132,1.925,1.283,.923,2.267,.133],
   [.441,.106,.358,.236,.058,.235,.26,-.142,1.577,1.294,.677,2.037,.491],
   [.554,-.24,-.563,.339,-.114,.301,.319,-.806,1.306,-.041,.132,1.391,1.448],
   [.638,-.271,-.665,.296,-.105,.269,.232,-.873,1.224,-.195,-.027,1.339,1.359],
   [.756,-.118,-.253,.197,-.073,.183,.091,-.698,1.252,.146,.116,1.518,.819],
   [.977,.115,.239,.069,-.047,.106,.024,-.458,1.368,.325,.369,1.542,.362]]
];

// All pose timing is in simulation seconds except the gather. An aimed
// cast can finish gathering on the thumb's clock even during slow motion.
const GrandeRhythm=(()=>{
  // Indices follow the animation channels shared by both campaigns.
  // Aiming can finish the gather. It never changes the combat clock.
  const n=[.091,0,.057,.061,.082,.081,.129,.106];
  const r=[0,.047,0,.058,.067,.071,.094,.121];
  function get(ric,i){return (ric?r:n)[i]||0;}
  function skill(i,g){
    return g?.cue?.sk||(typeof Rift!=="undefined"?Rift.skills[i]:null);
  }
  function launch(ric,i,sk,held=0){
    if(i===5){
      const delay=sk?.delay??(ric?.12:.13);
      return ric?Math.min(delay*.65,(sk?.interval??.135)*.79,Math.max(0,.084-held)):
        Math.min(.09,delay*.7);
    }
    if(!ric&&i===0)return Math.min(.10,(sk?.delay??.32)*.5);
    if(!ric&&i===2)return sk?.delay??.11;
    if(!ric&&i===7)return Math.min(.12,(sk?.delay??.22)*.61);
    return sk?.delay??(i===4||i===1?.10:i===2?.11:i===3?.12:i===6?ric?.2:.15:.35);
  }
  function gun(ric,i){return i===5||!ric&&(i===0||i===2||i===6||i===7);}
  function contact(ric,i){
    if(ric)return i===1?.06:i===3?.114:i===4?.071:i===6?.117:.245;
    return i===2?.104:i===3?.089:.075;
  }
  function duration(ric,cast){
    const i=cast?.spell;
    if(i==null)return 0;
    const sk=skill(i,cast);
    const start=launch(ric,i,sk,cast.poseTime??cast.held??0);
    if(i===5)return (ric?0:start)+(sk?.interval??(ric?.135:.095))*((sk?.hits??(ric?4:5))-1)+(ric?.23:.274);
    if(gun(ric,i))return start+(i===7?.516:i===6?.432:.377);
    const keys=(ric&&UnionMotion.magic[i])||TideCasting[i];
    const last=ric&&i===1?(sk?.interval??.06)*((sk?.hits??3)-1):0;
    return (keys?.at(-1)[0]||0)+start+last-contact(ric,i);
  }
  // The sword used to cover its entire extension in the last 25% of the
  // wind-up. Move the preparation earlier; still reach key 0 at contact.
  function advance(u,blade){
    const q=Math.max(0,Math.min(u,1));
    return q-1+(blade?.64:.35)*q*(1-q);
  }
  return {get,skill,launch,gun,contact,duration,advance};
})();

// The fitted right glove and revolver share a frame on the new rig.
// Solve the wrist from the gameplay bore/edge, not the other way around:
// shooting, trails and slow-motion previews sample the same final transform.
async function makeTailoredGrip(T,model,hand,decode){
  const get=name=>model.getObjectByName(name);
  const glove=get("Sidearm_Glove"),gun=get("Sidearm_TideStar");
  const home=glove.position.clone(),rest=glove.quaternion.clone(),inverse=rest.clone().invert();
  const mount=new T.Group(),wand=new T.Group();
  mount.name="SeaHunter_grip";wand.name="gear_wand";
  // Tip in the embedded barrel's space, independent of the travel LOD.
  wand.userData.tip=[.0018,.376,-.0526];
  const blade=await loadGrandeProp(T,decode,grandeProps.knibbs.find(([id])=>id==="tide-blade"));
  gun.position.set(0,0,0);gun.quaternion.identity();
  wand.add(gun);mount.add(wand,blade);hand.add(mount);
  mount.position.copy(home);mount.quaternion.copy(rest);blade.visible=false;
  const hilt=[],offHand=[];
  model.traverse(o=>{
    if(/^Scabbard_(Blade|Grip|Ferrules|Pommel|Stone|Guard)$/.test(o.name))hilt.push(o);
    if(o.name.startsWith("ANIM_hand")&&o.morphTargetInfluences)offHand.push(o);
  });
  // Align the slanted pistol handle with the sword handle, leaving the
  // fingers in their fitted curl. Allow the fist to roll around the hilt.
  const edge=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),1.20);
  const socket=new T.Vector3(.002,-.006,.004).applyQuaternion(rest).add(home);
  const up=new T.Vector3(0,1,0),roll=new T.Quaternion(),arm=new T.Vector3();
  const pistolAxis=new T.Vector3(0,.95801586,.28671521);
  function fit(){
    hand.quaternion.multiply(mount.quaternion);
    if(blade.visible){
      arm.copy(hand.position).applyQuaternion(roll.copy(hand.quaternion).invert());
      roll.setFromAxisAngle(up,Math.atan2(arm.x,arm.z));
      mount.quaternion.copy(roll).multiply(edge).multiply(inverse);
      hand.quaternion.multiply(mount.quaternion);
      mount.quaternion.invert();
      mount.position.copy(socket);
    }else{
      hand.quaternion.multiply(inverse);
      mount.position.copy(home);mount.quaternion.copy(rest);
    }
  }
  function finish(){
    const stowed=!mount.visible||!blade.visible;
    for(const mesh of hilt)mesh.visible=stowed;
  }
  function curl(amount){
    if(amount)for(const o of offHand)o.morphTargetInfluences[0]=amount;
  }
  return {mount,fit,finish,curl,pistolAxis};
}

async function makeArmament(T,model,actor,decode,ric=false){
  const bone=k=>model.getObjectByName(k),hand=bone("handR");
  const grande=typeof makeGrandeGear==="function";
  const tailored=actor.userData.wardrobe==="live-1230";
  const fitted=tailored&&grande?await makeTailoredGrip(T,model,hand,decode):null;
  if(tailored&&!grande)bone("Sidearm_TideStar").visible=false;
  const mount=fitted?.mount??(grande?await makeGrandeGear(T,hand,decode,ric):await makeTideRelics(T,hand,decode));
  const focus=new T.Vector3(-.011,.828,0);
  const equipment=Object.fromEntries(mount.children.map(o=>[o.name.slice(5),o]));
  const grip=fitted??(grande?await makeGrandeHands(T,model,hand,mount,decode,ric):null);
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
  const data=new Float32Array(16),hips=new Float32Array(12),handLag=new Float32Array(12);
  const stance=["L","R"].map((s,i)=>({
    sign:i?-1:1,a:bone("thigh"+s),b:bone("shin"+s),foot:bone("foot"+s),
    toe:V(),orientation:Q(),cloth:bone("coat_front"+s),tail:bone("coat_back"+s)
  }));
  // Sole contacts in the fitted boots' foot-bone space (shared by both LODs).
  if(fitted){
    stance[0].cap=V(.015,.255,.027);
    stance[1].cap=V(.018,.249,.002);
  }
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
  function solve(a,b,c,goal,pole,w=1,extend=0){
    local(a,start);
    const ab=local(b,joint).distanceTo(start),bc=local(c,end).distanceTo(joint);
    ray.subVectors(goal,start);
    // Keep a soft elbow through the draw. Approach the full measured reach
    // at launch without crossing the IK singularity on either skeleton.
    const d=mix(clamp(ray.length(),abs(ab-bc)+.001,ab+bc-.006),ab+bc-.00014,extend);
    ray.normalize();
    const h=(ab*ab-bc*bc+d*d)/(2*d);
    bendAxis.copy(pole).addScaledVector(ray,-pole.dot(ray)).normalize();
    joint.copy(ray).multiplyScalar(h).addScaledVector(bendAxis,Math.sqrt(max(0,ab*ab-h*h)));
    end.copy(ray).multiplyScalar(d).sub(joint);
    direct(a,joint.x,joint.y,joint.z,w);
    direct(b,end.x,end.y,end.z,w);
  }
  const wrist=V(),other=V(),pole=V(),rootOffset=V(),anchor=V(),goal=V();
  function plant(hip,pitch,roll,sink,advance,shift,post,w,stamp,forwardLeft=false,relaxed=0){
    if(w<.001)return;
    for(const leg of stance){
      local(leg.foot,leg.toe);
      leg.foot.getWorldQuaternion(leg.orientation);
      // The run clip rolls onto the toe while the ankle is still planted.
      // Preserve that pitch and lift only the low ankle during the blend.
      if(leg.cap)leg.drop=leg.toe.y-work.copy(leg.cap).applyMatrix4(leg.foot.matrixWorld).applyMatrix4(fromWorld).y;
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
      const reach=lead?(forwardLeft?.592:.447):-.287;
      goal.set(sign*((lead?.338:.316)-.053*relaxed),.165+lift-.009*relaxed,
        mix(reach,lead?.292:-.184,relaxed)).lerp(toe,1-w);
      if(leg.cap&&relaxed>0&&w<1)goal.y=max(goal.y,leg.drop-.003);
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
  // Capture the last rendered pose only when control passes between a
  // spell and a different action. Do this before binding the prop / trail.
  const joints=[];
  if(grande)model.traverse(j=>{
    if(j.isBone&&!/finger|grip|wrist|thumb/i.test(j.name))
      joints.push({j,q:j.quaternion.clone(),p:j.position.clone(),startQ:j.quaternion.clone(),startP:j.position.clone()});
  });
  let lastOwner=null,lastSpell=null,previousTime=-1,blendAt=-1,blendLength=0,crossed=false,sampleTime=0;
  function transition(s,swing,spell,roll){
    crossed=false;sampleTime=s.time;
    const reset=s.player!==lastOwner||s.time<previousTime||s.time-previousTime>.21||roll>.01;
    if(reset)blendLength=0;
    else if(lastSpell!==spell&&(lastSpell||spell)){
      for(const part of joints){part.startQ.copy(part.q);part.startP.copy(part.p);}
      const remaining=swing?.pending?swing.delay-(s.time-swing.at):null;
      const prepare=spell?(GrandeRhythm.get(ric,spell-1)||.071):.154;
      blendLength=remaining==null?prepare:clamp(remaining*.81,.019,.157);
      blendAt=s.time;
    }
    lastOwner=s.player;lastSpell=spell;previousTime=s.time;
  }
  function crossfade(){
    if(!grande||crossed||!blendLength)return;
    crossed=true;
    const f=ease((sampleTime-blendAt)/blendLength);
    if(f>=1){blendLength=0;return;}
    for(const a of joints){
      a.j.quaternion.slerp(a.startQ,1-f);a.j.position.lerp(a.startP,1-f);
    }
  }
  function castPose(s,aimed,cast,phase,run,sockets){
    const i=aimed?s.aim.i:cast.spell,keys=(ric&&UnionMotion.magic[i])||TideCasting[i];
    const held=aimed?s.aim.poseTime??s.time-s.aim.since:cast.poseTime??cast.held??0;
    const rhythm=grande?GrandeRhythm.get(ric,i):0;
    const duration=keys.at(-1)[0],elapsed=aimed?0:phase;
    const sk=grande?GrandeRhythm.skill(i,aimed?null:cast):null;
    const release=grande?GrandeRhythm.launch(ric,i,sk,held):0;
    const contact=grande?GrandeRhythm.contact(ric,i):0;
    const prep=grande?Math.min(release*.73,max(0,rhythm-held)):0;
    const post=max(0,elapsed-prep),after=elapsed-release;
    const slips=grande&&ric&&i===1,interval=sk?.interval??.06;
    const spread=slips?interval*((sk?.hits??3)-1):0;
    // Meet the timed release exactly. Holding aim removes the preparation
    // blend but does not run the attack clock ahead of the projectile.
    let age=elapsed;
    if(grande){
      age=after<0?contact*post/max(.001,release-prep):contact+max(0,after-spread);
      if(!aimed&&blendLength)blendLength=min(blendLength,release*.83);
    }
    const gather=rhythm||.052;
    const envelope=ease((held+elapsed)/gather)*ease((duration-age)/(.31*duration));
    // Blend just once, from the actual last pose. Blending the IK against
    // an unarmed idle clip as well bends the elbow twice during a tap.
    const w=rhythm?1:envelope;
    if(!w)return;
    const [,turn,bow,lean,,,rx,ry,rz,,ly]=TidePoses.sample(keys,age,data);
    // Hips lead the shoulders, and the free wrist finishes later. A light
    // wind-up dip makes the transfer readable even at the field camera.
    const anticipates=rhythm?sin(PI*clamp((held+elapsed)/gather,0,1)):0;
    const lead=rhythm?TidePoses.sample(keys,age+.017*ease(post/.063),hips):data;
    const follow=rhythm?TidePoses.sample(keys,max(0,age-(i===3||i===6?.009:.023)),handLag):data;
    actor.updateWorldMatrix(true,false);fromWorld.copy(actor.matrixWorld).invert();
    const feet=(1-run)*w;
    const target=aimed?atan2(s.aim.x-s.player.x,s.aim.z-s.player.z):cast.yaw;
    const offset=i===3?0:clamp(atan2(sin(target-actor.rotation.y),cos(target-actor.rotation.y)),-1.18,1.18);
    const twistY=(turn+offset)*w-lead[0]*feet;
    const fold=bow*(w-.31*feet);
    // Keep the existing leading foot. Reversing it during a fast cast
    // would move both ankles through each other at the release.
    const weightShift=ric?.063:.092;
    const land=i===3?0:i===6&&!ric?.214:ric&&i===7?.295:.114;
    const stamp=grande&&!ric&&i===3?(aimed?1.74:2.53*ease(1-elapsed/release)):
      aimed||!land?0:sin(PI*ease(post/land));
    plant(lead[0],bow,lean,lead[4]+.074*anticipates,lead[5]-.057*anticipates,turn*weightShift,age,feet,
      stamp,!grande&&(i===1||i===6),ease((age-duration+.216)/.216));
    twist(spine,twistY*.43,fold*.61,lean*w*.43);
    twist(chest,twistY*.57,fold*.39,lean*w*.57);
    twist(head,(-.77*turn-.24*offset)*w,-bow*w*.65,-lean*.74*w);
    twist(collar,w*.082,w*(ry-1.65)*.22);
    twist(collarL,-w*.082,w*(ly-1.65)*.22);
    wrist.set(rx,ry,rz).applyAxisAngle(up,offset);
    other.set(follow[9],follow[10],follow[11]).applyAxisAngle(up,offset);
    // Interpolate the elbow pole across high and low poses. A binary
    // threshold here used to snap it as the hand passed eye height.
    const high=ease((ry-1.86)/.79),highL=ease((follow[10]-1.86)/.79);
    const extend=(i===0||i===1)?.91*ease((age-.006)/.058)*ease((.214-age)/.088):0;
    solve(right,fore,hand,wrist,pole.set(-.99,mix(-.88,.097,high),-.68).applyAxisAngle(up,offset),w,extend);
    solve(left,off,support,other,pole.set(.99,mix(-.81,.126,highL),-.66).applyAxisAngle(up,offset),w);
    // Shape the palm with the gesture. A ward uses an upright stop while
    // the summoning gesture turns over and presses the point downward.
    const ward=i===3?envelope:0;
    const press=ric&&i===4?ease((age-.053)/.067)*envelope:0;
    if(grande&&ric&&i===4)grip.snap((.29+.62*ease((after+.018)/.036))*ease((duration-age)/.305));
    const lift=!ric&&i===5?ease((.226-age)/.163):0;
    dir.set(rx*.49,clamp(ry-1.6+ward*.64-press*.37+lift*.31,-.87,.96),rz+.21).applyAxisAngle(up,offset);
    direct(hand,dir.x,dir.y,dir.z,.83*w);
    dir.set(follow[9]*.49,clamp(follow[10]-1.61+ward*.57+lift*.42,-.87,.96),follow[11]+.21).applyAxisAngle(up,offset);
    direct(support,dir.x,dir.y,dir.z,.82*w);
    crossfade();
    if(!grande){
      if(aimed)sockets.aim.hand=hand.getWorldPosition(work).toArray();
      else if(i===0&&cast.cue&&phase>=.06)sockets.gesture.cue.hand??=hand.getWorldPosition(work).toArray();
      return;
    }
    const draw=aimed?0:clamp((elapsed-prep)/max(.001,release-prep),0,1);
    const wave=!ric&&i===2,wardBlade=ric&&i===3;
    const gear=wave||wardBlade?equipment.blade:slips?equipment.spear:null;
    const fade=ease((duration-age)/.276);
    mount.visible=!!gear;
    let shot=0;
    if(wave){
      // Broad horizontal cut, then carry the trailing edge into low guard.
      const lead=ease(draw*.93+.07);
      const through=ease(after/.154);
      const az=mix(-1.618,.037,lead)+1.807*through;
      orient(offset+mix(-.32,az,fade),mix(.58,.197-.219*lead+.168*through,fade),1.395-.23*through);
    }else if(wardBlade){
      const open=ease(draw)+.69*ease(after/.132);
      orient(offset+mix(-.228,1.064-1.39*open,fade),mix(.823,.373+.426*open,fade),-.723-.211*open);
    }else if(slips){
      shot=clamp(Math.floor((after+1e-7)/interval),0,(sk?.hits??3)-1);
      const snap=sin(PI*ease((after-shot*interval)/interval));
      orient(offset+mix(-.587,.157,ease(draw))-.51*ease(after/.126),
        mix(.971,.088,ease(draw))-.092*snap,-1.327-.171*snap);
    }
    const pivotHand=ric&&i===7?support:hand;
    // Unarmed releases come from the fingertips, not the root of the wrist.
    pivotHand.updateWorldMatrix(true,false);
    p2.set(0,ric?.109:.144,0).applyMatrix4(pivotHand.matrixWorld);
    if(gear){
      gear.updateWorldMatrix(true,false);
      const socket=slips?gear.children[clamp(2-shot,0,2)]:gear;
      if(slips)socket.updateWorldMatrix(true,false);
      p1.set(0,slips?.014:.13,0).applyMatrix4(gear.matrixWorld);
      p2.fromArray(gear.userData.tip).applyMatrix4(socket.matrixWorld);
    }
    if(aimed)sockets.aim.hand=p2.toArray();
    else recordCast(s.time,sockets.gesture,p2,gear?p1:null,release,shot,elapsed,post,envelope);
    if(slips&&!aimed&&after>=-1e-7){
      const shown=after+1e-7>=spread?0:2-shot;
      gear.children.forEach((card,k)=>{card.visible=k<shown;});
      mount.visible=shown>0;
    }
    if(ric&&i===7)grip.curl(ease((after+.073)/.079)*ease((duration-age)/.357));
  }

  // Emit world-space sockets only after the arm and fitted prop are solved.
  // A repeated render at a stopped clock reuses the same trace and origins.
  function recordCast(t,pose,point,base,release,shot,elapsed,post,weight){
    const cue=pose.cue;
    const tip=pose.hand=point.toArray();
    const trace=pose.trace??=[];
    if(trace.at(-1)?.t!==t){
      trace.push({t,weight,post,right:hand.getWorldPosition(work).toArray(),
        left:support.getWorldPosition(work).toArray(),tip,base:base?.toArray()});
      while(trace.length>1&&trace[0].t<t-.12)trace.shift();
    }
    if(!cue)return;
    cue.releaseAt=release;cue.trace=trace;cue.gatherPoint=tip;
    if(elapsed+1e-7<release)return;
    cue.origin??=tip;cue.hand??=tip;
    const origins=cue.origins??=[],axes=cue.axes??=[];
    while(origins.length<=shot){
      origins.push(tip);
      if(base)axes.push(work.subVectors(point,base).normalize().toArray());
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
  const scabbard=fitted&&bone("sword");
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
    // Fold the sheath towards the thigh as the hips pass over the shoulder.
    // Its suspension pivots at the belt. Do not alter the root or hand sockets.
    if(scabbard?.userData?.beltPivot){
      const fold=ease((age-.141)/.099)*ease((.38-age)/.111);
      const brace=ease((age-.149)/.04)*ease((.241-age)/.039);
      scabbard.rotateX(-1.79*fold-.047*brace).rotateZ(.295*fold+.22*brace);
      scabbard.position.x+=.066*fold+.018*brace;
      scabbard.position.z+=.068*brace;
    }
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
  const pistolAxis=fitted?.pistolAxis??(grande&&!ric?V(...mount.getObjectByName("Clasp_wand").userData.axis):null);
  const palmAxis=V(),foreAxis=V(),adjust=Q(),elbowRest=V(),wristRest=V();
  const wristLimit=18*PI/180;
  function orient(yaw,tilt,bank,stabilise=0){
    crossfade();
    dir.set(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt));
    bladeSide.set(cos(yaw),0,-sin(yaw)).applyAxisAngle(dir,bank);
    bladeNormal.crossVectors(bladeSide,dir);
    curve.setFromRotationMatrix(mat.makeBasis(bladeSide,dir,bladeNormal));
    // The closed glove lives on the revolver. Measure its socket axis
    // against the final forearm, after any spell/attack hand-off. Moving
    // the open hand bone alone has no effect once grip.fit restores it.
    if(stabilise>0){
      foreAxis.copy(local(hand,work)).sub(local(fore,goal)).normalize();
      palmAxis.copy(pistolAxis).applyQuaternion(curve);
      const gap=palmAxis.angleTo(foreAxis);
      if(gap>wristLimit){
        adjust.setFromUnitVectors(palmAxis,foreAxis);
        curve.premultiply(adjust.slerp(base.identity(),mix(1,wristLimit/gap,stabilise)));
      }
    }
    hand.getWorldQuaternion(inv);
    mount.quaternion.copy(inv.invert()).multiply(actor.quaternion).multiply(curve);
    grip?.fit();
  }
  function select(id){
    for(const gear of mount.children)gear.visible=gear===equipment[id];
    grip?.select?.(id);
  }
  function unionPose(s,roll,run,elevation,aimed,casting,active,phase,sockets){
    const p=s.player,g=p.gesture,t=s.time,swing=p.swing;
    const spell=aimed?s.aim.i:g?.spell;
    const burst=casting&&GrandeRhythm.gun(ric,spell);
    const fan=burst&&!ric&&spell===5,braced=burst&&!ric&&(spell===6||spell===7),sky=false;
    const two=fan||braced;
    const redSeal=ric&&casting&&spell===1;
    const drawn=casting&&ric&&spell===3;
    // This mount belongs to the pose alone. Never write to s.weapon or
    // progression when a newly learned card borrows a secondary prop.
    const id=burst?"wand":redSeal?"spear":drawn?"blade":p.domain?"wand":s.weapon||"blade";
    const blade=id==="blade",gun=id==="wand",seal=id==="spear";
    const gear=equipment[id],M=UnionMotion;
    const guard=gun?M.lowered:seal?M.cards:ric?M.relaxed:M.high;
    mount.visible=roll<.6;
    if(!mount.visible)return;
    select(id);
    if(seal)for(const card of gear.children)card.visible=true;
    if(casting&&!burst){
      castPose(s,aimed,g,phase,run,sockets);
      return;
    }
    actor.updateWorldMatrix(true,false);fromWorld.copy(actor.matrixWorld).invert();
    const sk=burst?GrandeRhythm.skill(spell,aimed?null:g):null;
    const span=burst?0:max(.022,swing?.delay||.16);
    const elapsed=burst?(aimed?0:phase):active?t-swing.at:0;
    const released=active&&swing.impactAt!=null;
    const interval=max(.001,sk?.interval??(ric?.135:.095));
    const count=burst&&spell===5?max(1,sk?.hits??(ric?4:5)):1;
    const hold=burst?(aimed?s.aim.poseTime??t-s.aim.since:g.poseTime??g.held??0):0;
    const drawLead=burst?GrandeRhythm.launch(ric,spell,sk,hold):0;
    // R04's first shot draws during the first flight. N04 starts its clock
    // at the actual first flash, then sweeps through all five directions.
    const shotTime=burst?elapsed-(ric?0:drawLead):0;
    const shot=burst?clamp(Math.floor((shotTime+1e-7)/interval),0,count-1):0;
    const drawLimit=ric?min((sk?.delay??.12)*.65,interval*.79):drawLead;
    if(burst&&!aimed&&blendLength)blendLength=min(blendLength,drawLimit);
    const post=burst?shotTime-interval*shot:released?max(0,t-swing.impactAt):0;
    const recovery=burst?(shot===count-1?.28:interval):active?max(.035,swing.period-span):1;
    let beat=burst||released?post/recovery:GrandeRhythm.advance(elapsed/span,blade);
    const motion=sockets.swing;
    if(active&&!blade&&motion.pulse){
      if(!motion.pulse.origin)motion.launchFrame=t;
      if(motion.launchFrame===t)beat=0;
    }
    const firing=active||burst;
    const rest=sky?.516:braced?.432:fan?.274:ric?.23:.377;
    const hits=burst?(shot===count-1?ease((rest-post)/(rest*.61)):1):0;
    const drawTime=hold+elapsed;
    const enter=burst?ease(drawTime/max(.001,min(GrandeRhythm.get(ric,spell),drawLimit)))
      :active?(released||swing.chain?1:ease(elapsed/(span*.47))):0;
    const exit=active&&(swing.to?.dead||swing.connected===false)?min(swing.period,.42):swing?.period;
    const strength=burst?enter*hits:active?enter*ease((exit+.17-elapsed)/.17):0;
    const wait=ric&&!shot?drawLead:0;
    const beatLength=shot===count-1?(braced?.229:sky?.234:.178):interval;
    const kick=burst&&!aimed?sin(PI*ease((post-wait-.011)/max(.024,beatLength-wait-.011))):0;
    const advance=fan&&count>1&&shot<count-1?ease((post/interval-.18)/.77):0;
    const pan=fan&&count>1?((shot+advance)/(count-1)-.5)*(sk?.angle??90)*PI/180:0;
    // Do not solve against the idle target during recoil from an enemy hit.
    const hurt=g?.name==="Hit"?ease((t-g.at)/.057)*ease((.54-t+g.at)/.22):0;
    const idle=(1-strength)*(1-run)*(1-roll)*(1-hurt);
    const w=strength+idle,feet=w*(1-run);
    const breath=sin(t*2.28),fidget=(.5+.5*cos(t*.81))**11;
    const keys=gun?M.draw:seal?M.flick:
      ric?(swing?.side<0?M.cut:M.thrust):(swing?.side<0?M.returnCut:M.chop);
    if(firing){
      // Four distinct kicks on the drawn pose. Never holster between shots.
      const cycle=burst?(enter<1?-.81*(1-enter):.067*kick):beat;
      TidePoses.sample(keys,cycle,data);
      if(gun&&!ric&&!burst){
        // Knibbs leads with his weight and lets the recoil run back to the
        // shoulder. Ric stays upright for his four-shot card.
        const brace=beat<0?ease(beat+1):1-ease(beat/.62);
        const kickback=beat>0?sin(PI*ease(beat/.19)):0;
        data[0]+=.092*brace;
        data[1]+=.114*brace-.14*kickback;
        data[2]+=.078*brace-.087*kickback;
        data[4]+=.041*brace;
        data[5]+=.128*brace-.074*kickback;
        data[8]-=.092*brace;
        data[9]+=.056*brace;
        data[13]+=.138*brace;
        data[14]-=.235*brace;
        data[15]-=.147*brace;
      }
      if(burst&&ric){
        // Ric stays upright, with a small pulse at the shoulder.
        data[1]+=.079*enter-.047*kick;
        data[2]-=.102*enter;
        data[4]-=.051*enter;
        data[5]-=.062*enter;
        data[12]-=.091*kick;
        data[13]+=.148*enter;
        data[14]-=.187*enter;
        data[15]-=.195*enter;
      }else if(burst&&sky){
        // The flare reads against open sky. Lower the balancing hand and
        // look past the weapon without hyperextending the neck.
        data[0]=.061;
        data[1]=.126;
        data[2]=-.115-.066*kick;
        data[3]=-.106;
        data[4]=.136+.074*kick;
        data[5]=-.067;
        data[12]=-.166;
        data[13]=.743;data[14]=1.285;data[15]=.178;
      }else if(burst&&two){
        // Square both shoulder sockets to the target before bringing the
        // hands together. For N04 the feet stay put as the torso sweeps.
        data[0]=.067+.39*pan;
        data[1]=.082-.059*kick;
        data[2]=(braced?.237:.182)-(braced?.183:.066)*kick;
        data[3]=-.032;
        data[4]=(braced?.253:.196)+.025*kick;
        data[5]=(braced?.251:.179)-(braced?.188:.066)*kick;
        data[6]=.019+.049*pan;
        data[11]+=(braced?.162:.017)*kick;
        data[12]=fan?-.61-.082*kick:-.091;
      }else if(burst){
        data[1]+=.129-.119*kick;
        data[2]+=.062-.159*kick;
        data[4]+=.061;
        data[5]+=.125-.114*kick;
        data[11]+=.119*kick;
        data[13]+=.158;
        data[14]-=.219;
        data[15]-=.198;
      }
    }
    const blend=w>.0001?strength/w:0;
    for(let j=0;j<16;j++)data[j]=mix(guard[j],data[j],blend);
    const [hip,shoulders,pitch,lean,sink,step,shift,x,y,z,az,el,bank,ox,oy,oz]=data;
    const aim=burst?(aimed?atan2(s.aim.x-p.x,s.aim.z-p.z):g.yaw):swing?.yaw??actor.rotation.y;
    const delta=(clamp(atan2(sin(aim-actor.rotation.y),cos(aim-actor.rotation.y)),-1.49,1.49)+pan)*strength;
    const strike=burst?1:beat<0?ease(1+beat/.372):1-ease(beat/(blade?.139:gun?.344:.093));
    const distance=active?max(.65,swing.distance||3):8;
    const h=active?clamp((swing.height??1.24)+elevation,.48,2.38):1.4;
    const low=blade?clamp(1.23-h,-.57,.78)*strike*strength:0;
    const fold=pitch+.164*low;
    const stamp=active&&!swing.chain&&blade?sin(PI*ease(elapsed/span)):0;
    plant(hip,fold,lean,sink+.138*low,step,shift,beat,feet,stamp,false,idle);
    const turn=shoulders*w+delta-hip*feet;
    twist(spine,turn*.41,fold*.57*(w-.31*feet),lean*w*.4);
    twist(chest,turn*.59,fold*.43*(w-.31*feet)+breath*.011*idle,lean*w*.5);
    twist(head,-shoulders*.85*w-delta*.14+sin(.8*t)*.073*idle,-fold*.69*w-.023*idle,-lean*.42*w);
    twist(collar,strike*.137*strength,.02*idle,-.074*strength);
    twist(collarL,-strike*.116*strength);
    const pull=blade?strike*strength*clamp(2.26-distance,0,.59):0;
    wrist.set(x-.225*pull,y-low*.543+breath*.023*idle,z-pull).applyAxisAngle(up,delta);
    // Draw the line from the animated shoulder after the hip and clavicle
    // transforms. A fixed point in actor space shortens a braced arm.
    const reach=!firing?0:burst?strength:strength*(beat<0?ease(1+beat/(gun?.52:.32)):
      gun?ease((.49-beat)/.22):seal?ease((.261-beat)/.18):ease((.128-beat)/.12));
    const pistol=gun&&!ric&&!burst;
    // Keep the shot on the original windup and impact clock. The elbow
    // starts to unfold after the forearm has begun to bring up the bore.
    const draw=pistol&&active?(released?ease((.69-beat)/.42):ease(elapsed/span)):0;
    const sight=draw**.7;
    if(gun&&(pistol?draw>0:reach>0)){
      const origin=local(right,nearShoulder);
      if(sky){
        goal.set(-.159,1,.299-.221*kick).applyAxisAngle(up,delta);
      }else if(two){
        // Bring the firing hand to the centre plane shared by the arms.
        // The actual arm span, measured in solve(), determines the depth.
        local(left,farShoulder);
        goal.subVectors(farShoulder,origin).multiplyScalar(.458);
        goal.addScaledVector(work.set(sin(delta),0,cos(delta)),.63);
        goal.y+=(braced?.069:-.044)+(braced?.152:.048)*kick;
      }else{
        goal.set(distance*sin(delta),h-.16,distance*cos(delta)).sub(origin);
        // Aim down at nearby targets with the whole arm.
        if(pistol)goal.y=clamp(goal.y-.055*distance,-.85*distance,.35*distance);
        else goal.y=clamp(goal.y,-.24*distance,.23*distance);
        goal.normalize().multiplyScalar(.82);
        goal.y+=burst?max(0,el)*.45:beat>0?.081*sin(PI*ease(beat/.224)):0;
      }
      wrist.lerp(goal.add(origin),pistol?1:reach);
    }
    other.set(ox-.235*fidget*idle,oy+(.374*fidget+.012*breath)*idle,oz+.025*fidget*idle)
      .applyAxisAngle(up,delta*.77);
    // Keep the breathing clearance at rest. Let Run carry the free
    // wrist past the belt without an extra forward shove on takeoff.
    if(fitted&&pistol){
      // Pass outside the lapel and pouch as the running torso unwinds.
      const pass=run*strength,raise=fidget*idle;
      other.x+=.065*pass+.065*raise;
      other.z+=.094*(1-strength)+.044*pass+.059*raise;
    }else if(fitted&&gun)other.z+=(.094+.22*run)*(1-strength);
    const extension=blade?reach*(ric&&swing?.side>0?.94:.47):reach;
    pole.set(-.846,-.716,-.527).applyAxisAngle(up,delta);
    let stride=0;
    if(pistol&&draw<1){
      const load=(1-roll)*(1-hurt);
      if(run>0){
        // The fitted Run already carries the pistol low. Read its elbow
        // travel for the bore, keeping both mixed arm segments intact.
        const shoulder=local(right,nearShoulder),elbow=local(fore,farShoulder);
        if(fitted)stride=clamp((elbow.z-shoulder.z+.222)/.211,0,1);
        else{
          stride=clamp((elbow.z-shoulder.z+.33)/.47,0,1);
          direct(right,-.456+.108*stride,-.81-.123*stride,-.515+.483*stride,load);
          direct(fore,.067+.12*stride,-.747+.659*stride,.658+.327*stride,load);
        }
      }
      if(run<1){
        goal.set(guard[7],guard[8]+.023*breath,guard[9]).applyAxisAngle(up,delta);
        solve(right,fore,hand,goal,pole,(1-run)*load);
      }
      if(draw>0){
        // Blend the two segments in actor space. Interpolating local
        // elbow rotation would also add the shoulder's lift to the hand.
        local(right,nearShoulder);
        local(fore,farShoulder);
        elbowRest.subVectors(farShoulder,nearShoulder);
        wristRest.subVectors(local(hand,work),farShoulder);
        solve(right,fore,hand,wrist,pole,1,1);
        local(fore,farShoulder);
        local(hand,work).sub(farShoulder);
        wristRest.lerp(work,sight);
        direct(right,elbowRest.x,elbowRest.y,elbowRest.z,1-draw);
        direct(fore,wristRest.x,wristRest.y,wristRest.z,1);
      }
    }else solve(right,fore,hand,wrist,pole,mix(w,1,extension),extension);
    if(two){
      // Anchor to the solved wrist, not to an arbitrary point in the air.
      local(hand,goal);
      work.set(fan?.148:.113,fan?.159-.122*kick:-.109,fan?-.101:-.085).applyAxisAngle(up,delta);
      other.lerp(goal.add(work),strength);
    }
    solve(left,off,support,other,pole.set(.96,-.87,-.59).applyAxisAngle(up,delta*(two?1:.77)),w);
    if(two){
      work.set(fan?-.771:-.46,fan?-.046-.57*kick:.237,.743).normalize().applyAxisAngle(up,delta);
      direct(support,work.x,work.y,work.z,strength);
      grip.curl((braced?.68:.24)*strength);
    }else direct(support,-.72,.12+.45*fidget,.145,.76*idle);
    const at=local(hand,work),zTo=max(.51,distance-at.x*sin(delta)-at.z*cos(delta));
    const corr=clamp(atan2(-at.x*cos(delta)+at.z*sin(delta),zTo),-.37,.56);
    const slope=clamp(atan2(h-at.y-(gun?.16:0),zTo),-.84,.49);
    const yaw=sky?delta-.32:az+delta+strike*strength*(corr-(gun?.04:.055));
    const tilt=sky?mix(-.773,1.36+.133*kick,strength):el+strike*strength*(slope+(blade?.125:0))+idle*.033*breath;
    dir.set(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt));
    direct(hand,dir.x*.61,(gun?-.145:-.26)+dir.y*.61,dir.z,.85*w);
    if(pistol){
      const gunYaw=mix(guard[10],fitted?-.056+.045*stride:-.057+.123*stride,run);
      const gunTilt=mix(guard[11]+.033*breath,fitted?-.725+.475*stride:-.68+.709*stride,run);
      const recoil=beat>0?el*strike:0;
      orient(mix(gunYaw,delta+corr-.008,sight),mix(gunTilt,slope+recoil,sight),
        mix(guard[12]-(fitted?.008:.052)*run,bank,sight),1-roll);
    }else orient(yaw,tilt,bank);
    if(burst){
      gear.updateWorldMatrix(true,false);
      p2.fromArray(gear.userData.tip).applyMatrix4(gear.matrixWorld);
      // Follow the bore's local +Y axis. The wrist socket is offset below
      // that line, which would point upward if used as the trail origin.
      p1.copy(p2).addScaledVector(work.set(0,1,0).transformDirection(gear.matrixWorld),-.4);
      if(aimed)sockets.aim.hand=p2.toArray();
      else{
        if(sockets.gesture.cue)sockets.gesture.cue.drawLead=drawLead;
        recordCast(t,sockets.gesture,p2,p1,drawLead,shot,elapsed,max(0,elapsed-drawLead),strength);
      }
      return;
    }
    if(!active)return;
    gear.updateWorldMatrix(true,false);
    const tip=p2.fromArray(gear.userData.tip).applyMatrix4(gear.matrixWorld);
    if(swing.pending&&motion.gather)motion.gather.origin=tip.toArray();
    if(motion.pulse)motion.pulse.origin??=tip.toArray();
    if(seal&&released)mount.visible=post>min(.36,recovery*.51);
    const trail=motion.trail;
    if(strength>.35&&beat>=-.53&&beat<.19&&trail.at(-1)?.t!==t){
      p1.set(0,blade?.132:.023,0).applyMatrix4(gear.matrixWorld);
      trail.push({t,base:p1.toArray(),tip:tip.toArray()});
      if(trail.length>40)trail.shift();
    }
  }
  function update(s,roll,run,elevation,sockets){
    const p=s.player,t=s.time,id=p.domain?"wand":s.weapon||"blade",a=p.swing,cast=p.gesture;
    const phase=cast?.spell!=null?t-cast.at:99;
    for(const leg of stance){leg.cloth.scale.y=leg.panel;leg.tail.scale.y=leg.back;}
    const rollAge=p.evade?(t-p.evade.at)*.26/(p.evade.rollTime??.26):1;
    if(rollAge<.39&&roll>.001){
      tumble(rollAge,roll);
      if(rollAge<.29){mount.visible=false;return;}
    }
    const aimed=s.aim&&!s.aim.cancel;
    const end=grande?GrandeRhythm.duration(ric,cast):TideCasting[cast?.spell]?.at(-1)[0]||0;
    const casting=aimed||(!a&&phase<end);
    if(grande){
      const spell=aimed?s.aim.i:casting?cast.spell:null;
      transition(s,a,spell==null?null:spell+1,roll);
      if(aimed&&s.aim.poseTime!=null)sampleTime=max(sampleTime,blendAt+s.aim.poseTime);
      if(!aimed&&casting){
        const hold=cast.poseTime??cast.held??0;
        sampleTime=max(sampleTime,blendAt+hold+phase);
      }
    }
    const lance=id==="spear",wand=id==="wand";
    const active=a&&a.weapon===id&&!casting&&t-a.at<a.period+.22&&roll<.998;
    if(grande)return unionPose(s,roll,run,elevation,aimed,casting,active,phase,sockets);
    const motion=sockets.swing;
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
      if(wand&&motion.pulse&&!motion.pulse.origin)beat=0;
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
      castPose(s,aimed,cast,phase,run,sockets);
    }
    mount.visible=roll<.6&&!casting;
    select(id);
    if(!mount.visible)return;
    orient(yaw,tilt,bank);
    if(active&&wand&&a.pending&&motion.gather){
      equipment.wand.updateWorldMatrix(true,false);
      motion.gather.origin=p2.copy(focus).applyMatrix4(equipment.wand.matrixWorld).toArray();
    }
    if(active&&wand&&motion.pulse&&!motion.pulse.origin){
      equipment.wand.updateWorldMatrix(true,false);
      motion.pulse.origin=p2.copy(focus).applyMatrix4(equipment.wand.matrixWorld).toArray();
    }
    if(active&&strength>.35&&beat>=-.53&&beat<.19&&motion.trail.at(-1)?.t!==t){
      // Sample the rendered tip, in world space, only once per animation tick.
      // A frozen GM or hitstop frame contributes no duplicate point.
      mount.updateWorldMatrix(true,true);
      const bladeTransform=equipment[id].matrixWorld;
      p1.set(0,lance?.12:.37,0).applyMatrix4(bladeTransform);
      if(wand)p2.copy(focus);
      else p2.fromArray(equipment[id].userData.tip);
      p2.applyMatrix4(bladeTransform);
      const trail=motion.trail;
      trail.push({t,base:p1.toArray(),tip:p2.toArray()});
      if(trail.length>40)trail.shift();
    }
  }
  if(!grip)return update;
  return (s,roll,run,elevation,sockets)=>{
    grip.curl(0);grip.snap?.(0);
    update(s,roll,run,elevation,sockets);
    crossfade();
    grip.finish();
    const p=s.player;
    if(ric&&p.barrierTime>0&&mount.visible&&equipment.blade.visible){
      const gear=equipment.blade;
      gear.updateWorldMatrix(true,false);
      const anchor=sockets.barrierBlade??={base:[],tip:[]};
      p1.set(0,.13,0).applyMatrix4(gear.matrixWorld).toArray(anchor.base);
      p2.fromArray(gear.userData.tip).applyMatrix4(gear.matrixWorld).toArray(anchor.tip);
    }else sockets.barrierBlade=null;
    for(const a of joints){a.q.copy(a.j.quaternion);a.p.copy(a.j.position);}
  };
}
