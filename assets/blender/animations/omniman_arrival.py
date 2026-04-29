import bpy
import math
import mathutils
import time
import subprocess
import os
import bmesh

# ============================================================
# Omni Man — "Arrival" V4 (Rewritten)
# char_root handles position + yaw (facing direction)
# root bone handles body pitch (forward lean) + hover bobbing
# ============================================================

TOTAL_FRAMES = 240
FPS = 24
CHAR_FILE = "/workspace/character_omniman_05.blend"
COLLECTION_HINT = "Omni Man Animated"
OUTPUT_DIR = "/workspace/omniman_arrival_frames"
OUTPUT_MP4 = "/workspace/omniman_arrival.mp4"

# Phase timing (frames)
ENTRY_START = 1
ENTRY_END = 55
BRAKE_START = 55
BRAKE_END = 85
HOVER_START = 85
HOVER_END = 185
EXIT_START = 185
EXIT_END = 240

# World positions for char_root
ENTRY_X = -6.0
CENTER_X = 0.0
EXIT_X = 7.0
FLIGHT_Z = 1.8       # char_root Z during flight (higher = dramatic)
HOVER_Z = 0.35        # char_root Z during hover (standard offset)

# Facing direction (char_root Z rotation = yaw)
ENTRY_YAW = math.radians(-70)   # Nearly profile, facing direction of travel

# Body pitch (root bone X rotation)
FLIGHT_PITCH = math.radians(35)  # Forward lean during flight
HOVER_LEAN = math.radians(-4)    # Slight lean back during hover

print("=" * 60)
print("  OMNI MAN — ARRIVAL V4 (Rewritten)")
print(f"  {TOTAL_FRAMES} frames @ {FPS}fps = {TOTAL_FRAMES/FPS:.1f}s")
print("=" * 60)


# ---- Math helpers ----
def ease_in_out(t):
    return t * t * (3 - 2 * t)

def ease_in(t):
    return t * t * t

def ease_out(t):
    return 1 - (1 - t) ** 3

def lerp(a, b, t):
    return a + (b - a) * t

def phase_t(frame, start, end):
    if frame < start: return 0.0
    if frame > end: return 1.0
    return (frame - start) / (end - start)


# ---- Scene setup ----
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = TOTAL_FRAMES
scene.render.fps = FPS

# ---- Import character ----
print("\n[1/6] Importing...")
with bpy.data.libraries.load(CHAR_FILE) as (data_from, data_to):
    matched = [c for c in data_from.collections if c == COLLECTION_HINT]
    data_to.collections = matched if matched else data_from.collections[:1]

char_root = None
for coll in data_to.collections:
    if coll is None:
        continue
    scene.collection.children.link(coll)
    char_root = bpy.data.objects.new("_char_root", None)
    scene.collection.objects.link(char_root)
    char_root.location = (0, 0, HOVER_Z)  # Will be animated
    char_root.rotation_euler = (0, 0, 0)  # Will be animated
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
    raise SystemExit("No rig!")
print(f"  Rig: {rig.name}")

# ---- Animation setup ----
print("\n[2/6] Animating...")
if not rig.animation_data:
    rig.animation_data_create()
if rig.animation_data.nla_tracks:
    for track in rig.animation_data.nla_tracks:
        track.mute = True
rig.animation_data.action = None
action = bpy.data.actions.new("OmniManArrival")
rig.animation_data.action = action

def get_pb(name):
    return rig.pose.bones.get(name)

for pb in rig.pose.bones:
    pb.rotation_mode = 'XYZ'

def kf_loc(pb, idx, val, frame):
    pb.location[idx] = val
    pb.keyframe_insert(data_path="location", index=idx, frame=frame)

def kf_rot(pb, idx, val, frame):
    pb.rotation_euler[idx] = val
    pb.keyframe_insert(data_path="rotation_euler", index=idx, frame=frame)

# Cape bone lists
cape_chains = [
    ['bone.004', 'bone.002', 'bone.02', 'bone.005', 'bone.03', 'bone.006'],
    ['bone.007', 'bone.008', 'bone.009', 'bone.010', 'bone.011', 'bone.012'],
    ['bone.014', 'bone.015', 'bone.016', 'bone.017', 'bone.018', 'bone.019'],
]
cape_roots = ['bone.01', 'bone.003', 'bone.013', 'bone.020', 'bone.021']

# Key bones
root = get_pb('root')
torso = get_pb('torso')
hips = get_pb('hips')
spine1 = get_pb('spine_fk.001')
spine2 = get_pb('spine_fk.002')
spine3 = get_pb('spine_fk.003')
head = get_pb('head')
neck = get_pb('neck')
eye_common = get_pb('eye_common')

