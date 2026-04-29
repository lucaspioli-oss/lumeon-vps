import bpy
import math
import mathutils
import time
import subprocess
import os
import bmesh

# ============================================================
# Omni Man — Floating Idle V2
# Improvements: camera orbit, fists, torso lean, cape boost,
#               blink via constraint influence toggle
# 120 frames @ 24fps = 5s seamless loop
# ============================================================

TOTAL_FRAMES = 120
FPS = 24
CHAR_FILE = "/workspace/character_omniman_05.blend"
COLLECTION_HINT = "Omni Man Animated"
OUTPUT_DIR = "/workspace/omniman_floating_v2_frames"
OUTPUT_MP4 = "/workspace/omniman_floating_v2.mp4"
SAVE_BLEND = "/workspace/omniman_floating_idle_v2.blend"

# Camera orbit config
ORBIT_AMPLITUDE = math.radians(10)  # ±10° sweep
ORBIT_FREQ = 1  # 1 full back-and-forth per loop

# Torso lean (backward = negative X rotation in bone local space)
TORSO_LEAN_OFFSET = math.radians(-4)  # 4° backward lean

# Cape intensity multiplier vs V1
CAPE_BOOST = 1.35

print("=" * 60)
print("  OMNI MAN — FLOATING IDLE V2")
print("  Camera orbit | Fists | Torso lean | Cape boost")
print("=" * 60)

# ---- Clean scene ----
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = TOTAL_FRAMES
scene.render.fps = FPS

# ---- Import character ----
print("\n[1/6] Importing character...")
with bpy.data.libraries.load(CHAR_FILE) as (data_from, data_to):
    matched = [c for c in data_from.collections if c == COLLECTION_HINT]
    data_to.collections = matched if matched else data_from.collections[:1]

for coll in data_to.collections:
    if coll is None:
        continue
    scene.collection.children.link(coll)
    print(f"  Collection: {coll.name}")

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

# ---- Find rig ----
rig = None
for obj in bpy.data.objects:
    if obj.type == 'ARMATURE' and 'rig' in obj.name.lower() and obj.name != 'metarig':
        rig = obj
        break

if not rig:
    raise SystemExit("ERROR: No rig found!")

print(f"  Rig: {rig.name} ({len(rig.data.bones)} bones)")

# ---- Setup animation ----
print("\n[2/6] Creating FloatingIdle V2 animation...")

if not rig.animation_data:
    rig.animation_data_create()

if rig.animation_data.nla_tracks:
    for track in rig.animation_data.nla_tracks:
        track.mute = True
    print("  Muted NLA tracks")

rig.animation_data.action = None
action = bpy.data.actions.new("FloatingIdle_V2")
rig.animation_data.action = action

# ---- Helpers ----
def get_pb(name):
    return rig.pose.bones.get(name)

def sine_val(frame, amp, freq, phase, offset=0.0):
    t = (frame - 1) / TOTAL_FRAMES
    return offset + amp * math.sin(2 * math.pi * freq * t + phase)

def keyframe_sine(pbone, prop, idx, amp, freq, phase, offset=0.0):
    for frame in range(1, TOTAL_FRAMES + 1):
        val = sine_val(frame, amp, freq, phase, offset)
        if prop == 'location':
            pbone.location[idx] = val
            pbone.keyframe_insert(data_path="location", index=idx, frame=frame)
        elif prop == 'rotation_euler':
            pbone.rotation_euler[idx] = val
            pbone.keyframe_insert(data_path="rotation_euler", index=idx, frame=frame)

def keyframe_composite_sine(pbone, prop, idx, components):
    for frame in range(1, TOTAL_FRAMES + 1):
        val = sum(sine_val(frame, a, f, p) for a, f, p in components)
        if prop == 'location':
            pbone.location[idx] = val
            pbone.keyframe_insert(data_path="location", index=idx, frame=frame)
        elif prop == 'rotation_euler':
            pbone.rotation_euler[idx] = val
            pbone.keyframe_insert(data_path="rotation_euler", index=idx, frame=frame)

