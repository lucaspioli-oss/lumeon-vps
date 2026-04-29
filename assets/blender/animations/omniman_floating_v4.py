import bpy
import math
import mathutils
import time
import subprocess
import os
import bmesh

# ============================================================
# Omni Man — Floating Idle V4 (FINAL)
# - Studio backdrop (dramatic red)
# - Camera orbit ±10°
# - Relaxed hands (subtle finger movement, NO fists)
# - Torso lean back 4°
# - Cape +35% boost
# - NO blinks
# 120 frames @ 24fps = 5s seamless loop
# ============================================================

TOTAL_FRAMES = 120
FPS = 24
CHAR_FILE = "/workspace/character_omniman_05.blend"
COLLECTION_HINT = "Omni Man Animated"
OUTPUT_DIR = "/workspace/omniman_floating_v4_frames"
OUTPUT_MP4 = "/workspace/omniman_floating_v4.mp4"

ORBIT_AMPLITUDE = math.radians(10)
ORBIT_FREQ = 1
TORSO_LEAN = math.radians(-4)
CAPE_BOOST = 1.35

print("=" * 60)
print("  OMNI MAN — FLOATING IDLE V4 (FINAL)")
print("=" * 60)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = TOTAL_FRAMES
scene.render.fps = FPS

# ---- Import ----
print("\n[1/5] Importing...")
with bpy.data.libraries.load(CHAR_FILE) as (data_from, data_to):
    matched = [c for c in data_from.collections if c == COLLECTION_HINT]
    data_to.collections = matched if matched else data_from.collections[:1]

for coll in data_to.collections:
    if coll is None:
        continue
    scene.collection.children.link(coll)
    char_root = bpy.data.objects.new("_char_root", None)
    scene.collection.objects.link(char_root)
    char_root.location = (0, 0, 0.35)
    char_root.rotation_euler = (0, 0, 0)
    coll_obj_names = {o.name for o in coll.all_objects}
    for obj in coll.all_objects:
        if obj.parent is None or obj.parent.name not in coll_obj_names:
            obj.parent = char_root
            obj.matrix_parent_inverse = mathutils.Matrix.Identity(4)
            obj.location = (0, 0, 0)
            obj.rotation_euler = (0, 0, 0)

rig = None
for obj in bpy.data.objects:
    if obj.type == 'ARMATURE' and 'rig' in obj.name.lower() and obj.name != 'metarig':
        rig = obj
        break

if not rig:
    raise SystemExit("ERROR: No rig found!")
print(f"  Rig: {rig.name}")

# ---- Animation ----
print("\n[2/5] Animating...")
if not rig.animation_data:
    rig.animation_data_create()
if rig.animation_data.nla_tracks:
    for track in rig.animation_data.nla_tracks:
        track.mute = True
rig.animation_data.action = None
action = bpy.data.actions.new("FloatingIdle_V4")
rig.animation_data.action = action

def get_pb(name):
    return rig.pose.bones.get(name)

def sine_val(frame, amp, freq, phase, offset=0.0):
    t = (frame - 1) / TOTAL_FRAMES
    return offset + amp * math.sin(2 * math.pi * freq * t + phase)

def kf_sine(pb, prop, idx, amp, freq, phase, offset=0.0):
    for f in range(1, TOTAL_FRAMES + 1):
        val = sine_val(f, amp, freq, phase, offset)
        if prop == 'location':
            pb.location[idx] = val
            pb.keyframe_insert(data_path="location", index=idx, frame=f)
        elif prop == 'rotation_euler':
            pb.rotation_euler[idx] = val
            pb.keyframe_insert(data_path="rotation_euler", index=idx, frame=f)

def kf_composite(pb, prop, idx, comps):
    for f in range(1, TOTAL_FRAMES + 1):
        val = sum(sine_val(f, a, fr, p) for a, fr, p in comps)
        if prop == 'location':
            pb.location[idx] = val
            pb.keyframe_insert(data_path="location", index=idx, frame=f)
        elif prop == 'rotation_euler':
            pb.rotation_euler[idx] = val
            pb.keyframe_insert(data_path="rotation_euler", index=idx, frame=f)

for pb in rig.pose.bones:
    pb.rotation_mode = 'XYZ'

# ROOT
root = get_pb('root')
if root:
    kf_composite(root, 'location', 2, [(0.10, 1, 0), (0.025, 2, math.pi/3)])
    kf_sine(root, 'location', 0, 0.02, 0.5, math.pi/3)
    kf_sine(root, 'location', 1, 0.015, 0.5, math.pi/2)
    print("  root: bob")

