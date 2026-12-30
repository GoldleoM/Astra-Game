"""Blender 5.3 offline stage. Run from project root with --factory-startup."""
import bpy
import hashlib
import importlib.util
from pathlib import Path

cache = Path("tools/.studio").resolve()
addon = cache / "mcp_blender.py"
if hashlib.sha256(addon.read_bytes()).hexdigest() != "a23b09eb4b5a91cde4de137cc439ca3a2a4e61b9c51d3a9262e2a892f309cc80":
    raise ValueError("Expected mcp-for-blender addon.py at b4b723bbe1f26c3c24ac14802c31eabddc50b0d9")
spec = importlib.util.spec_from_file_location("mcp_blender", addon)
mcp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mcp)
bpy.ops.wm.read_factory_settings(use_empty=True)
# Call the asset provider directly without opening a socket or registering the add-on.
provider = mcp.BlenderMCPServer()
# Use the artist's glTF bake. Re-exporting the procedural .blend routes
# a trim mask into base color instead of the actual diffuse texture.
result = provider._polyhaven_import_model("overhead_crane", mcp._polyhaven_api_get("files/overhead_crane"), "2k", "gltf")
if "error" in result:
    raise RuntimeError(result["error"])
print(result)
bpy.ops.export_scene.gltf(filepath=str(cache / "hoist.glb"), export_format="GLB", export_animations=False)
