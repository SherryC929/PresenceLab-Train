"""Run with blender --background --factory-startup --python-exit-code 1 --python this_file."""
from pathlib import Path
import struct

import bpy


root = Path(__file__).resolve().parents[1]
blend_path = root / "models" / "test_cube.blend"
glb_path = root / "exports" / "test_cube.glb"
for directory in ("references", "scripts", "models", "renders", "exports"):
    (root / directory).mkdir(parents=True, exist_ok=True)
for output in (blend_path, glb_path):
    if output.exists():
        raise FileExistsError(f"Refusing to overwrite existing output: {output}")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
bpy.ops.mesh.primitive_cube_add(size=2, location=(0, 0, 0))
cube = bpy.context.object
cube.name = "TestCube"
assert len(cube.data.vertices) == 8
assert len(cube.data.polygons) == 6

assert "FINISHED" in bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
assert "FINISHED" in bpy.ops.export_scene.gltf(
    filepath=str(glb_path), export_format="GLB", use_selection=True
)

assert blend_path.read_bytes()[:7] == b"BLENDER"
with glb_path.open("rb") as stream:
    magic, version, length = struct.unpack("<4sII", stream.read(12))
assert magic == b"glTF" and version == 2
assert length == glb_path.stat().st_size
bpy.ops.wm.open_mainfile(filepath=str(blend_path))
assert len(bpy.data.objects) == 1
assert bpy.data.objects["TestCube"].type == "MESH"
print(f"SMOKE_TEST_OK Blender {bpy.app.version_string}")
print(f"BLEND: {blend_path} ({blend_path.stat().st_size} bytes)")
print(f"GLB: {glb_path} ({glb_path.stat().st_size} bytes)")
