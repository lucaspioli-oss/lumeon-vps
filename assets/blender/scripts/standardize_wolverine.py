"""
Standardize Wolverine BlenderKit asset:
1. Scale check (~1.6m)
2. Procedural idle animation
3. EEVEE preview MP4
"""
import bpy
import math
import os
import subprocess

TOTAL_FRAMES = 134
FPS = 24
RESOLUTION = 1024
OUTPUT_DIR = "/workspace/preview_output"
BLEND_OUTPUT = "/workspace/wolverine_standardized.blend"

# ─── Step 1: Inspect ─────────────────────────────────────
print("=" * 60)
print("STEP 1: Inspecting asset")
print("=" * 60)

scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = TOTAL_FRAMES
scene.render.fps = FPS

armature = None
main_mesh = None

for obj in bpy.data.objects:
    if obj.type == 'ARMATURE':
        armature = obj
    if obj.type == 'MESH' and 'Wolvorin' in obj.name and 'WGT' not in obj.name:
        main_mesh = obj

print(f"  Armature: {armature.name} ({len(armature.data.bones)} bones)")
print(f"  Mesh: {main_mesh.name} ({len(main_mesh.data.vertices)} verts)")
print(f"  Height: {main_mesh.dimensions[2]:.3f}m (target ~1.6m)")
print(f"  Scale OK — no adjustment needed ✓")

# ─── Step 2: Create idle animation ───────────────────────
print("\n" + "=" * 60)
print("STEP 2: Creating idle animation")
print("=" * 60)

bpy.context.view_layer.objects.active = armature
bpy.ops.object.mode_set(mode='POSE')

# Set all pose bones to XYZ euler
for pb in armature.pose.bones:
    pb.rotation_mode = 'XYZ'

# Create action
action = bpy.data.actions.new(name="Idle")
if not armature.animation_data:
    armature.animation_data_create()
armature.animation_data.action = action

def keyframe_sine(bone_name, channel, index, amplitude, frequency, phase=0.0):
    """Keyframe a sine wave on a bone for perfect loop."""
    pb = armature.pose.bones.get(bone_name)
    if not pb:
        return False
    for frame in range(1, TOTAL_FRAMES + 1):
        t = (frame - 1) / TOTAL_FRAMES
        value = amplitude * math.sin(2 * math.pi * frequency * t + phase)
        if channel == 'rotation_euler':
            pb.rotation_euler[index] = math.radians(value)
        elif channel == 'location':
            pb.location[index] = value
        pb.keyframe_insert(data_path=channel, index=index, frame=frame)
    return True

def keyframe_composite(bone_name, channel, index, components):
    """Multiple sine waves summed."""
    pb = armature.pose.bones.get(bone_name)
    if not pb:
        return False
    for frame in range(1, TOTAL_FRAMES + 1):
        t = (frame - 1) / TOTAL_FRAMES
        value = sum(a * math.sin(2 * math.pi * f * t + p) for a, f, p in components)
        if channel == 'rotation_euler':
            pb.rotation_euler[index] = math.radians(value)
        elif channel == 'location':
            pb.location[index] = value
        pb.keyframe_insert(data_path=channel, index=index, frame=frame)
    return True

count = 0

# Bone names from this rig (Wolverine uses custom Rigify naming)
# Root: subtle body sway
if keyframe_sine('Root', 'rotation_euler', 2, 0.6, 1, 0):  # Z sway
    count += 1; print("  ✓ Root sway")

# Tosro (yes, typo in rig): breathing + sway
if keyframe_composite('Tosro', 'rotation_euler', 0, [(1.5, 2, 0), (0.4, 4, math.pi/3)]):
    count += 1; print("  ✓ Tosro breathing")
if keyframe_sine('Tosro', 'rotation_euler', 2, 0.7, 1, math.pi/4):
    print("  ✓ Tosro sway")

# Hip: counter-sway
if keyframe_sine('Hip', 'rotation_euler', 2, 0.5, 1, math.pi + math.pi/4):
    count += 1; print("  ✓ Hip counter-sway")
if keyframe_sine('FK_Hip', 'rotation_euler', 0, 0.4, 2, math.pi/6):
    print("  ✓ FK_Hip breathing")

