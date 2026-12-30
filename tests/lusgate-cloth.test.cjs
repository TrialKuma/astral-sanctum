"use strict";
const fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const test=require("node:test"),assert=require("node:assert/strict");
const root=path.join(__dirname,"..");

// Load the actual skin, animation clips, coat materials and equipment. Only
// image decoding is stubbed so the suite runs without a canvas or renderer.
async function outfit(name,light){
 const c=vm.createContext({
   Blob,Request,Headers,URL,fetch,TextDecoder,TextEncoder,AbortController,AbortSignal,
   ArrayBuffer,Uint8Array,DataView,console,setTimeout,clearTimeout,performance,
   createImageBitmap:async()=>({width:4,height:4,close(){}}),
   document:{createElement:()=>({}),head:{append(tag){include(tag.src);tag.onload();}}}
 });
 c.window=c.self=c;
 function include(name){new vm.Script(fs.readFileSync(path.join(root,name),"utf8"),{filename:name}).runInContext(c);}
 for(const key of ["vendor/three.file.min","vendor/gltf.file","coast/platform","coast/presentation",
    "coast/armament","coast/knibbs","coast/ric","coast/plorant","coast/plorant-actors","coast/lusgate/cloth"])
   include(key+".js");
 const T=c.RiftFileThree,load=name==="Haart"?c.GrandeRegion.loadRunner:name==="Ric"?c.loadRic:c.loadKnibbs;
 const runner=await load(str=>new Uint8Array(Buffer.from(str,"base64")),light);
 const {actor}=runner;
 const cloth=c.LusgateCloth.create(T);
 const p={x:0,z:0,dirX:0,dirZ:1,travel:0,moving:false,roll:0,shotCd:0};
 const s={player:p,weapon:"blade",time:1};
 return {T,runner,actor,cloth,s,p,c};
}

const clamp=(low,high,x)=>{const t=Math.min(1,Math.max(0,(x-low)/(high-low)));return t*t*(3-2*t);};
const jackets=["coat_backR","coat_frontR","coat_backL","coat_frontL"];
function sampleHem(T,mesh,side,dean){
  const {position:p,skinIndex:j,skinWeight:w}=mesh.geometry.attributes;
  const slots=mesh.skeleton.bones.map(j=>j.name);
  const joint=slots.indexOf((dean?"H_Edge":"coat_back")+side);
  let id=-1;
  for(let i=0;i<p.count;i++)if(j.getX(i)===joint&&w.getX(i)>.75&&(id<0||p.getY(i)<p.getY(id)))id=i;
  assert.ok(id>=0,"实装衣摆应有独立权重");
  const base=new T.Vector4(p.getX(id),p.getY(id),p.getZ(id),1);
  const weights=jackets.map(name=>{
    const key=slots.indexOf(name);
    let sum=0;
    for(let k=0;k<4;k++)if(j.getComponent(id,k)===key)sum+=w.getComponent(id,k);
    return sum;
  });
  return uniforms=>{
    const pt=mesh.getVertexPosition(id,new T.Vector3());
    // Evaluate the uploaded pose deltas at one real hem vertex. The short
    // GPU ripple is deliberately excluded from the directional assertion.
    if(uniforms?.luWind.value.z>.001){
      const seam=clamp(.21,.76,weights.reduce((a,b)=>a+b,0))*clamp(.28,.345,base.y);
      for(const [i,value] of weights.entries())if(value){
        const v=base.clone().applyMatrix4(uniforms.luBend.value[i]);
        pt.addScaledVector(v,value*seam);
      }
    }
    return pt.applyMatrix4(mesh.matrixWorld);
  };
}

