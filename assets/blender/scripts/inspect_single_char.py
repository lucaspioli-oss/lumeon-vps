"""
Deep inspect a single character .blend file.
Opens the file directly (not appended into a template) to see true transforms.

Usage:
  blender -b character_file.blend -P inspect_single_char.py
"""

import bpy
import math
from mathutils import Vector

filename = bpy.data.filepath
print("=" * 70)
print(f"INSPECTING: {filename}")
print("=" * 70)

# List all collections
print(f"\nCollections ({len(bpy.data.collections)}):")
for col in bpy.data.collections:
    print(f"  '{col.name}' — {len(col.objects)} objects")

# List all objects with transforms
print(f"\nAll objects ({len(bpy.data.objects)}):")
for obj in sorted(bpy.data.objects, key=lambda o: (o.parent is not None, o.name)):
    parent_name = obj.parent.name if obj.parent else "NONE"
    rot_deg = tuple(round(math.degrees(r), 1) for r in obj.rotation_euler)
    loc = tuple(round(v, 4) for v in obj.location)
    scl = tuple(round(v, 4) for v in obj.scale)
    print(f"  [{obj.type:10s}] '{obj.name}'")
    print(f"    parent: {parent_name} | loc: {loc} | rot_deg: {rot_deg} | scale: {scl}")

    if obj.type == 'ARMATURE':
        # Check if armature has animation
        if obj.animation_data:
            if obj.animation_data.action:
                fr = obj.animation_data.action.frame_range
                print(f"    action: '{obj.animation_data.action.name}' frames {fr[0]:.0f}-{fr[1]:.0f}")
            nla_count = sum(len(t.strips) for t in obj.animation_data.nla_tracks) if obj.animation_data.nla_tracks else 0
            print(f"    NLA tracks: {len(obj.animation_data.nla_tracks) if obj.animation_data.nla_tracks else 0}, strips: {nla_count}")

    if obj.type == 'MESH':
        # Bounding box info
        bb = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
        bb_min = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
        bb_max = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
        bb_center = (bb_min + bb_max) / 2
        bb_size = bb_max - bb_min
        print(f"    bbox center: ({bb_center.x:.3f}, {bb_center.y:.3f}, {bb_center.z:.3f})")
        print(f"    bbox size: ({bb_size.x:.3f}, {bb_size.y:.3f}, {bb_size.z:.3f})")

# Summary: find root empties (likely the collection instance root)
print(f"\n--- ROOT OBJECTS (no parent) ---")
roots = [o for o in bpy.data.objects if o.parent is None]
for obj in roots:
    rot_deg = tuple(round(math.degrees(r), 1) for r in obj.rotation_euler)
    loc = tuple(round(v, 4) for v in obj.location)
    children = [c for c in bpy.data.objects if c.parent == obj]
    print(f"  '{obj.name}' type={obj.type} loc={loc} rot_deg={rot_deg}")
    for child in children:
        c_rot = tuple(round(math.degrees(r), 1) for r in child.rotation_euler)
        c_loc = tuple(round(v, 4) for v in child.location)
        print(f"    └─ '{child.name}' type={child.type} loc={c_loc} rot_deg={c_rot}")

print("=" * 70)