# ============================================================
# KEYFRAME EVERY FRAME
# ============================================================
for frame in range(1, TOTAL_FRAMES + 1):
    t_entry = phase_t(frame, ENTRY_START, ENTRY_END)
    t_brake = phase_t(frame, BRAKE_START, BRAKE_END)
    t_hover = phase_t(frame, HOVER_START, HOVER_END)
    t_exit = phase_t(frame, EXIT_START, EXIT_END)

    in_entry = frame <= ENTRY_END
    in_brake = BRAKE_START < frame <= BRAKE_END
    in_hover = BRAKE_END < frame <= EXIT_START
    in_exit = frame > EXIT_START

    # ============================================================
    # CHAR_ROOT — World position + facing direction
    # ============================================================
    if in_entry:
        cx = lerp(ENTRY_X, CENTER_X, ease_out(t_entry))
        cz = lerp(FLIGHT_Z, HOVER_Z, ease_out(t_entry))
        yaw = ENTRY_YAW  # Face direction of travel
    elif in_brake:
        cx = CENTER_X
        cz = HOVER_Z
        yaw = lerp(ENTRY_YAW, 0, ease_in_out(t_brake))  # Turn to face camera
    elif in_hover:
        hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
        cx = CENTER_X
        cz = HOVER_Z
        yaw = 0  # Face camera
    else:  # exit
        cx = lerp(CENTER_X, EXIT_X, ease_in(t_exit))
        cz = lerp(HOVER_Z, FLIGHT_Z, ease_in(t_exit))
        yaw = lerp(0, ENTRY_YAW, ease_in(t_exit))  # Turn to face travel direction

    char_root.location = (cx, 0, cz)
    char_root.keyframe_insert(data_path="location", frame=frame)
    char_root.rotation_euler = (0, 0, yaw)
    char_root.keyframe_insert(data_path="rotation_euler", frame=frame)

    # ============================================================
    # ROOT BONE — Body pitch (forward lean) + hover bobbing
    # ============================================================
    if in_entry:
        pitch = FLIGHT_PITCH
        # No position offset during flight
        kf_loc(root, 0, 0, frame)
        kf_loc(root, 1, 0, frame)
        kf_loc(root, 2, 0, frame)
    elif in_brake:
        pitch = lerp(FLIGHT_PITCH, HOVER_LEAN, ease_in_out(t_brake))
        kf_loc(root, 0, 0, frame)
        kf_loc(root, 1, 0, frame)
        kf_loc(root, 2, 0, frame)
    elif in_hover:
        hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
        pitch = HOVER_LEAN + math.radians(1.5) * math.sin(4 * math.pi * hover_t)
        # Subtle bobbing (same as V4)
        kf_loc(root, 0, 0.02 * math.sin(2 * math.pi * hover_t), frame)
        kf_loc(root, 1, 0, frame)
        kf_loc(root, 2, 0.08 * math.sin(2 * math.pi * hover_t) + 0.02 * math.sin(4 * math.pi * hover_t + math.pi/3), frame)
    else:  # exit
        pitch = lerp(HOVER_LEAN, FLIGHT_PITCH * 0.9, ease_in(t_exit))
        bob_decay = 1.0 - ease_in(t_exit)
        kf_loc(root, 0, 0, frame)
        kf_loc(root, 1, 0, frame)
        kf_loc(root, 2, 0, frame)

    kf_rot(root, 0, pitch, frame)   # X = pitch (forward lean)
    kf_rot(root, 1, 0, frame)       # Y = 0 (no roll)
    kf_rot(root, 2, 0, frame)       # Z = 0 (yaw handled by char_root)

    # ---- TORSO ----
    if torso:
        if in_hover:
            hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
            kf_rot(torso, 0, math.radians(1.5) * math.sin(4 * math.pi * hover_t), frame)
            kf_rot(torso, 2, math.radians(1.0) * math.sin(2 * math.pi * hover_t + math.pi/4), frame)
        else:
            kf_rot(torso, 0, 0, frame)
            kf_rot(torso, 2, 0, frame)

    # ---- HIPS ----
    if hips:
        if in_hover:
            hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
            kf_rot(hips, 0, math.radians(0.6) * math.sin(2 * math.pi * hover_t + math.pi), frame)
        else:
            kf_rot(hips, 0, 0, frame)

    # ---- SPINE ----
    for i, sp in enumerate([spine1, spine2, spine3]):
        if sp:
            if in_hover:
                hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
                lean = HOVER_LEAN * (0.3 + i * 0.35)
                kf_rot(sp, 0, lean + math.radians(0.3 + i * 0.2) * math.sin(2 * math.pi * hover_t + i * math.pi/3), frame)
            elif in_brake:
                kf_rot(sp, 0, math.radians(3) * (1 - ease_in_out(t_brake)), frame)
            else:
                kf_rot(sp, 0, 0, frame)

    # ---- HEAD ----
    if head:
        if in_entry:
            kf_rot(head, 0, math.radians(-5), frame)  # Slight chin down (focused)
            kf_rot(head, 1, 0, frame)
        elif in_brake:
            kf_rot(head, 0, lerp(math.radians(-5), math.radians(3), ease_in_out(t_brake)), frame)
            kf_rot(head, 1, 0, frame)
        elif in_hover:
            hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
            kf_rot(head, 1, math.radians(5) * math.sin(2 * math.pi * hover_t) + math.radians(2) * math.sin(4 * math.pi * hover_t + math.pi/2), frame)
            kf_rot(head, 0, math.radians(3) + math.radians(1.5) * math.sin(math.pi * hover_t + math.pi/3), frame)
        else:
            kf_rot(head, 0, lerp(math.radians(3), math.radians(-5), ease_in(t_exit)), frame)
            kf_rot(head, 1, 0, frame)

    # ---- NECK ----
    if neck:
        if in_hover:
            hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
            kf_rot(neck, 1, math.radians(2) * math.sin(2 * math.pi * hover_t + math.pi/6), frame)
        else:
            kf_rot(neck, 1, 0, frame)

    # ---- EYES ----
    if eye_common:
        if in_hover:
            hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
            kf_loc(eye_common, 0, 0.006 * math.sin(6 * math.pi * hover_t) + 0.003 * math.sin(2 * math.pi * hover_t), frame)
            kf_loc(eye_common, 2, 0.004 * math.sin(4 * math.pi * hover_t + math.pi/2), frame)
        else:
            kf_loc(eye_common, 0, 0, frame)
            kf_loc(eye_common, 2, 0, frame)

    # ---- ARMS (FK) ----
    for side in ['L', 'R']:
        sign = 1 if side == 'L' else -1
        ua = get_pb(f'upper_arm_fk.{side}')
        fa = get_pb(f'forearm_fk.{side}')
        hfk = get_pb(f'hand_fk.{side}')

        if ua:
            if in_entry or (in_exit and t_exit > 0.3):
                # Arms pulled back alongside body (streamlined flying)
                fly_factor = 1.0 if in_entry else min(1.0, (t_exit - 0.3) / 0.4)
                kf_rot(ua, 0, math.radians(25) * fly_factor, frame)
                kf_rot(ua, 2, math.radians(-10 * sign) * fly_factor, frame)
            elif in_brake:
                opened = ease_in_out(t_brake)
                kf_rot(ua, 0, lerp(math.radians(25), 0, opened), frame)
                kf_rot(ua, 2, lerp(math.radians(-10 * sign), 0, opened), frame)
            elif in_hover:
                hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
                kf_rot(ua, 0, math.radians(1.5) * math.sin(2 * math.pi * hover_t + math.pi/4 * sign), frame)
                kf_rot(ua, 2, math.radians(0.8) * math.sin(math.pi * hover_t + math.pi/3), frame)
            elif in_exit:
                fly_factor = min(1.0, t_exit / 0.3)
                kf_rot(ua, 0, lerp(0, math.radians(25), ease_in(fly_factor)), frame)
                kf_rot(ua, 2, lerp(0, math.radians(-10 * sign), ease_in(fly_factor)), frame)

        if fa:
            if in_entry or (in_exit and t_exit > 0.3):
                kf_rot(fa, 0, math.radians(10), frame)
            elif in_brake:
                kf_rot(fa, 0, lerp(math.radians(10), 0, ease_in_out(t_brake)), frame)
            elif in_hover:
                hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
                kf_rot(fa, 0, math.radians(0.8) * math.sin(2 * math.pi * hover_t + math.pi/2 * sign), frame)
            else:
                fly_factor = min(1.0, t_exit / 0.3)
                kf_rot(fa, 0, lerp(0, math.radians(10), ease_in(fly_factor)), frame)

        if hfk:
            if in_hover:
                hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
                kf_rot(hfk, 0, math.radians(1.2) * math.sin(2 * math.pi * hover_t + math.pi/3 * sign), frame)
            else:
                kf_rot(hfk, 0, 0, frame)

    # ---- FINGERS ----
    for side in ['L', 'R']:
        for fi, fn in enumerate(['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb']):
            fpb = get_pb(f'{fn}.01.{side}')
            if fpb:
                if in_hover:
                    hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
                    kf_rot(fpb, 0, math.radians(2) * math.sin(2 * math.pi * hover_t + fi * math.pi/5), frame)
                else:
                    kf_rot(fpb, 0, 0, frame)

    # ---- CAPE ----
    if in_entry:
        cape_amp = 2.0
        cape_freq = 3.0
        cape_base = math.radians(15)
    elif in_brake:
        bt = ease_in_out(t_brake)
        cape_amp = lerp(2.0, 1.0, bt)
        cape_freq = lerp(3.0, 1.5, bt)
        cape_base = lerp(math.radians(15), 0, bt)
    elif in_hover:
        cape_amp = 1.35
        cape_freq = 1.5
        cape_base = 0
    else:
        et = ease_in(t_exit)
        cape_amp = lerp(1.35, 2.5, et)
        cape_freq = lerp(1.5, 3.5, et)
        cape_base = lerp(0, math.radians(20), et)

    t_anim = frame / TOTAL_FRAMES

    for i, rn in enumerate(cape_roots):
        cpb = get_pb(rn)
        if cpb:
            p = i * math.pi / 5
            val_x = cape_base + math.radians(3.0 * cape_amp) * math.sin(2 * math.pi * cape_freq * t_anim + p)
            val_x += math.radians(1.0 * cape_amp) * math.sin(2 * math.pi * (cape_freq * 1.7) * t_anim + p + math.pi/2)
            val_z = math.radians(1.5 * cape_amp) * math.sin(2 * math.pi * (cape_freq * 0.7) * t_anim + p + math.pi/3)
            kf_rot(cpb, 0, val_x, frame)
            kf_rot(cpb, 2, val_z, frame)

    for ci, chain in enumerate(cape_chains):
        bf = cape_freq + ci * 0.25
        bp = ci * math.pi / 3
        for bi, bn in enumerate(chain):
            cpb = get_pb(bn)
            if cpb:
                a = (1.0 + bi * 0.6) * cape_amp
                pd = bi * math.pi / 4
                val_x = cape_base * (0.3 + bi * 0.14)
                val_x += math.radians(3.5 * a) * math.sin(2 * math.pi * bf * t_anim + bp + pd)
                val_x += math.radians(1.2 * a) * math.sin(2 * math.pi * bf * 1.7 * t_anim + bp + pd + math.pi/3)
                val_z = math.radians(1.5 * a) * math.sin(2 * math.pi * bf * 0.7 * t_anim + bp + pd + math.pi/2)
                kf_rot(cpb, 0, val_x, frame)
                kf_rot(cpb, 2, val_z, frame)

    if frame % 40 == 1:
        phase = "entry" if in_entry else "brake" if in_brake else "hover" if in_hover else "exit"
        print(f"  Frame {frame}: {phase} x={cx:.1f} z={cz:.1f} yaw={math.degrees(yaw):.0f}° pitch={math.degrees(pitch):.0f}°")