# TORSO
torso = get_pb('torso')
if torso:
    kf_composite(torso, 'rotation_euler', 0, [(math.radians(1.8), 2, 0), (math.radians(0.5), 1, math.pi/4)])
    kf_sine(torso, 'rotation_euler', 2, math.radians(1.2), 1, math.pi/4)
    print("  torso: breathing")

# HIPS
hips = get_pb('hips')
if hips:
    kf_sine(hips, 'rotation_euler', 0, math.radians(0.8), 1, math.pi)
    kf_sine(hips, 'rotation_euler', 2, math.radians(0.5), 0.5, 0)

# SPINE + lean
for i, name in enumerate(['spine_fk.001', 'spine_fk.002', 'spine_fk.003']):
    pb = get_pb(name)
    if pb:
        lean = TORSO_LEAN * (0.3 + i * 0.35)
        kf_sine(pb, 'rotation_euler', 0, math.radians(0.4 + i * 0.3), 1, i * math.pi / 3, offset=lean)
        print(f"  {name}: lean {math.degrees(lean):.1f}°")

# HEAD
head = get_pb('head')
if head:
    kf_composite(head, 'rotation_euler', 1, [(math.radians(4.5), 1, 0), (math.radians(1.5), 2, math.pi/2)])
    kf_sine(head, 'rotation_euler', 0, math.radians(1.5), 0.5, math.pi/3, offset=math.radians(3))
    print("  head: look")

# NECK
neck = get_pb('neck')
if neck:
    kf_sine(neck, 'rotation_euler', 1, math.radians(2.0), 1, math.pi/6)
    kf_sine(neck, 'rotation_euler', 0, math.radians(0.8), 0.5, math.pi/4)

# EYES
eye_common = get_pb('eye_common')
if eye_common:
    kf_composite(eye_common, 'location', 0, [(0.006, 3, 0), (0.003, 1, math.pi/4)])
    kf_composite(eye_common, 'location', 2, [(0.004, 2, math.pi/2), (0.002, 3, math.pi)])
    print("  eyes: look")

# CAPE
cape_chains = [
    ['bone.004', 'bone.002', 'bone.02', 'bone.005', 'bone.03', 'bone.006'],
    ['bone.007', 'bone.008', 'bone.009', 'bone.010', 'bone.011', 'bone.012'],
    ['bone.014', 'bone.015', 'bone.016', 'bone.017', 'bone.018', 'bone.019'],
]
cape_roots = ['bone.01', 'bone.003', 'bone.013', 'bone.020', 'bone.021']

for i, rn in enumerate(cape_roots):
    pb = get_pb(rn)
    if pb:
        p = i * math.pi / 5
        kf_composite(pb, 'rotation_euler', 0, [
            (math.radians(3.0 * CAPE_BOOST), 1 + i * 0.15, p),
            (math.radians(1.0 * CAPE_BOOST), 2.5 + i * 0.2, p + math.pi/2),
        ])
        kf_sine(pb, 'rotation_euler', 2, math.radians(1.5 * CAPE_BOOST), 0.5 + i * 0.1, p + math.pi/3)

for ci, chain in enumerate(cape_chains):
    bf = 1.5 + ci * 0.25
    bp = ci * math.pi / 3
    for bi, bn in enumerate(chain):
        pb = get_pb(bn)
        if pb:
            a = (1.0 + bi * 0.6) * CAPE_BOOST
            pd = bi * math.pi / 4
            kf_composite(pb, 'rotation_euler', 0, [
                (math.radians(3.5 * a), bf, bp + pd),
                (math.radians(1.2 * a), bf * 1.7, bp + pd + math.pi/3),
            ])
            kf_sine(pb, 'rotation_euler', 2, math.radians(1.5 * a), bf * 0.7, bp + pd + math.pi/2)
print("  cape: 3 chains + 5 roots")

# SHOULDERS
for side in ['L', 'R']:
    pb = get_pb(f'shoulder.{side}')
    if pb:
        sign = 1 if side == 'L' else -1
        kf_sine(pb, 'rotation_euler', 0, math.radians(0.8), 2, 0)
        kf_sine(pb, 'rotation_euler', 2, math.radians(0.4) * sign, 1, math.pi/4)

