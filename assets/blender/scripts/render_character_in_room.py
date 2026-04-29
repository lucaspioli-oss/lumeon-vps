"""
Render Character in Room — CYCLES GPU pipeline
Opens a room template .blend, imports a character .blend,
positions at character_spawn with per-character offsets,
renders frame-by-frame with Cycles GPU, outputs PROGRESS for tracking.

Usage:
  blender -b room_template.blend -P render_character_in_room.py -- \
    --character=/workspace/library/character_girl_01.blend \
    --output=/workspace/output \
    --frames=134 --fps=24 \
    --spawn-z=0 --spawn-rot-z=0 \
    --collection-hint="" \
    --resolution=1024 --samples=64 --target-fps=12

The template .blend must contain an empty named "character_spawn".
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
OUTPUT_DIR = get_arg("output", "/workspace/output")
FRAMES = int(get_arg("frames", "134"))
FPS = int(get_arg("fps", "24"))  # Original animation FPS
SPAWN_Z = float(get_arg("spawn-z", "0"))
SPAWN_ROT_Z = float(get_arg("spawn-rot-z", "0"))
COLLECTION_HINT = get_arg("collection-hint", "")
RESOLUTION = int(get_arg("resolution", "1024"))
SAMPLES = int(get_arg("samples", "64"))
TARGET_FPS = int(get_arg("target-fps", "12"))

print("=" * 60)
print("RENDER CHARACTER IN ROOM — Cycles GPU Pipeline")
print("=" * 60)
print(f"  Character:  {CHARACTER_BLEND}")
print(f"  Output:     {OUTPUT_DIR}")
print(f"  Animation:  {FRAMES} frames @ {FPS}fps ({FRAMES/FPS:.1f}s)")
print(f"  Target FPS: {TARGET_FPS}")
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

print(f"\n  character_spawn at: {spawn_empty.location}, rot: {spawn_empty.rotation_euler}")

# ─── 2. Import character from .blend ────────────────────────

print(f"\n  Importing character from: {CHARACTER_BLEND}")

# List available collections
with bpy.data.libraries.load(CHARACTER_BLEND) as (data_from, data_to):
    available_collections = list(data_from.collections)
    print(f"  Available collections: {available_collections}")

# Find the right collection to import
target_collection = None
if COLLECTION_HINT:
    # Try exact match first, then partial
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
    # Fallback: prefer "ASSET", then first collection
    if "ASSET" in available_collections:
        target_collection = "ASSET"
    elif len(available_collections) > 0:
        target_collection = available_collections[0]

if not target_collection:
    print("ERROR: No collection found in character .blend!")
    sys.exit(1)

print(f"  Importing collection: '{target_collection}'")

# Remember objects and collections before import
objects_before = set(bpy.data.objects.keys())
collections_before = set(bpy.data.collections.keys())

bpy.ops.wm.append(
    filepath=os.path.join(CHARACTER_BLEND, "Collection", target_collection),
    directory=os.path.join(CHARACTER_BLEND, "Collection"),
    filename=target_collection,
    link=False,
)

# Find newly imported objects
objects_after = set(bpy.data.objects.keys())
new_objects = objects_after - objects_before
print(f"  Imported {len(new_objects)} new objects")

# Find the NEWLY imported collection (handles naming conflicts with .001 suffix)
collections_after = set(bpy.data.collections.keys())
new_collections = collections_after - collections_before

imported_col = None
if new_collections:
    print(f"  New collections after import: {sorted(new_collections)}")
    # 1) Exact match (target or target.001 etc)
    for col_name in new_collections:
        if col_name == target_collection or col_name.startswith(target_collection + "."):
            imported_col = bpy.data.collections.get(col_name)
            break
    # 2) Substring match — prefer shortest name (avoids picking _hidden sub-collections)
    if not imported_col:
        matches = [c for c in new_collections if target_collection in c]
        if matches:
            matches.sort(key=len)  # shortest first = most specific
            imported_col = bpy.data.collections.get(matches[0])
    # 3) Any new collection
    if not imported_col:
        imported_col = bpy.data.collections.get(list(new_collections)[0])

# Fallback: if no new collection was created, the existing one was reused
if not imported_col:
    imported_col = bpy.data.collections.get(target_collection)

if not imported_col:
    print("ERROR: Imported collection not found in scene!")
    sys.exit(1)

print(f"  Using collection: '{imported_col.name}' ({len(imported_col.objects)} objects)")

# Find root objects — only from NEWLY imported objects to avoid conflicts
new_obj_set = set()
for obj_name in new_objects:
    obj = bpy.data.objects.get(obj_name)
    if obj:
        new_obj_set.add(obj)

root_objects = [o for o in imported_col.objects if o.parent is None and o in new_obj_set]

# Fallback: if no new roots found in collection, use collection roots directly
if not root_objects:
    root_objects = [o for o in imported_col.objects if o.parent is None]

print(f"  Root objects: {[o.name for o in root_objects]}")

# ─── 3. Create char_root intermediary empty ─────────────────

char_root = bpy.data.objects.new("char_root", None)
bpy.context.collection.objects.link(char_root)
char_root.empty_display_type = 'PLAIN_AXES'
char_root.empty_display_size = 0.5

# Position char_root at spawn point
char_root.location = spawn_empty.location.copy()
char_root.rotation_euler = spawn_empty.rotation_euler.copy()

# Apply per-character offsets
char_root.location.z += SPAWN_Z
char_root.rotation_euler.z += SPAWN_ROT_Z

print(f"\n  char_root positioned at: {char_root.location}")
print(f"  char_root rotation: {char_root.rotation_euler}")

# Parent all root objects to char_root — place AT spawn point (not keep at origin)
for obj in root_objects:
    obj.parent = char_root
    obj.matrix_parent_inverse.identity()

print(f"  Parented {len(root_objects)} root objects to char_root (at spawn point)")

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

# ─── 5. Frame range with time-remapping for perfect loop ────

scene.frame_start = 1
scene.render.fps = TARGET_FPS

if TARGET_FPS < FPS:
    # Time-remap: render fewer frames but cover the FULL animation cycle
    scene.render.frame_map_old = FPS
    scene.render.frame_map_new = TARGET_FPS
    remap_frames = math.ceil(FRAMES * TARGET_FPS / FPS)
    scene.frame_end = remap_frames
    print(f"\n  Time-remap: {FPS}fps → {TARGET_FPS}fps")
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

# ─── 6. List animations for debug ───────────────────────────

print(f"\n  Animations found:")
for obj in bpy.data.objects:
    if obj.animation_data:
        if obj.animation_data.action:
            fr = obj.animation_data.action.frame_range
            print(f"    {obj.name}: '{obj.animation_data.action.name}' frames {fr[0]:.0f}-{fr[1]:.0f}")
        if obj.animation_data.nla_tracks:
            for track in obj.animation_data.nla_tracks:
                for strip in track.strips:
                    print(f"    {obj.name}: NLA '{strip.name}' frames {strip.frame_start:.0f}-{strip.frame_end:.0f}")

# ─── 7. Render frame by frame with timing + progress ────────

print(f"\n{'='*60}")
print(f"  RENDERING {remap_frames} FRAMES (Cycles GPU)...")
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
    # PROGRESS line — parsed by the pipeline for tracking
    print(f"PROGRESS:{frame}/{remap_frames}", flush=True)
    print(f"  Frame {frame:3d}/{remap_frames}  —  {frame_elapsed:.2f}s", flush=True)

total_elapsed = time.time() - total_start

# ─── 8. Summary ──────────────────────────────────────────────

print(f"\n{'='*60}")
print(f"  CYCLES RENDER COMPLETE")
print(f"{'='*60}")
print(f"  Rendered frames: {remap_frames} (animation: {FRAMES} @ {FPS}fps → {TARGET_FPS}fps)")
print(f"  Total time:      {total_elapsed:.1f}s ({total_elapsed/60:.1f}min)")
print(f"  Avg per frame:   {sum(frame_times)/len(frame_times):.2f}s")
print(f"  Min frame:       {min(frame_times):.2f}s")
print(f"  Max frame:       {max(frame_times):.2f}s")
print(f"  Median frame:    {sorted(frame_times)[len(frame_times)//2]:.2f}s")
print(f"\n  Frames saved to: {OUTPUT_DIR}/")
print(f"{'='*60}")
