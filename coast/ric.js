"use strict";

// Load only the selected character and its own three props.
const grandeAsset=(()=>{
  const pending=new Map();
  return async (id,key,prefetch=false)=>{
    if(!globalThis[key]&&!pending.has(id)){
      const {assets,location}=CoastPlatform.browser;
      let src="./coast/assets/"+id+".glb.js";
      if((id==="haart"||id==="haart-field")&&/^https?:$/.test(location?.protocol))src+="?v=18b";
      if(["harbor-homes","guild-hall","harbor-works"].includes(id)&&/^https?:$/.test(location?.protocol))src+="?v=36a";
      if(typeof CoastPacket==="function")return CoastPacket(assets.url(src).href,key,prefetch);
      const load=assets.script(src,{keep:true}).catch(error=>{
        pending.delete(id);
        throw error;
      });
      pending.set(id,load);
    }
    if(!globalThis[key])await pending.get(id);
    if(!globalThis[key]){pending.delete(id);throw new Error("资源未就绪 "+key);}
    return globalThis[key];
  };
})();

async function loadRic(decode,field=false){
  // Fetch the three props and gloves while the body is on the wire. The
  // bind step below reuses these promises, including on file:// previews.
  const [packed]=await Promise.all([
    grandeAsset(field?"ric-field":"ric",field?"RicFieldGLB":"RicGLB"),
    ...grandeProps.ric.map(([id,key])=>grandeAsset(id,key,true)),
    grandeAsset("ric-grips","RicGripsGLB",true)
  ]);
  return bindCoastRunner(decode,packed,true);
}

// The portrait and damask UVs are baked at different densities. Lighten
// shadowed folds without washing out Ric's charcoal trousers or white collar.
function finishRicMaterial(mat){
  const face=mat.name==="Portrait",trim=mat.name==="Jewellery";
  if(mat.map){
    mat.map.anisotropy=4;
    mat.emissiveMap=mat.map;
    mat.emissive.setRGB(.265,.237,.29);
    mat.color.multiplyScalar(face?1.08:1.32);
  }
  mat.customProgramCacheKey=()=>face?"ric:face":trim?"ric:gilt":"ric:silk";
  mat.onBeforeCompile=shader=>{
    if(!face&&!trim)shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",`
      #include <map_fragment>
      vec3 rgb=diffuseColor.rgb;
      float velvet=smoothstep(.005,.044,rgb.b-rgb.g)*(1.-smoothstep(.16,.45,rgb.r));
      diffuseColor.rgb=pow(max(rgb,vec3(.0004)),vec3(.865))*mix(vec3(1.),vec3(1.02,.88,1.32),velvet);
    `);
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
      float trimRim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),3.65);
      outgoingLight+=mix(vec3(.17,.094,.065),vec3(.107,.095,.224),.5+.5*normal.x)*trimRim;
      #include <opaque_fragment>
    `);
  };
}

// The attachment origin and VFX socket are authored on each exported mesh.
// Keep the three cards on one socket, sharing a single mesh and material.
const grandeProps={
  ric:[["ric-domain","RicDomainGLB"],["ric-seal","RicSealGLB"],["ric-gift","RicGiftGLB"]],
  knibbs:[["tide-blade","TideBladeGLB"],["tide-star","TideStarGLB"]]
};

