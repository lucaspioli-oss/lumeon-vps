import bpy
import os

print("=" * 50)
print("RENDER VIDEO — Scene 1 test (5fps, full animation)")
print("=" * 50)

OUTPUT_DIR = "/workspace/output_scene1_5fps"
TARGET_FPS = 5
TARGET_FRAMES = 25  # 5 seconds at 5fps

os.makedirs(OUTPUT_DIR, exist_ok=True)

scene = bpy.context.scene

# 1. Find the original animation range
orig_start = scene.frame_start
orig_end = scene.frame_end
orig_fps = scene.render.fps
orig_duration = orig_end - orig_start + 1

print(f"  Original: frames {orig_start}-{orig_end} at {orig_fps}fps")
print(f"  Original duration: {orig_duration / orig_fps:.2f}s ({orig_duration} frames)")

# Check actions
for action in bpy.data.actions:
    fr = action.frame_range
    print(f"  Action '{action.name}': frames {fr[0]:.0f}-{fr[1]:.0f}")

# 2. Time remap: fit full animation into 25 output frames
scene.frame_start = 1
scene.frame_end = TARGET_FRAMES
scene.render.fps = TARGET_FPS

# Map original frame count to target frame count
# This makes Blender sample the full animation across 25 output frames
scene.render.frame_map_old = orig_duration
scene.render.frame_map_new = TARGET_FRAMES

print(f"\n  Time remap: {orig_duration} original frames -> {TARGET_FRAMES} output frames")
print(f"  Output: {TARGET_FRAMES} frames at {TARGET_FPS}fps = {TARGET_FRAMES/TARGET_FPS:.1f}s")

# 3. Render settings
scene.render.engine = "CYCLES"
scene.cycles.device = "GPU"
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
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

scene.cycles.samples = 128
scene.cycles.use_denoising = True

print(f"  Resolution: {scene.render.resolution_x}x{scene.render.resolution_y}")
print(f"  Engine: Cycles GPU, {scene.cycles.samples} samples")

print("\n  Starting render...")
bpy.ops.render.render(animation=True)

print(f"\n  Render complete!")
print("=" * 50)
