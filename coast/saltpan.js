"use strict";

// Keep both Isles UV atlases and instance transforms intact. The source paint
// is shared with houses, boats and trees, so never alter the library materials.
function createSaltWorks(library){
  const time={value:0};
  let bed,crust;
  function finish(shader){
    shader.uniforms.saltTime=time;
    // Isolate all four bevel heights of the brine. The rails and stone
    // overlap in Y but none of their vertices share these levels.
    shader.vertexShader="varying vec4 vPan; varying float vBed;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vPan=vec4(position,dot(instanceMatrix[3].xz,vec2(.23,.17)));
      float y=position.y;
      vBed=position.z<1.51&&(abs(y-.095)<.001||abs(y-.1166)<.001||
           abs(y-.1634)<.001||abs(y-.185)<.001)?1.:0.;
    `);
    shader.fragmentShader=`
      varying vec4 vPan;
      varying float vBed;
      uniform float saltTime;
      float brineHash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float brineNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(brineHash(i),brineHash(i+vec2(1.,0.)),f.x),
                   mix(brineHash(i+vec2(0.,1.)),brineHash(i+1.),f.x),f.y);
      }
    `+shader.fragmentShader.replace("#include <color_fragment>",`
      float paint=dot(diffuseColor.rgb,vec3(.30,.53,.17));
      #include <color_fragment>
      vec3 p=vPan.xyz;
      float panShine=0.,panFrost=0.,panGlint=0.;
      vec2 uv=p.xz+vPan.w;
      if(vBed>.5){
        float cell=floor((p.x+1.)*.5);
        vec2 inset=vec2(.895,1.5)-abs(p.xz-vec2(2.*cell,0.));
        float edge=min(inset.x,inset.y);
        float cloud=brineNoise(uv*3.3);
        float flake=brineNoise(uv*20.);
        float grain=brineNoise(uv*85.);
        float syrup=clamp(.48+.23*cell+.68*(cloud-.5)+.19*sin(vPan.w),0.,1.);
        vec3 rose=mix(vec3(.92,.57,.47),vec3(.69,.205,.245),syrup);
        float shelf=.018+.07*flake+.2*cloud*cloud+.062*grain;
        float beach=edge-shelf-.09*max(0.,.4-max(inset.x,inset.y));
        panFrost=1.-smoothstep(-.033,.025,beach);
        panFrost=max(panFrost,.82*smoothstep(.73,.88,flake*.66+cloud*.2+grain*.14));
        vec2 drift=uv*vec2(3.8,23.)+vec2(.025,-.22)*saltTime;
        float wave=brineNoise(drift+vec2(.2,cloud*1.6));
        float ripple=brineNoise(uv*vec2(2.6,44.)+vec2(cloud,wave+saltTime*.28));
        float lip=smoothstep(.01,.19,edge);
        panShine=(1.-panFrost)*lip;
        panGlint=panShine*(.49*smoothstep(.66,.78,ripple*.62+wave*.38)
                  +.24*smoothstep(.72,.82,wave)+.10*(1.-cloud));
        vec3 brine=rose*(.67+.25*paint+.17*wave+.09*ripple);
        brine=mix(brine,vec3(.83,.89,.97),.3*wave*wave+.15*(1.-lip));
        vec3 halite=mix(vec3(.64,.54,.49),vec3(1.,.966,.92),.15+.65*grain+.2*flake);
        diffuseColor.rgb=mix(brine,halite,panFrost);
      }else if(p.z>1.93||p.y>.9&&p.z>1.9&&abs(p.x)<.51&&p.y<1.6){
        diffuseColor.rgb*=1.6;
      }else if(p.y>.13||p.z>1.67){
        vec2 axis=p.z>1.67&&p.y<1.6?p.yx:p.xy;
        float knot=brineNoise(axis*vec2(3.,21.)+vPan.w);
        float fibre=brineNoise(axis*vec2(5.,86.)+vec2(0.,knot*1.8)+vPan.w);
        float wet=1.-smoothstep(.18,.31,p.y+.032*knot);
        diffuseColor.rgb*=.71+knot*.42+fibre*.44-.52*wet;
        panShine=.32*wet;
        float line=(1.-smoothstep(.008,.033,abs(p.y-.205)))*smoothstep(.36,.8,fibre);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.77,.67),line);
      }else{
        float grit=brineNoise((uv+p.y)*36.);
        float tide=smoothstep(.025,.125,p.y+.055*(grit-.4));
        diffuseColor.rgb*=.43+.6*tide+.22*grit;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.92,.865,.795),tide*smoothstep(.32,.78,grit));
      }
    `).replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.24,panShine);
    `).replace("#include <opaque_fragment>",`
      float skim=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
      outgoingLight+=vec3(.8,.91,1.)*(panGlint+.24*skim*skim*panShine)+.05*panFrost;
      #include <opaque_fragment>
    `);
  }
  function dress(group,list){
    for(const batch of group.children){
      if(!bed){
        bed=batch.material.clone();
        bed.name="Salt works / rose brine";
        bed.onBeforeCompile=finish;
        bed.customProgramCacheKey=()=>"isles-salt-brine-1";
      }
      batch.material=bed;
    }
    // Use the existing faceted salt-island crystals at the evaporating
    // corners. Keep the centres and the full path between posts clear.
    const grains=[];
    for(const p of list){
      const {x,y,z,scale:s,yaw}=p,c=Math.cos(yaw),t=Math.sin(yaw);
      for(const lane of [-2,0,2])for(const side of [-1,1]){
        const sign=Math.sin(x+lane*2.15+side*1.3)>0?1:-1;
        for(let j=0;j<4;j++){
          const u=lane+side*(.81-(j===2?.17:.02)),v=sign*(1.22-[0,.17,.07,.3][j]);
          const size=(.082+.027*Math.sin(x*2+lane+side*3+j))*(j===0?1.42:j===3?.54:1);
          grains.push({x:x+s*(u*c+v*t),z:z+s*(v*c-u*t),y:y+.169*s,scale:size*s,yaw:yaw+j*1.34+lane+side});
        }
      }
    }
    const deposits=library.instances("crystal",grains);
    for(const batch of deposits.children){
      if(!crust){
        crust=batch.material.clone();
        crust.name="Salt works / halite";
        crust.vertexColors=false;
        crust.color.set("#fff5f3");
        crust.emissive.set("#58434b");
        crust.roughness=.29;
      }
      batch.material=crust;
    }
    group.add(deposits);
  }
  return {dress,time};
}
