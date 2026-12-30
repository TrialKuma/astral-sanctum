import {gzipSync} from "node:zlib";

// Keep the classic script scope and order. In particular list-b replaces
// the arch record after list has created the shared packet table.
export function lusgatePlans(read,emit,district){
  const source=name=>read("coast/lusgate/"+name+".js");
  const scripts=["scene","clouds","aqueduct","layout","town","streets","civic","trim","chime",
    "drapes","returns","fixtures","neighbors","interiors","mesh/list","street-lod","mesh/list-b"];
  const script=emit("lusgate-plans","js",Buffer.from(scripts.map(source).join("\n;\n")));
  // The remaining scripts each assign one JSON literal. Ship the literals
  // as data so the browser can stream them without executing fetched text.
  const fields={"sky.jpg":"LusgateSky","paving-map":"LusgatePaving",levels:"LusgateLevels",
    leaves:"LusgateLeaves","street-indices":"LusgateStreetLevels"};
  const surfaces={};
  for(const [file,name] of Object.entries(fields)){
    const text=source("mesh/"+file).replace(/^\s*(?:\/\/[^\n]*\n\s*)*/,"").trimEnd();
    const prefix="window."+name+"=";
    if(!text.startsWith(prefix)||!text.endsWith(";"))throw Error("Unexpected Lusgate surface "+file);
    surfaces[name]=JSON.parse(text.slice(prefix.length,-1));
  }
  // A travel mesh uses a different vertex table. Its full-detail index
  // stream is redundant at first paint. Keep the original shared fittings.
  if(district){
    const keep=new Set(["lu-pergola","ivy","urn","flight"]);
    for(const levels of [surfaces.LusgateLevels,surfaces.LusgateStreetLevels]){
      for(const key of Object.keys(levels))if(district[key]?.detail&&!keep.has(key))delete levels[key];
    }
  }
  const packet=gzipSync(JSON.stringify(surfaces),{level:7});
  return {script,url:emit("lusgate-surfaces","bin",packet),bytes:packet.length};
}
