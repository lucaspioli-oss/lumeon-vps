"""
Fix World background to pink + render Cycles GPU validation frame.
"""
import bpy, os, sys, math

argv = sys.argv
if "--" in argv:
    argv = argv[argv.index("--") + 1:]
else:
    argv = []

def get_arg(name, default=None):
    for a in argv:
        if a.startswith(f"--{name}="):
            return a.split("=", 1)[1]
    return default

CHARACTER_BLEND = get_arg("character")
OUTPUT_PATH = get_arg("output", "/workspace/validate_output/fixed_test.png")
SPAWN_Z = float(get_arg("spawn-z", "0"))
SPAWN_ROT_Z = float(get_arg("spawn-rot-z", "0"))

scene = bpy.context.scene

print("=" * 60)
print("FIX WORLD + RENDER — Cycles GPU")
print("=" * 60)

# ─── 1. Fix World background to pink ─────────────────────
world = scene.world
if world:
    if not world.use_nodes:
        world.use_nodes = True
    for node in world.node_tree.nodes:
        if node.type == "BACKGROUND":
            # Warm pink/rose to match BlenderKit preview
            node.inputs["Color"].default_value = (0.45, 0.12, 0.22, 1.0)
            node.inputs["Strength"].default_value = 1.5
            print(f"  World BG: pink (0.45, 0.12, 0.22) strength=1.5")

# ─── 2. Increase exposure for brighter look ───────────────
scene.view_settings.exposure = 0.5
print(f"  Exposure: 0.5")

# ─── 3. Import character ──────────────────────────────────
spawn_empty = None
for name in ["character_spawn", "Character_spawn", "Charcter_spawn"]:
    spawn_empty = bpy.data.objects.get(name)
    if spawn_empty:
        break
if not spawn_empty:
    for obj in bpy.data.objects:
        if "spawn" in obj.name.lower():
            spawn_empty = obj
            break

if not spawn_empty:
    print("ERROR: No spawn empty!")
    sys.exit(1)

print(f"  Spawn: {spawn_empty.name} at {spawn_empty.location}")

with bpy.data.libraries.load(CHARACTER_BLEND) as (data_from, data_to):
    available_collections = list(data_from.collections)

target_collection = available_collections[0]
objects_before = set(bpy.data.objects.keys())
collections_before = set(bpy.data.collections.keys())
bpy.ops.wm.append(
    filepath=os.path.join(CHARACTER_BLEND, "Collection", target_collection),
    directory=os.path.join(CHARACTER_BLEND, "Collection"),
    filename=target_collection, link=False,
)
new_objects = set(bpy.data.objects.keys()) - objects_before
new_collections = set(bpy.data.collections.keys()) - collections_before
imported_col = None
if new_collections:
    imported_col = bpy.data.collections.get(list(new_collections)[0])
if not imported_col:
    imported_col = bpy.data.collections.get(target_collection)

new_obj_set = {bpy.data.objects.get(n) for n in new_objects if bpy.data.objects.get(n)}
root_objects = [o for o in imported_col.objects if o.parent is None and o in new_obj_set]
if not root_objects:
    root_objects = [o for o in imported_col.objects if o.parent is None]

char_root = bpy.data.objects.new("char_root", None)
bpy.context.collection.objects.link(char_root)
char_root.location = spawn_empty.location.copy()
char_root.rotation_euler = spawn_empty.rotation_euler.copy()
char_root.location.z += SPAWN_Z
char_root.rotation_euler.z += SPAWN_ROT_Z
for obj in root_objects:
    obj.parent = char_root
    obj.matrix_parent_inverse.identity()
print(f"  Character positioned at spawn")

# ─── 4. Cycles GPU settings ──────────────────────────────
scene.render.resolution_x = 1024
scene.render.resolution_y = 1024
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"

cycles = scene.cycles
cycles.samples = 64
cycles.use_denoising = True
cycles.device = "GPU"
prefs = bpy.context.preferences.addons.get("cycles")
if prefs:
    cprefs = prefs.preferences
    for ct in ["OPTIX", "CUDA"]:
        try:
            cprefs.compute_device_type = ct
            cprefs.get_devices()
            for d in cprefs.devices:
                d.use = d.type != "CPU"
            break
        except Exception:
            continue

print(f"  Engine: {scene.render.engine}, Samples: 64, Res: 1024")

# ─── 5. Render ────────────────────────────────────────────
os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
scene.frame_set(1)
scene.render.filepath = OUTPUT_PATH
print(f"\n  Rendering...")
bpy.ops.render.render(write_still=True)
print(f"\n  DONE — {OUTPUT_PATH}")
