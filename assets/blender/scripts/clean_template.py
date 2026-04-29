"""
Clean character data from room template.
Removes any Mark/Elizabeth/Daniel/Omni objects, collections, and cs_* rig shapes.
Keeps only: room geometry, lights, cameras, character_spawn empty.
"""

import bpy

print("=" * 60)
print("CLEANING TEMPLATE")
print("=" * 60)

# Step 1: Remove character collections
char_collections = []
for col in bpy.data.collections:
    name_lower = col.name.lower()
    if any(x in name_lower for x in ['mark', 'elizabeth', 'daniel', 'omni', '_hidden']):
        char_collections.append(col.name)

print(f"\nRemoving {len(char_collections)} character collections: {char_collections}")
for col_name in char_collections:
    col = bpy.data.collections.get(col_name)
    if col:
        # Unlink objects first
        for obj in list(col.objects):
            col.objects.unlink(obj)
        bpy.data.collections.remove(col)
        print(f"  Removed collection: {col_name}")

# Step 2: Remove character objects (Mark, Elizabeth, Daniel, Omni, cs_*)
to_remove = []
for obj in bpy.data.objects:
    name_lower = obj.name.lower()
    if any(x in name_lower for x in ['mark', 'elizabeth', 'daniel', 'omni']):
        if obj.name != 'character_spawn':  # Keep the spawn empty
            to_remove.append(obj.name)
    elif obj.name.startswith('cs_'):
        to_remove.append(obj.name)

print(f"\nRemoving {len(to_remove)} character objects:")
for obj_name in to_remove:
    obj = bpy.data.objects.get(obj_name)
    if obj:
        # Unlink from all collections
        for col in obj.users_collection:
            col.objects.unlink(obj)
        bpy.data.objects.remove(obj, do_unlink=True)
        print(f"  Removed: {obj_name}")

# Step 3: Clean orphan data
print("\nCleaning orphan data...")
bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=False, do_recursive=True)

# Step 4: Verify
print("\n--- VERIFICATION ---")
print(f"Collections:")
for col in bpy.data.collections:
    print(f"  {col.name} ({len(col.objects)} objects)")

remaining_char = [o.name for o in bpy.data.objects if any(x in o.name.lower() for x in ['mark', 'elizabeth', 'daniel', 'omni', 'cs_']) and o.name != 'character_spawn']
print(f"\nRemaining character objects: {remaining_char if remaining_char else 'NONE (clean!)'}")

spawn = bpy.data.objects.get('character_spawn')
print(f"character_spawn: {'EXISTS' if spawn else 'MISSING!'}")

# Save
bpy.ops.wm.save_mainfile()
print("\nTemplate saved!")
print("=" * 60)