print("  Animation complete!")

# ============================================================
# [3/6] SCENE — Backdrop + Camera + Lights
# ============================================================
print("\n[3/6] Scene setup...")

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

# Camera — tracks char_root with cinematic framing
cam_data = bpy.data.cameras.new("Camera")
camera = bpy.data.objects.new("Camera", cam_data)
scene.collection.objects.link(camera)
scene.camera = camera
cam_data.lens = 50
cam_data.sensor_width = 36

cam_dist = 7.5

print("  Camera: tracking char_root + shake")
import random
random.seed(42)

for frame in range(1, TOTAL_FRAMES + 1):
    t_brake_cam = phase_t(frame, BRAKE_START, BRAKE_END)
    in_brake_cam = BRAKE_START < frame <= BRAKE_END + 10
    t_entry = phase_t(frame, ENTRY_START, ENTRY_END)
    t_exit_f = phase_t(frame, EXIT_START, EXIT_END)

    # Recalculate char_root position for camera
    if frame <= ENTRY_END:
        cx = lerp(ENTRY_X, CENTER_X, ease_out(t_entry))
        cz = lerp(FLIGHT_Z, HOVER_Z, ease_out(t_entry))
        body_offset = 0.5  # Lower center during flight (leaning forward)
    elif frame <= BRAKE_END:
        cx = CENTER_X
        cz = HOVER_Z
        body_offset = lerp(0.5, 1.0, ease_in_out(t_brake_cam))
    elif frame <= EXIT_START:
        hover_t = (frame - HOVER_START) / (HOVER_END - HOVER_START)
        cx = CENTER_X
        cz = HOVER_Z
        body_offset = 1.0  # Normal center when upright
    else:
        cx = lerp(CENTER_X, EXIT_X, ease_in(t_exit_f))
        cz = lerp(HOVER_Z, FLIGHT_Z, ease_in(t_exit_f))
        body_offset = lerp(1.0, 0.5, ease_in(t_exit_f))

    # Target: character center of mass
    target_z = cz + body_offset

    # Camera follows X with damping
    cam_x = cx * 0.5
    cam_y = -cam_dist
    cam_z = target_z

    # Camera shake during braking
    shake_x = 0
    shake_z = 0
    if in_brake_cam:
        if frame <= BRAKE_END:
            shake_intensity = 0.05 * math.sin(math.pi * t_brake_cam)
        else:
            decay_t = (frame - BRAKE_END) / 10
            shake_intensity = 0.05 * (1 - decay_t)
        shake_x = shake_intensity * math.sin(frame * 7.3)
        shake_z = shake_intensity * math.cos(frame * 5.7)

    camera.location = (cam_x + shake_x, cam_y, cam_z + shake_z)
    camera.keyframe_insert(data_path="location", frame=frame)

    target = mathutils.Vector((cx, 0, target_z))
    direction = target - mathutils.Vector((cam_x + shake_x, cam_y, cam_z + shake_z))
    camera.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    camera.keyframe_insert(data_path="rotation_euler", frame=frame)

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

