"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");

test("内陆池塘逐顶点沿用原地形与水位，岸边和深水都有连续水深",()=>{
  const {Coast,ctx}=require("./helpers/campaign.cjs")({hero:"knibbs"});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../coast/scenery.js"),"utf8"),ctx);
  const {groups}=ctx.generateScenery().landscape;
  const key=(v,j)=>v[j]+","+v[j+2];
  assert.ok(groups.some(g=>g.kind==="water"&&!g.zone),"外海应继续单独渲染");
  for(const [zone,basins] of Object.entries(Coast.pools)){
    const ground=groups.find(g=>g.zone===zone&&g.kind==="ground");
    const ponds=groups.filter(g=>g.zone===zone&&g.kind==="pond");
    assert.equal(ponds.length,basins.length);
    assert.equal(ground.bank.length,ground.vertices.length/3);
    const heights=new Map();
    for(let j=0;j<ground.vertices.length;j+=3)heights.set(key(ground.vertices,j),ground.vertices[j+1]);
    for(const {vertices,uvs,normals} of ponds){
      let dry=false,shallow=false,deep=false;
      for(let j=0,k=0;j<vertices.length;j+=3,k+=2){
        const level=vertices[j+1],depth=uvs[k],bed=heights.get(key(vertices,j));
        assert.equal(level,Math.fround(.76));
        assert.ok(Math.abs(level-depth-bed)<1e-6,"水深与实际渲染的地形不符");
        assert.equal(normals[j+1],1,"水面三角形翻面");
        dry||=depth<0;shallow||=depth>0&&depth<.43;deep||=depth>.5;
      }
      assert.ok(dry&&shallow&&deep,zone+" 的岸边没有跨越实际水线");
    }
  }
});
