"""Run with Blender --background --python-exit-code 1 --python art/build_library.py."""
import base64
import json
import math
import re
import sys
import struct
import tempfile
from pathlib import Path

import bpy
from mathutils import Euler

here = Path(__file__).resolve().parent
root = here.parent
sys.path.insert(0, str(here))
sys.dont_write_bytecode = True
import landmarks as town
import wildlife as wild
from meshkit import Asset

def classic_loader():
    # The game can run directly from disk. Bind the vendored ES module's own
    # loader to the same r180 classic Three.js build used by the renderer.
    addons = root / "vendor" / "addons"
    loader = (addons / "loaders/GLTFLoader.js").read_text(encoding="utf-8")
    utils = (addons / "utils/BufferGeometryUtils.js").read_text(encoding="utf-8")
    fn = re.search(r"^function toTrianglesDrawMode\(.*?^\}", utils, re.M | re.S).group()
    loader = re.sub(r"import \{(.*?)\} from '../../three.module.min.js';",
                    r"const {\1, TrianglesDrawMode } = window.RiftFileThree;", loader, count=1, flags=re.S)
    loader = loader.replace("import { toTrianglesDrawMode } from '../utils/BufferGeometryUtils.js';",fn)
    loader = loader.replace("export { GLTFLoader };","window.CoastGLTFLoader = GLTFLoader;")
    (root/"vendor/gltf.file.js").write_text("// Three.js r180 - MIT, see vendor/LICENSE.\n(() => {\n" +loader+"\n})();\n",encoding="utf-8")

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.render.fps=24;scene.frame_start=1;scene.frame_end=193
    entries=[
        ("beacon",town.beacon),("cottage",town.cottage),("market",town.market),("skiff",town.skiff),
        ("mill",town.mill),("belfry",town.belfry),("saltpan",town.pump),("kiln",town.kiln),
        ("orrery",town.orrery),("lantern",town.lantern),("cargo",town.cargo),("crane",town.crane),
        ("pine",wild.pine),("grove",lambda a:wild.pine(a,True)),("crag",wild.crag),
        ("thrift",wild.plants),("reeds",lambda a:wild.plants(a,True)),("crystal",wild.crystal),
        ("pilot",wild.hunter),("crab",wild.crab),("bellcrab",lambda a:wild.crab(a,True)),("stag",wild.stag),
        ("snail",wild.snail),("ray",wild.ray),("skipper",lambda a:wild.ray(a,True)),("brute",wild.golem),
        ("keeper",lambda a:wild.golem(a,True)),("warden",wild.warden),
        ("nets",town.nets),("minecart",town.minecart),("logpile",town.logpile)]
    for index,(key,model) in enumerate(entries):
        asset=Asset(key,index);model(asset);asset.finish()
        asset.collection.asset_mark()
    scene.frame_set(1)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=="VIEW_3D":
                space=area.spaces.active;space.shading.color_type="VERTEX"
                space.shading.show_cavity=True;space.overlay.show_extras=False
                space.region_3d.view_rotation=Euler((math.radians(48),0,math.radians(-16))).to_quaternion()
                space.region_3d.view_distance=85;space.region_3d.view_location=(29,24,1)
                space.region_3d.view_perspective="ORTHO"
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(here/"Sunken_Bell_Isles.blend"),compress=True)

def export_library():
    bpy.context.scene.frame_set(1)
    output=root/"coast"/"assets";output.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/"isles.glb"
        bpy.ops.export_scene.gltf(filepath=str(file),export_format="GLB",export_yup=True,export_vertex_color="ACTIVE",
            export_animations=True,export_animation_mode="NLA_TRACKS",export_force_sampling=True,
            export_frame_step=2,export_cameras=False,export_lights=False)
        binary=file.read_bytes()
    header=struct.unpack_from("<I",binary,12)[0]
    manifest=json.loads(binary[20:20+header])
    encoded=base64.b64encode(binary).decode("ascii")
    with tempfile.NamedTemporaryFile(mode="w",dir=output,delete=False,encoding="ascii") as target:
        target.write("// Blender glTF binary, embedded for offline file:// playback.\nconst CoastGLB = \""+encoded+"\";\n")
    Path(target.name).replace(output/"isles.glb.js")
    classic_loader()
    roots=[n for n in manifest["nodes"] if n.get("name","").startswith("lib_")]
    print("COAST_LIBRARY",len(roots),"assets;",len(binary),"GLB bytes;",[(c["name"],len(c["channels"])) for c in manifest["animations"]])

if __name__ == "__main__":
    if "--export-only" not in sys.argv:
        build()
    export_library()