def keyframe_blink_v2(lid_bone, close_frame, amount=-0.025):
    """Blink V2: larger amplitude + try disabling constraint during blink"""
    if not lid_bone:
        return

    # Try to keyframe the LIMIT_DISTANCE constraint influence
    limit_const = None
    for c in lid_bone.constraints:
        if c.type == 'LIMIT_DISTANCE':
            limit_const = c
            break

    # Default: open, constraint active
    lid_bone.location[2] = 0
    lid_bone.keyframe_insert(data_path="location", index=2, frame=1)
    lid_bone.keyframe_insert(data_path="location", index=2, frame=TOTAL_FRAMES)

    if limit_const:
        limit_const.influence = 1.0
        limit_const.keyframe_insert(data_path="influence", frame=1)
        limit_const.keyframe_insert(data_path="influence", frame=TOTAL_FRAMES)

    # Before blink: open, constraint on
    lid_bone.location[2] = 0
    lid_bone.keyframe_insert(data_path="location", index=2, frame=close_frame - 3)
    if limit_const:
        limit_const.influence = 1.0
        limit_const.keyframe_insert(data_path="influence", frame=close_frame - 3)

    # Blink start: reduce constraint, start closing
    if limit_const:
        limit_const.influence = 0.0
        limit_const.keyframe_insert(data_path="influence", frame=close_frame - 1)

    lid_bone.location[2] = amount * 0.6
    lid_bone.keyframe_insert(data_path="location", index=2, frame=close_frame - 1)

    # Fully closed
    lid_bone.location[2] = amount
    lid_bone.keyframe_insert(data_path="location", index=2, frame=close_frame)
    lid_bone.keyframe_insert(data_path="location", index=2, frame=close_frame + 1)

    # Opening
    lid_bone.location[2] = amount * 0.3
    lid_bone.keyframe_insert(data_path="location", index=2, frame=close_frame + 2)

    # Fully open, constraint back
    lid_bone.location[2] = 0
    lid_bone.keyframe_insert(data_path="location", index=2, frame=close_frame + 4)
    if limit_const:
        limit_const.influence = 1.0
        limit_const.keyframe_insert(data_path="influence", frame=close_frame + 4)

# Set all pose bones to Euler XYZ
for pb in rig.pose.bones:
    pb.rotation_mode = 'XYZ'

# ============================================================
# ANIMATION
# ============================================================

# --- 1. ROOT: Floating bob ---
root = get_pb('root')
if root:
    keyframe_composite_sine(root, 'location', 2, [
        (0.10, 1, 0),
        (0.025, 2, math.pi/3),
    ])
    keyframe_sine(root, 'location', 0, 0.02, 0.5, math.pi/3)
    keyframe_sine(root, 'location', 1, 0.015, 0.5, math.pi/2)
    print("  root: floating bob")

# --- 2. TORSO: Breathing + sway + LEAN BACK ---
torso = get_pb('torso')
if torso:
    keyframe_composite_sine(torso, 'rotation_euler', 0, [
        (math.radians(1.8), 2, 0),
        (math.radians(0.5), 1, math.pi/4),
    ])
    keyframe_sine(torso, 'rotation_euler', 2, math.radians(1.2), 1, math.pi/4)
    print("  torso: breathing + sway")

# --- 3. HIPS: Counter-movement ---
hips = get_pb('hips')
if hips:
    keyframe_sine(hips, 'rotation_euler', 0, math.radians(0.8), 1, math.pi)
    keyframe_sine(hips, 'rotation_euler', 2, math.radians(0.5), 0.5, 0)
    print("  hips: counter-sway")

# --- 4. SPINE: Wave + BACKWARD LEAN ---
for i, name in enumerate(['spine_fk.001', 'spine_fk.002', 'spine_fk.003']):
    pb = get_pb(name)
    if pb:
        phase = i * math.pi / 3
        # Progressive lean: spine.003 leans most
        lean = TORSO_LEAN_OFFSET * (0.3 + i * 0.35)  # ~1.2° / 2.6° / 4°
        keyframe_sine(pb, 'rotation_euler', 0, math.radians(0.4 + i * 0.3), 1, phase, offset=lean)
        print(f"  {name}: wave + lean {math.degrees(lean):.1f}°")