for(const [name,label] of [["Knibbs","尼布斯"],["Ric","雷克"],["Haart","哈特蒙斯"]]){
  for(const light of [true,false])test(label+(light?"轻量":"精细")+"衣缘随世界风向摆动，保持动作、握姿、纹理和原阴影",async()=>{
    const {T,runner,actor,cloth,s,p}=await outfit(name,light),dean=name==="Haart";
    const find=n=>actor.getObjectByName(n);
    const mesh=find(dean?"Gilded_bell_sleeves":name==="Ric"?"Violet_jacquard":"ANIM_body_geometry_0");
    const hand=find(dean?"H_HandR":"handR"),boot=find(dean?"H_BootL":"footL");
    const {geometry:g,material:m}=mesh,hook=m.onBeforeCompile,key=m.customProgramCacheKey;
    const initial=g.attributes,watched=Object.values(initial).map(v=>[v,v.version]);
    const depth=mesh.customDepthMaterial;
    const hem=["L","R"].map(side=>sampleHem(T,mesh,side,dean));
    const wind={x:1,z:0,strength:1,time:0};
    const point=n=>n.getWorldPosition(new T.Vector3());
    const match=(a,b)=>assert.ok(a.distanceTo(b)<1e-6);
    const pose=()=>{runner.update(s);actor.updateMatrixWorld(true);};
    pose();
    const origin=hem[0]();
    cloth.update(actor,{...wind,strength:0},.04);
    assert.equal(m.onBeforeCompile,hook);
    actor.updateMatrixWorld(true);match(origin,hem[0]());
    let uniforms;
    for(const side of [0,1]){
      // Stand facing +Z, then turn around and move. Wind keeps blowing +X.
      const dir=side?-1:1;
      for(let j=0;j<40;j++){
        s.time+=1/40;wind.time=s.time;
        p.dirZ=dir;p.moving=!!side;
        if(side){p.z-=.15;p.travel+=.15;actor.position.z=p.z;}
        pose();
        const wrist=point(hand),heel=point(boot),rest=hem[side]();
        cloth.update(actor,wind,.025);actor.updateMatrixWorld(true);
        match(point(hand),wrist);match(point(boot),heel);
        if(!dean&&!uniforms){
          const shader={...T.ShaderLib.standard,uniforms:{}},shadow={...T.ShaderLib.depth,uniforms:{}};
          m.onBeforeCompile(shader);mesh.customDepthMaterial.onBeforeCompile(shadow);
          uniforms=shader.uniforms;
          assert.equal(uniforms.luBend.value.length,4);
          assert.equal(shadow.uniforms.luBend.value,uniforms.luBend.value);
          assert.match(shader.vertexShader,/panelMotion/);
          assert.match(shadow.vertexShader,/panelMotion/);
          if(name==="Knibbs")assert.doesNotMatch(shader.vertexShader+shader.fragmentShader,/coatPoint|float compass/);
        }
        if(j===39){
          const gust=hem[side](uniforms),offset=gust.clone().sub(rest);
          assert.ok(offset.x>.025&&offset.length()<.52,JSON.stringify(offset));
          for(let hold=0;hold<6;hold++)cloth.update(actor,wind,0);
          actor.updateMatrixWorld(true);match(gust,hem[side](uniforms));
        }
      }
    }
    pose();
    const calm=hem[0]();
    for(let j=0;j<30;j++)cloth.update(actor,{...wind,strength:0},1/30);
    actor.updateMatrixWorld(true);match(calm,hem[0](uniforms));
    cloth.update(actor,wind,.1);cloth.update(actor,null,.01);
    actor.updateMatrixWorld(true);match(calm,hem[0](uniforms));
    cloth.update(actor,wind,.1);cloth.dispose();cloth.dispose();
    actor.updateMatrixWorld(true);match(calm,hem[0]());
    assert.equal(mesh.customDepthMaterial,depth);
    assert.equal(m.onBeforeCompile,hook);
    assert.equal(m.customProgramCacheKey,key);
    assert.equal(g.attributes,initial);
    for(const [attribute,version] of watched)assert.equal(attribute.version,version);
  });
}

test("尼布斯快速调头时右后衣片避开抬起的靴子，停步后重新展开",async t=>{
  const {T,runner,actor,cloth,s,p}=await outfit("Knibbs",true);
  t.after(()=>cloth.dispose());
  actor.scale.setScalar(.75);
  const mesh=actor.getObjectByName("ANIM_body_geometry_0");
  const hem=sampleHem(T,mesh,"R",false);
  const wind={x:-Math.SQRT1_2,z:Math.SQRT1_2,strength:1,time:0};
  const dt=1/60;
  let uniforms;
  function travel(speed,seconds){
    const towardShin=[];
    for(let i=0;i<Math.round(seconds/dt);i++){
      p.moving=speed!==0;
      p.dirZ=Math.sign(speed)||1;
      p.z+=speed*dt;p.travel+=Math.abs(speed)*dt;
      s.time+=dt;wind.time=s.time;
      actor.position.z=p.z;
      runner.update(s);actor.updateMatrixWorld(true);
      const rest=hem();
      cloth.update(actor,wind,dt);
      if(!uniforms){
        const shader={...T.ShaderLib.standard,uniforms:{}};
        mesh.material.onBeforeCompile(shader);
        uniforms=shader.uniforms;
      }
      const offset=hem(uniforms).sub(rest),yaw=actor.rotation.y;
      towardShin.push(offset.x*Math.sin(yaw)+offset.z*Math.cos(yaw));
    }
    return towardShin;
  }
  const idle=travel(0,.8),run=travel(6,.8),turn=travel(-6,.20),settle=travel(0,1);
  assert.ok(idle.at(-1)>.015&&settle.at(-1)>.015,"停步后应恢复背风前移");
  assert.ok(run.at(-1)<0&&Math.max(...turn)<0,"迈步和调头时右后衣片应留在靴后");
});
