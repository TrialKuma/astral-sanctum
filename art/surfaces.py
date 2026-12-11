"""Paint sampler used by all rigid meshes. Six seamless swatches share a draw material."""
import math
import struct
import tempfile
import zlib
from functools import lru_cache
from pathlib import Path

import bpy
import numpy as np

TILE = 192
TAU = math.tau
WOOD = {"#815B42","#503D36","#B38659","#735543","#86684B","#756845","#927759","#74614B","#C3A476","#987953"}
STONE = {"#C9B99B","#B7A789","#CCB999","#CEC3A8","#ABA18B","#D7C5A4","#857F70","#E4CEA7","#E5D3A9","#EDD5A6","#A96850"}
CLOTH = {"#E8DCB7","#CC7957","#AD5C4C","#274E5E","#D99766","#C57352"}

def swatch(hex_color, kind, asset):
    if kind == "Light": return 0
    if kind == "Metal": return 4
    c=hex_color.upper()
    if c in WOOD: return 1
    if c in STONE or asset in ("crag","saltpan","kiln"): return 2
    if c in CLOTH: return 3
    if asset in ("pine","grove","reeds","thrift"): return 5
    return 0

@lru_cache(None)
def atlas():
    y,x=np.mgrid[0:TILE,0:TILE]/TILE
    rng=np.random.default_rng(91731)
    grain=rng.normal(0,.012,(TILE,TILE))
    broad=np.sin(TAU*(2*x+y)+np.sin(TAU*y))*np.cos(TAU*(x-2*y))
    small=np.sin(TAU*(9*x+3*y)+1.4*np.sin(TAU*4*y))*np.cos(TAU*(4*x-7*y))
    neutral=.976+.009*broad+grain*.35
    # Grain arcs around knots with dark latewood bands and finer companion fibres.
    kx=(x-.35+.5)%1-.5; ky=(y-.58+.5)%1-.5
    knot=np.exp(-((kx/.13)**2+(ky/.085)**2))
    u=y+.013*np.sin(TAU*x)+.009*np.sin(TAU*(2*x-y))+.044*knot
    ridge=np.exp(-(np.sin(TAU*9*u)/.18)**2)
    wood=.951-.15*ridge-.062*(.5+.5*np.sin(TAU*(39*u+x)))**7-.12*knot+.021*broad+grain*.75
    mineral=.951+.024*broad+.022*small+grain*1.36
    mineral-=.074*(rng.random((TILE,TILE))>.972)
    weave=.958-.069*(.5+.5*np.cos(TAU*31*x))**5-.061*(.5+.5*np.cos(TAU*35*y))**5+.016*broad+grain*.35
    hammered=.965+.020*broad+.017*small+grain*.72-.055*(rng.random((TILE,TILE))>.988)
    needles=.961+.024*broad+.018*small-.045*(.5+.5*np.sin(TAU*(16*x+5*y)+np.sin(TAU*4*y)))**7
    swatches=[neutral,wood,mineral,weave,hammered,needles]
    pixels=np.empty((2*TILE,3*TILE,3),dtype=np.uint8)
    for k,tile in enumerate(swatches):
        v=np.clip(tile,0,1)
        rgb=np.stack((v,v,np.minimum(1,v+.012*(1-v))),axis=-1)
        pixels[(k//3)*TILE:(k//3+1)*TILE,(k%3)*TILE:(k%3+1)*TILE]=(rgb*255+.5).astype(np.uint8)
    def chunk(tag,data):
        return struct.pack(">I",len(data))+tag+data+struct.pack(">I",zlib.crc32(tag+data)&0xffffffff)
    raw=b"".join(b"\0"+line.tobytes() for line in pixels)
    png=b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">2I5B",TILE*3,TILE*2,8,2,0,0,0))+chunk(b"IDAT",zlib.compress(raw,9))+chunk(b"IEND",b"")
    with tempfile.TemporaryDirectory() as folder:
        file=Path(folder)/"Coastal brushwork.png";file.write_bytes(png)
        image=bpy.data.images.load(str(file));image.pack()
        image.filepath="//Coastal brushwork.png"
        return image

def paint_uv(mesh,part):
    uv=mesh.uv_layers.new(name="Brushwork")
    for poly,(tint,kind,_,_) in zip(mesh.polygons,part.paint):
        k=swatch(tint,kind,part.asset.key)
        nx,ny,nz=map(abs,poly.normal)
        axes=(0,1) if nz>=max(nx,ny) else (1,2) if nx>ny else (0,2)
        coords=[(mesh.vertices[j].co[axes[0]],mesh.vertices[j].co[axes[1]]) for j in poly.vertices]
        lo=[min(p[j] for p in coords) for j in (0,1)]
        spans=[max(p[j] for p in coords)-lo[j] for j in (0,1)]
        if k==1 and spans[1]>spans[0]:
            coords=[(v,u) for u,v in coords];lo.reverse();spans.reverse()
        scale=max(1.45 if k==1 else 1.08,1.09*max(spans))
        off=[min((v/scale)%1,.965-span/scale) for v,span in zip(lo,spans)]
        for loop,(u,v) in zip(poly.loop_indices,coords):
            a=.014+off[0]+(u-lo[0])/scale;b=.014+off[1]+(v-lo[1])/scale
            uv.data[loop].uv=((k%3+a)/3,(1-k//3+b)/2)
