import bpy
import os

print("=" * 50)
print("RENDER VIDEO — Scene 1 test")
print("=" * 50)

OUTPUT_DIR = "/workspace/output_scene1"
FPS = 24
TOTAL_FRAMES = 96  # 4 seconds at 24fps

os.makedirs(OUTPUT_DIR, exist_ok=True)

scene = bpy.context.scene

# Render settings
scene.render.engine = "CYCLES"
scene.cycles.device = "GPU"
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"

# Frame range
scene.frame_start = 1
scene.frame_end = TOTAL_FRAMES
scene.render.fps = FPS

# Output path
scene.render.filepath = os.path.join(OUTPUT_DIR, "frame_")

# GPU setup
prefs = bpy.context.preferences.addons.get("cycles")
if prefs:
    prefs.preferences.compute_device_type = "CUDA"
    prefs.preferences.get_devices()
    for device in prefs.preferences.devices:
        device.use = device.type == "CUDA"
        if device.use:
            print(f"  GPU: {device.name}")

# Quality
scene.cycles.samples = 128
scene.cycles.use_denoising = True

# Log scene info
print(f"  Resolution: {scene.render.resolution_x}x{scene.render.resolution_y}")
print(f"  Rendering {TOTAL_FRAMES} frames at {FPS}fps ({TOTAL_FRAMES/FPS}s)")
print(f"  Engine: Cycles GPU, {scene.cycles.samples} samples")
print(f"  Output: {OUTPUT_DIR}/frame_####.png")

# Check animations
for obj in bpy.data.objects:
    if obj.animation_data and obj.animation_data.action:
        print(f"  Animation: {obj.name} ({obj.animation_data.action.name})")

print("\n  Starting render...")
bpy.ops.render.render(animation=True)

print(f"\n  Render complete!")
print("=" * 50)
