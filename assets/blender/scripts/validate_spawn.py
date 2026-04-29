"""
Quick EEVEE GPU validation render — single frame PNG.
Imports a character into the room template at the character_spawn empty,
renders one frame to validate positioning.

Usage:
  blender -b room_template.blend -P validate_spawn.py -- \
    --character=/workspace/library/character_men_011.blend \
    --output=/workspace/validate_output/spawn_test.png \
    --spawn-z=0 --spawn-rot-z=0 \
    --collection-hint=""
"""

import bpy
import os
import sys
import math

# ─── Parse CLI args after "--" ──────────────────────────────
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
OUTPUT_PATH = get_arg("output", "/workspace/validate_output/spawn_test.png")
SPAWN_Z = float(get_arg("spawn-z", "0"))
SPAWN_ROT_Z = float(get_arg("spawn-rot-z", "0"))
COLLECTION_HINT = get_arg("collection-hint", "")
RESOLUTION = int(get_arg("resolution", "1024"))

print("=" * 60)
print("VALIDATE SPAWN — EEVEE GPU Quick Render")
print("=" * 60)
print(f"  Character: {CHARACTER_BLEND}")
print(f"  Output:    {OUTPUT_PATH}")
print(f"  SpawnZ:    {SPAWN_Z}, SpawnRotZ: {SPAWN_ROT_Z}")
print(f"  Hint:      {COLLECTION_HINT or '(none)'}")
print(f"  Resolution: {RESOLUTION}x{RESOLUTION}")

if not CHARACTER_BLEND:
    print("ERROR: --character is required")
    sys.exit(1)

os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
scene = bpy.context.scene

# ─── 1. Find character_spawn empty ──────────────────────────

# Try exact name first, then case-insensitive search
spawn_empty = bpy.data.objects.get("character_spawn")
if not spawn_empty:
    spawn_empty = bpy.data.objects.get("Character_spawn")
if not spawn_empty:
    spawn_empty = bpy.data.objects.get("Charcter_spawn")
if not spawn_empty:
    # Search case-insensitive
    for obj in bpy.data.objects:
        if "spawn" in obj.name.lower() and ("char" in obj.name.lower() or "character" in obj.name.lower()):
            spawn_empty = obj
            print(f"  Found spawn empty with alternative name: '{obj.name}'")
            break

if not spawn_empty:
    print("ERROR: No character_spawn empty found!")
    print("  Available empties:")
    for obj in bpy.data.objects:
        if obj.type == 'EMPTY':
            print(f"    - '{obj.name}' at {obj.location}")
    print("\n  All objects:")
    for obj in bpy.data.objects:
        print(f"    - '{obj.name}' (type: {obj.type})")
    sys.exit(1)

print(f"\n  Spawn empty: '{spawn_empty.name}'")
print(f"  Spawn location: {spawn_empty.location}")
print(f"  Spawn rotation: {spawn_empty.rotation_euler}")

# ─── 2. Import character ────────────────────────────────────

print(f"\n  Importing character from: {CHARACTER_BLEND}")

with bpy.data.libraries.load(CHARACTER_BLEND) as (data_from, data_to):
    available_collections = list(data_from.collections)
    print(f"  Available collections: {available_collections}")

target_collection = None
if COLLECTION_HINT:
    for col_name in available_collections:
        if col_name == COLLECTION_HINT:
            target_collection = col_name
            break
    if not target_collection:
        for col_name in available_collections:
            if COLLECTION_HINT.lower() in col_name.lower():
                target_collection = col_name
                break

if not target_collection:
    if "ASSET" in available_collections:
        target_collection = "ASSET"
    elif len(available_collections) > 0:
        target_collection = available_collections[0]

if not target_collection:
    print("ERROR: No collection found in character .blend!")
    sys.exit(1)

print(f"  Importing collection: '{target_collection}'")

objects_before = set(bpy.data.objects.keys())
collections_before = set(bpy.data.collections.keys())

bpy.ops.wm.append(
    filepath=os.path.join(CHARACTER_BLEND, "Collection", target_collection),
    directory=os.path.join(CHARACTER_BLEND, "Collection"),
    filename=target_collection,
    link=False,
)

objects_after = set(bpy.data.objects.keys())
new_objects = objects_after - objects_before
collections_after = set(bpy.data.collections.keys())
new_collections = collections_after - collections_before

print(f"  Imported {len(new_objects)} new objects")
if new_collections:
    print(f"  New collections: {sorted(new_collections)}")

# Find imported collection
imported_col = None
if new_collections:
    for col_name in new_collections:
        if col_name == target_collection or col_name.startswith(target_collection + "."):
            imported_col = bpy.data.collections.get(col_name)
            break
    if not imported_col:
        matches = [c for c in new_collections if target_collection in c]
        if matches:
            matches.sort(key=len)
            imported_col = bpy.data.collections.get(matches[0])
    if not imported_col:
        imported_col = bpy.data.collections.get(list(new_collections)[0])

if not imported_col:
    imported_col = bpy.data.collections.get(target_collection)

if not imported_col:
    print("ERROR: Imported collection not found!")
    sys.exit(1)

print(f"  Using collection: '{imported_col.name}' ({len(imported_col.objects)} objects)")

# Find root objects
new_obj_set = {bpy.data.objects.get(n) for n in new_objects if bpy.data.objects.get(n)}
root_objects = [o for o in imported_col.objects if o.parent is None and o in new_obj_set]
if not root_objects:
    root_objects = [o for o in imported_col.objects if o.parent is None]

print(f"  Root objects: {[o.name for o in root_objects]}")

# ─── 3. Position character at spawn ─────────────────────────

char_root = bpy.data.objects.new("char_root", None)
bpy.context.collection.objects.link(char_root)
char_root.empty_display_type = 'PLAIN_AXES'
char_root.empty_display_size = 0.5

char_root.location = spawn_empty.location.copy()
char_root.rotation_euler = spawn_empty.rotation_euler.copy()
char_root.location.z += SPAWN_Z
char_root.rotation_euler.z += SPAWN_ROT_Z

print(f"\n  char_root at: {char_root.location}")
print(f"  char_root rot: {char_root.rotation_euler}")

for obj in root_objects:
    obj.parent = char_root
    obj.matrix_parent_inverse.identity()

print(f"  Parented {len(root_objects)} root objects")

# ─── 4. Configure EEVEE GPU render ──────────────────────────

# Try EEVEE Next first (Blender 4.2+), fallback to EEVEE (Blender 5.0)
try:
    scene.render.engine = "BLENDER_EEVEE_NEXT"
except TypeError:
    scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = RESOLUTION
scene.render.resolution_y = RESOLUTION
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"

# EEVEE quality settings for validation
eevee = scene.eevee
eevee.taa_render_samples = 64

print(f"\n  Engine: EEVEE (GPU)")
print(f"  Resolution: {RESOLUTION}x{RESOLUTION}")
print(f"  Samples: 64")

# ─── 5. Set frame and render ────────────────────────────────

scene.frame_set(1)
scene.render.filepath = OUTPUT_PATH

print(f"\n  Rendering frame 1...")
bpy.ops.render.render(write_still=True)

print(f"\n{'='*60}")
print(f"  VALIDATION RENDER COMPLETE")
print(f"  Output: {OUTPUT_PATH}")
print(f"{'='*60}")
