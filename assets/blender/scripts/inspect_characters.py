"""
Inspect all character .blend files to compare origins, transforms, and collection structure.
Also simulates the import process used by render_character_in_room.py to find discrepancies.

Usage:
  blender -b room_template.blend -P inspect_characters.py -- \
    --characters=/workspace/library_v2/character_girl_011.blend,/workspace/library_v2/character_men_011.blend,/workspace/library_v2/character_men_022.blend,/workspace/library_v2/character_omniman_055.blend
"""

import bpy
import os
import sys
import math
from mathutils import Vector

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

CHARACTER_FILES = get_arg("characters", "").split(",")

print("=" * 70)
print("CHARACTER INSPECTION REPORT")
print("=" * 70)

# First, inspect the spawn empty in the template
spawn_empty = bpy.data.objects.get("character_spawn")
if spawn_empty:
    print(f"\n[TEMPLATE] character_spawn empty:")
    print(f"  Location: {spawn_empty.location}")
    print(f"  Rotation: {spawn_empty.rotation_euler}")
    print(f"  Rotation (degrees): ({math.degrees(spawn_empty.rotation_euler.x):.1f}, {math.degrees(spawn_empty.rotation_euler.y):.1f}, {math.degrees(spawn_empty.rotation_euler.z):.1f})")
    print(f"  Scale: {spawn_empty.scale}")
else:
    print("\n[TEMPLATE] WARNING: 'character_spawn' empty NOT FOUND!")

# Now inspect each character file
for char_file in CHARACTER_FILES:
    char_file = char_file.strip()
    if not char_file:
        continue

    char_name = os.path.basename(char_file)
    print(f"\n{'=' * 70}")
    print(f"[CHARACTER] {char_name}")
    print(f"{'=' * 70}")

    # Step 1: List collections available in the file
    with bpy.data.libraries.load(char_file) as (data_from, data_to):
        available_collections = list(data_from.collections)
        available_objects = list(data_from.objects)

    print(f"\n  Available collections: {available_collections}")
    print(f"  Available objects ({len(available_objects)}): {available_objects[:20]}{'...' if len(available_objects) > 20 else ''}")

    # Step 2: Determine which collection the render script would pick
    target_collection = None
    if "ASSET" in available_collections:
        target_collection = "ASSET"
    elif len(available_collections) > 0:
        target_collection = available_collections[0]

    print(f"  Target collection (render script would pick): '{target_collection}'")

    # Step 3: Import the collection (same way render script does)
    objects_before = set(bpy.data.objects.keys())

    bpy.ops.wm.append(
        filepath=os.path.join(char_file, "Collection", target_collection),
        directory=os.path.join(char_file, "Collection"),
        filename=target_collection,
        link=False,
    )

    objects_after = set(bpy.data.objects.keys())
    new_objects = objects_after - objects_before

    print(f"\n  Imported {len(new_objects)} new objects")

    # Step 4: Find the imported collection and its root objects
    imported_col = bpy.data.collections.get(target_collection)
    if not imported_col:
        print(f"  ERROR: Collection '{target_collection}' not found after import!")
        continue

    all_col_objects = list(imported_col.objects)
    root_objects = [o for o in imported_col.objects if o.parent is None]

    print(f"  All objects in collection: {len(all_col_objects)}")
    print(f"  Root objects (parent=None): {len(root_objects)}")

    for obj in root_objects:
        print(f"\n  [ROOT] '{obj.name}' (type: {obj.type})")
        print(f"    Location: {obj.location}")
        print(f"    Location (rounded): ({obj.location.x:.4f}, {obj.location.y:.4f}, {obj.location.z:.4f})")
        print(f"    Rotation euler: {obj.rotation_euler}")
        print(f"    Rotation (degrees): ({math.degrees(obj.rotation_euler.x):.1f}, {math.degrees(obj.rotation_euler.y):.1f}, {math.degrees(obj.rotation_euler.z):.1f})")
        print(f"    Scale: {obj.scale}")
        print(f"    Matrix world diagonal: ({obj.matrix_world[0][0]:.4f}, {obj.matrix_world[1][1]:.4f}, {obj.matrix_world[2][2]:.4f})")

        # Check children
        children = [c for c in all_col_objects if c.parent == obj]
        if children:
            print(f"    Children ({len(children)}):")
            for child in children[:5]:
                print(f"      '{child.name}' type={child.type} loc=({child.location.x:.4f}, {child.location.y:.4f}, {child.location.z:.4f}) rot_deg=({math.degrees(child.rotation_euler.x):.1f}, {math.degrees(child.rotation_euler.y):.1f}, {math.degrees(child.rotation_euler.z):.1f})")

    # Step 5: Simulate what render script does — create char_root and parent
    if spawn_empty:
        char_root = bpy.data.objects.new(f"char_root_{char_name}", None)
        bpy.context.collection.objects.link(char_root)
        char_root.location = spawn_empty.location.copy()
        char_root.rotation_euler = spawn_empty.rotation_euler.copy()
        # spawnZ=0, spawnRotZ=0 for all except omniman
        if "omniman" in char_name:
            char_root.location.z += 0.35

        print(f"\n  [SIMULATION] char_root at: {char_root.location}, rot: {char_root.rotation_euler}")

        for obj in root_objects:
            world_before = obj.matrix_world.to_translation().copy()
            obj.parent = char_root
            obj.matrix_parent_inverse = char_root.matrix_world.inverted()
            world_after = obj.matrix_world.to_translation()

            print(f"  [SIMULATION] '{obj.name}' world pos BEFORE parenting: ({world_before.x:.4f}, {world_before.y:.4f}, {world_before.z:.4f})")
            print(f"  [SIMULATION] '{obj.name}' world pos AFTER parenting:  ({world_after.x:.4f}, {world_after.y:.4f}, {world_after.z:.4f})")
            delta = world_after - world_before
            print(f"  [SIMULATION] Delta (movement): ({delta.x:.4f}, {delta.y:.4f}, {delta.z:.4f}) magnitude: {delta.length:.4f}")

    # Cleanup: remove imported objects to not interfere with next character
    for obj_name in new_objects:
        obj = bpy.data.objects.get(obj_name)
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)

    # Remove the char_root too
    cr = bpy.data.objects.get(f"char_root_{char_name}")
    if cr:
        bpy.data.objects.remove(cr, do_unlink=True)

    # Remove collection
    col = bpy.data.collections.get(target_collection)
    if col:
        bpy.data.collections.remove(col)

print(f"\n{'=' * 70}")
print("INSPECTION COMPLETE")
print(f"{'=' * 70}")
