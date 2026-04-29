"""
Debug: Compare Mark vs Daniel import into room template.
Shows exactly what happens during the import + parenting process.
"""

import bpy
import os
import sys
import math
from mathutils import Vector, Matrix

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
CHAR_NAME = os.path.basename(CHARACTER_BLEND)

print("=" * 70)
print(f"DEBUG COMPARE: {CHAR_NAME}")
print("=" * 70)

scene = bpy.context.scene
spawn_empty = bpy.data.objects.get("character_spawn")
print(f"\nSpawn empty: loc={spawn_empty.location}, rot_deg=({math.degrees(spawn_empty.rotation_euler.x):.1f}, {math.degrees(spawn_empty.rotation_euler.y):.1f}, {math.degrees(spawn_empty.rotation_euler.z):.1f})")

# Step 1: Load collections
with bpy.data.libraries.load(CHARACTER_BLEND) as (data_from, data_to):
    available_collections = list(data_from.collections)
print(f"Available collections: {available_collections}")

target_collection = available_collections[0] if available_collections else None
print(f"Target: '{target_collection}'")

# Step 2: Import
objects_before = set(bpy.data.objects.keys())
bpy.ops.wm.append(
    filepath=os.path.join(CHARACTER_BLEND, "Collection", target_collection),
    directory=os.path.join(CHARACTER_BLEND, "Collection"),
    filename=target_collection,
    link=False,
)
objects_after = set(bpy.data.objects.keys())
new_objects = objects_after - objects_before
print(f"\nImported {len(new_objects)} objects: {sorted(new_objects)[:10]}...")

# Step 3: Find collection root
imported_col = bpy.data.collections.get(target_collection)
all_col_objects = list(imported_col.objects)
root_objects = [o for o in imported_col.objects if o.parent is None]

print(f"\nCollection '{target_collection}' has {len(all_col_objects)} objects")
print(f"Root objects: {[(o.name, o.type) for o in root_objects]}")

# Step 4: Inspect EVERY object in collection BEFORE parenting
print(f"\n--- BEFORE PARENTING ---")
# Force depsgraph update
bpy.context.view_layer.update()

for obj in all_col_objects:
    loc = obj.matrix_world.to_translation()
    rot = obj.matrix_world.to_euler()
    rot_deg = tuple(round(math.degrees(r), 1) for r in rot)
    local_rot_deg = tuple(round(math.degrees(r), 1) for r in obj.rotation_euler)
    print(f"  '{obj.name}' type={obj.type}")
    print(f"    local: loc=({obj.location.x:.4f},{obj.location.y:.4f},{obj.location.z:.4f}) rot_deg={local_rot_deg} scale=({obj.scale.x:.2f},{obj.scale.y:.2f},{obj.scale.z:.2f})")
    print(f"    world: loc=({loc.x:.4f},{loc.y:.4f},{loc.z:.4f}) rot_deg={rot_deg}")
    if obj.type == 'ARMATURE':
        print(f"    rotation_mode: {obj.rotation_mode}")
        if hasattr(obj, 'delta_rotation_euler'):
            dr = tuple(round(math.degrees(r), 1) for r in obj.delta_rotation_euler)
            print(f"    delta_rotation_euler: {dr}")
        if hasattr(obj, 'delta_location'):
            dl = tuple(round(v, 4) for v in obj.delta_location)
            print(f"    delta_location: {dl}")
        if obj.animation_data:
            if obj.animation_data.action:
                print(f"    action: '{obj.animation_data.action.name}' frames {obj.animation_data.action.frame_range[0]:.0f}-{obj.animation_data.action.frame_range[1]:.0f}")
            for i, track in enumerate(obj.animation_data.nla_tracks):
                for strip in track.strips:
                    print(f"    NLA[{i}]: '{strip.name}' frames {strip.frame_start:.0f}-{strip.frame_end:.0f} muted={strip.mute} influence={strip.influence:.2f}")
    if obj.type == 'MESH':
        bb = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
        center = sum((v for v in bb), Vector()) / 8
        print(f"    world bbox center: ({center.x:.3f},{center.y:.3f},{center.z:.3f})")

# Step 5: Create char_root and parent (same as render script)
char_root = bpy.data.objects.new("char_root", None)
bpy.context.collection.objects.link(char_root)
char_root.location = spawn_empty.location.copy()
char_root.rotation_euler = spawn_empty.rotation_euler.copy()

print(f"\n--- char_root created ---")
print(f"  location: {char_root.location}")
print(f"  rotation_deg: ({math.degrees(char_root.rotation_euler.x):.1f}, {math.degrees(char_root.rotation_euler.y):.1f}, {math.degrees(char_root.rotation_euler.z):.1f})")

for obj in root_objects:
    print(f"\n  Parenting '{obj.name}'...")
    print(f"    BEFORE: world_matrix:\n{obj.matrix_world}")
    obj.parent = char_root
    obj.matrix_parent_inverse.identity()
    bpy.context.view_layer.update()
    print(f"    AFTER: world_matrix:\n{obj.matrix_world}")

# Step 6: Check final positions of key objects
print(f"\n--- AFTER PARENTING (final world positions) ---")
bpy.context.view_layer.update()

for obj in all_col_objects:
    loc = obj.matrix_world.to_translation()
    rot = obj.matrix_world.to_euler()
    rot_deg = tuple(round(math.degrees(r), 1) for r in rot)
    if obj.type in ('EMPTY', 'ARMATURE') or (obj.type == 'MESH' and 'cs_' not in obj.name):
        print(f"  '{obj.name}' type={obj.type}")
        print(f"    world: loc=({loc.x:.4f},{loc.y:.4f},{loc.z:.4f}) rot_deg={rot_deg}")
        if obj.type == 'MESH':
            bb = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
            center = sum((v for v in bb), Vector()) / 8
            print(f"    world bbox center: ({center.x:.3f},{center.y:.3f},{center.z:.3f})")

print("=" * 70)