# --- 5. HEAD: Slow, authoritative look ---
head = get_pb('head')
if head:
    keyframe_composite_sine(head, 'rotation_euler', 1, [
        (math.radians(4.5), 1, 0),
        (math.radians(1.5), 2, math.pi/2),
    ])
    # Slight upward tilt (looking down on people) — positive X = nod forward
    keyframe_sine(head, 'rotation_euler', 0, math.radians(1.5), 0.5, math.pi/3, offset=math.radians(3))
    print("  head: slow look + slight uptilt")

# --- 6. NECK: Partial follow ---
neck = get_pb('neck')
if neck:
    keyframe_sine(neck, 'rotation_euler', 1, math.radians(2.0), 1, math.pi/6)
    keyframe_sine(neck, 'rotation_euler', 0, math.radians(0.8), 0.5, math.pi/4)
    print("  neck: follow")

# --- 7. EYES: Look around ---
eye_common = get_pb('eye_common')
if eye_common:
    keyframe_composite_sine(eye_common, 'location', 0, [
        (0.006, 3, 0),
        (0.003, 1, math.pi/4),
    ])
    keyframe_composite_sine(eye_common, 'location', 2, [
        (0.004, 2, math.pi/2),
        (0.002, 3, math.pi),
    ])
    print("  eyes: look around")

# --- 8. EYELIDS: Blinks V2 (with constraint toggle) ---
lid_tl = get_pb('lid.T.L')
lid_tr = get_pb('lid.T.R')
if lid_tl and lid_tr:
    blink_frames = [28, 68, 100]
    for bf in blink_frames:
        keyframe_blink_v2(lid_tl, bf)
        keyframe_blink_v2(lid_tr, bf)
    print(f"  eyelids: {len(blink_frames)} blinks V2 (constraint toggle)")

# --- 9. CAPE: Wind waves (BOOSTED) ---
print("  cape (boost {:.0f}%):".format((CAPE_BOOST - 1) * 100))

cape_chains = [
    ['bone.004', 'bone.002', 'bone.02', 'bone.005', 'bone.03', 'bone.006'],
    ['bone.007', 'bone.008', 'bone.009', 'bone.010', 'bone.011', 'bone.012'],
    ['bone.014', 'bone.015', 'bone.016', 'bone.017', 'bone.018', 'bone.019'],
]
cape_roots = ['bone.01', 'bone.003', 'bone.013', 'bone.020', 'bone.021']

for i, rname in enumerate(cape_roots):
    pb = get_pb(rname)
    if pb:
        p = i * math.pi / 5
        keyframe_composite_sine(pb, 'rotation_euler', 0, [
            (math.radians(3.0 * CAPE_BOOST), 1 + i * 0.15, p),
            (math.radians(1.0 * CAPE_BOOST), 2.5 + i * 0.2, p + math.pi/2),
        ])
        keyframe_sine(pb, 'rotation_euler', 2, math.radians(1.5 * CAPE_BOOST), 0.5 + i * 0.1, p + math.pi/3)
        print(f"    root {rname}")

for ci, chain in enumerate(cape_chains):
    base_freq = 1.5 + ci * 0.25
    base_phase = ci * math.pi / 3
    for bi, bname in enumerate(chain):
        pb = get_pb(bname)
        if pb:
            amp_scale = (1.0 + bi * 0.6) * CAPE_BOOST
            phase_delay = bi * math.pi / 4
            keyframe_composite_sine(pb, 'rotation_euler', 0, [
                (math.radians(3.5 * amp_scale), base_freq, base_phase + phase_delay),
                (math.radians(1.2 * amp_scale), base_freq * 1.7, base_phase + phase_delay + math.pi/3),
            ])
            keyframe_sine(pb, 'rotation_euler', 2,
                          math.radians(1.5 * amp_scale),
                          base_freq * 0.7,
                          base_phase + phase_delay + math.pi/2)
    print(f"    chain {ci+1}: 6 bones")