function finishEnamel(mat){
  mat.map.anisotropy=8;
  mat.emissiveMap=mat.map;
  mat.emissive.setRGB(.14,.125,.16);
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      vec3 enamel=diffuseColor.rgb;
      float stone=smoothstep(.08,.39,enamel.b-max(enamel.r,enamel.g*.65));
      float metal=smoothstep(.047,.41,dot(enamel, vec3(.53,.34,.13)));
      roughnessFactor=mix(.57,.31,max(stone,metal));
    `).replace("#include <opaque_fragment>",`
      vec3 eye=normalize(vViewPosition);
      float streak=dot(reflect(-eye,normal),vec3(.34,.82,.35))-.51;
      float edge=pow(1.-clamp(abs(dot(normal,eye)),0.,1.),2.9);
      outgoingLight+=stone*enamel*.31+(edge*.115+.25*metal*exp(-112.*streak*streak))
        *mix(vec3(.71,.83,1.),vec3(1.,.78,.42),smoothstep(.07,.4,enamel.r-enamel.b));
      #include <opaque_fragment>
    `);
  };
}

async function loadGrandeProp(T,decode,[id,key]){
  const bytes=decode(await grandeAsset(id,key));
  const glb=await new CoastGLTFLoader().parseAsync(bytes.buffer,"");
  globalThis.CoastDelivery?.refine(glb);
  const {scene}=glb;
  const item=scene.children[0];
  item.removeFromParent();
  item.castShadow=true;
  item.receiveShadow=true;
  finishEnamel(item.material);
  if(id!=="ric-seal")return item;
  const fan=new T.Group();
  fan.name=item.name;
  fan.userData.tip=item.userData.tip;
  item.name="seal";
  for(let i=-1;i<=1;i++){
    const card=i===0?item:item.clone();
    card.position.set(i*.02,-Math.abs(i)*.013,-Math.abs(i)*.009);
    card.rotation.z=-i*.36;
    fan.add(card);
  }
  return fan;
}

async function makeGrandeGear(T,hand,decode,ric){
  const mount=new T.Group();
  mount.name=ric?"Union_grip":"SeaHunter_grip";
  const props=grandeProps[ric?"ric":"knibbs"];
  mount.add(...await Promise.all(props.map(spec=>loadGrandeProp(T,decode,spec))));
  hand.add(mount);
  return mount;
}

// Wrist-only rigs use a second, fitted hand for each held prop. The meshes are
// authored around the prop origin, with the wrist socket stored in that frame.
// A raised fist and its grip must move together even if the wrist track is
// sampled at a different rate from the upper-body gesture.
// The exported rigs stop at the wrist. Bake a bend into the same glove
// surface in wrist-local coordinates once, then animate the morph weight.
// Both hand shapes retain their original skin weights, UVs and cuffs.
function bindGloveBend(T,mesh,bone){
  const slot=mesh.skeleton.bones.indexOf(bone);
  if(slot<0)return null;
  const g=mesh.geometry,{position,normal,skinIndex,skinWeight}=g.attributes;
  const source=mesh.skeleton.boneInverses[slot].clone().multiply(mesh.bindMatrix);
  const back=source.clone().invert(),toPalm=new T.Matrix3().getNormalMatrix(source);
  const fromPalm=new T.Matrix3().getNormalMatrix(back);
  const folded=position.clone(),bent=normal.clone(),pos=new T.Vector3(),dir=new T.Vector3();
  const side=bone.name==="handL"?1:-1;
  const smooth=T.MathUtils.smoothstep;
  function hinge(pivotX,pivotY,angle){
    const c=Math.cos(angle),s=Math.sin(angle);
    const x=pos.x-pivotX,y=pos.y-pivotY;
    pos.x=pivotX+x*c-y*s;pos.y=pivotY+x*s+y*c;
    dir.set(c*dir.x-s*dir.y,s*dir.x+c*dir.y,dir.z);
  }
  for(let j=0;j<position.count;j++){
    let weight=0;
    for(let k=j*4;k<j*4+4;k++)if(skinIndex.array[k]===slot)weight+=skinWeight.array[k];
    if(weight<.25)continue;
    pos.fromBufferAttribute(position,j).applyMatrix4(source);
    if(pos.y<.012)continue;
    dir.fromBufferAttribute(normal,j).applyMatrix3(toPalm);
    // The four fingers wrap around a common axis. The opposed thumb folds
    // across them at a shallower angle, outside the palm.
    const thumb=smooth(.029,.047,-side*pos.x)*(1-smooth(.083,.109,pos.y));
    const root=side>0?.058:.043;
    const strength=(1-thumb)*smooth(.22,.77,weight)*side;
    const y=pos.y;
    hinge(.001,root+.045,1.19*smooth(root+.028,root+.069,y)*strength);
    hinge(.012*side,root,1.023*smooth(root-.025,root+.029,y)*strength);
    if(thumb>.001){
      const angle=thumb*smooth(.004,.087,y)*.823;
      const c=Math.cos(angle),s=Math.sin(angle);
      const x=pos.x+.055*side;
      pos.x=x*c-.055*side;
      pos.z+=s*(y-.018);
      pos.y=.018+c*(y-.018);
      dir.set(dir.x,c*dir.y-s*dir.z,s*dir.y+c*dir.z);
    }
    pos.applyMatrix4(back);dir.applyMatrix3(fromPalm).normalize();
    folded.setXYZ(j,pos.x,pos.y,pos.z);bent.setXYZ(j,dir.x,dir.y,dir.z);
  }
  const index=(g.morphAttributes.position??=[]).push(folded)-1;
  (g.morphAttributes.normal??=[]).push(bent);
  mesh.updateMorphTargets();
  return amount=>{mesh.morphTargetInfluences[index]=amount;};
}

async function makeGrandeHands(T,model,hand,mount,decode,ric){
  const source=await grandeAsset(ric?"ric-grips":"knibbs-grips",ric?"RicGripsGLB":"KnibbsGripsGLB");
  const glb=await new CoastGLTFLoader().parseAsync(decode(source).buffer,"");
  globalThis.CoastDelivery?.refine(glb);
  const {scene}=glb;
  const clenched=Object.create(null),open=[],offHand=[];
  let jacket=null;
  model.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    if(ric){
      if(o.userData.sleeveIndices)jacket=o;
    }else if(o.material.name==="Material_0.002"){
      o.geometry.computeBoundingBox();
      if(o.geometry.boundingBox.max.x<0)open.push(o);
      else if(o.morphTargetInfluences)offHand.push(o);
    }
  });
  if(ric?!jacket:open.length!==2)throw new Error("未找到角色右手网格");
  const leather=scene.children[0].material;
  leather.side=T.FrontSide;
  leather.emissive.setRGB(.008,.004,.008);
  const cuff=scene.getObjectByName("Turned_cuff");
  cuff.visible=false;
  cuff.castShadow=true;
  hand.parent.add(cuff);
  const tmp=new T.Vector3(),axis=new T.Vector3(0,1,0);
  for(const item of scene.children){
    const g=item.geometry;
    const pose=new T.SkinnedMesh(g,leather),root=new T.Bone(),wrist=new T.Bone();
    const socket=new T.Vector3(...item.userData.wrist),tangent=new T.Vector3(...item.userData.axis);
    function skinGrip(){
      const {position}=g.attributes;
      const joints=new Uint8Array(position.count*4),weights=new Float32Array(position.count*4);
      for(let i=0;i<position.count;i++){
        const t=tmp.fromBufferAttribute(position,i).sub(socket).dot(tangent);
        const w=T.MathUtils.smoothstep(t,.001,.064);
        joints[4*i+1]=1;weights[4*i]=w;weights[4*i+1]=1-w;
      }
      g.setAttribute("skinIndex",new T.BufferAttribute(joints,4));
      g.setAttribute("skinWeight",new T.BufferAttribute(weights,4));
    }
    skinGrip();
    if(glb.parser.json.asset.extras?.firstMesh)g.addEventListener("detail",e=>{
      if(!e.field)skinGrip(); // Returning to the fitted travel hand restores its weights.
    });
    pose.name=item.name;
    pose.userData=item.userData;
    pose.visible=false;
    pose.castShadow=true;
    pose.frustumCulled=false;
    pose.add(root,wrist);
    pose.bind(new T.Skeleton([root,wrist]));
    clenched[item.userData.grip]={pose,wrist,socket,tangent};
    mount.add(pose);
  }
  const forearm=new T.Vector3(),bend=new T.Vector3(),anchor=new T.Vector3();
  const inv=new T.Quaternion(),swing=new T.Quaternion(),rest=hand.quaternion.clone();
  let current=null,held=false;
  function select(id){current=clenched[id];}
  function fit(){
    if(!current)return;
    const {pose,wrist,socket,tangent}=current;
    // Keep the sleeve at its own bind angle. The fitted wrist below supplies
    // the bend, so twisting the original open-hand joint too would tear it.
    mount.quaternion.premultiply(hand.quaternion).premultiply(inv.copy(rest).invert());
    hand.quaternion.copy(rest);
    cuff.position.copy(hand.position);
    inv.copy(hand.quaternion).multiply(mount.quaternion).invert();
    forearm.copy(hand.position).normalize().applyQuaternion(inv);
    if(current===clenched.blade){
      // The circular grip allows a roll independent of the authored edge.
      const roll=Math.atan2(forearm.x,Math.max(.2,forearm.z));
      pose.quaternion.setFromAxisAngle(axis,roll);
      forearm.applyAxisAngle(axis,-roll);
    }
    // Distribute extension over the heel of the palm, never over the digits.
    // Resolve the new wrist centre before sampling the blade trail or flash.
    bend.crossVectors(tangent,forearm);
    const angle=Math.min(1.2,Math.atan2(bend.length(),tangent.dot(forearm)));
    if(bend.lengthSq()<1e-8)bend.copy(axis);
    bend.normalize();
    wrist.quaternion.setFromAxisAngle(bend,angle);
    swing.setFromAxisAngle(bend,angle*.61);
    anchor.copy(socket).addScaledVector(tangent,.045)
      .addScaledVector(tmp.copy(tangent).applyQuaternion(swing),-.045);
    wrist.position.copy(anchor).sub(tmp.copy(socket).applyQuaternion(wrist.quaternion));
    mount.position.copy(anchor).negate().applyQuaternion(pose.quaternion).applyQuaternion(mount.quaternion);
    pose.visible=true;
  }
  let openEnd=jacket?.geometry.index.count;
  function finish(){
    const closed=mount.visible&&!!current;
    if(held===closed)return;
    held=cuff.visible=closed;
    if(jacket){
      // Ric's open glove is a suffix of the jacket's index buffer. Splitting
      // at the cuff preserves all skin weights and the original casting hand.
      jacket.geometry.setDrawRange(0,closed?jacket.userData.sleeveIndices:openEnd);
    }else for(const part of open)part.visible=!closed;
  }
  // Knibbs already has an authored flex shape on both the hand and
  // thumb insert. Its deltas are relative, unlike Ric's jacket surface.
  const curl=ric?bindGloveBend(T,jacket,model.getObjectByName("handL")):amount=>{
    if(amount)for(const mesh of offHand)mesh.morphTargetInfluences[0]=amount;
  };
  const snap=ric?bindGloveBend(T,jacket,hand):null;
  if(jacket?.userData.fullSleeveIndices){
    const travelSleeve=jacket.userData.sleeveIndices,travelEnd=openEnd;
    jacket.geometry.addEventListener("detail",e=>{
      // Regenerate the two position/normal morphs in bind space with the
      // original vertex count. Preserve an in-progress cast across the swap.
      const weights=jacket.morphTargetInfluences.slice();
      jacket.userData.sleeveIndices=e.field?travelSleeve:jacket.userData.fullSleeveIndices;
      openEnd=e.field?travelEnd:jacket.geometry.index.count;
      if(!e.field){
        bindGloveBend(T,jacket,model.getObjectByName("handL"));
        bindGloveBend(T,jacket,hand);
      }
      weights.forEach((w,i)=>{jacket.morphTargetInfluences[i]=w;});
      held=null;finish();
    });
  }
  return {select,fit,finish,curl,snap};
}

// Rig-space gesture keys. Negative time is preparation, 0 is contact,
// 1 is the end of recovery. Legs and hands are solved by the coast mixer.
const UnionMotion=(()=>{
  // Ric's level point opens the pair. Keep the free hand behind
  // the line of thrust, reverse the edge overhead and finish in low guard.
  const relaxed=[.13,.285,.028,-.036,.064,.021,-.019,-.469,1.36,.528,-.293,.759,-.516,.379,1.599,.358];
  const saluting=[.182,.35,.047,.035,.111,.074,.025,-.402,1.787,.676,-.211,1.025,-.872,.472,1.441,.173];
  const thrust=[
    [-1,...relaxed],
    [-.58,-.056,-.26,.029,-.057,.142,-.057,-.054,-.624,1.668,.193,.069,.183,-.71,.308,1.769,.565],
    [-.32,.139,.053,.141,-.074,.193,.084,-.055,-.452,1.681,.613,.127,.033,-.582,.491,1.751,.38],
    [0,.422,.926,.249,-.062,.225,.411,.041,-.04,1.631,1.517,.044,-.088,-.455,.706,1.615,-.396],
    [.064,.451,.988,.293,-.056,.25,.459,.054,-.018,1.591,1.603,.034,-.124,-.461,.699,1.56,-.492],
    [.184,.407,.895,.25,-.047,.219,.419,.044,-.048,1.567,1.442,.079,-.159,-.474,.696,1.538,-.405],
    [.375,.293,.574,.138,-.005,.162,.187,.012,-.27,1.536,.913,.202,-.067,-.506,.514,1.377,-.124],
    [.627,.195,.352,.044,.03,.127,.052,.007,-.463,1.66,.618,-.014,.616,-.744,.46,1.369,.089],
    [.865,...saluting],[1,...saluting]
  ];
  const cut=[
    [-1,...saluting],
    [-.63,-.103,-.33,.006,-.093,.116,-.033,-.047,-.617,2.219,.245,-.658,.926,-1.061,.258,1.834,.613],
    [-.29,.039,-.262,.129,-.084,.171,.087,-.056,-.655,2.21,.738,-.789,.38,-.951,.497,1.847,.389],
    [0,.346,.643,.272,.072,.224,.331,.059,.013,1.708,1.39,.106,-.241,-.766,.674,1.556,-.274],
    [.105,.506,1.143,.341,.144,.22,.329,.086,.558,1.146,.698,1.26,-.545,-.708,.626,1.494,-.452],
    [.215,.449,1.091,.267,.137,.183,.236,.074,.54,1.092,.513,1.534,-.663,-.735,.551,1.403,-.37],
    [.467,.271,.759,.122,.061,.137,.106,.033,.174,1.18,.67,.943,-.318,-.781,.465,1.489,-.066],
    [.669,.158,.353,.044,.003,.096,.026,-.008,-.384,1.284,.604,.103,.327,-.694,.408,1.556,.249],
    [.872,...relaxed],[1,...relaxed]
  ];
  // Knibbs cuts across the chest on the downbeat and returns from
  // underneath. The two alternating guards are also the chain boundaries.
  const high=[-.035,-.184,.113,-.038,.121,.014,-.026,-.645,1.571,.421,-.478,.83,.397,.303,1.671,.5];
  const low=[.291,.692,.18,.105,.166,.121,.057,.284,1.19,.619,1.261,-.35,-.529,.591,1.532,.037];
  const chop=[
    [-1,...high],
    [-.61,-.231,-.67,.087,-.114,.193,-.061,-.083,-.768,1.97,.209,-1.293,.853,.371,.187,1.787,.646],
    [-.32,.07,-.429,.214,-.076,.223,.068,-.045,-.841,1.865,.681,-1.227,.328,.53,.421,1.711,.415],
    [0,.412,.692,.306,.089,.248,.308,.075,-.056,1.472,1.487,.075,-.241,.373,.614,1.488,-.176],
    [.105,.558,1.202,.394,.16,.286,.348,.112,.565,1.096,.752,1.487,-.594,.299,.556,1.449,-.392],
    [.226,.481,1.101,.321,.14,.218,.216,.093,.562,1.118,.536,1.726,-.594,.067,.611,1.595,-.214],
    [.49,.35,.773,.217,.117,.172,.143,.066,.313,1.253,.626,1.362,-.319,-.33,.634,1.71,.027],
    [.775,...low],[1,...low]
  ];
  const returnCut=[
    [-1,...low],
    [-.58,.328,.984,.294,.171,.286,.057,.117,.437,.994,.539,1.483,-.659,-.827,.659,1.577,-.008],
    [-.25,.071,.798,.309,.128,.291,.211,.085,.342,1.107,.897,1.029,-.53,-.917,.62,1.511,-.076],
    [0,-.134,.124,.177,-.091,.181,.34,-.078,-.252,1.45,1.432,.083,-.134,-.83,.599,1.402,-.063],
    [.108,-.372,-.74,.078,-.149,.114,.205,-.128,-.808,2.062,.61,-1.079,.504,-.943,.36,1.551,.449],
    [.231,-.313,-.723,.039,-.081,.081,.061,-.071,-.786,2.035,.297,-1.438,.897,-.86,.137,1.649,.57],
    [.523,-.141,-.367,.087,-.053,.113,-.002,-.024,-.69,1.644,.381,-.795,.863,-.036,.327,1.669,.528],
    [.835,...high],[1,...high]
  ];
  // The right wrist keys sketch the draw only. The upper arm + forearm
  // solve uses the moving clavicle and each rig's own reach at release.
  const lowered=[.145,.292,.033,-.035,.086,.035,-.019,-.46,1.365,.332,-.153,-.82,-.075,.366,1.563,.342];
  const draw=[
    [-1,...lowered],
    [-.734,.031,.051,.065,-.051,.138,-.039,-.034,-.512,1.464,.214,-.17,-.365,-.31,.262,1.747,.413],
    [-.411,.147,.249,.109,-.034,.163,.064,-.013,-.441,1.813,.557,.084,.211,-.118,.378,1.76,.279],
    [-.166,.264,.491,.131,-.032,.16,.163,.003,-.206,1.91,1.075,.072,.059,-.064,.473,1.579,.11],
    [0,.32,.632,.143,-.041,.157,.193,.019,-.137,1.94,1.31,.032,0,-.032,.534,1.492,-.042],
    [.062,.307,.518,.071,-.08,.147,.111,.009,-.211,2.034,1.22,.08,.189,-.126,.573,1.524,-.073],
    [.181,.302,.595,.107,-.055,.139,.14,.013,-.198,1.96,1.278,.049,.04,-.061,.552,1.502,-.035],
    [.342,.272,.545,.11,-.034,.136,.13,.008,-.195,1.919,1.242,.035,-.056,-.071,.47,1.498,.029],
    [.542,.186,.415,.079,-.016,.116,.075,-.018,-.402,1.731,.719,.063,-.197,-.205,.382,1.537,.237],
    [.813,...lowered],[1,...lowered]
  ];
  const cards=[.11,.235,.024,-.024,.062,.012,-.022,-.484,1.685,.485,-.671,.689,-1.053,.268,1.527,.428];
  const flick=[
    [-1,...cards],
    [-.677,-.118,-.397,-.048,-.094,.097,-.073,-.047,-.697,2.054,.251,-1.021,1.089,-.437,.157,1.816,.603],
    [-.363,-.027,-.386,.059,-.067,.141,.02,-.067,-.691,2.034,.418,-.826,.581,-.916,.396,1.799,.427],
    [-.17,.146,.098,.115,-.028,.161,.134,-.034,-.415,1.964,.878,-.323,.245,-1.163,.559,1.694,.14],
    [0,.313,.71,.18,.033,.159,.221,.028,-.133,1.861,1.329,.054,.003,-1.31,.651,1.594,-.151],
    [.069,.37,.864,.214,.065,.175,.259,.047,.004,1.699,1.395,.218,-.217,-1.488,.716,1.512,-.268],
    [.204,.356,.797,.177,.067,.143,.232,.053,.111,1.639,1.194,.446,-.177,-1.671,.676,1.421,-.173],
    [.402,.221,.474,.081,.038,.102,.103,.026,-.174,1.588,.747,.249,.015,-1.326,.51,1.438,.081],
    [.661,.076,.115,.057,-.046,.067,-.005,-.03,-.539,1.739,.36,-.673,.754,-.826,.176,1.689,.479],
    [.87,...cards],[1,...cards]
  ];

  // R01 A small gloved snap beside the eye. Let the wrist turn over while
  // the shadow settles, keeping the rest of the silhouette still.
  const magic={
    4:[[0,-.074,-.143,-.038,-.058,.069,-.044,-.646,1.986,.352,.213,1.581,.406],
       [.047,-.034,-.096,-.046,-.053,.086,-.031,-.579,2.163,.437,.321,1.549,.363],
       [.071,.037,.148,.033,-.042,.096,.036,-.486,2.036,.624,.425,1.489,.248],
       [.118,.092,.305,.052,-.028,.093,.078,-.359,1.94,.704,.509,1.414,.131],
       [.213,.131,.314,.037,-.021,.082,.063,-.397,1.978,.712,.491,1.46,.139],
       [.344,.143,.326,.052,-.019,.092,.083,-.347,1.823,.786,.462,1.439,.132],
       [.638,.126,.288,.037,-.041,.068,.021,-.462,1.37,.529,.37,1.588,.343]],
    // R02 Draw a sharp diagonal with the sword. The off hand stays clear
    // of the crossing guard and opens to counterbalance the edge.
    3:[[0,.218,.55,.097,.051,.161,-.011,.085,1.489,.699,.681,1.568,.132],
       [.063,.186,.417,.043,.031,.171,.029,.029,1.607,.798,.681,1.608,.241],
       [.114,.061,.194,-.039,-.041,.145,.116,-.479,1.879,.921,.677,1.759,.469],
       [.176,-.197,-.369,-.083,-.112,.101,.094,-.998,2.078,.511,.371,1.871,.631],
       [.291,-.173,-.281,-.054,-.086,.089,.068,-.958,2.051,.477,.408,1.826,.672],
       [.437,.079,.115,.015,-.021,.109,.032,-.714,1.792,.56,.422,1.783,.507],
       [.662,.129,.281,.03,-.038,.063,.021,-.467,1.369,.526,.373,1.593,.353]],
    // R03 The three slips leave one spread in succession.
    1:[[0,-.123,-.375,.01,-.074,.091,-.053,-.629,1.914,.264,.205,1.786,.568],
       [.028,.046,-.102,.066,-.064,.137,.061,-.481,1.973,.719,.419,1.731,.362],
       [.06,.225,.527,.123,-.029,.163,.194,-.14,1.945,1.229,.604,1.624,.007],
       [.104,.346,.819,.198,.034,.185,.288,.061,1.801,1.392,.743,1.536,-.309],
       [.179,.334,.851,.176,.048,.143,.224,.159,1.739,1.281,.701,1.486,-.35],
       [.271,.268,.688,.116,.047,.111,.129,.198,1.558,.897,.601,1.487,-.131],
       [.427,.204,.395,.057,-.011,.088,.067,-.244,1.351,.599,.477,1.562,.166],
       [.593,.132,.28,.032,-.033,.066,.019,-.466,1.362,.526,.382,1.591,.352]],
    // R05 Sweep the wheel from outside the hip across a flat plane.
    6:[[0,-.222,-.579,.099,-.108,.171,-.064,-.961,1.614,.197,.311,1.84,.546],
       [.051,-.146,-.372,.125,-.082,.188,.013,-.915,1.459,.511,.554,1.79,.443],
       [.117,.217,.581,.211,.009,.221,.26,-.141,1.511,1.326,.634,1.626,-.09],
       [.191,.341,.991,.146,.087,.152,.229,.605,1.781,.946,.516,1.371,-.394],
       [.266,.327,1.064,.091,.134,.119,.157,.721,1.926,.598,.459,1.389,-.422],
       [.358,.242,.824,.069,.088,.118,.104,.437,1.881,.49,.424,1.483,-.268],
       [.477,.17,.493,.042,.008,.091,.038,-.067,1.483,.549,.423,1.532,.128],
       [.726,.128,.279,.031,-.041,.063,.026,-.462,1.37,.52,.382,1.589,.354]],
    // R06 The left hand gathers the sky and closes sharply. The body
    // takes the weight of the collapse, leaving the clenched fist high.
    7:[[0,.116,.342,.123,.057,.158,-.042,-.647,1.485,.176,.057,1.957,.511],
       [.109,.176,.512,-.119,.13,.083,-.057,-.914,1.689,.071,.489,2.671,.266],
       [.184,.186,.538,-.151,.146,.077,-.074,-.971,1.756,.126,.558,2.801,.231],
       [.245,.089,.156,-.018,.047,.198,.095,-.881,1.537,.086,.428,2.579,.472],
       [.303,-.077,-.273,.093,-.062,.254,.211,-.743,1.259,.093,.298,2.397,.639],
       [.426,-.118,-.316,.076,-.06,.229,.188,-.708,1.251,.157,.292,2.337,.648],
       [.596,-.073,-.085,.098,-.046,.152,.074,-.523,1.289,.394,.388,1.988,.701],
       [.824,.135,.284,.036,-.037,.068,.023,-.466,1.365,.529,.381,1.596,.358]]
  };
  return {magic,cards,lowered,relaxed,draw,flick,thrust,cut,chop,returnCut,high};
})();
