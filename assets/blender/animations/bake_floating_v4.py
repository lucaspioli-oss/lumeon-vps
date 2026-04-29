"""
Bake FloatingIdle_V4 animation into Omni Man character file.
Opens the .blend directly, creates the procedural animation,
sets it as the active action, and saves the file.

Usage:
  blender -b character_omniman_055.blend -P bake_floating_v4.py
"""

import bpy
import math

TOTAL_FRAMES = 120
FPS = 24
TORSO_LEAN = math.radians(-4)
CAPE_BOOST = 1.35

print("=" * 60)
print("  BAKE FloatingIdle_V4 into Omni Man")
print("=" * 60)

# Find the rig armature
rig = None
for obj in bpy.data.objects:
    if obj.type == 'ARMATURE' and 'rig' in obj.name.lower() and obj.name != 'metarig':
        rig = obj
        break

if not rig:
    raise SystemExit("ERROR: No rig found!")
print(f"  Rig: {rig.name}")

# Setup animation data
if not rig.animation_data:
    rig.animation_data_create()

# Mute all NLA tracks so they don't interfere
if rig.animation_data.nla_tracks:
    for track in rig.animation_data.nla_tracks:
        track.mute = True

# Remove old FloatingIdle actions if they exist
for action in list(bpy.data.actions):
    if 'FloatingIdle' in action.name:
        bpy.data.actions.remove(action)
        print(f"  Removed old action: {action.name}")

# Create new action
action = bpy.data.actions.new("FloatingIdle_V4")
rig.animation_data.action = action
print(f"  Created action: FloatingIdle_V4")

# Set scene timeline
scene = bpy.context.scene
scene.frame_start = 1
scene.frame_end = TOTAL_FRAMES
scene.render.fps = FPS

# ---- Helper functions ----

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

# Set all bones to Euler rotation mode
for pb in rig.pose.bones:
    pb.rotation_mode = 'XYZ'

# ---- Animate ----
print("\n  Animating bones...")

# ROOT
root = get_pb('root')
if root:
    kf_composite(root, 'location', 2, [(0.10, 1, 0), (0.025, 2, math.pi/3)])
    kf_sine(root, 'location', 0, 0.02, 0.5, math.pi/3)
    kf_sine(root, 'location', 1, 0.015, 0.5, math.pi/2)
    print("    root: bob")

# TORSO
torso = get_pb('torso')
if torso:
    kf_composite(torso, 'rotation_euler', 0, [(math.radians(1.8), 2, 0), (math.radians(0.5), 1, math.pi/4)])
    kf_sine(torso, 'rotation_euler', 2, math.radians(1.2), 1, math.pi/4)
    print("    torso: breathing")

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
        print(f"    {name}: lean {math.degrees(lean):.1f} deg")

# HEAD
head = get_pb('head')
if head:
    kf_composite(head, 'rotation_euler', 1, [(math.radians(4.5), 1, 0), (math.radians(1.5), 2, math.pi/2)])
    kf_sine(head, 'rotation_euler', 0, math.radians(1.5), 0.5, math.pi/3, offset=math.radians(3))
    print("    head: look")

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
    print("    eyes: look")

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
print("    cape: 3 chains + 5 roots")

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

# FINGERS — Relaxed subtle movement
for side in ['L', 'R']:
    for fi, fn in enumerate(['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb']):
        pb = get_pb(f'{fn}.01.{side}')
        if pb:
            kf_sine(pb, 'rotation_euler', 0, math.radians(2.5), 1, fi * math.pi / 5)
print("    hands: relaxed fingers")

# ---- Save FIRST (before any verification that might crash) ----
bpy.ops.wm.save_mainfile()
print(f"\n  File saved with FloatingIdle_V4 as active action!")

# ---- Verify ----
try:
    # Blender 5.x: action.layers[0].strips[0].channelbags[0].fcurves
    fcurve_count = 0
    if hasattr(action, 'layers') and len(action.layers) > 0:
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    fcurve_count += len(bag.fcurves)
    elif hasattr(action, 'fcurves'):
        fcurve_count = len(action.fcurves)
    print(f"\n  Action '{action.name}':")
    print(f"    FCurves: {fcurve_count}")
    print(f"    Frame range: {action.frame_range[0]:.0f}-{action.frame_range[1]:.0f}")
    print(f"    Duration: {(action.frame_range[1] - action.frame_range[0]) / FPS:.2f}s at {FPS}fps")
except Exception as e:
    print(f"  Verification error (non-fatal): {e}")

print("=" * 60)