# --- 10. SHOULDERS ---
for side in ['L', 'R']:
    pb = get_pb(f'shoulder.{side}')
    if pb:
        sign = 1 if side == 'L' else -1
        keyframe_sine(pb, 'rotation_euler', 0, math.radians(0.8), 2, 0)
        keyframe_sine(pb, 'rotation_euler', 2, math.radians(0.4) * sign, 1, math.pi/4)
        print(f"  shoulder.{side}")

# --- 11. ARMS ---
for side in ['L', 'R']:
    sign = 1 if side == 'L' else -1
    ua = get_pb(f'upper_arm_fk.{side}')
    fa = get_pb(f'forearm_fk.{side}')
    if ua:
        keyframe_sine(ua, 'rotation_euler', 0, math.radians(1.5), 1, math.pi/4 * sign)
        keyframe_sine(ua, 'rotation_euler', 2, math.radians(0.8), 0.5, math.pi/3)
    if fa:
        keyframe_sine(fa, 'rotation_euler', 0, math.radians(1.0), 1, math.pi/2 * sign)
    print(f"  arm.{side}: sway")

# --- 12. HANDS ---
for side in ['L', 'R']:
    sign = 1 if side == 'L' else -1
    hfk = get_pb(f'hand_fk.{side}')
    if hfk:
        keyframe_sine(hfk, 'rotation_euler', 0, math.radians(1.5), 1, math.pi/3 * sign)
        keyframe_sine(hfk, 'rotation_euler', 2, math.radians(1.0), 0.5, 0)
        print(f"  hand_fk.{side}")

# --- 13. FISTS (closed) — constant curl + tiny movement ---
FIST_CURL = math.radians(55)       # Base curl for closed fist
FIST_CURL_THUMB = math.radians(35) # Thumb curls less
FIST_MICRO = math.radians(3)       # Tiny oscillation on top

finger_bases = ['f_index', 'f_middle', 'f_ring', 'f_pinky']
for side in ['L', 'R']:
    count = 0
    for fi, fname in enumerate(finger_bases):
        for seg in ['01', '02', '03']:
            bname = f'{fname}.{seg}.{side}'
            pb = get_pb(bname)
            if pb:
                seg_curl = FIST_CURL * (0.8 + int(seg) * 0.1)  # .03 curls more
                phase = fi * math.pi / 5
                keyframe_sine(pb, 'rotation_euler', 0, FIST_MICRO, 1, phase, offset=seg_curl)
                count += 1
    # Thumb: curl inward + across
    for seg in ['01', '02', '03']:
        bname = f'thumb.{seg}.{side}'
        pb = get_pb(bname)
        if pb:
            seg_curl = FIST_CURL_THUMB * (0.7 + int(seg) * 0.15)
            keyframe_sine(pb, 'rotation_euler', 0, FIST_MICRO, 1, math.pi/2, offset=seg_curl)
            count += 1
    print(f"  fist.{side}: {count} bones (closed)")

print(f"\nAnimation V2 created!")

# Save blend
bpy.ops.wm.save_as_mainfile(filepath=SAVE_BLEND)
print(f"Saved: {SAVE_BLEND}")

# ============================================================
# [3/6] SCENE SETUP
# ============================================================
print("\n[3/6] Setting up scene...")