# ARMS
for side in ['L', 'R']:
    sign = 1 if side == 'L' else -1
    ua = get_pb(f'upper_arm_fk.{side}')
    fa = get_pb(f'forearm_fk.{side}')
    if ua:
        kf_sine(ua, 'rotation_euler', 0, math.radians(1.5), 1, math.pi/4 * sign)
        kf_sine(ua, 'rotation_euler', 2, math.radians(0.8), 0.5, math.pi/3)
    if fa:
        kf_sine(fa, 'rotation_euler', 0, math.radians(1.0), 1, math.pi/2 * sign)

# HANDS
for side in ['L', 'R']:
    sign = 1 if side == 'L' else -1
    hfk = get_pb(f'hand_fk.{side}')
    if hfk:
        kf_sine(hfk, 'rotation_euler', 0, math.radians(1.5), 1, math.pi/3 * sign)
        kf_sine(hfk, 'rotation_euler', 2, math.radians(1.0), 0.5, 0)

# FINGERS — Relaxed subtle movement (like V1, NO fist)
for side in ['L', 'R']:
    for fi, fn in enumerate(['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb']):
        pb = get_pb(f'{fn}.01.{side}')
        if pb:
            kf_sine(pb, 'rotation_euler', 0, math.radians(2.5), 1, fi * math.pi / 5)
print("  hands: relaxed fingers")

print("  Animation V4 done!")

# ============================================================
# [3/5] SCENE — Studio Backdrop
# ============================================================
print("\n[3/5] Scene setup...")

