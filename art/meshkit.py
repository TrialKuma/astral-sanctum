"""Mesh and rigid-part animation tools for the Sunken Bell Isles library.
Blender coordinates are metres, Z up. The front of an asset faces -Y.
"""
import bpy
import math
import random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from functools import lru_cache
import surfaces

TAU = math.tau
sin, cos, pi = math.sin, math.cos, math.pi
WOOD = "#815B42"
DARKWOOD = "#503D36"
PLANK = "#B38659"
STONE = "#C9B99B"
LIGHT = "#E9D9AC"
TEAL = "#387A76"
COPPER = "#BC7950"
BRASS = "#DBAD5E"
IRON = "#43585A"
INK = "#253E46"
CLOTH = "#E8DCB7"
EMBER = "#FFD68A"
SEA = "#80D9CB"

@lru_cache(None)
def rgb(hex_code):
    return tuple(int(hex_code[i:i + 2], 16) / 255 for i in (1, 3, 5))

@lru_cache(None)
def material(kind):
    mat = bpy.data.materials.new("Isles | " + kind)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    paint = mat.node_tree.nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Paint"
    base=paint.outputs["Color"]
    if kind!="Light":
        texture=mat.node_tree.nodes.new("ShaderNodeTexImage")
        texture.image=surfaces.atlas()
        mix=mat.node_tree.nodes.new("ShaderNodeMixRGB")
        mix.blend_type="MULTIPLY";mix.inputs[0].default_value=1
        mat.node_tree.links.new(texture.outputs["Color"],mix.inputs[1])
        mat.node_tree.links.new(base,mix.inputs[2])
        base=mix.outputs[0]
    mat.node_tree.links.new(base,shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = .46 if kind == "Metal" else .84
    if kind == "Metal":
        shader.inputs["Metallic"].default_value = .38
    if kind == "Light":
        mat.node_tree.links.new(paint.outputs["Color"], shader.inputs["Emission Color"])
        shader.inputs["Emission Strength"].default_value = .7
    return mat

class Part:
    """One mesh per rigid joint. A shared painted material replaces per-tile materials."""
    def __init__(self, asset, name, origin=(0, 0, 0)):
        self.asset, self.name, self.origin = asset, name, origin
        self.verts, self.faces, self.paint = [], [], []
        self.kind = "Painted"
        self.object = None

    def solid(self, verts, faces, tint, smooth=False, shades=None):
        base = len(self.verts)
        self.verts.extend(verts)
        for j, face in enumerate(faces):
            self.faces.append(tuple(base + k for k in face))
            self.paint.append((tint, self.kind, smooth, shades[j] if shades else 1))

    def rings(self, rows, tint, smooth=False, cap=True, shade=False):
        n = len(rows[0])
        faces, values = [], []
        for j in range(len(rows) - 1):
            for k in range(n):
                q = (k + 1) % n
                faces.append((j*n+k, j*n+q, (j+1)*n+q, (j+1)*n+k))
                values.append((.88 + .12*(j+1)/(len(rows)-1)) if shade else 1)
        if cap:
            faces.extend([tuple(reversed(range(n))), tuple((len(rows)-1)*n+k for k in range(n))])
            values.extend([.86 if shade else 1, 1])
        self.solid([v for row in rows for v in row], faces, tint, smooth, values)

    def box(self, pos, dims, tint, bevel=.05, rot=0):
        x,y,z=pos
        a,b,h=(v/2 for v in dims)
        e=min(bevel,a*.48,b*.48,h*.48)
        rows=[]
        for height,inset in [(-h,e),(-h+e,0),(h-e,0),(h,e)]:
            w,d=a-inset,b-inset
            c=min(e,w*.45,d*.45)
            xy=[(-w+c,-d),(w-c,-d),(w,-d+c),(w,d-c),(w-c,d),(-w+c,d),(-w,d-c),(-w,-d+c)]
            rows.append([(x+u*cos(rot)-v*sin(rot),y+u*sin(rot)+v*cos(rot),z+height) for u,v in xy])
        self.rings(rows,tint,shade=True)

    def lathe(self, xy, profile, tint, n=24, smooth=True, angle=0, stretch=1):
        x,y=xy
        rows=[[(x+r*cos(k*TAU/n+angle), y+r*stretch*sin(k*TAU/n+angle), z) for k in range(n)] for z,r in profile]
        self.rings(rows,tint,smooth,shade=True)

    def egg(self, pos, dims, tint, n=14, bands=8, smooth=True, tilt=0):
        x,y,z=pos; a,b,h=dims
        rows=[]
        for j in range(bands+1):
            u=pi*(j+.035)/(bands+.07)-pi/2
            row=[]
            for k in range(n):
                ang=TAU*k/n
                ex,ey,ez=a*cos(u)*cos(ang),b*cos(u)*sin(ang),h*sin(u)
                row.append((x+ex,y+ey*cos(tilt)-ez*sin(tilt),z+ey*sin(tilt)+ez*cos(tilt)))
            rows.append(row)
        self.rings(rows,tint,smooth,shade=True)

    def rod(self, start, end, radius, tip, tint, n=8):
        a,b=Vector(start),Vector(end)
        axis=(b-a).normalized()
        ref=Vector((0,0,1)) if abs(axis.z)<.95 else Vector((0,1,0))
        u=axis.cross(ref).normalized(); v=axis.cross(u)
        ring=lambda p,r:[tuple(p+(u*cos(k*TAU/n)+v*sin(k*TAU/n))*r) for k in range(n)]
        self.rings([ring(a,radius),ring(b,max(tip,.002))],tint,True)

    def tube(self, pts, r, tint, n=6):
        for a,b in zip(pts,pts[1:]):
            self.rod(a,b,r,r,tint,n)

    def hoop(self, center, radius, thickness, tint, axis="Z", n=32, tube=7):
        x,y,z=center; rows=[]
        for j in range(n+1):
            a=TAU*j/n
            row=[]
            for k in range(tube):
                b=TAU*k/tube; d=radius+thickness*cos(b)
                u,v,w=d*cos(a),d*sin(a),thickness*sin(b)
                if axis=="Y": v,w=-w,v
                elif axis=="X": u,w=w,-u
                row.append((x+u,y+v,z+w))
            rows.append(row)
        self.rings(rows,tint,True,cap=False)

    def cloth(self, fn, cols, rows, tint):
        verts=[fn(u/cols,v/rows) for v in range(rows+1) for u in range(cols+1)]
        faces=[]
        for v in range(rows):
            for u in range(cols):
                a=v*(cols+1)+u
                faces.append((a,a+1,a+cols+2,a+cols+1))
        self.solid(verts,faces,tint,True)

    def finish(self):
        if self.object: return self.object
        mesh=bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.verts,[],self.faces)
        mesh.update()
        slots={}
        for _,kind,_,_ in self.paint:
            if kind not in slots:
                slots[kind]=len(slots)
                mesh.materials.append(material(kind))
        colors=mesh.color_attributes.new(name="Paint",type="BYTE_COLOR",domain="CORNER")
        for face,(tint,kind,smooth,value) in zip(mesh.polygons,self.paint):
            face.material_index=slots[kind]; face.use_smooth=smooth
            color=tuple(min(1,c*value) for c in rgb(tint))+(1,)
            for idx in face.loop_indices:
                colors.data[idx].color_srgb=color
        surfaces.paint_uv(mesh,self)
        ob=bpy.data.objects.new(self.name,mesh)
        self.asset.collection.objects.link(ob); ob.parent=self.asset.root; ob.location=self.origin
        self.object=ob
        return ob