# -- Backdrop --
def create_seamless_backdrop(color, width=20, height=14, depth=12, curve_res=32):
    mesh = bpy.data.meshes.new("Backdrop")
    obj = bpy.data.objects.new("Backdrop", mesh)
    bpy.context.scene.collection.objects.link(obj)
    bm = bmesh.new()
    half_w = width / 2
    curve_radius = 4.0
    verts_rows = []
    for i in range(6):
        t = i / 5
        y = -depth + t * depth
        verts_rows.append([bm.verts.new((-half_w, y, 0)), bm.verts.new((half_w, y, 0))])
    for i in range(1, curve_res + 1):
        angle = (math.pi / 2) * (i / curve_res)
        y = curve_radius * math.sin(angle)
        z = curve_radius - curve_radius * math.cos(angle)
        verts_rows.append([bm.verts.new((-half_w, y, z)), bm.verts.new((half_w, y, z))])
    for i in range(1, 6):
        t = i / 5
        z = curve_radius + t * (height - curve_radius)
        verts_rows.append([bm.verts.new((-half_w, curve_radius, z)), bm.verts.new((half_w, curve_radius, z))])
    for i in range(len(verts_rows) - 1):
        v1, v2 = verts_rows[i]
        v3, v4 = verts_rows[i + 1]
        bm.faces.new([v1, v2, v4, v3])
    bm.to_mesh(mesh)
    bm.free()
    mat = bpy.data.materials.new("BackdropMat")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    for n in nodes:
        nodes.remove(n)
    output = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Specular IOR Level"].default_value = 0.0
    links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])
    obj.data.materials.append(mat)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj

backdrop_color = (0.16, 0.03, 0.03)
create_seamless_backdrop(backdrop_color)

# -- World --
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
bg_node = world.node_tree.nodes.get("Background")
if bg_node:
    r, g, b = backdrop_color
    bg_node.inputs["Color"].default_value = (r * 0.8, g * 0.8, b * 0.8, 1.0)
    bg_node.inputs["Strength"].default_value = 1.0

# -- Bounds --
scene.frame_set(1)
bpy.context.view_layer.update()

candidates = []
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
        min_v = mathutils.Vector((min(v.x for v in bbox), min(v.y for v in bbox), min(v.z for v in bbox)))
        max_v = mathutils.Vector((max(v.x for v in bbox), max(v.y for v in bbox), max(v.z for v in bbox)))
        candidates.append({"min": min_v, "max": max_v})
    except:
        pass

if candidates:
    min_x = min(c["min"].x for c in candidates)
    max_x = max(c["max"].x for c in candidates)
    min_z = min(c["min"].z for c in candidates)
    max_z = max(c["max"].z for c in candidates)
else:
    min_x, max_x, min_z, max_z = -0.5, 0.5, 0, 2.0

cx = (min_x + max_x) / 2
cz = (min_z + max_z) / 2
char_height = max_z - min_z
char_width = max_x - min_x
print(f"  Bounds: h={char_height:.2f} w={char_width:.2f}")

# -- Camera with ORBIT ---
cam_data = bpy.data.cameras.new("Camera")
camera = bpy.data.objects.new("Camera", cam_data)
scene.collection.objects.link(camera)
scene.camera = camera
cam_data.lens = 50
cam_data.sensor_width = 36

margin = 1.30
fov = 2 * math.atan(cam_data.sensor_width / (2 * cam_data.lens))
needed = max(char_height, char_width) * margin
cam_dist = max(min((needed / 2) / math.tan(fov / 2), 8.0), 2.5)

# Character center (target point for camera)
target_x = cx
target_y = 0
target_z = cz

# Keyframe camera orbit: sine-wave sweep ±10°
print(f"  Camera orbit: ±{math.degrees(ORBIT_AMPLITUDE):.0f}° sweep")
for frame in range(1, TOTAL_FRAMES + 1):
    t = (frame - 1) / TOTAL_FRAMES
    orbit_angle = ORBIT_AMPLITUDE * math.sin(2 * math.pi * ORBIT_FREQ * t)

    cam_x = target_x + cam_dist * math.sin(orbit_angle)
    cam_y = -cam_dist * math.cos(orbit_angle)
    cam_z = target_z

    camera.location = (cam_x, cam_y, cam_z)
    camera.keyframe_insert(data_path="location", frame=frame)

    # Point camera at target
    direction = mathutils.Vector((target_x, target_y, target_z)) - mathutils.Vector((cam_x, cam_y, cam_z))
    camera.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    camera.keyframe_insert(data_path="rotation_euler", frame=frame)

