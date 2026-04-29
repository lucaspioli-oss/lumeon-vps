import bpy
import os
import sys

print("=" * 50)
print("RENDER VIDEO — room_template_v2.blend")
print("=" * 50)

# Config
OUTPUT_DIR = "/workspace/output"
FPS = 15
TOTAL_FRAMES = 30  # 2 seconds at 15fps
RESOLUTION_X = 1920
RESOLUTION_Y = 1920

os.makedirs(OUTPUT_DIR, exist_ok=True)

scene = bpy.context.scene

# Set render settings
scene.render.engine = "CYCLES"
scene.cycles.device = "GPU"
scene.render.resolution_x = RESOLUTION_X
scene.render.resolution_y = RESOLUTION_Y
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"

# Frame range
scene.frame_start = 1
scene.frame_end = TOTAL_FRAMES
scene.render.fps = FPS

# Output path (frame numbers appended automatically)
scene.render.filepath = os.path.join(OUTPUT_DIR, "frame_")

# GPU compute
prefs = bpy.context.preferences.addons.get("cycles")
if prefs:
    prefs.preferences.compute_device_type = "CUDA"
    prefs.preferences.get_devices()
    for device in prefs.preferences.devices:
        device.use = device.type == "CUDA"
        if device.use:
            print(f"  GPU: {device.name}")

# Lower samples for speed (preview quality is fine for a test)
scene.cycles.samples = 128
scene.cycles.use_denoising = True

# Check for animations
has_animation = False
for obj in bpy.data.objects:
    if obj.animation_data and obj.animation_data.action:
        has_animation = True
        print(f"  Animation found: {obj.name} ({obj.animation_data.action.name})")

if not has_animation:
    print("  No object animations found — rendering static frames (light may animate)")

# Check if there are world/light animations
for light in bpy.data.lights:
    if light.animation_data and light.animation_data.action:
        print(f"  Light animation: {light.name}")
        has_animation = True

world = scene.world
if world and world.animation_data and world.animation_data.action:
    print(f"  World animation found")
    has_animation = True

print(f"\n  Rendering {TOTAL_FRAMES} frames at {FPS}fps ({TOTAL_FRAMES/FPS}s)")
print(f"  Resolution: {RESOLUTION_X}x{RESOLUTION_Y}")
print(f"  Output: {OUTPUT_DIR}/frame_####.png")
print(f"  Engine: Cycles GPU, {scene.cycles.samples} samples")

# Render animation
print("\n  Starting render...")
bpy.ops.render.render(animation=True)

print(f"\n  Render complete!")
print(f"  Frames saved to: {OUTPUT_DIR}/")
print("=" * 50)
