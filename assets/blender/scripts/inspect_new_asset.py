"""Inspect a new BlenderKit asset and compare with reference character."""
import bpy
import sys
import math

print("=" * 60)
print("ASSET INSPECTION REPORT")
print("=" * 60)

# --- Scene info ---
scene = bpy.context.scene
print(f"\nScene: {scene.name}")
print(f"Frame range: {scene.frame_start}-{scene.frame_end} ({scene.frame_end - scene.frame_start + 1} frames)")
print(f"FPS: {scene.render.fps}")

# --- Collections ---
print(f"\n{'='*40}")
print("COLLECTIONS")
print(f"{'='*40}")
for col in bpy.data.collections:
    obj_count = len(col.objects)
    obj_names = [o.name for o in col.objects[:5]]
    extra = f" (+{obj_count-5} more)" if obj_count > 5 else ""
    print(f"  [{col.name}] — {obj_count} objects: {obj_names}{extra}")

# --- Objects summary ---
print(f"\n{'='*40}")
print("ALL OBJECTS")
print(f"{'='*40}")
meshes = []
armatures = []
empties = []
others = []
for obj in bpy.data.objects:
    if obj.type == 'MESH':
        meshes.append(obj)
    elif obj.type == 'ARMATURE':
        armatures.append(obj)
    elif obj.type == 'EMPTY':
        empties.append(obj)
    else:
        others.append(obj)

print(f"  Meshes: {len(meshes)}")
print(f"  Armatures: {len(armatures)}")
print(f"  Empties: {len(empties)}")
print(f"  Others: {len(others)} ({[o.type for o in others]})")

# --- Mesh details ---
print(f"\n{'='*40}")
print("MESH DETAILS")
print(f"{'='*40}")
total_verts = 0
for obj in meshes:
    verts = len(obj.data.vertices) if obj.data else 0
    total_verts += verts
    loc = obj.location
    scale = obj.scale
    dims = obj.dimensions
    parent = obj.parent.name if obj.parent else "None"
    print(f"  {obj.name}:")
    print(f"    Verts: {verts} | Location: ({loc.x:.3f}, {loc.y:.3f}, {loc.z:.3f})")
    print(f"    Scale: ({scale.x:.3f}, {scale.y:.3f}, {scale.z:.3f})")
    print(f"    Dimensions: ({dims.x:.3f}, {dims.y:.3f}, {dims.z:.3f})")
    print(f"    Parent: {parent}")
print(f"  TOTAL VERTS: {total_verts}")

# --- Armature details ---
print(f"\n{'='*40}")
print("ARMATURE / RIG")
print(f"{'='*40}")
for arm in armatures:
    bones = len(arm.data.bones) if arm.data else 0
    loc = arm.location
    scale = arm.scale
    dims = arm.dimensions
    print(f"  {arm.name}:")
    print(f"    Bones: {bones}")
    print(f"    Location: ({loc.x:.3f}, {loc.y:.3f}, {loc.z:.3f})")
    print(f"    Scale: ({scale.x:.3f}, {scale.y:.3f}, {scale.z:.3f})")
    print(f"    Dimensions: ({dims.x:.3f}, {dims.y:.3f}, {dims.z:.3f})")

# --- Animations ---
print(f"\n{'='*40}")
print("ANIMATIONS")
print(f"{'='*40}")
if bpy.data.actions:
    for action in bpy.data.actions:
        fstart = int(action.frame_range[0])
        fend = int(action.frame_range[1])
        frames = fend - fstart + 1
        print(f"  Action: {action.name}")
        print(f"    Frames: {fstart}-{fend} ({frames} frames)")
        print(f"    FCurves: {len(action.fcurves)}")
else:
    print("  No actions found — static model (needs animation)")

# --- Materials ---
print(f"\n{'='*40}")
print("MATERIALS")
print(f"{'='*40}")
for mat in bpy.data.materials:
    print(f"  {mat.name} — use_nodes: {mat.use_nodes}")

# --- Bounding box (overall character height) ---
print(f"\n{'='*40}")
print("OVERALL DIMENSIONS")
print(f"{'='*40}")
min_z = float('inf')
max_z = float('-inf')
min_x = float('inf')
max_x = float('-inf')
min_y = float('inf')
max_y = float('-inf')
for obj in meshes:
    for corner in obj.bound_box:
        world = obj.matrix_world @ bpy.app.version  # dummy
    # Use dimensions approach
    bbox_corners = [obj.matrix_world @ bpy.mathutils.Vector(corner) for corner in obj.bound_box] if hasattr(bpy, 'mathutils') else []

# Simpler approach: use object dimensions
for obj in meshes + armatures:
    loc = obj.location
    dims = obj.dimensions
    z_bottom = loc.z - dims.z / 2
    z_top = loc.z + dims.z / 2
    if z_bottom < min_z: min_z = z_bottom
    if z_top > max_z: max_z = z_top

if max_z > float('-inf'):
    height = max_z - min_z
    print(f"  Estimated height: {height:.3f} Blender units")
    print(f"  Z range: {min_z:.3f} to {max_z:.3f}")

print("\n" + "=" * 60)
print("INSPECTION COMPLETE")
print("=" * 60)