# Backdrop
def create_backdrop(color, width=20, height=14, depth=12, curve_res=32):
    mesh = bpy.data.meshes.new("Backdrop")
    obj = bpy.data.objects.new("Backdrop", mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    hw = width / 2
    cr = 4.0
    rows = []
    for i in range(6):
        t = i / 5
        y = -depth + t * depth
        rows.append([bm.verts.new((-hw, y, 0)), bm.verts.new((hw, y, 0))])
    for i in range(1, curve_res + 1):
        ang = (math.pi / 2) * (i / curve_res)
        y = cr * math.sin(ang)
        z = cr - cr * math.cos(ang)
        rows.append([bm.verts.new((-hw, y, z)), bm.verts.new((hw, y, z))])
    for i in range(1, 6):
        t = i / 5
        z = cr + t * (height - cr)
        rows.append([bm.verts.new((-hw, cr, z)), bm.verts.new((hw, cr, z))])
    for i in range(len(rows) - 1):
        v1, v2 = rows[i]
        v3, v4 = rows[i + 1]
        bm.faces.new([v1, v2, v4, v3])
    bm.to_mesh(mesh)
    bm.free()
    mat = bpy.data.materials.new("BackdropMat")
    mat.use_nodes = True
    ns = mat.node_tree.nodes
    ls = mat.node_tree.links
    for n in ns:
        ns.remove(n)
    out = ns.new('ShaderNodeOutputMaterial')
    bsdf = ns.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.0
    ls.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj

bd_color = (0.16, 0.03, 0.03)
create_backdrop(bd_color)

# World
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    r, g, b = bd_color
    bg.inputs["Color"].default_value = (r * 0.8, g * 0.8, b * 0.8, 1.0)
    bg.inputs["Strength"].default_value = 1.0

# Bounds
scene.frame_set(1)
bpy.context.view_layer.update()
cands = []
for obj in bpy.data.objects:
    if obj.type != 'MESH' or obj.name == 'Backdrop':
        continue
    if 'WGT' in obj.name or 'wgt' in obj.name:
        continue
    if not obj.data.materials or len(obj.data.materials) == 0:
        continue
    if len(obj.data.vertices) < 50:
        continue
    try:
        bbox = [obj.matrix_world @ mathutils.Vector(c) for c in obj.bound_box]
        mn = mathutils.Vector((min(v.x for v in bbox), min(v.y for v in bbox), min(v.z for v in bbox)))
        mx = mathutils.Vector((max(v.x for v in bbox), max(v.y for v in bbox), max(v.z for v in bbox)))
        cands.append({"min": mn, "max": mx})
    except:
        pass

if cands:
    min_x = min(c["min"].x for c in cands)
    max_x = max(c["max"].x for c in cands)
    min_z = min(c["min"].z for c in cands)
    max_z = max(c["max"].z for c in cands)
else:
    min_x, max_x, min_z, max_z = -0.5, 0.5, 0, 2.0

cx = (min_x + max_x) / 2
cz = (min_z + max_z) / 2
ch = max_z - min_z
cw = max_x - min_x

# Camera with orbit
cam_data = bpy.data.cameras.new("Camera")
camera = bpy.data.objects.new("Camera", cam_data)
scene.collection.objects.link(camera)
scene.camera = camera
cam_data.lens = 50
cam_data.sensor_width = 36

margin = 1.30
fov = 2 * math.atan(cam_data.sensor_width / (2 * cam_data.lens))
needed = max(ch, cw) * margin
cam_dist = max(min((needed / 2) / math.tan(fov / 2), 8.0), 2.5)

for frame in range(1, TOTAL_FRAMES + 1):
    t = (frame - 1) / TOTAL_FRAMES
    oa = ORBIT_AMPLITUDE * math.sin(2 * math.pi * ORBIT_FREQ * t)
    cam_x = cx + cam_dist * math.sin(oa)
    cam_y = -cam_dist * math.cos(oa)
    camera.location = (cam_x, cam_y, cz)
    camera.keyframe_insert(data_path="location", frame=frame)
    d = mathutils.Vector((cx, 0, cz)) - mathutils.Vector((cam_x, cam_y, cz))
    camera.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    camera.keyframe_insert(data_path="rotation_euler", frame=frame)

print(f"  Camera orbit ±10°, dist={cam_dist:.2f}")

# Lighting
def add_light(name, energy, color, location, rotation, size=3.0):
    light = bpy.data.lights.new(name, 'AREA')
    light.energy = energy
    light.color = color
    light.size = size
    o = bpy.data.objects.new(name, light)
    scene.collection.objects.link(o)
    o.location = location
    o.rotation_euler = rotation

tz = max_z
add_light("Key", 300, (1.0, 0.93, 0.85), (cx+2, -cam_dist*0.3, tz+2), (math.radians(70), 0, math.radians(-20)), 5)
add_light("Fill", 150, (0.95, 0.90, 0.85), (cx-2, -cam_dist*0.5, cz+0.5), (math.radians(20), 0, math.radians(30)), 7)
add_light("Rim", 250, (1.0, 0.3, 0.1), (cx-1.5, 1.5, tz+0.5), (math.radians(-50), 0, math.radians(-20)), 3)
add_light("Accent", 80, (1.0, 0.6, 0.2), (cx+2.5, 0.5, cz), (0, 0, math.radians(-90)), 2)
add_light("FrontFill", 80, (0.95, 0.93, 0.90), (cx, -cam_dist*0.9, cz), (0, 0, 0), 10)
print("  Lights: 5")

# EEVEE
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 1024
scene.render.resolution_y = 1024
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.compression = 30
try:
    scene.eevee.use_gtao = True
    scene.eevee.use_bloom = True
    scene.eevee.bloom_threshold = 0.5
    scene.eevee.bloom_intensity = 0.06
    scene.eevee.use_ssr = True
    scene.eevee.taa_render_samples = 32
except:
    pass

# ============================================================
# [4/5] RENDER
# ============================================================
os.makedirs(OUTPUT_DIR, exist_ok=True)
print(f"\n[4/5] Rendering {TOTAL_FRAMES} frames...")
t0 = time.time()
for i, f in enumerate(range(1, TOTAL_FRAMES + 1)):
    scene.frame_set(f)
    scene.render.filepath = f"{OUTPUT_DIR}/frame_{f:04d}.png"
    tf = time.time()
    bpy.ops.render.render(write_still=True)
    el = time.time() - tf
    if i % 20 == 0 or i == TOTAL_FRAMES - 1:
        print(f"  {f}/{TOTAL_FRAMES} ({el:.1f}s)")
rt = time.time() - t0
print(f"  Done: {rt:.0f}s ({rt/60:.1f}min)")

# ============================================================
# [5/5] FFMPEG
# ============================================================
print("\n[5/5] Encoding...")
subprocess.run([
    "ffmpeg", "-y", "-framerate", str(FPS),
    "-i", f"{OUTPUT_DIR}/frame_%04d.png",
    "-c:v", "libx264", "-pix_fmt", "yuv420p",
    "-crf", "18", "-preset", "fast", "-movflags", "+faststart",
    OUTPUT_MP4
], capture_output=True)

if os.path.exists(OUTPUT_MP4):
    sz = os.path.getsize(OUTPUT_MP4) / 1024 / 1024
    print(f"  MP4: {OUTPUT_MP4} ({sz:.1f}MB)")

print(f"\n{'='*60}")
print(f"  V4 FINAL DONE!")
print(f"{'='*60}")
