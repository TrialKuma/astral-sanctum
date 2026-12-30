"use strict";

// Shaleclaw's two ecotypes use the same UV atlas, opaque skin and program.
// The packed byte follows the actual painted islands: 0 hide, 192 crystal,
// 193..255 distance into a main vein. No extra surface or framebuffer pass.
globalThis.WildOre=(()=>{
  const bound=new WeakMap();
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};

  // Refine coarse vertices with the painted UV sample already read by Three.
  // Keep the dark gaps between the chisels, the gold seams and all bare slate.
  const surface=`
    vec3 orePaint=diffuseColor.rgb;
    float orePeak=max(orePaint.b,orePaint.r);
    // At normal map scale a shoulder is a handful of pixels across. Broaden
    // its mineral lip as the colour mip fades, continuously across both LODs.
    vec3 oreDx=dFdx(vViewPosition),oreDy=dFdy(vViewPosition);
    float oreSmall=smoothstep(.000155,.00108,min(dot(oreDx,oreDx),dot(oreDy,oreDy)));
    float oreViolet=min((orePaint.b-orePaint.g)/(orePaint.b+.024),
                        (orePaint.r-orePaint.g)/(orePaint.r+.027)*1.65);
    float oreArea=smoothstep(.022,.44-.19*oreSmall,vOre.w)
                  *smoothstep(.09-.052*oreSmall,.405-.16*oreSmall,oreViolet);
    float oreValue=sqrt(orePeak);
    // The low LOD crosses the eye sockets with only a few triangles. Match
    // the muzzle exclusion to the actual 2.38 m scan, before skinning.
    float oreX=abs(vOre.x);
    float oreMuzzle=(1.-smoothstep(.301,.371,oreX))*smoothstep(.39,.47,vOre.z)
                    *(1.-smoothstep(.98,1.045,vOre.y));
    float oreRind=smoothstep(.52,.71,vOre.y)*(1.-smoothstep(.13,.39,vOre.z));
    float oreRim=smoothstep(1.142,1.292,vOre.y+.715*abs(oreX-.65)+.118*oreSmall);
    float oreRidge=max(oreRim,smoothstep(.259,.38,oreValue+.058*oreSmall));
    oreArea*=(1.-oreMuzzle)*mix(1.,oreRidge,oreRind);
    // The vertex bake has a conservative gap where the shoulder meets the
    // ear. Continue the inlay only through highly violet pixels on the cut,
    // ending behind the face. Do not extend the charged vein into this gap.
    if(oreCopper>.5 && oreX<.51 && vOre.y>.605 && vOre.z<.655){
      float root=smoothstep(.052,.127,oreX)*(1.-smoothstep(.39,.51,oreX))
                 *smoothstep(.605,.70,vOre.y)*smoothstep(.15,.31,vOre.z)
                 *(1.-smoothstep(.585,.655,vOre.z));
      float mineral=smoothstep(.285,.49,oreViolet)*smoothstep(.187,.295,oreValue)
                    *smoothstep(.53,.81,orePaint.b/(orePaint.r+.006));
      oreArea=max(oreArea,root*mineral);
    }
    // Only the internal contour in the source painting catches the windup.
    float oreBand=abs(oreValue-mix(.52,.338,oreRind));
    float oreCore=smoothstep(.758,.97,vOre.w)*(1.-smoothstep(.016,.081,oreBand));
    float oreChisel=(1.-smoothstep(.47,.62,vOre.y))*smoothstep(.42,.65,vOre.z);
    oreCore=max(oreCore,oreChisel*smoothstep(.51,.78,vOre.w)*smoothstep(.62,.79,oreValue));
    float orePatina=0.,oreFleck=0.;
    float oreWear=(1.-oreSmall)*smoothstep(.022,.162,fwidth(oreValue));
    diffuseColor.rgb+=oreArea*oreRind*(orePaint*.78+vec3(.054,.009,.116))
                      *(1.+oreSmall*.83);
    if(oreArea>0. && oreCopper>.5){
      // Copper pass 02: two uneven seams curve with each shoulder plate.
      // The local cut and all its small irregularities come from the same
      // painted atlas. At the paw, the veins follow the paired chisel axes.
      float grade=oreValue+oreRind*(.124+.055*oreSmall);
      float arch=oreX-.676;
      float layer=vOre.y+.98*arch*arch+.138*vOre.z;
      // Heights of the two actual breaks on the bind-pose scan. Small chips
      // and the exposed rims follow contrast in the existing UV sample.
      float chip=2.*abs(fract(7.69*oreX-2.43*vOre.z+1.14*vOre.y
                               +.85*oreValue+.37*oreViolet)-.5);
      float fault=.047*(oreValue-.46)+.024*(oreViolet-.61)
                 +.012*(chip-.5)*(1.-oreSmall);
      float thickness=.009+.013*chip+.006*oreWear+.007*oreSmall;
      float lower=abs(layer-1.064+fault)-thickness;
      float upper=abs(layer-1.200-.70*fault)-thickness*(.53+.29*chip);
      float seam=min(lower,upper);
      float bevel=.0035+.016*oreSmall;
      float metal=1.-smoothstep(-bevel,bevel,seam);
      float split=abs(seam-.007-.009*chip);
      float hairline=(1.-smoothstep(.0011,.0048,split))
                     *smoothstep(.26,.78,chip)*(1.-oreSmall);
      metal=max(metal,hairline);
      oreFleck=max(hairline,metal*oreWear)* (1.-oreChisel);
      float blade=abs(oreX-(vOre.x<0. ? .621 : .552)+.065*(vOre.z-.86));
      float bladeVein=abs(blade-.103+fault*.44);
      float tip=max(smoothstep(.912,1.061,vOre.z),1.-smoothstep(.006,.024,bladeVein));
      orePatina=1.-mix(metal,tip,oreChisel);
      vec3 jade=mix(vec3(.004,.092,.063),vec3(.014,.53,.308),
                    smoothstep(.19,.614,grade));
      jade=mix(jade,vec3(.327,.93,.632),smoothstep(.568,.923,grade));
      vec3 bronze=mix(vec3(.27,.047,.011),vec3(.89,.282,.042),
                      smoothstep(.20,.615,grade));
      bronze=mix(bronze,vec3(1.,.71,.30),smoothstep(.60,.91,grade));
      bronze*=mix(.64+.46*chip,1.,max(oreSmall,oreChisel));
      bronze=mix(bronze,vec3(1.,.47,.082),oreFleck*.84);
      diffuseColor.rgb=mix(orePaint,mix(bronze,jade,orePatina),oreArea);
    }
    roughnessFactor=mix(roughnessFactor,.29-.085*oreValue+.041*orePatina,oreArea);
  `;

  // A little of each real triangle normal remains under the rounded scan.
  // The fracture planes are fixed in bind space. Only their *inner* image
  // shifts with the view. Fade subpixel lines before they can shimmer.
  const facets=`
    vec3 oreFace=cross(oreDx,oreDy);
    oreFace*=inversesqrt(max(dot(oreFace,oreFace),1.e-20));
    // Three has already oriented the smooth normal for DOUBLE_SIDED.
    // Screen derivatives point at the viewer on both sides of a thin plate.
    if(dot(oreFace,normal)<0.)oreFace=-oreFace;
    normal=normalize(mix(normal,oreFace,.24*oreArea));
    // Bend the submerged cleavage around the painted inclusions. A second
    // oblique plane breaks it into chips instead of drawing a crosshatch.
    float oreChip=dot(vOre.xyz,vec3(-1.77,3.51,4.26));
    float orePlane=dot(vOre.xyz,vec3(2.56,4.19,-1.05))
                 +.32*abs(fract(oreChip*.69)-.5)+.18*oreValue+.045*oreViolet;
    float oreWidth=fwidth(orePlane);
  `;
  const finish=`
    if(oreArea>.001){
      vec3 oreEye=normalize(vViewPosition);
      vec3 oreRay=inverseTransformDirection(reflect(-oreEye,normal),viewMatrix);
      float oreEdge=1.-clamp(dot(oreEye,normal),0.,1.);
      oreEdge*=oreEdge;
      float oreSun=pow(max(0.,dot(oreRay,normalize(vec3(.46,.82,-.31)))),23.);
      float oreSky=smoothstep(.08,.75,oreRay.y);
      float oreSlab=abs(fract(orePlane+.115*oreRay.x+.087*oreRay.z)-.5);
      float oreLine=(1.-smoothstep(.004,.022+oreWidth*.55,oreSlab))
                    *(1.-smoothstep(.04,.36,oreWidth));
      float oreBreak=oreLine*smoothstep(.08,.34,abs(fract(oreChip+.27*oreValue)-.5));
      vec3 oreHue=diffuseColor.rgb/max(.025,max3(diffuseColor.rgb));
      vec3 oreTint=mix(oreHue,vec3(1.),.36-.165*oreSmall-.071*orePatina);
      vec3 oreLit=max(vec3(0.),outgoingLight-totalEmissiveRadiance);
      float oreLight=smoothstep(.005,.21-.128*oreSmall,max3(oreLit));
      float oreLift=.017+.043*oreSky+.21*oreSun+.12*oreEdge;
      oreLift+=oreSmall*(.042+.066*oreRind+.022*oreRim);
      float oreLayer=.78+.13*smoothstep(.07,.43,oreSlab)+.12*oreSky;
      vec3 oreBody=oreLit*oreLayer+oreTint*oreLight*(oreLift+.103*oreBreak+.086*oreFleck);
      oreBody+=oreTint*oreCore*oreCharge*(.175+.105*oreBreak);
      outgoingLight=mix(outgoingLight,oreBody+totalEmissiveRadiance,oreArea);
    }
  `;

  function dress(T,mesh,tier,ecotype){
    const material=mesh?.material,mask=mesh?.geometry?.attributes?.oreMask;
    if(!material)return false;
    const prev=bound.get(material);
    if(!material.map||!mask?.normalized||mask.itemSize!==1||!mask.count||
        Object.prototype.toString.call(mask.array)!=="[object Uint8Array]"||
        mask.count!==mesh.geometry.attributes.position?.count||!mask.array.some(Boolean)){
      prev?.remove();
      return false;
    }
    const copper=ecotype==="copper"?1:0;
    if(prev){prev.oreCopper.value=copper;return true;}
    const before=material.onBeforeCompile,key=material.customProgramCacheKey,side=material.side;
    const name="wild-ore-6:"+key.call(material);
    const oreCharge={value:0},oreCopper={value:copper};
    function compile(shader,renderer){
      before.call(this,shader,renderer);
      Object.assign(shader.uniforms,{oreCharge,oreCopper});
      shader.vertexShader="attribute float oreMask; varying vec4 vOre;\n"+shader.vertexShader
        .replace("#include <begin_vertex>","#include <begin_vertex>\n vOre=vec4(position,oreMask);");
      shader.fragmentShader="uniform float oreCharge,oreCopper; varying vec4 vOre;\n"+shader.fragmentShader
        .replace("#include <roughnessmap_fragment>","#include <roughnessmap_fragment>\n"+surface)
        .replace("#include <metalnessmap_fragment>","#include <metalnessmap_fragment>\n metalnessFactor=mix(metalnessFactor,.21*oreCopper*(1.-orePatina),oreArea);")
        .replace("#include <normal_fragment_maps>","#include <normal_fragment_maps>\n"+facets)
        .replace("#include <opaque_fragment>",finish+"\n#include <opaque_fragment>");
    }
    const cache=()=>name;
    function remove(){
      if(material.onBeforeCompile===compile)material.onBeforeCompile=before;
      if(material.customProgramCacheKey===cache)material.customProgramCacheKey=key;
      if(side!==T.DoubleSide&&material.side===T.DoubleSide)material.side=side;
      material.removeEventListener("dispose",remove);
      bound.delete(material);
      material.needsUpdate=true;
    }
    bound.set(material,{oreCharge,oreCopper,remove});
    // WildFauna preserves the source's double-sided plates. Standalone
    // viewers may still supply a default single-sided material.
    if(side!==T.DoubleSide)material.side=T.DoubleSide;
    material.onBeforeCompile=compile;
    material.customProgramCacheKey=cache;
    material.addEventListener("dispose",remove);
    material.needsUpdate=true;
    return true;
  }

  function update(mesh,m,t,s){
    const state=bound.get(mesh?.material);
    if(!state)return 0;
    let light=0;
    if(m?.warn&&Number.isFinite(t)&&m.windup>0&&!m.dead&&!(m.broken>0)&&!(m.flash>0)&&
       !(s?.hit>0||s?.flash>0||s?.broken>0||s?.death>0)){
      const left=m.action?.release==null?m.windup:Math.min(m.windup,m.action.release-t);
      const tail=Math.min(.41,(m.warn.duration||m.action?.duration||1)*.48);
      if(left>0&&left<tail){
        const rise=smooth((tail-left)/(.67*tail));
        light=rise*Math.max(0,Math.min(1,s?.charge??1))||0;
      }
    }
    state.oreCharge.value=light;
    return light;
  }
  return Object.freeze({dress,update});
})();