add_light("Key", 350, (1.0, 0.93, 0.85), (2.0, -2.0, 7.0), (math.radians(70), 0, math.radians(-20)), 6)
add_light("Fill", 150, (0.95, 0.90, 0.85), (-3.0, -3.5, 3.0), (math.radians(20), 0, math.radians(30)), 8)
add_light("Rim", 300, (1.0, 0.3, 0.1), (-2.0, 2.0, 5.5), (math.radians(-50), 0, math.radians(-20)), 4)
add_light("Accent", 100, (1.0, 0.6, 0.2), (3.5, 0.5, 2.5), (0, 0, math.radians(-90)), 3)
add_light("FrontFill", 80, (0.95, 0.93, 0.90), (0, -6.0, 2.5), (0, 0, 0), 12)
print("  Lights: 5")

# EEVEE with motion blur
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 1024
scene.render.resolution_y = 1024
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.compression = 30

try:
    scene.eevee.use_gtao = True
    scene.eevee.use_bloom = True
    scene.eevee.bloom_threshold = 0.4
    scene.eevee.bloom_intensity = 0.08
    scene.eevee.use_ssr = True
    scene.eevee.taa_render_samples = 32
    scene.eevee.use_motion_blur = True
    scene.eevee.motion_blur_shutter = 0.5
    scene.eevee.motion_blur_steps = 1
