import bpy
import os

print("=" * 50)
print("RENDER VIDEO — Scene 1 test (10fps, full Idle animation)")
print("=" * 50)

OUTPUT_DIR = "/workspace/output_scene1_10fps"
TARGET_FPS = 10
TARGET_FRAMES = 56  # 5.6 seconds at 10fps

os.makedirs(OUTPUT_DIR, exist_ok=True)

scene = bpy.context.scene

# Original animation info
orig_start = scene.frame_start
orig_end = 134  # Full Idle animation range
orig_duration = orig_end - orig_start + 1

print(f"  Original: frames {orig_start}-{orig_end} ({orig_duration} frames at 24fps)")

# Time remap: fit 134 original frames into 56 output frames
scene.frame_start = 1
scene.frame_end = TARGET_FRAMES
scene.render.fps = TARGET_FPS
scene.render.frame_map_old = orig_duration
scene.render.frame_map_new = TARGET_FRAMES

print(f"  Time remap: {orig_duration} -> {TARGET_FRAMES} frames")
print(f"  Output: {TARGET_FRAMES} frames at {TARGET_FPS}fps = {TARGET_FRAMES/TARGET_FPS:.1f}s")

# Render settings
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
