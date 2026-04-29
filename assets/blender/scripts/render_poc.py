import bpy
import os

print("=" * 50)
print("PASSO 4 — Importar cama e renderizar")
print("=" * 50)

# Caminho do arquivo da cama
bed_path = "/home/ubuntu/assets/blender/library/bed_01.blend"

# 1. Listar collections disponíveis no bed_01.blend
print(f"\nAnalisando: {bed_path}")
with bpy.data.libraries.load(bed_path) as (data_from, data_to):
    print(f"  Collections disponíveis: {data_from.collections}")
    print(f"  Objects disponíveis: {data_from.objects}")

# 2. Append da collection ASSET (ou a primeira collection encontrada)
target_collection = None
with bpy.data.libraries.load(bed_path) as (data_from, data_to):
    if "ASSET" in data_from.collections:
        target_collection = "ASSET"
    elif len(data_from.collections) > 0:
        target_collection = data_from.collections[0]
        print(f"  'ASSET' não encontrada, usando: '{target_collection}'")

if not target_collection:
    print("\n>>> ERRO: Nenhuma collection encontrada no bed_01.blend!")
else:
    print(f"\n  Importando collection: '{target_collection}'")

    # Append da collection
    bpy.ops.wm.append(
        filepath=os.path.join(bed_path, "Collection", target_collection),
        directory=os.path.join(bed_path, "Collection"),
        filename=target_collection,
        link=False,
    )

    # 3. Procurar ASSET_ROOT na cena
    asset_root = bpy.data.objects.get("ASSET_ROOT")
    if not asset_root:
        # Tentar encontrar o root da collection importada
        print("  'ASSET_ROOT' não encontrado, procurando alternativas...")
        for obj in bpy.data.objects:
            if "asset" in obj.name.lower() or "bed" in obj.name.lower() or "root" in obj.name.lower():
                print(f"    Candidato: {obj.name} (type: {obj.type})")

        # Usar o primeiro objeto da collection importada
        imported_col = bpy.data.collections.get(target_collection)
        if imported_col and len(imported_col.objects) > 0:
            # Encontrar o objeto raiz (sem parent)
            roots = [o for o in imported_col.objects if o.parent is None]
            if roots:
                asset_root = roots[0]
                print(f"  Usando raiz da collection: '{asset_root.name}'")

    # 4. Encontrar SLOT_BED
    slot_bed = bpy.data.objects.get("SLOT_BED")

    if asset_root and slot_bed:
        print(f"\n  ASSET_ROOT: '{asset_root.name}' em {asset_root.location}")
        print(f"  SLOT_BED: posição {slot_bed.location}, rotação {slot_bed.rotation_euler}")

        # 5. Mover asset para posição do slot
        asset_root.location = slot_bed.location
        asset_root.rotation_euler = slot_bed.rotation_euler

        print(f"  >>> Cama posicionada em {asset_root.location}")

        # 6. Renderizar
        print("\n  Renderizando...")
        bpy.context.scene.render.filepath = "/home/ubuntu/assets/outputs/test_with_bed_"
        bpy.context.scene.render.image_settings.file_format = "PNG"
        bpy.ops.render.render(write_still=True)
        print(f"  >>> Render salvo!")

    elif not asset_root:
        print("\n>>> ERRO: Não consegui encontrar o objeto raiz da cama")
    elif not slot_bed:
        print("\n>>> ERRO: SLOT_BED não encontrado")

print("\n" + "=" * 50)
print("Script finalizado!")
print("=" * 50)