class Asset:
    def __init__(self,key,index):
        self.key=key
        self.collection=bpy.data.collections.new(key)
        bpy.context.scene.collection.children.link(self.collection)
        self.root=bpy.data.objects.new("lib_"+key,None)
        self.collection.objects.link(self.root)
        self.root.empty_display_size=.25
        self.root.location=((index%6)*12,(index//6)*13,0)
        self.parts=[]
    def part(self,name="Body",origin=(0,0,0)):
        p=Part(self,self.key+"_"+name,origin); self.parts.append(p); return p
    def finish(self):
        verts,faces=[],[]
        for p in self.parts:
            ob=p.finish();start=len(verts)
            verts.extend(v.co+ob.location for v in ob.data.vertices)
            faces.extend([i+start for i in face] for face in p.faces)
        # Bake soft contact shading into the paint. Rigid animated joints keep
        # their own meshes while taking occlusion from the figure in its rest pose.
        tree=BVHTree.FromPolygons(verts,faces)
        samples=[]
        for k in range(9):
            z=(k+.5)/9;r=(1-z*z)**.5
            samples.append((r*cos(k*2.39996),r*sin(k*2.39996),z))
        for p in self.parts:
            ob=p.object;mesh=ob.data;shade=[]
            for vertex in mesh.vertices:
                n=vertex.normal
                u=n.cross(Vector((0,1,0)) if abs(n.y)<.85 else Vector((1,0,0))).normalized()
                v=n.cross(u);origin=vertex.co+ob.location+n*.025;occ=0
                for x,y,z in samples:
                    hit=tree.ray_cast(origin,u*x+v*y+n*z,1.65)[3]
                    if hit is not None:occ+=max(0,1-hit/1.65)
                shade.append(1-.34*occ/len(samples))
            paint=mesh.color_attributes["Paint"].data
            for loop in mesh.loops:
                i=loop.index;r,g,b,alpha=paint[i].color_srgb
                f=shade[loop.vertex_index];paint[i].color_srgb=(r*f,g*f,b*(.10+.90*f),alpha)

def animate(part, clip, axis, angles, frames=(1,7,13,19,25), linear=False):
    ob=part.finish()
    for frame,value in zip(frames,angles):
        ob.rotation_euler[axis]=value
        ob.keyframe_insert(data_path="rotation_euler",frame=frame,group=clip)
    action=ob.animation_data.action
    action.name=part.name+" | "+clip
    if linear:
        for fcurve in action.fcurves:
            for p in fcurve.keyframe_points: p.interpolation="LINEAR"
    track=ob.animation_data.nla_tracks.new(); track.name=clip
    track.strips.new(clip,1,action)
    ob.animation_data.action=None
    ob.rotation_euler[axis]=0

def wheel(part,name,axis=2):
    animate(part,name,axis,[0,pi/2,pi,3*pi/2,TAU],(1,49,97,145,193),True)