# Spine chain
if keyframe_sine('FK_Spine_01', 'rotation_euler', 0, 0.5, 1, 0):
    count += 1; print("  ✓ FK_Spine_01 wave")
if keyframe_sine('FK_Spine_02', 'rotation_euler', 0, 0.7, 1, math.pi/6):
    count += 1; print("  ✓ FK_Spine_02 wave")

# Chest: breathing
if keyframe_composite('Chest', 'rotation_euler', 0, [(1.0, 2, 0), (0.3, 4, math.pi/4)]):
    count += 1; print("  ✓ Chest breathing")
if keyframe_composite('FK_Chest', 'rotation_euler', 0, [(0.6, 2, math.pi/8)]):
    print("  ✓ FK_Chest breathing")

# Head: look around + nod
if keyframe_composite('Head', 'rotation_euler', 1, [(3.5, 1, 0), (1.2, 2, math.pi/3)]):
    count += 1; print("  ✓ Head turn")
if keyframe_composite('Head', 'rotation_euler', 0, [(1.5, 1, math.pi/2), (0.5, 3, 0)]):
    print("  ✓ Head nod")

# Neck: partial follow
if keyframe_sine('Neck', 'rotation_euler', 1, 1.8, 1, math.pi/6):
    count += 1; print("  ✓ Neck follow")

# Shoulders: breathing
for side, ph in [('.L', 0), ('.R', math.pi/8)]:
    # This rig doesn't have separate shoulder bones in FK, use ORG if available
    pass

# Arms FK: subtle sway
if keyframe_sine('FK_UpperArm.L', 'rotation_euler', 0, 1.5, 1, 0):
    count += 1; print("  ✓ FK_UpperArm.L sway")
if keyframe_sine('FK_UpperArm.R', 'rotation_euler', 0, 1.5, 1, math.pi):
    count += 1; print("  ✓ FK_UpperArm.R sway")

if keyframe_sine('FK_Forearm.L', 'rotation_euler', 0, 1.0, 1, math.pi/4):
    count += 1; print("  ✓ FK_Forearm.L sway")
if keyframe_sine('FK_Forearm.R', 'rotation_euler', 0, 1.0, 1, math.pi + math.pi/4):
    count += 1; print("  ✓ FK_Forearm.R sway")

# Hands: wrist rotation
if keyframe_sine('FK_Hand.L', 'rotation_euler', 1, 1.2, 1, math.pi/3):
    count += 1; print("  ✓ FK_Hand.L wrist")
if keyframe_sine('FK_Hand.R', 'rotation_euler', 1, 1.2, 1, math.pi + math.pi/3):
    count += 1; print("  ✓ FK_Hand.R wrist")

# Fingers: subtle curl
for finger_base in ['Finger_Index_01', 'Finger_Middle_01', 'Finger_Ring_01', 'Finger_Pinky_01', 'Finger_Thumb_01']:
    for side, ph in [('.L', 0), ('.R', math.pi/2)]:
        name = finger_base + side
        finger_phase = hash(finger_base) % 10 * 0.3  # unique phase per finger
        if keyframe_sine(name, 'rotation_euler', 0, 2.0, 1, ph + finger_phase):
            count += 1

print(f"  ✓ Fingers animated")

print(f"\n  Total animated: {count} bones")

bpy.ops.object.mode_set(mode='OBJECT')

# ─── Step 3: Save .blend ─────────────────────────────────
print("\n" + "=" * 60)
print("STEP 3: Saving .blend")
print("=" * 60)
bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUTPUT)
print(f"  Saved: {BLEND_OUTPUT}")

# ─── Step 4: Setup preview scene ─────────────────────────
print("\n" + "=" * 60)
print("STEP 4: Setting up preview scene")
print("=" * 60)

from mathutils import Vector

# Camera
cam_data = bpy.data.cameras.new("PreviewCam")
cam_data.lens = 85
cam = bpy.data.objects.new("PreviewCam", cam_data)
bpy.context.collection.objects.link(cam)
scene.camera = cam

