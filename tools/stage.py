"""Blender authoring adapters. Outputs stay in tools/.studio until reviewed."""
import argparse
import bpy
import json
import sys
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("source", choices=["infinigen", "blosm", "trellis", "triposg", "partcrafter",
                                       "humanoit", "mpfb2", "mesh2motion", "dream"])
parser.add_argument("--file", type=Path)
parser.add_argument("--motion", type=Path)
parser.add_argument("--bones", type=Path)
parser.add_argument("--frame", type=int, default=1)
parser.add_argument("--image")
args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
stage = Path("tools/.studio").resolve()
stage.mkdir(parents=True, exist_ok=True)
scene = bpy.context.scene


def glb(path):
    if path.suffix.lower() != ".glb":
        raise ValueError("Use a self-contained GLB")
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(path.resolve()))
    return [obj for obj in scene.objects if obj not in before]


def publish(objects):
    bpy.ops.object.select_all(action="DESELECT")
    meshes = [obj for obj in objects if obj.type == "MESH" and not obj.hide_render]
    if not meshes:
        raise ValueError("No renderable meshes in selection")
    for obj in meshes:
        obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(stage / (args.source + ".glb")), export_format="GLB",
                              use_selection=True, export_apply=True, export_animations=False,
                              export_cameras=False, export_lights=False)


def pose(driver):
    # SOMA BVH import from Kimodo. A rig-specific mapping has target names
    # as keys and source joint names as values. Use matching rest axes.
    bpy.ops.import_anim.bvh(filepath=str(args.motion.resolve()), target="ARMATURE",
                            frame_start=1, rotate_mode="QUATERNION")
    motion = bpy.context.object
    mapping = json.loads(args.bones.read_text(encoding="utf8")) if args.bones else {
        b.name: b.name for b in driver.pose.bones if b.name in motion.pose.bones
    }
    if not mapping:
        raise ValueError("Supply --bones with a matching rig map")
    for target, source in mapping.items():
        if target not in driver.pose.bones or source not in motion.pose.bones:
            raise ValueError(f"Missing joint {target} or {source}")
        constraint = driver.pose.bones[target].constraints.new("COPY_ROTATION")
        constraint.target, constraint.subtarget = motion, source
        constraint.target_space = constraint.owner_space = "LOCAL"
    motion.hide_render = True


if args.source in ("infinigen", "blosm"):
    # Operate on the selected, baked district only. Resolve instanced details
    # without importing the rest of the city into the game.
    if any(obj.is_instancer for obj in bpy.context.selected_objects):
        bpy.ops.object.duplicates_make_real(use_base_parent=True, use_hierarchy=True)
    publish(bpy.context.selected_objects)
elif args.source == "partcrafter" and args.file:
    manifest = json.loads(args.file.read_text(encoding="utf8"))
    if manifest["num_parts"] != len(manifest["parts"]):
        raise ValueError("Incomplete PartCrafter manifest")
    for part in manifest["parts"]:
        name = f"part_{int(part['index']):02d}.glb"
        if part["file"] != name:
            raise ValueError("Unexpected PartCrafter filename")
        for obj in glb(args.file.parent / name):
            obj.name = name[:-4] + "_" + obj.name
    # Keep all parts in their common coordinate system for UV and paint work.
    bpy.ops.wm.save_as_mainfile(filepath=str(stage / "parts.blend"), copy=True)
elif args.source in ("trellis", "triposg", "partcrafter"):
    publish(glb(args.file) if args.file else bpy.context.selected_objects)
elif args.source == "dream":
    image = bpy.data.images[args.image]
    scene.render.image_settings.file_format = "PNG"
    image.save_render(str(stage / "marquee.png"), scene=scene)
else:
    # Promotional still only. No character renderer runs on the street.
    if scene.camera is None:
        raise ValueError("Use a lit campaign scene with an active camera")
    actors = glb(args.file) if args.file else bpy.context.selected_objects
    driver, = [o for o in actors if o.type == "ARMATURE"]
    if args.motion:
        pose(driver)
    scene.frame_set(args.frame)
    scene.render.resolution_x, scene.render.resolution_y = 2048, 1024
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(stage / "marquee.png")
    bpy.ops.render.render(write_still=True)
