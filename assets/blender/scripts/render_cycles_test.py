"""
Cycles GPU Test — Render character in room, frame-by-frame with per-frame timing.
Same pipeline as EEVEE script but uses Cycles + GPU (CUDA/OPTIX).

Usage:
  blender -b room_template.blend -P render_cycles_test.py -- \
    --character=/workspace/library/character_girl_011.blend \
    --output=/workspace/render_output \
    --frames=10 --fps=24 \
    --spawn-z=0 --spawn-rot-z=0 \
    --collection-hint="" \
    --samples=128
"""

import bpy
import os
import sys
import time
import math

# ─── Parse CLI args after "--" ──────────────────────────────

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
OUTPUT_DIR = get_arg("output", "/workspace/render_output")
FRAMES = int(get_arg("frames", "10"))
FPS = int(get_arg("fps", "24"))
SPAWN_Z = float(get_arg("spawn-z", "0"))
SPAWN_ROT_Z = float(get_arg("spawn-rot-z", "0"))
COLLECTION_HINT = get_arg("collection-hint", "")
RESOLUTION = int(get_arg("resolution", "2048"))
SAMPLES = int(get_arg("samples", "128"))
ORIGINAL_FPS = int(get_arg("original-fps", "24"))

print("=" * 60)
print("CYCLES GPU TEST — Per-Frame Timing")
print("=" * 60)
print(f"  Character:  {CHARACTER_BLEND}")
print(f"  Output:     {OUTPUT_DIR}")
print(f"  Frames:     {FRAMES} @ {FPS}fps ({FRAMES/FPS:.1f}s)")
print(f"  SpawnZ:     {SPAWN_Z}, SpawnRotZ: {SPAWN_ROT_Z}")
print(f"  Hint:       {COLLECTION_HINT or '(none)'}")
print(f"  Resolution: {RESOLUTION}x{RESOLUTION}")
print(f"  Samples:    {SAMPLES}")

if not CHARACTER_BLEND:
    print("ERROR: --character is required")
    sys.exit(1)

os.makedirs(OUTPUT_DIR, exist_ok=True)

scene = bpy.context.scene

# ─── 1. Find character_spawn empty ──────────────────────────

spawn_empty = bpy.data.objects.get("character_spawn")
if not spawn_empty:
    print("ERROR: 'character_spawn' empty not found in template!")
    sys.exit(1)

print(f"\n  character_spawn at: {spawn_empty.location}")

# ─── 2. Import character from .blend ────────────────────────

print(f"\n  Importing character from: {CHARACTER_BLEND}")

with bpy.data.libraries.load(CHARACTER_BLEND) as (data_from, data_to):
    available_collections = list(data_from.collections)
    print(f"  Available collections: {available_collections}")

target_collection = None
if COLLECTION_HINT:
    for col_name in available_collections:
        if col_name == COLLECTION_HINT:
            target_collection = col_name
            break
    if not target_collection:
        for col_name in available_collections:
            if COLLECTION_HINT.lower() in col_name.lower():
                target_collection = col_name
                break

if not target_collection:
    if "ASSET" in available_collections:
        target_collection = "ASSET"
    elif len(available_collections) > 0:
        target_collection = available_collections[0]

if not target_collection:
    print("ERROR: No collection found in character .blend!")
    sys.exit(1)

print(f"  Importing collection: '{target_collection}'")

objects_before = set(bpy.data.objects.keys())
collections_before = set(bpy.data.collections.keys())

bpy.ops.wm.append(
    filepath=os.path.join(CHARACTER_BLEND, "Collection", target_collection),
    directory=os.path.join(CHARACTER_BLEND, "Collection"),
    filename=target_collection,
    link=False,
)

objects_after = set(bpy.data.objects.keys())
new_objects = objects_after - objects_before
print(f"  Imported {len(new_objects)} new objects")

collections_after = set(bpy.data.collections.keys())
new_collections = collections_after - collections_before

imported_col = None
if new_collections:
    print(f"  New collections: {sorted(new_collections)}")
    for col_name in new_collections:
        if col_name == target_collection or col_name.startswith(target_collection + "."):
            imported_col = bpy.data.collections.get(col_name)
            break
    if not imported_col:
        matches = [c for c in new_collections if target_collection in c]
        if matches:
            matches.sort(key=len)
            imported_col = bpy.data.collections.get(matches[0])
    if not imported_col:
        imported_col = bpy.data.collections.get(list(new_collections)[0])

if not imported_col:
    imported_col = bpy.data.collections.get(target_collection)

if not imported_col:
    print("ERROR: Imported collection not found!")
    sys.exit(1)

print(f"  Using collection: '{imported_col.name}' ({len(imported_col.objects)} objects)")

new_obj_set = set()
for obj_name in new_objects:
    obj = bpy.data.objects.get(obj_name)
    if obj:
        new_obj_set.add(obj)

