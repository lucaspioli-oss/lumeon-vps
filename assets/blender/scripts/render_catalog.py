"""
Render room template for catalog (no character) + save fixed .blend
"""
import bpy, os, sys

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

OUTPUT_PATH = get_arg("output", "/workspace/validate_output/catalog.png")
SAVE_BLEND = get_arg("save-blend")
RESOLUTION = int(get_arg("resolution", "1024"))

scene = bpy.context.scene

print("=" * 60)
print("CATALOG RENDER — Cycles GPU (no character)")
print("=" * 60)

# ─── 1. Fix World background to pink ─────────────────────
world = scene.world
if world:
    for node in world.node_tree.nodes:
        if node.type == "BACKGROUND":
            node.inputs["Color"].default_value = (0.45, 0.12, 0.22, 1.0)
            node.inputs["Strength"].default_value = 1.5
            print(f"  World BG: pink, strength=1.5")

# ─── 2. Exposure fix ─────────────────────────────────────
scene.view_settings.exposure = 0.5
print(f"  Exposure: 0.5")

# ─── 3. Save fixed blend if requested ────────────────────
if SAVE_BLEND:
    bpy.ops.wm.save_as_mainfile(filepath=SAVE_BLEND)
    print(f"  Saved fixed .blend to: {SAVE_BLEND}")

# ─── 4. Render settings ──────────────────────────────────
scene.render.resolution_x = RESOLUTION
scene.render.resolution_y = RESOLUTION
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"

cycles = scene.cycles
cycles.samples = 64
cycles.use_denoising = True
cycles.device = "GPU"
prefs = bpy.context.preferences.addons.get("cycles")
if prefs:
    cprefs = prefs.preferences
    for ct in ["OPTIX", "CUDA"]:
        try:
            cprefs.compute_device_type = ct
            cprefs.get_devices()
            for d in cprefs.devices:
                d.use = d.type != "CPU"
            break
        except Exception:
            continue

print(f"  Engine: {scene.render.engine}, Samples: 64, Res: {RESOLUTION}")

# ─── 5. Render ────────────────────────────────────────────
os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
scene.frame_set(1)
scene.render.filepath = OUTPUT_PATH
print(f"\n  Rendering catalog image...")
bpy.ops.render.render(write_still=True)
print(f"\n  DONE — {OUTPUT_PATH}")
