"""
Wolverine — single frame test render.
Uses RAW .blend, deletes DEF_Finger constraints for direct fist posing.
IMPORTANT: Do NOT set rotation_mode on ALL bones — breaks Rigify internals.
"""
import bpy
import math
import os

RESOLUTION = 2048
OUTPUT_PATH = "/workspace/wolverine_test_v13.png"

scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = 1
scene.render.fps = 24

# Find objects
armature = None
main_mesh = None

for obj in bpy.data.objects:
    if obj.type == 'ARMATURE':
        armature = obj
    if obj.type == 'MESH' and 'Wolvorin' in obj.name and 'WGT' not in obj.name:
        main_mesh = obj

print(f"Armature: {armature.name}")
print(f"Mesh: {main_mesh.name} — height: {main_mesh.dimensions[2]:.3f}m")

# ─── Hide WGT objects ────────────────────────────────────
for obj in bpy.data.objects:
    if obj.name.startswith("WGT-"):
        obj.hide_render = True
        obj.hide_viewport = True

# ─── Pose ─────────────────────────────────────────────────
bpy.context.view_layer.objects.active = armature
bpy.ops.object.mode_set(mode='POSE')

# Close fists — DELETE constraints on DEF_Finger bones, rotate directly
# (exact same approach as fist_test2 which worked perfectly)
fist_count = 0
for pb in armature.pose.bones:
    if pb.name.startswith("DEF_Finger"):
        while pb.constraints:
            pb.constraints.remove(pb.constraints[0])
        pb.rotation_mode = 'XYZ'
        if "Thumb" in pb.name:
            if "_01" in pb.name: pb.rotation_euler[0] = math.radians(-50)
            elif "_02" in pb.name: pb.rotation_euler[0] = math.radians(-70)
        elif "_01" in pb.name: pb.rotation_euler[0] = math.radians(-90)
        elif "_02" in pb.name: pb.rotation_euler[0] = math.radians(-100)
        elif "_03" in pb.name: pb.rotation_euler[0] = math.radians(-80)
        fist_count += 1

print(f"  Fist: {fist_count} DEF finger bones posed")

# Arms down + subtle pose (only set rotation_mode on bones we actually pose)
pose_bones = [
    ('Head', 1, -5),
    ('Head', 0, -3),
    ('Chest', 0, 2),
    ('FK_UpperArm.L', 1, 55),
    ('FK_UpperArm.L', 0, 10),
    ('FK_UpperArm.R', 1, -55),
    ('FK_UpperArm.R', 0, 10),
    ('FK_Forearm.L', 0, 25),
    ('FK_Forearm.R', 0, 25),
]

posed_names = set()
for bone_name, index, angle in pose_bones:
    pb = armature.pose.bones.get(bone_name)
    if pb:
        if bone_name not in posed_names:
            pb.rotation_mode = 'XYZ'
            posed_names.add(bone_name)
        pb.rotation_euler[index] = math.radians(angle)
        print(f"  Pose: {bone_name}[{index}] → {angle}°")

bpy.ops.object.mode_set(mode='OBJECT')

# Single depsgraph update (do NOT call frame_set)
bpy.context.view_layer.update()

# ─── Camera ───────────────────────────────────────────────
from mathutils import Vector

cam_data = bpy.data.cameras.new("FrontCam")
cam_data.lens = 85
cam = bpy.data.objects.new("FrontCam", cam_data)
bpy.context.collection.objects.link(cam)
scene.camera = cam

char_height = main_mesh.dimensions[2]
cam.location = (0.2, -char_height * 3.5, char_height * 0.45)
target = Vector((0, 0, char_height * 0.42))
direction = target - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

print(f"\nCamera: pos={cam.location}, looking at {target}")

# ─── Backdrop ─────────────────────────────────────────────
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 3, 0))
backdrop = bpy.context.active_object
backdrop.name = "Backdrop"
backdrop.rotation_euler[0] = math.radians(90)
backdrop.scale[1] = 3

mat_bg = bpy.data.materials.new("BackdropMat")
mat_bg.use_nodes = True
mat_bg.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.10, 0.07, 0.02, 1)
mat_bg.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
backdrop.data.materials.append(mat_bg)

bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, -0.01))
floor = bpy.context.active_object
floor.name = "Floor"
floor.data.materials.append(mat_bg)

# ─── Lighting ─────────────────────────────────────────────
key_data = bpy.data.lights.new("KeyLight", 'AREA')
key_data.energy = 500
key_data.color = (0.95, 0.9, 0.85)
key_data.size = 2
key = bpy.data.objects.new("KeyLight", key_data)
bpy.context.collection.objects.link(key)
key.location = (1.5, -2, 3)
key.rotation_euler = (math.radians(55), math.radians(10), math.radians(15))

rim_data = bpy.data.lights.new("RimLight", 'AREA')
rim_data.energy = 350
rim_data.color = (0.65, 0.8, 1.0)
rim_data.size = 1.5
rim = bpy.data.objects.new("RimLight", rim_data)
bpy.context.collection.objects.link(rim)
rim.location = (-1, 2, 2.5)
rim.rotation_euler = (math.radians(50), math.radians(-20), math.radians(-15))

fill_data = bpy.data.lights.new("FillLight", 'AREA')
fill_data.energy = 120
fill_data.color = (0.9, 0.9, 0.95)
fill_data.size = 3
fill = bpy.data.objects.new("FillLight", fill_data)
bpy.context.collection.objects.link(fill)
fill.location = (-2.5, -1.5, 1.5)
fill.rotation_euler = (math.radians(35), math.radians(-25), 0)

# ─── EEVEE render ─────────────────────────────────────────
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = RESOLUTION
scene.render.resolution_y = RESOLUTION
scene.render.film_transparent = False

world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = (0.03, 0.025, 0.01, 1)
    bg.inputs["Strength"].default_value = 0.4

# ─── Render (NO frame_set, NO second update) ─────────────
print(f"\nRendering single frame to {OUTPUT_PATH}...")
scene.render.filepath = OUTPUT_PATH
scene.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(write_still=True)

size_kb = os.path.getsize(OUTPUT_PATH) / 1024
print(f"Done! {OUTPUT_PATH} ({size_kb:.0f} KB)")
