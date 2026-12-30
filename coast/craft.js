"use strict";

// Co-packed per-vertex roughness, metal and glow keep an entire facade or
// a road gate on one material, with no extra normal or emissive texture.
function shadeCoastCraft(shader){
  shader.vertexShader="attribute vec4 _finish; varying vec4 vCraft;\n"+shader.vertexShader.replace(
    "#include <begin_vertex>","#include <begin_vertex>\n vCraft=_finish;");
  shader.fragmentShader="varying vec4 vCraft;\n"+shader.fragmentShader
    .replace("#include <color_fragment>","#include <color_fragment>\n diffuseColor.rgb*=1.+2.*vCraft.x;")
    .replace("#include <roughnessmap_fragment>","float roughnessFactor=.94-.64*vCraft.y;")
    .replace("#include <metalnessmap_fragment>","float metalnessFactor=.72*vCraft.z;")
    .replace("#include <emissivemap_fragment>",`
       totalEmissiveRadiance+=diffuseColor.rgb*(vCraft.w*1.8+.28*vCraft.z+.084);
       totalEmissiveRadiance+=vec3(.45,.195,.03)*vCraft.w*vCraft.w;
    `);
}