root_objects = [o for o in imported_col.objects if o.parent is None and o in new_obj_set]
if not root_objects:
    root_objects = [o for o in imported_col.objects if o.parent is None]

print(f"  Root objects: {[o.name for o in root_objects]}")

# ─── 3. Position character at spawn ─────────────────────────

char_root = bpy.data.objects.new("char_root", None)
bpy.context.collection.objects.link(char_root)
char_root.empty_display_type = 'PLAIN_AXES'
char_root.empty_display_size = 0.5
char_root.location = spawn_empty.location.copy()
char_root.rotation_euler = spawn_empty.rotation_euler.copy()
char_root.location.z += SPAWN_Z
char_root.rotation_euler.z += SPAWN_ROT_Z

for obj in root_objects:
    obj.parent = char_root
    obj.matrix_parent_inverse.identity()

print(f"  Parented {len(root_objects)} roots to char_root at {char_root.location}")

# ─── 4. Configure CYCLES GPU ────────────────────────────────

scene.render.engine = "CYCLES"
scene.render.resolution_x = RESOLUTION
scene.render.resolution_y = RESOLUTION
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"

# Cycles settings
cycles = scene.cycles
cycles.samples = SAMPLES
cycles.use_denoising = True
cycles.denoiser = "OPTIX"  # GPU denoiser (fastest on RTX)
cycles.use_adaptive_sampling = True
cycles.adaptive_threshold = 0.01

# GPU device
cycles.device = "GPU"
prefs = bpy.context.preferences.addons.get("cycles")
if prefs:
    cprefs = prefs.preferences
    # Try OPTIX first (RTX native), fallback to CUDA
    for compute_type in ["OPTIX", "CUDA"]:
        try:
            cprefs.compute_device_type = compute_type
            cprefs.get_devices()
            for device in cprefs.devices:
                device.use = device.type != "CPU"
                if device.use:
                    print(f"  GPU device: {device.name} ({compute_type})")
            break
        except Exception:
            continue

# Frame range with time-remapping for perfect loop
# If rendering at lower fps than original, use frame_map to cover full animation
scene.frame_start = 1
scene.render.fps = FPS

if FPS < ORIGINAL_FPS:
    # Time-remap: render fewer frames but cover the FULL animation cycle
    # frame_map_old/new ratio stretches time so rendered frames map to full range
    scene.render.frame_map_old = ORIGINAL_FPS
    scene.render.frame_map_new = FPS
    # Calculate how many frames needed at target fps to cover full animation
    remap_frames = math.ceil(FRAMES * FPS / ORIGINAL_FPS)
    scene.frame_end = remap_frames
    print(f"\n  Time-remap: {ORIGINAL_FPS}fps → {FPS}fps")
    print(f"  Original animation: {FRAMES} frames")
    print(f"  Rendering {remap_frames} frames (covers full {FRAMES}-frame animation)")
else:
    scene.frame_end = FRAMES
    scene.render.frame_map_old = 100
    scene.render.frame_map_new = 100
    remap_frames = FRAMES

print(f"\n  Render engine: CYCLES (GPU)")
print(f"  Samples: {SAMPLES} (adaptive threshold: {cycles.adaptive_threshold})")
print(f"  Denoiser: {cycles.denoiser}")
print(f"  Resolution: {RESOLUTION}x{RESOLUTION}")
print(f"  Frames to render: 1-{remap_frames}")

# ─── 5. Render frame by frame with timing ───────────────────

print(f"\n{'='*60}")
print(f"  RENDERING {remap_frames} FRAMES...")
print(f"{'='*60}\n")

frame_times = []
total_start = time.time()

for frame in range(1, remap_frames + 1):
    scene.frame_set(frame)
    scene.render.filepath = os.path.join(OUTPUT_DIR, f"frame_{frame:04d}")

    frame_start = time.time()
    bpy.ops.render.render(write_still=True)
    frame_elapsed = time.time() - frame_start

    frame_times.append(frame_elapsed)
    print(f"  Frame {frame:3d}/{remap_frames}  —  {frame_elapsed:.2f}s")

total_elapsed = time.time() - total_start

# ─── 6. Summary ──────────────────────────────────────────────

print(f"\n{'='*60}")
print(f"  CYCLES RENDER COMPLETE")
print(f"{'='*60}")
print(f"  Rendered frames: {remap_frames} (animation: {FRAMES} @ {ORIGINAL_FPS}fps → {FPS}fps)")
print(f"  Total time:      {total_elapsed:.1f}s ({total_elapsed/60:.1f}min)")
print(f"  Avg per frame:   {sum(frame_times)/len(frame_times):.2f}s")
print(f"  Min frame:       {min(frame_times):.2f}s")
print(f"  Max frame:       {max(frame_times):.2f}s")
print(f"  Median frame:    {sorted(frame_times)[len(frame_times)//2]:.2f}s")

print(f"\n  Frames saved to: {OUTPUT_DIR}/")
print(f"{'='*60}")
