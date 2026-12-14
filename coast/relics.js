"use strict";

// These are indexed meshes, built from the local Hunyuan runs. One primitive
// and one embedded color map per item, including the back and recessed areas.
async function loadTideRelic(name,decode){
  const bytes=decode(TideRelicGLB[name]);
  const {scene}=await new CoastGLTFLoader().parseAsync(bytes.buffer,"");
  const item=scene.getObjectByName("gear_"+name);
  item.removeFromParent();
  item.castShadow=true;
  item.receiveShadow=true;
  const material=item.material;
  if(material.map)material.map.anisotropy=4;
  // Hold the painted midtones under the trees. Dark leather is diffuse,
  // polished ridges catch a cool sky band and the tide stone keeps a core.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace("#include <roughnessmap_fragment>",`
        #include <roughnessmap_fragment>
        vec3 dye=diffuseColor.rgb;
        float luma=dot(dye,vec3(.27,.63,.10));
        float opal=smoothstep(.032,.19,min(dye.g,dye.b)-1.28*dye.r);
        float hide=smoothstep(.012,.07,dye.r-1.9*dye.g)*(1.-smoothstep(.10,.23,dye.g));
        float polish=smoothstep(.014,.28,luma)*(1.-hide);
        roughnessFactor=mix(.68,.33,max(polish,opal));
      `)
      .replace("#include <metalnessmap_fragment>",`
        #include <metalnessmap_fragment>
        metalnessFactor=.04+.29*polish*(1.-opal);
      `)
      .replace("#include <opaque_fragment>",`
        vec3 eyeDir=normalize(vViewPosition);
        float facing=clamp(abs(dot(normal,eyeDir)),0.,1.);
        float rim=pow(1.-facing,2.8);
        vec3 reflection=reflect(-eyeDir,normal);
        float band=dot(reflection,vec3(.29,.9,.32));
        float glint=.34*exp(-130.*(band-.37)*(band-.37))+.13*pow(abs(band),8.);
        vec3 tint=mix(vec3(.71,.87,1.),vec3(1.,.82,.45),smoothstep(.02,.35,dye.r-dye.b));
        outgoingLight=.78*outgoingLight+(.36+.27*rim)*dye;
        outgoingLight+=tint*(glint+.085*rim)*(.1+.90*polish)+opal*dye*vec3(.21,.53,.50);
        #include <opaque_fragment>
      `);
  };
  return item;
}

async function makeTideRelics(T,hand,decode){
  const items=await Promise.all(["blade","spear","wand"].map(id=>loadTideRelic(id,decode)));
  const mount=new T.Group();
  mount.name="SeaHunter_grip";
  mount.position.set(0,.067,.008);
  mount.add(...items);
  hand.add(mount);
  return mount;
}
