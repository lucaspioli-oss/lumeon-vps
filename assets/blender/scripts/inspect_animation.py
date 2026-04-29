import bpy

print("=" * 50)
print("ANIMATION INSPECTOR — Scene 1 test")
print("=" * 50)

scene = bpy.context.scene
print(f"\nScene timeline: frames {scene.frame_start}-{scene.frame_end} at {scene.render.fps}fps")
print(f"Scene duration: {(scene.frame_end - scene.frame_start + 1) / scene.render.fps:.2f}s")

print(f"\n--- Actions ({len(bpy.data.actions)}) ---")
for action in bpy.data.actions:
    fr = action.frame_range
    print(f"  '{action.name}': frames {fr[0]:.0f}-{fr[1]:.0f} ({fr[1]-fr[0]:.0f} frames)")

print(f"\n--- Objects with animation ---")
for obj in bpy.data.objects:
    if obj.animation_data:
        ad = obj.animation_data
        if ad.action:
            fr = ad.action.frame_range
            print(f"  {obj.name} -> action '{ad.action.name}': frames {fr[0]:.0f}-{fr[1]:.0f}")
        if ad.nla_tracks:
            for track in ad.nla_tracks:
                for strip in track.strips:
                    print(f"  {obj.name} -> NLA '{track.name}' strip '{strip.name}': frames {strip.frame_start:.0f}-{strip.frame_end:.0f} (action range: {strip.action_frame_start:.0f}-{strip.action_frame_end:.0f})")

print(f"\n--- Armatures ---")
for arm in bpy.data.armatures:
    print(f"  Armature: {arm.name}")
    for obj in bpy.data.objects:
        if obj.type == 'ARMATURE' and obj.data == arm:
            if obj.animation_data and obj.animation_data.action:
                fr = obj.animation_data.action.frame_range
                print(f"    Action: '{obj.animation_data.action.name}' frames {fr[0]:.0f}-{fr[1]:.0f}")
                at_fps = scene.render.fps
                duration = (fr[1] - fr[0]) / at_fps
                print(f"    Duration at {at_fps}fps: {duration:.2f}s")
                print(f"    Ideal render: {int(fr[1]-fr[0])} frames at {at_fps}fps")

print("\n" + "=" * 50)