print(f"  Camera: dist={cam_dist:.2f}")

# -- Lighting --
key_color = (1.0, 0.93, 0.85)
fill_color = (0.95, 0.90, 0.85)
rim_color = (1.0, 0.3, 0.1)
accent_color = (1.0, 0.6, 0.2)

def add_light(name, energy, color, location, rotation, size=3.0):
    light = bpy.data.lights.new(name, 'AREA')
    light.energy = energy
    light.color = color
    light.size = size
    o = bpy.data.objects.new(name, light)
    scene.collection.objects.link(o)
    o.location = location
    o.rotation_euler = rotation

top_z = max_z
add_light("Key", 300, key_color,
          (cx + 2.0, -cam_dist * 0.3, top_z + 2.0),
          (math.radians(70), 0, math.radians(-20)), 5.0)
add_light("Fill", 150, fill_color,
          (cx - 2.0, -cam_dist * 0.5, cz + 0.5),
          (math.radians(20), 0, math.radians(30)), 7.0)
add_light("Rim", 250, rim_color,
          (cx - 1.5, 1.5, top_z + 0.5),
          (math.radians(-50), 0, math.radians(-20)), 3.0)
add_light("Accent", 80, accent_color,
          (cx + 2.5, 0.5, cz),
          (0, 0, math.radians(-90)), 2.0)
add_light("FrontFill", 80, (0.95, 0.93, 0.90),
          (cx, -cam_dist * 0.9, cz), (0, 0, 0), 10.0)
print("  Lighting: 5 lights")

# -- EEVEE --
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
# [4/6] RENDER
# ============================================================
os.makedirs(OUTPUT_DIR, exist_ok=True)

print(f"\n[4/6] Rendering {TOTAL_FRAMES} frames...")
t_total = time.time()

for i, frame in enumerate(range(1, TOTAL_FRAMES + 1)):
    scene.frame_set(frame)
    scene.render.filepath = f"{OUTPUT_DIR}/frame_{frame:04d}.png"
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    elapsed = time.time() - t0
    if i % 15 == 0 or i == TOTAL_FRAMES - 1:
        eta = elapsed * (TOTAL_FRAMES - i - 1)
        print(f"  Frame {frame}/{TOTAL_FRAMES} ({elapsed:.1f}s) ETA: {eta:.0f}s")

render_time = time.time() - t_total
print(f"  Render: {render_time:.0f}s ({render_time / 60:.1f} min), avg {render_time / TOTAL_FRAMES:.2f}s/frame")

# ============================================================
# [5/6] FFMPEG
# ============================================================
print(f"\n[5/6] Encoding MP4...")
ffmpeg_cmd = [
    "ffmpeg", "-y",
    "-framerate", str(FPS),
    "-i", f"{OUTPUT_DIR}/frame_%04d.png",
    "-c:v", "libx264",
    "-pix_fmt", "yuv420p",
    "-crf", "18",
    "-preset", "fast",
    "-movflags", "+faststart",
    OUTPUT_MP4
]
result = subprocess.run(ffmpeg_cmd, capture_output=True, text=True)

if os.path.exists(OUTPUT_MP4):
    size_mb = os.path.getsize(OUTPUT_MP4) / 1024 / 1024
    print(f"  MP4: {OUTPUT_MP4} ({size_mb:.1f}MB)")
else:
    print(f"  ERROR: {result.stderr[:500]}")

# ============================================================
# [6/6] DONE
# ============================================================
total_time = time.time() - t_total
print(f"\n{'='*60}")
print(f"  V2 COMPLETE!")
print(f"  Camera orbit ±10° | Fists | Lean {math.degrees(TORSO_LEAN_OFFSET):.0f}° | Cape +{int((CAPE_BOOST-1)*100)}%")
print(f"  Blend: {SAVE_BLEND}")
print(f"  Video: {OUTPUT_MP4}")
print(f"  Time: {total_time:.0f}s ({total_time/60:.1f} min)")
print(f"{'='*60}")