except Exception as e:
    print(f"  EEVEE settings note: {e}")

print("  Motion blur: ON")

# ============================================================
# [4/6] RENDER
# ============================================================
os.makedirs(OUTPUT_DIR, exist_ok=True)
print(f"\n[4/6] Rendering {TOTAL_FRAMES} frames...")
t0 = time.time()

for i, f in enumerate(range(1, TOTAL_FRAMES + 1)):
    scene.frame_set(f)
    scene.render.filepath = f"{OUTPUT_DIR}/frame_{f:04d}.png"
    tf = time.time()
    bpy.ops.render.render(write_still=True)
    el = time.time() - tf
    if i % 30 == 0 or i == TOTAL_FRAMES - 1:
        phase = "ENTRY" if f <= ENTRY_END else "BRAKE" if f <= BRAKE_END else "HOVER" if f <= EXIT_START else "EXIT"
        print(f"  {f}/{TOTAL_FRAMES} [{phase}] ({el:.1f}s)")

rt = time.time() - t0
print(f"  Done: {rt:.0f}s ({rt/60:.1f}min), avg {rt/TOTAL_FRAMES:.2f}s/frame")

# ============================================================
# [5/6] FFMPEG
# ============================================================
print(f"\n[5/6] Encoding...")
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

# ============================================================
# [6/6] DONE
# ============================================================
total = time.time() - t0
print(f"\n{'='*60}")
print(f"  ARRIVAL V4 COMPLETE!")
print(f"  {TOTAL_FRAMES} frames, {TOTAL_FRAMES/FPS:.1f}s")
print(f"  Time: {total:.0f}s ({total/60:.1f}min)")
print(f"{'='*60}")