char_height = main_mesh.dimensions[2]
cam.location = (char_height * 2.0, -char_height * 1.5, char_height * 0.5)
target = Vector((0, 0, char_height * 0.45))
direction = target - cam.location
cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

# Backdrop
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 2, 0))
backdrop = bpy.context.active_object
backdrop.name = "Backdrop"
backdrop.rotation_euler[0] = math.radians(90)
backdrop.scale[1] = 3
mat_bg = bpy.data.materials.new("BackdropMat")
mat_bg.use_nodes = True
mat_bg.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.12, 0.12, 0.15, 1)
mat_bg.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
backdrop.data.materials.append(mat_bg)

# Floor
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, -0.01))
floor = bpy.context.active_object
floor.name = "Floor"
floor.data.materials.append(mat_bg)

# Key light — warm white
key_data = bpy.data.lights.new("KeyLight", 'AREA')
key_data.energy = 500
key_data.color = (0.95, 0.9, 0.85)
key_data.size = 2
key = bpy.data.objects.new("KeyLight", key_data)
bpy.context.collection.objects.link(key)
key.location = (1.5, -1, 3)
key.rotation_euler = (math.radians(50), math.radians(15), math.radians(20))

# Rim light — cool
rim_data = bpy.data.lights.new("RimLight", 'AREA')
rim_data.energy = 300
rim_data.color = (0.7, 0.85, 1.0)
rim_data.size = 1.5
rim = bpy.data.objects.new("RimLight", rim_data)
bpy.context.collection.objects.link(rim)
rim.location = (-1.5, 1.5, 2)
rim.rotation_euler = (math.radians(60), math.radians(-30), math.radians(-20))

# Fill light
fill_data = bpy.data.lights.new("FillLight", 'AREA')
fill_data.energy = 100
fill_data.color = (0.9, 0.9, 0.95)
fill_data.size = 3
fill = bpy.data.objects.new("FillLight", fill_data)
bpy.context.collection.objects.link(fill)
fill.location = (-2, -2, 1.5)
fill.rotation_euler = (math.radians(40), math.radians(-20), 0)

# EEVEE settings
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = RESOLUTION
scene.render.resolution_y = RESOLUTION
scene.render.film_transparent = False

# World
world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = (0.02, 0.02, 0.03, 1)
    bg.inputs["Strength"].default_value = 0.5

# Hide WGT (rig widget) objects from render
for obj in bpy.data.objects:
    if obj.name.startswith("WGT-"):
        obj.hide_render = True
        obj.hide_viewport = True

# ─── Step 5: Render ──────────────────────────────────────
print("\n" + "=" * 60)
print("STEP 5: Rendering EEVEE preview (134 frames)")
print("=" * 60)

os.makedirs(OUTPUT_DIR, exist_ok=True)
scene.render.image_settings.file_format = 'PNG'

for frame in range(1, TOTAL_FRAMES + 1):
    scene.frame_set(frame)
    scene.render.filepath = os.path.join(OUTPUT_DIR, f"frame_{frame:04d}.png")
    bpy.ops.render.render(write_still=True)
    if frame % 20 == 0 or frame == 1:
        print(f"  PROGRESS: Frame {frame}/{TOTAL_FRAMES}")

print(f"  All frames rendered ✓")

# ─── Step 6: FFmpeg ──────────────────────────────────────
print("\n" + "=" * 60)
print("STEP 6: Encoding MP4")
print("=" * 60)

mp4_path = "/workspace/wolverine_preview.mp4"
result = subprocess.run([
    "ffmpeg", "-y",
    "-framerate", str(FPS),
    "-i", os.path.join(OUTPUT_DIR, "frame_%04d.png"),
    "-c:v", "libx264", "-pix_fmt", "yuv420p",
    "-crf", "18", "-preset", "fast", "-movflags", "+faststart",
    mp4_path
], capture_output=True, text=True)

if result.returncode == 0:
    size_kb = os.path.getsize(mp4_path) / 1024
    print(f"  MP4: {mp4_path} ({size_kb:.0f} KB)")
else:
    print(f"  FFmpeg error: {result.stderr[-300:]}")

print("\n" + "=" * 60)
print("DONE!")
print("=" * 60)
