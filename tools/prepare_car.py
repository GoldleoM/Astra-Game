"""Use Blender 5 to rig the SDC SVJ for Astra. The source is CC BY 4.0."""
import bpy, os, tempfile, bmesh
from math import pi
from mathutils import Matrix, Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(tempfile.gettempdir(),'astra-784e465.glb'))
scene=bpy.context.scene
objects=[o for o in scene.objects if o.type=='MESH']
def split(o,side):
    mesh=o.data.copy()
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if side*v.co.x<0],context='VERTS')
    bm.to_mesh(mesh);bm.free()
    return mesh
def add(name,mesh):
    out=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(out)
    return out
for o in objects:
    name=o.parent.name
    mat=o.data.materials[0].name
    matrix=o.matrix_world.copy()
    tag='panel'
    if 'WheelFr' in name or 'BrakeFr' in name:
        center=matrix.translation
        side=1 if center.x>0 else -1
        if name.startswith('Wheel'):
            matrix=Matrix.Translation(center)@Matrix.Rotation(.28 if side>0 else .294,4,'Z')@Matrix.Translation(-center)@matrix
        tag=('spin' if name.startswith('Wheel') else 'brake')+('FL' if side>0 else 'FR')
    o.parent=None
    o.matrix_world=Matrix.Identity(4)
    o.data.transform(Matrix.Rotation(pi,4,'Z')@matrix)
    if name.startswith('WheelRear'):
        add('spinRL_'+mat,split(o,-1))
        add('spinRR_'+mat,split(o,1))
        bpy.data.objects.remove(o,do_unlink=True)
    elif name.startswith('BrakeRear'):
        o.name='brakeRL_'+mat
        duplicate=add('brakeRR_'+mat,o.data.copy())
        duplicate.data.transform(Matrix.Diagonal((-1,1,1,1)))
        duplicate.data.flip_normals()
    else:
        if name.startswith('Taillights'):tag='tail'
        if name.startswith('EngineHood'):tag='cover'
        if name.startswith('Door'):tag='door'
        o.name=tag+'_'+mat
for o in list(scene.objects):
    if o.type!='MESH':bpy.data.objects.remove(o,do_unlink=True)
bpy.context.view_layer.update()
for o in scene.objects:
    if 'WheelTire' in o.name or 'brakeF' in o.name:
        pts=[Vector(p) for p in o.bound_box]
        print(o.name,'CENTER',sum(pts,Vector())/8,o.dimensions)
bpy.ops.export_scene.gltf(filepath=os.path.abspath('assets/svj.glb'),export_format='GLB',export_materials='PLACEHOLDER',export_texcoords=True,export_normals=True,export_copyright='Lamborghini Aventador SVJ SDC ( FREE ) by SDC PERFORMANCE, CC BY 4.0, https://sketchfab.com/3d-models/lamborghini-aventador-svj-sdc-free-784e4656aca649cca55d6b18740a19b2. Astra adaptation.')

